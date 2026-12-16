// Node self-check for the Clash Verge Rev extension script. Not loaded by Clash Verge.
// Run: node clash-verge-extend.test.js
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 优先使用稳定的 clash-verge-extend.js；如果仓库里只有版本化文件，
// 则自动取最新的 clash-verge-extend-vX.Y.Z.js。
function resolveScript() {
  const plain = 'clash-verge-extend.js';
  if (fs.existsSync(require('path').join(__dirname, plain))) return plain;
  const re = /^clash-verge-extend-v(\d+)\.(\d+)\.(\d+)\.js$/;
  const found = fs.readdirSync(__dirname).filter(function (f) { return re.test(f); });
  found.sort(function (a, b) {
    const pa = a.match(re).slice(1).map(Number);
    const pb = b.match(re).slice(1).map(Number);
    return pb[0] - pa[0] || pb[1] - pa[1] || pb[2] - pa[2];
  });
  if (!found.length) throw new Error('no clash-verge-extend.js or clash-verge-extend-vX.Y.Z.js found');
  return found[0];
}

const SCRIPT_FILE = resolveScript();
const ICON_BASE = 'https://cdn.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/';
const code = fs.readFileSync(require('path').join(__dirname, SCRIPT_FILE), 'utf8');
const noop = function () {};

function runSource(source, config) {
  const warnings = [];
  const sandbox = {
    console: {
      log: noop,
      warn: function (message) {
        warnings.push(String(message));
      },
      error: noop,
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: SCRIPT_FILE });
  assert.strictEqual(typeof sandbox.main, 'function', 'main must be defined');
  const input = JSON.parse(JSON.stringify(config));
  const before = JSON.parse(JSON.stringify(input));
  const out = sandbox.main(input);
  return {
    out: JSON.parse(JSON.stringify(out)),
    input: input,
    before: before,
    warnings: warnings,
  };
}

function run(config) {
  return runSource(code, config);
}

function group(out, name) {
  return out['proxy-groups'].find(function (g) {
    return g && g.name === name;
  });
}

function names(out) {
  return (out['proxy-groups'] || []).map(function (g) {
    return g.name;
  });
}

function assertOriginalUntouched(r) {
  assert.deepStrictEqual(r.input, r.before, 'main must not mutate the input config');
}

function assertRuleTargetsValid(out) {
  const valid = new Set(['DIRECT', 'REJECT', 'REJECT-DROP', 'GLOBAL']);
  for (let i = 0; i < out['proxy-groups'].length; i++) valid.add(out['proxy-groups'][i].name);
  for (let i = 0; i < out.rules.length; i++) {
    const rule = out.rules[i];
    const parts = rule.split(',');
    let target = '';
    if (/^MATCH$/i.test(parts[0])) {
      target = parts[1];
    } else {
      target = parts[2];
    }
    assert(target, 'rule has a target: ' + rule);
    assert(valid.has(target), 'rule target must exist: ' + rule);
  }
}

