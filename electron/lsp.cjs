'use strict';
// Semantic highlighting, diagnostics, hover and go to definition from language servers that are
// already installed on this machine.
//
// The window never talks to a server. It asks the main process about one file of its project;
// this module keeps the server process, the open documents and the protocol to itself.
// A server reads the project's build configuration and may run parts of it, so nothing
// starts until the user has switched language services on for that project.
// Only this much is implemented: initialize, document sync with full text,
// textDocument/semanticTokens/full, publishDiagnostics, hover, definition, and polite answers
// to the requests servers send back. Everything a server says is reduced to plain, bounded
// data here, and a definition outside the project directory is never turned into a path.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');
const { tools } = require('./paths.cjs');

// Monaco language ids are also the LSP language ids for these.
const SERVERS = [
  { id: 'clangd', languages: ['c', 'cpp', 'objective-c'], commands: ['clangd'], args: ['--log=error'] },
  { id: 'sourcekit-lsp', languages: ['swift'], commands: ['sourcekit-lsp'], args: [] },
  // gopls only reports semantic tokens when asked to.
  { id: 'gopls', languages: ['go'], commands: ['gopls'], args: [], options: { semanticTokens: true } },
  { id: 'rust-analyzer', languages: ['rust'], commands: ['rust-analyzer'], args: [] },
  // Upstream pyright may not offer semantic tokens; that shows up as "unsupported".
  { id: 'python', languages: ['python'], commands: ['basedpyright-langserver', 'pyright-langserver'], args: ['--stdio'] }
];
const MESSAGE = 64 * 1024 * 1024, TEXT = 2 * 1024 * 1024, TOKENS = 2_500_000, LEGEND = 256;
// Markdown is parsed in the window in quadratic time at worst, so little of it is taken as such.
const PROBLEMS = 500, HOVER = 20_000, MARKDOWN = 6000, TARGETS = 20;
const CAPABILITIES = {
  general: { positionEncodings: ['utf-16'] },
  textDocument: {
    synchronization: { dynamicRegistration: false, didSave: false, willSave: false, willSaveWaitUntil: false },
    publishDiagnostics: { relatedInformation: false, versionSupport: true, codeDescriptionSupport: false, dataSupport: false,
      tagSupport: { valueSet: [1, 2] } },
    hover: { dynamicRegistration: false, contentFormat: ['markdown', 'plaintext'] },
    definition: { dynamicRegistration: false, linkSupport: true },
    semanticTokens: {
      dynamicRegistration: false, requests: { full: true, range: false }, formats: ['relative'],
      multilineTokenSupport: false, overlappingTokenSupport: false, augmentsSyntaxTokens: true,
      tokenTypes: ['namespace', 'type', 'class', 'enum', 'interface', 'struct', 'typeParameter', 'parameter', 'variable',
        'property', 'enumMember', 'event', 'function', 'method', 'macro', 'keyword', 'modifier', 'comment', 'string',
        'number', 'regexp', 'operator', 'decorator'],
      tokenModifiers: ['declaration', 'definition', 'readonly', 'static', 'deprecated', 'abstract', 'async',
        'modification', 'documentation', 'defaultLibrary']
    }
  },
  workspace: { workspaceFolders: true, configuration: true, semanticTokens: { refreshSupport: true } },
  window: { workDoneProgress: false }
};

function executable(names, env, extra = []) {
  const dirs = [...(env.PATH || '').split(path.delimiter), ...extra].filter(dir => path.isAbsolute(dir));
  for (const name of names) for (const dir of dirs) {
    const file = path.join(dir, name);
    try { if (fs.statSync(file).isFile()) { fs.accessSync(file, fs.constants.X_OK); return file; } } catch { /* next */ }
  }
  return '';
}
// Built-in servers plus the ones plugins contribute. A plugin adds languages; it never takes over
// one that is already served, by a built-in server or by a plugin listed before it.
function merge(builtin, extra) {
  const taken = new Set(builtin.flatMap(spec => spec.languages)), ids = new Set(builtin.map(spec => spec.id)), out = [...builtin];
  for (const spec of Array.isArray(extra) ? extra : []) {
    const languages = spec.languages.filter(language => !taken.has(language));
    if (!languages.length || ids.has(spec.id)) continue;
    for (const language of languages) taken.add(language);
    ids.add(spec.id);
    out.push({ ...spec, languages });
  }
  return out;
}
const words = list => Array.isArray(list) && list.length <= LEGEND &&
  list.every(word => typeof word === 'string' && word.length <= 64) ? list : null;

