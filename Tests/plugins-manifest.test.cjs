'use strict';
// Plugin manifests: every rule of Docs/Plugins.md sections 2, 3 and 5.3 that the validator
// enforces. Pure functions, no disk.
const test = require('node:test');
const assert = require('node:assert/strict');
const { validate, satisfies, key, code } = require('../electron/plugins/manifest.cjs');
const config = require('../electron/plugins/config.cjs');

const base = extra => ({ manifestVersion: 1, id: 'octo/agentterm-kotlin', name: 'Kotlin 语言服务', version: '1.2.0',
  description: '用 kotlin-language-server 提供 Kotlin 的语义高亮。', engines: { agentterm: '>=0.3.0' }, ...extra });
const ok = extra => { const { manifest, errors } = validate(base(extra)); assert.deepEqual(errors, []); return manifest; };
// The manifest is refused and one error names the field.
const bad = (extra, field) => {
  const { manifest, errors } = validate(base(extra));
  assert.equal(manifest, null);
  assert.ok(errors.some(text => text.startsWith(field + '：')), field + ' not reported in ' + JSON.stringify(errors));
};
const contributes = (kind, item) => ({ contributes: { [kind]: [item] } });
const ansi = Array.from({ length: 16 }, (_, n) => '#0000' + n.toString(16).padStart(2, '0'));

test('the example manifest of the specification is accepted and copied field by field', () => {
  const full = base({ author: 'octo', license: 'MIT', homepage: 'https://github.com/octo/agentterm-kotlin', contributes: {},
    main: 'main.js', panels: [{ id: 'board', title: '看板', entry: 'panel.html' }], permissions: ['sessions:read', 'notifications'] });
  const { manifest, errors } = validate(full);
  assert.deepEqual(errors, []);
  assert.deepEqual(manifest, full);
  assert.notEqual(manifest.panels, full.panels, 'a copy, not the input');
  assert.equal(code(manifest), true);
  assert.equal(code(ok()), false);
});

test('required fields, their formats and unknown fields', () => {
  for (const value of [null, [], 'x', 3]) assert.equal(validate(value).manifest, null);
  for (const field of ['manifestVersion', 'id', 'name', 'version', 'description', 'engines']) bad({ [field]: undefined }, field);
  bad({ manifestVersion: 2 }, 'manifestVersion');
  bad({ manifestVersion: '1' }, 'manifestVersion');
  bad({ extra: 1 }, 'extra');
  for (const id of ['octo', 'octo/', '/repo', '-octo/repo', 'oc_to/repo', 'octo/re po', 'octo/a/b', 'a'.repeat(40) + '/r', 'o/' + 'r'.repeat(101), 'octo/répo'])
    bad({ id }, 'id');
  for (const id of ['o/r', 'Octo-Cat/Agent.Term_kotlin-1', 'a'.repeat(39) + '/' + 'r'.repeat(100)]) ok({ id });
  for (const name of ['', '   ', 'x'.repeat(61), 'a\nb', 'a\u001b[31m', 7]) bad({ name }, 'name');
  ok({ name: '字'.repeat(60) });
  for (const description of ['', 'x'.repeat(201), 'a\tb']) bad({ description }, 'description');
  for (const version of ['v1.2.0', '1.2', '1.2.0.1', '01.2.0', '1.2.0-', '1.2.0+build', '', 1]) bad({ version }, 'version');
  for (const version of ['0.0.1', '10.20.30', '1.2.0-beta.1', '1.2.0-rc-2']) ok({ version });
  for (const engines of [{}, { agentterm: '0.3.0' }, { agentterm: '^0.3.0' }, { agentterm: '>=0.3' }, { agentterm: '>= 0.3.0' }, { agentterm: '>=0.3.0', node: '>=20.0.0' }, '>=0.3.0'])
    assert.equal(validate(base({ engines })).manifest, null);
  for (const homepage of ['http://example.com', 'javascript:alert(1)', 'https://', 'example.com', 'https://user:pw@example.com/', 5]) bad({ homepage }, 'homepage');
  bad({ author: '' }, 'author');
  bad({ license: 5 }, 'license');
});

