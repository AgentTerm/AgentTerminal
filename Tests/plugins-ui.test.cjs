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
  // mounts: what each terminal was given. paste.on: whether the program asked for bracketed paste.
  const mounts=new Map(), paste={on:true};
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
    mountTerminal(host,session,onExit,hooks){
      mounted.push(session.agent);
      mounts.set(session.id,{onExit,hooks});
      return {focus(){},dispose(){},fit(){},write(text,lines){typed.push([session.id,text,lines]);},pastes:()=>paste.on};
    }
  });
  const context={document,window,alert(){},confirm:()=>true,prompt:()=>null,innerWidth:1280,
    crypto,console,requestAnimationFrame:fn=>fn(),setInterval(){},setTimeout(){},clearTimeout(){}};
  const instrumented=source.replace('init().catch(e=>{','window.pending=init().catch(e=>{')
    .replace(/\}\)\(\);\s*$/,`window.test={dispatch,active,running,phase,all:()=>sessions,pair:()=>pair,now:()=>current,layout:()=>layout};})();`);
  vm.runInNewContext(instrumented,context);
  await window.pending;
  return {node,window,calls,styles,typed,mounted,mounts,paste,themes,html:name=>node(name).innerHTML,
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
    '--left':r.styles.get('--left'),'--right':r.styles.get('--right'),
    ...Object.fromEntries([...r.styles].filter(([name])=>name.startsWith('--pane-')))});
});

