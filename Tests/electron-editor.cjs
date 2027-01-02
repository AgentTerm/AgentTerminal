// Editor panel in the real window: bundled Monaco under the page CSP, preload,
// IPC and the real file operations. Called from electron-smoke.cjs with its
// isolated profile. Uses a throwaway Git project and one plain shell session.
// Set AGENTTERM_SHOTS to a directory to keep screenshots of each stage.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

async function waitFor(check, label, ms=15000) {
  const until=Date.now()+ms;
  let last;
  while (Date.now()<until) {
    if (last=await check()) return last;
    await delay(40);
  }
  throw Error('Timed out: '+label+(waitFor.look?' '+await waitFor.look().catch(error=>error.message):''));
}

// Runs inside the page. Reads the DOM and clicks real controls only.
const helper = `(()=>{
  window.__confirms=[];
  window.__answer=true;
  window.confirm=text=>{ window.__confirms.push(text); return window.__answer; };
  const text=node=>node.textContent.replace(/\\u00a0/g,' ');
  const pane='#editorHost .monacoHost > div:not([hidden])';
  window.__click=selector=>{ const node=document.querySelector(selector); if(!node)return false; node.click(); return true; };
  window.__has=selector=>Boolean(document.querySelector(selector));
  window.__text=selector=>{ const node=document.querySelector(selector); return node ? text(node) : null; };
  // Visible lines of the active code editor, top to bottom.
  window.__lines=()=>{
    const root=document.querySelector(pane+' .editor.modified')||document.querySelector(pane);
    if(!root)return null;
    return [...root.querySelectorAll('.view-lines > .view-line')]
      .sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top).map(text);
  };
  window.__tabs=()=>[...document.querySelectorAll('#ftabs .ftab')].map(tab=>({
    name:text(tab.querySelector('button')).trim(), current:tab.classList.contains('cur'), dirty:Boolean(tab.querySelector('.dot.on'))}));
  window.__status=()=>{ const node=document.getElementById('editStatus'); return node ? node.textContent : ''; };
  window.__firstNumber=()=>{
    const rows=[...document.querySelectorAll(pane+' .margin-view-overlays .line-numbers')]
      .filter(row=>row.getBoundingClientRect().height>0)
      .sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top);
    return rows.length ? Number(rows[0].textContent) : 0;
  };
  window.__tokens=()=>new Set([...document.querySelectorAll('#editorHost .view-line span[class*="mtk"]')].map(span=>span.className)).size;
  // Rendered colour and font style of the first token whose text is exactly this word.
  window.__paint=word=>{
    const span=[...document.querySelectorAll(pane+' .view-line span span')].find(node=>text(node).trim()===word);
    if(!span)return null;
    const style=getComputedStyle(span);
    return style.color+' '+style.fontStyle;
  };
  return true;
})()`;

// One short sample per language: [file name, source].
const samples = [
  ['a.ts','const n: number = 1; // c'],['a.tsx','const a = <div className="x">{1}</div>;'],
  ['a.js','function f(a) { return "s" + 1; }'],['a.jsx','const a = <b>x</b>; // c'],['a.mjs','export const a = 1;'],
  ['a.json','{"a": [1, true, "s"]}'],['a.css','a { color: red; } /* c */'],['a.scss','$a: 1px; .b { c: $a; }'],
  ['a.less','@a: 1px; .b { c: @a; }'],['a.html','<p class="a">t</p><!-- c -->'],['a.md','# Title\n\n**bold** `code`'],
  ['a.py','def f(a):\n    return "s" + 1  # c'],['a.go','package main\nfunc f() string { return "s" } // c'],
  ['a.rs','fn main() { let a = "s"; } // c'],['a.swift','func f() -> String { return "s" } // c'],
  ['a.kt','fun f(): String { return "s" } // c'],['a.java','class A { String f() { return "s"; } } // c'],
  ['a.c','int main(void) { return 1; } /* c */'],['a.cpp','int main() { return 1; } // c'],['a.h','#define A 1\nint f(void);'],
  ['a.m','@interface A : NSObject\n- (void)f; // c\n@end'],['a.sh','#!/bin/sh\necho "s" # c\nif true; then exit 1; fi'],
  ['.zshrc','export A="s" # c'],['a.yaml','a: 1 # c\nb: "s"'],['a.yml','a: [1, true]'],
  ['a.toml','[table]\nkey = "s" # c\nn = 1'],['a.sql','SELECT a FROM b WHERE c = 1; -- c'],
  ['Dockerfile','FROM node:22 AS build\nRUN echo "s" # c'],['Makefile','CC = cc # c\nall: main.o\n\t$(CC) -o $@ $^'],
  ['a.rb','def f\n  "s" + 1.to_s # c\nend'],['Gemfile','gem "rails" # c'],['a.php','<?php function f() { return "s"; } // c'],
  ['a.xml','<a b="c">t</a><!-- c -->'],['a.plist','<plist version="1.0"><dict/></plist>'],
  ['a.cs','class A { string F() { return "s"; } } // c'],['a.lua','local a = "s" -- c'],['a.dart','String f() { return "s"; } // c'],
  ['a.scala','object A { def f = "s" } // c'],['a.pl','my $a = "s"; # c'],['a.r','a <- "s" # c'],['a.ini','[s]\nk=v ; c'],
  ['a.ps1','$a = "s" # c'],['a.bat','@echo off\nREM c\nset A=1'],['a.proto','syntax = "proto3"; // c\nmessage A { int32 a = 1; }'],
  ['a.graphql','type A { b: Int } # c'],['a.tf','resource "a" "b" { c = 1 } # c']
];

