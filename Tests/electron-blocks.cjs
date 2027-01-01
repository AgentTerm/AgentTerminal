// Command blocks in the real window: bundled xterm.js with its DOM renderer,
// real zsh with the shell integration, preload, IPC and a detached worker.
// Call run(win,store,sessions,project) from electron-smoke.cjs, like electron-terminal.cjs.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { clipboard } = require('electron');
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

// Runs inside the page. Only public workbench entry points and the DOM are used.
const helper = `(()=>{
  const terms=window.__blockTerms={};
  window.__blockMount=(name,id,project,width)=>{
    const host=document.createElement('div');
    host.className='term';
    host.style.cssText='position:fixed;left:0;top:0;margin:0;width:'+width+'px;height:520px;z-index:99999;background:#071e24';
    document.body.append(host);
    const state=terms[name]={host,exit:null,cwd:'',sent:[]};
    state.view=window.mountTerminal(host,{id,project,agent:'shell'},code=>{state.exit=code;},
      {cwd:where=>{state.cwd=where;},send:text=>{state.sent.push(text);}});
    state.view.focus();
    return true;
  };
  window.__blockWidth=(name,width)=>{ terms[name].host.style.width=width+'px'; return true; };
  window.__blockFocus=name=>{ terms[name].view.focus(); const area=terms[name].host.querySelector('.xterm-helper-textarea'); area.focus(); return document.activeElement===area; };
  window.__blockPaste=(name,text)=>{ terms[name].view.write(text); return true; };
  window.__blockRows=name=>[...terms[name].host.querySelectorAll('.xterm-rows > div')].map(row=>row.textContent);
  // Everything a person could see: text rows, bars, the highlight and the tools, in window coordinates.
  window.__blockLook=name=>{
    const {host,view,cwd,sent}=terms[name];
    const box=el=>{ const r=el.getBoundingClientRect(); return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}; };
    const seen=el=>el.getClientRects().length>0;
    const tools=host.querySelector('.blockTools'), tint=host.querySelector('.blockTint');
    return {state:view.blocks(),cwd,sent,
      rows:[...host.querySelectorAll('.xterm-rows > div')].map(row=>({text:row.textContent.replace(/\\u00a0/g,' ').trimEnd(),...box(row)})),
      screen:box(host.querySelector('.xterm-screen')),
      bars:[...host.querySelectorAll('.blockBar')].filter(seen).map(bar=>({kind:bar.className.replace('blockBar ',''),...box(bar)})),
      tint:tint&&seen(tint) ? box(tint) : null,
      tools:tools&&seen(tools) ? {...box(tools),info:tools.querySelector('.blockInfo').textContent,
        buttons:[...tools.querySelectorAll('button')].map(button=>{ const r=button.getBoundingClientRect(); return {text:button.textContent,disabled:button.disabled,x:r.left+r.width/2,y:r.top+r.height/2}; })} : null,
      markup:host.querySelector('.blocks').innerHTML+(tools ? tools.innerHTML : '')};
  };
  return true;
})()`;

