'use strict';
// The headless mirror must restore exactly what the bundled xterm.js would show.
const test=require('node:test');
const assert=require('node:assert/strict');
const {mirror}=require('../electron/mirror.cjs');
const {screen}=require('./support.cjs');

// Feed the same bytes to a mirror and to a live terminal, then restore a fresh terminal from the snapshot.
async function roundTrip(cols,rows,chunks,scrollback) {
  const live=screen(cols,rows), copy=mirror(cols,rows,scrollback), restored=screen(cols,rows);
  for(const chunk of chunks) { await live.write(chunk); copy.write(Buffer.from(chunk)); }
  await new Promise(resolve=>copy.settle(resolve));
  const parts=copy.snapshot();
  restored.replaying=true;
  for(const part of parts) await restored.write(Buffer.from(part,'base64'));
  restored.replaying=false;
  copy.dispose();
  return {live,restored,parts};
}
function same(live,restored,label,fields=['type','cursor','region','encoding','modes','lines','colors']) {
  const a=live.state(), b=restored.state();
  for(const field of fields) assert.deepEqual(b[field],a[field],label+': '+field);
}

test('scroll region, cursor, mouse encoding, cursor style and line drawing survive a snapshot',async()=>{
  const {live,restored}=await roundTrip(60,16,[
    'shell line\r\n\x1b[31mred\x1b[0m\r\n',
    '\x1b[?1049h\x1b[?25l\x1b[?1003h\x1b[?1006h\x1b[?2004h\x1b[?1h\x1b[?12h\x1b[6 q',
    '\x1b[3;12r\x1b[2J\x1b[H\x1b[7m title \x1b[0m\x1b[5;9H\x1b[1;38;2;10;200;90mbody 宽 ✅\x1b[0m',
    '\x1b[9;21H\x1b[4;33m\x1b(0lqqk'
  ]);
  same(live,restored,'alt screen');
  assert.deepEqual(restored.state().cursor,[24,8],'cursor is restored after DECSTBM homed it');
  assert.deepEqual(restored.state().region,[2,11]);
  assert.equal(restored.state().encoding,'SGR');
  // Text written after the restore uses the same attributes and character set.
  for(const view of [live,restored]) await view.write('xq\x1b(Bq\r\nnext');
  same(live,restored,'after more output');
  assert.ok(restored.state().lines[8].includes('┌──┐│─q'));
  assert.equal(restored.term.options.cursorStyle,live.term.options.cursorStyle);
  // Leaving the alternate screen brings back the shell lines.
  for(const view of [live,restored]) await view.write('\x1b[r\x1b[?1049l');
  same(live,restored,'back on the normal screen');
  assert.ok(restored.state().lines[0].includes('shell line'));
});

test('origin mode with a scroll region restores the cursor relative to the region',async()=>{
  const {live,restored}=await roundTrip(40,12,['\x1b[4;9r\x1b[?6h\x1b[3;5Hinside']);
  same(live,restored,'origin mode');
  for(const view of [live,restored]) await view.write('\r\nmore\x1b[1;1Hhome');
  same(live,restored,'origin mode after output');
});

test('wide characters, emoji and wrapped lines match cell for cell',async()=>{
  const text='宽字符 ✅ 🧪 👍🏽 e\u0301 ｆｕｌｌ '.repeat(9);
  const {live,restored}=await roundTrip(37,10,['\x1b[36m'+text+'\x1b[0m\r\n$ ','\x1b[5m末尾']);
  same(live,restored,'wide text');
  assert.deepEqual(restored.tail(50),live.tail(50));
  assert.ok(!restored.state().lines.join('').includes('\ufffd'));
});

