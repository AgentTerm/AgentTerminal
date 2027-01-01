// The README and download count of a plugin's repository, against a fake network.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Details, translation } = require('../electron/plugins/details.cjs');

const ID = 'Octo/board', BASE = 'https://api.github.com/repos/' + ID;
const reply = (body, status = 200, url) => { const r = new Response(body, { status }); if (url) Object.defineProperty(r, 'url', { value: url }); return r; };
const releases = JSON.stringify([
  { tag_name: 'v1.1.0', assets: [{ name: 'agentterm-plugin.tgz', download_count: 40 }, { name: 'agentterm-plugin.tgz.sha256', download_count: 900 }] },
  { tag_name: 'v1.0.0', assets: [{ name: 'agentterm-plugin.tgz', download_count: 2 }] },
  { tag_name: 'notes', assets: [{ name: 'other.zip', download_count: 7 }] }, { assets: 'x' }, null]);
function setup(routes) {
  const calls = [];
  const details = new Details({ fetch: async (url, init) => { calls.push({ url, init }); const route = routes[url]; if (!route) return reply('', 404); return route(); }, timeout: 200 });
  return { details, calls };
}

test('README and downloads are read once, without credentials, and cached', async () => {
  const t = setup({ [BASE + '/readme']: () => reply('# Board\n'), [BASE + '/releases?per_page=100']: () => reply(releases) });
  assert.deepEqual(await t.details.get(ID), { readme: '# Board\n', downloads: 42, releases: 2 });
  assert.deepEqual(await t.details.get('octo/BOARD'), { readme: '# Board\n', downloads: 42, releases: 2 });
  assert.equal(t.calls.length, 2);
  for (const { init } of t.calls) {
    assert.equal(init.headers['User-Agent'], 'AgentTerm');
    assert.ok(!Object.keys(init.headers).some(name => /authorization|cookie/i.test(name)));
  }
});

test('a repository without a README or releases gives empty values', async () => {
  assert.deepEqual(await setup({}).details.get(ID), { readme: null, downloads: null, releases: null });
  const t = setup({ [BASE + '/releases?per_page=100']: () => reply('[]') });
  assert.deepEqual(await t.details.get(ID), { readme: null, downloads: 0, releases: 0 });
});

test('one half failing still shows the other; both failing is an error in plain words', async () => {
  const half = setup({ [BASE + '/readme']: () => reply('hello'), [BASE + '/releases?per_page=100']: () => reply('', 500) });
  assert.deepEqual(await half.details.get(ID), { readme: 'hello', downloads: null, releases: null });
  const limited = setup({ [BASE + '/readme']: () => reply('', 403), [BASE + '/releases?per_page=100']: () => reply('', 403) });
  await assert.rejects(limited.details.get(ID), /频率上限/);
  const down = setup({ [BASE + '/readme']: () => { throw Error('getaddrinfo ENOTFOUND api.github.com'); }, [BASE + '/releases?per_page=100']: () => { throw Error('socket hang up'); } });
  await assert.rejects(down.details.get(ID), error => error.message === '无法连接 GitHub。');
});

test('oversized answers are cut, junk is ignored, other hosts and bad ids are refused', async () => {
  const big = setup({ [BASE + '/readme']: () => reply('x'.repeat(300 * 1024)), [BASE + '/releases?per_page=100']: () => reply('{"not":"a list"}') });
  const value = await big.details.get(ID);
  assert.equal(value.readme.length, 200 * 1024);
  assert.equal(value.downloads, null);
  const moved = setup({ [BASE + '/readme']: () => reply('evil', 200, 'https://example.invalid/readme'), [BASE + '/releases?per_page=100']: () => reply('[]') });
  assert.equal((await moved.details.get(ID)).readme, null);
  for (const id of ['', 'octo', '../x/y', 'octo/board/extra', 5, null, 'octo/bo ard'])
    await assert.rejects(setup({}).details.get(id), /无效的插件标识/);
});

test('translation address: README text filled in, markdown noise removed, cut to a size a browser accepts', () => {
  const made = translation('# Title\n\n<p align="center"><img src="x.png"></p>\n\nSee [the guide](https://example.invalid/a_(b)) and ![logo](l.png).\n\n\n\n<!-- note -->Done & dusted?');
  assert.equal(made.cut, false);
  const url = new URL(made.url);
  assert.equal(url.origin + url.pathname, 'https://translate.google.com/');
  assert.deepEqual([url.searchParams.get('sl'), url.searchParams.get('tl'), url.searchParams.get('op')], ['auto', 'zh-CN', 'translate']);
  assert.equal(url.searchParams.get('text'), '# Title\n\nSee the guide and logo.\n\nDone & dusted?');
  const long = translation(('一段很长的中文说明。'.repeat(40) + '\n\n').repeat(30));
  assert.equal(long.cut, true);
  assert.ok(long.url.length < 6200, String(long.url.length));
  assert.doesNotThrow(() => decodeURIComponent(long.url.split('&text=')[1]));
  assert.ok(decodeURIComponent(long.url.split('&text=')[1]).endsWith('。'));
  for (const empty of ['', null, '<br>', '   \n']) assert.equal(translation(empty), null);
});
