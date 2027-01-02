// Part of "npm run test:electron": a fixture plugin in the isolated profile, through the real
// window, preload allowlist and IPC. The plugin is written to the temporary data directory the
// way the installer leaves one; its assistant is /bin/sh printing a line, so no real assistant
// runs and nothing reaches the network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

async function waitFor(check, label, ms=15000) {
  const until=Date.now()+ms;
  let last;
  while (Date.now()<until) {
    if (last=await check()) return last;
    await delay(60);
  }
  throw Error('Timed out: '+label);
}
const id='Smoke/Fixture', agent=id+':echo';
const manifest={manifestVersion:1,id,name:'冒烟夹具',version:'1.0.0',description:'助手、主题和命令片段各一个。',engines:{agentterm:'>=0.1.0'},
  contributes:{
    agents:[{id:'echo',name:'夹具助手',commands:['agentterm-no-such-cli','sh'],args:['-c','echo PLUGIN-AGENT-$((40+2)); exec sleep 600'],icon:'M4 4h16v16H4z'},
      {id:'ghost',name:'缺席助手',commands:['agentterm-no-such-cli','agentterm-nor-this-one'],install:'https://example.com/ghost/install'}],
    themes:[{id:'plum',name:'Plum',colors:{bg:'#2a1030',accent:'#ffcc00'},terminal:{background:'#2a1030',foreground:'#f0e0f0'},editor:{comment:'#998899'}},
      {id:'paper',name:'Paper',appearance:'light',colors:{bg:'#fdf6e3',ink:'#073642'}}],
    snippets:[{id:'sum',title:'夹具片段',command:'echo SNIP-$((6*7))'},
      {id:'many',title:'多行片段',group:'夹具',target:'any',text:' && echo MULTI-$((2*4))\necho SECOND-$((3*3))\n'},
      {id:'ask',title:'带参数的片段',description:'问一个数',command:' && echo PARAM-$(({{n}}+1))',params:[{name:'n',label:'数字',default:'1'}]},
      {id:'one',title:'单行片段',target:'any',text:'ONE-LINE-FOR-ANY'}]}};

