// About page (about/index.html). Shares the nav, postcard sheet and footer street with the home page.
import '../../core/smooth.js';
import '../../sections/nav/nav.js';
import '../../sections/note/note.js';
import '../../sections/footer/footer.js';
import { watchReveals } from '../../core/reveal.js';
import { springEasing, supportsLinear } from '../../core/spring.js';
import { play } from '../../core/sound.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 760px)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

document.documentElement.classList.add('js');

/* Back: if you came here from the home page, go back to exactly where you were on it. */
$('#abBack')?.addEventListener('click', (e) => {
  let fromHome = false;
  try {
    const ref = new URL(document.referrer);
    fromHome = ref.origin === location.origin && !ref.pathname.startsWith('/about');
  } catch {}
  if (fromHome && history.length > 1) {
    e.preventDefault();
    history.back();
  }
});
watchReveals(Promise.resolve());

const bounce = supportsLinear ? springEasing({ damping: 0.62, response: 0.55 }) : { easing: 'cubic-bezier(.34,1.4,.64,1)', duration: 700 };
const settle = supportsLinear ? springEasing({ damping: 0.85, response: 0.6 }) : { easing: 'cubic-bezier(.22,1,.36,1)', duration: 700 };

/* ---------- Things that rise in once they're on screen ---------- */
const appear = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add('is-in'), appear.unobserve(e.target))),
  { rootMargin: '0px 0px -8% 0px' }
);
$$('.ab-appear').forEach((el) => appear.observe(el));

