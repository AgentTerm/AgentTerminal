'use strict';
// Session state wording, the inbox, session and project menus, ordering, archive
// and the path bar. DOM and IPC are doubles: no PTY, no Git, no Finder window.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname,'../Web/app.js'),'utf8');
const settle = async () => { for (let i=0;i<8;i++) await new Promise(resolve=>setImmediate(resolve)); };

const base='/tmp/项目 一', other='/tmp/second', tree='/data/Worktrees/11111111-1111-4111-8111-111111111111';
const id=n=>String(n).repeat(8)+'-'+String(n).repeat(4)+'-4'+String(n).repeat(3)+'-8'+String(n).repeat(3)+'-'+String(n).repeat(12);
const make=(n,agent='shell',title='会话'+n,extra={})=>({id:id(n),base,project:base,agent,title,...extra});
const hook=(state,extra={})=>({agent:'claude',state,unread:false,turn:0,tool:'',source:'hook',since:0,...extra});

async function launch(saved,handlers={}) {
  const calls=[], elements=new Map();
  const node=key=>{
    if (elements.has(key)) return elements.get(key);
    const listeners={};
    const el={id:key,hidden:false,innerHTML:'',dataset:{},textContent:'',value:'',classList:{toggle(){},add(){},remove(){}},
      style:{setProperty(){}},disabled:false,clientWidth:1100,scrollTop:0,isConnected:true,
      append(){},remove(){},
      addEventListener(name,fn){(listeners[name] ||= []).push(fn);},
      fire(name,event={}){for (const fn of (listeners[name] || []).splice(0)) fn(event);},
      querySelector:s=>node('selector:'+s),querySelectorAll(){return [];},focus(){},
      showModal(){this.open=true;},
      // Like the real element: closing is reported asynchronously, and only when it was open.
      close(){if (!this.open) return;this.open=false;setImmediate(()=>this.fire('close'));}};
    elements.set(key,el);
    return el;
  };
  const document=Object.assign(node('document'),{getElementById:node,documentElement:node('html'),
    createElement(){const item=node(Symbol());item.firstElementChild=node(Symbol());item.lastElementChild=node(Symbol());return item;}});
  const defaults={
    load:()=>saved, store:()=>true, terminate:()=>true, list:()=>[], view:()=>true, reveal:()=>true,
    status:()=>({branch:'main',files:[]}), diff:()=>''
  };
  const window=Object.assign(node('window'),{
    confirms:[], answer:true, typed:null, copied:[],
    async api(op,args={}) {
      calls.push([op,structuredClone(args)]);
      const handler=handlers[op] || defaults[op];
      if (!handler) throw new Error('unexpected operation '+op);
      return handler(args);
    },
    agentTermPrompt:async()=>window.typed,
    agentTermCopy:text=>{window.copied.push(text);},
    mountTerminal(){return {focus(){},dispose(){},fit(){},write(){}};}
  });
  const context={document,window,alert(text){window.alerted=text;},
    confirm(text){window.confirms.push(text);return window.answer;},prompt:()=>null,innerWidth:1280,
    crypto,console,requestAnimationFrame:fn=>fn(),setInterval(){},setTimeout(){},clearTimeout(){}};
  const instrumented=source.replace('init().catch(e=>{','window.pending=init().catch(e=>{')
    .replace(/\}\)\(\);\s*$/,`window.test={dispatch,run,active,running,phase,phases,tip,span,inbox,waiting,sessionItems,projectItems,
      sortItems,crumbs,trail,reorder,ordered,pop,jobs,all:()=>sessions,projects:()=>projects,pair:()=>pair,now:()=>current,
      layout:()=>layout};})();`);
  vm.runInNewContext(instrumented,context);
  await window.pending;
  const ops=()=>calls.map(([op])=>op);
  const last=op=>calls.filter(([name])=>name===op).at(-1)?.[1];
  const html=name=>node(name).innerHTML;
  // Order in which the given names appear as sidebar labels.
  const spot=name=>html('projects').indexOf('grow">'+name);
  const flat=name=>html('projects').indexOf('"clip">'+name);
  const order=(...names)=>names.filter(n=>spot(n)>=0).sort((a,b)=>spot(a)-spot(b));
  const groups=(...names)=>names.filter(n=>flat(n)>=0).sort((a,b)=>flat(a)-flat(b));
  return {node,window,calls,ops,last,html,order,groups,spot,dialog:node('dialog'),toast:node('toast'),
    push:(...args)=>window.agentTermStatus(...args),...window.test};
}
const acts=items=>Array.from(items).filter(Boolean).map(item=>item[0].split(':')[0]);
const find=(items,key)=>items.find(item=>item&&item[0].startsWith(key));

test('state table: every state has a name, a meaning and its own icon; only four need the user',async()=>{
  const t=await launch({projects:[],sessions:[]});
  const entries=Object.entries(t.phases);
  assert.deepEqual(entries.filter(([,def])=>def.need).map(([key])=>key).sort(),['approval','attention','done','failed']);
  assert.equal(new Set(entries.map(([,def])=>def.icon)).size,entries.length,'no two states share an icon shape');
  assert.equal(new Set(entries.map(([,def])=>def.label)).size,entries.length);
  for (const [key,def] of entries) {
    assert.ok(def.label&&def.mean.length>8&&def.who,key);
    assert.equal(!!def.badge,!!def.need,'states that need the user carry a text badge: '+key);
  }
});

