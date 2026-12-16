# Clash Verge Rev 版使用说明

这是 [flclash-extend](https://github.com/ice-fish9520/flclash-extend) 的 Clash Verge Rev 分支版本，基于 FlClash v2.4.0 适配。

**FlClash 用户请继续使用 `flclash-extend.js`，不要使用本文档里的脚本。** 两个版本可以同时放在仓库里，互不影响。

## 文件与版本

| 文件 | 用途 |
|---|---|
| `clash-verge-extend.js` | 复制/导入这个文件 |

当前版本：v1.1.1（2026-12-16，基于 FlClash v2.4.0）

脚本 SHA-256：`fadffe664303c2883dfe5f2a667732f263004307136e7780aa872136a22c47ce`

## 与 FlClash 版的区别

Clash Verge Rev 和 FlClash 的脚本入口一样，都是：

```js
function main(config, profileName) {
  return config;
}
```

但 Clash Verge Rev 会在脚本执行之后，强制写回设置页管理的字段。因此这个版本：

- **不再强写** `mode`、`ipv6`、`unified-delay`、`tun.strict-route`。这些由 Clash Verge 设置页管理；`mode`、IPv6、TUN 严格路由不符合建议时脚本只打印警告，`unified-delay` 不写也不提示。
- **保留** Clash Verge 在脚本之前合并进来的应用字段：`external-controller`、`external-controller-unix/pipe`、`external-controller-cors`、`secret`、`mixed-port`、`socks-port`、`port`、`redir-port`、`tproxy-port`、`allow-lan`、`log-level`。这样应用不会误报“扩展写入了由设置接管的字段”。
- **新增 Antigravity / Gemini Code Assist 域名**，规则指向 `AI` 组。
- **同步 v1.1.x 规则**：银行、Apple、校园和国内高频服务直连；学术、期刊和 MOOC 走主出口；OneDrive/SharePoint 走主出口；广告拦截默认关闭，需手动将 `ENABLE_ADBLOCK` 改为 `true`。
- **仍会移除** 订阅里的 `tunnels`、`listeners`、`tuic-server`、`ss-config`、`vmess-config` 等入站字段。这是脚本原本的安全策略；如果你在用 Clash Verge 的“Tunnels 端口转发”，它会被清掉。
- **需要保持 DNS 覆写关闭**。Clash Verge 的 DNS 覆写默认关闭；开启后应用层 DNS 会覆盖脚本的 DNS 硬化。
- **会全量重建规则和代理组**。Clash Verge 的“扩展规则 / 扩展代理组”编辑器里写的内容会先执行，然后被脚本替换；需要自定义域名分类，请改脚本里的 `BUSINESS` 列表。

## 安装

### 方式 A：订阅扩展脚本（推荐）

只对当前订阅生效，不影响其他订阅。

1. 打开 Clash Verge Rev →「订阅」页面。
2. 右键当前订阅卡片 →「编辑扩展脚本」。
3. 把 `clash-verge-extend.js` 的全部内容粘贴进去。
4. 保存（Ctrl+S / 保存按钮）。
5. 点订阅卡片上的刷新按钮（🔥），让配置重新生成。

### 方式 B：全局扩展脚本

作用于所有订阅。只有在你所有订阅都希望使用同一套分组和规则时才建议这样做。

1. 打开「订阅」页面，找到「全局扩展脚本」卡片。
2. 右键 →「编辑」。
3. 粘贴 `clash-verge-extend.js` 的全部内容，保存。
4. 切换/刷新订阅后生效。

### 更新脚本

Clash Verge Rev 不支持像 FlClash 那样从 URL 自动同步扩展脚本。更新时：

1. 下载/复制新的 `clash-verge-extend.js`；
2. 重新打开扩展脚本编辑器，覆盖粘贴；
3. 保存并点订阅卡片的刷新按钮。

### 确认脚本生效

- 订阅卡片的扩展脚本图标变为已关联状态；
- 代理页出现 `节点选择`、`地区-*`、`延迟优选`、`AI`、`WebRTC`、`语音通话`、`漏网之鱼` 等组；
- 如果脚本报错，Clash Verge 会把配置标红；检查脚本是否完整粘贴、是否有语法错误。

## Clash Verge 配置

脚本不能覆盖应用层设置，下面这些需要在 Clash Verge 里确认：

| 项目 | 建议值 | 位置 | 说明 |
|---|---|---|---|
| 代理模式 | 规则 | 主界面 | 脚本不会强写；不是规则模式时脚本会警告 |
| TUN 模式 | 开启 | 设置 → TUN 模式 | 桌面端使用 Antigravity 建议开启 |
| 服务模式 | 安装并开启 | 设置 → 服务模式 | Windows/macOS 使用 TUN 的前置条件 |
| 严格路由 | 开启 | 设置 → TUN 设置 | 降低 DNS/流量绕过 TUN 的风险 |
| DNS 覆写 | 关闭 | 设置 → Clash 设置 | 默认关闭；开启会覆盖脚本 DNS |
| IPv6 | 关闭 | 设置 → Clash 设置 | 避免同一域名出现 IPv4/IPv6 两个出口 |
| 统一延迟 | 按需 | 设置 → Clash 设置 | 默认开启；脚本不写这个字段 |
| 系统代理 | 可选 | 主界面 | 只代理 TCP 的应用；Antigravity 建议用 TUN |
| 局域网连接 | 按需 | 设置 → Clash 设置 | 默认关闭即可 |

补充说明：

- **DNS 覆写一定要保持关闭**。脚本自己配置了国外 Cloudflare DoH、国内 DoH、局域网 system 和 fake-ip；开启覆写后，设置页里的 DNS 配置会在脚本之后生效，脚本的 DNS 硬化可能被部分覆盖。
- **TUN 设置里的严格路由建议开启**。脚本检测到 TUN 已开启、严格路由未开启时会打印警告，但不会替你修改。
- **TUN 设置里的“路由排除地址”由 Clash Verge 管理**。脚本会把订阅注入的排除地址替换成私网白名单；如果你在 TUN 设置里自定义了排除地址，Clash Verge 会覆盖脚本的值。
- **不要同时启用第二个 VPN/代理工具**。否则 DNS 和出口可能绕过 Clash Verge。

## 选节点注意事项

### 默认单出口

- 默认出口是「节点选择」；国内、私网、微信/QQ、NTP、VoIP 等按规则直连。
- 「节点选择」选**具体节点**时 IP 最稳定，不会自动切换。
- 「地区-*」和「延迟优选」是 `url-test` 组，选中后会在组内按延迟自动换节点；需要固定 IP 时不要选它们。
- 「故障转移」默认关闭。把 `ENABLE_FAILOVER` 改成 `true` 后才会出现；它会自动切换，适合“可用性优先”，不适合“IP 稳定优先”。

### Antigravity / Gemini 的节点选择

- Antigravity 对出口一致性很敏感：登录、Google API、图片和代码补全必须走同一个出口。
- 推荐在「节点选择」里固定一个**美国 / 日本 / 新加坡**节点，`AI` 组保持默认（跟随全局出口）。这样所有相关流量天然同出口。
- **避免香港节点**。Gemini / Antigravity 在香港不可用，会报 `Eligibility check failed`。
- 避免被 Google 标记的机房 IP。同一个机房的不同节点也可能有的可用、有的不可用，遇到错误先换节点试试。
- 不建议“全局走香港、只把 AI 组切到美国”：`AI` 组只覆盖脚本列出的 AI 域名，Google 登录、部分 `googleapis.com` / `googleusercontent.com` 流量仍可能走全局出口，形成混合出口，反而更容易触发地区校验失败。
- 如果确实要拆分 AI 出口，至少保证「节点选择」和「AI」组选择的是**同一个地区、同一批节点**，并用 Clash Verge 的连接页确认 Antigravity 的所有连接都走同一个代理链。

### 地区组和节点名

- 地区组按节点名识别：香港、台湾、新加坡、日本、韩国、美国、英国、德国、加拿大、澳大利亚、欧洲。
- 识别不了的节点进入「地区-其他」。
- 内联信息节点（剩余流量、套餐到期、官网、订阅等）不会进入选择器；provider 节点由 provider 决定，脚本只能在「地区-其他」用 `exclude-filter` 排除。
- 重名节点只保留第一个。
- provider-only 订阅（只有 `proxy-providers`、没有内联节点）不会生成具体地区组，只生成带 `exclude-filter` 的「地区-其他」；内联 + provider 混合订阅的地区组才会带 `filter`。

### 验证出口

- 在 Clash Verge 的「连接」页搜索 `antigravity`、`googleapis`、`cloudcode`，查看每条连接使用的代理链和节点。
- 用浏览器访问 `https://ipinfo.io` 或 `https://www.cloudflare.com/cdn-cgi/trace` 查看出口 IP/地区。
- Antigravity 的登录和 Agent 请求来自子进程 `language_server.exe`；如果只开系统代理，部分子进程可能不遵守系统代理。**TUN 是最稳的方式。**

## 使用 Antigravity

推荐流程：

1. 安装 Clash Verge Rev 的服务模式（Windows/macOS）。
2. 开启 TUN 模式。
3. TUN 设置里开启严格路由。
4. 保持 DNS 覆写关闭，IPv6 关闭。
5. 「节点选择」固定一个美国/日本/新加坡节点，`AI` 组保持默认。
6. 打开 Antigravity，完成 Google 登录。
7. 在 Clash Verge 连接页确认 `antigravity.google`、`cloudcode-pa.googleapis.com`、`daily-cloudcode-pa.googleapis.com`、`generativelanguage.googleapis.com` 等请求走了代理。

脚本已加入 AI 组的 Antigravity 相关域名：

```text
antigravity.google
antigravity.google.com
antigravity-unleash.goog
cloudcode-pa.googleapis.com
daily-cloudcode-pa.googleapis.com
cloudcode-pa.sandbox.googleapis.com
daily-cloudcode-pa.sandbox.googleapis.com
businessaicode.googleapis.com
cloudaicompanion.googleapis.com
aiplatform.googleapis.com
aicode.googleapis.com
feedback-pa.googleapis.com
firebaselogging-pa.googleapis.com
firebaseremoteconfig.googleapis.com
oauth2.googleapis.com
www.googleapis.com
lh3.googleusercontent.com
```

`generativelanguage.googleapis.com`、`aistudio.google.com`、`gemini.google.com` 原本就在 AI 组里。

### 常见失败：Eligibility check failed

这通常表示 Antigravity 的请求出口不一致，或出口地区不支持。按顺序排查：

1. 确认「节点选择」和 `AI` 组不是“香港 + 美国”的混合出口；最稳妥是全部走同一个美国/日本/新加坡节点。
2. 关掉 DNS 覆写，确认 IPv6 已关闭，避免同一域名解析出两个出口。
3. 在 Clash Verge 连接页检查 Antigravity 的连接是否都命中了代理，尤其是 `language_server.exe` 的 `cloudcode-pa` / `daily-cloudcode-pa` 请求。
4. 换一个同地区的节点重试；部分机房 IP 会被 Google 标记。
5. 完全退出 Antigravity 和 Clash Verge，重新打开后再登录。

### 安装包和更新

安装包下载、自动更新、unleash 功能开关等域名也会走代理。更新失败时，先确认全局出口可用，再检查 TUN 是否接管了更新进程。

## 分组与规则说明

脚本会删除订阅自带的策略组和规则，全部重建：

```text
节点选择
├── 地区-*
├── 延迟优选
├── AI
├── WebRTC
├── 语音通话
└── 漏网之鱼
```

开启 `ENABLE_FAILOVER = true` 后，会在「节点选择」后面插入「故障转移」。

- `节点选择`：手动选择节点。选具体节点时 IP 最稳定；选地区组或延迟优选后组内会自动换节点。
- `地区-*`：`url-test`，按延迟在地区内选优。
- `延迟优选`：`url-test`，可选的低延迟入口。
- `AI`：默认跟随全局出口；可以手动切到 `地区-美国` 或 `DIRECT`。Antigravity 用户建议保持默认。
- `WebRTC`：默认走代理，可切 `DIRECT` 或 `REJECT-DROP`。
- `语音通话`：ePDG/VoWiFi 用，默认直连。
- `漏网之鱼`：未命中规则的流量，默认跟随全局出口。

DNS 行为：

| 查询类型 | 解析器 | 链路 |
|---|---|---|
| 国外域名 / `geosite:geolocation-!cn` | Cloudflare DoH `1.1.1.1` / `1.0.0.1` | 走全局出口 |
| `geosite:cn` / `.cn` | 阿里/腾讯 DoH | 国内直连 |
| private / 局域网 | `system` | 系统/路由器 DNS |
| 节点域名 | 阿里/腾讯 DoH | 启动代理 |
| 兜底 | 无 fallback | DoH 失败就失败，不回退运营商 DNS |

所有策略组都带 `empty-fallback: REJECT`：组为空或 provider 拉取失败时拒绝连接，不会直连裸奔。

## 常见问题

**设置页提示“被设置覆盖”怎么办？**

脚本会保留 Clash Verge 设置页托管的端口、控制器、`secret`、`allow-lan`、`log-level`、`mode`、`ipv6`、`unified-delay` 等字段，正常情况下不会因为脚本触发这类提示。例外是：脚本会把 `tun.route-exclude-address` 替换为私网白名单，如果你在 TUN 设置里自定义了排除地址，应用会覆盖脚本值并提示；开启 DNS 覆写时，DNS 字段也可能出现类似提示。按提示到设置页改即可。

**为什么 Tunnels 端口转发消失了？**

脚本的安全策略会移除订阅和应用合并进来的 `tunnels` / `listeners` 等入站字段，防止订阅在本机开放代理入口。需要端口转发时，请评估风险后修改脚本。

**DNS 检测还是显示运营商？**

依次检查：DNS 覆写是否关闭、系统私人 DNS 是否关闭、是否开启了 TUN、是否有第二个 VPN/代理工具、TUN 严格路由是否开启。脚本本身清空了 `fallback`，不会主动回退运营商 DNS。

**微信/QQ 语音打不通？**

微信/QQ/企业微信的域名连接已经直连。如果语音还是不通，把 `WebRTC` 组切到 `DIRECT`。纯 IP/UDP 的媒体流不会命中域名规则。

**Antigravity 登录一直转圈或超时？**

1. 确认 TUN 已开启且服务模式正常；
2. 确认 `language_server.exe` 的连接被 TUN 接管（Clash Verge 连接页能看到）；
3. 确认登录、API、图片走同一出口；
4. 换美国/日本/新加坡节点再试；
5. 完全退出 Antigravity 和 Clash Verge 后重开。

**为什么默认不放行 UDP 123？**

`DST-PORT,123,DIRECT` 会让任何 App 借 UDP 123 绕过代理。默认只放行已知 NTP 域名；硬编码 IP 对时的设备出现时间漂移时，再把 `ALLOW_NTP_PORT_DIRECT` 改成 `true`。
