# FlClash 扩展脚本

给 FlClash 0.9.x（Concord 内核，v0.9.6 起替代 mihomo）用的覆写脚本。订阅导入后，它会重建策略组和规则，默认只保留一个手动出口，尽量避免节点抖动、测速或订阅刷新时突然换 IP。

需要自动故障转移、AI 单独走美国、按地区选节点时，可以按需打开对应开关。

> **Clash Verge Rev 用户**：请使用 [clash-verge-extend.js](clash-verge-extend.js)，安装、客户端配置和 Antigravity 说明见 [clash-verge-extend.md](clash-verge-extend.md)。下面的 FlClash 安装说明不适用于 Clash Verge。

当前版本：v2.5.1（2026-12-16）<br>
脚本 SHA-256：`976624c7f801b7a282a43526ba4c56145192d7cd44074e5b567f21714969f5f2`

## Clash Verge Rev 版本

仓库同时提供 FlClash 和 Clash Verge Rev 两个分支版本：

| 客户端 | 脚本 | 说明 |
|---|---|---|
| FlClash 0.9.x | `flclash-extend.js` | 本文档下文 |
| Clash Verge Rev v2.x | `clash-verge-extend.js` | 见 [clash-verge-extend.md](clash-verge-extend.md) |

Clash Verge 版 v1.1.1 基于 FlClash v2.4.0 适配，主要差异：

- 不写 Clash Verge 设置页管理的 `mode`、`ipv6`、`unified-delay`、`tun.strict-route`；`mode`、IPv6、TUN 严格路由不符合建议时打印警告；
- 保留 `external-controller`、`secret`、端口、`allow-lan`、`log-level`、`external-controller-cors` 等应用字段，避免“被设置覆盖”提示；
- 新增 Google Antigravity / Gemini Code Assist 域名；
- 同步国内银行、Apple、教育与校园直连规则，以及学术/期刊/MOOC 代理规则；广告拦截默认关闭；
- DNS 覆写需要保持关闭；Tunnels/listeners 仍会被移除。

当前版本：Clash Verge 分支 v1.1.1（2026-12-16）<br>
脚本 SHA-256：`fadffe664303c2883dfe5f2a667732f263004307136e7780aa872136a22c47ce`

安装、Clash Verge 配置、选节点注意事项和 Antigravity 使用说明见 **[clash-verge-extend.md](clash-verge-extend.md)**。

## 安装

### 从 URL 导入

打开 FlClash → 配置 → 扩展脚本 → 新建脚本 → 右侧菜单 → URL，填入下面的地址，然后点“同步”：

```text
https://cdn.jsdelivr.net/gh/ice-fish9520/flclash-extend@main/flclash-extend.js
```

国内网络优先用这个 jsDelivr 地址。GitHub 能直连时也可以换成 raw：

```text
https://raw.githubusercontent.com/ice-fish9520/flclash-extend/main/flclash-extend.js
```

或者用 Release 的最新版固定资产：

```text
https://github.com/ice-fish9520/flclash-extend/releases/latest/download/flclash-extend.js
```

