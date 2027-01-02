# AgentTerm 插件系统规格

版本 1（草案）。目标应用版本 0.3.0。这份文档是实现的依据：清单格式、包格式、索引格式、进程边界、IPC 名称和权限都以这里为准。改动这些接口时先改这份文档。

面向插件作者的教程在 `plugin-kit/` 里，这里只写规格。

## 1. 原则

1. **应用的安全边界不因插件放宽。** 主窗口仍是沙箱渲染进程，内容安全策略只多放开插件面板的 `frame-src`。插件代码永远不在主进程和主窗口里执行。
2. **默认不联网。** 只有用户打开「浏览插件」、点击安装或检查更新时才访问网络，且可以在设置里整体关闭。应用不要求、不保存任何 GitHub 凭证，只访问公开地址。
3. **装之前看得见。** 安装确认框逐条列出插件贡献的内容和申请的权限；会启动的命令显示完整命令行。
4. **身份绑定来源。** 插件标识是 `<GitHub 所有者>/<仓库名>`，只能从该仓库的 Release 安装。
5. **两种能力分开。** 声明式贡献不运行插件代码。可执行部分在独立的沙箱里运行，只能通过按权限开放的接口做事。

## 2. 清单 `agentterm-plugin.json`

位于包的根目录。未知的顶层字段和未知的 `contributes` 键一律拒绝（便于以后加字段时不被旧数据误用）。

```json
{
  "manifestVersion": 1,
  "id": "octo/agentterm-kotlin",
  "name": "Kotlin 语言服务",
  "version": "1.2.0",
  "description": "用 kotlin-language-server 提供 Kotlin 的语义高亮。",
  "author": "octo",
  "license": "MIT",
  "homepage": "https://github.com/octo/agentterm-kotlin",
  "engines": { "agentterm": ">=0.3.0" },
  "contributes": { },
  "main": "main.js",
  "panels": [ { "id": "board", "title": "看板", "entry": "panel.html" } ],
  "permissions": [ "sessions:read", "notifications" ]
}
```

| 字段 | 规则 |
| --- | --- |
| `manifestVersion` | 必填，只能是 `1` |
| `id` | 必填，`^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})/[A-Za-z0-9._-]{1,100}$`，比较时不区分大小写 |
| `name` | 必填，1–60 字符 |
| `version` | 必填，`主.次.修订`，可带 `-预发布` 后缀，不接受 `v` 前缀 |
| `description` | 必填，1–200 字符 |
| `author`、`license`、`homepage` | 选填；`homepage` 必须是 `https://` |
| `engines.agentterm` | 必填，形如 `>=0.3.0`，只支持 `>=` |
| `contributes` | 选填，见第 3 节 |
| `main`、`panels`、`permissions` | 选填，见第 5 节。没有 `main` 的插件是纯声明式插件 |

所有路径字段都是包内的相对路径，不能含 `..`、不能以 `/` 开头、不能含反斜杠。清单文件不超过 256 KiB。

## 3. 声明式贡献 `contributes`

贡献项的 `id` 在插件内唯一，规则 `^[a-z0-9][a-z0-9-]{0,39}$`。应用内的全局标识是 `<插件 id>:<贡献 id>`。

### 3.1 `agents` 助手

```json
{ "id": "aider", "name": "Aider", "commands": ["aider"], "args": [], "icon": "M4 4h16v16H4z", "install": "https://aider.chat/docs/install.html" }
```

- `commands`：按顺序在 `PATH` 里查找的可执行文件名，1–4 个，每个匹配 `^[A-Za-z0-9._-]{1,64}$`。**不接受路径**，和内置助手一样只启动用户自己安装的 CLI。
- `args`：固定参数，0–16 个字符串，每个不超过 200 字符。
- `icon`：选填，单个 SVG path 的 `d` 属性，24 网格，只含路径命令字符和数字，不超过 4000 字符。
- `install`：选填，安装说明页的 `https://` 地址，不超过 300 字符，不含空白、用户名或密码（`https://@主机` 这种空的用户名也不行）。主机必须是域名：至少两段、每段由字母、数字和连字符组成且不以连字符开头或结尾、末段以字母开头；IP 地址（包括 `127.1`、`0x7f.0.0.1`、`[::1]` 等各种写法）、`localhost`、`*.localhost`、`intranet` 这类单段主机名都拒绝。其他文字的域名按它的 punycode 形式（`xn--…`）判定。`commands` 里的名字一个都找不到时，会话标题栏出现「安装说明 · <主机名>」，点击后用系统浏览器打开这个地址；主机名写在按钮上，是为了让用户在打开之前看到页面在哪里。应用只显示和打开它，不下载、不执行任何东西。
- 插件助手按「不上报状态的助手」处理：状态只有在线、有通知（终端响铃）、已退出。

### 3.2 `languageServers` 语言服务器

```json
{ "id": "kotlin", "languages": ["kotlin"], "commands": ["kotlin-language-server"], "args": [], "options": {} }
```

字段含义与 `electron/lsp.cjs` 的 `SERVERS` 相同。`commands`、`args` 的规则同上。`languages` 是 Monaco 的语言标识。仍然按项目由用户开启。内置服务器已覆盖的语言，插件不能替换。

`install` 选填，规则与助手的 `install` 相同。服务器显示为「未安装」的地方（编辑器里的语言标记、「语言服务」对话框）旁边出现「安装说明 · <主机名>」，点击后用系统浏览器打开。

应用从语言服务器取四样东西，各自按服务器在 `initialize` 应答里声明的能力启用，互不依赖：

