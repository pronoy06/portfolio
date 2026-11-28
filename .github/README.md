# pronoyux.in

My portfolio, designed in Figma and built from scratch. Live at **[pronoyux.in](https://pronoyux.in)**.

I'm Pronoy, a product designer from Siliguri. I wanted the site to feel like a desk of things you can pick up: a postcard that opens into a letter, polaroids, a folder of tools, a post box you can actually write to, and a little hill town street at the bottom with things moving in it.

## How it's built

- **No framework.** Plain HTML, CSS and JavaScript, bundled with [Vite](https://vite.dev).
- **One runtime library:** [Lenis](https://lenis.dev) for smooth scrolling. Everything else, including the spring physics behind the drags, flips and throws, is written by hand in `src/core/`.
- **The post box** is a small serverless function (`api/note.js`) on Vercel. It checks each postcard, then emails it to me through [Resend](https://resend.com), photo attached.
- **Work cards** live as small YAML files in `case-studies/`, so I can edit them without touching code.
- Hosted on **Vercel**. Every push to `main` goes live in about a minute.

## Folders

```
index.html          the page
src/core/           shared bits: springs, sound, smooth scrolling, reveals
src/sections/       one folder per part of the page (hero, nav, note, work, kind words, footer)
api/note.js         the post box
case-studies/       one file per work card
public/             images and fonts
scripts/            build helpers and image/font converters
```

## Running it

```bash
npm install
npm run dev
```

The post box needs its own keys to send email (copy `.env.example` to `.env.local` and fill it in). Without that file it just pretends to send.

## Please don't copy it

You're welcome to look around and learn from the code. The design, illustrations, photos and writing are mine, so please don't reuse them for your own site. The fonts belong to their makers and aren't mine to share. Details in [LICENSE](../LICENSE).

If something here helped you, I'd love a postcard: [pronoyux.in](https://pronoyux.in).
