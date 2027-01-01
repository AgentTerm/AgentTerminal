'use strict';
// Download, verification and installation of plugin packages. See Docs/Plugins.md 4.3.
// Nothing here trusts the network: every address, redirect, size and byte is checked,
// and a package only reaches the plugin directory after the user has confirmed it.
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomBytes } = require('node:crypto');
const archive = require('./archive.cjs');

const MiB = 1024 * 1024;
const LIMITS = Object.freeze({
  archive: 20 * MiB, unpacked: 64 * MiB, entries: 2000, file: 16 * MiB,
  manifest: 256 * 1024, index: 2 * MiB, plugins: 2000, checksum: 1024,
});
const HOSTS = Object.freeze(['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);
const REDIRECTS = 5;
const REDIRECT = new Set([301, 302, 303, 307, 308]);
const PACKAGE = 'agentterm-plugin.tgz';
const MANIFEST = 'agentterm-plugin.json';
const ID = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const RANGE = /^>=(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
const TIERS = new Set(['official', 'listed']);
const LIVE_TICKETS = 8;

class InstallError extends Error {
  constructor(reason, message, detail) {
    super(message);
    this.name = 'InstallError';
    this.code = 'PLUGIN_INSTALL';
    this.reason = reason;
    if (detail) Object.assign(this, detail);
  }
}
const fail = (reason, message, detail) => new InstallError(reason, message, detail);
const show = text => '「' + String(text).replace(/[\u0000-\u001f\u007f]/g, '?').slice(0, 120) + '」';

function parseVersion(text) {
  if (typeof text !== 'string' || text.length > 64) return null;
  const match = VERSION.exec(text);
  return match && { numbers: [Number(match[1]), Number(match[2]), Number(match[3])], pre: match[4] ? match[4].split('.') : [] };
}

// Semantic-version ordering, including pre-release precedence. Returns -1, 0 or 1.
function compare(a, b) {
  const left = parseVersion(a), right = parseVersion(b);
  if (!left || !right) throw TypeError('Not a version: ' + (left ? b : a));
  for (let i = 0; i < 3; i += 1) if (left.numbers[i] !== right.numbers[i]) return left.numbers[i] < right.numbers[i] ? -1 : 1;
  if (!left.pre.length || !right.pre.length) return left.pre.length === right.pre.length ? 0 : left.pre.length ? -1 : 1;
  for (let i = 0; i < Math.max(left.pre.length, right.pre.length); i += 1) {
    const x = left.pre[i], y = right.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const nx = /^\d+$/.test(x), ny = /^\d+$/.test(y);
    if (nx && ny) return Number(x) < Number(y) ? -1 : 1;
    if (nx !== ny) return nx ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

function satisfies(range, version) {
  const match = typeof range === 'string' && RANGE.exec(range);
  if (!match || !parseVersion(match[1]) || !parseVersion(version)) return false;
  return compare(version, match[1]) >= 0;
}

// "." and ".." pass the pattern but would be collapsed when placed in a URL.
function validId(id) {
  if (typeof id !== 'string' || !ID.test(id)) return false;
  const repository = id.slice(id.indexOf('/') + 1);
  return repository !== '.' && repository !== '..';
}
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
// GitHub names are unique regardless of case, so one folder per plugin.
const defaultKey = id => id.toLowerCase().replace('/', '__');

function releaseUrl(id, version, file = PACKAGE) {
  return 'https://github.com/' + id + '/releases/download/v' + version + '/' + file;
}

// Accepts "owner/repo" or "https://github.com/owner/repo" (optionally ".git" or a
// trailing slash). Anything longer is refused rather than guessed at.
function parseRepository(input) {
  const bad = () => fail('repository', '无法识别这个仓库地址。请输入 GitHub 仓库地址，例如 https://github.com/owner/repo。');
  if (typeof input !== 'string' || input.length > 300) throw bad();
  let text = input.trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) {
    let url;
    try { url = new URL(text); } catch { throw bad(); }
    if (url.protocol !== 'https:') throw fail('protocol', '只支持 https:// 开头的 GitHub 仓库地址。');
    if (url.hostname !== 'github.com' || url.port || url.username || url.password || url.search || url.hash) throw bad();
    // The raw text, not url.pathname: URL parsing would already have collapsed "..".
    text = text.replace(/^https:\/\/github\.com\//i, '');
    if (text === input.trim()) throw bad();
  }
  text = text.replace(/\/$/, '').replace(/\.git$/i, '');
  if (!validId(text)) throw bad();
  return text;
}

function parseChecksum(buffer) {
  const match = /^([0-9a-f]{64})(?:[ \t]+\*?[^\r\n]{1,200})?\s*$/.exec(buffer.toString('utf8'));
  if (!match) throw fail('checksum-file', '这个 Release 的 ' + PACKAGE + '.sha256 格式不正确，无法校验插件包。请向插件作者反馈。');
  return match[1];
}

const text = (value, min, max) => typeof value === 'string' && value.length >= min && value.length <= max;

// One index entry, rebuilt field by field so nothing unexpected is passed on.
function indexEntry(raw, limits) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { id, latest } = raw;
  if (!validId(id) || !text(raw.name, 1, 60) || !text(raw.description, 1, 200)) return null;
  if (raw.author !== undefined && !text(raw.author, 0, 100)) return null;
  if (!TIERS.has(raw.tier)) return null;
  if (typeof raw.repository !== 'string' || !same(raw.repository, 'https://github.com/' + id)) return null;
  if (!latest || typeof latest !== 'object' || Array.isArray(latest)) return null;
  if (!parseVersion(latest.version)) return null;
  if (typeof latest.url !== 'string' || !same(latest.url, releaseUrl(id, latest.version))) return null;
  if (typeof latest.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(latest.sha256)) return null;
  if (!Number.isSafeInteger(latest.size) || latest.size < 1 || latest.size > limits.archive) return null;
  const range = latest.engines && latest.engines.agentterm;
  if (typeof range !== 'string' || !RANGE.test(range)) return null;
  const permissions = latest.permissions ?? [];
  if (!Array.isArray(permissions) || permissions.length > 32 || !permissions.every(item => text(item, 1, 300))) return null;
  const counts = latest.contributes ?? {};
  if (typeof counts !== 'object' || Array.isArray(counts)) return null;
  const contributes = {};
  for (const [key, count] of Object.entries(counts)) {
    if (!/^[A-Za-z]{1,32}$/.test(key) || !Number.isSafeInteger(count) || count < 0 || count > 1000) return null;
    contributes[key] = count;
  }
  if (latest.code !== undefined && typeof latest.code !== 'boolean') return null;
  return {
    id, name: raw.name, description: raw.description, author: raw.author ?? '', tier: raw.tier,
    repository: 'https://github.com/' + id,
    latest: { version: latest.version, url: releaseUrl(id, latest.version), sha256: latest.sha256, size: latest.size,
      engines: { agentterm: range }, permissions: [...permissions], contributes, code: latest.code === true },
  };
}

// Validates the index document. A malformed document is an error; a malformed entry
// is dropped so one bad record cannot hide every other plugin.
function parseIndex(buffer, limits = LIMITS) {
  const broken = () => fail('index', '插件索引的内容无法识别，可能是网络问题或索引正在更新。请稍后重试。');
  let data;
  try { data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer)); } catch { throw broken(); }
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.plugins)) throw broken();
  if (data.schema !== 1) throw fail('index-schema', '插件索引的格式版本不受支持。请更新 AgentTerm 后重试。');
  if (data.plugins.length > limits.plugins) throw broken();
  const generated = text(data.generated, 1, 40) && !Number.isNaN(Date.parse(data.generated)) ? data.generated : '';
  const plugins = [], seen = new Set();
  let skipped = 0;
  for (const raw of data.plugins) {
    const entry = indexEntry(raw, limits);
    if (!entry || seen.has(entry.id.toLowerCase())) { skipped += 1; continue; }
    seen.add(entry.id.toLowerCase());
    plugins.push(entry);
  }
  return { plugins, generated, skipped };
}

