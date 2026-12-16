/**
 * FlClash 0.9.6 Concord 扩展脚本（隐私优先 / 手动出口 + DNS 硬化）
 * 版本：v2.5.1（2026-12-16）
 *
 * v2.5.0 变更摘要：
 *   - 高敏与国内 App 的精确 PROCESS-NAME 规则及国内域名 DIRECT 规则前置；
 *     海外 AI App/域名走 AI 组，国内 AI App/域名 DIRECT；
 *   - 不输出订阅旧策略组；移除 Concord 不支持的 SS cipher 节点；
 *     清理指向已删除策略组的 dialer-proxy；异常时使用 REJECT-DROP 失败关闭；
 *   - 启用 find-process-mode=always 作为配置提示；Android 上仍须核对宿主设置。
 *
 * v2.4.0 基线摘要（保留）：
 *
 * v2.4.0 变更摘要：
 *   - 增加国内银行、Apple/Microsoft/Steam、教育、办公会议和高频服务直连，
 *     并放在国外域名规则之前；教育域名加入真实 IP 解析与国内 DoH 策略；
 *   - 增加 category-scholar-!cn 与期刊/MOOC/学术站点代理，统一走主出口；
 *   - 新增 ENABLE_ADBLOCK（默认 false）；开启后 category-ads-all 会被 REJECT，
 *     可能误伤登录、支付或页面资源，需按需验证。
 *
 * v2.3.0 变更摘要：
 *   - 新增可选的 AI 业务组（select）：成员是 节点选择 → 地区-美国 → DIRECT，
 *     默认跟随全局出口；AI 分类的域名规则指向 AI 组，其余业务仍走全局出口。
 *     只有手动把 AI 组切到 地区-美国/DIRECT 时才会出现多出口；保持在
 *     节点选择 时仍是单出口；
 *   - WebRTC 组增加 DIRECT 成员（默认仍代理优先），并把微信/QQ 域名放在
 *     WebRTC 端口规则之前直连，避免国产语音被代理 UDP 影响；
 *   - ALLOW_NTP_PORT_DIRECT 默认改为 false，关闭 UDP 123 全量直连，
 *     只保留已知 NTP 域名；需要硬编码 IP 对时时再显式开启；
 *   - enableUdp 复用 safeCopy，删除重复的字段拷贝循环。
 *
 * v2.2.0 变更摘要：
 *   - 移除所有策略组名的 FL- 前缀：节点选择、地区-*、延迟优选、WebRTC、
 *     语音通话、漏网之鱼；开启故障转移时组名是 故障转移。规则/成员引用同步。
 *   - 默认仍是手动单出口（IP 稳定优先）；自动故障转移仍由 ENABLE_FAILOVER 控制。
 *
 * v2.1.0 变更摘要：
 *   - 默认回到“手动选择节点”的单出口结构：节点选择 直接作为真正出口，
 *     不自动切换，优先保证 IP 稳定；规则和兜底/WebRTC/语音组指向它；
 *   - 保留可选的 故障转移（fallback）：把 ENABLE_FAILOVER 改为 true 后，
 *     第一成员是 节点选择，手动节点健康时一直使用；节点挂了按顺序切到
 *     第一个可用节点，恢复后自动切回。注意：fallback 对瞬时故障会立即切换，
 *     回切要等下一个健康检查周期，会造成 IP 跳变；
 *   - 新增 地区-其他：未命中具体地区且未命中欧洲聚合的节点统一归入；
 *     provider 节点通过 exclude-filter 排除已知地区词和信息节点关键词；
 *   - 所有策略组支持 Qure 彩色图标（icon 字段由 FlClash 客户端拉取，脚本不联网）；
 *   - 组健康检查改用 expected-status: *，与 FlClash 延迟测试（任何 HTTP 状态
 *     都算成功）一致，避免返回 200/301 的可用节点被误判为死、导致不回切；
 *   - 移除四个只含单一成员的 AI/流媒体/社交/下载组和 直连 别名组，
 *     业务规则直接指向真正出口，直连规则直接指向 DIRECT。
 *
 * v2.0.1 变更摘要（安全审计修复）：
 *   - TUN 路由排除改为固定私网白名单，删除订阅的 route-address、
 *     inet4|inet6-route-exclude-address、route-exclude-address-set、
 *     include/exclude-package 等字段，防止 0.0.0.0/0 让流量静默绕过 TUN；
 *   - 清理 tuic-server / ss-config / vmess-config / iptables 等入站服务字段，
 *     防止订阅在设备上启动开放代理；
 *   - 无可用节点与异常回退路径同样执行订阅清理，并用 REJECT-DROP 失败关闭；
 *   - 顶层配置改为允许列表，未知/危险字段一律丢弃；
 *   - dns.cache-max-size 增加上限；订阅 skip-cert-verify / 明文 provider URL 告警；
 *   - DST-PORT,123 直连改为显式开关，默认保留以保系统对时。
 *
 * v2.0.0 变更摘要：
 *   - WebRTC 默认成员改为 [节点选择, REJECT-DROP]（默认走代理，可切硬阻断）；
 *   - 新增 语音通话 组与 UDP 500/4500、3gppnetwork.org 规则（ePDG/VoWiFi 入口）；
 *   - nameserver-policy 死键 geolocation-!cn 修正为 geosite:geolocation-!cn；
 *   - fake-ip-filter / DNS 策略补 3gppnetwork.org，NTP 补时区服务器与 UDP 123 直连；
 *   - provider-only 订阅时 延迟优选 也进入 节点选择；
 *   - 清理 listeners/tunnels/tproxy-port/redir-port，sniffer 端口统一字符串；
 *   - 删除 DOMAIN-KEYWORD,stun 误伤规则，改为精确 STUN 域名。
 *
 * 综合参考：
 *   - Niklaus88/Clash-Config：单出口 select 组、Cloudflare/Google 双 DoH 思路；
 *   - Wuzhenshi8874/flclash-v-series V61：大量 CN 规则、unified-delay、
 *     tcp-concurrent、可选 url-test 延迟优选；
 *   - n0de-sudo/Perfect-Rules：keep-alive、profile.store-*、fake-ip 兼容清单。
 *
 * 核心约束（只加载本脚本即可）：
 *   - 不保留订阅自带的 proxy-groups / rules，统一重建；
 *   - 默认真正出口是 节点选择（select，手动选择），默认选中第一个真实
 *     节点，不自动切换；ENABLE_FAILOVER=true 时才用 故障转移 包住它；
 *   - 地区-* 是可选地区 url-test 组，只在内联节点确有该地区命中时生成，
 *     放在 节点选择 的可选区、紧接真实节点之后；兜底/WebRTC/语音组不直接引用地区组；
 *     未命中任何地区的节点进入 地区-其他；
 *   - 延迟优选 是可选 url-test 组，排在地区组之后；只有用户主动选它时
 *     才自动测速换节点，默认不影响单出口稳定性；
 *   - 兜底、WebRTC、语音组只指向真正出口（默认 节点选择，开启
 *     ENABLE_FAILOVER 时是 故障转移），不各自选节点；
 *   - 规则全量内联，避免旧规则把不同域名送到不同组，造成多出口 IP。
 *
 * 隐私取舍：
 *   - 国外 DoH 只用 Cloudflare 1.1.1.1 / 1.0.0.1，不用 Google DoH，避免 ECS；
 *   - CN 固定国内 DoH，private 固定 system，订阅自定义 nameserver-policy 只保留
 *     本地键，防止订阅把任意域名切到第三方解析器；
 *   - 不引入外部 rule-provider / geox-url，减少下载、启动延迟和供应链面；
 *   - 只给未显式声明 udp 的节点补 udp:true，不覆盖订阅的 udp:false。
 *
 * 重要（FlClash 0.9.x 应用层覆盖）：
 *   脚本执行后 FlClash 仍会覆盖 mode、tun.enable/stack/device/auto-route、
 *   tun.dns-hijack，应用级 DNS 覆写也优先。脚本不写这些字段，界面仍需：
 *     TUN/VPN 开、模式 rule、dns-hijack ["any:53","tcp://any:53"]、
 *     关闭“追加系统 DNS”、Android 访问控制只勾选需要代理的 App。
 *
 * 失败安全：不向上 throw；异常时返回已加固副本。
 */

const PREFIX = '';

const SELECT = PREFIX + '节点选择';
const AUTO = PREFIX + '延迟优选';
// AI 业务组：select，不自动测速。默认第一项是全局出口，保持单出口；
// 手动切到 地区-美国 或 DIRECT 时才会让 AI 流量单独出口。
const AI = PREFIX + 'AI';
const ENABLE_AI_GROUP = true;
// 广告分类可能误伤登录、支付或页面资源，默认关闭。
const ENABLE_ADBLOCK = false;
// url-test 健康检查超时。5000ms 与 mihomo 默认值、Perfect-Rules /
// Niklaus88 参考脚本一致；只放宽“慢但可用”的判定，不改变测速 URL 和状态码。
const PROBE_TIMEOUT = 5000;
const FINAL = PREFIX + '漏网之鱼';
const DIRECT = 'DIRECT';
const WEBRTC = PREFIX + 'WebRTC';
const VOIP = PREFIX + '语音通话';

// v2.1.0：默认关闭自动故障转移，优先保证 IP 稳定。
// mihomo 的 select 组只记住选择，不会自动切换；fallback 虽然能自动换节点，
// 但对瞬时故障会立即切换，且回切要等下一个健康检查周期（默认 300s），
// 短暂抖动会造成 IP 跳变。需要自动故障转移时再改为 true。
const ENABLE_FAILOVER = false;
const FAILOVER = PREFIX + '故障转移';
const ROUTE_GROUP = ENABLE_FAILOVER ? FAILOVER : SELECT;
const OTHER_REGION = PREFIX + '地区-其他';

// 故障转移健康检查：300s 周期 + 真实连接连续失败 3 次触发强制复检。
const FAILOVER_INTERVAL = 300;
const FAILOVER_MAX_FAILED = 3;
const HEALTH_CHECK_URL = 'https://www.gstatic.com/generate_204';
// FlClash 的 UI 延迟测试使用 anyDelayTestStatus（任何 HTTP 状态都算成功），
// 而 mihomo 的组健康检查默认也是 *。写死 204 会让“返回 200/301/403 的可用
// 节点”在 FlClash 显示成功、却被 fallback 判死，造成错误切换且无法回切。
// 这里保持与 FlClash 一致；需要严格状态码时再改成 '204'。
const HEALTH_CHECK_EXPECTED_STATUS = '*';

// 组图标由 FlClash 客户端下载；脚本只写 URL，不发起网络请求。
// CDN 不可达/离线时只是不显示图标，不影响配置加载。
const ICON_BASE = 'https://cdn.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/';
const ICONS_ENABLED = true;
const GROUP_ICON_FILES = {
  '节点选择': 'Proxy.png',
  '故障转移': 'Available.png',
  '延迟优选': 'Auto.png',
  'AI': 'AI.png',
  'WebRTC': 'Discord.png',
  '语音通话': 'Cellular.png',
  '漏网之鱼': 'Final.png',
  '地区-其他': 'Area.png',
  '地区-香港': 'Hong_Kong.png',
  '地区-台湾': 'Taiwan.png',
  '地区-新加坡': 'Singapore.png',
  '地区-日本': 'Japan.png',
  '地区-韩国': 'Korea.png',
  '地区-美国': 'United_States.png',
  '地区-英国': 'United_Kingdom.png',
  '地区-德国': 'Germany.png',
  '地区-加拿大': 'Canada.png',
  '地区-澳大利亚': 'Australia.png',
  '地区-欧洲': 'European_Union.png',
};

function iconFor(name) {
  if (!ICONS_ENABLED) return '';
  const file = GROUP_ICON_FILES[name];
  return typeof file === 'string' && file.length > 0 ? ICON_BASE + file : '';
}

