/* ---------- Footer: a Himalayan hill-town street ----------
 *
 * The street itself is a still picture (street.webp). Everything alive is drawn on a canvas
 * on top of it, from one sprite sheet (sheet.webp), so it can really move:
 *
 *   wires        real strings: they sag under the birds and monkeys, bounce when something
 *                lands or takes off, and you can grab and pluck them
 *   prayer flags hang on their own string and flutter in the wind
 *   sparrows     look around, hop round to face the other way, and fly off when you get close
 *                or the wire jolts; they circle and come back to land, often somewhere else
 *   pigeons      peck at the grain, walk about, scatter when you come near and wander back
 *   monkeys      sit, scratch, curl their tails; click one and it leaps along the wire
 *   dog          asleep under the bench; hover and an ear goes up, pat it and it wags
 *   chai seller  pours a cup now and then (or when you click the stall) and hands it over
 *   bell         a pendulum on its chain; push it too hard and it knocks against the arch
 *   also         kettle steam, lamp glow, a passing flock, camera flash, scooter horn
 *
 * Nothing is built until the footer is close, and the loop only runs while it's on screen.
 * All positions live in scene.js.
 */
import { SCENE, SHEET, F, WIRES, FLAG_LINE, PERCHES, BIRDS, MONKEYS, SPOTS, HOTSPOTS } from './scene.js';
import { tick } from '../../core/spring.js';
import { play } from '../../core/sound.js';

const footer = document.getElementById('footer');
const scene = document.getElementById('ftScene');
const frameEl = footer?.querySelector('.ft-frame');
const scroller = footer?.querySelector('.ft-scroll');

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const pick = (a) => a[(Math.random() * a.length) | 0];
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const INK = '#4b1f07';

/* ---------- A string pinned at both ends (telephone wire, flag line) ----------
 * n nodes that only move up and down. Tension pulls each node toward its neighbours,
 * so a push travels along the wire and reflects off the poles, then dies away. */
class Rope {
  constructor({ a, b, sag }, { hz, damp = 1.7, wind = 0 } = {}) {
    [this.ax, this.ay] = a;
    [this.bx, this.by] = b;
    this.sag = sag;
    const len = Math.abs(this.bx - this.ax);
    const n = (this.n = clamp(Math.round(len / 22), 6, 40));
    // Longer spans swing slower, like real wires.
    const f = hz ?? clamp(1.9 * Math.sqrt(420 / Math.max(len, 60)), 1.1, 3.2);
    this.T = (2 * f * (n + 1)) ** 2;
    this.c = damp;
    this.wind = wind;
    this.ph = rnd(0, TAU);
    this.u = new Float32Array(n + 2);
    this.v = new Float32Array(n + 2);
    this.load = new Float32Array(n + 2);
    this.grab = -1;
    this.grabTo = 0;
  }
  base(t) {
    return lerp(this.ay, this.by, t) + this.sag * 4 * t * (1 - t);
  }
  t(x) {
    return clamp((x - this.ax) / (this.bx - this.ax), 0, 1);
  }
  idx(x) {
    return clamp(Math.round(this.t(x) * (this.n + 1)), 1, this.n);
  }
  sample(arr, x) {
    const f = this.t(x) * (this.n + 1);
    const i = Math.min(Math.floor(f), this.n);
    return lerp(arr[i], arr[i + 1], f - i);
  }
  yAt(x) {
    return this.base(this.t(x)) + this.sample(this.u, x);
  }
  velAt(x) {
    return this.sample(this.v, x);
  }
  slopeAt(x) {
    return (this.yAt(x + 4) - this.yAt(x - 4)) / 8;
  }
  has(x) {
    return x > Math.min(this.ax, this.bx) + 2 && x < Math.max(this.ax, this.bx) - 2;
  }
  // Something sitting on the wire: `dip` is how far it would pull the middle of the span down.
  weigh(x, dip) {
    this.load[this.idx(x)] += (dip * this.T * 4) / (this.n + 1);
  }
  push(x, dv) {
    const i = this.idx(x);
    for (let d = -2; d <= 2; d++) {
      const j = i + d;
      if (j >= 1 && j <= this.n) this.v[j] += dv * [0.25, 0.6, 1, 0.6, 0.25][d + 2];
    }
  }
  step(dt, time) {
    const { u, v, load, n, T, c } = this;
    const steps = Math.ceil(dt * 240);
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (let i = 1; i <= n; i++) {
        const w = this.wind ? this.wind * Math.sin(time * 1.4 + i * 0.45 + this.ph) : 0;
        v[i] += (T * (u[i - 1] - 2 * u[i] + u[i + 1]) - c * v[i] + load[i] + w) * h;
      }
      for (let i = 1; i <= n; i++) u[i] += v[i] * h;
      if (this.grab > 0) {
        u[this.grab] = this.grabTo;
        v[this.grab] = 0;
      }
    }
    load.fill(0);
  }
  draw(ctx) {
    let px = this.ax;
    let py = this.ay;
    ctx.moveTo(px, py);
    for (let i = 1; i <= this.n + 1; i++) {
      const t = i / (this.n + 1);
      const x = lerp(this.ax, this.bx, t);
      const y = this.base(t) + this.u[i];
      ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
      px = x;
      py = y;
    }
    ctx.lineTo(px, py);
  }
}

