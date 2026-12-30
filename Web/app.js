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
monitor:'M3 4h18v13H3zM12 17v4m-5 0h10'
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
let projects=[],sessions=[],current='',pair='',layout={left:235,right:390,sidebar:true,inspector:true};
let folded=new Set(),zoom=false,toastHandle,searchMode,form={},ready=false,renderID=0,viewing='';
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
  api('store',{state:{projects,sessions,layout,folded:[...folded]}})
    .catch(e=>notify('无法保存布局：'+message(e)));
}
// Assistant state comes from the session's own worker (hooks, or notification
// escape sequences as a fallback), so it is known before a terminal is attached.
// Shell sessions only ever show whether their process is alive.
const phases={
  approval:['等待审批','shield'],done:['完成未读','tick'],attention:['需要关注','alert'],input:['等待输入','chat'],
  working:['运行中',''],live:['运行中',''],linked:['已连接',''],idle:['后台运行',''],exit:['已退出',''],off:['','']
};
function phase(s){
  const item=running.get(s.id),shell=s.agent==='shell',st=shell?null:states.get(s.id);
  let key='off',hint='点击重连或启动';
  if(item&&item.code!=null){key='exit';hint='已退出（'+item.code+'），点标题栏重启'}
  else if(st?.state==='approval'){key='approval';hint='等待你的审批'+(st.tool?'：'+st.tool:'')}
  else if(st?.state==='attention'){key='attention';hint='助手发出了通知，可能已完成或在等待确认'}
  else if(st?.state==='input'){key=st.unread?'done':'input';hint=st.unread?'本轮已完成，尚未查看':'助手空闲，等待你的输入'}
  else if(st?.state==='working'){key='working';hint='助手正在工作'}
  else if(item){key=shell?'live':'linked';hint=shell?'正在运行':'进程运行中，尚未收到助手状态'}
  else if(states.has(s.id)){key='idle';hint='后台进程仍在运行，点击重连'}
  const [label,icon]=phases[key];
  return {key,label,hint,icon,html:`<span class="state s-${key}" title="${esc(hint)}">${icon?ic(icon):'<span class="dot"></span>'}</span>`};
}
const waiting=()=>sessions.filter(s=>['approval','done','attention'].includes(phase(s).key));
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
  // The main process clears "unread" for what is on screen while the window is focused.
  api('view',{ids}).catch(()=>{});
}
window.agentTermStatus=(id,st)=>{
  if(typeof id!=='string')return;
  if(st&&typeof st==='object')states.set(id,st);else states.delete(id);
  if(!ready)return;
  toolbar();sidebar();status();
  const s=session(id);
  if(s&&running.has(id))heading(s);
};
function status(){
  const s=active(),v=workspace(s);
  $('status').innerHTML=`<span class="row"><span class="dot on"></span>本地</span>
    ${s?`<span class="path" title="${esc(s.project)}">${ic('folder')}<span class="clip">${esc(s.project)}</span></span>`:''}
    ${s?.base!==s?.project?'<span class="row">'+ic('box')+'Worktree</span>':''}
    ${v?.git?.branch?`<span class="row clip">${ic('branch')}${esc(v.git.branch)}</span>`:''}
    ${s&&phase(s).label?`<span class="row state s-${phase(s).key}" title="${esc(phase(s).hint)}">${phase(s).label}</span>`:''}
    <span class="end"></span>${window.agentTermHasDrafts()?'<span class="mint">有未保存文件</span>':''}
    <span class="row">${ic('terminal')}${[...running.keys()].filter(live).length} 个已连接终端</span>
    <span>UTF-8</span>`;
}
function toolbar(){
  const count=waiting().length;
  $('toolbar').innerHTML=`<div class="brand row"><svg viewBox="0 0 26 26" width="25" height="25" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.1"><path d="M4 5l8 8-8 8M14 20h8"/><path d="M13 5l5 5" opacity=".6"/></svg><span>AgentTerm</span></div>
    <div class="vline"></div>${ib('left','panelL','项目侧栏  ⌘B')}
    <button data-act="search" class="find">${ic('search')}<span>搜索会话或命令</span><kbd class="end">⌘ K</kbd></button>
    <span class="end"></span>${count?`<button class="pending" data-act="next" data-n="${count}" title="跳到下一个等待处理的会话">${ic('inbox')}${count} 个会话等待处理</button>`:''}
    ${ib('split','split',pair?'退出分屏':'并排显示两个会话',pair?'active':'')}
    ${ib('right','panelR','工作面板  ⌘J')}<span class="vline"></span>${ib('help','keyboard','快捷键与说明')}`;
}
function sidebar(){
  $('nav').innerHTML=btn('new','新建会话<kbd class="end">⌘ N</kbd>','plus','linebtn')+
    btn('open','打开项目<kbd class="end">⌘ O</kbd>','folderPlus');
  $('navEnd').innerHTML=btn('help','使用指南','keyboard','grow')+ib('search','search','搜索会话或命令');
  $('projects').innerHTML=`<div class="row label">项目<span class="end">${projects.length||''}</span></div>`+
    (projects.length?projects.map((p,index)=>{
      const list=sessions.filter(s=>s.base===p);
      return `<div class="group"><div class="row" title="${esc(p)}">
        <button class="folder grow" data-act="fold:${index}">${ic(folded.has(p)?'right':'down')}${ic('folder')}<span class="clip">${esc(basename(p))}</span></button>
        ${list.length?'':ib('removeProject:'+index,'close','移出项目列表，不删除本地文件')}
        ${ib('new:'+index,'plus','在项目中新建会话')}</div>
        ${folded.has(p)?'':list.map(s=>{
          const state=phase(s);
          return `<button class="session ${current===s.id?'selected':''}" data-act="select:${s.id}" title="${esc(s.title)} · ${esc(state.hint)} · 右键管理">
            ${logo(agents.indexOf(s.agent))}<span class="clip grow">${esc(s.title)}</span>${s.base!==s.project?ic('box'):''}
            ${state.html}</button>`;
        }).join('')||btn('new:'+index,'新建会话','plus','session tiny')}</div>`;
    }).join(''):smallNotice('打开一个本地目录，项目和会话会显示在这里。'));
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
function heading(s){
  const item=running.get(s?.id);
  if(!item)return;
  const liveNow=live(s.id),state=phase(s);
  item.el.classList.toggle('focused',current===s.id);
  item.head.innerHTML=`<button class="sessionTitle grow" data-act="rename:${s.id}" title="重命名会话">
    ${logo(agents.indexOf(s.agent))}<strong class="clip">${esc(s.title)}</strong></button>
    <span class="tag state s-${state.key}" title="${esc(state.hint)}">${state.icon?ic(state.icon):''}${liveNow?state.label:'退出 '+esc(item.code)}</span>
    ${liveNow?'':ib('restart:'+s.id,'refresh','重新启动会话')}
    ${ib('new:'+projects.indexOf(s.base),'plus','新建会话')}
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
  try{item.term=window.mountTerminal(item.host,s,exited)}
  catch(e){exited(1);item.host.innerHTML=empty(message(e),'alert')}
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
  if(!sessions.some(other=>other!==s&&other.project===s.project))views.delete(s.project);
  dispose(id);
  sessions=sessions.filter(entry=>entry.id!==id);
  if(current===id){current=pair||[...running.keys()][0]||'';pair=''}
  if(pair===id)pair='';
  zoom=false;store();display();
}
const lastDraft=s=>!sessions.some(other=>other!==s&&other.project===s.project)&&workspace(s)?.file?.dirty;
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
    views.delete(target.tree);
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
window.agentTermHasDrafts=()=>[...views.values()].some(v=>v.file?.dirty);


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
      const isOpen=v.dirs.has(path),chosen=v.file?.path===path;
      rows.push(`<button class="file ${chosen?'selected':''}" style="padding-left:${7+indent*15+(dir?0:23)}px" data-act="path:${index}" title="${esc(path)}">
        ${dir?ic(isOpen?'down':'right')+'<span class="folderIcon">'+ic('folder')+'</span>':ic('file')}
        <span class="clip grow">${esc(name)}</span>${chosen&&v.file.dirty?'<span class="dot on"></span>':''}</button>`);
      if(dir&&isOpen&&indent<60)visit(path,indent+1);
    }
  }
  visit('',0);
  $('tree').innerHTML=rows.join('');
  $('tree').scrollTop=old;
}
async function readFile(s,path,force=false){
  const v=workspace(s);
  if(!force&&v.file?.path===path){changeTab('edit');return}
  if(v.file?.dirty&&!confirm('放弃对 '+v.file.path+' 的未保存修改？'))return;
  const previous=v.file,previousText=v.file?.text,ticket=renderID;
  const result=await request(s,'read',{path});
  if(current!==s.id||ticket!==renderID||v.file!==previous||previous?.text!==previousText)return;
  v.file={path,text:result.text,base:result.text,version:result.version,dirty:false};
  status();changeTab('edit');
}
function editor(s){
  const f=workspace(s).file;
  if(!f){$('panel').innerHTML=empty('选择文本文件以查看或编辑','edit',btn('file','浏览文件','folder','linebtn'));return}
  $('panel').innerHTML=`<div class="tools row"><span class="clip grow" title="${esc(f.path)}">${esc(f.path)}</span>
    ${ib('reload','refresh','从磁盘重新读取')}${btn('save','保存','','linebtn')}</div>
    <div class="grow editor"><div id="gutter"></div>
    <textarea class="scroll" id="text" wrap="off" aria-label="文件内容" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false"></textarea></div>
    <div class="row bar dim tiny"><span id="editStatus"></span><span class="end">⌘ S 保存</span></div>`;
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
    f.text=f.base.includes('\r\n')?field.value.replace(/\n/g,'\r\n'):field.value;
    f.dirty=f.text!==f.base;update();status();
  };
  field.onscroll=()=>{f.scroll=field.scrollTop;$('gutter').scrollTop=field.scrollTop};
  update();field.scrollTop=f.scroll||0;
}
async function saveFile(s){
  const v=workspace(s),f=v?.file;
  if(!f?.dirty||f.saving)return;
  const {text,path,version}=f;
  f.saving=true;
  if($('text'))f.update();
  try{
    const result=await request(s,'save',{text,path,version});
    f.version=result.version;f.base=text;f.dirty=f.text!==text;
    notify('已保存 '+path);status();refreshGit(s);
  }finally{
    f.saving=false;
    if($('text')&&workspace(active())?.file===f)f.update();
  }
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
    [s.title,s.agent,s.project,s.base].some(text=>text.toLowerCase().includes(q)));
  const ops=split?[['newPair','新建并排 Shell','terminal']]:
    [['new','新建会话','plus'],['open','打开项目','folderPlus'],['file','浏览文件','folder'],
     ['review','审阅更改','diff'],['checkpoint','创建检查点','pin'],['timeline','检查点时间线','history'],['trees','管理工作树','box'],['split',pair?'退出分屏':'平铺会话','split'],['help','使用指南','keyboard']];
  $('results').innerHTML=choices.map(s=>btn((split?'pair:':'select:')+s.id,logo(agents.indexOf(s.agent))+
    `<span class="clip grow">${esc(s.title)}<small>${esc(basename(s.base))} · ${agentNames[agents.indexOf(s.agent)]}</small></span>
      ${phase(s).html}`,'','item')).join('')+
    ops.filter(([,label])=>label.includes(q)).map(args=>btn(...args,'item')).join('')||smallNotice('无匹配结果');
}
function help(){
  show('使用指南',`<p class="dim">选择项目并启动本机 Shell 或已安装的 Agent CLI。终端直接接收输入，会话切换不会中断命令。</p>
    <p class="dim">退出应用后，终端可在后台继续运行。再次点击已有会话可重连，若进程已结束则重新启动。右键点击侧栏的会话可以停止并移除进程，磁盘上的文件会保留。移除工作树会话时会显示未提交的更改和未保存到分支的提交，只有干净的工作树才能一并删除。右键点击项目或在搜索中选择「管理工作树」可查看全部工作树。</p>
    ${[['⌘ O','打开项目'],['⌘ N','新建会话'],['⌘ K','搜索与命令'],['⌘ B / ⌘ J','项目侧栏 / 工作面板'],['⌘ D','分屏 / 退出分屏'],['⌘ F','终端内查找'],['⌘ S','保存当前文件']].map(([k,t])=>'<div class="row item">'+t+'<kbd class="end">'+k+'</kbd></div>').join('')}
    <p class="dim tiny">审阅面板可按文件或按差异块暂存与取消暂存，也可丢弃未暂存的差异块。范围可切换为「上一轮」或某个检查点以来的改动。检查点时间线可把文件恢复到某个检查点，恢复和丢弃前都会先自动保存一个检查点。在 Agent 终端中，可通过审阅面板的行号按钮添加评论。评论只会填入输入区，请检查后再回车。</p>`);
}
async function dispatch(action,button){
  if(!ready)return;
  const [key,arg]=action.split(':'),i=Number(arg),s=active(),v=workspace(s);
  if(dialog.open&&!['agent','mode','create','treeBranch'].includes(key))dialog.close();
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
    case 'removeProject':
      if(!sessions.some(item=>item.base===projects[i])&&confirm('从列表移除 '+projects[i]+'？不会删除本地文件。')){
        folded.delete(projects[i]);projects.splice(i,1);sidebar();welcome();store()
      }
      return;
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
    case 'reload':return readFile(s,v.file.path,true);
    case 'save':if(v?.tab==='edit')return saveFile(s);return;
    case 'diff':{
      v.pick=v.list[i];
      const y=document.querySelector('.files').scrollTop;
      review(s);
      document.querySelector('.files').scrollTop=y;return;
    }
    case 'editDiff':return readFile(s,v.pick.path);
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
  dispatch(action,button).catch(e=>{
    if(dialog.open)alert(message(e));else notify(message(e))
  });
}
document.addEventListener('contextmenu',e=>{
  const folder=e.target.closest('[data-act^="fold:"]');
  const index=folder?Number(folder.dataset.act.split(':')[1]):-1;
  if(projects[index]){
    e.preventDefault();
    show(basename(projects[index]),'<p class="tiny dim selectable" style="overflow-wrap:anywhere">'+esc(projects[index])+'</p>'+
      btn('new:'+index,'新建会话','plus','item')+btn('trees:'+index,'管理工作树','box','item'));
    return;
  }
  const anchor=e.target.closest('.session[data-act^="select:"]');
  if(!anchor)return;
  e.preventDefault();
  const target=session(anchor.dataset.act.split(':')[1]);
  if(!target)return;
  show(target.title,'<p class="tiny dim selectable" style="overflow-wrap:anywhere">'+esc(target.project)+'</p>'+
    btn('select:'+target.id,live(target.id)?'切换到会话':'打开会话','terminal','item')+
    btn('rename:'+target.id,'重命名会话','edit','item')+
    btn('close:'+target.id,'停止并移除会话','close','item red'));
});
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-act]');
  if(button&&!button.disabled)run(button.dataset.act,button);
});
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
    const op={n:'new',o:'open',k:'search',s:'save',b:'left',j:'right'}[event.key.toLowerCase()];
    if(op){event.preventDefault();event.stopPropagation();run(op)}
  }
  if(event.key==='Escape'&&zoom)run('zoom');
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
function activeRefresh(){
  const s=active(),v=workspace(s);
  if(!document.hidden&&s&&v?.tab==='review'&&layout.inspector&&!dialog.open&&document.activeElement?.id!=='commit'&&!v.busy)
    refreshGit(s);
}
window.addEventListener('focus',activeRefresh);
setInterval(activeRefresh,4500);
async function init(){
  const saved=await api('load');
  if(Array.isArray(saved.projects))projects=saved.projects.filter(p=>typeof p==='string'&&p.startsWith('/'));
  if(Array.isArray(saved.sessions))sessions=saved.sessions.filter(s=>s&&typeof s.title==='string'&&agents.includes(s.agent)&&
    /^[a-f0-9-]{36}$/i.test(s.id)&&projects.includes(s.base)&&typeof s.project==='string'&&s.project.startsWith('/'));
  if(Array.isArray(saved.folded))folded=new Set(saved.folded);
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
