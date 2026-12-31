'use strict';
// Shell integration against the real zsh and bash on this machine: the marker
// sequences, the user's own startup files and prompt, nested shells and the
// switch that turns it all off. Every shell runs in a private HOME.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {screen}=require('./support.cjs');
const {scripts,home,listing,shell,marks,delay}=require('./blocks-support.cjs');
const {integrate}=require('../electron/terminal.cjs');

const has=file=>{ try { fs.accessSync(file,fs.constants.X_OK); return true; } catch { return false; } };
const zsh='/bin/zsh', bash='/bin/bash';
const skipZsh=process.platform==='win32'||!has(zsh), skipBash=process.platform==='win32'||!has(bash);
const tmux=['/opt/homebrew/bin/tmux','/usr/local/bin/tmux','/usr/bin/tmux'].find(has);
const OFF={AGENTTERM_SHELL_INTEGRATION:'0'};
const before=listing(scripts);

// What the terminal shows after all of this output.
async function shown(text,cols=100,rows=30) {
  const view=screen(cols,rows);
  await view.write(text);
  return view.state().lines.filter(Boolean);
}
// Types the same lines into a shell with and without the integration and returns both transcripts.
async function both(file,files,lines,tail,extra={}) {
  const result=[];
  for(const off of [false,true]) {
    const dir=home(files), original=listing(dir);
    const sh=shell(file,dir,{extra:{...extra,...(off ? OFF : {})}});
    try {
      await sh.wait(text=>text.includes(tail),'first prompt');
      for(const line of lines) await sh.run(line,tail);
      await delay(150);
      result.push({text:sh.text.split(dir).join('~HOME'),lines:(await shown(sh.text)).map(line=>line.split(dir).join('~HOME')),
        original,after:listing(dir),dir,args:sh.args,env:sh.env});
    } finally { await sh.stop(); fs.rmSync(dir,{recursive:true,force:true}); }
  }
  return result;
}
function untouched(run,allowed) {
  for(const [name,text] of Object.entries(run.original)) assert.equal(run.after[name],text,name+' was modified');
  const added=Object.keys(run.after).filter(name=>!(name in run.original));
  assert.deepEqual(added.filter(name=>!allowed.includes(name)),[],'unexpected new files in the home directory');
}

const zshFiles={
  '.zshenv':'export ORDER=env\ntypeset TOP=global\n',
  '.zprofile':'ORDER+=,profile\nPROFILE_SAW=${ZDOTDIR-unset}\n',
  '.zshrc':'ORDER+=,rc\nRC_SAW=${ZDOTDIR-unset}/$(sh -c \'echo ${ZDOTDIR-unset}${AGENTTERM_SHELL_NONCE-}\')\nPS1="%? %~ ❯ "\nalias hello="echo HELLO"\nhi() { echo "hi $1"; }\n',
  '.zlogin':'ORDER+=,login\n'};

test('zsh: markers for prompt, command, output, exit status and directory',{skip:skipZsh},async()=>{
  const [on]=await both(zsh,zshFiles,['echo one','false','hello; print -r "a;b\\z"','mkdir "目 录" && cd "目 录"','','print -n no-newline'],'❯ ');
  const list=marks(on.text);
  // First prompt: the directory, then a prompt start both from the hook and from PS1, then its end.
  assert.deepEqual(list.slice(0,4),['7:file://'+require('node:os').hostname().replace(/[^a-zA-Z0-9.-]/g,'')+'~HOME','A','A','B']);
  const text=list.join(' ');
  assert.ok(text.includes('E:echo one C D:0 A A B'),text);
  assert.ok(text.includes('E:false C D:1 A A B'),'exit status of a failing command: '+text);
  assert.ok(text.includes('E:hello\\x3b print -r "a\\x3bb\\\\z" C D:0'),'separators and backslashes are escaped: '+text);
  assert.ok(text.includes('C D:0 7:file://')&&text.includes('~HOME/%E7%9B%AE%20%E5%BD%95 A A B'),'directory change is reported percent-encoded: '+text);
  // An empty line starts a new prompt without pretending that a command ran.
  assert.ok(/A A B A A B E:print/.test(text),text);
  assert.ok(text.endsWith('E:print -n no-newline C D:0 A A B'),text);
  // The output sits between C and D, and the nonce is the one this session was given.
  assert.match(on.text,/\x1b\]633;E;echo one;c0ffeec0ffeec0ffeec0ffee\x07\x1b\]133;C\x07one\r\n/);
  assert.match(on.text,/HELLO\r\na;b\\z\r\n/);
});

