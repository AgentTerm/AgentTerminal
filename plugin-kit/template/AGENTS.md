# Instructions for coding agents

This repository is one plugin for AgentTerm. Follow the skill in [`.claude/skills/agentterm-plugin/SKILL.md`](.claude/skills/agentterm-plugin/SKILL.md) from start to finish; it is the single source for the workflow. Its reference files are in [`.claude/skills/agentterm-plugin/reference/`](.claude/skills/agentterm-plugin/reference/):

- [`manifest.md`](.claude/skills/agentterm-plugin/reference/manifest.md): every manifest field and its rule
- [`permissions.md`](.claude/skills/agentterm-plugin/reference/permissions.md): the `agentterm.*` interfaces, the permissions and their risks
- [`errors.md`](.claude/skills/agentterm-plugin/reference/errors.md): validator messages and how to fix them

The short version:

1. Everything that ships is in `plugin/`. The manifest is `plugin/agentterm-plugin.json`. Its `id` must be `<owner>/<repository>` of this repository.
2. Only use manifest fields, permissions and `agentterm.*` calls that the reference files list. Unknown fields make the plugin fail to install.
3. Check your work with `node tools/validate.mjs plugin` and `node tools/pack.mjs plugin dist` (Node.js 22, no dependencies). Fix every message.
4. To try a plugin before a release, the user loads the `plugin` folder from AgentTerm's Plugins panel ("按地址安装" → "从本机目录加载…"). Never copy files into AgentTerm's data directory yourself.
5. Release by pushing a tag `v<version>` that matches the manifest. Ask the user before pushing a tag or opening a pull request.
6. Do not add dependencies or a build step unless the user asks. Do not edit `tools/`; it is a copy shared with other repositories.
