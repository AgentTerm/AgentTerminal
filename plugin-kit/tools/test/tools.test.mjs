// Run with: node --test plugin-kit/tools/test/*.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { gzip, tar, untar } from '../archive.mjs';
import { pack } from '../pack.mjs';
import { LIMITS, collect, summarize, validateDirectory, validateManifest } from '../validate.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const kit = path.resolve(here, '..', '..');
const base = () => ({
  manifestVersion: 1, id: 'octo/agentterm-kotlin', name: 'Kotlin', version: '1.2.0', description: 'Kotlin highlighting.',
  engines: { agentterm: '>=0.3.0' }
});
const errors = change => { const manifest = base(); change(manifest); return validateManifest(manifest); };
const accepts = (change, message) => assert.deepEqual(errors(change), [], message);
const rejects = (change, field, message) => {
  const found = errors(change);
  assert.ok(found.some(error => error.startsWith(field + ':')), `${message || field}: expected an error for "${field}", got ${JSON.stringify(found)}`);
};
const contribute = (kind, item) => manifest => { manifest.contributes = { [kind]: [item] }; };
// Object.assign that lets a test remove a field by setting it to undefined.
const merge = (target, ...changes) => { Object.assign(target, ...changes); for (const key of Object.keys(target)) if (target[key] === undefined) delete target[key]; return target; };
const temporary = t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-kit-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
};
const write = (directory, files) => {
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
    fs.writeFileSync(path.join(directory, name), typeof content === 'string' || Buffer.isBuffer(content) ? content : JSON.stringify(content));
  }
};

test('the example from the specification is valid', () => {
  accepts(() => {});
  accepts(manifest => Object.assign(manifest, { author: 'octo', license: 'MIT', homepage: 'https://github.com/octo/agentterm-kotlin', contributes: {} }));
  assert.deepEqual(validateManifest([]), ['manifest: must be a JSON object']);
});

test('unknown top-level fields and unknown contributes keys are rejected', () => {
  rejects(manifest => { manifest.$schema = 'x'; }, '$schema');
  rejects(manifest => { manifest.contributes = { keybindings: [] }; }, 'contributes.keybindings');
  rejects(manifest => { manifest.contributes = []; }, 'contributes');
  rejects(manifest => { manifest.contributes = { snippets: {} }; }, 'contributes.snippets');
});

test('manifestVersion', () => {
  for (const value of [2, '1', undefined, null]) rejects(manifest => { manifest.manifestVersion = value; }, 'manifestVersion');
});

test('id', () => {
  for (const id of ['a/b', 'Octo-Cat/repo.name_x-1', 'a'.repeat(39) + '/' + 'r'.repeat(100)]) accepts(manifest => { manifest.id = id; }, id);
  for (const id of ['octo', '-octo/repo', 'octo/', '/repo', 'octo/re po', 'octo/a/b', 'oc_to/repo', 'a'.repeat(40) + '/r', 'a/' + 'r'.repeat(101), 7]) {
    rejects(manifest => { manifest.id = id; }, 'id', String(id));
  }
});

test('name and description lengths are counted in characters', () => {
  accepts(manifest => { manifest.name = '语'.repeat(60); manifest.description = '😀'.repeat(200); });
  rejects(manifest => { manifest.name = ''; }, 'name');
  rejects(manifest => { manifest.name = 'x'.repeat(61); }, 'name');
  rejects(manifest => { delete manifest.name; }, 'name');
  rejects(manifest => { manifest.description = ''; }, 'description');
  rejects(manifest => { manifest.description = 'x'.repeat(201); }, 'description');
});

test('version', () => {
  for (const version of ['0.0.1', '10.20.30', '1.2.0-beta.1', '1.0.0-rc-1']) accepts(manifest => { manifest.version = version; }, version);
  for (const version of ['v1.2.0', '1.2', '1.2.0.0', '01.2.0', '1.2.0-', '1.2.0+build', '', 1]) rejects(manifest => { manifest.version = version; }, 'version', String(version));
});

test('author, license and homepage', () => {
  rejects(manifest => { manifest.author = 5; }, 'author');
  rejects(manifest => { manifest.license = {}; }, 'license');
  for (const homepage of ['http://example.com', 'example.com', 'https://', 'javascript:alert(1)', 3]) rejects(manifest => { manifest.homepage = homepage; }, 'homepage', String(homepage));
});

