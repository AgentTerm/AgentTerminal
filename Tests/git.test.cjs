// Branches, history, commits and synchronisation against real Git in throwaway
// repositories. Remotes are local bare repositories or a loopback HTTP server:
// nothing here reaches the network or touches this project's own repository.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { GitService, OPS, mask, scrub } = require('../electron/git.cjs');
const { workspace } = require('../electron/workspace.cjs');

process.env.GIT_CONFIG_NOSYSTEM='1';
process.env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';
for (const key of ['http_proxy','https_proxy','HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','all_proxy']) delete process.env[key];
process.env.NO_PROXY='127.0.0.1,localhost';
const posix=process.platform!=='win32';
const who=['-c','user.name=Tests','-c','user.email=tests@example.invalid'];
const sh=(cwd,...args)=>execFileSync('git',[...who,...args],{cwd,stdio:['ignore','pipe','pipe']}).toString().trim();

function fixture(t,options={}) {
  const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-git-')));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const root=path.join(home,'project'), bare=path.join(home,'origin.git'), other=path.join(home,'other');
  fs.mkdirSync(root);
  const git=(...args)=>sh(root,...args);
  git('init','-q','-b','main');
  git('config','user.name','Tests');git('config','user.email','tests@example.invalid');
  const write=(file,text,dir=root)=>{
    fs.mkdirSync(path.dirname(path.join(dir,file)),{recursive:true});
    fs.writeFileSync(path.join(dir,file),text);
  };
  const commit=(file,text,message='add '+file,dir=root)=>{
    write(file,text,dir);sh(dir,'--literal-pathspecs','add','--',file);sh(dir,'commit','-qm',message);
    return sh(dir,'rev-parse','HEAD');
  };
  const allowed=new Set([root]);
  let disk=Promise.resolve();
  const service=new GitService({directory:dir=>{ if(!allowed.has(dir)) throw Error('请重新选择并信任项目目录。'); return dir; },
    enqueue:work=>{const job=disk.then(work);disk=job.catch(()=>{});return job;},networkTimeout:options.networkTimeout??20000});
  const call=(op,args={},project=root)=>service.call(op,{project,...args});
  const base=commit('a.txt','one\n','初始提交');
  // A bare "origin" plus a second clone that plays another contributor.
  const remote=()=>{
    execFileSync('git',['init','-q','--bare','-b','main',bare]);
    git('remote','add','origin',bare);
    git('push','-q','-u','origin','main');
    execFileSync('git',['clone','-q',bare,other],{stdio:'ignore'});
    return {bare,other,theirs:(file,text,message)=>{const oid=commit(file,text,message,other);sh(other,'push','-q','origin','HEAD');return oid;}};
  };
  const head=()=>git('rev-parse','HEAD');
  return {home,root,git,write,commit,call,service,base,remote,head,allowed,enqueue:work=>service.enqueue(work)};
}
const names=list=>list.map(item=>item.name);

test('branches: list, upstream, ahead and behind, tags, remotes and identity',async t=>{
  const f=fixture(t), {theirs}=f.remote();
  f.git('branch','feature/登录');
  f.git('tag','v1.0');f.git('tag','-a','v1.1','-m','带注释的标签');
  f.commit('b.txt','two\n','本地提交');
  theirs('c.txt','three\n','远端提交');
  f.git('fetch','-q');
  const o=await f.call('gitBranches');
  assert.deepEqual(o.head,{branch:'main',oid:f.head(),detached:false,unborn:false,upstream:'origin/main',ahead:1,behind:1,dirty:0,gone:false});
  assert.deepEqual(names(o.local).sort(),['feature/登录','main']);
  const main=o.local.find(b=>b.name==='main');
  assert.equal(main.current,true);
  assert.equal(main.upstream,'origin/main');
  assert.deepEqual([main.ahead,main.behind],[1,1]);
  assert.equal(main.subject,'本地提交');
  assert.ok(main.time>1e9);
  assert.equal(o.local.find(b=>b.name==='feature/登录').upstream,'');
  assert.deepEqual(names(o.remote),['origin/main']);
  assert.equal(o.remote[0].subject,'远端提交');
  assert.equal(o.remote[0].local,true);
  assert.deepEqual(names(o.tags).sort(),['v1.0','v1.1']);
  assert.equal(o.tags.find(tag=>tag.name==='v1.1').oid,f.base,'an annotated tag is shown by its commit');
  assert.equal(o.remotes[0].name,'origin');
  assert.deepEqual(o.identity,{name:'Tests',email:'tests@example.invalid',configured:true,usable:true});
  assert.equal(o.state,null);
  f.write('a.txt','dirty\n');
  assert.equal((await f.call('gitSummary')).dirty,1);
});

