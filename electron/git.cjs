'use strict';
// Branches, history and synchronisation.
//
// Trust model: every ref name, commit hash, remote name and path that arrives
// from the UI is untrusted. Names are validated here and then either resolved to
// a full object id or passed as a fully qualified ref, always in an argument
// array, so nothing can be read as an option. The app never stores, reads or
// forwards credentials: network commands use the user's own Git configuration
// (credential helper, SSH agent) and fail with a hint when they would need to
// ask a question. Hooks run as Git runs them; --no-verify is never passed.
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const workspaceModule = require('./workspace.cjs');
const { status } = workspaceModule;

const LIMIT = 4 * 1024 * 1024, TAIL = 64 * 1024;
const HEX = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
const FIELD = '%x00', RECORD = '%x1e';
const DIFF = ['--no-color','--no-ext-diff','--no-textconv','--no-renames','--unified=3','--src-prefix=a/','--dst-prefix=b/'];

// ---- Credentials never reach the screen ---------------------------------------
function mask(url) {
  return String(url ?? '')
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)([^\/\s@]+)@/gi, (_all, scheme, user) => {
      if (user.includes(':')) return scheme + user.split(':')[0] + ':***@';
      return /^https?:\/\/$/i.test(scheme) ? scheme + '***@' : scheme + user + '@';
    })
    .replace(/([?&][^=&\s]*(?:token|key|secret|password|passwd|auth)[^=&\s]*=)[^&\s]+/gi, '$1***');
}
const scrub = text => mask(String(text ?? '').replace(/\r/g, '\n')).trim().slice(-8192);

// ---- Running Git -----------------------------------------------------------------
function environment(network) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0',
    GIT_EDITOR: 'true', GIT_SEQUENCE_EDITOR: 'true', GIT_MERGE_AUTOEDIT: 'no', LC_MESSAGES: 'C' };
  for (const k of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR','GIT_OBJECT_DIRECTORY','GIT_PREFIX',
    'ELECTRON_RUN_AS_NODE','LANGUAGE']) delete env[k];
  // Messages are matched in English; the character set of the user's locale is kept.
  if (env.LC_ALL) { env.LANG = env.LC_ALL; env.LC_CTYPE = env.LC_ALL; delete env.LC_ALL; }
  if (network) {
    // No terminal and no graphical question either: a credential helper or an SSH
    // agent answers, or the command fails. Host key checking is left untouched.
    if (process.platform !== 'win32') env.GIT_ASKPASS = env.SSH_ASKPASS = 'false';
    env.SSH_ASKPASS_REQUIRE = 'never';
  }
  return env;
}

// Resolves {code,out,err}. Rejects only when Git cannot run, overruns its output
// limit, times out or is cancelled. `hold.kill` stops the whole process group.
function run(cwd, args, { input = '', timeout = 30000, limit = LIMIT, network = false, hold, onLine } = {}) {
  return new Promise((resolve, reject) => {
    const detached = network && process.platform !== 'win32';
    const child = spawn('git', ['--literal-pathspecs','--no-pager','-c','color.ui=false','-c','core.quotePath=false',
      '-c','advice.detachedHead=false', ...args], { cwd, env: environment(network), detached, windowsHide: true,
      stdio: ['pipe','pipe','pipe'] });
    const out = [];
    let size = 0, err = '', reason = '', done = false, force;
    const stop = why => {
      if (done || reason) return;
      reason = why;
      const signal = name => { try { if (detached) process.kill(-child.pid, name); else child.kill(name); } catch {} };
      signal('SIGTERM');
      force = setTimeout(() => signal('SIGKILL'), 2500);
    };
    const timer = setTimeout(() => stop('timeout'), timeout);
    if (hold) hold.kill = () => stop('cancelled');
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size > limit) stop('overflow'); else out.push(chunk);
    });
    child.stderr.on('data', chunk => {
      const text = chunk.toString();
      err = (err + text).slice(-TAIL);
      if (onLine) for (const line of text.split(/[\r\n]+/)) if (line.trim()) onLine(line.trim());
    });
    child.stdin.on('error', () => {});
    child.on('error', error => { done = true; clearTimeout(timer); clearTimeout(force); reject(error); });
    child.on('close', code => {
      done = true; clearTimeout(timer); clearTimeout(force);
      if (hold) hold.kill = null;
      if (reason) return reject(Object.assign(Error({ timeout: 'Git 操作超时，已终止。', cancelled: '操作已取消。',
        overflow: '输出过大，请缩小范围或在终端处理。' }[reason]), { reason, err: scrub(err) }));
      resolve({ code: code ?? 1, out: Buffer.concat(out).toString('utf8'), err });
    });
    child.stdin.end(input);
  });
}
async function git(cwd, args, accepted = [0], options) {
  const result = await run(cwd, args, options);
  if (!accepted.includes(result.code)) throw Error(scrub(result.err) || 'Git 命令失败（退出码 ' + result.code + '）。');
  return result.out;
}
const line = text => text.replace(/\n$/, '');