function fixture(root) {
  fs.mkdirSync(path.join(root,'sub/deep'),{recursive:true});
  const write=(name,text)=>fs.writeFileSync(path.join(root,name),text);
  write('notes.txt','第一行：你好，世界\nsecond line\n');
  write('win.txt','alpha\r\nbeta 中文\r\ngamma\r\n');
  write('sem.c','struct Point { int x; };\nstatic int add(int first, int second) { int total = first + second; return total; }\n'+
    'int main(void) { struct Point origin = {1}; return add(origin.x, 2); }\n');
  // Chinese text and an emoji before the names that are looked up: columns must agree in UTF-16.
  write('diag.h','int shared(int value);\n');
  write('diag.c','#include <stddef.h>\n#include "diag.h"\n/// 说明 <img src=x onerror="window.__pwned=6"> [跑](command:evil)\n'+
    'static int helper(int value) { return value; }\n'+
    'int use(void) { const char *s = "中文😀"; size_t n = 0; int r = helper(1) + shared(2); return r + missing_name + (int)n + !s; }\n');
  write('App.kt','package demo\n\nimport kotlin.math.max\n\n// comment\nclass App(val name: String) {\n    fun greet(times: Int): String {\n        val text = "hi $name"\n        return text.repeat(max(times, 1))\n    }\n}\n');
  write('layout.xml','<?xml version="1.0" encoding="utf-8"?>\n<!-- comment -->\n<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"\n    android:orientation="vertical">\n    <TextView android:text="@string/hello" />\n</LinearLayout>\n');
  write('long.txt',Array.from({length:400},(_,n)=>'line '+(n+1)).join('\n')+'\n');
  write('sem.ts',[
    "import { missing } from './not-here';",
    'interface Speaker { speak(): string }',
    'class Greeter implements Speaker {',
    '  static count = 0;',
    '  readonly prefix = "hi";',
    '  speak() { return this.prefix; }',
    '}',
    'enum Tone { Loud, Quiet }',
    'function greet(person: string, tone: Tone) {',
    '  const local = person + missing;',
    '  let other = local;',
    '  return new Greeter().speak() + other + tone;',
    '}',
    'const unknownType: NoSuchType = greet(1, 2, 3);',''].join('\n'));
  write('bad.ts','function broken( {\n');
  write('broken.json','{\n  "name": "demo",\n  "items": [1, 2,,]\n}\n');
  write('readme.md','# 标题\n\n正文 **加粗** [链接](https://example.invalid/page)\n\n<script>window.__pwned=1</script>\n\n'+
    '<img src="https://example.invalid/x.png" onerror="window.__pwned=2">\n\n<a href="javascript:window.__pwned=3">x</a>\n');
  write('logo.svg','<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" onload="window.__pwned=4">'+
    '<script>window.__pwned=5</script><circle cx="20" cy="20" r="18" fill="#68dfbe"/></svg>\n');
  write('sub/deep/target.js','const one = 1;\nconst two = 2;\nconst three = 3;\n');
  write('ignored.log','not listed');
  write('.gitignore','*.log\n');
  // Just under the 2 MiB limit, with multi-byte text.
  const row='0123456789 abcdefghijklmnopqrstuvwxyz 大文件的一行内容，用于测量打开耗时。\n';
  write('big.txt',row.repeat(Math.floor((2*1024*1024-16)/Buffer.byteLength(row))));
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',env:{...process.env,
    GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'}});
  git('init','-q');
  git('add','-A');
  git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','init');
  return write;
}

