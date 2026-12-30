'use strict';
// Persistence of sidebar management data, databases written by earlier versions,
// and the path checks behind "show in the file manager". Everything lives in
// temporary directories; the opener is a recorder, so no Finder window appears.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { Store } = require('../electron/store.cjs');
const { check, reveal } = require('../electron/reveal.cjs');

const temp=t=>{
  const dir=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-manage-')));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
};
const layout={left:240,right:400,sidebar:true,inspector:true};

test('management fields persist, validate and roll back together',t=>{
  const home=temp(t), a=path.join(home,'项目 a'), b=path.join(home,'b');
  fs.mkdirSync(a);fs.mkdirSync(b);
  const ids=[randomUUID(),randomUUID(),randomUUID()];
  let store=new Store(home);
  store.authorize(a);store.authorize(b);
  const session=(id,base,extra={})=>({id,base,project:base,agent:'shell',title:'会话',...extra});
  const state={projects:[a,b],folded:[],layout:{...layout,sort:'recent',junk:'x'},
    sessions:[session(ids[0],a,{pinned:true,created:1700000000000,used:1700000005000,output:'never stored'}),
      session(ids[1],a,{archived:true}),session(ids[2],b,{pinned:'yes',archived:1,created:-4,used:1.5})],
    names:{[a]:'<主仓库>',[b]:'','/not/listed':'ghost'},pins:[b,'/not/listed']};
  assert.equal(store.store(state),true);
  store.close();

  store=new Store(home);
  const loaded=store.load();
  assert.deepEqual(loaded.sessions.map(s=>[s.id,s.pinned,s.archived,s.created,s.used]),[
    [ids[0],true,false,1700000000000,1700000005000],[ids[1],false,true,0,0],[ids[2],false,false,0,0]],
    'only real booleans and positive integer times are kept');
  assert.deepEqual(loaded.names,{[a]:'<主仓库>'});
  assert.deepEqual(loaded.pins,[b]);
  assert.deepEqual(loaded.layout,{...layout,sort:'recent'});
  assert.ok(!JSON.stringify(loaded).includes('never stored')&&!JSON.stringify(loaded).includes('ghost'));

  // A caller that does not send names or pins (the worktree removal path) leaves them alone.
  store.store({projects:[a,b],folded:[],layout,sessions:[session(ids[0],a,{pinned:true})]});
  let next=store.load();
  assert.deepEqual([next.names,next.pins,next.layout.sort],[{[a]:'<主仓库>'},[b],'manual']);
  assert.deepEqual(next.sessions.map(s=>[s.id,s.pinned]),[[ids[0],true]]);
  store.store({projects:[a,b],folded:[],layout,sessions:[],names:{[b]:'乙'}});
  next=store.load();
  assert.deepEqual([next.names,next.pins],[{[b]:'乙'},[b]],'names replaced, pins kept');
  store.store({projects:[a,b],folded:[],layout,sessions:[],pins:[]});
  assert.deepEqual([store.load().names,store.load().pins],[{[b]:'乙'},[]]);
  // A project that leaves the list takes its display name and pin with it.
  store.store({projects:[a],folded:[],layout,sessions:[],names:{[a]:'甲',[b]:'乙'},pins:[a,b]});
  assert.deepEqual([store.load().names,store.load().pins],[{[a]:'甲'},[a]]);

  // Anything invalid rolls the whole write back, including the management tables.
  const before=JSON.stringify(store.load());
  const good={projects:[a],folded:[],layout:{...layout,sort:'state'},sessions:[session(ids[0],a,{archived:true})],names:{[a]:'新'},pins:[]};
  for (const bad of [
    {...good,sessions:[session(ids[0],a),session(ids[0],a)]},
    {...good,sessions:[session(ids[0],'/elsewhere')]},
    {...good,sessions:[session(ids[0],a,{title:'x'.repeat(300)})]},
    {...good,names:{[a]:'x'.repeat(300)}},
    {...good,names:{[a]:{toString(){return 'x';}}}},
    {...good,names:'甲'},{...good,names:[]},{...good,names:null},{...good,pins:{}},{...good,pins:'all'},
    {...good,projects:[a,7]}
  ]) {
    assert.throws(()=>store.store(bad));
    assert.equal(JSON.stringify(store.load()),before);
  }
  // Layout sort is constrained; property names from Object.prototype are not accepted as names.
  store.store({...good,layout:{...layout,sort:'__proto__'}});
  assert.equal(store.load().layout.sort,'manual');
  const proto=path.join(home,'constructor');
  fs.mkdirSync(proto);
  assert.throws(()=>store.store({...good,projects:[a,'constructor']}));
  store.close();
});

