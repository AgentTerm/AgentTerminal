# AgentTerm 品牌文件

用法与规则见 [Docs/Brand.md](../Docs/Brand.md)。SVG 是源文件，PNG 和 icns 由 `render.sh` 生成。

## 标志

| 文件 | 用途 |
| --- | --- |
| `logo-mark.svg` | 图形标，彩色，用于深色背景（默认） |
| `logo-mark-on-light.svg` | 图形标，彩色，用于浅色背景（深色窗格加薄荷绿字符） |
| `logo-mark-mono-light.svg` | 图形标，单色，用于浅色背景（图形为深色 `#111215`，字符镂空） |
| `logo-mark-mono-dark.svg` | 图形标，单色，用于深色背景（图形为白色，字符镂空） |
| `logo-wordmark.svg` | 字标「AgentTerm」，用于深色背景 |
| `logo-wordmark-on-light.svg` | 字标，用于浅色背景 |
| `logo-horizontal.svg` | 图形标加字标的横排组合，用于深色背景 |
| `logo-horizontal-on-light.svg` | 横排组合，用于浅色背景 |

## 图标

| 文件 | 用途 |
| --- | --- |
| `app-icon.svg` | 应用图标源文件，1024 画布，824 圆角方形居中 |
| `app-icon-1024.png` | 应用图标位图，1024×1024，透明背景 |
| `icon.icns` | macOS 应用图标，`package.json` 的 `build.mac.icon` 指向它 |
| `favicon.svg` | 网站图标，随系统深浅色切换配色 |
| `favicon-static.svg` | `favicon-32.png` 的源文件，固定为薄荷绿配色 |
| `favicon-32.png` | 网站图标位图，32×32，供不支持 SVG 图标的浏览器使用 |
| `apple-touch-icon.svg` | `apple-touch-icon.png` 的源文件，满版深色底 |
| `apple-touch-icon.png` | iOS 主屏幕图标，180×180，不透明 |

## 分享图

| 文件 | 用途 |
| --- | --- |
| `social-card.svg` | 社交分享图源文件，文字已转成路径 |
| `social-card.png` | 社交分享图，1280×640，用于 GitHub 仓库预览和 `og:image` |

## 其他

| 文件 | 用途 |
| --- | --- |
| `render.sh` | 从 SVG 重新生成全部 PNG 和 `icon.icns`，需要 `rsvg-convert`，生成 icns 还需要 macOS 的 `iconutil` |
| `explorations/` | 设计过程中的三个图形标方向，仅作记录，不要使用 |

字标和分享图里的字形来自 Space Grotesk 与 JetBrains Mono，均为 SIL Open Font License 1.1。
