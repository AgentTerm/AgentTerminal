'use strict';
// Safe extraction of a plugin package (gzip-compressed tar). See Docs/Plugins.md 4.1.
// The package is untrusted: everything is checked before a byte reaches the disk, and
// decompression is streamed so a small download cannot expand without bound.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const MiB = 1024 * 1024;
const DEFAULTS = Object.freeze({ archive: 20 * MiB, unpacked: 64 * MiB, entries: 2000, file: 16 * MiB });
const BLOCK = 512;
// Extended headers carry names, not content; real archivers stay far below these.
const PAX_LIMIT = 256 * 1024;
const LONG_NAME_LIMIT = 4096;
const PATH_LIMIT = 1024;
const SEGMENT_LIMIT = 255;
const DEPTH_LIMIT = 32;
// Archivers pad the end with zero blocks; anything beyond this is not padding.
const TRAILER_LIMIT = MiB;
// Each entry may be preceded by a pax header and a GNU long-name header.
const HEADERS_PER_ENTRY = 3;
const ADVICE = '为安全起见已拒绝安装，请向插件作者反馈。';
// Names Windows cannot create or silently maps to devices.
const RESERVED = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i;

class ArchiveError extends Error {
  constructor(reason, message) {
    super(message + ADVICE);
    this.name = 'ArchiveError';
    this.code = 'PLUGIN_ARCHIVE';
    this.reason = reason;
  }
}
const fail = (reason, message) => new ArchiveError(reason, message);
// Entry names end up in a dialog; keep them short and printable.
const show = name => '「' + String(name).replace(/[\u0000-\u001f\u007f]/g, '?').slice(0, 80) + '」';

function until(block, start, length) {
  const field = block.subarray(start, start + length);
  const end = field.indexOf(0);
  return end < 0 ? field : field.subarray(0, end);
}

function octal(block, start, length, what) {
  // GNU tar stores large numbers in base 256 with the top bit set. Nothing this
  // small needs it, and accepting it would add a second way to express a size.
  if (block[start] & 0x80) throw fail('number', '插件包的' + what + '使用了不支持的编码。');
  const text = until(block, start, length).toString('latin1').trim();
  if (!/^[0-7]*$/.test(text)) throw fail('number', '插件包的' + what + '不是有效数字。');
  return text ? parseInt(text, 8) : 0;
}

function header(block) {
  let sum = 0;
  for (let i = 0; i < BLOCK; i += 1) sum += i >= 148 && i < 156 ? 32 : block[i];
  if (octal(block, 148, 8, '校验和') !== sum) throw fail('checksum', '插件包已损坏（文件头校验和不符）。');
  const magic = block.toString('latin1', 257, 263);
  if (magic !== 'ustar\0' && magic !== 'ustar ') throw fail('format', '插件包不是受支持的 tar 格式（需要 ustar）。');
  const name = until(block, 0, 100);
  // The GNU variant keeps timestamps where POSIX keeps the name prefix.
  const prefix = magic === 'ustar\0' ? until(block, 345, 155) : Buffer.alloc(0);
  return {
    type: block[156] === 0 ? '0' : String.fromCharCode(block[156]),
    size: octal(block, 124, 12, '文件大小'),
    name: prefix.length ? Buffer.concat([prefix, Buffer.from('/'), name]) : name,
  };
}

function pax(data) {
  const records = new Map();
  let at = 0;
  while (at < data.length) {
    const space = data.indexOf(0x20, at);
    const digits = space < 0 ? '' : data.toString('latin1', at, space);
    if (!/^[1-9][0-9]{0,8}$/.test(digits)) throw fail('pax', '插件包的扩展头格式不正确。');
    const length = Number(digits);
    const end = at + length;
    if (end > data.length || length < digits.length + 3 || data[end - 1] !== 0x0a) throw fail('pax', '插件包的扩展头格式不正确。');
    const record = data.subarray(space + 1, end - 1);
    const equals = record.indexOf(0x3d);
    if (equals <= 0) throw fail('pax', '插件包的扩展头格式不正确。');
    records.set(record.toString('latin1', 0, equals), record.subarray(equals + 1));
    at = end;
  }
  return records;
}