| 功能 | 协议 | 启用条件 |
|---|---|---|
| 语义高亮 | `textDocument/semanticTokens/full` | `semanticTokensProvider.full` 和图例 |
| 诊断 | `textDocument/publishDiagnostics`（服务器推送） | 无需声明，服务器发了就显示 |
| 悬停 | `textDocument/hover` | `hoverProvider` |
| 跳转定义 | `textDocument/definition` | `definitionProvider` |

所以只报告诊断、不提供语义高亮的服务器也能接入。不支持动态注册（`client/registerCapability` 只应答、不生效），能力必须写在 `initialize` 的应答里。位置编码只用 UTF-16；服务器坚持用别的编码时不启用。补全、格式化、重命名、查找引用没有接。跳转定义只打开项目目录内的文件。

### 3.3 `themes` 主题

```json
{ "id": "dawn", "name": "Dawn", "appearance": "dark",
  "colors": { "bg": "#071e24", "side": "#0c2329", "panel": "#0a1f25", "tile": "#112e35", "line": "#1a3b44", "muted": "#a2bcba", "ink": "#e3f0eb", "accent": "#50f9bf", "red": "#ff938b", "green": "#61f6c3" },
  "terminal": { "background": "#071e24", "foreground": "#deeee7", "cursor": "#50f9bf", "ansi": ["#...", "...16 项"] },
  "editor": { "comment": "#739897", "keyword": "#...", "string": "#...", "number": "#...", "type": "#...", "function": "#...", "variable": "#..." } }
```

所有值只接受 `#rgb`、`#rrggbb`、`#rrggbbaa`。不接受 CSS 文本、`url()` 或字体。`appearance` 是 `dark` 或 `light`，省略时按 `dark`。缺省的键沿用该外观的内置颜色：深色是内置主题，浅色是一组白底深字的默认值（`bg #ffffff`、`ink #1f2328`、`accent #0969da` 等，终端 16 色和编辑器语法色同样另有一组浅色默认值）。

浅色主题生效时，除了十个界面色，应用还会：把页面的 `color-scheme` 切到 `light`（滚动条、原生控件跟随）；把表示含义的固定颜色（警告的琥珀色、提示的蓝色、危险的红色、差异的红绿底色、阴影和遮罩）换成适合浅底的一组；编辑器改以 Monaco 的 `vs` 为底；终端没写的颜色取浅色默认值，并对程序自选的过浅文字自动加深（xterm 的最低对比度 4.5）；窗口底色、原生菜单和 Windows 标题栏按钮跟随主题。写浅色主题时 `muted` 建议对 `bg` 不低于 6:1，因为界面里不少次要文字是 `muted` 再向 `line` 混合得到的。

### 3.4 `snippets` 命令片段

```json
{ "id": "test-watch", "title": "测试（监听模式）", "command": "npm test -- --watch" }
```

```json
{ "id": "port-in-use", "title": "查看占用端口的进程", "group": "系统", "description": "列出监听该 TCP 端口的进程。",
  "command": "lsof -nP -iTCP:{{port}} -sTCP:LISTEN", "params": [ { "name": "port", "label": "端口", "default": "3000" } ] }
```

```json
{ "id": "review", "title": "审阅未提交的改动", "group": "提示词", "target": "agent",
  "text": "请审阅这个仓库里未提交的改动。\n先读 git diff，只列出确定的问题。\n先不要修改文件。" }
```

出现在搜索面板里。选中后把内容填入会话的输入处，**不自动回车**，由用户确认执行或发送。

| 字段 | 规则 |
| --- | --- |
| `title` | 必填，1–60 字符 |
| `command` | 单行，不超过 500 字符，不含控制字符 |
| `text` | 可多行，不超过 4000 字符。除换行（`\n`）和制表符外不含控制字符，不接受 `\r`。`command` 与 `text` 必须有且只有一个 |
| `target` | 选填。`shell`（默认）只填入 Shell 会话；`agent` 只填入助手会话，用作提示词；`any` 两者皆可 |
| `description` | 选填，一行，1–200 字符。显示在标题下方，参与搜索 |
| `group` | 选填，一行，1–30 字符的短标签。显示在标题下方，参与搜索 |
| `params` | 选填，1–8 项：`name`（`^[A-Za-z][A-Za-z0-9_]{0,31}$`，片段内唯一）、选填的 `label`（1–60 字符）和 `default`（0–200 字符，单行） |

- **目标。** 先看当前会话，再看分屏里的另一个会话，填入第一个种类相符且正在运行的；都不相符时不填入，并提示需要哪一种会话。
- **多行。** 含换行的内容作为一次括号粘贴（bracketed paste）填入，程序把它当作一段文字而不是逐行执行。末尾的换行会去掉。填入前去掉除换行和制表符外的全部控制字符（包括 ESC），所以内容无法提前结束粘贴。终端里的程序没有开启括号粘贴模式时，多行片段**拒绝填入**并提示，不会退化成逐行输入。
- **填入助手会话。** 目标是助手会话时，单行片段也作为一次括号粘贴填入，终端没有开启括号粘贴模式就拒绝：助手把每个字符当作一次按键，直接键入的文字可能触发它的快捷键。助手处于「待审批」状态时不填入，并提示它正在等待审批：这时哪怕一个字符也可能成为回答。Shell 会话不受这两条限制。
- **参数。** `command` 或 `text` 里的 `{{name}}` 是占位符。选中片段时先弹出表单让用户填写（回车确认，Esc 取消），替换后再填入；用户填的值同样去掉控制字符，且不会被再次当作占位符。出现了却没有在 `params` 里声明的占位符、声明了却没有用到的参数，校验时都报错。只有花括号里恰好是一个参数名才算占位符，`{{.Names}}`、`{{ x }}` 这类写法是普通文字。