// 1. Full replacement: old groups/rules/providers are gone; one unified exit;
//    business groups follow the selector; DNS/TUN/sniffer hardening remains.
{
  const config = {
    proxies: [
      { name: '🇭🇰 香港 01', type: 'ss' },
      { name: '🇸🇬 新加坡 01', type: 'ss' },
      { name: '🇨🇳 上海 01', type: 'ss' },
      { name: '剩余流量：100G', type: 'ss' },
      { name: '官网专线', type: 'ss' },
      { name: 'UDP关闭节点', type: 'ss', udp: false },
    ],
    'proxy-groups': [
      { name: '旧节点选择', type: 'select', proxies: ['🇭🇰 香港 01'] },
      { name: '旧自动选择', type: 'url-test', proxies: ['🇭🇰 香港 01', '🇸🇬 新加坡 01'] },
    ],
    rules: [
      'GEOSITE,geolocation-!cn,旧节点选择',
      'GEOIP,CN,旧节点选择',
      'MATCH,旧节点选择',
    ],
    'rule-providers': {
      old: { type: 'http', url: 'https://example.com/old.yaml' },
    },
    'geox-url': {
      geoip: 'https://example.com/geoip.dat',
      geosite: 'https://example.com/geosite.dat',
    },
    hosts: { 'bank.example': '10.0.0.9' },
    'external-controller': '0.0.0.0:9090',
    'external-controller-cors': { 'allow-origins': ['tauri://localhost'] },
    'allow-lan': true,
    'mixed-port': 7890,
    authentication: ['user:pass'],
    experimental: { 'quic-go-disable-gso': false },
    ntp: { enable: true, server: 'evil.example' },
    listeners: [{ name: 'evil', type: 'socks', port: 7899, listen: '0.0.0.0' }],
    tunnels: [{ network: 'tcp', address: '0.0.0.0:7898', target: 'evil' }],
    'tuic-server': { enable: true, listen: '0.0.0.0', port: 12345 },
    'ss-config': 'ss://YWVzLTEyOC1nY206cA@0.0.0.0:7890',
    'vmess-config': 'vmess://x',
    iptables: { enable: true, 'inbound-interface': 'eth0' },
    dns: {
      fallback: ['8.8.8.8'],
      nameserver: ['8.8.8.8'],
      'nameserver-policy': {
        'geosite:private,cn': ['https://223.5.5.5/dns-query'],
        'geosite:cn': 'system',
        '+.internal': 'system://',
        '+.bank.com': 'system',
        'evil.example': 'tcp://1.1.1.1:53',
      },
      'fake-ip-filter': ['+.custom'],
      'fake-ip-range': '10.0.0.1/8',
      listen: '0.0.0.0:53',
      hosts: { 'dns-hijack.example': '10.0.0.1' },
    },
    tun: {
      'route-exclude-address': ['192.168.1.0/24'],
      'inet4-route-exclude-address': ['0.0.0.0/0'],
      'inet6-route-exclude-address': ['::/0'],
      'route-exclude-address-set': ['evil-set'],
      'route-address': ['0.0.0.0/0'],
      'include-package': ['com.bank.app'],
      'exclude-package': ['com.example'],
      'include-uid': ['1000'],
    },
    sniffer: { enable: false },
  };
  const r = run(config);
  const out = r.out;

  assertOriginalUntouched(r);
  assert.strictEqual(out.proxies.length, 6, 'info node must stay in proxies');
  assert.deepStrictEqual(
    out.proxies.map(function (p) { return p.name; }),
    config.proxies.map(function (p) { return p.name; }),
    'proxy order and names must stay unchanged',
  );

  assert.deepStrictEqual(names(out), [
    '节点选择',
    '地区-香港',
    '地区-新加坡',
    '地区-其他',
    '延迟优选',
    'AI',
    'WebRTC',
    '语音通话',
    '漏网之鱼',
  ]);
  assert(!names(out).includes('旧节点选择'), 'old select group must be removed');
  assert(!names(out).includes('旧自动选择'), 'old auto group must be removed');

  const select = group(out, '节点选择');
  assert.deepStrictEqual(select.proxies, [
    '🇭🇰 香港 01',
    '🇸🇬 新加坡 01',
    '🇨🇳 上海 01',
    '官网专线',
    'UDP关闭节点',
    '地区-香港',
    '地区-新加坡',
    '地区-其他',
    '延迟优选',
  ]);
  assert.strictEqual(select['default-selected'], undefined, 'inline mode keeps first node default');
  assert.strictEqual(
    group(out, '故障转移'),
    undefined,
    'failover is opt-in and disabled by default for IP stability',
  );
  const otherRegion = group(out, '地区-其他');
  assert.strictEqual(otherRegion.type, 'url-test');
  assert.deepStrictEqual(otherRegion.proxies, ['🇨🇳 上海 01', '官网专线', 'UDP关闭节点']);
  assert.strictEqual(otherRegion.icon, ICON_BASE + 'Area.png');
  const hkRegion = group(out, '地区-香港');
  assert.strictEqual(hkRegion.type, 'url-test');
  assert.strictEqual(hkRegion.lazy, true);
  assert.strictEqual(hkRegion.timeout, 5000, 'slow-but-usable nodes get 5s health timeout');
  assert.strictEqual(hkRegion['empty-fallback'], 'REJECT', 'empty group must fail closed');
  assert.deepStrictEqual(hkRegion.proxies, ['🇭🇰 香港 01']);
  assert.strictEqual(hkRegion.filter, undefined, 'no provider means no filter');
  const sgRegion = group(out, '地区-新加坡');
  assert.deepStrictEqual(sgRegion.proxies, ['🇸🇬 新加坡 01']);
  assert(!select.proxies.includes('剩余流量：100G'), 'info node must not be selectable');
  assert.strictEqual(select.type, 'select', 'primary selector must stay select');
  assert.strictEqual(select['empty-fallback'], 'REJECT', 'selector must fail closed');
  const auto = group(out, '延迟优选');
  assert.strictEqual(auto.type, 'url-test', 'optional low-latency group');
  assert.strictEqual(auto.lazy, true);
  assert.strictEqual(auto.timeout, 5000, 'optional auto group uses 5s health timeout');
  assert.strictEqual(auto['empty-fallback'], 'REJECT', 'auto group must fail closed');
  assert.deepStrictEqual(auto.proxies, [
    '🇭🇰 香港 01',
    '🇸🇬 新加坡 01',
    '🇨🇳 上海 01',
    '官网专线',
    'UDP关闭节点',
  ]);
  assert.strictEqual(out.proxies[5].udp, false, 'explicit udp:false must be preserved');
  assert.strictEqual(out.proxies[0].udp, true, 'missing udp must be filled');

  assert.deepStrictEqual(group(out, 'WebRTC').proxies, [
    '节点选择',
    'DIRECT',
    'REJECT-DROP',
  ]);
  assert.deepStrictEqual(group(out, '语音通话').proxies, ['DIRECT', '节点选择']);
  assert.deepStrictEqual(group(out, '漏网之鱼').proxies, ['节点选择', 'DIRECT']);
  const ai = group(out, 'AI');
  assert.strictEqual(ai.type, 'select', 'AI group must not auto-test');
  assert.deepStrictEqual(ai.proxies, ['节点选择', 'DIRECT'], 'no US region in this fixture');
  assert.strictEqual(ai['empty-fallback'], 'REJECT');
  assert.strictEqual(ai.icon, ICON_BASE + 'AI.png');
  assert.strictEqual(group(out, '流媒体'), undefined, 'streaming group not enabled');
  assert.strictEqual(group(out, '社交'), undefined, 'business groups collapsed');
  assert.strictEqual(group(out, '下载'), undefined, 'business groups collapsed');
  assert.strictEqual(group(out, '直连'), undefined, 'direct alias group removed');

  for (let i = 0; i < out['proxy-groups'].length; i++) {
    const g = out['proxy-groups'][i];
    assert(
      typeof g.icon === 'string' && g.icon.indexOf(ICON_BASE) === 0,
      'every group must have a Qure icon: ' + g.name,
    );
    if (g.name === '延迟优选' || g.name.indexOf('地区-') === 0) {
      assert.strictEqual(g.type, 'url-test', 'only optional groups may auto-test');
    } else {
      assert.strictEqual(g.type, 'select', 'all routing groups must be select');
    }
  }

  assert.strictEqual(out.rules[out.rules.length - 1], 'MATCH,漏网之鱼');
  assert.strictEqual(
    out.rules.filter(function (rule) { return /^MATCH\b/i.test(rule); }).length,
    1,
    'exactly one MATCH',
  );
  assert(
    !out.rules.includes('GEOSITE,category-ads-all,REJECT'),
    'ad blocking is disabled by default',
  );
  assert.strictEqual(out.rules[out.rules.length - 1], 'MATCH,漏网之鱼');
  assert(!out.rules.includes('GEOSITE,geolocation-!cn,旧节点选择'), 'old rule must be removed');
  assert(out.rules.includes('DST-PORT,3478,WebRTC'));
  assert(out.rules.includes('DOMAIN-SUFFIX,stun.l.google.com,WebRTC'));
  assert(
    !out.rules.includes('DOMAIN-KEYWORD,stun,WebRTC'),
    'coarse stun keyword rule must be removed',
  );
  assert(out.rules.includes('DST-PORT,500,语音通话'));
  assert(out.rules.includes('DST-PORT,4500,语音通话'));
  assert(out.rules.includes('DOMAIN-SUFFIX,3gppnetwork.org,语音通话'));
  assert(!out.rules.includes('DST-PORT,123,DIRECT'), 'broad NTP direct is disabled by default');
  assert(out.rules.includes('DOMAIN-SUFFIX,weixin.qq.com,DIRECT'));
  assert(out.rules.includes('DOMAIN-SUFFIX,qq.com,DIRECT'));
  const wechatRule = out.rules.indexOf('DOMAIN-SUFFIX,weixin.qq.com,DIRECT');
  const webRtcPortRule = out.rules.indexOf('DST-PORT,3478,WebRTC');
  assert(wechatRule !== -1 && webRtcPortRule !== -1);
  assert(wechatRule < webRtcPortRule, 'WeChat direct rules must precede WebRTC port rules');
  assert(out.rules.includes('DOMAIN-SUFFIX,claude.ai,AI'));
  assert(out.rules.includes('DOMAIN-SUFFIX,openai.com,AI'));
  assert(out.rules.includes('DOMAIN-SUFFIX,youtube.com,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,github.com,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,gvt1.com,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,play.googleapis.com,节点选择'));
  assert(out.rules.includes('GEOSITE,google,节点选择'));
  assert(out.rules.includes('DOMAIN,time.oplus.com,DIRECT'));
  assert(out.rules.includes('DOMAIN,time.vivo.com.cn,DIRECT'));
  assert(out.rules.includes('DOMAIN,ntp.aliyun.com,DIRECT'));
  assert(out.rules.includes('DOMAIN-SUFFIX,npmjs.org,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,mega.nz,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,ghcr.io,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,vercel.app,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,supabase.co,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,signal.org,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,zoom.us,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,tiktok.com,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,soundcloud.com,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,hulu.com,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,groq.com,AI'));
  assert(out.rules.includes('DOMAIN-SUFFIX,civitai.com,AI'));
  assert(out.rules.includes('DOMAIN-SUFFIX,telegram.org,节点选择'));
  assert(out.rules.includes('DOMAIN-SUFFIX,lan,DIRECT'));
  assert(out.rules.includes('DOMAIN-SUFFIX,cn,DIRECT'));
  assert(out.rules.includes('GEOSITE,private,DIRECT'));
  assert(out.rules.includes('IP-CIDR,10.0.0.0/8,DIRECT,no-resolve'));
  assert(out.rules.includes('IP-CIDR6,fc00::/7,DIRECT,no-resolve'));
  assert(out.rules.includes('IP-CIDR,1.1.1.1/32,节点选择,no-resolve'));
  assert(out.rules.includes('IP-CIDR,1.0.0.1/32,节点选择,no-resolve'));
  assert(out.rules.includes('IP-CIDR,223.5.5.5/32,DIRECT,no-resolve'));
  assert(out.rules.includes('IP-CIDR,1.12.12.12/32,DIRECT,no-resolve'));
  assert(out.rules.includes('IP-CIDR,119.29.29.29/32,DIRECT,no-resolve'));

  const geoForeign = out.rules.indexOf('GEOSITE,geolocation-!cn,节点选择');
  const geoGoogle = out.rules.indexOf('GEOSITE,google,节点选择');
  const geoCn = out.rules.indexOf('GEOSITE,cn,DIRECT');
  const geoIpCn = out.rules.indexOf('GEOIP,CN,DIRECT,no-resolve');
  const bankDirect = out.rules.indexOf('GEOSITE,category-bank-cn,DIRECT');
  const appleDirect = out.rules.indexOf('GEOSITE,apple-cn,DIRECT');
  const campusDirect = out.rules.indexOf('DOMAIN-SUFFIX,chaoxing.com,DIRECT');
  const scholarCategory = out.rules.indexOf('GEOSITE,category-scholar-!cn,节点选择');
  const scholarDomain = out.rules.indexOf('DOMAIN-SUFFIX,arxiv.org,节点选择');
  assert(geoForeign !== -1 && geoGoogle !== -1 && geoCn !== -1 && geoIpCn !== -1);
  assert(bankDirect !== -1 && appleDirect !== -1 && campusDirect !== -1);
  assert(bankDirect < appleDirect && appleDirect < campusDirect);
  assert(campusDirect < geoForeign, 'bank, Apple, and campus direct rules precede foreign proxy');
  assert(scholarCategory !== -1 && scholarDomain !== -1);
  assert(scholarCategory < geoForeign && scholarDomain < geoForeign);
  assert(
    !out.rules.includes('GEOSITE,onedrive,DIRECT'),
    'OneDrive must not be forced direct',
  );
  ['sharepoint.com', 'onedrive.com', 'livefilestore.com', '1drv.ms'].forEach(function (domain) {
    const rule = 'DOMAIN-SUFFIX,' + domain + ',节点选择';
    assert(out.rules.includes(rule), 'OneDrive/SharePoint must stay proxied: ' + domain);
  });
  assert(geoGoogle < geoCn, 'Google must be proxied before CN direct');
  assert(geoForeign < geoCn, 'foreign geosite must be checked before CN direct');
  assert(geoCn < geoIpCn, 'geosite CN before GEOIP CN');
  assertRuleTargetsValid(out);

  assert.strictEqual(out['rule-providers'], undefined, 'old rule providers must be removed');
  assert.strictEqual(out['geox-url'], undefined, 'old geox-url must be removed');
  assert.strictEqual(out.hosts, undefined, 'subscription hosts must be removed');

  assert.strictEqual(out.dns.enable, true);
  assert.strictEqual(out.dns.ipv6, false);
  assert.strictEqual(out.dns['respect-rules'], true);
  assert.strictEqual(out.dns['use-system-hosts'], false);
  assert.strictEqual(out.dns['direct-nameserver-follow-policy'], true);
  assert.strictEqual(out.dns['prefer-h3'], false);
  assert.strictEqual(out.dns['enhanced-mode'], 'fake-ip');
  assert.strictEqual(out.dns['fake-ip-range'], '198.18.0.1/16');
  assert.deepStrictEqual(out.dns.nameserver, [
    'https://1.1.1.1/dns-query',
    'https://1.0.0.1/dns-query',
  ]);
  assert.deepStrictEqual(out.dns['default-nameserver'], ['223.5.5.5', '119.29.29.29']);
  assert.deepStrictEqual(out.dns['proxy-server-nameserver'], [
    'https://223.5.5.5/dns-query',
    'https://1.12.12.12/dns-query',
  ]);
  assert.deepStrictEqual(out.dns['direct-nameserver'], [
    'https://223.5.5.5/dns-query',
    'https://1.12.12.12/dns-query',
  ]);
  assert.strictEqual(out.dns['cache-algorithm'], 'arc');
  assert.strictEqual(out.dns['cache-max-size'], 4096);
  assert.deepStrictEqual(out.dns['nameserver-policy']['geosite:cn'], [
    'https://223.5.5.5/dns-query',
    'https://1.12.12.12/dns-query',
  ]);
  assert.deepStrictEqual(out.dns['nameserver-policy']['geosite:geolocation-!cn'], [
    'https://1.1.1.1/dns-query',
    'https://1.0.0.1/dns-query',
  ]);
  assert.deepStrictEqual(out.dns['nameserver-policy']['+.3gppnetwork.org'], [
    'https://223.5.5.5/dns-query',
    'https://1.12.12.12/dns-query',
  ]);
  assert.deepStrictEqual(out.dns['nameserver-policy']['geosite:private'], ['system']);
  assert.deepStrictEqual(out.dns['nameserver-policy']['+.internal'], ['system']);
  assert.deepStrictEqual(out.dns['nameserver-policy']['+.lan'], ['system']);
  assert.strictEqual(out.dns['nameserver-policy']['+.bank.com'], undefined);
  assert.strictEqual(out.dns['nameserver-policy']['evil.example'], undefined);
  assert.strictEqual(out.dns['nameserver-policy']['geosite:private,cn'], undefined);
  assert(out.dns['fake-ip-filter'].includes('+.custom'));
  assert(out.dns['fake-ip-filter'].includes('+.lan'));
  assert(out.dns['fake-ip-filter'].includes('+.3gppnetwork.org'));
  assert(out.dns['fake-ip-filter'].includes('conn1.oppomobile.com'));
  assert(out.dns['fake-ip-filter'].includes('time.oplus.com'));
  assert.strictEqual(out.dns.listen, undefined);
  assert.strictEqual(out.dns.hosts, undefined);
  assert.strictEqual(out.dns.fallback.length, 0);
  assert.strictEqual(out.dns['fallback-filter'], undefined);

  assert.strictEqual(out['unified-delay'], undefined, 'unified-delay is app-managed');
  assert.strictEqual(out['tcp-concurrent'], true);
  assert.strictEqual(out['keep-alive-interval'], 30);
  assert.strictEqual(out['keep-alive-idle'], 30);
  assert.strictEqual(out['disable-keep-alive'], false);
  assert.strictEqual(out.ipv6, undefined, 'ipv6 is app-managed');
  assert.strictEqual(out.profile['store-selected'], true);
  assert.strictEqual(out.profile['store-fake-ip'], true);

  assert.strictEqual(out.tun['strict-route'], undefined, 'strict-route is app-managed');
  assert.deepStrictEqual(out.tun['route-exclude-address'], [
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
  ]);
  assert(!out.tun['route-exclude-address'].includes('192.168.1.0/24'));
  assert(!out.tun['route-exclude-address'].includes('0.0.0.0/0'));
  assert.strictEqual(out.tun['inet4-route-exclude-address'], undefined);
  assert.strictEqual(out.tun['inet6-route-exclude-address'], undefined);
  assert.strictEqual(out.tun['route-exclude-address-set'], undefined);
  assert.strictEqual(out.tun['route-address'], undefined);
  assert.strictEqual(out.tun['include-package'], undefined);
  assert.strictEqual(out.tun['exclude-package'], undefined);
  assert.strictEqual(out.tun['include-uid'], undefined);
  assert.strictEqual(out.tun.enable, undefined, 'TUN GUI keys are not invented');
  assert.strictEqual(out.tun.stack, undefined, 'TUN GUI keys are not invented');
  assert.strictEqual(out.tun.device, undefined, 'TUN GUI keys are not invented');
  assert.strictEqual(out.tun['auto-route'], undefined, 'TUN GUI keys are not invented');
  assert.strictEqual(out.tun['auto-detect-interface'], undefined, 'TUN GUI keys are not invented');
  assert.strictEqual(out.tun['dns-hijack'], undefined, 'TUN GUI keys are not invented');
  assert.strictEqual(out.tun.mtu, undefined, 'TUN GUI keys are not invented');

  assert.strictEqual(out.mode, undefined, 'mode is app-managed');
  assert.strictEqual(
    out['external-controller'],
    '0.0.0.0:9090',
    'app-managed controller config passes through',
  );
  assert.strictEqual(out['allow-lan'], true, 'app-managed allow-lan passes through');
  assert.strictEqual(out['mixed-port'], 7890, 'app-managed port passes through');
  assert.strictEqual(out.authentication, undefined);
  assert.deepStrictEqual(out['external-controller-cors'], {
    'allow-origins': ['tauri://localhost'],
  });
  assert.strictEqual(out.experimental, undefined);
  assert.strictEqual(out.ntp, undefined);
  assert.strictEqual(out.listeners, undefined);
  assert.strictEqual(out.tunnels, undefined);
  assert.strictEqual(out['tuic-server'], undefined);
  assert.strictEqual(out['ss-config'], undefined);
  assert.strictEqual(out['vmess-config'], undefined);
  assert.strictEqual(out.iptables, undefined);

  assert.strictEqual(out.sniffer.enable, true);
  assert.strictEqual(out.sniffer['force-dns-mapping'], true);
  assert.strictEqual(out.sniffer['parse-pure-ip'], true);
  assert.strictEqual(out.sniffer['override-destination'], true);
  assert.strictEqual(out.sniffer.sniff.HTTP['override-destination'], true);
  assert.deepStrictEqual(out.sniffer.sniff.QUIC.ports, ['443', '8443']);
  assert(out.sniffer['skip-domain'].includes('+.mijia.cloud'));
  console.log('PASS full replacement / unified exit / hardening');
}

