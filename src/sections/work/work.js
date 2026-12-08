/* ---------- Work: a stack of case-study postcards ----------
 *
 * Figma 295:15507, three frames tied to scroll (all of it can be scrubbed both ways):
 *   normal       the heading sits on top, the deck just under it, the next cards peeking out below
 *   first scroll the heading slides up out of sight and the deck rises to the middle of the screen
 *   card scroll  each further step lifts the top card up and away, and the one below takes its place
 * Reduced motion shows a plain list instead.
 *
 * Content lives in case-studies/*.yml (edited with Pages CMS, read by scripts/vite-work.mjs).
 */
import { WORK } from 'virtual:work';
import { Spring, tick } from '../../core/spring.js';
import { play } from '../../core/sound.js';
import { hideLines, revealLines, onFirstView } from '../../core/reveal.js';
import { loaderDone } from '../loader/loader.js';
import { onSmoothScroll } from '../../core/smooth.js';

const section = document.getElementById('work');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

const DEPTH = 2; // how many cards peek out behind the top one
const STEP = 0.8; // scroll distance per card, in viewport heights
const INTRO = 0.5; // scroll distance for the heading to leave and the deck to centre, in viewport heights
const phone = matchMedia('(max-width: 760px)');
const peek = () => (phone.matches ? 16 : 25); // px of each card's edge showing below the one in front (Figma: 24-27)

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* ---------- Markup (Figma 279:14665 desktop card, 245:20063 phone card) ---------- */

// The card's picture: a video plays muted on a loop (only while its card is on top); an image just sits.
function media(p) {
  // No picture yet: a rubber "coming soon" stamp on the blank paper.
  if (!p.media)
    return `<span class="wcard-soon"><span class="soon-big">Coming soon</span><span class="soon-small">case study on its way</span></span>`;
  if (p.mediaKind === 'video')
    return `<video src="${esc(p.media)}" muted loop playsinline preload="metadata" aria-label="${esc(p.mediaAlt || p.title)}"></video>`;
  return `<img src="${esc(p.media)}" alt="${esc(p.mediaAlt)}" loading="lazy" decoding="async" />`;
}

function card(p, i) {
  const logo = p.logo ? `<img class="wchip-logo" src="${esc(p.logo)}" alt="" width="20" height="20" />` : '';
  const partner = p.partner
    ? `<span class="wchip-x" aria-label="with">x</span><img class="wchip-partner" src="${esc(p.partner)}" alt="" height="16" />`
    : '';
  const [c1, c2] = p.colour;
  return `
    <article class="wcard" style="--c:${esc(c1)};--c2:${esc(c2)};z-index:${WORK.length - i}" aria-labelledby="wc${i}">
      <span class="wcard-paper" aria-hidden="true"></span>
      <div class="wcard-head">
        <span class="wchip">${logo}<span>${esc(p.label)}</span>${partner}</span>
        <h3 class="wcard-title" id="wc${i}">${esc(p.title)}</h3>
      </div>
      <div class="wcard-body">
        <p class="wcard-sum">${esc(p.summary)}</p>
        <ul class="wcard-tags" aria-label="Areas">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      </div>
      <figure class="wcard-shot">${media(p)}</figure>
      ${
        p.link
          ? `<a class="wcard-open" href="${esc(p.link)}"${p.external ? ' target="_blank" rel="noopener"' : ''}><span class="wcard-pill">View case study <span aria-hidden="true">→</span></span></a>`
          : ''
      }
      <span class="wcard-cta" aria-hidden="true">View case study <span>→</span></span>
    </article>`;
}

// The whole section (heading + stack) is pinned as one screen while the cards flip.
section.innerHTML = `
  <div class="work-pin">
  <header class="work-head">
    <p class="work-kicker" data-reveal>selected work</p>
    <h2 class="work-title" id="workTitle" data-reveal="150">things I have shipped</h2>
    <img class="work-curl" src="/assets/fd/doodle-curl.svg" alt="" aria-hidden="true" width="85" height="127" />
  </header>
  <div class="deck">
    <img class="work-lines" src="/assets/fd/doodle-lines.webp" alt="" aria-hidden="true" width="197" height="175" />
    <div class="deck-stage">
      ${WORK.map(card).join('')}
    </div>
  </div>
  </div>`;

const pin = section.querySelector('.work-pin');
const head = section.querySelector('.work-head');
const deck = section.querySelector('.deck');
const cards = [...section.querySelectorAll('.wcard')].map((el) => ({
  el,
  cta: el.querySelector('.wcard-cta'),
  video: el.querySelector('.wcard-shot video'),
  text: [el.querySelector('.wcard-title'), el.querySelector('.wcard-sum')],
  whole: [el.querySelector('.wcard-tags')],
  shown: false,
}));
const n = cards.length;

/* Pictures are shown whole (object-fit: contain). Fill the spare bands with the colours along
   the picture's edges: top and bottom rows when the picture is wider than its frame, left and
   right columns when it's taller. */
