'use strict';
// Executable plugin hosts (Docs/Plugins.md, section 5). Third-party code runs only in a hidden
// sandboxed window per plugin; everything it can do goes through Api.call below.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const v8 = require('node:v8');

const SCHEME = 'agentterm-plugin';
const CHANNEL = 'plugin';
const EVENTS = 'plugin-event';
// No fetch, CORS or service worker privileges: pages of this scheme only ever load their own files.
const PRIVILEGES = { standard: true, secure: true };
const KiB = 1024, MiB = 1024 * KiB;
const LIMITS = {
  file: 16 * MiB, storage: MiB, message: 256 * KiB, notifications: 6, minute: 60000,
  calls: 600, callsWindow: 10000, keys: 1024, key: 128, watches: 16, input: 131072,
  text: 2 * MiB, tail: 1000, output: MiB, diff: 4 * MiB, entries: 20000, hosts: 8,
  // An act of the user is good for one navigation or one fill within `gesture` ms. The browser keeps
  // calling a click recent for about five seconds, so after one is spent the next `rest` ms count for nothing.
  gesture: 2000, rest: 2000, navigations: 5, navigationsWindow: 10000, fill: 4000
};
const ID = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
const SESSION = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
// At least two labels and a non-numeric last one: no bare names, no `localhost`, no IP literals.
const HOSTNAME = new RegExp('^(?=.{1,253}$)(?:' + LABEL + '\\.)+(?![0-9]+$)' + LABEL + '$');
const PERMISSIONS = new Set(['sessions:read', 'terminal:read', 'terminal:write', 'workspace:read',
  'workspace:write', 'git:read', 'notifications', 'navigate', 'terminal:fill']);
const TYPES = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8',
  map: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf'
};

// ---- Identity and addresses -------------------------------------------------

const lower = id => String(id).toLowerCase();

// One DNS-safe label per plugin id. `-` is the escape character and is itself escaped, so the
// mapping is reversible and two ids can never share an origin.
function hostname(id) {
  if (typeof id !== 'string' || !ID.test(id)) throw Error('无效的插件标识。');
  return lower(id).replace(/[^a-z0-9]/g, c => '-' + c.charCodeAt(0).toString(16).padStart(2, '0'));
}
// The lower-case plugin id for a host name, or null. Only accepts exactly what hostname() produces.
function identity(host) {
  if (typeof host !== 'string' || host.length > 512 || !/^(?:[a-z0-9]|-[0-9a-f]{2})+$/.test(host)) return null;
  const id = host.replace(/-([0-9a-f]{2})/g, (_all, hex) => String.fromCharCode(parseInt(hex, 16)));
  try { return hostname(id) === host ? id : null; } catch { return null; }
}
const origin = id => SCHEME + '://' + hostname(id);

// The hosts a plugin may reach, from its granted `network:<host>` permissions.
function network(grants) {
  const hosts = [];
  for (const grant of Array.isArray(grants) ? grants : []) {
    if (typeof grant !== 'string' || !grant.startsWith('network:')) continue;
    const host = grant.slice(8);
    if (HOSTNAME.test(host) && !hosts.includes(host) && hosts.length < LIMITS.hosts) hosts.push(host);
  }
  return hosts;
}

function policy(hosts) {
  const connect = hosts.length ? hosts.map(host => 'https://' + host).join(' ') : "'none'";
  return "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
    "font-src 'self'; connect-src " + connect + "; base-uri 'none'; form-action 'none'";
}

// Whether a host window may issue this request. Runs for every request, including each hop of a redirect.
function permitted(address, host, hosts) {
  let url;
  try { url = new URL(address); } catch { return false; }
  if (url.username || url.password || url.port) return false;
  if (url.protocol === SCHEME + ':') return url.hostname.toLowerCase() === host;
  return url.protocol === 'https:' && hosts.includes(url.hostname.toLowerCase());
}

// ---- Files served by the protocol -------------------------------------------

// The decoded path segments of a request, or null when anything about it is unusual.
function segments(pathname) {
  if (typeof pathname !== 'string' || pathname[0] !== '/' || pathname.length > 2048) return null;
  const parts = [];
  for (const raw of pathname.slice(1).split('/')) {
    let part;
    try { part = decodeURIComponent(raw); } catch { return null; }
    // A `%` left after decoding means double encoding. Leading dots cover `.`, `..` and hidden
    // files; the trailing rule and `:` cover Windows aliases and alternate data streams.
    if (!part || part.length > 255 || part[0] === '.' || /[. ]$/.test(part) ||
        /[\\/:%\u0000-\u001f\u007f\u2024-\u2026\u2044\u2215\uff0e\uff0f\uff3c]/.test(part)) return null;
    parts.push(part);
  }
  return parts.length && parts.length <= 32 ? parts : null;
}