// 严格 DNS：默认用国外 DoH，CN/private 用国内 DoH。
// 国内 DoH 使用 IP 字面量，避免 bootstrap 阶段再依赖域名解析。
const DNS_DOMESTIC_DOH = ['https://223.5.5.5/dns-query', 'https://1.12.12.12/dns-query'];
// 只使用 Cloudflare DoH：1.1.1.1 明确不发送 EDNS Client Subnet（ECS），
// 避免 Google DoH 把解析器的 ECS 子网暴露给权威 DNS，造成“DNS 定位到机房/异地”的误报。
// 1.1.1.1 与 1.0.0.1 是同一 Anycast 服务，作为互备不会引入第二个解析器位置。
const DNS_FOREIGN_DOH = ['https://1.1.1.1/dns-query', 'https://1.0.0.1/dns-query'];
const DNS_DOMESTIC_PLAIN = ['223.5.5.5', '119.29.29.29'];

// 已核验的 Android 包名只用于精确进程规则；本轮公开来源见报告的包名核验表。
// 未提供逐项应用清单，
// 因此不猜测系统/截断包名；未知项列入报告人工确认。
const PRIVACY_DIRECT_PACKAGES = [
  'com.eg.android.AlipayGphone', // 支付宝
  'com.unionpay', // 云闪付（Google Play 包名；本机版本仍需核对）
  'com.binance.dev', // Binance
  'com.bybit.app', // Bybit
  'com.tencent.mm', // 微信
  'com.tencent.mobileqq', // QQ
  'com.taobao.taobao', // 淘宝
  'com.xunmeng.pinduoduo', // 拼多多
  'me.ele', // 饿了么（商店现显示淘宝闪购）
  'com.sdu.didi.psnger', // 滴滴
  'com.jingdong.app.mall', // 京东
  'tv.danmaku.bili', // 哔哩哔哩
  'com.ss.android.ugc.aweme', // 抖音国内版
  'com.smile.gifmaker', // 快手
  'com.netease.cloudmusic', // 网易云音乐
  'cn.xuexi.android', // 学习强国
  'com.hpbr.bosszhipin', // BOSS直聘
  'com.tencent.workbuddy.app', // WorkBuddy
  'com.MobileTicket', // 铁路12306
  'com.xingin.xhs', 'com.sina.weibo', 'com.zhihu.android',
  'com.sankuai.meituan', 'com.autonavi.minimap', 'com.baidu.BaiduMap', 'com.tencent.qqmusic',
];

const DOMESTIC_AI_PACKAGES = [
  'com.deepseek.chat',
  'com.moonshot.kimichat',
  'com.tencent.hunyuan.app.chat',
  'com.aliyun.tongyi',
  'com.tongyi.intl',
  'com.larus.nova', // 豆包
];

const OVERSEAS_AI_PACKAGES = [
  'com.openai.chatgpt',
  'com.anthropic.claude',
  'com.google.android.apps.bard',
  'ai.x.grok',
];

const OVERSEAS_PROXY_PACKAGES = [
  'com.twitter.android', 'org.telegram.messenger', 'com.whatsapp',
  'com.instagram.android', 'com.facebook.katana', 'com.google.android.youtube',
  'com.github.android', 'com.netflix.mediaclient',
  'com.spotify.music', 'com.google.android.gm', 'com.microsoft.office.outlook',
];

const DOMESTIC_AI_DIRECT_DOMAINS = [
  'deepseek.com', 'kimi.com', 'moonshot.cn', 'yuanbao.tencent.com',
  'qwen.ai', 'tongyi.com', 'tongyi.aliyun.com', 'qianwen.com', 'doubao.com',
];

const HIGH_SENSITIVITY_DIRECT_DOMAINS = [
  'alipay.com', 'alipayobjects.com', 'tenpay.com', 'unionpay.com',
  'binance.com', 'bybit.com', '12306.cn', '12306.com', 'gov.cn', 'nhsa.gov.cn',
  '10086.cn', '10010.com', '189.cn',
  'icbc.com.cn', 'ccb.com', 'boc.cn', 'abchina.com', 'bankcomm.com',
  'cmbchina.com', 'psbc.com', 'cib.com.cn', 'spdb.com.cn',
];

// Concord 文档列出的不支持 SS cipher。不能安全地替换加密算法，故跳过这些节点。
const CONCORD_UNSUPPORTED_SS_CIPHERS = new Set([
  'aes-192-gcm', 'aes-192-ccm', 'chacha8-ietf-poly1305', 'xchacha8-ietf-poly1305',
  'rabbit128-poly1305', 'aegis-128l', 'aegis-256', 'aez-384', 'deoxys-ii-256-128',
  'lea-128-gcm', 'lea-192-gcm', 'lea-256-gcm', 'ascon128', 'ascon128a',
  '2022-blake3-aes-128-ccm', '2022-blake3-aes-256-ccm',
]);

// 国内教育站点需要真实 IP，fake-ip 可能影响登录、校园认证与下载。
const DOMESTIC_EDU_DIRECT_DOMAINS = [
  'chaoxing.com',
  'xuexitong.com',
  'yuketang.cn',
  'icourse163.org',
  'cnki.net',
  'edu.cn',
];

// 明确域名只使用 DOMAIN-SUFFIX/DOMAIN；不使用宽泛 DOMAIN-KEYWORD。
const DOMESTIC_DIRECT_DOMAINS = DOMESTIC_EDU_DIRECT_DOMAINS.concat([
  'dingtalk.com', 'feishu.cn', 'feishu.com', 'meeting.tencent.com', 'meeting.qq.com',
  'wps.cn', 'wps.com', 'kdocs.cn', 'kdocs.com', 'shimo.im', 'yuque.com',
  'bilibili.com', 'zhihu.com', 'xiaohongshu.com', 'xhslink.com', 'douyin.com',
  'taobao.com', 'tmall.com', 'jd.com', 'pinduoduo.com', 'yangkeduo.com',
  'alipay.com', 'alipayobjects.com', 'tenpay.com', 'unionpay.com',
  '12306.cn', '12306.com', 'amap.com', 'gaode.com',
  'kuaishou.com', 'weibo.com', 'meituan.com', 'ele.me', 'didi.cn',
  'didi.com', 'zhipin.com', 'kanzhun.com', 'netease.com', 'music.163.com',
  'qq.com', 'baidu.com',
]);

const SCHOLAR_PROXY_DOMAINS = [
  'arxiv.org', 'nature.com', 'science.org', 'sciencedirect.com',
  'springer.com', 'springerlink.com', 'wiley.com', 'tandfonline.com',
  'jstor.org', 'ieee.org', 'acm.org', 'elsevier.com', 'khanacademy.org',
  'coursera.org', 'edx.org', 'overleaf.com',
];

// 国产 ROM 的系统时间服务器。NTP 使用 UDP 123，大多数代理节点不转发
// UDP 123；时间不同步会让 TLS 证书校验失败，表现为“所有海外 App 突然
// 连不上”。只让已知国产时间服务器直连，不把境外 NTP 或任意 UDP 123 放直。
const NTP_DIRECT_DOMAINS = [
  'time.oplus.com',
  'time.oppo.com',
  'time.oppomobile.com',
  'ntp.oplus.com',
  'ntp.oppo.com',
  'time.miui.com',
  'ntp.miui.com',
  'time.huawei.com',
  'time.hihonor.com',
  'ntp.huawei.com',
  'time.oneplus.com',
  'time.realme.com',
  'time.meizu.com',
  'time.vivo.com.cn',
  'ntp.aliyun.com',
  'ntp1.aliyun.com',
  'ntp.tencent.com',
  'ntp1.tencent.com',
  'time1.cloud.tencent.com',
  // 原生/海外 Android、Windows 与国家标准时间服务器：这些走 UDP 123，
  // 代理节点基本不转发，放直连避免系统时间漂移导致 TLS 校验失败。
  'time.android.com',
  'time.google.com',
  'time.windows.com',
  'ntp.ntsc.ac.cn',
];

// 微信/QQ/企业微信的域名类连接直连，避免国产语音/视频被代理 UDP 影响。
// 纯 IP/UDP 的媒体流不会命中域名规则，需要时把 WebRTC 组手动切到 DIRECT。
const WECHAT_DIRECT_DOMAINS = [
  'weixin.qq.com',
  'wx.qq.com',
  'wechat.com',
  'weixin.com',
  'qq.com',
  'gtimg.cn',
  'qpic.cn',
  'qlogo.cn',
  'weixinbridge.com',
  'servicewechat.com',
  'wechatpay.com',
  'tenpay.com',
  'wecom.qq.com',
  'work.weixin.qq.com',
];

const DNS_FAKE_IP_FILTER = [
  '+.lan',
  '+.local',
  '+.localdomain',
  '+.home.arpa',
  '+.msftconnecttest.com',
  '+.msftncsi.com',
  'connectivitycheck.gstatic.com',
  'connectivitycheck.android.com',
  'connectivitycheck.platform.hicloud.com',
  'captive.apple.com',
  '+.push.apple.com',
  'mesu.apple.com',
  'swscan.apple.com',
  'www.msftconnecttest.com',
  'www.msftncsi.com',
  '+.mijia.cloud',
  'connect.rom.miui.com',
  'conn1.oppomobile.com',
  'conn2.oppomobile.com',
  'wifi.vivo.com.cn',
  '+.in-addr.arpa',
  '+.ip6.arpa',
  // VoWiFi/IMS：ePDG 必须拿到真实 IP 才能发起 IPsec，fake-ip 会让
  // UDP 500/4500 的目的地址变成 198.18.x，部分机型直接注册失败。
  '+.3gppnetwork.org',
  'localhost',
  'localhost.ptlogin2.qq.com',
  'localhost.sec.qq.com',
  'localhost.work.weixin.qq.com',
  'time.*.com',
  'time.*.gov',
  'time.*.net',
  'time.*.edu.cn',
  'time.*.apple.com',
  'time-ios.apple.com',
  'time1.cloud.tencent.com',
  'ntp.*.com',
  'ntp1.aliyun.com',
  'ntp.aliyun.com',
  'ntp.tencent.com',
  'ntp1.tencent.com',
  'pool.ntp.org',
  '+.pool.ntp.org',
].concat(
  NTP_DIRECT_DOMAINS,
  DOMESTIC_EDU_DIRECT_DOMAINS.map(function (domain) { return '+.' + domain; }),
  HIGH_SENSITIVITY_DIRECT_DOMAINS.concat(DOMESTIC_AI_DIRECT_DOMAINS)
    .map(function (domain) { return '+.' + domain; }),
);

// 只接受落在 198.18.0.0/15 的 fake-ip 段，避免订阅把 fake-ip 指到私网、
// 与 route-exclude-address 冲突，导致 fake-ip 流量绕过 TUN。
const DEFAULT_FAKE_IP_RANGE = '198.18.0.1/16';

// 这些策略键视为“本地/私网域名”，允许 system/dhcp/明文路由器 DNS。
// 其他键只允许加密 DNS，防止订阅把指定域名切回系统/运营商解析。
const LOCAL_DNS_POLICY_KEYS = [
  'geosite:private',
  '+.lan',
  '+.local',
  '+.localdomain',
  '+.home.arpa',
  '+.internal',
  '+.intranet',
  '+.corp',
  '+.home',
  '+.localhost',
  '+.test',
  '+.invalid',
  '+.example',
];

// 订阅常把“剩余流量/到期/官网”等通知当节点卖。它们只从自建组排除，
// 不从 config.proxies 删除，也不影响订阅原有字段。
const INFO_NODE_PATTERNS = [
  '导航网址',
  '距离下次重置',
  '剩余流量',
  '套餐到期',
  '网址导航',
  '官网入口',
  '官方网站',
  '官网地址',
  '官网导航',
  '到期',
  '剩余',
  '重置',
  '续费',
  '购买',
];

// 单独一个“官网”没有上下文，容易误伤“官网专线”等正常节点；
// 只把完整名称当作信息节点。
const INFO_NODE_EXACT = ['官网', '网址', '订阅'];