/* ---------- 1. The ID card: drops onto the desk, then gets stamped ---------- */
const card = $('#idCard');
const stamp = $('#idStamp');
if (!reduce.matches) {
  card.animate(
    [{ opacity: 0, transform: 'translateY(-70px) rotate(-9deg) scale(1.04)' }, { opacity: 1, transform: 'rotate(-2.5deg)' }],
    { duration: settle.duration, easing: settle.easing, delay: 250, fill: 'backwards' }
  );
  $('.ab-burst').animate([{ opacity: 0, transform: 'scale(0.4) rotate(-20deg)' }, { opacity: 1, transform: 'none' }], {
    duration: bounce.duration, easing: bounce.easing, delay: 1250, fill: 'backwards',
  });
  stamp.animate(
    [{ opacity: 0, transform: 'translateZ(30px) scale(1.9) rotate(8deg)' }, { opacity: 1, transform: 'translateZ(30px)' }],
    { duration: 380, easing: 'cubic-bezier(.5,0,.75,0)', delay: 1000, fill: 'backwards' }
  ).finished.then(() => {
    play('seal');
    card.animate([{ transform: 'rotate(-2.5deg) translateY(0)' }, { transform: 'rotate(-2.5deg) translateY(3px)' }, { transform: 'rotate(-2.5deg)' }], { duration: 260, easing: 'ease-out', composite: 'replace' });
  });
}
// The card leans towards the pointer, a little.
const stage = $('#cardStage');
if (finePointer.matches && !reduce.matches) {
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    card.classList.add('is-tilting');
    card.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
    card.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`);
  });
  stage.addEventListener('pointerleave', () => {
    card.classList.remove('is-tilting');
    card.style.setProperty('--ry', '0deg');
    card.style.setProperty('--rx', '0deg');
  });
}

/* ---------- The drawing of Pronoy: blinks; hover or tap and he laughs and says "Hi!" ---------- */
const me = $('#me');
const blink = () => {
  me.classList.add('blink');
  setTimeout(() => me.classList.remove('blink'), 150);
  setTimeout(blink, 2600 + Math.random() * 2600);
};
setTimeout(blink, 2200);
let laughTimer = 0;
const laugh = (ms) => {
  me.classList.add('laugh');
  clearTimeout(laughTimer);
  if (ms) laughTimer = setTimeout(() => me.classList.remove('laugh'), ms);
};
me.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && (laugh(), play('pop')));
me.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && me.classList.remove('laugh'));
me.addEventListener('click', (e) => {
  if (e.pointerType === 'mouse') return;
  laugh(1400);
  play('pop');
});
me.setAttribute('data-no-tick', '');

/* ---------- 2. How I work: the track slides sideways while the section holds still ---------- */
const process = $('#process');
const track = $('#track');
const steps = $$('.ab-step', track);
const fill = $('#progressFill');
const dots = $$('#progressDots b');
let dist = 0;
const pinned = () => !phone.matches && !reduce.matches;

function layoutProcess() {
  if (!pinned()) {
    process.style.removeProperty('--pin-h');
    track.style.transform = '';
    dist = 0;
    return;
  }
  dist = Math.max(0, track.scrollWidth - innerWidth);
  process.style.setProperty('--pin-h', `${innerHeight + dist}px`);
}

function drawProcess() {
  if (!pinned() || !dist) return;
  const top = process.getBoundingClientRect().top;
  const p = clamp(-top / dist);
  const x = p * dist;
  track.style.transform = `translate3d(${-x}px, 0, 0)`;
  fill.parentElement.style.setProperty('--p', p.toFixed(4));
  fill.style.transform = `scaleX(${p})`;
  dots.forEach((d, i) => d.classList.toggle('on', p >= i / (dots.length - 1) - 0.02));
  // Cards tilt and dip as they come in from the right and leave on the left, like they ride a line.
  for (const s of steps) {
    const cx = s.offsetLeft + s.offsetWidth / 2 - x;
    const d = clamp((cx - innerWidth / 2) / innerWidth, -1, 1);
    s.style.setProperty('--rot', `${(d * 6).toFixed(2)}deg`);
    s.style.setProperty('--ty', `${(Math.abs(d) * 34).toFixed(1)}px`);
  }
}

/* ---------- 3. Career path: the trail draws down to wherever you've scrolled ---------- */
const trail = $('#trail');
const svg = $('#trailSvg');
const base = $('#trailBase');
const ink = $('#trailInk');
const walker = $('#walker');
const stops = $$('.ab-stop', trail);
const WOB = [-16, 22, -20, 24, -18, 6]; // dots sit a little off centre so the line wanders
let samples = [];
let total = 0;
let dotY = [];

// A smooth curve through the points (Catmull-Rom turned into cubic Béziers).
function smooth(pts) {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

function layoutTrail() {
  const small = phone.matches;
  stops.forEach((s, i) => s.style.setProperty('--wob', `${small ? 0 : WOB[i % WOB.length]}px`));
  const box = trail.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  const centres = stops.map((s) => {
    const r = $('.ab-pin-dot', s).getBoundingClientRect();
    return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
  });
  dotY = centres.map((c) => c[1]);
  // Start above the first stop, swing out between stops, end at the last one.
  const amp = small ? 9 : 64;
  const pts = [[centres[0][0], Math.max(0, centres[0][1] - 90)]];
  centres.forEach((c, i) => {
    pts.push(c);
    const n = centres[i + 1];
    if (n) pts.push([(c[0] + n[0]) / 2 + (i % 2 ? -amp : amp), (c[1] + n[1]) / 2]);
  });
  const d = smooth(pts);
  base.setAttribute('d', d);
  ink.setAttribute('d', d);
  total = ink.getTotalLength();
  ink.style.strokeDasharray = `${total} ${total}`;
  samples = [];
  for (let i = 0; i <= 400; i++) {
    const p = ink.getPointAtLength((i / 400) * total);
    samples.push({ l: (i / 400) * total, x: p.x, y: p.y });
  }
}

function drawTrail() {
  if (!samples.length) return;
  const box = trail.getBoundingClientRect();
  const lineY = reduce.matches ? Infinity : innerHeight * (phone.matches ? 0.74 : 0.62) - box.top; // the "you are here" line, in trail coordinates
  let s = samples[0];
  for (const t of samples) {
    if (t.y > lineY) break;
    s = t;
  }
  if (lineY === Infinity) s = samples[samples.length - 1];
  ink.style.strokeDashoffset = `${total - s.l}`;
  walker.style.transform = `translate(${s.x}px, ${s.y}px)`;
  walker.style.opacity = s.l > 2 && s.l < total - 2 ? 1 : 0;
  // A stop lights up when the line reaches it and goes out again when you scroll back past it.
  stops.forEach((st, i) => {
    const on = dotY[i] <= s.y + 4;
    if (on === st.classList.contains('is-on')) return;
    st.classList.toggle('is-on', on);
    if (on) play('flick', { gain: 0.6 });
  });
}

/* ---------- 4. Away from the screen: photos, hills and chai drift at different speeds ---------- */
const drifters = $$('[data-drift]');
function drawDrift() {
  if (reduce.matches) return;
  for (const el of drifters) {
    const r = el.parentElement.getBoundingClientRect();
    if (r.bottom < -200 || r.top > innerHeight + 200) continue;
    const off = r.top + r.height / 2 - innerHeight / 2;
    el.style.setProperty('--drift', `${(off * +el.dataset.drift).toFixed(1)}px`);
  }
}

/* ---------- One loop for everything scroll-driven ---------- */
let queued = false;
const frame = () => {
  queued = false;
  drawProcess();
  drawTrail();
  drawDrift();
};
const queue = () => {
  if (!queued) (queued = true), requestAnimationFrame(frame);
};
const layout = () => {
  layoutProcess();
  layoutTrail();
  frame();
};
addEventListener('scroll', queue, { passive: true });
let rt = 0;
addEventListener('resize', () => {
  clearTimeout(rt);
  rt = setTimeout(layout, 120);
});
phone.addEventListener('change', layout);
reduce.addEventListener('change', layout);
new ResizeObserver(() => {
  clearTimeout(rt);
  rt = setTimeout(layout, 80);
}).observe(trail);
document.fonts.ready.then(layout);
layout();