以后脚本更新，回到扩展脚本里点一次“同步”即可。历史版本都在 [Releases](https://github.com/ice-fish9520/flclash-extend/releases)，每个版本同时提供版本化文件和固定文件名。

### 手动粘贴

打开扩展脚本，把 [flclash-extend.js](flclash-extend.js) 的内容整个粘贴进去，保存并刷新订阅。

### 客户端设置

脚本不能覆盖 FlClash 的应用层设置，下面几项需要自己确认：

- 模式：规则（rule）
- TUN/VPN：开启
- `dns-hijack`：`["any:53", "tcp://any:53"]`
- 应用级 DNS 覆写：留空
- 追加系统 DNS：关闭
- Android 访问控制：只勾选需要代理的 App，不要勾选电话/IMS/Wi-Fi Calling
- 系统私人 DNS：关闭

## 脚本做了什么

- 删除订阅旧策略组、旧规则、`rule-providers` 和 `geox-url`，全部重建。
- 默认所有流量走 `节点选择`，第一项是第一个真实节点，不会自动切换。
- 需要自动换节点时，把 `ENABLE_FAILOVER` 改成 `true`，会多出一个 `故障转移` 组。
- 按节点名识别香港、台湾、新加坡、日本、韩国、美国、英国、德国、加拿大、澳大利亚和欧洲，生成 `地区-*` 选优组。
- 识别不了地区的节点放进 `地区-其他`。
- 常用 AI 服务可以单独放进 `AI` 组，默认跟随全局出口，也可以手动切到美国节点或直连。
- STUN/TURN 走 `WebRTC`，微信/QQ/企业微信的域名连接直连。
- 国外 DNS 走 Cloudflare DoH，国内走国内 DoH，局域网走系统 DNS，清空 `fallback`，不回退运营商 DNS。
- 所有组 `empty-fallback: REJECT`，组为空或 provider 拉取失败时拒绝连接，不直连裸奔。

## 分组

默认生成这些组：

```text
节点选择
├── 地区-*
├── 延迟优选
├── AI
├── WebRTC
├── 语音通话
└── 漏网之鱼
```

开启 `ENABLE_FAILOVER=true` 后，会在 `节点选择` 后面插入 `故障转移`。

- `节点选择`：手动选节点。选具体节点时 IP 最稳定；选 `地区-*` 或 `延迟优选` 后，组内会自动换节点。
- `AI`：默认跟全局出口；切到 `地区-美国` 后 AI 域名单独走美国，切到 `DIRECT` 则直连。
- `WebRTC`：默认跟全局出口；国产语音打不通时可以切 `DIRECT`，需要阻断 STUN/TURN 时切 `REJECT-DROP`。
- `语音通话`：给 ePDG/VoWiFi 用，和微信/QQ 语音不是一回事。
- `漏网之鱼`：没有命中规则的流量；默认跟全局出口，也可以切 `DIRECT`。

## DNS 与隐私

| 查询类型 | 解析器 | 链路 |
|---|---|---|
| 国外域名 / `geolocation-!cn` | Cloudflare DoH `1.1.1.1` / `1.0.0.1` | 走全局出口 |
| `geosite:cn` / `.cn` | 阿里/腾讯 DoH | 国内直连 |
| private / 局域网 | `system` | 系统/路由器 DNS |
| 节点域名 | 阿里/腾讯 DoH | 启动代理 |
| 兜底 | 无 fallback | DoH 失败就失败，不回退运营商 DNS |

AI 分组只改变流量目标，不改变 DNS 解析路径。

脚本不会删除或改写订阅节点的协议字段，只给缺失 `udp` 的节点补 `udp:true`。订阅里的 `skip-cert-verify` 和明文 `proxy-provider` URL 会给出告警，但脚本不会自动改，避免破坏自签名节点或用户配置。

## 配置

| 常量 | 默认 | 说明 |
|---|---|---|
| `ENABLE_AI_GROUP` | `true` | 是否生成 `AI` 组 |
| `ENABLE_FAILOVER` | `false` | 是否生成 `故障转移` |
| `ALLOW_NTP_PORT_DIRECT` | `false` | 是否放行任意 `DST-PORT,123` 直连 |
| `PROBE_TIMEOUT` | `5000` | 健康检查超时，毫秒 |
| `FAILOVER_INTERVAL` | `300` | 开启故障转移后的检查间隔，秒 |
| `HEALTH_CHECK_EXPECTED_STATUS` | `*` | 组健康检查接受任意 HTTP 状态，和 FlClash 延迟测试一致 |
| `ICON_BASE` | jsDelivr Qure Color | 组图标前缀，可以换镜像 |
| `ICONS_ENABLED` | `true` | 改成 `false` 就不写图标 |
| `DNS_FOREIGN_DOH` | `1.1.1.1` / `1.0.0.1` | 国外 DoH，只用 Cloudflare |
| `DNS_DOMESTIC_DOH` | `223.5.5.5` / `1.12.12.12` | 国内 DoH |

## 版本记录

### v2.5.1（2026-12-16）

- 修复 OneDrive 直连分类与办公代理规则冲突：OneDrive/SharePoint 统一走主出口。
- 异常分支 emergency 配置加嵌套保护；CI 补跑 v2.5.1 自测；同步 Clash Verge v1.1.0 文件与文档。

### v2.5.0（2026-12-16）

- 兼容 FlClash v0.9.6 Concord 内核：移除 relay/smart 组残留，不支持的 SS 加密方式与悬空/循环 dialer 链自动排除。
- 隐私优先分流：银行、支付、交易所、医保、政务、运营商等高敏感应用强制直连；国内社交/购物/视频/学习直连；国内 AI 直连、海外 AI 走代理组；海外社交/媒体/工具走主出口。
- 上线前提：在 FlClash 访问控制中排除高敏感与国内应用，只勾选需要代理的海外应用；先用未登录目标测试直连，再使用真实业务。
- 无节点/异常时失败关闭：高敏感保持直连，其他流量拒绝，不自动换代理。
- 离线测试全过；Concord 真机加载与应用全覆盖未验证，导入后请按“客户端设置”与访问控制要求逐项验收。回滚可用 v2.3.0（Releases）。
- Clash Verge 分支仍为 v1.1.0，本次未同步。

### Clash Verge 分支 v1.1.1（2026-12-16）

- 修复 OneDrive/SharePoint 被 `GEOSITE,onedrive,DIRECT` 强制直连的冲突，统一走主出口。
- 补充 OneDrive 回归断言（Clash Verge 与 FlClash 共享测试）。

### Clash Verge 分支 v1.1.0（2026-12-15）

- 基于 FlClash v2.4.0 同步适配。
- 增加银行、Apple、校园和国内高频服务直连，以及学术/期刊/MOOC 代理规则。
- 新增默认关闭的 `ENABLE_ADBLOCK`；开启后 `category-ads-all` 规则会拒绝连接。

### Clash Verge 分支 v1.0.0

- 基于 FlClash v2.3.0 适配 Clash Verge Rev。
- 新增 Antigravity 域名和 AI 组路由。
- 不再强写 Clash Verge 设置页管理的 `mode`、`ipv6`、`unified-delay`、`tun.strict-route`。
- 保留 `external-controller-cors`。

### v2.4.0（2026-12-15）

- 增加银行、Apple、教育/校园、办公会议和国内高频服务直连，并将这些规则放在境外分类代理之前。
- 增加学术、期刊和 MOOC 代理规则，统一走主出口。
- 新增默认关闭的 `ENABLE_ADBLOCK`；开启后 `category-ads-all` 会被拒绝。

### v2.3.0

- 新增可选的 `AI` 业务组，默认跟全局出口，也可以切美国或直连。
- `WebRTC` 增加 `DIRECT` 成员，微信/QQ/企业微信域名在 WebRTC 端口规则之前直连。
- 默认关闭 `DST-PORT,123` 全量直连，只保留已知 NTP 域名。
- `enableUdp` 复用 `safeCopy`，补上 provider `override` 的原型污染测试。

### v2.2.0

- 去掉所有策略组名的 `FL-` 前缀。
- 默认手动单出口，自动故障转移改成可选项。
- 加上 Qure 图标、`地区-其他`、`expected-status: *`，并合并四个业务组和直连别名组。

### v2.1.0

- 策略组全部重建，默认单出口。
- 可选 `延迟优选`、`地区-*`，新增 `地区-其他`。
- DNS 严格失败关闭。

### v2.0.1

- TUN 私网路由白名单。
- 清理订阅里的入站服务字段和危险顶层字段。
- 顶层字段允许列表、DNS 缓存上限、明文 provider 告警、NTP 端口直连开关。

### v2.0.0

- 全量替换策略组和规则。
- 单出口 `select`、WebRTC 组、VoWiFi/IMS 组、DNS 硬化和 fake-ip。

## 常见问题

**AI 组选 `节点选择` 时还是单出口吗？**

是。AI 组第一项就是全局出口，保持这一项时和其他业务走同一个出口。只有切到 `地区-美国` 或 `DIRECT` 才会分叉。

**选了 AI 的美国组，IP 还会变吗？**

会。`AI` 组本身不自动换，但 `地区-美国` 是 `url-test`，会在美国节点里按延迟换 IP。需要固定美国 IP 时不要选它。

**节点挂了会自动切吗？**

默认不会。需要自动切换时把 `ENABLE_FAILOVER` 改成 `true`。开启后瞬时故障也可能触发切换，回切要等下一次健康检查（默认 300 秒），IP 会变。

**微信视频打不通怎么办？**

微信/QQ 的域名连接已经直连。如果语音还是不通，把 `WebRTC` 组切到 `DIRECT`。纯 IP/UDP 的媒体流不会命中域名规则。

**为什么 DNS 检测还是显示运营商？**

先确认系统私人 DNS 已关闭、FlClash 应用级 DNS 覆写为空、没有第二个 VPN 或旧脚本残留。脚本本身清空了 `fallback`，不会主动回退运营商 DNS。

**为什么默认不放行 UDP 123？**

`DST-PORT,123,DIRECT` 会让任何 App 借 UDP 123 绕过代理。默认只放行已知 NTP 域名；硬编码 IP 对时的设备出现时间漂移时，再把 `ALLOW_NTP_PORT_DIRECT` 改成 `true`。

## 开发和测试

```bash
node flclash-extend.test.js
node clash-verge-extend.test.js
```

期望输出 `ALL_RUNTIME_TESTS_PASS`。提交规范、版本发布流程见 [CONTRIBUTING.md](CONTRIBUTING.md)，安全问题见 [SECURITY.md](SECURITY.md)。

## 许可证

本项目使用 [GPL-3.0](LICENSE)。

Copyright (C) 2026 ice-fish9520。