// Reads a regular file below `root`. Every component is checked without following links.
async function locate(root, pathname) {
  const parts = segments(pathname);
  if (!parts || typeof root !== 'string' || !path.isAbsolute(root)) return null;
  let file = root;
  for (const [index, part] of parts.entries()) {
    file = path.join(file, part);
    const stat = await fsp.lstat(file).catch(() => null);
    if (!stat || (index < parts.length - 1 ? !stat.isDirectory() : !stat.isFile())) return null;
  }
  let handle;
  try {
    const [real, base] = await Promise.all([fsp.realpath(file), fsp.realpath(root)]);
    if (!real.startsWith(base + path.sep)) return null;
    // O_NOFOLLOW closes the gap between the checks above and the read.
    handle = await fsp.open(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > LIMITS.file) return null;
    const bytes = await handle.readFile();
    return bytes.length > LIMITS.file ? null : { file, bytes, name: parts[parts.length - 1] };
  } catch { return null; } finally { await handle?.close().catch(() => {}); }
}

function answer(status, body, type, hosts) {
  return new Response(body, { status, headers: {
    'Content-Type': type, 'Content-Security-Policy': policy(hosts), 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'
  } });
}

// Answers one request. `lookup(host)` returns { directory, main?, network? } or null; the
// synthesized host page exists only where `page` is set, that is in a plugin's own session.
async function serve(request, lookup, page = false) {
  let url;
  try { url = new URL(request.url); } catch { return answer(400, '', 'text/plain', []); }
  const host = url.hostname.toLowerCase();
  const plugin = url.protocol === SCHEME + ':' && !url.port && !url.username && !url.password &&
    identity(host) ? await lookup(host) : null;
  if (!plugin) return answer(404, '', 'text/plain', []);
  const hosts = page ? network(plugin.network) : [];
  if (request.method !== 'GET') return answer(405, '', 'text/plain', hosts);
  if (url.pathname === '/') {
    if (!page || !segments('/' + plugin.main)) return answer(404, '', 'text/plain', hosts);
    const source = '/' + plugin.main.split('/').map(encodeURIComponent).join('/');
    return answer(200, '<!doctype html><html><head><meta charset="utf-8"><title></title></head><body>' +
      '<script src="' + source + '"></script></body></html>', TYPES.html, hosts);
  }
  const found = await locate(plugin.directory, url.pathname);
  if (!found) return answer(404, '', 'text/plain', hosts);
  const type = TYPES[path.extname(found.name).slice(1).toLowerCase()] || 'application/octet-stream';
  return answer(200, found.bytes, type, hosts);
}

// Before app ready. Electron accepts only one such call per app: an app with other custom
// schemes must pass { scheme: SCHEME, privileges: PRIVILEGES } in its own call instead.
function registerScheme() {
  require('electron').protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: PRIVILEGES }]);
}
// After app ready, once per session that should resolve plugin addresses.
function registerProtocol(session, lookup, page = false) {
  session.protocol.handle(SCHEME, request => serve(request, lookup, page)
    .catch(() => answer(500, '', 'text/plain', [])));
}

// ---- Interface --------------------------------------------------------------

// An error whose message is safe to show to plugin code.
class Refusal extends Error {}
const refuse = text => { throw new Refusal(text); };

class Limiter {
  constructor(count, window, now = Date.now) { Object.assign(this, { count, window, now, times: [] }); }
  take() {
    const time = this.now();
    while (this.times.length && time - this.times[0] >= this.window) this.times.shift();
    if (this.times.length >= this.count) return false;
    this.times.push(time);
    return true;
  }
}

