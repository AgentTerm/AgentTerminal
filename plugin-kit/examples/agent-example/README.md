# Aider (example)

An AgentTerm plugin that adds one assistant, [Aider](https://github.com/Aider-AI/aider), and a session template that opens it next to a shell. It shows the `agents` and `templates` contributions. No plugin code runs.

- `contributes.agents`: the `commands` list holds the executable name `aider`. AgentTerm looks it up on your `PATH` and starts it with no arguments. The plugin does not install Aider; install and configure it yourself.
- `install` is the address of Aider's install instructions. When `aider` is not found, AgentTerm offers to open that page in the browser. It downloads and runs nothing.
- The icon is a plain diamond drawn for this example. It is not Aider's logo.
- A plugin assistant shows three states: online, notification (terminal bell) and exited.
- `contributes.templates`: "Aider + Shell" opens the two sessions side by side. A template creates sessions and types nothing into them.

Aider is a third-party project. This example is not affiliated with or endorsed by it.

## Use it as a repository

This directory is laid out as a repository root: `plugin/` is what ships, `tools/` and `.github/workflows/` are the same as in the [plugin template](https://github.com/AgentTerm/agentterm-plugin-template). Copy it as it is into a new repository named `agentterm-agent-example`, replace `AgentTerm` in `plugin/agentterm-plugin.json` with the owner, then:

```sh
node tools/validate.mjs plugin
node tools/pack.mjs plugin dist
git tag v1.1.0 && git push origin v1.1.0
```

MIT licence. 中文：这个目录按仓库根目录组织，原样拷进名为 `agentterm-agent-example` 的新仓库，把清单里的 `AgentTerm` 换成所有者即可校验、打包、打标签发布。
