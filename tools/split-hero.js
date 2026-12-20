// Splits assets/1-hero.jpg into layers: background plate, metal card, phone frame.
// All coordinates are in the 2576 x 1449 design grid used by rebrand.js.
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const fs = require('fs'), path = require('path');
const ROOT = process.argv[2];
const OUT = path.join(ROOT, 'assets', 'hero');
fs.mkdirSync(OUT, { recursive: true });

const CARD = [[839, 959], [1276, 896], [1341, 1172], [914, 1247]];      // outer corners, rounded r=20
const PHONE = [[1395, 790], [1756, 839], [1600, 1375], [1225, 1375]];   // outer frame, rounded r=46 (bottom is off-image)
const SCREEN = [[1414, 801], [1733, 838], [1527, 1504], [1208, 1467]];  // glass, matches the HTML screen quad
const CARD_TEXT = [[1160, 922, 1282, 1004], [1208, 1112, 1322, 1168], [898, 1168, 1004, 1228], [996, 1148, 1104, 1210]];

function roundedPath(g, pts, r, k) {
  const P = pts.map(([x, y]) => [x * k, y * k]), n = P.length;
  g.beginPath();
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(P[n - 1], P[0]);
  g.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; g.arcTo(a[0], a[1], b[0], b[1], r * k); }
  g.closePath();
}

// Coons-patch fill of a rectangle from its border, as in rebrand.js
function erase(d, W, H, [gx1, gy1, gx2, gy2], k) {
  const x1 = Math.round(gx1 * k), y1 = Math.round(gy1 * k), x2 = Math.round(gx2 * k), y2 = Math.round(gy2 * k);
  const w = x2 - x1, h = y2 - y1, B = 4;
  const px = (x, y, c) => d[(Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4 + c];
  const smooth = (a, len, r) => { const o = new Float32Array(a.length); for (let i = 0; i < len; i++) for (let c = 0; c < 3; c++) { let s = 0, n = 0; for (let j = Math.max(0, i - r); j <= Math.min(len - 1, i + r); j++) { s += a[j * 3 + c]; n++; } o[i * 3 + c] = s / n; } return o; };
  const band = (len, at) => { const o = new Float32Array(len * 3); for (let i = 0; i < len; i++) for (let c = 0; c < 3; c++) { let s = 0; for (let b = 1; b <= B; b++) s += at(i, b, c); o[i * 3 + c] = s / B; } return smooth(o, len, Math.max(6, Math.round(len * 0.05))); };
  const top = band(w, (i, b, c) => px(x1 + i, y1 - b, c)), bot = band(w, (i, b, c) => px(x1 + i, y2 - 1 + b, c));
  const lef = band(h, (j, b, c) => px(x1 - b, y1 + j, c)), rig = band(h, (j, b, c) => px(x2 - 1 + b, y1 + j, c));
  const g = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]], mid = (a, b) => a.map((v, c) => (v + b[c]) / 2);
  const TL = mid(g(top, 0), g(lef, 0)), TR = mid(g(top, w - 1), g(rig, 0)), BL = mid(g(bot, 0), g(lef, h - 1)), BR = mid(g(bot, w - 1), g(rig, h - 1));
  const F = 6; // feather, px
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = (i + .5) / w, v = (j + .5) / h, o = ((y1 + j) * W + x1 + i) * 4;
    const a = Math.min(1, Math.min(i, w - 1 - i, j, h - 1 - j) / F);
    for (let c = 0; c < 3; c++) {
      const val = (1 - v) * top[i * 3 + c] + v * bot[i * 3 + c] + (1 - u) * lef[j * 3 + c] + u * rig[j * 3 + c]
        - ((1 - u) * (1 - v) * TL[c] + u * (1 - v) * TR[c] + (1 - u) * v * BL[c] + u * v * BR[c]) + (Math.random() - .5) * 2;
      d[o + c] = d[o + c] * (1 - a) + val * a;
    }
  }
}

