'use strict';
// Helpers for the command block tests. Not a test file itself.
// Web/bridge.js runs here against the vendored xterm.js build, with just enough
// of a page around it to record what the block decorations would show.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {integrate}=require('../electron/terminal.cjs');

const root=path.join(__dirname,'..');
const scripts=path.join(root,'electron','shell');
const ESC='\x1b', BEL='\x07';
const osc=(code,text='')=>ESC+']'+code+(text ? ';'+text : '')+BEL;

function element(tag) {
  const node={tag,className:'',textContent:'',title:'',hidden:false,disabled:false,style:{},dataset:{},children:[],parent:null,
    append(...items){ for(const item of items){ item.parent=node; node.children.push(item); } },
    appendChild(item){ node.append(item); return item; },
    remove(){ if(node.parent) node.parent.children=node.parent.children.filter(item=>item!==node); node.parent=null; },
    contains(other){ for(let at=other;at;at=at.parent) if(at===node) return true; return false; },
    focus(){}, select(){}};
  return node;
}

// One mounted terminal: bridge.js, the vendored xterm.js parser and buffer, scripted IPC.
function page({cols=80,rows=24,agent='shell',hooks,platform='MacIntel'}={}) {
  const calls=[], frames=[], listeners={}, copies=[], terminals=[];
  const ctx={console,setTimeout,clearTimeout,setInterval,clearInterval,TextEncoder,TextDecoder,queueMicrotask,performance,structuredClone,
    atob,btoa,navigator:{userAgent:'Macintosh',platform},crypto:{randomUUID},
    requestAnimationFrame:callback=>{ frames.push(callback); return frames.length; },
    ResizeObserver:class{observe(){}disconnect(){}},
    desktop:{invoke(op,args){ calls.push({op,args}); return Promise.resolve(true); }}};
  ctx.window=ctx.self=ctx;
  ctx.addEventListener=()=>{};
  ctx.document={createElement:element,querySelector:()=>null,
    addEventListener(type,handler){ (listeners[type] ||= []).push(handler); },
    removeEventListener(type,handler){ listeners[type]=(listeners[type] || []).filter(item=>item!==handler); },
    // Like Chromium: a copy event that the page may fill.
    execCommand(name){
      if(name!=='copy') return false;
      const data={}, event={clipboardData:{setData:(type,text)=>{ data[type]=text; }},preventDefault(){},stopImmediatePropagation(){}};
      for(const handler of listeners.copy || []) handler(event);
      if('text/plain' in data) copies.push(data['text/plain']);
      return true;
    }};
  vm.createContext(ctx);
  for(const file of ['xterm','addon-search','addon-unicode11'])
    vm.runInContext(fs.readFileSync(path.join(root,'Web/vendor',file+'.js'),'utf8'),ctx);
  const Real=ctx.Terminal;
  // No renderer: the parser, buffer, markers and input handling are the real ones.
  ctx.Terminal=class extends Real {
    constructor(options){ super({...options,cols,rows}); terminals.push(this); }
    open(){} focus(){}
    // The same transformation as xterm.js applies to pasted text, without its hidden textarea.
    paste(text){
      text=text.replace(/\r?\n/g,'\r');
      if(this.modes.bracketedPasteMode) text='\x1b[200~'+text.replace(/\x1b/g,'\u241b')+'\x1b[201~';
      this._core.coreService.triggerDataEvent(text,true);
    }
  };
  vm.runInContext(fs.readFileSync(path.join(root,'Web/bridge.js'),'utf8'),ctx);
  const handlers={};
  const host=element('div');
  Object.assign(host,{clientWidth:cols*8+26,clientHeight:rows*16,
    addEventListener(type,handler){ handlers[type]=handler; },removeEventListener(type){ delete handlers[type]; },
    getBoundingClientRect:()=>({top:0,left:0,width:cols*8+26,height:rows*16}),
    querySelector:()=>({getBoundingClientRect:()=>({top:0,left:10,width:cols*8,height:rows*16})})});
  const exits=[], drafts=[], places=[];
  const view=ctx.mountTerminal(host,{id:randomUUID(),project:'/tmp',agent},code=>exits.push(code),
    hooks || {cwd:where=>places.push(where),send:text=>drafts.push(text)});
  // Plain data in this realm, so that deepEqual compares values.
  const blocks=view.blocks;
  view.blocks=()=>JSON.parse(JSON.stringify(blocks()));
  const term=terminals[0], token=calls[0].args.token;
  const find=(name,from=host)=>{ for(const item of from.children){ if(item.className.split(' ').includes(name)) return item; const inner=find(name,item); if(inner) return inner; } return null; };
  const all=(name,from=host,out=[])=>{ for(const item of from.children){ if(item.className.split(' ').includes(name)) out.push(item); all(name,item,out); } return out; };
  const self={ctx,calls,term,token,view,host,exits,drafts,places,copies,handlers,find,all,
    receive:event=>ctx.agentTermReceive(token,event),
    // Feed terminal output the way the worker's packets arrive, and wait until it is parsed.
    async feed(text){ await self.receive({data:Buffer.from(text).toString('base64')}); self.paint(); },
    settle:()=>new Promise(resolve=>term.write('',resolve)),
    // Run the animation frames the decorations asked for.
    paint(){ for(let n=0;n<4&&frames.length;n++) for(const frame of frames.splice(0)) frame(); },
    inputs:()=>calls.filter(c=>c.op==='input').map(c=>Buffer.from(c.args.data,'base64').toString()),
    line:y=>term.buffer.normal.getLine(y)?.translateToString(true),
    bars:()=>all('blockBar').filter(bar=>!bar.hidden&&!find('blocks').hidden)
      .map(bar=>({kind:bar.className.replace('blockBar ',''),top:parseFloat(bar.style.top),height:parseFloat(bar.style.height)})),
    tools:()=>{ const tools=find('blockTools'); return tools&&!tools.hidden ? {top:parseFloat(tools.style.top),info:find('blockInfo').textContent,
      buttons:all('blockAct',tools).map(button=>({text:button.textContent,disabled:button.disabled,click:()=>button.onclick({stopPropagation(){}})}))} : null; },
    key:(key,mods={})=>{ const event={key,type:'keydown',altKey:false,shiftKey:false,ctrlKey:false,metaKey:false,...mods};
      const passed=term._core._customKeyEventHandler ? term._core._customKeyEventHandler(event) : true; self.paint(); return passed; },
    hover:row=>{ handlers.mousemove?.({clientY:row*16+4,target:host}); self.paint(); },
    dispose:()=>view.dispose()};
  return self;
}