const quote = argument => /^[A-Za-z0-9_@%+=:,./-]+$/.test(argument) ? argument : JSON.stringify(argument);

// Every command line a plugin's declarative contributions can start, for the
// confirmation dialog. Each candidate executable is listed.
function commandLines(manifest) {
  const lines = new Set();
  const contributes = manifest.contributes && typeof manifest.contributes === 'object' ? manifest.contributes : {};
  for (const group of ['agents', 'languageServers']) {
    for (const item of Array.isArray(contributes[group]) ? contributes[group] : []) {
      if (!item || !Array.isArray(item.commands)) continue;
      const args = Array.isArray(item.args) ? item.args : [];
      for (const command of item.commands) lines.add([command, ...args].map(part => quote(String(part))).join(' '));
    }
  }
  return [...lines];
}

class Installer {
  // root: plugin directory (<userData>/Plugins). temp: scratch directory owned by the
  // installer, ideally on the same volume as root. store: { installed(), save(record) }.
  constructor({ root, temp, registryUrl, appVersion, fetch: fetcher = globalThis.fetch, validate, store,
    satisfies: engine = satisfies, key = defaultKey, extract = archive.extract, limits = {},
    timeout = 20_000, deadline = 300_000, ticketLife = 600_000, online = () => true, now = Date.now } = {}) {
    for (const [name, value] of Object.entries({ root, temp })) if (typeof value !== 'string' || !path.isAbsolute(value)) throw TypeError(name + ' must be an absolute path');
    if (typeof registryUrl !== 'string') throw TypeError('registryUrl must be a string');
    if (!parseVersion(appVersion)) throw TypeError('appVersion must be a version');
    for (const [name, value] of Object.entries({ fetch: fetcher, validate, satisfies: engine, key, extract, online, now })) if (typeof value !== 'function') throw TypeError(name + ' must be a function');
    if (!store || typeof store.installed !== 'function' || typeof store.save !== 'function') throw TypeError('store must provide installed() and save(record)');
    Object.assign(this, { root, temp, registryUrl, appVersion, fetch: fetcher, validate, store, satisfies: engine, key, extract, timeout, deadline, ticketLife, online, now });
    this.limits = { ...LIMITS, ...limits };
    this.tickets = new Map();
    this.cache = null;
  }

