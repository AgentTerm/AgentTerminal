'use strict';
// Command blocks of a plain shell session, followed in the worker's headless
// screen so that a reconnecting window can rebuild them: the snapshot it gets
// contains no markers. The shell reports through escape sequences (see
// electron/shell): OSC 133 A/B/C/D, OSC 633;E and OSC 7. Terminal output is
// untrusted, so everything here only describes the screen. Command lines stay
// in memory and are never written to disk.
// Web/bridge.js follows the same rules on the live stream. Keep them identical.
const KEEP = 200, LENGTH = 4096, BUDGET = 262144;

// The command line of OSC 633;E. Only the shell integration knows the nonce,
// so text printed by a program cannot pose as the command that was run.
function command(data,nonce) {
  const parts = data.split(';');
  if (parts[0]!=='E' || parts.length!==3 || !nonce || parts[2]!==nonce) return null;
  return parts[1].replace(/\\(\\|x([0-9a-fA-F]{2}))/g,(_all,_one,hex)=>hex ? String.fromCharCode(parseInt(hex,16)) : '\\').slice(0,LENGTH);
}

// The directory of OSC 7: an absolute, normalised path on this machine, or ''.
function directory(data,host) {
  const found = /^file:\/\/([^/]*)(\/.*)$/s.exec(data);
  if (!found || data.length>8192) return '';
  const from = found[1].toLowerCase();
  if (from && from!=='localhost' && from!==String(host || '').toLowerCase()) return '';
  let path;
  try { path = decodeURIComponent(found[2]); } catch { return ''; }
  if (path.length>4096 || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(path) || /\/\.{1,2}(\/|$)|\/\//.test(path)) return '';
  return path.length>1 ? path.replace(/\/$/,'') : path;
}

function follow(term,{nonce,host}) {
  let blocks = [], open = null, pending = '', cwd = '';
  const normal = ()=>term.buffer.active.type==='normal';
  // A block whose first lines scrolled out of the scrollback lives on from the top of the buffer:
  // a long build keeps its exit code and duration. Erased lines, in contrast, retire the block.
  const gone = block=>block.prompt.isDisposed && !block.cut || !!block.output?.isDisposed && !block.clipped || !!block.end?.isDisposed;
  const head = block=>block.cut ? 0 : block.prompt.line;
  const body = block=>!block.output ? -1 : block.clipped ? 0 : block.output.line;
  // The list is internal to xterm.js, hence optional (without it such blocks are simply retired), and replaced by a reset.
  let lines = null, trimming = null;
  function watch() {
    const next = term._core?.buffers?.normal?.lines;
    if (next===lines) return;
    trimming?.dispose();
    lines = next;
    trimming = next?.onTrim?.(amount=>{
      while (blocks.length && gone(blocks[0])) for (const mark of Object.values(blocks.shift())) mark?.dispose?.();
      for (const block of blocks) {
        if (!block.cut && !block.prompt.isDisposed) { if (block.prompt.line>=amount) break; block.cut = true; }
        if (block.output && !block.clipped && !block.output.isDisposed && block.output.line<amount) block.clipped = true;
      }
    }) || null;
  }
  // Erased or trimmed lines dispose their markers, which retires the block.
  function prune() {
    watch();
    if (blocks.some(gone)) {
      for (const block of blocks) if (gone(block)) for (const mark of [block.prompt,block.output,block.end]) mark?.dispose();
      blocks = blocks.filter(block=>!gone(block));
    }
    if (open && gone(open)) open = null;
  }
  function finish(exit) {
    Object.assign(open,{phase:'done',exit,ended:Date.now(),end:term.registerMarker(0),partial:term.buffer.active.cursorX>0});
    open = null;
  }
  function begin() {
    open = {prompt:term.registerMarker(0),output:null,end:null,phase:'prompt',command:'',exit:null,started:0,ended:0,partial:false,cut:false,clipped:false};
    blocks.push(open);
    while (blocks.length>KEEP) for (const mark of Object.values(blocks.shift())) mark?.dispose?.();
  }
  term.parser.registerOscHandler(133,data=>{
    if (!normal()) return true;
    prune();
    const kind = data[0];
    if (kind==='A') {
      pending = '';
      if (open?.phase==='run') finish(null);
      // A prompt drawn again (Ctrl-L, an empty line, a theme redraw) moves the block instead of adding one.
      if (open) { open.prompt.dispose(); open.prompt = term.registerMarker(0); open.cut = false; }
      else begin();
    } else if (kind==='C') {
      if (!open) begin();
      if (open.phase==='prompt') {
        Object.assign(open,{phase:'run',output:term.registerMarker(0),started:Date.now(),command:pending});
        pending = '';
      }
    } else if (kind==='D' && open?.phase==='run') {
      const code = /^D;(\d{1,3})$/.exec(data);
      finish(code ? Number(code[1]) : null);
    }
    return true;
  });
  term.parser.registerOscHandler(633,data=>{
    const text = command(data,nonce);
    if (text!=null) pending = text;
    return true;
  });
  term.parser.registerOscHandler(7,data=>{
    cwd = directory(data,host) || cwd;
    return true;
  });
  return {
    // What a reconnecting window needs. Lines count from `first`, the first line of the snapshot.
    marks(first) {
      prune();
      const list = [];
      let size = 0;
      for (let i=blocks.length-1;i>=0;i--) {
        // Lines above the snapshot count as its first line, like lines that left the scrollback.
        const block = blocks[i], line = at=>Math.max(0,at-first);
        if (block.end ? block.end.line+(block.partial ? 1 : 0)<=first : block.phase==='prompt' && head(block)<first) break;
        const item = {p:line(head(block)),o:block.output ? line(body(block)) : -1,e:block.end ? line(block.end.line) : -1,phase:block.phase,
          command:block.command,exit:block.exit,started:block.started,ended:block.ended,partial:block.partial};
        if ((size += JSON.stringify(item).length)>BUDGET) break;
        list.unshift(item);
      }
      return {nonce,host,cwd,cols:term.cols,pending,blocks:list};
    }
  };
}
module.exports = { command, directory, follow };
