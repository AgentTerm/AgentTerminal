// Terminal reliability in the real window: bundled xterm.js, preload, IPC,
// detached workers. Called from electron-smoke.cjs with its isolated profile.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

async function waitFor(check, label, ms=15000) {
  const until=Date.now()+ms;
  let last;
  while (Date.now()<until) {
    if (last=await check()) return last;
    await delay(50);
  }
  throw Error('Timed out: '+label);
}

// Runs inside the page. Only public workbench entry points and DOM events are used.
const helper = `(()=>{
  const terms=window.__terms={};
  const area=name=>terms[name].host.querySelector('.xterm-helper-textarea');
  window.__mount=(name,id,project)=>{
    const host=document.createElement('div');
    host.className='term';
    host.style.cssText='position:fixed;left:0;top:0;width:900px;height:520px;z-index:99999;background:#111215';
    document.body.append(host);
    const state=terms[name]={host,exit:null};
    state.view=window.mountTerminal(host,{id,project,agent:'shell'},code=>{state.exit=code;});
    state.view.focus();
    return true;
  };
  window.__rows=name=>[...terms[name].host.querySelectorAll('.xterm-rows > div')]
    .map(row=>row.textContent.replace(/\\u00a0/g,' ').trimEnd());
  window.__exit=name=>terms[name].exit;
  window.__focus=name=>{ terms[name].view.focus(); area(name).focus(); return document.activeElement===area(name); };
  window.__paste=(name,text)=>{ terms[name].view.write(text); return true; };
  // Input method simulation: the same DOM events Chromium sends for a pinyin composition.
  window.__compose=(name,steps,result)=>{
    const input=area(name), start=input.value;
    input.focus();
    input.dispatchEvent(new CompositionEvent('compositionstart',{data:''}));
    const seen=[];
    for (const step of steps) {
      input.dispatchEvent(new KeyboardEvent('keydown',{key:'Process',keyCode:229,which:229,bubbles:true,cancelable:true}));
      input.value=start+step;
      input.dispatchEvent(new CompositionEvent('compositionupdate',{data:step}));
      input.dispatchEvent(new InputEvent('input',{data:step,inputType:'insertCompositionText',isComposing:true,bubbles:true}));
      const view=terms[name].host.querySelector('.composition-view');
      const box=view.getBoundingClientRect(), home=input.getBoundingClientRect();
      seen.push({text:view.textContent.replace(/\\u200e/g,''),active:view.classList.contains('active'),top:box.top,left:box.left,inputTop:home.top,inputLeft:home.left});
    }
    input.value=start+result;
    input.dispatchEvent(new CompositionEvent('compositionend',{data:result}));
    input.dispatchEvent(new InputEvent('input',{data:result,inputType:'insertCompositionText',bubbles:true}));
    return seen;
  };
  // Full-width punctuation arrives without a composition: keydown 229, then an input event.
  window.__punctuate=(name,text)=>{
    const input=area(name);
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'Process',keyCode:229,which:229,bubbles:true,cancelable:true}));
    input.value+=text;
    input.dispatchEvent(new InputEvent('input',{data:text,inputType:'insertText',bubbles:true,composed:true}));
    return true;
  };
  window.__promptRow=(name,text)=>{
    const rows=[...terms[name].host.querySelectorAll('.xterm-rows > div')];
    const row=rows.findLast(item=>item.textContent.includes(text));
    return row ? row.getBoundingClientRect().top : null;
  };
  return true;
})()`;

