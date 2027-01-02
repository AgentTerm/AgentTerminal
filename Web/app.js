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
filter:'M3 5h18l-7 8v6l-4-2v-4z',plug:'M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4',arrowDown:'M12 5v14m-6-6 6 6 6-6',trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'
};
function ic(n){return '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path '+(n==='more'?'stroke-width="3" ':'')+'d="'+paths[n]+'"/></svg>'}
const ib=(a,i,t,c='')=>'<button class="icon '+c+'" data-act="'+a+'" title="'+t+'" aria-label="'+t+'">'+ic(i)+'</button>';
const btn=(a,t,i='',c='')=>'<button class="'+c+'" data-act="'+a+'">'+(i?ic(i):'')+t+'</button>';
const agentNames=['Claude Code','Codex','Gemini CLI','Shell','Grok Build'];
// Display order. Indexes stay stable because Shell is the default choice at 3.
const agentOrder=[0,1,4,2,3];
// Assistants contributed by plugins follow the built-in five: agentIcons holds their path data by index.
const agentIcons=[],plugIcon='M9 3h6v4h4v6h-2a2 2 0 1 0 0 4h2v4H5v-4h2a2 2 0 1 0 0-4H5V7h4z';
function logo(n){
// Not one of the five: a plugin's own icon, or the plug for one that is no longer offered.
if(n<0||n>4)return '<svg class="agent" viewBox="0 0 24 24" fill="#a2bcba" fill-rule="evenodd"><path d="'+esc(agentIcons[n]||plugIcon)+'"/></svg>';
let content=[
Array.from({length:12},(_,j)=>'<path transform="rotate('+j*30+' 12 12)" d="M10.8 12L10.4 '+(j%3?1.3:0)+'h2.9L13 12Z"/>').join(''),
Array.from({length:6},(_,j)=>'<path transform="rotate('+j*60+' 12 12)" fill="none" stroke="#d3e7df" stroke-linejoin="round" stroke-width="1.6" d="M11.9 15.8 6.2 12.5V6.7a5.55 5.55 0 0 1 10.2-2.8"/>').join(''),
'<path fill="#91a6ff" d="M12 0C13 7 17 11 24 12C17 13 13 17 12 24C11 17 7 13 0 12C7 11 11 7 12 0"/>',
'<path fill="none" stroke="#aec3c2" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 5l7 7-7 7m9 0h7"/>',
'<path fill="none" stroke="#e8eaf2" stroke-linecap="round" stroke-width="2.2" d="M5 19 19 5M8.5 8.5a6.5 6.5 0 0 0 7 7"/>'][n];
return '<svg class="agent" viewBox="0 0 24 24" fill="#ed956f">'+content+'</svg>'}

const api=window.api;
const ask=(title,value)=>window.agentTermPrompt ? window.agentTermPrompt(title,value) : prompt(title,value);
const agents=['claude','codex','gemini','shell','grok'];
// ==== Plugin contributions (main process side: electron/plugins/registry.cjs) ====
// The window names a contribution by its key, `<plugin id>:<contribution id>`, and never builds a
// command line. Text from a manifest is escaped like any other text; colours and icon paths are
// matched against their patterns again before they reach a style or an attribute.
const pluginKinds=['agents','languageServers','themes','snippets','templates','commands','panels'];
const pluginAgent=/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}:[a-z0-9][a-z0-9-]{0,39}$/;
const iconPath=/^[Mm][MmLlHhVvCcSsQqTtAaZz0-9 ,.\-]{0,3999}$/;
const themeVars={bg:'--bg',side:'--side',panel:'--panel',tile:'--tile',line:'--line',muted:'--muted',ink:'--ink',accent:'--mint',red:'--red',green:'--green'};
const hexColor=value=>typeof value==='string'&&/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)?value.toLowerCase():'';
let plugged=Object.fromEntries(pluginKinds.map(kind=>[kind,[]]));
const known=agent=>agents.includes(agent);
const agentLogo=agent=>logo(agents.indexOf(agent));
const agentName=agent=>agentNames[agents.indexOf(agent)]||String(agent).split(':').pop()+'（插件不可用）';
const gone='提供此助手的插件已停用或已卸载。重新启用或安装该插件后，可重新启动此会话。';
// Takes the answer to pluginList. Anything malformed counts as no contributions.
function plugIn(data){
  const given=data&&typeof data==='object'&&data.contributions||{};
  const text=value=>typeof value==='string'&&value.length>0;
  for(const kind of pluginKinds)plugged[kind]=Array.isArray(given[kind])?given[kind].filter(item=>item&&typeof item==='object'&&text(item.key)&&text(item.plugin)&&text(item.id)):[];
  plugged.agents=plugged.agents.filter(item=>pluginAgent.test(item.key)&&text(item.name));
  plugged.snippets=plugged.snippets.filter(item=>text(item.title)&&(text(item.command)||text(item.text)));
  plugged.templates=plugged.templates.filter(item=>text(item.name)&&Array.isArray(item.sessions));
  plugged.themes=plugged.themes.filter(item=>text(item.name));
  plugged.commands=plugged.commands.filter(item=>text(item.title));
  agents.length=agentNames.length=agentOrder.length=5;agentIcons.length=0;
  for(const item of plugged.agents){
    agentOrder.push(agents.length);
    agentIcons[agents.length]=iconPath.test(item.icon||'')?item.icon:plugIcon;
    agents.push(item.key);agentNames.push(item.name);
  }
}
// The chosen theme, or the built-in look when none is chosen or its plugin is off.
function applyTheme(){
  const theme=plugged.themes.find(item=>item.key===layout.theme)||null,colors=theme?.colors||{};
  // An empty value removes the override, so the stylesheet's own colour shows again.
  for(const [name,property] of Object.entries(themeVars))document.documentElement.style.setProperty(property,hexColor(colors[name]));
  // The stylesheet keys its light values (colour scheme, warning and danger colours, shadows) on this.
  const light=theme?.appearance==='light';
  if(light)document.documentElement.dataset.appearance='light';else delete document.documentElement.dataset.appearance;
  const clean=theme&&{appearance:light?'light':'dark',colors:theme.colors||{},terminal:theme.terminal||{},editor:theme.editor||{}};
  // The editor loads later than this file and reads the state when it arrives.
  window.agentTermPluginState={theme:clean,languages:plugged.languageServers.flatMap(item=>Array.isArray(item.languages)?item.languages:[])};
  // A light theme that leaves the terminal out still needs dark text on its light surface.
  window.agentTermTerminalTheme?.(light?{background:hexColor(colors.bg),foreground:hexColor(colors.ink),cursor:hexColor(colors.accent),...clean.terminal}:clean?.terminal,light);
  window.agentTermEditor?.theme?.(clean);
  window.agentTermEditor?.serveLanguages?.(window.agentTermPluginState.languages);
}
// ==== end of plugin contributions ============================================================
const basename=path=>path.split('/').pop();
// Electron prefixes errors that crossed IPC; the user only needs the sentence after it.
const message=error=>(error?.message||String(error)).replace(/^Error invoking remote method '[^']*': (?:Error: )?/,'');
const root=$('deck'), dialog=$('dialog');
const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
const running=new Map(),views=new Map(),states=new Map();
let projects=[],sessions=[],current='',pair='',layout={left:235,right:390,sidebar:true,inspector:true,sort:'manual',theme:''};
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
// Brand mark "Mint", same art as brand/identity/Mark-on-dark.svg (40 grid) and Micro.svg (16 grid, for 16–32 px).
const markArt=`<path fill="#50f9bf" fill-rule="evenodd" d="M14 5H26V7H30V9H32V13H33V23H31V26H34V28H36V32H31V30H29V28H26V32H28V35H23V33H21V28H19V33H17V35H12V32H14V28H11V30H9V32H4V28H6V26H9V23H7V13H8V9H10V7H14ZM13 13H15V14H17V15H19V16H20V18H19V19H17V20H15V21H13V19H15V18H17V16H15V15H13ZM22 19H28V21H22Z"/>`;
const markMicro=`<path fill="#50f9bf" fill-rule="evenodd" d="M5 2H11V3H13V5H14V10H13V11H15V14H13V13H11V12H10V15H9V12H7V15H6V12H5V13H3V14H1V11H3V10H2V5H3V3H5ZM4 5H6V6H7V7H8V8H7V9H6V10H4V9H5V8H6V7H5V6H4ZM9 9H12V10H9Z"/>`;
const mark=`<svg class="mark" viewBox="0 0 40 40" shape-rendering="crispEdges" aria-hidden="true">${markArt}</svg>`;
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
  attention:{label:'有通知',badge:'有通知',icon:'bell',need:true,who:'Codex、Grok Build、Gemini CLI、插件助手',mean:'终端发出了提醒。这类助手不上报细节：可能已完成，也可能在等你确认，需要打开看一眼。'},
  done:{label:'已完成 · 未读',badge:'未读',icon:'tick',need:true,who:'Claude Code',mean:'助手结束了这一轮（完成了任务，或停下来等你回答），结果你还没看。打开会话即标为已读。'},
  working:{label:'运行中',icon:'spin',who:'Claude Code',mean:'助手正在执行任务，不需要你操作。'},
  read:{label:'已完成 · 已读',icon:'check',who:'Claude Code',mean:'上一轮已结束并且你已看过。助手空闲，随时可以输入下一条指令。'},
  ready:{label:'空闲',icon:'ring',who:'Claude Code',mean:'助手已就绪，还没有收到指令。'},
  online:{label:'在线',icon:'radio',who:'Shell、Codex、Grok Build、Gemini CLI、插件助手',mean:'进程在运行，可以输入。Shell 和不上报状态的助手只能显示到这一步，无法判断是忙还是闲。'},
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
  // Its plugin is off or gone: nothing can be started, and that is not a failure of the session.
  if(!known(s.agent)&&!live(s.id))hint=gone;
  else if(item&&item.code!=null){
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
    ${gitChip(v)}
    ${p?`<span class="row state s-${p.key}" title="${esc(tip(p))}">${ic(p.icon)}${p.label}</span>`:''}
    <span class="end"></span>${window.agentTermHasDrafts()?'<span class="mint">有未保存文件</span>':''}
    <span class="row">${ic('terminal')}${[...running.keys()].filter(live).length} 个已连接终端</span>
    <span>UTF-8</span>`;
}
function toolbar(){
  const count=waiting().length;
  $('toolbar').innerHTML=`<div class="brand row"><svg viewBox="0 0 16 16" width="24" height="24" shape-rendering="crispEdges" aria-hidden="true">${markMicro}</svg><span>AgentTerm</span></div>
    <div class="vline"></div>${ib('left','panelL','项目侧栏  ⌘B')}
    <button data-act="search" class="find">${ic('search')}<span>搜索会话或命令</span><kbd class="end">⌘ K</kbd></button>
    <span class="end"></span>${count?`<button class="pending" data-act="inbox" data-n="${count}" title="查看需要你处理的会话">${ic('inbox')}${count} 个会话等待处理</button>`:''}
    ${ib('split','split',pair?'退出分屏':'并排显示两个会话',pair?'active':'')}
    ${ib('plugins','plug','插件',layout.inspector&&plugTab(workspace(active()))==='plugins'?'active':'')}
    ${ib('right','panelR','工作面板  ⌘J')}<span class="vline"></span>${ib('help','keyboard','快捷键与说明')}`;
}
const matches=(s,q)=>[s.title,agentName(s.agent),label(s.base)].some(text=>text.toLowerCase().includes(q));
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
      ${agentLogo(s.agent)}<span class="clip grow">${esc(s.title)}${shelved?' <small>'+esc(label(s.base))+'</small>':''}</span>${s.pinned?ic('pin'):''}${s.base!==s.project?ic('box'):''}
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
  if(window.agentTermWelcome)return window.agentTermWelcome(existing,agentOrder.filter(i=>i>4).map(i=>({index:i,name:agentNames[i],icon:agentIcons[i]})));
  $('welcome').innerHTML=`<div class="start">${mark}
    <h1>AgentTerm</h1>
    <div class="tagline">One prompt. Many hands.</div>
    <p>${existing?'选择左侧会话继续工作，或创建一个新会话。':'把终端、编码助手和代码审阅放在同一个工作区。'}</p>
    ${btn(existing?'new':'open',existing?'新建会话':'打开本地项目',existing?'plus':'folderPlus','primary')}
    <div class="caption row">快速启动<span class="grow" style="height:1px;background:var(--line)"></span></div>
    <div class="cards">${agentOrder.map(i=>btn('quick:'+i,logo(i)+'<span>'+esc(agentNames[i])+'</span>'+ic('right'),'','card')).join('')}</div>
    <div class="hint">使用本机安装的命令行工具和各自的登录状态。</div>
    </div>`;
}
// ==== Panes inside the inspector: a side pane with a draggable edge. `wide`: there is room for two columns ====
// Each pane has a stored size in `layout`. Column panes leave at least 340 px to the content beside them.
let wide=false;
const panes={tree:{size:220,min:150,max:420},list:{size:250,min:170,max:460},rows:{size:170,min:64,max:520,row:true}};
function paneSize(key,right=parseFloat(document.documentElement.style.getPropertyValue?.('--right'))||layout.right){
  const pane=panes[key],size=Number.isFinite(layout[key])?layout[key]:pane.size;
  return Math.round(clamp(size,pane.min,pane.row?pane.max:Math.max(pane.min,Math.min(pane.max,right-340))));
}
// `side` and `main` are markup. A `rows` pane sits above the content, the others to its left.
const split=(key,side,main)=>`<div class="split grow ${panes[key].row?'rows':'cols'}"><div class="splitSide col" style="flex-basis:var(--pane-${key})">${side}</div>
  <div class="splitGrip" data-pane="${key}" role="separator" tabindex="0" aria-orientation="${panes[key].row?'horizontal':'vertical'}" aria-label="调整分栏大小" title="拖动调整，双击恢复默认"></div>
  <div class="splitMain grow col">${main}</div></div>`;
function paneSet(key,size){layout[key]=size===undefined?undefined:Math.round(clamp(size,panes[key].min,panes[key].max));sizes()}
document.addEventListener('pointerdown',e=>{
  const grip=e.target.closest?.('.splitGrip');
  if(!grip||e.button)return;
  e.preventDefault();grip.setPointerCapture(e.pointerId);
  const key=grip.dataset.pane,row=panes[key].row,box=grip.previousElementSibling.getBoundingClientRect();
  grip.onpointermove=event=>paneSet(key,row?event.clientY-box.top:event.clientX-box.left);
  grip.onlostpointercapture=()=>{grip.onpointermove=null;store()};
});
document.addEventListener('dblclick',e=>{
  const key=e.target.closest?.('.splitGrip')?.dataset.pane;
  if(key){paneSet(key);store();return}
  // The panel's own edge: between the compact width and one with room for two columns.
  if(e.target.closest?.('#inspector>.grip')&&!zoom){layout.right=wide?390:Math.round(Math.max(700,innerWidth*.56));sizes();store()}
});
document.addEventListener('keydown',e=>{
  const key=e.target.dataset?.pane&&e.target.matches?.('.splitGrip')?e.target.dataset.pane:'';
  const step=key&&({ArrowLeft:-16,ArrowUp:-16,ArrowRight:16,ArrowDown:16})[e.key];
  if(step){e.preventDefault();paneSet(key,paneSize(key)+step);store()}
});
function sizes(){
  const showRight=(!!current||!!plug.solo)&&layout.inspector;
  const available=innerWidth;
  const showLeft=layout.sidebar&&!zoom&&(!pair||available>1060)&&(!showRight||available>910);
  const left=showLeft?clamp(layout.left,190,Math.min(360,available*.29)):0;
  const right=zoom?available:clamp(layout.right,305,available-left-357);
  $('sidebar').hidden=!showLeft;
  $('inspector').hidden=!showRight;
  root.hidden=zoom;
  document.documentElement.style.setProperty('--left',left+'px');
  document.documentElement.style.setProperty('--right',right+'px');
  // Two panes side by side from 640 px on, one below 600. In between the panel stays as it is,
  // so dragging its edge across the limit does not flicker.
  const was=wide;
  wide=showRight&&right>=(wide?600:640);
  for(const key of Object.keys(panes))document.documentElement.style.setProperty('--pane-'+key,paneSize(key,right)+'px');
  if(was!==wide&&showRight&&ready)queueMicrotask(()=>{if(layout.inspector)inspector()});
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
    ${agentLogo(s.agent)}<strong class="clip">${esc(s.title)}</strong></button>
    ${item.cwd&&liveNow?`<span class="cwd clip" title="当前目录：${esc(item.cwd)}">${esc(place(s,item.cwd))}</span>`:''}
    <span class="tag state s-${state.key}" title="${esc(tip(state))}">${ic(state.icon)}${state.label}</span>
    ${liveNow?'':ib('restart:'+s.id,'refresh','重新启动会话')}
    ${!liveNow&&item.missing&&guideHost(plugged.agents.find(a=>a.key===s.agent))?btn('agentGuide:'+s.id,'安装说明 · '+guideHost(plugged.agents.find(a=>a.key===s.agent)),'info','linebtn'):''}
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
  // An assistant whose plugin is off or gone has nothing to run. The session stays, with the reason.
  if(!known(s.agent)){item.code=0;heading(s);item.host.innerHTML=empty(gone,'alert');return}
  heading(s);
  function exited(code){
    if(running.get(id)!==item)return;
    item.code=code??1;
    heading(s);sidebar();status();toolbar();
    if(current===id&&layout.inspector)refreshGit(s);
  }
  // Shell sessions report their directory and offer the output of a command block to an assistant.
  const hooks={cwd(path){if(running.get(id)===item&&typeof path==='string'){item.cwd=path;heading(s);if(current===id)status()}},send:text=>share(text),
    // The CLI was not found. The heading offers the plugin's install instructions once the session has ended.
    missing(){if(running.get(id)===item){item.missing=true;heading(s)}}};
  try{item.term=window.mountTerminal(item.host,s,exited,hooks)}
  catch(e){exited(1);item.host.innerHTML=empty(message(e),'alert')}
}
// Add to chat: a file, a folder or some lines become a reference in an assistant's input. `@path` is what
// assistant CLIs read as a file; the lines follow as #L. Like everything put there, it is not submitted.
function mention(path,dir=false,from=0,to=0){
  const name=path+(dir&&!path.endsWith('/')?'/':''),lines=from>0?'#L'+from+(to>from?'-'+to:''):'';
  return '@'+(/[\s"]/.test(name)?'"'+name.replace(/"/g,'\\"')+'"':name)+lines+' ';
}
// Block output becomes a draft in an assistant's input. It is never submitted for the user.
// `from`: the session the text refers to by path, so only assistants in the same directory can take it.
function share(text,id,from){
  const list=sessions.filter(o=>o.agent!=='shell'&&live(o.id)&&running.get(o.id).term&&(!from||o.project===from.project));
  const target=id?list.find(o=>o.id===id):list.length===1?list[0]:list.find(o=>o.id===current||o.id===pair);
  if(typeof text!=='string'||!text)return;
  if(!list.length)return notify(from?'这个目录下没有正在运行的助手会话。请先在这里打开一个助手会话。':'没有正在运行的助手会话。请先打开一个助手会话，再发送输出。');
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
    <h4>终端类型</h4><div class="options">${agentOrder.map(i=>btn('agent:'+i,logo(i)+esc(agentNames[i]),'',i===index?'active':'')).join('')}</div>
    <h4>运行位置</h4>${tree?`<p class="tiny dim selectable">已有工作树 ${esc(tree)}</p>`:
    `<div class="options">${btn('mode:0','当前目录','folder','active')}${btn('mode:1','新 Worktree','box')}</div>
    <p class="tiny dim" id="modeHelp">同一项目下的普通会话共享工作目录。</p>
    <input class="field" id="branch" aria-label="同时创建分支" placeholder="可选：同时创建分支，留空则保持分离头指针" maxlength="200" autocomplete="off" spellcheck="false" hidden>`}
    <h4>会话名称</h4><input class="field" id="title" placeholder="可选，默认使用终端类型" maxlength="60" autocomplete="off">
    ${plugged.templates.length&&!tree?`<h4>或使用会话模板</h4><div class="options">${plugged.templates.map((item,n)=>btn('template:'+n,esc(item.name),'box')).join('')}</div>
    <p class="tiny dim">模板来自插件，在所选项目的当前目录里一次创建多个会话，不向会话输入任何内容。</p>`:''}
    <p id="newError" class="red tiny selectable"></p>${footer('create','启动会话')}`,'title');
}
async function launch(){
  const base=projects[Number($('project').value)],agent=agents[form.agent];
  // The list of assistants changed under the dialog, e.g. a plugin was switched off.
  if(!agent){$('newError').textContent='所选的终端类型已不可用，请重新选择。';return}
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
  for(const f of opened(views.get(project))){unserve(project,f);f.doc?.dispose()}
  views.delete(project);
}
window.agentTermHasDrafts=()=>[...views.values()].some(v=>drafts(v).length>0);


