# AgentTerm 品牌文件

方案 A1。用法与规则见 [Docs/Brand.md](../Docs/Brand.md) 和 [AgentTerm-Brand-Guide.pdf](AgentTerm-Brand-Guide.pdf)。

## 快速选用

| 用途 | 文件 |
| --- | --- |
| macOS 应用打包 | `icons/AgentTerm.icns`（`package.json` 的 `build.mac.icon` 指向它） |
| Windows 应用打包 | `icons/AgentTerm.ico` |
| 菜单栏 | `icons/MenuBarTemplate.png` 及 `@2x`、`@3x`，作为模板图使用 |
| 透明底图形标 | `identity/Mark-on-dark.svg` |
| 深色底横排 | `identity/Horizontal-on-dark.svg` |
| 浅色底文档 | `identity/Horizontal-on-light.svg` |
| 网站图标 | `icons/favicon.svg`、`icons/favicon.ico`、`icons/apple-touch-icon.png` |
| 各尺寸圆角图标 | `icons/png/AgentTerm-16.png` 至 `AgentTerm-1024.png`，无外边距 |
| 头像和分享图 | `media/Avatar.png`、`media/Social-Card.png` |

## 目录

| 目录 | 内容 |
| --- | --- |
| `identity/` | 图形标 `Mark`、精简版 `Micro`（16 网格）、横排 `Horizontal`、竖排 `Stacked`、字标 `Wordmark`。后缀 `on-dark` 用于深底，`on-light` 用于浅底，`black` 和 `white` 用于单色场景 |
| `icons/` | 应用图标（`AgentTerm.svg` 带透明边距，`AgentTerm-square.svg` 为方形无圆角母版）、icns、ico、网站图标、菜单栏模板图 |
| `states/` | 六种状态表情和双语示例文案 `copy.json`。应用界面尚未接入 |
| `media/` | 分享图（1200 × 630）、横幅（1600 × 800）、无字夜景插画 `Mint-Night.png`、欢迎页、头像、纹样、总览图 |
| `developer/` | 色板：`palette.json` 和 CSS 自定义属性 `AgentTerm.css` |
| `explorations/` | 设计过程的草稿，不是可用的标志 |

## 注意

- 字标是矢量路径，缩放时描边等比缩放。版面上的普通文字用系统字体，不附带字体文件。
- 应用内的标志直接内联了同一条路径（`Web/app.js` 的 `markArt` 和 `markMicro`，`renderer/main.tsx`）。图形有变动时三处一起改。
- 官网用到的文件复制在 `site/assets/brand/`，这里更新后要重新复制。
- 品牌名和图形未做商标检索。
