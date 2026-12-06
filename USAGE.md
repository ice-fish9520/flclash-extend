# FlClash 扩展脚本使用文档

> 对象：`flclash-extend-v2.3.0.js`（2133 行，70,395 字节）
> SHA-256：`0bdf7bd0d6501d00d8c3fdb6d616ac82f420108c184f334e10abb4ce2c2f6522`
> 适用：FlClash 0.9.x + mihomo 内核；Android / Windows / macOS / Linux
> 验证基线：国行 OPPO Reno / ColorOS，单脚本

## 1. 这一版做了什么

一句话：**不再保留订阅自带的策略组和规则，全部重建；默认由 `节点选择`（`select`，手动选择）直接作为唯一出口，不自动切换，优先保证 IP 稳定；需要自动故障转移时把 `ENABLE_FAILOVER` 改为 `true`，才会生成 `故障转移`（`fallback`）。新增可选的 `AI` 业务组：默认跟随全局出口，手动切到 `地区-美国` 或 `DIRECT` 时只让 AI 流量单独出口。另提供可选的 `延迟优选`、按地区生成的 `地区-*`（含 `地区-其他`）和每个组的 Qure 图标。**

综合参考三个脚本后，本版的做法是：

- 取自 [Niklaus88/Clash-Config](https://raw.githubusercontent.com/Niklaus88/Clash-Config/main/clash-script.js)：全量替换、单出口 `select`、WebRTC 默认阻断；
- 取自 [FlClash-V61](https://cdn.jsdelivr.net/gh/Wuzhenshi8874/flclash-v-series@main/FlClash-V61.js)：`unified-delay`、`tcp-concurrent`、可选 `url-test` 延迟优选、CN 直连优先；
- 取自 [Perfect-Rules](https://raw.githubusercontent.com/n0de-sudo/Perfect-Rules/main/Clash/FlClash.js)：`keep-alive`、`profile.store-*`、fake-ip 兼容清单。

| 能力 | 本版行为 |
|---|---|
| 策略组 | 删除订阅旧组，只保留自建组；默认 `节点选择`（`select`）就是真正出口；组名不再带 `FL-` 前缀 |
| 手动优先 | 第一项是第一个真实节点；手动选中的节点一直使用，不自动切换，IP 稳定 |
| 自动故障转移（可选） | 默认关闭。`ENABLE_FAILOVER=true` 时才生成 `故障转移`（`fallback`）；对瞬时故障会立即切换，回切要等下一个 300s 健康检查，可能造成 IP 跳变 |
| AI 业务组（可选） | `AI` 是 `select` 组：成员为 `节点选择` → `地区-美国`（存在时）→ `DIRECT`，默认跟随全局出口；手动切到美国/DIRECT 时 AI 流量单独出口。`ENABLE_AI_GROUP=false` 可关闭 |
| 统一出口 | 默认所有业务域名、WebRTC、语音、兜底都指向真正出口（`节点选择`；开启故障转移时是 `故障转移`）。只有 AI 组被手动切到美国/DIRECT 时才会出现第二个出口 |
| 低延迟 | `延迟优选` 是 `lazy` 的 `url-test`，排在地区组之后；只有主动选它才自动测速换节点 |
| 地区选优 | 根据内联节点名称识别香港/台湾/新加坡/日本/韩国/美国/英国/德国/加拿大/澳大利亚/欧洲，生成可选的 `地区-*`；未命中具体地区且不属于欧洲的节点进入 `地区-其他` |
| 图标 | 每个组写入 Qure 彩色 PNG `icon`；由 FlClash 客户端拉取，脚本不联网；CDN 不可达时只是不显示 |
| 规则 | 删除订阅旧规则，规则全部内联重建；不再依赖 `rule-providers` |
| 国外域名 | `GEOSITE,geolocation-!cn → 节点选择` |
| 国内域名/IP | `.cn` 后缀、`GEOSITE,cn` / `GEOIP,CN → DIRECT` |
| 兜底 | `MATCH,漏网之鱼`，默认跟随 `节点选择` |
| 失败关闭 | 所有 `select` / `url-test` / `fallback` 组写入 `empty-fallback: REJECT`，provider 拉取失败或组为空时拒绝，而不是回退直连 |
| WebRTC | STUN/TURN 端口 → `WebRTC`；默认跟随 `节点选择`，可手动切 `DIRECT` 或 `REJECT-DROP`；微信/QQ 域名在端口规则之前直连 |
| DNS | 国外只走 Cloudflare DoH；CN 走国内 DoH；private/局域网走 `system`；清空 `fallback`；删除 `dns.listen`；AI/业务分组不改变 DNS 解析路径 |
| 系统时间 | 国产 ROM 已知 NTP 域名 → `DIRECT`；默认关闭 `DST-PORT,123` 全量直连，避免任意 App 借 UDP 123 绕过代理 |
| 海外软件 | AI/流媒体/社交/下载四类域名补全常用海外服务、开发工具、云存储、APK 镜像、系统镜像 |
| 性能 | `unified-delay`、`tcp-concurrent`、`keep-alive-*`、`profile.store-selected/store-fake-ip`、`dns.cache-algorithm=arc`、`dns.cache-max-size=4096` |
| 域名嗅探 | `sniffer` 开启，`force-dns-mapping`、`parse-pure-ip`、`override-destination`、HTTP/TLS/QUIC |
| 外部依赖 | 不下载 `rule-providers`，不写 `geox-url`；使用 FlClash 内置 Geo 数据；图标 URL 由客户端拉取 |
| 节点处理 | 不删除、不重命名节点；只给未显式声明 `udp` 的节点补 `udp:true` |

### 1.1 与参考脚本的有意差异

参考脚本会使用 Google DoH、外部 `rule-providers` 和 `geox-url`。本版没有照搬：

- **国外 DNS 只用 Cloudflare `1.1.1.1` / `1.0.0.1`**：Google Public DNS 会发送 EDNS Client Subnet（ECS），容易让检测站把解析器机房位置当成你的位置。Cloudflare 明确不发送 ECS。
- **不引入外部规则集**：避免第三方规则供应链、下载失败和额外隐私面；CN 直连依赖 `.cn` 后缀 + `GEOSITE,cn` + `GEOIP,CN` + 私有网段/后缀。
- **只补缺失的 `udp`**：不覆盖订阅显式 `udp:false`，避免把不支持 UDP 的节点强行打开。
- **保留 DNS 清理**：删除订阅 `hosts`、`dns.listen`、`dns.hosts`；`nameserver-policy` 只保留本地键和 `geosite:cn` / `geosite:private` / `geolocation-!cn`，其余键丢弃。
- **低延迟不做成默认自动切换**：`延迟优选` 和 `地区-*` 默认都不选，避免复现“测速中途换 IP”；需要时手动选。
- **默认不做自动故障转移**：`select` 组不会因为节点失效自动切换，所以短暂抖动、订阅重置、健康检查误判都不会改变出口 IP。节点真的挂了需要手动在 `节点选择` 里换节点；这是“IP 稳定优先”的取舍。
- **故障转移是可选项，不是默认**：`ENABLE_FAILOVER=true` 后才有 `故障转移`（`fallback`）。它按声明顺序取第一个可用节点，不比较延迟；对瞬时故障会立即切换，回切要等下一个健康检查周期，切换和恢复都会改变出口 IP。固定 IP 业务不要开启。
- **只给 AI 建独立组**：`AI` 是 `select`，默认第一项是全局出口，所以默认仍是单出口；手动切到 `地区-美国` 或 `DIRECT` 时，AI 流量单独出口。流媒体/社交/下载不建组，仍走全局出口。地区组只放进 `节点选择` 和 `AI`；provider-only 订阅在脚本阶段拿不到节点名，不强行生成具体地区组。
- **微信/QQ 域名直连**：`weixin.qq.com`、`qq.com`、`gtimg.cn` 等放在 WebRTC 端口规则之前直连，减少国产语音/视频被代理 UDP 影响；纯 IP/UDP 媒体流仍需把 `WebRTC` 组手动切到 `DIRECT`。
- **NTP 默认失败关闭**：只放行已知 NTP 域名直连，默认不再放行 `DST-PORT,123`；需要硬编码 IP 对时时再打开 `ALLOW_NTP_PORT_DIRECT`。
- **DNS 防泄漏不变**：AI/业务分组只改变流量目标，不改变 DNS 解析路径；国外 DoH 仍走 Cloudflare，CN 走国内 DoH，private 走 system，`fallback=[]`。
- **欧洲是聚合组**：`地区-欧洲` 覆盖英国、德国、法国、荷兰等欧洲节点，会与 `地区-英国` / `地区-德国` 重叠。具体国家组仍按“一个节点只归一个地区”分类，欧洲组只做额外聚合，不参与该分类；只命中欧洲的节点不会重复进入 `地区-其他`。
- **图标是客户端行为**：脚本只写 `icon` URL，FlClash 负责下载 Qure 图片；CDN 被墙、离线或图片 404 时只是不显示图标，不影响配置加载、规则和 DNS。生产环境可把 `ICON_BASE` 换成 `testingcf.jsdelivr.net` / `fastly.jsdelivr.net` / `gcore.jsdelivr.net`，或固定到某个 commit。

## 2. 安装

### 2.1 前置条件

1. FlClash 0.9.x（mihomo 内核）。
2. 订阅本身能正常导入；脚本不修复失效节点、过期订阅或机场侧封锁。
3. 只保留这一个会写 `proxy-groups` / `rules` / `dns` 的脚本。多个脚本会互相覆盖，尤其是 DNS/TUN 加固脚本。

### 2.2 导入

1. 打开 FlClash → 配置 → 扩展脚本。
2. 粘贴 `flclash-extend-v2.2.0.js` 全文。
3. 保存并刷新订阅，让脚本重新执行。
4. 完全断开 VPN 再重连，确保新规则加载。

### 2.3 放置位置

- 单脚本：直接使用。
- 多脚本：本脚本必须**最后执行**，因为它会全量替换策略组和规则。前面的脚本如果也写 `proxy-groups`/`rules`，会被本脚本覆盖。

## 3. 必做的客户端设置

脚本不能覆盖 FlClash 应用层设置。以下必须手动确认：

| 设置 | 要求 |
|---|---|
| 模式 | **规则（rule）**；全局模式下规则不生效 |
| TUN/VPN | 开启 |
| TUN 堆栈 | 默认即可；Android 推荐 `mixed`/`gvisor` 中能稳定工作的那个 |
| `dns-hijack` | `["any:53", "tcp://any:53"]` |
| 应用级 DNS 覆写 | 留空；不要在界面里填 `8.8.8.8`、`1.1.1.1` 等，否则会覆盖脚本 |
| 追加系统 DNS | 关闭 |
| IPv6 | 若不需要，关闭；脚本已关闭 DNS IPv6 |
| Android 访问控制 | 只勾选需要代理的 App；不要勾选电话/IMS/Wi-Fi Calling |

### 3.1 Android / OPPO / ColorOS 额外检查

1. 系统 **私人 DNS（Private DNS）关闭**。开启后会绕过 VPN 的 DNS 劫持。
2. FlClash 允许后台运行、关闭电池优化、允许自启动；在最近任务里锁定 FlClash。
3. 不要把电话/IMS/Wi-Fi Calling 放进 VPN；运营商 VoWiFi 走 IMS/IPsec，不是 WebRTC。
4. 银行、微信、支付宝、国内游戏如果异常，先把它们从 VPN 访问控制里排除，再测。
5. 如果状态栏显示 VPN 但 DNS 检测仍出现运营商 IP，优先检查私人 DNS 和应用级 DNS 覆写。

## 4. 生成的组

```
节点选择（select，手动选择 + 真正出口；所有可用节点 + proxy-provider + 地区组 + 延迟优选）
├── 地区-*（url-test，可选；仅当有内联节点命中时生成，最多 12 个）
│   ├── 香港 / 台湾 / 新加坡 / 日本 / 韩国 / 美国 / 英国 / 德国 / 加拿大 / 澳大利亚
│   ├── 欧洲（聚合组，覆盖全部欧洲节点，可与英国/德国组重叠）
│   └── 其他（未命中具体地区且不属于欧洲的节点）
├── 延迟优选（url-test，可选；lazy，只有选中才测速；排在地区组之后）
├── AI（select；节点选择 / 地区-美国 / DIRECT；默认第一项是全局出口）
├── WebRTC（select；节点选择 / DIRECT / REJECT-DROP）
├── 语音通话（select，DIRECT / 节点选择）
└── 漏网之鱼（select，节点选择 / DIRECT）
```

组列表顺序固定为：`节点选择` → 地区组（具体 → 欧洲 → 其他）→ `延迟优选` → `AI` → `WebRTC` → `语音通话` → `漏网之鱼`。`节点选择` 的成员顺序是：真实节点 → 地区组 → `延迟优选`；第一项始终是第一个真实节点，它是手动选择的默认值，不会周期性自动换节点。

开启 `ENABLE_FAILOVER=true` 后，会在 `节点选择` 之后插入 `故障转移`（`fallback`），成员顺序是 `节点选择` → 真实节点 → provider；规则和兜底/WebRTC/语音组改为指向 `故障转移`，`AI` 组第一项也变为 `故障转移`。默认关闭。

AI 分类的域名规则指向 `AI` 组；流媒体/社交/下载仍直接指向全局出口。`AI` 组默认第一项是全局出口，所以保持单出口；只有手动切到 `地区-美国` 或 `DIRECT` 时才会出现第二个出口。`DIRECT` 直接作为规则与 `语音通话`/`漏网之鱼` 的成员，不再生成额外的直连别名组。

所有 `select` / `url-test` / `fallback` 组都带 `empty-fallback: REJECT`。mihomo 在组没有可用成员时默认回退 `COMPATIBLE`（等同直连），provider 拉取失败时会导致真实 IP 裸奔；本版改为失败关闭：宁可短暂断网，也不回退直连。refresh provider 的瞬间如果组为空，可能出现几秒拒绝，这是预期行为。

具体地区组按名称中最早出现的地区标记归属，同一节点只进入一个具体地区组；`地区-欧洲` 是聚合组，不参与“一节点一地区”分类，只额外收集欧洲节点。识别词如下：

| 组名 | 识别示例 |
|---|---|
| `地区-香港` | `香港`、`Hong Kong`、`HK`、`🇭🇰` |
| `地区-台湾` | `台湾`、`台北`、`Taiwan`、`TW`、`🇹🇼` |
| `地区-新加坡` | `新加坡`、`狮城`、`Singapore`、`SG`、`🇸🇬` |
| `地区-日本` | `日本`、`东京`、`大阪`、`Japan`、`JP`、`🇯🇵` |
| `地区-韩国` | `韩国`、`首尔`、`Korea`、`KR`、`🇰🇷` |
| `地区-美国` | `美国`、`洛杉矶`、`圣何塞`、`US`、`USA`、`🇺🇸` |
| `地区-英国` | `英国`、`伦敦`、`UK`、`GB`、`🇬🇧` |
| `地区-德国` | `德国`、`法兰克福`、`Germany`、`DE`、`🇩🇪` |
| `地区-加拿大` | `加拿大`、`温哥华`、`多伦多`、`Canada`、`CA`、`🇨🇦` |
| `地区-澳大利亚` | `澳大利亚`、`澳洲`、`悉尼`、`Australia`、`AU`、`🇦🇺` |
| `地区-欧洲` | `欧洲`、`Europe`、`🇪🇺`，以及英国/德国/法国/荷兰/瑞士/瑞典/西班牙/意大利/波兰/奥地利/比利时/丹麦/挪威/芬兰/爱尔兰/葡萄牙/捷克/匈牙利/罗马尼亚/希腊等国家与城市名；短代码 `EU/UK/GB/DE/FR/NL/CH/SE/ES/PL/CZ/RO/GR/FI/DK/PT` |
| `地区-其他` | 未命中上述具体地区、也不属于欧洲聚合的节点，例如 `RUS 节点`、`Cache 节点`、`plus 节点`、`CN2 GIA`；provider-only 时用 `exclude-filter` 排除已知地区词后生成 |

短代码使用边界匹配，`RUS` 不会命中 `US`，`node` 不会命中 `DE`。节点名不含地区、只写中转/专线、或 provider-only 订阅的节点，不会生成对应具体地区组；内联节点会进入 `地区-其他`，provider 节点由 `exclude-filter` 决定。欧洲组同时覆盖英国/德国节点，因此选中它时可选范围比具体国家组大。

### 4.1 怎么换节点

- **换全局出口**：打开 `节点选择`，选一个节点。流媒体、社交、下载、兜底都跟随；`AI` 组默认第一项也是全局出口，所以默认同样跟随。
- **默认不会自动切换**：节点挂了、订阅重置、健康检查误判都不会改变出口 IP；需要手动在 `节点选择` 里换节点。这是 IP 稳定优先的默认行为。
- **想要最低延迟**：在 `节点选择` 里选 `延迟优选`。它只比较延迟，节点波动时可能换 IP；需要固定 IP 的 AI/银行业务不要选。
- **想按地区自动选**：在 `节点选择` 里选 `地区-香港` 等地区组。除 `AI` 组另行选择外，其他域名规则都跟着 `节点选择` 走；AI 保持默认时同一时刻仍只有一个出口。地区组内部是 `url-test`，会在该地区节点间自动换节点，需要固定 IP 时不要选。
- **地区组会随订阅变化**：更新订阅后某地区没有节点了，该地区组会消失；已保存的选择会回退到 `节点选择` 的第一个节点。
- **未识别地区的节点**：`RUS`、`Cache`、`plus`、`CN2 GIA` 等会进入 `地区-其他`；provider-only 时其他组可能为空，`empty-fallback: REJECT` 会拒绝，不会回退直连。
- **慢节点显示超时/被隐藏**：脚本的自动组健康检查超时已放宽到 `PROBE_TIMEOUT = 5000`（5 秒），500ms 节点不会被脚本的 `url-test` 排除。FlClash 列表里的“隐藏超时节点”是应用层显示筛选（代理页 → 更多 → 设置 → 筛选）；如果 500ms 节点被隐藏，先关掉这个开关，或在 FlClash 0.9.2+ 的设置里调大延迟测试超时。脚本不能改应用层显示阈值。
- **AI 单独走美国**：打开 `AI` 组，选 `地区-美国`。AI 域名会走美国，其他业务仍走 `节点选择`；此时是**多出口**，不是单出口。AI 组选回 `节点选择` 就恢复单出口。选 `DIRECT` 则 AI 直连。
- **AI 组没有 `地区-美国`**：说明订阅里没有可识别的美国内联节点，AI 组只有 `节点选择` 和 `DIRECT`。provider-only 订阅在脚本阶段拿不到节点名，也不会生成美国组。
- **AI 组是 select，不自动切**：`地区-美国` 本身是 `url-test`，选中它后会在美国节点间自动换 IP；需要固定美国 IP 时后续可加固定节点子组，当前先按地区组处理。
- **WebRTC / 微信语音**：`WebRTC` 默认跟随 `节点选择`；微信/QQ 域名已经在端口规则之前直连。如果语音仍打不通，把 `WebRTC` 切到 `DIRECT`；需要硬阻断时切到 `REJECT-DROP`。`语音通话` 组是 ePDG/VoWiFi（UDP 500/4500），不是微信/QQ。
- **让未命中流量直连**：把 `漏网之鱼` 切到 `DIRECT`；AI/流媒体等已命中的域名不受影响。国外 DoH 端点有独立规则，仍指向 `节点选择`，不会因为切到直连而断开。
- **固定 IP / 自动切换的取舍**：默认不自动切换；但如果手动选了 `延迟优选` / `地区-*`，这些组内部仍会按延迟自动换节点，需要严格固定 IP 时选手动单节点。
- **如何开启自动故障转移**：把脚本常量 `ENABLE_FAILOVER` 改为 `true`，重新保存并刷新订阅。规则和兜底/WebRTC/语音组会改为指向 `故障转移`。注意：fallback 对瞬时故障会立即切换，回切要等下一个 300s 健康检查；订阅重置时嵌套组的健康数据尚未就绪，也可能先跳到第一个真实节点。IP 稳定优先时不要开启。

### 4.2 信息节点

`剩余流量`、`套餐到期`、`官网入口`、`订阅` 等名称会从 `节点选择` 排除，但**不会从 `config.proxies` 删除**。`官网专线` 视为正常节点，不会被误杀。

## 5. 规则顺序

规则从脚本内联生成，顺序固定：

1. DNS 端点：`1.1.1.1` / `1.0.0.1 → 节点选择`；`223.5.5.5` / `1.12.12.12` / `119.29.29.29 → DIRECT`
2. 国产 ROM 已知 NTP 域名（`time.oplus.com`、`time.miui.com`、`time.huawei.com`、`ntp.aliyun.com` 等）→ `DIRECT`；默认不放行 `DST-PORT,123`
3. 微信/QQ/企业微信域名（`weixin.qq.com`、`qq.com`、`gtimg.cn` 等）→ `DIRECT`
4. `DST-PORT,3478/3479/5349/19302-19309 → WebRTC`
5. 精确 STUN 域名（`stun.l.google.com` 等）→ `WebRTC`
6. AI 分类域名 → `AI`；流媒体/社交/下载分类 → `节点选择`
7. `GEOSITE,google → 节点选择`
8. 私有域名后缀、`GEOSITE,private`、私有 IPv4/IPv6 CIDR → `DIRECT`
9. `.cn` / `.中国` 后缀 → `DIRECT`
10. `GEOSITE,geolocation-!cn → 节点选择`
11. `GEOSITE,cn → DIRECT`
12. `GEOIP,CN → DIRECT,no-resolve`
13. `MATCH,漏网之鱼`

关键点：

- 普通业务/兜底/WebRTC/语音的“走代理”目标默认是 `节点选择`；开启 `ENABLE_FAILOVER=true` 后改为 `故障转移`。`AI` 分类是唯一例外，指向 `AI` 组。
- `AI` 组默认第一项是全局出口，所以单出口不变；只有手动把 `AI` 切到 `地区-美国`/`DIRECT` 时，AI 才单独出口。
- 微信/QQ 域名规则放在 WebRTC 端口规则之前，避免国产语音的域名连接被 `DST-PORT,3478` 等规则送进代理；纯 IP/UDP 媒体流仍需手动切 `WebRTC` 到 `DIRECT`。
- DNS 端点规则放在最前，保证用户把 `漏网之鱼` 切直连时，国外 DoH 仍然走代理，不会 DNS 失败或回退；AI/业务分组不改变 DNS 解析路径。
- NTP 规则只放行国产 ROM 已知时间服务器，默认不放行任意 `DST-PORT,123`；NTP 是明文协议，这里的目标是保证系统时间正确，避免 TLS 证书校验失败，而不是把时间查询也送进代理。`ALLOW_NTP_PORT_DIRECT=true` 可恢复端口兜底。
- `GEOSITE,google` 放在 `.cn` / `GEOSITE,cn` / `GEOIP,CN` 之前，避免 Play 商店和 Google 服务被误判直连；这是国行 ColorOS 上 Play 下载卡“等待中”的常见原因。
- `geolocation-!cn` 放在 `GEOSITE,cn` / `GEOIP,CN` 之前，避免“境外域名解析到国内 CDN”被误判直连。
- `.cn` 后缀在 `geolocation-!cn` 之前直连，减少国内域名的规则匹配和代理绕路；业务域名规则仍在它之前。
- 业务域名优先于 CN 直连，确保 Claude、YouTube、GitHub 等不会被国内规则抢走。
- 只有一条 `MATCH`，不会出现旧规则在 `MATCH` 后面残留。

### 5.1 海外软件域名覆盖

`BUSINESS` 里的域名现在直接指向 `节点选择`，不再为每个分类建一个只含单一成员的 `select` 组；分类只用于生成规则，不会产生多出口。本版补充了常用但容易被 `GEOSITE,cn` / `GEOIP,CN` 误判或缺少显式规则的服务：

- AI：Copilot（含 GitHub Copilot 代理域名）、Sora、Character.AI、HuggingFace Spaces、Replicate、Fal、Together、Groq、Cohere、ElevenLabs、Suno、Runway、Luma、Pika、Civitai、Ollama、LM Studio、LiveKit（ChatGPT 语音）。
- 流媒体：SoundCloud、Deezer、Tidal、Pandora、iHeart、TuneIn、Audible、Hulu、Peacock、Paramount+、Crunchyroll、DAZN、BBC iPlayer、Kick、Rumble、Nebula、CuriosityStream、Amazon/Prime Video。
- 社交/通讯/办公：Signal、LINE、Naver、Kakao、Viber、Zoom、Slack、Webex、Microsoft Teams/Office/Outlook/OneDrive/SharePoint、Notion、Atlassian/Trello、Asana、Miro、Figma、Canva、LinkedIn、Pinterest、Snapchat、TikTok/CapCut、Threads、Bluesky、VK。
- 下载/开发：npm、Yarn、pnpm、crates.io、RubyGems、Packagist、Maven、Gradle、Go、Rust、Node.js、Deno、Bun、Python、Adoptium、Azul、SDKMAN、JetBrains、Visual Studio、GitHub Container Registry、Quay、GCR、Artifact Registry、Kubernetes registry、Helm、HashiCorp、Terraform、Vercel/Netlify/Cloudflare Pages/Workers、Supabase、Firebase、Heroku、Render、Railway、AWS/Azure 存储、MEGA、MediaFire、Dropbox、Box、pCloud、pixeldrain、Gofile、Catbox、R2、Backblaze B2、Wasabi、DigitalOcean Spaces、APK 镜像、Linux 发行版镜像等。

这些域名仍然是 `DOMAIN-SUFFIX` 精确后缀，不使用 `DOMAIN-KEYWORD`，避免宽泛匹配误伤国内域名。规则数量增加会增加每次连接的少量字符串匹配成本；当前约 420 条规则，在手机 CPU 上仍远小于一次 DNS/握手开销。如果某个域名没有列出，它仍会走 `GEOSITE,geolocation-!cn` 或 `MATCH,漏网之鱼`，默认仍是代理，不会因此直连。

## 6. DNS 解析路径

| 查询类型 | DNS 服务器 | 走哪条链路 |
|---|---|---|
| 国外域名 / `geolocation-!cn` | Cloudflare DoH `1.1.1.1` / `1.0.0.1` | 通过代理，遵守规则 |
| `geosite:cn`、`.cn` | 阿里/腾讯 DoH | 国内直连 |
| `geosite:private`、`+.lan`、`+.local` 等 | `system` | 系统/路由器 DNS |
| 节点域名 | 阿里/腾讯 DoH | 用于启动代理，不走代理 |
| 兜底 | 无 fallback | DoH 失败就失败，不回退运营商 DNS |

其他 DNS / 性能硬化：

- `dns.enable=true`、`ipv6=false`、`respect-rules=true`
- `use-system-hosts=false`、`direct-nameserver-follow-policy=true`
- `prefer-h3=false`、`cache-algorithm=arc`、`cache-max-size` 至少 4096（订阅显式更大值时保留）
- `fake-ip-range` 只接受 `198.18.0.0/15` 内、前缀 15–24；否则重置为 `198.18.0.1/16`
- 删除订阅 `dns.listen`、`dns.hosts`、顶层 `hosts`、`fallback-filter`
- `nameserver-policy` 只保留 `geosite:cn`、`geosite:private`、`geolocation-!cn` 和本地键；CN 固定国内 DoH、境外固定 Cloudflare、private/本地键固定 `system`，订阅写入的其他域名策略全部丢弃
- `fallback=[]`
- `fake-ip-filter` 追加 NTP、系统连通性检测、Apple 推送、微信快速登录、小米推送等需要真实 IP 的域名

### 6.1 为什么不用 Google DoH

Google Public DNS 会向权威 DNS 发送 ECS。检测站看到的是解析器所在子网/机房，不是你的真实 IP，但会显示“DNS 定位到台湾/新加坡”之类告警。Cloudflare 1.1.1.1 不发送 ECS，所以国外 DoH 只保留 Cloudflare。

## 7. 验收

### 7.1 单出口

1. 在 `节点选择` 手动选一个具体节点（不要选 `延迟优选`，否则测速中途可能换 IP）。
2. 确认 `节点选择` 是全局出口（默认没有 `故障转移`）；`AI` 组默认第一项也是 `节点选择`，所以 AI 规则虽然指向 `AI`，实际仍是同一个出口；直连规则目标是 `DIRECT`。
3. 分别访问：
   - `https://api.ipify.org`
   - `https://ipinfo.io/json`
   - `https://www.cloudflare.com/cdn-cgi/trace`
4. 三个结果里的原始 IP 应一致。
5. 默认模式：让节点短暂抖动或重置订阅，确认出口 IP 不跳；节点真正失效时需要手动在 `节点选择` 里换节点。
6. 可选模式：把 `ENABLE_FAILOVER` 改为 `true` 后再测失效/恢复；应看到切换到第一个可用节点，并在下一个 300s 健康检查后切回，同时接受切换期间 IP 变化。

如果原始 IP 一致，但检测站把同一个 IP 标成不同国家，这是 GeoIP 数据库差异，不是多出口。

如果换成一个节点后仍出现两个原始 IP，可能是机场节点本身做了多入口负载均衡；换一个单入口/独享节点再测。

### 7.2 DNS 不泄漏

- `dnsleaktest.com` / `ipleak.net`：不应出现中国大陆运营商 DNS。
- 出现 Cloudflare 的海外解析器 IP 是正常的；关键是没有运营商 DNS、没有 Google ECS 告警。
- 如果仍出现运营商 DNS：检查系统私人 DNS、FlClash 应用级 DNS 覆写、是否还有第二个 VPN/脚本。

### 7.3 真实 IP / WebRTC

- 检测站显示“真实 IP 未泄漏”即可。
- WebRTC 可能显示 `198.18.0.1`：这是 FlClash TUN 虚拟网卡地址，不是你的公网 IP。脚本不能隐藏它；要隐藏只能在浏览器关闭 WebRTC，或设置 `disable_non_proxied_udp`。
- `WebRTC` 默认跟随 `节点选择`；需要硬阻断 STUN 时切到 `REJECT-DROP`。
- “本地直连探针”显示你的宽带 IP，是检测站故意发起的直连测试，不是代理链路泄漏；如果要连它都隐藏，必须让所有浏览器流量强制代理，代价是 CN 直连策略失效。

### 7.4 国内 App

- 微信、支付宝、银行、国内视频、游戏应正常。
- 如果异常：确认目标域名/IP 命中 `GEOSITE,cn` 或 `GEOIP,CN`；必要时把该 App 排除出 VPN，或在 `BUSINESS`/规则里加直连例外。

## 8. 常见问题

**Q1：为什么只剩自建组，原订阅的组没了？**

本版全量替换策略组，避免旧规则把流量送到旧组造成多出口。原节点仍在 `config.proxies` 里，只是不再使用旧组名。

**Q2：有没有自动选择 / 故障转移 / 地区组？**

默认没有自动故障转移：`节点选择`（`select`）就是唯一出口，手动选中的节点一直使用，IP 稳定。`AI` 是唯一的业务分组，默认第一项也是全局出口，所以默认仍是单出口；手动切到 `地区-美国`/`DIRECT` 时 AI 才单独出口。`延迟优选` 是全节点测速，`地区-*` 按名称识别地区，另有一个覆盖全欧洲的 `地区-欧洲` 聚合组和一个兜底的 `地区-其他`。这些自动组仍是可选项；主动选 `url-test` 组后，测速波动可能换节点、换出口 IP；需要固定 IP 时选手动节点。需要自动故障转移时把 `ENABLE_FAILOVER` 改为 `true`，才会生成 `故障转移`（`fallback`）；它会对瞬时故障立即切换，回切要等下一个 300s 健康检查。

**Q3：`WebRTC` 默认走代理还是阻断？**

默认成员是 `[节点选择, DIRECT, REJECT-DROP]`，即跟随主出口，避免浏览器通话、在线面试、部分注册验证静默失败。需要硬阻断 STUN/TURN 时切到 `REJECT-DROP`；国产 App 语音打不通时切到 `DIRECT`；要浏览器通话时保持在 `节点选择`，并确保节点支持 UDP。微信/QQ/企业微信的域名连接已经在 WebRTC 端口规则之前直连。

**Q4：为什么 DNS 失败时不能上网？**

`fallback` 被清空，DoH 失败不会回退运营商 DNS。这是有意的“失败关闭”。恢复代理/网络，或临时停用脚本。

**Q5：为什么删除了 `rule-providers` / `geox-url`？**

规则已经全部内联，不需要外部规则集；删除 `geox-url` 避免订阅指定不可信 Geo 数据源。CN 直连使用 FlClash 内置 `GEOSITE,cn` / `GEOIP,CN`。

**Q6：同一个节点还是有两个 IP？**

先确认不是 GeoIP 库把同一 IP 标成两个国家，也不是把 `节点选择` 切到了 `延迟优选` / `地区-*`。若原始 IP 确实不同，通常是机场节点多入口负载均衡或中转池；脚本无法改变节点侧出口，换单入口节点。

**Q7：WebRTC 还是显示 `198.18.0.1`？**

这是 TUN 网卡地址，不是公网 IP。脚本无法隐藏；在浏览器关闭 WebRTC，或用支持 `disable_non_proxied_udp` 的浏览器。

**Q8：系统时区/语言告警怎么办？**

这是浏览器指纹，不是 DNS/VPN 泄漏。脚本不能修改系统时区。可在浏览器层做时区/语言隔离，或接受该告警。

**Q9：邮件 rDNS / 数据中心 IP 告警怎么办？**

只影响“用这个代理 IP 自建邮件服务器发信”。用 Gmail/企业邮箱不受影响；要自建邮件，需要带 PTR 的住宅/独享 IP，脚本做不到。

**Q10：想给不同业务分配不同节点怎么办？**

本版只给 `AI` 一个独立业务组，其余域名规则直接指向全局出口；AI 组默认也跟随全局出口，只有手动切到 `地区-美国`/`DIRECT` 时才分叉。需要更多业务分叉时，修改 `buildRules()`/`buildGroups()`，但这会进一步增加多出口。

**Q11：500ms 的节点显示超时或被隐藏，脚本能放宽吗？**

分两层：脚本的 `url-test` 健康检查超时已设为 `PROBE_TIMEOUT = 5000`，500ms 节点本身不会被脚本排除；FlClash 列表的“隐藏超时节点”和延迟测试超时是应用层设置，脚本改不了。到“代理页 → 更多 → 设置 → 筛选”关闭“隐藏超时节点”；FlClash 0.9.2+ 还可在应用设置里调大延迟测试超时。若关闭后仍显示超时，检查测试 URL、节点是否真的可用，或是否为批量测速误报。

**Q12：脚本能彻底解决 WebRTC 泄漏吗？**

**不能彻底解决。** 脚本能做的只有规则层处理：默认把 STUN/TURN 端口和精确 STUN 域名送进 `WebRTC`，并让 `WebRTC` 跟随 `节点选择`；需要硬阻断时切到 `REJECT-DROP`。但浏览器仍可能在本地生成 host candidate（局域网地址、TUN 地址 `198.18.0.1` 或 mDNS 主机名），这部分不经过 mihomo 规则，脚本无法控制。要接近“不泄漏”，必须在浏览器层关闭 WebRTC，或使用支持 `disable_non_proxied_udp` / ICE 仅走代理的浏览器策略；Android 上的常见浏览器并不都提供这个开关。因此本脚本的定位是“阻断直连泄漏、保证默认不上报真实公网 IP”，不是“修复 WebRTC 本身”。

**Q13：Play 商店下载一直卡在“等待中”怎么办？**

优先确认脚本已更新到包含 Play 规则的版本，并刷新订阅、完全断开 VPN 再重连。本版已把 `play.google.com`、`play.googleapis.com`、`android.clients.google.com`、`dl.google.com`、`gvt1.com`、`gvt2.com`、`gstatic.com`、`googleapis.com`、`android.com` 的业务规则指向 `节点选择`，并在 CN 直连规则之前加入 `GEOSITE,google → 节点选择`，避免 Play 下载 CDN 被 `GEOSITE,cn` / `GEOIP,CN` 误判直连。若仍卡住，检查 `节点选择` 是否选了一个可用节点（不要选已失效节点），并确认系统没有启用私人 DNS 或 FlClash 应用级 DNS 覆写。部分机场会阻断 Google Play 下载，换一个节点或机场再测。

**Q14：为什么海外 App 突然全部报证书错误/连接失败？**

先看系统时间是否准确。NTP 使用 UDP 123，大多数代理节点不转发 UDP 123；如果系统时间漂移，TLS 证书校验会失败，表现像“所有海外 App 同时坏了”。本版把 ColorOS/OPPO、小米、华为/荣耀、一加、realme、魅族、vivo、阿里云、腾讯云等已知国产时间服务器放进 `DIRECT`，并加入 `fake-ip-filter`，保证系统时间能同步。境外 NTP（如 `pool.ntp.org`、`time.google.com`）没有放直，仍按规则走代理；如果某个境外 NTP 在代理下不通，系统通常还有国产时间源兜底。

**Q15：为什么 provider 刷新时会出现几秒“全部超时”？**

本版给所有组加了 `empty-fallback: REJECT`。mihomo 默认在组没有成员时回退 `COMPATIBLE`（等同直连），provider 拉取失败或节点列表暂时为空时会泄露真实 IP。现在改为失败关闭：provider 刷新瞬间可能短暂拒绝连接，等 provider 恢复后自动恢复。这是有意的隐私取舍，不是 bug。

**Q16：为什么出口 IP 会变，过一会又变回去？**

默认模式不会自动切换，IP 只会因为你在 `节点选择` 里手动换节点而变；订阅重置、短暂抖动、健康检查误判都不会跳 IP。只有在 `ENABLE_FAILOVER=true` 时，fallback 才会在节点失联后切换、恢复后切回，IP 会变两次；需要严格固定 IP 时不要开启，也不要选 `延迟优选` / `地区-*`。

**Q17：分组图标不显示怎么办？**

图标由 FlClash 客户端从 jsDelivr 拉取，脚本本身不下载。CDN 被墙、离线或图片 404 时只是不显示图标，不影响分组和分流。可以把脚本里的 `ICON_BASE` 换成 `https://testingcf.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/`、`fastly` 或 `gcore` 镜像；不需要图标时把 `ICONS_ENABLED` 改为 `false`。

**Q18：`地区-其他` 是什么？**

它收容没有命中任何具体地区、也不属于欧洲聚合的节点，例如 `RUS 节点`、`Cache 节点`、`plus 节点`、`CN2 GIA`。法国等只命中欧洲的节点留在 `地区-欧洲`，不会重复进入其他。provider 节点由 `exclude-filter` 排除已知地区词后进入；没有未分类节点且没有 provider 时不生成该组。

**Q19：provider-only 为什么没有地区组 / 其他组为空？**

脚本阶段拿不到 provider 节点名，无法按名称生成具体地区组；`地区-其他` 仍会生成，并用 `exclude-filter` 过滤，如果 provider 节点全被地区词命中就会为空，`empty-fallback: REJECT` 会拒绝而不是直连。`节点选择` 的默认选择这时会固定到 `延迟优选`。

**Q20：如何开启/关闭自动故障转移？**

默认关闭。把 `ENABLE_FAILOVER` 改为 `true` 才生成 `故障转移`，规则和兜底/WebRTC/语音组改为指向它；改回 `false` 就恢复手动单出口。开启前请接受：fallback 对瞬时故障会立即切换，回切要等下一个 300s 健康检查；订阅重置时嵌套组健康数据尚未就绪，也可能先跳到第一个真实节点，造成 IP 跳变。

**Q21：开启故障转移后，FlClash 显示 `节点选择` 有延迟，但实际用了别的节点且不回切？**

先确认脚本包含 `HEALTH_CHECK_EXPECTED_STATUS = '*'`。旧逻辑要求健康检查返回 204，而 FlClash 的延迟测试接受任意 HTTP 状态；节点返回 200/301/403 时会出现“UI 成功、内核判死”，日本组所有节点被标死 → `节点选择` 不健康 → fallback 用第一个可用真实节点，恢复后也不回切。v2.1.0 默认关闭故障转移，就是为了避免这类 IP 跳变。

如果仍开启故障转移，再看 `故障转移` 成员上的蓝色图钉：这是 FlClash 的 “preferred” 固定成员，不是脚本的选择。点一次成员会固定它，再点同一成员才会取消。如果图钉固定在某个原始节点上，fallback 会优先用它，即使 `节点选择` 健康；需要回到 `节点选择` 时把图钉取消。脚本无法清除 FlClash 自己保存的 preferred 状态。

如果图钉在 `节点选择` 上，它本来就是 fallback 的第一成员：内核的 `findAliveProxy` 第一次迭代就会检查它；只要 `AliveForTestUrl` 为 true，就直接返回它，根本不会再看后面的真实节点。它被跳过只说明内核把它判成了 false；第二个真实节点挂了只是让它继续落到更后面的节点，不是跳过 `节点选择` 的原因。

内核 false、FlClash 绿色不一致，常见原因是：健康检查状态码/URL 不一致（`204` 已改为 `*`）、嵌套地区组冷启动或健康数据未就绪（订阅重置时最明显）、或 FlClash 的全局测试 URL 与 `HEALTH_CHECK_URL` 不同。默认关闭故障转移后，这些问题都不再影响出口。

另一种独立情况：如果图钉固定在某个原始节点上，fallback 会优先用那个节点；该节点挂掉后，mihomo 会清掉 preferred 并继续向后扫，当前这次不会回头再看 `节点选择`，下一次拨号才会重新从头判断。

**Q22：`AI` 组选 `节点选择` 时还是单出口吗？**

是。`AI` 是 `select`，默认第一项就是 `节点选择`（开启故障转移时是 `故障转移`）；只要 AI 组保持这一项，AI 域名和其他业务走同一个出口，仍是单出口。只有把 AI 组切到 `地区-美国` 或 `DIRECT` 时，AI 才会单独出口。

**Q23：AI 组选 `地区-美国` 后 IP 还会变吗？**

会。`AI` 组本身是 `select`，不会自动换；但成员 `地区-美国` 是 `url-test`，选中它后会在美国节点间按延迟换 IP。需要固定美国 IP 时，后续可以加一个固定的美国节点子组；当前先按地区组处理。

**Q24：微信/QQ 语音走哪里？**

微信/QQ/企业微信的域名连接在 WebRTC 端口规则之前直连；纯 IP/UDP 的媒体流不会命中域名规则，如果语音仍不通，把 `WebRTC` 组切到 `DIRECT`。`语音通话` 组是 ePDG/VoWiFi（UDP 500/4500、3gppnetwork.org），不是微信/QQ。

**Q25：为什么默认不再放行 UDP 123？**

`DST-PORT,123,DIRECT` 会让任何 App 借 UDP 123 绕过代理泄漏真实 IP。v2.3.0 默认关闭，只保留已知 NTP 域名直连；如果设备用硬编码 IP 对时导致时间漂移，把 `ALLOW_NTP_PORT_DIRECT` 改为 `true`。

**Q26：能在 sniffer 里加 Session ID 防追踪吗？**

不能。mihomo 的 `sniffer` 没有 session-id/session 字段，只支持 `enable`、`force-dns-mapping`、`parse-pure-ip`、`override-destination`、`sniff`、`force-domain`、`skip-domain`、`skip-src-address`、`skip-dst-address`。写随机值会被忽略或触发未知字段；它也不会改变浏览器/TLS/HTTP 指纹。防指纹应在浏览器层处理。

## 9. 配置项

| 常量 | 默认 | 说明 |
|---|---|---|
| `DNS_DOMESTIC_DOH` | 223.5.5.5 / 1.12.12.12 | 国内 DoH |
| `DNS_FOREIGN_DOH` | 1.1.1.1 / 1.0.0.1 | 国外 DoH，只用 Cloudflare |
| `DNS_DOMESTIC_PLAIN` | 223.5.5.5 / 119.29.29.29 | bootstrap DNS |
| `DEFAULT_FAKE_IP_RANGE` | `198.18.0.1/16` | 安全 fake-ip 段 |
| `WEBRTC_PORTS` | 3478/3479/5349/19302-19309 | 送入 `WebRTC` |
| `WECHAT_DIRECT_DOMAINS` | 微信/QQ/企业微信域名 | 放在 WebRTC 端口规则之前直连 |
| `ALLOW_NTP_PORT_DIRECT` | `false` | 是否放行任意 `DST-PORT,123` 直连；默认关闭以避免 UDP 123 绕过代理 |
| `AUTO` | `延迟优选` | 可选 `url-test` 组名 |
| `AI` | `AI` | 可选 `select` 业务组；成员为 全局出口 / 地区-美国 / DIRECT |
| `ENABLE_AI_GROUP` | `true` | 改为 `false` 不生成 AI 组，AI 域名回到全局出口 |
| `FAILOVER` | `故障转移` | 可选 `fallback` 出口组；仅在 `ENABLE_FAILOVER=true` 时生成 |
| `ENABLE_FAILOVER` | `false` | 默认关闭，优先保证 IP 稳定；改为 `true` 才启用自动故障转移 |
| `FAILOVER_INTERVAL` | `300` | 启用故障转移时的健康检查间隔（秒）；回切也受它限制 |
| `FAILOVER_MAX_FAILED` | `3` | 连续连接失败次数，达到后强制复检 |
| `HEALTH_CHECK_URL` | `https://www.gstatic.com/generate_204` | 组/故障转移健康检查地址 |
| `HEALTH_CHECK_EXPECTED_STATUS` | `*` | 健康检查接受任意 HTTP 响应，与 FlClash 延迟测试一致；写死 `204` 会把返回 200/301 的可用节点误判为死 |
| `OTHER_REGION` | `地区-其他` | 未分类节点的兜底地区组 |
| `ICON_BASE` | jsDelivr Qure Color | 组图标 URL 前缀；可换镜像 |
| `ICONS_ENABLED` | `true` | 改为 `false` 不写 `icon` 字段 |
| `PROBE_TIMEOUT` | `5000` | `url-test`/`fallback` 健康检查超时（毫秒）；放宽慢但可用的节点 |
| `REGION_DEFS` | 10 个具体地区 + 1 个欧洲聚合 | 地区识别词表；只创建有内联节点命中的具体地区组 |
| `BUSINESS` | AI/流媒体/社交/下载 | 业务域名列表，见 5.1 |
| `NTP_DIRECT_DOMAINS` | 国产 ROM 已知时间服务器 | 只放行这些 NTP 域名直连，避免 UDP 123 被代理丢弃导致 TLS 时间错误 |
| `PRIVATE_CIDRS` | 私网/回环/链路本地/组播 | 直连并写入 TUN 排除路由 |
| `INFO_NODE_PATTERNS` / `INFO_NODE_EXACT` | 流量/到期/官网等 | 只从组里排除，不删除节点 |
| `MAX_NODES_WARN` | 5000 | 只告警，不截断 |
| `DEBUG` | `false` | 打开后输出统计，不打印节点名 |

## 10. 性能与安全

- 800 节点 + 3000 条旧规则的基准约 **3.6 ms/次**（含地区名称扫描、图标和 `exclude-filter` 构造）；本版新规则约 420 条，实际加载仍远快于一次 DNS/握手。
- 默认没有故障转移后台探测：`节点选择` 是 `select`，不自动健康检查；只有你主动选 `延迟优选` / `地区-*` 时才按需测速。开启 `ENABLE_FAILOVER=true` 后，`故障转移` 在使用时每个 `FAILOVER_INTERVAL` 检查一次成员（内联节点 + provider 节点），节点多时会增加后台请求，介意耗电可把间隔调到 600。
- 健康检查使用 `expected-status: '*'`，与 FlClash 的延迟测试（任何 HTTP 状态都算成功）一致。如果写死 `204`，返回 200/301/403 的节点会在 FlClash 显示成功、却被组健康检查判死；开启故障转移时会表现为“UI 显示节点选择正常，但 fallback 切到别的节点且不回切”。连接失败/超时仍然判死。
- `延迟优选` 和 `地区-*` 仍是 `lazy`，只有选中时才测速，减少后台唤醒和电量消耗。
- `AI` 是 `select`，不产生后台测速；默认第一项是全局出口，所以默认仍是单出口。只有手动切到 `地区-美国`（url-test）时，AI 才会自动换 IP。
- 微信/QQ 域名直连规则只增加少量 `DOMAIN-SUFFIX` 匹配；没有额外 DNS 或网络请求。
- 默认关闭 `DST-PORT,123` 全量直连，避免任意 App 借 UDP 123 绕过代理；已知 NTP 域名仍直连。
- DNS 防泄漏不因 AI/业务分组改变：AI 组只改流量目标，不改变 `nameserver-policy`、`fallback=[]` 或 DoH 路径。
- 地区组只为有内联节点命中的地区创建，最多 12 个（10 个具体地区 + 欧洲聚合 + 其他）；不会出现空 `url-test` 组导致内核加载失败。其他组在 provider-only 下可能没有可用成员，由 `empty-fallback: REJECT` 兜住。
- 图标只写 URL，不产生脚本侧网络请求；FlClash 客户端按 `icon` 拉取，CDN 不可达时不影响加载。
- 开启 `unified-delay`、`tcp-concurrent`、`keep-alive`、`profile.store-selected/store-fake-ip`、`dns.cache-algorithm=arc`、`dns.cache-max-size>=4096`，减少握手、重连和重复解析。
- 无外部规则集下载，减少启动等待和供应链面。
- copy-on-write：不修改调用方传入的 `config`；跳过 `__proto__`/`constructor`/`prototype`。
- 不发起网络请求，不使用 `eval`/`Function`，不读取文件。
- 日志不打印节点名、域名、密码。
- 失败安全：不向上 `throw`；异常时返回已加固副本。
- 仍属于信任边界的内容：`proxies` / `proxy-providers` 的服务器、密码、协议参数由订阅控制；脚本不改协议字段，但无法验证机场是否恶意。

## 11. 回滚

1. 删除扩展脚本，保存并刷新订阅。
2. 重新选择订阅自带策略组/规则。
3. 检查 FlClash 应用级 DNS/TUN 设置没有被旧脚本残留影响。

建议保留上一版脚本和本文档，出现兼容问题时可以快速切回。

## 12. 自测

```bash
node flclash-extend.test.js
# 期望：ALL_RUNTIME_TESTS_PASS
```

当前 20 个测试覆盖：

- 默认手动单出口：`节点选择` 是真正出口，没有 `故障转移`
- 可选的 `故障转移`（`fallback`）成员顺序、健康检查参数、无 `tolerance`
- `AI` 组默认跟随全局出口；有/无 `地区-美国` 的成员顺序；`ENABLE_AI_GROUP=false` 回到单出口
- WebRTC 包含 `DIRECT` 成员；微信/QQ 直连规则位于 WebRTC 端口规则之前
- `ALLOW_NTP_PORT_DIRECT=false` 默认不放行 `DST-PORT,123`，opt-in 时恢复
- 所有组带 Qure `icon`，`节点选择` / `AI` / `地区-其他` / 地区组映射正确
- `地区-其他` 内联语义（`RUS/Cache/plus` 进入，法国留在欧洲）、provider `exclude-filter`、无空组
- 全量替换旧组/旧规则/旧规则集
- 单出口组结构（AI 以外的域名规则和兜底/WebRTC/语音组只跟随 `节点选择`）与可选 `延迟优选`
- `url-test` 健康检查超时为 5000ms
- 所有 `select` / `url-test` / `fallback` 组 `empty-fallback: REJECT`，provider 失败不回退直连
- 国产 ROM NTP 直连规则与 `fake-ip-filter`
- 地区组识别（中英文/国旗/短代码）、`RUS` 不误判 `US`、一个节点只归一个具体地区
- 欧洲聚合组：英国/德国节点同时进入具体组和 `地区-欧洲`
- 规则顺序与目标合法性
- Google/Play 规则位于 CN 直连之前，Play 下载域名指向 `节点选择`
- 新增海外软件域名（npm/MEGA/GitHub Container Registry/Signal/Zoom/TikTok/SoundCloud/Hulu/Groq/Civitai 等）目标正确
- DNS 端点固定路由、私有域名/IP、`.cn` 直连、`geolocation-!cn`
- 信息节点排除、`官网专线` 保留
- 节点名与组名冲突
- provider-only、内联 + provider
- 无节点、全信息节点
- 原型污染
- 幂等（重复执行不重复规则）
- DNS 策略白名单、固定 CN/境外/private 解析器、fake-ip-range 校验
- 删除 `hosts`/`dns.listen`/`dns.hosts`/`fallback-filter`/`rule-providers`/`geox-url`
- `sniffer`/TUN 加固、`override-destination`
- `unified-delay`/`tcp-concurrent`/`keep-alive`/`profile.store-*`/`cache-algorithm`/`cache-max-size`
- `udp` 只补缺失值、不覆盖显式 `false`

**不覆盖**：FlClash 真实求值器、ColorOS 后台策略、内核加载、IPv6/WebRTC 真机、机场侧多入口负载均衡。