async function run(win,store,sessions,plugins) {
  if (process.platform==='win32') { console.log('SKIP plugin contributions in the window (POSIX shell fixture)'); return; }
  const web=win.webContents, project=store.authorize(store.home);
  const page=(code,gesture=false)=>web.executeJavaScript(code,gesture);
  const has=selector=>page('Boolean(document.querySelector('+JSON.stringify(selector)+'))');
  const click=selector=>page('document.querySelector('+JSON.stringify(selector)+').click()',true);
  const invoke=(op,args={})=>page('window.desktop.invoke('+JSON.stringify(op)+','+JSON.stringify(args)+')');
  const text=selector=>page('(document.querySelector('+JSON.stringify(selector)+')?.textContent||"").replace(/\\u00a0/g," ")');
  const color=name=>page('getComputedStyle(document.documentElement).getPropertyValue('+JSON.stringify(name)+').trim()');
  const stored=async()=>(await invoke('load')).sessions;
  const directory=path.join(store.home,'Plugins','smoke__fixture','1.0.0');
  try {
    assert.deepEqual(await invoke('pluginList'),{plugins:[],contributions:{agents:[],languageServers:[],themes:[],snippets:[],templates:[],commands:[],panels:[]},online:false});
    assert.equal(await page('typeof window.desktop.onPlugins'),'function');
    assert.equal(await page('typeof window.desktop.onPluginPanel'),'function');
    await invoke('store',{state:{projects:[project],folded:[],layout:{},sessions:[],names:{},pins:[]}});
    await win.loadFile(path.resolve(__dirname,'../ui-dist/index.html'));
    await waitFor(()=>has('#welcome .cards [data-act="quick:4"]'),'welcome page');
    assert.ok(!await has('[data-act="quick:5"]'));

    // Installed while the window is open: the change event makes the page ask again.
    fs.mkdirSync(directory,{recursive:true});
    fs.writeFileSync(path.join(directory,'agentterm-plugin.json'),JSON.stringify(manifest));
    store.pluginSave({id,version:'1.0.0',tier:'listed',source:'https://github.com/'+id,sha256:'0'.repeat(64)});
    plugins.refresh();
    await waitFor(()=>has('#welcome .cards [data-act="quick:5"]'),'the plugin assistant on the welcome page');
    assert.match(await text('#welcome .cards [data-act="quick:5"]'),/夹具助手/);
    assert.equal(await page('document.querySelector(\'#welcome [data-act="quick:5"] svg.agent path\').getAttribute("d")'),'M4 4h16v16H4z');
    const listed=await invoke('pluginList');
    assert.deepEqual(listed.plugins.map(item=>[item.id,item.name,item.version,item.enabled,item.tier,item.code,item.problem]),[[id,'冒烟夹具','1.0.0',true,'listed',false,undefined]]);
    assert.deepEqual(listed.contributions.agents,[{key:agent,plugin:id,id:'echo',name:'夹具助手',icon:'M4 4h16v16H4z'},
      {key:id+':ghost',plugin:id,id:'ghost',name:'缺席助手',install:'example.com'}]);
    assert.doesNotMatch(JSON.stringify(listed.contributions),/https:|ghost\/install/,'the window is told the host of the install instructions, not their address');
    assert.ok(!JSON.stringify(listed.contributions.agents).includes('sleep'),'the window is not told what the assistant runs');
    // Operations other modules provide pass the preload allowlist and reach the main process.
    for (const op of ['pluginIndex','pluginPrepare','pluginCommit','pluginCancel','pluginUpdates','pluginCommand','pluginPanelPost','pluginOnline','pluginGuide'])
      assert.match(await page('window.desktop.invoke('+JSON.stringify(op)+',{}).then(()=>"",error=>error.message)'),/^$|Error invoking remote method/,op);
    console.log('PASS pluginList over IPC; a plugin installed at run time appears on the welcome page');

    // Start the assistant from the new-session dialog. What runs comes from the manifest.
    await click('#welcome [data-act="quick:5"]');
    await waitFor(()=>has('#dialog[open] .options .active[data-act="agent:5"]'),'new-session dialog with the plugin assistant chosen');
    await click('#dialog [data-act="create"]');
    await waitFor(async()=>/PLUGIN-AGENT-42/.test(await text('.pane:not([hidden]) .xterm-rows')),'the plugin assistant to run');
    await waitFor(()=>has('.pane:not([hidden]) .heading .tag.s-online'),'plugin assistant shown as online');
    await waitFor(async()=>(await stored()).length===1,'the session to be stored').catch(async error=>{throw Error(error.message+': '+JSON.stringify(await stored())+' '+await text('#toast'))});
    const echo=(await stored())[0];
    assert.equal(echo.agent,agent);
    // The window cannot substitute its own command line for the plugin's.
    await assert.rejects(invoke('start',{id:'11111111-1111-4111-8111-111111111111',token:'t',project,agent:'Smoke/Fixture:other',plugin:{commands:['sh'],args:[]},cols:80,rows:24}),/已停用或已卸载/);
    console.log('PASS plugin assistant starts from the dialog with the arguments of its manifest');

    // Add to chat: a file or folder of the tree, or lines of the editor, become a reference at the
    // assistant's prompt, through the context menu, a drag onto the pane, or the editor's menu.
    fs.mkdirSync(path.join(store.home,'chat dir'),{recursive:true});
    fs.writeFileSync(path.join(store.home,'chat-me.txt'),'one\ntwo\nthree\nfour\n');
    fs.mkdirSync(path.join(store.home,'deep','one','two'),{recursive:true});
    fs.writeFileSync(path.join(store.home,'deep','one','two','leaf.txt'),'leaf\n');
    const shown=()=>text('.pane:not([hidden]) .xterm-rows');
    const row=name=>'[...document.querySelectorAll("#panel .file[data-act^=\\"path:\\"]")].find(item=>item.textContent.trim()==='+JSON.stringify(name)+')';
    const opened=!await has('[data-act="file"]');
    if (opened) await click('#toolbar [data-act="inspector"]');
    await waitFor(()=>has('[data-act="file"]'),'the inspector');
    await click('[data-act="file"]');
    await click('[data-act="refresh"]').catch(()=>{});
    await waitFor(()=>page('Boolean('+row('chat-me.txt')+'&&'+row('chat dir')+')'),'the file and the folder in the tree');
    await page(row('chat-me.txt')+'.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:40,clientY:40}))');
    await waitFor(()=>has('#menu [data-act^="chatPath:"]'),'the tree menu offers to add to the chat');
    await click('#menu [data-act^="chatPath:"]');
    await waitFor(async()=>(await shown()).includes('@chat-me.txt'),'the file is referenced at the prompt');
    await page(`(()=>{const from=${row('chat dir')},to=document.querySelector('.pane:not([hidden]) .xterm'),data=new DataTransfer();
      const fire=(node,type)=>node.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:data}));
      fire(from,'dragstart');const over=fire(to,'dragover');window.__chatOver=!over&&document.querySelector('.pane.dropChat')!==null;fire(to,'drop');fire(from,'dragend')})()`);
    assert.equal(await page('window.__chatOver'),true,'the pane accepts the drag and shows it');
    await waitFor(async()=>(await shown()).includes('@"chat dir/"'),'the dragged folder is referenced, quoted for its space');
    assert.equal(await has('.dropChat'),false,'the mark is gone after the drop');
    await page(row('chat-me.txt')+'.click()',true);
    await waitFor(()=>page('typeof window.agentTermEditor?.onmention==="function"'),'the editor with the file');
    await page('window.agentTermEditor.onmention(2,3)');
    await waitFor(async()=>(await shown()).includes('@chat-me.txt#L2-3'),'the selected lines are referenced');
    await page('window.agentTermEditor.onmention(0,0)');
    await waitFor(async()=>((await shown()).match(/@chat-me\.txt /g)||[]).length>=2,'without a selection the whole file is');
    assert.ok(!/command not found|No such file/.test(await shown()),'nothing was submitted');
    console.log('PASS add to chat: tree menu, drag onto the assistant, and editor lines become references at its prompt');

    // The file tree: folders that hold one folder share a row, arrow keys open and move, and a file can be located.
    await click('[data-act="file"]');
    const label=()=>page('document.activeElement?.querySelector?.(".clip")?.textContent||""');
    await waitFor(()=>page('Boolean('+row('deep/one/two')+')'),'three nested folders on one row');
    await page(row('deep/one/two')+'.focus()');
    const press=async key=>{ web.sendInputEvent({type:'keyDown',keyCode:key}); web.sendInputEvent({type:'keyUp',keyCode:key}); await delay(150); };
    await press('Right');
    await waitFor(()=>page('Boolean('+row('leaf.txt')+')'),'the right arrow opens the folder');
    assert.equal(await label(),'deep/one/two','the focus stays on the row that was opened');
    await press('Down');
    assert.equal(await label(),'leaf.txt');
    await press('Left');
    assert.equal(await label(),'deep/one/two','the left arrow on a file goes to its folder');
    await press('Left');
    await waitFor(async()=>!(await page('Boolean('+row('leaf.txt')+')')),'and on an open folder closes it');
    await page(row('deep/one/two')+'.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:40,clientY:40}))');
    await waitFor(()=>has('#menu [data-act^="treeDeep:"]'),'the folder menu');
    assert.deepEqual(await page('[...document.querySelectorAll("#menu .item")].map(item=>item.textContent.trim())'),
      ['展开','展开全部子目录','收起全部子目录','添加至聊天','复制相对路径','复制路径','在访达中显示']);
    await click('#menu [data-act^="treeDeep:"]');
    await waitFor(()=>page('Boolean('+row('leaf.txt')+')'),'everything below is opened');
    await page(row('leaf.txt')+'.click()',true);
    await waitFor(()=>has('#editorHost'),'the file in the editor');
    await click('[data-act="file"]');
    await click('[data-act="collapse"]');
    await waitFor(async()=>!(await page('Boolean('+row('leaf.txt')+')')),'collapse all');
    await click('[data-act="locate"]');
    await waitFor(async()=>await label()==='leaf.txt','the open file is found again and focused');
    console.log('PASS file tree: merged single folders, arrow keys, folder menu, expand all below, collapse all and locate');

    // Two columns: the tree beside the editor, and back to one, without losing the draft, cursor, scroll position or undo.
    const bounds=win.getContentBounds();
    win.setContentSize(1500,bounds.height);
    await waitFor(()=>page('innerWidth>=1450'),'a window with room for two columns');
    fs.writeFileSync(path.join(store.home,'long.txt'),Array.from({length:300},(_,n)=>'line '+(n+1)).join('\n')+'\n');
    await click('[data-act="refresh"]');
    await waitFor(()=>page('Boolean('+row('long.txt')+')'),'the long file in the tree');
    const edge=()=>page('document.querySelector("#inspector>.grip").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
    const both=()=>page('Boolean(document.querySelector("#tree")?.offsetWidth&&document.querySelector("#editorPane")?.offsetWidth)');
    const current=()=>text('#ftabs .cur');
    const mouse=async name=>{
      const at=await page('(()=>{const item='+row(name)+';item.scrollIntoView({block:"nearest"});const box=item.getBoundingClientRect();return {x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)}})()');
      web.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...at});web.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...at});
    };
    await edge();
    await waitFor(both,'the tree and the editor side by side');
    assert.ok(!await has('#tabs [data-act="edit"]')&&await has('#tabs .cur[data-act="file"]'),'they share one tab');
    // The folders are still being read again after the refresh above, and each one may change the rows.
    await waitFor(async()=>{await page('window.__tree=document.querySelector("#tree .file")');await delay(400);return page('window.__tree.isConnected')},'the tree to settle');
    await mouse('long.txt');
    await waitFor(async()=>/long\.txt/.test(await current()),'a click opens the file beside the tree');
    assert.equal(await label(),'long.txt','and leaves the focus in the tree');
    assert.ok(await page('window.__tree.isConnected&&'+row('long.txt')+'.classList.contains("selected")'),'the rows are the same ones, with the new file selected');
    await page(row('chat-me.txt')+'.focus()');
    await press('Space');
    await waitFor(async()=>/chat-me\.txt/.test(await current()),'space opens it');
    assert.equal(await label(),'chat-me.txt');
    await page(row('long.txt')+'.focus()');
    await press('Return');
    await waitFor(async()=>/long\.txt/.test(await current())&&await page('window.agentTermEditor.hasFocus()'),'return opens it and goes to the editor');
    await page('window.agentTermEditor.reveal(150,3)');
    await web.insertText('DRAFT');
    await waitFor(()=>page('Boolean('+row('long.txt')+'.querySelector(".dot.on"))'),'the unsaved mark in the tree');
    const state=()=>page('[document.querySelector("#editStatus").textContent,document.querySelector("#editorHost .view-line").textContent,window.agentTermEditor.hasFocus(),document.querySelector("#editorHost .view-lines").textContent.includes("DRAFT")]');
    // The mark in the tree is set at once, the editor paints the text a frame later.
    await waitFor(async()=>(await state())[3],'the typed text in the editor');
    const held=await state();
    assert.match(held[0],/行 150，列 8/);
    assert.ok(held[2],'the editor keeps the focus');
    await page('window.__host=document.querySelector("#editorHost")');
    for (const two of [false,true]) {
      await edge();
      await waitFor(async()=>await both()===two&&await page('Boolean(document.querySelector("#editorPane").offsetWidth)'),two?'two columns again':'one column with the editor');
      await delay(150);
      assert.ok(await has(two?'#treeButton [data-act="treeToggle"]':'#treeButton [data-act="locate"]'));
      assert.deepEqual(await state(),held,'same cursor, scroll position, focus and draft');
      assert.ok(await page('window.__host.isConnected'),'in the same editor');
    }
    // Monaco follows the divider, and the tree can be put away.
    const monacoFits=()=>page('(()=>{const a=document.querySelector("#editorHost").offsetWidth,b=document.querySelector("#editorHost .monaco-editor").offsetWidth;return a>0&&Math.abs(a-b)<=1})()');
    await page('document.querySelector(".splitGrip").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}))');
    await waitFor(monacoFits,'the editor is laid out again after the divider moved');
    await click('[data-act="treeToggle"]');
    await waitFor(async()=>!(await both())&&await monacoFits(),'the editor takes the whole panel');
    assert.equal((await invoke('load')).layout.treeOff,true);
    await click('[data-act="treeToggle"]');
    await waitFor(both,'the tree is back');
    await page('window.agentTermEditor.focus();window.agentTermEditor.run("undo")');
    await waitFor(async()=>!(await page('Boolean('+row('long.txt')+'.querySelector(".dot.on"))')),'undo still reaches back to the saved text');
    // Narrowed while the tree is in use, the panel stays with the tree; the tree button finds the open file.
    await page(row('chat-me.txt')+'.focus()');
    await edge();
    await waitFor(()=>page('Boolean(document.querySelector("#tree").offsetWidth)&&!document.querySelector("#editorPane").offsetWidth'),'one column with the tree');
    await click('#tabs [data-act="edit"]');
    await waitFor(()=>has('#editorHost .monaco-editor'),'the editor alone');
    assert.match((await state())[0],/行 150，/);
    await click('#treeButton [data-act="locate"]');
    await waitFor(async()=>await label()==='long.txt','back in the tree at the open file');
    win.setContentSize(bounds.width,bounds.height);
    await page('document.querySelector(".splitGrip").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
    // Leave the window as the following steps expect it: the terminal at full width.
    if (opened) await click('#toolbar [data-act="inspector"]');
    console.log('PASS files in two columns: tree and editor together, focus, collapse, and switching to one column and back');

    // Theme: chosen in the search panel, applied to the page and the terminal at once, and stored.
    const before=await color('--bg');
    await click('#toolbar [data-act="search"]');
    await waitFor(()=>has('#results [data-act="theme:0"]'),'theme in the search panel');
    assert.match(await text('#results [data-act="theme:0"]'),/主题：Plum/);
    assert.match(await text('#results [data-act="snippet:0"]'),/夹具片段.*echo SNIP/);
    await click('#results [data-act="theme:0"]');
    await waitFor(async()=>await color('--bg')==='#2a1030','theme colours on the page');
    assert.equal(await color('--mint'),'#ffcc00');
    await waitFor(()=>page('[...document.querySelectorAll(".pane:not([hidden]) .xterm, .pane:not([hidden]) .xterm *")].some(node=>getComputedStyle(node).backgroundColor==="rgb(42, 16, 48)")'),'theme colours in the terminal');
    await waitFor(async()=>(await invoke('load')).layout.theme===id+':plum','the choice to be stored');
    await waitFor(()=>page('Boolean(window.agentTermEditor)'),'the editor chunk');
    assert.deepEqual(await page('window.agentTermPluginState.theme.editor'),{comment:'#998899'});
    console.log('PASS plugin theme switches the page and the terminal and is stored');

    // A light theme: the page, its fixed warning colours, the terminal, the editor and the native parts turn light, and back.
    const {nativeTheme}=require('electron');
    const probe=name=>page('(()=>{const node=document.createElement("i");node.style.color="var('+name+')";document.body.append(node);const value=getComputedStyle(node).color;node.remove();return value})()');
    const scheme=()=>page('getComputedStyle(document.documentElement).colorScheme');
    assert.deepEqual([await scheme(),await probe('--amber'),nativeTheme.themeSource],['dark','rgb(255, 211, 122)','dark']);
    await click('#toolbar [data-act="search"]');
    await waitFor(()=>has('#results [data-act="theme:1"]'),'themes in the search panel');
    await click('#results [data-act="theme:1"]');
    await waitFor(async()=>await color('--bg')==='#fdf6e3','light theme colours on the page');
    assert.deepEqual([await page('document.documentElement.dataset.appearance'),await scheme(),await probe('--amber'),await probe('--muted')],
      ['light','light','rgb(125, 78, 0)','rgb(87, 96, 106)']);
    await waitFor(()=>page('[...document.querySelectorAll(".pane:not([hidden]) .xterm, .pane:not([hidden]) .xterm *")].some(node=>getComputedStyle(node).backgroundColor==="rgb(253, 246, 227)")'),'the light background in the terminal');
    assert.equal(await page('window.agentTermPluginState.theme.appearance'),'light');
    await waitFor(()=>nativeTheme.themeSource==='light','the native appearance to follow');
    assert.equal(win.getBackgroundColor().toLowerCase(),'#fdf6e3');
    await click('#toolbar [data-act="search"]');
    await waitFor(()=>has('#results [data-act="theme:0"]'),'themes in the search panel');
    await click('#results [data-act="theme:0"]');
    await waitFor(async()=>await color('--bg')==='#2a1030','the dark theme again');
    assert.deepEqual([await page('document.documentElement.dataset.appearance ?? null'),await scheme(),await probe('--amber')],[null,'dark','rgb(255, 211, 122)']);
    await waitFor(()=>nativeTheme.themeSource==='dark','the native appearance to return');
    console.log('PASS a light plugin theme turns the page, the terminal and the native parts light, and a dark one turns them back');

    // The assistant here is a program that never asked for bracketed pastes: every character would be a key
    // to it, so not even one line of a snippet is put there.
    await click('#toolbar [data-act="search"]');
    await waitFor(()=>has('#results [data-act="snippet:3"]'),'the one-line snippet in the search panel');
    await click('#results [data-act="snippet:3"]');
    await waitFor(async()=>/没有开启括号粘贴，片段无法作为一次粘贴填入，已取消/.test(await text('#toast')),'the refusal to type into an assistant');
    await delay(300);
    assert.ok(!(await text('.pane:not([hidden]) .xterm-rows')).includes('ONE-LINE'),'nothing reached the assistant');
    console.log('PASS a snippet is not typed into an assistant that takes no bracketed paste');

    // Snippet: typed at the prompt of a shell session, not run.
    await click('.pane:not([hidden]) .heading [data-act^="new:"]');
    await waitFor(()=>has('#dialog[open] [data-act="agent:3"]'),'new-session dialog');
    await click('#dialog [data-act="agent:3"]');
    await click('#dialog [data-act="create"]');
    await waitFor(async()=>(await stored()).length===2,'shell session');
    await waitFor(()=>has('.pane:not([hidden]) .heading .tag.s-online'),'shell online');
    await delay(1500);
    await click('#toolbar [data-act="search"]');
    await waitFor(()=>has('#results [data-act="snippet:0"]'),'snippet in the search panel');
    await click('#results [data-act="snippet:0"]');
    await waitFor(async()=>(await text('.pane:not([hidden]) .xterm-rows')).includes('echo SNIP-$((6*7))'),'snippet typed at the prompt');
    await delay(700);
    assert.ok(!(await text('.pane:not([hidden]) .xterm-rows')).includes('SNIP-42'),'the snippet is not executed');
    console.log('PASS command snippet is typed into the shell prompt without running');

    // Several lines arrive as one bracketed paste: both are at the prompt and neither has run.
    const screen=async()=>(await text('.pane:not([hidden]) .xterm-rows')).replace(/\s+/g,'');
    await click('#toolbar [data-act="search"]');
    await waitFor(()=>has('#results [data-act="snippet:1"]'),'multi-line snippet in the search panel');
    assert.match(await text('#results [data-act="snippet:1"]'),/多行片段.*命令片段 · 夹具 · && echo MULTI/);
    await click('#results [data-act="snippet:1"]');
    await waitFor(async()=>{const shown=await screen();return shown.includes('echoMULTI-$((2*4))')&&shown.includes('echoSECOND-$((3*3))');},'both lines of the snippet at the prompt');
    await delay(700);
    assert.ok(!/SNIP-42|MULTI-8|SECOND-9/.test(await screen()),'no line of the snippet is executed');
    // A snippet with a parameter asks first; Return in the form fills it in, still without running.
    await click('#toolbar [data-act="search"]');
    await waitFor(()=>has('#results [data-act="snippet:2"]'),'parameter snippet in the search panel');
    await click('#results [data-act="snippet:2"]');
    await waitFor(()=>has('#dialog[open] #snipParam0'),'the parameter form');
    assert.equal(await page('document.activeElement.id'),'snipParam0');
    assert.equal(await page('document.querySelector("#snipParam0").value'),'1');
    await page('document.querySelector("#snipParam0").value="41"');
    await page('document.querySelector("#snipParam0").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');
    await waitFor(async()=>(await screen()).includes('echoPARAM-$((41+1))'),'the snippet with its parameter at the prompt');
    assert.ok(!await has('#dialog[open]'),'the form closes');
    await delay(700);
    assert.ok(!/SNIP-42|MULTI-8|SECOND-9|PARAM-42/.test(await screen()),'still nothing is executed');
    console.log('PASS multi-line and parameter snippets are filled in as one draft without running');

    // An assistant whose CLI is missing says so and offers the install instructions of its plugin.
    await click('.pane:not([hidden]) .heading [data-act^="new:"]');
    await waitFor(()=>has('#dialog[open] [data-act="agent:6"]'),'new-session dialog with the second plugin assistant');
    await click('#dialog [data-act="agent:6"]');
    await click('#dialog [data-act="create"]');
    await waitFor(()=>has('.pane:not([hidden]) .heading [data-act^="agentGuide:"]'),'the install instructions offered in the heading');
    assert.equal((await text('.pane:not([hidden]) .heading [data-act^="agentGuide:"]')).trim(),'安装说明 · example.com','the button says where the page is');
    await waitFor(async()=>/未找到 agentterm-no-such-cli 或 agentterm-nor-this-one CLI/.test(await text('.pane:not([hidden]) .term')),'the terminal naming the missing commands');
    await click('.pane:not([hidden]) .heading [data-act^="agentGuide:"]');
    await waitFor(()=>(global.pluginOpened||[]).includes('https://example.com/ghost/install'),'the install instructions opening in the browser');
    await assert.rejects(invoke('pluginGuide',{key:agent}),/没有提供安装说明/);
    await assert.rejects(invoke('pluginGuide',{key:'https://evil.example/'}),/没有提供安装说明/);
    console.log('PASS a missing CLI offers the install instructions declared by its plugin');

    // Switched off: contributions leave the interface, the theme falls back, the assistant cannot start.
    const off=await invoke('pluginEnable',{id:'smoke/fixture',enabled:false});
    assert.deepEqual([off.plugins[0].enabled,off.contributions.agents,off.contributions.themes],[false,[],[]]);
    await waitFor(async()=>await color('--bg')===before,'built-in colours after the plugin is switched off');
    await click('#toolbar [data-act="search"]');
    await waitFor(()=>has('#results button'),'search panel');
    assert.ok(!await has('#results [data-act="snippet:0"]')&&!await has('#results [data-act="theme:0"]'));
    await click('#dialog [data-act="dismiss"]');
    await sessions.call('terminate',{id:echo.id});
    await click('.srow [data-act="select:'+echo.id+'"]');
    await waitFor(()=>has('.pane:not([hidden]) [data-act="restart:'+echo.id+'"]'),'the stopped plugin session offers a restart');
    await click('.pane:not([hidden]) [data-act="restart:'+echo.id+'"]');
    await waitFor(async()=>/插件已停用或已卸载/.test(await text('.pane:not([hidden]) .term')),'the session explains why it cannot start');
    assert.ok(await has('.srow [data-sid="'+echo.id+'"] .s-off'));
    await assert.rejects(invoke('start',{id:echo.id,token:'t',project,agent,cols:80,rows:24}),/已停用或已卸载/);
    const removed=await invoke('pluginRemove',{id});
    assert.deepEqual(removed.plugins,[]);
    assert.equal(fs.existsSync(path.dirname(directory)),false);
    await assert.rejects(invoke('pluginEnable',{id,enabled:true}),/没有安装/);
    console.log('PASS switching the plugin off removes its contributions; its session stays and explains itself; uninstall deletes it');
  } finally {
    for (const item of await stored().catch(()=>[])) await sessions.call('terminate',{id:item.id}).catch(()=>{});
    if (plugins.get(id)) plugins.remove(id);
    await invoke('store',{state:{projects:[project],folded:[],layout:{},sessions:[],names:{},pins:[]}}).catch(()=>{});
  }
}
module.exports={run};
