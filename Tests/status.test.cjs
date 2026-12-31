// Assistant state: parser, state machine, hook channel and UI. The end-to-end
// tests drive Tests/fake-agent.cjs through a real detached worker and PTY; no
// real assistant, account or user data directory is touched.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const net=require('node:net');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {randomBytes,randomUUID}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const {monitor,need,scanner,Watcher}=require('../electron/status.cjs');
const {reporting}=require('../electron/terminal.cjs');
const {address}=require('../electron/protocol.cjs');
const {Sessions}=require('../electron/sessions.cjs');
const {install}=require('./fake-agent.cjs');

const posix={skip:process.platform==='win32'};
const hookFile=path.join(__dirname,'../electron/hook.cjs');
async function waitFor(check,label) {
  for (let i=0;i<400;i++) { if (await check()) return; await delay(25); }
  throw Error('Timed out: '+label);
}
const b64=text=>Buffer.from(text).toString('base64');

test('notification scanner: OSC 9/777/99 and bell only, across chunk boundaries',()=>{
  let count=0;
  const scan=scanner(()=>count++);
  const feed=(...parts)=>{ count=0; for (const part of parts) scan(Buffer.from(part,'latin1')); return count; };
  assert.equal(feed('plain 中文 text'),0);
  assert.equal(feed('\x1b]0;title with bell terminator\x07'),0,'the OSC terminator is not a bell');
  assert.equal(feed('\x1b]9;4;1;50\x07'),0,'OSC 9;4 is a progress report');
  assert.equal(feed('\x1b]9;done\x07'),1);
  assert.equal(feed('\x1b]9;done\x1b\\'),1);
  assert.equal(feed('\x1b',']7','77;notify;T;B\x1b','\\'),1);
  assert.equal(feed('\x1b]99;i=1;hello\x1b\\'),1);
  assert.equal(feed('\x1b]8;;https://x\x07link\x1b]8;;\x07'),0);
  assert.equal(feed('\x1bPtmux;\x07payload\x1b\\'),0,'a bell inside a DCS string is data');
  assert.equal(feed('a\x07b'),1);
  assert.equal(feed('\x1b]9;'+'x'.repeat(100000)+'\x07'),1,'long payloads are not buffered');
});

test('state machine: hook events, typed answers and the fallback',()=>{
  const m=monitor('app-key');
  assert.equal(m.open('claude'),undefined,'no side socket, no hook link');
  const s=m.state, at=()=>[s.state,s.unread,s.tool];
  m.report({event:'session',source:'startup'});
  assert.deepEqual(at(),['input',false,'']);
  m.output(Buffer.from('\x07'));
  assert.equal(s.state,'input','hooks outrank the bell once they have reported');
  m.report({event:'prompt'});
  m.report({event:'session',source:'compact'});
  assert.equal(s.state,'working');
  m.report({event:'permission',tool:'Bash'});
  assert.deepEqual(at(),['approval',false,'Bash']);
  assert.equal(need(s),'approval');
  m.report({event:'notification',type:'permission_prompt'});
  assert.deepEqual(at(),['approval',false,'Bash']);
  m.input(b64('\x1b[B'));
  assert.equal(s.state,'approval','arrow keys only move the selection');
  m.input(b64('2'));
  assert.equal(s.state,'working');
  m.report({event:'permission',tool:'<img src=x>'});
  assert.deepEqual(at(),['approval',false,'']);
  m.input(b64('\x1b'));
  assert.equal(s.state,'input','Escape declines and returns to the prompt');
  m.report({event:'prompt'});
  m.report({event:'notification'});
  assert.equal(s.state,'approval','an untyped notification while working is a prompt');
  m.input(b64('\r'));
  m.report({event:'stop'});
  assert.deepEqual([...at(),s.turn,need(s)],['input',true,'',1,'done']);
  m.report({event:'notification',type:'idle_prompt'});
  assert.equal(s.turn,1);
  m.seen(0);
  assert.equal(s.unread,true,'only the turn that was shown is marked seen');
  m.seen(1);
  assert.equal(need(s),'');
  m.report({event:'prompt'});
  m.report({event:'notification',type:'elicitation_dialog'});
  assert.deepEqual([s.state,s.unread,s.turn],['input',true,2]);
  m.report({event:'prompt'});
  m.report({event:'interrupt'});
  assert.deepEqual([s.state,s.unread],['input',false]);
  m.report({event:'prompt'});
  m.report({event:'failure'});
  assert.equal(need(s),'done');
  for (const bad of [{event:'__proto__'},{event:'terminate'},{},{event:['stop']}]) m.report(bad);
  assert.equal(s.state,'input');

  const f=monitor('app-key');
  f.open('codex');
  f.input(b64('\r'));
  assert.equal(f.state.state,'','typing before any signal says nothing');
  f.output(Buffer.from('\x1b]9;Turn complete\x07'));
  assert.deepEqual([f.state.state,f.state.unread,f.state.source,need(f.state)],['attention',true,'osc','attention']);
  f.input(b64('next prompt\r'));
  assert.deepEqual([f.state.state,f.state.unread],['working',false]);

  const shell=monitor('app-key');
  shell.open('shell');
  shell.output(Buffer.from('\x07\x1b]9;x\x07'));
  assert.equal(shell.state.state,'','shell sessions keep process-only semantics');
});

