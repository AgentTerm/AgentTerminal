# Official plugins

Official plugins are listed in the index with `"tier": "official"`. Each one lives in **its own repository** in this organisation, not in this directory.

The reason is a rule of the plugin specification: a plugin's `id` is the repository it is released from, and AgentTerm only installs a package from that repository's releases. Several plugins in one repository cannot each satisfy that, so this repository does not release plugins itself.

| Plugin | Repository |
| --- | --- |
| Aider (example) | <https://github.com/AgentTerm/agentterm-agent-example> |
| Kotlin language server | <https://github.com/AgentTerm/agentterm-kotlin-language-server> |
| Dusk theme (example) | <https://github.com/AgentTerm/agentterm-theme-example> |
| Everyday snippets (example) | <https://github.com/AgentTerm/agentterm-snippets-example> |
| Session board (example) | <https://github.com/AgentTerm/agentterm-panel-example> |

Each repository is released like any other plugin: push a tag `v<version>` and its release workflow builds and attaches the package. Their entry files are under [`../plugins/`](../plugins/).

官方插件在索引里标为 `"tier": "official"`，各自放在本组织下**独立的仓库**里，不在这个目录里。原因是规格规定插件的 `id` 等于发布它的仓库，AgentTerm 只从该仓库的 Release 安装；一个仓库里放多个插件无法满足这一点，所以本仓库自己不发布插件。
