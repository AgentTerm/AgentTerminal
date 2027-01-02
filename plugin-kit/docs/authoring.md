# Writing an AgentTerm plugin

[简体中文](authoring.zh-CN.md)

This guide follows the plugin specification, version 1 ([`Docs/Plugins.md`](../../Docs/Plugins.md), in Chinese). The specification is a draft that targets AgentTerm 0.3.0; until that version is released, plugins cannot be installed and details may change. Where this guide and the specification differ, the specification is right.

## 1. Concepts

- **A plugin is a GitHub repository.** Its identity is `<owner>/<repository>`, and AgentTerm only installs it from that repository's releases. There is no separate account or upload step.
- **A package is one file.** Each release carries `agentterm-plugin.tgz` and `agentterm-plugin.tgz.sha256`. The release tag is `v<version>`.
- **The manifest says everything up front.** `agentterm-plugin.json` at the package root lists what the plugin contributes and which permissions it asks for. The install dialog shows those to the user, including the full command line of anything that would be started.
- **Two kinds of capability, kept apart.** Declarative contributions (assistants, language servers, themes, snippets, session templates) run no plugin code. A plugin with a `main` script runs that script in its own sandboxed window and can only act through interfaces its permissions open.
- **Offline by default.** AgentTerm reaches the network for plugins only when the user opens "Browse", installs, or checks for updates. It asks for no GitHub credentials and reads public addresses only.
- **The index is optional.** Listed plugins appear under "Browse". Any public plugin can be installed by repository address, where it is marked as unlisted.

