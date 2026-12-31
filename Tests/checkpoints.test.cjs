// Checkpoints, restore and hunk discard against real Git. Every repository is
// created in a temporary directory; this project's own repository is never used.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

process.env.GIT_CONFIG_NOSYSTEM='1';
process.env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';
// A private temporary directory shows whether private index files are cleaned up.
const area=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-cp-')));
const scratch=path.join(area,'tmp');
fs.mkdirSync(scratch);
process.env.TMPDIR=process.env.TMP=process.env.TEMP=scratch;
process.env.GIT_OPTIONAL_LOCKS='0'; // the tests' own "git status" must not refresh the index either
test.after(()=>fs.rmSync(area,{recursive:true,force:true}));
const { workspace } = require('../electron/workspace.cjs');
const { limits, refName, PREFIX } = require('../electron/checkpoints.cjs');

const who=['-c','user.name=Tests','-c','user.email=tests@example.invalid'];
const one='11111111-1111-4111-8111-111111111111', two='22222222-2222-4222-8222-222222222222';
const lines=(n,eol='\n')=>Array.from({length:n},(_,i)=>'line '+(i+1)).join(eol)+eol;
const edit=(text,changes)=>text.split('\n').map((line,i)=>changes[i+1]??line).join('\n');
const binary=seed=>Buffer.from(Array.from({length:600},(_,i)=>(i*seed+7)%256));
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function fixture(t,config=[]) {
  const home=fs.mkdtempSync(path.join(area,'repo-'));
  const root=path.join(home,'project');
  fs.mkdirSync(root);
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const raw=(...args)=>execFileSync('git',[...who,...args],{cwd:root,stdio:['ignore','pipe','pipe']});
  const git=(...args)=>raw(...args).toString();
  git('init','-q','-b','main');
  for (const [key,value] of config) git('config',key,value);
  const call=(op,args={},session=one,store)=>workspace(root,path.join(home,'trees'),op,{session,...args},store);
  const file=rel=>path.join(root,rel);
  const write=(rel,data)=>{ fs.mkdirSync(path.dirname(file(rel)),{recursive:true}); fs.writeFileSync(file(rel),data); };
  const commit=(message='commit')=>{ git('add','-A'); git('commit','-qm',message); };
  // Every file below the root except .git, with its bytes.
  const disk=()=>{
    const found={};
    const walk=dir=>{
      for (const entry of fs.readdirSync(path.join(root,dir),{withFileTypes:true})) {
        const rel=dir ? dir+'/'+entry.name : entry.name;
        if (rel==='.git') continue;
        if (entry.isDirectory()) walk(rel);
        else found[rel]=entry.isSymbolicLink() ? 'link:'+fs.readlinkSync(file(rel)) : fs.readFileSync(file(rel)).toString('base64');
      }
    };
    walk('');
    return found;
  };
  // Everything a checkpoint must leave alone.
  const state=()=>({head:git('rev-parse','--verify','-q','HEAD').trim(),branch:git('symbolic-ref','HEAD').trim(),
    index:sha(path.join(root,'.git/index')),entries:git('ls-files','-s','-z'),status:git('status','--porcelain=v2','-z','--untracked-files=all'),
    branches:git('for-each-ref','refs/heads','refs/tags','refs/remotes','refs/stash'),stash:git('stash','list'),disk:disk(),
    locks:fs.readdirSync(path.join(root,'.git')).filter(name=>name.endsWith('.lock'))});
  const refs=(session='')=>git('for-each-ref','--format=%(refname)',PREFIX+session).split('\n').filter(Boolean);
  const blob=(seq,rel,session=one)=>raw('cat-file','blob',refName(session,seq)+':'+rel);
  const names=(seq,session=one)=>git('ls-tree','-r','--name-only','-z',refName(session,seq)).split('\0').filter(Boolean).sort();
  return {home,root,git,raw,call,file,write,commit,disk,state,refs,blob,names};
}
// A repository with awkward content: staged, unstaged and untracked changes, a
// deletion, a staged rename, non-ASCII names with spaces, CRLF and binary data.
function messy(f) {
  f.write('.gitignore','ignored/\n*.secret\n');
  f.write('keep.txt','keep\n');
  f.write('src/改 动.txt',lines(30));
  f.write('crlf.txt',lines(12,'\r\n'));
  f.write('gone.txt','to be deleted\n');
  f.write('old name.txt','renamed content\n');
  f.write('pic.bin',binary(3));
  f.commit('base');
  f.write('src/改 动.txt',edit(lines(30),{2:'STAGED 2',20:'WORK 20'}));
  f.git('add','--','src/改 动.txt');
  f.write('src/改 动.txt',edit(lines(30),{2:'STAGED 2',20:'WORK 20',28:'UNSTAGED 28'}));
  f.write('crlf.txt',edit(lines(12,'\r\n'),{5:'CRLF CHANGED\r'}));
  fs.rmSync(f.file('gone.txt'));
  f.git('mv','old name.txt','新 名字.txt');
  f.write('pic.bin',binary(5));
  f.write('未跟踪 目录/新 文件.txt','untracked 中文\n');
  f.write('new.bin',binary(11));
  f.write('ignored/cache.dat','ignored payload');
  f.write('token.secret','do not capture');
}

