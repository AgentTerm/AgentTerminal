# One Dark theme

An AgentTerm plugin with one dark theme, One Dark, for the interface, the terminal and the editor. No plugin code runs and it asks for no permissions.

The colours come from Atom's One Dark and the One Dark Pro theme for VS Code (https://github.com/Binaryify/OneDark-Pro, MIT licence). This plugin is an independent adaptation for AgentTerm and is not affiliated with or endorsed by the authors of that theme.

## Install

In AgentTerm open **插件 → 浏览**, choose **One Dark theme** and install it. Then pick **One Dark** under **插件 → 主题**, or search for "主题" in the command palette.

## Palette

| Role | Key | Colour |
| --- | --- | --- |
| Window background | `bg` | `#282c34` |
| Sidebar | `side` | `#21252b` |
| Panels | `panel` | `#23272e` |
| Tiles, hover | `tile` | `#2c313a` |
| Rules | `line` | `#3e4451` |
| Secondary text | `muted` | `#9da5b4` |
| Text | `ink` | `#d7dae0` |
| Accent, focus | `accent` | `#61afef` |
| Errors | `red` | `#e06c75` |
| Success | `green` | `#98c379` |

Syntax colours follow One Dark Pro: purple keywords, green strings, orange numbers, yellow types, blue functions, red variables. Comments use the lighter grey of recent One Dark Pro releases (`#7f848e`) instead of the original `#5c6370`, which is hard to read on this background. The bright terminal colours are lightened versions of the normal ones.

## Contrast

WCAG 2 contrast ratios, computed from the sRGB values.

| Foreground | on `bg` | on `side` | on `panel` | on `tile` |
| --- | --- | --- | --- | --- |
| `ink` | 10.00 | 10.99 | 10.70 | 9.33 |
| `muted` | 5.65 | 6.21 | 6.05 | 5.27 |
| `accent` | 5.92 | 6.51 | 6.34 | 5.53 |
| `red` | 4.38 | 4.82 | 4.69 | 4.09 |
| `green` | 6.94 | 7.64 | 7.43 | 6.48 |

Terminal, on `#282c34`: foreground `#abb2bf` 6.57. Normal colours 1–7: 4.38, 6.94, 8.10, 5.92, 4.75, 5.91, 10.00. Bright colours 9–15: 5.58, 8.66, 9.51, 7.32, 6.01, 7.82, 14.00. Bright black (`#7f848e`, used for dim text) 3.73. Black (`#3f4451`) is a background colour.

Editor, on `#282c34`: variable 4.38, string 6.94, type 8.10, number 5.68, function 5.92, keyword 4.75, comment 3.73.

Some of the original palette's colours are below the 4.5:1 usually asked of body text; they are kept because they are what makes the theme recognisable. The values above say where.

## Develop

`plugin/` is what ships; `tools/` and `.github/workflows/` are the same as in the [plugin template](https://github.com/AgentTerm/agentterm-plugin-template).

```sh
node tools/validate.mjs plugin
node tools/pack.mjs plugin dist
```

A tag `v<version>` publishes a release. MIT licence.

中文：One Dark 配色的 AgentTerm 主题插件，覆盖界面、终端和编辑器；不含代码，不申请权限。在「插件 → 浏览」里安装，然后在「插件 → 主题」里选择。配色来自 One Dark（MIT 许可），本插件是独立移植，与原作者无关联。