Start from the [template repository](https://github.com/AgentTerm/agentterm-plugin-template). The commands below assume its layout: the plugin in `plugin/`, the tools in `tools/`.

## 2. The manifest

```json
{
  "manifestVersion": 1,
  "id": "octo/agentterm-kotlin",
  "name": "Kotlin language server",
  "version": "1.2.0",
  "description": "Semantic highlighting for Kotlin from kotlin-language-server.",
  "author": "octo",
  "license": "MIT",
  "homepage": "https://github.com/octo/agentterm-kotlin",
  "engines": { "agentterm": ">=0.3.0" },
  "contributes": { }
}
```

| Field | Rule |
| --- | --- |
| `manifestVersion` | Required. `1` |
| `id` | Required. `<GitHub owner>/<repository>`, compared without regard to case |
| `name` | Required. 1–60 characters |
| `version` | Required. `MAJOR.MINOR.PATCH`, optional `-prerelease` suffix, no `v` |
| `description` | Required. 1–200 characters |
| `author`, `license`, `homepage` | Optional. `homepage` must be `https://` |
| `engines.agentterm` | Required. Like `>=0.3.0`; only `>=` is supported |
| `contributes` | Optional. Section 3 |
| `main`, `panels`, `permissions` | Optional. Section 4 |

Unknown top-level fields and unknown keys under `contributes` are rejected, so that a field added later is never misread by an older version. The file is strict JSON and at most 256 KiB. Paths are relative to the package root and cannot contain `..`, start with `/`, or contain a backslash.

Every contribution has an `id` matching `^[a-z0-9][a-z0-9-]{0,39}$`, unique inside the plugin.

A JSON Schema for editors is published at `https://AgentTerm.github.io/agentterm-plugins/schema/agentterm-plugin.schema.json`. Do not add a `$schema` field to the manifest; connect the schema in your editor's settings instead, as the template does for VS Code.

## 3. Declarative contributions

### Assistant

```json
"contributes": {
  "agents": [
    { "id": "aider", "name": "Aider", "commands": ["aider"], "args": [], "icon": "M12 3 21 12 12 21 3 12Z",
      "install": "https://aider.chat/docs/install.html" }
  ]
}
```

`commands` holds 1–4 executable names, tried in order on `PATH`. Paths are not accepted: like the built-in assistants, a plugin assistant is a CLI the user installed. `args` holds up to 16 fixed arguments of at most 200 characters each. `icon` is optional: the `d` attribute of one SVG path on a 24 grid, at most 4000 characters.

`install` is optional: the `https://` address of a page with install instructions, at most 300 characters. Its host must be a domain name: an IP address in any notation, `localhost`, a name ending in `.localhost`, a single-label name such as `intranet`, and a user name before the host (also an empty one, `https://@host`) are rejected. A name in another script is judged by its punycode form (`xn--…`). When none of the `commands` is found, the session offers 「安装说明 · <host>」, which opens that page in the browser; the host name is on the button so that the user sees where the page is before opening it. AgentTerm shows and opens the address; it downloads and runs nothing.

Besides the user's `PATH`, AgentTerm looks in the usual per-user install directories (Homebrew, npm, pnpm, Volta, Bun, nvm, Go, Cargo, .NET tools, Deno, mise and asdf shims and others), so a CLI is found even when the application was started from the Finder. A plugin cannot add directories to that list.

A plugin assistant reports three states: online, notification (terminal bell) and exited.

### Language server

```json
"contributes": {
  "languageServers": [
    { "id": "kotlin", "languages": ["kotlin"], "commands": ["kotlin-language-server"], "args": [], "options": {} }
  ]
}
```

`languages` are Monaco language ids. `commands`, `args` and the optional `install` follow the same rules as for assistants; the install link is offered wherever the server is shown as not installed. `options` is passed to the server when it starts. AgentTerm takes four things from a language server, each only when the server declares it in its `initialize` reply: semantic highlighting (`semanticTokensProvider.full`), diagnostics (`textDocument/publishDiagnostics`, nothing to declare), hover (`hoverProvider`) and go to definition (`definitionProvider`). A server that only publishes diagnostics is therefore enough. Capabilities registered later with `client/registerCapability` are not picked up, positions must be UTF-16, and go to definition only opens files inside the project directory. Completion, formatting, rename and references are not used. The user turns language servers on per project. Languages that a built-in server covers (C, C++, Objective-C, Swift, Go, Rust, Python) cannot be replaced.

### Theme

```json
"contributes": {
  "themes": [
    { "id": "dusk", "name": "Dusk", "appearance": "dark",
      "colors": { "bg": "#17161f", "ink": "#e8e5f0", "accent": "#e9b872" },
      "terminal": { "background": "#17161f", "foreground": "#e4e1ec", "cursor": "#e9b872" },
      "editor": { "comment": "#8d8aa0", "keyword": "#c9a3e8" } }
  ]
}
```

`appearance` is `dark` or `light`. A light theme also switches the colours the app keeps for itself (warning amber, diff red and green, shadows, scrollbars, the editor's and the terminal's defaults) to a set made for light surfaces, so you only need to name the colours you want to change. For a light theme keep `muted` at 6:1 or more against `bg`: much of the secondary text is `muted` mixed towards `line`. Keys: `colors` has `bg`, `side`, `panel`, `tile`, `line`, `muted`, `ink`, `accent`, `red`, `green`; `terminal` has `background`, `foreground`, `cursor` and `ansi` (16 colours); `editor` has `comment`, `keyword`, `string`, `number`, `type`, `function`, `variable`. Values are `#rgb`, `#rrggbb` or `#rrggbbaa` only: no CSS, no `url()`, no fonts. A key you leave out keeps the built-in colour of that appearance. Light themes need AgentTerm 0.4.0 or later: set `engines.agentterm` to `>=0.4.0`. [theme-github-light](../examples/theme-github-light) is a complete light example.

### Snippet

```json
"contributes": {
  "snippets": [
    { "id": "test-watch", "title": "Tests (watch mode)", "command": "npm test -- --watch" }
  ]
}
```

Snippets appear in the search panel. Choosing one fills it in at the prompt of the current session and does not press Return. `command` is one line of at most 500 characters without control characters.

A snippet can do more with these optional fields:

```json
{ "id": "port-in-use", "title": "What listens on a port", "group": "System",
  "description": "Lists the process that has the TCP port open.",
  "command": "lsof -nP -iTCP:{{port}} -sTCP:LISTEN",
  "params": [ { "name": "port", "label": "Port", "default": "3000" } ] }
```

```json
{ "id": "review", "title": "Review my uncommitted changes", "group": "Prompts", "target": "agent",
  "text": "Please review the uncommitted changes.\nRead git diff first and list real problems only.\nDo not edit any file yet." }
```

- `text` replaces `command` when the snippet spans lines: at most 4000 characters, line feeds (`\n`) and tabs allowed, no other control characters and no `\r`. Write exactly one of `command` and `text`. A multi-line snippet arrives as one bracketed paste, so a shell does not run it line by line, and the line break at the end is dropped. If the program in the terminal has not switched bracketed paste on, AgentTerm refuses to fill in a multi-line snippet and says so. In an assistant's session every snippet arrives as one bracketed paste, a single line too, and is refused without that mode, because an assistant reads each character as a key. A snippet is also not filled in while the assistant waits for an answer (an approval, or a notification it raised): even one character could be that answer. After a notification the user presses Return in that session once, and snippets are taken again.
- `target` says which session takes the snippet: `shell` (the default) a shell prompt, `agent` the input of an assistant (a prompt), `any` either. AgentTerm looks at the current session, then at the other half of a split, and tells the user when neither fits.
- `params` declares up to 8 placeholders. Each has a `name` (letters, digits and `_`, starting with a letter), and optionally a `label` and a `default`. `{{name}}` in the snippet is replaced by what the user types into a small form (Return confirms, Esc cancels). Control characters are removed from the values. Every placeholder must be declared and every parameter used. Braces around anything else, like `{{.Names}}`, are ordinary text.
- `description` (one line, at most 200 characters) and `group` (a label of at most 30 characters) are shown under the title and searched, so a pack of many snippets stays easy to find.

Plugins that use `text`, `target`, `params`, `description`, `group` or `install` need the AgentTerm version that introduced them; set `engines.agentterm` accordingly, because older versions reject unknown fields.

### Session template

```json
"contributes": {
  "templates": [
    { "id": "agent-and-tests", "name": "Assistant + tests",
      "sessions": [ { "agent": "claude", "title": "Assistant" }, { "agent": "shell", "title": "Tests" } ],
      "split": true }
  ]
}
```

`sessions` has 1–4 items. `agent` is a built-in assistant (`claude`, `codex`, `gemini`, `grok`, `shell`) or the `id` of an assistant in the same plugin. With `split`, the first two sessions are shown side by side. A template creates sessions and types nothing into them.

## 4. Plugins with code

```json
{
  "main": "main.js",
  "panels": [ { "id": "board", "title": "Board", "entry": "panel.html" } ],
  "permissions": [ "sessions:read", "notifications" ],
  "contributes": { "commands": [ { "id": "refresh", "title": "Board: refresh" } ] }
}
```

### Where it runs

- `main` runs in a hidden, sandboxed window that belongs to the plugin: no Node.js, a session of its own that is not kept on disk, every browser permission request denied, no pop-ups or navigation. Pages are served with a content security policy that allows scripts and styles from the plugin's own files only, so scripts must be separate files.
- The window's only way out is the global object `agentterm`. Every call returns a Promise. AgentTerm decides which plugin is calling from the window the call came from, then checks the permissions the user granted.
- Each panel is a tab in the work panel, shown in a frame that allows scripts only. A panel has no `agentterm` object. It exchanges structured-cloneable data with its own host through `postMessage`, at most 256 KiB a message, forwarded unchanged by the main window.
- When a panel loads and whenever the interface colours change, the panel receives `{ agentterm: "theme", colors: { bg, side, panel, tile, line, muted, ink, accent, red, green } }` with the ten colours in use (hex strings; a key that cannot be read is left out). Messages with an `agentterm` property come from the application; all others come from your own host.
- To let the host act on a click, post with `window.parent.postMessage(data, { targetOrigin: "*", includeUserActivation: true })`. The browser then tells AgentTerm whether the user has just interacted with the panel, which a script cannot fake. Navigation (below) works only after such a message or after the user chose one of the plugin's commands.
- The host is stopped and the plugin disabled when it crashes, blocks for more than 10 seconds in one call, or has been restarted 3 times in 5 minutes.
- No interface starts a process, reads or writes outside a session's project directory, reads another plugin's data, or returns credentials.

### Interfaces and permissions

| Permission | Interfaces | Note |
| --- | --- | --- |
| none needed | `agentterm.plugin` (`id`, `version`), `agentterm.storage.get/set/delete/keys`, `agentterm.panel.post(panelId, data)`, `agentterm.panel.onMessage(cb)`, `agentterm.commands.register(id, handler)` | Storage is 1 MiB per plugin. A command needs a title under `contributes.commands` |
| `sessions:read` | `agentterm.sessions.list()`, `agentterm.sessions.onChange(cb)` | Each session: `id`, `title`, `agent`, `status`, `project` (display name), `branch` (current Git branch, `""` when unknown), `worktree` (boolean), `since` (time in ms when it entered the current state), `created` (ms), `cwd` (the shell's directory relative to the project, `""` at the root or when unknown). No terminal content, no full paths |
| `terminal:read` | `agentterm.terminal.onOutput(sessionId, cb)`, `agentterm.terminal.tail(sessionId, lines)` | Everything printed in the terminal, which may include secrets. Highlighted in the install dialog |
| `terminal:write` | `agentterm.terminal.send(sessionId, text)`, and `terminal.fill` | Types into the session like the user, so it can run any command. Highlighted |
| `terminal:fill` | `agentterm.terminal.fill(sessionId, text)` | Pastes text at the prompt and never submits it; the user reads it and presses Return. Only right after the user acted on the plugin. Weaker than `terminal:write` |
| `navigate` | `agentterm.sessions.focus(sessionId)`, `agentterm.editor.open(sessionId, path, { line, column })` | Switch to a session, or open a file of its project in the editor. Only right after the user acted on the plugin |
| `workspace:read` | `agentterm.workspace.list(sessionId, dir)`, `agentterm.workspace.read(sessionId, path)` | Inside that session's project directory only |
| `workspace:write` | `agentterm.workspace.write(sessionId, path, text)` | Same boundary. Highlighted |
| `git:read` | `agentterm.git.status(sessionId)`, `agentterm.git.diff(sessionId, path)` | Read only |
| `notifications` | `agentterm.notify(title, body, sessionId?)` | At most 6 a minute per plugin. With `sessionId` (needs `sessions:read` too), clicking the notification brings the window forward and shows that session |
| `network:<host>` | `fetch` in the host to that host, `https` only | Complete host name, no wildcard, at most 8. Highlighted |

Permissions are granted once, in the install dialog. A permission added by a later version is confirmed again on update. A call without its permission is rejected.

**Navigation.** `sessions.focus` and `editor.open` work once within 2 seconds after the user acted on the plugin: a panel message posted with `includeUserActivation: true` after a click or key press, or one of the plugin's commands chosen in the search panel. There is also a limit of 5 in 10 seconds. Otherwise the call is rejected, so a plugin running in the background cannot change what the user is looking at.

One act of the user buys one operation: one navigation, or one `terminal.fill` for a plugin that has only `terminal:fill`, not one of each. Do it at once, in the handler of the message or command. After the act is used, what the panel reports during the next 2 seconds does not count. The reason is that the browser calls a click recent for about five seconds, and every message the panel posts in that time says so again; AgentTerm cannot tell whether two messages come from the same click. A panel that keeps posting can therefore get at most three operations out of one click (about 0, 2 and 4 seconds after it). Do not build on that: plan for one operation per click. A command chosen in the search panel is not subject to the 2 second pause and is good for exactly one operation.

Navigation does not raise the window and is ignored while a dialog is open. `path` is relative to the project, with the same rules as `workspace.read` (no absolute path, `..`, backslash or `.git`) and without control characters or bidirectional control characters, since the path is shown to the user when it cannot be opened; `line` and `column` start at 1. `editor.open` resolves to `true` when the request was accepted, whether or not the file exists: a file that cannot be opened is reported to the user only.

**Fill.** `terminal.fill` takes 1–4000 characters. AgentTerm replaces every control character except tab and newline with a space, removes trailing newlines and sends the text as one bracketed paste, so it cannot press Return or send an escape sequence. The call is rejected when the session is not running, is waiting for an approval (status `approval`: a single key could be the answer), or the program in the terminal has not turned bracketed paste on (then a newline would submit). Sessions the window has not shown yet count as not having it on.

A plugin that has `terminal:fill` without `terminal:write` can fill only right after the user acted on it, under the rules given for navigation and out of the same allowance; otherwise the call is rejected with 「只能在用户刚操作过本插件的面板或命令之后填入文字。」. The text then arrives when the user asked for it and not while they are typing. A call with invalid arguments does not use the act up; a valid call that is rejected for one of the reasons above does. A plugin with `terminal:write` may type anything anyway, so its `terminal.fill` needs no act of the user.

Ask for as few as the plugin needs, and say in your README why each is needed. The [panel example](../examples/panel-example/) is a complete code plugin in about 100 lines.

## 5. Validate and pack

Node.js 22 or later, no dependencies:

```sh
node tools/validate.mjs plugin
node tools/pack.mjs plugin dist
```

`validate.mjs` checks the manifest against every rule above, that the files named by `main` and `panels` exist, that there are no symbolic links, and the size limits. Problems are printed as `<field>: <reason>`. On success it prints what the install dialog will show: contributions, commands that would be started, permissions.

`pack.mjs` validates, then writes `dist/agentterm-plugin.tgz` and `dist/agentterm-plugin.tgz.sha256`. It leaves out `.git`, `.github`, `node_modules` and dot files. The archive is reproducible with the same Node.js version: entries are sorted and carry no times or owners.

| Limit | Value |
| --- | --- |
| Package | 20 MiB |
| Unpacked | 64 MiB |
| Files and directories | 2000 |
| One file | 16 MiB |

Use `pack.mjs` rather than the system `tar`. AgentTerm accepts regular files and directories only and rejects anything else in the archive.

To try it before a release, open the Plugins panel in AgentTerm, go to "按地址安装" (install by address) and choose "从本机目录加载…" (load from a local folder), then pick the `plugin` folder. AgentTerm validates the manifest, asks you to confirm, and copies the folder; load it again after each change.

## 6. Publish

Commit, then tag the version in the manifest and push the tag:

```sh
git tag v1.2.0
git push origin v1.2.0
```

The template's release workflow validates, confirms that the tag is `v<version>` and that `id` is the repository, packs, records build provenance for the package, and creates the release with both files. AgentTerm does not verify the provenance yet; anyone can check it with `gh attestation verify agentterm-plugin.tgz --repo <owner>/<repository>`.

The plugin can now be installed by address: in the 「插件」 tab choose 「按地址安装」 and enter the repository URL. AgentTerm downloads the latest release, checks the SHA-256, the package rules, that `id` is the repository, the version and `engines`, then shows the confirmation dialog.

A version with a suffix (`1.2.0-beta.1`) becomes a GitHub pre-release. "Latest release" skips pre-releases, so they are not installable and not indexed.

## 7. Get listed

Open a pull request on the [index repository](https://github.com/AgentTerm/agentterm-plugins) adding `plugins/<owner>__<repository>.json`:

```json
{ "id": "octo/agentterm-kotlin", "repository": "https://github.com/octo/agentterm-kotlin", "tier": "listed" }
```

The "Review submission" check reads the latest release and lists the contributions, commands and permissions on its summary page. A maintainer reviews it; the criteria are in that repository's README. Private repositories are not supported.

## 8. Update

Raise `version`, tag, push. The index picks up the new release within the hour. Users update from the 「插件」 tab; AgentTerm does not check or update in the background. After a successful update the old version's directory is removed. Uninstalling removes the plugin's files, its record and its stored data.

## 9. Common mistakes

| Mistake | Fix |
| --- | --- |
| `id` still names the template | Set it to `<owner>/<repository>` of your repository |
| `"version": "v1.0.0"` | `1.0.0`. Only the tag has the `v` |
| Tag and manifest version differ | Raise the manifest version, commit, then tag. A pushed tag cannot be reused |
| A path in `commands` | Executable names only |
| `$schema`, `keywords` or other extra fields | Remove them; unknown fields are rejected |
| A line break in a snippet's `command` | Use `text` for several lines; `command` is one line |
| `{{name}}` without a matching entry in `params` | Declare it, or remove the placeholder |
| A light theme, colour names or `rgb()` | Dark only, hexadecimal colours only |
| `panels` or `permissions` without `main` | They belong to code plugins |
| Inline `<script>` in a panel | Put the script in its own file |
| Calling `agentterm` from a panel | Ask the host with `postMessage` |
| `network:*.example.com` or `network:https://…` | The complete host name only |
| Package built with `tar` | Use `pack.mjs` |
| A release created by hand without the two files | Push a tag and let the workflow create it |

More messages and fixes are in the template's [`errors.md`](../template/.claude/skills/agentterm-plugin/reference/errors.md).