function isInfoNode(name) {
  const text = String(name || '');
  if (INFO_NODE_EXACT.indexOf(text.trim()) !== -1) return true;
  for (let i = 0; i < INFO_NODE_PATTERNS.length; i++) {
    if (text.indexOf(INFO_NODE_PATTERNS[i]) !== -1) return true;
  }
  return false;
}

// 只使用域名后缀，不使用 DOMAIN-KEYWORD，避免宽泛规则误伤/泄漏。
// 需要增删直接改这里；组名 = PREFIX + name。
const BUSINESS = [
  {
    name: 'AI',
    // 只有 AI 分类进入独立 select 组；其他分类仍走全局出口。
    split: true,
    domains: [
      'openai.com',
      'chatgpt.com',
      'oaistatic.com',
      'oaiusercontent.com',
      'anthropic.com',
      'claude.ai',
      'claudeusercontent.com',
      'gemini.google.com',
      'generativelanguage.googleapis.com',
      'aistudio.google.com',
      'deepmind.com',
      'perplexity.ai',
      'huggingface.co',
      'copilot.microsoft.com',
      'midjourney.com',
      'openrouter.ai',
      'poe.com',
      'mistral.ai',
      'x.ai',
      'grok.com',
      // 常用海外 AI / 模型托管 / 语音与生成服务
      'claude.com',
      'copilot.com',
      'githubcopilot.com',
      'copilot-proxy.githubusercontent.com',
      'edgeservices.bing.com',
      'sydney.bing.com',
      'sora.com',
      'you.com',
      'phind.com',
      'character.ai',
      'c.ai',
      'hf.co',
      'hf.space',
      'replicate.com',
      'replicate.delivery',
      'fal.ai',
      'fal.run',
      'together.ai',
      'together.xyz',
      'groq.com',
      'cohere.com',
      'ai21.com',
      'stability.ai',
      'elevenlabs.io',
      'suno.com',
      'suno.ai',
      'udio.com',
      'runwayml.com',
      'luma.ai',
      'pika.art',
      'civitai.com',
      'ollama.com',
      'ollama.ai',
      'lmstudio.ai',
      // ChatGPT 语音等应用使用 LiveKit 的 WebRTC 信令/媒体域名
      'livekit.cloud',
    ],
  },
  {
    name: '流媒体',
    domains: [
      'youtube.com',
      'googlevideo.com',
      'ytimg.com',
      'ggpht.com',
      'googleusercontent.com',
      'youtubei.googleapis.com',
      'netflix.com',
      'nflxvideo.net',
      'nflxso.net',
      'nflximg.net',
      'nflxext.com',
      'fast.com',
      'disneyplus.com',
      'bamgrid.com',
      'dssott.com',
      'disney-plus.net',
      'primevideo.com',
      'amazonvideo.com',
      'aiv-cdn.net',
      'media-amazon.com',
      'max.com',
      'hbomax.com',
      'spotify.com',
      'spotifycdn.com',
      'scdn.co',
      'twitch.tv',
      'ttvnw.net',
      'jtvnw.net',
      // 补充常用音乐/视频/直播平台
      'soundcloud.com',
      'sndcdn.com',
      'deezer.com',
      'dzcdn.net',
      'tidal.com',
      'pandora.com',
      'iheart.com',
      'tunein.com',
      'audible.com',
      'hulu.com',
      'hulustream.com',
      'peacocktv.com',
      'paramountplus.com',
      'cbsi.com',
      'crunchyroll.com',
      'crunchyrollsvc.com',
      'vrv.co',
      'dazn.com',
      'dazn-api.com',
      'bbc.co.uk',
      'bbc.com',
      'bbci.co.uk',
      'kick.com',
      'rumble.com',
      'nebula.tv',
      'curiositystream.com',
      'amazon.com',
    ],
  },
  {
    name: '社交',
    domains: [
      'x.com',
      'twitter.com',
      'twimg.com',
      'facebook.com',
      'fbcdn.net',
      'instagram.com',
      'cdninstagram.com',
      'telegram.org',
      't.me',
      'telegram.me',
      'telegram-cdn.org',
      'cdn-telegram.org',
      'telesco.pe',
      'discord.com',
      'discordapp.com',
      'discordapp.net',
      'discord.media',
      'discord.gg',
      'whatsapp.com',
      'whatsapp.net',
      'reddit.com',
      'redd.it',
      'redditmedia.com',
      'redditstatic.com',
      't.co',
      'fb.com',
      'facebook.net',
      'wa.me',
      // 通讯/会议
      'signal.org',
      'whispersystems.org',
      'signal.art',
      'line.me',
      'line-apps.com',
      'line-scdn.net',
      'naver.com',
      'naver.net',
      'pstatic.net',
      'kakao.com',
      'kakaocdn.net',
      'kakaotalk.com',
      'viber.com',
      'vbcdn.com',
      'zoom.us',
      'zoom.com',
      'zoomgov.com',
      'slack.com',
      'slack-edge.com',
      'slack-msgs.com',
      'slackb.com',
      'webex.com',
      'wbx2.com',
      'teams.microsoft.com',
      'teams.live.com',
      'teams.cdn.office.net',
      'office.com',
      'office.net',
      'microsoftonline.com',
      'live.com',
      'outlook.com',
      'sharepoint.com',
      'onedrive.com',
      'livefilestore.com',
      '1drv.ms',
      // 协作/办公
      'notion.so',
      'notion.com',
      'notion.site',
      'atlassian.com',
      'atlassian.net',
      'trello.com',
      'asana.com',
      'miro.com',
      'figma.com',
      'canva.com',
      // 社交/内容平台
      'linkedin.com',
      'licdn.com',
      'pinterest.com',
      'pinimg.com',
      'snapchat.com',
      'snap.com',
      'sc-cdn.net',
      'sc-static.net',
      'tiktok.com',
      'tiktokcdn.com',
      'tiktokv.com',
      'byteoversea.com',
      'ibytedtos.com',
      'musical.ly',
      'capcut.com',
      'capcutapi.com',
      'threads.net',
      'threads.com',
      'bsky.app',
      'bsky.social',
      'vk.com',
      'userapi.com',
      'vk-cdn.net',
    ],
  },
  {
    name: '下载',
    domains: [
      'github.com',
      'githubusercontent.com',
      'githubassets.com',
      'github.io',
      'githubapp.com',
      'gitlab.com',
      'bitbucket.org',
      'sourceforge.org',
      'sourceforge.net',
      'archive.org',
      'docker.com',
      'docker.io',
      'registry-1.docker.io',
      'npmjs.com',
      'pypi.org',
      'files.pythonhosted.org',
      // Google Play 的下载 CDN/认证域名。国行 ColorOS 上这些域名如果落到
      // GEOSITE,cn / GEOIP,CN 直连，Play 商店会一直停在“等待中”。
      'play.google.com',
      'play.googleapis.com',
      'android.clients.google.com',
      'dl.google.com',
      'dl-ssl.google.com',
      'gvt1.com',
      'gvt2.com',
      'gstatic.com',
      'googleapis.com',
      'android.com',
      // 包管理器 / 开发工具
      'npmjs.org',
      'yarnpkg.com',
      'pnpm.io',
      'crates.io',
      'rubygems.org',
      'bundler.io',
      'packagist.org',
      'getcomposer.org',
      'maven.org',
      'maven.apache.org',
      'gradle.org',
      'jitpack.io',
      'golang.org',
      'go.dev',
      'rust-lang.org',
      'rustup.rs',
      'nodejs.org',
      'deno.land',
      'deno.com',
      'bun.sh',
      'python.org',
      'pypa.io',
      'adoptium.net',
      'adoptopenjdk.net',
      'azul.com',
      'bell-sw.com',
      'sdkman.io',
      'spring.io',
      'jetbrains.com',
      'visualstudio.com',
      'vsassets.io',
      'aka.ms',
      'codeberg.org',
      'gitea.com',
      'github.dev',
      'ghcr.io',
      'quay.io',
      'gcr.io',
      'pkg.dev',
      'registry.k8s.io',
      'helm.sh',
      'hashicorp.com',
      'terraform.io',
      // 开发托管 / 云函数
      'vercel.com',
      'vercel.app',
      'netlify.com',
      'netlify.app',
      'pages.dev',
      'workers.dev',
      'surge.sh',
      'fly.dev',
      'render.com',
      'onrender.com',
      'railway.app',
      'heroku.com',
      'herokuapp.com',
      'supabase.co',
      'supabase.com',
      'firebaseio.com',
      'firebaseapp.com',
      'web.app',
      'appspot.com',
      'cloudfunctions.net',
      'run.app',
      // 云存储 / 文件下载
      'mega.nz',
      'mega.io',
      'mega.co.nz',
      'mediafire.com',
      'dropbox.com',
      'dropboxusercontent.com',
      'dropboxstatic.com',
      'box.com',
      'boxcloud.com',
      'pcloud.com',
      'pcloud.link',
      'icedrive.net',
      'sync.com',
      'terabox.com',
      'pixeldrain.com',
      'gofile.io',
      'catbox.moe',
      'file.io',
      'sendspace.com',
      '4shared.com',
      'workupload.com',
      '1fichier.com',
      'r2.dev',
      'backblazeb2.com',
      'wasabisys.com',
      'digitaloceanspaces.com',
      'linodeobjects.com',
      'vultrobjects.com',
      'amazonaws.com',
      'blob.core.windows.net',
      'azureedge.net',
      'azurewebsites.net',
      'cloudapp.azure.com',
      'azure.com',
      // APK 镜像 / 软件站
      'f-droid.org',
      'apkmirror.com',
      'apkpure.com',
      'apkcombo.com',
      'uptodown.com',
      'aptoide.com',
      'softonic.com',
      'filehippo.com',
      'majorgeeks.com',
      'fosshub.com',
      // 系统镜像
      'ubuntu.com',
      'debian.org',
      'fedoraproject.org',
      'archlinux.org',
      'kernel.org',
      'linuxmint.com',
      'manjaro.org',
      'opensuse.org',
      'almalinux.org',
      'rockylinux.org',
      'centos.org',
      // Microsoft / Adobe 下载与服务
      'microsoft.com',
      'adobe.com',
      'adobe.io',
    ],
  },
];

