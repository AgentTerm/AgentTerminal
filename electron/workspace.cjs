'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { TextDecoder } = require('node:util');
const LIMIT = 2 * 1024 * 1024;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const utf8 = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);

async function resolveFile(root, rel, missing = false) {
  if (!rel || typeof rel !== 'string' || /[\\\0]/.test(rel) || path.isAbsolute(rel))
    throw Error('无效的相对路径。');
  let file = root, stat;
  for (const part of rel.split('/')) {
    // GIT~1 is how a Windows volume with short names also spells .git.
    if (['', '.', '..', '.git'].includes(part.toLowerCase()) || /^git~\d+$/i.test(part) ||
        (process.platform === 'win32' && /[:]|[. ]$/.test(part))) throw Error('无效的相对路径。');
    file = path.join(file, part);
    stat = await fs.lstat(file).catch(error => {
      if (!missing || error.code !== 'ENOENT') throw error;
    });
    if (stat && !stat.isFile() && !stat.isDirectory()) throw Error('不支持链接或特殊文件。');
  }
  return { file, stat };
}

async function read(root, rel) {
  const { file, stat } = await resolveFile(root, rel);
  if (!stat.isFile() || stat.size > LIMIT) throw Error('请选择 2 MiB 以内的 UTF-8 文本。');
  const bytes = await fs.readFile(file);
  if (bytes.length > LIMIT || bytes.includes(0)) throw Error('无法打开二进制或过大的文件。');
  return { text: utf8(bytes), version: digest(bytes) };
}

async function save(root, args) {
  if (typeof args.text !== 'string' || args.text.includes('\0') || Buffer.byteLength(args.text) > LIMIT)
    throw Error('无效或过大的文本。');
  const { file, stat } = await resolveFile(root, args.path);
  const temp = path.join(path.dirname(file), '.agentterm-' + randomUUID());
  const handle = await fs.open(temp, 'wx', stat.mode & 0o777);
  try {
    try { await handle.writeFile(args.text); } finally { await handle.close(); }
    if ((await read(root, args.path)).version !== args.version)
      throw Error('文件已在外部更改。请先保留编辑，再重新读取文件。');
    await fs.rename(temp, file);
    return { version: digest(args.text) };
  } finally { await fs.rm(temp, { force: true }); }
}

