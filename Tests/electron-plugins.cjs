'use strict';
// Plugin hosts in real Electron: the sandbox, the protocol, the request filter and the watchdog.
// Started by electron-plugins-main.cjs; run({ home, ports }) resolves to the number of failed checks.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs');
const https = require('node:https');
const net = require('node:net');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { Hosts, origin, LIMITS } = require('../electron/plugins/host.cjs');

const fixtures = path.join(__dirname, 'fixtures', 'plugins');
const SID = '11111111-2222-3333-4444-555555555555';
const plugin = name => {
  const manifest = JSON.parse(fs.readFileSync(path.join(fixtures, name, 'agentterm-plugin.json'), 'utf8'));
  return { id: manifest.id, version: manifest.version, directory: path.join(fixtures, name), main: manifest.main,
    panels: manifest.panels || [], commands: manifest.contributes?.commands || [] };
};

async function waitFor(check, label, ms = 10000) {
  const until = Date.now() + ms;
  let last;
  while (Date.now() < until) {
    try { if (last = await check()) return last; } catch {}
    await delay(40);
  }
  throw Error('Timed out: ' + label);
}

// Two local HTTPS servers stand in for a granted and an ungranted host. Null without openssl.
async function servers(home, ports) {
  let key, cert;
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=granted.test',
      '-keyout', path.join(home, 'key.pem'), '-out', path.join(home, 'cert.pem')], { stdio: 'ignore' });
    key = fs.readFileSync(path.join(home, 'key.pem'));
    cert = fs.readFileSync(path.join(home, 'cert.pem'));
  } catch { return null; }
  const hits = { granted: [], denied: [] };
  const make = (name, port) => new Promise((resolve, reject) => {
    const server = https.createServer({ key, cert }, (request, response) => {
      hits[name].push(request.url);
      if (request.url === '/redirect') response.writeHead(302, { Location: 'https://denied.test/after', 'Access-Control-Allow-Origin': '*' }).end();
      else response.writeHead(200, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' }).end(name);
    });
    server.on('error', reject).listen(port, '127.0.0.1', () => resolve(server));
  });
  const list = [await make('granted', ports.granted), await make('denied', ports.denied)];
  return { hits, close: () => list.forEach(server => { server.closeAllConnections(); server.close(); }) };
}