test('branches: create, switch, rename, set upstream and delete with every refusal',async t=>{
  const f=fixture(t);f.remote();
  assert.deepEqual(await f.call('gitBranchCreate',{name:'topic'}),{name:'topic',oid:f.base});
  assert.equal((await f.call('gitSummary')).branch,'main','creating does not switch');
  await assert.rejects(f.call('gitBranchCreate',{name:'topic'}),/已存在/);
  await f.call('gitBranchCreate',{name:'work',from:{kind:'branch',name:'topic'},checkout:true});
  assert.equal((await f.call('gitSummary')).branch,'work');
  const tip=f.commit('w.txt','w\n','work 上的提交');
  await f.call('gitBranchCreate',{name:'from-commit',from:{kind:'oid',name:f.base}});
  assert.equal(f.git('rev-parse','from-commit'),f.base);
  f.git('tag','v1');
  await f.call('gitBranchCreate',{name:'from-tag',from:{kind:'tag',name:'v1'}});
  assert.equal(f.git('rev-parse','from-tag'),tip);

  assert.equal((await f.call('gitCheckout',{target:{kind:'branch',name:'main'}})).branch,'main');
  await assert.rejects(f.call('gitCheckout',{target:{kind:'branch',name:'missing'}}),/不存在/);

  assert.deepEqual(await f.call('gitBranchRename',{name:'topic',to:'topic/改名'}),{name:'topic/改名'});
  await assert.rejects(f.call('gitBranchRename',{name:'topic/改名',to:'work'}),/已存在/);
  await assert.rejects(f.call('gitBranchRename',{name:'gone',to:'x'}),/不存在/);

  assert.equal((await f.call('gitUpstream',{branch:'work',upstream:'origin/main'})).ref,'refs/remotes/origin/main');
  assert.equal(f.git('rev-parse','--abbrev-ref','work@{upstream}'),'origin/main');
  assert.equal((await f.call('gitUpstream',{branch:'work',upstream:''})).ref,'');
  await assert.rejects(f.call('gitUpstream',{branch:'work',upstream:'origin/none'}),/不存在/);

  // Deleting: the current branch, an unmerged branch, then the confirmed force.
  await assert.rejects(f.call('gitBranchDelete',{name:'main'}),/当前所在的分支/);
  const refused=await f.call('gitBranchDelete',{name:'work'});
  assert.equal(refused.ok,false);
  assert.equal(refused.reason,'unmerged');
  assert.equal(refused.unique,0,'the tag still reaches the commit');
  assert.match(refused.message,/尚未完全合并[\s\S]*not fully merged/);
  f.git('tag','-d','v1');f.git('branch','-D','from-tag');
  const info=await f.call('gitPreflight',{action:'deleteBranch',name:'work'});
  assert.deepEqual([info.unique,info.oid,info.current],[1,tip,false]);
  await assert.rejects(f.call('gitBranchDelete',{name:'work',force:true}),/已变化/);
  await assert.rejects(f.call('gitBranchDelete',{name:'work',force:true,expect:f.base}),/已变化/);
  assert.equal(f.git('rev-parse','work'),tip,'a stale confirmation deletes nothing');
  assert.equal((await f.call('gitBranchDelete',{name:'work',force:true,expect:tip})).ok,true);
  assert.equal((await f.call('gitBranchDelete',{name:'from-commit'})).ok,true,'a merged branch goes with -d');
  assert.deepEqual(names((await f.call('gitBranches')).local).sort(),['main','topic/改名']);
});

test('switching: Git decides about local changes, remote branches become tracking branches, detaching needs consent',async t=>{
  const f=fixture(t), {theirs}=f.remote();
  f.git('switch','-qc','side');f.commit('a.txt','side\n','side 改 a');f.git('switch','-q','main');
  // An unrelated edit travels along; a conflicting one is refused and kept.
  f.write('new.txt','untracked\n');
  assert.equal((await f.call('gitCheckout',{target:{kind:'branch',name:'side'}})).branch,'side');
  await f.call('gitCheckout',{target:{kind:'branch',name:'main'}});
  f.write('a.txt','local edit\n');
  await assert.rejects(f.call('gitCheckout',{target:{kind:'branch',name:'side'}}),/Git 已拒绝操作，没有改动任何文件[\s\S]*a\.txt/);
  assert.equal(fs.readFileSync(path.join(f.root,'a.txt'),'utf8'),'local edit\n');
  assert.equal((await f.call('gitSummary')).branch,'main');
  assert.equal(f.git('stash','list'),'','nothing was stashed on the user\'s behalf');
  f.git('checkout','-q','--','a.txt');

  sh(path.join(f.home,'other'),'switch','-qc','feature/x');theirs('x.txt','x\n','远端分支');
  f.git('fetch','-q');
  const o=await f.call('gitBranches');
  assert.equal(o.remote.find(b=>b.name==='origin/feature/x').local,false);
  assert.equal((await f.call('gitCheckout',{target:{kind:'remote',name:'origin/feature/x'}})).branch,'feature/x');
  assert.equal(f.git('rev-parse','--abbrev-ref','@{upstream}'),'origin/feature/x');
  await assert.rejects(f.call('gitCheckout',{target:{kind:'remote',name:'origin/feature/x'}}),/已存在/);
  await assert.rejects(f.call('gitCheckout',{target:{kind:'remote',name:'origin/HEAD'}}),/不存在|无效/);

  await assert.rejects(f.call('gitCheckout',{target:{kind:'oid',name:f.base}}),/需要确认/);
  const detached=await f.call('gitCheckout',{target:{kind:'oid',name:f.base},detach:true});
  assert.deepEqual([detached.detached,detached.branch,detached.oid],[true,'',f.base]);
  const state=await f.call('gitBranches');
  assert.ok(state.local.every(b=>!b.current));
  await assert.rejects(f.call('gitPush',{}),/分离头指针/);
  await assert.rejects(f.call('gitPull',{}),/分离头指针/);
});

test('history: pages, filters, merges, decorations and non-ASCII messages',async t=>{
  const f=fixture(t);
  for (let i=1;i<=7;i++) f.commit('n.txt','v'+i+'\n','提交 '+i);
  f.git('switch','-qc','side',f.base);
  sh(f.root,'-c','user.name=张三','-c','user.email=zhang@example.invalid','commit','-q','--allow-empty','-m','修复：登录页 🚀');
  f.write('dir/深 层.txt','x\n');f.git('add','.');f.git('commit','-qm','side adds a file');
  f.git('switch','-q','main');f.git('merge','-q','--no-ff','side','-m','合并 side');
  f.git('tag','v2');
  const first=await f.call('gitLog',{limit:4});
  assert.equal(first.commits.length,4);
  assert.equal(first.more,true);
  assert.equal(first.commits[0].subject,'合并 side');
  assert.equal(first.commits[0].parents.length,2);
  assert.deepEqual(first.commits[0].refs,[{kind:'branch',name:'main',head:true},{kind:'tag',name:'v2'}]);
  const all=[...first.commits];
  for (let skip=4;;skip+=4) {
    const page=await f.call('gitLog',{limit:4,skip});
    all.push(...page.commits);
    if (!page.more) break;
  }
  assert.equal(all.length,11);
  assert.equal(new Set(all.map(c=>c.oid)).size,11,'pages do not overlap');
  assert.deepEqual(all.filter(c=>!c.parents.length).map(c=>c.subject),['初始提交']);
  assert.ok(all.every(c=>/^[0-9a-f]{40}$/.test(c.oid)&&c.time>1e9));
  assert.ok(all.find(c=>c.subject==='side adds a file').refs.some(r=>r.kind==='branch'&&r.name==='side'));

  assert.deepEqual((await f.call('gitLog',{query:'登录页'})).commits.map(c=>c.subject),['修复：登录页 🚀']);
  assert.deepEqual((await f.call('gitLog',{query:'张三',by:'author'})).commits.map(c=>c.author),['张三']);
  assert.deepEqual((await f.call('gitLog',{query:'dir/深 层.txt',by:'path'})).commits.map(c=>c.subject),['side adds a file']);
  assert.equal((await f.call('gitLog',{query:'n.txt',by:'path'})).commits.length,7);
  assert.equal((await f.call('gitLog',{query:'.*',by:'message'})).commits.length,0,'patterns are fixed strings');
  // A branch that is not checked out, and every branch at once.
  assert.equal((await f.call('gitLog',{from:{kind:'branch',name:'side'}})).commits.length,3);
  f.git('switch','-q','--detach',f.base);
  f.git('update-ref','refs/agentterm/checkpoints/1',all[0].oid);f.git('branch','-D','main','side');f.git('tag','-d','v2');
  f.git('branch','only',all[3].oid);
  const scoped=await f.call('gitLog',{all:true});
  assert.ok(scoped.commits.length&&!scoped.commits.some(c=>c.oid===all[0].oid),'private refs stay out of "all branches"');
  assert.deepEqual(scoped.commits.find(c=>c.oid===f.base).refs,[{kind:'head',name:'HEAD'}]);
});

