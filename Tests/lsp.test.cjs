'use strict';
// Language services: the protocol client, opt-in, failure handling and process cleanup.
// A scripted server covers the protocol; servers installed on this machine get one real round each.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Languages, executable, SERVERS } = require('../electron/lsp.cjs');
const { Store } = require('../electron/store.cjs');

const skip = process.platform === 'win32' ? 'POSIX process groups and shell wrappers' : false;
const delay = ms => new Promise(done => setTimeout(done, ms));
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function until(check, label, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await delay(25)) { const value = await check(); if (value) return value; }
  throw Error('Timed out waiting for ' + label);
}
// A project directory, a bin directory holding "fake-lsp", and a log of what the server received.
function bench(t, mode = 'plain', options = {}) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-lsp-')));
  const root = path.join(home, 'project 项目'), bin = path.join(home, 'bin'), log = path.join(home, 'log');
  fs.mkdirSync(root); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'fake-lsp'), '#!/bin/sh\nexec "' + process.execPath + '" "' + path.join(__dirname, 'fixtures/lsp-server.cjs') + '" "$@"\n', { mode: 0o755 });
  const file = path.join(root, 'a b.fake');
  fs.writeFileSync(file, '');
  const state = { on: true, refreshed: [], published: [] };
  const servers = [{ id: 'fake', languages: ['fake'], commands: ['fake-lsp'], args: [mode], options: { hello: 1 } }];
  const languages = new Languages({ enabled: () => state.on, servers, changed: dir => state.refreshed.push(dir),
    published: payload => state.published.push(payload),
    environment: () => ({ ...process.env, PATH: bin + ':/usr/bin:/bin', LSP_LOG: log }), ...options });
  t.after(async () => { await languages.shutdown(); fs.rmSync(home, { recursive: true, force: true }); });
  const received = () => fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
  const ask = (text, extra = {}) => languages.tokens({ root, base: root, file, language: 'fake', text, ...extra });
  // Sends the text as the window does, with its name for the file and its own version of the text.
  let mark = 0;
  const sync = text => ask(text, { name: 'a b.fake', mark: ++mark });
  // Hover or definition on the first occurrence of a word, at a UTF-16 offset as the editor counts.
  const point = (feature, text, word, extra = {}) => {
    const rows = text.split('\n'), line = rows.findIndex(row => row.includes(word));
    return languages[feature]({ root, base: root, file, language: 'fake', line, character: rows[line].indexOf(word) + 1, mark, ...extra });
  };
  const published = count => until(() => state.published.length >= count && state.published[count - 1], 'diagnostics #' + count);
  return { home, root, bin, file, state, languages, received, ask, sync, point, published, uri: pathToFileURL(file).href };
}

test('tokens come back with the server legend; the text is only sent when it changed', { skip }, async t => {
  const b = bench(t);
  const first = await b.ask('alpha Beta\n  p_gamma delta_ro');
  assert.equal(first.state, 'ok');
  assert.deepEqual([first.server, first.types, first.modifiers], ['fake', ['variable', 'class', 'parameter', 'weird'], ['readonly']]);
  assert.deepEqual(first.data, [0, 0, 5, 0, 0, 0, 6, 4, 1, 0, 1, 2, 7, 2, 0, 0, 8, 8, 0, 1]);
  assert.deepEqual((await b.ask()).data, first.data, 'no text: the open document is reused');
  assert.deepEqual((await b.ask('One')).data, [0, 0, 3, 1, 0], 'new text replaces the document');
  const seen = b.received();
  const init = seen.find(m => m.method === 'initialize').params;
  assert.equal(init.rootUri, pathToFileURL(b.root).href);
  assert.ok(init.rootUri.includes('%20') && !init.rootUri.includes(' '), 'the root is a proper file URI: ' + init.rootUri);
  assert.deepEqual(init.workspaceFolders, [{ uri: init.rootUri, name: 'project 项目' }]);
  assert.deepEqual(init.initializationOptions, { hello: 1 });
  assert.equal(init.capabilities.textDocument.semanticTokens.requests.full, true);
  assert.equal(seen.find(m => m.started).cwd, b.root, 'the server runs in the project directory');
  const opened = seen.filter(m => m.method === 'textDocument/didOpen'), changes = seen.filter(m => m.method === 'textDocument/didChange');
  assert.equal(opened.length, 1);
  assert.deepEqual(opened[0].params.textDocument, { uri: b.uri, languageId: 'fake', version: 1, text: 'alpha Beta\n  p_gamma delta_ro' });
  assert.deepEqual(changes.map(m => [m.params.textDocument.version, m.params.contentChanges]), [[2, [{ text: 'One' }]]]);
  assert.equal(seen.filter(m => m.started).length, 1, 'one server process for all requests');
  assert.ok(seen.findIndex(m => m.method === 'initialized') < seen.findIndex(m => m.method === 'textDocument/didOpen'));
});