const bytes = text => Buffer.byteLength(text);
function text(value, max, label, min = 0) {
  if (typeof value !== 'string' || value.length < min || value.length > max) refuse(label + '无效或过长。');
  return value;
}
function sessionId(value) {
  if (typeof value !== 'string' || !SESSION.test(value)) refuse('无效的会话标识。');
  return value.toLowerCase();
}
// Shape only: the injected backend applies the application's own checks against the project directory.
function relative(value, empty) {
  if (value === '' && empty) return '';
  if (typeof value !== 'string' || !value || value.length > 4096 || /[\\\0]/.test(value) || path.posix.isAbsolute(value) ||
      /^[A-Za-z]:/.test(value) || value.split('/').some(part => ['', '.', '..', '.git'].includes(part.toLowerCase()) || /^git~\d+$/i.test(part)))
    refuse('无效的相对路径。');
  return value;
}
function measure(data) {
  let size;
  try { size = v8.serialize(data).length; } catch { refuse('消息无法传递。'); }
  if (size > LIMITS.message) refuse('消息超过 256 KiB。');
  return data;
}
const clip = (value, max) => typeof value === 'string' ? value.slice(0, max) : '';
// Backend failures may quote absolute paths; only plain application messages pass through.
function explain(error) {
  if (error instanceof Refusal) return error.message;
  const message = typeof error?.message === 'string' ? error.message : '';
  return !message || error.code !== undefined || message.length > 300 || /[\\/]/.test(message) ? '操作失败。' : message;
}
const stamp = value => Number.isSafeInteger(value) && value > 0 ? value : 0;
// A directory below the project, or '' for its root and for anything that is not plainly inside it.
const inside = value => typeof value === 'string' && value.length <= 4096 && !/[\\\u0000-\u001f\u007f]/.test(value) &&
  !path.posix.isAbsolute(value) && !/^[A-Za-z]:/.test(value) && value.split('/').every(part => part && part !== '.' && part !== '..') ? value : '';
const summary = item => ({ id: clip(item?.id, 64), title: clip(item?.title, 200), agent: clip(item?.agent, 200),
  status: clip(item?.status, 40), project: clip(item?.project, 200), branch: clip(item?.branch, 400),
  worktree: item?.worktree === true, since: stamp(item?.since), created: stamp(item?.created), cwd: inside(item?.cwd) });
// What `terminal.fill` may put at a prompt: text and line breaks. Every control character goes,
// the escape character with them, so the text can neither end the paste it travels in nor act as a key.
function filling(value) {
  const clean = text(value, LIMITS.fill, '填入的文字', 1).replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\n+$/, '');
  if (!clean.trim()) refuse('填入的文字无效或过长。');
  return clean;
}
// Editor positions are 1-based; anything else means "not given".
const position = value => Number.isSafeInteger(value) && value >= 1 && value <= 10000000 ? value : 0;

