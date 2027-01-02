'use strict';
const {app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, Notification, session, shell} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const {pathToFileURL} = require('node:url');
const {Store} = require('./store.cjs');
const {Sessions} = require('./sessions.cjs');
const {workspace, resolveFile} = require('./workspace.cjs');
const {Languages} = require('./lsp.cjs');
const {environment} = require('./terminal.cjs');
const {Watcher} = require('./status.cjs');
const {Auto} = require('./checkpoints.cjs');
const {reveal} = require('./reveal.cjs');
const {GitService} = require('./git.cjs');
const {Plugins} = require('./plugins/registry.cjs');
const {wire} = require('./plugins/wire.cjs');
const {registerScheme} = require('./plugins/host.cjs');
const appearance = require('./plugins/appearance.cjs');

const mac = process.platform==='darwin';
// Website screenshots (npm run shots) use the same isolated profile, silent alerts and recorded reveals as the smoke test.
const shotsArg = process.argv.find(arg=>arg.startsWith('--site-shots='));
const shots = !app.isPackaged && shotsArg ? path.resolve(shotsArg.slice(13)) : '';
const smoke = !app.isPackaged && (process.argv.includes('--smoke-test') || !!shots);
const index = path.resolve(__dirname,'../ui-dist/index.html');
const home = smoke ? fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-ci-')) :
  path.join(app.getPath('appData'),'AgentTerm Electron');
app.setName('AgentTerm');
app.setPath('userData',home);

let win, store, sessions, watcher, auto, plugins, wired, closing=false, disk=Promise.resolve();
// Branches, history and sync. Quick operations share the disk queue; network ones only lock their repository.
const gitService=new GitService({directory:dir=>store.directory(dir),
  enqueue:work=>{const job=disk.then(work);disk=job.catch(()=>{});return job;}});
// Highlighting, diagnostics, hover and definitions from language servers installed on this machine, per project and only after opt-in.
const languages=new Languages({enabled:dir=>store.serves(dir),environment:()=>environment(),extra:()=>plugins ? plugins.servers() : [],
  published:payload=>{ if (win && !win.isDestroyed()) win.webContents.send('diagnostics',payload); },
  changed:root=>{ if (win && !win.isDestroyed()) win.webContents.send('language',root); }});
function valid(event) {
  return win && !win.isDestroyed() && event.sender===win.webContents &&
    event.senderFrame===win.webContents.mainFrame && event.senderFrame.url===pathToFileURL(index).href;
}

async function chooseProject() {
  const choice=await dialog.showOpenDialog(win,{title:'打开本地项目',properties:['openDirectory']});
  if (choice.canceled) return '';
  const dir=fs.realpathSync.native(choice.filePaths[0]);
  const ok=await dialog.showMessageBox(win,{
    type:'question',message:'信任并打开此项目？',detail:dir+'\n\n终端和 Git 钩子可使用本机权限运行代码。仅打开你信任的项目。',
    buttons:['取消','信任并打开'],defaultId:0,cancelId:0
  });
  return ok.response===1 ? store.authorize(dir) : '';
}

// Assistant state arrives from the detached workers, so it is also known for
// sessions this window has not attached to. Alerts never carry terminal content.
const notes=new Set();
function alert({id,kind,count}) {
  if (smoke || !Notification.isSupported()) return;
  const title=kind!=='many' && store.load().sessions.find(s=>s.id===id)?.title.slice(0,60) || 'AgentTerm';
  const body={approval:'待审批：助手在等你批准或拒绝',done:'本轮已结束，等你查看',attention:'有新通知',many:count+' 个会话等待处理'}[kind];
  const note=new Notification({title,body});
  notes.add(note);
  note.on('close',()=>notes.delete(note));
  note.on('click',()=>{
    notes.delete(note);
    if (!win || win.isDestroyed()) return;
    win.show();win.focus();
    win.webContents.send('menu','select:'+id);
  });
  note.show();
}
// Every disk and Git operation runs in this one queue, whether the window or an
// assistant's status change asked for it.
function queued(op,args) {
  const job=disk.then(async()=>{
    const root=store.directory(args.project);
    // Refused while a fetch, pull or push holds this repository.
    await gitService.guard(root,op);
    const result=await workspace(root,path.join(home,'Worktrees'),op,args,store);
    return op==='worktree' ? store.authorize(result) : result;
  });
  disk=job.catch(()=>{});
  return job;
}
function watch() {
  // A submitted prompt checkpoints the session's directory. The watcher only
  // schedules it: the work happens later in the disk queue, and a failure (not
  // a repository, too large, directory gone) is silent.
  auto=new Auto((id,reason)=>{
    const project=store.session(id)?.project;
    return project ? queued('checkpoint',{project,session:id,reason}) : null;
  });
  watcher=new Watcher(store.secret,{alert,turn:(id,reason)=>auto.note(id,reason),focused:()=>!!win && !win.isDestroyed() && win.isVisible() && win.isFocused(),
    emit:(id,status)=>{ wired?.changed(); if (win && !win.isDestroyed()) win.webContents.send('status',id,status); }});
}