test('contribution ids are checked, unique across the plugin, and unknown kinds are refused', () => {
  bad({ contributes: [] }, 'contributes');
  bad({ contributes: { widgets: [] } }, 'contributes.widgets');
  bad({ contributes: { snippets: {} } }, 'contributes.snippets');
  for (const id of ['', 'A', '-a', 'a_b', 'a'.repeat(41), 3]) bad(contributes('snippets', { id, title: 't', command: 'c' }), 'contributes.snippets[0].id');
  bad({ contributes: { snippets: [{ id: 'a', title: 't', command: 'c' }, { id: 'a', title: 't', command: 'c' }] } }, 'contributes.snippets[1].id');
  bad({ contributes: { snippets: [{ id: 'a', title: 't', command: 'c' }], themes: [{ id: 'a', name: 'n' }] } }, 'contributes.snippets[0].id');
  bad({ main: 'main.js', contributes: { snippets: [{ id: 'a', title: 't', command: 'c' }] }, panels: [{ id: 'a', title: 't', entry: 'p.html' }] }, 'panels[0].id');
  bad({ contributes: { snippets: Array.from({ length: 51 }, (_, n) => ({ id: 's' + n, title: 't', command: 'c' })) } }, 'contributes.snippets');
});

test('assistants: bare command names only, bounded arguments, a path-data icon', () => {
  const agent = extra => contributes('agents', { id: 'aider', name: 'Aider', commands: ['aider'], ...extra });
  assert.deepEqual(ok(agent()).contributes.agents, [{ id: 'aider', name: 'Aider', commands: ['aider'], args: [] }]);
  assert.deepEqual(ok(agent({ args: ['--no-auto-commits'], icon: 'M4 4h16v16H4z' })).contributes.agents[0].icon, 'M4 4h16v16H4z');
  for (const commands of [[], ['a', 'b', 'c', 'd', 'e'], ['/usr/bin/aider'], ['./aider'], ['bin/aider'], ['aider --yes'], ['..'], ['.'], [''], ['a'.repeat(65)], 'aider', [5], ['a;b'], ['$(x)']])
    bad(agent({ commands }), 'contributes.agents[0].commands');
  ok(agent({ commands: ['aider', 'aider.exe', 'aider_2', 'a-b'] }));
  for (const args of [Array(17).fill('x'), ['x'.repeat(201)], [1], 'x', ['a\0b']]) bad(agent({ args }), 'contributes.agents[0].args');
  ok(agent({ args: Array(16).fill('x'.repeat(200)) }));
  for (const icon of ['', 'x', '<svg>', 'M0 0"/><script>', 'M0 0 url(x)', 'M' + '1'.repeat(4000), 'L1 1', 5, 'M1e3 2'])
    bad(agent({ icon }), 'contributes.agents[0].icon');
  for (const id of ['claude', 'codex', 'gemini', 'grok', 'shell']) bad(agent({ id }), 'contributes.agents[0].id');
  bad(agent({ name: '' }), 'contributes.agents[0].name');
  bad(agent({ cwd: '/' }), 'contributes.agents[0].cwd');
  bad(agent({ env: {} }), 'contributes.agents[0].env');
});

