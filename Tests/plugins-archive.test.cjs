// Plugin package extraction against archives built in memory. Every archive is
// written to a temporary directory; nothing outside it may be touched.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const zlib = require('node:zlib');
const { extract, ArchiveError, DEFAULTS } = require('../electron/plugins/archive.cjs');
const { pack, tar, header, pax, gzip } = require('./fixtures/plugin-pack.cjs');

const area = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agentterm-archive-')));
test.after(() => fs.rmSync(area, { recursive: true, force: true }));
let serial = 0;
const fresh = () => path.join(area, 'out-' + (serial += 1));
const MiB = 1024 * 1024;

// Everything below the area, to prove a rejected archive left nothing behind.
function tree(root = area) {
  const found = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      found.push(path.relative(root, full));
      if (entry.isDirectory()) walk(full);
    }
  };
  walk(root);
  return found.sort();
}

async function rejects(buffer, reason, limits) {
  const target = fresh();
  const before = tree();
  await assert.rejects(extract(buffer, target, limits), error => {
    assert.ok(error instanceof ArchiveError, 'expected an ArchiveError, got ' + error);
    assert.equal(error.code, 'PLUGIN_ARCHIVE');
    assert.equal(error.reason, reason, error.message);
    assert.match(error.message, /[\u4e00-\u9fff]/);
    return true;
  });
  assert.equal(fs.existsSync(target), false, 'the target directory must be removed');
  assert.deepEqual(tree(), before, 'nothing may be left behind');
}
const bad = (entries, reason, limits) => rejects(gzip(tar(entries)), reason, limits);

test('extracts files and directories with fixed modes', async () => {
  const target = fresh();
  const result = await extract(gzip(tar([
    { name: 'agentterm-plugin.json', data: '{"a":1}', mode: 0o4777 },
    { name: 'lib/', type: '5', mode: 0o777 },
    { name: 'lib/main.js', data: 'x'.repeat(1300), mode: 0o755 },
    { name: 'deep/er/file.txt', data: '' },
    { name: 'empty/', type: '5', mode: 0 },
  ])), target);
  assert.deepEqual(result.files, [
    { path: 'agentterm-plugin.json', size: 7 }, { path: 'lib/main.js', size: 1300 }, { path: 'deep/er/file.txt', size: 0 }]);
  assert.deepEqual(result.directories, ['lib', 'deep', 'deep/er', 'empty']);
  assert.equal(result.bytes, 1307);
  assert.equal(fs.readFileSync(path.join(target, 'agentterm-plugin.json'), 'utf8'), '{"a":1}');
  assert.equal(fs.readFileSync(path.join(target, 'lib/main.js'), 'utf8'), 'x'.repeat(1300));
  assert.equal(fs.readFileSync(path.join(target, 'deep/er/file.txt'), 'utf8'), '');
  if (process.platform !== 'win32') {
    for (const file of ['agentterm-plugin.json', 'lib/main.js', 'deep/er/file.txt']) assert.equal(fs.statSync(path.join(target, file)).mode & 0o7777, 0o644, file);
    for (const dir of ['lib', 'deep', 'deep/er', 'empty']) assert.equal(fs.statSync(path.join(target, dir)).mode & 0o7777, 0o755, dir);
  }
  // The package's timestamps (1970 in the fixture) are not applied.
  assert.ok(fs.statSync(path.join(target, 'lib/main.js')).mtimeMs > Date.now() - 60_000);
});

test('the process umask does not change the modes', { skip: process.platform === 'win32' }, async () => {
  const target = fresh();
  const old = process.umask(0o077);
  try { await extract(pack({ 'a/b.txt': 'b' }), target); } finally { process.umask(old); }
  assert.equal(fs.statSync(path.join(target, 'a/b.txt')).mode & 0o7777, 0o644);
  assert.equal(fs.statSync(path.join(target, 'a')).mode & 0o7777, 0o755);
});

