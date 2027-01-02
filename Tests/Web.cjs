'use strict';
// Offline renderer state tests. This is a DOM/IPC double, not a WKWebView
// rendering test. No commands are sent to a live PTY and no projects are read.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname,'../Web/app.js'),'utf8');
const settle = () => new Promise(resolve=>setImmediate(resolve));

async function launch(saved = {}) {
  const calls=[], elements=new Map(), listeners={};
  let lastSaved;
  const node=id=>{
    if(elements.has(id))return elements.get(id);
    const el={
      id, hidden:false, innerHTML:'', dataset:{}, textContent:'', value:'',
      classList:{toggle(){}}, style:{setProperty(){}}, disabled:false,
      clientWidth:1100, scrollTop:0, isConnected:true,
      append(){}, before(){}, remove(){}, addEventListener(key,fn){listeners[key]=fn},
      querySelector:s=>node('selector:'+s), querySelectorAll(){return []},
      focus(){}, showModal(){this.open=true}, close(){this.open=false}
    };
    elements.set(id,el);
    return el;
  };
  const document=Object.assign(node('document'),{
    getElementById:node,
    documentElement:node('html'),
    createElement(){
      const item=node(Symbol());
      item.firstElementChild=node(Symbol());
      item.lastElementChild=node(Symbol());
      return item;
    }
  });
  const window=Object.assign(node('window'),{
    allowConfirm:true,
    async api(op,args){
      calls.push(op);
      switch(op) {
        case 'load': return saved;
        case 'store': lastSaved=structuredClone(args.state); return true;
        case 'openProject': return '/tmp/project';
        case 'list': return [{name:'<data>',path:'a',dir:false}];
        case 'read': return {text:'a\r\nb',version:'v1'};
        case 'save':
          assert.equal(args.version,'v1');
          assert.equal(args.text,'ok\r\na');
          if(window.conflict)throw new Error('conflict');
          return {version:'v2'};
        case 'status': return {branch:'main',files:[
          {path:'x',unstaged:true,kind:'M'}, {path:'y',staged:true,kind:'A'}
        ]};
        case 'diff': return '@@ -1,2 +3,2 @@\n+<div>\n-c';
        case 'worktree': return '/tmp/wt';
        case 'terminate':
          if(window.stopFails)throw new Error('stop failed');
          return true;
        case 'stage': assert.equal(args.path,'x'); return true;
        case 'commit': assert.equal(args.message,'done'); return true;
        default: throw new Error('unexpected operation '+op);
      }
    },
    mountTerminal(_host,session){
      calls.push('mount:'+session.agent);
      return {focus(){},dispose(){calls.push('dispose')},fit(){},
        write(line){window.quoted=line}};
    }
  });
  const context={
    document,window,alert:console.warn,confirm:()=>window.allowConfirm,
    prompt:()=> 'review\ncomment\x1b',innerWidth:1280,crypto,console,
    requestAnimationFrame:fn=>fn(),setInterval(){},setTimeout(){},clearTimeout(){}
  };
  // Expose private handlers in this in-memory test copy only.
  const instrumented=source
    .replace('init().catch(e=>{','window.pending=init().catch(e=>{')
    .replace(/\}\)\(\);\s*$/,'window.test={dispatch,active,workspace,running};})();');
  vm.runInNewContext(instrumented,context);
  await window.pending;
  return {node,window,calls,listeners,snapshot:()=>lastSaved,...window.test};
}

(async()=>{
  const t=await launch();
  const {dispatch:go,active,workspace,running,node,window,calls}=t;
  assert(node('welcome').innerHTML.includes('Claude Code'));
  assert.deepEqual(calls,['load']);
  await go('quick:0');
  assert(node('dialog').innerHTML.includes('新建会话'));
  node('title').value='<test>';
  node('project').value='0';
  await go('create');
  assert.equal(running.size,1);
  assert.equal(active().agent,'claude');
  assert(node('projects').innerHTML.includes('&lt;test&gt;'));
  assert(node('tree').innerHTML.includes('&lt;data&gt;'));

  await go('path:0');
  const f=workspace(active()).file;
  assert.equal(f.path,'a');
  node('text').value='ok\na';
  node('text').oninput();
  assert(window.agentTermHasDrafts());
  window.allowConfirm=false;
  await go('close');
  assert.equal(running.size,1);
  assert(!calls.includes('terminate'));
  window.allowConfirm=true;
  window.conflict=true;
  await assert.rejects(go('save'),/conflict/);
  assert(window.agentTermHasDrafts());
  window.conflict=false;
  await go('save');
  assert.equal(f.version,'v2');
  assert(!window.agentTermHasDrafts());

  await go('review');
  await settle();
  const [x]=workspace(active()).flow.items;
  assert(x.el.innerHTML.includes('&lt;div&gt;'));
  await go('comment:'+x.id+'-1');
  assert(window.quoted.includes('x:3'));
  assert(!/[\x00-\x1F]/.test(window.quoted));
  const original=active().id;
  await go('stage:'+x.id);
  node('commit').value='done';
  node('commit').oninput({target:node('commit')});
  await go('commit');
  await go('newPair');
  assert.equal(running.size,2);
  await go('split');
  window.stopFails=true;
  await assert.rejects(go('close:'+original),/stop failed/);
  assert.equal(running.size,2);
  window.stopFails=false;
  await go('close:'+original);
  assert.equal(running.size,1);
  assert.equal(calls.filter(c=>c==='dispose').length,1);
  await go('close');
  await go('new');
  node('project').value='0';
  await go('mode:1',{parentNode:{children:[]}});
  await go('create');
  assert.equal(active().project,'/tmp/wt');
  const state=t.snapshot();
  assert(!JSON.stringify(state).includes('review comment'));
  const restored=await launch(state);
  assert.deepEqual(restored.calls,['load'],'launch must not auto-start saved commands');
  await restored.dispatch('close:'+state.sessions[0].id);
  assert.deepEqual(restored.calls,['load','treeStatus','terminate','store']);
  console.log('Web state tests passed (mock DOM/IPC, no graphical rendering)');
})().catch(error=>{console.error(error);process.exitCode=1});