test('launch flags: versioned Claude hooks, probed Codex overrides',posix,t=>{
  const bin=fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-flags-'));
  t.after(()=>fs.rmSync(bin,{recursive:true,force:true}));
  const claude=install(bin,'claude'), codex=install(bin,'codex');
  const events=version=>{
    const flags=reporting('claude',claude,{env:{...process.env,FAKE_AGENT_VERSION:version}});
    if (!flags.length) return [];
    assert.equal(flags[0],'--settings');
    const settings=JSON.parse(flags[1]);
    assert.deepEqual(Object.keys(settings),['hooks'],'nothing but hooks is injected');
    for (const [group] of Object.values(settings.hooks)) {
      assert.equal(group.matcher,undefined);
      assert.match(group.hooks[0].command,/^ELECTRON_RUN_AS_NODE=1 '[^']+' '[^']+hook\.cjs' [a-z]+$/);
      assert.equal(group.hooks[0].timeout,5);
    }
    return Object.keys(settings.hooks);
  };
  assert.deepEqual(events('1.0.120'),[]);
  assert.deepEqual(events('2.0.30'),['SessionStart','UserPromptSubmit','Notification','Stop']);
  assert.deepEqual(events('2.1.334'),['SessionStart','UserPromptSubmit','Notification','Stop','PermissionRequest','StopFailure']);
  assert.ok(events('2.1.357').includes('Interrupt'));
  assert.deepEqual(reporting('claude',path.join(bin,'missing'),{}),[]);
  const flags=reporting('codex',codex,{env:process.env});
  assert.ok(flags.includes('tui.notification_method="osc9"'));
  assert.ok(!flags.some(flag=>flag.startsWith('hooks.') || flag.startsWith('notify')),'Codex hooks stay opt-in');
  assert.deepEqual(reporting('codex',codex,{env:{...process.env,FAKE_AGENT_REJECT:'1'}}),[],'unsupported overrides are dropped');
  assert.deepEqual(reporting('gemini',codex,{}),[]);
});

test('hook client is silent and harmless without a reachable session',posix,()=>{
  const run=(env,input='{}')=>spawnSync(process.execPath,[hookFile,'stop'],{input,encoding:'utf8',timeout:5000,
    env:{PATH:process.env.PATH,...env}});
  const started=Date.now();
  for (const env of [{},{AGENTTERM_STATUS_SOCKET:'/nonexistent/agentterm.sock',AGENTTERM_STATUS_KEY:'k'}]) {
    const result=run(env,'not json');
    assert.deepEqual([result.status,result.stdout,result.stderr],[0,'','']);
  }
  assert.ok(Date.now()-started<3000);
});

