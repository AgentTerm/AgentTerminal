// Shared by build-index.mjs and review.mjs: read the entry files under plugins/, and inspect the latest release of a plugin.
// The network is reached only through the fetch function passed in, so the tests run without it.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { untar } from '../tools/archive.mjs';
import { LIMITS, MANIFEST, summarize, validateManifest, validateReferences } from '../tools/validate.mjs';

export const PACKAGE = 'agentterm-plugin.tgz';
export const TIERS = ['official', 'listed'];
const ID = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
const API = 'https://api.github.com';
// Hosts a release download may be served from (specification, section 4.3).
const DOWNLOAD_HOSTS = ['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'];

export const fileName = id => id.replace('/', '__') + '.json';

// One entry file: { id, repository, tier }. Returns { id, entry, errors }; id falls back to the file name when the content is unusable.
export function readEntry(name, text, owner) {
  const errors = [];
  const guess = name.replace(/\.json$/, '').replace('__', '/');
  let entry = null;
  try { entry = JSON.parse(text); } catch (error) { return { id: guess, entry: null, errors: [`not valid JSON (${error.message})`] }; }
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return { id: guess, entry: null, errors: ['must be a JSON object'] };
  for (const key of Object.keys(entry)) if (!['id', 'repository', 'tier'].includes(key)) errors.push(`${key}: unknown field`);
  if (typeof entry.id !== 'string' || !ID.test(entry.id)) return { id: guess, entry: null, errors: [...errors, 'id: must be "<GitHub owner>/<repository>"'] };
  if (name !== fileName(entry.id)) errors.push(`file name: must be ${fileName(entry.id)}`);
  if (entry.repository !== `https://github.com/${entry.id}`) errors.push(`repository: must be https://github.com/${entry.id}`);
  if (!TIERS.includes(entry.tier)) errors.push('tier: must be "official" or "listed"');
  if (entry.tier === 'official' && owner && entry.id.split('/')[0].toLowerCase() !== owner.toLowerCase()) {
    errors.push(`tier: "official" is only for repositories owned by ${owner}`);
  }
  return { id: entry.id, entry: errors.length ? null : entry, errors };
}

export function readEntries(directory, owner) {
  return fs.readdirSync(directory).filter(name => name.endsWith('.json')).sort()
    .map(name => ({ name, ...readEntry(name, fs.readFileSync(path.join(directory, name), 'utf8'), owner) }));
}

async function api(context, route) {
  const headers = { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'agentterm-plugin-index' };
  if (context.token) headers.authorization = `Bearer ${context.token}`;
  const response = await context.fetch(API + route, { headers });
  if (response.status === 404) return null;
  if (!response.ok) throw Error(`GitHub API answered ${response.status} for ${route}`);
  return response.json();
}

// Follows redirects by hand so every hop can be checked, and stops reading once the limit is passed. No token is sent.
export async function download(context, url, limit) {
  for (let hop = 0; hop < 6; hop += 1) {
    const target = new URL(url);
    if (target.protocol !== 'https:' || !DOWNLOAD_HOSTS.includes(target.hostname)) throw Error(`download from ${target.protocol}//${target.hostname} is not allowed`);
    const response = await context.fetch(url, { redirect: 'manual', headers: { 'user-agent': 'agentterm-plugin-index' } });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const next = response.headers.get('location');
      if (!next) throw Error('redirect without a location');
      url = new URL(next, url).href;
      continue;
    }
    if (!response.ok) throw Error(`download answered ${response.status}`);
    if (Number(response.headers.get('content-length')) > limit) throw Error(`download is larger than ${limit} bytes`);
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      if ((size += chunk.length) > limit) throw Error(`download is larger than ${limit} bytes`);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  throw Error('too many redirects');
}

// Checks the latest release of one plugin the way the application will (sections 4.1 and 4.3, steps 1 to 4).
// context: { fetch, token }. Returns { record, manifest, files } or throws an Error that says what is wrong.
export async function inspect(entry, context) {
  const repository = await api(context, `/repos/${entry.id}`);
  if (!repository) throw Error('the repository does not exist or is not public');
  if (repository.private) throw Error('the repository is private');
  if (String(repository.full_name).toLowerCase() !== entry.id.toLowerCase()) throw Error(`the repository is now ${repository.full_name}; the plugin id must follow it`);
  const release = await api(context, `/repos/${entry.id}/releases/latest`);
  if (!release) throw Error('the repository has no published release (drafts and pre-releases do not count)');
  const tag = String(release.tag_name);
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const names = assets.map(asset => asset.name);
  for (const name of [PACKAGE, PACKAGE + '.sha256']) if (!names.includes(name)) throw Error(`release ${tag} has no ${name}`);
  if (!/^v[0-9A-Za-z.-]+$/.test(tag)) throw Error(`release tag "${tag}" is not v<version>`);

  const base = `https://github.com/${entry.id}/releases/download/${tag}/`;
  const archive = await download(context, base + PACKAGE, LIMITS.packed);
  const sums = (await download(context, base + PACKAGE + '.sha256', 1024)).toString('utf8');
  const expected = /^([0-9a-f]{64})(?:\s|$)/.exec(sums)?.[1];
  if (!expected) throw Error(`${PACKAGE}.sha256 does not start with 64 lowercase hexadecimal digits`);
  const sha256 = crypto.createHash('sha256').update(archive).digest('hex');
  if (sha256 !== expected) throw Error(`SHA-256 does not match: the package is ${sha256}, the .sha256 file says ${expected}`);

  const { files } = untar(archive);
  const source = files.get(MANIFEST);
  if (!source) throw Error(`the package has no ${MANIFEST} at its root`);
  if (source.length > LIMITS.manifest) throw Error(`${MANIFEST} is larger than 256 KiB`);
  let manifest;
  try { manifest = JSON.parse(source.toString('utf8')); } catch (error) { throw Error(`${MANIFEST} is not valid JSON (${error.message})`); }
  const problems = [...validateManifest(manifest), ...validateReferences(manifest, file => files.has(file))];
  if (problems.length) throw Error(`the manifest is not valid: ${problems.join('; ')}`);
  if (manifest.id.toLowerCase() !== entry.id.toLowerCase()) throw Error(`the manifest id is "${manifest.id}" but the package comes from ${entry.id}`);
  if (tag !== 'v' + manifest.version) throw Error(`the release tag is "${tag}" but the manifest version is "${manifest.version}"`);

  const summary = summarize(manifest);
  const record = { id: entry.id, name: manifest.name, description: manifest.description };
  if (manifest.author) record.author = manifest.author;
  Object.assign(record, {
    tier: entry.tier, repository: entry.repository,
    latest: {
      version: manifest.version, url: base + PACKAGE, sha256, size: archive.length,
      engines: { agentterm: manifest.engines.agentterm }, permissions: summary.permissions, contributes: summary.contributes, code: summary.code
    }
  });
  return { record, manifest, summary, files };
}
