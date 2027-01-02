const vm = require('node:vm');
const fs = require('node:fs');
const {randomUUID} = require('node:crypto');
const assert = require('node:assert/strict');

const calls = [], terminals = [], exits = [];
class Terminal {
  constructor(options) {
    this.options = options; this.cols=80; this.rows=24;
    this.buffer=[]; terminals.push(this);
  }
  open() {}
  focus() {}
  loadAddon() {}
  resize(cols,rows) { this.cols=cols; this.rows=rows; this.size({cols,rows}); }
  onResize(callback) { this.size=callback; }
  onData(callback) { this.data=callback; }
  onBinary(callback) { this.binary=callback; }
  write(bytes,callback) { this.buffer.push(Buffer.from(bytes)); callback?.(); }
  writeln() {}
  paste(text) { this.data(text); }
  dispose() { this.closed=true; }
}
const ctx = { Terminal,crypto:{randomUUID},TextEncoder, console, atob, btoa,
  addEventListener(){},SearchAddon:{SearchAddon:class{}},
  ResizeObserver:class{observe(){}disconnect(){}},
  webkit:{messageHandlers:{agentterm:{postMessage(packet){calls.push(packet);return Promise.resolve(true)}}}}
};
ctx.window=ctx;
vm.runInNewContext(fs.readFileSync('Web/bridge.js','utf8'),ctx);
const host={addEventListener(){},clientWidth:980,clientHeight:600,querySelector(){return {
  getBoundingClientRect(){return {width:720,height:480}}
}}};
const views=[0,1].map(i=>ctx.mountTerminal(host,{id:randomUUID(),project:'/tmp',agent:'shell'},code=>exits.push([i,code])));
const tokens=calls.map(c=>c.args.token);
assert.equal(tokens.length,2);
assert.notEqual(tokens[0],tokens[1]);
for(const c of calls) {assert.equal(c.op,'start');assert.equal(c.args.cols,107);assert.equal(c.args.rows,30);}
terminals[0].data('中');
assert.equal(calls.length,2);
ctx.agentTermReceive(tokens[0],{ready:true});
ctx.agentTermReceive(tokens[1],{ready:true});
const b=Buffer.from('🧪分块');
for(const part of [b.subarray(0,2),b.subarray(2)]) ctx.agentTermReceive(tokens[1],{data:part.toString('base64')});
assert.equal(Buffer.concat(terminals[1].buffer).toString(),'🧪分块');
assert.equal(terminals[0].buffer.length,0);
views[0].write('添加\n注释\r\x1b');
const large = 'A'.repeat(35000);
terminals[0].data(large);
const input = calls.filter(c=>c.op==='input');
assert(input.every(c=>c.args.token===tokens[0] && c.args.data.length<25000));
assert.equal(Buffer.concat(input.map(c=>Buffer.from(c.args.data,'base64'))).toString(),'中添加 注释 '+large);
ctx.agentTermReceive(tokens[0],{exit:23});
views[0].dispose(); views[1].dispose();views[1].dispose();
assert.equal(calls.filter(c=>c.op==='terminate').length,1);
assert.deepEqual(exits,[[0,23]]);
// A light theme: colours it does not name come from the light set, and pale program colours are darkened.
const lit=ctx.mountTerminal(host,{id:randomUUID(),project:'/tmp',agent:'shell'},()=>{});
assert.deepEqual([terminals[2].options.theme.foreground,terminals[2].options.minimumContrastRatio],['#deeee7',1]);
ctx.agentTermTerminalTheme({background:'#fdf6e3',foreground:'',cursor:'red'},true);
const light=terminals[2].options.theme;
assert.deepEqual([light.background,light.foreground,light.cursor,light.yellow,light.brightWhite,terminals[2].options.minimumContrastRatio],
  ['#fdf6e3','#1f2328','#0969da','#7d4e00','#8c959f',4.5]);
ctx.agentTermTerminalTheme(undefined);
assert.deepEqual([terminals[2].options.theme.foreground,terminals[2].options.theme.yellow,terminals[2].options.minimumContrastRatio],['#deeee7','#e9c176',1]);
lit.dispose();
console.log('PASS JS bridge: fit, resize, queued input, UTF-8 chunks, isolation, paste, disposal');