test('engines.agentterm only supports >=', () => {
  accepts(manifest => { manifest.engines = { agentterm: '>=1.0.0' }; });
  for (const range of ['0.3.0', '^0.3.0', '>0.3.0', '>= 0.3.0', '>=0.3', '>=0.3.0 <1.0.0', 3]) rejects(manifest => { manifest.engines = { agentterm: range }; }, 'engines.agentterm', String(range));
  rejects(manifest => { delete manifest.engines; }, 'engines');
  rejects(manifest => { manifest.engines = { agentterm: '>=0.3.0', node: '>=22' }; }, 'engines.node');
});

test('contribution ids', () => {
  const snippet = id => contribute('snippets', { id, title: 'T', command: 'ls' });
  accepts(snippet('a'));
  accepts(snippet('0-test-' + 'a'.repeat(33)));
  for (const id of ['', 'Test', '-a', 'a_b', 'a'.repeat(41), 4]) rejects(snippet(id), 'contributes.snippets[0].id', String(id));
  rejects(manifest => {
    manifest.contributes = { snippets: [{ id: 'same', title: 'T', command: 'ls' }], themes: [{ id: 'same', name: 'N', appearance: 'dark' }] };
  }, 'contributes.snippets[0].id', 'ids are unique across the plugin');
  rejects(contribute('snippets', 'text'), 'contributes.snippets[0]');
});

test('agents', () => {
  const agent = change => contribute('agents', merge({ id: 'aider', name: 'Aider', commands: ['aider'], args: [], icon: 'M4 4h16v16H4z' }, change));
  accepts(agent({}));
  accepts(agent({ args: undefined, icon: undefined, commands: ['a', 'b.exe', 'c_d', 'e-f'] }));
  accepts(agent({ args: Array(16).fill('x'.repeat(200)) }));
  rejects(agent({ name: '' }), 'contributes.agents[0].name');
  rejects(agent({ commands: [] }), 'contributes.agents[0].commands');
  rejects(agent({ commands: ['a', 'b', 'c', 'd', 'e'] }), 'contributes.agents[0].commands');
  for (const command of ['/usr/bin/aider', './aider', 'bin/aider', 'a b', '', 'x'.repeat(65)]) rejects(agent({ commands: [command] }), 'contributes.agents[0].commands[0]', command);
  rejects(agent({ args: Array(17).fill('x') }), 'contributes.agents[0].args');
  rejects(agent({ args: ['x'.repeat(201)] }), 'contributes.agents[0].args[0]');
  rejects(agent({ args: [1] }), 'contributes.agents[0].args[0]');
  for (const icon of ['', 'url(x)', '<path d="M0 0"/>', 'M0 0;', 'M1 1 ' + '1'.repeat(4000)]) rejects(agent({ icon }), 'contributes.agents[0].icon', icon.slice(0, 20));
  rejects(agent({ id: 'claude' }), 'contributes.agents[0].id', 'a built-in assistant id cannot be reused');
  rejects(agent({ cwd: '/' }), 'contributes.agents[0].cwd');
  rejects(agent({ paths: ['~/.tool/bin'] }), 'contributes.agents[0].paths', 'a plugin cannot name a directory to search');
});

