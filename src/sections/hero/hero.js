import { Spring, tick, springEasing, supportsLinear, project, rubberband } from '../../core/spring.js';
import { scrollToY } from '../../core/smooth.js';
import { loaderDone } from '../loader/loader.js';
import { play as sfx } from '../../core/sound.js';
import { revealWords } from '../../core/reveal.js';

const root = document.documentElement;
const stage = document.getElementById('stage');
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

/* ---------- Spring curves shared with CSS ---------- */

const curves = {
  soft: springEasing({ damping: 1, response: 0.75 }), // calm, no overshoot
  settle: springEasing({ damping: 0.86, response: 0.7 }), // object placed on a table
  bouncy: springEasing({ damping: 0.62, response: 0.5 }), // small physical pop
  thunk: springEasing({ damping: 0.58, response: 0.34 }), // rubber stamp
};
if (supportsLinear) {
  root.style.setProperty('--spring', curves.soft.easing);
  root.style.setProperty('--spring-dur', `${curves.soft.duration}ms`);
  root.style.setProperty('--spring-bouncy', curves.bouncy.easing);
  root.style.setProperty('--spring-bouncy-dur', `${curves.bouncy.duration}ms`);
}
const ease = (name) => (supportsLinear ? curves[name].easing : 'cubic-bezier(0.22, 1, 0.36, 1)');
const dur = (name) => (supportsLinear ? curves[name].duration : 900);

/* ---------- Stage scaling ---------- */

let stageScale = 1;
function cssNum(name) {
  return parseFloat(getComputedStyle(root).getPropertyValue(name));
}
function fitStage() {
  const w = cssNum('--stage-w');
  const h = cssNum('--stage-h');
  const mobile = w < 600;
  const vw = root.clientWidth;
  const vh = root.clientHeight;
  // Figma keeps the composition at 1:1 on large screens (the "large desktop" frame just adds margin).
  stageScale = Math.min(vw / w, vh / h, mobile ? 1.4 : 1);
  root.style.setProperty('--stage-scale', stageScale);
  if (typeof opened !== 'undefined' && opened) {
    computeFocus();
    renderCard();
  }
}

/* ---------- Line-art pattern on the postcard ---------- */
// The pattern is ~750 filled shapes. We inline it, trace each shape's outline
// like a pen (outer frame first, then the cells from the edges in toward the
// centre), and let the colour flood in behind the line.

let patternEl = null;
async function inlinePattern() {
  const img = $('.pattern');
  try {
    const svgText = await (await fetch(img.currentSrc || img.src)).text();
    const wrap = document.createElement('span');
    wrap.className = 'pattern';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = svgText;
    const svg = wrap.querySelector('svg');
    if (!svg) return;
    svg.removeAttribute('style');
    img.replaceWith(wrap);
    patternEl = wrap;
  } catch {
    /* keep the <img> — it still renders the pattern, just without the drawing */
  }
}

function drawPattern(startDelay) {
  if (!patternEl) {
    play($('.pattern'), { opacity: 0 }, { delay: startDelay, curve: 'soft' });
    return;
  }
  const W = 222;
  const H = 262.8;
  const half = Math.min(W, H) / 2;
  let last = 0;
  for (const p of patternEl.querySelectorAll('path')) {
    const b = p.getBBox();
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    const frame = b.width * b.height > W * H * 0.5; // the big grid that holds every cell
    const fromEdge = Math.min(cx, W - cx, cy, H - cy) / half; // 0 at the border → 1 at the centre
    const delay = startDelay + (frame ? 0 : 160 + fromEdge * 1100 + Math.random() * 140);
    const len = frame ? 1500 : 650 + Math.min(500, (b.width + b.height) * 6);
    p.setAttribute('pathLength', '1');
    p.setAttribute('stroke', p.getAttribute('fill'));
    p.style.setProperty('--d', `${delay | 0}ms`);
    p.style.setProperty('--len', `${len | 0}ms`);
    last = Math.max(last, delay + len * 0.7 + 700);
  }
  patternEl.classList.add('drawing');
  // Hand back to the plain, static SVG once everything has filled in.
  setTimeout(() => {
    patternEl.classList.remove('drawing');
    for (const p of patternEl.querySelectorAll('path')) {
      p.removeAttribute('stroke');
      p.removeAttribute('pathLength');
      p.removeAttribute('style');
    }
  }, last + 100);
}

