# AgentTerm plugins

[English](#english) · [简体中文](#简体中文)

## English

This repository is the index of plugins for [AgentTerm](https://github.com/AgentTerm/AgentTerminal). It holds one small file per listed plugin. A workflow reads the latest release of each plugin, checks it, and publishes one static file:

<https://AgentTerm.github.io/agentterm-plugins/index.json>

AgentTerm reads that file when you open "Browse plugins". It does not call the GitHub API and needs no account. Plugin support is planned for AgentTerm 0.3.0, and the format is a draft until that version is released.

The packages themselves stay in each plugin's own repository. This repository never hosts or rebuilds them.

### Submit a plugin

1. Build your plugin from the [template](https://github.com/AgentTerm/agentterm-plugin-template) and publish a release. The release must carry `agentterm-plugin.tgz` and `agentterm-plugin.tgz.sha256`, and its tag must be `v<version>`.
2. Open a pull request that adds one file, `plugins/<owner>__<repository>.json`:

   ```json
   {
     "id": "octo/agentterm-kotlin",
     "repository": "https://github.com/octo/agentterm-kotlin",
     "tier": "listed"
   }
   ```

3. The **Review submission** check downloads your latest release and checks it. Open its details from the pull request: the summary page lists what the plugin contributes, the commands it would start and the permissions it asks for. For a first contribution a maintainer has to start the check. Fix what it reports by publishing a new release, then push any change to the pull request (or ask a maintainer to re-run the check).
4. A maintainer reviews and merges. The plugin appears in the index within the hour.

You only submit once. Later releases are picked up by the hourly build.

If you would rather not open a pull request, use the "Submit a plugin" issue form.

### What reviewers look at

The pull request changes files under `plugins/` only. One that also touches workflows or scripts is not a submission, and its report cannot be trusted.

The automatic check must pass:

- the repository is public and the manifest `id` is that repository;
- the package passes every rule of the specification: size limits, regular files and directories only, a valid manifest, the files named by `main` and `panels` present;
- the SHA-256 in the release matches the package, and the tag matches the manifest version.

A maintainer then reads the report and, for plugins with code, the code:

- The name and description say what the plugin does. No names that pass for another project or for AgentTerm itself.
- Commands an assistant or language server contribution would start are the ones a user would expect from the description.
- Snippets do what their title says. Nothing destructive behind a harmless title.
- Every permission has a reason that follows from the plugin's purpose. `terminal:read`, `terminal:write`, `workspace:write` and `network:<host>` get the closest look.
- Code is readable source: not minified, not obfuscated, and it does not load or evaluate code from elsewhere.
- The repository has a licence that allows redistribution.

Review is a reading of one release by volunteers. It is not an audit, and a later release is not reviewed again. AgentTerm shows the same facts (contributions, commands, permissions) in its install dialog; read them there too.

### Tiers

| Tier | Meaning |
| --- | --- |
| `official` | Maintained in a repository owned by this organisation. |
| `listed` | A third-party plugin accepted through a reviewed pull request. |

A plugin installed by repository address that is not in the index is shown in AgentTerm as unlisted.

### Updates and failures

The index is rebuilt every hour, on every change to `plugins/`, and by hand from the Actions page. For each plugin it reads the latest release (GitHub's "latest": drafts and pre-releases are skipped).

If a release fails a check, the plugin keeps its previous record in the index and the failure is recorded in [`status.json`](https://AgentTerm.github.io/agentterm-plugins/status.json) and in the run summary. A plugin that has never passed is left out. One failing plugin never blocks the others.

### Removal

A plugin is removed by deleting its file under `plugins/`. It leaves the index at the next build. Installed copies are not touched: AgentTerm has no remote removal.

- **Authors** can ask for removal at any time with a pull request or an issue.
- **Maintainers** remove a plugin when it is harmful or misleading, breaks the rules above, infringes a licence or trademark, or when its repository is gone or has moved. Harmful plugins are removed first and discussed afterwards; for the rest the author gets an issue and 14 days to answer.
- To report a plugin, use the "Report a plugin" issue form. For anything that puts users at risk, follow [SECURITY.md](SECURITY.md) instead.

### Layout

| Path | Content |
| --- | --- |
| `plugins/` | One entry file per listed plugin |
| `scripts/build-index.mjs` | Builds `index.json` and `status.json` |
| `scripts/review.mjs` | Checks a submission and writes the report for the pull request |
| `tools/` | The validator and packer shared with the plugin template |
| `schema/` | JSON Schemas of the manifest and the index, published next to the index |
| `official/` | Where the official plugins live (their own repositories) |

Run the tests with `node --test scripts/test/*.test.mjs`. They need Node.js 22 and no network.

Scheduled workflows stop after 60 days without activity in a repository. If the hourly build stops, re-enable it on the Actions page.

## 简体中文

这个仓库是 [AgentTerm](https://github.com/AgentTerm/AgentTerminal) 的插件索引。每个收录的插件在这里只有一个小文件。工作流读取各插件仓库的最新 Release，检查通过后发布一份静态文件：

<https://AgentTerm.github.io/agentterm-plugins/index.json>

AgentTerm 在你打开「浏览插件」时读取这份文件，不调用 GitHub API，也不需要账号。插件功能计划随 AgentTerm 0.3.0 提供，在该版本发布前格式仍是草案。

插件包留在各自的仓库里，这个仓库不托管也不重新构建它们。

### 提交插件

1. 用[模板仓库](https://github.com/AgentTerm/agentterm-plugin-template)写好插件并发布 Release。Release 里要有 `agentterm-plugin.tgz` 和 `agentterm-plugin.tgz.sha256`，标签是 `v<版本>`。
2. 提交合并请求，新增一个文件 `plugins/<所有者>__<仓库>.json`：

   ```json
   {
     "id": "octo/agentterm-kotlin",
     "repository": "https://github.com/octo/agentterm-kotlin",
     "tier": "listed"
   }
   ```

3. 「Review submission」检查会下载并检查你的最新 Release。从合并请求里点开它的详情，结果页列出插件贡献的内容、将会启动的命令和申请的权限。首次贡献需要维护者手动启动检查。有问题就发布新的 Release，再向合并请求推送任意改动（或请维护者重新运行检查）。
4. 维护者审核并合并。一小时内插件出现在索引里。

只需提交一次。之后的新版本由每小时的构建自动更新。

不想提交合并请求的话，可以用「提交收录」Issue 表单。

### 审核看什么

合并请求只能改动 `plugins/` 下的文件。同时改了工作流或脚本的不算投稿，它的报告也不可信。

自动检查必须通过：

- 仓库是公开的，清单里的 `id` 就是这个仓库；
- 包符合规格的每一条：大小限制、只含普通文件和目录、清单有效、`main` 和 `panels` 指向的文件存在；
- Release 里的 SHA-256 与包一致，标签与清单版本一致。

然后维护者阅读报告，含代码的插件还要读代码：

- 名称和描述说清楚插件做什么。不使用会被当成其他项目或 AgentTerm 本身的名称。
- 助手和语言服务器贡献将启动的命令，是用户读了描述后会预期的那些。
- 片段的内容与标题相符，不在无害的标题后面放破坏性的命令。
- 每项权限都有与插件用途相符的理由。`terminal:read`、`terminal:write`、`workspace:write` 和 `network:<主机>` 看得最严。
- 代码是可读的源码：不压缩、不混淆，不从别处加载或执行代码。
- 仓库带有允许再分发的许可证。

审核是志愿者对某一个 Release 的阅读，不是安全审计，之后的新版本也不会再审一遍。AgentTerm 的安装确认框会显示同样的信息（贡献、命令、权限），安装时请再看一遍。

### 层级

| 层级 | 含义 |
| --- | --- |
| `official` | 由本组织名下的仓库维护。 |
| `listed` | 经合并请求审核收录的第三方插件。 |

按仓库地址安装、不在索引里的插件，在 AgentTerm 里显示为「未收录」。

### 更新与失败

索引每小时重建一次，`plugins/` 有变更时重建，也可以在 Actions 页面手动触发。每个插件读取的是最新 Release（GitHub 定义的 latest，不含草稿和预发布）。

某个 Release 没通过检查时，该插件在索引里保留上一次的记录，失败原因写在 [`status.json`](https://AgentTerm.github.io/agentterm-plugins/status.json) 和运行摘要里。从未通过的插件不会出现在索引里。单个插件失败不影响其他插件。

### 下架

删除 `plugins/` 下对应的文件即下架，下一次构建时它从索引里消失。已经安装的副本不受影响：AgentTerm 没有远程删除的能力。

- **作者**随时可以通过合并请求或 Issue 申请下架。
- **维护者**在插件有害或有误导、违反上面的标准、侵犯许可证或商标、仓库消失或迁移时下架。有害的插件先下架再讨论；其余情况会给作者开一个 Issue，等待 14 天。
- 举报插件请用「举报插件」Issue 表单。会给用户带来风险的问题请按 [SECURITY.md](SECURITY.md) 处理。

### 目录

| 路径 | 内容 |
| --- | --- |
| `plugins/` | 每个收录插件一个条目文件 |
| `scripts/build-index.mjs` | 生成 `index.json` 和 `status.json` |
| `scripts/review.mjs` | 检查提交的插件并生成合并请求里的报告 |
| `tools/` | 与插件模板共用的校验和打包脚本 |
| `schema/` | 清单和索引的 JSON Schema，与索引一起发布 |
| `official/` | 官方插件的位置（各自独立的仓库） |

运行测试：`node --test scripts/test/*.test.mjs`。需要 Node.js 22，不访问网络。

仓库连续 60 天没有活动时，GitHub 会停掉定时工作流。每小时的构建停了的话，到 Actions 页面重新启用。