test('install instructions', () => {
  const agent = install => contribute('agents', { id: 'aider', name: 'Aider', commands: ['aider'], install });
  const server = install => contribute('languageServers', { id: 'kotlin', languages: ['kotlin'], commands: ['kls'], install });
  accepts(agent('https://aider.chat/docs/install.html'));
  accepts(server('https://example.com/a?b=c#d'));
  for (const install of ['http://example.com/', 'javascript:alert(1)', 'https://', 'example.com', 'HTTPS://example.com/', ' https://example.com/',
    'https://user:pw@example.com/', 'https://example.com/a b', 'https://example.com/\n', 'https://example.com/' + 'x'.repeat(300), '', 5, null]) {
    rejects(agent(install), 'contributes.agents[0].install', String(install).slice(0, 40));
    rejects(server(install), 'contributes.languageServers[0].install', String(install).slice(0, 40));
  }
  // The same lists as Tests/plugins-manifest.test.cjs in the application: both validators must agree.
  // The host is shown to the user before the page opens, so it has to be a name, and one that says where the page is.
  for (const install of ['https://example.com', 'https://example.com:8443/x', 'https://sub.a-b.example.co.uk/a?b=c#d', 'https://EXAMPLE.com/', 'https://1.2.3.4.example/',
    'https://example.com/@x', 'https://example.com/?next=https://@127.0.0.1/', 'https://xn--mnchen-3ya.example/', 'https://münchen.example/', 'https://例え.jp/安装']) {
    accepts(agent(install), install);
    accepts(server(install), install);
  }
  for (const install of ['https://127.0.0.1/', 'https://127.1/', 'https://2130706433/', 'https://0x7f.0.0.1/', 'https://192.168.1.1:8443/', 'https://127。0。0。1/',
    'https://[::1]/', 'https://[2001:db8::1]/x', 'https://[::ffff:127.0.0.1]/',
    'https://localhost/', 'https://localhost:3000/', 'https://LOCALHOST/', 'https://localhost./', 'https://%6c%6f%63%61%6c%68%6f%73%74/', 'https://ⓛocalhost/',
    'https://app.localhost/', 'https://a.b.localhost/x', 'https://App.LocalHost/',
    'https://intranet/', 'https://router/setup', 'https://example.123/',
    'https://@example.com/', 'https://@evil.example/x', 'https://user@example.com/', 'https://example.com@evil.example/', 'https://example.com:443@evil.example/',
    'https://-a.example.com/', 'https://a-.example.com/', 'https://a_b.example.com/', 'https://' + 'a'.repeat(64) + '.example/',
    'https://' + Array(70).fill('abc').join('.') + '.example/']) {
    rejects(agent(install), 'contributes.agents[0].install', install);
    rejects(server(install), 'contributes.languageServers[0].install', install);
  }
});

test('language servers', () => {
  const server = change => contribute('languageServers', Object.assign({ id: 'kotlin', languages: ['kotlin'], commands: ['kotlin-language-server'], args: [], options: {} }, change));
  accepts(server({}));
  accepts(server({ options: { semanticTokens: true }, args: ['--stdio'] }));
  rejects(server({ languages: [] }), 'contributes.languageServers[0].languages');
  rejects(server({ languages: [''] }), 'contributes.languageServers[0].languages[0]');
  for (const language of ['c', 'cpp', 'objective-c', 'swift', 'go', 'rust', 'python']) rejects(server({ languages: ['kotlin', language] }), 'contributes.languageServers[0].languages[1]', language);
  rejects(server({ commands: ['/opt/kls'] }), 'contributes.languageServers[0].commands[0]');
  rejects(server({ options: [] }), 'contributes.languageServers[0].options');
});

test('themes', () => {
  const ansi = Array(16).fill('#000');
  const theme = change => contribute('themes', Object.assign({ id: 'dawn', name: 'Dawn', appearance: 'dark' }, change));
  accepts(theme({}));
  accepts(theme({ colors: { bg: '#071e24', accent: '#5f9', red: '#ff938bcc' }, terminal: { background: '#000', ansi }, editor: { comment: '#739897' } }));
  accepts(theme({ appearance: 'light' }));
  for (const value of ['sepia', 'auto', '', 'Light', 1, null]) rejects(theme({ appearance: value }), 'contributes.themes[0].appearance', String(value));
  rejects(theme({ name: ' ' }), 'contributes.themes[0].name');
  for (const value of ['red', 'rgb(0,0,0)', '#12', '#12345', '#gggggg', 'url(x)', 'var(--x)', 7]) rejects(theme({ colors: { bg: value } }), 'contributes.themes[0].colors.bg', String(value));
  rejects(theme({ colors: { font: '#000' } }), 'contributes.themes[0].colors.font');
  rejects(theme({ terminal: { ansi: ansi.slice(1) } }), 'contributes.themes[0].terminal.ansi');
  rejects(theme({ terminal: { ansi: [...ansi.slice(1), 'blue'] } }), 'contributes.themes[0].terminal.ansi[15]');
  rejects(theme({ terminal: { selection: '#000' } }), 'contributes.themes[0].terminal.selection');
  rejects(theme({ editor: { keyword: 'bold' } }), 'contributes.themes[0].editor.keyword');
  rejects(theme({ editor: { fontFamily: '#000' } }), 'contributes.themes[0].editor.fontFamily');
});

