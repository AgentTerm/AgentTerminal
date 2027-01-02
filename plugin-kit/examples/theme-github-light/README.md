# GitHub Light theme

An AgentTerm plugin with one light theme, GitHub Light, for the interface, the terminal and the editor. No plugin code runs and it asks for no permissions. It needs AgentTerm 0.4.0 or later, the first version with light themes.

The colours come from the GitHub Light theme for VS Code (https://github.com/primer/github-vscode-theme, MIT licence). This plugin is an independent adaptation for AgentTerm and is not affiliated with or endorsed by GitHub or the authors of that theme.

## Install

In AgentTerm open **插件 → 浏览**, choose **GitHub Light theme** and install it. Then pick **GitHub Light** under **插件 → 主题**, or search for "主题" in the command palette.

## Palette

| Role | Key | Colour |
| --- | --- | --- |
| Window background | `bg` | `#ffffff` |
| Sidebar | `side` | `#f6f8fa` |
| Panels | `panel` | `#ffffff` |
| Tiles, menus | `tile` | `#f6f8fa` |
| Rules | `line` | `#d0d7de` |
| Secondary text | `muted` | `#57606a` |
| Text | `ink` | `#1f2328` |
| Accent, focus | `accent` | `#0969da` |
| Errors | `red` | `#cf222e` |
| Success | `green` | `#1a7f37` |

Syntax colours follow GitHub Light: red keywords, dark blue strings, blue numbers, orange types, purple functions, plain variables. The terminal uses the theme's sixteen ANSI colours.

`appearance` is `light`, so AgentTerm also switches the colours it keeps for itself (warnings, diff backgrounds, shadows, scrollbars) to its light set.

## Contrast

WCAG 2 contrast ratios, computed from the sRGB values.

| Foreground | on `bg` and `panel` | on `side` and `tile` |
| --- | --- | --- |
| `ink` | 15.80 | 14.84 |
| `muted` | 6.39 | 6.00 |
| `accent` | 5.19 | 4.88 |
| `red` | 5.36 | 5.03 |
| `green` | 5.08 | 4.77 |

Terminal, on `#ffffff`: foreground `#1f2328` 15.80. Colours 0–7: 14.65, 5.36, 7.39, 12.42, 5.19, 5.05, 4.93, 4.55. Bright colours 8–15: 6.39, 7.87, 5.08, 9.64, 3.39, 3.24, 3.61, 3.04. Bright blue, magenta, cyan and white are below 4.5:1 in the original palette; AgentTerm darkens terminal text that falls below 4.5:1 on a light theme, so they stay readable as text.

Editor, on `#ffffff`: variable 14.65, string 12.81, number 7.59, type 7.39, keyword 5.36, function 5.05, comment 4.55.

## Develop

`plugin/` is what ships; `tools/` and `.github/workflows/` are the same as in the [plugin template](https://github.com/AgentTerm/agentterm-plugin-template).

```sh
node tools/validate.mjs plugin
node tools/pack.mjs plugin dist
```

A tag `v<version>` publishes a release. MIT licence.

中文：GitHub Light 配色的 AgentTerm 浅色主题插件，覆盖界面、终端和编辑器；不含代码，不申请权限，需要 AgentTerm 0.4.0 或更高版本。在「插件 → 浏览」里安装，然后在「插件 → 主题」里选择。配色来自 primer/github-vscode-theme（MIT 许可），本插件是独立移植，与 GitHub 及原作者无关联。
