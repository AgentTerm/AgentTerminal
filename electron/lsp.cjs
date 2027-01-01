'use strict';
// Semantic highlighting from language servers that are already installed on this machine.
//
// The window never talks to a server. It asks the main process for the tokens of one file;
// this module keeps the server process, the open documents and the protocol to itself.
// A server reads the project's build configuration and may run parts of it, so nothing
// starts until the user has switched language services on for that project.
// Only what highlighting needs is implemented: initialize, document sync with full text,
// textDocument/semanticTokens/full, and polite answers to the requests servers send back.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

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
const CAPABILITIES = {
  general: { positionEncodings: ['utf-16'] },
  textDocument: {
    synchronization: { dynamicRegistration: false, didSave: false, willSave: false, willSaveWaitUntil: false },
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

// One server process for one directory. JSON-RPC over stdio with Content-Length framing.
class Server {
  constructor(spec, file, root, env, changed) {
    Object.assign(this, { spec, file, root, changed });
    this.docs = new Map(); this.pending = new Map(); this.next = 1; this.buffer = Buffer.alloc(0);
    this.dead = false; this.reason = ''; this.legend = null; this.sync = 1;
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
    const provider = result?.capabilities?.semanticTokensProvider;
    const types = words(provider?.legend?.tokenTypes), modifiers = words(provider?.legend?.tokenModifiers);
    if (provider?.full && types && modifiers) this.legend = { types, modifiers };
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
      if (message.id === undefined || message.id === null) return; // Notifications: logs, progress, diagnostics.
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
  // Opens the document or replaces its text. Returns false when the text is needed but was not sent.
  update(uri, language, text) {
    const doc = this.docs.get(uri);
    if (!doc) {
      if (typeof text !== 'string') return false;
      this.docs.set(uri, { version: 1 });
      this.notify('textDocument/didOpen', { textDocument: { uri, languageId: language, version: 1, text } });
    } else if (typeof text === 'string') {
      this.notify('textDocument/didChange', { textDocument: { uri, version: ++doc.version }, contentChanges: [{ text }] });
    }
    return true;
  }
  close(uri) {
    if (this.docs.delete(uri)) this.notify('textDocument/didClose', { textDocument: { uri } });
  }
  end(reason) {
    if (this.dead) return;
    this.dead = true; this.reason = reason;
    for (const waiting of this.pending.values()) { clearTimeout(waiting.timer); waiting.reject(Error(reason || '语言服务器已停止。')); }
    this.pending.clear(); this.docs.clear();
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
  constructor({ enabled, environment = () => process.env, changed, servers = SERVERS, extra, idle = 120000 }) {
    Object.assign(this, { enabled, environment, changed, builtin: servers, extra, idle });
    this.running = new Map(); this.failures = new Map(); this.found = new Map();
  }
  get servers() { return this.extra ? merge(this.builtin, this.extra()) : this.builtin; }
  spec(language) { return this.servers.find(spec => spec.languages.includes(language)); }
  locate(spec) {
    const name = spec.id + '\0' + spec.commands.join('\0');
    const seen = this.found.get(name);
    if (seen && Date.now() - seen.at < 15000) return seen.file;
    const env = this.environment(), home = os.homedir();
    const file = executable(spec.commands, env, [home + '/go/bin', home + '/.cargo/bin', '/usr/local/go/bin']);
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
    const env = { ...this.environment() }, home = os.homedir();
    env.PATH = [...new Set([...(env.PATH || '').split(path.delimiter), home + '/go/bin', home + '/.cargo/bin', '/usr/local/go/bin'])].join(path.delimiter);
    server = new Server(spec, file, root, env, this.changed);
    server.base = base;
    server.onend = () => { if (!server.stopping) failed.push(Date.now()); clearTimeout(server.timer); };
    this.running.set(key, server);
    return server;
  }
  // {root, base, file, language, text?} → tokens of one file, or the reason there are none.
  async tokens({ root, base, file, language, text }) {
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
      if (!server.legend) return { state: 'unsupported', server: spec.id };
      const uri = pathToFileURL(file).href;
      if (!server.update(uri, language, text)) return { state: 'resync', server: spec.id };
      const result = await server.request('textDocument/semanticTokens/full', { textDocument: { uri } });
      const data = result?.data;
      if (!Array.isArray(data) || data.length % 5 || data.length > TOKENS || !data.every(n => Number.isInteger(n) && n >= 0))
        return { state: 'empty', server: spec.id };
      return { state: 'ok', server: spec.id, types: server.legend.types, modifiers: server.legend.modifiers, data };
    } catch (error) {
      // The server restarted or dropped the request because the text changed: the editor asks again.
      if (server.dead) return { state: 'failed', server: spec.id, message: error.message };
      return { state: 'retry', server: spec.id, message: error.message };
    } finally { this.rest(server); }
  }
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
