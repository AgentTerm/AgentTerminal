// Plugin download and installation against a fake network. No request leaves the
// machine: fetch is injected, and the one real-HTTP test talks to a local server.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { Installer, InstallError, parseIndex, parseRepository, satisfies, compare, commandLines, LIMITS } = require('../electron/plugins/install.cjs');
const { ArchiveError } = require('../electron/plugins/archive.cjs');
const { pack, tar, gzip, sha256 } = require('./fixtures/plugin-pack.cjs');

const area = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-install-')));
test.after(() => fs.rmSync(area, { recursive: true, force: true }));
const REGISTRY = 'https://plugins.example.invalid/index.json';
const ID = 'octo/agentterm-kotlin';
const release = (id, version, file = 'agentterm-plugin.tgz') => 'https://github.com/' + id + '/releases/download/v' + version + '/' + file;
const latest = (id, file = 'agentterm-plugin.tgz.sha256') => 'https://github.com/' + id + '/releases/latest/download/' + file;
const cdn = name => 'https://release-assets.githubusercontent.com/github-production-release-asset/' + name + '?sig=abc';

const manifest = (id = ID, version = '1.2.0', extra = {}) => ({
  manifestVersion: 1, id, name: 'Kotlin 语言服务', version, description: 'Kotlin', engines: { agentterm: '>=0.3.0' },
  contributes: { languageServers: [{ id: 'kotlin', languages: ['kotlin'], commands: ['kotlin-language-server', 'kls'], args: ['--stdio', 'two words'] }],
    agents: [{ id: 'aider', name: 'Aider', commands: ['aider'], args: [] }] },
  permissions: ['sessions:read'], ...extra,
});
const bundle = (object, files = {}) => pack({ 'agentterm-plugin.json': JSON.stringify(object), 'README.md': 'hello', ...files });
// Stands in for manifest.cjs, which is written separately.
const validate = object => object.invalid ? { manifest: null, errors: ['name 必填', 'version 不正确'] } : { manifest: object, errors: [] };

function entry(id, version, buffer, extra = {}) {
  return { id, name: 'Kotlin 语言服务', description: 'Kotlin', author: 'octo', tier: 'listed', repository: 'https://github.com/' + id,
    latest: { version, url: release(id, version), sha256: sha256(buffer), size: buffer.length, engines: { agentterm: '>=0.3.0' },
      permissions: [], contributes: { languageServers: 1 }, code: false, ...extra.latest }, ...extra.top };
}
const indexOf = (...plugins) => JSON.stringify({ schema: 1, generated: '2027-01-02T00:00:00Z', plugins });

const ok = (body, headers = {}) => () => new Response(body, { status: 200, headers });
const redirect = (location, status = 302) => () => new Response(null, { status, headers: { location } });

let serial = 0;
function setup(routes = {}, options = {}) {
  const home = path.join(area, 'case-' + (serial += 1));
  const root = path.join(home, 'Plugins'), temp = path.join(home, 'Temp');
  const calls = [], saved = [], records = options.records || [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    const route = routes[url];
    if (!route) return new Response('not found', { status: 404 });
    return route(url, init);
  };
  const store = {
    installed: () => records,
    save: (record, context) => {
      if (options.saveFails) throw Error('disk full');
      saved.push({ record, context });
      const at = records.findIndex(item => item.id === record.id);
      if (at < 0) records.push(record); else records[at] = record;
    },
  };
  const installer = new Installer({ root, temp, registryUrl: REGISTRY, appVersion: '0.3.0', fetch, validate, store, ...options.installer });
  return { installer, root, temp, calls, saved, records, routes };
}
const reason = (expected, type = InstallError) => error => {
  assert.ok(error instanceof type, 'expected ' + type.name + ', got ' + (error && error.stack));
  assert.equal(error.reason, expected, error.message);
  assert.match(error.message, /[\u4e00-\u9fff]/);
  return true;
};
const empty = dir => !fs.existsSync(dir) || fs.readdirSync(dir).length === 0;

// The usual case: one plugin in the index, downloaded through one redirect.
function listed(object = manifest(), options = {}) {
  const buffer = options.buffer || bundle(object, options.files);
  const item = entry(ID, '1.2.0', buffer, options.entry);
  return setup({
    [REGISTRY]: ok(indexOf(item)),
    [release(ID, '1.2.0')]: redirect(cdn('one')),
    [cdn('one')]: ok(buffer),
    ...options.routes,
  }, options);
}

test('version helpers', () => {
  assert.equal(compare('1.2.3', '1.2.3'), 0);
  assert.equal(compare('1.10.0', '1.9.9'), 1);
  assert.equal(compare('1.0.0-beta', '1.0.0'), -1);
  assert.equal(compare('1.0.0-beta.2', '1.0.0-beta.10'), -1);
  assert.equal(compare('1.0.0-alpha', '1.0.0-1'), 1);
  assert.equal(satisfies('>=0.3.0', '0.3.0'), true);
  assert.equal(satisfies('>=0.3.0', '0.2.9'), false);
  assert.equal(satisfies('>=0.3.0', '0.3.0-beta'), false);
  for (const range of ['^0.3.0', '0.3.0', '>=0.3', '>= 0.3.0', '*', '', null, '>=0.3.0 || <9']) assert.equal(satisfies(range, '9.9.9'), false, String(range));
});

