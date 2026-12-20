// Builds assets/clean/1-hero.jpg from the clean city photo (assets/hero/bg-city.jpg):
// no patches, only a dark grade so the headline reads and the bottom meets the next section.
// Run: node tools/bake-hero.js
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
(async () => {
  const img = await loadImage(path.join(ROOT, 'assets/hero/bg-city.jpg'));
  const W = 2688, H = 1512, cv = createCanvas(W, H), g = cv.getContext('2d');
  // cover-fit, anchored a little low so the skyline sits behind the phone and card
  const s = Math.max(W / img.width, H / img.height), dw = img.width * s, dh = img.height * s;
  g.drawImage(img, (W - dw) / 2, (H - dh) * 0.6, dw, dh);
  // overall grade: cooler, darker
  g.fillStyle = 'rgba(6,8,12,0.38)'; g.fillRect(0, 0, W, H);
  // headline band and nav: darker at the top
  let gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0.00, 'rgba(5,6,9,0.62)');
  gr.addColorStop(0.18, 'rgba(5,6,9,0.42)');
  gr.addColorStop(0.42, 'rgba(5,6,9,0.30)');
  gr.addColorStop(0.60, 'rgba(10,10,10,0.45)');
  gr.addColorStop(0.74, 'rgba(12,11,10,0.86)');
  gr.addColorStop(0.82, 'rgba(13,12,11,1)');
  gr.addColorStop(1.00, 'rgba(13,12,11,1)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // soft vignette at the sides
  for (const [x0, x1] of [[0, 0.16], [1, 0.84]]) {
    const v = g.createLinearGradient(x0 * W, 0, x1 * W, 0);
    v.addColorStop(0, 'rgba(5,6,9,0.45)'); v.addColorStop(1, 'rgba(5,6,9,0)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
  }
  // hairlines under the nav and above the "works with" strip (same places as the original)
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.fillRect(0, Math.round(136 * H / 1449), W, 2);
  g.fillRect(0, Math.round(1341 * H / 1449), W, 2);
  fs.writeFileSync(path.join(ROOT, 'assets/clean/1-hero.jpg'), cv.toBuffer('image/jpeg', 90));
  console.log('baked', W + 'x' + H);
})();
