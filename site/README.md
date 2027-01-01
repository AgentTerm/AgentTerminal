# AgentTerm 官网

发布地址：<https://agentterm.github.io/AgentTerminal/>

纯静态站点，手写 HTML 和 CSS，加一个做渐进增强的脚本。没有构建步骤，整个 `site/` 目录就是发布产物。页面不加载任何第三方资源，离线可用。

## 目录

| 路径 | 内容 |
| --- | --- |
| `index.html` | 英文页（默认） |
| `zh/index.html` | 简体中文页，内容与英文页对等 |
| `plugins/index.html`、`zh/plugins/index.html` | 插件页（英文、中文）。内容以 [`Docs/Plugins.md`](../Docs/Plugins.md) 为准；插件功能发布前，页面上要写明 0.2 还不能安装插件 |
| `404.html` | 找不到页面时显示。样式、图标和标志都内联，因为它会在任意层级的地址下被返回 |
| `assets/site.css` | 全部样式。色板和字体栈来自品牌规范 A1（[`brand/AgentTerm-Brand-Guide.pdf`](../brand/AgentTerm-Brand-Guide.pdf)、[`brand/developer/AgentTerm.css`](../brand/developer/AgentTerm.css)）。只用系统字体，不分发字体文件 |
| `assets/site.js` | 复制按钮、截图放大、滚动渐入、小屏菜单的自动收起。关掉脚本页面仍然完整，小屏菜单用 `<details>` 实现，不依赖脚本 |
| `assets/plugins.js` | 只有插件页加载。读取插件索引并渲染列表；没有脚本或取不到索引时，页面显示说明和指向索引仓库的链接 |
| `assets/brand/` | 从 [`brand/`](../brand/README.md) 复制或导出的标志、图标、分享图和首屏插画，对应关系见「更新品牌文件」 |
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
| `hero` | 首屏插画下方的主图 |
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

截图里不要出现真实用户名、主机名、本机路径或密钥，见 [`Docs/Brand.md`](../Docs/Brand.md) 第 8 节。

## 更新文案

1. 先改 `content/copy.md`。
2. 把改动同步到 `index.html` 和 `zh/index.html`。两个页面结构相同，逐段对应。
3. 页面上的每一句都要和 [`README.md`](../README.md)、[`README.zh-CN.md`](../README.zh-CN.md) 一致。尚未验证的部分照实写在「当前状态」一节。

目前没有经过签名和公证的发行包，页面上不要出现下载按钮。语气和用词见 [`Docs/Brand.md`](../Docs/Brand.md) 第 6 节。

## 更新品牌文件

站点必须自包含，页面只引用 `assets/brand/` 里的副本，不引用 `site/` 之外的路径。文件名一律小写。标志或插画变了，按下表重新复制或导出：

| `assets/brand/` 里的文件 | 来源 | 用在 |
| --- | --- | --- |
| `favicon.svg`、`favicon.ico`、`apple-touch-icon.png` | `brand/icons/` 同名文件 | 两个页面的 `<head>`。`404.html` 把 `favicon.svg` 内联成了 data URI，图标变了要一起改 |
| `logo-horizontal-on-dark.svg` | `brand/identity/Horizontal-on-dark.svg` | 页眉、页脚 |
| `mark-micro.svg` | `brand/identity/Micro.svg` | 宽度不超过 520px 时的页眉，这时放不下横排标志，按规范只用图形，显示为 32px |
| `wordmark-on-dark.svg` | `brand/identity/Wordmark-on-dark.svg` | 首屏夜空里的字标 |
| （内联在 `404.html` 里） | `brand/identity/Mark-on-dark.svg` 的路径 | `404.html` 的标志 |
| `pattern.svg` | `brand/media/Pattern.svg` | 页面末尾那块面板的底纹 |
| `social-card.png` | `brand/media/Social-Card.png`（1200×630） | `og:image`、`twitter:image`。尺寸变了要同步改两个页面里的 `og:image:width` 和 `og:image:height` |
| `mint-night-1774.webp`、`mint-night-960.webp`、`mint-night-1600.png` | 由 `brand/media/Mint-Night.png` 导出 | 首屏插画。WebP 给页面用，PNG 给不支持 WebP 的浏览器回退 |

首屏插画的导出命令（在仓库根目录运行，需要 ImageMagick）：

```sh
magick brand/media/Mint-Night.png -strip -quality 88 -define webp:method=6 site/assets/brand/mint-night-1774.webp
magick brand/media/Mint-Night.png -strip -resize 960x -quality 84 -define webp:method=6 site/assets/brand/mint-night-960.webp
magick brand/media/Mint-Night.png -resize 1600x -dither None -colors 96 -strip -define png:compression-level=9 site/assets/brand/mint-night-1600.png
```

使用标志时遵守规范：不拉伸，不加描边或发光，薄荷绿只用在深色底上，字标只用矢量文件，不用字体重新拼写。插画是像素图，样式里用 `image-rendering: pixelated` 保持直角。首屏文案叠在插画左上方的夜空里，改文案长度后要在各个宽度下确认文字没有压到角色。`brand/states/` 里的状态表情只用于应用内，不放到官网上。

字体只用系统字体栈（`-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif` 和 `"SFMono-Regular", Menlo, Consolas, monospace`），站点不分发也不加载任何字体文件。

## 部署

[`.github/workflows/pages.yml`](../.github/workflows/pages.yml) 在 `main` 分支的 `site/**` 有变更时发布，也可以在 Actions 页面手动触发。它把 `site/` 原样上传为 Pages 产物。

首次使用前，需要在仓库的 Settings → Pages 里把 Source 设为 GitHub Actions。

## 插件页与索引地址

插件页的列表读取插件索引 `index.json`。地址写在两个插件页的 `data-index` 属性里，是**相对于站点根目录**的路径，目前是 `../agentterm-plugins/index.json`，也就是同一个 GitHub Pages 域名下索引仓库的站点。

- 站点不加载第三方资源，所以 `assets/plugins.js` 只接受与本站同源的地址，不同源时不发请求，页面保留说明文字。
- 站点和索引仓库不在同一个账号或组织下时，这个地址取不到，页面显示的就是说明文字和指向索引仓库的链接。迁入组织后需要确认两者同源，或者改成把 `index.json` 同步进 `site/`。
- 索引里的文字一律当作不可信数据，用 `textContent` 写入；链接只接受 `https://github.com/` 开头的地址。
- 页面里指向模板仓库和索引仓库的链接用了占位符 `AgentTerm`，组织名确定后替换，见 [`plugin-kit/README.md`](../plugin-kit/README.md)。
