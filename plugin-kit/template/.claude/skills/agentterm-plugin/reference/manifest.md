# Manifest reference

`agentterm-plugin.json` sits at the root of the package (`plugin/` in this repository). It is JSON: no comments, no trailing commas. It must be at most 256 KiB. Unknown top-level fields and unknown keys under `contributes` are rejected.

## Top level

| Field | Required | Rule |
| --- | --- | --- |
| `manifestVersion` | yes | The number `1` |
| `id` | yes | `<GitHub owner>/<repository>`. Pattern `^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})/[A-Za-z0-9._-]{1,100}$`. Compared without regard to case. Must be the repository the plugin is released from |
| `name` | yes | 1–60 characters |
| `version` | yes | `MAJOR.MINOR.PATCH`, optional `-prerelease` suffix, no `v` prefix |
| `description` | yes | 1–200 characters |
| `author` | no | String |
| `license` | no | String |
| `homepage` | no | Must start with `https://` |
| `engines` | yes | `{ "agentterm": ">=0.3.0" }`. Only `>=` followed by a full version |
| `contributes` | no | Object, see below |
| `main` | no | Path of the host script. Without it the plugin is declarative |
| `panels` | no | Array of `{ "id", "title", "entry" }`. Needs `main` |
| `permissions` | no | Array of strings, see `permissions.md`. Needs `main` |

Paths (`main`, `panels[].entry`) are relative to the package root. They must not contain `..`, start with `/`, or contain a backslash, and the file must exist.

Every contribution and panel has an `id` matching `^[a-z0-9][a-z0-9-]{0,39}$`. Contribution ids are unique inside the plugin, across all kinds.

## `contributes.agents`

```json
{ "id": "aider", "name": "Aider", "commands": ["aider"], "args": [], "icon": "M4 4h16v16H4z" }
```

| Field | Required | Rule |
| --- | --- | --- |
| `name` | yes | Shown in the list of assistants |
| `commands` | yes | 1–4 executable names, tried in order on `PATH`. Each matches `^[A-Za-z0-9._-]{1,64}$`. No paths |
| `args` | no | 0–16 strings, each at most 200 characters |
| `icon` | no | The `d` attribute of one SVG path on a 24 grid. Path command letters, numbers, spaces, commas, dots and signs only. At most 4000 characters |

The id cannot be `claude`, `codex`, `gemini`, `grok` or `shell`. A plugin assistant shows three states only: online, notification (terminal bell), exited.

## `contributes.languageServers`

```json
{ "id": "kotlin", "languages": ["kotlin"], "commands": ["kotlin-language-server"], "args": [], "options": {} }
```

| Field | Required | Rule |
| --- | --- | --- |
| `languages` | yes | Monaco language ids, at least one. Not `c`, `cpp`, `objective-c`, `swift`, `go`, `rust` or `python`: the built-in servers cover those and cannot be replaced |
| `commands` | yes | Same rule as for agents |
| `args` | no | Same rule as for agents |
| `options` | no | Object passed to the server as initialization options |

The server speaks LSP over standard input and output. AgentTerm uses it for semantic highlighting, diagnostics, hover and go to definition, each when the server declares it in its `initialize` reply (diagnostics need no declaration); capabilities registered dynamically are not picked up. The user turns language servers on per project.

## `contributes.themes`

```json
{ "id": "dawn", "name": "Dawn", "appearance": "dark",
  "colors": { "bg": "#071e24", "side": "#0c2329", "panel": "#0a1f25", "tile": "#112e35", "line": "#1a3b44",
              "muted": "#a2bcba", "ink": "#e3f0eb", "accent": "#50f9bf", "red": "#ff938b", "green": "#61f6c3" },
  "terminal": { "background": "#071e24", "foreground": "#deeee7", "cursor": "#50f9bf", "ansi": ["…16 colours…"] },
  "editor": { "comment": "#739897", "keyword": "#c4a7ff", "string": "#a5e8a0", "number": "#ffd37a",
              "type": "#88cbff", "function": "#50f9bf", "variable": "#e3f0eb" } }
```

- `appearance` must be `"dark"`.
- `colors` keys: `bg`, `side`, `panel`, `tile`, `line`, `muted`, `ink`, `accent`, `red`, `green`.
- `terminal` keys: `background`, `foreground`, `cursor`, `ansi` (exactly 16 colours: the 8 normal ones, then the 8 bright ones).
- `editor` keys: `comment`, `keyword`, `string`, `number`, `type`, `function`, `variable`.
- Every value is `#rgb`, `#rrggbb` or `#rrggbbaa`. No colour names, no CSS, no `url()`, no fonts.
- `colors`, `terminal`, `editor` and each key in them are optional. A missing key keeps the built-in colour.

## `contributes.snippets`

```json
{ "id": "test-watch", "title": "Tests (watch mode)", "command": "npm test -- --watch" }
```

`command` is one line, at most 500 characters, with no control characters (no tab, no newline). It is typed at the prompt of the current shell session. Return is not pressed; the user runs it.

## `contributes.templates`

```json
{ "id": "agent-and-tests", "name": "Assistant + tests",
  "sessions": [ { "agent": "claude", "title": "Assistant" }, { "agent": "shell", "title": "Tests" } ], "split": true }
```

`sessions` has 1–4 items. `agent` is `claude`, `codex`, `gemini`, `grok`, `shell`, or the `id` of an agent contributed by this same plugin. With `"split": true` the first two sessions are shown side by side. A template only creates sessions. It cannot type anything into them.

## `contributes.commands` (code plugins only)

```json
{ "id": "sync", "title": "Sync the board" }
```

Appears in the search panel. Choosing it calls the handler the host registered with `agentterm.commands.register("sync", handler)`. Needs `main`.

## `panels` (code plugins only)

```json
"panels": [ { "id": "board", "title": "Board", "entry": "panel.html" } ]
```

Each panel is a tab in the work panel, shown in a sandboxed frame that allows scripts only.

## Package limits

| Limit | Value |
| --- | --- |
| `agentterm-plugin.tgz` | 20 MiB |
| Unpacked | 64 MiB |
| Files and directories | 2000 |
| One file | 16 MiB |

Only regular files and directories. No symbolic links. `pack.mjs` leaves out `.git`, `.github`, `node_modules` and dot files (unless the manifest names one).
