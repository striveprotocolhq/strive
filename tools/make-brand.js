// Renders brand/avatar.png (GitHub profile picture) and brand/banner.png (README header) from the logo mark.
// Run: node tools/make-brand.js
const { createCanvas, Path2D } = require('@napi-rs/canvas');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'brand');
const MARK = ['M500 333H717L694 403H604L717 519V567H660L483 383Z', 'M508 496H596L576 567H483Z'];
function mark(g, cx, cy, size, color) {
  const s = size / 260; g.save(); g.translate(cx - 130 * s, cy - 130 * s); g.scale(s, s); g.translate(-470, -320);
  g.fillStyle = color; for (const d of MARK) g.fill(new Path2D(d)); g.restore();
}
function glow(g, w, h, x, y, r) {
  const rg = g.createRadialGradient(x, y, 0, x, y, r);
  rg.addColorStop(0, '#7dd3fc'); rg.addColorStop(0.45, '#1d4e6e'); rg.addColorStop(1, '#0a1824');
  g.fillStyle = rg; g.fillRect(0, 0, w, h);
}
// avatar
{ const N = 1024, c = createCanvas(N, N), g = c.getContext('2d');
  glow(g, N, N, N * 0.8, N * 0.85, N * 0.9 * 1.42);
  mark(g, N / 2, N / 2, N * 0.62, '#ffffff');
  fs.writeFileSync(path.join(OUT, 'avatar.png'), c.toBuffer('image/png')); }
// banner
{ const W = 1600, H = 520, c = createCanvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#0b0a09'; g.fillRect(0, 0, W, H);
  const rg = g.createRadialGradient(W * 0.82, H * 1.15, 0, W * 0.82, H * 1.15, W * 0.7);
  rg.addColorStop(0, 'rgba(125,211,252,.55)'); rg.addColorStop(0.4, 'rgba(29,78,110,.45)'); rg.addColorStop(1, 'rgba(10,24,36,0)');
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.035)'; g.lineWidth = 2;
  for (let x = -H; x < W; x += 46) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H * 0.53, 0); g.stroke(); }
  mark(g, 190, H / 2, 190, '#ffffff');
  g.fillStyle = '#f6f1ea'; g.font = '600 92px Arial'; g.fillText('Strive', 330, 250);
  g.fillStyle = '#c9d3dc'; g.font = '400 34px Arial'; g.fillText('The firewall between an AI agent and its wallet.', 334, 312);
  g.fillStyle = '#7dd3fc'; g.font = '500 28px Arial'; g.fillText('striveprotocol.run', 334, 372);
  fs.writeFileSync(path.join(OUT, 'banner.png'), c.toBuffer('image/png')); }
console.log('brand/avatar.png brand/banner.png');