function bbox(pts, pad, k, W, H) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x1 = Math.max(0, Math.floor((Math.min(...xs) - pad) * k)), y1 = Math.max(0, Math.floor((Math.min(...ys) - pad) * k));
  const x2 = Math.min(W, Math.ceil((Math.max(...xs) + pad) * k)), y2 = Math.min(H, Math.ceil((Math.max(...ys) + pad) * k));
  return { x1, y1, w: x2 - x1, h: y2 - y1, k };
}
const design = (b) => ({ x: +(b.x1 / b.k).toFixed(1), y: +(b.y1 / b.k).toFixed(1), w: +(b.w / b.k).toFixed(1), h: +(b.h / b.k).toFixed(1) });

(async () => {
  const img = await loadImage(path.join(ROOT, 'assets', '1-hero.jpg'));
  const W = img.width, H = img.height, k = W / 2576;
  const base = createCanvas(W, H), bg = base.getContext('2d');
  bg.drawImage(img, 0, 0);
  const layout = {};

  // ---- card: clean the printed text, then cut out its outline
  {
    const c = createCanvas(W, H), g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const id = g.getImageData(0, 0, W, H);
    for (const r of CARD_TEXT) erase(id.data, W, H, r, k);
    g.putImageData(id, 0, 0);
    const b = bbox(CARD, 2, k, W, H);
    const out = createCanvas(b.w, b.h), o = out.getContext('2d');
    o.translate(-b.x1, -b.y1);
    roundedPath(o, CARD, 20, k); o.clip();
    o.drawImage(c, 0, 0);
    o.globalCompositeOperation = 'destination-out'; o.lineWidth = 3 * k; roundedPath(o, CARD, 20, k); o.stroke();
    fs.writeFileSync(path.join(OUT, 'card.png'), out.toBuffer('image/png'));
    layout.card = design(b);
  }

  // ---- phone frame: outline minus glass minus the card in front of it
  {
    const b = bbox(PHONE, 2, k, W, H);
    const out = createCanvas(b.w, b.h), o = out.getContext('2d');
    o.translate(-b.x1, -b.y1);
    o.beginPath(); o.rect(0, 0, W, 1342 * k); o.clip();
    roundedPath(o, PHONE, 46, k); o.clip();
    o.drawImage(img, 0, 0);
    o.globalCompositeOperation = 'destination-out';
    roundedPath(o, SCREEN, 44, k); o.fill();
    roundedPath(o, CARD, 20, k); o.fill(); o.lineWidth = 8 * k; o.stroke();
    fs.writeFileSync(path.join(OUT, 'phone.png'), out.toBuffer('image/png'));
    layout.phone = design(b);
  }

  // ---- background: fill the card and phone with skyline cloned from the same rows
  {
    const clone = createCanvas(W, H), cg = clone.getContext('2d');
    const split = 1300 * k;
    cg.save(); cg.beginPath(); cg.rect(0, 0, split, H); cg.clip(); cg.drawImage(img, 760 * k, 0); cg.restore();
    cg.save(); cg.beginPath(); cg.rect(split, 0, W - split, H); cg.clip(); cg.drawImage(img, -800 * k, 0); cg.restore();
    // soften the clone so repeated windows read as distant haze
    const soft = createCanvas(W, H), sg = soft.getContext('2d');
    sg.filter = 'blur(3px)'; sg.drawImage(clone, 0, 0); sg.filter = 'none';
    // feathered mask of card + phone
    const mask = createCanvas(W, H), mg = mask.getContext('2d');
    mg.fillStyle = '#fff'; mg.strokeStyle = '#fff'; mg.lineWidth = 64 * k;
    for (const [pts, r] of [[CARD, 20], [PHONE, 46]]) { roundedPath(mg, pts, r, k); mg.fill(); mg.stroke(); }
    const fm = createCanvas(W, H), fg = fm.getContext('2d');
    fg.filter = 'blur(7px)'; fg.drawImage(mask, 0, 0); fg.filter = 'none';
    // keep the "Featured in" bar untouched
    fg.globalCompositeOperation = 'destination-out'; fg.fillRect(0, 1342 * k, W, H);
    sg.globalCompositeOperation = 'destination-in'; sg.drawImage(fm, 0, 0);
    bg.drawImage(soft, 0, 0);
    fs.writeFileSync(path.join(OUT, 'bg.jpg'), base.toBuffer('image/jpeg', 92));
  }

  layout.screen = SCREEN;
  fs.writeFileSync(path.join(OUT, 'layout.json'), JSON.stringify(layout, null, 2));
  console.log(JSON.stringify(layout));
})();
