import { defineConfig } from 'vite';
import workCards from './scripts/vite-work.mjs';
import localApi from './scripts/vite-api.mjs';

export default defineConfig({
  plugins: [workCards(), localApi()],
  build: { target: 'es2020', cssMinify: true, assetsInlineLimit: 0 },
});