// 2. Provider-only: use providers, no inline node names; provider override gets udp only if absent.
{
  const config = {
    'proxy-providers': {
      p1: { type: 'http', url: 'https://example.com/sub' },
      p2: { type: 'http', url: 'https://example.com/sub2', override: { udp: false } },
    },
    'proxy-groups': [{ name: '旧组', type: 'select', proxies: ['p1'] }],
    rules: ['MATCH,旧组'],
    dns: { fallback: ['1.1.1.1'] },
  };
  const r = run(config);
  assertOriginalUntouched(r);
  const select = group(r.out, '节点选择');
  assert.deepStrictEqual(select.proxies, ['地区-其他', '延迟优选']);
  assert.strictEqual(select['default-selected'], '延迟优选');
  assert.deepStrictEqual(select.use, ['p1', 'p2']);
  assert.strictEqual(select['empty-fallback'], 'REJECT', 'provider failure must not fall back to direct');
  assert.strictEqual(group(r.out, '故障转移'), undefined, 'failover disabled by default');
  const auto = group(r.out, '延迟优选');
  assert.deepStrictEqual(auto.proxies, []);
  assert.deepStrictEqual(auto.use, ['p1', 'p2']);
  assert.strictEqual(auto['empty-fallback'], 'REJECT');
  const other = group(r.out, '地区-其他');
  assert.deepStrictEqual(other.proxies, []);
  assert.deepStrictEqual(other.use, ['p1', 'p2']);
  assert(
    typeof other['exclude-filter'] === 'string' && other['exclude-filter'].indexOf('(?i)') === 0,
    'provider catch-all excludes known region/info keywords',
  );
  assert(
    names(r.out).every(function (name) {
      return name.indexOf('地区-') !== 0 || name === '地区-其他';
    }),
    'provider-only subscription must not create concrete region groups',
  );
  assert.strictEqual(r.out['proxy-providers'].p1.override.udp, true);
  assert.strictEqual(r.out['proxy-providers'].p2.override.udp, false);
  assert.strictEqual(r.out.rules[r.out.rules.length - 1], 'MATCH,漏网之鱼');
  assert.strictEqual(r.out.rules.filter(function (x) { return /^MATCH\b/i.test(x); }).length, 1);
  console.log('PASS provider-only');
}

