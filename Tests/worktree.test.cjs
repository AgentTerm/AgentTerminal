// Real Git in throwaway repositories. Every `git worktree` call below targets a
// repository created under the OS temp directory, never this project.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { Store } = require('../electron/store.cjs');
const { workspace } = require('../electron/workspace.cjs');

process.env.GIT_CONFIG_NOSYSTEM='1';
process.env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';
const who=['-c','user.name=Tests','-c','user.email=tests@example.invalid'];

function fixture(t) {
  const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-tree-')));
  const root=path.join(home,'project'), trees=path.join(home,'Worktrees');
  fs.mkdirSync(root);
  const store=new Store(home);
  t.after(()=>{store.close();fs.rmSync(home,{recursive:true,force:true});});
  const git=(cwd,...args)=>execFileSync('git',[...who,...args],{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']});
  git(root,'init','-q','-b','main');
  fs.writeFileSync(path.join(root,'a.txt'),'one\n');
  fs.writeFileSync(path.join(root,'.gitignore'),'*.log\n');
  git(root,'add','.');git(root,'commit','-qm','base');
  store.authorize(root);
  // Mirrors main.cjs: authorise the project, run the operation, authorise a new worktree.
  const call=async(op,args={},project=root)=>{
    const result=await workspace(store.directory(project),trees,op,args,store);
    return op==='worktree'?store.authorize(result):result;
  };
  const commit=(dir,name,text='x\n')=>{
    fs.writeFileSync(path.join(dir,name),text);git(dir,'add','--',name);git(dir,'commit','-qm','add '+name);
  };
  const listed=()=>git(root,'worktree','list','--porcelain');
  return {home,root,trees,store,git,call,commit,listed};
}

test('status reports dirty files, detached commits, creation base and sessions',async t=>{
  const {root,store,git,call,commit}=fixture(t);
  const tree=await call('worktree');
  assert.equal(store.tree(tree).base,git(root,'rev-parse','HEAD').trim());
  assert.equal(store.tree(tree).origin,root);
  let state=await call('treeStatus',{tree});
  assert.deepEqual({...state,head:''},{path:tree,head:'',branch:'',detached:true,dirty:0,ignored:0,ahead:0,
    unreferenced:0,sessions:0,locked:false,removable:true});
  fs.writeFileSync(path.join(tree,'a.txt'),'changed\n');
  fs.writeFileSync(path.join(tree,'未跟踪 文件.txt'),'new');
  fs.writeFileSync(path.join(tree,'debug.log'),'ignored');
  state=await call('treeStatus',{tree});
  assert.equal(state.dirty,2);
  assert.equal(state.ignored,1);
  assert.equal(state.removable,false);
  git(tree,'checkout','-q','--','a.txt');fs.rmSync(path.join(tree,'未跟踪 文件.txt'));
  commit(tree,'b.txt');commit(tree,'c.txt');
  state=await call('treeStatus',{tree});
  assert.deepEqual([state.dirty,state.ahead,state.unreferenced,state.removable],[0,2,2,false]);
  // A tag (or branch) on the tip makes every new commit reachable again.
  git(tree,'tag','keep');
  state=await call('treeStatus',{tree});
  assert.deepEqual([state.ahead,state.unreferenced],[2,0]);
  git(tree,'tag','-d','keep');
  // Only part of the new history is covered by a branch.
  git(tree,'branch','partial','HEAD~1');
  assert.equal((await call('treeStatus',{tree})).unreferenced,1);
  // A session recorded for this directory blocks removal.
  const id=randomUUID();
  store.store({projects:[root],folded:[],layout:{},sessions:[{id,base:root,project:tree,agent:'shell',title:'t'}]});
  state=await call('treeStatus',{tree});
  assert.equal(state.sessions,1);
});

test('a worktree created with a branch is attached and its commits stay referenced',async t=>{
  const {root,git,call,commit}=fixture(t);
  for (const branch of ['-x','a b','x..y','HEAD','@{-1}','refs/heads/','x.lock','a\nb',7,'main'])
    await assert.rejects(call('worktree',{branch}),/分支/);
  const tree=await call('worktree',{branch:'feature/试验'});
  assert.equal(git(tree,'symbolic-ref','--short','HEAD').trim(),'feature/试验');
  commit(tree,'b.txt');
  const state=await call('treeStatus',{tree});
  assert.deepEqual([state.branch,state.detached,state.ahead,state.unreferenced,state.removable],
    ['feature/试验',false,1,0,true]);
  await assert.rejects(call('worktree',{branch:'feature/试验'}),/已存在/);
  await assert.rejects(call('worktree',{branch:'feature'}),/已存在或与现有分支冲突/);
  assert.equal(await call('treeRemove',{tree}),true);
  assert.equal(fs.existsSync(tree),false);
  assert.match(git(root,'log','--oneline','feature/试验'),/add b\.txt/);
});

test('removal refuses dirty trees, unreferenced commits and trees in use; never forces',async t=>{
  const {root,store,git,call,commit,listed}=fixture(t);
  const tree=await call('worktree');
  // 1. untracked file
  fs.writeFileSync(path.join(tree,'draft.txt'),'only copy');
  await assert.rejects(call('treeRemove',{tree}),/未提交/);
  assert.equal(fs.readFileSync(path.join(tree,'draft.txt'),'utf8'),'only copy');
  fs.rmSync(path.join(tree,'draft.txt'));
  // 2. modified tracked file, then a staged-only change
  fs.writeFileSync(path.join(tree,'a.txt'),'edited\n');
  await assert.rejects(call('treeRemove',{tree}),/未提交/);
  git(tree,'add','a.txt');
  await assert.rejects(call('treeRemove',{tree}),/未提交/);
  git(tree,'reset','-q','--hard');
  // 3. commits that exist only on the detached HEAD
  commit(tree,'b.txt');
  const tip=git(tree,'rev-parse','HEAD').trim();
  await assert.rejects(call('treeRemove',{tree}),/不属于任何分支或标签/);
  assert.ok(listed().includes(tree));
  // 4. branch names are validated and must not collide
  for (const name of ['', '-f', 'a b', 'x~1', 'HEAD', 'main', '@{-1}', null])
    await assert.rejects(call('treeBranch',{tree,name}),/分支/);
  const after=await call('treeBranch',{tree,name:'rescued'});
  assert.deepEqual([after.unreferenced,after.detached,after.removable],[0,true,true]);
  assert.equal(git(root,'rev-parse','rescued').trim(),tip);
  await assert.rejects(call('treeBranch',{tree,name:'rescued'}),/已存在/);
  // 5. another session still uses the directory
  const session={id:randomUUID(),base:root,project:tree,agent:'shell',title:'t'};
  store.store({projects:[root],folded:[],layout:{},sessions:[session]});
  await assert.rejects(call('treeRemove',{tree}),/会话/);
  store.store({projects:[root],folded:[],layout:{},sessions:[]});
  // 6. ignored files do not block; the tree goes away and the branch keeps the work
  fs.writeFileSync(path.join(tree,'build.log'),'ignored');
  assert.equal((await call('treeStatus',{tree})).ignored,1);
  assert.equal(await call('treeRemove',{tree}),true);
  assert.equal(fs.existsSync(tree),false);
  assert.ok(!listed().includes(tree));
  assert.equal(git(root,'rev-parse','rescued').trim(),tip);
  assert.equal(store.tree(tree),undefined);
  assert.throws(()=>store.directory(tree));
  await assert.rejects(call('treeStatus',{tree}),/不是 AgentTerm 创建的工作树/);
});

test('Git itself refuses and its message is surfaced (locked worktree)',async t=>{
  const {git,call,root}=fixture(t);
  const tree=await call('worktree');
  git(root,'worktree','lock',tree);
  assert.equal((await call('treeStatus',{tree})).locked,true);
  await assert.rejects(call('treeRemove',{tree}),/lock/i);
  assert.ok(fs.existsSync(tree));
});

test('path boundaries: only registered, authorised children of Worktrees/',async t=>{
  const {home,root,trees,store,git,call}=fixture(t);
  const tree=await call('worktree');
  const outside=path.join(home,'outside');
  git(root,'worktree','add','-q','--detach',outside,'HEAD');     // registered, but not ours
  const stray=path.join(trees,'stray');fs.mkdirSync(stray);       // ours, but not registered
  const nested=path.join(tree,'sub');fs.mkdirSync(nested);
  const link=path.join(trees,'link');fs.symlinkSync(outside,link); // symlink out of the directory
  const other=path.join(home,'other');fs.mkdirSync(other);
  git(other,'init','-q','-b','main');git(other,'commit','-q','--allow-empty','-m','x');
  store.authorize(other);
  const bad=[outside,stray,nested,link,root,home,trees,'/',trees+'/../outside',
    tree+'/',tree+'/.',trees+'/../Worktrees/'+path.basename(tree),path.basename(tree),'',null,
    {toString:()=>tree},tree+'\0'];
  for (const op of ['treeStatus','treeRemove','treeBranch']) for (const target of bad)
    await assert.rejects(call(op,{tree:target,name:'x'+randomUUID()}),/拒绝|分支/,op+' '+String(target));
  // Registered in project A must not be reachable through project B.
  await assert.rejects(call('treeRemove',{tree},other),/未登记/);
  // The worktree cannot name itself as the owning project.
  await assert.rejects(call('treeRemove',{tree},tree),/拒绝/);
  // A replaced directory fails the identity check even with the same path and a valid checkout.
  const moved=tree+'-moved';
  fs.renameSync(tree,moved);
  fs.cpSync(moved,tree,{recursive:true});
  await assert.rejects(call('treeStatus',{tree}),/已被替换/);
  await assert.rejects(call('treeRemove',{tree}),/已被替换/);
  fs.rmSync(tree,{recursive:true});fs.renameSync(moved,tree);
  // Unauthorised worktree (never recorded by the app).
  store.forget(tree);
  await assert.rejects(call('treeRemove',{tree}),/未经授权/);
  for (const dir of [outside,stray,tree,other]) assert.ok(fs.existsSync(dir),dir);
  assert.equal(fs.readdirSync(outside).includes('a.txt'),true);
});

test('listing shows orphaned worktrees per project and unclaimed directories',async t=>{
  const {home,root,trees,store,git,call,commit}=fixture(t);
  assert.deepEqual(await call('trees'),{trees:[],others:[]});
  const clean=await call('worktree'), dirty=await call('worktree'), ahead=await call('worktree');
  fs.writeFileSync(path.join(dirty,'x'),'1');
  commit(ahead,'b.txt');
  git(root,'worktree','add','-q','--detach',path.join(home,'manual'),'HEAD');
  const other=path.join(home,'other');fs.mkdirSync(other);
  git(other,'init','-q','-b','main');git(other,'commit','-q','--allow-empty','-m','x');
  store.authorize(other);
  const foreign=await call('worktree',{},other);
  fs.mkdirSync(path.join(trees,'leftover'));
  const result=await call('trees');
  const by=Object.fromEntries(result.trees.map(item=>[item.path,item]));
  assert.deepEqual(Object.keys(by).sort(),[clean,dirty,ahead].sort());
  assert.equal(by[clean].removable,true);
  assert.deepEqual([by[dirty].dirty,by[dirty].removable],[1,false]);
  assert.deepEqual([by[ahead].unreferenced,by[ahead].removable],[1,false]);
  assert.deepEqual(result.others.sort(),[foreign,path.join(trees,'leftover')].sort());
  assert.deepEqual((await call('trees',{},other)).trees.map(item=>item.path),[foreign]);
  // A swapped directory is reported, not acted upon.
  fs.renameSync(clean,clean+'-x');fs.cpSync(clean+'-x',clean,{recursive:true});
  const swapped=(await call('trees')).trees.find(item=>item.path===clean);
  assert.match(swapped.error,/已被替换/);
  // The listing can be asked from inside a worktree and still excludes that worktree itself.
  assert.ok(!(await call('trees',{},dirty)).trees.some(item=>item.path===dirty));
});

test('worktrees without a recorded base fall back to all unreferenced history',async t=>{
  const {root,store,git,call,commit}=fixture(t);
  const tree=await call('worktree');
  commit(tree,'b.txt');
  store.db.prepare('DELETE FROM worktrees').run();
  let state=await call('treeStatus',{tree});
  assert.deepEqual([state.ahead,state.unreferenced],[null,1]);
  // Base project itself detached with private commits: only commits added after creation count.
  git(root,'checkout','-q','--detach');commit(root,'private.txt');
  const second=await call('worktree');
  state=await call('treeStatus',{tree:second});
  assert.deepEqual([state.ahead,state.unreferenced,state.removable],[0,0,true]);
});

test('a database from before the worktrees table still opens; store() rolls back',t=>{
  const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-olddb-')));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const root=path.join(home,'p');fs.mkdirSync(root);
  const old=new DatabaseSync(path.join(home,'workspace.sqlite'));
  old.exec(`CREATE TABLE projects (path TEXT PRIMARY KEY, identity TEXT NOT NULL);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE sessions (id TEXT PRIMARY KEY, base TEXT NOT NULL, project TEXT NOT NULL,
      agent TEXT NOT NULL, title TEXT NOT NULL, position INTEGER NOT NULL);
    INSERT INTO settings VALUES ('secret','abc');`);
  const stat=fs.lstatSync(root,{bigint:true});
  old.prepare('INSERT INTO projects VALUES (?,?)').run(root,stat.dev+'/'+stat.ino);
  old.prepare('INSERT INTO sessions VALUES (?,?,?,?,?,0)').run('11111111-1111-4111-8111-111111111111',root,root,'shell','旧会话');
  old.prepare("INSERT INTO settings VALUES ('layout',?)").run(JSON.stringify({projects:[root],folded:[],layout:{}}));
  old.close();
  const store=new Store(home);
  assert.equal(store.secret,'abc');
  assert.equal(store.directory(root),root);
  assert.equal(store.load().sessions[0].title,'旧会话');
  assert.equal(store.tree(root),undefined);
  assert.equal(store.users(root),1);
  store.track(root+'/wt','a'.repeat(40),root);
  // A rejected layout rolls back and leaves sessions and worktree records untouched.
  assert.throws(()=>store.store({projects:[root],folded:[],layout:{},
    sessions:[{id:'x',base:'/elsewhere',project:root,agent:'shell',title:'t'}]}),/无效的会话/);
  assert.equal(store.load().sessions.length,1);
  assert.equal(store.tree(root+'/wt').origin,root);
  store.forget(root+'/wt');
  assert.equal(store.tree(root+'/wt'),undefined);
  store.close();
  const again=new Store(home);
  assert.equal(again.load().sessions.length,1);
  again.close();
});
