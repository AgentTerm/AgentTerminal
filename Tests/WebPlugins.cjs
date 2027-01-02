'use strict';
// Offline tests for the plugin UI in Web/app.js. Same approach as Tests/Web.cjs: a DOM and
// IPC double, no window, no network and no plugin code. window.desktop.invoke is scripted
// per test; operations a test did not script fail the way the preload whitelist does.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname,'../Web/app.js'),'utf8');
const settle = async () => { for (let i=0;i<5;i++) await new Promise(resolve=>setImmediate(resolve)); };
const EVIL = '<img src=x onerror=alert(1)>';

async function launch(handlers = {}, options = {}) {
  const calls=[], elements=new Map(), created=[], subscribers={};
  const make=id=>{
    const el={
      id, hidden:false, innerHTML:'', dataset:{}, textContent:'', value:'', attrs:{}, children:[], listeners:{},
      classList:{toggle(){}}, style:{setProperty(){}}, disabled:false,
      clientWidth:1100, scrollTop:0, isConnected:true,
      append(...items){this.children.push(...items)}, remove(){},
      addEventListener(key,fn){(this.listeners[key] ||= []).push(fn)},
      emit(key,event){for(const fn of this.listeners[key]||[])fn(event)},
      setAttribute(key,value){this.attrs[key]=String(value)},
      querySelector:s=>node('selector:'+s), querySelectorAll(){return []},
      focus(){}, showModal(){this.open=true}, close(){if(this.open){this.open=false;this.emit('close',{})}}
    };
    return el;
  };
  const node=id=>{
    if(!elements.has(id))elements.set(id,make(id));
    return elements.get(id);
  };
  const document=Object.assign(node('document'),{
    getElementById:node,
    documentElement:node('html'),
    createElement(tag){
      const item=make(Symbol(tag));
      item.tag=tag;
      item.firstElementChild=make(Symbol());
      item.lastElementChild=make(Symbol());
      created.push(item);
      return item;
    }
  });
  const base={
    load:()=>options.saved||{},
    store:()=>true,
    openProject:()=>'/tmp/project',
    list:()=>[],
    status:()=>({branch:'main',files:[]}),
    gitSummary:()=>({})
  };
  const window=Object.assign(node('window'),{
    navigator:{platform:'MacIntel',onLine:options.onLine!==false},
    desktop:{
      async invoke(op,args={}){
        calls.push([op,args]);
        const handler=handlers[op]||base[op];
        if(!handler)throw new Error('不支持的操作。');
        return handler(args);
      },
      ...(options.events===false?{}:{
        onPlugins(callback){subscribers.plugins=callback},
        onPluginPanel(callback){subscribers.panel=callback}
      })
    },
    api:(op,args)=>window.desktop.invoke(op,args),
    mountTerminal(){return {focus(){},dispose(){},fit(){},write(){}}}
  });
  const context={
    document,window,alert(text){throw new Error('alert: '+text)},confirm:()=>true,prompt:()=>'',
    innerWidth:1280,crypto,console,
    getComputedStyle:()=>({getPropertyValue:name=>(options.css||{})[name]||''}),
    MutationObserver:class{constructor(callback){subscribers.style=callback}observe(){}},
    requestAnimationFrame:fn=>fn(),setInterval(){},setTimeout(){},clearTimeout(){}
  };
  const instrumented=source
    .replace('init().catch(e=>{','window.pending=init().catch(e=>{')
    .replace(/\}\)\(\);\s*$/,'window.test={dispatch,active,workspace,plug,plugWeigh,plugRepo,plugMarkdown};})();');
  vm.runInNewContext(instrumented,context);
  await window.pending;
  await settle();
  const ops=name=>calls.filter(([op])=>op===name).map(([,args])=>args);
  return {node,window,calls,ops,created,subscribers,html:id=>node(id).innerHTML,...window.test};
}

