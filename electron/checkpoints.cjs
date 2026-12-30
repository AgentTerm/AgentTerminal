'use strict';
// Checkpoints, independent of any assistant. The full state of a working
// directory (tracked changes plus untracked, non-ignored files) becomes a commit
// under refs/agentterm/checkpoints/<session>/<seq>. HEAD, branches, the user's
// index and, except for an explicit restore, the working tree are never touched:
// everything goes through a private copy of the index in a temporary directory.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { git, digest, resolveFile, DIFF } = require('./workspace.cjs');

const PREFIX = 'refs/agentterm/checkpoints/';
const REASONS = new Set(['prompt','resume','manual','restore','discard']);
// keep: checkpoints per session. file/total/count: untracked files larger than
// this, or beyond these totals, are left out of a checkpoint and reported.
const limits = { keep: 50, file: 20 << 20, total: 200 << 20, count: 20000, timeout: 30000, output: 32 << 20 };
const IDENT = { GIT_AUTHOR_NAME: 'AgentTerm', GIT_AUTHOR_EMAIL: 'checkpoints@agentterm.invalid',
  GIT_COMMITTER_NAME: 'AgentTerm', GIT_COMMITTER_EMAIL: 'checkpoints@agentterm.invalid' };

// Ref names are built only from these two validated parts.
function id(session) {
  if (typeof session !== 'string' || session.length !== 36 || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(session))
    throw Error('会话标识无效。');
  return session;
}
function number(seq) {
  if (!Number.isInteger(seq) || seq < 1 || seq > 999999999) throw Error('检查点序号无效。');
  return seq;
}
const refName = (session, seq) => PREFIX + id(session) + '/' + number(seq);

async function refs(root, session) {
  const prefix = PREFIX + id(session) + '/';
  const output = await git(root, ['for-each-ref',
    '--format=%(refname) %(objecttype) %(objectname) %(tree) %(committerdate:unix) %(contents:subject)', prefix]);
  const list = [];
  for (const line of output.split('\n')) {
    const match = line.startsWith(prefix) && line.slice(prefix.length)
      .match(/^([1-9]\d{0,8}) commit ([0-9a-f]{40,64}) ([0-9a-f]{40,64}) (\d+) AgentTerm checkpoint \[(\w+)\](?: skipped (\d+))?$/);
    if (match) list.push({ seq: Number(match[1]), commit: match[2], tree: match[3], time: Number(match[4]) * 1000,
      reason: REASONS.has(match[5]) ? match[5] : 'manual', skipped: Number(match[6] || 0) });
  }
  return list.sort((a, b) => a.seq - b.seq);
}
async function find(root, session, seq) {
  const list = await refs(root, session);
  const found = seq == null || seq === 0 ? list.at(-1) : list.find(item => item.seq === number(seq));
  if (!found) throw Error(list.length ? '此检查点已不存在，请刷新。' : '此会话还没有检查点。');
  return found;
}

// Untracked, non-ignored files that a checkpoint may hold. Nested repositories,
// special files and anything over the limits are skipped and reported.
async function loose(root, run) {
  const paths = [], skipped = [];
  let total = 0;
  for (const rel of (await run(['ls-files','--others','--exclude-standard','-z'])).split('\0').filter(Boolean)) {
    const stat = rel.endsWith('/') ? null : await fs.lstat(path.join(root, rel)).catch(() => null);
    if (!stat && !rel.endsWith('/')) continue; // vanished meanwhile
    const size = stat?.isFile() ? stat.size : 0;
    if (!stat || !stat.isFile() && !stat.isSymbolicLink() || size > limits.file || total + size > limits.total ||
        paths.length >= limits.count) { skipped.push(rel); continue; }
    total += size;
    paths.push(rel);
  }
  return { paths, skipped };
}

