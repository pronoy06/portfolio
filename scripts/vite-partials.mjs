// Shared HTML: the nav, the footer street, the postcard sheet, the SVG filters and the
// visitor stats live once in src/partials/ and are stitched into every page.
//
//   <!-- @partial nav -->     is replaced by src/partials/nav.html
//
// Inside a partial:
//   {{h}}            '' on the home page, '/' elsewhere, so "{{h}}#work" scrolls in place
//                    on the home page and goes home from any other page
//   {{cur:about}}    aria-current="page" on that page, nothing on the others
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = new URL('../src/partials/', import.meta.url);

export default function partials() {
  return {
    name: 'partials',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const page = (ctx.path || ctx.filename || '').replace(/\\/g, '/');
        const name = page.match(/\/([\w-]+)\/index\.html$/)?.[1] || 'home';
        return html.replace(/^[ \t]*<!-- @partial ([\w-]+) -->/gm, (_, part) =>
          readFileSync(fileURLToPath(new URL(`${part}.html`, DIR)), 'utf8')
            .replace(/\n$/, '')
            .replaceAll('{{h}}', name === 'home' ? '' : '/')
            .replace(/\{\{cur:([\w-]+)\}\}/g, (_, p) => (p === name ? ' aria-current="page"' : ''))
        );
      },
    },
    // Editing a partial reloads the page in dev.
    handleHotUpdate({ file, server }) {
      if (file.includes('/src/partials/')) server.ws.send({ type: 'full-reload' });
    },
  };
}
