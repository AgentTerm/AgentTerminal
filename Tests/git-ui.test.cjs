'use strict';
// Renderer logic of the Git tab: what is asked, what is confirmed, and what is
// sent. DOM and IPC are doubles: no Git, no network and no real project.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname,'../Web/app.js'),'utf8');
const settle = async () => { for (let i=0;i<8;i++) await new Promise(resolve=>setImmediate(resolve)); };

const base='/tmp/project', id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const A='a'.repeat(40), B='b'.repeat(40), C='c'.repeat(40), D='d'.repeat(40);
const hostile='<img src=x onerror=alert(1)>';
const head={branch:'main',oid:A,detached:false,unborn:false,upstream:'origin/main',ahead:2,behind:1,dirty:0,gone:false};
const overview=(extra={})=>({head,state:null,identity:{name:'测试 <b>',email:'t@example.invalid',configured:true,usable:true},
  remotes:[{name:'origin',fetch:'https://alice:***@example.com/r.git',push:'https://alice:***@example.com/r.git'}],
  local:[{name:'main',oid:A,time:1,subject:'最新 '+hostile,current:true,upstream:'origin/main',gone:false,ahead:2,behind:1,elsewhere:false},
    {name:'feature/'+hostile,oid:B,time:1,subject:'功能',current:false,upstream:'',gone:false,ahead:0,behind:0,elsewhere:false}],
  remote:[{name:'origin/main',oid:C,time:1,subject:'远端',default:true,local:true},{name:'origin/topic',oid:D,time:1,subject:'话题',default:false,local:false}],
  tags:[{name:'v1.0',oid:B,time:1,subject:'发布'}],moreTags:false,...extra});
const commits=[{oid:A,parents:[B,C],author:'作者 '+hostile,email:'a@x',time:1,refs:[{kind:'branch',name:'main',head:true},{kind:'tag',name:'v1.0'}],subject:'合并 '+hostile},
  {oid:B,parents:[D],author:'甲',email:'a@x',time:1,refs:[],subject:'第二个'},{oid:C,parents:[D],author:'乙',email:'b@x',time:1,refs:[{kind:'remote',name:'origin/main'}],subject:'旁支'},
  {oid:D,parents:[],author:'甲',email:'a@x',time:1,refs:[],subject:'最初'}];

async function launch(handlers={}) {
  const calls=[], elements=new Map(), asked=[], timers=[];
  const node=key=>{
    if(elements.has(key))return elements.get(key);
    const el={id:key,hidden:false,innerHTML:'',dataset:{},textContent:'',value:'',classList:{toggle(){}},
      style:{setProperty(){}},disabled:false,clientWidth:1100,clientHeight:500,scrollHeight:500,scrollTop:0,isConnected:true,
      append(){},remove(){},addEventListener(){},querySelector:s=>node('selector:'+s),querySelectorAll(){return []},
      before(){},focus(){},select(){},showModal(){this.open=true},close(){this.open=false}};
    elements.set(key,el);
    return el;
  };
  const document=Object.assign(node('document'),{getElementById:node,documentElement:node('html'),body:node('body'),
    createElement(){const item=node(Symbol());item.firstElementChild=node(Symbol());item.lastElementChild=node(Symbol());return item;}});
  const defaults={
    load:()=>({projects:[base],sessions:[{id,base,project:base,agent:'shell',title:'会话'}],folded:[],layout:{}}),
    store:()=>true, list:()=>[], view:()=>true,
    status:()=>({branch:'main',stagedVersion:'s1',files:[{path:'a.txt',staged:true,unstaged:false,kind:'M'}]}),
    diff:()=>'', gitSummary:()=>head, gitBranches:()=>overview(), gitProgress:()=>null,
    gitLog:args=>({commits:args.skip?[]:commits,more:false,skip:args.skip})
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
  const answers={confirm:[],prompt:[]};
  const context={document,window,alert(text){window.alerted=text},
    confirm(text){asked.push(text);return answers.confirm.length?answers.confirm.shift():true},
    prompt(text){asked.push(text);return answers.prompt.length?answers.prompt.shift():null},innerWidth:1280,
    crypto,console,Date,requestAnimationFrame:fn=>fn(),setInterval(fn){timers.push(fn);return timers.length},clearInterval(n){timers[n-1]=null},
    setTimeout(){},clearTimeout(){}};
  const instrumented=source.replace('init().catch(e=>{','window.pending=init().catch(e=>{')
    .replace(/\}\)\(\);\s*$/,'window.test={dispatch,active,workspace,results,search,graph:gitGraph};})();');
  vm.runInNewContext(instrumented,context);
  await window.pending;
  await window.test.dispatch('select:'+id);
  await settle();
  const t={node,window,calls,asked,answers,timers,handlers,dialog:node('dialog'),toast:node('toast'),panel:node('panel'),...window.test,
    ops:()=>calls.map(([op])=>op), last:op=>calls.filter(([name])=>name===op).at(-1)?.[1],
    count:op=>calls.filter(([name])=>name===op).length,
    async act(action){await window.test.dispatch(action);await settle();},
    // The index a row received in its data-act, found by the text it shows.
    find(pattern){const m=(node('gitList').innerHTML+node('panel').innerHTML).match(pattern);assert.ok(m,'no element for '+pattern);return m[1];}};
  return t;
}
const refIndex=(t,name)=>t.workspace(t.active()).g.items.findIndex(item=>item.name===name);