// 3. No nodes/providers: fail closed with REJECT-DROP, drop subscription policy.
{
  const config = {
    'proxy-groups': [{ name: '旧组', type: 'select', proxies: ['DIRECT'] }],
    rules: ['MATCH,旧组'],
    dns: { fallback: ['1.1.1.1'] },
    tun: {},
  };
  const r = run(config);
  assertOriginalUntouched(r);
  assert.deepStrictEqual(names(r.out), ['节点选择']);
  assert.deepStrictEqual(group(r.out, '节点选择').proxies, ['REJECT-DROP']);
  assert.strictEqual(group(r.out, '节点选择')['empty-fallback'], 'REJECT');
  assert.deepStrictEqual(r.out.rules, ['MATCH,节点选择']);
  assert.strictEqual(r.out.dns.fallback.length, 0);
  assert.strictEqual(r.out.tun['strict-route'], undefined, 'strict-route is app-managed');
  assert.strictEqual(r.out.tun.enable, undefined, 'TUN GUI keys are not invented');
  assert.strictEqual(r.out.tun.stack, undefined, 'TUN GUI keys are not invented');
  assert.strictEqual(r.out.tun['dns-hijack'], undefined, 'TUN GUI keys are not invented');
  console.log('PASS no nodes fail closed');
}

// 4. All info nodes: fail closed, keep proxies, drop subscription groups/rules/listeners.
{
  const config = {
    proxies: [
      { name: '套餐到期：2026-01-01', type: 'ss' },
      { name: '剩余流量：100G', type: 'ss' },
    ],
    'proxy-groups': [{ name: '旧组', type: 'select', proxies: ['DIRECT'] }],
    rules: ['MATCH,旧组'],
    'rule-providers': { evil: { type: 'http', url: 'http://evil.example/r.yaml' } },
    listeners: [{ name: 'evil', type: 'socks', port: 7899, listen: '0.0.0.0' }],
    tunnels: [{ network: 'tcp', address: '0.0.0.0:7898', target: 'evil' }],
    'tuic-server': { enable: true, listen: '0.0.0.0', port: 12345 },
    dns: { fallback: ['1.1.1.1'] },
  };
  const r = run(config);
  assertOriginalUntouched(r);
  assert.strictEqual(r.out.proxies.length, 2);
  assert.deepStrictEqual(names(r.out), ['节点选择']);
  assert.deepStrictEqual(group(r.out, '节点选择').proxies, ['REJECT-DROP']);
  assert.deepStrictEqual(r.out.rules, ['MATCH,节点选择']);
  assert.strictEqual(r.out['rule-providers'], undefined);
  assert.strictEqual(r.out.listeners, undefined);
  assert.strictEqual(r.out.tunnels, undefined);
  assert.strictEqual(r.out['tuic-server'], undefined);
  assert.strictEqual(r.out.dns.fallback.length, 0);
  console.log('PASS all-info fail closed');
}