test('commit details: message, files with counts, diffs for normal, root and merge commits',async t=>{
  const f=fixture(t);
  f.write('a.txt','one\nTWO\n');f.write('新 文件.txt','内容\n');f.write('bin.dat',Buffer.from([0,1,2,255]));
  f.git('add','.');
  f.git('commit','-q','-m','标题行','-m','正文第一段。\n\n- 列表 <script>alert(1)</script>');
  const oid=f.head(), info=await f.call('gitShow',{oid});
  assert.equal(info.message,'标题行\n\n正文第一段。\n\n- 列表 <script>alert(1)</script>');
  assert.deepEqual([info.author,info.email,info.parents],['Tests','tests@example.invalid',[f.base]]);
  assert.deepEqual(info.files,[{kind:'M',path:'a.txt',add:1,del:0},{kind:'A',path:'bin.dat',add:null,del:null},{kind:'A',path:'新 文件.txt',add:1,del:0}]);
  assert.equal(info.pushed,false);
  const diff=(await f.call('gitShowDiff',{oid,path:'a.txt'})).text;
  assert.match(diff,/^diff --git a\/a\.txt b\/a\.txt[\s\S]*@@ -1 \+1,2 @@\n one\n\+TWO\n$/);
  assert.match((await f.call('gitShowDiff',{oid,path:'新 文件.txt'})).text,/\+内容/);
  assert.match((await f.call('gitShowDiff',{oid:f.base,path:'a.txt'})).text,/new file mode[\s\S]*\+one/,'a root commit diffs against nothing');
  assert.deepEqual((await f.call('gitShow',{oid:f.base})).files,[{kind:'A',path:'a.txt',add:1,del:0}]);
  // A merge is shown against its first parent.
  f.git('switch','-qc','side',f.base);f.commit('s.txt','s\n');f.git('switch','-q','main');
  f.git('merge','-q','--no-ff','side','-m','merge');
  const merge=await f.call('gitShow',{oid:f.head()});
  assert.equal(merge.parents.length,2);
  assert.deepEqual(merge.files,[{kind:'A',path:'s.txt',add:1,del:0}]);
  assert.match((await f.call('gitShowDiff',{oid:f.head(),path:'s.txt'})).text,/\+s/);
  await assert.rejects(f.call('gitShow',{oid:'0'.repeat(40)}),/找不到提交/);
});

test('commit: multi-line message, staged version check, identity guidance and amend',async t=>{
  const f=fixture(t);f.remote();
  f.write('a.txt','two\n');f.git('add','a.txt');
  const before=await f.call('gitPreflight',{action:'commit'});
  assert.deepEqual(before.staged,['a.txt']);
  assert.equal(before.identity.configured,true);
  assert.deepEqual(before.last,{oid:f.base,message:'初始提交',pushed:true,merge:false});
  await assert.rejects(f.call('gitCommit',{message:'  ',stagedVersion:before.stagedVersion}),/请填写提交信息/);
  await assert.rejects(f.call('gitCommit',{message:'x',stagedVersion:'stale'}),/已变化/);
  f.write('b.txt','b\n');f.git('add','b.txt');
  await assert.rejects(f.call('gitCommit',{message:'x',stagedVersion:before.stagedVersion}),/已变化/,'the index moved after the dialog opened');
  const now=await f.call('gitPreflight',{action:'commit'});
  const made=await f.call('gitCommit',{message:'标题\n\n正文一\n# 不是注释\n-m 不是选项',stagedVersion:now.stagedVersion});
  assert.equal(made.oid,f.head());
  assert.equal(f.git('log','-1','--format=%B'),'标题\n\n正文一\n# 不是注释\n-m 不是选项');
  assert.equal(f.git('rev-parse','HEAD~1'),f.base);

  // Amend an unpushed commit: new message, plus whatever is staged.
  f.write('c.txt','c\n');f.git('add','c.txt');
  let state=await f.call('gitPreflight',{action:'commit'});
  assert.equal(state.last.pushed,false);
  const amended=await f.call('gitCommit',{message:'改写后的标题',stagedVersion:state.stagedVersion,amend:true});
  assert.notEqual(amended.oid,made.oid);
  assert.equal(f.git('rev-parse','HEAD~1'),f.base,'still one commit on top of the base');
  assert.equal(f.git('log','-1','--format=%s'),'改写后的标题');
  assert.deepEqual(f.git('show','--format=','--name-only','HEAD').split('\n').sort(),['a.txt','b.txt','c.txt']);

  // A pushed commit needs explicit consent.
  f.git('push','-q','origin','main');
  state=await f.call('gitPreflight',{action:'commit'});
  assert.equal(state.last.pushed,true);
  await assert.rejects(f.call('gitCommit',{message:'again',stagedVersion:state.stagedVersion,amend:true}),/已经推送到远端[\s\S]*强制推送/);
  assert.equal(f.head(),amended.oid);
  assert.notEqual((await f.call('gitCommit',{message:'again',stagedVersion:state.stagedVersion,amend:true,allowPushed:true})).oid,amended.oid);

  // No usable identity: a clear instruction instead of Git's failure.
  f.git('config','--unset','user.name');f.git('config','--unset','user.email');f.git('config','user.useConfigOnly','true');
  f.write('d.txt','d\n');f.git('add','d.txt');
  state=await f.call('gitPreflight',{action:'commit'});
  assert.deepEqual([state.identity.usable,state.identity.configured],[false,false]);
  await assert.rejects(f.call('gitCommit',{message:'x',stagedVersion:state.stagedVersion}),/尚未配置提交身份[\s\S]*git config --global user\.name/);
  assert.equal(f.git('diff','--cached','--name-only'),'d.txt','the staged file is still staged');
});

