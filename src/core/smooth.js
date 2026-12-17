/* ---------- Smooth scrolling (Lenis), like a Framer site ----------
 *
 * The mouse wheel and trackpad glide to a stop instead of jumping. Touch screens keep
 * their own native scrolling, and reduced motion turns this off. The page still scrolls
 * natively underneath, so the sticky Work deck and every scroll listener work as before.
 *
 * It pauses while the page is held still: the loader, the open letter, the postcard sheet
 * and the phone menu. Use scrollToY() instead of window.scrollTo so jumps glide too.
 */
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
let lenis = null;

/* Things that move with the scroll can run in the same frame Lenis moves the page. */
const scrollSubs = new Set();
export function onSmoothScroll(fn) {
  scrollSubs.add(fn);
}

function start() {
  if (lenis || reduce.matches) return;
  lenis = new Lenis({
    duration: 0.8, // seconds a wheel flick takes to settle (longer feels laggy)
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), // fast start, long soft stop
    wheelMultiplier: 1,
    anchors: true, // #work, #kind-words… links glide there
    allowNestedScroll: true, // a scrollable box (the postcard sheet) scrolls itself
    autoRaf: true,
  });
  lenis.on('scroll', () => scrollSubs.forEach((fn) => fn()));
  hold();
}
function end() {
  lenis?.destroy();
  lenis = null;
}

/* Pause while something holds the page still. */
const held = () =>
  root.classList.contains('loading') ||
  root.classList.contains('letter-open') ||
  !!document.querySelector('dialog[open]') ||
  document.getElementById('menuSheet')?.hidden === false;
function hold() {
  if (!lenis) return;
  if (held()) lenis.stop();
  else lenis.start();
}
new MutationObserver(hold).observe(root, { attributes: true, attributeFilter: ['class'] });
new MutationObserver(hold).observe(document.body, { attributes: true, attributeFilter: ['open', 'hidden'], subtree: true });

/* Scroll to a page position, gliding unless reduced motion is on. */
export function scrollToY(top, { immediate = false } = {}) {
  if (lenis) lenis.scrollTo(top, { immediate, force: true });
  else scrollTo({ top, behavior: immediate || reduce.matches ? 'auto' : 'smooth' });
}

reduce.addEventListener('change', () => (reduce.matches ? end() : start()));
start();
