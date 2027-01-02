'use strict';
// Screenshots for the website: "npm run shots" (electron . --site-shots=<directory>).
//
// Everything on screen is demo data. The app runs in the isolated profile of the smoke
// test, the two projects are built under /tmp/agentterm-demo and removed afterwards, and
// the shell gets a neutral prompt, so no user name, host name or home path can appear.
// No real assistant runs: this file doubles as a scripted stand-in that is installed as
// `claude` on a temporary PATH. It prints a fixed transcript, edits the demo project and
// reports its state through the session's real hooks. The other assistant states in the
// sidebar are pushed into the page, as Tests/manage-smoke.cjs does for its gallery.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const DEMO = '/tmp/agentterm-demo';
const MARK = path.join(DEMO, '.agentterm-demo');
const FIXTURES = path.join(__dirname, 'fixtures', 'site');
const copy = (from, to) => fs.cpSync(path.join(FIXTURES, from), to, { recursive: true });

// ---- The scripted assistant ---------------------------------------------------------
// Runs with Electron as Node. Each step waits for the screenshot script to ask for it.
if (require.main === module) {
  delete process.env.ELECTRON_RUN_AS_NODE;
  const args = process.argv.slice(2);
  if (args.includes('--version')) { console.log('2.1.400 (demo script)'); process.exit(0); }
  let hooks = {};
  try { hooks = JSON.parse(args[args.indexOf('--settings') + 1]).hooks || {}; } catch {}
  const fire = (event, extra = {}) => {
    const input = JSON.stringify({ session_id: 'demo', cwd: process.cwd(), hook_event_name: event, ...extra });
    for (const group of hooks[event] || []) for (const hook of group.hooks)
      spawnSync('/bin/sh', ['-c', hook.command], { input, env: process.env, timeout: 5000 });
  };
  const say = (...lines) => process.stdout.write(lines.join('\r\n') + '\r\n');
  const dim = text => '\x1b[2m' + text + '\x1b[0m', bold = text => '\x1b[1m' + text + '\x1b[0m';
  const dot = '\x1b[38;5;79m●\x1b[0m', add = text => '\x1b[32m' + text + '\x1b[0m', del = text => '\x1b[31m' + text + '\x1b[0m';
  const ask = text => ['', '\x1b[48;5;236m ' + bold('> ' + text) + ' \x1b[0m', ''];
  const steps = [
    () => { say(...ask('把会话刷新逻辑拆成独立模块')); fire('UserPromptSubmit', { prompt: '' }); },
    () => {
      copy('turn-1', process.cwd());
      say(dot + ' 读取 src/auth/session.ts',
        dot + ' 新建 src/auth/refresh.ts', dim('  ⎿ ') + add('+12'),
        dot + ' 更新 src/auth/session.ts', dim('  ⎿ ') + add('+10') + ' ' + del('−15'),
        del('    - private async refresh() {'),
        add('    + this.save(await refreshSession('),
        add('    +   this.endpoint, this.current));'), '',
        '  刷新请求已移到 refresh.ts，', '  session.ts 只负责读写存储。');
      fire('Stop');
    },
    () => { say(...ask('给刷新加上并发保护，并补一个测试')); fire('UserPromptSubmit', { prompt: '' }); },
    () => {
      copy('turn-2', process.cwd());
      say(dot + ' 更新 src/auth/refresh.ts', dim('  ⎿ ') + add('+11') + ' ' + del('−2') + dim('  并发调用共用一次请求'),
        dot + ' 新建 tests/refresh.test.ts', dim('  ⎿ ') + add('+29'),
        dot + ' 更新 src/auth/login.ts', dim('  ⎿ ') + add('+6') + ' ' + del('−2'), '',
        dot + ' 想运行命令，需要你的批准',
        dim('  ╭──────────────────────────────────╮'),
        dim('  │ ') + 'npm run build' + dim('                    │'),
        dim('  ╰──────────────────────────────────╯'),
        '  ' + bold('1. 允许') + dim('    2. 拒绝'));
      fire('PermissionRequest', { tool_name: 'Bash' });
    }
  ];
  process.stdout.write('\x1b[?25l');
  say(dim('demo-agent · 演示脚本，非真实助手会话'));
  fire('SessionStart', { source: 'startup' });
  if (process.stdin.isTTY) process.stdin.setRawMode(true);
  process.stdin.resume();
  let next = 0;
  setInterval(() => {
    const file = path.join(process.env.SITE_SHOTS_CTL || '', String(next));
    if (next >= steps.length || !fs.existsSync(file)) return;
    steps[next++]();
    fs.writeFileSync(file + '.done', '');
  }, 80);
  return;
}