test('nothing starts until the project opts in; switching off stops the server', { skip }, async t => {
  const b = bench(t);
  b.state.on = false;
  assert.deepEqual(await b.ask('x'), { state: 'off', server: 'fake', installed: true });
  assert.deepEqual(b.received(), [], 'no process was started');
  assert.deepEqual(b.languages.status(b.root), { enabled: false, servers: [{ id: 'fake', languages: ['fake'], installed: true, running: false }] });
  b.state.on = true;
  assert.equal((await b.ask('x')).state, 'ok');
  const pid = b.received().find(m => m.started).started;
  assert.equal(b.languages.status(b.root).servers[0].running, true);
  b.state.on = false;
  await b.languages.disable(b.root);
  await until(() => !alive(pid), 'server exit');
  assert.ok(b.received().some(m => m.method === 'shutdown') && b.received().some(m => m.method === 'exit'), 'asked to leave first');
  assert.equal((await b.ask()).state, 'off');
});

test('other languages, a missing server and a server without semantic tokens are reported, not errors', { skip }, async t => {
  const b = bench(t, 'nolegend');
  assert.deepEqual(await b.languages.tokens({ root: b.root, base: b.root, file: b.file, language: 'plaintext', text: 'x' }), { state: 'none' });
  assert.deepEqual(await b.ask('x'), { state: 'plain', server: 'fake', features: { tokens: false, hover: true, definition: true } });
  await until(() => b.received().some(m => m.method === 'textDocument/didOpen'), 'the document is still opened: the other features need it');
  assert.equal(b.received().some(m => m.method === 'textDocument/semanticTokens/full'), false, 'tokens are not asked of a server without them');
  fs.rmSync(path.join(b.bin, 'fake-lsp'));
  const missing = new Languages({ enabled: () => true, servers: b.languages.servers, environment: () => ({ PATH: b.bin }) });
  assert.deepEqual(await missing.tokens({ root: b.root, base: b.root, file: b.file, language: 'fake', text: 'x' }),
    { state: 'missing', server: 'fake', commands: ['fake-lsp'] });
  assert.equal((await b.ask('x'.repeat(2 * 1024 * 1024 + 1))).state, 'large');
});

test('a document the server no longer has is asked for again; closing releases it', { skip }, async t => {
  const b = bench(t);
  assert.deepEqual(await b.ask(), { state: 'resync', server: 'fake' }, 'no text and not open');
  assert.equal((await b.ask('a')).state, 'ok');
  b.languages.close({ root: b.root, file: b.file });
  await until(() => b.received().some(m => m.method === 'textDocument/didClose'), 'didClose');
  assert.equal((await b.ask()).state, 'resync');
});

test('requests from the server get harmless answers and a refresh reaches the window', { skip }, async t => {
  const b = bench(t, 'asks');
  assert.equal((await b.ask('a')).state, 'ok');
  await until(() => b.received().filter(m => m.id >= 100 && !m.method).length === 3, 'three replies');
  const replies = new Map(b.received().filter(m => m.id >= 100 && !m.method).map(m => [m.id, m]));
  assert.deepEqual(replies.get(100).result, [null, null], 'one null per configuration item');
  assert.equal(replies.get(101).error.code, -32601, 'the client applies no edits');
  assert.equal(replies.get(102).result, null);
  assert.deepEqual(b.state.refreshed, [b.root]);
});