// ---- Validation --------------------------------------------------------------------
const invalid = () => Error('分支名无效。');
function syntax(name) {
  if (typeof name !== 'string' || !name || name.length > 200 || name === 'HEAD' || name === '@' || name.startsWith('-') ||
      /[\0-\x20\x7f~^:?*\[\\]|\.\.|@\{|\/\/|^\/|\/$|\.$|\.lock$|\/\.|^\./.test(name)) throw invalid();
  return name;
}
async function format(root, name) {
  syntax(name);
  const checked = await git(root, ['check-ref-format','--branch',name]).catch(() => { throw invalid(); });
  if (line(checked) !== name) throw invalid();
  return name;
}
const exists = async (root, ref) => (await run(root, ['show-ref','--verify','--quiet','--',ref])).code === 0;
async function local(root, name) {
  await format(root, name);
  if (!await exists(root, 'refs/heads/' + name)) throw Error('分支「' + name + '」不存在。');
  return name;
}
// A new local branch: valid, and neither existing nor colliding with one.
const fresh = (root, name) => workspaceModule.branchName(root, syntax(name));
const remotes = async root => (await git(root, ['remote'])).split('\n').filter(Boolean);
async function remote(root, name) {
  if (typeof name !== 'string' || !name || name.startsWith('-') || !(await remotes(root)).includes(name))
    throw Error('远端不存在：' + String(name).slice(0, 80));
  return name;
}
// "origin/feature/x" as shown in the list: an existing remote-tracking branch.
async function tracking(root, value) {
  syntax(value);
  const owner = (await remotes(root)).filter(name => value.startsWith(name + '/')).sort((a, b) => b.length - a.length)[0];
  const branch = owner && value.slice(owner.length + 1);
  if (!owner || !branch || branch === 'HEAD' || !await exists(root, 'refs/remotes/' + value))
    throw Error('远程分支「' + value + '」不存在。');
  return { remote: owner, branch, full: 'refs/remotes/' + value, name: value };
}
async function commit(root, value) {
  if (typeof value !== 'string' || !HEX.test(value)) throw Error('无效的提交哈希。');
  const found = await run(root, ['rev-parse','--verify','--quiet','--end-of-options',value + '^{commit}']);
  if (found.code || line(found.out) !== value) throw Error('找不到提交 ' + value.slice(0, 10) + '。');
  return value;
}
const peel = async (root, ref) => line((await run(root, ['rev-parse','--verify','--quiet','--end-of-options',ref + '^{commit}'])).out);
// Where a new branch, a history view or a checkout starts. Always ends as an object id.
async function point(root, from) {
  if (from == null || from === '') {
    const oid = await peel(root, 'HEAD');
    if (!oid) throw Error('仓库还没有任何提交。');
    return { oid, label: 'HEAD' };
  }
  if (typeof from !== 'object') throw Error('参数错误。');
  if (from.kind === 'oid') return { oid: await commit(root, from.name), label: from.name.slice(0, 10) };
  if (from.kind === 'branch') { await local(root, from.name); return { oid: await peel(root, 'refs/heads/' + from.name), label: from.name, branch: from.name }; }
  if (from.kind === 'remote') { const t = await tracking(root, from.name); return { oid: await peel(root, t.full), label: t.name, tracking: t }; }
  if (from.kind === 'tag') {
    syntax(from.name);
    const oid = await peel(root, 'refs/tags/' + from.name);
    if (!oid) throw Error('标签「' + from.name + '」不存在或不指向提交。');
    return { oid, label: from.name };
  }
  throw Error('参数错误。');
}
function relative(rel) {
  if (typeof rel !== 'string' || !rel || rel.length > 4096 || /[\0\n\r]/.test(rel) || path.isAbsolute(rel) || rel.startsWith('\\') ||
      rel.split('/').some(part => ['', '.', '..'].includes(part))) throw Error('无效的相对路径。');
  return rel;
}
const text = (value, max = 200) => {
  if (typeof value !== 'string' || value.length > max || /[\0\n\r]/.test(value)) throw Error('筛选条件无效。');
  return value;
};
async function repository(root) {
  if (await git(root, ['rev-parse','--show-prefix']).catch(() => '') !== '\n') throw Error('请打开 Git 仓库根目录。');
}
async function guardHead(root, expected) {
  const head = await peel(root, 'HEAD');
  if (typeof expected !== 'string' || expected !== head) throw Error('HEAD 已变化，请刷新后重试。');
  return head;
}

// ---- Reading ---------------------------------------------------------------------
const STATES = [['MERGE_HEAD','merge','合并'],['CHERRY_PICK_HEAD','cherry-pick','拣选（cherry-pick）'],
  ['REVERT_HEAD','revert','还原（revert）'],['rebase-merge','rebase','变基'],['rebase-apply','rebase','变基'],['BISECT_LOG','bisect','二分查找']];
async function progress(root) {
  const dir = line(await git(root, ['rev-parse','--absolute-git-dir']));
  for (const [file, name, label] of STATES)
    if (await fs.access(path.join(dir, file)).then(() => true, () => false)) return { name, label };
  return null;
}
async function summary(root) {
  const output = await git(root, ['status','--porcelain=v2','--branch','-z','--no-renames','--untracked-files=no']);
  const head = { branch: '', oid: '', detached: false, unborn: false, upstream: '', ahead: null, behind: null, dirty: 0 };
  for (const entry of output.split('\0').filter(Boolean)) {
    if (entry.startsWith('# branch.oid ')) { head.oid = entry.slice(13); if (!HEX.test(head.oid)) { head.oid = ''; head.unborn = true; } }
    else if (entry.startsWith('# branch.head ')) { head.detached = entry.endsWith(' (detached)'); head.branch = head.detached ? '' : entry.slice(14); }
    else if (entry.startsWith('# branch.upstream ')) head.upstream = entry.slice(18);
    else if (entry.startsWith('# branch.ab ')) { const m = entry.match(/\+(\d+) -(\d+)/); if (m) { head.ahead = +m[1]; head.behind = +m[2]; } }
    else if (!entry.startsWith('# ')) head.dirty++;
  }
  // An upstream whose remote branch was deleted has no ahead/behind line.
  head.gone = !!head.upstream && head.ahead == null;
  return head;
}
async function identity(root) {
  const [name, email, ident] = await Promise.all([run(root, ['config','--get','user.name']), run(root, ['config','--get','user.email']),
    run(root, ['var','GIT_AUTHOR_IDENT'])]);
  const parsed = ident.code ? null : line(ident.out).match(/^(.*) <([^>]*)> \d+ [+-]\d+$/);
  return { name: parsed ? parsed[1] : line(name.out), email: parsed ? parsed[2] : line(email.out),
    configured: !name.code && !email.code && !!line(name.out) && !!line(email.out), usable: !!parsed };
}
const identityHelp = '尚未配置提交身份。请在终端运行：\ngit config --global user.name "你的名字"\ngit config --global user.email "你的邮箱"\n（去掉 --global 则只对当前仓库生效）';
async function remoteList(root) {
  const list = new Map();
  for (const row of (await git(root, ['remote','-v'])).split('\n').filter(Boolean)) {
    const m = row.match(/^(\S+)\t(.*) \((fetch|push)\)$/);
    if (!m) continue;
    const item = list.get(m[1]) || { name: m[1], fetch: '', push: '' };
    item[m[3]] = mask(m[2]);
    list.set(m[1], item);
  }
  return [...list.values()];
}
async function overview(root) {
  const fields = ['%(refname)','%(objectname)','%(upstream)','%(upstream:track,nobracket)','%(creatordate:unix)','%(HEAD)',
    '%(worktreepath)','%(symref)','%(*objectname)','%(contents:subject)'].join('%00');
  const [head, state, who, list, refs, tags] = await Promise.all([summary(root), progress(root), identity(root), remoteList(root),
    git(root, ['for-each-ref','--sort=-creatordate','--count=2000','--format=' + fields,'refs/heads','refs/remotes']),
    git(root, ['for-each-ref','--sort=-creatordate','--count=201','--format=' + fields,'refs/tags'])]);
  const self = await fs.realpath(root);
  const branches = [], remote = [], defaults = new Set();
  const parse = row => {
    const [ref, oid, upstream, track, time, current, tree, symref, peeled, subject = ''] = row.split('\0');
    return { ref, oid: peeled || oid, upstream, track, time: Number(time) || 0, current: current === '*', tree, symref, subject };
  };
  for (const row of refs.split('\n').filter(Boolean)) {
    const item = parse(row);
    if (item.ref.startsWith('refs/heads/')) {
      const m = item.track.match(/ahead (\d+)/), n = item.track.match(/behind (\d+)/);
      branches.push({ name: item.ref.slice(11), oid: item.oid, time: item.time, subject: item.subject, current: item.current,
        upstream: item.upstream.replace(/^refs\/remotes\//, ''), gone: item.track === 'gone',
        ahead: m ? +m[1] : 0, behind: n ? +n[1] : 0,
        // Checked out in another worktree of the same repository.
        elsewhere: !!item.tree && !item.current && await fs.realpath(item.tree).catch(() => item.tree) !== self });
    } else if (item.symref) defaults.add(item.symref);
    else remote.push({ name: item.ref.slice(13), oid: item.oid, time: item.time, subject: item.subject });
  }
  for (const item of remote) {
    item.default = defaults.has('refs/remotes/' + item.name);
    item.local = branches.some(b => b.upstream === item.name);
  }
  const tagList = tags.split('\n').filter(Boolean).map(parse)
    .map(item => ({ name: item.ref.slice(10), oid: item.oid, time: item.time, subject: item.subject }));
  return { head, state, identity: who, remotes: list, local: branches, remote, tags: tagList.slice(0, 200), moreTags: tagList.length > 200 };
}

function decorations(value) {
  const refs = [];
  for (const part of value.split(', ').filter(Boolean)) {
    const name = part.replace(/^HEAD -> /, '').replace(/^tag: /, '');
    if (part === 'HEAD') refs.push({ kind: 'head', name: 'HEAD' });
    else if (name.startsWith('refs/heads/')) refs.push({ kind: 'branch', name: name.slice(11), head: part.startsWith('HEAD -> ') });
    else if (name.startsWith('refs/remotes/')) { if (!name.endsWith('/HEAD')) refs.push({ kind: 'remote', name: name.slice(13) }); }
    else if (name.startsWith('refs/tags/')) refs.push({ kind: 'tag', name: name.slice(10) });
  }
  return refs;
}
const DECORATE = ['--decorate=full','--decorate-refs=HEAD','--decorate-refs=refs/heads/','--decorate-refs=refs/remotes/','--decorate-refs=refs/tags/'];
async function log(root, args) {
  const skip = args.skip ?? 0, limit = args.limit ?? 100;
  if (!Number.isInteger(skip) || skip < 0 || skip > 5e6 || !Number.isInteger(limit) || limit < 1 || limit > 500) throw Error('参数错误。');
  const filter = [];
  if (args.query != null && args.query !== '') {
    const query = text(args.query);
    if (args.by === 'path') filter.push('--', relative(query.replace(/\/+$/, '')));
    else if (args.by === 'author') filter.push('-i','--fixed-strings','--author=' + query);
    else filter.push('-i','--fixed-strings','--grep=' + query);
  }
  // "All" means branches, remote branches and tags: not the stash, and not any
  // private refs the app or other tools keep elsewhere under refs/.
  const scope = args.all ? ['--branches','--remotes','--tags','HEAD'] : ['--end-of-options', (await point(root, args.from)).oid];
  if (args.all && !await peel(root, 'HEAD')) scope.pop();
  const pathspec = filter[0] === '--' ? filter.splice(0) : [];
  const output = await git(root, ['log','--format=' + ['%H','%P','%an','%ae','%at','%D','%s'].join(FIELD) + RECORD, ...DECORATE,
    '--skip=' + skip, '--max-count=' + (limit + 1), ...filter, ...scope, ...pathspec]);
  const commits = output.split('\x1e').map(row => row.replace(/^\n/, '')).filter(Boolean).map(row => {
    const [oid, parents, author, email, time, refs, subject = ''] = row.split('\0');
    return { oid, parents: parents ? parents.split(' ') : [], author, email, time: Number(time), refs: decorations(refs), subject };
  });
  return { commits: commits.slice(0, limit), more: commits.length > limit, skip };
}
// The files a commit changed, against its first parent (or the empty tree).
const range = info => info.parents.length ? [info.parents[0], info.oid] : ['--root', info.oid];
async function show(root, args) {
  const oid = await commit(root, args.oid);
  const output = await git(root, ['show','-s','--format=' + ['%H','%P','%an','%ae','%at','%cn','%ce','%ct','%D','%B'].join(FIELD), ...DECORATE,
    '--end-of-options', oid]);
  const [, parents, author, email, time, committer, committerEmail, committed, refs, message = ''] = output.split('\0');
  const info = { oid, parents: parents ? parents.split(' ') : [], author, email, time: Number(time), committer, committerEmail,
    committed: Number(committed), refs: decorations(refs), message: message.replace(/\n+$/, '') };
  const tree = ['diff-tree','-r','-z','--no-commit-id','--no-renames'];
  const [names, stats] = await Promise.all([git(root, [...tree,'--name-status', ...range(info)], [0], { limit: 16 * 1024 * 1024 }),
    git(root, [...tree,'--numstat', ...range(info)], [0], { limit: 16 * 1024 * 1024 })]).catch(error => {
      if (error.reason === 'overflow') throw Error('此提交改动的文件过多，请在终端查看。');
      throw error;
    });
  const counts = new Map();
  for (const row of stats.split('\0').filter(Boolean)) {
    const [add, del, ...rest] = row.split('\t');
    counts.set(rest.join('\t'), { add: add === '-' ? null : +add, del: del === '-' ? null : +del });
  }
  const parts = names.split('\0').filter(Boolean), files = [];
  for (let i = 0; i + 1 < parts.length; i += 2) files.push({ kind: parts[i][0], path: parts[i + 1], ...(counts.get(parts[i + 1]) || {}) });
  info.total = files.length;
  info.files = files.slice(0, 2000);
  // Reachable from a remote-tracking branch: rewriting it needs a forced push.
  info.pushed = !!line(await git(root, ['for-each-ref','--count=1','--format=%(refname)','--contains=' + oid,'refs/remotes']));
  return info;
}
async function showDiff(root, args) {
  const oid = await commit(root, args.oid), rel = relative(args.path);
  const parents = line(await git(root, ['rev-list','--parents','-n','1','--end-of-options',oid])).split(' ').slice(1);
  const output = await git(root, ['diff-tree','-p','--no-commit-id', ...DIFF, ...range({ oid, parents }), '--', rel], [0], { limit: 2 * 1024 * 1024 })
    .catch(error => { if (error.reason === 'overflow') throw Error('差异过大，请在终端查看。'); throw error; });
  return { text: output };
}

const count = async (root, args) => Number(await git(root, ['rev-list','--count', ...args]));
const dirtyFiles = async root => (await status(root)).files;
async function upstreamOf(root, branch) {
  const out = await git(root, ['for-each-ref','--format=%(refname)%00%(upstream)%00%(upstream:remotename)%00%(upstream:remoteref)','refs/heads/' + branch]);
  const row = out.split('\n').map(item => item.split('\0')).find(item => item[0] === 'refs/heads/' + branch) || [];
  return { ref: row[1] || '', remote: row[2] || '', merge: row[3] || '' };
}
async function current(root, what) {
  const head = await summary(root);
  if (!head.branch) throw Error('当前处于分离头指针状态，无法' + what + '。请先创建分支。');
  return head;
}
async function pushPlan(root, args) {
  const branch = args.branch ? await local(root, args.branch) : (await current(root, '推送')).branch;
  const names = await remotes(root);
  if (!names.length) throw Error('此仓库没有配置远端。请在终端运行 git remote add origin <地址>。');
  const up = await upstreamOf(root, branch);
  const target = args.remote ? await remote(root, args.remote) :
    names.includes(up.remote) ? up.remote : names.includes('origin') ? 'origin' : names[0];
  const dst = args.to ? await format(root, args.to) :
    up.remote === target && up.merge.startsWith('refs/heads/') ? up.merge.slice(11) : branch;
  const oid = await peel(root, 'refs/heads/' + branch), ref = 'refs/remotes/' + target + '/' + dst;
  const known = await peel(root, ref);
  const symbolic = line((await run(root, ['symbolic-ref','--quiet','refs/remotes/' + target + '/HEAD'])).out);
  const [ahead, behind] = known ? line(await git(root, ['rev-list','--left-right','--count','refs/heads/' + branch + '...' + ref])).split('\t').map(Number) : [null, null];
  return { branch, oid, remote: target, to: dst, remotes: names, upstream: up.ref.replace(/^refs\/remotes\//, ''),
    setUpstream: up.ref !== ref, tracking: known, ahead, behind, protected: ['main','master'].includes(dst) || symbolic === ref };
}

async function preflight(root, args) {
  const head = await summary(root);
  if (args.action === 'deleteBranch') {
    const name = await local(root, args.name), oid = await peel(root, 'refs/heads/' + name);
    const others = line(await git(root, ['for-each-ref','--format=%(refname)','refs/heads','refs/remotes','refs/tags'])).split('\n')
      .filter(ref => ref && ref !== 'refs/heads/' + name && !ref.endsWith('/HEAD'));
    // Commits that only this branch keeps reachable: what -D would leave to the reflog.
    const unique = Number(line(await git(root, ['rev-list','--count','--stdin'], [0],
      { input: [oid, ...others.map(ref => '^' + ref)].join('\n') + '\n' })));
    return { name, oid, unique, current: head.branch === name };
  }
  if (args.action === 'reset') {
    const oid = await commit(root, args.oid);
    const files = (await dirtyFiles(root)).filter(f => f.kind !== '?');
    return { oid, head: head.oid, branch: head.branch, detached: head.detached, dropped: head.oid ? await count(root, [oid + '..' + head.oid]) : 0,
      dirty: files.slice(0, 200).map(f => f.path), dirtyTotal: files.length };
  }
  if (args.action === 'push') return pushPlan(root, args);
  if (args.action === 'commit') {
    const [who, state] = await Promise.all([identity(root), status(root)]);
    const last = head.oid ? await show(root, { oid: head.oid }) : null;
    return { identity: who, help: identityHelp, head, stagedVersion: state.stagedVersion, staged: state.files.filter(f => f.staged).map(f => f.path),
      last: last && { oid: last.oid, message: last.message, pushed: last.pushed, merge: last.parents.length > 1 } };
  }
  if (args.action === 'pick') {
    const info = await show(root, { oid: args.oid });
    return { oid: info.oid, merge: info.parents.length > 1, head: head.oid, branch: head.branch, detached: head.detached, dirty: head.dirty };
  }
  throw Error('参数错误。');
}

// ---- Local changes to refs, index and worktree ----------------------------------
const blocked = '未提交的修改与目标冲突，Git 已拒绝操作，没有改动任何文件。请先提交，或在终端自行暂存（stash）或丢弃后重试。';
const explain = error => /would be overwritten|commit your changes or stash|local changes/i.test(error.message)
  ? Error(blocked + '\n\n' + error.message) : error;
async function checkout(root, args) {
  const target = await point(root, args.target);
  if (target.branch) await git(root, ['switch','--no-guess',target.branch]).catch(error => { throw explain(error); });
  else if (target.tracking) {
    const name = await fresh(root, args.name || target.tracking.branch);
    await git(root, ['switch','--no-guess','--track','-c',name,target.tracking.full]).catch(error => { throw explain(error); });
  } else {
    if (args.detach !== true) throw Error('检出提交会进入分离头指针状态，需要确认。');
    await git(root, ['switch','--detach',target.oid]).catch(error => { throw explain(error); });
  }
  return summary(root);
}
async function branchCreate(root, args) {
  const name = await fresh(root, args.name), start = await point(root, args.from);
  const track = start.tracking && args.track !== false ? ['--track'] : ['--no-track'];
  const origin = start.tracking && args.track !== false ? start.tracking.full : start.oid;
  if (args.checkout) await git(root, ['switch','--no-guess',...track,'-c',name,origin]).catch(error => { throw explain(error); });
  else await git(root, ['branch',...track,name,origin]);
  return { name, oid: start.oid };
}
async function branchRename(root, args) {
  const from = await local(root, args.name), to = await fresh(root, args.to);
  await git(root, ['branch','-m',from,to]);
  return { name: to };
}
async function branchDelete(root, args) {
  const info = await preflight(root, { action: 'deleteBranch', name: args.name });
  if (info.current) throw Error('不能删除当前所在的分支，请先切换到其他分支。');
  if (args.force) {
    // The confirmation named one commit; refuse when the branch has moved since.
    if (args.expect !== info.oid) throw Error('分支已变化，请刷新后重新确认。');
    await git(root, ['branch','-D',info.name]);
    return { ok: true, ...info };
  }
  const result = await run(root, ['branch','-d',info.name]);
  if (!result.code) return { ok: true, ...info };
  const unmerged = /not fully merged/i.test(result.err);
  return { ok: false, reason: unmerged ? 'unmerged' : 'refused', ...info,
    message: (unmerged ? '分支「' + info.name + '」尚未完全合并，Git 已拒绝删除。' : 'Git 拒绝删除分支「' + info.name + '」。') + '\n\n' + scrub(result.err) };
}
async function setUpstream(root, args) {
  const branch = await local(root, args.branch);
  if (args.upstream == null || args.upstream === '') await git(root, ['branch','--unset-upstream',branch]);
  else await git(root, ['branch','--set-upstream-to=' + (await tracking(root, args.upstream)).full, branch]);
  return upstreamOf(root, branch);
}
async function commitStaged(root, args) {
  const message = args.message;
  if (typeof message !== 'string' || !message.trim() || message.length > 100000 || message.includes('\0')) throw Error('请填写提交信息。');
  if ((await status(root)).stagedVersion !== args.stagedVersion) throw Error('分支、HEAD 或暂存区已变化，请重新核对。');
  if (!(await identity(root)).usable) throw Error(identityHelp);
  if (args.amend) {
    const head = await peel(root, 'HEAD');
    if (!head) throw Error('还没有可以修改的提交。');
    if ((await show(root, { oid: head })).pushed && args.allowPushed !== true)
      throw Error('上一次提交已经推送到远端。修改它会改写历史，之后只能强制推送，需要单独确认。');
  }
  await git(root, ['commit',...(args.amend ? ['--amend'] : []),'-F','-'], [0], { input: message });
  return { oid: await peel(root, 'HEAD') };
}
// A revert or cherry-pick that stops half way leaves the repository in a named state.
async function stopped(root, error, what) {
  const state = await progress(root);
  if (!state) throw explain(error);
  return { ok: false, reason: 'stopped', state, message: what + '没有完成，仓库停在「' + state.label + '进行中」的状态。\n' +
    '可以在审阅面板解决冲突并暂存后提交，或点「中止」回到操作之前。\n\n' + error.message };
}
async function sequence(root, args, verb, label) {
  const info = await show(root, { oid: args.oid });
  await guardHead(root, args.expectHead);
  const mainline = info.parents.length > 1 ? ['-m','1'] : [];
  try { await git(root, [verb, ...(verb === 'revert' ? ['--no-edit'] : []), ...mainline, info.oid]); }
  catch (error) { return stopped(root, error, label); }
  return { ok: true, oid: await peel(root, 'HEAD') };
}
async function reset(root, args, ctx) {
  const oid = await commit(root, args.oid), previous = await guardHead(root, args.expectHead);
  if (!['soft','mixed','hard'].includes(args.mode)) throw Error('参数错误。');
  let backup = '';
  if (args.mode === 'hard') {
    if (args.confirm !== 'hard:' + oid) throw Error('硬重置会丢弃未提交的修改，需要单独确认。');
    // Optional checkpoint from the review feature, when that feature is present.
    if (ctx.checkpoint) await ctx.checkpoint(root, { reason: 'reset --hard' });
    // Independently keep tracked, uncommitted changes as an unreferenced stash
    // commit under a private ref, so that a mistaken reset stays recoverable.
    const made = await run(root, ['-c','user.name=AgentTerm','-c','user.email=agentterm@localhost','stash','create','AgentTerm: before reset --hard']);
    if (made.code) throw Error('无法在重置前备份未提交的修改，已取消重置。\n' + scrub(made.err));
    backup = line(made.out);
    if (backup) await git(root, ['update-ref','-m','AgentTerm: before reset --hard','refs/agentterm/reset-backup/' + Date.now(), await commit(root, backup)]);
  }
  await git(root, ['reset','--' + args.mode, oid]).catch(error => { throw explain(error); });
  return { ok: true, previous, oid, backup };
}
async function abort(root, args) {
  const state = await progress(root);
  if (!state || state.name !== args.state || !['merge','rebase','cherry-pick','revert'].includes(state.name))
    throw Error('仓库状态已变化，请刷新后重试。');
  await git(root, [state.name,'--abort']);
  return summary(root);
}

// ---- Network ---------------------------------------------------------------------
const authHint = '需要交互式认证或凭证不可用。AgentTerm 不保存也不传递任何凭证，请在终端里对该仓库执行一次相同的 git 命令（例如 git fetch 或 git push）完成认证，然后重试。';
function classify(err) {
  if (/terminal prompts disabled|could not read (Username|Password)|Authentication failed|Permission denied \(|Host key verification failed|askpass|Invalid username or (password|token)|HTTP (401|403)/i.test(err))
    return ['auth', /Host key verification failed/i.test(err) ? '无法验证远端主机密钥。请在终端里连接一次该主机并确认其指纹，然后重试。' : authHint];
  if (/\[rejected\]|\[remote rejected\]|failed to push some refs/i.test(err)) {
    if (/stale info/i.test(err)) return ['stale', '远端分支在你上次获取之后又有新的提交，已拒绝强制推送。请先获取并核对远端的提交。'];
    if (/fetch first|non-fast-forward/i.test(err)) return ['rejected', '推送被拒绝：远端包含本地没有的提交。请先拉取并整合，然后再推送。'];
    return ['rejected', '推送被远端或钩子拒绝。'];
  }
  if (/Not possible to fast-forward|diverging branches|divergent branches/i.test(err))
    return ['diverged', '本地与远端分支已经分叉，无法快进。可以选择变基（rebase）或合并（merge），也可以在终端处理。'];
  if (/Could not resolve host|Connection refused|unable to access|Could not read from remote repository|does not appear to be a git repository|Operation timed out|Failed to connect/i.test(err))
    return ['remote', '无法连接远端。请检查网络和远端地址。'];
  return ['failed', ''];
}
const plans = {
  async gitFetch(root, args) {
    const names = await remotes(root);
    if (!names.length) throw Error('此仓库没有配置远端。');
    const target = args.remote ? [await remote(root, args.remote)] : ['--all'];
    return { label: '获取', args: ['fetch','--progress',...(args.prune ? ['--prune'] : []), ...(args.remote ? ['--'] : []), ...target] };
  },
  async gitPull(root, args) {
    const head = await current(root, '拉取'), up = await upstreamOf(root, head.branch);
    if (!up.ref || !up.merge) throw Error('当前分支「' + head.branch + '」没有上游分支。请先设置上游，或推送一次以建立上游。');
    if (up.remote === '.') throw Error('当前分支的上游是本地分支，请在终端处理。');
    await remote(root, up.remote);
    const mode = { ff: ['--no-rebase','--ff-only'], rebase: ['--rebase'], merge: ['--no-rebase','--ff','--no-edit'] }[args.mode || 'ff'];
    if (!mode) throw Error('参数错误。');
    return { label: '拉取', args: ['pull','--progress',...mode,'--',up.remote,up.merge] };
  },
  async gitPush(root, args) {
    const plan = await pushPlan(root, args), lease = [];
    if (plan.setUpstream && args.setUpstream !== true)
      throw Error('分支「' + plan.branch + '」还没有对应的上游。请确认远端与分支名后再推送。');
    if (args.force) {
      const name = plan.remote + '/' + plan.to;
      if (args.confirm !== name) throw Error('强制推送会覆盖远端的提交，需要输入 ' + name + ' 确认。');
      if (plan.protected && args.confirmProtected !== true) throw Error(name + ' 是默认分支，强制推送需要再次确认。');
      if (typeof args.expect !== 'string' || args.expect !== plan.tracking) throw Error('远端分支的已知位置已变化，请刷新后重新确认。');
      // Only --force-with-lease, pinned to the commit the user was shown.
      lease.push('--force-with-lease=refs/heads/' + plan.to + ':' + plan.tracking);
    }
    return { label: args.force ? '强制推送' : '推送', args: ['push','--progress',...(args.setUpstream === true ? ['--set-upstream'] : []),
      ...lease,'--',plan.remote,'refs/heads/' + plan.branch + ':refs/heads/' + plan.to] };
  }
};

const READ = { gitSummary: summary, gitBranches: overview, gitLog: log, gitShow: show, gitShowDiff: showDiff, gitPreflight: preflight };
const WRITE = { gitCheckout: checkout, gitBranchCreate: branchCreate, gitBranchRename: branchRename, gitBranchDelete: branchDelete,
  gitUpstream: setUpstream, gitCommit: commitStaged, gitReset: reset, gitAbort: abort,
  gitRevert: (root, args) => sequence(root, args, 'revert', '还原'),
  gitCherryPick: (root, args) => sequence(root, args, 'cherry-pick', '拣选') };
const CONTROL = ['gitCancel','gitProgress'];
const OPS = [...Object.keys(READ), ...Object.keys(WRITE), ...Object.keys(plans), ...CONTROL];
// Operations of workspace.cjs that never touch the index, refs or worktree
// through Git. Everything else waits for a running synchronisation to finish.
// Checkpoints only add objects and refs under refs/agentterm/, which is safe next to a fetch or push.
const PASSIVE = new Set(['list','read','save','files','status','diff','trees','treeStatus','checkpoint','checkpoints',
  'checkpointFiles','checkpointDiff','checkpointPlan','checkpointClear']);

// One instance lives in the main process.
//   directory(path)  the store's identity check for an authorised directory
//   enqueue(fn)      runs fn in the shared disk queue
// Quick operations stay in the disk queue. A network operation validates and
// takes its repository's lock inside that queue, then runs outside it, so it never
// delays the queue. While it runs, operations that change the same repository
// (all its worktrees share one lock) are refused instead of being left waiting.
class GitService {
  constructor({ directory, enqueue, timeout = 30000, networkTimeout = 600000, checkpoint } = {}) {
    Object.assign(this, { directory, enqueue, timeout, networkTimeout, checkpoint });
    this.active = new Map();
    this.keys = new Map();
  }
  has(op) { return OPS.includes(op); }
  async key(root) {
    if (!this.keys.has(root))
      this.keys.set(root, await fs.realpath(path.resolve(root, line(await git(root, ['rev-parse','--git-common-dir'])))));
    return this.keys.get(root);
  }
  // Called from the disk queue before an operation that changes a repository.
  async guard(root, op) {
    if (!this.active.size || PASSIVE.has(op)) return;
    const busy = this.active.get(await this.key(root).catch(() => ''));
    if (busy) throw Error('正在' + busy.label + '，请等待完成或先取消，然后重试。');
  }
  async call(op, args) {
    if (!this.has(op) || !args || typeof args !== 'object') throw Error('不支持的操作。');
    if (CONTROL.includes(op)) {
      const job = this.active.get(await this.key(this.directory(args.project)).catch(() => ''));
      if (op === 'gitCancel') { job?.hold.kill?.(); return !!job; }
      return job ? { op: job.op, label: job.label, seconds: Math.round((Date.now() - job.since) / 1000), line: mask(job.line) } : null;
    }
    if (plans[op]) return this.network(op, args);
    return this.enqueue(async () => {
      const root = this.directory(args.project);
      await repository(root);
      if (WRITE[op]) await this.guard(root, op);
      return (READ[op] || WRITE[op])(root, args, { checkpoint: this.checkpoint });
    });
  }
  async network(op, args) {
    const job = await this.enqueue(async () => {
      const root = this.directory(args.project);
      await repository(root);
      const key = await this.key(root);
      await this.guard(root, op);
      const plan = await plans[op](root, args);
      const entry = { ...plan, op, root, key, since: Date.now(), line: '', hold: {} };
      this.active.set(key, entry);
      return entry;
    });
    try {
      const result = await run(job.root, job.args, { network: true, timeout: this.networkTimeout, hold: job.hold,
        onLine: text => { job.line = text.slice(0, 300); } });
      const output = scrub(result.err + '\n' + result.out);
      if (!result.code) return { ok: true, message: job.label + '完成。', output, head: await summary(job.root).catch(() => null) };
      const state = op === 'gitPull' ? await progress(job.root).catch(() => null) : null;
      if (state) return { ok: false, reason: 'stopped', state, output, message: '拉取时出现冲突，仓库停在「' + state.label +
        '进行中」的状态。\n可以在审阅面板解决冲突并暂存后提交，或点「中止」回到拉取之前。' };
      const [reason, hint] = classify(result.err);
      return { ok: false, reason, output, message: (hint || job.label + '失败。') };
    } catch (error) {
      if (!error.reason) throw error;
      return { ok: false, reason: error.reason, output: error.err || '',
        message: error.reason === 'timeout' ? job.label + '超时（' + Math.round(this.networkTimeout / 1000) + ' 秒），已终止。'
          : error.reason === 'cancelled' ? job.label + '已取消。如果仓库停在中间状态，请刷新后查看。' : error.message };
    } finally {
      this.active.delete(job.key);
    }
  }
  // Stops running network commands; used when the application quits.
  close() { for (const job of this.active.values()) job.hold.kill?.(); }
}
module.exports = { GitService, OPS, mask, scrub };