// ---- The demo projects --------------------------------------------------------------
const gitEnv = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const people = { lin: ['Lin Zhao', 'lin@acme.example'], maya: ['Maya Reyes', 'maya@acme.example'], sam: ['Sam Park', 'sam@acme.example'] };

// A repository with a merged branch, an open fix, a remote-only branch, tags, and a
// current branch that is one commit ahead of its upstream. Dates are relative to now.
function buildProjects() {
  const root = path.join(DEMO, 'acme-web'), remote = path.join(DEMO, '.remotes', 'acme-web.git'), docs = path.join(DEMO, 'docs-site');
  const now = Date.now(), head = file => fs.readFileSync(path.join(FIXTURES, 'acme-web', file), 'utf8');
  const repo = dir => (...args) => execFileSync('git', args, { cwd: dir, env: { ...process.env, ...gitEnv, ...repo.as }, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  const as = (who, hours) => {
    const [name, email] = people[who], date = new Date(now - hours * 3600000).toISOString();
    repo.as = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email, GIT_COMMITTER_DATE: date };
  };
  const start = dir => {
    fs.mkdirSync(dir, { recursive: true });
    const git = repo(dir);
    git('init', '-q', '-b', 'main'); git('config', 'user.name', people.sam[0]); git('config', 'user.email', people.sam[1]);
    return git;
  };
  const git = start(root);
  const commit = (who, hours, message, files) => {
    for (const [file, text] of Object.entries(files)) {
      const target = path.join(root, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, text ?? head(file), { mode: file.endsWith('.sh') ? 0o755 : 0o644 });
    }
    as(who, hours);
    git('add', '-A'); git('commit', '-q', '-m', message);
  };
  // Earlier versions are derived from the files as they are at the head of the current branch.
  const typesInline = head('src/auth/types.ts').split('\n').filter(line => !line.includes('Credentials') || line.startsWith('export')).join('\n');
  const sessionOld = head('src/auth/session.ts').replace("import type { Session, TokenStore } from './types.ts';\n", typesInline);
  const loginOld = head('src/auth/login.ts').replace("import type { Credentials, Session } from './types.ts';", "import type { Credentials, Session } from './session.ts';");
  const pack = (version, test) => head('package.json').replace('0.4.0', version).replace(test ? '' : /,\n    "test": [^\n]*/, '');
  const readme = head('README.md');

  commit('lin', 240, 'chore: scaffold with Vite and TypeScript', { 'package.json': pack('0.1.0', false), 'tsconfig.json': null, 'index.html': null, '.gitignore': null,
    'README.md': readme.slice(0, readme.indexOf('## Local setup')), 'src/main.ts': "import './styles/app.css';\n", 'src/styles/app.css': ':root {\n  font: 15px/1.5 system-ui, sans-serif;\n}\n' });
  commit('lin', 216, 'feat(api): typed fetch client with retries', { 'src/api/client.ts': null });
  commit('maya', 190, 'feat(auth): login flow and session storage', { 'src/auth/session.ts': sessionOld.replace('      this.clear();\n', ''), 'src/auth/login.ts': loginOld });
  commit('maya', 170, 'style: base layout and table styles', { 'src/styles/app.css': null });
  git('checkout', '-q', '-b', 'feat/users-table');
  commit('sam', 150, 'feat(users): paginated users table', { 'src/lib/paginate.ts': null, 'src/api/users.ts': null, 'src/components/users-table.ts': null, 'src/main.ts': null });
  commit('sam', 140, 'test: add a small runner and paginate tests', { 'scripts/test.mjs': null, 'tests/paginate.test.ts': null, 'package.json': pack('0.2.0', true) });
  git('checkout', '-q', 'main');
  commit('maya', 145, 'fix(auth): clear the session when refresh fails', { 'src/auth/session.ts': sessionOld });
  as('lin', 120);
  git('merge', '-q', '--no-ff', '-m', "Merge branch 'feat/users-table'", 'feat/users-table');
  git('tag', 'v0.2.0');
  commit('maya', 100, 'test(auth): cover session expiry', { 'tests/session.test.ts': head('tests/session.test.ts').replace("'../src/auth/types.ts'", "'../src/auth/session.ts'") });
  commit('lin', 72, 'feat(wasm): crc32 checksum for upload chunks', { 'wasm/crc32.c': null, 'wasm/build.sh': null, 'package.json': pack('0.3.0', true) });
  git('tag', 'v0.3.0');
  git('checkout', '-q', '-b', 'feat/upload-progress');
  commit('maya', 30, 'feat(upload): report progress per chunk', { 'src/api/upload.ts':
    "export type Progress = (sent: number, total: number) => void;\n\nexport async function upload(url: string, file: Blob, progress: Progress, chunk = 1 << 20): Promise<void> {\n" +
    "  for (let sent = 0; sent < file.size; sent += chunk) {\n    await fetch(url, { method: 'PATCH', body: file.slice(sent, sent + chunk) });\n    progress(Math.min(sent + chunk, file.size), file.size);\n  }\n}\n" });
  git('checkout', '-q', '-b', 'fix/pagination', 'v0.3.0');
  commit('sam', 26, 'fix(paginate): clamp a page past the end', { 'src/lib/paginate.ts': head('src/lib/paginate.ts').replace('Math.max(1, Math.floor(page))', 'Math.min(pages, Math.max(1, Math.floor(page)))') });
  git('checkout', '-q', 'main');
  commit('maya', 48, 'docs: describe local setup and tests', { 'README.md': null });
  commit('lin', 20, 'chore: bump version to 0.4.0', { 'package.json': null });
  commit('lin', 5, 'ci: cache npm between runs', { '.github/workflows/ci.yml':
    'name: ci\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with: { node-version: 24, cache: npm }\n      - run: npm ci\n      - run: npm test\n' });

  // The remote is a bare repository next to the projects: nothing reaches the network.
  fs.mkdirSync(path.dirname(remote), { recursive: true });
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote], { env: { ...process.env, ...gitEnv } });
  git('remote', 'add', 'origin', remote);
  git('push', '-q', '-u', 'origin', 'main', 'fix/pagination', 'feat/upload-progress', 'feat/users-table', '--tags');
  git('branch', '-q', '-D', 'feat/upload-progress', 'feat/users-table');
  git('checkout', '-q', '-b', 'refactor/login-flow', 'main~1');
  git('branch', '-q', '-f', 'main', 'main~1'); // local main is one commit behind origin/main
  git('push', '-q', '-u', 'origin', 'refactor/login-flow');
  commit('sam', 3, 'refactor(auth): move session types to their own file', { 'src/auth/types.ts': null, 'src/auth/session.ts': null, 'src/auth/login.ts': null, 'tests/session.test.ts': null });

  const other = start(docs);
  copy('docs-site', docs);
  as('maya', 60);
  other('add', '-A'); other('commit', '-q', '-m', 'docs: getting started guide');
  return { root, docs };
}

