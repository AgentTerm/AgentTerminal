# AgentTerm

[English](README.md) · 简体中文

**一款基于 Electron 的终端工作台，支持并排运行编程助手、重连仍在运行的 Shell，以及审阅 Git 更改。**

左边让编程助手改代码，右边跑测试。改完后直接打开文件、查看差异，把具体行号和问题发回助手的输入框，再选择要暂存和提交的文件。

**0.2 Electron 预览版** · React + TypeScript · Vite · xterm.js · node-pty · SQLite · [Apache-2.0](LICENSE)

工作台界面目前使用简体中文。只使用 Shell 时，无须注册账号或安装编程助手。

## 构建与启动

建议使用 Node.js 24、npm 和 Git。macOS 上请安装 Xcode 命令行工具，供原生模块在需要时编译。首次安装要下载 npm 依赖和 Electron 运行时。

```sh
git clone https://github.com/yinghuiwang/AgentTerminal.git
cd AgentTerminal
npm install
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
| Gemini CLI | `gemini` | [Gemini CLI](https://github.com/google-gemini/gemini-cli) |

各 CLI 需要单独安装并登录，AgentTerm 直接启动本机的可执行文件。若提示找不到 CLI，可用 `command -v` 检查命令位置。Finder 的 PATH 可能与 Shell 不同，工作台也会检查 Homebrew、npm、pnpm、nvm、Volta 和 Bun 的常用安装路径。

- **针对某一行提问。** 在助手会话的差异视图点击行内评论按钮。工作台会将路径、行号和问题填入终端，等你检查后再按回车发送。
- **隔离并行改动。** 如果仓库已有提交，新建会话时可选择「新 Worktree」。新目录从当前 HEAD 检出，处于分离头指针状态。建议先用 `git switch -c my-feature` 建分支，再提交。移除会话会保留工作树。
- **判断运行状态。** 指示灯反映进程是否运行。提示、审批、模型选择、账号和计费由各 CLI 管理。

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

项目路径、会话信息和布局保存在 `~/Library/Application Support/AgentTerm Electron/workspace.sqlite`。每个会话由独立的辅助进程在内存里保留近期输出。辅助进程存活时可以重连，重启电脑会结束进程。Shell 和 CLI 也可能自行记录历史。

## 开发与测试

在已安装依赖的项目中运行以下命令。集成测试会打开隔离的 Electron 窗口，启动真实 Shell，断开后重连并检查环境变量。打包命令在 `dist/electron/` 生成当前平台的应用目录。

```sh
npm run typecheck
npm test
npm run build
npm run test:electron
npm run package
```

接手开发时，先看[开发交接文档](Docs/HANDOFF.md)中的环境搭建、故障排查和手动验收步骤。实现细节和协作流程见[架构和测试记录](Docs/Delivery.md)与[贡献指南](CONTRIBUTING.md)。

当前预览版支持按文件暂存。按差异块暂存、自动检查点和统一审批收件箱仍在规划中。

[Swift 预览版](https://github.com/yinghuiwang/AgentTerminal/tree/6cc3152)保留用于对照，原有 Swift 脚本与 Electron 构建流程相互独立。

## 许可证

AgentTerm 采用 [Apache License 2.0](LICENSE)。内置的 xterm.js 和搜索插件保留各自的 [MIT 声明](NOTICE)。第三方助手 CLI 需要单独安装。
