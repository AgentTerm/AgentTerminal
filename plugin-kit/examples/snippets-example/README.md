# Everyday snippets (example)

An AgentTerm plugin with nine command snippets for Git, npm, files and ports, and two prompts for assistants. It shows the `snippets` contribution. No plugin code runs.

A snippet appears in the search panel with its group and description, and both are searched. Choosing one fills it in at the prompt of the current session. Return is not pressed: you read it, change it if you like, and run or send it yourself.

- **One line or several.** `command` is one line of at most 500 characters. `text` may span lines (at most 4000 characters) and arrives as one paste, so a shell does not run it line by line.
- **Parameters.** "Git: new branch from the latest main" and "Network: what listens on a port" contain `{{name}}` placeholders declared in `params`. AgentTerm asks for the values in a small form before filling the snippet in.
- **Prompts for assistants.** The two snippets in the "Prompts" group have `"target": "agent"`: they go to the input of an assistant session, not to a shell. The prompts were written for this example.

`du`, `sort -h` and `lsof` exist on macOS and most Linux systems but not in PowerShell.

## Use it as a repository

This directory is laid out as a repository root: `plugin/` is what ships, `tools/` and `.github/workflows/` are the same as in the [plugin template](https://github.com/AgentTerm/agentterm-plugin-template). Copy it as it is into a new repository named `agentterm-snippets-example`, replace `AgentTerm` in `plugin/agentterm-plugin.json` with the owner, then:

```sh
node tools/validate.mjs plugin
node tools/pack.mjs plugin dist
git tag v1.1.0 && git push origin v1.1.0
```

MIT licence. 中文：这个目录按仓库根目录组织，原样拷进名为 `agentterm-snippets-example` 的新仓库，把清单里的 `AgentTerm` 换成所有者即可校验、打包、打标签发布。
