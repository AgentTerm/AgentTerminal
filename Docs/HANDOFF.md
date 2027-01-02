# AgentTerm 0.2.0 开发交接

更新于 2026-12-30 · [公开仓库](https://github.com/AgentTerm/AgentTerminal) · [Electron 迁移基线 `a61cfa2`](https://github.com/AgentTerm/AgentTerminal/commit/a61cfa21d8e7ad86930f7ee439d49b8996e888d9) · [Apache-2.0](../LICENSE)

**接手结论**　`main` 已切换到 Electron。当前预览版可运行并排终端、重连存活的 Shell 并恢复全屏程序画面、显示 Claude Code 会话是否在等待输入或审批、编辑文本、按文件或差异块暂存，以及安全清理工作树。本机全部自动化检查通过。仍需用真实助手验收状态与通知，验证中文输入法候选窗、打包后的窗口和跨平台行为，尚无签名公证的发行包。

**2026-12-30 第二轮**　在 `b588a56` 之上完成了下方「建议接续顺序」的前三项中可自动验证的部分。更新后的 CI 工作流尚未在 GitHub Actions 上运行。

**2026-12-30 第三轮**　在第二轮之上新增：检查点与按块丢弃、会话状态重新定义与会话/项目管理菜单、状态栏路径面包屑、Monaco 编辑器（语法与语义高亮）、完整 Git 管理（分支、历史、提交、同步）、Shell 命令分块。本机全部自动化检查通过。GitHub Actions 的 macOS 运行器一直未能领取任务，本轮以本机验证为准。新增功能均未用真实助手会话和真实远端验收，手动步骤见下文「第三轮手动验收」。

建议先跑隔离测试，再用临时仓库做一次手动验收。已有会话的机器上，先读[数据与会话](#数据与会话)，避免误停进程或丢失工作树。

## 从干净目录启动

仓库名为 `AgentTerminal`，应用名为 `AgentTerm`。建议用 Node.js 24 与 CI 保持一致，最低版本为 22.12.0。准备 npm、Git 和 macOS Xcode 命令行工具。只验证 Shell 无需安装或登录任何助手。

```sh
git clone https://github.com/AgentTerm/AgentTerminal.git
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

[迁移基线的 GitHub Actions](https://github.com/AgentTerm/AgentTerminal/actions/runs/52665314688) 在 macOS、Node.js 24 下完成了以下检查。工作流见 [macos.yml](../.github/workflows/macos.yml)。

| 检查 | 结果 | 覆盖范围 |
| --- | --- | --- |
| `npm install --no-audit --no-fund` | 通过 | 从干净检出安装依赖 |
| `npm run typecheck` | 通过 | [tsconfig.json](../tsconfig.json) 只检查渲染层 TSX，未覆盖 CommonJS 和共享 JS |
| `npm test` | 通过 | [存储、文件与 Git](../Tests/workspace.test.cjs)、[真实 PTY](../Tests/terminal.test.cjs) 和 [桥接](../Tests/Bridge.cjs)、[工作台](../Tests/Web.cjs)、[xterm](../Tests/Xterm.cjs) 脚本 |
| `npm run test:electron` | 通过 | [隔离窗口测试](../Tests/electron-smoke.cjs) 使用临时配置，检查渲染隔离、中文文件读取、Shell 重连、回放、旧连接输入拒绝与停止 |
| `npm run package` | 通过 | 构建应用目录。此步骤未启动打包后的应用，也未签名公证或发布 |

第二轮改动于 2026-12-30 在本机 Apple Silicon、Node.js 22.12.0 上验证：`npm ci`、类型检查、`npm test`（67 项和 3 个脚本）、`npm run test:electron`（10 项）、`npm run package` 和 `npm run test:packaged` 全部通过。`test:packaged` 不打开窗口，覆盖打包产物里的 Shell 启动、重连和停止。打包后的窗口仍未启动过。

第三轮改动于 2026-12-30 在同一台机器上验证：类型检查、`npm test`（183 项和 3 个脚本）、`npm run build`、`npm run test:electron`（42 行 PASS）、`npm run package` 和 `npm run test:packaged` 全部通过。设置 `AGENTTERM_SHOTS=<目录>` 运行 `test:electron` 会在隔离配置下生成界面截图。`test:electron` 会短暂改写系统剪贴板并在结束后恢复文本内容。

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

1. 在临时仓库新建 Claude Code 会话，再开一个 Shell 会话。Claude 启动后侧栏应从「在线」变为「空闲」。
2. 让它运行 `ls /tmp`。应依次显示「运行中」和「待审批」，悬停提示里有工具名 Bash。
3. 切到 Shell 会话。工具栏出现「1 个会话等待处理」，并弹出系统通知。点通知或工具栏按钮应跳回该会话。
4. 批准后回到「运行中」。切走等它完成，应显示「未读」徽标并弹通知，切回后变为「已完成 · 已读」。提交提示时应自动生成一个检查点，审阅面板的范围可切到「上一轮」。
5. 让它停在待审批，按 ⌘Q 后重新打开应用。不点会话，侧栏应直接显示「待审批」。
6. 核对没有改动配置和项目。下面三条命令应分别无输出、无差异、无新增。

```sh
find ~/.claude ~/.codex -newer /tmp/at-mark -type f \( -name 'settings*.json' -o -name 'config.toml' -o -name 'hooks.json' \)
git -C "$demo" status --porcelain | diff - /tmp/at-before
ls -a "$demo" | grep -E '^\.(claude|codex)$'
```

Codex 会话在一轮结束或请求审批时应显示「有通知」并弹通知。若 Codex 启动时报配置错误，请记录版本号。

### 第三轮手动验收（尚未执行）

以下各项的自动化测试已通过，但没有人在真实窗口里逐项操作过。请用临时仓库。

1. **会话与项目管理。** 右键和「⋯」菜单内容一致，可用键盘操作。置顶、拖拽排序、三种排序方式、过滤、归档（运行中会三选一）、停止进程保留会话、项目改显示名。⌘Q 重开后这些设置都在。对含未提交文件的工作树会话执行「关闭全部会话」，应弹出工作树状态且不提供删除。
2. **路径栏。** 点底部路径的任意一段，访达打开对应文件夹。Shell 里 `cd` 到项目内的子目录，路径栏跟随；`cd /tmp` 后路径栏回到项目目录，标题栏仍显示 `/tmp`。
3. **编辑器。** 打开 `.ts` 文件，参数与局部变量颜色不同。多标签切换保留光标与撤销历史。⌘F、⌘P、`文件名:行号`、中文输入法、⌘S。编辑菜单里用鼠标点撤销、重做、全选。外部修改干净文件应自动更新；有草稿时出现提示条，试「对比」「保留草稿」「重新读取」。Markdown 与 SVG 预览。审阅面板的差异行应带语法颜色。
4. **检查点。** 手动创建检查点，改文件，范围切到该检查点，恢复。丢弃一个未暂存的差异块，再从时间线找回。移除会话后 `git for-each-ref refs/agentterm/checkpoints` 不再有它的引用。
5. **Git。** 建临时仓库和本地裸远端，再克隆一份充当同事。依次验证：领先落后计数、拉取时无法快进的选择、新建分支并首次推送、有冲突修改时切换分支被拒绝且 `git stash list` 为空、删除未合并分支的二次确认、历史里看合并提交、revert、会冲突的 cherry-pick 后中止、`--hard` 重置需输入分支名且可用提示里的命令恢复、强制推送在租约过期时被拒、amend 已推送提交的警告、pre-push 钩子里 `sleep 60` 时取消推送。把远端改成需要认证的 HTTPS 地址后获取，应很快失败并提示去终端认证，全程无弹窗。
6. **真实远端。** 对一个真实的 SSH 远端和一个 HTTPS 远端各做一次获取与推送。这部分完全没有自动化覆盖。
7. **命令分块。** zsh 里执行 `echo hi`、`false`、`sleep 5`，色条分别为成功、失败、运行中。四个动作里「重新运行」「发给助手」只填入不执行。⌘↑/⌘↓ 跳块。`vim` 中色条消失，退出后恢复。重载窗口后旧块仍在。分别用自己的 oh-my-zsh、powerlevel10k、starship 配置各开一次，确认提示符正常。这三种主题本机没有安装，只用模拟主题测过。把默认 Shell 换成 bash 再试一次。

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
| 界面、分屏、审阅 | [renderer/main.tsx](../renderer/main.tsx)、[Web/app.js](../Web/app.js)、[构建脚本](../Scripts/build-ui.mjs) | React 负责骨架、欢迎页和输入框。主要交互仍在共享 JS 中。Electron 入口是 [renderer/index.html](../renderer/index.html)，旧版使用 Web/index.html |
| 会话状态、会话与项目菜单、路径栏 | [Web/app.js](../Web/app.js) 的 `phases` 表、`manage()`、`sessionItems`、`projectItems`、`cwd()`，[reveal.cjs](../electron/reveal.cjs)，[测试](../Tests/manage.test.cjs) | 状态名称与图标只在 `phases` 一处定义。右键菜单依赖 `.prow` 内的 `data-act="fold:<序号>"` 和 `.srow` 内的 `.session[data-act^="select:"]`。`manage()` 在 `dispatch` 的 switch 之前运行，新动作名不要与它重复。`reveal` 只接受已授权项目本身、其上级目录和子目录中真实存在的目录，拒绝文件、程序包、URL 和网络路径，带扩展名的目录只在上级中选中 |
| 编辑器与高亮 | [renderer/editor.ts](../renderer/editor.ts)、[ts.worker.ts](../renderer/ts.worker.ts)、[构建脚本](../Scripts/build-ui.mjs) 的 `slimMonaco`、[测试](../Tests/electron-editor.cjs) | Monaco 是懒加载分块，加载前或失败时 `window.agentTermEditor` 不存在，`app.js` 退回 textarea。CSP 只多了 `worker-src 'self'`，不要放开 `blob:` 或 `unsafe-eval`。`slimMonaco` 依赖 Monaco 内部文件结构，升级后构建会明确报错。给其他语言接语义高亮或 LSP 的位置是 `registerDocumentSemanticTokensProvider`。审阅差异的着色在 `app.js` 的 `tint()`，调用 `colorize(text,path)` |
| 语言服务（语言服务器的语义高亮、诊断、悬停、跳转定义） | [lsp.cjs](../electron/lsp.cjs)、[renderer/editor.ts](../renderer/editor.ts) 的 `servedTokens`、`servedHover`、`addDefine` 和 `Doc.problems`、[Web/app.js](../Web/app.js) 的 Language services 区段、[测试](../Tests/lsp.test.cjs) | 窗口不直接与语言服务器通信，只向主进程要某个文件的语义标记、某个位置的悬停或定义，并接收主进程推来的诊断。四项功能各自按服务器声明的能力启用，只出诊断的服务器也会连接；文本只随语义标记请求同步。定义的目标在主进程与项目目录比较，项目外的只给文件名，不得把项目外的路径交给窗口。悬停内容按不可信 Markdown 显示。细节见 [Plugins.md](Plugins.md) 第 10 节。主进程按「目录 + 服务器」各起一个进程，工作树有自己的实例。每个项目须单独启用（`language_projects` 表），未启用时不得启动任何进程。服务器发来的请求只给无害的应答，不执行命令、不应用编辑。新增语言在 `SERVERS` 表加一行，并在 `editor.ts` 的 `served` 里加语言标识；服务器自定义的标记类型在 `typeAlias` 里映射。没有使用 Monaco 自带的 `monaco-lsp-client`：它把打开文档的地址转成小写，且不能指定项目根目录和启动选项。补全、格式化、重命名、查找引用和动态注册没有接 |
| 检查点与按块丢弃 | [checkpoints.cjs](../electron/checkpoints.cjs)、[main.cjs](../electron/main.cjs) 的 `Auto`、[测试](../Tests/checkpoints.test.cjs) | 检查点用私有 `GIT_INDEX_FILE` 生成，写在 `refs/agentterm/checkpoints/<会话>/<序号>`，不得改动 HEAD、暂存区和工作区。恢复与丢弃前先存一个检查点。窗口只能请求手动检查点 |
| Git 分支、历史、同步 | [git.cjs](../electron/git.cjs)、[Web/app.js](../Web/app.js) 的 Git panel 区段、[测试](../Tests/git.test.cjs)、[界面测试](../Tests/git-ui.test.cjs) | 新操作要同步白名单、`READ` / `WRITE` / `plans` 表和测试。所有名称先校验，再解析成对象 ID 或全限定引用。网络操作不进磁盘队列，但持有仓库锁，期间同仓库的写操作被拒绝；新增的只读操作要加入 `PASSIVE`。不传 `--no-verify`，不处理凭证，强制推送只有带固定期望值的 `--force-with-lease` |
| 命令分块 | [electron/shell/](../electron/shell)、[blocks.cjs](../electron/blocks.cjs)、[bridge.js](../Web/bridge.js) 的 `makeBlocks`、[测试](../Tests/blocks.test.cjs) | 只对 Shell 会话注入。脚本为自行编写，标记约定参考 VS Code 与 WezTerm（均为 MIT），不得复制 Ghostty、kitty 的脚本。状态机在 worker 和界面各一份，须保持一致。终端输出不可信，命令文本要带会话 nonce 才接受。长输出块依赖 xterm 内部的 `onTrim`。脚本必须能被 Shell 直接读取，启用 asar 时要加入 asarUnpack |
| 助手状态与通知 | [status.cjs](../electron/status.cjs)、[hook.cjs](../electron/hook.cjs)、[terminal.cjs](../electron/terminal.cjs) 的 `reporting()`、[测试](../Tests/status.test.cjs) | 状态由辅助进程保存并经侧通道下发，不经过终端数据流。hook 程序只上报、退出码恒为 0。不得写入 `~/.claude`、`~/.codex` 或项目目录。Claude Code 的 hook 事件按版本号启用，其中 PermissionRequest、StopFailure、Interrupt 的版本门槛未在官方更新日志核实 |
| 窗口、菜单、IPC | [main.cjs](../electron/main.cjs)、[preload.cjs](../electron/preload.cjs) | 新操作要同步更新白名单、主进程分发和测试。保留主框架来源校验、上下文隔离和渲染沙箱 |
| 终端输入、缩放、重连 | [bridge.js](../Web/bridge.js)、[sessions.cjs](../electron/sessions.cjs)、[protocol.cjs](../electron/protocol.cjs)、[worker.cjs](../electron/worker.cjs)、[mirror.cjs](../electron/mirror.cjs)、[terminal.cjs](../electron/terminal.cjs) | 先区分 UI 连接和持有 PTY 的独立进程。保留连接令牌检查、回放期间的输入保护和输出确认机制。`bridge.js` 与 `mirror.cjs` 必须使用同一版 Unicode 宽度表。升级 xterm 时把 xterm、headless、search、serialize、unicode11 一起升级，并运行 `Tests/mirror.test.cjs` |
| 授权、布局和会话记录 | [store.cjs](../electron/store.cjs) | 使用内置 node:sqlite。`worktrees` 表记录工作树的创建基点。`session_meta`（置顶、归档、创建时间、最近活动）和 `project_meta`（显示名、置顶）是独立的表，`sessions` 表结构未变，旧版本仍可读写。排序方式存在 `layout.sort`。改表结构时验证旧库打开、事务回滚及项目目录被替换的场景 |
| 文件、暂存和工作树 | [workspace.cjs](../electron/workspace.cjs)、[main.cjs](../electron/main.cjs) | 磁盘操作排队执行。保留目录身份、文件版本、路径边界及提交前的分支、HEAD、暂存内容校验。工作树操作先校验路径位于 `Worktrees/` 下且登记在 `git worktree list` 中。按块暂存先校验差异摘要，不接受界面传来的补丁正文 |
| 原生依赖与打包 | [package.json](../package.json)、[prepare-pty.cjs](../Scripts/prepare-pty.cjs)、[packaged-smoke.cjs](../Tests/packaged-smoke.cjs) | 安装后和打包后均检查 spawn-helper 的执行权限。变更 Electron、node-pty 或 @xterm 依赖后运行 `npm run package` 和 `npm run test:packaged`。若启用 asar，需把 `electron/hook.cjs` 和 `worker.cjs` 加入 asarUnpack |

完整的新旧技术对应关系见[架构与测试记录](Delivery.md)。[Swift 0.1 基线](https://github.com/AgentTerm/AgentTerminal/tree/6cc3152)可作行为对照。旧版构建脚本和 `dist/AgentTerm.app` 对应 Swift，Electron 无需运行它们。修改共享 Web 文件时注意两端兼容性。

## 数据与会话

- macOS 数据根目录为 `~/Library/Application Support/AgentTerm Electron/`。`workspace.sqlite` 保存授权目录及身份、布局、会话描述和连接密钥。不要上传数据库、密钥、终端输出或真实项目路径。旧 Swift 的 `AgentTerm/state.json` 独立保留，首次使用 Electron 需重新授权。
- 退出应用会断开客户端。独立辅助进程可继续运行，重选会话会尝试重连，若进程已结束则启动新进程并显示提示。重启系统后无法恢复原进程。辅助进程维护无头终端镜像，重连时恢复当前画面、终端模式和最近 5000 行回滚，更早的历史不可见。未保存草稿也不能依赖重启恢复。应用升级前已在运行的旧辅助进程没有状态侧通道，重启该会话后才有助手状态。
- 助手状态只保存在辅助进程的内存中。助手会话的环境多出 `AGENTTERM_STATUS_SOCKET` 和 `AGENTTERM_STATUS_KEY`。等待审批后的「已批准」靠本终端的按键推断，在别处批准时状态会停在「等待审批」直到本轮结束。
- `Worktrees/` 可能包含唯一一份未提交修改。不要将整个数据根目录当作缓存删除。关闭前先保存草稿，确需终止任务时右键选择「停止并移除会话」。该操作会停止对应进程。对工作树会话会先展示状态，仅在没有未提交项、没有未被分支或标签引用的提交、没有其他会话使用时才提供删除，且不使用 `--force`。只存在于远程跟踪引用的提交仍按未引用处理。
- 工作台会在用户仓库里写私有引用。检查点在 `refs/agentterm/checkpoints/<会话>/`，会话移除时清理。硬重置前的备份在 `refs/agentterm/reset-backup/<时间戳>`，不自动清理，可用 `git update-ref -d` 删除。应用不保存任何 Git 凭证，网络命令禁用了终端提示和 askpass。
- Shell 会话的环境里 `ZDOTDIR` 指向应用自带的垫片目录（bash 用 `--rcfile`），垫片按原顺序加载用户自己的配置文件，不修改它们。bash 因此不再是登录 Shell，`~/.bash_logout` 不会执行。命令文本只在内存里，不写入数据库。编辑器的标签页和草稿也只在内存里，重启后不恢复。
- 文件面板限制在已授权目录内，拒绝路径越界、符号链接和 Git 内部文件，支持不超过 2 MiB 的 UTF-8 文本。终端、助手、项目脚本和 Git 钩子仍使用当前用户权限。仅打开可信项目。提交会包含所有已暂存文件，包括其他工具加入的内容，不自动推送。

## 常见故障

| 现象 | 排查顺序 |
| --- | --- |
| 终端能运行 npm，安装仍报 `ENOTFOUND` | 在报错的同一个环境检查 `command -v node`、`command -v npm`、`npm config get registry` 和 `npm ping`。帮助页只能证明命令能启动。检查该环境的 DNS、代理和网络权限。若 registry 可达，再看 Electron 二进制下载的实际报错 |
| 缺少 React 类型或找不到 electron | 运行 `npm ls @types/react @types/react-dom electron`，检查是否省略开发依赖或只复制过部分缓存。在干净检出中执行 `npm install --include=dev` 后重试 |
| 窗口能打开，Shell 启动失败 | 先跑 `npm run test:electron`，检查 node-pty、CPU 架构和 spawn-helper 权限。若仅某个助手失败，在工作台 Shell 内检查对应 CLI 的 PATH、安装和登录状态 |
| 终端显示「连接中断」或「之前的后台进程已意外结束」 | 前者表示辅助进程丢失，或客户端 30 秒无读取进展被断开，重新点选会话即可。后者表示原进程已不在，当前是新启动的终端 |
| Claude Code 会话一直显示「已连接」 | 检查 `claude --version`，并在会话内用 `/hooks` 查看是否有来自命令行设置的条目。企业策略只允许托管 hooks 时不会生效。若 Claude 报设置错误，记录版本号，对应调整 `terminal.cjs` 中的版本门槛 |
| 获取或推送提示需要交互式认证 | 在终端对该仓库执行一次相同的 git 命令，让 credential helper 或 SSH agent 记住，再回应用重试。主机密钥未知时先在终端连接一次 |
| 暂存或提交时提示正在同步 | 同一仓库有获取、拉取或推送在进行时，会改仓库的操作被直接拒绝。等它结束或在 Git 面板取消 |
| Shell 提示符异常或没有命令分块 | 用 `AGENTTERM_SHELL_INTEGRATION=0` 启动应用确认是否与集成有关。分块只支持 zsh 和 bash，ssh、tmux 和嵌套 Shell 内没有分块 |
| 编辑器工具栏显示「未安装 …」或「… 已停止」 | 前者表示本机找不到对应的语言服务器，安装后重新打开文件。后者把鼠标停在上面看原因，点击可重试；五分钟内连续退出三次后会暂停重试。gopls 需要项目里有 `go.mod`，clangd 没有 `compile_commands.json` 时只能按默认参数解析，SourceKit-LSP 在大型包上首次索引较慢 |
| 编辑器是纯文本框、没有高亮 | Monaco 分块未加载。运行 `npm run build` 后检查 `ui-dist/assets` 下是否有 editor 和三个 worker 文件，并看开发者工具里有无 CSP 报错 |
| 授权失效或 Git 面板为空 | 目录移动或被替换后重新选择并确认信任。用 `git rev-parse --show-toplevel` 核对仓库根目录，普通文件夹可编辑但没有 Git 审阅 |

## 发布安装包

安装包由 [release.yml](../.github/workflows/release.yml) 构建，不在本机手工打包上传。

完整步骤和核对清单在项目 Skill [release](../.claude/skills/release/SKILL.md) 里，编程助手会按它执行；下面是要点。

1. 改 `package.json` 的 `version`，合并到 `main`。
2. 在该提交上打标签并推送：`git tag v0.2.0 && git push origin v0.2.0`。
3. 工作流在五个运行器上各自构建并检查（macOS arm64 / x64、Windows x64、Linux x64 / arm64），全部通过后创建 GitHub Release，附上安装包和 `SHA256SUMS.txt`。发布说明取自 [.github/release-notes.md](../.github/release-notes.md)。

要点：

- 文件名固定为 `AgentTerm-<mac|win|linux>-<x64|arm64>.<扩展名>`，不带版本号。官网和 README 链接的是 `releases/latest/download/<文件名>`，改名会让下载按钮失效。
- 官网的设备检测在 [site/assets/site.js](../site/assets/site.js)：Chromium 能报告芯片架构；Safari 和 Firefox 分不清 Mac 的芯片，默认给 Apple Silicon 版并在旁边放 Intel 版链接。
- 安装包没有签名和公证。macOS 版是 ad-hoc 签名（`build.mac.identity` 为 `-`），没有它 Apple Silicon 上无法启动。
- 打包时 [prepare-pty.cjs](../Scripts/prepare-pty.cjs) 只保留目标平台的 node-pty 预编译模块，并删掉本机编译的 `build/`，否则在 Apple Silicon 上打出的 Intel 包会加载到 arm64 模块。
- 想在打标签前试一次构建，到 Actions 里手动运行 Release 工作流，产物会作为构建附件保留 14 天，不会发布。
- 各平台的验证程度不同：单元测试只在 macOS 上是硬性关卡；`test:packaged` 在全部五个平台上是硬性关卡；窗口冒烟测试在 Windows 和 Linux 上只作参考。Windows 和 Linux 版还没有人工试用过。

## 建议接续顺序

以下为建议优先级，尚未排期。

1. **人工验收。** 执行上文的真实助手验收、第三轮手动验收和中文输入法验收，记录系统、架构、输入法和 CLI 版本。手动打开一次打包后的应用。GitHub Actions 的 macOS 运行器恢复后，确认 `npm ci`、Electron 下载步骤和 `test:packaged` 通过。
2. **助手状态补全。** 在官方更新日志核实 Claude Code 各 hook 事件的版本门槛。Codex 目前只有「需要关注」，其 hooks 需要用户先在 `/hooks` 中信任，可评估引导用户信任后接入。Grok Build（命令 `grok`，改名前的安装只有 `cursor-agent`）已可启动，没有注入任何参数，状态只走终端通知兜底，且未用真实会话验证它是否发出通知序列。实验开关 `AGENTTERM_CODEX_HOOKS=1` 未经验证。
3. **已交付功能的补全。** 位图图片预览。blame、从文件树跳到文件历史、标签与远端管理、变基冲突后继续、历史列表虚拟滚动。fish 的命令分块，以及设置界面里的集成开关。CSS 与 HTML 的语言服务。语言服务器已接语义高亮、诊断、悬停和跳转定义，可继续接补全、查找引用和动态注册；rust-analyzer、Python 服务器和插件贡献的真实服务器尚未实测；没装服务器的语言可评估用 tree-sitter 兜底。界面资源因 TypeScript 语言服务增加约 12 MB，可评估是否值得。
4. **终端。** 真实助手长会话下若出现掉帧，再评估仅对聚焦终端启用 WebGL 渲染。等 xterm 6.1.0 正式版后统一升级。
5. **扩展平台与发行。** Linux、Windows 需要独立验证 PTY、路径、重连和打包，新增的可靠性测试在 Windows 上全部跳过。macOS 公开分发前准备 Developer ID 签名与公证，并评估 asar 与 `ELECTRON_RUN_AS_NODE` 的取舍。Dockview、ACP 结构化通道与应用内审批、沙箱和自动更新均未交付。

## 插件系统（0.3.0）

规格见 `Docs/Plugins.md`（第 10 节是实现时定下的细节）。

- 应用一侧在 `electron/plugins/`：`manifest.cjs`（清单校验）、`registry.cjs`（已安装插件与贡献）、`archive.cjs`（安全解包）、`install.cjs`（索引、下载、确认、落盘）、`host.cjs` 与 `host-preload.cjs`（代码插件的沙箱宿主和 `agentterm-plugin://` 协议）、`wire.cjs`（把以上接到会话、文件、Git 和窗口的 IPC）。界面在 `Web/app.js` 的两个 `==== Plugin` 区段。
- 作者一侧在 `plugin-kit/`，它是组织下几个仓库的来源：`template/` → `AgentTerm/agentterm-plugin-template`，`registry/` → `AgentTerm/agentterm-plugins`（Pages 发布 `index.json`，每小时重建），`examples/<名字>/` → `AgentTerm/agentterm-<名字>`。改了 `plugin-kit/` 之后要把对应目录同步到那些仓库：`Scripts/publish-plugin-kit.sh` 先比较、加 `--push` 才推送，步骤见项目 Skill [sync-plugin-kit](../.claude/skills/sync-plugin-kit/SKILL.md)；`node plugin-kit/tools/sync.mjs` 维护工具和 Schema 的副本。
- 测试：`Tests/plugins-*.test.cjs`、`Tests/WebPlugins.cjs` 随 `npm test` 运行；`Tests/plugins-smoke.cjs` 和 `Tests/plugins-code-smoke.cjs` 随 `npm run test:electron` 运行，后者把面板示例从打包一路走到卸载，网络用表格代替；`electron Tests/electron-plugins-main.cjs` 单独测宿主的隔离。
- 未验证：Windows 和 Linux 上的插件宿主；系统代理环境下代码插件的联网；真实的第三方投稿审核流程（`review.yml` 还没有被真实的合并请求触发过）。
