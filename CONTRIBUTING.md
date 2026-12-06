# 参与开发

感谢你愿意帮忙改进这个脚本。提 issue、改代码、补文档都可以。

参与前请先看一下 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)；安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

## 提 issue

- 先搜一下现有 issue，避免重复。
- 写清楚 FlClash 版本、系统版本、复现步骤、预期结果和实际结果。
- 日志和截图里如果出现订阅地址、节点密码、UUID、机场账号，请先打码或删掉。
- 不要提交完整的订阅文件，也不要放 `private/` 目录里的内容。

## 提交代码

- 尽量保持改动聚焦，一个 PR 解决一个问题。
- 修改脚本后运行：

```bash
node flclash-extend.test.js
```

必须看到 `ALL_RUNTIME_TESTS_PASS`。

- 如果改了行为、组名、默认值或配置项，请同步更新 README 的版本记录和相关说明。
- 不要提交 `private/`、`.env`、密钥、订阅链接或任何个人凭据。
- 脚本在 FlClash 的沙箱里同步执行，不要加入网络请求、异步 I/O、`eval` 或文件读取。

## 发布新版本

1. 新建 `flclash-extend-vX.Y.Z.js`。
2. 同步最新副本：

```bash
cp flclash-extend-vX.Y.Z.js flclash-extend.js
```

3. 更新 README 的当前版本、SHA-256 和版本记录。
4. 提交并推送 `main`。
5. 创建 annotated tag 并推送：

```bash
git tag -a vX.Y.Z -m "vX.Y.Z"
git push origin vX.Y.Z
```

推送 tag 后，Release workflow 会自动创建 Release，并附带 `flclash-extend-vX.Y.Z.js` 和 `flclash-extend.js`。

## 代码风格

- 保持现有风格：普通函数、`const`/`let`、不依赖构建工具。
- 不修改订阅节点的协议字段；只做分组、规则和加固。
- 新增默认规则前先想清楚失败时会不会直连、会不会泄漏真实 IP。
