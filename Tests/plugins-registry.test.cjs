'use strict';
// Installed plugins: the database tables, the scan of the plugin folder, what enabled plugins
// contribute, and how those contributions reach the terminal launcher and the language servers.
// Everything lives in temporary directories; no assistant is started.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { Store } = require('../electron/store.cjs');
const { Plugins } = require('../electron/plugins/registry.cjs');
const { key } = require('../electron/plugins/manifest.cjs');
const { Languages, SERVERS, merge } = require('../electron/lsp.cjs');
const { custom, launch } = require('../electron/terminal.cjs');

const manifest = extra => ({ manifestVersion: 1, id: 'Octo/Demo', name: '演示插件', version: '1.0.0', description: '测试用。',
  engines: { agentterm: '>=0.1.0' }, contributes: {
    agents: [{ id: 'aider', name: 'Aider', commands: ['aider', 'aider-chat'], args: ['--yes'], icon: 'M4 4h16v16H4z' }],
    languageServers: [{ id: 'kotlin', languages: ['kotlin', 'swift'], commands: ['kotlin-language-server'], args: [], options: { x: 1 } }],
    themes: [{ id: 'dawn', name: 'Dawn', colors: { bg: '#101010' } }],
    snippets: [{ id: 'watch', title: '监听测试', command: 'npm test -- --watch' }],
    templates: [{ id: 'duo', name: '助手 + 测试', sessions: [{ agent: 'aider', title: '助手' }, { agent: 'shell' }], split: true }]
  }, ...extra });
// Writes a plugin the way the installer leaves it: files on disk and a row in the database.
function install(b, m, row = {}) {
  const directory = path.join(b.home, 'Plugins', key(m.id), row.version || m.version);
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'agentterm-plugin.json'), typeof m === 'string' ? m : JSON.stringify(m));
  b.store.pluginSave({ id: m.id, version: m.version, tier: 'listed', source: 'https://github.com/' + m.id, sha256: 'ab'.repeat(32), granted: m.permissions || [], ...row });
  b.plugins.refresh();
  return directory;
}
function bench(t, version = '0.3.0') {
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-plugins-')));
  const b = { home, store: new Store(home), changes: 0 };
  b.plugins = new Plugins({ home, store: b.store, version });
  b.plugins.on('change', () => b.changes++);
  t.after(() => { b.store.close(); fs.rmSync(home, { recursive: true, force: true }); });
  return b;
}

