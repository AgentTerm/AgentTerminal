// Editor tabs, drafts and external-change handling in Web/app.js against a DOM
// and IPC double, once with the textarea fallback and once with a stand-in for
// the Monaco bridge (window.agentTermEditor). Plus the quick-open file index.
// The real Monaco bundle is covered in the window by Tests/electron-editor.cjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { workspace } = require('../electron/workspace.cjs');
const source = fs.readFileSync(path.join(__dirname,'../Web/app.js'),'utf8');

function fakeMonaco(log) {
  return {
    create(file,text) {
      let value=text, clean=text, forced=false;
      const doc={
        text:()=>value, dirty:()=>forced||value!==clean, mark:()=>value,
        saved(mark=value){clean=mark;forced=false}, touch(){forced=true},
        load(next){value=clean=next;forced=false;log.push('load:'+file);doc.onchange?.()},
        info:()=>({line:1,column:1,lines:value.split('\n').length,eol:value.includes('\r\n')?'CRLF':'LF',language:'plaintext'}),
        dispose(){log.push('dispose:'+file)},
        edit(next){value=next;doc.onchange?.()}
      };
      log.push('create:'+file);
      return doc;
    },
    show(_host,doc,line){log.push('show'+(line?':'+line:''))},
    compare(_host,_doc,original){log.push('compare:'+original)},
    preview(_host,kind){log.push('preview:'+kind)},
    focus(){}, hasFocus:()=>false, run(){}
  };
}

async function launch({monaco=false,layout}={}) {
  const elements=new Map(), log=[], saves=[], disk=new Map([['a.txt','a\r\nb'],['b.md','# b\n'],['c.txt','c\n']]);
  const version=text=>crypto.createHash('sha256').update(text).digest('hex');
  const node=id=>{
    if(elements.has(id))return elements.get(id);
    const el={id,hidden:false,innerHTML:'',dataset:{},textContent:'',value:'',classList:{toggle(){},add(){}},
      style:{setProperty(){}},disabled:false,clientWidth:1100,scrollTop:0,isConnected:true,
      append(){},remove(){},addEventListener(){},querySelector:s=>node('selector:'+s),querySelectorAll(){return []},
      focus(){},showModal(){this.open=true},close(){this.open=false}};
    // New markup means new children: how the page tells its own panel from one another tab has drawn.
    if(id==='panel'){
      let html='';
      Object.defineProperty(el,'innerHTML',{get:()=>html,set(value){html=value;el.firstElementChild={};el.drawn=(el.drawn||0)+1}});
    }
    elements.set(id,el);
    return el;
  };
  const document=Object.assign(node('document'),{getElementById:node,documentElement:node('html'),
    createElement(){const item=node(Symbol());item.firstElementChild=node(Symbol());item.lastElementChild=node(Symbol());return item}});
  const window=Object.assign(node('window'),{
    confirms:[],answer:true,
    async api(op,args){
      switch(op){
        case 'load':return layout?{projects:[],sessions:[],layout}:{};
        case 'store':case 'terminate':return true;
        case 'openProject':return '/tmp/project';
        case 'list':return [...disk.keys()].map(name=>({name,path:name,dir:false}));
        case 'read':
          if(!disk.has(args.path))throw new Error('missing');
          return {text:disk.get(args.path),version:version(disk.get(args.path))};
        case 'save':
          if(version(disk.get(args.path))!==args.version)throw new Error('文件已在外部更改。');
          disk.set(args.path,args.text);saves.push(args);
          return {version:version(args.text)};
        case 'status':return {branch:'main',files:[]};
        case 'files':return {files:[...disk.keys(),'deep/dir/needle.js'],truncated:false};
        default:throw new Error('unexpected operation '+op);
      }
    },
    mountTerminal:()=>({focus(){},dispose(){},fit(){},write(){}})
  });
  if(monaco)window.agentTermEditor=fakeMonaco(log);
  const context={document,window,alert(){},confirm:text=>{window.confirms.push(text);return window.answer},prompt:()=>'',
    innerWidth:1280,crypto,console,Date,queueMicrotask,requestAnimationFrame:fn=>fn(),setInterval(){},setTimeout(){},clearTimeout(){}};
  vm.runInNewContext(source
    .replace('init().catch(e=>{','window.pending=init().catch(e=>{')
    .replace(/\}\)\(\);\s*$/,'window.test={dispatch,active,workspace,checkFile,fuzzy,diffLine,diffParse,editorRefresh,layout:()=>layout};})();'),context);
  await window.pending;
  const {dispatch:go,active,workspace:view,checkFile,fuzzy,diffLine,diffParse,editorRefresh,layout:now}=window.test;
  await go('quick:3');
  node('project').value='0';
  await go('create');
  const v=()=>view(active());
  return {go,v,node,window,disk,saves,log,fuzzy,diffLine,diffParse,editorRefresh,layout:now,
    open:async name=>{await go('file');await go('path:'+v().paths.findIndex(item=>item.path===name))},
    check:file=>checkFile(active(),file,true),
    typed(text){node('text').value=text;node('text').oninput()}};
}

