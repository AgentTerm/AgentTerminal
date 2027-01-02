'use strict';
// Joins the plugin modules to the application: the installer to the database, the sandboxed
// hosts to sessions, files and Git, and all of it to the window's IPC operations.
// See Docs/Plugins.md section 6.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { directory } = require('../blocks.cjs');
const { Installer } = require('./install.cjs');
const { Hosts } = require('./host.cjs');
const { Details, translation } = require('./details.cjs');
const { validate, satisfies, key, code, ID } = require('./manifest.cjs');
const { REGISTRY_URL, APP_VERSION, MANIFEST_NAME, MANIFEST_BYTES, UNPACKED_BYTES, ARCHIVE_ENTRIES, FILE_BYTES } = require('./config.cjs');

const TAIL = 256 * 1024;
const REASONS = { unresponsive: '插件超过 10 秒没有响应，已停用。', restarts: '插件反复崩溃，已停用。', load: '插件的代码无法加载，已停用。' };
// Escape sequences are the terminal's business; a plugin reads text.
const plain = text => text.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[PX^_][^\x1b]*\x1b\\|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[@-Z\\-_]|[\x00-\x08\x0b-\x1f\x7f]/g, '');


// What a session's output says about its terminal: whether pastes are bracketed (mode 2004, ended
// by a reset) and the directory the shell reports (OSC 7). `carry` holds a sequence cut by a packet.
const SIGNS = /\x1b\[\?([0-9;]{1,40})([hl])|\x1bc|\x1b\]7;([^\x07\x1b]{0,8200})(?:\x07|\x1b\\)/g;
const HOST = os.hostname();
function observe(track, text) {
  if (!track.carry && !text.includes('\x1b')) return;
  const all = track.carry + text;
  let end = 0;
  for (const found of all.matchAll(SIGNS)) {
    end = found.index + found[0].length;
    if (found[2]) { if (found[1].split(';').includes('2004')) track.paste = found[2] === 'h'; }
    else if (found[3] !== undefined) track.cwd = directory(found[3], HOST) || track.cwd;
    else track.paste = false;
  }
  const open = Math.max(all.lastIndexOf('\x1b['), all.lastIndexOf('\x1b]')), rest = open >= end ? all.slice(open) : '';
  const cut = rest.length <= 8300 && (rest[1] === ']' ? !rest.includes('\x07') && !rest.includes('\x1b\\') : /^\x1b\[[0-9;?]*$/.test(rest));
  track.carry = rest && cut ? rest : all.endsWith('\x1b') ? '\x1b' : '';
}
// The branch a directory is on, read from the repository's HEAD file. No Git process runs for it.
async function head(dir) {
  // Regular files only, and never through a link: a pipe planted here would hold the read forever.
  const start = async file => {
    if (!(await fsp.lstat(file)).isFile()) return '';
    const handle = await fsp.open(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0));
    try {
      if (!(await handle.stat()).isFile()) return '';
      const { bytesRead, buffer } = await handle.read(Buffer.alloc(1024), 0, 1024, 0); return buffer.toString('utf8', 0, bytesRead);
    } finally { await handle.close(); }
  };
  const same = async (a, b) => { try { return await fsp.realpath(a) === await fsp.realpath(b); } catch { return false; } };
  try {
    for (let at = dir, depth = 0; depth < 40; depth++) {
      const git = path.join(at, '.git'), stat = await fsp.lstat(git).catch(() => null);
      if (stat) {
        // A worktree has a file here that names its own directory inside the repository.
        const link = stat.isFile() ? /^gitdir: (.+?)\r?\n?$/.exec(await start(git)) : null;
        if (!link && !stat.isDirectory()) return '';
        // Git writes the way back into a worktree's directory. Without it the file could name any
        // repository on the disk and have its branch read out.
        if (link && !await same(path.resolve(path.resolve(at, link[1]), (await start(path.join(path.resolve(at, link[1]), 'gitdir'))).trim()), git)) return '';
        const ref = /^ref: refs\/heads\/([^\s\u0000-\u001f\u007f]{1,400})\r?\n?$/.exec(await start(path.join(link ? path.resolve(at, link[1]) : git, 'HEAD')));
        return ref ? ref[1] : '';
      }
      const up = path.dirname(at);
      if (up === at) break;
      at = up;
    }
  } catch {}
  return '';
}
// `dir` as a path below `root` with forward slashes, or '' for the root itself and for anything outside it.
function below(root, dir) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) return '';
  const rel = path.relative(root, dir);
  return !rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel) ? '' : rel.split(path.sep).join('/');
}

