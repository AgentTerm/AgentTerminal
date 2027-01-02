const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {Duplex,PassThrough}=require('node:stream');
const {setTimeout:delay}=require('node:timers/promises');
const {broker}=require('../electron/worker.cjs');
const {address,listen,send}=require('../electron/protocol.cjs');
const {launch}=require('../electron/terminal.cjs');

function pair() {
  const a=new PassThrough(), b=new PassThrough();
  const server=Duplex.from({readable:a,writable:b});
  const client=Duplex.from({readable:b,writable:a});
  server.setTimeout=()=>{};
  client.on('error',()=>{});
  return {server,client};
}
function link(accept,key) {
  const {server,client}=pair();
  const packets=[];
  accept(server);
  listen(client,p=>packets.push(p));
  const sendOp=(op,params={})=>send(client,{op,key,...params});
  const text=()=>Buffer.concat(packets.filter(p=>p.data||p.replay).map(p=>Buffer.from(p.data||p.replay,'base64'))).toString();
  return {packets,sendOp,text,input:s=>sendOp('input',{data:Buffer.from(s).toString('base64')})};
}
async function waitFor(predicate) {
  for(let i=0;i<240;i++){if(predicate())return;await delay(25);}
  throw Error('Timed out waiting for '+predicate);
}
test('session address validation and CLI allowlist',()=>{
  assert.throws(()=>address('x','../foo'));
  assert.throws(()=>launch({agent:'unknown'}));
  const id=randomUUID();
  assert.notEqual(address('a',id).key,address('b',id).key);
});
test('a CLI that is not installed ends the session as missing, not merely failed', {skip:process.platform==='win32'},async t=>{
  const project=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-pty-')));
  let finished=false;
  const key='session-key', accept=broker(key,()=>{finished=true});
  t.after(()=>fs.rmSync(project,{force:true,recursive:true}));
  const first=link(accept,key);
  first.sendOp('attach',{agent:'Octo/Demo:tool',project,cols:90,rows:27,plugin:{commands:['agentterm-no-such-cli','nor-this-one']}});
  await waitFor(()=>finished);
  const last=first.packets.at(-1);
  assert.equal(last.exit,127);
  assert.equal(last.missing,true);
  assert.match(last.error,/未找到 agentterm-no-such-cli 或 nor-this-one CLI/);
  // Another failure to start carries no such mark.
  let done=false;
  const other=link(broker(key,()=>{done=true}),key);
  other.sendOp('attach',{agent:'Octo/Demo:tool',project,cols:90,rows:27,plugin:{commands:['/bin/sh']}});
  await waitFor(()=>done);
  assert.equal(other.packets.at(-1).exit,127);
  assert.ok(!('missing' in other.packets.at(-1)));
});
test('real PTY over a duplex stream: input, resize, authenticated reconnect and exit', {skip:process.platform==='win32'},async t=>{
  const project=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-pty-')));
  process.env.ZDOTDIR=project;process.env.HISTFILE='/dev/null';
  let finished=false;
  const key='session-key', accept=broker(key,()=>{finished=true});
  t.after(async()=>{
    if(!finished) {link(accept,key).sendOp('stop'); await waitFor(()=>finished);}
    fs.rmSync(project,{force:true,recursive:true});
  });
  const first=link(accept,key), params={agent:'shell',project,cols:90,rows:27};
  first.sendOp('attach',params);
  await waitFor(()=>first.packets.some(m=>m.ready));
  first.sendOp('resize',{cols:101,rows:29});
  first.input('export AT_PROBE=中文; echo FIRST-$AT_PROBE; stty size\n');
  await waitFor(()=>first.text().includes('FIRST-中文')&&first.text().includes('29 101'));
  const invalid=link(accept,'incorrect');
  invalid.sendOp('attach',params);
  const live=link(accept,key);
  live.sendOp('attach',params);
  await waitFor(()=>live.text().includes('FIRST-中文'));
  assert.equal(invalid.packets.length,0);
  live.input('echo RECONNECTED-$AT_PROBE; exit 23\n');
  await waitFor(()=>live.packets.some(p=>p.exit===23));
  assert.ok(live.text().includes('RECONNECTED-中文'));
});
