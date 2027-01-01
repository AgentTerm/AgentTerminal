#!/usr/bin/env node
// Builds index.json (specification, section 4.2) from the entry files under plugins/.
// Usage: node scripts/build-index.mjs [--plugins plugins] [--output public] [--previous <file or https URL>]
// One plugin that fails never breaks the index: its previous record is kept, and status.json and the summary say why.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArguments } from '../tools/validate.mjs';
import { PACKAGE, inspect, readEntries } from './lib.mjs';

// A previous record is reused only if it still points at the repository it is listed under.
function reusable(record, id) {
  return record && typeof record === 'object' && typeof record.id === 'string' && record.id.toLowerCase() === id.toLowerCase() &&
    record.latest && typeof record.latest.url === 'string' &&
    record.latest.url.toLowerCase().startsWith(`https://github.com/${id.toLowerCase()}/releases/download/`) && record.latest.url.endsWith('/' + PACKAGE);
}

// entries: from readEntries. previous: the last published index, or null. Returns { index, status }.
export async function build({ entries, previous, fetch, token, now = new Date() }) {
  const before = new Map();
  for (const record of Array.isArray(previous?.plugins) ? previous.plugins : []) {
    if (record && typeof record.id === 'string') before.set(record.id.toLowerCase(), record);
  }
  const plugins = [], status = [], seen = new Set();
  for (const item of entries) {
    const key = item.id.toLowerCase();
    if (seen.has(key)) { status.push({ id: item.id, file: item.name, state: 'skipped', error: 'listed twice' }); continue; }
    seen.add(key);
    let error = item.errors.length ? `entry file: ${item.errors.join('; ')}` : '';
    if (!error) {
      try {
        const { record } = await inspect(item.entry, { fetch, token });
        plugins.push(record);
        status.push({ id: item.id, file: item.name, state: 'ok', version: record.latest.version });
        continue;
      } catch (failure) { error = failure.message; }
    }
    const old = before.get(key);
    if (reusable(old, item.id)) {
      // The tier follows the entry file when that file is usable; everything else stays as it was published.
      plugins.push(item.entry ? { ...old, tier: item.entry.tier } : old);
      status.push({ id: item.id, file: item.name, state: 'kept', version: old.latest.version, error });
    } else status.push({ id: item.id, file: item.name, state: 'skipped', error });
  }
  plugins.sort((a, b) => (a.id.toLowerCase() < b.id.toLowerCase() ? -1 : 1));
  const generated = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  return { index: { schema: 1, generated, plugins }, status: { generated, plugins: status } };
}

// Text from a manifest or an error is shown as code so it cannot become markup.
const code = text => '`' + String(text).replace(/[`\r\n|]/g, ' ').slice(0, 400) + '`';
export function summary(status) {
  const count = state => status.plugins.filter(item => item.state === state).length;
  const lines = ['## Plugin index', '',
    `${count('ok')} up to date, ${count('kept')} kept from the previous index, ${count('skipped')} left out.`, ''];
  const trouble = status.plugins.filter(item => item.state !== 'ok');
  if (trouble.length) {
    lines.push('| Plugin | Result | Reason |', '| --- | --- | --- |');
    for (const item of trouble) {
      lines.push(`| ${code(item.id)} | ${item.state === 'kept' ? `kept at ${code(item.version)}` : 'left out'} | ${code(item.error)} |`);
    }
  }
  return lines.join('\n') + '\n';
}

async function loadPrevious(source, fetch) {
  if (!source) return null;
  try {
    if (/^https:\/\//.test(source)) {
      const response = await fetch(source, { headers: { 'user-agent': 'agentterm-plugin-index' } });
      return response.ok ? await response.json() : null;
    }
    return JSON.parse(fs.readFileSync(source, 'utf8'));
  } catch { return null; }
}

async function main(argv) {
  const { options } = parseArguments(argv, ['plugins', 'output', 'previous']);
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const output = path.resolve(options.output || 'public');
  const entries = readEntries(path.resolve(options.plugins || path.join(root, 'plugins')), process.env.GITHUB_REPOSITORY_OWNER);
  const previous = await loadPrevious(options.previous, fetch);
  if (options.previous && !previous) console.warn(`No previous index at ${options.previous}. Plugins that fail this time are left out.`);
  const { index, status } = await build({ entries, previous, fetch, token: process.env.GITHUB_TOKEN });
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  fs.writeFileSync(path.join(output, 'status.json'), JSON.stringify(status, null, 2) + '\n');
  const text = summary(status);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  console.log(text);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(error); process.exitCode = 1; });
}
