'use strict';
// Reconnect fidelity: a client that attaches late must end up with the same
// screen as one that watched the whole stream.
const test=require('node:test');
const assert=require('node:assert/strict');
const {waitFor,screen,session,delay}=require('./support.cjs');
const skip=process.platform==='win32';

async function settle(...clients) {
  for(let i=0;i<3;i++) { await delay(120); for(const c of clients) await c.drained(); }
}
function same(a,b,label) {
  const x=a.state(), y=b.state();
  for(const field of ['type','cursor','region','encoding','modes','lines','colors'])
    assert.deepEqual(y[field],x[field],label+': '+field+' differs after reconnect');
}

test('alternate-screen TUI survives reconnect after more output than any byte buffer keeps',{skip},async t=>{
  const s=session(t), live=screen(90,26);
  const first=s.attach(90,26,live);
  await waitFor(()=>first.ready(),'ready');
  s.run(first,'alt','900');
  await waitFor(()=>first.text().includes('TUI-READY-900'),'TUI frames');
  assert.ok(first.bytes().length>700000,'fixture must exceed the old 512 KiB history');
  await settle(first);
  assert.equal(live.state().type,'alternate');

  const late=screen(90,26), second=s.attach(90,26,late);
  await waitFor(()=>second.ready(),'reconnect');
  await settle(second);
  same(live,late,'same size');
  assert.equal(late.state().type,'alternate');
  assert.equal(late.state().modes.mouseTrackingMode,'drag');
  assert.equal(late.state().modes.bracketedPasteMode,true);
  assert.equal(late.state().modes.showCursor,false);
  assert.equal(late.state().encoding,'SGR');
  assert.deepEqual(late.replies,[],'nothing is sent to the program because of a replay');
  // Restoring focus reporting makes xterm.js emit a focus report, which the replay guard drops.
  assert.deepEqual(late.suppressed.filter(reply=>!/^\x1b\[[IO]$/.test(reply)),[]);

  // Output after the reconnect lands where the application expects it.
  second.input('k');
  await waitFor(()=>second.text().includes('TUI-READY-900 k'),'post-reconnect paint');
  await settle(second);
  await live.write(Buffer.concat(second.packets.filter(p=>p.data).map(p=>Buffer.from(p.data,'base64'))));
  same(live,late,'after input');

  // Leaving the TUI restores the shell screen underneath.
  second.input('q');
  await waitFor(()=>second.text().includes('\x1b[?1049l'),'TUI exit');
  second.input('echo BACK-TO-SHELL\n');
  await waitFor(()=>second.text().includes('BACK-TO-SHELL\r\n'),'shell after TUI');
  await settle(second);
  assert.equal(late.state().type,'normal');
  assert.equal(late.state().modes.mouseTrackingMode,'none');
  assert.equal(late.state().modes.showCursor,true);
  assert.ok(late.state().lines.some(line=>line.includes('BACK-TO-SHELL')));
});

test('reconnecting at a different size converges after the application repaints',{skip},async t=>{
  const s=session(t), live=screen(100,30);
  const first=s.attach(100,30,live);
  await waitFor(()=>first.ready(),'ready');
  s.run(first,'alt','60');
  await waitFor(()=>first.text().includes('TUI-READY-60'),'TUI frames');
  await settle(first);
  for(const [cols,rows] of [[72,20],[132,43]]) {
    const late=screen(cols,rows), next=s.attach(cols,rows,late);
    await waitFor(()=>next.ready()&&next.text().includes('TUI '+cols+'x'+rows),'repaint at '+cols+'x'+rows);
    await settle(next);
    const reference=screen(cols,rows);
    // What a terminal of that size shows for a fresh full repaint.
    const repaint=Buffer.concat(next.packets.filter(p=>p.data).map(p=>Buffer.from(p.data,'base64')));
    await reference.write('\x1b[?1049h\x1b[?25l\x1b[?1002h\x1b[?1006h\x1b[?2004h\x1b[?1h\x1b[?1004h');
    await reference.write(repaint);
    const got=late.state(), want=reference.state();
    assert.deepEqual(got.lines,want.lines,cols+'x'+rows+' screen');
    assert.deepEqual(got.cursor,want.cursor);
    assert.deepEqual(got.modes,want.modes);
    assert.equal(got.type,'alternate');
    next.input('echo; stty size\n');
  }
});

test('inline TUI keeps scrollback, wide characters, modes and cursor across reconnect',{skip},async t=>{
  const s=session(t), live=screen(88,24);
  const first=s.attach(88,24,live);
  await waitFor(()=>first.ready(),'ready');
  s.run(first,'inline','9000');
  await waitFor(()=>first.text().includes('INLINE-READY-9000'),'inline output');
  assert.ok(first.bytes().length>600000);
  await settle(first);

  const late=screen(88,24), second=s.attach(88,24,late);
  await waitFor(()=>second.ready(),'reconnect');
  await settle(second);
  same(live,late,'inline');
  assert.equal(late.state().modes.bracketedPasteMode,true);
  assert.equal(late.state().modes.sendFocusMode,true);
  assert.equal(late.state().modes.showCursor,false);
  assert.deepEqual(late.tail(300),live.tail(300),'recent scrollback');
  assert.ok(late.tail(300)[0].includes('👍'));
  assert.ok(late.term.buffer.normal.baseY>=3000,'scrollback kept: '+late.term.buffer.normal.baseY);
  for(const line of late.tail(4000)) assert.match(line,/^ *\d+ /,'no torn escape sequences or characters in scrollback');

  second.input('你好');
  await waitFor(()=>second.text().includes('你好'),'typed text');
  await settle(second);
  await live.write(Buffer.concat(second.packets.filter(p=>p.data).map(p=>Buffer.from(p.data,'base64'))));
  same(live,late,'inline after input');
});

test('terminal queries in history are not answered again on reconnect',{skip},async t=>{
  const s=session(t), live=screen(80,24);
  const first=s.attach(80,24,live);
  await waitFor(()=>first.ready(),'ready');
  s.run(first,'queries');
  await waitFor(()=>first.text().includes('QUERIES-SENT'),'queries');
  await settle(first);
  assert.ok(live.replies.length>0,'the live terminal answers DA and DSR');
  const late=screen(80,24), second=s.attach(80,24,late);
  await waitFor(()=>second.ready(),'reconnect');
  await settle(second);
  assert.deepEqual(late.replies,[]);
  assert.deepEqual(late.suppressed,[],'a snapshot contains no queries at all');
  assert.deepEqual(late.state().lines,live.state().lines);
  second.input('\x03');
});
