'use strict';
const net = require('node:net');
const { listen, send } = require('./protocol.cjs');
const { launch, size, stop } = require('./terminal.cjs');

// A worker owns one PTY. Closing the client never implicitly stops a shell.
function broker(key,finish) {
  let active, terminal, project, agent, stopping=false, history=Buffer.alloc(0);
  let chunks=[], length=0;
  const output = data=>{
    const bytes=Buffer.from(data);
    chunks.push(bytes);
    length+=bytes.length;
    if (length >= 65536) flush();
    else if (chunks.length === 1) setImmediate(flush);
  };
  function flush() {
    if (!length) return;
    const batch=Buffer.concat(chunks,length);
    chunks=[]; length=0;
    history=Buffer.concat([history,batch]);
    if (history.length>524288) history=history.subarray(-393216);
    send(active,{data:batch.toString('base64')});
  }
  function end(exit,error) {
    flush();
    send(active,{exit,error});
    active?.end();
    finish();
  }
  return function attach(socket) {
    let authorized=false;
    socket.on('error',()=>{});
    socket.on('close',()=>{ if (active===socket) active=null; });
    socket.setTimeout(5000,()=>socket.destroy());
    listen(socket,msg=>{
      if (!authorized) {
        if (msg.key!==key || stopping) return socket.destroy();
        socket.setTimeout(0);
        if (msg.op==='stop') {
          stopping=true;
          const done=()=>{ send(socket,{stopped:true}); socket.end(); end(0); };
          if (terminal) stop(terminal,done); else done();
          return;
        }
        if (msg.op!=='attach' || terminal && (project!==msg.project || agent!==msg.agent)) {
          send(socket,{error:'项目或终端类型不匹配。',exit:127}); socket.end(); return;
        }
        authorized=true;
        flush();
        active?.end();
        active=socket;
        project=msg.project; agent=msg.agent;
        try {
          if (terminal) {
            send(socket,{replay:history.toString('base64')});
            terminal.resize(...size(msg));
          } else {
            terminal=launch(msg);
            terminal.onData(output);
            terminal.onExit(({exitCode,signal})=>{ if (!stopping) end(signal ? 128+signal : exitCode); });
          }
          send(active,{ready:true});
        } catch(error) { end(127,error.message); }
        return;
      }
      if (socket!==active || !terminal || stopping) return;
      if (msg.op==='resize') terminal.resize(...size(msg));
      if (msg.op==='input' && typeof msg.data==='string' && msg.data.length<=131072) {
        const data=Buffer.from(msg.data,'base64');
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
    });
    const server=net.createServer(socket=>{ clearTimeout(timeout); accept(socket); });
    server.on('error',error=>{ process.send?.({error:error.message},()=>process.exit(1)); });
    server.listen(endpoint,()=>process.send({ready:true}));
  });
}
module.exports={broker};