// One inspector state per physical worktree. In-flight requests update the DOM
// only while their initiating view is still active.
function tabs(v){
  const count=v.git?.files?.length;
  // Two columns show the tree and the editor together, under one tab.
  const choices=[['file','文件','folder'],...(wide?[]:[['edit','编辑器','edit']]),['review','审阅','diff'],['git','Git','branch']];
  $('tabs').innerHTML=choices.map(([id,t,i])=>btn(id,t+(id==='review'&&count?' <span class="badge">'+count+'</span>':''),
    i,'tab '+(id===v.tab||wide&&id==='file'&&v.tab==='edit'?'cur':''))).join('')+pluginTabs(v)+
    '<span class="end"></span>'+ib('zoom','expand',zoom?'还原面板':'展开面板')+ib('right','close','关闭面板');
}
// `v.tab` is 'file' or 'edit' in both layouts. With one column it says which half is shown; with two both
// are, and it is the half used last, so that narrowing the panel stays there.
const filesTab=v=>v?.tab==='file'||v?.tab==='edit';
const treeShown=v=>!!layout.inspector&&(wide?filesTab(v)&&!layout.treeOff:v?.tab==='file');
const editorShown=v=>!!layout.inspector&&(wide?filesTab(v):v?.tab==='edit');
// The tree and the editor stay in the page while they belong to the shown workspace. Going between one column
// and two only hides or shows a half: the editor keeps its cursor, scroll position, undo history and focus.
let halves=null;
function filesPanel(s,v,ticket){
  const panel=$('panel'),tree=treeShown(v),edit=editorShown(v);
  const kept=!!halves?.box&&halves.box===panel.firstElementChild&&halves.v===v;
  if(!kept){
    panel.innerHTML=split('tree',`<div class="tools row"><strong class="clip grow" title="${esc(s.project)}">${esc(basename(s.project))}</strong>
      ${ib('locate','radio','在文件树中定位当前打开的文件')}${ib('collapse','chevs','折叠所有目录')}${ib('refresh','refresh','重新读取目录')}</div>
      <div class="tree grow scroll" id="tree"></div>`,'<div class="grow col" id="editorPane"></div>');
    halves={v,box:panel.firstElementChild,look:null};
    $('tree').onscroll=()=>{if(treeShown(v))v.treeTop=$('tree').scrollTop};
  }
  const part=name=>panel.querySelector(name),again=!kept||part('.splitSide').hidden;
  part('.splitSide').hidden=!tree;
  part('.splitMain').hidden=!edit;
  part('.splitGrip').hidden=!tree||!edit;
  part('.split').classList.toggle('alone',!tree||!edit);
  if(edit)editor(s);else{$('editorPane').innerHTML='';halves.look=null}
  if(tree)followTree(s,v,ticket,again||!!v.reveal||halves.tree!==v.tree||halves.git!==(v.git||null));
}
// The tree follows the open file: its row is opened up and scrolled to once, when another file comes up.
function followTree(s,v,ticket,redraw){
  const path=v.file?.path,at=redraw||!path?-1:treeAt(v,path);
  if(path&&v.followed!==path){
    v.followed=path;
    if(at>=0)$('tree').querySelector('[data-act="path:'+at+'"]')?.scrollIntoView?.({block:'nearest'});
    else{for(let n=path.indexOf('/');n>0;n=path.indexOf('/',n+1))v.dirs.add(path.slice(0,n));v.reveal=path;v.hush=redraw=true}
  }
  if(redraw)renderTree(s,ticket);else treeMark(v);
}
function treeToggle(v){
  layout.treeOff=!layout.treeOff;
  if(layout.treeOff&&v.file)v.tab='edit';
  inspector();store();
}
// Which half is in use. Pressing counts as well: a Markdown preview takes no focus.
function useHalf(e){
  const v=wide&&workspace(active()),half=filesTab(v)&&e.target.closest?.('#panel .splitSide,#panel .splitMain');
  if(half)v.tab=half.matches('.splitMain')&&v.file?'edit':'file';
}
document.addEventListener('focusin',useHalf);
document.addEventListener('pointerdown',useHalf);
function inspector(){
  const ticket=++renderID,s=active(),v=workspace(s);
  if(pluginInspector(v))return;
  if(!s||!layout.inspector)return;
  tabs(v);
  const panel=$('panel');
  if(filesTab(v)){
    filesPanel(s,v,ticket);
  }else if(v.tab==='git'){
    gitPanel(s);
  }else{
    if(v.flow&&v.git)review(s);else panel.innerHTML=empty('正在读取 Git 状态…','branch');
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
// ==== File tree: folders that only hold one folder share a row, arrow keys move, a file can be located ====
const treeSkip=/^(node_modules|\.git)$/;
function treeLoad(s,v,path){
  v.loading||=new Set();
  if(v.tree.has(path)||v.loading.has(path))return;
  v.loading.add(path);
  const tree=v.tree,loading=v.loading;
  request(s,'list',{path}).then(list=>tree.set(path,list),e=>tree.set(path,message(e))).finally(()=>{
    loading.delete(path);
    if(tree!==v.tree)return;
    // Many folders answer at once: one redraw when the last has, or shortly after when more are still out.
    const draw=()=>{if(v===workspace(active())&&treeShown(v)&&tree===v.tree)renderTree(active(),renderID)};
    clearTimeout(v.redraw);
    if(loading.size)v.redraw=setTimeout(draw,40);else draw();
  });
}
// Everything below this folder opens as it is read. Each folder is opened once, so closing one holds.
function treeDeep(v,node){v.deep.add(node.path);for(const at of [...v.seen])if(at===node.path||at.startsWith(node.path+'/'))v.seen.delete(at)}
const treeNode=row=>workspace(active())?.paths?.[Number(row?.dataset.act.split(':')[1])];
// The row of a path, which for a folder may be one it shares with the folders around it.
const treeAt=(v,path)=>v.paths?.findIndex(node=>node.path===path||node.dir&&node.first!==node.path&&(node.first===path||node.path.startsWith(path+'/')&&path.startsWith(node.first+'/')))??-1;
// The open file and the unsaved marks, without replacing the rows: the focus and a click in progress stay.
function treeMark(v){
  if(!treeShown(v))return;
  const unsaved=new Set(drafts(v).map(f=>f.path));
  for(const row of $('tree')?.querySelectorAll('.file')||[]){
    const node=treeNode(row),dot=row.querySelector('.dot.on'),on=!!node&&!node.dir&&unsaved.has(node.path);
    row.classList.toggle('selected',!!node&&v.file?.path===node.path);
    if(!on)dot?.remove();
    else if(!dot)row.querySelector('.clip').insertAdjacentHTML('afterend','<span class="dot on" title="未保存"></span>');
  }
}
function renderTree(s,ticket){
  const v=workspace(s);
  if(ticket!==renderID||!$('tree'))return;
  if(halves?.v===v){halves.tree=v.tree;halves.git=v.git||null}
  const box=$('tree'),old=box.scrollTop||v.treeTop||0,focused=!!box.contains?.(document.activeElement);
  const rows=[];
  v.paths=[];v.seen||=new Set();v.deep||=new Set();
  // What Git reports as changed, and the folders those files are in.
  const changed=new Set(),holds=new Set();
  for(const f of v.git?.files||[]){
    changed.add(f.path);
    for(let at=f.path.lastIndexOf('/');at>0;at=f.path.lastIndexOf('/',at-1))holds.add(f.path.slice(0,at));
  }
  // Folders looked into before they are opened, to learn which ones hold a single folder.
  let ahead=150;
  function visit(path,indent,parent,deep){
    const children=v.tree.get(path);
    if(!children){treeLoad(s,v,path);rows.push(smallNotice('正在读取…'));return}
    if(typeof children==='string'){rows.push(smallNotice(children));return}
    if(!children.length){rows.push(smallNotice('此目录为空'));return}
    for(let node of children){
      const first=node.path;let label=esc(node.name);
      // A folder whose only entry is another folder shares its row with it, the way editors show a/b/c.
      for(let depth=0;node.dir&&!treeSkip.test(node.name)&&depth<40;depth++){
        const inner=v.tree.get(node.path);
        if(!inner){if(ahead-->0)treeLoad(s,v,node.path);break}
        if(!Array.isArray(inner)||inner.length!==1||!inner[0].dir)break;
        node=inner[0];label+='<span class="sep">/</span>'+esc(node.name);
      }
      const {dir,path:at}=node,index=v.paths.push({...node,first,parent})-1;
      const under=deep||v.deep.has(at)||v.deep.has(first);
      // "Expand all" opens each folder below once; one the user closes again stays closed.
      if(dir&&under&&!v.seen.has(at)&&!treeSkip.test(node.name)&&v.seen.size<400){v.seen.add(at);v.dirs.add(at)}
      const isOpen=v.dirs.has(at),chosen=v.file?.path===at,draft=!dir&&drafts(v).some(f=>f.path===at);
      const mark=dir?holds.has(at)||holds.has(first):changed.has(at);
      rows.push(`<button class="file ${chosen?'selected':''} ${mark?'changed':''}" style="--d:${indent};padding-left:${7+indent*15+(dir?0:23)}px" data-act="path:${index}" draggable="true" data-drag="f:${index}"
        ${dir?'aria-expanded="'+isOpen+'"':''} title="${esc(at)}${mark?(dir?'（含未提交的更改）':'（有未提交的更改）'):''}">
        ${dir?ic(isOpen?'down':'right')+'<span class="folderIcon">'+ic('folder')+'</span>':ic('file')}
        <span class="clip grow">${label}</span>${draft?'<span class="dot on" title="未保存"></span>':''}${mark&&dir?'<span class="dot mod"></span>':''}</button>`);
      if(dir&&isOpen&&indent<60)visit(at,indent+1,at,under);
    }
  }
  visit('',0,'',false);
  // Rows that came out the same stay in place: replacing them between press and release would lose a click.
  put(box,rows.join(''));treeMark(v);
  box.scrollTop=old;
  const rowAt=n=>n<0?null:box.querySelector?.('[data-act="path:'+n+'"]');
  // Locating a file waits until every folder on the way has been read.
  if(v.reveal){
    const n=treeAt(v,v.reveal),row=rowAt(n);
    if(n>=0){
      v.cursor=v.paths[n].path;v.reveal='';
      row?.scrollIntoView?.({block:'nearest'});
      if(!v.hush&&row)row.classList?.add('located');
      if(!v.hush||focused)row?.focus?.({preventScroll:true});
    }else if(!v.loading?.size){v.reveal='';if(!v.hush)notify('在文件树里没有找到这个文件（可能已被删除或被忽略）')}
  }else if(focused&&v.cursor)rowAt(treeAt(v,v.cursor))?.focus?.({preventScroll:true});
}
// Opens every folder on the way to `path` and brings its row into view.
// `hush`: the tree follows the open file by itself; it then neither takes the focus nor reports a miss.
function locate(s,path,hush=false){
  const v=workspace(s);
  v.hush=hush;
  for(let at=path.indexOf('/');at>0;at=path.indexOf('/',at+1))v.dirs.add(path.slice(0,at));
  v.reveal=v.followed=path;
  if(!treeShown(v)){
    if(wide&&!hush)layout.treeOff=false;
    return changeTab('file');
  }
  renderTree(s,renderID);
}
document.addEventListener('focusin',e=>{const node=e.target.closest?.('#tree .file')&&treeNode(e.target.closest('#tree .file'));if(node)workspace(active()).cursor=node.path});
// Arrow keys as in a file explorer: up and down move, right opens or steps in, left closes or steps out.
document.addEventListener('keydown',e=>{
  const row=e.target.closest?.('#tree .file');
  if(!row||dialog.open||e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
  const s=active(),v=workspace(s),rows=[...$('tree').querySelectorAll('.file')],at=rows.indexOf(row),node=treeNode(row);
  const go=n=>rows[Math.max(0,Math.min(rows.length-1,n))]?.focus();
  const set=open=>{v.cursor=node.path;if(open)v.dirs.add(node.path);else{v.dirs.delete(node.path);v.deep.delete(node.path);v.deep.delete(node.first)}renderTree(s,renderID)};
  switch(e.key){
    case 'ArrowDown':go(at+1);break;
    case 'ArrowUp':go(at-1);break;
    case 'Home':go(0);break;
    case 'End':go(rows.length-1);break;
    // Space, like a click, opens a file and leaves the focus here to go on through the tree. Return goes to the editor.
    case 'Enter':if(!node||node.dir)return;if(!e.repeat)readFile(s,node.path).catch(error=>notify(message(error)));break;
    case 'ArrowRight':if(!node?.dir)return;if(v.dirs.has(node.path))go(at+1);else set(true);break;
    case 'ArrowLeft':
      if(node?.dir&&v.dirs.has(node.path))set(false);
      else if(node?.parent)rows.find(item=>treeNode(item)?.path===node.parent)?.focus();
      break;
    default:return;
  }
  e.preventDefault();
});
// Alt while clicking a folder opens or closes everything below it.
let treeAlt=false;
document.addEventListener('click',e=>{treeAlt=e.altKey},true);
const previewKind=path=>/\.(md|markdown|mdown|mkd)$/i.test(path)?'markdown':/\.svg$/i.test(path)?'svg':'';
const shownFile=(v,f)=>workspace(active())===v&&editorShown(v)&&v.file===f;
function endCompare(f){
  f.compare=false;
  if(f.zoomed){f.zoomed=false;zoom=false;sizes()}
}
function loadFile(f,result){
  f.loads=(f.loads||0)+1;
  f.version=result.version;f.stale=null;f.gone='';f.checked=Date.now();
  endCompare(f);
  if(f.doc)f.doc.load(result.text);else f.base=f.text=result.text;
  f.dirty=false;
}
// `stay`: opened from the tree, which keeps the focus while the editor is beside it.
async function readFile(s,path,force=false,line=0,quiet=false,column=0,stay=false){
  const v=workspace(s),files=opened(v),beside=()=>stay&&wide&&treeShown(v);
  let f=files.find(f=>f.path===path);
  if(f&&!force){
    v.file=f;f.focus=!beside();
    if(line){f.line=line;f.column=column}
    changeTab(beside()?'file':'edit');return;
  }
  if(f?.dirty&&!quiet&&!confirm('放弃对 '+path+' 的未保存修改，并从磁盘重新读取？'))return;
  const result=await request(s,'read',{path});
  if(views.get(s.project)!==v)return;
  f=files.find(f=>f.path===path);
  if(f)loadFile(f,result);
  else files.push(f={path,text:result.text,base:result.text,version:result.version,dirty:false,checked:Date.now()});
  f.focus=!beside();
  if(line){f.line=line;f.column=column}
  if(workspace(active())!==v)return;
  v.file=f;status();changeTab(beside()?'file':'edit');
}
function closeFile(s,index){
  const v=workspace(s),files=opened(v),f=files[index];
  if(!f||f.saving)return;
  if(f.dirty&&!confirm('关闭 '+f.path+'？\n未保存的修改将丢失。'))return;
  endCompare(f);
  files.splice(index,1);
  unserve(s.project,f);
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
  treeMark(v);
}
function notice(f){
  const bar=$('stale');
  if(f.stale)bar.innerHTML=`${ic('alert')}<span class="grow">此文件已在磁盘上被修改，草稿未受影响。</span>
    ${window.agentTermEditor?btn('compare',f.compare?'返回编辑':'对比','','linebtn'):''}
    ${btn('discardDraft','重新读取（放弃草稿）','','linebtn')}${btn('keepDraft','保留草稿','','linebtn')}`;
  else if(f.gone)bar.innerHTML=`${ic('alert')}<span class="grow">无法读取磁盘上的文件，标签页保留最后读到的内容。${esc(f.gone)}</span>`;
  bar.hidden=!f.stale&&!f.gone;
}
// ==== Language services: highlighting, diagnostics, hover and definitions from servers installed on this machine ====
// (main process side: electron/lsp.cjs). The editor asks for tokens whenever it wants to
// repaint; the text travels along only when it changed since the last answer, and that is
// also how the server learns the text its diagnostics, hovers and definitions are about.
// Nothing runs until the user switches the service on for the project, because a language
// server reads the project's build configuration and may run parts of it.
const langHome=s=>s.base||s.project;
const langLive=['ok','plain','empty','retry'];
function serve(s,v,f){
  if(!f.doc.serve||!api)return;
  const language=f.doc.info().language,lang=f.lang={state:'',server:'',sent:0,tries:0,features:{}};
  const at=(op,line,character)=>request(s,op,{base:langHome(s),path:f.path,language,line,character,version:f.doc.version()});
  const hover=async(line,character)=>{
    let reply=await at('languageHover',line,character);
    // The server has not been given this text yet: the token request that does it is on its way.
    if(reply.state==='stale'){await new Promise(done=>setTimeout(done,400));reply=await at('languageHover',line,character)}
    return reply.state==='ok'?reply:null;
  };
  const define=async(line,character)=>{
    const reply=await at('languageDefinition',line,character).catch(error=>({state:'failed',message:message(error)}));
    if(f.lang!==lang||reply.state==='cancelled')return;
    if(reply.state==='stale')return notify('文件刚修改过，请稍后再试');
    if(reply.state!=='ok')return notify(reply.state==='failed'&&reply.message||'没有找到定义');
    // The first target the project contains; the main process names no path outside it.
    const target=reply.targets.find(item=>item.path)||reply.targets[0];
    if(!target)return notify('没有找到定义');
    if(!target.path)return notify('定义在项目目录之外（'+target.name+'），未打开');
    if(target.path===f.path)return window.agentTermEditor.reveal(target.line+1,target.character+1);
    return readFile(s,target.path,false,target.line+1,false,target.character+1).catch(error=>notify(message(error)));
  };
  f.doc.serve(async()=>{
    const version=f.doc.version(),ask=text=>request(s,'languageTokens',{base:langHome(s),path:f.path,language,text,version});
    let reply=await ask(lang.sent===version?undefined:f.doc.text()).catch(error=>({state:'failed',message:message(error)}));
    if(reply.state==='resync')reply=await ask(f.doc.text()).catch(error=>({state:'failed',message:message(error)}));
    if(f.lang!==lang)return null;
    lang.sent=langLive.includes(reply.state)?version:0;
    const was=lang.state+lang.server+JSON.stringify(lang.features);
    Object.assign(lang,{state:reply.state,server:reply.server||'',note:reply.message||'',installed:reply.installed,features:reply.features||{}});
    if(was!==lang.state+lang.server+JSON.stringify(lang.features)){
      f.doc.assist(langLive.includes(lang.state)?{hover:lang.features.hover?hover:undefined,define:lang.features.definition?define:undefined}:null);
      if(shownFile(v,f)&&$('langChip'))$('langChip').innerHTML=langChip(f);
    }
    // No server behind this file any more (switched off, stopped, too large): what it reported goes too.
    if(!langLive.includes(lang.state)){lang.late=null;f.doc.problems([])}
    else if(lang.late)settle(f,lang);
    // Still indexing, or the text moved on while the server was answering: ask again shortly, a few times.
    if(reply.state==='retry'||reply.state==='empty'){if(lang.tries++<6)setTimeout(()=>f.lang===lang&&f.doc?.refresh(),1200)}
    else lang.tries=0;
    return reply.state==='ok'?reply:null;
  });
}
function unserve(project,f){
  if(!f.lang)return;
  const used=f.lang.sent||langLive.includes(f.lang.state);
  clearTimeout(f.lang.timer);
  f.lang=null;
  f.doc?.assist?.(null);f.doc?.problems?.([]);
  if(used)api('languageClose',{project,path:f.path}).catch(()=>{});
}
// Diagnostics a server pushed for an open file. They are shown when they were computed for the text
// the editor has now. Ones for an older text wait: a server that has nothing new to say about the
// newer text stays silent, and then they still stand; otherwise its next message replaces them.
window.agentTermDiagnostics=payload=>{
  const f=opened(views.get(payload?.root)).find(f=>f.path===payload.path),lang=f?.lang;
  if(!lang||!f.doc?.problems||!Array.isArray(payload.items))return;
  clearTimeout(lang.timer);
  if(payload.version===null||(!payload.late&&payload.version===f.doc.version())){lang.late=null;return f.doc.problems(payload.items)}
  lang.late=payload.items;
  settle(f,lang);
};
function settle(f,lang){
  clearTimeout(lang.timer);
  lang.timer=setTimeout(()=>{
    if(f.lang!==lang||!lang.late||lang.sent!==f.doc.version())return;
    f.doc.problems(lang.late);lang.late=null;
  },2500);
}
const langOffers=lang=>[lang.features?.tokens&&'语义高亮','诊断',lang.features?.hover&&'悬停',lang.features?.definition&&'跳转定义'].filter(Boolean).join('、');
const langNames={clangd:'clangd','sourcekit-lsp':'SourceKit-LSP',gopls:'gopls','rust-analyzer':'rust-analyzer',python:'basedpyright / Pyright'};
// A plugin's server may come with install instructions; built-in ones are named after well-known tools.
// The host is shown on the button: the page opens in the browser and the user should see where.
function guideHost(item){return typeof item?.install==='string'&&/^[a-z0-9.-]{1,253}$/.test(item.install)?item.install:''}
const langGuide=id=>{const n=plugged.languageServers.findIndex(item=>item.key===id&&guideHost(item));return n<0?'':btn('serverGuide:'+n,'安装说明 · '+guideHost(plugged.languageServers[n]),'info','linebtn')};
const langBtn=(act,text,cls,title)=>`<button class="linebtn ${cls}" data-act="${act}" title="${title}">${text}</button>`;
function langChip(f){
  const lang=f.lang,name=esc(langNames[lang?.server]||lang?.server||'');
  switch(lang?.state){
    case 'ok':case 'empty':case 'retry':return langBtn('languageAsk','语义 · '+name,'langOn',`${langOffers(lang)}来自本机的 ${name}。点击管理语言服务。`);
    // Connected, but the server does not colour: diagnostics and whatever else it offers still work.
    case 'plain':return langBtn('languageAsk','语言服务 · '+name,'langOn',`${langOffers(lang)}来自本机的 ${name}，它不提供语义高亮。点击管理语言服务。`);
    case 'off':return lang.installed?langBtn('languageAsk','启用语言服务','',`本机已安装 ${name}，启用后可提供语义高亮、诊断、悬停和跳转定义（取决于服务器）。`):
      `<span class="dim tiny" title="安装 ${name} 后可为此语言提供语言服务。">未安装 ${name}</span>`+langGuide(lang.server);
    case 'missing':return `<span class="dim tiny" title="语言服务已启用，但在本机没有找到 ${name}。">未安装 ${name}</span>`+langGuide(lang.server);
    case 'unsupported':return `<span class="dim tiny" title="${name} 使用了本应用不支持的位置编码，未启用。">${name} 不兼容</span>`;
    case 'large':return '<span class="dim tiny">文件过大，未启用语言服务</span>';
    case 'failed':return langBtn('languageRetry',name+' 已停止','gitWarn',`${esc(lang.note||'语言服务器已停止。')} 点击重试。`);
    default:return '';
  }
}
async function languageAsk(s){
  const info=await request({project:langHome(s)},'languageStatus');
  const rows=info.servers.map(item=>`<div class="row item"><span class="grow">${esc(langNames[item.id]||item.id)} <small class="dim">${esc(item.languages.join('、'))}</small></span>
    <span class="${item.installed?'':'dim'}">${item.running?'运行中':item.installed?'已安装':'未安装'}</span>${item.installed?'':langGuide(item.id)}</div>`).join('');
  show('语言服务',`<p class="dim">语言服务使用本机已安装的语言服务器，为 TypeScript 和 JavaScript 以外的语言提供语义高亮、诊断、悬停说明和跳转定义（⌘ 点击或 F12），具体取决于服务器。应用不下载也不内置这些程序。</p>
    ${rows}
    <p class="dim tiny">语言服务器会读取项目的构建配置，并可能执行其中的内容（例如 Swift 包清单、Go 工具链、Rust 构建脚本），权限与你在终端里运行它们相同。请只为可信的项目启用。启用只对这一个项目生效，服务器在最后一个相关文件关闭约两分钟后停止。</p>
    <div class="row footer">${btn('dismiss','关闭')}${info.enabled?btn('languageOff','为此项目停用','','danger'):btn('languageOn','为此项目启用','','primary')}</div>`);
}
async function languageSet(s,on){
  await request({project:langHome(s)},'languageEnable',{on});
  notify(on?'已为此项目启用语言服务':'已为此项目停用语言服务');
  for(const [project,v] of views)if(sessions.some(item=>item.project===project&&langHome(item)===langHome(s)))
    for(const f of opened(v))if(f.doc?.serve){
      // Start from a clean slate: the server either is new or is gone.
      if(f.lang)Object.assign(f.lang,{sent:0,tries:0,state:''});
      f.doc.refresh();
    }
  inspector();
}
// A server finished indexing and asks for its tokens to be requested again.
window.agentTermLanguage=root=>{for(const f of opened(views.get(root)))f.doc?.refresh?.()};
// ==== end of language services ============================================================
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
// Left end of the editor toolbar: shows or hides the tree beside it, or goes back to the tree when there is one column.
function treeButton(){
  const box=$('treeButton'),look=!wide?'back':layout.treeOff?'show':'hide';
  if(!box||box.dataset.look===look)return;
  const focused=!!box.contains?.(document.activeElement);
  box.dataset.look=look;
  box.innerHTML=look==='back'?`<button class="linebtn" data-act="locate" title="返回文件树并定位当前文件" aria-label="返回文件树并定位当前文件">${ic('folder')}<span>文件树</span></button>`:
    ib('treeToggle','panelL',look==='show'?'显示文件树':'收起文件树',look==='hide'?'active':'');
  if(focused)box.querySelector('button')?.focus();
}
function editor(s){
  const v=workspace(s),f=v.file,panel=$('editorPane'),monaco=window.agentTermEditor;
  const showing=monaco&&f?.preview&&previewKind(f.path),comparing=!!monaco&&!!f?.compare&&!!f.stale;
  // Drawn again only for something else to show, or to take the focus or go to a line. A preview also follows the text.
  const look=[f||(wide?layout.treeOff?'off':'wide':'narrow'),monaco||!!window.agentTermEditorLoading,showing?'='+textOf(f):'',comparing,f?.loads];
  const same=halves.look&&look.every((item,i)=>item===halves.look[i]);
  halves.look=look;
  if(same&&!f?.focus&&!f?.line){
    treeButton();
    if(f&&$('ftabs')){fileTabs(v);notice(f);f.update?.();checkFile(s,f)}
    return;
  }
  if(!monaco&&window.agentTermEditorLoading){
    panel.innerHTML=empty('正在加载编辑器…','edit');
    window.agentTermEditorLoading.then(()=>{if(workspace(active())===v&&editorShown(v))inspector()});
    return;
  }
  if(!f){
    panel.innerHTML=empty('选择文本文件以查看或编辑','edit',(wide?layout.treeOff?btn('treeToggle','显示文件树','panelL','linebtn')+' ':'':btn('file','浏览文件','folder','linebtn')+' ')+btn('quickOpen','快速打开 ⌘P','search','linebtn'));
    return;
  }
  if(monaco&&!f.doc){
    // One Monaco model per tab keeps its own undo history, cursor and scroll.
    f.doc=monaco.create(f.path,f.text);
    if(f.dirty)f.doc.touch();
    f.doc.onchange=()=>changed(v,f);
    f.text=f.base=undefined;
    serve(s,v,f);
  }
  const kind=monaco?previewKind(f.path):'',preview=!!kind&&!!f.preview,compare=comparing,cut=f.path.lastIndexOf('/')+1;
  panel.innerHTML=`<div class="ftabs row" id="ftabs"></div>
    <div class="tools row"><span id="treeButton" class="row"></span><span class="filePath grow" title="${esc(f.path)}"><span class="clip dim">${esc(f.path.slice(0,cut))}</span><span class="clip">${esc(f.path.slice(cut))}</span></span>
    <span id="langChip" class="row">${langChip(f)}</span>${kind?btn('preview',preview?'编辑':'预览','','linebtn'):''}
    ${ib('reload','refresh','从磁盘重新读取')}${btn('save','保存','','linebtn')}</div>
    <div class="notice row" id="stale" hidden></div>
    <div class="grow editor" id="editorHost">${monaco?'':`<div id="gutter"></div>
    <textarea class="scroll" id="text" wrap="off" aria-label="文件内容" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"></textarea>`}</div>
    <div class="row bar dim tiny"><span id="editStatus" class="clip"></span><span id="problems"></span><span class="end editHint">⌘ S 保存 · ⌘ P 打开</span></div>`;
  treeButton();fileTabs(v);notice(f);
  if(monaco){
    const host=$('editorHost');
    if(preview)monaco.preview(host,kind,textOf(f));
    else if(compare)monaco.compare(host,f.doc,f.stale.text);
    else monaco.show(host,f.doc,f.line,f.column);
    f.line=f.column=0;
    f.update=()=>{
      const info=f.doc.info();
      $('editStatus').textContent=f.saving?'正在保存…':(f.dirty?'未保存 · ':'')+
        `行 ${info.line}，列 ${info.column} · 共 ${info.lines} 行 · UTF-8 · ${info.eol} · ${info.language}`;
      document.querySelector('[data-act="save"]').disabled=f.saving||!f.dirty;
      const found=f.doc.counts?.()||{},count=[[found.errors,'个错误'],[found.warnings,'个警告'],[found.infos,'条信息'],[found.hints,'条提示']]
        .filter(item=>item[0]).map(item=>item[0]+' '+item[1]).join(' · ');
      if($('problems').dataset.count!==count){
        $('problems').dataset.count=count;
        $('problems').innerHTML=count?`<button class="linebtn ${found.errors?'gitWarn':''}" data-act="nextProblem" title="跳到下一个问题（F8）">${count}</button>`:'';
      }
    };
    monaco.oncursor=()=>{if(shownFile(v,f))f.update()};
    monaco.onmention=(from,to)=>{const now=active(),file=now&&workspace(now).file;if(file)share(mention(file.path,false,from,to),'',now)};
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
    field.onblur=()=>{f.range=[field.selectionStart,field.selectionEnd]};
    if(f.range)field.setSelectionRange?.(...f.range);
    if(f.focus)field.focus({preventScroll:true});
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
    if(!zoom&&$('editorPane').clientWidth<760){zoom=true;f.zoomed=true;sizes()}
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
// First changed line of the hunk shown at the top of the visible diff; the first hunk of a file further down.
function diffLine(flow,item){
  const rows=item.data?.rows||[],limit=Math.floor((flow.box.scrollTop-item.top-headH+(flow.box.clientHeight||0)/3)/rowH);
  let at=-1;
  rows.forEach((row,n)=>{if(row.hunk!=null&&(at<0||n<=limit))at=n});
  for(let n=at+1,to=rows[at]?.to;at>=0;n++){
    const row=rows[n];
    if(!row||row.hunk!=null)return Math.max(1,to);
    if(row.cls)return Math.max(1,row.cls==='add'?row.num:to);
    if(row.num)to=row.num+1;
  }
  return 0;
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
    // The same state keeps its object, so a later look at it by identity sees no change.
    v.git=JSON.stringify(oldGit)===JSON.stringify(data)?oldGit:data;v.gitError='';
  }catch(error){
    if(v.refreshing!==token)return;
    v.git=null;v.gitError=message(error);
  }
  finally{
    if(v.refreshing!==token)return;
    v.refreshing=null;
    if(workspace(active())!==v)return;
    status();tabs(v);
    if(treeShown(v)&&(oldGit||null)!==(v.git||null))renderTree(active(),renderID);
    if(v.tab!=='review'||!layout.inspector||!$('panel').isConnected)return;
    const changed=JSON.stringify(oldGit)!==JSON.stringify(v.git)||oldError!==v.gitError||!!v.scope&&oldScoped!==JSON.stringify(v.scoped);
    // Diffs already shown stay until their new text is known to differ.
    if(v.flow)v.flow.round++;
    if(force||changed||!flowShown(v.flow))review(active());else flowPump(v.flow);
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
// ==== Diff stream: the differences of every listed file, one below the other in a single scroll box ====
// Used by the review panel (v.flow) and by a commit's detail in the Git tab (g.detail.flow).
// Every height is known in advance (a fixed header, fixed rows), so positions are computed and not
// measured: a file that is not loaded yet is an empty box of an estimated height, and the scroll offset
// is corrected whenever a height above it turns out different. Only files near the view are read and drawn.
const headH=34,rowH=22,noteH=52,diffLimit=8000,diffReads=3,tintRows=800;
let flowSerial=0;
const flowNew=(boxId,key,ask)=>({boxId,key,ask,items:[],pick:null,want:null,at:null,hold:NaN,last:0,up:false,round:0,busy:0});
const flowOf=v=>v?.tab==='git'?v.g?.detail?.flow:v?.tab==='review'?v.flow:null;
const flowItem=(flow,id)=>flow?.items.find(item=>item.id===Number(id));
const flowSize=item=>headH+(item.folded?0:item.height);
// On screen: answers that arrive after the user went elsewhere are kept or dropped, but never drawn.
const flowShown=flow=>!!flow&&flow.ticket===renderID&&layout.inspector&&flowOf(workspace(active()))===flow&&flow.box===$(flow.boxId)&&flow.box.isConnected;
// Replaces markup only when it differs, so a refresh does not disturb hover, focus or selection.
const put=(el,html)=>{if(el&&el.drawnHtml!==html)el.innerHTML=el.drawnHtml=html};
const flowWatch=window.ResizeObserver?new ResizeObserver(()=>flowPump(flowOf(workspace(active())))):null;

// Git's text as rows. The file header is left out (the title above the rows says the same), a mode change stays.
function diffParse({text,version,hunks=0}){
  const all=text.split('\n'),data={text,version,hunks,rows:[],add:0,del:0,cut:false,note:''};
  if(all.at(-1)==='')all.pop();
  const first=all.findIndex(line=>/^@@ -\d/.test(line)),mode=text.match(/^old mode (\d+)\nnew mode (\d+)$/m);
  if(first<0){
    data.note=/^(Binary files |GIT binary patch)/m.test(text)?'二进制文件，无可展示的文本差异':mode?'只有文件模式变化（'+mode[1]+' → '+mode[2]+'），无可展示的文本差异':
      all.every(line=>/^(diff --git |index |new file mode |deleted file mode )/.test(line))?(all.length?'空文件，':'')+'无可展示的文本差异':'';
    if(!data.note){data.rows=all.slice(0,diffLimit).map(line=>({text:line,cls:'',num:0}));data.cut=all.length>diffLimit}
    return data;
  }
  let hunk=0,from=0,to=0,inside=false;
  for(const line of [...all.slice(0,first).filter(line=>/^(old|new) mode /.test(line)),...all.slice(first)]){
    const row={text:line,cls:'',num:0},match=line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)/);
    if(match){from=Number(match[1]);to=Number(match[2]);inside=true;row.cls='hunk';row.hunk=hunk++;row.to=to}
    else if(line.startsWith('diff --git '))inside=false;
    else if(inside&&line[0]==='+'){row.cls='add';row.num=to++;data.add++}
    else if(inside&&line[0]==='-'){row.cls='del';row.num=from++;data.del++}
    else if(inside&&line[0]===' '){row.num=to++;from++}
    if(data.rows.length<diffLimit)data.rows.push(row);else data.cut=true;
  }
  return data;
}
function flowBody(flow,item){
  const f=item.f,data=item.data,id=item.id;
  if(!data)return '<div class="fileNote">正在读取差异…</div>';
  if(data.error)return `<div class="fileNote"><span class="red">${esc(data.error)}</span> ${btn('flowRetry:'+id,'重试','refresh','linebtn')}</div>`;
  if(!data.rows.length)return `<div class="fileNote">${esc(data.note)}</div>`;
  return data.rows.map((row,n)=>{
    let tools='';
    // Discarding reverts the hunk on disk: unstaged, tracked files only.
    if(row.hunk!=null){if(f.group!=null&&row.hunk<data.hunks)tools='<span class="hunkTools">'+btn('hunk:'+id+'-'+row.hunk,f.group?'取消暂存此块':'暂存此块',f.group?'minus':'plus','hunkBtn')+
      (f.group||f.kind==='?'?'':btn('discard:'+id+'-'+row.hunk,'丢弃此块','undo','hunkBtn danger'))+'</span>'}
    else if(row.num&&flow.quote)tools=ib('comment:'+id+'-'+n,'chat','将行内评论引用到终端','ref primary');
    return `<div class="line ${row.cls}"><span class="num">${row.num||''}</span>${esc(row.text.length>5000?row.text.slice(0,5000)+' …（此行过长，已截断）':row.text)}${tools}</div>`;
  }).join('')+(data.cut?'<div class="line"><span class="num"></span>仅显示前 '+diffLimit+' 行</div>':'');
}
// File name first, directory after it: in a narrow panel the directory is what gives way.
function fileLabel(path){
  const cut=path.lastIndexOf('/')+1;
  return `<span class="fileName row grow"><span class="clip name">${esc(path.slice(cut))}</span><span class="clip dir">${esc(path.slice(0,Math.max(0,cut-1)))}</span></span>`;
}
const plusMinus=(add,del)=>add==null?'':`<span class="mono tiny counts"><span class="green">+${add}</span> <span class="red">-${del}</span></span>`;
function flowDraw(flow,item){
  const f=item.f,data=item.data,id=item.id,known=data?.rows?.length;
  item.drawn=true;
  item.el.innerHTML=`<div class="fileHead row"><button class="icon fold" data-act="flowFold:${id}" title="折叠或展开此文件" aria-label="折叠或展开此文件">${ic('down')}</button>
    <span class="row grow" title="${esc(f.path)}">${fileLabel(f.path)}</span>${f.group?'<span class="fileTag">已暂存</span>':''}${plusMinus(known?data.add:f.add,known?data.del:f.del)}
    ${(f.group!=null||f.scope)&&f.kind!=='D'?ib('editDiff:'+id,'file','在编辑器中打开'):''}
    ${f.group!=null?`<button class="linebtn" data-act="stage:${id}" title="${f.group?'取消暂存此文件':'暂存此文件'}">${ic(f.group?'minus':'plus')}<span>${f.group?'取消暂存':'暂存'}</span></button>`:''}</div>
    <div class="fileBody">${flowBody(flow,item)}</div>`;
  if(known)tint(item,data).catch(()=>{});
}
// Syntax colours for one file on screen. The editor bundle tokenizes the new side (context and
// added lines) and the old side (context and removed lines) separately, so each side reads as
// continuous code. Without the bundle, or when the file changed or was unloaded meanwhile, the plain text stays.
async function tint(item,data){
  const editor=window.agentTermEditor,path=item.f.path;
  if(!editor?.colorize||!item.el.querySelectorAll)return;
  const rows=[...item.el.querySelectorAll('.line:not(.hunk)')].map(row=>({row,node:row.childNodes[1]}))
    .filter(line=>line.row.firstChild?.textContent&&line.node?.nodeType===3&&'+- '.includes(line.node.nodeValue[0]));
  // In slices with a pause between them, so a file with thousands of lines does not stop the scrolling.
  for(let from=0;from<rows.length;from+=tintRows){
    if(from)await new Promise(done=>setTimeout(done,20));
    const part=rows.slice(from,from+tintRows),side=skip=>part.filter(line=>line.node.nodeValue[0]!==skip);
    const current=()=>!item.gone&&item.data===data&&item.el.contains(part[0].row);
    if(!current())return;
    const fresh=side('-'),old=side('+'),text=list=>list.map(line=>line.node.nodeValue.slice(1)).join('\n');
    // A new or deleted file has one side only; colouring no lines would still answer with one.
    const [next,past]=await Promise.all([fresh,old].map(list=>list.length?editor.colorize(text(list),path):[]));
    if(!current()||next.length!==fresh.length||past.length!==old.length)return;
    const html=new Map();
    old.forEach((line,i)=>html.set(line,past[i]));
    fresh.forEach((line,i)=>html.set(line,next[i]));
    for(const line of part){
      if(line.node.parentNode!==line.row)continue;
      const span=document.createElement('span');
      span.className='code';
      span.innerHTML=esc(line.node.nodeValue[0])+html.get(line);
      line.row.replaceChild(span,line.node);
    }
  }
}
function flowMeasure(flow){
  let top=0;
  for(const item of flow.items){
    const size=flowSize(item);
    item.top=top;top+=size;
    if(item.px!==size){item.px=size;item.el.style.height=size+'px'}
    item.el.classList.toggle('folded',!!item.folded);
  }
}
// What is at the top of the view: the file, how far into it, and how much of it is left below.
function flowAt(flow){
  const y=flow.box.scrollTop;
  let item=flow.items[0];
  for(const next of flow.items){if(next.top>y)break;item=next}
  return {item,at:y-item.top,end:item.top+flowSize(item)-y,known:item.known};
}
// Puts that place back after heights changed. A file the user jumped to stays at the top until they scroll.
function flowPlace(flow,p){
  const item=p.item,size=flowSize(item);
  const y=flow.want?flow.want.top:!p.known&&item.known&&flow.up?item.top+size-p.end:item.top+Math.min(p.at,Math.max(0,size-headH));
  flow.box.scrollTop=Math.max(0,y);
  // Read back: the browser limits and rounds it. The scroll event for this offset is ours, not the user's.
  flow.hold=flow.last=flow.box.scrollTop;
  flow.at=flowAt(flow);
}
const flowEnd=({box})=>box.scrollTop>0&&box.scrollTop+box.clientHeight>=box.scrollHeight-1;
// Takes note of a scroll by the user. Asked before every correction too: the scroll event is delivered
// later than the scroll, and a file read in between must not pull the view back to where it was.
function flowMoved(flow){
  const box=flow.box,y=box.scrollTop;
  if(Math.abs(y-flow.hold)<=1||y===flow.last)return;
  flow.up=y<flow.last;flow.hold=NaN;flow.want=null;flow.last=y;flow.at=flowAt(flow);
  // The last files may be too short to ever reach the top: the end of the box belongs to the last one.
  flow.pick=flowEnd(flow)?flow.items.at(-1):flow.at.item;
  flowMark(flow);
}
function flowScroll(flow){
  if(!flowShown(flow))return;
  flowMoved(flow);flowPump(flow);
}
// Draws and reads what is near the view, and empties what is far from it (its height stays).
function flowPump(flow){
  if(!flowShown(flow))return;
  const box=flow.box,y=box.scrollTop,h=box.clientHeight||600,wait=[];
  let held=false;
  for(const item of flow.items){
    const end=item.top+flowSize(item),gap=Math.max(0,y-end,item.top-y-h);
    if(gap<=3*h){if(!item.drawn)flowDraw(flow,item)}
    else if(item.drawn){
      // The box keeps the width it had, otherwise a sideways scroll offset would jump.
      if(!held){held=true;flow.wrap.style.minWidth=(flow.wrap.offsetWidth||0)+'px'}
      item.el.innerHTML='';item.drawn=false;item.data=null;
    }
    if(!item.loading&&!item.folded&&(item.data?end>y&&item.top<y+h&&item.round!==flow.round:gap<=h))wait.push([gap,item]);
  }
  wait.sort((a,b)=>a[0]-b[0]);
  while(flow.busy<diffReads&&wait.length)flowLoad(flow,wait.shift()[1]);
}
async function flowLoad(flow,item){
  const round=flow.round;
  let data;
  item.loading=true;flow.busy++;
  // Electron answers {text,version,hunks}; the Swift host answers with plain text and gets no hunk buttons.
  try{const answer=await flow.ask(item.f);data=diffParse(typeof answer==='string'?{text:answer}:answer)}
  catch(error){data={error:message(error),rows:[]}}
  item.loading=false;flow.busy--;
  if(!item.gone){
    item.round=round;
    const old=item.data;
    if(!old||old.text!==data.text||old.version!==data.version||old.error!==data.error)flowFill(flow,item,data);
  }
  flowPump(flow);
}
function flowFill(flow,item,data){
  const old=item.data,shown=flowShown(flow);
  if(shown)flowMoved(flow);
  const p=shown&&flowAt(flow);
  // Lines may have come or gone above the one being read: follow its text, not its index.
  if(p&&p.item===item&&old?.rows.length&&data.rows.length&&p.at>=rowH){
    const row=Math.floor(p.at/rowH),text=old.rows[row]?.text;
    for(let d=0;d<data.rows.length+row;d++){
      const at=[row-d,row+d].find(n=>data.rows[n]?.text===text);
      if(at!=null){p.at+=(at-row)*rowH;break}
    }
  }
  Object.assign(item,{data,known:true,drawn:false,height:data.rows.length?(data.rows.length+(data.cut?1:0))*rowH:noteH});
  if(!shown)return;
  flowMeasure(flow);flowDraw(flow,item);flowPlace(flow,p);
  // A file shorter than estimated can bring the end into view, and the browser reports no scroll for that.
  if(!flow.want&&flowEnd(flow)&&flow.pick!==flow.items.at(-1)){flow.pick=flow.items.at(-1);flowMark(flow)}
}
// Takes a new list of files. Files that stay keep their element, content, fold and place.
function flowSet(flow,files){
  const was=flow.items,old=new Map(was.map(item=>[item.key,item])),shown=flowShown(flow);
  if(shown)flowMoved(flow);
  let at=shown?flowAt(flow):flow.at;
  const items=files.map(f=>{
    const key=(f.group?'staged':'')+'\0'+f.path,item=old.get(key);
    if(item){old.delete(key);if(item.f.kind!==f.kind)item.drawn=false;item.f=f;return item}
    const el=document.createElement('section');
    el.className='flowFile';
    const lines=f.add==null?12:Math.min(diffLimit,f.add+f.del+8);
    return {id:++flowSerial,key,f,el,height:lines*rowH,known:false,drawn:false,loading:false,folded:false,data:null,round:0,top:0};
  });
  const focused=shown&&[...old.values()].some(item=>item.el.contains?.(document.activeElement));
  for(const item of old.values()){item.gone=true;item.el.remove()}
  // A file that left the list (staged, committed) hands over to the next one of its group.
  const heir=item=>{
    if(!item?.gone)return item;
    const near=step=>{for(let n=was.indexOf(item);was[n];n+=step)if(!was[n].gone&&was[n].f.group===item.f.group)return was[n]};
    return near(1)||near(-1)||items.find(other=>other.f.path===item.f.path)||items[0];
  };
  if(at?.item.gone)at={item:heir(at.item),at:0,end:0,known:true};
  Object.assign(flow,{items,at,pick:heir(flow.pick)||items[0],want:heir(flow.want)});
  if(!shown)return;
  let next=flow.wrap.firstElementChild;
  for(const {el} of items){
    if(el===next)next=next.nextElementSibling;
    else if(next)next.before(el);
    else flow.wrap.append(el);
  }
  flowList(flow);flowMeasure(flow);flowPlace(flow,at);flowMark(flow);flowPump(flow);
  if(focused)flow.box.focus({preventScroll:true});
}
function flowList(flow){
  const mark=f=>`<span class="mono kind ${f.kind==='D'?'red':f.kind==='M'?'dim':'green'}">${esc(f.kind)}</span>`;
  const sum=flag=>flow.items.filter(item=>item.f.group===flag).length;
  put($('flowList'),flow.items.map(({id,f},i)=>(f.group!=null&&f.group!==flow.items[i-1]?.f.group?`<div class="groupLabel">${f.group?'已暂存':'未暂存'} · ${sum(f.group)}</div>`:'')+
    `<button class="file" id="flowRow${id}" data-act="diff:${i}" title="${esc(f.path)}">${ic('file')}${fileLabel(f.path)}${f.add!==undefined?f.add===null?'<span class="dim tiny">二进制</span>':plusMinus(f.add,f.del):''}${mark(f)}</button>`).join(''));
}
function flowMark(flow){
  const item=flow.pick,n=flow.items.indexOf(item),all=flow.items.length;
  put($('flowBar'),`${ib('flowList',layout.listOff?'right':wide?'panelL':'down',layout.listOff?'展开文件列表':'收起文件列表')}<span class="dim pos">第 ${n+1} / 共 ${all} 个</span>
    ${layout.listOff?`<span class="row grow" title="${esc(item.f.path)}">${fileLabel(item.f.path)}</span>`:'<span class="grow"></span>'}
    ${ib('flowPrev','up','上一个文件  [')}${ib('flowNext','arrowDown','下一个文件  ]')}`);
  const row=$('flowRow'+item.id),list=$('flowList');
  row?.classList.toggle('selected',true);
  if(flow.marked===item)return;
  if(flow.marked){$('flowRow'+flow.marked.id)?.classList.toggle('selected',false);flow.marked.el.classList.toggle('cur',false)}
  flow.marked=item;item.el.classList.toggle('cur',true);
  const a=row?.getBoundingClientRect?.(),b=list?.getBoundingClientRect?.();
  if(a&&b?.height&&(a.top<b.top||a.bottom>b.bottom))list.scrollTop+=a.top<b.top?a.top-b.top-28:a.bottom-b.bottom+8;
}
// The list and the stream. Two columns when the panel is wide, one above the other when it is not;
// with the list put away one line says which file this is. `foot` goes below the list, or below everything.
function flowShell(flow,foot=''){
  const list='<div id="flowBar" class="flowBar row"></div><div class="files scroll" id="flowList"></div>';
  const main=`<div class="lines scroll grow flowBox" id="${flow.boxId}" tabindex="0" role="region" aria-label="差异内容"></div>`;
  return layout.listOff?'<div id="flowBar" class="flowBar row"></div>'+main+foot:wide?split('list',list+foot,main):split('rows',list,main)+foot;
}
// Fills the markup of flowShell. The files keep their elements, so coming back redraws nothing that is still loaded.
function flowMount(flow,s){
  const quote=flow.boxId==='diff'&&s.agent!=='shell'&&live(s.id);
  if(flow.quote!==quote){flow.quote=quote;for(const item of flow.items)item.drawn=false}
  const box=flow.box=$(flow.boxId);
  flow.ticket=renderID;flow.wrap=document.createElement('div');flow.wrap.className='flow';
  flow.wrap.append(...flow.items.map(item=>item.el));
  box.textContent='';box.append(flow.wrap);
  flow.marked?.el.classList.toggle('cur',false);flow.marked=null;
  flowList(flow);flowMeasure(flow);
  flowPlace(flow,flow.at||{item:flow.items[0],at:0,end:0,known:true});
  flowMark(flow);
  box.onscroll=()=>flowScroll(flow);
  flowWatch?.disconnect();flowWatch?.observe(box);
  flowPump(flow);
}
function flowGo(flow,item,open){
  if(!item||!flowShown(flow))return;
  if(open)item.folded=false;
  flow.pick=flow.want=item;
  flowMeasure(flow);flowPlace(flow,flowAt(flow));flowMark(flow);flowPump(flow);
}
const flowStep=(flow,by)=>flowGo(flow,flow?.items[flow.items.indexOf(flow.pick)+by]);
function flowFold(flow,item){
  if(!item||!flowShown(flow))return;
  flowMoved(flow);
  const p=flowAt(flow);
  item.folded=!item.folded;
  if(p.item===item)p.at=0;
  if(flow.want!==item)flow.want=null;
  flowMeasure(flow);flowPlace(flow,p);flowPump(flow);
}
document.addEventListener('keydown',e=>{
  const by=e.metaKey||e.ctrlKey?0:e.altKey?({ArrowDown:1,ArrowUp:-1})[e.key]:({']':1,'[':-1})[e.key];
  if(!by||e.isComposing||dialog.open||!e.target.closest?.('.flowBox,.files,.flowBar')||e.target.closest('input,textarea,select'))return;
  const flow=flowOf(workspace(active()));
  if(flowShown(flow)){e.preventDefault();flowStep(flow,by)}
});
// ==== end of diff stream ====
function review(s){
  const v=workspace(s),git=v.git,panel=$('panel');
  const blank=html=>{v.flow=null;panel.innerHTML=html};
  if(!git)return blank(empty(v.gitError||'无法读取仓库','branch',btn('refresh','重试','refresh','linebtn')));
  let top=gitRow(s,git)+scopeBar(v),files,ready=0;
  if(v.scope){
    // Read-only: no staging, no commit. Inline comments still go to the terminal.
    const data=v.scoped?.session===s.id?v.scoped:null;
    if(!data||data.error)return blank(top+empty(data?data.error:'正在比较检查点…','history',btn('checkpoint','创建检查点','pin','linebtn')));
    files=data.files.map(f=>({...f,scope:true}));
    top+=`<div class="sinceBar row"><span class="grow">自检查点 #${data.seq}（${stamp(data.time)} · ${reasons[data.reason]||''}）以来 · ${files.length}${
      data.skipped?`<br>另有 ${data.skipped} 个过大或属于嵌套仓库的未跟踪文件不在比较范围内`:''}</span>${files.length?btn('restoreAsk:'+data.seq,'恢复到此检查点…','undo','linebtn'):''}</div>`;
    if(!files.length)return blank(top+empty('自此检查点以来没有文件改动','tick'));
  }else{
    files=[false,true].flatMap(flag=>git.files.filter(f=>flag?f.staged:f.unstaged).map(f=>({...f,group:flag})));
    ready=files.filter(f=>f.group).length;
    if(!files.length)return blank(top+empty('工作区没有更改','tick'));
  }
  const seq=v.scope?.seq,key=v.scope?'checkpoint '+s.id+' '+seq:'work';
  if(v.flow?.key!==key)v.flow=flowNew('diff',key,v.scope?f=>request(s,'checkpointDiff',{session:s.id,seq,path:f.path}):
    f=>request(s,'diff',{path:f.path,staged:f.group,detail:true}));
  const flow=v.flow,shape=[wide,!!layout.listOff].join();
  flowSet(flow,files);
  const keep=flowShown(flow)&&flow.shape===shape,field=!keep&&document.activeElement?.id==='commit'?document.activeElement:null;
  if(!keep){
    const caret=field&&[field.selectionStart,field.selectionEnd];
    flow.shape=shape;
    panel.innerHTML='<div id="reviewTop"></div>'+flowShell(flow,v.scope?'':`<div class="commit ${wide&&!layout.listOff?'col':'flat'}">
      <input class="field" aria-label="提交信息" id="commit" placeholder="输入提交信息" maxlength="1000"><button class="primary" data-act="commit" id="commitGo"></button></div>`);
    if(!v.scope){
      $('commit').value=v.commit;
      $('commit').oninput=e=>v.commit=e.target.value;
      if(field){$('commit').focus();$('commit').setSelectionRange?.(...caret)}
    }
  }
  put($('reviewTop'),top);
  if(!v.scope){
    if($('commit').value!==v.commit)$('commit').value=v.commit;
    put($('commitGo'),ic('check')+(ready?'提交已暂存更改 ('+ready+')':'请先暂存文件'));$('commitGo').disabled=!ready;
  }
  if(!keep)flowMount(flow,s);
}
// `id` names the file by its place in the stream, never by what is selected: several files are on
// screen at once, and one path can be listed both as unstaged and as staged.
async function mutateGit(s,op,id,hunk){
  const v=workspace(s),item=flowItem(v?.flow,id),f=item?.f;
  if(!v||v.busy||v.scope||op!=='commit'&&!f)return;
  // A hunk is named by position plus the digest of the diff on screen. The main
  // process rebuilds the patch and refuses when that digest no longer matches.
  const version=item?.data?.version,args=op==='commit'?{message:v.commit.trim(),stagedVersion:v.git.stagedVersion}:
    op==='hunk'?{path:f.path,staged:f.group,hunk,version}:
    op==='discard'?{path:f.path,hunk,version,session:s.id}:{path:f.path};
  if(op==='hunk'||op==='discard'){
    if(!version||!Number.isInteger(hunk)||hunk<0||hunk>=item.data.hunks)return;
    if(op==='discard'&&(f.group||f.kind==='?'||!confirm('丢弃此差异块？\n\n'+f.path+' 中这一块未暂存的修改将从工作区撤销。\n丢弃前会自动创建检查点，可在检查点时间线中恢复。')))return;
  }else if(op==='commit'){
    if(!args.message)return notify('请填写提交信息');
    if(!confirm('提交下列已暂存文件？\n\n'+v.git.files.filter(f=>f.staged).map(f=>f.path).join('\n')+'\n\n'+args.message))return;
  }else op=f.group?'unstage':'stage';
  v.busy=true;
  try{
    const result=await request(s,op,args);
    if(op==='commit'){v.commit='';notify('已提交至本地仓库')}
    if(op==='discard')notify('已丢弃此差异块。丢弃前的状态保存在检查点 #'+result.checkpoint);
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
    if(workspace(active())===v){if(v.tab==='review')refreshGit(s,true);else if(treeShown(v))inspector()}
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
    btn('select:'+s.id,agentLogo(s.agent)+`<span class="clip grow">${esc(s.title)}${s.archived?' <small class="inline">已归档</small>':''}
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
    ${fact('助手类型',esc(agentName(s.agent))+' · '+(known(s.agent)?source:'插件已停用或已卸载'))}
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
// ==== Snippets from plugins (Docs/Plugins.md 3.4) ====
// A snippet is filled in as a draft and never submitted. `command` is one line; `text` may span
// lines and then travels as one bracketed paste. Everything here is manifest text: escaped when
// shown, and stripped of control characters by the terminal when filled in.
const snipBody=item=>typeof item.text==='string'&&item.text?item.text:String(item.command||'');
const snipTarget=item=>['agent','any'].includes(item.target)?item.target:'shell';
const snipParams=item=>(Array.isArray(item.params)?item.params:[]).filter(p=>p&&typeof p.name==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(p.name)).slice(0,8);
const snipWord=(value,max)=>typeof value==='string'?value.replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]+/g,' ').trim().slice(0,max):'';
// One line under the title: kind, group, then the description or the start of the text.
function snipDetail(item){
  const first=snipBody(item).split('\n').find(line=>line.trim())||'';
  return [snipTarget(item)==='agent'?'提示词片段':'命令片段',snipWord(item.group,30),snipWord(item.description,200)||first.trim().slice(0,200)].filter(Boolean).join(' · ');
}
// The session a snippet goes to: the current one, or the other half of a split, if it is the right kind.
function snipSession(item){
  const kind=snipTarget(item);
  return [active(),session(pair)].find(o=>o&&live(o.id)&&running.get(o.id).term&&(kind==='any'||(kind==='shell')===(o.agent==='shell')));
}
const snipWrong=item=>({agent:'这条片段是给助手的提示词，只填入助手会话。请先选中一个正在运行的助手会话。',
  any:'请先选中一个正在运行的会话，再填入片段。'}[snipTarget(item)]||'命令片段只填入 Shell 会话。请先选中一个正在运行的 Shell 会话。');
function snipAsk(item,index){
  const params=snipParams(item);
  form.snippet={key:item.key,index};
  show('填写参数',`<p class="dim">${esc(item.title)}${snipWord(item.description,200)?'<br><span class="tiny">'+esc(snipWord(item.description,200))+'</span>':''}</p>
    ${params.map((p,n)=>`<h4>${esc(snipWord(p.label,60)||p.name)}</h4><input class="field" id="snipParam${n}" aria-label="${esc(snipWord(p.label,60)||p.name)}" value="${esc(snipWord(p.default,200))}" maxlength="1000" autocomplete="off" spellcheck="false">`).join('')}
    <p class="dim tiny">填好后内容只填入输入处，不会替你按回车。</p>
    ${footer('snippetFill','填入')}`,'snipParam0');
  $('snipParam0')?.select?.();
}
// values: what the user typed for each declared parameter. A value is never read as a placeholder again.
function snipFill(item,values={}){
  const target=snipSession(item);
  if(!target)return notify(snipWrong(item));
  const body=snipBody(item).replace(/\{\{([A-Za-z][A-Za-z0-9_]{0,31})\}\}/g,(all,name)=>Object.hasOwn(values,name)?values[name]:all)
    .replace(/\r\n?/g,'\n').replace(/\n+$/,'').slice(0,16000);
  const term=running.get(target.id).term,lines=body.includes('\n'),helper=target.agent!=='shell';
  // An assistant that waits for an answer takes single keys: text put there could give the answer.
  if(helper&&states.get(target.id)?.state==='approval')return notify('「'+target.title+'」正在等待你的审批，片段没有填入。');
  // Without bracketed paste every line break would be a Return, and in an assistant every character a key.
  if((lines||helper)&&!term.pastes?.())return notify('「'+target.title+'」的终端没有开启括号粘贴，'+(lines?'多行片段':'片段')+'无法作为一次粘贴填入，已取消。');
  zoom=false;sizes();
  if(lines||helper)term.write(body,true);else term.write(body);
  return notify('已填入「'+target.title+'」，'+(target.agent==='shell'?'检查后按回车执行':'检查后按回车发送'));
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
     ['review','审阅更改','diff'],...gitCommands(),['checkpoint','创建检查点','pin'],['timeline','检查点时间线','history'],['trees','管理工作树','box'],['split',pair?'退出分屏':'平铺会话','split'],['languageAsk','语言服务','edit'],['legend','状态说明','info'],['help','使用指南','keyboard']];
  // From plugins: [action, title, icon, detail]. Titles and details are manifest text and are escaped.
  const extras=split?[]:[
    ...plugged.snippets.map((item,n)=>['snippet:'+n,item.title,'terminal',snipDetail(item),snipBody(item)]),
    ...plugged.templates.map((item,n)=>['template:'+n,'会话模板：'+item.name,'box','创建 '+item.sessions.length+' 个会话']),
    ...(plugged.themes.length?[['theme:-1','主题：默认','spark',layout.theme?'':'当前主题'],
      ...plugged.themes.map((item,n)=>['theme:'+n,'主题：'+item.name,'spark',item.key===layout.theme?'当前主题':''])]:[])];
  $('results').innerHTML=choices.map(s=>btn((split?'pair:':'select:')+s.id,agentLogo(s.agent)+
    `<span class="clip grow">${esc(s.title)}<small>${esc(label(s.base))} · ${esc(agentName(s.agent))}${s.archived?' · 已归档':''}</small></span>
      ${phase(s).html}`,'','item')).join('')+
    ops.filter(([,label])=>label.toLowerCase().includes(q)).map(args=>btn(...args,'item')).join('')+
    extras.filter(([,title,,detail,more=''])=>(title+' '+detail+' '+more).toLowerCase().includes(q)).map(([act,title,icon,detail])=>
      btn(act,`<span class="clip grow">${esc(title)}${detail?'<small>'+esc(detail)+'</small>':''}</span>`,icon,'item')).join('')+pluginResults(q,split)||smallNotice('无匹配结果');
}
function help(){
  show('使用指南',`<p class="dim">选择项目并启动本机 Shell 或已安装的 Agent CLI。终端直接接收输入，会话切换不会中断命令。</p>
    <p class="dim">退出应用后，终端可在后台继续运行。再次点击已有会话可重连，若进程已结束则重新启动。</p>
    <p class="dim">管理会话和项目：右键点击侧栏里的会话或项目，或点它右侧的「⋯」。会话可以重命名、置顶、复制、分屏、停止进程、归档、移除；项目可以改显示名、置顶、排序、关闭全部会话、从列表移除。这些操作都不会删除磁盘上的文件。移除工作树会话时会显示未提交的更改和未保存到分支的提交，只有干净的工作树才能一并删除。</p>
    <p class="dim">「Git」标签可以管理分支、查看提交历史，以及获取、拉取和推送；状态栏的分支名可以点击。强制推送、硬重置和删除未合并分支都需要再次确认。</p>
    <p class="dim">底部状态栏的路径每一段都可以点击，在${finder}中打开对应的文件夹。</p>
    ${[['⌘ O','打开项目'],['⌘ N','新建会话'],['⌘ K','搜索与命令'],['⌘ B / ⌘ J','项目侧栏 / 工作面板'],['⌘ D','分屏 / 退出分屏'],['⌘ F','终端或编辑器内查找'],['⌘ S','保存当前文件'],['⌘ P','快速打开文件']].map(([k,t])=>'<div class="row item">'+t+'<kbd class="end">'+k+'</kbd></div>').join('')}
    <p class="dim tiny">审阅面板可按文件或按差异块暂存与取消暂存，也可丢弃未暂存的差异块。范围可切换为「上一轮」或某个检查点以来的改动。检查点时间线可把文件恢复到某个检查点，恢复和丢弃前都会先自动保存一个检查点。在 Agent 终端中，可通过审阅面板的行号按钮添加评论。评论只会填入输入区，请检查后再回车。</p>
    ${legendRows()}`);
}
async function dispatch(action,button){
  if(!ready)return;
  const [key,arg]=action.split(':'),i=Number(arg),s=active(),v=workspace(s);
  if(dialog.open&&!['agent','mode','create','treeBranch','template'].includes(key)&&!gitKeeps(key)&&!pluginKeeps(key))dialog.close();
  if(await pluginDispatch(key,arg))return;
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
    case 'template':{
      const item=plugged.templates[i];
      if(!item)return;
      // Chosen in the new-session dialog: the project picked there. Otherwise the current one.
      const picked=dialog.open&&$('project')?projects[Number($('project').value)]:'';
      const base=picked||s?.base||projects[0];
      if(dialog.open)dialog.close();
      if(!base)return openProject();
      const made=item.sessions.slice(0,4).filter(entry=>entry&&known(entry.agent)).map(entry=>({id:crypto.randomUUID(),base,project:base,agent:entry.agent,
        title:String(typeof entry.title==='string'&&entry.title||agentName(entry.agent)).slice(0,60)}));
      if(!made.length)return notify('模板用到的助手都不可用');
      sessions.unshift(...made);
      // Only what is shown gets a process; the rest start when first selected.
      current=made[0].id;pair=item.split===true&&made[1]?made[1].id:'';
      if(pair)layout.inspector=false;
      folded.delete(base);zoom=false;store();display();
      return notify('已按模板「'+item.name+'」创建 '+made.length+' 个会话');
    }
    case 'snippet':{
      const item=plugged.snippets[i];
      if(!item)return;
      if(!snipSession(item))return notify(snipWrong(item));
      if(snipParams(item).length)return snipAsk(item,i);
      // Filled in as a draft. The terminal strips control characters, so nothing submits it.
      return snipFill(item);
    }
    case 'snippetFill':{
      const asked=form.snippet,item=asked&&plugged.snippets[asked.index];
      form.snippet=null;
      if(!asked)return;
      if(!item||item.key!==asked.key)return notify('这条片段已不可用。');
      return snipFill(item,Object.fromEntries(snipParams(item).map((p,n)=>[p.name,snipWord($('snipParam'+n)?.value??p.default,1000)])));
    }
    // Install instructions a plugin declared for its assistant or language server. The window only
    // names the contribution: the main process finds the address and opens it in the browser.
    case 'agentGuide':case 'serverGuide':{
      const item=key==='agentGuide'?plugged.agents.find(a=>a.key===session(arg)?.agent):plugged.languageServers[i];
      if(!item||!guideHost(item))return;
      return api('pluginGuide',{key:item.key}).then(()=>notify('已在浏览器中打开安装说明'),error=>notify('无法打开安装说明：'+message(error)));
    }
    case 'theme':{
      const item=plugged.themes[i];
      layout.theme=item?item.key:'';
      applyTheme();store();
      return notify(item?'已切换到主题「'+item.name+'」':'已恢复默认主题');
    }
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
    case 'file':
      // The tab both halves share goes back to them as they are; anything else that asks for the files wants the tree.
      if(s&&wide&&button?.closest?.('#tabs'))return changeTab(filesTab(v)?v.tab:v.file?'edit':'file');
      changeTab('file');
      if(s&&wide&&layout.treeOff)treeToggle(v);
      return;
    case 'treeToggle':if(s&&wide)treeToggle(v);return;
    case 'edit':case 'review':return changeTab(key);
    case 'path':{
      const node=v.paths[i];
      if(!node.dir)return readFile(s,node.path,false,0,false,0,!!$('tree').contains?.(document.activeElement));
      v.cursor=node.path;
      if(v.dirs.has(node.path)){v.dirs.delete(node.path);v.deep.delete(node.path);v.deep.delete(node.first);if(treeAlt)for(const at of [...v.dirs])if(at.startsWith(node.path+'/'))v.dirs.delete(at)}
      else{v.dirs.add(node.path);if(treeAlt)treeDeep(v,node)}
      renderTree(s,renderID);return;
    }
    case 'treeDeep':{const node=v.paths[i];if(node?.dir){v.dirs.add(node.path);treeDeep(v,node);renderTree(s,renderID)}return}
    case 'treeShut':{const node=v.paths[i];if(node?.dir){v.deep.delete(node.path);v.deep.delete(node.first);for(const at of [...v.dirs])if(at===node.path||at.startsWith(node.path+'/'))v.dirs.delete(at);renderTree(s,renderID)}return}
    case 'treeCopy':{const node=v.paths[i];if(node)await copy(s.project.replace(/[\\/]+$/,'')+'/'+node.path);return}
    case 'treeCopyRel':{const node=v.paths[i];if(node)await copy(node.path,'相对路径');return}
    case 'treeReveal':{const node=v.paths[i];if(node)await reveal(s.project.replace(/[\\/]+$/,'')+'/'+node.path).catch(error=>notify(message(error)));return}
    case 'locate':if(v.file)locate(s,v.file.path);else notify('还没有打开文件。先在文件树或搜索里打开一个文件。');return;
    case 'chatPath':{const node=v.paths[i];if(node)share(mention(node.path,node.dir),'',s);return}
    case 'collapse':v.dirs.clear();v.deep?.clear();v.seen?.clear();renderTree(s,renderID);return;
    case 'refresh':
      if(treeShown(v)){v.tree=new Map();v.loading=new Set();renderTree(s,renderID)}
      else refreshGit(s,true);
      return;
    case 'reload':if(v?.file)return readFile(s,v.file.path,true);return;
    case 'save':if(editorShown(v))return saveFile(s);return;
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
    case 'diff':return flowGo(flowOf(v),flowOf(v)?.items[i],true);
    case 'flowPrev':case 'flowNext':return flowStep(flowOf(v),key==='flowNext'?1:-1);
    case 'flowFold':return flowFold(flowOf(v),flowItem(flowOf(v),arg));
    case 'flowRetry':{const item=flowItem(flowOf(v),arg);if(item){item.data=null;item.drawn=false;flowPump(flowOf(v))}return}
    case 'flowList':layout.listOff=!layout.listOff;store();if(v?.tab==='git')gitRender(s);else if(v?.tab==='review')review(s);return;
    case 'editDiff':{const item=flowItem(flowOf(v),arg);return item&&readFile(s,item.f.path,false,diffLine(flowOf(v),item))}
    case 'commit':return mutateGit(s,key);
    case 'stage':return mutateGit(s,key,arg);
    case 'hunk':case 'discard':{const [id,hunk]=String(arg).split('-');return mutateGit(s,key,id,hunk?Number(hunk):NaN)}
    case 'scope':
      if(!s)return notify('请先选择会话');
      v.scope=arg==='work'?null:{seq:arg==='last'?0:i};
      v.scoped=null;
      if(v.tab!=='review'||!layout.inspector)return changeTab('review');
      if(v.scope)review(s);
      return refreshGit(s,true);
    case 'checkpoint':if(s)return checkpoint(s);return notify('请先选择会话');
    case 'languageAsk':if(s)return languageAsk(s);return notify('请先选择会话');
    case 'languageOn':case 'languageOff':if(s)return languageSet(s,key==='languageOn');return;
    case 'nextProblem':return window.agentTermEditor?.run('nextProblem');
    case 'languageRetry':{const f=v?.file;if(f?.lang){Object.assign(f.lang,{sent:0,tries:0});f.doc.refresh()}return}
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
      const [id,at]=String(arg).split('-'),file=flowItem(flowOf(v),id),row=file?.data?.rows?.[at];
      if(!row?.num)return;
      const num=row.num,old=row.cls==='del',path=file.f.path;
      const text=(await ask(path+':'+num+' · 添加评论到当前终端（不回车）',''))?.trim();
      if(!text||current!==s.id||!live(s.id))return;
      const line=('请检查 '+path+':'+num+(old?'（删除前）':'')+'，'+text).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/gu,' ');
      const item=running.get(s.id);
      zoom=false;sizes();item.term.focus();item.term.write(line);
      return;
    }
    default:return gitDispatch(key,arg,s,v);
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
  const entry=active()&&e.target.closest('#panel .file[data-act^="path:"]'),node=entry&&workspace(active()).paths[Number(entry.dataset.act.split(':')[1])];
  if(node){
    e.preventDefault();
    const n=entry.dataset.act.split(':')[1],open=node.dir&&workspace(active()).dirs.has(node.path);
    popup(node.path,[...(node.dir?[[entry.dataset.act,open?'收起':'展开','folder'],['treeDeep:'+n,'展开全部子目录','expand'],['treeShut:'+n,'收起全部子目录','chevs']]:[[entry.dataset.act,'打开','file']]),
      ['chatPath:'+n,'添加至聊天','chat'],null,['treeCopyRel:'+n,'复制相对路径','copy'],['treeCopy:'+n,'复制路径','copy'],['treeReveal:'+n,'在'+finder+'中显示','reveal']],at);
    return;
  }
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
  e.dataTransfer.effectAllowed=drag.startsWith('f:')?'copy':'move';
  // Dropping onto a terminal or another app must not paste a path.
  e.dataTransfer.setData('text/plain','');
});
const dropSide=(e,row)=>{const box=row.getBoundingClientRect();return e.clientY>box.top+box.height/2};
function clearDrop(){for(const row of document.querySelectorAll('.dropBefore,.dropAfter,.dropChat'))row.classList.remove('dropBefore','dropAfter','dropChat')}
// A file or folder dragged from the tree onto a running assistant becomes a reference in its input.
function chatDrop(e){
  if(!drag.startsWith('f:')||!active())return null;
  const node=workspace(active()).paths[Number(drag.slice(2))];
  const target=node&&sessions.find(o=>o.agent!=='shell'&&o.project===active().project&&live(o.id)&&running.get(o.id).term&&running.get(o.id).el?.contains(e.target));
  return target?{node,target}:null;
}
document.addEventListener('dragover',e=>{
  const chat=chatDrop(e);
  if(chat){clearDrop();e.preventDefault();e.dataTransfer.dropEffect='copy';running.get(chat.target.id).el.classList.add('dropChat');return}
  const row=drag&&e.target.closest?.('[data-drag]');
  clearDrop();
  if(!row||!droppable(drag,row.dataset.drag))return;
  e.preventDefault();e.dataTransfer.dropEffect='move';
  row.classList.add(dropSide(e,row)?'dropAfter':'dropBefore');
});
document.addEventListener('drop',e=>{
  const chat=chatDrop(e);
  if(chat){e.preventDefault();const from=active();drag='';clearDrop();return share(mention(chat.node.path,chat.node.dir),chat.target.id,from)}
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
    if(event.key==='Enter'&&String(event.target.id).startsWith('snipParam'))dialog.querySelector('[data-act="snippetFill"]')?.click();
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
  if(!document.hidden&&s&&v?.file&&editorShown(v)&&!dialog.open)checkFile(s,v.file);
}
window.addEventListener('focus',editorRefresh);
setInterval(editorRefresh,4500);
// ==== Git panel: branches, history, sync =========================================
// Everything between this line and "==== end of Git panel" belongs to the Git tab
// (main process side: electron/git.cjs). The rest of this file only calls
// gitChip, gitRow, gitPanel, gitCommands, gitKeeps and gitDispatch.
// Names, messages and authors come from the repository and are always escaped.
// Destructive operations are confirmed here and checked again in the main process.
Object.assign(paths,{pull:'M12 4v13m-6-6 6 6 6-6M5 21h14',push:'M12 20V7m-6 6 6-6 6 6M5 3h14',
  fetch:'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5M12 8v5l3 2',tag:'M3 4h8l10 10-7 7L4 11zM7.5 8h.1',back:'M15 6l-6 6 6 6'});
function gitState(v){
  return v.g||(v.g={view:'branches',data:null,error:'',filter:'',fold:{tags:true},items:[],detail:null,
    log:{scope:'head',query:'',by:'message',commits:[],rows:[],lanes:[],more:false,error:'',token:null},
    sync:{running:null,last:null,prune:false}});
}
const gitShort=oid=>String(oid||'').slice(0,7);
function gitAgo(time){
  if(!time)return '';
  const gap=Math.max(0,Date.now()/1000-time);
  for(const [size,unit] of [[31536000,' 年前'],[2592000,' 个月前'],[86400,' 天前'],[3600,' 小时前'],[60,' 分钟前']])
    if(gap>=size)return Math.floor(gap/size)+unit;
  return '刚刚';
}
const gitAb=(a,b)=>(a?`<span class="gitUp" title="领先上游 ${a} 个提交">↑${a}</span>`:'')+(b?`<span class="gitDown" title="落后上游 ${b} 个提交">↓${b}</span>`:'');
const gitFact=(label,value,cls='')=>`<div class="row fact"><span class="dim">${label}</span><span class="end clip ${cls}">${value}</span></div>`;
const gitFail=text=>{if($('gitError')?.isConnected&&dialog.open)$('gitError').textContent=text;else notify(text)};
const gitWhere=head=>head.detached?'分离头指针 '+gitShort(head.oid):head.branch+(head.unborn?'（尚无提交）':'');

// Status bar: the branch, how far it is from its upstream, and a running sync.
function gitChip(v){
  const sum=v?.gsum,name=sum?gitWhere(sum):v?.git?.branch;
  if(!name)return '';
  if(v.git)gitPulse(active());
  const busy=v.g?.sync.running;
  return `<button class="row gitChip" data-act="gitBranches" title="查看分支、历史与同步">${ic('branch')}<span class="clip">${esc(name)}</span>${sum?gitAb(sum.ahead,sum.behind):''}${busy?'<span class="mint">'+esc(busy.label)+'中…</span>':''}</button>`;
}
// Review panel: the branch row with ahead/behind and the sync buttons.
const gitRowInfo=v=>v?.gsum?gitAb(v.gsum.ahead,v.gsum.behind)+(v.gsum.upstream?'':'<span class="dim tiny">无上游</span>'):'';
function gitRow(s,git){
  gitPulse(s);
  return `<div class="tools row">${ic('branch')}<button class="clip gitName" data-act="gitBranches" title="${esc(git.branch)} · 查看分支">${esc(git.branch)}</button>
    <span id="gitRowInfo" class="row grow">${gitRowInfo(workspace(s))}</span>${ib('gitPull','pull','拉取（仅快进）')}${ib('gitPush','push','推送')}
    ${ib('gitCommitDlg','edit','更多提交选项：多行信息、修改上一次提交、提交后推送')}${ib('refresh','refresh','刷新 Git 状态')}</div>`;
}
async function gitPulse(s,force){
  const v=workspace(s);
  if(!v||v.gsumBusy||!force&&Date.now()-(v.gsumAt||0)<3000)return;
  v.gsumBusy=true;
  try{v.gsum=await request(s,'gitSummary')}catch{v.gsum=null}
  v.gsumBusy=false;v.gsumAt=Date.now();
  if(workspace(active())!==v)return;
  status();
  if(v.tab==='review'&&$('gitRowInfo'))$('gitRowInfo').innerHTML=gitRowInfo(v);
}
const gitCommands=()=>[['gitBranches','Git：分支','branch'],['gitHistory','Git：提交历史','history'],['gitSync','Git：同步与远端','fetch'],
  ['gitFetch','Git：获取（fetch）','fetch'],['gitPull','Git：拉取（pull）','pull'],['gitPush','Git：推送（push）','push'],
  ['gitCommitDlg','Git：提交…','check'],['gitNewBranch','Git：新建分支…','plus']];
// Actions that validate inside an open dialog and close it themselves.
const gitKeeps=key=>['gitCreate','gitCommitGo','gitPushGo','gitForceGo','gitResetGo','gitResetMode','gitUpApply'].includes(key);

function gitPanel(s){
  gitRender(s);
  gitLoad(s);
}
const gitShown=(s,v)=>workspace(active())===v&&active()===s&&v.tab==='git'&&layout.inspector;
async function gitLoad(s){
  const v=workspace(s),g=gitState(v),token=g.loading=Symbol();
  try{
    const data=await request(s,'gitBranches');
    if(g.loading!==token)return;
    g.data=data;g.error='';v.gsum=data.head;v.gsumAt=Date.now();
  }catch(error){
    if(g.loading!==token)return;
    g.data=null;g.error=message(error);
  }
  g.loading=null;
  if(workspace(active())!==v)return;
  status();
  if(!gitShown(s,v))return;
  gitRender(s);
  if(g.data&&g.view==='history'&&!g.detail&&!g.log.commits.length&&!g.log.token&&!g.log.error)gitLogLoad(s,true);
}
function gitRender(s){
  const v=workspace(s),g=gitState(v),panel=$('panel');
  if(!gitShown(s,v))return;
  if(!g.data){
    panel.innerHTML=g.error?empty(g.error,'branch',btn('gitRefresh','重试','refresh','linebtn')):empty('正在读取仓库…','branch');
    return;
  }
  const keep=$('gitScroll')?.scrollTop||0,focus=document.activeElement?.id;
  panel.innerHTML=gitHead(g)+`<div class="gitSeg row">${[['branches','分支'],['history','历史'],['sync','同步']].map(([id,t])=>btn('gitView:'+id,t,'',g.view===id?'cur':'')).join('')}</div>`+
    (g.view==='branches'?gitBranchesHtml(g):g.view==='history'?(g.detail?gitDetailHtml(g):gitHistoryHtml(g)):gitSyncHtml(g));
  gitWire(s);
  if(g.view==='history'&&g.detail?.flow)flowMount(g.detail.flow,s);
  if($('gitScroll'))$('gitScroll').scrollTop=keep;
  if(['gitFilter','gitQuery'].includes(focus)){const field=$(focus);field.focus();field.setSelectionRange?.(field.value.length,field.value.length)}
}
function gitHead(g){
  const d=g.data,h=d.head,run=g.sync.running;
  return `<div class="tools row gitTop">${ic('branch')}<strong class="clip ${h.detached?'gitWarn':''}" title="${h.detached?'不在任何分支上：新提交不属于任何分支，切换走之后只能通过 reflog 找回。可以从这里新建分支。':esc(h.branch)}">${esc(gitWhere(h))}</strong>
    ${gitAb(h.ahead,h.behind)}<span class="clip dim grow tiny">${h.upstream?(h.gone?'上游已删除：':'→ ')+esc(h.upstream):h.detached?'':'无上游'}</span>
    ${ib('gitFetch','fetch','获取（fetch）')}${ib('gitPull','pull','拉取（仅快进）')}${ib('gitPush','push','推送')}${ib('gitRefresh','refresh','刷新')}</div>
    ${d.state?`<div class="gitBanner warn row"><span class="grow">${esc(d.state.label)}进行中。在「审阅」中解决冲突并暂存后提交${d.state.name==='rebase'?'，变基需在终端执行 git rebase --continue':''}，或中止回到操作之前。</span>${d.state.name==='bisect'?'':btn('gitAbort','中止','','linebtn')}</div>`:''}
    ${run?`<div class="gitBanner row" id="gitRun">${gitRunHtml(run)}</div>`:''}`;
}
const gitRunHtml=run=>`<span class="dot on"></span><span>正在${esc(run.label)}… ${Math.round((Date.now()-run.since)/1000)} 秒</span><span class="clip grow dim mono tiny">${esc(run.line)}</span>${btn('gitCancel','取消','','linebtn')}`;

// ---- Branches --------------------------------------------------------------------
function gitBranchesHtml(g){
  return `<div class="row gitBar"><div class="row field grow">${ic('search')}<input id="gitFilter" aria-label="筛选分支或标签" placeholder="筛选分支或标签" autocomplete="off" spellcheck="false"></div>${btn('gitNewBranch','新建分支','plus','linebtn')}</div>
    <div class="grow scroll gitList" id="gitScroll"><div id="gitList">${gitBranchRows(g)}</div></div>`;
}
function gitBranchRows(g){
  const d=g.data,q=g.filter.toLowerCase().trim(),hit=item=>!q||item.name.toLowerCase().includes(q);
  g.items=[];
  const add=(kind,item)=>g.items.push({kind,...item})-1;
  const group=(key,label,list,row)=>{
    const shown=list.filter(hit),closed=g.fold[key]&&!q;
    return `<button class="groupLabel gitFold" data-act="gitFold:${key}">${ic(closed?'right':'down')}${label} · ${shown.length}</button>`+
      (closed?'':shown.map(row).join('')||smallNotice(q?'没有匹配项':'没有'+label));
  };
  const line=(kind,item,icon,extra,second)=>`<button class="gitRef ${item.current?'selected':''}" data-act="gitRef:${add(kind,item)}" title="${esc(item.name)}">
    ${ic(icon)}<span class="col grow"><span class="row"><span class="clip name">${esc(item.name)}</span>${extra}<span class="end dim tiny">${gitAgo(item.time)}</span></span>
    <span class="clip dim tiny">${second}${esc(item.subject)}</span></span></button>`;
  return group('local','本地分支',d.local,b=>line('branch',b,b.current?'check':'branch',
      gitAb(b.ahead,b.behind)+(b.gone?'<span class="gitWarn tiny">上游已删除</span>':'')+(b.elsewhere?'<span class="dim tiny">在其他工作树</span>':''),
      b.upstream?'→ '+esc(b.upstream)+' · ':''))+
    group('remote','远程分支',d.remote,b=>line('remote',b,'monitor',(b.default?'<span class="gitTag">默认</span>':'')+(b.local?'<span class="dim tiny">已跟踪</span>':''),''))+
    group('tags','标签',d.tags,t=>line('tag',t,'tag','',''))+(d.moreTags&&!g.fold.tags?smallNotice('仅显示最近的 200 个标签。'):'');
}
function gitRefMenu(s,i){
  const it=gitState(workspace(s)).items[i];
  if(!it)return;
  form={git:it};
  const rows=[],kind={branch:'本地分支',remote:'远程分支',tag:'标签'}[it.kind];
  if(it.kind==='branch'&&!it.current)rows.push(btn('gitSwitch','切换到此分支','check','item'));
  if(it.kind==='remote')rows.push(btn('gitTrack','检出为本地跟踪分支','check','item'));
  rows.push(btn('gitHist','查看提交历史','history','item'),btn('gitNewBranch:ref','从这里新建分支…','plus','item'));
  if(it.kind==='branch')rows.push(btn('gitRename','重命名…','edit','item'),btn('gitSetUp','设置上游…','monitor','item'),
    btn('gitPushRef','推送此分支…','push','item'),...(it.current?[]:[btn('gitDelete','删除分支…','close','item red')]));
  rows.push(btn('gitCopyName','复制名称','copy','item'));
  show(it.name,`<p class="tiny dim selectable">${kind}${it.current?'（当前）':''} · ${esc(gitShort(it.oid))} · ${esc(it.subject)}</p>${rows.join('')}`);
}
const gitFrom=it=>it?({kind:it.kind==='commit'?'oid':it.kind,name:it.kind==='commit'?it.oid:it.name}):null;
function gitNewBranch(s,it){
  const v=workspace(s),head=gitState(v).data?.head||v.gsum;
  form={git:it||null,from:gitFrom(it)};
  show('新建分支',`<p class="tiny dim selectable">起点：${it?esc(it.kind==='commit'?'提交 '+gitShort(it.oid)+' '+(it.subject||''):it.name):'当前 HEAD'+(head?'（'+esc(gitWhere(head))+'）':'')}</p>
    <input class="field" id="gitName" aria-label="分支名" placeholder="分支名，例如 feature/login" maxlength="200" autocomplete="off" spellcheck="false">
    <label class="gitCheck row"><input type="checkbox" id="gitSwitchTo" checked>创建后切换到新分支</label>
    ${it?.kind==='remote'?'<p class="tiny dim">新分支会以该远程分支为上游。</p>':''}
    <p id="gitError" class="red tiny selectable"></p>${footer('gitCreate','创建分支')}`,'gitName');
  $('gitSwitchTo').checked=true;
  if(it?.kind==='remote')$('gitName').value=it.name.split('/').slice(1).join('/');
}
async function gitCreate(s){
  const target=form,name=$('gitName').value.trim(),checkout=!!$('gitSwitchTo').checked;
  if(!name)return gitFail('请填写分支名。');
  try{
    await request(s,'gitBranchCreate',{name,checkout,...(target.from?{from:target.from}:{})});
    if(form===target&&dialog.open)dialog.close();
    notify(checkout?'已创建并切换到 '+name:'已创建分支 '+name);
  }catch(error){gitFail(message(error))}
  gitAfter(s,checkout);
}
// Git decides whether a dirty worktree can travel along; nothing is stashed or discarded here.
async function gitSwitch(s,target,extra={}){
  const v=workspace(s),sum=await request(s,'gitSummary');
  if(sum.dirty&&!confirm('工作区有 '+sum.dirty+' 项未提交的修改。\n\n切换时这些修改会原样带到目标分支；如果与目标分支冲突，Git 会拒绝切换并保持现状。AgentTerm 不会自动暂存（stash）或丢弃任何修改。\n\n继续切换？'))return;
  if(v.file?.dirty&&!confirm('编辑器中有未保存的修改。切换后文件内容可能变化，保存时会提示冲突。继续？'))return;
  try{
    const head=await request(s,'gitCheckout',{target,...extra});
    notify('已切换到 '+gitWhere(head));
  }finally{gitAfter(s,true)}
}
async function gitDelete(s,it){
  const info=await request(s,'gitPreflight',{action:'deleteBranch',name:it.name});
  if(!confirm('删除本地分支「'+it.name+'」？\n\n远端的同名分支不受影响。如果它还有未合并的提交，Git 会拒绝删除。'))return;
  const result=await request(s,'gitBranchDelete',{name:it.name}).finally(()=>gitAfter(s));
  if(result.ok)return notify('已删除分支 '+it.name+'（原位于 '+gitShort(result.oid)+'）');
  if(result.reason!=='unmerged'){show('无法删除分支',`<pre class="gitOut selectable">${esc(result.message)}</pre><div class="row footer">${btn('dismiss','关闭')}</div>`);return}
  form={git:it,expect:info.oid};
  show('分支尚未合并',`<pre class="gitOut selectable">${esc(result.message)}</pre>
    <div class="facts">${gitFact('分支',esc(it.name))}${gitFact('当前位置',esc(gitShort(info.oid)))}
    ${gitFact('只存在于此分支的提交',result.unique+' 个',result.unique?'red':'')}</div>
    <p class="tiny ${result.unique?'red':'dim'}">${result.unique?'强制删除后，这 '+result.unique+' 个提交不再属于任何分支、远程分支或标签，只能在一段时间内通过 reflog 找回。':'这些提交仍被其他分支、远程分支或标签引用，强制删除不会丢失提交。'}</p>
    <div class="row footer">${btn('dismiss','保留分支','','primary')}${btn('gitForceDelete','强制删除'+(result.unique?'（丢弃 '+result.unique+' 个提交）':''),'','danger')}</div>`);
}
async function gitForceDelete(s){
  const target=form;
  if(!target.git||!confirm('再次确认：强制删除分支「'+target.git.name+'」？'))return;
  const result=await request(s,'gitBranchDelete',{name:target.git.name,force:true,expect:target.expect}).finally(()=>gitAfter(s));
  notify('已强制删除 '+target.git.name+'。如需找回：git branch '+target.git.name+' '+result.oid);
}
function gitSetUp(s,it){
  const d=gitState(workspace(s)).data;
  form={git:it};
  show('设置上游',`<p class="tiny dim">上游决定「拉取」「推送」默认对应的远程分支，以及领先和落后的计数。</p>
    <select id="gitUpstream" aria-label="上游分支"><option value="">（不设置上游）</option>${d.remote.map(b=>`<option value="${esc(b.name)}" ${b.name===it.upstream?'selected':''}>${esc(b.name)}</option>`).join('')}</select>
    ${d.remote.length?'':'<p class="tiny dim">还没有远程分支。推送此分支时可以同时设置上游。</p>'}
    <p id="gitError" class="red tiny selectable"></p>${footer('gitUpApply','保存')}`);
  $('gitUpstream').value=it.upstream||'';
}
async function gitUpApply(s){
  const target=form,upstream=$('gitUpstream').value;
  try{
    await request(s,'gitUpstream',{branch:target.git.name,upstream});
    if(form===target&&dialog.open)dialog.close();
    notify(upstream?target.git.name+' 的上游已设为 '+upstream:'已取消 '+target.git.name+' 的上游');
  }catch(error){gitFail(message(error))}
  gitAfter(s);
}

// ---- History ---------------------------------------------------------------------
function gitHistoryHtml(g){
  const L=g.log,d=g.data;
  const scopes=[['head','当前：'+gitWhere(d.head)],['all','全部分支'],...d.local.map(b=>['b:'+b.name,b.name]),
    ...d.remote.map(b=>['r:'+b.name,b.name]),...d.tags.map(t=>['t:'+t.name,'标签 '+t.name])];
  if(!scopes.some(([id])=>id===L.scope))L.scope='head';
  return `<div class="gitBar col"><select id="gitScope" aria-label="历史范围">${scopes.map(([id,t])=>`<option value="${esc(id)}" ${id===L.scope?'selected':''}>${esc(t)}</option>`).join('')}</select>
    <div class="row"><select id="gitBy" aria-label="筛选方式">${[['message','提交信息'],['author','作者'],['path','路径']].map(([id,t])=>`<option value="${id}" ${id===L.by?'selected':''}>${t}</option>`).join('')}</select>
    <div class="row field grow">${ic('search')}<input id="gitQuery" aria-label="筛选提交" placeholder="回车筛选；路径为相对仓库根目录的文件或目录" autocomplete="off" spellcheck="false"></div></div></div>
    <div class="grow scroll gitList" id="gitScroll"><div id="gitList">${gitLogRows(g)}</div></div>`;
}
function gitLogRows(g){
  const L=g.log;
  return L.rows.join('')+(L.token?smallNotice('正在读取提交…'):L.error?`<div class="emptyLabel red selectable">${esc(L.error)}</div>`:
    L.more?btn('gitMore','加载更多','down','linebtn gitMore'):smallNotice(L.commits.length?'已到最早的提交 · 共 '+L.commits.length+' 个':L.query.trim()?'没有匹配的提交':'还没有提交'));
}
// One row of the graph. `lanes` holds, per column, the commit expected next.
function gitGraph(lanes,c){
  let col=lanes.indexOf(c.oid);
  const started=col<0;
  if(started){col=lanes.indexOf(null);if(col<0)col=lanes.length;lanes[col]=c.oid}
  const before=lanes.slice(),outs=[];
  lanes.forEach((oid,i)=>{if(i!==col&&oid===c.oid)lanes[i]=null});
  lanes[col]=null;
  // Git lists by date, so with skewed clocks a parent can come before its child.
  // Such a parent is already drawn: no lane is kept waiting for it.
  const seen=lanes.seen||(lanes.seen=new Set());
  seen.add(c.oid);
  c.parents.forEach((p,n)=>{
    if(seen.has(p))return;
    let at=lanes.indexOf(p);
    if(at<0){at=n?lanes.indexOf(null):col;if(at<0)at=lanes.length;lanes[at]=p}
    outs.push(at);
  });
  while(lanes.length&&lanes.at(-1)==null)lanes.pop();
  const max=9,x=i=>7+Math.min(i,max)*11,h=38,mid=h/2,color=i=>['#50f9bf','#8fb8ff','#ffd37a','#d9a0ff','#ff938b','#9fe08a'][i%6];
  const path=(x1,y1,x2,y2,i)=>`<path stroke="${color(i)}" d="M${x1} ${y1}${x1===x2?'L'+x2+' '+y2:'C'+x1+' '+(y1+y2)/2+' '+x2+' '+(y1+y2)/2+' '+x2+' '+y2}"/>`;
  const parts=[];
  before.forEach((oid,i)=>{
    if(oid==null||i===col&&started)return;
    parts.push(oid===c.oid?path(x(i),0,x(col),mid,i):path(x(i),0,x(i),h,i));
  });
  outs.forEach(at=>parts.push(path(x(col),mid,x(at),h,at)));
  const width=x(Math.max(before.length,lanes.length,1)-1)+7;
  return `<svg class="gitGraph" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}" aria-hidden="true">${parts.join('')}<circle cx="${x(col)}" cy="${mid}" r="${c.parents.length>1?3:3.6}" fill="${c.parents.length>1?'#0a1f25':color(col)}" stroke="${color(col)}"/></svg>`;
}
const gitRefs=refs=>refs.map(r=>`<span class="gitTag ${r.kind}${r.head?' head':''}" title="${esc(r.name)}">${r.kind==='tag'?ic('tag'):''}${esc(r.name)}</span>`).join('');
function gitLogRow(c,i,lanes){
  return `<button class="gitCommit" data-act="gitOpen:${i}" title="${esc(c.subject)}">${lanes?gitGraph(lanes,c):''}<span class="col grow">
    <span class="row">${gitRefs(c.refs)}<span class="clip">${esc(c.subject)||'（无提交信息）'}</span></span>
    <span class="row dim tiny"><span class="clip">${esc(c.author)}</span><span>${gitAgo(c.time)}</span><span class="end mono">${esc(gitShort(c.oid))}</span></span></span></button>`;
}
async function gitLogLoad(s,reset){
  const v=workspace(s),g=gitState(v),L=g.log;
  if(L.token&&!reset)return;
  if(reset)Object.assign(L,{commits:[],rows:[],lanes:[],more:false,error:''});
  const token=L.token=Symbol(),query=L.query.trim();
  const args={skip:L.commits.length,limit:150,...(L.scope==='all'?{all:true}:L.scope==='head'?{}:
    {from:{kind:{b:'branch',r:'remote',t:'tag'}[L.scope[0]],name:L.scope.slice(2)}}),...(query?{query,by:L.by}:{})};
  const paint=()=>{if(gitShown(s,v)&&g.view==='history'&&!g.detail)$('gitList').innerHTML=gitLogRows(g)};
  paint();
  try{
    const page=await request(s,'gitLog',args);
    if(L.token!==token)return;
    // The graph needs every commit of the range, so a filtered list is drawn flat.
    for(const c of page.commits)L.rows.push(gitLogRow(c,L.commits.push(c)-1,query?null:L.lanes));
    L.more=page.more;
  }catch(error){
    if(L.token!==token)return;
    L.error=message(error);
  }
  L.token=null;paint();
}
async function gitOpen(s,commit){
  const v=workspace(s),g=gitState(v),d=g.detail={oid:commit.oid,subject:commit.subject,info:null,error:'',flow:null};
  g.view='history';gitRender(s);
  try{d.info=await request(s,'gitShow',{oid:commit.oid})}catch(error){d.error=message(error)}
  if(g.detail!==d)return;
  if(d.info?.files.length){
    d.flow=flowNew('gitDiff',d.oid,f=>request(s,'gitShowDiff',{oid:d.oid,path:f.path}));
    flowSet(d.flow,d.info.files);
  }
  gitRender(s);
}
function gitDetailHtml(g){
  const d=g.detail,c=d.info;
  const top=`<div class="tools row">${btn('gitBack','返回','back','linebtn')}<span class="mono selectable">${esc(gitShort(d.oid))}</span>${ib('gitCopy','copy','复制完整哈希')}<span class="end"></span>${c?btn('gitActs','操作','more','linebtn'):''}</div>`;
  if(!c)return top+(d.error?`<div class="emptyLabel red selectable">${esc(d.error)}</div>`:smallNotice('正在读取提交…'));
  const when=new Date(c.time*1000).toLocaleString('zh-CN',{hour12:false});
  return top+`<div class="gitMeta scroll"><pre class="gitMsg selectable">${esc(c.message)||'（无提交信息）'}</pre>
    <div class="row wrap">${gitRefs(c.refs)}${c.pushed?'<span class="dim tiny">已在远程分支上</span>':'<span class="dim tiny">尚未推送</span>'}</div>
    <div class="tiny dim selectable">${esc(c.author)} &lt;${esc(c.email)}&gt; · ${esc(when)}${c.committer!==c.author?' · 提交者 '+esc(c.committer):''}</div>
    <div class="tiny dim row wrap"><span class="mono selectable">${esc(c.oid)}</span>${c.parents.map((p,n)=>btn('gitParent:'+n,(c.parents.length>1?'父提交 '+(n+1)+' ':'父提交 ')+esc(gitShort(p)),'','gitLink mono')).join('')}</div></div>
    <div class="groupLabel">${c.parents.length>1?'相对第一个父提交的改动':'改动的文件'} · ${c.total}${c.total>c.files.length?'（仅列出前 '+c.files.length+' 个）':''}</div>`+
    (d.flow?flowShell(d.flow):smallNotice('此提交没有改动文件'));
}
function gitCopy(text,label){
  const field=document.createElement('textarea');
  field.value=text;field.style.cssText='position:fixed;opacity:0';
  (dialog.open?dialog:document.body)?.append(field);
  field.select?.();
  const ok=document.execCommand?.('copy');
  field.remove();
  notify(ok?'已复制 '+label:'无法复制，请手动选择文本');
}
function gitActs(s){
  const g=gitState(workspace(s)),c=g.detail?.info,head=g.data?.head||workspace(s).gsum;
  if(!c||!head)return;
  form={git:{kind:'commit',oid:c.oid,subject:c.message.split('\n')[0]}};
  const here=head.oid===c.oid,on=head.detached?'当前 HEAD':'「'+esc(head.branch)+'」';
  show(gitShort(c.oid)+' '+form.git.subject,`<p class="tiny dim">当前位置：${esc(gitWhere(head))}${here?' · 就是此提交':''}</p>
    ${btn('gitCopy','复制完整哈希','copy','item')}${btn('gitNewBranch:ref','从此提交新建分支…','plus','item')}
    ${here?'':btn('gitDetach','检出此提交（分离头指针）…','monitor','item')}
    ${btn('gitRevert','还原此提交（revert，生成反向提交）…','undo','item')}
    ${here?'':btn('gitPick','拣选到'+on+'（cherry-pick）…','check','item')}
    ${here&&!head.dirty?'':btn('gitResetOpen','将'+on+'重置到此提交…','history','item red')}`);
}
async function gitSequence(s,op){
  const target=form.git,revert=op==='gitRevert';
  const p=await request(s,'gitPreflight',{action:'pick',oid:target.oid});
  if(!confirm((revert?'还原提交 ':'拣选提交 ')+gitShort(p.oid)+'「'+target.subject+'」？\n\n'+
    (revert?'会在'+(p.detached?'当前 HEAD':'分支「'+p.branch+'」')+'上生成一个新的反向提交，原提交保留在历史中。':
      '会把这个提交的改动作为一个新提交加到'+(p.detached?'当前 HEAD':'分支「'+p.branch+'」')+'上。')+
    (p.merge?'\n这是一个合并提交，将以它的第一个父提交为基准。':'')+
    (p.dirty?'\n\n工作区有 '+p.dirty+' 项未提交的修改；如果与这次操作冲突，Git 会拒绝执行并保持现状。':'')+
    '\n\n出现冲突时仓库会停在中间状态，可以解决后提交，或中止回到操作之前。'))return;
  const result=await request(s,op,{oid:p.oid,expectHead:p.head}).finally(()=>gitAfter(s,true));
  if(result.ok)return notify(revert?'已还原，新提交 '+gitShort(result.oid):'已拣选，新提交 '+gitShort(result.oid));
  gitStopped(s,result);
}
function gitStopped(s,result){
  form={git:result.state};
  show('需要处理冲突',`<pre class="gitOut selectable">${esc(result.message)}</pre>
    <div class="row footer">${btn('dismiss','稍后处理')}${btn('review','去审阅面板','diff','linebtn')}${btn('gitAbort','中止并恢复','','primary')}</div>`);
}
async function gitAbort(s){
  const state=(await request(s,'gitBranches')).state;
  if(!state)return gitAfter(s);
  if(!confirm('中止'+state.label+'？\n\n仓库会回到这次操作开始之前的状态，期间为解决冲突所做的修改将被丢弃。'))return;
  await request(s,'gitAbort',{state:state.name}).finally(()=>gitAfter(s,true));
  notify('已中止'+state.label);
}
async function gitResetOpen(s,mode='mixed',plan){
  const target=form.git;
  plan=plan||await request(s,'gitPreflight',{action:'reset',oid:target.oid});
  form={git:target,plan,mode};
  const where=plan.detached?'HEAD':plan.branch,hard=mode==='hard';
  const help={soft:'只移动分支。被移出的提交的改动保留在暂存区，工作区不变。',mixed:'移动分支并清空暂存区。所有改动保留在工作区（未暂存）。',
    hard:'移动分支，并把暂存区和工作区都恢复成目标提交的内容。未提交的修改会被丢弃。'}[mode];
  show('重置到 '+gitShort(plan.oid),`<p class="tiny dim selectable">${esc(target.subject||'')}</p>
    <div class="facts">${gitFact('将被移动',esc(plan.detached?'分离的 HEAD':'分支 '+plan.branch))}${gitFact('当前位置',esc(gitShort(plan.head)))}
    ${gitFact('不再属于该分支的提交',plan.dropped+' 个',plan.dropped?'red':'')}${gitFact('未提交修改的文件',plan.dirtyTotal+' 个',hard&&plan.dirtyTotal?'red':'')}</div>
    <div class="options">${[['soft','--soft'],['mixed','--mixed'],['hard','--hard']].map(([id,t])=>btn('gitResetMode:'+id,t,'',id===mode?'active':'')).join('')}</div>
    <p class="tiny ${hard?'red':'dim'}">${help}</p>
    ${plan.dropped?'<p class="tiny dim">被移出的提交仍可在一段时间内通过 reflog 找回；如果它们已经推送，本地将落后于远端。</p>':''}
    ${hard?`${plan.dirtyTotal?`<p class="tiny red">以下 ${plan.dirtyTotal} 个文件的未提交修改将被丢弃：</p><div class="gitStaged scroll tiny selectable red">${plan.dirty.map(esc).join('<br>')}${plan.dirtyTotal>plan.dirty.length?'<br>…':''}</div>`:''}
      <p class="tiny dim">重置前会把已跟踪文件的未提交修改备份为一个不属于任何分支的提交（refs/agentterm/reset-backup/…）。未跟踪的文件不受影响。</p>
      <h4>输入 ${esc(where)} 以确认硬重置</h4><input class="field" id="gitConfirm" aria-label="确认" autocomplete="off" spellcheck="false">`:''}
    <p id="gitError" class="red tiny selectable"></p>
    <div class="row footer">${btn('dismiss','取消','',hard?'primary':'')}${btn('gitResetGo',hard?'丢弃修改并重置':'重置','',hard?'danger':'primary')}</div>`);
}
async function gitResetGo(s){
  const target=form,{plan,mode}=target,hard=mode==='hard';
  if(hard&&$('gitConfirm').value.trim()!==(plan.detached?'HEAD':plan.branch))return gitFail('输入的名称不一致。');
  if(hard){
    // Optional checkpoint from the review feature. Without it the backup ref made
    // by the main process is the only safety net, and the dialog said so.
    const failed=await api('checkpoint',{project:s.project,id:s.id,session:s.id,reason:'reset --hard'}).then(()=>'',error=>message(error));
    if(failed&&!/不支持的操作/.test(failed)&&!confirm('无法创建检查点：'+failed+'\n\n仍然继续硬重置？'))return;
  }
  try{
    const result=await request(s,'gitReset',{oid:plan.oid,mode,expectHead:plan.head,...(hard?{confirm:'hard:'+plan.oid}:{})});
    if(form===target&&dialog.open)dialog.close();
    notify('已重置到 '+gitShort(result.oid)+'。原位置 '+gitShort(result.previous)+
      (result.backup?'\n未提交的修改已备份：git stash apply '+result.backup:''));
  }catch(error){gitFail(message(error))}
  gitAfter(s,true);
}

// ---- Commit ----------------------------------------------------------------------
async function gitCommitDialog(s){
  const v=workspace(s),p=await request(s,'gitPreflight',{action:'commit'});
  if(active()!==s)return;
  const who=p.identity,draft=(v.commit||'').split('\n');
  form={git:'commit',pre:p};
  show('提交',`<div class="tiny dim">${esc(gitWhere(p.head))} · 已暂存 ${p.staged.length} 个文件</div>
    <div class="gitStaged scroll tiny selectable" id="gitStagedList">${p.staged.map(esc).join('<br>')||'没有已暂存的文件。可在「审阅」中暂存，或勾选下方的「修改上一次提交」只改提交信息。'}</div>
    <input class="field" id="gitTitle" aria-label="提交标题" placeholder="标题（必填）" maxlength="300" autocomplete="off">
    <textarea class="field" id="gitBodyText" aria-label="提交正文" rows="5" placeholder="正文（可选，可多行）" spellcheck="false"></textarea>
    <div class="tiny selectable ${who.usable?'dim':'red'}">${who.usable?'提交身份：'+esc(who.name)+' &lt;'+esc(who.email)+'&gt;'+(who.configured?'':'<br><span class="gitWarn">尚未配置 user.name / user.email，这是 Git 根据系统账户推断的身份。</span>'):esc(p.help).replace(/\n/g,'<br>')}</div>
    ${p.last?`<label class="gitCheck row"><input type="checkbox" id="gitAmend"><span class="clip">修改上一次提交（amend）：${esc(gitShort(p.last.oid))} ${esc(p.last.message.split('\n')[0])}</span></label>
    <p id="gitAmendNote" class="tiny red" hidden>上一次提交已经推送到远端。修改后本地与远端的历史不再一致，只能强制推送，会影响其他已拉取该提交的人。</p>`:''}
    <label class="gitCheck row"><input type="checkbox" id="gitThenPush">提交后推送</label>
    <p id="gitError" class="red tiny selectable"></p>${footer('gitCommitGo','提交')}`,'gitTitle');
  $('gitTitle').value=draft[0]||'';
  $('gitBodyText').value=draft.slice(1).join('\n').replace(/^\n+/,'');
  if(p.last)$('gitAmend').onchange=()=>{
    const on=!!$('gitAmend').checked;
    $('gitAmendNote').hidden=!(on&&p.last?.pushed);
    if(on&&p.last&&!$('gitTitle').value.trim()){
      const [title,...rest]=p.last.message.split('\n');
      $('gitTitle').value=title;$('gitBodyText').value=rest.join('\n').replace(/^\n+/,'');
    }
  };
}
async function gitCommitGo(s){
  const target=form,p=target.pre,v=workspace(s),button=dialog.querySelector('[data-act="gitCommitGo"]');
  const title=$('gitTitle').value.trim(),body=$('gitBodyText').value.replace(/\s+$/,'');
  const amend=!!p.last&&!!$('gitAmend').checked,push=!!$('gitThenPush').checked;
  if(!title)return gitFail('请填写标题。');
  if(!amend&&!p.staged.length)return gitFail('没有已暂存的文件。');
  if(!p.identity.usable)return gitFail(p.help);
  if(amend&&p.last.pushed&&!confirm('上一次提交已经推送到远端。\n\n修改它会改写历史，之后只能强制推送，并影响其他已拉取该提交的人。\n\n确定修改？'))return;
  button.disabled=true;
  try{
    await request(s,'gitCommit',{message:title+(body?'\n\n'+body:''),stagedVersion:p.stagedVersion,amend,...(amend&&p.last.pushed?{allowPushed:true}:{})});
    v.commit='';
    if(form===target&&dialog.open)dialog.close();
    notify(amend?'已修改上一次提交':'已提交至本地仓库');
  }catch(error){
    button.disabled=false;
    gitFail(message(error));
    if(/已变化/.test(message(error))&&form===target){
      // The staged set moved under the dialog: show the new one and let the user confirm again.
      target.pre=await request(s,'gitPreflight',{action:'commit'});
      if(form===target&&dialog.open){
        $('gitStagedList').innerHTML=target.pre.staged.map(esc).join('<br>')||'没有已暂存的文件。';
        gitFail('暂存区或 HEAD 刚刚发生了变化，上方已更新为最新的暂存文件。请核对后再次点击提交。');
      }
    }
    return gitAfter(s);
  }
  gitAfter(s);
  if(push)return gitPush(s);
}

// ---- Sync ------------------------------------------------------------------------
function gitSyncHtml(g){
  const d=g.data,h=d.head,who=d.identity,last=g.sync.last;
  return `<div class="grow scroll gitSync" id="gitScroll">
    <div class="groupLabel">当前分支</div>
    <div class="facts">${gitFact('分支',esc(gitWhere(h)),h.detached?'gitWarn':'')}${gitFact('上游',h.upstream?esc(h.upstream)+(h.gone?'（已删除）':''):'未设置')}
    ${h.upstream&&!h.gone?gitFact('领先 / 落后',(h.ahead||0)+' / '+(h.behind||0)):''}${gitFact('未提交的修改',h.dirty+' 项')}</div>
    <div class="row wrap">${btn('gitFetch','获取','fetch','linebtn')}${btn('gitPull','拉取','pull','linebtn')}${btn('gitPush','推送','push','linebtn')}${btn('gitCommitDlg','提交…','check','linebtn')}</div>
    <label class="gitCheck row"><input type="checkbox" id="gitPrune">获取时清理远端已删除的分支（--prune）</label>
    <p class="tiny dim">拉取默认只做快进（--ff-only）；无法快进时会让你选择变基或合并。${btn('gitForce','强制推送…','','gitLink red')}</p>
    <div class="groupLabel">远端 · ${d.remotes.length}</div>
    ${d.remotes.map(r=>`<div class="gitRemote"><strong>${esc(r.name)}</strong><div class="tiny dim selectable">${esc(r.fetch)}${r.push&&r.push!==r.fetch?'<br>推送：'+esc(r.push):''}</div></div>`).join('')||smallNotice('没有配置远端。请在终端运行 git remote add origin <地址>。')}
    <div class="groupLabel">提交身份</div>
    <div class="tiny selectable gitRemote ${who.usable?'':'red'}">${who.usable?esc(who.name)+' &lt;'+esc(who.email)+'&gt;'+(who.configured?'':'<br><span class="gitWarn">尚未配置 user.name / user.email，这是 Git 根据系统账户推断的身份。</span>'):'尚未配置。请在终端运行 git config --global user.name 与 user.email。'}</div>
    ${last?`<div class="groupLabel">最近一次${esc(last.label)} · ${last.ok?'成功':'未完成'}</div><div class="tiny gitRemote ${last.ok?'':'red'} selectable">${esc(last.message)}</div>${last.output?`<pre class="gitOut selectable">${esc(last.output)}</pre>`:''}`:''}
    <p class="tiny dim gitRemote">网络操作使用你系统里的 Git 配置（凭证助手、SSH agent）。AgentTerm 不保存、不读取也不传递凭证，需要输入密码时会失败并提示改在终端完成一次认证。Git 钩子（pre-commit、pre-push 等）按默认方式运行。</p></div>`;
}
function gitWire(s){
  const v=workspace(s),g=gitState(v),L=g.log;
  if(g.view==='branches'){
    $('gitFilter').value=g.filter;
    $('gitFilter').oninput=()=>{g.filter=$('gitFilter').value;$('gitList').innerHTML=gitBranchRows(g)};
  }else if(g.view==='history'&&!g.detail){
    const reload=()=>{L.scope=$('gitScope').value||'head';L.by=$('gitBy').value||'message';L.query=$('gitQuery').value;gitLogLoad(s,true)};
    $('gitScope').value=L.scope;$('gitBy').value=L.by;$('gitQuery').value=L.query;
    $('gitScope').onchange=$('gitBy').onchange=$('gitQuery').onchange=reload;
    $('gitScroll').onscroll=()=>{
      const box=$('gitScroll');
      if(L.more&&!L.token&&box.scrollTop+box.clientHeight>box.scrollHeight-400)gitLogLoad(s);
    };
  }else if(g.view==='sync'){
    $('gitPrune').checked=g.sync.prune;
    $('gitPrune').onchange=()=>{g.sync.prune=!!$('gitPrune').checked};
  }
}
// After anything that may have moved refs, the index or files.
function gitAfter(s,files){
  const v=workspace(s),g=gitState(v);
  if(!v)return;
  if(files){v.tree=new Map();v.loading=new Set()}
  Object.assign(g.log,{commits:[],rows:[],lanes:[],more:false,error:'',token:null});
  gitPulse(s,true);
  refreshGit(s,true);
  if(gitShown(s,v))gitLoad(s);else g.data=null;
}
// Fetch, pull and push run outside the disk queue in the main process. The
// panel shows what is running, polls its last progress line and can cancel it.
async function gitNet(s,op,args,label){
  const v=workspace(s),g=gitState(v);
  if(g.sync.running){notify('正在'+g.sync.running.label+'，请等待完成或先取消');return null}
  const run=g.sync.running={label,since:Date.now(),line:''};
  const paint=()=>{if(gitShown(s,v)&&$('gitRun')?.isConnected)$('gitRun').innerHTML=gitRunHtml(run)};
  const timer=setInterval(()=>request(s,'gitProgress').then(p=>{if(p&&g.sync.running===run){run.line=p.line;paint()}},()=>{}),700);
  status();gitRender(s);
  let result;
  try{result=await request(s,op,args)||{ok:false,reason:'error',message:'没有返回结果',output:''}}
  catch(error){result={ok:false,reason:'error',message:message(error),output:''}}
  clearInterval(timer);
  g.sync.running=null;
  g.sync.last={...result,label};
  if(result.head)v.gsum=result.head;
  notify(result.ok?result.message:label+'未完成：'+result.message);
  gitAfter(s,op==='gitPull');
  if(result.reason==='stopped')gitStopped(s,result);
  return result;
}
async function gitPull(s,mode='ff'){
  const result=await gitNet(s,'gitPull',{mode},{ff:'拉取',rebase:'拉取并变基',merge:'拉取并合并'}[mode]||'拉取');
  if(result?.reason!=='diverged')return;
  form={git:'pull'};
  show('无法快进',`<p>${esc(result.message)}</p>
    <p class="tiny dim">变基：把本地的提交改写到远端提交之后，历史保持线性。已经推送过的本地提交不建议变基。<br>合并：生成一个合并提交，不改写已有提交。<br>两种方式都可能产生冲突；冲突时仓库会停在中间状态，可以解决后继续，或中止回到拉取之前。</p>
    <div class="row footer">${btn('dismiss','取消，稍后在终端处理')}${btn('gitPull:rebase','变基（rebase）','','linebtn')}${btn('gitPull:merge','合并（merge）','','linebtn')}</div>`);
}
async function gitPush(s,branch){
  const plan=await request(s,'gitPreflight',{action:'push',...(branch?{branch}:{})});
  if(!plan.setUpstream)return gitNet(s,'gitPush',{branch:plan.branch},'推送');
  form={git:'push',plan};
  show('推送并设置上游',`<p class="tiny dim">分支「${esc(plan.branch)}」${plan.upstream?'目前的上游是 '+esc(plan.upstream):'还没有上游'}。确认后会推送到下面的远端分支，并把它设为上游，之后可以直接拉取和推送。</p>
    <h4>远端</h4><select id="gitRemote" aria-label="远端">${plan.remotes.map(name=>`<option value="${esc(name)}" ${name===plan.remote?'selected':''}>${esc(name)}</option>`).join('')}</select>
    <h4>远端分支名</h4><input class="field" id="gitTo" aria-label="远端分支名" maxlength="200" autocomplete="off" spellcheck="false">
    <p id="gitError" class="red tiny selectable"></p>${footer('gitPushGo','推送并设置上游')}`);
  $('gitRemote').value=plan.remote;$('gitTo').value=plan.to;
}
async function gitPushGo(s){
  const {plan}=form,remote=$('gitRemote').value,to=$('gitTo').value.trim();
  if(!remote||!to)return gitFail('请选择远端并填写分支名。');
  dialog.close();
  return gitNet(s,'gitPush',{branch:plan.branch,remote,to,setUpstream:true},'推送');
}
async function gitForce(s){
  const plan=await request(s,'gitPreflight',{action:'push'});
  if(!plan.tracking)return notify('远端还没有分支 '+plan.remote+'/'+plan.to+'，直接推送即可，不需要强制。');
  if(!plan.behind)return notify('远端没有本地缺少的提交，直接推送即可，不需要强制。');
  const name=plan.remote+'/'+plan.to;
  form={git:'force',plan};
  show('强制推送',`<p class="red">强制推送会用本地的「${esc(plan.branch)}」覆盖远端的 ${esc(name)}。远端上不在本地历史里的提交会从这个分支消失，其他人基于它们的工作会受到影响，而且无法从这里撤销。</p>
    <div class="facts">${gitFact('远端分支',esc(name))}${gitFact('远端的已知位置',esc(gitShort(plan.tracking)))}
    ${gitFact('将从远端分支消失的提交',plan.behind+' 个','red')}${gitFact('将推送的本地提交',plan.ahead+' 个')}</div>
    <p class="tiny dim">只使用 --force-with-lease，并固定在上面的已知位置：如果远端在你上次获取之后又有新的提交，Git 会拒绝这次推送。建议先「获取」，在历史中核对将被覆盖的提交。</p>
    ${plan.protected?`<label class="gitCheck row red"><input type="checkbox" id="gitProtected">${esc(name)} 是默认分支，我确认要改写它的历史</label>`:''}
    <h4>输入 ${esc(name)} 以确认</h4><input class="field" id="gitConfirm" aria-label="确认" autocomplete="off" spellcheck="false">
    <p id="gitError" class="red tiny selectable"></p>
    <div class="row footer">${btn('dismiss','取消','','primary')}${btn('gitForceGo','强制推送','','danger')}</div>`);
}
async function gitForceGo(s){
  const {plan}=form,name=plan.remote+'/'+plan.to,typed=$('gitConfirm').value.trim();
  if(typed!==name)return gitFail('输入的名称不一致。');
  if(plan.protected&&!$('gitProtected').checked)return gitFail('请勾选对默认分支的确认。');
  dialog.close();
  return gitNet(s,'gitPush',{branch:plan.branch,remote:plan.remote,to:plan.to,force:true,confirm:typed,expect:plan.tracking,
    ...(plan.protected?{confirmProtected:true}:{}),...(plan.setUpstream?{setUpstream:true}:{})},'强制推送');
}
function gitShow(s,view){
  const v=workspace(s),g=gitState(v);
  g.view=view;
  if(view!=='history')g.detail=null;
  if(v.tab!=='git'||!layout.inspector||pair)return changeTab('git');
  gitRender(s);
  if(view==='history'&&g.data&&!g.detail&&!g.log.commits.length&&!g.log.token)gitLogLoad(s,true);
}
async function gitDispatch(key,arg,s,v){
  if(!key.startsWith('git'))return;
  if(!s)return notify('请先选择会话');
  const g=gitState(v),it=form?.git,i=Number(arg);
  switch(key){
    case 'git':return changeTab('git');
    case 'gitBranches':return gitShow(s,'branches');
    case 'gitHistory':return gitShow(s,'history');
    case 'gitSync':return gitShow(s,'sync');
    case 'gitView':return gitShow(s,['branches','history','sync'].includes(arg)?arg:'branches');
    case 'gitRefresh':g.log.commits=[];g.log.rows=[];g.log.error='';gitPulse(s,true);return gitLoad(s);
    case 'gitFold':g.fold[arg]=!g.fold[arg];return gitRender(s);
    case 'gitRef':return gitRefMenu(s,i);
    case 'gitNewBranch':return gitNewBranch(s,arg==='ref'?it:null);
    case 'gitCreate':return gitCreate(s);
    case 'gitSwitch':return it&&gitSwitch(s,{kind:'branch',name:it.name});
    case 'gitTrack':return it&&gitSwitch(s,{kind:'remote',name:it.name});
    case 'gitDetach':
      if(!it||!confirm('检出提交 '+gitShort(it.oid)+'？\n\n这会进入「分离头指针」状态：HEAD 不在任何分支上，之后的新提交不属于任何分支，切换走之后只能通过 reflog 找回。\n如果想在这里继续开发，请改用「从此提交新建分支」。'))return;
      return gitSwitch(s,{kind:'oid',name:it.oid},{detach:true});
    case 'gitRename':{
      if(!it)return;
      const to=(await ask('将分支「'+it.name+'」重命名为',it.name))?.trim();
      if(!to||to===it.name)return;
      await request(s,'gitBranchRename',{name:it.name,to}).finally(()=>gitAfter(s));
      return notify('已重命名为 '+to+(it.upstream?'。远端分支 '+it.upstream+' 不会随之改名':''));
    }
    case 'gitDelete':return it&&gitDelete(s,it);
    case 'gitForceDelete':return gitForceDelete(s);
    case 'gitSetUp':return it&&gitSetUp(s,it);
    case 'gitUpApply':return gitUpApply(s);
    case 'gitPushRef':return it&&gitPush(s,it.name);
    case 'gitCopyName':return it&&gitCopy(it.name,it.name);
    case 'gitHist':
      if(!it)return;
      g.log.scope={branch:'b:',remote:'r:',tag:'t:'}[it.kind]+it.name;g.log.query='';g.detail=null;g.log.commits=[];
      return gitShow(s,'history');
    case 'gitMore':return gitLogLoad(s);
    case 'gitOpen':return g.log.commits[i]&&gitOpen(s,g.log.commits[i]);
    case 'gitParent':return g.detail?.info?.parents[i]&&gitOpen(s,{oid:g.detail.info.parents[i]});
    case 'gitBack':g.detail=null;gitRender(s);if(!g.log.commits.length&&!g.log.token)gitLogLoad(s,true);return;
    case 'gitCopy':{const oid=it?.oid||g.detail?.oid;return oid&&gitCopy(oid,gitShort(oid))}
    case 'gitActs':return gitActs(s);
    case 'gitRevert':case 'gitPick':return it?.oid&&gitSequence(s,key==='gitPick'?'gitCherryPick':'gitRevert');
    case 'gitResetOpen':return it?.oid&&gitResetOpen(s);
    case 'gitResetMode':return form.plan&&gitResetOpen(s,['soft','mixed','hard'].includes(arg)?arg:'mixed',form.plan);
    case 'gitResetGo':return form.plan&&gitResetGo(s);
    case 'gitAbort':return gitAbort(s);
    case 'gitCommitDlg':return gitCommitDialog(s);
    case 'gitCommitGo':return form.pre&&gitCommitGo(s);
    case 'gitFetch':return gitNet(s,'gitFetch',{prune:g.sync.prune},'获取');
    case 'gitPull':return gitPull(s,['rebase','merge'].includes(arg)?arg:'ff');
    case 'gitPush':return gitPush(s);
    case 'gitPushGo':return form.plan&&gitPushGo(s);
    case 'gitForce':return gitForce(s);
    case 'gitForceGo':return form.plan&&gitForceGo(s);
    case 'gitCancel':return request(s,'gitCancel').then(found=>{if(!found)notify('没有正在进行的同步')});
  }
}
// Plugins were installed, removed or switched: take the new contributions and redraw what shows them.
window.agentTermPlugins=data=>{
  plugIn(data);
  if(!ready)return;
  plugFeed(data);
  applyTheme();
  toolbar();welcome();sidebar();status();
  for(const id of running.keys()){const s=session(id);if(s)heading(s)}
};
window.addEventListener('focus',()=>{
  const s=active(),v=workspace(s);
  if(!document.hidden&&s&&v?.tab==='git'&&layout.inspector&&!dialog.open&&!v.g?.sync.running&&!v.g?.detail)gitLoad(s);
});
// ==== end of Git panel ============================================================
// ==== Plugins: panel, install confirmation, panel frames ==========================
// Everything between this line and "==== end of plugins" belongs to the plugin UI
// (spec: Docs/Plugins.md sections 6 and 7; main process side: electron/plugins/). The
// rest of this file only calls plugTab, pluginTabs, pluginInspector, pluginResults,
// pluginKeeps and pluginDispatch, and reads plug.solo.
// Every string that comes from a plugin, a manifest or the index is untrusted: it is
// clipped and escaped, and is never used as markup or as a link.
const PLUG_MESSAGE=256*1024;
const plug={solo:'',view:'installed',list:null,error:'',loading:false,turn:0,contrib:{},online:false,ack:false,
  index:null,generated:'',indexState:'idle',indexError:'',indexTurn:0,query:'',open:new Set(),updates:new Map(),checked:'',
  rows:[],found:[],tabs:[],cmds:[],themes:[],pending:null,prep:0,busy:false,addr:'',addrError:'',theme:'default',frame:null,removing:'',detail:null,info:new Map()};
const plugIdRule=/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
// Control and bidirectional-override characters could hide or reorder what a label says.
const plugClean=text=>String(text??'').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu,' ');
const plugClip=(text,max)=>{const t=plugClean(text).trim();return t.length>max?t.slice(0,max)+'…':t};
const pt=(text,max=80)=>esc(plugClip(text,max));
const plugArr=value=>Array.isArray(value)?value:[];
const plugStrings=value=>plugArr(value).filter(item=>typeof item==='string');
const plugSame=(a,b)=>String(a).toLowerCase()===String(b).toLowerCase();
const plugFind=id=>plug.list?.find(p=>plugSame(p.id,id));
const plugTier=tier=>tier==='official'?['official','官方','由插件索引仓库维护']:
  tier==='listed'?['listed','已收录','经合并请求审核后收录的第三方插件']:['unlisted','未收录','不在插件索引里，没有经过审核'];
