# AgentTerm 官网文案稿 · Website copy

每一段都有中文和英文两个版本，可以直接取用。事实来源是 `README.zh-CN.md`、`README.md`、`Docs/Delivery.md` 和 `Docs/HANDOFF.md`（0.2 Electron 预览版）。改动产品事实前请先核对这四个文件。

写作约定：

- 不写性能数字，不写「最快」「最好」，不与具体产品比较，不写路线图日期。
- 安装包没有签名和公证。凡是出现「下载」的地方，附近都要说明这一点和首次打开的步骤。首屏的行动入口是「下载」和「在 GitHub 查看」。
- 下载区的文案（卡片、首次打开步骤、验证范围）以 `index.html` 和 `zh/index.html` 的 `#download` 版块为准，这里不重复。Windows 和 Linux 版要写明还没有人工试用过。
- Claude Code、Codex、Grok Build、Gemini CLI 只作为「可以在其中运行的 CLI」出现。
- 截图里的助手输出来自演示脚本，主图附近要有一句说明（见 2.9）。
- 截图文件在 `site/assets/shots/`，说明和 alt 文字见该目录的 `README.md`。

---

## 1. 页面元信息 · Meta

| 字段 | 中文 | English |
| --- | --- | --- |
| `<title>` | AgentTerm — 面向开发者的 AI 智能体终端 | AgentTerm — An AI agent terminal for developers |
| `description` | AgentTerm 是开源的 macOS 终端工作台。并排运行编程助手和 Shell，重连仍在运行的会话，在同一个窗口里编辑文件、审阅差异、管理 Git。Apache-2.0，目前是 0.2 预览版，需从源码构建。 | AgentTerm is an open-source terminal workspace for macOS. Run coding agents and shells side by side, reconnect to sessions that are still running, and edit files, review diffs and manage Git in the same window. Apache-2.0. Currently a 0.2 preview, built from source. |
| `og:title` | AgentTerm — 面向开发者的 AI 智能体终端 | AgentTerm — An AI agent terminal for developers |
| `og:description` | 左边让助手改代码，右边跑测试，改完在同一个窗口里审阅和提交。开源，在本机运行，不需要账号。 | Let an agent change code in one pane and run the tests in another, then review and commit in the same window. Open source, runs on your machine, no account. |
| `og:image` | `site/assets/brand/social-card.png`（1200×630，来自 `brand/media/Social-Card.png`） | same |
| `og:image:alt` | AgentTerm，One prompt. Many hands. 像素风夜景，薄荷绿的章鱼 Mint 站在湖边。 | AgentTerm. One prompt. Many hands. A pixel-art night scene with Mint, the mint-green octopus, beside a lake. |
| `og:type` / `og:site_name` | `website` / AgentTerm | same |
| `keywords`（可选） | 终端, 编程助手, Claude Code, Codex, Gemini CLI, Git 审阅, 工作树, 开源, macOS | terminal, coding agents, Claude Code, Codex, Gemini CLI, Git review, worktree, open source, macOS |

---

## 2. 首屏 · Hero

首屏按品牌规范 A1 排：夜景插画（`brand/media/Mint-Night.png`）铺在首屏，字标和文案放在左上方的夜空留白处，避开右侧的角色 Mint。产品主图 `hero.png` 放在插画下方。

### 2.1 现行文案

| | 中文 | English |
| --- | --- | --- |
| 字标 | AgentTerm（矢量字标，不用字体拼写） | same |
| 标语（`<h1>`） | 一条指令，多手协作。 | One prompt. Many hands. |
| 一句话介绍 | 面向开发者的 AI 智能体终端。 | An AI agent terminal for developers. |
| 说明 | 左边让助手改代码，右边跑测试。改完后在同一个窗口里看差异、暂存和提交。AgentTerm 启动你本机已经装好的 CLI，会话在后台继续运行，随时可以重连。 | Let an agent change code in one pane and run the tests in another. Then read the diff, stage and commit in the same window. AgentTerm starts the CLIs already installed on your machine, and sessions keep running in the background until you reconnect. |
| 主按钮 | 在 GitHub 查看 | View on GitHub |
| 次按钮 | 从源码构建 | Build from source |
| 插画 alt | 像素风夜景：AgentTerm 的章鱼 Mint 站在湖边的崖上，天上有极光和一弯新月 | Pixel-art night scene: Mint, the AgentTerm octopus, stands on a cliff above a lake, under an aurora and a crescent moon |