test('a checkpoint captures everything and changes nothing: HEAD, branch, index, working tree',async t=>{
  const f=fixture(t);
  messy(f);
  const before=f.state();
  const made=await f.call('checkpoint',{reason:'prompt'});
  assert.deepEqual([made.seq,made.created,made.reason,made.skipped],[1,true,'prompt',0]);
  assert.deepEqual(f.state(),before,'nothing the user owns moved');
  assert.deepEqual(f.refs(),[refName(one,1)]);
  assert.deepEqual(fs.readdirSync(scratch),[],'the private index is removed');
  // The tree is exactly the working directory minus ignored files.
  const expected=Object.keys(before.disk).filter(name=>!name.startsWith('ignored/') && !name.endsWith('.secret')).sort();
  assert.deepEqual(f.names(1),expected);
  assert.ok(expected.includes('未跟踪 目录/新 文件.txt') && expected.includes('新 名字.txt') && !expected.includes('gone.txt') && !expected.includes('old name.txt'));
  for (const name of expected) assert.equal(f.blob(1,name).toString('base64'),before.disk[name],name+' is stored byte for byte');
  assert.ok(f.blob(1,'crlf.txt').includes('\r\n'),'CRLF survives');
  // The commit is not on any branch and records only the trigger.
  const body=f.git('cat-file','commit',refName(one,1));
  assert.match(body,/\n\nAgentTerm checkpoint \[prompt\]\n$/);
  assert.match(body,/author AgentTerm <checkpoints@agentterm\.invalid>/);
  assert.ok(!/^parent /m.test(body));
  assert.equal(f.git('branch','--contains',refName(one,1)).trim(),'');
  assert.ok(Math.abs(made.time-Date.now())<60000);
});

test('identical content is not checkpointed twice; sessions are separate; unborn HEAD works',async t=>{
  const f=fixture(t);
  f.write('a.txt','one\n');
  assert.equal((await f.call('checkpoint')).seq,1,'no commit exists yet');
  const again=await f.call('checkpoint',{reason:'prompt'});
  assert.deepEqual([again.seq,again.created,again.reason],[1,false,'manual']);
  assert.deepEqual(f.refs(),[refName(one,1)]);
  f.commit();
  assert.equal((await f.call('checkpoint')).created,false,'committing does not change the files');
  f.write('a.txt','two\n');
  assert.deepEqual([(await f.call('checkpoint')).seq,(await f.call('checkpoint',{},two)).seq],[2,1]);
  f.write('a.txt','one\n');
  assert.equal((await f.call('checkpoint')).seq,3,'only the previous checkpoint is compared');
  const {list}=await f.call('checkpoints');
  assert.deepEqual(list.map(item=>[item.seq,item.reason,item.changed]),[[3,'manual',0],[2,'manual',1],[1,'manual',0]]);
  await assert.rejects(f.call('checkpoint',{reason:'please rm -rf'}),/参数错误/);
});

