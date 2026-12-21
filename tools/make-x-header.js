// Minimal X header, 1500 x 500, set in Inter (the closest open font to Apple's SF Pro).
// Run: node tools/make-x-header.js [path/to/InterVariable.ttf]
const { createCanvas, GlobalFonts, Path2D } = require('@napi-rs/canvas');
const fs = require('fs'), path = require('path');
const font = process.argv[2];
if (font) GlobalFonts.registerFromPath(font, 'Inter');
const FAMILY = font ? 'Inter' : '"Segoe UI", Arial, sans-serif';
const MARK = ['M500 333H717L694 403H604L717 519V567H660L483 383Z', 'M508 496H596L576 567H483Z'];

const W = 1500, H = 500, c = createCanvas(W, H), g = c.getContext('2d');
g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
// one quiet light, far away
const rg = g.createRadialGradient(W / 2, H * 1.6, 0, W / 2, H * 1.6, W * 0.62);
rg.addColorStop(0, 'rgba(125,211,252,.16)'); rg.addColorStop(1, 'rgba(125,211,252,0)');
g.fillStyle = rg; g.fillRect(0, 0, W, H);

g.textAlign = 'center'; g.textBaseline = 'alphabetic';
// small mark above the headline
{ const s = 34 / 260; g.save(); g.translate(W / 2 - 17, 128); g.scale(s, s); g.translate(-470, -320); g.fillStyle = '#fff'; for (const d of MARK) g.fill(new Path2D(d)); g.restore(); }
g.letterSpacing = '-2.2px';
g.font = `600 62px ${FAMILY}`; g.fillStyle = '#f5f5f7'; g.fillText('Your agent can pay.', W / 2, 248);
g.fillStyle = '#86868b'; g.fillText('It can’t be robbed.', W / 2, 322);
g.letterSpacing = '0px';
g.font = `400 21px ${FAMILY}`; g.fillStyle = '#6e6e73'; g.fillText('striveprotocol.run', W / 2, 392);

fs.writeFileSync(path.join(__dirname, '..', 'brand', 'x-header.png'), c.toBuffer('image/png'));
console.log('brand/x-header.png');
