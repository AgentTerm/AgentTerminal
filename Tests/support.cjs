'use strict';
// Shared helpers for terminal reliability tests. Not a test file itself.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const net=require('node:net');
const {createHash}=require('node:crypto');
const {Duplex,PassThrough}=require('node:stream');
const {setTimeout:delay}=require('node:timers/promises');
const {broker}=require('../electron/worker.cjs');
const {listen,send}=require('../electron/protocol.cjs');

const root=path.join(__dirname,'..');
const fixture=path.join(__dirname,'fixtures','tui.cjs');
async function waitFor(check,label='condition',ms=20000) {
  const until=Date.now()+ms;
  while(Date.now()<until){if(await check())return;await delay(20);}
  throw Error('Timed out waiting for '+label);
}
function pair() {
  const a=new PassThrough(), b=new PassThrough();
  const server=Duplex.from({readable:a,writable:b});
  const client=Duplex.from({readable:b,writable:a});
  server.setTimeout=()=>{};
  client.on('error',()=>{});
  return {server,client};
}

// The exact vendored browser build, configured like Web/bridge.js.
let sandbox;
function Vendor() {
  if(!sandbox) {
    sandbox={console,setTimeout,clearTimeout,TextEncoder,TextDecoder,queueMicrotask,
      navigator:{userAgent:'Macintosh',platform:'MacIntel'},performance,structuredClone};
    sandbox.window=sandbox.self=sandbox;
    vm.createContext(sandbox);
    for(const file of ['xterm','addon-unicode11'])
      vm.runInContext(fs.readFileSync(path.join(root,'Web/vendor',file+'.js'),'utf8'),sandbox);
  }
  return sandbox;
}
function screen(cols,rows) {
  const ctx=Vendor();
  const term=new ctx.Terminal({cols,rows,scrollback:8000,allowProposedApi:true});
  term.loadAddon(new ctx.Unicode11Addon.Unicode11Addon());
  term.unicode.activeVersion='11';
  // Like the bridge, replies produced while a replay is parsed are never forwarded.
  const replies=[], suppressed=[], view={term,replies,suppressed,replaying:false};
  term.onData(data=>(view.replaying ? suppressed : replies).push(data));
  term.onBinary(data=>(view.replaying ? suppressed : replies).push(data));
  return Object.assign(view,{
    write:data=>new Promise(resolve=>term.write(data,resolve)),
    state() {
      const buffer=term.buffer.active, lines=[], cell=buffer.getNullCell(), colors=[];
      for(let y=0;y<term.rows;y++) {
        const line=buffer.getLine(buffer.baseY+y);
        lines.push(line.translateToString(true));
        let row='';
        for(let x=0;x<term.cols;x++) {
          line.getCell(x,cell);
          // Palette colours 0-15 are the same whether set as SGR 30-37 or 38;5;n.
          const mode=(kind,color)=>kind===0x2000000&&color<16 ? 0x1000000 : kind;
          if(cell.getChars()) row+=[mode(cell.getFgColorMode(),cell.getFgColor()),cell.getFgColor(),
            mode(cell.getBgColorMode(),cell.getBgColor()),cell.getBgColor(),
            cell.isBold(),cell.isInverse(),cell.isUnderline(),cell.isItalic(),cell.isDim(),cell.isStrikethrough()].join('.')+' ';
        }
        colors.push(row);
      }
      const core=term._core;
      return {type:buffer.type,cursor:[buffer.cursorX,buffer.cursorY],lines,colors,modes:{...term.modes},
        region:[core.buffer.scrollTop,core.buffer.scrollBottom],
        encoding:core.mouseStateService.activeEncoding};
    },
    tail(count) {
      const buffer=term.buffer.normal, out=[];
      for(let y=Math.max(0,buffer.baseY-count);y<buffer.baseY;y++) out.push(buffer.getLine(y).translateToString(true));
      return out;
    },
    // The same scrollback lines followed by the visible screen.
    recent(count) {
      const buffer=term.buffer.normal, out=[];
      for(let y=Math.max(0,buffer.baseY-count);y<buffer.length;y++) out.push(buffer.getLine(y).translateToString(true));
      return out;
    }});
}