### 3.5 `templates` 会话模板

```json
{ "id": "agent-and-tests", "name": "助手 + 测试", "sessions": [ { "agent": "claude", "title": "助手" }, { "agent": "shell", "title": "测试" } ], "split": true }
```

`sessions` 1–4 项；`agent` 是内置助手标识，或本插件贡献的助手的 `id`。`split` 为真时前两个会话并排显示。模板只创建会话，不向会话里输入任何内容。

## 4. 包、索引与安装

### 4.1 包

- 文件名固定为 `agentterm-plugin.tgz`，gzip 压缩的 tar，作为插件仓库某个 Release 的附件。同一个 Release 里还有 `agentterm-plugin.tgz.sha256`（小写十六进制，后面可跟文件名）。
- Release 的标签是 `v<version>`，必须与清单里的 `version` 一致。
- 限制：压缩包不超过 20 MiB，解压后不超过 64 MiB，不超过 2000 个条目，单个文件不超过 16 MiB。
- 只接受普通文件和目录。符号链接、硬链接、设备文件、绝对路径、含 `..` 的路径、重复路径一律拒绝，遇到即中止并清理。
- 应用自己解析 tar（`node:zlib` 加一个小解析器），不引入解压依赖，不调用系统的 `tar`。

### 4.2 索引

索引是一份静态 JSON，由索引仓库的工作流生成并用 GitHub Pages 发布。应用不调用 GitHub API。

```json
{
  "schema": 1,
  "generated": "2027-01-02T00:00:00Z",
  "plugins": [
    {
      "id": "octo/agentterm-kotlin",
      "name": "Kotlin 语言服务",
      "description": "……",
      "author": "octo",
      "tier": "listed",
      "repository": "https://github.com/octo/agentterm-kotlin",
      "latest": {
        "version": "1.2.0",
        "url": "https://github.com/octo/agentterm-kotlin/releases/download/v1.2.0/agentterm-plugin.tgz",
        "sha256": "……64 位十六进制……",
        "size": 18233,
        "engines": { "agentterm": ">=0.3.0" },
        "permissions": [],
        "contributes": { "languageServers": 1 },
        "code": false
      }
    }
  ]
}
```

- `tier`：`official`（索引仓库自己维护的插件）或 `listed`（经合并请求审核收录的第三方插件）。
- `url` 必须以 `https://github.com/<id>/releases/download/` 开头，应用会再校验一次。
- 索引地址是单一配置项 `REGISTRY_URL`（`electron/plugins/config.cjs`）。组织名确定前用占位值。

### 4.3 安装流程

1. 取得下载地址和期望的 SHA-256：来自索引；或来自用户输入的仓库地址（此时读取该仓库最新 Release 的 `agentterm-plugin.tgz` 和 `.sha256`，标为「未收录」）。
2. 下载到临时目录。只允许 `https:`，只允许 `github.com` 及其跳转到的 `objects.githubusercontent.com`、`release-assets.githubusercontent.com`。边下边计大小，超限中止。
3. 校验 SHA-256，不一致即中止。
4. 解压到临时目录并按 4.1 检查，读取并校验清单；清单的 `id` 必须等于来源仓库，`version` 必须等于期望版本，`engines` 必须满足当前应用版本。
5. 把结果（清单摘要、贡献、权限、来源、层级）交给界面显示确认框。用户确认后才移动到 `<用户数据目录>/Plugins/<所有者>__<仓库>/<版本>/` 并写入数据库。
6. 新装的插件默认启用；代码插件的权限在确认框里一次授予，之后清单里新增的权限在更新时需要重新确认。

卸载：停用、停掉宿主、删除目录和数据库记录，以及该插件的存储数据。更新：安装新版本成功后删除旧版本目录。

数据库表 `plugins`：`id TEXT PRIMARY KEY, version, enabled INTEGER, tier, source, sha256, granted TEXT(JSON 数组), installed INTEGER`。表 `plugin_storage`：`plugin, key, value`，主键 `(plugin, key)`。

## 5. 可执行插件

### 5.1 进程模型

- 有 `main` 的插件启用后，主进程为它创建一个**隐藏的沙箱窗口**（宿主）：`sandbox: true`、`contextIsolation: true`、`nodeIntegration: false`、独立的会话分区 `plugin:<id>`（不落盘）、所有权限请求一律拒绝、禁止弹窗和导航。
- 宿主页面由自定义协议 `agentterm-plugin://<编码后的 id>/` 提供，只能读到该插件自己的目录。协议处理器给每个响应加上内容安全策略：`default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src <已授予的 network 主机>`。
- 宿主的预加载脚本 `electron/plugins/host-preload.cjs` 用 `contextBridge` 暴露全局对象 `agentterm`，内部只走一个 IPC 通道 `plugin`。主进程按**发送方窗口**确定是哪个插件（不信任消息里自报的标识），再按已授予的权限决定是否执行。
- 宿主崩溃、无响应（单次调用超过 10 秒未返回事件循环）或 5 分钟内重启 3 次后停用该插件并在界面上提示。
- 没有任何接口能启动进程、读写项目目录之外的文件、访问其他插件的数据，或拿到凭证。

### 5.2 面板

