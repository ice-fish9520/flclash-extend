# flclash-extend

FlClash 0.9.x / mihomo 扩展脚本：全量替换策略组与规则，默认手动单出口、严格 DNS 防泄漏，可选 AI 业务组、自动故障转移、地区选优和 Qure 图标。

当前版本：**v2.3.0**
当前脚本 SHA-256：`0bdf7bd0d6501d00d8c3fdb6d616ac82f420108c184f334e10abb4ce2c2f6522`

## 通过 URL 导入最新版

FlClash → 配置 → 扩展脚本 → 新建脚本 → 右侧菜单 → URL，填入下面任意一个地址，然后点“同步”：

国内网络优先试 jsDelivr 镜像（CDN，通常比 GitHub 直连稳定）：

```text
https://cdn.jsdelivr.net/gh/ice-fish9520/flclash-extend@main/flclash-extend.js
```

raw 固定地址（无重定向，GitHub 可直连时使用）：

```text
https://raw.githubusercontent.com/ice-fish9520/flclash-extend/main/flclash-extend.js
```

Release 的最新版固定资产（GitHub 官方地址；如果客户端不跟随重定向或网络受限，改用上面两个）：

```text
https://github.com/ice-fish9520/flclash-extend/releases/latest/download/flclash-extend.js
```