// Overrides in an extended header that would change what the next entry is.
function overrides(records, global) {
  for (const key of records.keys()) {
    if (key === 'linkpath') throw fail('link', '插件包里有链接。');
    // A size override is only needed above 8 GiB; honouring it here would let the
    // declared size and the checked size disagree.
    if (key === 'size') throw fail('pax', '插件包的扩展头改写了文件大小。');
    if (key.startsWith('GNU.sparse')) throw fail('type', '插件包里有稀疏文件。');
    if (key === 'path' && global) throw fail('pax', '插件包的全局扩展头改写了路径。');
  }
  const value = records.get('path');
  if (value && !value.length) throw fail('pax', '插件包的扩展头里路径为空。');
  return value || null;
}

// One spelling per file on file systems that ignore case or Unicode normalisation.
const fold = name => name.normalize('NFC').toLowerCase().normalize('NFC');

function segments(bytes, directory) {
  let name;
  try { name = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw fail('encoding', '插件包里有文件名不是 UTF-8 编码。'); }
  if (!name) throw fail('path', '插件包里有空的文件名。');
  if (name.includes('\0')) throw fail('null', '插件包里有文件名包含空字节。');
  if (name.includes('\\')) throw fail('backslash', '插件包里的路径 ' + show(name) + ' 含有反斜杠。');
  if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) throw fail('absolute', '插件包里有绝对路径 ' + show(name) + '。');
  if (Buffer.byteLength(name) > PATH_LIMIT) throw fail('long', '插件包里的路径 ' + show(name) + ' 太长。');
  if (/[\u0000-\u001f\u007f]/.test(name)) throw fail('name', '插件包里的路径 ' + show(name) + ' 含有控制字符。');
  let parts = name.split('/');
  if (parts[parts.length - 1] === '') {
    // Old archivers mark directories with a trailing slash on a file entry; the
    // two readings differ, so only a real directory entry may end in a slash.
    if (!directory) throw fail('path', '插件包里的文件路径 ' + show(name) + ' 以斜杠结尾。');
    while (parts.length && parts[parts.length - 1] === '') parts.pop();
  }
  // "tar -C dir ." prefixes every name with "./".
  while (parts.length && parts[0] === '.') parts = parts.slice(1);
  for (const part of parts) {
    if (part === '..') throw fail('traversal', '插件包里的路径 ' + show(name) + ' 含有「..」。');
    if (part === '' || part === '.') throw fail('path', '插件包里的路径 ' + show(name) + ' 不规范。');
    if (Buffer.byteLength(part) > SEGMENT_LIMIT) throw fail('long', '插件包里的路径 ' + show(name) + ' 太长。');
    if (/[<>:"|?*]/.test(part) || /[. ]$/.test(part) || RESERVED.test(part))
      throw fail('name', '插件包里的路径 ' + show(name) + ' 在部分系统上无法创建。');
  }
  if (parts.length > DEPTH_LIMIT) throw fail('deep', '插件包里的目录 ' + show(name) + ' 层级太深。');
  return parts;
}

class Reader {
  constructor(directory, limits) {
    this.directory = directory;
    this.limits = limits;
    this.state = 'header';
    this.block = Buffer.alloc(BLOCK);
    this.filled = 0;
    this.left = 0;      // content bytes still expected for the current entry
    this.padding = 0;   // bytes to skip up to the next block boundary
    this.zeros = 0;
    this.trailer = 0;
    this.headers = 0;
    this.count = 0;
    this.bytes = 0;
    this.seen = new Map();
    this.files = [];
    this.directories = [];
    this.long = null;
    this.extended = null;
    this.meta = null;
    this.fd = null;
  }

  push(chunk) {
    let at = 0;
    while (at < chunk.length) {
      if (this.state === 'end') {
        const rest = chunk.subarray(at);
        if (rest.some(byte => byte !== 0)) throw fail('trailing', '插件包在结束标记之后还有数据。');
        this.trailer += rest.length;
        if (this.trailer > TRAILER_LIMIT) throw fail('trailing', '插件包末尾的填充数据过多。');
        return;
      }
      if (this.state === 'header') {
        const take = Math.min(BLOCK - this.filled, chunk.length - at);
        chunk.copy(this.block, this.filled, at, at + take);
        this.filled += take;
        at += take;
        if (this.filled === BLOCK) { this.filled = 0; this.entry(); }
      } else if (this.state === 'body') {
        const take = Math.min(this.left, chunk.length - at);
        const part = chunk.subarray(at, at + take);
        if (this.meta) this.meta.parts.push(Buffer.from(part));
        else fs.writeSync(this.fd, part);
        this.left -= take;
        at += take;
        if (!this.left) this.finish();
      } else {
        const take = Math.min(this.padding, chunk.length - at);
        this.padding -= take;
        at += take;
        if (!this.padding) this.state = 'header';
      }
    }
  }

  entry() {
    if (this.block.every(byte => byte === 0)) {
      this.zeros += 1;
      if (this.zeros === 2) {
        if (this.long || this.extended) throw fail('pax', '插件包的扩展头后面没有对应的文件。');
        this.state = 'end';
      }
      return;
    }
    // A lone zero block followed by more entries is how archives get concatenated;
    // readers disagree on whether to continue, so it is not accepted.
    if (this.zeros) throw fail('format', '插件包的结束标记不完整。');
    this.headers += 1;
    if (this.headers > this.limits.entries * HEADERS_PER_ENTRY) throw this.tooMany();
    const { type, size, name } = header(this.block);
    if (type === 'x' || type === 'g' || type === 'L') {
      if (size > (type === 'L' ? LONG_NAME_LIMIT : PAX_LIMIT)) throw fail('pax', '插件包的扩展头过大。');
      this.account(size);
      this.meta = { type, parts: [] };
      this.begin(size);
      return;
    }
    const given = this.extended || this.long || name;
    this.extended = this.long = null;
    const label = show(given.toString('utf8'));
    if (type === '2') throw fail('symlink', '插件包里有符号链接 ' + label + '。');
    if (type === '1' || type === 'K') throw fail('hardlink', '插件包里有硬链接 ' + label + '。');
    if (type === '3' || type === '4') throw fail('device', '插件包里有设备文件 ' + label + '。');
    if (type === '6') throw fail('fifo', '插件包里有管道文件 ' + label + '。');
    if (type !== '0' && type !== '5') throw fail('type', '插件包里有不支持的条目类型 ' + label + '。');
    const parts = segments(given, type === '5');
    if (type === '5') {
      // Content after a directory header would shift every later header.
      if (size) throw fail('format', '插件包里的目录 ' + label + ' 带有内容。');
      if (parts.length) this.folder(parts, true);
      return;
    }
    if (!parts.length) throw fail('path', '插件包里有空的文件名。');
    if (size > this.limits.file) throw fail('file-size', '插件包里的文件 ' + label + ' 超过单个文件的大小上限。');
    this.account(size);
    this.folder(parts.slice(0, -1), false);
    const relative = parts.join('/');
    const key = fold(relative);
    const known = this.seen.get(key);
    if (known) throw known.name === relative
      ? fail('duplicate', '插件包里的路径 ' + label + ' 重复出现。')
      : fail('case', '插件包里的 ' + label + ' 与 ' + show(known.name) + ' 只有大小写不同，在部分系统上会互相覆盖。');
    this.add();
    this.seen.set(key, { name: relative, directory: false });
    // Exclusive creation: nothing in the package can make this write follow a link.
    this.fd = fs.openSync(path.join(this.directory, ...parts), 'wx', 0o644);
    // The process umask must not decide the final mode.
    fs.fchmodSync(this.fd, 0o644);
    this.files.push({ path: relative, size });
    if (size) this.begin(size); else this.finish();
  }

  begin(size) {
    this.left = size;
    this.padding = (BLOCK - (size % BLOCK)) % BLOCK;
    if (size) this.state = 'body'; else this.finish();
  }

  finish() {
    if (this.meta) {
      const { type, parts } = this.meta;
      const data = Buffer.concat(parts);
      this.meta = null;
      if (type === 'L') {
        const end = data.indexOf(0);
        const value = end < 0 ? data : data.subarray(0, end);
        // Bytes after the terminator would be a name some readers see and others do not.
        if (end >= 0 && data.subarray(end).some(byte => byte !== 0)) throw fail('null', '插件包里有文件名包含空字节。');
        if (!value.length) throw fail('pax', '插件包的长文件名为空。');
        this.long = value;
      } else {
        const value = overrides(pax(data), type === 'g');
        if (type === 'x' && value) this.extended = value;
      }
    } else if (this.fd !== null) {
      fs.closeSync(this.fd);
      this.fd = null;
    }
    this.state = this.padding ? 'padding' : 'header';
  }

  folder(parts, explicit) {
    for (let depth = 1; depth <= parts.length; depth += 1) {
      const relative = parts.slice(0, depth).join('/');
      const key = fold(relative);
      const known = this.seen.get(key);
      const last = explicit && depth === parts.length;
      if (known) {
        if (!known.directory) throw fail('duplicate', '插件包里的路径 ' + show(relative) + ' 既是文件又是目录。');
        if (known.name !== relative) throw fail('case', '插件包里的 ' + show(relative) + ' 与 ' + show(known.name) + ' 只有大小写不同，在部分系统上会互相覆盖。');
        if (last) {
          if (known.explicit) throw fail('duplicate', '插件包里的路径 ' + show(relative) + ' 重复出现。');
          known.explicit = true;
        }
        continue;
      }
      this.add();
      const target = path.join(this.directory, ...parts.slice(0, depth));
      fs.mkdirSync(target, { mode: 0o755 });
      fs.chmodSync(target, 0o755);
      this.seen.set(key, { name: relative, directory: true, explicit: last });
      this.directories.push(relative);
    }
  }

  add() {
    this.count += 1;
    if (this.count > this.limits.entries) throw this.tooMany();
  }

  account(size) {
    this.bytes += size;
    if (this.bytes > this.limits.unpacked) throw fail('unpacked', '插件包解压后超过大小上限。');
  }

  tooMany() { return fail('entries', '插件包里的条目超过 ' + this.limits.entries + ' 个。'); }

  end() {
    if (this.state !== 'end') throw fail('truncated', '插件包不完整，可能下载中断或打包出错。');
  }

  close() {
    if (this.fd === null) return;
    try { fs.closeSync(this.fd); } catch { /* the descriptor is gone either way */ }
    this.fd = null;
  }
}

function limitsFrom(given = {}) {
  const limits = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS)) {
    if (given[key] === undefined) continue;
    if (!Number.isSafeInteger(given[key]) || given[key] < 0) throw TypeError('limits.' + key + ' must be a non-negative integer');
    limits[key] = given[key];
  }
  return limits;
}

