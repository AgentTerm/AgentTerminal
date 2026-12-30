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
const agentNames=['Claude Code','Codex','Gemini CLI','Shell'];
function logo(n){
let content=[
Array.from({length:12},(_,j)=>'<path transform="rotate('+j*30+' 12 12)" d="M10.8 12L10.4 '+(j%3?1.3:0)+'h2.9L13 12Z"/>').join(''),
Array.from({length:6},(_,j)=>'<path transform="rotate('+j*60+' 12 12)" fill="none" stroke="#d6d9e4" stroke-linejoin="round" stroke-width="1.6" d="M11.9 15.8 6.2 12.5V6.7a5.55 5.55 0 0 1 10.2-2.8"/>').join(''),
'<path fill="#91a6ff" d="M12 0C13 7 17 11 24 12C17 13 13 17 12 24C11 17 7 13 0 12C7 11 11 7 12 0"/>',
'<path fill="none" stroke="#acb4c5" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 5l7 7-7 7m9 0h7"/>'][n];
return '<svg class="agent" viewBox="0 0 24 24" fill="#ed956f">'+content+'</svg>'}

const api=window.api;
const ask=(title,value)=>window.agentTermPrompt ? window.agentTermPrompt(title,value) : prompt(title,value);
const agents=['claude','codex','gemini','shell'];
const basename=path=>path.split('/').pop();
const message=error=>error?.message||String(error);
const root=$('deck'), dialog=$('dialog');
const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
const running=new Map(),views=new Map();
let projects=[],sessions=[],current='',pair='',layout={left:235,right:390,sidebar:true,inspector:true};
let folded=new Set(),zoom=false,toastHandle,searchMode,form={},ready=false,renderID=0;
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
function status(){
  const s=active(),v=workspace(s);
  $('status').innerHTML=`<span class="row"><span class="dot on"></span>本地</span>
    ${s?`<span class="path" title="${esc(s.project)}">${ic('folder')}<span class="clip">${esc(s.project)}</span></span>`:''}
    ${s?.base!==s?.project?'<span class="row">'+ic('box')+'Worktree</span>':''}
    ${v?.git?.branch?`<span class="row clip">${ic('branch')}${esc(v.git.branch)}</span>`:''}
    <span class="end"></span>${window.agentTermHasDrafts()?'<span class="mint">有未保存文件</span>':''}
    <span class="row">${ic('terminal')}${[...running.keys()].filter(live).length} 个已连接终端</span>
    <span>UTF-8</span>`;
}
function toolbar(){
  $('toolbar').innerHTML=`<div class="brand row"><svg viewBox="0 0 26 26" width="25" height="25" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.1"><path d="M4 5l8 8-8 8M14 20h8"/><path d="M13 5l5 5" opacity=".6"/></svg><span>AgentTerm</span></div>
    <div class="vline"></div>${ib('left','panelL','项目侧栏  ⌘B')}
    <button data-act="search" class="find">${ic('search')}<span>搜索会话或命令</span><kbd class="end">⌘ K</kbd></button>
    <span class="end"></span>${ib('split','split',pair?'退出分屏':'并排显示两个会话',pair?'active':'')}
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
          const state=live(s.id)?'正在运行':running.has(s.id)?'已退出，点标题栏重启':'点击重连或启动';
          return `<button class="session ${current===s.id?'selected':''}" data-act="select:${s.id}" title="${esc(s.title)} · ${state} · 右键管理">
            ${logo(agents.indexOf(s.agent))}<span class="clip grow">${esc(s.title)}</span>${s.base!==s.project?ic('box'):''}
            <span class="dot ${live(s.id)?'on':running.get(s.id)?.code?'fail':''}"></span></button>`;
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
    <div class="cards">${agentNames.map((name,i)=>btn('quick:'+i,logo(i)+'<span>'+name+'</span>'+ic('right'),'','card')).join('')}</div>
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
  const liveNow=live(s.id);
  item.el.classList.toggle('focused',current===s.id);
  item.head.innerHTML=`<button class="sessionTitle grow" data-act="rename:${s.id}" title="重命名会话">
    ${logo(agents.indexOf(s.agent))}<strong class="clip">${esc(s.title)}</strong></button>
    <span class="tag ${liveNow?'live':''}">${liveNow?'运行中':'退出 '+esc(item.code)}</span>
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
    sidebar();heading(s);heading(session(pair));status();inspector();
  });
  heading(s);
  function exited(code){
    if(running.get(id)!==item)return;
    item.code=code??1;
    heading(s);sidebar();status();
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
  sidebar();status();inspector();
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
function newSession(base,index=3){
  if(!base)return openProject(index);
  form={base,agent:index,mode:0};
  show('新建会话',`<h4>项目</h4>
    <select id="project" aria-label="项目">${projects.map((p,i)=>`<option value="${i}" ${p===base?'selected':''}>${esc(p)}</option>`).join('')}</select>
    <h4>终端类型</h4><div class="options">${agentNames.map((name,i)=>btn('agent:'+i,logo(i)+name,'',i===index?'active':'')).join('')}</div>
    <h4>运行位置</h4><div class="options">${btn('mode:0','当前目录','folder','active')}${btn('mode:1','新 Worktree','box')}</div>
    <p class="tiny dim" id="modeHelp">同一项目下的普通会话共享工作目录。</p>
    <h4>会话名称</h4><input class="field" id="title" placeholder="可选，默认使用终端类型" maxlength="60" autocomplete="off">
    <p id="newError" class="red tiny selectable"></p>${footer('create','启动会话')}`,'title');
}
async function launch(){
  const base=projects[Number($('project').value)],agent=agents[form.agent];
  const id=crypto.randomUUID(),name=$('title').value.trim(),isolated=form.mode===1;
  const title=name||agentNames[form.agent]+' · '+(sessions.filter(s=>s.base===base&&s.agent===agent).length+1);
  const button=dialog.querySelector('[data-act="create"]');
  button.disabled=true;
  button.textContent='启动中…';
  const token=form;
  try{
    const project=isolated?await api('worktree',{project:base,name:id}):base;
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
async function remove(id){
  const s=session(id);
  if(!s)return;
  const last=!sessions.some(other=>other!==s&&other.project===s.project);
  const hasDraft=last&&workspace(s)?.file?.dirty;
  if(!confirm('移除「'+s.title+'」？'+'\n此会话的前台或后台进程也将停止。'+(hasDraft?'\n此目录的未保存编辑将丢失。':'')+(s.base!==s.project?'\n工作树保留在 '+s.project:'\n不会删除本地文件。')))return;
  await api('terminate',{id});
  if(last)views.delete(s.project);
  dispose(id);
  sessions=sessions.filter(entry=>entry.id!==id);
  if(current===id){current=pair||[...running.keys()][0]||'';pair=''}
  if(pair===id)pair='';
  zoom=false;store();display();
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
  const oldGit=v.git,oldError=v.gitError;
  try{
    const data=await request(s,'status');
    if(v.refreshing!==token)return;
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
    const changed=JSON.stringify(oldGit)!==JSON.stringify(v.git)||oldError!==v.gitError;
    if(force||changed||!$('diff')){
      const focused=document.activeElement?.id==='commit';
      if(focused&&!force)return;
      review(active());
    }else if(v.pick)showDiff(active(),true);
  }
}
function review(s){
  const v=workspace(s),git=v.git;
  const panel=$('panel');
  if(!git){panel.innerHTML=empty(v.gitError||'无法读取仓库','branch',btn('refresh','重试','refresh','linebtn'));return}
  const files=git.files;
  const groups=[false,true].map(flag=>files.filter(f=>flag?f.staged:f.unstaged).map(f=>({...f,group:flag})));
  v.list=groups.flat();
  v.pick=v.list.find(f=>f.path===v.pick?.path&&f.group===v.pick.group)||v.list[0];
  const refresh=`<div class="tools row">${ic('branch')}<span class="clip grow" title="${esc(git.branch)}">${esc(git.branch)}</span>${ib('refresh','refresh','刷新 Git 状态')}</div>`;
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
  let diff;
  try{diff=await request(s,'diff',{path:f.path,staged:f.group})}
  catch(error){diff=message(error)}
  if(!panel.isConnected||v.pick!==f||soft&&v.lastDiff===diff)return;
  v.lastDiff=diff;
  const position=panel.scrollTop;
  let from=0,to=0;
  const lines=diff.split('\n');
  v.lines=[];
  const showLimit=8000;
  const html=lines.slice(0,showLimit).map(line=>{
    let cls='',num='',ref='';
    const match=line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)/);
    if(match){from=Number(match[1]);to=Number(match[2]);cls='hunk'}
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
async function mutateGit(s,op){
  const v=workspace(s);
  if(v.busy||!v.pick)return;
  const args=op==='commit'?{message:v.commit.trim(),stagedVersion:v.git.stagedVersion}:{path:v.pick.path};
  if(op==='commit'){
    if(!args.message)return notify('请填写提交信息');
    if(!confirm('提交下列已暂存文件？\n\n'+v.git.files.filter(f=>f.staged).map(f=>f.path).join('\n')+'\n\n'+args.message))return;
  }else op=v.pick.group?'unstage':'stage';
  v.busy=true;
  try{
    await request(s,op,args);
    if(op==='commit'){v.commit='';notify('已提交至本地仓库')}
    if(op==='stage')v.pick.group=true;
    if(op==='unstage')v.pick.group=false;
  }finally{
    v.busy=false;
    refreshGit(s,true);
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
     ['review','审阅更改','diff'],['split',pair?'退出分屏':'平铺会话','split'],['help','使用指南','keyboard']];
  $('results').innerHTML=choices.map(s=>btn((split?'pair:':'select:')+s.id,logo(agents.indexOf(s.agent))+
    `<span class="clip grow">${esc(s.title)}<small>${esc(basename(s.base))} · ${agentNames[agents.indexOf(s.agent)]}</small></span>
      <span class="dot ${live(s.id)?'on':''}"></span>`,'','item')).join('')+
    ops.filter(([,label])=>label.includes(q)).map(args=>btn(...args,'item')).join('')||smallNotice('无匹配结果');
}
function help(){
  show('使用指南',`<p class="dim">选择项目并启动本机 Shell 或已安装的 Agent CLI。终端直接接收输入，会话切换不会中断命令。</p>
    <p class="dim">退出应用后，终端可在后台继续运行。再次点击已有会话可重连，若进程已结束则重新启动。右键点击侧栏的会话可以停止并移除进程，工作树和磁盘上的文件会保留。</p>
    ${[['⌘ O','打开项目'],['⌘ N','新建会话'],['⌘ K','搜索与命令'],['⌘ B / ⌘ J','项目侧栏 / 工作面板'],['⌘ D','分屏 / 退出分屏'],['⌘ F','终端内查找'],['⌘ S','保存当前文件']].map(([k,t])=>'<div class="row item">'+t+'<kbd class="end">'+k+'</kbd></div>').join('')}
    <p class="dim tiny">在 Agent 终端中，可通过审阅面板的行号按钮添加评论。评论只会填入输入区，请检查后再回车。</p>`);
}
async function dispatch(action,button){
  if(!ready)return;
  const [key,arg]=action.split(':'),i=Number(arg),s=active(),v=workspace(s);
  if(dialog.open&&!['agent','mode','create'].includes(key))dialog.close();
  switch(key){
    case 'dismiss':return;
    case 'open':return openProject();
    case 'new':return newSession(projects[i]||s?.base||projects[0]);
    case 'quick':return newSession(s?.base||projects[0],i);
    case 'agent':case 'mode':
      form[key]=i;
      for(const b of button.parentNode.children)b.classList.toggle('active',b===button);
      $('modeHelp').textContent=form.mode?'从 HEAD 创建独立工作树，关闭时保留目录。':'同一项目下的普通会话共享工作目录。';
      return;
    case 'create':return launch();
    case 'select':return select(arg);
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
    if(event.key==='Enter'&&event.target.id==='title')dialog.querySelector('[data-act="create"]')?.click();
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