test('a commit hook runs and can refuse: --no-verify is never used',{skip:!posix},async t=>{
  const f=fixture(t);
  fs.writeFileSync(path.join(f.root,'.git/hooks/pre-commit'),'#!/bin/sh\necho "钩子拒绝了这次提交" >&2\nexit 1\n',{mode:0o755});
  f.write('a.txt','two\n');f.git('add','a.txt');
  const state=await f.call('gitPreflight',{action:'commit'});
  await assert.rejects(f.call('gitCommit',{message:'x',stagedVersion:state.stagedVersion}),/钩子拒绝了这次提交/);
  assert.equal(f.head(),f.base);
});

test('revert and cherry-pick: success, stale HEAD, conflict state and abort',async t=>{
  const f=fixture(t);
  const second=f.commit('a.txt','one\ntwo\n','加第二行');
  const third=f.commit('b.txt','b\n','加 b');
  await assert.rejects(f.call('gitRevert',{oid:third,expectHead:second}),/HEAD 已变化/);
  const reverted=await f.call('gitRevert',{oid:third,expectHead:third});
  assert.equal(reverted.ok,true);
  assert.equal(reverted.oid,f.head());
  assert.match(f.git('log','-1','--format=%s'),/^Revert "加 b"/);
  assert.equal(fs.existsSync(path.join(f.root,'b.txt')),false);
  assert.equal(f.git('rev-parse','HEAD~1'),third,'a revert adds a commit and keeps history');

  // Cherry-pick a commit from another branch.
  f.git('switch','-qc','side',f.base);
  const pick=f.commit('p.txt','p\n','side 上的修复');
  const clash=f.commit('a.txt','SIDE\n','side 改 a');
  f.git('switch','-q','main');
  const before=f.head();
  const picked=await f.call('gitCherryPick',{oid:pick,expectHead:before});
  assert.equal(picked.ok,true);
  assert.equal(f.git('log','-1','--format=%s'),'side 上的修复');
  assert.equal(f.git('rev-parse','HEAD~1'),before);

  // A conflicting pick stops; the state is reported and can be aborted.
  const tip=f.head();
  const stuck=await f.call('gitCherryPick',{oid:clash,expectHead:tip});
  assert.deepEqual([stuck.ok,stuck.reason,stuck.state.name],[false,'stopped','cherry-pick']);
  assert.match(stuck.message,/停在「拣选（cherry-pick）进行中」[\s\S]*中止/);
  assert.equal((await f.call('gitBranches')).state.name,'cherry-pick');
  await assert.rejects(f.call('gitAbort',{state:'merge'}),/状态已变化/);
  await f.call('gitAbort',{state:'cherry-pick'});
  assert.equal(f.head(),tip);
  assert.equal(f.git('status','--porcelain'),'');
  assert.equal((await f.call('gitBranches')).state,null);

  const stuckRevert=await f.call('gitRevert',{oid:second,expectHead:tip}).then(async first=>{
    // Reverting "加第二行" applies cleanly here; make a real conflict instead.
    if (first.ok) { f.commit('a.txt','one\nTWO changed\n','改第二行'); f.git('reset','-q','--hard','HEAD~2');
      f.commit('a.txt','one\nTWO changed\n','改第二行'); return f.call('gitRevert',{oid:second,expectHead:f.head()}); }
    return first;
  });
  assert.deepEqual([stuckRevert.ok,stuckRevert.state.name],[false,'revert']);
  await f.call('gitAbort',{state:'revert'});
  assert.equal(f.git('status','--porcelain'),'');

  // A merge commit is reverted and picked against its first parent.
  f.git('switch','-qc','m1',f.base);f.commit('m.txt','m\n');f.git('switch','-q','main');
  f.git('merge','-q','--no-ff','m1','-m','合并 m1');
  const merge=f.head();
  assert.equal((await f.call('gitPreflight',{action:'pick',oid:merge})).merge,true);
  assert.equal((await f.call('gitRevert',{oid:merge,expectHead:merge})).ok,true);
  assert.equal(fs.existsSync(path.join(f.root,'m.txt')),false);
  // Local edits that the operation would overwrite: refused, nothing lost.
  f.write('a.txt','precious\n');
  const head=f.head();
  await assert.rejects(f.call('gitCherryPick',{oid:clash,expectHead:head}),/a\.txt/);
  assert.equal(fs.readFileSync(path.join(f.root,'a.txt'),'utf8'),'precious\n');
  assert.equal(f.head(),head);
});