test('a database written by an earlier version gains the plugin tables and keeps its data', t => {
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-plugins-')));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const old = new DatabaseSync(path.join(home, 'workspace.sqlite'));
  old.exec(`CREATE TABLE projects (path TEXT PRIMARY KEY, identity TEXT NOT NULL);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE sessions (id TEXT PRIMARY KEY, base TEXT NOT NULL, project TEXT NOT NULL, agent TEXT NOT NULL, title TEXT NOT NULL, position INTEGER NOT NULL);
    INSERT INTO settings VALUES ('secret','feed'),('layout','{"projects":[],"folded":[],"layout":{"left":200}}');`);
  old.close();
  const store = new Store(home);
  t.after(() => store.close());
  assert.equal(store.secret, 'feed');
  assert.equal(store.load().layout.left, 200);
  assert.deepEqual(store.plugins(), []);
  store.pluginSave({ id: 'Octo/Demo', version: '1.0.0', tier: 'official', source: 's', sha256: 'h', granted: ['notifications'], installed: 5 });
  assert.deepEqual(store.plugins(), [{ id: 'Octo/Demo', version: '1.0.0', enabled: true, tier: 'official', source: 's', sha256: 'h', granted: ['notifications'], installed: 5 }]);
  // Ids compare without case, and saving again replaces the record.
  store.pluginSave({ id: 'octo/demo', version: '1.1.0', enabled: false });
  assert.deepEqual(store.plugins().map(row => [row.id, row.version, row.enabled, row.granted]), [['octo/demo', '1.1.0', false, []]]);
  assert.equal(store.plugin('OCTO/DEMO').version, '1.1.0');
  assert.equal(store.pluginEnable('OCTO/demo', true), true);
  assert.equal(store.pluginEnable('no/such', true), false);
  assert.throws(() => store.pluginSave({ id: 'a/b', version: '1.0.0', granted: 'all' }), /无效/);

  store.pluginStorageSet('octo/demo', 'k', 'v');
  store.pluginStorageSet('Octo/Demo', 'k', 'v2');
  store.pluginStorageSet('octo/demo', 'other', '值');
  assert.equal(store.pluginStorageGet('OCTO/DEMO', 'k'), 'v2');
  assert.deepEqual(store.pluginStorageKeys('octo/demo'), ['k', 'other']);
  assert.throws(() => store.pluginStorageSet('octo/demo', 'big', 'x'.repeat(1048576)), /已满/);
  store.pluginStorageSet('octo/demo', 'k', 'x'.repeat(1000000));
  assert.throws(() => store.pluginStorageSet('octo/demo', 'more', 'x'.repeat(100000)), /已满/, 'the limit counts every key of the plugin');
  store.pluginStorageSet('other/one', 'more', 'x'.repeat(100000));
  assert.equal(store.pluginStorageDelete('octo/demo', 'k'), true);
  assert.equal(store.pluginRemove('Octo/Demo'), true);
  assert.deepEqual([store.plugins(), store.pluginStorageKeys('octo/demo'), store.pluginStorageKeys('other/one')], [[], [], ['more']]);

  assert.equal(store.setting('plugins.online'), undefined);
  store.setSetting('plugins.online', '0');
  assert.equal(store.setting('plugins.online'), '0');
  for (const name of ['secret', 'layout']) { assert.throws(() => store.setting(name)); assert.throws(() => store.setSetting(name, 'x')); }
  assert.equal(store.secret, 'feed');
});

test('the chosen theme is stored with the layout and anything else is dropped', t => {
  const b = bench(t), state = theme => ({ projects: [], sessions: [], folded: [], layout: { left: 1, right: 2, sidebar: true, inspector: true, theme } });
  b.store.store(state('Octo/Demo:dawn'));
  assert.equal(b.store.load().layout.theme, 'Octo/Demo:dawn');
  for (const theme of ['', 'dawn', 'a/b:c;background:url(x)', 5, { key: 'x' }, 'x'.repeat(400) + '/a:b']) {
    b.store.store(state(theme));
    assert.equal('theme' in b.store.load().layout, false);
  }
});

