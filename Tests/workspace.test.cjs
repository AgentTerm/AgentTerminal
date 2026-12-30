const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { Store } = require('../electron/store.cjs');
const { workspace } = require('../electron/workspace.cjs');

function fixture(t) {
  const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-work-')));
  const root=path.join(home,'project');
  fs.mkdirSync(root);
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'});
  const call=(op,args={})=>workspace(root,path.join(home,'trees'),op,args);
  const write=(file,text)=>fs.writeFileSync(path.join(root,file),text);
  return {home,root,git,call,write};
}
process.env.GIT_CONFIG_NOSYSTEM='1';
process.env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';

test('SQLite persists just launch descriptors and detects a replaced project', t=>{
  const {home,root}=fixture(t);
  const store=new Store(home);
  const secret=store.secret;
  const id=randomUUID();
  assert.throws(()=>store.directory(root));
  assert.equal(store.authorize(root),root);
  const state={projects:[root],sessions:[{id,base:root,project:root,title:'测试',agent:'shell',history:'not stored'}],
    layout:{left:240,sidebar:true},folded:[]};
  store.store(state);
  assert.throws(()=>store.store({...state,sessions:state.sessions.concat(state.sessions)}));
  store.close();
  const next=new Store(home);
  assert.equal(next.secret,secret);
  assert.equal(next.directory(root),root);
  const restored=next.load();
  assert.equal(restored.sessions.length,1);
  assert.equal(restored.sessions[0].title,'测试');
  assert.ok(!JSON.stringify(restored).includes('not stored'));
  fs.renameSync(root,root+'-old');
  fs.mkdirSync(root);
  assert.throws(()=>next.directory(root));
  next.close();
});

test('UTF-8, atomic saves, conflicts, directory and symlink boundaries',async t=>{
  const {call,home,root,write}=fixture(t);
  const file={path:'测试.txt'};
  write(file.path,'first');
  const {version}=await call('read',file);
  await call('save',{...file,version,text:'中文\r\n'});
  assert.equal((await call('read',file)).text,'中文\r\n');
  await assert.rejects(call('save',{...file,version,text:'stale'}),/外部/);
  write('bin','\0'); write('huge',Buffer.alloc(2097153,65));
  fs.symlinkSync(home,path.join(root,'outside'),'junction');
  for (const name of ['bin','huge','.git/config','../x','outside/project/测试.txt','/tmp','a/../b']) {
    await assert.rejects(call('read',{path:name}));
  }
  assert.equal((await call('list',{path:''})).length,3);
});

test('literal Git paths, staging tokens, worktrees, missing parents and file/dir replacement',async t=>{
  const {root,git,call,write}=fixture(t);
  git('init','-q','-b','main');
  git('config','user.name','Tests');git('config','user.email','tests@example.invalid');
  const file={path:'-literal[1].txt'}, other={path:'another.txt'};
  write(file.path,'first');write(other.path,'other');
  const status=()=>call('status');
  assert.equal((await status()).branch,'main');
  assert.match(await call('diff',file),/\+first/);
  await call('stage',file);await call('unstage',file);await call('stage',file);
  const token=(await status()).stagedVersion;
  await call('stage',other);
  const commit=stagedVersion=>call('commit',{message:'test',stagedVersion});
  await assert.rejects(commit(token),/HEAD/);
  await call('unstage',other);
  await commit(token);
  assert.equal((await status()).files.length,1);
  const wt=await call('worktree');
  assert.equal(fs.readFileSync(path.join(wt,file.path),'utf8'),'first');
  assert.equal(fs.existsSync(path.join(wt,other.path)),false);
  const nested={path:'nested/  name with spaces'};
  fs.mkdirSync(path.join(root,'nested'));
  write(nested.path,'one');
  await call('stage',nested);
  const before=(await status()).stagedVersion;
  write(nested.path,'two');await call('stage',nested);
  await assert.rejects(commit(before),/HEAD/);
  const staged=(await status()).stagedVersion;
  git('switch','-q','-c','different');
  await assert.rejects(commit(staged),/HEAD/);
  const current=(await status()).stagedVersion;
  fs.rmSync(path.join(root,'nested'),{recursive:true});
  await commit(current);
  assert.match(await call('diff',nested),/-two/);
  await call('stage',nested);
  assert.match(await call('diff',{...nested,staged:true}),/-two/);
  await call('unstage',nested);
  write('nested','replacement');
  await assert.rejects(call('stage',{path:'nested'}));
  fs.unlinkSync(path.join(root,file.path));
  fs.mkdirSync(path.join(root,file.path));
  write(file.path+'/sensitive.txt','never stage recursively');
  await assert.rejects(call('stage',file));
  assert.equal(git('diff','--cached','--name-only'),'');
});