// 地区自动选优。只创建“确有内联节点匹配”的地区组；provider-only 订阅
// 在脚本阶段拿不到节点名，不生成空组，避免内核拒绝加载。
// 地区组只放进 节点选择 作为可选项，兜底/WebRTC/语音组仍只跟随 故障转移。
const REGION_DEFS = [
  {
    key: 'HK',
    label: '香港',
    words: ['香港', 'hong kong', 'hongkong', '🇭🇰'],
    codes: ['hk'],
  },
  {
    key: 'TW',
    label: '台湾',
    words: ['台湾', '台灣', '台北', 'taiwan', 'taipei', '🇹🇼'],
    codes: ['tw'],
  },
  {
    key: 'SG',
    label: '新加坡',
    words: ['新加坡', '狮城', '獅城', 'singapore', '🇸🇬'],
    codes: ['sg'],
  },
  {
    key: 'JP',
    label: '日本',
    words: ['日本', '东京', '東京', '大阪', 'japan', 'tokyo', 'osaka', '🇯🇵'],
    codes: ['jp'],
  },
  {
    key: 'KR',
    label: '韩国',
    words: ['韩国', '韓國', '首尔', '首爾', 'korea', 'seoul', '🇰🇷'],
    codes: ['kr'],
  },
  {
    key: 'US',
    label: '美国',
    words: [
      '美国',
      '美國',
      '洛杉矶',
      '洛杉磯',
      '圣何塞',
      '圣荷西',
      '西雅图',
      '纽约',
      'united states',
      'america',
      'usa',
      'los angeles',
      'san jose',
      'seattle',
      'new york',
      '🇺🇸',
    ],
    codes: ['us'],
  },
  {
    key: 'UK',
    label: '英国',
    words: ['英国', '英國', '伦敦', '倫敦', 'united kingdom', 'england', 'london', '🇬🇧'],
    codes: ['uk', 'gb'],
  },
  {
    key: 'DE',
    label: '德国',
    words: ['德国', '德國', '法兰克福', '法蘭克福', 'germany', 'frankfurt', '🇩🇪'],
    codes: ['de'],
  },
  {
    key: 'CA',
    label: '加拿大',
    words: ['加拿大', '温哥华', '溫哥華', '多伦多', '多倫多', 'canada', 'vancouver', 'toronto', '🇨🇦'],
    codes: ['ca'],
  },
  {
    key: 'AU',
    label: '澳大利亚',
    words: ['澳大利亚', '澳大利亞', '澳洲', '悉尼', '墨尔本', '墨爾本', 'australia', 'sydney', 'melbourne', '🇦🇺'],
    codes: ['au'],
  },
  {
    key: 'EU',
    label: '欧洲',
    aggregate: true,
    // 欧洲是聚合组：英国/德国等已有具体组，仍会同时进入欧洲组。
    // 短代码只放 codes（边界匹配），避免 "de" 命中 "node" 这类子串。
    words: [
      '欧洲',
      '歐洲',
      'europe',
      'european',
      '🇪🇺',
      '英国',
      '英國',
      '伦敦',
      '倫敦',
      'united kingdom',
      'england',
      'london',
      '🇬🇧',
      '德国',
      '德國',
      '法兰克福',
      '法蘭克福',
      'germany',
      'frankfurt',
      '🇩🇪',
      '法国',
      '法國',
      '巴黎',
      'france',
      'paris',
      '🇫🇷',
      '荷兰',
      '荷蘭',
      '阿姆斯特丹',
      'netherlands',
      'amsterdam',
      '🇳🇱',
      '瑞士',
      '苏黎世',
      '蘇黎世',
      'switzerland',
      'zurich',
      '🇨🇭',
      '瑞典',
      '斯德哥尔摩',
      '斯德哥爾摩',
      'sweden',
      'stockholm',
      '🇸🇪',
      '西班牙',
      '马德里',
      '馬德里',
      'spain',
      'madrid',
      '🇪🇸',
      '意大利',
      '米兰',
      '米蘭',
      '罗马',
      '羅馬',
      'italy',
      'milan',
      '🇮🇹',
      '波兰',
      '波蘭',
      '华沙',
      '華沙',
      'poland',
      'warsaw',
      '🇵🇱',
      '奥地利',
      '奧地利',
      '维也纳',
      '維也納',
      'austria',
      'vienna',
      '🇦🇹',
      '比利时',
      '比利時',
      '布鲁塞尔',
      '布魯塞爾',
      'belgium',
      'brussels',
      '🇧🇪',
      '丹麦',
      '丹麥',
      '哥本哈根',
      'denmark',
      'copenhagen',
      '🇩🇰',
      '挪威',
      '奥斯陆',
      '奧斯陸',
      'norway',
      'oslo',
      '🇳🇴',
      '芬兰',
      '芬蘭',
      '赫尔辛基',
      '赫爾辛基',
      'finland',
      'helsinki',
      '🇫🇮',
      '爱尔兰',
      '愛爾蘭',
      '都柏林',
      'ireland',
      'dublin',
      '🇮🇪',
      '葡萄牙',
      '里斯本',
      'portugal',
      'lisbon',
      '🇵🇹',
      '捷克',
      '布拉格',
      'czech',
      'prague',
      '🇨🇿',
      '匈牙利',
      '布达佩斯',
      'hungary',
      'budapest',
      '🇭🇺',
      '罗马尼亚',
      '羅馬尼亞',
      '布加勒斯特',
      'romania',
      'bucharest',
      '🇷🇴',
      '希腊',
      '希臘',
      '雅典',
      'greece',
      'athens',
      '🇬🇷',
    ],
    codes: ['eu', 'uk', 'gb', 'de', 'fr', 'nl', 'ch', 'se', 'es', 'pl', 'cz', 'ro', 'gr', 'fi', 'dk', 'pt'],
  },
];

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function makeRegionMatcher(def) {
  const words = def.words.map(escapeRegex).join('|');
  const codes = def.codes.join('|');
  return {
    def: def,
    wordsSource: words,
    codesSource: codes,
    jsWords: new RegExp(words, 'i'),
    jsCodes: new RegExp('(^|[^a-z])(' + codes + ')([^a-z]|$)', 'i'),
    // mihomo 的 filter 是 Go RE2；(?i) 和这里的分组语法都受支持。
    filter: '(?i)(' + words + '|(^|[^a-z])(' + codes + ')([^a-z]|$))',
  };
}

const REGION_MATCHERS = REGION_DEFS.map(makeRegionMatcher);
const CLASSIFIABLE_MATCHERS = REGION_MATCHERS.filter(function (matcher) {
  return !matcher.def.aggregate;
});

// 一次扫描完成具体地区分类：按名称中最早出现的地区标记归属，既快于
// 每个节点逐个地区测试，也能避免“美国中转香港”被定义顺序误判为香港。
// 欧洲是聚合组，不参与“一节点一地区”分类，否则会抢走英国/德国节点。
const REGION_COMBINED = new RegExp(
  CLASSIFIABLE_MATCHERS.map(function (matcher) {
    return (
      '(' +
      matcher.wordsSource +
      '|(?:^|[^a-z])(?:' +
      matcher.codesSource +
      ')(?:[^a-z]|$))'
    );
  }).join('|'),
  'i',
);

function regionGroupName(def) {
  return PREFIX + '地区-' + def.label;
}

function classifyRegion(name) {
  const lower = String(name || '').toLowerCase();
  if (lower.length === 0) return -1;
  const match = REGION_COMBINED.exec(lower);
  if (!match) return -1;
  for (let i = 1; i < match.length; i++) {
    if (match[i] !== undefined) return i - 1;
  }
  return -1;
}

function matchesRegion(matcher, name) {
  const lower = String(name || '').toLowerCase();
  if (lower.length === 0) return false;
  return matcher.jsWords.test(lower) || matcher.jsCodes.test(lower);
}

// 聚合地区（目前只有欧洲）不参与“一节点一地区”分类，但属于“已被地区覆盖”。
// 法国这类节点应留在 地区-欧洲，而不是再进 地区-其他。
function matchesAggregateRegion(name) {
  for (let i = 0; i < REGION_MATCHERS.length; i++) {
    const matcher = REGION_MATCHERS[i];
    if (matcher.def.aggregate && matchesRegion(matcher, name)) return true;
  }
  return false;
}

// provider 节点名称在脚本阶段不可见；用 exclude-filter 排除已知地区词和
// 信息节点关键词，剩余 provider 节点进入 地区-其他。
// 不使用 lookahead/backreference，兼容 mihomo 使用的 regexp2。
function buildOtherExcludeFilter() {
  const parts = [];
  for (let i = 0; i < REGION_MATCHERS.length; i++) {
    const matcher = REGION_MATCHERS[i];
    parts.push(
      '(' +
        matcher.wordsSource +
        '|(?:^|[^a-z])(?:' +
        matcher.codesSource +
        ')(?:[^a-z]|$))',
    );
  }
  for (let i = 0; i < INFO_NODE_PATTERNS.length; i++) {
    parts.push(escapeRegex(INFO_NODE_PATTERNS[i]));
  }
  return '(?i)(' + parts.join('|') + ')';
}

const OTHER_EXCLUDE_FILTER = buildOtherExcludeFilter();

// WebRTC 端口统一交给 WebRTC。默认 REJECT-DROP；需要通话时在组里切到
// 节点选择，让 STUN/TURN 走代理（节点必须支持 UDP）。
const WEBRTC_PORTS = [3478, 3479, 5349, 19302, 19303, 19304, 19305, 19306, 19307, 19308, 19309];

// strict-route 下排除局域网/回环/链路本地，避免一开 TUN 就访问不了路由器/NAS。
const EXCLUDE_PRIVATE_ROUTES = true;
const PRIVATE_CIDRS = [
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '224.0.0.0/4',
  '255.255.255.255/32',
  'fc00::/7',
  'fe80::/10',
  'ff00::/8',
  '::1/128',
];

// 打开后会在 FlClash 能看到脚本日志的构建里输出统计；不打印节点名/配置。
const DEBUG = false;

// 异常大订阅只告警，不截断用户数据；目标是让用户知道卡顿/超时风险。
const MAX_NODES_WARN = 5000;

// 最终输出只保留这些顶层字段。FlClash 会在脚本之后写入自己的
// external-controller / 端口 / allow-lan / 认证配置；订阅提供的其它字段
// （listeners、tunnels、tuic-server、ss-config、vmess-config、iptables、
// external-ui、routing-mark、interface-name、mitm、ntp 等）一律不输出。
const KEEP_TOP_LEVEL = [
  'proxies',
  'proxy-providers',
  'proxy-groups',
  'rules',
  'dns',
  'tun',
  'sniffer',
  'profile',
  'mode',
  'ipv6',
  'unified-delay',
  'tcp-concurrent',
  'keep-alive-interval',
  'keep-alive-idle',
  'disable-keep-alive',
  'find-process-mode',
];

// 任意 UDP 123 直连。默认关闭：任何 App 都能借 UDP 123 绕过代理泄漏真实 IP。
// 只保留 NTP_DIRECT_DOMAINS 的域名白名单；使用硬编码 IP 对时的设备如果出现
// 时间漂移，再显式改为 true，或手动校准系统时间。
const ALLOW_NTP_PORT_DIRECT = false;

// DNS 缓存上限。订阅只能把 cache-max-size 上调到该值，防止无界增长。
const MAX_DNS_CACHE = 65536;

// DIRECT 业务不经过可切换策略组，避免 UI 误选把高敏业务送往代理。
function directPrivacyRules() {
  const rules = [];
  [
    'com.eg.android.AlipayGphone', 'com.unionpay', 'com.binance.dev', 'com.bybit.app',
  ].forEach(function (pkg) {
    rules.push('PROCESS-NAME,' + pkg + ',DIRECT');
  });
  HIGH_SENSITIVITY_DIRECT_DOMAINS
    .filter(function (domain, index, all) { return all.indexOf(domain) === index; })
    .forEach(function (domain) { rules.push('DOMAIN-SUFFIX,' + domain + ',DIRECT'); });
  rules.push('GEOSITE,category-bank-cn,DIRECT');
  PRIVACY_DIRECT_PACKAGES.filter(function (pkg) {
    return ['com.eg.android.AlipayGphone', 'com.unionpay', 'com.binance.dev', 'com.bybit.app']
      .indexOf(pkg) === -1;
  }).concat(DOMESTIC_AI_PACKAGES).forEach(function (pkg) {
    rules.push('PROCESS-NAME,' + pkg + ',DIRECT');
  });
  DOMESTIC_AI_DIRECT_DOMAINS.concat(DOMESTIC_DIRECT_DOMAINS, WECHAT_DIRECT_DOMAINS)
    .filter(function (domain, index, all) { return all.indexOf(domain) === index; })
    .forEach(function (domain) { rules.push('DOMAIN-SUFFIX,' + domain + ',DIRECT'); });
  return rules.filter(function (rule, index, all) { return all.indexOf(rule) === index; });
}

// 异常分支不读原订阅；避免 relay/smart、旧 MATCH 或绕过 TUN 的字段复活。
function emergencyConfig() {
  return {
    mode: 'rule', ipv6: false, 'find-process-mode': 'always', proxies: [],
    'proxy-groups': [makeSelectGroup(SELECT, ['REJECT-DROP'], null)],
    rules: directPrivacyRules().concat(['MATCH,' + SELECT]),
    dns: hardenDns(null), tun: hardenTun(null), sniffer: hardenSniffer(null),
    profile: { 'store-selected': true, 'store-fake-ip': true },
  };
}

