<h1><picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/identity/Horizontal-on-dark.svg">
  <img src="brand/identity/Horizontal-on-light.svg" alt="AgentTerm" height="44">
</picture></h1>

[English](README.md) · 简体中文 · [官网](https://agentterm.github.io/AgentTerminal/)

**一款基于 Electron 的终端工作台，支持并排运行编程助手、重连仍在运行的 Shell，以及审阅 Git 更改。**

左边让编程助手改代码，右边跑测试。改完后直接打开文件、查看差异，把具体行号和问题发回助手的输入框，再选择要暂存和提交的文件。

**0.4 Electron 预览版** · React + TypeScript · Vite · xterm.js · node-pty · SQLite · [Apache-2.0](LICENSE)

工作台界面目前使用简体中文。只使用 Shell 时，无须注册账号或安装编程助手。

## 下载安装

0.4 预览版提供五种安装包，也可以到[官网](https://agentterm.github.io/AgentTerminal/zh/#download)按设备自动选择。

| 系统 | 安装包 |
| --- | --- |
| macOS，Apple Silicon | [AgentTerm-mac-arm64.dmg](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-mac-arm64.dmg) |
| macOS，Intel | [AgentTerm-mac-x64.dmg](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-mac-x64.dmg) |
| Windows 10/11，x64 | [AgentTerm-win-x64.exe](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-win-x64.exe) |
| Linux x64 | [AppImage](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-linux-x64.AppImage) · [.deb](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-linux-x64.deb) |
| Linux arm64 | [AppImage](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-linux-arm64.AppImage) · [.deb](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-linux-arm64.deb) |

安装包**没有签名和公证**，首次打开需要手动确认：

- **macOS**：把 AgentTerm 拖进「应用程序」后，到「系统设置 → 隐私与安全性」里点「仍要打开」，或运行 `xattr -dr com.apple.quarantine /Applications/AgentTerm.app`。
- **Windows**：SmartScreen 提示时点「更多信息」，再点「仍要运行」。
- **Linux**：AppImage 需要 `chmod +x` 和 FUSE 2（Ubuntu 上是 `libfuse2`）；.deb 用 `sudo apt install ./AgentTerm-linux-*.deb`。

每个安装包都由[发布流程](.github/workflows/release.yml)在对应的系统上构建，并从打包后的应用里启动、重连、停止过一个 Shell。日常使用的是 macOS Apple Silicon 版；Windows 和 Linux 版还没有人工试用过。没有自动更新。

## 从源码构建

建议使用 Node.js 24（最低 22.12.0）、npm 和 Git。macOS 上请安装 Xcode 命令行工具，供原生模块在需要时编译。`npm ci` 严格按 `package-lock.json` 安装。Electron 运行时约 120 MB，在首次 `npm start` 时下载。

```sh
git clone https://github.com/AgentTerm/AgentTerminal.git
cd AgentTerminal
npm ci
npm start
```

当前验证平台为 macOS Apple Silicon。Linux 和 Windows 仍待验证。Electron 版本独立于 Swift 预览版运行，首次启动请重新选择项目。旧版会话不会自动迁移，请在旧版中重连或停止。

## 五分钟上手

1. **打开仓库。** 点击「打开本地项目」，选择可信 Git 仓库的根目录并核对路径。普通文件夹也支持终端和文件操作。
2. **启动 Shell。** 依次选择「Shell」「当前目录」「启动会话」。运行 `git status` 和 `export AT_DEMO=hello`。按 **⌘D** 选择「新建并排 Shell」。两个终端共享文件，各自保留独立的环境变量。
3. **编辑文件。** 按 **⇧⌘E** 或 **⌘P** 打开不超过 2 MiB 的 UTF-8 文本文件，可同时打开多个标签，按 **⌘S** 保存。其他程序改了文件时，没有草稿的标签会自动更新；有草稿时会出现提示条，可以并排对比、保留草稿或重新读取。
4. **审阅差异。** 按 **⇧⌘G**。所有改动文件的差异上下相接，滚到一个文件末尾继续滚就是下一个文件。在文件标题行点击「暂存」。确认本地提交前请核对完整列表，其中也包含从其他工具暂存的文件。提交不会自动推送，推送在「Git」标签里单独进行。
5. **重连会话。** 按 **⌘Q** 退出，重新打开应用，选择最初的会话。输入 `echo "$AT_DEMO"`。如果原 Shell 仍在运行，会输出 `hello`。如果原进程已结束，选择会话会启动新进程。

要停止会话，请右键点击它，或点它右侧的「⋯」，选择「停止并移除」。关闭窗口或退出应用会保留正在运行的会话。

## 使用编程助手

| 会话 | 本机命令 | 安装入口 |
| --- | --- | --- |
| Shell | `/bin/zsh` | macOS 自带 |
| Claude Code | `claude` | [Claude Code](https://code.claude.com/docs/en/overview) |
| Codex | `codex` | [Codex CLI](https://github.com/openai/codex) |
| Grok Build（原 Cursor CLI） | `grok`，找不到时用 `cursor-agent` | [Grok Build](https://docs.grok.com/build/overview) |
| Gemini CLI | `gemini` | [Gemini CLI](https://github.com/google-gemini/gemini-cli) |

各 CLI 需要单独安装并登录，AgentTerm 直接启动本机的可执行文件。若提示找不到 CLI，可用 `command -v` 检查命令位置。Finder 的 PATH 可能与 Shell 不同，工作台也会检查 Homebrew、npm、pnpm、nvm、Volta、Bun，以及 Go、Cargo、.NET、Deno、mise、asdf 等工具的常用安装路径。

- **针对某一行提问。** 在助手会话的差异视图点击行内评论按钮。工作台会将路径、行号和问题填入终端，等你检查后再按回车发送。
- **隔离并行改动。** 如果仓库已有提交，新建会话时可选择「新 Worktree」。新目录从当前 HEAD 检出，处于分离头指针状态。可在同一对话框填写分支名。移除会话时，工作台会列出未提交的项和未被任何分支或标签引用的提交，只有不会丢失内容时才提供删除，且从不强制删除。⌘K 中的「管理工作树」会列出之前会话留下的工作树。
- **只暂存一部分。** 审阅面板的每个差异块都有单独的暂存或取消暂存按钮，未暂存的块还可以丢弃。
- **在文件间移动。** 文件列表的选中项跟随滚动，点列表跳到对应文件。差异区获得焦点时，按 `]` / `[`（或 ⌥↓ / ⌥↑）到下一个、上一个文件。面板宽时列表在差异左侧，窄时在上方，都可以收起。单个文件最多显示 8000 行差异。
- **回到之前的状态。** 助手每开始一轮，工作台会自动保存一个检查点；也可以手动创建。审阅范围可切换为「上一轮」或某个检查点以来的改动，检查点时间线可以把文件恢复到某个检查点。恢复和丢弃之前都会先再存一个检查点。检查点存在仓库的 `refs/agentterm/checkpoints/` 下，不改动 HEAD、暂存区和工作区。
- **看出哪个会话在等你。** 需要你处理的会话在侧栏带文字徽标：「待审批」「未读」「有通知」「异常」。工具栏显示等待处理的会话数，点开是按等待时长排序的列表。你没在看的会话需要处理时会发系统通知。完整的状态说明见下表。相关 hooks 只通过该会话的命令行参数传入，不修改 `~/.claude` 和项目目录。提示、审批、模型选择、账号和计费由各 CLI 管理。

## 会话状态

| 状态 | 含义 | 需要你处理 |
| --- | --- | --- |
| 待审批 | 助手要执行操作，等你批准或拒绝（Claude Code） | 是 |
| 已完成 · 未读 | 本轮结束，结果还没看。可能已完成，也可能在等你回答（Claude Code） | 是 |
| 有通知 | 终端发了提醒，需要打开看（Codex、Grok Build、Gemini CLI） | 是 |
| 异常退出 | 助手进程以错误码退出 | 是 |
| 运行中 | 正在执行（Claude Code） | 否 |
| 已完成 · 已读 / 空闲 | 上一轮已看过，或还没收到指令（Claude Code） | 否 |
| 在线 | 进程在运行，可以输入，无法判断忙闲（Shell 和其余助手） | 否 |
| 后台 / 已退出 / 未运行 | 进程在后台未连画面、已结束，或尚未启动 | 否 |

Claude Code 用文字提问和完成一轮是同一个事件，所以没有单独的「待答复」，两者都显示为「已完成 · 未读」。

## 管理会话与项目

右键点击侧栏里的会话或项目，或点右侧的「⋯」。

- **会话**：重命名、置顶、复制为新会话、在分屏中打开、停止进程但保留会话、归档、在访达中显示工作目录、停止并移除。
- **项目**：改显示名（不改磁盘目录）、置顶、排序、关闭全部会话、管理工作树、从列表移除。
- **列表**：按名称过滤；排序可选手动、最近活动或状态优先；手动排序时可以拖拽。
- **路径栏**：底部状态栏的路径每一段都可以点击，在访达中打开对应文件夹。Shell 会话在项目内切换目录时路径栏会跟随。只能打开已授权项目、它的上级目录和子目录。

这些操作都不会删除磁盘上的文件。

## 编辑器与代码高亮

编辑器使用 Monaco，随应用离线提供。约 80 种语言按扩展名和常见文件名（Dockerfile、Makefile、`.zshrc` 等）做语法高亮。TypeScript 和 JavaScript 另有语义高亮，能区分参数、局部变量、类、接口、枚举、属性和方法。C、C++、Objective-C、Swift、Go、Rust 和 Python 可以通过本机已安装的语言服务器获得语义高亮、诊断、悬停说明和跳转定义，分别对应 clangd、SourceKit-LSP、gopls、rust-analyzer 和 basedpyright。这四项各自按服务器是否提供来启用，只报告诊断的服务器也能用。工作台不下载也不内置这些程序。语言服务器会读取项目的构建配置并可能执行其中的内容，所以默认关闭，需要在编辑器工具栏点「启用语言服务」为每个项目单独开启，可随时停用。问题会在代码下方标出，并在编辑器状态栏显示数量，按 F8 或点击数量跳到下一个。按住 ⌘ 点击（Windows 和 Linux 上是 Ctrl）或按 F12 跳转到定义：定义在项目内的其他文件就打开那个文件；在项目目录之外（例如标准库头文件）只提示文件名，不打开。其余语言只有语法高亮。补全、格式化、重命名和查找引用尚未接入。审阅面板的差异行使用同一套语法着色。Markdown 和 SVG 可以预览，预览不执行脚本，也不加载远程资源。

**文件树。** 只含一个子目录的多级目录合并成一行显示（`src/main/java`）。方向键上下移动，右键展开或进入，左键收起或回到上级；按住 Alt 点击目录会展开或收起它下面的全部子目录。工具栏可以定位当前打开的文件、折叠全部、重新读取；切回文件树时会自动滚动到当前文件。右键菜单里有打开、展开或收起全部子目录、添加至聊天、复制路径和在文件管理器中显示。有未提交更改的文件和它们所在的目录会标出来。

**面板宽度。** 右侧面板够宽时（约 640 像素以上，双击它的左边缘可以在窄和宽之间切换），文件树和编辑器左右并排，共用「文件」标签。单击文件或按空格在右侧打开，焦点留在树上，可以继续用方向键浏览；按回车则进入编辑器。中间的分隔线可以拖动，编辑器工具栏最左边的按钮收起或显示文件树。面板较窄时两者各占一个标签，同一位置的按钮用来返回文件树并定位当前文件。在两种布局间切换不影响未保存的修改、光标、滚动位置和撤销历史。

**添加至聊天。** 在编辑器里选中几行后点右键选「添加至聊天」，或者在文件树里右键某个文件、文件夹，或者把它拖到助手会话上，都会在该助手的输入区填入一个引用（`@路径`，选中行写成 `@路径#L起-止`）。只填入，不替你按回车；只填给在同一目录下运行的助手会话，有多个时会让你选。各个助手 CLI 是否识别 `@` 引用和行号由它们自己决定。

## Git 管理

右侧面板的「Git」标签，或点击状态栏的分支名。

- **分支**：查看本地分支、远程分支和标签，新建、切换、重命名、删除，设置上游。
- **历史**：带分支图的提交列表，可按提交信息、作者、路径筛选，点开看文件与差异，布局与审阅面板相同。可从某个提交新建分支、还原、拣选或重置。
- **提交**：多行提交信息、修改上一次提交、提交后推送。
- **同步**：获取、拉取、推送，带进度和取消。拉取默认仅快进，分叉时再选择变基或合并。

删除未合并的分支、硬重置和强制推送都需要再次确认，主进程会重新校验。强制推送只使用 `--force-with-lease`。工作台不保存、不读取、不传递 Git 凭证，沿用你已有的 credential helper 和 SSH agent；需要交互式认证时会失败，并提示你在终端里完成一次。Git 钩子照常执行。

## 插件

工具栏的「插件」按钮打开插件面板。插件可以增加助手、语言服务器、主题、命令片段和会话模板；含代码的插件在隔离的隐藏窗口里运行，只能使用你在安装确认框里同意的权限。

- **浏览**：读取[插件索引](https://github.com/AgentTerm/agentterm-plugins)。进入前会先询问是否联网，应用不会在后台访问网络。
- **按地址安装**：填 GitHub 仓库地址，安装它最新 Release 里的插件包。这类插件没有经过索引审核，显示为「未收录」。
- **详情页**：点任一插件进入，依次显示简介、访问权限、仓库的 README 和下载量，可一键在 GitHub 打开。
- **确认框**：安装前列出来源、权限，以及助手和语言服务器会启动的命令。助手和语言服务器以你的用户权限运行，只安装你信任的插件。
- **写插件**：从[模板仓库](https://github.com/AgentTerm/agentterm-plugin-template)开始，见[作者指南](plugin-kit/docs/authoring.zh-CN.md)和[规格](Docs/Plugins.md)。

目前索引里是五个官方示例，插件格式仍可能调整。

## 命令分块

Shell 会话（zsh 和 bash）里，每条命令的输出是一个块，左侧色条表示成功、失败或运行中。悬停可以看到退出码和耗时，并复制命令、复制输出、重新运行或发给助手。「重新运行」和「发给助手」只填入输入，不会替你按回车。工作台通过环境变量加载自己的集成脚本，不修改你的 Shell 配置文件。启动前设置 `AGENTTERM_SHELL_INTEGRATION=0` 可关闭。

## 快捷键

| 操作 | 快捷键 |
| --- | --- |
| 打开项目 / 新建会话 | ⌘O / ⌘N |
| 搜索会话与命令 / 在终端或编辑器内查找 | ⌘K / ⌘F |
| 快速打开文件（支持 `路径:行号`） | ⌘P |
| 跳到上一个 / 下一个命令块 | ⌘↑ / ⌘↓ |
| 切换项目栏 / 工作面板 | ⌘B / ⌘J |
| 进入或退出分屏 | ⌘D |
| 浏览文件 / 审阅 Git 更改 | ⇧⌘E / ⇧⌘G |
| 保存 / 重命名会话 | ⌘S / ⇧⌘R |
| 关闭窗口 / 停止并移除会话 | ⌘W / ⇧⌘W |

## 数据与权限

请只打开可信项目。终端、Git 钩子和助手进程以当前 macOS 用户权限运行，可能访问网络。目录选择器只限制工作台的文件接口，终端命令没有沙箱隔离。

项目路径、会话信息和布局保存在 `~/Library/Application Support/AgentTerm Electron/workspace.sqlite`。每个会话由独立的辅助进程在内存里维护终端画面的镜像。辅助进程存活时可以重连，并恢复当前画面、终端模式和最近 5000 行回滚。重启电脑会结束进程。助手状态只保存在该进程中，不写入磁盘。Shell 和 CLI 也可能自行记录历史。

工作台会在你的仓库里写两类私有引用：检查点在 `refs/agentterm/checkpoints/`，随会话移除而清理；硬重置前的备份在 `refs/agentterm/reset-backup/`，不会自动清理，可用 `git update-ref -d` 删除。两者都不会被推送。

## 开发与测试

在已安装依赖的项目中运行以下命令。集成测试会打开隔离的 Electron 窗口，启动真实 Shell，断开后重连并检查环境变量。打包命令在 `dist/electron/` 生成当前平台的应用目录。

```sh
npm run typecheck
npm test
npm run build
npm run test:electron
npm run package
npm run test:packaged
```

`test:packaged` 需在 `package` 之后运行。它不打开窗口，用打包产物在隔离的会话命名空间里启动真实 Shell，检查重连和停止。修改依赖后请运行 `npm install` 并提交更新后的锁文件。

接手开发时，先看[开发交接文档](Docs/HANDOFF.md)中的环境搭建、故障排查和手动验收步骤。实现细节和协作流程见[架构和测试记录](Docs/Delivery.md)与[贡献指南](CONTRIBUTING.md)。

在应用内审批助手请求仍在规划中。语言服务器的语义高亮、诊断、悬停和跳转定义用本机的 clangd、gopls 和 SourceKit-LSP 测试过，rust-analyzer 和 Python 的服务器尚未实测。助手状态与通知目前只用脚本模拟的助手测试过，尚未用真实助手会话验收。Git 同步只用本地仓库测试过，尚未对真实的 SSH 或 HTTPS 远端验收。

[Swift 预览版](https://github.com/AgentTerm/AgentTerminal/tree/6cc3152)保留用于对照，原有 Swift 脚本与 Electron 构建流程相互独立。

## 许可证

AgentTerm 采用 [Apache License 2.0](LICENSE)。内置的 xterm.js、Monaco Editor、marked 和 DOMPurify 保留各自的[许可声明](NOTICE)。第三方助手 CLI 需要单独安装。