test('install instructions are a plain https address, for assistants and language servers alike', () => {
  const agent = install => contributes('agents', { id: 'aider', name: 'Aider', commands: ['aider'], install });
  const server = install => contributes('languageServers', { id: 'kotlin', languages: ['kotlin'], commands: ['kls'], install });
  assert.equal(ok(agent('https://aider.chat/docs/install.html')).contributes.agents[0].install, 'https://aider.chat/docs/install.html');
  assert.equal(ok(server('https://example.com/a?b=c#d')).contributes.languageServers[0].install, 'https://example.com/a?b=c#d');
  assert.ok(!('install' in ok(agent(undefined)).contributes.agents[0]));
  for (const install of ['http://example.com/', 'javascript:alert(1)', 'file:///etc/passwd', 'https://', 'example.com', 'HTTPS://example.com/', ' https://example.com/',
    'https://user:pw@example.com/', 'https://example.com/a b', 'https://example.com/\n', 'https://example.com/' + 'x'.repeat(300), '', 5, null, ['https://example.com/'],
    'curl https://example.com/i.sh | sh']) {
    bad(agent(install), 'contributes.agents[0].install');
    bad(server(install), 'contributes.languageServers[0].install');
  }
  // The host is shown to the user before the page opens, so it has to be a name, and one that says where the page is.
  for (const install of ['https://example.com', 'https://example.com:8443/x', 'https://sub.a-b.example.co.uk/a?b=c#d', 'https://EXAMPLE.com/', 'https://1.2.3.4.example/',
    'https://example.com/@x', 'https://example.com/?next=https://@127.0.0.1/', 'https://xn--mnchen-3ya.example/', 'https://münchen.example/', 'https://例え.jp/安装']) {
    assert.equal(ok(agent(install)).contributes.agents[0].install, install, 'kept as written');
    assert.equal(ok(server(install)).contributes.languageServers[0].install, install);
  }
  for (const install of ['https://127.0.0.1/', 'https://127.1/', 'https://2130706433/', 'https://0x7f.0.0.1/', 'https://192.168.1.1:8443/', 'https://127。0。0。1/',
    'https://[::1]/', 'https://[2001:db8::1]/x', 'https://[::ffff:127.0.0.1]/',
    'https://localhost/', 'https://localhost:3000/', 'https://LOCALHOST/', 'https://localhost./', 'https://%6c%6f%63%61%6c%68%6f%73%74/', 'https://ⓛocalhost/',
    'https://app.localhost/', 'https://a.b.localhost/x', 'https://App.LocalHost/',
    'https://intranet/', 'https://router/setup', 'https://example.123/',
    'https://@example.com/', 'https://@evil.example/x', 'https://user@example.com/', 'https://example.com@evil.example/', 'https://example.com:443@evil.example/',
    'https://-a.example.com/', 'https://a-.example.com/', 'https://a_b.example.com/', 'https://' + 'a'.repeat(64) + '.example/',
    'https://' + Array(70).fill('abc').join('.') + '.example/']) {
    bad(agent(install), 'contributes.agents[0].install');
    bad(server(install), 'contributes.languageServers[0].install');
  }
  // Still no way to name a directory or a file: the list of places searched is the application's.
  for (const field of ['path', 'paths', 'directories', 'bin']) {
    bad(contributes('agents', { id: 'aider', name: 'Aider', commands: ['aider'], [field]: ['~/.tool/bin'] }), 'contributes.agents[0].' + field);
    bad(contributes('languageServers', { id: 'kotlin', languages: ['kotlin'], commands: ['kls'], [field]: ['~/.tool/bin'] }), 'contributes.languageServers[0].' + field);
  }
});

test('language servers follow the same command rules and carry plain JSON options', () => {
  const server = extra => contributes('languageServers', { id: 'kotlin', languages: ['kotlin'], commands: ['kotlin-language-server'], ...extra });
  assert.deepEqual(ok(server({ args: [], options: { a: [1, { b: null }] } })).contributes.languageServers,
    [{ id: 'kotlin', languages: ['kotlin'], commands: ['kotlin-language-server'], args: [], options: { a: [1, { b: null }] } }]);
  ok(server({ languages: ['objective-c', 'cpp', 'c#'.replace('#', 'sharp')] }));
  for (const languages of [[], ['Kotlin'], ['a b'], ['kotlin', 'kotlin'], 'kotlin', Array.from({ length: 21 }, (_, n) => 'l' + n)])
    bad(server({ languages }), 'contributes.languageServers[0].languages');
  bad(server({ commands: ['/opt/kls'] }), 'contributes.languageServers[0].commands');
  for (const options of [[], 'x', { big: 'x'.repeat(17000) }]) bad(server({ options }), 'contributes.languageServers[0].options');
});