// electron: the Electron module. plugins: registry.cjs. sessions: sessions.cjs. watcher: status.cjs.
// queued(op, args): the application's disk queue. resolveFile: workspace.cjs. window(): the main
// window or null. quiet: no system notifications (tests). registryUrl, fetch: for tests.
function wire({ electron, home, store, plugins, sessions, watcher, queued, resolveFile, window, quiet = false,
  registryUrl = REGISTRY_URL, fetch: fetcher = globalThis.fetch, system }) {
  const listeners = new Set(), outputs = new Map(), tails = new Map(), faults = new Map(), tickets = new Map(), notes = new Set();
  const tracks = new Map(), marks = new Map(), branches = new Map();
  let polling = null, moved = null;
  const root = path.join(home, 'Plugins');
  const project = id => {
    const row = store.session(id);
    if (!row) throw Error('没有这个会话。');
    return store.directory(row.project);
  };

  // A worker that answers is a running session, also when this window is not attached to it.
  const status = id => watcher.states.get(id)?.state || (sessions.links.has(id) || watcher.states.has(id) ? 'running' : 'stopped');
  // When the status a plugin sees began: the worker's clock where it reports that state, otherwise
  // the moment this process first saw it. Kept here because the worker's clock also restarts when
  // a finished turn is read, which is not a change a plugin can see.
  function since(id) {
    const now = status(id), exact = watcher.states.get(id);
    let mark = marks.get(id);
    if (!mark || mark.status !== now) marks.set(id, mark = { status: now, at: exact?.state === now && exact.since > 0 ? exact.since : Date.now() });
    return mark.at;
  }
  function follow() {
    const rows = store.load().sessions;
    for (const row of rows) since(row.id);
    for (const id of marks.keys()) if (!rows.some(row => row.id === id)) marks.delete(id);
    return rows;
  }
  // Branch names by directory. A listing reuses an answer for two seconds; `fresh` asks again.
  async function heads(dirs, fresh = false) {
    const wanted = new Set(dirs), time = Date.now();
    for (const dir of branches.keys()) if (!wanted.has(dir)) branches.delete(dir);
    for (const dir of wanted) if (fresh || !branches.has(dir) || time - branches.get(dir).at > 2000) branches.set(dir, { branch: await head(dir), at: Date.now() });
    return branches;
  }
  const changed = () => { try { follow(); } catch {} for (const listener of listeners) { try { listener(); } catch {} } };
  // Nothing announces a checkout made in a terminal, so HEAD files are looked at every few
  // seconds, and only while a plugin is listening.
  function poll() {
    if (!listeners.size) { clearInterval(polling); polling = null; return; }
    polling ||= setInterval(async () => {
      const dirs = store.load().sessions.map(row => row.project), before = dirs.map(dir => branches.get(dir)?.branch).join('\n');
      const now = await heads(dirs, true).catch(() => null);
      if (now && dirs.map(dir => now.get(dir)?.branch).join('\n') !== before) changed();
    }, 5000);
    polling.unref?.();
  }
  // Typed into the session. The worker takes input as base64, in packets of limited size; a packet
  // never ends inside a character, and a filled text (at most 4000 characters) is always one packet.
  async function type(id, text) {
    const bytes = Buffer.from(text, 'utf8');
    for (let at = 0, end; at < bytes.length; at = end) {
      end = Math.min(bytes.length, at + 90000);
      while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
      const link = sessions.links.get(id);
      if (!link) throw Error('会话没有在运行。');
      await sessions.call('input', { id, token: link.token, data: bytes.subarray(at, end).toString('base64') });
    }
    return true;
  }
  // A notification was clicked: the window comes forward, on the session the plugin named if it still exists.
  function clicked(id, session) {
    const win = window();
    if (!win) return;
    win.show(); win.focus();
    const item = plugins.get(id);
    if (session && store.session(session) && item?.enabled && (item.granted || []).includes('sessions:read')) win.webContents.send('menu', 'select:' + session);
  }
  // Changes what the window shows, never what is on disk. Whether the file exists is for the window
  // to find out and to tell the user; nothing about it goes back to the plugin.
  function show(message) {
    const win = window();
    if (!win) throw Error('窗口不可用。');
    win.webContents.send('pluginNavigate', message);
  }

  const backends = {
    sessions: {
      async list() {
        const rows = follow(), names = await heads(rows.map(row => row.project));
        return rows.map(s => ({ id: s.id, title: s.title, agent: s.agent, status: status(s.id),
          // The display name only: a plugin without workspace access learns no path.
          project: path.basename(s.base), branch: names.get(s.project)?.branch || '', worktree: s.project !== s.base,
          since: marks.get(s.id)?.at || 0, created: s.created,
          // Where the shell says it is, and only as a path below the session's own directory.
          cwd: below(s.project, tracks.get(s.id)?.cwd) }));
      },
      subscribe(listener) { listeners.add(listener); poll(); return () => { listeners.delete(listener); poll(); }; }
    },
    navigate: {
      focus(_plugin, id) { project(id); show({ session: id }); },
      open(_plugin, id, file, line, column) { project(id); show({ session: id, path: file, line, column }); }
    },
    terminal: {
      tail(id, lines) { project(id); return plain(tails.get(id) || '').split('\n').slice(-lines).join('\n'); },
      subscribe(id, listener) {
        project(id);
        if (!outputs.has(id)) outputs.set(id, new Set());
        outputs.get(id).add(listener);
        return () => outputs.get(id)?.delete(listener);
      },
      send(id, text) { project(id); return type(id, text); },
      // Put at the prompt as one bracketed paste, which the program reads as text: it is never submitted.
      fill(id, text) {
        project(id);
        if (!sessions.links.has(id)) throw Error('会话没有在运行。');
        // An approval prompt takes single keys, so anything put there could answer it.
        if (watcher.states.get(id)?.state === 'approval') throw Error('会话正在等待你的审批，不能填入文字。');
        // Where the program has not asked for bracketed pastes the characters would act as keys.
        if (!tracks.get(id)?.paste) throw Error('这个会话的终端没有开启括号粘贴模式，无法只填入不提交。');
        return type(id, '\x1b[200~' + text.replace(/\n/g, '\r') + '\x1b[201~');
      }
    },
    workspace: {
      list: (id, dir) => queued('list', { project: project(id), path: dir || '' }),
      read: (id, file) => queued('read', { project: project(id), path: file }),
      async write(id, file, text) {
        const dir = project(id);
        const found = await resolveFile(dir, file, true);
        if (found.stat) {
          const { version } = await queued('read', { project: dir, path: file });
          return queued('save', { project: dir, path: file, text, version });
        }
        // A new file: created exclusively, so nothing that appeared meanwhile is overwritten.
        await fsp.writeFile(found.file, text, { flag: 'wx', mode: 0o644 });
        return true;
      }
    },
    git: {
      status: id => queued('status', { project: project(id) }),
      diff: (id, file) => queued('diff', { project: project(id), path: file })
    },
    notify(id, title, body, session = '') {
      if (quiet) { (global.pluginNotes ||= []).push({ id, title, body, session, click: () => clicked(id, session) }); return; }
      if (!electron.Notification.isSupported()) return;
      // Always names its plugin, so a notification cannot pass for the application's own.
      const note = new electron.Notification({ title: '插件「' + (plugins.get(id)?.manifest?.name || id) + '」', body: body ? title + '\n' + body : title });
      notes.add(note);
      note.on('close', () => notes.delete(note));
      note.on('click', () => { notes.delete(note); clicked(id, session); });
      note.show();
    },
    storage: {
      get: (id, name) => store.pluginStorageGet(id, name),
      set: (id, name, value) => store.pluginStorageSet(id, name, value),
      delete: (id, name) => store.pluginStorageDelete(id, name),
      keys: id => store.pluginStorageKeys(id)
    }
  };

  const hosts = new Hosts({
    granted: id => { const item = plugins.get(id); return item && item.enabled && !item.problem ? item.granted || [] : []; },
    backends,
    panel(id, panel, data) { const win = window(); if (win) win.webContents.send('pluginPanel', { id, panel, data }); },
    failed(id, reason) {
      faults.set(key(id), REASONS[reason] || '插件已停止。');
      versions.delete(key(id));
      try { plugins.enable(id, false); } catch {}
    },
    // Where the system's own proxy settings are read from (the window's session has none).
    options: system ? { system } : {},
    electron
  });
  hosts.serve(electron.session.defaultSession);

  // Hosts follow the list: one per enabled code plugin, restarted when its version or grants change.
  const versions = new Map();
  let settling = Promise.resolve();
  function settle() {
    return settling = settling.catch(() => {}).then(async () => {
      const wanted = new Map();
      for (const item of plugins.active()) if (code(item.manifest)) wanted.set(key(item.id), item);
      for (const name of [...versions.keys()]) if (!wanted.has(name)) { hosts.stop(versions.get(name).id); versions.delete(name); }
      for (const [name, item] of wanted) {
        const stamp = item.version + '\n' + (item.granted || []).join(' ');
        if (versions.get(name)?.stamp === stamp && hosts.running(item.id)) continue;
        versions.set(name, { id: item.manifest.id, stamp });
        const m = item.manifest;
        await hosts.start({ id: m.id, version: m.version, directory: item.directory, main: m.main,
          panels: (m.panels || []).map(panel => panel.id), commands: (m.contributes?.commands || []).map(command => command.id) })
          .catch(() => { versions.delete(name); });
      }
    });
  }
  plugins.on('change', () => { settle(); });

  const installer = new Installer({ root, temp: path.join(root, '.staging'), registryUrl, appVersion: plugins.version || APP_VERSION,
    fetch: fetcher, validate, satisfies, key,
    // Every request is started by the user in the plugin panel; nothing here runs in the background.
    online: () => true,
    store: {
      installed: () => store.plugins(),
      save(record) { store.pluginSave({ ...record, enabled: record.enabled !== 0 && record.enabled !== false }); }
    } });
  try { installer.sweep(); } catch {}
  const details = new Details({ fetch: fetcher });

  const snapshot = () => {
    const result = plugins.snapshot();
    for (const item of result.plugins) {
      let name = '';
      try { name = key(item.id); } catch {}
      if (item.enabled) faults.delete(name);
      else if (faults.has(name) && !item.problem) item.problem = faults.get(name);
    }
    return result;
  };
  const stopFor = id => { try { hosts.stop(id); versions.delete(key(id)); } catch {} };

  // Loads a plugin from a folder the user picks: the way to try a plugin before publishing it.
  // Same validation as a download; the confirmation is a system dialog because the window never
  // handles local paths.
  async function local() {
    const win = window();
    const picked = await electron.dialog.showOpenDialog(win, { title: '选择插件目录（含 ' + MANIFEST_NAME + '）', properties: ['openDirectory'] });
    if (picked.canceled || !picked.filePaths[0]) return snapshot();
    const source = await fsp.realpath(picked.filePaths[0]);
    const file = path.join(source, MANIFEST_NAME), stat = await fsp.lstat(file).catch(() => null);
    if (!stat?.isFile() || stat.size > MANIFEST_BYTES) throw Error('这个目录里没有 ' + MANIFEST_NAME + '。');
    let object;
    try { object = JSON.parse(await fsp.readFile(file, 'utf8')); } catch { throw Error('清单不是有效的 JSON。'); }
    const { manifest, errors } = validate(object);
    if (!manifest) throw Error('清单无效：' + errors.slice(0, 5).join('；'));
    if (!satisfies(manifest.engines.agentterm, plugins.version || APP_VERSION)) throw Error('这个插件需要 AgentTerm ' + manifest.engines.agentterm.slice(2) + ' 或更高版本。');
    // Shown in a dialog: no characters that reorder or hide text, and every argument visibly one word.
    const clean = text => String(text).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, '?');
    const word = text => /^[A-Za-z0-9_@%+=:,./-]+$/.test(text) ? text : JSON.stringify(clean(text));
    const runs = [...(manifest.contributes?.agents || []), ...(manifest.contributes?.languageServers || [])]
      .map(item => [item.commands.join(' 或 '), ...item.args.map(word)].join(' '));
    const old = plugins.get(manifest.id);
    const detail = ['来源：本机目录（未收录，未经审核）', '标识：' + manifest.id + '　版本：' + manifest.version,
      ...(old ? ['注意：这会替换已安装的「' + clean(old.manifest?.name || old.id) + '」' + old.version + (old.tier && old.tier !== 'local' ? '（来自插件索引或 GitHub）' : '') + '，并接管它保存的数据。'] : []),
      code(manifest) ? '含可执行代码，在隔离环境里运行。' : '不含可执行代码。',
      manifest.permissions?.length ? '申请的权限：' + manifest.permissions.join('、') : '不申请权限。',
      ...(runs.length ? ['会以你的用户权限启动：', ...runs.map(line => '  ' + line)] : [])].join('\n');
    const answer = await electron.dialog.showMessageBox(win, { type: 'warning', message: '从本机目录加载插件「' + clean(manifest.name) + '」？',
      detail, buttons: ['取消', '加载'], cancelId: 0, defaultId: 0 });
    if (answer.response !== 1) return snapshot();
    // Copied, so the installed plugin does not change when the folder does. Regular files and folders only.
    const staging = path.join(root, '.incoming-local-' + process.pid + '-' + Date.now());
    let count = 0, bytes = 0;
    const copy = async (from, to) => {
      await fsp.mkdir(to, { recursive: true, mode: 0o755 });
      for (const entry of await fsp.readdir(from, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        if (++count > ARCHIVE_ENTRIES) throw Error('目录里的文件超过 ' + ARCHIVE_ENTRIES + ' 个。');
        const a = path.join(from, entry.name), b = path.join(to, entry.name);
        if (entry.isDirectory()) await copy(a, b);
        else if (entry.isFile()) {
          const size = (await fsp.lstat(a)).size;
          if (size > FILE_BYTES || (bytes += size) > UNPACKED_BYTES) throw Error('目录里的文件过大。');
          await fsp.copyFile(a, b, fs.constants.COPYFILE_EXCL);
        } else throw Error('目录里有链接或特殊文件：' + entry.name);
      }
    };
    try {
      await copy(source, staging);
      stopFor(manifest.id);
      const folder = path.join(root, key(manifest.id)), final = path.join(folder, manifest.version);
      await fsp.mkdir(folder, { recursive: true, mode: 0o755 });
      await fsp.rm(final, { recursive: true, force: true });
      await fsp.rename(staging, final);
      store.pluginSave({ id: manifest.id, version: manifest.version, enabled: true, tier: 'local', source: 'local',
        sha256: '', granted: [...(manifest.permissions || [])], installed: Date.now() });
    } finally { await fsp.rm(staging, { recursive: true, force: true }).catch(() => {}); }
    plugins.refresh();
    return snapshot();
  }

  async function handle(op, args) {
    switch (op) {
      case 'pluginList': return snapshot();
      case 'pluginEnable':
        if (args.enabled !== true) stopFor(args.id);
        plugins.enable(args.id, args.enabled === true);
        return snapshot();
      case 'pluginRemove': stopFor(args.id); plugins.remove(args.id); return snapshot();
      case 'pluginOnline': plugins.allow(args.enabled === true); return true;
      case 'pluginIndex': return installer.index({ refresh: args.refresh === true });
      case 'pluginUpdates': return installer.updates();
      case 'pluginLocal': return local();
      // The README and download count of a plugin's repository, read when its page is opened.
      case 'pluginDetails': return details.get(args.id);
      // Opens Google Translate in the browser with the plugin's README filled in. The text is the one
      // read from the repository here, not one the window sends.
      case 'pluginTranslate': {
        const made = translation((await details.get(args.id)).readme);
        if (!made) throw Error('这个插件没有可翻译的说明。');
        if (quiet) (global.pluginOpened ||= []).push(made.url); else await electron.shell.openExternal(made.url);
        return { cut: made.cut };
      }
      // Opens the plugin's repository in the browser. The address is built here from a checked id.
      case 'pluginOpen': {
        if (typeof args.id !== 'string' || !ID.test(args.id)) throw Error('无效的插件标识。');
        const url = 'https://github.com/' + args.id;
        if (quiet) (global.pluginOpened ||= []).push(url); else await electron.shell.openExternal(url);
        return true;
      }
      // Opens the install instructions of a plugin's assistant or language server. The window names
      // the contribution; the address comes from the validated manifest and is only ever opened.
      case 'pluginGuide': {
        // As the parser read it, so the browser is handed the same host the user was shown.
        let url = '';
        try { url = new URL(plugins.guide(args.key)).href; } catch {}
        if (!/^https:\/\//.test(url)) throw Error('这个插件没有提供安装说明。');
        if (quiet) (global.pluginOpened ||= []).push(url); else await electron.shell.openExternal(url);
        return true;
      }
      case 'pluginPrepare': {
        let result;
        if (typeof args.repository === 'string') result = await installer.prepare({ repository: args.repository });
        else {
          try { result = await installer.prepare({ id: args.id }); }
          catch (error) {
            // Installed by address and not in the index: its own repository is where updates come from.
            if (error?.reason !== 'unknown' || !plugins.get(args.id)) throw error;
            result = await installer.prepare({ repository: 'https://github.com/' + plugins.get(args.id).id });
          }
        }
        tickets.set(result.ticket, result.id);
        return result;
      }
      case 'pluginCommit': {
        if (typeof args.ticket !== 'string' || !tickets.has(args.ticket)) throw Error('这次安装已失效，请重新开始。');
        const id = tickets.get(args.ticket);
        tickets.delete(args.ticket);
        // The old version must not be running while its files are replaced.
        stopFor(id);
        try { await installer.commit(args.ticket); }
        finally { plugins.refresh(); }
        return snapshot();
      }
      case 'pluginCancel': tickets.delete(args.ticket); return installer.cancel(args.ticket);
      case 'pluginCommand': return hosts.invoke(args.id, args.command);
      // `gesture` is the window's own reading of the frame that sent the message, not part of the message.
      case 'pluginPanelPost': return hosts.relay(args.id, args.panel, args.data, args.gesture === true);
    }
    throw Error('不支持的操作。');
  }

  return {
    handle, hosts, installer, settle,
    has: op => typeof op === 'string' && op.startsWith('plugin'),
    // Terminal output on its way to the window. packet.data and packet.replay are base64.
    output(id, packet) {
      if (!packet) return;
      if (packet.exit != null) { tracks.delete(id); return; }
      if (!tracks.has(id)) tracks.set(id, { paste: false, cwd: '', carry: '', replaying: false });
      const track = tracks.get(id), where = track.cwd;
      // Sent with a snapshot, which itself no longer holds what the shell reported.
      if (typeof packet.shell?.cwd === 'string' && packet.shell.cwd.length <= 4096) track.cwd = packet.shell.cwd;
      const raw = packet.replay || packet.data;
      if (typeof raw === 'string' && raw) {
        // A snapshot arrives in parts and replaces what was known; its modes are at its end.
        const first = !!packet.replay && !track.replaying;
        track.replaying = !!packet.replay;
        if (first) Object.assign(track, { paste: false, carry: '' });
        const text = Buffer.from(raw, 'base64').toString('utf8');
        tails.set(id, ((first ? '' : tails.get(id) || '') + text).slice(-TAIL));
        observe(track, text);
        const set = outputs.get(id);
        if (set?.size && !packet.replay) { const clean = plain(text); if (clean) for (const listener of set) { try { listener(clean); } catch {} } }
      } else track.replaying = false;
      // A directory change is told to listening plugins, a burst of them once.
      if (track.cwd !== where && listeners.size) moved ||= setTimeout(() => { moved = null; changed(); }, 500);
    },
    // The session list or a session's state changed.
    changed,
    // A panel frame may load its own plugin's pages and nothing else.
    guard(web) {
      web.on('will-frame-navigate', event => {
        if (event.isMainFrame) return;
        let next = null, now = null;
        try { next = new URL(event.url); } catch {}
        try { now = new URL(event.frame?.url || ''); } catch {}
        const fresh = !now || now.protocol === 'about:';
        if (!next || next.protocol !== 'agentterm-plugin:' || (!fresh && (now.protocol !== next.protocol || now.host !== next.host))) event.preventDefault();
      });
    },
    shutdown() { clearInterval(polling); clearTimeout(moved); try { hosts.shutdown(); } catch {} try { installer.dispose(); } catch {} }
  };
}
module.exports = { wire, observe, head, below };
