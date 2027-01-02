# AgentTerm plugin template

[English](#english) · [简体中文](#简体中文)

## English

A starting point for an [AgentTerm](https://github.com/AgentTerm/AgentTerminal) plugin. It holds a small working plugin (one command snippet), the tools that check and pack it, and workflows that publish it as a GitHub release.

Plugin support is planned for AgentTerm 0.3.0. The format is a draft until that version is released.

### From template to release in five minutes

You need Git and Node.js 22 or later. Nothing to install.

1. **Create your repository.** Press "Use this template" on GitHub and give the repository a name, for example `agentterm-my-plugin`. It must be public. Clone it.
2. **Set the identity.** In `plugin/agentterm-plugin.json` change `id` to `<your GitHub name>/<your repository>`, then `name`, `description`, `author` and `homepage`. AgentTerm only installs a plugin from the repository its `id` names, so the check workflow fails until `id` is right.
3. **Describe what you contribute.** Replace the example snippet under `contributes`. The kinds are listed below.
4. **Check and pack.**

   ```sh
   node tools/validate.mjs plugin
   node tools/pack.mjs plugin dist
   ```

   The first command prints each problem as `<field>: <reason>`. The second writes `dist/agentterm-plugin.tgz` and its `.sha256`.
5. **Release.** Commit, push, then tag the version that is in the manifest:

   ```sh
   git tag v0.1.0
   git push origin v0.1.0
   ```

   The release workflow validates again, checks that the tag matches the manifest, records build provenance and creates the release with both files attached.

Your plugin can now be installed in AgentTerm by repository address, where it is shown as unlisted. To have it appear under "Browse", [submit it to the index](https://github.com/AgentTerm/agentterm-plugins#submit-a-plugin).

To try it before a release, open the Plugins panel in AgentTerm, go to "按地址安装" (install by address) and choose "从本机目录加载…" (load from a local folder), then pick the `plugin` folder. AgentTerm validates the manifest, asks you to confirm, and copies the folder; load it again after each change.

### What a plugin can contribute

| Kind | Key | What it does |
| --- | --- | --- |
| Assistant | `contributes.agents` | Adds a CLI the user has installed to the list of assistants |
| Language server | `contributes.languageServers` | Semantic highlighting, diagnostics, hover and go to definition from a language server the user has installed |
| Theme | `contributes.themes` | Colours for the interface, terminal and editor (dark or light) |
| Snippet | `contributes.snippets` | A command, or a prompt for an assistant, in the search panel. Filled in at the prompt and not run for you |
| Session template | `contributes.templates` | Opens up to four sessions together |
| Code | `main`, `panels`, `permissions` | Script in a sandboxed window, with panels and permissions the user grants |

The first five are declarative: no plugin code runs. The full rules are in the [author guide](https://github.com/AgentTerm/AgentTerminal/blob/main/plugin-kit/docs/authoring.md), and there is a working [example of each kind](https://github.com/AgentTerm/agentterm-plugins/blob/main/official/README.md).

### What is in this repository

| Path | Content |
| --- | --- |
| `plugin/` | The plugin. Everything in here is packed; nothing outside is |
| `plugin/agentterm-plugin.json` | The manifest. Strict JSON, so it has no comments: the fields are explained in [`manifest.md`](.claude/skills/agentterm-plugin/reference/manifest.md) |
| `tools/validate.mjs`, `tools/pack.mjs`, `tools/archive.mjs` | Checker and packer. Plain Node.js, no dependencies |
| `.github/workflows/check.yml` | Validates and packs on every push and pull request |
| `.github/workflows/release.yml` | Publishes a release when you push a `v*` tag |
| `.claude/skills/agentterm-plugin/`, `AGENTS.md` | Instructions for coding agents working in this repository |
| `.vscode/settings.json` | Connects the manifest to its JSON Schema for completion in the editor |

The package is reproducible: the same files give the same bytes with the same Node.js version. Files are sorted, and times and owners are zero.

### Updating

Change the plugin, raise `version`, tag `v<version>`, push the tag. A tag cannot be reused. A version with a suffix, such as `1.0.0-beta.1`, becomes a pre-release, which AgentTerm and the index skip.

### Licence

MIT, see [LICENSE](LICENSE). Replace the copyright line with your own, or choose another licence for your plugin.

## 简体中文

这是编写 [AgentTerm](https://github.com/AgentTerm/AgentTerminal) 插件的起点：一个能用的最小插件（一条命令片段）、校验和打包它的工具，以及把它发布成 GitHub Release 的工作流。

插件功能计划随 AgentTerm 0.3.0 提供，在该版本发布前格式仍是草案。

### 五分钟从模板到发布

需要 Git 和 Node.js 22 或更高版本，不用安装任何依赖。

1. **创建仓库。** 在 GitHub 上点「Use this template」，起个名字，例如 `agentterm-my-plugin`。仓库必须公开。克隆到本地。
2. **改身份。** 把 `plugin/agentterm-plugin.json` 里的 `id` 改成 `<你的 GitHub 名>/<你的仓库名>`，再改 `name`、`description`、`author` 和 `homepage`。AgentTerm 只从 `id` 指向的仓库安装插件，所以 `id` 改对之前检查工作流会失败。
3. **写贡献内容。** 替换 `contributes` 里的示例片段。可用的种类见下表。
4. **校验并打包。**

   ```sh
   node tools/validate.mjs plugin
   node tools/pack.mjs plugin dist
   ```

   第一条命令把每个问题按「字段: 原因」列出来。第二条生成 `dist/agentterm-plugin.tgz` 和对应的 `.sha256`。
5. **发布。** 提交并推送，然后按清单里的版本打标签：

   ```sh
   git tag v0.1.0
   git push origin v0.1.0
   ```

   发布工作流会再校验一次，核对标签与清单版本一致，生成构建来源证明，创建 Release 并附上两个文件。

这时就可以在 AgentTerm 里按仓库地址安装你的插件，它会显示为「未收录」。想让它出现在「浏览」里，请[提交到索引](https://github.com/AgentTerm/agentterm-plugins#提交插件)。

发布前想试用，可以在 AgentTerm 的「插件」面板里进入「按地址安装」，点「从本机目录加载…」，选中 `plugin` 目录。AgentTerm 会校验清单、请你确认，然后复制这个目录；每次修改后重新加载一次。

### 插件能贡献什么

| 种类 | 键 | 作用 |
| --- | --- | --- |
| 助手 | `contributes.agents` | 把用户已安装的某个 CLI 加进助手列表 |
| 语言服务器 | `contributes.languageServers` | 用用户已安装的语言服务器提供语义高亮、诊断、悬停和跳转定义 |
| 主题 | `contributes.themes` | 界面、终端和编辑器的配色（目前只支持深色） |
| 命令片段 | `contributes.snippets` | 搜索面板里的一条命令或给助手的提示词，填入输入处，不替你执行 |
| 会话模板 | `contributes.templates` | 一次打开最多四个会话 |
| 代码 | `main`、`panels`、`permissions` | 在沙箱窗口里运行的脚本，可以带面板，权限由用户授予 |

前五种是声明式的，不运行插件代码。完整规则见[作者指南](https://github.com/AgentTerm/AgentTerminal/blob/main/plugin-kit/docs/authoring.zh-CN.md)，每一种都有[可运行的示例](https://github.com/AgentTerm/agentterm-plugins/blob/main/official/README.md)。

### 仓库里有什么

| 路径 | 内容 |
| --- | --- |
| `plugin/` | 插件本体。这里面的文件都会打进包里，外面的不会 |
| `plugin/agentterm-plugin.json` | 清单。它是严格的 JSON，不能写注释，字段说明在 [`manifest.md`](.claude/skills/agentterm-plugin/reference/manifest.md) |
| `tools/validate.mjs`、`tools/pack.mjs`、`tools/archive.mjs` | 校验和打包脚本，纯 Node.js，没有依赖 |
| `.github/workflows/check.yml` | 每次推送和合并请求时校验并打包 |
| `.github/workflows/release.yml` | 推送 `v*` 标签时发布 Release |
| `.claude/skills/agentterm-plugin/`、`AGENTS.md` | 给在这个仓库里工作的编程助手看的说明 |
| `.vscode/settings.json` | 把清单关联到 JSON Schema，编辑器里有补全 |

打出来的包可复现：同样的文件、同一个 Node.js 版本，得到逐字节相同的结果。文件按路径排序，时间和属主都是零。

### 更新

修改插件，提高 `version`，打 `v<版本>` 标签并推送。标签不能重复使用。带后缀的版本（如 `1.0.0-beta.1`）会成为预发布，AgentTerm 和索引都会跳过它。

### 许可证

MIT，见 [LICENSE](LICENSE)。请把版权行换成你自己的，或为你的插件另选许可证。
