'use strict';
// Assistant state for one session. The detached worker that owns the PTY keeps
// the truth, so it survives app restarts: hooks report to a per-session side
// socket, and the app subscribes to it and receives a snapshot on connect.
// Nothing here is written to disk, and no prompt or tool input is ever kept.
const net = require('node:net');
const fs = require('node:fs');
const { createHash, randomBytes, timingSafeEqual } = require('node:crypto');
const { address } = require('./protocol.cjs');

const STATES = new Set(['','working','input','approval','attention']);
const EVENTS = new Set(['session','prompt','permission','notification','stop','failure','interrupt']);
const QUESTIONS = new Set(['idle_prompt','agent_needs_input','elicitation_dialog','elicitation_url_dialog']);
const word = value=>typeof value==='string' && /^[\w.:-]{1,64}$/.test(value) ? value : '';
const digest = value=>createHash('sha256').update(value).digest();
const same = (a,b)=>typeof a==='string' && typeof b==='string' && timingSafeEqual(digest(a),digest(b));

function lines(socket,limit,receive) {
  let pending='';
  socket.setEncoding('utf8');
  socket.on('data',chunk=>{
    pending+=chunk;
    let at;
    while (!socket.destroyed && (at=pending.indexOf('\n'))>=0) {
      let packet;
      try { packet=JSON.parse(pending.slice(0,at)); } catch { packet=null; }
      pending=pending.slice(at+1);
      if (!packet || typeof packet!=='object' || Array.isArray(packet)) return socket.destroy();
      receive(packet);
    }
    if (pending.length>limit) socket.destroy();
  });
}
function write(socket,payload) {
  if (socket.writable && socket.writableLength<262144) socket.write(JSON.stringify(payload)+'\n');
}

// Fallback for assistants without hooks: desktop-notification escape sequences
// (OSC 9, OSC 777;notify, OSC 99) and the bell. Screen text is never inspected.
function scanner(notify) {
  let mode=0, text='', run=0;
  return bytes=>{
    if (!mode && bytes.indexOf(7)<0 && bytes.indexOf(27)<0) return;
    for (const byte of bytes) {
      if (mode===0) { if (byte===7) notify(); else if (byte===27) mode=1; }
      else if (mode===1) {
        if (byte===93) { mode=2; text=''; }
        else if (byte===80 || byte===88 || byte===94 || byte===95) { mode=4; run=0; }
        else if (byte!==27) mode=0;
      } else if (mode===2 || mode===3) {
        const done=mode===2 ? byte===7 : byte===92;
        if (done) { mode=0; if (/^(9;(?!4;)|777;notify;|99;)/.test(text)) notify(); }
        else if (mode===3) { mode=byte===93 ? 2 : 0; text=''; }
        else if (byte===27) mode=3;
        else if (text.length<24) text+=String.fromCharCode(byte);
      } else if (mode===4) { if (byte===27) mode=5; else if (++run>65536) mode=0; }
      else mode=byte===92 ? 0 : byte===27 ? 5 : 4;
    }
  };
}

// Worker side. `key` authorises the app, a random per-PTY secret authorises hooks.
function monitor(key,endpoint) {
  // since: when the current state began, so the app can say how long a session has waited.
  const state={agent:'',state:'',unread:false,turn:0,tool:'',source:'',since:Date.now()};
  const watchers=new Set();
  let server, secret='', scan, last='';
  function publish() {
    const next=JSON.stringify(state);
    if (next===last) return;
    last=next;
    for (const socket of watchers) write(socket,{status:state});
  }
  function move(next,unread=state.unread,tool='') {
    if (unread && !state.unread) state.turn++;
    if (next!==state.state || unread!==state.unread) state.since=Date.now();
    Object.assign(state,{state:next,unread,tool});
    publish();
  }
  function report({event,type,tool,source}) {
    if (!EVENTS.has(event)) return;
    state.source='hook';
    const now=state.state;
    switch (event) {
      case 'session': if (word(source)!=='compact') move('input',false); break;
      case 'prompt': move('working',false); break;
      case 'permission': move('approval',state.unread,word(tool)); break;
      case 'stop': case 'failure': move('input',true); break;
      case 'interrupt': move('input'); break;
      case 'notification': {
        const kind=word(type);
        if (kind==='permission_prompt' || !kind && now==='working') move('approval',state.unread,now==='approval' ? state.tool : '');
        else if (QUESTIONS.has(kind) && now==='working') move('input',true);
        else if (kind==='idle_prompt' && now==='approval') move('input');
      }
    }
    publish();
  }
  function seen(turn) {
    if (state.unread && turn===state.turn) move(state.state,false,state.tool);
  }
  function accept(socket) {
    let watching=false;
    socket.on('error',()=>{});
    socket.on('close',()=>watchers.delete(socket));
    socket.setTimeout(3000,()=>{ if (!watching) socket.destroy(); });
    lines(socket,4096,msg=>{
      if (watching) { if (msg.op==='seen') seen(msg.turn); return; }
      if (msg.op==='watch' && same(msg.key,key)) {
        watching=true;
        socket.setTimeout(0);
        watchers.add(socket);
        return write(socket,{status:state});
      }
      // Hooks are one-shot and may only report an event for this PTY.
      if (msg.op==='event' && secret && same(msg.key,secret)) { report(msg); return socket.end(); }
      socket.destroy();
    });
  }
  return {
    state,
    report,
    seen,
    // Called once when the PTY is created. Returns what the assistant's hooks need.
    open(agent) {
      state.agent=word(agent);
      if (agent!=='shell') {
        scan=scanner(()=>{ if (state.state!=='attention') { state.source='osc'; move('attention',true); } });
        secret=randomBytes(32).toString('hex');
      }
      if (!endpoint) return;
      if (process.platform!=='win32') try { fs.unlinkSync(endpoint); } catch {}
      server=net.createServer(accept);
      server.maxConnections=32;
      server.on('error',()=>{ server=null; });
      server.listen(endpoint);
      return secret ? {endpoint,key:secret} : undefined;
    },
    output(bytes) { if (scan && state.source!=='hook') scan(bytes); },
    // Keys typed into a pending prompt are the only local sign that it was answered.
    input(data) {
      if (state.state!=='approval' && state.state!=='attention' || typeof data!=='string') return;
      const bytes=Buffer.from(data,'base64');
      if (state.state==='attention') { if (bytes.includes(13)) move('working',false); }
      else if (bytes.length===1 && bytes[0]===27) move('input');
      else if (bytes.includes(13) || bytes.length===1 && bytes[0]>=49 && bytes[0]<=57) move('working');
    },
    close() {
      for (const socket of watchers) socket.destroy();
      if (!server) return;
      server.close();
      server=null;
      if (process.platform!=='win32') try { fs.unlinkSync(endpoint); } catch {}
    }
  };
}

