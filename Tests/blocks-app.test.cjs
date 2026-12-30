'use strict';
// Workbench side of command blocks (Web/app.js): the directory a shell reports
// is shown in the pane heading, and block output is routed to an assistant
// session as a draft. DOM and IPC are doubles, as in review-ui.test.cjs.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../Web/app.js'),'utf8');

const base='/Users/me/proj';
const id=n=>String(n).repeat(8)+'-'+String(n).repeat(4)+'-4'+String(n).repeat(3)+'-8'+String(n).repeat(3)+'-'+String(n).repeat(12);
const make=(n,agent,title)=>({id:id(n),base,project:base,agent,title});

async function launch(sessions) {
  const elements=new Map(), mounts=new Map();
  const node=key=>{
    if(elements.has(key)) return elements.get(key);
    const el={id:key,hidden:false,innerHTML:'',dataset:{},textContent:'',value:'',classList:{toggle(){}},
      style:{setProperty(){}},disabled:false,clientWidth:1100,scrollTop:0,isConnected:true,
      append(){},remove(){},addEventListener(){},querySelector:s=>node('selector:'+s),querySelectorAll(){return [];},
      focus(){},showModal(){this.open=true;},close(){this.open=false;}};
    elements.set(key,el);
    return el;
  };
  const document=Object.assign(node('document'),{getElementById:node,documentElement:node('html'),
    createElement(){ const item=node(Symbol()); item.firstElementChild=node(Symbol()); item.lastElementChild=node(Symbol()); return item; }});
  const window=Object.assign(node('window'),{
    async api(op){ return op==='load' ? {projects:[base],sessions,folded:[],layout:{}} : op==='status' ? {branch:'main',files:[]} : true; },
    mountTerminal(host,session,onExit,hooks) {
      const mount={session,hooks,onExit,drafts:[],head:[...elements.values()].find(el=>el.lastElementChild===host)?.firstElementChild};
      mounts.set(session.id,mount);
      return {focus(){},dispose(){},fit(){},write(text,lines){ mount.drafts.push([text,lines]); }};
    }});
  const context={document,window,alert(){},confirm:()=>true,prompt:()=>null,innerWidth:1280,crypto,console,
    requestAnimationFrame:fn=>fn(),setInterval(){},setTimeout(){},clearTimeout(){}};
  vm.runInNewContext(source.replace('init().catch(e=>{','window.pending=init().catch(e=>{')
    .replace(/\}\)\(\);\s*$/,'window.test={dispatch,active};})();'),context);
  await window.pending;
  return {mounts,dialog:node('dialog'),toast:node('toast'),...window.test};
}

test('the directory reported by a shell is shown in its heading, escaped, and never for a stale terminal',async()=>{
  const shell=make(1,'shell','终端');
  const t=await launch([shell]);
  await t.dispatch('select:'+shell.id);
  const mount=t.mounts.get(shell.id);
  assert.ok(mount.hooks&&typeof mount.hooks.cwd==='function'&&typeof mount.hooks.send==='function');
  assert.ok(!mount.head.innerHTML.includes('class="cwd'),'nothing is shown before the shell reports');
  mount.hooks.cwd(base);
  assert.ok(mount.head.innerHTML.includes('title="当前目录：/Users/me/proj">proj</span>'),mount.head.innerHTML);
  mount.hooks.cwd(base+'/src/深 层');
  assert.ok(mount.head.innerHTML.includes('>proj/src/深 层</span>'));
  mount.hooks.cwd('/var/log/nginx/sites');
  assert.ok(mount.head.innerHTML.includes('title="当前目录：/var/log/nginx/sites">…/nginx/sites</span>'));
  mount.hooks.cwd('/Users/me/project-other');
  assert.ok(mount.head.innerHTML.includes('>…/me/project-other</span>'),'a sibling whose name starts like the project is not inside it');
  mount.hooks.cwd('/tmp/<img src=x onerror=alert(1)>"\'');
  assert.ok(!/<img/.test(mount.head.innerHTML)&&mount.head.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;'),'path text is escaped');
  mount.hooks.cwd({toString:()=>'<b>'});
  assert.ok(!mount.head.innerHTML.includes('<b>'),'only strings are accepted');
  // After the process exits the heading no longer claims a directory.
  mount.onExit(0);
  assert.ok(!mount.head.innerHTML.includes('class="cwd'));
});

test('block output goes to an assistant session as a draft: asked when ambiguous, refused when none runs',async()=>{
  const shell=make(1,'shell','终端'), claude=make(2,'claude','Claude <b>'), codex=make(3,'codex','Codex');
  const t=await launch([shell,claude,codex]);
  await t.dispatch('select:'+shell.id);
  const send=t.mounts.get(shell.id).hooks.send;
  send('命令 `ls` 的输出：\nfile');
  assert.match(t.toast.textContent,/没有正在运行的助手会话/);
  assert.ok(!t.dialog.open);
  // One running assistant: it receives the draft and is brought into view.
  await t.dispatch('select:'+claude.id);
  await t.dispatch('select:'+shell.id);
  send('命令 `ls` 的输出：\nfile');
  assert.deepEqual(t.mounts.get(claude.id).drafts,[['命令 `ls` 的输出：\nfile',true]]);
  assert.equal(t.active().id,claude.id,'the assistant session is shown so the draft can be reviewed');
  assert.match(t.toast.textContent,/已填入「Claude <b>」的输入区/);
  // Two running assistants, neither next to the shell: the user chooses, and the title is escaped.
  await t.dispatch('select:'+codex.id);
  await t.dispatch('select:'+shell.id);
  send('second');
  assert.ok(t.dialog.open);
  assert.ok(t.dialog.innerHTML.includes('data-act="share:'+claude.id+'"')&&t.dialog.innerHTML.includes('data-act="share:'+codex.id+'"'));
  assert.ok(t.dialog.innerHTML.includes('Claude &lt;b&gt;')&&!t.dialog.innerHTML.includes('Claude <b>'));
  assert.equal(t.mounts.get(codex.id).drafts.length,0,'nothing is sent until a session is chosen');
  await t.dispatch('share:'+codex.id);
  assert.deepEqual(t.mounts.get(codex.id).drafts,[['second',true]]);
  await t.dispatch('share:'+codex.id);
  assert.equal(t.mounts.get(codex.id).drafts.length,1,'a choice is used once');
  await t.dispatch('share:'+shell.id);
  assert.equal(t.mounts.get(shell.id).drafts.length,0,'a shell is never a target');
  // Exited assistants are not offered.
  t.mounts.get(claude.id).onExit(0);
  await t.dispatch('select:'+shell.id);
  send('third');
  assert.deepEqual(t.mounts.get(codex.id).drafts.at(-1),['third',true]);
  send({toString:()=>'x'});
  send('');
  assert.equal(t.mounts.get(codex.id).drafts.length,2);
});
