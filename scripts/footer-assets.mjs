// Footer street: builds the two images the footer loads.
//   public/assets/footer/street.webp  the still street (everything that moves has been left out)
//   public/assets/footer/sheet.webp   the sprite sheet: every pose of every character
// Sources (from Figma, node 210:5143):
//   assets-src/footer/street-clean.png      the street with nothing moving in it
//   assets-src/footer/stall-empty-full.png  the same street with an empty chai stall; only the
//                                           inside of the stall is taken from it
//   assets-src/footer/sprites.png           the sprite sheet
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { mkdir } from 'node:fs/promises';
import { SCENE, SHEET } from '../src/sections/footer/scene.js';

const src = (f) => fileURLToPath(new URL(`../assets-src/footer/${f}`, import.meta.url));
const OUT = new URL('../public/assets/footer/', import.meta.url);
const out = (f) => fileURLToPath(new URL(f, OUT));
await mkdir(OUT, { recursive: true });

// 1. Street: patch the empty stall interior in (feathered so the seam disappears).
const [x, y, w, h, feather] = [903, 423, 252, 107, 5];
const stall = await sharp(src('stall-empty-full.png'))
  .resize(SCENE.w, SCENE.h, { fit: 'fill' })
  .extract({ left: x, top: y, width: w, height: h })
  .ensureAlpha()
  .raw()
  .toBuffer();
for (let j = 0; j < h; j++) {
  for (let i = 0; i < w; i++) {
    const d = Math.min(i, j, w - 1 - i, h - 1 - j);
    if (d < feather) stall[(i + j * w) * 4 + 3] = Math.round((stall[(i + j * w) * 4 + 3] * (d + 0.5)) / feather);
  }
}
const patch = await sharp(stall, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
const street = await sharp(src('street-clean.png'))
  .composite([{ input: patch, left: x, top: y }])
  .webp({ quality: 74, alphaQuality: 80, effort: 6 })
  .toFile(out('street.webp'));
console.log(`footer street: ${street.width}x${street.height} ${(street.size / 1024).toFixed(0)}KB`);

// 2. Sprite sheet, at the size it's drawn on a Retina screen.
const meta = await sharp(src('sprites.png')).metadata();
const sheet = await sharp(src('sprites.png'))
  .resize(Math.round(meta.width * SHEET.q))
  .webp({ quality: 86, alphaQuality: 92, effort: 6 })
  .toFile(out('sheet.webp'));
console.log(`footer sheet: ${sheet.width}x${sheet.height} ${(sheet.size / 1024).toFixed(0)}KB`);