// What needs the user: an approval, or something that finished unseen.
function need(status) {
  if (!status) return '';
  if (status.state==='approval') return 'approval';
  return status.unread ? status.state==='attention' ? 'attention' : 'done' : '';
}

// App side. Follows every session the app knows about, attached or not.
class Watcher {
  constructor(secret,{emit,alert,focused,turn,gap=1500,cooldown=8000,retry=200}) {
    Object.assign(this,{secret,emit,alert,focused,turn,gap,cooldown,retry});
    this.links=new Map();
    this.states=new Map();
    this.visible=new Set();
    this.told=new Map();
    this.queue=new Map();
    this.last=0;
  }
  side(id) {
    const {key,endpoint}=address(this.secret,id);
    return {key,endpoint:endpoint+'.status'};
  }
  sync(ids) {
    for (const [id,status] of this.states) this.emit(id,status);
    for (const id of ids) try { this.watch(id,0); } catch {}
  }
  watch(id,tries=25) {
    if (this.closed || this.links.has(id)) return;
    const {key,endpoint}=this.side(id);
    const socket=net.createConnection(endpoint);
    const link={socket,fresh:true};
    this.links.set(id,link);
    socket.on('connect',()=>write(socket,{op:'watch',key}));
    socket.on('error',()=>{});
    socket.on('close',()=>{
      if (this.links.get(id)!==link) return;
      this.links.delete(id);
      clearTimeout(link.timer);
      if (this.states.delete(id)) { this.queue.delete(id); this.told.delete(id); this.emit(id,null); }
      else if (tries>0 && !this.closed) link.timer=setTimeout(()=>{ if (!this.links.has(id)) this.watch(id,tries-1); },this.retry);
    });
    lines(socket,4096,({status})=>{
      if (!status || typeof status!=='object' || !STATES.has(status.state)) return;
      this.update(id,link,{agent:word(status.agent),state:status.state,unread:status.unread===true,
        turn:Number.isSafeInteger(status.turn) ? status.turn : 0,tool:word(status.tool),source:word(status.source),
        since:Number.isSafeInteger(status.since) && status.since>0 ? status.since : 0});
    });
  }
  watching(id) { return this.visible.has(id) && this.focused(); }
  update(id,link,status) {
    if (status.unread && this.watching(id)) {
      write(link.socket,{op:'seen',turn:status.turn});
      status.unread=false;
    }
    const before=this.states.get(id);
    this.states.set(id,status);
    this.emit(id,status);
    // Subscription hook for checkpoints: a new turn starts when a hooked assistant
    // leaves idle for working (a prompt was submitted), or when a fallback-only
    // one is answered after asking for attention. Snapshots after a reconnect
    // have no `before` and never count. The subscriber must not block or throw.
    if (this.turn && before && status.state==='working' && before.state!=='working') {
      const reason=status.source==='hook' ? before.state==='approval' ? '' : 'prompt' : before.state==='attention' ? 'resume' : '';
      if (reason) try { this.turn(id,reason); } catch {}
    }
    const kind=need(status), told=this.told.get(id) || {kind:'',at:0}, fresh=link.fresh;
    this.told.set(id,told);
    link.fresh=false;
    if (kind===told.kind) return;
    told.kind=kind;
    // A snapshot after reconnecting is old news, and what the user is looking at needs no alert.
    if (!kind || fresh || this.watching(id) || Date.now()-told.at<this.cooldown) return;
    told.at=Date.now();
    this.queue.set(id,kind);
    if (!this.timer) this.timer=setTimeout(()=>this.flush(),Math.max(0,this.last+this.gap-Date.now()));
  }
  flush() {
    this.timer=null;
    const due=[...this.queue].filter(([id,kind])=>need(this.states.get(id))===kind && !this.watching(id));
    this.queue.clear();
    if (!due.length) return;
    this.last=Date.now();
    this.alert(due.length===1 ? {id:due[0][0],kind:due[0][1]} : {id:due[0][0],kind:'many',count:due.length});
  }
  look() {
    if (!this.focused()) return;
    for (const id of this.visible) {
      const status=this.states.get(id), link=this.links.get(id);
      if (status?.unread && link) write(link.socket,{op:'seen',turn:status.turn});
    }
  }
  view(ids) {
    this.visible=new Set(Array.isArray(ids) ? ids.filter(id=>typeof id==='string').slice(0,4) : []);
    this.look();
    return true;
  }
  close() {
    this.closed=true;
    clearTimeout(this.timer);
    for (const link of this.links.values()) { clearTimeout(link.timer); link.socket.destroy(); }
    this.links.clear();
    this.states.clear();
  }
}
module.exports = { monitor, need, scanner, Watcher };
