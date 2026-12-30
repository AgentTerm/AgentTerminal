'use strict';
const { Terminal } = require('@xterm/headless');
const { SerializeAddon } = require('@xterm/addon-serialize');
const { Unicode11Addon } = require('@xterm/addon-unicode11');
const { follow } = require('./blocks.cjs');

// Private modes that xterm.js applies but the serialize add-on does not restore.
const extra = new Set([12,1006,1016,2031,9001]);

// A headless copy of the screen. Reconnecting clients receive its serialized
// state instead of a byte tail that may start inside an escape sequence.
// Keep the Unicode width table identical to Web/bridge.js.
function mirror(cols,rows,scrollback=5000,limit=4194304) {
  const term = new Terminal({cols,rows,scrollback,allowProposedApi:true});
  const serializer = new SerializeAddon();
  term.loadAddon(serializer);
  term.loadAddon(new Unicode11Addon());
  term.unicode.activeVersion = '11';
  let modes = new Set(), style = 0, graphics = false, backlog = 0, blocks = null, first = 0;
  const each = (params,apply)=>{ for (const p of params) apply(Array.isArray(p) ? p[0] : p); };
  // Observers return false so the built-in handlers still run.
  term.parser.registerCsiHandler({prefix:'?',final:'h'},params=>{
    each(params,p=>{ if (extra.has(p)) { if (p===1006 || p===1016) { modes.delete(1006); modes.delete(1016); } modes.add(p); } });
    return false;
  });
  term.parser.registerCsiHandler({prefix:'?',final:'l'},params=>{
    each(params,p=>{ if (p===1006 || p===1016) { modes.delete(1006); modes.delete(1016); } else modes.delete(p); });
    return false;
  });
  term.parser.registerCsiHandler({intermediates:' ',final:'q'},params=>{ each(params,p=>{ style=p; }); return false; });
  term.parser.registerEscHandler({intermediates:'(',final:'0'},()=>{ graphics=true; return false; });
  term.parser.registerEscHandler({intermediates:'(',final:'B'},()=>{ graphics=false; return false; });
  term.parser.registerEscHandler({final:'c'},()=>{ modes=new Set(); style=0; graphics=false; return false; });

  function serialize() {
    let lines = scrollback, text;
    for (;;) {
      text = serializer.serialize({scrollback:lines});
      if (text.length <= limit || !lines) break;
      lines >>= 1;
    }
    // The first buffer line the snapshot contains. Command blocks are sent relative to it.
    first = Math.max(0,term.buffer.normal.length-lines-term.rows);
    // The add-on leaves the cursor's attributes set before drawing the alternate screen.
    text = text.replace('\x1b[?1049h\x1b[H','\x1b[0m\x1b[?1049h\x1b[H');
    // An empty row before a wrapped one: the add-on's erase starts one cell late and leaves a "-".
    text = text.replace(/\x1b\[A\x1b\[0C\x1b\[(\d+)X\x1b\[0D\x1b\[B/g,'\x1b[A\x1b[$1X\x1b[B');
    const region = /\x1b\[\d+;\d+r$/.test(text);
    for (const mode of modes) text += '\x1b[?'+mode+'h';
    if (style) text += '\x1b['+style+' q';
    // The add-on ends with relative cursor moves, which are off by one after a full-width row,
    // and DECSTBM homes the cursor. An absolute position is exact unless a wrap is pending.
    const buffer = term.buffer.active, top = term.modes.originMode ? term._core?.buffer?.scrollTop || 0 : 0;
    if (buffer.cursorX < term.cols) text += '\x1b['+(buffer.cursorY-top+1)+';'+(buffer.cursorX+1)+'H';
    else if (region) text += '\x1b['+(buffer.cursorY-top+1)+';'+term.cols+'H';
    if (graphics) text += '\x1b(0';
    return text;
  }
  return {
    get cols() { return term.cols; },
    get rows() { return term.rows; },
    backlog: ()=>backlog,
    write(bytes,done) {
      backlog += bytes.length;
      term.write(bytes,()=>{ backlog -= bytes.length; done?.(); });
    },
    // Runs after everything written so far has been parsed.
    settle(done) { term.write('',done); },
    resize(width,height) { if (width!==term.cols || height!==term.rows) term.resize(width,height); },
    snapshot(size=131072) {
      const bytes = Buffer.from(serialize()), parts = [];
      for (let i=0;i<bytes.length;i+=size) parts.push(bytes.subarray(i,i+size).toString('base64'));
      return parts;
    },
    // Follow the command markers of a shell session (see blocks.cjs).
    track(options) { blocks ||= follow(term,options); },
    // Command blocks as of the last snapshot, or null for sessions that are not followed.
    marks() { return blocks ? blocks.marks(first) : null; },
    dispose() { term.dispose(); }
  };
}
module.exports = { mirror };