/* ---------- Intro choreography ---------- */

function play(el, from, { delay = 0, curve = 'settle', duration, to = {} } = {}) {
  if (!el) return;
  const final = { transform: 'none', opacity: 1, filter: 'none', clipPath: 'inset(0 0 0 0)', ...to };
  const keys = Object.keys(from);
  const end = Object.fromEntries(keys.map((k) => [k, final[k]]));
  el.animate([from, end], {
    duration: duration ?? dur(curve),
    easing: ease(curve),
    delay,
    fill: 'backwards',
  });
}

function intro() {
  if (reduceMotion.matches) {
    $$('.in').forEach((el, i) => play(el, { opacity: 0 }, { delay: i * 30, duration: 400, curve: 'soft' }));
    root.classList.remove('preload');
    return;
  }

  const o = (id) => $(`#${id} .in`);
  play(o('mountains'), { opacity: 0, transform: 'translateY(46px) scale(0.97)', filter: 'blur(8px)' }, { delay: 0, curve: 'soft' });
  play(o('card'), { opacity: 0, transform: 'translateY(80px) rotate(4deg) scale(0.9)' }, { delay: 140 });
  play(o('photo1'), { opacity: 0, transform: 'translate(-110px, 40px) rotate(-16deg)' }, { delay: 420 });
  play(o('photo2'), { opacity: 0, transform: 'translate(-90px, 70px) rotate(-10deg)' }, { delay: 520 });
  play(o('chai'), { opacity: 0, transform: 'translate(90px, 40px) rotate(9deg)' }, { delay: 480 });
  play(o('postbox'), { opacity: 0, transform: 'translate(40px, 60px) rotate(8deg) scale(0.92)' }, { delay: 760, curve: 'bouncy' });
  play(o('flags'), { opacity: 0, transform: 'translate(-24px, -50px) rotate(-7deg)' }, { delay: 560, curve: 'bouncy' });
  play(o('strip'), { opacity: 0, transform: 'translateY(26px)', clipPath: 'inset(0 100% 0 0)' }, { delay: 660 });
  play(o('social'), { opacity: 0, transform: 'translateY(14px)' }, { delay: 1100, curve: 'soft' });
  play(o('resume'), { opacity: 0, transform: 'translateY(20px) rotate(8deg) scale(0.8)' }, { delay: 900, curve: 'bouncy' });
  play(o('folder'), { opacity: 0, transform: 'scale(0.55) rotate(-12deg)' }, { delay: 860, curve: 'bouncy' });
  // Handwriting: wipe the hint on left→right, then draw the arrow from its tail to its head.
  play(o('tap'), { opacity: 1, clipPath: 'inset(-20% 100% -20% 0)' }, { delay: 1250, duration: 900, curve: 'soft', to: { clipPath: 'inset(-20% 0% -20% 0)' } });
  play(o('arrow'), { opacity: 1, clipPath: 'inset(-20% 0 -20% 100%)' }, { delay: 1900, duration: 700, curve: 'soft', to: { clipPath: 'inset(-20% 0 -20% 0%)' } });

  // Inside the postcard
  drawPattern(560);
  $$('.hello .line').forEach((el, i) => revealWords(el, { delay: 720 + i * 140 }));
  ['.stamp-open', '.stamp-designer', '.stamp-exp'].forEach((sel, i) =>
    play($(sel), { opacity: 0, transform: 'scale(1.8) rotate(-9deg)' }, { delay: 1000 + i * 150, curve: 'thunk' })
  );
  $$('.strip-row > *, .logos > *').forEach((el, i) =>
    play(el, { opacity: 0, transform: 'translateY(8px)' }, { delay: 860 + i * 55, curve: 'soft' })
  );

  root.classList.remove('preload');
  setTimeout(() => {
    if (!flipped) $('#arrow .rot').classList.add('arrow-nudge');
  }, 3200);
}

/* ---------- Depth parallax ---------- */

