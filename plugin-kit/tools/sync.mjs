#!/usr/bin/env node
// plugin-kit keeps one source for files that several future repositories carry a copy of.
// node sync.mjs          copies the sources over the copies
// node sync.mjs --check  exits 1 when a copy differs (used by the tests)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const examples = fs.readdirSync(path.join(kit, 'examples')).filter(name => fs.statSync(path.join(kit, 'examples', name)).isDirectory());
const tools = ['validate.mjs', 'pack.mjs', 'archive.mjs'];
const pairs = [];
for (const target of ['template', 'registry', ...examples.map(name => `examples/${name}`)]) {
  for (const file of tools) pairs.push([`tools/${file}`, `${target}/tools/${file}`]);
}
for (const file of fs.readdirSync(path.join(kit, 'schema'))) pairs.push([`schema/${file}`, `registry/schema/${file}`]);
for (const name of examples) {
  for (const file of ['LICENSE', '.gitignore', '.github/workflows/check.yml', '.github/workflows/release.yml']) {
    pairs.push([`template/${file}`, `examples/${name}/${file}`]);
  }
}

const check = process.argv.includes('--check');
let different = 0;
for (const [from, to] of pairs) {
  const source = fs.readFileSync(path.join(kit, from));
  const target = path.join(kit, to);
  const same = fs.existsSync(target) && fs.readFileSync(target).equals(source);
  if (same) continue;
  different += 1;
  if (check) { console.error(`${to} differs from ${from}`); continue; }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, source);
  console.log(`${from} -> ${to}`);
}
if (check && different) { console.error('Run: node plugin-kit/tools/sync.mjs'); process.exitCode = 1; }
else console.log(check ? `${pairs.length} copies are up to date.` : `${different} file(s) updated, ${pairs.length - different} already up to date.`);
