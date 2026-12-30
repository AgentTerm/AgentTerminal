'use strict';
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const { fork } = require('node:child_process');
const { address, listen, send } = require('./protocol.cjs');

function connect(endpoint) {
  return new Promise((resolve,reject)=>{
    const socket=net.createConnection(endpoint);
    socket.once('connect',()=>resolve(socket));
    socket.on('error',reject);
  });
}

async function open(addr, start) {
  try { return await connect(addr.endpoint); }
  catch (error) {
    if (!['ENOENT','ECONNREFUSED'].includes(error.code)) throw error;
    if (!start) return null;
    if (error.code==='ECONNREFUSED' && process.platform!=='win32') fs.unlinkSync(addr.endpoint);
  }
  await new Promise((resolve,reject)=>{
    const helper=fork(path.join(__dirname,'worker.cjs'),[],{
      detached:true, stdio:['ignore','ignore','ignore','ipc'], execArgv:[],
      env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},windowsHide:true
    });
    const timer=setTimeout(()=>{helper.kill();reject(Error('启动终端超时。'));},10000);
    helper.once('error',reject);
    helper.once('exit',()=>{clearTimeout(timer);reject(Error('终端辅助进程已退出。'));});
    helper.once('message',msg=>{
      clearTimeout(timer);
      helper.disconnect();helper.unref();
      if (msg.ready) resolve(); else reject(Error(msg.error));
    });
    helper.send(addr);
  });
  return connect(addr.endpoint);
}

class Sessions {
  constructor(secret) {
    this.secret=secret;
    this.links=new Map();
    this.pending=new Map();
  }
  async call(op,args,emit) {
    const {id,token}=args;
    const addr=address(this.secret,id);
    const link=this.links.get(id);
    if (op==='input' || op==='resize') {
      if (!link || link.token!==token) throw Error('终端已断开。');
      if (op==='input' && (typeof args.data!=='string' || args.data.length>131072))
        throw Error('请分段粘贴。');
      if (!send(link.socket,{op,data:args.data,cols:args.cols,rows:args.rows})) throw Error('无法写入终端。');
      return true;
    }
    const task=(this.pending.get(id) || Promise.resolve()).catch(()=>{}).then(async()=>{
      if (op==='terminate') {
        if (token && this.links.get(id)?.token!==token) return false;
        const socket=await open(addr,false);
        if (!socket) return true;
        return new Promise((resolve,reject)=>{
          socket.setTimeout(5000,()=>socket.destroy());
          socket.on('close',()=>reject(Error('无法确认后台会话已停止。')));
          listen(socket,msg=>{ if (msg.stopped) { resolve(true); socket.end(); } });
          send(socket,{op:'stop',key:addr.key});
        });
      }
      if (op!=='start' || typeof token!=='string' || !token) throw Error('无效连接。');
      const socket=await open(addr,true);
      const previous=this.links.get(id);
      const record={socket,token,count:0};
      this.links.set(id,record);
      previous?.socket.destroy();
      socket.on('close',()=>{
        if (this.links.get(id)===record) {
          this.links.delete(id);
          emit(token,{exit:-1});
        }
      });
      listen(socket,msg=>{
        if (this.links.get(id)!==record) return;
        if (msg.exit!=null) this.links.delete(id);
        if ((msg.data || msg.replay) && ++record.count>=12) socket.pause();
        emit(token,msg);
      });
      send(socket,{op:'attach',key:addr.key,agent:args.agent,project:args.project,cols:args.cols,rows:args.rows});
      return true;
    });
    this.pending.set(id,task);
    try { return await task; } finally { if (this.pending.get(id)===task) this.pending.delete(id); }
  }
  ack(id,token) {
    const link=this.links.get(id);
    if (link && link.token===token && link.count>0 && --link.count<12) link.socket.resume();
  }
  detach() {
    for (const {socket} of this.links.values()) socket.destroy();
    this.links.clear();
  }
}
module.exports={Sessions};