test('state mapping: Claude Code with hooks, fallback assistants, Shell and unknown input',async()=>{
  const list=[make(1,'claude'),make(2,'codex'),make(3,'shell'),make(4,'grok'),make(5,'gemini')];
  const t=await launch({projects:[base],sessions:list});
  const at=n=>{const p=t.phase(t.all()[n-1]);return [p.key,p.label,p.need];};
  for (let n=1;n<=5;n++) assert.deepEqual(at(n),['off','未运行',false]);
  assert.match(t.phase(t.all()[0]).hint,/点击重连或启动/);

  t.push(id(1),hook('approval',{tool:'Bash'}));
  assert.deepEqual(at(1),['approval','待审批',true]);
  assert.match(t.phase(t.all()[0]).hint,/等待你的审批：Bash。.*进程在后台/);
  t.push(id(1),hook('working'));
  assert.deepEqual(at(1),['working','运行中',false]);
  t.push(id(1),hook('input',{unread:true,turn:1}));
  assert.deepEqual(at(1),['done','已完成 · 未读',true]);
  t.push(id(1),hook('input',{turn:1}));
  assert.deepEqual(at(1),['read','已完成 · 已读',false]);
  t.push(id(1),hook('input'));
  assert.deepEqual(at(1),['ready','空闲',false]);
  // A Claude Code process that has not reported through hooks yet is only known to be alive.
  t.push(id(1),{agent:'claude',state:'',unread:false,turn:0,tool:'',source:''});
  assert.deepEqual(at(1),['idle','后台',false]);
  assert.match(t.phase(t.all()[0]).hint,/尚未收到助手状态/);

  for (const n of [2,4,5]) {
    t.push(id(n),{agent:'x',state:'attention',unread:true,turn:1,tool:'',source:'osc'});
    assert.deepEqual(at(n),['attention','有通知',true]);
    assert.match(t.phase(t.all()[n-1]).hint,/不上报细节/);
    // "working" without hooks is inferred from a keypress, so it is not shown as working.
    t.push(id(n),{agent:'x',state:'working',unread:false,turn:1,tool:'',source:'osc'});
    assert.deepEqual(at(n),['idle','后台',false]);
    assert.match(t.phase(t.all()[n-1]).hint,/推断/);
    t.push(id(n),{agent:'x',state:'',unread:false,turn:0,tool:'',source:''});
    assert.match(t.phase(t.all()[n-1]).hint,/不上报工作状态，无法判断是忙还是闲/);
  }
  // Shell never shows assistant states, whatever arrives.
  t.push(id(3),{agent:'shell',state:'approval',unread:true,turn:3,tool:'Bash',source:'hook'});
  assert.deepEqual(at(3),['idle','后台',false]);
  assert.match(t.phase(t.all()[2]).hint,/Shell 在运行/);
  // Unknown or malformed states fall back to "alive", never to something that asks for action.
  t.push(id(2),{state:'surprise',unread:'yes',source:'hook'});
  assert.deepEqual(at(2),['idle','后台',false]);
  t.push(id(2),'nonsense');
  assert.deepEqual(at(2),['off','未运行',false]);
  t.push(id(2),null);
  assert.deepEqual(at(2),['off','未运行',false]);

  await t.dispatch('select:'+id(3));
  assert.deepEqual(at(3),['online','在线',false]);
  // Exit: a Shell is never "failed"; an assistant with an error code is, until it has been looked at.
  t.running.get(id(3)).code=1;
  assert.deepEqual(at(3),['exit','已退出',false]);
  await t.dispatch('select:'+id(4));
  t.push(id(4),null);
  t.running.get(id(4)).code=0;
  assert.deepEqual(at(4),['exit','已退出',false]);
  t.running.get(id(4)).code=-1;
  assert.match(t.phase(t.all()[3]).hint,/连接已中断/);
  await t.dispatch('select:'+id(5));
  await t.dispatch('select:'+id(3));
  t.running.get(id(5)).code=2;
  assert.deepEqual(at(5),['failed','异常退出',true]);
  t.push(id(1),null);
  assert.match(t.html('toolbar'),/1 个会话等待处理/);
  await t.dispatch('select:'+id(5));
  assert.deepEqual(at(5),['failed','异常退出',false],'seen once, it stops asking');
  assert.ok(!t.html('toolbar').includes('等待处理'));
  assert.deepEqual(t.ops().filter(op=>op==='terminate'),[],'nothing here stops a process');
});

