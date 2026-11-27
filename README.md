# Pronoy Sharma — portfolio

Vite + plain JS/CSS. One runtime dependency: [Lenis](https://lenis.dev) for smooth wheel scrolling. Designed in Figma (file `FOJ98fbsOvdBbmKvzPaoRf`, "Postcard").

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
case-studies/              ← one small file per card in the Work stack (edited in Pages CMS)
.pages.yml                 Pages CMS settings: the editing form for the cards
public/uploads/work/       images and videos uploaded for the cards (logos/ for client marks)
src/
  main.js                  entry: loads each section
  styles/
    index.css              loads every stylesheet, in order
    base.css               fonts, colour tokens, reset
  core/                    shared helpers used by several sections
    spring.js              spring physics + the shared animation loop
    sound.js               UI sounds (synthesized; the dock speaker turns them off)
    smooth.js              smooth scrolling (Lenis); pauses while the loader, letter, postcard sheet or menu is open
  sections/                one folder per part of the page, JS + CSS side by side
    loader/                "namaste" over the mountains; plays once per visit, Esc/click skips
    hero/                  postcard, envelope + letter (avatar waves/blinks/laughs), polaroids, folder, resume
    nav/                   desktop tile rail, tablet/phone top bar + menu sheet, sound switch
    note/                  "send me a postcard" sheet, envelope send, crumple
    work/                  the stacked case-study cards (content from case-studies/)
    kind-words/            testimonial cards: flip with "real full", throw to see the next
      kind-words-data.js   ← edit this to change the testimonials
    footer/                the illustrated hill-town street: a still picture + a canvas of live things
      scene.js             ← sprite frames, wire pins, perches and positions (all in 2172×724 scene px)
assets-src/                raw Figma exports (never linked directly)
  fd/                      Final Design page exports (Figma 237:6247), built by scripts/final-assets.mjs
  fonts/grift, superbusy/  licensed font files (subset to WOFF2 in public/assets/fonts)
  work/                    drop project screenshots here, then `npm run assets`
  footer/                  footer art from Figma (node 210:5143): clean street, empty-stall street, sprite sheet
public/assets/             optimized files the site actually loads (generated)
scripts/optimize-assets.mjs  the converter behind `npm run assets`
scripts/final-assets.mjs     Final Design images, character cut-outs, doodles and fonts → public/assets/fd
scripts/footer-assets.mjs    builds the footer's street.webp (with the empty stall patched in) and sheet.webp
scripts/vite-work.mjs        reads case-studies/ into the Work cards; shrinks card images on build
playground/                dev-only experiments (loaders, sound board, testimonial card ideas). Not deployed.
```

## Editing the Work cards

Each card in the Work stack is one small file in `case-studies/`.

**In the browser (Pages CMS):** go to [app.pagescms.org](https://app.pagescms.org), sign in with
GitHub, open this repository and choose **Work cards**. Edit the form and press **Save**. Pages CMS
saves the change to GitHub, the host rebuilds, and the site updates in about a minute.
(This needs the site on GitHub with a host that builds from it; see Deploying below.)

| On the card | Field |
| --- | --- |
| Paper label | **Client name** (empty = "Personal Project"), **Client logo**, and an optional **Partner logo** shown after an "x" (e.g. BrandContext x Google) |
| Big line | **Heading** |
| Small text | **Short description** |
| Labels | **Tags** |
| Picture | **Card image or video**: a screenshot, or a short MP4 that plays muted on a loop |
| Colour | **Card colour**: Green, Blue or Teal (the Figma gradients) |
| Where it goes | **Link** (your case study on Notion, Behance, a PDF…; empty = not clickable) |
| Place in the stack | **Position in the stack** (1 = top) |
| Hide it | **Draft** |

**By hand:** edit the `.yml` file and run `npm run dev`. The page reloads by itself when you save.

- New card: in Pages CMS press **Add an entry**, or copy a file in `case-studies/` and rename it.
- Images: JPG/PNG uploads are resized and turned into WebP when the site builds. Videos are used as
  they are, so export them small (a few seconds, under 10 MB); the build warns if one is bigger.

## Rules of thumb

- **New section** → `src/sections/<name>/<name>.js` + `<name>.css`, then add one line to `src/main.js` and one to `src/styles/index.css`.
- **New image** → put the raw export in `assets-src/`, add its size to `scripts/optimize-assets.mjs` (screenshots in `assets-src/work/` are picked up automatically), run `npm run assets`, reference it as `/assets/<name>.webp`.
- **Fonts**: Grift (UI, headings), Superbusy Activity (handwritten), Manrope (case-study copy), Newspaper (case-study titles; letters read best).
- **Rough paper edges**: add `filter: url(#rough)` (or `#rough-lg`) to a background layer, never to the text itself. The filters live at the top of index.html.
- **Deploying**: run `npm run build` and upload `dist/`. Any static host works (Netlify, Vercel, Cloudflare Pages: build command `npm run build`, output folder `dist`). Set `VITE_NOTE_ENDPOINT` in the host's environment once a form service is chosen, so postcards are delivered.
- `playground/` files open at `/playground/loaders.html`, `/playground/sounds.html` and `/playground/testimonials.html` while `npm run dev` is running.
