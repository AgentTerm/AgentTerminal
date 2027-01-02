# Kotlin language server

An AgentTerm plugin that connects Kotlin files to [kotlin-language-server](https://github.com/fwcd/kotlin-language-server). It shows the `languageServers` contribution. No plugin code runs.

- AgentTerm looks up `kotlin-language-server` on your `PATH` and talks LSP to it over standard input and output. The plugin does not install the server.
- `install` is the address of the server's install instructions. Where AgentTerm shows the server as not installed, it offers to open that page in the browser. It downloads and runs nothing.
- AgentTerm uses a language server for semantic highlighting, diagnostics, hover and go to definition, each when the server offers it.
- Language servers read the project's build configuration, so they are off by default and turned on per project.
- This example has not been run against a real server yet; which of these appear depends on what the server offers.

kotlin-language-server is a third-party project. This example is not affiliated with or endorsed by it.

## Use it as a repository

This directory is laid out as a repository root: `plugin/` is what ships, `tools/` and `.github/workflows/` are the same as in the [plugin template](https://github.com/AgentTerm/agentterm-plugin-template). Copy it as it is into a new repository named `agentterm-kotlin-language-server`, replace `AgentTerm` in `plugin/agentterm-plugin.json` with the owner, then:

```sh
node tools/validate.mjs plugin
node tools/pack.mjs plugin dist
git tag v1.1.0 && git push origin v1.1.0
```

MIT licence. 中文：这个目录按仓库根目录组织，原样拷进名为 `agentterm-kotlin-language-server` 的新仓库，把清单里的 `AgentTerm` 换成所有者即可校验、打包、打标签发布。