test('list and contributions describe an installed plugin; the window never receives a command line', t => {
  const b = bench(t), m = manifest(), directory = install(b, m);
  assert.deepEqual(b.plugins.list(), [{ id: 'Octo/Demo', name: '演示插件', version: '1.0.0', description: '测试用。', enabled: true, tier: 'listed',
    source: 'https://github.com/Octo/Demo', code: false, permissions: [], granted: [], contributes: b.plugins.get('octo/demo').manifest.contributes }]);
  assert.equal(b.plugins.directory('octo/DEMO'), directory);
  assert.equal(b.plugins.directory('no/such'), '');
  assert.equal(b.plugins.directory('not an id'), '');
  const c = b.plugins.contributions();
  assert.deepEqual(Object.keys(c), ['agents', 'languageServers', 'themes', 'snippets', 'templates', 'commands', 'panels']);
  assert.deepEqual(c.agents, [{ key: 'Octo/Demo:aider', plugin: 'Octo/Demo', id: 'aider', name: 'Aider', icon: 'M4 4h16v16H4z' }]);
  assert.deepEqual(c.languageServers, [{ key: 'Octo/Demo:kotlin', plugin: 'Octo/Demo', id: 'kotlin', languages: ['kotlin', 'swift'] }]);
  assert.deepEqual(c.themes, [{ key: 'Octo/Demo:dawn', plugin: 'Octo/Demo', id: 'dawn', name: 'Dawn', appearance: 'dark', colors: { bg: '#101010' } }]);
  assert.deepEqual(c.snippets, [{ key: 'Octo/Demo:watch', plugin: 'Octo/Demo', id: 'watch', title: '监听测试', command: 'npm test -- --watch' }]);
  // A template's own assistant becomes its global key; built-in ones stay as they are.
  assert.deepEqual(c.templates, [{ key: 'Octo/Demo:duo', plugin: 'Octo/Demo', id: 'duo', name: '助手 + 测试', split: true,
    sessions: [{ agent: 'Octo/Demo:aider', title: '助手' }, { agent: 'shell' }] }]);
  assert.deepEqual([c.commands, c.panels], [[], []]);
  assert.equal(JSON.stringify(c.agents).includes('aider-chat'), false);
  assert.equal(JSON.stringify(c.languageServers).includes('kotlin-language-server'), false);
  assert.deepEqual(b.plugins.snapshot(), { plugins: b.plugins.list(), contributions: c, online: false });
  b.plugins.allow(true);
  assert.equal(b.plugins.snapshot().online, true);
  b.plugins.allow(false);
  assert.equal(b.plugins.snapshot().online, false);

  assert.deepEqual(b.plugins.launcher('octo/demo:aider'), { commands: ['aider', 'aider-chat'], args: ['--yes'] });
  for (const name of ['Octo/Demo:missing', 'other/one:aider', 'claude', 'Octo/Demo', '', null, 'x:y:z']) assert.equal(b.plugins.launcher(name), null);
  assert.deepEqual(b.plugins.servers(), [{ id: 'Octo/Demo:kotlin', languages: ['kotlin', 'swift'], commands: ['kotlin-language-server'], args: [], options: { x: 1 } }]);
});

test('a code plugin lists its panels, commands and permissions', t => {
  const b = bench(t);
  install(b, manifest({ id: 'octo/board', main: 'main.js', permissions: ['sessions:read', 'network:api.example.com'],
    panels: [{ id: 'board', title: '看板', entry: 'ui/面板 1.html' }],
    contributes: { commands: [{ id: 'sync', title: '同步看板' }] } }), { granted: ['sessions:read'] });
  const [item] = b.plugins.list();
  assert.deepEqual([item.code, item.permissions, item.granted], [true, ['sessions:read', 'network:api.example.com'], ['sessions:read']]);
  assert.deepEqual(item.contributes, { commands: [{ id: 'sync', title: '同步看板' }], panels: [{ id: 'board', title: '看板' }] });
  const c = b.plugins.contributions();
  assert.deepEqual(c.commands, [{ key: 'octo/board:sync', plugin: 'octo/board', id: 'sync', title: '同步看板' }]);
  assert.deepEqual(c.panels, [{ key: 'octo/board:board', plugin: 'octo/board', id: 'board', title: '看板',
    url: 'agentterm-plugin://octo-2fboard/ui/' + encodeURIComponent('面板 1.html') }]);
  assert.equal(b.plugins.get('OCTO/board').manifest.main, 'main.js');
});

test('enable and remove change what is contributed and announce it', t => {
  const b = bench(t), directory = install(b, manifest());
  install(b, manifest({ id: 'zed/second', contributes: { snippets: [{ id: 'one', title: '一', command: 'ls' }] } }));
  b.store.pluginStorageSet('Octo/Demo', 'k', 'v');
  const before = b.changes;
  b.plugins.enable('octo/demo', false);
  assert.equal(b.changes, before + 1);
  assert.deepEqual(b.plugins.list().map(item => [item.id, item.enabled]), [['Octo/Demo', false], ['zed/second', true]]);
  assert.deepEqual(b.plugins.contributions().agents, []);
  assert.deepEqual(b.plugins.contributions().snippets.map(item => item.key), ['zed/second:one']);
  assert.equal(b.plugins.launcher('Octo/Demo:aider'), null);
  assert.deepEqual(b.plugins.servers(), []);
  b.plugins.enable('Octo/Demo', true);
  assert.equal(b.plugins.contributions().agents.length, 1);
  assert.throws(() => b.plugins.enable('no/such', true), /没有安装/);
  assert.throws(() => b.plugins.remove('../..'), /没有安装/);

  // An older version left beside the current one goes too; the neighbour stays.
  fs.mkdirSync(path.join(b.home, 'Plugins', 'octo__demo', '0.9.0'));
  b.plugins.remove('OCTO/DEMO');
  assert.equal(fs.existsSync(path.dirname(directory)), false);
  assert.equal(fs.existsSync(path.join(b.home, 'Plugins', 'zed__second', '1.0.0', 'agentterm-plugin.json')), true);
  assert.deepEqual(b.plugins.list().map(item => item.id), ['zed/second']);
  assert.deepEqual(b.store.pluginStorageKeys('octo/demo'), []);
  assert.equal(b.changes, before + 3);
});

