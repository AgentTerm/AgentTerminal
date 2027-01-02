'use strict';
// electron/paths.cjs: where command-line tools are looked for, and the lookup of an assistant's
// command names on both platforms. The Windows branch is exercised here with scripted files; it
// has not been run on Windows itself.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { tools, searchPath, find } = require('../electron/paths.cjs');

test('the usual install locations follow in a fixed order, and the newer ones only when they exist', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-paths-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const first = ['.local/bin', '.npm-global/bin', 'Library/pnpm', '.volta/bin', '.bun/bin', 'bin'].map(dir => path.join(home, dir));
  const bare = tools(home, {});
  // The long-standing entries are listed whether or not they exist, in their old order.
  assert.deepEqual(bare.filter(dir => dir.startsWith(home)), first);
  assert.deepEqual(bare.slice(0, 3), [home + '/.local/bin', '/opt/homebrew/bin', '/usr/local/bin']);

  const added = ['go/bin', '.cargo/bin', '.opencode/bin', '.dotnet/tools', '.pub-cache/bin', '.deno/bin',
    '.local/share/coursier/bin', '.local/share/mise/shims', '.asdf/shims'];
  for (const dir of added) fs.mkdirSync(path.join(home, dir), { recursive: true });
  fs.mkdirSync(path.join(home, '.nvm/versions/node/v18.20.0/bin'), { recursive: true });
  fs.mkdirSync(path.join(home, '.nvm/versions/node/v22.3.0/bin'), { recursive: true });
  fs.writeFileSync(path.join(home, '.pyenv'), 'a file, not a directory');
  const list = tools(home, {});
  for (const dir of added) assert.ok(list.includes(path.join(home, dir)), dir + ' is searched once it exists');
  assert.ok(!list.some(dir => dir.includes('.pyenv') || dir.includes('.rbenv')), 'what is not a directory is left out');
  // Nothing new goes ahead of what was searched before: old entries, then nvm (newest first), then the rest.
  const at = dir => list.indexOf(path.join(home, dir));
  assert.ok(at('bin') < at('.nvm/versions/node/v22.3.0/bin'));
  assert.ok(at('.nvm/versions/node/v22.3.0/bin') < at('.nvm/versions/node/v18.20.0/bin'));
  assert.ok(added.every(dir => at(dir) > at('.nvm/versions/node/v18.20.0/bin')));
  assert.equal(new Set(list).size, list.length);
  assert.ok(list.every(dir => path.isAbsolute(dir)));
  // An nvm directory named by the environment is used instead of the default one.
  fs.mkdirSync(path.join(home, 'elsewhere/versions/node/v20.1.0/bin'), { recursive: true });
  const moved = tools(home, { NVM_DIR: path.join(home, 'elsewhere') });
  assert.ok(moved.includes(path.join(home, 'elsewhere/versions/node/v20.1.0/bin')) && !moved.some(dir => dir.includes('/.nvm/')));
});

test('assistants and language servers search the same directories', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-paths-'));
  const real = os.homedir;
  t.after(() => { os.homedir = real; fs.rmSync(home, { recursive: true, force: true }); });
  for (const dir of ['go/bin', '.opencode/bin']) fs.mkdirSync(path.join(home, dir), { recursive: true });
  const tool = path.join(home, '.opencode/bin/fake-language-server');
  fs.writeFileSync(tool, '#!/bin/sh\n', { mode: 0o755 });
  os.homedir = () => home;
  if (process.platform !== 'win32') {
    const dirs = require('../electron/terminal.cjs').environment().PATH.split(':');
    const own = (process.env.PATH || '').split(':').filter(dir => path.isAbsolute(dir));
    assert.deepEqual(dirs.slice(0, new Set(own).size), [...new Set(own)], 'the user\'s own PATH stays in front, in its order');
    assert.ok(dirs.includes(path.join(home, 'go/bin')) && dirs.includes(path.join(home, '.opencode/bin')));
  }
  const { Languages } = require('../electron/lsp.cjs');
  const languages = new Languages({ enabled: () => true, environment: () => ({ PATH: '/nonexistent' }),
    servers: [{ id: 'fake', languages: ['fake'], commands: ['fake-language-server'], args: [] }] });
  assert.deepEqual(languages.status('/x').servers.map(item => item.installed), [true], 'found outside PATH, in the shared list');
});

