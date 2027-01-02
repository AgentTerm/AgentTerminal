'use strict';
// The backends the plugin hosts are given (electron/plugins/wire.cjs), with the application
// around them replaced by doubles: what a plugin is told about sessions, how text reaches a
// terminal, where a clicked notification leads, and what a navigation sends to the window.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { LIMITS } = require('../electron/plugins/host.cjs');
const { wire, observe, head, below } = require('../electron/plugins/wire.cjs');

const A = '11111111-2222-3333-4444-555555555555', B = '22222222-2222-3333-4444-555555555555', GONE = '33333333-2222-3333-4444-555555555555';
const base64 = text => Buffer.from(text).toString('base64');
const track = () => ({ paste: false, cwd: '', carry: '', replaying: false });

function world(t) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-wire-')));
  t.after(() => { world.wired?.shutdown(); fs.rmSync(home, { recursive: true, force: true }); });
  const repo = path.join(home, 'repo'), tree = path.join(home, 'tree');
  fs.mkdirSync(path.join(repo, '.git', 'worktrees', 'tree'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'src', 'lib'), { recursive: true });
  fs.mkdirSync(tree);
  fs.writeFileSync(path.join(repo, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  fs.writeFileSync(path.join(repo, '.git', 'worktrees', 'tree', 'HEAD'), 'ref: refs/heads/feature/x\n');
  fs.writeFileSync(path.join(tree, '.git'), 'gitdir: ' + path.join(repo, '.git', 'worktrees', 'tree') + '\n');
  // As `git worktree add` leaves it: the repository names the worktree's .git file in return.
  fs.writeFileSync(path.join(repo, '.git', 'worktrees', 'tree', 'gitdir'), path.join(tree, '.git') + '\n');
  const rows = [
    { id: A, base: repo, project: repo, agent: 'shell', title: 'Shell', created: 1600000000000 },
    { id: B, base: repo, project: tree, agent: 'claude', title: 'Agent', created: 0 }
  ];
  const sent = [], inputs = [], shown = [];
  const win = { show() { shown.push('show'); }, focus() { shown.push('focus'); }, webContents: { send: (...args) => sent.push(args) } };
  const electron = { ipcMain: { handle() {}, removeHandler() {} }, session: { defaultSession: { protocol: { handle() {} } } },
    Notification: { isSupported: () => false }, dialog: {}, shell: {} };
  const store = { load: () => ({ sessions: rows }), session: id => rows.find(row => row.id === id), directory: dir => dir,
    plugins: () => [] };
  const installed = { id: 'octo/demo', enabled: true, granted: ['sessions:read', 'notifications'], manifest: { name: 'Demo' } };
  const plugins = { on() {}, get: id => id === 'octo/demo' ? installed : undefined, active: () => [], version: '0.3.0' };
  const sessions = { links: new Map(), call: async (op, args) => { inputs.push([op, args]); return true; } };
  const watcher = { states: new Map() };
  const wired = world.wired = wire({ electron, home, store, plugins, sessions, watcher, queued: async () => ({}), resolveFile: async () => ({}),
    window: () => world.closed ? null : win, quiet: true, fetch: async () => { throw Error('offline'); } });
  world.closed = false;
  return { home, repo, tree, rows, sent, inputs, shown, sessions, watcher, wired, installed, backends: wired.hosts.api.backends,
    typed: () => Buffer.concat(inputs.map(([, args]) => Buffer.from(args.data, 'base64'))).toString('utf8') };
}

test('output: bracketed paste mode and the shell directory are followed across packets', () => {
  const t = track();
  observe(t, 'plain text');
  assert.deepEqual([t.paste, t.carry], [false, '']);
  observe(t, 'a\x1b[?2004hb');
  assert.equal(t.paste, true);
  observe(t, '\x1b[?25l\x1b[?2026h\x1b[0m');
  assert.equal(t.paste, true, 'other modes change nothing');
  observe(t, '\x1b[?2004l');
  assert.equal(t.paste, false);
  observe(t, '\x1b[?1;2004;25h');
  assert.equal(t.paste, true, 'several modes in one sequence');
  observe(t, 'x\x1bc');
  assert.equal(t.paste, false, 'a reset turns it off');
  // A sequence cut anywhere by a packet boundary is still read, and read once in order.
  for (const sequence of ['\x1b[?2004h', '\x1b[?2004l', '\x1b[?2004h']) {
    for (let at = 1; at < sequence.length; at++) {
      const cut = track();
      cut.paste = !sequence.endsWith('h');
      observe(cut, 'before' + sequence.slice(0, at));
      observe(cut, sequence.slice(at) + 'after');
      assert.equal(cut.paste, sequence.endsWith('h'), JSON.stringify([sequence, at]));
    }
  }
  const order = track();
  observe(order, '\x1b[?2004h\x1b[?2004l\x1b[?20');
  observe(order, '04h\x1b[?2004l');
  assert.equal(order.paste, false, 'the last word counts');
  // Text that only looks like the sequence is not one.
  for (const fake of ['[?2004h', '\x1b[2004h', '\x1b[?12004h', '\x1b[?2004 h', '\x1b]0;\x1b[?2004']) { const f = track(); observe(f, fake); assert.equal(f.paste, false, JSON.stringify(fake)); }

  const host = os.hostname();
  observe(t, '\x1b]7;file://' + host + '/work/repo/src\x07');
  assert.equal(t.cwd, '/work/repo/src');
  observe(t, '\x1b]7;file://localhost/work/repo/src/a%20b\x1b');
  observe(t, '\\tail');
  assert.equal(t.cwd, '/work/repo/src/a b', 'the terminator may be cut in two');
  for (const bad of ['file://elsewhere.example/etc', 'file:///work/../etc', 'https://x/y', '/work/repo', 'file:///a\x01b'])
    observe(t, '\x1b]7;' + bad + '\x07');
  assert.equal(t.cwd, '/work/repo/src/a b', 'another machine, a path with .. or anything else is ignored');
  const long = track();
  observe(long, '\x1b]7;file:///' + 'a'.repeat(9000));
  assert.equal(long.carry, '', 'an endless sequence is not kept');
});

test('the branch is read from HEAD without running Git', async t => {
  const w = world(t);
  assert.equal(await head(w.repo), 'main');
  assert.equal(await head(path.join(w.repo, 'src', 'lib')), 'main', 'from a directory inside the repository');
  assert.equal(await head(w.tree), 'feature/x', 'a worktree has its own HEAD');
  fs.writeFileSync(path.join(w.repo, '.git', 'HEAD'), '0123456789abcdef0123456789abcdef01234567\n');
  assert.equal(await head(w.repo), '', 'a detached HEAD has no branch');
  for (const odd of ['ref: refs/heads/a b\n', 'ref: refs/tags/v1\n', 'ref: refs/heads/\n', 'ref: refs/heads/x\nref: refs/heads/y\n', ''])
    { fs.writeFileSync(path.join(w.repo, '.git', 'HEAD'), odd); assert.equal(await head(w.repo), '', JSON.stringify(odd)); }
  fs.writeFileSync(path.join(w.tree, '.git'), 'not a pointer\n');
  assert.equal(await head(w.tree), '');
  assert.equal(await head(path.join(w.home, 'missing', 'dir')), '');
});

// A plugin that may read sessions is told their branch. A project directory is whatever was cloned
// or unpacked there, so nothing in it may point the read at another repository or hold it up.
test('a worktree is believed only when the repository names it in return', async t => {
  const w = world(t), inner = path.join(w.repo, '.git', 'worktrees', 'tree'), file = path.join(w.tree, '.git');
  assert.equal(await head(w.tree), 'feature/x');
  fs.mkdirSync(path.join(w.tree, 'src'));
  assert.equal(await head(path.join(w.tree, 'src')), 'feature/x', 'from a directory inside the worktree');
  // Another repository on the disk, named by a .git file that it knows nothing about.
  const other = path.join(w.home, 'other'), planted = path.join(w.home, 'planted');
  fs.mkdirSync(path.join(other, '.git'), { recursive: true });
  fs.writeFileSync(path.join(other, '.git', 'HEAD'), 'ref: refs/heads/secret-customer\n');
  fs.mkdirSync(planted);
  for (const target of [path.join(other, '.git'), inner, path.relative(planted, path.join(other, '.git')), path.relative(planted, inner)]) {
    fs.writeFileSync(path.join(planted, '.git'), 'gitdir: ' + target + '\n');
    assert.equal(await head(planted), '', target);
  }
  assert.equal(await head(other), 'secret-customer', 'the repository itself still answers for itself');
  // The way back is missing, empty, names another place, or is not a regular file.
  const back = path.join(inner, 'gitdir');
  for (const text of ['', '\n', path.join(planted, '.git') + '\n', w.tree + '\n', 'nowhere/.git\n']) {
    fs.writeFileSync(back, text);
    assert.equal(await head(w.tree), '', JSON.stringify(text));
  }
  fs.rmSync(back);
  assert.equal(await head(w.tree), '', 'no way back');
  fs.mkdirSync(back);
  assert.equal(await head(w.tree), '', 'a directory in its place');
  fs.rmdirSync(back);
  // Git may write either path relative: the .git file to its own directory, the way back to the one it is in.
  fs.writeFileSync(back, path.relative(inner, file) + '\n');
  fs.writeFileSync(file, 'gitdir: ' + path.relative(w.tree, inner) + '\n');
  assert.equal(await head(w.tree), 'feature/x', 'relative paths');
  fs.writeFileSync(back, file + '\r\n');
  assert.equal(await head(w.tree), 'feature/x');
});

test('a worktree made by Git itself is read', { skip: (() => { try { execFileSync('git', ['--version'], { stdio: 'ignore' }); return false; } catch { return 'git is not installed'; } })() }, async t => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-wire-git-')));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull, GIT_CONFIG_NOSYSTEM: '1' };
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, env, stdio: 'pipe' });
  const repo = path.join(home, 'repo'), tree = path.join(home, 'tree');
  fs.mkdirSync(repo);
  git(repo, 'init', '-q');
  git(repo, 'checkout', '-q', '-b', 'main');
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'init');
  git(repo, 'worktree', 'add', '-q', '-b', 'feature/real', tree);
  assert.equal(await head(repo), 'main');
  assert.equal(await head(tree), 'feature/real');
  fs.mkdirSync(path.join(tree, 'deep', 'er'), { recursive: true });
  assert.equal(await head(path.join(tree, 'deep', 'er')), 'feature/real');
  git(tree, 'checkout', '-q', '--detach');
  assert.equal(await head(tree), '', 'detached');
  // The same files, copied to where Git did not put them, say nothing.
  const copy = path.join(home, 'copy');
  fs.mkdirSync(copy);
  fs.copyFileSync(path.join(tree, '.git'), path.join(copy, '.git'));
  git(tree, 'checkout', '-q', 'feature/real');
  assert.equal(await head(tree), 'feature/real');
  assert.equal(await head(copy), '', 'the repository names the real worktree, not the copy');
});