test('pack() produces a package that extracts to the same files', async () => {
  const target = fresh();
  const long = 'a'.repeat(90) + '/' + 'b'.repeat(90) + '/c.txt';
  const files = { 'agentterm-plugin.json': '{}', 'src/a.js': Buffer.from([0, 1, 2, 255]), 'src/deep/b.js': 'b', [long]: 'long' };
  const result = await extract(pack(files), target);
  assert.deepEqual(result.files.map(file => file.path).sort(), Object.keys(files).sort());
  for (const [file, content] of Object.entries(files)) assert.deepEqual(fs.readFileSync(path.join(target, file)), Buffer.from(content));
});

test('accepts names written by "tar -C dir ." and an existing empty directory', async () => {
  const target = fresh();
  fs.mkdirSync(target);
  const result = await extract(gzip(tar([{ name: './', type: '5' }, { name: './a.txt', data: 'a' }, { name: './d/', type: '5' }, { name: './d/b.txt', data: 'b' }])), target);
  assert.deepEqual(result.files.map(file => file.path), ['a.txt', 'd/b.txt']);
  assert.equal(fs.readFileSync(path.join(target, 'd/b.txt'), 'utf8'), 'b');
});

test('long names: ustar prefix, GNU long name and pax path are used in full', async () => {
  const target = fresh();
  const gnu = 'g'.repeat(120) + '/' + 'n'.repeat(120) + '.txt';
  const posix = 'p'.repeat(130) + '/' + 'x'.repeat(130) + '.txt';
  const result = await extract(gzip(tar([
    { prefix: 'pre/fix', name: 'file.txt', data: '1' },
    { name: '././@LongLink', type: 'L', data: gnu + '\0', magic: 'ustar ', version: ' \0' },
    { name: gnu.slice(0, 100), data: '2', magic: 'ustar ', version: ' \0' },
    { name: 'PaxHeader/x', type: 'x', data: pax({ mtime: '1.5', path: posix, 'LIBARCHIVE.xattr.com.apple.provenance': 'AQ' }) },
    { name: posix.slice(0, 100), data: '3' },
    { name: 'pax_global_header', type: 'g', data: pax({ comment: 'abc' }) },
    { name: 'after.txt', data: '4' },
  ])), target);
  assert.deepEqual(result.files.map(file => file.path), ['pre/fix/file.txt', gnu, posix, 'after.txt']);
  assert.equal(fs.readFileSync(path.join(target, gnu), 'utf8'), '2');
  assert.equal(fs.readFileSync(path.join(target, posix), 'utf8'), '3');
  // An override applies to one entry only.
  assert.equal(fs.readFileSync(path.join(target, 'after.txt'), 'utf8'), '4');
});

test('rejects links, devices, pipes and unknown entry types', async () => {
  await bad([{ name: 'ok.txt', data: 'ok' }, { name: 'link', type: '2', linkname: '/etc/passwd' }], 'symlink');
  await bad([{ name: 'link', type: '2', linkname: '..' }, { name: 'link/evil.txt', data: 'x' }], 'symlink');
  await bad([{ name: 'a.txt', data: 'a' }, { name: 'hard', type: '1', linkname: 'a.txt' }], 'hardlink');
  await bad([{ name: '././@LongLink', type: 'K', data: '/etc/passwd\0' }, { name: 'l', type: '2', linkname: 'x' }], 'hardlink');
  await bad([{ name: 'tty', type: '3' }], 'device');
  await bad([{ name: 'disk', type: '4' }], 'device');
  await bad([{ name: 'pipe', type: '6' }], 'fifo');
  await bad([{ name: 'contiguous', type: '7', data: 'x' }], 'type');
  await bad([{ name: 'sparse', type: 'S', data: 'x' }], 'type');
  await bad([{ name: 'PaxHeader/x', type: 'x', data: pax({ linkpath: '/etc/passwd' }) }, { name: 'l', data: 'x' }], 'link');
  await bad([{ name: 'PaxHeader/x', type: 'x', data: pax({ 'GNU.sparse.major': '1' }) }, { name: 's', data: 'x' }], 'type');
});

