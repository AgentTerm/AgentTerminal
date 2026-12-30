# AgentTerm

[English](README.md) · 简体中文

**一款基于 Electron 的终端工作台，支持并排运行编程助手、重连仍在运行的 Shell，以及审阅 Git 更改。**

左边让编程助手改代码，右边跑测试。改完后直接打开文件、查看差异，把具体行号和问题发回助手的输入框，再选择要暂存和提交的文件。

**0.2 Electron 预览版** · React + TypeScript · Vite · xterm.js · node-pty · SQLite · [Apache-2.0](LICENSE)

工作台界面目前使用简体中文。只使用 Shell 时，无须注册账号或安装编程助手。

## 构建与启动

建议使用 Node.js 24（最低 22.12.0）、npm 和 Git。macOS 上请安装 Xcode 命令行工具，供原生模块在需要时编译。`npm ci` 严格按 `package-lock.json` 安装。Electron 运行时约 120 MB，在首次 `npm start` 时下载。

```sh
git clone https://github.com/yinghuiwang/AgentTerminal.git
cd AgentTerminal
npm ci
npm start
```

当前验证平台为 macOS Apple Silicon。Linux 和 Windows 仍待验证。Electron 版本独立于 Swift 预览版运行，首次启动请重新选择项目。旧版会话不会自动迁移，请在旧版中重连或停止。

## 五分钟上手

1. **打开仓库。** 点击「打开本地项目」，选择可信 Git 仓库的根目录并核对路径。普通文件夹也支持终端和文件操作。
2. **启动 Shell。** 依次选择「Shell」「当前目录」「启动会话」。运行 `git status` 和 `export AT_DEMO=hello`。按 **⌘D** 选择「新建并排 Shell」。两个终端共享文件，各自保留独立的环境变量。
3. **编辑文件。** 按 **⇧⌘E** 打开不超过 2 MiB 的 UTF-8 文本文件，按 **⌘S** 保存。如果其他程序已修改文件，请先复制草稿，再重新读取。
4. **审阅差异。** 按 **⇧⌘G** 选择文件，点击「暂存」。确认本地提交前请核对完整列表，其中也包含从其他工具暂存的文件。提交不会自动推送。
5. **重连会话。** 按 **⌘Q** 退出，重新打开应用，选择最初的会话。输入 `echo "$AT_DEMO"`。如果原 Shell 仍在运行，会输出 `hello`。如果原进程已结束，选择会话会启动新进程。

要停止会话，请右键选择「停止并移除会话」。关闭窗口或退出应用会保留正在运行的会话。

## 使用编程助手

| 会话 | 本机命令 | 安装入口 |
| --- | --- | --- |
| Shell | `/bin/zsh` | macOS 自带 |
| Claude Code | `claude` | [Claude Code](https://code.claude.com/docs/en/overview) |
| Codex | `codex` | [Codex CLI](https://github.com/openai/codex) |
| Grok Build（原 Cursor CLI） | `grok`，找不到时用 `cursor-agent` | [Grok Build](https://docs.grok.com/build/overview) |
| Gemini CLI | `gemini` | [Gemini CLI](https://github.com/google-gemini/gemini-cli) |

各 CLI 需要单独安装并登录，AgentTerm 直接启动本机的可执行文件。若提示找不到 CLI，可用 `command -v` 检查命令位置。Finder 的 PATH 可能与 Shell 不同，工作台也会检查 Homebrew、npm、pnpm、nvm、Volta 和 Bun 的常用安装路径。

- **针对某一行提问。** 在助手会话的差异视图点击行内评论按钮。工作台会将路径、行号和问题填入终端，等你检查后再按回车发送。
- **隔离并行改动。** 如果仓库已有提交，新建会话时可选择「新 Worktree」。新目录从当前 HEAD 检出，处于分离头指针状态。可在同一对话框填写分支名。移除会话时，工作台会列出未提交的项和未被任何分支或标签引用的提交，只有不会丢失内容时才提供删除，且从不强制删除。⌘K 中的「管理工作树」会列出之前会话留下的工作树。
- **只暂存一部分。** 审阅面板的每个差异块都有单独的暂存或取消暂存按钮。
- **看出哪个会话在等你。** 对 Claude Code，侧栏区分运行中、等待输入、等待审批和完成未读，工具栏显示等待处理的会话数。你没在看的会话需要处理时会发系统通知。相关 hooks 只通过该会话的命令行参数传入，不修改 `~/.claude` 和项目目录。Codex、Grok Build 与 Gemini CLI 目前只能依据终端通知显示「需要关注」。提示、审批、模型选择、账号和计费由各 CLI 管理。

## 快捷键

| 操作 | 快捷键 |
| --- | --- |
| 打开项目 / 新建会话 | ⌘O / ⌘N |
| 搜索会话与命令 / 查找终端输出 | ⌘K / ⌘F |
| 切换项目栏 / 工作面板 | ⌘B / ⌘J |
| 进入或退出分屏 | ⌘D |
| 浏览文件 / 审阅 Git 更改 | ⇧⌘E / ⇧⌘G |
| 保存 / 重命名会话 | ⌘S / ⇧⌘R |
| 关闭窗口 / 停止并移除会话 | ⌘W / ⇧⌘W |

## 数据与权限

请只打开可信项目。终端、Git 钩子和助手进程以当前 macOS 用户权限运行，可能访问网络。目录选择器只限制工作台的文件接口，终端命令没有沙箱隔离。

项目路径、会话信息和布局保存在 `~/Library/Application Support/AgentTerm Electron/workspace.sqlite`。每个会话由独立的辅助进程在内存里维护终端画面的镜像。辅助进程存活时可以重连，并恢复当前画面、终端模式和最近 5000 行回滚。重启电脑会结束进程。助手状态只保存在该进程中，不写入磁盘。Shell 和 CLI 也可能自行记录历史。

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

按差异块丢弃、自动检查点和在应用内审批助手请求仍在规划中。助手状态与通知目前只用脚本模拟的助手测试过，尚未用真实助手会话验收。

[Swift 预览版](https://github.com/yinghuiwang/AgentTerminal/tree/6cc3152)保留用于对照，原有 Swift 脚本与 Electron 构建流程相互独立。

## 许可证

AgentTerm 采用 [Apache License 2.0](LICENSE)。内置的 xterm.js 和搜索插件保留各自的 [MIT 声明](NOTICE)。第三方助手 CLI 需要单独安装。
