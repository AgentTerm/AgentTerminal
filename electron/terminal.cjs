'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const windows = process.platform === 'win32';
function size({cols, rows}) {
  return [Math.max(2,Math.min(1000,Math.trunc(cols)||90)), Math.max(1,Math.min(500,Math.trunc(rows)||28))];
}

function environment(link) {
  const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'AgentTerm', AGENTTERM: '1' };
  for (const key of ['ELECTRON_RUN_AS_NODE','NODE_CHANNEL_FD','TMUX','TMUX_PANE','TERM_SESSION_ID','COLUMNS','LINES',
    'AGENTTERM_STATUS_SOCKET','AGENTTERM_STATUS_KEY','AGENTTERM_SHELL_NONCE','AGENTTERM_SHELL_LOGIN',
    'AGENTTERM_USER_ZDOTDIR']) delete env[key];
  // Only this session's hooks can report its state: the socket and key never leave this PTY's environment.
  if (link) { env.AGENTTERM_STATUS_SOCKET = link.endpoint; env.AGENTTERM_STATUS_KEY = link.key; }
  if (!windows) {
    const home = os.homedir();
    const bins = (env.PATH || '').split(':').filter(p => path.isAbsolute(p));
    bins.push(home+'/.local/bin','/opt/homebrew/bin','/usr/local/bin',home+'/.npm-global/bin',
      home+'/Library/pnpm',home+'/.volta/bin',home+'/.bun/bin',home+'/bin');
    const versions = path.join(env.NVM_DIR || home+'/.nvm','versions/node');
    if (path.isAbsolute(versions) && fs.existsSync(versions)) {
      const names = fs.readdirSync(versions).filter(n => /^v\d/.test(n));
      for (const name of names.sort((a,b)=>b.localeCompare(a,'en',{numeric:true})))
        bins.push(path.join(versions, name, 'bin'));
    }
    env.PATH = [...new Set([...bins,'/usr/bin','/bin','/usr/sbin','/sbin'])].join(':');
    env.LANG ||= 'en_US.UTF-8';
  }
  return env;
}

// Command markers for plain shell sessions (OSC 133, OSC 633;E and OSC 7). The scripts ship
// with the app and are loaded through the environment and arguments of this one process:
// no startup file of the user is created or changed. zsh reads our ZDOTDIR, whose files hand
// over to the user's own in the normal order; bash reads ours with --rcfile, which then reads
// the login files itself. AGENTTERM_SHELL_INTEGRATION=0 turns all of this off.
const scripts = path.join(__dirname,'shell');
function integrate(file,env,nonce) {
  const plain = ['-l','-i'], name = path.basename(file);
  if (windows || typeof nonce!=='string' || !/^[a-f0-9]{16,64}$/.test(nonce)) return plain;
  if (/^(0|off|false|no)$/i.test(env.AGENTTERM_SHELL_INTEGRATION || '')) return plain;
  const readable = item=>{ try { fs.accessSync(path.join(scripts,item),fs.constants.R_OK); return true; } catch { return false; } };
  if (name==='zsh' && ['agentterm.zsh','zsh/.zshenv','zsh/.zprofile','zsh/.zshrc','zsh/.zlogin'].every(readable)) {
    const own = path.join(scripts,'zsh');
    if (env.ZDOTDIR!=null && path.resolve(env.ZDOTDIR)!==own) env.AGENTTERM_USER_ZDOTDIR = env.ZDOTDIR;
    env.ZDOTDIR = own;
    env.AGENTTERM_SHELL_NONCE = nonce;
    return plain;
  }
  if (name==='bash' && readable('agentterm.bash')) {
    env.AGENTTERM_SHELL_NONCE = nonce;
    env.AGENTTERM_SHELL_LOGIN = '1';
    return ['--rcfile',path.join(scripts,'agentterm.bash'),'-i'];
  }
  return plain;
}

