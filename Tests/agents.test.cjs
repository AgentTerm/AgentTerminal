const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {commands,launch,reporting}=require('../electron/terminal.cjs');

// Stand-in executables only. No real assistant is started.
function run(agent) {
  return new Promise((resolve,reject)=>{
    let text='';
    const terminal=launch({agent,project:os.tmpdir(),cols:80,rows:24});
    const timer=setTimeout(()=>{terminal.kill();reject(Error('没有输出：'+text));},8000);
    terminal.onData(data=>{text+=Buffer.from(data).toString();});
    terminal.onExit(()=>{clearTimeout(timer);resolve(text);});
  });
}

test('Grok Build prefers grok and falls back to the pre-rename cursor-agent',{skip:process.platform==='win32'},async()=>{
  const bin=fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-agents-')), saved=process.env.PATH;
  const fake=(name,word)=>fs.writeFileSync(path.join(bin,name),'#!/bin/sh\necho '+word+' "$#"\n',{mode:0o755});
  process.env.PATH=bin+':'+saved;
  try {
    assert.deepEqual(commands.grok,['grok','cursor-agent']);
    fake('cursor-agent','LEGACY');
    assert.match(await run('grok'),/LEGACY 0/);
    fake('grok','RENAMED');
    assert.match(await run('grok'),/RENAMED 0/,'the new name wins and no arguments are injected');
    assert.deepEqual(reporting('grok',path.join(bin,'grok'),{}),[],'no configuration is injected for Grok Build');
    assert.throws(()=>launch({agent:'agent',project:os.tmpdir(),cols:80,rows:24}),/不支持的终端类型/);
    assert.throws(()=>launch({agent:'__proto__',project:os.tmpdir(),cols:80,rows:24}),/不支持的终端类型/);
  } finally {
    process.env.PATH=saved;
    fs.rmSync(bin,{recursive:true,force:true});
  }
});
