// Small UI sounds, synthesized with Web Audio so there are no files to download.
// On by default; the speaker in the dock turns them off (remembered per browser).
// To swap in real recordings later, replace a recipe below with a buffer player.

const KEY = 'sound-off';
const read = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

let enabled = !read();
let ctx = null;
let out = null;
let noise = null;
const listeners = new Set();

const rnd = (a, b) => a + Math.random() * (b - a);

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    out = ctx.createGain();
    out.gain.value = 0.55;
    out.connect(comp).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Browsers only allow audio after the visitor interacts, so wake it on the first tap, click or key.
// Not on pointerdown: a finger that starts a scroll fires that too, and starting the audio system
// mid-scroll froze Safari (and so every iPad) for whole seconds. A scroll ends in pointercancel,
// so pointerup only comes from a real tap.
const unlock = () => enabled && audio();
addEventListener('pointerup', unlock, { capture: true, passive: true });
addEventListener('keydown', unlock, { capture: true });

/* ---------- Building blocks ---------- */

function env(g, t, peak, attack, dur) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

// Filtered noise: paper, air, scrunches.
function hiss(t, { dur, f0, f1 = f0, q = 1, type = 'bandpass', gain = 0.1, attack = 0.005 }) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = rnd(0.9, 1.1);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  env(g, t, gain, attack, dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5, dur + 0.05);
}