// Session-scoped status reporting. Everything is passed on the command line or
// in the PTY environment: no assistant configuration file, global or in the
// project, is created or changed. Hooks only report; see hook.cjs.
const quote = text=>"'"+String(text).replace(/'/g,"'\\''")+"'";
const hook = event=>'ELECTRON_RUN_AS_NODE=1 '+quote(process.execPath)+' '+quote(path.join(__dirname,'hook.cjs'))+' '+event;
function probe(file,args,options) {
  try { return execFileSync(file,args,{...options,encoding:'utf8',timeout:4000,stdio:['ignore','pipe','ignore']}); }
  catch { return null; }
}
function reporting(agent,file,options) {
  if (agent==='claude') {
    // Claude Code merges `--settings` into this session only. Newer hook events are added by version.
    const found=/(\d+)\.(\d+)\.(\d+)/.exec(probe(file,['--version'],options) || '');
    if (!found) return [];
    const version=found.slice(1).map(Number);
    const since=(...wanted)=>{
      for (let i=0;i<3;i++) if (version[i]!==wanted[i]) return version[i]>wanted[i];
      return true;
    };
    if (!since(2,0,0)) return [];
    const events={SessionStart:'session',UserPromptSubmit:'prompt',Notification:'notification',Stop:'stop'};
    if (since(2,1,0)) events.PermissionRequest='permission';
    if (since(2,1,78)) events.StopFailure='failure';
    if (since(2,1,335)) events.Interrupt='interrupt';
    const hooks={};
    for (const [name,event] of Object.entries(events)) hooks[name]=[{hooks:[{type:'command',command:hook(event),timeout:5}]}];
    return ['--settings',JSON.stringify({hooks})];
  }
  if (agent==='codex') {
    // Codex has no trust-free session hooks, so ask its TUI for OSC 9 notifications instead.
    const flags=['-c','tui.notifications=true','-c','tui.notification_method="osc9"','-c','tui.notification_condition="always"'];
    // Experimental: session hooks via -c. Codex skips them until the user trusts them in /hooks.
    if (process.env.AGENTTERM_CODEX_HOOKS==='1') {
      for (const [name,event] of Object.entries({SessionStart:'session',UserPromptSubmit:'prompt',PermissionRequest:'permission',Stop:'stop'}))
        flags.push('-c','hooks.'+name+'=[{hooks=[{type="command",command='+JSON.stringify(hook(event))+',timeout=5}]}]');
    }
    // An unknown -c key is a startup error in Codex, so check that this version accepts them.
    return probe(file,[...flags,'features','list'],options)==null ? [] : flags;
  }
  return [];
}

// Executable names per assistant, in order of preference. Grok Build was the Cursor CLI,
// and installs from before the rename only provide `cursor-agent`.
const commands = {claude:['claude'], codex:['codex'], gemini:['gemini'], grok:['grok','cursor-agent']};

// An assistant contributed by a plugin is named `<plugin id>:<contribution id>`. The main process
// resolves the name to {commands, args} from the validated manifest; the shape is checked again
// here because this runs in the detached worker. Names are looked up in PATH, never taken as paths.
function custom(agent, plugin) {
  if (typeof agent !== 'string' || !/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}:[a-z0-9][a-z0-9-]{0,39}$/.test(agent)) return null;
  const {commands: names, args = []} = plugin && typeof plugin === 'object' ? plugin : {};
  if (!Array.isArray(names) || !names.length || names.length > 4 || !names.every(name=>typeof name==='string' && /^[A-Za-z0-9._-]{1,64}$/.test(name) && !/^\.+$/.test(name)) ||
      !Array.isArray(args) || args.length > 16 || !args.every(arg=>typeof arg==='string' && arg.length<=200 && !/[\u0000-\u001f\u007f\u2028\u2029]/.test(arg)))
    throw Error('插件助手的启动信息无效。');
  return {names:[...names], args:[...args]};
}

// `marks` is the per-session secret that lets a shell session report its command lines.
function launch({agent, project, cols, rows, plugin}, link, marks) {
  const extra = agent !== 'shell' && !Object.hasOwn(commands, agent) ? custom(agent, plugin) : null;
  if (agent !== 'shell' && !Object.hasOwn(commands, agent) && !extra) throw Error('不支持的终端类型。');
  const names = extra ? extra.names : commands[agent];
  const env = environment(link);
  const shell = windows ? 'powershell.exe' : process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash';
  let file = shell, args = windows ? ['-NoLogo'] : integrate(shell,env,agent==='shell' ? marks : undefined);
  if (agent !== 'shell') {
    if (windows) {
      // PowerShell single quotes take text literally; a quote inside is doubled. It also reads the
      // typographic quotes U+2018 to U+201B as single quotes, so those are doubled too.
      const literal = text=>"'"+text.replace(/['\u2018-\u201b]/g,"$&$&")+"'";
      args = ['-NoLogo','-NoProfile','-Command',extra ? '& '+[names[0],...extra.args].map(literal).join(' ') : names[0]];
    } else {
      file = names.flatMap(name=>env.PATH.split(':').map(p=>path.join(p,name))).find(candidate=>{
        try { fs.accessSync(candidate,fs.constants.X_OK); return fs.statSync(candidate).isFile(); }
        catch { return false; }
      });
      if (!file) throw Error('未找到 ' + names.join(' 或 ') + ' CLI，请先安装并配置 PATH。');
      // Plugin assistants get their declared arguments and nothing else: they do not report state.
      args = extra ? extra.args : link ? reporting(agent,file,{cwd:project,env}) : [];
    }
  }
  const [width,height] = size({cols,rows});
  return require('node-pty').spawn(file,args,{name:env.TERM,cwd:project,env,cols:width,rows:height,
    encoding:windows ? 'utf8' : null});
}

// Inspect only this terminal's process tree, including foreground job groups
// that may outlive the shell when SIGHUP is ignored.
function children(pid) {
  if (windows) return [];
  const found = [];
  try {
    const output = execFileSync('/bin/ps',['-A','-o','pid=,ppid=,pgid=,lstart='],{encoding:'utf8'});
    const rows = output.trim().split('\n').map(line=>line.trim().split(/\s+/));
    const seen = new Set([pid]);
    for (const parent of seen) for (const [id,ppid,group,...start] of rows) {
      if (Number(ppid) === parent && !seen.has(Number(id))) {
        seen.add(Number(id));
        found.push({pid:Number(id),identity:[group,...start].join(' ')});
      }
    }
  } catch { /* Restricted environments may not expose the process list. */ }
  return found;
}

function stop(terminal,done) {
  const jobs = children(terminal.pid);
  let exited = false;
  terminal.onExit(()=>{ exited = true; });
  terminal.kill();
  setTimeout(()=>{
    if (!windows && !exited) {
      try { process.kill(terminal.pid,'SIGKILL'); } catch {}
    }
    for (const job of jobs) {
      try {
        const current = execFileSync('/bin/ps',['-p',String(job.pid),'-o','pgid=,lstart='],{encoding:'utf8'});
        if (current.trim().split(/\s+/).join(' ') === job.identity) process.kill(job.pid,'SIGKILL');
      } catch {}
    }
    done();
  },450);
}
module.exports = { commands, custom, environment, integrate, launch, reporting, size, stop };