async function run(win,store,sessions,project) {
  const web=win.webContents;
  const js=code=>web.executeJavaScript(code);
  const call=(name,...args)=>js('window.__block'+name+'('+args.map(arg=>JSON.stringify(arg)).join(',')+')');
  const look=()=>call('Look','a');
  const fixture=path.join(__dirname,'fixtures','tui.cjs');
  const node="ELECTRON_RUN_AS_NODE=1 '"+process.execPath+"' '"+fixture+"' ";
  const mod=process.platform==='darwin' ? 'meta' : 'control';
  fs.writeFileSync(path.join(project,'.zshrc'),'PS1="$ "\nunsetopt PROMPT_SP\n');
  // The clipboard is the user's: remember it and put it back.
  const id=randomUUID(), kept=await clipboard.readText();
  const key=async (keyCode,modifiers=[])=>{
    web.focus();
    assert.equal(await call('Focus','a'),true);
    for (const type of keyCode.length===1&&!modifiers.length ? ['keyDown','char','keyUp'] : ['keyDown','keyUp']) web.sendInputEvent({type,keyCode,modifiers});
  };
  const command=async text=>{ await call('Paste','a',text); await key('Return'); };
  const click=async button=>{
    web.sendInputEvent({type:'mouseMove',x:Math.round(button.x),y:Math.round(button.y)});
    web.sendInputEvent({type:'mouseDown',x:Math.round(button.x),y:Math.round(button.y),button:'left',clickCount:1});
    web.sendInputEvent({type:'mouseUp',x:Math.round(button.x),y:Math.round(button.y),button:'left',clickCount:1});
    await delay(120);
  };
  const finished=count=>waitFor(async()=>{ const seen=await look(); return !seen.state.running&&seen.state.blocks.length===count&&seen.rows.findLast(row=>row.text)?.text==='$'&&seen; },count+' finished blocks');
  // Every bar starts on its block's prompt row, ends with its last row and stays in the gutter.
  const aligned=async(label)=>{
    await delay(150);
    const seen=await look(), top=seen.state.viewport, size=seen.rows.length;
    const visible=seen.state.blocks.filter(block=>block.end>top&&block.start<top+size);
    assert.equal(seen.bars.length,visible.length,label+': one bar per visible block');
    visible.forEach((block,i)=>{
      const first=seen.rows[Math.max(block.start,top)-top], last=seen.rows[Math.min(block.end,top+size)-1-top], bar=seen.bars[i];
      assert.ok(Math.abs(bar.top-first.top)<=1.5&&Math.abs(bar.bottom-last.bottom)<=1.5,label+': bar '+i+' spans '+bar.top+'..'+bar.bottom+', rows '+first.top+'..'+last.bottom);
      assert.ok(bar.right<=seen.screen.left+0.5&&bar.left>=0,label+': bar '+i+' is in the gutter, not over the text');
      if (block.start>=top) assert.ok(first.text.startsWith('$ '+block.command.slice(0,30)),label+': bar '+i+' starts at its command, row shows '+JSON.stringify(first.text));
      assert.equal(bar.kind.split(' ')[0],block.phase==='run' ? 'run' : block.exit===0 ? 'ok' : block.exit==null ? 'unknown' : 'fail',label);
    });
    return seen;
  };
  const hover=async index=>{
    const seen=await look(), block=seen.state.blocks[index], row=seen.rows[block.start-seen.state.viewport];
    web.sendInputEvent({type:'mouseMove',x:400,y:Math.round((row.top+row.bottom)/2)});
    return waitFor(async()=>{ const now=await look(); return now.tools&&Math.abs(now.tools.top-row.top)<=2&&now; },'tools for block '+index);
  };
  try {
    await js(helper);
    await call('Mount','a',id,project,900);
    await waitFor(async()=>(await look()).rows.some(row=>row.text==='$'),'shell prompt');
    assert.deepEqual((await look()).state.blocks,[],'no block before the first command');
    assert.deepEqual((await look()).bars,[]);

    // 1. Blocks, bars and their place on screen.
    await command('echo block-one');
    await finished(1);
    await command('sh -c "echo oops; exit 3"');
    await finished(2);
    await command('cd /tmp');
    let seen=await finished(3);
    assert.deepEqual(seen.state.blocks.map(block=>[block.exit,block.command,block.output]),
      [[0,'echo block-one','block-one'],[3,'sh -c "echo oops; exit 3"','oops'],[0,'cd /tmp','']]);
    assert.match(seen.cwd,/^(\/private)?\/tmp$/,'directory reported by the shell');
    seen=await aligned('three commands');
    assert.deepEqual(seen.bars.map(bar=>bar.kind),['ok','fail','ok']);
    assert.equal(seen.tools,null);
    console.log('PASS command blocks: status bars sit in the gutter on their own rows, exit codes and directory reported');

    // 2. Pointer and tools: copy, re-run, send. Nothing is ever submitted.
    seen=await hover(1);
    assert.match(seen.tools.info,/^退出码 3 · /);
    assert.deepEqual(seen.tools.buttons.map(button=>button.text),['复制命令','复制输出','重新运行','发给助手']);
    assert.ok(seen.tools.right<=900&&seen.tools.left>seen.screen.left);
    await click(seen.tools.buttons[0]);
    assert.equal(await clipboard.readText(),'sh -c "echo oops; exit 3"','command copied through a real click');
    seen=await hover(0);
    assert.match(seen.tools.info,/^成功 · /);
    await click(seen.tools.buttons[1]);
    assert.equal(await clipboard.readText(),'block-one','output copied');
    await click(seen.tools.buttons[3]);
    assert.deepEqual((await look()).sent,['命令 `echo block-one`（退出码 0）的输出：\nblock-one']);
    await click(seen.tools.buttons[2]);
    await waitFor(async()=>(await look()).rows.some(row=>row.text==='$ echo block-one'&&row.top>seen.rows[3].top),'draft at the prompt');
    await delay(400);
    seen=await look();
    assert.equal(seen.state.blocks.length,3,'the draft was not run');
    assert.equal(seen.state.running,false);
    await key('U',['control']);
    await waitFor(async()=>(await look()).rows.findLast(row=>row.text).text==='$','draft discarded');
    console.log('PASS block tools: copy command, copy output, send to assistant and re-run fill a draft only');

    // 3. Keyboard navigation and highlight.
    web.sendInputEvent({type:'mouseMove',x:880,y:510});
    await key('Up',[mod]);
    seen=await waitFor(async()=>{ const now=await look(); return now.state.selected===2&&now.tint&&now; },'last block selected');
    assert.ok(seen.bars[2].kind.includes('current')&&seen.tools,'selected block is highlighted and shows its tools');
    assert.ok(Math.abs(seen.tint.top-seen.bars[2].top)<=1.5);
    await key('Up',[mod]);
    await key('Up',[mod]);
    await waitFor(async()=>(await look()).state.selected===0,'first block selected');
    await key('Down',[mod]);
    await waitFor(async()=>(await look()).state.selected===1,'next block selected');
    await key('Escape');
    seen=await waitFor(async()=>{ const now=await look(); return now.state.selected===-1&&!now.tint&&!now.tools&&now; },'highlight cleared');
    assert.equal(seen.rows.findLast(row=>row.text).text,'$','navigation typed nothing into the shell');
    console.log('PASS block navigation: previous and next command, highlight and Escape');

    // 4. A full-screen program hides every decoration and brings them back afterwards.
    await command(node+'alt 3');
    await waitFor(async()=>(await look()).rows.some(row=>row.text.includes('TUI-READY-3')),'full-screen program');
    web.sendInputEvent({type:'mouseMove',x:400,y:60});
    await delay(250);
    seen=await look();
    assert.deepEqual(seen.bars,[],'no bar over a full-screen program');
    assert.ok(!seen.tools&&!seen.tint);
    await key('q');
    seen=await finished(4);
    await aligned('after the full-screen program');
    console.log('PASS full-screen program: decorations hidden on the alternate screen and restored after it');

    // 5. Resizing the pane re-wraps the text; bars follow their blocks.
    await command('echo '+'wide-'.repeat(16));
    await finished(5);
    await call('Width','a',470);
    await waitFor(async()=>(await look()).rows.some(row=>/^(wide-)+w?i?d?e?$/.test(row.text)&&row.text.length<70),'narrow layout');
    await aligned('narrow');
    await call('Width','a',900);
    await waitFor(async()=>(await look()).rows.some(row=>row.text==='wide-'.repeat(16)),'wide layout');
    seen=await aligned('wide again');
    console.log('PASS resize: block bars follow re-wrapped lines');

    // 6. Renderer crash and reconnect: the blocks come back from the worker, in place.
    const before=seen.state.blocks.map(block=>[block.start,block.end,block.exit,block.command,block.output]);
    web.forcefullyCrashRenderer();
    await waitFor(()=>js("Boolean(window.mountTerminal && document.querySelector('#nav button') && !window.__blockTerms)").catch(()=>false),'renderer reload after crash');
    await js(helper);
    await call('Mount','a',id,project,900);
    seen=await waitFor(async()=>{ const now=await look(); return now.state.blocks.length===5&&now; },'blocks restored after reconnect');
    assert.deepEqual(seen.state.blocks.map(block=>[block.start,block.end,block.exit,block.command,block.output]),before);
    assert.match(seen.cwd,/^(\/private)?\/tmp$/,'directory restored');
    await aligned('after reconnect');
    await command('echo after-reconnect');
    seen=await finished(6);
    assert.deepEqual(seen.state.blocks.at(-1).output,'after-reconnect');
    await aligned('new command after reconnect');
    seen=await hover(1);
    assert.match(seen.tools.info,/^退出码 3 · /,'restored block still knows its exit code and duration');
    console.log('PASS reconnect: blocks restored from the worker on their rows, new commands keep forming blocks');

    // 7. Markup in command lines is text, and clearing leaves nothing behind.
    await command('echo "<img src=x onerror=window.__pwned=1>"');
    seen=await finished(7);
    await hover(6);
    seen=await look();
    assert.ok(!/<img/i.test(seen.markup)&&!(await js('window.__pwned')),'nothing from the terminal becomes markup');
    await command('clear');
    seen=await waitFor(async()=>{ const now=await look(); return now.state.blocks.length===0&&!now.state.running&&now; },'clear retires all blocks');
    await delay(200);
    seen=await look();
    assert.deepEqual(seen.bars,[]);
    assert.ok(!seen.tools&&!seen.tint);

    // 8. Long output inside a block.
    const started=Date.now();
    await command(node+'flood 16');
    // Watched the way the existing flood check does it: reading the whole block every 50 ms would measure the test.
    await waitFor(async()=>(await call('Rows','a')).find(row=>row.startsWith('FLOOD-END ')),'16 MiB flood',90000);
    const seconds=(Date.now()-started)/1000;
    seen=await finished(1);
    assert.equal(seen.state.blocks[0].exit,0);
    assert.equal(seen.bars.length,1);
    assert.ok(seen.bars[0].top<=seen.rows[0].top+1.5,'the bar of a block taller than the window is clipped to it');
    console.log('PASS clear leaves no decoration; 16 MiB of output inside one block rendered in '+seconds.toFixed(1)+' s ('+(16/seconds).toFixed(1)+' MiB/s)');
  } finally {
    if (typeof kept==='string') await clipboard.writeText(kept);
    await sessions.call('terminate',{id}).catch(()=>{});
    await js("for (const t of Object.values(window.__blockTerms||{})) t.host.remove()").catch(()=>{});
  }
}
module.exports={run};