test('each session keeps the newest checkpoints only; removing a session clears just its refs',async t=>{
  const f=fixture(t);
  const keep=limits.keep;
  limits.keep=3;
  t.after(()=>{ limits.keep=keep; });
  f.write('a.txt','0\n');f.commit();
  f.git('update-ref','refs/agentterm/other/thing','HEAD');
  await f.call('checkpoint',{},two);
  for (let i=1;i<=5;i++) { f.write('a.txt',i+'\n'); await f.call('checkpoint'); }
  assert.deepEqual(f.refs(one),[3,4,5].map(seq=>refName(one,seq)));
  assert.deepEqual((await f.call('checkpoints')).list.map(item=>item.seq),[5,4,3]);
  assert.deepEqual(f.refs(two),[refName(two,1)]);
  f.write('a.txt','6\n');
  assert.equal((await f.call('checkpoint')).seq,6,'numbers keep growing after pruning');
  assert.equal(await f.call('checkpointClear'),3);
  assert.deepEqual(f.refs(),[refName(two,1)]);
  assert.equal(f.git('for-each-ref','--format=%(refname)','refs/agentterm/other').trim(),'refs/agentterm/other/thing');
  assert.equal(f.git('rev-parse','--abbrev-ref','HEAD').trim(),'main');
  assert.deepEqual((await f.call('checkpoints')).list,[]);
  await assert.rejects(f.call('checkpointFiles'),/还没有检查点/);
});

test('scope: files and per-file diffs from a checkpoint to the working tree',async t=>{
  const f=fixture(t);
  messy(f);
  await f.call('checkpoint');
  assert.deepEqual((await f.call('checkpointFiles')).files,[]);
  // "The last turn": edits on top of files that were already modified, staged or untracked.
  f.write('src/改 动.txt',edit(lines(30),{2:'STAGED 2',20:'WORK 20',28:'UNSTAGED 28',10:'TURN 10'}));
  f.write('未跟踪 目录/新 文件.txt','untracked 中文\n第二行\n');
  f.write('created later.txt','later\n');
  fs.rmSync(f.file('keep.txt'));
  f.write('pic.bin',binary(9));
  f.write('ignored/cache.dat','changed but ignored');
  const before=f.state();
  const scoped=await f.call('checkpointFiles',{seq:0});
  assert.deepEqual([scoped.seq,scoped.reason,scoped.skipped],[1,'manual',0]);
  assert.deepEqual(scoped.files,[{path:'created later.txt',kind:'A'},{path:'keep.txt',kind:'D'},{path:'pic.bin',kind:'M'},
    {path:'src/改 动.txt',kind:'M'},{path:'未跟踪 目录/新 文件.txt',kind:'M'}]);
  const diff=async rel=>(await f.call('checkpointDiff',{seq:1,path:rel})).text;
  const turn=await diff('src/改 动.txt');
  assert.match(turn,/^-line 10\n\+TURN 10$/m);
  assert.ok(!turn.includes('STAGED 2') && !turn.includes('UNSTAGED 28'),'only what changed since the checkpoint');
  assert.match(await diff('未跟踪 目录/新 文件.txt'),/^\+第二行$/m);
  assert.match(await diff('created later.txt'),/new file mode[\s\S]*\+later/);
  assert.match(await diff('keep.txt'),/deleted file mode[\s\S]*-keep/);
  assert.match(await diff('pic.bin'),/Binary files/);
  assert.equal(await diff('crlf.txt'),'','unchanged since the checkpoint');
  const detail=await f.call('checkpointDiff',{path:'keep.txt'});
  assert.equal(detail.seq,1);
  assert.match(detail.version,/^[0-9a-f]{64}$/);
  assert.equal((await f.call('checkpoints')).list[0].changed,5);
  await assert.rejects(f.call('checkpointDiff',{seq:1,path:'../outside'}),/无效的相对路径/);
  await assert.rejects(f.call('checkpointDiff',{seq:1,path:'.git/config'}),/无效的相对路径/);
  await assert.rejects(f.call('checkpointFiles',{seq:9}),/已不存在/);
  assert.deepEqual(f.state(),before,'comparing is read-only');
  assert.deepEqual(fs.readdirSync(scratch),[]);
  assert.deepEqual(f.refs(),[refName(one,1)]);
  const objects=()=>f.git('count-objects','-v').match(/^count: (\d+)/m)[1];
  const count=objects();
  f.write('src/改 动.txt','never stored\n');
  f.write('another new.txt','never stored either\n');
  await f.call('checkpointFiles');await f.call('checkpoints');await f.call('checkpointPlan',{seq:1});await diff('another new.txt');
  assert.equal(objects(),count,'looking writes no objects into the repository');
});