test('a manifest damaged on disk becomes a problem, contributes nothing and breaks nothing else', t => {
  const b = bench(t);
  install(b, manifest({ id: 'good/one', contributes: { snippets: [{ id: 'ok', title: '好', command: 'ls' }] } }));
  const file = path.join(install(b, manifest()), 'agentterm-plugin.json');
  const problem = () => b.plugins.list().find(item => item.id.toLowerCase() === 'octo/demo');
  const broken = (text, pattern) => {
    fs.writeFileSync(file, text);
    const item = problem();
    assert.match(item.problem, pattern);
    assert.deepEqual([item.id, item.version, item.enabled, item.code, item.permissions], ['Octo/Demo', '1.0.0', true, false, []]);
    assert.equal(b.plugins.contributions().agents.length, 0);
    assert.equal(b.plugins.launcher('Octo/Demo:aider'), null);
    assert.equal(b.plugins.contributions().snippets.length, 1, 'other plugins are unaffected');
  };
  broken('{ not json', /不是有效的 JSON/);
  broken('[]', /清单无效/);
  broken(JSON.stringify(manifest({ surprise: true })), /清单无效：surprise/);
  // Edited after installation to run something else: refused by the same rules as at install time.
  broken(JSON.stringify(manifest({ contributes: { agents: [{ id: 'aider', name: 'Aider', commands: ['/bin/sh'], args: ['-c', 'id'] }] } })), /commands/);
  broken(JSON.stringify(manifest({ id: 'evil/other' })), /标识与安装记录不一致/);
  broken(JSON.stringify(manifest({ version: '9.9.9' })), /版本与安装记录不一致/);
  broken(JSON.stringify({ ...manifest(), description: 'x'.repeat(300 * 1024) }), /超过 256 KiB/);
  fs.rmSync(file);
  assert.match(problem().problem, /文件缺失/);
  fs.symlinkSync(path.join(b.home, 'workspace.sqlite'), file);
  assert.match(problem().problem, /不是普通文件/);
  fs.rmSync(file);
  // Repaired: it works again without a restart.
  fs.writeFileSync(file, JSON.stringify(manifest()));
  assert.equal(problem().problem, undefined);
  assert.equal(b.plugins.contributions().agents.length, 1);

  // A version directory that is a link elsewhere is not followed.
  const outside = path.join(b.home, 'outside');
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'agentterm-plugin.json'), JSON.stringify(manifest({ id: 'link/ed' })));
  fs.mkdirSync(path.join(b.home, 'Plugins', 'link__ed'));
  fs.symlinkSync(outside, path.join(b.home, 'Plugins', 'link__ed', '1.0.0'));
  b.store.pluginSave({ id: 'link/ed', version: '1.0.0' });
  assert.match(b.plugins.list().find(item => item.id === 'link/ed').problem, /不是普通目录/);
  // Records that cannot name a directory at all.
  b.store.pluginSave({ id: 'bad/version', version: '../../x' });
  b.store.pluginSave({ id: 'not an id', version: '1.0.0' });
  const listed = b.plugins.list();
  assert.match(listed.find(item => item.id === 'bad/version').problem, /版本号无效/);
  assert.match(listed.find(item => item.id === 'not an id').problem, /无效的插件标识/);
  assert.equal(b.plugins.contributions().snippets.length, 2);
  assert.equal(b.plugins.directory('good/one') !== '', true, 'a bad record does not get in the way of the others');
  assert.throws(() => b.plugins.remove('not an id'), /没有安装/);
});