// The native parts of the window follow the chosen theme: its light or dark appearance (native menus,
// the Linux frame, prefers-color-scheme in plugin panels), the colour behind the page and, on
// Windows, the caption buttons. A theme whose plugin is off or gone counts as the built-in look.
let themeKey='', look=appearance.chrome();
function dress(key=themeKey) {
  themeKey=typeof key==='string' ? key : '';
  look=appearance.chrome(themeKey && plugins.contributions().themes.find(theme=>theme.key===themeKey));
  nativeTheme.themeSource=look.light ? 'light' : 'dark';
  if (!win || win.isDestroyed()) return;
  win.setBackgroundColor(look.background);
  if (process.platform==='win32') win.setTitleBarOverlay({color:look.color,symbolColor:look.symbolColor});
}

function installIPC() {
  ipcMain.on('ack',(event,id,token)=>{if(valid(event)) sessions.ack(id,token);});
  ipcMain.handle('workspace',async (event,op,args)=>{
    if (!valid(event) || !args || typeof args!=='object') throw Error('来源或参数错误。');
    switch(op) {
      case 'openProject': return chooseProject();
      case 'load': {
        const saved=store.load();
        watcher.sync(saved.sessions.map(s=>s.id));
        return saved;
      }
      case 'view': return watcher.view(args.ids);
      // Opens a folder in the file manager. The smoke test records the request instead of opening a window.
      case 'reveal': return reveal(args.path,[...store.roots(),path.join(home,'Worktrees')],
        smoke ? {open:async dir=>{(global.revealed ||= []).push(dir);return '';},show(dir){(global.revealed ||= []).push(dir);}} : shell);
      case 'store': {
        // Sessions that disappear from the stored list lose their checkpoint refs.
        const before=store.load().sessions, result=store.store(args.state);
        for (const old of before) if (!args.state.sessions.some(s=>s?.id===old.id))
          queued('checkpointClear',{project:old.base,session:old.id}).catch(()=>{});
        wired.changed();
        dress(args.state.layout?.theme);
        return result;
      }
      case 'start': case 'input': case 'resize': case 'terminate':
        if (op==='start') {
          store.directory(args.project);
          // What a plugin assistant runs comes from its validated manifest, never from the window.
          const custom=typeof args.agent==='string' && args.agent.includes(':');
          const plugin=custom ? plugins.launcher(args.agent) : undefined;
          if (custom && !plugin) throw Error('提供此助手的插件已停用或已卸载，无法启动。');
          args={...args,plugin};
          watcher.watch(args.id);
        }
        return sessions.call(op,args,(token,packet)=>{
          wired.output(args.id,packet);
          if (valid(event)) event.sender.send('packet',args.id,token,packet);
        });
      case 'list': case 'read': case 'save': case 'files': case 'status': case 'stage':
      case 'unstage': case 'diff': case 'commit': case 'worktree': case 'hunk':
      case 'trees': case 'treeStatus': case 'treeBranch': case 'treeRemove':
      case 'discard': case 'checkpoints': case 'checkpointFiles': case 'checkpointDiff':
      case 'checkpointPlan': case 'checkpointRestore': case 'checkpointClear':
        return queued(op,args);
      case 'languageStatus': return languages.status(store.directory(args.project));
      case 'languageEnable': {
        const base=store.directory(args.project), on=store.serve(base,args.on===true);
        if (!on) await languages.disable(base);
        return languages.status(base);
      }
      // The file must be a regular file inside the authorised directory; the server only ever sees that path.
      case 'languageTokens': case 'languageClose': case 'languageHover': case 'languageDefinition': {
        const root=store.directory(args.project), base=store.directory(args.base || args.project);
        const {file,stat}=await resolveFile(root,args.path,op==='languageClose');
        if (op==='languageClose') return languages.close({root,file});
        if (!stat?.isFile() || typeof args.language!=='string') throw Error('无效的文件。');
        const ask={root,base,file,language:args.language,mark:args.version};
        if (op==='languageTokens') return languages.tokens({...ask,text:args.text,name:args.path});
        if (op==='languageHover') return languages.hover({...ask,line:args.line,character:args.character});
        // A definition is only handed over as a path the window could open anyway: a regular file
        // under the project directory, reached without links. Anything else keeps just its name.
        const reply=await languages.definition({...ask,line:args.line,character:args.character});
        if (reply.targets) reply.targets=await Promise.all(reply.targets.map(async target=>{
          if (!target.path) return target;
          const inside=await resolveFile(root,target.path).then(found=>found.stat.isFile(),()=>false);
          return inside ? target : {outside:true,name:path.basename(target.path)};
        }));
        return reply;
      }
      // The window can only ask for a manual checkpoint; other reasons come from the main process.
      case 'checkpoint': return queued(op,{...args,reason:'manual'});
      default:
        if (wired.has(op)) return wired.handle(op,args);
        if (gitService.has(op)) return gitService.call(op,args);
        throw Error('不支持的操作。');
    }
  });
}