// One real worker per session, fake assistants on a temporary PATH.
function harness(t) {
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-status-')));
  const bin=path.join(root,'bin'), project=path.join(root,'project');
  fs.mkdirSync(bin); fs.mkdirSync(project);
  fs.writeFileSync(path.join(project,'file.txt'),'kept');
  install(bin,'claude'); install(bin,'codex');
  const oldPath=process.env.PATH;
  process.env.PATH=bin+':'+oldPath;
  const secret=randomBytes(32).toString('hex');
  const sessions=new Sessions(secret), ids=[], watchers=[];
  t.after(async()=>{
    process.env.PATH=oldPath;
    for (const watcher of watchers) watcher.close();
    for (const id of ids) await sessions.call('terminate',{id}).catch(()=>{});
    sessions.detach();
    fs.rmSync(path.dirname(address(secret,randomUUID()).endpoint),{recursive:true,force:true});
    fs.rmSync(root,{recursive:true,force:true});
  });
  function watcher(options={}) {
    const seen=new Map(), log=[], alerts=[];
    const w=new Watcher(secret,{gap:0,cooldown:0,focused:()=>w.isFocused,alert:a=>alerts.push({...a,at:Date.now()}),
      emit:(id,status)=>{ log.push(status && {...status}); if (status) seen.set(id,{...status}); else seen.delete(id); },...options});
    w.isFocused=false;
    watchers.push(w);
    return Object.assign(w,{seen,log,alerts});
  }
  async function open(agent) {
    const id=randomUUID(), token=randomUUID();
    let text='';
    ids.push(id);
    await sessions.call('start',{id,token,project,agent,cols:100,rows:30},(_token,packet)=>{
      if (packet.data || packet.replay) { text+=Buffer.from(packet.data || packet.replay,'base64'); sessions.ack(id,token); }
    });
    const type=data=>sessions.call('input',{id,token,data:b64(data)});
    return {id,type,text:()=>text,
      async command(line) {
        const before=text.split('DONE '+line.split(' ').slice(0,2).join(' ')).length;
        await type(line+'\r');
        await waitFor(()=>text.split('DONE '+line.split(' ').slice(0,2).join(' ')).length>before,'fake agent: '+line);
      }};
  }
  return {secret,project,sessions,watcher,open};
}

test('end to end: hooks from a fake Claude drive the state, across an app restart',posix,async t=>{
  const h=harness(t), w=h.watcher();
  const claude=await h.open('claude'), id=claude.id;
  const state=()=>w.seen.get(id) || {};
  w.watch(id);
  await waitFor(()=>state().state==='input','SessionStart hook');
  assert.deepEqual([state().agent,state().source,state().unread],['claude','hook',false]);
  await claude.command('env');
  assert.match(claude.text(),/ENV AGENTTERM=1 TERM_PROGRAM=AgentTerm socket=true key=64/);
  assert.match(claude.text(),/FAKE claude ARGS \["--settings"\]/);

  await claude.command('fire UserPromptSubmit {"prompt":"SECRET-PROMPT please rm -rf"}');
  await waitFor(()=>state().state==='working','UserPromptSubmit');
  await claude.command('fire PermissionRequest {"tool_name":"Bash","tool_input":{"command":"SECRET-COMMAND"}}');
  await waitFor(()=>state().state==='approval','PermissionRequest');
  assert.equal(state().tool,'Bash');
  await waitFor(()=>w.alerts.length===1,'approval alert');
  assert.deepEqual([w.alerts[0].id,w.alerts[0].kind],[id,'approval']);
  await claude.type('1');
  await waitFor(()=>state().state==='working','typed approval');
  await claude.type('\x15');
  await claude.command('fire Notification {"notification_type":"permission_prompt","message":"SECRET-MESSAGE"}');
  await waitFor(()=>state().state==='approval','Notification');
  await claude.command('fire Stop {"stop_hook_active":false,"last_assistant_message":"SECRET-ANSWER"}');
  await waitFor(()=>state().state==='input' && state().unread,'Stop');
  await waitFor(()=>w.alerts.at(-1).kind==='done','completion alert');
  const turn=state().turn;

  // Quit the app: both the terminal link and the watcher go away, the worker stays.
  h.sessions.detach();
  w.close();
  const again=h.watcher();
  again.sync([id]);
  await waitFor(()=>again.seen.has(id),'snapshot after restart');
  assert.deepEqual([again.seen.get(id).state,again.seen.get(id).unread,again.seen.get(id).turn],['input',true,turn]);
  await delay(80);
  assert.deepEqual(again.alerts,[],'a restored state is not announced again');
  again.isFocused=true;
  again.view([id]);
  await waitFor(()=>again.seen.get(id).unread===false,'viewing clears unread');
  again.close();
  const third=h.watcher();
  third.sync([id]);
  await waitFor(()=>third.seen.has(id),'second restart');
  assert.equal(third.seen.get(id).unread,false,'seen is remembered by the worker');

  // Hook exit codes and output are what the assistant acts on: always 0 and empty.
  const text=claude.text();
  const results=text.match(/HOOK \w+ status=\S+ stdout=\d+ stderr=\d+/g);
  assert.equal(results.length,5);
  for (const line of results) assert.match(line,/status=0 stdout=0 stderr=0$/);
  const reported=JSON.stringify([w.log,again.log,third.log]);
  assert.ok(!reported.includes('SECRET'),'no prompt, command or message leaves the hook');
  assert.deepEqual(fs.readdirSync(h.project),['file.txt'],'nothing is written to the project');
});

