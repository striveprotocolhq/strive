// Renders the share and social images from the logo mark:
//   brand/social-preview.png  1280 x 640   GitHub social preview (link cards)
//   brand/x-header.png        1500 x 500   X (Twitter) header
//   brand/x-avatar.png         400 x 400   X profile picture
// Run: node tools/make-social.js
const { createCanvas, Path2D } = require('@napi-rs/canvas');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'brand');
const MARK = ['M500 333H717L694 403H604L717 519V567H660L483 383Z', 'M508 496H596L576 567H483Z'];
const SANS = '"Segoe UI", Arial, sans-serif';
const CREAM = '#f6f1ea', MUTED = '#aeb7c0', SKY = '#7dd3fc';

function mark(g, cx, cy, size, color) {
  const s = size / 260; g.save(); g.translate(cx - 130 * s, cy - 130 * s); g.scale(s, s); g.translate(-470, -320);
  g.fillStyle = color; for (const d of MARK) g.fill(new Path2D(d)); g.restore();
}
function backdrop(g, W, H, gx, gy, gr) {
  g.fillStyle = '#08090b'; g.fillRect(0, 0, W, H);
  const rg = g.createRadialGradient(gx, gy, 0, gx, gy, gr);
  rg.addColorStop(0, 'rgba(125,211,252,.50)'); rg.addColorStop(0.42, 'rgba(29,78,110,.42)'); rg.addColorStop(1, 'rgba(10,24,36,0)');
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.035)'; g.lineWidth = 2;
  for (let x = -H; x < W + H; x += 46) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H * 0.53, 0); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, H - 1, W, 1);
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// verdict chips: Allow · Needs approval · Block
function chips(g, x, y, size) {
  const items = [['Allow', '#22c55e', 'rgba(34,197,94,.12)'], ['Needs approval', '#f2a531', 'rgba(242,165,49,.12)'], ['Block', '#ef4444', 'rgba(239,68,68,.12)']];
  g.font = `500 ${size}px ${SANS}`; g.textBaseline = 'middle';
  const h = size * 1.9, pad = size * 0.8, dot = size * 0.32;
  for (const [t, c, bg] of items) {
    const w = pad * 2 + dot * 2 + size * 0.5 + g.measureText(t).width;
    roundRect(g, x, y, w, h, h / 2); g.fillStyle = bg; g.fill(); g.strokeStyle = c + '66'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = c; g.beginPath(); g.arc(x + pad + dot, y + h / 2, dot, 0, Math.PI * 2); g.fill();
    g.fillStyle = c; g.fillText(t, x + pad + dot * 2 + size * 0.5, y + h / 2 + 1);
    x += w + size * 0.6;
  }
  g.textBaseline = 'alphabetic';
}
const save = (c, name) => fs.writeFileSync(path.join(OUT, name), c.toBuffer('image/png'));

/* GitHub social preview: 1280 x 640, keep 40px clear on every side */
{ const W = 1280, H = 640, c = createCanvas(W, H), g = c.getContext('2d');
  backdrop(g, W, H, W * 0.86, H * 1.1, W * 0.75);
  mark(g, 112, 112, 72, '#ffffff');
  g.fillStyle = CREAM; g.font = `600 40px ${SANS}`; g.fillText('Strive', 162, 126);
  g.fillStyle = CREAM; g.font = `600 76px ${SANS}`;
  g.fillText('Your agent can pay.', 80, 292); g.fillText('It can’t be robbed.', 80, 378);
  g.fillStyle = MUTED; g.font = `400 28px ${SANS}`;
  g.fillText('The firewall between an AI agent and its wallet. Every transaction', 82, 446);
  g.fillText('is scanned, traced, simulated and checked before it is signed.', 82, 484);
  chips(g, 82, 528, 22);
  g.fillStyle = SKY; g.font = `500 24px ${SANS}`; g.textAlign = 'right'; g.fillText('striveprotocol.run', W - 80, 571); g.textAlign = 'left';
  save(c, 'social-preview.png'); }

/* X header: 1500 x 500. The profile photo covers the bottom-left, and phones crop
   the top and bottom, so the message sits centre-right inside the middle band. */
{ const W = 1500, H = 500, c = createCanvas(W, H), g = c.getContext('2d');
  backdrop(g, W, H, W * 0.18, H * 1.05, W * 0.55);
  mark(g, 1290, 250, 300, 'rgba(255,255,255,.06)');
  const x = 560;
  g.fillStyle = CREAM; g.font = `600 64px ${SANS}`;
  g.fillText('Your agent can pay.', x, 205); g.fillText('It can’t be robbed.', x, 280);
  g.fillStyle = MUTED; g.font = `400 25px ${SANS}`;
  g.fillText('The firewall between an AI agent and its wallet.', x + 2, 330);
  chips(g, x + 2, 358, 19);
  g.fillStyle = SKY; g.font = `500 22px ${SANS}`; g.fillText('striveprotocol.run', x + 2, 448);
  save(c, 'x-header.png'); }

/* X profile picture: 400 x 400, same art as the GitHub avatar */
{ const N = 400, c = createCanvas(N, N), g = c.getContext('2d');
  const rg = g.createRadialGradient(N * 0.8, N * 0.85, 0, N * 0.8, N * 0.85, N * 1.28);
  rg.addColorStop(0, SKY); rg.addColorStop(0.45, '#1d4e6e'); rg.addColorStop(1, '#0a1824');
  g.fillStyle = rg; g.fillRect(0, 0, N, N);
  mark(g, N / 2, N / 2, N * 0.56, '#ffffff');
  save(c, 'x-avatar.png'); }

console.log('brand/social-preview.png brand/x-header.png brand/x-avatar.png');