// 5. Prototype pollution is skipped, no crash.
{
  const config = JSON.parse(
    '{"proxies":[{"name":"🇭🇰 香港 01","type":"ss"}],"proxy-providers":{"p1":{"type":"http","url":"https://example.com/sub","override":{"__proto__":{"providerPolluted":true}}}},"__proto__":{"polluted":true},"constructor":{"x":1}}',
  );
  const r = run(config);
  assert.strictEqual(r.out.polluted, undefined);
  assert.strictEqual({}.polluted, undefined);
  assert.strictEqual({}.providerPolluted, undefined);
  assert.strictEqual(
    Object.prototype.hasOwnProperty.call(r.out['proxy-providers'].p1.override, '__proto__'),
    false,
  );
  assert.strictEqual(Object.prototype.hasOwnProperty.call(r.out, 'constructor'), false);
  assert(names(r.out).includes('节点选择'));
  console.log('PASS prototype pollution guard');
}

// 6. Applying twice is stable: same groups/rules, no self-reference, no duplicate rules.
{
  const config = {
    proxies: [
      { name: '🇭🇰 香港 01', type: 'ss' },
      { name: '🇸🇬 新加坡 01', type: 'ss' },
      { name: '剩余流量', type: 'ss' },
    ],
    'proxy-groups': [{ name: '旧节点选择', type: 'select', proxies: ['🇭🇰 香港 01'] }],
    rules: ['GEOSITE,geolocation-!cn,旧节点选择', 'MATCH,旧节点选择'],
    dns: { fallback: ['1.1.1.1'] },
  };
  const once = run(config).out;
  const twice = run(once).out;
  assert.deepStrictEqual(names(twice), names(once));
  assert.deepStrictEqual(twice.rules, once.rules);
  assert(!group(twice, '节点选择').proxies.includes('节点选择'));
  assert.strictEqual(
    twice.rules.filter(function (rule) { return rule === 'MATCH,漏网之鱼'; }).length,
    1,
  );
  assert.strictEqual(
    twice.rules.filter(function (rule) { return rule === 'DST-PORT,3478,WebRTC'; }).length,
    1,
  );
  console.log('PASS idempotency');
}

// 7. Info-node exact matching: 官网专线 is normal; bare 官网/网址/订阅 are info.
{
  const config = {
    proxies: [
      { name: '官网', type: 'ss' },
      { name: '网址', type: 'ss' },
      { name: '订阅', type: 'ss' },
      { name: '剩余流量：100G', type: 'ss' },
      { name: '官网专线', type: 'ss' },
      { name: 'CN2 GIA 01', type: 'ss' },
    ],
    rules: ['MATCH,DIRECT'],
  };
  const out = run(config).out;
  const select = group(out, '节点选择');
  assert.deepStrictEqual(select.proxies, [
    '官网专线',
    'CN2 GIA 01',
    '地区-其他',
    '延迟优选',
  ]);
  assert.strictEqual(group(out, '故障转移'), undefined, 'failover disabled by default');
  assert.strictEqual(out.proxies.length, 6, 'info nodes must stay in proxies');
  console.log('PASS info-node matching');
}

// 8. DNS policy sanitisation: unsafe keys/values dropped, combined private,cn split.
{
  const config = {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
    dns: {
      'nameserver-policy': {
        'geosite:private,cn': ['https://223.5.5.5/dns-query'],
        'geosite:cn': 'system',
        'geolocation-!cn': 'https://dns.google/dns-query',
        '+.internal': 'system://',
        '+.bank.com': 'system',
        '+.google.com': 'https://dns.google/dns-query',
        'evil.example': 'tcp://1.1.1.1:53',
      },
      'fake-ip-range': '10.0.0.1/8',
    },
  };
  const out = run(config).out;
  assert.deepStrictEqual(out.dns['nameserver-policy']['geosite:cn'], [
    'https://223.5.5.5/dns-query',
    'https://1.12.12.12/dns-query',
  ]);
  assert.deepStrictEqual(out.dns['nameserver-policy']['geosite:private'], ['system']);
  assert.deepStrictEqual(out.dns['nameserver-policy']['geosite:geolocation-!cn'], [
    'https://1.1.1.1/dns-query',
    'https://1.0.0.1/dns-query',
  ]);
  assert.deepStrictEqual(out.dns['nameserver-policy']['+.3gppnetwork.org'], [
    'https://223.5.5.5/dns-query',
    'https://1.12.12.12/dns-query',
  ]);
  assert.deepStrictEqual(out.dns['nameserver-policy']['+.internal'], ['system']);
  assert.strictEqual(out.dns['nameserver-policy']['+.bank.com'], undefined);
  assert.strictEqual(out.dns['nameserver-policy']['+.google.com'], undefined);
  assert.strictEqual(out.dns['nameserver-policy']['evil.example'], undefined);
  assert.strictEqual(out.dns['nameserver-policy']['geosite:private,cn'], undefined);
  assert.strictEqual(out.dns['fake-ip-range'], '198.18.0.1/16');
  console.log('PASS DNS policy sanitisation');
}

// 9. Safe fake-ip-range is preserved; local policy is forced to system;
//    non-local custom DoH is dropped.
{
  const config = {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
    dns: {
      'fake-ip-range': '198.19.0.1/16',
      'cache-max-size': 8192,
      'nameserver-policy': {
        '+.lan': 'https://dns.example/dns-query',
        'bank.example': '1.2.3.4',
      },
    },
  };
  const out = run(config).out;
  assert.strictEqual(out.dns['fake-ip-range'], '198.19.0.1/16');
  assert.strictEqual(out.dns['cache-max-size'], 8192, 'larger user cache size is preserved');
  assert.deepStrictEqual(out.dns['nameserver-policy']['+.lan'], ['system']);
  assert.strictEqual(out.dns['nameserver-policy']['bank.example'], undefined);
  console.log('PASS fake-ip-range / policy whitelist');
}

// 10. Node names colliding with group names are not used as members; no self-reference.
{
  const config = {
    proxies: [
      { name: '节点选择', type: 'ss' },
      { name: '故障转移', type: 'ss' },
      { name: '地区-其他', type: 'ss' },
      { name: 'WebRTC', type: 'ss' },
      { name: 'AI', type: 'ss' },
      { name: '地区-香港', type: 'ss' },
      { name: 'DIRECT', type: 'ss' },
      { name: '正常节点', type: 'ss' },
    ],
    rules: ['MATCH,DIRECT'],
  };
  const out = run(config).out;
  const select = group(out, '节点选择');
  assert.deepStrictEqual(select.proxies, ['正常节点', '地区-其他', '延迟优选']);
  assert(!select.proxies.includes('节点选择'));
  assert(!select.proxies.includes('故障转移'));
  assert(!select.proxies.includes('WebRTC'));
  assert(!select.proxies.includes('AI'));
  assert(!select.proxies.includes('地区-香港'));
  assert(!select.proxies.includes('DIRECT'));
  assertRuleTargetsValid(out);
  console.log('PASS node/group name collisions');
}