标语和一句话介绍来自品牌规范，中文是原文，英文的一句话介绍是等义的直译。标语同时用在页脚标志旁边。

### 2.4 首屏下方的一行说明 · Line under the buttons

页面上拆成两行：字标上方一行，按钮下方一行。

- 中文：0.2 预览版 · 开源 · Apache-2.0 ／ macOS（Apple Silicon）· 界面目前为简体中文
- English: 0.2 preview · Open source · Apache-2.0 / macOS on Apple Silicon · UI currently in Simplified Chinese

### 2.9 主图说明 · Caption for the main screenshot

- 中文：截图使用演示项目。图中助手面板的输出来自演示脚本，不是真实助手会话。
- English: Screenshots use a demo project. The output in the agent pane comes from a demo script, not a real agent session.

---

## 3. 功能 · Features

八个板块。每个板块给出短标题、说明和对应截图。

### 3.1 并排运行助手与 Shell

- 截图：`hero.png`
- 中文标题：并排运行助手和 Shell
- 中文说明：一个窗口里并排放两个终端，一边是编程助手，一边是你自己的 Shell。两个会话共享项目文件，各自保留独立的环境变量。只用 Shell 时，不需要账号，也不需要安装任何助手。
- English title: Agents and shells, side by side
- English: Put two terminals next to each other in one window: a coding agent in one, your own shell in the other. The sessions share the project's files and keep separate environments. If you only use the shell, you need no account and no agent installed.

### 3.2 后台会话与重连

- 截图：`hero.png`（可用 `sidebar.png` 作局部图）
- 中文标题：关掉窗口，会话还在
- 中文说明：每个会话由独立的辅助进程持有。关闭窗口或退出应用后，正在运行的会话继续在后台运行。重新打开后选中它，就能回到当前画面和最近 5000 行回滚。重启电脑会结束这些进程。
- English title: Close the window, keep the session
- English: Each session is held by its own helper process. Live sessions keep running in the background after you close the window or quit the app. Reopen AgentTerm and select one to get back its current screen and up to 5,000 lines of scrollback. Rebooting the machine ends these processes.

### 3.3 看出谁在等你

- 截图：`states.png`，辅图 `sidebar.png`、`states-legend.png`
- 中文标题：看出哪个会话在等你
- 中文说明：需要你处理的会话在侧栏带文字徽标：待审批、未读、有通知、异常。工具栏显示等待处理的数量，点开是按等待时长排序的列表。你没在看的会话需要处理时，会发系统通知。Claude Code 通过只对该会话生效的 hooks 上报，状态最完整；Codex、Grok Build 和 Gemini CLI 目前只能识别终端通知，显示「在线」和「有通知」。
- English title: See which session is waiting for you
- English: Sessions that need you carry a text badge in the sidebar: approval, unread, notification or failed. The toolbar counts them and opens a list sorted by how long each has waited. When a session you are not looking at needs you, a system notification appears. Claude Code reports through hooks that apply to that session only, so its states are the most complete. Codex, Grok Build and Gemini CLI are currently recognised by terminal notifications alone and show "online" and "notification".

### 3.4 编辑器与代码高亮

- 截图：`editor.png`，`language-server.png`，辅图 `language-dialog.png`
- 中文标题：编辑器和三层高亮
- 中文说明：编辑器是 Monaco，随应用离线提供，可以同时打开多个标签。约 80 种语言有语法高亮。TypeScript 和 JavaScript 另有语义高亮，能区分参数、局部变量、类、接口、枚举、属性和方法。C、C++、Objective-C、Swift、Go、Rust 和 Python 可以通过本机已安装的语言服务器获得语义高亮。语言服务器会读取项目的构建配置，所以默认关闭，按项目开启。语言服务器还提供诊断、悬停说明和跳转定义，各自按服务器是否支持来启用。补全、格式化和重命名尚未接入。
- English title: An editor with three levels of highlighting
- English: The editor is Monaco, bundled for offline use, with tabs for several files. About 80 languages get syntax highlighting. TypeScript and JavaScript also get semantic highlighting that tells parameters, locals, classes, interfaces, enums, properties and methods apart. C, C++, Objective-C, Swift, Go, Rust and Python get semantic highlighting from a language server already installed on your machine. A language server reads the project's build configuration, so this is off by default and turned on per project. From a language server the editor also shows diagnostics, hover text and go to definition, each when the server offers it. Completion, formatting and rename are not connected.