const layers = $$('.obj[data-depth]').map((el) => ({ el, depth: parseFloat(el.dataset.depth) }));
const px = new Spring(0, { damping: 1, response: 0.9 });
const py = new Spring(0, { damping: 1, response: 0.9 });
function renderParallax() {
  for (const { el, depth } of layers) {
    if (!depth) continue;
    el.style.translate = `${(px.value * depth * 16).toFixed(2)}px ${(py.value * depth * 10).toFixed(2)}px`;
  }
}
function parallaxLoop(dt) {
  const a = px.step(dt);
  const b = py.step(dt);
  renderParallax();
  return a || b;
}
addEventListener(
  'pointermove',
  (e) => {
    if (!finePointer.matches || reduceMotion.matches || e.pointerType !== 'mouse') return;
    px.target = (e.clientX / root.clientWidth) * 2 - 1;
    py.target = (e.clientY / root.clientHeight) * 2 - 1;
    tick(parallaxLoop);
  },
  { passive: true }
);
document.addEventListener('pointerleave', () => {
  px.target = 0;
  py.target = 0;
  tick(parallaxLoop);
});

/* ---------- Postcard → envelope → letter ---------- */
//
// Tap the postcard: it glides to the centre while turning over, the envelope
// flap folds up, and the letter slides out of the pocket and comes forward.
// Every step is a spring, so a tap mid-way simply reverses from where it is.

const cardObj = $('#card');
const card = $('#card .card');
const card3d = $('#card3d');
const front = $('#cardFront');
const back = $('#cardBack');
const letter = $('#letter');
const letterClip = $('#letterClip');
const letterClose = $('#letterClose');
const scrim = $('#scrim');
const flapFront = $('.env-flap-front');
const flapShade = $('.flap-shade');
const flapBack = $('.env-flap-back');
const envClosed = $('.env-closed');
const innerLayers = [$('.env-base'), $('.env-pocket'), flapBack, letterClip];

const LETTER_IN = 30; // letter top (card px) while tucked inside the envelope
const LETTER_OUT = -244; // final resting top, from the Figma "back with letter" frame (237:10662)
const LETTER_PEAK = -268; // pulled slightly higher before it's laid in front
// On a phone the letter is laid out for reading and grows taller, so where it rests is worked
// out from its height (see computeFocus). Its foot stays over the envelope, above the clip line.
const PHONE_FOOT = 330;
let letterOut = LETTER_OUT;
let letterPeak = LETTER_PEAK;

const rx = new Spring(0, { damping: 1, response: 0.45 });
const ry = new Spring(0, { damping: 1, response: 0.45 });
const lift = new Spring(1, { damping: 1, response: 0.4 });
const flip = new Spring(0, { damping: 0.86, response: 0.85 }); // degrees
const focus = new Spring(0, { damping: 1, response: 0.85 }); // 0 = on the table, 1 = centred
const flap = new Spring(0, { damping: 0.9, response: 0.6 }); // 0 closed → 1 open
const letterY = new Spring(LETTER_IN, { damping: 0.92, response: 0.7 });

let opened = false; // what the user asked for
let run = 0; // sequence token; bumping it cancels the running sequence
let focusTarget = { dx: 0, dy: 0, s: 1, r: 0 };
let flipped = false; // kept for the arrow nudge
let envAssetsLoaded = false;

function loadEnvelopeAssets() {
  if (envAssetsLoaded) return;
  envAssetsLoaded = true;
  $$('img[data-src]', back).forEach((img) => {
    img.src = img.dataset.src;
    img.removeAttribute('data-src');
  });
}