test('a server that keeps exiting is reported and left alone after three attempts', { skip }, async t => {
  const b = bench(t, 'crash');
  const states = [];
  for (let i = 0; i < 4; i++) { const reply = await b.ask('a'); states.push(reply.state); assert.ok(reply.message, 'a reason is given'); await delay(80); }
  assert.deepEqual(states, ['failed', 'failed', 'failed', 'failed']);
  assert.equal(b.received().filter(m => m.started).length, 3, 'no fourth start');
  assert.match((await b.ask('a')).message, /不再重试/);
});

test('an oversized message ends the server instead of being buffered', { skip }, async t => {
  const b = bench(t, 'huge');
  const reply = await b.ask('a');
  assert.equal(reply.state, 'failed');
  const pid = b.received().find(m => m.started).started;
  await until(() => !alive(pid), 'server killed');
});

test('a request the server never answers times out and the next one still works', { skip }, async t => {
  const b = bench(t);
  await b.ask('a');
  const server = [...b.languages.running.values()][0], plain = server.request.bind(server);
  server.request = (method, params) => plain(method, params, 300);
  const slow = await b.ask('SLOW');
  assert.equal(slow.state, 'retry');
  await until(() => b.received().some(m => m.method === '$/cancelRequest'), 'the abandoned request to be cancelled');
  assert.equal((await b.ask('fast')).state, 'ok');
});

test('an idle server stops by itself and shutdown takes its helper processes along', { skip }, async t => {
  const b = bench(t, 'helper', { idle: 150 });
  await b.ask('a');
  const pid = b.received().find(m => m.started).started, helper = b.received().find(m => m.helper).helper;
  assert.ok(alive(pid) && alive(helper));
  await delay(400);
  assert.ok(alive(pid), 'a server with an open document keeps running');
  b.languages.close({ root: b.root, file: b.file });
  await until(() => !alive(pid) && !alive(helper), 'idle stop of server and helper');
  assert.equal(b.languages.running.size, 0);
  assert.equal((await b.ask('a')).state, 'ok', 'the next request starts a new one');
  const again = b.received().filter(m => m.started).at(-1).started;
  await b.languages.shutdown();
  await until(() => !alive(again), 'shutdown');
});

test('worktrees get their own server and share the project switch', { skip }, async t => {
  const b = bench(t);
  const tree = path.join(b.home, 'tree'), other = path.join(tree, 'x.fake');
  fs.mkdirSync(tree); fs.writeFileSync(other, '');
  await b.ask('a');
  assert.equal((await b.languages.tokens({ root: tree, base: b.root, file: other, language: 'fake', text: 'B' })).state, 'ok');
  const started = b.received().filter(m => m.started);
  assert.deepEqual(started.map(m => m.cwd).sort(), [b.root, tree].sort());
  await b.languages.disable(b.root);
  await until(() => started.every(m => !alive(m.started)), 'both servers stop with the project');
});

test('the project switch is stored per project and survives reopening', async t => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-lsp-store-')));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const project = path.join(home, 'p'); fs.mkdirSync(project);
  let store = new Store(home);
  const dir = store.authorize(project);
  assert.equal(store.serves(dir), false, 'off by default');
  assert.equal(store.serve(dir, true), true);
  const stranger = path.join(home, 'elsewhere'); fs.mkdirSync(stranger);
  assert.throws(() => store.serve(stranger, true), /重新选择/, 'only authorised directories');
  assert.equal(store.serves(stranger), false);
  store.close();
  store = new Store(home);
  assert.equal(store.serves(dir), true);
  store.serve(dir, false);
  assert.equal(store.serves(dir), false);
  store.close();
});

test('the client says what it supports and only UTF-16 positions', { skip }, async t => {
  const b = bench(t);
  assert.deepEqual((await b.ask('a')).features, { tokens: true, hover: true, definition: true });
  const offered = b.received().find(m => m.method === 'initialize').params.capabilities;
  assert.deepEqual(offered.general.positionEncodings, ['utf-16']);
  assert.equal(offered.textDocument.publishDiagnostics.versionSupport, true);
  assert.equal(offered.textDocument.publishDiagnostics.relatedInformation, false);
  assert.deepEqual(offered.textDocument.hover.contentFormat, ['markdown', 'plaintext']);
  assert.equal(offered.textDocument.definition.linkSupport, true);
  for (const feature of ['publishDiagnostics', 'hover', 'definition', 'semanticTokens'])
    assert.ok(!offered.textDocument[feature].dynamicRegistration, feature + ' is not registered dynamically');
  for (const absent of ['completion', 'rename', 'references', 'formatting', 'codeAction'])
    assert.equal(offered.textDocument[absent], undefined, absent + ' is not claimed');
});

