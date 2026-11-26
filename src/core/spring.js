// Tiny spring engine using Apple's designer-facing parameters:
//   damping  — 1 = critically damped (no overshoot), <1 = bouncier
//   response — roughly how fast it gets there, in seconds (not a duration)
// Springs always animate from their current value + velocity, so every
// motion on the page can be grabbed or re-targeted mid-flight.

export class Spring {
  constructor(value = 0, { damping = 1, response = 0.4 } = {}) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.configure({ damping, response });
  }

  configure({ damping = this.damping, response = this.response } = {}) {
    this.damping = damping;
    this.response = response;
    this.k = (2 * Math.PI / response) ** 2; // stiffness (mass = 1)
    this.c = (4 * Math.PI * damping) / response; // damping coefficient
  }

  /** Advance by dt seconds. Returns true while still moving. */
  step(dt) {
    const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const a = -this.k * (this.value - this.target) - this.c * this.velocity;
      this.velocity += a * h;
      this.value += this.velocity * h;
    }
    if (Math.abs(this.velocity) < 0.01 && Math.abs(this.value - this.target) < 0.01) {
      this.value = this.target;
      this.velocity = 0;
      return false;
    }
    return true;
  }
}

// One shared rAF loop that only runs while something is moving.
const tasks = new Set();
let last = 0;
let running = false;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 1 / 60);
  last = now;
  for (const task of tasks) {
    if (!task(dt)) tasks.delete(task);
  }
  if (tasks.size) requestAnimationFrame(frame);
  else running = false;
}

/** Run `task(dt)` every frame until it returns false. */
export function tick(task) {
  tasks.add(task);
  if (!running) {
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
}

/** Sample a spring (0 → 1) into a CSS linear() easing + its natural duration. */
export function springEasing({ damping = 1, response = 0.5 } = {}) {
  const s = new Spring(0, { damping, response });
  s.target = 1;
  const dt = 1 / 120;
  const samples = [0];
  let t = 0;
  while (t < 4) {
    s.step(dt);
    t += dt;
    samples.push(s.value);
    if (Math.abs(1 - s.value) < 0.001 && Math.abs(s.velocity) < 0.01) break;
  }
  samples[samples.length - 1] = 1;
  const stride = Math.max(1, Math.floor(samples.length / 48));
  const pts = samples.filter((_, i) => i % stride === 0);
  if (pts[pts.length - 1] !== 1) pts.push(1);
  return {
    easing: `linear(${pts.map((v) => +v.toFixed(4)).join(', ')})`,
    duration: Math.round(t * 1000),
  };
}

export const supportsLinear = typeof CSS !== 'undefined' && CSS.supports('transition-timing-function', 'linear(0, 1)');

/** Apple's momentum projection: where a flick would come to rest. */
export function project(velocity, decelerationRate = 0.998) {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Progressive resistance past a boundary. */
export function rubberband(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}
