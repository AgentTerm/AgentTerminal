# AgentTerm

English · [简体中文](README.zh-CN.md)

**An Electron terminal workspace for running coding agents side by side, reconnecting to live shells, and reviewing Git changes.**

Keep a coding agent open in one pane and run tests in another. Open the files it changed, send a line-specific question back to its prompt, then stage and commit only the files you reviewed.

**0.2 Electron preview** · React + TypeScript · Vite · xterm.js · node-pty · SQLite · [Apache-2.0](LICENSE)

The workspace UI is currently in Simplified Chinese. The steps below include the labels you'll see on screen. You can use the shell without signing in or installing an agent.

## Build and launch

Use Node.js 24, npm and Git. On macOS, install the Xcode command line tools in case a native module needs to compile. The first install downloads npm dependencies and the Electron runtime.

```sh
git clone https://github.com/yinghuiwang/AgentTerminal.git
cd AgentTerminal
npm install
npm start
```

The initial test platform is Apple Silicon macOS. Windows and Linux are unverified. The Electron app has a separate profile. Open your projects again on first launch. Reconnect to or stop existing Swift sessions in the previous app.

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

AgentTerm stores project paths, session descriptors and layout in `~/Library/Application Support/AgentTerm Electron/workspace.sqlite`. Each session has a helper process that keeps a bounded output buffer in memory. Reconnecting restores recent output while that process lives. Rebooting ends the process. Shells and CLIs may keep their own histories.

## Development

After installation, run these commands from the project root. The integration test launches an isolated Electron window and reconnects to a real shell to verify that an environment variable survives. Packaging produces an unpacked app under `dist/electron/` for the host platform.

```sh
npm run typecheck
npm test
npm run build
npm run test:electron
npm run package
```

For setup, troubleshooting and manual checks, see the [developer handoff (Chinese)](Docs/HANDOFF.md). The [architecture and test notes (Chinese)](Docs/Delivery.md) and [contribution guide](CONTRIBUTING.md) cover implementation details and contributions.

This preview supports file-level staging. Hunk staging, automated checkpoints and a unified approval inbox are still planned.

The original [Swift preview](https://github.com/yinghuiwang/AgentTerminal/tree/6cc3152) is available for comparison. Its build scripts are separate from the Electron workflow.

## License

AgentTerm is licensed under the [Apache License 2.0](LICENSE). Bundled xterm.js and its search add-on retain their [MIT notices](NOTICE). Third-party agent CLIs are installed separately.