test('zsh: the user\'s startup files, ZDOTDIR, history file and prompt are exactly as without the integration',{skip:skipZsh},async()=>{
  const probe='echo "[$ORDER|$TOP|$PROFILE_SAW|$RC_SAW|${ZDOTDIR-unset}|${HISTFILE/$HOME/H}|${AGENTTERM_SHELL_NONCE-unset}|${AGENTTERM_USER_ZDOTDIR-unset}|${+functions[__agentterm_user]}${+__agentterm_dir}|$(sh -c \'echo ${ZDOTDIR-unset}\')]"';
  const [on,off]=await both(zsh,zshFiles,[probe,'hi there','false','cd /','print -P "%?"'],'❯ ');
  assert.ok(on.lines.some(line=>line==='[env,profile,rc,login|global|unset|unset/unset|unset|H/.zsh_history|unset|unset|00|unset]'),on.lines.join('\n'));
  assert.deepEqual(on.lines,off.lines,'the screen is identical with and without the integration');
  assert.equal(on.lines.at(-1).trimEnd(),'0 / ❯');
  assert.ok(on.env.ZDOTDIR===path.join(scripts,'zsh')&&!('AGENTTERM_USER_ZDOTDIR' in on.env));
  assert.deepEqual(off.args,['-l','-i']);
  assert.ok(!('ZDOTDIR' in off.env)&&!('AGENTTERM_SHELL_NONCE' in off.env),'switched off: the environment is left alone');
  assert.deepEqual(marks(off.text),[],'switched off: no marker is printed');
  untouched(on,['.zsh_history']);
  assert.deepEqual(listing(scripts),before,'nothing is written next to the integration scripts');
});

test('zsh: a ZDOTDIR of the user, changed again by their own .zshenv, is honoured and restored',{skip:skipZsh},async()=>{
  const files={
    'first/.zshenv':'ORDER=first-env\nexport ZDOTDIR=$HOME/second\n',
    'first/.zshrc':'ORDER+=,WRONG\n',
    'second/.zprofile':'ORDER+=,second-profile\n',
    'second/.zshrc':'ORDER+=,second-rc\nPS1="%~ ❯ "\nCHILD=$(sh -c \'echo $ZDOTDIR\')\n',
    '.zshrc':'ORDER+=,HOME-WRONG\n'};
  const dir=home(files);
  const sh=shell(zsh,dir,{extra:{ZDOTDIR:path.join(dir,'first')}});
  try {
    assert.equal(sh.env.AGENTTERM_USER_ZDOTDIR,path.join(dir,'first'));
    await sh.wait(text=>text.includes('❯ '),'prompt');
    const out=await sh.run('echo "[$ORDER|${ZDOTDIR#$HOME}|${CHILD#$HOME}|$(sh -c \'echo ${ZDOTDIR#$HOME}\')|${HISTFILE#$HOME}]"','❯ ');
    assert.ok(out.includes('[first-env,second-profile,second-rc|/second|/second|/second|/second/.zsh_history]'),out);
    assert.ok(marks(out).join(' ').includes('C D:0 A A B'));
  } finally { await sh.stop(); fs.rmSync(dir,{recursive:true,force:true}); }
  assert.deepEqual(listing(scripts),before);
});

test('zsh: prompt themes that rebuild the prompt, substitute commands or hook in later keep working',{skip:skipZsh},async()=>{
  // Like powerlevel10k: a hook that assigns the whole prompt before every prompt, two lines, with a right prompt.
  const rebuilt={'.zshrc':'setopt prompt_subst\ntheme_precmd() { local code=$?; PROMPT="%F{cyan}╭─ %~%f [$code]"$\'\\n\'"%F{green}╰─❯%f "; RPROMPT="%F{240}theme%f"; }\nprecmd_functions+=(theme_precmd)\n'};
  // Like starship: the status is captured in a hook and the prompt is a command substitution.
  const substituted={'.zshrc':'setopt prompt_subst\nsave_status() { STATUS=$? }\nprecmd_functions+=(save_status)\nPROMPT=\'$(print -n "s=$STATUS") %1~ ╰─❯ \'\n'};
  // A hook installed after the integration that replaces the prompt, so the markers cannot live inside it.
  const late={'.zshrc':'PS1="early ╰─❯ "\n','.zlogin':'late_precmd() { local code=$?; PS1="late[$code] ╰─❯ "; }\nprecmd_functions+=(late_precmd)\n'};
  for(const [name,files] of Object.entries({rebuilt,substituted,late})) {
    const [on,off]=await both(zsh,files,['echo ok','false','(exit 7)','echo $?'],'╰─❯');
    assert.deepEqual(on.lines,off.lines,name+': the screen is identical with and without the integration');
    const text=marks(on.text).join(' ');
    assert.ok(text.includes('E:false C D:1 A')&&text.includes('E:(exit 7) C D:7 A'),name+': '+text);
    assert.ok(on.lines.some(line=>line==='7'),name+': $? still reaches the next command');
    if(name!=='late') assert.ok(text.includes('D:7 A A B'),name+': the markers are put back into a rebuilt prompt: '+text);
    untouched(on,['.zsh_history']);
  }
  assert.deepEqual(listing(scripts),before);
});