// A pitched blip or body: clicks, thumps, bells.
function tone(t, { dur, f0, f1 = f0, type = 'sine', gain = 0.1, attack = 0.003 }) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  env(g, t, gain, attack, dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/* ---------- Sounds ---------- */

const recipes = {
  // Every click: a soft wooden tick.
  click(t) {
    const p = rnd(0.94, 1.06);
    tone(t, { dur: 0.04, f0: 1700 * p, f1: 1100 * p, gain: 0.09 });
    hiss(t, { dur: 0.025, f0: 4200, type: 'highpass', gain: 0.035 });
  },
  // Paper being picked up or put down.
  rustle(t, k = 1) {
    for (let i = 0; i < 5; i++) {
      hiss(t + i * rnd(0.035, 0.06), { dur: rnd(0.05, 0.09), f0: rnd(2200, 4200), q: 1.4, gain: 0.05 * k });
    }
  },
  flapOpen(t) {
    hiss(t, { dur: 0.16, f0: 700, f1: 3200, q: 1.1, gain: 0.11, attack: 0.03 });
  },
  flapClose(t) {
    hiss(t, { dur: 0.14, f0: 3000, f1: 800, q: 1.1, gain: 0.11, attack: 0.02 });
    tone(t + 0.12, { dur: 0.08, f0: 160, f1: 90, gain: 0.12 });
  },
  // A sheet sliding against paper.
  slide(t) {
    hiss(t, { dur: 0.5, f0: 1300, f1: 2400, q: 0.8, gain: 0.07, attack: 0.18 });
  },
  // Wax seal pressed down.
  seal(t) {
    tone(t, { dur: 0.18, f0: 170, f1: 60, gain: 0.34 });
    hiss(t, { dur: 0.06, f0: 900, type: 'lowpass', gain: 0.14 });
  },
  whoosh(t, k = 1) {
    hiss(t, { dur: 0.32, f0: 450, f1: 1700, q: 1.6, gain: 0.08 * k, attack: 0.16 });
    hiss(t + 0.3, { dur: 0.3, f0: 1700, f1: 500, q: 1.6, gain: 0.06 * k, attack: 0.02 });
  },
  // The letter dropping into a metal post box: thud, a hollow ring, a little rattle.
  clunk(t) {
    tone(t, { dur: 0.22, f0: 110, f1: 48, gain: 0.42 });
    hiss(t, { dur: 0.05, f0: 1600, type: 'lowpass', gain: 0.2 });
    [
      [182, 0.55, 0.07],
      [417, 0.4, 0.05],
      [663, 0.3, 0.035],
      [1041, 0.2, 0.025],
    ].forEach(([f, d, g]) => tone(t + 0.005, { dur: d, f0: f, f1: f * 0.995, type: 'triangle', gain: g }));
    tone(t + 0.11, { dur: 0.03, f0: 2400, gain: 0.025 });
    tone(t + 0.19, { dur: 0.025, f0: 2100, gain: 0.018 });
  },
  // Thank-you: two soft bell notes.
  chime(t) {
    [
      [1046.5, 0],
      [1568, 0.13],
    ].forEach(([f, dt]) => {
      tone(t + dt, { dur: 1.1, f0: f, gain: 0.07, attack: 0.005 });
      tone(t + dt, { dur: 0.5, f0: f * 2.76, gain: 0.012 });
    });
  },
  // Scrunching paper into a ball.
  crumple(t) {
    for (let i = 0; i < 22; i++) {
      hiss(t + rnd(0, 0.5), { dur: rnd(0.012, 0.04), f0: rnd(1500, 6500), q: 2.2, gain: rnd(0.05, 0.15) });
    }
  },
  // The ball landing in the bin.
  thud(t) {
    tone(t, { dur: 0.13, f0: 120, f1: 62, gain: 0.18 });
    hiss(t, { dur: 0.07, f0: 700, type: 'lowpass', gain: 0.1 });
  },
  // A postcard flicked off the top of the stack (Work section).
  flick(t) {
    hiss(t, { dur: 0.09, f0: 2600, f1: 1400, q: 1.2, gain: 0.06, attack: 0.01 });
    hiss(t + 0.05, { dur: 0.06, f0: 4200, type: 'highpass', gain: 0.025 });
  },
  /* ----- Footer street ----- */
  // A small brass temple bell: a bright strike and inharmonic partials that ring out. k = how hard.
  bell(t, k = 1) {
    const f = rnd(612, 628);
    [
      [1, 2.6, 0.09],
      [2.32, 1.8, 0.05],
      [3.95, 1.1, 0.028],
      [5.4, 0.7, 0.016],
      [0.5, 2.2, 0.03],
    ].forEach(([m, d, g]) => tone(t, { dur: d, f0: f * m, f1: f * m * 0.998, gain: g * k, attack: 0.002 }));
    hiss(t, { dur: 0.03, f0: 5200, type: 'highpass', gain: 0.03 * k });
  },
  // Film-camera shutter: two quick mechanical clicks.
  shutter(t) {
    hiss(t, { dur: 0.03, f0: 3200, q: 2, gain: 0.12 });
    tone(t, { dur: 0.03, f0: 900, f1: 400, type: 'square', gain: 0.02 });
    hiss(t + 0.07, { dur: 0.05, f0: 2200, q: 1.6, gain: 0.09 });
  },
  // Old scooter horn: a reedy two-note "meep meep".
  horn(t) {
    [0, 0.17].forEach((dt) => {
      tone(t + dt, { dur: 0.12, f0: 440, type: 'square', gain: 0.025, attack: 0.01 });
      tone(t + dt, { dur: 0.12, f0: 554, type: 'square', gain: 0.018, attack: 0.01 });
    });
  },
  // A telephone wire plucked or landed on: a low, sliding "doyng". k = how hard.
  twang(t, k = 1) {
    const f = rnd(92, 110);
    tone(t, { dur: 0.7, f0: f * 1.06, f1: f, type: 'triangle', gain: 0.06 * k, attack: 0.004 });
    tone(t, { dur: 0.45, f0: f * 3.1, f1: f * 2.96, gain: 0.018 * k });
    hiss(t, { dur: 0.04, f0: 1800, q: 2, gain: 0.03 * k });
  },
  // Tea poured into a cup: a short bubbly trickle.
  pour(t) {
    hiss(t, { dur: 0.9, f0: 900, f1: 1400, q: 3, gain: 0.05, attack: 0.08 });
    for (let i = 0; i < 9; i++) tone(t + i * rnd(0.06, 0.1), { dur: 0.05, f0: rnd(700, 1200), f1: rnd(1300, 1800), gain: 0.012 });
  },
  // A sparrow's quick chirp.
  chirp(t) {
    const f = rnd(3200, 3900);
    tone(t, { dur: 0.06, f0: f, f1: f * 1.25, gain: 0.025 });
    tone(t + 0.08, { dur: 0.05, f0: f * 1.1, f1: f * 0.9, gain: 0.02 });
  },
  // Wings fluttering.
  flutter(t) {
    for (let i = 0; i < 6; i++) hiss(t + i * rnd(0.025, 0.04), { dur: 0.04, f0: rnd(900, 1600), q: 1.2, gain: 0.04 });
  },
  pop(t) {
    tone(t, { dur: 0.09, f0: 520, f1: 980, gain: 0.08 });
  },
  error(t) {
    tone(t, { dur: 0.09, f0: 210, type: 'triangle', gain: 0.08 });
    tone(t + 0.12, { dur: 0.11, f0: 180, type: 'triangle', gain: 0.08 });
  },
};

/* ---------- API ---------- */

export function play(name, { delay = 0, gain } = {}) {
  // Until the visitor has tapped or pressed a key there is no audio yet, and sounds that come
  // from scrolling (the work cards' flick) must not start it: they'd be silent anyway.
  if (!enabled || !recipes[name] || !ctx) return;
  if (!audio()) return;
  const go = () => recipes[name](ctx.currentTime + 0.005 + delay / 1000, gain);
  // The very first sound can arrive while the context is still waking up.
  ctx.state === 'running' ? go() : ctx.resume().then(go, () => {});
}

export const soundOn = () => enabled;

export function setSound(on) {
  enabled = on;
  try {
    on ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, '1');
  } catch {}
  if (on) audio();
  listeners.forEach((fn) => fn(on));
}

export const onSoundChange = (fn) => (listeners.add(fn), fn(enabled));

// One shared tick for anything clickable.
const CLICKABLE = 'a, button, label, summary, select, [role="button"], input[type="checkbox"], input[type="radio"], [data-click]';
document.addEventListener('click', (e) => {
  if (e.target.closest(CLICKABLE) && !e.target.closest('[data-no-tick]')) play('click');
});
