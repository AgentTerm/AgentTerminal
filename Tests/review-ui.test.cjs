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
  const context={document,window,alert(text){window.alerted=text},
    confirm(text){window.confirmed=text;return handlers.confirm ? handlers.confirm(text) : true},prompt:()=>null,innerWidth:1280,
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

// ---- Checkpoints, scopes, restore and hunk discard ---------------------------
const agent=(id=ids[0])=>({id,base,project:base,agent:'claude',title:'助手'});
const twoHunks='diff --git a/a b.txt b/a b.txt\n--- a/a b.txt\t\n+++ b/a b.txt\t\n@@ -1 +1 @@\n-a\n+<b>\n@@ -20 +20 @@\n-c\n+d\n';
const at=Date.UTC(2026,11,30,12,34,56);

test('review scopes: the working tree, the last turn, or a chosen checkpoint; read-only with comments',async()=>{
  let scoped={seq:4,time:at,reason:'prompt',skipped:0,files:[{path:'src/改 动.txt',kind:'M'},{path:'new <file>.txt',kind:'A'},{path:'gone.txt',kind:'D'}]};
  const written=[];
  const t=await launch([agent()],{diff:args=>args.detail?{text:twoHunks,version:'v1',hunks:2}:twoHunks,
    checkpointFiles(){ if(!scoped)throw new Error('此会话还没有检查点。');return scoped; },
    checkpointDiff:({path})=>({text:'@@ -3,2 +3,2 @@\n ctx\n-old '+path+'\n+new\n',version:'c1',seq:4}),
    hunk(){throw new Error('must not be called')},stage(){throw new Error('must not be called')}});
  t.window.mountTerminal=()=>({focus(){},dispose(){},fit(){},write(text){written.push(text)}});
  t.window.agentTermPrompt=async()=>' 这里为什么改？\n';
  await t.dispatch('select:'+ids[0]);
  await t.dispatch('review');await settle();
  let html=t.node('panel').innerHTML;
  assert.ok(html.includes('data-act="scope:work"')&&html.includes('data-act="scope:last"')&&html.includes('data-act="timeline"'));
  assert.ok(html.includes('data-act="checkpoint"'),'manual checkpoint button');
  assert.match(html,/class="seg cur" data-act="scope:work"/);
  assert.ok(html.includes('data-act="commit"')&&html.includes('data-act="stage"'));
  assert.ok(!t.ops().includes('checkpointFiles'),'the working-tree scope asks for no checkpoint');

  await t.dispatch('scope:last');await settle();
  assert.deepEqual(t.last('checkpointFiles'),{project:base,session:ids[0],seq:0});
  html=t.node('panel').innerHTML;
  assert.match(html,/class="seg cur" data-act="scope:last"/);
  assert.match(html,/自检查点 #4（\d\d-\d\d \d\d:\d\d:56 · 提交提示时）以来 · 3/);
  assert.ok(html.includes('src/改 动.txt')&&html.includes('new &lt;file&gt;.txt')&&!html.includes('<file>'));
  assert.equal((html.match(/data-act="diff:/g)||[]).length,3);
  assert.ok(!html.includes('data-act="commit"')&&!html.includes('data-act="stage"'),'read-only: no staging or commit');
  assert.ok(html.includes('data-act="restoreAsk:4"'));
  assert.deepEqual(t.last('checkpointDiff'),{project:base,session:ids[0],seq:0,path:'src/改 动.txt'});
  let diff=t.node('diff').innerHTML;
  assert.ok(diff.includes('old src/改 动.txt')&&!diff.includes('data-act="hunk:')&&!diff.includes('data-act="discard:'));
  assert.equal((diff.match(/data-act="comment:/g)||[]).length,3,'every diff line can still be quoted');
  // Forged mutations do nothing while a checkpoint scope is shown.
  await t.dispatch('hunk:0');await t.dispatch('discard:0');await t.dispatch('stage');await t.dispatch('commit');
  assert.ok(!t.ops().some(op=>['hunk','discard','stage','unstage','commit'].includes(op)));
  // Inline comment: quoted into the terminal as a draft, never with a Return.
  await t.dispatch('comment:1');
  assert.deepEqual(written,['请检查 src/改 动.txt:4（删除前），这里为什么改？']);
  // Another file, a deleted one: no "open in editor".
  await t.dispatch('diff:2');await settle();
  assert.equal(t.last('checkpointDiff').path,'gone.txt');
  assert.ok(!t.node('panel').innerHTML.includes('data-act="editDiff"'));

  // A chosen checkpoint, e.g. from the timeline.
  scoped={...scoped,seq:2,reason:'manual',skipped:3,files:[]};
  await t.dispatch('scope:2');await settle();
  assert.deepEqual(t.last('checkpointFiles'),{project:base,session:ids[0],seq:2});
  html=t.node('panel').innerHTML;
  assert.match(html,/class="seg cur" data-act="timeline"[^>]*>检查点 #2</);
  assert.ok(html.includes('手动创建')&&html.includes('没有文件改动')&&html.includes('另有 3 个'));
  // The periodic refresh asks again, because Git status cannot see edits on top of edits.
  const asked=t.calls.filter(([op])=>op==='checkpointFiles').length;
  await t.dispatch('refresh');await settle();
  assert.equal(t.calls.filter(([op])=>op==='checkpointFiles').length,asked+1);

  // No checkpoint yet: the reason and a way to create one.
  scoped=null;
  await t.dispatch('scope:last');await settle();
  html=t.node('panel').innerHTML;
  assert.ok(html.includes('此会话还没有检查点')&&html.includes('data-act="checkpoint"')&&!html.includes('id="diff"'));
  // Back to the working tree: ordinary diff and staging again.
  const before=t.calls.length;
  await t.dispatch('scope:work');await settle();
  assert.deepEqual(t.ops().slice(before),['status','diff']);
  assert.ok(t.node('panel').innerHTML.includes('data-act="commit"'));
  assert.ok(t.node('diff').innerHTML.includes('data-act="hunk:0"'));
});

test('creating a checkpoint by hand reports what happened and never sends a reason or path',async()=>{
  let answer={seq:3,created:true,skipped:0};
  const t=await launch([plain()],{checkpoint:()=>answer});
  await t.dispatch('checkpoint');
  assert.match(t.toast.textContent,/请先选择会话/);
  assert.ok(!t.ops().includes('checkpoint'));
  await t.dispatch('select:'+ids[2]);
  await t.dispatch('checkpoint');
  assert.deepEqual(t.last('checkpoint'),{project:base,session:ids[2]});
  assert.equal(t.toast.textContent,'已创建检查点 #3');
  answer={seq:3,created:false,skipped:2};
  await t.dispatch('checkpoint');
  assert.match(t.toast.textContent,/与检查点 #3 相同，未重复创建。2 个过大或属于嵌套仓库的未跟踪文件未纳入/);
  // From the review panel the list is refreshed afterwards.
  await t.dispatch('review');await settle();
  const before=t.calls.length;
  await t.dispatch('checkpoint');await settle();
  assert.deepEqual(t.ops().slice(before,before+2),['checkpoint','status']);
});

test('timeline and restore: exact plan, separate list for new untracked files, explicit confirmation',async()=>{
  const list=[{seq:3,time:at,reason:'restore',skipped:0,changed:0},{seq:2,time:at-60000,reason:'prompt',skipped:1,changed:14},
    {seq:1,time:at-120000,reason:'discard',skipped:0,changed:null}];
  const many=Array.from({length:11},(_,i)=>'src/file-'+i+'.txt');
  let plan={seq:2,rewrite:many,create:['back <again>.txt'],remove:['staged new.txt'],fresh:['notes/草稿.md','tmp.log'],skipped:1,version:'p1'};
  let fail='';
  const t=await launch([plain()],{checkpoints:()=>({list,note:'有 1 个未跟踪文件过大'}),checkpointPlan:()=>plan,
    checkpointRestore(){ if(fail)throw new Error(fail);return {seq:2,undo:4,rewritten:11,created:1,removed:3,kept:0}; }});
  await t.dispatch('select:'+ids[2]);
  await t.dispatch('review');await settle();
  await t.dispatch('timeline');
  assert.deepEqual(t.last('checkpoints'),{project:base,session:ids[2]});
  let html=t.dialog.innerHTML;
  assert.ok(t.dialog.open);
  assert.ok(html.includes('#3 · 恢复前自动保存')&&html.includes('#2 · 提交提示时')&&html.includes('#1 · 丢弃差异块前自动保存'));
  assert.ok(html.includes('与当前文件一致')&&html.includes('相对当前有 14 个文件不同')&&html.includes('改动数未知'));
  assert.ok(html.includes('1 个文件未纳入')&&html.includes('有 1 个未跟踪文件过大'));
  assert.match(html,/\d\d-\d\d \d\d:\d\d:56/);
  assert.equal((html.match(/data-act="scope:\d/g)||[]).length,3);
  assert.ok(!html.includes('data-act="restoreAsk:3"'),'nothing to restore when the files are identical');
  assert.ok(html.includes('data-act="restoreAsk:2"')&&html.includes('data-act="restoreAsk:1"'));

  // A forged restore without a confirmed plan does nothing.
  await t.dispatch('restore');
  assert.ok(!t.ops().includes('checkpointRestore'));

  await t.dispatch('restoreAsk:2');
  assert.deepEqual(t.last('checkpointPlan'),{project:base,session:ids[2],seq:2});
  html=t.dialog.innerHTML;
  assert.ok(t.dialog.open&&!t.ops().includes('checkpointRestore'),'nothing happens before the user confirms');
  assert.ok(html.includes('恢复文件到检查点 #2'));
  assert.match(html,/将改写 <b>11<\/b> 个文件，重新创建 <b>1<\/b> 个，删除 <b>3<\/b> 个/);
  assert.ok(html.includes('将改写 · 11')&&html.includes('以及另外 3 个')&&!html.includes('file-9.txt'));
  assert.ok(html.includes('将重新创建 · 1')&&html.includes('back &lt;again&gt;.txt')&&!html.includes('<again>'));
  assert.ok(html.includes('将删除（已被 Git 跟踪） · 1')&&html.includes('staged new.txt'));
  assert.ok(html.includes('将删除：检查点之后新增的未跟踪文件 · 2')&&html.includes('notes/草稿.md')&&html.includes('tmp.log'));
  assert.ok(html.includes('id="dropFresh" checked'),'deleting new files is the default and can be switched off');
  assert.ok(html.includes('不改动 HEAD、分支和暂存区')&&html.includes('不触碰被 .gitignore 忽略的文件')&&html.includes('恢复前会自动创建一个检查点'));
  assert.ok(html.includes('data-act="restore"')&&html.includes('data-act="dismiss"'));
  await t.dispatch('dismiss');
  assert.ok(!t.ops().includes('checkpointRestore'));

  await t.dispatch('restoreAsk:2');
  const before=t.calls.length;
  await t.dispatch('restore');await settle();
  assert.deepEqual(t.last('checkpointRestore'),{project:base,session:ids[2],seq:2,version:'p1',keepFresh:false});
  assert.deepEqual(t.ops().slice(before,before+2),['checkpointRestore','status'],'the panel refreshes afterwards');
  assert.match(t.toast.textContent,/已恢复到检查点 #2：改写 11、重新创建 1、删除 3 个文件。如需撤销，在时间线恢复检查点 #4/);
  await t.dispatch('restore');
  assert.equal(t.calls.filter(([op])=>op==='checkpointRestore').length,1,'a confirmation is used once');

  // Keeping the new untracked files.
  await t.dispatch('restoreAsk:2');
  t.node('dropFresh').checked=false;
  await t.dispatch('restore');await settle();
  assert.equal(t.last('checkpointRestore').keepFresh,true);
  // Without new files there is no checkbox and nothing to keep.
  plan={...plan,fresh:[],version:'p2'};
  await t.dispatch('restoreAsk:2');
  assert.ok(!t.dialog.innerHTML.includes('dropFresh')&&!t.dialog.innerHTML.includes('新增的未跟踪文件'));
  await t.dispatch('restore');await settle();
  assert.deepEqual([t.last('checkpointRestore').keepFresh,t.last('checkpointRestore').version],[false,'p2']);

  // The main process refuses a plan that no longer matches: reported, panel refreshed.
  fail='工作区在确认之后又有变化，请重新核对后再恢复。';
  await t.dispatch('restoreAsk:2');
  const mark=t.calls.length;
  await assert.rejects(t.dispatch('restore'),/又有变化/);
  await settle();
  assert.deepEqual(t.ops().slice(mark,mark+2),['checkpointRestore','status']);
  // Nothing to do: no dialog.
  plan={seq:1,rewrite:[],create:[],remove:[],fresh:[],skipped:0,version:'p3'};
  await t.dispatch('restoreAsk:1');
  assert.ok(!t.dialog.open);
  assert.match(t.toast.textContent,/与检查点 #1 一致，无需恢复/);
  await t.dispatch('restoreAsk:x');
  assert.equal(t.calls.filter(([op])=>op==='checkpointPlan').length,6,'a malformed number never reaches the main process');
});

test('discard a hunk: unstaged tracked files only, confirmed, named by position and version',async()=>{
  let ok=true, files=[{path:'a b.txt',staged:true,unstaged:true,kind:'M'},{path:'new.txt',staged:false,unstaged:true,kind:'?'}], stale=false;
  const t=await launch([plain()],{confirm:()=>ok,status:()=>({branch:'main',stagedVersion:'s1',files}),
    diff:args=>args.detail?{text:twoHunks,version:'v7',hunks:2}:twoHunks,
    discard(){ if(stale)throw new Error('差异已变化，请刷新后重试。');return {checkpoint:9}; }});
  await t.dispatch('select:'+ids[2]);
  await t.dispatch('review');await settle();
  let html=t.node('diff').innerHTML;
  assert.ok(html.includes('data-act="discard:0"')&&html.includes('data-act="discard:1"')&&html.includes('丢弃此块'));
  ok=false;
  await t.dispatch('discard:1');
  assert.ok(!t.ops().includes('discard'),'cancelled in the confirmation');
  assert.ok(t.window.confirmed.includes('a b.txt')&&t.window.confirmed.includes('自动创建检查点'));
  ok=true;
  const before=t.calls.length;
  await t.dispatch('discard:1');await settle();
  assert.deepEqual(t.last('discard'),{project:base,path:'a b.txt',hunk:1,version:'v7',session:ids[2]});
  assert.deepEqual(t.ops().slice(before),['discard','status','diff']);
  assert.match(t.toast.textContent,/已丢弃此差异块。丢弃前的状态保存在检查点 #9/);
  await t.dispatch('discard:x');
  assert.equal(t.calls.filter(([op])=>op==='discard').length,1);
  // Untracked and staged entries offer no discard, and a forged one is ignored.
  await t.dispatch('diff:1');await settle();
  assert.ok(t.node('diff').innerHTML.includes('data-act="hunk:0"')&&!t.node('diff').innerHTML.includes('data-act="discard:'));
  await t.dispatch('discard:0');
  await t.dispatch('diff:2');await settle();
  assert.ok(t.node('diff').innerHTML.includes('取消暂存此块')&&!t.node('diff').innerHTML.includes('data-act="discard:'));
  await t.dispatch('discard:0');
  assert.equal(t.calls.filter(([op])=>op==='discard').length,1);
  // A stale diff is refused by the main process and the panel reloads.
  await t.dispatch('diff:0');await settle();
  stale=true;
  const mark=t.calls.length;
  await assert.rejects(t.dispatch('discard:0'),/差异已变化/);
  await settle();
  assert.deepEqual(t.ops().slice(mark),['discard','status','diff']);
});
