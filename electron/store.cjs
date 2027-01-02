'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { randomBytes } = require('node:crypto');

function identity(dir) {
  const s = fs.lstatSync(dir, { bigint: true });
  if (!s.isDirectory() || path.parse(dir).root === dir || fs.realpathSync.native(dir) !== dir)
    throw Error('请选择有效的项目目录。');
  return s.dev + '/' + s.ino;
}

class Store {
  constructor(home) {
    this.home = home;
    fs.mkdirSync(home, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path.join(home, 'workspace.sqlite'));
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS projects (path TEXT PRIMARY KEY, identity TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY, base TEXT NOT NULL, project TEXT NOT NULL,
        agent TEXT NOT NULL, title TEXT NOT NULL, position INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS worktrees (path TEXT PRIMARY KEY, base TEXT NOT NULL, origin TEXT NOT NULL);
      -- Sidebar management data lives in its own tables, so the sessions table keeps
      -- the shape earlier versions read and write, and a missing row means defaults.
      CREATE TABLE IF NOT EXISTS session_meta (
        id TEXT PRIMARY KEY, pinned INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0,
        created INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS project_meta (path TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', pinned INTEGER NOT NULL DEFAULT 0);
      -- Projects whose language servers may run. A missing row means off.
      CREATE TABLE IF NOT EXISTS language_projects (path TEXT PRIMARY KEY);
      -- Installed plugins. Ids compare without case, like the GitHub names they are. granted is a JSON array.
      CREATE TABLE IF NOT EXISTS plugins (
        id TEXT PRIMARY KEY COLLATE NOCASE, version TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
        tier TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', sha256 TEXT NOT NULL DEFAULT '',
        granted TEXT NOT NULL DEFAULT '[]', installed INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS plugin_storage (
        plugin TEXT NOT NULL COLLATE NOCASE, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (plugin, key)
      );
    `);
    this.db.prepare("INSERT OR IGNORE INTO settings VALUES ('secret', ?)").run(randomBytes(32).toString('hex'));
    this.secret = this.db.prepare("SELECT value FROM settings WHERE key='secret'").get().value;
  }
  authorize(selected) {
    const dir = fs.realpathSync.native(selected);
    this.db.prepare('INSERT OR REPLACE INTO projects VALUES (?, ?)').run(dir, identity(dir));
    return dir;
  }
  directory(dir) {
    if (typeof dir !== 'string' ||
        this.db.prepare('SELECT identity FROM projects WHERE path=?').get(dir)?.identity !== identity(dir))
      throw Error('请重新选择并信任项目目录。');
    return dir;
  }
  // Worktrees the app created: the commit each one started from, and its project.
  track(dir, base, origin) {
    this.db.prepare('INSERT OR REPLACE INTO worktrees VALUES (?,?,?)').run(dir, base, origin);
  }
  tree(dir) { return this.db.prepare('SELECT base,origin FROM worktrees WHERE path=?').get(dir); }
  // The directory a stored session works in: checkpoints are tied to it.
  session(id) { return this.db.prepare('SELECT project,base FROM sessions WHERE id=?').get(id); }
  users(dir) { return this.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE project=?').get(dir).n; }
  forget(dir) {
    this.db.exec('BEGIN');
    try {
      this.db.prepare('DELETE FROM worktrees WHERE path=?').run(dir);
      this.db.prepare('DELETE FROM projects WHERE path=?').run(dir);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  // Language servers read and may run a project's build configuration, so each project opts in.
  serves(dir) { return !!this.db.prepare('SELECT 1 AS yes FROM language_projects WHERE path=?').get(dir); }
  serve(dir, on) {
    this.directory(dir);
    this.db.prepare(on ? 'INSERT OR IGNORE INTO language_projects VALUES (?)' : 'DELETE FROM language_projects WHERE path=?').run(dir);
    return !!on;
  }
  // Small application settings. The connection secret and the layout have their own accessors.
  setting(key) {
    if (typeof key !== 'string' || key === 'secret' || key === 'layout') throw Error('无效的设置项。');
    return this.db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value;
  }
  setSetting(key, value) {
    if (typeof key !== 'string' || !/^[\w.-]{1,64}$/.test(key) || key === 'secret' || key === 'layout' ||
        typeof value !== 'string' || value.length > 4096) throw Error('无效的设置项。');
    this.db.prepare('INSERT OR REPLACE INTO settings VALUES (?, ?)').run(key, value);
  }
  // Installed plugins: what was installed from where, whether it is on, and which permissions were granted.
  plugins() {
    return this.db.prepare('SELECT id,version,enabled,tier,source,sha256,granted,installed FROM plugins ORDER BY id').all().map(row => {
      let granted = [];
      try { const list = JSON.parse(row.granted); if (Array.isArray(list)) granted = list.filter(item => typeof item === 'string'); } catch { /* Treated as nothing granted. */ }
      return { ...row, enabled: row.enabled === 1, granted };
    });
  }
  plugin(id) { return this.plugins().find(row => row.id.toLowerCase() === String(id).toLowerCase()); }
  // Adds a plugin or replaces its record on update. The id keeps the spelling of the manifest.
  pluginSave({ id, version, enabled = true, tier = '', source = '', sha256 = '', granted = [], installed = Date.now() }) {
    if (![id, version, tier, source, sha256].every(text => typeof text === 'string') || !id || !version ||
        !Array.isArray(granted) || !granted.every(item => typeof item === 'string') || !Number.isSafeInteger(installed))
      throw Error('无效的插件记录。');
    this.db.exec('BEGIN');
    try {
      this.db.prepare('DELETE FROM plugins WHERE id=?').run(id);
      this.db.prepare('INSERT INTO plugins (id,version,enabled,tier,source,sha256,granted,installed) VALUES (?,?,?,?,?,?,?,?)')
        .run(id, version, enabled ? 1 : 0, tier, source, sha256, JSON.stringify(granted), installed);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  pluginEnable(id, on) { return this.db.prepare('UPDATE plugins SET enabled=? WHERE id=?').run(on ? 1 : 0, id).changes > 0; }
  // Forgets the plugin together with everything it stored.
  pluginRemove(id) {
    this.db.exec('BEGIN');
    try {
      this.db.prepare('DELETE FROM plugin_storage WHERE plugin=?').run(id);
      const found = this.db.prepare('DELETE FROM plugins WHERE id=?').run(id).changes > 0;
      this.db.exec('COMMIT');
      return found;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  // A plugin's own key-value storage. `limit` bounds the bytes of all its keys and values together.
  pluginStorageGet(plugin, key) { return this.db.prepare('SELECT value FROM plugin_storage WHERE plugin=? AND key=?').get(plugin, key)?.value; }
  pluginStorageKeys(plugin) { return this.db.prepare('SELECT key FROM plugin_storage WHERE plugin=? ORDER BY key').all(plugin).map(row => row.key); }
  pluginStorageSet(plugin, key, value, limit = 1048576) {
    if (![plugin, key, value].every(text => typeof text === 'string') || !plugin || !key || key.length > 256) throw Error('无效的存储项。');
    const used = this.db.prepare('SELECT COALESCE(SUM(LENGTH(CAST(key AS BLOB))+LENGTH(CAST(value AS BLOB))),0) AS n FROM plugin_storage WHERE plugin=? AND key<>?').get(plugin, key).n;
    if (used + Buffer.byteLength(key) + Buffer.byteLength(value) > limit) throw Error('插件存储已满。');
    this.db.prepare('INSERT OR REPLACE INTO plugin_storage VALUES (?,?,?)').run(plugin, key, value);
  }
  pluginStorageDelete(plugin, key) { return this.db.prepare('DELETE FROM plugin_storage WHERE plugin=? AND key=?').run(plugin, key).changes > 0; }
  // Authorised directories that are still the directories that were authorised.
  roots() {
    return this.db.prepare('SELECT path FROM projects').all().map(row => row.path).filter(dir => {
      try { return this.directory(dir) === dir; } catch { return false; }
    });
  }
  load() {
    const row = this.db.prepare("SELECT value FROM settings WHERE key='layout'").get();
    const sessions = this.db.prepare(`SELECT s.id,s.base,s.project,s.agent,s.title,
      m.pinned,m.archived,m.created,m.used FROM sessions s LEFT JOIN session_meta m ON m.id=s.id ORDER BY s.position`).all()
      .map(({ pinned, archived, created, used, ...rest }) =>
        ({ ...rest, pinned: pinned === 1, archived: archived === 1, created: created ?? 0, used: used ?? 0 }));
    const names = {}, pins = [];
    for (const { path: dir, name, pinned } of this.db.prepare('SELECT path,name,pinned FROM project_meta').all()) {
      if (name) names[dir] = name;
      if (pinned) pins.push(dir);
    }
    return { ...JSON.parse(row?.value ?? '{}'), sessions, names, pins };
  }
  // names and pins are optional: a caller that does not know them leaves them as they are.
  store({ projects, sessions, layout, folded, names, pins }) {
    const { left, right, sidebar, inspector } = layout;
    const sort = ['manual', 'recent', 'state'].includes(layout.sort) ? layout.sort : 'manual';
    // The chosen plugin theme, by its global key. Absent means the built-in look.
    const theme = typeof layout.theme === 'string' && /^[\w.-]{1,150}\/[\w.-]{1,100}:[a-z0-9-]{1,40}$/.test(layout.theme) ? { theme: layout.theme } : {};
    // Pane sizes inside the inspector, and which side panes the user put away. Absent means the default.
    const panes = {};
    for (const key of ['tree', 'list', 'rows']) if (Number.isFinite(layout[key]) && layout[key] >= 0 && layout[key] <= 2000) panes[key] = layout[key];
    for (const key of ['treeOff', 'listOff']) if (layout[key] === true) panes[key] = true;
    const json = JSON.stringify({ projects, folded, layout: { left, right, sidebar, inspector, sort, ...panes, ...theme } });
    if (!Array.isArray(sessions) || !Array.isArray(projects) || !Array.isArray(folded) ||
        Buffer.byteLength(json) > 4194304) throw Error('无效的布局。');
    const plain = names !== undefined && (!names || typeof names !== 'object' || Array.isArray(names));
    if (plain || pins !== undefined && !Array.isArray(pins)) throw Error('无效的布局。');
    const stamp = value => Number.isSafeInteger(value) && value > 0 ? value : 0;
    this.db.exec('BEGIN');
    try {
      this.db.prepare("INSERT OR REPLACE INTO settings VALUES ('layout', ?)").run(json);
      this.db.exec('DELETE FROM sessions');
      this.db.exec('DELETE FROM session_meta');
      const insert = this.db.prepare('INSERT INTO sessions (id,base,project,agent,title,position) VALUES (?,?,?,?,?,?)');
      const meta = this.db.prepare('INSERT INTO session_meta (id,pinned,archived,created,used) VALUES (?,?,?,?,?)');
      sessions.forEach(({ id, base, project, agent, title, pinned, archived, created, used }, index) => {
        if (!projects.includes(base) || typeof title !== 'string' || title.length > 256)
          throw Error('无效的会话。');
        insert.run(id, base, project, agent, title, index);
        meta.run(id, pinned === true ? 1 : 0, archived === true ? 1 : 0, stamp(created), stamp(used));
      });
      if (names !== undefined || pins !== undefined) {
        const old = new Map(this.db.prepare('SELECT path,name,pinned FROM project_meta').all().map(row => [row.path, row]));
        this.db.exec('DELETE FROM project_meta');
        const save = this.db.prepare('INSERT INTO project_meta (path,name,pinned) VALUES (?,?,?)');
        for (const dir of new Set(projects)) {
          const name = names === undefined ? old.get(dir)?.name ?? '' : names[dir] ?? '';
          const pinned = pins === undefined ? old.get(dir)?.pinned === 1 : pins.includes(dir);
          if (typeof dir !== 'string' || typeof name !== 'string' || name.length > 256) throw Error('无效的项目。');
          if (name || pinned) save.run(dir, name, pinned ? 1 : 0);
        }
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return true;
  }
  close() { this.db.close(); }
}
module.exports = { Store };