test('textarea fallback: tabs keep separate drafts and closing asks first',async()=>{
  const t=await launch();
  await t.open('a.txt');
  assert.ok(t.node('editorPane').innerHTML.includes('id="text"'),'fallback textarea is rendered without the Monaco bridge');
  t.typed('edited\nb');
  await t.open('c.txt');
  assert.equal(JSON.stringify(Array.from(t.v().files,f=>[f.path,f.dirty])),'[["a.txt",true],["c.txt",false]]');
  assert.equal(t.v().file.path,'c.txt');
  assert.ok(t.node('ftabs').innerHTML.includes('a.txt')&&t.node('ftabs').innerHTML.includes('dot on'));
  assert.equal(t.window.agentTermHasDrafts(),true);
  await t.go('file');
  assert.ok(/title="a\.txt"[\s\S]*?dot on/.test(t.node('tree').innerHTML),'draft dot in the tree for a background tab');
  await t.go('edit');
  await t.go('tab:0');
  assert.equal(t.node('text').value,'edited\r\nb','draft restored when switching back');
  t.window.answer=false;
  await t.go('closeTab:0');
  assert.equal(t.v().files.length,2);
  assert.match(t.window.confirms.at(-1),/关闭 a\.txt/);
  t.window.confirms.length=0;
  await t.go('closeTab:1');
  assert.deepEqual(t.window.confirms,[],'clean tab closes silently');
  await t.go('save');
  assert.equal(t.disk.get('a.txt'),'edited\r\nb','CRLF kept by the fallback');
  assert.equal(t.window.agentTermHasDrafts(),false);
});

test('textarea fallback: external change reloads a clean file and flags a draft',async()=>{
  const t=await launch();
  await t.open('c.txt');
  const f=t.v().file;
  t.disk.set('c.txt','agent\n');
  await t.check(f);
  assert.equal(f.text,'agent\n');
  assert.equal(f.dirty,false);
  t.typed('mine\n');
  t.disk.set('c.txt','agent again\n');
  await t.check(f);
  assert.equal(f.stale.text,'agent again\n');
  assert.equal(f.text,'mine\n','draft untouched');
  assert.ok(t.node('stale').innerHTML.includes('保留草稿')&&!t.node('stale').innerHTML.includes('对比'),'no compare without Monaco');
  assert.equal(t.node('stale').hidden,false);
  await assert.rejects(t.go('save'),/外部更改/);
  await t.go('keepDraft');
  assert.equal(f.stale,null);
  assert.equal(f.dirty,true);
  await t.go('save');
  assert.equal(t.disk.get('c.txt'),'mine\n');
});

test('Monaco bridge: one document per tab, save, compare, keep and discard',async()=>{
  const t=await launch({monaco:true});
  await t.open('a.txt');
  await t.open('c.txt');
  assert.deepEqual(t.log.filter(item=>item.startsWith('create')),['create:a.txt','create:c.txt']);
  assert.ok(!t.node('editorPane').innerHTML.includes('id="text"'),'no textarea when the bridge exists');
  const [a,c]=t.v().files;
  await t.go('tab:0');
  await t.go('tab:1');
  assert.equal(t.log.filter(item=>item.startsWith('create')).length,2,'switching tabs reuses the documents');
  a.doc.edit('x\r\ny');
  assert.equal(a.dirty,true);
  assert.equal(t.window.agentTermHasDrafts(),true);
  await t.go('tab:0');
  await t.go('save');
  assert.equal(t.saves.at(-1).text,'x\r\ny');
  assert.equal(a.dirty,false);

  t.disk.set('c.txt','from agent\n');
  await t.check(c);
  assert.ok(t.log.includes('load:c.txt'),'clean document follows the disk');
  assert.equal(c.doc.text(),'from agent\n');

  a.doc.edit('draft');
  t.disk.set('a.txt','external');
  await t.check(a);
  assert.equal(a.stale.text,'external');
  assert.equal(a.doc.text(),'draft');
  await t.go('compare');
  assert.equal(t.log.at(-1),'compare:external');
  t.disk.set('a.txt','external 2');
  await t.check(a);
  assert.equal(t.log.at(-1),'compare:external 2','comparison follows further changes');
  await t.go('keepDraft');
  assert.equal(a.dirty,true);
  assert.equal(a.compare,false);
  await t.go('save');
  assert.equal(t.disk.get('a.txt'),'draft');

  a.doc.edit('second draft');
  t.disk.set('a.txt','external 3');
  await t.check(a);
  t.window.confirms.length=0;
  await t.go('discardDraft');
  assert.equal(a.doc.text(),'external 3');
  assert.equal(a.dirty,false);
  assert.equal(a.stale,null);
  assert.deepEqual(t.window.confirms,[],'the bar button is the confirmation');

  t.disk.delete('c.txt');
  await t.check(c);
  assert.ok(c.gone,'unreadable file is reported, tab kept');
  await t.go('tab:1');
  await t.go('closeTab:1');
  assert.ok(t.log.includes('dispose:c.txt'));
  await t.open('b.md');
  await t.go('preview');
  assert.equal(t.log.at(-1),'preview:markdown');
  await t.go('close');
  assert.ok(t.log.includes('dispose:a.txt')&&t.log.includes('dispose:b.md'),'documents are released with the last session of a directory');
});