test('the Git tab, the status bar and the command palette lead to the panel',async()=>{
  const t=await launch();
  assert.ok(t.node('tabs').innerHTML.includes('data-act="git"'));
  assert.match(t.node('status').innerHTML,/data-act="gitBranches"[\s\S]*main[\s\S]*↑2[\s\S]*↓1/);
  await t.act('search');
  t.node('query').value='git';
  t.results();
  const palette=t.node('results').innerHTML;
  for (const action of ['gitBranches','gitHistory','gitSync','gitFetch','gitPull','gitPush','gitCommitDlg','gitNewBranch'])
    assert.ok(palette.includes('data-act="'+action+'"'),action);
  await t.act('gitBranches');
  assert.equal(t.workspace(t.active()).tab,'git');
  assert.equal(t.last('gitBranches').project,base);
  const html=t.panel.innerHTML;
  assert.ok(html.includes('本地分支 · 2')&&html.includes('远程分支 · 2')&&html.includes('标签 · 1'));
  assert.ok(html.includes('↑2')&&html.includes('↓1')&&html.includes('→ origin/main'));
  assert.ok(!html.includes('<img'),'names and subjects from the repository are escaped');
  assert.ok(html.includes('feature/&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!html.includes('v1.0'),'tags start folded');
  await t.act('gitFold:tags');
  assert.ok(t.panel.innerHTML.includes('v1.0'));
  // Filtering redraws the list only.
  t.node('gitFilter').value='TOPIC';
  t.node('gitFilter').oninput();
  assert.ok(t.node('gitList').innerHTML.includes('origin/topic')&&!t.node('gitList').innerHTML.includes('origin/main'));
});

test('a detached HEAD and an operation in progress are stated plainly',async()=>{
  const t=await launch({gitBranches:()=>overview({head:{...head,branch:'',detached:true,upstream:'',ahead:null,behind:null},
    state:{name:'cherry-pick',label:'拣选（cherry-pick）'}}),gitAbort:()=>head});
  await t.act('gitBranches');
  assert.ok(t.panel.innerHTML.includes('分离头指针 aaaaaaa'));
  assert.ok(t.panel.innerHTML.includes('拣选（cherry-pick）进行中'));
  t.answers.confirm.push(false);
  await t.act('gitAbort');
  assert.equal(t.count('gitAbort'),0,'declined');
  assert.match(t.asked.at(-1),/中止拣选/);
  await t.act('gitAbort');
  assert.deepEqual(t.last('gitAbort'),{project:base,state:'cherry-pick'});
});

test('a non-repository shows the reason and a retry',async()=>{
  const t=await launch({gitBranches:()=>{throw new Error('请打开 Git 仓库根目录。')},gitSummary:()=>{throw new Error('x')}});
  await t.act('gitBranches');
  assert.ok(t.panel.innerHTML.includes('请打开 Git 仓库根目录。')&&t.panel.innerHTML.includes('data-act="gitRefresh"'));
});

test('switching warns about local changes and never stashes; remote branches become tracking branches',async()=>{
  const t=await launch({gitSummary:()=>({...head,dirty:3}),gitCheckout:()=>({...head,branch:'feature/x'})});
  await t.act('gitBranches');
  await t.act('gitRef:'+refIndex(t,'feature/'+hostile));
  assert.ok(t.dialog.open&&t.dialog.innerHTML.includes('data-act="gitSwitch"')&&t.dialog.innerHTML.includes('data-act="gitDelete"'));
  assert.ok(!t.dialog.innerHTML.includes('<img'));
  t.answers.confirm.push(false);
  await t.act('gitSwitch');
  assert.match(t.asked.at(-1),/3 项未提交的修改[\s\S]*不会自动暂存（stash）或丢弃/);
  assert.equal(t.count('gitCheckout'),0);
  await t.act('gitRef:'+refIndex(t,'feature/'+hostile));
  await t.act('gitSwitch');
  assert.deepEqual(t.last('gitCheckout'),{project:base,target:{kind:'branch',name:'feature/'+hostile}});
  assert.ok(!t.ops().some(op=>/stash/i.test(op)));
  // The current branch offers neither switch nor delete.
  await t.act('gitRef:'+refIndex(t,'main'));
  assert.ok(!t.dialog.innerHTML.includes('gitSwitch')&&!t.dialog.innerHTML.includes('gitDelete'));
  await t.act('gitRef:'+refIndex(t,'origin/topic'));
  assert.ok(t.dialog.innerHTML.includes('检出为本地跟踪分支')&&!t.dialog.innerHTML.includes('gitRename'));
  await t.act('gitTrack');
  assert.deepEqual(t.last('gitCheckout'),{project:base,target:{kind:'remote',name:'origin/topic'}});
});

test('deleting: an unmerged branch shows what would be lost and needs two more confirmations',async()=>{
  const name='feature/'+hostile;
  const t=await launch({gitPreflight:()=>({name,oid:B,unique:4,current:false}),
    gitBranchDelete:args=>args.force?{ok:true,oid:B}:{ok:false,reason:'unmerged',unique:4,oid:B,message:'尚未完全合并 <b>'}});
  await t.act('gitBranches');
  await t.act('gitRef:'+refIndex(t,name));
  t.answers.confirm.push(false);
  await t.act('gitDelete');
  assert.equal(t.count('gitBranchDelete'),0);
  await t.act('gitRef:'+refIndex(t,name));
  await t.act('gitDelete');
  assert.deepEqual(t.last('gitBranchDelete'),{project:base,name},'the first attempt is never forced');
  const html=t.dialog.innerHTML;
  assert.ok(t.dialog.open&&html.includes('只存在于此分支的提交')&&html.includes('4 个')&&html.includes('强制删除（丢弃 4 个提交）'));
  assert.ok(html.includes('尚未完全合并 &lt;b&gt;'));
  t.answers.confirm.push(false);
  await t.act('gitForceDelete');
  assert.equal(t.count('gitBranchDelete'),1,'the second confirmation was declined');
  // The dialog was closed by the declined attempt; a forged action without it does nothing harmful.
  await t.act('gitRef:'+refIndex(t,name));
  await t.act('gitDelete');
  await t.act('gitForceDelete');
  assert.deepEqual(t.last('gitBranchDelete'),{project:base,name,force:true,expect:B});
  assert.match(t.toast.textContent,/已强制删除[\s\S]*git branch /);
});

test('new branch, rename and upstream dialogs keep errors inline',async()=>{
  let fail=true;
  const t=await launch({gitBranchCreate(args){ if(fail) throw new Error('分支名无效。'); return {name:args.name,oid:A}; },
    gitBranchRename:args=>({name:args.to}),gitUpstream:()=>({ref:''})});
  await t.act('gitBranches');
  await t.act('gitNewBranch');
  assert.ok(t.dialog.innerHTML.includes('起点：当前 HEAD（main）'));
  await t.act('gitCreate');
  assert.equal(t.node('gitError').textContent,'请填写分支名。');
  assert.equal(t.count('gitBranchCreate'),0);
  t.node('gitName').value=' -x ';
  await t.act('gitCreate');
  assert.deepEqual(t.last('gitBranchCreate'),{project:base,name:'-x',checkout:true});
  assert.equal(t.node('gitError').textContent,'分支名无效。');
  assert.ok(t.dialog.open,'the dialog stays for a correction');
  fail=false;t.node('gitName').value='topic';t.node('gitSwitchTo').checked=false;
  await t.act('gitCreate');
  assert.deepEqual(t.last('gitBranchCreate'),{project:base,name:'topic',checkout:false});
  assert.ok(!t.dialog.open);
  // From a remote branch: the start point travels as a typed reference, never as free text.
  await t.act('gitRef:'+refIndex(t,'origin/topic'));
  await t.act('gitNewBranch:ref');
  assert.equal(t.node('gitName').value,'topic');
  await t.act('gitCreate');
  assert.deepEqual(t.last('gitBranchCreate').from,{kind:'remote',name:'origin/topic'});
  // Rename asks for the name; set upstream offers only existing remote branches.
  await t.act('gitRef:'+refIndex(t,'main'));
  t.answers.prompt.push(' trunk ');
  await t.act('gitRename');
  assert.deepEqual(t.last('gitBranchRename'),{project:base,name:'main',to:'trunk'});
  await t.act('gitRef:'+refIndex(t,'main'));
  await t.act('gitSetUp');
  assert.ok(t.dialog.innerHTML.includes('value="origin/topic"'));
  t.node('gitUpstream').value='origin/topic';
  await t.act('gitUpApply');
  assert.deepEqual(t.last('gitUpstream'),{project:base,branch:'main',upstream:'origin/topic'});
});

test('history: graph, scopes, filters, paging and a read-only commit view',async()=>{
  const t=await launch({
    gitLog:args=>({commits:args.skip?[commits[3]]:commits.slice(0,3),more:!args.skip,skip:args.skip}),
    gitShow:({oid})=>({oid,parents:[B,C],author:'作者',email:'a@x',time:1700000000,committer:'作者',committerEmail:'a@x',committed:1,
      refs:[{kind:'branch',name:'main',head:true}],message:'标题 '+hostile+'\n\n正文',pushed:false,total:2,
      files:[{kind:'M',path:'src/'+hostile+'.js',add:3,del:1},{kind:'A',path:'bin.dat',add:null,del:null}]}),
    gitShowDiff:({path:file})=>({text:file==='bin.dat'?'diff --git a/bin.dat b/bin.dat\nBinary files differ\n':'diff --git a/x b/x\n@@ -1,2 +1,2 @@\n ctx\n-old '+hostile+'\n+new\n'})
  });
  await t.act('gitHistory');
  assert.deepEqual(t.last('gitLog'),{project:base,skip:0,limit:150});
  let list=t.node('gitList').innerHTML;
  assert.equal((list.match(/class="gitCommit"/g)||[]).length,3);
  assert.equal((list.match(/<svg class="gitGraph"/g)||[]).length,3,'one graph cell per commit');
  assert.ok(list.includes('gitTag branch head')&&list.includes('gitTag tag')&&list.includes('gitTag remote'));
  assert.ok(!list.includes('<img')&&list.includes('合并 &lt;img'));
  assert.ok(list.includes('data-act="gitMore"'));
  // Lanes: the merge opens a second lane, and a parent listed before its child leaves none dangling.
  const lanes=[];
  const draw=(oid,...parents)=>t.graph(lanes,{oid,parents});
  draw('m','p1','p2');
  assert.deepEqual([...lanes],['p1','p2']);
  draw('root');draw('p1','root');
  assert.deepEqual([...lanes],[null,'p2'],'root was already drawn, so lane 0 is free again');
  draw('p2','root');
  assert.deepEqual([...lanes],[]);
  await t.act('gitMore');
  assert.equal(t.last('gitLog').skip,3);
  list=t.node('gitList').innerHTML;
  assert.equal((list.match(/class="gitCommit"/g)||[]).length,4);
  assert.ok(list.includes('已到最早的提交 · 共 4 个'));
  // Scrolling near the end loads the next page only while there is one.
  const before=t.count('gitLog');
  t.node('gitScroll').onscroll();
  assert.equal(t.count('gitLog'),before);
  // Scope and filter are sent as typed values; a filtered list has no graph.
  t.node('gitScope').value='r:origin/topic';t.node('gitBy').value='author';t.node('gitQuery').value=' 甲 ';
  t.node('gitScope').onchange();
  await settle();
  assert.deepEqual(t.last('gitLog'),{project:base,skip:0,limit:150,from:{kind:'remote',name:'origin/topic'},query:'甲',by:'author'});
  assert.ok(!t.node('gitList').innerHTML.includes('gitGraph'));
  t.node('gitScope').value='all';t.node('gitQuery').value='';
  t.node('gitQuery').onchange();
  await settle();
  assert.deepEqual(t.last('gitLog'),{project:base,skip:0,limit:150,all:true});
  // From a branch's menu.
  await t.act('gitBranches');
  await t.act('gitRef:'+refIndex(t,'feature/'+hostile));
  await t.act('gitHist');
  assert.deepEqual(t.last('gitLog').from,{kind:'branch',name:'feature/'+hostile});

  await t.act('gitOpen:0');
  assert.deepEqual(t.last('gitShow'),{project:base,oid:A});
  const html=t.panel.innerHTML;
  assert.ok(html.includes('标题 &lt;img')&&!html.includes('<img'));
  assert.ok(html.includes('相对第一个父提交的改动 · 2')&&html.includes('尚未推送')&&t.node('flowList').innerHTML.includes('二进制'));
  assert.ok(html.includes('data-act="gitParent:1"'));
  const read=t.calls.filter(([op])=>op==='gitShowDiff').map(([,args])=>args);
  assert.deepEqual(read[0],{project:base,oid:A,path:'src/'+hostile+'.js'});
  assert.equal(read.length,2,'the next file is read ahead');
  const files=t.workspace(t.active()).g.detail.flow.items,diff=files[0].el.innerHTML;
  assert.ok(diff.includes('class="line del"')&&diff.includes('class="line add"')&&diff.includes('-old &lt;img'));
  assert.ok(!/data-act="(?!flowFold:)/.test(files.map(item=>item.el.innerHTML).join('')),'the commit diff is read-only: no staging or comment buttons');
  await t.act('diff:1');
  assert.ok(files[1].el.innerHTML.includes('无可展示的文本差异'));
  await t.act('gitParent:1');
  assert.deepEqual(t.last('gitShow'),{project:base,oid:C});
  await t.act('gitBack');
  assert.ok(t.panel.innerHTML.includes('id="gitScope"'));
});

test('revert, cherry-pick and detached checkout are confirmed with what will happen',async()=>{
  const info={oid:B,parents:[D],author:'甲',email:'a@x',time:1,committer:'甲',refs:[],message:'第二个\n\n正文',pushed:true,total:0,files:[]};
  const t=await launch({gitShow:()=>info,gitPreflight:()=>({oid:B,merge:true,head:A,branch:'main',detached:false,dirty:2}),
    gitRevert:()=>({ok:true,oid:C}),gitCheckout:()=>({...head,branch:'',detached:true,oid:B}),
    gitCherryPick:()=>({ok:false,reason:'stopped',state:{name:'cherry-pick',label:'拣选（cherry-pick）'},message:'冲突 <x>'})});
  await t.act('gitHistory');
  await t.act('gitOpen:1');
  await t.act('gitActs');
  const menu=t.dialog.innerHTML;
  for (const action of ['gitCopy','gitNewBranch:ref','gitDetach','gitRevert','gitPick','gitResetOpen']) assert.ok(menu.includes('data-act="'+action+'"'),action);
  t.answers.confirm.push(false);
  await t.act('gitRevert');
  assert.match(t.asked.at(-1),/还原提交 bbbbbbb「第二个」[\s\S]*反向提交[\s\S]*合并提交[\s\S]*2 项未提交的修改/);
  assert.equal(t.count('gitRevert'),0);
  await t.act('gitActs');await t.act('gitRevert');
  assert.deepEqual(t.last('gitRevert'),{project:base,oid:B,expectHead:A});
  await t.act('gitActs');await t.act('gitPick');
  assert.deepEqual(t.last('gitCherryPick'),{project:base,oid:B,expectHead:A});
  assert.ok(t.dialog.open&&t.dialog.innerHTML.includes('冲突 &lt;x&gt;')&&t.dialog.innerHTML.includes('data-act="gitAbort"'));
  await t.act('dismiss');
  await t.act('gitActs');
  t.answers.confirm.push(false);
  await t.act('gitDetach');
  assert.match(t.asked.at(-1),/分离头指针[\s\S]*不属于任何分支/);
  assert.equal(t.count('gitCheckout'),0);
  await t.act('gitActs');await t.act('gitDetach');
  assert.deepEqual(t.last('gitCheckout'),{project:base,target:{kind:'oid',name:B},detach:true});
  await t.act('gitActs');await t.act('gitNewBranch:ref');
  t.node('gitName').value='from-commit';
  t.handlers.gitBranchCreate=()=>({name:'from-commit',oid:B});
  await t.act('gitCreate');
  assert.deepEqual(t.last('gitBranchCreate').from,{kind:'oid',name:B});
});

test('reset: soft and mixed are one click; hard lists what is discarded and needs the branch name typed',async()=>{
  const info={oid:D,parents:[],author:'甲',email:'a@x',time:1,committer:'甲',refs:[],message:'最初',pushed:true,total:0,files:[]};
  const plan={oid:D,head:A,branch:'main',detached:false,dropped:3,dirty:['src/a.js','b <i>.txt'],dirtyTotal:2};
  let checkpoint='absent';
  const t=await launch({gitShow:()=>info,gitPreflight:()=>plan,gitReset:args=>({ok:true,previous:A,oid:D,backup:args.mode==='hard'?C:''}),
    checkpoint(){ if(checkpoint==='absent') throw new Error('不支持的操作。'); if(checkpoint==='broken') throw new Error('磁盘已满'); return true; }});
  await t.act('gitHistory');await t.act('gitOpen:3');await t.act('gitActs');await t.act('gitResetOpen');
  assert.deepEqual(t.last('gitPreflight'),{project:base,action:'reset',oid:D});
  let html=t.dialog.innerHTML;
  assert.ok(html.includes('不再属于该分支的提交')&&html.includes('3 个')&&!html.includes('id="gitConfirm"'));
  await t.act('gitResetGo');
  assert.deepEqual(t.last('gitReset'),{project:base,oid:D,mode:'mixed',expectHead:A});
  assert.equal(t.count('checkpoint'),0,'only a hard reset asks for a checkpoint');

  await t.act('gitActs');await t.act('gitResetOpen');await t.act('gitResetMode:hard');
  html=t.dialog.innerHTML;
  assert.ok(t.dialog.open&&html.includes('以下 2 个文件的未提交修改将被丢弃')&&html.includes('b &lt;i&gt;.txt')&&html.includes('id="gitConfirm"'));
  assert.ok(html.includes('refs/agentterm/reset-backup'));
  const sent=t.count('gitReset');
  await t.act('gitResetGo');
  assert.equal(t.node('gitError').textContent,'输入的名称不一致。');
  t.node('gitConfirm').value='master';
  await t.act('gitResetGo');
  assert.equal(t.count('gitReset'),sent,'nothing is sent until the name matches');
  t.node('gitConfirm').value='main';
  await t.act('gitResetGo');
  assert.deepEqual(t.last('gitReset'),{project:base,oid:D,mode:'hard',expectHead:A,confirm:'hard:'+D});
  assert.match(t.toast.textContent,/已重置到 ddddddd[\s\S]*git stash apply c{40}/);
  // The optional checkpoint: used when the feature exists, and a failure asks first.
  assert.deepEqual(t.last('checkpoint'),{project:base,id,session:id,reason:'reset --hard'});
  checkpoint='works';
  await t.act('gitActs');await t.act('gitResetOpen');await t.act('gitResetMode:hard');
  t.node('gitConfirm').value='main';
  await t.act('gitResetGo');
  assert.equal(t.count('gitReset'),sent+2);
  checkpoint='broken';
  await t.act('gitActs');await t.act('gitResetOpen');await t.act('gitResetMode:hard');
  t.node('gitConfirm').value='main';t.answers.confirm.push(false);
  await t.act('gitResetGo');
  assert.match(t.asked.at(-1),/无法创建检查点：磁盘已满/);
  assert.equal(t.count('gitReset'),sent+2,'declined after the checkpoint failed');
});

test('commit dialog: multi-line message, identity, amend warning, stale index and push afterwards',async()=>{
  const pre=(extra={})=>({identity:{name:'甲',email:'a@x',configured:true,usable:true},help:'尚未配置提交身份。\ngit config',head,stagedVersion:'v1',
    staged:['a.txt','dir/<b>.txt'],last:{oid:B,message:'上一个标题\n\n上一个正文',pushed:true,merge:false},...extra});
  let current=pre(), fail='';
  const t=await launch({gitPreflight:args=>args.action==='push'?{branch:'main',remote:'origin',to:'main',remotes:['origin'],upstream:'origin/main',setUpstream:false,tracking:C,ahead:1,behind:0,protected:true}:current,
    gitCommit(){ if(fail) throw new Error(fail); return {oid:D}; },gitPush:()=>({ok:true,message:'推送完成。',output:'',head})});
  await t.act('review');
  t.workspace(t.active()).commit='草稿标题';
  await t.act('gitCommitDlg');
  let html=t.dialog.innerHTML;
  assert.ok(html.includes('已暂存 2 个文件')&&html.includes('dir/&lt;b&gt;.txt')&&html.includes('提交身份：甲 &lt;a@x&gt;'));
  assert.equal(t.node('gitTitle').value,'草稿标题','the review panel draft is carried over');
  t.node('gitTitle').value='';
  await t.act('gitCommitGo');
  assert.equal(t.node('gitError').textContent,'请填写标题。');
  t.node('gitTitle').value=' 标题 ';t.node('gitBodyText').value='第一行\n第二行\n\n';
  fail='分支、HEAD 或暂存区已变化，请重新核对。';current=pre({stagedVersion:'v2',staged:['only.txt']});
  await t.act('gitCommitGo');
  assert.deepEqual(t.last('gitCommit'),{project:base,message:'标题\n\n第一行\n第二行',stagedVersion:'v1',amend:false});
  assert.ok(t.dialog.open);
  assert.equal(t.node('gitStagedList').innerHTML,'only.txt');
  assert.match(t.node('gitError').textContent,/已更新为最新的暂存文件/);
  fail='';
  await t.act('gitCommitGo');
  assert.equal(t.last('gitCommit').stagedVersion,'v2');
  assert.ok(!t.dialog.open);
  assert.equal(t.count('gitPush'),0);

  // Amend a pushed commit: the message is prefilled, a warning appears and consent is explicit.
  current=pre({staged:[]});
  await t.act('gitCommitDlg');
  t.node('gitTitle').value='';
  await t.act('gitCommitGo');
  t.node('gitTitle').value='x';
  await t.act('gitCommitGo');
  assert.equal(t.node('gitError').textContent,'没有已暂存的文件。');
  t.node('gitTitle').value='';t.node('gitAmend').checked=true;t.node('gitAmend').onchange();
  assert.equal(t.node('gitTitle').value,'上一个标题');
  assert.equal(t.node('gitBodyText').value,'上一个正文');
  assert.equal(t.node('gitAmendNote').hidden,false);
  const sent=t.count('gitCommit');
  t.answers.confirm.push(false);
  await t.act('gitCommitGo');
  assert.match(t.asked.at(-1),/已经推送到远端[\s\S]*强制推送/);
  assert.equal(t.count('gitCommit'),sent);
  t.node('gitThenPush').checked=true;
  await t.act('gitCommitGo');
  assert.deepEqual(t.last('gitCommit'),{project:base,message:'上一个标题\n\n上一个正文',stagedVersion:'v1',amend:true,allowPushed:true});
  assert.deepEqual(t.last('gitPush'),{project:base,branch:'main'},'a plain push follows; force is never implied');

  // No identity: instructions, and nothing is sent.
  current=pre({identity:{name:'',email:'',configured:false,usable:false}});
  t.node('gitAmend').checked=false;t.node('gitThenPush').checked=false;
  await t.act('gitCommitDlg');
  assert.ok(t.dialog.innerHTML.includes('尚未配置提交身份。<br>git config'));
  t.node('gitTitle').value='x';
  const count=t.count('gitCommit');
  await t.act('gitCommitGo');
  assert.equal(t.count('gitCommit'),count);
  assert.match(t.node('gitError').textContent,/尚未配置提交身份/);
});

test('push: the first push confirms remote and name; force needs the typed name and, for a default branch, one more tick',async()=>{
  let plan={branch:'topic',oid:A,remote:'origin',to:'topic',remotes:['origin','fork'],upstream:'',setUpstream:true,tracking:'',ahead:null,behind:null,protected:false};
  const t=await launch({gitPreflight:()=>plan,gitPush:()=>({ok:true,message:'推送完成。',output:'',head})});
  await t.act('gitSync');
  await t.act('gitPush');
  assert.equal(t.count('gitPush'),0,'nothing is pushed before the target is confirmed');
  assert.ok(t.dialog.open&&t.dialog.innerHTML.includes('还没有上游')&&t.dialog.innerHTML.includes('value="fork"'));
  assert.equal(t.node('gitTo').value,'topic');
  t.node('gitRemote').value='fork';t.node('gitTo').value=' feature/topic ';
  await t.act('gitPushGo');
  assert.deepEqual(t.last('gitPush'),{project:base,branch:'topic',remote:'fork',to:'feature/topic',setUpstream:true});
  // Force: not offered when there is nothing to overwrite.
  await t.act('gitForce');
  assert.match(t.toast.textContent,/不需要强制/);
  assert.ok(!t.dialog.open);
  plan={...plan,branch:'main',to:'main',upstream:'origin/main',setUpstream:false,tracking:C,ahead:1,behind:2,protected:true};
  await t.act('gitForce');
  const html=t.dialog.innerHTML;
  assert.ok(html.includes('将从远端分支消失的提交')&&html.includes('2 个')&&html.includes('--force-with-lease')&&html.includes('id="gitProtected"'));
  const sent=t.count('gitPush');
  t.node('gitConfirm').value='main';
  await t.act('gitForceGo');
  assert.equal(t.node('gitError').textContent,'输入的名称不一致。');
  t.node('gitConfirm').value='origin/main';
  await t.act('gitForceGo');
  assert.equal(t.node('gitError').textContent,'请勾选对默认分支的确认。');
  assert.equal(t.count('gitPush'),sent);
  t.node('gitProtected').checked=true;
  await t.act('gitForceGo');
  assert.deepEqual(t.last('gitPush'),{project:base,branch:'main',remote:'origin',to:'main',force:true,confirm:'origin/main',expect:C,confirmProtected:true});
});

test('pull: fast-forward by default; a diverged branch offers rebase or merge; conflicts offer abort',async()=>{
  const outcomes=[{ok:false,reason:'diverged',message:'无法快进',output:''},{ok:true,message:'拉取并变基完成。',output:'',head},
    {ok:false,reason:'stopped',state:{name:'merge',label:'合并'},message:'冲突',output:''},{ok:true,message:'拉取完成。',output:'',head}];
  const t=await launch({gitPull:()=>outcomes.shift()});
  await t.act('review');
  assert.match(t.node('reviewTop').innerHTML,/data-act="gitPull"[\s\S]*data-act="gitPush"[\s\S]*data-act="gitCommitDlg"/,'the review branch row has sync buttons');
  assert.match(t.node('reviewTop').innerHTML,/id="gitRowInfo"[^>]*>[^\n]*↑2[^\n]*↓1/,'ahead and behind next to the branch name');
  await t.act('gitPull');
  assert.deepEqual(t.last('gitPull'),{project:base,mode:'ff'});
  assert.ok(t.dialog.open&&t.dialog.innerHTML.includes('data-act="gitPull:rebase"')&&t.dialog.innerHTML.includes('data-act="gitPull:merge"'));
  await t.act('gitPull:rebase');
  assert.deepEqual(t.last('gitPull'),{project:base,mode:'rebase'});
  assert.match(t.toast.textContent,/拉取并变基完成/);
  await t.act('gitPull:merge');
  assert.deepEqual(t.last('gitPull'),{project:base,mode:'merge'});
  assert.ok(t.dialog.open&&t.dialog.innerHTML.includes('data-act="gitAbort"'));
  await t.act('gitPull:bogus');
  assert.deepEqual(t.last('gitPull'),{project:base,mode:'ff'});
});

test('a running sync is visible, polls progress, can be cancelled and blocks a second one',async()=>{
  let finish;
  const t=await launch({gitFetch:()=>new Promise(resolve=>{finish=resolve}),gitCancel:()=>true,
    gitProgress:()=>({op:'gitFetch',label:'获取',seconds:3,line:'Receiving objects: 40% <b>'})});
  await t.act('gitSync');
  t.node('gitPrune').checked=true;t.node('gitPrune').onchange();
  const pending=t.dispatch('gitFetch');
  await settle();
  assert.deepEqual(t.last('gitFetch'),{project:base,prune:true});
  assert.ok(t.panel.innerHTML.includes('id="gitRun"')&&t.panel.innerHTML.includes('正在获取')&&t.panel.innerHTML.includes('data-act="gitCancel"'));
  assert.ok(t.node('status').innerHTML.includes('获取中…'));
  t.timers.filter(Boolean).at(-1)();
  await settle();
  assert.ok(t.node('gitRun').innerHTML.includes('Receiving objects: 40% &lt;b&gt;'));
  await t.act('gitPull');
  assert.equal(t.count('gitPull'),0);
  assert.match(t.toast.textContent,/正在获取，请等待完成或先取消/);
  await t.act('gitCancel');
  assert.deepEqual(t.last('gitCancel'),{project:base});
  finish({ok:false,reason:'cancelled',message:'获取已取消。',output:''});
  await pending;await settle();
  assert.ok(!t.panel.innerHTML.includes('id="gitRun"'));
  assert.ok(t.panel.innerHTML.includes('最近一次获取 · 未完成')&&t.panel.innerHTML.includes('获取已取消。'));
  assert.ok(!t.node('status').innerHTML.includes('获取中'));
  // A failure with an authentication hint is shown, escaped, with Git's own output.
  t.handlers.gitFetch=()=>({ok:false,reason:'auth',message:'需要交互式认证',output:"fatal: could not read Username for 'https://***@host' <x>"});
  await t.act('gitFetch');
  assert.ok(t.panel.innerHTML.includes('需要交互式认证')&&t.panel.innerHTML.includes('&lt;x&gt;'));
  // Remotes are listed with masked addresses, and the policy is stated.
  assert.ok(t.panel.innerHTML.includes('https://alice:***@example.com/r.git')&&t.panel.innerHTML.includes('不保存、不读取也不传递凭证'));
});