test('restore: files return to the checkpoint exactly, nothing else moves, and it can be undone',async t=>{
  const f=fixture(t);
  messy(f);
  await f.call('checkpoint');
  const then=f.state();
  // Everything an assistant might do in a turn.
  f.write('src/改 动.txt','rewritten\n');
  f.write('crlf.txt',lines(12,'\n'));
  f.write('gone.txt','came back\n');
  fs.rmSync(f.file('新 名字.txt'));
  fs.rmSync(f.file('未跟踪 目录'),{recursive:true});
  f.write('pic.bin',binary(13));
  f.write('fresh dir/新增 untracked.txt','new\n');
  f.write('added.txt','tracked new\n');
  f.git('add','--','added.txt');
  f.write('ignored/cache.dat','ignored and changed');
  f.write('ignored/more.dat','ignored and new');
  f.write('token.secret','rotated');
  const now=f.state();
  const plan=await f.call('checkpointPlan',{seq:1});
  assert.deepEqual([plan.rewrite,plan.create,plan.remove,plan.fresh],[['crlf.txt','pic.bin','src/改 动.txt'],
    ['新 名字.txt','未跟踪 目录/新 文件.txt'],['added.txt','gone.txt'],['fresh dir/新增 untracked.txt']]);
  assert.deepEqual(f.state(),now,'planning changes nothing');
  await assert.rejects(f.call('checkpointRestore',{seq:1,version:'0'.repeat(64)}),/又有变化/);
  await assert.rejects(f.call('checkpointRestore',{seq:1}),/参数错误/);
  assert.deepEqual(f.state().disk,now.disk,'a refused restore changes no file');

  const done=await f.call('checkpointRestore',{seq:1,version:plan.version});
  assert.deepEqual(done,{seq:1,undo:2,rewritten:3,created:2,removed:3,kept:0});
  const after=f.state();
  const ignored=name=>name.startsWith('ignored/') || name.endsWith('.secret');
  const visible=disk=>Object.fromEntries(Object.entries(disk).filter(([name])=>!ignored(name)));
  assert.deepEqual(visible(after.disk),visible(then.disk),'every file is back, byte for byte');
  assert.ok(!fs.existsSync(f.file('fresh dir')),'directories emptied by the restore are removed');
  for (const name of Object.keys(now.disk).filter(ignored)) assert.equal(after.disk[name],now.disk[name],name+' is ignored and untouched');
  for (const key of ['head','branch','index','entries','branches','stash','locks']) assert.deepEqual(after[key],now[key],key+' is untouched');
  assert.match(f.git('cat-file','commit',refName(one,2)),/AgentTerm checkpoint \[restore\]/);
  assert.deepEqual((await f.call('checkpointFiles',{seq:1})).files,[]);

  // Undo: restore the automatic "before restore" checkpoint.
  const back=await f.call('checkpointPlan',{seq:done.undo});
  const undone=await f.call('checkpointRestore',{seq:done.undo,version:back.version});
  assert.equal(undone.undo,3,'undoing is itself checkpointed');
  assert.deepEqual(f.state().disk,now.disk,'the turn is back, including the staged new file and the untracked one');
  assert.deepEqual(f.state().entries,now.entries);
  assert.deepEqual(fs.readdirSync(scratch),[]);
});

test('restore may keep files created after the checkpoint; tracked ones are still removed',async t=>{
  const f=fixture(t);
  f.write('a.txt','a\n');f.commit();
  await f.call('checkpoint');
  f.write('a.txt','changed\n');
  f.write('notes/新 笔记.md','mine\n');
  f.write('tracked.txt','t\n');f.git('add','--','tracked.txt');
  const plan=await f.call('checkpointPlan',{seq:1});
  assert.deepEqual([plan.rewrite,plan.remove,plan.fresh],[['a.txt'],['tracked.txt'],['notes/新 笔记.md']]);
  const done=await f.call('checkpointRestore',{seq:1,version:plan.version,keepFresh:true});
  assert.deepEqual([done.removed,done.kept],[1,1]);
  assert.deepEqual(f.disk(),{'a.txt':Buffer.from('a\n').toString('base64'),'notes/新 笔记.md':Buffer.from('mine\n').toString('base64')});
  assert.equal(f.blob(2,'notes/新 笔记.md').toString(),'mine\n','the kept file is in the undo checkpoint as well');
  assert.equal(f.git('ls-files','-s','--','tracked.txt').length>0,true,'the index still lists the staged file');
});