// Permission checks, argument validation and result shaping for every plugin call. No Electron here.
class Api {
  constructor({ granted, backends, panel, now = Date.now }) {
    Object.assign(this, { granted, backends: backends || {}, panel, now });
  }
  // `plugin` is { id, panels: [ids], commands: [ids] } as decided by the main process; `emit` delivers an event to its host.
  state(plugin, emit) {
    return { plugin, emit, usage: null, queue: Promise.resolve(), commands: new Set(), outputs: new Map(),
      sessions: null, refreshing: false, stale: false,
      notes: new Limiter(LIMITS.notifications, LIMITS.minute, this.now),
      gesture: -Infinity, spent: -Infinity, moves: new Limiter(LIMITS.navigations, LIMITS.navigationsWindow, this.now),
      calls: new Limiter(LIMITS.calls, LIMITS.callsWindow, this.now) };
  }
  allowed(id, permission) {
    let grants;
    try { grants = this.granted(id); } catch { grants = []; }
    return PERMISSIONS.has(permission) && Array.isArray(grants) && grants.includes(permission);
  }
  require(state, permission) {
    if (!this.allowed(state.plugin.id, permission)) refuse('插件没有 ' + permission + ' 权限');
  }
  // The user just acted on this plugin: clicked in its panel or chose one of its commands.
  // `sure`: a command chosen in the main window, which is one act by itself. A panel's word rests on
  // the browser's notion of a recent click, which outlives the click.
  gesture(state, sure = false) { const now = this.now(); if (sure || now - state.spent >= LIMITS.rest) state.gesture = now; }
  // One navigation or fill for each such act, and only shortly after it: a plugin in the background
  // can neither move the user around nor put text under their hands.
  act(state, message) {
    const now = this.now();
    if (now - state.gesture > LIMITS.gesture) refuse(message);
    state.gesture = -Infinity; state.spent = now;
  }
  navigation(state) {
    if (this.now() - state.gesture > LIMITS.gesture) refuse('只能在用户刚操作过本插件的面板或命令之后导航。');
    if (!state.moves.take()) refuse('导航过于频繁。');
    this.act(state, '只能在用户刚操作过本插件的面板或命令之后导航。');
  }
  backend(group, name) {
    const target = name ? this.backends[group]?.[name] : this.backends[group];
    if (typeof target !== 'function') refuse('此接口不可用。');
    return name ? target.bind(this.backends[group]) : target;
  }
  release(state) {
    for (const stop of state.outputs.values()) try { stop(); } catch {}
    state.outputs.clear();
    try { state.sessions?.(); } catch {}
    state.sessions = null;
    state.commands.clear();
  }
  // Never throws: the reply is { ok, value } or { ok: false, error }.
  async call(state, method, args) {
    try {
      if (typeof method !== 'string' || !Array.isArray(args) || args.length > 4) refuse('参数错误。');
      if (!state.calls.take()) refuse('调用过于频繁。');
      const value = await this.run(state, method, args);
      return { ok: true, value };
    } catch (error) { return { ok: false, error: explain(error) }; }
  }
  async run(state, method, args) {
    const { id } = state.plugin, [a, b, c] = args;
    switch (method) {
      case 'storage.get': case 'storage.set': case 'storage.delete': case 'storage.keys':
        // One at a time, so that two writes cannot both fit under the quota.
        return state.queue = state.queue.catch(() => {}).then(() => this.storage(state, method.slice(8), a, b));
      case 'panel.post':
        if (typeof a !== 'string' || !state.plugin.panels.includes(a)) refuse('未声明的面板。');
        if (typeof this.panel !== 'function') refuse('此接口不可用。');
        await this.panel(id, a, measure(b));
        return true;
      case 'commands.register':
        if (typeof a !== 'string' || !state.plugin.commands.includes(a)) refuse('命令未在清单中声明。');
        state.commands.add(a);
        return true;
      case 'sessions.list':
        this.require(state, 'sessions:read');
        return this.sessions();
      case 'sessions.focus': {
        this.require(state, 'navigate');
        const session = sessionId(a);
        this.navigation(state);
        await this.backend('navigate', 'focus')(id, session);
        return true;
      }
      case 'editor.open': {
        // Checked in full before the gesture is spent. The answer never says whether the file exists.
        this.require(state, 'navigate');
        const session = sessionId(a), file = relative(b);
        // The path is shown to the user when it cannot be opened.
        if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(file)) refuse('无效的相对路径。');
        if (c !== undefined && c !== null && (typeof c !== 'object' || Array.isArray(c))) refuse('参数错误。');
        this.navigation(state);
        await this.backend('navigate', 'open')(id, session, file, position(c?.line), position(c?.column));
        return true;
      }
      case 'sessions.watch': {
        this.require(state, 'sessions:read');
        if (state.sessions) return true;
        const subscribe = this.backend('sessions', 'subscribe');
        state.sessions = await subscribe(() => this.changed(state)) || (() => {});
        return true;
      }
      case 'terminal.tail': {
        this.require(state, 'terminal:read');
        if (!Number.isInteger(b) || b < 1 || b > LIMITS.tail) refuse('行数须为 1 到 ' + LIMITS.tail + ' 的整数。');
        return clip(await this.backend('terminal', 'tail')(sessionId(a), b), LIMITS.output);
      }
      case 'terminal.watch': {
        this.require(state, 'terminal:read');
        const session = sessionId(a);
        if (state.outputs.has(session)) return true;
        if (state.outputs.size >= LIMITS.watches) refuse('订阅的会话过多。');
        // Reserved before the backend answers, so that parallel calls cannot exceed the limit.
        state.outputs.set(session, () => {});
        try {
          const stop = await this.backend('terminal', 'subscribe')(session, data => {
            // Checked per event: a permission revoked later stops the stream at once.
            if (typeof data === 'string' && data && state.outputs.has(session) && this.allowed(id, 'terminal:read'))
              state.emit({ type: 'output', session, data: data.slice(0, LIMITS.output) });
          });
          if (state.outputs.has(session)) state.outputs.set(session, typeof stop === 'function' ? stop : () => {});
          else if (typeof stop === 'function') stop();
        } catch (error) { state.outputs.delete(session); throw error; }
        return true;
      }
      case 'terminal.unwatch': {
        const session = sessionId(a), stop = state.outputs.get(session);
        state.outputs.delete(session);
        try { stop?.(); } catch {}
        return true;
      }
      case 'terminal.send':
        this.require(state, 'terminal:write');
        await this.backend('terminal', 'send')(sessionId(a), text(b, LIMITS.input, '输入内容', 1));
        return true;
      case 'terminal.fill': {
        // The weaker permission is enough; a plugin that may type anything may also do this.
        // With only the weaker one, the text arrives when the user asked for it and not while they type.
        const weak = !this.allowed(id, 'terminal:write');
        if (weak) this.require(state, 'terminal:fill');
        const session = sessionId(a), words = filling(b);
        if (weak) this.act(state, '只能在用户刚操作过本插件的面板或命令之后填入文字。');
        await this.backend('terminal', 'fill')(session, words);
        return true;
      }
      case 'workspace.list': {
        this.require(state, 'workspace:read');
        const list = await this.backend('workspace', 'list')(sessionId(a), relative(b, true));
        return (Array.isArray(list) ? list : []).slice(0, LIMITS.entries)
          .map(item => ({ name: clip(item?.name, 1024), path: clip(item?.path, 4096), dir: item?.dir === true }));
      }
      case 'workspace.read': {
        this.require(state, 'workspace:read');
        const result = await this.backend('workspace', 'read')(sessionId(a), relative(b));
        const content = typeof result === 'string' ? result : result?.text;
        if (typeof content !== 'string' || content.length > LIMITS.text) refuse('无法读取此文件。');
        return content;
      }
      case 'workspace.write': {
        this.require(state, 'workspace:write');
        const session = sessionId(a), file = relative(b);
        if (typeof c !== 'string' || c.includes('\0') || bytes(c) > LIMITS.text) refuse('无效或过大的文本。');
        await this.backend('workspace', 'write')(session, file, c);
        return true;
      }
      case 'git.status': {
        this.require(state, 'git:read');
        const result = await this.backend('git', 'status')(sessionId(a));
        return { branch: clip(result?.branch, 400), files: (Array.isArray(result?.files) ? result.files : [])
          .slice(0, LIMITS.entries).map(file => ({ path: clip(file?.path, 4096), staged: file?.staged === true,
            unstaged: file?.unstaged === true, kind: clip(file?.kind, 2) })) };
      }
      case 'git.diff': {
        this.require(state, 'git:read');
        const result = await this.backend('git', 'diff')(sessionId(a), relative(b));
        return clip(typeof result === 'string' ? result : result?.text, LIMITS.diff);
      }
      case 'notify': {
        this.require(state, 'notifications');
        // Single-line, so that a plugin cannot lay out a notification that imitates the application's own.
        const clean = (value, max, label, min) => text(value, max, label, min).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').trim();
        const title = clean(a, 80, '标题', 1), body = clean(b, 400, '正文');
        if (!title) refuse('标题无效或过长。');
        // A session to show when the notification is clicked. Only a plugin that may know sessions names one.
        let session = '';
        if (c !== undefined && c !== null) { this.require(state, 'sessions:read'); session = sessionId(c); }
        if (!state.notes.take()) refuse('通知过于频繁：每分钟最多 ' + LIMITS.notifications + ' 条。');
        await this.backend('notify')(id, title, body, session);
        return true;
      }
      default: refuse('不支持的接口。');
    }
  }
  async sessions() {
    const list = await this.backend('sessions', 'list')();
    return (Array.isArray(list) ? list : []).slice(0, 1000).map(summary);
  }
  // Coalesced: a burst of changes produces one listing after the one in flight.
  async changed(state) {
    if (!state.sessions) return;
    if (state.refreshing) { state.stale = true; return; }
    state.refreshing = true;
    try {
      do {
        state.stale = false;
        const sessions = await this.sessions();
        if (state.sessions && this.allowed(state.plugin.id, 'sessions:read')) state.emit({ type: 'sessions', sessions });
      } while (state.stale);
    } catch {} finally { state.refreshing = false; }
  }
  async storage(state, op, key, value) {
    const { id } = state.plugin, store = name => this.backend('storage', name);
    if (state.usage === null) {
      let total = 0;
      const sizes = new Map();
      for (const name of [].concat(await store('keys')(id) || [])) {
        const saved = await store('get')(id, name);
        sizes.set(name, bytes(String(name)) + bytes(String(saved ?? '')));
        total += sizes.get(name);
      }
      Object.assign(state, { usage: total, sizes });
    }
    if (op === 'keys') return [...state.sizes.keys()];
    if (typeof key !== 'string' || !key || key.length > LIMITS.key || /[\u0000-\u001f\u007f]/.test(key)) refuse('无效的存储键。');
    if (op === 'get') {
      const saved = await store('get')(id, key);
      if (typeof saved !== 'string') return undefined;
      try { return JSON.parse(saved); } catch { return undefined; }
    }
    const before = state.sizes.get(key) || 0;
    if (op === 'delete') {
      await store('delete')(id, key);
      state.usage -= before;
      state.sizes.delete(key);
      return true;
    }
    let json;
    try { json = JSON.stringify(value); } catch {}
    if (typeof json !== 'string') refuse('值必须可以序列化为 JSON。');
    const size = bytes(key) + bytes(json);
    if (state.usage - before + size > LIMITS.storage) refuse('超出每个插件 1 MiB 的存储上限。');
    if (!before && state.sizes.size >= LIMITS.keys) refuse('存储键过多。');
    await store('set')(id, key, json);
    state.usage += size - before;
    state.sizes.set(key, size);
    return true;
  }
}

