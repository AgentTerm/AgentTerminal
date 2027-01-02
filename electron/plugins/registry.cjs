'use strict';
// Installed plugins: which ones exist, whether they are on, and what the enabled ones contribute.
// The database says what was installed; the manifest on disk says what it is. The manifest is
// validated again on every scan, so a file that was edited or damaged after installation makes
// the plugin contribute nothing and show a problem, instead of being trusted or taking the app down.
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { APP_VERSION, MANIFEST_NAME, MANIFEST_BYTES } = require('./config.cjs');
const { validate, satisfies, key, code, VERSION } = require('./manifest.cjs');
const { origin } = require('./host.cjs');

const KINDS = ['agents', 'languageServers', 'themes', 'snippets', 'templates', 'commands', 'panels'];

class Plugins extends EventEmitter {
  // home: the user data directory. store: electron/store.cjs. version: the running application.
  constructor({ home, store, version = APP_VERSION }) {
    super();
    Object.assign(this, { store, version, root: path.join(home, 'Plugins'), items: null });
  }
  // Reads one installed plugin from disk. Never throws: what is wrong becomes `problem`.
  read(row) {
    const item = { ...row, manifest: null, directory: '', problem: '' };
    try {
      if (!VERSION.test(row.version)) throw Error('安装记录里的版本号无效。');
      const directory = path.join(this.root, key(row.id), row.version), file = path.join(directory, MANIFEST_NAME);
      // Real directories and a real file all the way down: a link could lead outside the plugin folder.
      for (const dir of [this.root, path.dirname(directory), directory])
        if (!fs.lstatSync(dir).isDirectory()) throw Error('插件目录不是普通目录。');
      const stat = fs.lstatSync(file);
      if (!stat.isFile() || stat.size > MANIFEST_BYTES) throw Error('清单不是普通文件或超过 256 KiB。');
      let object;
      try { object = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { throw Error('清单不是有效的 JSON。'); }
      const { manifest, errors } = validate(object);
      if (!manifest) throw Error('清单无效：' + errors.slice(0, 3).join('；') + (errors.length > 3 ? ' 等 ' + errors.length + ' 处' : ''));
      if (key(manifest.id) !== key(row.id)) throw Error('清单里的标识与安装记录不一致。');
      if (manifest.version !== row.version) throw Error('清单里的版本与安装记录不一致。');
      item.manifest = manifest; item.directory = directory;
      if (!satisfies(manifest.engines.agentterm, this.version))
        item.problem = '需要 AgentTerm ' + manifest.engines.agentterm.slice(2) + ' 或更高版本，当前是 ' + this.version + '。';
    } catch (error) {
      item.problem = error.code === 'ENOENT' ? '插件文件缺失，请重新安装。' : error.message;
    }
    return item;
  }
  scan() { return this.items = this.store.plugins().map(row => this.read(row)); }
  all() { return this.items || this.scan(); }
  find(id) {
    // A record whose id is not an id is listed with its problem but can never be matched.
    const safe = value => { try { return key(value); } catch { return ''; } };
    const wanted = safe(id);
    return wanted ? this.all().find(item => safe(item.id) === wanted) : undefined;
  }
  // Plugins whose contributions are live: switched on and with nothing wrong.
  active() { return this.all().filter(item => item.enabled && item.manifest && !item.problem); }

  // What the window shows. Reads the disk again, so a repaired or damaged plugin is noticed.
  list() {
    return this.scan().map(({ id, version, enabled, tier, source, granted, manifest, problem }) => ({
      id: manifest?.id || id, name: manifest?.name || id, version, description: manifest?.description || '',
      enabled, tier, source, code: code(manifest), permissions: manifest?.permissions || [], granted,
      contributes: manifest ? { ...manifest.contributes, ...(manifest.panels ? { panels: manifest.panels.map(({ id, title }) => ({ id, title })) } : {}) } : {},
      ...(problem ? { problem } : {})
    }));
  }
  // Everything enabled plugins add, for the window. Entries are named by `key` only: what an
  // assistant or language server runs stays in the main process (see launcher() and servers()).
  contributions() {
    const out = Object.fromEntries(KINDS.map(kind => [kind, []]));
    for (const { manifest: m } of this.active()) {
      const c = m.contributes || {}, named = item => ({ key: m.id + ':' + item.id, plugin: m.id, id: item.id });
      // `install` carries the host name only, in its ASCII form, for the user to read: the address stays here and is opened by guide().
      for (const item of c.agents || []) out.agents.push({ ...named(item), name: item.name, ...(item.icon ? { icon: item.icon } : {}), ...(item.install ? { install: new URL(item.install).hostname } : {}) });
      for (const item of c.languageServers || []) out.languageServers.push({ ...named(item), languages: item.languages, ...(item.install ? { install: new URL(item.install).hostname } : {}) });
      for (const { id, ...rest } of c.themes || []) out.themes.push({ ...named({ id }), ...rest });
      // A plain shell snippet keeps its old shape; the newer fields appear only when they are used.
      for (const { id, target, ...rest } of c.snippets || []) out.snippets.push({ ...named({ id }), ...rest, ...(target && target !== 'shell' ? { target } : {}) });
      const own = new Set((c.agents || []).map(item => item.id));
      // A template names its own plugin's assistants by their short id; the window gets the global key.
      for (const item of c.templates || []) out.templates.push({ ...named(item), name: item.name, split: item.split,
        sessions: item.sessions.map(entry => ({ ...entry, agent: own.has(entry.agent) ? m.id + ':' + entry.agent : entry.agent })) });
      for (const item of c.commands || []) out.commands.push({ ...named(item), title: item.title });
      for (const item of m.panels || []) out.panels.push({ ...named(item), title: item.title,
        url: origin(m.id) + '/' + item.entry.split('/').map(encodeURIComponent).join('/') });
    }
    return out;
  }
  // What a plugin assistant starts: { commands, args }, or null when no enabled plugin offers it.
  launcher(agentKey) {
    const at = typeof agentKey === 'string' ? agentKey.lastIndexOf(':') : -1;
    if (at < 0) return null;
    const item = this.find(agentKey.slice(0, at));
    if (!item || !this.active().includes(item)) return null;
    const agent = (item.manifest.contributes?.agents || []).find(entry => entry.id === agentKey.slice(at + 1));
    return agent ? { commands: [...agent.commands], args: [...agent.args] } : null;
  }
  // The install instructions an assistant or language server of an enabled plugin declared: an
  // https:// address from its validated manifest, or '' when there is none.
  guide(itemKey) {
    const at = typeof itemKey === 'string' ? itemKey.lastIndexOf(':') : -1;
    if (at < 0) return '';
    const item = this.find(itemKey.slice(0, at));
    if (!item || !this.active().includes(item)) return '';
    const c = item.manifest.contributes || {};
    return [...(c.agents || []), ...(c.languageServers || [])].find(entry => entry.id === itemKey.slice(at + 1))?.install || '';
  }
  // Language servers in the shape of SERVERS in electron/lsp.cjs, with the global key as id.
  servers() {
    return this.active().flatMap(({ manifest: m }) => (m.contributes?.languageServers || []).map(item => ({
      id: m.id + ':' + item.id, languages: item.languages, commands: item.commands, args: item.args,
      ...(item.options ? { options: item.options } : {}) })));
  }
  // One installed plugin for the modules that run it: { id, version, enabled, granted, manifest, directory, problem }.
  get(id) { return this.find(id); }
  // The folder of the installed version, or '' when it is not installed or unreadable.
  directory(id) { return this.find(id)?.directory || ''; }

  enable(id, on) {
    const item = this.find(id);
    if (!item) throw Error('没有安装这个插件。');
    this.store.pluginEnable(item.id, on === true);
    this.refresh();
  }
  // Uninstalls: the record, everything the plugin stored, and every version on disk.
  remove(id) {
    const item = this.find(id);
    if (!item) throw Error('没有安装这个插件。');
    this.store.pluginRemove(item.id);
    const folder = path.join(this.root, key(item.id));
    // Only ever a direct child of the plugin folder. rm does not follow links.
    if (path.dirname(folder) === this.root) fs.rmSync(folder, { recursive: true, force: true });
    this.refresh();
  }
  // Read everything again and tell listeners. The installer calls this after writing a record.
  refresh() { this.scan(); this.emit('change'); }
  // Whether the user chose not to be asked again before the plugin panel reads the index. Off
  // until then: the panel asks on every visit, and nothing uses the network in the background.
  online() { return this.store.setting('plugins.online') === '1'; }
  allow(on) { this.store.setSetting('plugins.online', on === true ? '1' : '0'); this.emit('change'); }
  // The answer to pluginList.
  snapshot() { return { plugins: this.list(), contributions: this.contributions(), online: this.online() }; }
}
module.exports = { Plugins };
