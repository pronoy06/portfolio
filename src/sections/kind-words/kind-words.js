/* ---------- Kind words: a stack of testimonial cards (Figma 279:14529) ----------
 *
 * Three paper cards lie on top of each other at slight angles. "real full" flips
 * the top card over to its cream back, where the rest of the note is. Tap a card and
 * the pile is shuffled like a bundle of letters: the top card slides out, tucks in at
 * the back, and the next one comes to the front (1, 2, 3, then 1 again). Throwing the
 * top card aside (drag, or swipe on a phone) does the same. The arrow keys move
 * through the pile, and Esc turns a card back over.
 */
import { KIND_WORDS } from './kind-words-data.js';
import { Spring, tick } from '../../core/spring.js';
import { play } from '../../core/sound.js';
import { hideLines, revealLines, onFirstView } from '../../core/reveal.js';
import { loaderDone } from '../loader/loader.js';

const section = document.getElementById('kind-words');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Where each depth of the pile sits relative to the top card (Figma offsets and angles).
const SLOTS = [
  { x: 0, y: 0, r: 0 },
  { x: 18, y: -6.5, r: 2.26 },
  { x: 28, y: -16.5, r: -3.45 },
];

function face(p, i) {
  const rest = p.rest.map((t, j) => `<p>${j === 0 ? '<span class="kw-ellip">…</span>' : ''}${esc(t)}</p>`).join('');
  return `
    <article class="kw-card" style="--c:${p.colour}" data-i="${i}" aria-roledescription="testimonial" aria-label="${esc(p.name)}">
      <div class="kw-flip">
        <div class="kw-face kw-front">
          <span class="kw-paper" aria-hidden="true"></span>
          <div class="kw-author">
            <img src="${p.photo}" alt="" width="95" height="95" loading="lazy" decoding="async" />
            <div>
              <p class="kw-name">${esc(p.name)}</p>
              <p class="kw-role">${esc(p.role)}</p>
            </div>
          </div>
          <div class="kw-preview">
            <p class="kw-quote">${esc(p.front)}…</p>
            <button class="kw-more" type="button">real full</button>
          </div>
        </div>
        <div class="kw-face kw-back" aria-hidden="true">
          <span class="kw-paper" aria-hidden="true"></span>
          <p class="kw-back-name">${esc(p.name)}</p>
          <div class="kw-full" data-lenis-prevent>
            ${rest}
          </div>
          <button class="kw-turn" type="button" aria-label="Turn the card back over">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
          </button>
        </div>
      </div>
    </article>`;
}

section.innerHTML = `
  <header class="kw-head">
    <p class="kw-kicker" data-reveal>kind words</p>
    <h2 class="kw-title" id="kwTitle" data-reveal="150">from people I've worked with</h2>
  </header>
  <div class="kw-stage">
    <div class="kw-fit">
    <div class="kw-pile" role="group" aria-labelledby="kwTitle" tabindex="0">
      <img class="kw-burst" src="/assets/fd/doodle-burst.webp" alt="" aria-hidden="true" width="203" height="189" />
      ${KIND_WORDS.map(face).join('')}
    </div>
    </div>
  </div>
  <div class="kw-scraps" aria-hidden="true">
    <span style="--c:#ffffff;--x:-4%;--y:30%;--w:24%;--r:4deg"></span>
    <span style="--c:#658e5f;--x:2%;--y:6%;--w:40%;--r:-3deg"></span>
    <span style="--c:#9d1821;--x:-3%;--y:40%;--w:23%;--r:7deg"></span>
    <span style="--c:#7642df;--x:41%;--y:18%;--w:40%;--r:-4deg"></span>
    <span style="--c:#ffffff;--x:40%;--y:46%;--w:25%;--r:3deg"></span>
    <span style="--c:#085784;--x:84%;--y:0%;--w:24%;--r:-9deg;--z:-1"></span>
    <span style="--c:#eeae46;--x:80%;--y:32%;--w:24%;--r:-6deg"></span>
  </div>`;

const pile = section.querySelector('.kw-pile');
const fitBox = section.querySelector('.kw-fit');
const head = section.querySelector('.kw-head');
const scraps = section.querySelector('.kw-scraps');