test('restore never overwrites what a checkpoint cannot hold: ignored and oversized files',async t=>{
  const f=fixture(t);
  const file=limits.file;
  t.after(()=>{ limits.file=file; });
  f.write('.gitignore','');
  f.write('a.txt','a\n');
  f.write('build/out.txt','built v1\n');
  f.commit();
  f.git('rm','-q','--cached','build/out.txt');     // untracked but not ignored: part of the checkpoint
  await f.call('checkpoint');
  f.write('.gitignore','build/\n');                 // later the directory becomes ignored
  f.write('build/out.txt','precious local build\n');
  f.write('a.txt','b\n');
  const plan=await f.call('checkpointPlan',{seq:1});
  assert.deepEqual(plan.rewrite,['.gitignore','a.txt']);
  assert.deepEqual(plan.create,['build/out.txt'],'the plan says the path would be written');
  const before=f.disk();
  await assert.rejects(f.call('checkpointRestore',{seq:1,version:plan.version}),/无法恢复[\s\S]*未改动任何文件/);
  assert.deepEqual(f.disk(),before,'refused as a whole: not even a.txt was rewritten');
  assert.equal(fs.readFileSync(f.file('build/out.txt'),'utf8'),'precious local build\n');
  // An ignored directory where a file has to return, and an ignored file where a directory has to.
  fs.rmSync(f.file('build'),{recursive:true});
  f.write('.gitignore','');
  f.write('cache','a plain file\n');
  f.write('deep/inner/file.txt','nested\n');
  const kept=(await f.call('checkpoint')).seq;
  fs.rmSync(f.file('cache'));
  fs.rmSync(f.file('deep'),{recursive:true});
  f.write('.gitignore','cache/\ndeep\n');
  f.write('cache/blob.dat','ignored data');
  for (const make of [()=>{},()=>{ fs.rmSync(f.file('cache'),{recursive:true}); f.write('deep','an ignored file'); }]) {
    make();
    const blocked=await f.call('checkpointPlan',{seq:kept});
    const disk=f.disk();
    await assert.rejects(f.call('checkpointRestore',{seq:kept,version:blocked.version}),/无法恢复：「(cache\/blob\.dat|deep)」不在检查点范围内/);
    assert.deepEqual(f.disk(),disk);
  }
  fs.rmSync(f.file('deep'));

  // Oversized untracked files and nested repositories are skipped, reported and left alone.
  limits.file=1000;
  f.write('.gitignore','');
  f.write('big.bin',Buffer.alloc(5000,7));
  fs.mkdirSync(f.file('nested'));
  execFileSync('git',['init','-q'],{cwd:f.file('nested')});
  f.write('nested/inner.txt','inner\n');
  const made=await f.call('checkpoint');
  assert.deepEqual([made.skipped,made.skippedPaths.sort()],[2,['big.bin','nested/']]);
  assert.match(f.git('cat-file','commit',refName(one,made.seq)),/\[manual\] skipped 2\n$/);
  assert.ok(!f.names(made.seq).some(name=>name==='big.bin' || name.startsWith('nested')));
  f.write('a.txt','c\n');
  f.write('big.bin',Buffer.alloc(6000,9));
  const next=await f.call('checkpointPlan',{seq:made.seq});
  assert.deepEqual([next.rewrite,next.create,next.remove,next.fresh,next.skipped],[['a.txt'],[],[],[],2]);
  await f.call('checkpointRestore',{seq:made.seq,version:next.version});
  assert.equal(fs.readFileSync(f.file('a.txt'),'utf8'),'b\n');
  assert.equal(fs.statSync(f.file('big.bin')).size,6000,'the oversized file is neither restored nor deleted');
  assert.equal(fs.readFileSync(f.file('nested/inner.txt'),'utf8'),'inner\n');
  assert.equal((await f.call('checkpoints')).list[0].skipped,2);
});

