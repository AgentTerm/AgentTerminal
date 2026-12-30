'use strict';
// Renderer state for worktree removal, worktree management and hunk staging.
// DOM and IPC are doubles: no Git, no PTY and no real project is touched.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname,'../Web/app.js'),'utf8');
const settle = async () => { for (let i=0;i<5;i++) await new Promise(resolve=>setImmediate(resolve)); };

const base='/tmp/project', tree='/data/Worktrees/11111111-1111-4111-8111-111111111111';
const ids=['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','cccccccc-cccc-4ccc-8ccc-cccccccccccc'];
const wt=(id=ids[0],title='树会话')=>({id,base,project:tree,agent:'shell',title});
const plain=(id=ids[2])=>({id,base,project:base,agent:'shell',title:'普通'});
const clean={path:tree,head:'abcdef0123456789abcdef0123456789abcdef01',branch:'',detached:true,dirty:0,ignored:0,
  ahead:0,unreferenced:0,sessions:1,locked:false,removable:false};

async function launch(sessions,handlers={}) {
  const calls=[], elements=new Map();
  const node=id=>{
    if(elements.has(id))return elements.get(id);
    const el={id,hidden:false,innerHTML:'',dataset:{},textContent:'',value:'',classList:{toggle(){}},
      style:{setProperty(){}},disabled:false,clientWidth:1100,scrollTop:0,isConnected:true,
      append(){},remove(){},addEventListener(){},querySelector:s=>node('selector:'+s),querySelectorAll(){return []},
      focus(){},showModal(){this.open=true},close(){this.open=false}};
    elements.set(id,el);
    return el;
  };
  const document=Object.assign(node('document'),{getElementById:node,documentElement:node('html'),
    createElement(){const item=node(Symbol());item.firstElementChild=node(Symbol());item.lastElementChild=node(Symbol());return item;}});
  const defaults={
    load:()=>({projects:[base],sessions,folded:[],layout:{}}),
    store:()=>true, terminate:()=>true, list:()=>[],
    status:()=>({branch:'main',stagedVersion:'s1',files:[{path:'a b.txt',staged:true,unstaged:true,kind:'M'}]}),
    diff:()=>'@@ -1 +1 @@\n-a\n+b'
  };
  const window=Object.assign(node('window'),{
    async api(op,args={}){
      calls.push([op,structuredClone(args)]);
      const handler=handlers[op]||defaults[op];
      if(!handler)throw new Error('unexpected operation '+op);
      return handler(args);
    },
    mountTerminal(){return {focus(){},dispose(){},fit(){},write(){}};}
  });
  const context={document,window,alert(text){window.alerted=text},confirm:()=>true,prompt:()=>null,innerWidth:1280,
    crypto,console,requestAnimationFrame:fn=>fn(),setInterval(){},setTimeout(){},clearTimeout(){}};
  const instrumented=source.replace('init().catch(e=>{','window.pending=init().catch(e=>{')
    .replace(/\}\)\(\);\s*$/,'window.test={dispatch,active,workspace,all:()=>sessions};})();');
  vm.runInNewContext(instrumented,context);
  await window.pending;
  const ops=()=>calls.map(([op])=>op);
  const last=op=>calls.filter(([name])=>name===op).at(-1)?.[1];
  return {node,window,calls,ops,last,handlers,dialog:node('dialog'),toast:node('toast'),...window.test};
}

