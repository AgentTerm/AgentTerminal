'use strict';
// What a plugin's page shows beyond its manifest: the repository's README and how often its
// package was downloaded. Both come from GitHub's public API, without credentials, and only when
// the user opens the page. Everything returned is untrusted text and a number.
const { ID } = require('./manifest.cjs');
const { PACKAGE_NAME } = require('./config.cjs');

const README_BYTES = 200 * 1024, RELEASES_BYTES = 2 * 1024 * 1024, LIFE = 15 * 60 * 1000;
const HEADERS = { 'User-Agent': 'AgentTerm', 'X-GitHub-Api-Version': '2022-11-28' };

class Details {
  constructor({ fetch: fetcher = globalThis.fetch, timeout = 15000, now = Date.now } = {}) {
    Object.assign(this, { fetch: fetcher, timeout, now, cache: new Map() });
  }
  // Resolves with the response body as text, null for 404, and throws with a readable message otherwise.
  async read(url, accept, limit) {
    const control = new AbortController(), timer = setTimeout(() => control.abort(), this.timeout);
    try {
      const reply = await this.fetch(url, { headers: { ...HEADERS, Accept: accept }, redirect: 'follow', signal: control.signal });
      // A renamed repository redirects; it has to stay on GitHub's API.
      if (reply.url && new URL(reply.url).hostname !== 'api.github.com') throw Error('GitHub 返回了意外的地址。');
      if (reply.status === 404) return null;
      if (reply.status === 403 || reply.status === 429) throw Error('已达到 GitHub 对匿名访问的频率上限，请过一会儿再试。');
      if (reply.status !== 200) throw Error('GitHub 返回了 ' + reply.status + '。');
      const parts = [];
      let size = 0;
      for await (const chunk of reply.body) {
        size += chunk.length;
        parts.push(chunk);
        // Enough: the rest of a longer answer is not downloaded.
        if (size > limit) { control.abort(); break; }
      }
      return new TextDecoder('utf-8').decode(Buffer.concat(parts).subarray(0, limit));
    } catch (error) {
      if (error.name === 'AbortError') throw Error('连接 GitHub 超时。');
      if (/[\u4e00-\u9fff]/.test(error.message)) throw error;
      throw Error('无法连接 GitHub。');
    } finally { clearTimeout(timer); }
  }
  // { readme: string|null, downloads: number|null, releases: number|null }
  async get(id) {
    if (typeof id !== 'string' || !ID.test(id)) throw Error('无效的插件标识。');
    const name = id.toLowerCase(), cached = this.cache.get(name);
    if (cached && this.now() - cached.at < LIFE) return cached.value;
    const base = 'https://api.github.com/repos/' + id;
    const [readme, releases] = await Promise.allSettled([
      this.read(base + '/readme', 'application/vnd.github.raw+json', README_BYTES),
      this.read(base + '/releases?per_page=100', 'application/vnd.github+json', RELEASES_BYTES)]);
    // Nothing at all is an error; one of the two is still worth showing.
    if (readme.status === 'rejected' && releases.status === 'rejected') throw readme.reason;
    const value = { readme: readme.status === 'fulfilled' ? readme.value : null, downloads: null, releases: null };
    if (releases.status === 'fulfilled' && releases.value) {
      try {
        const list = JSON.parse(releases.value);
        if (Array.isArray(list)) {
          let total = 0, count = 0;
          for (const release of list) {
            const asset = Array.isArray(release?.assets) ? release.assets.find(item => item?.name === PACKAGE_NAME) : null;
            if (!asset) continue;
            count += 1;
            if (Number.isSafeInteger(asset.download_count) && asset.download_count > 0) total += asset.download_count;
          }
          value.downloads = total; value.releases = count;
        }
      } catch {}
    }
    this.cache.set(name, { at: this.now(), value });
    if (this.cache.size > 200) this.cache.delete(this.cache.keys().next().value);
    return value;
  }
}
// The address that opens Google Translate with a README filled in, translated into `target`.
// Markdown noise is removed first; the text is cut so that the address stays a size browsers accept.
// Returns { url, cut } where cut says whether the README did not fit.
function translation(readme, target = 'zh-CN', limit = 6000) {
  const text = String(readme || '').replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, '').replace(/<\/?[A-Za-z][^<>]{0,300}>/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\((?:[^()\s]|\([^()\s]*\))+\)/g, '$1')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) return null;
  let kept = text, encoded = encodeURIComponent(kept);
  while (encoded.length > limit) {
    // Back to the end of a paragraph or a line when there is one nearby.
    kept = kept.slice(0, Math.floor(kept.length * Math.min(0.95, limit / encoded.length)));
    // Never half of a character that takes two code units.
    if (/[\ud800-\udbff]$/.test(kept)) kept = kept.slice(0, -1);
    const at = Math.max(kept.lastIndexOf('\n\n'), kept.lastIndexOf('\n'));
    if (at > kept.length * 0.6) kept = kept.slice(0, at);
    encoded = encodeURIComponent(kept.trimEnd());
  }
  return { url: 'https://translate.google.com/?sl=auto&tl=' + encodeURIComponent(target) + '&op=translate&text=' + encoded, cut: kept.length < text.length };
}
module.exports = { Details, translation };