- `panels` 里的每一项在右侧工作面板里成为一个标签页，内容是 `<iframe sandbox="allow-scripts" src="agentterm-plugin://<id>/<entry>">`。
- 面板里没有 `agentterm` 对象。面板与自己的宿主之间只能用 `postMessage` 传递可结构化克隆的数据，由主窗口原样转发，主窗口不解释内容、不把内容当 HTML 使用。单条消息不超过 256 KiB。
- 主窗口的内容安全策略增加 `frame-src agentterm-plugin:`，其余不变。
- **主题色。** 面板加载完成时和界面颜色变化时，主窗口向面板发一条 `{ agentterm: "theme", colors: { bg, side, panel, tile, line, muted, ink, accent, red, green } }`，值是当前界面实际使用的十个颜色（`#rgb`、`#rrggbb` 或 `#rrggbbaa`，取不到的键不出现）。带 `agentterm` 属性的消息来自应用，其余来自插件自己的宿主。
- **用户操作的凭据。** 面板用 `window.parent.postMessage(data, { targetOrigin: "*", includeUserActivation: true })` 发消息时，主窗口读取浏览器随消息给出的 `event.userActivation.isActive`（发送方页面此刻是否处于用户刚操作过的状态，页面脚本无法伪造，也与消息内容无关），为真时在转发给主进程的 `pluginPanelPost` 里带上 `gesture: true`。这是「导航」和只有 `terminal:fill` 时的「填入」判断用户是否刚操作过面板的唯一依据，见 5.3。

### 5.3 权限与接口

| 权限 | 开放的接口 | 说明 |
| --- | --- | --- |
| （无需权限） | `agentterm.plugin`（id、version）、`agentterm.storage.get/set/delete/keys`、`agentterm.panel.post(panelId, data)`、`agentterm.panel.onMessage(cb)`、`agentterm.commands.register(id, handler)` | 存储每个插件上限 1 MiB；命令须在清单的 `contributes.commands` 里声明标题 |
| `sessions:read` | `agentterm.sessions.list()`、`agentterm.sessions.onChange(cb)` | 会话的标识、标题、助手、状态、项目显示名、当前分支、是否工作树、进入当前状态的时间、创建时间、项目内的所在目录。不含终端内容和完整路径 |
| `terminal:read` | `agentterm.terminal.onOutput(sessionId, cb)`、`agentterm.terminal.tail(sessionId, lines)` | 能看到终端里的全部输出，可能含密钥。确认框单独高亮 |
| `terminal:write` | `agentterm.terminal.send(sessionId, text)`，以及 `terminal:fill` 的接口 | 向会话输入文字，等同于用户键入，可执行任意命令。确认框单独高亮 |
| `terminal:fill` | `agentterm.terminal.fill(sessionId, text)` | 把文字以粘贴方式填进提示符，绝不提交：由用户检查后自己按回车。只在用户刚操作过本插件之后生效一次。比 `terminal:write` 弱 |
| `navigate` | `agentterm.sessions.focus(sessionId)`、`agentterm.editor.open(sessionId, path, { line, column })` | 切换到某个会话、在编辑器里打开项目内的文件并定位。只改变界面显示什么，且只在用户刚操作过本插件之后生效一次 |
| `workspace:read` | `agentterm.workspace.list(sessionId, dir)`、`agentterm.workspace.read(sessionId, path)` | 仅限该会话所属项目目录之内，沿用应用现有的路径检查 |
| `workspace:write` | `agentterm.workspace.write(sessionId, path, text)` | 同上 |
| `git:read` | `agentterm.git.status(sessionId)`、`agentterm.git.diff(sessionId, path)` | 只读 |
| `notifications` | `agentterm.notify(title, body, sessionId?)` | 每个插件每分钟最多 6 条。带 `sessionId` 时还需要 `sessions:read`，用户点击通知会回到那个会话 |
| `network:<主机>` | 宿主里的 `fetch` 可访问该主机（仅 `https`） | 主机名需完整写出，不支持通配符；最多 8 个 |

代码插件新增一个贡献键 `contributes.commands`：`[{ "id": "sync", "title": "同步看板" }]`，出现在搜索面板里，选中时调用宿主里注册的处理函数。

所有接口返回 Promise。参数由主进程逐项校验类型和大小。未授予权限时返回拒绝，错误信息为「插件没有 <权限> 权限」。

**导航的限制（`navigate`）。** 两个接口都不读写任何东西，只让主窗口换一个会话或打开一个文件，因此要防的是抢走用户的注意力：

- 只有用户刚操作过本插件才生效：面板发来一条带用户操作凭据的消息（5.2），或用户在搜索面板里选了本插件的命令。此后 2 秒内可以导航**一次**，用掉即失效；另外每个插件每 10 秒最多 5 次。不满足时拒绝，错误信息为「只能在用户刚操作过本插件的面板或命令之后导航。」或「导航过于频繁。」。后台运行的插件因此无法自己切换界面。
- 凭据与只有 `terminal:fill` 时的填入**共用**：一次用户操作换来一次导航或一次填入，不是各一次。
- 凭据被用掉之后的 2 秒内，面板再报告的用户操作不算数。原因是浏览器在一次点击之后约 5 秒内都认为页面「刚被操作过」，这期间面板发出的每条消息都带着凭据，没有这段间隔一次点击就能反复兑换。有了它，**面板里的一次点击最多换来三次操作**（大约在点击后的第 0、2、4 秒各一次，最后一次最晚在约第 7 秒用掉），而不是严格的一次；应用无法从浏览器那里知道两条消息是不是出自同一次点击。用户在搜索面板里选中的命令不受这段间隔限制，一次选择恰好换来一次操作。
- `editor.open` 的 `path` 里不能有控制字符和改变文字方向的控制字符（U+202A–U+202E、U+2066–U+2069）：文件打不开时这个路径会显示给用户。
- 导航不会把窗口带到前台；有对话框打开时主窗口忽略它。切到没有运行的会话与在侧栏点击它相同，会启动该会话。
- `editor.open` 的 `path` 是会话所属项目内的相对路径，形状检查与 `workspace:read` 相同（拒绝绝对路径、`..`、反斜杠、`.git`、`git~N`）；`line`、`column` 从 1 开始，不是正整数时视为未给出。文件由主窗口按打开任何文件的同一途径读取。**返回值不反映文件是否存在、能否打开**：调用被接受就返回 `true`，打不开时只在窗口里提示用户，插件得不到任何信息。

