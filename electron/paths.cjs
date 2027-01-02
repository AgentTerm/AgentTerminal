'use strict';
// Where command-line tools live, for assistants (terminal.cjs) and language servers (lsp.cjs).
// An application started from the Finder or a desktop launcher inherits a short PATH, without
// what the user's shell profile adds; these are the usual per-user install locations. One list
// for both callers, so an assistant and a language server are found in the same places.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const present = dir => { try { return fs.statSync(dir).isDirectory(); } catch { return false; } };

// Directories appended after the user's own PATH, in this order. The first group has always been
// added as is; the later ones are added only when they exist.
function tools(home = os.homedir(), env = process.env, exists = present) {
  const bins = [home+'/.local/bin','/opt/homebrew/bin','/usr/local/bin',home+'/.npm-global/bin',
    home+'/Library/pnpm',home+'/.volta/bin',home+'/.bun/bin',home+'/bin'];
  const versions = path.join(env.NVM_DIR || home+'/.nvm','versions/node');
  if (path.isAbsolute(versions) && exists(versions)) {
    let names = [];
    try { names = fs.readdirSync(versions).filter(n => /^v\d/.test(n)); } catch { /* Unreadable: no nvm versions. */ }
    for (const name of names.sort((a,b)=>b.localeCompare(a,'en',{numeric:true})))
      bins.push(path.join(versions, name, 'bin'));
  }
  const more = [
    // Language toolchains: Go, Rust, .NET, Dart, Deno, Haskell, Coursier (Scala), Composer (PHP).
    home+'/go/bin','/usr/local/go/bin',home+'/.cargo/bin',home+'/.dotnet/tools',home+'/.pub-cache/bin',home+'/.deno/bin',
    home+'/.ghcup/bin',home+'/.cabal/bin',home+'/.local/share/coursier/bin',home+'/Library/Application Support/Coursier/bin',
    home+'/.composer/vendor/bin',home+'/.config/composer/vendor/bin',
    // Node package managers outside the first group.
    home+'/.local/share/pnpm',home+'/.yarn/bin',home+'/.config/yarn/global/node_modules/.bin',
    // Version managers that work through shims.
    home+'/.local/share/mise/shims',home+'/.asdf/shims',home+'/.proto/shims',home+'/.proto/bin',
    home+'/.pyenv/shims',home+'/.rbenv/shims',home+'/.nodenv/shims',
    // Assistants with their own install directory.
    home+'/.opencode/bin',
    // Other package managers: MacPorts, Nix, Linuxbrew, Snap.
    '/opt/local/bin',home+'/.nix-profile/bin','/nix/var/nix/profiles/default/bin','/run/current-system/sw/bin',
    '/home/linuxbrew/.linuxbrew/bin',home+'/.linuxbrew/bin','/snap/bin'];
  return [...bins, ...more.filter(exists)];
}

// The value of PATH. On Windows the variable is usually spelled `Path`, and a copied environment
// object no longer finds it under another spelling.
function searchPath(env, windows) {
  if (!windows) return env.PATH || '';
  const name = Object.keys(env).find(key => key.toUpperCase() === 'PATH');
  return name ? env[name] || '' : '';
}

const runnable = file => { try { fs.accessSync(file, fs.constants.X_OK); return fs.statSync(file).isFile(); } catch { return false; } };
// Windows has no execute bit, and some entries (app execution aliases) cannot be opened for stat.
const exists = file => { try { return !fs.statSync(file).isDirectory(); } catch (error) { return error.code !== 'ENOENT' && error.code !== 'ENOTDIR' && fs.existsSync(file); } };

// The first of `names` found in PATH, each name tried in every directory before the next name:
// { name, file } or null. Pure apart from `isFile`, so both platforms are tested on either.
// On Windows a name matches with any extension PowerShell would run: .ps1, then PATHEXT.
function find(names, env, { windows = process.platform === 'win32', extra = [], isFile = windows ? exists : runnable } = {}) {
  const lib = windows ? path.win32 : path.posix;
  // Windows tolerates quotes and padding around an entry of PATH.
  const dirs = [...searchPath(env, windows).split(lib.delimiter), ...extra].map(dir => windows ? dir.trim().replace(/^"(.*)"$/, '$1') : dir)
    .filter(dir => lib.isAbsolute(dir));
  let endings = [''];
  if (windows) {
    const name = Object.keys(env).find(key => key.toUpperCase() === 'PATHEXT');
    const listed = (name && env[name] || '.COM;.EXE;.BAT;.CMD').split(';').map(ext => ext.trim().toLowerCase()).filter(ext => /^\.[a-z0-9]{1,8}$/.test(ext));
    endings = [...new Set(['.ps1', ...listed])];
  }
  for (const name of names) for (const dir of dirs) {
    // A name that already carries one of the extensions is tried as written first.
    const written = windows && endings.includes(lib.extname(name).toLowerCase()) ? [''] : [];
    for (const ending of [...written, ...endings]) {
      const file = lib.join(dir, name + ending);
      if (isFile(file)) return { name, file };
    }
  }
  return null;
}

module.exports = { tools, searchPath, find };