test('snippets', () => {
  const snippet = change => contribute('snippets', Object.assign({ id: 'test-watch', title: 'Tests', command: 'npm test -- --watch' }, change));
  accepts(snippet({}));
  accepts(snippet({ command: 'x'.repeat(500) }));
  rejects(snippet({ command: 'x'.repeat(501) }), 'contributes.snippets[0].command');
  for (const command of ['ls\nrm -rf x', 'ls\r', 'a\tb', 'a\u001b[0m', '', 'a\u2028b']) rejects(snippet({ command }), 'contributes.snippets[0].command', JSON.stringify(command));
  rejects(snippet({ title: '' }), 'contributes.snippets[0].title');

  const at = 'contributes.snippets[0]';
  const text = change => contribute('snippets', Object.assign({ id: 'ask', title: 'Ask' }, change));
  accepts(text({ text: 'first line\n\tsecond {{who}}\n', target: 'agent', description: 'Asks.', group: 'Prompts', params: [{ name: 'who', label: 'Who', default: '' }] }));
  accepts(text({ text: 'x'.repeat(4000) }));
  rejects(text({}), at, 'neither command nor text');
  rejects(text({ command: 'ls', text: 'ls' }), at, 'both command and text');
  for (const value of ['', ' \n ', 'a\r\nb', 'a\u001b[201~', 'a\u009b201~', 'a\u0000', 'a\u2028b', 'x'.repeat(4001), 5]) rejects(text({ text: value }), at + '.text', JSON.stringify(value).slice(0, 30));
  for (const target of ['shell', 'agent', 'any']) accepts(snippet({ target }));
  for (const target of ['', 'claude', 'all', 5]) rejects(snippet({ target }), at + '.target', String(target));
  for (const description of ['', ' ', 'a\nb', 'x'.repeat(201), 5]) rejects(snippet({ description }), at + '.description');
  for (const group of ['', 'a\tb', 'x'.repeat(31), 5]) rejects(snippet({ group }), at + '.group');
  accepts(snippet({ command: 'lsof -iTCP:{{port}} {{Other_1}}', params: [{ name: 'port', default: '3000' }, { name: 'Other_1', label: 'Other' }] }));
  rejects(snippet({ command: 'echo {{port}}' }), at + '.command', 'a placeholder nobody declared');
  rejects(text({ text: 'a\n{{name}}' }), at + '.text');
  rejects(snippet({ params: [{ name: 'port' }] }), at + '.params', 'a parameter nobody uses');
  rejects(snippet({ command: '{{port}}', params: [{ name: 'port' }, { name: 'port' }] }), at + '.params[1].name');
  rejects(snippet({ params: [] }), at + '.params');
  rejects(snippet({ command: Array.from({ length: 9 }, (_, n) => `{{p${n}}}`).join(' '), params: Array.from({ length: 9 }, (_, n) => ({ name: 'p' + n })) }), at + '.params');
  for (const name of ['', '1a', 'a-b', 'a b', 'x'.repeat(33), 5]) rejects(snippet({ command: '{{port}}', params: [{ name: 'port' }, { name }] }), at + '.params[1].name', String(name));
  rejects(snippet({ command: '{{port}}', params: [{ name: 'port', label: '' }] }), at + '.params[0].label');
  rejects(snippet({ command: '{{port}}', params: [{ name: 'port', default: 'a\nb' }] }), at + '.params[0].default');
  rejects(snippet({ command: '{{port}}', params: [{ name: 'port', type: 'number' }] }), at + '.params[0].type');
  rejects(snippet({ command: '{{port}}', params: ['port'] }), at + '.params[0]');
  accepts(snippet({ command: "docker ps --format '{{.Names}} {{ json . }}'" }));
});

test('templates', () => {
  const template = change => contribute('templates', Object.assign({ id: 'pair', name: 'Pair', sessions: [{ agent: 'claude', title: 'A' }, { agent: 'shell', title: 'B' }], split: true }, change));
  accepts(template({}));
  accepts(manifest => { manifest.contributes = { agents: [{ id: 'aider', name: 'Aider', commands: ['aider'] }], templates: [{ id: 'mine', name: 'Mine', sessions: [{ agent: 'aider', title: 'Aider' }] }] }; });
  rejects(template({ sessions: [] }), 'contributes.templates[0].sessions');
  rejects(template({ sessions: Array(5).fill({ agent: 'shell', title: 'S' }) }), 'contributes.templates[0].sessions');
  rejects(template({ sessions: [{ agent: 'aider', title: 'A' }] }), 'contributes.templates[0].sessions[0].agent', 'an agent from another plugin');
  rejects(template({ sessions: [{ agent: 'shell', title: 'A', input: 'rm -rf /' }] }), 'contributes.templates[0].sessions[0].input');
  rejects(template({ split: 'yes' }), 'contributes.templates[0].split');
});