test('end to end: forged keys, malformed and oversized input',posix,async t=>{
  const h=harness(t), w=h.watcher();
  const claude=await h.open('claude'), id=claude.id;
  const state=()=>w.seen.get(id) || {};
  w.watch(id);
  await waitFor(()=>state().state==='input','SessionStart hook');
  const {key,endpoint}=w.side(id);
  const before=w.log.length;
  const raw=payload=>new Promise(resolve=>{
    const socket=net.createConnection(endpoint,()=>socket.write(payload));
    let reply='';
    socket.on('data',chunk=>reply+=chunk);
    socket.on('error',()=>{});
    socket.on('close',()=>resolve(reply));
    setTimeout(()=>socket.destroy(),4000).unref();
  });
  const line=object=>JSON.stringify(object)+'\n';
  assert.equal(await raw(line({op:'event',key:'0'.repeat(64),event:'stop'})),'');
  assert.equal(await raw(line({op:'event',key,event:'stop'})),'','the app key cannot be used to report events');
  assert.equal(await raw(line({op:'event',event:'stop'})),'');
  assert.equal(await raw(line({op:'watch',key:'wrong'})),'');
  assert.equal(await raw(line(['stop'])),'');
  assert.equal(await raw('{"op":"event","key":'),'','an unfinished line times out');
  assert.equal(await raw('x'.repeat(20000)),'');
  assert.equal(await raw(line({op:'event',key,event:'stop',pad:'x'.repeat(8000)})),'');
  const forged=spawnSync(process.execPath,[hookFile,'stop'],{input:'{}',encoding:'utf8',
    env:{PATH:process.env.PATH,AGENTTERM_STATUS_SOCKET:endpoint,AGENTTERM_STATUS_KEY:'f'.repeat(64)}});
  assert.deepEqual([forged.status,forged.stdout,forged.stderr],[0,'','']);
  await delay(100);
  assert.equal(w.log.length,before,'rejected reports change nothing');
  assert.equal(state().state,'input');

  await claude.command('fire UserPromptSubmit {}');
  await waitFor(()=>state().state==='working','UserPromptSubmit');
  await claude.command('huge PermissionRequest');
  await waitFor(()=>state().state==='approval','oversized hook input still reports the event');
  assert.equal(state().tool,'','details from oversized input are dropped');
  await claude.command('fire UserPromptSubmit {}');
  await claude.command('garbage Stop');
  await waitFor(()=>state().state==='input' && state().unread,'malformed hook input still reports the event');
  await claude.command('fire UserPromptSubmit {}');
  await claude.command('fire PermissionRequest {"tool_name":"<script>alert(1)</script>"}');
  await waitFor(()=>state().state==='approval','hostile tool name');
  assert.equal(state().tool,'');
  await claude.command('fire Notification {"notification_type":{"$":"permission_prompt"}}');
  assert.equal(state().state,'approval');
  for (const result of claude.text().match(/HOOK \w+ status=\S+ stdout=\d+ stderr=\d+/g))
    assert.match(result,/status=0 stdout=0 stderr=0$/);

  await claude.type('exit 0\r');
  await waitFor(()=>!w.seen.has(id),'exit clears the state');
  assert.equal(w.log.at(-1),null);
});