test('quick open ranks fuzzy matches and jumps to a line; review maps a hunk to its first changed line',async()=>{
  const t=await launch({monaco:true});
  assert.ok(t.fuzzy('needle','deep/dir/needle.js')>t.fuzzy('needle','deep/needle-dir/x.js'));
  assert.ok(t.fuzzy('ddn','deep/dir/needle.js')>0);
  assert.equal(t.fuzzy('zzz','deep/dir/needle.js'),-1);
  await t.go('quickOpen');
  await new Promise(resolve=>setImmediate(resolve));
  t.node('quickQuery').value='c.txt:7';
  t.node('quickQuery').oninput();
  assert.deepEqual({...t.v().quick[0]},{path:'c.txt',line:7});
  await t.go('openPath:0');
  assert.equal(t.v().file.path,'c.txt');
  assert.ok(t.log.includes('show:7'),'opened at the requested line');
  const text='--- a/f\n+++ b/f\n@@ -1,3 +1,3 @@\n ctx\n-old\n+new\n ctx\n@@ -40,2 +40,3 @@\n ctx\n+added';
  const item={top:0,data:t.diffParse({text})},flow={box:{scrollTop:0,clientHeight:60}};
  assert.equal(t.diffLine(flow,item),2);
  flow.box.scrollTop=140;
  assert.equal(t.diffLine(flow,item),41,'the hunk that has reached the top');
  item.top=400;
  assert.equal(t.diffLine(flow,item),2,'a file further down starts at its first change');
});

const tabsOf=t=>[...t.node('tabs').innerHTML.matchAll(/class="tab ([^"]*)" data-act="(\w+)"/g)].map(m=>m[2]+(/cur/.test(m[1])?'*':'')).filter(name=>!name.startsWith('plugins'));
const part=(t,name)=>t.node('selector:.'+name);
const halvesOf=t=>[!part(t,'splitSide').hidden,!part(t,'splitMain').hidden];

test('two columns: one tab for the tree and the editor, which stay in the page and both keep up',async()=>{
  const t=await launch({monaco:true,layout:{right:680,inspector:true}});
  assert.deepEqual(tabsOf(t),['file*','review','git']);
  assert.deepEqual(halvesOf(t),[true,true]);
  assert.match(t.node('editorPane').innerHTML,/选择文本文件/);
  const drawn=t.node('panel').drawn,rows=t.node('tree').innerHTML;
  t.node('tree').contains=()=>true;
  await t.go('path:'+t.v().paths.findIndex(item=>item.path==='a.txt'));
  assert.equal(t.v().file.path,'a.txt');
  assert.equal(t.v().tab,'file','a click in the tree leaves the focus there');
  assert.deepEqual(tabsOf(t),['file*','review','git']);
  assert.equal(t.node('panel').drawn,drawn,'the panel is not built again');
  assert.equal(t.node('tree').innerHTML,rows,'nor are the rows of the tree');
  t.node('tree').contains=()=>false;
  await t.go('quickOpen');
  await new Promise(resolve=>setImmediate(resolve));
  t.node('quickQuery').value='c.txt';t.node('quickQuery').oninput();
  await t.go('openPath:0');
  assert.equal(t.v().tab,'edit');
  assert.deepEqual(tabsOf(t),['file*','review','git'],'the shared tab is marked for either half');
  const shows=t.log.filter(item=>item==='show').length;
  await t.go('closeTab:0');
  assert.equal(t.log.filter(item=>item==='show').length,shows,'closing another tab does not draw the editor again');
  // While the tree has the focus the editor still saves and follows the disk.
  t.v().tab='file';
  t.v().file.doc.edit('draft');
  await t.go('save');
  assert.equal(t.disk.get('c.txt'),'draft');
  t.v().file.checked=0;
  t.disk.set('c.txt','agent\n');
  t.editorRefresh();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(t.v().file.doc.text(),'agent\n');
  // And the tree is read again while the editor has it.
  t.v().tab='edit';
  t.disk.set('new.txt','n');
  await t.go('refresh');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(t.node('tree').innerHTML,/new\.txt/);
});