test('a database written by an earlier version opens with defaults, and the earlier writer still works',t=>{
  const home=temp(t), project=path.join(home,'old project');
  fs.mkdirSync(project);
  const id=randomUUID();
  // The schema and rows exactly as the previous release created them.
  const db=new DatabaseSync(path.join(home,'workspace.sqlite'));
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (path TEXT PRIMARY KEY, identity TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, base TEXT NOT NULL, project TEXT NOT NULL,
      agent TEXT NOT NULL, title TEXT NOT NULL, position INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS worktrees (path TEXT PRIMARY KEY, base TEXT NOT NULL, origin TEXT NOT NULL);
  `);
  const stat=fs.lstatSync(project,{bigint:true});
  db.prepare('INSERT INTO projects VALUES (?,?)').run(project,stat.dev+'/'+stat.ino);
  db.prepare("INSERT INTO settings VALUES ('secret',?)").run('s'.repeat(64));
  db.prepare("INSERT INTO settings VALUES ('layout',?)").run(JSON.stringify({projects:[project],folded:[project],layout}));
  db.prepare('INSERT INTO sessions VALUES (?,?,?,?,?,?)').run(id,project,project,'claude','旧会话',0);
  db.close();

  let store=new Store(home);
  assert.equal(store.secret,'s'.repeat(64),'the connection secret survives the upgrade');
  assert.equal(store.directory(project),project);
  const loaded=store.load();
  assert.deepEqual(loaded,{projects:[project],folded:[project],layout,names:{},pins:[],
    sessions:[{id,base:project,project,agent:'claude',title:'旧会话',pinned:false,archived:false,created:0,used:0}]});
  assert.deepEqual(store.roots(),[project]);
  store.store({...loaded,sessions:[{...loaded.sessions[0],pinned:true,created:5}],names:{[project]:'新名字'},pins:[project]});
  store.close();

  // Going back: the previous release writes six positional columns and its own layout JSON.
  const again=new DatabaseSync(path.join(home,'workspace.sqlite'));
  again.exec('BEGIN');
  again.prepare("INSERT OR REPLACE INTO settings VALUES ('layout', ?)").run(JSON.stringify({projects:[project],folded:[],layout}));
  again.exec('DELETE FROM sessions');
  const other=randomUUID();
  again.prepare('INSERT INTO sessions VALUES (?,?,?,?,?,?)').run(other,project,project,'shell','回退后新建',0);
  again.exec('COMMIT');
  assert.deepEqual(again.prepare('SELECT id,base,project,agent,title FROM sessions ORDER BY position').all().map(row=>row.title),['回退后新建']);
  again.close();

  // And forward again: the orphaned row is ignored, project data is still there.
  store=new Store(home);
  const back=store.load();
  assert.deepEqual(back.sessions,[{id:other,base:project,project,agent:'shell',title:'回退后新建',pinned:false,archived:false,created:0,used:0}]);
  assert.deepEqual([back.names,back.pins],[{[project]:'新名字'},[project]]);
  store.store({...back,names:back.names,pins:back.pins});
  assert.equal(new DatabaseSync(path.join(home,'workspace.sqlite'),{readOnly:true}).prepare('SELECT COUNT(*) AS n FROM session_meta').get().n,1);
  // A project directory that was replaced is no longer a root for anything.
  fs.rmSync(project,{recursive:true});fs.mkdirSync(project);
  assert.deepEqual(store.roots(),[]);
  store.close();
});

test('reveal: only existing directories at, above or below an authorised project',async t=>{
  const home=temp(t), project=path.join(home,'work','我的 项目'), outside=path.join(home,'outside');
  for (const dir of [path.join(project,'src','深 层'),outside,path.join(project,'Demo.app','Contents'),path.join(project,'App.xcodeproj'),
    path.join(project,'.claude'),path.join(home,'Tool.app','repo'),path.join(home,'work','sibling')]) fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(project,'file.txt'),'x');
  fs.writeFileSync(path.join(project,'run.command'),'#!/bin/sh\n');
  fs.symlinkSync(outside,path.join(project,'escape'));
  fs.symlinkSync(path.join(project,'src'),path.join(project,'inside'));
  fs.symlinkSync(path.join(project,'file.txt'),path.join(project,'file-link'));
  fs.symlinkSync(path.join(project,'Demo.app'),path.join(project,'launcher'));
  fs.symlinkSync(path.join(home,'missing'),path.join(project,'dangling'));
  const roots=[project,path.join(home,'Worktrees')];
  const opened=[], shown=[];
  const opener={open:async dir=>{opened.push(dir);return '';},show(dir){shown.push(dir);}};
  const go=target=>reveal(target,roots,opener);

  // The project, each ancestor up to the root, and directories inside it.
  for (const dir of [project,path.join(home,'work'),home,path.dirname(home),path.parse(home).root,path.join(project,'src'),
    path.join(project,'src','深 层'),path.join(project,'.claude')]) {
    assert.equal(await go(dir),true);
    assert.equal(opened.at(-1),dir);
  }
  assert.equal(await go(project+path.sep),true,'a trailing separator is the same directory');
  assert.equal(await go(path.join(project,'src','..','src')),true);
  assert.equal(opened.at(-1),path.join(project,'src'),'the resolved path is what gets opened');
  assert.equal(await go(path.join(project,'inside')),true,'a link that stays inside is followed');
  assert.equal(opened.at(-1),path.join(project,'src'));
  // A name with an extension may be a document package: it is selected in its parent, never opened.
  const before=opened.length;
  assert.equal(await go(path.join(project,'App.xcodeproj')),true);
  assert.deepEqual([shown,opened.length],[[path.join(project,'App.xcodeproj')],before]);

  const refused=async(target,pattern)=>{
    const count=opened.length+shown.length;
    await assert.rejects(go(target),pattern,String(target));
    assert.equal(opened.length+shown.length,count,'nothing is opened for '+String(target));
  };
  await refused(outside,/已授权/);
  await refused(path.join(home,'work','sibling'),/已授权/);
  await refused(path.join(project,'..','sibling'),/已授权/);
  await refused(path.join(project,'escape'),/已授权/);
  await refused(path.join(project,'file.txt'),/只能打开文件夹/);
  await refused(path.join(project,'file-link'),/只能打开文件夹/);
  await refused(path.join(project,'run.command'),/只能打开文件夹/);
  await refused(path.join(project,'Demo.app'),/应用程序或程序包/);
  await refused(path.join(project,'Demo.app','Contents'),/应用程序或程序包/);
  await refused(path.join(project,'launcher'),/应用程序或程序包/);
  await refused(path.join(project,'missing'),/不存在/);
  await refused(path.join(project,'dangling'),/不存在/);
  for (const bad of ['','.','src','./src','../outside','~','~/Documents','file://'+project,'file:///','https://example.com/','smb://server/share',
    '//server/share','\\\\server\\share',project+'\0',project+'\0/../..','x'.repeat(5000),null,undefined,42,{},[project],
    {toString(){return project;}},true]) await refused(bad,/只能打开本机的文件夹/);
  // A project that itself sits inside an application bundle is refused as well.
  await assert.rejects(reveal(path.join(home,'Tool.app','repo'),[path.join(home,'Tool.app','repo')],opener),/应用程序或程序包/);
  // Without authorised roots nothing can be opened, and a root that no longer exists grants nothing.
  await assert.rejects(reveal(project,[],opener),/已授权/);
  await assert.rejects(reveal(project,undefined,opener),/已授权/);
  await assert.rejects(reveal(home,[path.join(home,'gone')],opener),/已授权/);
  // The file manager's own error reaches the user.
  await assert.rejects(reveal(project,roots,{open:async()=>'no handler',show(){}}),/无法打开文件夹：no handler/);
  assert.deepEqual(check(project,roots),{dir:project,select:false});
  // Electron's shell has the same shape.
  const shell={calls:[],async openPath(dir){this.calls.push(['open',dir]);return '';},showItemInFolder(dir){this.calls.push(['show',dir]);}};
  await reveal(project,roots,shell);
  await reveal(path.join(project,'App.xcodeproj'),roots,shell);
  assert.deepEqual(shell.calls,[['open',project],['show',path.join(project,'App.xcodeproj')]]);
});
