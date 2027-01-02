<h1><picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/identity/Horizontal-on-dark.svg">
  <img src="brand/identity/Horizontal-on-light.svg" alt="AgentTerm" height="44">
</picture></h1>

English · [简体中文](README.zh-CN.md) · [Website](https://agentterm.github.io/AgentTerminal/)

**An Electron terminal workspace for running coding agents side by side, reconnecting to live shells, and reviewing Git changes.**

Keep a coding agent open in one pane and run tests in another. Open the files it changed, send a line-specific question back to its prompt, then stage and commit only the files you reviewed.

**0.4 Electron preview** · React + TypeScript · Vite · xterm.js · node-pty · SQLite · [Apache-2.0](LICENSE)

The workspace UI is currently in Simplified Chinese. The steps below include the labels you'll see on screen. You can use the shell without signing in or installing an agent.

## Download

Version 0.3, a preview, comes as five installers. The [website](https://agentterm.github.io/AgentTerminal/#download) picks the one for your device.

| System | Installer |
| --- | --- |
| macOS, Apple Silicon | [AgentTerm-mac-arm64.dmg](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-mac-arm64.dmg) |
| macOS, Intel | [AgentTerm-mac-x64.dmg](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-mac-x64.dmg) |
| Windows 10/11, x64 | [AgentTerm-win-x64.exe](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-win-x64.exe) |
| Linux x64 | [AppImage](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-linux-x64.AppImage) · [.deb](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-linux-x64.deb) |
| Linux arm64 | [AppImage](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-linux-arm64.AppImage) · [.deb](https://github.com/AgentTerm/AgentTerminal/releases/latest/download/AgentTerm-linux-arm64.deb) |

The installers are **not signed or notarized**, so the first launch needs a manual confirmation:

- **macOS**: drag AgentTerm to Applications, then open System Settings → Privacy & Security and choose "Open Anyway", or run `xattr -dr com.apple.quarantine /Applications/AgentTerm.app`.
- **Windows**: when SmartScreen appears, choose "More info", then "Run anyway".
- **Linux**: the AppImage needs `chmod +x` and FUSE 2 (`libfuse2` on Ubuntu); install the .deb with `sudo apt install ./AgentTerm-linux-*.deb`.

Each installer is built on its own system by the [release workflow](.github/workflows/release.yml), which also starts a shell from the packed app, reconnects to it and stops it. The macOS Apple Silicon build is the one in daily use. The Windows and Linux builds have had no hands-on testing yet. There is no auto-update.

## Build from source

Use Node.js 24 (22.12.0 or later), npm and Git. On macOS, install the Xcode command line tools in case a native module needs to compile. `npm ci` installs exactly what `package-lock.json` records. The Electron runtime, about 120 MB, downloads on the first `npm start`.

```sh
git clone https://github.com/AgentTerm/AgentTerminal.git
cd AgentTerminal
npm ci
npm start
```

The initial test platform is Apple Silicon macOS. Windows and Linux are unverified. The Electron app has a separate profile. Open your projects again on first launch. Reconnect to or stop existing Swift sessions in the previous app.

## Try it in five minutes

1. **Open a repository.** Choose **打开本地项目**, select the root of a Git repository you trust, and confirm the path. A regular folder works for terminal and file operations.
2. **Start a shell.** Choose **Shell → 当前目录 → 启动会话**. Run `git status` and `export AT_DEMO=hello`. Press **⌘D** and choose **新建并排 Shell**. The panes share files and have separate shell environments.
3. **Edit a file.** Press **⇧⌘E** or **⌘P**, open UTF-8 text files up to 2 MiB in tabs, and save with **⌘S**. When another program changes a file, a tab without a draft updates in place. A tab with a draft shows a bar where you can compare side by side, keep the draft or reload.
4. **Review the diff.** Press **⇧⌘G**. The diffs of all changed files follow one another in a single view, so you can keep scrolling from one file into the next. Choose **暂存** in a file's header to stage it. Check the full list before confirming a local commit. It includes files staged outside AgentTerm. Committing does not push. Pushing is a separate step in the **Git** tab.
5. **Reconnect.** Quit with **⌘Q**, reopen AgentTerm and select the original session. Run `echo "$AT_DEMO"`. A live shell prints `hello`. If the process ended, selecting the session starts a new process.

To stop a session, right-click it or use its **⋯** button, then choose **停止并移除**. Closing a window or quitting the app leaves live sessions running.

## Work with coding agents

| Session | Local executable | Setup |
| --- | --- | --- |
| Shell | `/bin/zsh` | Included with macOS |
| Claude Code | `claude` | [Claude Code](https://code.claude.com/docs/en/overview) |
| Codex | `codex` | [Codex CLI](https://github.com/openai/codex) |
| Grok Build (formerly Cursor CLI) | `grok`, or `cursor-agent` if absent | [Grok Build](https://docs.grok.com/build/overview) |
| Gemini CLI | `gemini` | [Gemini CLI](https://github.com/google-gemini/gemini-cli) |

Install and sign in to each CLI separately. AgentTerm launches the executable directly. If a CLI is missing, check its location with `command -v` in your shell. Finder may provide a different PATH. AgentTerm also checks common Homebrew, npm, pnpm, nvm, Volta and Bun locations, and those of Go, Cargo, .NET, Deno, mise, asdf and similar tools.

- **Ask about a line.** In an agent session, use the comment button on a diff line. AgentTerm inserts the file path, line number and question into the terminal. Review the text before pressing Return.
- **Separate parallel changes.** Select **新 Worktree** when creating a session in a repository with at least one commit. This checks out the current HEAD in a separate directory with a detached HEAD. You can name a branch in the same dialog. When you remove the session, AgentTerm shows uncommitted items and commits that no branch or tag refers to. It offers to delete the worktree only when nothing would be lost, and never forces a removal. **管理工作树** in the ⌘K palette lists worktrees left by earlier sessions.
- **Stage part of a file.** Each hunk in the review panel has its own stage or unstage button. Unstaged hunks can also be discarded.
- **Move between files.** The file list follows your scrolling, and selecting a file jumps to it. With the diff focused, `]` and `[` (or ⌥↓ and ⌥↑) go to the next and previous file. The list sits beside the diff in a wide panel and above it in a narrow one, and can be put away. Up to 8,000 diff lines are shown per file.
- **Go back.** AgentTerm saves a checkpoint each time an agent starts a turn, and you can create one yourself. The review scope can switch to the changes since the last turn or since any checkpoint, and the checkpoint timeline restores files to a checkpoint. A new checkpoint is saved before every restore or discard. Checkpoints live under `refs/agentterm/checkpoints/` in the repository and never touch HEAD, the index or the working tree.
- **Know which session needs you.** Sessions that need you carry a text badge in the sidebar: 待审批 (approval), 未读 (unread), 有通知 (notification) or 异常 (failed). The toolbar counts them and opens a list sorted by how long each has waited. A system notification appears when a session you aren't looking at needs you. The table below lists every state. AgentTerm passes its hooks on the command line for that session only and does not edit `~/.claude` or your project. The CLI controls its own prompts, approvals, model choice, account and billing.

## Session states

| State | Meaning | Needs you |
| --- | --- | --- |
| 待审批 | The agent wants to run something and waits for you to approve or deny (Claude Code) | Yes |
| 已完成 · 未读 | The turn ended and you haven't looked. It may be done or may be asking you a question (Claude Code) | Yes |
| 有通知 | The terminal raised a notification, so open it and look (Codex, Grok Build, Gemini CLI) | Yes |
| 异常退出 | The agent process exited with an error code | Yes |
| 运行中 | Working (Claude Code) | No |
| 已完成 · 已读 / 空闲 | You have seen the last turn, or no prompt was sent yet (Claude Code) | No |
| 在线 | The process is running and accepts input. Busy or idle is unknown (Shell and the other agents) | No |
| 后台 / 已退出 / 未运行 | Running in the background without a view, ended, or not started | No |

Claude Code reports a question in plain text and a finished turn as the same event, so both show as 已完成 · 未读.

## Manage sessions and projects

Right-click a session or project in the sidebar, or use its **⋯** button.

- **Sessions**: rename, pin, duplicate, open in a split, stop the process but keep the session, archive, reveal the working directory in Finder, stop and remove.
- **Projects**: change the display name (the folder on disk keeps its name), pin, reorder, close all sessions, manage worktrees, remove from the list.
- **List**: filter by name, sort manually, by recent activity or by state, and drag to reorder when sorting manually.
- **Path bar**: every segment of the path in the status bar opens that folder in Finder. In a shell session the bar follows the shell's directory inside the project. Only an authorized project, its parent folders and its subfolders can be opened.

None of these actions delete files on disk.

## Editor and highlighting

The editor is Monaco, bundled for offline use. About 80 languages get syntax highlighting, chosen by extension or common file name such as Dockerfile, Makefile or `.zshrc`. TypeScript and JavaScript also get semantic highlighting, which tells parameters, locals, classes, interfaces, enums, properties and methods apart. C, C++, Objective-C, Swift, Go, Rust and Python get semantic highlighting, diagnostics, hover text and go to definition from a language server already installed on your machine: clangd, SourceKit-LSP, gopls, rust-analyzer and basedpyright. Each of the four is used when the server offers it, so a server that only reports diagnostics still works. AgentTerm neither downloads nor bundles them. A language server reads the project's build configuration and may run parts of it, so the feature is off by default. Turn it on per project with **启用语言服务** in the editor toolbar, and turn it off there at any time. Problems are underlined and counted in the editor's status bar; F8 or a click on the count goes to the next one. ⌘-click (Ctrl-click on Windows and Linux) or F12 goes to a definition. A definition in another file of the project opens that file; one outside the project directory, such as a standard library header, is named but not opened. Other languages have syntax highlighting only. Completion, formatting, rename and find references are not connected. Diff lines in the review panel use the same grammars. Markdown and SVG files can be previewed. Previews run no scripts and load nothing remote.

**File tree.** Folders that hold a single folder share one row (`src/main/java`). Arrow keys move up and down, right opens or steps in, left closes or steps out; Alt-clicking a folder opens or closes everything below it. The toolbar locates the open file, collapses everything and reads the folders again; coming back to the tree scrolls to the open file. The context menu opens, expands or collapses everything below, adds to the chat, copies the path and shows the entry in the file manager. Files with uncommitted changes, and the folders they are in, are marked.

**Panel width.** When the right panel is wide enough (about 640 px; double-click its left edge to switch between narrow and wide), the file tree and the editor sit side by side under one "文件" tab. A click or Space opens a file beside the tree and keeps the focus in the tree, so the arrow keys go on from there; Return moves to the editor. The divider can be dragged, and the leftmost button of the editor toolbar hides or shows the tree. In a narrow panel each has its own tab, and the same button goes back to the tree at the open file. Switching between the two layouts keeps unsaved changes, the cursor, the scroll position and the undo history.

**Add to chat.** Select some lines in the editor and choose "添加至聊天" from the context menu, or right-click a file or folder in the tree, or drag it onto an assistant session: a reference is put in that assistant's input (`@path`, or `@path#Lfrom-to` for selected lines). It is filled in and not submitted, and only goes to an assistant running in the same directory; with several, you choose. Whether an assistant CLI understands `@` references and line numbers is up to that CLI.

## Git

Open the **Git** tab in the inspector, or click the branch name in the status bar.

- **Branches**: list local branches, remote branches and tags. Create, switch, rename, delete and set upstream.
- **History**: commits with a graph, filtered by message, author or path. Open a commit for its files and diffs, laid out like the review panel. Create a branch from a commit, revert it, cherry-pick it or reset to it.
- **Commit**: multi-line messages, amend, and push after commit.
- **Sync**: fetch, pull and push with progress and cancel. Pull is fast-forward only by default and asks for rebase or merge when branches have diverged.

Deleting an unmerged branch, a hard reset and a force push each ask again, and the main process checks the confirmation. Force push only uses `--force-with-lease`. AgentTerm does not store, read or pass Git credentials. It relies on your credential helper and SSH agent. When Git needs an interactive login, the operation fails and tells you to run the command once in a terminal. Git hooks run as usual.

## Plugins

The Plugins button in the toolbar opens the plugin panel. A plugin can add assistants, language servers, themes, command snippets and session templates. Plugins with code run in a hidden, isolated window and can use only the permissions you accept in the install dialog.

- **Browse** reads the [plugin index](https://github.com/AgentTerm/agentterm-plugins). The panel asks before going online; the app never uses the network in the background.
- **Install by address** takes a GitHub repository and installs the package from its latest release. Such plugins have not been reviewed for the index and are marked as unlisted.
- **A plugin's page** opens when you click it: summary, permissions, the repository's README and download count, and a button to open it on GitHub.
- **The install dialog** lists the source, the permissions, and the commands that assistants and language servers will start. Those run with your user's permissions, so install only plugins you trust.
- **Writing one**: start from the [template repository](https://github.com/AgentTerm/agentterm-plugin-template); see the [authoring guide](plugin-kit/docs/authoring.md) and the [specification](Docs/Plugins.md).

The index currently lists five official examples, and the plugin format may still change.

## Command blocks

In shell sessions (zsh and bash), the output of each command is a block with a bar showing success, failure or running. Hover for the exit code and duration, and to copy the command, copy the output, rerun it or send it to an agent. Rerun and send only fill in the input. They never press Return. AgentTerm loads its integration scripts through environment variables and does not edit your shell configuration. Set `AGENTTERM_SHELL_INTEGRATION=0` before launch to turn it off.

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Open project / New session | ⌘O / ⌘N |
| Search sessions and commands / Find in terminal or editor | ⌘K / ⌘F |
| Quick open a file (accepts `path:line`) | ⌘P |
| Previous / next command block | ⌘↑ / ⌘↓ |
| Toggle sidebar / Inspector | ⌘B / ⌘J |
| Enter or leave split view | ⌘D |
| Browse files / Review Git changes | ⇧⌘E / ⇧⌘G |
| Save / Rename session | ⌘S / ⇧⌘R |
| Close window / Stop and remove session | ⌘W / ⇧⌘W |

## Data and permissions

Run only trusted projects. Terminals, Git hooks and agent processes run with your macOS user permissions and may access the network. The folder picker limits the workspace file interface. It does not sandbox commands.

AgentTerm stores project paths, session descriptors and layout in `~/Library/Application Support/AgentTerm Electron/workspace.sqlite`. Each session has a helper process that mirrors the terminal screen in memory. Reconnecting restores the current screen, terminal modes and up to 5,000 lines of scrollback while that process lives. Assistant state is kept in that process and is not written to disk. Rebooting ends the process. Shells and CLIs may keep their own histories.

AgentTerm writes two kinds of private refs in your repository. Checkpoints live under `refs/agentterm/checkpoints/` and are removed with their session. Backups taken before a hard reset live under `refs/agentterm/reset-backup/` and are not removed automatically. Delete them with `git update-ref -d`. Neither is pushed.

## Development

After installation, run these commands from the project root. The integration test launches an isolated Electron window and reconnects to a real shell to verify that an environment variable survives. Packaging produces an unpacked app under `dist/electron/` for the host platform.

```sh
npm run typecheck
npm test
npm run build
npm run test:electron
npm run package
npm run test:packaged
```

`test:packaged` runs after `package`. Without opening a window, it starts a real shell from the packed app in an isolated session namespace and checks reconnect and stop. After changing dependencies, run `npm install` and commit the updated lockfile.

For setup, troubleshooting and manual checks, see the [developer handoff (Chinese)](Docs/HANDOFF.md). The [architecture and test notes (Chinese)](Docs/Delivery.md) and [contribution guide](CONTRIBUTING.md) cover implementation details and contributions.

In-app approval of agent requests is still planned. Language-server highlighting, diagnostics, hover and go to definition have been tested with the local clangd, gopls and SourceKit-LSP, not yet with rust-analyzer or a Python server. Assistant state and notifications have been tested with a scripted stand-in, not yet with real agent sessions. Git sync has been tested against local repositories, not yet against real SSH or HTTPS remotes.

The original [Swift preview](https://github.com/AgentTerm/AgentTerminal/tree/6cc3152) is available for comparison. Its build scripts are separate from the Electron workflow.

## License

AgentTerm is licensed under the [Apache License 2.0](LICENSE). Bundled xterm.js, Monaco Editor, marked and DOMPurify retain their [license notices](NOTICE). Third-party agent CLIs are installed separately.