test('code plugins: main, panels, commands, permissions', () => {
  const code = change => manifest => merge(manifest, { main: 'main.js', panels: [{ id: 'board', title: 'Board', entry: 'panel.html' }], permissions: ['sessions:read', 'notifications'], contributes: { commands: [{ id: 'sync', title: 'Sync' }] } }, change);
  accepts(code({}));
  for (const file of ['../main.js', '/main.js', 'a\\main.js', 'a/../b.js', '', './main.js', 'a//b.js']) {
    rejects(code({ main: file }), 'main', file);
    rejects(code({ panels: [{ id: 'board', title: 'Board', entry: file }] }), 'panels[0].entry', file);
  }
  rejects(code({ panels: [{ id: 'Board', title: 'B', entry: 'p.html' }] }), 'panels[0].id');
  rejects(code({ panels: [{ id: 'a', title: 'A', entry: 'p.html' }, { id: 'a', title: 'B', entry: 'q.html' }] }), 'panels[1].id');
  rejects(code({ panels: [{ id: 'a', title: '', entry: 'p.html' }] }), 'panels[0].title');
  rejects(code({ main: undefined, panels: undefined, permissions: undefined }), 'contributes.commands', 'commands need main');
  rejects(manifest => { manifest.panels = [{ id: 'a', title: 'A', entry: 'p.html' }]; }, 'panels', 'panels need main');
  rejects(manifest => { manifest.permissions = ['notifications']; }, 'permissions', 'permissions need main');
  accepts(code({ permissions: ['sessions:read', 'terminal:read', 'terminal:write', 'workspace:read', 'workspace:write', 'git:read', 'notifications', 'navigate', 'terminal:fill', 'network:api.github.com'] }));
  for (const permission of ['sessions:write', 'network', 'network:', 'network:*.example.com', 'network:example', 'network:https://example.com', 'network:example.com:443', 'network:example.com/path', 'network:Example.com', 'network:127.0.0.1', 5]) {
    rejects(code({ permissions: [permission] }), 'permissions[0]', String(permission));
  }
  rejects(code({ permissions: ['notifications', 'notifications'] }), 'permissions[1]');
  accepts(code({ permissions: Array.from({ length: 8 }, (_, index) => `network:h${index}.example.com`) }));
  rejects(code({ permissions: Array.from({ length: 9 }, (_, index) => `network:h${index}.example.com`) }), 'permissions');
  rejects(code({ permissions: 'notifications' }), 'permissions');
});

test('summarize lists what the install dialog shows', () => {
  const manifest = base();
  Object.assign(manifest, { main: 'main.js', permissions: ['notifications'], contributes: {
    agents: [{ id: 'one', name: 'One', commands: ['one', 'uno'], args: ['--mode', 'two words'] }],
    languageServers: [{ id: 'k', languages: ['kotlin'], commands: ['kls'] }], snippets: [] } });
  assert.deepEqual(summarize(manifest), {
    contributes: { agents: 1, languageServers: 1 }, commands: ['one --mode "two words"', 'uno --mode "two words"', 'kls'],
    code: true, panels: 0, permissions: ['notifications']
  });
});

