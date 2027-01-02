'use strict';
const net = require('node:net');
const os = require('node:os');
const { randomBytes } = require('node:crypto');
const { listen, send } = require('./protocol.cjs');
const { launch, size, stop } = require('./terminal.cjs');
const { monitor } = require('./status.cjs');
const { mirror } = require('./mirror.cjs');

// A worker owns one PTY. Closing the client never implicitly stops a shell.
// limits.high: bytes a client or the mirror may lag before the PTY is paused.
// limits.stall: milliseconds a blocked client may make no progress before it is dropped.
function broker(key,finish,side,limits={}) {
  const status=monitor(key,side);
  const high=limits.high || 1048576, stall=limits.stall || 30000;
  let active, terminal, screen, project, agent, stopping=false;
  let chunks=[], length=0, held=null, ended=null, closed=false, paused=false, watch=null;
  const output = data=>{
    if (closed) return;
    const bytes=Buffer.from(data);
    status.output(bytes);
    chunks.push(bytes);
    length+=bytes.length;
    if (length >= 65536) flush();
    else if (chunks.length === 1) setImmediate(flush);
  };
  function flush() {
    if (!length || closed) return;
    const batch=Buffer.concat(chunks,length);
    chunks=[]; length=0;
    screen.write(batch,throttle);
    // A client waiting for its snapshot gets newer output after it, in order.
    if (held) held.push(batch); else send(active,{data:batch.toString('base64')});
    throttle();
  }
  // Flow control: pause the PTY rather than drop bytes or buffer without bound.
  function throttle() {
    if (!terminal) return;
    const blocked=!!active && active.writableLength>high;
    const busy=blocked || screen.backlog()>high;
    if (busy!==paused) { paused=busy; if (busy) terminal.pause?.(); else terminal.resume?.(); }
    if (!blocked) { clearTimeout(watch); watch=null; }
    else if (!watch) guard(active,active.writableLength);
  }
  // A client that stops reading must not freeze the program forever. It can reconnect.
  function guard(socket,before) {
    watch=setTimeout(()=>{
      watch=null;
      if (socket===active && socket.writableLength>high && socket.writableLength>=before) socket.destroy();
      throttle();
    },stall);
  }
  function resize(cols,rows) {
    screen.resize(cols,rows);
    try { terminal.resize(cols,rows); } catch { /* The PTY may already be gone. */ }
  }
  // Send the current screen to a reconnecting client, then anything newer.
  function restore(socket,msg) {
    const pending=held=[];
    screen.settle(()=>{
      if (active!==socket || held!==pending) return;
      held=null;
      let parts=[];
      resize(...size(msg));
      try { parts=screen.snapshot(); }
      catch { send(socket,{error:'无法恢复之前的终端画面，新的输出不受影响。'}); }
      for (const replay of parts) send(socket,{replay});
      // Command blocks belong to the snapshot: they follow it and precede anything newer.
      const shell=parts.length ? screen.marks() : null;
      if (shell) send(socket,{shell});
      for (const batch of pending) send(socket,{data:batch.toString('base64')});
      send(socket,{ready:true});
      throttle();
      if (ended) end(ended.exit,ended.error,ended.missing);
    });
  }
  function end(exit,error,missing) {
    // Let a reconnect in progress receive its snapshot before the exit status.
    if (held) { ended={exit,error,missing}; return; }
    flush();
    status.close();
    // missing: the assistant's CLI is not installed, as opposed to having failed.
    send(active,missing ? {exit,error,missing:true} : {exit,error});
    active?.end();
    closed=true;
    clearTimeout(watch);
    screen?.dispose();
    finish();
  }
  return function attach(socket) {
    let authorized=false;
    socket.on('error',()=>{});
    socket.on('drain',throttle);
    socket.on('close',()=>{
      if (active!==socket) return;
      active=null; held=null;
      throttle();
      if (ended) end(ended.exit,ended.error,ended.missing);
    });
    socket.setTimeout(5000,()=>socket.destroy());
    listen(socket,msg=>{
      if (!authorized) {
        if (msg.key!==key || stopping) return socket.destroy();
        socket.setTimeout(0);
        if (msg.op==='stop') {
          stopping=true;
          const done=()=>{ send(socket,{stopped:true}); socket.end(); held=null; end(0); };
          if (terminal) stop(terminal,done); else done();
          return;
        }
        if (msg.op!=='attach' || terminal && (project!==msg.project || agent!==msg.agent)) {
          send(socket,{error:'项目或终端类型不匹配。',exit:127}); socket.end(); return;
        }
        authorized=true;
        flush();
        if (active) { send(active,{error:'此会话已在另一处重新连接。',exit:-1}); active.end(); }
        active=socket; held=null;
        project=msg.project; agent=msg.agent;
        try {
          if (terminal) restore(socket,msg);
          else {
            screen=mirror(...size(msg));
            // Only plain shells report command blocks. The nonce authenticates their command lines.
            const marks=msg.agent==='shell' ? randomBytes(16).toString('hex') : undefined;
            if (marks) screen.track({nonce:marks,host:os.hostname()});
            terminal=launch(msg,status.open(msg.agent),marks);
            terminal.onData(output);
            terminal.onExit(({exitCode,signal})=>{ if (!stopping) end(signal ? 128+signal : exitCode); });
            if (marks) send(active,{shell:screen.marks()});
            send(active,{ready:true});
          }
        } catch(error) { end(127,error.message,error.missing===true); }
        return;
      }
      if (socket!==active || !terminal || stopping) return;
      if (msg.op==='resize') resize(...size(msg));
      if (msg.op==='input' && typeof msg.data==='string' && msg.data.length<=131072) {
        const data=Buffer.from(msg.data,'base64');
        status.input(msg.data);
        terminal.write(process.platform==='win32' ? data.toString('utf8') : data);
      }
    });
  };
}

if (require.main===module) {
  const timeout=setTimeout(()=>process.exit(1),15000);
  process.once('message',({endpoint,key})=>{
    const accept=broker(key,()=>{
      server.close(()=>process.exit(0));
      setTimeout(()=>process.exit(0),1500).unref();
    },endpoint+'.status');
    const server=net.createServer(socket=>{ clearTimeout(timeout); accept(socket); });
    server.on('error',error=>{ process.send?.({error:error.message},()=>process.exit(1)); });
    server.listen(endpoint,()=>process.send({ready:true}));
  });
}
module.exports={broker};
