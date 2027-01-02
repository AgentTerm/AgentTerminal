// Run in an isolated profile using "npm run test:electron". Nothing from the
// regular user workspace or any real agent account is loaded.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

async function waitFor(check, label) {
  for (let n=0;n<150;n++) {
    if (await check()) return;
    await delay(60);
  }
  throw Error('Timed out: '+label);
}

async function run(win,store,sessions) {
  const web=win.webContents;
  const project=store.authorize(store.home);
  process.env.ZDOTDIR=project;
  process.env.HISTFILE=process.platform==='win32' ? 'NUL' : '/dev/null';
  const id=randomUUID();
  fs.writeFileSync(path.join(project,'smoke.txt'),'中文');
  await waitFor(()=>web.executeJavaScript("Boolean(window.mountTerminal && document.querySelector('#nav button'))"),'renderer startup');
  assert.equal(await web.executeJavaScript("typeof window.require"),'undefined');
  assert.equal(await web.executeJavaScript("typeof window.process"),'undefined');
  const data=await web.executeJavaScript("window.desktop.invoke('read',"+JSON.stringify({project,path:'smoke.txt'})+")");
  assert.equal(data.text,'中文');
  await assert.rejects(web.executeJavaScript("window.desktop.invoke('authorize',{})"));
  console.log('PASS renderer, preload isolation, UTF-8 file IPC');
  {
    // Worktree and hunk operations through the real preload allowlist and IPC dispatch.
    const {execFileSync}=require('node:child_process');
    const repo=path.join(project,'smoke-repo');
    fs.mkdirSync(repo);
    const git=(...args)=>execFileSync('git',['-c','user.name=Smoke','-c','user.email=smoke@example.invalid',...args],{cwd:repo});
    git('init','-q');fs.writeFileSync(path.join(repo,'a.txt'),'one\n');git('add','a.txt');git('commit','-qm','base');
    const base=store.authorize(repo);
    const invoke=(op,args)=>web.executeJavaScript('window.desktop.invoke('+JSON.stringify(op)+','+JSON.stringify({project:base,...args})+')');
    const tree=await invoke('worktree',{});
    assert.equal(path.dirname(tree),fs.realpathSync(path.join(project,'Worktrees')));
    fs.writeFileSync(path.join(tree,'draft.txt'),'keep me');
    assert.equal((await invoke('treeStatus',{tree})).dirty,1);
    await assert.rejects(invoke('treeRemove',{tree}),/未提交/);
    await assert.rejects(invoke('treeRemove',{tree:base}),/拒绝/);
    fs.rmSync(path.join(tree,'draft.txt'));
    assert.equal((await invoke('trees',{})).trees[0].removable,true);
    assert.equal(await invoke('treeRemove',{tree}),true);
    assert.equal(fs.existsSync(tree),false);
    fs.writeFileSync(path.join(repo,'a.txt'),'two\n');
    const diff=await invoke('diff',{path:'a.txt',detail:true});
    await assert.rejects(invoke('hunk',{path:'a.txt',staged:false,hunk:0,version:'stale'}),/差异已变化/);
    assert.equal(await invoke('hunk',{path:'a.txt',staged:false,hunk:0,version:diff.version}),true);
    assert.equal(git('diff','--cached','--name-only').toString().trim(),'a.txt');
    console.log('PASS worktree status, guarded removal and hunk staging over IPC');

    // Checkpoints through the same allowlist: ownership, restore, discard and cleanup.
    const sid=randomUUID(), text=file=>fs.readFileSync(path.join(repo,file),'utf8');
    const earlier=store.load();
    const keep=state=>web.executeJavaScript("window.desktop.invoke('store',"+JSON.stringify({state})+")");
    const saved=sessions=>keep({projects:[base],folded:[],layout:{},sessions});
    const refs=()=>git('for-each-ref','--format=%(contents:subject)','refs/agentterm/checkpoints/').toString().trim();
    await assert.rejects(invoke('checkpoint',{session:sid}),/会话不属于此目录/);
    await saved([{id:sid,base,project:base,agent:'shell',title:'检查点'}]);
    fs.writeFileSync(path.join(repo,'a.txt'),'three\n');
    fs.writeFileSync(path.join(repo,'n.txt'),'new\n');
    const head=git('rev-parse','HEAD').toString();
    assert.equal((await invoke('checkpoint',{session:sid,reason:'restore'})).seq,1);
    assert.equal(refs(),'AgentTerm checkpoint [manual]','the window cannot choose the reason');
    await assert.rejects(invoke('checkpoint',{session:'../../heads/main'}),/会话标识无效/);
    await assert.rejects(invoke('checkpointRestore',{session:randomUUID(),seq:1,version:'x'}),/会话不属于此目录/);
    fs.writeFileSync(path.join(repo,'a.txt'),'four\n');
    fs.rmSync(path.join(repo,'n.txt'));
    assert.deepEqual((await invoke('checkpointFiles',{session:sid})).files,[{path:'a.txt',kind:'M'},{path:'n.txt',kind:'D'}]);
    assert.match((await invoke('checkpointDiff',{session:sid,path:'a.txt'})).text,/-three\n\+four/);
    const plan=await invoke('checkpointPlan',{session:sid,seq:1});
    assert.equal((await invoke('checkpointRestore',{session:sid,seq:1,version:plan.version})).undo,2);
    assert.deepEqual([text('a.txt'),text('n.txt')],['three\n','new\n']);
    const unstaged=await invoke('diff',{path:'a.txt',detail:true});
    await assert.rejects(invoke('discard',{path:'a.txt',hunk:0,version:'stale',session:sid}),/差异已变化/);
    assert.deepEqual(await invoke('discard',{path:'a.txt',hunk:0,version:unstaged.version,session:sid}),{checkpoint:3});
    assert.equal(text('a.txt'),'two\n');
    assert.equal((await invoke('checkpoints',{session:sid})).list.length,3);
    assert.equal(git('rev-parse','HEAD').toString(),head);
    assert.equal(git('diff','--cached','--name-only').toString().trim(),'a.txt','the index is as the user left it');
    await saved([]);
    await waitFor(()=>refs()==='','checkpoint refs removed with the session');
    await keep({projects:earlier.projects || [],folded:earlier.folded || [],layout:earlier.layout || {},sessions:earlier.sessions});
    console.log('PASS checkpoints, restore and hunk discard over IPC; refs cleared with the session');
  }
  let token=randomUUID(), ready=false, output='', error;
  const receive=(incoming,event)=>{
    if (incoming!==token) return;
    if (event.error) error=event.error;
    if (event.ready) ready=true;
    if (event.replay || event.data) {
      output+=Buffer.from(event.replay||event.data,'base64').toString();
      sessions.ack(id,incoming);
    }
  };
  const attach=async()=>{
    await sessions.call('start',{id,token,project,agent:'shell',cols:86,rows:27},receive);
    await waitFor(()=>{ if (error) throw Error(error);return ready; },'PTY handshake');
  };
  const input=text=>sessions.call('input',{id,token,data:Buffer.from(text+'\r').toString('base64')});
  try {
    const windows=process.platform==='win32';
    await attach();
    await input(windows ? '$env:AT_TEST="live"; echo "FIRST-$env:AT_TEST"' : 'export AT_TEST=live; echo FIRST-$AT_TEST');
    await waitFor(()=>output.includes('FIRST-live'),'PTY command');
    sessions.detach();
    const previous=token;
    token=randomUUID();ready=false;output='';
    await attach();
    assert.ok(output.includes('FIRST-live'),'worker replay missing');
    await assert.rejects(sessions.call('input',{id,token:previous,data:'YQ=='}));
    await input(windows ? 'echo "RECONNECTED-$env:AT_TEST"' : 'echo RECONNECTED-$AT_TEST');
    await waitFor(()=>output.includes('RECONNECTED-live'),'persistent shell');
    console.log('PASS detached PTY reconnect, replay and stale connection rejection');
  } finally {
    await sessions.call('terminate',{id});
  }
  await require('./electron-terminal.cjs').run(win,store,sessions,project);
  await require('./electron-blocks.cjs').run(win,store,sessions,project);
  await require('./electron-editor.cjs').run(win,store,sessions);
  await require('./review-smoke.cjs').run(win,store,sessions);
}
module.exports={run};
