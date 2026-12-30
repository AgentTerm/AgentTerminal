'use strict';
(() => {
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
plus:'M12 5v14M5 12h14',minus:'M5 12h14',close:'M6 6l12 12M6 18L18 6',right:'M9 6l6 6-6 6',down:'M6 9l6 6 6-6',up:'M12 19V5m-6 6 6-6 6 6',
search:'M17 17l4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
inbox:'M3 14h5l2 3h4l2-3h5M3 14l3-9h12l3 9v6H3z',
folder:'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2z',
folderPlus:'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2zM9 13h6m-3-3v6',
archive:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
settings:'M10 3h4l.7 2.2 2 .9 2.2-.9 2 3.5-1.7 1.7v3.2l1.7 1.7-2 3.5-2.2-.9-2 .9L14 21h-4l-.7-2.2-2-.9-2.2.9-2-3.5 1.7-1.7v-3.2L3.1 8.7l2-3.5 2.2.9 2-.9zM15.2 12a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0',
panelL:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M9 4v16',panelR:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M15 4v16',
split:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M12 4v16',
history:'M3 5v5h5M3.4 10a9 9 0 1 1 .6 6M12 7v5l3 2',
terminal:'M4 5l7 7-7 7m9 0h7',branch:'M6 3v12M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M18 9q0 9-9 9',
diff:'M5 3h14v18H5zM9 9h6m-3-3v6m-3 4h6',file:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4',
edit:'M15 5l4 4M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15z',refresh:'M20.5 10a8.5 8.5 0 0 0-15.3-3L3 10m0-6v6h6m-5.5 4a8.5 8.5 0 0 0 15.3 3l2.2-3m0 6v-6h-6',
expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
undo:'M9 4l-6 6 6 6M3 10h11q7 0 7 9',
spark:'M10 3q0 9 8 10-8 1-8 9-1-8-8-9 7-1 8-10ZM19 2v6m-3-3h6',
check:'M4 12l5 5L20 6',tick:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
shield:'M12 2l8 3v7q0 6-8 10-8-4-8-10V5zM9 12l2 2 4-4',
alert:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6m0 3v.3',
clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
chat:'M5 4h14q2 0 2 2v10q0 2-2 2H9l-6 4V6q0-2 2-2',
box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M7 5l9 5',
copy:'M9 9h12v12H9zM5 15H3V3h12v2',
chevs:'M5 7l7 7 7-7M5 13l7 7 7-7',stop:'M6 6h12v12H6z',
keyboard:'M2 5h20v14H2zM6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15h8',
more:'M5 12h.1M12 12h.1M19 12h.1',pin:'M8 3h8m-7 0-1 8-3 4h14l-3-4-1-8m-3 12v9',play:'M6 4l14 8-14 8z',
monitor:'M3 4h18v13H3zM12 17v4m-5 0h10',
// Session state marks differ in shape, not only in colour.
bell:'M6 16v-5a6 6 0 1 1 12 0v5l2 2H4zM10 21h4',spin:'M12 3a9 9 0 1 0 9 9',ring:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
radio:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',moon:'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
power:'M12 3v8M6.5 6.5a8 8 0 1 0 11 0',info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v6m0-9v.3',
reveal:'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',sort:'M4 7h13M4 12h9M4 17h5M18 10v9m-3-3 3 3 3-3',
filter:'M3 5h18l-7 8v6l-4-2v-4z',arrowDown:'M12 5v14m-6-6 6 6 6-6',trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'
};
function ic(n){return '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path '+(n==='more'?'stroke-width="3" ':'')+'d="'+paths[n]+'"/></svg>'}
const ib=(a,i,t,c='')=>'<button class="icon '+c+'" data-act="'+a+'" title="'+t+'" aria-label="'+t+'">'+ic(i)+'</button>';
const btn=(a,t,i='',c='')=>'<button class="'+c+'" data-act="'+a+'">'+(i?ic(i):'')+t+'</button>';
const agentNames=['Claude Code','Codex','Gemini CLI','Shell','Grok Build'];
// Display order. Indexes stay stable because Shell is the default choice at 3.
const agentOrder=[0,1,4,2,3];
function logo(n){
let content=[
Array.from({length:12},(_,j)=>'<path transform="rotate('+j*30+' 12 12)" d="M10.8 12L10.4 '+(j%3?1.3:0)+'h2.9L13 12Z"/>').join(''),
Array.from({length:6},(_,j)=>'<path transform="rotate('+j*60+' 12 12)" fill="none" stroke="#d6d9e4" stroke-linejoin="round" stroke-width="1.6" d="M11.9 15.8 6.2 12.5V6.7a5.55 5.55 0 0 1 10.2-2.8"/>').join(''),
'<path fill="#91a6ff" d="M12 0C13 7 17 11 24 12C17 13 13 17 12 24C11 17 7 13 0 12C7 11 11 7 12 0"/>',
'<path fill="none" stroke="#acb4c5" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 5l7 7-7 7m9 0h7"/>',
'<path fill="none" stroke="#e8eaf2" stroke-linecap="round" stroke-width="2.2" d="M5 19 19 5M8.5 8.5a6.5 6.5 0 0 0 7 7"/>'][n];
return '<svg class="agent" viewBox="0 0 24 24" fill="#ed956f">'+content+'</svg>'}

const api=window.api;
const ask=(title,value)=>window.agentTermPrompt ? window.agentTermPrompt(title,value) : prompt(title,value);
const agents=['claude','codex','gemini','shell','grok'];
const basename=path=>path.split('/').pop();
const message=error=>error?.message||String(error);
const root=$('deck'), dialog=$('dialog');
const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
const running=new Map(),views=new Map(),states=new Map();
let projects=[],sessions=[],current='',pair='',layout={left:235,right:390,sidebar:true,inspector:true,sort:'manual'};
let folded=new Set(),zoom=false,toastHandle,searchMode,form={},ready=false,renderID=0,viewing='';
// Sidebar management state. names: project path -> display name; pins: pinned project paths.
// Sessions carry pinned, archived, created and used themselves.
let names=new Map(),pins=new Set(),filter='',shelf=false,navReady=false,saveHandle,drag='',menuOrigin;
const seen=new Map(),acked=new WeakSet(),jobs=new Set();
const active=()=>sessions.find(s=>s.id===current);
const session=id=>sessions.find(s=>s.id===id);
const workspace=s=>views.get(s?.project);
const live=id=>running.has(id)&&running.get(id).code==null;
const request=(s,op,args={})=>api(op,{project:s.project,...args});
const empty=(text,icon='folder',action='')=>`<div class="empty scroll">${ic(icon)}${esc(text)}${action?'<br>'+action:''}</div>`;
const smallNotice=text=>`<div class="emptyLabel">${esc(text)}</div>`;
const mark=`<svg class="mark" viewBox="0 0 84 84" aria-hidden="true">
<defs><linearGradient id="a" x1="0%" y1="0%" x2="80%" y2="100%"><stop stop-color="#b5ffe2"/><stop offset="1" stop-color="#57d4b4"/></linearGradient></defs>
<rect x="5" y="5" width="74" height="74" rx="20" fill="url(#a)"/>
<g stroke="#11342a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M23 26l16 16-16 16M44 57h17"/><path opacity=".5" d="M43 26l11 11"/></g></svg>`;
function notify(text){
  $('toast').textContent=text;
  $('toast').hidden=false;
  clearTimeout(toastHandle);
  toastHandle=setTimeout(()=>$('toast').hidden=true,4000);
}
function show(title,html,focus){
  dialog.innerHTML=`<div class="row dh"><h2>${esc(title)}</h2>${ib('dismiss','close','关闭','end')}</div>${html}`;
  if(!dialog.open)dialog.showModal();
  if(focus)$(focus)?.focus();
}
function footer(action,title){
  return `<div class="row footer">${btn('dismiss','取消')}${btn(action,title,'','primary')}</div>`;
}
function store(){
  if(!ready)return;
  // Persist launch descriptors only. Never persist PTY data, commands, file contents or drafts.
  clearTimeout(saveHandle);
  for(const s of sessions)if(s.created==null)s.created=s.used=Date.now();
  api('store',{state:{projects,sessions,layout,folded:[...folded],names:Object.fromEntries(names),pins:[...pins]}})
    .catch(e=>notify('无法保存布局：'+message(e)));
}
function saveSoon(){
  clearTimeout(saveHandle);
  saveHandle=setTimeout(store,3000);
}
// Assistant state comes from the session's own worker (hooks, or notification
// escape sequences as a fallback), so it is known before a terminal is attached.
// Shell sessions only ever show whether their process is alive.
// need: the user has to act, so the session is listed in the inbox. who: which sessions can show it.
const phases={
  approval:{label:'待审批',badge:'待审批',icon:'shield',need:true,who:'Claude Code',mean:'助手要执行某个操作，停下来等你批准或拒绝。不处理就不会继续。'},
  failed:{label:'异常退出',badge:'异常',icon:'alert',need:true,who:'所有助手',mean:'助手进程以错误码退出。查看终端输出后可以重新启动；看过之后不再计入等待处理。'},
  attention:{label:'有通知',badge:'有通知',icon:'bell',need:true,who:'Codex、Grok Build、Gemini CLI',mean:'终端发出了提醒。这类助手不上报细节：可能已完成，也可能在等你确认，需要打开看一眼。'},
  done:{label:'已完成 · 未读',badge:'未读',icon:'tick',need:true,who:'Claude Code',mean:'助手结束了这一轮（完成了任务，或停下来等你回答），结果你还没看。打开会话即标为已读。'},
  working:{label:'运行中',icon:'spin',who:'Claude Code',mean:'助手正在执行任务，不需要你操作。'},
  read:{label:'已完成 · 已读',icon:'check',who:'Claude Code',mean:'上一轮已结束并且你已看过。助手空闲，随时可以输入下一条指令。'},
  ready:{label:'空闲',icon:'ring',who:'Claude Code',mean:'助手已就绪，还没有收到指令。'},
  online:{label:'在线',icon:'radio',who:'Shell、Codex、Grok Build、Gemini CLI',mean:'进程在运行，可以输入。Shell 和不上报状态的助手只能显示到这一步，无法判断是忙还是闲。'},
  idle:{label:'后台',icon:'moon',who:'全部',mean:'进程在后台运行，这个窗口还没有连上它的画面。点击会话即可重连。'},
  exit:{label:'已退出',icon:'stop',who:'全部',mean:'进程已结束，或连接已中断。会话记录保留，可以重新启动。'},
  off:{label:'未运行',icon:'power',who:'全部',mean:'没有进程在运行。点击会话即启动。'}
};
// Most urgent first. Used by the "状态优先" order.
const rank=['approval','failed','attention','done','working','online','idle','read','ready','exit','off'];
const sortNames={manual:'手动排序',recent:'最近活动',state:'状态优先'};
const label=p=>names.get(p)||basename(p);
const alive=id=>live(id)||!running.has(id)&&states.has(id);
// The directory the path bar follows. Switch this to the terminal's reported directory once one exists.
// The path bar follows the directory a shell reported (OSC 7) while it stays inside the project;
// anything outside falls back to the project, which is the only tree 'reveal' may open.
const cwd=s=>{const root=s?.project||'',at=s&&running.get(s.id)?.cwd;return at&&live(s.id)&&(at===root||at.startsWith(root+'/'))?at:root};
const finder=/Win|Linux/.test(window.navigator?.platform||'')?'文件管理器':'访达';
function span(ms){
  const m=Math.floor(Math.max(0,ms)/60000),h=Math.floor(m/60),d=Math.floor(h/24);
  return m<1?'不到 1 分钟':h<1?m+' 分钟':d<1?h+' 小时'+(m%60?' '+m%60+' 分钟':''):d+' 天'+(h%24?' '+h%24+' 小时':'');
}
function phase(s){
  const item=running.get(s.id),shell=s.agent==='shell',st=states.get(s.id),agent=shell?null:st;
  let key='off',hint='没有进程在运行。点击重连或启动。';
  if(item&&item.code!=null){
    key=!shell&&item.code>0?'failed':'exit';
    hint=item.code<0?'与进程的连接已中断。重新启动会话即可重连或新开进程。':
      key==='failed'?'助手进程异常退出（退出码 '+item.code+'）。查看终端输出后可重新启动。':'进程已结束（退出码 '+item.code+'）。会话保留，可重新启动。';
  }
  else if(agent?.state==='approval'){key='approval';hint='等待你的审批'+(st.tool?'：'+st.tool:'')+'。批准或拒绝后助手才会继续。'}
  else if(agent?.state==='attention'){key='attention';hint='终端发出了提醒。此助手不上报细节，可能已完成，也可能在等你确认，请打开查看。'}
  else if(agent?.state==='input'){
    key=st.unread?'done':st.turn?'read':'ready';
    hint=st.unread?'本轮已结束，尚未查看。助手可能已完成，也可能在等你回答。':st.turn?'上一轮已结束且已查看。助手空闲，可随时输入下一条指令。':'助手已就绪，还没有收到指令。';
  }
  else if(agent?.state==='working'&&st.source==='hook'){key='working';hint='助手正在执行任务，不需要你操作。'}
  else if(item||st){
    key=item?'online':'idle';
    hint=shell?'Shell 在运行，可以输入命令。不跟踪命令是否执行完。':
      st?.state==='working'?'你已回应提醒，助手应在继续工作（由按键推断，此助手不上报状态）。':
      s.agent==='claude'?'进程在运行，尚未收到助手状态。':'进程在运行。此助手不上报工作状态，无法判断是忙还是闲；有提醒时会显示「有通知」。';
  }
  if(!item&&st)hint+='进程在后台，点击会话重连画面。';
  // A failure stops counting once it has been on screen.
  if(key==='failed'&&(s.id===current||s.id===pair))acked.add(item);
  const def=phases[key],need=key==='failed'?!acked.has(item):!!def.need;
  // When this state began: the worker's clock when it reports one, otherwise since this window first saw it.
  let mark=seen.get(s.id);
  if(!mark||mark.key!==key)seen.set(s.id,mark={key,at:Date.now(),sure:!!mark||Date.now()-(s.created||0)<60000});
  const exact=st?.since>0&&!['failed','exit','off'].includes(key);
  const at=exact?st.since:mark.at,sure=exact||mark.sure;
  return {key,label:def.label,badge:def.badge||'',hint,icon:def.icon,need,at,sure,
    html:`<span class="state s-${key}" title="${esc(hint)}">${ic(def.icon)}${def.badge?'<b>'+def.badge+'</b>':''}</span>`};
}
// Full hover text: what the state means and for how long it has lasted.
function tip(p){
  const time=span(Date.now()-p.at);
  return p.label+'：'+p.hint+(p.key==='off'&&!p.sure?'':'（'+(p.need?'已等待 ':'已持续 ')+(p.sure?'':'至少 ')+time+'）');
}
// Sessions that need the user, longest wait first.
const inbox=()=>sessions.map(s=>({s,p:phase(s)})).filter(entry=>entry.p.need).sort((a,b)=>a.p.at-b.p.at);
const waiting=()=>sessions.filter(s=>phase(s).need);
function next(){
  const list=waiting(),at=sessions.indexOf(active());
  const target=list.find(s=>sessions.indexOf(s)>at&&s.id!==pair)||list.find(s=>s.id!==current&&s.id!==pair);
  if(target)select(target.id);
  else notify(list.length?'等待处理的会话已在当前视图中':'没有等待处理的会话');
}
function look(){
  const ids=[current,pair].filter(Boolean);
  if(viewing===ids.join())return;
  viewing=ids.join();
  for(const id of ids)session(id).used=Date.now();
  if(ids.length){saveSoon();if(layout.sort==='recent')sidebar()}
  // The main process clears "unread" for what is on screen while the window is focused.
  api('view',{ids}).catch(()=>{});
}
window.agentTermStatus=(id,st)=>{
  if(typeof id!=='string')return;
  const before=states.get(id);
  if(st&&typeof st==='object')states.set(id,st);else states.delete(id);
  if(!ready)return;
  // A change of state is activity, which the "最近活动" order follows.
  if(session(id)&&(before?.state!==st?.state||before?.unread!==st?.unread))session(id).used=Date.now();
  toolbar();sidebar();status();
  const s=session(id);
  if(s&&running.has(id))heading(s);
};
// Path segments from the root down: [{name,path}]. Anything that is not an absolute path yields nothing.
function crumbs(path){
  const text=String(path||''),win=/^[A-Za-z]:[\\/]/.test(text);
  if(!win&&!text.startsWith('/'))return [];
  const list=win?[]:[{name:'/',path:'/'}];
  for(const name of text.split(win?/[\\/]+/:/\/+/).filter(Boolean)){
    const parent=list.at(-1)?.path;
    list.push({name,path:parent==null?name+'\\':win?parent.replace(/\\$/,'')+'\\'+name:(parent==='/'?'':parent)+'/'+name});
  }
  return list;
}
// Indexes to show. A long path keeps both ends and folds the middle into one -1.
function trail(count,head=2,tail=2){
  const all=Array.from({length:count},(_,i)=>i);
  return count<=head+tail+1?all:[...all.slice(0,head),-1,...all.slice(-tail)];
}
function pathBar(s){
  const list=crumbs(cwd(s));
  if(!list.length)return '';
  const [head,tail]=innerWidth>1400?[2,4]:innerWidth>1080?[2,3]:[1,2];
  return `<nav class="crumbs row" aria-label="工作目录" title="${esc(cwd(s))}">${ic('folder')}${trail(list.length,head,tail).map(i=>i<0?
    `<button class="crumb fold" data-act="crumbMenu" title="显示完整路径" aria-label="显示完整路径">…</button>`:
    `<button class="crumb${i===list.length-1?' here':''}" data-act="crumb:${i}" title="在${finder}中打开 ${esc(list[i].path)}"><span class="clip">${esc(list[i].name)}</span></button>`).join('<span class="sep" aria-hidden="true">›</span>')}
    ${ib('copyCwd','copy','复制完整路径')}</nav>`;
}
function status(){
  const s=active(),v=workspace(s),p=s&&phase(s);
  $('status').innerHTML=`<span class="row"><span class="dot on"></span>本地</span>
    ${s?pathBar(s):''}
    ${s?.base!==s?.project?'<span class="row">'+ic('box')+'Worktree</span>':''}
    ${v?.git?.branch?`<span class="row clip">${ic('branch')}${esc(v.git.branch)}</span>`:''}
    ${p?`<span class="row state s-${p.key}" title="${esc(tip(p))}">${ic(p.icon)}${p.label}</span>`:''}
    <span class="end"></span>${window.agentTermHasDrafts()?'<span class="mint">有未保存文件</span>':''}
    <span class="row">${ic('terminal')}${[...running.keys()].filter(live).length} 个已连接终端</span>
    <span>UTF-8</span>`;
}
function toolbar(){
  const count=waiting().length;
  $('toolbar').innerHTML=`<div class="brand row"><svg viewBox="0 0 26 26" width="25" height="25" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.1"><path d="M4 5l8 8-8 8M14 20h8"/><path d="M13 5l5 5" opacity=".6"/></svg><span>AgentTerm</span></div>
    <div class="vline"></div>${ib('left','panelL','项目侧栏  ⌘B')}
    <button data-act="search" class="find">${ic('search')}<span>搜索会话或命令</span><kbd class="end">⌘ K</kbd></button>
    <span class="end"></span>${count?`<button class="pending" data-act="inbox" data-n="${count}" title="查看需要你处理的会话">${ic('inbox')}${count} 个会话等待处理</button>`:''}
    ${ib('split','split',pair?'退出分屏':'并排显示两个会话',pair?'active':'')}
    ${ib('right','panelR','工作面板  ⌘J')}<span class="vline"></span>${ib('help','keyboard','快捷键与说明')}`;
}
const matches=(s,q)=>[s.title,agentNames[agents.indexOf(s.agent)],label(s.base)].some(text=>text.toLowerCase().includes(q));
// Display order within one list: pinned first, then the chosen order, then the stored one.
function ordered(list){
  const by=layout.sort,key=by==='recent'?s=>-(s.used||s.created||0):by==='state'?s=>rank.indexOf(phase(s).key):()=>0;
  return list.map((s,i)=>[s,i,key(s)]).sort((a,b)=>!!b[0].pinned-!!a[0].pinned||a[2]-b[2]||a[1]-b[1]).map(entry=>entry[0]);
}
const shown=()=>projects.map((_,i)=>i).sort((a,b)=>pins.has(projects[b])-pins.has(projects[a])||a-b);
const visible=base=>ordered(sessions.filter(s=>s.base===base&&!s.archived));
function sessionRow(s,shelved){
  const p=phase(s),on=current===s.id?'selected':'';
  return `<div class="srow ${on}" ${shelved?'':'draggable="true" data-drag="s:'+s.id+'"'}>
    <button class="session ${on}" data-act="select:${s.id}" data-sid="${s.id}" title="${esc(s.title)} · ${esc(tip(p))} · 右键或 ⋯ 管理">
      ${logo(agents.indexOf(s.agent))}<span class="clip grow">${esc(s.title)}${shelved?' <small>'+esc(label(s.base))+'</small>':''}</span>${s.pinned?ic('pin'):''}${s.base!==s.project?ic('box'):''}
      ${p.html}</button>${ib('sessionMenu:'+s.id,'more','会话菜单','more')}</div>`;
}
function sidebar(){
  if(!navReady){
    navReady=true;
    $('nav').innerHTML=btn('new','新建会话<kbd class="end">⌘ N</kbd>','plus','linebtn')+
      btn('open','打开项目<kbd class="end">⌘ O</kbd>','folderPlus')+
      `<label class="row field filter">${ic('filter')}<input id="filter" placeholder="按名称过滤会话" aria-label="按名称过滤会话" autocomplete="off" spellcheck="false" maxlength="60"></label>`;
    $('filter').oninput=event=>{filter=event.target.value;sidebar()};
  }
  const q=filter.trim().toLowerCase(),count=waiting().length;
  $('navEnd').innerHTML=`<button class="grow ${count?'hot':''}" data-act="inbox" title="需要你处理的会话">${ic('inbox')}等待处理${count?'<span class="badge end">'+count+'</span>':''}</button>`+
    ib('legend','info','状态说明')+ib('help','keyboard','使用指南')+ib('search','search','搜索会话或命令');
  const groups=shown().map(index=>{
    const p=projects[index],all=sessions.filter(s=>s.base===p&&!s.archived),hit=q?all.filter(s=>matches(s,q)):all;
    if(q&&!hit.length&&!label(p).toLowerCase().includes(q))return '';
    const open=!!q||!folded.has(p),list=ordered(q&&hit.length?hit:all),needs=all.filter(s=>phase(s).need).length;
    return `<div class="group"><div class="row prow" title="${esc(p)}" draggable="true" data-drag="p:${index}">
      <button class="folder grow" data-act="fold:${index}" aria-expanded="${open}">${ic(open?'down':'right')}${ic('folder')}<span class="clip">${esc(label(p))}</span>${pins.has(p)?ic('pin'):''}</button>
      ${!open&&needs?`<span class="state s-attention" title="${needs} 个会话等待处理">${ic('inbox')}<b>${needs}</b></span>`:!open&&all.length?`<span class="count" title="${all.length} 个会话">${all.length}</span>`:''}
      ${ib('new:'+index,'plus','在项目中新建会话')}${ib('projectMenu:'+index,'more','项目菜单','more')}</div>
      ${open?list.map(s=>sessionRow(s)).join('')||btn('new:'+index,'新建会话','plus','session tiny'):''}</div>`;
  }).join('');
  const gone=sessions.filter(s=>s.archived&&(!q||matches(s,q))),openShelf=shelf||!!q;
  $('projects').innerHTML=`<div class="row label">项目<span class="count">${projects.length||''}</span><span class="end"></span>
    ${ib('sortMenu','sort','会话排序：'+sortNames[layout.sort])}</div>`+
    (!projects.length?`<div class="emptyLabel">还没有项目。<br>打开一个本地目录作为项目，再在其中并排启动助手或 Shell 会话。<br>${btn('open','打开项目','folderPlus','linebtn')}</div>`:
      groups||gone.length?groups:`<div class="emptyLabel">没有匹配「${esc(filter.trim())}」的会话或项目。<br>${btn('clearFilter','清除过滤','close','linebtn')}</div>`)+
    (gone.length?`<div class="group shelf"><div class="row prow"><button class="folder grow" data-act="shelf" aria-expanded="${openShelf}">
      ${ic(openShelf?'down':'right')}${ic('archive')}<span class="clip">已归档</span></button><span class="count">${gone.length}</span></div>
      ${openShelf?gone.map(s=>sessionRow(s,true)).join(''):''}</div>`:'');
}
function welcome(){
  const existing=projects.length>0;
  $('welcome').hidden=!!current;
  if(current)return;
  if(window.agentTermWelcome)return window.agentTermWelcome(existing);
  $('welcome').innerHTML=`<div class="start">${mark}
    <h1>AgentTerm</h1>
    <p>${existing?'选择左侧会话继续工作，或创建一个新会话。':'把终端、编码助手和代码审阅放在同一个工作区。'}</p>
    ${btn(existing?'new':'open',existing?'新建会话':'打开本地项目',existing?'plus':'folderPlus','primary')}
    <div class="caption row">快速启动<span class="grow" style="height:1px;background:var(--line)"></span></div>
    <div class="cards">${agentOrder.map(i=>btn('quick:'+i,logo(i)+'<span>'+agentNames[i]+'</span>'+ic('right'),'','card')).join('')}</div>
    <div class="hint">使用本机安装的命令行工具和各自的登录状态。</div>
    </div>`;
}
function sizes(){
  const showRight=!!current&&layout.inspector;
  const available=innerWidth;
  const showLeft=layout.sidebar&&!zoom&&(!pair||available>1060)&&(!showRight||available>910);
  const left=showLeft?clamp(layout.left,190,Math.min(360,available*.29)):0;
  const right=zoom?available:clamp(layout.right,305,available-left-357);
  $('sidebar').hidden=!showLeft;
  $('inspector').hidden=!showRight;
  root.hidden=zoom;
  document.documentElement.style.setProperty('--left',left+'px');
  document.documentElement.style.setProperty('--right',right+'px');
  requestAnimationFrame(()=>[current,pair].forEach(id=>{
    const item=running.get(id);
    if(item?.host.clientWidth&&live(id))item.term?.fit();
  }));
}
// The directory a shell reported (OSC 7), relative to the project when inside it. Untrusted text: always escaped.
function place(s,cwd){
  if(cwd===s.project||cwd.startsWith(s.project+'/'))return basename(s.project)+cwd.slice(s.project.length);
  const parts=cwd.split('/');
  return parts.length>3?'…/'+parts.slice(-2).join('/'):cwd;
}
function heading(s){
  const item=running.get(s?.id);
  if(!item)return;
  const liveNow=live(s.id),state=phase(s);
  item.el.classList.toggle('focused',current===s.id);
  item.head.innerHTML=`<button class="sessionTitle grow" data-act="rename:${s.id}" title="重命名会话">
    ${logo(agents.indexOf(s.agent))}<strong class="clip">${esc(s.title)}</strong></button>
    ${item.cwd&&liveNow?`<span class="cwd clip" title="当前目录：${esc(item.cwd)}">${esc(place(s,item.cwd))}</span>`:''}
    <span class="tag state s-${state.key}" title="${esc(tip(state))}">${ic(state.icon)}${state.label}</span>
    ${liveNow?'':ib('restart:'+s.id,'refresh','重新启动会话')}
    ${ib('new:'+projects.indexOf(s.base),'plus','新建会话')}
    ${ib('sessionMenu:'+s.id,'more','会话菜单')}
    ${ib('close:'+s.id,'close','关闭并移除会话')}`;
}
function start(s){
  const id=s.id;
  const el=document.createElement('section');
  el.className='col pane';
  el.innerHTML='<div class="row heading"></div><div class="grow term"></div>';
  root.append(el);
  const item={el,head:el.firstElementChild,host:el.lastElementChild};
  running.set(id,item);
  el.addEventListener('pointerdown',event=>{
    if(current===id||pair!==id||event.target.closest('button'))return;
    [current,pair]=[pair,current];
    sidebar();heading(s);heading(session(pair));status();inspector();look();
  });
  heading(s);
  function exited(code){
    if(running.get(id)!==item)return;
    item.code=code??1;
    heading(s);sidebar();status();toolbar();
    if(current===id&&layout.inspector)refreshGit(s);
  }
  // Shell sessions report their directory and offer the output of a command block to an assistant.
  const hooks={cwd(path){if(running.get(id)===item&&typeof path==='string'){item.cwd=path;heading(s);if(current===id)status()}},send:text=>share(text)};
  try{item.term=window.mountTerminal(item.host,s,exited,hooks)}
  catch(e){exited(1);item.host.innerHTML=empty(message(e),'alert')}
}
// Block output becomes a draft in an assistant's input. It is never submitted for the user.
function share(text,id){
  const list=sessions.filter(o=>o.agent!=='shell'&&live(o.id)&&running.get(o.id).term);
  const target=id?list.find(o=>o.id===id):list.length===1?list[0]:list.find(o=>o.id===current||o.id===pair);
  if(typeof text!=='string'||!text)return;
  if(!list.length)return notify('没有正在运行的助手会话。请先打开一个助手会话，再发送输出。');
  if(!target){
    form.share=text;
    return show('发送到哪个助手会话？','<p class="tiny dim">输出会填入所选会话的输入区，不会自动回车。</p>'+
      list.map(o=>btn('share:'+o.id,esc(o.title),'chat','item')).join(''));
  }
  if(target.id!==current&&target.id!==pair)select(target.id);
  running.get(target.id).term.write(text,true);
  notify('已填入「'+target.title+'」的输入区，检查后按回车发送');
}
function display(){
  toolbar();welcome();sizes();
  root.classList.toggle('pair',!!pair);
  for(const [id,item] of running)item.el.hidden=id!==current&&id!==pair;
  for(const id of [current,pair].filter(Boolean)){
    const s=session(id);
    if(!views.has(s.project))views.set(s.project,{tab:'file',dirs:new Set(),tree:new Map(),commit:'',git:null});
    if(!running.has(id))start(s);
    heading(s);
  }
  sidebar();status();inspector();look();
  if(current&&workspace(active()).tab!=='review')refreshGit(active());
  requestAnimationFrame(()=>{if(!dialog.open&&!zoom)running.get(current)?.term?.focus()});
}
function select(id){
  const s=session(id);
  if(!s)return;
  if(pair===id)pair=current;
  current=id;folded.delete(s.base);zoom=false;
  display();
}
async function openProject(index=3){
  const path=await api('openProject');
  if(!path)return;
  if(!projects.includes(path))projects.unshift(path);
  folded.delete(path);
  store();sidebar();welcome();newSession(path,index);
}
const detachedHelp='从已提交的 HEAD 创建独立工作树。默认处于分离头指针，其中的新提交不属于任何分支；可在下方填写分支名同时创建分支。移除会话时会先检查未提交的更改和未保存到分支的提交。';
function newSession(base,index=3,tree=''){
  if(!base)return openProject(index);
  form={base,agent:index,mode:0,tree};
  show('新建会话',`<h4>项目</h4>
    <select id="project" aria-label="项目" ${tree?'disabled':''}>${projects.map((p,i)=>`<option value="${i}" ${p===base?'selected':''}>${esc(p)}</option>`).join('')}</select>
    <h4>终端类型</h4><div class="options">${agentOrder.map(i=>btn('agent:'+i,logo(i)+agentNames[i],'',i===index?'active':'')).join('')}</div>
    <h4>运行位置</h4>${tree?`<p class="tiny dim selectable">已有工作树 ${esc(tree)}</p>`:
    `<div class="options">${btn('mode:0','当前目录','folder','active')}${btn('mode:1','新 Worktree','box')}</div>
    <p class="tiny dim" id="modeHelp">同一项目下的普通会话共享工作目录。</p>
    <input class="field" id="branch" aria-label="同时创建分支" placeholder="可选：同时创建分支，留空则保持分离头指针" maxlength="200" autocomplete="off" spellcheck="false" hidden>`}
    <h4>会话名称</h4><input class="field" id="title" placeholder="可选，默认使用终端类型" maxlength="60" autocomplete="off">
    <p id="newError" class="red tiny selectable"></p>${footer('create','启动会话')}`,'title');
}
async function launch(){
  const base=projects[Number($('project').value)],agent=agents[form.agent];
  const id=crypto.randomUUID(),name=$('title').value.trim(),isolated=form.mode===1&&!form.tree;
  const title=name||agentNames[form.agent]+' · '+(sessions.filter(s=>s.base===base&&s.agent===agent).length+1);
  const button=dialog.querySelector('[data-act="create"]'),token=form;
  button.disabled=true;
  button.textContent='启动中…';
  try{
    const branch=isolated?($('branch')?.value||'').trim():'';
    const project=token.tree?(await api('treeStatus',{project:base,tree:token.tree})).path:
      isolated?await api('worktree',{project:base,name:id,...(branch?{branch}:{})}):base;
    sessions.unshift({id,base,project,agent,title});
    if(token===form&&dialog.open&&button.isConnected){dialog.close();select(id)}
    else{sidebar();notify('会话已加入项目列表')}
    store();
  }catch(error){
    if(button.isConnected){$('newError').textContent=message(error);button.disabled=false;button.textContent='重试'}
    else notify(message(error));
  }
}
function dispose(id){
  const item=running.get(id);
  running.delete(id);
  item?.term?.dispose();
  item?.el.remove();
}
// Stops the process and forgets the session. Files and worktrees stay on disk.
async function drop(id){
  const s=session(id);
  if(!s)return;
  await api('terminate',{id});
  if(!sessions.some(other=>other!==s&&other.project===s.project))forget(s.project);
  dispose(id);
  sessions=sessions.filter(entry=>entry.id!==id);
  if(current===id){current=pair||[...running.keys()][0]||'';pair=''}
  if(pair===id)pair='';
  zoom=false;store();display();
}
const lastDraft=s=>!sessions.some(other=>other!==s&&other.project===s.project)&&drafts(workspace(s)).length>0;
async function remove(id){
  const s=session(id);
  if(!s)return;
  let unknown='';
  if(s.base!==s.project){
    // Worktree sessions get a status dialog instead of a blind confirmation.
    const state=await api('treeStatus',{project:s.base,tree:s.project}).catch(error=>{unknown=message(error)});
    if(session(id)!==s)return;
    if(state)return treeDialog({id,base:s.base,tree:s.project},state);
  }
  if(!confirm('移除「'+s.title+'」？'+'\n此会话的前台或后台进程也将停止。'+(lastDraft(s)?'\n此目录的未保存编辑将丢失。':'')+
    (s.base!==s.project?'\n无法检查工作树状态（'+unknown+'）。\n工作树保留在 '+s.project:'\n不会删除本地文件。')))return;
  await drop(id);
}
const treeUsers=target=>sessions.filter(other=>other.project===target.tree&&other.id!==target.id).length;
function treeSummary(st,users){
  if(st.error)return '<span class="red">'+esc(st.error)+'</span>';
  const parts=[st.detached?'分离头指针 '+esc(st.head.slice(0,7)):'分支 '+esc(st.branch)];
  if(st.dirty)parts.push('<span class="red">'+st.dirty+' 项未提交</span>');
  if(st.unreferenced)parts.push('<span class="red">'+st.unreferenced+' 个提交未保存到分支</span>');
  if(users)parts.push(users+' 个会话使用中');
  if(!st.dirty&&!st.unreferenced&&!users)parts.push('<span class="green">可安全删除</span>');
  return parts.join(' · ');
}
// target: {base, tree, id?}. With an id the dialog also removes that session.
function treeDialog(target,st){
  const s=session(target.id),users=treeUsers(target);
  const safe=!st.dirty&&!st.unreferenced&&!users;
  form={...target,state:st};
  const fact=(label,value,cls='')=>`<div class="row fact"><span class="dim">${label}</span><span class="end ${cls}">${value}</span></div>`;
  const notes=[];
  if(st.dirty)notes.push(`<p class="red">有 ${st.dirty} 项未提交的更改，不能删除此工作树。请在该目录中提交，或自行备份、丢弃这些更改，之后再从「管理工作树」清理。</p>`);
  if(st.unreferenced)notes.push(`<p class="red">有 ${st.unreferenced} 个提交不属于任何分支或标签，删除工作树后只能通过 reflog 找回。请先创建分支保留它们。</p>
    <div class="row"><input class="field grow" id="treeBranchName" aria-label="分支名" placeholder="新分支名，例如 agent/fix-login" maxlength="200" autocomplete="off" spellcheck="false">
    ${btn('treeBranch','创建分支保留提交','branch','linebtn')}</div><p id="treeError" class="red tiny selectable"></p>`);
  if(users)notes.push(`<p class="dim">还有 ${users} 个会话在使用此工作树，移除它们之后才能删除。</p>`);
  if(safe)notes.push(`<p class="dim">工作树干净，所有提交都已被分支或标签引用，可以安全删除。${st.ignored?'其中 '+st.ignored+' 项被 .gitignore 忽略的文件或目录（如依赖、构建产物、本地配置）会一并删除。':''}${st.detached?'':'分支 '+esc(st.branch)+' 会保留。'}</p>`);
  show(s?'移除「'+s.title+'」':'工作树',`<p class="tiny dim selectable">${esc(target.tree)}</p>
    <div class="facts">${fact('所属项目',esc(basename(target.base)))}
    ${fact('当前位置',st.detached?'分离头指针 '+esc(st.head.slice(0,7)):'分支 '+esc(st.branch))}
    ${fact('未提交的更改',st.dirty+' 项',st.dirty?'red':'')}
    ${fact('创建后新增的提交',st.ahead==null?'未记录创建基点':st.ahead+' 个')}
    ${fact('未被分支或标签引用的提交',st.unreferenced+' 个',st.unreferenced?'red':'')}
    ${fact('使用此工作树的其他会话',users+' 个')}</div>
    <div class="tiny notes">${notes.join('')}
    ${s?'<p class="dim">此会话的前台或后台进程将停止。'+(lastDraft(s)?'<span class="red">此目录的未保存编辑将丢失。</span>':'')+'</p>':''}</div>
    <div class="row footer">${btn(s?'dismiss':'trees',s?'取消':'返回')}
    ${s?btn('treeKeep','移除会话，保留工作树','',safe?'linebtn':'primary'):''}
    ${safe?btn('treeDelete',s?'移除会话并删除工作树':'删除工作树','','primary'):''}</div>`,
    st.unreferenced?'treeBranchName':'');
}
async function treeBranch(){
  const target=form,name=$('treeBranchName').value.trim(),button=dialog.querySelector('[data-act="treeBranch"]');
  if(!name){$('treeError').textContent='请填写分支名。';return}
  button.disabled=true;
  try{
    const st=await api('treeBranch',{project:target.base,tree:target.tree,name});
    if(form!==target||!dialog.open)return;
    treeDialog(target,st);
    notify('已创建分支 '+name);
  }catch(error){
    if(form===target&&button.isConnected){$('treeError').textContent=message(error);button.disabled=false}
    else notify(message(error));
  }
}
async function treeDelete(){
  const target=form;
  // The dialog may be stale: ask again, and the main process checks once more.
  const st=await api('treeStatus',{project:target.base,tree:target.tree});
  if(target.id&&!session(target.id))return;
  if(st.dirty||st.unreferenced||treeUsers(target)){
    treeDialog(target,st);
    return notify('工作树状态已变化，请重新确认');
  }
  if(target.id){
    await drop(target.id);
    // Removal is refused while a stored session still points at the directory.
    await api('store',{state:{projects,sessions,layout,folded:[...folded]}});
  }
  try{
    await api('treeRemove',{project:target.base,tree:target.tree});
    forget(target.tree);
    notify('已删除工作树 '+target.tree);
  }catch(error){
    notify('未删除工作树：'+message(error)+'\n工作树保留在 '+target.tree);
  }
  if(!target.id)return manageTrees();
}
async function manageTrees(only){
  const scope=projects.includes(only)?[only]:projects,token=form={trees:[]};
  show('管理工作树',empty('正在检查工作树…','box'));
  const found=await Promise.all(scope.map(base=>api('trees',{project:base}).then(
    r=>({base,...r}),error=>({base,error:message(error),trees:[],others:[]}))));
  if(form!==token||!dialog.open)return;
  const list=token.trees=found.flatMap(r=>r.trees.map(st=>({base:r.base,tree:st.path,state:st})));
  // Directories that no listed project claims. Without their repository nothing can be verified.
  const ok=found.filter(r=>!r.error);
  const stray=scope===projects&&ok.length?ok[0].others.filter(dir=>ok.every(r=>r.others.includes(dir))):[];
  const rows=list.map((item,i)=>{
    const users=treeUsers(item);
    return `<div class="treeRow"><div class="tiny selectable">${esc(item.tree)}</div>
      <div class="tiny dim">${esc(basename(item.base))} · ${treeSummary(item.state,users)}</div>
      ${item.state.error?'':'<div class="row tiny"><span class="end"></span>'+btn('treeOpen:'+i,'新建会话','plus')+btn('treeInfo:'+i,'详情与清理','')+'</div>'}</div>`;
  }).join('');
  show('管理工作树',`<p class="tiny dim">AgentTerm 创建的工作树，包括会话已移除但目录仍在的。有未提交更改或未保存到分支的提交时不会提供删除。</p>
    <div class="scroll" id="treeList">${rows||smallNotice(scope.length?'没有由 AgentTerm 创建的工作树。':'请先打开项目。')}
    ${found.filter(r=>r.error).map(r=>smallNotice(basename(r.base)+'：'+r.error)).join('')}
    ${stray.length?`<div class="emptyLabel selectable">另有 ${stray.length} 个目录不属于列表中的任何项目，重新打开其所属项目后可在此管理：<br>${stray.map(esc).join('<br>')}</div>`:''}</div>
    <div class="row footer">${btn('dismiss','关闭')}</div>`);
}
// Editor tabs live with the working directory: `files` is the open list and
// `file` the current one. Contents and drafts stay in memory only.
const opened=v=>v?v.files||(v.files=[]):[];
const drafts=v=>opened(v).filter(f=>f.dirty);
const textOf=f=>f.doc?f.doc.text():f.text;
function forget(project){
  for(const f of opened(views.get(project)))f.doc?.dispose();
  views.delete(project);
}
window.agentTermHasDrafts=()=>[...views.values()].some(v=>drafts(v).length>0);


// One inspector state per physical worktree. In-flight requests update the DOM
// only while their initiating view is still active.
function tabs(v){
  const count=v.git?.files?.length;
  const choices=[['file','文件','folder'],['edit','编辑器','edit'],['review','审阅','diff']];
  $('tabs').innerHTML=choices.map(([id,t,i])=>btn(id,t+(id==='review'&&count?' <span class="badge">'+count+'</span>':''),
    i,'tab '+(id===v.tab?'cur':''))).join('')+
    '<span class="end"></span>'+ib('zoom','expand',zoom?'还原面板':'展开面板')+ib('right','close','关闭面板');
}
function inspector(){
  const ticket=++renderID,s=active(),v=workspace(s);
  if(!s||!layout.inspector)return;
  tabs(v);
  const panel=$('panel');
  if(v.tab==='file'){
    panel.innerHTML=`<div class="tools row"><strong class="clip grow" title="${esc(s.project)}">${esc(basename(s.project))}</strong>
      ${ib('collapse','chevs','折叠所有目录')}${ib('refresh','refresh','重新读取目录')}</div>
      <div class="tree grow scroll" id="tree"></div>`;
    renderTree(s,ticket);
  }else if(v.tab==='edit'){
    editor(s);
  }else{
    panel.innerHTML=empty('正在读取 Git 状态…','branch');
    refreshGit(s,true);
  }
}
function changeTab(tab){
  if(!active())return notify('请先选择会话');
  workspace(active()).tab=tab;
  layout.inspector=true;
  if(pair){pair='';display()}else{sizes();inspector()}
  store();
}
function renderTree(s,ticket){
  const v=workspace(s);
  if(ticket!==renderID||!$('tree'))return;
  const old=$('tree').scrollTop;
  const rows=[];
  v.paths=[];
  function visit(path,indent){
    const children=v.tree.get(path);
    if(!children){
      if(!v.loading)v.loading=new Set();
      rows.push(smallNotice('正在读取…'));
      if(v.loading.has(path))return;
      v.loading.add(path);
      const tree=v.tree,loading=v.loading;
      request(s,'list',{path}).then(list=>tree.set(path,list),e=>tree.set(path,message(e))).finally(()=>{
        loading.delete(path);
        if(v===workspace(active())&&v.tab==='file'&&tree===v.tree)renderTree(active(),renderID);
      });
      return;
    }
    if(typeof children==='string'){rows.push(smallNotice(children));return}
    if(!children.length){rows.push(smallNotice('此目录为空'));return}
    for(const node of children){
      const {dir,name,path}=node,index=v.paths.push(node)-1;
      const isOpen=v.dirs.has(path),chosen=v.file?.path===path,draft=!dir&&drafts(v).some(f=>f.path===path);
      rows.push(`<button class="file ${chosen?'selected':''}" style="padding-left:${7+indent*15+(dir?0:23)}px" data-act="path:${index}" title="${esc(path)}">
        ${dir?ic(isOpen?'down':'right')+'<span class="folderIcon">'+ic('folder')+'</span>':ic('file')}
        <span class="clip grow">${esc(name)}</span>${draft?'<span class="dot on" title="未保存"></span>':''}</button>`);
      if(dir&&isOpen&&indent<60)visit(path,indent+1);
    }
  }
  visit('',0);
  $('tree').innerHTML=rows.join('');
  $('tree').scrollTop=old;
}
const previewKind=path=>/\.(md|markdown|mdown|mkd)$/i.test(path)?'markdown':/\.svg$/i.test(path)?'svg':'';
const shownFile=(v,f)=>workspace(active())===v&&v.tab==='edit'&&v.file===f&&layout.inspector;
function endCompare(f){
  f.compare=false;
  if(f.zoomed){f.zoomed=false;zoom=false;sizes()}
}
function loadFile(f,result){
  f.version=result.version;f.stale=null;f.gone='';f.checked=Date.now();
  endCompare(f);
  if(f.doc)f.doc.load(result.text);else f.base=f.text=result.text;
  f.dirty=false;
}
async function readFile(s,path,force=false,line=0,quiet=false){
  const v=workspace(s),files=opened(v);
  let f=files.find(f=>f.path===path);
  if(f&&!force){
    v.file=f;f.focus=true;
    if(line)f.line=line;
    changeTab('edit');return;
  }
  if(f?.dirty&&!quiet&&!confirm('放弃对 '+path+' 的未保存修改，并从磁盘重新读取？'))return;
  const result=await request(s,'read',{path});
  if(views.get(s.project)!==v)return;
  f=files.find(f=>f.path===path);
  if(f)loadFile(f,result);
  else files.push(f={path,text:result.text,base:result.text,version:result.version,dirty:false,checked:Date.now()});
  f.focus=true;
  if(line)f.line=line;
  if(workspace(active())!==v)return;
  v.file=f;status();changeTab('edit');
}
function closeFile(s,index){
  const v=workspace(s),files=opened(v),f=files[index];
  if(!f||f.saving)return;
  if(f.dirty&&!confirm('关闭 '+f.path+'？\n未保存的修改将丢失。'))return;
  endCompare(f);
  files.splice(index,1);
  f.doc?.dispose();
  if(v.file===f){
    v.file=files[Math.min(index,files.length-1)]||null;
    if(v.file)v.file.focus=true;
  }
  status();inspector();
}
function fileTabs(v){
  const files=opened(v),names=files.map(f=>basename(f.path));
  $('ftabs').innerHTML=files.map((f,i)=>{
    const twin=names.indexOf(names[i])!==names.lastIndexOf(names[i]),parent=f.path.split('/').slice(-2,-1)[0];
    return `<div class="ftab row ${f===v.file?'cur':''}" title="${esc(f.path)}">
      <button class="clip" data-act="tab:${i}">${esc(names[i])}${twin&&parent?' <small>'+esc(parent)+'</small>':''}</button>
      ${f.dirty?'<span class="dot on" title="未保存"></span>':''}${ib('closeTab:'+i,'close','关闭 '+esc(names[i]))}</div>`;
  }).join('');
  $('ftabs').querySelector('.cur')?.scrollIntoView?.({block:'nearest',inline:'nearest'});
}
function notice(f){
  const bar=$('stale');
  if(f.stale)bar.innerHTML=`${ic('alert')}<span class="grow">此文件已在磁盘上被修改，草稿未受影响。</span>
    ${window.agentTermEditor?btn('compare',f.compare?'返回编辑':'对比','','linebtn'):''}
    ${btn('discardDraft','重新读取（放弃草稿）','','linebtn')}${btn('keepDraft','保留草稿','','linebtn')}`;
  else if(f.gone)bar.innerHTML=`${ic('alert')}<span class="grow">无法读取磁盘上的文件，标签页保留最后读到的内容。${esc(f.gone)}</span>`;
  bar.hidden=!f.stale&&!f.gone;
}
function changed(v,f){
  const was=f.dirty;
  f.dirty=f.doc.dirty();
  if(shownFile(v,f)){
    if(f.preview&&previewKind(f.path))return inspector();
    f.update?.();
    if(was!==f.dirty)fileTabs(v);
  }
  if(was!==f.dirty)status();
}
function editor(s){
  const v=workspace(s),f=v.file,panel=$('panel'),monaco=window.agentTermEditor;
  if(!monaco&&window.agentTermEditorLoading){
    panel.innerHTML=empty('正在加载编辑器…','edit');
    window.agentTermEditorLoading.then(()=>{if(workspace(active())===v&&v.tab==='edit'&&layout.inspector)inspector()});
    return;
  }
  if(!f){
    panel.innerHTML=empty('选择文本文件以查看或编辑','edit',btn('file','浏览文件','folder','linebtn')+' '+btn('quickOpen','快速打开 ⌘P','search','linebtn'));
    return;
  }
  if(monaco&&!f.doc){
    // One Monaco model per tab keeps its own undo history, cursor and scroll.
    f.doc=monaco.create(f.path,f.text);
    if(f.dirty)f.doc.touch();
    f.doc.onchange=()=>changed(v,f);
    f.text=f.base=undefined;
  }
  const kind=monaco?previewKind(f.path):'',preview=!!kind&&!!f.preview,compare=!!monaco&&!!f.compare&&!!f.stale;
  panel.innerHTML=`<div class="ftabs row" id="ftabs"></div>
    <div class="tools row"><span class="clip grow" title="${esc(f.path)}">${esc(f.path)}</span>
    ${kind?btn('preview',preview?'编辑':'预览','','linebtn'):''}
    ${ib('reload','refresh','从磁盘重新读取')}${btn('save','保存','','linebtn')}</div>
    <div class="notice row" id="stale" hidden></div>
    <div class="grow editor" id="editorHost">${monaco?'':`<div id="gutter"></div>
    <textarea class="scroll" id="text" wrap="off" aria-label="文件内容" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"></textarea>`}</div>
    <div class="row bar dim tiny"><span id="editStatus" class="clip"></span><span class="end">⌘ S 保存 · ⌘ P 打开</span></div>`;
  fileTabs(v);notice(f);
  if(monaco){
    const host=$('editorHost');
    if(preview)monaco.preview(host,kind,textOf(f));
    else if(compare)monaco.compare(host,f.doc,f.stale.text);
    else monaco.show(host,f.doc,f.line);
    f.line=0;
    f.update=()=>{
      const info=f.doc.info();
      $('editStatus').textContent=f.saving?'正在保存…':(f.dirty?'未保存 · ':'')+
        `行 ${info.line}，列 ${info.column} · 共 ${info.lines} 行 · UTF-8 · ${info.eol} · ${info.language}`;
      document.querySelector('[data-act="save"]').disabled=f.saving||!f.dirty;
    };
    monaco.oncursor=()=>{if(shownFile(v,f))f.update()};
    f.update();
    if(f.focus&&!preview)monaco.focus();
  }else{
    const field=$('text');
    field.value=f.text;
    const update=()=>{
      const count=field.value.split('\n').length;
      if(count!==f.count||!$('gutter').textContent){
        f.count=count;
        $('gutter').textContent=Array.from({length:count},(_,i)=>i+1).join('\n');
      }
      $('editStatus').textContent=f.saving?'正在保存…':f.dirty?'未保存':'UTF-8 · '+count+' 行';
      document.querySelector('[data-act="save"]').disabled=f.saving||!f.dirty;
    };
    f.update=update;
    field.oninput=()=>{
      const was=f.dirty;
      f.text=f.base.includes('\r\n')?field.value.replace(/\n/g,'\r\n'):field.value;
      f.dirty=f.text!==f.base;update();status();
      if(was!==f.dirty)fileTabs(v);
    };
    field.onscroll=()=>{f.scroll=field.scrollTop;$('gutter').scrollTop=field.scrollTop};
    update();
    if(f.line){f.scroll=Math.max(0,(f.line-4)*22);f.line=0}
    field.scrollTop=f.scroll||0;
  }
  f.focus=false;
  checkFile(s,f);
}
async function saveFile(s){
  const v=workspace(s),f=v?.file;
  if(!f?.dirty||f.saving)return;
  const text=textOf(f),{path,version}=f,mark=f.doc?.mark();
  let redraw=false;
  f.saving=true;
  if(shownFile(v,f))f.update();
  try{
    const result=await request(s,'save',{text,path,version});
    f.version=result.version;f.checked=Date.now();
    if(f.doc){f.doc.saved(mark);f.dirty=f.doc.dirty()}
    else{f.base=text;f.dirty=f.text!==text}
    redraw=!!f.stale||!!f.compare;
    f.stale=null;endCompare(f);
    notify('已保存 '+path);status();refreshGit(s);
  }catch(error){
    // A rejected save is usually an external change: look now so the bar can offer the choices.
    f.saving=false;checkFile(s,f,true);
    throw error;
  }finally{
    f.saving=false;
    if(shownFile(v,f)){
      if(redraw){f.focus=true;inspector()}
      else{f.update();fileTabs(v)}
    }
  }
}
// External changes are found by re-reading and comparing the version digest
// when the tab is shown, on window focus and on the refresh timer.
async function checkFile(s,f,force=false){
  const v=workspace(s);
  if(!f||f.checking||f.saving||!force&&Date.now()-f.checked<1500)return;
  const version=f.version;
  let result,failure='';
  f.checking=true;
  try{result=await request(s,'read',{path:f.path})}
  catch(error){failure=message(error)}
  finally{f.checking=false;f.checked=Date.now()}
  if(views.get(s.project)!==v||!opened(v).includes(f)||f.saving||f.version!==version)return;
  const visible=shownFile(v,f);
  if(failure){
    if(f.gone!==failure){f.gone=failure;if(visible)notice(f)}
    return;
  }
  const wasGone=f.gone;
  f.gone='';
  if(result.version===version||f.stale?.version===result.version&&!wasGone){
    if(result.version===version&&f.stale){
      f.stale=null;
      if(f.compare){endCompare(f);if(visible)inspector()}
    }
    if(visible&&(wasGone||!f.stale))notice(f);
    return;
  }
  if(!f.dirty){
    // No draft: follow the disk silently and keep the cursor where it was.
    const field=!f.doc&&visible?$('text'):null,range=field?[field.selectionStart,field.selectionEnd]:null;
    loadFile(f,result);
    if(field){inspector();$('text').setSelectionRange?.(...range)}
    else if(visible){notice(f);f.update?.()}
    return;
  }
  f.stale=result;
  if(!visible)return;
  notice(f);
  if(f.compare&&f.doc)window.agentTermEditor.compare($('editorHost'),f.doc,result.text);
}
function compareDraft(v,f,on){
  if(!on)endCompare(f);
  else{
    f.compare=true;f.preview=false;
    // Side by side needs room: borrow the whole window until the comparison ends.
    if(!zoom&&$('inspector').clientWidth<760){zoom=true;f.zoomed=true;sizes()}
  }
  f.focus=true;inspector();
}
function keepDraft(v,f){
  if(!f.stale)return;
  // The draft now builds on the newer disk version, so the next save may replace it.
  f.version=f.stale.version;
  if(f.doc){
    if(f.doc.text()===f.stale.text)f.doc.saved();else f.doc.touch();
    f.dirty=f.doc.dirty();
  }else{f.base=f.stale.text;f.dirty=f.text!==f.base}
  f.stale=null;endCompare(f);
  f.focus=true;status();inspector();
}
// First changed line of the hunk at the top of the visible diff.
function diffLine(v){
  const panel=$('diff'),rows=[...(panel?.querySelectorAll?.('.line.hunk')||[])];
  let index=0,hunk=-1,to=0;
  if(rows.length){
    const limit=panel.getBoundingClientRect().top+panel.clientHeight/3;
    rows.forEach((row,n)=>{if(row.getBoundingClientRect().top<=limit)index=n});
  }
  for(const line of (v.lastDiff||'').split('\n')){
    const match=line.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
    if(match){
      if(hunk===index)return to;
      hunk++;to=Number(match[1]);
    }else if(hunk>=0){
      if(hunk===index&&(line[0]==='+'||line[0]==='-'))return Math.max(1,to);
      if(line[0]==='+'||line[0]===' ')to++;
    }
  }
  return hunk===index?Math.max(1,to):0;
}
function fuzzy(query,path){
  const base=path.lastIndexOf('/')+1,inName=path.indexOf(query,base);
  if(inName>=0)return 10000-(inName-base)*10-path.length/100;
  const whole=path.indexOf(query);
  if(whole>=0)return 5000-path.length/100;
  let score=0,from=0,last=-2;
  for(const ch of query){
    const at=path.indexOf(ch,from);
    if(at<0)return -1;
    score+=(at===last+1?8:0)+(at>=base?3:0)+(at===0||'/._- '.includes(path[at-1])?5:0)-(at>from?1:0);
    last=at;from=at+1;
  }
  return score-path.length/100;
}
function quickOpen(s){
  const v=workspace(s);
  const loaded=new Set(opened(v).map(f=>f.path));
  for(const list of v.tree.values())if(Array.isArray(list))for(const node of list)if(!node.dir)loaded.add(node.path);
  let all=v.index||[...loaded],note='',pick=0;
  show('打开文件',`<div class="row field">${ic('search')}<input id="quickQuery" placeholder="输入文件名或路径，可加 :行号" autocomplete="off" spellcheck="false"></div>
    <div id="results" class="scroll"></div><p class="tiny dim" id="quickNote"></p>`,'quickQuery');
  const input=$('quickQuery');
  const render=()=>{
    const [,name,number]=input.value.trim().match(/^(.*?)(?::(\d+))?$/);
    const query=name.toLowerCase().replace(/\s+/g,''),line=Number(number)||0,recent=new Set(opened(v).map(f=>f.path)),hits=[];
    for(const path of all){
      const score=query?fuzzy(query,path.toLowerCase()):recent.has(path)?1:0;
      if(score>=0)hits.push([score,path]);
    }
    hits.sort((a,b)=>b[0]-a[0]||a[1].length-b[1].length||(a[1]<b[1]?-1:1));
    v.quick=hits.slice(0,60).map(([,path])=>({path,line}));
    pick=clamp(pick,0,Math.max(0,v.quick.length-1));
    $('results').innerHTML=v.quick.map((hit,i)=>`<button class="item ${i===pick?'active':''}" data-act="openPath:${i}" title="${esc(hit.path)}">
      ${ic('file')}<span class="clip grow">${esc(basename(hit.path))}<small class="clip">${esc(hit.path)}</small></span></button>`).join('')||smallNotice('无匹配文件');
    $('quickNote').textContent=note;
  };
  input.oninput=()=>{pick=0;render()};
  input.onkeydown=event=>{
    if(event.isComposing||event.keyCode===229)return;
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();
      pick=(pick+(event.key==='ArrowDown'?1:-1)+v.quick.length)%Math.max(1,v.quick.length);
      render();
      $('results').querySelector('.active')?.scrollIntoView?.({block:'nearest'});
    }
    if(event.key==='Enter'){event.preventDefault();$('results').querySelectorAll('button')[pick]?.click()}
  };
  render();
  request(s,'files').then(result=>{
    v.index=all=result.files;
    note=result.truncated?'文件较多，仅列出前 '+all.length+' 个。':'';
  },()=>{note='只能在已展开的目录中查找：此目录不是 Git 仓库，或无法列出文件。'})
    .then(()=>{if(dialog.open&&input.isConnected)render()});
}
async function refreshGit(s,force=false){
  const v=workspace(s);
  if(!v||v.refreshing&&!force)return;
  const token=Symbol();v.refreshing=token;
  const oldGit=v.git,oldError=v.gitError,oldScoped=JSON.stringify(v.scoped);
  try{
    const data=await request(s,'status');
    if(v.refreshing!==token)return;
    // A checkpoint scope lists what differs between that checkpoint and the files on disk.
    // Git status cannot tell (a file may be modified before and after), so it is asked each time.
    if(v.scope&&v.tab==='review'&&layout.inspector){
      const scoped=await request(s,'checkpointFiles',{session:s.id,seq:v.scope.seq}).catch(error=>({error:message(error)}));
      if(v.refreshing!==token)return;
      v.scoped={...scoped,session:s.id};
    }
    v.git=data;v.gitError='';
  }catch(error){
    if(v.refreshing!==token)return;
    v.git=null;v.gitError=message(error);
  }
  finally{
    if(v.refreshing!==token)return;
    v.refreshing=null;
    if(workspace(active())!==v)return;
    status();tabs(v);
    if(v.tab!=='review'||!layout.inspector||!$('panel').isConnected)return;
    const changed=JSON.stringify(oldGit)!==JSON.stringify(v.git)||oldError!==v.gitError||!!v.scope&&oldScoped!==JSON.stringify(v.scoped);
    if(force||changed||!$('diff')){
      const focused=document.activeElement?.id==='commit';
      if(focused&&!force)return;
      review(active());
    }else if(v.pick)showDiff(active(),true);
  }
}
const reasons={prompt:'提交提示时',resume:'继续运行时',manual:'手动创建',restore:'恢复前自动保存',discard:'丢弃差异块前自动保存'};
const pad=n=>String(n).padStart(2,'0');
function stamp(ms){
  const d=new Date(ms);
  return pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds());
}
// Scope of the review panel: the working tree as Git sees it, or everything that
// changed since a checkpoint (seq 0 = the latest one, i.e. the last turn).
function scopeBar(v){
  const seg=(act,label,on,title)=>`<button class="seg ${on?'cur':''}" data-act="${act}" title="${title}">${label}</button>`;
  return `<div class="scope row">${seg('scope:work','工作区',!v.scope,'未暂存与已暂存的更改')}
    ${seg('scope:last','上一轮',v.scope&&!v.scope.seq,'自上个检查点以来的改动')}
    ${seg('timeline',v.scope?.seq?'检查点 #'+v.scope.seq:'指定检查点…',!!v.scope?.seq,'自某个检查点以来的改动')}
    <span class="grow"></span>${ib('checkpoint','pin','创建检查点')}${ib('timeline','history','检查点时间线与恢复')}</div>`;
}
function review(s){
  const v=workspace(s),git=v.git;
  const panel=$('panel');
  if(!git){panel.innerHTML=empty(v.gitError||'无法读取仓库','branch',btn('refresh','重试','refresh','linebtn'));return}
  const refresh=`<div class="tools row">${ic('branch')}<span class="clip grow" title="${esc(git.branch)}">${esc(git.branch)}</span>${ib('refresh','refresh','刷新 Git 状态')}</div>`+scopeBar(v);
  if(v.scope){
    // Read-only: no staging, no commit. Inline comments still go to the terminal.
    const data=v.scoped?.session===s.id?v.scoped:null;
    if(!data||data.error){
      v.list=[];v.pick=null;
      panel.innerHTML=refresh+empty(data?data.error:'正在比较检查点…','history',btn('checkpoint','创建检查点','pin','linebtn'));return
    }
    v.list=data.files.map(f=>({...f,scope:true}));
    v.pick=v.list.find(f=>f.path===v.pick?.path)||v.list[0];
    const label=`<div class="groupLabel">自检查点 #${data.seq}（${stamp(data.time)} · ${reasons[data.reason]||''}）以来 · ${v.list.length}</div>`+
      (data.skipped?`<div class="groupLabel">另有 ${data.skipped} 个过大或属于嵌套仓库的未跟踪文件不在比较范围内</div>`:'');
    if(!v.list.length){panel.innerHTML=refresh+label+empty('自此检查点以来没有文件改动','tick');return}
    panel.innerHTML=refresh+`<div class="files scroll">${label}${v.list.map((f,i)=>`<button class="file ${v.pick===f?'selected':''}" data-act="diff:${i}" title="${esc(f.path)}">
      ${ic('file')}<span class="clip grow">${esc(f.path)}</span><span class="mono ${f.kind==='D'?'red':f.kind==='M'?'dim':'green'}">${esc(f.kind)}</span></button>`).join('')}</div>
    <div class="bar row"><span class="clip grow" title="${esc(v.pick.path)}">${esc(basename(v.pick.path))}</span>
      ${v.pick.kind!=='D'?ib('editDiff','file','在编辑器中打开'):''}${btn('restoreAsk:'+data.seq,'恢复到此检查点…','undo','linebtn')}</div>
    <div class="lines scroll grow" id="diff"></div>`;
    showDiff(s);
    return;
  }
  const files=git.files;
  const groups=[false,true].map(flag=>files.filter(f=>flag?f.staged:f.unstaged).map(f=>({...f,group:flag})));
  v.list=groups.flat();
  v.pick=v.list.find(f=>f.path===v.pick?.path&&f.group===v.pick.group)||v.list.find(f=>f.path===v.pick?.path)||v.list[0];
  if(!files.length){panel.innerHTML=refresh+empty('工作区没有更改','tick');return}
  const list=groups.map((group,i)=>group.length?
    `<div class="groupLabel">${i?'已暂存':'未暂存'} · ${group.length}</div>`+
    group.map(f=>`<button class="file ${v.pick===f?'selected':''}" data-act="diff:${v.list.indexOf(f)}" title="${esc(f.path)}">
      ${ic('file')}<span class="clip grow">${esc(f.path)}</span><span class="mono ${f.kind==='D'?'red':f.kind==='M'?'dim':'green'}">${esc(f.kind)}</span></button>`).join(''):'').join('');
  panel.innerHTML=refresh+`<div class="files scroll">${list}</div>
    <div class="bar row"><span class="clip grow" title="${esc(v.pick.path)}">${esc(basename(v.pick.path))}</span>
      ${v.pick.kind!=='D'?ib('editDiff','file','在编辑器中打开'):''}
      ${btn('stage',v.pick.group?'取消暂存':'暂存',v.pick.group?'minus':'plus','linebtn')}</div>
    <div class="lines scroll grow" id="diff"></div>
    <div class="commit col"><input class="field" aria-label="提交信息" id="commit" placeholder="输入提交信息" maxlength="1000">
      <button class="primary" data-act="commit" ${groups[1].length?'':'disabled'}>${ic('check')}${groups[1].length?'提交已暂存更改 ('+groups[1].length+')':'请先暂存文件'}</button></div>`;
  $('commit').value=v.commit;
  $('commit').oninput=e=>v.commit=e.target.value;
  showDiff(s);
}
async function showDiff(s,soft=false){
  const v=workspace(s),f=v.pick,panel=$('diff');
  if(!panel||!f)return;
  if(!soft)panel.textContent='  正在读取差异…';
  let diff,detail={};
  try{
    // Electron answers {text,version,hunks}; the Swift host answers with plain text and gets no hunk buttons.
    const data=f.scope?await request(s,'checkpointDiff',{session:s.id,seq:v.scope?.seq,path:f.path}):
      await request(s,'diff',{path:f.path,staged:f.group,detail:true});
    if(typeof data==='string')diff=data;else{detail=data;diff=data.text}
  }catch(error){diff=message(error)}
  if(!panel.isConnected||v.pick!==f||soft&&v.lastDiff===diff&&v.diffVersion===detail.version)return;
  v.lastDiff=diff;v.diffVersion=detail.version;
  let hunk=0;
  const position=panel.scrollTop;
  let from=0,to=0;
  const lines=diff.split('\n');
  v.lines=[];
  const showLimit=8000;
  const html=lines.slice(0,showLimit).map(line=>{
    let cls='',num='',ref='';
    const match=line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)/);
    if(match){
      from=Number(match[1]);to=Number(match[2]);cls='hunk';
      // Discarding reverts the hunk on disk: unstaged, tracked files only.
      if(detail.hunks&&!f.scope)ref=btn('hunk:'+hunk,f.group?'取消暂存此块':'暂存此块',f.group?'minus':'plus','hunkBtn')+
        (f.group||f.kind==='?'?'':btn('discard:'+hunk,'丢弃此块','undo','hunkBtn danger'));
      hunk++;
    }
    else if((from||to)&&['+','-',' '].includes(line[0])){
      if(line[0]==='+'){cls='add';num=to++}
      else if(line[0]==='-'){cls='del';num=from++}
      else{num=to++;from++}
      if(s.agent!=='shell'&&live(s.id)){
        const index=v.lines.push({num,old:cls==='del',path:f.path})-1;
        ref=ib('comment:'+index,'chat','将行内评论引用到终端','ref primary');
      }
    }
    return `<div class="line ${cls}"><span class="num">${num}</span>${esc(line)}${ref}</div>`;
  }).join('');
  panel.innerHTML=diff?'<div style="min-width:max-content">'+html+(lines.length>showLimit?'仅显示前 8000 行':'')+'</div>':'  无可展示的文本差异';
  panel.scrollTop=position;
  tint(panel,v,diff,f.path).catch(()=>{});
}
// Syntax colours for the diff on screen. The editor bundle tokenizes the new side (context and
// added lines) and the old side (context and removed lines) separately, so each side reads as
// continuous code. Without the bundle, or when the diff changed meanwhile, the plain text stays.
async function tint(panel,v,diff,path){
  const editor=window.agentTermEditor;
  if(!editor?.colorize||!panel.querySelectorAll)return;
  const rows=[...panel.querySelectorAll('.line:not(.hunk)')].map(row=>({row,node:row.childNodes[1]}))
    .filter(item=>item.row.firstChild?.textContent&&item.node?.nodeType===3&&'+- '.includes(item.node.nodeValue[0]));
  if(!rows.length)return;
  const side=skip=>rows.filter(item=>item.node.nodeValue[0]!==skip);
  const fresh=side('-'),old=side('+'),text=list=>list.map(item=>item.node.nodeValue.slice(1)).join('\n');
  const [next,past]=await Promise.all([editor.colorize(text(fresh),path),editor.colorize(text(old),path)]);
  if(!panel.isConnected||v.lastDiff!==diff||next.length!==fresh.length||past.length!==old.length)return;
  const html=new Map();
  old.forEach((item,i)=>html.set(item,past[i]));
  fresh.forEach((item,i)=>html.set(item,next[i]));
  for(const item of rows){
    if(item.node.parentNode!==item.row)continue;
    const span=document.createElement('span');
    span.className='code';
    span.innerHTML=esc(item.node.nodeValue[0])+html.get(item);
    item.row.replaceChild(span,item.node);
  }
}
async function mutateGit(s,op,hunk){
  const v=workspace(s);
  if(v.busy||!v.pick||v.scope)return;
  // A hunk is named by position plus the digest of the diff on screen. The main
  // process rebuilds the patch and refuses when that digest no longer matches.
  const args=op==='commit'?{message:v.commit.trim(),stagedVersion:v.git.stagedVersion}:
    op==='hunk'?{path:v.pick.path,staged:v.pick.group,hunk,version:v.diffVersion}:
    op==='discard'?{path:v.pick.path,hunk,version:v.diffVersion,session:s.id}:{path:v.pick.path};
  if(op==='hunk'||op==='discard'){
    if(!args.version||!Number.isInteger(hunk))return;
    if(op==='discard'&&(v.pick.group||v.pick.kind==='?'||!confirm('丢弃此差异块？\n\n'+v.pick.path+' 中这一块未暂存的修改将从工作区撤销。\n丢弃前会自动创建检查点，可在检查点时间线中恢复。')))return;
  }else if(op==='commit'){
    if(!args.message)return notify('请填写提交信息');
    if(!confirm('提交下列已暂存文件？\n\n'+v.git.files.filter(f=>f.staged).map(f=>f.path).join('\n')+'\n\n'+args.message))return;
  }else op=v.pick.group?'unstage':'stage';
  v.busy=true;
  try{
    const result=await request(s,op,args);
    if(op==='commit'){v.commit='';notify('已提交至本地仓库')}
    if(op==='discard')notify('已丢弃此差异块。丢弃前的状态保存在检查点 #'+result.checkpoint);
    if(op==='stage')v.pick.group=true;
    if(op==='unstage')v.pick.group=false;
  }finally{
    v.busy=false;
    refreshGit(s,true);
  }
}
// ---- Checkpoints -------------------------------------------------------------
async function checkpoint(s){
  const v=workspace(s);
  const made=await request(s,'checkpoint',{session:s.id});
  notify((made.created?'已创建检查点 #'+made.seq:'文件与检查点 #'+made.seq+' 相同，未重复创建')+
    (made.skipped?'。'+made.skipped+' 个过大或属于嵌套仓库的未跟踪文件未纳入':''));
  if(workspace(active())===v&&v.tab==='review'&&layout.inspector)refreshGit(s,true);
}
async function timeline(s){
  const data=await request(s,'checkpoints',{session:s.id});
  if(active()!==s)return;
  const rows=data.list.map(item=>`<div class="cp row"><div class="col grow"><strong>#${item.seq} · ${reasons[item.reason]||''}</strong>
    <span class="tiny dim">${stamp(item.time)} · ${item.changed==null?'改动数未知':item.changed?'相对当前有 '+item.changed+' 个文件不同':'与当前文件一致'}${item.skipped?' · '+item.skipped+' 个文件未纳入':''}</span></div>
    ${btn('scope:'+item.seq,'查看差异','diff','linebtn')}${item.changed===0?'':btn('restoreAsk:'+item.seq,'恢复…','undo','linebtn')}</div>`).join('');
  show('检查点时间线',`<p class="tiny dim">检查点保存此会话工作目录的完整文件状态（不含被 .gitignore 忽略的文件），存放在隐藏引用下，不进入分支历史。助手会话在提交提示时自动创建，每个会话保留最近 50 个。</p>
    ${data.note?'<p class="tiny dim">'+esc(data.note)+'</p>':''}
    <div class="cps scroll">${rows||smallNotice('此会话还没有检查点')}</div>
    <div class="row footer">${btn('dismiss','关闭')}${btn('checkpoint','创建检查点','pin','primary')}</div>`);
}
// Restoring rewrites and deletes files, so the exact plan is shown first. The
// main process recomputes it and refuses when it no longer matches `version`.
async function restoreAsk(s,seq){
  const plan=await request(s,'checkpointPlan',{session:s.id,seq});
  if(active()!==s)return;
  if(!plan.rewrite.length&&!plan.create.length&&!plan.remove.length&&!plan.fresh.length)
    return notify('当前文件与检查点 #'+seq+' 一致，无需恢复');
  form={restore:{session:s.id,seq,version:plan.version,fresh:plan.fresh.length}};
  const names=(title,list,cls='')=>list.length?`<div class="groupLabel ${cls}">${title} · ${list.length}</div><div class="planList selectable">${
    list.slice(0,8).map(file=>'<div class="clip" title="'+esc(file)+'">'+esc(file)+'</div>').join('')}${list.length>8?'<div class="dim">… 以及另外 '+(list.length-8)+' 个</div>':''}</div>`:'';
  show('恢复文件到检查点 #'+seq,`<p class="tiny">将改写 <b>${plan.rewrite.length}</b> 个文件，重新创建 <b>${plan.create.length}</b> 个，删除 <b>${plan.remove.length+plan.fresh.length}</b> 个。</p>
    <p class="tiny dim">只恢复文件：不改动 HEAD、分支和暂存区，不删除对话，不触碰被 .gitignore 忽略的文件。恢复前会自动创建一个检查点，之后可在时间线中恢复它来撤销。</p>
    ${names('将改写',plan.rewrite)}${names('将重新创建',plan.create)}${names('将删除（已被 Git 跟踪）',plan.remove,'red')}
    ${names('将删除：检查点之后新增的未跟踪文件',plan.fresh,'red')}
    ${plan.fresh.length?`<label class="row tiny check"><input type="checkbox" id="dropFresh" checked>删除这 ${plan.fresh.length} 个新增的未跟踪文件（取消勾选则保留）</label>`:''}
    ${plan.skipped?`<p class="tiny dim">${plan.skipped} 个过大或属于嵌套仓库的未跟踪文件不在检查点范围内，不会被改动。</p>`:''}
    <div class="row footer">${btn('dismiss','取消')}${btn('restore','恢复文件','undo','primary danger')}</div>`);
}
async function restore(s){
  const v=workspace(s),target=form.restore;
  if(!target||target.session!==s.id||v.busy)return;
  form={};
  const keepFresh=target.fresh>0&&$('dropFresh').checked===false;
  v.busy=true;
  try{
    const done=await request(s,'checkpointRestore',{session:s.id,seq:target.seq,version:target.version,keepFresh});
    notify('已恢复到检查点 #'+done.seq+'：改写 '+done.rewritten+'、重新创建 '+done.created+'、删除 '+done.removed+' 个文件'+
      (done.kept?'，保留 '+done.kept+' 个新增文件':'')+'。如需撤销，在时间线恢复检查点 #'+done.undo);
  }finally{
    v.busy=false;
    v.tree=new Map();v.loading=new Set();
    if(workspace(active())===v){if(v.tab==='review')refreshGit(s,true);else if(v.tab==='file')inspector()}
  }
}


