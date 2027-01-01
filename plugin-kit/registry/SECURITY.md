# Security

## Report privately

Use GitHub's private vulnerability reporting for this repository (Security → Report a vulnerability) for:

- a listed plugin that steals data, runs commands it does not disclose, or otherwise harms its users;
- a way to get a package into the index that skips the checks, or to make the index point somewhere other than a plugin's own releases;
- a flaw in the workflows or scripts here, for example a way for a pull request to run code with this repository's token.

Please do not open a public issue for these. Include the plugin id and version, or the file and line, and the steps to reproduce.

Problems in the AgentTerm application itself belong in <https://github.com/AgentTerm/AgentTerminal/security>.

## What happens next

This is a volunteer project and there is no guaranteed response time. A harmful plugin is removed from the index first and discussed afterwards. Removal stops new installs from the index; it cannot remove copies that are already installed.

## What the index does and does not guarantee

- The index only points at `https://github.com/<id>/releases/download/…`, with the SHA-256 of the package that was checked. AgentTerm verifies both again.
- Each package was checked against the format rules of the plugin specification when it entered the index.
- A maintainer read one release when the plugin was first listed. Later releases are not reviewed again.
- Listing is not an audit and not an endorsement. Read the install dialog: it shows what a plugin contributes, the commands it would start and the permissions it asks for.

## 中文摘要

以下情况请用本仓库的私密漏洞报告（Security → Report a vulnerability），不要公开提 Issue：已收录的插件窃取数据或执行未披露的命令；能绕过检查把包放进索引，或让索引指向插件自身 Release 以外的地址；这里的工作流或脚本有缺陷。

这是志愿者维护的项目，不承诺响应时间。有害插件会先从索引下架再讨论。下架只能阻止从索引新装，不能删除已安装的副本。收录不等于审计或背书：首次收录时维护者读过一个 Release，之后的版本不再逐个审核，安装时请看确认框里列出的贡献、命令和权限。