// Positions are UTF-16 code units, which is the protocol's default and what the editor counts in.
const count = n => Number.isInteger(n) && n >= 0 && n < 2 ** 31;
function span(range) {
  const from = range?.start, to = range?.end;
  return count(from?.line) && count(from?.character) && count(to?.line) && count(to?.character)
    ? { line: from.line, character: from.character, endLine: to.line, endCharacter: to.character } : null;
}
// publishDiagnostics → the fields the editor shows. Related locations are left out: they name files.
function problems(list) {
  const out = [];
  for (const item of Array.isArray(list) ? list : []) {
    const range = span(item?.range);
    if (!range || typeof item.message !== 'string') continue;
    out.push({ ...range, severity: [1, 2, 3, 4].includes(item.severity) ? item.severity : 1, message: item.message.slice(0, 2000),
      source: typeof item.source === 'string' ? item.source.slice(0, 100) : '',
      code: typeof item.code === 'string' || typeof item.code === 'number' ? String(item.code).slice(0, 100) : '',
      tags: Array.isArray(item.tags) ? item.tags.filter(tag => tag === 1 || tag === 2).slice(0, 2) : [] });
    if (out.length >= PROBLEMS) break;
  }
  return out;
}
// Hover contents are MarkupContent, a MarkedString or a list of those. A bare string is Markdown.
function hover(result) {
  const parts = [];
  let room = HOVER, marked = MARKDOWN;
  const add = (kind, value, language) => {
    if (typeof value !== 'string' || !value.trim() || room <= 0) return;
    value = value.slice(0, room); room -= value.length;
    // Longer than a hover is ever read: shown as written instead of parsed.
    if (kind === 'markdown' && (marked -= value.length) < 0) kind = 'code', language = '';
    parts.push(language === undefined ? { kind, value } : { kind, value, language });
  };
  const contents = result?.contents;
  for (const item of Array.isArray(contents) ? contents.slice(0, 50) : [contents]) {
    if (typeof item === 'string') add('markdown', item);
    else if (typeof item?.kind === 'string') add(item.kind === 'markdown' ? 'markdown' : 'plaintext', item.value);
    else if (typeof item?.language === 'string') add('code', item.value, /^[\w+#.-]{1,40}$/.test(item.language) ? item.language : '');
  }
  return { parts, range: span(result?.range) };
}
// Definition results are a Location, a list of them, or a list of LocationLinks.
// A target inside the root becomes a relative path; anything else only keeps its file name.
function targets(result, root) {
  const out = [];
  for (const item of (Array.isArray(result) ? result : [result]).slice(0, TARGETS)) {
    const uri = item?.targetUri ?? item?.uri, at = span(item?.targetSelectionRange ?? item?.targetRange ?? item?.range);
    if (typeof uri !== 'string' || !at) continue;
    let file = '', rel = '';
    try { file = fileURLToPath(uri); } catch { /* Not a file: a jar, a virtual document. */ }
    if (file) {
      // Servers answer with the real path; the root is one already.
      try { file = fs.realpathSync.native(file); } catch { /* Missing: still compared as it is. */ }
      rel = path.relative(root, file);
      if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) rel = '';
    }
    out.push(rel ? { path: rel.split(path.sep).join('/'), line: at.line, character: at.character }
      : { outside: true, name: path.basename(file || uri).slice(0, 200) });
  }
  return out;
}

// One server process for one directory. JSON-RPC over stdio with Content-Length framing.
class Server {
  constructor(spec, file, root, env, changed, published) {
    Object.assign(this, { spec, file, root, changed, published });
    this.docs = new Map(); this.pending = new Map(); this.latest = new Map(); this.next = 1; this.buffer = Buffer.alloc(0);
    this.dead = false; this.reason = ''; this.legend = null; this.sync = 1;
    this.features = { tokens: false, hover: false, definition: false }; this.foreign = false;
    // Its own process group, so that helpers a server starts (builds, indexers) end with it.
    this.child = spawn(file, spec.args, { cwd: root, env, stdio: ['pipe', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
    this.child.stdout.on('data', bytes => this.read(bytes));
    let tail = '';
    this.child.stderr.on('data', bytes => { tail = (tail + bytes).slice(-600); });
    this.child.stdin.on('error', () => {});
    this.child.on('error', error => this.end(error.message));
    this.child.on('exit', (code, signal) => this.end(this.stopping ? '' : '语言服务器已退出（' + (signal || code) + '）。' + tail.trim().split('\n').pop()));
    this.ready = this.start();
    this.ready.catch(() => {});
  }
  async start() {
    const uri = pathToFileURL(this.root).href;
    const result = await this.request('initialize', {
      processId: process.pid, clientInfo: { name: 'AgentTerm' }, rootUri: uri, rootPath: this.root,
      workspaceFolders: [{ uri, name: path.basename(this.root) }], capabilities: CAPABILITIES,
      initializationOptions: this.spec.options
    }, 30000);
    const offered = result?.capabilities || {}, provider = offered.semanticTokensProvider;
    const types = words(provider?.legend?.tokenTypes), modifiers = words(provider?.legend?.tokenModifiers);
    // Only UTF-16 was offered. A server that counts positions another way would put everything in the wrong place.
    this.foreign = offered.positionEncoding !== undefined && offered.positionEncoding !== 'utf-16';
    if (provider?.full && types && modifiers && !this.foreign) this.legend = { types, modifiers };
    // Each feature on its own: a server that only reports diagnostics is still worth connecting to.
    // Diagnostics are pushed and have no capability to look at.
    this.features = { tokens: !!this.legend, hover: !this.foreign && !!offered.hoverProvider, definition: !this.foreign && !!offered.definitionProvider };
    // 2 is incremental. Sending the whole text as one change is valid for both kinds.
    const sync = result?.capabilities?.textDocumentSync;
    this.sync = typeof sync === 'number' ? sync : sync?.change ?? 1;
    this.notify('initialized', {});
  }
  read(bytes) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, bytes]) : bytes;
    for (;;) {
      const head = this.buffer.indexOf('\r\n\r\n');
      if (head < 0) { if (this.buffer.length > 8192) this.kill('语言服务器的输出不符合协议。'); return; }
      const size = Number(/content-length:\s*(\d+)/i.exec(this.buffer.subarray(0, head).toString('latin1'))?.[1]);
      if (!Number.isSafeInteger(size) || size > MESSAGE) return this.kill('语言服务器的消息过大。');
      if (this.buffer.length < head + 4 + size) return;
      const body = this.buffer.subarray(head + 4, head + 4 + size);
      this.buffer = this.buffer.subarray(head + 4 + size);
      let message;
      try { message = JSON.parse(body.toString('utf8')); } catch { continue; }
      if (message && typeof message === 'object') this.handle(message);
    }
  }
  handle(message) {
    if (typeof message.method === 'string') {
      if (message.id === undefined || message.id === null) { // Notifications: logs and progress are dropped.
        if (message.method === 'textDocument/publishDiagnostics') this.diagnose(message.params);
        return;
      }
      // Requests from the server. Nothing here can run a command or touch a file.
      let result = null, error;
      switch (message.method) {
        case 'workspace/configuration': result = (Array.isArray(message.params?.items) ? message.params.items : []).map(() => null); break;
        case 'workspace/workspaceFolders': result = [{ uri: pathToFileURL(this.root).href, name: path.basename(this.root) }]; break;
        case 'workspace/semanticTokens/refresh': this.changed?.(this.root); break;
        case 'client/registerCapability': case 'client/unregisterCapability':
        case 'window/workDoneProgress/create': case 'window/showMessageRequest': break;
        default: error = { code: -32601, message: 'Method not supported' };
      }
      return this.write(error ? { jsonrpc: '2.0', id: message.id, error } : { jsonrpc: '2.0', id: message.id, result });
    }
    const waiting = this.pending.get(message.id);
    if (!waiting) return;
    this.pending.delete(message.id);
    clearTimeout(waiting.timer);
    if (message.error) waiting.reject(Object.assign(Error(String(message.error.message || '语言服务器报告了错误。').slice(0, 300)), { code: message.error.code }));
    else waiting.resolve(message.result);
  }
  write(message) {
    if (this.dead || !this.child.stdin.writable) return;
    const body = Buffer.from(JSON.stringify(message));
    this.child.stdin.write(Buffer.concat([Buffer.from('Content-Length: ' + body.length + '\r\n\r\n'), body]));
  }
  notify(method, params) { this.write({ jsonrpc: '2.0', method, params }); }
  request(method, params, timeout = 20000) {
    if (this.dead) return Promise.reject(Error(this.reason || '语言服务器未运行。'));
    const id = this.next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.notify('$/cancelRequest', { id });
        reject(Object.assign(Error('语言服务器响应超时。'), { code: 'timeout' }));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.write({ jsonrpc: '2.0', id, method, params });
    });
  }
  // A request where only the newest answer matters (hover, definition): the one before it is
  // cancelled, so that a fast-moving pointer does not queue work on the server.
  ask(method, params, timeout) {
    this.cancel(this.latest.get(method));
    const id = this.next, reply = this.request(method, params, timeout);
    this.latest.set(method, id);
    return reply.finally(() => { if (this.latest.get(method) === id) this.latest.delete(method); });
  }
  cancel(id) {
    const waiting = this.pending.get(id);
    if (!waiting) return;
    this.pending.delete(id);
    clearTimeout(waiting.timer);
    this.notify('$/cancelRequest', { id });
    waiting.reject(Object.assign(Error('请求已取消。'), { code: 'cancelled' }));
  }
  // Opens the document or replaces its text. Returns false when the text is needed but was not sent.
  // `name` is how the window calls the file and `mark` its version of the text; both are handed back
  // with diagnostics so that the window can tell which text they were computed for.
  update(uri, language, text, name, mark) {
    const doc = this.docs.get(uri);
    if (!doc) {
      if (typeof text !== 'string') return false;
      this.docs.set(uri, { version: 1, name, mark, file: fileURLToPath(uri) });
      this.notify('textDocument/didOpen', { textDocument: { uri, languageId: language, version: 1, text } });
    } else if (typeof text === 'string') {
      doc.mark = mark;
      this.notify('textDocument/didChange', { textDocument: { uri, version: ++doc.version }, contentChanges: [{ text }] });
    }
    return true;
  }
  // Diagnostics for a document that is open here. `late` says they were computed for an older text.
  diagnose(params) {
    if (this.foreign || typeof params?.uri !== 'string') return;
    let doc = this.docs.get(params.uri);
    if (!doc) {
      // Servers spell URIs their own way (escapes, drive letters): compare the paths.
      let file = '';
      try { file = fileURLToPath(params.uri); } catch { return; }
      for (const open of this.docs.values()) if (open.file === file) doc = open;
      if (!doc) return;
    }
    this.publish(doc, problems(params.diagnostics), Number.isInteger(params.version) && params.version !== doc.version);
  }
  publish(doc, items, late = false) {
    if (doc.name !== undefined) this.published?.({ root: this.root, path: doc.name, server: this.spec.id, version: doc.mark ?? null, late, items });
  }
  close(uri) {
    const doc = this.docs.get(uri);
    if (!doc) return;
    this.docs.delete(uri);
    this.notify('textDocument/didClose', { textDocument: { uri } });
    this.publish({ ...doc, mark: null }, []);
  }
  end(reason) {
    if (this.dead) return;
    this.dead = true; this.reason = reason;
    for (const waiting of this.pending.values()) { clearTimeout(waiting.timer); waiting.reject(Error(reason || '语言服务器已停止。')); }
    // What a server said about a file goes away with it.
    for (const doc of this.docs.values()) this.publish({ ...doc, mark: null }, []);
    this.pending.clear(); this.latest.clear(); this.docs.clear();
    this.onend?.();
  }
  kill(reason) {
    this.signal('SIGKILL');
    this.end(reason);
  }
  signal(name) {
    try { if (process.platform === 'win32') this.child.kill(name); else process.kill(-this.child.pid, name); }
    catch { try { this.child.kill(name); } catch { /* Already gone. */ } }
  }
  // Asks the server to leave, then makes sure it and its helpers are gone.
  async stop() {
    if (this.dead || this.stopping) return;
    this.stopping = true;
    await this.request('shutdown', null, 1500).catch(() => {});
    this.notify('exit');
    await new Promise(done => { const timer = setTimeout(done, 800); this.child.once('exit', () => { clearTimeout(timer); done(); }); });
    this.signal('SIGKILL');
    this.end('');
  }
}