test('repository addresses', () => {
  for (const input of ['octo/repo', 'https://github.com/octo/repo', 'https://github.com/octo/repo/', 'https://github.com/octo/repo.git', '  octo/repo  '])
    assert.equal(parseRepository(input), 'octo/repo', input);
  assert.throws(() => parseRepository('http://github.com/octo/repo'), reason('protocol'));
  assert.throws(() => parseRepository('file:///etc/passwd'), reason('protocol'));
  for (const input of ['https://gitlab.com/octo/repo', 'https://github.com.evil.example/octo/repo', 'https://user:pw@github.com/octo/repo',
    'https://github.com:8443/octo/repo', 'https://github.com/octo/repo/tree/main', 'https://github.com/octo/repo?x=1', 'https://github.com/octo/..',
    'https://github.com/octo/x/../repo', 'octo/..', 'octo/.', 'octo', '-bad/repo', 'octo/re po', 'octo/repo/extra', '', null, 42, 'o'.repeat(400) + '/r'])
    assert.throws(() => parseRepository(input), reason('repository'), String(input));
});

test('command lines shown before installing', () => {
  assert.deepEqual(commandLines(manifest()), ['aider', 'kotlin-language-server --stdio "two words"', 'kls --stdio "two words"']);
  assert.deepEqual(commandLines({}), []);
  assert.deepEqual(commandLines({ contributes: { agents: 'nonsense', themes: [{ commands: ['x'] }] } }), []);
});

test('index: valid entries are kept and rebuilt, bad ones are dropped', () => {
  const buffer = bundle(manifest());
  const good = entry(ID, '1.2.0', buffer);
  const variants = [
    { ...good, id: 'octo/other' },                                                   // repository and url belong to another id
    { ...good, id: 'octo/..', repository: 'https://github.com/octo/..' },
    { ...good, tier: 'verified' },
    { ...good, name: '' },
    { ...good, description: 'x'.repeat(201) },
    { ...good, repository: 'https://example.com/octo/agentterm-kotlin' },
    { ...good, latest: { ...good.latest, url: 'https://evil.example/' + ID + '/releases/download/v1.2.0/agentterm-plugin.tgz' } },
    { ...good, latest: { ...good.latest, url: release(ID, '9.9.9') } },
    { ...good, latest: { ...good.latest, url: release(ID, '1.2.0') + '?x=1' } },
    { ...good, latest: { ...good.latest, sha256: 'ABC' } },
    { ...good, latest: { ...good.latest, size: LIMITS.archive + 1 } },
    { ...good, latest: { ...good.latest, size: '18233' } },
    { ...good, latest: { ...good.latest, version: 'v1.2.0' } },
    { ...good, latest: { ...good.latest, engines: { agentterm: '^0.3.0' } } },
    { ...good, latest: { ...good.latest, permissions: 'all' } },
    { ...good, latest: { ...good.latest, contributes: { '__proto__x': 1 } } },
    { ...good, latest: { ...good.latest, code: 'yes' } },
    { ...good, latest: null },
    good,                                                                            // duplicate of the first good entry
    { ...good, id: ID.toUpperCase(), repository: 'https://github.com/' + ID.toUpperCase(), latest: { ...good.latest, url: release(ID.toUpperCase(), '1.2.0') } },
    null, 'text', 7, [],
  ];
  const parsed = parseIndex(Buffer.from(indexOf({ ...good, unknownField: '<script>', latest: { ...good.latest, extra: 1 } }, ...variants)));
  assert.equal(parsed.plugins.length, 1);
  assert.equal(parsed.skipped, variants.length);
  assert.equal(parsed.generated, '2027-01-02T00:00:00Z');
  assert.deepEqual(parsed.plugins[0], { id: ID, name: good.name, description: good.description, author: 'octo', tier: 'listed',
    repository: 'https://github.com/' + ID, latest: { version: '1.2.0', url: release(ID, '1.2.0'), sha256: good.latest.sha256, size: buffer.length,
      engines: { agentterm: '>=0.3.0' }, permissions: [], contributes: { languageServers: 1 }, code: false } });
});

test('index: damaged documents are errors, never crashes', () => {
  for (const text of ['', '{', 'null', '[]', '"x"', '{"schema":1}', '{"schema":1,"plugins":{}}', '{"schema":1,"plugins":"x"}'])
    assert.throws(() => parseIndex(Buffer.from(text)), reason('index'), text);
  assert.throws(() => parseIndex(Buffer.from([0x7b, 0xff, 0xfe, 0x7d])), reason('index'));
  assert.throws(() => parseIndex(Buffer.from('{"schema":2,"plugins":[]}')), reason('index-schema'));
  assert.throws(() => parseIndex(Buffer.from(JSON.stringify({ schema: 1, plugins: Array(LIMITS.plugins + 1).fill(null) }))), reason('index'));
  // Deep nesting must not overflow the stack of the caller.
  assert.throws(() => parseIndex(Buffer.from('['.repeat(200000))), reason('index'));
  assert.deepEqual(parseIndex(Buffer.from('{"schema":1,"generated":"yesterday","plugins":[]}')), { plugins: [], generated: '', skipped: 0 });
});

test('index(): fetched once, refreshed on request, bounded and not redirected', async () => {
  const buffer = bundle(manifest());
  const { installer, calls, routes } = setup({ [REGISTRY]: ok(indexOf(entry(ID, '1.2.0', buffer), entry('octo/newer', '1.0.0', buffer, { latest: { engines: { agentterm: '>=9.0.0' } } }))) });
  const first = await installer.index();
  assert.deepEqual(first.plugins.map(plugin => [plugin.id, plugin.compatible]), [[ID, true], ['octo/newer', false]]);
  assert.equal(await installer.index(), first);
  assert.equal(calls.length, 1);
  const second = await installer.index({ refresh: true });
  assert.equal(calls.length, 2);
  routes[REGISTRY] = ok('{"schema":1,"plugins":[' + ' '.repeat(LIMITS.index) + ']}');
  await assert.rejects(installer.index({ refresh: true }), reason('size'));
  routes[REGISTRY] = redirect('https://plugins.example.invalid/elsewhere.json');
  await assert.rejects(installer.index({ refresh: true }), reason('redirects'));
  routes[REGISTRY] = ok('<html>captive portal</html>');
  await assert.rejects(installer.index({ refresh: true }), reason('index'));
  routes[REGISTRY] = () => new Response('busy', { status: 503 });
  await assert.rejects(installer.index({ refresh: true }), reason('status'));
  routes[REGISTRY] = () => { throw TypeError('fetch failed'); };
  await assert.rejects(installer.index({ refresh: true }), reason('network'));
  // A failed refresh keeps the last good copy.
  assert.equal(await installer.index(), second);
  for (const registryUrl of ['http://plugins.example.invalid/index.json', 'not a url', 'https://user:pw@plugins.example.invalid/index.json', 'file:///tmp/index.json'])
    await assert.rejects(setup({}, { installer: { registryUrl } }).installer.index(), reason('protocol'), registryUrl);
});

