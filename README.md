# AgentTerm

English · [简体中文](README.zh-CN.md)

**A macOS terminal workspace for running coding agents side by side, reconnecting to live shells, and reviewing Git changes.**

Keep a coding agent open in one pane and run tests in another. Open the files it changed, send a line-specific question back to its prompt, then stage and commit only the files you reviewed.

**0.1 preview** · macOS 14+ · Swift, AppKit, WKWebView and xterm.js · [Apache-2.0](LICENSE)

The workspace UI is currently in Simplified Chinese. The steps below include the labels you'll see on screen. You can use the shell without signing in or installing an agent.

## Build and launch

Install Apple's command line tools for Xcode, including Swift, Clang and Git. Clone the repository and build the app. If you already have a checkout, start with the build step in its root directory.

```sh
git clone https://github.com/yinghuiwang/AgentTerminal.git
cd AgentTerminal
./Scripts/build.sh
open dist/AgentTerm.app
```

The build uses the local toolchain and bundled web assets. No npm install is required. The script creates an ad-hoc signed app and a ZIP for the build machine's architecture. The app is not notarized. If macOS blocks a downloaded copy, review the source and build it locally.

## Try it in five minutes

1. **Open a repository.** Choose **打开本地项目**, select the root of a Git repository you trust, and confirm the path. A regular folder works for terminal and file operations.
2. **Start a shell.** Choose **Shell → 当前目录 → 启动会话**. Run `git status` and `export AT_DEMO=hello`. Press **⌘D** and choose **新建并排 Shell**. The panes share files and have separate shell environments.
3. **Edit a file.** Press **⇧⌘E**, open a UTF-8 text file up to 2 MiB, and save with **⌘S**. If another program changed the file, copy your draft before reloading it.
4. **Review the diff.** Press **⇧⌘G**, select a file and choose **暂存** to stage it. Check the full list before confirming a local commit. It includes files staged outside AgentTerm. Nothing is pushed.
5. **Reconnect.** Quit with **⌘Q**, reopen AgentTerm and select the original session. Run `echo "$AT_DEMO"`. A live shell prints `hello`. If the process ended, selecting the session starts a new process.

To stop a session, right-click it and choose **停止并移除会话**. Closing a window or quitting the app leaves live sessions running.

## Work with coding agents

| Session | Local executable | Setup |
| --- | --- | --- |
| Shell | `/bin/zsh` | Included with macOS |
| Claude Code | `claude` | [Claude Code](https://code.claude.com/docs/en/overview) |
| Codex | `codex` | [Codex CLI](https://github.com/openai/codex) |
| Gemini CLI | `gemini` | [Gemini CLI](https://github.com/google-gemini/gemini-cli) |

Install and sign in to each CLI separately. AgentTerm launches the executable directly. If a CLI is missing, check its location with `command -v` in your shell. Finder may provide a different PATH. AgentTerm also checks common Homebrew, npm, pnpm, nvm, Volta and Bun locations.

- **Ask about a line.** In an agent session, use the comment button on a diff line. AgentTerm inserts the file path, line number and question into the terminal. Review the text before pressing Return.
- **Separate parallel changes.** Select **新 Worktree** when creating a session in a repository with at least one commit. This checks out the current HEAD in a separate directory with a detached HEAD. Create a branch with `git switch -c my-feature` before committing. Removing a session leaves the worktree intact.
- **Know what is running.** The indicator reports process state. The CLI controls its own prompts, approvals, model choice, account and billing.

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Open project / New session | ⌘O / ⌘N |
| Search sessions and commands / Find terminal output | ⌘K / ⌘F |
| Toggle sidebar / Inspector | ⌘B / ⌘J |
| Enter or leave split view | ⌘D |
| Browse files / Review Git changes | ⇧⌘E / ⇧⌘G |
| Save / Rename session | ⌘S / ⇧⌘R |
| Close window / Stop and remove session | ⌘W / ⇧⌘W |

## Data and permissions

Run only trusted projects. Terminals, Git hooks and agent processes run with your macOS user permissions and may access the network. The folder picker limits the workspace file interface. It does not sandbox commands.

AgentTerm stores project paths, session descriptors and layout in `~/Library/Application Support/AgentTerm/state.json`. Each session has a helper process that keeps a bounded output buffer in memory. Reconnecting restores recent output while that process lives. Rebooting ends the process. Shells and CLIs may keep their own histories.

## Development

Tests require Node.js 22 in addition to the build tools. Run these scripts in order. The last step unpacks the ZIP, verifies the signature and assets, and tests session recovery with the packaged executable.

```sh
./Scripts/test.sh
./Scripts/build.sh
./Scripts/verify-release.sh
```

See the [architecture and test notes (Chinese)](Docs/Delivery.md) and [contribution guide](CONTRIBUTING.md). This preview supports file-level staging. Hunk staging, automated checkpoints and a unified approval inbox are still planned.

## License

AgentTerm is licensed under the [Apache License 2.0](LICENSE). Bundled xterm.js and its search add-on retain their [MIT notices](NOTICE). Third-party agent CLIs are installed separately.