class Languages {
  // enabled(base): has the user switched language services on for this project?
  // changed(root): a server asked for its tokens to be requested again.
  // extra(): server specs contributed by enabled plugins, read again on every use.
  // published({root, path, server, version, late, items}): diagnostics for an open file; an empty list clears them.
  constructor({ enabled, environment = () => process.env, changed, published, servers = SERVERS, extra, idle = 120000 }) {
    Object.assign(this, { enabled, environment, changed, published, builtin: servers, extra, idle });
    this.running = new Map(); this.failures = new Map(); this.found = new Map();
  }
  get servers() { return this.extra ? merge(this.builtin, this.extra()) : this.builtin; }
  spec(language) { return this.servers.find(spec => spec.languages.includes(language)); }
  locate(spec) {
    const name = spec.id + '\0' + spec.commands.join('\0');
    const seen = this.found.get(name);
    if (seen && Date.now() - seen.at < 15000) return seen.file;
    // The same install locations as for assistants, also when the environment was not built by terminal.cjs.
    const env = this.environment();
    const file = executable(spec.commands, env, tools(os.homedir(), env));
    this.found.set(name, { file, at: Date.now() });
    return file;
  }
  // What the editor shows: is the service on, and which servers exist on this machine.
  status(base) {
    return { enabled: !!this.enabled(base), servers: this.servers.map(spec => ({ id: spec.id, languages: spec.languages,
      installed: !!this.locate(spec), running: [...this.running.values()].some(s => s.spec.id === spec.id && s.base === base && !s.dead) })) };
  }
  server(spec, root, base) {
    const key = root + '\0' + spec.id;
    let server = this.running.get(key);
    if (server && !server.dead) return server;
    const file = this.locate(spec);
    if (!file) return null;
    // A server that keeps dying is left alone for a while instead of being restarted on every keystroke.
    const failed = (this.failures.get(key) || []).filter(at => Date.now() - at < 300000);
    this.failures.set(key, failed);
    if (failed.length >= 3) throw Error((server?.reason || '语言服务器反复退出。') + ' 五分钟内不再重试。');
    const env = { ...this.environment() };
    env.PATH = [...new Set([...(env.PATH || '').split(path.delimiter), ...tools(os.homedir(), env)])].join(path.delimiter);
    server = new Server(spec, file, root, env, this.changed, this.published);
    server.base = base;
    server.onend = () => { if (!server.stopping) failed.push(Date.now()); clearTimeout(server.timer); };
    this.running.set(key, server);
    return server;
  }
  // {root, base, file, language, text?, name?, mark?} → tokens of one file, or the reason there are none.
  // This is also what opens the file on the server and keeps its text current, so it is asked for
  // every served file, whether or not the server colours it.
  async tokens({ root, base, file, language, text, name, mark }) {
    const spec = this.spec(language);
    if (!spec) return { state: 'none' };
    if (typeof text === 'string' && Buffer.byteLength(text) > TEXT) return { state: 'large', server: spec.id };
    if (!this.enabled(base)) return { state: 'off', server: spec.id, installed: !!this.locate(spec) };
    let server;
    try { server = this.server(spec, root, base); } catch (error) { return { state: 'failed', server: spec.id, message: error.message }; }
    if (!server) return { state: 'missing', server: spec.id, commands: spec.commands };
    clearTimeout(server.timer);
    try {
      await server.ready;
      if (server.foreign) return { state: 'unsupported', server: spec.id };
      const uri = pathToFileURL(file).href, features = server.features;
      if (!server.update(uri, language, text, name, mark)) return { state: 'resync', server: spec.id };
      if (!server.legend) return { state: 'plain', server: spec.id, features };
      const result = await server.request('textDocument/semanticTokens/full', { textDocument: { uri } });
      const data = result?.data;
      if (!Array.isArray(data) || data.length % 5 || data.length > TOKENS || !data.every(n => Number.isInteger(n) && n >= 0))
        return { state: 'empty', server: spec.id, features };
      return { state: 'ok', server: spec.id, features, types: server.legend.types, modifiers: server.legend.modifiers, data };
    } catch (error) {
      // The server restarted or dropped the request because the text changed: the editor asks again.
      if (server.dead) return { state: 'failed', server: spec.id, message: error.message };
      return { state: 'retry', server: spec.id, features: server.features, message: error.message };
    } finally { this.rest(server); }
  }
  // What the server says about one position of a file it already has. Never starts a server and
  // never sends text: tokens() does both, and `mark` tells whether it has done so for this text.
  async at(feature, { root, base, file, language, line, character, mark }) {
    const spec = this.spec(language);
    if (!spec || !count(line) || !count(character)) return { state: 'none' };
    if (!this.enabled(base)) return { state: 'off' };
    const server = this.running.get(root + '\0' + spec.id);
    if (!server || server.dead) return { state: 'none' };
    try {
      await server.ready;
      if (!server.features[feature]) return { state: 'unsupported' };
      const uri = pathToFileURL(file).href, doc = server.docs.get(uri);
      if (!doc) return { state: 'none' };
      if (doc.mark !== mark) return { state: 'stale' };
      // Short waits: nobody looks at an answer that arrives later, and the editor never waits on these.
      const result = await server.ask('textDocument/' + feature, { textDocument: { uri }, position: { line, character } },
        feature === 'hover' ? 5000 : 10000);
      return feature === 'hover' ? { state: 'ok', ...hover(result) } : { state: 'ok', targets: targets(result, root) };
    } catch (error) {
      return { state: error.code === 'cancelled' ? 'cancelled' : 'failed', message: error.message };
    }
  }
  hover(args) { return this.at('hover', args); }
  definition(args) { return this.at('definition', args); }
  close({ root, file }) {
    const uri = pathToFileURL(file).href;
    for (const server of this.running.values()) if (server.root === root && !server.dead) { server.close(uri); this.rest(server); }
  }
  // A server with no open documents is stopped after a while.
  rest(server) {
    clearTimeout(server.timer);
    if (server.dead || server.docs.size) return;
    server.timer = setTimeout(() => { if (!server.docs.size) this.drop(server); }, this.idle);
    server.timer.unref?.();
  }
  drop(server) {
    clearTimeout(server.timer);
    for (const [key, value] of this.running) if (value === server) this.running.delete(key);
    return server.stop();
  }
  // Switching the service off for a project stops its servers, worktrees included.
  disable(base) {
    return Promise.all([...this.running.values()].filter(server => server.base === base).map(server => this.drop(server)));
  }
  // Stops servers whose specification is gone or changed, e.g. after a plugin was switched off or updated.
  prune() {
    const current = new Map(this.servers.map(spec => [spec.id, JSON.stringify(spec)]));
    return Promise.all([...this.running.values()].filter(server => current.get(server.spec.id) !== JSON.stringify(server.spec)).map(server => this.drop(server)));
  }
  shutdown() { return Promise.all([...this.running.values()].map(server => this.drop(server))); }
}

module.exports = { Languages, Server, SERVERS, executable, merge };
