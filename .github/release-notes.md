Preview build. The installers are **not signed or notarized**, so each system asks you to confirm before the first launch.

| System | File |
| --- | --- |
| macOS, Apple Silicon | `AgentTerm-mac-arm64.dmg` |
| macOS, Intel | `AgentTerm-mac-x64.dmg` |
| Windows 10/11, x64 | `AgentTerm-win-x64.exe` |
| Linux x64 | `AgentTerm-linux-x64.AppImage` or `AgentTerm-linux-x64.deb` |
| Linux arm64 | `AgentTerm-linux-arm64.AppImage` or `AgentTerm-linux-arm64.deb` |

**First launch**

- **macOS**: open the `.dmg` and drag AgentTerm to Applications. On first launch macOS blocks it; open System Settings → Privacy & Security and choose "Open Anyway". Or run `xattr -dr com.apple.quarantine /Applications/AgentTerm.app`.
- **Windows**: SmartScreen shows "Windows protected your PC". Choose "More info", then "Run anyway".
- **Linux**: `chmod +x AgentTerm-linux-*.AppImage` and run it (AppImage needs FUSE 2, `libfuse2` on Ubuntu), or `sudo apt install ./AgentTerm-linux-*.deb`.

**What was checked**

Every file was built on its own platform by the release workflow, which also starts a shell from the packed app, reconnects to it and stops it. The macOS Apple Silicon build is the one used day to day. The Windows and Linux builds have had no hands-on testing yet; please report what breaks.

Plugins (new in 0.3) were tested on macOS only: the five official examples install from the index, run and uninstall. The plugin host has not been run on Windows or Linux.

New in 0.4, also tried on macOS only: language service diagnostics, hover and go to definition; light themes; adding files and editor lines to an assistant's input; the panel layout that follows its width; and scrolling through all differences in one go.

`SHA256SUMS.txt` lists the checksum of each file.

---

预览版。安装包**没有签名和公证**，各系统首次打开时都会要求确认。

- **macOS**：打开 `.dmg`，把 AgentTerm 拖进「应用程序」。首次打开会被拦截，到「系统设置 → 隐私与安全性」里点「仍要打开」；或者运行 `xattr -dr com.apple.quarantine /Applications/AgentTerm.app`。
- **Windows**：SmartScreen 提示「Windows 已保护你的电脑」时，点「更多信息」，再点「仍要运行」。
- **Linux**：给 AppImage 加执行权限后运行（需要 FUSE 2，Ubuntu 上是 `libfuse2`），或 `sudo apt install ./AgentTerm-linux-*.deb`。

每个文件都由发布流程在对应平台上构建，并从打包后的应用里启动、重连、停止过一个 Shell。日常使用的是 macOS Apple Silicon 版；Windows 和 Linux 版还没有人工试用过，遇到问题请提 issue。

插件（0.3 新增）只在 macOS 上测试过：五个官方示例可以从索引安装、运行和卸载。插件宿主还没有在 Windows 和 Linux 上运行过。

0.4 新增的功能同样只在 macOS 上试过：语言服务的诊断、悬停和跳转到定义，浅色主题，把文件和选中的代码添加至聊天，随宽度变化的面板布局，以及所有文件差异的连续滚动。