test('rejects paths that leave the directory', async () => {
  await bad([{ name: '/etc/evil', data: 'x' }], 'absolute');
  await bad([{ name: 'C:evil.txt', data: 'x' }], 'absolute');
  await bad([{ name: '../evil.txt', data: 'x' }], 'traversal');
  await bad([{ name: 'a/../../evil.txt', data: 'x' }], 'traversal');
  await bad([{ name: 'a/..', type: '5' }], 'traversal');
  await bad([{ name: './../evil.txt', data: 'x' }], 'traversal');
  await bad([{ prefix: '..', name: 'evil.txt', data: 'x' }], 'traversal');
  await bad([{ prefix: '/abs', name: 'evil.txt', data: 'x' }], 'absolute');
  await bad([{ name: 'a\\..\\evil.txt', data: 'x' }], 'backslash');
  await bad([{ name: 'x', type: 'L', data: '../../evil.txt\0' }, { name: 'harmless.txt', data: 'x' }], 'traversal');
  await bad([{ name: 'x', type: 'x', data: pax({ path: '../evil.txt' }) }, { name: 'harmless.txt', data: 'x' }], 'traversal');
  await bad([{ name: 'x', type: 'x', data: pax({ path: '/abs/evil.txt' }) }, { name: 'harmless.txt', data: 'x' }], 'absolute');
  await bad([{ name: 'x', type: 'x', data: pax({ path: 'a\0/../evil' }) }, { name: 'harmless.txt', data: 'x' }], 'null');
  await bad([{ name: 'x', type: 'L', data: 'good.txt\0../evil\0' }, { name: 'harmless.txt', data: 'x' }], 'null');
  await bad([{ name: 'x', type: 'g', data: pax({ path: 'everything.txt' }) }, { name: 'harmless.txt', data: 'x' }], 'pax');
  // The sibling a traversal would have reached is still absent.
  assert.equal(fs.existsSync(path.join(area, 'evil.txt')), false);
  assert.equal(fs.existsSync(path.join(path.dirname(area), 'evil.txt')), false);
});

test('rejects irregular and unportable names', async () => {
  await bad([{ name: 'a//b.txt', data: 'x' }], 'path');
  await bad([{ name: 'a/./b.txt', data: 'x' }], 'path');
  await bad([{ name: 'file/', data: 'x' }], 'path');
  await bad([{ name: '', data: 'x' }], 'path');
  await bad([{ name: Buffer.from([0x61, 0xff, 0xfe]), data: 'x' }], 'encoding');
  await bad([{ name: 'a\nb.txt', data: 'x' }], 'name');
  await bad([{ name: 'stream.txt:hidden', data: 'x' }], 'name');
  await bad([{ name: 'sub/NUL.txt', data: 'x' }], 'name');
  await bad([{ name: 'trailing./x', data: 'x' }], 'name');
  await bad([{ name: Array(40).fill('d').join('/') + '/f', data: 'x' }], 'deep');
  await bad([{ name: 'x', type: 'x', data: pax({ path: 's'.repeat(300) }) }, { name: 'f', data: 'x' }], 'long');
  await bad([{ name: 'x', type: 'x', data: pax({ path: ('s'.repeat(200) + '/').repeat(6) + 'f' }) }, { name: 'f', data: 'x' }], 'long');
});

test('rejects duplicate paths and paths that collide without case', async () => {
  await bad([{ name: 'a.txt', data: '1' }, { name: 'a.txt', data: '2' }], 'duplicate');
  await bad([{ name: 'a.txt', data: '1' }, { name: './a.txt', data: '2' }], 'duplicate');
  await bad([{ name: 'd/', type: '5' }, { name: 'd/', type: '5' }], 'duplicate');
  await bad([{ name: 'd/', type: '5' }, { name: 'd', data: 'x' }], 'duplicate');
  await bad([{ name: 'd', data: 'x' }, { name: 'd/', type: '5' }], 'duplicate');
  await bad([{ name: 'd', data: 'x' }, { name: 'd/inside.txt', data: 'x' }], 'duplicate');
  await bad([{ name: 'README.md', data: '1' }, { name: 'readme.MD', data: '2' }], 'case');
  await bad([{ name: 'Lib/a.js', data: '1' }, { name: 'lib/b.js', data: '2' }], 'case');
  await bad([{ name: 'lib/', type: '5' }, { name: 'LIB/', type: '5' }], 'case');
  // The same letter composed and decomposed is one file on APFS and HFS+.
  await bad([{ name: 'caf\u00e9.txt', data: '1' }, { name: 'cafe\u0301.txt', data: '2' }], 'case');
});

