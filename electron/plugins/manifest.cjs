'use strict';
// Manifest validation for plugins (Docs/Plugins.md, sections 2, 3 and 5.3). Pure functions:
// nothing here touches the disk, so the installer, the registry and the tests share one answer.
// Unknown fields are refused rather than ignored, so that a field added in a later manifest
// version is never half-understood by this one.

const ID = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z][0-9A-Za-z.-]{0,31}))?$/;
const RANGE = /^>=(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const ITEM = /^[a-z0-9][a-z0-9-]{0,39}$/;
const COMMAND = /^[A-Za-z0-9._-]{1,64}$/;
const COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const ICON = /^[Mm][MmLlHhVvCcSsQqTtAaZz0-9 ,.\-]*$/;
const LANGUAGE = /^[a-z0-9][a-z0-9+#._-]{0,39}$/;
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
// Anything that could move the cursor, end a line or hide text.
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;
// A snippet's multi-line text keeps line feeds and tabs. Carriage returns and everything else are refused.
const CONTROL_TEXT = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/u;
// {{name}} in a snippet. Anything else between braces (a Go template, say) is ordinary text.
const PARAM = /^[A-Za-z][A-Za-z0-9_]{0,31}$/, PLACEHOLDER = /\{\{([A-Za-z][A-Za-z0-9_]{0,31})\}\}/g;
const SNIPPET_TARGETS = ['shell', 'agent', 'any'];
const BUILTIN_AGENTS = ['claude', 'codex', 'gemini', 'grok', 'shell'];
const PERMISSIONS = ['sessions:read', 'terminal:read', 'terminal:write', 'workspace:read', 'workspace:write', 'git:read', 'notifications', 'navigate', 'terminal:fill'];
const THEME_COLORS = ['bg', 'side', 'panel', 'tile', 'line', 'muted', 'ink', 'accent', 'red', 'green'];
const THEME_EDITOR = ['comment', 'keyword', 'string', 'number', 'type', 'function', 'variable'];
// The specification sets no count for these; the caps keep one manifest from flooding a menu.
const ITEMS = 50, PANELS = 8, LANGUAGES = 20, OPTIONS = 16 * 1024, PARAMS = 8;

const plain = value => !!value && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const length = text => [...text].length;

// Collects errors by field path. Every check returns the cleaned value or undefined.
function checker(errors) {
  const fail = (at, text) => { errors.push(at + '：' + text); };
  const c = {
    fail,
    object(value, at, known) {
      if (!plain(value)) return fail(at, '应为对象');
      let ok = true;
      for (const name of Object.keys(value)) if (!known.includes(name)) { fail(at ? at + '.' + name : name, '未知字段'); ok = false; }
      return ok ? value : undefined;
    },
    text(value, at, max, min = 1) {
      if (typeof value !== 'string') return fail(at, '应为字符串');
      if (CONTROL.test(value)) return fail(at, '不能含控制字符或换行');
      const size = length(value);
      if (size < min || size > max || min > 0 && !value.trim()) return fail(at, '长度应为 ' + min + '–' + max + ' 个字符');
      return value;
    },
    match(value, at, pattern, text) {
      if (typeof value !== 'string' || !pattern.test(value)) return fail(at, text);
      return value;
    },
    list(value, at, min, max) {
      if (!Array.isArray(value)) return fail(at, '应为数组');
      if (value.length < min || value.length > max) return fail(at, '应有 ' + min + '–' + max + ' 项');
      return value;
    },
    // A path inside the package: relative, forward slashes, and never a way out.
    path(value, at) {
      if (typeof value !== 'string' || !value || value.length > 200 || CONTROL.test(value)) return fail(at, '应为包内的相对路径');
      if (value.includes('..') || value.startsWith('/') || value.includes('\\') || value.split('/').some(part => !part || part === '.'))
        return fail(at, '路径不能含 ..、反斜杠，也不能以 / 开头');
      return value;
    },
    commands(value, at) {
      const list = c.list(value, at, 1, 4);
      if (!list) return;
      // A bare name looked up in PATH. Never a path, so a plugin cannot point at a file it ships.
      if (!list.every(name => typeof name === 'string' && COMMAND.test(name) && !/^\.+$/.test(name)))
        return fail(at, '每项应为可执行文件名（字母、数字、. _ -，最多 64 个字符），不接受路径');
      return [...list];
    },
    args(value, at) {
      if (value === undefined) return [];
      const list = c.list(value, at, 0, 16);
      if (!list) return;
      // No control characters: an argument is one word on one line, also when it is shown for confirmation.
      if (!list.every(arg => typeof arg === 'string' && arg.length <= 200 && !/[\u0000-\u001f\u007f\u2028\u2029]/.test(arg)))
        return fail(at, '每项应为不超过 200 个字符、不含控制字符的字符串');
      return [...list];
    },
    color(value, at) { return c.match(value, at, COLOR, '应为 #rgb、#rrggbb 或 #rrggbbaa'); },
    // A page the user may open in the browser. Shown and opened, never fetched or run by the app.
    https(value, at) {
      let url;
      try { url = typeof value === 'string' && value.length <= 300 && !CONTROL.test(value) && !/\s/.test(value) ? new URL(value) : null; } catch { url = null; }
      // A named host on the public side: the user is shown the name before the page opens.
      if (!url || url.protocol !== 'https:' || !value.startsWith('https://') || url.username || url.password || /^https:\/\/[^/?#]*@/.test(value) || value.includes('\\') ||
          !/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(url.hostname) || url.hostname.endsWith('.localhost'))
        return fail(at, '必须是 https:// 地址（域名，不能是 IP 或 localhost），最多 300 个字符');
      return value;
    }
  };
  return c;
}

function agent(c, item, at) {
  if (!c.object(item, at, ['id', 'name', 'commands', 'args', 'icon', 'install'])) return;
  const out = { id: item.id, name: c.text(item.name, at + '.name', 60), commands: c.commands(item.commands, at + '.commands'),
    args: c.args(item.args, at + '.args') };
  if (BUILTIN_AGENTS.includes(item.id)) c.fail(at + '.id', '不能与内置助手同名');
  if (item.icon !== undefined) {
    if (typeof item.icon !== 'string' || item.icon.length > 4000 || !ICON.test(item.icon))
      c.fail(at + '.icon', '应为单个 SVG path 的 d 属性（只含路径命令和数字，最多 4000 个字符）');
    else out.icon = item.icon;
  }
  if (item.install !== undefined) out.install = c.https(item.install, at + '.install');
  return out;
}

function server(c, item, at) {
  if (!c.object(item, at, ['id', 'languages', 'commands', 'args', 'options', 'install'])) return;
  const out = { id: item.id, languages: undefined, commands: c.commands(item.commands, at + '.commands'), args: c.args(item.args, at + '.args') };
  const languages = c.list(item.languages, at + '.languages', 1, LANGUAGES);
  if (languages) {
    if (!languages.every(name => typeof name === 'string' && LANGUAGE.test(name)) || new Set(languages).size !== languages.length)
      c.fail(at + '.languages', '每项应为不重复的 Monaco 语言标识');
    else out.languages = [...languages];
  }
  if (item.options !== undefined) {
    let size = Infinity;
    try { size = plain(item.options) ? Buffer.byteLength(JSON.stringify(item.options)) : Infinity; } catch { /* Not JSON. */ }
    if (size > OPTIONS) c.fail(at + '.options', '应为不超过 16 KiB 的 JSON 对象');
    else out.options = JSON.parse(JSON.stringify(item.options));
  }
  if (item.install !== undefined) out.install = c.https(item.install, at + '.install');
  return out;
}

function theme(c, item, at) {
  if (!c.object(item, at, ['id', 'name', 'appearance', 'colors', 'terminal', 'editor'])) return;
  const out = { id: item.id, name: c.text(item.name, at + '.name', 60), appearance: item.appearance === 'light' ? 'light' : 'dark' };
  if (item.appearance !== undefined && item.appearance !== 'dark' && item.appearance !== 'light') c.fail(at + '.appearance', '只能是 dark 或 light');
  const colors = (value, where, known) => {
    if (value === undefined || !c.object(value, where, known)) return;
    const set = {};
    for (const [name, color] of Object.entries(value)) {
      if (name === 'ansi') {
        const list = c.list(color, where + '.ansi', 16, 16);
        if (list && list.map((entry, n) => c.color(entry, where + '.ansi[' + n + ']')).every(Boolean)) set.ansi = [...list];
      } else if (c.color(color, where + '.' + name)) set[name] = color;
    }
    return set;
  };
  for (const [name, known] of [['colors', THEME_COLORS], ['terminal', ['background', 'foreground', 'cursor', 'ansi']], ['editor', THEME_EDITOR]]) {
    const set = colors(item[name], at + '.' + name, known);
    if (set) out[name] = set;
  }
  return out;
}

function snippet(c, item, at) {
  if (!c.object(item, at, ['id', 'title', 'command', 'text', 'target', 'params', 'description', 'group'])) return;
  const out = { id: item.id, title: c.text(item.title, at + '.title', 60) };
  // `command` is one line and no control characters: it is typed at a prompt and must not submit
  // itself. `text` may span lines, which only ever reach the terminal inside a bracketed paste.
  let body;
  if ((item.command === undefined) === (item.text === undefined)) c.fail(at, '需要 command（单行）或 text（可多行）其中之一');
  else if (item.command !== undefined) body = out.command = c.text(item.command, at + '.command', 500);
  else if (typeof item.text !== 'string') c.fail(at + '.text', '应为字符串');
  else if (CONTROL_TEXT.test(item.text)) c.fail(at + '.text', '除换行（\\n）和制表符外不能含控制字符');
  else if (!item.text.trim() || length(item.text) > 4000) c.fail(at + '.text', '长度应为 1–4000 个字符');
  else body = out.text = item.text;
  if (item.target !== undefined && !SNIPPET_TARGETS.includes(item.target)) c.fail(at + '.target', '应为 shell、agent 或 any');
  else out.target = item.target || 'shell';
  for (const [name, max] of [['description', 200], ['group', 30]]) if (item[name] !== undefined) out[name] = c.text(item[name], at + '.' + name, max);
  const names = new Set();
  if (item.params !== undefined) {
    const list = c.list(item.params, at + '.params', 1, PARAMS);
    if (list) out.params = list.map((entry, n) => {
      const where = at + '.params[' + n + ']';
      if (!c.object(entry, where, ['name', 'label', 'default'])) return;
      const param = { name: c.match(entry.name, where + '.name', PARAM, '应匹配 ^[A-Za-z][A-Za-z0-9_]{0,31}$') };
      if (param.name && names.has(param.name)) c.fail(where + '.name', '与另一个参数重名');
      if (param.name) names.add(param.name);
      if (entry.label !== undefined) param.label = c.text(entry.label, where + '.label', 60);
      if (entry.default !== undefined) param.default = c.text(entry.default, where + '.default', 200, 0);
      return param;
    });
  }
  // Both directions are mistakes an author wants to hear about: a placeholder nobody fills in
  // would be typed literally, and a parameter nobody uses asks a pointless question.
  if (typeof body === 'string') {
    const used = new Set([...body.matchAll(PLACEHOLDER)].map(found => found[1]));
    for (const name of used) if (!names.has(name)) c.fail(at + (out.text === undefined ? '.command' : '.text'), '占位符 {{' + name + '}} 没有在 params 里声明');
    for (const name of names) if (!used.has(name)) c.fail(at + '.params', '参数 ' + name + ' 没有在片段里用到');
  }
  return out;
}

function template(c, item, at, own) {
  if (!c.object(item, at, ['id', 'name', 'sessions', 'split'])) return;
  const out = { id: item.id, name: c.text(item.name, at + '.name', 60), sessions: undefined, split: item.split === true };
  if (item.split !== undefined && typeof item.split !== 'boolean') c.fail(at + '.split', '应为布尔值');
  const list = c.list(item.sessions, at + '.sessions', 1, 4);
  if (list) {
    const sessions = list.map((entry, n) => {
      const where = at + '.sessions[' + n + ']';
      if (!c.object(entry, where, ['agent', 'title'])) return;
      if (typeof entry.agent !== 'string' || !BUILTIN_AGENTS.includes(entry.agent) && !own.has(entry.agent))
        return c.fail(where + '.agent', '应为内置助手标识，或本插件贡献的助手的 id');
      const title = entry.title === undefined ? '' : c.text(entry.title, where + '.title', 60);
      return title === undefined ? undefined : { agent: entry.agent, ...(title ? { title } : {}) };
    });
    if (sessions.every(Boolean)) out.sessions = sessions;
  }
  return out;
}

function command(c, item, at) {
  if (!c.object(item, at, ['id', 'title'])) return;
  return { id: item.id, title: c.text(item.title, at + '.title', 60) };
}

const KINDS = { agents: agent, languageServers: server, themes: theme, snippets: snippet, templates: template, commands: command };

// → { manifest, errors }. `manifest` is a cleaned copy holding only known fields, or null when
// there is any error. Errors name the field they are about.
function validate(object) {
  const errors = [], c = checker(errors);
  if (!c.object(object, '', ['manifestVersion', 'id', 'name', 'version', 'description', 'author', 'license', 'homepage',
    'engines', 'contributes', 'main', 'panels', 'permissions'])) {
    if (!plain(object)) return { manifest: null, errors: ['清单应为 JSON 对象'] };
  }
  const m = {};
  if (object.manifestVersion !== 1) c.fail('manifestVersion', '只能是 1'); else m.manifestVersion = 1;
  m.id = c.match(object.id, 'id', ID, '应为 <GitHub 所有者>/<仓库名>');
  m.name = c.text(object.name, 'name', 60);
  m.version = c.match(object.version, 'version', VERSION, '应为 主.次.修订，可带 -预发布 后缀，不带 v 前缀');
  m.description = c.text(object.description, 'description', 200);
  for (const name of ['author', 'license']) if (object[name] !== undefined) m[name] = c.text(object[name], name, 100);
  if (object.homepage !== undefined) {
    let url;
    try { url = typeof object.homepage === 'string' && object.homepage.length <= 300 && !CONTROL.test(object.homepage) ? new URL(object.homepage) : null; } catch { url = null; }
    if (!url || url.protocol !== 'https:' || !object.homepage.startsWith('https://') || url.username || url.password) c.fail('homepage', '必须是 https:// 地址');
    else m.homepage = object.homepage;
  }
  if (c.object(object.engines, 'engines', ['agentterm'])) {
    const range = c.match(object.engines.agentterm, 'engines.agentterm', RANGE, '应形如 >=0.3.0，只支持 >=');
    if (range) m.engines = { agentterm: range };
  }

  const code = object.main !== undefined;
  if (code) m.main = c.path(object.main, 'main');
  // Every contribution and panel shares one id space, because `<plugin id>:<id>` is its global name.
  const ids = new Set();
  const identify = (item, at) => {
    const id = plain(item) ? c.match(item.id, at + '.id', ITEM, '应匹配 ^[a-z0-9][a-z0-9-]{0,39}$') : undefined;
    if (id && ids.has(id)) c.fail(at + '.id', '与本插件的其他贡献重复');
    if (id) ids.add(id);
  };
  if (object.contributes !== undefined && c.object(object.contributes, 'contributes', Object.keys(KINDS))) {
    m.contributes = {};
    const lists = {};
    for (const kind of Object.keys(KINDS)) {
      if (object.contributes[kind] === undefined) continue;
      const list = lists[kind] = c.list(object.contributes[kind], 'contributes.' + kind, 0, ITEMS);
      (list || []).forEach((item, n) => identify(item, 'contributes.' + kind + '[' + n + ']'));
    }
    const own = new Set((lists.agents || []).map(item => item?.id).filter(id => typeof id === 'string'));
    for (const [kind, list] of Object.entries(lists))
      if (list) m.contributes[kind] = list.map((item, n) => KINDS[kind](c, item, 'contributes.' + kind + '[' + n + ']', own));
    if (lists.commands?.length && !code) c.fail('contributes.commands', '只有带 main 的代码插件可以贡献命令');
  }
  if (object.panels !== undefined) {
    // A panel runs the plugin's own scripts, so it belongs to a code plugin.
    if (!code) c.fail('panels', '只有带 main 的代码插件可以有面板');
    const list = c.list(object.panels, 'panels', 0, PANELS);
    if (list) m.panels = list.map((item, n) => {
      const at = 'panels[' + n + ']';
      identify(item, at);
      if (!c.object(item, at, ['id', 'title', 'entry'])) return;
      return { id: item.id, title: c.text(item.title, at + '.title', 60), entry: c.path(item.entry, at + '.entry') };
    });
  }
  if (object.permissions !== undefined) {
    if (!code) c.fail('permissions', '只有带 main 的代码插件可以申请权限');
    const list = c.list(object.permissions, 'permissions', 0, PERMISSIONS.length + 8);
    if (list) {
      const known = name => typeof name === 'string' && (PERMISSIONS.includes(name) || name.startsWith('network:') && HOST.test(name.slice(8)));
      list.forEach((name, n) => { if (!known(name)) c.fail('permissions[' + n + ']', '未知的权限；network 须写出完整的小写主机名，不支持通配符'); });
      if (new Set(list).size !== list.length) c.fail('permissions', '不能有重复项');
      if (list.filter(name => typeof name === 'string' && name.startsWith('network:')).length > 8) c.fail('permissions', 'network 主机最多 8 个');
      m.permissions = [...list];
    }
  }
  return errors.length ? { manifest: null, errors } : { manifest: m, errors };
}

// Numeric order of two versions; a pre-release sorts before the release it leads up to.
function compare(a, b) {
  const x = VERSION.exec(a), y = VERSION.exec(b);
  if (!x || !y) return NaN;
  for (let n = 1; n <= 3; n++) if (Number(x[n]) !== Number(y[n])) return Number(x[n]) < Number(y[n]) ? -1 : 1;
  if (!x[4] || !y[4]) return x[4] ? -1 : y[4] ? 1 : 0;
  return x[4] === y[4] ? 0 : x[4].localeCompare(y[4], 'en', { numeric: true }) < 0 ? -1 : 1;
}
// Does `version` satisfy `range`? Only ">=x.y.z" exists; anything else is not satisfied.
function satisfies(range, version) {
  if (typeof range !== 'string' || typeof version !== 'string' || !RANGE.test(range)) return false;
  return compare(version, range.slice(2)) >= 0;
}
// The one spelling of an id used for comparison, the install directory and the panel address:
// lower case, with the slash written as two underscores (an owner name never holds an underscore).
function key(id) {
  if (typeof id !== 'string' || !ID.test(id)) throw Error('无效的插件标识。');
  return id.toLowerCase().replace('/', '__');
}
// A plugin with `main` runs its own code; the rest only declare things.
const code = manifest => typeof manifest?.main === 'string';

module.exports = { validate, satisfies, compare, key, code, ID, VERSION, ITEM, COMMAND, COLOR, BUILTIN_AGENTS, PERMISSIONS };
