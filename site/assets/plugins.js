// Plugin gallery. Progressive enhancement only: without this file the page shows a note and a link to the index repository.
// Everything in the index is untrusted data. It is written with textContent, and a link is made only for https://github.com/ addresses.
(function () {
  'use strict';
  var box = document.querySelector('[data-plugins]');
  if (!box || !window.fetch || !window.URL) return;
  var status = box.querySelector('[data-plugins-status]');
  var list = box.querySelector('[data-plugins-list]');
  var fallback = box.querySelector('[data-plugins-fallback]');
  var label = function (name) { return box.getAttribute('data-' + name) || ''; };

  // The index address is configured on the page, relative to the site root (this script lives in <root>/assets/).
  // Only an address on this site's own origin is used, so the page never loads a third-party resource.
  var script = document.currentScript;
  var address;
  try {
    address = new URL(box.getAttribute('data-index'), new URL('..', script.src));
  } catch (error) { return; }
  if (address.origin !== location.origin || !/^https?:$/.test(address.protocol)) return;

  function text(value, limit) {
    return typeof value === 'string' ? value.slice(0, limit) : '';
  }
  function node(tag, className, content) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (content) element.textContent = content;
    return element;
  }
  function github(value) {
    if (typeof value !== 'string' || value.indexOf('https://github.com/') !== 0) return '';
    try {
      var url = new URL(value);
      return url.protocol === 'https:' && url.hostname === 'github.com' && !url.username && !url.password ? url.href : '';
    } catch (error) { return ''; }
  }
  function card(plugin) {
    var latest = plugin.latest && typeof plugin.latest === 'object' ? plugin.latest : {};
    var item = node('li', 'plugin');
    var name = text(plugin.name, 60) || text(plugin.id, 140);
    var href = github(plugin.repository);
    var title = node('h3');
    if (href) {
      var link = node('a', '', name);
      link.href = href;
      link.rel = 'noopener';
      title.appendChild(link);
    } else title.textContent = name;
    item.appendChild(title);
    item.appendChild(node('p', 'plugin-id', text(plugin.id, 140)));
    item.appendChild(node('p', 'plugin-text', text(plugin.description, 200)));

    var chips = node('ul', 'chips');
    chips.appendChild(node('li', plugin.tier === 'official' ? 'chip chip--official' : 'chip', label(plugin.tier === 'official' ? 'official' : 'listed')));
    chips.appendChild(node('li', latest.code === true ? 'chip chip--code' : 'chip', label(latest.code === true ? 'code' : 'declarative')));
    var kinds = latest.contributes && typeof latest.contributes === 'object' ? latest.contributes : {};
    ['agents', 'languageServers', 'themes', 'snippets', 'templates', 'commands'].forEach(function (kind) {
      var count = kinds[kind];
      if (typeof count === 'number' && count > 0 && count < 100000) chips.appendChild(node('li', 'chip chip--kind', kind + ' ' + Math.floor(count)));
    });
    item.appendChild(chips);

    var permissions = Array.isArray(latest.permissions) ? latest.permissions.slice(0, 20).map(function (value) { return text(value, 80); }).filter(Boolean) : [];
    var facts = label('version') + ' ' + (text(latest.version, 40) || '?') + ' · ' + label('permissions') + ': ' + (permissions.join(', ') || label('none'));
    item.appendChild(node('p', 'plugin-facts', facts));
    return item;
  }
  function fail() { status.textContent = label('failed'); }

  status.textContent = label('loading');
  fetch(address.href, { credentials: 'omit', redirect: 'error' }).then(function (response) {
    if (!response.ok) throw new Error('status ' + response.status);
    return response.json();
  }).then(function (index) {
    if (!index || index.schema !== 1 || !Array.isArray(index.plugins)) throw new Error('unexpected index');
    var plugins = index.plugins.filter(function (plugin) { return plugin && typeof plugin === 'object' && typeof plugin.id === 'string'; }).slice(0, 500);
    if (!plugins.length) { status.textContent = label('empty'); return; }
    plugins.forEach(function (plugin) { list.appendChild(card(plugin)); });
    list.hidden = false;
    if (fallback) fallback.hidden = true;
    var built = text(index.generated, 20);
    status.textContent = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(built) ? label('updated') + ' ' + built.replace('T', ' ').replace('Z', ' UTC') : '';
  }).catch(fail);
})();