test('HEAD and the worktree pointer are read only as regular files, never through a link', { skip: process.platform === 'win32' && 'needs symbolic links' }, async t => {
  const w = world(t), file = path.join(w.repo, '.git', 'HEAD'), elsewhere = path.join(w.home, 'elsewhere');
  fs.writeFileSync(elsewhere, 'ref: refs/heads/linked\n');
  fs.rmSync(file);
  fs.symlinkSync(elsewhere, file);
  assert.equal(await head(w.repo), '', 'a linked HEAD');
  fs.rmSync(file);
  fs.mkdirSync(file);
  assert.equal(await head(w.repo), '', 'a directory named HEAD');
  fs.rmdirSync(file);
  fs.writeFileSync(file, 'ref: refs/heads/main\n');
  assert.equal(await head(w.repo), 'main');
  // The worktree's HEAD, its pointer and the way back, each replaced by a link to the same words.
  const inner = path.join(w.repo, '.git', 'worktrees', 'tree');
  for (const target of [path.join(inner, 'HEAD'), path.join(inner, 'gitdir'), path.join(w.tree, '.git')]) {
    const kept = target + '.kept';
    fs.renameSync(target, kept);
    fs.symlinkSync(kept, target);
    assert.equal(await head(w.tree), '', path.basename(target) + ' as a link');
    fs.rmSync(target);
    fs.renameSync(kept, target);
    assert.equal(await head(w.tree), 'feature/x');
  }
});

