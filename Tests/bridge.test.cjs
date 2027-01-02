'use strict';
// Web/bridge.js against a scripted xterm and IPC: replay guard, input method
// text, resize coalescing, notices and the search bar during composition.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {randomUUID}=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../Web/bridge.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

function load({unicode=true,hooks}={}) {
  const calls=[], terminals=[], menus=[], held=[];
  let holdResize=false;
  class Terminal {
    constructor(options) {
      this.options=options; this.cols=80; this.rows=24; this.addons=[]; this.writes=[]; this.lines=[];
      this.unicode={activeVersion:'6'}; this.pending=[]; this.manual=false;
      terminals.push(this);
    }
    open() {} focus() {} clearSelection() {}
    loadAddon(addon) { this.addons.push(addon); }
    resize(cols,rows) { this.cols=cols; this.rows=rows; this.size?.({cols,rows}); }
    onResize(callback) { this.size=callback; }
    onData(callback) { this.data=callback; }
    onBinary(callback) { this.binary=callback; }
    write(bytes,callback) {
      this.writes.push(Buffer.from(bytes));
      if(this.manual) this.pending.push(callback); else callback?.();
    }
    writeln(text) { this.lines.push(text); }
    paste(text) { this.data(text); }
    dispose() {}
  }
  const element=()=>({style:{},hidden:false,children:[],append(...items){this.children.push(...items);},focus(){this.focused=true;},select(){}});
  const ctx={Terminal,TextEncoder,console,atob,btoa,crypto:{randomUUID},
    addEventListener(type,handler){ if(type==='menu') menus.push(handler); },
    document:{createElement:element,querySelector:()=>null},
    SearchAddon:{SearchAddon:class{ constructor(){ctx.search=this;this.found=[];} findNext(text){this.found.push(['next',text]);return true;} findPrevious(text){this.found.push(['previous',text]);return true;} }},
    ResizeObserver:class{observe(){}disconnect(){}},
    desktop:{invoke(op,args){
      calls.push({op,args});
      if(op==='resize'&&holdResize) return new Promise(resolve=>held.push(resolve));
      return Promise.resolve(true);
    }}};
  if(unicode) ctx.Unicode11Addon={Unicode11Addon:class{}};
  ctx.window=ctx;
  vm.runInNewContext(source,ctx);
  const host={addEventListener(){},append(item){this.bar=item;},clientWidth:980,clientHeight:600,
    querySelector:()=>({getBoundingClientRect:()=>({width:720,height:480})})};
  const exits=[];
  const view=ctx.mountTerminal(host,{id:randomUUID(),project:'/tmp',agent:'shell'},code=>exits.push(code),hooks);
  const term=terminals[0], token=calls[0].args.token;
  return {ctx,calls,term,token,view,host,exits,menus,held,
    hold(value){holdResize=value;},
    receive:event=>ctx.agentTermReceive(token,event),
    inputs:()=>calls.filter(c=>c.op==='input').map(c=>Buffer.from(c.args.data,'base64').toString()),
    b64:text=>Buffer.from(text).toString('base64')};
}

test('emoji width table is enabled when the add-on is bundled and optional otherwise',()=>{
  const b=load();
  assert.equal(b.term.options.allowProposedApi,true);
  assert.equal(b.term.unicode.activeVersion,'11');
  assert.equal(b.term.addons.length,2);
  const legacy=load({unicode:false});
  assert.equal(legacy.term.unicode.activeVersion,'6');
});

test('replies generated while a snapshot is parsed never reach the shell, in every chunk',async()=>{
  const b=load();
  b.term.manual=true;
  const first=b.receive({replay:b.b64('part one \x1b[?1004h')});
  b.term.data('\x1b[O');           // xterm answers the restored focus mode.
  b.term.binary('\x1b[M !!');
  b.term.pending.shift()();
  assert.equal(await first,true,'each replay chunk is acknowledged after it is parsed');
  const second=b.receive({replay:b.b64('part two \x1b[c')});
  b.term.data('\x1b[?1;2c');
  b.term.pending.shift()();
  await second;
  b.receive({ready:true});
  await tick();
  assert.deepEqual(b.inputs(),[],'nothing leaked');
  b.term.data('ls\r');
  assert.deepEqual(b.inputs(),['ls\r'],'typing works once the replay is done');
  assert.equal(Buffer.concat(b.term.writes).toString(),'part one \x1b[?1004hpart two \x1b[c');
});

test('live output is acknowledged only after xterm has parsed it',async()=>{
  const b=load();
  b.receive({ready:true});
  b.term.manual=true;
  let done=false;
  const packet=b.receive({data:b.b64('output')}).then(()=>{done=true;});
  await tick();
  assert.equal(done,false,'backpressure reaches the worker through the acknowledgement');
  b.term.pending.shift()();
  await packet;
  assert.equal(done,true);
});