/* On tablets and desktops the section is exactly one screen: the pile keeps its Figma size
   (850 × 480) and is scaled down only when the screen is too short for it. On a phone the
   card always stays full size (358 × 545) so it can be read, and the section grows taller
   than the screen instead when it has to (see kind-words.css). */
const phone = matchMedia('(max-width: 760px)');
let k = 1;
function fit() {
  if (phone.matches) {
    k = 1;
  } else {
    const w = pile.offsetWidth;
    const h = pile.offsetHeight;
    // The room the pile may take: the screen less the bar, the heading, the gaps around the pile
    // and the scraps, with a little left over above the heading.
    const cs = getComputedStyle(section);
    const stage = getComputedStyle(fitBox.parentElement);
    const room =
      section.clientHeight -
      parseFloat(cs.paddingTop) -
      head.offsetHeight -
      parseFloat(stage.paddingTop) -
      parseFloat(stage.paddingBottom) -
      scraps.offsetHeight -
      16;
    k = Math.max(0.5, Math.min(1, room / (h + 24), (fitBox.clientWidth - 8) / (w + 30)));
  }
  section.style.setProperty('--kw-k', k.toFixed(4));
}
new ResizeObserver(fit).observe(section);
phone.addEventListener('change', fit);
const cards = [...section.querySelectorAll('.kw-card')].map((el) => ({
  el,
  x: new Spring(0, { damping: 0.82, response: 0.55 }),
  y: new Spring(0, { damping: 0.82, response: 0.55 }),
  r: new Spring(0, { damping: 0.82, response: 0.55 }),
  flip: new Spring(0, { damping: 0.78, response: 0.6 }),
}));
let order = cards.map((_, i) => i); // order[0] is on top

function render() {
  cards.forEach((c) => {
    c.el.style.transform = `translate3d(${c.x.value.toFixed(2)}px, ${c.y.value.toFixed(2)}px, 0) rotate(${c.r.value.toFixed(3)}deg)`;
    c.el.firstElementChild.style.transform = `rotateY(${c.flip.value.toFixed(2)}deg)`;
    const back = c.flip.value > 90;
    const front = c.el.querySelector('.kw-front');
    const rear = c.el.querySelector('.kw-back');
    front.setAttribute('aria-hidden', String(back));
    rear.setAttribute('aria-hidden', String(!back));
    // Hide the face that's turned away. Safari stops honouring backface-visibility once a card
    // has been flipped and turned back, and the back would show through, mirrored.
    front.style.visibility = back ? 'hidden' : '';
    rear.style.visibility = back ? '' : 'hidden';
  });
}
function loop(dt) {
  let moving = false;
  for (const c of cards) for (const s of [c.x, c.y, c.r, c.flip]) if (s.step(dt)) moving = true;
  render();
  return moving;
}
const go = () => (reduce.matches ? (cards.forEach((c) => [c.x, c.y, c.r, c.flip].forEach((s) => (s.value = s.target))), render()) : tick(loop));

function settle() {
  order.forEach((i, depth) => {
    const c = cards[i];
    const s = SLOTS[Math.min(depth, SLOTS.length - 1)];
    c.x.target = s.x;
    c.y.target = s.y;
    c.r.target = s.r;
    c.el.style.zIndex = String(cards.length - depth);
    c.el.classList.toggle('is-top', depth === 0);
    c.el.querySelectorAll('button').forEach((b) => (b.tabIndex = depth === 0 ? 0 : -1));
  });
  showFront(cards[order[0]]);
  go();
}

/* Text comes in line by line: a card's front the first time it reaches the top of the
   pile (once the section is on screen), its back the first time it is turned over. */
let seen = false;
const front = (c) => ['.kw-name', '.kw-role', '.kw-quote'].map((s) => c.el.querySelector(s));
const back = (c) => [c.el.querySelector('.kw-back-name'), ...c.el.querySelectorAll('.kw-full p')];
cards.forEach((c) => {
  hideLines([...front(c), c.el.querySelector('.kw-more')]);
  hideLines(back(c));
});
function showFront(c) {
  if (!seen || c.frontShown) return;
  c.frontShown = true;
  revealLines(front(c), { whole: [c.el.querySelector('.kw-more')], delay: 120 });
}
function showBack(c) {
  if (c.backShown) return;
  c.backShown = true;
  revealLines(back(c), { delay: 260, step: 60 });
}
onFirstView(pile, () => {
  seen = true;
  showFront(cards[order[0]]);
}, loaderDone);