test('a server that counts positions another way is not used', { skip }, async t => {
  const b = bench(t, 'utf8');
  assert.deepEqual(await b.sync('ERR_x h_markup'), { state: 'unsupported', server: 'fake' });
  assert.equal(b.received().some(m => m.method === 'textDocument/didOpen'), false);
  assert.equal((await b.point('hover', 'ERR_x h_markup', 'h_markup')).state, 'unsupported');
  assert.deepEqual(b.state.published, []);
});

test('diagnostics reach the window with the file name, the text version and four severities', { skip }, async t => {
  const b = bench(t);
  const text = 'ok ERR_one\n中文😀 WARN_two INFO_three\n\tHINT_four';
  await b.sync(text);
  const first = await b.published(1);
  assert.deepEqual({ ...first, items: undefined }, { root: b.root, path: 'a b.fake', server: 'fake', version: 1, late: false, items: undefined });
  assert.deepEqual(first.items, [
    { line: 0, character: 3, endLine: 0, endCharacter: 10, severity: 1, message: 'bad word ERR_one', source: 'fake', code: 'E1', tags: [] },
    // UTF-16 units, as the editor counts: two for the emoji, one for each Chinese character.
    { line: 1, character: 5, endLine: 1, endCharacter: 13, severity: 2, message: 'bad word WARN_two', source: 'fake', code: '7', tags: [] },
    { line: 1, character: 14, endLine: 1, endCharacter: 24, severity: 3, message: 'bad word INFO_three', source: 'fake', code: '7', tags: [] },
    { line: 2, character: 1, endLine: 2, endCharacter: 10, severity: 4, message: 'bad word HINT_four', source: 'fake', code: '7', tags: [1] }
  ]);
  assert.equal(text.split('\n')[1].indexOf('WARN_two'), 5);
  assert.ok(!JSON.stringify(first).includes('passwd'), 'related locations, which name other files, are left out');
  // A fixed text publishes an empty list, which is what clears the markers.
  await b.sync('fine');
  assert.deepEqual({ ...await b.published(2) }, { root: b.root, path: 'a b.fake', server: 'fake', version: 2, late: false, items: [] });
});

test('diagnostics for an older text are marked late, unversioned ones count for the newest', { skip }, async t => {
  const b = bench(t);
  await b.sync('ERR_a OLDVER');
  const old = await b.published(1);
  assert.deepEqual([old.late, old.version, old.items.length], [true, 1, 1], 'the server named a version the client has moved on from');
  await b.sync('ERR_a NOVER');
  const bare = await b.published(2);
  assert.deepEqual([bare.late, bare.version], [false, 2]);
  await b.sync('ERR_a ODDURI');
  const odd = await b.published(3);
  assert.deepEqual([odd.late, odd.version, odd.path], [false, 3, 'a b.fake'], 'the URI is matched by path, however the server spells it');
  // Garbage and documents that are not open are ignored.
  const server = [...b.languages.running.values()][0];
  server.diagnose({ uri: pathToFileURL(path.join(b.root, 'never-opened.fake')).href, diagnostics: [{ range: {}, message: 'x' }] });
  server.diagnose({ uri: 'untitled:1', diagnostics: [] });
  server.diagnose({ uri: b.uri, diagnostics: [{ message: 'no range' }, { range: { start: { line: 0, character: -1 }, end: { line: 0, character: 1 } }, message: 'x' }, null,
    { range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } }, message: 'm'.repeat(5000), severity: 9, source: 5, code: {} }] });
  const cleaned = await b.published(4);
  assert.equal(cleaned.items.length, 1);
  assert.deepEqual([cleaned.items[0].severity, cleaned.items[0].message.length, cleaned.items[0].source, cleaned.items[0].code], [1, 2000, '', '']);
  server.diagnose({ uri: b.uri, diagnostics: Array.from({ length: 900 }, () => ({ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } }, message: 'x' })) });
  assert.equal((await b.published(5)).items.length, 500, 'a flood is cut off');
});