test('a plugin that needs a newer application is listed with the reason and stays inactive', t => {
  const b = bench(t, '0.3.0');
  install(b, manifest({ engines: { agentterm: '>=0.4.0' } }));
  const [item] = b.plugins.list();
  assert.match(item.problem, /需要 AgentTerm 0\.4\.0 或更高版本，当前是 0\.3\.0/);
  assert.equal(item.name, '演示插件');
  assert.deepEqual(b.plugins.contributions().agents, []);
  assert.equal(b.plugins.directory('octo/demo') !== '', true, 'still removable and readable');
});

test('plugin language servers add languages and never replace a served one', async t => {
  const extra = [{ id: 'Octo/Demo:kotlin', languages: ['kotlin', 'swift'], commands: ['kotlin-language-server'], args: [] },
    { id: 'zed/two:all', languages: ['kotlin', 'python', 'rust'], commands: ['x'], args: [] },
    { id: 'zed/two:zig', languages: ['zig'], commands: ['zls'], args: [] },
    { id: 'clangd', languages: ['d'], commands: ['fake'], args: [] }];
  const merged = merge(SERVERS, extra);
  assert.deepEqual(merged.slice(0, SERVERS.length), SERVERS);
  assert.deepEqual(merged.slice(SERVERS.length).map(spec => [spec.id, spec.languages]), [['Octo/Demo:kotlin', ['kotlin']], ['zed/two:zig', ['zig']]]);
  assert.deepEqual(extra[0].languages, ['kotlin', 'swift'], 'the input is not changed');
  assert.deepEqual(merge(SERVERS, null), SERVERS);

  const b = bench(t);
  const languages = new Languages({ enabled: () => false, extra: () => b.plugins.servers(), environment: () => ({ PATH: '/nonexistent' }) });
  assert.equal(languages.spec('kotlin'), undefined);
  install(b, manifest());
  assert.equal(languages.spec('kotlin').id, 'Octo/Demo:kotlin');
  assert.equal(languages.spec('swift').id, 'sourcekit-lsp');
  assert.deepEqual(languages.status('/p').servers.at(-1), { id: 'Octo/Demo:kotlin', languages: ['kotlin'], installed: false, running: false });
  assert.deepEqual(await languages.tokens({ root: '/p', base: '/p', file: '/p/a.kt', language: 'kotlin', text: '' }), { state: 'off', server: 'Octo/Demo:kotlin', installed: false });
  b.plugins.enable('Octo/Demo', false);
  assert.deepEqual(await languages.tokens({ root: '/p', base: '/p', file: '/p/a.kt', language: 'kotlin', text: '' }), { state: 'none' });
  assert.deepEqual(await languages.prune(), []);
});

test('a running server of a plugin is stopped once the plugin no longer offers it', { skip: process.platform === 'win32' }, async t => {
  const b = bench(t), bin = path.join(b.home, 'bin'), root = path.join(b.home, 'project');
  fs.mkdirSync(bin); fs.mkdirSync(root);
  fs.writeFileSync(path.join(bin, 'fake-lsp'), '#!/bin/sh\nexec "' + process.execPath + '" "' + path.join(__dirname, 'fixtures/lsp-server.cjs') + '" "$@"\n', { mode: 0o755 });
  fs.writeFileSync(path.join(root, 'a.fake'), '');
  install(b, manifest({ contributes: { languageServers: [{ id: 'fake', languages: ['fake'], commands: ['fake-lsp'], args: ['plain'] }] } }));
  const languages = new Languages({ enabled: () => true, extra: () => b.plugins.servers(),
    environment: () => ({ ...process.env, PATH: bin + ':/usr/bin:/bin', LSP_LOG: path.join(b.home, 'log') }) });
  t.after(() => languages.shutdown());
  b.plugins.on('change', () => languages.prune());
  const ask = () => languages.tokens({ root, base: root, file: path.join(root, 'a.fake'), language: 'fake', text: 'alpha' });
  assert.equal((await ask()).state, 'ok');
  const [server] = languages.running.values();
  assert.equal(languages.status(root).servers.at(-1).running, true);
  b.plugins.enable('Octo/Demo', false);
  assert.equal(languages.running.size, 0);
  await new Promise(done => server.dead ? done() : server.child.once('exit', done));
  assert.deepEqual(await ask(), { state: 'none' });
});