test('prepare by id: downloads, verifies and stages without installing', async () => {
  const { installer, root, temp, calls, saved } = listed();
  const summary = await installer.prepare({ id: ID.toUpperCase() });
  assert.match(summary.ticket, /^[0-9a-f]{32}$/);
  assert.equal(summary.id, ID);
  assert.equal(summary.tier, 'listed');
  assert.equal(summary.source, release(ID, '1.2.0'));
  assert.equal(summary.manifest.version, '1.2.0');
  assert.deepEqual(summary.permissions, ['sessions:read']);
  assert.deepEqual(summary.commands, ['aider', 'kotlin-language-server --stdio "two words"', 'kls --stdio "two words"']);
  assert.equal(summary.code, false);
  assert.equal(summary.update, undefined);
  assert.ok(summary.expires > Date.now());
  assert.deepEqual(Object.keys(summary.contributes).sort(), ['agents', 'languageServers']);
  assert.ok(empty(root), 'nothing is installed before the user confirms');
  assert.deepEqual(fs.readdirSync(temp), ['ticket-' + summary.ticket]);
  assert.equal(saved.length, 0);
  assert.deepEqual(calls.map(call => call.url), [REGISTRY, release(ID, '1.2.0'), cdn('one')]);
  // Every request: redirects by hand, no credentials, no cookies.
  for (const { init } of calls) {
    assert.equal(init.redirect, 'manual');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.method, 'GET');
    assert.deepEqual(Object.keys(init.headers), ['accept']);
    assert.ok(init.signal instanceof AbortSignal);
  }

  const done = await installer.commit(summary.ticket);
  const directory = path.join(root, 'octo__agentterm-kotlin', '1.2.0');
  assert.deepEqual(done, { id: ID, version: '1.2.0', directory, tier: 'listed', source: release(ID, '1.2.0'), sha256: summary.sha256,
    permissions: ['sessions:read'], previous: null, replaced: false, stale: [] });
  assert.deepEqual(fs.readdirSync(directory).sort(), ['README.md', 'agentterm-plugin.json']);
  assert.ok(empty(temp));
  assert.equal(saved.length, 1);
  const { record, context } = saved[0];
  assert.deepEqual({ ...record, installed: 0 }, { id: ID, version: '1.2.0', enabled: 1, tier: 'listed', source: release(ID, '1.2.0'), sha256: summary.sha256, granted: ['sessions:read'], installed: 0 });
  assert.ok(Math.abs(record.installed - Date.now()) < 60_000);
  assert.equal(context.directory, directory);
  assert.equal(context.manifest.id, ID);
  // A ticket works once.
  await assert.rejects(installer.commit(summary.ticket), reason('ticket'));
});

test('prepare: request shape, unknown ids and incompatible versions', async () => {
  const { installer, calls } = listed(manifest(), { entry: { latest: { engines: { agentterm: '>=0.4.0' } } } });
  for (const request of [undefined, null, {}, { id: 1 }, { id: ID, repository: ID }]) await assert.rejects(installer.prepare(request), TypeError);
  await assert.rejects(installer.prepare({ id: 'octo/missing' }), reason('unknown'));
  await assert.rejects(installer.prepare({ id: '../../etc' }), reason('repository'));
  // Known from the index alone, so the package is not even requested.
  await assert.rejects(installer.prepare({ id: ID }), reason('engines'));
  assert.deepEqual(calls.map(call => call.url), [REGISTRY]);
});