// ---- Host windows -----------------------------------------------------------

const DEFAULTS = { patience: 10000, ping: 2000, restarts: 3, period: 300000, pause: 300,
  preload: path.join(__dirname, 'host-preload.cjs') };

function describe(plugin) {
  const ids = list => (Array.isArray(list) ? list : []).map(item => typeof item === 'string' ? item : item?.id)
    .filter(id => typeof id === 'string' && NAME.test(id));
  if (!plugin || typeof plugin.id !== 'string' || !ID.test(plugin.id)) throw Error('无效的插件标识。');
  if (typeof plugin.directory !== 'string' || !path.isAbsolute(plugin.directory)) throw Error('无效的插件目录。');
  if (typeof plugin.main !== 'string' || !segments('/' + plugin.main)) throw Error('无效的插件入口。');
  return { id: plugin.id, key: lower(plugin.id), host: hostname(plugin.id), version: clip(plugin.version, 64),
    directory: plugin.directory, main: plugin.main, panels: ids(plugin.panels), commands: ids(plugin.commands) };
}

class Hosts {
  // granted(id) -> string[]: permissions granted now, asked on every call and every event.
  // backends: see the Api switch. panel(id, panelId, data): deliver to the main window.
  // failed(id, reason): the host was stopped for good; reason is 'unresponsive', 'restarts' or 'load'.
  constructor({ granted, backends, panel, failed, options = {}, electron = require('electron') }) {
    this.options = { ...DEFAULTS, ...options };
    this.electron = electron;
    this.granted = granted;
    this.failed = failed || (() => {});
    this.api = new Api({ granted, backends, panel });
    this.records = new Map();
    this.owners = new Map();
    this.history = new Map();
    this.prepared = new WeakSet();
    this.timer = null;
    this.ticked = 0;
    electron.ipcMain.handle(CHANNEL, (event, method, args) => this.receive(event, method, args));
  }
  running(id) { return this.records.has(lower(id)); }
  // For the integrator's own diagnostics and the smoke test; never hand it to a renderer.
  contents(id) { return this.records.get(lower(id))?.web || null; }

