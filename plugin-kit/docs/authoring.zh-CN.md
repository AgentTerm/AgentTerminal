# 编写 AgentTerm 插件

[English](authoring.md)

这份指南以插件系统规格第 1 版（[`Docs/Plugins.md`](../../Docs/Plugins.md)）为准。规格目前是草案，目标版本是 AgentTerm 0.3.0；在该版本发布之前插件还不能安装，细节也可能调整。指南与规格不一致时，以规格为准。

## 1. 概念

- **一个插件就是一个 GitHub 仓库。** 插件的标识是 `<所有者>/<仓库名>`，AgentTerm 只从这个仓库的 Release 安装它。没有另外的账号，也没有上传步骤。
- **一个包就是一个文件。** 每个 Release 带有 `agentterm-plugin.tgz` 和 `agentterm-plugin.tgz.sha256`，标签是 `v<版本>`。
- **清单把一切说在前面。** 包根目录的 `agentterm-plugin.json` 列出插件贡献的内容和申请的权限。安装确认框把这些逐条展示给用户，会启动的命令显示完整命令行。
- **两种能力分开。** 声明式贡献（助手、语言服务器、主题、命令片段、会话模板）不运行插件代码。带 `main` 脚本的插件在自己的沙箱窗口里运行，只能通过权限开放的接口做事。
- **默认不联网。** 只有用户打开「浏览」、点击安装或检查更新时，AgentTerm 才为插件访问网络。它不要求 GitHub 凭证，只读公开地址。
- **收录是可选的。** 收录的插件出现在「浏览」里。任何公开的插件都可以按仓库地址安装，这时会标为「未收录」。

建议从[模板仓库](https://github.com/AgentTerm/agentterm-plugin-template)开始。下面的命令按它的目录结构来写：插件在 `plugin/`，工具在 `tools/`。

## 2. 清单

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
  "contributes": { }
}
```

| 字段 | 规则 |
| --- | --- |
| `manifestVersion` | 必填，只能是 `1` |
| `id` | 必填，`<GitHub 所有者>/<仓库名>`，比较时不区分大小写 |
| `name` | 必填，1–60 字符 |
| `version` | 必填，`主.次.修订`，可带 `-预发布` 后缀，不带 `v` |
| `description` | 必填，1–200 字符 |
| `author`、`license`、`homepage` | 选填；`homepage` 必须是 `https://` |
| `engines.agentterm` | 必填，形如 `>=0.3.0`，只支持 `>=` |
| `contributes` | 选填，见第 3 节 |
| `main`、`panels`、`permissions` | 选填，见第 4 节 |

未知的顶层字段和未知的 `contributes` 键一律拒绝，这样以后新增的字段不会被旧版本误用。清单是严格的 JSON，不超过 256 KiB。路径都是相对于包根目录的相对路径，不能含 `..`，不能以 `/` 开头，不能含反斜杠。

每个贡献项都有 `id`，规则是 `^[a-z0-9][a-z0-9-]{0,39}$`，在插件内唯一。

供编辑器使用的 JSON Schema 发布在 `https://AgentTerm.github.io/agentterm-plugins/schema/agentterm-plugin.schema.json`。不要在清单里加 `$schema` 字段，请在编辑器设置里关联，模板已经为 VS Code 配好了。

## 3. 声明式贡献

### 助手

```json
"contributes": {
  "agents": [
    { "id": "aider", "name": "Aider", "commands": ["aider"], "args": [], "icon": "M12 3 21 12 12 21 3 12Z",
      "install": "https://aider.chat/docs/install.html" }
  ]
}
```

`commands` 是 1–4 个可执行文件名，按顺序在 `PATH` 里查找。不接受路径：和内置助手一样，插件助手启动的是用户自己安装的 CLI。`args` 是最多 16 个固定参数，每个不超过 200 字符。`icon` 选填，是单个 SVG path 的 `d` 属性，24 网格，不超过 4000 字符。

`install` 选填，是安装说明页的 `https://` 地址，不超过 300 字符。主机必须是域名：各种写法的 IP 地址、`localhost`、以 `.localhost` 结尾的名字、`intranet` 这类单段主机名，以及主机前的用户名（包括空的，即 `https://@主机`）都会被拒绝。其他文字的域名按它的 punycode 形式（`xn--…`）判定。`commands` 里的名字一个都找不到时，会话里出现「安装说明 · <主机名>」，点击后用浏览器打开这个页面；主机名写在按钮上，是为了让用户在打开之前看到页面在哪里。AgentTerm 只显示和打开这个地址，不下载、不执行任何东西。