async function run(win,store,sessions) {
  const web=win.webContents;
  const js=code=>web.executeJavaScript(code);
  const call=(name,...args)=>js('window.__'+name+'('+args.map(arg=>JSON.stringify(arg)).join(',')+')');
  const click=async selector=>assert.ok(await call('click',selector),'missing control '+selector);
  const shots=process.env.AGENTTERM_SHOTS;
  const shot=async name=>{
    if (!shots) return;
    fs.mkdirSync(shots,{recursive:true});
    await delay(300);
    fs.writeFileSync(path.join(shots,name+'.png'),(await web.capturePage()).toPNG());
  };
  const project=fs.realpathSync(fs.mkdtempSync(path.join(store.home,'editor-')));
  const write=fixture(project);
  const disk=name=>fs.readFileSync(path.join(project,name),'utf8');
  store.authorize(project);
  process.env.ZDOTDIR=project;
  process.env.HISTFILE=process.platform==='win32' ? 'NUL' : '/dev/null';
  const id=randomUUID();
  store.store({projects:[project],folded:[],layout:{left:235,right:560,sidebar:true,inspector:true},
    sessions:[{id,base:project,project,agent:'shell',title:'编辑器测试'}]});

  // Every CSP report and console error from here on fails the run.
  const violations=[], errors=[];
  const onConsole=(_event,level,message)=>{
    if (/Content Security Policy|Refused to /i.test(message)) violations.push(message);
    else if (level>=3) errors.push(message);
  };
  web.on('console-message',onConsole);
  web.once('dom-ready',()=>js(`window.__csp=[];document.addEventListener('securitypolicyviolation',event=>
    window.__csp.push(event.violatedDirective+' '+event.blockedURI))`).catch(()=>{}));
  web.reload();
  await waitFor(()=>js("Boolean(window.mountTerminal && window.__csp && document.querySelector('.session'))").catch(()=>false),'workbench reload');
  await js(helper);
  const key=(keyCode,modifiers=[])=>{
    web.focus();
    for (const type of (keyCode.length===1||keyCode==='Enter')&&!modifiers.length ? ['keyDown','char','keyUp'] : ['keyDown','keyUp'])
      web.sendInputEvent({type,keyCode,modifiers});
  };
  const mac=process.platform==='darwin';
  const ends=()=>mac ? key('Down',['meta']) : key('End',['control']);
  const starts=()=>mac ? key('Up',['meta']) : key('Home',['control']);
  const type=async text=>{ web.focus(); await web.insertText(text); };
  const focusEditor=()=>js('window.agentTermEditor.focus()');
  const lines=()=>call('lines');
  const shows=text=>async()=>((await lines())||[]).some(line=>line.includes(text));
  // What the window shows when a wait fails: a runner leaves nothing else to look at.
  waitFor.look=()=>js(`JSON.stringify({lines:(window.__lines()||[]).slice(0,6),status:window.__status(),focus:document.activeElement?.className||document.activeElement?.tagName,
    page:document.hasFocus(),panel:document.querySelector('#inspector')?.clientWidth,suggest:!!document.querySelector('.suggest-widget.visible')})`);
  const tab=async name=>(await call('tabs')).find(item=>item.name===name);
  const openFromTree=async name=>{
    await click('[data-act="file"]');
    await waitFor(()=>call('has','#tree button[title="'+name+'"]'),'tree row '+name);
    await click('#tree button[title="'+name+'"]');
    await waitFor(async()=>(await tab(path.basename(name)))?.current,'tab '+name);
  };
  // What the refresh timer and window focus do; avoids waiting 4.5 s per case.
  const recheck=async()=>{ await delay(1600); await js("window.dispatchEvent(new Event('focus'))"); };

  try {
    // 1. Monaco arrives as a lazy chunk and works under the page CSP.
    await click('[data-act="select:'+id+'"]');
    await waitFor(()=>js('Boolean(window.agentTermEditor)'),'Monaco bundle');
    const policy=await js(`document.querySelector('meta[http-equiv="Content-Security-Policy"]').content`);
    assert.ok(!/unsafe-eval|blob:|https?:|\*/.test(policy),'CSP stays local and eval-free: '+policy);
    assert.match(policy,/worker-src 'self'/);
    await openFromTree('notes.txt');
    await waitFor(shows('第一行：你好，世界'),'file content in Monaco');
    assert.ok(await call('has','#editorHost .monaco-editor'),'Monaco replaced the textarea');
    assert.ok(!(await call('has','#text')),'no fallback textarea when Monaco is present');
    assert.match(await call('status'),/行 1，列 1 · 共 3 行 · UTF-8 · LF · plaintext/);
    const font=await js(`getComputedStyle(document.querySelector('#editorHost .view-lines')).fontFamily+'|'+
      getComputedStyle(document.querySelector('.xterm-rows')).fontFamily`);
    assert.ok(font.split('|')[0].startsWith(font.split('|')[1]),'editor uses the terminal font stack first: '+font);
    console.log('PASS Monaco loads from local files under CSP and shows a UTF-8 file');

    // 2. Edit, dirty markers, save with ⌘S, Chinese content.
    await focusEditor();
    await type('新增：中文输入 ');
    await waitFor(shows('新增：中文输入 第一行'),'typed text');
    assert.equal((await tab('notes.txt')).dirty,true);
    assert.match(await call('status'),/^未保存/);
    assert.equal(await js('window.agentTermHasDrafts()'),true);
    assert.ok((await call('text','#status')).includes('有未保存文件'));
    await click('[data-act="file"]');
    await waitFor(()=>call('has','#tree button[title="notes.txt"] .dot.on'),'draft dot in the tree');
    await click('[data-act="edit"]');
    await waitFor(shows('新增：中文输入'),'draft survives a panel switch');
    key('s',['meta']);
    await waitFor(()=>disk('notes.txt')==='新增：中文输入 第一行：你好，世界\nsecond line\n','⌘S writes the file');
    await waitFor(async()=>!(await tab('notes.txt')).dirty,'saved tab is clean');
    assert.equal(await js('window.agentTermHasDrafts()'),false);
    console.log('PASS edit, draft markers, ⌘S save, Chinese text');

    // 3. Input method: one committed string, none of the intermediate keys.
    web.debugger.attach('1.3');
    try {
      await focusEditor();
      for (const text of ['n','ni','ni h','ni hao'])
        await web.debugger.sendCommand('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
      await web.debugger.sendCommand('Input.insertText',{text:'你好'});
    } finally { web.debugger.detach(); }
    await waitFor(shows('你好'),'composed text');
    await delay(200);
    key('s',['meta']);
    await waitFor(()=>disk('notes.txt')==='新增：中文输入 你好第一行：你好，世界\nsecond line\n','composition committed exactly once at the cursor')
      .catch(error=>{ throw Error(error.message+': '+JSON.stringify(disk('notes.txt'))); });
    assert.ok(!/ni ?h/.test(disk('notes.txt')),'no pinyin keys leaked into the file: '+JSON.stringify(disk('notes.txt')));
    console.log('PASS input method composition commits once');

    // 4. CRLF file keeps its line endings.
    await openFromTree('win.txt');
    await waitFor(shows('beta 中文'),'CRLF file');
    assert.match(await call('status'),/CRLF/);
    await focusEditor();
    await type('新行');
    key('Enter');
    await type('尾巴');
    await waitFor(shows('尾巴alpha'),'edit in CRLF file');
    key('s',['meta']);
    await waitFor(()=>disk('win.txt')==='新行\r\n尾巴alpha\r\nbeta 中文\r\ngamma\r\n','CRLF preserved')
      .catch(error=>{ throw Error(error.message+': '+JSON.stringify(disk('win.txt'))); });
    console.log('PASS CRLF line endings are preserved on save');

    // 5. Tabs keep cursor, scroll position and undo history per file.
    await openFromTree('long.txt');
    await waitFor(shows('line 1'),'long file');
    await focusEditor();
    ends();
    await waitFor(shows('line 400'),'scrolled to the end');
    await type('tail');
    await waitFor(async()=>(await tab('long.txt')).dirty,'long.txt draft');
    const position=(await call('status')).match(/行 \d+，列 \d+/)[0], top=await call('firstNumber');
    assert.ok(top>300,'scrolled: first visible line '+top);
    await click('#ftabs .ftab:nth-child(1) button');
    await waitFor(shows('第一行'),'back on first tab');
    assert.deepEqual((await call('tabs')).map(item=>[item.name,item.current,item.dirty]),
      [['notes.txt',true,false],['win.txt',false,false],['long.txt',false,true]]);
    await click('#ftabs .ftab:nth-child(3) button');
    await waitFor(shows('tail'),'draft kept in its tab');
    assert.equal((await call('status')).match(/行 \d+，列 \d+/)[0],position,'cursor restored');
    assert.equal(await call('firstNumber'),top,'scroll position restored');
    await shot('1-tabs');
    await focusEditor();
    key('z',['meta']);
    await waitFor(async()=>!(await tab('long.txt')).dirty,'undo history kept across tab switches');
    // The dirty flag flips before the view repaints, so wait for the rendered lines.
    await waitFor(async()=>!(await lines()).some(line=>line.includes('tail')),'undone text gone from view');
    key('z',['meta','shift']);
    await waitFor(async()=>(await tab('long.txt')).dirty,'redo');
    console.log('PASS tabs keep cursor, scroll and undo history; ⌘Z and ⇧⌘Z work');

    // 6. Closing a tab with unsaved changes asks first.
    await js('window.__answer=false;window.__confirms.length=0');
    await click('#ftabs .ftab:nth-child(3) [data-act^="closeTab"]');
    assert.equal((await call('tabs')).length,3,'refused close keeps the tab');
    assert.match((await js('window.__confirms'))[0],/关闭 long\.txt/);
    await js('window.__answer=true;window.__confirms.length=0');
    await click('#ftabs .ftab:nth-child(2) [data-act^="closeTab"]');
    assert.deepEqual(await js('window.__confirms'),[],'clean tab closes without a prompt');
    await click('#ftabs .ftab:nth-child(2) [data-act^="closeTab"]');
    assert.equal((await js('window.__confirms')).length,1);
    assert.deepEqual((await call('tabs')).map(item=>item.name),['notes.txt']);
    assert.equal(await js('window.agentTermHasDrafts()'),false);
    assert.equal(disk('long.txt').includes('tail'),false,'discarded draft never reached the disk');
    console.log('PASS closing an unsaved tab needs confirmation');

    // 7a. External change without a draft: silent refresh, cursor stays.
    await waitFor(shows('second line'),'notes tab');
    await focusEditor();
    starts();
    key('Down');
    key('Right');key('Right');key('Right');
    await waitFor(async()=>/行 2，列 4/.test(await call('status')),'cursor placed');
    write('notes.txt','changed outside\nsecond line 外部修改\nthird\n');
    await recheck();
    await waitFor(shows('second line 外部修改'),'silent reload of an unmodified file',8000);
    assert.match(await call('status'),/^行 2，列 4/);
    assert.equal((await tab('notes.txt')).dirty,false);
    assert.equal(await call('has','#stale:not([hidden])'),false);
    console.log('PASS external change without a draft reloads in place');

    // 7b. With a draft: non-modal bar, compare, keep.
    await focusEditor();
    await type('草稿');
    await waitFor(async()=>(await tab('notes.txt')).dirty,'draft');
    write('notes.txt','changed outside\nagent rewrote this line\nthird\nfourth\n');
    await recheck();
    await waitFor(()=>call('has','#stale:not([hidden])'),'external change bar',8000);
    assert.equal(await js('Boolean(document.querySelector("dialog[open]"))'),false,'the bar is not modal');
    assert.deepEqual(await js(`[...document.querySelectorAll('#stale button')].map(button=>button.textContent.trim())`),
      ['对比','重新读取（放弃草稿）','保留草稿']);
    assert.ok(await shows('草稿')(),'draft untouched');
    await shot('2-stale-bar');
    await click('[data-act="compare"]');
    const sides=await waitFor(()=>js(`(()=>{
      const box=name=>document.querySelector('#editorHost .monaco-diff-editor .editor.'+name)?.getBoundingClientRect();
      const a=box('original'),b=box('modified');
      const marks=document.querySelectorAll('#editorHost .monaco-diff-editor .line-insert, #editorHost .monaco-diff-editor .line-delete').length;
      return a&&b&&a.width>200&&b.width>200&&b.left>=a.right-2&&marks ? {a:a.width,b:b.width,marks} : null;
    })()`),'side-by-side diff computed by the editor worker');
    assert.ok(sides.marks>0);
    const side=name=>js(`[...document.querySelectorAll('#editorHost .editor.${name} .view-line')].map(line=>line.textContent.replace(/\\u00a0/g,' ')).join('|')`);
    assert.ok((await side('original')).includes('agent rewrote this line'),'left side is the disk version');
    assert.ok((await side('modified')).includes('草稿'),'right side is the draft');
    await shot('3-compare');
    await click('[data-act="compare"]');
    await waitFor(async()=>!(await call('has','#editorHost .monacoHost > div:not([hidden]) .monaco-diff-editor')),'back to the editor');
    await click('[data-act="keepDraft"]');
    await waitFor(async()=>!(await call('has','#stale:not([hidden])')),'bar dismissed');
    assert.equal((await tab('notes.txt')).dirty,true);
    assert.equal(disk('notes.txt'),'changed outside\nagent rewrote this line\nthird\nfourth\n','keeping the draft writes nothing');
    key('s',['meta']);
    // The kept draft (old text plus the edit) now replaces the newer disk version, as chosen.
    await waitFor(()=>disk('notes.txt')==='changed outside\nsec草稿ond line 外部修改\nthird\n','kept draft can be saved afterwards');
    await waitFor(async()=>!(await tab('notes.txt')).dirty,'saved');
    console.log('PASS external change with a draft: bar, side-by-side compare, keep draft');

    // 7c. A save racing an external change is refused; reload discards the draft.
    await focusEditor();
    await type('再改');
    await waitFor(async()=>(await tab('notes.txt')).dirty,'second draft');
    write('notes.txt','disk wins\n');
    key('s',['meta']);
    await waitFor(()=>call('has','#stale:not([hidden])'),'refused save raises the bar');
    assert.match(await call('text','#toast'),/文件已在外部更改/);
    assert.equal(disk('notes.txt'),'disk wins\n','conflicting save did not overwrite the file');
    await click('[data-act="discardDraft"]');
    await waitFor(shows('disk wins'),'reloaded from disk');
    await waitFor(async()=>!(await tab('notes.txt')).dirty&&!(await call('has','#stale:not([hidden])')),'draft discarded');
    console.log('PASS conflicting save is refused; reload discards the draft');

    // 8. ⌘P quick open over git ls-files, with a line number.
    key('p',['meta']);
    await waitFor(()=>call('has','dialog[open] #quickQuery'),'quick open dialog');
    // The loaded tree answers at once; the full Git index replaces it when it arrives.
    await waitFor(async()=>{
      const titles=await js(`[...document.querySelectorAll('#results button')].map(button=>button.title)`);
      return titles.includes('sub/deep/target.js')&&!titles.includes('ignored.log')&&titles;
    },'file index from git ls-files, without the ignored files the tree knows');
    await type('sdtarg:3');
    await waitFor(async()=>(await js(`document.querySelector('#results button')?.title`))==='sub/deep/target.js','fuzzy match');
    await shot('4-quick-open');
    key('Enter');
    await waitFor(async()=>(await tab('target.js'))?.current,'quick open result');
    await waitFor(async()=>/^行 3，列 1 .* javascript/.test(await call('status')),'opened at the requested line');
    console.log('PASS ⌘P quick open with fuzzy match and :line');

    // 9. Grammar highlighting by extension and file name, through the same tokenizers as the editor.
    const plainLanguages=[];
    for (const [name,source] of samples) {
      const html=await js('window.agentTermEditor.colorize('+JSON.stringify(source)+','+JSON.stringify(name)+')');
      assert.equal(html.length,source.split('\n').length,name+': one entry per line');
      if (new Set(html.join('').match(/mtk\d+/g)).size<2) plainLanguages.push(name);
    }
    assert.deepEqual(plainLanguages,[],'languages without token colours');
    console.log('PASS grammar highlighting for '+samples.length+' sample files');

    // 9b. The editor view itself colours languages whose grammar arrives as a lazy chunk.
    for (const [name,language] of [['App.kt','kotlin'],['layout.xml','xml']]) {
      await openFromTree(name);
      await waitFor(async()=>new RegExp(language+'$').test(await call('status')),name+' language id');
      const colours=await waitFor(async()=>{
        const seen=await js(`[...new Set([...document.querySelectorAll('#editorHost .monacoHost > div:not([hidden]) .view-line span span')].map(node=>getComputedStyle(node).color))]`);
        return seen.length>=3 ? seen : null;
      },name+' coloured in the editor view');
      assert.ok(colours.length>=3,name+': '+colours);
      await shot('9-'+language);
    }
    console.log('PASS Kotlin and XML are coloured in the editor view');

    // 10. colorize() output is inert for untrusted text and bounded for large text.
    const hostile='<script>window.__pwned=6</script><img src=x onerror="window.__pwned=7"> & "q" \'s\'';
    for (const name of ['x.html','x.ts','x.md','x.txt','x.unknown']) {
      const [row]=await js('window.agentTermEditor.colorize('+JSON.stringify(hostile)+','+JSON.stringify(name)+')');
      assert.equal(row.replace(/<span class="mtk[a-z0-9]+(?: mtk[a-z0-9]+)*">|<\/span>/g,'').includes('<'),false,name+' leaves only span tags: '+row);
      assert.equal(await js(`(()=>{const d=document.createElement('div');d.innerHTML=${JSON.stringify(row)};
        return d.textContent===${JSON.stringify(hostile)}&&!d.querySelector(':not(span)')&&![...d.querySelectorAll('*')].some(n=>[...n.attributes].some(a=>a.name!=='class'))})()`),true,name+' round-trips as text');
    }
    const huge=await js(`window.agentTermEditor.colorize('const a = "<b>";\\n'.repeat(20000),'x.ts').then(rows=>[rows.length,rows[0]])`);
    assert.deepEqual(huge,[20001,'const a = &#34;&#60;b&#62;&#34;;'],'over the limit: escaped, uncoloured');
    console.log('PASS colorize() escapes untrusted text and caps large input');

    // 11. Semantic highlighting for TypeScript; no type-error squiggles in single-file mode.
    await openFromTree('sem.ts');
    await waitFor(async()=>/typescript$/.test(await call('status'))&&(await call('tokens'))>2,'TypeScript grammar');
    const paint=word=>call('paint',word);
    const distinct=await waitFor(async()=>{
      const p={person:await paint('person'),local:await paint('local'),other:await paint('other'),Greeter:await paint('Greeter'),
        Speaker:await paint('Speaker'),greet:await paint('greet'),Tone:await paint('Tone'),prefix:await paint('prefix')};
      // Two words may already differ while the tokens are still arriving; the italic parameter says they are in.
      return p.person&&p.local&&p.person!==p.local&&p.Greeter!==p.Speaker&&/italic/.test(p.person) ? p : null;
    },'semantic tokens from the TypeScript worker',30000);
    assert.notEqual(distinct.person,distinct.local,'parameter vs local variable');
    assert.notEqual(distinct.local,distinct.other,'const vs let (readonly modifier)');
    assert.notEqual(distinct.Greeter,distinct.Speaker,'class vs interface');
    assert.notEqual(distinct.Tone,distinct.Greeter,'enum vs class');
    assert.notEqual(distinct.greet,distinct.local,'function vs variable');
    assert.notEqual(distinct.prefix,distinct.local,'property vs variable');
    assert.match(distinct.person,/italic/,'parameters are italic');
    // The context menu is drawn in a shadow root beside the editor: the theme's colours must reach its host.
    assert.match(await js(`getComputedStyle(document.querySelector('.monacoHost>div')).getPropertyValue('--vscode-menu-background')`),/#[0-9a-f]{6}/i,'menu colours are defined where the context menu is hosted');
    await delay(1500);
    assert.equal(await call('has','#editorHost .squiggly-error'),false,'unresolved imports and types are not reported');
    await shot('5-semantic');
    await openFromTree('bad.ts');
    await waitFor(()=>call('has','#editorHost .squiggly-error'),'syntax errors are still reported');
    await openFromTree('broken.json');
    await waitFor(()=>call('has','#editorHost .squiggly-error'),'JSON worker reports the syntax error');
    console.log('PASS TypeScript semantic tokens; syntax-only diagnostics; JSON worker');

    // 12. From review to the editor at the changed line.
    write('long.txt',disk('long.txt').replace('line 250\n','line 250 changed\n'));
    await click('[data-act="review"]');
    await waitFor(async()=>(await call('text','#diff')||'').includes('line 250 changed'),'diff in review');
    // The diff lines are re-rendered through colorize(): same text, only inert spans.
    await waitFor(()=>js(`document.querySelectorAll('#diff .line.add > .code').length>0`),'diff lines tinted');
    const tinted=await js(`(()=>{const rows=[...document.querySelectorAll('#diff .line > .code')];
      return {text:rows.map(row=>row.textContent),other:rows.reduce((n,row)=>n+row.querySelectorAll(':not(span)').length,0)}})()`);
    assert.ok(tinted.text.some(line=>line.startsWith('+')&&line.includes('line 250 changed')),'tinted line keeps its sign and text');
    assert.equal(tinted.other,0,'only spans inside tinted diff lines');
    console.log('PASS review diff lines are syntax coloured without changing their text');
    await click('[data-act^="editDiff:"]');
    await waitFor(async()=>(await tab('long.txt'))?.current,'opened from review');
    await waitFor(async()=>/^行 250，/.test(await call('status')),'cursor on the changed line');
    assert.ok(await shows('line 250 changed')());
    console.log('PASS review opens the editor at the changed line');

    // 13. Read-only previews are inert.
    await openFromTree('readme.md');
    await click('[data-act="preview"]');
    await waitFor(()=>call('has','#editorHost .preview.markdown h1'),'Markdown preview');
    const preview=await js(`(()=>{const view=document.querySelector('#editorHost .preview');
      return {html:view.innerHTML,risky:view.querySelectorAll('script,img,iframe,[onerror],[href]').length}})()`);
    assert.equal(preview.risky,0,'sanitised: '+preview.html);
    assert.ok(preview.html.includes('<strong>加粗</strong>'));
    assert.ok(preview.html.includes('&lt;script&gt;window.__pwned=1&lt;/script&gt;'),'raw HTML in Markdown is shown as text');
    await shot('6-markdown');
    await click('[data-act="preview"]');
    await openFromTree('logo.svg');
    await click('[data-act="preview"]');
    await waitFor(()=>call('has','#editorHost .preview.svg img'),'SVG preview');
    assert.equal(await js(`document.querySelectorAll('#editorHost .preview svg, #editorHost .preview script').length`),0,'SVG is an image, not DOM');
    assert.ok((await js(`document.querySelector('#editorHost .preview img').src`)).startsWith('data:image/svg+xml'));
    await waitFor(()=>js(`document.querySelector('#editorHost .preview img').naturalWidth>0`),'SVG image decodes');
    await delay(200);
    assert.equal(await js('window.__pwned'),undefined,'nothing from previews or colorize executed');
    console.log('PASS Markdown and SVG previews render without executing content');

    // 13b. Semantic highlighting from a language server installed on this machine (clangd).
    // Off until the project opts in; switching it off again stops the server.
    const clangd=['/usr/bin/clangd','/opt/homebrew/bin/clangd','/usr/local/bin/clangd'].find(file=>fs.existsSync(file));
    if (!clangd || process.platform==='win32') console.log('SKIP language server highlighting: clangd is not installed');
    else {
      const servers=()=>{ try { return execFileSync('/usr/bin/pgrep',['-P',String(process.pid),'-f','clangd'],{encoding:'utf8'}).trim().split('\n').filter(Boolean); } catch { return []; } };
      await openFromTree('sem.c');
      await waitFor(async()=>(await call('text','#langChip'))==='启用语言服务','the offer to switch language services on');
      await delay(500);
      assert.deepEqual(servers(),[],'no server before the project opts in');
      assert.equal(await paint('first'),await paint('total'),'grammar alone cannot tell a parameter from a local');
      await click('#langChip [data-act="languageAsk"]');
      await waitFor(()=>call('has','dialog[open] [data-act="languageOn"]'),'language services dialog');
      assert.match(await call('text','dialog[open]'),/clangd[^]*已安装[^]*只为可信的项目启用/,'the dialog names the server and the risk');
      await shot('7-language-dialog');
      await click('dialog[open] [data-act="languageOn"]');
      const served=await waitFor(async()=>{
        const p={first:await paint('first'),total:await paint('total'),add:await paint('add'),chip:await call('text','#langChip')};
        // Words are repainted one by one: wait for the parameter's own look, not for any difference.
        return /italic/.test(p.first||'')&&p.total&&p.first!==p.total&&p.chip==='语义 · clangd' ? p : null;
      },'semantic tokens from clangd',40000);
      assert.match(served.first,/italic/,'parameters are italic: '+served.first);
      assert.notEqual(served.add,served.total,'function vs variable');
      assert.equal(servers().length,1,'one clangd for the project');
      // Diagnostics, hover and go to definition from the same server.
      const row=disk('diag.c').split('\n')[4], column=word=>row.indexOf(word)+1;
      const place=async word=>{ await js('window.agentTermEditor.reveal(5,'+(column(word)+1)+')'); await delay(150); };
      await openFromTree('diag.c');
      await waitFor(async()=>/^1 个错误/.test(await call('text','#problems')||''),'the undeclared name is counted in the status bar',40000);
      // The count is set from the markers; the underline is painted a frame later.
      await waitFor(()=>call('has','#editorHost .squiggly-error'),'and underlined in the text',5000);
      assert.match(await call('status'),/ · c$/,'the status line itself is unchanged');
      await click('#problems [data-act="nextProblem"]');
      await waitFor(async()=>(await call('status')).includes('行 5，列 '+column('missing_name')+' '),'the problem is reached at its UTF-16 column');
      await waitFor(async()=>/missing_name/.test(await call('text','#editorHost .marker-widget')||await call('text','.monaco-editor .zone-widget')||''),'the message is shown');
      key('Escape');
      // A real pointer resting on the call, which sits after the emoji on its line.
      // The name is brought into view first and looked up each time: the editor scrolled sideways to the
      // problem, and in a narrow window the call could be left under the line numbers.
      // From the start of the line to the call after it: this one then sits inside, not under the ruler at the edge.
      await js('window.agentTermEditor.reveal(5,1)'); await delay(150);
      await place('shared(2)');
      const spot=()=>js(`(()=>{ const line=[...document.querySelectorAll('#editorHost .view-line')].find(node=>node.textContent.includes('use(void)'));
        const span=line&&[...line.querySelectorAll('span span')].find(node=>node.textContent.trim()==='helper'), box=span&&span.getBoundingClientRect();
        if(!box)return null; const x=Math.round(box.left+box.width/2),y=Math.round(box.top+box.height/2); const top=document.elementFromPoint(x,y); return {x,y,hit:top===span,top:top&&String(top.className)+' '+top.textContent.slice(0,40)}; })()`);
      await waitFor(async()=>(await spot())?.hit,'the call is its own token, in view')
        .catch(async error=>{ throw Error(error.message+' '+JSON.stringify(await spot())); });
      const hover='.monaco-hover:not(.hidden) .hover-contents';
      await waitFor(async()=>{
        const at=await spot();
        if (!at?.hit) return false;
        web.sendInputEvent({type:'mouseMove',x:at.x-1,y:at.y});
        web.sendInputEvent({type:'mouseMove',x:at.x,y:at.y});
        await delay(700);
        return /helper/.test(await call('text',hover)||'');
      },'hover text from clangd',20000);
      assert.equal(await js(`document.querySelectorAll('.monaco-hover img, .monaco-hover script, .monaco-hover [onerror], .monaco-hover a[href^="command:"], .monaco-hover a[data-href^="command:"]').length`),0,
        'hover content is text: '+await js(`document.querySelector('.monaco-hover .hover-contents').innerHTML`));
      await shot('8a-language-hover');
      web.sendInputEvent({type:'mouseMove',x:5,y:5});
      await place('helper(1)');
      key('F12');
      await waitFor(async()=>(await call('status')).includes('行 4，列 12 '),'definition in the same file moves the cursor');
      await place('shared(2)');
      key('F12');
      await waitFor(async()=>(await tab('diag.h'))?.current,'definition in another file of the project opens it');
      await waitFor(async()=>(await call('status')).includes('行 1，列 5 '),'at the line and column of the name');
      await openFromTree('diag.c');
      await place('size_t');
      const before=(await call('tabs')).length;
      key('F12');
      await waitFor(async()=>/定义在项目目录之外（.+），未打开/.test(await call('text','#toast')||''),'a definition in the toolchain is named, not opened',20000);
      assert.equal((await call('tabs')).length,before,'no tab for a file outside the project');
      assert.equal(await js('window.__pwned'),undefined,'nothing from a hover executed');
      await openFromTree('sem.c');
      console.log('PASS clangd diagnostics, hover and go to definition; a target outside the project is not opened');
      // An edit is followed: the new parameter gets the parameter colour without reopening the file.
      await focusEditor();
      starts();
      await delay(150);
      await type('static int twice(int value) { return value * 2; }\n');
      await waitFor(async()=>{ const value=await paint('value'); return value&&value===served.first; },'tokens follow an edit',30000);
      await shot('8-language-semantic');
      key('z',['meta']);
      await click('#langChip [data-act="languageAsk"]');
      await waitFor(()=>call('has','dialog[open] [data-act="languageOff"]'),'switch off offered');
      await click('dialog[open] [data-act="languageOff"]');
      await waitFor(async()=>!servers().length&&(await call('text','#langChip'))==='启用语言服务','server stopped with the switch',15000);
      await openFromTree('diag.c');
      await waitFor(async()=>(await call('text','#problems'))===''&&!(await call('has','#editorHost .squiggly-error')),'diagnostics go away with the server');
      await openFromTree('sem.c');
      for (let i=0;i<4&&(await tab('sem.c'))?.dirty;i++) { key('z',['meta']); await delay(200); }
      console.log('PASS clangd semantic tokens after opt-in, followed an edit, and stopped with the switch');
    }

    // 14. A file at the size limit.
    const started=Date.now();
    await openFromTree('big.txt');
    await waitFor(shows('大文件的一行内容'),'2 MiB file');
    const elapsed=Date.now()-started;
    assert.ok(elapsed<5000,'2 MiB file took '+elapsed+' ms');
    await focusEditor();
    ends();
    await delay(150);
    await type('END');
    key('s',['meta']);
    await waitFor(()=>disk('big.txt').endsWith('END'),'save a large file');
    console.log('PASS 2 MiB file opened and rendered in '+elapsed+' ms ('+(fs.statSync(path.join(project,'big.txt')).size-3)+' bytes)');

    await delay(300);
    assert.deepEqual(violations,[],'CSP violations in the console');
    assert.deepEqual(await js('window.__csp'),[],'CSP violation events');
    assert.deepEqual(errors,[],'console errors');
    console.log('PASS no CSP violations or console errors with Monaco and its three workers');
  } catch (error) {
    await shot('failure').catch(()=>{});
    console.error('console errors:',errors.slice(0,5),'CSP:',violations.slice(0,5));
    throw error;
  } finally {
    web.off('console-message',onConsole);
    await sessions.call('terminate',{id}).catch(()=>{});
  }
}
module.exports={run};
