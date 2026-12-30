'use strict';
// Long output, backpressure, resizing and abnormal exits against a real PTY.
const test=require('node:test');
const assert=require('node:assert/strict');
const {waitFor,screen,session,link,flood,delay}=require('./support.cjs');
const skip=process.platform==='win32';
const lines=text=>[...text.matchAll(/L(\d{9}) x+\r+\n/g)].map(m=>Number(m[1]));
// Collects a flood stream and notices its end marker even when it spans packets.
function collector() {
  const chunks=[];
  let carry='', state={ready:false,done:false,chunks,
    receive(p) {
      if(p.ready) state.ready=true;
      if(!p.data) return;
      const bytes=Buffer.from(p.data,'base64'), text=carry+bytes.toString('latin1');
      chunks.push(bytes);
      if(/FLOOD-END \d+ [0-9a-f]{64}\r/.test(text)) state.done=true;
      carry=text.slice(-120);
    }};
  return state;
}
function consecutive(numbers,label) {
  for(let i=1;i<numbers.length;i++) assert.equal(numbers[i],numbers[i-1]+1,label+': line '+numbers[i-1]+' is followed by '+numbers[i]);
}

test('48 MiB of output arrives complete and in order',{skip,timeout:120000},async t=>{
  const s=session(t), stream=collector();
  const client=s.attach(100,30,null,stream.receive);
  await waitFor(()=>stream.ready,'ready');
  const started=Date.now();
  s.run(client,'flood','48');
  await waitFor(()=>stream.done,'flood end',110000);
  const result=flood(Buffer.concat(stream.chunks));
  const seconds=(Date.now()-started)/1000;
  assert.equal(result.intact,true,'checksum of the received stream');
  assert.ok(result.size>=48*1048576);
  t.diagnostic('flood: '+(result.size/1048576).toFixed(1)+' MiB, '+result.count+' lines, '+(result.size/1048576/seconds).toFixed(1)+
    ' MiB/s through PTY, mirror and protocol');
  // The mirror followed the whole stream as well.
  const late=screen(100,30), second=s.attach(100,30,late);
  await waitFor(()=>second.ready(),'reconnect');
  await second.drained();
  assert.ok(late.state().lines.some(line=>line.startsWith('FLOOD-END '+result.count)));
});

test('a client that stops reading pauses the program, is dropped after the stall limit, and nothing is lost',{skip,timeout:60000},async t=>{
  const high=262144, stall=700;
  const s=session(t,{high,stall});
  const first=await s.connect(100,30);
  await waitFor(()=>first.ready(),'ready');
  const [peer]=s.sockets;
  first.client.pause(); // The UI stopped acknowledging, so sessions.cjs stopped reading.
  s.run(first,'flood','6');
  let peak=0;
  await waitFor(()=>{ peak=Math.max(peak,peer.writableLength); return peak>high; },'worker backlog reaches the limit');
  const blocked=Date.now();
  await waitFor(()=>{ peak=Math.max(peak,peer.writableLength); return peer.destroyed; },'stalled client dropped',15000);
  // Flow control keeps the backlog near the limit instead of growing with the output.
  assert.ok(peak<high+3*90000,'worker buffered '+peak+' bytes for a stalled client');
  assert.ok(Date.now()-blocked>=stall-150,'dropped only after the stall limit');
  t.diagnostic('stalled client: peak backlog '+peak+' bytes, dropped after '+(Date.now()-blocked)+' ms');
  let closed=false;
  first.client.on('close',()=>{closed=true;});
  first.client.resume();
  await waitFor(()=>closed,'client notices the drop');
  assert.equal(first.exit(),undefined,'the UI reports a closed socket as a lost connection');

  // The program was only paused. It finishes, and a reconnect shows the complete tail.
  const late=screen(100,30), second=await s.connect(100,30,late);
  await waitFor(()=>second.ready(),'reconnect');
  await waitFor(async()=>{ await second.drained(); return late.state().lines.some(line=>line.startsWith('FLOOD-END ')); },'flood finished',30000);
  const count=Number(late.state().lines.find(line=>line.startsWith('FLOOD-END ')).split(' ')[1]);
  const history=late.recent(6000).filter(line=>/^L\d{9} /.test(line)).map(line=>Number(line.slice(1,10)));
  assert.ok(history.length>3000);
  consecutive(history,'scrollback');
  assert.equal(history.at(-1),count-1,'last line before the end marker');
});