除了用户的 `PATH`，AgentTerm 还会查找常见的个人安装目录（Homebrew、npm、pnpm、Volta、Bun、nvm、Go、Cargo、.NET 工具、Deno、mise 与 asdf 的 shims 等），所以从访达启动应用时也能找到 CLI。插件不能往这份清单里加目录。

插件助手只有三种状态：在线、有通知（终端响铃）、已退出。

### 语言服务器

```json
"contributes": {
  "languageServers": [
    { "id": "kotlin", "languages": ["kotlin"], "commands": ["kotlin-language-server"], "args": [], "options": {} }
  ]
}
```

`languages` 是 Monaco 的语言标识。`commands`、`args` 和选填的 `install` 的规则与助手相同；服务器显示为未安装的地方会出现安装说明的入口。`options` 在服务器启动时传给它。AgentTerm 从语言服务器取四样东西，各自要求服务器在 `initialize` 的应答里声明：语义高亮（`semanticTokensProvider.full`）、诊断（`textDocument/publishDiagnostics`，无需声明）、悬停（`hoverProvider`）和跳转定义（`definitionProvider`）。所以只发布诊断的服务器也可以接入。之后用 `client/registerCapability` 注册的能力不会生效，位置必须用 UTF-16，跳转定义只打开项目目录内的文件。补全、格式化、重命名和查找引用不使用。语言服务器由用户按项目开启。内置服务器已覆盖的语言（C、C++、Objective-C、Swift、Go、Rust、Python）不能被插件替换。

### 主题

```json
"contributes": {
  "themes": [
    { "id": "dusk", "name": "Dusk", "appearance": "dark",
      "colors": { "bg": "#17161f", "ink": "#e8e5f0", "accent": "#e9b872" },
      "terminal": { "background": "#17161f", "foreground": "#e4e1ec", "cursor": "#e9b872" },
      "editor": { "comment": "#8d8aa0", "keyword": "#c9a3e8" } }
  ]
}
```

`appearance` 是 `dark` 或 `light`。浅色主题生效时，应用自己保留的颜色（警告的琥珀色、差异的红绿底色、阴影、滚动条、编辑器和终端的默认色）也会换成适合浅底的一组，所以只需要写你想改的颜色。浅色主题的 `muted` 建议对 `bg` 不低于 6:1：界面里不少次要文字是 `muted` 再向 `line` 混合得到的。可用的键：`colors` 有 `bg`、`side`、`panel`、`tile`、`line`、`muted`、`ink`、`accent`、`red`、`green`；`terminal` 有 `background`、`foreground`、`cursor` 和 `ansi`（16 项）；`editor` 有 `comment`、`keyword`、`string`、`number`、`type`、`function`、`variable`。值只接受 `#rgb`、`#rrggbb`、`#rrggbbaa`，不接受 CSS 文本、`url()` 或字体。没写的键沿用该外观的内置颜色。浅色主题需要 AgentTerm 0.4.0 或更高版本：把 `engines.agentterm` 写成 `>=0.4.0`。完整的浅色示例见 [theme-github-light](../examples/theme-github-light)。

### 命令片段

```json
"contributes": {
  "snippets": [
    { "id": "test-watch", "title": "测试（监听模式）", "command": "npm test -- --watch" }
  ]
}
```

片段出现在搜索面板里。选中后填入当前会话的输入处，不自动回车，由你确认执行。`command` 是单行，不超过 500 字符，不含控制字符。

片段还有这些选填字段：

```json
{ "id": "port-in-use", "title": "查看占用端口的进程", "group": "系统",
  "description": "列出监听该 TCP 端口的进程。",
  "command": "lsof -nP -iTCP:{{port}} -sTCP:LISTEN",
  "params": [ { "name": "port", "label": "端口", "default": "3000" } ] }
```

```json
{ "id": "review", "title": "审阅未提交的改动", "group": "提示词", "target": "agent",
  "text": "请审阅这个仓库里未提交的改动。\n先读 git diff，只列出确定的问题。\n先不要修改文件。" }
```

