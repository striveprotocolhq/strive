// Bakes the old-copy erasing, scrims and panel backgrounds from rebrand.js into
// clean copies of the six images (assets/clean/*.jpg), so nothing old flashes on load.
// Run: node tools/bake-clean.js
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const GW = 2576, GH = 1449;

// read PAGE out of rebrand.js without running the page code
let src = fs.readFileSync(path.join(ROOT, 'rebrand.js'), 'utf8');
src = src.replace('Promise.all(Object.keys(PAGE).map(build))', 'globalThis.__PAGE = PAGE; Promise.resolve()');
const sandbox = { window: {}, document: { addEventListener() {} }, globalThis: null, console };
sandbox.globalThis = sandbox;
vm.runInNewContext(src, sandbox);
const PAGE = sandbox.__PAGE;

const SOURCES = { hero: 'assets/hero/bg.jpg', mission: 'assets/2-mission.jpg', capabilities: 'assets/3-capabilities.jpg', product: 'assets/4-product.jpg', membership: 'assets/5-membership.jpg', cta: 'assets/6-cta-footer.jpg' };
const OUTNAME = { hero: '1-hero.jpg', mission: '2-mission.jpg', capabilities: '3-capabilities.jpg', product: '4-product.jpg', membership: '5-membership.jpg', cta: '6-cta-footer.jpg' };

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
function smooth(a, len, r) { const o = new Float32Array(a.length); for (let i = 0; i < len; i++) for (let c = 0; c < 3; c++) { let s = 0, n = 0; for (let j = Math.max(0, i - r); j <= Math.min(len - 1, i + r); j++) { s += a[j * 3 + c]; n++; } o[i * 3 + c] = s / n; } return o; }

// same Coons-patch fill as erasePatch() in rebrand.js, written into the pixels
function erase(P, [gx1, gy1, gx2, gy2, feather = 6]) {
  const [fx, fy] = Array.isArray(feather) ? feather : [feather, feather];
  const x1 = Math.round(gx1 * P.kx), y1 = Math.round(gy1 * P.ky), x2 = Math.round(gx2 * P.kx), y2 = Math.round(gy2 * P.ky);
  const w = x2 - x1, h = y2 - y1, B = 4, d = P.d;
  const px = (x, y, c) => d[(Math.min(P.h - 1, Math.max(0, y)) * P.w + Math.min(P.w - 1, Math.max(0, x))) * 4 + c];
  const band = (len, at) => { const o = new Float32Array(len * 3); for (let i = 0; i < len; i++) for (let c = 0; c < 3; c++) { let s = 0; for (let b = 1; b <= B; b++) s += at(i, b, c); o[i * 3 + c] = s / B; } return smooth(o, len, Math.max(6, Math.round(len * 0.05))); };
  const top = band(w, (i, b, c) => px(x1 + i, y1 - b, c)), bot = band(w, (i, b, c) => px(x1 + i, y2 - 1 + b, c));
  const lef = band(h, (j, b, c) => px(x1 - b, y1 + j, c)), rig = band(h, (j, b, c) => px(x2 - 1 + b, y1 + j, c));
  const g = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]], mid = (a, b) => a.map((v, c) => (v + b[c]) / 2);
  const TL = mid(g(top, 0), g(lef, 0)), TR = mid(g(top, w - 1), g(rig, 0)), BL = mid(g(bot, 0), g(lef, h - 1)), BR = mid(g(bot, w - 1), g(rig, h - 1));
  const out = new Float32Array(w * h * 3);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = (i + .5) / w, v = (j + .5) / h;
    for (let c = 0; c < 3; c++) out[(j * w + i) * 3 + c] = (1 - v) * top[i * 3 + c] + v * bot[i * 3 + c] + (1 - u) * lef[j * 3 + c] + u * rig[j * 3 + c]
      - ((1 - u) * (1 - v) * TL[c] + u * (1 - v) * TR[c] + (1 - u) * v * BL[c] + u * v * BR[c]) + (Math.random() - .5) * 2;
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = Math.min(1, fx ? Math.min(i, w - 1 - i) / (fx * P.kx) : 1) * Math.min(1, fy ? Math.min(j, h - 1 - j) / (fy * P.ky) : 1);
    const o = ((y1 + j) * P.w + x1 + i) * 4;
    for (let c = 0; c < 3; c++) d[o + c] = d[o + c] * (1 - a) + out[(j * w + i) * 3 + c] * a;
  }
}

(async () => {
  fs.mkdirSync(path.join(ROOT, 'assets', 'clean'), { recursive: true });
  for (const id of Object.keys(PAGE).filter(k => k !== 'hero')) { // hero: see tools/bake-hero.js
    const conf = PAGE[id], img = await loadImage(path.join(ROOT, SOURCES[id]));
    const cv = createCanvas(img.width, img.height), g = cv.getContext('2d');
    g.drawImage(img, 0, 0);
    const read = () => { const im = g.getImageData(0, 0, cv.width, cv.height); return { im, d: im.data, w: cv.width, h: cv.height, kx: cv.width / GW, ky: cv.height / GH }; };
    let P = read();
    for (const r of conf.erase || []) erase(P, r);
    // button labels: clear the inside of each pill, keep its edge
    for (const b of conf.buttons || []) { const [x1, y1, x2, y2] = b.box, ix = Math.min(26, (x2 - x1) / 5), iy = Math.min(12, (y2 - y1) / 4); erase(P, [x1 + ix, y1 + iy, x2 - ix, y2 - iy, 3]); }
    g.putImageData(P.im, 0, 0);
    P = read();
    g.save(); g.scale(P.kx, P.ky);
    for (const sc of conf.scrims || []) {
      const c = sample(P, sc.sample), grd = g.createLinearGradient(0, sc.y0, 0, sc.y1);
      grd.addColorStop(0, c.replace('rgb', 'rgba').replace(')', ',0)')); grd.addColorStop(1, c);
      g.fillStyle = grd; g.fillRect(0, sc.y0, GW, GH - sc.y0);
    }
    for (const p of conf.panels || []) {
      const [x1, y1, x2, y2] = p.box, inset = 10, y2c = Math.min(y2, GH);
      const top = sample(P, [x1 + 24, y1 + inset, x2 - 24, y1 + inset + 6], p.light);
      const bot = sample(P, [x1 + 24, y2c - inset - 6, x2 - 24, y2c - inset], p.light);
      const grd = g.createLinearGradient(0, y1, 0, y2); grd.addColorStop(0, top); grd.addColorStop(1, bot);
      g.fillStyle = grd; g.beginPath(); g.roundRect(x1, y1, x2 - x1, y2 - y1, p.r || 0); g.fill();
    }
    g.restore();
    fs.writeFileSync(path.join(ROOT, 'assets', 'clean', OUTNAME[id]), cv.toBuffer('image/jpeg', 92));
    console.log(id, 'erase', (conf.erase || []).length, 'panels', (conf.panels || []).length);
  }
})();