const bez = (p0, c1, c2, p3, t) => {
  const m = 1 - t;
  return [0, 1].map((i) => m * m * m * p0[i] + 3 * m * m * t * c1[i] + 3 * m * t * t * c2[i] + t * t * t * p3[i]);
};

if (footer && scene) init();

function init() {
  const canvas = document.createElement('canvas');
  canvas.className = 'ft-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  scene.append(canvas);
  const ctx = canvas.getContext('2d');
  const sheet = new Image();
  sheet.decoding = 'async';

  let k = 1;
  let dpr = 1;
  let ready = false;
  let built = false;
  let visible = false;
  let arrived = false;
  let running = false;
  let time = 0;

  const fit = () => {
    k = frameEl.clientWidth / SCENE.w;
    dpr = Math.min(2, devicePixelRatio || 1);
    scene.style.setProperty('--k', k);
    canvas.width = Math.round(SCENE.w * k * dpr);
    canvas.height = Math.round(SCENE.h * k * dpr);
    if (ready) render();
  };
  new ResizeObserver(fit).observe(frameEl);

  /* ---------- The world ---------- */
  const wires = WIRES.map((w) => new Rope(w));
  const flagLine = new Rope(FLAG_LINE, { hz: 1.1, damp: 1.3, wind: 260 });
  const flags = Array.from({ length: FLAG_LINE.flags }, (_, i) => ({
    t: 0.05 + (i * 0.9) / (FLAG_LINE.flags - 1),
    f: `flag-${i % 10}`,
    ph: rnd(0, TAU),
    sw: 0,
    swv: 0,
  }));
  const perches = PERCHES.map((p) => ({ ...p, taken: null }));
  const perchFeet = (p) => [p.x, p.wire != null ? wires[p.wire].yAt(p.x) : p.y];

  const birds = Array.from({ length: BIRDS }, (_, i) => {
    perches[i].taken = i;
    return { id: i, perch: i, state: 'away', timer: 0, flip: !!perches[i].flip, frame: 'bird-sit', cool: 0, x: 0, y: 0, hop: 0, away: 1 };
  });
  const monkeys = MONKEYS.map((m, i) => ({ ...m, flip: !!m.flip, state: 'sit', timer: rnd(2, 5), i, jump: null, lift: 0 }));
  const pigeons = SPOTS.pigeons.map((x, i) => ({
    x,
    home: x,
    y: SPOTS.ground + [0, 5, -3][i],
    flip: i === 0,
    state: 'stand',
    timer: rnd(0.3, 2),
    frame: 'pig-stand',
    pecks: 0,
    lift: 0,
  }));
  const grain = Array.from({ length: 16 }, () => [rnd(SPOTS.grain[0], SPOTS.grain[1]), SPOTS.ground + rnd(0, 9), rnd(1.6, 2.6)]);
  const dog = { state: 'sleep', timer: 0, hover: false, z: [], zt: 1 };
  const seller = { state: 'stand', timer: rnd(6, 10) };
  const bell = { th: 0, w: 0, ph: 0, pw: 0, lastW: 0 };
  const steam = [];
  let steamT = 0;
  const flock = {
    x: -260,
    wait: 999,
    birds: [[0, 0], [-46, 16], [-40, -18], [-92, 30], [-88, -8]].map(([dx, dy], i) => ({ dx, dy, ph: i * 1.3 })),
  };
  let flash = 0;
  let headlight = 0;
  let relocate = rnd(10, 18);
  let pointer = null; // { x, y } in scene px
  let grabbed = null;

  /* ---------- Sparrows ---------- */
  const bodyOf = (b) => {
    const [x, y] = perchFeet(perches[b.perch]);
    return [x, y - 15];
  };
  const freePerch = (not) => {
    const free = perches.map((_, i) => i).filter((i) => perches[i].taken == null && i !== not);
    return free.length ? pick(free) : not;
  };

  // A flight is a chain of curves: up and away, maybe a wander round the sky, then down onto
  // a perch (which may be bouncing, so the last curve aims at wherever the perch is now).
  function fly(b, { from, dir, wander, dest }) {
    if (perches[b.perch].taken === b.id) perches[b.perch].taken = null;
    b.perch = dest ?? freePerch(b.perch);
    perches[b.perch].taken = b.id;
    const up = [clamp(from[0] + dir * rnd(160, 360), 40, SCENE.w - 40), rnd(24, 96)];
    b.legs = [{ p0: from, c1: [from[0] + dir * 24, from[1] - 60], c2: [up[0] - dir * 90, up[1] + 30], to: up, dur: rnd(1, 1.4) }];
    if (wander) b.legs.push({ to: [clamp(up[0] + rnd(-320, 320), 60, SCENE.w - 60), rnd(30, 110)], dur: rnd(1.4, 2.2) });
    b.legs.push({ to: null, dur: rnd(1.3, 1.8), end: true });
    b.leg = 0;
    b.lt = 0;
    b.away = dir;
    b.state = 'fly';
    b.flap = rnd(0, 4);
    [b.x, b.y] = from;
  }

  function takeoff(b, fromX = null) {
    if (b.state !== 'sit' && b.state !== 'look') return;
    const [x, y] = bodyOf(b);
    b.away = fromX == null ? (Math.random() < 0.5 ? -1 : 1) : x < fromX ? -1 : 1;
    b.flip = b.away < 0;
    b.state = 'crouch';
    b.timer = 0.1;
    b.from = [x, y];
  }

  function launch(b) {
    const p = perches[b.perch];
    if (p.wire != null) wires[p.wire].push(p.x, -110); // the wire springs up as the weight leaves
    fly(b, { from: b.from, dir: b.away, wander: Math.random() < 0.7 });
  }

  function land(b) {
    const p = perches[b.perch];
    b.state = 'sit';
    b.frame = 'bird-sit';
    b.timer = rnd(1.5, 4);
    b.cool = 1.6;
    b.flip = !!p.flip !== Math.random() < 0.2;
    if (p.wire != null) wires[p.wire].push(p.x, 150);
  }

  function updateBird(b, dt) {
    b.cool -= dt;
    const p = perches[b.perch];
    if (b.state === 'away') {
      b.timer -= dt;
      if (arrived && b.timer <= 0) {
        const left = Math.random() < 0.5;
        fly(b, { from: [left ? -60 : SCENE.w + 60, rnd(20, 120)], dir: left ? 1 : -1, wander: false, dest: b.perch });
      }
      return;
    }
    if (b.state === 'crouch') {
      b.frame = 'bird-crouch';
      if ((b.timer -= dt) <= 0) launch(b);
      return;
    }
    if (b.state === 'fly') {
      const L = b.legs[b.leg];
      b.lt += dt / L.dur;
      const t = Math.min(1, b.lt);
      const to = L.end ? bodyOf(b) : L.to;
      const c2 = L.c2 ?? (L.end ? [to[0] - b.away * 70, to[1] - 50] : [to[0] - b.away * 80, to[1] + 20]);
      const px = b.x;
      const py = b.y;
      [b.x, b.y] = bez(L.p0, L.c1, c2, to, L.end ? ease(t) : t);
      const dx = b.x - px;
      const dy = b.y - py;
      if (Math.abs(dx) > 0.3) b.flip = dx < 0;
      b.flap += dt * (dy < 0 ? 15 : 10);
      const cycle = ['bird-up', 'bird-level', 'bird-down', 'bird-level'];
      b.frame = L.end && t > 0.78 ? 'bird-up' : dy > 1.2 && Math.sin(b.flap * 0.4) > 0.3 ? 'bird-glide' : cycle[Math.floor(b.flap) % 4];
      if (t >= 1) {
        if (L.end) return land(b);
        // carry the curve on smoothly into the next one
        const N = b.legs[b.leg + 1];
        N.p0 = to;
        N.c1 = [to[0] + (to[0] - c2[0]), to[1] + (to[1] - c2[1])];
        b.leg++;
        b.lt = 0;
      }
      return;
    }
    // perched
    const [fx, fy] = perchFeet(p);
    b.x = fx;
    b.y = fy;
    if (p.wire != null) {
      const w = wires[p.wire];
      w.weigh(fx, 2.2);
      if (b.cool <= 0 && Math.abs(w.velAt(fx)) > 230) return takeoff(b);
    }
    if (b.cool <= 0 && pointer && Math.hypot(pointer.x - fx, pointer.y - (fy - 15)) < 70) {
      takeoff(b, pointer.x);
      chirpy();
      return;
    }
    b.hop = Math.max(0, b.hop - dt * 6);
    if ((b.timer -= dt) > 0) return;
    const r = Math.random();
    if (b.state === 'look' || r < 0.45) {
      b.state = 'sit';
      b.frame = 'bird-sit';
      b.timer = rnd(1.4, 4.5);
    } else if (r < 0.8) {
      b.state = 'look';
      b.frame = 'bird-look';
      b.timer = rnd(0.7, 1.8);
    } else {
      b.flip = !b.flip; // hop round to face the other way
      b.hop = 1;
      b.timer = rnd(1.5, 3.5);
    }
  }

  let lastChirp = -1;
  function chirpy() {
    if (time - lastChirp < 0.35) return;
    lastChirp = time;
    play('flutter');
    if (Math.random() < 0.6) play('chirp', { delay: 60 });
  }

  /* ---------- Pigeons ---------- */
  function scatter(pg, fromX) {
    if (pg.state === 'flee') return;
    const dir = fromX == null ? (Math.random() < 0.5 ? -1 : 1) : pg.x < fromX ? -1 : 1;
    let x1 = pg.x + dir * rnd(120, 210);
    if (x1 < SPOTS.pigeonRange[0] || x1 > SPOTS.pigeonRange[1]) x1 = pg.x - dir * rnd(120, 210);
    pg.flee = { x0: pg.x, x1: clamp(x1, ...SPOTS.pigeonRange), t: 0, dur: rnd(0.7, 0.95), h: rnd(50, 90) };
    pg.flip = pg.flee.x1 < pg.x;
    pg.state = 'flee';
  }

  function updatePigeon(pg, dt) {
    if (pg.state === 'flee') {
      const f = pg.flee;
      f.t += dt / f.dur;
      const t = Math.min(1, f.t);
      pg.x = lerp(f.x0, f.x1, ease(t));
      pg.lift = Math.sin(Math.PI * t) * f.h;
      pg.frame = Math.floor(f.t * 9) % 2 ? 'pig-fly' : 'pig-up';
      if (t >= 1) {
        pg.state = 'stand';
        pg.frame = 'pig-stand';
        pg.lift = 0;
        pg.timer = rnd(0.8, 1.6);
        pg.goHome = true;
      }
      return;
    }
    if (pointer && Math.hypot(pointer.x - pg.x, pointer.y - (pg.y - 20)) < 70) {
      scatter(pg, pointer.x);
      chirpy();
      return;
    }
    pg.timer -= dt;
    if (pg.state === 'walk') {
      pg.x += (pg.flip ? -1 : 1) * 30 * dt;
      pg.step = (pg.step || 0) + dt;
      pg.frame = Math.floor(pg.step / 0.15) % 2 ? 'pig-walk' : 'pig-stand2';
      const home = pg.goHome && Math.abs(pg.x - pg.home) < 12;
      if (pg.timer <= 0 || home || pg.x < SPOTS.pigeonRange[0] || pg.x > SPOTS.pigeonRange[1]) {
        if (home) pg.goHome = false;
        pg.x = clamp(pg.x, ...SPOTS.pigeonRange);
        pg.state = 'stand';
        pg.frame = 'pig-stand';
        pg.timer = rnd(0.3, 1);
      }
      return;
    }
    if (pg.state === 'peck') {
      pg.frame = pg.timer > 0.17 ? 'pig-peck' : 'pig-stand';
      if (pg.timer <= 0) {
        if (--pg.pecks > 0) pg.timer = 0.38;
        else {
          pg.state = 'stand';
          pg.timer = rnd(0.4, 1.4);
        }
      }
      return;
    }
    if (pg.timer > 0) return;
    if (pg.goHome) {
      pg.flip = pg.home < pg.x;
      pg.state = 'walk';
      pg.timer = 6;
      return;
    }
    const r = Math.random();
    if (r < 0.5) {
      pg.state = 'peck';
      pg.pecks = 1 + ((Math.random() * 3) | 0);
      pg.timer = 0.38;
    } else if (r < 0.85) {
      // wander, but stay near the grain
      if (Math.abs(pg.x - pg.home) > 70) pg.flip = pg.home < pg.x;
      else if (Math.random() < 0.4) pg.flip = !pg.flip;
      pg.state = 'walk';
      pg.timer = rnd(0.5, 1.4);
    } else {
      pg.flip = !pg.flip;
      pg.timer = rnd(0.5, 1.2);
    }
  }

  /* ---------- Monkeys ---------- */
  const mkWire = (m) => wires[m.wire];
  function leap(m, to) {
    if (m.jump) return;
    const w = mkWire(m);
    const x1 = clamp(to, Math.min(w.ax, w.bx) + 50, Math.max(w.ax, w.bx) - 50);
    if (Math.abs(x1 - m.x) < 20) return;
    w.push(m.x, (-150 * m.s) / 0.4);
    m.jump = { x0: m.x, x1, t: 0, dur: 0.5 + Math.abs(x1 - m.x) / 600 };
    m.flip = x1 < m.x;
  }
  function monkeyClick(m) {
    const other = monkeys[1 - m.i];
    const w = mkWire(m);
    let to = m.x + (Math.random() < 0.5 ? -1 : 1) * rnd(120, 220);
    if (!w.has(to) || Math.abs(to - other.x) < 60) to = m.x - (to - m.x);
    leap(m, to);
    // the other one follows a moment later, to sit beside it
    setTimeout(() => leap(other, to + (other.x < to ? -62 : 62)), 550);
  }
  function updateMonkey(m, dt) {
    const w = mkWire(m);
    if (m.jump) {
      const J = m.jump;
      J.t += dt / J.dur;
      const t = Math.min(1, J.t);
      m.x = lerp(J.x0, J.x1, ease(t));
      m.lift = Math.sin(Math.PI * t) * 64;
      if (t >= 1) {
        m.jump = null;
        m.lift = 0;
        m.flip = monkeys[1 - m.i].x < m.x;
        w.push(m.x, (300 * m.s) / 0.4);
        play('twang', { gain: m.s / 0.4 });
        m.state = 'curl';
        m.timer = rnd(1.2, 2.5);
      }
      return;
    }
    w.weigh(m.x, 7 * (m.s / 0.4));
    if ((m.timer -= dt) > 0) return;
    m.state = Math.random() < 0.55 ? 'sit' : Math.random() < 0.5 ? 'curl' : 'scratch';
    m.timer = m.state === 'sit' ? rnd(3, 7) : rnd(1.4, 3);
  }
  const monkeyBox = (m) => {
    const y = mkWire(m).yAt(m.x);
    const h = 174 * m.s;
    return [m.x - 100 * m.s, y - h * 0.8, 200 * m.s, h];
  };

  /* ---------- Bell: a pendulum, with the bell swinging a little on the end of its chain ---------- */
  const BELL_MAX = 0.3;
  function strike(power) {
    bell.w += (bell.w >= 0 ? 1 : -1) * power;
    if (power > 1) play('bell', { gain: Math.min(1, power / 2) });
  }
  function updateBell(dt) {
    const steps = Math.ceil(dt * 240);
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      const acc = -26 * Math.sin(bell.th) - 0.45 * bell.w;
      bell.w += acc * h;
      bell.th += bell.w * h;
      bell.pw += (-190 * bell.ph - 5 * bell.pw - acc * 0.9) * h;
      bell.ph += bell.pw * h;
      if (Math.abs(bell.th) > BELL_MAX) {
        // it knocks against the stone arch
        bell.th = Math.sign(bell.th) * BELL_MAX;
        if (Math.abs(bell.w) > 0.6) play('bell', { gain: Math.min(0.8, Math.abs(bell.w) / 4) });
        bell.w *= -0.45;
      }
    }
    // a soft ring at the end of each big swing
    if (Math.sign(bell.w) !== Math.sign(bell.lastW) && Math.abs(bell.th) > 0.12) {
      play('bell', { gain: Math.min(0.7, Math.abs(bell.th) / 0.4) * 0.6 });
    }
    bell.lastW = bell.w;
  }

  /* ---------- Chai seller, dog, steam ---------- */
  function puff(big) {
    const [x, y] = SPOTS.kettle;
    steam.push({ x: x + rnd(-4, 4), y, vx: rnd(2, 8), vy: -rnd(14, 22) * (big ? 1.8 : 1), r: rnd(3, 5), g: big ? 1.4 : 1, t: big ? -rnd(0, 0.9) : 0, life: rnd(1.8, 2.6) });
  }
  function brew() {
    if (seller.state !== 'stand') return;
    seller.state = 'pour';
    seller.timer = 1.9;
    play('pour', { delay: 250 });
    for (let i = 0; i < 10; i++) puff(true);
  }
  function updateSeller(dt) {
    if ((seller.timer -= dt) > 0) return;
    if (seller.state === 'pour') {
      seller.state = 'give';
      seller.timer = 1.5;
    } else if (seller.state === 'give') {
      seller.state = 'stand';
      seller.timer = rnd(14, 24);
    } else brew();
  }

  function pat() {
    if (dog.state === 'wag' || dog.state === 'head') return;
    dog.state = 'head';
    dog.timer = 0.45;
  }
  function updateDog(dt) {
    dog.timer -= dt;
    if (dog.state === 'head' && dog.timer <= 0) {
      dog.state = 'wag';
      dog.timer = 2;
    } else if (dog.state === 'wag' && dog.timer <= 0) {
      dog.state = 'settle';
      dog.timer = 0.9;
    } else if (dog.state === 'settle' && dog.timer <= 0) dog.state = 'sleep';
    if (dog.state === 'sleep' && (dog.zt -= dt) <= 0) {
      dog.z.push({ x: SPOTS.dog[0] + 40, y: SPOTS.dog[1] - 40, t: 0, s: rnd(14, 20) });
      dog.zt = rnd(1.6, 2.6);
    }
    for (const z of dog.z) z.t += dt;
    dog.z = dog.z.filter((z) => z.t < 2.4);
  }

  function updateSteam(dt) {
    if ((steamT -= dt) <= 0) {
      puff();
      steamT = rnd(0.16, 0.26);
    }
    for (const s of steam) {
      s.t += dt;
      if (s.t < 0) continue;
      s.x += (s.vx + Math.sin(s.t * 3 + s.y * 0.05) * 6) * dt;
      s.y += s.vy * dt;
      s.r += dt * 5 * s.g;
    }
    for (let i = steam.length - 1; i >= 0; i--) {
      if (steam[i].t > steam[i].life || steam[i].y < SPOTS.stall[1] + 4) steam.splice(i, 1);
    }
  }

  /* ---------- Drawing ---------- */
  function sprite(name, x, y, s, { flip = false, rot = 0, sy = 1, skew = 0 } = {}) {
    const [fx, fy, fw, fh, ax, ay] = F[name];
    const q = SHEET.q;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    if (skew) ctx.transform(1, 0, skew, 1, 0, 0);
    ctx.scale(flip ? -s : s, s * sy);
    ctx.drawImage(sheet, fx * q, fy * q, fw * q, fh * q, -ax * fw, -ay * fh, fw, fh);
    ctx.restore();
  }

  function glow(x, y, r, a, rgb = '255, 205, 110') {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb}, ${a})`);
    g.addColorStop(0.5, `rgba(${rgb}, ${a * 0.35})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!ready) return;
    ctx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);

    // lamps
    const flick = 0.06 * Math.sin(time * 7.3) + 0.04 * Math.sin(time * 13.1);
    glow(...SPOTS.lantern, 46, 0.42 + flick);
    glow(...SPOTS.lamp, 58, 0.36 + flick * 0.6);

    // wires
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const w of wires) w.draw(ctx);
    ctx.stroke();

    // prayer flags
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    flagLine.draw(ctx);
    ctx.stroke();
    for (const f of flags) {
      const x = lerp(flagLine.ax, flagLine.bx, f.t);
      const flutter = 0.16 * Math.sin(time * 2.2 + f.ph) + 0.07 * Math.sin(time * 4.6 + f.ph * 2) + f.sw;
      sprite(f.f, x, flagLine.yAt(x), 0.4, { rot: Math.atan(flagLine.slopeAt(x)), skew: flutter, sy: 1 - Math.abs(flutter) * 0.12 });
    }

    // monkeys
    for (const m of monkeys) {
      const w = mkWire(m);
      const y = w.yAt(m.x);
      if (m.jump) {
        sprite('mk-jump', m.x, y - 30 * (m.s / 0.4) - m.lift, m.s, { flip: m.flip, rot: (m.flip ? 1 : -1) * 0.15 * Math.cos(Math.PI * m.jump.t) });
      } else sprite(`mk-${m.state}`, m.x, y, m.s, { flip: m.flip, rot: Math.atan(w.slopeAt(m.x)) * 0.7 });
    }

    // perched sparrows
    for (const b of birds) {
      if (b.state === 'fly' || b.state === 'away') continue;
      const p = perches[b.perch];
      const rot = p.wire != null ? Math.atan(wires[p.wire].slopeAt(b.x)) * 0.6 : 0;
      sprite(b.frame, b.x, b.y - Math.sin(b.hop * Math.PI) * 6, 0.38, { flip: b.flip, rot });
    }

    // chai seller, behind the counter
    const [sx, sy, sw] = SPOTS.stall;
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, sw, SPOTS.counter - sy);
    ctx.clip();
    sprite(`chai-${seller.state}`, SPOTS.seller[0], SPOTS.seller[1], 0.55, { sy: 1 + 0.012 * Math.sin(time * 1.7) });
    ctx.restore();

    // steam
    for (const s of steam) if (s.t > 0) glow(s.x, s.y, s.r * 2.2, Math.sin(Math.PI * Math.min(1, s.t / s.life)) * 0.36, '255, 247, 234');

    // dog
    const [dx, dy] = SPOTS.dog;
    const dogFrame =
      dog.state === 'wag'
        ? Math.floor(time * 7) % 2
          ? 'dog-wag'
          : 'dog-head'
        : dog.state === 'head'
          ? 'dog-head'
          : dog.state === 'settle' || dog.hover
            ? 'dog-ear'
            : 'dog-sleep';
    sprite(dogFrame, dx, dy, 0.48, { sy: dog.state === 'sleep' ? 1 + 0.035 * (0.5 + 0.5 * Math.sin((time * TAU) / 3.6)) : 1 });
    ctx.fillStyle = INK;
    for (const z of dog.z) {
      ctx.globalAlpha = Math.sin(Math.PI * (z.t / 2.4)) * 0.7;
      ctx.font = `${z.s + z.t * 6}px Hunted, cursive`;
      ctx.fillText('z', z.x + z.t * 10 + Math.sin(z.t * 3) * 4, z.y - z.t * 26);
    }
    ctx.globalAlpha = 1;

    // grain + pigeons
    ctx.fillStyle = '#d9a02a';
    for (const [gx, gy, r] of grain) {
      ctx.beginPath();
      ctx.ellipse(gx, gy, r, r * 0.7, 0, 0, TAU);
      ctx.fill();
    }
    for (const pg of pigeons) sprite(pg.frame, pg.x, pg.y - pg.lift, 0.42, { flip: pg.flip });

    // bell on its chain
    const [bx, by] = SPOTS.bellPivot;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(bell.th);
    sprite('chain', 0, 0, 0.44);
    ctx.translate(0, 127 * 0.44 * 0.95);
    ctx.rotate(bell.ph);
    sprite('bell', 0, 0, 0.44);
    ctx.restore();

    if (headlight > 0) glow(...SPOTS.headlight, 70, headlight * 0.9, '255, 236, 170');

    // the passing flock, and any sparrow in the air
    if (flock.wait <= 0) {
      for (const f of flock.birds) {
        const c = Math.floor(time * 7 + f.ph * 3) % 4;
        sprite(['bird-up', 'bird-level', 'bird-down', 'bird-level'][c], flock.x + f.dx, 70 + f.dy + Math.sin(time * 1.1 + f.ph) * 6, 0.17);
      }
    }
    for (const b of birds) if (b.state === 'fly') sprite(b.frame, b.x, b.y, 0.38, { flip: b.flip });

    if (flash > 0) {
      glow(...SPOTS.lens, 300, flash, '255, 255, 255');
      ctx.fillStyle = `rgba(255, 255, 250, ${flash * flash * 0.45})`;
      ctx.fillRect(0, 0, SCENE.w, SCENE.h);
    }
  }

  /* ---------- One step of the world ---------- */
  function update(dt) {
    time += dt;
    for (const b of birds) updateBird(b, dt);
    for (const m of monkeys) updateMonkey(m, dt);
    for (const pg of pigeons) updatePigeon(pg, dt);
    for (const w of wires) w.step(dt, time);
    for (const f of flags) {
      // flags kick when the string moves, then settle
      const x = lerp(flagLine.ax, flagLine.bx, f.t);
      f.swv += (-60 * f.sw - 5 * f.swv - flagLine.velAt(x) * 0.02) * dt;
      f.sw += f.swv * dt;
      flagLine.weigh(x, 0.6);
    }
    flagLine.step(dt, time);
    updateBell(dt);
    updateSeller(dt);
    updateDog(dt);
    updateSteam(dt);
    flash = Math.max(0, flash - dt * 2.2);
    headlight = Math.max(0, headlight - dt * 1.4);

    if (flock.wait > 0) flock.wait -= dt;
    else if ((flock.x += 44 * dt) > SCENE.w + 160) {
      flock.x = -200;
      flock.wait = rnd(14, 28);
    }
    // now and then a sparrow moves to another wire on its own
    if ((relocate -= dt) <= 0) {
      relocate = rnd(9, 20);
      const sitting = birds.filter((b) => b.state === 'sit' && b.cool <= 0);
      if (sitting.length) takeoff(pick(sitting));
    }
  }

  /* ---------- Pointer: hover, startle, grab the wires ---------- */
  const toScene = (e) => {
    const r = scene.getBoundingClientRect();
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  };
  const inBox = (pt, [x, y, w, h]) => pt.x >= x && pt.x <= x + w && pt.y >= y && pt.y <= y + h;
  const nearRope = (pt) => {
    let best = null;
    for (const r of [...wires, flagLine]) {
      if (!r.has(pt.x)) continue;
      const d = Math.abs(r.yAt(pt.x) - pt.y);
      if (d < 16 && (!best || d < best.d)) best = { r, d };
    }
    return best?.r;
  };
  const monkeyAt = (pt) => monkeys.find((m) => !m.jump && inBox(pt, monkeyBox(m)));

  scene.addEventListener('pointermove', (e) => {
    pointer = toScene(e);
    if (grabbed) {
      grabbed.grab = grabbed.idx(pointer.x);
      grabbed.grabTo = clamp(pointer.y - grabbed.base(grabbed.t(pointer.x)), -70, 70);
      return;
    }
    dog.hover = e.pointerType === 'mouse' && inBox(pointer, HOTSPOTS.dog);
    const onButton = e.target.closest('.ft-hot');
    scene.style.cursor = onButton ? '' : monkeyAt(pointer) ? 'pointer' : nearRope(pointer) ? 'grab' : '';
  });
  scene.addEventListener('pointerleave', () => {
    pointer = null;
    dog.hover = false;
  });
  scene.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.ft-hot, .postbox')) return;
    const pt = toScene(e);
    pointer = pt;
    const m = monkeyAt(pt);
    if (m) return monkeyClick(m);
    const r = nearRope(pt);
    if (!r) return;
    if (e.pointerType === 'touch') {
      // on a phone a tap plucks the wire (dragging would fight the sideways scroll)
      r.push(pt.x, -260);
      play('twang', { gain: 0.6 });
      return;
    }
    grabbed = r;
    r.grab = r.idx(pt.x);
    r.grabTo = clamp(pt.y - r.base(r.t(pt.x)), -70, 70);
    scene.setPointerCapture(e.pointerId);
    scene.style.cursor = 'grabbing';
    e.preventDefault();
  });
  const release = () => {
    if (!grabbed) return;
    const pulled = Math.abs(grabbed.grabTo);
    grabbed.grab = -1;
    grabbed = null;
    scene.style.cursor = '';
    if (pulled > 6) play('twang', { gain: Math.min(1, pulled / 45) });
  };
  scene.addEventListener('pointerup', release);
  scene.addEventListener('pointercancel', release);

  /* ---------- Things to press (also reachable by keyboard) ---------- */
  function hotspot(name, label, box, onPress) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `ft-hot ft-hot-${name}`;
    b.setAttribute('aria-label', label);
    b.dataset.noTick = '';
    const [x, y, w, h] = box;
    b.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    b.addEventListener('click', () => {
      onPress();
      if (!running) render();
    });
    scene.append(b);
    return b;
  }

  function build() {
    hotspot('bell', 'Ring the temple bell', HOTSPOTS.bell, () => strike(1.6)).addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' && Math.abs(bell.w) < 0.4) strike(0.7);
    });
    hotspot('camera', 'Take a photo', HOTSPOTS.camera, () => {
      play('shutter');
      flash = 1;
      birds.forEach((b, i) => setTimeout(() => takeoff(b, SPOTS.lens[0]), 80 + i * 70));
      setTimeout(chirpy, 120);
    });
    hotspot('scooter', 'Honk the scooter', HOTSPOTS.scooter, () => {
      play('horn');
      headlight = 1;
      pigeons.forEach((pg, i) => setTimeout(() => scatter(pg, SPOTS.headlight[0]), 120 + i * 90));
    });
    hotspot('chai', 'Pour a cup of chai', HOTSPOTS.chai, brew);
    hotspot('dog', 'Pat the sleeping dog', HOTSPOTS.dog, pat);
    hotspot('monkeys', 'Make the monkeys jump', [0, 0, 1, 1], () => monkeyClick(monkeys[0])).classList.add('sr-only');

    sheet.src = '/assets/footer/sheet.webp';
    sheet
      .decode()
      .catch(() => {})
      .then(() => {
        ready = true;
        fit();
        if (reduceMotion.matches) settle();
        else if (visible) arrive();
      });
  }

  // Everything in its resting place: for reduced motion.
  function settle() {
    for (const b of birds) {
      b.state = 'sit';
      b.frame = 'bird-sit';
      [b.x, b.y] = perchFeet(perches[b.perch]);
    }
    footer.classList.add('is-in');
    render();
  }

  function arrive() {
    if (arrived || !ready) return;
    arrived = true;
    footer.classList.add('is-in');
    // the sparrows fly in from the edges and land, one after another
    birds.forEach((b, i) => (b.timer = 0.4 + i * 0.35 + rnd(0, 0.3)));
    flock.wait = 1.5;
    run();
  }

  /* ---------- Loop ---------- */
  function run() {
    if (running || !ready || reduceMotion.matches) return;
    running = true;
    tick((dt) => {
      if (!visible || document.hidden) {
        running = false;
        return false;
      }
      update(dt);
      render();
      return true;
    });
  }

  // On a phone the street is wider than the screen: start on the chai stall.
  const centre = () => {
    if (scroller.scrollWidth > scroller.clientWidth + 4) {
      scroller.scrollLeft = (1030 / SCENE.w) * scroller.scrollWidth - scroller.clientWidth / 2;
    }
  };

  new IntersectionObserver(
    ([e], obs) => {
      if (!e.isIntersecting || built) return;
      built = true;
      build();
      fit();
      centre();
      obs.disconnect();
    },
    { rootMargin: '800px 0px' },
  ).observe(footer);

  new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (!visible || !ready) return;
      if (reduceMotion.matches) return settle();
      arrive();
      run();
    },
    { threshold: 0.15 },
  ).observe(footer);
  document.addEventListener('visibilitychange', () => visible && !document.hidden && run());
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches) settle();
    else {
      arrive();
      run();
    }
  });
}