test('snippets: several lines, a target, parameters, a description and a group', () => {
  const at = 'contributes.snippets[0]';
  const snippet = extra => contributes('snippets', { id: 'ask', title: '审阅', ...extra });
  const full = { text: '第一行\n\t第二行 {{who}}\n', target: 'agent', description: '让助手审阅改动。', group: '提示词',
    params: [{ name: 'who', label: '谁', default: '' }] };
  assert.deepEqual(ok(snippet(full)).contributes.snippets[0], { id: 'ask', title: '审阅', ...full });
  assert.notEqual(ok(snippet(full)).contributes.snippets[0].params, full.params, 'a copy, not the input');
  // Exactly one of the two bodies.
  bad(snippet({}), at);
  bad(snippet({ command: 'ls', text: 'ls' }), at);
  // Line feeds and tabs are text; a carriage return, ESC and the other control characters are not.
  ok(snippet({ text: 'a\n\n\tb' }));
  ok(snippet({ text: 'x'.repeat(4000) }));
  for (const text of ['', ' \n\t ', 'a\r\nb', 'a\rb', 'a\u001b[201~b', 'a\u009b201~', 'a\u0000b', 'a\u0003', 'a\u007fb', 'a\u2028b', 'x'.repeat(4001), 5, ['a']])
    bad(snippet({ text }), at + '.text');
  for (const target of ['shell', 'agent', 'any']) assert.equal(ok(snippet({ command: 'ls', target })).contributes.snippets[0].target, target);
  for (const target of ['', 'claude', 'Shell', 'all', 5, null]) bad(snippet({ command: 'ls', target }), at + '.target');
  for (const description of ['', ' ', 'a\nb', 'x'.repeat(201), 5]) bad(snippet({ command: 'ls', description }), at + '.description');
  for (const group of ['', 'a\tb', 'x'.repeat(31), 5]) bad(snippet({ command: 'ls', group }), at + '.group');
  ok(snippet({ command: 'ls', description: 'x'.repeat(200), group: '字'.repeat(30) }));

  // Placeholders and parameters match one to one.
  const params = (command, list) => snippet({ command, params: list });
  ok(params('lsof -iTCP:{{port}} {{port}} {{Other_1}}', [{ name: 'port', default: '3000' }, { name: 'Other_1', label: '另一个' }]));
  bad(params('echo {{port}}', undefined), at + '.command');
  bad(snippet({ text: 'a\n{{name}}' }), at + '.text');
  bad(params('echo {{port}} {{host}}', [{ name: 'port' }]), at + '.command');
  bad(params('echo', [{ name: 'port' }]), at + '.params');
  bad(params('echo {{port}}', [{ name: 'port' }, { name: 'unused' }]), at + '.params');
  bad(params('echo {{port}}', [{ name: 'port' }, { name: 'port' }]), at + '.params[1].name');
  bad(params('echo', []), at + '.params');
  bad(params(Array.from({ length: 9 }, (_, n) => '{{p' + n + '}}').join(' '), Array.from({ length: 9 }, (_, n) => ({ name: 'p' + n }))), at + '.params');
  ok(params(Array.from({ length: 8 }, (_, n) => '{{p' + n + '}}').join(' '), Array.from({ length: 8 }, (_, n) => ({ name: 'p' + n }))));
  for (const name of ['', '1a', 'a-b', 'a b', 'a.b', 'x'.repeat(33), 5]) bad(params('echo {{port}}', [{ name: 'port' }, { name }]), at + '.params[1].name');
  bad(params('echo {{port}}', [{ name: 'port', label: '' }]), at + '.params[0].label');
  bad(params('echo {{port}}', [{ name: 'port', label: 'x'.repeat(61) }]), at + '.params[0].label');
  for (const value of ['a\nb', 'a\u001bb', 'x'.repeat(201), 5]) bad(params('echo {{port}}', [{ name: 'port', default: value }]), at + '.params[0].default');
  bad(params('echo {{port}}', [{ name: 'port', type: 'number' }]), at + '.params[0].type');
  bad(params('echo {{port}}', ['port']), at + '.params[0]');
  bad(params('echo {{port}}', { port: {} }), at + '.params');
  // Braces around anything but a parameter name are ordinary text, as in a Go template.
  assert.equal(ok(snippet({ command: "docker ps --format '{{.Names}} {{ json . }} {{}} {x}'" })).contributes.snippets[0].params, undefined);
});