test('redirects: every hop is checked', async () => {
  const buffer = bundle(manifest());
  const attempt = async (routes, expected) => {
    const context = listed(manifest(), { buffer, routes });
    await assert.rejects(context.installer.prepare({ id: ID }), reason(expected));
    assert.ok(empty(context.temp) && empty(context.root));
    return context;
  };
  let context = await attempt({ [release(ID, '1.2.0')]: redirect('https://evil.example/agentterm-plugin.tgz'), 'https://evil.example/agentterm-plugin.tgz': ok(buffer) }, 'host');
  assert.ok(!context.calls.some(call => call.url.includes('evil.example')), 'the untrusted host is never contacted');
  await attempt({ [release(ID, '1.2.0')]: redirect('https://github.com.evil.example/x') }, 'host');
  await attempt({ [release(ID, '1.2.0')]: redirect('https://objects.githubusercontent.com.evil.example/x') }, 'host');
  await attempt({ [release(ID, '1.2.0')]: redirect('https://api.github.com/x') }, 'host');
  await attempt({ [release(ID, '1.2.0')]: redirect('https://objects.githubusercontent.com:8443/x') }, 'host');
  await attempt({ [release(ID, '1.2.0')]: redirect('https://token@objects.githubusercontent.com/x') }, 'host');
  context = await attempt({ [release(ID, '1.2.0')]: redirect('http://objects.githubusercontent.com/x'), 'http://objects.githubusercontent.com/x': ok(buffer) }, 'protocol');
  assert.equal(context.calls.length, 2);
  await attempt({ [release(ID, '1.2.0')]: redirect('file:///etc/passwd') }, 'protocol');
  await attempt({ [release(ID, '1.2.0')]: redirect('http://[bad') }, 'redirects');
  await attempt({ [release(ID, '1.2.0')]: () => new Response(null, { status: 302 }) }, 'redirects');
  // A trusted host that redirects onward to an untrusted one.
  await attempt({ [cdn('one')]: redirect('https://evil.example/second-hop') }, 'host');

  const hops = n => Object.fromEntries(Array.from({ length: n }, (_, i) =>
    [i ? cdn('hop' + i) : release(ID, '1.2.0'), i === n - 1 ? redirect(cdn('one')) : redirect(cdn('hop' + (i + 1)), [301, 302, 303, 307, 308][i % 5])]));
  context = await attempt(hops(6), 'redirects');
  assert.equal(context.calls.length, 1 + 6);
  // Five redirects are allowed, and a relative Location resolves against its hop.
  context = listed(manifest(), { buffer, routes: { ...hops(4), [cdn('hop3')]: redirect('/relative/asset'), 'https://release-assets.githubusercontent.com/relative/asset': redirect(cdn('one')) } });
  assert.equal((await context.installer.prepare({ id: ID })).id, ID);
  assert.equal(context.calls.length, 1 + 6);
  for (const status of [204, 206, 304, 401, 403, 404, 500]) await attempt({ [cdn('one')]: () => new Response(null, { status }) }, 'status');
});

test('the checksum must match', async () => {
  const good = bundle(manifest());
  const other = bundle(manifest(), { 'extra.js': 'alert(1)' });
  const { installer, root, temp } = listed(manifest(), { buffer: good, routes: { [cdn('one')]: ok(other) } });
  await assert.rejects(installer.prepare({ id: ID }), error => reason('checksum')(error) && error.expected === sha256(good) && error.actual === sha256(other));
  assert.ok(empty(temp) && empty(root));
  // One flipped byte, same length.
  const flipped = Buffer.from(good);
  flipped[flipped.length - 1] ^= 1;
  await assert.rejects(listed(manifest(), { buffer: good, routes: { [cdn('one')]: ok(flipped) } }).installer.prepare({ id: ID }), reason('checksum'));
  await assert.rejects(listed(manifest(), { buffer: good, routes: { [cdn('one')]: ok('') } }).installer.prepare({ id: ID }), reason('checksum'));
});

test('the package must be the plugin, version and engine it claims', async () => {
  const attempt = async (object, expected, options) => {
    const context = listed(object, options);
    await assert.rejects(context.installer.prepare({ id: ID }), reason(expected));
    assert.ok(empty(context.temp) && empty(context.root), 'a rejected package leaves nothing behind');
  };
  await attempt(manifest('octo/other'), 'id');
  await attempt(manifest('evil/agentterm-kotlin'), 'id');
  await attempt(manifest('octo/..'), 'id');
  await attempt(manifest(ID, '1.2.1'), 'version');
  await attempt(manifest(ID, '1.2.0-beta'), 'version');
  await attempt(manifest(ID, '1.2.0', { engines: { agentterm: '>=0.3.1' } }), 'engines');
  await attempt(manifest(ID, '1.2.0', { engines: { agentterm: '*' } }), 'engines');
  await attempt(manifest(ID, '1.2.0', { engines: undefined }), 'engines');
  await attempt(manifest(ID, '1.2.0', { invalid: true }), 'manifest');
  await attempt(manifest(ID, '1.2.0', { main: 'missing.js' }), 'manifest');
  await attempt(manifest(ID, '1.2.0', { panels: [{ id: 'p', title: 'P', entry: 'panel.html' }] }), 'manifest');
  await attempt(manifest(), 'manifest', { buffer: pack({ 'README.md': 'no manifest' }) });
  await attempt(manifest(), 'manifest', { buffer: pack({ 'nested/agentterm-plugin.json': JSON.stringify(manifest()) }) });
  await attempt(manifest(), 'manifest', { buffer: pack({ 'agentterm-plugin.json': '{not json' }) });
  await attempt(manifest(), 'manifest', { buffer: pack({ 'agentterm-plugin.json': JSON.stringify({ ...manifest(), pad: 'x'.repeat(LIMITS.manifest) }) }) });
  await attempt(manifest(), 'manifest', { installer: { validate: () => { throw Error('validator bug'); } } });
  await attempt(manifest(), 'manifest', { installer: { validate: () => ({}) } });
  // The identifier differs only by case: same repository.
  const upper = listed(manifest(ID.toUpperCase()), { files: { 'main.js': '1', 'panel.html': '2' } });
  assert.equal((await upper.installer.prepare({ id: ID })).id, ID.toUpperCase());
  const code = listed(manifest(ID, '1.2.0', { main: 'main.js', panels: [{ id: 'p', title: 'P', entry: 'ui/panel.html' }] }), { files: { 'main.js': '1', 'ui/panel.html': '2' } });
  assert.equal((await code.installer.prepare({ id: ID })).code, true);
});

test('unsafe archives are rejected and cleaned up', async () => {
  const attempt = async (buffer, expected) => {
    const context = listed(manifest(), { buffer });
    await assert.rejects(context.installer.prepare({ id: ID }), reason(expected, ArchiveError));
    assert.ok(empty(context.temp) && empty(context.root));
  };
  const file = { name: 'agentterm-plugin.json', data: JSON.stringify(manifest()) };
  await attempt(gzip(tar([file, { name: 'link', type: '2', linkname: '/etc/passwd' }])), 'symlink');
  await attempt(gzip(tar([file, { name: '../../escape.txt', data: 'x' }])), 'traversal');
  await attempt(gzip(tar([file, { name: 'bomb', data: Buffer.alloc(17 * 1024 * 1024) }])), 'file-size');
  await attempt(Buffer.from('plain text, not gzip at all.'), 'gzip');
});