test('a repository that is too slow or too large skips the checkpoint and leaves nothing behind',async t=>{
  const f=fixture(t);
  const saved={...limits};
  t.after(()=>Object.assign(limits,saved));
  f.write('a.txt','a\n');f.commit();
  for (let i=0;i<40;i++) f.write('many/file-'+String(i).padStart(3,'0')+'-'+'x'.repeat(60)+'.txt','x');
  const before=f.state();
  limits.output=1024;
  await assert.rejects(f.call('checkpoint'),/已跳过检查点/);
  limits.output=saved.output;limits.timeout=1;
  await assert.rejects(f.call('checkpoint'),/已跳过检查点|超时/);
  limits.timeout=saved.timeout;limits.count=10;
  assert.deepEqual(f.state(),before);
  assert.deepEqual(f.refs(),[]);
  assert.deepEqual(fs.readdirSync(scratch),[]);
  const made=await f.call('checkpoint');
  assert.equal(made.skipped,30,'beyond the file count limit the rest is skipped, not hashed');
  assert.equal(f.names(1).length,11);
});

test('CRLF conversion configured in the repository round-trips through a restore',async t=>{
  const f=fixture(t,[['core.autocrlf','true'],['core.safecrlf','true']]);
  f.write('win.txt',lines(8,'\r\n'));
  f.commit();
  f.write('mixed.txt','a\r\nb\nc\r\n');          // "git add" would refuse this under safecrlf
  f.write('win.txt',edit(lines(8,'\r\n'),{3:'CHANGED\r'}));
  f.write('new win.txt','x\r\ny\r\n');
  const before=f.disk();
  await f.call('checkpoint');
  f.write('win.txt','gone\r\n');
  fs.rmSync(f.file('new win.txt'));
  const plan=await f.call('checkpointPlan',{seq:1});
  await f.call('checkpointRestore',{seq:1,version:plan.version});
  assert.equal(fs.readFileSync(f.file('win.txt'),'latin1'),Buffer.from(before['win.txt'],'base64').toString('latin1'));
  assert.equal(fs.readFileSync(f.file('new win.txt'),'latin1'),'x\r\ny\r\n');
  assert.equal(fs.readFileSync(f.file('mixed.txt'),'latin1'),'a\r\nb\nc\r\n','unchanged files are not rewritten');
});

test('discard one hunk: checkpoint first, working tree only, stale and unsupported cases refused',async t=>{
  const f=fixture(t);
  const base=lines(40), work=edit(base,{3:'A 3',20:'B 20',38:'C 38'});
  f.write('src/多 块.txt',base);
  f.write('crlf.txt',lines(40,'\r\n'));
  f.write('dead.txt','bye\n');
  f.commit();
  f.write('src/多 块.txt',edit(base,{3:'A 3'}));
  f.git('add','--','src/多 块.txt');                      // first hunk staged, the others not
  f.write('src/多 块.txt',work);
  f.write('untracked.txt','new\n');
  const rel='src/多 块.txt';
  const detail=(file,staged=false)=>f.call('diff',{path:file,staged,detail:true});
  let seen=await detail(rel);
  assert.equal(seen.hunks,2);
  const before=f.state();
  assert.deepEqual(await f.call('discard',{path:rel,hunk:0,version:seen.version}),{checkpoint:1});
  assert.equal(fs.readFileSync(f.file(rel),'utf8'),edit(base,{3:'A 3',38:'C 38'}),'only the chosen hunk left the file');
  const after=f.state();
  for (const key of ['head','branch','index','entries','branches','stash']) assert.deepEqual(after[key],before[key],key+' is untouched');
  assert.match(f.git('cat-file','commit',refName(one,1)),/\[discard\]/);
  assert.equal(f.blob(1,rel).toString(),work,'the discarded text is in the checkpoint');
  assert.equal(f.blob(1,'untracked.txt').toString(),'new\n');

  // Stale view: the file changed after the diff was shown.
  seen=await detail(rel);
  f.write(rel,edit(base,{3:'A 3',38:'C 38',10:'LATE 10'}));
  await assert.rejects(f.call('discard',{path:rel,hunk:0,version:seen.version}),/差异已变化/);
  await assert.rejects(f.call('discard',{path:rel,hunk:7,version:(await detail(rel)).version}),/差异已变化/);
  await assert.rejects(f.call('discard',{path:rel,hunk:0}),/参数错误/);
  await assert.rejects(f.call('discard',{path:rel,hunk:0,version:(await detail(rel,true)).version,staged:true}),/参数错误/);
  assert.ok(fs.readFileSync(f.file(rel),'utf8').includes('LATE 10'));
  assert.deepEqual(f.refs(),[refName(one,1)],'a refused discard creates no checkpoint');
  // Untracked files have no hunks to discard; bad sessions never reach Git.
  await assert.rejects(f.call('discard',{path:'untracked.txt',hunk:0,version:(await detail('untracked.txt')).version}),/未跟踪/);
  await assert.rejects(f.call('discard',{path:rel,hunk:0,version:(await detail(rel)).version},'../../heads/main'),/会话标识无效/);
  assert.ok(fs.existsSync(f.file('untracked.txt')));

  // CRLF files and deleted files.
  f.write('crlf.txt',edit(lines(40,'\r\n'),{5:'X\r',30:'Y\r'}));
  await f.call('discard',{path:'crlf.txt',hunk:1,version:(await detail('crlf.txt')).version});
  assert.equal(fs.readFileSync(f.file('crlf.txt'),'latin1'),edit(lines(40,'\r\n'),{5:'X\r'}));
  fs.rmSync(f.file('dead.txt'));
  await f.call('discard',{path:'dead.txt',hunk:0,version:(await detail('dead.txt')).version});
  assert.equal(fs.readFileSync(f.file('dead.txt'),'utf8'),'bye\n','discarding a deletion brings the file back');

  // The discard is reversible through the timeline.
  const first=await f.call('checkpointPlan',{seq:1});
  await f.call('checkpointRestore',{seq:1,version:first.version});
  assert.equal(fs.readFileSync(f.file(rel),'utf8'),work);
});