const plugTag=(cls,text,title='')=>`<span class="plugTag ${cls}"${title?` title="${title}"`:''}>${text}</span>`;
const plugTierTag=tier=>{const [cls,text,title]=plugTier(tier);return plugTag(cls,text,title)};
const plugCodeTag=code=>plugTag(code?'code':'',code?'含代码':'仅声明',code?'含可执行代码，在隔离环境里运行':'不含可执行代码');
const plugKinds={agents:'助手',languageServers:'语言服务器',themes:'主题',snippets:'命令片段',templates:'会话模板',commands:'命令',panels:'面板'};
// The view a workspace shows, or the one shown while no session exists: '', 'plugins' or 'panel:<key>'.
function plugTab(v){
  const tab=v?v.tab:plug.solo;
  return tab==='plugins'||String(tab).startsWith('panel:')?tab:'';
}
function plugCompare(a,b){
  const parse=text=>{const [core,pre='']=String(text).split('-',2);return [core.split('.').map(n=>Number(n)||0),pre]};
  const [x,p]=parse(a),[y,q]=parse(b);
  for(let i=0;i<3;i++)if((x[i]||0)!==(y[i]||0))return (x[i]||0)-(y[i]||0);
  return p===q?0:!p?1:!q?-1:p<q?-1:1;
}
// contributes arrives as lists of items (installed, prepared) or as counts (index).
function plugCounts(contributes,panels){
  const counts=[];
  const all={...(contributes&&typeof contributes==='object'?contributes:{})};
  if(all.panels==null&&panels!=null)all.panels=panels;
  for(const [kind,value] of Object.entries(all)){
    const n=Array.isArray(value)?value.length:Number.isSafeInteger(value)?value:0;
    if(n>0)counts.push([plugKinds[kind]||'其他（'+plugClip(kind,24)+'）',n,Array.isArray(value)?value:[]]);
  }
  return counts;
}
const plugSummary=(contributes,panels)=>plugCounts(contributes,panels).map(([kind,n])=>esc(kind)+' '+n).join(' · ')||'没有声明贡献';
function plugContributes(contributes,panels){
  const rows=plugCounts(contributes,panels).flatMap(([kind,n,items])=>items.length?
    items.slice(0,40).map(item=>`<li><span class="dim">${esc(kind)}</span><span class="selectable">${pt(item?.name||item?.title||item?.id||'',80)}</span></li>`):
    [`<li><span class="dim">${esc(kind)}</span><span>${n} 项</span></li>`]);
  return rows.length?`<ul class="plugList">${rows.join('')}</ul>`:'<p class="dim tiny">没有声明贡献。</p>';
}
const plugEffects={
  'sessions:read':'能看到会话的标题、助手、状态、项目显示名、当前分支、是否工作树、项目内的所在目录和各状态的起始时间，不含终端内容和完整路径。',
  'terminal:read':'能看到终端里的全部输出，其中可能有密钥。',
  'terminal:write':'能向会话输入文字，等同于你亲自键入，可以执行任意命令。',
  'workspace:read':'能读取会话所属项目目录里的文件。',
  'workspace:write':'能修改和新建会话所属项目目录里的文件。',
  'git:read':'能查看项目的 Git 状态和差异，只读。',
  'terminal:fill':'能把文字填进会话的提示符，但不会替你按回车：内容停在那里，由你检查后决定是否提交。',
  navigate:'可以切换到某个会话、在编辑器里打开项目内的文件，并且只在你刚点过它的面板或命令之后。切到没有运行的会话会启动它。',
  notifications:'能发送系统通知，每分钟最多 6 条；点击通知可以回到它指明的会话。'};
