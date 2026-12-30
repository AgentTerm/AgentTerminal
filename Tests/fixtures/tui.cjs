'use strict';
// Scripted stand-ins for full-screen and inline agent TUIs. No network, no accounts.
const [mode,count='0']=process.argv.slice(2);
const out=text=>process.stdout.write(text);
const size=()=>[process.stdout.columns||80,process.stdout.rows||24];
const words=['助手','终端','✅ 完成','⚠ 警告','review','变更','🧪 测试','diff'];
function raw(onKey) {
  process.stdin.setRawMode?.(true);
  process.stdin.resume();
  process.stdin.on('data',data=>onKey(data));
}

if (mode==='alt') {
  // Alternate screen, scroll region, mouse and paste modes, hidden cursor.
  const frames=Number(count);
  let frame=0, keys='';
  function paint(n,final) {
    const [cols,rows]=size();
    let text='\x1b[1;'+rows+'r\x1b[H\x1b[7m'+(' AgentTerm TUI '+cols+'x'+rows+' ').padEnd(cols)+'\x1b[0m';
    for (let y=2;y<rows;y++) {
      const body=(' '+String(y).padStart(2)+' │ '+words[(n+y)%words.length]+' #'+n).slice(0,cols-8);
      text+='\x1b['+y+';1H\x1b[38;5;'+(16+(n+y)%200)+'m'+(y%3 ? '' : '\x1b[1m')+body+'\x1b[0m\x1b[K';
    }
    text+='\x1b['+rows+';1H\x1b[44m'+(final ? ' TUI-READY-'+n+' '+keys : ' frame '+n).slice(0,cols-1)+'\x1b[0m\x1b[K';
    // Scroll inside the region so the history contains real scrolling.
    text+='\x1b[3;'+(rows-2)+'r\x1b['+(rows-2)+';1H\n\x1b[38;2;200;120;40m'+(' scrolled '+n).slice(0,cols-1)+'\x1b[0m';
    if (final) text+='\x1b[5;11H\x1b[1;35m';
    out(text);
  }
  out('\x1b[?1049h\x1b[?25l\x1b[?1002h\x1b[?1006h\x1b[?2004h\x1b[?1h\x1b[?1004h\x1b[4 q');
  const finish=()=>paint(frames,true);
  const loop=()=>{
    for (let i=0;i<25 && frame<frames;i++) paint(frame++,false);
    if (frame<frames) setImmediate(loop); else finish();
  };
  loop();
  process.stdout.on('resize',()=>{ if (frame>=frames) finish(); });
  raw(data=>{
    if (data.toString()==='q') {
      out('\x1b[0m\x1b[r\x1b[?1004l\x1b[?1l\x1b[?2004l\x1b[?1006l\x1b[?1002l\x1b[?25h\x1b[0 q\x1b[?1049l');
      process.exit(0);
    }
    keys+=data.toString('latin1').replace(/[^\x20-\x7e]/g,c=>'<'+c.charCodeAt(0).toString(16)+'>');
    if (frame>=frames) finish();
  });
} else if (mode==='inline') {
  // Scrollback-heavy output followed by a redrawn prompt box in the normal buffer.
  const lines=Number(count);
  out('\x1b[?2004h\x1b[?1004h\x1b[?25l');
  let n=0;
  const box=text=>{
    const [cols]=size(), width=Math.min(cols,60)-2;
    out('\x1b[90m╭'+'─'.repeat(width)+'╮\x1b[0m\r\n\x1b[90m│\x1b[0m \x1b[1m>\x1b[0m '+text.padEnd(width-3)+'\x1b[90m│\x1b[0m\r\n\x1b[90m╰'+
      '─'.repeat(width)+'╯\x1b[0m\r\n  \x1b[2mINLINE-READY-'+lines+'\x1b[0m\x1b[2A\x1b[5G');
  };
  const loop=()=>{
    let text='';
    for (let i=0;i<200 && n<lines;i++,n++)
      text+='\x1b[3'+(1+n%6)+'m'+String(n).padStart(6)+'\x1b[0m '+words[n%words.length]+' '+'宽字符与 emoji 👍 '.repeat(1+n%3)+'\r\n';
    out(text);
    if (n<lines) setImmediate(loop); else box('');
  };
  loop();
  let typed='';
  raw(data=>{
    if (data.toString()==='q') { out('\x1b[3B\r\x1b[?25h\x1b[?1004l\x1b[?2004l\n'); process.exit(0); }
    typed+=data.toString().replace(/[\x00-\x1f\x7f]/g,'');
    out('\x1b[1A\r'); box(typed);
  });
} else if (mode==='flood') {
  // Numbered lines with a checksum, written as fast as the PTY accepts them.
  const total=Number(count)*1048576, {createHash}=require('node:crypto');
  const hash=createHash('sha256');
  let sent=0, n=0;
  const loop=()=>{
    while (sent<total) {
      let chunk='';
      for (let i=0;i<400;i++,n++) chunk+='L'+String(n).padStart(9,'0')+' '+'x'.repeat(60+n%30)+'\n';
      hash.update(chunk); sent+=chunk.length;
      if (!process.stdout.write(chunk)) return process.stdout.once('drain',loop);
    }
    out('\nFLOOD-END '+n+' '+hash.digest('hex')+'\n');
  };
  loop();
} else if (mode==='queries') {
  // Terminal queries whose replies must never be re-sent from a replay.
  raw(data=>out('REPLY:'+data.toString('latin1').replace(/[^\x20-\x7e]/g,'.')+'\r\n'));
  out('\x1b[c\x1b[6n\x1b[>c');
  setTimeout(()=>out('QUERIES-SENT\r\n'),300);
}