// Session and project management: menus, inbox, ordering, archive and the path bar.
// The popup lives outside the skeleton so that neither host page has to declare it.
const pop=document.createElement('div');
pop.id='menu';pop.hidden=true;
(document.body||document.documentElement).append(pop);
// items: [action,label,icon,class,disabledReason] or null for a separator.
function popup(title,items,at){
  pop.innerHTML=`<div role="menu" aria-label="${esc(title)}"><div class="menuTitle clip">${esc(title)}</div>${items.map(item=>!item?'<hr>':
    `<button role="menuitem" class="item ${item[3]||''}" data-act="${item[0]}" ${item[4]?'disabled title="'+esc(item[4])+'"':''}>${ic(item[2])}<span class="clip grow">${esc(item[1])}</span></button>`).join('')}</div>`;
  menuOrigin=document.activeElement;
  pop.hidden=false;
  const from=at?.getBoundingClientRect?.(),box=pop.getBoundingClientRect?.()||{width:0,height:0};
  pop.style.left=clamp(from?from.left:at?.x||0,4,innerWidth-box.width-4)+'px';
  pop.style.top=clamp(from?from.bottom+2:at?.y||0,4,(window.innerHeight||800)-box.height-4)+'px';
  pop.querySelector('button:not(:disabled)')?.focus();
}
function closeMenu(restore){
  if(pop.hidden)return;
  pop.hidden=true;pop.innerHTML='';
  if(restore&&menuOrigin?.isConnected)menuOrigin.focus();
  menuOrigin=null;
}
function sessionItems(s){
  const on=alive(s.id),here=s.id===current||s.id===pair,manual=layout.sort==='manual'&&!s.archived;
  const list=visible(s.base).filter(other=>!!other.pinned===!!s.pinned),at=list.indexOf(s);
  return [
    ['select:'+s.id,here?'已在当前视图':on?'切换到会话':'打开会话（启动进程）','terminal','',here?'此会话已经显示在主区':''],
    ['pairWith:'+s.id,'在分屏中打开','split','',!current?'先打开一个会话，才能并排显示第二个':here?'此会话已经显示在主区':''],
    null,
    ['rename:'+s.id,'重命名…','edit'],
    ['pinSession:'+s.id,s.pinned?'取消置顶':'置顶','pin','',s.archived?'已归档的会话不能置顶':''],
    ['duplicateSession:'+s.id,'复制为新会话','copy'],
    ...(manual?[['moveUp:'+s.id,'上移','up','',at>0?'':'已在最前'],['moveDown:'+s.id,'下移','arrowDown','',at<list.length-1?'':'已在最后']]:[]),
    null,
    on?['stopSession:'+s.id,'停止进程，保留会话','stop']:['startSession:'+s.id,running.has(s.id)?'重新启动':'启动','refresh'],
    ['archiveSession:'+s.id,s.archived?'取消归档':'归档','archive'],
    null,
    ['revealSession:'+s.id,'在'+finder+'中显示工作目录','reveal'],
    ['copySessionPath:'+s.id,'复制工作目录路径','copy'],
    ['sessionInfo:'+s.id,'会话信息','info'],
    null,
    ['close:'+s.id,'停止并移除会话…','trash','red']
  ];
}
function projectItems(index){
  const p=projects[index],count=sessions.filter(s=>s.base===p).length;
  const order=shown().filter(i=>pins.has(projects[i])===pins.has(p)),at=order.indexOf(index);
  return [
    ['new:'+index,'新建会话…','plus'],
    ['fold:'+index,folded.has(p)?'展开':'折叠',folded.has(p)?'down':'right'],
    null,
    ['renameProject:'+index,'重命名显示名…','edit'],
    ['pinProject:'+index,pins.has(p)?'取消置顶':'置顶','pin'],
    ['projectUp:'+index,'上移','up','',at>0?'':'已在最前'],
    ['projectDown:'+index,'下移','arrowDown','',at<order.length-1?'':'已在最后'],
    null,
    ['revealProject:'+index,'在'+finder+'中显示','reveal'],
    ['copyProject:'+index,'复制路径','copy'],
    ['trees:'+index,'管理工作树','box'],
    null,
    ['closeAll:'+index,'关闭全部会话…','close','',count?'':'此项目没有会话'],
    ['removeProject:'+index,'从列表移除项目…','trash','red']
  ];
}
const sortItems=()=>[['manual','手动排序（可拖拽）'],['recent','最近活动在前'],['state','状态优先（等待处理在前）']]
  .map(([id,text])=>['sortBy:'+id,text,layout.sort===id?'check':'sort']);
