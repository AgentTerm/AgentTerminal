# AgentTerm 0.2 · Electron 迁移与验收

主入口为 `npm start`。Vite 将 React 和 TypeScript 编译到 `ui-dist/`，Electron 加载本机文件，无须运行 HTTP 服务。Swift 0.1 预览版仍可通过旧脚本构建，Electron 运行时不调用 Swift 程序。

## 与 0.1 的对应关系

| 职责 | 0.1 | 0.2 |
| --- | --- | --- |
| 窗口、菜单、目录信任 | AppKit、WKWebView | Electron BrowserWindow、Menu、dialog |
| 前端 | Web 目录内的脚本 | React 工作台骨架、欢迎页和输入对话框，沿用已有会话、文件、审阅和终端控件 |
| 通信 | WebKit 消息 | 隔离的 preload、主框架来源检查、白名单 IPC |
| 终端 | Swift 和 forkpty | 独立 Node 子进程、node-pty、xterm.js，辅助进程内用无头 xterm 维护画面镜像 |
| 重连 | 命名管道 | Unix 域套接字，Windows 使用命名管道，按会话校验连接 |
| 文件和 Git | Foundation、Process | Node 文件接口、Git CLI 参数数组、独立操作队列 |
| 数据 | state.json | Node 内置 SQLite，保存授权目录、会话描述、布局和工作树的创建基点 |
| 助手状态 | 无 | 辅助进程旁的状态侧通道，Claude Code 经会话级 hooks 上报，其余助手依据终端通知序列 |

## 会话与数据边界

1. 只有原生目录选择器确认信任后，主进程才登记项目路径及目录身份。每次读写前复核项目目录。文件接口拒绝绝对路径、上级目录、符号链接与 Git 内部文件，文本上限 2 MiB。
2. 每个会话由独立辅助进程持有 PTY。关闭客户端连接不会给 Shell 发送退出命令。辅助进程用无头终端镜像解析全部输出，重连时发送当前画面、终端模式和最近 5000 行回滚的快照，上限 4 MiB。客户端积压超过 1 MiB 时暂停 PTY，30 秒无读取进展才断开该客户端，程序本身不受影响。重启系统无法恢复进程。DECSC 保存的光标、制表位和 Kitty 键盘协议标志不在快照内。
3. 在 macOS 上，Electron 使用 `~/Library/Application Support/AgentTerm Electron/`。原 Swift 目录及进程保持独立。首次使用需要重新授权，避免复制旧授权或误连接旧进程。
4. 终端、项目脚本和 Git 钩子拥有本机用户权限。渲染进程启用沙箱和上下文隔离，不能直接访问 Node。该隔离不适用于用户在终端运行的程序。
5. Git 暂存可按文件或按差异块执行。按块操作时界面只传块序号和差异摘要，主进程重新生成补丁，差异已变化即拒绝。提交前重新校验分支、HEAD 和暂存内容。新工作树默认从 HEAD 分离检出，也可同时创建分支。移除会话时先展示工作树状态。存在未提交项、未被分支或标签引用的提交，或其他会话仍在使用时，不提供删除。删除使用不带 `--force` 的 `git worktree remove`，被 `.gitignore` 忽略的文件会随工作树删除。工作树操作仅限数据目录 `Worktrees/` 下且已登记在仓库中的路径。
6. 助手状态保存在辅助进程的内存里，不写数据库。Claude Code 的 hooks 通过 `--settings` 参数只对该会话生效，hook 程序只上报事件名、通知类型和工具名，退出码恒为 0，不读取也不传递提示正文。应用不修改 `~/.claude`、`~/.codex` 和项目目录。系统通知只含固定文案和会话标题。

## 验证入口

| 命令 | 覆盖范围 |
| --- | --- |
| `npm test` | SQLite 事务与目录身份、文件冲突、Git 暂存与工作树、工作树安全删除与越界拒绝、按块暂存与外部并发修改、真实 PTY 重连、全屏程序回放保真、背压与异常退出、助手状态（脚本模拟的助手）、前端状态、xterm.js 字节流。共 67 项，另有 3 个脚本 |
| `npm run build` | Vite 构建、复制本机终端资源 |
| `npm run test:electron` | 独立临时配置、Electron 窗口、preload 权限边界、中文文件 IPC、工作树与按块暂存 IPC、重连回放、渲染进程崩溃后恢复全屏程序、输入法合成事件模拟、16 MiB 输出、异常退出提示、助手状态到达窗口及重载后恢复 |
| `npm run package` | electron-builder 的本机应用目录，包含 node-pty 和可执行辅助程序。node-pty 在打包时由源码编译，需要 Xcode 命令行工具 |
| `npm run test:packaged` | 不打开窗口。核对打包文件清单和 spawn-helper 权限，用打包产物里的 Electron、辅助进程和 node-pty 在随机会话命名空间中启动真实 Shell，验证读写、重连到同一进程和停止 |

2026-12-30 在 Apple Silicon、Node.js 22.12.0 上，上表全部命令通过。`package-lock.json` 共 341 个条目，全部来自 registry.npmjs.org 并带完整性校验。随应用分发的运行时依赖为 node-pty、node-addon-api 和三个 @xterm 包，均为 MIT。更新后的 CI 工作流尚未在 GitHub Actions 上运行。未使用真实 Agent 账号，尚未验收打包后的窗口、Windows、Linux、中文输入法候选窗或真实助手的长时间交互。

## 后续工作

编辑器和分屏沿用当前轻量实现。Monaco、Dockview、按块丢弃、检查点、Codex 与 Gemini 的细分状态、ACP 和自动更新仍在规划中。当前不提供经过 Developer ID 签名和 Apple 公证的发行包。`asar` 处于关闭状态，辅助进程和 hook 程序依赖 `ELECTRON_RUN_AS_NODE`，签名发行前需评估改用 asar 加 asarUnpack 或 utilityProcess。