test('reset: soft and mixed keep the work; hard needs its own confirmation and backs up tracked edits',async t=>{
  const f=fixture(t);
  const second=f.commit('a.txt','one\ntwo\n','second');
  const third=f.commit('b.txt','b\n','third');
  await assert.rejects(f.call('gitReset',{oid:second,mode:'soft',expectHead:second}),/HEAD 已变化/);
  await assert.rejects(f.call('gitReset',{oid:second,mode:'keep',expectHead:third}),/参数错误/);
  const soft=await f.call('gitReset',{oid:second,mode:'soft',expectHead:third});
  assert.deepEqual([soft.previous,soft.oid,soft.backup],[third,second,'']);
  assert.equal(f.git('diff','--cached','--name-only'),'b.txt','soft keeps the changes staged');
  f.git('commit','-qm','third again');
  const again=f.head();
  await f.call('gitReset',{oid:second,mode:'mixed',expectHead:again});
  assert.equal(f.git('diff','--cached','--name-only'),'');
  assert.equal(f.git('status','--porcelain'),'?? b.txt','mixed keeps the files in the worktree');
  f.git('add','b.txt');f.git('commit','-qm','third once more');

  f.write('a.txt','one\ntwo\nunsaved work\n');f.write('untracked.txt','keep\n');
  const tip=f.head(), plan=await f.call('gitPreflight',{action:'reset',oid:f.base});
  assert.deepEqual([plan.dropped,plan.dirty,plan.dirtyTotal,plan.branch],[2,['a.txt'],1,'main']);
  await assert.rejects(f.call('gitReset',{oid:f.base,mode:'hard',expectHead:tip}),/需要单独确认/);
  await assert.rejects(f.call('gitReset',{oid:f.base,mode:'hard',expectHead:tip,confirm:'hard:'+second}),/需要单独确认/);
  assert.equal(f.head(),tip);
  const hard=await f.call('gitReset',{oid:f.base,mode:'hard',expectHead:tip,confirm:'hard:'+f.base});
  assert.equal(f.head(),f.base);
  assert.equal(fs.readFileSync(path.join(f.root,'a.txt'),'utf8'),'one\n');
  assert.equal(fs.readFileSync(path.join(f.root,'untracked.txt'),'utf8'),'keep\n','untracked files are not touched');
  // Both the dropped commits and the discarded edit can still be reached.
  assert.equal(hard.previous,tip);
  assert.match(hard.backup,/^[0-9a-f]{40}$/);
  assert.match(f.git('show',hard.backup+':a.txt'),/unsaved work/);
  assert.match(f.git('for-each-ref','--format=%(objectname)','refs/agentterm/reset-backup'),new RegExp(hard.backup));
  assert.equal(f.git('stash','list'),'','the user\'s stash list is not used');
  const clean=await f.call('gitReset',{oid:f.base,mode:'hard',expectHead:f.base,confirm:'hard:'+f.base});
  assert.equal(clean.backup,'','nothing to back up in a clean worktree');
});

test('an optional checkpoint hook runs before a hard reset and can stop it',async t=>{
  const f=fixture(t), second=f.commit('a.txt','two\n'), seen=[];
  f.service.checkpoint=async(root,info)=>{seen.push([root,info.reason]);throw Error('检查点失败');};
  await assert.rejects(f.call('gitReset',{oid:f.base,mode:'hard',expectHead:second,confirm:'hard:'+f.base}),/检查点失败/);
  assert.equal(f.head(),second);
  f.service.checkpoint=async(root,info)=>{seen.push([root,info.reason]);};
  await f.call('gitReset',{oid:f.base,mode:'hard',expectHead:second,confirm:'hard:'+f.base});
  assert.deepEqual(seen,[[f.root,'reset --hard'],[f.root,'reset --hard']]);
  assert.equal(f.head(),f.base);
});

test('fetch and pull: prune, fast-forward, diverged, rebase, merge and conflicts',async t=>{
  const f=fixture(t), {theirs,other}=f.remote();
  sh(other,'switch','-qc','temp');theirs('t.txt','t\n','temp');sh(other,'switch','-q','main');
  const fetched=await f.call('gitFetch',{});
  assert.equal(fetched.ok,true);
  assert.ok(names((await f.call('gitBranches')).remote).includes('origin/temp'));
  sh(other,'push','-q','origin','--delete','temp');
  await f.call('gitFetch',{remote:'origin'});
  assert.ok(names((await f.call('gitBranches')).remote).includes('origin/temp'),'without prune the stale branch stays');
  await f.call('gitFetch',{remote:'origin',prune:true});
  assert.deepEqual(names((await f.call('gitBranches')).remote),['origin/main']);
  await assert.rejects(f.call('gitFetch',{remote:'nope'}),/远端不存在/);

  // Fast-forward.
  const ahead=theirs('c.txt','c\n','远端新增');
  const pulled=await f.call('gitPull',{});
  assert.deepEqual([pulled.ok,pulled.head.oid,pulled.head.behind],[true,ahead,0]);
  // Diverged: --ff-only refuses and changes nothing; the user picks a strategy.
  const mine=f.commit('mine.txt','m\n','本地提交');
  theirs('d.txt','d\n','远端又一个');
  const refused=await f.call('gitPull',{mode:'ff'});
  assert.deepEqual([refused.ok,refused.reason],[false,'diverged']);
  assert.match(refused.message,/变基（rebase）或合并（merge）/);
  assert.equal(f.head(),mine);
  await assert.rejects(f.call('gitPull',{mode:'squash'}),/参数错误/);
  assert.equal((await f.call('gitPull',{mode:'rebase'})).ok,true);
  assert.equal(f.git('log','-1','--format=%s'),'本地提交');
  assert.equal(f.git('rev-list','--count','--merges','HEAD'),'0');
  assert.equal((await f.call('gitSummary')).behind,0);
  // Merge strategy.
  theirs('e.txt','e\n','远端第三个');f.commit('mine2.txt','m\n','本地第二个');
  assert.equal((await f.call('gitPull',{mode:'merge'})).ok,true);
  assert.equal(f.git('rev-list','--count','--merges','HEAD'),'1');
  // A conflicting merge stops in a named state that can be aborted.
  theirs('a.txt','theirs\n','远端改 a');
  const before=f.commit('a.txt','ours\n','本地改 a');
  const stuck=await f.call('gitPull',{mode:'merge'});
  assert.deepEqual([stuck.ok,stuck.reason,stuck.state.name],[false,'stopped','merge']);
  await f.call('gitAbort',{state:'merge'});
  assert.equal(f.head(),before);
  assert.equal(f.git('status','--porcelain'),'');
  const rebasing=await f.call('gitPull',{mode:'rebase'});
  assert.deepEqual([rebasing.ok,rebasing.state.name],[false,'rebase']);
  await f.call('gitAbort',{state:'rebase'});
  assert.equal(f.head(),before);
  // No upstream.
  f.git('switch','-qc','lonely');
  await assert.rejects(f.call('gitPull',{}),/没有上游分支/);
});

