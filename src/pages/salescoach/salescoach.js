// AI SalesCoach case study (work/ai-salescoach/). The shared case study script brings the nav,
// footer, back button, word reveals, rise-ins and the "more work" cards; this file adds the
// page's own motion. Everything here plays once and settles, and reduced motion skips straight
// to the end state.
import '../case-study/case-study.js';
import '../../core/smooth.js';
import { play } from '../../core/sound.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));
const ease = (t) => 1 - Math.pow(1 - t, 3);

/* Run fn once, the first time el is well inside the screen. */
function once(el, fn, margin = '0px 0px -5% 0px') {
  if (!el) return;
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.isIntersecting && (io.disconnect(), fn())),
    { rootMargin: margin }
  );
  io.observe(el);
}

/* ---------- Chat home: the conversation types itself out ---------- */
const chat = $('#chatHome');
once(chat, async () => {
  const [ask, typing, reply, chips] = $$('.seq', chat);
  ask.classList.add('is-in');
  await wait(500);
  typing.classList.add('is-in');
  await wait(900);
  typing.remove();
  reply.classList.add('is-in');
  await wait(350);
  chips.classList.add('is-in');
});

/* A chip lights up the module it opens. */
const tiles = $('#modTiles');
let litTimer;
$$('.mchips button', chat).forEach((b) =>
  b.addEventListener('click', () => {
    const tile = $(`.mod[data-mod="${b.dataset.mod}"]`, tiles);
    $$('.mod.lit', tiles).forEach((t) => t.classList.remove('lit'));
    tile?.classList.add('lit');
    play('pop', { gain: 0.5 });
    clearTimeout(litTimer);
    litTimer = setTimeout(() => tile?.classList.remove('lit'), 1800);
  })
);

/* ---------- Decisions: the cards stack as you scroll ----------
   Each card sticks a little lower than the one before, so their tops peek out like a deck,
   and the card underneath settles back as the next one slides over it. A card taller than the
   screen scrolls until its bottom edge is in view and sticks there instead, so nothing on it
   is ever hidden before you've read it. */
const stack = $('#decStack');
const cards = stack ? $$('.dec', stack) : [];
function fitStack() {
  if (!stack) return;
  stack.classList.add('on');
  cards.forEach((c) => {
    c.style.top = '';
    const peek = parseFloat(getComputedStyle(c).top) || 0;
    const fit = innerHeight - c.offsetHeight - 16;
    const tall = fit < peek;
    c.style.top = tall ? fit + 'px' : '';
    c.style.transformOrigin = tall ? '50% 100%' : '';
  });
  depth();
}
/* Measure every card first, then write, once per frame: reading a size between two style
   writes makes the browser redo layout for each card, which is what made scrolling stutter. */
let depthFrame = 0;
function depth() {
  if (!stack || reduce || depthFrame) return;
  depthFrame = requestAnimationFrame(() => {
    depthFrame = 0;
    const sticky = stack.classList.contains('on') && getComputedStyle(cards[0]).position === 'sticky';
    const ps = cards.map((c, i) => {
      const next = cards[i + 1];
      if (!sticky || !next) return 0;
      const stick = Math.max(0, parseFloat(getComputedStyle(next).top) || 0); // a tall card sticks above the screen top
      const y = next.getBoundingClientRect().top;
      return Math.min(1, Math.max(0, (innerHeight - y) / (innerHeight - stick)));
    });
    cards.forEach((c, i) => {
      const p = ps[i];
      c.style.setProperty('--p', p.toFixed(3));
      c.style.transform = p ? `scale(${(1 - 0.045 * p).toFixed(4)})` : '';
    });
  });
}
if (stack) {
  fitStack();
  addEventListener('resize', fitStack);
  addEventListener('load', fitStack); // heights settle once fonts and images are in
  addEventListener('scroll', depth, { passive: true }); // smooth scrolling fires this too
}

/* Decision 1: the profile feeds each module in turn. */
once($('#profFlow'), async () => {
  for (const row of $$('#profFlow p')) {
    row.classList.add('lit');
    await wait(420);
    row.classList.remove('lit');
  }
});

/* Decision 2: switch between Corrective and Flow. */
const modes = $('.modes');
modes?.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-mode]');
  if (!b || b.getAttribute('aria-pressed') === 'true') return;
  $$('button', modes).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  const dv = modes.parentElement;
  $('.mode-c', dv).hidden = b.dataset.mode !== 'c';
  $('.mode-f', dv).hidden = b.dataset.mode !== 'f';
  play('pop', { gain: 0.5 });
});

/* Decision 3: the score counts up and the bars fill; tabs switch the panel. */
const score = $('#scoreCard');
if (score && !reduce) {
  const ring = $('.ring', score), n = $('.sc-n', score), bars = $$('.b2 i', score);
  ring.style.setProperty('--sc', 0);
  n.textContent = '0';
  bars.forEach((b) => (b.style.width = '0%'));
  once(score, () => {
    const t0 = performance.now();
    const tick = (t) => {
      const k = ease(Math.min(1, (t - t0) / 1300));
      ring.style.setProperty('--sc', (80 * k).toFixed(1));
      n.textContent = Math.round(80 * k);
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    bars.forEach((b, i) => setTimeout(() => (b.style.width = b.dataset.w + '%'), 200 + i * 120));
  });
}
const tabs = score ? $$('[role="tab"]', score) : [];
function pick(tab, focus) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    $('#' + t.getAttribute('aria-controls')).hidden = !on;
  });
  if (focus) tab.focus();
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => (pick(t), play('pop', { gain: 0.4 })));
  t.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    pick(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length], true);
  });
});