// 原订阅组会被重建；dialer-proxy 仅保留具体节点或 DIRECT。悬空/循环链
// 及依赖节点一并排除，不能删掉 dialer 偷换出口。这里只判定已知不支持项。
function sanitizeConcordNodes(out) {
  const input = Array.isArray(out.proxies) ? out.proxies : [];
  const nodes = [];
  let removed = 0;
  input.forEach(function (proxy) {
    if (!isObject(proxy)) return;
    const unsupported = ['tailscale', 'easytier', 'zerotier', 'sudoku', 'trusttunnel']
      .indexOf(proxy.type) !== -1 ||
      ['mkcp', 'kcp', 'mekya'].indexOf(proxy.network) !== -1 ||
      (proxy.type === 'hysteria' && proxy.protocol === 'faketcp') ||
      (proxy.type === 'shadowquic' && Array.isArray(proxy['quic-versions']) &&
        proxy['quic-versions'].indexOf('v2') !== -1) ||
      hasOwn(proxy, 'restls-opts') || hasOwn(proxy, 'tlsmirror-opts') ||
      (proxy.type === 'ss' && (['restls', 'kcptun'].indexOf(proxy.plugin) !== -1 ||
        CONCORD_UNSUPPORTED_SS_CIPHERS.has(String(proxy.cipher).toLowerCase())));
    if (unsupported) { removed++; return; }
    nodes.push(safeCopy(proxy));
  });
  const byName = new Map();
  nodes.forEach(function (node) { if (!byName.has(node.name)) byName.set(node.name, node); });
  const invalid = new Set();
  const done = new Set();
  function valid(name, visiting) {
    if (invalid.has(name)) return false;
    if (done.has(name)) return true;
    if (visiting.has(name) || !byName.has(name)) return false;
    const dialer = byName.get(name)['dialer-proxy'];
    if (dialer !== undefined && dialer !== '' && dialer !== DIRECT) {
      visiting.add(name);
      const ok = typeof dialer === 'string' && valid(dialer, visiting);
      visiting.delete(name);
      if (!ok) { invalid.add(name); return false; }
    }
    done.add(name);
    return true;
  }
  out.proxies = nodes.filter(function (node) {
    const ok = valid(node.name, new Set());
    if (!ok) removed++;
    return ok;
  });
  if (removed) console.warn('[flclash-extend] 已排除 ' + removed + ' 个已知不兼容/无效代理链节点');
  if (isObject(out['proxy-providers'])) {
    console.warn('[flclash-extend] provider 内容需在 Concord 运行时核对 cipher 与 dialer-proxy');
  }
}

function main(config) {
  try {
    if (!isObject(config)) {
      return emergencyConfig();
    }

    // copy-on-write：只构造新对象/新数组，不原地修改传入的 config。
    // safeCopy 跳过 __proto__/constructor/prototype，避免恶意订阅做原型污染。
    const out = safeCopy(config);
    sanitizeConcordNodes(out);
    const proxies = hasOwn(out, 'proxies') && Array.isArray(out.proxies) ? out.proxies : [];
    const providerNames = getProviderNames(
      hasOwn(out, 'proxy-providers') ? out['proxy-providers'] : null,
    );

    if (proxies.length > MAX_NODES_WARN) {
      console.warn('[flclash-extend] 节点数超过 ' + MAX_NODES_WARN + '，选择器可能很大');
    }

    const reserved = new Set(['GLOBAL', 'DIRECT', 'REJECT', 'REJECT-DROP']);
    const groupNames = getGroupNames();
    for (let i = 0; i < groupNames.length; i++) reserved.add(groupNames[i]);

    const collected = collectNodeNames(proxies, reserved);
    if (collected.info > 0) {
      console.warn(
        '[flclash-extend] 从自建组排除 ' + collected.info + ' 个信息节点（未删除 proxies）',
      );
    }
    if (collected.duplicates > 0) {
      console.warn('[flclash-extend] 发现 ' + collected.duplicates + ' 个重名节点，分组只保留首个');
    }
    if (collected.collisions > 0) {
      console.warn('[flclash-extend] 发现 ' + collected.collisions + ' 个节点名与自建组同名');
    }

    // 没有任何可拨号节点时也不能保留订阅的策略：恶意订阅可以把节点命名成
    // 信息节点来触发这条分支，从而绕过全量替换。这里用内置 REJECT-DROP
    // 构造失败关闭的最小配置，并照常清理订阅字段。
    if (collected.names.length === 0 && providerNames.length === 0) {
      console.warn('[flclash-extend] 没有可用节点，改用 REJECT-DROP 失败关闭并清理订阅策略');
      out['proxy-groups'] = [makeSelectGroup(SELECT, ['REJECT-DROP'], null)];
      out.rules = directPrivacyRules().concat(['MATCH,' + SELECT]);
      cleanupUnused(out);
      applyHardening(out, config);
      return out;
    }

    // 全量替换：订阅旧组、旧规则、旧规则集一律不保留。
    const groups = buildGroups(collected.names, providerNames);
    out['proxy-groups'] = groups;
    out.rules = buildRuleSet();
    cleanupUnused(out);
    enableUdp(out);

    applyHardening(out, config);

    if (DEBUG) {
      console.log(
        '[flclash-extend] nodes=' +
          collected.names.length +
          ' providers=' +
          providerNames.length +
          ' groups=' +
          groups.length +
          ' rules=' +
          out.rules.length,
      );
    }

    return out;
  } catch (error) {
    // 不把订阅字段或异常 message 打入日志；异常也不继承原 relay/smart/规则。
    console.error('[flclash-extend] 配置处理异常：隐私 DIRECT，其余 REJECT-DROP');
    try { return emergencyConfig(); } catch (e2) { return { rules: ['MATCH,REJECT-DROP'] }; }
  }
}

function getGroupNames() {
  const names = [SELECT, AUTO, WEBRTC, VOIP, FINAL, FAILOVER, OTHER_REGION, AI];
  for (let i = 0; i < REGION_DEFS.length; i++) {
    names.push(regionGroupName(REGION_DEFS[i]));
  }
  return names;
}

function collectNodeNames(proxies, reserved) {
  const names = [];
  const seen = new Set();
  let duplicates = 0;
  let info = 0;
  let collisions = 0;

  for (let i = 0; i < proxies.length; i++) {
    const proxy = proxies[i];
    if (!isObject(proxy)) continue;
    const name = proxy.name;
    if (typeof name !== 'string' || name.length === 0) continue;
    if (isInfoNode(name)) {
      info++;
      continue;
    }
    if (reserved.has(name)) {
      collisions++;
      continue;
    }
    if (seen.has(name)) {
      duplicates++;
      continue;
    }
    seen.add(name);
    names.push(name);
  }

  return { names: names, duplicates: duplicates, info: info, collisions: collisions };
}

function makeSelectGroup(name, members, providers, defaultSelected) {
  const group = {
    name: name,
    type: 'select',
    proxies: members.slice(),
    // provider 拉取失败或节点为空时，mihomo 默认回退 COMPATIBLE（等同直连），
    // 会造成“代理挂了反而裸奔”。这里失败关闭，宁可拒绝也不泄露真实 IP。
    'empty-fallback': 'REJECT',
  };
  const icon = iconFor(name);
  if (icon) group.icon = icon;
  if (typeof defaultSelected === 'string' && defaultSelected.length > 0) {
    group['default-selected'] = defaultSelected;
  }
  if (providers && providers.length > 0) {
    group.use = providers.slice();
  }
  return group;
}


function buildGroups(nodeNames, providerNames) {
  const groups = [];

  // 地区自动组只对“确有内联节点”的地区创建，避免空组导致内核拒绝加载。
  const regionGroups = buildRegionGroups(nodeNames, providerNames);

  // 手动选择器：真实节点 → 地区组 → 延迟优选。
  // 第一项仍是第一个真实节点；用户在这里选择要固定的节点。
  const selectMembers = nodeNames.slice();
  for (let i = 0; i < regionGroups.length; i++) {
    selectMembers.push(regionGroups[i].name);
  }
  // provider-only 订阅没有内联节点，但 延迟优选 仍可用（成员来自 use），
  // 否则 SELECT 里没有任何低延迟入口。
  if (nodeNames.length > 0 || providerNames.length > 0) {
    selectMembers.push(AUTO);
  }

  // provider-only 时第一项会变成 地区-其他（可能为空）；把默认选择
  // 固定到延迟优选，避免默认落到一个 REJECT 组。
  const selectDefault = nodeNames.length === 0 && providerNames.length > 0 ? AUTO : null;

  // UI 顺序：节点选择第一，故障转移第二，地区组随后，最后是全局延迟优选。
  // mihomo 在解析前会先做 proxyGroupsDagSort，后置引用的成员组会被排到
  // 引用者之前，因此这里可以安全地保持“节点选择在前”的 UI 顺序。
  groups.push(makeSelectGroup(SELECT, selectMembers, providerNames, selectDefault));

  // 真正出口：fallback 包住手动选择器。手动节点健康时一直用它；挂了按
  // 真实节点顺序取第一个可用；恢复后自动切回手动节点。
  if (ENABLE_FAILOVER) {
    groups.push(makeFailoverGroup(nodeNames, providerNames));
  }

  for (let i = 0; i < regionGroups.length; i++) {
    groups.push(regionGroups[i]);
  }

  // 可选低延迟入口：url-test 只在被选中时测速（lazy），不会影响默认出口。
  groups.push(makeAutoGroup(nodeNames, providerNames));

  // AI 业务组：默认第一项是全局出口，保持单出口；手动切到 地区-美国 或
  // DIRECT 时，AI 流量才会单独出口。地区-美国 不存在时只保留全局/DIRECT。
  if (ENABLE_AI_GROUP) {
    const usRegion = PREFIX + '地区-美国';
    const aiMembers = [ROUTE_GROUP];
    for (let i = 0; i < regionGroups.length; i++) {
      if (regionGroups[i].name === usRegion) {
        aiMembers.push(usRegion);
        break;
      }
    }
    aiMembers.push(DIRECT);
    groups.push(makeSelectGroup(AI, aiMembers, null));
  }

  // WebRTC 默认走代理，隐藏真实 IP；国产 App 语音打不通时切到 DIRECT，
  // 需要硬阻断时切到 REJECT-DROP。
  groups.push(makeSelectGroup(WEBRTC, [ROUTE_GROUP, DIRECT, 'REJECT-DROP'], null));

  // VoWiFi/IMS：ePDG 走 IPsec（IKE UDP 500 + NAT-T UDP 4500），默认直连，
  // 让语音注册走物理网络；境外卡 ePDG 被干扰时可在组内切到主节点。
  groups.push(makeSelectGroup(VOIP, [DIRECT, ROUTE_GROUP], null));

  // 未命中兜底：默认跟随主出口，可手动切直连。
  groups.push(makeSelectGroup(FINAL, [ROUTE_GROUP, DIRECT], null));

  return groups;
}

function makeFailoverGroup(nodeNames, providerNames) {
  const group = {
    name: FAILOVER,
    type: 'fallback',
    url: HEALTH_CHECK_URL,
    interval: FAILOVER_INTERVAL,
    timeout: PROBE_TIMEOUT,
    'max-failed-times': FAILOVER_MAX_FAILED,
    'expected-status': HEALTH_CHECK_EXPECTED_STATUS,
    lazy: true,
    // 第一成员是手动选择器；后面的真实节点是故障备选。
    // fallback 不支持 tolerance，这里不要写。
    proxies: [SELECT].concat(nodeNames),
    'empty-fallback': 'REJECT',
  };
  const icon = iconFor(FAILOVER);
  if (icon) group.icon = icon;
  if (providerNames && providerNames.length > 0) {
    group.use = providerNames.slice();
  }
  return group;
}