function menu() {
  const command=(label,key,action)=>({label, accelerator:'CmdOrCtrl+'+key, click:()=>{
    if (win && !win.isDestroyed()) {win.show();win.webContents.send('menu',action);}
  }});
  app.setAboutPanelOptions({applicationName:'AgentTerm',applicationVersion:app.getVersion(),
    copyright:'© 2026 AgentTerm contributors · Apache-2.0',
    credits:'Run coding agents side by side, reconnect to live shells, and review Git changes.\n并排运行编程助手、重连终端并审阅 Git 更改。'});
  const about={label:'About AgentTerm',click:()=>app.showAboutPanel()};
  const quit={label:'退出并保留后台会话', role:'quit'};
  // Undo, redo and select all go to the window as actions so that a click reaches the code
  // editor, which keeps its own history. The shortcut is shown but not registered: the key
  // itself still goes straight to whichever field has the keyboard.
  const edit=(label,key,action)=>({...command(label,key,action),registerAccelerator:false});
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{label:'AgentTerm',submenu:[about,{role:'hide'},quit]}] : []),
    {label:'会话',submenu:[command('打开项目…','O','open'),command('新建会话…','N','new'),
      command('重命名…','Shift+R','rename'),command('移除会话…','Shift+W','close'),{role:'close'},
      ...(mac ? [] : [about,quit])]},
    {label:'编辑',submenu:[edit('撤销','Z','undo'),edit('重做','Shift+Z','redo'),{type:'separator'},{role:'cut'},
      {role:'copy'},{role:'paste'},edit('全选','A','selectAll'),command('保存文件','S','save'),command('终端内查找','F','find')]},
    {label:'显示',submenu:[command('搜索会话','K','search'),command('项目侧栏','B','left'),
      command('工作面板','J','right'),command('并排显示','D','split'),command('项目文件','Shift+E','file'),
      command('审阅更改','Shift+G','review'),{role:'togglefullscreen'}]}
  ]));
}

