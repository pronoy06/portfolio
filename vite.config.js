import { defineConfig } from 'vite';
import workCards from './scripts/vite-work.mjs';

export default defineConfig({
  plugins: [workCards()],
  build: { target: 'es2020', cssMinify: true, assetsInlineLimit: 0 },
});
