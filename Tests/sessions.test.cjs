'use strict';
// The UI-side connection manager against real detached worker processes.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const net=require('node:net');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {randomUUID,randomBytes}=require('node:crypto');
const {Sessions}=require('../electron/sessions.cjs');
const {address}=require('../electron/protocol.cjs');
const {waitFor,fixture,flood,delay}=require('./support.cjs');
const skip=process.platform==='win32';
const alive=pid=>{ try { process.kill(pid,0); return true; } catch { return false; } };

// One isolated "application": its own secret, socket directory and project.
function app(t) {
  const secret=randomBytes(32).toString('hex');
  const project=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-ses-')));
  fs.writeFileSync(path.join(project,'.zshrc'),'PS1="$ "\nunsetopt PROMPT_SP\n');
  process.env.ZDOTDIR=project;process.env.HISTFILE='/dev/null';
  const ids=new Set(), managers=[];
  const manager=()=>{ const m=new Sessions(secret); managers.push(m); return m; };
  t.after(async()=>{
    const cleaner=new Sessions(secret);
    for(const id of ids) await cleaner.call('terminate',{id}).catch(()=>{});
    for(const m of managers) m.detach();
    for(const id of ids) fs.rmSync(address(secret,id).endpoint,{force:true});
    const dir=path.dirname(address(secret,randomUUID()).endpoint);
    if(process.platform!=='win32' && /\/agentterm-[a-f0-9]{20}$/.test(dir)) fs.rmSync(dir,{recursive:true,force:true});
    fs.rmSync(project,{recursive:true,force:true});
  });
  // A view: collects what the renderer would receive and acknowledges like preload.cjs.
  function view(sessions,id,{ack=true,cols=90,rows=26}={}) {
    ids.add(id);
    const token=randomUUID(), events=[], chunks=[];
    const v={token,events,chunks,ack,
      text:()=>Buffer.concat(chunks).toString(),
      ready:()=>events.some(e=>e.ready),
      exit:()=>events.find(e=>e.exit!=null),
      input:text=>sessions.call('input',{id,token,data:Buffer.from(text).toString('base64')}),
      run:(...args)=>v.input([process.execPath,fixture,...args].map(a=>"'"+a+"'").join(' ')+'\n'),
      pid:async()=>{
        const mark='W'+randomUUID().slice(0,6);
        await v.input('echo '+mark+'=$$=$PPID=\n');
        let found;
        await waitFor(()=>found=v.text().match(new RegExp(mark+'=(\\d+)=(\\d+)=')),'pids');
        return {shell:Number(found[1]),worker:Number(found[2])};
      }};
    v.started=sessions.call('start',{id,token,project,agent:'shell',cols,rows},(incoming,event)=>{
      assert.equal(incoming,token);
      events.push(event.data||event.replay ? {kind:event.data ? 'data' : 'replay'} : event);
      if(event.data||event.replay) {
        chunks.push(Buffer.from(event.data||event.replay,'base64'));
        if(v.ack) sessions.ack(id,token);
      }
    });
    return v;
  }
  return {secret,project,manager,view};
}
const rss=pid=>Number(execFileSync('/bin/ps',['-o','rss=','-p',String(pid)],{encoding:'utf8'}))/1024;

test('unacknowledged output stops at 12 packets, the worker stays bounded, and acknowledging resumes without loss',{skip,timeout:120000},async t=>{
  const a=app(t), sessions=a.manager(), id=randomUUID();
  const v=a.view(sessions,id);
  await waitFor(()=>v.ready(),'ready');
  const {worker}=await v.pid();
  assert.match(execFileSync('/bin/ps',['-o','command=','-p',String(worker)],{encoding:'utf8'}),/worker\.cjs/);
  const idle=rss(worker);
  v.ack=false;
  const before=v.chunks.length;
  await v.run('flood','32');
  await waitFor(()=>v.chunks.length-before>=12,'first packets');
  let peak=idle;
  for(let i=0;i<25;i++) { await delay(60); peak=Math.max(peak,rss(worker)); }
  const stuck=v.chunks.length-before;
  assert.ok(stuck>=12 && stuck<=16,'the UI received '+stuck+' packets without acknowledging');
  assert.ok(alive(worker),'the worker survives a UI that does not acknowledge');
  // Resume: acknowledge everything outstanding and keep acknowledging.
  v.ack=true;
  for(let i=0;i<stuck;i++) sessions.ack(id,v.token);
  let result;
  await waitFor(()=>{
    peak=Math.max(peak,rss(worker));
    // With shell integration the prompt marks follow as several small packets, so look further back.
    if(!Buffer.concat(v.chunks.slice(-64)).includes('FLOOD-END ')) return false;
    result=flood(Buffer.concat(v.chunks.slice(before)));
    return result.complete;
  },'flood end',90000);
  assert.equal(result.intact,true,'every byte arrived in order after the pause');
  assert.ok(peak-idle<200,'worker RSS grew by '+(peak-idle).toFixed(0)+' MiB');
  t.diagnostic('worker RSS idle '+idle.toFixed(0)+' MiB, peak '+peak.toFixed(0)+' MiB for '+(result.size/1048576).toFixed(0)+' MiB of output');
});

