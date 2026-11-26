/* ---------- Navigation: rail, top bar, menu sheet and the sound switch ---------- */
import { onSoundChange, setSound, soundOn } from '../../core/sound.js';
import { loaderDone } from '../loader/loader.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

/* Sound: every speaker button shows and flips the same setting. */
const speakers = $$('.sound-toggle');
onSoundChange((on) => {
  for (const b of speakers) {
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('off', !on);
    const tip = $('.tip', b);
    if (tip) tip.textContent = on ? 'Sound on' : 'Sound off';
  }
});
speakers.forEach((b) => b.addEventListener('click', () => setSound(!soundOn())));

/* Menu sheet (tablet and phone) */
const btn = $('#menuBtn');
const sheet = $('#menuSheet');
const setMenu = (open) => {
  sheet.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  if (open) $('a', sheet).focus({ preventScroll: true });
};
btn.addEventListener('click', () => setMenu(sheet.hidden));
sheet.addEventListener('click', (e) => e.target.closest('a') && setMenu(false));
document.addEventListener('pointerdown', (e) => {
  if (!sheet.hidden && !sheet.contains(e.target) && !btn.contains(e.target)) setMenu(false);
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !sheet.hidden) {
    setMenu(false);
    btn.focus();
  }
});

/* The top bar gets a paper backing once the postcard has scrolled away. */
const bar = $('.topbar');
new IntersectionObserver(([en]) => bar.classList.toggle('scrolled', !en.isIntersecting), { rootMargin: '-90px 0px 0px 0px' }).observe(
  $('#top')
);

/* The navigation hides while the footer fills most of the screen. */
new IntersectionObserver(([en]) => document.documentElement.classList.toggle('nav-away', en.intersectionRatio > 0.45), {
  threshold: [0, 0.45, 0.5, 1],
}).observe($('#footer'));

/* Entrance: the tiles drop in one after another as the postcard arrives. */
loaderDone.then(() => {
  const tiles = [...$$('.rail .tile'), ...$$('.topbar > *')];
  tiles.forEach((el, i) =>
    el.animate(
      reduce.matches
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 0, transform: 'translateX(-14px) rotate(-8deg)' }, { opacity: 1, transform: 'none' }],
      { duration: reduce.matches ? 300 : 520, delay: 700 + i * 60, easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)', fill: 'backwards' }
    )
  );
});