  // → { plugins: [entry…], generated, skipped }. Uses the network unless cached.
  async index({ refresh = false } = {}) {
    if (this.cache && !refresh) return this.cache;
    this.#requireOnline();
    let url;
    try { url = new URL(this.registryUrl); } catch { url = null; }
    if (!url || url.protocol !== 'https:' || url.username || url.password) throw fail('protocol', '插件索引地址不是有效的 https 地址，无法浏览插件。');
    // The index is a static file; a redirect would mean someone else is answering.
    const { buffer } = await this.#get(url, { limit: this.limits.index, hosts: [url.hostname], redirects: 0, what: '插件索引' });
    const parsed = parseIndex(buffer, this.limits);
    for (const plugin of parsed.plugins) plugin.compatible = this.satisfies(plugin.latest.engines.agentterm, this.appVersion);
    this.cache = parsed;
    return parsed;
  }

  // Downloads, verifies and unpacks into a scratch directory. Nothing is installed.
  // → { ticket, expires, id, manifest, tier, source, sha256, size, permissions,
  //     contributes, commands, code, update? }
  async prepare(request) {
    this.#requireOnline();
    const byId = request && typeof request.id === 'string';
    const byRepository = request && typeof request.repository === 'string';
    if (byId === byRepository) throw TypeError('prepare expects { id } or { repository }');
    let id, version, tier, sha256, url;
    if (byId) {
      if (!validId(request.id)) throw fail('repository', '插件标识 ' + show(request.id) + ' 不正确。');
      const entry = (await this.index()).plugins.find(plugin => same(plugin.id, request.id));
      if (!entry) throw fail('unknown', '索引里没有插件 ' + show(request.id) + '。请刷新插件列表后重试，或改用仓库地址安装。');
      ({ id, tier } = entry);
      ({ version, sha256, url } = entry.latest);
      this.#requireEngine(entry.latest.engines.agentterm, entry.name);
    } else {
      id = parseRepository(request.repository);
      ({ version, sha256 } = await this.#latest(id));
      tier = 'unlisted';
      // Pinned to the tag the checksum came from, so a release published between
      // the two requests cannot mix one version's checksum with another's package.
      url = releaseUrl(id, version);
    }
    const { buffer } = await this.#get(new URL(url), { limit: this.limits.archive, hosts: HOSTS, redirects: REDIRECTS, what: '插件包', start: { id, version, file: PACKAGE } });
    const actual = createHash('sha256').update(buffer).digest('hex');
    if (actual !== sha256) throw fail('checksum', '下载的插件包与发布的校验和不一致，可能下载不完整或文件被替换，已中止安装。请稍后重试；如果仍然失败，请向插件作者反馈。', { expected: sha256, actual });
    return this.#stage(buffer, { id, version, tier, sha256, source: url });
  }

  // Moves a prepared package into place and records it.
  // → { id, version, directory, tier, source, sha256, permissions, previous, replaced, stale }
  async commit(ticket) {
    const staged = this.#take(ticket);
    if (!staged) throw fail('ticket', '这次安装已过期或已取消，请重新点击安装。');
    if (staged.expires <= this.now()) {
      this.#discard(staged);
      throw fail('ticket', '这次安装已过期，请重新点击安装。');
    }
    const name = this.key(staged.id);
    if (typeof name !== 'string' || !/^[A-Za-z0-9._-]{1,160}$/.test(name) || name === '.' || name === '..') { this.#discard(staged); throw Error('Unsafe plugin directory name'); }
    const folder = path.join(this.root, name);
    const final = path.join(folder, staged.version);
    const unique = randomBytes(6).toString('hex');
    const incoming = path.join(folder, '.incoming-' + unique), aside = path.join(folder, '.replaced-' + unique);
    let replaced = false;
    const restore = () => {
      fs.rmSync(final, { recursive: true, force: true });
      if (replaced) fs.renameSync(aside, final);
    };
    try {
      fs.mkdirSync(folder, { recursive: true, mode: 0o755 });
      // Left behind only if an earlier install was interrupted mid-move.
      for (const entry of fs.readdirSync(folder)) if (/^\.(?:incoming|replaced)-/.test(entry)) fs.rmSync(path.join(folder, entry), { recursive: true, force: true });
      try { fs.renameSync(staged.directory, incoming); }
      catch (error) {
        if (error.code !== 'EXDEV') throw error;
        // Scratch space on another volume: copy next to the target first so the
        // final step is still a single rename.
        fs.cpSync(staged.directory, incoming, { recursive: true, errorOnExist: true, force: false });
      }
      if (fs.existsSync(final)) { fs.renameSync(final, aside); replaced = true; }
      try { fs.renameSync(incoming, final); }
      catch (error) { if (replaced) { fs.renameSync(aside, final); replaced = false; } throw error; }
    } catch (error) {
      fs.rmSync(incoming, { recursive: true, force: true });
      this.#discard(staged);
      throw fail('write', '无法把插件写入插件目录（' + (error.code || error.message) + '）。请确认磁盘空间和权限；如果正在更新，请先停用该插件后重试。', { cause: error });
    }
    this.#discard(staged);
    const record = { id: staged.id, version: staged.version, enabled: staged.previous ? (staged.previous.enabled ?? 1) : 1, tier: staged.tier,
      source: staged.source, sha256: staged.sha256, granted: [...staged.permissions], installed: this.now() };
    try { await this.store.save(record, { manifest: staged.manifest, directory: final }); }
    catch (error) {
      try { restore(); } catch { /* the original error is the one worth reporting */ }
      throw fail('store', '插件已下载，但无法保存安装记录，已撤销这次安装。请重试。', { cause: error });
    }
    const stale = [];
    const remove = target => { try { fs.rmSync(target, { recursive: true, force: true }); } catch { stale.push(target); } };
    if (replaced) remove(aside);
    for (const entry of fs.readdirSync(folder)) if (entry !== staged.version) remove(path.join(folder, entry));
    return { id: staged.id, version: staged.version, directory: final, tier: staged.tier, source: staged.source, sha256: staged.sha256,
      permissions: [...staged.permissions], previous: staged.previous ? staged.previous.version : null, replaced, stale };
  }

  // → { cancelled: boolean }
  async cancel(ticket) {
    const staged = this.#take(ticket);
    if (staged) this.#discard(staged);
    return { cancelled: Boolean(staged) };
  }

  // → [{ id, from, to }] for installed plugins with a newer compatible release.
  async updates() {
    this.#requireOnline();
    const installed = await this.#installed();
    if (!installed.length) return [];
    const { plugins } = await this.index({ refresh: true });
    const found = [];
    for (const record of installed) {
      const entry = plugins.find(plugin => same(plugin.id, record.id));
      let to = null;
      if (entry) {
        if (this.satisfies(entry.latest.engines.agentterm, this.appVersion)) to = entry.latest.version;
      } else {
        // Not in the index: the latest release tag is the only signal. One plugin
        // whose repository is gone must not fail the whole check.
        try { to = (await this.#latest(record.id)).version; } catch { to = null; }
      }
      if (to && compare(to, record.version) > 0) found.push({ id: record.id, from: record.version, to });
    }
    return found;
  }

  // Removes scratch directories from an earlier run. Call once at startup.
  sweep() {
    const live = new Set([...this.tickets.values()].map(staged => path.basename(staged.directory)));
    let names = [];
    try { names = fs.readdirSync(this.temp); } catch { return; }
    for (const name of names) if (name.startsWith('ticket-') && !live.has(name)) fs.rmSync(path.join(this.temp, name), { recursive: true, force: true });
  }

  // Cancels every pending install. Call on quit.
  dispose() {
    for (const ticket of [...this.tickets.keys()]) this.#discard(this.#take(ticket));
  }

  #requireOnline() {
    if (!this.online()) throw fail('offline', '插件联网已在设置里关闭。请在设置里允许插件访问网络后重试。');
  }

  #requireEngine(range, name) {
    if (!this.satisfies(range, this.appVersion))
      throw fail('engines', '插件 ' + show(name) + ' 需要 AgentTerm ' + range + '，当前版本是 ' + this.appVersion + '。请先更新 AgentTerm。');
  }

  async #installed() {
    const list = await this.store.installed();
    return (Array.isArray(list) ? list : []).filter(record => record && validId(record.id) && parseVersion(record.version));
  }

  // The latest release of a repository without the GitHub API: the checksum file is
  // requested through /releases/latest/download/, and the redirect names the tag.
  async #latest(id) {
    const start = new URL('https://github.com/' + id + '/releases/latest/download/' + PACKAGE + '.sha256');
    const { buffer, chain } = await this.#get(start, { limit: this.limits.checksum, hosts: HOSTS, redirects: REDIRECTS, what: '校验和文件',
      missing: '仓库 ' + show(id) + ' 没有可安装的 Release（找不到 ' + PACKAGE + '.sha256）。请确认仓库地址，或联系插件作者发布插件包。' });
    const tags = new Set();
    for (const hop of chain.slice(1)) {
      const url = new URL(hop);
      const match = url.hostname === 'github.com' && /^\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/agentterm-plugin\.tgz\.sha256$/.exec(url.pathname);
      if (!match) continue;
      // A renamed or transferred repository answers under its new name; the plugin
      // identity is the address, so the user has to ask for the new one explicitly.
      if (!same(match[1], id)) throw fail('moved', '仓库 ' + show(id) + ' 已改名或转移到 ' + show(match[1]) + '。请用新的仓库地址安装。');
      tags.add(match[2]);
    }
    const [tag] = tags;
    if (tags.size !== 1) throw fail('tag', '无法确认仓库 ' + show(id) + ' 最新 Release 的标签，因此不能核对插件版本，已中止。请稍后重试。');
    if (!tag.startsWith('v') || !parseVersion(tag.slice(1))) throw fail('tag', '仓库 ' + show(id) + ' 最新 Release 的标签 ' + show(tag) + ' 不是 v<版本号> 的形式。请联系插件作者按规范发布。');
    return { version: tag.slice(1), sha256: parseChecksum(buffer) };
  }

  #allowed(url, hosts) {
    if (url.protocol !== 'https:') throw fail('protocol', '下载地址 ' + show(url.href) + ' 不是 https，已中止。');
    if (!hosts.includes(url.hostname) || url.port || url.username || url.password)
      throw fail('host', '下载被指向了不受信任的地址 ' + show(url.host) + '，已中止。请稍后重试。');
  }

  // One resource, following redirects by hand so every hop is checked.
  async #get(start, { limit, hosts, redirects, what, missing, start: expected }) {
    if (expected) {
      const wanted = new URL(releaseUrl(expected.id, expected.version, expected.file));
      if (start.hostname !== 'github.com' || start.search || start.hash || !same(start.pathname, wanted.pathname))
        throw fail('host', '插件的下载地址不在它自己的仓库 Release 下，已中止。');
    }
    const controller = new AbortController();
    let timedOut = false;
    const expire = () => { timedOut = true; controller.abort(); };
    const aborted = new Promise((resolve, reject) => controller.signal.addEventListener('abort', () => reject(Error('aborted')), { once: true }));
    aborted.catch(() => {});
    const overall = setTimeout(expire, this.deadline);
    let idle;
    const touch = () => { clearTimeout(idle); idle = setTimeout(expire, this.timeout); };
    const slow = () => fail('timeout', '下载' + what + '超时。请检查网络后重试。');
    let reader = null;
    try {
      let url = start;
      const chain = [url.href];
      for (let hop = 0; ; hop += 1) {
        this.#allowed(url, hosts);
        touch();
        let response;
        try {
          // No credentials, cookies or referrer: only public addresses are read.
          response = await Promise.race([this.fetch(url.href, { method: 'GET', redirect: 'manual', credentials: 'omit', referrerPolicy: 'no-referrer',
            headers: { accept: '*/*' }, signal: controller.signal }), aborted]);
        } catch (error) {
          if (timedOut) throw slow();
          throw fail('network', '无法下载' + what + '（' + show(url.host) + ' 连接失败）。请检查网络后重试。', { cause: error });
        }
        if (!response || typeof response.status !== 'number') throw fail('network', '下载' + what + '时收到了无法识别的响应。');
        if (REDIRECT.has(response.status)) {
          if (response.body) response.body.cancel().catch(() => {});
          if (hop >= redirects) throw fail('redirects', '下载' + what + '时跳转次数过多，已中止。请稍后重试。');
          const location = response.headers.get('location');
          try { url = new URL(location, url); } catch { throw fail('redirects', '下载' + what + '时收到了无效的跳转地址，已中止。'); }
          if (!location) throw fail('redirects', '下载' + what + '时收到了无效的跳转地址，已中止。');
          chain.push(url.href);
          continue;
        }
        if (response.status !== 200) {
          if (response.body) response.body.cancel().catch(() => {});
          if (response.status === 404 && missing) throw fail('status', missing, { status: 404 });
          throw fail('status', '下载' + what + '失败（服务器返回 ' + response.status + '）。请稍后重试。', { status: response.status });
        }
        const large = () => fail('size', what + '超过大小上限（' + Math.ceil(limit / 1024) + ' KiB），已中止下载。');
        const declared = Number(response.headers.get('content-length'));
        if (declared > limit) { if (response.body) response.body.cancel().catch(() => {}); throw large(); }
        const parts = [];
        let total = 0;
        if (response.body) {
          reader = response.body.getReader();
          for (;;) {
            let step;
            try { step = await Promise.race([reader.read(), aborted]); }
            catch (error) {
              if (timedOut) throw slow();
              throw fail('network', '下载' + what + '时连接中断。请检查网络后重试。', { cause: error });
            }
            if (step.done) break;
            touch();
            total += step.value.length;
            // Counted as it arrives; the declared length is only a hint.
            if (total > limit) throw large();
            parts.push(Buffer.from(step.value));
          }
          reader = null;
        }
        return { buffer: Buffer.concat(parts), chain };
      }
    } finally {
      clearTimeout(overall);
      clearTimeout(idle);
      if (reader) reader.cancel().catch(() => {});
      controller.abort();
    }
  }

  async #stage(buffer, { id, version, tier, sha256, source }) {
    fs.mkdirSync(this.temp, { recursive: true, mode: 0o700 });
    const ticket = randomBytes(16).toString('hex');
    const directory = path.join(this.temp, 'ticket-' + ticket);
    try {
      const { files } = await this.extract(buffer, directory, this.limits);
      const sizes = new Map(files.map(file => [file.path, file.size]));
      const broken = detail => fail('manifest', '插件的清单 ' + MANIFEST + ' ' + detail + '，无法安装。请向插件作者反馈。');
      if (!sizes.has(MANIFEST)) throw broken('不在包的根目录');
      if (sizes.get(MANIFEST) > this.limits.manifest) throw broken('过大');
      let object, result;
      try { object = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(path.join(directory, MANIFEST)))); }
      catch { throw broken('不是有效的 JSON'); }
      try { result = this.validate(object); } catch { result = null; }
      const errors = result && Array.isArray(result.errors) ? result.errors : [];
      if (!result || errors.length || !result.manifest)
        throw broken('不符合规范' + (errors.length ? '（' + errors.slice(0, 5).map(String).join('；') + '）' : ''));
      const { manifest } = result;
      if (!validId(manifest.id) || !same(manifest.id, id))
        throw fail('id', '插件包自称是 ' + show(manifest.id) + '，但它来自仓库 ' + show(id) + '。插件只能从与标识相同的仓库安装，已中止。');
      if (manifest.version !== version)
        throw fail('version', '插件包里的版本是 ' + show(manifest.version) + '，但 Release 标明的是 ' + show(version) + '，已中止。请向插件作者反馈。');
      this.#requireEngine(manifest.engines && manifest.engines.agentterm, manifest.name ?? id);
      const entries = [manifest.main, ...(Array.isArray(manifest.panels) ? manifest.panels.map(panel => panel && panel.entry) : [])].filter(entry => entry !== undefined);
      for (const entry of entries) if (typeof entry !== 'string' || !sizes.has(entry)) throw broken('引用了包里不存在的文件 ' + show(entry));
      const previous = (await this.#installed()).find(record => same(record.id, id)) || null;
      const permissions = Array.isArray(manifest.permissions) ? manifest.permissions.map(String) : [];
      const staged = {
        // The stored identifier never changes case once installed: it is a primary key.
        ticket, directory, id: previous ? previous.id : manifest.id, version, tier, sha256, source, manifest, permissions, previous,
        expires: this.now() + this.ticketLife,
      };
      // One pending install per plugin, and a bound on disk used by abandoned ones.
      for (const other of [...this.tickets.values()]) if (same(other.id, staged.id)) this.#discard(this.#take(other.ticket));
      while (this.tickets.size >= LIVE_TICKETS) this.#discard(this.#take(this.tickets.keys().next().value));
      staged.timer = setTimeout(() => this.#discard(this.#take(ticket)), this.ticketLife);
      staged.timer.unref();
      this.tickets.set(ticket, staged);
      const summary = { ticket, expires: staged.expires, id: staged.id, manifest, tier, source, sha256, size: buffer.length, permissions: [...permissions],
        contributes: manifest.contributes ?? {}, commands: commandLines(manifest), code: typeof manifest.main === 'string' };
      if (previous) {
        const granted = Array.isArray(previous.granted) ? previous.granted : [];
        summary.update = { from: previous.version, to: version, added: permissions.filter(permission => !granted.includes(permission)) };
      }
      return summary;
    } catch (error) {
      fs.rmSync(directory, { recursive: true, force: true });
      throw error;
    }
  }

  #take(ticket) {
    const staged = typeof ticket === 'string' ? this.tickets.get(ticket) : null;
    if (!staged) return null;
    this.tickets.delete(ticket);
    clearTimeout(staged.timer);
    return staged;
  }

  #discard(staged) {
    if (staged) fs.rmSync(staged.directory, { recursive: true, force: true });
  }
}

module.exports = { Installer, InstallError, parseIndex, parseRepository, satisfies, compare, commandLines, LIMITS, HOSTS };
