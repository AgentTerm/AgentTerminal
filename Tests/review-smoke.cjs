'use strict';
// The review panel in the real window: layout at several panel widths, continuous scrolling from one
// file into the next, and actions that must reach the file their button belongs to. Called from
// electron-smoke.cjs with its isolated profile; uses a throwaway Git repository and one shell session.
// AGENTTERM_SHOTS=<directory> keeps screenshots (AGENTTERM_LIGHT=1 adds light ones, without the editor's
// and terminal's own light colours), AGENTTERM_SCALE=1 adds the timed 300-file repository.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');

async function waitFor(check,label,ms=15000){
  const until=Date.now()+ms;
  while(Date.now()<until){const last=await check();if(last)return last;await delay(30)}
  throw Error('Timed out: '+label);
}
// Runs inside the page. Positions are measured in the DOM, not taken from the code under test.
const helper=`(()=>{
  const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
  const box=()=>q('#diff')||q('#gitDiff');
  const name=node=>node.querySelector('.fileHead .name')?.textContent||'';
  window.__rv={
    confirms:[],
    files:()=>all('.flowFile').map(n=>{const a=n.getBoundingClientRect(),b=box().getBoundingClientRect();
      return {name:name(n),staged:!!n.querySelector('.fileTag'),top:Math.round(a.top-b.top),height:a.height,rows:n.querySelectorAll('.line').length,
        real:n.firstElementChild?Math.round(n.lastElementChild.getBoundingClientRect().bottom-a.top):null,
        loading:/正在读取差异/.test(n.textContent)}}),
    // The file whose sticky header is at the top, and the first line visible under it.
    top(){const b=box().getBoundingClientRect(),at=document.elementFromPoint(b.left+60,b.top+1)?.closest('.flowFile'),
      line=document.elementFromPoint(b.left+60,b.top+45)?.closest('.line');
      return {file:at&&name(at),line:line?line.textContent:'',staged:!!at?.querySelector('.fileTag')}},
    picked:()=>{const r=q('#flowList .selected')||q('#flowBar');return r.querySelector('.name')?.textContent},
    pickedSeen:()=>{const a=q('#flowList .selected').getBoundingClientRect(),b=q('#flowList').getBoundingClientRect();return a.top>=b.top-1&&a.bottom<=b.bottom+1},
    scroll:()=>({top:box().scrollTop,max:box().scrollHeight-box().clientHeight,page:box().clientHeight}),
    to(y){box().scrollTop=y},by(y){box().scrollTop+=y},
    button:(file,staged,selector,n=0)=>{const f=all('.flowFile').find(x=>name(x)===file&&!!x.querySelector('.fileTag')===staged);return f?.querySelectorAll(selector)[n]},
    // Anything wider than its box, or controls that overlap.
    faults(){
      const out=[],panel=q('#panel').getBoundingClientRect();
      for(const s of ['#reviewTop>*','.flowBar','.file','.fileHead','.commit','.sinceBar'])for(const n of all(s)){
        const r=n.getBoundingClientRect();
        if(!r.width||!r.height)continue;
        if(r.left<panel.left-1||r.right>panel.right+1)out.push(s+' leaves the panel: '+Math.round(r.right-panel.right));
        const kids=[...n.children].map(c=>[c,c.getBoundingClientRect()]).filter(([,k])=>k.width&&k.height);
        for(const [c,k] of kids)if(k.right>r.right+1)out.push(s+' overflows: '+c.className+' '+c.textContent.slice(0,20));
        for(let i=1;i<kids.length;i++){const a=kids[i-1][1],b=kids[i][1];if(b.left<a.right-1&&b.top<a.bottom-1&&b.bottom>a.top+1)out.push(s+' overlap: '+kids[i][0].textContent.slice(0,20))}
        const label=n.matches('.file,.fileHead')&&n.querySelector('.name');
        if(label&&label.getBoundingClientRect().width<24)out.push(s+' hides the file name '+label.textContent);
      }
      return [...new Set(out)];
    }
  };
  window.confirm=text=>{window.__rv.confirms.push(text);return true};
  return true;
})()`;

