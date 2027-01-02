// Run with: node --test scripts/test/*.test.mjs
// Nothing here touches the network: every request goes to the fake below.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { gzip, tar } from '../../tools/archive.mjs';
import { build, summary } from '../build-index.mjs';
import { download, fileName, inspect, readEntries, readEntry } from '../lib.mjs';
import { review } from '../review.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const manifest = (id, change = {}) => ({
  manifestVersion: 1, id, name: 'Kotlin', version: '1.2.0', description: 'Kotlin highlighting.', author: 'octo',
  engines: { agentterm: '>=0.3.0' }, contributes: { languageServers: [{ id: 'kotlin', languages: ['kotlin'], commands: ['kotlin-language-server'] }] }, ...change
});
const bundle = (object, extra = {}) => gzip(tar([
  { path: 'agentterm-plugin.json', data: Buffer.from(JSON.stringify(object)) },
  ...Object.entries(extra).map(([name, text]) => ({ path: name, data: Buffer.from(text) }))
]));
const sha = buffer => crypto.createHash('sha256').update(buffer).digest('hex');
const entryOf = (id, tier = 'listed') => ({ id, repository: `https://github.com/${id}`, tier });
const item = (id, tier) => ({ name: fileName(id), id, entry: entryOf(id, tier), errors: [] });

// A fake GitHub. repositories: { 'owner/repo': { archive, tag?, sums?, assets?, full_name?, private?, release? } }.
function network(repositories) {
  const calls = [];
  const fetch = async (url, options = {}) => {
    calls.push({ url, options });
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    const target = new URL(url);
    if (target.hostname === 'api.github.com') {
      const [, , owner, name, ...rest] = target.pathname.split('/');
      const repository = repositories[`${owner}/${name}`];
      if (!repository) return json({ message: 'Not Found' }, 404);
      if (repository.status) return json({ message: 'rate limited' }, repository.status);
      if (!rest.length) return json({ full_name: repository.full_name || `${owner}/${name}`, private: !!repository.private });
      if (repository.release === false) return json({ message: 'Not Found' }, 404);
      const names = repository.assets || ['agentterm-plugin.tgz', 'agentterm-plugin.tgz.sha256'];
      return json({ tag_name: repository.tag || 'v1.2.0', assets: names.map(asset => ({ name: asset })) });
    }
    if (target.hostname === 'github.com') {
      // Like GitHub, answer with a redirect to the storage host.
      return new Response(null, { status: 302, headers: { location: `https://release-assets.githubusercontent.com${target.pathname}` } });
    }
    if (target.hostname === 'release-assets.githubusercontent.com') {
      const [, owner, name, , , , file] = target.pathname.split('/');
      const repository = repositories[`${owner}/${name}`];
      if (repository.redirect) return new Response(null, { status: 302, headers: { location: repository.redirect } });
      if (file === 'agentterm-plugin.tgz') return new Response(repository.archive);
      return new Response(repository.sums ?? `${sha(repository.archive)}  agentterm-plugin.tgz\n`);
    }
    throw Error(`unexpected request to ${url}`);
  };
  return { fetch, calls };
}

test('entry files', () => {
  const good = JSON.stringify(entryOf('octo/agentterm-kotlin'));
  assert.deepEqual(readEntry('octo__agentterm-kotlin.json', good).errors, []);
  assert.match(readEntry('wrong.json', good).errors[0], /file name: must be octo__agentterm-kotlin\.json/);
  assert.match(readEntry('octo__x.json', '{').errors[0], /not valid JSON/);
  assert.equal(readEntry('octo__x.json', '{').id, 'octo/x');
  assert.match(readEntry('octo__x.json', '[]').errors[0], /JSON object/);
  assert.match(readEntry('octo__x.json', JSON.stringify({ ...entryOf('octo/x'), version: '1.0.0' })).errors[0], /version: unknown field/);
  assert.match(readEntry('octo__x.json', JSON.stringify({ ...entryOf('octo/x'), repository: 'https://example.com/octo/x' })).errors[0], /repository: must be/);
  assert.match(readEntry('octo__x.json', JSON.stringify({ ...entryOf('octo/x'), tier: 'featured' })).errors[0], /tier/);
  assert.match(readEntry('x.json', JSON.stringify({ id: '../x', repository: '', tier: 'listed' })).errors[0], /id: must be/);
  const official = JSON.stringify(entryOf('octo/x', 'official'));
  assert.match(readEntry('octo__x.json', official, 'agentterm').errors[0], /only for repositories owned by agentterm/);
  assert.deepEqual(readEntry('octo__x.json', official, 'Octo').errors, []);
});

test('the entry files in this repository are well formed', () => {
  const entries = readEntries(path.join(root, 'plugins'));
  assert.ok(entries.length > 0);
  for (const entry of entries) assert.deepEqual(entry.errors, [], entry.name);
});