test('diagnostics are cleared when the file is closed and when the server goes away', { skip }, async t => {
  const b = bench(t);
  await b.sync('ERR_a');
  assert.equal((await b.published(1)).items.length, 1);
  b.languages.close({ root: b.root, file: b.file });
  assert.deepEqual(await b.published(2), { root: b.root, path: 'a b.fake', server: 'fake', version: null, late: false, items: [] });
  await b.sync('ERR_a');
  assert.equal((await b.published(3)).items.length, 1);
  b.state.on = false;
  await b.languages.disable(b.root);
  assert.deepEqual(await b.published(4), { root: b.root, path: 'a b.fake', server: 'fake', version: null, late: false, items: [] });
  assert.equal(b.state.published.length, 4);
});

test('a server that only publishes diagnostics is connected and the other features stay off', { skip }, async t => {
  const b = bench(t, 'diagonly');
  const text = 'WARN_x h_markup d_loc';
  assert.deepEqual(await b.sync(text), { state: 'plain', server: 'fake', features: { tokens: false, hover: false, definition: false } });
  assert.deepEqual((await b.published(1)).items.map(item => [item.severity, item.character]), [[2, 0]]);
  assert.deepEqual(await b.point('hover', text, 'h_markup'), { state: 'unsupported' });
  assert.deepEqual(await b.point('definition', text, 'd_loc'), { state: 'unsupported' });
  assert.equal(b.received().some(m => /hover|definition|semanticTokens/.test(m.method || '')), false, 'nothing it did not offer is asked of it');
  assert.equal(b.languages.status(b.root).servers[0].running, true);
});

test('hover returns every shape of contents as plain parts', { skip }, async t => {
  const b = bench(t);
  const text = 'h_markup h_plain h_string\nh_code h_list h_none\n中文😀 h_wide';
  await b.sync(text);
  assert.deepEqual(await b.point('hover', text, 'h_markup'), { state: 'ok',
    parts: [{ kind: 'markdown', value: '**bold** <img src=x onerror=alert(1)> [run](command:evil)' }], range: { line: 0, character: 0, endLine: 0, endCharacter: 8 } });
  assert.deepEqual(await b.point('hover', text, 'h_plain'), { state: 'ok', parts: [{ kind: 'plaintext', value: 'a < b\n*not bold*' }], range: null });
  assert.deepEqual(await b.point('hover', text, 'h_string'), { state: 'ok', parts: [{ kind: 'markdown', value: 'just a *string*' }], range: null }, 'a bare MarkedString is Markdown');
  assert.deepEqual(await b.point('hover', text, 'h_code'), { state: 'ok', parts: [{ kind: 'code', value: 'int x;', language: 'c' }], range: null });
  assert.deepEqual(await b.point('hover', text, 'h_list'), { state: 'ok',
    parts: [{ kind: 'markdown', value: 'first' }, { kind: 'code', value: 'int y;', language: '' }], range: null }, 'a list; a language that is not a plain word is dropped');
  assert.deepEqual(await b.point('hover', text, 'h_none'), { state: 'ok', parts: [], range: null });
  // The position goes out and the range comes back in UTF-16 units, untouched.
  const wide = await b.point('hover', text, 'h_wide');
  assert.deepEqual([wide.parts[0].value, wide.range.character], ['h_wide@2:5', 5]);
  assert.deepEqual(b.received().filter(m => m.method === 'textDocument/hover').at(-1).params, { textDocument: { uri: b.uri }, position: { line: 2, character: 6 } });
});