test('directory: missing manifest, bad JSON, missing files, tag and repository', t => {
  const directory = temporary(t);
  assert.match(validateDirectory(directory).errors[0], /agentterm-plugin\.json: not found/);
  write(directory, { 'agentterm-plugin.json': '{ nope' });
  assert.match(validateDirectory(directory).errors[0], /not valid JSON/);
  write(directory, { 'agentterm-plugin.json': Object.assign(base(), { main: 'main.js', panels: [{ id: 'p', title: 'P', entry: 'ui/panel.html' }] }) });
  assert.deepEqual(validateDirectory(directory).errors, ['main: file "main.js" is not in the package', 'panels[0].entry: file "ui/panel.html" is not in the package']);
  write(directory, { 'main.js': '', 'ui/panel.html': '' });
  assert.deepEqual(validateDirectory(directory).errors, []);
  assert.deepEqual(validateDirectory(directory, { tag: 'v1.2.0', repository: 'Octo/AgentTerm-Kotlin' }).errors, []);
  assert.match(validateDirectory(directory, { tag: 'v1.2.1' }).errors[0], /^version: the tag is "v1.2.1"/);
  assert.match(validateDirectory(directory, { tag: '1.2.0' }).errors[0], /^version:/);
  assert.match(validateDirectory(directory, { repository: 'octo/other' }).errors[0], /^id:/);
});

test('directory: symbolic links are rejected, excluded directories are not looked at', t => {
  const directory = temporary(t);
  write(directory, { 'agentterm-plugin.json': base(), 'real.txt': 'x', 'node_modules/pkg/index.js': 'x', '.git/HEAD': 'x', '.github/workflows/a.yml': 'x', '.env': 'secret', 'sub/.cache/x': 'x' });
  fs.symlinkSync('real.txt', path.join(directory, 'link.txt'));
  fs.symlinkSync('../real.txt', path.join(directory, 'node_modules', 'link'));
  const result = validateDirectory(directory);
  assert.deepEqual(result.errors, ['link.txt: symbolic links are not allowed']);
  assert.deepEqual(result.files.map(file => file.path), ['agentterm-plugin.json', 'real.txt']);
  assert.deepEqual(result.directories, ['sub']);
});

test('directory: a dot file is kept only when the manifest refers to it', t => {
  const directory = temporary(t);
  write(directory, { 'agentterm-plugin.json': Object.assign(base(), { main: '.build/main.js' }), '.build/main.js': '', '.other/x.js': '' });
  assert.deepEqual(collect(directory, { keep: ['.build/main.js'] }).files.map(file => file.path), ['.build/main.js', 'agentterm-plugin.json']);
  assert.deepEqual(validateDirectory(directory).errors, []);
});

test('directory: size limits', t => {
  const directory = temporary(t);
  write(directory, { 'agentterm-plugin.json': JSON.stringify(base()) + ' '.repeat(LIMITS.manifest) });
  assert.deepEqual(validateDirectory(directory).errors, ['agentterm-plugin.json: larger than 256 KiB']);
  write(directory, { 'agentterm-plugin.json': base() });
  const big = path.join(directory, 'big.bin');
  fs.writeFileSync(big, '');
  fs.truncateSync(big, LIMITS.file + 1);               // sparse, nothing is really written
  assert.deepEqual(validateDirectory(directory).errors, ['big.bin: larger than 16 MiB']);
  fs.truncateSync(big, LIMITS.file);
  assert.deepEqual(validateDirectory(directory).errors, []);
  for (let index = 0; index < 4; index += 1) { fs.writeFileSync(big + index, ''); fs.truncateSync(big + index, LIMITS.file); }
  assert.deepEqual(validateDirectory(directory).errors, ['package: files add up to more than 64 MiB']);
  for (let index = 0; index < 4; index += 1) fs.rmSync(big + index);
  fs.rmSync(big);
  for (let index = 0; index < LIMITS.entries; index += 1) fs.writeFileSync(path.join(directory, `f${index}`), '');
  assert.match(validateDirectory(directory).errors[0], /^package: 2001 files and directories/);
});

test('pack is reproducible byte for byte and round-trips through untar', t => {
  const one = temporary(t), two = temporary(t);
  const files = { 'agentterm-plugin.json': Object.assign(base(), { main: 'main.js' }), 'main.js': '// hi\n', 'assets/a/deep.txt': 'x'.repeat(1000), 'assets/empty.txt': '', 'z.bin': crypto.randomBytes(2000) };
  write(one, files);
  // The second copy is created in another order, with other times and modes.
  write(two, Object.fromEntries(Object.entries(files).reverse()));
  fs.utimesSync(path.join(two, 'main.js'), new Date(1e9), new Date(1e9));
  fs.chmodSync(path.join(two, 'main.js'), 0o755);
  fs.mkdirSync(path.join(two, 'node_modules'));
  fs.writeFileSync(path.join(two, '.DS_Store'), 'junk');
  const first = pack(one), again = pack(one), other = pack(two);
  assert.deepEqual(first.errors, []);
  assert.ok(first.archive.equals(again.archive));
  assert.ok(first.archive.equals(other.archive), 'the same files give the same bytes whatever the order, time or mode');
  assert.equal(first.sha256, crypto.createHash('sha256').update(first.archive).digest('hex'));
  assert.equal(first.archive.readUInt32LE(4), 0, 'gzip time is zero');
  const unpacked = untar(first.archive);
  assert.deepEqual([...unpacked.files.keys()], ['agentterm-plugin.json', 'assets/a/deep.txt', 'assets/empty.txt', 'main.js', 'z.bin']);
  assert.deepEqual([...unpacked.directories], ['assets', 'assets/a']);
  assert.ok(unpacked.files.get('z.bin').equals(files['z.bin']));
  assert.equal(unpacked.entries, 7);
});

