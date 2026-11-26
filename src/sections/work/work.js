/* ---------- Work: a stack of case-study postcards ----------
 *
 * The cards sit in a deck, the next ones peeking out underneath. As you scroll,
 * the top card tips back and lifts away, and the one below rises into its place,
 * like flipping through a stack of postcards. The motion is tied 1:1 to scroll,
 * so it can be scrubbed both ways. Reduced motion shows a plain list instead.
 *
 * Content lives in work-data.js.
 */
import { WORK } from './work-data.js';
import { Spring, tick } from '../../core/spring.js';
import { play } from '../../core/sound.js';

const section = document.getElementById('work');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

const DEPTH = 3; // how many cards peek out behind the top one
const PEEK = 14; // px of each card's edge showing below the one in front
const SHRINK = 0.045; // each card further back is this much smaller
const STEP = 0.8; // scroll distance per card, in viewport heights

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pad = (n) => String(n).padStart(2, '0');

/* ---------- Markup ---------- */

function shot(src, i, title) {
  const tilt = ['-2deg', '1.6deg', '-0.8deg'][i % 3];
  const inner = src
    ? `<img src="${esc(src)}" alt="${esc(title)} screen ${i + 1}" loading="lazy" decoding="async" />`
    : `<span class="shot-empty">add a screenshot</span>`;
  return `<figure class="shot" style="--r:${tilt}">${inner}</figure>`;
}

function card(p, i) {
  return `
    <article class="wcard" style="--c:${esc(p.colour)};--ink:${esc(p.ink)};z-index:${WORK.length - i}" aria-labelledby="wc${i}">
      <div class="wcard-top">
        <div>
          <h3 class="wcard-title" id="wc${i}">${esc(p.title)}</h3>
          <p class="wcard-role">${esc(p.role)}</p>
        </div>
        <span class="wcard-num" aria-hidden="true">(${pad(i + 1)})</span>
      </div>
      <p class="wcard-sum">${esc(p.summary)}</p>
      <div class="wcard-foot">
        <div class="wcard-meta">
          <ul class="wcard-tags" aria-label="Skills">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          <a class="wcard-open" href="${esc(p.href)}">View case study <span aria-hidden="true">→</span></a>
        </div>
        <div class="wcard-shots">${p.shots.slice(0, 3).map((s, j) => shot(s, j, p.title)).join('')}</div>
      </div>
      <span class="wcard-cta" aria-hidden="true">View case study <span>→</span></span>
      <span class="wcard-shade" aria-hidden="true"></span>
    </article>`;
}

section.innerHTML = `
  <header class="work-head">
    <p class="work-kicker">postcards from past projects</p>
    <h2 class="work-title" id="workTitle">
      <span class="work-title-soft">Selected work</span>
      <span>Things I have shipped</span>
    </h2>
    <img class="work-arrow" src="/assets/arrow.svg" alt="" aria-hidden="true" />
  </header>
  <div class="deck">
    <div class="deck-stage">${WORK.map(card).join('')}</div>
  </div>`;

const deck = section.querySelector('.deck');
const cards = [...section.querySelectorAll('.wcard')].map((el) => ({
  el,
  shade: el.querySelector('.wcard-shade'),
  cta: el.querySelector('.wcard-cta'),
}));
const n = cards.length;

/* ---------- Scroll-driven deck ---------- */

let vh = innerHeight;
let cardH = 600;
let top = -1;
let frame = 0;
let userScrolled = false;

function layout() {
  vh = innerHeight;
  cardH = cards[0]?.el.offsetHeight || 600;
  deck.style.height = reduceMotion.matches ? '' : `${vh + (n - 1) * vh * STEP + vh * 0.2}px`;
  update();
}

function update() {
  frame = 0;
  if (reduceMotion.matches) return;
  const p = Math.min(n - 1, Math.max(0, -deck.getBoundingClientRect().top / (vh * STEP)));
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
      // Stays solid while it clears the top edge; only fades once it's nearly gone.
      y = -t * (cardH + 80);
      tilt = t * 32;
      scale = 1 - t * 0.06;
      opacity = t < 0.85 ? 1 : 1 - (t - 0.85) / 0.15;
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
