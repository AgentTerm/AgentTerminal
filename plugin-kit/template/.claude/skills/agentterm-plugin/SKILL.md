---
name: agentterm-plugin
description: Write, validate, package and publish a plugin for AgentTerm (the open-source terminal workbench). Use when the user wants to add an assistant, language server, theme, command snippet, session template, or a sandboxed code plugin with a panel to AgentTerm, edit agentterm-plugin.json, fix a validation error from tools/validate.mjs, cut a plugin release, or submit a plugin to the AgentTerm plugin index.
---

# AgentTerm plugin

This repository is one AgentTerm plugin. Everything that ships is in `plugin/`. The manifest is `plugin/agentterm-plugin.json`. The rules come from the AgentTerm plugin specification, version 1 (a draft that targets AgentTerm 0.3.0); `tools/validate.mjs` enforces them. When this file and the validator disagree, the validator is right.

Work through the steps in order. Do not invent manifest fields, permissions or `agentterm.*` calls: anything not listed in `reference/` does not exist, and unknown fields make the plugin fail to install.

## 1. Find out what the plugin contributes

Ask the user if it is not clear. Pick the smallest kind that does the job.

| The user wants | Use | Runs plugin code |
| --- | --- | --- |
| Another assistant CLI in the list of assistants | `contributes.agents` | no |
| Semantic highlighting, diagnostics, hover and go to definition for a language from a language server | `contributes.languageServers` | no |
| Colours for the interface, terminal and editor | `contributes.themes` | no |
| Ready-made commands, or prompts for assistants, in the search panel | `contributes.snippets` | no |
| A preset of sessions opened together | `contributes.templates` | no |
| A panel in the work area, reactions to session changes, notifications, reading or writing project files | `main` + `panels` + `permissions` | yes |

Prefer declarative contributions. A plugin with `main` runs code, needs permissions, and gets a closer review.

Things a plugin cannot do in version 1, whatever the user asks: start a process, load a native module, inject script or style into the main window, read files outside a session's project directory, use the network without a `network:<host>` permission, ship a light theme.

## 2. Write the manifest

Edit `plugin/agentterm-plugin.json`. Field rules are in [reference/manifest.md](reference/manifest.md).

- `id` must be `<GitHub owner>/<repository>` of **this** repository. Get it with `git remote get-url origin`. AgentTerm only installs a plugin from the repository its `id` names.
- `version` is `MAJOR.MINOR.PATCH`, no `v`.
- `engines.agentterm` is `">=0.3.0"` unless the user needs a newer version.
- Do not add `$schema` or any other field the reference does not list.
- `commands` in agents and language servers are executable names looked up on `PATH`, never paths. The plugin does not install the CLI; say so in the description and the README.

For a code plugin also read [reference/permissions.md](reference/permissions.md). Ask for the fewest permissions that work and tell the user what each one lets the plugin do. Write `main` as a plain script with no build step. Panels have no `agentterm` object; they talk to the host with `postMessage`.

## 3. Validate and pack locally

Needs Node.js 22 or later. No `npm install`.

```sh
node tools/validate.mjs plugin
node tools/pack.mjs plugin dist
```

`validate.mjs` prints one line per problem as `<field>: <reason>` and exits 1. Fix each one; [reference/errors.md](reference/errors.md) explains the common ones. `pack.mjs` validates again and writes `dist/agentterm-plugin.tgz` and `dist/agentterm-plugin.tgz.sha256`. `dist/` is ignored by Git.

To check what the release workflow will check:

```sh
node tools/validate.mjs plugin --repository <owner>/<repository> --tag v<version>
```

Always build the package with `pack.mjs`. Archives made by the system `tar` can contain entries AgentTerm rejects.

## 4. Try it in AgentTerm

**Trying a plugin before a release is done by the user in the app**: Plugins panel → "按地址安装" → "从本机目录加载…", then pick the `plugin` folder. AgentTerm validates it, asks for confirmation and copies it; it must be loaded again after each change. A local `.tgz` cannot be installed. Never copy files into AgentTerm's data directory yourself.

What you can do before publishing: run the two commands above, and read the summary `validate.mjs` prints (contributions, commands that would be started, permissions). That is the same information the install dialog shows.

To try it in the application, publish a release (step 5) and then, in AgentTerm 0.3.0 or later, open the 「插件」 tab in the work panel, choose 「按地址安装」 and enter `https://github.com/<owner>/<repository>`. The plugin is shown as unlisted (「未收录」) until it is in the index. Use a low version such as `0.1.0` for the first tries and raise the version for every new attempt: a tag cannot be reused.

## 5. Publish

1. Commit everything. `.github/workflows/check.yml` must pass on the default branch.
2. Make sure `version` in the manifest is the version to release.
3. Tag and push. Ask the user before pushing; a release is public.

   ```sh
   git tag v<version>
   git push origin v<version>
   ```

`.github/workflows/release.yml` then validates, checks that the tag is `v<version>` and the `id` is this repository, packs, records build provenance, and creates the release with `agentterm-plugin.tgz` and `agentterm-plugin.tgz.sha256`.

A version with a suffix, such as `1.2.0-beta.1`, becomes a GitHub pre-release. AgentTerm and the index read the latest release, which skips pre-releases, so a pre-release cannot be installed. Use plain versions for anything users should get.

## 6. Ask for listing in the index

Optional. Unlisted plugins can still be installed by address.

Open a pull request on `https://github.com/AgentTerm/agentterm-plugins` that adds one file, `plugins/<owner>__<repository>.json`:

```json
{
  "id": "<owner>/<repository>",
  "repository": "https://github.com/<owner>/<repository>",
  "tier": "listed"
}
```

The "Review submission" check reads the latest release and lists the contributions, commands and permissions on its summary page. A maintainer reviews it. Only submit once; later releases are picked up within the hour.

## 7. Update

Change the plugin, raise `version`, tag `v<version>`, push the tag. Users update from the 「插件」 tab; AgentTerm does not update plugins in the background. If the new version asks for a permission the old one did not have, users are asked to confirm again.