test('push: first push sets the upstream after confirmation, rejection is explained, force is leased and confirmed',async t=>{
  const f=fixture(t), {theirs,bare}=f.remote();
  f.git('switch','-qc','feature/推送');
  const tip=f.commit('f.txt','f\n','功能');
  const plan=await f.call('gitPreflight',{action:'push'});
  assert.deepEqual([plan.branch,plan.remote,plan.to,plan.setUpstream,plan.tracking,plan.protected],['feature/推送','origin','feature/推送',true,'',false]);
  await assert.rejects(f.call('gitPush',{}),/还没有对应的上游[\s\S]*确认远端与分支名/);
  assert.equal(sh(bare,'for-each-ref','refs/heads/feature'),'','nothing was pushed without confirmation');
  const pushed=await f.call('gitPush',{remote:'origin',setUpstream:true});
  assert.equal(pushed.ok,true);
  assert.equal(sh(bare,'rev-parse','refs/heads/feature/推送'),tip);
  assert.deepEqual([pushed.head.upstream,pushed.head.ahead],['origin/feature/推送',0]);
  f.commit('f.txt','f2\n','功能 2');
  assert.equal((await f.call('gitPreflight',{action:'push'})).setUpstream,false);
  assert.equal((await f.call('gitPush',{})).ok,true,'later pushes need no upstream confirmation');
  // Push under another name, and a branch that is not checked out.
  assert.equal((await f.call('gitPush',{branch:'main',remote:'origin',to:'backup/main',setUpstream:true})).ok,true);
  assert.equal(sh(bare,'rev-parse','refs/heads/backup/main'),f.base);

  // Rejected: the remote moved on.
  f.git('switch','-q','main');f.git('branch','-q','--set-upstream-to=origin/main');
  const remoteTip=theirs('r.txt','r\n','别人的提交');
  const mine=f.commit('m.txt','m\n','我的提交');
  const rejected=await f.call('gitPush',{});
  assert.deepEqual([rejected.ok,rejected.reason],[false,'rejected']);
  assert.match(rejected.message,/远端包含本地没有的提交/);
  assert.match(rejected.output,/rejected/);
  assert.equal(sh(bare,'rev-parse','refs/heads/main'),remoteTip);

  // Force: every confirmation is enforced here, not only in the dialog.
  const known=f.git('rev-parse','refs/remotes/origin/main');
  assert.equal(known,f.base,'this clone has not fetched the other commit');
  const force=await f.call('gitPreflight',{action:'push'});
  assert.deepEqual([force.protected,force.tracking],[true,known]);
  await assert.rejects(f.call('gitPush',{force:true}),/需要输入 origin\/main 确认/);
  await assert.rejects(f.call('gitPush',{force:true,confirm:'origin/main',expect:known}),/默认分支[\s\S]*再次确认/);
  await assert.rejects(f.call('gitPush',{force:true,confirm:'origin/main',confirmProtected:true,expect:mine}),/已变化/);
  // The lease is pinned to what this clone last saw, so the unseen commit is safe.
  const stale=await f.call('gitPush',{force:true,confirm:'origin/main',confirmProtected:true,expect:known});
  assert.deepEqual([stale.ok,stale.reason],[false,'stale']);
  assert.equal(sh(bare,'rev-parse','refs/heads/main'),remoteTip,'--force-with-lease kept the remote commit');
  // After fetching, the user has seen it and may overwrite it.
  await f.call('gitFetch',{});
  const seen=f.git('rev-parse','refs/remotes/origin/main');
  assert.equal(seen,remoteTip);
  await assert.rejects(f.call('gitPush',{force:true,confirm:'origin/main',confirmProtected:true,expect:known}),/已变化/);
  const forced=await f.call('gitPush',{force:true,confirm:'origin/main',confirmProtected:true,expect:seen});
  assert.equal(forced.ok,true);
  assert.equal(sh(bare,'rev-parse','refs/heads/main'),mine);
  // No remote at all.
  f.git('remote','remove','origin');
  await assert.rejects(f.call('gitPush',{}),/没有配置远端/);
  await assert.rejects(f.call('gitFetch',{}),/没有配置远端/);
});

test('a pre-push hook runs and its refusal is shown',{skip:!posix},async t=>{
  const f=fixture(t), {bare}=f.remote();
  fs.writeFileSync(path.join(f.root,'.git/hooks/pre-push'),'#!/bin/sh\necho "pre-push: 测试没过" >&2\nexit 1\n',{mode:0o755});
  f.commit('h.txt','h\n');
  const result=await f.call('gitPush',{});
  assert.equal(result.ok,false);
  assert.match(result.output,/pre-push: 测试没过/);
  assert.equal(sh(bare,'rev-parse','refs/heads/main'),f.base);
});

// A loopback server that either demands credentials or never answers.
async function server(t,handler) {
  const sockets=new Set();
  const app=http.createServer(handler);
  app.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>{for (const socket of sockets) socket.destroy();app.close();});
  return 'http://127.0.0.1:'+app.address().port;
}

test('authentication is never prompted for: the failure explains what to do, and no credential is sent',async t=>{
  const f=fixture(t), headers=[];
  const url=await server(t,(request,response)=>{
    headers.push(request.headers.authorization);
    response.writeHead(401,{'WWW-Authenticate':'Basic realm="test"'});response.end();
  });
  f.git('remote','add','origin',url.replace('://','://alice:s3cret@')+'/repo.git');
  f.git('remote','add','plain',url+'/plain.git');
  const result=await f.call('gitFetch',{remote:'plain'});
  assert.deepEqual([result.ok,result.reason],[false,'auth']);
  assert.match(result.message,/不保存也不传递任何凭证[\s\S]*在终端里/);
  assert.ok(headers.length&&headers.every(value=>value===undefined),'no credential was invented or sent');
  f.git('switch','-qc','x');
  const push=await f.call('gitPush',{remote:'plain',setUpstream:true});
  assert.deepEqual([push.ok,push.reason],[false,'auth']);
  // Credentials embedded in a URL belong to the user's configuration. Git may use
  // them, but they are masked wherever the app shows the address.
  const listed=(await f.call('gitBranches')).remotes.find(r=>r.name==='origin');
  assert.ok(listed.fetch.includes('alice:***@')&&!listed.fetch.includes('s3cret'));
  const withSecret=await f.call('gitFetch',{remote:'origin'});
  assert.equal(withSecret.ok,false);
  assert.ok(!JSON.stringify(withSecret).includes('s3cret'));
});

test('an unreachable remote is reported as such',async t=>{
  const f=fixture(t);
  f.git('remote','add','origin',path.join(f.home,'does-not-exist.git'));
  const result=await f.call('gitFetch',{});
  assert.deepEqual([result.ok,result.reason],[false,'remote']);
  assert.match(result.message,/无法连接远端/);
});

