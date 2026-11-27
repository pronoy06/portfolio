// Final Design (Figma page "final designs", 237:6247) assets → public/assets.
// Raw exports live in assets-src/fd/ and assets-src/fonts/. Run with `npm run assets`.
import sharp from 'sharp';
import { optimize } from 'svgo';
import subsetFont from 'subset-font';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';

const SRC = new URL('../assets-src/fd/', import.meta.url);
const FONTS = new URL('../assets-src/fonts/', import.meta.url);
const OUT = new URL('../public/assets/fd/', import.meta.url);
const FONT_OUT = new URL('../public/assets/fonts/', import.meta.url);
await mkdir(OUT, { recursive: true });
await mkdir(new URL('people/', OUT), { recursive: true });
await mkdir(new URL('avatar/', OUT), { recursive: true });
const p = (u) => fileURLToPath(u);

/* ---------- Plain images (width ≈ 2× the size they show at) ---------- */
const images = {
  'avatar-letter': ['avatar/body', 300, 84],
  'stamp-open-green@3x': ['stamp-open-green', 240, 88],
  'loader/mountains@2x': ['loader-mountains', 2088, 86],
  'avatar-shashwat': ['people/shashwat', 200, 82],
  'avatar-sahil': ['people/sahil', 200, 82],
  'avatar-himanshu': ['people/himanshu', 200, 82],
};
for (const [src, [name, w, q]] of Object.entries(images)) {
  const info = await sharp(await readFile(new URL(`${src}.png`, SRC)))
    .resize({ width: w, withoutEnlargement: true })
    .webp({ quality: q, effort: 6, alphaQuality: 90 })
    .toFile(p(new URL(`${name}.webp`, OUT)));
  console.log(`fd/${name}: ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)}KB`);
}

/* ---------- Doodles: single-colour ink exported on a flat background ----------
 * Alpha comes from how far each pixel is from the background colour, and the
 * colour becomes the ink's, so the anti-aliased edges stay soft. */
for (const [src, name] of [
  ['doodle-burst@2x', 'doodle-burst'],
  ['doodle-zigzag@2x', 'doodle-zigzag'],
  ['doodle-lines@2x', 'doodle-lines'],
]) {
  const { data, info } = await sharp(await readFile(new URL(`${src}.png`, SRC))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bg = [data[0], data[1], data[2]];
  const dist = (i) => Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]);
  // the ink is the pixel furthest from the background
  let ink = 0, far = 0;
  for (let i = 0; i < data.length; i += 4) if (dist(i) > far) (far = dist(i)), (ink = i);
  // The zigzag was exported on Figma's dark canvas, where the halo is lighter than the ink;
  // its maroon ink is picked out by redness instead.
  const dark = bg[0] + bg[1] + bg[2] < 200;
  const col = dark ? [65, 15, 27] : [data[ink], data[ink + 1], data[ink + 2]];
  for (let i = 0; i < data.length; i += 4) {
    const a = dark
      ? Math.min(1, Math.max(0, (data[i] - data[i + 1] - 12) / 55))
      : Math.min(1, dist(i) / (far * 0.85));
    data[i] = col[0];
    data[i + 1] = col[1];
    data[i + 2] = col[2];
    data[i + 3] = Math.round(a * 255);
  }
  const out = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .webp({ quality: 88, alphaQuality: 90, effort: 6 })
    .toFile(p(new URL(`${name}.webp`, OUT)));
  console.log(`fd/${name}: ${out.width}x${out.height} ink rgb(${col})`);
}

/* ---------- Character pieces, cut out of the sheet (282:14856) ----------
 * The sheet is drawn on cream paper. Flood-filling the paper from the edges
 * makes only the outside transparent, so faces stay solid and can sit on top
 * of the letter's avatar to blink or laugh. */