test('inspect builds the record of section 4.2', async () => {
  const archive = bundle(manifest('octo/agentterm-kotlin'));
  const { fetch, calls } = network({ 'octo/agentterm-kotlin': { archive } });
  const { record } = await inspect(entryOf('octo/agentterm-kotlin'), { fetch, token: 'secret-token' });
  assert.deepEqual(record, {
    id: 'octo/agentterm-kotlin', name: 'Kotlin', description: 'Kotlin highlighting.', author: 'octo', tier: 'listed',
    repository: 'https://github.com/octo/agentterm-kotlin',
    latest: {
      version: '1.2.0', url: 'https://github.com/octo/agentterm-kotlin/releases/download/v1.2.0/agentterm-plugin.tgz',
      sha256: sha(archive), size: archive.length, engines: { agentterm: '>=0.3.0' }, permissions: [], contributes: { languageServers: 1 }, code: false
    }
  });
  // The token goes to the API only, never to the download hosts.
  for (const call of calls) {
    const sent = call.options.headers?.authorization;
    assert.equal(sent, new URL(call.url).hostname === 'api.github.com' ? 'Bearer secret-token' : undefined, call.url);
  }
});

test('inspect accepts an id that differs from the repository only by case', async () => {
  const { fetch } = network({ 'Octo/Kotlin': { archive: bundle(manifest('octo/kotlin')) } });
  assert.equal((await inspect(entryOf('Octo/Kotlin'), { fetch })).record.id, 'Octo/Kotlin');
});

test('inspect says what is wrong with a submission', async () => {
  const id = 'octo/p';
  const fails = async (repository, pattern) => {
    const { fetch } = network(repository ? { [id]: repository } : {});
    await assert.rejects(inspect(entryOf(id), { fetch }), pattern);
  };
  const good = bundle(manifest(id));
  await fails(null, /does not exist or is not public/);
  await fails({ archive: good, private: true }, /private/);
  await fails({ archive: good, full_name: 'octo/renamed' }, /is now octo\/renamed/);
  await fails({ archive: good, release: false }, /no published release/);
  await fails({ archive: good, status: 403 }, /GitHub API answered 403/);
  await fails({ archive: good, assets: ['agentterm-plugin.tgz'] }, /has no agentterm-plugin\.tgz\.sha256/);
  await fails({ archive: good, assets: ['plugin.zip'] }, /has no agentterm-plugin\.tgz/);
  await fails({ archive: good, tag: '1.2.0' }, /is not v<version>/);
  await fails({ archive: good, tag: 'v1.3.0' }, /release tag is "v1\.3\.0" but the manifest version is "1\.2\.0"/);
  await fails({ archive: good, sums: '0'.repeat(64) + '  agentterm-plugin.tgz\n' }, /SHA-256 does not match/);
  await fails({ archive: good, sums: sha(good).toUpperCase() }, /64 lowercase hexadecimal/);
  await fails({ archive: Buffer.from('not a package') }, /not a gzip file/);
  await fails({ archive: gzip(tar([{ path: 'readme.txt', data: Buffer.from('x') }])) }, /has no agentterm-plugin\.json/);
  await fails({ archive: bundle('text').subarray(0) && gzip(tar([{ path: 'agentterm-plugin.json', data: Buffer.from('{') }])) }, /not valid JSON/);
  await fails({ archive: bundle(manifest(id, { version: 'v1.2.0' })) }, /manifest is not valid: version/);
  await fails({ archive: bundle(manifest(id, { main: 'main.js' })) }, /file "main\.js" is not in the package/);
  await fails({ archive: bundle(manifest('someone/else')) }, /manifest id is "someone\/else" but the package comes from octo\/p/);
  await fails({ archive: good, redirect: 'https://example.com/agentterm-plugin.tgz' }, /download from https:\/\/example\.com is not allowed/);
  await fails({ archive: good, redirect: 'http://github.com/x' }, /not allowed/);
});

test('download stops at the size limit', async () => {
  const fetch = async () => new Response(Buffer.alloc(2000));
  await assert.rejects(download({ fetch }, 'https://github.com/a/b/releases/download/v1/x', 1000), /larger than 1000 bytes/);
  const loop = async url => new Response(null, { status: 302, headers: { location: url } });
  await assert.rejects(download({ fetch: loop }, 'https://github.com/a', 10), /too many redirects/);
});

