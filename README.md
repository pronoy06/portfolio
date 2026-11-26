# Pronoy Sharma — portfolio

Vite + plain JS/CSS, no runtime dependencies. Designed in Figma (file `FOJ98fbsOvdBbmKvzPaoRf`, "Postcard").

## Commands

| Command          | What it does                                                 |
| ---------------- | ------------------------------------------------------------ |
| `npm run dev`    | Local dev server at http://localhost:5173                    |
| `npm run assets` | Converts raw images/fonts in `assets-src/` into `public/assets/` |
| `npm run build`  | Production build into `dist/` (this folder is what you deploy) |
| `npm run preview`| Serves the built `dist/` locally to check it before deploying |

## Folders

```
index.html                 the page (the only page that gets deployed)
src/
  main.js                  entry: loads each section
  styles/
    index.css              loads every stylesheet, in order
    base.css               fonts, colour tokens, reset
  core/                    shared helpers used by several sections
    spring.js              spring physics + the shared animation loop
    sound.js               UI sounds (synthesized; the dock speaker turns them off)
  sections/                one folder per part of the page, JS + CSS side by side
    hero/                  postcard, envelope + letter, polaroids, folder, dock
    note/                  "send me a postcard" sheet, envelope send, crumple
    work/                  the stacked case-study cards
      work-data.js         ← edit this to change the projects
    footer/                the illustrated hill-town street: a still picture + a canvas of live things
      scene.js             ← sprite frames, wire pins, perches and positions (all in 2172×724 scene px)
assets-src/                raw Figma exports (never linked directly)
  work/                    drop project screenshots here, then `npm run assets`
  footer/                  footer art from Figma (node 210:5143): clean street, empty-stall street, sprite sheet
public/assets/             optimized files the site actually loads (generated)
scripts/optimize-assets.mjs  the converter behind `npm run assets`
scripts/footer-assets.mjs    builds the footer's street.webp (with the empty stall patched in) and sheet.webp
playground/                dev-only experiments (loaders, sound board, testimonial card ideas). Not deployed.
```

## Rules of thumb

- **New section** → `src/sections/<name>/<name>.js` + `<name>.css`, then add one line to `src/main.js` and one to `src/styles/index.css`.
- **New image** → put the raw export in `assets-src/`, add its size to `scripts/optimize-assets.mjs` (screenshots in `assets-src/work/` are picked up automatically), run `npm run assets`, reference it as `/assets/<name>.webp`.
- **Fonts**: the "Newspaper" display font has letters only — use Urbanist for digits and punctuation.
- **Deploying**: run `npm run build` and upload `dist/`. Any static host works (Netlify, Vercel, Cloudflare Pages: build command `npm run build`, output folder `dist`). Set `VITE_NOTE_ENDPOINT` in the host's environment once a form service is chosen, so postcards are delivered.
- `playground/` files open at `/playground/loaders.html`, `/playground/sounds.html` and `/playground/testimonials.html` while `npm run dev` is running.
