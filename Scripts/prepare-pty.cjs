// node-pty needs an executable spawn-helper both in development and after packing.
const fs = require('node:fs');
const path = require('node:path');

function prepare(root, platform = process.platform, arch = process.arch) {
  if (platform === 'win32') return;
  const base = path.join(root, 'node_modules/node-pty');
  for (const dir of ['build/Release', 'build/Debug', 'prebuilds/' + platform + '-' + arch]) {
    const helper = path.join(base, dir, 'spawn-helper');
    if (fs.existsSync(helper)) fs.chmodSync(helper, 0o755);
  }
}

// A packed app keeps only the prebuilt binary for its own platform and CPU. node-pty looks in
// build/ first, and that copy was compiled for the machine doing the packing: left in place, an
// Intel build made on Apple Silicon would load an arm64 module and fail to start a shell.
function trim(root, platform, arch) {
  const base = path.join(root, 'node_modules/node-pty'), keep = platform + '-' + arch;
  if (!fs.existsSync(path.join(base, 'prebuilds', keep))) return;   // no prebuilt binary: keep the compiled one
  fs.rmSync(path.join(base, 'build'), { recursive: true, force: true });
  for (const name of fs.readdirSync(path.join(base, 'prebuilds')))
    if (name !== keep) fs.rmSync(path.join(base, 'prebuilds', name), { recursive: true, force: true });
}

if (require.main === module) prepare(path.join(__dirname, '..'));
// electron-builder's Arch enum: 0 ia32, 1 x64, 2 armv7l, 3 arm64, 4 universal.
const ARCH = { 0: 'ia32', 1: 'x64', 2: 'arm', 3: 'arm64' };
module.exports = async ({ appOutDir, packager, electronPlatformName, arch }) => {
  const resources = electronPlatformName === 'darwin'
    ? path.join(packager.appInfo.productFilename + '.app', 'Contents/Resources') : 'resources';
  const root = path.join(appOutDir, resources, 'app'), cpu = ARCH[arch] || process.arch;
  trim(root, electronPlatformName, cpu);
  prepare(root, electronPlatformName, cpu);
};