### 3.5 审阅差异

- 截图：`review.png`
- 中文标题：逐块审阅，再决定提交什么
- 中文说明：审阅面板列出未暂存和已暂存的文件，差异行带语法着色。每个差异块可以单独暂存、取消暂存或丢弃。在助手会话里，点差异行上的评论按钮，路径、行号和你的问题会填入终端，等你检查后再按回车发送。
- English title: Review hunk by hunk, then decide what to commit
- English: The review panel lists unstaged and staged files and colours diff lines by syntax. Each hunk can be staged, unstaged or discarded on its own. In an agent session, the comment button on a diff line puts the path, the line number and your question into the terminal, and waits for you to check it and press Return.

### 3.6 完整的 Git 管理

- 截图：`git-history.png`，`git-branches.png`
- 中文标题：分支、历史和同步
- 中文说明：「Git」标签里可以查看本地分支、远程分支和标签，新建、切换、重命名、删除分支。历史是带分支图的提交列表，可按提交信息、作者或路径筛选。可以获取、拉取和推送，拉取默认仅快进。删除未合并的分支、硬重置和强制推送都需要再次确认，强制推送只使用 `--force-with-lease`。AgentTerm 不保存、不读取、不传递 Git 凭证，沿用你已有的 credential helper 和 SSH agent。
- English title: Branches, history and sync
- English: The Git tab lists local branches, remote branches and tags, and lets you create, switch, rename and delete branches. History is a commit list with a graph that you can filter by message, author or path. Fetch, pull and push are there too, and pull is fast-forward only by default. Deleting an unmerged branch, a hard reset and a force push each ask again, and force push only uses `--force-with-lease`. AgentTerm does not store, read or pass Git credentials. It relies on your credential helper and SSH agent.

### 3.7 检查点回退

- 截图：`checkpoints.png`
- 中文标题：每一轮之前都有检查点
- 中文说明：助手每开始一轮，AgentTerm 自动保存一个检查点，你也可以手动创建。审阅范围可以切换为「上一轮」或某个检查点以来的改动，检查点时间线可以把文件恢复到某个检查点。恢复和丢弃之前会先再存一个检查点。检查点存在仓库的 `refs/agentterm/checkpoints/` 下，不改动 HEAD、暂存区和工作区，也不会被推送。
- English title: A checkpoint before every turn
- English: AgentTerm saves a checkpoint each time an agent starts a turn, and you can create one yourself. The review scope can switch to the changes since the last turn or since any checkpoint, and the checkpoint timeline restores files to a checkpoint. A new checkpoint is saved before every restore or discard. Checkpoints live under `refs/agentterm/checkpoints/` in your repository. They never touch HEAD, the index or the working tree, and they are not pushed.

### 3.8 命令分块

- 截图：`blocks.png`
- 中文标题：每条命令是一个块
- 中文说明：在 Shell 会话（zsh 和 bash）里，每条命令的输出是一个块，左侧色条表示成功、失败或运行中。悬停可以看到退出码和耗时，并复制命令、复制输出、重新运行或发给助手。「重新运行」和「发给助手」只填入输入，不会替你按回车。
- English title: Every command is a block
- English: In shell sessions (zsh and bash), the output of each command is a block with a bar that shows success, failure or running. Hover for the exit code and duration, and to copy the command, copy the output, rerun it or send it to an agent. Rerun and send only fill in the input. They never press Return for you.

### 3.9 工作树隔离

- 截图：无专用截图。可用 `git-branches.png`（列表里的 `agent/fix-pagination` 标有「在其他工作树」）或 `sidebar.png`（「修复分页 bug」带工作树图标）
- 中文标题：给并行的改动各自一个目录
- 中文说明：新建会话时选择「新 Worktree」，会话就在从当前 HEAD 检出的独立目录里工作，可以同时为它创建分支。移除会话时，AgentTerm 会列出未提交的项和未被任何分支或标签引用的提交，只有不会丢失内容时才提供删除，并且从不强制删除。
- English title: A separate directory for each parallel change
- English: Choose a new worktree when you create a session, and the session works in its own directory checked out from the current HEAD. You can name a branch for it at the same time. When you remove the session, AgentTerm shows uncommitted items and commits that no branch or tag refers to. It offers to delete the worktree only when nothing would be lost, and never forces a removal.

