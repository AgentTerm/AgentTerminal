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
  const state = { on: true, refreshed: [] };
  const servers = [{ id: 'fake', languages: ['fake'], commands: ['fake-lsp'], args: [mode], options: { hello: 1 } }];
  const languages = new Languages({ enabled: () => state.on, servers, changed: dir => state.refreshed.push(dir),
    environment: () => ({ ...process.env, PATH: bin + ':/usr/bin:/bin', LSP_LOG: log }), ...options });
  t.after(async () => { await languages.shutdown(); fs.rmSync(home, { recursive: true, force: true }); });
  const received = () => fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
  const ask = (text, extra = {}) => languages.tokens({ root, base: root, file, language: 'fake', text, ...extra });
  return { home, root, bin, file, state, languages, received, ask, uri: pathToFileURL(file).href };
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
  assert.deepEqual(await b.ask('x'), { state: 'unsupported', server: 'fake' });
  assert.equal(b.received().some(m => m.method === 'textDocument/didOpen'), false, 'no document is sent to a server that cannot colour it');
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
