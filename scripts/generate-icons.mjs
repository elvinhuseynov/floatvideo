#!/usr/bin/env node
// Renders extension icons from assets/icon.svg.
// - 16/32/48 px: full-bleed (legible in the toolbar).
// - 128 px: 96 px artwork with 16 px transparent padding, per the Chrome Web
//   Store image guidelines.
// Also renders the store's small promo tile (440x280).
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = new URL('../', import.meta.url);
const svg = readFileSync(new URL('assets/icon.svg', root));
const iconsDir = fileURLToPath(new URL('public/icons/', root));
const storeDir = fileURLToPath(new URL('store/', root));
mkdirSync(iconsDir, { recursive: true });
mkdirSync(storeDir, { recursive: true });

const render = (size) => sharp(svg, { density: 384 }).resize(size, size).png();

for (const size of [16, 32, 48]) {
  await render(size).toFile(`${iconsDir}${size}.png`);
}
await sharp({
  create: { width: 128, height: 128, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
})
  .composite([{ input: await render(96).toBuffer(), left: 16, top: 16 }])
  .png()
  .toFile(`${iconsDir}128.png`);

// Small promo tile: brand gradient, icon and name. Text is rendered by
// librsvg with a generic font, so no font files are needed.
const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="280">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#1b1530"/><stop offset="1" stop-color="#2d1838"/></linearGradient></defs>
  <rect width="440" height="280" fill="url(#g)"/>
  <text x="220" y="212" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="34" font-weight="700" fill="#ffffff">FloatVideo</text>
  <text x="220" y="244" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="#c9c3e6">Pop out any video. Free, no ads.</text>
</svg>`;
await sharp(Buffer.from(tile))
  .composite([{ input: await render(104).toBuffer(), left: 168, top: 52 }])
  .png()
  .toFile(`${storeDir}promo-small-440x280.png`);

console.log('Icons written to public/icons/, promo tile to store/');
