/* ---------- Work: a stack of case-study postcards ----------
 *
 * The cards sit in a deck, the next ones peeking out underneath. As you scroll,
 * the top card tips back and lifts away, and the one below rises into its place,
 * like flipping through a stack of postcards. The motion is tied 1:1 to scroll,
 * so it can be scrubbed both ways. Reduced motion shows a plain list instead.
 *
 * Content lives in case-studies/*.md (edited with Pages CMS, read by scripts/vite-work.mjs).
 * Card look: Figma Final Design (279:14662).
 */
import { WORK } from 'virtual:work';
import { Spring, tick } from '../../core/spring.js';
import { play } from '../../core/sound.js';
import { hideLines, revealLines, onFirstView } from '../../core/reveal.js';
import { loaderDone } from '../loader/loader.js';

const section = document.getElementById('work');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

const DEPTH = 3; // how many cards peek out behind the top one
const PEEK = 14; // px of each card's edge showing below the one in front
const SHRINK = 0.045; // each card further back is this much smaller
const STEP = 0.8; // scroll distance per card, in viewport heights

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* ---------- Markup (Figma 279:14665 desktop card, 245:20063 phone card) ---------- */

// The card's picture: a video plays muted on a loop (only while its card is on top); an image just sits.
function media(p) {
  if (!p.media) return '';
  if (p.mediaKind === 'video')
    return `<video src="${esc(p.media)}" muted loop playsinline preload="metadata" aria-label="${esc(p.mediaAlt || p.title)}"></video>`;
  return `<img src="${esc(p.media)}" alt="${esc(p.mediaAlt)}" loading="lazy" decoding="async" />`;
}

function card(p, i) {
  const logo = p.logo ? `<img class="wchip-logo" src="${esc(p.logo)}" alt="" width="20" height="20" />` : '';
  return `
    <article class="wcard" style="--c:${esc(p.colour)};z-index:${WORK.length - i}" aria-labelledby="wc${i}">
      <span class="wcard-paper" aria-hidden="true"></span>
      <div class="wcard-head">
        <span class="wchip">${logo}<span>${esc(p.label)}</span></span>
        <h3 class="wcard-title" id="wc${i}">${esc(p.title)}</h3>
      </div>
      <div class="wcard-body">
        <p class="wcard-sum">${esc(p.summary)}</p>
        <ul class="wcard-tags" aria-label="Areas">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      </div>
      <figure class="wcard-shot">${media(p)}</figure>
      ${
        p.link
          ? `<a class="wcard-open" href="${esc(p.link)}"${p.external ? ' target="_blank" rel="noopener"' : ''}><span class="wcard-pill">View case study <span aria-hidden="true">→</span></span></a>
      <span class="wcard-cta" aria-hidden="true">View case study <span>→</span></span>`
          : ''
      }
      <span class="wcard-shade" aria-hidden="true"></span>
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

const deck = section.querySelector('.deck');
const cards = [...section.querySelectorAll('.wcard')].map((el) => ({
  el,
  shade: el.querySelector('.wcard-shade'),
  cta: el.querySelector('.wcard-cta'),
  video: el.querySelector('.wcard-shot video'),
  text: [el.querySelector('.wcard-title'), el.querySelector('.wcard-sum')],
  whole: [el.querySelector('.wcard-tags')],
  shown: false,
}));
const n = cards.length;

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
let cardH = 600;
let top = -1;
let frame = 0;
let userScrolled = false;

function layout() {
  vh = innerHeight;
  cardH = cards[0]?.el.offsetHeight || 600;
  // The track: one screen to arrive, then one step of scroll per card, plus a short rest at the end.
  section.style.height = reduceMotion.matches ? '' : `${vh + (n - 1) * vh * STEP + vh * 0.25}px`;
  update();
}

function update() {
  frame = 0;
  if (reduceMotion.matches) return;
  const p = Math.min(n - 1, Math.max(0, -section.getBoundingClientRect().top / (vh * STEP)));
  const lift = (cardH * SHRINK) / 2 + PEEK; // the drop that leaves PEEK px showing after shrinking

  cards.forEach(({ el, shade }, i) => {
    const d = i - p; // 0 = top of the stack, 1 = next one down, -0.5 = halfway gone
    let y = 0;
    let tilt = 0;
    let scale = 1;
    let opacity = 1;
    let dim = 0;
    if (d >= 0) {
      const k = Math.min(d, DEPTH);
      y = k * lift;
      scale = 1 - k * SHRINK;
      dim = k * 0.14;
      opacity = d > DEPTH ? 0 : 1;
    } else {
      const t = Math.min(-d, 1);
      // Tips back and slides up under the heading (the stage clips it there), fading as it goes.
      y = -t * (cardH * 0.9);
      tilt = t * 32;
      scale = 1 - t * 0.06;
      opacity = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45;
    }
    el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) rotateX(${tilt.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
    el.style.opacity = opacity.toFixed(3);
    el.style.visibility = opacity < 0.01 ? 'hidden' : '';
    shade.style.opacity = dim.toFixed(3);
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
addEventListener('resize', () => requestAnimationFrame(layout));

function setMode() {
  deck.classList.toggle('is-static', reduceMotion.matches);
  section.classList.toggle('is-static', reduceMotion.matches);
  if (reduceMotion.matches) {
    cards.forEach(({ el, shade }) => {
      el.style.transform = el.style.opacity = el.style.visibility = shade.style.opacity = '';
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
  if (!cta) continue; // a card with no link has nothing to follow the cursor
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
