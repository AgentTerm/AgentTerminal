// Hunk staging against real Git in throwaway repositories.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { workspace } = require('../electron/workspace.cjs');

process.env.GIT_CONFIG_NOSYSTEM='1';
process.env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';
const who=['-c','user.name=Tests','-c','user.email=tests@example.invalid'];
const lines=(n,eol='\n')=>Array.from({length:n},(_,i)=>'line '+(i+1)).join(eol)+eol;
const edit=(text,changes)=>text.split('\n').map((line,i)=>changes[i+1]??line).join('\n');

function fixture(t,config=[]) {
  const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-hunk-')));
  const root=path.join(home,'project');
  fs.mkdirSync(root);
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',[...who,...args],{cwd:root,stdio:['ignore','pipe','pipe']}).toString();
  git('init','-q','-b','main');
  for (const [key,value] of config) git('config',key,value);
  const call=(op,args={})=>workspace(root,path.join(home,'trees'),op,args);
  const write=(file,text)=>{
    fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});
    fs.writeFileSync(path.join(root,file),text);
  };
  const commit=(file,text)=>{write(file,text);git('--literal-pathspecs','add','--',file);git('commit','-qm','add '+file);};
  const detail=(file,staged=false)=>call('diff',{path:file,staged,detail:true});
  const hunk=async(file,index,staged=false,version)=>
    call('hunk',{path:file,staged,hunk:index,version:version??(await detail(file,staged)).version});
  const index=file=>execFileSync('git',['show',':'+file],{cwd:root}).toString();
  const head=file=>execFileSync('git',['show','HEAD:'+file],{cwd:root}).toString();
  return {root,git,call,write,commit,detail,hunk,index,head};
}

test('stage and unstage single hunks; the same file may be half staged',async t=>{
  const {root,git,call,write,commit,detail,hunk,index,head}=fixture(t);
  const file='src/多 hunk 文件.txt', base=lines(40);
  commit(file,base);
  const work=edit(base,{3:'CHANGED 3',20:'CHANGED 20',38:'CHANGED 38'});
  write(file,work);
  const d=await detail(file);
  assert.equal(d.hunks,3);
  assert.equal(await call('diff',{path:file}),d.text,'plain diff stays a string');
  const before=(await call('status')).stagedVersion;
  await hunk(file,1);
  assert.equal(index(file),edit(base,{20:'CHANGED 20'}));
  assert.equal(fs.readFileSync(path.join(root,file),'utf8'),work,'worktree untouched');
  const status=await call('status');
  assert.notEqual(status.stagedVersion,before);
  assert.deepEqual(status.files,[{path:file,staged:true,unstaged:true,kind:'M'}]);
  assert.equal((await detail(file)).hunks,2);
  assert.equal((await detail(file,true)).hunks,1);
  // Last remaining hunk (index shifted after the first staging), then the first.
  await hunk(file,1);
  assert.equal(index(file),edit(base,{20:'CHANGED 20',38:'CHANGED 38'}));
  await hunk(file,0);
  assert.equal(index(file),work);
  assert.equal((await detail(file)).text,'');
  // Unstage the middle one only.
  assert.equal((await detail(file,true)).hunks,3);
  await hunk(file,1,true);
  assert.equal(index(file),edit(base,{3:'CHANGED 3',38:'CHANGED 38'}));
  await hunk(file,0,true);await hunk(file,0,true);
  assert.equal(index(file),head(file));
  assert.equal(git('diff','--cached','--name-only'),'');
});

