// Run "npm run package" first, then "npm run test:packaged".
// Checks the packed app directory without opening its window: the packed
// Electron binary runs this file as Node, loads the packed sessions.cjs,
// worker.cjs and node-pty, and drives one real shell. Session keys and socket
// paths derive from a random secret, so neither the regular user profile nor
// any live background session is read, written or contacted.
'use strict';
const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const inside = process.argv.indexOf('--inside');
const alive = pid=>{ try { process.kill(pid,0); return true; } catch (error) { return error.code==='EPERM'; } };
const windows = process.platform==='win32';
// Windows has no ps: PowerShell reads the same two facts, start time and command line.
const ask = script=>execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{encoding:'utf8'}).trim();
const started = pid=>{
  try {
    return windows ? ask('(Get-Process -Id '+Number(pid)+').StartTime.Ticks') :
      execFileSync('/bin/ps',['-p',String(pid),'-o','lstart='],{encoding:'utf8'}).trim();
  } catch { return ''; }
};
const commandOf = pid=>windows ? ask('(Get-CimInstance Win32_Process -Filter "ProcessId='+Number(pid)+'").CommandLine') :
  execFileSync('/bin/ps',['-p',String(pid),'-o','command='],{encoding:'utf8'});
async function waitFor(check,label) {
  for (let n=0;n<200;n++) {
    if (await check()) return;
    await delay(50);
  }
  throw Error('等待超时：'+label);
}

// ---- Outer half: plain Node, locates and inspects the packed directory. ----
function locate() {
  const meta=require('../package.json');
  const out=path.resolve(__dirname,'..',meta.build.directories.output);
  const given=process.env.AGENTTERM_PACKAGED_APP;
  const found=given ? [path.resolve(given)] : !fs.existsSync(out) ? [] :
    fs.readdirSync(out).map(name=>path.join(out,name)).filter(dir=>fs.statSync(dir).isDirectory())
      .map(dir=>process.platform==='darwin' ? path.join(dir,meta.productName+'.app') : dir)
      // electron-builder also leaves work directories here (.icon-set on Linux); only an unpacked app has resources/app.
      .filter(dir=>fs.existsSync(process.platform==='darwin' ? dir : path.join(dir,'resources/app')));
  if (found.length!==1) throw Error(found.length ? '找到多个打包产物，请用 AGENTTERM_PACKAGED_APP 指定：\n'+found.join('\n') :
    '未找到打包产物，请先运行 npm run package。');
  const bundle=found[0];
  const mac=bundle.endsWith('.app');
  return { meta, bundle,
    binary: mac ? path.join(bundle,'Contents/MacOS',meta.productName) :
      path.join(bundle,process.platform==='win32' ? meta.productName+'.exe' :
        [meta.name,meta.productName].find(name=>fs.existsSync(path.join(bundle,name))) || meta.name),
    app: path.join(bundle,mac ? 'Contents/Resources/app' : 'resources/app') };
}

function inspect({meta,binary,app}) {
  assert.ok(fs.statSync(binary).isFile(),'缺少应用可执行文件：'+binary);
  for (const file of ['electron/main.cjs','electron/preload.cjs','electron/sessions.cjs','electron/worker.cjs',
    'ui-dist/index.html','LICENSE','NOTICE','node_modules/node-pty/package.json'])
    assert.ok(fs.existsSync(path.join(app,file)),'打包产物缺少 '+file);
  const packed=JSON.parse(fs.readFileSync(path.join(app,'package.json'),'utf8'));
  assert.equal(packed.version,meta.version,'打包产物版本与源码不一致，请重新打包。');
  assert.equal(require(path.join(app,'node_modules/node-pty/package.json')).version,meta.dependencies['node-pty']);
  // Test code and build tooling must never ship: the packed app has no test hooks.
  for (const name of ['Tests','Scripts','renderer','Sources','.github'])
    assert.ok(!fs.existsSync(path.join(app,name)),'打包产物不应包含 '+name);
  for (const name of Object.keys(meta.devDependencies))
    assert.ok(!fs.existsSync(path.join(app,'node_modules',name)),'打包产物不应包含开发依赖 '+name);
  console.log('PASS 打包文件清单：入口、界面、许可文件齐全，未携带测试代码和开发依赖');
}

async function outer() {
  const target=locate();
  inspect(target);
  const scratch=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-packaged-')));
  const record=path.join(scratch,'pids.json');
  const env={...process.env,ELECTRON_RUN_AS_NODE:'1',ZDOTDIR:scratch,HISTFILE:'/dev/null'};
  let code=1;
  try {
    const child=spawn(target.binary,[__filename,'--inside',target.app,scratch],{env,stdio:'inherit'});
    const timer=setTimeout(()=>{ console.error('FAIL 打包后验收超时。'); child.kill('SIGKILL'); },90000);
    code=await new Promise((resolve,reject)=>{
      child.once('error',reject);
      child.once('exit',(status,signal)=>resolve(signal ? 1 : status));
    });
    clearTimeout(timer);
  } finally {
    // Only processes this run started, matched by PID and start time, are ever signalled.
    let left=[];
    try { left=JSON.parse(fs.readFileSync(record,'utf8')); } catch {}
    for (const {pid,start} of left) if (start && started(pid)===start) {
      console.error('清理本次验收遗留的进程 '+pid);
      try { process.kill(pid,'SIGKILL'); } catch {}
      code=code || 1;
    }
    fs.rmSync(scratch,{force:true,recursive:true});
  }
  if (code) throw Error('打包后验收失败，退出码 '+code+'。');
  console.log('PASS packaged smoke');
}