function computeFocus() {
  const cs = getComputedStyle(cardObj);
  const cx = parseFloat(cs.getPropertyValue('--cx'));
  const cy = parseFloat(cs.getPropertyValue('--cy'));
  const objScale = parseFloat(cs.getPropertyValue('--s')) || 1;
  const baseRot = parseFloat(getComputedStyle(card).getPropertyValue('--r')) || 0;
  const W = cssNum('--stage-w');
  const H = cssNum('--stage-h');
  let visual;
  let top = LETTER_OUT;
  // The stage is scaled to fit the screen, and on screens with a different shape it doesn't
  // fill it (a short phone, a 4:3 tablet). The open letter is sized against the real screen,
  // in stage px, so it can use all of it.
  const SW = root.clientWidth / stageScale;
  const SH = root.clientHeight / stageScale;
  if (W < 600) {
    // Phone: the envelope fills the width, and the letter's text is sized up by exactly what
    // that shrinks it by, so it reads at the site's phone sizes (--lk in hero.css).
    visual = Math.min(1 / stageScale, (SW - 24) / 615);
    root.classList.add('letter-phone');
    // Text at the site's phone size (16px) if the letter then fits the screen's height;
    // on short phones step the text down a little rather than shrinking the whole letter.
    let h = 0;
    for (let px = 16; px >= 13; px -= 0.5) {
      letter.style.setProperty('--lk', ((px / 16) / (visual * stageScale)).toFixed(4));
      h = letter.offsetHeight;
      if ((346 - (PHONE_FOOT - h)) * visual <= SH - 40) break;
    }
    top = PHONE_FOOT - h;
    // Still too tall at 13px (a tiny screen): shrink the whole letter to fit.
    visual = Math.min(visual, (SH - 40) / (346 - top));
    letterOut = top;
    letterPeak = top - 24;
  } else {
    root.classList.remove('letter-phone');
    letter.style.removeProperty('--lk');
    // Letter + open envelope span from y = -244 to 346 (590px tall). At full size the text is
    // 14px; where the stage is scaled down (tablets, small laptops) zoom the letter back up to
    // that, as far as the screen allows.
    const fit = Math.min((SW - 32) / 615, (SH - 70) / 590);
    visual = Math.min(fit, Math.max(1, 1 / stageScale));
    letterOut = LETTER_OUT;
    letterPeak = LETTER_PEAK;
  }
  // Centre the letter + envelope (top .. 346) on screen; the card's own centre is at y = 173.
  const shift = 173 - (top + 346) / 2;
  focusTarget = {
    s: visual / objScale,
    dx: (W / 2 - cx) / objScale,
    dy: (H / 2 + shift * visual - cy) / objScale,
    r: -baseRot,
  };
  if (opened && letterY.target < 0) letterY.target = letterOut;
}

function renderCard() {
  unsettleSharp();
  const f = flip.value;
  const arc = Math.sin((Math.min(Math.max(f, 0), 180) / 180) * Math.PI);
  const s = lift.value + arc * 0.05;
  card3d.style.transform = `rotateX(${rx.value.toFixed(3)}deg) rotateY(${(ry.value + f).toFixed(3)}deg) scale(${s.toFixed(4)})`;
  const showBack = f + ry.value > 90;
  front.style.visibility = showBack ? 'hidden' : 'visible';
  back.style.visibility = showBack ? 'visible' : 'hidden';

  const k = focus.value;
  card.style.translate = `${(focusTarget.dx * k).toFixed(2)}px ${(focusTarget.dy * k).toFixed(2)}px`;
  card.style.rotate = `calc(var(--r) + ${(focusTarget.r * k).toFixed(3)}deg)`;
  card.style.scale = (1 + (focusTarget.s - 1) * k).toFixed(4);
  scrim.style.opacity = Math.min(1, Math.max(0, k)).toFixed(3);

  // Flap fold: scaleY reads as a rotation around the top edge.
  const p = Math.min(1, Math.max(0, flap.value));
  const c = Math.cos(Math.PI * p);
  flapFront.style.transform = `scaleY(${Math.max(0, c).toFixed(4)})`;
  flapFront.style.visibility = p < 0.5 ? 'visible' : 'hidden';
  flapShade.style.opacity = (Math.sin(Math.PI * p) * 0.9).toFixed(3);
  flapBack.style.transform = `scaleY(${Math.max(0, -c).toFixed(4)})`;
  const sealed = p < 0.004;
  envClosed.style.visibility = sealed ? 'visible' : 'hidden';
  // While sealed, only the closed-envelope image shows (no sliver of lining above it).
  for (const el of innerLayers) el.style.visibility = sealed ? 'hidden' : '';

  letter.style.transform = `translate3d(0, ${letterY.value.toFixed(2)}px, 0)`;
}

