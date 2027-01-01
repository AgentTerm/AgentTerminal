'use strict';
// The parts of the plugin host that need no Electron: addresses, the file protocol,
// permission checks, argument validation, rate limits and quotas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Api, Limiter, serve, locate, segments, hostname, identity, origin, network, policy, permitted,
  explain, LIMITS } = require('../electron/plugins/host.cjs');

const SID = '11111111-2222-3333-4444-555555555555';

function world(grants = []) {
  const calls = [], saved = new Map(), events = [], posts = [];
  let clock = 0;
  const note = name => (...args) => { calls.push([name, ...args]); return world.results?.[name]; };
  const backends = {
    sessions: { list: () => { calls.push(['sessions.list']);
      return [{ id: SID, title: 'One', agent: 'shell', status: 'online', project: 'demo', path: '/Users/me/demo', secret: 'x' }]; },
      subscribe: listener => { backends.changed = listener; return () => { calls.push(['sessions.stop']); }; } },
    terminal: { tail: (id, lines) => { calls.push(['tail', id, lines]); return 'line\n'; }, send: note('send'),
      subscribe: (id, listener) => { backends.output = listener; return () => { calls.push(['output.stop', id]); }; } },
    workspace: { list: (id, dir) => { calls.push(['list', id, dir]); return [{ name: 'a.txt', path: 'a.txt', dir: false, real: '/abs/a.txt' }]; },
      read: (id, file) => { calls.push(['read', id, file]); return { text: 'hello', version: 'v' }; }, write: note('write') },
    git: { status: () => ({ branch: 'main', stagedVersion: 'x', files: [{ path: 'a', staged: true, unstaged: false, kind: 'M', extra: 1 }] }),
      diff: () => 'diff --git' },
    notify: note('notify'),
    storage: { get: (id, key) => saved.get(id + '\n' + key), set: (id, key, value) => { saved.set(id + '\n' + key, value); },
      delete: (id, key) => { saved.delete(id + '\n' + key); },
      keys: id => [...saved.keys()].filter(key => key.startsWith(id + '\n')).map(key => key.slice(id.length + 1)) }
  };
  const api = new Api({ granted: () => grants, backends, panel: (...args) => { posts.push(args); }, now: () => clock });
  const state = api.state({ id: 'octo/demo', panels: ['board'], commands: ['sync'] }, event => events.push(event));
  return { api, state, calls, saved, events, posts, backends, grants, tick: ms => { clock += ms; },
    call: (method, ...args) => api.call(state, method, args) };
}
const denied = permission => ({ ok: false, error: '插件没有 ' + permission + ' 权限' });

test('plugin ids map to distinct, reversible host names', () => {
  assert.equal(hostname('Octo/AgentTerm-Kotlin'), 'octo-2fagentterm-2dkotlin');
  assert.equal(identity(hostname('Octo/a.b_c')), 'octo/a.b_c');
  assert.equal(origin('a/b'), 'agentterm-plugin://a-2fb');
  assert.notEqual(hostname('a-b/c'), hostname('a/b-c'));
  assert.notEqual(hostname('a/b-2fc'), hostname('a/b/c'.replace('/c', '-2fc') + 'x'));
  for (const bad of ['', 'octo', 'a-2fb-', 'A-2fb', 'a-2Fb', 'a/b', 'a-2fb.evil.com', 'a-2fb-2f..', 'a-2fb-00', '-2fa'])
    assert.equal(identity(bad), null, bad);
  for (const bad of ['nope', '../x', 'a/b/c', 'a/' + 'x'.repeat(101), 42, null])
    assert.throws(() => hostname(bad), /无效的插件标识/);
});

