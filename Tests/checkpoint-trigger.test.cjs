// When checkpoints are taken automatically. The end-to-end test drives
// Tests/fake-agent.cjs through a real detached worker and PTY, wired the way
// electron/main.cjs wires it. No real assistant, account or project is touched.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {randomBytes,randomUUID}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');

process.env.GIT_CONFIG_NOSYSTEM='1';
process.env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';
const {Watcher}=require('../electron/status.cjs');
const {Auto,PREFIX}=require('../electron/checkpoints.cjs');
const {workspace}=require('../electron/workspace.cjs');
const {address}=require('../electron/protocol.cjs');
const {Sessions}=require('../electron/sessions.cjs');
const {install}=require('./fake-agent.cjs');

const posix={skip:process.platform==='win32'};
async function waitFor(check,label) {
  for (let i=0;i<400;i++) { if (await check()) return; await delay(25); }
  throw Error('Timed out: '+label);
}

test('watcher: only the start of a turn is reported, and a failing subscriber cannot break status',()=>{
  const turns=[], emitted=[];
  let fail=false;
  const w=new Watcher('secret',{emit:(id,status)=>emitted.push(status.state),alert(){},focused:()=>false,
    turn(id,reason){ turns.push(id+':'+reason); if (fail) throw Error('subscriber failed'); }});
  const link={socket:{writable:false},fresh:true};
  const move=(id,state,source='hook',unread=false)=>w.update(id,link,{agent:'claude',state,unread,turn:0,tool:'',source});
  move('a','working');
  assert.deepEqual(turns,[],'a snapshot after connecting is not a new turn');
  move('a','input',undefined,true);move('a','working');
  assert.deepEqual(turns,['a:prompt']);
  move('a','approval');move('a','working');
  assert.deepEqual(turns,['a:prompt'],'answering an approval continues the same turn');
  move('a','working');
  assert.deepEqual(turns,['a:prompt'],'repeated reports while working do nothing');
  move('a','approval');move('a','input');move('a','working');
  assert.deepEqual(turns,['a:prompt','a:prompt'],'a prompt after a denied approval is a new turn');
  // Before any hook reported: '' → working is the first prompt.
  move('b','');move('b','working');
  // Assistants with only the notification fallback: answered after asking for attention.
  move('c','','');move('c','attention','osc',true);move('c','working','osc');
  move('c','attention','osc',true);move('c','input','osc');
  assert.deepEqual(turns.slice(2),['b:prompt','c:resume']);
  fail=true;
  move('a','input');move('a','working');
  assert.equal(turns.at(-1),'a:prompt');
  assert.equal(emitted.at(-1),'working','the state was still delivered');
  assert.equal(w.states.get('a').state,'working');
  // Without a subscriber nothing changes.
  const plain=new Watcher('secret',{emit(){},alert(){},focused:()=>false});
  plain.update('a',link,{agent:'claude',state:'input',unread:false,turn:0,tool:'',source:'hook'});
  plain.update('a',link,{agent:'claude',state:'working',unread:false,turn:0,tool:'',source:'hook'});
  w.close();plain.close();
});

test('debounce: the first signal runs at once, bursts collapse, sessions are independent',async()=>{
  const runs=[];
  const auto=new Auto((id,reason)=>{ runs.push([id,reason,Date.now()]); if (id==='bad') throw Error('boom'); return Promise.reject(Error('late')); },150);
  const started=Date.now();
  for (let i=0;i<5;i++) auto.note('a','prompt');
  auto.note('b','resume');auto.note('bad','prompt');
  assert.deepEqual(runs,[],'never runs inside the caller: the status channel is not blocked');
  await delay(40);
  assert.deepEqual(runs.map(([id,reason])=>id+':'+reason).sort(),['a:prompt','b:resume','bad:prompt']);
  assert.ok(runs[0][2]-started<100);
  for (let i=0;i<5;i++) { auto.note('a','prompt'); await delay(10); }
  assert.equal(runs.filter(([id])=>id==='a').length,1,'within the gap nothing runs yet');
  await delay(220);
  const mine=runs.filter(([id])=>id==='a');
  assert.equal(mine.length,2,'the burst became one trailing run');
  assert.ok(mine[1][2]-mine[0][2]>=140);
  auto.note('a','prompt');
  auto.close();
  auto.note('b','prompt');
  await delay(220);
  assert.equal(runs.filter(([id])=>id==='a').length,2,'closing cancels what was scheduled');
  assert.equal(runs.filter(([id])=>id==='b').length,1);
});

