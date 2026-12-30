# AgentTerm 0.1 · 需求、界面与架构

## 用户任务与验收

| 用户任务 | 操作与验收标准 | 测试入口 |
|---|---|---|
| 两个任务切换不打断进程 | 每会话一个 PTY，调整布局后终端收到新尺寸，输入输出不会跨会话 | TerminalTests、Bridge.cjs |
| 分开并行修改 | 打开当前目录或创建独立工作树，退出会话不自动删除文件 | WorkspaceTests、Web.cjs |
| 查看、修改本地文件 | 目录按需展开，打开文本、保存，检测外部修改并保留编辑草稿 | WorkspaceTests、Web.cjs |
| 先审阅再提交 | 用真实 Git 状态区分暂存和未暂存，选文件看差异，确认后仅提交暂存区 | WorkspaceTests、Web.cjs |
| 在代码行提出问题 | Agent 会话中行内评论包含文件和行号，插入终端时去除控制符并由用户决定是否发送 | Bridge.cjs、手动验证 |
| 重开应用继续工作 | 仍在运行时重新连接，进程已结束时用户点击才启动新进程，删除后台会话后不残留运行中的 Shell | BrokerTests、Web.cjs |

## 交互取舍

初次启动不填示例数据。中心的本地项目入口负责选择信任边界，四个快捷入口按任务选择工具。进入项目后左侧以项目分组，中心保留终端原生交互，右侧文件、编辑、审阅共用当前工作目录。窄窗口优先留出终端宽度，分屏时收起工具面板。不同工作树不能复用同一份编辑草稿。

保留原型的石墨色底、薄荷色主操作、紧凑标签和键盘路径。和早期原型相比，真实终端由 CLI 自己提供模型、权限和输入界面。工作台只报告进程生命周期，避免把进程存在误报为 Agent 正在推理。

## 技术结构

| 边界 | 职责 |
|---|---|
| AppKit 与 WKWebView | 原生菜单和文件夹选择器，只加载应用自带页面。主框架通过具名消息请求白名单操作，禁止任意网页进入工作台。 |
| Web/app.js | 会话、文件、编辑、差异、提交确认、分屏与快捷键。所有项目内容均按文本处理。 |
| Web/bridge.js | xterm.js、查找、终端尺寸、UTF-8 字节流、消息的会话标识和连接标识。每个连接有独立发送队列。 |
| App.swift 与 LocalState.swift | 项目目录授权与文件身份复核、布局落盘、前后端桥接。工作区命令与终端输入使用不同队列。 |
| Broker.swift | 每会话独立后台进程，命名管道在用户私有目录中。重新连接更换令牌，旧窗口不会继续向新连接输入。应用限制每个连接同时等待 WebKit 处理的包数。 |
| TerminalSession.swift 与 PTY.c | forkpty 创建控制终端，posix_spawn 启动指定工具，分离字节流、尺寸变更、子进程回收和停止。 |
| Workspace.swift | 相对路径文件接口、保存时版本校验、Git 命令和工作树。 |

## 与最终方案的差异

构建环境无法解析 npm 域名，缺少 Electron 运行时。首个可执行版本采用 Swift、AppKit、WKWebView 和本地可用的 MIT 版 xterm.js。此版本只面向 macOS。页面与原生服务隔着消息接口，未来可独立替换宿主。使用轻量文本编辑器、统一 Diff 和本地 JSON 索引，尚未采用 Monaco、SQLite 或 ACP。

当前实现提供按文件暂存。尚未交付逐个 hunk 操作、自动检查点与回退、最近一轮独立 Diff、命令 Blocks、统一权限收件箱、沙箱、自动更新和跨平台安装包。应用内的 Git 操作仅限本地仓库，推送请使用终端或其他 Git 客户端。

## 运行边界与复核

- 重连重放最近约 384–512 KiB 原始输出，滚动历史与进程同寿命。长输出可能从字符或控制序列中间开始，不能等同于完整屏幕快照。机器重启后需重新启动进程。
- 编译、后端集成、前端状态机与真实图形界面分开验收。终端字节流支持中文不代表已经验证简体拼音候选窗。真实账号和付费请求不会作为自动化测试步骤。
- 源码采用 Apache-2.0，第三方许可见 NOTICE。预览包使用 ad-hoc 签名，尚未完成 Developer ID 签名与 Apple 公证。代码中未嵌入第三方 CLI 或订阅凭证。

## 本次验收记录

在 Apple Silicon 上用 Swift 6.4 的 Swift 5 语言模式完成构建。以下结果来自测试脚本和对压缩包解包后的复验。

| 层级 | 结果 | 验证方式 |
|---|---|---|
| 真实终端与进程 | 通过 | zsh、调整窗口、中文、并行 PTY 各 256 KiB、挂断、停止忽略挂断信号的前台任务、阻塞写入、重连前后 Shell 变量与退出码 |
| 文件与 Git | 通过 | 临时仓库、未跟踪文件、删除、分支或暂存内容改变后拒绝旧确认、防止单文件操作递归暂存目录、仅提交已暂存内容、独立 Worktree、外部编辑冲突 |
| 前端状态和桥接 | 通过 | 模拟 DOM 与消息通道，覆盖创建、分屏、保存、评论文本处理、移除失败保留记录 |
| 内置终端库 | 通过 | 实际打包的 xterm.js 解析分块 UTF-8 与 ANSI，切换备用屏幕，并加载查找插件 |
| 应用包 | 通过 | 解压 ZIP，检查本地签名和 Web 资源一致性，直接用解压后的二进制运行后台进程重连测试 |
| 图形界面 | 部分通过 | 在 macOS 上验证了原生窗口、欢迎页、目录信任提示、Shell 初始焦点、编辑器中文粘贴与保存、Git 差异与单文件暂存、双终端分屏及逐个停止。尚未验证拼音候选窗和全屏 CLI 交互。 |
| 在线服务 | 未测试 | 使用隔离的 CLI 替身测试启动参数，不连接真实账号或产生付费请求 |

每次构建的 ZIP 校验值由 `./Scripts/verify-release.sh` 输出。

### 测试日志

```text
PASS Finder PATH, safe resolution and numeric nvm versions
PASS invalid agent and missing working directory rejected
PASS interactive zsh, real PTY, working directory, resize, Unicode and exit code
PASS all three CLI routes with isolated stubs, initial size and short-lived children
PASS two concurrent PTYs, 256 KiB each, partial writes, drain and isolation
PASS forced stop for a blocked session ignoring hangup
PASS explicit stop, repeated stop and release
PASS local authorization & persistence
PASS broker: real shell, resize, detach, replay, reconnect, process state, exit 23
PASS stop detached session, foreground job ignoring HUP, and repeat stop
PASS reject changed staging area during review
PASS new file diff, literal path, unborn branch, staged-only commit
PASS detached worktree isolation, deleted-file diff and staging
PASS reject stale branch and blob, allow unstaged edits during review
PASS missing parent diff/stage/unstage, reject recursive directory changes
PASS binary, large, symlink, .git and empty commit message rejection
PASS project bridge contract: Unicode, stale save, Git stage/commit/diff/unstage, rejected path escape
PASS JS bridge: fit, resize, queued input, UTF-8 chunks, isolation, paste, disposal
Web state tests passed (mock DOM/IPC, no graphical rendering)
PASS bundled xterm.js: UTF-8, ANSI, alternate screen, search add-on load
PASS all checks
```
