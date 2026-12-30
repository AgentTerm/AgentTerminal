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
    if (['', '.', '..', '.git'].includes(part.toLowerCase()) ||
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

function git(cwd, args, accepted = [0]) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' };
  for (const k of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR','GIT_OBJECT_DIRECTORY','GIT_PREFIX','ELECTRON_RUN_AS_NODE']) delete env[k];
  return new Promise((resolve, reject) => {
    const child = execFile('git', ['--literal-pathspecs', '--no-pager', '-c', 'color.ui=false',
      '-c', 'core.quotePath=false', ...args], { cwd, env, encoding: 'buffer', maxBuffer: LIMIT,
      timeout: 30000, windowsHide: true }, (error, out, err) => {
        if (error && !accepted.includes(error.code))
          return reject(Error(err.toString().trim().slice(0,8192) || error.message));
        try { resolve(utf8(out)); } catch (e) { reject(e); }
      });
    child.stdin.end();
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

async function workspace(root, trees, op, args) {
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
  if (await git(root, ['rev-parse','--show-prefix']) !== '\n') throw Error('请打开 Git 仓库根目录。');
  if (op === 'status') return status(root);
  if (op === 'worktree') {
    await fs.mkdir(trees, { recursive: true, mode: 0o700 });
    const dest = path.join(trees, randomUUID());
    await git(root, ['worktree','add','--detach',dest,'HEAD']);
    return dest;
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
  if (op !== 'diff') throw Error('未知操作。');
  const diff = ['diff','--no-color','--no-ext-diff','--no-textconv','--no-renames'];
  if (!args.staged && await git(root, ['ls-files','--others','--exclude-standard','--',rel]))
    return git(root, [...diff,'--no-index','--','/dev/null',rel], [0,1]);
  return git(root, [...diff,...(args.staged ? ['--cached'] : []),'--',rel]);
}
module.exports = { workspace };