// Builds the tree of the current working directory in a private index and hands
// it to `use`. With `scratch`, new objects go to a throwaway object directory,
// so merely looking at a comparison leaves nothing behind in the repository.
async function snapshot(root, scratch, use) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'agentterm-checkpoint-'));
  try {
    const inside = async name => path.resolve(root, (await git(root, ['rev-parse','--git-path',name])).replace(/\n$/, ''));
    const env = { GIT_INDEX_FILE: path.join(temp, 'index') };
    // Starting from the user's index keeps its stat cache: unchanged files are not read again.
    // Git re-reads files whose mtime is not older than the index file itself, so the copy
    // must not look newer than the original, or an edit within the same second is missed.
    const index = await inside('index');
    const written = await fs.stat(index).catch(error => { if (error.code !== 'ENOENT') throw error; });
    if (written) {
      await fs.copyFile(index, env.GIT_INDEX_FILE);
      await fs.utimes(env.GIT_INDEX_FILE, written.atime, new Date(Math.floor(written.mtimeMs / 1000) * 1000));
    }
    if (scratch) {
      const objects = await inside('objects');
      if (!/[:;"]/.test(objects)) {
        env.GIT_OBJECT_DIRECTORY = path.join(temp, 'objects');
        env.GIT_ALTERNATE_OBJECT_DIRECTORIES = objects;
        await fs.mkdir(env.GIT_OBJECT_DIRECTORY);
      }
    }
    const run = (args, input = '', accepted = [0]) => git(root, args, accepted, input,
      { env, timeout: limits.timeout, max: limits.output });
    const found = await loose(root, run);
    await run(['-c','core.safecrlf=false','add','-u']);
    if (found.paths.length)
      await run(['-c','core.safecrlf=false','update-index','--add','--remove','-z','--stdin'], found.paths.join('\0') + '\0');
    const tree = (await run(['write-tree'])).trim();
    return await use({ tree, run, untracked: found.paths, skipped: found.skipped });
  } catch (error) {
    if (/超时|过大/.test(error.message)) throw Error('仓库过大或未跟踪文件过多，已跳过检查点：' + error.message);
    throw error;
  } finally { await fs.rm(temp, { recursive: true, force: true }); }
}

// `then` runs while the private index of the new checkpoint still exists.
async function create(root, session, reason, then) {
  if (!REASONS.has(reason)) throw Error('参数错误。');
  const prefix = PREFIX + id(session) + '/';
  return snapshot(root, false, async shot => {
    const list = await refs(root, session), last = list.at(-1);
    let saved;
    if (last?.tree === shot.tree) saved = { ...last, created: false };
    else {
      const seq = (last?.seq || 0) + 1;
      // Only the trigger is recorded. Prompts and terminal content never get here.
      const subject = 'AgentTerm checkpoint [' + reason + ']' + (shot.skipped.length ? ' skipped ' + shot.skipped.length : '');
      const commit = (await git(root, ['-c','commit.gpgsign=false','commit-tree',shot.tree,'-m',subject], [0], '', { env: IDENT })).trim();
      await git(root, ['update-ref',prefix + number(seq),commit,'']); // '' = must not exist yet
      for (const old of list.slice(0, Math.max(0, list.length + 1 - limits.keep)))
        await git(root, ['update-ref','-d',prefix + old.seq,old.commit]).catch(() => {});
      saved = { seq, commit, tree: shot.tree, time: Date.now(), reason, skipped: shot.skipped.length, created: true };
    }
    saved.skippedPaths = shot.skipped.slice(0, 20);
    saved.skipped = shot.skipped.length;
    return then ? then(shot, saved) : saved;
  });
}

// Files that differ between two trees: [{path, kind}] with kind A, M or D.
async function changes(shot, from, to) {
  if (from === to) return [];
  const parts = (await shot.run(['diff-tree','-r','--no-renames','--name-status','-z',from,to])).split('\0');
  const files = [];
  for (let i = 0; i + 1 < parts.length; i += 2) files.push({ path: parts[i + 1], kind: parts[i] === 'T' ? 'M' : parts[i] });
  return files;
}

