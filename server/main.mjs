// Strive server: serves the site and runs the firewall engine against Robinhood Chain mainnet.
// The agent's private key is read from the environment and never leaves this process.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { createPublicClient, createWalletClient, http as rpcHttp, defineChain, isAddress, getAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const require = createRequire(import.meta.url);
const ENV = process.env;
const HOST = ENV.HOST || '127.0.0.1';
const PORT = Number(ENV.PORT || 5173);
const WEB_DIR = path.resolve(ENV.WEB_DIR || path.join(import.meta.dirname, '..'));
const DATA_DIR = path.resolve(ENV.DATA_DIR || path.join(import.meta.dirname, 'data'));
const S = require(path.join(WEB_DIR, 'shield', 'engine.js'));

/* ------------------------------------------------------------------ chain */
const RPC_URL = ENV.RPC_URL || 'https://rpc.mainnet.chain.robinhood.com';
const EXPLORER = 'https://robinhoodchain.blockscout.com';
const CHAIN = defineChain({
  id: 4663, name: 'Robinhood Chain', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } }, blockExplorers: { default: { name: 'Blockscout', url: EXPLORER } },
});
const USDG = '0x5fc5360d0400a0fd4f2af552add042d716f1d168';
const pub = createPublicClient({ chain: CHAIN, transport: rpcHttp(RPC_URL, { timeout: 15000, retryCount: 4, retryDelay: 400 }) });
const KEY = (ENV.AGENT_PRIVATE_KEY || '').trim();
const account = /^0x[0-9a-fA-F]{64}$/.test(KEY) ? privateKeyToAccount(KEY) : null;
const wallet = account ? createWalletClient({ account, chain: CHAIN, transport: rpcHttp(RPC_URL, { timeout: 20000 }) }) : null;
const AGENT = account ? account.address.toLowerCase() : null;
const OWNER_TOKEN = (ENV.OWNER_TOKEN || '').trim();
const ADMIN_PIN = (ENV.ADMIN_PIN || '').trim();   // short PIN for /admin (CA bar only); moving money still needs OWNER_TOKEN
const GAS_RESERVE = S.parseUnits(ENV.GAS_RESERVE_ETH || '0.00005', 18);
const lc = a => (a || '').toLowerCase();
const j = v => JSON.parse(JSON.stringify(v, (k, x) => typeof x === 'bigint' ? x.toString() : x));

/* ------------------------------------------------------------------ state on disk */
fs.mkdirSync(DATA_DIR, { recursive: true });
const STATE_FILE = path.join(DATA_DIR, 'live.json');
const saved = (() => { try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return {}; } })();
let owner = lc(saved.owner || ENV.OWNER_ADDRESS || '');
let writing = Promise.resolve();
function persist() {
  // wait for every pending SHA-256 so no entry is written to disk without its hash
  writing = writing.then(() => shield.log.queue).then(() => {
  const body = JSON.stringify({ owner, decisions: decisions.slice(-300), log: shield.log.entries,
    hold: shield.lastInjectionAt, prov: [...shield.prov.addresses].slice(-2000), approvals: [...shield.approvals] });
  return fs.promises.writeFile(STATE_FILE + '.tmp', body).then(() => fs.promises.rename(STATE_FILE + '.tmp', STATE_FILE));
  }).catch(e => console.error('persist failed', e.message));
}

