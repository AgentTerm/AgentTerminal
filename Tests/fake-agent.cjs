'use strict';
// A stand-in for an assistant CLI. It never contacts a model or an account.
// Installed under the name `claude` or `codex` in a temporary PATH directory, it
// answers the launcher's probes, then runs the hooks it was given the way Claude
// Code does: each hook command through /bin/sh with the hook JSON on stdin.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const install = (dir,name)=>{
  const file=path.join(dir,name);
  fs.writeFileSync(file,'#!/bin/sh\nELECTRON_RUN_AS_NODE=1 FAKE_AGENT_NAME='+name+' exec "'+process.execPath+'" "'+__filename+'" "$@"\n',{mode:0o755});
  return file;
};
if (require.main!==module) { module.exports={install}; return; }

// Like a real assistant, do not hand Electron's Node switch down to the hooks.
delete process.env.ELECTRON_RUN_AS_NODE;
const args=process.argv.slice(2), name=process.env.FAKE_AGENT_NAME;
if (args.includes('--version')) { console.log((process.env.FAKE_AGENT_VERSION || '2.1.357')+' (Claude Code)'); process.exit(0); }
if (args.slice(-2).join(' ')==='features list') process.exit(process.env.FAKE_AGENT_REJECT ? 1 : 0);

let hooks={};
const at=args.indexOf('--settings');
if (at>=0) hooks=JSON.parse(args[at+1]).hooks;
console.log('FAKE '+name+' ARGS '+JSON.stringify(args.filter(a=>!a.startsWith('{'))));

const common={session_id:'0f6c1f0e-fake',transcript_path:'/nonexistent/transcript.jsonl',cwd:process.cwd(),permission_mode:'default'};
function fire(event,input) {
  for (const group of hooks[event] || []) for (const hook of group.hooks) {
    const result=spawnSync('/bin/sh',['-c',hook.command],{input,env:process.env,timeout:hook.timeout*1000,maxBuffer:1<<20});
    console.log('HOOK '+event+' status='+result.status+' stdout='+result.stdout.length+' stderr='+result.stderr.length);
  }
  if (!hooks[event]) console.log('HOOK '+event+' unconfigured');
}
function run(line) {
  const [command,event,...rest]=line.trim().split(' ');
  if (command==='fire') fire(event,JSON.stringify({...common,hook_event_name:event,...JSON.parse(rest.join(' ') || '{}')}));
  else if (command==='huge') fire(event,JSON.stringify({...common,hook_event_name:event,tool_name:'Write',tool_input:{content:'x'.repeat(3<<20)}}));
  else if (command==='garbage') fire(event,'\x00\xff{"tool_name":"Bash"'.repeat(50));
  else if (command==='env') console.log('ENV '+['AGENTTERM','TERM_PROGRAM'].map(k=>k+'='+process.env[k]).join(' ')+
    ' socket='+Boolean(process.env.AGENTTERM_STATUS_SOCKET)+' key='+(process.env.AGENTTERM_STATUS_KEY || '').length);
  else if (command==='osc') process.stdout.write({progress:'\x1b]9;4;1;50\x07',title:'\x1b]0;window title\x07\x1b]2;x\x1b\\',
    notify:'\x1b]9;Turn complete\x07',split:'\x1b]777;notify;Codex;done\x1b\\',bell:'\x07'}[event] || '');
  else if (command==='exit') process.exit(Number(event) || 0);
  if (command) console.log('DONE '+command+' '+(event || ''));
}

fire('SessionStart',JSON.stringify({...common,hook_event_name:'SessionStart',source:'startup',model:'fake'}));
for (const line of (process.env.FAKE_AGENT_AUTO || '').split(';')) run(line);
let pending='';
process.stdin.on('data',chunk=>{
  pending+=chunk;
  let end;
  while ((end=pending.indexOf('\n'))>=0) { run(pending.slice(0,end)); pending=pending.slice(end+1); }
});
process.stdin.on('end',()=>process.exit(0));
