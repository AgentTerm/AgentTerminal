'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const allowed = new Set(['openProject','load','store','list','read','save','files','status','diff','stage',
  'unstage','commit','worktree','start','input','resize','terminate','view',
  'hunk','trees','treeStatus','treeBranch','treeRemove','reveal','discard','checkpoint','checkpoints',
  'checkpointFiles','checkpointDiff','checkpointPlan','checkpointRestore','checkpointClear',
  // electron/git.cjs: branches, history and sync
  'gitSummary','gitBranches','gitLog','gitShow','gitShowDiff','gitPreflight','gitCheckout','gitBranchCreate',
  'gitBranchRename','gitBranchDelete','gitUpstream','gitCommit','gitReset','gitAbort','gitRevert','gitCherryPick',
  'gitFetch','gitPull','gitPush','gitCancel','gitProgress',
  // electron/lsp.cjs: highlighting, diagnostics, hover and definitions from local language servers
  'languageStatus','languageEnable','languageTokens','languageClose','languageHover','languageDefinition',
  // electron/plugins: installed plugins, the index and code plugins
  'pluginList','pluginIndex','pluginPrepare','pluginCommit','pluginCancel','pluginEnable','pluginRemove',
  'pluginUpdates','pluginCommand','pluginPanelPost','pluginOnline','pluginLocal','pluginDetails','pluginOpen','pluginTranslate','pluginGuide']);


// Never expose Electron events, generic IPC channels, paths or shell execution.
contextBridge.exposeInMainWorld('desktop',{
  invoke: (op,args={})=>{
    if (!allowed.has(op)) throw Error('不支持的操作。');
    return ipcRenderer.invoke('workspace',op,args);
  },
  onMenu: callback=>ipcRenderer.on('menu',(_event,action)=>callback(action)),
  onStatus: callback=>ipcRenderer.on('status',(_event,id,status)=>callback(id,status)),
  onLanguage: callback=>ipcRenderer.on('language',(_event,root)=>callback(root)),
  onDiagnostics: callback=>ipcRenderer.on('diagnostics',(_event,payload)=>callback(payload)),
  onPlugins: callback=>ipcRenderer.on('plugins',()=>callback()),
  onPluginPanel: callback=>ipcRenderer.on('pluginPanel',(_event,message)=>callback(message)),
  onPluginNavigate: callback=>ipcRenderer.on('pluginNavigate',(_event,message)=>callback(message)),
  onPacket: callback=>ipcRenderer.on('packet',async (_event,id,token,packet)=>{
    try { await callback(token,packet); }
    finally { if (packet.data || packet.replay) ipcRenderer.send('ack',id,token); }
  })
});