---

## 4. 原则 · Principles

板块标题：中文「几条原则」，English "What it will not do"。

| | 中文 | English |
| --- | --- | --- |
| 开源 | **开源，Apache-2.0。** 全部源码在 GitHub 上，可以自己构建、阅读和修改。 | **Open source, Apache-2.0.** All of the source is on GitHub for you to build, read and change. |
| 本机 | **不需要账号，不做云协作。** AgentTerm 没有账号系统和服务端，项目路径、会话信息和布局保存在本机的一个 SQLite 文件里。应用自身不含遥测或数据上报代码。 | **No account, no cloud collaboration.** AgentTerm has no account system and no server. Project paths, session descriptors and layout are kept in one SQLite file on your machine. The app contains no telemetry or reporting code of its own. |
| 你的 CLI | **直接用你本机的 CLI。** AgentTerm 启动你已经安装并登录的可执行文件。提示、审批、模型选择、账号和计费仍由各 CLI 自己管理。 | **It runs your CLIs.** AgentTerm starts the executables you have already installed and signed in to. Prompts, approvals, model choice, account and billing stay with each CLI. |
| 不改配置 | **不修改你的配置。** Shell 集成通过环境变量加载，不改你的 Shell 配置文件。助手的 hooks 只通过该会话的命令行参数传入，不修改 `~/.claude` 和项目目录。 | **It leaves your configuration alone.** Shell integration is loaded through environment variables and does not edit your shell configuration. Agent hooks are passed on the command line for that session only, and `~/.claude` and your project are not edited. |

板块下方的小字（安全提示，建议保留）：

- 中文：请只打开你信任的项目。终端、Git 钩子和助手进程以你的 macOS 用户权限运行，可能访问网络。终端命令没有沙箱隔离。
- English: Open only projects you trust. Terminals, Git hooks and agent processes run with your macOS user permissions and may access the network. Terminal commands are not sandboxed.

---

## 5. 支持的助手 · Supported sessions

板块标题：中文「可以在里面运行什么」，English "What you can run in it"。

| 会话 · Session | 本机命令 · Local executable | 安装入口 · Setup |
| --- | --- | --- |
| Shell | `/bin/zsh` | macOS 自带 · Included with macOS |
| Claude Code | `claude` | https://code.claude.com/docs/en/overview |
| Codex | `codex` | https://github.com/openai/codex |
| Grok Build（原 Cursor CLI · formerly Cursor CLI） | `grok`，找不到时用 `cursor-agent` · `grok`, or `cursor-agent` if absent | https://docs.grok.com/build/overview |
| Gemini CLI | `gemini` | https://github.com/google-gemini/gemini-cli |

表格下方：

- 中文：各 CLI 需要单独安装并登录，AgentTerm 直接启动本机的可执行文件。会话状态的完整程度因 CLI 而异：Claude Code 最完整，其余助手目前只有「在线」和「有通知」。
- English: Install and sign in to each CLI separately. AgentTerm launches the local executable directly. How much session state is shown depends on the CLI: Claude Code is the most complete, and the others currently show "online" and "notification" only.

---

## 6. 开始使用 · Get started

板块标题：中文「从源码构建」，English "Build from source"。

引导语：

- 中文：不想用预编译的安装包，或者想改代码，可以从源码运行。四条命令：
- English: To skip the prebuilt installers, or to change the code, run it from source with four commands:

```sh
git clone https://github.com/AgentTerm/AgentTerminal.git
cd AgentTerminal
npm ci
npm start
```

系统要求 · Requirements：

| | 中文 | English |
| --- | --- | --- |
| 系统 | macOS，Apple Silicon（当前验证平台）。Windows 和 Linux 尚未验证。 | macOS on Apple Silicon (the platform tested so far). Windows and Linux are unverified. |
| Node.js | 22.12.0 或更高，建议 24。另需 npm 和 Git。 | 22.12.0 or later, 24 recommended. Also npm and Git. |
| 编译工具 | Xcode 命令行工具，供原生模块在需要时编译。 | The Xcode command line tools, in case a native module needs to compile. |
| 首次启动 | Electron 运行时约 120 MB，在首次 `npm start` 时下载。 | The Electron runtime, about 120 MB, downloads on the first `npm start`. |

