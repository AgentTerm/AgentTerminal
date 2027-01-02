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
      before(){},focus(){},showModal(){this.open=true},close(){this.open=false}};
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
  // The diff stream: its files, all of their markup, and the panel around it.
  const items=()=>window.test.workspace(window.test.active()).flow?.items||[], stream=()=>items().map(item=>item.el.innerHTML).join('\n');
  const around=()=>['panel','reviewTop','flowBar','flowList','commitGo'].map(id=>node(id).innerHTML).join('\n');
  const last=op=>calls.filter(([name])=>name===op).at(-1)?.[1];
  return {node,window,calls,ops,last,items,stream,around,id:n=>items()[n].id,handlers,dialog:node('dialog'),toast:node('toast'),...window.test};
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
  let html=t.items()[0].el.innerHTML;
  const [loose,staged]=[t.id(0),t.id(1)];
  assert.ok(html.includes('data-act="hunk:'+loose+'-0"')&&html.includes('data-act="hunk:'+loose+'-1"')&&!html.includes('hunk:'+loose+'-2')&&!html.includes('hunk:'+staged));
  assert.ok(html.includes('暂存此块')&&html.includes('&lt;b&gt;'));
  await t.dispatch('hunk:'+loose+'-1');await settle();
  assert.deepEqual(t.last('hunk'),{project:base,path:'a b.txt',staged:false,hunk:1,version:'v1'});
  assert.equal(t.ops().filter(op=>op==='status').at(-1),'status');
  // Staged side: the label flips and the flag is sent.
  await t.dispatch('diff:1');await settle();
  assert.ok(t.items()[1].el.innerHTML.includes('取消暂存此块'));
  version='v2';
  await t.dispatch('refresh');await settle();
  await t.dispatch('hunk:'+staged+'-0');await settle();
  assert.deepEqual(t.last('hunk'),{project:base,path:'a b.txt',staged:true,hunk:0,version:'v2'});
  // A refusal surfaces as an error and still triggers a fresh status and diff.
  stale=true;
  const before=t.calls.length;
  await assert.rejects(t.dispatch('hunk:'+staged+'-0'),/差异已变化/);
  await settle();
  assert.deepEqual(t.ops().slice(before),['hunk','status','diff']);
  assert.equal(t.last('diff').staged,true,'what is on screen is read again');
  // Whole-file staging is unchanged.
  stale=false;
  await t.dispatch('stage:'+staged);await settle();
  assert.deepEqual(t.last('unstage'),{project:base,path:'a b.txt'});
});