- `text` 用来写多行内容，代替 `command`：不超过 4000 字符，可以有换行（`\n`）和制表符，不能有其他控制字符，也不能有 `\r`。`command` 和 `text` 只写其中一个。多行片段作为一次括号粘贴（bracketed paste）填入，Shell 不会逐行执行，末尾的换行会去掉。终端里的程序没有开启括号粘贴时，AgentTerm 拒绝填入多行片段并给出提示。填入助手会话时，单行片段也作为一次括号粘贴送入，没有这个模式就拒绝，因为助手把每个字符当作一次按键。助手正在等待答复（待审批，或它发出了通知）时也不填入：哪怕一个字符也可能成为回答。有通知之后，用户在该会话里按一次回车，片段就又可以填入。
- `target` 指明片段填入哪种会话：`shell`（默认）是 Shell 提示符，`agent` 是助手的输入框（用作提示词），`any` 两者皆可。AgentTerm 先看当前会话，再看分屏里的另一个；都不相符时会告诉用户。
- `params` 声明最多 8 个参数，每个有 `name`（字母、数字和 `_`，字母开头），以及选填的 `label` 和 `default`。片段里的 `{{name}}` 会被用户在小表单里填的值替换（回车确认，Esc 取消），值里的控制字符会去掉。每个占位符都要声明，每个参数都要用到。花括号里是别的内容（如 `{{.Names}}`）时只是普通文字。
- `description`（一行，不超过 200 字符）和 `group`（不超过 30 字符的短标签）显示在标题下方并参与搜索，片段多了也找得到。

用到 `text`、`target`、`params`、`description`、`group` 或 `install` 的插件需要支持这些字段的 AgentTerm 版本，请相应设置 `engines.agentterm`：旧版本会拒绝未知字段。

### 会话模板

```json
"contributes": {
  "templates": [
    { "id": "agent-and-tests", "name": "助手 + 测试",
      "sessions": [ { "agent": "claude", "title": "助手" }, { "agent": "shell", "title": "测试" } ],
      "split": true }
  ]
}
```

`sessions` 有 1–4 项。`agent` 是内置助手标识（`claude`、`codex`、`gemini`、`grok`、`shell`），或同一个插件贡献的助手的 `id`。`split` 为真时前两个会话并排显示。模板只创建会话，不向会话里输入任何内容。

## 4. 可执行插件

```json
{
  "main": "main.js",
  "panels": [ { "id": "board", "title": "看板", "entry": "panel.html" } ],
  "permissions": [ "sessions:read", "notifications" ],
  "contributes": { "commands": [ { "id": "refresh", "title": "看板：刷新" } ] }
}
```

### 代码在哪里运行

- `main` 运行在属于该插件的隐藏沙箱窗口里：没有 Node.js，使用独立且不落盘的会话，所有浏览器权限请求一律拒绝，禁止弹窗和导航。页面带有内容安全策略，只允许加载插件自己文件里的脚本和样式，所以脚本必须是单独的文件。
- 这个窗口通向外面的唯一途径是全局对象 `agentterm`。所有接口返回 Promise。AgentTerm 按调用来自哪个窗口判断是哪个插件，再按用户已授予的权限决定是否执行。
- 每个面板是工作面板里的一个标签页，内容放在只允许脚本的沙箱框架里。面板里没有 `agentterm` 对象，它和自己的宿主之间用 `postMessage` 传递可结构化克隆的数据，单条不超过 256 KiB，由主窗口原样转发。
- 面板加载完成时和界面颜色变化时，面板会收到 `{ agentterm: "theme", colors: { bg, side, panel, tile, line, muted, ink, accent, red, green } }`，是当前界面使用的十个颜色（十六进制字符串，取不到的键不出现）。带 `agentterm` 属性的消息来自应用，其余来自你自己的宿主。
- 要让宿主响应一次点击，用 `window.parent.postMessage(data, { targetOrigin: "*", includeUserActivation: true })` 发消息。浏览器会告诉 AgentTerm 用户是否刚操作过面板，脚本无法伪造。下面的「导航」只在这样的消息之后，或用户选了插件的命令之后才生效。
- 宿主崩溃、单次调用阻塞超过 10 秒，或 5 分钟内重启 3 次后，插件会被停用。
- 没有任何接口能启动进程、读写会话所属项目目录之外的文件、访问其他插件的数据，或拿到凭证。

### 接口与权限