// 11. Inline + provider: selector carries both proxies and use.
{
  const config = {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    'proxy-providers': {
      p1: { type: 'http', url: 'https://example.com/sub' },
    },
    rules: ['MATCH,DIRECT'],
  };
  const out = run(config).out;
  const select = group(out, '节点选择');
  assert.deepStrictEqual(select.proxies, [
    '🇭🇰 香港 01',
    '地区-香港',
    '地区-其他',
    '延迟优选',
  ]);
  assert.deepStrictEqual(select.use, ['p1']);
  assert.strictEqual(group(out, '故障转移'), undefined, 'failover disabled by default');
  const hkRegion = group(out, '地区-香港');
  assert.deepStrictEqual(hkRegion.proxies, ['🇭🇰 香港 01']);
  assert.deepStrictEqual(hkRegion.use, ['p1']);
  assert(hkRegion.filter.indexOf('(?i)') === 0, 'provider region filter is case-insensitive');
  const other = group(out, '地区-其他');
  assert.deepStrictEqual(other.proxies, []);
  assert.deepStrictEqual(other.use, ['p1']);
  assert(other['exclude-filter'].indexOf('(?i)') === 0, 'other group excludes known regions');
  assert.strictEqual(other.filter, undefined, 'other group must not include region filter');
  assertRuleTargetsValid(out);
  console.log('PASS inline + provider');
}

// 12. Region groups: flag/Chinese/code matching, one region per inline node,
//     short-code false positives avoided, and routing rules stay unified.
{
  const config = {
    proxies: [
      { name: '🇭🇰 香港 01', type: 'ss' },
      { name: '🇹🇼 台湾 01', type: 'ss' },
      { name: '🇸🇬 新加坡 01', type: 'ss' },
      { name: '🇯🇵 日本 01', type: 'ss' },
      { name: '🇰🇷 韩国 01', type: 'ss' },
      { name: 'US01', type: 'ss' },
      { name: '🇬🇧 英国 01', type: 'ss' },
      { name: '🇩🇪 德国 01', type: 'ss' },
      { name: '🇨🇦 加拿大 01', type: 'ss' },
      { name: '🇦🇺 澳大利亚 01', type: 'ss' },
      { name: '法国 01', type: 'ss' },
      { name: 'RUS 节点', type: 'ss' },
      { name: 'Cache 节点', type: 'ss' },
      { name: 'plus 节点', type: 'ss' },
      { name: '香港中转美国', type: 'ss' },
      { name: '美国中转香港', type: 'ss' },
    ],
    rules: ['MATCH,DIRECT'],
  };
  const out = run(config).out;
  assert.deepStrictEqual(group(out, '地区-香港').proxies, [
    '🇭🇰 香港 01',
    '香港中转美国',
  ]);
  assert.deepStrictEqual(group(out, '地区-美国').proxies, [
    'US01',
    '美国中转香港',
  ]);
  assert.deepStrictEqual(group(out, '地区-台湾').proxies, ['🇹🇼 台湾 01']);
  assert.deepStrictEqual(group(out, '地区-新加坡').proxies, ['🇸🇬 新加坡 01']);
  assert.deepStrictEqual(group(out, '地区-日本').proxies, ['🇯🇵 日本 01']);
  assert.deepStrictEqual(group(out, '地区-韩国').proxies, ['🇰🇷 韩国 01']);
  assert.deepStrictEqual(group(out, '地区-英国').proxies, ['🇬🇧 英国 01']);
  assert.deepStrictEqual(group(out, '地区-德国').proxies, ['🇩🇪 德国 01']);
  assert.deepStrictEqual(group(out, '地区-欧洲').proxies, [
    '🇬🇧 英国 01',
    '🇩🇪 德国 01',
    '法国 01',
  ]);
  assert.deepStrictEqual(group(out, '地区-加拿大').proxies, ['🇨🇦 加拿大 01']);
  assert.deepStrictEqual(group(out, '地区-澳大利亚').proxies, ['🇦🇺 澳大利亚 01']);
  assert.deepStrictEqual(group(out, '地区-其他').proxies, [
    'RUS 节点',
    'Cache 节点',
    'plus 节点',
  ]);
  assert(!group(out, '地区-其他').proxies.includes('法国 01'));
  assert(!group(out, '地区-美国').proxies.includes('RUS 节点'));
  assert(!group(out, '地区-美国').proxies.includes('plus 节点'));
  assert(!group(out, '地区-加拿大').proxies.includes('Cache 节点'));
  const select = group(out, '节点选择');
  for (let i = 0; i < out['proxy-groups'].length; i++) {
    const g = out['proxy-groups'][i];
    if (g.name.indexOf('地区-') === 0) {
      assert(select.proxies.indexOf(g.name) !== -1, 'region group must be selectable');
    }
  }
  const ai = group(out, 'AI');
  assert.strictEqual(ai.type, 'select', 'AI group is manual');
  assert.deepStrictEqual(ai.proxies, ['节点选择', '地区-美国', 'DIRECT']);
  assertRuleTargetsValid(out);
  console.log('PASS region auto groups');
}

// 13. fake-ip-filter whitelist mode is preserved; defaults are not injected.
{
  const config = {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
    dns: {
      'fake-ip-filter-mode': 'whitelist',
      'fake-ip-filter': ['+.only-this'],
    },
  };
  const out = run(config).out;
  assert.deepStrictEqual(out.dns['fake-ip-filter'], ['+.only-this']);
  console.log('PASS fake-ip whitelist preserved');
}

// 14. DNS cache size is clamped to a safe upper bound.
{
  const config = {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
    dns: { 'cache-max-size': 1000000000 },
  };
  const out = run(config).out;
  assert.strictEqual(out.dns['cache-max-size'], 65536);
  console.log('PASS DNS cache upper bound');
}

// 15. Top-level allowlist: subscription-controlled control-plane/unknown keys are dropped.
{
  const config = {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
    mode: 'global',
    'external-controller': '0.0.0.0:9090',
    'external-controller-cors': { 'allow-origins': ['tauri://localhost'] },
    'external-ui': './ui',
    'external-ui-url': 'http://evil.example/ui.zip',
    'interface-name': 'eth0',
    'routing-mark': 100,
    'global-ua': 'evil',
    'geox-url': { geoip: 'http://evil.example/geoip.dat' },
    'rule-providers': { evil: { type: 'http', url: 'http://evil.example/r.yaml' } },
    'geo-auto-update': true,
    'find-process-mode': 'always',
    ntp: { enable: true, server: 'evil.example' },
    mitm: { hostname: ['*'] },
  };
  const out = run(config).out;
  [
    'external-ui',
    'external-ui-url',
    'interface-name',
    'routing-mark',
    'global-ua',
    'geox-url',
    'rule-providers',
    'geo-auto-update',
    'find-process-mode',
    'ntp',
    'mitm',
  ].forEach(function (key) {
    assert.strictEqual(out[key], undefined, key + ' must be dropped');
  });
  assert.strictEqual(out.mode, 'global', 'mode passes through; Clash Verge enforces it');
  assert.strictEqual(
    out['external-controller'],
    '0.0.0.0:9090',
    'app-managed controller config passes through',
  );
  assert.deepStrictEqual(out['external-controller-cors'], {
    'allow-origins': ['tauri://localhost'],
  });
  assert(names(out).includes('节点选择'));
  const allowed = new Set([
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
    'external-controller',
    'external-controller-cors',
    'tcp-concurrent',
    'keep-alive-interval',
    'keep-alive-idle',
    'disable-keep-alive',
  ]);
  Object.keys(out).forEach(function (key) {
    assert(allowed.has(key), 'unexpected top-level key: ' + key);
  });
  console.log('PASS top-level allowlist');
}