test('a pipe where HEAD should be holds nothing up', { skip: process.platform === 'win32' && 'no mkfifo' }, async t => {
  const w = world(t), inner = path.join(w.repo, '.git', 'worktrees', 'tree');
  const fifo = file => { fs.rmSync(file, { force: true }); execFileSync('mkfifo', [file]); };
  // Nothing ever writes to these: a blocking open would never return and the test would time out.
  const quick = async (dir, label) => {
    const result = await Promise.race([head(dir), new Promise(done => setTimeout(done, 3000, 'hung').unref())]);
    assert.equal(result, '', label);
  };
  fifo(path.join(w.repo, '.git', 'HEAD'));
  await quick(w.repo, 'HEAD');
  await quick(path.join(w.repo, 'src', 'lib'), 'HEAD, from below');
  for (const name of ['HEAD', 'gitdir']) {
    const file = path.join(inner, name), text = fs.readFileSync(file);
    fifo(file);
    await quick(w.tree, 'worktree ' + name);
    fs.rmSync(file);
    fs.writeFileSync(file, text);
  }
  assert.equal(await head(w.tree), 'feature/x');
  fifo(path.join(w.tree, '.git'));
  await quick(w.tree, 'the .git file');
  // The listing plugins get goes the same way.
  const [a, b] = await Promise.race([w.backends.sessions.list(), new Promise(done => setTimeout(done, 3000, []).unref())]);
  assert.deepEqual([a?.branch, b?.branch], ['', '']);
});