// The window parses Markdown, and a parser can be made to take long over a long text.
test('hover takes little as Markdown and not much at all', { skip }, async t => {
  const b = bench(t);
  const text = 'h_fits h_over h_huge h_many h_markup';
  await b.sync(text);
  const parts = async word => (await b.point('hover', text, word)).parts;
  assert.deepEqual(await parts('h_fits'), [{ kind: 'markdown', value: '*'.repeat(6000) }], 'up to the limit it is Markdown as before');
  assert.deepEqual(await parts('h_over'), [{ kind: 'code', value: '*'.repeat(6001), language: '' }], 'one character more: shown as written, whole');
  const huge = await parts('h_huge');
  assert.deepEqual(huge.map(part => [part.kind, part.language, part.value.length]), [['code', '', 20000]]);
  assert.equal(huge[0].value, '[a](b)'.repeat(10000).slice(0, 20000));
  // Counted across the parts of one answer: the part that crosses the line and every Markdown part after it.
  // Other kinds do not count against Markdown, only against the whole.
  assert.deepEqual((await parts('h_many')).map(part => [part.kind, part.language, part.value.length]),
    [['markdown', undefined, 4000], ['markdown', undefined, 2000], ['code', '', 5], ['code', 'c', 3000], ['code', '', 1], ['plaintext', undefined, 10994]]);
  // Nothing carries over to the next answer.
  assert.equal((await parts('h_markup'))[0].kind, 'markdown');
  assert.equal((await parts('h_fits'))[0].kind, 'markdown');
});

test('hover and definition never start a server, wait for the current text, and only the newest is kept', { skip }, async t => {
  const b = bench(t);
  const text = 'h_slow h_plain d_loc';
  assert.deepEqual(await b.point('hover', text, 'h_plain'), { state: 'none' });
  assert.deepEqual(b.received(), [], 'no process was started by a hover');
  await b.sync(text);
  assert.deepEqual(await b.point('hover', text, 'h_plain', { mark: 99 }), { state: 'stale' }, 'the server has another text than the editor');
  assert.deepEqual(await b.point('definition', text, 'd_loc', { mark: 99 }), { state: 'stale' });
  assert.equal((await b.point('hover', text, 'h_plain', { line: -1 })).state, 'none');
  // A pointer moving on: the unanswered hover is cancelled on the server and does not hold up the next.
  const slow = b.point('hover', text, 'h_slow'), next = b.point('hover', text, 'h_plain');
  assert.equal((await slow).state, 'cancelled');
  assert.equal((await next).state, 'ok');
  const asked = b.received().filter(m => m.method === 'textDocument/hover');
  assert.deepEqual(b.received().filter(m => m.method === '$/cancelRequest').map(m => m.params.id), [asked[0].id]);
  // A definition in flight is not disturbed by a hover.
  const [where, over] = await Promise.all([b.point('definition', text, 'd_loc'), b.point('hover', text, 'h_plain')]);
  assert.deepEqual([where.state, over.state], ['ok', 'ok']);
  // A server that never answers gives up after a while instead of leaving the request open.
  const server = [...b.languages.running.values()][0], plain = server.request.bind(server);
  server.request = (method, params) => plain(method, params, 300);
  assert.equal((await b.point('hover', text, 'h_slow')).state, 'failed');
  assert.equal((await b.point('hover', text, 'h_plain')).state, 'ok');
  b.state.on = false;
  assert.deepEqual(await b.point('hover', text, 'h_plain'), { state: 'off' });
});

