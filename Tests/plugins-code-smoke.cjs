// Part of "npm run test:electron": the session-board example from plugin-kit, taken through the
// whole path in the real window. It is packed with the authoring tools, offered by a fake index,
// downloaded through the installer (the network is a table in this file: nothing leaves the
// machine), confirmed in the dialog, started in its sandboxed host, shown in its panel frame,
// then switched off and uninstalled.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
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
  try {
    await invoke('store',{state:{projects:[],folded:[],layout:{inspector:true},sessions:[],names:{},pins:[]}});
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
    if (plugins.get(id)) { try { await wired.handle('pluginRemove',{id}); } catch {} }
  }
}
module.exports={run};