test('a directory is only ever given as a path below the project', () => {
  const root = path.join(path.sep, 'work', 'repo');
  assert.equal(below(root, path.join(root, 'src', 'lib')), 'src/lib');
  assert.equal(below(root, root), '');
  for (const outside of [path.join(path.sep, 'work'), path.join(path.sep, 'work', 'repo2'), path.join(path.sep, 'etc'), path.sep, 'src', '', null, 5, undefined])
    assert.equal(below(root, outside), '', String(outside));
});

test('sessions: branch, worktree, directory and the time the state began', async t => {
  const w = world(t), list = () => w.backends.sessions.list();
  const started = Date.now();
  let [a, b] = await list();
  assert.deepEqual({ ...a, since: 0 }, { id: A, title: 'Shell', agent: 'shell', status: 'stopped', project: 'repo', branch: 'main', worktree: false,
    since: 0, created: 1600000000000, cwd: '' });
  assert.deepEqual([b.branch, b.worktree, b.project, b.created, b.cwd], ['feature/x', true, 'repo', 0, '']);
  assert.ok(a.since >= started && a.since <= Date.now(), 'first seen now');
  assert.doesNotMatch(JSON.stringify([a, b]), new RegExp(w.home.replace(/[\\/]/g, '.')), 'no absolute path');

  // The same state keeps its time; a new one starts counting, from the worker's clock when it has one.
  const first = a.since;
  await new Promise(done => setTimeout(done, 15));
  assert.equal((await list())[0].since, first);
  w.watcher.states.set(B, { state: 'working', since: 1700000000000, unread: false });
  w.wired.changed();
  assert.deepEqual([(await list())[1].status, (await list())[1].since], ['working', 1700000000000]);
  // The worker's clock also restarts when a finished turn is read. The state is the same, so the time is too.
  w.watcher.states.set(B, { state: 'input', since: 1700000005000, unread: true });
  w.wired.changed();
  w.watcher.states.set(B, { state: 'input', since: 1700000009000, unread: false });
  w.wired.changed();
  assert.deepEqual([(await list())[1].status, (await list())[1].since], ['input', 1700000005000]);
  // A worker that answers is running even when this window is not attached to it.
  w.watcher.states.set(A, { state: '', since: 0 });
  assert.equal((await list())[0].status, 'running');
  assert.ok((await list())[0].since >= first + 15);

  // The shell says where it is; only a place inside the session's own directory is passed on.
  const osc = dir => ({ data: base64('\x1b]7;file://' + os.hostname() + dir + '\x07') });
  w.wired.output(A, osc(path.join(w.repo, 'src', 'lib')));
  assert.equal((await list())[0].cwd, 'src/lib');
  w.wired.output(A, osc(w.home));
  assert.equal((await list())[0].cwd, '');
  w.wired.output(A, { shell: { cwd: path.join(w.repo, 'src') } });
  assert.equal((await list())[0].cwd, 'src', 'a snapshot brings the directory along');
  w.wired.output(A, { exit: 0 });
  assert.equal((await list())[0].cwd, '');

  // Listeners hear about a new branch, and about nothing when nothing changed.
  let heard = 0;
  const stop = w.backends.sessions.subscribe(() => { heard++; });
  w.wired.changed();
  assert.equal(heard, 1);
  stop();
  w.wired.changed();
  assert.equal(heard, 1);
  fs.writeFileSync(path.join(w.repo, '.git', 'HEAD'), 'ref: refs/heads/next\n');
  await new Promise(done => setTimeout(done, 2100));
  assert.equal((await list())[0].branch, 'next', 'a listing is at most two seconds behind');
});