test('discard with CRLF conversion enabled keeps line endings',async t=>{
  const f=fixture(t,[['core.autocrlf','true']]);
  f.write('w.txt',lines(40,'\r\n'));f.commit();
  f.write('w.txt',edit(lines(40,'\r\n'),{4:'ONE\r',33:'TWO\r'}));
  const seen=await f.call('diff',{path:'w.txt',detail:true});
  await f.call('discard',{path:'w.txt',hunk:0,version:seen.version});
  assert.equal(fs.readFileSync(f.file('w.txt'),'latin1'),edit(lines(40,'\r\n'),{33:'TWO\r'}));
});

test('ref names cannot be forged: session ids and sequence numbers are validated before Git runs',async t=>{
  const f=fixture(t);
  f.write('a.txt','a\n');f.commit();
  f.git('branch','victim');f.git('tag','v1');
  await f.call('checkpoint');
  f.write('a.txt','b\n');
  const before=f.git('for-each-ref');
  const sessions=['','x','../../heads/victim','refs/heads/victim',one+'/../../../heads/victim',one+'/1','AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA',
    one+'\n',' '+one,one.replace(/-/g,'/'),'*','11111111-1111-4111-8111-11111111111*',null,undefined,7,{},[one]];
  const ops=['checkpoint','checkpoints','checkpointFiles','checkpointDiff','checkpointPlan','checkpointRestore','checkpointClear'];
  for (const session of sessions) for (const op of ops)
    await assert.rejects(workspace(f.root,f.home+'/trees',op,{session,seq:1,path:'a.txt',version:'x'}),/会话标识无效/,op+' '+String(session));
  for (const seq of ['1','1/../../../heads/victim','../1',-1,0.5,1e12,NaN,'*',{},[1]]) {
    await assert.rejects(f.call('checkpointPlan',{seq}),/序号无效/,'plan '+String(seq));
    await assert.rejects(f.call('checkpointRestore',{seq,version:'x'}),/序号无效/);
    await assert.rejects(f.call('checkpointFiles',{seq}),/序号无效/);
    await assert.rejects(f.call('checkpointDiff',{seq,path:'a.txt'}),/序号无效/);
  }
  await assert.rejects(f.call('checkpointPlan',{}),/序号无效/,'a restore always names its checkpoint');
  assert.throws(()=>refName('a/b',1),/会话标识无效/);
  assert.throws(()=>refName(one,'2'),/序号无效/);
  assert.equal(f.git('for-each-ref'),before,'no ref was created, moved or deleted');
  assert.equal(fs.readFileSync(f.file('a.txt'),'utf8'),'b\n');
  await assert.rejects(f.call('checkpointUnknown'),/未知操作/);

  // Foreign objects under the namespace are ignored rather than trusted.
  f.git('update-ref',PREFIX+one+'/7',f.git('rev-parse','HEAD').trim());
  f.git('update-ref',PREFIX+one+'/8',f.git('rev-parse','HEAD^{tree}').trim());
  assert.deepEqual((await f.call('checkpoints')).list.map(item=>item.seq),[1]);

  // With the app's store, a session only reaches its own directory.
  const store={session:id=>id===one ? {project:f.root,base:f.root} : id===two ? {project:'/elsewhere',base:f.root} : undefined};
  assert.equal((await f.call('checkpoints',{},one,store)).list.length,1);
  await assert.rejects(f.call('checkpoint',{},two,store),/会话不属于此目录/);
  await assert.rejects(f.call('checkpoint',{},'33333333-3333-4333-8333-333333333333',store),/会话不属于此目录/);
  await assert.rejects(f.call('discard',{path:'a.txt',hunk:0,version:(await f.call('diff',{path:'a.txt',detail:true})).version},two,store),/会话不属于此目录/);
  assert.equal(fs.readFileSync(f.file('a.txt'),'utf8'),'b\n','the refused discard reverted nothing');
  assert.equal(await f.call('checkpointClear',{},two,store),0,'a worktree session may be cleared from its project');
  assert.equal(await f.call('checkpointClear',{},'33333333-3333-4333-8333-333333333333',store),0,'so may a session that is already gone');
  await assert.rejects(workspace(f.root,f.home+'/trees','checkpointClear',{session:one},{session:()=>({project:'/x',base:'/y'})}),/会话不属于此目录/);
});