const installed = (extra = {}) => ({
  plugins:[
    {id:'agentterm/themes',name:'官方主题包',version:'1.0.0',description:'两套主题。',enabled:true,tier:'official',code:false,
      permissions:[],contributes:{themes:[{id:'dawn',name:'Dawn'}]}},
    {id:'octo/board',name:'看板 '+EVIL,version:'1.0.0',description:'会话看板 "引号" '+EVIL,enabled:false,tier:'listed',code:true,
      permissions:['sessions:read'],contributes:{commands:[{id:'sync',title:'同步看板'}],panels:[{id:'board',title:'看板'}]},
      problem:'宿主已停止：'+EVIL},
    {id:'someone/side',name:'Side',version:'0.1.0',description:'x',enabled:true,tier:'unlisted',code:false,permissions:[],contributes:{}}
  ],
  contributions:{agents:[],languageServers:[],snippets:[],templates:[],
    themes:[{key:'agentterm/themes:dawn',plugin:'agentterm/themes',id:'dawn',name:'Dawn '+EVIL,colors:{bg:'#071e24',accent:'red;background:url(x)'}}],
    commands:[{key:'octo/board:sync',plugin:'octo/board',id:'sync',title:'同步看板 '+EVIL}],
    panels:[
      {key:'octo/board:board',plugin:'octo/board',id:'board',title:'看板 '+EVIL,url:'agentterm-plugin://octo%2Fboard/panel.html'},
      {key:'octo/board:bad',plugin:'octo/board',id:'bad',title:'外部页面',url:'https://example.com/panel.html'},
      {key:'octo/board:quote',plugin:'octo/board',id:'quote',title:'引号',url:'agentterm-plugin://x/"onload="alert(1)'}
    ]},
  online:false,
  ...extra
});
const index = () => ({generated:'2027-01-02T00:00:00Z',plugins:[
  {id:'octo/agentterm-kotlin',name:'Kotlin 语言服务',description:'用 kotlin-language-server 提供语义高亮。',author:'octo',tier:'listed',
    repository:'https://github.com/octo/agentterm-kotlin',
    latest:{version:'1.2.0',permissions:[],contributes:{languageServers:1},code:false}},
  {id:'octo/board',name:'看板',description:'会话看板 '+EVIL,author:'octo',tier:'listed',
    latest:{version:'1.1.0',permissions:['sessions:read','terminal:read'],contributes:{commands:1},code:true}},
  {id:'agentterm/themes',name:'官方主题包',description:'两套主题。',tier:'official',
    latest:{version:'1.0.0',permissions:[],contributes:{themes:2},code:false}}
]});
const prepared = (extra = {}) => ({
  ticket:'t-1',
  manifest:{manifestVersion:1,id:'evil/tool',name:'工具 '+EVIL,version:'1.2.0',description:'说明 '+EVIL,author:'evil',license:'MIT',
    homepage:'https://example.com/"><a href="https://example.com">点这里</a>',main:'main.js',panels:[{id:'p',title:'面板',entry:'panel.html'}]},
  tier:'unlisted',
  permissions:['sessions:read','terminal:read','terminal:write','workspace:read','workspace:write','git:read','notifications','navigate','terminal:fill','network:api.example.com'],
  contributes:{agents:[{id:'aider',name:'Aider '+EVIL}],languageServers:[{id:'kotlin'}]},
  commands:['aider --model "x" <b>&& rm -rf ~</b>','kotlin-language-server'],
  ...extra
});
const clean = (html,label) => {
  assert(!html.includes('<img'),label+': plugin text must not become markup');
  assert(!/<a[\s>]|href=["']/.test(html),label+': plugin text must not become a link');
  assert(!html.includes('<b>&&'),label+': commands must be escaped');
};
// Values made inside the vm context have other prototypes, so they are compared as JSON.
const same = (actual,expected,label) => assert.deepEqual(JSON.parse(JSON.stringify(actual)),expected,label);
const count = (html,text) => html.split(text).length-1;

(async()=>{
  // The preload in this tree does not know the plugin operations yet: the panel says so.
  {
    const t=await launch({},{events:false});
    assert.equal(t.ops('pluginList').length,0,'nothing is asked for before the panel opens');
    assert(t.html('toolbar').includes('data-act="plugins"')&&t.html('toolbar').includes('aria-label="插件"'));
    await t.dispatch('plugins');
    await settle();
    assert.equal(t.node('inspector').hidden,false,'the panel opens without a session');
    assert(t.html('panel').includes('无法读取插件列表：不支持的操作。'));
    assert(t.html('panel').includes('data-act="plugRefresh"'));
    assert(t.html('tabs').includes('data-act="plugins"')&&!t.html('tabs').includes('data-act="file"'));
    await t.dispatch('right');
    assert.equal(t.node('inspector').hidden,true);
  }

  // Installed list: loading, rows, escaping, expanding, switch, removal, updates.
  {
    let release;
    const gate=new Promise(resolve=>{release=resolve});
    let list=installed();
    const t=await launch({
      pluginList:async()=>{await gate;return list},
      pluginEnable:args=>{list=installed();list.plugins.find(p=>p.id===args.id).enabled=args.enabled;return list},
      pluginRemove:args=>{list=installed();list.plugins=list.plugins.filter(p=>p.id!==args.id);return list},
      pluginUpdates:()=>[{id:'octo/board',from:'1.0.0',to:'1.1.0'}],
      pluginOpen:()=>true,
      pluginTranslate:()=>({cut:false}),
      pluginDetails:()=>({downloads:12345,releases:3,readme:'# 看板\n\n<p align="center"><img src="https://example.invalid/x.png" onerror="alert(1)"></p>\n\n'+
        '运行 `npm <i>`，再看 [点我](javascript:alert(1)) 和 ![logo](https://example.invalid/l.png)。\n\n- one\n- two\n\n| 权限 | 说明 |\n| --- | --- |\n| terminal | 读 |\n\n<script>alert(2)</script>\n'})
    });
    assert.equal(t.ops('pluginList').length,1,'with the event bridge the list is read at launch');
    await t.dispatch('plugins');
    assert(t.html('panel').includes('正在读取插件列表'));
    release();await settle();
    const html=t.html('panel');
    clean(html,'installed');
    assert(html.includes('看板 &lt;img src=x onerror=alert(1)&gt;'));
    assert(html.includes('官方')&&html.includes('已收录')&&html.includes('未收录'));
    assert(html.includes('含代码')&&html.includes('仅声明'));
    assert(html.includes('宿主已停止：&lt;img'));
    assert(html.includes('role="switch" aria-checked="true"')&&html.includes('role="switch" aria-checked="false"'));
    assert(!html.includes('已授予的访问权限'),'the list shows no details');
    // A plugin's page: summary, permissions, what it adds. Nothing is fetched before the user asks.
    await t.dispatch('plugOpen:1');
    let page=t.html('panel');
    assert(page.includes('简介')&&page.includes('已授予的访问权限')&&page.includes('sessions:read')&&page.includes('同步看板'));
    assert(page.includes('data-act="plugBack"')&&page.includes('data-act="plugGithub"')&&page.includes('data-act="plugInfo"'));
    assert(page.indexOf('简介')<page.indexOf('已授予的访问权限')&&page.indexOf('已授予的访问权限')<page.indexOf('说明（README）'));
    assert.equal(t.ops('pluginDetails').length,0,'the README is not fetched without consent');
    clean(page,'details');
    await t.dispatch('plugInfo');await settle();
    same(t.ops('pluginDetails'),[{id:'octo/board'}]);
    page=t.html('panel');
    clean(page,'readme');
    assert(page.includes('<h3>看板</h3>')&&page.includes('<code>npm &lt;i&gt;</code>')&&page.includes('<b>1.2 万</b> 次'));
    assert(page.includes('<span class="mdLink" title="javascript:alert(1)">点我</span>'),'links are shown, never followed');
    assert(!/<a\b|<img\b|<script\b|href=|src=|style=/.test(page.slice(page.indexOf('plugReadme'))),'no element from the README survives');
    assert(page.includes('<td>terminal</td>')&&page.includes('<li>one</li>')&&page.includes('〔图片：logo〕'));
    await t.dispatch('plugGithub');
    same(t.ops('pluginOpen'),[{id:'octo/board'}]);
    assert(page.includes('data-act="plugTranslate"'));
    await t.dispatch('plugTranslate');
    same(t.ops('pluginTranslate'),[{id:'octo/board'}],'the window names the plugin, never the text or an address');
    await t.dispatch('plugEnable:d');
    same(t.ops('pluginEnable'),[{id:'octo/board',enabled:true}]);
    await t.dispatch('plugEnable:d');
    await t.dispatch('plugBack');
    assert(!t.html('panel').includes('说明（README）'));
    // Text only: whatever a README contains comes out as escaped text inside a fixed set of elements.
    for(const bad of ['<script>alert(1)</script>','[x](" onmouseover="alert(1))','`<img src=x onerror=1>`','<a href="javascript:1">x</a>','![a](x" onerror="1)','|a|b|\n|--|--|\n|<b onclick=1>|"x|']){
      const made=t.window.test.plugMarkdown(bad);
      assert(!/<(?!\/?(?:p|b|i|code|pre|h[3-6]|ul|ol|li|hr|blockquote|table|tr|th|td|span)\b)/.test(made),'unexpected element in '+made);
      assert(!/<[^>]*\son[a-z]+=|<span(?! class="mdLink" title="[^"]*">)|<(?!span)[a-z0-9]+\s/.test(made),'unexpected attribute in '+made);
    }
    await t.dispatch('plugCheck');
    assert(t.html('panel').includes('更新到 1.1.0')&&t.html('panel').includes('有 1 个插件可以更新'));
    await t.dispatch('plugEnable:1');
    same(t.ops('pluginEnable').at(-1),{id:'octo/board',enabled:true});
    assert.equal(count(t.html('panel'),'aria-checked="true"'),3);
    await t.dispatch('plugRemove:2');
    assert(t.html('dialog').includes('卸载插件')&&t.html('dialog').includes('Side'));
    assert.equal(t.ops('pluginRemove').length,0,'removal waits for the confirmation');
    await t.dispatch('plugRemoveGo');
    same(t.ops('pluginRemove'),[{id:'someone/side'}]);
    assert(!t.html('panel').includes('Side'));
    // The main process announces a change: the list is read again.
    const before=t.ops('pluginList').length;
    t.subscribers.plugins();
    await settle();
    assert.equal(t.ops('pluginList').length,before+1);
  }

  // Empty list points at the next step.
  {
    const t=await launch({pluginList:()=>({plugins:[],contributions:{},online:false})});
    await t.dispatch('plugins');await settle();
    assert(t.html('panel').includes('还没有安装插件'));
    assert(t.html('panel').includes('data-act="plugView:browse"')&&t.html('panel').includes('data-act="plugView:address"'));
  }

  // Browse: notice first, then loading, list, filter, empty result; switching the network off.
  {
    let release;
    const gate=new Promise(resolve=>{release=resolve});
    const t=await launch({pluginList:()=>installed(),pluginIndex:async()=>{await gate;return index()},pluginOnline:()=>true});
    await t.dispatch('plugins');await settle();
    await t.dispatch('plugView:browse');
    let html=t.html('panel');
    assert(html.includes('GitHub Pages')&&html.includes('不发送任何个人信息'));
    assert(html.includes('data-act="plugBrowse"')&&html.includes('以后不再询问')&&html.includes('关闭联网'));
    assert.equal(t.ops('pluginIndex').length,0,'no request before the user agrees');
    await t.dispatch('plugBrowse');
    assert(t.html('panel').includes('正在读取插件索引'));
    assert.equal(t.ops('pluginIndex').length,1);
    assert.equal(t.ops('pluginOnline').length,0,'browsing once does not change the setting');
    release();await settle();
    html=t.html('panel');
    clean(html,'browse');
    assert(html.includes('Kotlin 语言服务')&&html.includes('语言服务器 1')&&html.includes('无需权限'));
    assert(html.includes('2 项权限')&&html.includes('含代码'));
    assert(html.includes('已安装'),'installed plugins are marked');
    assert(html.includes('>更新</button>'),'a newer indexed version offers the update');
    assert(html.includes('索引生成于 2027-01-02'));
    t.node('plugQuery').value='KOTLIN';
    t.node('plugQuery').oninput();
    assert(t.html('plugItems').includes('Kotlin')&&!t.html('plugItems').includes('官方主题包'));
    t.node('plugQuery').value='语义高亮';
    t.node('plugQuery').oninput();
    assert.equal(count(t.html('plugItems'),'class="plugItem"'),1,'descriptions are searched too');
    t.node('plugQuery').value='<nothing>';
    t.node('plugQuery').oninput();
    assert(t.html('plugItems').includes('没有匹配「&lt;nothing&gt;」的插件'));
    await t.dispatch('plugOnline:1');
    same(t.ops('pluginOnline'),[{enabled:true}]);
    assert(t.html('panel').includes('data-act="plugOnline:0"'));
    await t.dispatch('plugOnline:0');
    same(t.ops('pluginOnline').at(-1),{enabled:false});
    assert(t.html('panel').includes('浏览之前'),'after switching off the notice is back');
    assert.equal(t.ops('pluginIndex').length,1);
  }

  // Browse: consent already stored, failure, offline, retry, empty index.
  {
    let mode='fail';
    const t=await launch({pluginList:()=>installed({online:true}),
      pluginIndex:()=>{if(mode==='fail')throw new Error('Error invoking remote method \'workspace\': Error: 连接超时');return {plugins:[],generated:''}}});
    await t.dispatch('plugins');await settle();
    await t.dispatch('plugView:browse');await settle();
    assert.equal(t.ops('pluginIndex').length,1,'stored consent reads the index directly');
    assert(t.html('panel').includes('无法读取插件索引：连接超时')&&t.html('panel').includes('data-act="plugIndex"'));
    t.window.navigator.onLine=false;
    await t.dispatch('plugIndex');
    assert(t.html('panel').includes('当前没有网络连接'));
    same(t.ops('pluginIndex').at(-1),{refresh:true});
    mode='empty';t.window.navigator.onLine=true;
    await t.dispatch('plugIndex');
    assert(t.html('panel').includes('索引里还没有插件'));
  }

  // Install by address: format check, then the confirmation with everything it has to show.
  {
    let list=installed();
    const t=await launch({pluginList:()=>list,pluginPrepare:()=>prepared(),pluginCancel:()=>true,
      pluginCommit:()=>{list=installed();list.plugins.push({id:'evil/tool',name:'工具',version:'1.2.0',description:'',enabled:true,tier:'unlisted',code:true,permissions:[],contributes:{}});return list}});
    await t.dispatch('plugins');await settle();
    await t.dispatch('plugView:address');
    assert(t.html('panel').includes('未收录'));
    for(const bad of ['','not a repo','https://gitlab.com/a/b','a/b/c','../x','https://github.com/a']){
      t.plug.addr=bad;
      await t.dispatch('plugAddress');
      assert(t.html('panel').includes(bad?'这不是 GitHub 仓库地址':'先输入仓库地址'),'rejects '+bad);
    }
    assert.equal(t.ops('pluginPrepare').length,0);
    assert.equal(t.plugRepo('github.com/Octo/agentterm-kotlin/'),'Octo/agentterm-kotlin');
    t.plug.addr=' https://github.com/evil/tool.git ';
    await t.dispatch('plugAddress');
    same(t.ops('pluginPrepare'),[{repository:'https://github.com/evil/tool'}]);
    const html=t.html('dialog');
    clean(html,'confirmation');
    assert(html.includes('安装插件')&&html.includes('github.com/evil/tool')&&html.includes('1.2.0'));
    assert(html.includes('未收录的插件。'),'unlisted plugins carry their own warning');
    assert(html.includes('<pre class="plugCmd selectable">aider --model &quot;x&quot; &lt;b&gt;&amp;&amp; rm -rf ~&lt;/b&gt;</pre>'),'the full command line, verbatim');
    assert(html.includes('<pre class="plugCmd selectable">kotlin-language-server</pre>'));
    assert(html.includes('Aider &lt;img')&&html.includes('语言服务器')&&html.includes('面板'));
    for(const risky of ['terminal:read','terminal:write','workspace:write','network:api.example.com'])
      assert(html.includes(`<li class="risk">`)&&new RegExp('<li class="risk">(?:(?!</li>).)*'+risky.replace('.','\\.')+'</code>','s').test(html),risky+' is highlighted');
    for(const plain of ['sessions:read','workspace:read','git:read','notifications','navigate','terminal:fill'])
      assert(new RegExp('<li class="">(?:(?!</li>).)*'+plain+'</code>','s').test(html),plain+' is listed without the warning colour');
    assert.equal(count(html,'<li class="risk">'),4);
    assert(html.includes('可以执行任意命令')&&html.includes('可能有密钥')&&html.includes('访问 api.example.com'));
    assert(html.includes('可以切换到某个会话、在编辑器里打开项目内的文件')&&html.includes('不会替你按回车')&&html.includes('当前分支'),'the newer permissions say what they allow');
    assert(!html.includes('AgentTerm 不认识这项权限'));
    assert(html.includes('隔离的环境里运行'));
    assert(html.includes('https://example.com/&quot;&gt;&lt;a href=&quot;https://example.com&quot;&gt;点这里&lt;/a&gt;'),'the homepage is text only');
    assert(!html.includes('新增'));
    // Cancel releases the download.
    await t.dispatch('dismiss');
    same(t.ops('pluginCancel'),[{ticket:'t-1'}]);
    assert.equal(t.ops('pluginCommit').length,0);
    assert.equal(t.node('dialog').open,false);
    // Escape closes the dialog without an action: same result.
    await t.dispatch('plugAddress');
    t.node('dialog').close();
    assert.equal(t.ops('pluginCancel').length,2);
    // Confirm installs and does not cancel.
    await t.dispatch('plugAddress');
    await t.dispatch('plugCommit');
    same(t.ops('pluginCommit'),[{ticket:'t-1'}]);
    assert.equal(t.ops('pluginCancel').length,2);
    assert.equal(t.node('dialog').open,false);
    assert(t.node('toast').textContent.includes('已安装'));
    assert(t.plug.list.some(p=>p.id==='evil/tool'));
  }

  // A failed download installs nothing; a failed commit stays in the dialog and can still be cancelled.
  {
    let fail=true;
    const t=await launch({pluginList:()=>installed(),pluginCancel:()=>true,
      pluginPrepare:()=>{if(fail)throw new Error('SHA-256 不一致 '+EVIL);return prepared({tier:'listed',permissions:[],commands:[],manifest:{id:'octo/x',name:'X',version:'1.0.0',description:'d'}})},
      pluginCommit:()=>{throw new Error('磁盘已满')}});
    await t.dispatch('plugins');await settle();
    t.plug.addr='octo/x';
    await t.dispatch('plugAddress');
    clean(t.html('dialog'),'failure');
    assert(t.html('dialog').includes('SHA-256 不一致')&&t.html('dialog').includes('没有安装任何内容'));
    await t.dispatch('dismiss');
    assert.equal(t.ops('pluginCancel').length,0,'there is no ticket to release');
    fail=false;
    await t.dispatch('plugAddress');
    const html=t.html('dialog');
    assert(!html.includes('未收录的插件。')&&html.includes('不会启动任何命令')&&html.includes('不申请任何权限')&&html.includes('不含可执行代码'));
    await t.dispatch('plugCommit');
    assert(t.html('dialog').includes('安装未完成：磁盘已满'));
    assert.equal(t.node('dialog').open,true);
    await t.dispatch('dismiss');
    same(t.ops('pluginCancel'),[{ticket:'t-1'}]);
  }

  // A dialog closed while the download runs: the ticket that arrives later is released.
  {
    let release;
    const gate=new Promise(resolve=>{release=resolve});
    const t=await launch({pluginList:()=>installed(),pluginCancel:()=>true,pluginPrepare:async()=>{await gate;return prepared()}});
    await t.dispatch('plugins');await settle();
    t.plug.addr='evil/tool';
    const job=t.dispatch('plugAddress');
    await settle();
    assert(t.html('dialog').includes('正在检查插件'));
    t.node('dialog').close();
    release();await job;
    same(t.ops('pluginCancel'),[{ticket:'t-1'}]);
    assert.equal(t.node('dialog').open,false);
  }

  // Update: old and new version, and only the added permissions are marked as new.
  {
    const update=prepared({ticket:'t-2',tier:'listed',update:{from:'1.0.0'},permissions:['sessions:read','terminal:write'],commands:[],
      manifest:{id:'octo/board',name:'看板',version:'1.1.0',description:'会话看板',main:'main.js'}});
    const t=await launch({pluginList:()=>installed(),pluginPrepare:()=>update,pluginCancel:()=>true});
    await t.dispatch('plugins');await settle();
    await t.dispatch('plugUpdate:1');
    same(t.ops('pluginPrepare'),[{id:'octo/board'}]);
    const html=t.html('dialog');
    assert(html.includes('更新插件')&&html.includes('1.0.0 → 1.1.0')&&html.includes('>更新</button>'));
    const [,fresh,kept]=html.split(/这次更新新增的权限|此前已授予的权限/);
    assert(fresh.includes('terminal:write')&&fresh.includes('新增')&&!fresh.includes('sessions:read'));
    assert(kept.includes('sessions:read')&&!kept.includes('terminal:write')&&!kept.includes('新增'));
    assert(!html.includes('未收录的插件。'));
  }

  // Panel frames, message relay and plugin commands.
  {
    const css={'--bg':'#071e24','--ink':' #e3f0eb','--mint':'#50F9BF','--line':'url(x)','--muted':'red;background:url(x)','--side':'rgb(1,2,3)'};
    const t=await launch({pluginList:()=>installed(),pluginPanelPost:()=>true,pluginCommand:()=>true},{css});
    await t.dispatch('plugins');await settle();
    const tabs=t.html('tabs');
    clean(tabs,'tabs');
    assert.equal(count(tabs,'data-act="plugPanel:'),1,'only agentterm-plugin:// panels get a tab');
    assert(!tabs.includes('example.com')&&!tabs.includes('onload'));
    await t.dispatch('plugPanel:0');
    const frames=t.created.filter(el=>el.tag==='iframe');
    assert.equal(frames.length,1);
    const frame=frames[0];
    same({sandbox:frame.attrs.sandbox,src:frame.attrs.src},{sandbox:'allow-scripts',src:'agentterm-plugin://octo%2Fboard/panel.html'});
    assert(t.node('panel').children.includes(frame));
    const sent=[];
    frame.contentWindow={postMessage(data,origin){sent.push([data,origin])}};
    const message=(source,data)=>{t.window.emit('message',{source,data,origin:'null'})};
    message({},{kind:'stranger'});
    message(null,{kind:'nobody'});
    await settle();
    assert.equal(t.ops('pluginPanelPost').length,0,'messages from other windows are ignored');
    const payload={kind:'move',html:EVIL,list:[1,2,3]};
    message(frame.contentWindow,payload);
    await settle();
    same(t.ops('pluginPanelPost'),[{id:'octo/board',panel:'board',data:payload}]);
    assert.equal(t.ops('pluginPanelPost')[0].data,payload,'the data is passed on untouched');
    message(frame.contentWindow,{text:'x'.repeat(256*1024+1)});
    message(frame.contentWindow,Array.from({length:40000},()=>'12345678'));
    const loop={};loop.self=loop;
    message(frame.contentWindow,loop);
    await settle();
    assert.equal(t.ops('pluginPanelPost').length,1,'oversized messages are dropped');
    // Only the browser's record of the sending frame says that the user acted there. What the message claims does not count.
    const act=(data,userActivation)=>{t.calls.length=0;t.window.emit('message',{source:frame.contentWindow,data,origin:'null',userActivation})};
    act({type:'focus',gesture:true,userActivation:{isActive:true}});
    await settle();
    same(t.ops('pluginPanelPost'),[{id:'octo/board',panel:'board',data:{type:'focus',gesture:true,userActivation:{isActive:true}}}]);
    for(const not of [{isActive:false,hasBeenActive:true},{isActive:'true'},{isActive:1},{},null]){
      act({type:'focus'},not);
      await settle();
      same(t.ops('pluginPanelPost'),[{id:'octo/board',panel:'board',data:{type:'focus'}}]);
    }
    act({type:'focus'},{isActive:true,hasBeenActive:true});
    await settle();
    same(t.ops('pluginPanelPost'),[{id:'octo/board',panel:'board',data:{type:'focus'},gesture:true}]);
    act({kind:'reset'});
    await settle();
    assert(t.plugWeigh('é'.repeat(10))<=30&&t.plugWeigh({a:'x'.repeat(200000)})<256*1024);
    // Host to panel: only the frame of that plugin and panel receives it.
    t.subscribers.panel({id:'octo/board',panel:'board',data:{n:1}});
    t.subscribers.panel({id:'octo/other',panel:'board',data:{n:2}});
    t.subscribers.panel({id:'octo/board',panel:'other',data:{n:3}});
    same(sent,[[{n:1},'*']]);
    // The panel is told the interface colours when it has loaded and when they change, as colours and nothing else.
    frame.emit('load',{});
    same(sent.slice(1),[[{agentterm:'theme',colors:{bg:'#071e24',ink:'#e3f0eb',accent:'#50f9bf'}},'*']]);
    t.subscribers.style();
    assert.equal(sent.length,2,'a style change that leaves the colours alone sends nothing');
    css['--bg']='#FFFFFF';css['--red']=' #f00 ';
    t.subscribers.style();
    same(sent[2],[{agentterm:'theme',colors:{bg:'#ffffff',ink:'#e3f0eb',accent:'#50f9bf',red:'#f00'}},'*']);
    frame.emit('load',{});
    assert.equal(sent.length,4,'a reloaded frame is told again');
    sent.length=1;
    // Rendering again keeps the frame; leaving the tab disconnects it from the relay.
    await t.dispatch('plugPanel:0');
    assert.equal(t.created.filter(el=>el.tag==='iframe').length,1);
    await t.dispatch('plugins');await settle();
    message(frame.contentWindow,{kind:'late'});
    t.subscribers.panel({id:'octo/board',panel:'board',data:{n:4}});
    await settle();
    assert.equal(t.ops('pluginPanelPost').length,1);
    assert.equal(sent.length,1);
    // Commands contributed by plugins are found in the search panel.
    await t.dispatch('search');
    clean(t.html('results'),'search');
    assert(t.html('results').includes('同步看板 &lt;img')&&t.html('results').includes('插件命令'));
    t.node('query').value='同步';
    t.node('query').oninput();
    assert(t.html('results').includes('data-act="plugCommand:0"')&&!t.html('results').includes('新建会话'));
    await t.dispatch('plugCommand:0');
    same(t.ops('pluginCommand'),[{id:'octo/board',command:'sync'}]);
  }

  // Themes: built-in and contributed, one click switches; colours are never taken as CSS text.
  {
    const t=await launch({pluginList:()=>installed()});
    await t.dispatch('plugins');await settle();
    await t.dispatch('plugView:themes');
    let html=t.html('panel');
    clean(html,'themes');
    assert(html.includes('AgentTerm 深色')&&html.includes('Dawn &lt;img')&&html.includes('来自插件 官方主题包'));
    assert(!html.includes('url(x)')&&html.includes('style="background:#071e24"'));
    assert(/data-act="plugTheme:0" aria-pressed="true"/.test(html));
    await t.dispatch('plugTheme:1');
    html=t.html('panel');
    assert(/data-act="plugTheme:0" aria-pressed="false"/.test(html)&&/data-act="plugTheme:1" aria-pressed="true"/.test(html));
    assert.equal(t.plug.theme,'agentterm/themes:dawn');
  }

  // With a session the plugin tab sits beside the built-in ones and the others still work.
  {
    const t=await launch({pluginList:()=>installed()});
    await t.dispatch('plugins');await settle();
    await t.dispatch('quick:3');
    t.node('title').value='shell';t.node('project').value='0';
    await t.dispatch('open');
    await t.dispatch('new');
    t.node('project').value='0';
    await t.dispatch('create');
    await settle();
    assert(t.active(),'a session exists');
    assert.equal(t.workspace(t.active()).tab,'plugins','the open plugin view follows into the first session');
    assert(t.html('tabs').includes('data-act="file"')&&/class="tab ponly cur" data-act="plugins"/.test(t.html('tabs')));
    assert(t.html('panel').includes('plugSeg'));
    await t.dispatch('file');
    assert.equal(t.workspace(t.active()).tab,'file');
    assert(!t.html('panel').includes('plugSeg')&&!/class="tab ponly cur" data-act="plugins"/.test(t.html('tabs')));
    assert(t.html('toolbar').includes('data-act="plugins"'));
  }
  // A plugin with the navigate permission: the window switches session and opens the file. Nothing goes back.
  {
    const A='11111111-2222-3333-4444-555555555555',B='22222222-2222-3333-4444-555555555555';
    const saved={projects:['/tmp/p'],sessions:[{id:A,title:'one',agent:'shell',base:'/tmp/p',project:'/tmp/p'},{id:B,title:'two',agent:'shell',base:'/tmp/p',project:'/tmp/q'}]};
    const t=await launch({pluginList:()=>installed(),read:args=>{if(args.path==='src/a.js')return {text:'one\ntwo\nthree',version:'v1'};throw new Error('没有这个文件。')}},{saved});
    const go=async target=>{const result=await t.window.agentTermPluginNavigate(target);await settle();return result};
    assert.equal(await go({session:B}),undefined);
    assert.equal(t.active()?.id,B,'the session is selected');
    assert.equal(t.ops('read').length,0);
    for(const bad of [null,5,'x',{},{session:5},{session:'33333333-2222-3333-4444-555555555555'},{session:'33333333-2222-3333-4444-555555555555',path:'src/a.js'}])await go(bad);
    assert.equal(t.active().id,B,'an unknown session changes nothing');
    assert.equal(t.ops('read').length,0);
    assert.equal(await go({session:A,path:'src/a.js',line:2,column:3}),undefined);
    assert.equal(t.active().id,A);
    same(t.ops('read'),[{project:'/tmp/p',path:'src/a.js'}]);
    const view=t.workspace(t.active());
    same([view.tab,view.file.path],['edit','src/a.js']);
    // A file that cannot be opened is the user's to know, in a toast; the call still returns nothing.
    t.node('toast').textContent='';
    assert.equal(await go({session:A,path:'missing.js',line:'2'}),undefined);
    assert(t.node('toast').textContent.includes('插件想打开的文件无法打开'));
    same(t.workspace(t.active()).file.path,'src/a.js');
    // An open dialog is not disturbed.
    await t.dispatch('search');
    assert(t.node('dialog').open);
    await go({session:B});
    assert.equal(t.active().id,A);
  }
  console.log('Plugin UI tests passed (mock DOM/IPC, no graphical rendering)');
})().catch(error=>{console.error(error);process.exitCode=1});
