// Part of "npm run test:electron": assistant state through the real window,
// preload, detached worker and hook client (Electron running as Node). The
// assistant is Tests/fake-agent.cjs on a temporary PATH; no account is used.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { install } = require('./fake-agent.cjs');

async function waitFor(check, label) {
  for (let n=0;n<200;n++) {
    if (await check()) return;
    await delay(60);
  }
  throw Error('Timed out: '+label);
}

async function run(win,store,sessions) {
  if (process.platform==='win32') return;
  const web=win.webContents, id=randomUUID();
  const project=store.authorize(store.home), bin=path.join(project,'fake-bin');
  const page=code=>web.executeJavaScript(code);
  const has=selector=>page('Boolean(document.querySelector('+JSON.stringify(selector)+'))');
  const started=()=>waitFor(()=>has('#nav button'),'renderer startup');
  fs.mkdirSync(bin,{recursive:true});
  install(bin,'claude');
  const oldPath=process.env.PATH;
  process.env.PATH=bin+path.delimiter+oldPath;
  process.env.FAKE_AGENT_AUTO='fire UserPromptSubmit {"prompt":"x"};fire PermissionRequest {"tool_name":"Bash"}';
  const state={projects:[project],folded:[],layout:{},sessions:[{id,base:project,project,agent:'claude',title:'假助手'}]};
  try {
    await page("window.desktop.invoke('store',"+JSON.stringify({state})+")");
    await win.loadFile(path.resolve(__dirname,'../ui-dist/index.html'));
    await started();
    await assert.rejects(page("window.desktop.invoke('seen',{})"));
    const item='[data-act="select:'+id+'"]';
    await waitFor(()=>has(item),'saved session');
    assert.ok(await has(item+' .s-off'),'nothing is running yet');
    await page('document.querySelector('+JSON.stringify(item)+').click()');
    await waitFor(()=>has(item+' .s-approval'),'approval marker in the sidebar');
    assert.ok(await has('.heading .tag.s-approval'));
    assert.match(await page('document.querySelector(".pending").textContent'),/1 个会话等待处理/);
    assert.match(await page('document.querySelector('+JSON.stringify(item)+').title'),/等待你的审批：Bash/);
    console.log('PASS assistant hooks reach the window: sidebar, pane tag and waiting counter');

    // A reloaded window stands in for an app restart: the worker still knows the state.
    sessions.detach();
    await win.loadFile(path.resolve(__dirname,'../ui-dist/index.html'));
    await started();
    await waitFor(()=>has(item+' .s-approval'),'state restored without attaching a terminal');
    assert.ok(!await has('.pane'));
    console.log('PASS assistant state restored after reload, before any terminal is attached');
    await sessions.call('terminate',{id});
    await waitFor(()=>has(item+' .s-off'),'state cleared after stop');
  } finally {
    process.env.PATH=oldPath;
    delete process.env.FAKE_AGENT_AUTO;
    await sessions.call('terminate',{id}).catch(()=>{});
    await page("window.desktop.invoke('store',"+JSON.stringify({state:{...state,sessions:[]}})+")").catch(()=>{});
  }
}
module.exports={run};
