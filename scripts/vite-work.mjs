/* ---------- Case studies: case-studies/*.md → home-page cards + /work/<slug>/ pages ----------
 *
 * Each case study is one Markdown file. Its frontmatter fills the card in the Work stack
 * (and the top of its page); the text below the frontmatter is the case study page.
 * Pages CMS (.pages.yml) edits these files; nothing else needs to change.
 *
 *   import { WORK } from 'virtual:work'   the cards, top of the stack first (drafts left out)
 *   /work/<slug>/                         one page per file, built from case.html
 *
 * On build, JPG/PNG uploads are resized and turned into WebP, and big videos get a warning.
 * Runs only while building or in the dev server: visitors download none of this.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { marked } from 'marked';

const CONTENT = 'case-studies';
const VIRTUAL = 'virtual:work';
const RESOLVED = '\0virtual:work';
const VIDEO = /\.(mp4|webm|mov)$/i;
const RASTER = /\.(jpe?g|png)$/i;
const MAX_VIDEO_MB = 10;

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export default function workContent() {
  let root = process.cwd();
  let building = false;
  let outDir = 'dist';
  const jobs = new Map(); // public path → optimised public path (build only)

  /* JPG/PNG uploads become resized WebP files on build; everything else is used as is. */
  const opt = (src) => {
    if (!building || !src || !src.startsWith('/uploads/') || !RASTER.test(src)) return src;
    const out = src.replace(/^\/uploads\//, '/uploads/_opt/').replace(RASTER, '.webp');
    jobs.set(src, out);
    return out;
  };

  function readAll() {
    const dir = path.join(root, CONTENT);
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .map((file) => {
        const raw = fs.readFileSync(path.join(dir, file), 'utf8');
        const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
        let data = {};
        try {
          data = (m && parseYaml(m[1])) || {};
        } catch (err) {
          throw new Error(`${CONTENT}/${file}: the settings at the top could not be read (${err.message})`);
        }
        const slug = file.replace(/\.md$/, '');
        const media = data.media || null;
        return {
          slug,
          href: `/work/${slug}/`,
          title: String(data.title || slug),
          summary: String(data.summary || ''),
          client: String(data.client || ''),
          label: String(data.client || 'Personal Project'),
          logo: data.client ? data.client_logo || null : null,
          tags: (Array.isArray(data.tags) ? data.tags : []).filter(Boolean).map(String),
          colour: String(data.colour || '#5ba5ff'),
          media: media ? opt(media) : null,
          mediaKind: media && VIDEO.test(media) ? 'video' : media ? 'image' : null,
          mediaAlt: String(data.media_alt || ''),
          order: Number.isFinite(Number(data.order)) && data.order !== null ? Number(data.order) : 999,
          draft: data.draft === true,
          body: m ? m[2] : raw,
          rawMedia: media,
        };
      })
      .filter((p) => !p.draft)
      .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  }

  /* ---------- The case study page ---------- */
  function mediaTag(p, cls) {
    if (!p.media) return '';
    if (p.mediaKind === 'video')
      return `<video class="${cls}" src="${esc(p.media)}" autoplay muted loop playsinline preload="metadata" aria-label="${esc(p.mediaAlt || p.title)}"></video>`;
    return `<img class="${cls}" src="${esc(p.media)}" alt="${esc(p.mediaAlt)}" decoding="async" />`;
  }

  function bodyHtml(md) {
    return marked
      .parse(md || '', { gfm: true })
      .replace(/<img /g, '<img loading="lazy" decoding="async" ')
      .replace(/src="(\/uploads\/[^"]+)"/g, (_, src) => `src="${esc(opt(src))}"`);
  }

  function fill(template, list, i) {
    const p = list[i];
    const next = list[(i + 1) % list.length];
    const chip = `<span class="cs-chip">${p.logo ? `<img src="${esc(opt(p.logo))}" alt="" width="20" height="20" />` : ''}<span>${esc(p.label)}</span></span>`;
    const main = `
    <a class="cs-back" href="/#work"><span aria-hidden="true">←</span> All work</a>
    <main class="cs" style="--c:${esc(p.colour)}">
      <header class="cs-head">
        ${chip}
        <h1 class="cs-title" data-reveal>${esc(p.title)}</h1>
        <p class="cs-sum" data-reveal="200">${esc(p.summary)}</p>
        ${p.tags.length ? `<ul class="cs-tags" aria-label="Areas">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      </header>
      ${p.media ? `<figure class="cs-media">${mediaTag(p, 'cs-media-el')}</figure>` : ''}
      <article class="cs-body">${bodyHtml(p.body)}</article>
      ${
        list.length > 1
          ? `<a class="cs-next" href="${next.href}" style="--c:${esc(next.colour)}"><span class="cs-next-k">Next case study</span><span class="cs-next-t">${esc(next.title)}</span><span class="cs-next-a" aria-hidden="true">→</span></a>`
          : ''
      }
    </main>`;
    return template
      .replace('<!--case:title-->', esc(`${p.title} · Pronoy Sharma`))
      .replace('<!--case:description-->', esc(p.summary))
      .replace('<!--case:main-->', main);
  }

  const cardData = () => readAll().map(({ body, rawMedia, draft, ...card }) => ({ ...card, logo: opt(card.logo) }));

  return {
    name: 'work-content',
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
      return `export const WORK = ${JSON.stringify(cardData(), null, 2)};`;
    },

    /* Dev server: serve /work/<slug>/ from case.html and reload when a content file changes. */
    configureServer(server) {
      const dir = path.join(root, CONTENT);
      server.watcher.add(dir);
      const onChange = (file) => {
        if (!file.startsWith(dir)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('change', onChange).on('add', onChange).on('unlink', onChange);

      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '').split('?')[0];
        const m = url.match(/^\/work\/([\w-]+)\/?$/);
        if (!m) return next();
        if (!url.endsWith('/')) {
          res.statusCode = 301;
          res.setHeader('Location', `/work/${m[1]}/`);
          return res.end();
        }
        try {
          const list = readAll();
          const i = list.findIndex((p) => p.slug === m[1]);
          if (i < 0) return next();
          const template = fs.readFileSync(path.join(root, 'case.html'), 'utf8');
          const html = await server.transformIndexHtml(url, fill(template, list, i), req.originalUrl);
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
        } catch (err) {
          next(err);
        }
      });
    },

    /* Build: one folder per case study, then the image and video pass. */
    async closeBundle() {
      if (!building) return;
      const tplPath = path.join(outDir, 'case.html');
      if (!fs.existsSync(tplPath)) return;
      const template = fs.readFileSync(tplPath, 'utf8');
      const list = readAll();
      list.forEach((_, i) => {
        const dir = path.join(outDir, 'work', list[i].slug);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'index.html'), fill(template, list, i));
      });
      fs.rmSync(tplPath);

      const { default: sharp } = await import('sharp');
      for (const [src, out] of jobs) {
        const from = path.join(root, 'public', src);
        if (!fs.existsSync(from)) {
          this.warn(`Missing upload: ${src} (named in a case study)`);
          continue;
        }
        const to = path.join(outDir, out);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        await sharp(from).resize({ width: 1800, withoutEnlargement: true }).webp({ quality: 80 }).toFile(to);
      }
      for (const p of list) {
        if (p.mediaKind !== 'video') continue;
        const file = path.join(root, 'public', p.rawMedia);
        if (!fs.existsSync(file)) {
          this.warn(`Missing video: ${p.rawMedia} (${p.slug})`);
          continue;
        }
        const mb = fs.statSync(file).size / 1e6;
        if (mb > MAX_VIDEO_MB)
          this.warn(`${p.rawMedia} is ${mb.toFixed(1)} MB. Card videos load faster under ${MAX_VIDEO_MB} MB: trim it to a few seconds or export it smaller.`);
      }
      console.log(`  work: ${list.length} case study page${list.length === 1 ? '' : 's'}, ${jobs.size} image${jobs.size === 1 ? '' : 's'} optimised`);
    },
  };
}