function makeRegionGroup(matcher, members, providerNames) {
  const group = {
    name: regionGroupName(matcher.def),
    type: 'url-test',
    url: 'https://www.gstatic.com/generate_204',
    interval: 300,
    tolerance: 50,
    timeout: PROBE_TIMEOUT,
    'max-failed-times': 3,
    'expected-status': HEALTH_CHECK_EXPECTED_STATUS,
    lazy: true,
    proxies: members.slice(),
    'empty-fallback': 'REJECT',
  };

  const icon = iconFor(group.name);
  if (icon) group.icon = icon;

  // 有 proxy-provider 时，用同一个地区正则把 provider 节点也纳入；
  // members 已保证组非空，即使 provider 侧没有命中也不会产生空组。
  if (providerNames && providerNames.length > 0) {
    group.use = providerNames.slice();
    group.filter = matcher.filter;
  }

  return group;
}

function buildRegionGroups(nodeNames, providerNames) {
  const groups = [];
  const buckets = [];
  const otherMembers = [];
  for (let i = 0; i < CLASSIFIABLE_MATCHERS.length; i++) {
    buckets.push([]);
  }

  // 一个节点只归入名称中最早出现的具体地区，避免“香港中转美国”这类名称
  // 被同时放进两个地区组，导致地区自动组实际选到另一个地区的出口。
  // 没有具体地区、也不属于欧洲聚合的节点进入“其他”。
  for (let i = 0; i < nodeNames.length; i++) {
    const regionIndex = classifyRegion(nodeNames[i]);
    if (regionIndex !== -1) {
      buckets[regionIndex].push(nodeNames[i]);
      continue;
    }
    if (!matchesAggregateRegion(nodeNames[i])) {
      otherMembers.push(nodeNames[i]);
    }
  }

  for (let i = 0; i < CLASSIFIABLE_MATCHERS.length; i++) {
    if (buckets[i].length === 0) continue;
    groups.push(makeRegionGroup(CLASSIFIABLE_MATCHERS[i], buckets[i], providerNames));
  }

  // 欧洲是聚合组：英国/德国等具体组保留，欧洲组同时覆盖全部欧洲节点。
  for (let i = 0; i < REGION_MATCHERS.length; i++) {
    const matcher = REGION_MATCHERS[i];
    if (!matcher.def.aggregate) continue;
    const members = [];
    for (let j = 0; j < nodeNames.length; j++) {
      if (matchesRegion(matcher, nodeNames[j])) {
        members.push(nodeNames[j]);
      }
    }
    if (members.length > 0) {
      groups.push(makeRegionGroup(matcher, members, providerNames));
    }
  }

  // 其他组：没有未分类内联节点、也没有 provider 时不生成，避免空组。
  if (otherMembers.length > 0 || (providerNames && providerNames.length > 0)) {
    groups.push(makeOtherGroup(otherMembers, providerNames));
  }

  return groups;
}

function makeOtherGroup(members, providerNames) {
  const group = {
    name: OTHER_REGION,
    type: 'url-test',
    url: HEALTH_CHECK_URL,
    interval: 300,
    tolerance: 50,
    timeout: PROBE_TIMEOUT,
    'max-failed-times': 3,
    'expected-status': HEALTH_CHECK_EXPECTED_STATUS,
    lazy: true,
    proxies: members.slice(),
    'empty-fallback': 'REJECT',
  };

  const icon = iconFor(OTHER_REGION);
  if (icon) group.icon = icon;

  // provider 节点名称在脚本阶段不可见，用 exclude-filter 排除已知地区词和
  // 信息节点关键词；剩余节点进入其他组。provider 全被排除时组为空，
  // empty-fallback 会失败关闭。
  if (providerNames && providerNames.length > 0) {
    group.use = providerNames.slice();
    group['exclude-filter'] = OTHER_EXCLUDE_FILTER;
  }

  return group;
}

function makeAutoGroup(nodeNames, providerNames) {
  const group = {
    name: AUTO,
    type: 'url-test',
    url: HEALTH_CHECK_URL,
    interval: 300,
    tolerance: 50,
    timeout: PROBE_TIMEOUT,
    'max-failed-times': 3,
    'expected-status': HEALTH_CHECK_EXPECTED_STATUS,
    lazy: true,
    proxies: nodeNames.slice(),
    'empty-fallback': 'REJECT',
  };
  const icon = iconFor(AUTO);
  if (icon) group.icon = icon;
  if (providerNames && providerNames.length > 0) {
    group.use = providerNames.slice();
  }
  return group;
}

function buildRuleSet() {
  const rules = [];
  const seen = new Set();
  const add = function (rule) {
    if (typeof rule !== 'string' || rule.length === 0) return;
    if (seen.has(rule)) return;
    seen.add(rule);
    rules.push(rule);
  };

  // 隐私最高优先级：先于 DNS IP、通用端口、广告、海外分类与兜底。
  directPrivacyRules().forEach(add);
  NTP_DIRECT_DOMAINS.forEach(function (domain) { add('DOMAIN,' + domain + ',DIRECT'); });
  OVERSEAS_AI_PACKAGES.forEach(function (pkg) {
    add('PROCESS-NAME,' + pkg + ',' + (ENABLE_AI_GROUP ? AI : ROUTE_GROUP));
  });
  OVERSEAS_PROXY_PACKAGES.forEach(function (pkg) {
    add('PROCESS-NAME,' + pkg + ',' + ROUTE_GROUP);
  });

  // 0. DNS 端点固定路径：即使用户把 漏网之鱼 切到直连，
  //    国外 DoH 仍然走代理，国内 DoH 仍然直连，避免 DNS 失败或泄漏。
  add('IP-CIDR,1.1.1.1/32,' + ROUTE_GROUP + ',no-resolve');
  add('IP-CIDR,1.0.0.1/32,' + ROUTE_GROUP + ',no-resolve');
  add('IP-CIDR,223.5.5.5/32,' + DIRECT + ',no-resolve');
  add('IP-CIDR,1.12.12.12/32,' + DIRECT + ',no-resolve');
  add('IP-CIDR,119.29.29.29/32,' + DIRECT + ',no-resolve');

  // 1. VoWiFi / IMS：ePDG 的 IPsec 由 IKE（UDP 500）与 NAT-T（UDP 4500）承载。
  //    默认直连，让语音注册走物理网络；境外卡 ePDG 被干扰时在组内切代理
  //    （节点需支持 UDP，且仍然可能被运营商/MTU 卡住）。
  add('DST-PORT,500,' + VOIP);
  add('DST-PORT,4500,' + VOIP);
  add('DOMAIN-SUFFIX,3gppnetwork.org,' + VOIP);

  // 1. 国产 ROM 的系统时间服务器直连。NTP 是 UDP 123，代理节点大多不
  //    转发；时间漂移会让 TLS 证书校验失败，表现为海外 App 全部连不上。
  for (let i = 0; i < NTP_DIRECT_DOMAINS.length; i++) {
    add('DOMAIN,' + NTP_DIRECT_DOMAINS[i] + ',' + DIRECT);
  }
  // 硬编码 IP 对时的设备拿不到域名，只能按端口兜底。代价是任何 App 都能
  // 借 UDP 123 绕过代理泄漏真实 IP；默认关闭，只保留上面的域名白名单。
  if (ALLOW_NTP_PORT_DIRECT) {
    add('DST-PORT,123,' + DIRECT);
  }

  // 2. 微信/QQ/企业微信域名直连。放在 WebRTC 端口规则之前，避免国产语音/
  //    视频的域名连接被后面的 STUN/TURN 端口规则送进代理。
  for (let i = 0; i < WECHAT_DIRECT_DOMAINS.length; i++) {
    add('DOMAIN-SUFFIX,' + WECHAT_DIRECT_DOMAINS[i] + ',' + DIRECT);
  }

  // 3. 国内银行、政务、Apple/Microsoft/Steam，以及校园/办公/高频服务直连。
  //    分类规则优先覆盖银行、Apple 和游戏服务；精确域名规则覆盖校园等业务。
  [
    'category-bank-cn',
    'apple-cn',
    'microsoft@cn',
    'steam@cn',
    'category-games@cn',
  ].forEach(function (geosite) {
    add('GEOSITE,' + geosite + ',' + DIRECT);
  });
  add('DOMAIN-SUFFIX,gov.cn,' + DIRECT);
  for (let i = 0; i < DOMESTIC_DIRECT_DOMAINS.length; i++) {
    add('DOMAIN-SUFFIX,' + DOMESTIC_DIRECT_DOMAINS[i] + ',' + DIRECT);
  }
  add('DOMAIN,map.baidu.com,' + DIRECT);
  add('DOMAIN,map.qq.com,' + DIRECT);

  // 可选广告拦截。该分类可能误伤登录、支付和页面资源，必须手动开启。
  if (ENABLE_ADBLOCK) {
    add('GEOSITE,category-ads-all,REJECT');
  }

  // 4. WebRTC / STUN：默认送进 WebRTC（默认成员为全局出口，可切 DIRECT）。
  for (let i = 0; i < WEBRTC_PORTS.length; i++) {
    add('DST-PORT,' + WEBRTC_PORTS[i] + ',' + WEBRTC);
  }
  // 只匹配真正的 STUN 服务域名。旧版 DOMAIN-KEYWORD,stun 会误伤名字里
  // 含 "stun" 的普通站点（如 stunna.com），也会让所有 STUN 流量被兜底。
  add('DOMAIN-SUFFIX,stun.l.google.com,' + WEBRTC);
  add('DOMAIN-SUFFIX,stun1.l.google.com,' + WEBRTC);
  add('DOMAIN-SUFFIX,stun.services.mozilla.com,' + WEBRTC);

  // 5. 学术、期刊和 MOOC 走主出口，保持默认单出口。
  add('GEOSITE,category-scholar-!cn,' + ROUTE_GROUP);
  for (let i = 0; i < SCHOLAR_PROXY_DOMAINS.length; i++) {
    add('DOMAIN-SUFFIX,' + SCHOLAR_PROXY_DOMAINS[i] + ',' + ROUTE_GROUP);
  }

  // 6. 业务域名优先，避免被后面的 CN/兜底规则抢走。
  // AI 分类在 ENABLE_AI_GROUP=true 时进入 AI 组；其余分类走全局出口。
  for (let i = 0; i < BUSINESS.length; i++) {
    const def = BUSINESS[i];
    const target = ENABLE_AI_GROUP && def.split === true ? AI : ROUTE_GROUP;
    for (let j = 0; j < def.domains.length; j++) {
      add('DOMAIN-SUFFIX,' + def.domains[j] + ',' + target);
    }
  }

  // Lebara UK：账户/激活/自助服务走主出口。想做"英国 IP 注册"时，在
  // 节点选择 里挑一个英国节点，Lebara 的网页与 App 就会从英国 IP 出去
  // （VoWiFi 的 IMS 流量在 Android 上绕过所有 VPN，这条规则管不到它）。
  add('DOMAIN-SUFFIX,lebara.com,' + ROUTE_GROUP);
  add('DOMAIN-SUFFIX,lebara.co.uk,' + ROUTE_GROUP);

  // Google 全系必须在 CN 直连之前显式走代理。Play 商店下载经常使用
  // googleapis.com / gstatic.com / gvt1.com，后两者容易被 geosite:cn 或
  // GEOIP,CN 误判为国内直连，表现为“等待中”永远不开始。
  add('GEOSITE,google,' + ROUTE_GROUP);

  // 4. 本地/私网域名与 IP 直连。
  const privateSuffixes = getPrivateDomainSuffixes();
  for (let i = 0; i < privateSuffixes.length; i++) {
    add('DOMAIN-SUFFIX,' + privateSuffixes[i] + ',' + DIRECT);
  }
  for (let i = 0; i < PRIVATE_CIDRS.length; i++) {
    add(privateCidrRule(PRIVATE_CIDRS[i]));
  }
  add('GEOSITE,private,' + DIRECT);

  // 5. 国内后缀快速直连：DOMAIN-SUFFIX 比 GEOSITE/GEOIP 更便宜，
  //    也能在 Geo 数据缺失时兜住 .cn 域名，减少无谓代理和 DNS 等待。
  add('DOMAIN-SUFFIX,cn,' + DIRECT);
  add('DOMAIN-SUFFIX,xn--fiqs8s,' + DIRECT);
  add('DOMAIN-SUFFIX,xn--fiqz9s,' + DIRECT);

  // 6. 境外域名先走代理，再放 CN 直连。顺序与参考项目一致：
  //    先 geolocation-!cn，避免“境外域名解析到 CN CDN”被 GEOIP,CN 误判直连。
  add('GEOSITE,geolocation-!cn,' + ROUTE_GROUP);
  add('GEOSITE,cn,' + DIRECT);
  add('GEOIP,CN,' + DIRECT + ',no-resolve');

  // 7. 唯一兜底。默认跟随主选择，避免出现第二个出口。
  add('MATCH,' + FINAL);

  return rules;
}

