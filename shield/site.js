/* Strive: the contract-address bar in the hero.
 * Reads /api/site (set from /admin) and draws one bar above the headline, inside the
 * 2576 x 1449 hero stage that rebrand.js builds, so it scales with the rest of the hero.
 * Before launch it says where the CA will appear; after launch it shows the CA with Copy, Buy and Chart.
 */
(function () {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const short = a => a.length > 20 ? a.slice(0, 8) + '…' + a.slice(-6) : a;
  const ext = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
  const copyIc = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';

  const css = `
  .ca-bar { position: absolute; left: 1288px; top: 156px; transform: translateX(-50%); display: flex; align-items: center; gap: 16px; height: 68px; padding: 0 11px 0 26px;
    border-radius: 999px; background: rgba(10,10,10,.72); box-shadow: inset 0 0 0 1px rgba(255,255,255,.16), 0 10px 30px rgba(0,0,0,.3); color: #ece6dd;
    font: 500 24px/1 "Inter", system-ui, sans-serif; white-space: nowrap; pointer-events: auto; opacity: 0; transition: opacity .25s ease-out; }
  .ca-bar.in { opacity: 1; }
  .ca-dot { width: 10px; height: 10px; border-radius: 50%; background: #e9b24c; flex: none; }
  .ca-bar.live .ca-dot { background: #4fd18b; }
  .ca-tk { font-weight: 600; color: #fff; }
  .ca-sep { width: 1px; height: 28px; background: rgba(255,255,255,.18); }
  .ca-lbl { color: #9b958d; }
  .ca-addr { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 23px; font-weight: 400; color: #fff; }
  .ca-btn { display: inline-flex; align-items: center; gap: 8px; height: 48px; padding: 0 19px; border: 0; border-radius: 999px; cursor: pointer; text-decoration: none;
    font: 500 21px/1 "Inter", system-ui, sans-serif; color: #f4f1ec; background: rgba(255,255,255,.07); transition: background-color .15s ease-out, transform .15s ease-out; }
  .ca-btn:hover { background: rgba(255,255,255,.13); }
  .ca-btn:active { transform: scale(.97); }
  .ca-btn:focus-visible { outline: 2px solid #c4a68e; outline-offset: 2px; }
  .ca-btn.solid { background: #f4efe7; color: #111; }
  .ca-btn.solid:hover { background: #fff; }
  .ca-soon { padding-right: 12px; }
  @media (prefers-reduced-motion: reduce) { .ca-bar { transition: none; } }`;

  let bar, last = '';
  function render(s) {
    const key = JSON.stringify(s); if (key === last) return; last = key;
    if (!s || !s.showBar) { bar.classList.remove('in'); bar.hidden = true; return; }
    bar.hidden = false;
    const live = !!s.ca;
    bar.classList.toggle('live', live);
    if (live) {
      bar.setAttribute('aria-label', `${s.ticker} contract address`);
      bar.innerHTML = `<span class="ca-dot" aria-hidden="true"></span><span class="ca-tk">${esc(s.ticker)}</span>${s.chain ? `<span class="ca-lbl">on ${esc(s.chain)}</span>` : ''}<span class="ca-sep" aria-hidden="true"></span>`
        + `<span class="ca-lbl">CA</span><span class="ca-addr" title="${esc(s.ca)}">${esc(short(s.ca))}</span>`
        + `<button type="button" class="ca-btn" data-ca-copy aria-label="Copy the contract address">${copyIc}<span>Copy</span></button>`
        + (s.buyUrl ? `<a class="ca-btn solid" href="${esc(s.buyUrl)}" target="_blank" rel="noopener">Buy ${ext}</a>` : '')
        + (s.chartUrl ? `<a class="ca-btn" href="${esc(s.chartUrl)}" target="_blank" rel="noopener">Chart ${ext}</a>` : '');
    } else {
      bar.setAttribute('aria-label', `${s.ticker} launch`);
      bar.innerHTML = `<span class="ca-dot" aria-hidden="true"></span><span class="ca-tk">${esc(s.ticker)}</span><span class="ca-sep" aria-hidden="true"></span>`
        + `<span class="ca-lbl ca-soon">${s.launch ? 'Launching ' + esc(s.launch) + ' · ' : ''}The contract address is posted here and on <a class="ca-x" href="https://x.com/Striveprotocol" target="_blank" rel="noopener" style="color:#ece6dd">@Striveprotocol</a></span>`;
    }
    requestAnimationFrame(() => bar.classList.add('in'));
  }
  async function load() {
    try { const r = await fetch('/api/site', { cache: 'no-store' }); if (r.ok) render(await r.json()); } catch { /* keep what is shown */ }
  }
  function mount(stage) {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    bar = document.createElement('div'); bar.className = 'ca-bar'; bar.setAttribute('role', 'group'); bar.hidden = true;
    stage.appendChild(bar);
    bar.addEventListener('click', async e => {
      const b = e.target.closest('[data-ca-copy]'); if (!b) return;
      const ca = JSON.parse(last).ca, t = b.querySelector('span');
      try { await navigator.clipboard.writeText(ca); t.textContent = 'Copied'; } catch { t.textContent = 'Select it'; }
      setTimeout(() => { t.textContent = 'Copy'; }, 1500);
    });
    load(); setInterval(load, 60000);   // the CA shows up within a minute of being set, no reload needed
  }
  const find = () => document.querySelector('#hero .rw-stage');
  const now = find();
  if (now) mount(now);
  else { const mo = new MutationObserver(() => { const s = find(); if (s) { mo.disconnect(); mount(s); } }); mo.observe(document.getElementById('hero') || document.body, { childList: true, subtree: true }); }
})();