test('input method results are sent once as UTF-8, queued before ready and blocked after exit',async()=>{
  const b=load();
  b.term.data('你好');                    // Committed before the PTY is ready.
  assert.deepEqual(b.inputs(),[]);
  b.receive({ready:true});
  b.term.data('，世界。');                // Full-width punctuation.
  b.term.data('👍🏽 e\u0301');              // Astral and combining characters.
  b.term.binary('\xff\x00');
  assert.deepEqual(b.inputs().slice(0,3),['你好','，世界。','👍🏽 e\u0301']);
  assert.deepEqual([...Buffer.from(b.calls.filter(c=>c.op==='input')[3].args.data,'base64')],[255,0]);
  b.view.write('第一行\n第二行\x1b[31m');  // Review text becomes a draft without Return or escapes.
  assert.equal(b.inputs().at(-1),'第一行 第二行 [31m');
  b.receive({exit:0});
  const count=b.inputs().length;
  b.term.data('迟到');
  assert.equal(b.inputs().length,count);
  assert.equal(b.term.options.disableStdin,true);
  assert.deepEqual(b.exits,[0]);
});

test('a multi-line draft keeps its lines only inside a bracketed paste, and cannot end the paste itself',async()=>{
  const b=load();
  b.receive({ready:true});
  assert.equal(b.view.pastes(),false,'the program has not asked for bracketed paste');
  b.view.write('第一行\n\t第二行',true);
  assert.equal(b.inputs().at(-1),'第一行 第二行','without the mode every control character is a space');
  b.term.modes={bracketedPasteMode:true};
  assert.equal(b.view.pastes(),true);
  // ESC, the 8-bit CSI and the end-of-paste sequence are taken apart; line feeds and tabs are text.
  b.view.write('a\r\n\tb\x1b[201~\rc\u009b201~\x03d\n\n',true);
  assert.equal(b.inputs().at(-1),'a\n\tb [201~\nc 201~ d','no Return at the end, no way out of the paste');
  b.view.write('一行\n两行');
  assert.equal(b.inputs().at(-1),'一行 两行','a single-line draft never carries a line break');
  b.receive({exit:0});
  assert.equal(b.view.pastes(),false);
});

test('a missing CLI is reported to the page along with the error',async()=>{
  let missing=0;
  const b=load({hooks:{missing(){missing++;}}});
  b.receive({error:'连接已断开。'});
  assert.equal(missing,0,'other errors are not a missing CLI');
  b.receive({exit:127,error:'未找到 aider CLI，请先安装并配置 PATH。',missing:true});
  assert.equal(missing,1);
  assert.match(b.term.lines.join('\n'),/未找到 aider CLI/);
  assert.deepEqual(b.exits,[127]);
});

test('a burst of resizes sends the first and the newest size only',async()=>{
  const b=load();
  b.term.resize(100,30);            // Before ready: nothing is sent yet.
  assert.equal(b.calls.filter(c=>c.op==='resize').length,0);
  b.hold(true);
  b.receive({ready:true});
  const sent=()=>b.calls.filter(c=>c.op==='resize').map(c=>[c.args.cols,c.args.rows]);
  assert.deepEqual(sent(),[[100,30]],'current size announced when the PTY is ready');
  for(let i=0;i<60;i++) b.term.resize(60+i,20+i%7);
  assert.equal(sent().length,1,'one request in flight');
  b.held.shift()(true);
  await tick();
  assert.deepEqual(sent(),[[100,30],[119,23]]);
  b.held.shift()(true);
  await tick();
  assert.equal(sent().length,2,'nothing further once the newest size is delivered');
  b.receive({exit:3});
  b.hold(false);
  b.term.resize(50,10);
  assert.equal(sent().length,2,'no resize after exit');
});

test('notices, errors and lost connections are shown and control characters are neutralised',()=>{
  const b=load();
  b.receive({notice:'之前的后台进程已意外结束\x1b[2J\x07'});
  assert.ok(b.term.lines[0].includes('之前的后台进程已意外结束 [2J '));
  assert.ok(!b.term.lines[0].slice(5,-4).includes('\x1b'));
  b.receive({error:'此会话已在另一处重新连接。',exit:-1});
  assert.ok(b.term.lines[1].includes('此会话已在另一处重新连接。'));
  assert.ok(b.term.lines[2].includes('连接中断'));
  assert.deepEqual(b.exits,[-1]);
  b.receive({notice:'late'});
  assert.equal(b.term.lines.length,3);
});

test('search bar leaves Return and Escape to the input method while composing',()=>{
  const b=load();
  b.menus[0]({detail:'find'});
  assert.equal(b.menus.length,1);
  b.ctx.agentTermReceive(b.token,{ready:true});
  b.term.focus=()=>{ b.focused=true; };
  b.view.focus();
  b.menus[0]({detail:'find'});
  const bar=b.host.bar, input=bar.children[0];
  let stopped=0;
  const key=(init)=>input.onkeydown({stopPropagation(){stopped++;},...init});
  input.value='zhong';
  key({key:'Enter',isComposing:true,keyCode:229});
  key({key:'Escape',isComposing:true,keyCode:229});
  key({key:'Process',keyCode:229});
  assert.deepEqual(b.ctx.search.found,[],'no search while candidates are open');
  assert.equal(bar.hidden,false,'Escape closes the candidate window, not the search bar');
  input.value='中文';
  key({key:'Enter',keyCode:13});
  key({key:'Enter',keyCode:13,shiftKey:true});
  assert.deepEqual(b.ctx.search.found,[['next','中文'],['previous','中文']]);
  key({key:'Escape',keyCode:27});
  assert.equal(bar.hidden,true);
  assert.equal(stopped,6,'keys typed in the search bar never reach workspace shortcuts');
});