test('every command name is tried in turn on macOS and Linux', () => {
  const files = new Set(['/b/cursor-agent', '/c/grok', '/c/tool']);
  const isFile = file => files.has(file);
  const env = { PATH: '/a:/b:relative:/c' };
  assert.deepEqual(find(['grok', 'cursor-agent'], env, { windows: false, isFile }), { name: 'grok', file: '/c/grok' }, 'the first name wins, wherever it is');
  assert.deepEqual(find(['missing', 'cursor-agent'], env, { windows: false, isFile }), { name: 'cursor-agent', file: '/b/cursor-agent' });
  assert.equal(find(['missing', 'other'], env, { windows: false, isFile }), null);
  assert.equal(find(['tool'], { PATH: 'c' }, { windows: false, isFile: () => true }), null, 'a relative directory is never searched');
  assert.equal(find(['tool'], {}, { windows: false, isFile }), null);
  assert.deepEqual(find(['tool'], { PATH: '/a' }, { windows: false, isFile, extra: ['/c'] }), { name: 'tool', file: '/c/tool' });
  // The real predicate wants an executable regular file.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-find-'));
  try {
    fs.writeFileSync(path.join(bin, 'plain'), ''); fs.writeFileSync(path.join(bin, 'runs'), '', { mode: 0o755 }); fs.mkdirSync(path.join(bin, 'folder'));
    if (process.platform !== 'win32') {
      assert.equal(find(['plain', 'folder'], { PATH: bin }, { windows: false }), null);
      assert.deepEqual(find(['plain', 'folder', 'runs'], { PATH: bin }, { windows: false }), { name: 'runs', file: path.join(bin, 'runs') });
    }
  } finally { fs.rmSync(bin, { recursive: true, force: true }); }
});

test('on Windows every command name is tried too, with the extensions PowerShell would run', () => {
  const files = new Set(['C:\\Tools\\cursor-agent.cmd', 'D:\\npm\\aider.ps1', 'D:\\npm\\aider.cmd', 'D:\\npm\\tool.exe', 'D:\\npm\\odd.xyz', 'D:\\npm\\bare']);
  const isFile = file => files.has(file);
  const env = { Path: 'C:\\Windows\\system32; "C:\\Tools" ;relative;D:\\npm', PATHEXT: '.COM;.EXE;.BAT;.CMD' };
  assert.equal(searchPath(env, true), env.Path, 'the variable is found whatever its case');
  assert.equal(searchPath({ PATH: 'x' }, true), 'x');
  assert.equal(searchPath({}, true), '');
  const look = (names, environment = env) => find(names, environment, { windows: true, isFile });
  // Before this, only the first name was ever handed to PowerShell.
  assert.deepEqual(look(['grok', 'cursor-agent']), { name: 'cursor-agent', file: 'C:\\Tools\\cursor-agent.cmd' });
  assert.deepEqual(look(['aider', 'cursor-agent']), { name: 'aider', file: 'D:\\npm\\aider.ps1' }, 'a script PowerShell runs counts');
  assert.deepEqual(look(['tool']), { name: 'tool', file: 'D:\\npm\\tool.exe' });
  assert.deepEqual(look(['tool.exe']), { name: 'tool.exe', file: 'D:\\npm\\tool.exe' }, 'a name may carry its extension');
  assert.equal(look(['odd']), null, 'an extension outside PATHEXT does not run');
  assert.equal(look(['bare']), null, 'a file without an extension does not run on Windows');
  assert.equal(look(['grok', 'missing']), null);
  assert.deepEqual(look(['odd'], { ...env, PATHEXT: '.exe;.XYZ' }), { name: 'odd', file: 'D:\\npm\\odd.xyz' });
  // Without PATHEXT the system defaults apply.
  assert.deepEqual(look(['tool'], { PATH: 'D:\\npm' }), { name: 'tool', file: 'D:\\npm\\tool.exe' });
  assert.equal(look(['tool'], { PATH: 'npm;\\\\' }), null);
});