test('a directory entry may follow files that implied it, once', async () => {
  const target = fresh();
  const result = await extract(gzip(tar([{ name: 'd/a.txt', data: 'a' }, { name: 'd/', type: '5' }])), target);
  assert.deepEqual(result.directories, ['d']);
  await bad([{ name: 'd/a.txt', data: 'a' }, { name: 'd/', type: '5' }, { name: 'd/', type: '5' }], 'duplicate');
});

test('enforces the entry, file and total limits', async () => {
  const many = Array.from({ length: 6 }, (_, i) => ({ name: 'f' + i, data: 'x' }));
  await bad(many, 'entries', { entries: 5 });
  await extract(gzip(tar(many)), fresh(), { entries: 6 });
  // Implied directories count as entries too.
  await bad([{ name: 'a/b/c/d/e', data: 'x' }], 'entries', { entries: 4 });
  // Extended headers are bounded even though they are not entries.
  await bad(Array.from({ length: 8 }, () => ({ name: 'g', type: 'g', data: pax({ comment: 'x' }) })), 'entries', { entries: 2 });
  await bad([{ name: 'big', data: Buffer.alloc(2049) }], 'file-size', { file: 2048 });
  await extract(gzip(tar([{ name: 'big', data: Buffer.alloc(2048) }])), fresh(), { file: 2048 });
  await bad([{ name: 'a', data: Buffer.alloc(600) }, { name: 'b', data: Buffer.alloc(600) }], 'unpacked', { unpacked: 1000 });
  await bad([{ name: 'x', type: 'x', data: pax({ comment: 'c'.repeat(900) }) }, { name: 'b', data: Buffer.alloc(200) }], 'unpacked', { unpacked: 1000 });
  await bad([{ name: 'x', type: 'x', data: pax({ comment: 'c'.repeat(300 * 1024) }) }, { name: 'b', data: 'x' }], 'pax');
  await bad([{ name: 'x', type: 'L', data: 'n'.repeat(5000) }, { name: 'b', data: 'x' }], 'pax');
  const packed = pack({ 'a.txt': 'a' });
  await rejects(packed, 'archive-size', { archive: packed.length - 1 });
  assert.deepEqual(DEFAULTS, { archive: 20 * MiB, unpacked: 64 * MiB, entries: 2000, file: 16 * MiB });
  await assert.rejects(extract(packed, fresh(), { file: -1 }), TypeError);
});

test('gzip bombs are stopped without inflating them', async () => {
  // 96 MiB of zeros compress to under 100 KiB. Each case must fail from the header
  // or the running count, never by unpacking the payload first.
  const zeros = Buffer.alloc(96 * MiB);
  const oneFile = gzip(tar([{ name: 'bomb.bin', data: zeros }]));
  assert.ok(oneFile.length < MiB, 'the bomb itself is small');
  await rejects(oneFile, 'file-size');
  // Within the per-file limit but beyond the total: rejected at the fifth header,
  // after four files were really written, and all of them are removed.
  const part = { data: zeros.subarray(0, 15 * MiB) };
  await rejects(gzip(tar([1, 2, 3, 4, 5].map(i => ({ name: 'part' + i, ...part })))), 'unpacked');
  // A declared size far larger than the data that follows.
  await bad([{ name: 'liar.bin', size: 8 * 1024 * MiB - 1, data: 'x' }], 'file-size');
  await bad([{ name: 'liar.bin', size: 4096, data: 'x' }], 'truncated');
  // Endless padding after the end marker.
  await rejects(gzip(Buffer.concat([tar([{ name: 'a', data: 'a' }]), zeros])), 'trailing');
  // Endless zero blocks with no entries at all: the end marker stops the reader.
  await rejects(gzip(zeros), 'trailing');
});

test('a stream that never reaches the limit check is still bounded', async () => {
  // Inflates to 200 MiB of non-zero bytes: the first block is not a header.
  const garbage = zlib.gzipSync(Buffer.alloc(200 * MiB, 0x41), { level: 1 });
  const began = Date.now();
  await rejects(garbage, 'number');
  assert.ok(Date.now() - began < 5000, 'rejected at the first block');
});