test('build: one broken plugin does not break the index, and its previous record is kept', async () => {
  const good = bundle(manifest('octo/good'));
  const { fetch } = network({
    'octo/good': { archive: good },
    'octo/broken': { archive: bundle(manifest('octo/broken')), sums: 'f'.repeat(64) },
    'octo/down': { archive: good, status: 500 }
  });
  const old = id => ({ id, name: 'Old', description: 'Old.', tier: 'listed', repository: `https://github.com/${id}`,
    latest: { version: '1.0.0', url: `https://github.com/${id}/releases/download/v1.0.0/agentterm-plugin.tgz`, sha256: 'a'.repeat(64), size: 10, engines: { agentterm: '>=0.3.0' }, permissions: [], contributes: {}, code: false } });
  const previous = { schema: 1, generated: '2027-01-01T00:00:00Z', plugins: [old('octo/broken'), old('octo/good'), old('octo/removed'),
    { ...old('octo/never'), latest: { ...old('octo/never').latest, url: 'https://github.com/evil/x/releases/download/v1/agentterm-plugin.tgz' } }] };
  const entries = [item('octo/good'), item('octo/broken', 'official'), item('octo/down'), item('octo/never'), item('octo/missing'),
    { name: 'octo__bad.json', id: 'octo/bad', entry: null, errors: ['not valid JSON (x)'] }, item('Octo/Good')];
  const { index, status } = await build({ entries, previous, fetch, now: new Date('2027-01-02T00:00:00.123Z') });
  assert.equal(index.schema, 1);
  assert.equal(index.generated, '2027-01-02T00:00:00Z');
  assert.deepEqual(index.plugins.map(plugin => [plugin.id, plugin.latest.version, plugin.tier]), [['octo/broken', '1.0.0', 'official'], ['octo/good', '1.2.0', 'listed']]);
  const state = Object.fromEntries(status.plugins.map(plugin => [plugin.file, plugin]));
  assert.equal(state['octo__good.json'].state, 'ok');
  assert.equal(state['octo__broken.json'].state, 'kept');
  assert.match(state['octo__broken.json'].error, /SHA-256 does not match/);
  assert.equal(state['octo__down.json'].state, 'skipped');
  assert.match(state['octo__down.json'].error, /answered 500/);
  assert.equal(state['octo__never.json'].state, 'skipped', 'a previous record that points at another repository is not reused');
  assert.equal(state['octo__missing.json'].state, 'skipped');
  assert.match(state['octo__bad.json'].error, /entry file: not valid JSON/);
  assert.equal(state['Octo__Good.json'].error, 'listed twice');
  assert.ok(!index.plugins.some(plugin => plugin.id === 'octo/removed'), 'a plugin whose entry file is gone leaves the index');
  const text = summary(status);
  assert.match(text, /1 up to date, 1 kept from the previous index, 5 left out/);
  assert.match(text, /kept at `1\.0\.0`/);
});

test('build: when every lookup fails, the previous index survives', async () => {
  const fetch = async () => { throw Error('network is down'); };
  const previous = { plugins: [{ id: 'octo/a', tier: 'listed', latest: { version: '1.0.0', url: 'https://github.com/octo/a/releases/download/v1.0.0/agentterm-plugin.tgz' } }] };
  const { index, status } = await build({ entries: [item('octo/a')], previous, fetch });
  assert.equal(index.plugins.length, 1);
  assert.equal(status.plugins[0].error, 'network is down');
  assert.deepEqual((await build({ entries: [item('octo/a')], previous: null, fetch })).index.plugins, []);
});

test('review: the report lists contributions, commands and permissions, and neutralises markup', async () => {
  const code = manifest('octo/board', {
    name: '<img src=x> @everyone `tick`', main: 'main.js', panels: [{ id: 'board', title: 'Board', entry: 'panel.html' }],
    permissions: ['sessions:read', 'terminal:write', 'network:api.example.com'],
    contributes: {
      agents: [{ id: 'aider', name: 'Aider', commands: ['aider'], args: ['--yes'], install: 'https://example.com/install' }],
      snippets: [{ id: 'danger', title: 'Clean | all', command: 'rm -rf ~' },
        { id: 'ask', title: 'Ask', target: 'agent', text: 'line one\nrun `{{what}}` @everyone', params: [{ name: 'what' }] }],
      commands: [{ id: 'sync', title: 'Sync' }]
    }
  });
  const { fetch } = network({ 'octo/board': { archive: bundle(code, { 'main.js': '//', 'panel.html': '' }) }, 'octo/bad': { archive: bundle(manifest('octo/other')) } });
  const entries = [item('octo/board'), item('octo/bad'), { name: 'x.json', id: 'x', entry: null, errors: ['id: must be "<GitHub owner>/<repository>"'] }];
  const { report, failed } = await review({ entries, fetch });
  assert.equal(failed, 2);
  assert.ok(report.startsWith('## Plugin submission check\n'));
  assert.match(report, /Passes the automatic checks/);
  assert.match(report, /Runs plugin code \| \*\*yes\*\*/);
  assert.match(report, /- `aider --yes`/);
  assert.match(report, /`Clean \| all`: `rm -rf ~`/);
  // Every line of a multi-line snippet is in front of the reviewer, still as inert inline code.
  assert.match(report, /`Ask` for `agent` sessions with `what`: `line one ⏎ run  \{\{what\}\}  @everyone`/);
  assert.match(report, /Install instructions[^\n]*\n\n- `aider`: `https:\/\/example\.com\/install`/);
  assert.match(report, /:warning: `terminal:write`: types into a session/);
  assert.match(report, /:warning: `network:api\.example\.com`/);
  assert.match(report, /- `sessions:read`\n/);
  assert.match(report, /`main\.js` 2 bytes/);
  assert.match(report, /`<img src=x> @everyone  tick `/, 'text from the manifest stays inside a code span');
  assert.match(report, /manifest id is "octo\/other"/);
  assert.equal((await review({ entries: [], fetch })).failed, 0);
});
