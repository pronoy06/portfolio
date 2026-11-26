// Converts raw Figma exports in /assets-src into right-sized WebP + WOFF2 in /public/assets.
// Widths are ~2x the rendered CSS size so the hero stays crisp on Retina screens.
import sharp from 'sharp';
import { optimize } from 'svgo';
import subsetFont from 'subset-font';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';

const SRC = new URL('../assets-src/', import.meta.url);
const OUT = new URL('../public/assets/', import.meta.url);
await mkdir(OUT, { recursive: true });
await mkdir(new URL('fonts/', OUT), { recursive: true });

const images = {
  'bg-stamp': { w: 2200, q: 62 },
  mountains: { w: 1600, q: 78 },
  'photo-1': { w: 320, q: 80 },
  'photo-2': { w: 320, q: 80 },
  'card-bg': { w: 1240, q: 80 },
  'stamp-designer': { w: 200, q: 85 },
  'stamp-open': { w: 260, q: 85 },
  'stamp-exp': { w: 560, q: 85 },
  folder: { w: 540, q: 85 },
  'claude-code': { w: 100, q: 85 },
  claude: { w: 100, q: 85 },
  figma: { w: 100, q: 85 },
  chai: { w: 600, q: 80 },
  flags: { w: 700, q: 82 },
  'env-closed': { w: 1024, q: 80 },
  'env-open': { w: 1024, q: 80 },
  'letter-paper': { w: 832, q: 78 },
  'letter-art': { w: 1000, q: 80 },
  'tag-github': { w: 120, q: 85 },
  'tag-terminal': { w: 120, q: 85 },
  'tag-figma': { w: 120, q: 85 },
  'tag-claude': { w: 130, q: 85 },
  'tag-codex': { w: 120, q: 85 },
  postbox: { w: 560, q: 82 },
  'mail-open': { w: 615, q: 84 },
  'mail-closed': { w: 615, q: 84 },
  'wax-seal': { w: 141, q: 88 },
};

for (const [name, { w, q }] of Object.entries(images)) {
  const input = await readFile(new URL(`${name}.png`, SRC));
  const meta = await sharp(input).metadata();
  // The linen texture has a maroon border along its bottom that the Figma frame crops out.
  // The post box export carries extra canvas around the sticker; Figma crops it to this window.
  const crops = {
    'bg-stamp': { left: 0, top: 0, width: meta.width, height: Math.round(meta.height * 0.82) },
    postbox: {
      left: Math.round(meta.width * (16.01 / 128.98)),
      top: Math.round(meta.height * (2.73 / 105.8)),
      width: Math.round(meta.width * (100 / 128.98)),
      height: Math.round(meta.height * (100 / 105.8)),
    },
  };
  const base = crops[name] ? sharp(input).extract(crops[name]) : sharp(input);
  const info = await base
    .resize({ width: Math.min(w, meta.width), withoutEnlargement: true })
    .webp({ quality: q, effort: 6, alphaQuality: 90 })
    .toFile(fileURLToPath(new URL(`${name}.webp`, OUT)));
  console.log(`${name}: ${meta.width}x${meta.height} -> ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)}KB`);
}

// Project screenshots for the Work section: any PNG/JPG in assets-src/work/ → /assets/work/<name>.webp
{
  const WORK_SRC = new URL('work/', SRC);
  const WORK_OUT = new URL('work/', OUT);
  await mkdir(WORK_OUT, { recursive: true });
  const files = await readdir(WORK_SRC).catch(() => []);
  for (const f of files) {
    if (!/\.(png|jpe?g)$/i.test(f)) continue;
    const name = f.replace(/\.[^.]+$/, '');
    const info = await sharp(await readFile(new URL(f, WORK_SRC)))
      .resize({ width: 900, withoutEnlargement: true })
      .webp({ quality: 80, effort: 6 })
      .toFile(fileURLToPath(new URL(`${name}.webp`, WORK_OUT)));
    console.log(`work/${name}: -> ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)}KB`);
  }
}

for (const f of await readdir(SRC)) {
  if (!f.endsWith('.svg')) continue;
  // Heavy illustration SVGs get 1-decimal path precision; it is visually identical at these sizes.
  const svg = await readFile(new URL(f, SRC), 'utf8');
  const { data } = optimize(svg, { floatPrecision: ['pattern.svg', 'arrow.svg'].includes(f) ? 1 : 3 });
  await writeFile(new URL(f, OUT), data);
}

const latin = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '’‘“”–—•·…×';
const fonts = { newspaper: 'newspaper.ttf', hunted: 'hunted.otf', urbanist: 'urbanist-600.ttf' };
for (const [name, file] of Object.entries(fonts)) {
  const buf = await readFile(new URL(`fonts/${file}`, SRC));
  const out = await subsetFont(buf, latin, { targetFormat: 'woff2' });
  await writeFile(new URL(`fonts/${name}.woff2`, OUT), out);
  console.log(`font ${name}: ${(buf.length / 1024).toFixed(0)}KB -> ${(out.length / 1024).toFixed(0)}KB`);
}