| 权限 | 接口 | 说明 |
| --- | --- | --- |
| 无需权限 | `agentterm.plugin`（`id`、`version`）、`agentterm.storage.get/set/delete/keys`、`agentterm.panel.post(panelId, data)`、`agentterm.panel.onMessage(cb)`、`agentterm.commands.register(id, handler)` | 存储每个插件上限 1 MiB。命令须在 `contributes.commands` 里声明标题 |
| `sessions:read` | `agentterm.sessions.list()`、`agentterm.sessions.onChange(cb)` | 每个会话：`id`、`title`、`agent`、`status`、`project`（显示名）、`branch`（当前 Git 分支，未知时为 `""`）、`worktree`（布尔值）、`since`（进入当前状态的毫秒时间）、`created`（毫秒）、`cwd`（终端所在目录相对项目的路径，在项目根或未知时为 `""`）。不含终端内容和完整路径 |
| `terminal:read` | `agentterm.terminal.onOutput(sessionId, cb)`、`agentterm.terminal.tail(sessionId, lines)` | 能看到终端里的全部输出，可能含密钥。确认框里单独高亮 |
| `terminal:write` | `agentterm.terminal.send(sessionId, text)`，以及 `terminal.fill` | 向会话输入文字，等同于用户键入，可执行任意命令。高亮 |
| `terminal:fill` | `agentterm.terminal.fill(sessionId, text)` | 把文字以粘贴方式填进提示符，绝不提交，由用户检查后自己按回车。只在用户刚操作过本插件之后生效。比 `terminal:write` 弱 |
| `navigate` | `agentterm.sessions.focus(sessionId)`、`agentterm.editor.open(sessionId, path, { line, column })` | 切换到某个会话，或在编辑器里打开其项目内的文件。只在用户刚操作过本插件之后生效 |
| `workspace:read` | `agentterm.workspace.list(sessionId, dir)`、`agentterm.workspace.read(sessionId, path)` | 仅限该会话所属项目目录之内 |
| `workspace:write` | `agentterm.workspace.write(sessionId, path, text)` | 同上。高亮 |
| `git:read` | `agentterm.git.status(sessionId)`、`agentterm.git.diff(sessionId, path)` | 只读 |
| `notifications` | `agentterm.notify(title, body, sessionId?)` | 每个插件每分钟最多 6 条。带 `sessionId`（还需要 `sessions:read`）时，用户点击通知会把窗口带到前台并切到那个会话 |
| `network:<主机>` | 宿主里的 `fetch` 可访问该主机，仅 `https` | 主机名完整写出，不支持通配符，最多 8 个。高亮 |

权限在安装确认框里一次授予。之后的版本新增权限时，更新时需要重新确认。没有对应权限的调用会被拒绝。

**导航。** `sessions.focus` 和 `editor.open` 只在用户刚操作过本插件之后的 2 秒内生效一次：面板在点击或按键之后用 `includeUserActivation: true` 发来的消息，或用户在搜索面板里选了插件的命令。另外每 10 秒最多 5 次。不满足时调用被拒绝，所以后台运行的插件无法自己切换界面。

用户的一次操作换来一次动作：一次导航，或者（对只有 `terminal:fill` 的插件）一次 `terminal.fill`，不是各一次。请在收到消息或命令的处理函数里立刻去做。凭据用掉之后的 2 秒内，面板再报告的用户操作不算数。原因是浏览器在一次点击之后约 5 秒内都认为「刚操作过」，这期间面板发出的每条消息都会再说一遍，而 AgentTerm 分辨不出两条消息是否出自同一次点击。所以不停发消息的面板从一次点击里最多能换来三次动作（大约在点击后第 0、2、4 秒）。不要依赖这一点：按一次点击一次动作来设计。在搜索面板里选中的命令不受这 2 秒间隔的限制，恰好换来一次动作。

导航不会把窗口带到前台，有对话框打开时被忽略。`path` 是项目内的相对路径，规则与 `workspace.read` 相同（不能是绝对路径，不能含 `..`、反斜杠或 `.git`），并且不能含控制字符和改变文字方向的控制字符，因为文件打不开时这个路径会显示给用户；`line`、`column` 从 1 开始。`editor.open` 在请求被接受时返回 `true`，与文件是否存在无关：打不开时只提示用户。

**填入。** `terminal.fill` 接受 1–4000 个字符。AgentTerm 把制表符和换行以外的控制字符全部换成空格，去掉末尾的换行，再作为一次括号粘贴送入终端，所以它按不了回车，也发不出转义序列。会话没有运行、正在等待审批（状态为 `approval`：一个按键就可能是回答），或终端里的程序没有开启括号粘贴（此时换行会提交）时，调用被拒绝。窗口还没有显示过的会话按未开启处理。

只有 `terminal:fill`、没有 `terminal:write` 的插件，只能在用户刚操作过它之后填入，规则与导航相同，并与导航共用同一份凭据；否则调用被拒绝，错误信息为「只能在用户刚操作过本插件的面板或命令之后填入文字。」。这样文字在用户要它的时候出现，而不是在用户正打字的时候。参数不合法的调用不消耗凭据；参数合法但因上面的原因被拒绝的调用会消耗。有 `terminal:write` 的插件本来就能键入任何内容，所以它的 `terminal.fill` 不需要用户操作。