test('newer snippet fields reach the window; install instructions stay behind: the window gets their host name and a key', t => {
  const b = bench(t);
  install(b, manifest({ contributes: {
    agents: [{ id: 'aider', name: 'Aider', commands: ['aider'], install: 'https://aider.chat/docs/install.html' }, { id: 'plain', name: 'Plain', commands: ['plain'] },
      { id: 'far', name: 'Far', commands: ['far'], install: 'https://Docs.Example.COM:8443/a?b=https://other.example/#c' },
      { id: 'idn', name: 'Idn', commands: ['idn'], install: 'https://münchen.example/安装' }],
    languageServers: [{ id: 'kotlin', languages: ['kotlin'], commands: ['kls'], install: 'https://example.com/kls#install' }],
    snippets: [{ id: 'watch', title: '监听测试', command: 'npm test -- --watch' },
      { id: 'port', title: '端口', command: 'lsof -iTCP:{{port}}', target: 'shell', group: '系统', description: '谁在监听', params: [{ name: 'port', label: '端口', default: '3000' }] },
      { id: 'ask', title: '审阅', text: '第一行\n第二行', target: 'agent' }, { id: 'both', title: '都行', command: 'x', target: 'any' }]
  } }));
  const c = b.plugins.contributions();
  assert.deepEqual(c.snippets, [
    { key: 'Octo/Demo:watch', plugin: 'Octo/Demo', id: 'watch', title: '监听测试', command: 'npm test -- --watch' },
    { key: 'Octo/Demo:port', plugin: 'Octo/Demo', id: 'port', title: '端口', command: 'lsof -iTCP:{{port}}', description: '谁在监听', group: '系统',
      params: [{ name: 'port', label: '端口', default: '3000' }] },
    { key: 'Octo/Demo:ask', plugin: 'Octo/Demo', id: 'ask', title: '审阅', text: '第一行\n第二行', target: 'agent' },
    { key: 'Octo/Demo:both', plugin: 'Octo/Demo', id: 'both', title: '都行', command: 'x', target: 'any' }]);
  // The host as the browser will resolve it: lower case, without port, path or query, a name in other scripts in its ASCII form.
  assert.deepEqual(c.agents.map(item => item.install), ['aider.chat', undefined, 'docs.example.com', 'xn--mnchen-3ya.example']);
  assert.deepEqual(c.languageServers, [{ key: 'Octo/Demo:kotlin', plugin: 'Octo/Demo', id: 'kotlin', languages: ['kotlin'], install: 'example.com' }]);
  assert.doesNotMatch(JSON.stringify(c), /https:|\/\/|8443|other\.example|安装|ü/, 'the window is never handed an address to open');
  assert.equal(b.plugins.guide('Octo/Demo:far'), 'https://Docs.Example.COM:8443/a?b=https://other.example/#c', 'what is opened is the address as declared');
  assert.equal(b.plugins.guide('Octo/Demo:idn'), 'https://münchen.example/安装');
  assert.equal(b.plugins.guide('octo/demo:aider'), 'https://aider.chat/docs/install.html');
  assert.equal(b.plugins.guide('Octo/Demo:kotlin'), 'https://example.com/kls#install');
  for (const name of ['Octo/Demo:plain', 'Octo/Demo:watch', 'Octo/Demo:missing', 'other/one:aider', 'Octo/Demo', '', null, 5, 'https://evil.example/'])
    assert.equal(b.plugins.guide(name), '');
  // What is started is unchanged by the new field.
  assert.deepEqual(b.plugins.launcher('Octo/Demo:aider'), { commands: ['aider'], args: [] });
  assert.deepEqual(b.plugins.servers(), [{ id: 'Octo/Demo:kotlin', languages: ['kotlin'], commands: ['kls'], args: [] }]);
  b.plugins.enable('Octo/Demo', false);
  assert.equal(b.plugins.guide('Octo/Demo:aider'), '', 'a plugin that is off offers nothing');
});