  async start(plugin) {
    const record = { ...describe(plugin), closing: false, seen: Date.now(), win: null, web: null, state: null };
    this.stop(record.id);
    this.records.set(record.key, record);
    this.watch();
    await this.open(record);
    return true;
  }
  stop(id) {
    const record = this.records.get(lower(id));
    if (!record) return false;
    this.records.delete(record.key);
    this.close(record);
    if (!this.records.size && this.timer) { clearInterval(this.timer); this.timer = null; }
    return true;
  }
  shutdown() {
    for (const record of [...this.records.values()]) this.stop(record.id);
    this.electron.ipcMain.removeHandler(CHANNEL);
  }
  // A command chosen in the main window. The handler runs in the host; nothing comes back.
  invoke(id, commandId) {
    const record = this.records.get(lower(id));
    if (!record?.state || typeof commandId !== 'string' || !record.state.commands.has(commandId)) throw Error('插件没有注册此命令。');
    this.api.gesture(record.state, true);
    this.send(record, { type: 'command', command: commandId });
    return true;
  }
  // Panel -> host. The caller must already have tied `id` and `panel` to the frame that sent the message.
  // `gesture`: the main window saw that the user had just acted inside that frame.
  relay(id, panel, data, gesture = false) {
    const record = this.records.get(lower(id));
    if (!record?.state) throw Error('插件未在运行。');
    if (typeof panel !== 'string' || !record.panels.includes(panel)) throw Error('未声明的面板。');
    const message = measure(data);
    if (gesture === true) this.api.gesture(record.state);
    this.send(record, { type: 'panel', panel, data: message });
    return true;
  }
  // Lets a session (the main window's) load panel pages of running plugins. Never the host page, never network access.
  serve(session) {
    registerProtocol(session, host => {
      const record = this.records.get(identity(host));
      return record ? { directory: record.directory } : null;
    });
  }