test('end to end: fallback for an assistant without hooks, and alert throttling',posix,async t=>{
  const h=harness(t), w=h.watcher({gap:150});
  const codex=await h.open('codex'), claude=await h.open('claude');
  const state=id=>w.seen.get(id) || {};
  w.watch(codex.id); w.watch(claude.id);
  await waitFor(()=>state(claude.id).state==='input' && w.seen.has(codex.id),'both sessions watched');
  assert.match(codex.text(),/FAKE codex ARGS \["-c","tui\.notifications=true","-c","tui\.notification_method=\\"osc9\\"","-c","tui\.notification_condition=\\"always\\""\]/);
  await codex.command('env');
  assert.match(codex.text(),/socket=true/);
  await codex.command('osc progress');
  await codex.command('osc title');
  assert.equal(state(codex.id).state,'','progress and titles are not notifications');

  // Two sessions need the user within one throttle window: one combined alert.
  await claude.command('fire UserPromptSubmit {}');
  await waitFor(()=>state(claude.id).state==='working','UserPromptSubmit');
  await Promise.all([codex.command('osc notify'),claude.command('fire Stop {}')]);
  await waitFor(()=>state(codex.id).state==='attention' && state(claude.id).unread,'both need attention');
  assert.equal(state(codex.id).source,'osc');
  await waitFor(()=>w.alerts.reduce((sum,a)=>sum+(a.count || 1),0)===2,'both announced');
  await delay(400);
  // Either one combined alert, or two that are at least the throttle gap apart.
  if (w.alerts.length===1) assert.deepEqual([w.alerts[0].kind,w.alerts[0].count],['many',2]);
  else assert.ok(w.alerts.length===2 && w.alerts[1].at-w.alerts[0].at>=140,'alerts are spaced out');
  const announced=w.alerts.length;

  // What is on screen in a focused window is neither announced nor left unread.
  w.isFocused=true;
  w.view([claude.id]);
  await waitFor(()=>state(claude.id).unread===false,'visible session is seen');
  await claude.command('fire UserPromptSubmit {}');
  await claude.command('fire Stop {}');
  await waitFor(()=>state(claude.id).state==='input','Stop while visible');
  await delay(250);
  assert.equal(state(claude.id).unread,false);
  assert.equal(w.alerts.length,announced);
  await codex.command('osc title');
  await waitFor(()=>state(codex.id).state==='working','Return after a notification means the user answered');
  await codex.command('osc bell');
  await waitFor(()=>w.alerts.length===announced+1,'bell alert');
  assert.deepEqual([w.alerts.at(-1).id,w.alerts.at(-1).kind],[codex.id,'attention']);
});

// The workbench with a DOM/IPC double, as in Tests/Web.cjs.
async function workbench(saved) {
  const calls=[], elements=new Map();
  const node=id=>{
    if (elements.has(id)) return elements.get(id);
    const el={id,hidden:false,innerHTML:'',dataset:{},textContent:'',value:'',classList:{toggle(){}},style:{setProperty(){}},
      clientWidth:1100,isConnected:true,append(){},remove(){},addEventListener(){},
      querySelector:s=>node('selector:'+s),querySelectorAll(){return []},focus(){},showModal(){this.open=true},close(){this.open=false}};
    elements.set(id,el);
    return el;
  };
  const document=Object.assign(node('document'),{getElementById:node,documentElement:node('html'),hasFocus:()=>true,
    createElement(){ const item=node(Symbol()); item.firstElementChild=node(Symbol()); item.lastElementChild=node(Symbol()); return item; }});
  const window=Object.assign(node('window'),{
    async api(op,args) {
      calls.push([op,args]);
      if (op==='load') return saved;
      if (op==='list') return [];
      if (op==='status') return {branch:'main',files:[]};
      return true;
    },
    mountTerminal:()=>({focus(){},dispose(){},fit(){},write(){}})
  });
  const source=fs.readFileSync(path.join(__dirname,'../Web/app.js'),'utf8')
    .replace('init().catch(e=>{','window.pending=init().catch(e=>{')
    .replace(/\}\)\(\);\s*$/,'window.test={dispatch,active,running};})();');
  vm.runInNewContext(source,{document,window,alert(){},confirm:()=>true,prompt:()=>null,innerWidth:1280,crypto:require('node:crypto'),
    console,requestAnimationFrame:fn=>fn(),setInterval(){},setTimeout(){},clearTimeout(){}});
  await window.pending;
  return {node,window,calls,...window.test};
}