test('clean worktree: offers deletion, re-checks, stores, then removes without force',async()=>{
  const t=await launch([wt()],{treeStatus:()=>clean,treeRemove:()=>true});
  await t.dispatch('close:'+ids[0]);
  assert.deepEqual(t.ops(),['load','treeStatus']);
  assert.deepEqual(t.last('treeStatus'),{project:base,tree});
  const html=t.dialog.innerHTML;
  assert.ok(t.dialog.open);
  assert.ok(html.includes(tree)&&html.includes('分离头指针 abcdef0'));
  assert.ok(html.includes('data-act="treeDelete"')&&html.includes('data-act="treeKeep"'));
  assert.ok(!html.includes('treeBranchName'));
  assert.equal(t.all().length,1,'nothing happens until the user chooses');
  await t.dispatch('treeDelete');
  assert.deepEqual(t.ops(),['load','treeStatus','treeStatus','terminate','store','store','treeRemove']);
  assert.deepEqual(t.last('store').state.sessions,[],'the session is stored as removed before the worktree goes');
  assert.deepEqual(t.last('treeRemove'),{project:base,tree});
  assert.equal(t.all().length,0);
  assert.match(t.toast.textContent,/已删除工作树/);
});

test('uncommitted changes: no delete button, a forged delete is ignored, keep works',async()=>{
  const t=await launch([wt()],{treeStatus:()=>({...clean,dirty:3})});
  await t.dispatch('close:'+ids[0]);
  const html=t.dialog.innerHTML;
  assert.ok(html.includes('有 3 项未提交的更改，不能删除此工作树'));
  assert.ok(html.includes(tree));
  assert.ok(!html.includes('data-act="treeDelete"'));
  assert.ok(html.includes('data-act="treeKeep"'));
  await t.dispatch('treeDelete');
  assert.ok(!t.ops().includes('terminate')&&!t.ops().includes('treeRemove'));
  assert.equal(t.all().length,1);
  assert.ok(t.dialog.open,'the dialog is shown again with the current state');
  await t.dispatch('treeKeep');
  assert.deepEqual(t.ops().slice(-2),['terminate','store']);
  assert.ok(!t.ops().includes('treeRemove'));
  assert.equal(t.all().length,0);
  assert.ok(t.toast.textContent.includes('工作树保留在 '+tree));
});

test('unreferenced commits: branch first, errors stay in the dialog, then deletion unlocks',async()=>{
  let state={...clean,ahead:2,unreferenced:2}, fail=true;
  const t=await launch([wt()],{treeStatus:()=>state,treeRemove:()=>true,treeBranch({name}){
    if(fail)throw new Error('分支「'+name+'」已存在或与现有分支冲突。');
    return state={...clean,ahead:2};
  }});
  await t.dispatch('close:'+ids[0]);
  assert.ok(t.dialog.innerHTML.includes('有 2 个提交不属于任何分支或标签'));
  assert.ok(t.dialog.innerHTML.includes('id="treeBranchName"'));
  assert.ok(!t.dialog.innerHTML.includes('data-act="treeDelete"'));
  await t.dispatch('treeBranch');
  assert.ok(!t.ops().includes('treeBranch'),'an empty name never reaches Git');
  assert.equal(t.node('treeError').textContent,'请填写分支名。');
  t.node('treeBranchName').value='  main ';
  await t.dispatch('treeBranch');
  assert.deepEqual(t.last('treeBranch'),{project:base,tree,name:'main'});
  assert.match(t.node('treeError').textContent,/已存在/);
  assert.ok(t.dialog.open&&!t.dialog.innerHTML.includes('data-act="treeDelete"'));
  fail=false;
  t.node('treeBranchName').value='agent/keep';
  await t.dispatch('treeBranch');
  assert.ok(t.dialog.open&&t.dialog.innerHTML.includes('data-act="treeDelete"'));
  assert.ok(!t.dialog.innerHTML.includes('treeBranchName'));
  await t.dispatch('treeDelete');
  assert.equal(t.ops().at(-1),'treeRemove');
});

test('state that changed while the dialog was open blocks deletion before anything stops',async()=>{
  let state=clean;
  const t=await launch([wt()],{treeStatus:()=>state,treeRemove:()=>true});
  await t.dispatch('close:'+ids[0]);
  assert.ok(t.dialog.innerHTML.includes('data-act="treeDelete"'));
  state={...clean,unreferenced:1,ahead:1};
  await t.dispatch('treeDelete');
  assert.ok(!t.ops().includes('terminate')&&!t.ops().includes('treeRemove'));
  assert.ok(t.dialog.open&&!t.dialog.innerHTML.includes('data-act="treeDelete"'));
  assert.match(t.toast.textContent,/状态已变化/);
  assert.equal(t.all().length,1);
});

