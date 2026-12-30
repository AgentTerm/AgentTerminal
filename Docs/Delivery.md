# AgentTerm 0.2 · Electron 迁移与验收

主入口为 `npm start`。Vite 将 React 和 TypeScript 编译到 `ui-dist/`，Electron 加载本机文件，无须运行 HTTP 服务。Swift 0.1 预览版仍可通过旧脚本构建，Electron 运行时不调用 Swift 程序。

## 与 0.1 的对应关系

| 职责 | 0.1 | 0.2 |
| --- | --- | --- |
| 窗口、菜单、目录信任 | AppKit、WKWebView | Electron BrowserWindow、Menu、dialog |
| 前端 | Web 目录内的脚本 | React 工作台骨架、欢迎页和输入对话框，沿用已有会话、文件、审阅和终端控件 |
| 通信 | WebKit 消息 | 隔离的 preload、主框架来源检查、白名单 IPC |
| 终端 | Swift 和 forkpty | 独立 Node 子进程、node-pty、xterm.js |
| 重连 | 命名管道 | Unix 域套接字，Windows 使用命名管道，按会话校验连接 |
| 文件和 Git | Foundation、Process | Node 文件接口、Git CLI 参数数组、独立操作队列 |
| 数据 | state.json | Node 内置 SQLite，保存授权目录、会话描述和布局 |

## 会话与数据边界

1. 只有原生目录选择器确认信任后，主进程才登记项目路径及目录身份。每次读写前复核项目目录。文件接口拒绝绝对路径、上级目录、符号链接与 Git 内部文件，文本上限 2 MiB。
2. 每个会话由独立辅助进程持有 PTY。关闭客户端连接不会给 Shell 发送退出命令。重连时输出缓冲区在内存中保留约 384–512 KiB。长输出可能从控制序列中间开始，重启系统无法恢复进程。
3. 在 macOS 上，Electron 使用 `~/Library/Application Support/AgentTerm Electron/`。原 Swift 目录及进程保持独立。首次使用需要重新授权，避免复制旧授权或误连接旧进程。
4. 终端、项目脚本和 Git 钩子拥有本机用户权限。渲染进程启用沙箱和上下文隔离，不能直接访问 Node。该隔离不适用于用户在终端运行的程序。
5. Git 操作按文件执行。提交前重新校验分支、HEAD 和暂存内容。新工作树从 HEAD 分离检出，移除会话时不会自动清理工作树。

## 验证入口

| 命令 | 覆盖范围 |
| --- | --- |
| `npm test` | SQLite 事务与目录身份、文件冲突、Git 暂存与工作树、真实 PTY 与内存双向流重连、前端状态、xterm.js 字节流 |
| `npm run build` | Vite 构建、复制本机终端资源 |
| `npm run test:electron` | 独立临时配置、Electron 窗口、preload 权限边界、中文文件 IPC、独立辅助进程、重连回放、过期输入拒绝及停止会话 |
| `npm run package` | electron-builder 的本机应用目录，包含 node-pty 和可执行辅助程序 |

本次本机测试在 Apple Silicon 上使用了已有的开源依赖与 Electron 45.4.1 组件。前端构建、Node 测试以及隔离窗口中的文件 IPC 和真实 PTY 重连测试通过。标准 npm 联网安装与 electron-builder 流程由 CI 单独验证。未使用真实 Agent 账号，尚未验收 Windows、Linux、中文输入法候选窗或长时间全屏交互。

## 后续工作

编辑器和分屏沿用当前轻量实现。Monaco、Dockview、逐块审阅、检查点、Agent hooks、ACP 和自动更新仍在规划中。当前不提供经过 Developer ID 签名和 Apple 公证的发行包。