  send(record, event) {
    try { if (record.web && !record.web.isDestroyed()) record.web.send(EVENTS, event); } catch {}
  }
  // The plugin is whoever owns the sending window. Nothing in the message can change that.
  receive(event, method, args) {
    const record = this.owners.get(event.sender);
    let frame = null;
    try { frame = event.senderFrame; } catch {}
    if (!record || record.closing || this.records.get(record.key) !== record || record.web !== event.sender ||
        !frame || frame !== event.sender.mainFrame || !String(frame.url).startsWith(SCHEME + '://' + record.host + '/'))
      return { ok: false, error: '来源错误。' };
    record.seen = Date.now();
    if (method === 'pong') return { ok: true };
    return this.api.call(record.state, method, args);
  }

  prepare(session, record) {
    if (this.prepared.has(session)) return;
    this.prepared.add(session);
    // Looked up per request: the session object outlives a stopped host and is reused by the next one.
    const current = () => this.records.get(identity(record.host));
    registerProtocol(session, host => {
      const now = current();
      return now && host === now.host ? { directory: now.directory, main: now.main, network: this.granted(now.id) } : null;
    }, true);
    session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.setPermissionCheckHandler(() => false);
    session.setDevicePermissionHandler(() => false);
    session.setDisplayMediaRequestHandler(null);
    session.setSpellCheckerEnabled(false);
    session.on('will-download', (event, item) => { event.preventDefault(); try { item.cancel(); } catch {} });
    session.webRequest.onBeforeRequest((details, callback) => {
      const now = current();
      let hosts = [];
      try { hosts = now ? network(this.granted(now.id)) : []; } catch {}
      callback({ cancel: !now || !permitted(details.url, now.host, hosts) });
    });
  }
  async open(record) {
    const { BrowserWindow, session } = this.electron;
    const partition = session.fromPartition('plugin:' + record.host, { cache: false });
    this.prepare(partition, record);
    await this.route(partition, network(this.granted(record.id)));
    if (this.records.get(record.key) !== record || record.closing) return;
    const info = encodeURIComponent(JSON.stringify({ id: record.id, version: record.version }));
    const win = new BrowserWindow({ show: false, width: 320, height: 240, focusable: false, skipTaskbar: true,
      paintWhenInitiallyHidden: false, webPreferences: { preload: this.options.preload, session: partition,
        sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInWorker: false,
        nodeIntegrationInSubFrames: false, webviewTag: false, webSecurity: true, allowRunningInsecureContent: false,
        devTools: false, disableDialogs: true, spellcheck: false, navigateOnDragDrop: false, enableWebSQL: false,
        webgl: false, backgroundThrottling: false, autoplayPolicy: 'user-gesture-required',
        additionalArguments: ['--agentterm-plugin=' + info] } });
    const web = win.webContents;
    Object.assign(record, { win, web, seen: Date.now(), state: this.api.state(record, event => this.send(record, event)) });
    this.owners.set(web, record);
    web.setAudioMuted(true);
    web.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    web.setWindowOpenHandler(() => ({ action: 'deny' }));
    for (const name of ['will-navigate', 'will-frame-navigate', 'will-redirect', 'will-attach-webview', 'will-prevent-unload'])
      web.on(name, event => event.preventDefault());
    // Without this Electron answers a certificate request with the user's first client certificate.
    web.on('select-client-certificate', (event, _url, _list, callback) => { event.preventDefault(); callback(); });
    web.on('login', (event, _details, _info, callback) => { event.preventDefault(); callback(); });
    web.on('render-process-gone', () => this.crashed(record, web));
    web.on('unresponsive', () => { if (record.web === web) this.fail(record, 'unresponsive'); });
    web.on('did-fail-load', (_event, code, _text, _url, main) => {
      if (main && code !== -3 && record.web === web) this.fail(record, 'load');
    });
    // Only the application quitting closes a window nobody can see: not a crash, so no restart.
    win.on('closed', () => { if (record.web === web) this.stop(record.id); });
    win.loadURL(SCHEME + '://' + record.host + '/').catch(() => {});
  }
  // Anything that does not pass through webRequest (WebRTC over TCP, preconnects) meets a dead
  // proxy. Granted hosts keep the route the system would give them, fixed when the host starts.
  async route(partition, hosts) {
    const dead = 'PROXY 127.0.0.1:1', routes = {};
    for (const host of hosts) {
      const route = await (this.options.system || this.electron.session.defaultSession).resolveProxy('https://' + host + '/').catch(() => 'DIRECT');
      routes[host] = typeof route === 'string' && /^[A-Za-z0-9 .:;\[\]-]{1,400}$/.test(route) ? route : 'DIRECT';
    }
    // `<-loopback>` removes Chromium's implicit exemption of local addresses.
    const fixed = { mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:1', proxyBypassRules: [...hosts, '<-loopback>'].join(';') };
    if (Object.values(routes).every(route => route === 'DIRECT')) return partition.setProxy(fixed);
    // Only a script can send some hosts through the user's proxy and the rest nowhere. Chromium
    // answers local addresses before asking the script, so this form leaves WebRTC over TCP to
    // this machine open; it is used only when a granted host would otherwise be unreachable.
    const script = 'function FindProxyForURL(url, host) { var routes = ' + JSON.stringify(routes) +
      '; return Object.prototype.hasOwnProperty.call(routes, host) ? routes[host] : ' + JSON.stringify(dead) + '; }';
    await partition.setProxy({ mode: 'pac_script', pacScript: 'data:application/x-ns-proxy-autoconfig,' + encodeURIComponent(script) });
    // A script that fails to load means no proxy at all, so its effect is checked rather than assumed.
    const probe = await partition.resolveProxy('https://unlisted.invalid/').catch(() => '');
    if (probe !== dead) await partition.setProxy(fixed);
  }
  // Ends the window and everything the plugin had subscribed to. The record may be reopened afterwards.
  close(record, again = false) {
    const { win, web, state } = record;
    record.closing = !again;
    Object.assign(record, { win: null, web: null, state: null });
    if (state) this.api.release(state);
    if (web) this.owners.delete(web);
    try {
      if (web && !web.isDestroyed()) {
        web.removeAllListeners('render-process-gone');
        // destroy() alone can leave a renderer that is stuck in a loop running for a while.
        try { web.forcefullyCrashRenderer(); } catch {}
      }
      if (win && !win.isDestroyed()) { win.removeAllListeners('closed'); win.destroy(); }
    } catch {}
    if (!again) try {
      this.electron.session.fromPartition('plugin:' + record.host, { cache: false }).clearStorageData().catch(() => {});
    } catch {}
  }
  fail(record, reason) {
    if (this.records.get(record.key) !== record) return;
    this.stop(record.id);
    try { this.failed(record.id, reason); } catch {}
  }
  crashed(record, web) {
    if (record.web !== web || record.closing || this.records.get(record.key) !== record) return;
    const now = Date.now(), past = (this.history.get(record.key) || []).filter(time => now - time < this.options.period);
    if (past.length >= this.options.restarts) { this.history.set(record.key, past); return this.fail(record, 'restarts'); }
    // Kept across stop() and start(): switching a plugin off and on does not reset the count.
    this.history.set(record.key, [...past, now]);
    this.close(record, true);
    setTimeout(() => {
      if (this.records.get(record.key) === record && !record.web) this.open(record).catch(() => this.fail(record, 'load'));
    }, this.options.pause);
  }
  // Chromium only notices a hung page when input is waiting, which a hidden window never has,
  // so liveness is measured here: any message from the host counts, and pings ask for one.
  watch() {
    if (this.timer) return;
    this.ticked = Date.now();
    this.timer = setInterval(() => {
      const now = Date.now(), slept = now - this.ticked > this.options.ping * 3;
      this.ticked = now;
      for (const record of [...this.records.values()]) {
        if (!record.web) continue;
        // After system sleep or a long main-process stall the silence says nothing about the plugin.
        if (slept) record.seen = now;
        // One more interval, so that the page was silent for at least `patience` after a ping reached it.
        if (now - record.seen > this.options.patience + this.options.ping) this.fail(record, 'unresponsive');
        else this.send(record, { type: 'ping' });
      }
    }, this.options.ping);
    this.timer.unref?.();
  }
}

module.exports = { Hosts, Api, Limiter, Refusal, registerScheme, registerProtocol, serve, locate, segments,
  hostname, identity, origin, network, policy, permitted, explain, SCHEME, PRIVILEGES, LIMITS, CHANNEL, EVENTS };
