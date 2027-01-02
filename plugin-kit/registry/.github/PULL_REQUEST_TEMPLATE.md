<!-- Adding a plugin? One file under plugins/, nothing else. 收录插件只需要在 plugins/ 下新增一个文件。 -->

**Plugin / 插件**: `owner/repository`

**What it adds / 它增加了什么**:

**Permissions and why / 权限及原因** (code plugins only / 仅可执行插件):

- [ ] The file is `plugins/<owner>__<repository>.json` with `id`, `repository` and `"tier": "listed"`. / 文件名和三个字段正确。
- [ ] The latest release has `agentterm-plugin.tgz` and `agentterm-plugin.tgz.sha256`, built by the template's release workflow or `tools/pack.mjs`. / 最新 Release 带有两个附件。
- [ ] I maintain the repository or have the maintainer's agreement. / 我是维护者或已得到同意。

The "Review submission" check lists what the plugin contributes, the commands it would start and the permissions it asks for on its summary page. / 「Review submission」检查的结果页会列出贡献、将启动的命令和申请的权限。
