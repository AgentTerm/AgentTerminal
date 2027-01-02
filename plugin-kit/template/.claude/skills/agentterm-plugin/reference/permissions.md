# Code plugins: process model, interfaces and permissions

## Where the code runs

- **Host** (`main`): a hidden, sandboxed window owned by the plugin. No Node.js, no access to the main window, no pop-ups, no navigation. Its only way out is the global `agentterm` object. Scripts must be files in the package (`script-src 'self'`): no inline scripts, no `eval`, no scripts from the network.
- **Panels** (`panels[].entry`): a sandboxed frame in the work panel that allows scripts only. A panel has **no** `agentterm` object. It exchanges structured-cloneable data with its own host through `postMessage`; the main window forwards each message unchanged. One message is at most 256 KiB.
- The host is stopped and the plugin disabled if it crashes, blocks its event loop for more than 10 seconds in one call, or is restarted 3 times in 5 minutes.
- Nothing lets a plugin start a process, read or write files outside a session's project directory, read another plugin's data, or obtain credentials.

Panel side:

```js
window.parent.postMessage({ type: 'ready' }, '*');                       // panel -> host
window.addEventListener('message', event => { /* event.data */ });        // host -> panel
```

Host side:

```js
agentterm.panel.onMessage(callback);                                      // panel -> host
agentterm.panel.post('board', { type: 'sessions', sessions: [] });        // host -> panel
```

## Interfaces that need no permission

| Interface | Note |
| --- | --- |
| `agentterm.plugin` | `id` and `version` of this plugin |
| `agentterm.storage.get` / `set` / `delete` / `keys` | Key-value storage for this plugin, 1 MiB in total |
| `agentterm.panel.post(panelId, data)` | Send to one of this plugin's panels |
| `agentterm.panel.onMessage(cb)` | Receive from this plugin's panels |
| `agentterm.commands.register(id, handler)` | `id` must be declared under `contributes.commands` |

## Permissions

List them in `"permissions"`. The user grants them once in the install dialog. A permission added in a later version is confirmed again on update. A call without the permission is rejected with the message 「插件没有 <权限> 权限」.

| Permission | Interfaces | What it lets the plugin do, and the risk |
| --- | --- | --- |
| `sessions:read` | `agentterm.sessions.list()`, `agentterm.sessions.onChange(cb)` | See each session's `id`, `title`, `agent`, `status`, `project` (display name), `branch`, `worktree` (boolean), `since` (ms, when it entered the current state), `created` (ms) and `cwd` (relative to the project). No terminal content, no full paths. Low risk |
| `navigate` | `agentterm.sessions.focus(sessionId)`, `agentterm.editor.open(sessionId, path, { line, column })` | Switch to a session or open a file of its project in the editor. Works once within 2 seconds after the user clicked in the plugin's panel or chose its command, at most 5 in 10 seconds. Low risk |
| `notifications` | `agentterm.notify(title, body, sessionId?)` | Show system notifications, at most 6 a minute. With `sessionId` (needs `sessions:read`) a click shows that session. Low risk; can be annoying |
| `git:read` | `agentterm.git.status(sessionId)`, `agentterm.git.diff(sessionId, path)` | Read the Git status and diffs of a session's project. Diffs contain source code |
| `workspace:read` | `agentterm.workspace.list(sessionId, dir)`, `agentterm.workspace.read(sessionId, path)` | Read any file inside the session's project directory, including `.env` files and other secrets kept there |
| `workspace:write` | `agentterm.workspace.write(sessionId, path, text)` | Create or overwrite files inside the project directory. **Highlighted in the install dialog.** Can damage work or plant code that runs later |
| `terminal:read` | `agentterm.terminal.onOutput(sessionId, cb)`, `agentterm.terminal.tail(sessionId, lines)` | See everything printed in the terminal, which may include secrets. **Highlighted** |
| `terminal:fill` | `agentterm.terminal.fill(sessionId, text)` | Paste text at the prompt without submitting it. 1–4000 characters. Control characters are removed, so it cannot press Return; the user does. Without `terminal:write` it works once within 2 seconds after the user clicked in the plugin's panel or chose its command. Rejected while the session waits for an approval or has bracketed paste off |
| `terminal:write` | `agentterm.terminal.send(sessionId, text)`, and `terminal.fill` | Type into a session as the user would. It can run any command with the user's rights. **Highlighted.** The most powerful permission |
| `network:<host>` | `fetch` in the host to `https://<host>` | Send and receive data from that host. **Highlighted.** Combined with any read permission, the plugin can send what it reads elsewhere |

`network:<host>` rules: the complete host name in lower case (`network:api.example.com`), no wildcard, no scheme, no port, no path, `https` only, at most 8 hosts.

Every interface returns a Promise. Arguments are checked by the application for type and size.

## Choosing permissions

- Start with none and add one only when a call needs it.
- Say in the README why each permission is needed. Reviewers and users will ask.
- Avoid pairing a read permission with `network:<host>` unless sending that data is the purpose of the plugin, and then say exactly what is sent.
- Prefer a snippet or `terminal:fill` (the user presses Return) to `terminal:write`.
- For `navigate`, the panel must post with `window.parent.postMessage(data, { targetOrigin: "*", includeUserActivation: true })` from a click handler, and the host must navigate at once. A call without a recent user action is rejected with 「只能在用户刚操作过本插件的面板或命令之后导航。」.
- One click or chosen command is good for one operation: one navigation or one `terminal.fill` (for a plugin without `terminal:write`), not both. After it is used, panel messages do not count for the next 2 seconds, because the browser reports a click as recent for about five seconds. Never design a flow that needs two operations from one click; let the user click again or choose a command.
- `terminal.fill` with only `terminal:fill` and no recent user action is rejected with 「只能在用户刚操作过本插件的面板或命令之后填入文字。」. Validate the text before calling: a valid call that the terminal refuses has used the user's action up.
- `editor.open` resolves to `true` whether or not the file exists. Do not use it to test for files.
- A panel can follow the application's colours: listen for `{ agentterm: "theme", colors }` messages (keys `bg`, `side`, `panel`, `tile`, `line`, `muted`, `ink`, `accent`, `red`, `green`).
- Treat everything read from the terminal, files or the network as untrusted text. In panels, show it with `textContent`, never `innerHTML`.
