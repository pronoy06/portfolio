/* ---------- Bake the paper textures into images ----------
 * The torn edges, speckle and grain used to be live SVG filters. Safari (and so every iPad
 * and iPhone browser) works those out on the CPU each time an element is drawn, which froze
 * tablets. This renders the same filters once, at 2x, into public/assets/paper:
 *
 *   torn-{top,bottom,left,right}.png   one torn edge of #rough, 128px long (it repeats), then solid paper
 *   fine-{top,bottom,left,right}.png   the same for the buttons' finer edge (#grain)
 *   speck.webp                         #paper's cream speckle, a seamless 128px tile
 *   grain.webp                         #grain's light and dark grain, a seamless 64px tile
 *
 * The strips are put together as a mask in src/styles/base.css (--torn, --torn-fine).
 * Run: node scripts/bake-paper.mjs
 */
import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const OUT = new URL('../public/assets/paper/', import.meta.url).pathname;
const L = 128; // strip length: the tear repeats every 128px
const SPAN = 2400; // each edge image reaches this far into the paper (no paper here is bigger)
await mkdir(OUT, { recursive: true });

const b = await chromium.launch(); // the noise is the same in every browser; Chrome draws a filter region on a page element correctly
const p = await (await b.newContext({ viewport: { width: 600, height: 600 }, deviceScaleFactor: 2 })).newPage();
await p.setContent('<!doctype html><style>html,body{margin:0;background:transparent}</style><div id="host"></div>');

// Draw `html` and save the CSS-pixel rectangle [x, y, w, h] as a transparent PNG.
async function render(file, html, [x, y, w, h]) {
  await p.evaluate((html) => (document.getElementById('host').innerHTML = html), html);
  await p.waitForTimeout(150);
  return p.screenshot({ path: file, clip: { x, y, width: w, height: h }, omitBackground: true });
}

/* One torn edge. A white box much bigger than the strip is torn by a filter whose noise is
   stitched to repeat every L px along the edge, and the strip is cut out around the edge.
   The tear wanders up to scale/2 either side, so the edge sits that far inside the strip. */
async function edges(name, { freq, octaves, seed, scale }) {
  // The tear wanders scale/2 either side of the edge. The edge sits (depth/2 + 1)px into the strip:
  // the CSS moves each strip 1px outside the box, which leaves it depth/2 inside the paper's box.
  const depth = Math.ceil(scale) + 1;
  const c = depth + 2; // strip depth
  const pad = depth / 2 + 1;
  const O = 200; // the strip's origin on the page
  for (const side of ['top', 'bottom', 'left', 'right']) {
    const along = side === 'top' || side === 'bottom';
    // filter region = the strip, so stitchTiles makes the tear repeat along it
    const [fx, fy, fw, fh] = along ? [0, 0, L, c] : [0, 0, c, L];
    const box = {
      top: [-100, pad, L + 200, 300],
      bottom: [-100, c - pad - 300, L + 200, 300],
      left: [pad, -100, 300, L + 200],
      right: [c - pad - 300, -100, 300, L + 200],
    }[side];
    const html = `<svg width="0" height="0" style="position:absolute"><filter id="f" filterUnits="userSpaceOnUse"
        x="${fx - box[0]}" y="${fy - box[1]}" width="${fw}" height="${fh}" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${octaves}" seed="${seed}" stitchTiles="stitch" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G" /></filter></svg>
      <div style="position:absolute;left:${O + box[0]}px;top:${O + box[1]}px;width:${box[2]}px;height:${box[3]}px;background:#fff;filter:url(#f)"></div>`;
    const buf = await render(`${OUT}${name}-${side}.png`, html, [O + fx, O + fy, fw, fh]);
    // Paper beyond the strip, so each edge's image covers the whole box (up to SPAN px) and the four
    // can be intersected: a pixel stays only if every edge keeps it, which tears the corners properly.
    const grow = (SPAN - fh * (along ? 1 : 0) - fw * (along ? 0 : 1)) * 2;
    const extend = { top: { bottom: grow }, bottom: { top: grow }, left: { right: grow }, right: { left: grow } }[side];
    await sharp(buf).extend({ ...extend, background: { r: 255, g: 255, b: 255, alpha: 1 } }).png({ palette: true, compressionLevel: 9 }).toFile(`${OUT}${name}-${side}.png`);
  }
  return depth;
}
const tornDepth = await edges('torn', { freq: 0.24, octaves: 3, seed: 8718, scale: 5 }); // #rough
const fineDepth = await edges('fine', { freq: 0.6, octaves: 2, seed: 21, scale: 1.5 }); // #grain's edge

// #paper's speckle: cream flecks at 10%, only the flecks are kept.
const speck = await render(`${OUT}speck.png`, `<svg width="128" height="128" style="position:absolute;left:0;top:0">
  <filter id="s" filterUnits="userSpaceOnUse" x="0" y="0" width="128" height="128" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.4167" numOctaves="3" seed="5238" stitchTiles="stitch" result="noise" />
  <feColorMatrix in="noise" type="luminanceToAlpha" result="lum" />
  <feComponentTransfer in="lum" result="speck"><feFuncA type="discrete" tableValues="1 0" /></feComponentTransfer>
  <feFlood flood-color="#fffde7" flood-opacity="0.1" /><feComposite operator="in" in2="speck" /></filter>
  <rect width="128" height="128" filter="url(#s)" /></svg>`, [0, 0, 128, 128]);
await sharp(speck).webp({ lossless: true }).toFile(`${OUT}speck.webp`);

// #grain: grey noise that lifts or darkens the colour by up to 5.5%, as white or black flecks.
const raw = await render(`${OUT}grain.png`, `<svg width="64" height="64" style="position:absolute;left:0;top:0">
  <filter id="g" filterUnits="userSpaceOnUse" x="0" y="0" width="64" height="64" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="1.15" numOctaves="1" seed="7" stitchTiles="stitch" result="noise" />
  <feColorMatrix in="noise" type="saturate" values="0" />
  <feComponentTransfer><feFuncR type="linear" slope="3" intercept="-1" /><feFuncG type="linear" slope="3" intercept="-1" />
  <feFuncB type="linear" slope="3" intercept="-1" /><feFuncA type="linear" slope="0" intercept="1" /></feComponentTransfer></filter>
  <rect width="64" height="64" filter="url(#g)" /></svg>`, [0, 0, 64, 64]);
const { data, info } = await sharp(raw).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const px = Buffer.alloc(info.width * info.height * 4);
for (let i = 0; i < info.width * info.height; i++) {
  const d = 0.11 * (data[i * 4] / 255) - 0.055;
  px.fill(d > 0 ? 255 : 0, i * 4, i * 4 + 3);
  px[i * 4 + 3] = Math.round(Math.min(1, Math.abs(d) * 2) * 255);
}
await sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 82, alphaQuality: 82 }).toFile(`${OUT}grain.webp`);

const { unlink } = await import('node:fs/promises');
await unlink(`${OUT}speck.png`);
await unlink(`${OUT}grain.png`);
await b.close();
console.log(`paper baked: torn edge ${tornDepth}px deep, fine edge ${fineDepth}px deep`);
