/* Strive wallet: connect any injected wallet (EIP-6963, with a window.ethereum fallback)
 * on Robinhood Chain. No dependencies; used by the landing page and the app.
 *
 *   <button data-wallet>Connect wallet</button>   any element with data-wallet becomes the wallet button
 *   window.StriveWallet                            { state, open, connect, disconnect, ensureChain, balance, sendTransaction, rpc, on }
 *   window 'strive-wallet' event                   fires with the new state on every change
 *
 * The page never sees a private key: every signature happens in the user's own wallet.
 */
(function () {
  'use strict';
  const CHAIN = {
    id: 4663, hex: '0x1237', name: 'Robinhood Chain',
    rpc: 'https://rpc.mainnet.chain.robinhood.com',
    explorer: 'https://robinhoodchain.blockscout.com',
  };
  const KEY = 'strive.wallet';
  const providers = new Map();           // rdns -> { info, provider }
  const listeners = new Set();
  const state = { address: null, chainId: null, wallet: null, balance: null, connecting: false, error: '' };
  let current = null;                    // the EIP-1193 provider in use

  const short = a => a ? a.slice(0, 6) + '…' + a.slice(-4) : '';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const onChain = () => state.chainId === CHAIN.id;

  /* ---------------------------------------------------------------- public RPC (CORS is open) */
  let rpcId = 0;
  async function rpc(method, params = []) {
    const r = await fetch(CHAIN.rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }) });
    const j = await r.json();
    if (j.error) { const e = new Error(j.error.message || 'RPC error'); e.data = j.error.data; e.code = j.error.code; throw e; }
    return j.result;
  }
  const fmtEth = wei => { const v = Number(BigInt(wei)) / 1e18; return v === 0 ? '0' : v < 0.000001 ? '<0.000001' : v.toFixed(6).replace(/\.?0+$/, ''); };
  async function balance(address = state.address) { return address ? BigInt(await rpc('eth_getBalance', [address, 'latest'])) : null; }

  /* ---------------------------------------------------------------- discovery */
  window.addEventListener('eip6963:announceProvider', e => {
    const d = e.detail; if (!d || !d.info || !d.provider) return;
    providers.set(d.info.rdns || d.info.uuid, d);
    if (modal && modal.open) renderModal();
  });
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  function list() {
    const out = [...providers.values()];
    if (!out.length && window.ethereum) out.push({ info: { rdns: 'injected', name: window.ethereum.isMetaMask ? 'MetaMask' : 'Browser wallet', icon: '' }, provider: window.ethereum });
    return out;
  }

  /* ---------------------------------------------------------------- state */
  function emit() {
    paintButtons();
    if (modal && modal.open) renderModal();
    const s = { ...state };
    listeners.forEach(fn => { try { fn(s); } catch (e) { console.error(e); } });
    window.dispatchEvent(new CustomEvent('strive-wallet', { detail: s }));
  }
  async function refreshBalance() {
    if (!state.address) return;
    try { state.balance = await balance(); } catch { state.balance = null; }
    emit();
  }
  function attach(entry) {
    if (current && current.removeListener) { current.removeListener('accountsChanged', onAccounts); current.removeListener('chainChanged', onChainChanged); }
    current = entry.provider; state.wallet = entry.info.name;
    if (current.on) { current.on('accountsChanged', onAccounts); current.on('chainChanged', onChainChanged); }
  }
  function onAccounts(accs) { if (!accs || !accs.length) return reset(); state.address = accs[0]; refreshBalance(); emit(); }
  function onChainChanged(id) { state.chainId = parseInt(id, 16); emit(); }
  function reset() { state.address = null; state.chainId = null; state.balance = null; state.wallet = null; current = null; localStorage.removeItem(KEY); emit(); }

  async function connect(rdns) {
    const entry = list().find(p => (p.info.rdns || p.info.uuid) === rdns) || list()[0];
    if (!entry) { state.error = 'No wallet found in this browser. Install MetaMask, Rabby or Coinbase Wallet, then reload.'; emit(); return null; }
    state.connecting = true; state.error = ''; emit();
    try {
      attach(entry);
      const accs = await current.request({ method: 'eth_requestAccounts' });
      state.address = accs[0];
      state.chainId = parseInt(await current.request({ method: 'eth_chainId' }), 16);
      localStorage.setItem(KEY, entry.info.rdns || entry.info.uuid);
      refreshBalance();
      return state.address;
    } catch (e) {
      state.error = e && e.code === 4001 ? 'You cancelled the request in your wallet.' : (e && e.message) || 'Could not connect.';
      current = null; state.wallet = null;
      return null;
    } finally { state.connecting = false; emit(); }
  }
  async function disconnect() {
    try { if (current) await current.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] }); } catch { /* not every wallet supports it */ }
    reset();
  }
  async function ensureChain() {
    if (!current) throw new Error('Connect a wallet first.');
    try {
      await current.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: CHAIN.hex }] });
    } catch (e) {
      if (e && (e.code === 4902 || /unrecognized|not added|unknown chain/i.test(e.message || ''))) {
        await current.request({ method: 'wallet_addEthereumChain', params: [{ chainId: CHAIN.hex, chainName: CHAIN.name, rpcUrls: [CHAIN.rpc], nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, blockExplorerUrls: [CHAIN.explorer] }] });
      } else throw e;
    }
    state.chainId = parseInt(await current.request({ method: 'eth_chainId' }), 16);
    emit();
    return onChain();
  }
  async function sendTransaction(tx) {
    if (!current || !state.address) throw new Error('Connect a wallet first.');
    if (!onChain()) await ensureChain();
    if (!onChain()) throw new Error('Switch your wallet to Robinhood Chain first.');
    const hash = await current.request({ method: 'eth_sendTransaction', params: [{ from: state.address, ...tx }] });
    setTimeout(refreshBalance, 4000);
    return hash;
  }
  // reconnect silently (no prompt) if this browser connected before
  setTimeout(async () => {
    const rdns = localStorage.getItem(KEY); if (!rdns) return;
    const entry = list().find(p => (p.info.rdns || p.info.uuid) === rdns); if (!entry) return;
    try {
      const accs = await entry.provider.request({ method: 'eth_accounts' });
      if (!accs || !accs.length) return localStorage.removeItem(KEY);
      attach(entry); state.address = accs[0];
      state.chainId = parseInt(await current.request({ method: 'eth_chainId' }), 16);
      emit(); refreshBalance();
    } catch { /* ignore */ }
  }, 350);

  /* ---------------------------------------------------------------- UI */
  const css = `
  .sw-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; font: inherit; white-space: nowrap; }
  .sw-dot { width: 7px; height: 7px; border-radius: 50%; background: #22c55e; flex: none; }
  .sw-dot.warn { background: #f2a531; }
  dialog.sw-modal { margin: auto; padding: 0; border: 1px solid #2b2f37; border-radius: 18px; background: #121418; color: #eef0f4; width: min(400px, calc(100vw - 32px)); box-shadow: 0 30px 80px rgba(0,0,0,.6); font: 14px/1.5 Inter, system-ui, sans-serif; }
  dialog.sw-modal::backdrop { background: rgba(4,5,7,.7); backdrop-filter: blur(4px); }
  .sw-in { padding: 20px; }
  .sw-h { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
  .sw-h b { font-size: 17px; font-weight: 600; }
  .sw-x { width: 30px; height: 30px; border: 0; border-radius: 8px; background: #1a1d23; color: #aab0ba; font-size: 18px; cursor: pointer; }
  .sw-x:hover { color: #fff; }
  .sw-sub { margin: 0 0 16px; color: #9aa0aa; font-size: 13px; }
  .sw-list { display: grid; gap: 8px; }
  .sw-w { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border: 1px solid #23262d; border-radius: 12px; background: #0d0f12; color: #eef0f4; font: inherit; text-align: left; cursor: pointer; transition: background .15s, border-color .15s; }
  .sw-w:hover { background: #1a1d23; border-color: #3a3f48; }
  .sw-w img, .sw-w .sw-ph { width: 32px; height: 32px; border-radius: 8px; flex: none; }
  .sw-ph { display: grid; place-items: center; background: #23262d; color: #c9ced6; font-weight: 600; }
  .sw-w small { display: block; color: #8a909b; font-size: 12px; }
  .sw-empty { padding: 16px; border: 1px dashed #2b2f37; border-radius: 12px; color: #aab0ba; font-size: 13px; }
  .sw-empty a { color: #eef0f4; }
  .sw-err { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: rgba(239,68,68,.1); color: #fca5a5; font-size: 13px; }
  .sw-acct { padding: 14px; border: 1px solid #23262d; border-radius: 12px; background: #0d0f12; }
  .sw-acct code { display: block; font: 12px/1.5 "JetBrains Mono", ui-monospace, monospace; color: #eef0f4; word-break: break-all; }
  .sw-row { display: flex; justify-content: space-between; gap: 10px; margin-top: 10px; font-size: 13px; color: #9aa0aa; }
  .sw-row b { color: #eef0f4; font-weight: 500; font-variant-numeric: tabular-nums; }
  .sw-acts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 14px; }
  .sw-a { height: 38px; border: 1px solid #2b2f37; border-radius: 10px; background: #1a1d23; color: #eef0f4; font: inherit; font-size: 13px; cursor: pointer; text-decoration: none; display: grid; place-items: center; }
  .sw-a:hover { background: #23262d; }
  .sw-a.p { grid-column: 1 / -1; border: 0; background: linear-gradient(180deg, #f1f2f4, #b9bdc2); color: #111317; font-weight: 500; }
  .sw-a.d { color: #fca5a5; }
  .sw-note { margin: 14px 0 0; font-size: 12px; color: #79808b; }`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);

  let modal = null;
  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement('dialog');
    modal.className = 'sw-modal';
    modal.setAttribute('aria-label', 'Wallet');
    modal.addEventListener('click', e => {
      if (e.target === modal) return modal.close();
      const t = e.target.closest('[data-sw]'); if (!t) return;
      const act = t.dataset.sw;
      if (act === 'close') modal.close();
      else if (act === 'pick') connect(t.dataset.rdns);
      else if (act === 'switch') ensureChain().catch(err => { state.error = err.code === 4001 ? 'You cancelled the switch.' : err.message; emit(); });
      else if (act === 'copy') { navigator.clipboard && navigator.clipboard.writeText(state.address); t.textContent = 'Copied'; setTimeout(() => { t.textContent = 'Copy address'; }, 1200); }
      else if (act === 'out') disconnect().then(() => modal.close());
    });
    document.body.appendChild(modal);
    return modal;
  }
  function renderModal() {
    const m = ensureModal();
    if (state.address) {
      m.innerHTML = `<div class="sw-in">
        <div class="sw-h"><b>${esc(state.wallet || 'Wallet')}</b><button class="sw-x" data-sw="close" aria-label="Close">×</button></div>
        <p class="sw-sub">Connected to Strive. Every signature happens in your wallet.</p>
        <div class="sw-acct"><code>${esc(state.address)}</code>
          <div class="sw-row"><span>Network</span><b>${onChain() ? 'Robinhood Chain' : `<span style="color:#f2a531">Chain ${state.chainId} (not Robinhood Chain)</span>`}</b></div>
          <div class="sw-row"><span>Balance</span><b>${state.balance == null ? '…' : fmtEth(state.balance) + ' ETH'}</b></div></div>
        <div class="sw-acts">
          ${onChain() ? '' : '<button class="sw-a p" data-sw="switch">Switch to Robinhood Chain</button>'}
          <button class="sw-a" data-sw="copy">Copy address</button>
          <a class="sw-a" href="${CHAIN.explorer}/address/${esc(state.address)}" target="_blank" rel="noopener">Blockscout ↗</a>
          ${/\/app/.test(location.pathname) ? '' : '<a class="sw-a p" href="app#mainnet">Open the app</a>'}
          <button class="sw-a d" data-sw="out" style="grid-column:1/-1">Disconnect</button>
        </div>
        ${state.error ? `<div class="sw-err">${esc(state.error)}</div>` : ''}</div>`;
    } else {
      const ws = list();
      m.innerHTML = `<div class="sw-in">
        <div class="sw-h"><b>Connect a wallet</b><button class="sw-x" data-sw="close" aria-label="Close">×</button></div>
        <p class="sw-sub">Use Strive with your own wallet on Robinhood Chain. Strive never sees your keys.</p>
        <div class="sw-list">${ws.length ? ws.map(w => `<button class="sw-w" data-sw="pick" data-rdns="${esc(w.info.rdns || w.info.uuid)}" ${state.connecting ? 'disabled' : ''}>
            ${w.info.icon ? `<img src="${esc(w.info.icon)}" alt="">` : `<span class="sw-ph">${esc((w.info.name || 'W')[0])}</span>`}
            <span>${esc(w.info.name)}<small>${state.connecting ? 'Confirm in your wallet…' : 'Installed'}</small></span></button>`).join('')
          : '<div class="sw-empty">No wallet found in this browser. Install <a href="https://metamask.io/download/" target="_blank" rel="noopener">MetaMask</a>, <a href="https://rabby.io" target="_blank" rel="noopener">Rabby</a> or <a href="https://www.coinbase.com/wallet" target="_blank" rel="noopener">Coinbase Wallet</a>, then reload this page.</div>'}</div>
        ${state.error ? `<div class="sw-err">${esc(state.error)}</div>` : ''}
        <p class="sw-note">Connecting only shares your address. Nothing is sent until you sign it in your wallet.</p></div>`;
    }
  }
  function open() { state.error = ''; renderModal(); const m = ensureModal(); if (!m.open) m.showModal(); window.dispatchEvent(new Event('eip6963:requestProvider')); }

  function paintButtons() {
    document.querySelectorAll('[data-wallet]').forEach(el => {
      const label = el.querySelector('[data-wallet-label]') || el;
      if (state.address) {
        label.innerHTML = `<span class="sw-dot${onChain() ? '' : ' warn'}" aria-hidden="true"></span>${esc(short(state.address))}`;
        el.setAttribute('aria-label', `Wallet ${state.address}${onChain() ? '' : ', wrong network'}`);
      } else {
        label.textContent = el.dataset.walletText || 'Connect wallet';
        el.setAttribute('aria-label', 'Connect wallet');
      }
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-wallet]');
    if (b) { e.preventDefault(); open(); }
  });
  new MutationObserver(() => { if (document.querySelector('[data-wallet]:not([data-sw-painted])')) { document.querySelectorAll('[data-wallet]').forEach(el => el.setAttribute('data-sw-painted', '')); paintButtons(); } })
    .observe(document.documentElement, { childList: true, subtree: true });

  window.StriveWallet = {
    CHAIN, get state() { return { ...state }; }, open, connect, disconnect, ensureChain, sendTransaction, balance, rpc, fmtEth, short,
    refresh: refreshBalance, on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
})();
