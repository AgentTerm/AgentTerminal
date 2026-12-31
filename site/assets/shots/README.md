# 官网截图 · Website screenshots

由 `npm run shots` 生成（入口 `Tests/site-shots.cjs`，`electron . --site-shots=site/assets/shots`）。可重复运行，每次覆盖同名文件。

## 这些图是怎么来的

- 真实的 AgentTerm 0.2 窗口，内容区 1440×900 逻辑像素，2x 输出。深色界面，界面语言为简体中文。
- 截图只含网页内容区，**不含 macOS 标题栏和窗口阴影**。需要窗口外框时由页面自行添加。
- 使用隔离的临时配置目录。两个演示项目建在 `/tmp/agentterm-demo/`，运行结束后删除。Shell 提示符是中性的 `目录名 %`。图中没有用户名、主机名和个人目录。底部路径栏显示 `/private/tmp/agentterm-demo/acme-web`（macOS 上 `/tmp` 的真实路径）。
- 提交作者 Lin Zhao、Maya Reyes、Sam Park 和项目 acme-web、docs-site 都是虚构的。
- **没有运行任何真实助手。** 左侧「重构登录流程」面板里的文字来自演示脚本，面板第一行写明了「demo-agent · 演示脚本，非真实助手会话」。它通过该会话真实的 hooks 上报状态，所以这个会话的「待审批」和三个检查点是应用真实产生的。侧栏其余助手会话（未读、有通知、运行中、后台、已读）的状态是注入页面的，没有对应进程。**页面上请在主图附近注明「助手输出为演示脚本」。**
- Shell 面板是真实的 zsh，`git status` 和 `npm test` 的输出是演示项目真实运行的结果，其中一个失败的测试是有意留下的。
- `language-server.png` 的语义着色来自本机的 clangd（先在界面上为演示项目启用了语言服务）。
- 应用里两个终端并排时不能同时打开右侧工作面板，所以主图是「侧栏 + 两个终端」，带工作面板的画面是「侧栏 + 一个终端 + 面板」。对话框打开时背景会变暗变模糊，这是应用的真实效果。

## 文件

每个画面有三个文件：`名称.png`（2880×1800）、`名称-1600.png` 和 `名称-1600.webp`（1600×1000）。`sidebar.png` 例外，是从 `hero.png` 左侧裁出的 580×1800，没有缩小版。

| 文件 | 内容 | alt（中文） | alt (English) |
| --- | --- | --- | --- |
| `hero.png` | 首屏主图。侧栏两个项目九个会话，带多种状态。左边助手会话等待审批，右边 Shell 里是 `git status` 和两次 `npm test`，命令块带成功和失败色条 | AgentTerm 窗口：左侧是项目和会话列表，中间的助手会话在等待审批，右边的 Shell 刚跑完测试 | The AgentTerm window: projects and sessions in the sidebar, an agent session waiting for approval, and a shell that has just run the tests |
| `sidebar.png` | 从主图裁出的侧栏：待审批、未读、有通知、运行中、在线、后台、已读、未运行，以及底部的「等待处理 3」 | 侧栏里的会话带有待审批、未读、有通知等状态徽标 | Sidebar sessions with status badges such as approval, unread and notification |
| `states.png` | 「等待处理」列表对话框：三个需要处理的会话，按等待时长排序 | 「等待处理」列表，列出三个需要你处理的会话和各自等待的时间 | The waiting list: three sessions that need you, with how long each has waited |
| `states-legend.png` | 「状态说明」对话框：每个状态的图标、含义和适用的助手（列表可滚动，底部被截断） | 状态说明：每种会话状态的图标与含义 | The legend that explains each session state |
| `session-menu.png` | 会话管理菜单：切换、分屏、重命名、置顶、复制、上移下移、停止、归档、在访达中显示、会话信息、停止并移除 | 会话的管理菜单，包含重命名、置顶、归档和停止等操作 | A session's menu with rename, pin, archive, stop and other actions |
| `editor.png` | Monaco 编辑器打开 `src/api/client.ts`，四个标签。枚举、接口、类颜色不同，参数为斜体 | 编辑器里的 TypeScript 文件，参数、接口和类用不同颜色显示 | A TypeScript file in the editor, with parameters, interfaces and classes in different colours |
| `language-server.png` | 打开 `wasm/crc32.c`，工具栏显示「语义 · clangd」，参数为斜体，宏、类型、函数各有颜色 | 编辑器里的 C 文件，工具栏显示语义高亮来自本机的 clangd | A C file in the editor; the toolbar shows that semantic highlighting comes from the local clangd |
| `language-dialog.png` | 「语言服务」对话框：本机语言服务器的安装情况、风险说明和「为此项目启用」按钮 | 语言服务对话框，列出本机已安装的语言服务器，并提示只为可信项目启用 | The language services dialog: installed servers and a note to enable them only for trusted projects |
| `review.png` | 审阅面板：未暂存 3 个、已暂存 1 个文件，`session.ts` 的差异带语法着色，每个差异块有「暂存此块」「丢弃此块」 | 审阅面板：带语法着色的差异，每个差异块可以单独暂存或丢弃 | The review panel: a syntax-coloured diff where each hunk can be staged or discarded on its own |
| `checkpoints.png` | 「检查点时间线」对话框：两个提交提示时自动创建的检查点和一个手动创建的检查点 | 检查点时间线，列出三个检查点，可以查看差异或恢复 | The checkpoint timeline with three checkpoints to compare against or restore |
| `git-history.png` | Git 标签的历史视图，范围为全部分支：带分支图的提交列表，含合并提交、分支和标签标记（列表可滚动，最后一行被截断） | Git 历史视图，提交列表左侧是分支图 | The Git history view: a commit list with a branch graph |
| `git-branches.png` | Git 标签的分支视图：4 个本地分支（含领先、落后和「在其他工作树」标记）、5 个远程分支，标签分组处于折叠状态 | Git 分支视图，列出本地分支和远程分支 | The Git branches view with local and remote branches |
| `blocks.png` | Shell 命令分块：三条命令，绿色和红色色条。失败的 `npm test` 上悬停出工具条：退出码、耗时、复制命令、复制输出、重新运行、发给助手。右侧是文件树 | Shell 里每条命令是一个块，失败的命令显示退出码和复制、重新运行等按钮 | Each shell command is a block; the failed one shows its exit code with copy and rerun buttons |

## 重新生成

```sh
npm run shots
```

需要 2x（Retina）显示器，逻辑分辨率不小于 1440×900，否则脚本会报错退出，不会输出尺寸不对的图。缩小版用 ImageMagick 生成（`magick`）；没有时改用 `sips`，只输出 PNG。`language-server.png` 需要本机有 clangd（macOS 的 Xcode 命令行工具自带）。提交时间按运行时刻倒推，所以每次生成的提交哈希和「几小时前」会不同。
