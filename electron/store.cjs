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
  load() {
    const row = this.db.prepare("SELECT value FROM settings WHERE key='layout'").get();
    const sessions = this.db.prepare('SELECT id,base,project,agent,title FROM sessions ORDER BY position').all();
    return { ...JSON.parse(row?.value ?? '{}'), sessions };
  }
  store({ projects, sessions, layout, folded }) {
    const { left, right, sidebar, inspector } = layout;
    const json = JSON.stringify({ projects, folded, layout: { left, right, sidebar, inspector } });
    if (!Array.isArray(sessions) || !Array.isArray(projects) || !Array.isArray(folded) ||
        Buffer.byteLength(json) > 4194304) throw Error('无效的布局。');
    this.db.exec('BEGIN');
    try {
      this.db.prepare("INSERT OR REPLACE INTO settings VALUES ('layout', ?)").run(json);
      this.db.exec('DELETE FROM sessions');
      const insert = this.db.prepare('INSERT INTO sessions VALUES (?,?,?,?,?,?)');
      sessions.forEach(({ id, base, project, agent, title }, index) => {
        if (!projects.includes(base) || typeof title !== 'string' || title.length > 256)
          throw Error('无效的会话。');
        insert.run(id, base, project, agent, title, index);
      });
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
