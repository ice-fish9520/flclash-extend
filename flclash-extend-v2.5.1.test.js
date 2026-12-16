// Offline synthetic checks, not a Concord/Android integration test.
// Run: node flclash-extend-v2.5.1.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, 'flclash-extend-v2.5.1.js'), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
const fixture = () => ({ proxies: [{ name: 'US-test', type: 'ss', cipher: 'aes-128-gcm', udp: false }] });
function run(config = fixture(), source = code) {
  const warnings = [];
  const box = { console: { log() {}, warn: m => warnings.push(m), error: m => warnings.push(m) } };
  vm.createContext(box);
  vm.runInContext(source, box);
  const before = config && clone(config);
  const out = clone(box.main(config));
  if (config) assert.deepEqual(clone(config), before, 'input must stay unchanged');
  return { out, warnings, box };
}
// Only explicit rules are interpreted here; Geo databases and DNS are not simulated.
function explicitTarget(out, { pkg, domain = '', port }) {
  for (const rule of out.rules) {
    const [type, value, target] = rule.split(',');
    if ((type === 'PROCESS-NAME' && value === pkg) ||
        (type === 'DOMAIN' && value === domain) ||
        (type === 'DOMAIN-SUFFIX' && (domain === value || domain.endsWith('.' + value))) ||
        (type === 'DST-PORT' && value === String(port))) return target;
    if (type === 'MATCH') return value;
  }
}
function refs(out) {
  const valid = new Set(['DIRECT', 'REJECT', 'REJECT-DROP']);
  for (const p of out.proxies || []) valid.add(p.name);
  for (const g of out['proxy-groups']) valid.add(g.name);
  for (const g of out['proxy-groups']) {
    assert.notEqual(g.type, 'relay');
    assert.notEqual(g.type, 'smart');
    assert(!(g.proxies || []).includes(g.name));
    for (const name of g.proxies || []) assert(valid.has(name), 'missing group member: ' + name);
  }
  for (const rule of out.rules) {
    const p = rule.split(',');
    assert(valid.has(p[0] === 'MATCH' ? p[1] : p[2]), 'missing rule target: ' + rule);
  }
  assert.equal(new Set(out.rules).size, out.rules.length);
  assert.equal(out.rules.filter(r => r.startsWith('MATCH,')).length, 1);
  assert(out.rules.at(-1).startsWith('MATCH,'));
}
let passed = 0;
function check(name, fn) { fn(); passed++; console.log('PASS ' + name); }
const { out, box } = run();
check('sensitive apps and domains precede generic ports and foreign rules', () => {
  for (const pkg of ['com.eg.android.AlipayGphone', 'com.unionpay', 'com.binance.dev', 'com.bybit.app']) {
    for (const port of [443, 3478, 500, 4500])
      assert.equal(explicitTarget(out, { pkg, domain: 'unclassified.example', port }), 'DIRECT');
  }
  for (const domain of ['api.binance.com', 'api.bybit.com', 'www.icbc.com.cn', 'www.ccb.com',
    'www.12306.cn', 'nhsa.gov.cn', 'identity.gov.cn', 'www.10086.cn', 'www.10010.com', 'www.189.cn'])
    assert.equal(explicitTarget(out, { domain, port: 3478 }), 'DIRECT');
  assert.equal(explicitTarget(out, { pkg: 'com.openai.chatgpt', domain: 'api.binance.com' }), 'DIRECT');
  refs(out);
});
check('domestic AI DIRECT, overseas AI proxy, precise suffix boundaries', () => {
  for (const pkg of vm.runInContext('DOMESTIC_AI_PACKAGES', box))
    assert.equal(explicitTarget(out, { pkg, domain: 'unclassified.example', port: 3478 }), 'DIRECT');
  for (const domain of ['api.deepseek.com', 'kimi.com', 'yuanbao.tencent.com', 'qwen.ai', 'doubao.com'])
    assert.equal(explicitTarget(out, { domain, port: 3478 }), 'DIRECT');
  for (const pkg of vm.runInContext('OVERSEAS_AI_PACKAGES', box))
    assert.equal(explicitTarget(out, { pkg, domain: 'unclassified.example' }), 'AI');
  for (const domain of ['chatgpt.com', 'claude.ai', 'gemini.google.com', 'grok.com'])
    assert.equal(explicitTarget(out, { domain }), 'AI');
  assert.notEqual(explicitTarget(out, { domain: 'bybit.com.evil.net' }), 'DIRECT');
});
check('domestic apps DIRECT, foreign apps proxy, no guessed ROM packages', () => {
  const verifiedBriefPackages = [
    'com.xunmeng.pinduoduo', 'me.ele', 'com.sdu.didi.psnger', 'tv.danmaku.bili',
    'com.ss.android.ugc.aweme', 'com.smile.gifmaker', 'com.netease.cloudmusic',
    'cn.xuexi.android', 'com.hpbr.bosszhipin', 'com.larus.nova',
    'com.tencent.workbuddy.app', 'com.MobileTicket', 'com.unionpay',
  ];
  for (const pkg of verifiedBriefPackages)
    assert.equal(explicitTarget(out, { pkg, domain: 'unclassified.example', port: 3478 }), 'DIRECT');
  for (const pkg of vm.runInContext('PRIVACY_DIRECT_PACKAGES', box))
    assert.equal(explicitTarget(out, { pkg, domain: 'unclassified.example', port: 3478 }), 'DIRECT');
  for (const pkg of vm.runInContext('OVERSEAS_PROXY_PACKAGES', box))
    assert.equal(explicitTarget(out, { pkg, domain: 'unclassified.example' }), '节点选择');
  assert(!out.rules.some(r => /^PROCESS-NAME,(?:com\.)?(?:coloros|oplus|heytap)\./i.test(r)));
});
check('all documented unsupported SS ciphers excluded; valid chains kept', () => {
  const ciphers = Array.from(vm.runInContext('CONCORD_UNSUPPORTED_SS_CIPHERS', box));
  const config = fixture();
  config.proxies.push(...ciphers.map((cipher, i) => ({ name: 'bad-' + i, type: 'ss', cipher })));
  config.proxies.push({ name: 'chain', type: 'ss', cipher: 'aes-256-gcm', 'dialer-proxy': 'US-test' });
  config['proxy-groups'] = [{ name: 'old-relay', type: 'relay', proxies: ['US-test'] }];
  const r = run(config);
  assert.deepEqual(r.out.proxies.map(p => p.name), ['US-test', 'chain']);
  assert.equal(r.out.proxies[1]['dialer-proxy'], 'US-test');
  assert.equal(r.out.proxies[0].udp, false);
  refs(r.out);
});
check('missing dialers, cycles and their dependents excluded without changing chain', () => {
  const config = fixture();
  config.proxies.push(
    { name: 'orphan', type: 'ss', 'dialer-proxy': 'old-relay' },
    { name: 'child', type: 'ss', 'dialer-proxy': 'orphan' },
    { name: 'a', type: 'ss', 'dialer-proxy': 'b' },
    { name: 'b', type: 'ss', 'dialer-proxy': 'a' },
    { name: 'self', type: 'ss', 'dialer-proxy': 'self' },
    { name: 'unsupported-type', type: 'tailscale' },
    { name: 'unsupported-network', type: 'vmess', network: 'kcp' },
    { name: 'unsupported-hysteria', type: 'hysteria', protocol: 'faketcp' },
    { name: 'unsupported-shadowquic', type: 'shadowquic', 'quic-versions': ['v1', 'v2'] });
  assert.deepEqual(run(config).out.proxies.map(p => p.name), ['US-test']);
});
check('no-node and exception branches keep DIRECT then reject unknown traffic', () => {
  const inputs = [null, {}, { proxies: [{ name: '到期', type: 'ss' }] }];
  for (const config of inputs) {
    const result = run(config).out;
    assert.equal(explicitTarget(result, { pkg: 'com.bybit.app' }), 'DIRECT');
    assert.deepEqual(result['proxy-groups'][0].proxies, ['REJECT-DROP']);
    refs(result);
  }
  const source = code + '\nbuildGroups = function () { throw new Error("synthetic"); };';
  const config = Object.assign(fixture(), {
    'proxy-groups': [{ name: 'legacy', type: 'relay', proxies: ['DIRECT'] }],
    rules: ['MATCH,DIRECT'], listeners: [{}], profile: { 'smart-collector-size': 100 },
  });
  const result = run(config, source).out;
  assert.equal(result.proxies.length, 0);
  assert.equal(result.listeners, undefined);
  assert.equal(result.profile['smart-collector-size'], undefined);
  assert.equal(explicitTarget(result, { pkg: 'com.bybit.app' }), 'DIRECT');
  refs(result);
});
check('sensitive DNS policies domestic, no plain fallback, real IP exceptions', () => {
  for (const domain of ['binance.com', 'bybit.com', 'deepseek.com', 'kimi.com', 'gov.cn']) {
    assert.deepEqual(out.dns['nameserver-policy']['+.' + domain],
      ['https://223.5.5.5/dns-query', 'https://1.12.12.12/dns-query']);
    assert(out.dns['fake-ip-filter'].includes('+.' + domain));
  }
  assert.deepEqual(out.dns.nameserver, ['https://1.1.1.1/dns-query', 'https://1.0.0.1/dns-query']);
  assert.deepEqual(out.dns.fallback, []);
});
check('provider-only, idempotency, source rules and control plane removal', () => {
  const config = { 'proxy-providers': { sample: { type: 'http', url: 'https://example.invalid/sub' } },
    rules: ['MATCH,DIRECT'], 'proxy-groups': [{ name: 'legacy', type: 'smart' }],
    listeners: [{}], 'external-controller': '0.0.0.0:9090' };
  const one = run(config).out;
  const two = run(one).out;
  assert.deepEqual(one, two);
  assert.equal(one.listeners, undefined);
  assert.equal(one['external-controller'], undefined);
  assert.equal(one['proxy-groups'][0]['default-selected'], '延迟优选');
  refs(one);
});
check('optional modes keep privacy precedence and valid group references', () => {
  for (const source of [
    code.replace('const ENABLE_FAILOVER = false;', 'const ENABLE_FAILOVER = true;'),
    code.replace('const ENABLE_AI_GROUP = true;', 'const ENABLE_AI_GROUP = false;'),
    code.replace('const ENABLE_ADBLOCK = false;', 'const ENABLE_ADBLOCK = true;'),
  ]) {
    const result = run(fixture(), source).out;
    assert.equal(explicitTarget(result, { pkg: 'com.bybit.app', port: 3478 }), 'DIRECT');
    assert.equal(explicitTarget(result, { domain: 'api.deepseek.com' }), 'DIRECT');
    refs(result);
  }
});
// Reuse the complete shared FlClash suite directly against the auto-selected latest script.
check('20 shared legacy cases against v2.5.1', () => {
  const legacy = fs.readFileSync(path.join(__dirname, 'flclash-extend.test.js'), 'utf8');
  vm.runInNewContext(legacy, { require, __dirname, console }, { filename: 'shared-v2.5-regression' });
});
console.log('ALL_V2_5_1_TESTS_PASS (' + passed + ' checks, including 20 shared legacy cases)');