test('worktree sessions: checkpoints live in the shared repository and never touch the main checkout',async t=>{
  const f=fixture(t);
  f.write('a.txt','a\n');f.commit();
  const tree=path.join(f.home,'linked');
  f.git('worktree','add','-q','--detach',tree,'HEAD');
  const real=fs.realpathSync(tree);
  const call=(op,args={})=>workspace(real,path.join(f.home,'trees'),op,{session:two,...args});
  fs.writeFileSync(path.join(real,'a.txt'),'in the worktree\n');
  fs.writeFileSync(path.join(real,'only here.txt'),'x\n');
  const main=f.state();
  assert.equal((await call('checkpoint')).seq,1);
  assert.deepEqual(f.names(1,two),['a.txt','only here.txt']);
  fs.writeFileSync(path.join(real,'a.txt'),'later\n');
  fs.rmSync(path.join(real,'only here.txt'));
  const plan=await call('checkpointPlan',{seq:1});
  await call('checkpointRestore',{seq:1,version:plan.version});
  assert.equal(fs.readFileSync(path.join(real,'a.txt'),'utf8'),'in the worktree\n');
  assert.equal(fs.readFileSync(path.join(real,'only here.txt'),'utf8'),'x\n');
  assert.deepEqual(f.state(),main,'the main checkout, its index and HEAD are untouched');
  assert.equal(f.git('-C',real,'status','--porcelain').includes('only here.txt'),true);
  // Cleared from the project after the worktree itself is gone.
  f.git('worktree','remove','--force',tree);
  assert.equal(await f.call('checkpointClear',{},two),2);
  assert.deepEqual(f.refs(),[]);
});

test('a directory that is not the repository root, or no repository at all, is refused',async t=>{
  const f=fixture(t);
  f.write('sub/a.txt','a\n');f.commit();
  await assert.rejects(workspace(f.file('sub'),f.home+'/trees','checkpoint',{session:one}),/Git 仓库根目录/);
  const plain=path.join(f.home,'plain');
  fs.mkdirSync(plain);
  await assert.rejects(workspace(plain,f.home+'/trees','checkpoint',{session:one}));
  assert.deepEqual(f.refs(),[]);
});

test('an edit made in the same second as the last index write, with the same size, is still captured',async t=>{
  const f=fixture(t);
  f.write('a.txt','aaaa\n');
  f.commit();
  f.write('a.txt','bbbb\n');                       // same size, most likely the same mtime second as .git/index
  await new Promise(resolve=>setTimeout(resolve,1100));
  await f.call('checkpoint');
  assert.equal(f.blob(1,'a.txt').toString(),'bbbb\n');
  assert.deepEqual((await f.call('checkpointFiles')).files,[]);
});