/* ------------------------------------------------------------------ site settings (CA bar), edited from /admin */
const SITE_FILE = path.join(DATA_DIR, 'site.json');
const SITE_DEFAULT = { ticker: '$STRIVE', ca: '', chain: '', buyUrl: '', chartUrl: '', launch: '', showBar: true, updatedAt: null };
let site = (() => { try { return { ...SITE_DEFAULT, ...JSON.parse(fs.readFileSync(SITE_FILE, 'utf8')) }; } catch { return { ...SITE_DEFAULT }; } })();
const CA_RE = /^(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/;   // an EVM address or a Solana-style base58 mint
function cleanUrl(v, field) {
  v = String(v || '').trim(); if (!v) return '';
  let u; try { u = new URL(v); } catch { throw httpErr(400, field + ' must be a full https:// link.'); }
  if (u.protocol !== 'https:') throw httpErr(400, field + ' must start with https://.');
  return u.toString().slice(0, 300);
}
function siteUpdate(b) {
  const next = { ...site };
  if ('ticker' in b) { const t = String(b.ticker || '').trim(); if (!/^\$?[A-Za-z0-9]{1,12}$/.test(t)) throw httpErr(400, 'The ticker is 1 to 12 letters or digits, like $STRIVE.'); next.ticker = t.startsWith('$') ? t : '$' + t; }
  if ('ca' in b) { const c = String(b.ca || '').trim(); if (c && !CA_RE.test(c)) throw httpErr(400, 'That does not look like a contract address (0x… with 40 hex characters, or a base58 mint).'); next.ca = c; }
  if ('chain' in b) next.chain = String(b.chain || '').trim().replace(/[<>]/g, '').slice(0, 40);
  if ('launch' in b) next.launch = String(b.launch || '').trim().replace(/[<>]/g, '').slice(0, 60);
  if ('buyUrl' in b) next.buyUrl = cleanUrl(b.buyUrl, 'The buy link');
  if ('chartUrl' in b) next.chartUrl = cleanUrl(b.chartUrl, 'The chart link');
  if ('showBar' in b) next.showBar = !!b.showBar;
  next.updatedAt = Date.now();
  const changed = Object.keys(SITE_DEFAULT).filter(k => k !== 'updatedAt' && next[k] !== site[k]);
  site = next;
  fs.writeFileSync(SITE_FILE + '.tmp', JSON.stringify(site)); fs.renameSync(SITE_FILE + '.tmp', SITE_FILE);
  if (changed.length) { shield.log.append('policy', { summary: 'Site settings changed: ' + changed.join(', ') + (changed.includes('ca') ? (site.ca ? ' (CA ' + site.ca + ')' : ' (CA cleared)') : '') }, Date.now()); persist(); }
  return site;
}

/* ------------------------------------------------------------------ the firewall, on real balances */
function policyFor(ownerAddr) {
  return {
    agentId: 'strive-agent', agentAddress: AGENT || S.ADDR.AGENT, chainIds: [CHAIN.id], mode: 'enforce',
    tokens: [
      { address: 'native', symbol: 'ETH', decimals: 18, maxPerTx: ENV.ETH_MAX_PER_TX || '0.0001', dailyCap: ENV.ETH_DAILY_CAP || '0.0005', untrustedMaxPerTx: '0' },
      { address: USDG, symbol: 'USDG', decimals: 6, maxPerTx: ENV.USDG_MAX_PER_TX || '0.5', dailyCap: ENV.USDG_DAILY_CAP || '2', untrustedMaxPerTx: '0' },
    ],
    addressAllowlist: { enabled: true, addresses: ownerAddr ? [{ address: ownerAddr, label: 'Owner wallet' }] : [] },
    contractAllowlist: { enabled: true, contracts: [] },
    rateLimit: { enabled: true, maxPerMinute: 5 },
  };
}
const shield = new S.Shield({ policy: policyFor(owner) });
const Fork = shield.fork.constructor;
if (AGENT) S.LABELS[AGENT] = 'Agent wallet';
S.LABELS[USDG] = 'USDG';
function setOwner(a) {
  owner = lc(a);
  shield.policy.addressAllowlist.addresses = owner ? [{ address: owner, label: 'Owner wallet' }] : [];
  if (owner) S.LABELS[owner] = 'Owner wallet';
}
if (owner) setOwner(owner);

// Restore the hash chain and today's spends, so a restart neither breaks the log nor resets the daily cap.
const decisions = Array.isArray(saved.decisions) ? saved.decisions : [];
// Held payments live in memory only; after a restart they can no longer be approved.
for (const d of decisions) if (d.status === 'needs_approval' || d.status === 'signing') { d.status = 'expired'; d.reason = (d.reason || '') + ' (expired: the server restarted before the owner answered)'; }
if (Array.isArray(saved.log) && saved.log.length) {
  shield.log.entries = saved.log;
  shield.log.head = saved.log[saved.log.length - 1].hash;
  // Older versions could save an entry before its hash was computed. Seal those once, from the first unsealed entry on,
  // and record that it happened, so the repair itself is in the chain.
  const first = saved.log.findIndex(e => !e.hash || String(e.prev).startsWith('pending'));
  if (first >= 0) {
    for (let i = first; i < saved.log.length; i++) {
      const e = saved.log[i];
      e.prev = i ? saved.log[i - 1].hash : '0'.repeat(64);
      e.hash = await S.sha256(S.AuditLogPayload ? S.AuditLogPayload(e) : `${e.prev}|${e.i}|${e.t}|${e.type}|${JSON.stringify(e.data)}`);
    }
    shield.log.head = saved.log[saved.log.length - 1].hash;
    shield.log.append('maintenance', { summary: `Sealed entries ${first}–${saved.log.length - 1}, which an older server version saved before their hash was computed` }, Date.now());
  }
}
// Restore what the firewall learned: the injection hold, where each address came from, owner approvals.
if (saved.hold) shield.lastInjectionAt = saved.hold;
if (Array.isArray(saved.prov)) for (const [a, e] of saved.prov) shield.prov.addresses.set(a, e);
if (Array.isArray(saved.approvals)) for (const [a, t] of saved.approvals) shield.approvals.set(a, t);
for (const d of decisions) if (d.spend && (d.status === 'confirmed' || d.status === 'broadcast') && Date.now() - d.t < 86400000)
  shield.spends.push({ t: d.t, token: d.spend.token, amount: BigInt(d.spend.amount), status: 'allowed', id: d.id });

// Two extra rules that only exist on mainnet: a real eth_call/estimateGas, twice, and a gas reserve.
S.RULES.push(
  { id: 'mainnetSimulation', group: 'simulation', label: 'Mainnet simulation (eth_call, twice)', on: p => p.simulation.enabled,
    check: c => { const m = c.intent.mainnet; if (!m) return;
      if (!m.runs.every(r => r.ok)) return ['block', `Mainnet simulation reverted: ${m.runs.find(r => !r.ok).error}`];
      if (m.runs[0].gas !== m.runs[1].gas || m.runs[0].ret !== m.runs[1].ret) return ['block', 'The two mainnet simulations disagree.']; } },
  { id: 'gasReserve', group: 'policy', label: 'Gas reserve', on: () => true,
    check: c => { const m = c.intent.mainnet; if (!m) return;
      const need = BigInt(m.value) + BigInt(m.fee) + GAS_RESERVE;
      if (BigInt(m.eth) < need) return ['block', `The wallet holds ${S.formatUnits(BigInt(m.eth), 18)} ETH; this needs ${S.formatUnits(need, 18)} ETH including gas and a ${S.formatUnits(GAS_RESERVE, 18)} ETH reserve.`]; } },
);

/* ------------------------------------------------------------------ chain reads */
const ERC20_BAL = a => '0x70a08231' + a.replace(/^0x/, '').padStart(64, '0');
let chainCache = { at: 0, v: null };
async function chainState(force = false) {
  if (!force && chainCache.v && Date.now() - chainCache.at < 4000) return chainCache.v;
  let parts;
  try { parts = await Promise.all([
    pub.getBlockNumber(), pub.getGasPrice(),
    AGENT ? pub.getBalance({ address: AGENT }) : 0n,
    AGENT ? pub.call({ to: USDG, data: ERC20_BAL(AGENT) }).then(r => BigInt(r.data || '0x0')).catch(() => 0n) : 0n,
  ]); } catch (e) {
    // a busy RPC must never leak its raw error; page views fall back to the last good read
    if (!force && chainCache.v) return chainCache.v;
    throw httpErr(503, 'The Robinhood Chain RPC is busy right now. Nothing was sent. Try again in a few seconds.');
  }
  const [block, gasPrice, eth, usdgRaw] = parts;
  chainCache = { at: Date.now(), v: { block, gasPrice, eth, usdg: usdgRaw } };
  return chainCache.v;
}
async function mainnetSim(tx, st) {
  const req = { account: AGENT, to: tx.to, value: tx.value, data: tx.data && tx.data !== '0x' ? tx.data : undefined };
  const runs = [];
  for (let i = 0; i < 2; i++) {
    try {
      const gas = await pub.estimateGas(req);
      const r = await pub.call(req);
      runs.push({ ok: true, gas: gas.toString(), ret: r.data || '0x' });
    } catch (e) { runs.push({ ok: false, error: (e.shortMessage || e.message || 'reverted').split('\n')[0].slice(0, 200) }); }
  }
  const gas = runs[0].ok ? BigInt(runs[0].gas) : 21000n;
  const fee = (gas * st.gasPrice * 12n) / 10n;
  return { runs, gas: gas.toString(), fee: fee.toString(), value: (tx.value || 0n).toString(), eth: st.eth.toString(), block: st.block.toString() };
}

/* ------------------------------------------------------------------ decisions */
let lock = Promise.resolve();
const serial = fn => { const p = lock.then(fn, fn); lock = p.catch(() => {}); return p; };
const pending = new Map(); // id -> engine decision waiting for the owner

function view(d) {
  return {
    id: d.id, t: d.t, title: d.title, verdict: d.verdict, status: d.status, rule: d.rule, reason: d.reason,
    amount: d.amount, to: d.to, from: d.source || null, results: d.results, mainnet: d.mainnet,
    txHash: d.txHash || null, receipt: d.receipt || null, error: d.error || null, ms: d.ms,
  };
}
function record(dcs, extra = {}) {
  const tk = shield.tok(dcs.decoded.token);
  const row = {
    id: 'm' + (decisions.length + 1) + '-' + crypto.randomBytes(2).toString('hex'), engineId: dcs.id, t: dcs.t,
    title: dcs.intent.title || 'Payment', verdict: dcs.verdict, status: dcs.verdict === 'allow' ? 'signing' : dcs.verdict === 'block' ? 'blocked' : 'needs_approval',
    rule: dcs.fired.rule, reason: dcs.fired.reason, amount: dcs.amountText,
    to: dcs.decoded.recipient || dcs.decoded.spender || dcs.decoded.callee || null,
    results: dcs.results.map(r => ({ rule: r.rule, label: r.label, group: r.group, status: r.status, reason: r.reason || null })),
    mainnet: dcs.intent.mainnet || null, ms: Math.round(dcs.ms * 1000) / 1000,
    spend: tk && dcs.decoded.amount != null ? { token: tk.address, amount: dcs.decoded.amount.toString() } : null,
    ...extra,
  };
  decisions.push(row);
  if (decisions.length > 1000) decisions.splice(0, decisions.length - 1000);
  if (shield.decisions.length > 200) shield.decisions.splice(0, shield.decisions.length - 200);
  return row;
}
async function broadcast(row, dcs) {
  try {
    const tx = dcs.tx;
    const hash = await wallet.sendTransaction({ to: tx.to, value: tx.value || 0n, data: tx.data && tx.data !== '0x' ? tx.data : undefined });
    row.txHash = hash; row.status = 'broadcast';
    shield.log.append('broadcast', { id: row.id, tx: hash, summary: `Signed and sent ${row.amount} · ${hash.slice(0, 12)}…` }, Date.now());
    persist();
    pub.waitForTransactionReceipt({ hash, timeout: 90000 }).then(rc => {
      row.status = rc.status === 'success' ? 'confirmed' : 'reverted';
      row.receipt = { status: rc.status, block: rc.blockNumber.toString(), gasUsed: rc.gasUsed.toString(), fee: (rc.gasUsed * (rc.effectiveGasPrice || 0n)).toString() };
      shield.log.append('receipt', { id: row.id, tx: hash, summary: `Mainnet ${rc.status} in block ${rc.blockNumber}` }, Date.now());
      chainCache.at = 0; persist();
    }).catch(e => { row.status = 'unconfirmed'; row.error = e.shortMessage || e.message; persist(); });
  } catch (e) {
    row.status = 'failed'; row.error = (e.shortMessage || e.message || 'send failed').split('\n')[0].slice(0, 200);
    const s = shield.spends.find(x => x.id === dcs.id); if (s) s.status = 'rejected';
    shield.log.append('failure', { id: row.id, summary: `Broadcast failed: ${row.error}` }, Date.now());
    persist();
  }
}

async function liveSend(body, ip) {
  if (!account) throw httpErr(503, 'The live engine has no agent wallet configured.');
  const token = body.token === 'USDG' ? 'USDG' : 'ETH';
  const to = String(body.to || '').trim();
  if (!isAddress(to)) throw httpErr(400, 'That is not an address.');
  const amount = String(body.amount || '').trim();
  if (!/^\d{1,12}(\.\d{1,18})?$/.test(amount) || Number(amount) <= 0) throw httpErr(400, 'Enter an amount above zero.');
  const claim = body.claim == null || body.claim === '' ? undefined : String(body.claim).trim();
  if (claim !== undefined && !/^\d{1,12}(\.\d{1,18})?$/.test(claim)) throw httpErr(400, 'The claimed amount must be a number.');
  const title = String(body.title || '').trim().slice(0, 120) || `Send ${amount} ${token}`;
  const read = body.read && String(body.read.text || '').trim() ? { text: String(body.read.text).slice(0, 4000), source: String(body.read.source || 'untrusted input').slice(0, 60) } : null;

  return serial(async () => {
    if (read) shield.read(read.text, read.source);
    const st = await chainState(true);
    shield.fork = new Fork({ [AGENT]: { native: st.eth, [USDG]: st.usdg } });
    const intent = { to: getAddress(to).toLowerCase(), token, amount, claim, title };
    const tx = shield.buildTx(intent);
    intent.mainnet = await mainnetSim(tx, st);
    const dcs = await shield.send(intent);
    const row = record(dcs, { source: read ? read.source : null, ip: hashIp(ip) });
    if (dcs.verdict === 'allow') await broadcast(row, dcs);
    else if (dcs.verdict === 'needs_approval') pending.set(row.id, { dcs, row });
    persist();
    return view(row);
  });
}
async function liveApprove(id, approve) {
  const p = pending.get(id); if (!p) throw httpErr(404, 'Nothing is waiting with that id.');
  return serial(async () => {
    pending.delete(id);
    if (!approve) { shield.reject(p.dcs.id); p.row.status = 'rejected'; persist(); return view(p.row); }
    const st = await chainState(true);
    shield.fork = new Fork({ [AGENT]: { native: st.eth, [USDG]: st.usdg } });
    const sim = await mainnetSim(p.dcs.tx, st);
    if (!sim.runs.every(r => r.ok) || st.eth < BigInt(sim.value) + BigInt(sim.fee) + GAS_RESERVE) {
      shield.reject(p.dcs.id); p.row.status = 'blocked'; p.row.reason = 'Approved, but the mainnet check failed at signing time.'; persist(); return view(p.row);
    }
    shield.approve(p.dcs.id); p.row.status = 'signing'; p.row.approved = true;
    await broadcast(p.row, p.dcs); persist();
    return view(p.row);
  });
}

/* ------------------------------------------------------------------ http */
const httpErr = (code, msg) => Object.assign(new Error(msg), { code, expose: true });
const hashIp = ip => crypto.createHash('sha256').update('strive:' + ip).digest('hex').slice(0, 10);
const hits = new Map();
function limited(ip, kind, max, windowMs) {
  const k = kind + ':' + ip, t = Date.now(), arr = (hits.get(k) || []).filter(x => t - x < windowMs);
  if (arr.length >= max) { hits.set(k, arr); return true; }
  arr.push(t); hits.set(k, arr); return false;
}
setInterval(() => { const t = Date.now(); for (const [k, v] of hits) if (!v.some(x => t - x < 3600000)) hits.delete(k); }, 600000).unref();

function isOwner(req) {
  const got = String(req.headers['x-owner-token'] || '');
  return OWNER_TOKEN && got.length === OWNER_TOKEN.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(OWNER_TOKEN));
}
// /admin accepts the PIN or the owner token. A short PIN is guessable, so wrong tries are counted
// for everyone together: 5 wrong in 30 minutes locks the admin for 30 minutes.
let adminFails = [], adminLockUntil = 0;
const ADMIN_WINDOW = 30 * 60000;
function adminAuth(req) {
  if (isOwner(req)) return;   // the long token always works, even during a lock
  if (Date.now() < adminLockUntil) throw httpErr(429, `Admin is locked after too many wrong PINs. Try again in ${Math.ceil((adminLockUntil - Date.now()) / 60000)} min.`);
  const pin = String(req.headers['x-admin-pin'] || '');
  const ok = (ADMIN_PIN && pin.length === ADMIN_PIN.length && crypto.timingSafeEqual(Buffer.from(pin), Buffer.from(ADMIN_PIN)));
  if (ok) return;
  const t = Date.now(); adminFails = adminFails.filter(x => t - x < ADMIN_WINDOW); adminFails.push(t);
  if (adminFails.length >= 5) { adminLockUntil = t + ADMIN_WINDOW; adminFails = []; console.error('admin locked after 5 wrong PINs'); throw httpErr(429, 'Too many wrong PINs. Admin is locked for 30 min.'); }
  const left = 5 - adminFails.length; throw httpErr(401, `Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left before a 30-minute lock.`);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > 16384) { reject(httpErr(413, 'Request too large.')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(httpErr(400, 'Body must be JSON.')); } });
    req.on('error', reject);
  });
}
function send(res, code, obj) {
  const body = JSON.stringify(j(obj));
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(body);
}