test('UI crash and reconnect keeps the shell, replays the screen and rejects the old connection',{skip},async t=>{
  const a=app(t), sessions=a.manager(), id=randomUUID();
  const first=a.view(sessions,id);
  await waitFor(()=>first.ready(),'ready');
  const pids=await first.pid();
  await first.input('export AT_KEEP=持续; echo SET-$AT_KEEP\n');
  await waitFor(()=>first.text().includes('SET-持续'),'command');
  sessions.detach(); // What main.cjs does when the renderer is gone.
  await delay(100);
  assert.equal(first.exit(),undefined,'a deliberate detach is silent');
  assert.ok(alive(pids.shell)&&alive(pids.worker));
  const second=a.view(sessions,id);
  await waitFor(()=>second.ready(),'reconnect');
  assert.equal(second.events[0].kind,'replay');
  assert.ok(second.text().includes('SET-持续'),'screen restored');
  await assert.rejects(first.input('echo STALE\n'),/已断开/);
  await second.input('echo AGAIN-$AT_KEEP\n');
  await waitFor(()=>second.text().includes('AGAIN-持续'),'same shell');
  assert.deepEqual(await second.pid(),pids);
});

test('a view replaced in the same window or by another window is told, not left hanging',{skip},async t=>{
  const a=app(t), one=a.manager(), other=a.manager(), id=randomUUID();
  const first=a.view(one,id);
  await waitFor(()=>first.ready(),'ready');
  const second=a.view(one,id); // Same application, new view.
  await waitFor(()=>second.ready()&&first.exit(),'first replaced');
  assert.equal(first.exit().exit,-1);
  assert.match(first.events.find(e=>e.error).error,/重新连接/);
  const third=a.view(other,id); // Another application instance with the same data directory.
  await waitFor(()=>third.ready()&&second.exit(),'second replaced');
  assert.match(second.events.find(e=>e.error).error,/重新连接/);
  assert.equal(second.exit().exit,-1);
  await third.input('echo THIRD-OK\n');
  await waitFor(()=>third.text().includes('THIRD-OK'),'third works');
});

test('killing the shell reports 137 and killing the worker reports a lost connection, then a restart says it is new',{skip},async t=>{
  const a=app(t), sessions=a.manager(), id=randomUUID();
  const first=a.view(sessions,id);
  await waitFor(()=>first.ready(),'ready');
  const one=await first.pid();
  process.kill(one.shell,'SIGKILL');
  await waitFor(()=>first.exit(),'shell exit');
  assert.equal(first.exit().exit,137);
  await waitFor(()=>!alive(one.worker),'worker exits with its shell');
  await assert.rejects(first.input('x'),/已断开/);

  const second=a.view(sessions,id); // The user restarts the session.
  await waitFor(()=>second.ready(),'restart');
  assert.ok(!second.events.some(e=>e.notice||e.kind==='replay'),'a clean restart needs no notice');
  const two=await second.pid();
  assert.notEqual(two.worker,one.worker);
  process.kill(two.worker,'SIGKILL');
  await waitFor(()=>second.exit(),'lost connection');
  assert.equal(second.exit().exit,-1);
  await waitFor(()=>!alive(two.shell),'orphaned shell hangs up');

  const third=a.view(sessions,id);
  await waitFor(()=>third.ready(),'restart after crash');
  assert.match(third.events.find(e=>e.notice).notice,/意外结束/);
  await third.input('echo FRESH-$((40+2))\n');
  await waitFor(()=>third.text().includes('FRESH-42'),'new shell works');
  assert.equal(await sessions.call('terminate',{id}),true);
  const three=await third.pid().catch(()=>null);
  assert.equal(three,null,'input is rejected after terminate');
  await waitFor(()=>third.exit(),'terminate reported');
});

test('a worker that accepts but never answers produces an error instead of a hang',{skip},async t=>{
  const a=app(t), sessions=a.manager(), id=randomUUID();
  sessions.patience=300;
  const {endpoint}=address(a.secret,id), held=[];
  const server=net.createServer(socket=>{ held.push(socket); socket.on('error',()=>{}); });
  await new Promise(resolve=>server.listen(endpoint,resolve));
  t.after(()=>new Promise(resolve=>{ for(const socket of held) socket.destroy(); server.close(resolve); }));
  const v=a.view(sessions,id);
  await waitFor(()=>v.exit(),'timeout reported');
  assert.match(v.events.find(e=>e.error).error,/没有响应/);
  assert.equal(v.exit().exit,-1);
});

test('terminate stops the worker and its process tree; stale tokens cannot stop a newer view',{skip},async t=>{
  const a=app(t), sessions=a.manager(), id=randomUUID();
  const first=a.view(sessions,id);
  await waitFor(()=>first.ready(),'ready');
  const second=a.view(sessions,id);
  await waitFor(()=>second.ready(),'second');
  const pids=await second.pid();
  assert.equal(await sessions.call('terminate',{id,token:first.token}),false,'a disposed old view must not stop the session');
  assert.ok(alive(pids.shell));
  // A background job and a foreground job, both identifiable afterwards.
  const mark=String(700000+Math.floor(Math.random()*90000));
  const jobs=()=>execFileSync('/bin/ps',['-A','-o','command='],{encoding:'utf8'}).split('\n').filter(line=>line.includes('sleep '+mark));
  await second.input('sleep '+mark+'1 &\nsleep '+mark+'2\n');
  await waitFor(()=>jobs().length===2,'jobs running');
  assert.equal(await sessions.call('terminate',{id,token:second.token}),true);
  await waitFor(()=>!alive(pids.shell)&&!alive(pids.worker),'processes gone');
  assert.deepEqual(jobs(),[],'no job outlives a stopped session');
});