function cardLoop(dt) {
  const moving = [rx, ry, lift, flip, focus, flap, letterY].map((s) => s.step(dt)).some(Boolean);
  renderCard();
  if (!moving) settleSharp();
  return moving;
}

/* While the card moves it lives on GPU layers, which Chrome paints once and then stretches.
   The open letter is zoomed up ~1.4×, so a stretched picture reads blurry. Once everything has
   come to rest, drop the 3D flip, the layer hints and the wipe mask, so the text is redrawn
   sharp at its real size. renderCard() puts it all back as soon as anything moves again. */
let sharp = false;
function settleSharp() {
  if (!opened || Math.abs(flip.value - 180) > 0.5 || Math.abs(rx.value) > 0.05 || Math.abs(ry.value) > 0.05) return;
  sharp = true;
  card3d.style.transform = `scale(${lift.value.toFixed(4)})`;
  card3d.style.transformStyle = 'flat';
  card3d.style.willChange = 'auto';
  back.style.transform = 'none';
  letter.style.willChange = 'auto';
  letter.style.transform = `translate(0, ${Math.round(letterY.value)}px)`;
  letter.style.maskImage = letter.style.webkitMaskImage = 'none';
}
function unsettleSharp() {
  if (!sharp) return;
  sharp = false;
  card3d.style.transformStyle = card3d.style.willChange = '';
  back.style.transform = '';
  letter.style.willChange = '';
  letter.style.maskImage = letter.style.webkitMaskImage = '';
}

/** Resolve once `cond()` is true (checked every frame), or false if the sequence was superseded. */
function until(token, cond) {
  return new Promise((resolve) => {
    tick(() => {
      if (token !== run) return resolve(false), false;
      if (cond()) return resolve(true), false;
      return true;
    });
  });
}

function setInteractive(open) {
  front.setAttribute('aria-expanded', String(open));
  back.setAttribute('aria-hidden', String(!open));
  $$('a, button', back).forEach((el) => (el.tabIndex = open ? 0 : -1));
  front.tabIndex = open ? -1 : 0;
}

function placeLetter(inFront) {
  if (inFront === letterClip.classList.contains('in-front')) return Promise.resolve();
  return new Promise((resolve) => {
    if (inFront) {
      // Come forward over the pocket, revealing the lower half with a soft wipe.
      letter.classList.remove('revealing');
      letter.style.setProperty('--reveal', '52%');
      letterClip.classList.add('in-front');
      void letter.offsetWidth;
      letter.classList.add('revealing');
      letter.style.setProperty('--reveal', '120%');
      setTimeout(resolve, 260);
    } else {
      // Fade the lower half away, then slip back behind the pocket unnoticed.
      letter.classList.add('revealing');
      letter.style.setProperty('--reveal', '52%');
      setTimeout(() => {
        letterClip.classList.remove('in-front');
        letter.classList.remove('revealing');
        letter.style.setProperty('--reveal', '120%');
        resolve();
      }, 380);
    }
  });
}

async function openEnvelope() {
  const token = ++run;
  opened = true;
  flipped = true;
  // The letter is laid out against the first screen, so bring it fully into view and hold the page still.
  if (scrollY > 0) scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  root.classList.add('letter-open');
  loadEnvelopeAssets();
  computeFocus();
  document.body.classList.add('flipped');
  $('#arrow .rot').classList.remove('arrow-nudge');
  cardObj.classList.add('focused');
  scrim.classList.add('on');
  card.classList.remove('lifted');
  rx.target = ry.target = 0;
  lift.target = 1;
  setInteractive(true);

  if (reduceMotion.matches) return snapTo(true);

  focus.target = 1;
  flip.target = 180;
  sfx('whoosh', { gain: 0.6 });
  tick(cardLoop);
  if (!(await until(token, () => flip.value > 160))) return;
  flap.target = 1;
  sfx('flapOpen');
  if (!(await until(token, () => flap.value > 0.92))) return;
  letterY.configure({ damping: 0.92, response: 0.9 });
  letterY.target = letterPeak;
  sfx('slide');
  // The letter's words settle in as it slides out of the envelope.
  revealWords($('.letter-hi'), { delay: 260 });
  $$('.letter-body p').forEach((p, i) => revealWords(p, { delay: 420 + i * 500, stagger: 18, spread: 900 }));
  if (!(await until(token, () => letterY.value < letterPeak + 26))) return;
  await placeLetter(true);
  if (token !== run) return;
  letterY.configure({ damping: 0.78, response: 0.5 });
  letterY.target = letterOut;
  tick(cardLoop);
  wakeMe(true);
  $('.btn-work', back).focus({ preventScroll: true });
}