**只填入不提交（`terminal:fill`）。** 文字长度 1–4000。主进程先把 `\r\n`、`\r` 统一为换行，把制表符和换行以外的全部控制字符（C0、DEL、C1，含 ESC，以及 U+2028、U+2029）换成空格，去掉末尾的换行，然后作为**一次括号粘贴**（`ESC[200~ … ESC[201~`，内部换行写作回车）送入终端。文字里不可能再有 ESC，所以它结束不了这次粘贴，也构造不出按键或转义序列。下列情况拒绝而不是退而求其次：

- 终端没有开启括号粘贴模式（`ESC[?2004h`）。没有这个模式时字符会被程序当作按键，换行会提交。主进程从窗口已连接会话的输出里跟踪这个模式，未连接的会话一律视为未开启。
- 会话处于「待审批」（`approval`）状态：这时的界面在等用户按单个键作答，填进去的文字可能替用户作出回答。错误信息为「会话正在等待你的审批，不能填入文字。」。「有通知」（`attention`）状态不拒绝：它来自不上报细节的助手（Codex、Gemini CLI、插件助手等）的终端提醒，多数时候只表示一轮已经完成；填入一律走括号粘贴，程序把它当作文字而不是按键。
- 会话没有在运行。
- 插件只有 `terminal:fill`、没有 `terminal:write`，而用户并没有刚操作过本插件：规则与导航相同，并与导航共用同一份凭据（见上）。错误信息为「只能在用户刚操作过本插件的面板或命令之后填入文字。」。这样文字只在用户要它的时候出现，不会在用户正打字时被塞到手底下。参数不合法的调用不消耗凭据；参数合法但被上面几条拒绝的调用已经消耗了它。

有 `terminal:write` 的插件也可以调用 `terminal.fill`，并且不需要用户操作的凭据（它本来就能键入任何内容），也不消耗凭据。

## 6. 主进程模块与 IPC

| 模块 | 导出 | 职责 |
| --- | --- | --- |
| `electron/plugins/config.cjs` | `REGISTRY_URL`、各项大小限制、`APP_VERSION` | 常量 |
| `electron/plugins/manifest.cjs` | `validate(object) → { manifest, errors }`、`satisfies(range, version)`、`key(id)` | 清单校验，纯函数 |
| `electron/plugins/registry.cjs` | `class Plugins`：`list()`、`enable(id, on)`、`remove(id)`、`contributions()`、`directory(id)`、事件 `change` | 已安装插件的状态与贡献汇总，读写数据库 |
| `electron/plugins/archive.cjs` | `extract(buffer, directory, limits)` | 安全的 tar.gz 解压，纯 Node |
| `electron/plugins/install.cjs` | `class Installer`：`index()`、`prepare({ id } \| { repository })`、`commit(ticket)`、`cancel(ticket)`、`updates()` | 4.3 的流程。`fetch` 可注入，便于测试 |
| `electron/plugins/host.cjs`、`host-preload.cjs` | `class Hosts`：`start(plugin)`、`stop(id)`、`invoke(id, commandId)`、`relay(...)`、`shutdown()`；`registerProtocol()` | 5.1–5.3 |

渲染进程可调用的操作（加入 `preload.cjs` 白名单，全部经现有的 `workspace` 通道）：

| 操作 | 参数 → 返回 |
| --- | --- |
| `pluginList` | → `{ plugins: [{ id, name, version, description, enabled, tier, code, permissions, contributes, problem? }], contributions, online }` |
| `pluginIndex` | `{ refresh? }` → `{ plugins, generated }`（联网） |
| `pluginPrepare` | `{ id }` 或 `{ repository }` → `{ ticket, manifest, tier, permissions, contributes, commands: [完整命令行…], update? }`（联网） |
| `pluginCommit` | `{ ticket }` → `pluginList` 的结果 |
| `pluginCancel` | `{ ticket }` |
| `pluginEnable` | `{ id, enabled }` → `pluginList` 的结果 |
| `pluginRemove` | `{ id }` → `pluginList` 的结果 |
| `pluginUpdates` | → `[{ id, from, to }]`（联网） |
| `pluginCommand` | `{ id, command }` |
| `pluginPanelPost` | `{ id, panel, data, gesture? }`（`gesture` 由主窗口根据浏览器给出的用户操作状态填写，不来自消息内容） |
| `pluginOnline` | `{ enabled }` 设置是否允许联网 |
| `pluginGuide` | `{ key }`：用系统浏览器打开该助手或语言服务器贡献声明的安装说明 |

