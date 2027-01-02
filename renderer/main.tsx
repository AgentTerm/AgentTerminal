import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import '../Web/vendor/xterm.css';
import '../Web/app.css';
import './renderer.css';

type Question = { title: string; value: string; done: (value: string | null)=>void };
declare global {
  interface Window {
    agentTermPrompt: (title: string, value: string)=>Promise<string | null>;
    agentTermWelcome: (existing:boolean, extra?:PluginAgent[])=>void;
    /** The answer to pluginList, fetched before app.js starts and handed over again on every change. */
    agentTermPluginData?: unknown;
    agentTermPlugins?: (data:unknown)=>void;
    agentTermPluginPanel?: (message:unknown)=>void;
    agentTermPluginNavigate?: (message:unknown)=>void;
    desktop: {
      onPlugins: (callback:()=>void)=>void;
      onPluginPanel: (callback:(message:unknown)=>void)=>void;
      onPluginNavigate: (callback:(message:unknown)=>void)=>void;
      onMenu: (callback:(action:string)=>void)=>void;
      onStatus: (callback:(id:string, status:unknown)=>void)=>void;
      onLanguage: (callback:(root:string)=>void)=>void;
      onDiagnostics: (callback:(payload:unknown)=>void)=>void;
      onPacket: (callback:(token:string, packet:unknown)=>Promise<void>)=>void;
      invoke: (op:string,args:object)=>Promise<unknown>;
    };
    agentTermReceive: (token:string, packet:unknown)=>Promise<void>;
    agentTermStatus?: (id:string, status:unknown)=>void;
    agentTermLanguage?: (root:string)=>void;
    agentTermDiagnostics?: (payload:unknown)=>void;
    agentTermEditorLoading?: Promise<void>;
  }
}

// An assistant contributed by a plugin: its index in app.js's agent list, and an icon app.js has already checked.
type PluginAgent = { index: number; name: string; icon: string };
function Welcome() {
  const [existing,setExisting] = useState(false);
  const [extra,setExtra] = useState<PluginAgent[]>([]);
  window.agentTermWelcome = (now,list=[])=>{
    setExisting(now);
    setExtra(old=>JSON.stringify(old)===JSON.stringify(list) ? old : list);
  };
  // [index in the shared agent list, label]. Shell stays at index 3.
  const agents: [number,string][] = [[0,'Claude Code'], [1,'Codex'], [4,'Grok Build'], [2,'Gemini CLI'], [3,'Shell']];
  return <div className="start">
    {/* Brand mark "Mint", same art as brand/identity/Mark-on-dark.svg and Web/app.js */}
    <svg className="mark" viewBox="0 0 40 40" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#50f9bf" fillRule="evenodd" d="M14 5H26V7H30V9H32V13H33V23H31V26H34V28H36V32H31V30H29V28H26V32H28V35H23V33H21V28H19V33H17V35H12V32H14V28H11V30H9V32H4V28H6V26H9V23H7V13H8V9H10V7H14ZM13 13H15V14H17V15H19V16H20V18H19V19H17V20H15V21H13V19H15V18H17V16H15V15H13ZM22 19H28V21H22Z"/>
    </svg>
    <h1>AgentTerm</h1>
    <div className="tagline">One prompt. Many hands.</div>
    <p>{existing?'选择左侧会话继续工作，或创建一个新会话。':'把终端、编码助手和代码审阅放在同一个工作区。'}</p>
    <button data-act={existing?'new':'open'} className="primary">
      <svg className="i" viewBox="0 0 24 24"><path d="M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2zM9 13h6m-3-3v6"/></svg>
      {existing?'新建会话':'打开本地项目'}
    </button>
    <div className="caption row">快速启动<span className="grow divider"/></div>
    <div className="cards">{agents.map(([i,name])=>
      <button key={name} data-act={'quick:'+i} className="card">
        <svg className={'agent tool-'+i} viewBox="0 0 24 24" aria-hidden="true">
          {i===0 && Array.from({length:12},(_,n)=><path key={n} transform={'rotate('+n*30+' 12 12)'} d="M10.8 12L10.4 1.2h2.9L13 12Z"/>)}
          {i===1 && Array.from({length:6},(_,n)=><path key={n} transform={'rotate('+n*60+' 12 12)'} fill="none" stroke="#d6d9e4" strokeWidth="1.6" d="M11.9 15.8 6.2 12.5V6.7a5.55 5.55 0 0 1 10.2-2.8"/>)}
          {i===2 && <path fill="#91a6ff" d="M12 0C13 7 17 11 24 12C17 13 13 17 12 24C11 17 7 13 0 12C7 11 11 7 12 0"/>}
          {i===3 && <path fill="none" stroke="#acb4c5" strokeWidth="2" d="M4 5l7 7-7 7m9 0h7"/>}
          {i===4 && <path fill="none" stroke="#e8eaf2" strokeLinecap="round" strokeWidth="2.2" d="M5 19 19 5M8.5 8.5a6.5 6.5 0 0 0 7 7"/>}
        </svg>
        <span>{name}</span><svg className="i" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>
      </button>)}
      {extra.map(({index,name,icon})=>
      <button key={'plugin-'+index} data-act={'quick:'+index} className="card">
        <svg className="agent" viewBox="0 0 24 24" fill="#a2bcba" fillRule="evenodd" aria-hidden="true"><path d={icon}/></svg>
        <span>{name}</span><svg className="i" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>
      </button>)}
    </div>
    <div className="hint">使用本机安装的命令行工具和各自的登录状态。</div>
  </div>;
}