async function closeEnvelope() {
  const token = ++run;
  opened = false;
  root.classList.remove('letter-open');
  wakeMe(false);
  setInteractive(false);
  if (reduceMotion.matches) return snapTo(false);

  if (letterClip.classList.contains('in-front')) {
    letterY.configure({ damping: 0.9, response: 0.45 });
    letterY.target = letterPeak;
    tick(cardLoop);
    await placeLetter(false);
    if (token !== run) return;
  }
  letterY.configure({ damping: 1, response: 0.55 });
  letterY.target = LETTER_IN;
  sfx('slide');
  tick(cardLoop);
  if (!(await until(token, () => letterY.value > LETTER_IN - 120))) return;
  flap.target = 0;
  sfx('flapClose');
  if (!(await until(token, () => flap.value < 0.1))) return;
  flip.target = 0;
  focus.target = 0;
  document.body.classList.remove('flipped');
  if (!(await until(token, () => focus.value < 0.02))) return;
  cardObj.classList.remove('focused');
  scrim.classList.remove('on');
  front.focus({ preventScroll: true });
}

/* The drawing of Pronoy on the letter says hi, blinks now and then, and laughs on hover. */
const me = $('.letter-me');
let blinkTimer = 0;
function wakeMe(on) {
  clearTimeout(blinkTimer);
  letter.classList.toggle('awake', on);
  me.classList.remove('blink', 'laugh');
  if (!on || reduceMotion.matches) return;
  const blink = () => {
    me.classList.add('blink');
    setTimeout(() => me.classList.remove('blink'), 150);
    blinkTimer = setTimeout(blink, 2600 + Math.random() * 2600);
  };
  blinkTimer = setTimeout(blink, 2400);
}
// Only hovering the drawing itself makes him laugh and say "Hi!", not the whole letter.
me.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && opened && me.classList.add('laugh'));
me.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && me.classList.remove('laugh'));
// On touch, tapping the drawing makes him laugh and say "Hi!" for a moment.
me.style.pointerEvents = 'auto';
me.addEventListener('click', () => {
  me.classList.add('laugh');
  setTimeout(() => me.classList.remove('laugh'), 1400);
});

// Reduced motion: no travel or folding — a quick cross-fade between end states.
function snapTo(open) {
  card3d.animate([{ opacity: 1 }, { opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease' });
  setTimeout(() => {
    for (const [s, v] of [
      [flip, open ? 180 : 0],
      [focus, open ? 1 : 0],
      [flap, open ? 1 : 0],
      [letterY, open ? letterOut : LETTER_IN],
    ]) {
      s.value = s.target = v;
      s.velocity = 0;
    }
    letterClip.classList.toggle('in-front', open);
    if (!open) {
      cardObj.classList.remove('focused');
      scrim.classList.remove('on');
      document.body.classList.remove('flipped');
    }
    renderCard();
    settleSharp();
  }, 160);
}

front.addEventListener('click', () => (opened ? closeEnvelope() : openEnvelope()));
// "View Work" puts the letter away and scrolls down to the work section.
$('.btn-work', back).addEventListener('click', (e) => {
  e.preventDefault();
  closeEnvelope();
  // Wait a frame so the page is unlocked before it scrolls.
  requestAnimationFrame(() => {
    scrollToY($('#work').getBoundingClientRect().top + scrollY);
  });
});
scrim.addEventListener('click', () => opened && closeEnvelope());
letterClose.addEventListener('click', closeEnvelope);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && opened) closeEnvelope();
});

// Press feedback on pointer-down, not on release.
card.addEventListener('pointerdown', () => {
  if (opened) return;
  lift.target = 0.985;
  tick(cardLoop);
});
const release = () => {
  if (opened) return;
  lift.target = card.classList.contains('lifted') ? 1.02 : 1;
  tick(cardLoop);
};
card.addEventListener('pointerup', release);
card.addEventListener('pointercancel', release);