test('request paths: traversal and encoding tricks are refused', () => {
  assert.deepEqual(segments('/main.js'), ['main.js']);
  assert.deepEqual(segments('/assets/a%20b.png'), ['assets', 'a b.png']);
  for (const bad of ['', 'main.js', '/', '//etc/passwd', '/a//b', '/..', '/../x', '/a/../b', '/a/./b', '/.', '/.hidden',
    '/%2e%2e/x', '/%2E%2E/x', '/a/%2e%2e%2fb', '/a%2fb', '/a%2Fb', '/a%5cb', '/a\\b', '/..%2f..%2fetc', '/%252e%252e/x',
    '/a%00.js', '/a%0a', '/%c0%ae%c0%ae/x', '/%', '/%zz', '/C:', '/a:b', '/file.js.', '/file.js%20', '/\uff0e\uff0e/x',
    '/a\u2215b', '/' + 'a'.repeat(256), '/' + 'a/'.repeat(40) + 'b', 42, null])
    assert.equal(segments(bad), null, String(bad));
});

test('the protocol serves only regular files inside the plugin directory', async t => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-host-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const mine = path.join(root, 'mine'), other = path.join(root, 'other');
  fs.mkdirSync(path.join(mine, 'sub'), { recursive: true });
  fs.mkdirSync(other);
  fs.writeFileSync(path.join(mine, 'main.js'), 'ok()');
  fs.writeFileSync(path.join(mine, 'sub', 'style.css'), 'a{}');
  fs.writeFileSync(path.join(mine, 'page.html'), '<p>');
  fs.writeFileSync(path.join(mine, 'blob.xyz'), 'x');
  fs.writeFileSync(path.join(other, 'private.txt'), 'secret');
  fs.writeFileSync(path.join(root, 'outside.txt'), 'secret');
  let links = true;
  try {
    fs.symlinkSync(path.join(root, 'outside.txt'), path.join(mine, 'link.txt'));
    fs.symlinkSync(other, path.join(mine, 'dir'));
    fs.symlinkSync(path.join(mine, 'main.js'), path.join(mine, 'inner.js'));
  } catch { links = false; }

  assert.equal((await locate(mine, '/main.js')).bytes.toString(), 'ok()');
  assert.equal((await locate(mine, '/sub/style.css')).bytes.toString(), 'a{}');
  for (const bad of ['/sub', '/missing.js', '/../other/private.txt', '/%2e%2e/other/private.txt', '/..%2fother%2fprivate.txt',
    '/sub/../../outside.txt', '/main.js/x', ...(links ? ['/link.txt', '/dir/private.txt', '/inner.js'] : [])])
    assert.equal(await locate(mine, bad), null, bad);
  assert.equal(await locate('relative', '/main.js'), null);

  const host = hostname('octo/demo'), base = 'agentterm-plugin://' + host;
  const lookup = name => name === host ? { directory: mine, main: 'main.js', network: ['network:api.example.com', 'sessions:read'] } : null;
  const get = (url, page = true, method = 'GET') => serve({ url, method }, lookup, page);

  const script = await get(base + '/main.js');
  assert.equal(script.status, 200);
  assert.equal(await script.text(), 'ok()');
  assert.equal(script.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(script.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(script.headers.get('content-security-policy'), policy(['api.example.com']));
  assert.equal((await get(base + '/sub/style.css')).headers.get('content-type'), 'text/css; charset=utf-8');
  assert.equal((await get(base + '/page.html')).headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal((await get(base + '/blob.xyz')).headers.get('content-type'), 'application/octet-stream');
  assert.equal((await get(base + '/main.js?x=../../etc#y')).status, 200);

  const page = await get(base + '/');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<script src="\/main\.js"><\/script>/);
  assert.match(page.headers.get('content-security-policy'), /connect-src https:\/\/api\.example\.com;/);
  // In the main window's session there is no host page and no network access.
  assert.equal((await get(base + '/', false)).status, 404);
  assert.match((await get(base + '/page.html', false)).headers.get('content-security-policy'), /connect-src 'none'/);

  for (const bad of [base + '/missing.js', base + '/sub', base + '/%2e%2e/other/private.txt', base + '/..%2fother%2fprivate.txt',
    base + '/%252e%252e/outside.txt', base + '/sub%2fstyle.css', base + '/.hidden', base + ':8080/main.js',
    'agentterm-plugin://user@' + host + '/main.js', 'agentterm-plugin://' + hostname('octo/other') + '/private.txt',
    'agentterm-plugin://evil.example/main.js', 'agentterm-plugin://' + host + '.evil.example/main.js',
    'https://' + host + '/main.js', ...(links ? [base + '/link.txt', base + '/dir/private.txt'] : [])]) {
    const reply = await get(bad);
    assert.equal(reply.status, 404, bad);
    assert.equal(await reply.text(), '', bad);
    assert.equal(reply.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(reply.headers.get('content-security-policy'));
  }
  assert.equal((await get(base + '/main.js', true, 'POST')).status, 405);
  // An entry that is not a plain relative path yields no host page at all.
  const odd = await serve(new Request(base + '/'), () => ({ directory: mine, main: '../other/private.txt' }), true);
  assert.equal(odd.status, 404);
});

test('network permissions, the content security policy and the request filter', () => {
  assert.deepEqual(network(['sessions:read', 'network:api.example.com', 'network:api.example.com', 'network:*.example.com',
    'network:localhost', 'network:127.0.0.1', 'network:10.0.0.1', 'network:Example.com', 'network:a.b:8080',
    'network:a.b/path', 'network:', 'network:[::1]', 'network:a..b', 'network:-a.b', 7]), ['api.example.com']);
  assert.equal(network(Array.from({ length: 12 }, (_value, index) => 'network:h' + index + '.example.com')).length, 8);
  assert.deepEqual(network('network:a.b'), []);
  assert.equal(policy([]), "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
    "font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'");
  assert.match(policy(['a.example.com', 'b.example.com']), /connect-src https:\/\/a\.example\.com https:\/\/b\.example\.com;/);

  const host = hostname('octo/demo'), hosts = ['api.example.com'];
  for (const ok of ['agentterm-plugin://' + host + '/main.js', 'https://api.example.com/v1?x=1', 'https://API.example.com/'])
    assert.equal(permitted(ok, host, hosts), true, ok);
  for (const bad of ['agentterm-plugin://' + hostname('octo/other') + '/x', 'http://api.example.com/', 'wss://api.example.com/',
    'ws://api.example.com/', 'https://api.example.com:8443/', 'https://user:pw@api.example.com/', 'https://api.example.com.evil.com/',
    'https://evil.com/?api.example.com', 'https://sub.api.example.com/', 'file:///etc/passwd', 'data:text/plain,x', 'blob:x',
    'chrome://gpu', 'devtools://devtools/x', 'ftp://api.example.com/', 'about:blank', 'not a url', ''])
    assert.equal(permitted(bad, host, hosts), false, bad);
  assert.equal(permitted('https://api.example.com/', host, []), false);
});

test('every permission-gated interface is refused without its permission', async () => {
  const w = world([]);
  const gated = { 'sessions.list': ['sessions:read'], 'sessions.watch': ['sessions:read'], 'terminal.tail': ['terminal:read', SID, 10],
    'terminal.watch': ['terminal:read', SID], 'terminal.send': ['terminal:write', SID, 'ls\n'], 'workspace.list': ['workspace:read', SID, ''],
    'workspace.read': ['workspace:read', SID, 'a.txt'], 'workspace.write': ['workspace:write', SID, 'a.txt', 'x'],
    'git.status': ['git:read', SID], 'git.diff': ['git:read', SID, 'a.txt'], notify: ['notifications', 'Title', 'Body'] };
  for (const [method, [permission, ...args]] of Object.entries(gated))
    assert.deepEqual(await w.call(method, ...args), denied(permission), method);
  assert.deepEqual(w.calls, []);
  // One permission never implies another, and unknown permission strings grant nothing.
  const read = world(['terminal:read', 'workspace:read', 'network:a.example.com', '*', 'terminal:*']);
  assert.deepEqual(await read.call('terminal.send', SID, 'x'), denied('terminal:write'));
  assert.deepEqual(await read.call('workspace.write', SID, 'a', 'x'), denied('workspace:write'));
  assert.deepEqual(await read.call('sessions.list'), denied('sessions:read'));
  assert.equal((await read.call('terminal.tail', SID, 5)).ok, true);
  assert.deepEqual(await world(() => { throw Error(); }).call('sessions.list'), denied('sessions:read'));
  for (const method of ['eval', 'storage.clear', '__proto__', 'constructor', 'toString', 'plugin.start', '', 'pong'])
    assert.deepEqual(await w.call(method), { ok: false, error: '不支持的接口。' }, method);
  assert.deepEqual(await w.api.call(w.state, 'storage.keys', 'x'), { ok: false, error: '参数错误。' });
  assert.deepEqual(await w.api.call(w.state, 7, []), { ok: false, error: '参数错误。' });
  assert.deepEqual(await w.api.call(w.state, 'storage.keys', [1, 2, 3, 4, 5]), { ok: false, error: '参数错误。' });
});

test('granted interfaces validate every argument and return only the documented fields', async () => {
  const w = world(['sessions:read', 'terminal:read', 'terminal:write', 'workspace:read', 'workspace:write', 'git:read', 'notifications']);
  assert.deepEqual(await w.call('sessions.list'),
    { ok: true, value: [{ id: SID, title: 'One', agent: 'shell', status: 'online', project: 'demo' }] });
  assert.deepEqual((await w.call('workspace.list', SID, '')).value, [{ name: 'a.txt', path: 'a.txt', dir: false }]);
  assert.deepEqual(await w.call('workspace.read', SID, 'src/a.txt'), { ok: true, value: 'hello' });
  assert.deepEqual((await w.call('git.status', SID)).value,
    { branch: 'main', files: [{ path: 'a', staged: true, unstaged: false, kind: 'M' }] });
  assert.deepEqual(await w.call('git.diff', SID, 'a.txt'), { ok: true, value: 'diff --git' });
  assert.deepEqual(await w.call('terminal.tail', SID, 20), { ok: true, value: 'line\n' });
  assert.deepEqual(await w.call('terminal.send', SID.toUpperCase(), 'ls\n'), { ok: true, value: true });
  assert.deepEqual(w.calls.at(-1), ['send', SID, 'ls\n']);
  w.calls.length = 0;

  const bad = [
    ...['', 'x', SID + '0', SID + '/../x', ' ' + SID, null, undefined, 1, {}, [SID], { toString: () => SID }].flatMap(id => [
      ['terminal.tail', id, 5], ['terminal.send', id, 'x'], ['terminal.watch', id], ['workspace.list', id, ''],
      ['workspace.read', id, 'a'], ['workspace.write', id, 'a', 'x'], ['git.status', id], ['git.diff', id, 'a']]),
    ...[0, -1, 1.5, 1001, '5', NaN, Infinity, null, undefined, [5]].map(lines => ['terminal.tail', SID, lines]),
    ...['', 5, null, ['x'], 'x'.repeat(LIMITS.input + 1)].map(input => ['terminal.send', SID, input]),
    ...['/etc/passwd', '../x', 'a/../../x', 'a//b', './a', 'a/./b', 'a\\b', 'C:/x', 'c:x', 'a\0b', '.git/config', 'a/.GIT/x', 'a/',
      5, null, {}, ['a'], 'a/'.repeat(2100) + 'b'].flatMap(file => [['workspace.read', SID, file],
      ['workspace.write', SID, file, 'x'], ['git.diff', SID, file], ['workspace.list', SID, file]]),
    ['workspace.read', SID, ''], ['workspace.write', SID, '', 'x'], ['git.diff', SID, ''],
    ...[5, null, undefined, {}, 'a\0b', 'x'.repeat(LIMITS.text + 1)].map(body => ['workspace.write', SID, 'a.txt', body]),
    ...['', 5, null, 'x'.repeat(81), '\n\t', { title: 'x' }].map(title => ['notify', title, 'b']),
    ...[5, {}, 'x'.repeat(401)].map(body => ['notify', 'Title', body])
  ];
  for (const [method, ...args] of bad) {
    const reply = await w.call(method, ...args);
    assert.equal(reply.ok, false, method + ' ' + JSON.stringify(args).slice(0, 80));
    assert.doesNotMatch(reply.error, /权限/);
  }
  assert.deepEqual(w.calls, [], 'no backend is reached with invalid arguments');

  await w.call('notify', ' Build\r\ndone\u2028 ', 'line one\nline two');
  assert.deepEqual(w.calls.at(-1), ['notify', 'octo/demo', 'Build done', 'line one line two']);
});

test('backend failures do not leak paths to the plugin', async () => {
  assert.equal(explain(Object.assign(Error("ENOENT: no such file or directory, open '/Users/me/x'"), { code: 'ENOENT' })), '操作失败。');
  assert.equal(explain(Error('fatal: /Users/me/project is not a repository')), '操作失败。');
  assert.equal(explain(Error('C:\\Users\\me')), '操作失败。');
  assert.equal(explain(Error('x'.repeat(400))), '操作失败。');
  assert.equal(explain(Error('请打开 Git 仓库根目录。')), '请打开 Git 仓库根目录。');
  assert.equal(explain(null), '操作失败。');
  const w = world(['workspace:read']);
  w.backends.workspace.read = () => { throw Error('/private/secret/path 不存在'); };
  assert.deepEqual(await w.call('workspace.read', SID, 'a'), { ok: false, error: '操作失败。' });
  w.backends.workspace = {};
  assert.deepEqual(await w.call('workspace.read', SID, 'a'), { ok: false, error: '此接口不可用。' });
});

test('notifications: six a minute for each plugin', async () => {
  const w = world(['notifications']);
  for (let index = 0; index < 6; index++) assert.equal((await w.call('notify', 'n' + index, '')).ok, true);
  assert.match((await w.call('notify', 'seventh', '')).error, /每分钟最多 6 条/);
  w.tick(59999);
  assert.equal((await w.call('notify', 'early', '')).ok, false);
  w.tick(1);
  assert.equal((await w.call('notify', 'later', '')).ok, true);
  assert.equal(w.calls.filter(call => call[0] === 'notify').length, 7);
  // Another plugin has its own allowance.
  const other = w.api.state({ id: 'octo/other', panels: [], commands: [] }, () => {});
  assert.equal((await w.api.call(other, 'notify', ['hi', ''])).ok, true);

  const limiter = new Limiter(2, 100, () => w.clock ?? 0);
  assert.deepEqual([limiter.take(), limiter.take(), limiter.take()], [true, true, false]);
});

test('calls are rate limited as a whole', async () => {
  const w = world([]);
  for (let index = 0; index < LIMITS.calls; index++) await w.call('storage.keys');
  assert.deepEqual(await w.call('storage.keys'), { ok: false, error: '调用过于频繁。' });
  w.tick(LIMITS.callsWindow);
  assert.equal((await w.call('storage.keys')).ok, true);
});

test('storage: per plugin, JSON values, one mebibyte in total', async () => {
  const w = world([]);
  assert.deepEqual(await w.call('storage.get', 'missing'), { ok: true, value: undefined });
  assert.equal((await w.call('storage.set', 'a', { n: 1, list: [true, null, 'x'] })).ok, true);
  assert.deepEqual((await w.call('storage.get', 'a')).value, { n: 1, list: [true, null, 'x'] });
  assert.deepEqual((await w.call('storage.keys')).value, ['a']);
  assert.deepEqual([...w.saved.keys()], ['octo/demo\na']);

  for (const key of ['', 5, null, {}, 'x'.repeat(129), 'a\nb', 'a\0'])
    assert.equal((await w.call('storage.set', key, 1)).error, '无效的存储键。');
  const loop = {}; loop.self = loop;
  for (const value of [undefined, () => 1, loop, 10n])
    assert.equal((await w.call('storage.set', 'k', value)).error, '值必须可以序列化为 JSON。');

  const half = 'x'.repeat(600 * 1024);
  assert.equal((await w.call('storage.set', 'big', half)).ok, true);
  assert.match((await w.call('storage.set', 'big2', half)).error, /1 MiB/);
  assert.equal(w.saved.has('octo/demo\nbig2'), false);
  // Replacing a value counts only the difference; parallel writes cannot both slip under the limit.
  assert.equal((await w.call('storage.set', 'big', half + 'y')).ok, true);
  assert.equal((await w.call('storage.delete', 'big')).ok, true);
  const both = await Promise.all([w.call('storage.set', 'p1', half), w.call('storage.set', 'p2', half)]);
  assert.deepEqual(both.map(reply => reply.ok), [true, false]);
  assert.match((await w.call('storage.set', 'wide', '\u4e2d'.repeat(200 * 1024))).error, /1 MiB/, 'the limit counts bytes');

  // Usage is measured from what is already stored, and other plugins' data is neither counted nor reachable.
  const again = world([]);
  again.saved.set('octo/demo\nold', JSON.stringify(half));
  again.saved.set('octo/other\nsecret', '"theirs"');
  assert.match((await again.call('storage.set', 'new', half)).error, /1 MiB/);
  assert.deepEqual((await again.call('storage.keys')).value, ['old']);
  assert.deepEqual(await again.call('storage.get', 'secret'), { ok: true, value: undefined });
  assert.deepEqual(await again.call('storage.get', '../octo/other\nsecret'), { ok: false, error: '无效的存储键。' });

  const many = world([]);
  for (let index = 0; index < LIMITS.keys; index++) await many.api.storage(many.state, 'set', 'k' + index, 1);
  assert.equal((await many.call('storage.set', 'extra', 1)).error, '存储键过多。');
  assert.equal((await many.call('storage.set', 'k0', 2)).ok, true);
});

test('panel messages, commands and subscriptions', async () => {
  const w = world(['sessions:read', 'terminal:read']);
  assert.equal((await w.call('panel.post', 'board', { hello: [1, 2] })).ok, true);
  assert.deepEqual(w.posts, [['octo/demo', 'board', { hello: [1, 2] }]]);
  for (const panel of ['other', '', null, 5, ['board'], '__proto__'])
    assert.equal((await w.call('panel.post', panel, 1)).error, '未声明的面板。');
  assert.equal((await w.call('panel.post', 'board', 'x'.repeat(LIMITS.message + 1))).error, '消息超过 256 KiB。');
  assert.equal((await w.call('panel.post', 'board', 'x'.repeat(LIMITS.message - 64))).ok, true);
  assert.equal(w.posts.length, 2);

  assert.equal((await w.call('commands.register', 'sync')).ok, true);
  assert.equal((await w.call('commands.register', 'undeclared')).error, '命令未在清单中声明。');
  assert.deepEqual([...w.state.commands], ['sync']);

  await w.call('sessions.watch');
  await w.call('sessions.watch');
  w.backends.changed();
  await new Promise(done => setImmediate(done));
  assert.deepEqual(w.events, [{ type: 'sessions', sessions: [{ id: SID, title: 'One', agent: 'shell', status: 'online', project: 'demo' }] }]);

  await w.call('terminal.watch', SID);
  w.backends.output('hello');
  w.backends.output({ not: 'text' });
  assert.deepEqual(w.events.at(-1), { type: 'output', session: SID, data: 'hello' });
  assert.equal(w.events.length, 2);
  // A permission revoked while subscribed stops events without waiting for the plugin to ask again.
  w.grants.length = 0;
  w.backends.output('after');
  w.backends.changed();
  await new Promise(done => setImmediate(done));
  assert.equal(w.events.length, 2);
  w.grants.push('terminal:read');

  for (let index = 1; index < LIMITS.watches; index++)
    assert.equal((await w.call('terminal.watch', SID.slice(0, -2) + String(index).padStart(2, '0'))).ok, true);
  assert.equal((await w.call('terminal.watch', SID.slice(0, -2) + '99')).error, '订阅的会话过多。');
  assert.equal((await w.call('terminal.unwatch', SID)).ok, true);
  assert.deepEqual(w.calls.at(-1), ['output.stop', SID]);

  w.api.release(w.state);
  assert.equal(w.calls.filter(call => call[0] === 'output.stop').length, LIMITS.watches);
  assert.equal(w.calls.filter(call => call[0] === 'sessions.stop').length, 1);
  assert.equal(w.state.commands.size, 0);
  w.backends.output('late');
  assert.equal(w.events.length, 2);
});
