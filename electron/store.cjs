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
    const json = JSON.stringify({ projects, folded, layout: { left, right, sidebar, inspector, sort } });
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