// One client of a broker, optionally rendering into a vendored xterm like the bridge does.
// With onPacket the packets are streamed to the callback instead of being kept.
function wrap(client,key,view,onPacket) {
  const packets=[];
  client.on('error',()=>{});
  listen(client,p=>{
    if(onPacket) onPacket(p); else packets.push(p);
    if(!view || !(p.replay||p.data)) return;
    // Same order of operations as receive() in Web/bridge.js.
    if(p.replay) { view.replaying=true; view.term.write(Buffer.from(p.replay,'base64'),()=>{ view.replaying=false; }); }
    else view.term.write(Buffer.from(p.data,'base64'));
  });
  const sendOp=(op,params={})=>send(client,{op,key,...params});
  const bytes=()=>Buffer.concat(packets.filter(p=>p.data||p.replay).map(p=>Buffer.from(p.data||p.replay,'base64')));
  return {packets,sendOp,client,bytes,text:()=>bytes().toString(),
    ready:()=>packets.some(p=>p.ready),
    exit:()=>packets.find(p=>p.exit!=null),
    drained:()=>view ? view.write('') : Promise.resolve(),
    input:s=>sendOp('input',{data:Buffer.from(s).toString('base64')})};
}
function link(accept,key,view,onPacket) {
  const {server,client}=pair();
  accept(server);
  return Object.assign(wrap(client,key,view,onPacket),{server});
}

// Checks the output of "tui.cjs flood": every line present, in order, checksum intact.
function flood(bytes) {
  // macOS occasionally emits "\r\r\n" when the kernel output buffer wraps, which is harmless.
  const text=bytes.toString("latin1").replace(/\r+\n/g,"\n");
  const start=text.indexOf('L000000000 '), end=text.indexOf('\nFLOOD-END ');
  if(start<0||end<0) return {complete:false};
  const [,count,hash]=text.slice(end).match(/FLOOD-END (\d+) ([0-9a-f]{64})/)||[];
  const body=text.slice(start,end);
  return {complete:true,count:Number(count),size:body.length,
    intact:createHash('sha256').update(body,'latin1').digest('hex')===hash};
}

// A broker with a real PTY in a private directory. Returns helpers and registers cleanup.
function session(t,limits) {
  const project=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-rel-')));
  fs.writeFileSync(path.join(project,'.zshrc'),'PS1="$ "\nunsetopt PROMPT_SP\n');
  process.env.ZDOTDIR=project;process.env.HISTFILE='/dev/null';
  const state={finished:false};
  const key='k-'+Math.random().toString(36).slice(2);
  const accept=broker(key,()=>{state.finished=true;},undefined,limits);
  t.after(async()=>{
    if(!state.finished) {link(accept,key).sendOp('stop'); await waitFor(()=>state.finished,'broker stop');}
    fs.rmSync(project,{force:true,recursive:true});
  });
  const attach=(cols,rows,view,onPacket)=>{
    const client=link(accept,key,view,onPacket);
    client.sendOp('attach',{agent:'shell',project,cols,rows});
    return client;
  };
  // The same broker behind a real Unix socket, for tests that depend on socket buffering.
  let server;
  const sockets=new Set();
  const connect=async(cols,rows,view,onPacket)=>{
    const endpoint=path.join(project,'s');
    if(!server) {
      server=net.createServer(socket=>{sockets.add(socket);accept(socket);});
      await new Promise(resolve=>server.listen(endpoint,resolve));
      t.after(()=>new Promise(resolve=>{ for(const socket of sockets) socket.destroy(); server.close(resolve); }));
    }
    const socket=net.createConnection(endpoint);
    await new Promise((resolve,reject)=>socket.once('connect',resolve).once('error',reject));
    t.after(()=>socket.destroy());
    const client=wrap(socket,key,view,onPacket);
    client.sendOp('attach',{agent:'shell',project,cols,rows});
    return client;
  };
  const run=(client,...args)=>client.input([process.execPath,fixture,...args].map(a=>"'"+a+"'").join(' ')+'\n');
  return {project,key,accept,attach,connect,run,state,sockets};
}
module.exports={root,fixture,waitFor,pair,screen,link,wrap,flood,session,delay};