test('rejects damaged and unsupported archives', async () => {
  await rejects(Buffer.from('not a gzip file at all, just text'), 'gzip');
  await rejects(Buffer.alloc(0), 'gzip');
  const packed = pack({ 'a.txt': 'a'.repeat(5000), 'b.txt': 'b' });
  const broken = Buffer.from(packed);
  broken.fill(0xff, 20, 40);
  await rejects(broken, 'gzip');
  await rejects(packed.subarray(0, packed.length - 12), 'gzip');
  const plain = tar([{ name: 'a.txt', data: 'a' }]);
  await rejects(gzip(tar([{ name: 'a.txt', data: 'a' }], { end: false })), 'truncated');
  await rejects(gzip(plain.subarray(0, plain.length - 512)), 'truncated');
  await rejects(gzip(plain.subarray(0, 700)), 'truncated');
  await rejects(gzip(Buffer.concat([plain.subarray(0, plain.length - 512), plain])), 'format');
  await rejects(gzip(Buffer.concat([plain, Buffer.from('extra')])), 'trailing');
  await bad([{ name: 'a.txt', data: 'a', checksum: 1 }], 'checksum');
  await bad([{ name: 'a.txt', data: 'a', magic: '\0\0\0\0\0\0', version: '\0\0' }], 'format');
  await bad([{ name: 'a.txt', data: 'a', size: '0000000009z\0' }], 'number');
  await bad([{ name: 'd/', type: '5', data: 'content' }], 'format');
  await bad([{ name: 'x', type: 'x', data: pax({ size: '1' }) }, { name: 'a', data: 'a' }], 'pax');
  await bad([{ name: 'x', type: 'x', data: '999 path=a\n' }, { name: 'a', data: 'a' }], 'pax');
  await bad([{ name: 'x', type: 'x', data: '8 patha\n\n' }, { name: 'a', data: 'a' }], 'pax');
  await bad([{ name: 'x', type: 'x', data: pax({ path: '' }) }, { name: 'a', data: 'a' }], 'pax');
  await bad([{ name: 'x', type: 'x', data: pax({ path: 'dangling' }) }], 'pax');
});

test('base-256 sizes are refused', async () => {
  // Built by hand because the fixture writes latin1 text through UTF-8.
  const block = header({ name: 'a.txt', size: 1 });
  block.fill(0, 124, 136);
  block[124] = 0x80;
  block[135] = 1;
  block.fill(0x20, 148, 156);
  let sum = 0;
  for (const byte of block) sum += byte;
  Buffer.from(sum.toString(8).padStart(6, '0') + '\0 ').copy(block, 148);
  await rejects(gzip(Buffer.concat([block, Buffer.alloc(512, 0x61), Buffer.alloc(1024)])), 'number');
});

test('a failure part-way removes what was written and keeps an existing directory', async () => {
  const target = fresh();
  fs.mkdirSync(target);
  const entries = [{ name: 'first.txt', data: 'kept?' }, { name: 'dir/second.txt', data: 'x'.repeat(3000) }, { name: 'link', type: '2', linkname: 'first.txt' }];
  await assert.rejects(extract(gzip(tar(entries)), target), { reason: 'symlink' });
  assert.deepEqual(fs.readdirSync(target), []);
});

test('refuses a directory that already has content, and leaves it alone', async () => {
  const target = fresh();
  fs.mkdirSync(target);
  fs.writeFileSync(path.join(target, 'mine.txt'), 'mine');
  await assert.rejects(extract(pack({ 'a.txt': 'a' }), target), /must be empty/);
  assert.deepEqual(fs.readdirSync(target), ['mine.txt']);
  await assert.rejects(extract(pack({ 'a.txt': 'a' }), 'relative/path'), TypeError);
  await assert.rejects(extract('text', fresh()), TypeError);
});

test('a symbolic link as the target directory is refused', { skip: process.platform === 'win32' }, async () => {
  const real = fresh(), link = fresh();
  fs.mkdirSync(real);
  fs.symlinkSync(real, link);
  await assert.rejects(extract(pack({ 'a.txt': 'a' }), link), /must be empty/);
  assert.deepEqual(fs.readdirSync(real), []);
  fs.unlinkSync(link);
});