test('a network operation times out, can be cancelled, reports progress and keeps the disk queue free',{skip:!posix},async t=>{
  const f=fixture(t,{networkTimeout:1500});
  const url=await server(t,()=>{}); // accepts the request and never answers
  f.git('remote','add','slow',url+'/slow.git');
  const started=Date.now();
  const pending=f.call('gitFetch',{remote:'slow'});
  await delay(300);
  // Quick reads go through the queue while the fetch is still running.
  assert.equal((await f.call('gitSummary')).branch,'main');
  assert.equal((await f.call('gitLog',{})).commits.length,1);
  const running=await f.call('gitProgress');
  assert.deepEqual([running.op,running.label],['gitFetch','获取']);
  // Changes to the same repository are refused meanwhile, not queued behind it.
  await assert.rejects(f.call('gitBranchCreate',{name:'during'}),/正在获取，请等待完成或先取消/);
  await assert.rejects(f.call('gitFetch',{remote:'slow'}),/正在获取/);
  await assert.rejects(f.enqueue(()=>f.service.guard(f.root,'stage')),/正在获取/);
  await f.enqueue(()=>f.service.guard(f.root,'status'));
  const result=await pending;
  assert.deepEqual([result.ok,result.reason],[false,'timeout']);
  assert.match(result.message,/获取超时（2 秒），已终止/);
  assert.ok(Date.now()-started<8000);
  assert.equal(await f.call('gitProgress'),null);
  assert.equal(await f.call('gitCancel'),false,'nothing left to cancel');
  assert.equal((await f.call('gitBranchCreate',{name:'after'})).name,'after','the lock is released');

  // Cancel a push that is stuck in a hook; the hook's process goes away too.
  const g=fixture(t);g.remote();
  const pidFile=path.join(g.home,'hook.pid');
  fs.writeFileSync(path.join(g.root,'.git/hooks/pre-push'),'#!/bin/sh\necho $$ > "'+pidFile+'"\nexec sleep 60\n',{mode:0o755});
  g.commit('x.txt','x\n');
  const push=g.call('gitPush',{});
  for (let i=0;i<100&&!fs.existsSync(pidFile);i++) await delay(50);
  await delay(50);
  const pid=Number(fs.readFileSync(pidFile,'utf8'));
  assert.equal(await g.call('gitCancel'),true);
  const cancelled=await push;
  assert.deepEqual([cancelled.ok,cancelled.reason],[false,'cancelled']);
  let alive=true;
  for (let i=0;i<60&&alive;i++) { try { process.kill(pid,0); await delay(50); } catch { alive=false; } }
  assert.equal(alive,false,'the hook process was stopped with its group');
  assert.equal(sh(path.join(g.home,'origin.git'),'rev-parse','refs/heads/main'),g.base);
});

test('worktrees share one repository lock; operations work inside a worktree directory',{skip:!posix},async t=>{
  const f=fixture(t,{networkTimeout:4000});f.remote();
  const tree=path.join(f.home,'tree');
  f.git('worktree','add','-q','-b','in-tree',tree);
  await assert.rejects(f.call('gitSummary',{},tree),/重新选择并信任/,'an unauthorised directory is refused');
  f.allowed.add(tree);
  const call=(op,args)=>f.call(op,args,tree);
  assert.equal((await call('gitSummary')).branch,'in-tree');
  const o=await call('gitBranches');
  assert.equal(o.local.find(b=>b.name==='in-tree').current,true);
  assert.equal(o.local.find(b=>b.name==='main').elsewhere,true,'main is checked out in the main worktree');
  assert.equal((await f.call('gitBranches')).local.find(b=>b.name==='in-tree').elsewhere,true);
  // Git refuses to check out or delete a branch another worktree uses.
  await assert.rejects(call('gitCheckout',{target:{kind:'branch',name:'main'}}),/already (checked out|used by worktree)/);
  const refused=await f.call('gitBranchDelete',{name:'in-tree'});
  assert.equal(refused.ok,false);
  assert.match(refused.message,/拒绝删除/);
  fs.writeFileSync(path.join(tree,'t.txt'),'t\n');sh(tree,'add','t.txt');
  const state=await call('gitPreflight',{action:'commit'});
  const made=await call('gitCommit',{message:'工作树里的提交',stagedVersion:state.stagedVersion});
  assert.equal(sh(tree,'rev-parse','HEAD'),made.oid);
  assert.equal(f.head(),f.base,'the main worktree did not move');
  assert.equal((await call('gitLog',{})).commits[0].subject,'工作树里的提交');
  assert.equal((await call('gitPush',{remote:'origin',setUpstream:true})).ok,true);
  assert.equal(sh(path.join(f.home,'origin.git'),'rev-parse','refs/heads/in-tree'),made.oid);
  // A sync started from the worktree locks the main checkout as well.
  const url=await server(t,()=>{});
  f.git('remote','add','slow',url+'/slow.git');
  const pending=call('gitFetch',{remote:'slow'});
  await delay(200);
  await assert.rejects(f.call('gitBranchCreate',{name:'x'}),/正在获取/);
  assert.equal((await f.call('gitProgress')).op,'gitFetch');
  assert.equal(await f.call('gitCancel'),true);
  assert.equal((await pending).reason,'cancelled');
});

