# Everyday snippets (example)

An AgentTerm plugin with eight command snippets for Git, npm, files and ports. It shows the `snippets` contribution. No plugin code runs.

A snippet appears in the search panel. Choosing one types its command at the prompt of the current shell session. Return is not pressed: you read the command, change it if you like, and run it yourself.

Each command is one line of at most 500 characters. The last two use `du`, `sort -h` and `lsof`, which exist on macOS and most Linux systems but not in PowerShell.

## Use it as a repository

This directory is laid out as a repository root: `plugin/` is what ships, `tools/` and `.github/workflows/` are the same as in the [plugin template](https://github.com/AgentTerm/agentterm-plugin-template). Copy it as it is into a new repository named `agentterm-snippets-example`, replace `AgentTerm` in `plugin/agentterm-plugin.json` with the owner, then:

```sh
node tools/validate.mjs plugin
node tools/pack.mjs plugin dist
git tag v1.0.0 && git push origin v1.0.0
```

MIT licence. 中文：这个目录按仓库根目录组织，原样拷进名为 `agentterm-snippets-example` 的新仓库，把清单里的 `AgentTerm` 换成所有者即可校验、打包、打标签发布。