test('oversized downloads stop early', async () => {
  const buffer = bundle(manifest());
  const limits = { archive: 4096 };
  let pulled = 0, cancelled = false;
  // No Content-Length and no end: only counting the bytes can stop this.
  const endless = () => new Response(new ReadableStream({
    pull(controller) { pulled += 1; controller.enqueue(new Uint8Array(1024)); },
    cancel() { cancelled = true; },
  }));
  let context = listed(manifest(), { buffer, installer: { limits }, routes: { [cdn('one')]: endless } });
  await assert.rejects(context.installer.prepare({ id: ID }), reason('size'));
  assert.ok(pulled <= 8, 'stopped after ' + pulled + ' chunks');
  assert.equal(cancelled, true);
  assert.ok(empty(context.temp));
  // An honest Content-Length is refused before the body is read.
  let dropped = false;
  const declared = () => new Response(new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(10)); }, cancel() { dropped = true; } }), { headers: { 'content-length': '5000' } });
  context = listed(manifest(), { buffer, installer: { limits }, routes: { [cdn('one')]: declared } });
  await assert.rejects(context.installer.prepare({ id: ID }), reason('size'));
  assert.equal(dropped, true);
  // A Content-Length that understates the body does not help.
  const lying = () => new Response(new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(3000)); } }), { headers: { 'content-length': '10' } });
  await assert.rejects(listed(manifest(), { buffer, installer: { limits }, routes: { [cdn('one')]: lying } }).installer.prepare({ id: ID }), reason('size'));
  // The checksum file of a repository install has its own small limit.
  const repo = setup({ [latest(ID)]: redirect(release(ID, '1.2.0', 'agentterm-plugin.tgz.sha256')), [release(ID, '1.2.0', 'agentterm-plugin.tgz.sha256')]: ok('a'.repeat(5000)) });
  await assert.rejects(repo.installer.prepare({ repository: ID }), reason('size'));
});

test('timeouts: no answer, and an answer that stalls', async () => {
  const buffer = bundle(manifest());
  let signal;
  const silent = (url, init) => { signal = init.signal; return new Promise(() => {}); };
  let context = listed(manifest(), { buffer, installer: { timeout: 40 }, routes: { [cdn('one')]: silent } });
  let began = Date.now();
  await assert.rejects(context.installer.prepare({ id: ID }), reason('timeout'));
  assert.ok(Date.now() - began < 2000);
  assert.equal(signal.aborted, true, 'the request is aborted, not abandoned');
  let cancelled = false;
  const stalls = () => new Response(new ReadableStream({ start(controller) { controller.enqueue(buffer.subarray(0, 10)); }, cancel() { cancelled = true; } }));
  context = listed(manifest(), { buffer, installer: { timeout: 40 }, routes: { [cdn('one')]: stalls } });
  await assert.rejects(context.installer.prepare({ id: ID }), reason('timeout'));
  assert.equal(cancelled, true);
  assert.ok(empty(context.temp));
  // Data that keeps trickling still has to finish before the overall deadline.
  let timer;
  const trickle = () => new Response(new ReadableStream({ start(controller) { timer = setInterval(() => controller.enqueue(new Uint8Array(1)), 10); }, cancel() { clearInterval(timer); } }));
  context = listed(manifest(), { buffer, installer: { timeout: 1000, deadline: 120 }, routes: { [cdn('one')]: trickle } });
  began = Date.now();
  await assert.rejects(context.installer.prepare({ id: ID }), reason('timeout'));
  assert.ok(Date.now() - began < 900);
  clearInterval(timer);
  await assert.rejects(setup({ [REGISTRY]: silent }, { installer: { timeout: 40 } }).installer.index(), reason('timeout'));
  await assert.rejects(listed(manifest(), { buffer, routes: { [cdn('one')]: () => new Response(new ReadableStream({ start(controller) { controller.error(Error('reset')); } })) } }).installer.prepare({ id: ID }), reason('network'));
});

// A repository install: /releases/latest/download/ redirects to the tagged release.
function unlisted(object, version, options = {}) {
  const id = options.id || ID;
  const buffer = options.buffer || bundle(object);
  const sum = release(id, version, 'agentterm-plugin.tgz.sha256');
  return { buffer, ...setup({
    [latest(id)]: redirect(sum),
    [sum]: redirect(cdn('sum')),
    [cdn('sum')]: ok(options.checksum ?? sha256(buffer) + '  agentterm-plugin.tgz\n'),
    [release(id, version)]: redirect(cdn('pkg')),
    [cdn('pkg')]: ok(buffer),
    ...options.routes,
  }, options) };
}

test('prepare by repository: latest release, marked unlisted, no API and no index', async () => {
  const { installer, calls, root } = unlisted(manifest(), '1.2.0');
  const summary = await installer.prepare({ repository: 'https://github.com/' + ID + '.git' });
  assert.equal(summary.tier, 'unlisted');
  assert.equal(summary.source, release(ID, '1.2.0'));
  assert.deepEqual(calls.map(call => call.url), [latest(ID), release(ID, '1.2.0', 'agentterm-plugin.tgz.sha256'), cdn('sum'), release(ID, '1.2.0'), cdn('pkg')]);
  assert.ok(!calls.some(call => call.url.includes('api.github.com')));
  const done = await installer.commit(summary.ticket);
  assert.equal(done.tier, 'unlisted');
  assert.ok(fs.existsSync(path.join(root, 'octo__agentterm-kotlin', '1.2.0', 'agentterm-plugin.json')));
  for (const checksum of [sha256(bundle(manifest())), sha256(bundle(manifest())) + '\n', sha256(bundle(manifest())) + ' *agentterm-plugin.tgz\r\n'])
    assert.equal((await unlisted(manifest(), '1.2.0', { checksum }).installer.prepare({ repository: ID })).id, ID);
});

