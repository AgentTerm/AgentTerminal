# AgentTerm 官网

发布地址：<https://yinghuiwang.github.io/AgentTerminal/>

纯静态站点，手写 HTML 和 CSS，加一个做渐进增强的脚本。没有构建步骤，整个 `site/` 目录就是发布产物。页面不加载任何第三方资源，离线可用。

## 目录

| 路径 | 内容 |
| --- | --- |
| `index.html` | 英文页（默认） |
| `zh/index.html` | 简体中文页，内容与英文页对等 |
| `404.html` | 找不到页面时显示。样式和标志都内联，因为它会在任意层级的地址下被返回 |
| `assets/site.css` | 全部样式。色板、字体角色和动效时长来自 [`Docs/Brand.md`](../Docs/Brand.md) |
| `assets/site.js` | 复制按钮、截图放大、滚动渐入、小屏菜单的自动收起。关掉脚本页面仍然完整，小屏菜单用 `<details>` 实现，不依赖脚本 |
| `assets/brand/` | 从 [`brand/`](../brand/README.md) 复制来的标志、图标和分享图 |
| `assets/fonts/` | Space Grotesk、Inter、JetBrains Mono 的拉丁子集，以及各自的 OFL 许可文本 |
| `assets/shots/` | 产品截图 |
| `content/copy.md` | 中英对照的文案稿 |
| `robots.txt`、`sitemap.xml`、`.nojekyll` | 给搜索引擎和 GitHub Pages 用 |

## 本地预览

在仓库根目录运行：

```sh
python3 -m http.server -d site 4173
```

然后打开 <http://localhost:4173/>。直接双击 `index.html` 也能看。

线上部署在 `/AgentTerminal/` 子路径下。所有资源都用相对路径，所以改动后请确认没有写出以 `/` 开头的地址。要在本地模拟子路径：

```sh
mkdir -p /tmp/agentterm-site && ln -sfn "$PWD/site" /tmp/agentterm-site/AgentTerminal
python3 -m http.server -d /tmp/agentterm-site 4173
```

然后打开 <http://localhost:4173/AgentTerminal/>。

## 更新截图

每张截图有三个文件：原图 `名称.png`（2880×1800，只在点击放大时加载）、页面里显示的 `名称-1600.webp`，以及给不支持 WebP 的浏览器回退用的 `名称-1600.png`（都是 1600×1000）。页面用 `<picture>` 引用后两个。截图的来源和内容说明见 [`assets/shots/README.md`](assets/shots/README.md)。

| 名称 | 用在 |
| --- | --- |
| `hero` | 首屏 |
| `editor`、`review`、`git-history` | 首屏下方的三张小图，也用在 04 和 05 |
| `session-menu` | 02 关掉窗口，会话还在 |
| `states`、`states-legend` | 03 看出哪个会话在等你 |
| `editor`、`language-server`、`language-dialog` | 04 编辑器和三层高亮 |
| `review`、`git-history`、`git-branches` | 05 审阅与 Git |
| `checkpoints` | 06 检查点 |
| `blocks` | 07 命令分块 |

01 和 08 的配图是页面里手写的 SVG 示意图，不是截图。`sidebar.png` 目前没有用到。

替换文件时保持文件名和 16:10 的比例，页面不需要改。比例变了的话，同时改两个页面里对应 `<img>` 的 `width` 和 `height`。截图内容变了要同步改 `alt`。

内容集中在画面中央的对话框截图（`states`、`checkpoints`、`language-dialog`）带有 `shot--dialog` 类，显示时放大到 1.5 倍，四周被裁掉。新增这类截图时加上这个类。

截图里的助手面板输出来自演示脚本。首屏图片下方有一行说明，换图后如果这一点变了，要同步改这行字。

截图里不要出现真实用户名、主机名、本机路径或密钥，见品牌规范第 8 节。

## 更新文案

1. 先改 `content/copy.md`。
2. 把改动同步到 `index.html` 和 `zh/index.html`。两个页面结构相同，逐段对应。
3. 页面上的每一句都要和 [`README.md`](../README.md)、[`README.zh-CN.md`](../README.zh-CN.md) 一致。尚未验证的部分照实写在「当前状态」一节。

目前没有经过签名和公证的发行包，页面上不要出现下载按钮。语气和用词见品牌规范第 4 节。

## 更新品牌文件和字体

- 标志或图标变了：把 `brand/` 里的对应文件重新复制到 `assets/brand/`。
- 字体文件取自 npm 的 `@fontsource/space-grotesk`、`@fontsource/inter`、`@fontsource/jetbrains-mono` 包里的 `files/*-latin-<字重>-normal.woff2`。新增字重时在 `assets/site.css` 顶部补一条 `@font-face`。中文使用系统字体，不随站点分发。

## 部署

[`.github/workflows/pages.yml`](../.github/workflows/pages.yml) 在 `main` 分支的 `site/**` 有变更时发布，也可以在 Actions 页面手动触发。它把 `site/` 原样上传为 Pages 产物。

首次使用前，需要在仓库的 Settings → Pages 里把 Source 设为 GitHub Actions。
