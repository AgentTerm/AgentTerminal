'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const windows = process.platform === 'win32';
function size({cols, rows}) {
  return [Math.max(2,Math.min(1000,Math.trunc(cols)||90)), Math.max(1,Math.min(500,Math.trunc(rows)||28))];
}

function environment() {
  const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'AgentTerm', AGENTTERM: '1' };
  for (const key of ['ELECTRON_RUN_AS_NODE','NODE_CHANNEL_FD','TMUX','TMUX_PANE','TERM_SESSION_ID','COLUMNS','LINES']) delete env[key];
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

function launch({agent, project, cols, rows}) {
  if (!['shell','claude','codex','gemini'].includes(agent)) throw Error('不支持的终端类型。');
  const env = environment();
  const shell = windows ? 'powershell.exe' : process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash';
  let file = shell, args = windows ? ['-NoLogo'] : ['-l','-i'];
  if (agent !== 'shell') {
    if (windows) {
      args = ['-NoLogo','-NoProfile','-Command',agent];
    } else {
      file = env.PATH.split(':').map(p=>path.join(p,agent)).find(candidate=>{
        try { fs.accessSync(candidate,fs.constants.X_OK); return fs.statSync(candidate).isFile(); }
        catch { return false; }
      });
      if (!file) throw Error('未找到 ' + agent + ' CLI，请先安装并配置 PATH。');
      args = [];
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
module.exports = { launch, size, stop };
