// Part of "npm run test:electron": session and project management through the
// real window, preload allowlist and IPC, in the isolated smoke profile. The
// file manager is replaced by a recorder in electron/main.cjs, so nothing opens.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { clipboard } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

async function waitFor(check, label) {
  for (let n=0;n<150;n++) {
    if (await check()) return;
    await delay(60);
  }
  throw Error('Timed out: '+label);
}

// Screenshots for a visual review: AGENTTERM_SHOTS=<directory> npm run test:electron.
// The states are pushed into the page; no assistant runs and nothing is asserted.
async function gallery(win,{project,work,page,click,invoke}) {
  const dir=process.env.AGENTTERM_SHOTS, now=Date.now();
  const shot=async name=>{ await delay(350); fs.writeFileSync(path.join(dir,name+'.png'),(await win.capturePage()).toPNG()); };
  const kinds=[['claude','重构登录流程',{state:'approval',tool:'Bash',source:'hook',since:now-7*60000}],
    ['claude','修复分页 bug',{state:'input',unread:true,turn:2,source:'hook',since:now-25*60000}],
    ['codex','写单元测试',{state:'attention',unread:true,turn:1,source:'osc',since:now-3*60000}],
    ['claude','升级依赖',{state:'working',source:'hook',since:now-90000}],
    ['claude','整理文档',{state:'input',turn:1,source:'hook',since:now-3600000}],
    ['claude','新会话',{state:'input',source:'hook',since:now-120000}],
    ['grok','Grok 调研',{state:'',source:'',since:now-2*3600000}],
    ['shell','开发服务器',{state:'',source:'',since:now-5*3600000}],
    ['gemini','Gemini 草稿',null],['shell','旧 Shell',null]];
  const list=kinds.map(([agent,title],i)=>({id:randomUUID(),base:i<7?project:work,project:i<7?project:work,agent,title,
    pinned:i===3,archived:i===9,created:now-86400000,used:now-i*60000}));
  await invoke('store',{state:{projects:[project,work],folded:[],layout:{sort:'manual'},names:{[project]:'AgentTerminal',[work]:'文档站点'},pins:[],sessions:list}});
  await win.loadFile(path.resolve(__dirname,'../ui-dist/index.html'));
  await waitFor(()=>page('Boolean(document.querySelector(".srow"))'),'gallery sidebar');
  for (const [i,[agent,,status]] of kinds.entries()) if (status)
    await page('window.agentTermStatus('+JSON.stringify(list[i].id)+','+JSON.stringify({agent,unread:false,turn:0,tool:'',...status})+')');
  win.setSize(1350,840);
  await shot('01-sidebar-states');
  await click('[data-act="sessionMenu:'+list[0].id+'"]');
  await shot('02-session-menu');
  await page('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));document.querySelector("#menu").hidden=true');
  await click('[data-act="projectMenu:0"]');
  await shot('03-project-menu');
  await page('document.querySelector("#menu").hidden=true');
  await click('[data-act="sortMenu"]');
  await shot('04-sort-menu');
  await page('document.querySelector("#menu").hidden=true');
  await click('.pending');
  await shot('05-inbox');
  await click('#dialog [data-act="legend"]');
  await shot('06-legend');
  await click('#dialog [data-act="dismiss"]');
  await click('[data-act="shelf"]');
  await click('[data-act="select:'+list[7].id+'"]');
  await waitFor(()=>page('Boolean(document.querySelector(".heading .tag.s-online"))'),'gallery shell');
  await shot('07-pane-and-path-bar');
  await click('#status .crumb.fold');
  await shot('08-path-menu');
  await page('document.querySelector("#menu").hidden=true');
  await click('.heading [data-act="sessionMenu:'+list[7].id+'"]');
  await click('#menu [data-act="sessionInfo:'+list[7].id+'"]');
  await shot('09-session-info');
  await click('#dialog [data-act="dismiss"]');
  await page('(()=>{const f=document.querySelector("#filter");f.value="c";f.dispatchEvent(new Event("input"))})()');
  await shot('10-filter');
  win.setSize(900,600);
  await shot('11-narrow');
  await page('void(window.confirm=()=>true)');
  await invoke('terminate',{id:list[7].id}).catch(()=>{});
}

