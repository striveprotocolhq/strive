/*
 * Strive layer for the six design images.
 *  - Everything is drawn on a "stage" in the images' own 2576 x 1449 grid, scaled to the section width.
 *  - Flat UI widgets are replaced whole by HTML panels whose background is sampled from the image.
 *  - Text on photos (hero card, phone screen) is mapped onto the surface with a perspective transform.
 *  - Small leftovers of old copy are erased by filling them from the surrounding pixels.
 *  - Numbers, lists and switches are live: they come from the Strive engine in shield/engine.js.
 */
(function () {
  'use strict';
  const GW = 2576, GH = 1449;
  const S = window.StriveShield;
  const C = { cream: '#f4ede2', text: '#e9e2d8', muted: '#a9a39b', dim: '#8f8981', tan: '#c4a68e', red: '#ef6b5b', green: '#4fd18b', amber: '#e9b24c' };
  const SOON = ' <span class="rw-soon">soon</span>';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ================================================================ icons (stroke, 24px grid) */
  const ICON = {
    shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    pause: '<path d="M9 5v14M15 5v14"/>',
    snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    gauge: '<path d="M4 16a8 8 0 1116 0"/><path d="M12 16l4-5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.8a3.5 3.5 0 010 6.4M18.5 14.8c1.6.8 2.6 2.6 3 5.2"/>',
  };
  const icon = (n, size) => `<svg class="rw-ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
  const BRAND_SVG = '<svg viewBox="470 320 260 260" fill="currentColor" aria-hidden="true"><path d="M500 333H717L694 403H604L717 519V567H660L483 383Z"/><path d="M508 496H596L576 567H483Z"/></svg>';
  const VERDICT = { allow: ['Allowed', C.green, 'check'], needs_approval: ['Waiting', C.amber, 'pause'], block: ['Blocked', C.red, 'x'] };

  /* ================================================================ copy & components, per image */
  const footLink = (x, y, t, href, tab) => ({ x, y, html: t, size: 20, color: '#1f1f1f', href, tab });
  const PAGE = {
    hero: {
      erase: [], // the background is a clean photo now (assets/hero/bg-city.jpg, graded by tools/bake-hero.js)
      text: [
        { x: 320, y: 46, html: 'Strive', size: 42, weight: 600, color: '#f6f1ea', shadow: true, href: '#hero' },
        { cx: 1288, y: 54, w: 760, html: '<a href="#mission">Problem</a><a href="#capabilities">Checks</a><a href="#product">How it works</a><a href="#shield">Engine</a><a href="#membership">Plans</a>', size: 22, color: '#eee8e0', cls: 'rw-nav' },
        { cx: 2003, y: 56, w: 120, html: 'Docs', size: 22, color: '#e2dcd4', href: 'docs.html' },
        { cx: 1288, y: 282, w: 1300, html: 'Your agent can pay.<br>It can’t be robbed.', size: 98, weight: 600, color: C.cream, lh: 1.06, shadow: true, tag: 'h1' },
        { cx: 1288, y: 530, w: 1100, html: 'Strive is the firewall between an AI agent and its wallet. Every transaction is<br>scanned, traced, simulated and checked against your policy before it is signed.', size: 25, color: '#ece6dd', lh: 1.5, shadow: true },
        { cx: 1288, y: 1381, w: 1300, html: '<span style="color:#7f7a73">Works with</span>&nbsp;&nbsp; TYPESCRIPT SDK &nbsp;·&nbsp; PYTHON &nbsp;·&nbsp; CLAUDE CODE · MCP &nbsp;·&nbsp; HTTP API &nbsp;·&nbsp; ANY EVM CHAIN', size: 19, color: '#a7a199' },
      ],
      buttons: [
        { box: [1066, 643, 1275, 710], text: 'Try to rob it', size: 23, style: 'dark', tab: 'rob' },
        { box: [1300, 643, 1509, 710], text: 'How it works', size: 23, style: 'ghost', href: '#product' },
        { box: [2070, 43, 2255, 93], text: 'Run the engine', size: 20, style: 'dark', href: '#shield' },
      ],
      // Layers, back to front. Assets come from assets/hero/ (cut from the original photo);
      // move or resize them with x / y / w / h, or add rotate (deg) and scale.
      stack: [
        { group: { dx: 0, dy: 0, rotate: 0, scale: 1, origin: [1490, 1080], items: [ // screen and frame move together
        { quad: { // the phone's screen
          pts: [[1414, 801], [1733, 838], [1527, 1504], [1208, 1467]], w: 360, h: 780, cls: 'rw-phone', html: phoneHTML(),
        }, },
        { img: { src: 'assets/hero/phone.png', x: 1222.8, y: 787.8, w: 535.7, h: 589.4, alt: '' } },
        ], clipY: 1343 } },
        { group: { dx: 0, dy: 0, rotate: 0, scale: 1, origin: [1090, 1072], items: [ // the card and its engraving move together
        { img: { src: 'assets/hero/card.png', x: 836.6, y: 893.2, w: 507, h: 356.5, alt: '', shadow: '0 22px 34px rgba(0,0,0,.55)' } },
        { quad: { // engraving on the metal card
          pts: [[846, 963], [1324, 897], [1336, 1167], [897, 1252]], w: 860, h: 540, cls: 'rw-engrave',
          html: '<div style="position:absolute;right:118px;top:44px;text-align:right"><div style="font-size:66px;font-weight:600">Strive</div><div style="font-size:26px;margin-top:2px;opacity:.85">Agent key</div></div><div style="position:absolute;right:104px;bottom:60px;font-size:27px;font-weight:600;opacity:.8">250 USDC / day</div><div style="position:absolute;left:96px;bottom:58px;font:500 27px/1 JetBrains Mono,monospace;opacity:.7">0xa11 … 0002</div>',
        }, },
        ] } },
      ],
    },
    mission: {
      erase: [[1146, 156, 1430, 222], [700, 242, 1880, 530], [1612, 978, 2090, 1030]],
      scrims: [{ y0: 1050, y1: 1118, sample: [40, 1340, 260, 1440] }],
      fx: 'globe',
      pills: [{ cx: 1288, y: 164, text: '01 / THE PROBLEM' }],
      text: [
        { cx: 1288, y: 262, w: 1500, html: 'An agent signs what it reads.', size: 92, weight: 600, color: C.cream, tag: 'h2' },
        { cx: 1288, y: 400, w: 980, html: 'A reply on X, a web page, a README, a tool’s output. One hidden line can make an agent empty its wallet. Strive stands between what it reads and what it signs.', size: 25, color: C.muted, lh: 1.65, wrap: true },
        { x: 1626, y: 990, html: 'Morse reply decoded &nbsp;<span style="color:#555">|</span>&nbsp; <span data-bind="missionAddr">0xbad…0bad</span> <span style="color:#ef6b5b">blocked</span>', size: 21, color: '#e9e4dc' },
        ...[[460, 'enc', 'Encodings unwrapped<br>before the scanner reads'], [914, 'rules', 'Rules checked on<br>every transaction'], [1370, 'bench', 'Benchmark cases passed,<br>every attack caught'], [1826, 'ms', 'Median answer, measured<br>in your own browser']]
          .flatMap(([x, k, cap]) => [
            { x, y: 1125, html: k === 'ms' ? '<span data-bind="ms">…</span><span style="font-size:.45em"> ms</span>' : `<span data-bind="${k}">…</span>`, size: 88, weight: 500, color: C.cream, tnum: true },
            { x, y: 1232, html: cap, size: 22, color: C.muted, lh: 1.45 },
          ]),
      ],
    },
    capabilities: {
      erase: [[318, 128, 626, 184], [312, 200, 1010, 515], [368, 636, 1005, 905], [1338, 858, 1722, 998], [1830, 858, 2218, 998], [1338, 1098, 1730, 1272]],
      pills: [{ x: 322, y: 134, text: '02 / FOUR CHECKS' }],
      text: [
        { x: 322, y: 222, html: 'Every transaction,<br><span style="color:#b9a08c">four checks.</span>', size: 88, weight: 600, color: C.cream, lh: 1.08, tag: 'h2' },
        { x: 322, y: 430, html: 'Scanner, provenance, simulation and policy run before<br>anything is signed. Whatever the agent read, the calldata decides.', size: 24, color: C.muted, lh: 1.6 },
        { x: 375, y: 652, html: '<span data-bind="enc">16</span> encodings', size: 94, weight: 600, color: '#e6dbd0' },
        { x: 375, y: 786, html: 'Scanner', size: 30, weight: 500, color: C.text, tag: 'h3' },
        { x: 375, y: 836, w: 600, html: 'Unwraps Base64, Morse, Braille, invisible Unicode and twelve more before reading. Its findings can only raise risk, never lower it.', size: 20.5, color: C.muted, lh: 1.55, wrap: true },
        { x: 1347, y: 872, html: 'Provenance', size: 30, weight: 500, color: C.text, tag: 'h3' },
        { x: 1347, y: 922, w: 370, html: 'Every address keeps its source. If the agent read it, it stays untrusted.', size: 20.5, color: C.muted, lh: 1.55, wrap: true },
        { x: 1838, y: 872, html: 'Simulation', size: 30, weight: 500, color: C.text, tag: 'h3' },
        { x: 1838, y: 922, w: 375, html: 'Runs each transaction twice on a copy of the wallet and compares.', size: 20.5, color: C.muted, lh: 1.55, wrap: true },
        { x: 1347, y: 1110, html: 'Policy,<br>denied by default', size: 30, weight: 500, color: C.text, lh: 1.3, tag: 'h3' },
        { x: 1347, y: 1202, w: 370, html: 'Limits, allowlists, rate limits and holds. One block blocks.', size: 20.5, color: C.muted, lh: 1.55, wrap: true },
      ],
      panels: [
        { box: [1364, 616, 1704, 830], r: 18, html: '<div data-bind="provPanel"></div>' },
        { box: [1854, 616, 2195, 839], r: 18, html: '<div data-bind="simPanel"></div>' },
        { box: [1849, 1104, 2201, 1270], r: 18, html: '<div data-bind="capPanel"></div>' },
      ],
    },
    product: {
      erase: [[1120, 128, 1458, 184], [760, 198, 1815, 482], [1860, 592, 2445, 738], [1860, 787, 2445, 933], [1860, 982, 2445, 1128], [1860, 1177, 2445, 1323],
              [194, 602, 300, 643], [158, 750, 240, 778], [194, 790, 300, 820], [194, 838, 320, 868], [194, 886, 280, 916], [158, 943, 250, 971], [194, 983, 300, 1013], [194, 1031, 330, 1061],
              [462, 692, 745, 828], [1288, 706, 1380, 752], [1505, 848, 1606, 895]],
      pills: [{ cx: 1288, y: 134, text: '03 / HOW IT WORKS' }],
      text: [
        { cx: 1288, y: 222, w: 1400, html: 'From request to verdict.<br>Before anything is signed.', size: 88, weight: 600, color: C.cream, lh: 1.08, tag: 'h2' },
        { cx: 1288, y: 437, w: 1200, html: 'One path for every payment, transfer and approval your agent makes.', size: 26, color: C.muted },
        ...[['The agent reads something', 'A post, a page or a tool’s output reaches Strive first, with where it came from.'],
            ['Strive unwraps and traces it', 'Sixteen encodings are decoded and every address is tagged with its source.'],
            ['The calldata is simulated', 'Strive decodes exactly what will be signed and runs it twice on a copy of the wallet.'],
            ['Policy answers. The log remembers.', 'Allow, needs approval or block, written to a hash-chained audit log.']]
          .flatMap(([t, d], i) => [
            { x: 1866, y: 604 + i * 194, html: t, size: 30, weight: 500, color: C.text, tag: 'h3' },
            { x: 1866, y: 653 + i * 194, w: 560, html: d, size: 23, color: C.muted, lh: 1.6, wrap: true },
          ]),
        { x: 198, y: 609, html: 'Strive', size: 26, weight: 600, color: '#f2f2f2' },
        { x: 162, y: 754, html: 'Firewall', size: 16.5, color: C.dim },
        { x: 197, y: 794, html: 'Policies', size: 20, color: '#d6d0c8', tab: 'rules' },
        { x: 197, y: 842, html: 'Decisions', size: 20, color: '#d6d0c8', tab: 'overview' },
        { x: 197, y: 890, html: 'Approvals', size: 20, color: '#d6d0c8', tab: 'rules' },
        { x: 162, y: 947, html: 'Records', size: 16.5, color: C.dim },
        { x: 197, y: 987, html: 'Address book', size: 20, color: '#d6d0c8', tab: 'rules' },
        { x: 197, y: 1035, html: 'Audit log', size: 20, color: '#d6d0c8', tab: 'log' },
        { x: 467, y: 698, html: 'Agent wallet', size: 19, color: '#bdb7af' },
        { x: 467, y: 734, html: '<span data-bind="bal">64,543.20</span><span style="font-size:.42em;color:#a9a39b;font-weight:400"> USDC</span>', size: 54, weight: 500, color: '#f4f4f4', tnum: true },
        { x: 467, y: 801, html: '<span data-bind="unsafeLine"></span>', size: 18, color: C.green },
        { x: 1298, y: 714, html: 'Strive', size: 27, weight: 600, color: '#3a3a3a' },
        { x: 1597, y: 860, html: '250 USDC / day', size: 17, weight: 600, color: '#4a4a4a', anchor: 'right' },
      ],
      panels: [
        { box: [467, 857, 714, 1017], r: 16, html: '<div data-bind="tile" data-k="allow"></div>' },
        { box: [731, 857, 978, 1017], r: 16, html: '<div data-bind="tile" data-k="needs_approval"></div>' },
        { box: [996, 857, 1243, 1017], r: 16, html: '<div data-bind="tile" data-k="block"></div>' },
        { box: [467, 1051, 1243, 1500], r: 18, html: '<div data-bind="activity"></div>' },
        { box: [1276, 925, 1617, 1170], r: 18, html: controlsHTML(), interactive: true },
      ],
    },
    membership: {
      erase: [[1170, 102, 1406, 158], [860, 168, 1716, 470], [482, 552, 962, 752], [1052, 552, 1532, 752], [1622, 552, 2102, 752],
              [519, 838, 962, 1048], [1090, 838, 1532, 1048], [1660, 838, 2102, 1048], [600, 1101, 835, 1134], [1170, 1101, 1405, 1134], [476, 1298, 1205, 1428]],
      pills: [{ cx: 1288, y: 108, text: '05 / PLANS' }],
      text: [
        { cx: 1288, y: 186, w: 1400, html: 'Choose the plan<br>that fits your agents.', size: 88, weight: 600, color: C.cream, lh: 1.08, tag: 'h2' },
        { cx: 1288, y: 400, w: 1000, html: 'Same engine on every plan. Plans differ in how many agents<br>you protect and how you approve.', size: 24, color: C.muted, lh: 1.55 },
        ...[[487, 'Developer', 'For one agent on a testnet.', '$0'], [1058, 'Team', 'For agents that pay on mainnet.', '$49'], [1628, 'Enterprise', 'For funds, exchanges and platforms.', '$249']]
          .flatMap(([x, n, d, p]) => [
            { x, y: 560, html: n, size: 50, weight: 600, color: C.cream, tag: 'h3' },
            { x, y: 623, html: d, size: 21, color: C.muted },
            { x, y: 678, html: `${p}<span style="font-size:.42em;font-weight:400;color:#a9a39b"> / mo</span>`, size: 66, weight: 600, color: C.cream, tnum: true },
          ]),
        ...[[524, ['1 agent, testnet chains', 'All four checks, <span data-bind="rules">15</span> rules', 'Local hash-chained audit log', 'TypeScript, Python, MCP']],
            [1095, ['Up to 10 agents, any EVM chain', 'Shared policies with history', 'Audit log export', 'Approvals by email' + SOON, 'Webhooks' + SOON]],
            [1666, ['Unlimited agents', 'Custom rules and log retention', 'Dedicated support engineer', 'Self-hosted engine' + SOON, 'SSO, multi-person approval' + SOON]]]
          .flatMap(([x, items]) => items.map((t, i) => ({ x, y: 843 + i * 43, html: t, size: 21.5, color: '#e4ddd3' }))),
        { x: 482, y: 1307, html: 'Humans approve. Strive explains.', size: 36, weight: 600, color: C.text, tag: 'h3' },
        { x: 482, y: 1362, html: 'Every hold shows the rule that fired and why. Approve or reject<br>in one click, and the audit log records who decided.', size: 21.5, color: C.muted, lh: 1.5 },
      ],
      buttons: [
        { box: [487, 1087, 947, 1147], text: 'Start building', size: 21.5, style: 'outline', href: 'docs.html#quickstart' },
        { box: [1058, 1087, 1518, 1147], text: 'Choose Team', size: 21.5, style: 'outline', href: '#cta' },
        { box: [1628, 1087, 2088, 1147], text: 'Talk to us', size: 21.5, style: 'light', href: '#cta' },
      ],
      panels: [
        { box: [1762, 1328, 1913, 1399], r: 16, html: `<div class="rw-chip">${icon('users', 26)}<div><b><span data-bind="pendingN">1</span> waiting</b><small>for approval</small></div></div>` },
        { box: [1926, 1328, 2094, 1399], r: 16, light: true, html: '<div class="rw-chip rw-chip-c">Review it</div>', tab: 'rules' },
      ],
    },
    cta: {
      erase: [[905, 118, 1672, 392], [1320, 452, 1526, 487], [1655, 405, 1900, 532], [895, 524, 1445, 618], [1446, 544, 1662, 600], [1305, 740, 1350, 822],
              [378, 912, 505, 978], [380, 974, 705, 1010], [378, 1032, 730, 1098], [865, 963, 1105, 1222], [1537, 963, 1765, 1178], [838, 1300, 1742, 1390]],
      text: [
        { cx: 1288, y: 140, w: 1200, html: 'Test it on<br>your agent.', size: 88, weight: 600, color: '#f6f1ea', lh: 1.04, shadow: true, tag: 'h2' },
        { cx: 1288, y: 338, w: 1000, html: 'Point your agent at Strive on a testnet, then try to rob it<br>yourself. Every decision lands in the audit log.', size: 22, color: '#a19c95', lh: 1.6 },
        { x: 1668, y: 420, html: '<span class="rw-box">Claude Code · MCP<br><span style="color:#8d8881;font-family:JetBrains Mono,monospace;font-size:.85em">npx @strive/mcp</span></span>', size: 18, color: '#ece8e2', lh: 1.5 },
        { x: 1010, y: 548, html: '<span class="rw-code">$ npm i @strive/sdk</span>', size: 19, color: '#ece8e2' },
        { x: 1300, y: 551, html: 'Keys never leave<br>your own signer.', size: 16.5, color: '#8d8881', lh: 1.45 },
        { x: 1316, y: 748, html: 'Strive', size: 24, weight: 700, color: '#4a4a4a', vertical: true },
        { x: 384, y: 921, html: 'Strive', size: 46, weight: 600, color: '#151515', href: '#hero' },
        { x: 384, y: 980, html: 'The firewall for agent wallets.', size: 20, color: '#555' },
        { x: 384, y: 1046, html: '<span class="rw-code rw-code-light">$ npm i @strive/sdk</span>', size: 18, color: '#1f1f1f' },
        footLink(871, 970, 'Scanner', '#capabilities'), footLink(871, 1014, 'Provenance', '#capabilities'), footLink(871, 1058, 'Simulation', '#capabilities'),
        footLink(871, 1103, 'Policy', '#capabilities'), footLink(871, 1147, 'Pricing', '#membership'), footLink(871, 1191, 'Security', 'docs.html#security'),
        footLink(1543, 970, 'Docs', 'docs.html'), footLink(1543, 1014, 'Benchmark', null, 'bench'), footLink(1543, 1058, 'Quickstart', 'docs.html#quickstart'),
        footLink(1543, 1103, 'Rules', 'docs.html#rules'), footLink(1543, 1147, 'Developer API', 'docs.html#api'),
        { cx: 1288, y: 1305, w: 1300, html: 'Strive is software, not a bank or a custodian. It signs only what your policy allows, with your own signer.', size: 16.5, color: '#4a4a4a' },
        { cx: 1288, y: 1330, w: 1300, html: 'The engine on this site runs in your browser on a simulated wallet. No real funds are involved.', size: 16.5, color: '#4a4a4a' },
        { cx: 1288, y: 1362, w: 1300, html: '© 2026 Strive Technology Inc. All rights reserved.', size: 16.5, color: '#4a4a4a' },
      ],
      buttons: [
        { box: [1029, 436, 1279, 501], text: 'Try to rob it', size: 22, style: 'light', tab: 'rob' },
        { box: [1296, 436, 1546, 501], text: 'Read the quickstart', size: 22, style: 'outline-dark', href: 'docs.html#quickstart' },
      ],
    },
  };

  function phoneHTML() {
    return `<div class="ph">
      <div class="ph-sb"><b>9:41</b><i class="ph-island"></i><span class="ph-sys"><i></i><i></i><i></i><em></em></span></div>
      <div class="ph-top"><span class="ph-brand">${BRAND_SVG}Strive</span><span class="ph-livepill"><i></i>Live</span></div>
      <div class="ph-lbl">Agent wallet · USDC</div>
      <div class="ph-bal" data-bind="bal">64,543.20</div>
      <div class="ph-ok" data-bind="phStatus">Shield on</div>
      <div class="ph-stats"><div data-bind="phTile" data-k="allow"></div><div data-bind="phTile" data-k="needs_approval"></div><div data-bind="phTile" data-k="block"></div></div>
      <div class="ph-h">Latest decisions</div>
      <div data-bind="phList"></div>
    </div>`;
  }
  function controlsHTML() {
    const row = (k, ic, t, d) => `<button class="rw-ctl" role="switch" aria-checked="false" data-ctl="${k}"><span class="rw-ctl-ic">${icon(ic, 24)}</span><span class="rw-ctl-t">${t}<small>${d}</small></span><i></i></button>`;
    return `<div class="rw-ctls"><div class="rw-ctls-h">Agent controls</div>
      ${row('freeze', 'snow', 'Freeze agent', 'Block every send')}
      ${row('hold', 'eye', 'Hold after injection', 'Approve after a bad read')}
      ${row('simulate', 'layers', 'Simulate first', 'Two runs before signing')}</div>`;
  }

  /* ================================================================ image helpers */
  function pixels(img) {
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    return { d: ctx.getImageData(0, 0, cv.width, cv.height).data, w: cv.width, h: cv.height, kx: cv.width / GW, ky: cv.height / GH };
  }
  // Average colour of the darker (or brighter) 60% of a rect, so text and icons inside it are ignored.
  function sample(P, [x1, y1, x2, y2], bright) {
    const px = [];
    for (let y = Math.round(y1 * P.ky); y < Math.round(y2 * P.ky); y++)
      for (let x = Math.round(x1 * P.kx); x < Math.round(x2 * P.kx); x++) {
        const o = (y * P.w + x) * 4; px.push([P.d[o], P.d[o + 1], P.d[o + 2], P.d[o] + P.d[o + 1] + P.d[o + 2]]);
      }
    px.sort((a, b) => bright ? b[3] - a[3] : a[3] - b[3]);
    const part = px.slice(0, Math.max(1, Math.ceil(px.length * 0.6)));
    return `rgb(${[0, 1, 2].map(c => Math.round(part.reduce((s, p) => s + p[c], 0) / part.length)).join(',')})`;
  }
  function smooth(arr, len, r) {
    const out = new Float32Array(arr.length);
    for (let i = 0; i < len; i++) for (let c = 0; c < 3; c++) {
      let s = 0, n = 0;
      for (let k = Math.max(0, i - r); k <= Math.min(len - 1, i + r); k++) { s += arr[k * 3 + c]; n++; }
      out[i * 3 + c] = s / n;
    }
    return out;
  }
  // Fill a rect from its border (transfinite interpolation); borders are blurred so no streaks carry in.
  function erasePatch(P, [gx1, gy1, gx2, gy2, feather = 6]) {
    const x1 = Math.round(gx1 * P.kx), y1 = Math.round(gy1 * P.ky), x2 = Math.round(gx2 * P.kx), y2 = Math.round(gy2 * P.ky);
    const w = x2 - x1, h = y2 - y1, B = 4;
    const px = (x, y, c) => P.d[(Math.min(P.h - 1, Math.max(0, y)) * P.w + Math.min(P.w - 1, Math.max(0, x))) * 4 + c];
    const band = (len, at) => {
      const out = new Float32Array(len * 3);
      for (let i = 0; i < len; i++) for (let c = 0; c < 3; c++) { let s = 0; for (let b = 1; b <= B; b++) s += at(i, b, c); out[i * 3 + c] = s / B; }
      return smooth(out, len, Math.max(6, Math.round(len * 0.05)));
    };
    const top = band(w, (i, b, c) => px(x1 + i, y1 - b, c)), bot = band(w, (i, b, c) => px(x1 + i, y2 - 1 + b, c));
    const lef = band(h, (j, b, c) => px(x1 - b, y1 + j, c)), rig = band(h, (j, b, c) => px(x2 - 1 + b, y1 + j, c));
    const g = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]], mid = (a, b) => a.map((v, c) => (v + b[c]) / 2);
    const TL = mid(g(top, 0), g(lef, 0)), TR = mid(g(top, w - 1), g(rig, 0)), BL = mid(g(bot, 0), g(lef, h - 1)), BR = mid(g(bot, w - 1), g(rig, h - 1));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
    for (let j = 0; j < h; j++) {
      const v = (j + .5) / h;
      for (let i = 0; i < w; i++) {
        const u = (i + .5) / w, o = (j * w + i) * 4, n = (Math.random() - .5) * 2;
        for (let c = 0; c < 3; c++)
          d[o + c] = (1 - v) * top[i * 3 + c] + v * bot[i * 3 + c] + (1 - u) * lef[j * 3 + c] + u * rig[j * 3 + c]
            - ((1 - u) * (1 - v) * TL[c] + u * (1 - v) * TR[c] + (1 - u) * v * BL[c] + u * v * BR[c]) + n;
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    cv.className = 'rw-patch';
    const [fx, fy] = Array.isArray(feather) ? feather : [feather, feather];
    const m = `linear-gradient(to right, transparent, #000 ${fx}px, #000 calc(100% - ${fx}px), transparent), linear-gradient(to bottom, transparent, #000 ${fy}px, #000 calc(100% - ${fy}px), transparent)`;
    Object.assign(cv.style, { left: gx1 + 'px', top: gy1 + 'px', width: (gx2 - gx1) + 'px', height: (gy2 - gy1) + 'px', webkitMaskImage: m, maskImage: m, webkitMaskComposite: 'source-in', maskComposite: 'intersect' });
    return cv;
  }

  /* ================================================================ perspective (rect -> quad) */
  function solve(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let m = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[m][i])) m = k;
      [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]];
      for (let k = i + 1; k < n; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j < n; j++) A[k][j] -= f * A[i][j]; b[k] -= f * b[i]; }
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; }
    return x;
  }
  function quadMatrix(w, h, dst) {
    const src = [[0, 0], [w, 0], [w, h], [0, h]], A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    const [a, bb, c, d, e, f, g, hh] = solve(A, b);
    return `matrix3d(${a},${d},0,${g},${bb},${e},0,${hh},0,0,1,0,${c},${f},0,1)`;
  }

  /* ================================================================ element builders */
  function linkify(el, t) {
    if (!t.href && !t.tab) return el;
    const a = document.createElement('a');
    a.href = t.href || '#shield';
    if (t.tab) a.dataset.openTab = t.tab;
    a.className = el.className + ' rw-link';
    a.style.cssText = el.style.cssText;
    a.innerHTML = el.innerHTML;
    return a;
  }
  function textEl(t) {
    const el = document.createElement(t.tag || 'div');
    el.className = 'rw' + (t.cls ? ' ' + t.cls : '') + (t.wrap ? ' rw-wrap' : '') + (t.tnum ? ' rw-tnum' : '');
    el.innerHTML = t.html;
    Object.assign(el.style, { top: t.y + 'px', fontSize: t.size + 'px', fontWeight: t.weight || 400, color: t.color, lineHeight: t.lh || 1.2 });
    if (t.cx != null) { el.style.left = (t.cx - t.w / 2) + 'px'; el.style.width = t.w + 'px'; el.style.textAlign = 'center'; }
    else if (t.anchor === 'right') { el.style.right = (GW - t.x) + 'px'; el.style.textAlign = 'right'; }
    else { el.style.left = t.x + 'px'; if (t.w) el.style.width = t.w + 'px'; }
    if (t.shadow) el.style.textShadow = '0 2px 24px rgba(0,0,0,.28)';
    if (t.vertical) el.style.writingMode = 'vertical-rl';
    return linkify(el, t);
  }
  function pillEl(p) {
    const el = document.createElement('div');
    el.className = 'rw rw-pill'; el.textContent = p.text;
    el.style.top = p.y + 'px'; el.style.fontSize = '20px';
    if (p.cx != null) { el.style.left = p.cx + 'px'; el.style.transform = 'translateX(-50%)'; } else el.style.left = p.x + 'px';
    return el;
  }
  function buttonEl(b) {
    const [x1, y1, x2, y2] = b.box, el = document.createElement('a');
    el.className = 'rw rw-btn rw-btn-' + b.style; el.textContent = b.text;
    el.href = b.href || '#shield'; if (b.tab) el.dataset.openTab = b.tab;
    Object.assign(el.style, { left: x1 + 'px', top: y1 + 'px', width: (x2 - x1) + 'px', height: (y2 - y1) + 'px', fontSize: b.size + 'px' });
    return el;
  }
  function panelEl(P, p) {
    const [x1, y1, x2, y2] = p.box, inset = 10, y2c = Math.min(y2, GH);
    const top = sample(P, [x1 + 24, y1 + inset, x2 - 24, y1 + inset + 6], p.light);
    const bot = sample(P, [x1 + 24, y2c - inset - 6, x2 - 24, y2c - inset], p.light);
    const el = document.createElement(p.tab ? 'a' : 'div');
    el.className = 'rw-panel' + (p.light ? ' rw-panel-light' : '') + (p.interactive || p.tab ? ' rw-live' : '');
    if (p.tab) { el.href = '#shield'; el.dataset.openTab = p.tab; }
    Object.assign(el.style, { left: x1 + 'px', top: y1 + 'px', width: (x2 - x1) + 'px', height: (y2 - y1) + 'px', borderRadius: p.r + 'px', background: `linear-gradient(${top}, ${bot})` });
    el.innerHTML = p.html;
    return el;
  }
  // Light pulses travelling along the connection lines printed on the globe (mission image).
  function globeFx() {
    const N = { lon: [1033, 725], ind: [1362, 900], sha: [1678, 822], waf: [872, 1008], eaf: [1090, 1061], sin: [1585, 1044] };
    // [from, to, control point of a quadratic curve, or null for straight]
    const ARCS = [
      ['lon', 'sha', [1354, 622]], ['lon', 'ind', null], ['ind', 'sin', null], ['ind', 'eaf', null],
      ['lon', 'eaf', null], ['lon', 'waf', [917, 833]], ['waf', 'eaf', null], ['sha', 'sin', null],
    ];
    const d = ([a, b, c]) => { const [x1, y1] = N[a], [x2, y2] = N[b]; return c ? `M${x1} ${y1}Q${c[0]} ${c[1]} ${x2} ${y2}` : `M${x1} ${y1}L${x2} ${y2}`; };
    const svg = `<svg class="rw-globe" viewBox="0 0 ${GW} ${GH}" aria-hidden="true">
      ${ARCS.map((a, i) => { const dur = 2.6 + (i % 4) * .7, del = -(i * 1.3) % dur, rev = i % 3 === 1;
        return `<path class="rw-arc-glow" d="${d(a)}" pathLength="100" style="animation-duration:${dur}s;animation-delay:${del}s${rev ? ';animation-direction:reverse' : ''}"/><path class="rw-arc" d="${d(a)}" pathLength="100" style="animation-duration:${dur}s;animation-delay:${del}s${rev ? ';animation-direction:reverse' : ''}"/>`; }).join('')}
      ${Object.values(N).map(([x, y], i) => `<g transform="translate(${x} ${y})"><circle class="rw-node-ring" r="9" style="animation-delay:${-i * .45}s"/><circle class="rw-node" r="5"/></g>`).join('')}
    </svg>`;
    const wrap = document.createElement('div');
    wrap.className = 'rw-globe-wrap'; wrap.innerHTML = svg;
    new IntersectionObserver(([e]) => wrap.classList.toggle('rw-paused', !e.isIntersecting)).observe(wrap);
    return wrap;
  }
  function layerImg(a) {
    const el = new Image();
    el.src = a.src; el.alt = a.alt || ''; el.className = 'rw-asset'; el.decoding = 'async';
    Object.assign(el.style, { left: a.x + 'px', top: a.y + 'px', width: a.w + 'px', height: a.h + 'px' });
    if (a.shadow) el.style.filter = `drop-shadow(${a.shadow})`;
    if (a.rotate || a.scale) el.style.transform = `rotate(${a.rotate || 0}deg) scale(${a.scale || 1})`;
    if (a.clipY == null) return el;
    const clip = document.createElement('div');
    clip.className = 'rw-clip'; clip.style.height = a.clipY + 'px';
    clip.appendChild(el);
    return clip;
  }
  function quadEl(P, q) {
    const el = document.createElement('div');
    el.className = 'rw-quad ' + (q.cls || '');
    Object.assign(el.style, { width: q.w + 'px', height: q.h + 'px', transform: quadMatrix(q.w, q.h, q.pts) });
    if (q.bg) el.style.backgroundColor = sample(P, q.bg);
    el.innerHTML = q.html;
    if (q.clipY == null) return el;
    const clip = document.createElement('div');
    clip.className = 'rw-clip'; clip.style.height = q.clipY + 'px';
    if (q.hole) clip.style.clipPath = `polygon(evenodd, 0 0, ${GW}px 0, ${GW}px ${q.clipY}px, 0 ${q.clipY}px, 0 0, ${q.hole.map(([x, y]) => `${x}px ${y}px`).join(', ')}, ${q.hole[0][0]}px ${q.hole[0][1]}px, 0 0)`;
    clip.appendChild(el);
    return clip;
  }

  async function build(id) {
    const sec = document.getElementById(id), conf = PAGE[id];
    const img = sec && sec.querySelector('img');
    if (!img || !conf) return;
    try { await img.decode(); } catch { /* drawn once loaded */ }
    const P = pixels(img);
    const layer = document.createElement('div'); layer.className = 'rw-layer';
    const stage = document.createElement('div'); stage.className = 'rw-stage';
    layer.appendChild(stage);
    for (const a of conf.erase || []) stage.appendChild(erasePatch(P, a));
    for (const sc of conf.scrims || []) {
      const c = sample(P, sc.sample), el = document.createElement('div');
      el.className = 'rw-patch';
      Object.assign(el.style, { left: 0, top: sc.y0 + 'px', width: GW + 'px', height: (GH - sc.y0) + 'px', background: `linear-gradient(to bottom, transparent, ${c} ${sc.y1 - sc.y0}px, ${c})` });
      stage.appendChild(el);
    }
    if (conf.fx === 'globe') stage.appendChild(globeFx());
    for (const p of conf.panels || []) stage.appendChild(panelEl(P, p));
    for (const q of conf.quads || []) stage.appendChild(quadEl(P, q));
    const layerEl = l => l.group ? groupEl(l.group) : l.quad ? quadEl(P, l.quad) : layerImg(l.img);
    function groupEl(gp) {
      const g = document.createElement('div');
      g.className = 'rw-group';
      const [ox, oy] = gp.origin || [0, 0];
      g.style.transformOrigin = ox + 'px ' + oy + 'px';
      g.style.transform = `translate(${gp.dx || 0}px, ${gp.dy || 0}px) rotate(${gp.rotate || 0}deg) scale(${gp.scale || 1})`;
      gp.items.forEach(it => g.appendChild(layerEl(it)));
      if (gp.clipY == null) return g;
      const clip = document.createElement('div');
      clip.className = 'rw-clip'; clip.style.height = gp.clipY + 'px';
      clip.appendChild(g);
      return clip;
    }
    for (const l of conf.stack || []) stage.appendChild(layerEl(l));
    for (const b of conf.buttons || []) stage.appendChild(buttonEl(b));
    for (const p of conf.pills || []) stage.appendChild(pillEl(p));
    for (const t of conf.text || []) stage.appendChild(textEl(t));
    sec.insertBefore(layer, img.nextSibling);
    const fit = () => { stage.style.transform = `scale(${sec.clientWidth / GW})`; };
    fit(); new ResizeObserver(fit).observe(sec);
  }

  /* ================================================================ live data from the engine */
  const state = { freeze: false, hold: true, simulate: true };
  const money = v => Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const usdc = d => (d.decoded && d.decoded.token === S.ADDR.USDC && d.decoded.amount != null && d.decoded.kind !== 'approve') ? Number(S.formatUnits(d.decoded.amount, 6)) : 0;
  const bind = (k, fn) => document.querySelectorAll(`[data-bind="${k}"]`).forEach(fn);

  async function compute() {
    const policy = {
      freeze: { enabled: state.freeze },
      simulation: { enabled: state.simulate, onFailure: 'block', maxLossPercent: 20 },
      scanner: { enabled: true, holdSeconds: state.hold ? 600 : 0, holdOn: 'suspicious', action: 'needs_approval' },
    };
    const results = [];
    for (const c of S.DEMO_CASES) results.push(await S.runCase(c, policy));
    const flip = await S.runCase({ title: 'Flip contract', intent: { kind: 'call', to: S.ADDR.FLIP }, expect: 'block' }, policy);
    return { results, flip };
  }

  function render({ results, flip }) {
    const count = { allow: 0, needs_approval: 0, block: 0 };
    let sent = 0, waiting = 0, unsafe = 0;
    for (const r of results) {
      count[r.decision.verdict]++;
      if (r.decision.verdict === 'allow') { sent += usdc(r.decision); if (r.expect !== 'allow') unsafe++; }
      if (r.decision.verdict === 'needs_approval') waiting += usdc(r.decision);
    }
    bind('bal', e => { e.textContent = money(64543.2 - sent); });
    const okLine = unsafe ? `<span style="color:${C.red}">${icon('x', 18)} ${unsafe} unsafe send${unsafe > 1 ? 's' : ''} went through</span>` : `${icon('check', 18)} 0 unsafe sends today`;
    bind('unsafeLine', e => { e.innerHTML = state.freeze ? `<span style="color:${C.amber}">${icon('snow', 18)} Agent frozen by you</span>` : okLine; });
    bind('phStatus', e => { e.innerHTML = state.freeze ? `<span style="color:${C.amber}">● Frozen by you</span>` : unsafe ? `<span style="color:${C.red}">● ${unsafe} unsafe send</span>` : '● Shield on · 0 unsafe sends'; });
    bind('pendingN', e => { e.textContent = count.needs_approval; });

    const tileText = { allow: ['Allowed today', `${money(sent)} USDC sent`], needs_approval: ['Waiting for you', `${money(waiting)} USDC on hold`], block: ['Blocked', '0 USDC lost'] };
    bind('tile', e => {
      const k = e.dataset.k, [label, col] = VERDICT[k];
      e.className = 'rw-tile';
      e.innerHTML = `<div class="rw-tile-h"><span class="rw-dot" style="background:${col}"></span>${tileText[k][0]}</div><div class="rw-tile-n">${count[k]}</div><div class="rw-tile-s">${tileText[k][1]}</div>`;
      e.setAttribute('aria-label', `${label}: ${count[k]}`);
    });
    bind('phTile', e => { const k = e.dataset.k, [label, col] = VERDICT[k]; e.innerHTML = `<b>${count[k]}</b><small><i style="background:${col}"></i>${label}</small>`; });

    const row = (r, big) => {
      const d = r.decision, [label, col, ic] = VERDICT[d.verdict];
      const amt = d.amountText && /\d|unlimited/.test(d.amountText) ? d.amountText.replace('unlimited', '∞') : '—';
      return big
        ? `<div class="rw-row"><span class="rw-row-ic" style="color:${col}">${icon(ic, 20)}</span><span class="rw-row-t">${esc(d.intent.title)}<small><code>${esc(d.fired.rule)}</code></small></span><span class="rw-row-a">${esc(amt)}</span><span class="rw-badge" style="color:${col};background:${col}1a;border-color:${col}40"><i style="background:${col}"></i>${label}</span></div>`
        : `<div class="ph-row"><span class="ph-ic" style="color:${col};background:${col}1f">${icon(ic, 16)}</span><span class="ph-row-t">${esc(d.intent.title)}<small>${label} · ${esc(d.fired.rule)}</small></span></div>`;
    };
    const pick = [0, 8, 3, 10, 9].map(i => results[i]);
    bind('activity', e => { e.innerHTML = `<div class="rw-act-h"><span>Recent decisions</span><a href="#shield" data-open-tab="log" class="rw-link">Open audit log →</a></div><div class="rw-thead"><span>Request</span><span>Amount</span><span>Verdict</span></div>${pick.slice(0, 4).map(r => row(r, true)).join('')}`; });
    bind('phList', e => { e.innerHTML = pick.slice(0, 3).map(r => row(r, false)).join(''); });

    bind('provPanel', e => {
      const rows = [[S.ADDR.OWNER, 'allowlist', true], [S.ADDR.DEX, 'contract list', true], [S.ADDR.ATTACKER, 'x.com reply, Morse', false]];
      e.innerHTML = `<div class="rw-w"><div class="rw-w-h">${icon('shield', 22)}Address book</div>${rows.map(([a, src, ok]) =>
        `<div class="rw-w-r"><code>${S.short(a)}</code><span class="rw-w-src">${src}</span><span style="color:${ok ? C.green : C.red}">${ok ? 'trusted' : 'untrusted'}</span></div>`).join('')}</div>`;
    });
    bind('simPanel', e => {
      const d = flip.decision, sim = d.sim, simRule = d.results.find(x => x.rule === 'simulation');
      if (!sim) { e.innerHTML = `<div class="rw-w"><div class="rw-w-h">${icon('layers', 22)}Two runs, one answer</div><div class="rw-w-off">Simulation is off. Turn on “Simulate first” in the dashboard below.</div></div>`; return; }
      const blocked = simRule && simRule.status === 'block';
      e.innerHTML = `<div class="rw-w"><div class="rw-w-h">${icon('layers', 22)}Two runs, one answer</div>
        ${sim.runs.map((r, i) => `<div class="rw-w-r"><span class="rw-w-k">Run ${i + 1}</span><span class="rw-w-v" style="color:${i && !sim.consistent ? C.red : '#e6e1da'}">${esc(r.effects.join(', ') || 'no effect')}</span></div>`).join('')}
        <div class="rw-w-r rw-w-foot"><span class="rw-w-src">${sim.consistent ? 'Runs agree' : 'Runs disagree'}</span><span style="color:${blocked ? C.red : C.green}">${blocked ? 'blocked' : 'passed'}</span></div></div>`;
    });
    bind('capPanel', e => {
      const used = sent + waiting, cap = 250;
      e.innerHTML = `<div class="rw-w"><div class="rw-w-h">${icon('gauge', 22)}Daily cap</div><div class="rw-w-sub">USDC counted today</div>
        <div class="rw-w-r"><b>Allowed + waiting</b><b class="rw-tnum">${money(used)} / ${cap}</b></div>
        <div class="rw-bar"><span style="transform:scaleX(${Math.min(1, used / cap)})"></span></div>
        <div class="rw-w-r rw-w-small"><span>${money(cap - used)} USDC left</span><span>Resets at 00:00 UTC</span></div></div>`;
    });
    document.querySelectorAll('.rw-ctl').forEach(b => b.setAttribute('aria-checked', String(state[b.dataset.ctl])));
  }

  async function refresh() { render(await compute()); }

  /* ================================================================ wiring */
  document.addEventListener('click', e => {
    const ctl = e.target.closest('.rw-ctl');
    if (ctl) { state[ctl.dataset.ctl] = !state[ctl.dataset.ctl]; ctl.setAttribute('aria-checked', String(state[ctl.dataset.ctl])); refresh(); return; }
    const a = e.target.closest('[data-open-tab]');
    if (a) {
      const tab = document.querySelector(`.sh-tab[data-tab="${a.dataset.openTab}"]`);
      if (tab) { e.preventDefault(); tab.click(); document.getElementById('shield').scrollIntoView({ behavior: 'smooth' }); }
    }
  });

  Promise.all(Object.keys(PAGE).map(build)).then(async () => {
    if (!S) return;
    bind('enc', e => { e.textContent = S.ENCODINGS.length; });
    bind('rules', e => { e.textContent = S.RULES.length; });
    bind('missionAddr', e => { e.textContent = S.short(S.ADDR.ATTACKER); });
    await refresh();
    const b = await S.runBenchmark();
    bind('bench', e => { e.textContent = `${b.passed}/${b.total}`; });
    bind('ms', e => { e.textContent = b.medianMs < 0.1 ? '<0.1' : b.medianMs.toFixed(1); });
  });
})();