test('a light theme marks the page, tells the editor and gives the terminal dark text even when it names no terminal colours',async()=>{
  const paper={key:'Octo/Demo:paper',plugin:'Octo/Demo',id:'paper',name:'Paper',appearance:'light',colors:{bg:'#FFFFFF',ink:'#1f2328',accent:'#0969da'}};
  const full={...paper,key:'Octo/Demo:full',id:'full',terminal:{background:'#fdf6e3'}};
  const t=await launch({projects:[base],sessions:[],layout:{theme:'Octo/Demo:paper'}},data({themes:[paper,full,data().contributions.themes[0]]}));
  const html=t.node('html'), terminal=[];
  // Copied out of the page's realm, so that plain comparison works.
  t.window.agentTermTerminalTheme=(theme,light)=>terminal.push([theme&&{...theme},light]);
  assert.equal(html.dataset.appearance,'light');
  assert.equal(t.themes.editor.at(-1).appearance,'light');
  // The window's own colours stand in for the terminal's, and the terminal's own win over those.
  t.window.agentTermPlugins(data({themes:[paper,full,data().contributions.themes[0]]}));
  assert.deepEqual(terminal.at(-1),[{background:'#ffffff',foreground:'#1f2328',cursor:'#0969da'},true]);
  await t.dispatch('search');
  await t.dispatch('theme:1');
  assert.deepEqual(terminal.at(-1),[{background:'#fdf6e3',foreground:'#1f2328',cursor:'#0969da'},true]);
  // A dark theme and the built-in look take the mark off again.
  await t.dispatch('theme:2');
  assert.ok(!('appearance' in html.dataset));
  assert.deepEqual([t.themes.editor.at(-1).appearance,terminal.at(-1)[1]],['dark',false]);
  await t.dispatch('theme:1');
  assert.equal(html.dataset.appearance,'light');
  await t.dispatch('theme:-1');
  assert.ok(!('appearance' in html.dataset));
  assert.deepEqual([t.themes.editor.at(-1),terminal.at(-1)],[null,[undefined,false]]);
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

const claude=(n,extra={})=>({id:id(n),base,project:base,agent:'claude',title:'助手'+n,...extra});
const snip=(name,extra)=>({key:'Octo/Demo:'+name,plugin:'Octo/Demo',id:name,title:name,...extra});

test('a snippet goes to the kind of session its target names, and says so when none fits',async()=>{
  const snippets=[snip('prompt',{text:'请审阅改动',target:'agent'}),snip('either',{command:'echo hi',target:'any'}),snip('plain',{command:'ls'}),
    snip('odd',{command:'ls',target:'everything'})];
  const t=await launch({projects:[base],sessions:[shell(1),claude(2)]},data({snippets}));
  await t.dispatch('select:'+id(1));
  await t.dispatch('snippet:0');
  assert.match(t.node('toast').textContent,/只填入助手会话/);
  await t.dispatch('snippet:1');
  assert.deepEqual(t.typed.splice(0),[[id(1),'echo hi',undefined]],'any: the shell that is current');
  assert.match(t.node('toast').textContent,/检查后按回车执行/);
  await t.dispatch('select:'+id(2));
  await t.dispatch('snippet:0');
  await t.dispatch('snippet:1');
  // An assistant reads keys, so even one line reaches it as a paste: the third argument.
  assert.deepEqual(t.typed.splice(0),[[id(2),'请审阅改动',true],[id(2),'echo hi',true]]);
  assert.match(t.node('toast').textContent,/已填入「助手2」，检查后按回车发送/);
  await t.dispatch('snippet:2');
  await t.dispatch('snippet:3');
  assert.deepEqual(t.typed,[],'shell snippets, and a target the window does not know, stay out of an assistant');
  assert.match(t.node('toast').textContent,/只填入 Shell 会话/);
  // In a split the half of the right kind takes it, whichever is current.
  await t.dispatch('pair:'+id(1));
  await t.dispatch('snippet:2');
  await t.dispatch('snippet:0');
  assert.deepEqual(t.typed.splice(0),[[id(1),'ls',undefined],[id(2),'请审阅改动',true]]);
  assert.deepEqual(t.ops().filter(op=>op==='input'),[],'nothing is ever sent as input: no Return');
  // No session at all.
  const none=await launch({projects:[base],sessions:[]},data({snippets}));
  await none.dispatch('snippet:1');
  assert.match(none.node('toast').textContent,/请先选中一个正在运行的会话/);
});

test('a multi-line snippet is one bracketed paste, or nothing when the terminal would run it line by line',async()=>{
  const text='第一行\r\n\t第二行\n\n';
  const t=await launch({projects:[base],sessions:[shell(1)]},data({snippets:[snip('many',{text,target:'any'}),snip('one',{text:'只有一行\n',target:'any'})]}));
  t.paste.on=false;
  await t.dispatch('select:'+id(1));
  await t.dispatch('snippet:0');
  assert.deepEqual(t.typed,[],'refused, not flattened and not typed line by line');
  assert.match(t.node('toast').textContent,/没有开启括号粘贴.*已取消/);
  await t.dispatch('snippet:1');
  assert.deepEqual(t.typed.splice(0),[[id(1),'只有一行',undefined]],'one line needs no paste mode; its line break is dropped');
  t.paste.on=true;
  await t.dispatch('snippet:0');
  // The second argument asks the terminal to keep line breaks inside the paste. No trailing line break.
  assert.deepEqual(t.typed,[[id(1),'第一行\n\t第二行',true]]);
});

test('an assistant takes a snippet only as one paste, and not while it waits for an answer',async()=>{
  const snippets=[snip('one',{text:'y',target:'agent'}),snip('many',{text:'第一行\n第二行',target:'any'}),snip('plain',{command:'ls'})];
  const t=await launch({projects:[base],sessions:[shell(1),claude(2)]},data({snippets}));
  const status=state=>t.window.agentTermStatus(id(2),{agent:'claude',state,unread:false,turn:1,tool:'',source:'hook',since:0});
  await t.dispatch('select:'+id(1));
  await t.dispatch('select:'+id(2));
  // Without bracketed paste each character would be a key of its own: one line is refused like several.
  t.paste.on=false;
  await t.dispatch('snippet:0');
  assert.deepEqual(t.typed,[],'a single line is not typed into an assistant');
  assert.match(t.node('toast').textContent,/「助手2」的终端没有开启括号粘贴，片段无法作为一次粘贴填入，已取消。/);
  await t.dispatch('snippet:1');
  assert.deepEqual(t.typed,[]);
  assert.match(t.node('toast').textContent,/多行片段无法作为一次粘贴填入/);
  // A shell is as before: one line needs no paste mode.
  await t.dispatch('select:'+id(1));
  await t.dispatch('snippet:2');
  assert.deepEqual(t.typed.splice(0),[[id(1),'ls',undefined]]);
  await t.dispatch('select:'+id(2));
  t.paste.on=true;
  // A question takes single keys: "y" put there would be the answer.
  for (const state of ['approval']) {
    status(state);
    await t.dispatch('snippet:0');
    await t.dispatch('snippet:1');
    assert.deepEqual(t.typed,[],state);
    assert.match(t.node('toast').textContent,/「助手2」正在等待你的审批，片段没有填入。/);
  }
  // Said before the paste mode is looked at: the user learns what is in the way now.
  t.paste.on=false;
  await t.dispatch('snippet:0');
  assert.match(t.node('toast').textContent,/正在等待你的审批/);
  t.paste.on=true;
  // A notice may only mean that a turn ended; the text arrives as a paste, so it is let through.
  for (const state of ['working','input','attention','']) {
    status(state);
    await t.dispatch('snippet:0');
    assert.deepEqual(t.typed.splice(0),[[id(2),'y',true]],state);
  }
  await t.dispatch('snippet:1');
  assert.deepEqual(t.typed.splice(0),[[id(2),'第一行\n第二行',true]]);
  // The shell beside a waiting assistant still takes what is meant for a shell; its own state is not an assistant's.
  status('approval');
  await t.dispatch('pair:'+id(1));
  await t.dispatch('snippet:2');
  assert.deepEqual(t.typed.splice(0),[[id(1),'ls',undefined]]);
  assert.deepEqual(t.ops().filter(op=>op==='input'),[],'nothing is ever sent as input: no Return');
});

test('parameters are asked for in a form, filled in once, and cleaned like any other typed text',async()=>{
  const snippets=[snip('port',{title:'端口 <b>',description:'谁在 <监听>',command:'lsof -iTCP:{{port}} -s {{state}} {{port}} {{.Go}} {{unknown}}',
    params:[{name:'port',label:'端口 "号"',default:'30"00'},{name:'state'},{name:'bad name',label:'x'}]}),snip('plain',{command:'ls'})];
  const t=await launch({projects:[base],sessions:[shell(1),claude(2)]},data({snippets}));
  await t.dispatch('select:'+id(2));
  await t.dispatch('snippet:0');
  assert.ok(!t.node('dialog').open,'no form when there is nowhere to put the result');
  await t.dispatch('select:'+id(1));
  await t.dispatch('snippet:0');
  const form=t.html('dialog');
  assert.equal(t.node('dialog').open,true);
  assert.match(form,/端口 &lt;b&gt;.*谁在 &lt;监听&gt;/s);
  assert.match(form,/id="snipParam0" aria-label="端口 &quot;号&quot;" value="30&quot;00"/);
  assert.match(form,/<h4>state<\/h4><input class="field" id="snipParam1"/);
  assert.doesNotMatch(form,/snipParam2|bad name|<b>/);
  assert.match(form,/data-act="snippetFill"/);
  assert.deepEqual(t.typed,[],'nothing is filled in before the form is confirmed');
  // A value that looks like a placeholder or carries control characters is text, nothing more.
  t.node('snipParam0').value=' 80\u001b[201~\r\n80 ';
  t.node('snipParam1').value='{{port}}';
  await t.dispatch('snippetFill');
  assert.deepEqual(t.typed.splice(0),[[id(1),'lsof -iTCP:80 [201~ 80 -s {{port}} 80 [201~ 80 {{.Go}} {{unknown}}',undefined]]);
  assert.equal(t.node('dialog').open,false);
  // Confirming twice, or after the plugin changed, fills in nothing.
  await t.dispatch('snippetFill');
  assert.deepEqual(t.typed,[]);
  await t.dispatch('snippet:0');
  t.window.agentTermPlugins(data({snippets:[snippets[1]]}));
  await t.dispatch('snippetFill');
  assert.deepEqual(t.typed,[],'the form belonged to a snippet that is gone');
  assert.match(t.node('toast').textContent,/已不可用/);
  await t.dispatch('snippet:0');
  assert.deepEqual(t.typed.splice(0),[[id(1),'ls',undefined]],'a snippet without parameters is filled in at once');
});

test('snippets are found by title, group, description and text, and shown escaped',async()=>{
  const snippets=[snip('a',{title:'新分支',group:'Git <x>',description:'从 main 拉出',command:'git switch -c {{b}}',params:[{name:'b'}]}),
    snip('b',{title:'审阅',group:'提示词',target:'agent',text:'\n  请阅读 <diff>\n然后回答'}),snip('c',{title:'列表',command:'ls -la'})];
  const t=await launch({projects:[base],sessions:[shell(1)]},data({snippets}));
  await t.dispatch('search');
  const all=t.html('results');
  assert.match(all,/snippet:0.*新分支<small>命令片段 · Git &lt;x&gt; · 从 main 拉出<\/small>/s);
  assert.match(all,/snippet:1.*审阅<small>提示词片段 · 提示词 · 请阅读 &lt;diff&gt;<\/small>/s);
  assert.match(all,/snippet:2.*列表<small>命令片段 · ls -la<\/small>/s);
  assert.doesNotMatch(all,/<x>|<diff>/);
  const found=q=>{t.node('query').value=q;t.node('query').oninput();return (t.html('results').match(/snippet:\d/g)||[]).join(' ');};
  assert.equal(found('git'),'snippet:0');
  assert.equal(found('从 MAIN'),'snippet:0');
  assert.equal(found('switch -c'),'snippet:0');
  assert.equal(found('提示词'),'snippet:1');
  assert.equal(found('然后回答'),'snippet:1','text past the first line is searched too');
  assert.equal(found('片段'),'snippet:0 snippet:1 snippet:2');
  assert.equal(found('没有这个'),'');
});

test('a missing CLI offers the install instructions its plugin declared: the host is shown, the key is sent',async()=>{
  // Anything but a plain host name in `install` is no offer: an address, the flag of older versions, markup.
  const odd=['https://evil.example/',true,'evil.example/path','Evil.Example','<b>x</b>','a b','',5,{},'x'.repeat(254)];
  const agents=[{key:aider,plugin:'Octo/Demo',id:'aider',name:'Aider',install:'aider.chat'},{key:'Octo/Demo:plain',plugin:'Octo/Demo',id:'plain',name:'Plain'},
    {key:'Octo/Demo:odd',plugin:'Octo/Demo',id:'odd',name:'Odd',install:odd[0]},
    ...odd.slice(1).map((install,n)=>({key:'Octo/Demo:odd'+n,plugin:'Octo/Demo',id:'odd'+n,name:'Odd',install}))];
  const sessions=[{id:id(1),base,project:base,agent:aider,title:'甲'},{id:id(2),base,project:base,agent:'Octo/Demo:plain',title:'乙'},
    {id:id(3),base,project:base,agent:'Octo/Demo:odd',title:'丙'},claude(4)];
  const t=await launch({projects:[base],sessions},data({agents}),{pluginGuide:()=>true});
  for (const s of sessions) await t.dispatch('select:'+s.id);
  const head=n=>t.running.get(id(n)).head.innerHTML;
  assert.doesNotMatch(head(1),/agentGuide/,'a running session has nothing to offer');
  // What the terminal reports when the worker could not find the command.
  for (const n of [1,2,3,4]) { t.mounts.get(id(n)).hooks.missing(); t.mounts.get(id(n)).onExit(127); }
  assert.match(head(1),new RegExp('data-act="agentGuide:'+id(1)+'"[^>]*>(<svg.*?</svg>)?安装说明 · aider\\.chat</button>'),'the user reads where the page is before opening it');
  assert.doesNotMatch(head(2),/agentGuide/,'no instructions declared');
  assert.doesNotMatch(head(3),/agentGuide|evil/,'an address from the list is never used, nor shown');
  assert.doesNotMatch(head(4),/agentGuide/,'built-in assistants have none');
  await t.dispatch('agentGuide:'+id(1));
  await t.dispatch('agentGuide:'+id(2));
  await t.dispatch('agentGuide:'+id(3));
  await t.dispatch('agentGuide:'+id(4));
  await t.dispatch('agentGuide:nobody');
  assert.deepEqual(t.calls.filter(([op])=>op==='pluginGuide'),[['pluginGuide',{key:aider}]]);
  assert.match(t.node('toast').textContent,/已在浏览器中打开安装说明/);
  for (const [n,agent] of agents.slice(3).entries()) {
    const one=await launch({projects:[base],sessions:[{id:id(5),base,project:base,agent:agent.key,title:'丁'}]},data({agents}),{pluginGuide:()=>true});
    await one.dispatch('select:'+id(5));
    one.mounts.get(id(5)).hooks.missing(); one.mounts.get(id(5)).onExit(127);
    assert.doesNotMatch(one.running.get(id(5)).head.innerHTML,/agentGuide|安装说明/,JSON.stringify(odd[n+1]).slice(0,40));
    await one.dispatch('agentGuide:'+id(5));
    assert.deepEqual(one.calls.filter(([op])=>op==='pluginGuide'),[]);
  }
  // An ordinary failure is not a missing CLI.
  const other=await launch({projects:[base],sessions:[sessions[0]]},data({agents}));
  await other.dispatch('select:'+id(1));
  other.mounts.get(id(1)).onExit(1);
  assert.doesNotMatch(other.running.get(id(1)).head.innerHTML,/agentGuide/);
});

test('a language server that is not installed offers its plugin\'s install instructions',async()=>{
  const languageServers=[{key:'Octo/Demo:kotlin',plugin:'Octo/Demo',id:'kotlin',languages:['kotlin']},
    {key:'Octo/Demo:zig',plugin:'Octo/Demo',id:'zig',languages:['zig'],install:'xn--mnchen-3ya.example'},
    {key:'Octo/Demo:old',plugin:'Octo/Demo',id:'old',languages:['old'],install:true},
    {key:'Octo/Demo:url',plugin:'Octo/Demo',id:'url',languages:['url'],install:'https://evil.example/'}];
  const status=()=>({enabled:true,servers:[{id:'clangd',languages:['c'],installed:false,running:false},
    {id:'Octo/Demo:kotlin',languages:['kotlin'],installed:false,running:false},{id:'Octo/Demo:zig',languages:['zig'],installed:false,running:false},
    {id:'Octo/Demo:old',languages:['old'],installed:false,running:false},{id:'Octo/Demo:url',languages:['url'],installed:false,running:false}]});
  const t=await launch({projects:[base],sessions:[shell(1)]},data({languageServers}),{languageStatus:status,pluginGuide:()=>true});
  await t.dispatch('select:'+id(1));
  await t.dispatch('languageAsk');
  const rows=t.html('dialog');
  assert.equal((rows.match(/data-act="serverGuide:/g)||[]).length,1);
  assert.match(rows,/Octo\/Demo:zig.*未安装<\/span><button class="linebtn" data-act="serverGuide:1">(<svg.*?<\/svg>)?安装说明 · xn--mnchen-3ya\.example<\/button>/s);
  assert.doesNotMatch(rows,/evil/);
  await t.dispatch('serverGuide:1');
  await t.dispatch('serverGuide:0');
  await t.dispatch('serverGuide:2');
  await t.dispatch('serverGuide:3');
  await t.dispatch('serverGuide:9');
  assert.deepEqual(t.calls.filter(([op])=>op==='pluginGuide'),[['pluginGuide',{key:'Octo/Demo:zig'}]]);
  // Installed: nothing to offer.
  const ok=await launch({projects:[base],sessions:[shell(1)]},data({languageServers}),
    {languageStatus:()=>({enabled:true,servers:[{id:'Octo/Demo:zig',languages:['zig'],installed:true,running:false}]})});
  await ok.dispatch('select:'+id(1));
  await ok.dispatch('languageAsk');
  assert.doesNotMatch(ok.html('dialog'),/serverGuide/);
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