function getPrivateDomainSuffixes() {
  const suffixes = [];
  for (let i = 0; i < LOCAL_DNS_POLICY_KEYS.length; i++) {
    const key = LOCAL_DNS_POLICY_KEYS[i];
    if (key === 'geosite:private') continue;
    if (key.indexOf('+.') === 0) suffixes.push(key.slice(2));
  }
  return suffixes;
}

function privateCidrRule(cidr) {
  const type = cidr.indexOf(':') === -1 ? 'IP-CIDR' : 'IP-CIDR6';
  return type + ',' + cidr + ',' + DIRECT + ',no-resolve';
}

function cleanupUnused(out) {
  if (hasOwn(out, 'rule-providers')) {
    const count = isObject(out['rule-providers']) ? Object.keys(out['rule-providers']).length : 0;
    delete out['rule-providers'];
    if (count > 0) {
      console.warn('[flclash-extend] 已移除订阅 rule-providers ' + count + ' 个（规则已全量内联）');
    }
  }
  if (hasOwn(out, 'geox-url')) {
    delete out['geox-url'];
    console.warn('[flclash-extend] 已移除订阅 geox-url，使用 FlClash 内置 Geo 数据');
  }
  // 订阅里残留的 listeners/tunnels 由内核直接监听，可能在本机甚至局域网
  // 开放未认证的代理入口；端口类字段由 FlClash 强制，这里一并清掉。
  const stray = ['listeners', 'tunnels', 'tproxy-port', 'redir-port'];
  for (let i = 0; i < stray.length; i++) {
    const key = stray[i];
    if (!hasOwn(out, key)) continue;
    delete out[key];
    console.warn('[flclash-extend] 已移除订阅 ' + key + '（本机监听入口）');
  }

  // mihomo 除 listeners/tunnels 外，还会从这些字段直接启动入站服务器：
  // tuic-server、ss-config（ss:// URL）、vmess-config（vmess:// URL）。
  // FlClash 只在 safeMode 清理它们，普通模式必须由脚本兜底。
  const serverKeys = ['tuic-server', 'ss-config', 'vmess-config', 'iptables'];
  for (let i = 0; i < serverKeys.length; i++) {
    const key = serverKeys[i];
    if (!hasOwn(out, key)) continue;
    const value = out[key];
    const active =
      key === 'tuic-server' || key === 'iptables'
        ? isObject(value) && value.enable === true
        : typeof value === 'string' && value.length > 0;
    delete out[key];
    if (active) {
      console.warn('[flclash-extend] 已移除订阅 ' + key + '（入站服务器/转发）');
    }
  }

  // 本机/LAN 代理入口与控制面。FlClash 会用应用设置覆盖这些字段；
  // 脚本内删除是为了在异常分支或其它客户端里也不依赖应用层兜底。
  const inbound = [
    'allow-lan',
    'bind-address',
    'lan-allowed-ips',
    'lan-disallowed-ips',
    'external-controller',
    'external-controller-tls',
    'external-controller-unix',
    'external-controller-pipe',
    'external-ui',
    'external-ui-url',
    'secret',
    'authentication',
    'skip-auth-prefixes',
    'inbound-tfo',
    'inbound-mptcp',
    'port',
    'socks-port',
    'mixed-port',
  ];
  let droppedInbound = 0;
  for (let i = 0; i < inbound.length; i++) {
    if (!hasOwn(out, inbound[i])) continue;
    delete out[inbound[i]];
    droppedInbound++;
  }
  if (droppedInbound > 0) {
    console.warn('[flclash-extend] 已移除订阅 ' + droppedInbound + ' 个入站/控制字段');
  }
}

// 顶层字段允许列表：最后一步执行，确保任何未被显式重建的订阅字段都不会
// 进入内核。FlClash 需要由应用层管理的字段（端口、控制器、认证等）会在
// 脚本之后写入，不受影响。
function pruneTopLevel(out) {
  const allowed = {};
  for (let i = 0; i < KEEP_TOP_LEVEL.length; i++) {
    allowed[KEEP_TOP_LEVEL[i]] = true;
  }
  const keys = Object.keys(out);
  let dropped = 0;
  for (let i = 0; i < keys.length; i++) {
    if (hasOwn(allowed, keys[i])) continue;
    delete out[keys[i]];
    dropped++;
  }
  if (dropped > 0) {
    console.warn('[flclash-extend] 已丢弃 ' + dropped + ' 个未知/危险顶层字段');
  }
}

// 订阅自带的 TLS 校验关闭与明文 Provider 下载无法安全地自动改写
// （改写会破坏自签名节点），至少给出可见告警。
function warnInsecureProxyFields(out) {
  let skipVerify = 0;
  let plainProvider = 0;

  if (Array.isArray(out.proxies)) {
    for (let i = 0; i < out.proxies.length; i++) {
      const proxy = out.proxies[i];
      if (isObject(proxy) && proxy['skip-cert-verify'] === true) skipVerify++;
    }
  }

  if (isObject(out['proxy-providers'])) {
    const providers = out['proxy-providers'];
    for (const key in providers) {
      if (!Object.prototype.hasOwnProperty.call(providers, key)) continue;
      const provider = providers[key];
      if (!isObject(provider)) continue;
      if (provider['skip-cert-verify'] === true) skipVerify++;
      if (isObject(provider.override) && provider.override['skip-cert-verify'] === true) {
        skipVerify++;
      }
      if (
        typeof provider.url === 'string' &&
        provider.url.length > 0 &&
        !/^https:\/\//i.test(provider.url)
      ) {
        plainProvider++;
      }
    }
  }

  if (skipVerify > 0) {
    console.warn(
      '[flclash-extend] 订阅含 ' + skipVerify + ' 处 skip-cert-verify，未强制关闭（可能被中间人）',
    );
  }
  if (plainProvider > 0) {
    console.warn(
      '[flclash-extend] 订阅含 ' + plainProvider + ' 个非 HTTPS proxy-provider URL（节点列表可能被篡改）',
    );
  }
}

function enableUdp(out) {
  let changed = 0;

  // safeCopy 是浅拷贝，proxies 数组仍然指向订阅对象。这里先复制数组和
  // 需要改的 proxy/provider 对象，避免修改调用方传入的 config。
  if (hasOwn(out, 'proxies') && Array.isArray(out.proxies)) {
    const proxies = [];
    for (let i = 0; i < out.proxies.length; i++) {
      const proxy = out.proxies[i];
      if (!isObject(proxy) || hasOwn(proxy, 'udp')) {
        proxies.push(proxy);
        continue;
      }
      const copy = safeCopy(proxy);
      copy.udp = true;
      proxies.push(copy);
      changed++;
    }
    out.proxies = proxies;
  }

  if (hasOwn(out, 'proxy-providers') && isObject(out['proxy-providers'])) {
    const providers = {};
    for (const key in out['proxy-providers']) {
      if (!Object.prototype.hasOwnProperty.call(out['proxy-providers'], key)) continue;
      const src = out['proxy-providers'][key];
      if (!isObject(src)) {
        providers[key] = src;
        continue;
      }
      const provider = safeCopy(src);
      const override = isObject(provider.override) ? safeCopy(provider.override) : {};
      if (!hasOwn(override, 'udp')) {
        override.udp = true;
        changed++;
      }
      provider.override = override;
      providers[key] = provider;
    }
    out['proxy-providers'] = providers;
  }

  if (DEBUG && changed > 0) {
    console.log('[flclash-extend] 为 ' + changed + ' 个未声明 udp 的代理补 udp:true');
  }
}

function getProviderNames(providers) {
  const names = [];
  if (!isObject(providers)) {
    return names;
  }
  for (const key in providers) {
    if (Object.prototype.hasOwnProperty.call(providers, key) && typeof key === 'string' && key) {
      names.push(key);
    }
  }
  return names;
}

function applyHardening(out, config) {
  applyRuntimePerformance(out);

  // 强制 rule 模式：订阅不能把 mode 改成 global/direct 绕过规则。
  // FlClash 应用层仍会以自己的模式设置覆盖。
  out.mode = 'rule';
  // FlClash 宿主可能覆盖；Android App 身份查找必须实机验证。
  out['find-process-mode'] = 'always';

  // 订阅里的 hosts 可以绕过 DNS/域名规则；默认清空，只保留客户端自己的
  // Hosts 覆写（FlClash 会在脚本之后应用应用级设置）。
  if (hasOwn(out, 'hosts')) {
    const hostsCount = isObject(out.hosts) ? Object.keys(out.hosts).length : 0;
    delete out.hosts;
    if (hostsCount > 0) {
      console.warn('[flclash-extend] 已清除订阅 hosts 映射 ' + hostsCount + ' 条');
    }
  }
  out.dns = hardenDns(hasOwn(config, 'dns') ? config.dns : null);
  out.tun = hardenTun(hasOwn(config, 'tun') ? config.tun : null);
  out.sniffer = hardenSniffer(hasOwn(config, 'sniffer') ? config.sniffer : null);

  warnInsecureProxyFields(out);
  pruneTopLevel(out);
}

function applyRuntimePerformance(out) {
  // 连接层优化：并发建连 + 统一延迟 + 更长 keep-alive，减少握手和反复建连。
  out['unified-delay'] = true;
  out['tcp-concurrent'] = true;
  out['keep-alive-interval'] = 30;
  out['keep-alive-idle'] = 30;
  out['disable-keep-alive'] = false;

  // 禁止 IPv6 出口，避免同一域名出现 IPv4/IPv6 两个出口或绕过规则。
  out.ipv6 = false;

  // 记住手动选择的节点和 fake-ip，重启后不必重新选节点/重新解析。
  const profile = {};
  profile['store-selected'] = true;
  profile['store-fake-ip'] = true;
  out.profile = profile;
}