test('sidebar and pane show icon, badge, meaning and duration; text is escaped',async()=>{
  const t=await launch({projects:[base],sessions:[make(1,'claude','<b>甲</b>'),make(2,'codex')]});
  t.push(id(1),hook('approval',{tool:'"><img>',since:Date.now()-5*60000-500}));
  t.push(id(2),{agent:'codex',state:'',unread:false,turn:0,tool:'',source:'',since:Date.now()-3*3600000-60500});
  const side=t.html('projects');
  assert.ok(!side.includes('<img>')&&!side.includes('<b>甲'),'state and title text is escaped');
  assert.match(side,/class="state s-approval"[^>]*><svg[^>]*><path d="M12 2l8 3[^"]*"\/><\/svg><b>待审批<\/b>/);
  assert.match(side,/title="&lt;b&gt;甲&lt;\/b&gt; · 待审批：等待你的审批[^"]*（已等待 5 分钟） · 右键或 ⋯ 管理"/);
  assert.match(side,/后台：进程在运行。此助手不上报工作状态[^"]*（已持续 3 小时 1 分钟）/);
  assert.match(side,/data-act="sessionMenu:11111111/,'a visible menu button next to every session');
  assert.match(side,/data-act="projectMenu:0"/);
  await t.dispatch('select:'+id(1));
  const head=t.running.get(id(1)).head.innerHTML;
  assert.match(head,/tag state s-approval" title="待审批：[^"]*已等待 5 分钟[^"]*">.*待审批/);
  assert.match(head,/data-act="sessionMenu:11111111/);
  assert.match(t.html('status'),/state s-approval" title="待审批：[^"]*">.*待审批/);
  // Without a time from the worker the duration counts from when this window saw the change.
  t.push(id(1),hook('working'));
  assert.match(t.tip(t.phase(t.all()[0])),/运行中：助手正在执行任务，不需要你操作。（已持续 不到 1 分钟）/);
  assert.equal(t.span(0),'不到 1 分钟');
  assert.equal(t.span(59*60000),'59 分钟');
  assert.equal(t.span(60*60000),'1 小时');
  assert.equal(t.span(26*3600000+5*60000),'1 天 2 小时');
  assert.equal(t.span(-5),'不到 1 分钟');
});

test('a state whose start nobody recorded is shown as "at least", not as exact',async()=>{
  const old={...make(1,'codex'),created:1};
  const t=await launch({projects:[base],sessions:[old]});
  assert.ok(!t.tip(t.phase(t.all()[0])).includes('已持续'),'"not running" seen at startup has no duration at all');
  const fresh=await launch({projects:[base],sessions:[]});
  // A worker from an earlier version reports no start time, and this is the first thing the window learns.
  fresh.all().push(old);
  fresh.push(old.id,{agent:'codex',state:'attention',unread:true,turn:1,tool:'',source:'osc'});
  assert.match(fresh.tip(fresh.phase(old)),/（已等待 至少 不到 1 分钟）/);
  fresh.push(old.id,{agent:'codex',state:'',unread:false,turn:1,tool:'',source:'osc'});
  assert.match(fresh.tip(fresh.phase(old)),/（已持续 不到 1 分钟）/,'a change this window watched is exact');
});

test('inbox: lists what needs the user, longest wait first, with the reason, and jumps there',async()=>{
  const list=[make(1,'claude','甲'),make(2,'codex','乙'),make(3,'claude','丙'),make(4,'shell','丁'),make(5,'claude','<i>戊</i>')];
  const t=await launch({projects:[base],sessions:list});
  const now=Date.now()-500;
  t.push(id(1),hook('input',{unread:true,turn:1,since:now-2*60000}));
  t.push(id(2),{agent:'codex',state:'attention',unread:true,turn:1,tool:'',source:'osc',since:now-40*60000});
  t.push(id(3),hook('working',{since:now-90*60000}));
  t.push(id(4),{agent:'shell',state:'',unread:false,turn:0,tool:'',source:'',since:now-900*60000});
  t.push(id(5),hook('approval',{tool:'Edit',since:now-10*60000}));
  assert.deepEqual(t.inbox().map(entry=>entry.s.title),['乙','<i>戊</i>','甲']);
  assert.match(t.html('toolbar'),/class="pending" data-act="inbox" data-n="3"[^>]*>.*3 个会话等待处理/);
  assert.match(t.html('navEnd'),/data-act="inbox"[^>]*>.*等待处理<span class="badge end">3<\/span>/);
  await t.dispatch('inbox');
  const html=t.dialog.innerHTML;
  assert.ok(t.dialog.open&&html.includes('等待处理 · 3'));
  assert.ok(html.indexOf('>乙')<html.indexOf('&lt;i&gt;戊')&&html.indexOf('&lt;i&gt;戊')<html.indexOf('>甲'));
  assert.ok(!html.includes('<i>戊')&&!html.includes('>丙')&&!html.includes('>丁'));
  assert.match(html,/等待你的审批：Edit/);
  assert.match(html,/有通知<\/b><\/span><small>40 分钟/);
  assert.match(html,/data-act="legend"/);
  await t.dispatch('select:'+id(5));
  assert.ok(!t.dialog.open);
  assert.equal(t.active().title,'<i>戊</i>');
  // Archived sessions that still need the user stay reachable.
  t.all()[1].archived=true;
  assert.equal(t.inbox().length,3);
  for (const n of [1,2,5]) t.push(id(n),hook('working'));
  await t.dispatch('inbox');
  assert.match(t.dialog.innerHTML,/没有需要你处理的会话/);
  await t.dispatch('legend');
  for (const def of Object.values(t.phases)) assert.ok(t.dialog.innerHTML.includes(def.label)&&t.dialog.innerHTML.includes(def.mean));
  assert.ok(t.dialog.innerHTML.indexOf('需要你处理')<t.dialog.innerHTML.indexOf('不需要你处理'));
  await t.dispatch('help');
  assert.ok(t.dialog.innerHTML.includes('已完成 · 未读')&&t.dialog.innerHTML.includes('⋯'));
});

test('session menu: same items for the button and the right click, enabled by state',async()=>{
  const t=await launch({projects:[base],sessions:[make(1,'claude','甲'),make(2,'shell','乙'),{...make(3,'shell','树'),project:tree}]});
  const [a,b]=t.all();
  let items=t.sessionItems(a);
  assert.deepEqual(acts(items),['select','pairWith','rename','pinSession','duplicateSession','moveUp','moveDown','startSession',
    'archiveSession','revealSession','copySessionPath','sessionInfo','close']);
  assert.equal(find(items,'select')[1],'打开会话（启动进程）');
  assert.ok(find(items,'pairWith')[4],'split needs a session on screen first');
  assert.ok(find(items,'moveUp')[4]&&!find(items,'moveDown')[4]);
  assert.equal(find(items,'startSession')[1],'启动');
  assert.equal(find(items,'close')[3],'red');
  // The visible button and the context menu both render sessionItems through the same popup.
  await t.dispatch('sessionMenu:'+a.id,{});
  assert.ok(!t.pop.hidden);
  for (const item of items.filter(Boolean)) assert.ok(t.pop.innerHTML.includes('data-act="'+item[0]+'"'));
  assert.match(t.pop.innerHTML,/role="menu" aria-label="甲"/);
  assert.match(t.pop.innerHTML,/role="menuitem" class="item " data-act="pairWith:[^"]*" disabled title="先打开一个会话/);
  assert.ok(source.includes('popup(target.title,sessionItems(target),at)'),'the right click uses the same builder');

  await t.dispatch('select:'+a.id);
  items=t.sessionItems(a);
  assert.equal(find(items,'select')[4],'此会话已经显示在主区');
  assert.equal(find(items,'stopSession')[1],'停止进程，保留会话');
  assert.ok(!find(items,'startSession'));
  assert.ok(!find(t.sessionItems(b),'pairWith')[4]);
  t.push(b.id,{agent:'shell',state:'',unread:false,turn:0,tool:'',source:''});
  assert.equal(find(t.sessionItems(b),'select')[1],'切换到会话');
  assert.ok(find(t.sessionItems(b),'stopSession'),'a background process can be stopped too');
  t.running.get(a.id).code=0;
  assert.equal(find(t.sessionItems(a),'startSession')[1],'重新启动');
  // Unknown ids and stale menus do nothing.
  await t.dispatch('pinSession:nope');
  await t.dispatch('stopSession:nope');
  await t.dispatch('projectMenu:9');
  assert.ok(!t.ops().includes('terminate'));
});

test('session actions: pin, duplicate, split, stop but keep, restart, info, reveal and copy',async()=>{
  const t=await launch({projects:[base],sessions:[make(1,'claude','甲'),make(2,'shell','乙'),{...make(3,'shell','<树>'),project:tree}]},
    {treeStatus:()=>({path:tree})});
  const [a,b,c]=t.all();
  await t.dispatch('pinSession:'+b.id);
  assert.equal(b.pinned,true);
  assert.deepEqual(t.order('甲','乙'),['乙','甲'],'pinned sessions come first');
  assert.equal(t.last('store').state.sessions.find(s=>s.id===b.id).pinned,true);
  await t.dispatch('pinSession:'+b.id);
  assert.deepEqual(t.order('甲','乙'),['甲','乙']);

  await t.dispatch('duplicateSession:'+a.id);
  assert.equal(t.all().length,4);
  const copy=t.all()[1];
  assert.deepEqual([copy.title,copy.agent,copy.project,copy.base],['甲 副本','claude',base,base]);
  assert.ok(copy.id!==a.id&&copy.created>0&&t.active()===copy,'the copy is a new session and opens');
  assert.ok(!t.ops().includes('treeStatus'));
  await t.dispatch('duplicateSession:'+c.id);
  assert.deepEqual(t.last('treeStatus'),{project:base,tree},'a worktree must still exist before it is shared');
  assert.equal(t.active().project,tree);
  const gone=await launch({projects:[base],sessions:[{...make(3,'shell','树'),project:tree}]},{treeStatus:()=>{throw new Error('工作树不存在');}});
  await assert.rejects(gone.dispatch('duplicateSession:'+id(3)),/工作树不存在/);
  assert.equal(gone.all().length,1);

  await t.dispatch('select:'+a.id);
  await t.dispatch('pairWith:'+b.id);
  assert.deepEqual([t.now(),t.pair()],[a.id,b.id]);
  await t.dispatch('pairWith:'+b.id);
  assert.match(t.toast.textContent,/已经显示在主区/);

  // Stop keeps the record. Declining the confirmation changes nothing.
  t.window.answer=false;
  await t.dispatch('stopSession:'+a.id);
  assert.ok(!t.ops().includes('terminate')&&t.running.has(a.id));
  assert.match(t.window.confirms.at(-1),/停止「甲」的进程？[\s\S]*会话保留在列表中[\s\S]*不会删除本地文件/);
  t.window.answer=true;
  await t.dispatch('stopSession:'+a.id);
  assert.deepEqual(t.last('terminate'),{id:a.id});
  assert.ok(t.all().includes(a)&&!t.running.has(a.id),'the session stays, its terminal view is gone');
  assert.deepEqual([t.now(),t.pair()],[b.id,''],'the other half of the split takes over');
  assert.equal(t.phase(a).key,'off');
  const failing=await launch({projects:[base],sessions:[make(1)]},{terminate:()=>{throw new Error('stop failed');}});
  await failing.dispatch('select:'+id(1));
  await assert.rejects(failing.dispatch('stopSession:'+id(1)),/stop failed/);
  assert.ok(failing.running.has(id(1)),'a failed stop leaves the session as it was');

  await t.dispatch('startSession:'+a.id);
  assert.ok(t.running.has(a.id)&&t.now()===a.id);
  const item=t.running.get(a.id);
  await t.dispatch('startSession:'+a.id);
  assert.equal(t.running.get(a.id),item,'a live session is not restarted');

  await t.dispatch('sessionInfo:'+c.id);
  const html=t.dialog.innerHTML;
  assert.ok(html.includes('&lt;树&gt;')&&!html.includes('<树>'));
  for (const text of ['Shell · 只显示进程是否在运行',tree,'是，改动与项目目录隔离','未记录（由旧版本创建）','项目 一'])
    assert.ok(html.includes(text),text);
  await t.dispatch('sessionInfo:'+copy.id);
  assert.ok(t.dialog.innerHTML.includes('Claude Code · 会话级 hooks')&&!t.dialog.innerHTML.includes('由旧版本创建'));

  await t.dispatch('revealSession:'+c.id);
  assert.deepEqual(t.last('reveal'),{path:tree});
  await t.dispatch('copySessionPath:'+c.id);
  assert.deepEqual(t.window.copied,[tree]);
  assert.match(t.toast.textContent,/已复制路径/);
  const refused=await launch({projects:[base],sessions:[make(1)]},{reveal:()=>{throw new Error('只能打开已授权项目所在的文件夹。');}});
  await assert.rejects(refused.dispatch('revealSession:'+id(1)),/已授权/);
});

test('archive: hidden from the list, kept in its own group, asks first while the process runs',async()=>{
  const t=await launch({projects:[base],sessions:[make(1,'shell','甲',{pinned:true}),make(2,'shell','乙'),make(3,'claude','丙')]});
  const [a,b,c]=t.all();
  await t.dispatch('archiveSession:'+a.id);
  assert.deepEqual([a.archived,a.pinned],[true,false]);
  assert.ok(!t.dialog.open&&!t.ops().includes('terminate'));
  let side=t.html('projects');
  assert.match(side,/data-act="shelf" aria-expanded="false"[\s\S]*已归档<\/span><\/button><span class="count">1<\/span>/);
  assert.equal(t.spot('甲'),-1,'collapsed by default');
  await t.dispatch('shelf');
  side=t.html('projects');
  assert.ok(t.spot('乙')<side.indexOf('已归档')&&side.indexOf('已归档')<t.spot('甲'));
  assert.equal(t.last('store').state.sessions.find(s=>s.id===a.id).archived,true);
  assert.equal(find(t.sessionItems(a),'archiveSession')[1],'取消归档');
  assert.ok(find(t.sessionItems(a),'pinSession')[4]&&!find(t.sessionItems(a),'moveUp'));

  // Running in this window: nothing happens until the user chooses.
  await t.dispatch('select:'+b.id);
  await t.dispatch('archiveSession:'+b.id);
  assert.ok(t.dialog.open&&!b.archived);
  assert.match(t.dialog.innerHTML,/进程仍在运行[\s\S]*data-act="archiveKeep"[\s\S]*data-act="archiveStop"/);
  await t.dispatch('dismiss');
  assert.ok(!b.archived&&t.running.has(b.id));
  await t.dispatch('archiveSession:'+b.id);
  await t.dispatch('archiveKeep');
  assert.ok(b.archived&&t.running.has(b.id)&&!t.ops().includes('terminate'),'kept running, only put away');
  assert.equal(t.now(),'','it leaves the main area');
  // Running in the background only: stop, then archive.
  t.push(c.id,hook('working'));
  await t.dispatch('archiveSession:'+c.id);
  assert.ok(t.dialog.open);
  await t.dispatch('archiveStop');
  assert.deepEqual(t.last('terminate'),{id:c.id});
  assert.ok(c.archived);
  assert.match(t.html('projects'),/class="session tiny" data-act="new:0"/,'the project is left with its empty-state button');

  await t.dispatch('archiveSession:'+a.id);
  assert.equal(a.archived,false);
  assert.ok(t.spot('甲')>=0&&t.spot('甲')<t.html('projects').indexOf('已归档'));
  // Opening an archived session works and leaves it archived.
  await t.dispatch('select:'+c.id);
  assert.ok(t.now()===c.id&&c.archived);
});

test('project menu: rename, pin, move, fold, reveal, copy; display names never touch the path',async()=>{
  const t=await launch({projects:[base,other,'/tmp/third'],sessions:[make(1,'claude'),{...make(2),base:other,project:other}]});
  const items=t.projectItems(0);
  assert.deepEqual(acts(items),['new','fold','renameProject','pinProject','projectUp','projectDown','revealProject','copyProject',
    'trees','closeAll','removeProject']);
  assert.ok(find(items,'projectUp')[4]&&!find(items,'projectDown')[4]);
  assert.ok(find(t.projectItems(2),'closeAll')[4],'nothing to close in an empty project');
  await t.dispatch('projectMenu:0',{});
  for (const item of items.filter(Boolean)) assert.ok(t.pop.innerHTML.includes('data-act="'+item[0]+'"'));
  assert.ok(source.includes('popup(label(projects[index]),projectItems(index),at)'),'the right click uses the same builder');

  t.window.typed='  <前端>  ';
  await t.dispatch('renameProject:0');
  assert.match(t.html('projects'),/title="\/tmp\/项目 一"[\s\S]*?&lt;前端&gt;/);
  assert.deepEqual(t.last('store').state.names,{[base]:'<前端>'});
  assert.deepEqual(Array.from(t.projects()),[base,other,'/tmp/third'],'the directory is untouched');
  assert.equal(t.all()[0].project,base);
  t.window.typed=null;
  await t.dispatch('renameProject:0');
  assert.deepEqual(t.last('store').state.names,{[base]:'<前端>'},'cancel keeps the name');
  t.window.typed='';
  await t.dispatch('renameProject:0');
  assert.deepEqual(t.last('store').state.names,{},'empty restores the directory name');
  assert.deepEqual(t.groups('项目 一','second','third'),['项目 一','second','third']);

  await t.dispatch('pinProject:2');
  assert.deepEqual(t.last('store').state.pins,['/tmp/third']);
  assert.deepEqual(t.groups('项目 一','second','third'),['third','项目 一','second']);
  assert.ok(find(t.projectItems(2),'projectUp')[4]&&find(t.projectItems(2),'projectDown')[4],'alone in the pinned group');
  await t.dispatch('projectDown:0');
  assert.deepEqual(Array.from(t.projects()),[other,base,'/tmp/third']);
  assert.deepEqual(t.groups('项目 一','second','third'),['third','second','项目 一']);
  await t.dispatch('projectUp:1');
  assert.deepEqual(Array.from(t.projects()),[base,other,'/tmp/third']);
  await t.dispatch('projectUp:0');
  assert.deepEqual(Array.from(t.projects()),[base,other,'/tmp/third'],'the first one stays');
  assert.equal(t.reorder('p:0','p:2',true),false,'pinned and unpinned projects do not mix');
  assert.equal(t.reorder('p:1','p:0',false),true);
  assert.deepEqual(Array.from(t.projects()),[other,base,'/tmp/third']);

  await t.dispatch('fold:1');
  assert.match(t.html('projects'),/data-act="fold:1" aria-expanded="false"/);
  assert.match(t.html('projects'),/<span class="count" title="1 个会话">1<\/span>/);
  t.push(id(1),hook('approval'));
  assert.match(t.html('projects'),/1 个会话等待处理/,'a folded project still shows that something waits');
  await t.dispatch('revealProject:1');
  assert.deepEqual(t.last('reveal'),{path:base});
  await t.dispatch('copyProject:1');
  assert.deepEqual(t.window.copied,[base]);
});

test('close all sessions and remove a project: confirmations, worktree dialogs, nothing on disk',async()=>{
  const clean={path:tree,head:'abcdef0123456789abcdef0123456789abcdef01',branch:'',detached:true,dirty:0,ignored:0,ahead:0,unreferenced:0};
  const saved=()=>({projects:[base,other],sessions:[make(1,'shell','甲'),make(2,'claude','乙'),{...make(3,'shell','树'),project:tree},
    {...make(4),base:other,project:other}]});
  const titles=t=>t.all().map(s=>s.title);
  const t=await launch(saved(),{treeStatus:()=>({...clean,dirty:2})});
  t.window.answer=false;
  await t.dispatch('closeAll:0');
  assert.equal(t.all().length,4);
  assert.match(t.window.confirms[0],/关闭「项目 一」的 2 个会话？[\s\S]*· 甲\n· 乙[\s\S]*进程将停止。不会删除本地文件。[\s\S]*另有 1 个工作树会话/);
  assert.ok(!t.ops().includes('terminate'));

  // Confirmed: plain sessions go, the worktree session shows its status dialog and waits.
  t.window.answer=true;
  t.run('closeAll:0');
  await settle();
  assert.deepEqual(titles(t),['树','会话4']);
  assert.ok(t.dialog.open&&t.dialog.innerHTML.includes('有 2 项未提交的更改'));
  assert.ok(!t.dialog.innerHTML.includes('data-act="treeDelete"'),'the worktree guard is not bypassed');
  // Dismissing the dialog stops the batch and keeps the session.
  t.dialog.close();
  await settle();
  assert.deepEqual(titles(t),['树','会话4']);
  assert.match(t.toast.textContent,/已停止批量关闭，「树」仍保留/);
  assert.equal(t.jobs.size,0);

  // Choosing "keep the worktree" in the dialog finishes the batch.
  t.run('closeAll:0');
  await settle();
  assert.ok(t.dialog.open);
  t.run('treeKeep');
  await settle();
  assert.deepEqual(titles(t),['会话4']);
  assert.ok(!t.ops().includes('treeRemove'));
  assert.equal(t.jobs.size,0);

  // Removing a project with sessions closes them first; declining leaves everything.
  const r=await launch(saved(),{treeStatus:()=>clean,treeRemove:()=>true});
  r.window.answer=false;
  await r.dispatch('removeProject:0');
  assert.deepEqual(Array.from(r.projects()),[base,other]);
  assert.equal(r.all().length,4);
  r.window.answer=true;
  r.run('removeProject:0');
  await settle();
  assert.ok(r.dialog.open&&r.dialog.innerHTML.includes('data-act="treeDelete"'));
  r.run('treeDelete');
  await settle();
  assert.deepEqual(Array.from(r.projects()),[other]);
  assert.deepEqual(titles(r),['会话4']);
  assert.match(r.window.confirms.at(-1),/从列表移除 \/tmp\/项目 一？\n不会删除本地文件/);
  assert.deepEqual(r.ops().filter(op=>!['load','store','view','list','status'].includes(op)),
    ['terminate','terminate','treeStatus','treeStatus','terminate','treeRemove']);
  assert.deepEqual(r.last('store').state.projects,[other]);
  // The project that still has a session is asked about separately; declining keeps it.
  r.window.answer=false;
  await r.dispatch('removeProject:0');
  assert.deepEqual(Array.from(r.projects()),[other]);
  assert.deepEqual(titles(r),['会话4']);
});

test('ordering: manual with drag and menu moves, recent activity, state first; filter by name',async()=>{
  const list=[make(1,'claude','甲',{used:10}),make(2,'codex','乙',{used:30}),make(3,'shell','丙',{used:20}),make(4,'claude','丁',{used:5,pinned:true})];
  const t=await launch({projects:[base,other],sessions:[...list,{...make(5,'shell','远'),base:other,project:other}]});
  const order=()=>t.order('甲','乙','丙','丁');
  assert.deepEqual(order(),['丁','甲','乙','丙']);
  assert.match(t.html('projects'),/data-act="sortMenu" title="会话排序：手动排序"/);
  assert.match(t.html('projects'),/class="srow " draggable="true" data-drag="s:11111111/);
  assert.match(t.html('projects'),/class="row prow" title="[^"]*" draggable="true" data-drag="p:0"/);

  // Drag within the project.
  assert.equal(t.reorder('s:'+id(3),'s:'+id(1),false),true);
  assert.deepEqual(order(),['丁','丙','甲','乙']);
  assert.deepEqual(t.last('store').state.sessions.map(s=>s.title),['丙','甲','乙','丁','远']);
  assert.equal(t.reorder('s:'+id(3),'s:'+id(2),true),true);
  assert.deepEqual(order(),['丁','甲','乙','丙']);
  assert.equal(t.reorder('s:'+id(1),'s:'+id(5),false),false,'not across projects');
  assert.equal(t.reorder('s:'+id(1),'s:'+id(4),false),false,'not across the pinned boundary');
  assert.equal(t.reorder('s:'+id(1),'s:'+id(1),true),false);
  assert.equal(t.reorder('s:'+id(1),'p:0',true),false);
  assert.equal(t.reorder('s:nope','s:'+id(1),true),false);
  await t.dispatch('moveDown:'+id(1));
  assert.deepEqual(order(),['丁','乙','甲','丙']);
  await t.dispatch('moveUp:'+id(1));
  await t.dispatch('moveUp:'+id(1));
  assert.deepEqual(order(),['丁','甲','乙','丙'],'the first one stays first');

  await t.dispatch('sortMenu',{});
  assert.match(t.pop.innerHTML,/data-act="sortBy:manual"[\s\S]*data-act="sortBy:recent"[\s\S]*data-act="sortBy:state"/);
  await t.dispatch('sortBy:recent');
  assert.deepEqual(order(),['丁','乙','丙','甲']);
  assert.equal(t.last('store').state.layout.sort,'recent');
  assert.ok(!find(t.sessionItems(t.all()[0]),'moveUp'),'no manual moves in an automatic order');
  await t.dispatch('sortBy:state');
  t.push(id(3),{agent:'shell',state:'',unread:false,turn:0,tool:'',source:''});
  t.push(id(2),{agent:'codex',state:'attention',unread:true,turn:1,tool:'',source:'osc'});
  t.push(id(1),hook('working'));
  assert.deepEqual(order(),['丁','乙','甲','丙'],'needs-you, then working, then merely alive; pinned stays on top');
  await t.dispatch('sortBy:bogus');
  assert.equal(t.layout().sort,'state');
  // Dragging in an automatic order first keeps what is on screen, then becomes manual.
  assert.equal(t.reorder('s:'+id(3),'s:'+id(2),false),true);
  assert.equal(t.layout().sort,'manual');
  assert.deepEqual(order(),['丁','丙','乙','甲']);
  assert.match(t.toast.textContent,/已切换为手动排序/);

  // Filter: by session name, assistant name or project name.
  const type=text=>{t.node('filter').oninput({target:{value:text}});};
  assert.match(t.html('nav'),/id="filter" placeholder="按名称过滤会话"/);
  type('乙');
  assert.deepEqual(order(),['乙']);
  assert.deepEqual(t.groups('项目 一','second'),['项目 一'],'projects without a match are hidden');
  type('CLAUDE');
  assert.deepEqual(order(),['丁','甲']);
  type('second');
  assert.ok(t.spot('远')>=0&&t.spot('甲')<0,'a project name shows all of its sessions');
  type('<zzz>');
  assert.match(t.html('projects'),/没有匹配「&lt;zzz&gt;」的会话或项目。[\s\S]*data-act="clearFilter"/);
  await t.dispatch('clearFilter');
  assert.deepEqual(order(),['丁','丙','乙','甲']);
  // A folded project opens while filtering, and archived matches are listed.
  await t.dispatch('fold:0');
  assert.deepEqual(order(),[]);
  type('甲');
  assert.deepEqual(order(),['甲']);
  t.all().find(s=>s.title==='乙').archived=true;
  type('乙');
  assert.ok(t.html('projects').indexOf('已归档')>=0&&t.spot('乙')>t.html('projects').indexOf('已归档'));
});

test('empty states guide the next step',async()=>{
  const none=await launch({});
  assert.match(none.html('projects'),/还没有项目。[\s\S]*data-act="open"/);
  assert.match(none.html('navEnd'),/等待处理/);
  const empty=await launch({projects:[base],sessions:[]});
  assert.match(empty.html('projects'),/class="session tiny" data-act="new:0"[^>]*>.*新建会话/);
});

test('persistence: management fields round-trip, and data from earlier versions gets defaults',async()=>{
  const old={projects:[base,other],folded:[other],layout:{left:240,right:400,sidebar:true,inspector:false},
    sessions:[{id:id(1),base,project:base,agent:'claude',title:'旧会话'},{id:id(2),base:other,project:other,agent:'shell',title:'旧 Shell'}]};
  const fields=t=>t.all().map(s=>[s.title,s.pinned,s.archived]);
  const t=await launch(structuredClone(old));
  assert.deepEqual(t.all().map(s=>[s.pinned,s.archived,s.created,s.used]),[[false,false,0,0],[false,false,0,0]]);
  assert.equal(t.layout().sort,'manual');
  assert.deepEqual(t.groups('项目 一','second'),['项目 一','second']);
  t.window.typed='主仓库';
  await t.dispatch('renameProject:0');
  await t.dispatch('pinProject:1');
  await t.dispatch('pinSession:'+id(1));
  await t.dispatch('archiveSession:'+id(2));
  await t.dispatch('sortBy:state');
  await t.dispatch('duplicateSession:'+id(1));
  const state=t.last('store').state;
  assert.deepEqual(state.names,{[base]:'主仓库'});
  assert.deepEqual(state.pins,[other]);
  assert.equal(state.layout.sort,'state');
  assert.deepEqual(state.sessions.map(s=>[s.title,!!s.pinned,!!s.archived]),[['旧会话',true,false],['旧会话 副本',false,false],['旧 Shell',false,true]]);
  assert.ok(state.sessions[1].created>0&&state.sessions[0].created===0,'only sessions made now get a creation time');
  assert.deepEqual(Object.keys(state.sessions[0]).sort(),['agent','archived','base','created','id','pinned','project','title','used'],
    'no status or terminal content is stored');

  const again=await launch(state);
  assert.deepEqual(again.ops(),['load'],'restoring starts nothing');
  assert.equal(again.layout().sort,'state');
  assert.deepEqual(again.groups('主仓库','second'),['second','主仓库']);
  assert.deepEqual(fields(again),[['旧会话',true,false],['旧会话 副本',false,false],['旧 Shell',false,true]]);
  assert.match(again.html('projects'),/已归档/);
  // Hostile or damaged values fall back to defaults instead of breaking the list.
  const odd=await launch({...old,names:{[base]:42,'/elsewhere':'x',[other]:'  '},pins:[other,'/elsewhere',7],
    layout:{sort:'__proto__'},sessions:[{...old.sessions[0],pinned:'yes',archived:1,created:-5,used:'soon'}]});
  assert.equal(odd.layout().sort,'manual');
  assert.deepEqual(odd.all().map(s=>[s.pinned,s.archived,s.created,s.used]),[[false,false,0,0]]);
  assert.deepEqual(odd.groups('项目 一','second'),['second','项目 一']);
  await odd.dispatch('fold:0');
  assert.deepEqual([odd.last('store').state.names,odd.last('store').state.pins],[{},[other]]);
});

test('path bar: every segment is a button; long paths fold in the middle; names are escaped',async()=>{
  const t=await launch({projects:[],sessions:[]});
  const names=p=>Array.from(t.crumbs(p),part=>part.name), paths=p=>Array.from(t.crumbs(p),part=>part.path);
  assert.deepEqual(paths('/Users/王 英/我的 项目'),['/','/Users','/Users/王 英','/Users/王 英/我的 项目']);
  assert.deepEqual(names('/Users/王 英/我的 项目'),['/','Users','王 英','我的 项目']);
  assert.deepEqual(paths('/'),['/']);
  assert.deepEqual(paths('/a//b/'),['/','/a','/a/b'],'empty segments are dropped');
  assert.deepEqual(paths('C:\\Users\\me\\repo'),['C:\\','C:\\Users','C:\\Users\\me','C:\\Users\\me\\repo']);
  for (const bad of ['','relative/dir','./x','file:///etc','https://example.com/a',null,undefined,42])
    assert.deepEqual(paths(bad),[],String(bad));
  assert.deepEqual(Array.from(t.trail(4)),[0,1,2,3]);
  assert.deepEqual(Array.from(t.trail(5)),[0,1,2,3,4],'one hidden segment is not worth a fold');
  assert.deepEqual(Array.from(t.trail(6)),[0,1,-1,4,5]);
  assert.deepEqual(Array.from(t.trail(12,2,3)),[0,1,-1,9,10,11]);
  assert.deepEqual(Array.from(t.trail(1)),[0]);

  const deep='/Users/me/Documents/01-Study/14 终端/.claude/worktrees/<agent>';
  const s=await launch({projects:[deep],sessions:[{id:id(1),base:deep,project:deep,agent:'shell',title:'深'}]});
  await s.dispatch('select:'+id(1));
  const bar=s.html('status');
  assert.match(bar,/<nav class="crumbs row" aria-label="工作目录"/);
  // 1280 px wide: the root and one more, a fold, then the last three.
  assert.deepEqual([...bar.matchAll(/data-act="(crumb:\d+|crumbMenu)"/g)].map(m=>m[1]),['crumb:0','crumb:1','crumbMenu','crumb:6','crumb:7','crumb:8']);
  assert.ok(bar.includes('&lt;agent&gt;')&&!bar.includes('<agent>'));
  assert.match(bar,/data-act="copyCwd" title="复制完整路径"/);
  await s.dispatch('crumb:6');
  assert.deepEqual(s.last('reveal'),{path:'/Users/me/Documents/01-Study/14 终端/.claude'});
  await s.dispatch('crumb:8');
  assert.deepEqual(s.last('reveal'),{path:deep},'the last segment opens the directory itself');
  await s.dispatch('crumb:0');
  assert.deepEqual(s.last('reveal'),{path:'/'});
  const before=s.calls.length;
  await s.dispatch('crumb:99');
  await s.dispatch('crumb:x');
  assert.equal(s.calls.length,before,'an index outside the path asks for nothing');
  await s.dispatch('crumbMenu',{});
  assert.equal([...s.pop.innerHTML.matchAll(/data-act="crumb:\d+"/g)].length,9,'the fold opens the whole path');
  assert.ok(s.pop.innerHTML.includes('data-act="copyCwd"')&&!s.pop.innerHTML.includes('<agent>'));
  await s.dispatch('copyCwd');
  assert.deepEqual(s.window.copied,[deep]);
  assert.match(s.toast.textContent,/已复制完整路径/);
  // Without a session there is no path and the actions are inert.
  await t.dispatch('crumb:0');
  await t.dispatch('copyCwd');
  assert.ok(!t.ops().includes('reveal')&&!t.window.copied.length&&!t.html('status').includes('crumbs'));
});