// ---- The screenshots ----------------------------------------------------------------
const delay = ms => new Promise(done => setTimeout(done, ms));
async function waitFor(check, label, ms = 30000) {
  const until = Date.now() + ms;
  let last;
  while (Date.now() < until) {
    if (last = await check()) return last;
    await delay(60);
  }
  throw Error('Timed out: ' + label);
}

async function run(win, store, sessions, out) {
  const { randomUUID } = require('node:crypto');
  const web = win.webContents, q = JSON.stringify, W = 1440, H = 900;
  const page = (code, gesture = false) => web.executeJavaScript(code, gesture);
  const has = selector => page('Boolean(document.querySelector(' + q(selector) + '))');
  const text = selector => page('document.querySelector(' + q(selector) + ')?.textContent ?? null');
  const click = async selector => {
    await waitFor(() => has(selector), 'control ' + selector);
    await page('document.querySelector(' + q(selector) + ').click()', true);
  };
  const invoke = (op, args) => page('window.desktop.invoke(' + q(op) + ',' + q(args) + ')');
  const mouse = (type, x, y, extra = {}) => web.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), ...extra });
  const live = [], home = store.home;
  let project = '';

  if (fs.existsSync(DEMO)) {
    if (!fs.existsSync(MARK)) throw Error(DEMO + ' exists and was not created by this script. Remove it first.');
    fs.rmSync(DEMO, { recursive: true, force: true });
  }
  fs.mkdirSync(path.join(DEMO, '.ctl'), { recursive: true });
  fs.writeFileSync(MARK, '');
  process.on('exit', () => {
    fs.rmSync(DEMO, { recursive: true, force: true });
    fs.rmSync(home, { recursive: true, force: true });
    // Chromium writes a few last files into the profile while it shuts down, so sweep once more afterwards.
    if (/[\\/]agentterm-ci-\w+$/.test(home)) require('node:child_process')
      .spawn('/bin/sh', ['-c', 'sleep 3; rm -rf "$1"', 'sh', home], { detached: true, stdio: 'ignore' }).unref();
  });

  // What the demo shells and the scripted assistant see. Nothing of the user's own setup is read.
  const zsh = path.join(DEMO, '.zsh'), bin = path.join(DEMO, '.bin');
  fs.mkdirSync(zsh); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(zsh, '.zshrc'), "PS1='%F{79}%1~%f %# '\nunsetopt PROMPT_SP\nHISTFILE=/dev/null\n");
  fs.writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec "' + process.execPath + '" "' + __filename + '" "$@"\n', { mode: 0o755 });
  Object.assign(process.env, gitEnv, { ZDOTDIR: zsh, HISTFILE: '/dev/null', SITE_SHOTS_CTL: path.join(DEMO, '.ctl'),
    NPM_CONFIG_USERCONFIG: '/dev/null', NPM_CONFIG_CACHE: path.join(DEMO, '.npm'), NPM_CONFIG_UPDATE_NOTIFIER: 'false',
    PATH: bin + path.delimiter + process.env.PATH });

  try {
    const built = buildProjects(), docs = store.authorize(built.docs);
    project = store.authorize(built.root);
    fs.mkdirSync(out, { recursive: true });
    win.setContentSize(W, H);
    win.center();

    await waitFor(() => page("Boolean(window.mountTerminal && document.querySelector('#nav button'))"), 'renderer startup');
    const tree = await invoke('worktree', { project, branch: 'agent/fix-pagination' });
    const now = Date.now(), minutes = n => now - n * 60000;
    // [agent, title, base, injected state]. The first two run for real; the rest only carry a state.
    const rows = [
      ['claude', '重构登录流程', project, null, { pinned: true }],
      ['shell', '跑测试', project, null],
      ['claude', '修复分页 bug', project, { state: 'input', unread: true, turn: 3, source: 'hook', since: minutes(24) }, { project: tree }],
      ['codex', '补充单元测试', project, { state: 'attention', unread: true, turn: 1, source: 'osc', since: minutes(6) }],
      ['claude', '升级依赖', project, { state: 'working', source: 'hook', since: minutes(2) }],
      ['grok', '调研图表库', project, { state: '', source: '', since: minutes(95) }],
      ['claude', '撰写发布说明', docs, { state: 'input', turn: 2, source: 'hook', since: minutes(50) }],
      ['gemini', '校对 API 文档', docs, { state: '', source: '', since: minutes(130) }],
      ['shell', '本地预览', docs, null]
    ].map(([agent, title, base, status, more], i) => ({ status, session: { id: randomUUID(), base, project: base, agent, title, pinned: false, archived: false,
      created: now - 86400000, used: minutes(i * 7), ...more } }));
    const [agent, shell, fix] = rows.map(row => row.session);
    await invoke('store', { state: { projects: [project, docs], folded: [], layout: { left: 290, right: 390, sidebar: true, inspector: true, sort: 'manual' },
      names: {}, pins: [], sessions: rows.map(row => row.session) } });
    await win.loadFile(path.resolve(__dirname, '../ui-dist/index.html'));
    await waitFor(() => has('.srow'), 'sidebar');
    const view = await page('({w:innerWidth,h:innerHeight,r:devicePixelRatio})');
    if (view.w !== W || view.h !== H || view.r !== 2)
      throw Error('The window is ' + view.w + '×' + view.h + ' at ' + view.r + 'x. Screenshots need ' + W + '×' + H + ' on a 2x (Retina) display.');
    for (const { session, status } of rows) if (status)
      await page('window.agentTermStatus(' + q(session.id) + ',' + q({ agent: session.agent, unread: false, turn: 0, tool: '', ...status }) + ')');
    await page(`void(window.__site={pane:id=>document.querySelector('.heading [data-act="rename:'+id+'"]')?.closest('.pane'),
      box:(selector,root=document)=>{const r=root.querySelector(selector)?.getBoundingClientRect();return r?{x:r.left,y:r.top,w:r.width,h:r.height}:null},
      paint:word=>{const span=[...document.querySelectorAll('#editorHost .monacoHost > div:not([hidden]) .view-line span span')]
        .find(node=>node.textContent.replace(/\\u00a0/g,' ').trim()===word);if(!span)return null;const style=getComputedStyle(span);return style.color+' '+style.fontStyle}})`);

    const shot = async name => {
      await waitFor(async () => !(await has('#toast:not([hidden])')), 'toast gone');
      await delay(450);
      const image = await win.capturePage(), size = image.getSize();
      const png = image.toPNG({ scaleFactor: 2 });
      fs.writeFileSync(path.join(out, name + '.png'), png);
      console.log('SHOT ' + name + '.png ' + size.width + '×' + size.height + ' points');
    };
    const rest = () => mouse('mouseMove', 2, H - 2);
    // The scripted assistant advances one step at a time.
    const step = async n => {
      fs.writeFileSync(path.join(DEMO, '.ctl', String(n)), '');
      await waitFor(() => fs.existsSync(path.join(DEMO, '.ctl', n + '.done')), 'assistant step ' + n);
    };
    const row = id => '.srow [data-act="select:' + id + '"]';
    const checkpoints = async count => waitFor(async () => (await invoke('checkpoints', { project, session: agent.id })).list.length >= count, count + ' checkpoints');
    const paint = word => page('window.__site.paint(' + q(word) + ')');
    const widen = async width => {
      const grip = await page(`window.__site.box('.grip[data-edge="right"]')`), y = grip.y + grip.h / 2;
      mouse('mouseMove', grip.x + grip.w / 2, y);
      mouse('mouseDown', grip.x + grip.w / 2, y, { button: 'left', clickCount: 1 });
      mouse('mouseMove', W - width, y, { button: 'left' });
      mouse('mouseUp', W - width, y, { button: 'left', clickCount: 1 });
      await waitFor(async () => Math.abs((await page(`window.__site.box('#inspector')`)).w - width) < 3, 'panel ' + width + ' wide', 5000);
      rest();
    };
    const openFile = async file => {
      await click('#tabs [data-act="file"]');
      const parts = file.split('/');
      for (let i = 1; i <= parts.length; i++) {
        const at = parts.slice(0, i).join('/'), button = '#tree button[title="' + at + '"]';
        await waitFor(() => has(button), 'tree row ' + at);
        if (i < parts.length && await has('#tree button[title="' + parts.slice(0, i + 1).join('/') + '"]')) continue;
        await click(button);
      }
      await waitFor(async () => (await text('#ftabs .ftab.cur button'))?.trim() === parts.at(-1), 'tab ' + file);
    };
    const command = async (line, count) => {
      await page('window.__site.pane(' + q(shell.id) + ').querySelector(".xterm-helper-textarea").focus()');
      web.focus();
      await web.insertText(line);
      await delay(150);
      web.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
      web.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
      await waitFor(() => page(`(()=>{const bars=[...window.__site.pane(${q(shell.id)}).querySelectorAll('.blockBar')].filter(bar=>bar.getClientRects().length);
        return bars.length===${count}&&!bars.some(bar=>bar.classList.contains('run'))})()`), 'command ' + line);
      await delay(250);
    };

    // 1. The assistant session: two turns, each checkpointed when its prompt is submitted, then an approval request.
    live.push(agent.id, shell.id);
    // 0. Nothing selected yet: the welcome page with the brand mark.
    await waitFor(() => has('#welcome .start .mark'), 'welcome page');
    await shot('welcome');
    await click(row(agent.id));
    await waitFor(async () => (await text('.pane .xterm-rows'))?.includes('demo-agent'), 'scripted assistant');
    await waitFor(() => has(row(agent.id) + ' .s-ready'), 'assistant ready');
    await step(0); await checkpoints(1);
    await step(1);
    await waitFor(async () => await has(row(agent.id) + ' .s-done') || await has(row(agent.id) + ' .s-read'), 'first turn finished');
    await step(2); await checkpoints(2);
    await step(3);
    await waitFor(() => has(row(agent.id) + ' .s-approval'), 'approval request');
    await invoke('stage', { project, path: 'src/auth/login.ts' });

    // 2. A shell beside it, running the project's tests.
    await click('.srow [data-act="sessionMenu:' + shell.id + '"]');
    await click('#menu [data-act="pairWith:' + shell.id + '"]');
    await waitFor(async () => (await text('.pane:last-of-type .xterm-rows'))?.includes('acme-web %'), 'shell prompt');
    await command('git status -sb', 1);
    await command('npm test -- paginate', 2);
    await command('npm test -- auth', 3);
    rest();
    await shot('hero');

    // 3. Session menu, waiting list and the legend.
    await click('.srow [data-act="sessionMenu:' + fix.id + '"]');
    await waitFor(() => has('#menu:not([hidden]) [role="menu"]'), 'session menu');
    await shot('session-menu');
    await page('document.querySelector("#menu button").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
    await click('.pending');
    await waitFor(() => has('#dialog[open] .inboxList'), 'waiting list');
    await shot('states');
    await click('#dialog [data-act="legend"]');
    await waitFor(() => has('#dialog[open] .legend'), 'legend');
    await shot('states-legend');
    await click('#dialog [data-act="dismiss"]');

    // 4. Editor: TypeScript with semantic colours, then C through clangd after the project opts in.
    await click('#toolbar [data-act="split"]');
    await waitFor(() => has('#inspector:not([hidden]) #tabs'), 'work panel');
    await widen(760);
    for (const file of ['src/lib/paginate.ts', 'src/auth/session.ts', 'wasm/crc32.c', 'src/api/client.ts']) await openFile(file);
    await waitFor(async () => {
      const [parameter, type, shape, member] = [await paint('message'), await paint('ApiError'), await paint('RequestOptions'), await paint('Method')];
      return parameter && type && shape && type !== shape && member !== type && /italic/.test(parameter);
    }, 'TypeScript semantic colours');
    await delay(800);
    rest();
    await shot('editor');
    await click('#ftabs .ftab:nth-child(3) button');
    await waitFor(async () => (await text('#langChip')) === '启用语言服务', 'offer to enable the language service');
    await click('#langChip [data-act="languageAsk"]');
    await waitFor(() => has('#dialog[open] [data-act="languageOn"]'), 'language services dialog');
    await shot('language-dialog');
    await click('#dialog [data-act="languageOn"]');
    await waitFor(async () => {
      const [parameter, local, chip] = [await paint('data'), await paint('sum'), await text('#langChip')];
      return parameter && local && parameter !== local && chip === '语义 · clangd';
    }, 'semantic colours from clangd', 60000);
    await delay(600);
    rest();
    await shot('language-server');

    // 5. Review: staged and unstaged files, hunks, then the checkpoints of this session.
    await widen(700);
    await click('#tabs [data-act="review"]');
    await click('.files .file[title="src/auth/session.ts"]');
    await waitFor(async () => (await text('.bar .clip')) === 'session.ts' && await has('#diff .line.add > .code'), 'coloured diff');
    // Start at the first hunk rather than at the file header.
    await page('(()=>{const diff=document.getElementById("diff");diff.scrollTop=diff.querySelector(".hunk").offsetTop-diff.offsetTop})()');
    rest();
    await shot('review');
    await click('.scope [data-act="checkpoint"]');
    await checkpoints(3);
    await click('.scope [data-act="timeline"]');
    await waitFor(() => page('document.querySelectorAll("#dialog[open] .cp").length===3'), 'checkpoint timeline');
    await shot('checkpoints');
    await click('#dialog [data-act="dismiss"]');

    // 6. Git: history across all branches, then the branch list.
    await widen(640);
    await click('#tabs [data-act="git"]');
    await click('[data-act="gitView:history"]');
    await waitFor(() => has('#gitScope'), 'history view');
    await page('(()=>{const scope=document.getElementById("gitScope");scope.value="all";scope.dispatchEvent(new Event("change"))})()');
    await waitFor(() => page('document.querySelectorAll("#gitList .gitCommit").length>=15'), 'commit graph');
    rest();
    await shot('git-history');
    await click('[data-act="gitView:branches"]');
    await waitFor(() => page('document.querySelectorAll("#gitList .gitRef").length>=8'), 'branch list');
    await shot('git-branches');

    // 7. Command blocks in the shell, with the tools of the failed command.
    await click(row(shell.id));
    await click('#tabs [data-act="file"]');
    await widen(400);
    for (const dir of ['src', 'tests']) if (!await has('#tree button[title^="' + dir + '/"]')) await click('#tree button[title="' + dir + '"]');
    await waitFor(() => has('#tree button[title="tests/refresh.test.ts"]'), 'file tree');
    const failed = await waitFor(() => page(`window.__site.box('.blockBar.fail',window.__site.pane(${q(shell.id)}))`), 'failed block');
    mouse('mouseMove', failed.x + 300, failed.y + 8);
    await waitFor(() => page(`Boolean(window.__site.pane(${q(shell.id)}).querySelector('.blockTools')?.getClientRects().length)`), 'block tools');
    await shot('blocks');
    rest();

    await invoke('languageEnable', { project, on: false });
    derive(out);
    console.log('PASS site screenshots in ' + out);
  } finally {
    for (const id of live) await sessions.call('terminate', { id }).catch(() => {});
    if (project) await invoke('store', { state: { projects: [project], folded: [], layout: {}, sessions: [], names: {}, pins: [] } }).catch(() => {});
  }
}