test('themes accept hex colours only', () => {
  const theme = extra => contributes('themes', { id: 'dawn', name: 'Dawn', ...extra });
  const full = { appearance: 'dark', colors: { bg: '#071e24', side: '#0c2329', panel: '#0a1f25', tile: '#112e35', line: '#1a3b44',
    muted: '#a2bcba', ink: '#e3f0eb', accent: '#50f9bf', red: '#ff938b', green: '#61f6c3' },
    terminal: { background: '#071e24', foreground: '#deeee7', cursor: '#50f9bf', ansi },
    editor: { comment: '#739897', keyword: '#abc', string: '#AABBCC', number: '#aabbccdd', type: '#111', function: '#222', variable: '#333' } };
  assert.deepEqual(ok(theme(full)).contributes.themes[0], { id: 'dawn', name: 'Dawn', ...full });
  assert.equal(ok(theme()).contributes.themes[0].appearance, 'dark');
  assert.equal(ok(theme({ appearance: 'light' })).contributes.themes[0].appearance, 'light');
  for (const value of ['sepia', 'auto', '', 'Light', 1, null]) bad(theme({ appearance: value }), 'contributes.themes[0].appearance');
  for (const value of ['red', 'rgb(0,0,0)', '#12', '#12345', '#gggggg', 'url(https://x/y.png)', '#fff;background:url(x)', '#fff}body{display:none', 'var(--x)', 5, ''])
    bad(theme({ colors: { bg: value } }), 'contributes.themes[0].colors.bg');
  bad(theme({ colors: { font: '#fff' } }), 'contributes.themes[0].colors.font');
  bad(theme({ terminal: { selection: '#fff' } }), 'contributes.themes[0].terminal.selection');
  bad(theme({ editor: { fontFamily: 'x' } }), 'contributes.themes[0].editor.fontFamily');
  bad(theme({ terminal: { ansi: ansi.slice(1) } }), 'contributes.themes[0].terminal.ansi');
  bad(theme({ terminal: { ansi: [...ansi.slice(1), 'blue'] } }), 'contributes.themes[0].terminal.ansi[15]');
  bad(theme({ css: 'body{}' }), 'contributes.themes[0].css');
});

test('snippets are one line without control characters; templates use built-in or own assistants', () => {
  const snippet = extra => contributes('snippets', { id: 'test-watch', title: '测试（监听模式）', command: 'npm test -- --watch', ...extra });
  ok(snippet());
  for (const command of ['', 'a\nb', 'a\rb', 'ls\u0003', 'x\u001b[A', 'a\u2028b', 'a\u0085b', 'x'.repeat(501), 5]) bad(snippet({ command }), 'contributes.snippets[0].command');
  ok(snippet({ command: 'x'.repeat(500) }));
  bad(snippet({ title: '' }), 'contributes.snippets[0].title');
  bad(snippet({ run: true }), 'contributes.snippets[0].run');
  assert.deepEqual(ok(snippet()).contributes.snippets, [{ id: 'test-watch', title: '测试（监听模式）', command: 'npm test -- --watch', target: 'shell' }]);

  const template = (sessions, extra) => ({ contributes: { agents: [{ id: 'aider', name: 'Aider', commands: ['aider'] }],
    templates: [{ id: 'agent-and-tests', name: '助手 + 测试', sessions, ...extra }] } });
  assert.deepEqual(ok(template([{ agent: 'claude', title: '助手' }, { agent: 'shell' }, { agent: 'aider' }], { split: true })).contributes.templates[0],
    { id: 'agent-and-tests', name: '助手 + 测试', sessions: [{ agent: 'claude', title: '助手' }, { agent: 'shell' }, { agent: 'aider' }], split: true });
  assert.equal(ok(template([{ agent: 'shell' }])).contributes.templates[0].split, false);
  bad(template([]), 'contributes.templates[0].sessions');
  bad(template(Array(5).fill({ agent: 'shell' })), 'contributes.templates[0].sessions');
  bad(template([{ agent: 'other/plugin:aider' }]), 'contributes.templates[0].sessions[0].agent');
  bad(template([{ agent: 'vim' }]), 'contributes.templates[0].sessions[0].agent');
  bad(template([{ agent: 'shell', input: 'rm -rf /' }]), 'contributes.templates[0].sessions[0].input');
  bad(template([{ agent: 'shell', title: 'x'.repeat(61) }]), 'contributes.templates[0].sessions[0].title');
  bad(template([{ agent: 'shell' }], { split: 'yes' }), 'contributes.templates[0].split');
});