async function copy(text,what='路径'){
  if(window.agentTermCopy)await window.agentTermCopy(text);
  else{
    // The window denies every permission request, so the async clipboard is only the fallback.
    const field=document.createElement('textarea');
    field.value=text;field.style.cssText='position:fixed;opacity:0;pointer-events:none';
    document.body.append(field);field.select();
    const done=document.execCommand('copy');
    field.remove();
    if(!done)await navigator.clipboard.writeText(text);
  }
  notify('已复制'+what);
}
// The main process only opens existing directories at, above or below an authorised project.
const reveal=path=>api('reveal',{path});
function inboxDialog(){
  const list=inbox();
  show('等待处理'+(list.length?' · '+list.length:''),(list.length?'<div class="scroll inboxList">'+list.map(({s,p})=>
    btn('select:'+s.id,logo(agents.indexOf(s.agent))+`<span class="clip grow">${esc(s.title)}${s.archived?' <small class="inline">已归档</small>':''}
      <small class="wrap">${esc(label(s.base))} · ${esc(p.hint)}</small></span>
      <span class="col waitcol"><span class="state s-${p.key}">${ic(p.icon)}<b>${p.label}</b></span><small>${p.sure?'':'至少 '}${span(Date.now()-p.at)}</small></span>`,'','item')).join('')+'</div>':
    empty('没有需要你处理的会话','tick'))+
    `<p class="tiny dim">这里只列出需要你操作的会话，等待最久的排在最前：待审批、已完成未读、有通知、异常退出。运行中和空闲的会话不会出现。</p>
    <div class="row footer">${btn('legend','状态说明','info')}${btn('dismiss','关闭','','linebtn')}</div>`);
}
function legendRows(){
  const row=([key,def])=>`<div class="legend row"><span class="state s-${key}">${ic(def.icon)}<b>${def.label}</b></span>
    <span class="grow tiny">${def.mean}<br><span class="dim">适用：${def.who}</span></span></div>`;
  const all=Object.entries(phases);
  return `<h4>需要你处理（计入「等待处理」）</h4>${all.filter(entry=>entry[1].need).map(row).join('')}
    <h4>不需要你处理</h4>${all.filter(entry=>!entry[1].need).map(row).join('')}`;
}
function legend(){
  show('状态说明',`<p class="tiny dim">每个状态都有自己的图标形状，不只靠颜色区分。把鼠标停在会话上可以看到完整含义和已持续的时间。</p>${legendRows()}
    <p class="tiny dim">状态来源：Claude Code 通过只对该会话生效的 hooks 上报，信息最完整。Codex、Grok Build 和 Gemini CLI 没有接入 hooks，只能识别终端发出的通知，所以只有「在线」和「有通知」。Shell 只显示进程是否在运行。</p>
    <div class="row footer">${btn('inbox','查看等待处理','inbox')}${btn('dismiss','关闭','','linebtn')}</div>`);
}
function info(s){
  const p=phase(s),item=running.get(s.id),tree=s.base!==s.project;
  const fact=(name,value)=>`<div class="row fact"><span class="dim">${name}</span><span class="end selectable value">${value}</span></div>`;
  const time=ms=>ms?esc(new Date(ms).toLocaleString('zh-CN',{hour12:false})):'未记录';
  const source={claude:'会话级 hooks，状态最完整',shell:'只显示进程是否在运行'}[s.agent]||'仅识别终端通知，状态有限';
  show('会话信息',`<div class="facts">${fact('名称',esc(s.title))}
    ${fact('助手类型',agentNames[agents.indexOf(s.agent)]+' · '+source)}
    ${fact('所属项目',esc(label(s.base)))}
    ${fact('工作目录',esc(s.project))}
    ${fact('独立工作树',tree?'是，改动与项目目录隔离':'否，与项目目录相同')}
    ${fact('创建时间',s.created?time(s.created):'未记录（由旧版本创建）')}
    ${fact('最近活动',time(s.used))}
    ${fact('进程',item?item.code==null?'运行中，已连接到此窗口':'已退出（'+esc(item.code)+'）':states.has(s.id)?'后台运行，未连接到此窗口':'未运行')}
    ${fact('状态',`<span class="state s-${p.key}">${ic(p.icon)}<b>${p.label}</b></span>`)}
    ${fact('标记',[s.pinned?'已置顶':'',s.archived?'已归档':''].filter(Boolean).join('、')||'无')}</div>
    <p class="tiny dim">${esc(tip(p))}</p>
    <div class="row footer">${btn('revealSession:'+s.id,'在'+finder+'中显示','reveal')}${btn('copySessionPath:'+s.id,'复制路径','copy')}${btn('dismiss','关闭','','linebtn')}</div>`);
}
function leave(id){
  if(current===id){current=pair;pair=''}
  else if(pair===id)pair='';
  zoom=false;
}
// Stops the process and keeps the session in the list. Nothing on disk changes.
async function halt(s){
  await api('terminate',{id:s.id});
  dispose(s.id);leave(s.id);display();
}
async function stopSession(s){
  if(!confirm('停止「'+s.title+'」的进程？\n终端里正在运行的程序会被结束。会话保留在列表中，可随时重新启动。\n不会删除本地文件。'))return;
  await halt(s);
  notify('已停止进程，会话「'+s.title+'」保留在列表中');
}
function shelve(s){
  s.archived=true;s.pinned=false;
  leave(s.id);store();display();
  notify('已归档「'+s.title+'」，可在侧栏底部的「已归档」中找到');
}
function archive(s){
  if(s.archived){s.archived=false;store();sidebar();return notify('已取消归档「'+s.title+'」')}
  if(!alive(s.id))return shelve(s);
  form={id:s.id};
  show('归档「'+s.title+'」',`<p>此会话的进程仍在运行。归档只是把会话从主列表收起，不会删除任何文件。</p>
    <p class="tiny dim">保持运行时，进程继续在后台工作，需要你处理时仍会出现在「等待处理」里。</p>
    <div class="row footer">${btn('dismiss','取消')}${btn('archiveKeep','保持运行并归档','','linebtn')}${btn('archiveStop','停止进程并归档','','primary')}</div>`);
}
async function duplicate(s){
  // A worktree that has since been removed cannot host another session.
  if(s.base!==s.project)await api('treeStatus',{project:s.base,tree:s.project});
  const id=crypto.randomUUID(),now=Date.now();
  sessions.splice(sessions.indexOf(s)+1,0,{id,base:s.base,project:s.project,agent:s.agent,title:(s.title+' 副本').slice(0,60),created:now,used:now});
  store();select(id);
}
function openPair(s){
  if(!current)return select(s.id);
  if(s.id===current||s.id===pair)return notify('此会话已经显示在主区');
  pair=s.id;layout.inspector=false;zoom=false;display();
}
// Manual order is the stored order. Leaving another order first freezes what is on screen.
function freeze(base){
  if(layout.sort==='manual')return;
  for(const p of base?[base]:projects){
    const list=visible(p),slots=sessions.map((s,i)=>s.base===p&&!s.archived?i:-1).filter(i=>i>=0);
    slots.forEach((slot,i)=>sessions[slot]=list[i]);
  }
  layout.sort='manual';
  notify('已切换为手动排序');
}
const droppable=(from,to)=>{
  const [kind,a]=from.split(':'),[other,b]=to.split(':');
  if(kind!==other||a===b)return false;
  if(kind==='p')return !!projects[a]&&!!projects[b]&&pins.has(projects[a])===pins.has(projects[b]);
  const x=session(a),y=session(b);
  return !!x&&!!y&&x.base===y.base&&!x.archived&&!y.archived&&!!x.pinned===!!y.pinned;
};
// from/to: "s:<session id>" or "p:<project index>". Moves `from` next to `to`.
function reorder(from,to,after){
  if(!droppable(from,to))return false;
  const [kind,a]=from.split(':'),b=to.split(':')[1];
  if(kind==='s'){
    const x=session(a),y=session(b);
    freeze(x.base);
    sessions=sessions.filter(s=>s!==x);
    sessions.splice(sessions.indexOf(y)+(after?1:0),0,x);
  }else{
    const x=projects[a],y=projects[b];
    projects=projects.filter(p=>p!==x);
    projects.splice(projects.indexOf(y)+(after?1:0),0,x);
  }
  store();sidebar();
  return true;
}
function shift(s,step){
  const list=visible(s.base).filter(other=>!!other.pinned===!!s.pinned),target=list[list.indexOf(s)+step];
  if(target)reorder('s:'+s.id,'s:'+target.id,step>0);
}
function shiftProject(index,step){
  const order=shown().filter(i=>pins.has(projects[i])===pins.has(projects[index])),target=order[order.indexOf(index)+step];
  if(target!=null)reorder('p:'+index,'p:'+target,step>0);
}
// Plain sessions share one confirmation. Each worktree session still goes through its status dialog.
async function closeAll(p){
  const list=sessions.filter(s=>s.base===p),plain=list.filter(s=>s.base===s.project),trees=list.filter(s=>s.base!==s.project);
  if(!list.length)return true;
  if(plain.length&&!confirm('关闭「'+label(p)+'」的 '+plain.length+' 个会话？\n\n'+plain.map(s=>'· '+s.title).join('\n')+
    '\n\n这些会话的前台或后台进程将停止。不会删除本地文件。'+(views.get(p)?.file?.dirty?'\n此目录的未保存编辑将丢失。':'')+
    (trees.length?'\n另有 '+trees.length+' 个工作树会话，接下来逐个显示工作树状态后再处理。':'')))return false;
  for(const s of plain)if(session(s.id))await drop(s.id);
  for(const s of trees){
    if(!session(s.id))continue;
    await remove(s.id);
    while(dialog.open){
      const before=new Set(jobs);
      await new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
      await Promise.all([...jobs].filter(job=>!before.has(job)));
    }
    if(session(s.id)){notify('已停止批量关闭，「'+s.title+'」仍保留');return false}
  }
  return true;
}
async function removeProject(p){
  if(sessions.some(s=>s.base===p)&&(!await closeAll(p)||sessions.some(s=>s.base===p)))return;
  if(!confirm('从列表移除 '+p+'？\n不会删除本地文件，之后可以重新打开。'))return;
  folded.delete(p);pins.delete(p);names.delete(p);
  projects=projects.filter(other=>other!==p);
  sidebar();welcome();store();
}
// Actions added by session and project management. Returns true when the action was handled here.
async function manage(key,arg,button){
  const i=Number(arg),t=session(arg),p=projects[i],s=active();
  const own=['sessionMenu','pinSession','duplicateSession','pairWith','moveUp','moveDown','stopSession','startSession','archiveSession','revealSession','copySessionPath','sessionInfo'];
  const mine=['projectMenu','renameProject','pinProject','projectUp','projectDown','revealProject','copyProject','closeAll','removeProject'];
  if(own.includes(key)&&!t||mine.includes(key)&&!p)return true;
  switch(key){
    case 'sessionMenu':popup(t.title,sessionItems(t),button);return true;
    case 'projectMenu':popup(label(p),projectItems(i),button);return true;
    case 'sortMenu':popup('会话排序',sortItems(),button);return true;
    case 'sortBy':
      if(!Object.hasOwn(sortNames,arg||''))return true;
      if(arg==='manual')freeze();
      layout.sort=arg;store();sidebar();return true;
    case 'inbox':inboxDialog();return true;
    case 'legend':legend();return true;
    case 'shelf':shelf=!shelf;sidebar();return true;
    case 'clearFilter':filter='';$('filter').value='';sidebar();return true;
    case 'pinSession':t.pinned=!t.pinned&&!t.archived;store();sidebar();return true;
    case 'duplicateSession':await duplicate(t);return true;
    case 'pairWith':openPair(t);return true;
    case 'moveUp':case 'moveDown':shift(t,key==='moveUp'?-1:1);return true;
    case 'stopSession':if(alive(t.id))await stopSession(t);return true;
    case 'startSession':if(!live(t.id)){dispose(t.id);select(t.id)}return true;
    case 'archiveSession':archive(t);return true;
    case 'archiveKeep':case 'archiveStop':{
      const target=session(form.id);
      if(!target)return true;
      if(key==='archiveStop')await halt(target);
      shelve(target);return true;
    }
    case 'revealSession':await reveal(t.project);return true;
    case 'copySessionPath':await copy(t.project);return true;
    case 'sessionInfo':info(t);return true;
    case 'renameProject':{
      const name=await ask('项目显示名（只改列表中的名称，不改磁盘目录；留空恢复目录名）',label(p));
      if(name==null||!projects.includes(p))return true;
      if(name.trim()&&name.trim()!==basename(p))names.set(p,name.trim().slice(0,60));else names.delete(p);
      store();sidebar();status();return true;
    }
    case 'pinProject':if(pins.has(p))pins.delete(p);else pins.add(p);store();sidebar();return true;
    case 'projectUp':case 'projectDown':shiftProject(i,key==='projectUp'?-1:1);return true;
    case 'revealProject':await reveal(p);return true;
    case 'copyProject':await copy(p);return true;
    case 'closeAll':await closeAll(p);return true;
    case 'removeProject':await removeProject(p);return true;
    case 'crumb':{
      const part=crumbs(cwd(s))[i];
      if(part)await reveal(part.path);
      return true;
    }
    case 'crumbMenu':
      if(s)popup('工作目录',[...crumbs(cwd(s)).map((part,n)=>['crumb:'+n,part.path,'folder']),null,['copyCwd','复制完整路径','copy']],button);
      return true;
    case 'copyCwd':if(s)await copy(cwd(s),'完整路径');return true;
  }
  return false;
}
function search(mode){
  searchMode=mode;
  show(mode==='split'?'选择另一个会话':'搜索与命令',
    `<div class="row field">${ic('search')}<input id="query" placeholder="输入会话名、项目或命令" autocomplete="off"></div><div id="results" class="scroll"></div>`,'query');
  $('query').oninput=results;
  results();
}
function results(){
  const q=$('query').value.toLowerCase().trim();
  const split=searchMode==='split';
  const choices=sessions.filter(s=>(!split||current!==s.id)&&
    [s.title,s.agent,s.project,s.base,label(s.base)].some(text=>text.toLowerCase().includes(q)));
  const ops=split?[['newPair','新建并排 Shell','terminal']]:
    [['new','新建会话','plus'],['open','打开项目','folderPlus'],['inbox','等待处理的会话','inbox'],['file','浏览文件','folder'],
     ['review','审阅更改','diff'],['checkpoint','创建检查点','pin'],['timeline','检查点时间线','history'],['trees','管理工作树','box'],['split',pair?'退出分屏':'平铺会话','split'],['legend','状态说明','info'],['help','使用指南','keyboard']];
  $('results').innerHTML=choices.map(s=>btn((split?'pair:':'select:')+s.id,logo(agents.indexOf(s.agent))+
    `<span class="clip grow">${esc(s.title)}<small>${esc(label(s.base))} · ${agentNames[agents.indexOf(s.agent)]}${s.archived?' · 已归档':''}</small></span>
      ${phase(s).html}`,'','item')).join('')+
    ops.filter(([,text])=>text.includes(q)).map(args=>btn(...args,'item')).join('')||smallNotice('无匹配结果');
}
function help(){
  show('使用指南',`<p class="dim">选择项目并启动本机 Shell 或已安装的 Agent CLI。终端直接接收输入，会话切换不会中断命令。</p>
    <p class="dim">退出应用后，终端可在后台继续运行。再次点击已有会话可重连，若进程已结束则重新启动。</p>
    <p class="dim">管理会话和项目：右键点击侧栏里的会话或项目，或点它右侧的「⋯」。会话可以重命名、置顶、复制、分屏、停止进程、归档、移除；项目可以改显示名、置顶、排序、关闭全部会话、从列表移除。这些操作都不会删除磁盘上的文件。移除工作树会话时会显示未提交的更改和未保存到分支的提交，只有干净的工作树才能一并删除。</p>
    <p class="dim">底部状态栏的路径每一段都可以点击，在${finder}中打开对应的文件夹。</p>
    ${[['⌘ O','打开项目'],['⌘ N','新建会话'],['⌘ K','搜索与命令'],['⌘ B / ⌘ J','项目侧栏 / 工作面板'],['⌘ D','分屏 / 退出分屏'],['⌘ F','终端或编辑器内查找'],['⌘ S','保存当前文件'],['⌘ P','快速打开文件']].map(([k,t])=>'<div class="row item">'+t+'<kbd class="end">'+k+'</kbd></div>').join('')}
    <p class="dim tiny">审阅面板可按文件或按差异块暂存与取消暂存，也可丢弃未暂存的差异块。范围可切换为「上一轮」或某个检查点以来的改动。检查点时间线可把文件恢复到某个检查点，恢复和丢弃前都会先自动保存一个检查点。在 Agent 终端中，可通过审阅面板的行号按钮添加评论。评论只会填入输入区，请检查后再回车。</p>
    ${legendRows()}`);
}
async function dispatch(action,button){
  if(!ready)return;
  const [key,arg]=action.split(':'),i=Number(arg),s=active(),v=workspace(s);
  if(dialog.open&&!['agent','mode','create','treeBranch'].includes(key))dialog.close();
  if(await manage(key,arg,button))return;
  switch(key){
    case 'dismiss':return;
    case 'open':return openProject();
    case 'new':return newSession(projects[i]||s?.base||projects[0]);
    case 'quick':return newSession(s?.base||projects[0],i);
    case 'agent':case 'mode':
      form[key]=i;
      for(const b of button.parentNode.children)b.classList.toggle('active',b===button);
      if($('modeHelp'))$('modeHelp').textContent=form.mode?detachedHelp:'同一项目下的普通会话共享工作目录。';
      if($('branch'))$('branch').hidden=!form.mode;
      return;
    case 'create':return launch();
    case 'select':return select(arg);
    case 'next':return next();
    case 'share':{const text=form.share;form.share='';return share(text,arg);}
    case 'close':if(arg||current)return remove(arg||current);return;
    case 'restart':
      if(!live(arg)){dispose(arg);display()}return;
    case 'rename':{
      const target=session(arg||current);
      if(!target)return;
      const name=(await ask('会话名称',target.title))?.trim();
      if(name){target.title=name.slice(0,60);if(running.has(target.id))heading(target);sidebar();store()}
      return;
    }
    case 'fold':{
      const p=projects[i];if(folded.has(p))folded.delete(p);else folded.add(p);
      sidebar();store();return;
    }
    case 'left':
      if(layout.inspector&&innerWidth<=910&&current){layout.inspector=false;layout.sidebar=true;zoom=false;sizes();store();return}
      if(pair&&innerWidth<=1060){pair='';layout.sidebar=true;display()}
      else layout.sidebar=!layout.sidebar;
      zoom=false;sizes();store();return;
    case 'right':
      if(!s)return notify('请先选择会话');
      layout.inspector=!layout.inspector;
      if(layout.inspector)pair='';
      zoom=false;display();store();return;
    case 'zoom':zoom=!zoom;sizes();tabs(v);if(!zoom)running.get(current)?.term?.focus();return;
    case 'search':return search('search');
    case 'help':return help();
    case 'split':
      if(!s)return notify('请先启动一个终端');
      if(pair){pair='';layout.inspector=true;display()}else search('split');
      return;
    case 'newPair':
      pair=crypto.randomUUID();
      sessions.unshift({id:pair,agent:'shell',title:'Shell · '+basename(s.base),project:s.project,base:s.base});
      store();layout.inspector=false;zoom=false;display();return;
    case 'pair':pair=arg;layout.inspector=false;zoom=false;display();return;
    case 'file':case 'edit':case 'review':return changeTab(key);
    case 'path':{
      const node=v.paths[i];
      if(!node.dir)return readFile(s,node.path);
      if(v.dirs.has(node.path))v.dirs.delete(node.path);else v.dirs.add(node.path);
      renderTree(s,renderID);return;
    }
    case 'collapse':v.dirs.clear();renderTree(s,renderID);return;
    case 'refresh':
      if(v.tab==='file'){v.tree=new Map();v.loading=new Set();renderTree(s,renderID)}
      else refreshGit(s,true);
      return;
    case 'reload':if(v?.file)return readFile(s,v.file.path,true);return;
    case 'save':if(v?.tab==='edit')return saveFile(s);return;
    case 'tab':if(opened(v)[i]){v.file=opened(v)[i];v.file.focus=true;inspector()}return;
    case 'closeTab':return closeFile(s,i);
    case 'quickOpen':if(!s)return notify('请先选择会话');return quickOpen(s);
    case 'openPath':{
      const hit=v?.quick?.[i];
      if(hit)return readFile(s,hit.path,false,hit.line);
      return;
    }
    case 'preview':if(v?.file){v.file.preview=!v.file.preview;v.file.focus=true;inspector()}return;
    case 'compare':if(v?.file?.stale)return compareDraft(v,v.file,!v.file.compare);return;
    case 'keepDraft':if(v?.file)return keepDraft(v,v.file);return;
    case 'discardDraft':if(v?.file)return readFile(s,v.file.path,true,0,true);return;
    case 'diff':{
      v.pick=v.list[i];
      const y=document.querySelector('.files').scrollTop;
      review(s);
      document.querySelector('.files').scrollTop=y;return;
    }
    case 'editDiff':return readFile(s,v.pick.path,false,i||diffLine(v));
    case 'stage':case 'commit':return mutateGit(s,key);
    case 'hunk':case 'discard':return mutateGit(s,key,i);
    case 'scope':
      if(!s)return notify('请先选择会话');
      v.scope=arg==='work'?null:{seq:arg==='last'?0:i};
      v.scoped=null;v.lastDiff=null;
      if(v.tab!=='review'||!layout.inspector)return changeTab('review');
      if(v.scope)review(s);
      return refreshGit(s,true);
    case 'checkpoint':if(s)return checkpoint(s);return notify('请先选择会话');
    case 'timeline':if(s)return timeline(s);return notify('请先选择会话');
    case 'restoreAsk':if(s&&Number.isInteger(i))return restoreAsk(s,i);return;
    case 'restore':if(s)return restore(s);return;
    case 'trees':return manageTrees(projects[i]);
    case 'treeKeep':{
      const target=form;
      await drop(target.id);
      return notify('会话已移除，工作树保留在 '+target.tree);
    }
    case 'treeBranch':return treeBranch();
    case 'treeDelete':return treeDelete();
    case 'treeInfo':case 'treeOpen':{
      const item=form.trees?.[i];
      if(!item)return;
      if(key==='treeOpen')return newSession(item.base,3,item.tree);
      return treeDialog(item,await api('treeStatus',{project:item.base,tree:item.tree}));
    }
    case 'comment':{
      if(!s||s.agent==='shell'||!live(s.id))return;
      const {num,old,path}=v.lines[i];
      const text=(await ask(path+':'+num+' · 添加评论到当前终端（不回车）',''))?.trim();
      if(!text||current!==s.id||!live(s.id))return;
      const line=('请检查 '+path+':'+num+(old?'（删除前）':'')+'，'+text).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/gu,' ');
      const item=running.get(s.id);
      zoom=false;sizes();item.term.focus();item.term.write(line);
      return;
    }
  }
}
function run(action,button){
  const job=dispatch(action,button).catch(e=>{
    if(dialog.open)alert(message(e));else notify(message(e))
  });
  // closeAll waits for the action a worktree dialog started before moving on.
  jobs.add(job);
  job.finally(()=>jobs.delete(job));
}
document.addEventListener('contextmenu',e=>{
  if(dialog.open)return;
  // Keyboard-invoked menus arrive without a pointer position: anchor them to the element.
  const at=e.clientX||e.clientY?{x:e.clientX,y:e.clientY}:e.target;
  const folder=e.target.closest('.prow')?.querySelector('[data-act^="fold:"]');
  const index=folder?Number(folder.dataset.act.split(':')[1]):-1;
  if(projects[index]){
    e.preventDefault();
    popup(label(projects[index]),projectItems(index),at);
    return;
  }
  if(e.target.closest('.crumbs')&&active()){e.preventDefault();run('crumbMenu',at);return}
  const anchor=e.target.closest('.srow')?.querySelector('.session[data-act^="select:"]');
  const target=anchor&&session(anchor.dataset.act.split(':')[1]);
  if(!target)return;
  e.preventDefault();
  popup(target.title,sessionItems(target),at);
});
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-act]');
  // A menu closes on any choice, except when the choice opens another menu.
  if(button?.closest('#menu')||!button?.dataset.act.match(/^(sessionMenu|projectMenu|sortMenu|crumbMenu)\b/))closeMenu();
  if(button&&!button.disabled)run(button.dataset.act,button);
});
document.addEventListener('pointerdown',e=>{if(!e.target.closest?.('#menu'))closeMenu()},true);
window.addEventListener('blur',()=>closeMenu());
pop.addEventListener('keydown',e=>{
  const items=[...pop.querySelectorAll('button:not(:disabled)')],at=items.indexOf(document.activeElement);
  const to={ArrowDown:at+1,ArrowUp:at<0?-1:at-1,Home:0,End:-1}[e.key];
  if(to!=null){e.preventDefault();e.stopPropagation();items.at(to%items.length)?.focus()}
  else if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();e.stopPropagation();closeMenu(true)}
});
// Hover text carries a duration, so it is rebuilt when the pointer arrives rather than on a timer.
document.addEventListener('mouseover',e=>{
  const row=e.target.closest?.('[data-sid]'),s=row&&session(row.dataset.sid);
  if(s)row.title=s.title+' · '+tip(phase(s))+' · 右键或 ⋯ 管理';
});
// Drag to reorder: sessions within their project, projects among themselves.
document.addEventListener('dragstart',e=>{
  const row=e.target.closest?.('[data-drag]');
  if(!row)return;
  drag=row.dataset.drag;closeMenu();
  e.dataTransfer.effectAllowed='move';
  // Dropping onto a terminal or another app must not paste a path.
  e.dataTransfer.setData('text/plain','');
});
const dropSide=(e,row)=>{const box=row.getBoundingClientRect();return e.clientY>box.top+box.height/2};
function clearDrop(){for(const row of document.querySelectorAll('.dropBefore,.dropAfter'))row.classList.remove('dropBefore','dropAfter')}
document.addEventListener('dragover',e=>{
  const row=drag&&e.target.closest?.('[data-drag]');
  clearDrop();
  if(!row||!droppable(drag,row.dataset.drag))return;
  e.preventDefault();e.dataTransfer.dropEffect='move';
  row.classList.add(dropSide(e,row)?'dropAfter':'dropBefore');
});
document.addEventListener('drop',e=>{
  const row=drag&&e.target.closest?.('[data-drag]');
  if(row&&droppable(drag,row.dataset.drag)){e.preventDefault();reorder(drag,row.dataset.drag,dropSide(e,row))}
  drag='';clearDrop();
});
document.addEventListener('dragend',()=>{drag='';clearDrop()});
window.addEventListener('menu',event=>{
  if(!dialog.open&&typeof event.detail==='string')run(event.detail)
});
document.addEventListener('keydown',event=>{
  if(event.isComposing||event.keyCode===229)return;
  if(dialog.open){
    if(event.key==='Enter'&&event.target.id==='query')$('results').querySelector('button')?.click();
    if(event.key==='Enter'&&['title','branch'].includes(event.target.id))dialog.querySelector('[data-act="create"]')?.click();
    if(event.key==='Enter'&&event.target.id==='treeBranchName')dialog.querySelector('[data-act="treeBranch"]')?.click();
    return;
  }
  if(event.metaKey&&!event.altKey&&!event.shiftKey){
    const op={n:'new',o:'open',k:'search',s:'save',b:'left',j:'right',p:'quickOpen'}[event.key.toLowerCase()];
    if(op){event.preventDefault();event.stopPropagation();run(op)}
  }
  if(event.key==='Escape'&&zoom&&!event.target.closest?.('.monaco-editor'))run('zoom');
  if(event.key==='Tab'&&event.target.id==='text'&&!event.shiftKey){
    event.preventDefault();
    const f=event.target;f.setRangeText('  ',f.selectionStart,f.selectionEnd,'end');f.oninput();
  }
},true);
for(const handle of document.querySelectorAll('.grip')){
  handle.addEventListener('pointerdown',e=>{
    if(zoom)return;
    e.preventDefault();handle.setPointerCapture(e.pointerId);
    const left=handle.dataset.edge==='left';
    handle.onpointermove=event=>{
      layout[left?'left':'right']=left?clamp(event.clientX,190,360):clamp(innerWidth-event.clientX,305,innerWidth-360);
      sizes()
    };
    handle.onlostpointercapture=()=>{handle.onpointermove=null;store()};
  });
}
window.addEventListener('resize',sizes);
window.addEventListener('resize',()=>{closeMenu();if(ready)status()});
function activeRefresh(){
  const s=active(),v=workspace(s);
  if(!document.hidden&&s&&v?.tab==='review'&&layout.inspector&&!dialog.open&&document.activeElement?.id!=='commit'&&!v.busy)
    refreshGit(s);
}
window.addEventListener('focus',activeRefresh);
setInterval(activeRefresh,4500);
// Same cadence for the visible editor tab: compare the disk version, no watcher.
function editorRefresh(){
  const s=active(),v=workspace(s);
  if(!document.hidden&&s&&v?.tab==='edit'&&v.file&&layout.inspector&&!dialog.open)checkFile(s,v.file);
}
window.addEventListener('focus',editorRefresh);
setInterval(editorRefresh,4500);
async function init(){
  const saved=await api('load');
  if(Array.isArray(saved.projects))projects=saved.projects.filter(p=>typeof p==='string'&&p.startsWith('/'));
  if(Array.isArray(saved.sessions))sessions=saved.sessions.filter(s=>s&&typeof s.title==='string'&&agents.includes(s.agent)&&
    /^[a-f0-9-]{36}$/i.test(s.id)&&projects.includes(s.base)&&typeof s.project==='string'&&s.project.startsWith('/'));
  if(Array.isArray(saved.folded))folded=new Set(saved.folded);
  // Management fields are absent in data saved by earlier versions.
  const stamp=value=>Number.isSafeInteger(value)&&value>0?value:0;
  for(const s of sessions)Object.assign(s,{pinned:s.pinned===true,archived:s.archived===true,created:stamp(s.created),used:stamp(s.used)});
  if(saved.names&&typeof saved.names==='object')
    names=new Map(Object.entries(saved.names).filter(([p,name])=>projects.includes(p)&&typeof name==='string'&&name.trim()).map(([p,name])=>[p,name.trim().slice(0,60)]));
  if(Array.isArray(saved.pins))pins=new Set(saved.pins.filter(p=>projects.includes(p)));
  layout.sort=Object.hasOwn(sortNames,saved.layout?.sort||'')?saved.layout.sort:'manual';
  if(saved.layout){
    for(const key of ['left','right'])if(Number.isFinite(saved.layout[key]))layout[key]=saved.layout[key];
    for(const key of ['sidebar','inspector'])if(typeof saved.layout[key]==='boolean')layout[key]=saved.layout[key];
  }
  ready=true;
  display();
}
init().catch(e=>{
  $('welcome').innerHTML=empty('无法读取本地会话：'+message(e),'alert');
});
})();