只申请用得到的权限，并在 README 里写清每项权限的用途。[面板示例](../examples/panel-example/)是一个完整的可执行插件，约 100 行。

## 5. 校验与打包

需要 Node.js 22 或更高版本，没有依赖：

```sh
node tools/validate.mjs plugin
node tools/pack.mjs plugin dist
```

`validate.mjs` 按上面的每条规则检查清单，并检查 `main` 和 `panels` 指向的文件存在、没有符号链接、大小不超限。问题按「字段: 原因」逐条输出。通过后会打印安装确认框将显示的内容：贡献、会启动的命令、权限。

`pack.mjs` 先校验，再生成 `dist/agentterm-plugin.tgz` 和 `dist/agentterm-plugin.tgz.sha256`。它不打包 `.git`、`.github`、`node_modules` 和点文件。在同一个 Node.js 版本下结果可复现：条目按路径排序，不带时间和属主。

| 限制 | 数值 |
| --- | --- |
| 压缩包 | 20 MiB |
| 解压后 | 64 MiB |
| 文件和目录数 | 2000 |
| 单个文件 | 16 MiB |

请用 `pack.mjs`，不要用系统的 `tar`。AgentTerm 只接受普通文件和目录，压缩包里出现其他类型的条目会被拒绝。

发布前想试用，可以在 AgentTerm 的「插件」面板里进入「按地址安装」，点「从本机目录加载…」，选中 `plugin` 目录。AgentTerm 会校验清单、请你确认，然后复制这个目录；每次修改后重新加载一次。

## 6. 发布

提交之后，按清单里的版本打标签并推送：

```sh
git tag v1.2.0
git push origin v1.2.0
```

模板里的发布工作流会校验，确认标签是 `v<版本>`、`id` 是当前仓库，打包，为包生成构建来源证明，然后创建 Release 并附上两个文件。AgentTerm 目前不校验来源证明；任何人可以用 `gh attestation verify agentterm-plugin.tgz --repo <所有者>/<仓库>` 自行核对。

这时插件就可以按地址安装：在「插件」标签页里选「按地址安装」，输入仓库地址。AgentTerm 下载最新 Release，校验 SHA-256、包的各项规则、`id` 与仓库一致、版本和 `engines`，然后显示确认框。

带后缀的版本（`1.2.0-beta.1`）会成为 GitHub 的预发布。「最新 Release」不含预发布，所以它们装不了，也不会进索引。

## 7. 申请收录

向[索引仓库](https://github.com/AgentTerm/agentterm-plugins)提交合并请求，新增 `plugins/<所有者>__<仓库>.json`：

```json
{ "id": "octo/agentterm-kotlin", "repository": "https://github.com/octo/agentterm-kotlin", "tier": "listed" }
```

「Review submission」检查会读取最新 Release，并在结果页列出贡献、命令和权限。之后由维护者审核，标准写在索引仓库的 README 里。不支持私有仓库。

## 8. 更新

提高 `version`，打标签，推送。索引在一小时内更新到新版本。用户在「插件」标签页里更新；AgentTerm 不在后台检查或更新。更新成功后旧版本的目录会被删除。卸载会删除插件的文件、记录和它存储的数据。

## 9. 常见错误

| 错误 | 改法 |
| --- | --- |
| `id` 还是模板的 | 改成你的仓库 `<所有者>/<仓库>` |
| `"version": "v1.0.0"` | 写 `1.0.0`，只有标签带 `v` |
| 标签与清单版本不一致 | 先改清单版本并提交，再打标签。推送过的标签不能重复使用 |
| `commands` 里写了路径 | 只写可执行文件名 |
| 多了 `$schema`、`keywords` 等字段 | 删掉，未知字段会被拒绝 |
| 片段的 `command` 里有换行 | 多行内容写在 `text` 里，`command` 只能一行 |
| `{{name}}` 没有在 `params` 里声明 | 声明它，或删掉占位符 |
| 浅色主题、颜色名或 `rgb()` | 只支持深色和十六进制颜色 |
| 没有 `main` 却写了 `panels` 或 `permissions` | 它们只属于可执行插件 |
| 面板里写了内联 `<script>` | 把脚本放进单独的文件 |
| 在面板里调用 `agentterm` | 用 `postMessage` 让宿主代办 |
| `network:*.example.com` 或 `network:https://…` | 只写完整主机名 |
| 用 `tar` 打的包 | 用 `pack.mjs` |
| 手工创建的 Release，缺两个附件 | 推送标签，让工作流创建 |

更多报错和改法见模板里的 [`errors.md`](../template/.claude/skills/agentterm-plugin/reference/errors.md)。
