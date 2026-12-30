'use strict';
// "Show in the file manager" for the sandboxed window. The request is a path the
// renderer chose, so it is only honoured for an existing directory that is an
// authorised project (or the app's worktree directory), one of its ancestors, or
// a directory inside it. Files, bundles that the system would launch, links that
// lead elsewhere, URLs and network paths are refused.
const fs = require('node:fs');
const path = require('node:path');

// Directories macOS presents as one launchable or installable item.
const BUNDLE = /\.(app|appex|bundle|framework|plugin|kext|xpc|prefpane|saver|qlgenerator|mdimporter|service|workflow|action|wdgt|pkg|mpkg|scptd|terminal|command|tool)$/i;
const within = (root,dir)=>{
  const rel=path.relative(root,dir);
  return rel==='' || !rel.startsWith('..'+path.sep) && rel!=='..' && !path.isAbsolute(rel);
};

// Returns {dir, select}. `select` means the name looks like a document package
// (it has an extension), so it is highlighted in its parent rather than opened.
function check(target,roots) {
  if (typeof target!=='string' || !target || target.length>4096 || target.includes('\0') || !path.isAbsolute(target) ||
      target.startsWith('//') || target.startsWith('\\\\')) throw Error('只能打开本机的文件夹。');
  let dir, info;
  try { dir=fs.realpathSync.native(target); info=fs.statSync(dir); }
  catch { throw Error('文件夹不存在或无法访问。'); }
  if (!info.isDirectory()) throw Error('只能打开文件夹。');
  if (dir.split(path.sep).some(part=>BUNDLE.test(part))) throw Error('不能打开应用程序或程序包。');
  const allowed=(Array.isArray(roots) ? roots : []).some(root=>{
    let real;
    try { real=fs.realpathSync.native(root); } catch { return false; }
    return within(real,dir) || within(dir,real);
  });
  if (!allowed) throw Error('只能打开已授权项目所在的文件夹。');
  return {dir,select:path.extname(dir)!==''};
}

// opener: {openPath(dir) -> Promise<error text>, showItemInFolder(dir)}, i.e. Electron's shell.
async function reveal(target,roots,opener) {
  const {dir,select}=check(target,roots);
  if (select) (opener.show || opener.showItemInFolder).call(opener,dir);
  else {
    const failed=await (opener.open || opener.openPath).call(opener,dir);
    if (failed) throw Error('无法打开文件夹：'+failed);
  }
  return true;
}
module.exports = { check, reveal };