test('fill: only as a bracketed paste, only where the program asked for one', async t => {
  const w = world(t), { fill, send } = w.backends.terminal;
  const refused = async (id, text, pattern) => { await assert.rejects(async () => fill(id, text), pattern); assert.deepEqual(w.inputs, []); };
  await refused(GONE, 'x', /没有这个会话/);
  await refused(A, 'x', /没有在运行/);
  w.sessions.links.set(A, { token: 'tok' });
  await refused(A, 'x', /括号粘贴/);
  w.wired.output(A, { data: base64('$ \x1b[?2004h') });
  // A question takes single keys, so anything put there could answer it.
  w.watcher.states.set(A, { state: 'approval', since: 1 });
  await refused(A, '1', /正在等待你的审批，不能填入文字/);
  await refused(A, 'a longer text\nof two lines', /正在等待你的审批/);
  // A notice may only mean that a turn ended, and the text arrives as a paste: it is let through.
  for (const state of ['working', 'input', 'attention', '']) {
    w.watcher.states.set(A, { state, since: 1 });
    assert.equal(await fill(A, 'x'), true, state);
  }
  w.inputs.length = 0;
  w.watcher.states.set(A, { state: 'input', since: 1 });
  assert.equal(await fill(A, 'echo one\necho two'), true);
  assert.equal(w.typed(), '\x1b[200~echo one\recho two\x1b[201~');
  assert.deepEqual(w.inputs[0], ['input', { id: A, token: 'tok', data: base64('\x1b[200~echo one\recho two\x1b[201~') }]);
  w.inputs.length = 0;
  // The program stopped asking: what was true a moment ago no longer is.
  w.wired.output(A, { data: base64('\x1b[?2004l') });
  await refused(A, 'x', /括号粘贴/);
  // A snapshot replaces what was known; its parts are one snapshot.
  w.wired.output(A, { data: base64('\x1b[?2004h') });
  w.wired.output(A, { replay: base64('old screen') });
  await refused(A, 'x', /括号粘贴/);
  w.wired.output(A, { replay: base64('screen\x1b[?2004h') });
  w.wired.output(A, { replay: base64('\x1b[3;1H') });
  w.wired.output(A, { ready: true });
  assert.equal(await fill(A, 'ok'), true);
  w.inputs.length = 0;
  w.wired.output(A, { exit: 0 });
  await refused(A, 'x', /括号粘贴/);

  // terminal.send types the text itself, in packets the worker accepts.
  assert.equal(await send(A, 'ls -la\n'), true);
  assert.equal(w.typed(), 'ls -la\n');
  w.inputs.length = 0;
  const big = 'a' + '中'.repeat(40000);
  await send(A, big);
  assert.ok(w.inputs.length > 1 && w.inputs.every(([, args]) => args.data.length <= 131072));
  assert.equal(w.typed(), big);
  for (const [, args] of w.inputs) assert.doesNotMatch(Buffer.from(args.data, 'base64').toString('utf8'), /\ufffd/, 'no packet ends inside a character');
  // The longest text that can be filled travels as one packet, so its paste is never interleaved.
  w.inputs.length = 0;
  w.sessions.links.set(A, { token: 'tok' });
  w.wired.output(A, { data: base64('\x1b[?2004h') });
  await fill(A, '中'.repeat(LIMITS.fill));
  assert.equal(w.inputs.length, 1);
  w.sessions.links.delete(A);
  await assert.rejects(async () => send(A, 'x'), /没有在运行/);
});

