# Common errors

Messages from `node tools/validate.mjs plugin` have the form `<field>: <reason>`.

| Message | Cause and fix |
| --- | --- |
| `agentterm-plugin.json: not found` | The directory given is not the package root. In this repository it is `plugin` |
| `agentterm-plugin.json: not valid JSON` | A comment, a trailing comma or a missing quote. The manifest is strict JSON |
| `<name>: unknown field` | A field the specification does not have, often `$schema`, `keywords` or `repository`. Remove it |
| `id: is required and must be "<GitHub owner>/<repository>"` | Use the owner and name from `git remote get-url origin`, with one `/` |
| `id: "…" must equal the repository it is released from` | The `id` is still the template's, or the repository was renamed. Set it to this repository |
| `version: must not start with "v"` | Write `1.2.0`. Only the Git tag has the `v` |
| `version: the tag is "…" but the manifest says "…"` | Raise `version` in the manifest, commit, then tag `v<version>`. A pushed tag cannot be reused: pick the next version |
| `engines.agentterm: … must look like ">=0.3.0"` | Only `>=` with a full three-part version. No `^`, `~`, spaces or ranges |
| `…commands[0]: must be an executable name …, not a path` | Write `aider`, not `/usr/local/bin/aider` or `./aider`. The CLI must be on the user's `PATH` |
| `…languages[0]: "…" is covered by a built-in language server` | C, C++, Objective-C, Swift, Go, Rust and Python cannot be replaced by a plugin |
| `…appearance: must be "dark" or "light"` | `appearance` is required and takes one of these two values |
| `…colors.bg: must be #rgb, #rrggbb or #rrggbbaa` | No colour names, `rgb()`, variables or CSS |
| `…terminal.ansi: must be an array of exactly 16 colours` | 8 normal colours then 8 bright ones |
| `…command: must be a single line without control characters` | `command` is one line. Use `text` for several lines, or join steps with `&&`; replace tabs with spaces |
| `…: needs exactly one of "command" (one line) or "text" (may span lines)` | A snippet has one of the two, never both |
| `…: placeholder {{name}} is not declared in params` / `parameter "name" is not used in the snippet` | Placeholders and `params` must match one to one |
| `…install: must be an https:// URL of at most 300 characters` | A plain `https://` address of the install page. No `http://`, spaces or credentials |
| `…sessions[0].agent: must be a built-in assistant … or the id of an agent in this plugin` | A template cannot use an assistant from another plugin |
| `"…" is already used by …` | Two contributions share an id. Ids are unique across the whole plugin |
| `main: file "…" is not in the package` | The file is missing, misspelt, or outside `plugin/`. Names are case-sensitive |
| `contributes.commands: needs "main"` / `panels: needs "main"` / `permissions: needs "main"` | These only make sense for a code plugin. Add `main` or remove them |
| `permissions[0]: unknown permission "…"` | Only the names in `permissions.md` exist |
| `permissions[0]: network:<host> needs a complete lowercase host name…` | `network:api.example.com`. No `https://`, port, path, `*` or IP address |
| `…: symbolic links are not allowed` | Replace the link with a copy of the file |
| `…: larger than 16 MiB` / `package: files add up to more than 64 MiB` | Remove large assets |

## After publishing

| Symptom | Cause and fix |
| --- | --- |
| The Release workflow fails at "Validate and pack" | One of the messages above. Fix it, raise the version, push a new tag |
| The Check workflow fails right after creating the repository from the template | The `id` still names the template. Set it to this repository |
| The index check says `the repository has no published release` | The release is a draft or a pre-release (a version with a `-suffix`). Publish a plain version |
| The index check says `release … has no agentterm-plugin.tgz` | The release was made by hand. Push a tag and let the workflow create it |
| The index check says `SHA-256 does not match` | An asset was replaced by hand after the release. Publish a new version |
| AgentTerm refuses to install: the version does not meet `engines` | The user's AgentTerm is older than `engines.agentterm` |
| A panel stays empty | Scripts must be separate files (`<script src="panel.js">`); inline scripts are blocked. The panel has no `agentterm` object: it must ask the host with `postMessage` |
| A call is rejected with 「插件没有 … 权限」 | The permission is missing from `permissions`, or the user installed an older version without it |