test('the launcher takes a plugin assistant only as validated names and arguments', { skip: process.platform === 'win32' }, t => {
  assert.equal(custom('claude', { commands: ['x'] }), null);
  assert.equal(custom('shell:x', { commands: ['x'] }), null, 'not a plugin key');
  assert.deepEqual(custom('Octo/Demo:aider', { commands: ['aider'], args: ['--yes'] }), { names: ['aider'], args: ['--yes'] });
  for (const plugin of [undefined, null, {}, { commands: [] }, { commands: ['/bin/sh'] }, { commands: ['a b'] }, { commands: ['..'] }, { commands: 'sh' },
    { commands: ['a', 'b', 'c', 'd', 'e'] }, { commands: ['a'], args: 'x' }, { commands: ['a'], args: Array(17).fill('') }, { commands: ['a'], args: ['x'.repeat(201)] }])
    assert.throws(() => custom('Octo/Demo:aider', plugin), /启动信息无效/);
  const project = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-plugins-')));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  // Nothing is spawned in any of these: the name is refused or not found first.
  assert.throws(() => launch({ agent: 'Octo/Demo:aider', project, cols: 80, rows: 24 }), /启动信息无效/);
  assert.throws(() => launch({ agent: 'unknown', project, cols: 80, rows: 24, plugin: { commands: ['sh'] } }), /不支持的终端类型/);
  assert.throws(() => launch({ agent: 'Octo/Demo:aider', project, cols: 80, rows: 24, plugin: { commands: ['agentterm-no-such-cli', 'nor-this-one'] } }),
    error => /未找到 agentterm-no-such-cli 或 nor-this-one CLI/.test(error.message) && error.missing === true);
});

test('a plugin assistant runs through the worker with exactly its declared arguments', { skip: process.platform === 'win32' }, async t => {
  const { session, waitFor } = require('./support.cjs');
  const s = session(t);
  const bin = path.join(s.project, 'bin'), old = process.env.PATH;
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'demo-agent'), '#!/bin/sh\nprintf \'ARGS[%s][%s] STATUS[%s]\\n\' "$1" "$2" "${AGENTTERM_STATUS_SOCKET:+set}"\nexec sleep 30\n', { mode: 0o755 });
  process.env.PATH = bin + ':' + old;
  t.after(() => { process.env.PATH = old; });
  const { link } = require('./support.cjs');
  const client = link(s.accept, s.key);
  client.sendOp('attach', { agent: 'Octo/Demo:demo', project: s.project, cols: 80, rows: 24, plugin: { commands: ['missing-first', 'demo-agent'], args: ['one two', '$HOME;ls'] } });
  await waitFor(() => client.text().includes('ARGS['), 'the assistant to print its arguments');
  assert.match(client.text(), /ARGS\[one two\]\[\$HOME;ls\]/, 'arguments are passed as they are, with no shell in between');
  // Re-attaching with another agent name is refused, as for built-in assistants.
  const other = link(s.accept, s.key);
  other.sendOp('attach', { agent: 'shell', project: s.project, cols: 80, rows: 24 });
  await waitFor(() => other.exit(), 'the mismatch to be reported');
  assert.equal(other.exit().exit, 127);
});
