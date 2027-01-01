# plugin-kit

GitHub 一侧的插件配套设施，规格见 [`Docs/Plugins.md`](../Docs/Plugins.md)。这里的内容将来会拆成组织下的独立仓库；在组织建好之前先放在本仓库里。`plugin-kit/` 里的工作流文件不会被本仓库执行。

## 目录与去向

| 目录 | 将来的位置 | 内容 |
| --- | --- | --- |
| `template/` | 仓库 `AgentTerm/agentterm-plugin-template`（设为模板仓库） | 插件骨架、校验与发布工作流、给编程助手的 Skill |
| `registry/` | 仓库 `AgentTerm/agentterm-plugins`（开启 Pages，来源选 GitHub Actions） | 收录条目、索引生成与审核脚本和工作流 |
| `examples/<名字>/` | 每个示例一个仓库 `AgentTerm/agentterm-<名字>` | 五个示例插件，每个目录都可以原样作为仓库根目录 |
| `schema/` | 随 `registry/schema/` 发布到 Pages | 清单与索引的 JSON Schema（draft 2020-12） |
| `tools/` | 随各仓库的 `tools/` 分发 | `validate.mjs`、`pack.mjs`、`archive.mjs`，纯 Node，无依赖 |
| `docs/` | 留在主仓库 | 作者指南（中英） |

## 单一来源与副本

下列文件只在一处修改，其余是副本，由 `tools/sync.mjs` 维护：

- `tools/{validate,pack,archive}.mjs` → `template/tools/`、`registry/tools/`、`examples/*/tools/`
- `schema/*.json` → `registry/schema/`
- `template/{LICENSE,.gitignore,.github/workflows/check.yml,.github/workflows/release.yml}` → `examples/*/`

改完来源后运行 `node plugin-kit/tools/sync.mjs`。测试里有一项用 `--check` 确认副本没有走样。

## 测试

```sh
node --test plugin-kit/tools/test/*.test.mjs
node --test plugin-kit/registry/scripts/test/*.test.mjs
```

需要 Node.js 22，不访问网络。

## 组织

所有链接和清单里的所有者都是 `AgentTerm`。索引地址是 `https://agentterm.github.io/agentterm-plugins/index.json`，应用一侧对应 `electron/plugins/config.cjs` 的 `REGISTRY_URL`。