const edgeOf = new Map(); // img → { top, bottom, left, right }
function readEdges(img) {
  try {
    const w = 48, h = Math.max(1, Math.round((48 * img.naturalHeight) / img.naturalWidth));
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    const avg = (x, y, cw, ch) => {
      const d = g.getImageData(x, y, cw, ch).data;
      let r = 0, gr = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) (r += d[i]), (gr += d[i + 1]), (b += d[i + 2]);
      const k = d.length / 4;
      return `rgb(${Math.round(r / k)} ${Math.round(gr / k)} ${Math.round(b / k)})`;
    };
    edgeOf.set(img, { top: avg(0, 0, w, 1), bottom: avg(0, h - 1, w, 1), left: avg(0, 0, 1, h), right: avg(w - 1, 0, 1, h) });
  } catch {
    // a picture from another site can't be read: the frame's paper colour stays
  }
}
function fillEdges() {
  for (const [img, e] of edgeOf) {
    const wide = img.naturalWidth / img.naturalHeight > img.clientWidth / Math.max(1, img.clientHeight);
    img.style.setProperty('--edge', wide ? `linear-gradient(${e.top}, ${e.bottom})` : `linear-gradient(90deg, ${e.left}, ${e.right})`);
  }
}
cards.forEach(({ el }) => {
  const img = el.querySelector('.wcard-shot img');
  if (!img) return;
  const ready = () => (readEdges(img), fillEdges());
  if (img.complete && img.naturalWidth) ready();
  else img.addEventListener('load', ready, { once: true });
});

/* Each card's text comes in line by line the first time it reaches the top of the stack
   (the first card waits until the section is on screen). After that it stays put. */
let seen = false;
cards.forEach((c) => hideLines([...c.text, ...c.whole]));
function showText(i) {
  const c = cards[i];
  if (!seen || !c || c.shown) return;
  c.shown = true;
  revealLines(c.text, { whole: c.whole, delay: 80 });
}
/* Only the top card's video plays, and only while Work is on screen (none with reduced motion). */
let onScreen = false;
function playVideos() {
  cards.forEach(({ video }, i) => {
    if (!video) return;
    if (onScreen && i === top && !reduceMotion.matches) video.play().catch(() => {});
    else video.pause();
  });
}
new IntersectionObserver(([en]) => {
  onScreen = en.isIntersecting;
  playVideos();
}).observe(section);

onFirstView(section.querySelector('.deck'), () => {
  seen = true;
  showText(Math.max(0, top));
}, loaderDone);

/* ---------- Scroll-driven deck ---------- */

let vh = innerHeight;
let cardH = 573;
let restY = 0; // deck top in the "normal" frame: just under the heading
let midY = 0; // deck top once centred
let headLift = 0; // how far the heading travels to leave the screen
let top = -1;
let frame = 0;
let userScrolled = false;

function layout() {
  vh = pin.clientHeight || innerHeight;
  const cs = getComputedStyle(section);
  const navRoom = parseFloat(cs.getPropertyValue('--nav-room')) || 0;
  const gap = parseFloat(cs.getPropertyValue('--card-top')) || 0;
  const max = parseFloat(cs.getPropertyValue('--card-max')) || 573;
  const stack = (n > 1 ? Math.min(n - 1, DEPTH) : 0) * peek();
  // The card is sized to sit centred with its peeking cards; in the first frame it may run off the bottom.
  // All cards share one height: Figma's, or the tallest card's content if that needs more.
  let need = max;
  cards.forEach(({ el }) => {
    el.style.height = 'auto';
    el.classList.add('measuring'); // the phone card counts its picture at Figma's height
    need = Math.max(need, el.offsetHeight);
    el.classList.remove('measuring');
    el.style.height = '';
  });
  cardH = Math.max(320, Math.min(need, vh - navRoom - stack - 32));
  section.style.setProperty('--card-h', `${cardH}px`);
  const headBottom = head.offsetTop + head.offsetHeight;
  restY = headBottom + gap;
  midY = navRoom + Math.max(16, (vh - navRoom - cardH - stack) / 2);
  headLift = headBottom + 40;
  // The track: the intro, then one step of scroll per card, plus a short rest at the end.
  section.style.height = reduceMotion.matches ? '' : `${vh + vh * INTRO + (n - 1) * vh * STEP + vh * 0.25}px`;
  update();
  fillEdges();
}

const ease = (t) => t * t * (3 - 2 * t);

