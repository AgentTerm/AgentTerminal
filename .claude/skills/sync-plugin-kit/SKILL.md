---
name: sync-plugin-kit
description: 把本仓库 plugin-kit/ 的改动发布到组织下的插件仓库（模板、索引、五个官方示例），并在示例插件有变化时发布它的新版本。改过 plugin-kit/ 下任何文件之后、或用户要求同步插件模板 / 索引 / 示例、发布官方示例插件的新版本时使用。
---

# 同步 plugin-kit

`plugin-kit/` 是这些仓库的唯一来源，改动先在这里做，再同步出去，不要直接改那些仓库：

| 目录 | 仓库 |
| --- | --- |
| `plugin-kit/template/` | `AgentTerm/agentterm-plugin-template` |
| `plugin-kit/registry/` | `AgentTerm/agentterm-plugins`（`plugins/` 除外） |
| `plugin-kit/examples/<名字>/` | `AgentTerm/agentterm-<名字>` |

例外：索引仓库的 `plugins/` 目录以那个仓库为准，第三方的收录申请是合并到那里的，同步脚本不碰它。要新增或下架**官方**条目，在索引仓库里提合并请求。

推送到这些仓库是公开的，推送前要得到用户同意。

## 1. 让副本一致并跑测试

工具、Schema、示例的工作流和许可证在 `plugin-kit/` 里各有副本，由脚本维护：

```bash
node plugin-kit/tools/sync.mjs
node --test plugin-kit/tools/test/*.test.mjs plugin-kit/registry/scripts/test/*.test.mjs
for d in plugin-kit/examples/*/ plugin-kit/template/; do node plugin-kit/tools/validate.mjs "$d/plugin"; done
```

校验规则（`tools/validate.mjs`、`schema/`）必须与应用一侧的 `electron/plugins/manifest.cjs` 一致：改了其中一边，另一边也要改，并跑 `npm test`。

## 2. 示例插件有内容变化时先升版本

插件包的内容变了（`examples/<名字>/plugin/` 下任何文件），就把该示例清单里的 `version` 升一级。已发布的版本不能重发：应用按版本和 SHA-256 识别安装包。只改 README、工具或工作流不需要升版本。

## 3. 比较，再推送

```bash
Scripts/publish-plugin-kit.sh          # 只比较，列出每个仓库会变的文件
Scripts/publish-plugin-kit.sh --push   # 提交并推送
```

先跑不带参数的，把结果给用户看，同意后再加 `--push`。脚本发现某个示例的 `plugin/` 变了但版本已经发布过时，不会推送那个仓库，并提示先升版本。

## 4. 发布示例的新版本

脚本提示「tag vX.Y.Z」的仓库，推送后在该仓库打标签，它自己的发布工作流会校验、打包并创建 Release：

```bash
gh api -X POST repos/AgentTerm/agentterm-<名字>/git/refs -f ref=refs/tags/vX.Y.Z \
  -f sha="$(gh api repos/AgentTerm/agentterm-<名字>/commits/main -q .sha)"
gh run watch -R AgentTerm/agentterm-<名字> "$(gh run list -R AgentTerm/agentterm-<名字> --workflow release.yml --limit 1 --json databaseId -q '.[0].databaseId')" --exit-status
```

## 5. 核对

- 每个被推送的仓库：`gh run list -R AgentTerm/<仓库> --limit 3`，Check / Test / Release 都应成功。
- 索引每小时重建一次；要立刻生效就手动触发，然后确认线上索引里是新版本：

```bash
gh workflow run index.yml -R AgentTerm/agentterm-plugins
curl -s https://agentterm.github.io/agentterm-plugins/index.json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const p of JSON.parse(s).plugins)console.log(p.id,p.latest.version)})'
```

## 6. 汇报

告诉用户：哪些仓库有改动、哪些示例发了新版本、各工作流的结果、线上索引的版本。没有在 AgentTerm 里实际安装过新版本的话，如实说明。
