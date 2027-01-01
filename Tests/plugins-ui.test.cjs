'use strict';
// What the window does with plugin contributions: assistants in the lists, sessions whose plugin
// is gone, themes, command snippets and session templates. DOM and IPC are doubles: no PTY.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname,'../Web/app.js'),'utf8');
const settle = async () => { for (let i=0;i<8;i++) await new Promise(resolve=>setImmediate(resolve)); };

const base='/tmp/项目 一';
const id=n=>String(n).repeat(8)+'-'+String(n).repeat(4)+'-4'+String(n).repeat(3)+'-8'+String(n).repeat(3)+'-'+String(n).repeat(12);
const aider='Octo/Demo:aider';
const ansi=Array.from({length:16},(_,n)=>'#0000'+n.toString(16).padStart(2,'0'));
// The shape electron/plugins/registry.cjs answers pluginList with.
const data=(extra={})=>({plugins:[],online:true,contributions:{
  agents:[{key:aider,plugin:'Octo/Demo',id:'aider',name:'Aider <b>',icon:'M4 4h16v16H4z'},
    {key:'Octo/Demo:plain',plugin:'Octo/Demo',id:'plain',name:'Plain'}],
  languageServers:[{key:'Octo/Demo:kotlin',plugin:'Octo/Demo',id:'kotlin',languages:['kotlin']}],
  themes:[{key:'Octo/Demo:dawn',plugin:'Octo/Demo',id:'dawn',name:'Dawn',appearance:'dark',
    colors:{bg:'#101010',accent:'#ABC',ink:'#ffffff80'},terminal:{background:'#101010',ansi},editor:{comment:'#777777'}}],
  snippets:[{key:'Octo/Demo:watch',plugin:'Octo/Demo',id:'watch',title:'监听 <测试>',command:'npm test -- --watch'}],
  templates:[{key:'Octo/Demo:duo',plugin:'Octo/Demo',id:'duo',name:'助手 + 测试',split:true,
    sessions:[{agent:aider,title:'助手'},{agent:'shell'},{agent:'claude',title:'第三个'}]}],
  commands:[{key:'Octo/Demo:sync',plugin:'Octo/Demo',id:'sync',title:'同步看板'}],panels:[],...extra}});

async function launch(saved,plugins,handlers={}) {
  const calls=[], elements=new Map(), styles=new Map(), typed=[], mounted=[], themes={terminal:[],editor:[],languages:[]};
  const node=key=>{
    if (elements.has(key)) return elements.get(key);
    const el={id:key,hidden:false,innerHTML:'',dataset:{},textContent:'',value:'',classList:{toggle(){},add(){},remove(){}},
      style:{setProperty(name,value){if (key==='html') styles.set(name,value);}},disabled:false,clientWidth:1100,scrollTop:0,isConnected:true,
      append(){},remove(){},addEventListener(){},querySelector:s=>node('selector:'+s),querySelectorAll(){return [];},focus(){},
      showModal(){this.open=true;},close(){this.open=false;}};
    elements.set(key,el);
    return el;
  };
  const document=Object.assign(node('document'),{getElementById:node,documentElement:node('html'),
    createElement(){const item=node(Symbol());item.firstElementChild=node(Symbol());item.lastElementChild=node(Symbol());return item;}});
  const defaults={load:()=>saved,store:()=>true,terminate:()=>true,list:()=>[],view:()=>true,status:()=>({branch:'main',files:[]}),diff:()=>''};
  const window=Object.assign(node('window'),{
    agentTermPluginData:plugins,
    async api(op,args={}) {
      calls.push([op,structuredClone(args)]);
      const handler=handlers[op] || defaults[op];
      if (!handler) throw new Error('unexpected operation '+op);
      return handler(args);
    },
    agentTermTerminalTheme:theme=>themes.terminal.push(theme),
    agentTermEditor:{theme:theme=>themes.editor.push(theme),serveLanguages:list=>themes.languages.push(list)},
    mountTerminal(host,session){
      mounted.push(session.agent);
      return {focus(){},dispose(){},fit(){},write(text,lines){typed.push([session.id,text,lines]);}};
    }
  });
  const context={document,window,alert(){},confirm:()=>true,prompt:()=>null,innerWidth:1280,
    crypto,console,requestAnimationFrame:fn=>fn(),setInterval(){},setTimeout(){},clearTimeout(){}};
  const instrumented=source.replace('init().catch(e=>{','window.pending=init().catch(e=>{')
    .replace(/\}\)\(\);\s*$/,`window.test={dispatch,active,running,phase,all:()=>sessions,pair:()=>pair,now:()=>current,layout:()=>layout};})();`);
  vm.runInNewContext(instrumented,context);
  await window.pending;
  return {node,window,calls,styles,typed,mounted,themes,html:name=>node(name).innerHTML,
    ops:()=>calls.map(([op])=>op),last:op=>calls.filter(([name])=>name===op).at(-1)?.[1],...window.test};
}
const shell=(n,extra={})=>({id:id(n),base,project:base,agent:'shell',title:'会话'+n,...extra});

