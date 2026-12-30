'use strict';
const { createHmac } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const windows = process.platform === 'win32';
function address(secret,id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))
    throw Error('无效会话编号。');
  const hash = value=>createHmac('sha256',secret).update(value).digest('hex');
  const key = hash('key:'+id);
  const name = hash('socket:'+id).slice(0,36);
  if (windows) return { key, endpoint: '\\\\.\\pipe\\agentterm-' + name };
  // Keep the Unix domain socket path short even under long Application Support paths.
  const root = '/tmp/agentterm-' + hash('user').slice(0,20);
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  const stat = fs.lstatSync(root);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077)) throw Error('无效的会话目录。');
  return { key, endpoint:path.join(root,name) };
}

function listen(socket,receive) {
  let pending = '';
  socket.setEncoding('utf8');
  socket.on('data',chunk=>{
    pending += chunk;
    let newline;
    try {
      while ((newline=pending.indexOf('\n')) >= 0) {
        const packet = JSON.parse(pending.slice(0,newline));
        pending = pending.slice(newline+1);
        receive(packet);
      }
      if (pending.length > 1048576) socket.destroy();
    } catch (error) { socket.destroy(error); }
  });
}
function send(socket,payload) {
  if (!socket?.writable) return false;
  if (socket.writableLength > 8*1024*1024) { socket.destroy(); return false; }
  socket.write(JSON.stringify(payload)+'\n');
  return true;
}
module.exports = { address, listen, send };
