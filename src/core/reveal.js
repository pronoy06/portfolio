/* ---------- Word reveal: text arrives word by word, out of a soft blur ----------
 * Same recipe as the old Framer site: each word starts 16px low, 4px blurred and
 * invisible, then settles over 0.8s, 40ms after the word before it.
 *
 *   <h2 data-reveal>…</h2>            reveals once, the first time it scrolls into view
 *   <h2 data-reveal="120">…</h2>      same, starting 120ms late (to follow a kicker)
 *   revealWords(el, { delay })        plays it now (used by the hero and the letter)
 */

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const FROM = { opacity: 0, filter: 'blur(4px)', transform: 'translateY(16px)' };
const TO = { opacity: 1, filter: 'blur(0px)', transform: 'none' };
const EASE = 'cubic-bezier(0.12, 0.23, 0.5, 1)';
const SKIP = new Set(['IMG', 'BR', 'SVG', 'PICTURE', 'VIDEO', 'CANVAS']);

/* Wrap every word in a span, leaving child elements (an outlined name, a doodle) where they are. */
export function splitWords(el) {
  if (el.dataset.split) return words(el);
  el.dataset.split = '1';
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) {
        if (!SKIP.has(child.tagName.toUpperCase())) walk(child);
        continue;
      }
      if (child.nodeType !== 3 || !child.textContent.trim()) continue;
      const frag = document.createDocumentFragment();
      for (const part of child.textContent.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          frag.append(part);
          continue;
        }
        const w = document.createElement('span');
        w.className = 'rw';
        w.textContent = part;
        frag.append(w);
      }
      child.replaceWith(frag);
    }
  };
  walk(el);
  return words(el);
}
const words = (el) => [...el.querySelectorAll('.rw')];

/* Play the reveal now. Long paragraphs squeeze their stagger so the last word lands within `spread` ms. */
export function revealWords(el, { delay = 0, stagger = 40, spread = 1100 } = {}) {
  const list = splitWords(el);
  if (reduce.matches || !list.length) return 0;
  const step = Math.min(stagger, spread / Math.max(1, list.length - 1));
  list.forEach((w, i) => {
    w.getAnimations().forEach((a) => a.cancel());
    w.animate([FROM, TO], { duration: 800, delay: delay + i * step, easing: EASE, fill: 'backwards' });
  });
  return delay + (list.length - 1) * step + 800;
}

/* Every [data-reveal] waits hidden until it scrolls into view, then plays once. */
export function watchReveals(ready = Promise.resolve()) {
  const els = [...document.querySelectorAll('[data-reveal]')];
  if (reduce.matches) return;
  els.forEach((el) => {
    splitWords(el);
    el.classList.add('reveal-wait');
  });
  ready.then(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          io.unobserve(en.target);
          revealWords(en.target, { delay: Number(en.target.dataset.reveal) || 0 });
          en.target.classList.remove('reveal-wait');
        }
      },
      { rootMargin: '0px 0px -12% 0px' }
    );
    els.forEach((el) => io.observe(el));
  });
}