// Extracts a gzip-compressed tar into `directory`, which must be absent or empty.
// Resolves with { files: [{ path, size }], directories: [path], bytes }. On any
// failure everything written is removed and an ArchiveError is thrown.
async function extract(buffer, directory, limits) {
  if (!(buffer instanceof Uint8Array)) throw TypeError('buffer must be a Buffer');
  if (typeof directory !== 'string' || !path.isAbsolute(directory)) throw TypeError('directory must be an absolute path');
  const bounds = limitsFrom(limits);
  if (buffer.length > bounds.archive) throw fail('archive-size', '插件包超过下载大小上限。');
  if (buffer.length < 18 || buffer[0] !== 0x1f || buffer[1] !== 0x8b) throw fail('gzip', '插件包不是 gzip 压缩文件。');

  let created = false;
  let existing = null;
  try { existing = fs.lstatSync(directory); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (existing) {
    if (!existing.isDirectory() || fs.readdirSync(directory).length) throw Error('The extraction directory must be empty: ' + directory);
  } else {
    fs.mkdirSync(directory, { recursive: true, mode: 0o755 });
    created = true;
  }

  const reader = new Reader(directory, bounds);
  const gunzip = zlib.createGunzip();
  try {
    gunzip.end(buffer);
    // Leaving this loop early destroys the stream, so nothing more is inflated.
    try { for await (const chunk of gunzip) reader.push(chunk); }
    catch (error) {
      if (error instanceof ArchiveError) throw error;
      if (typeof error.code === 'string' && error.code.startsWith('Z_')) throw fail('gzip', '插件包的压缩数据已损坏。');
      throw error;
    }
    reader.end();
    return { files: reader.files, directories: reader.directories, bytes: reader.bytes };
  } catch (error) {
    reader.close();
    gunzip.destroy();
    if (created) fs.rmSync(directory, { recursive: true, force: true });
    else for (const name of fs.readdirSync(directory)) fs.rmSync(path.join(directory, name), { recursive: true, force: true });
    throw error;
  }
}

module.exports = { extract, ArchiveError, DEFAULTS };