test('workbench: markers, waiting counter, jump to next, and view reporting',async()=>{
  const ids=[randomUUID(),randomUUID(),randomUUID()], base='/tmp/project';
  const saved={projects:[base],sessions:ids.map((id,i)=>({id,base,project:base,agent:['claude','codex','shell'][i],title:'会话'+i}))};
  const ui=await workbench(saved);
  const html=name=>ui.node(name).innerHTML, push=ui.window.agentTermStatus;
  assert.ok(!html('toolbar').includes('等待处理'));
  assert.ok(html('projects').includes('点击重连或启动'));
  // Known before any terminal is attached, e.g. right after the app restarts.
  push(ids[0],{agent:'claude',state:'approval',unread:false,turn:0,tool:'Bash',source:'hook'});
  push(ids[1],{agent:'codex',state:'attention',unread:true,turn:1,tool:'',source:'osc'});
  push(ids[2],{agent:'shell',state:'',unread:false,turn:0,tool:'',source:''});
  assert.match(html('projects'),/s-approval" title="等待你的审批：Bash。/);
  assert.match(html('projects'),/s-attention/);
  assert.match(html('projects'),/s-idle" title="[^"]*进程在后台，点击会话重连画面。"/);
  assert.match(html('toolbar'),/data-act="inbox"[^>]*>.*2 个会话等待处理/);
  assert.deepEqual(ui.calls.map(c=>c[0]),['load'],'status alone starts nothing');

  await ui.dispatch('next');
  assert.equal(ui.active().id,ids[0]);
  assert.deepEqual(JSON.parse(JSON.stringify(ui.calls.find(c=>c[0]==='view')[1])),{ids:[ids[0]]});
  assert.match(ui.running.get(ids[0]).head.innerHTML,/tag state s-approval[^>]*>.*待审批/);
  assert.match(html('status'),/s-approval[^>]*>.*待审批/);
  await ui.dispatch('next');
  assert.equal(ui.active().id,ids[1]);
  push(ids[1],{agent:'codex',state:'working',unread:false,turn:1,tool:'',source:'osc'});
  push(ids[0],{agent:'claude',state:'input',unread:true,turn:1,tool:'',source:'hook'});
  assert.match(html('projects'),/s-done" title="本轮已结束，尚未查看。/);
  assert.match(html('projects'),/s-online" title="你已回应提醒/,'without hooks, working is only inferred from a keypress');
  assert.match(html('toolbar'),/1 个会话等待处理/);
  await ui.dispatch('select:'+ids[0]);
  assert.deepEqual(JSON.parse(JSON.stringify(ui.calls.filter(c=>c[0]==='view').at(-1)[1])),{ids:[ids[0]]});
  push(ids[0],{agent:'claude',state:'input',unread:false,turn:1,tool:'',source:'hook'});
  assert.match(html('projects'),/s-read" title="上一轮已结束且已查看。/);
  assert.ok(!html('toolbar').includes('等待处理'));
  push(ids[0],{agent:'claude',state:'approval',unread:false,turn:1,tool:'"><img>',source:'hook'});
  assert.ok(!html('projects').includes('<img>'),'state text is escaped');
  push(ids[0],null);
  assert.match(ui.running.get(ids[0]).head.innerHTML,/s-online/);
  await ui.dispatch('select:'+ids[2]);
  assert.match(ui.running.get(ids[2]).head.innerHTML,/s-online[^>]*>.*在线/,'shell sessions only show the process');
});