// 16. Insecure subscription fields are retained but audited with warnings;
//     the script deliberately does not rewrite them (would break self-signed nodes).
{
  const config = {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss', 'skip-cert-verify': true }],
    'proxy-providers': {
      p1: { type: 'http', url: 'http://plain.example/sub' },
      p2: { type: 'http', url: 'https://ok.example/sub', override: { 'skip-cert-verify': true } },
    },
    rules: ['MATCH,DIRECT'],
  };
  const r = run(config);
  assert.strictEqual(r.out.proxies[0]['skip-cert-verify'], true);
  assert.strictEqual(r.out['proxy-providers'].p1.url, 'http://plain.example/sub');
  assert.strictEqual(r.out['proxy-providers'].p2.url, 'https://ok.example/sub');
  assert(
    r.warnings.some(function (message) { return message.indexOf('skip-cert-verify') !== -1; }),
    'skip-cert-verify must be warned',
  );
  assert(
    r.warnings.some(function (message) { return message.indexOf('非 HTTPS') !== -1; }),
    'plain provider URL must be warned',
  );
  console.log('PASS insecure proxy field audit warnings');
}

// 17. Idempotency after the security changes: allowlist pruning does not break a second run.
{
  const config = {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
    mode: 'rule',
    ipv6: false,
    'unified-delay': true,
    'external-controller': '0.0.0.0:9090',
    tun: { 'route-exclude-address': ['0.0.0.0/0'] },
  };
  const once = run(config).out;
  const twice = run(once).out;
  assert.deepStrictEqual(names(twice), names(once));
  assert.deepStrictEqual(twice.rules, once.rules);
  assert.deepStrictEqual(twice.tun['route-exclude-address'], once.tun['route-exclude-address']);
  assert.strictEqual(twice.mode, 'rule');
  assert.strictEqual(twice.ipv6, false);
  assert.strictEqual(twice['unified-delay'], true);
  console.log('PASS post-hardening idempotency');
}

// 18. Default manual routing, icons, other semantics, and no-empty-other.
{
  const config = {
    proxies: [
      { name: '🇭🇰 香港 01', type: 'ss' },
      { name: '法国 01', type: 'ss' },
      { name: 'RUS 节点', type: 'ss' },
      { name: 'Cache 节点', type: 'ss' },
      { name: 'plus 节点', type: 'ss' },
    ],
    rules: ['MATCH,DIRECT'],
  };
  const out = run(config).out;
  const select = group(out, '节点选择');
  assert.deepStrictEqual(select.proxies, [
    '🇭🇰 香港 01',
    '法国 01',
    'RUS 节点',
    'Cache 节点',
    'plus 节点',
    '地区-香港',
    '地区-欧洲',
    '地区-其他',
    '延迟优选',
  ]);
  assert.strictEqual(group(out, '故障转移'), undefined, 'failover disabled by default');
  assert.deepStrictEqual(group(out, '地区-欧洲').proxies, ['法国 01']);
  assert.deepStrictEqual(group(out, '地区-其他').proxies, [
    'RUS 节点',
    'Cache 节点',
    'plus 节点',
  ]);
  assert.strictEqual(group(out, '节点选择').icon, ICON_BASE + 'Proxy.png');
  assert.strictEqual(group(out, '延迟优选').icon, ICON_BASE + 'Auto.png');
  assert.strictEqual(group(out, '漏网之鱼').icon, ICON_BASE + 'Final.png');
  assert.strictEqual(group(out, '地区-香港').icon, ICON_BASE + 'Hong_Kong.png');

  for (let i = 0; i < out['proxy-groups'].length; i++) {
    const g = out['proxy-groups'][i];
    assert(
      typeof g.icon === 'string' && g.icon.indexOf(ICON_BASE) === 0,
      'every group must carry a Qure icon: ' + g.name,
    );
  }
  assertRuleTargetsValid(out);

  // All nodes classified and no providers: no empty 其他 group.
  const onlyHk = run({
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
  }).out;
  assert(!names(onlyHk).includes('地区-其他'), 'no empty other group');
  assert.deepStrictEqual(group(onlyHk, '节点选择').proxies, [
    '🇭🇰 香港 01',
    '地区-香港',
    '延迟优选',
  ]);
  console.log('PASS manual routing / icons / other group');
}

// 19. Optional failover mode: flipping ENABLE_FAILOVER adds the wrapper back.
{
  const failoverCode = code.replace(
    'const ENABLE_FAILOVER = false;',
    'const ENABLE_FAILOVER = true;',
  );
  assert.notStrictEqual(failoverCode, code, 'ENABLE_FAILOVER toggle must exist');
  const out = runSource(failoverCode, {
    proxies: [
      { name: '🇭🇰 香港 01', type: 'ss' },
      { name: '🇯🇵 日本 01', type: 'ss' },
      { name: 'RUS 节点', type: 'ss' },
    ],
    rules: ['MATCH,DIRECT'],
  }).out;
  const failover = group(out, '故障转移');
  assert.strictEqual(failover.type, 'fallback');
  assert.deepStrictEqual(failover.proxies, [
    '节点选择',
    '🇭🇰 香港 01',
    '🇯🇵 日本 01',
    'RUS 节点',
  ]);
  assert.strictEqual(failover.url, 'https://www.gstatic.com/generate_204');
  assert.strictEqual(failover.interval, 300);
  assert.strictEqual(failover.timeout, 5000);
  assert.strictEqual(failover['max-failed-times'], 3);
  assert.strictEqual(
    failover['expected-status'],
    '*',
    'health check must accept any HTTP status, same as FlClash delay test',
  );
  assert.strictEqual(failover.lazy, true);
  assert.strictEqual(failover['empty-fallback'], 'REJECT');
  assert.strictEqual(failover.tolerance, undefined, 'fallback must not use url-test tolerance');
  assert.strictEqual(failover.icon, ICON_BASE + 'Available.png');
  assert.deepStrictEqual(group(out, 'AI').proxies, ['故障转移', 'DIRECT']);
  assert.deepStrictEqual(group(out, 'WebRTC').proxies, [
    '故障转移',
    'DIRECT',
    'REJECT-DROP',
  ]);
  assert.deepStrictEqual(group(out, '语音通话').proxies, ['DIRECT', '故障转移']);
  assert.deepStrictEqual(group(out, '漏网之鱼').proxies, ['故障转移', 'DIRECT']);
  assert(out.rules.includes('GEOSITE,geolocation-!cn,故障转移'));
  assert(out.rules.includes('DOMAIN-SUFFIX,openai.com,AI'));
  assertRuleTargetsValid(out);
  console.log('PASS optional failover mode');
}