const plugHost=permission=>String(permission).startsWith('network:')?String(permission).slice(8):'';
const plugEffect=permission=>plugEffects[permission]||(plugHost(permission)?
  '能通过 HTTPS 访问 '+plugClip(plugHost(permission),100)+'，可以把它读到的内容发送到那里。':'AgentTerm 不认识这项权限，无法说明后果。');
// Unknown permissions are flagged too: nothing can be said about what they allow.
const plugRisky=permission=>['terminal:read','terminal:write','workspace:write'].includes(permission)||!!plugHost(permission)||!plugEffects[permission];
function plugPerms(list,fresh=[]){
  return `<ul class="plugPerms">${list.slice(0,40).map(p=>{
    const risk=plugRisky(p);
    return `<li class="${risk?'risk':''}">${ic(risk?'alert':'check')}<span><code class="selectable">${pt(p,120)}</code>${risk?' <b>需要留意</b>':''}${
      fresh.includes(p)?' '+plugTag('new','新增'):''}<br><span class="tiny">${esc(plugEffect(p))}</span></span></li>`}).join('')}</ul>`;
}
// Upper estimate of what a panel message weighs; anything odd or too deep counts as too large.
function plugWeigh(value,depth=0){
  if(value==null||typeof value==='boolean')return 4;
  if(typeof value==='number'||typeof value==='bigint')return 24;
  if(typeof value==='string'){
    if(value.length>PLUG_MESSAGE)return Infinity;
    let bytes=2;
    for(let i=0;i<value.length;i++){const c=value.charCodeAt(i);bytes+=c<0x80?1:c<0x800?2:c>=0xd800&&c<0xe000?2:3}
    return bytes;
  }
  if(typeof value!=='object'||depth>32)return Infinity;
  if(typeof value.byteLength==='number')return value.byteLength;
  const items=typeof value.entries==='function'&&typeof value.size==='number'?[...value.entries()].flat():
    Array.isArray(value)?value:Object.entries(value).flat();
  let total=2;
  for(const item of items){
    total+=1+plugWeigh(item,depth+1);
    if(total>PLUG_MESSAGE)return Infinity;
  }
  return total;
}
const plugPanels=()=>plugArr(plug.contrib.panels).filter(p=>p&&typeof p.key==='string'&&typeof p.plugin==='string'&&typeof p.id==='string'&&
  typeof p.url==='string'&&p.url.length<=2048&&p.url.startsWith('agentterm-plugin://')&&!/[\s\u0000-\u001f"'<>\\]/u.test(p.url));
function pluginTabs(v){
  const cur=plugTab(v);
  plug.tabs=plugPanels().slice(0,6);
  // Beside the four built-in tabs there is only room for the icon.
  return `<button class="tab ${v?'ponly ':''}${cur==='plugins'?'cur':''}" data-act="plugins" title="插件" aria-label="插件">${ic('plug')}${v?'':'插件'}</button>`+plug.tabs.map((p,i)=>
    `<button class="tab ptab ${cur==='panel:'+p.key?'cur':''}" data-act="plugPanel:${i}" title="${pt(p.title||p.id,60)}">${ic('box')}<span class="clip">${pt(p.title||p.id,24)}</span></button>`).join('');
}
// Returns true when the work panel belongs to the plugin UI for this render.
function pluginInspector(v){
  // A plugin view opened before any session existed follows the user into the first session.
  if(v&&plug.solo){v.tab=plug.solo;plug.solo=''}
  const tab=plugTab(v);
  if(!tab||!layout.inspector)return false;
  if(v)tabs(v);else $('tabs').innerHTML=pluginTabs(null)+'<span class="end"></span>'+ib('right','close','关闭面板');
  const panel=$('panel'),p=plugPanels().find(p=>'panel:'+p.key===tab);
  if(tab==='plugins'||!p){
    if(tab!=='plugins'){if(v)v.tab='plugins';else plug.solo='plugins';return pluginInspector(v)}
    plug.frame=null;
    if(!plug.list&&!plug.loading&&!plug.error)pluginLoad();else plugRender();
    return true;
  }
  // Rebuilding the frame reloads the plugin page, so an attached one is left alone.
  if(plug.frame?.key===p.key&&plug.frame.el.isConnected&&plug.frame.url===p.url)return true;
  panel.innerHTML='';
  const frame=document.createElement('iframe');
  // The sandbox has to be in place before the address is set.
  frame.setAttribute('sandbox','allow-scripts');
  frame.setAttribute('referrerpolicy','no-referrer');
  frame.setAttribute('title',plugClip(p.title||p.id,60));
  frame.className='plugFrame grow';
  frame.addEventListener('load',()=>plugTheme(true));
  frame.setAttribute('src',p.url);
  panel.append(frame);
  plug.frame={el:frame,key:p.key,plugin:p.plugin,id:p.id,url:p.url};
  return true;
}
function plugApply(result){
  if(!result||!Array.isArray(result.plugins))throw Error('插件列表的格式不正确。');
  plug.list=result.plugins.filter(p=>p&&typeof p.id==='string');
  plug.contrib=result.contributions&&typeof result.contributions==='object'?result.contributions:{};
  plug.online=result.online===true;
  plug.loading=false;plug.error='';
  plugSync();
}
async function pluginLoad(){
  const turn=++plug.turn;
  plug.loading=!plug.list;plug.error='';
  if(plug.loading)plugRender();
  try{
    const result=await api('pluginList');
    if(turn===plug.turn)plugApply(result);
  }catch(error){
    if(turn!==plug.turn)return;
    Object.assign(plug,{loading:false,list:null,contrib:{},error:message(error)});
    plugSync();
  }
}
// The answer to pluginList arrived from outside this section (renderer/main.tsx fetches it at launch
// and on every change). Anything malformed leaves the panel to load the list itself.
function plugFeed(data){try{plugApply(data)}catch{}}
// The list or the contributions changed: repaint whichever plugin surface is on screen.
function plugSync(){
  const v=workspace(active());
  if(!layout.inspector||!v&&!plug.solo)return;
  if(plugTab(v))inspector();else if(v)tabs(v);
}
function plugRender(){
  if(!layout.inspector||plugTab(workspace(active()))!=='plugins')return;
  const focus=document.activeElement?.id;
  const views=[['installed','已安装'],['browse','浏览'],['address','按地址安装'],['themes','主题']];
  const body=plug.loading?empty('正在读取插件列表…','plug'):
    plug.error?empty('无法读取插件列表：'+plugClip(plug.error,300)+' 已安装的插件和会话不受影响。','alert',btn('plugRefresh','重试','refresh','linebtn')):
    !plug.list?empty('正在读取插件列表…','plug'):
    plug.detail?plugDetailHtml():
    plug.view==='browse'?plugBrowseHtml():plug.view==='address'?plugAddressHtml():plug.view==='themes'?plugThemesHtml():plugInstalledHtml();
  $('panel').innerHTML=`<div class="tools row"><strong class="grow">插件</strong>${ib('plugRefresh','refresh','重新读取插件列表')}</div>
    <div class="plugSeg row" role="group" aria-label="插件分区">${views.map(([id,text])=>
      `<button data-act="plugView:${id}" class="${plug.view===id?'cur':''}" aria-pressed="${plug.view===id}">${text}</button>`).join('')}</div>
    <div class="plugBody grow scroll" id="plugBody">${body}</div>`;
  const query=$('plugQuery'),address=$('plugAddr');
  if(query)query.oninput=()=>{plug.query=query.value;$('plugItems').innerHTML=plugItemsHtml()};
  if(address){
    address.oninput=()=>{plug.addr=address.value;plug.addrError='';$('plugAddrError').textContent=''};
    address.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing&&event.keyCode!==229)run('plugAddress')};
  }
  if(focus==='plugQuery'||focus==='plugAddr')$(focus)?.focus();
  // Entering the list is the only moment the index is read without a click, and only after consent.
  if(plug.list&&plug.view==='browse'&&(plug.online||plug.ack)&&plug.indexState==='idle')plugIndexLoad();
}
// ---- A plugin's page: summary, permissions, README ----
// README text comes from the plugin's repository and is untrusted. It is turned into a small,
// fixed set of elements: every piece of text is escaped first, links are shown but cannot be
// followed, and images and HTML are dropped. Nothing in it can add markup, styles or addresses.
function plugMarkdown(source){
  const lines=String(source||'').slice(0,80000).replace(/\r\n?/g,'\n').replace(/<!--[\s\S]*?-->/g,'').split('\n').slice(0,1500);
  const inline=text=>{
    const codes=[];
    let s=plugClean(text).replace(/`([^`]{1,400})`/g,(_all,code)=>'\u0001'+(codes.push(code)-1)+'\u0001');
    s=s.replace(/<\/?[A-Za-z][^<>]{0,300}>/g,'');
    s=esc(s).replace(/!\[([^\]]{0,200})\]\([^)\s]{0,600}(?:\s+&quot;[^)]*)?\)/g,(_all,alt)=>alt?'〔图片：'+alt+'〕':'')
      .replace(/\[([^\]]{1,300})\]\(((?:[^()\s]|\([^()\s]*\)){1,600})(?:\s+&quot;[^)]*)?\)/g,(_all,label,url)=>`<span class="mdLink" title="${url}">${label}</span>`)
      .replace(/\*\*([^*]{1,400})\*\*|__([^_]{1,400})__/g,(_all,a,b)=>'<b>'+(a||b)+'</b>')
      .replace(/(^|[\s(])\*([^*\s][^*]{0,400})\*(?=$|[\s).,;:!?])/g,(_all,lead,body)=>lead+'<i>'+body+'</i>');
    return s.replace(/\u0001(\d+)\u0001/g,(_all,n)=>'<code>'+esc(codes[Number(n)])+'</code>');
  };
  const out=[];
  let para=[],list='',quote=[];
  const flush=()=>{
    if(para.length){const made=inline(para.join(' ')).trim();if(made)out.push('<p>'+made+'</p>');para=[]}
    if(list){out.push('</'+list+'>');list=''}
    if(quote.length){out.push('<blockquote>'+inline(quote.join(' '))+'</blockquote>');quote=[]}
  };
  const cells=line=>line.trim().replace(/^\||\|$/g,'').split('|').map(cell=>cell.trim());
  for(let i=0;i<lines.length;i++){
    const line=lines[i],fence=/^\s{0,3}(```|~~~)/.exec(line);
    if(fence){
      flush();
      const body=[];
      for(i++;i<lines.length&&!lines[i].trimStart().startsWith(fence[1]);i++)body.push(lines[i]);
      out.push('<pre class="selectable">'+esc(plugClean(body.join('\n')).slice(0,20000))+'</pre>');
      continue;
    }
    const head=/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if(head){flush();const level=Math.min(6,head[1].length+2);out.push(`<h${level}>${inline(head[2])}</h${level}>`);continue}
    if(/^\s{0,3}(?:[-*_]\s*){3,}$/.test(line)){flush();out.push('<hr>');continue}
    if(line.includes('|')&&/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i+1]||'')){
      flush();
      const rows=[cells(line)];
      for(i+=2;i<lines.length&&lines[i].includes('|')&&lines[i].trim();i++)rows.push(cells(lines[i]));
      i--;
      out.push('<table>'+rows.slice(0,200).map((row,n)=>'<tr>'+row.slice(0,12).map(cell=>n?`<td>${inline(cell)}</td>`:`<th>${inline(cell)}</th>`).join('')+'</tr>').join('')+'</table>');
      continue;
    }
    const item=/^\s{0,8}(?:([-*+])|(\d{1,4})[.)])\s+(.*)$/.exec(line);
    if(item){
      const kind=item[1]?'ul':'ol';
      if(para.length||quote.length||list&&list!==kind)flush();
      if(!list){out.push('<'+kind+'>');list=kind}
      out.push('<li>'+inline(item[3].replace(/^\[[ xX]\]\s+/,''))+'</li>');
      continue;
    }
    const cite=/^\s{0,3}>\s?(.*)$/.exec(line);
    if(cite){if(para.length||list)flush();quote.push(cite[1]);continue}
    if(!line.trim()){flush();continue}
    if(list||quote.length)flush();
    para.push(line.trim());
  }
  flush();
  return out.join('');
}
// What is known about a plugin from the installed list and from the index, whichever has it.
const plugEntry=id=>plug.index?.find(p=>plugSame(p.id,id));
const plugCount=n=>n>=10000?(n/10000).toFixed(n>=100000?0:1)+' 万':String(n);
function plugShow(id){
  plug.detail={id};
  plugRender();
  $('plugBody')?.scrollTo?.(0,0);
  if((plug.online||plug.ack)&&!plug.info.has(String(id).toLowerCase()))plugInfoLoad(id);
}
async function plugInfoLoad(id){
  const name=String(id).toLowerCase();
  plug.info.set(name,{state:'loading'});plugRender();
  try{
    const result=await api('pluginDetails',{id});
    plug.info.set(name,{state:'ready',readme:typeof result?.readme==='string'?result.readme:'',
      downloads:Number.isSafeInteger(result?.downloads)?result.downloads:null,releases:Number.isSafeInteger(result?.releases)?result.releases:null});
  }catch(error){plug.info.set(name,{state:'error',error:message(error)})}
  if(plug.detail&&plugSame(plug.detail.id,id))plugRender();
}
function plugDetailHtml(){
  const id=plug.detail.id,had=plugFind(id),entry=plugEntry(id);
  if(!had&&!entry)return `<div class="plugBack row">${btn('plugBack','返回','right','linebtn back')}</div>`+empty('这个插件已不在列表里。','plug');
  const latest=entry?.latest,name=pt(had?.name||entry?.name||id,60),local=had?.tier==='local';
  const newer=had&&latest&&plugCompare(latest.version,had.version)>0,to=had&&(plug.updates.get(id.toLowerCase())||(newer?latest.version:''));
  const permissions=plugStrings(had?had.permissions:latest?.permissions),code=had?had.code:latest?.code===true;
  const info=plug.info.get(id.toLowerCase()),asked=plug.online||plug.ack;
  const facts=[['标识',`<span class="mono selectable">${pt(id,141)}</span>`],
    ['版本',pt(had?.version||latest?.version,24)+(had&&to?'　可更新到 '+pt(to,24):'')],
    ...(entry?.author?[['作者',pt(entry.author,60)]]:[]),
    ...(info?.state==='ready'&&info.downloads!=null?[['下载量',`<b>${esc(plugCount(info.downloads))}</b> 次<span class="dim">（${info.releases} 个版本的插件包合计）</span>`]]:[])];
  const readme=local?'<p class="dim tiny">这是从本机目录加载的插件，没有可读取的仓库说明。</p>':
    !info?(asked?'':`<div class="plugNotice"><p>读取说明和下载量需要访问 GitHub 的公开接口（api.github.com），不发送任何个人信息。</p>
      <div class="row">${btn('plugInfo','读取说明与下载量','arrowDown','linebtn')}</div></div>`):
    info.state==='loading'?'<p class="dim tiny" role="status">正在从 GitHub 读取…</p>':
    info.state==='error'?`<div class="plugNote bad row">${ic('alert')}<span>无法读取：${pt(info.error,200)}</span></div><div class="row">${btn('plugInfo','重试','refresh','linebtn')}</div>`:
    info.readme?`<div class="plugReadme selectable">${plugMarkdown(info.readme)}</div>`:'<p class="dim tiny">这个仓库没有 README。</p>';
  return `<div class="plugBack row">${btn('plugBack','返回','right','linebtn back')}<span class="end"></span>
      ${local?'':btn('plugGithub','在 GitHub 打开','expand','linebtn')}</div>
    <section class="plugDetail">
      <div class="row"><h3 class="grow selectable">${name}</h3>
        ${had?`<button class="switch" role="switch" aria-checked="${had.enabled===true}" data-act="plugEnable:d" title="${had.enabled?'已启用，点击停用':'已停用，点击启用'}" aria-label="启用 ${name}"><span></span></button>`:''}</div>
      <div class="row plugMeta">${plugTierTag(had?had.tier:entry.tier)}${plugCodeTag(code)}${had?plugTag('have','已安装'):''}${had&&!had.enabled?plugTag('','已停用'):''}<span class="end"></span>
        ${!had?btn('plugInstall:d','安装','arrowDown','primary'):to?btn('plugUpdate:d','更新到 '+pt(to,24),'arrowDown','linebtn'):''}${had?btn('plugRemove:d','卸载','trash','linebtn'):''}</div>
      ${had?.problem?`<div class="plugNote bad row">${ic('alert')}<span class="selectable">${pt(had.problem,300)}</span></div>`:''}
      <h4>简介</h4>
      <p class="selectable">${pt(had?.description||entry?.description,400)||'<span class="dim">没有填写简介。</span>'}</p>
      <ul class="plugList">${facts.map(([label,value])=>`<li><span class="dim">${label}</span><span>${value}</span></li>`).join('')}</ul>
      <h4>${had?'已授予的访问权限':'安装时会申请的访问权限'}</h4>
      ${permissions.length?plugPerms(permissions):`<p class="dim tiny">${code?'不申请任何权限。':'不含可执行代码，不需要权限。'}</p>`}
      <h4>贡献的内容</h4>${plugContributes(had?had.contributes:latest?.contributes)}
      <h4 class="row">说明（README）<span class="end"></span>${info?.state==='ready'&&info.readme&&!local?btn('plugTranslate','用 Google 翻译','expand','linebtn'):''}</h4>${readme}
    </section>`;
}
function plugInstalledHtml(){
  plug.rows=plug.list.map(p=>p.id);
  if(!plug.list.length)return empty('还没有安装插件。可以浏览已收录的插件，或按仓库地址安装一个。','plug',
    btn('plugView:browse','浏览插件','search','linebtn')+' '+btn('plugView:address','按地址安装','','linebtn'));
  return `<div class="row plugBar"><span class="dim tiny grow" role="status">${pt(plug.checked||'AgentTerm 不会在后台检查更新。',200)}</span>${btn('plugCheck','检查更新','refresh','linebtn')}</div>`+
    plug.list.map((p,i)=>{
      const to=plug.updates.get(p.id.toLowerCase()),name=pt(p.name||p.id,60),count=plugStrings(p.permissions).length;
      return `<section class="plugItem${p.enabled?'':' off'}">
        <div class="row">
          <button class="plugName grow" data-act="plugOpen:${i}" title="查看详情">${ic('right')}<span class="clip">${name}</span><span class="dim tiny mono">${pt(p.version,24)}</span></button>
          <button class="switch" role="switch" aria-checked="${p.enabled===true}" data-act="plugEnable:${i}" title="${p.enabled?'已启用，点击停用':'已停用，点击启用'}" aria-label="启用 ${name}"><span></span></button>
        </div>
        ${p.description?`<p class="dim clip">${pt(p.description,120)}</p>`:''}
        <div class="row plugMeta">${plugTierTag(p.tier)}${plugCodeTag(p.code)}${p.code?plugTag(count?'ask':'',count?count+' 项权限':'无需权限'):''}${p.enabled?'':plugTag('','已停用')}<span class="end"></span>
          ${to?btn('plugUpdate:'+i,'更新到 '+pt(to,24),'arrowDown','linebtn'):''}${btn('plugRemove:'+i,'卸载','trash','linebtn')}</div>
        ${p.problem?`<div class="plugNote bad row">${ic('alert')}<span class="selectable">${pt(p.problem,300)}</span></div>`:''}
      </section>`}).join('');
}
function plugBrowseHtml(){
  if(!plug.online&&!plug.ack)return `<div class="plugNotice">
    <strong>浏览之前</strong>
    <p>浏览插件会访问发布在 GitHub Pages 上的公开索引，下载一份插件清单。不发送任何个人信息，也不需要 GitHub 账号。</p>
    <p class="dim tiny">选「以后不再询问」后，再进入这里会直接读取索引。之后可以随时在这里关闭联网。</p>
    <div class="row">${btn('plugBrowse','浏览','search','primary')}${btn('plugOnline:1','以后不再询问','','linebtn')}</div></div>`;
  const bar=`<div class="row plugBar"><span class="dim tiny grow">${plug.online?'联网已允许：进入这里时直接读取索引。':'仅本次联网：下次进入时会再询问。'}</span>${
    plug.online?btn('plugOnline:0','关闭联网','','linebtn'):btn('plugOnline:1','以后不再询问','','linebtn')}</div>`;
  if(plug.indexState==='error'){
    const offline=window.navigator?.onLine===false;
    return bar+empty(offline?'当前没有网络连接，无法读取插件索引。已安装的插件不受影响。连上网络后重试。':
      '无法读取插件索引：'+plugClip(plug.indexError,300)+' 已安装的插件不受影响。','alert',btn('plugIndex','重试','refresh','linebtn'));
  }
  if(plug.indexState!=='ready'||!plug.index)return bar+empty('正在读取插件索引…','plug');
  if(!plug.index.length)return bar+empty('索引里还没有插件。可以按仓库地址安装。','plug',btn('plugView:address','按地址安装','','linebtn'));
  return bar+`<div class="row field plugFind">${ic('search')}<input id="plugQuery" placeholder="按名称或描述过滤" autocomplete="off" spellcheck="false" aria-label="过滤插件" value="${esc(plug.query)}"></div>
    <div id="plugItems">${plugItemsHtml()}</div>
    ${plug.generated?`<p class="dim tiny plugFoot">索引生成于 ${pt(/^\d{4}-\d\d-\d\d/.exec(plug.generated)?.[0]||plug.generated,30)}</p>`:''}`;
}
function plugItemsHtml(){
  const q=plug.query.toLowerCase().trim();
  plug.found=plug.index.filter(p=>!q||[p.name,p.description,p.id].some(text=>String(text??'').toLowerCase().includes(q)));
  if(!plug.found.length)return smallNotice('没有匹配「'+plugClip(plug.query,40)+'」的插件。换个词，或清空过滤条件。');
  return plug.found.map((p,i)=>{
    const latest=p.latest,had=plugFind(p.id),newer=had&&plugCompare(latest.version,had.version)>0,count=plugStrings(latest.permissions).length;
    return `<section class="plugItem">
      <div class="row"><button class="plugName grow" data-act="plugShow:${i}" title="查看详情">${ic('right')}<span class="clip">${pt(p.name||p.id,60)}</span><span class="dim tiny mono">${pt(latest.version,24)}</span></button>
        ${had&&!newer?plugTag('have','已安装'):btn('plugInstall:'+i,newer?'更新':'安装','arrowDown','linebtn')}</div>
      <p class="dim selectable">${pt(p.description,200)}</p>
      <div class="row plugMeta">${plugTierTag(p.tier)}${plugCodeTag(latest.code)}${plugTag(count?'ask':'',count?count+' 项权限':'无需权限')}${newer?plugTag('have','已安装 '+pt(had.version,24)):''}</div>
      <div class="tiny dim">${plugSummary(latest.contributes)}${p.author?' · 作者 '+pt(p.author,40):''}</div>
    </section>`}).join('');
}
function plugAddressHtml(){
  return `<div class="plugForm">
    <p class="dim">输入 GitHub 仓库地址或「所有者/仓库」。AgentTerm 会从 github.com 下载这个仓库最新 Release 里的 agentterm-plugin.tgz，校验后先显示确认框，你确认之前不会安装。</p>
    <div class="plugNote warn row">${ic('alert')}<span>按地址安装的插件是「未收录」的：没有经过索引审核。只安装你信任的仓库。</span></div>
    <div class="row field"><input id="plugAddr" placeholder="所有者/仓库 或 https://github.com/所有者/仓库" autocomplete="off" spellcheck="false" aria-label="GitHub 仓库地址" aria-describedby="plugAddrError" value="${esc(plug.addr)}"></div>
    <div id="plugAddrError" class="plugError" role="alert">${esc(plug.addrError)}</div>
    <div class="row">${btn('plugAddress','下载并检查','arrowDown','primary')}</div>
    <p class="dim plugLead">正在开发插件？可以从本机目录加载，用来在发布前试用。加载前同样会校验清单并请你确认。</p>
    <div class="row">${btn('plugLocal','从本机目录加载…','folder','linebtn')}</div></div>`;
}
// Accepts owner/repo and the usual ways of writing a github.com address. Returns '' otherwise.
function plugRepo(text){
  const name=String(text||'').trim().replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i,'').replace(/\/+$/,'').replace(/\.git$/i,'');
  return plugIdRule.test(name)?name:'';
}
const plugColor=value=>typeof value==='string'&&/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)?value:'';
function plugThemesHtml(){
  plug.themes=[{key:'default',name:'AgentTerm 深色',colors:{bg:'#071e24',panel:'#0a1f25',ink:'#e3f0eb',accent:'#50f9bf'}},
    ...plugArr(plug.contrib.themes).filter(t=>t&&typeof t.key==='string').slice(0,100)];
  plug.theme=plug.themes.some(t=>t.key===layout.theme)?layout.theme:'default';
  return `<p class="dim tiny plugLead">点击即切换。插件主题只能改颜色，不能改字体或注入样式。</p>`+plug.themes.map((t,i)=>{
    const on=t.key===plug.theme,source=t.plugin?plugFind(t.plugin)?.name||t.plugin:'';
    const dots=['bg','panel','ink','accent'].map(k=>plugColor(t.colors?.[k])).filter(Boolean);
    return `<button class="item plugTheme${on?' cur':''}" data-act="plugTheme:${i}" aria-pressed="${on}">${ic(on?'radio':'ring')}
      <span class="clip grow">${pt(t.name||t.id||t.key,60)}<small>${source?'来自插件 '+pt(source,60):'内置'}${on?' · 当前主题':''}</small></span>
      <span class="row plugDots" aria-hidden="true">${dots.map(c=>`<i style="background:${c}"></i>`).join('')}</span></button>`}).join('');
}
async function plugIndexLoad(refresh=false){
  const turn=++plug.indexTurn;
  plug.indexState='loading';plugRender();
  try{
    const result=await api('pluginIndex',refresh?{refresh:true}:{});
    if(turn!==plug.indexTurn)return;
    if(!result||!Array.isArray(result.plugins))throw Error('索引的格式不正确。');
    plug.index=result.plugins.filter(p=>p&&typeof p.id==='string'&&p.latest&&typeof p.latest==='object').slice(0,5000);
    plug.generated=typeof result.generated==='string'?result.generated:'';
    plug.indexState='ready';
    for(const p of plug.index){
      const had=plugFind(p.id);
      if(had&&plugCompare(p.latest.version,had.version)>0)plug.updates.set(p.id.toLowerCase(),String(p.latest.version));
    }
  }catch(error){
    if(turn!==plug.indexTurn)return;
    plug.indexState='error';plug.indexError=message(error);
  }
  plugRender();
}
const plugClosing=(text,label='关闭')=>`<p class="selectable">${text}</p><div class="row footer">${btn('dismiss',label,'','linebtn')}</div>`;
async function plugPrepare(args,label){
  const turn=++plug.prep;
  show('正在检查插件',plugClosing('正在从 github.com 下载 '+pt(label,141)+' 并校验。你确认之前不会安装任何内容。','取消'));
  let result;
  try{result=await api('pluginPrepare',args)}
  catch(error){
    if(turn===plug.prep)show('没有安装',plugClosing('无法下载或校验这个插件：'+pt(message(error),400)+' 没有安装任何内容。'));
    return;
  }
  const ticket=result?.ticket;
  // The wait dialog was closed or replaced meanwhile: release what the main process prepared.
  if(turn!==plug.prep||!dialog.open){
    if(ticket!=null)api('pluginCancel',{ticket}).catch(()=>{});
    return;
  }
  if(ticket==null||!result.manifest||typeof result.manifest!=='object')
    return show('没有安装',plugClosing('主进程返回的插件信息不完整。没有安装任何内容。'));
  plug.pending={ticket,result};
  plugConfirm();
}
function plugConfirm(error=''){
  const {result}=plug.pending,m=result.manifest,had=plugFind(m.id),updating=!!result.update||!!had;
  const old=typeof result.update?.from==='string'?result.update.from:had?.version||'';
  const perms=plugStrings(result.permissions),commands=plugStrings(result.commands);
  const fresh=!updating?[]:Array.isArray(result.update?.added)?plugStrings(result.update.added).filter(p=>perms.includes(p)):
    perms.filter(p=>!plugStrings(had?.permissions).includes(p));
  const kept=perms.filter(p=>!fresh.includes(p));
  const code=result.code===true||typeof m.main==='string'&&m.main!=='';
  const unlisted=plugTier(result.tier)[0]==='unlisted';
  const fact=(label,value)=>`<div class="row fact"><span class="dim">${label}</span><span class="end value selectable">${value}</span></div>`;
  show(updating?'更新插件':'安装插件',`<div class="plugAsk">
    <strong class="selectable">${pt(m.name||m.id,60)}</strong>
    <p class="dim selectable">${pt(m.description,200)}</p>
    <div class="facts">
      ${fact('来源仓库',`<span class="mono">${plugIdRule.test(String(m.id))?'github.com/'+esc(m.id):pt(m.id,141)}</span>`)}
      ${fact('层级',plugTierTag(result.tier))}
      ${fact('版本',`<span class="mono">${updating&&old?pt(old,24)+' → ':''}${pt(m.version,24)}</span>`)}
      ${m.author?fact('作者',pt(m.author,60)):''}${m.license?fact('许可',pt(m.license,40)):''}
      ${m.homepage?fact('主页（仅显示）',`<span class="mono">${pt(m.homepage,200)}</span>`):''}
    </div>
    ${unlisted?`<div class="plugNote warn row">${ic('alert')}<span><b>未收录的插件。</b>它不在插件索引里，没有经过审核。只在你信任这个仓库时继续。</span></div>`:''}
    <h4>贡献的内容</h4>${plugContributes(result.contributes,m.panels)}
    <h4>将会启动的命令</h4>${commands.length?commands.map(line=>`<pre class="plugCmd selectable">${esc(String(line).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu,'\ufffd'))}</pre>`).join('')+
      '<p class="dim tiny">这些是你本机已安装的程序，以你的用户权限运行，启用对应功能时才会启动。</p>':'<p class="dim tiny">不会启动任何命令。</p>'}
    ${fresh.length?`<h4 class="plugFresh">这次更新新增的权限（确认后才授予）</h4>${plugPerms(fresh,fresh)}`:''}
    <h4>${fresh.length?'此前已授予的权限':'申请的权限'}</h4>${kept.length?plugPerms(kept):`<p class="dim tiny">${fresh.length?'没有其他权限。':'不申请任何权限。'}</p>`}
    <p class="dim tiny">${code?'这个插件含可执行代码。代码在与主窗口隔离的环境里运行，只能做上面列出的事，不能启动进程，也不能读写项目目录之外的文件。':
      '这个插件不含可执行代码，只声明上面列出的内容。'}</p>
    ${error?`<div class="plugNote bad row" role="alert">${ic('alert')}<span class="selectable">${updating?'更新':'安装'}未完成：${pt(error,400)}</span></div>`:''}
    <div class="row footer"><button id="plugNo" data-act="dismiss">取消</button><button class="primary" data-act="plugCommit">${updating?'更新':'安装'}</button></div></div>`);
  // Cancel is the default, but focusing it must not scroll past what has to be read first.
  $('plugNo')?.focus({preventScroll:true});
  dialog.scrollTop=0;
}
const plugRelease=pending=>api('pluginCancel',{ticket:pending.ticket}).catch(()=>{});
async function plugCommit(){
  const pending=plug.pending;
  if(!pending||plug.busy)return;
  plug.busy=true;
  for(const button of dialog.querySelectorAll('button'))button.disabled=true;
  const m=pending.result.manifest,updating=!!pending.result.update||!!plugFind(m.id);
  let result;
  try{result=await api('pluginCommit',{ticket:pending.ticket})}
  catch(error){
    plug.busy=false;
    if(plug.pending===pending&&dialog.open)return plugConfirm(message(error));
    // The dialog went away while the request was running: nothing is left to confirm.
    if(plug.pending===pending){plug.pending=null;plugRelease(pending)}
    return notify((updating?'更新':'安装')+'未完成：'+message(error));
  }
  plug.busy=false;plug.pending=null;
  plug.updates.delete(String(m.id).toLowerCase());
  if(dialog.open)dialog.close();
  try{plugApply(result)}catch{pluginLoad()}
  notify((updating?'已更新 ':'已安装 ')+plugClip(m.name||m.id,60)+' '+plugClip(m.version,24)+'。');
}
// Every way of leaving the confirmation (Cancel, Escape, another action) releases the download.
dialog.addEventListener('close',()=>{
  const pending=plug.pending;
  if(!pending){plug.prep++;return}
  if(plug.busy)return;
  plug.pending=null;plugRelease(pending);
});
function pluginResults(q,split){
  if(split)return '';
  plug.cmds=plugArr(plug.contrib.commands).filter(c=>c&&typeof c.plugin==='string'&&typeof c.id==='string'&&typeof c.title==='string').slice(0,200);
  const owner=c=>plugFind(c.plugin)?.name||c.plugin;
  return ('插件'.includes(q)?btn('plugins','插件','plug','item'):'')+plug.cmds.map((c,i)=>[c,i])
    .filter(([c])=>(c.title+' '+owner(c)).toLowerCase().includes(q))
    .map(([c,i])=>btn('plugCommand:'+i,ic('plug')+`<span class="clip grow">${pt(c.title,80)}<small>插件命令 · ${pt(owner(c),60)}</small></span>`,'','item')).join('');
}
// Actions that answer inside an open dialog and close it themselves.
const pluginKeeps=key=>key==='plugCommit';
// Returns true when the action was handled here.
async function pluginDispatch(key,arg){
  const i=Number(arg),s=active(),v=workspace(s);
  const change=async(op,args,done,failed)=>{
    try{plugApply(await api(op,args));notify(done)}
    catch(error){notify(failed+'：'+message(error))}
  };
  switch(key){
    case 'right':
      // Without a session the work panel holds nothing but plugins, so closing it ends that view.
      if(s||!plug.solo)return false;
      plug.solo='';zoom=false;display();return true;
    case 'plugins':
      if(v)v.tab='plugins';else plug.solo='plugins';
      layout.inspector=true;pair='';zoom=false;display();store();
      if(!plug.loading)pluginLoad();
      return true;
    case 'plugPanel':{
      const p=plug.tabs[i];
      if(!p)return true;
      if(v)v.tab='panel:'+p.key;else plug.solo='panel:'+p.key;
      layout.inspector=true;sizes();inspector();return true;
    }
    case 'plugView':
      if(['installed','browse','address','themes'].includes(arg)){plug.view=arg;plug.detail=null;plugRender()}
      return true;
    case 'plugRefresh':
      if(plug.view==='browse'&&plug.list&&(plug.online||plug.ack)&&plug.indexState!=='loading')plugIndexLoad(true);
      await pluginLoad();return true;
    case 'plugOpen':{
      const id=plug.rows[i];
      if(id!=null)plugShow(id);
      return true;
    }
    case 'plugShow':{
      const p=plug.found[i];
      if(p)plugShow(p.id);
      return true;
    }
    case 'plugBack':plug.detail=null;plugRender();return true;
    case 'plugInfo':
      // Asking for it is the consent for this visit, the same as choosing to browse.
      if(plug.detail){plug.ack=true;await plugInfoLoad(plug.detail.id)}
      return true;
    case 'plugTranslate':
      if(plug.detail)await api('pluginTranslate',{id:plug.detail.id}).then(result=>notify(result?.cut?
        '已在浏览器里打开 Google 翻译。说明较长，只填入了开头部分。':'已在浏览器里打开 Google 翻译，并填入了说明全文。'),
        error=>notify('无法打开翻译：'+message(error)));
      return true;
    case 'plugGithub':
      if(plug.detail)await api('pluginOpen',{id:plug.detail.id}).catch(error=>notify('无法打开：'+message(error)));
      return true;
    case 'plugEnable':{
      const p=plugFind(arg==='d'?plug.detail?.id:plug.rows[i]);
      if(!p)return true;
      const on=!p.enabled;
      await change('pluginEnable',{id:p.id,enabled:on},(on?'已启用 ':'已停用 ')+plugClip(p.name||p.id,60)+'。',on?'无法启用':'无法停用');
      return true;
    }
    case 'plugRemove':{
      const p=plugFind(arg==='d'?plug.detail?.id:plug.rows[i]);
      if(!p)return true;
      plug.removing=p.id;
      show('卸载插件',`<p>将卸载 <strong class="selectable">${pt(p.name||p.id,60)}</strong> ${pt(p.version,24)}。</p>
        <p class="dim">插件的文件和它自己存储的数据会被删除${p.code?'，它的后台部分会先停止':''}。你的项目文件、会话和设置不受影响。</p>
        <div class="row footer"><button id="plugNo" data-act="dismiss">取消</button>${btn('plugRemoveGo','卸载','','danger')}</div>`,'plugNo');
      return true;
    }
    case 'plugRemoveGo':{
      const p=plugFind(plug.removing);
      plug.removing='';
      if(!p)return true;
      plug.open.delete(p.id);plug.updates.delete(p.id.toLowerCase());
      await change('pluginRemove',{id:p.id},'已卸载 '+plugClip(p.name||p.id,60)+'，它的文件和存储的数据已删除。','无法卸载');
      return true;
    }
    case 'plugUpdate':{
      const p=plugFind(arg==='d'?plug.detail?.id:plug.rows[i]);
      if(p)await plugPrepare({id:p.id},p.id);
      return true;
    }
    case 'plugInstall':{
      const p=arg==='d'?plugEntry(plug.detail?.id):plug.found[i];
      if(p)await plugPrepare({id:p.id},p.id);
      return true;
    }
    case 'plugLocal':
      await change('pluginLocal',{},'插件列表已更新','没有加载');
      return true;
    case 'plugAddress':{
      const name=plugRepo(plug.addr);
      if(!name){
        plug.addrError=plug.addr.trim()?'这不是 GitHub 仓库地址。写成「所有者/仓库」或 https://github.com/所有者/仓库。':'先输入仓库地址。';
        plugRender();$('plugAddr')?.focus();return true;
      }
      await plugPrepare({repository:'https://github.com/'+name},name);
      return true;
    }
    case 'plugCheck':
      plug.checked='正在检查更新…';plugRender();
      try{
        const found=plugArr(await api('pluginUpdates')).filter(u=>u&&typeof u.id==='string'&&typeof u.to==='string');
        plug.updates=new Map(found.map(u=>[u.id.toLowerCase(),u.to]));
        plug.checked=found.length?'有 '+found.length+' 个插件可以更新。':'已安装的插件都是最新版本。';
      }catch(error){plug.checked='无法检查更新：'+message(error)}
      plugRender();return true;
    case 'plugBrowse':plug.ack=true;plug.view='browse';plugRender();return true;
    case 'plugIndex':await plugIndexLoad(true);return true;
    case 'plugOnline':{
      const on=arg==='1';
      try{await api('pluginOnline',{enabled:on})}
      catch(error){notify('无法保存联网设置：'+message(error));return true}
      plug.online=on;
      // Switching off also forgets this visit's consent and drops a request that is still running.
      if(!on){plug.ack=false;plug.indexTurn++;plug.index=null;plug.indexState='idle'}
      plugRender();
      notify(on?'已允许联网。之后进入「浏览」会直接读取索引。':'已关闭联网。下次浏览前会再询问。');
      return true;
    }
    case 'plugTheme':{
      const t=plug.themes[i];
      if(t){layout.theme=t.key==='default'?'':t.key;applyTheme();store();plugRender()}
      return true;
    }
    case 'plugCommit':await plugCommit();return true;
    case 'plugCommand':{
      const c=plug.cmds[i];
      if(c)await api('pluginCommand',{id:c.plugin,command:c.id}).catch(error=>notify('命令未完成：'+message(error)));
      return true;
    }
    default:return false;
  }
}
// The main window only carries panel messages. It never reads them or uses them as markup.
window.addEventListener('message',event=>{
  const frame=plug.frame;
  if(!frame||!frame.el.isConnected||!event.source||event.source!==frame.el.contentWindow)return;
  if(!(plugWeigh(event.data)<=PLUG_MESSAGE))return;
  // Whether the user had just acted inside the frame is the browser's own record of the sender, which a
  // page cannot set. The main process only lets a plugin navigate after such a message.
  api('pluginPanelPost',{id:frame.plugin,panel:frame.id,data:event.data,...(event.userActivation?.isActive===true?{gesture:true}:{})}).catch(()=>{});
});
// A panel is told the ten interface colours when it loads and when they change, so that it can follow
// the theme. They are read back from the page and only colour values are passed on.
function plugColors(){
  if(typeof getComputedStyle!=='function')return null;
  const css=getComputedStyle(document.documentElement),colors={};
  for(const [name,property] of Object.entries(themeVars)){
    const value=hexColor(String(css.getPropertyValue(property)).trim());
    if(value)colors[name]=value;
  }
  return colors;
}
function plugTheme(force=false){
  const frame=plug.frame,colors=frame?.el.isConnected?plugColors():null;
  if(!colors)return;
  const text=JSON.stringify(colors);
  if(!force&&frame.theme===text)return;
  frame.theme=text;
  try{frame.el.contentWindow?.postMessage({agentterm:'theme',colors},'*')}catch{}
}
// The theme is applied as style properties of the root element, and so are the panel widths: hence the comparison above.
if(typeof MutationObserver==='function')new MutationObserver(()=>plugTheme()).observe(document.documentElement,{attributes:true,attributeFilter:['style']});
// A plugin with the navigate permission asks to show a session, or a file of its project. The main
// process has checked the permission, the user's gesture and the shape of the path. The file is read
// by the same operation as any other, and a failure is told to the user, never to the plugin.
window.agentTermPluginNavigate=async target=>{
  if(!ready||dialog.open||!target||typeof target.session!=='string')return;
  const s=session(target.session),at=value=>Number.isSafeInteger(value)&&value>0?value:0;
  if(!s)return;
  if(current!==s.id)select(s.id);
  if(typeof target.path!=='string'||!target.path)return;
  try{await readFile(s,target.path,false,at(target.line),false,at(target.column))}
  catch(error){notify('插件想打开的文件无法打开：'+plugClip(target.path,80)+'（'+(/ENOENT/.test(message(error))?'文件不存在':plugClip(message(error),120))+'）')}
};
function plugDeliver(packet){
  const frame=plug.frame;
  if(!frame||!packet||packet.id!==frame.plugin||packet.panel!==frame.id||!frame.el.isConnected)return;
  // A sandboxed frame has an opaque origin, so the target is this one window rather than an origin.
  try{frame.el.contentWindow?.postMessage(packet.data,'*')}catch{}
}
// Older preload scripts have neither subscription; the panel then loads its list when opened.
if(window.desktop?.onPlugins){window.desktop.onPlugins(()=>pluginLoad());pluginLoad()}
window.desktop?.onPluginPanel?.(plugDeliver);
// ==== end of plugins ==============================================================
async function init(){
  const saved=await api('load');
  plugIn(window.agentTermPluginData);
  if(Array.isArray(saved.projects))projects=saved.projects.filter(p=>typeof p==='string'&&p.startsWith('/'));
  if(Array.isArray(saved.sessions))sessions=saved.sessions.filter(s=>s&&typeof s.title==='string'&&(agents.includes(s.agent)||pluginAgent.test(s.agent))&&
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
    for(const key of Object.keys(panes))if(Number.isFinite(saved.layout[key]))layout[key]=saved.layout[key];
    for(const key of ['treeOff','listOff'])if(saved.layout[key]===true)layout[key]=true;
  }
  // Kept even while its plugin is off, so the choice returns with the plugin.
  if(typeof saved.layout?.theme==='string')layout.theme=saved.layout.theme;
  ready=true;
  plugFeed(window.agentTermPluginData);
  applyTheme();
  display();
}
init().catch(e=>{
  $('welcome').innerHTML=empty('无法读取本地会话：'+message(e),'alert');
});
})();
