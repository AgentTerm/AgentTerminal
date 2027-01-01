---
name: release
description: 发布 AgentTerm 应用的新版本（五个平台的安装包 + GitHub Release + 官网）。当用户要求发版、发布 vX.Y.Z、打发布标签、出安装包，或问「怎么发布」时使用。不用于发布插件（插件见 sync-plugin-kit 和模板仓库里的 agentterm-plugin）。
---

# 发布 AgentTerm

安装包只由 `.github/workflows/release.yml` 构建，**不在本机打包上传**。推送 `v*` 标签会公开发布，无法悄悄撤回，所以第 4 步（合并）之前必须让用户先在本机试用，并得到用户对「版本号 + 发布」的明确同意；此前的同意不延续到下一次发布。

## 1. 确认要发布的内容

- `git fetch origin && git status`：工作区干净，要发布的改动都已合并到 `main`。
- 版本号：与用户确认。改 `package.json` 的 `version`（`npm version X.Y.Z --no-git-tag-version`，会同步 `package-lock.json`）。
- 文案里写死的版本：`grep -rn '0\.[0-9] \(预览\|preview\|Electron\)' site README.md README.zh-CN.md`，主次版本变了就一起改；`site/content/copy.md` 是官网文案的事实来源，同步改。
- `.github/release-notes.md` 是 Release 说明的正文。它写的是安装方法和「检查过什么」，不是更新日志；只有这些事实变了才改。安装包仍未签名公证，这句话不能删。

## 2. 本机验证（macOS）

按顺序跑，全部通过才继续。失败就如实告诉用户并附输出，不要重试到通过为止。

```bash
npm run typecheck
npm test              # 单元测试 + 界面状态测试
npm run test:electron # 真实窗口冒烟，最后一行应为 PASS Electron smoke
npm run package && npm run test:packaged
```

已知偶发：`Tests/sessions.test.cjs` 的背压测试和个别计时类测试在机器负载高时会失败。只有「单独重跑该文件通过」才可判为偶发，并在汇报里写明是哪一项。

这些测试不启动真实的 claude / codex / gemini / grok，也不读写真实数据目录；不要为了验证去启动它们。

## 3. 安装到本机，让用户先试用

把第 2 步打出的应用装到本机，再问用户是否发布。用户没有试用并同意之前，不合并、不打标签。

- 应用正在运行时，先征得同意再让它正常退出（`osascript -e 'tell application id "<bundle id>" to quit'`），不要强行结束进程。
- 旧版移到 `/tmp` 作备份，再用 `ditto` 把 `dist/electron/mac-arm64/AgentTerm.app` 复制到 `/Applications/AgentTerm.app`。
- 安装后核对版本号、`codesign --verify --deep`，并跑 `AGENTTERM_PACKAGED_APP=/Applications/AgentTerm.app npm run test:packaged`，然后重新打开应用。
- 告诉用户装好了、这一版改了什么、哪些只经过自动化测试，等用户的答复。

## 4. 合并到 main

版本号和文案改动走合并请求。PR 的 `macos` 检查通过后，经用户同意再合并。合并会触发 `pages.yml` 重新部署官网。

## 5. 打标签发布

```bash
git checkout main && git pull --ff-only origin main
git tag vX.Y.Z && git push origin vX.Y.Z
```

标签必须打在 `package.json` 版本与之一致的提交上。想先试一次构建而不发布：在 Actions 里手动运行 Release 工作流，产物只作为构建附件保留。

## 6. 等待并核对

```bash
gh run list --workflow release.yml --limit 1
gh run watch <运行编号> --exit-status
```

六个任务（`mac-arm64`、`mac-x64`、`win-x64`、`linux-x64`、`linux-arm64`、`publish`）都要成功。各平台的硬性关卡不同：单元测试只在 macOS 上是关卡，`test:packaged` 在五个平台上都是，窗口冒烟在 Windows 和 Linux 上只作参考。

然后核对七个下载地址都返回 200，且最新版就是这次的标签：

```bash
gh release view --json tagName,assets -q '.tagName, (.assets[].name)'
for f in AgentTerm-mac-arm64.dmg AgentTerm-mac-x64.dmg AgentTerm-win-x64.exe \
  AgentTerm-linux-x64.AppImage AgentTerm-linux-x64.deb AgentTerm-linux-arm64.AppImage AgentTerm-linux-arm64.deb; do
  printf '%s ' "$f"; curl -s -o /dev/null -L -I -w '%{http_code}\n' "https://github.com/AgentTerm/AgentTerminal/releases/latest/download/$f"
done
curl -s -o /dev/null -w '%{http_code}\n' https://agentterm.github.io/AgentTerminal/
```

文件名固定、不带版本号；官网和 README 链接的就是这七个地址，改名会让下载按钮失效。

## 7. 汇报

告诉用户：版本、六个任务的结果、七个链接的状态、官网是否已更新，以及**没有验证的事**（通常是 Windows 和 Linux 的人工试用、真实助手会话）。

## 出错时

- 某个平台构建失败：看 `gh run view <编号> --log-failed`。修复后不要移动已推送的标签；发一个新的补丁版本。
- `publish` 失败但构建成功：可以只重跑失败的任务（`gh run rerun <编号> --failed`）。
- 推送被拒（HTTPS 凭证缺 `workflow` 权限、22 端口不通）：`origin` 应为 `ssh://git@ssh.github.com:443/AgentTerm/AgentTerminal.git`。
