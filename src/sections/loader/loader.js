/* ---------- Loader ----------
 * The mountains draw in, "namaste" is written over them and underlined, then
 * the paper fades away into the postcard. It plays once per visit (per tab),
 * waits for the page to be ready, and Esc, a click or a tap skips straight on.
 * Other sections wait on `loaderDone` before running their own entrances.
 */
const root = document.documentElement;
const el = document.getElementById('loader');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const KEY = 'seen-namaste';

let resolveDone;
export const loaderDone = new Promise((r) => (resolveDone = r));

const seen = (() => {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();

function remove() {
  el.hidden = true;
  root.classList.remove('loading');
  resolveDone();
}

if (!el) {
  resolveDone();
} else if (seen) {
  remove();
} else {
  root.classList.add('loading');
  el.classList.add('play');
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {}

  const MIN = reduce ? 500 : 2400; // long enough for the drawing to finish
  const MAX = 6000; // never hold a slow connection hostage
  const pageReady = new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r, { once: true })));
  const fontsReady = document.fonts?.ready ?? Promise.resolve();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    removeEventListener('keydown', onKey);
    el.classList.add('out');
    // Let the postcard start its entrance as the paper clears.
    setTimeout(() => {
      root.classList.remove('loading');
      resolveDone();
    }, 260);
    setTimeout(() => (el.hidden = true), 900);
  };
  const onKey = (e) => e.key === 'Escape' && finish();
  addEventListener('keydown', onKey);
  el.addEventListener('pointerdown', finish);

  Promise.race([Promise.all([pageReady, fontsReady, wait(MIN)]), wait(MAX)]).then(finish);
}
