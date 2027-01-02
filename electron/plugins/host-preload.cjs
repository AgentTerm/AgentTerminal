'use strict';
// Runs in a plugin host window. Plugin code sees only the `agentterm` object built here:
// never ipcRenderer, an Electron object or a channel name it could choose.
const { contextBridge, ipcRenderer } = require('electron');

async function call(method, ...args) {
  const reply = await ipcRenderer.invoke('plugin', method, args);
  if (!reply || reply.ok !== true) throw new Error(reply && typeof reply.error === 'string' ? reply.error : '调用失败。');
  return reply.value;
}
const handler = value => {
  if (typeof value !== 'function') throw new TypeError('需要一个函数。');
  return value;
};
// A plugin's own exception must not stop the other listeners.
const each = (list, ...args) => { for (const item of [...list]) try { item(...args); } catch (error) { console.error(error); } };

// Shown to the plugin for convenience only; the main process identifies the plugin by its window.
let info = {};
try {
  const flag = process.argv.find(arg => arg.startsWith('--agentterm-plugin='));
  info = JSON.parse(decodeURIComponent(flag.slice(19)));
} catch {}

const panels = new Set(), changes = new Set(), commands = new Map(), outputs = new Map();

ipcRenderer.on('plugin-event', (_event, event) => {
  if (!event || typeof event !== 'object') return;
  if (event.type === 'ping') call('pong').catch(() => {});
  else if (event.type === 'panel') each(panels, event.panel, event.data);
  else if (event.type === 'sessions') each(changes, event.sessions);
  else if (event.type === 'output') each(outputs.get(event.session) || [], event.data);
  else if (event.type === 'command') {
    const run = commands.get(event.command);
    if (run) Promise.resolve().then(run).catch(error => console.error(error));
  }
});

contextBridge.exposeInMainWorld('agentterm', {
  plugin: { id: String(info.id || ''), version: String(info.version || '') },
  storage: {
    get: key => call('storage.get', key),
    set: (key, value) => call('storage.set', key, value),
    delete: key => call('storage.delete', key),
    keys: () => call('storage.keys')
  },
  panel: {
    post: (panelId, data) => call('panel.post', panelId, data),
    onMessage: callback => { panels.add(handler(callback)); return () => { panels.delete(callback); }; }
  },
  commands: {
    register: async (id, run) => {
      handler(run);
      await call('commands.register', id);
      commands.set(id, run);
    }
  },
  sessions: {
    list: () => call('sessions.list'),
    focus: sessionId => call('sessions.focus', sessionId),
    onChange: async callback => {
      handler(callback);
      await call('sessions.watch');
      changes.add(callback);
      return () => { changes.delete(callback); };
    }
  },
  terminal: {
    tail: (sessionId, lines) => call('terminal.tail', sessionId, lines),
    send: (sessionId, text) => call('terminal.send', sessionId, text),
    fill: (sessionId, text) => call('terminal.fill', sessionId, text),
    onOutput: async (sessionId, callback) => {
      handler(callback);
      await call('terminal.watch', sessionId);
      const key = String(sessionId).toLowerCase();
      if (!outputs.has(key)) outputs.set(key, new Set());
      outputs.get(key).add(callback);
      return () => {
        const list = outputs.get(key);
        if (!list || !list.delete(callback) || list.size) return;
        outputs.delete(key);
        call('terminal.unwatch', sessionId).catch(() => {});
      };
    }
  },
  workspace: {
    list: (sessionId, dir = '') => call('workspace.list', sessionId, dir),
    read: (sessionId, path) => call('workspace.read', sessionId, path),
    write: (sessionId, path, text) => call('workspace.write', sessionId, path, text)
  },
  editor: {
    open: (sessionId, path, at) => call('editor.open', sessionId, path, at && typeof at === 'object' ? { line: at.line, column: at.column } : undefined)
  },
  git: {
    status: sessionId => call('git.status', sessionId),
    diff: (sessionId, path) => call('git.diff', sessionId, path)
  },
  notify: (title, body = '', sessionId) => call('notify', title, body, sessionId)
});