async function list(root, session) {
  const all = (await refs(root, session)).reverse();
  if (!all.length) return { list: [], note: '' };
  let note = '';
  const counts = new Map();
  await snapshot(root, true, async shot => {
    for (const item of all) if (!counts.has(item.tree)) counts.set(item.tree, (await changes(shot, item.tree, shot.tree)).length);
    if (shot.skipped.length) note = '有 ' + shot.skipped.length + ' 个未跟踪文件过大或属于嵌套仓库，不在检查点范围内。';
  }).catch(error => { note = '无法统计改动文件数：' + error.message; });
  return { note, list: all.map(({ seq, time, reason, skipped, tree }) =>
    ({ seq, time, reason, skipped, changed: counts.get(tree) ?? null })) };
}

async function files(root, session, seq) {
  const target = await find(root, session, seq);
  return snapshot(root, true, async shot => ({ seq: target.seq, time: target.time, reason: target.reason,
    files: await changes(shot, target.tree, shot.tree), skipped: shot.skipped.length }));
}

// One file, checkpoint → working tree. The checkpoint's blob is put alone into a
// private index, so Git compares it with the file on disk without writing objects.
async function fileDiff(root, session, seq, rel) {
  const target = await find(root, session, seq);
  const { stat } = await resolveFile(root, rel, true);
  if (stat?.isDirectory()) throw Error('此路径是目录，请在终端处理。');
  const entry = (await git(root, ['ls-tree','-z',target.commit,'--',rel])).match(/^(\d{6}) (blob|commit) ([0-9a-f]{40,64})\t/);
  let text = '';
  if (!entry) { if (stat) text = await git(root, [...DIFF,'--no-index','--','/dev/null',rel], [0,1]); }
  else {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'agentterm-checkpoint-'));
    try {
      const extra = { env: { GIT_INDEX_FILE: path.join(temp, 'index') } };
      await git(root, ['update-index','--add','--cacheinfo',entry[1] + ',' + entry[3] + ',' + rel], [0], '', extra);
      text = await git(root, [...DIFF,'--',rel], [0], '', extra);
    } finally { await fs.rm(temp, { recursive: true, force: true }); }
  }
  return { text, version: digest('checkpoint\0' + target.commit + '\0' + text), seq: target.seq };
}

// What a restore would do to the working tree. `fresh` are files created after
// the checkpoint that Git does not track yet: they are listed apart because
// deleting them is the one step the user may opt out of.
function planOf(target, shot, changed) {
  const untracked = new Set(shot.untracked);
  const plan = { seq: target.seq, commit: target.commit, rewrite: [], create: [], remove: [], fresh: [] };
  for (const { path: file, kind } of changed)
    plan[kind === 'M' ? 'rewrite' : kind === 'D' ? 'create' : untracked.has(file) ? 'fresh' : 'remove'].push(file);
  const version = digest(JSON.stringify(plan));
  return { ...plan, version, skipped: shot.skipped.length };
}
async function plan(root, session, seq) {
  const target = await find(root, session, number(seq));
  return snapshot(root, true, async shot => planOf(target, shot, await changes(shot, target.tree, shot.tree)));
}

// A path the restore would write to that exists on disk without being part of
// the checkpoint just taken: an ignored or oversized file, or a directory that
// holds one. Git itself would silently replace ignored files, so this is checked here.
async function blocked(root, todo, keepFresh) {
  const leaving = new Set([...todo.remove, ...(keepFresh ? [] : todo.fresh)]);
  const inside = async dir => {
    for (const entry of await fs.readdir(path.join(root, dir), { withFileTypes: true })) {
      const rel = dir + '/' + entry.name;
      const found = entry.isDirectory() ? await inside(rel) : leaving.has(rel) ? '' : rel;
      if (found) return found;
    }
    return '';
  };
  for (const file of todo.create) {
    const parts = file.split('/');
    for (let n = 1; n <= parts.length; n++) {
      const rel = parts.slice(0, n).join('/');
      const stat = await fs.lstat(path.join(root, rel)).catch(() => null);
      if (!stat || !stat.isDirectory() && leaving.has(rel)) break;
      if (!stat.isDirectory()) return rel;
      const found = n === parts.length && await inside(rel);
      if (found) return found;
    }
  }
  return '';
}