按钮：

- 中文：「在 GitHub 查看」→ https://github.com/AgentTerm/AgentTerminal ；「阅读上手指南」→ 仓库 README 的「五分钟上手」
- English: "View on GitHub" → https://github.com/AgentTerm/AgentTerminal ; "Read the quick start" → "Try it in five minutes" in the README

---

## 7. 当前状态 · Status

板块标题：中文「现在做到哪一步」，English "Where it stands".

- 中文：
  - AgentTerm 目前是 **0.2 预览版**，基于 Electron。
  - 界面目前只有简体中文。
  - 安装包都没有签名和公证，首次打开需要手动确认。也没有自动更新。
  - 开发和日常使用的平台是 macOS Apple Silicon。五个安装包都在对应系统上构建，并从打包后的应用里启动、重连、停止过一个 Shell；Windows 和 Linux 版还没有人工试用过。
  - 助手状态与通知目前只用脚本模拟的助手测试过，尚未用真实助手会话验收。
  - Git 同步只用本地仓库测试过，尚未对真实的 SSH 或 HTTPS 远端验收。
  - 语言服务器的语义高亮、诊断、悬停和跳转定义用本机的 clangd、gopls 和 SourceKit-LSP 测试过，rust-analyzer 和 Python 的服务器尚未实测。
  - 在应用内审批助手请求仍在规划中。现在看到「待审批」后，需要在该会话的终端里批准或拒绝。
- English:
  - AgentTerm is a **0.2 preview**, built on Electron.
  - The UI is currently in Simplified Chinese only.
  - None of the installers are signed or notarized, so the first launch needs a manual confirmation. There is no auto-update either.
  - It is developed and used daily on Apple Silicon macOS. All five installers are built on their own system, and each starts a shell from the packed app, reconnects to it and stops it; the Windows and Linux builds have had no hands-on testing.
  - Assistant state and notifications have been tested with a scripted stand-in, not yet with real agent sessions.
  - Git sync has been tested against local repositories, not yet against real SSH or HTTPS remotes.
  - Language-server highlighting, diagnostics, hover and go to definition have been tested with the local clangd, gopls and SourceKit-LSP, not yet with rust-analyzer or a Python server.
  - Approving agent requests inside the app is still planned. For now, when a session shows "approval", you approve or deny in that session's terminal.

---

## 8. 常见问题 · FAQ

**1. 有安装包吗？ · Is there an installer?**

- 中文：有，macOS、Windows 和 Linux 都有，见「下载」。它们没有签名和公证，首次打开时系统会要求你确认。没有自动更新，新版本需要重新下载。
- English: Yes, for macOS, Windows and Linux. See "Download". They are not signed or notarized, so your system asks you to confirm the first launch. There is no auto-update: download again to get a new version.

**2. 需要注册账号吗？AgentTerm 会联网吗？ · Do I need an account? Does AgentTerm go online?**

- 中文：不需要账号。AgentTerm 没有服务端，应用自身不含遥测或数据上报代码。你在终端里运行的命令、Git 操作和各个助手 CLI 会按它们自己的方式访问网络。
- English: No account. AgentTerm has no server, and the app contains no telemetry or reporting code of its own. The commands you run in a terminal, Git operations and the agent CLIs access the network in their own way.

**3. 它自带模型或助手吗？ · Does it come with a model or an agent?**

- 中文：不带。AgentTerm 启动你本机已经安装并登录的 CLI。模型选择、账号和计费由各 CLI 管理。只使用 Shell 时，不需要安装任何助手。
- English: No. AgentTerm starts the CLIs you have already installed and signed in to. Model choice, account and billing belong to each CLI. If you only use the shell, you need no agent installed.

**4. 退出应用后，正在运行的助手会停吗？ · Does quitting the app stop a running agent?**

- 中文：不会。关闭窗口或退出应用会保留正在运行的会话，重新打开后可以重连。要停止会话，在它的菜单里选「停止并移除」。重启电脑会结束这些进程。
- English: No. Closing the window or quitting the app leaves live sessions running, and you can reconnect after reopening. To stop a session, choose 停止并移除 (stop and remove) in its menu. Rebooting the machine ends these processes.

**5. 它会改我的 Shell 配置或助手配置吗？ · Does it change my shell or agent configuration?**

