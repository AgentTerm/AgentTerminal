# AgentTerm 0.2.0 开发交接

更新于 2026-12-30 · [公开仓库](https://github.com/yinghuiwang/AgentTerminal) · [Electron 迁移基线 `a61cfa2`](https://github.com/yinghuiwang/AgentTerminal/commit/a61cfa21d8e7ad86930f7ee439d49b8996e888d9) · [Apache-2.0](../LICENSE)

**接手结论**　`main` 已切换到 Electron。当前预览版可运行并排终端、重连存活的 Shell 并恢复全屏程序画面、显示 Claude Code 会话是否在等待输入或审批、编辑文本、按文件或差异块暂存，以及安全清理工作树。本机全部自动化检查通过。仍需用真实助手验收状态与通知，验证中文输入法候选窗、打包后的窗口和跨平台行为，尚无签名公证的发行包。

**2026-12-30 第二轮**　在 `b588a56` 之上完成了下方「建议接续顺序」的前三项中可自动验证的部分。更新后的 CI 工作流尚未在 GitHub Actions 上运行。

建议先跑隔离测试，再用临时仓库做一次手动验收。已有会话的机器上，先读[数据与会话](#数据与会话)，避免误停进程或丢失工作树。

## 从干净目录启动

仓库名为 `AgentTerminal`，应用名为 `AgentTerm`。建议用 Node.js 24 与 CI 保持一致，最低版本为 22.12.0。准备 npm、Git 和 macOS Xcode 命令行工具。只验证 Shell 无需安装或登录任何助手。

```sh
git clone https://github.com/yinghuiwang/AgentTerminal.git
cd AgentTerminal
git rev-parse --short HEAD
node -v
npm -v
npm ci
npm run typecheck
npm test
npm run test:electron
npm start
```

仓库已包含 `package-lock.json`，安装使用 `npm ci`。只有修改依赖时才用 `npm install`，并提交更新后的锁文件。保留安装脚本，以便准备原生 PTY 辅助程序。Electron 45 的运行时约 120 MB，在首次 `npm start` 或 `npm run test:electron` 时下载，也可先执行 `node node_modules/electron/install.js`。不要复制别处的 `node_modules`，依赖不完整会导致类型检查失败，此时删除 `node_modules` 后重新 `npm ci`。若要精确复查迁移时的源码，在新克隆中安装前执行 `git switch --detach a61cfa2`。继续开发时切回 `main`。

`npm start` 先构建再启动，窗口加载本地文件。改动界面后需重新构建并重启。不要直接改生成目录 `ui-dist/`。在单独的终端执行 `npm run package` 可生成 `dist/electron/` 下的应用目录，当前脚本使用 `electron-builder --dir`，不会生成可分发的 DMG。随后可运行 `npm run test:packaged`。

## 验证记录

[迁移基线的 GitHub Actions](https://github.com/yinghuiwang/AgentTerminal/actions/runs/52665314688) 在 macOS、Node.js 24 下完成了以下检查。工作流见 [macos.yml](../.github/workflows/macos.yml)。

| 检查 | 结果 | 覆盖范围 |
| --- | --- | --- |
| `npm install --no-audit --no-fund` | 通过 | 从干净检出安装依赖 |
| `npm run typecheck` | 通过 | [tsconfig.json](../tsconfig.json) 只检查渲染层 TSX，未覆盖 CommonJS 和共享 JS |
| `npm test` | 通过 | [存储、文件与 Git](../Tests/workspace.test.cjs)、[真实 PTY](../Tests/terminal.test.cjs) 和 [桥接](../Tests/Bridge.cjs)、[工作台](../Tests/Web.cjs)、[xterm](../Tests/Xterm.cjs) 脚本 |
| `npm run test:electron` | 通过 | [隔离窗口测试](../Tests/electron-smoke.cjs) 使用临时配置，检查渲染隔离、中文文件读取、Shell 重连、回放、旧连接输入拒绝与停止 |
| `npm run package` | 通过 | 构建应用目录。此步骤未启动打包后的应用，也未签名公证或发布 |

第二轮改动于 2026-12-30 在本机 Apple Silicon、Node.js 22.12.0 上验证：`npm ci`、类型检查、`npm test`（67 项和 3 个脚本）、`npm run test:electron`（10 项）、`npm run package` 和 `npm run test:packaged` 全部通过。`test:packaged` 不打开窗口，覆盖打包产物里的 Shell 启动、重连和停止。打包后的窗口仍未启动过。

迁移基线在本机 Apple Silicon 上做了两轮验证。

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
| 把一个 40 行文件的第 3 行和第 30 行各改一处，在审阅面板点第二个「暂存此块」 | `git diff --cached` 只含第 30 行，文件同时出现在未暂存和已暂存两组 |
| 审阅面板打开时从外部终端执行 `git add <文件>`，立刻点「暂存此块」 | 提示差异已变化，面板自动刷新 |
| 新建会话选「新 Worktree」，分支名留空。在其中 `echo x > new.txt`，点标题栏的关闭 | 显示 1 项未提交，只有「移除会话，保留工作树」 |
| 在该工作树提交这个文件，再点关闭 | 显示 1 个未被分支或标签引用的提交和分支名输入框。输入 `main` 报已存在。输入 `demo/keep` 后出现「移除会话并删除工作树」 |
| 删除后在主目录执行 `git worktree list` 和 `git log demo/keep` | 工作树路径消失，分支包含该提交 |
| ⌘K 选「管理工作树」，或右键项目名 | 列出保留下来的工作树及状态，可重开会话或做安全删除 |

工作树清理一律通过上述对话框完成，应用不会强制删除。被 `.gitignore` 忽略的文件会随工作树一并删除，对话框会提示数量。

### 真实助手验收（尚未执行）

自动化测试用脚本模拟助手，不消耗账号额度。以下步骤需要已登录的 Claude Code。

```sh
touch /tmp/at-mark
git -C "$demo" status --porcelain > /tmp/at-before
```

1. 在临时仓库新建 Claude Code 会话，再开一个 Shell 会话。Claude 启动后侧栏应从「已连接」变为「等待输入」。
2. 让它运行 `ls /tmp`。应依次显示「运行中」和「等待审批：Bash」。
3. 切到 Shell 会话。工具栏出现「1 个会话等待处理」，并弹出系统通知。点通知或工具栏按钮应跳回该会话。
4. 批准后回到「运行中」。切走等它完成，应显示「完成未读」并弹通知，切回后变为「等待输入」。
5. 让它停在等待审批，按 ⌘Q 后重新打开应用。不点会话，侧栏应直接显示「等待审批」。
6. 核对没有改动配置和项目。下面三条命令应分别无输出、无差异、无新增。

```sh
find ~/.claude ~/.codex -newer /tmp/at-mark -type f \( -name 'settings*.json' -o -name 'config.toml' -o -name 'hooks.json' \)
git -C "$demo" status --porcelain | diff - /tmp/at-before
ls -a "$demo" | grep -E '^\.(claude|codex)$'
```

Codex 会话在一轮结束或请求审批时应显示「需要关注」并弹通知。若 Codex 启动时报配置错误，请记录版本号。

### 中文输入法验收（尚未执行）

自动化只覆盖了模拟的合成事件。请分别用系统拼音和一种第三方输入法检查：

1. 输入 `nihao` 选词后只出现一次「你好」，没有残留字母。数字选词和翻页键不泄漏进 Shell。
2. 候选窗紧贴光标。在首行、末行、最右列、并排的第二个终端和缩放窗口后各试一次。
3. 全角标点 `，。？！（）「」……——` 各只出现一次，占两格。
4. 合成中按 Esc、退格、回车，以及 ⌘D、⌘K、⌘F，不留下半截字符，Shell 不收到 Esc，回车不执行命令。
5. ⌘F 查找栏里选词的回车不触发搜索。
6. `vim` 插入模式和 Claude Code 输入框里输入多行中文与 emoji，候选窗跟随光标，折行不重叠。
7. ⌘Q 重开并重连后立即输入中文，行为一致。

## 修改入口

| 需求 | 先读这些文件 | 改动时注意 |
| --- | --- | --- |
| 界面、分屏、编辑器、审阅 | [renderer/main.tsx](../renderer/main.tsx)、[Web/app.js](../Web/app.js)、[构建脚本](../Scripts/build-ui.mjs) | React 负责骨架、欢迎页和输入框。主要交互仍在共享 JS 中。Electron 入口是 [renderer/index.html](../renderer/index.html)，旧版使用 Web/index.html。项目右键菜单依赖侧栏按钮的 `data-act="fold:<序号>"` 标记 |
| 助手状态与通知 | [status.cjs](../electron/status.cjs)、[hook.cjs](../electron/hook.cjs)、[terminal.cjs](../electron/terminal.cjs) 的 `reporting()`、[测试](../Tests/status.test.cjs) | 状态由辅助进程保存并经侧通道下发，不经过终端数据流。hook 程序只上报、退出码恒为 0。不得写入 `~/.claude`、`~/.codex` 或项目目录。Claude Code 的 hook 事件按版本号启用，其中 PermissionRequest、StopFailure、Interrupt 的版本门槛未在官方更新日志核实 |
| 窗口、菜单、IPC | [main.cjs](../electron/main.cjs)、[preload.cjs](../electron/preload.cjs) | 新操作要同步更新白名单、主进程分发和测试。保留主框架来源校验、上下文隔离和渲染沙箱 |
| 终端输入、缩放、重连 | [bridge.js](../Web/bridge.js)、[sessions.cjs](../electron/sessions.cjs)、[protocol.cjs](../electron/protocol.cjs)、[worker.cjs](../electron/worker.cjs)、[mirror.cjs](../electron/mirror.cjs)、[terminal.cjs](../electron/terminal.cjs) | 先区分 UI 连接和持有 PTY 的独立进程。保留连接令牌检查、回放期间的输入保护和输出确认机制。`bridge.js` 与 `mirror.cjs` 必须使用同一版 Unicode 宽度表。升级 xterm 时把 xterm、headless、search、serialize、unicode11 一起升级，并运行 `Tests/mirror.test.cjs` |
| 授权、布局和会话记录 | [store.cjs](../electron/store.cjs) | 使用内置 node:sqlite。`worktrees` 表记录工作树的创建基点。改表结构时验证旧库打开、事务回滚及项目目录被替换的场景 |
| 文件、暂存和工作树 | [workspace.cjs](../electron/workspace.cjs)、[main.cjs](../electron/main.cjs) | 磁盘操作排队执行。保留目录身份、文件版本、路径边界及提交前的分支、HEAD、暂存内容校验。工作树操作先校验路径位于 `Worktrees/` 下且登记在 `git worktree list` 中。按块暂存先校验差异摘要，不接受界面传来的补丁正文 |
| 原生依赖与打包 | [package.json](../package.json)、[prepare-pty.cjs](../Scripts/prepare-pty.cjs)、[packaged-smoke.cjs](../Tests/packaged-smoke.cjs) | 安装后和打包后均检查 spawn-helper 的执行权限。变更 Electron、node-pty 或 @xterm 依赖后运行 `npm run package` 和 `npm run test:packaged`。若启用 asar，需把 `electron/hook.cjs` 和 `worker.cjs` 加入 asarUnpack |

完整的新旧技术对应关系见[架构与测试记录](Delivery.md)。[Swift 0.1 基线](https://github.com/yinghuiwang/AgentTerminal/tree/6cc3152)可作行为对照。旧版构建脚本和 `dist/AgentTerm.app` 对应 Swift，Electron 无需运行它们。修改共享 Web 文件时注意两端兼容性。

## 数据与会话

- macOS 数据根目录为 `~/Library/Application Support/AgentTerm Electron/`。`workspace.sqlite` 保存授权目录及身份、布局、会话描述和连接密钥。不要上传数据库、密钥、终端输出或真实项目路径。旧 Swift 的 `AgentTerm/state.json` 独立保留，首次使用 Electron 需重新授权。
- 退出应用会断开客户端。独立辅助进程可继续运行，重选会话会尝试重连，若进程已结束则启动新进程并显示提示。重启系统后无法恢复原进程。辅助进程维护无头终端镜像，重连时恢复当前画面、终端模式和最近 5000 行回滚，更早的历史不可见。未保存草稿也不能依赖重启恢复。应用升级前已在运行的旧辅助进程没有状态侧通道，重启该会话后才有助手状态。
- 助手状态只保存在辅助进程的内存中。助手会话的环境多出 `AGENTTERM_STATUS_SOCKET` 和 `AGENTTERM_STATUS_KEY`。等待审批后的「已批准」靠本终端的按键推断，在别处批准时状态会停在「等待审批」直到本轮结束。
- `Worktrees/` 可能包含唯一一份未提交修改。不要将整个数据根目录当作缓存删除。关闭前先保存草稿，确需终止任务时右键选择「停止并移除会话」。该操作会停止对应进程。对工作树会话会先展示状态，仅在没有未提交项、没有未被分支或标签引用的提交、没有其他会话使用时才提供删除，且不使用 `--force`。只存在于远程跟踪引用的提交仍按未引用处理。
- 文件面板限制在已授权目录内，拒绝路径越界、符号链接和 Git 内部文件，支持不超过 2 MiB 的 UTF-8 文本。终端、助手、项目脚本和 Git 钩子仍使用当前用户权限。仅打开可信项目。提交会包含所有已暂存文件，包括其他工具加入的内容，不自动推送。

## 常见故障

| 现象 | 排查顺序 |
| --- | --- |
| 终端能运行 npm，安装仍报 `ENOTFOUND` | 在报错的同一个环境检查 `command -v node`、`command -v npm`、`npm config get registry` 和 `npm ping`。帮助页只能证明命令能启动。检查该环境的 DNS、代理和网络权限。若 registry 可达，再看 Electron 二进制下载的实际报错 |
| 缺少 React 类型或找不到 electron | 运行 `npm ls @types/react @types/react-dom electron`，检查是否省略开发依赖或只复制过部分缓存。在干净检出中执行 `npm install --include=dev` 后重试 |
| 窗口能打开，Shell 启动失败 | 先跑 `npm run test:electron`，检查 node-pty、CPU 架构和 spawn-helper 权限。若仅某个助手失败，在工作台 Shell 内检查对应 CLI 的 PATH、安装和登录状态 |
| 终端显示「连接中断」或「之前的后台进程已意外结束」 | 前者表示辅助进程丢失，或客户端 30 秒无读取进展被断开，重新点选会话即可。后者表示原进程已不在，当前是新启动的终端 |
| Claude Code 会话一直显示「已连接」 | 检查 `claude --version`，并在会话内用 `/hooks` 查看是否有来自命令行设置的条目。企业策略只允许托管 hooks 时不会生效。若 Claude 报设置错误，记录版本号，对应调整 `terminal.cjs` 中的版本门槛 |
| 授权失效或 Git 面板为空 | 目录移动或被替换后重新选择并确认信任。用 `git rev-parse --show-toplevel` 核对仓库根目录，普通文件夹可编辑但没有 Git 审阅 |

## 建议接续顺序

以下为建议优先级，尚未排期。

1. **确认 CI 与人工验收。** 推送后确认 GitHub Actions 上 `npm ci`、Electron 下载步骤和 `test:packaged` 通过。手动打开一次打包后的应用。执行上文的真实助手验收和中文输入法验收，记录系统、架构、输入法和 CLI 版本。
2. **助手状态补全。** 在官方更新日志核实 Claude Code 各 hook 事件的版本门槛。Codex 目前只有「需要关注」，其 hooks 需要用户先在 `/hooks` 中信任，可评估引导用户信任后接入。Grok Build（命令 `grok`，改名前的安装只有 `cursor-agent`）已可启动，没有注入任何参数，状态只走终端通知兜底，且未用真实会话验证它是否发出通知序列。实验开关 `AGENTTERM_CODEX_HOOKS=1` 未经验证。
3. **审阅与回退。** 按块丢弃、检查点，以及查看助手上一轮改动的差异范围。
4. **终端。** 真实助手长会话下若出现掉帧，再评估仅对聚焦终端启用 WebGL 渲染。等 xterm 6.1.0 正式版后统一升级。
5. **扩展平台与发行。** Linux、Windows 需要独立验证 PTY、路径、重连和打包，新增的可靠性测试在 Windows 上全部跳过。macOS 公开分发前准备 Developer ID 签名与公证，并评估 asar 与 `ELECTRON_RUN_AS_NODE` 的取舍。Monaco、Dockview、ACP 和自动更新均未交付。