test('hosts that return a plain diff string get no hunk buttons',async()=>{
  const t=await launch([plain()],{hunk(){throw new Error('must not be called')}});
  await t.dispatch('select:'+ids[2]);
  await t.dispatch('review');await settle();
  assert.ok(t.stream().includes('class="line hunk"'));
  assert.ok(!t.stream().includes('data-act="hunk:'));
  await t.dispatch('hunk:'+t.id(0)+'-0');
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
  let html=t.around();
  assert.ok(html.includes('data-act="scope:work"')&&html.includes('data-act="scope:last"')&&html.includes('data-act="timeline"'));
  assert.ok(html.includes('data-act="checkpoint"'),'manual checkpoint button');
  assert.match(html,/class="seg cur" data-act="scope:work"/);
  assert.ok(html.includes('data-act="commit"')&&t.stream().includes('data-act="stage:'));
  assert.ok(!t.ops().includes('checkpointFiles'),'the working-tree scope asks for no checkpoint');

  await t.dispatch('scope:last');await settle();
  assert.deepEqual(t.last('checkpointFiles'),{project:base,session:ids[0],seq:0});
  html=t.around();
  assert.match(html,/class="seg cur" data-act="scope:last"/);
  assert.match(html,/自检查点 #4（\d\d-\d\d \d\d:\d\d:56 · 提交提示时）以来 · 3/);
  assert.ok(html.includes('src/改 动.txt')&&html.includes('new &lt;file&gt;.txt')&&!html.includes('<file>'));
  assert.equal((html.match(/data-act="diff:/g)||[]).length,3);
  assert.ok(!html.includes('data-act="commit"')&&!t.stream().includes('data-act="stage:'),'read-only: no staging or commit');
  assert.ok(html.includes('data-act="restoreAsk:4"'));
  assert.deepEqual(t.calls.filter(([op])=>op==='checkpointDiff').map(([,args])=>args),scoped.files.map(({path})=>({project:base,session:ids[0],seq:0,path})),'every file on screen is read from the checkpoint, in order');
  let diff=t.items()[0].el.innerHTML;
  const first=t.id(0);
  assert.ok(diff.includes('old src/改 动.txt')&&!diff.includes('data-act="hunk:')&&!diff.includes('data-act="discard:'));
  assert.equal((diff.match(/data-act="comment:/g)||[]).length,3,'every diff line can still be quoted');
  // Forged mutations do nothing while a checkpoint scope is shown.
  await t.dispatch('hunk:'+first+'-0');await t.dispatch('discard:'+first+'-0');await t.dispatch('stage:'+first);await t.dispatch('commit');
  assert.ok(!t.ops().some(op=>['hunk','discard','stage','unstage','commit'].includes(op)));
  // Inline comment: quoted into the terminal as a draft, never with a Return.
  await t.dispatch('comment:'+first+'-2');
  assert.deepEqual(written,['请检查 src/改 动.txt:4（删除前），这里为什么改？']);
  // Another file, a deleted one: no "open in editor".
  await t.dispatch('diff:2');await settle();
  assert.equal(t.workspace(t.active()).flow.pick.f.path,'gone.txt');
  assert.ok(t.items()[0].el.innerHTML.includes('editDiff'));
  assert.ok(!t.items()[2].el.innerHTML.includes('editDiff'));

  // A chosen checkpoint, e.g. from the timeline.
  scoped={...scoped,seq:2,reason:'manual',skipped:3,files:[]};
  await t.dispatch('scope:2');await settle();
  assert.deepEqual(t.last('checkpointFiles'),{project:base,session:ids[0],seq:2});
  html=t.around();
  assert.match(html,/class="seg cur" data-act="timeline"[^>]*>检查点 #2</);
  assert.ok(html.includes('手动创建')&&html.includes('没有文件改动')&&html.includes('另有 3 个'));
  // The periodic refresh asks again, because Git status cannot see edits on top of edits.
  const asked=t.calls.filter(([op])=>op==='checkpointFiles').length;
  await t.dispatch('refresh');await settle();
  assert.equal(t.calls.filter(([op])=>op==='checkpointFiles').length,asked+1);

  // No checkpoint yet: the reason and a way to create one.
  scoped=null;
  await t.dispatch('scope:last');await settle();
  html=t.around();
  assert.ok(html.includes('此会话还没有检查点')&&html.includes('data-act="checkpoint"')&&!html.includes('id="diff"'));
  // Back to the working tree: ordinary diff and staging again.
  const before=t.calls.length;
  await t.dispatch('scope:work');await settle();
  assert.deepEqual(t.ops().slice(before),['status','diff','diff']);
  assert.ok(t.around().includes('data-act="commit"'));
  assert.ok(t.stream().includes('data-act="hunk:'+t.id(0)+'-0"'));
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
  const [loose,fresh,staged]=[t.id(0),t.id(1),t.id(2)],html=t.items()[0].el.innerHTML;
  assert.ok(html.includes('data-act="discard:'+loose+'-0"')&&html.includes('data-act="discard:'+loose+'-1"')&&html.includes('丢弃此块'));
  ok=false;
  await t.dispatch('discard:'+loose+'-1');
  assert.ok(!t.ops().includes('discard'),'cancelled in the confirmation');
  assert.ok(t.window.confirmed.includes('a b.txt')&&t.window.confirmed.includes('自动创建检查点'));
  ok=true;
  const before=t.calls.length;
  await t.dispatch('discard:'+loose+'-1');await settle();
  assert.deepEqual(t.last('discard'),{project:base,path:'a b.txt',hunk:1,version:'v7',session:ids[2]});
  assert.deepEqual(t.ops().slice(before),['discard','status','diff','diff','diff']);
  assert.match(t.toast.textContent,/已丢弃此差异块。丢弃前的状态保存在检查点 #9/);
  await t.dispatch('discard:x');await t.dispatch('discard:'+loose);await t.dispatch('discard:'+loose+'-9');
  assert.equal(t.calls.filter(([op])=>op==='discard').length,1);
  // Untracked and staged entries offer no discard, and a forged one is ignored.
  await t.dispatch('diff:1');await settle();
  assert.ok(t.items()[1].el.innerHTML.includes('data-act="hunk:'+fresh+'-0"')&&!t.items()[1].el.innerHTML.includes('data-act="discard:'));
  await t.dispatch('discard:'+fresh+'-0');
  await t.dispatch('diff:2');await settle();
  assert.ok(t.items()[2].el.innerHTML.includes('取消暂存此块')&&!t.items()[2].el.innerHTML.includes('data-act="discard:'));
  await t.dispatch('discard:'+staged+'-0');
  assert.equal(t.calls.filter(([op])=>op==='discard').length,1);
  // A stale diff is refused by the main process and the panel reloads.
  await t.dispatch('diff:0');await settle();
  stale=true;
  const mark=t.calls.length;
  await assert.rejects(t.dispatch('discard:'+loose+'-0'),/差异已变化/);
  await settle();
  assert.deepEqual(t.ops().slice(mark),['discard','status','diff','diff','diff']);
});

// ---- Several files in one stream ----------------------------------------------
// Heights are computed by the app (34 for a header, 22 per row), so scrolling works on the double too.
const later=()=>{let go;const wait=new Promise(resolve=>{go=resolve});return {wait,go}};
const patch=(name,rows,from=10)=>'diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -'+from+','+rows+' +'+from+','+rows+' @@\n'+
  Array.from({length:rows-1},(_,i)=>' '+name+' line '+i+'\n').join('')+'+'+name+' added\n';
const entry=(path,unstaged=true,staged=false,kind='M')=>({path,unstaged,staged,kind});
async function stream(files,handlers={},session=plain()){
  const state={files};
  const t=await launch([session],{status:()=>({branch:'main',stagedVersion:'s1',files:state.files}),
    diff:({path,staged})=>({text:patch(path+(staged?' staged':''),20),version:(staged?'S-':'U-')+path,hunks:1}),...handlers});
  const box=t.node('diff');
  Object.assign(box,{clientHeight:300,scrollHeight:1e6});
  t.node('commit').focus=()=>{};
  await t.dispatch('select:'+session.id);
  await t.dispatch('review');await settle();
  const flow=()=>t.workspace(t.active()).flow;
  return Object.assign(t,{state,box,flow,picked:()=>flow().pick.f.path,
    item:(path,staged=false)=>t.items().find(item=>item.f.path===path&&item.f.group===staged),
    scroll:async y=>{box.scrollTop=y;box.onscroll();await settle()}});
}

test('stream: hunk, discard and stage reach the file of the button, not the selected one, and the right group',async()=>{
  const t=await stream([entry('a.txt'),entry('both.txt',true,true),entry('c.txt')],{hunk:()=>true,discard:()=>({checkpoint:1}),stage:()=>true,unstage:()=>true});
  assert.deepEqual([...t.items()].map(({f})=>f.path+(f.group?' staged':'')),['a.txt','both.txt','c.txt','both.txt staged']);
  await t.dispatch('diff:3');await settle();
  await t.dispatch('diff:0');await settle();
  assert.equal(t.picked(),'a.txt');
  const loose=t.item('both.txt'),staged=t.item('both.txt',true);
  // The staged entry is far down: read it first, then come back.
  await t.dispatch('diff:3');await settle();await t.dispatch('diff:1');await settle();await t.dispatch('diff:0');await settle();
  await t.dispatch('discard:'+loose.id+'-0');await settle();
  assert.match(t.window.confirmed,/both\.txt/);assert.ok(!t.window.confirmed.includes('a.txt'));
  assert.deepEqual(t.last('discard'),{project:base,path:'both.txt',hunk:0,version:'U-both.txt',session:ids[2]});
  await t.dispatch('hunk:'+loose.id+'-0');await settle();
  assert.deepEqual(t.last('hunk'),{project:base,path:'both.txt',staged:false,hunk:0,version:'U-both.txt'});
  await t.dispatch('diff:3');await settle();
  await t.dispatch('hunk:'+staged.id+'-0');await settle();
  assert.deepEqual(t.last('hunk'),{project:base,path:'both.txt',staged:true,hunk:0,version:'S-both.txt'});
  const before=t.calls.filter(([op])=>op==='discard').length;
  await t.dispatch('discard:'+staged.id+'-0');
  assert.equal(t.calls.filter(([op])=>op==='discard').length,before,'a staged hunk is never discarded');
  await t.dispatch('stage:'+t.item('c.txt').id);await settle();
  assert.deepEqual(t.last('stage'),{project:base,path:'c.txt'});
  await t.dispatch('stage:'+staged.id);await settle();
  assert.deepEqual(t.last('unstage'),{project:base,path:'both.txt'});
  // A button of a file that has left the list does nothing.
  t.state.files=[entry('a.txt')];
  await t.dispatch('refresh');await settle();
  const count=t.calls.length;
  await t.dispatch('hunk:'+loose.id+'-0');await t.dispatch('discard:'+loose.id+'-0');await t.dispatch('stage:'+loose.id);await t.dispatch('stage');
  assert.equal(t.calls.length,count);
});

test('stream: a comment quotes the path and line of its own file',async()=>{
  const written=[];
  const t=await stream([entry('a.txt'),entry('b.txt')],{diff:({path})=>({text:path==='a.txt'?'@@ -3 +3,2 @@\n ctx\n+new\n':'@@ -70,2 +90 @@\n-gone\n ctx\n',version:path,hunks:1})},agent());
  t.window.mountTerminal=()=>({focus(){},dispose(){},fit(){},write(){}});
  t.window.agentTermPrompt=async title=>{written.push(title);return ''};
  const [a,b]=t.items();
  assert.ok(a.el.innerHTML.includes('data-act="comment:'+a.id+'-2"')&&b.el.innerHTML.includes('data-act="comment:'+b.id+'-1"'));
  await t.dispatch('comment:'+a.id+'-2');await t.dispatch('comment:'+b.id+'-1');await t.dispatch('comment:'+b.id+'-2');
  assert.deepEqual(written.map(title=>title.split(' ')[0]),['a.txt:4','b.txt:70','b.txt:90']);
  await t.dispatch('comment:'+a.id+'-0');await t.dispatch('comment:999-1');
  assert.equal(written.length,3,'hunk headers and unknown files are not lines');
});

test('stream: the selection follows the scroll, a click jumps, and its own scroll event changes nothing',async()=>{
  const t=await stream(['a','b','c','d','e','f','g','h'].map(name=>entry(name+'.txt')));
  const size=34+21*22;
  assert.equal(t.picked(),'a.txt');
  assert.ok(t.calls.filter(([op])=>op==='diff').length<8,'files far below are not read yet');
  await t.scroll(size+50);
  assert.equal(t.picked(),'b.txt');
  assert.match(t.node('flowBar').innerHTML,/第 2 \/ 共 8 个/);
  await t.scroll(10);
  assert.equal(t.picked(),'a.txt');
  await t.dispatch('diff:5');await settle();
  assert.equal(t.picked(),'f.txt');
  assert.equal(t.box.scrollTop,t.items()[5].top,'at the top, although files above it were read since');
  // Near the end the browser keeps the last files from reaching the top.
  await t.dispatch('diff:7');
  t.box.scrollTop-=200;t.flow().hold=t.box.scrollTop;t.box.onscroll();
  assert.equal(t.picked(),'h.txt');
  await t.dispatch('flowPrev');assert.equal(t.picked(),'g.txt');
  await t.dispatch('flowNext');await t.dispatch('flowNext');assert.equal(t.picked(),'h.txt');
  // Folding leaves the header only.
  await t.dispatch('flowFold:'+t.items()[0].id);
  assert.equal(t.items()[1].top,34);
  // The user reaches the end: that is the last file.
  t.box.scrollHeight=5000;await t.scroll(4700);
  assert.equal(t.picked(),'h.txt');
});

test('stream: a refresh redraws only what changed and keeps place, folds and the message',async()=>{
  const text={'a.txt':patch('a',30),'b.txt':patch('b',40),'c.txt':patch('c',20)};
  const t=await stream([entry('a.txt'),entry('b.txt'),entry('c.txt')],{diff:({path})=>({text:text[path],version:text[path].length+path,hunks:1}),stage:()=>true});
  const [a,b]=t.items(),line=()=>b.data.rows[Math.floor((t.box.scrollTop-b.top)/22)].text;
  t.node('commit').value='草稿';t.node('commit').oninput({target:t.node('commit')});
  await t.scroll(b.top+10*22);
  const seen=line();
  b.el.innerHTML+='<!-- untouched -->';
  await t.dispatch('refresh');await settle();
  assert.ok(b.el.innerHTML.includes('untouched'),'same text: not drawn again');
  // Lines come in above the one being read.
  text['b.txt']=patch('b',40).replace(' b line 0\n','+x\n+y\n+z\n b line 0\n');
  await t.dispatch('refresh');await settle();
  assert.equal(line(),seen);
  assert.ok(!b.el.innerHTML.includes('untouched'));
  // The file above it grows while it is out of view; it is read again when it comes back, and b stays put.
  text['a.txt']=patch('a',60);
  await t.scroll(b.top-20);await t.dispatch('refresh');await settle();
  assert.equal(a.data.rows.length,61);
  assert.equal(t.node('commit').value,'草稿');assert.equal(t.workspace(t.active()).commit,'草稿');
  // Staging the file at the top: the next one takes its place, folds stay.
  await t.dispatch('flowFold:'+t.item('c.txt').id);
  await t.dispatch('diff:1');await settle();
  t.state.files=[entry('a.txt'),entry('b.txt',false,true),entry('c.txt')];
  await t.dispatch('stage:'+b.id);await settle();
  assert.equal(t.picked(),'c.txt');
  assert.equal(t.box.scrollTop,t.item('c.txt').top);
  assert.ok(t.item('c.txt').folded);
});

test('stream: scrolling up into an unread file keeps what is below it in place',async()=>{
  const wait={};
  const t=await stream(['a','b','c','d','e','f','g','h'].map(name=>entry(name+'.txt')),
    {diff:async({path})=>{await wait[path]?.wait;return {text:patch(path,50),version:path,hunks:1}}});
  for(const name of ['c','d'])wait[name+'.txt']=later();
  await t.dispatch('diff:7');await settle();
  await t.dispatch('diff:4');await settle();
  const e=t.items()[4],d=t.items()[3];
  await t.scroll(t.box.scrollTop-100);
  assert.equal(t.picked(),'d.txt');
  const offset=e.top-t.box.scrollTop;
  wait['d.txt'].go();await settle();
  assert.ok(d.data);
  assert.equal(e.top-t.box.scrollTop,offset,'the next file has not moved');
});

test('stream: a file read between a scroll and its event does not undo the scroll',async()=>{
  const slow=later();
  const t=await stream(['a','b','c','d'].map(name=>entry(name+'.txt')),{diff:async({path})=>{if(path==='c.txt')await slow.wait;return {text:patch(path,50),version:path,hunks:1}}});
  await t.dispatch('diff:1');await settle();
  const b=t.items()[1];
  assert.equal(t.box.scrollTop,b.top);
  t.box.scrollTop=b.top+500;
  slow.go();await settle();
  assert.ok(t.items()[2].data);
  assert.equal(t.box.scrollTop,b.top+500);
  // The same in the first file: the selection follows although the event finds nothing new.
  await t.dispatch('diff:1');await settle();
  t.box.scrollTop=40;
  await t.dispatch('flowFold:'+t.items()[3].id);t.box.onscroll();
  assert.equal(t.box.scrollTop,40);assert.equal(t.picked(),'a.txt');
});

test('stream: a file shorter than estimated that brings the end into view hands the selection to the last one',async()=>{
  const slow=later();
  const t=await stream(['a','b','c'].map(name=>entry(name+'.txt')),{diff:async({path})=>{
    if(path==='c.txt'){await slow.wait;return {text:'Binary files a/c.txt and b/c.txt differ\n',version:'c',hunks:0}}
    return {text:patch(path,20),version:path,hunks:1}}});
  const last=t.items()[2],total=()=>last.top+34+last.height;
  Object.defineProperty(t.box,'scrollHeight',{get:total});
  const before=total();
  await t.scroll(before-300-100);
  assert.equal(t.picked(),'b.txt');
  slow.go();await settle();
  assert.ok(total()<before-100,'the last file turned out shorter');
  assert.equal(t.picked(),'c.txt');
  assert.match(t.node('flowBar').innerHTML,/第 3 \/ 共 3 个/);
});

test('stream: three reads at a time, one failure stays with its file, far files are emptied',async()=>{
  let now=0,most=0;
  const names=Array.from({length:60},(_,i)=>'f'+String(i).padStart(2,'0')+'.txt');
  const t=await stream(names.map(name=>entry(name)),{diff:async({path})=>{
    most=Math.max(most,++now);await new Promise(resolve=>setImmediate(resolve));now--;
    if(path==='f01.txt')throw new Error('读取失败 <x>');
    return path==='f02.txt'?{text:'diff --git a/x b/x\nindex 1..2 100644\nBinary files a/x and b/x differ\n',version:'b',hunks:0}:{text:patch(path,path==='f03.txt'?9000:20),version:path,hunks:1};
  }});
  for(let i=0;i<4;i++){await t.dispatch('diff:'+i);await settle();await settle()}
  assert.ok(most<=3,'at most three at once: '+most);
  const item=n=>t.items()[n].el.innerHTML;
  assert.ok(item(1).includes('读取失败 &lt;x&gt;')&&item(1).includes('data-act="stage:'),'the reason, and the file can still be staged');
  assert.ok(item(2).includes('二进制文件'));
  assert.ok(item(3).includes('仅显示前 8000 行'));assert.equal(t.items()[3].data.rows.length,8000);
  const height=t.items()[3].height;
  await t.dispatch('diff:55');await settle();
  assert.equal(t.items()[3].el.innerHTML,'');assert.equal(t.items()[3].data,null);assert.equal(t.items()[3].height,height,'its height stays');
  assert.ok(t.items()[55].el.innerHTML.includes('f55.txt line 3'));
});

test('stream: late answers never reach another scope, tab or session',async()=>{
  const slow=later();let hold=true;
  const t=await stream([entry('a.txt')],{diff:async()=>{if(hold)await slow.wait;return {text:patch('late',5),version:'v',hunks:1}},
    checkpointFiles:()=>({seq:4,time:at,reason:'prompt',skipped:0,files:[{path:'a.txt',kind:'M'}]}),
    checkpointDiff:()=>({text:patch('scoped',5),version:'c',seq:4})});
  const old=t.items()[0];
  await t.dispatch('scope:last');await settle();
  assert.ok(t.stream().includes('scoped added'));
  slow.go();await settle();
  assert.ok(t.stream().includes('scoped added')&&!t.stream().includes('late'));
  assert.ok(!t.items().includes(old));
  // Away to the files and back: the answer that came meanwhile is there, and was not drawn while hidden.
  const wait=later();hold=true;
  await t.dispatch('scope:work');
  t.handlers.diff=async()=>{await wait.wait;return {text:patch('second',5),version:'v2',hunks:1}};
  await settle();
  await t.dispatch('git').catch(()=>{});
  const item=t.items()[0],before=item.el.innerHTML;
  wait.go();await settle();
  assert.equal(item.el.innerHTML,before);
  await t.dispatch('review');await settle();
  assert.ok(t.stream().includes('second added'));
});