- 中文：不会。Shell 集成通过环境变量加载，启动前设置 `AGENTTERM_SHELL_INTEGRATION=0` 可以关闭。助手的 hooks 只通过该会话的命令行参数传入。AgentTerm 会在你的仓库里写两类私有引用（检查点和硬重置前的备份），它们都不会被推送。
- English: No. Shell integration is loaded through environment variables, and setting `AGENTTERM_SHELL_INTEGRATION=0` before launch turns it off. Agent hooks are passed on the command line for that session only. AgentTerm does write two kinds of private refs in your repository (checkpoints, and backups taken before a hard reset). Neither is pushed.

**6. 支持 Windows 和 Linux 吗？界面有英文吗？ · Windows, Linux, an English UI?**

- 中文：当前只在 macOS Apple Silicon 上验证过，Windows 和 Linux 尚未验证。界面目前只有简体中文。
- English: It has only been tested on Apple Silicon macOS so far. Windows and Linux are unverified. The UI is currently in Simplified Chinese only.

---

## 9. 页脚 · Footer

- 中文：AgentTerm 采用 Apache License 2.0。内置的 xterm.js、Monaco Editor、marked 和 DOMPurify 保留各自的许可声明。
- English: AgentTerm is licensed under the Apache License 2.0. Bundled xterm.js, Monaco Editor, marked and DOMPurify retain their license notices.
- 中文（商标声明）：Claude Code、Codex、Grok Build、Gemini CLI 及其他第三方名称是其各自所有者的商标。AgentTerm 是独立的开源项目，与这些公司和产品没有隶属、赞助或认可关系。第三方助手 CLI 需要单独安装。
- English (trademarks): Claude Code, Codex, Grok Build, Gemini CLI and other third-party names are trademarks of their respective owners. AgentTerm is an independent open-source project and is not affiliated with, sponsored by or endorsed by those companies or products. Third-party agent CLIs are installed separately.
- 链接 · Links：GitHub（https://github.com/AgentTerm/AgentTerminal）· 许可证 License（`LICENSE`）· 第三方声明 Notices（`NOTICE`）· 贡献指南 Contributing（`CONTRIBUTING.md`）
- 版权行 · Copyright：© 2026 AgentTerm contributors

---

## 10. 待核对 · Open points

写稿时拿不准、需要官网同事或维护者确认的地方：

1. 「应用自身不含遥测或数据上报代码」不是 README 的原话。依据是代码检查：`electron/`、`Web/` 和 `renderer/` 里没有网络请求、自动更新或崩溃上报，页面的 CSP 是 `default-src 'none'`。如果希望只写 README 里有的话，把这一句删掉，保留「没有账号系统和服务端」。
2. 「不做云协作」来自项目约束，README 没有这句话。
3. 3.3 里「Codex、Grok Build 和 Gemini CLI 显示在线和有通知」来自应用内的「状态说明」文字和 README 的状态表，属于当前实现，以后可能变化。
4. 7 和 FAQ 里「看到待审批后需要在该会话的终端里批准或拒绝」是由「应用内审批仍在规划中」推出来的说法，README 没有这样写。
5. 3.2 的「每个会话由独立的辅助进程持有」对应 README 的「每个会话由独立的辅助进程在内存里维护终端画面的镜像」，这里做了简化。
6. 商标声明是通用写法，没有经过法律审核。

---

## 11. 插件页 · Plugins page

插件页的文案以 `plugins/index.html` 和 `zh/plugins/index.html` 为准，这里不重复。事实来源是 `Docs/Plugins.md`（规格草案，目标版本 0.3.0）。

- 插件自 0.3 起可用。页面首屏和首页「当前状态」里要写明：目前只有官方示例，格式仍可能调整，宿主只在 macOS 上测试过。
- 说「插件代码在自己的沙箱窗口里运行」时，同一屏要说明沙箱管不到的地方：插件增加的助手和语言服务器是本机程序，以用户权限运行。
- 收录是志愿者的阅读，不写成「审核通过即安全」。
- 首页导航、页脚和「当前状态」的「尚未」一栏各有一个入口。

| | 中文 | English |
| --- | --- | --- |
| 首页「尚未」条目 | **第三方插件**：目前只有官方示例，插件格式仍可能调整。插件宿主只在 macOS 上测试过。 | **Third-party plugins**: only the official examples exist so far, and the plugin format may still change. The plugin host has only been tested on macOS. |