const bashFiles={
  '.bash_profile':'export ORDER=profile\n[ -r ~/.bashrc ] && . ~/.bashrc\n',
  '.bashrc':'ORDER+=,rc\nPS1=\'$? \\w ❯ \'\ndeclare RC_VAR=kept\nPROMPT_COMMAND=\'LAST=$?; COUNT=$((COUNT+1))\'\nalias hello="echo HELLO"\n',
  '.profile':'ORDER=WRONG\n'};

test('bash: markers for prompt, command, output, exit status and directory',{skip:skipBash},async()=>{
  const [on]=await both(bash,bashFiles,['echo one','false','echo a | cat | cat; echo "x;y"','mkdir "目 录" && cd "目 录"','','(exit 3)','for i in 1 2; do echo $i; done'],'❯ ');
  const text=marks(on.text).join(' ');
  assert.ok(text.startsWith('7:file://'),text);
  assert.ok(text.includes('E:echo one C D:0 A A B'),text);
  assert.ok(text.includes('E:false C D:1 A A B'),text);
  assert.ok(text.includes('E:echo a | cat | cat\\x3b echo "x\\x3by" C D:0'),'one command start for a whole pipeline: '+text);
  assert.ok(text.includes('~HOME/%E7%9B%AE%20%E5%BD%95 A A B'),text);
  assert.ok(/A A B A A B E:\(exit 3\)/.test(text),'an empty line is not a command: '+text);
  assert.ok(text.includes('E:(exit 3) C D:3 A A B'),'a command that is only a subshell still gets its exit status: '+text);
  assert.ok(text.endsWith('E:for i in 1 2\\x3b do echo $i\\x3b done C D:0 A A B'),text);
  assert.match(on.text,/\x1b\]633;E;echo one;c0ffeec0ffeec0ffeec0ffee\x07\x1b\]133;C\x07one\r\n/);
  assert.deepEqual(on.args,['--rcfile',path.join(scripts,'agentterm.bash'),'-i']);
});

test('bash: login files, PROMPT_COMMAND, DEBUG trap and prompt are exactly as without the integration',{skip:skipBash},async()=>{
  const files={...bashFiles,'.bashrc':bashFiles['.bashrc']+'trap \'SEEN="$_"\' DEBUG\n'};
  const probe='echo "[$ORDER|$RC_VAR|$LAST|$COUNT|${AGENTTERM_SHELL_NONCE-unset}|${AGENTTERM_SHELL_LOGIN-unset}|$(sh -c \'echo ${AGENTTERM_SHELL_NONCE-unset}\')]"';
  const [on,off]=await both(bash,files,['false',probe,'hello','echo last-arg','echo "<$SEEN>"','cd /'],'❯ ');
  assert.ok(on.lines.some(line=>line==='[profile,rc|kept|1|2|unset|unset|unset]'),on.lines.join('\n'));
  assert.ok(on.lines.some(line=>line==='<last-arg>'),'the user\'s DEBUG trap still runs and sees $_');
  assert.deepEqual(on.lines,off.lines,'the screen is identical with and without the integration');
  assert.equal(on.lines.at(-1).trimEnd(),'0 / ❯');
  assert.deepEqual(off.args,['-l','-i']);
  assert.deepEqual(marks(off.text),[]);
  const text=marks(on.text).join(' ');
  assert.ok(text.includes('E:false C D:1 A A B')&&text.includes('E:hello C D:0'),text);
  untouched(on,['.bash_history']);
  assert.deepEqual(listing(scripts),before);
});

test('bash: with bash-preexec loaded, its hook arrays are used and its trap is left alone',{skip:skipBash},async()=>{
  // A minimal stand-in with the public interface of bash-preexec.
  const fake=['bash_preexec_imported=defined','precmd_functions=()','preexec_functions=()','__bp_set() { return $1; }',
    '__bp_run() { local ret=$? f; for f in "${precmd_functions[@]}"; do __bp_set $ret; "$f"; done; __bp_on=1; __bp_set $ret; }',
    '__bp_debug() { [[ -n $__bp_on && -z ${COMP_LINE-} && $BASH_COMMAND != __bp_run ]] || return 0; __bp_on=; local f; for f in "${preexec_functions[@]}"; do "$f" "$BASH_COMMAND"; done; }',
    'PROMPT_COMMAND=__bp_run','trap __bp_debug DEBUG','PS1=\'\\$? ❯ \'',''].join('\n');
  const [on,off]=await both(bash,{'.bash_profile':fake},['echo one','false','echo "$PROMPT_COMMAND / $(trap -p DEBUG)"'],'❯ ');
  const text=marks(on.text).join(' ');
  assert.ok(text.includes('E:echo one C D:0 A A B')&&text.includes('E:false C D:1 A A B'),text);
  assert.ok(on.lines.some(line=>line==="__bp_run / trap -- '__bp_debug' DEBUG"),on.lines.join('\n'));
  assert.deepEqual(on.lines,off.lines);
});