async function run(win,store,sessions){
  const web=win.webContents,page=code=>web.executeJavaScript(code,true),shots=process.env.AGENTTERM_SHOTS;
  const home=path.join(store.home,'review-smoke');
  const env={...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'};
  const was=win.getSize(),ids=[];
  const repository=name=>{
    const dir=path.join(home,name);fs.mkdirSync(dir,{recursive:true});
    const git=(...args)=>execFileSync('git',args,{cwd:dir,env,stdio:['ignore','pipe','pipe'],maxBuffer:1e9}).toString();
    git('init','-q','-b','main');git('config','user.name','Smoke');git('config','user.email','smoke@example.invalid');git('config','core.autocrlf','false');
    const write=(file,text)=>{fs.mkdirSync(path.dirname(path.join(dir,file)),{recursive:true});fs.writeFileSync(path.join(dir,file),text)};
    return {dir,git,write,project:store.authorize(dir)};
  };
  const open=async project=>{
    const id=randomUUID();ids.push(id);
    const state={projects:[project],folded:[],layout:{left:200,right:520,sidebar:false,inspector:true},names:{},pins:[],
      sessions:[{id,base:project,project,agent:'shell',title:'Shell',created:Date.now(),used:Date.now()}]};
    await page('window.desktop.invoke("store",'+JSON.stringify({state})+')');
    await web.reload();
    await new Promise(done=>web.once('did-finish-load',done));
    await waitFor(()=>page(`!!document.querySelector('[data-act="select:${id}"]')`),'session row');
    await page(helper);
    await page(`document.querySelector('[data-act="select:${id}"]').click()`);
    await waitFor(()=>page(`!!document.querySelector('#tabs [data-act="review"]')`),'work panel');
    await page(`document.querySelector('#tabs [data-act="review"]').click()`);
    await waitFor(()=>page(`!!document.querySelector('.flowFile .line')`),'diff stream');
  };
  // Drags the panel's own edge, as the user would.
  const widen=async width=>{
    await page(`(()=>{const g=document.querySelector('#inspector>.grip'),e=(t,x)=>g.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:1,clientX:x}));
      g.setPointerCapture=()=>{};e('pointerdown',0);e('pointermove',innerWidth-${width});e('lostpointercapture',0)})()`);
    await waitFor(()=>page(`Math.abs(document.querySelector('#inspector').getBoundingClientRect().width-${width})<2`),'panel '+width);
    await delay(60);
  };
  const shot=async name=>{if(!shots)return;await delay(250);fs.mkdirSync(shots,{recursive:true});fs.writeFileSync(path.join(shots,'review-'+name+'.png'),(await web.capturePage()).toPNG())};
  const settled=()=>waitFor(()=>page(`__rv.files().every(f=>{const h=__rv.scroll().page;return !f.loading||f.top>h||f.top+f.height<0})`),'visible files loaded')
    .catch(async error=>{throw Error(error.message+': '+JSON.stringify(await page('[__rv.files(),__rv.scroll()]')))});
  const key=(keyCode,modifiers=[])=>{web.sendInputEvent({type:'keyDown',keyCode,modifiers});web.sendInputEvent({type:'keyUp',keyCode,modifiers})};
  const rv=code=>page('__rv.'+code),click=(file,staged,selector,n=0)=>page(`__rv.button(${JSON.stringify(file)},${staged},${JSON.stringify(selector)},${n}).click()`);

  try{
    win.setSize(1500,900);
    const r=repository('repo'),body=(count,change={})=>Array.from({length:count},(_,i)=>change[i+1]||'const line'+(i+1)+' = '+(i+1)+';').join('\n')+'\n';
    r.write('a-first.ts',body(60));r.write('src/deeply/nested/directory/with/a/long/path/second.ts',body(300));r.write('pic.bin',Buffer.from([0,1,2,0,255]));
    r.write('src/a-file-name-that-is-much-longer-than-any-narrow-panel-can-show-in-one-line.config.ts',body(20));
    r.write('z/third.ts',body(80));r.write('z/fourth.ts',body(30));
    r.git('add','-A');r.git('commit','-qm','初始提交');
    r.write('a-first.ts',body(60,{3:'const changed3 = 1;',40:'const changed40 = 1;'}));
    r.write('src/deeply/nested/directory/with/a/long/path/second.ts',Array.from({length:300},(_,i)=>'export const rewritten'+i+' = "'+i+'";').join('\n')+'\n');
    r.write('pic.bin',Buffer.from([0,9,9,0,255]));
    r.write('src/a-file-name-that-is-much-longer-than-any-narrow-panel-can-show-in-one-line.config.ts',body(20,{5:'const long = "'+'x'.repeat(300)+'";'}));
    r.write('z/third.ts',body(80,{2:'const staged2 = 1;'}));r.git('add','z/third.ts');
    r.write('z/third.ts',body(80,{2:'const staged2 = 1;',70:'const loose70 = 1;'}));
    r.write('z/fourth.ts',body(30,{1:'const fourth = 1;'}));
    r.write('untracked note.md','# note\n');
    await open(r.project);
    await settled();

    // 1. Nothing leaves its box at any width, and the computed heights are the real ones.
    for(const width of [305,360,420,520,700,1000]){
      await widen(width);await settled();
      assert.equal(await page(`!!document.querySelector('.split.cols')`),width>=640,'two columns at '+width);
      assert.deepEqual(await rv('faults()'),[],'layout at '+width);
      for(const f of await rv('files()'))if(f.real!=null&&!f.loading)assert.ok(Math.abs(f.real-f.height)<1,f.name+' height '+f.real+' / '+f.height);
      await shot(String(width));
    }
    console.log('PASS review layout: 305 to 1000 px, no overflow, one or two columns');

    // 2. Scrolling down runs through every file; the selection follows and stays visible in the list.
    await widen(700);
    const names=(await rv('files()')).map(f=>f.name+(f.staged?'+':'')),seen=[];
    const order=await page(`[...document.querySelectorAll('#flowList .file')].map(n=>n.title.split('/').pop())`);
    await rv('to(0)');await delay(50);
    for(let n=0;n<400;n++){
      const at=await rv('top()'),s=await rv('scroll()');
      if(seen.at(-1)!==at.file)seen.push(at.file);
      if(s.top>=s.max-1)break;
      await waitFor(async()=>await rv('picked()')===at.file,'the selected file is the one at the top',2000);
      assert.ok(await rv('pickedSeen()'),'its row is visible');
      await rv('by(80)');await delay(16);
      if(n%5===0)await settled();
    }
    assert.deepEqual(seen.slice(0,4),order.slice(0,4),'file after file, in list order: '+JSON.stringify(seen));
    await settled();await rv('to(1e9)');
    await waitFor(async()=>await rv('picked()')===order.at(-1),'the end belongs to the last file');
    // With real wheel events too: from the last lines of the first file into the second.
    await rv('to(0)');await settled();
    const spot=await page(`(()=>{const b=document.querySelector('#diff').getBoundingClientRect();return {x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2)}})()`);
    let under='';
    for(let n=0;n<80&&under!==order[1];n++){web.sendInputEvent({type:'mouseWheel',...spot,deltaX:0,deltaY:-40,canScroll:true});await delay(40);under=(await rv('top()')).file}
    assert.equal(under,order[1],'the wheel carries into the second file');
    // A file with one side only (new, not tracked) is coloured as well.
    await page(`[...document.querySelectorAll('#flowList .file')].find(n=>n.title==='untracked note.md').click()`);
    await waitFor(()=>page(`!![...document.querySelectorAll('.flowFile')].find(n=>n.querySelector('.fileHead .name')?.textContent==='untracked note.md')?.querySelector('.code span')`),'colours in a new file');
    console.log('PASS continuous scrolling: '+seen.length+' files in order, selection follows');

    // 3. Clicking in the list.
    await page(`[...document.querySelectorAll('#flowList .file')].at(-1).click()`);await settled();
    assert.equal(await rv('picked()'),order.at(-1),'a click selects its file even when it cannot reach the top');
    await page(`[...document.querySelectorAll('#flowList .file')].find(n=>n.title.endsWith('second.ts')).click()`);await settled();
    assert.deepEqual([(await rv('top()')).file,await rv('picked()')],['second.ts','second.ts'],'a click puts the file at the top');

    // 4. Keys, while the diff has the focus; brackets typed into the commit message stay text.
    win.focus();web.focus();
    await page(`document.querySelector('#diff').focus()`);
    const before=await rv('picked()'),at=order.indexOf(before);
    key(']');await waitFor(async()=>await rv('picked()')===order[at+1],'] goes to the next file');
    key('[');await waitFor(async()=>await rv('picked()')===before,'[ goes back');
    await page(`document.querySelector('#commit').focus()`);
    web.sendInputEvent({type:'keyDown',keyCode:']'});web.sendInputEvent({type:'char',keyCode:']'});web.sendInputEvent({type:'keyUp',keyCode:']'});
    await waitFor(()=>page(`document.querySelector('#commit').value===']'`),'] is typed into the message');
    assert.equal(await rv('picked()'),before);

    // 5. A file above changes on disk while another is being read: place, draft and focus stay.
    await rv('by(1100)');await delay(60);
    const place=await rv('top()');
    r.write('a-first.ts',body(60,{3:'const changed3 = 1;',20:'const more20 = 1;',40:'const changed40 = 1;'}));
    r.write('src/deeply/nested/directory/with/a/long/path/second.ts','// one\n// two\n'+fs.readFileSync(path.join(r.dir,'src/deeply/nested/directory/with/a/long/path/second.ts'),'utf8'));
    await page(`document.querySelector('#reviewTop [data-act="refresh"]').click()`);
    await waitFor(()=>page(`document.querySelector('#diff').textContent.includes('// two')`),'the changed file is redrawn');
    assert.deepEqual(await rv('top()'),place,'the same line is still at the top');
    assert.equal(await page(`document.querySelector('#commit').value`),']');

    // 6. Actions reach the file of their button, whatever is selected, and the right one of its two entries.
    await page(`[...document.querySelectorAll('#flowList .file')].find(n=>n.title.endsWith('fourth.ts')).click()`);await settled();
    await waitFor(()=>page(`!!__rv.button('third.ts',false,'[data-act^="discard:"]')`),'third.ts is on screen');
    assert.equal(await rv('picked()'),'fourth.ts');
    await click('third.ts',false,'[data-act^="discard:"]');
    await waitFor(()=>!fs.readFileSync(path.join(r.dir,'z/third.ts'),'utf8').includes('loose70'),'the loose hunk of third.ts is discarded');
    assert.match((await rv('confirms')).at(-1),/z\/third\.ts/,'the confirmation names that file');
    assert.match(r.git('diff','--cached','--','z/third.ts'),/staged2/,'its staged part is untouched');
    assert.match(r.git('diff','--','z/fourth.ts'),/fourth/,'the selected file is untouched');
    await page(`[...document.querySelectorAll('#flowList .file')].find(n=>n.title==='a-first.ts').click()`);await settled();
    await click('a-first.ts',false,'[data-act^="hunk:"]',2);
    await waitFor(()=>r.git('diff','--cached','--','a-first.ts').includes('changed40'),'the third hunk is staged');
    assert.ok(!/changed3 |more20/.test(r.git('diff','--cached','--','a-first.ts')),'only that hunk');
    await waitFor(()=>page(`[...document.querySelectorAll('#flowList .file')].filter(f=>f.title==='a-first.ts').length===2`),'listed in both groups');
    await page(`__rv.button('a-first.ts',false,'[data-act^="stage:"]').click()`);
    await waitFor(()=>page(`[...document.querySelectorAll('#flowList .file')].filter(f=>f.title==='a-first.ts').length===1`),'staged as a whole');
    await waitFor(async()=>(await rv('top()')).file===order[1],'the next waiting file takes its place');
    console.log('PASS hunks, discard and staging act on the file they belong to');

    // 7. The list put away: one line with the position, the diff below, and commit still at hand.
    for(const width of [360,1000]){
      await widen(width);
      await page(`document.querySelector('[data-act="flowList"]').click()`);await settled();
      assert.equal(await page(`document.querySelectorAll('#flowList,.split').length`),0);
      assert.match(await page(`document.querySelector('#flowBar').textContent`),/第 \d+ \/ 共 \d+ 个/);
      assert.equal(await page(`document.querySelector('#commit').value`),']');
      assert.deepEqual(await rv('faults()'),[],'list put away at '+width);
      await shot(width+'-list-off');
      await page(`document.querySelector('[data-act="flowList"]').click()`);
    }

    // Everything since a checkpoint: read-only, with the way back above the list.
    await page(`document.querySelector('.scope [data-act="scope:last"]').click()`);
    await waitFor(()=>page(`document.querySelectorAll('.sinceBar [data-act^="restoreAsk:"]').length===1&&!!document.querySelector('.flowFile .line')`),'checkpoint scope');
    for(const width of [305,360,700]){await widen(width);await settled();assert.deepEqual(await rv('faults()'),[],'checkpoint scope at '+width);await shot('checkpoint-'+width)}
    assert.equal(await page(`document.querySelectorAll('#diff [data-act^="stage:"],#diff [data-act^="hunk:"],#diff [data-act^="discard:"],#commit').length`),0,'read-only');

    // 8. A commit in the Git tab uses the same stream.
    r.git('add','-A');r.git('commit','-qm','第二个提交');
    await page(`document.querySelector('#tabs [data-act="git"]').click()`);
    await waitFor(()=>page(`!!document.querySelector('[data-act="gitView:history"]')`),'Git tab');
    await page(`document.querySelector('[data-act="gitView:history"]').click()`);
    await waitFor(()=>page(`!!document.querySelector('.gitCommit')`),'history');
    await page(`document.querySelector('.gitCommit').click()`);
    await waitFor(()=>page(`!!document.querySelector('#gitDiff .line')`),'commit diff');
    for(const width of [360,700,1000]){
      await widen(width);await settled();
      assert.deepEqual(await rv('faults()'),[],'commit detail at '+width);
      await shot('commit-'+width);
    }
    await page(`[...document.querySelectorAll('#flowList .file')].find(n=>n.title.endsWith('second.ts')).click()`);await settled();
    assert.equal((await rv('top()')).file,'second.ts');
    assert.equal(await page(`document.querySelectorAll('#gitDiff [data-act^="stage:"],#gitDiff [data-act^="hunk:"],#gitDiff [data-act^="comment:"]').length`),0,'read-only');
    console.log('PASS commit detail: same stream, read-only');

    if(process.env.AGENTTERM_LIGHT){
      // Only the ten base colours differ in a light theme, and a light theme sets this attribute.
      await page(`document.documentElement.dataset.appearance='light'`);
      await widen(1000);await shot('light-commit-1000');
      r.write('a-first.ts',body(60,{9:'const nine = 1;'}));r.write('z/third.ts',body(80,{70:'const x70 = 1;'}));r.write('pic.bin',Buffer.from([0,1]));r.git('add','z/third.ts');
      await page(`document.querySelector('#tabs [data-act="review"]').click()`);
      for(const width of [360,520,700,1000]){await widen(width);await settled().catch(()=>{});await shot('light-'+width)}
    }
    if(process.env.AGENTTERM_SCALE)await scale({repository,open,page,rv,settled,widen,body});
  }finally{
    for(const id of ids)await sessions.call('terminate',{id}).catch(()=>{});
    win.setSize(...was);
    // Leaves the window as the next part of the smoke test expects it: nothing open, no replaced dialogs.
    await page('window.desktop.invoke("store",'+JSON.stringify({state:{projects:[],folded:[],layout:{},sessions:[],names:{},pins:[]}})+')').catch(()=>{});
    await win.loadFile(path.join(__dirname,'../ui-dist/index.html'));
  }
}
// 300 changed files, one of them with 8000 changed lines.
async function scale({repository,open,page,rv,settled,widen}){
  const r=repository('big'),text=(n,mark)=>Array.from({length:n},(_,i)=>'export const '+mark+i+' = call('+i+', "'+mark+'");').join('\n')+'\n';
  for(let i=0;i<300;i++)r.write('pkg'+(i%12)+'/file'+String(i).padStart(3,'0')+'.ts',text(i===150?4100:40+i%60,'old'));
  r.git('add','-A');r.git('commit','-qm','x');
  for(let i=0;i<300;i++)r.write('pkg'+(i%12)+'/file'+String(i).padStart(3,'0')+'.ts',text(i===150?4100:40+i%60,'fresh'));
  let t=Date.now();const ms=()=>{const d=Date.now()-t;t=Date.now();return d};
  await open(r.project);console.log('SCALE open to first rows',ms(),'ms');
  await widen(1000);await settled();ms();
  const order=await page(`[...document.querySelectorAll('#flowList .file')].map(n=>n.title.split('/').pop())`);
  const go=n=>page(`document.querySelectorAll('#flowList .file')[${n}].click()`);
  for(const n of [299,10,200,order.indexOf('file150.ts')]){ms();await go(n);await settled();console.log('SCALE jump to',order[n],ms(),'ms',JSON.stringify(await rv('top()')))}
  await go(0);await settled();
  // Frames while scrolling through everything as fast as the files can be read.
  await page(`window.__gaps=[];window.__run=true;(()=>{let last=performance.now();const f=now=>{__gaps.push(now-last);last=now;if(__run)requestAnimationFrame(f)};requestAnimationFrame(f)})()`);
  ms();let steps=0;
  for(;steps<4000;steps++){const s=await rv('scroll()');if(s.top>=s.max-1)break;await rv('by('+Math.round(s.page*.9)+')');await delay(16)}
  const gaps=(await page(`(__run=false,__gaps)`)).sort((a,b)=>a-b);
  console.log('SCALE scrolled all in',ms(),'ms,',steps,'steps; frame p50/p95/max',[.5,.95,1].map(p=>Math.round(gaps[Math.min(gaps.length-1,Math.floor(gaps.length*p))])).join('/'),'ms');
  await settled();
  console.log('SCALE nodes in the page',await page(`document.querySelectorAll('#diff *').length`),'height',await page(`document.querySelector('#diff').scrollHeight`));
}
module.exports={run};