test('pack refuses an invalid plugin', t => {
  const directory = temporary(t);
  write(directory, { 'agentterm-plugin.json': Object.assign(base(), { version: 'v1' }) });
  assert.match(pack(directory).errors[0], /^version:/);
});

test('the tar headers carry no time, owner or name, and long paths use the prefix field', () => {
  const long = 'd'.repeat(90) + '/' + 'e'.repeat(90) + '/file.txt';
  const archive = tar([{ path: long, data: Buffer.from('hi') }, { path: 'a.txt', data: Buffer.alloc(0) }]);
  assert.equal(archive.length % 512, 0);
  const header = archive.subarray(0, 512);
  assert.equal(header.subarray(0, 5).toString(), 'a.txt');
  assert.equal(header.subarray(100, 107).toString(), '0000644');
  assert.equal(header.subarray(108, 115).toString(), '0000000');
  assert.equal(header.subarray(116, 123).toString(), '0000000');
  assert.equal(header.subarray(136, 147).toString(), '00000000000');
  assert.equal(header.subarray(257, 263).toString(), 'ustar\0');
  assert.ok(header.subarray(265, 329).every(byte => byte === 0), 'no user or group name');
  assert.deepEqual([...untar(gzip(archive)).files.keys()], ['a.txt', long]);
  assert.throws(() => tar([{ path: 'x'.repeat(101), data: Buffer.alloc(0) }]), /too long/);
});