test('definitions inside the project become relative paths, anything else only a name', { skip }, async t => {
  const b = bench(t);
  fs.mkdirSync(path.join(b.root, 'lib')); fs.writeFileSync(path.join(b.root, 'lib', 'other file.fake'), 'x');
  fs.mkdirSync(path.join(b.home, 'outside')); fs.writeFileSync(path.join(b.home, 'outside', 'std.h'), 'secret');
  fs.symlinkSync(path.join(b.home, 'outside', 'std.h'), path.join(b.root, 'alias.fake'));
  const text = 'd_loc d_list d_link\nd_out d_jar d_alias\n中文😀 d_none d_empty';
  await b.sync(text);
  assert.deepEqual(await b.point('definition', text, 'd_loc'), { state: 'ok', targets: [{ path: 'a b.fake', line: 0, character: 2 }] }, 'a single Location');
  assert.deepEqual(await b.point('definition', text, 'd_list'), { state: 'ok',
    targets: [{ path: 'lib/other file.fake', line: 4, character: 1 }, { path: 'a b.fake', line: 1, character: 0 }] }, 'a list of Locations');
  assert.deepEqual(await b.point('definition', text, 'd_link'), { state: 'ok', targets: [{ path: 'lib/other file.fake', line: 2, character: 3 }] },
    'a LocationLink points at the name, not at the whole declaration');
  const out = await b.point('definition', text, 'd_out');
  assert.deepEqual(out, { state: 'ok', targets: [{ outside: true, name: 'std.h' }, { path: 'a b.fake', line: 3, character: 1 }] });
  assert.ok(!JSON.stringify(out).includes(b.home), 'no path outside the project reaches the window');
  assert.deepEqual(await b.point('definition', text, 'd_jar'), { state: 'ok', targets: [{ outside: true, name: 'A.class' }] }, 'not a file at all');
  assert.deepEqual(await b.point('definition', text, 'd_alias'), { state: 'ok', targets: [{ outside: true, name: 'std.h' }] }, 'a link out of the project is followed before judging');
  assert.deepEqual(await b.point('definition', text, 'd_none'), { state: 'ok', targets: [] });
  assert.deepEqual(await b.point('definition', text, 'd_empty'), { state: 'ok', targets: [] });
  assert.deepEqual(b.received().filter(m => m.method === 'textDocument/definition').at(-2).params.position, { line: 2, character: 6 });
});

// One real round per server that is installed here. Nothing is downloaded and no project is built.
const samples = {
  clangd: ['a.c', 'c', 'struct P{int x;};\nstatic int add(int a,int b){int s=a+b;return s;}\nint main(void){struct P p={1};return add(p.x,2);}\n', ['parameter', 'function']],
  gopls: ['main.go', 'go', 'package main\n\ntype P struct{ X int }\n\nfunc add(a, b int) int { s := a + b; return s }\n\nfunc main() { p := P{1}; _ = add(p.X, 2) }\n', ['parameter', 'function']],
  'sourcekit-lsp': ['a.swift', 'swift', 'struct P { let x: Int }\nfunc add(_ a: Int, _ b: Int) -> Int { let s = a + b; return s }\nlet p = P(x: 1)\nprint(add(p.x, 2))\n', ['struct', 'function']]
};
for (const [id, [name, language, text, expected]] of Object.entries(samples)) {
  const spec = SERVERS.find(item => item.id === id), env = require('../electron/terminal.cjs').environment();
  const installed = executable(spec.commands, env, [os.homedir() + '/go/bin']);
  test('real ' + id + ' colours a small file', { skip: skip || (installed ? false : id + ' is not installed'), timeout: 90000 }, async t => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-lsp-real-')));
    const languages = new Languages({ enabled: () => true, environment: () => env });
    t.after(async () => { await languages.shutdown(); fs.rmSync(root, { recursive: true, force: true }); });
    if (id === 'gopls') fs.writeFileSync(path.join(root, 'go.mod'), 'module probe\n\ngo 1.21\n');
    const file = path.join(root, name);
    fs.writeFileSync(file, text);
    let reply, sent = false;
    await until(async () => {
      reply = await languages.tokens({ root, base: root, file, language, text: sent ? undefined : text });
      sent = true;
      return reply.state === 'ok' && reply.data.length > 0;
    }, id + ' tokens: ' + JSON.stringify(reply), 60000);
    const used = new Set();
    for (let n = 3; n < reply.data.length; n += 5) used.add(reply.types[reply.data[n]]);
    for (const type of expected) assert.ok(used.has(type), id + ' reports ' + type + ': ' + [...used]);
    t.diagnostic(id + ': ' + reply.data.length / 5 + ' tokens, types ' + [...used].join(', '));
  });
}