主进程发给渲染进程的事件：`plugins`（列表或贡献有变化，渲染端重新取 `pluginList`）、`pluginPanel`（`{ id, panel, data }`，宿主发给面板的消息）、`pluginNavigate`（`{ session, path?, line?, column? }`，有 `navigate` 权限的插件在用户操作之后请求切换会话或打开文件）。

`contributions` 的形状：`{ agents: [{ key, plugin, id, name, icon, install? }], languageServers: [...], themes: [...], snippets: [...], templates: [...], commands: [...], panels: [{ key, plugin, id, title, url }] }`。渲染端只用 `key` 引用贡献，不自己拼命令行。

## 7. 界面

- 顶部栏右侧增加「插件」按钮，打开右侧工作面板里的「插件」标签页：**已安装**（启用开关、更新、卸载、权限）、**浏览**（来自索引，可搜索，显示层级和是否含代码）、**按地址安装**（输入 GitHub 仓库地址，标为未收录）。
- 安装确认框：名称、来源仓库、层级、版本；贡献清单；将会启动的完整命令；申请的权限，`terminal:read`、`terminal:write`、`workspace:write`、`network:*` 用警示色并附一句后果说明。`navigate` 的说明是「可以切换到某个会话、在编辑器里打开项目内的文件，并且只在你刚点过它的面板或命令之后」，`terminal:fill` 的说明是「能把文字填进会话的提示符，但不会替你按回车」，两者不用警示色。未收录的插件另有一行提示。
- 首次进入「浏览」前说明这一步会访问网络，并提供「以后不再询问」和设置里的总开关。
- 主题在「插件」标签页里选择，即时生效，记入设置。

## 8. 不做的事（版本 1）

- 不支持插件启动进程、加载原生模块、注入主窗口脚本或样式。
- 不做自动更新，不在后台检查更新。
- 不做付费、评分、评论；这些由 GitHub 的 Star、Issues、Discussions 承担。
- 不验证构建来源证明（发布时会生成，应用内校验留到以后）。
- 不支持私有仓库里的插件。

## 10. 实现时定下的细节

规格初稿没写清的地方，实现时按下面处理（代码与测试以此为准）：