test('a worktree shared with another session cannot be deleted',async()=>{
  const t=await launch([wt(ids[0]),wt(ids[1],'另一个'),plain()],{treeStatus:()=>clean,treeRemove:()=>true});
  await t.dispatch('close:'+ids[0]);
  assert.ok(t.dialog.innerHTML.includes('还有 1 个会话在使用此工作树'));
  assert.ok(!t.dialog.innerHTML.includes('data-act="treeDelete"'));
  await t.dispatch('treeDelete');
  assert.ok(!t.ops().includes('treeRemove')&&!t.ops().includes('terminate'));
  await t.dispatch('treeKeep');
  assert.deepEqual(t.all().map(s=>s.id),[ids[1],ids[2]]);
  // Removing a plain session keeps the old confirmation and never asks about worktrees.
  const before=t.calls.length;
  await t.dispatch('close:'+ids[2]);
  assert.deepEqual(t.ops().slice(before),['terminate','store']);
});

test('Git refusing the removal is reported with its message and the path',async()=>{
  const t=await launch([wt()],{treeStatus:()=>clean,
    treeRemove(){throw new Error("fatal: cannot remove a locked working tree")}});
  await t.dispatch('close:'+ids[0]);
  await t.dispatch('treeDelete');
  assert.ok(t.toast.textContent.includes('cannot remove a locked working tree'));
  assert.ok(t.toast.textContent.includes('工作树保留在 '+tree));
});