function update() {
  frame = 0;
  if (reduceMotion.matches) return;
  const s = -section.getBoundingClientRect().top;
  const intro = ease(Math.min(1, Math.max(0, s / (vh * INTRO))));
  const p = Math.min(n - 1, Math.max(0, (s - vh * INTRO) / (vh * STEP)));

  // Frame 1 → 2: the heading slides up and away, the deck rises to the middle.
  head.style.transform = `translate3d(0, ${(-intro * headLift).toFixed(1)}px, 0)`;
  head.style.opacity = (1 - Math.max(0, intro - 0.5) / 0.5).toFixed(3);
  const base = restY + (midY - restY) * intro;
  deck.style.transform = `translate3d(0, ${base.toFixed(1)}px, 0)`;

  const pk = peek();
  cards.forEach(({ el }, i) => {
    const d = i - p; // 0 = top of the stack, 1 = next one down, -0.5 = halfway gone
    let y = 0;
    let tilt = 0;
    let scale = 1;
    let opacity = 1;
    if (d >= 0) {
      y = Math.min(d, DEPTH) * pk;
      opacity = d > DEPTH ? Math.max(0, 1 - (d - DEPTH)) : 1; // the next card back fades in as a slot opens
    } else {
      // Frame 3: the top card lifts up towards you and away, fading as it goes.
      // (No blur: blurring a whole card every frame made phones repaint it, torn edges and all.)
      const t = Math.min(-d, 1);
      y = -t * (cardH * 0.55 + base);
      tilt = -t * 12;
      scale = 1 + t * 0.07;
      opacity = t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 0.55);
    }
    // A card resting in the stack stays flat: Safari draws a card in 3D slightly differently, and
    // left a faint ghost around the torn paper. Only a card on its way out tilts and grows.
    el.style.transform =
      d < 0
        ? `translate3d(0, ${y.toFixed(1)}px, 0) rotateX(${tilt.toFixed(2)}deg) scale(${scale.toFixed(4)})`
        : `translate3d(0, ${y.toFixed(1)}px, 0)`;
    el.style.opacity = opacity.toFixed(3);
    el.style.visibility = opacity < 0.01 ? 'hidden' : '';
  });

  // Only the card on top takes the pointer; a soft paper flick each time a new one arrives.
  const now = Math.round(p);
  if (now !== top) {
    if (top !== -1 && userScrolled) play('flick');
    cards.forEach(({ el }, i) => el.classList.toggle('is-top', i === now));
    top = now;
    showText(now);
    playVideos();
  }
}

const schedule = () => {
  if (!frame) frame = requestAnimationFrame(update);
};
addEventListener(
  'scroll',
  () => {
    userScrolled = true;
    schedule();
  },
  { passive: true }
);
/* With smooth wheel scrolling, move the cards in the same frame as the scroll itself, so they
   never trail a frame behind the pinned deck. */
onSmoothScroll(() => {
  userScrolled = true;
  if (frame) cancelAnimationFrame(frame);
  update();
});
/* Phones resize every time the address bar slides in or out. Re-measuring then made the cards
   jump mid-scroll, so only a real change (width, rotation, a big height change) re-lays them out. */
let lastW = innerWidth;
let lastH = innerHeight;
addEventListener('resize', () => requestAnimationFrame(fillEdges));
addEventListener('resize', () => {
  if (innerWidth === lastW && Math.abs(innerHeight - lastH) < 160) return;
  lastW = innerWidth;
  lastH = innerHeight;
  requestAnimationFrame(layout);
});
document.fonts?.ready.then(layout);

function setMode() {
  deck.classList.toggle('is-static', reduceMotion.matches);
  section.classList.toggle('is-static', reduceMotion.matches);
  if (reduceMotion.matches) {
    head.style.transform = head.style.opacity = deck.style.transform = '';
    cards.forEach(({ el }) => {
      el.style.transform = el.style.opacity = el.style.visibility = el.style.filter = '';
      el.classList.add('is-top');
    });
    top = -1;
  }
  layout();
}
reduceMotion.addEventListener('change', setMode);
setMode();

/* ---------- "View case study" pill that follows the cursor ---------- */

for (const { el, cta } of cards) {
  const x = new Spring(0, { damping: 1, response: 0.32 });
  const y = new Spring(0, { damping: 1, response: 0.32 });
  const move = (dt) => {
    const a = x.step(dt);
    const b = y.step(dt);
    cta.style.translate = `${x.value.toFixed(1)}px ${y.value.toFixed(1)}px`;
    return a || b;
  };
  const aim = (e, snap) => {
    const r = el.getBoundingClientRect();
    // The card may be scaled slightly; convert to its own pixels.
    const k = el.offsetWidth / r.width;
    x.target = (e.clientX - r.left) * k + 14;
    y.target = (e.clientY - r.top) * k + 14;
    if (snap) {
      x.value = x.target;
      y.value = y.target;
    }
    tick(move);
  };
  el.addEventListener('pointerenter', (e) => {
    if (!finePointer.matches || e.pointerType !== 'mouse') return;
    aim(e, true);
    el.classList.add('hovering');
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && el.classList.contains('hovering')) aim(e, false);
  });
  el.addEventListener('pointerleave', () => el.classList.remove('hovering'));
}