- **组织与地址。** 组织是 `AgentTerm`。索引地址 `https://agentterm.github.io/agentterm-plugins/index.json`；索引仓库 `AgentTerm/agentterm-plugins`，模板仓库 `AgentTerm/agentterm-plugin-template`。
- **一个仓库一个插件。** 插件标识等于来源仓库，所以官方示例也是每个插件各一个仓库（`AgentTerm/agentterm-<名字>`），不做单仓库多插件。
- **从本机目录加载。** 插件面板「按地址安装」页有「从本机目录加载…」（IPC 操作 `pluginLocal`）：由主进程弹出目录选择框，按同一套规则校验清单，用系统对话框确认后把目录复制进插件目录，层级记为 `local`，界面显示为「未收录」。供作者在发布前试用；窗口始终不接触本机路径。
- **联网开关。** `online` 表示「以后不再询问」，默认关闭：每次进入「浏览」先询问，同意仅对本次有效。应用不会在后台访问网络，所有请求都由用户在插件面板里的操作触发。
- **代码插件的前提。** `panels`、`permissions`、`contributes.commands` 都要求有 `main`；没有 `main` 的是纯声明式插件。
- **面板地址。** `agentterm-plugin://<主机名>/<入口>`，主机名由标识小写后把 `[a-z0-9]` 以外的字符写成 `-` 加两位十六进制得到（`octo/board` → `octo-2fboard`）。面板框架只能加载自己插件的页面，导航到别的插件会被主窗口拦下。
- **宿主停用条件。** 超过约 10 秒无响应立即停用；崩溃自动重启，5 分钟内重启 3 次后再崩溃才停用。停用原因显示在插件列表里。
- **会话对象。** 字段是 `id`、`title`、`agent`、`status`、`project`（项目显示名，不是路径）、`branch`（当前分支名；分离头指针、不是仓库或读不到时为空）、`worktree`（会话是否在应用创建的工作树里）、`since`（进入当前 `status` 的时间，毫秒时间戳）、`created`（创建时间，毫秒；早期版本建的会话为 0）、`cwd`（Shell 会话当前目录相对会话目录的路径，用 `/` 分隔；在会话目录本身、在它之外或未知时为空，绝不给出绝对路径）。`status` 是助手上报的 `working`、`input`、`approval`、`attention`，没有上报时是 `running` 或 `stopped`（后台进程还在、只是窗口没有连接的会话也算 `running`）。`branch` 直接读仓库的 `HEAD` 文件（工作树经 `.git` 文件找到自己的 `HEAD`），不启动 Git。项目目录里的东西不可信，所以只读普通文件：先 `lstat`，以非阻塞方式打开后再 `fstat`，不跟随符号链接，放在那里的命名管道不会把读取挂住。`.git` 是文件时，它的 `gitdir:` 指向的目录里必须有 `gitdir` 文件并且指回这个 `.git` 文件（`git worktree add` 会写下它），否则分支为空；没有这一条，一个 `.git` 文件就能指向磁盘上任何仓库并把它的分支名读出来。因此子模块和用 `--separate-git-dir` 建的仓库（它们的 `.git` 也是文件，但没有这个回指）读不到分支。一次列表内的结果最多缓存 2 秒，有插件订阅 `onChange` 时每 5 秒核对一次，变了才通知。`since` 在助手上报该状态的起始时间时取它，否则是本次应用运行中首次看到该状态的时刻；状态不变时它不变（助手一轮结束后被用户查看不算状态变化）。`cwd` 来自 Shell 集成上报的目录（OSC 7）和重连时工作进程带回的目录，只覆盖窗口里已连接的 Shell 会话；变化后约半秒通知 `onChange`。
- **导航的实现。** 用户操作的凭据由主窗口从 `MessageEvent.userActivation` 读取（Electron 45 的 Chromium 默认提供；取不到时视为没有，导航一律被拒）。主进程在 `Hosts.relay(…, gesture)` 和 `Hosts.invoke` 里调用 `Api.gesture` 记下时刻（`relay` 的在上一次凭据用掉后 `LIMITS.rest` = 2 秒内不记，`invoke` 的总是记），`Api.act` 检查它是否在 `LIMITS.gesture` = 2 秒之内并用掉它；导航（`Api.navigation`）和只有 `terminal:fill` 时的填入都走 `Api.act`，参数不合法的调用不消耗。凭据的状态随宿主进程的一次运行而存在，宿主重启后从头算起。通过后主进程向主窗口发 `pluginNavigate` 事件（`{ session, path?, line?, column? }`），`Web/app.js` 的 `agentTermPluginNavigate` 复用选择会话和打开文件的现有流程。用户在面板里的一次点击之后约 5 秒内，面板发出的每条消息都带凭据，所以一次点击最多换来三次操作（5.3），而不是严格的一次；「每 10 秒 5 次」如今只有接连选择命令才碰得到。已知的局限：面板页面可以用脚本把键盘焦点拿到自己身上（这一点与导航无关，面板出现时就如此），此后用户敲下的键落在面板里，也算在面板里的操作。
- **通知跳转的实现。** `notify` 的第三个参数必须是合法的会话标识且插件有 `sessions:read`，否则整个调用被拒、不计入每分钟 6 条。点击时再核对一次：插件仍启用、仍有 `sessions:read`、会话仍存在，才在把窗口带到前台之后选中它（与应用自己的通知走同一个 `select:<id>` 动作，有对话框打开时不切换）。
- **`terminal.fill` 与 `terminal.send` 的传输。** 两者都经主进程编码成工作进程要求的 base64 分包送出，分包不会落在一个字符中间；`fill` 的内容（最多 4000 字符）总在一个包里。括号粘贴模式的跟踪在 `electron/plugins/wire.cjs` 的 `observe`：逐包扫描 `ESC[?…h/l` 里的 2004 和终端复位（`ESC c`），跨包的序列接着读；重连时的画面快照会重置并带回当时的模式。
- **宿主接口的其他细节。** `terminal.tail` 和 `terminal.onOutput` 给出去掉转义序列的文本，只覆盖窗口里已连接的会话；`workspace.write` 可新建文件（不覆盖同时出现的文件），改已有文件时走与编辑器相同的保存路径；`storage` 的值按 JSON 保存；`network:<主机>` 不接受 IP 和单标签主机名。
- **插件详情页。** 点击「已安装」或「浏览」里的任一条目进入详情页，依次是简介（含标识、版本、作者、下载量）、访问权限、贡献的内容、仓库的 README，并有「在 GitHub 打开」按钮。README 和下载量由主进程从 `api.github.com` 的公开接口读取（IPC 操作 `pluginDetails`，不带凭证，结果缓存 15 分钟），同样遵守联网询问：没同意联网时只显示一个读取按钮。README 是不可信文本，只渲染成固定的几种元素，链接只显示不可点击，图片和 HTML 丢弃。下载量是各版本插件包 `download_count` 之和。打开仓库用 `pluginOpen`，地址由主进程根据校验过的标识拼出。README 标题旁有「用 Google 翻译」（`pluginTranslate`）：主进程把它自己读到的 README 去掉标记后填进 `translate.google.com` 的地址（目标语言简体中文），用系统浏览器打开；过长的说明只填开头部分并提示。窗口只给出插件标识，不传文本或地址。
- **浅色主题。** `Web/app.js` 的 `applyTheme()` 在根元素上写 `data-appearance="light"`（深色时去掉）。`Web/app.css` 里固定含义的颜色都写成 `light-dark(浅色值, 深色值)`，其中深色值就是原来的内置外观，常用的几组收成变量（`--amber`、`--blue`、`--red-bg`、`--hover`、`--strong`、`--edge` 等）；`:root[data-appearance="light"]` 把 `color-scheme` 设为 `light` 并给出十个界面色的浅色默认值。助手图标、提交图和品牌标记的颜色写在 SVG 属性里，浅色值由同一处的属性选择器规则覆盖。编辑器（`renderer/editor.ts`）浅色时以 `lightBase`（底为 `vs`）代替 `themeBase`，选区用强调色而不是边线色；终端（`Web/bridge.js`）浅色时从 `lightBase` 起步，主题没有 `terminal` 时背景、前景、光标取 `colors` 的 `bg`、`ink`、`accent`，并把 `minimumContrastRatio` 设为 4.5。主进程（`electron/plugins/appearance.cjs`，`main.cjs` 的 `dress()`）在启动、保存布局和插件变化时按所选主题设置 `nativeTheme.themeSource`、窗口底色和 Windows 的 `titleBarOverlay`（颜色与工具栏相同，深色主题也一样）；主题的插件被停用或卸载时回到内置外观。
- **命令片段的形状。** `contributions.snippets` 的每一项是 `{ key, plugin, id, title, command 或 text, target?, description?, group?, params? }`，`target` 为 `shell` 时省略。窗口把片段交给终端的草稿写入（`Web/bridge.js` 的 `write`）：单行内容里的控制字符换成空格；多行内容只在 `term.modes.bracketedPasteMode` 为真时保留换行和制表符，由 `term.paste` 包成一次括号粘贴。窗口在写入前先用 `pastes()` 查询这个模式，未开启就拒绝多行片段。目标是助手会话时更严：单行片段也只作为一次括号粘贴填入（没有这个模式时每个字符都是助手的一次按键），未开启就拒绝；助手处于 `approval` 或 `attention` 状态时一律不填，提示「正在等待你的答复，片段没有填入」。替换参数后的内容上限 16000 字符，单个参数值上限 1000 字符。
- **安装说明。** `install` 的地址留在主进程：`contributions` 里的 `install` 只是地址的主机名（`new URL(…).hostname`，小写，国际化域名为 punycode 形式），供窗口写在按钮上；窗口只接受由小写字母、数字、`.`、`-` 组成的值，其余一律当作没有安装说明。窗口用 `pluginGuide` 报出贡献的 `key`，主进程从校验过的清单里取出地址，确认是 `https://` 后交给系统浏览器。终端工作进程找不到 CLI 时在退出消息里带上 `missing: true`，窗口据此在会话标题栏显示入口；内置助手没有这个入口。
- **查找命令的目录。** 助手与语言服务器共用一份目录清单（`electron/paths.cjs` 的 `tools()`），接在用户自己的 `PATH` 之后：原有的 `~/.local/bin`、Homebrew、`/usr/local/bin`、npm-global、pnpm、Volta、Bun、`~/bin`、nvm 各版本保持原来的顺序；其后只补上存在的目录，包括 Go（`~/go/bin`、`/usr/local/go/bin`）、Cargo、.NET 工具、Dart pub、Deno、ghcup、Cabal、Coursier、Composer、pnpm（Linux）、Yarn、mise／asdf／proto／pyenv／rbenv／nodenv 的 shims、`~/.opencode/bin`、MacPorts、Nix、Linuxbrew、Snap。清单写在应用里，插件不能声明目录。
- **Windows 上查找命令。** 与 macOS、Linux 一样依次查找 `commands` 里的每个名字（`electron/paths.cjs` 的 `find()`）：在 `PATH`（变量名不区分大小写）的每个目录里按 `.ps1` 和 `PATHEXT` 的扩展名匹配，取第一个存在的名字交给 PowerShell 启动；一个都找不到时报「未找到」并带上 `missing`。这段逻辑由单元测试覆盖，尚未在 Windows 上实测。
- **更新未收录的插件。** 按地址安装的插件不在索引里，更新时直接查它自己仓库的最新 Release。
- **语言服务器的四项功能。** 实现在 `electron/lsp.cjs`，窗口只通过 `languageTokens`、`languageHover`、`languageDefinition`、`languageClose` 四个 IPC 操作和 `diagnostics` 事件接触它，参数里的文件始终是「项目 + 相对路径」，先过 `resolveFile`。
  - 文本同步仍然只随 `languageTokens` 发送（带上编辑器的文本版本号），不提供语义高亮的服务器此时应答 `plain`，文档照样打开。`languageHover`、`languageDefinition` 不启动服务器也不发送文本；服务器手里的文本版本和编辑器不一致时应答 `stale`。
  - 诊断带着文件的相对路径和对应的文本版本号送到窗口。版本与编辑器当前文本一致才立即显示；对应旧文本的先搁置，服务器在收到新文本后 2.5 秒内没有再说话才采用（协议上这表示结论没变），否则以新的为准。服务器没给版本号时按最新文本处理。文件关闭、服务器退出或项目停用语言服务时清除。每个文件最多 500 条，`relatedInformation` 不传给窗口（它指向别的文件）。状态栏的问题数统计该文件的全部标记，包括内置 JSON 和 TypeScript 检查产生的。
  - 悬停内容（MarkupContent、MarkedString 及其数组）在主进程化简成 `{kind, value, language}` 列表，窗口用 Monaco 的不可信 Markdown 显示：不解析 HTML，命令链接无效，任何链接都不会打开，远程图片被页面的内容安全策略拦下。总长度上限 2 万字符；其中按 Markdown 解析的累计不超过 6000 字符，越过这条线的那一段和它之后的 Markdown 段都改成不带语言的代码块原样显示（解析 Markdown 的最坏耗时随长度平方增长）。
  - 悬停和跳转定义各自只保留最新的一次请求：新请求发出时对上一个发 `$/cancelRequest`；悬停 5 秒、定义 10 秒无应答即放弃。
  - 定义的目标（Location、Location 数组、LocationLink 数组）在主进程解析真实路径后与项目目录比较：在项目内且是不经链接可达的普通文件，才以相对路径交给窗口，窗口用平常的 `read` 打开；其余（标准库、依赖缓存、指向项目外的链接、非 `file:` 地址）只给出文件名，界面提示「定义在项目目录之外」而不打开。
  - 只用脚本化的假服务器和本机的 clangd、gopls、SourceKit-LSP 测过。插件贡献的真实语言服务器（含只出诊断的 bash-language-server、yaml-language-server 一类）尚未实测。
- **暂未实现。** 预发布版本无法安装（「最新 Release」不含预发布）；清单里不能写 `$schema`（编辑器关联用 `.vscode/settings.json`）；主题不能改表示含义的固定颜色（警告的琥珀色、差异的红绿底色等），它们只随 `appearance` 在深浅两组之间切换。编辑器里主题只给七种颜色，其余语义着色（类、参数、属性等）跟随其中最接近的一种。