test('manage dialog lists orphaned worktrees, reopens one and deletes only safe ones',async()=>{
  const second=tree.replace(/1/g,'2'), stray='/data/Worktrees/stray';
  let removed=false;
  const states={[tree]:{...clean,sessions:0,ignored:2,removable:true},[second]:{...clean,path:second,dirty:1,sessions:0}};
  const t=await launch([plain()],{
    trees:()=>({trees:removed?[states[second]]:[states[tree],states[second],{path:'/data/Worktrees/bad',error:'工作树目录未经授权或已被替换，已拒绝操作。'}],others:[stray]}),
    treeStatus:({tree:dir})=>states[dir],treeRemove(){removed=true;return true}});
  await t.dispatch('trees');
  await settle();
  let html=t.dialog.innerHTML;
  assert.ok(html.includes(tree)&&html.includes(second)&&html.includes(stray));
  assert.ok(html.includes('可安全删除')&&html.includes('1 项未提交')&&html.includes('已被替换'));
  assert.equal((html.match(/data-act="treeInfo:/g)||[]).length,2,'broken entries get no actions');
  await t.dispatch('treeInfo:1');
  assert.ok(!t.dialog.innerHTML.includes('data-act="treeDelete"'));
  assert.ok(!t.dialog.innerHTML.includes('data-act="treeKeep"'));
  await t.dispatch('trees');await settle();
  await t.dispatch('treeInfo:0');
  assert.ok(t.dialog.innerHTML.includes('data-act="treeDelete"'));
  assert.ok(t.dialog.innerHTML.includes('2 项被 .gitignore 忽略'));
  await t.dispatch('treeDelete');
  await settle();
  assert.ok(!t.ops().includes('terminate'),'no session is stopped when cleaning an orphan');
  assert.deepEqual(t.last('treeRemove'),{project:base,tree});
  assert.ok(t.dialog.open&&!t.dialog.innerHTML.includes(tree)&&t.dialog.innerHTML.includes(second));
  // Reopen a session on the remaining orphan.
  await t.dispatch('treeOpen:0');
  assert.ok(t.dialog.innerHTML.includes('已有工作树 '+second));
  t.node('project').value='0';
  await t.dispatch('create');
  assert.ok(!t.ops().includes('worktree'));
  assert.equal(t.active().project,second);
  assert.equal(t.active().base,base);
});

test('new worktree sessions explain detached HEAD and pass an optional branch',async()=>{
  const t=await launch([],{worktree:()=>tree});
  await t.dispatch('new:0');
  assert.ok(t.dialog.innerHTML.includes('id="branch"'));
  await t.dispatch('mode:1',{parentNode:{children:[]}});
  assert.match(t.node('modeHelp').textContent,/分离头指针/);
  assert.equal(t.node('branch').hidden,false);
  t.node('project').value='0';
  t.node('branch').value=' agent/试验 ';
  await t.dispatch('create');
  assert.equal(t.last('worktree').branch,'agent/试验');
  await t.dispatch('new:0');
  await t.dispatch('mode:1',{parentNode:{children:[]}});
  t.node('branch').value='   ';
  await t.dispatch('create');
  assert.ok(!('branch' in t.last('worktree')));
  // The field is ignored when the session runs in the project directory.
  await t.dispatch('new:0');
  t.node('branch').value='ignored';
  await t.dispatch('create');
  assert.equal(t.calls.filter(([op])=>op==='worktree').length,2);
});

test('hunk buttons send position and version only; stale answers refresh the panel',async()=>{
  let version='v1', stale=false;
  const text='diff --git a/a b.txt b/a b.txt\n--- a/a b.txt\t\n+++ b/a b.txt\t\n@@ -1 +1 @@\n-a\n+<b>\n@@ -20 +20 @@\n-c\n+d\n';
  const t=await launch([plain()],{diff:args=>args.detail?{text,version,hunks:2}:text,
    unstage:()=>true,hunk(){if(stale)throw new Error('差异已变化，请刷新后重试。');return true}});
  await t.dispatch('select:'+ids[2]);
  await t.dispatch('review');await settle();
  let html=t.node('diff').innerHTML;
  assert.ok(html.includes('data-act="hunk:0"')&&html.includes('data-act="hunk:1"')&&!html.includes('hunk:2'));
  assert.ok(html.includes('暂存此块')&&html.includes('&lt;b&gt;'));
  await t.dispatch('hunk:1');await settle();
  assert.deepEqual(t.last('hunk'),{project:base,path:'a b.txt',staged:false,hunk:1,version:'v1'});
  assert.equal(t.ops().filter(op=>op==='status').at(-1),'status');
  // Staged side: the label flips and the flag is sent.
  await t.dispatch('diff:1');await settle();
  assert.ok(t.node('diff').innerHTML.includes('取消暂存此块'));
  version='v2';
  await t.dispatch('refresh');await settle();
  await t.dispatch('hunk:0');await settle();
  assert.deepEqual(t.last('hunk'),{project:base,path:'a b.txt',staged:true,hunk:0,version:'v2'});
  // A refusal surfaces as an error and still triggers a fresh status and diff.
  stale=true;
  const before=t.calls.length;
  await assert.rejects(t.dispatch('hunk:0'),/差异已变化/);
  await settle();
  assert.deepEqual(t.ops().slice(before),['hunk','status','diff']);
  // Whole-file staging is unchanged.
  stale=false;
  await t.dispatch('stage');await settle();
  assert.deepEqual(t.last('unstage'),{project:base,path:'a b.txt'});
});

test('hosts that return a plain diff string get no hunk buttons',async()=>{
  const t=await launch([plain()],{hunk(){throw new Error('must not be called')}});
  await t.dispatch('select:'+ids[2]);
  await t.dispatch('review');await settle();
  assert.ok(t.node('diff').innerHTML.includes('class="line hunk"'));
  assert.ok(!t.node('diff').innerHTML.includes('data-act="hunk:'));
  await t.dispatch('hunk:0');
  assert.ok(!t.ops().includes('hunk'));
});
