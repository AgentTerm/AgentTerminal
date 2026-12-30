// node-pty needs an executable spawn-helper both in development and after packing.
const fs = require('node:fs');
const path = require('node:path');

function prepare(root) {
  if (process.platform === 'win32') return;
  const base = path.join(root, 'node_modules/node-pty');
  for (const dir of ['build/Release', 'build/Debug', 'prebuilds/' + process.platform + '-' + process.arch]) {
    const helper = path.join(base, dir, 'spawn-helper');
    if (fs.existsSync(helper)) fs.chmodSync(helper, 0o755);
  }
}

if (require.main === module) prepare(path.join(__dirname, '..'));
module.exports = async ({ appOutDir, packager, electronPlatformName }) => {
  const resources = electronPlatformName === 'darwin'
    ? path.join(packager.appInfo.productFilename + '.app', 'Contents/Resources') : 'resources';
  prepare(path.join(appOutDir, resources, 'app'));
};