test('prepare by repository: the tag, the checksum and the identity are all checked', async () => {
  const attempt = async (expected, object, version, options) => {
    const context = unlisted(object, version, options);
    await assert.rejects(context.installer.prepare({ repository: ID }), reason(expected));
    assert.ok(empty(context.temp) && empty(context.root));
    return context;
  };
  const sum = release(ID, '1.2.0', 'agentterm-plugin.tgz.sha256');
  // The release is tagged v1.3.0 but the package inside says 1.2.0.
  await attempt('version', manifest(ID, '1.2.0'), '1.3.0');
  await attempt('id', manifest('octo/other'), '1.2.0');
  await attempt('engines', manifest(ID, '1.2.0', { engines: { agentterm: '>=1.0.0' } }), '1.2.0');
  await attempt('checksum', manifest(), '1.2.0', { checksum: 'f'.repeat(64) });
  for (const checksum of ['', 'not a checksum', 'F'.repeat(64), 'f'.repeat(63), 'f'.repeat(64) + '\n' + 'e'.repeat(64), '<html>' + 'f'.repeat(64)])
    await attempt('checksum-file', manifest(), '1.2.0', { checksum });
  // No redirect names a tag, so the version cannot be confirmed: refuse.
  let context = await attempt('tag', manifest(), '1.2.0', { routes: { [latest(ID)]: ok(sha256(bundle(manifest()))) } });
  assert.equal(context.calls.length, 1, 'the package is not downloaded');
  await attempt('tag', manifest(), '1.2.0', { routes: { [latest(ID)]: redirect(cdn('sum')) } });
  for (const tag of ['1.2.0', 'release-1', 'v1.2', 'latest', 'v1.2.0%2F..']) {
    const odd = 'https://github.com/' + ID + '/releases/download/' + tag + '/agentterm-plugin.tgz.sha256';
    await attempt('tag', manifest(), '1.2.0', { routes: { [latest(ID)]: redirect(odd), [odd]: redirect(cdn('sum')) } });
  }
  // Two hops naming different tags.
  const second = release(ID, '1.3.0', 'agentterm-plugin.tgz.sha256');
  await attempt('tag', manifest(), '1.2.0', { routes: { [sum]: redirect(second), [second]: redirect(cdn('sum')) } });
  // The repository was renamed: the redirect answers under another name.
  const moved = release('new-owner/renamed', '1.2.0', 'agentterm-plugin.tgz.sha256');
  await attempt('moved', manifest('new-owner/renamed'), '1.2.0', { routes: { [latest(ID)]: redirect(moved), [moved]: redirect(cdn('sum')) } });
  await attempt('host', manifest(), '1.2.0', { routes: { [latest(ID)]: redirect('https://evil.example/sum') } });
  context = await attempt('status', manifest(), '1.2.0', { routes: { [latest(ID)]: () => new Response('Not Found', { status: 404 }) } });
  await assert.rejects(context.installer.prepare({ repository: ID }), /没有可安装的 Release/);
  await attempt('status', manifest(), '1.2.0', { routes: { [cdn('pkg')]: () => new Response('gone', { status: 404 }) } });
  await assert.rejects(context.installer.prepare({ repository: 'http://github.com/' + ID }), reason('protocol'));
  await assert.rejects(context.installer.prepare({ repository: 'https://example.com/' + ID }), reason('repository'));
});

test('update: the old version is removed after the new one is in place', async () => {
  const records = [{ id: ID, version: '1.1.0', enabled: 0, tier: 'listed', granted: ['sessions:read'] }];
  const object = manifest(ID, '1.2.0', { permissions: ['sessions:read', 'terminal:write'] });
  const { installer, root, saved } = listed(object, { records });
  const folder = path.join(root, 'octo__agentterm-kotlin');
  fs.mkdirSync(path.join(folder, '1.1.0'), { recursive: true });
  fs.writeFileSync(path.join(folder, '1.1.0', 'old.txt'), 'old');
  fs.mkdirSync(path.join(folder, '.incoming-dead'));
  const summary = await installer.prepare({ id: ID });
  assert.deepEqual(summary.update, { from: '1.1.0', to: '1.2.0', added: ['terminal:write'] });
  assert.deepEqual(fs.readdirSync(folder).sort(), ['.incoming-dead', '1.1.0'], 'untouched until confirmed');
  const done = await installer.commit(summary.ticket);
  assert.equal(done.previous, '1.1.0');
  assert.equal(done.replaced, false);
  assert.deepEqual(fs.readdirSync(folder), ['1.2.0']);
  // A disabled plugin stays disabled across an update.
  assert.equal(saved[0].record.enabled, 0);
  assert.deepEqual(saved[0].record.granted, ['sessions:read', 'terminal:write']);
});

test('update: the stored identifier keeps its spelling', async () => {
  const records = [{ id: 'Octo/AgentTerm-Kotlin', version: '1.1.0', enabled: 1 }];
  const { installer, saved } = listed(manifest(), { records });
  const summary = await installer.prepare({ id: ID });
  assert.equal(summary.id, 'Octo/AgentTerm-Kotlin');
  await installer.commit(summary.ticket);
  assert.equal(saved[0].record.id, 'Octo/AgentTerm-Kotlin');
  assert.equal(records.length, 1);
});

