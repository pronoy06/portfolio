/* ---------- Work cards: case-studies/*.yml → the cards in the Work stack ----------
 *
 * Each card is one small settings file, edited in Pages CMS (.pages.yml) or by hand.
 *
 *   import { WORK } from 'virtual:work'   the cards, top of the stack first (drafts left out)
 *
 * On build, JPG/PNG uploads are resized and turned into WebP, and big videos get a warning.
 * Runs only while building or in the dev server: visitors download none of this.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';

const CARDS = 'case-studies';
const VIRTUAL = 'virtual:work';
const RESOLVED = '\0virtual:work';
const VIDEO = /\.(mp4|webm|mov)$/i;
const RASTER = /\.(jpe?g|png)$/i;
const MAX_VIDEO_MB = 10;
/* Card colours (Figma 293:15281, 295:15422, 237:10835): a top-to-bottom gradient.
   Indigo (Figma 309:15948) is a flat colour. */
const COLOURS = {
  green: ['#79b012', '#898b01'],
  blue: ['#3a7cec', '#0b46a9'],
  teal: ['#47a1c9', '#1a7aa4'],
  indigo: ['#5048db', '#5048db'],
};
const colourOf = (v) => COLOURS[v] || (/^#[0-9a-f]{3,8}$/i.test(v || '') ? [v, v] : COLOURS.green);

export default function workCards() {
  let root = process.cwd();
  let building = false;
  let outDir = 'dist';
  const jobs = new Map(); // upload → optimised copy (build only)

  /* JPG/PNG uploads become resized WebP files on build; everything else is used as is. */
  const opt = (src) => {
    if (!building || !src || !src.startsWith('/uploads/') || !RASTER.test(src)) return src;
    const out = src.replace(/^\/uploads\//, '/uploads/_opt/').replace(RASTER, '.webp');
    jobs.set(src, out);
    return out;
  };

  function readAll() {
    const dir = path.join(root, CARDS);
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((f) => /\.ya?ml$/.test(f))
      .map((file) => {
        let d;
        try {
          d = parseYaml(fs.readFileSync(path.join(dir, file), 'utf8')) || {};
        } catch (err) {
          throw new Error(`${CARDS}/${file} could not be read (${err.message})`);
        }
        const media = d.media || null;
        const link = String(d.link || '').trim();
        return {
          id: file.replace(/\.ya?ml$/, ''),
          title: String(d.title || ''),
          summary: String(d.summary || ''),
          label: String(d.client || 'Personal Project'),
          logo: d.client && d.client_logo ? opt(d.client_logo) : null,
          partner: d.client && d.partner_logo ? opt(d.partner_logo) : null,
          tags: (Array.isArray(d.tags) ? d.tags : []).filter(Boolean).map(String),
          colour: colourOf(d.colour ? String(d.colour) : ''),
          media: opt(media),
          mediaKind: media ? (VIDEO.test(media) ? 'video' : 'image') : null,
          mediaAlt: String(d.media_alt || ''),
          link,
          external: /^https?:\/\//i.test(link),
          order: typeof d.order === 'number' ? d.order : 999,
          draft: d.draft === true,
          rawMedia: media,
        };
      })
      .filter((c) => !c.draft)
      .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  }

  return {
    name: 'work-cards',
    configResolved(config) {
      root = config.root;
      building = config.command === 'build';
      outDir = path.resolve(root, config.build.outDir);
    },
    resolveId(id) {
      if (id === VIRTUAL) return RESOLVED;
    },
    load(id) {
      if (id !== RESOLVED) return;
      const cards = readAll().map(({ draft, rawMedia, ...card }) => card);
      return `export const WORK = ${JSON.stringify(cards, null, 2)};`;
    },

    /* Dev server: reload the page when a card file changes. */
    configureServer(server) {
      const dir = path.join(root, CARDS);
      server.watcher.add(dir);
      const onChange = (file) => {
        if (!file.startsWith(dir)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('change', onChange).on('add', onChange).on('unlink', onChange);
    },

    /* Build: shrink the images, warn about big videos. */
    async closeBundle() {
      if (!building) return;
      const { default: sharp } = await import('sharp');
      for (const [src, out] of jobs) {
        const from = path.join(root, 'public', src);
        if (!fs.existsSync(from)) {
          this.warn(`Missing upload: ${src} (named in a card)`);
          continue;
        }
        const to = path.join(outDir, out);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        await sharp(from).resize({ width: 1800, withoutEnlargement: true }).webp({ quality: 80 }).toFile(to);
      }
      const cards = readAll();
      for (const c of cards) {
        if (c.mediaKind !== 'video') continue;
        const file = path.join(root, 'public', c.rawMedia);
        if (!fs.existsSync(file)) {
          this.warn(`Missing video: ${c.rawMedia} (${c.id})`);
          continue;
        }
        const mb = fs.statSync(file).size / 1e6;
        if (mb > MAX_VIDEO_MB)
          this.warn(`${c.rawMedia} is ${mb.toFixed(1)} MB. Card videos load faster under ${MAX_VIDEO_MB} MB: trim it to a few seconds or export it smaller.`);
      }
      console.log(`  work: ${cards.length} card${cards.length === 1 ? '' : 's'}, ${jobs.size} image${jobs.size === 1 ? '' : 's'} optimised`);
    },
  };
}