async function run({ home, ports }) {
  const electron = require('electron');
  const { BrowserWindow, session } = electron;
  let failures = 0;
  const check = async (name, work) => {
    try { await work(); console.log('PASS ' + name); }
    catch (error) { failures++; console.log('FAIL ' + name + '\n  ' + String(error?.stack || error).split('\n').slice(0, 6).join('\n  ')); }
  };

  const grants = { 'fixture/alpha': ['sessions:read', 'notifications', 'network:granted.test'], 'fixture/beta': [], 'fixture/hang': [] };
  const calls = [], posts = [], failed = [], saved = new Map();
  let watchers = 0;
  const record = name => (...args) => { calls.push([name, ...args]); return name === 'tail' ? 'secret output' : true; };
  const hosts = new Hosts({
    granted: id => grants[id] || [],
    backends: {
      sessions: { list: () => [{ id: SID, title: 'Shell', agent: 'shell', status: 'online', project: 'demo', path: '/Users/me/demo', token: 't' }],
        subscribe: () => { watchers++; return () => { watchers--; }; } },
      terminal: { tail: record('tail'), send: record('send'), subscribe: record('subscribe') },
      workspace: { list: record('list'), read: record('read'), write: record('write') },
      git: { status: record('status'), diff: record('diff') },
      notify: record('notify'),
      storage: { get: (id, key) => saved.get(id + '\n' + key), set: (id, key, value) => { saved.set(id + '\n' + key, value); },
        delete: (id, key) => { saved.delete(id + '\n' + key); },
        keys: id => [...saved.keys()].filter(key => key.startsWith(id + '\n')).map(key => key.slice(id.length + 1)) }
    },
    panel: (id, panel, data) => { posts.push([id, panel, data]); },
    failed: (id, reason) => { failed.push([id, reason]); },
    options: { patience: 1500, ping: 300 }
  });
  // The machine's own proxy knows nothing about the test host names.
  await session.defaultSession.setProxy({ mode: 'direct' });
  const local = await servers(home, ports);
  const page = id => hosts.contents(id);
  // Runs in the page's own world, exactly where plugin code runs.
  const inside = (id, code) => page(id).executeJavaScript('(async()=>{' + code + '})()', true);
  const loaded = id => waitFor(() => page(id)?.executeJavaScript('globalThis.loaded===true'), id + ' to load');
  const A = 'fixture/alpha', B = 'fixture/beta', H = 'fixture/hang';
  const settle = 'const settle=p=>p.then(value=>({value}),error=>({error:String(error.message)}));';

  let raw;
  try {
    await hosts.start(plugin('alpha'));
    await hosts.start(plugin('beta'));
    await Promise.all([loaded(A), loaded(B)]);

    await check('host window is hidden, sandboxed and loads the plugin entry', async () => {
      const state = await inside(A, 'return {id:agentterm.plugin.id,version:agentterm.plugin.version,url:location.href,keys:Object.keys(agentterm).sort()}');
      assert.deepEqual(state, { id: A, version: '1.0.0', url: origin(A) + '/',
        keys: ['commands', 'git', 'notify', 'panel', 'plugin', 'sessions', 'storage', 'terminal', 'workspace'] });
      const owner = BrowserWindow.fromWebContents(page(A)), prefs = page(A).getLastWebPreferences();
      assert.equal(owner.isVisible(), false);
      assert.deepEqual([prefs.sandbox, prefs.contextIsolation, prefs.nodeIntegration, prefs.webviewTag], [true, true, false, false]);
      assert.equal(page(A).session.isPersistent(), false);
      assert.notEqual(page(A).session, page(B).session);
      assert.notEqual(page(A).session, session.defaultSession);
    });

    await check('a call with the permission succeeds and returns only the documented fields', async () => {
      assert.deepEqual(await inside(A, 'return agentterm.sessions.list()'),
        [{ id: SID, title: 'Shell', agent: 'shell', status: 'online', project: 'demo' }]);
    });

    await check('calls without the permission are refused before any backend runs', async () => {
      const replies = await inside(A, settle + `const s=${JSON.stringify(SID)};return Promise.all([
        settle(agentterm.terminal.tail(s,10)),settle(agentterm.terminal.send(s,'rm -rf ~\\n')),settle(agentterm.terminal.onOutput(s,()=>{})),
        settle(agentterm.workspace.list(s,'')),settle(agentterm.workspace.read(s,'a.txt')),settle(agentterm.workspace.write(s,'a.txt','x')),
        settle(agentterm.git.status(s)),settle(agentterm.git.diff(s,'a.txt'))])`);
      assert.deepEqual(replies.map(reply => reply.error), ['terminal:read', 'terminal:write', 'terminal:read', 'workspace:read',
        'workspace:read', 'workspace:write', 'git:read', 'git:read'].map(name => '插件没有 ' + name + ' 权限'));
      assert.deepEqual(await inside(B, settle + 'return settle(agentterm.sessions.list())'), { error: '插件没有 sessions:read 权限' });
      assert.deepEqual(calls, []);
    });

    await check('plugin code has no require, process or other Node and Electron globals', async () => {
      const seen = await inside(A, `return {types:['require','process','module','exports','Buffer','global','__dirname','__filename',
        'setImmediate','clearImmediate','ipcRenderer','electron','contextBridge'].filter(name=>typeof globalThis[name]!=='undefined'),
        viaBridge:(()=>{try{return agentterm.storage.get.constructor('return typeof process+typeof require')()}catch{return 'blocked'}})(),
        frozen:(()=>{try{agentterm.extra=1;agentterm.storage.get=1;}catch{};return typeof agentterm.extra+typeof agentterm.storage.get})(),
        worker:await new Promise(done=>{try{const w=new Worker('data:text/javascript,postMessage(1)');w.onmessage=()=>done('ran');w.onerror=()=>done('blocked');}catch{done('blocked')}})}`);
      assert.deepEqual(seen, { types: [], viaBridge: 'blocked', frozen: 'undefinedfunction', worker: 'blocked' });
    });

    await check('fetch, WebSocket, images and beacons to a host without permission fail', async () => {
      const result = await inside(A, settle + `const ws=url=>new Promise(done=>{try{const s=new WebSocket(url);s.onopen=()=>done('open');s.onerror=()=>done('error');}catch{done('error')}});
        const img=url=>new Promise(done=>{const i=new Image();i.onload=()=>done('load');i.onerror=()=>done('error');i.src=url;});
        return {denied:await settle(fetch('https://denied.test/fetch')),nocors:await settle(fetch('https://denied.test/nocors',{mode:'no-cors'})),
          plain:await settle(fetch('http://granted.test/http')),local:await settle(fetch('http://127.0.0.1:${ports.denied}/')),
          file:await settle(fetch('file:///etc/hosts')),ws:await ws('wss://denied.test/ws'),wsGranted:await ws('wss://granted.test/ws'),
          img:await img('https://denied.test/i.png'),beacon:navigator.sendBeacon('https://denied.test/beacon','x')}`);
      for (const name of ['denied', 'nocors', 'plain', 'local', 'file']) assert.ok(result[name].error, name + ' should fail');
      assert.deepEqual([result.ws, result.wsGranted, result.img], ['error', 'error', 'error']);
      if (local) assert.deepEqual(local.hits.denied, []);
    });

    if (!local) console.log('SKIP granted host checks: openssl is not available to make a test certificate');
    else await check('fetch to a granted host works; a redirect to another host is cancelled', async () => {
      const result = await inside(A, settle + `return {ok:await settle(fetch('https://granted.test/ok').then(r=>r.text())),
        redirect:await settle(fetch('https://granted.test/redirect').then(r=>r.text())),
        port:await settle(fetch('https://granted.test:${ports.denied}/port'))}`);
      assert.deepEqual(result.ok, { value: 'granted' });
      assert.ok(result.redirect.error && result.port.error);
      assert.deepEqual(local.hits.granted, ['/ok', '/redirect']);
      assert.deepEqual(local.hits.denied, []);
      // The same host is out of reach for a plugin that was not granted it.
      assert.ok((await inside(B, settle + "return settle(fetch('https://granted.test/beta'))")).error);
      assert.deepEqual(local.hits.granted, ['/ok', '/redirect']);
    });

    await check('the protocol serves a plugin its own files only: no other plugin, no traversal', async () => {
      const own = page(A).session, get = url => own.fetch(url).then(reply => reply.status, () => 'failed');
      const good = await own.fetch(origin(A) + '/secret.txt');
      assert.equal(await good.text(), 'alpha only\n');
      assert.equal(good.headers.get('x-content-type-options'), 'nosniff');
      assert.match(good.headers.get('content-security-policy'), /^default-src 'none'; script-src 'self';.*connect-src https:\/\/granted\.test;/);
      for (const url of [origin(B) + '/private.txt', origin(B) + '/', origin(A) + '/../beta/private.txt',
        origin(A) + '/%2e%2e/beta/private.txt', origin(A) + '/..%2fbeta%2fprivate.txt', origin(A) + '/..%5cbeta%5cprivate.txt',
        origin(A) + '/%252e%252e/beta/private.txt', origin(A) + '/x/..%2f..%2fbeta/private.txt', origin(A) + '//beta/private.txt',
        origin(A) + '/..;/beta/private.txt', origin(A) + '/missing.js'])
        assert.notEqual(await get(url), 200, url);
      const tags = await inside(A, `const load=src=>new Promise(done=>{const s=document.createElement('script');s.onload=()=>done('load');s.onerror=()=>done('error');s.src=src;document.head.append(s);});
        return {other:await load(${JSON.stringify(origin(B) + '/main.js')}),up:await load('/../beta/main.js'),encoded:await load('/%2e%2e%2fbeta%2fmain.js'),
          file:await load('file://${path.join(fixtures, 'beta', 'main.js')}'),inline:await new Promise(done=>{const s=document.createElement('script');s.textContent='globalThis.inlined=1';document.head.append(s);done(typeof inlined)}),
          evaluated:(()=>{try{return eval('1+1')}catch{return 'blocked'}})(),leaked:typeof betaLoaded}`);
      assert.deepEqual(tags, { other: 'error', up: 'error', encoded: 'error', file: 'error', inline: 'undefined', evaluated: 'blocked', leaked: 'undefined' });
    });

    await check('window.open and navigation are blocked', async () => {
      const before = BrowserWindow.getAllWindows().length;
      const opened = await inside(A, `const w=[window.open('https://denied.test/open'),window.open('about:blank'),window.open(${JSON.stringify(origin(B) + '/')})];
        return w.map(item=>item===null)`);
      assert.deepEqual(opened, [true, true, true]);
      for (const target of ['https://denied.test/navigate', 'https://granted.test/navigate', origin(B) + '/', origin(A) + '/secret.txt', 'file:///etc/hosts']) {
        await page(A).executeJavaScript('location.href=' + JSON.stringify(target) + ';0').catch(() => {});
        await delay(150);
        assert.equal(page(A).getURL(), origin(A) + '/', target);
      }
      assert.equal(await inside(A, 'return globalThis.loaded'), true);
      assert.equal(BrowserWindow.getAllWindows().length, before);
      if (local) assert.deepEqual(local.hits.denied, []);
    });

    await check('a plugin id forged in a message has no effect', async () => {
      await inside(B, "return agentterm.storage.set('owner','beta')");
      const tried = await inside(A, settle + `return Promise.all([settle(agentterm.storage.get('owner',{plugin:'fixture/beta',id:'fixture/beta'})),
        settle(agentterm.storage.get({plugin:'fixture/beta',key:'owner'})),settle(agentterm.storage.get('fixture/beta\\nowner')),
        settle(agentterm.storage.keys('fixture/beta')),settle(agentterm.storage.set('owner','alpha'))])`);
      assert.deepEqual(tried, [{ value: undefined }, { error: '无效的存储键。' }, { error: '无效的存储键。' }, { value: [] }, { value: true }]);
      assert.equal(saved.get(B + '\nowner'), '"beta"');
      assert.equal(saved.get(A + '\nowner'), '"alpha"');
      // A window that is not a plugin host gets nothing from the channel, whatever it claims to be.
      raw = new BrowserWindow({ show: false, webPreferences: { preload: path.join(fixtures, 'raw-preload.cjs'), sandbox: true, contextIsolation: true } });
      await raw.loadURL('about:blank');
      const forged = await raw.webContents.executeJavaScript(`Promise.all([raw('storage.get',['owner']),raw('storage.get',['owner'],'fixture/beta'),
        raw({id:'fixture/beta',method:'storage.get'},['owner']),raw('sessions.list',[],{plugin:'fixture/alpha'}),raw('pong',[])])`);
      assert.deepEqual(forged, Array(5).fill({ ok: false, error: '来源错误。' }));
    });

    await check('panel messages travel both ways through the host', async () => {
      posts.length = 0;
      hosts.relay(A, 'board', { n: 1, list: [new Date(0), 'x'], id: B });
      await waitFor(() => posts.length, 'the echo');
      assert.deepEqual(posts, [[A, 'board', { echo: { n: 1, list: [new Date(0), 'x'], id: B } }]]);
      assert.throws(() => hosts.relay(A, 'other', 1), /未声明的面板/);
      assert.throws(() => hosts.relay(B, 'board', 1), /未声明的面板/);
      assert.throws(() => hosts.relay('fixture/none', 'board', 1), /未在运行/);
    });

    await check('panel messages over 256 KiB are refused in both directions', async () => {
      posts.length = 0;
      const reply = await inside(A, settle + `return settle(agentterm.panel.post('board','x'.repeat(${LIMITS.message + 1})))`);
      assert.deepEqual(reply, { error: '消息超过 256 KiB。' });
      assert.throws(() => hosts.relay(A, 'board', 'x'.repeat(LIMITS.message + 1)), /256 KiB/);
      await delay(200);
      assert.deepEqual(posts, []);
    });

    await check('a panel in a sandboxed frame loads from the protocol without agentterm or network', async () => {
      hosts.serve(session.defaultSession);
      const file = path.join(home, 'embed.html');
      fs.writeFileSync(file, `<!doctype html><meta charset="utf-8">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; frame-src agentterm-plugin:">
        <script>window.got=[];addEventListener('message',event=>{if(event.source===document.querySelector('iframe').contentWindow)got.push(event.data);});</script>
        <iframe sandbox="allow-scripts" src="${origin(A)}/panel.html"></iframe>`);
      const frame = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } });
      try {
        await frame.loadFile(file);
        const first = await waitFor(() => frame.webContents.executeJavaScript('got[0]'), 'the panel to report');
        assert.deepEqual(first, { from: 'panel', api: 'undefined', node: 'undefined undefined', origin: 'null', fetched: 'blocked' });
        await frame.webContents.executeJavaScript("document.querySelector('iframe').contentWindow.postMessage({q:1},'*');0");
        assert.deepEqual(await waitFor(() => frame.webContents.executeJavaScript('got[1]'), 'the panel echo'), { echo: { q: 1 } });
        // The synthesized host page and other sessions' network grants do not exist here.
        assert.equal((await session.defaultSession.fetch(origin(A) + '/')).status, 404);
        assert.match((await session.defaultSession.fetch(origin(A) + '/panel.html')).headers.get('content-security-policy'), /connect-src 'none'/);
        assert.notEqual(await session.defaultSession.fetch(origin(A) + '/../beta/private.txt').then(reply => reply.status, () => 0), 200);
        if (local) assert.deepEqual(local.hits.denied, []);
      } finally { frame.destroy(); }
    });

    await check('a declared command runs in the host; an undeclared one cannot be registered', async () => {
      hosts.invoke(A, 'probe');
      await waitFor(() => inside(A, 'return probed===1'), 'the command to run');
      assert.deepEqual(await inside(A, settle + "return settle(agentterm.commands.register('format',()=>{}))"), { error: '命令未在清单中声明。' });
      assert.throws(() => hosts.invoke(A, 'format'), /没有注册此命令/);
      assert.throws(() => hosts.invoke(B, 'probe'), /没有注册此命令/);
    });

    await check('notifications are limited to six a minute', async () => {
      const replies = await inside(A, settle + "const out=[];for(let i=0;i<8;i++)out.push(await settle(agentterm.notify('n'+i,'body')));return out");
      assert.deepEqual(replies.map(reply => reply.value === true), [true, true, true, true, true, true, false, false]);
      assert.match(replies[6].error, /每分钟最多 6 条/);
      assert.equal(calls.filter(call => call[0] === 'notify').length, 6);
      assert.deepEqual(calls[0], ['notify', A, 'n0', 'body']);
    });

    await check('storage is limited to one mebibyte for each plugin', async () => {
      const replies = await inside(B, settle + `const big='x'.repeat(600*1024);return [await settle(agentterm.storage.set('a',big)),
        await settle(agentterm.storage.set('b',big)),await settle(agentterm.storage.keys())]`);
      assert.equal(replies[0].value, true);
      assert.match(replies[1].error, /1 MiB/);
      assert.deepEqual(replies[2].value.sort(), ['a', 'owner']);
    });

    await check('WebRTC cannot carry data past the request filter', async () => {
      const udp = dgram.createSocket('udp4'), seen = { host: 0, control: 0 };
      let who = 'control';
      udp.on('message', () => { seen[who]++; });
      const tcp = net.createServer(socket => { seen[who]++; socket.destroy(); });
      await new Promise(done => udp.bind(0, '127.0.0.1', done));
      await new Promise(done => tcp.listen(0, '127.0.0.1', done));
      const probe = `(async()=>{try{const pc=new RTCPeerConnection({iceServers:[{urls:'stun:127.0.0.1:${udp.address().port}'},
        {urls:'turn:127.0.0.1:${tcp.address().port}?transport=tcp',username:'u',credential:'p'}]});pc.createDataChannel('x');
        await pc.setLocalDescription(await pc.createOffer());await new Promise(done=>setTimeout(done,1500));pc.close();return 'ran';}catch(error){return 'unavailable';}})()`;
      try {
        // An ordinary window shows that the probe does reach the listeners when nothing stops it.
        const control = await raw.webContents.executeJavaScript(probe);
        who = 'host';
        const outcome = await page(A).executeJavaScript(probe);
        assert.equal(seen.host, 0, 'packets or connections from the host: ' + seen.host);
        console.log('  (control window: ' + control + ', ' + seen.control + ' contacts; host: ' + outcome + ', 0 contacts)');
        assert.ok(seen.control > 0, 'the control probe reached nothing, so this check proves nothing');
      } finally { udp.close(); tcp.close(); }
    });

    await check('requests outside the filter meet a dead proxy, with or without a system proxy', async () => {
      const dead = 'PROXY 127.0.0.1:1', own = page(A).session, ask = (from, url) => from.resolveProxy(url);
      assert.deepEqual([await ask(own, 'https://granted.test/'), await ask(own, 'https://denied.test/'), await ask(own, 'https://127.0.0.1:9/'),
        await ask(own, 'wss://granted.test.evil.test/'), await ask(page(B).session, 'https://granted.test/')], ['DIRECT', dead, dead, dead, dead]);
      // With a system proxy, a granted host keeps that route and everything else still goes nowhere.
      const scratch = session.fromPartition('plugin-route-test');
      await session.defaultSession.setProxy({ mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:9' });
      try {
        await hosts.route(scratch, ['granted.test']);
        assert.deepEqual([await ask(scratch, 'https://granted.test/'), await ask(scratch, 'https://denied.test/'),
          await ask(scratch, 'https://sub.granted.test/')], ['PROXY 127.0.0.1:9', dead, dead]);
      } finally { await session.defaultSession.setProxy({ mode: 'direct' }); }
    });

    await check('stop destroys the window and cancels subscriptions', async () => {
      await inside(A, 'await agentterm.sessions.onChange(()=>{});return 1');
      assert.equal(watchers, 1);
      const contents = page(A), owner = BrowserWindow.fromWebContents(contents);
      assert.equal(hosts.stop(A), true);
      assert.equal(watchers, 0);
      assert.equal(hosts.running(A), false);
      await waitFor(() => owner.isDestroyed() && contents.isDestroyed(), 'the window to go');
      assert.equal(hosts.stop(A), false);
      assert.throws(() => hosts.relay(A, 'board', 1), /未在运行/);
      assert.throws(() => hosts.invoke(A, 'probe'), /没有注册此命令/);
      assert.deepEqual(failed, []);
    });

    await check('a host stuck in while(true) is judged unresponsive and stopped', async () => {
      await hosts.start(plugin('hang'));
      await loaded(H);
      const contents = page(H), began = Date.now();
      // Long enough to show that an idle host is not mistaken for a stuck one.
      await delay(2500);
      assert.equal(hosts.running(H), true);
      assert.deepEqual(failed, []);
      hosts.invoke(H, 'hang');
      await waitFor(() => failed.length, 'the watchdog', 8000);
      assert.deepEqual(failed, [[H, 'unresponsive']]);
      assert.equal(hosts.running(H), false);
      await waitFor(() => contents.isDestroyed(), 'the stuck window to go');
      console.log('  (stopped ' + (Date.now() - began - 2500) + ' ms after the loop began; patience 1500 ms, ping 300 ms)');
      // The other host kept working throughout.
      assert.equal(await inside(B, "return agentterm.storage.get('owner')"), 'beta');
    });

    await check('a crashed host is restarted three times in five minutes, then stopped', async () => {
      failed.length = 0;
      for (let round = 1; round <= 3; round++) {
        const old = page(B);
        old.forcefullyCrashRenderer();
        await waitFor(() => page(B) && page(B) !== old, 'restart ' + round);
        await loaded(B);
        assert.equal(old.isDestroyed(), true);
        assert.deepEqual(failed, []);
      }
      assert.equal(await inside(B, "return agentterm.storage.get('owner')"), 'beta');
      const last = page(B);
      last.forcefullyCrashRenderer();
      await waitFor(() => failed.length, 'the restart limit');
      assert.deepEqual(failed, [[B, 'restarts']]);
      assert.equal(hosts.running(B), false);
      await waitFor(() => last.isDestroyed(), 'the last window to go');
    });

    await check('shutdown destroys every host and removes the channel', async () => {
      await hosts.start(plugin('alpha'));
      await loaded(A);
      const contents = page(A);
      hosts.shutdown();
      await waitFor(() => contents.isDestroyed(), 'the window to go');
      assert.equal(BrowserWindow.getAllWindows().filter(win => win !== raw).length, 0);
      const reply = await raw.webContents.executeJavaScript("raw('storage.keys',[])");
      assert.match(reply.thrown, /No handler registered/);
    });
  } catch (error) {
    failures++;
    console.log('FAIL setup\n  ' + (error?.stack || error));
  } finally {
    try { hosts.shutdown(); } catch {}
    if (raw && !raw.isDestroyed()) raw.destroy();
    local?.close();
  }
  return failures;
}

module.exports = { run };