test('reinstalling the same version replaces it in one step', async () => {
  const { installer, root } = listed(manifest(), { files: { 'new.txt': 'new' } });
  const final = path.join(root, 'octo__agentterm-kotlin', '1.2.0');
  fs.mkdirSync(final, { recursive: true });
  fs.writeFileSync(path.join(final, 'tampered.txt'), 'old');
  const done = await installer.commit((await installer.prepare({ id: ID })).ticket);
  assert.equal(done.replaced, true);
  assert.deepEqual(fs.readdirSync(final).sort(), ['README.md', 'agentterm-plugin.json', 'new.txt']);
  assert.deepEqual(fs.readdirSync(path.dirname(final)), ['1.2.0']);
});

test('a failed database write undoes the install', async () => {
  const fresh = listed(manifest(), { saveFails: true });
  await assert.rejects(fresh.installer.commit((await fresh.installer.prepare({ id: ID })).ticket), reason('store'));
  assert.ok(empty(path.join(fresh.root, 'octo__agentterm-kotlin')) && empty(fresh.temp));
  // With an existing copy of the same version, that copy comes back.
  const again = listed(manifest(), { saveFails: true });
  const final = path.join(again.root, 'octo__agentterm-kotlin', '1.2.0');
  fs.mkdirSync(final, { recursive: true });
  fs.writeFileSync(path.join(final, 'original.txt'), 'original');
  fs.mkdirSync(path.join(again.root, 'octo__agentterm-kotlin', '1.1.0'));
  await assert.rejects(again.installer.commit((await again.installer.prepare({ id: ID })).ticket), reason('store'));
  assert.deepEqual(fs.readdirSync(final), ['original.txt']);
  assert.deepEqual(fs.readdirSync(path.dirname(final)).sort(), ['1.1.0', '1.2.0'], 'the old version is kept when the install fails');
});

test('tickets: cancel, expiry, replacement and disposal clean the scratch directory', async () => {
  let clock = 1_000_000;
  const { installer, root, temp } = listed(manifest(), { installer: { now: () => clock, ticketLife: 60_000 } });
  const first = await installer.prepare({ id: ID });
  assert.equal(first.expires, clock + 60_000);
  assert.deepEqual(await installer.cancel(first.ticket), { cancelled: true });
  assert.ok(empty(temp));
  assert.deepEqual(await installer.cancel(first.ticket), { cancelled: false });
  await assert.rejects(installer.commit(first.ticket), reason('ticket'));
  for (const bogus of ['', 'nope', '../../etc', undefined, null, {}, 42]) {
    await assert.rejects(installer.commit(bogus), reason('ticket'));
    assert.deepEqual(await installer.cancel(bogus), { cancelled: false });
  }
  const second = await installer.prepare({ id: ID });
  clock += 60_000;
  await assert.rejects(installer.commit(second.ticket), reason('ticket'));
  assert.ok(empty(temp) && empty(root));
  // Preparing the same plugin again supersedes the earlier ticket.
  const third = await installer.prepare({ id: ID });
  const fourth = await installer.prepare({ id: ID });
  assert.deepEqual(fs.readdirSync(temp), ['ticket-' + fourth.ticket]);
  await assert.rejects(installer.commit(third.ticket), reason('ticket'));
  installer.dispose();
  assert.ok(empty(temp));
  await assert.rejects(installer.commit(fourth.ticket), reason('ticket'));
  // Leftovers of a crashed run are removed on request; unrelated files are not.
  fs.mkdirSync(path.join(temp, 'ticket-stale'));
  fs.writeFileSync(path.join(temp, 'unrelated.txt'), 'x');
  const live = await installer.prepare({ id: ID });
  installer.sweep();
  assert.deepEqual(fs.readdirSync(temp).sort(), ['ticket-' + live.ticket, 'unrelated.txt']);
  installer.dispose();
});

test('a ticket expires on its own timer', async () => {
  const { installer, temp } = listed(manifest(), { installer: { ticketLife: 40 } });
  const summary = await installer.prepare({ id: ID });
  assert.equal(fs.readdirSync(temp).length, 1);
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.ok(empty(temp));
  await assert.rejects(installer.commit(summary.ticket), reason('ticket'));
});

test('an injected directory name cannot leave the plugin directory', async () => {
  for (const key of [() => '../outside', () => 'a/b', () => '..', () => '', () => null]) {
    const { installer, root, temp } = listed(manifest(), { installer: { key } });
    await assert.rejects(installer.commit((await installer.prepare({ id: ID })).ticket), /Unsafe plugin directory name/);
    assert.ok(empty(root) && empty(temp));
    assert.equal(fs.existsSync(path.join(path.dirname(root), 'outside')), false);
  }
});