test('stale views are refused: external add, restore --staged and file edits',async t=>{
  const {root,git,call,write,commit,detail,hunk,index}=fixture(t);
  const file='f.txt', base=lines(40);
  commit(file,base);commit('other.txt','o\n');
  const work=edit(base,{3:'A',20:'B',38:'C'});
  write(file,work);
  // 1. Another tool stages the whole file while the panel is open.
  let seen=await detail(file);
  git('add','--',file);
  await assert.rejects(hunk(file,1,false,seen.version),/差异已变化/);
  assert.equal(index(file),work,'index is exactly what the other tool staged');
  // 2. Another tool unstages while the panel shows the staged diff.
  seen=await detail(file,true);
  git('restore','--staged','--',file);
  await assert.rejects(hunk(file,1,true,seen.version),/差异已变化/);
  assert.equal(index(file),base);
  // 3. The file is edited after the diff was read: the hunk at that position is now different.
  seen=await detail(file);
  write(file,edit(base,{3:'A',20:'DIFFERENT',38:'C'}));
  await assert.rejects(hunk(file,1,false,seen.version),/差异已变化/);
  assert.equal(index(file),base,'nothing unexpected was staged');
  // 4. Another tool stages one hunk with its own patch: positions shift, digest differs.
  write(file,work);
  seen=await detail(file);
  await hunk(file,0);
  await assert.rejects(hunk(file,1,false,seen.version),/差异已变化/);
  assert.equal(index(file),edit(base,{3:'A'}));
  // 5. A version taken from the other side of the index is not interchangeable.
  await assert.rejects(hunk(file,0,false,(await detail(file,true)).version),/差异已变化/);
  // 6. Malformed requests.
  const version=(await detail(file)).version;
  for (const bad of [{hunk:9,version},{hunk:-1,version},{hunk:'0',version},{hunk:0.5,version},{hunk:0},{hunk:0,version:''},
    {hunk:0,version,path:'missing.txt'},{hunk:0,version,path:'../f.txt'},{hunk:0,version,path:'.git/config'}])
    await assert.rejects(call('hunk',{path:file,staged:false,...bad}));
  // A patch body sent by the UI is ignored: only path, side, index and version are read.
  await call('hunk',{path:file,staged:false,hunk:0,version,patch:'diff --git a/other.txt b/other.txt\n',text:'evil'});
  assert.equal(index(file),edit(base,{3:'A',20:'B'}));
  assert.equal(index('other.txt'),'o\n');
  // 7. Commit validation still guards the index after hunk operations.
  const token=(await call('status')).stagedVersion;
  await hunk(file,0);
  await assert.rejects(call('commit',{message:'m',stagedVersion:token}),/暂存区已变化/);
  git('restore','--staged','--',file);
  await assert.rejects(call('commit',{message:'m',stagedVersion:(await call('status')).stagedVersion}));
  assert.equal(git('log','--oneline').trim().split('\n').length,2);
  assert.equal(fs.readFileSync(path.join(root,file),'utf8'),work);
});

test('new, deleted, CRLF, no-newline, binary and oddly named files',async t=>{
  const {root,git,call,write,commit,detail,hunk,index,head}=fixture(t);
  // Untracked file: one hunk, staged whole.
  const fresh='新 文件/带 空格.txt';
  write(fresh,'第一行\n第二行');
  let d=await detail(fresh);
  assert.equal(d.hunks,1);
  await hunk(fresh,0);
  assert.equal(index(fresh),'第一行\n第二行');
  // Staged new file: unstaging its only hunk makes it untracked again, content kept.
  d=await detail(fresh,true);
  assert.equal(d.hunks,1);
  await hunk(fresh,0,true);
  assert.deepEqual((await call('status')).files,[{path:fresh,staged:false,unstaged:true,kind:'?'}]);
  assert.equal(fs.readFileSync(path.join(root,fresh),'utf8'),'第一行\n第二行');
  fs.rmSync(path.join(root,'新 文件'),{recursive:true});
  // Deleted file: stage the deletion, then restore the index entry.
  commit('gone.txt','a\nb\n');
  fs.rmSync(path.join(root,'gone.txt'));
  assert.equal((await detail('gone.txt')).hunks,1);
  await hunk('gone.txt',0);
  assert.match(git('status','--porcelain'),/^D  gone\.txt/m);
  await hunk('gone.txt',0,true);
  assert.match(git('status','--porcelain'),/^ D gone\.txt/m);
  assert.equal(index('gone.txt'),'a\nb\n');
  git('checkout','--','gone.txt');
  // No newline at end of file, on both sides.
  const tail=lines(30).slice(0,-1);
  commit('tail.txt',tail);
  write('tail.txt',edit(tail,{2:'TWO'})+'\nappended');
  d=await detail('tail.txt');
  assert.equal(d.hunks,2);
  assert.match(d.text,/\\ No newline at end of file/);
  await hunk('tail.txt',1);
  assert.equal(index('tail.txt'),tail+'\nappended');
  await hunk('tail.txt',0);
  assert.equal(index('tail.txt'),edit(tail,{2:'TWO'})+'\nappended');
  await hunk('tail.txt',1,true);
  assert.equal(index('tail.txt'),edit(tail,{2:'TWO'}));
  git('reset','-q','--hard');
  // CRLF content stored as CRLF.
  const crlf=lines(30,'\r\n');
  commit('crlf.txt',crlf);
  write('crlf.txt',crlf.replace('line 2\r\n','二\r\n').replace('line 29\r\n','二十九\r\n'));
  assert.equal((await detail('crlf.txt')).hunks,2);
  await hunk('crlf.txt',1);
  assert.equal(index('crlf.txt'),crlf.replace('line 29\r\n','二十九\r\n'));
  await hunk('crlf.txt',0,true);
  assert.equal(index('crlf.txt'),head('crlf.txt'));
  git('reset','-q','--hard');
  // Binary: no hunks offered, and a forged request is refused.
  commit('bin.dat',Buffer.from([0,1,2,3,255]));
  write('bin.dat',Buffer.from([0,9,9,9,255]));
  d=await detail('bin.dat');
  assert.equal(d.hunks,0);
  assert.match(d.text,/Binary files/);
  await assert.rejects(hunk('bin.dat',0),/差异已变化/);
  write('new.bin',Buffer.from([0,0,0]));
  assert.equal((await detail('new.bin')).hunks,0);
  await assert.rejects(hunk('new.bin',0),/差异已变化/);
  assert.equal(git('diff','--cached','--name-only'),'');
  git('reset','-q','--hard');fs.rmSync(path.join(root,'new.bin'));
  // Names Git would quote or mistake for options or pathspec magic.
  for (const name of ['-opt.txt',':(top)magic[1]*.txt','quote"and\ttab.txt','dir with space/名 字.txt']) {
    const text=lines(30);
    commit(name,text);
    write(name,edit(text,{1:'first',30:'last'}));
    assert.equal((await detail(name)).hunks,2,name);
    await hunk(name,1);
    assert.equal(index(name),edit(text,{30:'last'}),name);
    await hunk(name,0,true);
    assert.equal(index(name),text,name);
  }
  // Empty new file has no hunk; whole-file staging still works.
  write('empty.txt','');
  assert.equal((await detail('empty.txt')).hunks,0);
  await call('stage',{path:'empty.txt'});
});