async function run(win,store,sessions,project) {
  const web=win.webContents;
  const js=code=>web.executeJavaScript(code);
  const call=(name,...args)=>js('window.__'+name+'('+args.map(arg=>JSON.stringify(arg)).join(',')+')');
  const rows=name=>call('rows',name);
  const shows=(name,text)=>async()=>(await rows(name)).some(row=>row.includes(text));
  const fixture=path.join(__dirname,'fixtures','tui.cjs');
  const node="ELECTRON_RUN_AS_NODE=1 '"+process.execPath+"' '"+fixture+"' ";
  fs.writeFileSync(path.join(project,'.zshrc'),'PS1="$ "\nunsetopt PROMPT_SP\n');
  const first=randomUUID(), second=randomUUID();
  // Trusted key and mouse events, delivered the way Chromium delivers real ones.
  const key=async (name,keyCode)=>{
    web.focus();
    assert.equal(await call('focus',name),true);
    for (const type of keyCode.length===1 ? ['keyDown','char','keyUp'] : ['keyDown','keyUp']) web.sendInputEvent({type,keyCode});
  };
  const command=async (name,text)=>{ await call('paste',name,text); await key(name,'Return'); };
  const stable=async name=>{
    let before=await rows(name);
    return waitFor(async()=>{ await delay(200); const now=await rows(name); const same=JSON.stringify(now)===JSON.stringify(before); before=now; return same&&now; },'screen settles');
  };
  try {
    await js(helper);
    await call('mount','a',first,project);
    await waitFor(shows('a','$'),'shell prompt');

    // 1. Full-screen program, renderer crash, reconnect: the screen must be identical.
    await command('a',node+'alt 300');
    await waitFor(shows('a','TUI-READY-300'),'full-screen program');
    const before=await stable('a');
    assert.ok(before[0].includes('AgentTerm TUI'),'header row drawn: '+before[0]);
    assert.ok(before.some(row=>row.includes('✅ 完成 #'))&&before.some(row=>row.includes('🧪 测试 #')));
    web.forcefullyCrashRenderer();
    await waitFor(()=>js("Boolean(window.mountTerminal && document.querySelector('#nav button') && !window.__terms)").catch(()=>false),'renderer reload after crash');
    await js(helper);
    await call('mount','a',first,project);
    const after=await waitFor(async()=>{ const now=await rows('a'); return JSON.stringify(now)===JSON.stringify(before)&&now; },'identical screen after reconnect')
      .catch(async error=>{ assert.deepEqual(await rows('a'),before,'screen after reconnect'); throw error; });
    assert.equal(after.length,before.length);
    // Keyboard and mouse reporting were restored with the screen.
    await key('a','k');
    // Focus reporting was restored too, so the program first sees the focus-in report.
    await waitFor(async()=>(await rows('a')).some(row=>/TUI-READY-300 (<1b>\[I)?k/.test(row)),'key reaches the program after reconnect');
    web.sendInputEvent({type:'mouseDown',x:200,y:200,button:'left',clickCount:1});
    web.sendInputEvent({type:'mouseUp',x:200,y:200,button:'left',clickCount:1});
    await waitFor(shows('a','<1b>[<0;'),'SGR mouse report after reconnect');
    await key('a','q');
    await waitFor(async()=>!(await rows('a')).some(row=>row.includes('AgentTerm TUI')),'program exit restores the shell screen');
    console.log('PASS full-screen program survives a renderer crash: screen, keys and mouse mode');

    // 2. Input method: composition preview, a single commit, full-width punctuation.
    await command('a','clear');
    await delay(300);
    await call('focus','a');
    const steps=await call('compose','a',['n','ni','ni h','ni hao'],'你好');
    assert.deepEqual(steps.map(step=>step.text),['n','ni','ni h','ni hao'],'preview follows the composition');
    assert.ok(steps.every(step=>step.active));
    const top=await call('promptRow','a','$');
    assert.ok(Math.abs(steps[0].top-top)<=3,'preview sits on the cursor row: '+steps[0].top+' vs '+top);
    assert.ok(Math.abs(steps[0].inputTop-top)<=3&&steps[0].inputLeft<120,'hidden input, which anchors the candidate window, follows the cursor');
    await waitFor(shows('a','$ 你好'),'composed text reaches the shell');
    await call('punctuate','a','，');
    await waitFor(shows('a','$ 你好，'),'full-width punctuation');
    await delay(250);
    const prompt=(await rows('a')).findLast(row=>row.startsWith('$'));
    assert.equal(prompt,'$ 你好，','committed exactly once, nothing from the intermediate keys');
    web.sendInputEvent({type:'keyDown',keyCode:'U',modifiers:['control']});
    web.sendInputEvent({type:'keyUp',keyCode:'U',modifiers:['control']});
    console.log('PASS input method: preview position, single commit, full-width punctuation');

    // 3. Long output through IPC and acknowledgements.
    const started=Date.now();
    await command('a',node+'flood 16');
    const end=await waitFor(async()=>(await rows('a')).find(row=>row.startsWith('FLOOD-END ')),'16 MiB flood',90000);
    const seconds=(Date.now()-started)/1000, count=Number(end.split(' ')[1]);
    const shown=(await rows('a')).filter(row=>/^L\d{9} /.test(row)).map(row=>Number(row.slice(1,10)));
    assert.ok(shown.length>5);
    shown.forEach((n,i)=>assert.equal(n,count-shown.length+i,'last lines in order'));
    console.log('PASS 16 MiB of output rendered in '+seconds.toFixed(1)+' s ('+(16/seconds).toFixed(1)+' MiB/s), window responsive');

    // 4. Abnormal exits are reported in the terminal.
    await command('a','echo PID=$$=');
    const pid=await waitFor(async()=>(await rows('a')).join('\n').match(/PID=(\d+)=/),'shell pid');
    process.kill(Number(pid[1]),'SIGKILL');
    await waitFor(shows('a','进程已结束 · 137'),'kill -9 shown');
    assert.equal(await call('exit','a'),137);

    await call('mount','b',second,project);
    await waitFor(shows('b','$'),'second shell');
    await command('b','echo WORKER=$PPID=');
    const worker=await waitFor(async()=>(await rows('b')).join('\n').match(/WORKER=(\d+)=/),'worker pid');
    process.kill(Number(worker[1]),'SIGKILL');
    await waitFor(shows('b','连接中断'),'lost worker shown');
    assert.equal(await call('exit','b'),-1);
    await call('mount','c',second,project);
    await waitFor(shows('c','意外结束'),'restart after a crashed worker is announced');
    await waitFor(shows('c','$'),'fresh shell');
    await call('mount','d',second,project);
    await waitFor(shows('c','另一处重新连接'),'replaced view is told');
    assert.equal(await call('exit','c'),-1);
    await waitFor(shows('d','$'),'new view works');
    console.log('PASS kill -9, lost worker, restart notice and replaced view are all visible');
  } finally {
    for (const id of [first,second]) await sessions.call('terminate',{id}).catch(()=>{});
    await js("for (const t of Object.values(window.__terms||{})) t.host.remove()").catch(()=>{});
  }
}
module.exports={run};