card.addEventListener('pointermove', (e) => {
  if (opened || !finePointer.matches || reduceMotion.matches || e.pointerType !== 'mouse') return;
  const r = card.getBoundingClientRect();
  const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
  const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
  ry.target = nx * 7;
  rx.target = -ny * 6;
  card.style.setProperty('--gx', `${((nx + 1) / 2) * 100}%`);
  card.style.setProperty('--gy', `${((ny + 1) / 2) * 100}%`);
  tick(cardLoop);
});
card.addEventListener('pointerenter', (e) => {
  if (opened || e.pointerType !== 'mouse' || reduceMotion.matches) return;
  card.classList.add('lifted');
  lift.target = 1.02;
  tick(cardLoop);
});
card.addEventListener('pointerleave', () => {
  card.classList.remove('lifted');
  rx.target = 0;
  ry.target = 0;
  lift.target = 1;
  tick(cardLoop);
});

// Warm the envelope images once the page has settled, so the first tap is instant.
addEventListener('load', () => (window.requestIdleCallback || setTimeout)(loadEnvelopeAssets, { timeout: 2500 }));

/* ---------- Draggable, throwable polaroids ---------- */

let zTop = 12;
$$('.photo').forEach((obj) => {
  const handle = $('.drag', obj);
  const baseRot = parseFloat(getComputedStyle($('.rot', obj)).rotate) || 0;
  const x = new Spring(0, { damping: 0.86, response: 0.55 });
  const y = new Spring(0, { damping: 0.86, response: 0.55 });
  const rot = new Spring(0, { damping: 0.8, response: 0.4 });
  const scale = new Spring(1, { damping: 0.9, response: 0.35 });
  let drag = null;

  const localScale = () => parseFloat(getComputedStyle(obj).getPropertyValue('--s')) || 1;
  const bounds = () => {
    const cs = getComputedStyle(obj);
    const cx = parseFloat(cs.getPropertyValue('--cx'));
    const cy = parseFloat(cs.getPropertyValue('--cy'));
    const W = cssNum('--stage-w');
    const H = cssNum('--stage-h');
    const m = 50;
    return { minX: m - cx, maxX: W - m - cx, minY: m - cy, maxY: H - m - cy, W, H };
  };

  function render() {
    const s = localScale();
    handle.style.transform = `translate3d(${(x.value / s).toFixed(2)}px, ${(y.value / s).toFixed(2)}px, 0) rotate(${rot.value.toFixed(2)}deg) scale(${scale.value.toFixed(4)})`;
  }
  function loop(dt) {
    // While held, x/y follow the pointer 1:1; only rotation and lift are sprung.
    if (!drag) {
      x.step(dt);
      y.step(dt);
    }
    const moving = [rot.step(dt), scale.step(dt)].some(Boolean) || x.velocity || y.velocity || x.value !== x.target || y.value !== y.target;
    render();
    return Boolean(drag) || Boolean(moving);
  }

  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    handle.setPointerCapture(e.pointerId);
    obj.style.zIndex = ++zTop;
    obj.classList.add('dragging');
    // Start from the live, on-screen value so a moving photo can be caught mid-flight.
    drag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      ox: x.value,
      oy: y.value,
      hist: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }],
      b: bounds(),
    };
    x.velocity = y.velocity = 0;
    scale.target = 1.06;
    rot.target = -baseRot * 0.6; // straighten a little while held
    tick(loop);
  });

  handle.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = (e.clientX - drag.startX) / stageScale;
    const dy = (e.clientY - drag.startY) / stageScale;
    const { minX, maxX, minY, maxY } = drag.b;
    let nx = drag.ox + dx;
    let ny = drag.oy + dy;
    if (nx < minX) nx = minX + rubberband(nx - minX, 300);
    if (nx > maxX) nx = maxX + rubberband(nx - maxX, 300);
    if (ny < minY) ny = minY + rubberband(ny - minY, 300);
    if (ny > maxY) ny = maxY + rubberband(ny - maxY, 300);
    x.value = x.target = nx;
    y.value = y.target = ny;

    drag.hist.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    while (drag.hist.length > 2 && e.timeStamp - drag.hist[0].t > 100) drag.hist.shift();
    const h0 = drag.hist[0];
    const vx = (e.clientX - h0.x) / stageScale / Math.max(0.016, (e.timeStamp - h0.t) / 1000);
    // Tilt in the direction of travel, like a photo swinging from your fingers.
    rot.target = -baseRot * 0.6 + Math.max(-9, Math.min(9, vx * 0.01));
  });

  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const h0 = drag.hist[0];
    const dt = Math.max(0.016, (e.timeStamp - h0.t) / 1000);
    const stale = e.timeStamp - drag.hist[drag.hist.length - 1].t > 80;
    const vx = stale ? 0 : (e.clientX - h0.x) / stageScale / dt;
    const vy = stale ? 0 : (e.clientY - h0.y) / stageScale / dt;
    const { minX, maxX, minY, maxY } = drag.b;
    // Project where the throw would come to rest, then land there with the hand's velocity.
    x.target = Math.min(maxX, Math.max(minX, x.value + project(vx, 0.996)));
    y.target = Math.min(maxY, Math.max(minY, y.value + project(vy, 0.996)));
    x.velocity = vx;
    y.velocity = vy;
    rot.target = 0;
    scale.target = 1;
    drag = null;
    obj.classList.remove('dragging');
    tick(loop);
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);

  // Gentle lift on hover
  handle.addEventListener('pointerenter', (e) => {
    if (drag || e.pointerType !== 'mouse' || reduceMotion.matches) return;
    scale.target = 1.03;
    rot.target = -baseRot * 0.25;
    tick(loop);
  });
  handle.addEventListener('pointerleave', () => {
    if (drag) return;
    scale.target = 1;
    rot.target = 0;
    tick(loop);
  });
});