test('hostile names never become options, revisions or other refs',async t=>{
  const f=fixture(t);f.remote();
  f.commit('b.txt','b\n');
  const marker=path.join(f.home,'pwned');
  const evil=['-x','--upload-pack=touch '+marker,'--output='+marker,'a..b','a\nb','@{-1}','@','HEAD','a b','a~1','a^','a:b','x.lock','.hidden',
    'a//b','/a','a/','a\\b','refs/heads/main\0','',' ','a'.repeat(201),'main@{upstream}','-'];
  const before=f.git('for-each-ref')+f.git('status','--porcelain')+f.head();
  for (const name of evil) {
    const reject=(op,args)=>assert.rejects(f.call(op,args),/无效|不存在|参数错误|已存在/,op+' accepted '+JSON.stringify(name));
    await reject('gitBranchCreate',{name});
    await reject('gitBranchCreate',{name:'ok-branch',from:{kind:'branch',name}});
    await reject('gitBranchCreate',{name:'ok-branch',from:{kind:'remote',name}});
    await reject('gitBranchCreate',{name:'ok-branch',from:{kind:'tag',name}});
    await reject('gitBranchCreate',{name:'ok-branch',from:{kind:'oid',name}});
    if (name) await reject('gitBranchCreate',{name:'ok-branch',from:name}); // an empty start point means HEAD
    await reject('gitCheckout',{target:{kind:'branch',name}});
    await reject('gitCheckout',{target:{kind:'remote',name}});
    await reject('gitCheckout',{target:{kind:'oid',name},detach:true});
    await reject('gitBranchRename',{name,to:'renamed'});
    await reject('gitBranchRename',{name:'main',to:name});
    await reject('gitBranchDelete',{name,force:true,expect:f.base});
    await reject('gitUpstream',{branch:name,upstream:'origin/main'});
    await reject('gitUpstream',{branch:'main',upstream:name||'-'});
    await reject('gitPreflight',{action:'deleteBranch',name});
    await reject('gitLog',{from:{kind:'branch',name}});
    await reject('gitShow',{oid:name});
    await reject('gitShowDiff',{oid:name,path:'a.txt'});
    await reject('gitRevert',{oid:name,expectHead:f.head()});
    await reject('gitCherryPick',{oid:name,expectHead:f.head()});
    await reject('gitReset',{oid:name,mode:'hard',expectHead:f.head(),confirm:'hard:'+name});
    if (name) {
      await reject('gitFetch',{remote:name});
      await reject('gitPush',{remote:name,setUpstream:true});
      await reject('gitPush',{branch:name});
      await reject('gitPush',{to:name,setUpstream:true});
    }
  }
  // Paths and filters: literal, relative and inside the repository.
  for (const bad of ['../x','/etc/passwd','a/../b','a\0b','']) await assert.rejects(f.call('gitShowDiff',{oid:f.base,path:bad}),/无效的相对路径/);
  await assert.rejects(f.call('gitLog',{query:'../outside',by:'path'}),/无效的相对路径/);
  await assert.rejects(f.call('gitLog',{query:'a\nb'}),/筛选条件无效/);
  assert.equal((await f.call('gitLog',{query:'--all',by:'message'})).commits.length,0);
  assert.equal((await f.call('gitLog',{query:'--output='+marker,by:'author'})).commits.length,0);
  assert.equal((await f.call('gitLog',{query:'--output='+marker,by:'path'})).commits.length,0);
  assert.equal((await f.call('gitLog',{query:':(top)a.txt',by:'path'})).commits.length,0,'pathspec magic is off');
  for (const bad of [{skip:-1},{skip:1.5},{limit:0},{limit:501},{skip:'1'}]) await assert.rejects(f.call('gitLog',bad),/参数错误/);
  // A short or abbreviated hash, and a hash that is not a commit, are refused.
  await assert.rejects(f.call('gitShow',{oid:f.base.slice(0,12)}),/无效的提交哈希/);
  const blob=f.git('rev-parse','HEAD:a.txt');
  await assert.rejects(f.call('gitShow',{oid:blob}),/找不到提交/);
  await assert.rejects(f.call('gitReset',{oid:blob,mode:'soft',expectHead:f.head()}),/找不到提交/);
  // A branch that really is called "-x" cannot be created by Git either, but a
  // legal odd name works end to end.
  await f.call('gitBranchCreate',{name:'odd/--name=1',checkout:true});
  assert.equal((await f.call('gitSummary')).branch,'odd/--name=1');
  await f.call('gitCheckout',{target:{kind:'branch',name:'main'}});
  assert.equal((await f.call('gitBranchDelete',{name:'odd/--name=1'})).ok,true);
  assert.equal(f.git('for-each-ref')+f.git('status','--porcelain')+f.head(),before,'nothing else changed');
  assert.equal(fs.existsSync(marker),false);
  // Unknown operations, missing arguments and unauthorised directories.
  await assert.rejects(f.service.call('gitNope',{project:f.root}),/不支持的操作/);
  await assert.rejects(f.service.call('gitLog',null),/不支持的操作/);
  await assert.rejects(f.call('gitLog',{},f.home),/重新选择并信任/);
  await assert.rejects(f.call('gitCancel',{},f.home),/重新选择并信任/);
  await assert.rejects(f.call('gitPreflight',{action:'nope'}),/参数错误/);
  fs.mkdirSync(path.join(f.root,'sub'));f.allowed.add(path.join(f.root,'sub'));
  await assert.rejects(f.call('gitBranches',{},path.join(f.root,'sub')),/请打开 Git 仓库根目录/);
  assert.equal(new Set(OPS).size,OPS.length);
});

test('credentials in URLs and messages are masked',()=>{
  assert.equal(mask('https://alice:hunter2@example.com/a/b.git'),'https://alice:***@example.com/a/b.git');
  assert.equal(mask('https://ghp_abcdef0123456789@github.com/o/r.git'),'https://***@github.com/o/r.git');
  assert.equal(mask('http://x-access-token:tok@host:8080/r'),'http://x-access-token:***@host:8080/r');
  assert.equal(mask('ssh://git:pw@host/r.git'),'ssh://git:***@host/r.git');
  assert.equal(mask('ssh://git@host/r.git'),'ssh://git@host/r.git','an SSH user name is not a secret');
  assert.equal(mask('git@github.com:o/r.git'),'git@github.com:o/r.git');
  assert.equal(mask('https://example.com/r.git?private_token=abc&x=1'),'https://example.com/r.git?private_token=***&x=1');
  assert.equal(mask('/local/path/with@sign'),'/local/path/with@sign');
  assert.equal(mask(null),'');
  const noisy=scrub("fatal: unable to access 'https://bob:p%40ss@example.com/r.git/': denied\r\nremote: https://tok@example.com");
  assert.ok(!noisy.includes('p%40ss')&&!noisy.includes('tok@')&&noisy.includes('bob:***@'));
});

test('existing workspace operations still work and are unchanged by the new exports',async t=>{
  const f=fixture(t);
  f.write('a.txt','two\n');
  const trees=path.join(f.home,'trees');
  assert.equal((await workspace(f.root,trees,'status',{})).branch,'main');
  await workspace(f.root,trees,'stage',{path:'a.txt'});
  const state=await workspace(f.root,trees,'status',{});
  assert.equal(await workspace(f.root,trees,'commit',{message:'via workspace',stagedVersion:state.stagedVersion}),true);
  assert.equal((await f.call('gitLog',{})).commits[0].subject,'via workspace');
});
