# Dracula theme

An AgentTerm plugin with one dark theme, Dracula, for the interface, the terminal and the editor. No plugin code runs and it asks for no permissions.

The colours come from the Dracula theme (https://github.com/dracula/dracula-theme, MIT licence). This plugin is an independent adaptation for AgentTerm and is not affiliated with or endorsed by the authors of that theme.

## Install

In AgentTerm open **插件 → 浏览**, choose **Dracula theme** and install it. Then pick **Dracula** under **插件 → 主题**, or search for "主题" in the command palette.

## Palette

| Role | Key | Colour |
| --- | --- | --- |
| Window background | `bg` | `#282a36` |
| Sidebar | `side` | `#21222c` |
| Panels | `panel` | `#242530` |
| Tiles, hover | `tile` | `#343746` |
| Rules | `line` | `#44475a` |
| Secondary text | `muted` | `#a7abbe` |
| Text | `ink` | `#f8f8f2` |
| Accent, focus | `accent` | `#bd93f9` |
| Errors | `red` | `#ff5555` |
| Success | `green` | `#50fa7b` |

Syntax colours follow the Dracula specification: pink keywords, yellow strings, purple numbers, cyan types, green functions. Comments keep Dracula's own `#6272a4`, which is deliberately quiet. Secondary interface text uses a lighter blue-grey (`#a7abbe`) than the comment colour, so that labels stay readable.

## Contrast

WCAG 2 contrast ratios, computed from the sRGB values.

| Foreground | on `bg` | on `side` | on `panel` | on `tile` |
| --- | --- | --- | --- | --- |
| `ink` | 13.36 | 14.81 | 14.25 | 11.06 |
| `muted` | 6.25 | 6.93 | 6.66 | 5.17 |
| `accent` | 5.90 | 6.55 | 6.30 | 4.89 |
| `red` | 4.53 | 5.03 | 4.83 | 3.75 |
| `green` | 10.38 | 11.51 | 11.07 | 8.59 |

Terminal, on `#282a36`: foreground `#f8f8f2` 13.36. Normal colours 1–7: 4.53, 10.38, 12.74, 5.90, 5.97, 10.29, 13.36. Bright colours 9–15: 5.23, 11.08, 13.63, 7.60, 7.07, 12.43, 14.24. Bright black (`#6272a4`, used for dim text) 3.03. Black (`#21222c`) is a background colour.

Editor, on `#282a36`: variable 13.36, string 12.74, type 10.29, number 5.90, function 10.38, keyword 5.97, comment 3.03.

Some of the original palette's colours are below the 4.5:1 usually asked of body text; they are kept because they are what makes the theme recognisable. The values above say where.

## Develop

`plugin/` is what ships; `tools/` and `.github/workflows/` are the same as in the [plugin template](https://github.com/AgentTerm/agentterm-plugin-template).

```sh
node tools/validate.mjs plugin
node tools/pack.mjs plugin dist
```

A tag `v<version>` publishes a release. MIT licence.

中文：Dracula 配色的 AgentTerm 主题插件，覆盖界面、终端和编辑器；不含代码，不申请权限。在「插件 → 浏览」里安装，然后在「插件 → 主题」里选择。配色来自 Dracula（MIT 许可），本插件是独立移植，与原作者无关联。