test('nested shells and tmux inherit nothing and print no markers; the outer shell carries on',{skip:skipZsh||skipBash},async t=>{
  for(const outer of [zsh,bash]) {
    const dir=home({...zshFiles,'.bashrc':'PS1=\'\\$? ❯ \'\n','.bash_profile':'. ~/.bashrc\n'});
    const sh=shell(outer,dir);
    const probe='echo "<${AGENTTERM_SHELL_NONCE-unset}|${ZDOTDIR-unset}|$(type __agentterm_precmd __agentterm_prompt 2>&1 | grep -c function)>"';
    try {
      await sh.wait(text=>text.includes('❯ '),'prompt');
      const from=sh.text.length;
      for(const inner of [zsh+' -i',bash,bash+' -l',zsh+' -l']) {
        const start=sh.text.length;
        await sh.run(inner,'❯ ');
        const out=await sh.run(probe,'❯ ');
        assert.ok(out.includes('<unset|unset|0>'),outer+' > '+inner+': '+JSON.stringify(out.slice(0,300)));
        await sh.run('false','❯ ');
        const inside=marks(sh.text.slice(start));
        assert.deepEqual(inside.filter(mark=>!mark.startsWith('E:')),['C'],outer+' > '+inner+': only the outer command start, got '+inside.join(' '));
        const back=await sh.run('exit 5',text=>marks(text).includes('B'));
        assert.deepEqual(marks(back).filter(mark=>!mark.startsWith('7:')),['D:5','A','A','B'],'the outer shell reports the nested shell\'s exit status');
      }
      if(tmux) {
        const socket=path.join(dir,'tmux.sock');
        t.after(()=>{ try { execFileSync(tmux,['-S',socket,'kill-server'],{stdio:'ignore'}); } catch {} });
        const out=await sh.run(tmux+' -S '+socket+' -f /dev/null new-session "echo IN-TMUX; '+zsh+' -ic \'echo ${AGENTTERM_SHELL_NONCE-unset}\'; sleep 0.3"',text=>marks(text).includes('B'),30000);
        assert.deepEqual(marks(out).filter(mark=>!mark.startsWith('E:')),['C','D:0','A','A','B'],'tmux: '+marks(out).join(' '));
      }
      const after=await sh.run('echo still-here','❯ ');
      assert.ok(marks(after).join(' ').includes('C D:0 A A B')&&after.includes('still-here'));
      assert.ok(marks(sh.text.slice(from)).length>10);
    } finally { await sh.stop(); fs.rmSync(dir,{recursive:true,force:true}); }
  }
  assert.deepEqual(listing(scripts),before);
});

test('integration is only offered to zsh and bash with a valid secret, and can be switched off',()=>{
  const env={ZDOTDIR:'/somewhere'};
  assert.deepEqual(integrate('/bin/zsh',env,undefined),['-l','-i'],'assistant sessions pass no secret');
  assert.deepEqual(integrate('/bin/zsh',env,'not hex'),['-l','-i']);
  assert.deepEqual(integrate('/usr/bin/fish',env,'ab'.repeat(16)),['-l','-i']);
  for(const value of ['0','off','false','NO']) assert.deepEqual(integrate('/bin/bash',{...env,AGENTTERM_SHELL_INTEGRATION:value},'ab'.repeat(16)),['-l','-i']);
  assert.deepEqual(env,{ZDOTDIR:'/somewhere'},'nothing was added to the environment');
  const own={ZDOTDIR:path.join(scripts,'zsh')};
  integrate('/bin/zsh',own,'ab'.repeat(16));
  assert.ok(!('AGENTTERM_USER_ZDOTDIR' in own),'our own directory is never taken for the user\'s');
  // The scripts are plain text with Unix line endings, parse cleanly and credit what they follow.
  for(const [name,text] of Object.entries(before)) {
    assert.ok(!text.includes('\r'),name);
    assert.ok(name.includes('zsh/.z') ? text.startsWith('# AgentTerm shell integration') : /MIT-licensed/.test(text)&&/no code was\n?#? ?copied/.test(text.replace(/\n# /g,' ')),name);
  }
  if(!skipZsh) for(const name of Object.keys(before).filter(name=>name!=='agentterm.bash')) execFileSync(zsh,['-n',path.join(scripts,name)]);
  if(!skipBash) execFileSync(bash,['-n',path.join(scripts,'agentterm.bash')]);
});