function TextPrompt() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [question,setQuestion] = useState<Question | null>(null);
  window.agentTermPrompt = (title,value) => new Promise(done=>{
    if (dialog.current?.open) return done(null);
    flushSync(()=>setQuestion({title,value,done}));
    dialog.current?.showModal();
    input.current?.select();
  });
  function finish(value:string|null) {
    dialog.current?.close();
    question?.done(value);
    setQuestion(null);
  }
  return <dialog ref={dialog} onCancel={event=>{event.preventDefault();finish(null)}}>
    {question && <form onSubmit={event=>{event.preventDefault();finish(input.current?.value ?? '')}}>
      <h2 className="question">{question.title}</h2>
      <input aria-label={question.title} className="field" ref={input} defaultValue={question.value} autoComplete="off"/>
      <div className="row footer"><button type="button" onClick={()=>finish(null)}>取消</button>
        <button type="submit" className="primary">确定</button></div>
    </form>}
  </dialog>;
}

// The existing editor and xterm controllers own their respective DOM leaves.
function Workbench() {
  return <>
    <header id="toolbar" className="row"/>
    <main>
      <aside id="sidebar" className="col">
        <nav className="col" id="nav"/><div id="projects" className="grow scroll"/>
        <div id="navEnd" className="row"/><div className="grip" data-edge="left"/>
      </aside>
      <section id="deck" className="grow"><div id="welcome" className="scroll"><Welcome/></div></section>
      <aside id="inspector" className="col" hidden>
        <div className="grip" data-edge="right"/><nav id="tabs" className="row"/><div id="panel" className="grow col"/>
      </aside>
    </main>
    <footer id="status" className="row"/><dialog id="dialog"/><TextPrompt/>
    <div role="status" id="toast" hidden/>
  </>;
}

flushSync(()=>createRoot(document.getElementById('root')!).render(<Workbench/>));
window.desktop.onMenu(action=>{
  // Edit menu clicks: the editor keeps its own undo history, other fields use the native one.
  if (action==='undo' || action==='redo' || action==='selectAll') {
    if (window.agentTermEditor?.hasFocus()) window.agentTermEditor.run(action);
    else document.execCommand(action);
    return;
  }
  if (document.querySelector('dialog[open]')) return;
  // ⌘F belongs to whichever surface has the keyboard: the editor or a terminal.
  if (action==='find' && window.agentTermEditor?.hasFocus()) return window.agentTermEditor.run('find');
  window.dispatchEvent(new CustomEvent('menu',{detail:action}));
});
window.desktop.onStatus((id,status)=>window.agentTermStatus?.(id,status));
window.desktop.onLanguage(root=>window.agentTermLanguage?.(root));
window.desktop.onDiagnostics(payload=>window.agentTermDiagnostics?.(payload));
// Installed plugins and what they contribute. The newest answer wins, and it is kept on the
// window as well, because a change can arrive before app.js has loaded and can take it.
let pluginAsk = 0;
async function pluginRefresh() {
  const turn = ++pluginAsk, data = await window.desktop.invoke('pluginList',{}).catch(()=>null);
  if (turn !== pluginAsk) return;
  window.agentTermPluginData = data;
  window.agentTermPlugins?.(data);
}
window.desktop.onPlugins(()=>{ pluginRefresh(); });
window.desktop.onPluginPanel(message=>window.agentTermPluginPanel?.(message));
window.desktop.onPluginNavigate(message=>window.agentTermPluginNavigate?.(message));
window.desktop.onPacket(async (token,event)=>{ await window.agentTermReceive(token,event); });

async function boot() {
  // Saved sessions may use assistants from plugins, so app.js needs the list when it starts.
  await pluginRefresh();
  for (const file of ['vendor/xterm.js','vendor/addon-search.js','vendor/addon-unicode11.js','bridge.js','app.js']) {
    await new Promise<void>((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='./'+file;
      script.onload=()=>resolve();
      script.onerror=()=>reject(Error('Unable to load '+file));
      document.head.append(script);
    });
  }
}
// Monaco is a separate chunk loaded after the workbench is interactive. Until
// it arrives, and if it ever fails, app.js keeps its plain textarea editor.
boot().then(()=>{
  window.agentTermEditorLoading=import('./editor').then(()=>{},error=>console.error(error))
    .then(()=>{window.agentTermEditorLoading=undefined});
},error=>{document.getElementById('welcome')!.textContent=error.message});