function hardenDns(dns) {
  const next = pickFields(dns, ['fake-ip-range', 'fake-ip-filter-mode', 'fake-ip-filter',
    'cache-max-size', 'nameserver-policy']);

  // 严格 DNS 接管：所有字段都显式给出，避免 FlClash 在 enable 非 true 时
  // 套用 baseline 造成 nameserver 不一致。
  next.enable = true;
  next.ipv6 = false;
  next['respect-rules'] = true;
  next['use-system-hosts'] = false;
  next['direct-nameserver-follow-policy'] = true;
  next['prefer-h3'] = false;
  next['cache-algorithm'] = 'arc';
  // 手机常见短连接/重复解析场景，4096 条缓存只占少量内存，能明显减少
  // 重复 DoH 往返；只在订阅值更小时上调，不缩小用户显式配置。
  // mihomo/FlClash 的字段名是 cache-max-size，不是 cache-size。
  const cacheSize = Number(next['cache-max-size']);
  if (!isFinite(cacheSize) || cacheSize < 4096) {
    next['cache-max-size'] = 4096;
  } else if (cacheSize > MAX_DNS_CACHE) {
    // 订阅可以把 cache-max-size 写成 1e9 之类，导致缓存无界增长。
    next['cache-max-size'] = MAX_DNS_CACHE;
  }
  next['default-nameserver'] = DNS_DOMESTIC_PLAIN.slice();
  next.nameserver = DNS_FOREIGN_DOH.slice();
  next['proxy-server-nameserver'] = DNS_DOMESTIC_DOH.slice();
  next['direct-nameserver'] = DNS_DOMESTIC_DOH.slice();
  next['enhanced-mode'] = 'fake-ip';

  if (!isSafeFakeIpRange(next['fake-ip-range'])) {
    if (typeof next['fake-ip-range'] === 'string' && next['fake-ip-range'].length > 0) {
      console.warn('[flclash-extend] 已重置不安全的 fake-ip-range');
    }
    next['fake-ip-range'] = DEFAULT_FAKE_IP_RANGE;
  }

  // 订阅写入 0.0.0.0 的 DNS 监听可能是开放解析器/端口冲突。
  // FlClash 自己管理 TUN/DNS，删除而不是保留。
  if (hasOwn(next, 'listen')) {
    console.warn('[flclash-extend] 已移除订阅 dns.listen');
    delete next.listen;
  }
  if (hasOwn(next, 'hosts')) {
    const hostsCount = isObject(next.hosts) ? Object.keys(next.hosts).length : 0;
    delete next.hosts;
    if (hostsCount > 0) {
      console.warn('[flclash-extend] 已清除订阅 dns.hosts ' + hostsCount + ' 条');
    }
  }

  // private 域名走系统 DNS（通常是路由器/DHCP DNS），CN 域名走国内 DoH。
  // 旧版脚本写过 geosite:private,cn；这里拆开，避免 private 被公共 DoH 解析。
  let policy = isObject(next['nameserver-policy']) ? safeCopy(next['nameserver-policy']) : {};
  if (hasOwn(policy, 'geosite:private,cn')) {
    console.warn('[flclash-extend] 已拆分 geosite:private,cn DNS 策略');
    delete policy['geosite:private,cn'];
  }
  policy = sanitizeNameserverPolicy(policy);

  // 不让订阅决定“哪个域名走哪个解析器”：
  //   - CN 固定国内 DoH；
  //   - 境外固定 Cloudflare DoH（无 ECS）；
  //   - 私网/本地固定系统 DNS，避免局域网域名被发到公共 DoH。
  policy['geosite:cn'] = DNS_DOMESTIC_DOH.slice();
  policy['geosite:geolocation-!cn'] = DNS_FOREIGN_DOH.slice();
  // ePDG/IMS 用国内 DoH 直接解析（3GPP 记录是公网记录）：国内解析最快，
  // 且不依赖代理链路。若运营商用分域 DNS（split-horizon），改成 ['system']。
  policy['+.3gppnetwork.org'] = DNS_DOMESTIC_DOH.slice();
  // 教育/校园登录与认证域名使用国内 DoH，避免落到境外解析器。
  for (let i = 0; i < DOMESTIC_EDU_DIRECT_DOMAINS.length; i++) {
    policy['+.' + DOMESTIC_EDU_DIRECT_DOMAINS[i]] = DNS_DOMESTIC_DOH.slice();
  }
  policy['geosite:private'] = ['system'];
  HIGH_SENSITIVITY_DIRECT_DOMAINS.concat(DOMESTIC_AI_DIRECT_DOMAINS, DOMESTIC_DIRECT_DOMAINS)
    .forEach(function (domain) { policy['+.' + domain] = DNS_DOMESTIC_DOH.slice(); });
  policy['geosite:category-bank-cn'] = DNS_DOMESTIC_DOH.slice();
  for (let i = 0; i < LOCAL_DNS_POLICY_KEYS.length; i++) {
    const key = LOCAL_DNS_POLICY_KEYS[i];
    if (key === 'geosite:private') continue;
    policy[key] = ['system'];
  }
  next['nameserver-policy'] = policy;

  // fake-ip-filter 只做并集；whitelist 模式下不擅自追加，避免改变原语义。
  const filterMode =
    typeof next['fake-ip-filter-mode'] === 'string'
      ? next['fake-ip-filter-mode'].toLowerCase()
      : 'blacklist';
  if (filterMode !== 'whitelist') {
    next['fake-ip-filter'] = mergeStringList(next['fake-ip-filter'], DNS_FAKE_IP_FILTER);
  }

  // 无 fallback、无 fallback-filter：DoH 失败就失败，不回退运营商 DNS。
  next.fallback = [];
  if (hasOwn(next, 'fallback-filter')) {
    delete next['fallback-filter'];
  }
  return next;
}

function isSafeFakeIpRange(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(value.trim());
  if (!match) return false;
  const a = Number(match[1]);
  const b = Number(match[2]);
  const c = Number(match[3]);
  const d = Number(match[4]);
  const prefix = Number(match[5]);
  if (a > 255 || b > 255 || c > 255 || d > 255) return false;
  if (prefix < 15 || prefix > 24) return false;
  // 只允许 198.18.0.0/15，避免与私网 route-exclude 冲突。
  return a === 198 && (b === 18 || b === 19);
}

function policyValues(value) {
  if (Array.isArray(value)) return value.slice();
  return [value];
}

function isSecureDnsValue(value) {
  // mihomo 支持 DoH(https://)、DoT(tls://)、DoQ(quic://)；
  // h3 通过 https://...#h3=true 表达，不接受未知 scheme。
  return typeof value === 'string' && /^(https|tls|quic):\/\/\S+$/i.test(value.trim());
}

function isLocalDnsValue(value) {
  if (typeof value !== 'string') return false;
  return value === 'system' || value === 'system://' || /^dhcp:\/\//i.test(value);
}

function isPlainDnsValue(value) {
  if (typeof value !== 'string') return false;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(value);
  if (ipv4) {
    for (let i = 1; i <= 4; i++) {
      if (Number(ipv4[i]) > 255) return false;
    }
    return true;
  }
  return value.indexOf(':') !== -1 && /^[0-9a-f:]+$/i.test(value);
}

function isLocalPolicyKey(key) {
  const lower = String(key).toLowerCase();
  for (let i = 0; i < LOCAL_DNS_POLICY_KEYS.length; i++) {
    if (lower === LOCAL_DNS_POLICY_KEYS[i].toLowerCase()) return true;
  }
  return false;
}

function isKnownPolicyKey(key) {
  const lower = String(key).toLowerCase();
  return (
    lower === 'geosite:cn' ||
    lower === 'geosite:private' ||
    lower === 'geolocation-!cn' ||
    isLocalPolicyKey(key)
  );
}

function isAllowedPolicyValue(value, key) {
  if (isSecureDnsValue(value)) return true;
  if (!isLocalPolicyKey(key)) return false;
  return isLocalDnsValue(value) || isPlainDnsValue(value);
}

function sanitizeNameserverPolicy(policy) {
  const out = {};
  let dropped = 0;
  const keys = Object.keys(policy);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key === 'geosite:private,cn') continue;
    if (!isKnownPolicyKey(key)) {
      dropped++;
      continue;
    }
    const values = policyValues(policy[key]);
    const kept = [];
    for (let j = 0; j < values.length; j++) {
      const value = typeof values[j] === 'string' ? values[j].trim() : values[j];
      if (isAllowedPolicyValue(value, key)) {
        if (kept.indexOf(value) === -1) kept.push(value);
      } else {
        dropped++;
      }
    }
    if (kept.length === 1) out[key] = kept[0];
    else if (kept.length > 1) out[key] = kept;
  }
  if (dropped > 0) {
    console.warn('[flclash-extend] 已丢弃 ' + dropped + ' 项不安全的 DNS 策略');
  }
  return out;
}

function mergeStringList(existing, defaults) {
  const out = [];
  const seen = new Set();
  const add = function (value) {
    if (typeof value !== 'string' || value.length === 0) return;
    if (seen.has(value)) return;
    seen.add(value);
    out.push(value);
  };

  if (Array.isArray(existing)) {
    for (let i = 0; i < existing.length; i++) add(existing[i]);
  }
  for (let i = 0; i < defaults.length; i++) add(defaults[i]);
  return out;
}

function hardenTun(tun) {
  const next = pickFields(tun, ['enable', 'stack', 'device', 'auto-route', 'dns-hijack']);
  // Android 上 FlClash 不暴露 strict-route，且 sing-tun 是否读取不确定；
  // 这里仍写入，供 Windows/Linux 复用，不作为 Android 验收项。
  next['strict-route'] = true;

  // 不继承订阅的排除路由：恶意/被篡改订阅可以用 0.0.0.0/0 让所有流量
  // 绕过 TUN（界面仍显示已连接），造成真实 IP 泄漏。需要自定义排除的
  // 用户在 FlClash 应用层设置，而不是信任订阅。
  let dropped = 0;
  if (EXCLUDE_PRIVATE_ROUTES) {
    if (
      Array.isArray(next['route-exclude-address']) &&
      next['route-exclude-address'].length > 0
    ) {
      dropped++;
    }
    next['route-exclude-address'] = PRIVATE_CIDRS.slice();
  } else if (hasOwn(next, 'route-exclude-address')) {
    delete next['route-exclude-address'];
    dropped++;
  }

  // 这些字段同样可以扩大或取消 TUN 的接管范围，一律不继承。
  const routeKeys = [
    'inet4-route-exclude-address',
    'inet6-route-exclude-address',
    'route-exclude-address-set',
    'route-address',
    'inet4-route-address',
    'inet6-route-address',
  ];
  for (let i = 0; i < routeKeys.length; i++) {
    if (!hasOwn(next, routeKeys[i])) continue;
    delete next[routeKeys[i]];
    dropped++;
  }

  // 订阅可以把指定 App/UID 排除出 VPN，让目标 App 直连泄漏。
  const packageKeys = [
    'include-package',
    'exclude-package',
    'include-uid',
    'include-uid-range',
    'exclude-uid',
    'exclude-uid-range',
    'include-android-user',
    'exclude-android-user',
  ];
  for (let i = 0; i < packageKeys.length; i++) {
    if (!hasOwn(next, packageKeys[i])) continue;
    delete next[packageKeys[i]];
    dropped++;
  }

  if (dropped > 0) {
    console.warn('[flclash-extend] 已丢弃 ' + dropped + ' 项订阅 TUN 路由/包名覆盖');
  }

  // 不写 enable/stack/device/auto-route/dns-hijack：FlClash 应用层会覆盖。
  return next;
}

function hardenSniffer(sniffer) {
  // 域名嗅探：防止 WebRTC/纯 IP 连接绕过域名规则，也减少“DNS 解析路径”
  // 检测中把直连 IP 误判为泄漏。端口集合参考 mihomo 官方示例。
  const next = pickFields(sniffer, ['skip-domain']);
  next.enable = true;
  next['force-dns-mapping'] = true;
  next['parse-pure-ip'] = true;
  // 嗅探到域名后按域名重新匹配规则，避免 fake-ip 被后续 GEOIP 规则误判。
  next['override-destination'] = true;

  const sniff = {};
  const http = {};
  http.ports = ['80', '8080-8880'];
  http['override-destination'] = true;
  sniff.HTTP = http;

  const tls = {};
  tls.ports = ['443', '8443'];
  sniff.TLS = tls;

  const quic = {};
  quic.ports = ['443', '8443'];
  sniff.QUIC = quic;

  next.sniff = sniff;

  // 推送/米家这类长连接不参与嗅探，减少误判和额外解析。
  next['skip-domain'] = mergeStringList(next['skip-domain'], ['+.push.apple.com', '+.mijia.cloud']);
  return next;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// 嵌套配置同样按本脚本需要的字段重建，避免透传未知或旧内核专属字段。
function pickFields(value, keys) {
  const out = {};
  if (!isObject(value)) return out;
  keys.forEach(function (key) { if (hasOwn(value, key)) out[key] = value[key]; });
  return out;
}

function hasOwn(obj, key) {
  if (obj === null || obj === undefined) return false;
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function safeCopy(value) {
  const out = {};
  if (!isObject(value)) return out;
  const keys = Object.keys(value);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    out[key] = value[key];
  }
  return out;
}

// 可选：兼容其他客户端/全局挂载；FlClash 0.9.3 直接求值 main，不依赖这一行。
// globalThis.main = main;