test('updates(): newer compatible releases from the index and from unlisted repositories', async () => {
  const buffer = bundle(manifest());
  const records = [
    { id: ID, version: '1.1.0' }, { id: 'OCTO/Current', version: '2.0.0' }, { id: 'octo/too-new', version: '1.0.0' },
    { id: 'solo/unlisted', version: '0.9.0', tier: 'unlisted' }, { id: 'solo/gone', version: '0.1.0', tier: 'unlisted' },
    { id: 'solo/same', version: '1.0.0', tier: 'unlisted' }, { id: 'octo/pre', version: '1.0.0-beta.1' },
    { id: '../broken', version: '1.0.0' }, { id: 'octo/badversion', version: 'latest' }, null,
  ];
  const sum = (id, version) => release(id, version, 'agentterm-plugin.tgz.sha256');
  const { installer, calls } = setup({
    [REGISTRY]: ok(indexOf(entry(ID, '1.2.0', buffer), entry('octo/current', '2.0.0', buffer), entry('octo/pre', '1.0.0', buffer),
      entry('octo/too-new', '3.0.0', buffer, { latest: { engines: { agentterm: '>=9.0.0' } } }))),
    [latest('solo/unlisted')]: redirect(sum('solo/unlisted', '1.0.0')), [sum('solo/unlisted', '1.0.0')]: ok('a'.repeat(64)),
    [latest('solo/same')]: redirect(sum('solo/same', '1.0.0')), [sum('solo/same', '1.0.0')]: ok('a'.repeat(64)),
  }, { records });
  assert.deepEqual(await installer.updates(), [{ id: ID, from: '1.1.0', to: '1.2.0' }, { id: 'solo/unlisted', from: '0.9.0', to: '1.0.0' }, { id: 'octo/pre', from: '1.0.0-beta.1', to: '1.0.0' }]);
  assert.ok(!calls.some(call => call.url.includes('broken') || call.url.includes('badversion')));
  // Checking for updates always asks for a fresh index.
  await installer.updates();
  assert.equal(calls.filter(call => call.url === REGISTRY).length, 2);
  assert.deepEqual(await setup({}).installer.updates(), []);
  await assert.rejects(setup({ [REGISTRY]: ok('broken') }, { records: [{ id: ID, version: '1.0.0' }] }).installer.updates(), reason('index'));
});

test('nothing touches the network while plugins are offline', async () => {
  let online = false;
  const { installer, calls } = listed(manifest(), { installer: { online: () => online }, records: [{ id: ID, version: '1.0.0' }] });
  await assert.rejects(installer.index(), reason('offline'));
  await assert.rejects(installer.prepare({ id: ID }), reason('offline'));
  await assert.rejects(installer.prepare({ repository: ID }), reason('offline'));
  await assert.rejects(installer.updates(), reason('offline'));
  assert.equal(calls.length, 0);
  online = true;
  const index = await installer.index();
  online = false;
  assert.equal(await installer.index(), index, 'a cached index is still readable');
  await assert.rejects(installer.index({ refresh: true }), reason('offline'));
  assert.equal(calls.length, 1);
});

test('constructor arguments are checked', () => {
  const base = { root: area, temp: area, registryUrl: REGISTRY, appVersion: '0.3.0', fetch: () => {}, validate, store: { installed: () => [], save: () => {} } };
  new Installer(base);
  for (const change of [{ root: 'relative' }, { temp: undefined }, { registryUrl: null }, { appVersion: 'v1' }, { fetch: null }, { validate: undefined }, { store: {} }, { store: null }, { key: 'x' }])
    assert.throws(() => new Installer({ ...base, ...change }), TypeError, JSON.stringify(change));
  assert.throws(() => new Installer(), TypeError);
});

test('with the real fetch: manual redirects, streaming limits and timeouts over HTTP', async t => {
  // A local server plays every host. The shim only rewrites where the connection
  // goes; the installer still sees and checks the public https addresses.
  const buffer = bundle(manifest());
  const seen = [];
  let stall = null;
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://local');
    const host = url.searchParams.get('__host'), route = host + url.pathname;
    seen.push({ route, headers: request.headers });
    if (route === 'github.com/' + ID + '/releases/download/v1.2.0/agentterm-plugin.tgz') { response.writeHead(302, { location: cdn('real'), 'set-cookie': 'session=1' }); response.end(); }
    else if (route === 'release-assets.githubusercontent.com/github-production-release-asset/real') { response.writeHead(200, { 'content-type': 'application/octet-stream' }); response.end(buffer); }
    else if (route === 'github.com/octo/evil/releases/download/v1.0.0/agentterm-plugin.tgz') { response.writeHead(302, { location: 'https://evil.example/payload' }); response.end(); }
    else if (route === 'github.com/octo/slow/releases/download/v1.0.0/agentterm-plugin.tgz') { response.writeHead(200); response.write('partial'); stall = response; }
    else if (route === 'github.com/octo/huge/releases/download/v1.0.0/agentterm-plugin.tgz') {
      response.writeHead(200);
      const chunk = Buffer.alloc(64 * 1024);
      const more = () => { while (!response.destroyed && response.write(chunk)); };
      response.on('drain', more);
      more();
    }
    else if (route === 'plugins.example.invalid/index.json') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(indexOf(entry(ID, '1.2.0', buffer), entry('octo/evil', '1.0.0', buffer), entry('octo/slow', '1.0.0', buffer), entry('octo/huge', '1.0.0', buffer)));
    }
    else { response.writeHead(404); response.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { if (stall) stall.destroy(); server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const { port } = server.address();
  const requested = [];
  const shim = (address, init) => {
    requested.push(address);
    const url = new URL(address);
    assert.equal(url.protocol, 'https:');
    return fetch('http://127.0.0.1:' + port + url.pathname + '?__host=' + url.hostname, init);
  };
  const { installer, root, temp } = setup({}, { installer: { fetch: shim, timeout: 300, limits: { archive: 256 * 1024 } } });
  const summary = await installer.prepare({ id: ID });
  await installer.commit(summary.ticket);
  assert.ok(fs.existsSync(path.join(root, 'octo__agentterm-kotlin', '1.2.0', 'README.md')));
  // The cookie set by the first hop is not sent to the second, nor any credential.
  for (const { headers } of seen) { assert.equal(headers.cookie, undefined); assert.equal(headers.authorization, undefined); }
  await assert.rejects(installer.prepare({ id: 'octo/evil' }), reason('host'));
  assert.ok(!requested.some(address => address.includes('evil.example')));
  await assert.rejects(installer.prepare({ id: 'octo/huge' }), reason('size'));
  await assert.rejects(installer.prepare({ id: 'octo/slow' }), reason('timeout'));
  assert.ok(empty(temp));
});