test('a slow but live client is never dropped and receives everything',{skip,timeout:60000},async t=>{
  const s=session(t,{high:131072,stall:400}), stream=collector();
  const client=await s.connect(100,30,null,stream.receive);
  await waitFor(()=>stream.ready,'ready');
  // Read in short bursts with pauses, like a renderer that acknowledges slowly.
  const timer=setInterval(()=>{ if(client.client.isPaused()) client.client.resume(); else client.client.pause(); },25);
  t.after(()=>clearInterval(timer));
  s.run(client,'flood','8');
  await waitFor(()=>stream.done,'flood end',50000);
  const result=flood(Buffer.concat(stream.chunks));
  assert.equal(result.intact,true);
  assert.equal(client.client.destroyed,false);
});

test('a connection cut mid-stream leaves the session intact and later output stays ordered',{skip,timeout:60000},async t=>{
  const s=session(t);
  const first=await s.connect(100,30);
  await waitFor(()=>first.ready(),'ready');
  s.run(first,'flood','24');
  await waitFor(()=>first.packets.filter(p=>p.data).length>20,'stream started');
  first.client.destroy(); // Half a packet may be in flight.
  await delay(100);
  const late=screen(100,30), stream=collector(), order=[];
  const second=await s.connect(100,30,late,p=>{ order.push(p.replay ? 'replay' : p.data ? 'data' : p.ready ? 'ready' : 'other'); stream.receive(p); });
await waitFor(()=>stream.ready,'reconnect during output');
  await waitFor(()=>stream.done,'flood end',40000);
  await second.drained();
  const replay=order.lastIndexOf('replay')+1;
  assert.ok(replay>=1 && order.slice(0,replay).every(kind=>kind==='replay'),'snapshot comes first');
  assert.ok(order.indexOf('ready')>=replay,'ready follows the snapshot');
  // Live data continues exactly where the snapshot ended.
  const live=Buffer.concat(stream.chunks).toString('latin1');
  const numbers=lines(live);
  consecutive(numbers,'live stream');
  const shown=late.recent(6000).filter(line=>/^L\d{9} /.test(line)).map(line=>Number(line.slice(1,10)));
  consecutive(shown,'screen after reconnect');
  const count=Number(live.match(/FLOOD-END (\d+)/)[1]);
  assert.equal(numbers.at(-1),count-1);
  assert.equal(shown.at(-1),count-1);
  second.input('echo STILL-$((6*7))\n');
  await waitFor(()=>Buffer.concat(stream.chunks.slice(-5)).includes('STILL-42'),'shell usable afterwards');
});

test('a second client takes over and the first is told why',{skip},async t=>{
  const s=session(t);
  const first=s.attach(90,24);
  await waitFor(()=>first.ready(),'ready');
  first.input('export AT_OWNER=one\n');
  const second=s.attach(90,24);
  await waitFor(()=>second.ready(),'second ready');
  await waitFor(()=>first.exit(),'first notified');
  assert.equal(first.exit().exit,-1);
  assert.match(first.exit().error,/重新连接/);
  const before=first.packets.length;
  first.input('echo LEAK-$AT_OWNER\n'); // Input from the replaced client is ignored.
  second.input('echo SECOND-$AT_OWNER\n');
  await waitFor(()=>second.text().includes('SECOND-one'),'second owns the shell');
  await delay(150);
  assert.equal(first.packets.length,before);
  assert.ok(!second.text().includes('LEAK-one'));
});