/* ---------- Tools folder ---------- */
// Click (or tap) opens the folder and the tool tags rise out of the top.
// Moving the mouse away — or tapping anywhere else on touch — puts them back.
// Hovering alone only lifts the folder slightly, as a hint that it can open.

const folder = $('.folder');
function setFolder(open) {
  if (open && !folder.classList.contains('open')) sfx('rustle', { gain: 0.6 });
  folder.classList.toggle('open', open);
  folder.setAttribute('aria-expanded', String(open));
}
folder.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && folder.classList.add('peek'));
folder.addEventListener('pointerleave', (e) => {
  if (e.pointerType !== 'mouse') return;
  folder.classList.remove('peek');
  setFolder(false);
});
folder.addEventListener('click', () => setFolder(!folder.classList.contains('open')));
document.addEventListener('pointerdown', (e) => {
  if (!folder.contains(e.target) && folder.classList.contains('open')) setFolder(false);
});
addEventListener('keydown', (e) => e.key === 'Escape' && setFolder(false));

/* ---------- Boot ---------- */

fitStage();
let resizeRaf = 0;
/* Phones fire "resize" each time the address bar slides in or out while you scroll. Rescaling
   the whole postcard scene then meant redrawing all of it mid-scroll, so a height-only change
   that small is ignored. A new width, a rotation or a real height change still refits it. */
let lastW = innerWidth;
let lastH = innerHeight;
addEventListener('resize', () => {
  if (innerWidth === lastW && Math.abs(innerHeight - lastH) < 160) return;
  lastW = innerWidth;
  lastH = innerHeight;
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(fitStage);
});

/* The chai steam and the prayer flags loop forever. Pause them once the postcard has scrolled
   away, so the phone isn't redrawing them behind the rest of the page. */
new IntersectionObserver(([en]) => $('#top').classList.toggle('away', !en.isIntersecting)).observe($('#top'));

const ready = Promise.all([
  reduceMotion.matches ? Promise.resolve() : inlinePattern(),
  document.fonts?.ready ?? Promise.resolve(),
  $('.front .card-bg').decode?.().catch(() => {}) ?? Promise.resolve(),
]);
// The postcard makes its entrance once the loader has cleared (immediately on repeat visits).
Promise.all([Promise.race([ready, new Promise((r) => setTimeout(r, 900))]), loaderDone]).then(() => requestAnimationFrame(intro));