// ---- Inner half: runs inside the packed Electron binary as Node. ----
function helper(app) {
  const base=path.join(app,'node_modules/node-pty');
  // Same lookup order as node-pty's loadNativeModule.
  const dir=['build/Release','build/Debug','prebuilds/'+process.platform+'-'+process.arch]
    .find(dir=>fs.existsSync(path.join(base,dir,windows ? 'conpty.node' : 'pty.node')));
  assert.ok(dir,'打包产物缺少当前平台的 pty.node（'+process.platform+'-'+process.arch+'）');
  const file=path.join(base,dir,'spawn-helper');
  if (process.platform==='darwin') {
    assert.ok(fs.statSync(file).isFile(),'缺少 spawn-helper：'+file);
    fs.accessSync(file,fs.constants.X_OK);
  }
  console.log('PASS node-pty 原生模块'+(process.platform==='darwin' ? '与 spawn-helper 可执行' : '')+'：'+path.relative(app,path.join(base,dir)));
}

async function driver(app,scratch) {
  assert.ok(process.versions.electron,'必须由打包后的 Electron 运行。');
  assert.ok(!path.relative(path.resolve(app,'../..'),process.execPath).startsWith('..'),'可执行文件不在打包产物内。');
  helper(app);
  const {Sessions}=require(path.join(app,'electron/sessions.cjs'));
  const {address}=require(path.join(app,'electron/protocol.cjs'));
  const secret=randomBytes(32).toString('hex'), id=randomUUID();
  const sessions=new Sessions(secret);
  const endpoint=address(secret,id).endpoint;
  const pids=[];
  const note=pid=>{ pids.push({pid,start:started(pid)}); fs.writeFileSync(path.join(scratch,'pids.json'),JSON.stringify(pids)); };
  let token=randomUUID(), ready=false, output='', error, exit;
  const receive=(incoming,event)=>{
    if (incoming!==token) return;
    if (event.error) error=event.error;
    if (event.ready) ready=true;
    if (event.exit!=null) exit=event.exit;
    if (event.replay || event.data) {
      output+=Buffer.from(event.replay||event.data,'base64').toString();
      sessions.ack(id,incoming);
    }
  };
  const attach=async()=>{
    await sessions.call('start',{id,token,project:scratch,agent:'shell',cols:86,rows:27},receive);
    await waitFor(()=>{ if (error) throw Error(error); return ready; },'PTY 握手');
  };
  const input=text=>sessions.call('input',{id,token,data:Buffer.from(text+'\r').toString('base64')});
  let shell, worker, stopped=false;
  try {
    await attach();
    // PowerShell on Windows, zsh or bash elsewhere: same check, each shell's own syntax.
    await input(windows ? `$env:AT_PACKAGED='live'; echo "FIRST-$($env:AT_PACKAGED)-$PID-$((Get-CimInstance Win32_Process -Filter "ProcessId=$PID").ParentProcessId)-END"` :
      'export AT_PACKAGED=live; echo FIRST-$AT_PACKAGED-$$-$PPID-END');
    let match;
    await waitFor(()=>match=/FIRST-live-(\d+)-(\d+)-END/.exec(output),'写入与读回');
    shell=Number(match[1]); worker=Number(match[2]);
    note(worker); note(shell);
    const command=commandOf(worker);
    assert.ok(command.includes(process.execPath) && command.includes(path.join(app,'electron/worker.cjs')),
      '后台进程不是打包产物里的 worker：'+command);
    console.log('PASS 打包后的 Electron '+process.versions.electron+' 启动 Shell，写入并读回（worker '+worker+'，shell '+shell+'）');

    sessions.detach();
    await delay(300);
    assert.ok(alive(shell) && alive(worker),'断开客户端后 Shell 不应退出。');
    const previous=token;
    token=randomUUID(); ready=false; output='';
    await attach();
    assert.ok(/FIRST-live-\d+-\d+-END/.test(output),'重连后缺少回放。');
    await assert.rejects(sessions.call('input',{id,token:previous,data:'YQ=='}));
    await input(windows ? 'echo "AGAIN-$($env:AT_PACKAGED)-$PID-END"' : 'echo AGAIN-$AT_PACKAGED-$$-END');
    await waitFor(()=>match=/AGAIN-live-(\d+)-END/.exec(output),'重连后读回');
    assert.equal(Number(match[1]),shell,'重连到了另一个进程。');
    console.log('PASS 断开后重连到同一进程，环境变量与回放仍在，旧连接输入被拒绝');

    assert.equal(await sessions.call('terminate',{id}),true);
    stopped=true;
    await waitFor(()=>!alive(shell) && !alive(worker),'进程结束');
    if (!windows) await waitFor(()=>!fs.existsSync(endpoint),'套接字清理');   // a named pipe is not a file
    assert.equal(await sessions.call('terminate',{id}),true);
    console.log('PASS 停止后 Shell 与后台进程均已结束，套接字已清理');
  } finally {
    if (!stopped) await sessions.call('terminate',{id}).catch(()=>{});
    sessions.detach();
    try { fs.rmdirSync(path.dirname(endpoint)); } catch {}
  }
}

const fail=error=>{ console.error('FAIL '+(inside<0 ? error.message : error.stack)); process.exit(1); };
if (inside<0) outer().catch(fail);
else {
  setTimeout(()=>fail(Error('打包后验收超时。')),75000).unref();
  driver(process.argv[inside+1],process.argv[inside+2]).then(()=>process.exit(0),fail);
}
