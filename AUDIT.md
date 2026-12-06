# FlClash 扩展脚本安全与可用性审计

> 审计对象：`flclash-extend-v2.3.0.js`（2133 行，70,395 字节）
> SHA-256：`0bdf7bd0d6501d00d8c3fdb6d616ac82f420108c184f334e10abb4ce2c2f6522`
> 审计日期：2026-12-06
> 审计视角：安全审计员 + 网络工程师
> 目标环境：FlClash 0.9.x / mihomo；国行 OPPO Reno / ColorOS
> 结论：**个人可用，建议完成真机验收后交付；v2.1.0 起默认手动单出口、故障转移可选；v2.2.0 移除组名前缀 `FL-`；v2.3.0 增加可选 AI 组、WebRTC DIRECT 成员和微信直连，默认关闭 UDP 123 全量直连。**

## 1. 执行摘要

### 1.1 本版的核心变化

本版放弃“保留订阅规则、在上面叠加自建组”的方案，综合三个参考脚本做全量替换：

- 取自 [Niklaus88/Clash-Config](https://raw.githubusercontent.com/Niklaus88/Clash-Config/main/clash-script.js)：全量替换、单出口 `select`、WebRTC 默认阻断；
- 取自 [FlClash-V61](https://cdn.jsdelivr.net/gh/Wuzhenshi8874/flclash-v-series@main/FlClash-V61.js)：`unified-delay`、`tcp-concurrent`、可选 `url-test` 延迟优选、CN 直连优先；
- 取自 [Perfect-Rules](https://raw.githubusercontent.com/n0de-sudo/Perfect-Rules/main/Clash/FlClash.js)：`keep-alive`、`profile.store-*`、fake-ip 兼容清单。

具体变化：

- 删除订阅自带 `proxy-groups`、`rules`、`rule-providers`、`geox-url`；
- 默认重建 6 个基础组（`节点选择`、`AI`、`延迟优选`、`WebRTC`、`语音通话`、`漏网之鱼`）+ 最多 12 个可选 `地区-*` 组（10 个具体地区 + 欧洲聚合 + 其他）：`延迟优选` 和地区组是 `lazy` 的 `url-test`，其余是 `select`；
- 除 `AI` 业务组外，所有代理路径默认收敛到 `节点选择`（`select`，手动选择），不自动切换，优先保证 IP 稳定；`AI` 默认第一项也是它，手动切到美国/DIRECT 时才分叉；
- `节点选择` 成员顺序为真实节点 → 地区组 → `延迟优选`，第一项是第一个真实节点；
- `ENABLE_FAILOVER=true` 时才额外生成 `故障转移`（`fallback`）：第一成员 `节点选择`，之后是真实节点和 provider；规则和兜底/WebRTC/语音组改为指向它。fallback 对瞬时故障会立即切换，回切要等下一个 300s 健康检查，且订阅重置时可能先跳到第一个真实节点；默认关闭；
- 流媒体/社交/下载的域名规则直接指向真正出口；AI 分类在 `ENABLE_AI_GROUP=true` 时指向独立 `AI` 组；不再生成四个只含单一成员的 `select` 组。`DIRECT` 直接用于直连规则和成员，不再生成额外的直连别名组；
- 所有 `select` / `url-test` 组（启用故障转移时还包括 `fallback`）写入 `empty-fallback: REJECT`：provider 拉取失败或组为空时拒绝，而不是回退 `COMPATIBLE`（等同直连），避免“代理挂了反而泄露真实 IP”；
- 规则全量内联：DNS 端点 → 国产 ROM NTP 直连 → 业务域名 → Google 代理 → 私有直连 → `.cn` 直连 → `geolocation-!cn` 代理 → CN 直连 → `MATCH` 兜底；Google 规则前置用于修复 Play 商店下载被误判直连；
- 业务域名补全常用海外 AI、流媒体、社交/通讯/办公、开发工具、云存储、APK/系统镜像；流媒体/社交/下载直接指向真正出口，AI 分类可指向独立 `AI` 组；
- 所有组写入 Qure `icon`；新增 `地区-其他` 收容未命中地区的节点；
- DNS 策略白名单：CN 固定国内 DoH、境外固定 Cloudflare、private/本地键固定 `system`，订阅自定义域名策略全部丢弃；`cache-max-size` 至少 4096。

这解决了上一版的核心网络问题：旧订阅规则仍指向旧组，导致不同域名命中不同组，出现两个出口 IP。v2.1.0 默认保持手动单出口，避免 fallback 的健康检查抖动、回切延迟和订阅重置造成 IP 跳变；需要自动故障转移时再显式开启。

### 1.2 评分

| 维度 | 评分 | 说明 |
|---|---:|---|
| 隐私/防泄漏 | 9.0/10 | DNS 只用 Cloudflare、无 fallback、策略白名单、默认单出口、WebRTC 默认跟随出口可切 DIRECT/阻断、组空时失败关闭 |
| 网络确定性 | 8.5/10 | 全量规则、默认单出口（AI 可手动分叉）；但故障切换会改变 IP，依赖 Geo 数据，CN 误判仍可能 |
| 可用性 | 8.5/10 | 默认手动单出口、IP 稳定；自动故障转移改为可选；可选 lazy `url-test` 和地区组；补全海外软件/下载域名与 NTP |
| 安全性 | 8.4/10 | copy-on-write、原型污染防护、DNS 策略白名单、无外部规则集 |
| 可维护性 | 7.5/10 | 结构清晰，但业务域名列表扩大到约 420 条规则，地区词表和 provider filter 增加维护面；订阅自定义规则仍全部失效 |
| 真机验证 | 6.0/10 | 尚无 OPPO Reno/ColorOS 真机回归 |
| **综合** | **8.6/10** | 架构正确，手动优先故障转移、隐私失败关闭和海外软件覆盖增强；剩余风险主要是真机兼容性和故障时 IP 变化 |

### 1.3 v2.1.0 / v2.2.0 / v2.3.0 增补（2026-12-06）

**变更：**

- v2.3.0：新增 `AI` 业务组（`select`）：成员 `节点选择` → `地区-美国`（存在时）→ `DIRECT`，默认第一项是全局出口；AI 分类域名指向它，其余业务仍走全局出口。只有手动切到美国/DIRECT 时才出现第二出口；`ENABLE_AI_GROUP=false` 可关闭；
- v2.3.0：`WebRTC` 组增加 `DIRECT` 成员；微信/QQ/企业微信域名放在 WebRTC 端口规则之前直连；`语音通话` 组仍只负责 ePDG/VoWiFi；
- v2.3.0：`ALLOW_NTP_PORT_DIRECT` 默认改为 `false`，关闭 UDP 123 全量直连；
- v2.3.0：`enableUdp` 复用 `safeCopy`，统一原型污染防护；
- v2.3.0：拒绝“sniffer session-id”建议——mihomo `sniffer` 没有该字段，随机值不会改变浏览器/TLS 指纹；
- v2.2.0：移除所有策略组名的 `FL-` 前缀，组名为 `节点选择`、`地区-*`、`延迟优选`、`AI`、`WebRTC`、`语音通话`、`漏网之鱼`；开启故障转移时是 `故障转移`。规则和成员引用同步；
- 默认不生成 `故障转移`：`节点选择`（`select`）直接作为出口，优先保证 IP 稳定；
- `ENABLE_FAILOVER=true` 时才新增 `故障转移`（`fallback`），第一成员是 `节点选择`；规则和兜底/WebRTC/语音组改为指向它；
- 新增 `地区-其他`，收容未命中具体地区且不属于欧洲聚合的节点；
- 所有组写入 Qure 彩色 `icon`；
- 新增 `ENABLE_FAILOVER` / `ICONS_ENABLED` 开关。

#### SEC-14 可选的自动故障转移（可用性 vs IP 稳定性）

- 机制：`fallback` 按声明顺序取第一个 `AliveForTestUrl()` 为真的成员；嵌套的 `select` 组由 mihomo 的 `CompatibleProvider` 健康检查，`URLTest` 走它当前选中的节点。
- 利：手动节点挂了自动切到下一个可用节点，恢复后自动切回；不需要进 FlClash 重选。
- 弊：切换/恢复都会改变出口 IP；`fallback` 只看可达性，不比延迟；开启后每个 `interval` 会探测全部成员，节点多时增加后台请求。
- **默认关闭的原因**：fallback 对瞬时故障（1 秒抖动、一次健康检查误判）会立即切换；回切只能等下一个健康检查周期（默认 300s）；订阅重置时嵌套组健康数据尚未就绪，也可能先跳到第一个真实节点。实测会出现“节点没真挂但 IP 跳了，5 分钟后才回来”，因此默认改回手动 `select`，把 IP 稳定放在自动恢复之前。
- **preferred 在 `节点选择` 上时仍被跳过**：`节点选择` 是 fallback 第一成员，`findAliveProxy` 第一次迭代就会检查它；只有 `AliveForTestUrl(节点选择) == false` 才会跳过。后面的第一个真实节点挂了只是让 fallback 继续落到更后面的节点，不是跳过 `节点选择` 的原因。内核 false、FlClash 绿色不一致，常见原因是健康检查 URL/状态码不一致（`204` 已改为 `*`）、嵌套地区组冷启动/健康数据未就绪（订阅重置时最明显）、或 FlClash 全局测试 URL 与 `HEALTH_CHECK_URL` 不同。
- **preferred 固定在原始节点的叠加问题**：如果 FlClash 把 `故障转移` 的 preferred 固定在“第一个真实节点”，该节点挂掉后 mihomo 会清掉 preferred 并继续向后扫，当前这次不会回头再看 `节点选择`；下一次拨号才重新从头判断，且要求 `节点选择` 的内核健康检查为 alive。
- 残余：依赖 mihomo 对“组成员是策略组”的健康检查实现；FlClash 0.9.x 需真机验收。

#### SEC-15 组图标（新增，纯展示）

- `icon` 是代理组通用字段，由 FlClash 客户端拉取 Qure PNG；脚本不发起网络请求。
- 供应链：`@master` 可变；生产环境可固定 commit 或换 `testingcf/fastly/gcore` 镜像；CDN 被墙只是不显示图标。
- 隐私：客户端会访问 jsDelivr，暴露“使用该脚本”的弱信号；不涉及节点名、密码或订阅内容。

#### SEC-16 “其他”组（新增，低风险）

- 内联：未命中具体地区且未命中欧洲聚合 → 其他；法国等只命中欧洲的节点留在 `地区-欧洲`。
- provider：`exclude-filter` 排除已知地区词和信息节点关键词；provider-only 可能为空，`empty-fallback: REJECT` 失败关闭。
- 残余：provider 名称无法枚举，排除规则是启发式；空组会导致选中时拒绝，不是泄漏。

#### SEC-17 组 URL 注册 provider 健康检查（确认）

- mihomo `parser.go` 的 `addTestUrlToProviders()` 会把组的 `url`/`expected-status`/`interval`/`filter` 注册到 `use` provider；脚本不重写 provider `health-check`。
- 残余：订阅显式关闭 provider 健康检查时，开启故障转移后的恢复能力变弱；脚本不强行覆盖用户配置。

#### SEC-18 健康检查状态码与 FlClash 不一致（v2.1.0 修复）

- 现象：FlClash 延迟测试显示 `节点选择` 115ms，但 `故障转移` 仍使用香港01；即使 `节点选择` 恢复也不回切。
- 根因：FlClash `core/delay.go` 的 `handleTestDelay` 使用 `anyDelayTestStatus`，任何 HTTP 状态都算成功；脚本的组健康检查固定 `expected-status: 204`。节点返回 200/301/403 时，FlClash UI 成功、mihomo 健康检查失败；日本组所有节点被标死 → `节点选择` 不健康 → fallback 使用第一个真实节点。FlClash 自己的 preferred/pin 状态还会保留在 UI 上，造成“节点选择明明成功”的错觉。
- 修复：`HEALTH_CHECK_EXPECTED_STATUS = '*'`，与 FlClash 对齐；连接失败/超时仍然判死。
- 残余：接受任意状态意味着返回错误页的节点也会被视为可达；需要严格 204 时可把常量改回 `'204'`，但要接受与 FlClash UI 不一致的误判。

#### SEC-19 AI 业务组与多出口（v2.3.0，新增，中风险）

- `AI` 是 `select`，成员 `节点选择` → `地区-美国`（存在时）→ `DIRECT`；默认第一项是全局出口，所以默认单出口。
- 手动切到 `地区-美国`/`DIRECT` 时，AI 与全局流量使用不同出口；这是有意设计，不视为泄漏或多出口 bug。
- 残余：`地区-美国` 是 `url-test`，选中后美国节点间会换 IP；provider-only 订阅拿不到节点名，AI 组没有 `地区-美国`。

#### SEC-20 WebRTC DIRECT 与微信/QQ 直连（v2.3.0，新增，低到中风险）

- `WebRTC` 成员增加 `DIRECT`，默认仍是 `节点选择` 优先；需要国产语音兼容时手动切 `DIRECT`，需要硬阻断时切 `REJECT-DROP`。
- 微信/QQ/企业微信域名规则放在 WebRTC 端口规则之前，减少域名连接被代理 UDP 影响。
- 残余：切 `DIRECT` 可能让 STUN 暴露真实公网 IP；微信/QQ 的纯 IP/UDP 媒体流不会命中域名规则。

#### SEC-21 NTP 默认关闭（v2.3.0，安全加固）

- `ALLOW_NTP_PORT_DIRECT` 默认 `false`，删除 `DST-PORT,123,DIRECT` 全量放行；已知 NTP 域名仍直连。
- 残余：使用硬编码 IP 对时的设备可能出现时间漂移；可显式打开开关或手动校准系统时间。

#### SEC-22 sniffer session-id（建议被拒绝）

- mihomo `sniffer` 只支持 `enable`、`force-dns-mapping`、`parse-pure-ip`、`override-destination`、`sniff`（HTTP/TLS/QUIC）、`force-domain`、`skip-domain`、`skip-src-address`、`skip-dst-address`，没有 session-id/session 字段。
- 写入随机值不会改变浏览器/TLS/HTTP 指纹，也无法规避银行风控；防指纹应在浏览器层处理。

**测试：** 20 个 Node 自测全部通过；新增 AI 组/开关、WebRTC DIRECT 成员、微信规则顺序、NTP 默认关闭、可选 fallback、图标、其他组断言。

## 2. 审计范围与方法

### 2.1 覆盖

- 脚本入口 `main(config)` 的输入/输出、异常路径；
- 策略组和规则全量替换；
- DNS 配置、`respect-rules`、`nameserver-policy`、fake-ip；
- TUN/sniffer 加固；
- WebRTC/STUN 处理；
- 订阅字段清理：`hosts`、`dns.listen`、`rule-providers`、`geox-url`；
- 信息节点过滤、节点名冲突、provider-only；
- Node 自测、模糊输入、性能基准。

### 2.2 未覆盖

- FlClash 真实 QuickJS 求值器差异；
- ColorOS 后台保活、VpnService、私人 DNS 实际行为；
- mihomo 对 `GEOSITE,geolocation-!cn`、`GEOIP,CN`、`IP-CIDR6` 的实际加载；
- 机场节点侧多入口/负载均衡；
- IPv6、WebRTC、银行 App、VoWiFi 真机实测；
- 第三方 `proxy-providers` 的恶意性。

## 3. 架构与数据流

### 3.1 输入

订阅配置对象，可能包含：

- `proxies` / `proxy-providers`
- 旧 `proxy-groups` / `rules` / `rule-providers`
- `dns` / `tun` / `sniffer` / `hosts`
- 恶意字段：`__proto__`、`constructor`、`prototype`

### 3.2 输出

- `proxy-groups`：默认 6 个基础组（`节点选择`、`AI`、`延迟优选`、`WebRTC`、`语音通话`、`漏网之鱼`；`延迟优选` 为 `url-test`，其余 `select`），外加最多 12 个可选 `url-test` 地区组（10 个具体地区 + 欧洲聚合 + 其他）；`ENABLE_FAILOVER=true` 时增加 `故障转移`（`fallback`）；具体地区组只在有内联节点命中时生成；
- `rules`：内联规则，最后一条 `MATCH,漏网之鱼`；
- `dns`：Cloudflare-only 国外 DoH + 国内 DoH + private system + `cache-algorithm=arc`；
- `tun`：`strict-route`、私网路由排除；
- `sniffer`：HTTP/TLS/QUIC 嗅探，`override-destination`；
- 性能字段：`unified-delay`、`tcp-concurrent`、`keep-alive-*`、`profile.store-*`、`ipv6=false`；
- 删除 `hosts`、`dns.listen`、`dns.hosts`、`fallback-filter`、`rule-providers`、`geox-url`；
- `proxies` 原样保留，只补缺失的 `udp:true`。

### 3.3 单出口路径

```
Claude / cleanup.io / ipify
        │
        ├─ 业务域名? → 节点选择（默认手动出口）
        └─ 未命中?   → GEOSITE,geolocation-!cn → 节点选择
                                      │
                                      └─ select：用户手动选中的同一个节点

ENABLE_FAILOVER=true 时，上面两个目标改为 故障转移：
  故障转移（fallback）→ 节点选择（健康时优先）→ 真实节点（失效时顺延）
```

DNS 查询：

```
国外域名 → Cloudflare DoH（1.1.1.1） → 规则命中 MATCH → 漏网之鱼 → 默认 节点选择（开启故障转移时是 故障转移）
```

这样 DNS 查询和网页请求默认使用同一个出口节点，避免“DNS 在台湾、网页在香港”。

## 4. 安全发现

### SEC-01 全量替换策略组/规则（设计变更，已接受）

**状态：** 按用户要求实施。

**利：**

- 彻底移除旧规则注入面；
- 消除“旧组 = 第二个出口”；
- 规则数量固定、可审计；
- 不再下载第三方 `rule-providers`。

**弊：**

- 订阅自带的游戏、银行、地区服务、流媒体专用规则全部失效；
- `rule-providers` 被删除后，依赖这些规则的用户会感觉“分流变笨”；
- `geox-url` 被删除后，订阅自定义 Geo 数据不再生效。

**结论：** 这是有意的隐私/确定性优先取舍；文档已明确。需要保留订阅规则的用户不应使用本版。

### SEC-02 DNS ECS 泄漏（已修复）

**旧问题：** 国外 DoH 包含 Google `8.8.8.8` / `8.8.4.4`。Google Public DNS 会发送 EDNS Client Subnet，检测站看到解析器机房子网，产生“DNS 定位到台湾/新加坡”的告警。

**修复：**

```js
const DNS_FOREIGN_DOH = [
  'https://1.1.1.1/dns-query',
  'https://1.0.0.1/dns-query',
];
```

Cloudflare 明确不发送 ECS；两个地址是同一 Anycast 服务的互备。

**残余：** 检测站仍可能显示 Cloudflare 解析器在海外机房，这是解析器位置，不是用户真实 IP。

### SEC-03 DNS 接管与失败关闭（已加固）

- `dns.enable=true`
- `ipv6=false`
- `respect-rules=true`
- `use-system-hosts=false`
- `direct-nameserver-follow-policy=true`
- `prefer-h3=false`、`cache-algorithm=arc`、`cache-max-size` 至少 4096
- `fallback=[]`
- 删除 `dns.listen`、`dns.hosts`、顶层 `hosts`、`fallback-filter`
- `fake-ip-range` 只允许 `198.18.0.0/15`、前缀 15–24
- `nameserver-policy` 白名单：只保留 `geosite:cn`、`geosite:private`、`geolocation-!cn` 和本地键；CN 固定国内 DoH、境外固定 Cloudflare、private/本地键固定 `system`，其他键丢弃
- `fake-ip-filter` 追加 NTP、系统连通性检测、Apple 推送、微信快速登录、小米推送等需要真实 IP 的域名；国产 ROM 时间服务器同时在规则层直连

**残余风险：**

- DoH 被封锁/代理全挂时，DNS 会失败而不是回退运营商；这是有意的失败关闭。
- FlClash 应用级 DNS 覆写仍优先于脚本；用户若在界面填 Google DNS，会重新引入 ECS。

### SEC-04 WebRTC（部分修复）

**本版行为：**

- STUN/TURN 端口 → `WebRTC`；
- 精确 STUN 域名（`stun.l.google.com` 等）→ `WebRTC`，不再使用 `DOMAIN-KEYWORD,stun`；
- `WebRTC` 默认跟随真正出口（默认 `节点选择`；开启故障转移时是 `故障转移`）；
- 需要硬阻断时手动切到 `REJECT-DROP`。

**能解决：**

- 公网 STUN 反射地址泄漏；
- 大部分 WebRTC 公网候选泄漏。

**不能解决：**

- 浏览器仍可能暴露 TUN 虚拟网卡地址 `198.18.0.1`；
- 这不是公网 IP，但网站可据此判断你开了 VPN；
- 脚本无法隐藏浏览器 host candidate；只能在浏览器关闭 WebRTC 或设置 `disable_non_proxied_udp`。

### SEC-05 多出口 IP（已修复）

**根因：**

- 旧版保留订阅规则，原规则目标仍是旧组；
- `AI` 旧版包含所有节点，可被单独选节点；
- `自动选择` 是 `url-test`，测速中途可能换节点。

**本版：**

- 删除旧规则/旧组；
- 默认所有代理路径指向 `节点选择`（`select`，手动选择），不自动切换；
- 所有域名规则直接指向真正出口，不再有按业务划分的 `select` 组；
- `ENABLE_FAILOVER=true` 时才改为指向 `故障转移`；它的第一成员是 `节点选择`，手动节点健康时优先，挂了按顺序切换；
- `延迟优选` 和 `地区-*` 仍是可选组，只有主动选它们才启用延迟择优；
- 地区组只进 `节点选择` 和 `AI`；其他规则不直接引用地区组，避免流媒体/社交各自选不同地区；AI 组是唯一允许单独选地区的业务组；
- `MATCH` 兜底是 `漏网之鱼 → 真正出口`；
- 国外/国内 DoH 端点有独立规则，即使 `漏网之鱼` 切直连也不会断开 DNS。

**残余：**

- 机场节点自身多入口负载均衡仍可能产生多个出口 IP；脚本无法改变。
- 默认模式不会自动切换；只有开启故障转移后，切换和恢复才会改变出口 IP。
- 用户主动选 `延迟优选` / `地区-*` 后，节点波动会换 IP；需要固定出口时不要选它们。
- 用户手动把 `漏网之鱼` 切到 `DIRECT` 时，未命中流量会直连；这是显式选择。
- 用户手动在 `节点选择` 换节点后，出口会变；这是预期行为。

### SEC-06 订阅字段清理（已加固）

删除：

- `hosts` / `dns.hosts`：防止域名劫持绕过 DNS；
- `dns.listen`：防止订阅开开放解析器/端口冲突；
- `fallback-filter`：fallback 已清空，保留它只会让配置语义混乱；
- `rule-providers`：规则已内联，避免无用下载和第三方供应链；
- `geox-url`：避免不可信 Geo 数据源。

**残余：**

- `proxy-providers` 仍会下载订阅提供的节点列表；这是必要功能，也是信任边界。
- `proxies` 的服务器、密码、协议参数仍由订阅控制；脚本不验证机场是否恶意。

### SEC-07 `udp:true`（低风险变更）

本版只给**未显式声明 `udp`** 的代理补 `udp:true`，不覆盖 `udp:false`。

**原因：** 让支持 UDP 但订阅漏写的节点可以承载 QUIC/WebRTC。

**残余：** 如果节点实际不支持 UDP，补 `udp:true` 可能让 UDP 流量失败；用户应在 `WebRTC` 需要通话时选择确认支持 UDP 的节点。

### SEC-08 Geo 数据依赖（中风险）

本版使用：

- `GEOSITE,geolocation-!cn`
- `GEOSITE,cn`
- `GEOIP,CN`

**风险：**

- FlClash 内置 Geo 数据缺失/过期时，规则可能不生效或加载失败；
- `GEOSITE,cn` 与 `GEOIP,CN` 不可能覆盖所有国内服务，可能出现误直连/误代理；
- `geolocation-!cn` 放在 CN 直连之前，部分“境外 geosite + 国内 CDN”的域名会走代理，速度可能下降，但隐私更好。

**建议：** 首次加载后检查 FlClash 日志是否有 `geosite`/`geoip` 相关错误；必要时更新 Geo 数据，但不要随便恢复订阅的 `geox-url`。

### SEC-09 自动切换（v2.1.0 默认关闭，可选开启）

默认出口是 `节点选择`（`select`），手动选择节点，不自动切换：

- 节点抖动、订阅重置、健康检查误判都不会改变 IP；
- `延迟优选` 和 `地区-*` 仍是可选的 `url-test`，只有主动选中才测速；
- 需要自动故障转移时把 `ENABLE_FAILOVER` 改为 `true`，才会生成 `故障转移`：
  - `url` gstatic、`expected-status: *`、`interval: 300`、`timeout: 5000`、`max-failed-times: 3`、`lazy: true`；
  - 手动节点健康时优先，挂了按真实节点顺序切到第一个可用，恢复后切回；
  - 切换/恢复会换 IP；瞬时故障会立即切换，回切要等下一个 300s 检查；订阅重置时也可能先跳到第一个真实节点。

**利：** 默认 IP 稳定；需要自动恢复时可显式开启。

**弊：** 开启后故障时 IP 会变；周期探测全部成员，节点多时耗电；fallback 不比延迟。

### SEC-10 地区自动组（新增，低到中风险）

本版最多增加 12 个地区组：10 个具体地区（香港、台湾、新加坡、日本、韩国、美国、英国、德国、加拿大、澳大利亚）+ 1 个欧洲聚合组 + 1 个其他；没有对应内联节点时具体地区组不生成。

**约束：**

- 只有内联节点名称命中该地区时才创建组，空组不交给内核；
- 具体地区按名称中最早出现的地区归类，一个节点只进入一个具体组，避免“香港中转美国”同时进入两个地区组；
- 欧洲是聚合组，不参与“一节点一地区”分类，会额外收集英国、德国、法国、荷兰等欧洲节点，因此允许与英国/德国具体组重叠；
- 短代码（`US`、`HK`、`DE` 等）使用边界匹配，`RUS` 不会命中 `US`，`node` 不会命中 `DE`；
- `provider` 节点只能通过 `filter`/`exclude-filter` 正则纳入；由于脚本阶段拿不到 provider 节点名，provider-only 订阅不生成具体地区组，但仍生成 `地区-其他`；
- 地区组只作为 `节点选择` 的成员，域名规则和兜底/WebRTC/语音组跟随真正出口（默认 `节点选择`），单出口不变；
- 地区组是 `lazy` `url-test`，`timeout: 5000`，不选不测速，选中后才会在地区内自动换节点；
- 组列表顺序默认是 `节点选择` → 地区组 → `延迟优选`；开启故障转移后是 `节点选择` → `故障转移` → 地区组 → `延迟优选`。`节点选择` 会前向引用后置定义的地区组，mihomo 在解析组之前会先做 `proxyGroupsDagSort` 拓扑排序，把被引用组排到引用者之前，所以后置引用不会导致 `not found`；`故障转移` 只引用已定义的 `节点选择` 和真实节点，不形成环。FlClash 的 `proxy.list` 又保留了脚本返回的原始组顺序，因此 UI 仍按脚本顺序显示。

**残余风险：**

- 节点名不等于真实出口：中转、家宽、混淆、双地区名称都可能误判；
- 欧洲组词表覆盖 20 多个国家，误判面比单个国家组更大；短代码 `EU/UK/GB/DE/FR/NL` 等仍按边界匹配；
- provider 的 `filter` 无法保证“一个节点只归一个地区”，同名多地区节点可能进入多个组；
- 选中地区组后，测速波动会换 IP，影响需要固定 IP 的 AI/银行/流媒体；
- 地区组的存在会让用户更容易误选自动组；文档已说明固定 IP 时选手动节点；
- 订阅更新后地区节点消失时，地区组会消失，已保存的选择可能回退到主组第一个节点；
- 旧版 FlClash/非 mihomo 分支如果不做 DAG 排序，前向组引用可能加载失败；本版目标是 FlClash 0.9.x 的 mihomo 内核，若换客户端需重新验收。

### SEC-11 浏览器指纹（超出脚本范围）

截图中的以下告警不是 DNS/VPN 泄漏：

- 系统时区 `Asia/Shanghai` ↔ 出口 `Asia/Hong_Kong`：浏览器指纹；
- 语言/系统特征与出口不一致：浏览器指纹；
- 邮件 rDNS 缺失、数据中心 IP：出口 IP 属性；
- 同一 IP 被不同 GeoIP 库标成 TW/HK：数据库差异；
- 本地直连探针显示宽带 IP：检测站故意发起的直连测试。

脚本无法修复这些；需要浏览器时区/语言隔离、住宅 IP、邮件中继或接受。

### SEC-12 组空失败关闭（新增，隐私加固）

mihomo 的组在 `GetProxies()` 返回空时，会使用 `empty-fallback`，默认是 `COMPATIBLE`（等同直连）。provider 拉取失败、订阅暂时为空、filter 不匹配时，如果组被规则引用，流量可能直接走真实 IP。本版给所有 `select` / `url-test` / `fallback` 组写入：

```yaml
empty-fallback: REJECT
```

**效果：**

- provider 故障时拒绝连接，而不是回退直连；
- 与 `fallback=[]` 的 DNS 失败关闭策略一致；
- FlClash 0.9.x 的 `ProxyGroup` schema 和 mihomo `GroupCommonOption` 都支持该字段，`REJECT` 是内核保留代理名，不需要额外定义。

**残余：**

- provider 刷新瞬间组可能短暂为空，表现为几秒连接失败；这是有意的可用性取舍；
- 如果用户把 `漏网之鱼` 手动切到 `DIRECT`，仍是显式直连，不受此保护。

### SEC-13 系统时间与 NTP（新增，功能修复）

NTP 走 UDP 123，大多数代理节点不转发 UDP 123。系统时间漂移会导致 TLS 证书校验失败，表现为海外 App 全部无法连接。本版把国产 ROM 已知时间服务器（OPPO/ColorOS、小米、华为/荣耀、一加、realme、魅族、vivo、阿里云、腾讯云）写入：

- `DOMAIN,<host>,DIRECT` 规则；
- `fake-ip-filter`，让这些域名返回真实 IP。

**边界：** 只放行明确列出的国产时间服务器，不放行 `DST-PORT,123`，也不把 `pool.ntp.org`、`time.google.com` 等境外 NTP 放直；境外 NTP 仍按普通规则走代理。NTP 是明文协议，直连会向对应厂商暴露时间查询和公网 IP；这是为保证系统时间正确、避免全量 TLS 失败而接受的低敏感度取舍。

## 5. 网络工程分析

### 5.1 DNS 路径

| 场景 | 解析器 | 链路 | 结果 |
|---|---|---|---|
| 国外域名 / `geolocation-!cn` | Cloudflare DoH | 代理 | 与网页同出口，无 ECS |
| CN 域名 / `.cn` | 阿里/腾讯 DoH | 直连 | 低延迟 |
| private/局域网 | system | 系统/路由器 | 本地可达 |
| 节点域名 | 阿里/腾讯 DoH | 直连 | 用于启动代理 |
| DoH 失败 | 无 fallback | 失败关闭 | 不回退运营商 |

DNS 解析结果使用 `cache-algorithm=arc`、`cache-max-size>=4096` 缓存；`profile.store-fake-ip` 让重启后复用 fake-ip，减少重复解析。

### 5.2 规则优先级

1. DNS 端点固定路由
2. 国产 ROM NTP 域名直连（默认不放行 `DST-PORT,123`）
3. 微信/QQ/企业微信域名直连
4. WebRTC 端口/精确 STUN 域名
5. AI 域名 → `AI`；流媒体/社交/下载业务域名 → 全局出口
6. `GEOSITE,google` 代理
7. 私有域名/IP、`GEOSITE,private`
8. `.cn` / `.中国` 后缀直连
9. `geolocation-!cn` 代理
10. CN 域名直连
11. CN IP 直连
12. `MATCH` 兜底

`GEOSITE,google` 放在 `.cn` / CN 直连之前，是为了避免 Play 商店的 `googleapis.com`、`gstatic.com`、`gvt1.com` 等下载域名被误判为国内直连；国行 ColorOS 上这通常表现为 Play 下载一直“等待中”。`geolocation-!cn` 在 CN 之前，是为了避免境外域名解析到国内 CDN 被 `GEOIP,CN` 误判直连。代价是少数 CN 服务可能被代理。`.cn` 后缀在它之前直连，减少国内域名的无谓代理。

NTP 规则放在业务域名之前，是为了让系统时间同步不被 Google/Microsoft/Apple 的 geosite 规则抢走；只匹配明确列出的国产时间服务器，不使用 `DST-PORT,123`，避免把任意 NTP 流量放直。业务域名扩展到约 420 条后，规则匹配仍是线性的字符串后缀比较；在手机 CPU 上这条开销远小于一次 DNS 或 TCP 握手，但确实增加了每次连接的分支数，属于“可用性换少量 CPU”的取舍。

### 5.3 IPv6

- 顶层 `ipv6=false`、`dns.ipv6=false`；
- 规则包含 `IP-CIDR6` 私网直连；
- 未检测到 IPv6 出口时，说明 TUN/运营商没有给 IPv6 或已屏蔽；
- 若检测到 IPv6 绕过，检查 FlClash TUN IPv6 设置和 Android APN。

### 5.4 延迟优化

- `unified-delay`：统一测速口径，避免不同节点延迟不可比；
- `tcp-concurrent`：并发建连，降低首次握手等待；
- `keep-alive-interval/idle`：复用连接，减少反复握手；
- `profile.store-selected/store-fake-ip`：重启后保留节点和 fake-ip；
- `dns.cache-algorithm=arc`、`dns.cache-max-size>=4096`：提高 DNS 缓存命中；
- `sniffer.override-destination`：嗅探后按域名匹配，避免 fake-ip 被 GEOIP 误判；
- `延迟优选` / `地区-*`：可选的 `lazy` `url-test`，`PROBE_TIMEOUT=5000`，主动选中才测速；内联节点按名称归类后只在地区内比较，provider 侧依赖 `filter`，无法保证严格单地区；
- `.cn` / `GEOSITE,private` 前置直连，减少国内流量的代理绕路。

### 5.5 多端点一致性

本版默认单出口。若仍出现两个原始 IP：

1. 先用 `api.ipify.org`、`ipinfo.io/json`、Cloudflare trace 对比原始 IP；
2. 同一 IP 不同国家 = GeoIP 库差异；
3. 不同 IP = 机场节点多入口/负载均衡，或用户手动选了 `延迟优选` / `地区-*`，或改了 `漏网之鱼`；
4. 换单入口节点复测；需要固定 IP 时在 `节点选择` 选具体节点，不要选自动组。

## 6. 与参考项目的对比

| 维度 | Niklaus88 | FlClash-V61 | Perfect-Rules | 本版 |
|---|---|---|---|---|
| 规则 | 全量替换 + 20+ 外部 provider | 341 个 provider + 大量内联 | 外部 provider | 全量替换 + 内联 |
| 策略组 | 多业务组 + `include-all` | 34 业务组 + 动态地区组 | 20+ 业务/地区组 | 默认 6 个基础组（含 AI）+ 最多 12 个地区组（含欧洲聚合/其他），域名规则默认指向手动出口 |
| 自动切换 | 全部 `select` | `url-test`/`fallback` 多 | 地区组 `url-test` | 默认手动 `select`；可选 `ENABLE_FAILOVER=true` 的 `fallback`、`延迟优选`、`地区-*` |
| 国外 DNS | Cloudflare + Google | Google + Cloudflare | Cloudflare + Google + fallback | 只用 Cloudflare |
| 国内 DNS | 阿里/腾讯 DoH | 阿里/腾讯 DoH | 阿里/腾讯 DoH | 阿里/腾讯 DoH |
| DNS 策略 | 仅 private,cn | 大量订阅策略 + Google | `geolocation-!cn` 等 | 白名单固定 CN/境外/private |
| DNS listen | `127.0.0.1:1053` | 保留/按需 | `0.0.0.0:53` | 删除 |
| 延迟优化 | 基础 | `unified-delay`/`tcp-concurrent`/自动组 | `unified-delay`/`tcp-concurrent`/keep-alive | 全部吸收 + 可选自动组 |
| 外部依赖 | provider + geox-url | 341 provider | provider | 无 |
| 适用 | 完整分流模板 | 功能全面、节点多 | 完整规则模板 | 单脚本、默认单出口（AI 可手动分叉）、低延迟、隐私优先 |

**结论：** 本版吸收三者的强项：Niklaus 的单出口/全量替换、V61 的延迟优化与 CN 直连、Perfect 的连接复用和 fake-ip 兼容清单；同时不照搬 Google ECS、外部规则集和开放 DNS 监听。功能覆盖不如 V61/Perfect 全（缺 Apple/Microsoft/Bilibili/广告过滤等），但依赖更少、出口更稳定、DNS 更可控。

## 7. 代码质量

| 项目 | 状态 |
|---|---|
| `main(config)` 入口与返回 | 通过 |
| copy-on-write，不修改输入 | 通过（测试覆盖 `udp` 路径） |
| 原型污染防护 | 通过 |
| 异常不向上 throw | 通过 |
| 日志不打印节点名/域名/密码 | 通过 |
| 规则目标合法性 | 通过（测试逐条校验） |
| 幂等 | 通过（重复执行不重复规则） |
| 无外部网络/eval/文件 | 通过 |
| 信息节点过滤 | 通过 |
| 节点名/组名冲突 | 通过 |
| 地区识别 / 空组防护 | 通过（中英文/国旗/短代码、`RUS` 不误判 `US`、单节点单地区、仅创建有命中组） |
| `url-test` 超时 | 通过（`PROBE_TIMEOUT=5000`，500ms 节点不被脚本排除） |
| 大输入告警 | 通过（>5000 节点） |
| 规则规模 | 固定约 420 条（业务域名扩展后），无动态膨胀 |
| DNS 策略白名单 | 通过（未知键/不安全值丢弃） |
| 组空失败关闭 | 通过（`empty-fallback: REJECT`） |
| NTP 直连边界 | 通过（仅国产 ROM 已知时间服务器，不放行任意 UDP 123） |
| 性能字段 | `unified-delay`/`tcp-concurrent`/keep-alive/store-*/cache-max-size |

## 8. 测试与性能

```text
ALL_RUNTIME_TESTS_PASS
```

- 20 个 Node 自测全部通过；新增 AI 组/开关、WebRTC DIRECT 成员、微信规则顺序、NTP 默认关闭、可选 fallback、图标、`地区-其他`、provider-only 其他断言；
- 2000 组随机配置模糊测试 0 次抛出；
- 800 节点 + 3000 条旧规则：约 3.6 ms/次（含地区名称扫描、图标和 `exclude-filter` 构造）；
- 新规则约 420 条，规则数量增加但仍在毫秒级脚本处理范围内；
- 默认没有故障转移后台探测；开启 `ENABLE_FAILOVER=true` 后，`故障转移` 使用时每 300s 探测全部成员；`延迟优选` / `地区-*` 仍是 `lazy`。

**未做：** FlClash 真机、ColorOS 后台、mihomo 实际加载、WebRTC 实测、IPv6 实测。

## 9. 交付意见

### 9.1 可以交付的条件

1. 用户接受“全量替换规则/组”，不再依赖订阅自定义分流；
2. 用户接受“手动优先 + 故障转移会改变出口 IP”；需要自动延迟优选时主动选 `延迟优选` 或 `地区-*`；
3. 完成 OPPO Reno/ColorOS 真机验收：
   - 私人 DNS 关闭；
   - TUN/规则模式；
   - DNS 不出现运营商解析器；
   - `api.ipify.org` / `ipinfo.io` / Cloudflare trace 原始 IP 一致；
   - 微信/支付宝/银行/国内视频正常；
   - WebRTC 不暴露真实公网 IP（`198.18.0.1` 可接受）；
   - 节点失效后自动切换、恢复后切回；
   - 后台保活、Wi-Fi/5G 切换正常。
4. 保留旧版脚本，出现兼容问题时能回滚。

### 9.2 不建议直接交付的情况

- 用户需要订阅自带的游戏/银行/地区分流；
- 用户需要 AI 以外的多个业务各自选不同地区（本版只给 AI 一个独立组）；
- 用户需要自动故障切换且完全不允许出口 IP 变化；
- 用户需要 Apple/Microsoft/Bilibili/广告过滤等完整规则集；
- 用户不接受 WebRTC 默认跟随代理出口（可手动切 DIRECT/REJECT-DROP）；
- 用户不愿做真机验收。

### 9.3 后续可选增强

1. **按需增加业务规则**：Google/Apple/Microsoft/Bilibili/广告过滤；规则仍指向真正出口（默认 `节点选择`），不要为它们单独建组或分配独立节点。
2. **provider-only 的具体地区组**：目前只能生成 `地区-其他`；如需按地区选择 provider 节点，可给每个地区组加 `use` + `filter`，但会与内联地区分类重复。
3. **Geo 数据自检**：日志检测 `GEOSITE`/`GEOIP` 加载失败，给出明确提示。
4. **WebRTC 浏览器指引**：在文档中给出 Chrome/Firefox 的设置路径。
5. **真机自动化**：记录 ColorOS 版本、FlClash 版本、TUN 堆栈、DNS 设置，形成回归清单。
6. **FlClash 延迟显示设置**：升级 0.9.2+ 并调大延迟测试超时；关闭“隐藏超时节点”。脚本只控制自动组健康检查超时（`PROBE_TIMEOUT=5000`），控制不了列表显示阈值。

## 10. 残余风险清单

| 风险 | 等级 | 处理 |
|---|---|---|
| AI 组切到美国/DIRECT 后出现第二出口 | 中 | 有意设计；保持 AI 组第一项（全局出口）即为单出口；文档明确多出口只影响 AI |
| AI 组选 `地区-美国` 后美国节点间换 IP | 中 | `地区-美国` 是 url-test；需要固定美国 IP 时不要选它或后续加固定节点子组 |
| WebRTC 切 DIRECT 后 STUN 可能暴露真实 IP | 中 | 默认仍代理优先；只在国产语音打不通时手动切 DIRECT |
| 微信/QQ 直连只覆盖域名连接 | 低 | 纯 IP/UDP 媒体流不会命中域名规则；需要时手动切 WebRTC 到 DIRECT |
| 关闭 UDP 123 全量直连后硬编码 IP 设备可能时间漂移 | 低 | 已知 NTP 域名仍直连；必要时打开 `ALLOW_NTP_PORT_DIRECT` 或手动校准 |
| 可选故障转移切换/恢复改变出口 IP | 中 | 默认关闭；开启后瞬时抖动也会立即切换，回切要等 300s；固定 IP 时保持 `ENABLE_FAILOVER=false` |
| 可选故障转移周期探测耗电/耗流量 | 中 | 默认不探测；开启后 `lazy` + `FAILOVER_INTERVAL=300`，可调到 600 |
| 嵌套 select 组健康检查依赖 mihomo 版本 | 中 | 已核对当前源码；FlClash 0.9.x 真机验收；默认关闭故障转移可规避 |
| 图标 CDN 被墙/离线/404 | 低 | 纯展示；`ICON_BASE` 换镜像或 `ICONS_ENABLED=false` |
| provider-only 的“其他”组为空 | 低 | `empty-fallback: REJECT`；默认选择固定到 `延迟优选` |
| 机场节点多入口导致多 IP | 中 | 换单入口节点；脚本无法修 |
| `GEOSITE`/`GEOIP` 数据缺失/误判 | 中 | 检查日志；必要时更新 Geo 数据 |
| 开启故障转移后回切延迟/订阅重置跳节点 | 中 | fallback 回切受 300s 健康检查限制；订阅重置时嵌套组健康数据未就绪可能先跳到第一个真实节点；默认关闭 |
| 选 `延迟优选` 后测速中途换 IP | 中 | 需要固定出口时不要选它 |
| 地区名称误判（中转/多地区/混淆名） | 中 | 地区组仅作可选项；优先使用单地区、命名清晰的节点 |
| 欧洲聚合组误判/覆盖面过大 | 中 | 词表覆盖 20 多国；不需要时不要选 `地区-欧洲` |
| Play 下载域名被 CN 规则误判直连 | 中 | 已前置 `GEOSITE,google`，并把 Play CDN 的业务规则指向真正出口；仍卡住时换节点/机场 |
| 旧客户端不做组 DAG 排序 | 低 | FlClash 0.9.x/mihomo 会先拓扑排序；换客户端时重新验收 |
| 选 `地区-*` 后测速换 IP | 中 | 需要固定 IP 时在 `节点选择` 选具体节点 |
| provider-only 订阅没有地区组 | 低 | 使用内联节点，或在 provider 侧手动选节点 |
| provider 刷新瞬间组为空被拒绝 | 低 | `empty-fallback: REJECT` 的预期失败关闭；provider 恢复后自动恢复 |
| NTP 直连向国产厂商暴露时间查询 | 低 | 只放行已知国产时间服务器；境外 NTP 仍走代理；NTP 本身为明文协议 |
| 地区组空组导致加载失败 | 低 | 已只创建有内联节点命中的组；不生成空组 |
| FlClash 列表隐藏超时/延迟测试超时 | 低 | 应用层显示设置，脚本不能改；关闭“隐藏超时节点”或调大延迟测试超时 |
| WebRTC `198.18.0.1` | 低 | 浏览器关闭 WebRTC；非公网 IP |
| 时区/语言指纹 | 低 | 浏览器隔离；脚本无法修 |
| 邮件 rDNS/数据中心 IP | 低 | 用邮箱服务/住宅 IP |
| `proxy-providers` 恶意节点 | 中 | 只使用可信机场；脚本不验证 |
| `udp:true` 导致不支持 UDP 的节点异常 | 低 | 需要 UDP 时选明确支持的节点 |
| `漏网之鱼` 被手动切 DIRECT | 低 | 用户显式选择；文档说明 |
| 全量替换导致订阅特殊分流失效 | 中 | 接受或改回参考项目的 rule-provider 方案 |

## 11. 结论

本版的核心网络问题——**旧规则导致多出口 IP**——已经从架构上消除：所有代理路径默认收敛到一个 `select` 主组，DNS 查询和网页请求走同一个节点。v2.3.0 的 `AI` 组是唯一允许手动分叉的业务组：保持第一项（全局出口）时仍是单出口；手动切到 `地区-美国`/`DIRECT` 时才会出现第二出口。DNS ECS 问题通过 Cloudflare-only 修复，DNS 策略也改为白名单，不再由订阅决定解析器；AI 分组不改变 DNS 路径。

延迟方面吸收了三个参考脚本的有效部分：CN 直连优先、`unified-delay`、`tcp-concurrent`、keep-alive、DNS 缓存、fake-ip 持久化，以及可选的 `延迟优选` / `地区-*`。v2.1.0 默认回到手动单出口：`节点选择` 直接作为出口，节点抖动、健康检查误判、订阅重置都不会跳 IP。v2.3.0 增加可选 `AI` 组、WebRTC `DIRECT` 成员和微信/QQ 域名直连，并把 UDP 123 全量直连改为默认关闭。自动故障转移保留为 `ENABLE_FAILOVER=true` 的可选项；开启后 fallback 对瞬时故障会立即切换、回切要等 300s，实测会造成 IP 跳变，因此不作为默认。它不是“全能模板”：全量替换会丢失订阅自定义分流，故障转移（开启时）会改变 IP，AI 分叉会有意产生第二出口，图标依赖客户端 CDN，时区/邮件/机房 IP 等告警超出脚本范围。对隐私优先、单出口、IP 稳定优先的个人用户，这是合理的取舍；对需要完整分流和自动容灾的用户，应使用参考项目的规则集方案或做二次开发。

**交付建议：** 先做真机验收，再长期使用；保留旧版回滚。