- `main/flclash-extend.js` 是仓库里的最新版副本，与最新 Release 内容一致。
- 历史版本在 [Releases](https://github.com/ice-fish9520/flclash-extend/releases) 中，每个版本同时附带版本化文件 `flclash-extend-vX.Y.Z.js` 和稳定文件名 `flclash-extend.js`。

## 功能

| 能力 | 行为 |
|---|---|
| 全量替换 | 删除订阅旧策略组、旧规则、`rule-providers`、`geox-url`，全部重建 |
| 手动单出口 | `节点选择` 是默认出口，第一项是第一个真实节点，不自动换节点 |
| 自动故障转移（可选） | `ENABLE_FAILOVER=true` 才生成 `故障转移`（`fallback`）；默认关闭，避免瞬时抖动导致 IP 跳变 |
| AI 业务组（可选） | `AI` 是 `select`：`节点选择` → `地区-美国`（存在时）→ `DIRECT`；默认跟随全局出口，手动切美国/DIRECT 时 AI 单独出口 |
| 地区选优 | 按节点名识别香港/台湾/新加坡/日本/韩国/美国/英国/德国/加拿大/澳大利亚/欧洲，生成 `地区-*`；未命中地区的节点进入 `地区-其他` |
| 低延迟 | `延迟优选` 是 `lazy` `url-test`，主动选中才测速 |
| 图标 | 每个组写入 Qure 彩色 `icon`，由 FlClash 客户端拉取；CDN 不可达只是不显示 |
| WebRTC | STUN/TURN 端口 → `WebRTC`；默认代理优先，可切 `DIRECT` 或 `REJECT-DROP` |
| 微信/QQ 语音 | 微信/QQ/企业微信域名在 WebRTC 端口规则之前直连 |
| DNS 防泄漏 | 国外只走 Cloudflare DoH；CN 走国内 DoH；private 走 `system`；`fallback=[]` |
| 系统时间 | 已知 NTP 域名直连；默认不放行任意 `DST-PORT,123` |
| 失败关闭 | 所有 `select`/`url-test`/`fallback` 组 `empty-fallback: REJECT` |
| 外部依赖 | 不下载外部规则集；使用 FlClash 内置 Geo 数据 |
| 节点处理 | 不删除/重命名节点；只给未声明 `udp` 的节点补 `udp:true` |

## 生成的组

默认：

```text
节点选择（select，手动选择 + 全局出口）
├── 地区-*（url-test，可选）
├── 延迟优选（url-test，可选，lazy）
├── AI（select；节点选择 / 地区-美国 / DIRECT）
├── WebRTC（select；节点选择 / DIRECT / REJECT-DROP）
├── 语音通话（select；DIRECT / 节点选择）
└── 漏网之鱼（select；节点选择 / DIRECT）
```

开启 `ENABLE_FAILOVER=true` 后，在 `节点选择` 之后插入：

```text
故障转移（fallback；节点选择 → 真实节点 → provider）
```

规则、兜底、WebRTC、语音组会改为指向真正的全局出口（默认 `节点选择`，开启故障转移时是 `故障转移`）。`AI` 组第一项也会随之变化。

## 使用

- **换全局出口**：在 `节点选择` 选一个具体节点。默认不会自动切换，IP 稳定。
- **AI 单独走美国**：在 `AI` 组选 `地区-美国`。AI 域名走美国，其他业务走全局；此时是多出口。AI 组切回 `节点选择` 就恢复单出口。
- **AI 没有美国组**：订阅没有可识别的美国内联节点，或 provider-only 订阅拿不到节点名；此时 AI 组只有 `节点选择` + `DIRECT`。
- **按地区自动选**：在 `节点选择` 选 `地区-香港` 等。地区组内部会按延迟换节点，需要固定 IP 时选具体节点。
- **WebRTC/微信语音**：默认代理优先；微信/QQ 域名已直连。语音仍不通时把 `WebRTC` 切 `DIRECT`，需要硬阻断时切 `REJECT-DROP`。
- **未命中流量直连**：把 `漏网之鱼` 切 `DIRECT`。
- **固定 IP**：选具体节点；不要选 `延迟优选`/`地区-*`，也不要让 `AI` 切到美国组。
- **NTP**：默认只放行已知 NTP 域名；硬编码 IP 对时设备出现时间漂移时，把 `ALLOW_NTP_PORT_DIRECT` 改为 `true`。

## 版本历史

| 版本 | 主要变化 |
|---|---|
| v2.3.0 | 新增可选 `AI` 业务组（默认跟随全局，可手动切美国/DIRECT）；`WebRTC` 增加 `DIRECT` 成员；微信/QQ 域名直连；`ALLOW_NTP_PORT_DIRECT` 默认 `false`；`enableUdp` 复用 `safeCopy`；20 个测试 |
| v2.2.0 | 移除所有策略组名的 `FL-` 前缀；组名变为 `节点选择`、`地区-*`、`延迟优选`、`WebRTC`、`语音通话`、`漏网之鱼` |
| v2.1.0 | 默认回到手动单出口；自动故障转移改为 `ENABLE_FAILOVER` 可选项；所有组加 Qure 图标；新增 `地区-其他`；健康检查 `expected-status: *`；合并四个业务组和直连别名组 |
| v2.0.1 | 安全审计修复：TUN 私网路由白名单、清理入站服务字段、顶层字段允许列表、DNS 缓存上限、明文 provider 告警、NTP 端口直连开关 |
| v2.0.0 | 全量替换策略组/规则，单出口 `select`，WebRTC 组、VoWiFi/IMS 组、DNS 硬化、fake-ip |

## 规则与 DNS

规则顺序：

1. DNS 端点：`1.1.1.1` / `1.0.0.1 → 全局出口`；国内 DoH IP → `DIRECT`
2. 已知 NTP 域名 → `DIRECT`
3. 微信/QQ/企业微信域名 → `DIRECT`
4. WebRTC 端口/精确 STUN 域名 → `WebRTC`
5. AI 域名 → `AI`；其他业务域名 → 全局出口
6. `GEOSITE,google` → 全局出口
7. 私有域名/IP、`GEOSITE,private` → `DIRECT`
8. `.cn` / `.中国` → `DIRECT`
9. `GEOSITE,geolocation-!cn` → 全局出口
10. `GEOSITE,cn` / `GEOIP,CN` → `DIRECT`
11. `MATCH,漏网之鱼`

DNS 路径：

| 查询类型 | 解析器 | 链路 |
|---|---|---|
| 国外域名 / `geolocation-!cn` | Cloudflare DoH `1.1.1.1` / `1.0.0.1` | 走全局出口 |
| `geosite:cn` / `.cn` | 阿里/腾讯 DoH | 国内直连 |
| private / 局域网 | `system` | 系统/路由器 DNS |
| 节点域名 | 阿里/腾讯 DoH | 启动代理 |
| 兜底 | 无 fallback | DoH 失败就失败，不回退运营商 DNS |

AI/业务分组只改变流量目标，不改变 DNS 解析路径；`fallback=[]`、`nameserver-policy` 白名单保持不变。

## 配置

| 常量 | 默认 | 说明 |
|---|---|---|
| `ENABLE_AI_GROUP` | `true` | 是否生成 `AI` 组 |
| `ENABLE_FAILOVER` | `false` | 是否生成 `故障转移`（自动故障转移） |
| `ALLOW_NTP_PORT_DIRECT` | `false` | 是否放行任意 `DST-PORT,123` 直连 |
| `PROBE_TIMEOUT` | `5000` | `url-test`/`fallback` 健康检查超时（毫秒） |
| `FAILOVER_INTERVAL` | `300` | 开启故障转移时的健康检查间隔（秒） |
| `HEALTH_CHECK_EXPECTED_STATUS` | `*` | 组健康检查接受任意 HTTP 状态，与 FlClash 延迟测试一致 |
| `ICON_BASE` | jsDelivr Qure Color | 组图标前缀，可换 `testingcf`/`fastly`/`gcore` |
| `ICONS_ENABLED` | `true` | 改为 `false` 不写 `icon` |
| `DNS_FOREIGN_DOH` | `1.1.1.1` / `1.0.0.1` | 国外 DoH，只用 Cloudflare |
| `DNS_DOMESTIC_DOH` | `223.5.5.5` / `1.12.12.12` | 国内 DoH |

## 测试

```bash
node flclash-extend.test.js
# 期望：ALL_RUNTIME_TESTS_PASS
```

当前 20 个测试覆盖：全量替换、单出口、可选故障转移、AI 组/开关、WebRTC DIRECT 成员、微信规则顺序、NTP 默认关闭、地区识别/欧洲聚合/其他、DNS 策略白名单、fake-ip、原型污染、provider-only、无节点失败关闭、幂等。

## 发布

- 推送 `v*` 标签会触发 `.github/workflows/release.yml`。
- 每个 Release 附带：
  - `flclash-extend-vX.Y.Z.js`（版本化文件）
  - `flclash-extend.js`（稳定文件名，供 `releases/latest/download/flclash-extend.js` 使用）
- 最新版固定 URL：

```text
https://github.com/ice-fish9520/flclash-extend/releases/latest/download/flclash-extend.js
```

- 仓库 `main` 保留最新脚本和测试；历史版本从 Releases 下载。

维护者发版步骤：

1. 新建 `flclash-extend-vX.Y.Z.js`。
2. 同步稳定副本：`cp flclash-extend-vX.Y.Z.js flclash-extend.js`。
3. 更新 README 的当前版本、SHA-256 和版本历史。
4. 提交并推送 `main`。
5. 创建 annotated tag 并推送：

```bash
git tag -a vX.Y.Z -m "vX.Y.Z"
git push origin vX.Y.Z
```

第 5 步会触发 Release workflow，自动创建 Release 并附带版本化文件和 `flclash-extend.js`。

## 隐私与安全

- 不在仓库中保存订阅 URL、节点密码、UUID、token 或设备信息。
- 本地私密信息放在 `private/private-notes.md`；`private/`、`.env*`、`*.secret`、`*.token`、`*.pem`、`*.key` 已被 `.gitignore` 忽略。
- DNS 严格失败关闭：`fallback=[]`，不回退运营商 DNS。
- 所有组 `empty-fallback: REJECT`，provider 失败或组为空时拒绝连接，不直接裸奔。
- 不下载外部规则集，不写 `geox-url`；协议字段由订阅控制，脚本不改。
- 自动故障转移默认关闭；开启后瞬时故障会切换、回切要等 300s，可能改变出口 IP。
- AI 组手动切美国/DIRECT 会产生有意第二出口；需要严格单出口时保持 AI 组第一项。

## 回滚

1. 从 [Releases](https://github.com/ice-fish9520/flclash-extend/releases) 下载旧版本 `flclash-extend-vX.Y.Z.js`。
2. 在 FlClash 扩展脚本中替换为该文件，保存并刷新订阅。
3. 完全断开 VPN 再重连。