test('the system tar can read the package', { skip: spawnSync('tar', ['--version']).status !== 0 }, t => {
  const directory = temporary(t), output = temporary(t);
  write(directory, { 'agentterm-plugin.json': base(), 'sub/file.txt': 'hello' });
  fs.writeFileSync(path.join(output, 'p.tgz'), pack(directory).archive);
  const listing = execFileSync('tar', ['-tzf', path.join(output, 'p.tgz')], { encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(listing, ['agentterm-plugin.json', 'sub/', 'sub/file.txt']);
});

// A hand-made header, so that entries pack.mjs never writes can be tested.
function raw(name, { type = '0', data = Buffer.alloc(0), link = '' } = {}) {
  const header = Buffer.alloc(512);
  header.write(name, 0);
  header.write('0000644\0', 100); header.write('0000000\0', 108); header.write('0000000\0', 116);
  header.write(data.length.toString(8).padStart(11, '0') + '\0', 124);
  header.write('00000000000\0', 136);
  header.fill(0x20, 148, 156);
  header.write(type, 156); header.write(link, 157); header.write('ustar\0' + '00', 257);
  header.write([...header].reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, '0') + '\0 ', 148);
  return Buffer.concat([header, data, Buffer.alloc((512 - data.length % 512) % 512)]);
}
const archive = (...parts) => zlib.gzipSync(Buffer.concat([...parts, Buffer.alloc(1024)]));

test('untar rejects everything section 4.1 forbids', () => {
  assert.equal(untar(archive(raw('a.txt', { data: Buffer.from('x') }), raw('d/', { type: '5' }))).entries, 2);
  assert.throws(() => untar(archive(raw('link', { type: '2', link: '/etc/passwd' }))), /symbolic link/);
  assert.throws(() => untar(archive(raw('link', { type: '1', link: 'a.txt' }))), /hard link/);
  assert.throws(() => untar(archive(raw('dev', { type: '3' }))), /character device/);
  assert.throws(() => untar(archive(raw('dev', { type: '4' }))), /block device/);
  assert.throws(() => untar(archive(raw('fifo', { type: '6' }))), /FIFO/);
  assert.throws(() => untar(archive(raw('PaxHeader', { type: 'x' }))), /pax/);
  assert.throws(() => untar(archive(raw('/etc/passwd'))), /must not start with/);
  assert.throws(() => untar(archive(raw('a/../../b'))), /must not contain "\.\."/);
  assert.throws(() => untar(archive(raw('a\\b'))), /backslash/);
  assert.throws(() => untar(archive(raw('./a'))), /segments/);
  assert.throws(() => untar(archive(raw('a.txt'), raw('a.txt'))), /appears twice/);
  assert.throws(() => untar(archive(raw('a'), raw('a/b'))), /is a file, not a directory/);
  assert.throws(() => untar(archive(raw('a/b'), raw('a'))), /both a file and a directory/);
  assert.throws(() => untar(zlib.gzipSync(raw('a.txt'))), /no end marker/);
  assert.throws(() => untar(Buffer.from('not gzip')), /not a gzip file/);
  const broken = raw('a.txt'); broken[0] = 0x62;
  assert.throws(() => untar(archive(broken)), /checksum/);
  const small = { ...LIMITS, entries: 2, file: 10, unpacked: 15, packed: 400 };
  assert.throws(() => untar(archive(raw('a'), raw('b'), raw('c')), small), /more than 2 entries/);
  assert.throws(() => untar(archive(raw('a', { data: Buffer.alloc(11) })), small), /larger than 16 MiB/);
  assert.throws(() => untar(archive(raw('a', { data: Buffer.alloc(8) }), raw('b', { data: Buffer.alloc(8) })), small), /more than 64 MiB/);
  assert.throws(() => untar(Buffer.alloc(401), small), /larger than 20 MiB/);
  assert.throws(() => untar(zlib.gzipSync(Buffer.alloc(64 * 1024)), small), /more than 64 MiB/);
});

test('command line: exit codes and output files', t => {
  const directory = temporary(t), output = path.join(directory, 'dist');
  write(directory, { 'agentterm-plugin.json': base() });
  const run = (script, ...args) => spawnSync(process.execPath, [path.join(here, '..', script), ...args], { encoding: 'utf8' });
  assert.equal(run('validate.mjs').status, 2);
  assert.equal(run('validate.mjs', directory).status, 0);
  assert.equal(run('validate.mjs', directory, '--tag', 'v9.9.9').status, 1);
  assert.equal(run('validate.mjs', directory, '--repository', 'octo/agentterm-kotlin').status, 0);
  assert.equal(run('pack.mjs', directory).status, 2);
  assert.equal(run('pack.mjs', directory, directory).status, 2);
  assert.equal(run('pack.mjs', directory, output).status, 0);
  const first = fs.readFileSync(path.join(output, 'agentterm-plugin.tgz'));
  // The output directory is inside the plugin directory here; it is left out, so a second run gives the same bytes.
  assert.equal(run('pack.mjs', directory, output).status, 0);
  assert.ok(first.equals(fs.readFileSync(path.join(output, 'agentterm-plugin.tgz'))));
  const sum = fs.readFileSync(path.join(output, 'agentterm-plugin.tgz.sha256'), 'utf8');
  assert.equal(sum, crypto.createHash('sha256').update(first).digest('hex') + '  agentterm-plugin.tgz\n');
  write(directory, { 'agentterm-plugin.json': Object.assign(base(), { id: 'bad' }) });
  const failed = run('pack.mjs', directory, output);
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /id: is required/);
});

test('every example and the template validate and pack', () => {
  const plugins = [path.join(kit, 'template', 'plugin'), ...fs.readdirSync(path.join(kit, 'examples')).map(name => path.join(kit, 'examples', name, 'plugin'))];
  assert.ok(plugins.length >= 6);
  for (const directory of plugins) {
    const result = pack(directory);
    assert.deepEqual(result.errors, [], directory);
    const manifest = JSON.parse(untar(result.archive).files.get('agentterm-plugin.json').toString());
    assert.equal(manifest.id, result.manifest.id);
  }
});

test('the copies of the tools, schemas, licence and workflows are identical to their sources', () => {
  const result = spawnSync(process.execPath, [path.join(kit, 'tools', 'sync.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