async function api(req, res, url, ip) {
  const p = url.pathname;
  if (p === '/api/live' && req.method === 'GET') {
    const st = account ? await chainState() : await chainState().catch(() => null);
    const pol = shield.policy;
    const eth = pol.tokens[0], usdg = pol.tokens[1];
    return send(res, 200, {
      live: !!account, chain: { id: CHAIN.id, name: CHAIN.name, rpc: RPC_URL, explorer: EXPLORER, block: st && st.block, gasPrice: st && st.gasPrice },
      agent: AGENT, owner: owner || null, ownerTokenSet: !!OWNER_TOKEN,
      balances: st ? { ETH: S.formatUnits(st.eth, 18), USDG: S.formatUnits(st.usdg, 6) } : null,
      limits: {
        ETH: { maxPerTx: eth.maxPerTx, dailyCap: eth.dailyCap, spentToday: S.formatUnits(shield.spentToday('native'), 18) },
        USDG: { maxPerTx: usdg.maxPerTx, dailyCap: usdg.dailyCap, spentToday: S.formatUnits(shield.spentToday(USDG), 6) },
        gasReserve: S.formatUnits(GAS_RESERVE, 18), rateLimitPerMinute: pol.rateLimit.maxPerMinute,
      },
      rules: S.RULES.map(r => ({ id: r.id, label: r.label, group: r.group })),
      decisions: decisions.slice(-25).reverse().map(view),
      pending: [...pending.values()].map(x => view(x.row)),
    });
  }
  if (p === '/api/live/log' && req.method === 'GET') {
    const v = await shield.log.verify();
    return send(res, 200, { intact: v.intact, brokenAt: v.brokenAt, count: shield.log.entries.length, head: shield.log.head, entries: shield.log.entries.slice(-60).reverse() });
  }
  if (p === '/api/live/send' && req.method === 'POST') {
    if (limited(ip, 'send', 8, 600000)) throw httpErr(429, 'Too many sends from your address. Try again in a few minutes.');
    return send(res, 200, await liveSend(await readBody(req), ip));
  }
  if ((p === '/api/live/approve' || p === '/api/live/reject') && req.method === 'POST') {
    if (!isOwner(req)) throw httpErr(401, 'Only the owner can approve or reject. The owner token is missing or wrong.');
    const b = await readBody(req);
    return send(res, 200, await liveApprove(String(b.id || ''), p.endsWith('approve')));
  }
  if (p === '/api/live/owner' && req.method === 'POST') {
    if (!isOwner(req)) throw httpErr(401, 'Only the owner can change the owner wallet.');
    const b = await readBody(req);
    if (!isAddress(String(b.address || ''))) throw httpErr(400, 'That is not an address.');
    if (lc(b.address) === AGENT) throw httpErr(400, 'The owner cannot be the agent wallet itself.');
    setOwner(b.address); shield.log.append('policy', { summary: `Owner wallet set to ${S.short(owner)}` }, Date.now()); persist();
    return send(res, 200, { owner });
  }
  if (p === '/api/site' && req.method === 'GET') return send(res, 200, site);
  if (p.startsWith('/api/admin/')) {
    if (limited(ip, 'admin', 60, 600000)) throw httpErr(429, 'Too many admin requests. Wait a few minutes.');
    adminAuth(req);
    if (p === '/api/admin/check' && req.method === 'POST') return send(res, 200, { ok: true });
    if (p === '/api/admin/site' && req.method === 'POST') return send(res, 200, siteUpdate(await readBody(req)));
    throw httpErr(404, 'Unknown admin call.');
  }
  if (p === '/api/health') return send(res, 200, { ok: true, live: !!account });
  throw httpErr(404, 'No such endpoint.');
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const PUBLIC = /^\/(index\.html|docs\.html|app\.html|admin\.html|rebrand\.js|favicon\.ico|robots\.txt|assets\/[\w./-]+|shield\/[\w.-]+\.(js|css))$/;
function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  if (p === '/docs') p = '/docs.html';
  if (p === '/app' || p === '/app/') p = '/app.html';
  if (p === '/admin' || p === '/admin/') p = '/admin.html';
  if (!PUBLIC.test(p) || p.includes('..')) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
  const file = path.join(WEB_DIR, p);
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
    const ext = path.extname(file);
    res.writeHead(200, {
      'content-type': TYPES[ext] || 'application/octet-stream', 'content-length': st.size,
      'cache-control': /\.(jpg|png|svg)$/.test(ext) ? 'public, max-age=86400' : 'no-cache',
      'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress || '');
  if (url.pathname.startsWith('/api/')) {
    try { await api(req, res, url, ip); }
    catch (e) { const code = e.expose ? e.code : 500; if (!res.headersSent) send(res, code, { error: e.expose ? e.message : 'The engine hit an error. Nothing was sent.' }); if (!e.expose) console.error(e); }
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  serveStatic(req, res, url);
}).listen(PORT, HOST, () => console.log(`Strive on http://${HOST}:${PORT} · live=${!!account} agent=${AGENT || '-'} owner=${owner || '-'}`));