test('mode changes, renames, conflicts and hostile diff configuration',async t=>{
  const {root,git,call,write,commit,detail,hunk,index}=fixture(t,[['diff.noprefix','true'],
    ['diff.context','0'],['diff.mnemonicPrefix','true'],['apply.whitespace','error'],['diff.renames','copies']]);
  const text=lines(30);
  commit('run.sh',text);
  // Hunk staging leaves a pending mode change unstaged.
  write('run.sh',edit(text,{2:'two',29:'twenty-nine'}));
  fs.chmodSync(path.join(root,'run.sh'),0o755);
  const d=await detail('run.sh');
  assert.equal(d.hunks,2);
  assert.match(d.text,/^--- a\/run\.sh$/m);
  await hunk('run.sh',0);
  assert.equal(index('run.sh'),edit(text,{2:'two'}));
  assert.match(git('ls-files','-s','run.sh'),/^100644 /);
  git('reset','-q','--hard');
  // A rename shows as a delete plus an untracked file, each handled on its own.
  fs.renameSync(path.join(root,'run.sh'),path.join(root,'moved.sh'));
  assert.deepEqual((await call('status')).files.map(f=>f.path+f.kind).sort(),['moved.sh?','run.shD']);
  await hunk('run.sh',0);await hunk('moved.sh',0);
  assert.match(git('status','--porcelain','--no-renames'),/^A  moved\.sh\nD  run\.sh/);
  git('reset','-q','--hard');git('clean','-qfd');
  // Trailing whitespace must not be "fixed" or rejected by apply.whitespace.
  write('run.sh',edit(text,{5:'trailing   \t'}));
  await hunk('run.sh',0);
  assert.equal(index('run.sh'),edit(text,{5:'trailing   \t'}));
  git('reset','-q','--hard');
  // Unmerged file: combined diff, no hunk operations.
  git('switch','-qc','side');commit('run.sh',edit(text,{10:'side'}));
  git('switch','-q','main');commit('run.sh',edit(text,{10:'main'}));
  assert.throws(()=>git('merge','side'));
  const merged=await detail('run.sh');
  assert.equal(merged.hunks,0);
  await assert.rejects(call('hunk',{path:'run.sh',staged:false,hunk:0,version:merged.version}),/差异已变化/);
  assert.match(git('status','--porcelain'),/^UU run\.sh/m);
});

test('autocrlf checkouts: the index keeps LF while the working file has CRLF',async t=>{
  const {root,git,write,detail,hunk,index}=fixture(t,[['core.autocrlf','true']]);
  const text=lines(30);
  write('win.txt',text.replace(/\n/g,'\r\n'));
  git('add','win.txt');git('commit','-qm','crlf');
  assert.equal(index('win.txt'),text);
  write('win.txt',edit(text,{2:'two',29:'twenty-nine'}).replace(/\n/g,'\r\n'));
  assert.equal((await detail('win.txt')).hunks,2);
  await hunk('win.txt',1);
  assert.equal(index('win.txt'),edit(text,{29:'twenty-nine'}));
  await hunk('win.txt',0);
  assert.equal(index('win.txt'),edit(text,{2:'two',29:'twenty-nine'}));
  await hunk('win.txt',0,true);
  assert.equal(index('win.txt'),edit(text,{29:'twenty-nine'}));
  assert.ok(fs.readFileSync(path.join(root,'win.txt'),'utf8').includes('two\r\n'));
});