async function run(win,store,sessions) {
  const web=win.webContents, ids=[randomUUID(),randomUUID()];
  const project=store.authorize(store.home), deep=path.join(project,'管理 测试','a','b','c','d');
  fs.mkdirSync(deep,{recursive:true});
  fs.mkdirSync(path.join(project,'Fake.app'),{recursive:true});
  const work=store.authorize(deep);
  const outside=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-outside-')));
  const page=(code,gesture=false)=>web.executeJavaScript(code,gesture);
  const has=selector=>page('Boolean(document.querySelector('+JSON.stringify(selector)+'))');
  const click=selector=>page('document.querySelector('+JSON.stringify(selector)+').click()',true);
  const invoke=(op,args)=>page('window.desktop.invoke('+JSON.stringify(op)+','+JSON.stringify(args)+')');
  const revealed=()=>global.revealed || [];
  const state={projects:[project,work],folded:[],layout:{sort:'manual'},names:{[work]:'深目录'},pins:[work],
    sessions:[{id:ids[0],base:project,project,agent:'shell',title:'管理甲',pinned:false,archived:false,created:Date.now(),used:0},
      {id:ids[1],base:work,project:work,agent:'shell',title:'管理乙',pinned:false,archived:true,created:0,used:0}]};
  // Reading may be synchronous or return a promise, depending on the Electron version.
  const saved=await clipboard.readText();
  try {
    // The allowlist and the path rules, from the renderer's side.
    assert.equal(await invoke('reveal',{path:project}),true);
    assert.equal(await invoke('reveal',{path:path.dirname(project)}),true);
    assert.equal(await invoke('reveal',{path:deep}),true);
    assert.deepEqual(revealed().slice(-3),[project,path.dirname(project),deep]);
    const count=revealed().length;
    await assert.rejects(invoke('reveal',{path:outside}),/已授权/);
    await assert.rejects(invoke('reveal',{path:path.join(project,'workspace.sqlite')}),/只能打开文件夹/);
    await assert.rejects(invoke('reveal',{path:path.join(project,'Fake.app')}),/应用程序或程序包/);
    await assert.rejects(invoke('reveal',{path:'file://'+project}),/本机/);
    await assert.rejects(invoke('reveal',{path:'relative'}),/本机/);
    await assert.rejects(invoke('reveal',{}),/本机/);
    await assert.rejects(invoke('openPath',{path:project}));
    assert.equal(revealed().length,count,'a refused request opens nothing');
    console.log('PASS reveal over IPC: project, ancestors and subdirectories only');

    // Management data survives the real database and a reloaded window.
    await invoke('store',{state});
    await win.loadFile(path.resolve(__dirname,'../ui-dist/index.html'));
    await waitFor(()=>has('#nav #filter'),'sidebar with the filter field');
    const row='.srow [data-act="select:'+ids[0]+'"]';
    await waitFor(()=>has(row),'saved session');
    assert.ok(await has(row+' .s-off'));
    assert.match(await page('document.querySelector("#projects .prow").textContent'),/深目录/,'the pinned, renamed project comes first');
    assert.ok(await has('.shelf [data-act="shelf"]')&&!await has('[data-act="select:'+ids[1]+'"]'),'archived sessions are put away');
    await click('.shelf [data-act="shelf"]');
    assert.ok(await has('.shelf [data-act="select:'+ids[1]+'"]'));
    const loaded=await invoke('load',{});
    assert.deepEqual(loaded.sessions.map(s=>[s.title,s.archived]),[['管理甲',false],['管理乙',true]]);
    assert.deepEqual([loaded.names,loaded.pins,loaded.layout.sort],[{[work]:'深目录'},[work],'manual']);

    // The visible menu button: a real menu, focus inside it, keyboard navigation, Escape to leave.
    await click('[data-act="sessionMenu:'+ids[0]+'"]');
    await waitFor(()=>has('#menu:not([hidden]) [role="menu"]'),'session menu');
    assert.equal(await page('document.activeElement.closest("#menu")?.id'),'menu');
    const first=await page('document.activeElement.dataset.act');
    web.sendInputEvent({type:'keyDown',keyCode:'Down'});
    await waitFor(async()=>await page('document.activeElement.dataset.act')!==first,'arrow key moves within the menu');
    web.sendInputEvent({type:'keyDown',keyCode:'Escape'});
    await waitFor(()=>has('#menu[hidden]'),'Escape closes the menu');
    await click('[data-act="sessionMenu:'+ids[0]+'"]');
    await click('#menu [data-act="pinSession:'+ids[0]+'"]');
    await waitFor(async()=>(await invoke('load',{})).sessions[0].pinned===true,'pin stored');
    assert.ok(await has('#menu[hidden]'));
    await click('[data-act="projectMenu:0"]');
    assert.ok(await has('#menu [data-act="closeAll:0"]')&&await has('#menu [data-act="renameProject:0"]'));
    web.sendInputEvent({type:'keyDown',keyCode:'Escape'});
    await click('[data-act="inbox"]');
    assert.match(await page('document.querySelector("#dialog").textContent'),/没有需要你处理的会话/);
    await click('#dialog [data-act="legend"]');
    assert.match(await page('document.querySelector("#dialog").textContent'),/需要你处理[\s\S]*待审批[\s\S]*不需要你处理[\s\S]*未运行/);
    await click('#dialog [data-act="dismiss"]');
    console.log('PASS management data reloads; session and project menus, inbox and legend open');

    // The path bar: one button per segment, a fold for the middle, and a working copy button.
    await click('.shelf [data-act="select:'+ids[1]+'"]');
    await waitFor(()=>has('#status .crumbs .crumb'),'path bar');
    await waitFor(()=>has(('.heading .tag.s-online')),'shell is online');
    const crumbs=await page('[...document.querySelectorAll("#status .crumbs .crumb")].map(b=>b.textContent)');
    assert.equal(crumbs.at(-1),'d');
    assert.ok(crumbs.includes('…'),'a deep path folds its middle: '+crumbs.join('/'));
    await click('#status .crumbs .crumb.here');
    await waitFor(()=>revealed().at(-1)===work&&revealed().length===count+1,'last segment opens the working directory');
    await click('#status .crumbs .crumb.fold');
    await waitFor(()=>has('#menu:not([hidden]) [data-act="crumb:0"]'),'the fold lists the whole path');
    assert.equal(await page('document.querySelectorAll("#menu [data-act^=\\"crumb:\\"]").length'),work.split(path.sep).length);
    const parent=await page('[...document.querySelectorAll("#menu [data-act^=\\"crumb:\\"]")].at(-2).dataset.act');
    await click('#menu [data-act="'+parent+'"]');
    await waitFor(()=>revealed().at(-1)===path.dirname(work),'a parent segment opens that folder');
    await clipboard.writeText('');
    await click('#status [data-act="copyCwd"]');
    await waitFor(async()=>await clipboard.readText()===work,'copy the full path');
    console.log('PASS path bar: segments open their folders, fold menu, copy full path');

    // Stop keeps the session; the list shows it as not running.
    await page('void(window.confirm=()=>true)');
    await click('.heading [data-act="sessionMenu:'+ids[1]+'"]');
    await click('#menu [data-act="stopSession:'+ids[1]+'"]');
    await waitFor(()=>has('.shelf [data-act="select:'+ids[1]+'"] .s-off'),'stopped session stays in the list');
    assert.ok(!await has('.pane'));
    console.log('PASS stop keeps the session record');
    if (process.env.AGENTTERM_SHOTS) await gallery(win,{project,work,page,click,invoke,waitFor:(check,label)=>waitFor(check,label)});
  } finally {
    try { if (typeof saved==='string') await clipboard.writeText(saved); } catch {}
    for (const id of ids) await sessions.call('terminate',{id}).catch(()=>{});
    await invoke('store',{state:{projects:[project],folded:[],layout:{},sessions:[],names:{},pins:[]}}).catch(()=>{});
    fs.rmSync(outside,{recursive:true,force:true});
  }
}
module.exports={run};