test('a snapshot is split into bounded chunks and shrinks its scrollback before growing past the limit',async()=>{
  const rowsOfText=[];
  for(let i=0;i<3000;i++) rowsOfText.push('\x1b[38;5;'+(i%200+16)+'m'+String(i).padStart(5)+' '+'数据'.repeat(30)+'\x1b[0m\r\n');
  const {live,restored,parts}=await roundTrip(100,30,[rowsOfText.join('')],2000);
  assert.ok(parts.length>=2,'parts: '+parts.length);
  for(const part of parts) assert.ok(part.length<=174764,'chunk fits the protocol line limit');
  assert.deepEqual(restored.state().lines,live.state().lines);
  assert.equal(restored.term.buffer.normal.baseY,2000,'mirror scrollback limit applies');
  assert.deepEqual(restored.tail(2000),live.tail(2000));

  const small=mirror(100,30,2000,60000);
  small.write(Buffer.from(rowsOfText.join('')));
  await new Promise(resolve=>small.settle(resolve));
  const bytes=small.snapshot().reduce((sum,part)=>sum+Buffer.from(part,'base64').length,0);
  small.dispose();
  assert.ok(bytes<200000,'snapshot was reduced to '+bytes+' bytes');
});

test('split UTF-8 and escape sequences across writes do not corrupt the mirror',async()=>{
  const bytes=Buffer.from('\x1b[1;32m中文✅\x1b[0m 尾巴\x1b[?2004h');
  const chunks=[];
  for(let i=0;i<bytes.length;i++) chunks.push(bytes.subarray(i,i+1));
  const {live,restored}=await roundTrip(30,5,chunks);
  same(live,restored,'byte by byte');
  assert.equal(restored.state().lines[0],'中文✅ 尾巴');
  assert.equal(restored.state().modes.bracketedPasteMode,true);
});

// Deterministic pseudo-random terminal traffic of the kind TUIs produce.
function traffic(seed,count,cols,rows) {
  let state=seed;
  const next=n=>{ state=(state*1103515245+12345)&0x7fffffff; return state%n; };
  const words=['agent','终端','✅','diff ','🧪','──','│','review ','变更','…','é','x'.repeat(11)];
  const out=[];
  for(let i=0;i<count;i++) {
    switch(next(22)) {
      case 0: out.push('\x1b['+(1+next(rows))+';'+(1+next(cols))+'H'); break;
      case 1: out.push('\x1b['+[0,1,2,3,4,7,9,22,23,24,27][next(11)]+'m'); break;
      case 2: out.push('\x1b[38;5;'+next(256)+'m'); break;
      case 3: out.push('\x1b[48;2;'+next(256)+';'+next(256)+';'+next(256)+'m'); break;
      case 4: out.push('\r\n'); break;
      case 5: out.push('\x1b['+next(3)+'K'); break;
      case 6: out.push('\x1b['+next(3)+'J'); break;
      case 7: out.push('\x1b['+(1+next(4))+['A','B','C','D'][next(4)]); break;
      case 8: out.push('\x1b['+(1+next(3))+['L','M','P','@','X','S','T'][next(7)]); break;
      case 9: { const top=1+next(rows-2), bottom=top+1+next(rows-top); out.push('\x1b['+top+';'+bottom+'r'); break; }
      case 10: out.push('\x1b[r'); break;
      case 11: out.push('\x1b[?'+[1049,25,2004,1004,1,7,1000,1002,1003,1006,6,12][next(12)]+(next(2) ? 'h' : 'l')); break;
      // DECSC/DECRC are left out: a saved cursor is not part of a snapshot (documented limitation).
      case 14: out.push('\x1b['+next(7)+' q'); break;
      case 15: out.push('\r'); break;
      case 16: out.push('\t'); break;
      default: out.push(words[next(words.length)].repeat(1+next(6)));
    }
  }
  return out.join('');
}

test('random TUI traffic: a restored terminal matches a live one',async()=>{
  const failures=[];
  for(let seed=1;seed<=150;seed++) {
    const cols=20+seed%70, rows=5+seed%30;
    const stream=traffic(seed,400,cols,rows);
    const {live,restored}=await roundTrip(cols,rows,[stream]);
    try {
      same(live,restored,'seed '+seed);
      // What the program draws next must land identically.
      const more=traffic(seed+1000,60,cols,rows);
      await live.write(more); await restored.write(more);
      same(live,restored,'seed '+seed+' continued',['type','cursor','lines','colors']);
    } catch(error) { failures.push(error.message.split('\n')[0]); }
  }
  assert.deepEqual(failures,[]);
});
