# AgentTerm 0.2.0 开发交接

更新于 2026-12-30 · [公开仓库](https://github.com/yinghuiwang/AgentTerminal) · [Electron 迁移基线 `a61cfa2`](https://github.com/yinghuiwang/AgentTerminal/commit/a61cfa21d8e7ad86930f7ee439d49b8996e888d9) · [Apache-2.0](../LICENSE)

**接手结论**　`main` 已切换到 Electron。当前预览版可运行并排终端、重连存活的 Shell、编辑文本和按文件审阅 Git 更改。macOS CI 已通过应用目录打包。仍需验证真实助手长会话、中文输入法和跨平台行为，尚无签名公证的发行包。

建议先跑隔离测试，再用临时仓库做一次手动验收。已有会话的机器上，先读[数据与会话](#数据与会话)，避免误停进程或丢失工作树。

## 从干净目录启动

仓库名为 `AgentTerminal`，应用名为 `AgentTerm`。建议用 Node.js 24 与 CI 保持一致，最低版本为 22.12.0。准备 npm、Git 和 macOS Xcode 命令行工具。只验证 Shell 无需安装或登录任何助手。

```sh
git clone https://github.com/yinghuiwang/AgentTerminal.git
cd AgentTerminal
git rev-parse --short HEAD
node -v
npm -v
npm install
npm run typecheck
npm test
npm run test:electron
npm start
```

基线未提交 `package-lock.json`，首次安装使用 `npm install`。保留安装脚本，以便准备原生 PTY 辅助程序。若要精确复查迁移时的源码，在新克隆中安装前执行 `git switch --detach a61cfa2`。继续开发时切回 `main`。

`npm start` 先构建再启动，窗口加载本地文件。改动界面后需重新构建并重启。不要直接改生成目录 `ui-dist/`。在单独的终端执行 `npm run package` 可生成 `dist/electron/` 下的应用目录，当前脚本使用 `electron-builder --dir`，不会生成可分发的 DMG。

## 验证记录

[迁移基线的 GitHub Actions](https://github.com/yinghuiwang/AgentTerminal/actions/runs/52665314688) 在 macOS、Node.js 24 下完成了以下检查。工作流见 [macos.yml](../.github/workflows/macos.yml)。

| 检查 | 结果 | 覆盖范围 |
| --- | --- | --- |
| `npm install --no-audit --no-fund` | 通过 | 从干净检出安装依赖 |
| `npm run typecheck` | 通过 | [tsconfig.json](../tsconfig.json) 只检查渲染层 TSX，未覆盖 CommonJS 和共享 JS |
| `npm test` | 通过 | [存储、文件与 Git](../Tests/workspace.test.cjs)、[真实 PTY](../Tests/terminal.test.cjs) 和 [桥接](../Tests/Bridge.cjs)、[工作台](../Tests/Web.cjs)、[xterm](../Tests/Xterm.cjs) 脚本 |
| `npm run test:electron` | 通过 | [隔离窗口测试](../Tests/electron-smoke.cjs) 使用临时配置，检查渲染隔离、中文文件读取、Shell 重连、回放、旧连接输入拒绝与停止 |
| `npm run package` | 通过 | 构建应用目录。此步骤未启动打包后的应用，也未签名公证或发布 |

本机 Apple Silicon 上做了两轮验证。

- 开发包使用已有依赖和 Electron 45.4.1 组件，通过隔离窗口测试，手动检查了欢迎页、项目选择与信任确认、Shell 焦点和文件树。该开发包仅供本机调试。
- 从 `a61cfa2` 导出干净源码，使用 Node.js 24.22.3 和 npm 11.19.1 联网安装依赖。类型检查、5 项 Node 测试、3 个前端测试脚本和 Vite 构建均通过。此轮未复测打包后的应用。

## 手动验收

用本机终端创建一次性仓库，复制最后打印的路径。基线提交使用临时身份，不改全局 Git 配置。

```sh
demo=$(mktemp -d)
git -C "$demo" init -q
printf '第一行\n' > "$demo/demo.txt"
git -C "$demo" add demo.txt
git -C "$demo" -c user.name=Demo -c user.email=demo@example.com commit -qm "Initial file"
printf '%s\n' "$demo"
```

| 操作 | 预期结果 |
| --- | --- |
| 「打开本地项目」选择临时仓库根目录，确认路径，选择「Shell」和「当前目录」 | 终端中的 `git status` 显示工作区干净 |
| 在第一个 Shell 运行 `export AT_DEMO=hello`，用 ⌘D 新建并排 Shell，在两边运行 `echo "$AT_DEMO"` | 只有第一个输出 `hello`，两个 Shell 可见同一个文件 |
| 在没有其他未保存工作时按 ⌘Q，重新启动并点选第一个会话，再检查变量 | 原进程存活时仍返回 `hello`。只看到旧输出不能证明重连成功 |
| ⇧⌘E 打开 `demo.txt`，修改但不保存。在 Shell 运行 `echo external >> demo.txt`，再按 ⌘S | 应提示冲突。核对磁盘保留外部修改，复制草稿后重新读取 |
| ⇧⌘G 查看差异，暂存、取消暂存，再次暂存。打开提交确认后从外部终端执行 `git -C "$demo" restore --staged demo.txt` | 确认时应拒绝过期提交，刷新后文件仍有未暂存修改 |
| 从同一项目新建独立工作树，执行 `git worktree list`，在新目录改文件 | 新工作树从已提交的 HEAD 开始，与原目录修改互不影响。停止会话后工作树仍在 |

验收后仅对测试会话使用「停止并移除会话」。用 `git worktree list` 核对路径，在每个待清理目录检查 `git status` 和未合并提交。需要保留的分离提交先创建分支。确认无需保留后再用 `git worktree remove <路径>` 清理，避免强制删除。

## 修改入口

| 需求 | 先读这些文件 | 改动时注意 |
| --- | --- | --- |
| 界面、分屏、编辑器、审阅 | [renderer/main.tsx](../renderer/main.tsx)、[Web/app.js](../Web/app.js)、[构建脚本](../Scripts/build-ui.mjs) | React 负责骨架、欢迎页和输入框。主要交互仍在共享 JS 中。Electron 入口是 [renderer/index.html](../renderer/index.html)，旧版使用 Web/index.html |
| 窗口、菜单、IPC | [main.cjs](../electron/main.cjs)、[preload.cjs](../electron/preload.cjs) | 新操作要同步更新白名单、主进程分发和测试。保留主框架来源校验、上下文隔离和渲染沙箱 |
| 终端输入、缩放、重连 | [bridge.js](../Web/bridge.js)、[sessions.cjs](../electron/sessions.cjs)、[protocol.cjs](../electron/protocol.cjs)、[worker.cjs](../electron/worker.cjs)、[terminal.cjs](../electron/terminal.cjs) | 先区分 UI 连接和持有 PTY 的独立进程。保留连接令牌检查、回放期间的输入保护和输出确认机制 |
| 授权、布局和会话记录 | [store.cjs](../electron/store.cjs) | 使用内置 node:sqlite。改表结构时验证旧库打开、事务回滚及项目目录被替换的场景 |
| 文件、暂存和工作树 | [workspace.cjs](../electron/workspace.cjs)、[main.cjs](../electron/main.cjs) | 磁盘操作排队执行。保留目录身份、文件版本、路径边界及提交前的分支、HEAD、暂存内容校验 |
| 原生依赖与打包 | [package.json](../package.json)、[prepare-pty.cjs](../Scripts/prepare-pty.cjs) | 安装后和打包后均检查 spawn-helper 的执行权限。变更 Electron 或 node-pty 后应从打包应用启动真实 Shell |

完整的新旧技术对应关系见[架构与测试记录](Delivery.md)。[Swift 0.1 基线](https://github.com/yinghuiwang/AgentTerminal/tree/6cc3152)可作行为对照。旧版构建脚本和 `dist/AgentTerm.app` 对应 Swift，Electron 无需运行它们。修改共享 Web 文件时注意两端兼容性。

## 数据与会话

- macOS 数据根目录为 `~/Library/Application Support/AgentTerm Electron/`。`workspace.sqlite` 保存授权目录及身份、布局、会话描述和连接密钥。不要上传数据库、密钥、终端输出或真实项目路径。旧 Swift 的 `AgentTerm/state.json` 独立保留，首次使用 Electron 需重新授权。
- 退出应用会断开客户端。独立辅助进程可继续运行，重选会话会尝试重连，若进程已结束则启动新进程。重启系统后无法恢复原进程。仅在内存保留约 384–512 KiB 近期输出，无法保证完整回放。未保存草稿也不能依赖重启恢复。
- `Worktrees/` 可能包含唯一一份未提交修改。不要将整个数据根目录当作缓存删除。关闭前先保存草稿，确需终止任务时右键选择「停止并移除会话」。该操作会停止对应进程，保留磁盘文件和工作树。
- 文件面板限制在已授权目录内，拒绝路径越界、符号链接和 Git 内部文件，支持不超过 2 MiB 的 UTF-8 文本。终端、助手、项目脚本和 Git 钩子仍使用当前用户权限。仅打开可信项目。提交会包含所有已暂存文件，包括其他工具加入的内容，不自动推送。

## 常见故障

| 现象 | 排查顺序 |
| --- | --- |
| 终端能运行 npm，安装仍报 `ENOTFOUND` | 在报错的同一个环境检查 `command -v node`、`command -v npm`、`npm config get registry` 和 `npm ping`。帮助页只能证明命令能启动。检查该环境的 DNS、代理和网络权限。若 registry 可达，再看 Electron 二进制下载的实际报错 |
| 缺少 React 类型或找不到 electron | 运行 `npm ls @types/react @types/react-dom electron`，检查是否省略开发依赖或只复制过部分缓存。在干净检出中执行 `npm install --include=dev` 后重试 |
| 窗口能打开，Shell 启动失败 | 先跑 `npm run test:electron`，检查 node-pty、CPU 架构和 spawn-helper 权限。若仅某个助手失败，在工作台 Shell 内检查对应 CLI 的 PATH、安装和登录状态 |
| 授权失效或 Git 面板为空 | 目录移动或被替换后重新选择并确认信任。用 `git rev-parse --show-toplevel` 核对仓库根目录，普通文件夹可编辑但没有 Git 审阅 |

## 建议接续顺序

以下为建议优先级，尚未排期。

1. **复现构建与打包后验收。** 在干净环境生成并审阅锁文件，提交后将 CI 安装切到 `npm ci`。从打包的应用启动 Shell，复测重连与停止，验证辅助程序实际可执行。
2. **终端可靠性。** 覆盖中文候选窗、全屏 TUI、长输出、缩放和异常退出。用已授权的真实助手分别测试启动、交互、断开与重连，记录系统、架构、CLI 版本和复现步骤。当前会话状态仅反映进程，无法判断助手是否在等待审批。
3. **工作树与审阅。** 优先补足分离提交保留提示和安全清理，再考虑按差异块暂存、检查点及审批收件箱。回归时覆盖其他工具同时修改暂存区的情况。
4. **扩展平台与发行。** Linux、Windows 需要独立验证 PTY、路径、重连和打包。macOS 公开分发前另行准备 Developer ID 签名与公证。Monaco、Dockview、Agent hooks、ACP 和自动更新均未交付。
