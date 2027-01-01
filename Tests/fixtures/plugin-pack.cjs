'use strict';
// Builds plugin packages in memory for tests. Not a test file itself.
//   pack({ 'agentterm-plugin.json': '{…}', 'main.js': '…' }) → Buffer (agentterm-plugin.tgz)
// The lower-level helpers build deliberately malformed archives.
const zlib = require('node:zlib');
const { createHash } = require('node:crypto');

const BLOCK = 512;

// One 512-byte ustar header. Every field can be overridden to build bad archives.
function header({ name = '', type = '0', size = 0, mode = 0o644, linkname = '', prefix = '', magic = 'ustar\0', version = '00', checksum }) {
  const block = Buffer.alloc(BLOCK);
  const put = (value, at, length) => Buffer.from(value).copy(block, at, 0, length);
  put(name, 0, 100);
  put(mode.toString(8).padStart(7, '0') + '\0', 100, 8);
  put('0000000\0', 108, 8);
  put('0000000\0', 116, 8);
  put(typeof size === 'string' ? size : size.toString(8).padStart(11, '0') + '\0', 124, 12);
  // A fixed time keeps packages byte-for-byte reproducible.
  put('00000000000\0', 136, 12);
  block.fill(0x20, 148, 156);
  put(type, 156, 1);
  put(linkname, 157, 100);
  put(magic, 257, 6);
  put(version, 263, 2);
  put(prefix, 345, 155);
  let sum = 0;
  for (const byte of block) sum += byte;
  put((checksum ?? sum).toString(8).padStart(6, '0') + '\0 ', 148, 8);
  return block;
}

const padded = data => Buffer.concat([data, Buffer.alloc((BLOCK - (data.length % BLOCK)) % BLOCK)]);

// entries: [{ name, type, data, size (declared, defaults to the data length), … } | { raw: Buffer }]
function tar(entries, { end = true } = {}) {
  const parts = [];
  for (const entry of entries) {
    if (entry.raw) { parts.push(entry.raw); continue; }
    const data = Buffer.from(entry.data ?? '');
    parts.push(header({ ...entry, size: entry.size ?? data.length }), padded(data));
  }
  if (end) parts.push(Buffer.alloc(BLOCK * 2));
  return Buffer.concat(parts);
}

// The body of a pax extended header: "<length> key=value\n" records.
function pax(records) {
  return Buffer.concat(Object.entries(records).map(([key, value]) => {
    const body = Buffer.concat([Buffer.from(' ' + key + '='), Buffer.from(value), Buffer.from('\n')]);
    let length = body.length + 1;
    while (String(length).length + body.length !== length) length = String(length).length + body.length;
    return Buffer.concat([Buffer.from(String(length)), body]);
  }));
}

const gzip = data => zlib.gzipSync(data, { level: 9 });
const sha256 = data => createHash('sha256').update(data).digest('hex');

// Splits a long path into the ustar prefix and name fields.
function split(name) {
  if (Buffer.byteLength(name) <= 100) return { name };
  for (let at = name.indexOf('/'); at >= 0; at = name.indexOf('/', at + 1)) {
    const prefix = name.slice(0, at), rest = name.slice(at + 1);
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(rest) <= 100 && rest) return { prefix, name: rest };
  }
  throw Error('Path too long for a test package: ' + name);
}

// files: { 'relative/path': string | Buffer }. Parent directories are added once,
// before their first file, the way an ordinary archiver writes them.
function pack(files) {
  const entries = [], made = new Set();
  for (const [file, content] of Object.entries(files)) {
    const parts = file.split('/');
    for (let depth = 1; depth < parts.length; depth += 1) {
      const folder = parts.slice(0, depth).join('/');
      if (made.has(folder)) continue;
      made.add(folder);
      entries.push({ ...split(folder + '/'), type: '5', mode: 0o755 });
    }
    entries.push({ ...split(file), data: content });
  }
  return gzip(tar(entries));
}

module.exports = { pack, tar, header, pax, gzip, sha256 };
