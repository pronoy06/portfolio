import { defineConfig } from 'vite';
import workContent from './scripts/vite-work.mjs';

export default defineConfig({
  plugins: [workContent()],
  build: {
    target: 'es2020',
    cssMinify: true,
    assetsInlineLimit: 0,
    rollupOptions: {
      // case.html is the template for every /work/<slug>/ page (see scripts/vite-work.mjs)
      input: { main: 'index.html', case: 'case.html' },
    },
  },
});