// `extra` adds environment (a private index or object directory), or changes the
// time and output limits. Checkpoints use it; nothing else needs it.
function git(cwd, args, accepted = [0], input = '', extra = {}) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' };
  for (const k of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR','GIT_OBJECT_DIRECTORY',
    'GIT_ALTERNATE_OBJECT_DIRECTORIES','GIT_PREFIX','ELECTRON_RUN_AS_NODE']) delete env[k];
  Object.assign(env, extra.env);
  return new Promise((resolve, reject) => {
    const child = execFile('git', ['--literal-pathspecs', '--no-pager', '-c', 'color.ui=false',
      '-c', 'core.quotePath=false', ...args], { cwd, env, encoding: 'buffer', maxBuffer: extra.max || LIMIT,
      timeout: extra.timeout || 30000, windowsHide: true }, (error, out, err) => {
        if (error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return reject(Error('Git 输出过大，已中止。'));
        if (error?.killed) return reject(Error('Git 操作超时，已中止。'));
        if (error && !accepted.includes(error.code))
          return reject(Error(err.toString().trim().slice(0,8192) || error.message));
        try { resolve(utf8(out)); } catch (e) { reject(e); }
      });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

async function status(root, rel) {
  const output = await git(root, ['status','--porcelain=v2','--branch','--no-ahead-behind',
    '-z','--no-renames','--untracked-files=all', ...(rel ? ['--',rel] : [])]);
  const files = [], staged = [];
  let branch = 'HEAD';
  for (const line of output.split('\0').filter(Boolean)) {
    if (line.startsWith('# ')) {
      if (/^# branch\.(oid|head) /.test(line)) staged.push(line);
      if (line.startsWith('# branch.head ') && !line.endsWith(' (detached)')) branch = line.slice(14);
      continue;
    }
    if (line.startsWith('? ')) {
      files.push({ path: line.slice(2), staged: false, unstaged: true, kind: '?' });
      continue;
    }
    const fields = line.split(' '), conflict = fields[0] === 'u';
    if (!conflict && fields[0] !== '1') throw Error('无法解析 Git 状态。');
    const [x,y] = fields[1], file = fields.slice(conflict ? 10 : 8).join(' ');
    files.push({ path: file, staged: x !== '.', unstaged: y !== '.', kind: y === '.' ? x : y });
    if (x !== '.') staged.push(conflict ? line : [x, fields[4], fields[7], file]);
  }
  return { files, branch, stagedVersion: digest(JSON.stringify(staged)) };
}

// ---- Worktrees created by the app -------------------------------------------
// Every operation re-derives the target from disk and from `git worktree list`.
// Nothing here ever passes --force, and nothing trusts a path sent by the UI.
async function registered(root) {
  // -z needs Git 2.36. Older Git falls back to lines, where a path containing a
  // newline simply fails to match and is therefore refused.
  let output, end = '\0';
  try { output = await git(root, ['worktree','list','--porcelain','-z']); }
  catch { output = await git(root, ['worktree','list','--porcelain']); end = '\n'; }
  const list = [];
  for (const record of output.split(end + end).filter(Boolean)) {
    const entry = { locked: false };
    for (const line of record.split(end).filter(Boolean)) {
      if (line.startsWith('worktree ')) entry.path = line.slice(9);
      else if (line === 'locked' || line.startsWith('locked ')) entry.locked = true;
    }
    if (!entry.path) continue;
    entry.real = await fs.realpath(entry.path).catch(() => null);
    list.push(entry);
  }
  return list;
}

async function locate(root, trees, tree, store) {
  const foreign = Error('此路径不是 AgentTerm 创建的工作树，已拒绝操作。');
  if (typeof tree !== 'string' || !path.isAbsolute(tree) || tree.includes('\0')) throw foreign;
  const [real, home, self] = await Promise.all([fs.realpath(tree), fs.realpath(trees), fs.realpath(root)])
    .catch(() => { throw foreign; });
  const stat = await fs.lstat(tree);
  // Only a canonical, direct child of the app's Worktrees directory qualifies.
  if (real !== tree || !stat.isDirectory() || path.dirname(real) !== home || real === self) throw foreign;
  const list = await registered(root);
  const entry = list.slice(1).find(item => item.real === real); // index 0 is the main worktree
  if (!entry) throw Error('此工作树未登记在该项目的 git worktree list 中，已拒绝操作。');
  if (store) try { store.directory(real); }
    catch { throw Error('工作树目录未经授权或已被替换，已拒绝操作。'); }
  return entry;
}

async function inspect(entry, store) {
  const cwd = entry.real;
  const top = (await git(cwd, ['rev-parse','--show-toplevel'])).replace(/\n$/, '');
  if (await fs.realpath(top) !== cwd) throw Error('工作树的 Git 信息已损坏。');
  const output = await git(cwd, ['status','--porcelain=v2','--branch','-z','--no-renames',
    '--untracked-files=normal','--ignored=traditional']);
  let branch = '', head = '', dirty = 0, ignored = 0;
  for (const line of output.split('\0').filter(Boolean)) {
    if (line.startsWith('# branch.oid ')) head = line.slice(13);
    else if (line.startsWith('# branch.head ')) branch = line.endsWith(' (detached)') ? '' : line.slice(14);
    else if (line.startsWith('! ')) ignored++;
    else if (!line.startsWith('# ')) dirty++;
  }
  if (!/^[0-9a-f]{40,64}$/.test(head)) throw Error('无法读取工作树的 HEAD。');
  const saved = store?.tree(cwd)?.base;
  const known = /^[0-9a-f]{40,64}$/.test(saved || '') &&
    await git(cwd, ['cat-file','-e',saved + '^{commit}']).then(() => true, () => false);
  const count = async args => Number(await git(cwd, ['rev-list','--count',...args]));
  const since = known ? ['^' + saved] : [];
  // Commits that only this checkout's HEAD keeps alive. Remote-tracking refs do
  // not count: only local branches and tags are treated as a durable name.
  const unreferenced = await count(['HEAD',...since,'--not','--branches','--tags']);
  const ahead = known ? await count(['HEAD',...since]) : null;
  const sessions = store ? store.users(cwd) : 0;
  return { path: cwd, head, branch, detached: !branch, dirty, ignored, ahead, unreferenced, sessions,
    locked: entry.locked, removable: !dirty && !unreferenced && !sessions };
}

async function branchName(root, name) {
  const invalid = Error('分支名无效。');
  if (typeof name !== 'string' || !name || name.length > 200 || name === 'HEAD' ||
      name.startsWith('-') || /[\0-\x20\x7f]/.test(name)) throw invalid;
  const checked = await git(root, ['check-ref-format','--branch',name]).catch(() => { throw invalid; });
  if (checked.replace(/\n$/, '') !== name) throw invalid;
  if (await git(root, ['for-each-ref','--format=%(refname)','refs/heads/' + name]))
    throw Error('分支「' + name + '」已存在或与现有分支冲突。');
  return name;
}

// ---- Hunks ------------------------------------------------------------------
// Fixed prefixes and context keep the patch independent of the user's diff.* configuration.
const DIFF = ['diff','--no-color','--no-ext-diff','--no-textconv','--no-renames','--unified=3',
  '--src-prefix=a/','--dst-prefix=b/'];
function parsePatch(text) {
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  const first = lines.findIndex(line => line.startsWith('@@ '));
  // One plain two-way file diff only: no combined (conflict) or type-change pairs.
  if (first < 0 || lines.filter(line => line.startsWith('diff --git ')).length !== 1 ||
      !lines[0].startsWith('diff --git ')) return null;
  const hunks = [];
  for (const line of lines.slice(first)) {
    if (line.startsWith('@@ ')) hunks.push([line]); else hunks.at(-1).push(line);
  }
  return { head: lines.slice(0, first), hunks };
}

// Quick-open index: tracked plus untracked, non-ignored files below the
// project directory. Bounded in bytes and entries; a larger tree is truncated.
function listFiles(root) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' };
  for (const k of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR','GIT_OBJECT_DIRECTORY','GIT_PREFIX','ELECTRON_RUN_AS_NODE']) delete env[k];
  return new Promise((resolve, reject) => {
    const child = execFile('git', ['--no-pager', '-c', 'core.quotePath=false', 'ls-files', '-z',
      '--cached', '--others', '--exclude-standard'], { cwd: root, env, encoding: 'buffer',
      maxBuffer: LIMIT, timeout: 30000, windowsHide: true }, (error, out, err) => {
        const full = error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER';
        if (error && !full) return reject(Error(err.toString().trim().slice(0,8192) || error.message));
        const names = out.toString().split('\0');
        names.pop();
        const list = [...new Set(names)].filter(name => name && !/[\\\n\r]/.test(name));
        resolve({ files: list.slice(0, 20000), truncated: full || list.length > 20000 });
      });
    child.stdin.end();
  });
}

async function workspace(root, trees, op, args, store) {
  const rel = args.path;
  if (op === 'list') {
    const dir = rel === '' ? root : (await resolveFile(root, rel)).file;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries.filter(e => (e.isDirectory() || e.isFile()) && !['.git','.ds_store'].includes(e.name.toLowerCase()))
      .map(e => ({ name: e.name, dir: e.isDirectory(), path: rel ? rel + '/' + e.name : e.name }))
      .sort((a,b) => b.dir - a.dir || a.name.localeCompare(b.name));
  }
  if (op === 'read') return read(root, rel);
  if (op === 'save') return save(root, args);
  if (op === 'files') return listFiles(root);
  if (await git(root, ['rev-parse','--show-prefix']) !== '\n') throw Error('请打开 Git 仓库根目录。');
  if (op === 'status') return status(root);
  if (op.startsWith('checkpoint')) return require('./checkpoints.cjs').run(root, op, args, store);
  if (op === 'worktree') {
    const branch = args.branch == null || args.branch === '' ? '' : await branchName(root, args.branch);
    const base = (await git(root, ['rev-parse','--verify','HEAD^{commit}'])).trim();
    await fs.mkdir(trees, { recursive: true, mode: 0o700 });
    const dest = path.join(trees, randomUUID());
    await git(root, ['worktree','add',...(branch ? ['-b',branch] : ['--detach']),dest,'HEAD']);
    store?.track(await fs.realpath(dest), base, root);
    return dest;
  }
  if (op === 'trees') {
    const home = await fs.realpath(trees).catch(() => null);
    if (!home) return { trees: [], others: [] };
    const self = await fs.realpath(root);
    const mine = (await registered(root)).slice(1)
      .filter(entry => entry.real && entry.real !== self && path.dirname(entry.real) === home);
    const list = [];
    for (const entry of mine) {
      list.push(await locate(root, trees, entry.real, store).then(found => inspect(found, store))
        .catch(error => ({ path: entry.real, error: error.message })));
    }
    const others = (await fs.readdir(home, { withFileTypes: true })).filter(item => item.isDirectory())
      .map(item => path.join(home, item.name)).filter(dir => !mine.some(entry => entry.real === dir));
    return { trees: list, others };
  }
  if (op === 'treeStatus' || op === 'treeBranch' || op === 'treeRemove') {
    const entry = await locate(root, trees, args.tree, store);
    if (op === 'treeBranch') {
      await git(entry.real, ['branch','--no-track',await branchName(root, args.name),'HEAD']);
      return inspect(entry, store);
    }
    const state = await inspect(entry, store);
    if (op === 'treeStatus') return state;
    // Re-checked here, inside the disk queue, because the dialog may be stale.
    if (state.dirty) throw Error('工作树有 ' + state.dirty + ' 项未提交的更改，已拒绝删除。');
    if (state.unreferenced)
      throw Error('工作树有 ' + state.unreferenced + ' 个提交不属于任何分支或标签，请先创建分支，已拒绝删除。');
    if (state.sessions) throw Error('还有 ' + state.sessions + ' 个会话在使用此工作树，已拒绝删除。');
    await git(root, ['worktree','remove',entry.path]); // never --force: Git re-checks cleanliness itself
    store?.forget(entry.real);
    return true;
  }
  if (op === 'commit') {
    if (typeof args.message !== 'string' || !args.message.trim()) throw Error('请填写提交信息。');
    if ((await status(root)).stagedVersion !== args.stagedVersion)
      throw Error('分支、HEAD 或暂存区已变化，请重新核对。');
    await git(root, ['commit','-m',args.message]);
    return true;
  }
  const { stat } = await resolveFile(root, rel, true);
  if (stat?.isDirectory()) throw Error('此路径是目录，请在终端处理。');
  if (op === 'stage' || op === 'unstage') {
    const { files } = await status(root, rel);
    if (!files.length || files.some(f => f.path !== rel)) throw Error('路径已变化或涉及多个文件。');
    await git(root, [...(op === 'stage' ? ['add'] : ['reset','-q']), '--', rel]);
    return true;
  }
  if (op !== 'diff' && op !== 'hunk' && op !== 'discard') throw Error('未知操作。');
  const discard = op === 'discard';
  if (discard && args.staged) throw Error('参数错误。');
  const untracked = !args.staged && await git(root, ['ls-files','--others','--exclude-standard','--',rel]);
  const text = untracked ? await git(root, [...DIFF,'--no-index','--','/dev/null',rel], [0,1])
    : await git(root, [...DIFF,...(args.staged ? ['--cached'] : []),'--',rel]);
  const patch = parsePatch(text), version = digest((args.staged ? 'staged\0' : 'unstaged\0') + text);
  if (op === 'diff') return args.detail ? { text, version, hunks: patch ? patch.hunks.length : 0 } : text;
  // The UI names a hunk by position and by the digest of the diff it was looking
  // at. The patch body is always regenerated here, never taken from the UI.
  const stale = Error('差异已变化，请刷新后重试。');
  if (typeof args.version !== 'string' || !Number.isInteger(args.hunk)) throw Error('参数错误。');
  if (args.version !== version || !patch?.hunks[args.hunk]) throw stale;
  const { files } = await status(root, rel);
  if (!files.length || files.some(f => f.path !== rel)) throw Error('路径已变化或涉及多个文件。');
  if (untracked) {
    if (discard) throw Error('未跟踪的文件不支持按块丢弃。');
    await git(root, ['add','--',rel]); return true; // a new file is one hunk
  }
  const whole = patch.head.some(line => /^(new|deleted) file mode /.test(line));
  const head = whole ? patch.head : [patch.head[0], ...patch.head.filter(line => /^(---|\+\+\+) /.test(line))];
  const body = [...head, ...patch.hunks[args.hunk], ''].join('\n');
  if (discard) {
    // Reverting a hunk in the working tree loses work, so the whole directory is
    // checkpointed first. The index, HEAD and the branch are not touched.
    if (patch.head.some(line => line.startsWith('new file mode '))) throw Error('新文件不支持按块丢弃。');
    const saved = await require('./checkpoints.cjs').run(root, 'checkpoint', { session: args.session, reason: 'discard' }, store);
    await git(root, ['apply','--reverse','--whitespace=nowarn','-'], [0], body)
      .catch(error => { throw Error('无法丢弃此差异块，文件可能已变化，请刷新后重试。\n' + error.message); });
    return { checkpoint: saved.seq };
  }
  await git(root, ['apply','--cached','--whitespace=nowarn',...(args.staged ? ['--reverse'] : []),'-'], [0], body)
    .catch(error => { throw Error('无法应用此差异块，暂存区或文件可能已变化，请刷新后重试。\n' + error.message); });
  return true;
}
// git, digest, resolveFile and DIFF serve checkpoints.cjs; status and branchName serve git.cjs.
module.exports = { workspace, git, digest, resolveFile, DIFF, status, branchName };
