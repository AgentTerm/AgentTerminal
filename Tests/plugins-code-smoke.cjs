// Part of "npm run test:electron": the session-board example from plugin-kit, taken through the
// whole path in the real window. It is packed with the authoring tools, offered by a fake index,
// downloaded through the installer (the network is a table in this file: nothing leaves the
// machine), confirmed in the dialog, started in its sandboxed host, shown in its panel frame,
// used to switch session, open a file and fill a prompt, then switched off and uninstalled.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { REGISTRY_URL } = require('../electron/plugins/config.cjs');

async function waitFor(check, label, ms=15000) {
  const until=Date.now()+ms;
  let last;
  while (Date.now()<until) {
    try { if (last=await check()) return last; } catch {}
    await delay(80);
  }
  throw Error('Timed out: '+label);
}

async function run(win,store,plugins,wired) {
  const web=win.webContents;
  const page=(code,gesture=false)=>web.executeJavaScript(code,gesture);
  const has=selector=>page('Boolean(document.querySelector('+JSON.stringify(selector)+'))');
  const click=selector=>page('document.querySelector('+JSON.stringify(selector)+').click()',true);
  const invoke=(op,args={})=>page('window.desktop.invoke('+JSON.stringify(op)+','+JSON.stringify(args)+')');
  const text=selector=>page('(document.querySelector('+JSON.stringify(selector)+')?.textContent||"")');

  const {pack}=await import('../plugin-kit/tools/pack.mjs');
  const packed=pack(path.resolve(__dirname,'../plugin-kit/examples/panel-example/plugin'));
  assert.deepEqual(packed.errors,[]);
  const m=packed.manifest, id=m.id;
  const release='https://github.com/'+id+'/releases/download/v'+m.version+'/agentterm-plugin.tgz';
  const cdn='https://release-assets.githubusercontent.com/github-production-release-asset/smoke?sig=abc';
  const index={schema:1,generated:'2027-01-01T00:00:00Z',plugins:[{id,name:m.name,description:m.description,author:m.author,tier:'official',
    repository:'https://github.com/'+id,latest:{version:m.version,url:release,sha256:packed.sha256,size:packed.archive.length,
      engines:m.engines,permissions:m.permissions,contributes:{commands:1},code:true}}]};
  const readme=fs.readFileSync(path.resolve(__dirname,'../plugin-kit/examples/panel-example/README.md'),'utf8');
  const asked=[];
  global.pluginFetch=async url=>{
    url=String(url);asked.push(url);
    if (url===REGISTRY_URL) return new Response(JSON.stringify(index),{status:200});
    if (url===release) return new Response(null,{status:302,headers:{location:cdn}});
    if (url===cdn) return new Response(packed.archive,{status:200});
    if (url==='https://api.github.com/repos/'+id+'/readme') return new Response(readme,{status:200});
    if (url==='https://api.github.com/repos/'+id+'/releases?per_page=100')
      return new Response(JSON.stringify([{tag_name:'v'+m.version,assets:[{name:'agentterm-plugin.tgz',download_count:1234}]}]),{status:200});
    return new Response('not found',{status:404});
  };
  // Two shell sessions in a small repository, for the plugin to list, switch between and fill.
  const repo=path.join(store.home,'code-smoke-repo'), A=randomUUID(), B=randomUUID();
  fs.mkdirSync(path.join(repo,'src'),{recursive:true});
  fs.writeFileSync(path.join(repo,'src','deep.txt'),Array.from({length:60},(_,n)=>'line number '+(n+1)).join('\n')+'\n');
  fs.writeFileSync(path.join(store.home,'outside.txt'),'not in the project\n');
  execFileSync('git',['init','-q'],{cwd:repo});
  execFileSync('git',['symbolic-ref','HEAD','refs/heads/smoke-branch'],{cwd:repo});
  const base=store.authorize(repo);
  // The shells started here read no configuration of the user, as in electron-smoke.cjs.
  process.env.ZDOTDIR=store.home;
  process.env.HISTFILE=process.platform==='win32' ? 'NUL' : '/dev/null';
  const rows=[{id:A,base,project:base,agent:'shell',title:'卡片甲',created:Date.now()-5000},{id:B,base,project:base,agent:'shell',title:'卡片乙',created:Date.now()}];
  try {
    await invoke('store',{state:{projects:[base],folded:[],layout:{inspector:true},sessions:rows,names:{},pins:[]}});
    await win.loadFile(path.resolve(__dirname,'../ui-dist/index.html'));
    await waitFor(()=>has('#toolbar [data-act="plugins"]'),'the plugin button in the toolbar');
    await click('#toolbar [data-act="plugins"]');
    await waitFor(()=>has('[data-act="plugView:browse"]'),'the plugin panel');
    await click('[data-act="plugView:browse"]');
    // Nothing is fetched until the user agrees.
    await waitFor(()=>has('[data-act="plugBrowse"]'),'the question before going online');
    assert.deepEqual(asked,[]);
    await click('[data-act="plugBrowse"]');
    await waitFor(()=>has('[data-act="plugInstall:0"]'),'the index entry');
    await click('[data-act="plugInstall:0"]');
    await waitFor(()=>has('dialog[open] [data-act="plugCommit"]'),'the confirmation dialog');
    const dialog=await text('dialog[open]');
    assert.match(dialog,/sessions:read|会话/);
    assert.equal((await invoke('pluginList')).plugins.length,0,'nothing is installed before the confirmation');
    await click('dialog[open] [data-act="plugCommit"]');
    const listed=await waitFor(async()=>{const list=await invoke('pluginList');return list.plugins.length&&list;},'the installed plugin');
    assert.deepEqual(listed.plugins.map(p=>[p.id,p.version,p.enabled,p.tier,p.code,p.problem]),[[id,m.version,true,'official',true,undefined]]);
    assert.deepEqual(listed.plugins[0].granted,m.permissions);
    assert.ok(fs.existsSync(path.join(plugins.directory(id),'main.js')));
    console.log('PASS example plugin: packed, found in the index, downloaded, confirmed and installed');

    // The plugin's page: summary and permissions at once, then the README and download count from its repository.
    await click('[data-act="plugView:installed"]');
    await waitFor(()=>has('[data-act="plugOpen:0"]'),'the installed row');
    await click('[data-act="plugOpen:0"]');
    await waitFor(()=>has('.plugDetail .plugReadme h3'),'the README on the plugin page');
    const shown=await text('.plugDetail');
    assert.match(shown,/简介[\s\S]*已授予的访问权限[\s\S]*sessions:read[\s\S]*说明（README）/);
    assert.match(shown,/下载量\s*1234 次/);
    assert.equal(await page('document.querySelectorAll(".plugReadme a,.plugReadme img,.plugReadme script,.plugReadme [style],.plugReadme [href],.plugReadme [src]").length'),0);
    assert.ok(asked.includes('https://api.github.com/repos/'+id+'/readme'));
    await click('[data-act="plugGithub"]');
    await waitFor(()=>(global.pluginOpened||[]).includes('https://github.com/'+id),'the repository opening in the browser');
    if (process.env.AGENTTERM_PLUGIN_SHOT) fs.writeFileSync(process.env.AGENTTERM_PLUGIN_SHOT,(await web.capturePage()).toPNG());
    if (process.env.AGENTTERM_PLUGIN_SHOT) {
      await page('document.querySelector(".plugReadme").scrollIntoView()');await delay(300);
      fs.writeFileSync(process.env.AGENTTERM_PLUGIN_SHOT.replace(/\.png$/,'-readme.png'),(await web.capturePage({x:940,y:60,width:410,height:770})).toPNG());
    }
    await click('[data-act="plugTranslate"]');
    const translate=await waitFor(()=>(global.pluginOpened||[]).find(url=>url.startsWith('https://translate.google.com/?sl=auto&tl=zh-CN&op=translate&text=')),'Google Translate opening with the README');
    assert.match(decodeURIComponent(translate.split('&text=')[1]),/^# Session board \(example\)\n\nAn AgentTerm plugin with code/);
    await click('[data-act="plugBack"]');
    assert.ok(await has('[data-act="plugOpen:0"]'));
    console.log('PASS plugin page: summary, permissions, README and downloads from the repository, open on GitHub, translate');

    await waitFor(()=>wired.hosts.running(id),'the plugin host');
    const panel=listed.contributions.panels[0];
    assert.match(panel.url,/^agentterm-plugin:\/\/[a-z0-9-]+\/panel\.html$/);
    await waitFor(()=>has('[data-act="plugPanel:0"]'),'the panel tab');
    await click('[data-act="plugPanel:0"]');
    const frame=await waitFor(()=>web.mainFrame.frames.find(f=>f.url.startsWith('agentterm-plugin://')),'the panel frame');
    assert.equal(await page('document.querySelector("iframe").getAttribute("sandbox")'),'allow-scripts');
    // The panel asks its host for the sessions; the answer comes back through the main window.
    await waitFor(()=>frame.executeJavaScript('document.getElementById("note").textContent==="No sessions."||document.querySelectorAll("#list li").length>0'),'the host answering the panel');
    assert.equal(await frame.executeJavaScript('typeof window.agentterm+typeof window.require+typeof window.desktop'),'undefinedundefinedundefined');
    assert.equal(await invoke('pluginCommand',{id,command:'refresh'}),true);
    const commanded=Date.now();
    console.log('PASS example plugin: host runs sandboxed, panel frame loads and exchanges messages, command reaches the host');

    // A panel cannot take its frame to the pages of another plugin or to the network.
    // A panel has no way to the network: not by a request, and not by WebRTC, which the page's
    // content policy does not cover. The listener stands in for a host outside this machine.
    let reached=0;
    const sink=net.createServer(socket=>{reached++;socket.destroy();});
    await new Promise(done=>sink.listen(0,'127.0.0.1',done));
    const port=sink.address().port;
    try {
      await frame.executeJavaScript(`(async()=>{
        fetch('http://127.0.0.1:${port}/').catch(()=>{});
        new Image().src='http://127.0.0.1:${port}/x.png';
        try { navigator.sendBeacon('http://127.0.0.1:${port}/b','x'); } catch {}
        const pc=new RTCPeerConnection({iceServers:[{urls:'turn:127.0.0.1:${port}?transport=tcp',username:'a',credential:'b'},{urls:'stun:127.0.0.1:${port}'}]});
        pc.createDataChannel('x');
        await pc.setLocalDescription(await pc.createOffer());
        return 1;
      })()`).catch(()=>{});
      await delay(2500);
      assert.equal(reached,0,'nothing from a panel reached the listener');
    } finally { sink.close(); }
    console.log('PASS a panel frame reaches no network address, by request or by WebRTC');

    const before=frame.url;
    await frame.executeJavaScript('location.href="agentterm-plugin://octo-2fother/panel.html";0').catch(()=>{});
    await delay(400);
    assert.equal(web.mainFrame.frames.find(f=>f.url.startsWith('agentterm-plugin://'))?.url,before,'the frame stayed on its own page');
    console.log('PASS a panel frame cannot navigate to the pages of another plugin');

    // ---- What the panel shows, and the navigation a click in it allows ----
    const selected=()=>page('document.querySelector(".session.selected")?.dataset.sid||""');
    const inFrame=(code,gesture=false)=>web.mainFrame.frames.find(f=>f.url.startsWith('agentterm-plugin://')).executeJavaScript(code,gesture);
    await inFrame('document.getElementById("refresh").click()');
    await waitFor(()=>inFrame('document.querySelectorAll("#list .card").length===2'),'a card for each session');
    const cards=await inFrame('[...document.querySelectorAll("#list .card")].map(card=>card.textContent)');
    assert.match(cards[0],/卡片甲.*shell.*code-smoke-repo.*smoke-branch.*for less than a minute/s);
    assert.doesNotMatch(cards.join(''),/[\\/]/,'no path reaches the panel');
    // The colours of the interface reached the panel as style properties.
    const colour=name=>'getComputedStyle(document.documentElement).getPropertyValue("--'+name+'").trim()';
    await waitFor(()=>inFrame('document.documentElement.style.getPropertyValue("--bg")!==""'),'the theme reaching the panel');
    assert.deepEqual(await inFrame('['+colour('bg')+','+colour('ink')+','+colour('accent')+']'),await page('['+colour('bg')+','+colour('ink')+','+colour('mint')+']'));
    // A click that is not the user's: the plugin asks, and nothing moves. (The command chosen above
    // counted as an act of the user for two seconds, so that has to have passed.)
    await delay(Math.max(0,commanded+2200-Date.now()));
    assert.equal(await selected(),'');
    await inFrame('document.querySelectorAll("#list .card")[1].click()');
    await waitFor(()=>inFrame('document.getElementById("note").textContent.includes("只能在用户刚操作过")'),'the refusal shown in the panel');
    assert.equal(await selected(),'','a panel cannot move the user on its own');
    // The user's click: that session is shown.
    await inFrame('document.querySelectorAll("#list .card")[1].click()',true);
    await waitFor(async()=>await selected()===B,'the clicked session being selected');
    assert.ok(await has('iframe.plugFrame'),'the panel stays in view');
    // The browser goes on calling that click recent for seconds, and the panel can say so again at once.
    // It was spent on the navigation above: said again now, it is worth nothing.
    const inHost=code=>wired.hosts.contents(id).executeJavaScript('(async()=>{try{return {ok:await ('+code+')}}catch(error){return {error:String(error&&error.message)}}})()');
    const late='只能在用户刚操作过本插件的面板或命令之后导航。', aid=JSON.stringify(A);
    assert.equal(await inFrame('navigator.userActivation.isActive'),true,'the click still counts as recent to the browser');
    await inFrame('window.parent.postMessage({type:"refresh"},{targetOrigin:"*",includeUserActivation:true})');
    await delay(300);
    assert.deepEqual(await inHost('agentterm.sessions.focus('+aid+')'),{error:late},'one click, one navigation');
    assert.equal(await selected(),B);
    console.log('PASS example plugin: cards show branch and time, follow the theme; only a click of the user switches session, and only once');

    // ---- The remaining interfaces, with the example's host given the permissions for them ----
    // First without terminal:write: filling is then tied to an act of the user.
    store.pluginSave({...store.plugin(id),granted:[...m.permissions,'terminal:fill','terminal:read']});
    plugins.refresh();
    await waitFor(async()=>(await inHost('agentterm.plugin.id')).ok===id&&(await inHost('agentterm.terminal.tail('+JSON.stringify(B)+',1)')).ok!==undefined,'the host restarted with the new permissions');
    const sid=JSON.stringify(B), listed2=()=>inHost('agentterm.sessions.list()').then(reply=>reply.ok.find(item=>item.id===B));
    const session=await waitFor(async()=>{const item=await listed2();return item.status==='running'&&item;},'the session running');
    assert.deepEqual({...session,since:0},{id:B,title:'卡片乙',agent:'shell',status:'running',project:'code-smoke-repo',branch:'smoke-branch',worktree:false,since:0,created:rows[1].created,cwd:''});
    assert.ok(session.since>Date.now()-60000&&session.since<=Date.now());
    const tail=async()=>(await inHost('agentterm.terminal.tail('+sid+',200)')).ok||'';
    const unasked='只能在用户刚操作过本插件的面板或命令之后填入文字。';
    // The restarted host knows nothing of the click above, which the browser still calls recent for a while.
    await waitFor(async()=>!(await inFrame('navigator.userActivation.isActive')),'the earlier click wearing off');
    assert.deepEqual(await inHost('agentterm.terminal.fill('+sid+',"echo UNASKED")'),{error:unasked},'a plugin cannot put text at the prompt on its own');
    assert.deepEqual(await inHost('agentterm.terminal.fill('+sid+',"echo UNASKED")'),{error:unasked});
    if (process.platform!=='win32') {
      // After a command the user chose it can, once. A fill the terminal refuses has used the act, so each try follows a command.
      let asked;
      await waitFor(async()=>{await invoke('pluginCommand',{id,command:'refresh'});asked=await inHost('agentterm.terminal.fill('+sid+',"echo ASKED-$((2+3))")');
        return asked.ok===true||!/括号粘贴/.test(asked.error||'');},'a prompt that takes bracketed pastes');
      assert.deepEqual(asked,{ok:true});
      assert.deepEqual(await inHost('agentterm.terminal.fill('+sid+',"echo AGAIN")'),{error:unasked},'one command, one fill');
      assert.deepEqual(await inHost('agentterm.sessions.focus('+sid+')'),{error:'只能在用户刚操作过本插件的面板或命令之后导航。'},'and no navigation besides');
      await waitFor(async()=>(await tail()).includes('ASKED-$((2+3))'),'the text asked for at the prompt');
      await delay(500);
      assert.doesNotMatch(await tail(),/ASKED-5|UNASKED|AGAIN/,'only what followed the command arrived, and it was not run');
    }
    assert.match((await inHost('agentterm.terminal.send('+sid+',"\\x03")')).error||'',/terminal:write/);
    // With terminal:write a plugin may type anything, so filling needs no act either. Ctrl+C also clears the prompt.
    store.pluginSave({...store.plugin(id),granted:[...m.permissions,'terminal:fill','terminal:read','terminal:write']});
    plugins.refresh();
    await waitFor(async()=>(await inHost('agentterm.terminal.send('+sid+',"\\x03")')).ok===true,'the host restarted with terminal:write');
    await delay(300);
    if (process.platform!=='win32') {
      // Filled text waits at the prompt. Nothing in it can end the paste or press Return.
      const attack='echo INJ-$((40+2))\x1b[201~\r\necho AFTER-$((1+1))\n\x03\x04';
      let reply;
      await waitFor(async()=>{reply=await inHost('agentterm.terminal.fill('+sid+','+JSON.stringify(attack)+')');return reply.ok===true||!/括号粘贴/.test(reply.error||'');},'a prompt that takes bracketed pastes');
      assert.deepEqual(reply,{ok:true});
      await waitFor(async()=>(await tail()).includes('AFTER-$((1+1))'),'the filled text at the prompt');
      await delay(800);
      assert.doesNotMatch(await tail(),/INJ-42|AFTER-2/,'nothing was run');
      assert.deepEqual(await inHost('agentterm.terminal.send('+sid+',"\\x03")'),{ok:true});
      await delay(300);
      assert.deepEqual(await inHost('agentterm.terminal.fill('+sid+',"echo FILLED-$((6*7))\\n")'),{ok:true});
      await waitFor(async()=>(await tail()).includes('FILLED-$((6*7))'),'the second text at the prompt');
      await delay(800);
      assert.doesNotMatch(await tail(),/FILLED-42/,'filled, not submitted');
      // The user presses Return (here: the stronger permission types it), and only then it runs.
      assert.deepEqual(await inHost('agentterm.terminal.send('+sid+',"\\r")'),{ok:true});
      await waitFor(async()=>(await tail()).includes('FILLED-42'),'the command running after Return');
      assert.doesNotMatch(await tail(),/INJ-42|AFTER-2/);
      // The shell reports its directory; the plugin sees it as a path inside the project.
      await inHost('agentterm.terminal.send('+sid+',"cd src\\r")');
      await waitFor(async()=>(await listed2()).cwd==='src','the directory inside the project');
      await inHost('agentterm.terminal.send('+sid+',"cd ../..\\r")');
      await waitFor(async()=>(await listed2()).cwd==='','a directory outside the project not being told');
      console.log('PASS plugin fill: text waits at the prompt, cannot submit itself or escape the paste; the directory is given relative to the project');
    }

    // Opening a file: never without an act of the user, never outside the project.
    assert.deepEqual(await inHost('agentterm.editor.open('+aid+',"src/deep.txt",{line:40,column:3})'),{error:late});
    assert.deepEqual(await inHost('agentterm.sessions.focus('+aid+')'),{error:late});
    assert.equal(await selected(),B);
    await waitFor(()=>page('Boolean(window.agentTermEditor)'),'the editor');
    const act=()=>inFrame('window.parent.postMessage({type:"refresh"},{targetOrigin:"*",includeUserActivation:true})',true);
    // A message that only says it follows a click does not count. (To the browser the click on the card above is recent for five seconds.)
    await waitFor(async()=>!(await inFrame('navigator.userActivation.isActive')),'the earlier click wearing off');
    await inFrame('window.parent.postMessage({type:"refresh",gesture:true,userActivation:{isActive:true}},{targetOrigin:"*",includeUserActivation:true})');
    await delay(400);
    assert.deepEqual(await inHost('agentterm.editor.open('+aid+',"src/deep.txt")'),{error:late});
    // One click, relayed to the host while the refused paths below are tried. They do not use it up.
    await act();
    for (const bad of ['../outside.txt','src/../../outside.txt','/etc/hosts',path.join(store.home,'outside.txt'),'.git/HEAD','src/.git/x','git~1/HEAD','src\\deep.txt','','src/de\u202eep.txt','src/deep.txt\n'])
      assert.deepEqual(await inHost('agentterm.editor.open('+aid+','+JSON.stringify(bad)+')'),{error:'无效的相对路径。'},bad);
    assert.equal(await selected(),B,'a refused path moves nothing');
    let opened;
    await waitFor(async()=>{opened=await inHost('agentterm.editor.open('+aid+',"src/deep.txt",{line:40,column:3})');return opened.ok===true;},'the file opening after a click');
    await waitFor(async()=>await selected()===A&&/^行 40，列 3 · 共 6[01] 行/.test(await text('#editStatus')),'the editor at line 40, column 3 of the other session');
    assert.match(await text('#ftabs'),/deep\.txt/);
    assert.deepEqual(await inHost('agentterm.editor.open('+aid+',"src/deep.txt",{line:1})'),{error:late},'one click, one navigation');
    // A command of the plugin chosen by the user also counts. A file that is not there looks the same to the plugin.
    await invoke('pluginCommand',{id,command:'refresh'});
    assert.deepEqual(await inHost('agentterm.editor.open('+aid+',"src/none.txt")'),{ok:true});
    await waitFor(async()=>(await text('#toast')).includes('插件想打开的文件无法打开'),'the user being told');
    assert.match(await text('#ftabs'),/deep\.txt/);
    assert.doesNotMatch(await text('#ftabs'),/none\.txt/);
    console.log('PASS plugin navigation: a file opens at its line after a click or a command, paths outside the project are refused, a missing file tells the plugin nothing');

    // A notification that names a session leads there when clicked.
    global.pluginNotes=[];
    assert.deepEqual(await inHost('agentterm.notify("Done","ready",'+sid+')'),{ok:true});
    assert.deepEqual([global.pluginNotes[0].title,global.pluginNotes[0].session],['Done',B]);
    global.pluginNotes[0].click();
    await waitFor(async()=>await selected()===B,'the notification leading to its session');
    console.log('PASS plugin notification: a click shows the session it names');

    await invoke('pluginEnable',{id,enabled:false});
    assert.equal(wired.hosts.running(id),false);
    await waitFor(async()=>!(await has('[data-act="plugPanel:0"]')),'the panel tab going away');
    await assert.rejects(invoke('pluginCommand',{id,command:'refresh'}));
    const folder=path.dirname(plugins.directory(id));
    await invoke('pluginRemove',{id});
    assert.equal((await invoke('pluginList')).plugins.length,0);
    assert.equal(fs.existsSync(folder),false);
    console.log('PASS switching the code plugin off stops its host; uninstalling deletes its files');
  } finally {
    delete global.pluginFetch;
    delete global.pluginNotes;
    for (const row of rows) await invoke('terminate',{id:row.id}).catch(()=>{});
    await invoke('store',{state:{projects:[base],folded:[],layout:{},sessions:[],names:{},pins:[]}}).catch(()=>{});
    if (plugins.get(id)) { try { await wired.handle('pluginRemove',{id}); } catch {} }
  }
}
module.exports={run};