async function cutOut(img, tol = 46) {
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const bg = [data[0], data[1], data[2]];
  const near = (i) => Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) < tol;
  const seen = new Uint8Array(W * H);
  const stack = [];
  for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const k = stack.pop();
    if (seen[k]) continue;
    seen[k] = 1;
    if (!near(k * 4)) continue;
    data[k * 4 + 3] = 0;
    const x = k % W, y = (k / W) | 0;
    if (x > 0) stack.push(k - 1);
    if (x < W - 1) stack.push(k + 1);
    if (y > 0) stack.push(k - W);
    if (y < H - 1) stack.push(k + W);
  }
  return sharp(data, { raw: { width: W, height: H, channels: 4 } });
}
{
  // The document icon already has a transparent background; just trim it.
  const out = await sharp(await readFile(new URL('resume-doc.png', SRC)))
    .trim({ threshold: 1 })
    .webp({ quality: 86, alphaQuality: 90, effort: 6 })
    .toFile(p(new URL('resume.webp', OUT)));
  console.log(`fd/resume: ${out.width}x${out.height}`);
}
const sheet = sharp(await readFile(new URL('character-sheet.png', SRC)));
const pieces = {
  // name: [left, top, width, height] in sheet px
  'head-blink': [640, 350, 270, 305],
  'head-laugh': [200, 350, 270, 305],
  'head-wink': [1085, 15, 270, 305],
  hi: [655, 735, 245, 195],
};
for (const [name, [left, top, width, height]] of Object.entries(pieces)) {
  const cut = await cutOut(sheet.clone().extract({ left, top, width, height }));
  const out = await sharp(await cut.png().toBuffer())
    .trim({ threshold: 1 })
    .webp({ quality: 86, alphaQuality: 90, effort: 6 })
    .toFile(p(new URL(`avatar/${name}.webp`, OUT)));
  console.log(`fd/avatar/${name}: ${out.width}x${out.height}`);
}

/* ---------- SVGs ---------- */
const svgs = {
  'dock-tile': 'dock-tile',
  'icon-home': 'icon-home',
  'icon-files': 'icon-files',
  'icon-mail': 'icon-mail',
  'icon-chat': 'icon-chat',
  'icon-menu': 'icon-menu',
  'icon-arrow-up-right': 'icon-arrow-up-right',
  'icon-send': 'icon-send',
  'wave-hand': 'wave-hand',
  'doodle-curl': 'doodle-curl',
  'logo-brandcontext': 'logo-brandcontext',
  'loader/l1': 'loader-namaste',
  // "worked with" logos, in the strip's grey (Figma 245:18121)
  'logos/bc-mark': 'logo-bc-mark',
  'logos/divider': 'logo-divider',
  'logos/vive': 'logo-vive',
  'logos/google': 'logo-google',
  'logos/sony': 'logo-sony',
  'loader/l2': 'loader-swoosh',
};
for (const [src, name] of Object.entries(svgs)) {
  const raw = await readFile(new URL(`${src}.svg`, SRC), 'utf8');
  // Figma adds display/overflow styles for its own canvas; the site sizes these itself.
  const clean = raw.replace(/ style="[^"]*"/, '').replace(/ preserveAspectRatio="none"/, '');
  const { data } = optimize(clean, { floatPrecision: 2, multipass: true });
  await writeFile(new URL(`${name}.svg`, OUT), data);
}
console.log(`fd svgs: ${Object.keys(svgs).length}`);

/* ---------- Fonts (Latin subset → WOFF2) ---------- */
const latin = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '’‘“”–—•·…×©';
const fonts = {
  'grift-400': 'grift/grift-regular.ttf',
  'grift-500': 'grift/grift-medium.ttf',
  'grift-600': 'grift/grift-semibold.ttf',
  'grift-800': 'grift/grift-extrabold.ttf',
  'superbusy-text': 'superbusy/Superbusy Activity Text.ttf',
  'superbusy-regular': 'superbusy/SuperbusyActivity-Regular.ttf',
  'superbusy-outline': 'superbusy/SuperbusyActivity-Outline.ttf',
};
for (const [name, file] of Object.entries(fonts)) {
  const buf = await readFile(new URL(file, FONTS));
  const out = await subsetFont(buf, latin, { targetFormat: 'woff2' });
  await writeFile(new URL(`${name}.woff2`, FONT_OUT), out);
  console.log(`font ${name}: ${(buf.length / 1024).toFixed(0)}KB -> ${(out.length / 1024).toFixed(0)}KB`);
}
// Manrope (SIL Open Font License) comes ready-subset from @fontsource.
await copyFile(
  new URL('../node_modules/@fontsource/manrope/files/manrope-latin-500-normal.woff2', import.meta.url),
  new URL('manrope-500.woff2', FONT_OUT)
);
console.log('font manrope-500: copied');
