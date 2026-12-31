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
| `assets/site.js` | 复制按钮、截图放大、滚动渐入。关掉脚本页面仍然完整 |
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

每张截图有两个文件：原图 `名称.png`（2880×1800，点击放大时加载）和页面里显示的压缩版 `名称-1600.png`（1600×1000）。

| 名称 | 用在 |
| --- | --- |
| `hero` | 首屏 |
| `session-menu` | 02 退出后会话继续运行 |
| `states` | 03 看出哪个会话在等你 |
| `editor`、`language-server` | 04 编辑器与高亮 |
| `review`、`git-history`、`git-branches` | 05 审阅与 Git |
| `checkpoints` | 06 检查点 |
| `blocks` | 07 命令分块 |

替换文件时保持文件名和 16:10 的比例，页面不需要改。比例变了的话，同时改两个页面里对应 `<img>` 的 `width` 和 `height`。截图内容变了要同步改 `alt`。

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