test('without plugin data the window behaves as before and asks the main process for nothing new',async()=>{
  for (const plugins of [undefined,null,'x',{contributions:{agents:'no',themes:[null,5,{key:1}]}}]) {
    const t=await launch({projects:[base],sessions:[shell(1)],layout:{theme:'Octo/Demo:dawn'}},plugins);
    assert.deepEqual(t.ops(),['load']);
    assert.equal((t.html('welcome').match(/data-act="quick:/g) || []).length,5);
    assert.equal(t.styles.get('--bg'),'','a theme whose plugin is missing falls back to the built-in colours');
    await t.dispatch('search');
    assert.doesNotMatch(t.html('results'),/主题：|命令片段|会话模板/);
  }
});

test('plugin assistants appear in quick start and in the new-session dialog, escaped, and start by key',async()=>{
  const t=await launch({projects:[base],sessions:[]},data());
  assert.deepEqual(t.ops(),['load']);
  const welcome=t.html('welcome');
  assert.match(welcome,/data-act="quick:5">.*Aider &lt;b&gt;/);
  assert.match(welcome,/data-act="quick:6">.*Plain/);
  assert.match(welcome,/<path d="M4 4h16v16H4z"\/>/);
  assert.doesNotMatch(welcome,/Aider <b>/);
  await t.dispatch('quick:5');
  assert.match(t.html('dialog'),/class="active" data-act="agent:5"/);
  assert.match(t.html('dialog'),/data-act="agent:6"/);
  t.node('project').value='0';
  await t.dispatch('create');
  assert.equal(t.active().agent,aider);
  assert.equal(t.active().title,'Aider <b> · 1');
  assert.deepEqual(t.mounted,[aider]);
  assert.match(t.html('projects'),/Aider &lt;b&gt; · 1/);
  // Like the other assistants without hooks: only online, notified or exited.
  assert.equal(t.phase(t.active()).key,'online');
  assert.match(t.phase(t.active()).hint,/此助手不上报工作状态/);
  t.window.agentTermStatus(t.active().id,{agent:'',state:'attention',unread:true,turn:0,tool:'',source:'osc',since:0});
  assert.equal(t.phase(t.active()).key,'attention');
  assert.equal(t.last('store').state.sessions[0].agent,aider);
  await t.dispatch('search');
  t.node('query').value='aider';
  t.node('query').oninput();
  assert.match(t.html('results'),/Aider &lt;b&gt; · 1/);
});

test('an icon or key that does not match its pattern never reaches the page',async()=>{
  const t=await launch({projects:[base],sessions:[]},data({agents:[
    {key:'Octo/Demo:bad',plugin:'Octo/Demo',id:'bad',name:'Bad',icon:'M0 0"/><script>alert(1)</script>'},
    {key:'"><img src=x>',plugin:'x',id:'y',name:'Injected'},{key:'claude',plugin:'x',id:'y',name:'Shadow'}]}));
  const welcome=t.html('welcome');
  assert.equal((welcome.match(/data-act="quick:/g) || []).length,6);
  assert.doesNotMatch(welcome,/script|Injected|Shadow|<img/);
  assert.match(welcome,/Bad/);
});

test('a session whose plugin is off or removed stays listed, cannot start, and says why',async()=>{
  const gone={id:id(1),base,project:base,agent:'Gone/Plugin:tool',title:'旧会话'};
  const t=await launch({projects:[base],sessions:[gone,shell(2),{...shell(3),agent:'not a key'}]},data());
  assert.deepEqual(t.all().map(s=>s.agent),['Gone/Plugin:tool','shell'],'a stored agent that is neither built-in nor a plugin key is dropped');
  assert.match(t.html('projects'),/旧会话/);
  assert.equal(t.phase(t.all()[0]).key,'off');
  assert.match(t.phase(t.all()[0]).hint,/插件已停用或已卸载/);
  await t.dispatch('select:'+id(1));
  assert.deepEqual(t.mounted,[],'nothing is started for it');
  assert.deepEqual(t.ops().filter(op=>op==='start'),[]);
  const item=t.running.get(id(1));
  assert.match(item.host.innerHTML,/插件已停用或已卸载/);
  assert.match(item.head.innerHTML,/data-act="restart:/);
  const p=t.phase(t.all()[0]);
  assert.deepEqual([p.key,p.need],['off',false],'it is not counted as a failure that needs attention');
  await t.dispatch('sessionInfo:'+id(1));
  assert.match(t.html('dialog'),/tool（插件不可用） · 插件已停用或已卸载/);
  await t.dispatch('search');
  assert.match(t.html('results'),/tool（插件不可用）/);
  // The plugin comes back: the same session can be started again.
  t.window.agentTermPlugins(data({agents:[{key:'Gone/Plugin:tool',plugin:'Gone/Plugin',id:'tool',name:'Tool'}]}));
  await t.dispatch('restart:'+id(1));
  assert.deepEqual(t.mounted,['Gone/Plugin:tool']);
  // And goes again while the session runs: the live terminal is left alone.
  t.window.agentTermPlugins(data({agents:[]}));
  assert.equal(t.phase(t.all()[0]).key,'online');
  await t.dispatch('new');
  assert.equal((t.html('dialog').match(/data-act="agent:/g) || []).length,5);
});

test('themes: checked colours become CSS variables, terminal and editor follow, and the choice is saved',async()=>{
  const t=await launch({projects:[base],sessions:[]},data());
  assert.equal(t.styles.get('--bg'),'');
  assert.deepEqual(t.themes.terminal,[undefined]);
  await t.dispatch('search');
  assert.match(t.html('results'),/data-act="theme:-1".*主题：默认.*当前主题/s);
  assert.match(t.html('results'),/data-act="theme:0".*主题：Dawn/s);
  await t.dispatch('theme:0');
  assert.deepEqual([t.styles.get('--bg'),t.styles.get('--mint'),t.styles.get('--ink'),t.styles.get('--side')],['#101010','#abc','#ffffff80','']);
  assert.deepEqual(t.themes.terminal.at(-1),{background:'#101010',ansi});
  assert.deepEqual(t.themes.editor.at(-1).editor,{comment:'#777777'});
  assert.deepEqual(t.window.agentTermPluginState.languages,['kotlin']);
  assert.deepEqual(t.themes.languages.at(-1),['kotlin']);
  assert.equal(t.last('store').state.layout.theme,'Octo/Demo:dawn');
  assert.match(t.node('toast').textContent,/Dawn/);
  // The plugin is switched off: back to the built-in look at once, the choice is kept for its return.
  t.window.agentTermPlugins(data({themes:[]}));
  assert.equal(t.styles.get('--bg'),'');
  assert.equal(t.themes.editor.at(-1),null);
  assert.equal(t.layout().theme,'Octo/Demo:dawn');
  t.window.agentTermPlugins(data());
  assert.equal(t.styles.get('--bg'),'#101010');
  await t.dispatch('theme:-1');
  assert.deepEqual([t.styles.get('--bg'),t.styles.get('--mint')],['','']);
  assert.equal(t.last('store').state.layout.theme,'');

  // Restored at launch, and values that are not hex colours are never written to a style.
  const evil={key:'Octo/Demo:evil',plugin:'Octo/Demo',id:'evil',name:'Evil',colors:{bg:'red;background:url(https://x/y)',side:'#12',panel:'url(x)',
    tile:'var(--x)',line:5,muted:null,ink:'#fff}body{display:none',accent:'#00ff00',junk:'#ffffff'}};
  const r=await launch({projects:[base],sessions:[],layout:{theme:'Octo/Demo:evil'}},data({themes:[evil]}));
  assert.deepEqual(Object.fromEntries(r.styles),{'--bg':'','--side':'','--panel':'','--tile':'','--line':'','--muted':'','--ink':'','--mint':'#00ff00','--red':'','--green':'',
    '--left':r.styles.get('--left'),'--right':r.styles.get('--right')});
});

test('a snippet is typed into the current shell as a draft and never sent to an assistant',async()=>{
  const t=await launch({projects:[base],sessions:[shell(1),{id:id(2),base,project:base,agent:'claude',title:'助手'}]},data());
  await t.dispatch('search');
  assert.match(t.html('results'),/data-act="snippet:0".*监听 &lt;测试&gt;.*npm test -- --watch/s);
  t.node('query').value='watch';
  t.node('query').oninput();
  assert.match(t.html('results'),/snippet:0/);
  assert.doesNotMatch(t.html('results'),/theme:0/);
  await t.dispatch('snippet:0');
  assert.match(t.node('toast').textContent,/请先选中一个正在运行的 Shell 会话/);
  await t.dispatch('select:'+id(2));
  await t.dispatch('snippet:0');
  assert.deepEqual(t.typed,[],'an assistant session is not a shell prompt');
  await t.dispatch('select:'+id(1));
  await t.dispatch('snippet:0');
  // One argument: the terminal's draft mode, which replaces control characters and sends no Return.
  assert.deepEqual(t.typed,[[id(1),'npm test -- --watch',undefined]]);
  assert.deepEqual(t.ops().filter(op=>op==='input'),[]);
  await t.dispatch('snippet:7');
  assert.equal(t.typed.length,1);
  // Beside an assistant, the shell in the other half takes it.
  await t.dispatch('select:'+id(2));
  await t.dispatch('pair:'+id(1));
  await t.dispatch('snippet:0');
  assert.equal(t.typed.at(-1)[0],id(1));
});

test('a template creates its sessions in the project and shows the first two side by side',async()=>{
  const t=await launch({projects:[base,'/tmp/other'],sessions:[]},data());
  await t.dispatch('new:1');
  assert.match(t.html('dialog'),/data-act="template:0".*助手 \+ 测试/s);
  t.node('dialog').open=true;
  t.node('project').value='1';
  await t.dispatch('template:0');
  assert.equal(t.node('dialog').open,false);
  assert.deepEqual(t.all().map(s=>[s.agent,s.title,s.base,s.project]),[[aider,'助手','/tmp/other','/tmp/other'],['shell','Shell','/tmp/other','/tmp/other'],['claude','第三个','/tmp/other','/tmp/other']]);
  assert.deepEqual([t.now(),t.pair()],[t.all()[0].id,t.all()[1].id]);
  assert.deepEqual(t.mounted,[aider,'shell'],'only the sessions on screen are started');
  assert.deepEqual(t.typed,[],'a template types nothing');
  assert.equal(t.last('store').state.sessions.length,3);
  // An assistant the template names is gone: the rest is still created.
  t.window.agentTermPlugins(data({agents:[],templates:[{key:'Octo/Demo:duo',plugin:'Octo/Demo',id:'duo',name:'残缺',split:false,
    sessions:[{agent:aider},{agent:'shell',title:'x'.repeat(90)}]}]}));
  t.node('dialog').open=false;
  await t.dispatch('template:0');
  assert.equal(t.all().length,4);
  assert.deepEqual([t.all()[0].agent,t.all()[0].title.length,t.pair()],['shell',60,'']);
  await t.dispatch('template:9');
  assert.equal(t.all().length,4);
});

test('a plugin command is passed to the main process by plugin and id',async()=>{
  const t=await launch({projects:[base],sessions:[]},data(),{pluginCommand:()=>true});
  await t.dispatch('search');
  assert.match(t.html('results'),/data-act="plugCommand:0".*同步看板/s);
  await t.dispatch('plugCommand:0');
  assert.deepEqual(t.last('pluginCommand'),{id:'Octo/Demo',command:'sync'});
});