test('end to end: a submitted prompt checkpoints the project; approvals and identical states do not',posix,async t=>{
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-cptrigger-')));
  const bin=path.join(root,'bin'), project=path.join(root,'project'), trees=path.join(root,'trees');
  fs.mkdirSync(bin);fs.mkdirSync(project);
  const git=(...args)=>execFileSync('git',['-c','user.name=Tests','-c','user.email=tests@example.invalid',...args],
    {cwd:project,env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}).toString();
  git('init','-q','-b','main');
  fs.writeFileSync(path.join(project,'file.txt'),'base\n');
  git('add','file.txt');git('commit','-qm','base');
  install(bin,'claude');install(bin,'codex');
  const oldPath=process.env.PATH;
  process.env.PATH=bin+':'+oldPath;
  const secret=randomBytes(32).toString('hex');
  const sessions=new Sessions(secret), ids=[], reasons=[];
  // The same wiring as electron/main.cjs: watcher → debounce → queued disk job.
  let disk=Promise.resolve();
  const auto=new Auto((id,reason)=>{
    reasons.push(reason);
    const job=disk.then(()=>workspace(project,trees,'checkpoint',{session:id,reason}));
    disk=job.catch(()=>{});
    return job;
  },200);
  const seen=new Map();
  const watcher=new Watcher(secret,{gap:0,cooldown:0,focused:()=>false,alert(){},turn:(id,reason)=>auto.note(id,reason),
    emit:(id,status)=>{ if (status) seen.set(id,{...status}); else seen.delete(id); }});
  t.after(async()=>{
    process.env.PATH=oldPath;
    auto.close();watcher.close();
    for (const id of ids) await sessions.call('terminate',{id}).catch(()=>{});
    sessions.detach();
    fs.rmSync(path.dirname(address(secret,randomUUID()).endpoint),{recursive:true,force:true});
    fs.rmSync(root,{recursive:true,force:true});
  });
  async function open(agent) {
    const id=randomUUID(), token=randomUUID();
    let text='';
    ids.push(id);
    await sessions.call('start',{id,token,project,agent,cols:100,rows:30},(_token,packet)=>{
      if (packet.data || packet.replay) { text+=Buffer.from(packet.data || packet.replay,'base64'); sessions.ack(id,token); }
    });
    const type=data=>sessions.call('input',{id,token,data:Buffer.from(data).toString('base64')});
    watcher.watch(id);
    return {id,type,async command(line) {
      const marker='DONE '+line.split(' ').slice(0,2).join(' '), before=text.split(marker).length;
      await type(line+'\r');
      await waitFor(()=>text.split(marker).length>before,'fake agent: '+line);
    }};
  }
  const state=id=>seen.get(id)?.state;
  const refs=id=>git('for-each-ref','--format=%(refname) %(contents:subject)',PREFIX+id+'/').split('\n').filter(Boolean);
  const edit=text=>fs.writeFileSync(path.join(project,'file.txt'),text);
  const settled=async()=>{ await delay(350); await disk; };

  const claude=await open('claude');
  await waitFor(()=>state(claude.id)==='input','SessionStart hook');
  const head=git('rev-parse','HEAD'), index=fs.readFileSync(path.join(project,'.git/index'));
  await settled();
  assert.deepEqual(refs(claude.id),[],'starting a session is not a turn');

  edit('before the first prompt\n');
  await claude.command('fire UserPromptSubmit {"prompt":"SECRET-PROMPT rm -rf"}');
  await waitFor(()=>refs(claude.id).length===1,'checkpoint at the first prompt');
  assert.deepEqual(refs(claude.id),[PREFIX+claude.id+'/1 AgentTerm checkpoint [prompt]']);
  assert.equal(git('cat-file','blob',PREFIX+claude.id+'/1:file.txt'),'before the first prompt\n');
  assert.ok(!git('cat-file','commit',PREFIX+claude.id+'/1').includes('SECRET'),'the prompt text is never recorded');
  assert.equal(state(claude.id),'working','status kept flowing while the checkpoint was taken');

  // The assistant edits, asks for approval, gets it: still the same turn.
  edit('edited by the assistant\n');
  await claude.command('fire PermissionRequest {"tool_name":"Bash"}');
  await waitFor(()=>state(claude.id)==='approval','PermissionRequest');
  await claude.type('1');
  await waitFor(()=>state(claude.id)==='working','typed approval');
  await claude.type('\x15');
  await settled();
  assert.equal(refs(claude.id).length,1);

  await claude.command('fire Stop {}');
  await waitFor(()=>state(claude.id)==='input','Stop');
  await claude.command('fire UserPromptSubmit {}');
  await waitFor(()=>refs(claude.id).length===2,'checkpoint at the second prompt');
  assert.equal(git('cat-file','blob',PREFIX+claude.id+'/2:file.txt'),'edited by the assistant\n');
  // "The last turn" is what changed since that checkpoint.
  edit('second turn\n');
  const scoped=await workspace(project,trees,'checkpointFiles',{session:claude.id});
  assert.deepEqual([scoped.seq,scoped.files],[2,[{path:'file.txt',kind:'M'}]]);

  // A third prompt with unchanged files is signalled but not stored twice.
  await claude.command('fire Stop {}');
  await waitFor(()=>state(claude.id)==='input','Stop');
  await claude.command('fire UserPromptSubmit {}');
  await waitFor(()=>refs(claude.id).length===3,'third prompt');
  await claude.command('fire Stop {}');
  await waitFor(()=>state(claude.id)==='input','Stop');
  await claude.command('fire UserPromptSubmit {}');
  await waitFor(()=>reasons.length===4,'fourth signal');
  await settled();
  assert.equal(refs(claude.id).length,3);
  assert.deepEqual(reasons,['prompt','prompt','prompt','prompt']);

  // Fallback-only assistant: a checkpoint when it is answered after asking for attention.
  const codex=await open('codex');
  await waitFor(()=>seen.has(codex.id),'codex watched');
  await settled();
  assert.deepEqual(refs(codex.id),[]);
  await codex.command('osc notify');
  await waitFor(()=>state(codex.id)==='attention','notification');
  edit('codex is about to continue\n');
  await codex.type('\r');
  await waitFor(()=>refs(codex.id).length===1,'checkpoint when the fallback assistant resumes');
  assert.deepEqual(refs(codex.id),[PREFIX+codex.id+'/1 AgentTerm checkpoint [resume]']);

  assert.equal(git('rev-parse','HEAD'),head);
  assert.ok(fs.readFileSync(path.join(project,'.git/index')).equals(index),'the index was never written');
  assert.equal(git('status','--porcelain'),' M file.txt\n');
  assert.deepEqual(fs.readdirSync(project).sort(),['.git','file.txt']);
});
