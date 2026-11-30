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
    rollupOptions: { input: { main: page('index.html'), about: page('about/index.html') } },
  },
});