/* ---------- Desktop: the navigation folds; the SOP follows the conversation ---------- */
const win = $('#deskWin');
$('#foldNav')?.addEventListener('click', (e) => {
  const folded = win.classList.toggle('folded');
  e.currentTarget.setAttribute('aria-expanded', String(!folded));
  e.currentTarget.setAttribute('aria-label', folded ? 'Unfold the navigation' : 'Fold the navigation to icons');
  play('pop', { gain: 0.4 });
});
once(win, async () => {
  const lines = $$('.wmain .seq', win);
  const stage = (k) => $$('#sop span', win).forEach((s) => s.classList.toggle('on', s.dataset.stage === String(k)));
  lines[0].classList.add('is-in');
  await wait(900);
  lines[1].classList.add('is-in');
  stage(1); // asking how they use the phone is discovery
  await wait(900);
  lines[2].classList.add('is-in');
});

/* ---------- The scope, counted ---------- */
$$('.stats .v[data-to]').forEach((el) => {
  const to = Number(el.dataset.to);
  if (reduce) return;
  el.textContent = '0';
  once(el, () => {
    const t0 = performance.now();
    const tick = (t) => {
      const k = ease(Math.min(1, (t - t0) / 1100));
      el.textContent = Math.round(to * k);
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, '0px 0px -10% 0px');
});

/* ---------- Learning: flashcards and quiz (generated by learn.py, edit there) ---------- */
{
  const doc = document, host = document;
  const on = (t, ev, fn, o) => t.addEventListener(ev, fn, o);
  /* Learning (variant): flashcards flip and shuffle, the quiz answers itself. Clicks work everywhere. */
  const fl = $('#flash', host);
  if (fl) {
    const all = $$('.fdata li', fl).map((li) => ({ t: li.dataset.topic, q: li.dataset.q, a: li.dataset.a }));
    const card = $('.fcard', fl), fq = $('.fq', fl), fa = $('.fa', fl), pos = $('.fpos', fl);
    const faces = $$('.ff', fl), tbs = $$('.topics button', fl);
    let deck = all.filter((c) => c.t === 'camera'), k = 0;
    const setFlip = (v) => { card.classList.toggle('flip', v); card.setAttribute('aria-pressed', v); faces[0].setAttribute('aria-hidden', v); faces[1].setAttribute('aria-hidden', !v); };
    const show = () => {
      const c = deck[k], was = card.classList.contains('flip');
      setFlip(false); fq.textContent = c.q; pos.textContent = 'Card ' + (k + 1) + ' of ' + deck.length;
      setTimeout(() => { fa.textContent = c.a; }, was && !reduce ? 300 : 0);
    };
    tbs.forEach((b) => on(b, 'click', () => {
      const t = b.dataset.topic;
      deck = all.filter((c) => t === 'mix' || c.t === t);
      if (t === 'mix') for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
      k = 0; show(); tbs.forEach((x) => x.setAttribute('aria-pressed', x === b));
    }));
    on(card, 'click', () => setFlip(!card.classList.contains('flip')));
    on($('.fnext', fl), 'click', () => { k = (k + 1) % deck.length; show(); });
  }
  const qz = $('#quiz', host);
  if (qz) {
    const qs = $$('.qdata li', qz).map((li) => ({ q: li.dataset.q, o: li.dataset.o.split('|'), ok: +li.dataset.ok, y: li.dataset.y, n: li.dataset.n }));
    const qq = $('.qq', qz), opts = $('.qopts', qz), fb = $('.qfb', qz), nx = $('.qnext', qz), dots = $$('.qdots i', qz);
    let qi = 0;
    const answer = (i) => {
      const c = qs[qi], right = i === c.ok;
      [...opts.children].forEach((x, j) => { x.disabled = true; x.classList.add(j === c.ok ? 'right' : j === i ? 'wrong' : 'dim'); });
      fb.className = 'qfb ' + (right ? 'right' : 'wrong'); fb.textContent = right ? c.y : c.n; fb.hidden = false;
      nx.textContent = qi < qs.length - 1 ? 'Next question' : 'Start again'; nx.hidden = false;
      dots[qi].classList.remove('cur'); dots[qi].classList.add('on');
    };
    const render = () => {
      const c = qs[qi];
      qq.textContent = c.q; opts.textContent = '';
      c.o.forEach((t, i) => { const b = doc.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => answer(i)); opts.appendChild(b); });
      fb.hidden = true; nx.hidden = true;
      dots.forEach((d, i) => { d.classList.toggle('on', i < qi); d.classList.toggle('cur', i === qi); });
    };
    on(nx, 'click', () => { qi = (qi + 1) % qs.length; render(); opts.firstChild.focus({ preventScroll: true }); });
    render();
  }
}
/* ---------- end Learning ---------- */