test('shell exit codes and kill -9 are reported, including to a client that is reconnecting',{skip},async t=>{
  const plain=session(t), a=plain.attach(80,24);
  await waitFor(()=>a.ready(),'ready');
  a.input('exit 7\n');
  await waitFor(()=>a.exit(),'exit');
  assert.equal(a.exit().exit,7);
  await waitFor(()=>plain.state.finished,'worker finished');

  const killed=session(t), b=killed.attach(80,24);
  await waitFor(()=>b.ready(),'ready');
  b.input('echo PID=$$=\n');
  await waitFor(()=>/PID=\d+=/.test(b.text()),'pid');
  process.kill(Number(b.text().match(/PID=(\d+)=/)[1]),'SIGKILL');
  await waitFor(()=>b.exit(),'exit after SIGKILL');
  assert.equal(b.exit().exit,137);
  await waitFor(()=>killed.state.finished,'worker finished');

  const racing=session(t), c=racing.attach(80,24);
  await waitFor(()=>c.ready(),'ready');
  c.input('echo LAST-WORDS; exit 9\n');
  const d=racing.attach(80,24); // Attaches while the shell is exiting.
  await waitFor(()=>d.exit()||c.exit(),'exit delivered to whoever is attached');
  await waitFor(()=>racing.state.finished,'worker finished');
  if(d.exit()) {
    assert.equal(d.exit().exit,9);
    assert.ok(d.text().includes('LAST-WORDS'));
    assert.ok(d.packets.findIndex(p=>p.exit!=null)===d.packets.length-1,'exit is the last packet');
  }
});

test('rapid and extreme resizes never break the session',{skip,timeout:60000},async t=>{
  const s=session(t), view=screen(80,24), client=s.attach(80,24,view);
  await waitFor(()=>client.ready(),'ready');
  for(let i=0;i<400;i++) client.sendOp('resize',{cols:20+(i*37)%180,rows:5+(i*11)%60});
  for(const size of [{cols:0,rows:0},{cols:-5,rows:-5},{cols:'abc',rows:null},{cols:NaN,rows:Infinity},{cols:1e9,rows:1e9},
    {},{cols:1,rows:1},{cols:2.9,rows:1.9},{cols:1000,rows:500},{cols:[],rows:{}}]) client.sendOp('resize',size);
  client.sendOp('resize',{cols:97,rows:31});
  client.input('stty size\n');
  await waitFor(()=>client.text().includes('31 97'),'final size reached the PTY');
  // The mirror followed: a reconnect at the same size shows the same screen.
  view.term.resize(97,31);
  client.input('printf "%s\\n" 宽字符-resize-✅ ; echo DONE-RESIZE\n');
  await waitFor(()=>client.text().includes('DONE-RESIZE\r\n'),'output after resize');
  await client.drained();
  const late=screen(97,31), second=s.attach(97,31,late);
  await waitFor(()=>second.ready(),'reconnect');
  await second.drained();
  assert.deepEqual(late.state().cursor,view.state().cursor);
  assert.ok(late.state().lines.some(line=>line.includes('宽字符-resize-✅')));
  // A tiny terminal and back again while a full-screen program repaints.
  s.run(second,'alt','5');
  await waitFor(()=>second.text().includes('TUI-READY-5'),'TUI');
  for(const [cols,rows] of [[2,1],[300,100],[2,1],[110,33]]) second.sendOp('resize',{cols,rows});
  await waitFor(()=>second.text().includes('TUI 110x33'),'repaint after extreme sizes');
  second.input('q');
  await waitFor(()=>second.text().includes('\x1b[?1049l'),'TUI exit');
  second.input('exit 0\n');
  await waitFor(()=>second.exit(),'exit');
  second.sendOp('resize',{cols:80,rows:24}); // After exit: ignored, no throw.
  assert.equal(second.exit().exit,0);
});

test('stop works while the program is paused by flow control',{skip,timeout:30000},async t=>{
  const s=session(t,{high:65536,stall:20000});
  const first=await s.connect(100,30);
  await waitFor(()=>first.ready(),'ready');
  first.client.pause();
  s.run(first,'flood','64');
  const [peer]=s.sockets;
  await waitFor(()=>peer.writableLength>65536,'blocked');
  let stopped=false;
  const stopper=link(s.accept,s.key,null,p=>{ if(p.stopped) stopped=true; });
  stopper.sendOp('stop');
  await waitFor(()=>stopped&&s.state.finished,'stopped');
});