function setFlip(c, on) {
  if (on) showBack(c);
  c.flip.target = on ? 180 : 0;
  play('slide');
  go();
}

/* Send the top card to the bottom (dir = 1) or pull the bottom one to the top (dir = -1). */
function cycle(dir = 1, fromX = 0) {
  const top = cards[order[0]];
  if (dir > 0) {
    top.flip.target = 0;
    order = [...order.slice(1), order[0]];
    // it passes behind the others as it lands
    top.el.style.zIndex = '0';
    if (fromX) top.x.value = fromX;
  } else {
    order = [order[order.length - 1], ...order.slice(0, -1)];
    cards[order[0]].flip.target = 0;
  }
  play('whoosh', { gain: 0.45 });
  settle();
}

/* Tap: the top card slides down out of the pile, then tucks in behind the others
   while the next card moves up to the front. */
let shuffling = false;
function shuffle() {
  if (shuffling) return;
  const top = cards[order[0]];
  top.flip.target = 0;
  order = [...order.slice(1), order[0]];
  play('whoosh', { gain: 0.45 });
  if (reduce.matches) return settle();
  shuffling = true;
  top.x.target = 34;
  top.y.target = top.el.offsetHeight * 0.58;
  top.r.target = 5;
  go();
  setTimeout(() => {
    top.el.style.zIndex = '0'; // it passes behind the others on the way back in
    settle();
    shuffling = false;
  }, 280);
}

/* ---------- Dragging the top card ---------- */
let drag = null;
let dragged = false; // a drag ends with a click event; don't count it as a tap
pile.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.kw-card');
  if (!el || e.target.closest('button') || e.button > 0) return;
  // scrolling a long note on the back of a card shouldn't drag the card
  if (e.target.closest('.kw-full')) return;
  const c = cards[+el.dataset.i];
  if (c !== cards[order[0]]) return; // tapping a card underneath is handled on click
  drag = { c, x0: e.clientX, y0: e.clientY, bx: c.x.value, by: c.y.value, moved: false, hist: [{ x: e.clientX, t: e.timeStamp }] };
  el.setPointerCapture(e.pointerId);
});
pile.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x0;
  const dy = e.clientY - drag.y0;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = true;
  drag.c.el.classList.add('dragging');
  drag.c.x.value = drag.c.x.target = drag.bx + dx / k;
  drag.c.y.value = drag.c.y.target = drag.by + (dy * 0.4) / k;
  drag.c.r.value = drag.c.r.target = dx * 0.03;
  drag.hist.push({ x: e.clientX, t: e.timeStamp });
  if (drag.hist.length > 5) drag.hist.shift();
  render();
});
const endDrag = (e) => {
  if (!drag) return;
  const { c, moved, hist } = drag;
  drag = null;
  dragged = moved;
  c.el.classList.remove('dragging');
  if (!moved) return;
  const h0 = hist[0];
  const v = (e.clientX - h0.x) / Math.max(0.016, (e.timeStamp - h0.t) / 1000);
  const dx = c.x.value;
  const w = c.el.offsetWidth;
  if (Math.abs(dx) > w * 0.22 || Math.abs(v) > 700) {
    // thrown: slide out past the edge, then tuck under the pile
    c.x.velocity = v * 0.4;
    cycle(1, dx);
  } else {
    settle();
  }
};
pile.addEventListener('pointerup', endDrag);
pile.addEventListener('pointercancel', endDrag);

pile.addEventListener('click', (e) => {
  const more = e.target.closest('.kw-more');
  const turn = e.target.closest('.kw-turn');
  const el = e.target.closest('.kw-card');
  if (!el) return;
  const c = cards[+el.dataset.i];
  if (more) return setFlip(c, true);
  if (turn) return setFlip(c, false);
  if (dragged) return void (dragged = false);
  // a turned-over card is being read: only its turn button acts
  if (cards[order[0]].flip.target > 90) return;
  shuffle();
});
pile.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') (e.preventDefault(), shuffle());
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') (e.preventDefault(), cycle(-1));
  else if (e.key === 'Escape') setFlip(cards[order[0]], false);
});

settle();