test('two columns: the tree can be put away and comes back for locate and "browse files"',async()=>{
  const t=await launch({monaco:true,layout:{right:680,inspector:true}});
  await t.open('a.txt');
  assert.match(t.node('treeButton').innerHTML,/data-act="treeToggle"[^>]*收起文件树/);
  const drawn=t.node('panel').drawn,shows=t.log.length;
  await t.go('treeToggle');
  assert.equal(t.layout().treeOff,true);
  assert.deepEqual(halvesOf(t),[false,true]);
  assert.match(t.node('treeButton').innerHTML,/显示文件树/);
  assert.deepEqual([t.node('panel').drawn,t.log.length],[drawn,shows],'the editor is left alone');
  await t.go('review');
  await t.go('file',{closest:selector=>selector==='#tabs'});
  assert.deepEqual([t.layout().treeOff,t.v().tab],[true,'edit'],'the tab keeps the tree away');
  await t.go('locate');
  assert.deepEqual([t.layout().treeOff,t.v().tab],[false,'file']);
  assert.deepEqual(halvesOf(t),[true,true]);
  await t.go('treeToggle');
  await t.go('file');
  assert.equal(!!t.layout().treeOff,false);
  const again=await launch({monaco:true,layout:{right:680,inspector:true,treeOff:true,tree:300}});
  assert.deepEqual(halvesOf(again),[false,true],'the choice is kept for the next start');
  assert.deepEqual([again.layout().treeOff,again.layout().tree],[true,300]);
  assert.match(again.node('editorPane').innerHTML,/显示文件树/);
});

test('changing between one column and two keeps the draft, the editor and the half in use',async()=>{
  for(const monaco of [true,false]){
    const t=await launch({monaco});
    await t.open('a.txt');
    assert.deepEqual(tabsOf(t),['file','edit*','review','git']);
    assert.deepEqual(halvesOf(t),[false,true]);
    assert.match(t.node('treeButton').innerHTML,/data-act="locate"[^>]*返回文件树并定位当前文件/);
    if(monaco)t.v().file.doc.edit('draft');else t.typed('draft');
    const drawn=t.node('panel').drawn,shows=t.log.length,pane=t.node('editorPane').innerHTML;
    t.node('editorPane').innerHTML=pane+'<!--same-->';
    for(const wide of [true,false]){
      await t.go('zoom');
      await Promise.resolve();
      assert.deepEqual(halvesOf(t),[wide,true]);
      assert.equal(t.v().tab,'edit');
      assert.deepEqual(tabsOf(t),wide?['file*','review','git']:['file','edit*','review','git']);
      assert.deepEqual([t.node('panel').drawn,t.log.length],[drawn,shows],'neither the panel nor the editor is drawn again');
      assert.ok(t.node('editorPane').innerHTML.endsWith('<!--same-->'));
      assert.match(t.node('treeButton').innerHTML,wide?/treeToggle/:/locate/);
    }
    assert.equal(t.window.agentTermHasDrafts(),true);
    await t.go('zoom');await Promise.resolve();
    t.v().tab='file';
    await t.go('zoom');await Promise.resolve();
    assert.deepEqual(halvesOf(t),[true,false],'the tree stays when it was in use');
    await t.go('edit');
    assert.equal(monaco?t.v().file.doc.text():t.node('text').value,'draft');
  }
});

test('files lists tracked and untracked files, honours .gitignore, and needs a repository',async t=>{
  const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-files-')));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const root=path.join(home,'project'), plain=path.join(home,'plain');
  fs.mkdirSync(path.join(root,'src/深'),{recursive:true});
  fs.mkdirSync(plain);
  const env={...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'};
  const git=(...args)=>execFileSync('git',args,{cwd:root,env});
  for (const [name,text] of [['tracked.txt','a'],['src/深/中文 文件.ts','b'],['.gitignore','*.log\nbuild/\n'],['debug.log','c']])
    fs.writeFileSync(path.join(root,name),text);
  git('init','-q');
  git('add','tracked.txt','.gitignore');
  fs.writeFileSync(path.join(root,'untracked.md'),'d');
  const result=await workspace(root,path.join(home,'trees'),'files',{});
  assert.deepEqual([...result.files].sort(),['.gitignore','src/深/中文 文件.ts','tracked.txt','untracked.md']);
  assert.equal(result.truncated,false);
  await assert.rejects(workspace(plain,path.join(home,'trees'),'files',{}));
});