// Restores files only. The state being left is checkpointed first, and the
// change is then applied as "that checkpoint → the target" in the private index.
// Nothing outside that fresh checkpoint is overwritten, and Git verifies the
// whole change before touching a file, so every restore can be undone.
async function restore(root, session, seq, version, keepFresh) {
  const target = await find(root, session, number(seq));
  if (typeof version !== 'string') throw Error('参数错误。');
  return create(root, session, 'restore', async (shot, saved) => {
    const todo = planOf(target, shot, await changes(shot, target.tree, shot.tree));
    if (todo.version !== version) throw Error('工作区在确认之后又有变化，请重新核对后再恢复。');
    let from = shot.tree;
    if (keepFresh && todo.fresh.length) {
      await shot.run(['update-index','--force-remove','-z','--stdin'], todo.fresh.join('\0') + '\0');
      from = (await shot.run(['write-tree'])).trim();
    }
    const foreign = await blocked(root, todo, keepFresh);
    if (foreign) throw Error('无法恢复：「' + foreign + '」不在检查点范围内（被 .gitignore 忽略或过大），恢复会覆盖它。已取消，未改动任何文件。');
    if (from !== target.tree) {
      await shot.run(['update-index','-q','--refresh'], '', [0,1]);
      await shot.run(['read-tree','-m','-u',from,target.tree]).catch(error => {
        throw Error('无法恢复：有文件刚被修改或会被覆盖。已取消，未改动任何文件。\n' + error.message);
      });
    }
    return { seq: target.seq, undo: saved.seq, rewritten: todo.rewrite.length, created: todo.create.length,
      removed: todo.remove.length + (keepFresh ? 0 : todo.fresh.length), kept: keepFresh ? todo.fresh.length : 0 };
  });
}

async function clear(root, session) {
  const prefix = PREFIX + id(session) + '/';
  let removed = 0;
  for (const item of await refs(root, session))
    await git(root, ['update-ref','-d',prefix + item.seq,item.commit]).then(() => removed++, () => {});
  return removed;
}

async function run(root, op, args, store) {
  const session = id(args.session);
  if (store) {
    // A session may only reach the checkpoints of its own working directory.
    // Clearing also works from the project a worktree session belongs to, and
    // for a session that was just removed.
    const row = store.session(session);
    if (op === 'checkpointClear' ? row && row.project !== root && row.base !== root : !row || row.project !== root)
      throw Error('会话不属于此目录，已拒绝操作。');
  }
  switch (op) {
    case 'checkpoint': {
      const { seq, time, reason, created, skipped, skippedPaths } = await create(root, session, args.reason || 'manual');
      return { seq, time, reason, created, skipped, skippedPaths };
    }
    case 'checkpoints': return list(root, session);
    case 'checkpointFiles': return files(root, session, args.seq);
    case 'checkpointDiff': return fileDiff(root, session, args.seq, args.path);
    case 'checkpointPlan': return plan(root, session, args.seq);
    case 'checkpointRestore': return restore(root, session, args.seq, args.version, args.keepFresh === true);
    case 'checkpointClear': return clear(root, session);
    default: throw Error('未知操作。');
  }
}

// Turns "a prompt was submitted" into at most one checkpoint per session and
// `gap`. The first signal runs at once, so the state is captured before the
// assistant starts editing; later ones within the gap collapse into one run.
class Auto {
  constructor(run, gap = 2000) {
    Object.assign(this, { run, gap, items: new Map() });
  }
  note(session, reason) {
    if (this.closed) return;
    const item = this.items.get(session) || { last: -Infinity };
    this.items.set(session, item);
    if (item.timer) return;
    item.timer = setTimeout(() => {
      item.timer = null;
      item.last = Date.now();
      Promise.resolve().then(() => this.run(session, reason)).catch(() => {});
    }, Math.max(0, item.last + this.gap - Date.now()));
  }
  close() {
    this.closed = true;
    for (const item of this.items.values()) clearTimeout(item.timer);
    this.items.clear();
  }
}
module.exports = { run, refName, limits, Auto, PREFIX };