// Diagnostics, hover and definition against the same servers. Every sample has Chinese text and an
// emoji before the names that are looked up, on the same line: the columns only come out right when
// client and server both count in UTF-16. [file, language, text, word to look up, its definition,
// a name from the toolchain, project files].
const probes = {
  clangd: ['b.c', 'c', '#include <stddef.h>\nstatic int add(int a, int b) { return a + b; }\nint main(void) { const char *s = "中文😀"; size_t n = 0; int r = add(1, 2); return r + undefined_name + (int)n + !s; }\n',
    'undefined_name', { path: 'b.c', line: 1, character: 11 }, 'size_t', {}],
  gopls: ['main.go', 'go', 'package main\n\nimport "fmt"\n\nfunc add(a, b int) int { return a + b }\n\nfunc main() { s := "中文😀"; fmt.Println(s, add(1, 2), undefinedName) }\n',
    'undefinedName', { path: 'main.go', line: 4, character: 5 }, 'Println', { 'go.mod': 'module probe\n\ngo 1.21\n' }],
  'sourcekit-lsp': ['a.swift', 'swift', 'func add(_ a: Int, _ b: Int) -> Int { return a + b }\nlet s = "中文😀"; let n = add(1, 2) + undefinedName\nprint(s, n)\n',
    'undefinedName', { path: 'a.swift', line: 0, character: 5 }, '', {}]
};
for (const [id, [name, language, text, unknown, defined, foreign, extra]] of Object.entries(probes)) {
  const spec = SERVERS.find(item => item.id === id), env = require('../electron/terminal.cjs').environment();
  const installed = executable(spec.commands, env, [os.homedir() + '/go/bin']);
  test('real ' + id + ' reports a diagnostic, a hover and a definition', { skip: skip || (installed ? false : id + ' is not installed'), timeout: 120000 }, async t => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-lsp-real-')));
    const published = [];
    const languages = new Languages({ enabled: () => true, environment: () => env, published: payload => published.push(payload) });
    t.after(async () => { await languages.shutdown(); fs.rmSync(root, { recursive: true, force: true }); });
    for (const [file, content] of Object.entries(extra)) fs.writeFileSync(path.join(root, file), content);
    const file = path.join(root, name), rows = text.split('\n');
    fs.writeFileSync(file, text);
    const where = word => { const line = rows.findLastIndex(row => row.includes(word)); return { line, character: rows[line].indexOf(word) }; };
    const args = { root, base: root, file, language, mark: 1 };
    let reply = await languages.tokens({ ...args, text, name });
    assert.ok(['ok', 'plain', 'empty', 'retry'].includes(reply.state), JSON.stringify(reply));
    t.diagnostic(id + ' offers ' + JSON.stringify(reply.features));
    const at = where(unknown);
    const found = await until(() => published.flatMap(p => p.late ? [] : p.items).find(item => item.line === at.line && item.severity === 1),
      id + ' diagnostics: ' + JSON.stringify(published), 60000);
    assert.deepEqual([found.character, found.endCharacter], [at.character, at.character + unknown.length], 'the range is the unknown name: ' + JSON.stringify(found));
    assert.deepEqual([published.at(-1).path, published.at(-1).version], [name, 1]);
    t.diagnostic(id + ' diagnostic: ' + JSON.stringify(found));
    const call = { ...where('add(1'), character: where('add(1').character + 1 };
    const hover = await until(async () => { reply = await languages.hover({ ...args, ...call }); return reply.state === 'ok' && reply.parts.length && reply; },
      id + ' hover: ' + JSON.stringify(reply), 60000);
    assert.match(hover.parts.map(part => part.value).join('\n'), /add/);
    t.diagnostic(id + ' hover: ' + JSON.stringify(hover).slice(0, 300));
    const target = await until(async () => { reply = await languages.definition({ ...args, ...call }); return reply.state === 'ok' && reply.targets.length && reply; },
      id + ' definition: ' + JSON.stringify(reply), 60000);
    assert.deepEqual(target.targets, [defined]);
    if (foreign) {
      const away = await until(async () => { reply = await languages.definition({ ...args, ...where(foreign), character: where(foreign).character + 1 }); return reply.state === 'ok' && reply.targets.length && reply; },
        id + ' definition outside the project: ' + JSON.stringify(reply), 60000);
      assert.ok(away.targets.every(item => item.outside && item.name && !item.path), 'the toolchain is outside the project: ' + JSON.stringify(away));
      t.diagnostic(id + ' outside: ' + JSON.stringify(away.targets));
    }
    await languages.close({ root, file });
    assert.deepEqual(published.at(-1), { root, path: name, server: id, version: null, late: false, items: [] }, 'closing clears');
  });
}
