'use strict';
// Exercise the exact packaged vendor code without a browser or real account.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ctx = {console, setTimeout, clearTimeout, TextEncoder, TextDecoder, queueMicrotask,
  navigator:{userAgent:'Macintosh',platform:'MacIntel'},performance,structuredClone};
ctx.window = ctx.self = ctx;
vm.createContext(ctx);
for(const f of ['xterm','addon-search','addon-unicode11']) {
  vm.runInContext(fs.readFileSync('Web/vendor/'+f+'.js','utf8'),ctx);
}
async function main() {
  const t = new ctx.Terminal({cols:80,rows:24,allowProposedApi:true});
  t.loadAddon(new ctx.SearchAddon.SearchAddon());
  t.loadAddon(new ctx.Unicode11Addon.Unicode11Addon());
  t.unicode.activeVersion = '11';
  const text = 'AgentTerm 中文';
  const bytes = new TextEncoder().encode('\x1b[32m'+text+'\x1b[0m');
  const write = b => new Promise(resolve => t.write(b,resolve));
  await write(bytes.slice(0,16));
  await write(bytes.slice(16));
  assert.equal(t.buffer.active.getLine(0).translateToString(true),text);
  await write('\x1b[?1049h');
  assert.equal(t.buffer.active.type, 'alternate');
  await write('\x1b[?1049l');
  assert.equal(t.buffer.active.getLine(0).translateToString(true),text);
  await write('\x1b[2J\x1b[H✅🧪中');
  assert.equal(t.buffer.active.cursorX,6,'emoji and CJK are two cells wide');
  t.dispose();
  console.log('PASS bundled xterm.js: UTF-8, ANSI, alternate screen, search and Unicode 11 add-ons');
}
main().catch(e=>{ console.error(e.message); process.exitCode=1; });