// One command as the shell integration reports it.
function command(text,output,exit,nonce,prompt='$ ') {
  return osc(133,'A')+prompt+osc(133,'B')+text+'\r\n'+
    osc(633,'E;'+text.replace(/\\/g,'\\\\').replace(/;/g,'\\x3b').replace(/\n/g,'\\x0a')+';'+nonce)+osc(133,'C')+output+osc(133,'D;'+exit);
}

// A private home directory with startup files, and the environment AgentTerm would start a shell with.
function home(files={}) {
  const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'agentterm-home-')));
  for(const [name,text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir,name)),{recursive:true});
    fs.writeFileSync(path.join(dir,name),text);
  }
  return dir;
}
function listing(dir) {
  const out={};
  for(const entry of fs.readdirSync(dir,{withFileTypes:true,recursive:true})) {
    const file=path.join(entry.parentPath || entry.path,entry.name);
    if(entry.isFile()) out[path.relative(dir,file)]=fs.readFileSync(file,'latin1');
  }
  return out;
}
// Starts a real shell the way electron/terminal.cjs does and collects its output.
function shell(file,dir,{nonce='c0ffee'.repeat(4),extra={},cols=100,rows=30}={}) {
  const env={...process.env,HOME:dir,TERM:'xterm-256color',BASH_SILENCE_DEPRECATION_WARNING:'1',...extra};
  for(const key of ['ZDOTDIR','HISTFILE','PROMPT_COMMAND','PS1','AGENTTERM_SHELL_INTEGRATION','ENV','BASH_ENV'])
    if(!(key in extra)) delete env[key];
  const args=integrate(file,env,nonce);
  const pty=require('node-pty').spawn(file,args,{name:'xterm-256color',cwd:dir,env,cols,rows});
  const self={args,env,pty,text:'',exit:null,
    write:data=>pty.write(data),
    async run(line,until,ms=15000) {
      const from=self.text.length;
      pty.write(line+'\r');
      const end=Date.now()+ms;
      while(Date.now()<end) {
        const fresh=self.text.slice(from);
        if(typeof until==='string' ? fresh.includes(until) : until(fresh)) return fresh;
        await delay(15);
      }
      throw Error('Timed out after "'+line+'": '+JSON.stringify(self.text.slice(from).slice(-600)));
    },
    async wait(check,label='shell output',ms=15000) {
      const end=Date.now()+ms;
      while(Date.now()<end) { if(check(self.text)) return; await delay(15); }
      throw Error('Timed out waiting for '+label+': '+JSON.stringify(self.text.slice(-600)));
    },
    async stop() {
      if(self.exit==null) { try { pty.kill('SIGKILL'); } catch {} }
      const end=Date.now()+5000;
      while(self.exit==null&&Date.now()<end) await delay(15);
    }};
  pty.onData(data=>{ self.text+=data; });
  pty.onExit(({exitCode})=>{ self.exit=exitCode; });
  return self;
}
// The marker sequences in a stretch of output, in order: ['A','B','E:ls','C','D:0','7:/path'].
function marks(text) {
  const out=[];
  for(const [,code,body] of text.matchAll(/\x1b\](133|633|7);([^\x07\x1b]*)(?:\x07|\x1b\\)/g)) {
    if(code==='133') out.push(body[0]==='D' ? 'D:'+body.slice(2) : body);
    else if(code==='633') out.push('E:'+body.split(';')[1]);
    else out.push('7:'+body);
  }
  return out;
}
module.exports={root,scripts,osc,page,command,home,listing,shell,marks,delay,ESC,BEL};