test('a clicked notification shows the named session only while that is still allowed', t => {
  const w = world(t);
  global.pluginNotes = [];
  t.after(() => { delete global.pluginNotes; });
  const click = session => { w.sent.length = 0; w.shown.length = 0; w.backends.notify('octo/demo', 'Done', 'body', session); global.pluginNotes.at(-1).click(); };
  click(A);
  assert.deepEqual([w.shown, w.sent], [['show', 'focus'], [['menu', 'select:' + A]]]);
  assert.deepEqual({ ...global.pluginNotes.at(-1), click: 0 }, { id: 'octo/demo', title: 'Done', body: 'body', session: A, click: 0 });
  click('');
  assert.deepEqual([w.shown, w.sent], [['show', 'focus'], []], 'no session named: the window only comes forward');
  click(GONE);
  assert.deepEqual(w.sent, [], 'the session no longer exists');
  w.installed.granted = ['notifications'];
  click(A);
  assert.deepEqual([w.shown, w.sent], [['show', 'focus'], []], 'the permission was taken away meanwhile');
  w.installed.granted = ['sessions:read', 'notifications'];
  w.installed.enabled = false;
  click(A);
  assert.deepEqual(w.sent, []);
});

test('navigation tells the window where to go and the plugin nothing', t => {
  const w = world(t), { focus, open } = w.backends.navigate;
  assert.equal(focus('octo/demo', A), undefined);
  assert.equal(open('octo/demo', B, 'src/missing.js', 12, 3), undefined);
  assert.deepEqual(w.sent, [['pluginNavigate', { session: A }], ['pluginNavigate', { session: B, path: 'src/missing.js', line: 12, column: 3 }]]);
  assert.deepEqual(w.shown, [], 'the window is not brought forward');
  assert.throws(() => focus('octo/demo', GONE), /没有这个会话/);
  assert.throws(() => open('octo/demo', GONE, 'a.js', 0, 0), /没有这个会话/);
  world.closed = true;
  assert.throws(() => focus('octo/demo', A), /窗口不可用/);
  assert.equal(w.sent.length, 2);
});
