import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import workCards from './scripts/vite-work.mjs';
import localApi from './scripts/vite-api.mjs';
import partials from './scripts/vite-partials.mjs';

const page = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [partials(), workCards(), localApi()],
  build: {
    target: 'es2020',
    cssMinify: true,
    assetsInlineLimit: 0,
    // Built JS/CSS go to /_app/ with a content hash in the name, so vercel.json can let browsers
    // keep them for a year. Images and fonts stay in /assets/ (public/) with a one-day cache.
    assetsDir: '_app',
    rollupOptions: { input: { main: page('index.html'), about: page('about/index.html'), lenskart: page('work/lenskart-wallet/index.html'), salescoach: page('work/ai-salescoach/index.html'), fixture: page('work/fixture-compliance/index.html') } },
  },
});