// The sidebar cut out of the main screenshot (dialogs dim everything behind them, so the
// waiting list cannot show it), then a 1600-pixel-wide copy of every screenshot as PNG and WebP.
function derive(out) {
  const magick = ['/opt/homebrew/bin/magick', '/usr/local/bin/magick', '/usr/bin/magick'].find(file => fs.existsSync(file));
  if (magick) execFileSync(magick, [path.join(out, 'hero.png'), '-crop', '580x1800+0+0', '+repage', '-strip', path.join(out, 'sidebar.png')]);
  for (const name of fs.readdirSync(out).filter(file => /^[a-z-]+\.png$/.test(file) && file !== 'sidebar.png').map(file => file.slice(0, -4))) {
    const from = path.join(out, name + '.png'), small = path.join(out, name + '-1600');
    if (magick) {
      execFileSync(magick, [from, '-filter', 'Lanczos', '-resize', '1600x', '-strip', '-define', 'png:compression-level=9', small + '.png']);
      execFileSync(magick, [small + '.png', '-quality', '90', '-define', 'webp:method=6', small + '.webp']);
    } else execFileSync('/usr/bin/sips', ['--resampleWidth', '1600', from, '--out', small + '.png'], { stdio: 'ignore' });
  }
  if (!magick) console.log('NOTE ImageMagick not found: PNG copies were made with sips and no WebP was written');
}
module.exports = { run };
