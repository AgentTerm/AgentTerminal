// Git operations through the real preload allowlist and IPC dispatch. Runs inside
// "npm run test:electron" (isolated profile). The remote is a local bare
// repository under the temporary profile: nothing reaches the network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

async function run(win,store) {
  const web=win.webContents, home=path.join(store.home,'git-smoke'), repo=path.join(home,'repo'), bare=path.join(home,'origin.git');
  fs.mkdirSync(repo,{recursive:true});
  const env={...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'};
  const git=(...args)=>execFileSync('git',args,{cwd:repo,env,stdio:['ignore','pipe','pipe']}).toString().trim();
  git('init','-q','-b','main');git('config','user.name','Smoke');git('config','user.email','smoke@example.invalid');
  fs.writeFileSync(path.join(repo,'a.txt'),'one\n');git('add','a.txt');git('commit','-qm','初始提交');
  execFileSync('git',['init','-q','--bare','-b','main',bare],{env});
  git('remote','add','origin',bare);
  const project=store.authorize(repo), base=git('rev-parse','HEAD');
  const invoke=(op,args={},dir=project)=>web.executeJavaScript('window.desktop.invoke('+JSON.stringify(op)+','+JSON.stringify({project:dir,...args})+')');

  const overview=await invoke('gitBranches');
  assert.deepEqual([overview.head.branch,overview.head.oid,overview.local.length,overview.remotes[0].name],['main',base,1,'origin']);
  assert.equal((await invoke('gitLog',{limit:10})).commits[0].subject,'初始提交');
  assert.equal((await invoke('gitShow',{oid:base})).files[0].path,'a.txt');
  assert.match((await invoke('gitShowDiff',{oid:base,path:'a.txt'})).text,/\+one/);
  // Hostile names, unknown operations and unauthorised directories are refused.
  await assert.rejects(invoke('gitBranchCreate',{name:'--upload-pack=x'}),/分支名无效/);
  await assert.rejects(invoke('gitCheckout',{target:{kind:'branch',name:'-x'}}),/分支名无效/);
  await assert.rejects(invoke('gitFetch',{remote:'--upload-pack=x'}),/远端不存在/);
  await assert.rejects(invoke('gitExec',{}));
  // An operation that is not on the allowlist fails inside the renderer with this text;
  // the optional checkpoint call before a hard reset relies on it.
  assert.match(await web.executeJavaScript("window.api('gitExec',{}).then(()=>'',error=>error.message)"),/不支持的操作/);
  await assert.rejects(invoke('gitBranches',{},home),/重新选择并信任|有效的项目目录/);
  // Branch, commit with the staged-version check, first push with a confirmed upstream.
  assert.equal((await invoke('gitBranchCreate',{name:'smoke/分支',checkout:true})).name,'smoke/分支');
  fs.writeFileSync(path.join(repo,'a.txt'),'two\n');
  await invoke('stage',{path:'a.txt'});
  const pre=await invoke('gitPreflight',{action:'commit'});
  await assert.rejects(invoke('gitCommit',{message:'x',stagedVersion:'stale'}),/已变化/);
  const made=await invoke('gitCommit',{message:'第二个提交\n\n正文',stagedVersion:pre.stagedVersion});
  assert.equal(git('rev-parse','HEAD'),made.oid);
  await assert.rejects(invoke('gitPush',{}),/确认远端与分支名/);
  const pushed=await invoke('gitPush',{remote:'origin',setUpstream:true});
  assert.equal(pushed.ok,true);
  assert.equal(execFileSync('git',['rev-parse','refs/heads/smoke/分支'],{cwd:bare,env}).toString().trim(),made.oid);
  assert.equal((await invoke('gitFetch',{prune:true})).ok,true);
  assert.equal(await invoke('gitProgress'),null);
  assert.equal(await invoke('gitCancel'),false);
  // History-changing operations check HEAD and the hard-reset confirmation.
  await assert.rejects(invoke('gitReset',{oid:base,mode:'hard',expectHead:made.oid}),/需要单独确认/);
  assert.equal((await invoke('gitReset',{oid:base,mode:'soft',expectHead:made.oid})).previous,made.oid);
  assert.equal(git('rev-parse','HEAD'),base);
  // The same operations work in a worktree the app created.
  const tree=await invoke('worktree',{});
  assert.equal((await invoke('gitSummary',{},tree)).detached,true);
  assert.equal((await invoke('gitBranchCreate',{name:'smoke/tree',checkout:true},tree)).name,'smoke/tree');
  assert.equal((await invoke('gitBranches')).local.find(b=>b.name==='smoke/tree').elsewhere,true);
  console.log('PASS Git branches, history, commit, push, fetch and guarded reset over IPC');
}
module.exports={run};