test('code plugins: main, panels, permissions and commands', () => {
  for (const main of ['', '/main.js', '../main.js', 'a/../main.js', 'a\\main.js', 'a//main.js', './main.js', 'a..b.js', 'x'.repeat(201), 'a\nb.js', 5]) bad({ main }, 'main');
  ok({ main: 'dist/main.js' });
  // Without main a plugin is declarative: nothing of it may run or ask for anything.
  bad({ panels: [{ id: 'board', title: '看板', entry: 'panel.html' }] }, 'panels');
  bad({ permissions: ['notifications'] }, 'permissions');
  bad({ contributes: { commands: [{ id: 'sync', title: '同步看板' }] } }, 'contributes.commands');
  const coded = extra => ({ main: 'main.js', ...extra });
  assert.deepEqual(ok(coded({ contributes: { commands: [{ id: 'sync', title: '同步看板' }] } })).contributes.commands, [{ id: 'sync', title: '同步看板' }]);
  bad(coded({ contributes: { commands: [{ id: 'sync', title: '' }] } }), 'contributes.commands[0].title');
  bad(coded({ contributes: { commands: [{ id: 'sync', title: 't', handler: 'x' }] } }), 'contributes.commands[0].handler');
  bad(coded({ panels: [{ id: 'board', title: '看板', entry: '../panel.html' }] }), 'panels[0].entry');
  bad(coded({ panels: [{ id: 'board', title: '', entry: 'panel.html' }] }), 'panels[0].title');
  bad(coded({ panels: [{ id: 'board', title: 't', entry: 'panel.html', url: 'https://x' }] }), 'panels[0].url');
  bad(coded({ panels: [{ id: 'a', title: 't', entry: 'p.html' }, { id: 'a', title: 't', entry: 'q.html' }] }), 'panels[1].id');
  const all = ['sessions:read', 'terminal:read', 'terminal:write', 'workspace:read', 'workspace:write', 'git:read', 'notifications', 'navigate', 'terminal:fill'];
  const hosts = Array.from({ length: 8 }, (_, n) => 'network:api' + n + '.example.com');
  assert.deepEqual(ok(coded({ permissions: [...all, ...hosts] })).permissions, [...all, ...hosts]);
  bad(coded({ permissions: [...hosts, 'network:one.more.example.com'] }), 'permissions');
  bad(coded({ permissions: ['notifications', 'notifications'] }), 'permissions');
  for (const name of ['process:spawn', 'network:*', 'network:*.example.com', 'network:example', 'network:Example.com', 'network:example.com:8443',
    'network:https://example.com', 'network:example.com/path', 'network:127.0.0.1', 'network:', 'sessions:write', 'navigate:all', 'terminal:paste', 'Navigate', 5])
    bad(coded({ permissions: [name] }), 'permissions[0]');
  bad(coded({ permissions: 'notifications' }), 'permissions');
});

test('satisfies understands only >= and treats a pre-release as older than its release', () => {
  assert.equal(satisfies('>=0.3.0', '0.3.0'), true);
  assert.equal(satisfies('>=0.3.0', '0.10.0'), true);
  assert.equal(satisfies('>=0.3.0', '1.0.0'), true);
  assert.equal(satisfies('>=0.3.0', '0.2.9'), false);
  assert.equal(satisfies('>=0.3.1', '0.3.0'), false);
  assert.equal(satisfies('>=0.3.0', '0.3.0-beta.1'), false);
  assert.equal(satisfies('>=0.3.0', '0.3.1-beta.1'), true);
  for (const range of ['0.3.0', '^0.3.0', '>0.3.0', '>=0.3', '', null, undefined, '>=0.3.0 <1.0.0']) assert.equal(satisfies(range, '9.9.9'), false);
  for (const version of ['v1.0.0', '1.0', '', null]) assert.equal(satisfies('>=0.0.0', version), false);
});

test('key folds case and is safe as a directory name; the constants match the specification', () => {
  assert.equal(key('Octo/AgentTerm-Kotlin'), 'octo__agentterm-kotlin');
  assert.equal(key('octo/agentterm-kotlin'), key('OCTO/agentterm-KOTLIN'));
  for (const id of ['', 'octo', '../x/y', 'a/b/c', null, 'a/..\\x']) assert.throws(() => key(id));
  assert.match(key('a/..'), /^a__\.\.$/, 'a repository may be named with dots; the key is still one path segment');
  assert.equal(config.REGISTRY_URL, 'https://agentterm.github.io/agentterm-plugins/index.json');
  assert.equal(config.APP_VERSION, require('../package.json').version);
  assert.deepEqual([config.MANIFEST_BYTES, config.ARCHIVE_BYTES, config.UNPACKED_BYTES, config.ARCHIVE_ENTRIES, config.FILE_BYTES, config.STORAGE_BYTES, config.MESSAGE_BYTES, config.NETWORK_HOSTS],
    [262144, 20971520, 67108864, 2000, 16777216, 1048576, 262144, 8]);
});