async function launch() {
  store=new Store(home);
  sessions=new Sessions(store.secret);
  // Installed plugins. A change stops language servers that are no longer offered and tells the window to ask again.
  plugins=new Plugins({home,store});
  plugins.on('change',()=>{
    languages.prune().catch(()=>{});
    if (win && !win.isDestroyed()) win.webContents.send('plugins');
    dress();
  });
  watch();
  wired=wire({electron:require('electron'),home,store,plugins,sessions,watcher,queued,resolveFile,quiet:smoke,
    // Tests never reach the network: requests go to a table the test provides, or fail.
    ...(smoke ? {fetch:(...args)=>global.pluginFetch ? global.pluginFetch(...args) : Promise.reject(Error('offline in tests'))} : {}),
    window:()=>win && !win.isDestroyed() ? win : null,system:session.fromPartition('system-route')});
  // The window loads local files and plugin panels, and nothing from the network. Plugin panels run
  // in this session, so it is closed off the same way a plugin's host is: requests are cancelled, and
  // what bypasses them (WebRTC, DNS prefetch, preconnect) meets a proxy that is not there.
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_details,done)=>done({cancel:true}));
  await session.defaultSession.setProxy({mode:'fixed_servers',proxyRules:'http://127.0.0.1:1',proxyBypassRules:'<-loopback>'});
  session.defaultSession.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  installIPC();
  menu();
  dress(store.load().layout?.theme);
  // The toolbar doubles as the title bar: macOS keeps only the traffic lights, inset into it, and
  // Windows draws its window buttons over its right end. Linux keeps the native frame, in dark.
  const chrome=mac ? {titleBarStyle:'hiddenInset',trafficLightPosition:{x:17,y:17}} :
    process.platform==='win32' ? {titleBarStyle:'hidden',titleBarOverlay:{color:look.color,symbolColor:look.symbolColor,height:49}} : {};
  nativeTheme.themeSource=look.light ? 'light' : 'dark';
  win=new BrowserWindow({enableLargerThanScreen:smoke,title:'AgentTerm',width:1350,height:840,minWidth:890,minHeight:540,
    backgroundColor:look.background,show:false,...chrome,
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,
      nodeIntegration:false,webviewTag:false,webSecurity:true,backgroundThrottling:false}});
  const web=win.webContents;
  web.setWindowOpenHandler(()=>({action:'deny'}));
  web.on('will-navigate',event=>event.preventDefault());
  web.on('will-attach-webview',event=>event.preventDefault());
  wired.guard(web);
  web.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  web.on('render-process-gone',()=>{sessions.detach();if (!closing) win.loadFile(index);});
  // Tell the page where the system's window buttons sit, so the toolbar leaves room for them.
  // Website screenshots are taken without that gap: a capture shows the page, not the buttons.
  const inset=shots ? '' : mac ? 'inset-mac' : process.platform==='win32' ? 'inset-win' : '';
  const mark=(name,on)=>web.executeJavaScript(`document.documentElement.classList.toggle(${JSON.stringify(name)},${!!on})`).catch(()=>{});
  web.on('did-finish-load',()=>{ if (inset) mark(inset,true); mark('fullscreen',win.isFullScreen()); });
  win.on('enter-full-screen',()=>mark('fullscreen',true));
  win.on('leave-full-screen',()=>mark('fullscreen',false));
  win.on('focus',()=>watcher.look());
  win.on('close',event=>{
    if (closing) return;
    event.preventDefault();
    if (mac) win.hide(); else app.quit();
  });
  await win.loadFile(index);
  win.show();
  // Code plugins start once the window exists, so a failure can be shown.
  wired.settle();
  if (shots) {
    await require('../Tests/site-shots.cjs').run(win,store,sessions,shots);
    app.quit();
  } else if (smoke) {
    const {run}=require('../Tests/electron-smoke.cjs');
    await run(win,store,sessions);
    await require('../Tests/status-smoke.cjs').run(win,store,sessions);
    await require('../Tests/manage-smoke.cjs').run(win,store,sessions);
    await require('../Tests/git-smoke.cjs').run(win,store);
    await require('../Tests/plugins-smoke.cjs').run(win,store,sessions,plugins);
    await require('../Tests/plugins-code-smoke.cjs').run(win,store,plugins,wired);
    console.log('PASS Electron smoke');
    app.quit();
  }
}

// The scheme plugin pages are served from must be declared before the application is ready.
registerScheme();
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>{win?.show();win?.focus();});
  app.on('activate',()=>win?.show());
  let checking=false;
  app.on('before-quit',event=>{
    if (closing || !win || win.isDestroyed()) return;
    event.preventDefault();
    if (checking) return;
    checking=true;
    win.webContents.executeJavaScript('Boolean(window.agentTermHasDrafts?.())').catch(()=>true).then(async dirty=>{
      if (dirty && dialog.showMessageBoxSync(win,{type:'warning',message:'放弃未保存的编辑并退出？',
        detail:'终端将保留在后台。',buttons:['取消','放弃编辑并退出'],cancelId:0,defaultId:0})!==1) {
        checking=false;return;
      }
      closing=true;
      auto.close();
      gitService.close();
      wired.shutdown();
      await Promise.race([languages.shutdown(),new Promise(done=>setTimeout(done,3000))]);
      await disk;
      sessions.detach();
      watcher.close();
      store.close();
      app.quit();
    });
  });
  app.whenReady().then(launch).catch(error=>{
    console.error(error);
    if (!smoke) dialog.showErrorBox('AgentTerm',error.message);
    app.exit(1);
  });
}