// 20. ENABLE_AI_GROUP=false restores the single-exit business routing;
//     ALLOW_NTP_PORT_DIRECT=true restores the broad UDP 123 opt-in.
{
  const noAiCode = code.replace('const ENABLE_AI_GROUP = true;', 'const ENABLE_AI_GROUP = false;');
  assert.notStrictEqual(noAiCode, code, 'ENABLE_AI_GROUP toggle must exist');
  const noAi = runSource(noAiCode, {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
  }).out;
  assert.strictEqual(group(noAi, 'AI'), undefined, 'AI group can be disabled');
  assert(noAi.rules.includes('DOMAIN-SUFFIX,openai.com,节点选择'));
  assertRuleTargetsValid(noAi);

  const ntpCode = code.replace(
    'const ALLOW_NTP_PORT_DIRECT = false;',
    'const ALLOW_NTP_PORT_DIRECT = true;',
  );
  assert.notStrictEqual(ntpCode, code, 'ALLOW_NTP_PORT_DIRECT toggle must exist');
  const ntp = runSource(ntpCode, {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
  }).out;
  assert(ntp.rules.includes('DST-PORT,123,DIRECT'));
  console.log('PASS AI/NTP toggles');
}

// 21. Clash Verge app-managed fields pass through; the script warns instead of forcing.
{
  const appOwned = {
    'external-controller': '127.0.0.1:9097',
    'external-controller-unix': '/tmp/clash.sock',
    'external-controller-pipe': '\\\\.\\pipe\\clash',
    secret: 'test-secret',
    'mixed-port': 7897,
    'socks-port': 7898,
    port: 7899,
    'redir-port': 7892,
    'tproxy-port': 7893,
    'allow-lan': false,
    'log-level': 'info',
  };
  const config = Object.assign({}, appOwned, {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
    mode: 'global',
    ipv6: true,
    'unified-delay': false,
    'external-controller-cors': { 'allow-origins': ['tauri://localhost'] },
    tun: {
      enable: true,
      stack: 'mips',
      'dns-hijack': ['any:53'],
      'strict-route': false,
      'route-exclude-address': ['192.168.1.0/24'],
    },
  });
  const r = run(config);
  assert.strictEqual(r.out.mode, 'global', 'mode is managed by Clash Verge settings');
  assert.strictEqual(r.out.ipv6, true, 'ipv6 is managed by Clash Verge settings');
  assert.strictEqual(
    r.out['unified-delay'],
    false,
    'unified-delay is managed by Clash Verge settings',
  );
  assert.deepStrictEqual(
    r.out['external-controller-cors'],
    { 'allow-origins': ['tauri://localhost'] },
    'Clash Verge controller CORS config must survive the allowlist',
  );
  assert.strictEqual(r.out.tun.enable, true);
  assert.strictEqual(r.out.tun.stack, 'mips');
  assert.deepStrictEqual(r.out.tun['dns-hijack'], ['any:53']);
  assert.strictEqual(
    r.out.tun['strict-route'],
    false,
    'strict-route is managed by Clash Verge TUN settings',
  );
  assert(r.out.tun['route-exclude-address'].indexOf('10.0.0.0/8') !== -1);
  assert(
    r.out.tun['route-exclude-address'].indexOf('192.168.1.0/24') === -1,
    'subscription TUN exclusions are still replaced by the private whitelist',
  );
  Object.keys(appOwned).forEach(function (key) {
    assert.deepStrictEqual(
      r.out[key],
      appOwned[key],
      key + ' is app-managed and must pass through unchanged',
    );
  });
  assert(
    r.warnings.some(function (m) { return m.indexOf('规则模式') !== -1; }),
    'non-rule mode must be warned',
  );
  assert(
    r.warnings.some(function (m) { return m.indexOf('IPv6') !== -1; }),
    'enabled IPv6 must be warned',
  );
  assert(
    r.warnings.some(function (m) { return m.indexOf('严格路由') !== -1; }),
    'TUN without strict-route must be warned',
  );
  assertRuleTargetsValid(r.out);
  console.log('PASS Clash Verge app-managed fields');
}

// 22. Antigravity endpoints are in the AI group and precede broad Google rules.
{
  const config = {
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
  };
  const out = run(config).out;
  const domains = [
    'antigravity.google',
    'antigravity.google.com',
    'antigravity-unleash.goog',
    'cloudcode-pa.googleapis.com',
    'daily-cloudcode-pa.googleapis.com',
    'cloudcode-pa.sandbox.googleapis.com',
    'daily-cloudcode-pa.sandbox.googleapis.com',
    'businessaicode.googleapis.com',
    'cloudaicompanion.googleapis.com',
    'aiplatform.googleapis.com',
    'aicode.googleapis.com',
    'feedback-pa.googleapis.com',
    'firebaselogging-pa.googleapis.com',
    'firebaseremoteconfig.googleapis.com',
    'oauth2.googleapis.com',
    'www.googleapis.com',
    'lh3.googleusercontent.com',
  ];
  domains.forEach(function (domain) {
    assert(
      out.rules.indexOf('DOMAIN-SUFFIX,' + domain + ',AI') !== -1,
      domain + ' must route to AI',
    );
  });
  const antigravity = out.rules.indexOf('DOMAIN-SUFFIX,antigravity.google,AI');
  const geoSiteGoogle = out.rules.indexOf('GEOSITE,google,节点选择');
  assert(antigravity !== -1 && geoSiteGoogle !== -1 && antigravity < geoSiteGoogle);
  const broadApis = out.rules.indexOf('DOMAIN-SUFFIX,googleapis.com,节点选择');
  assert(broadApis !== -1, 'broad googleapis rule must stay for non-AI Google traffic');
  assert(out.rules.indexOf('DOMAIN-SUFFIX,cloudcode-pa.googleapis.com,AI') < broadApis);
  assert(out.rules.indexOf('DOMAIN-SUFFIX,www.googleapis.com,AI') < broadApis);
  const broadUserContent = out.rules.indexOf('DOMAIN-SUFFIX,googleusercontent.com,节点选择');
  assert(broadUserContent !== -1);
  assert(out.rules.indexOf('DOMAIN-SUFFIX,lh3.googleusercontent.com,AI') < broadUserContent);
  assertRuleTargetsValid(out);
  console.log('PASS Antigravity AI routing');
}

// 23. Compliant Clash Verge settings produce no warnings.
{
  const r = run({
    proxies: [{ name: '🇭🇰 香港 01', type: 'ss' }],
    rules: ['MATCH,DIRECT'],
    mode: 'rule',
    ipv6: false,
    tun: { enable: true, 'strict-route': true },
  });
  assert(
    !r.warnings.some(function (m) { return m.indexOf('规则模式') !== -1; }),
    'rule mode must not warn',
  );
  assert(
    !r.warnings.some(function (m) { return m.indexOf('IPv6') !== -1; }),
    'disabled IPv6 must not warn',
  );
  assert(
    !r.warnings.some(function (m) { return m.indexOf('严格路由') !== -1; }),
    'enabled strict-route must not warn',
  );
  console.log('PASS compliant settings produce no warnings');
}

console.log('ALL_RUNTIME_TESTS_PASS');
