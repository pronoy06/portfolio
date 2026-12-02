// Case study pages (work/<name>/index.html). Shares the nav, postcard sheet and footer street
// with the rest of the site, plus the About page's word reveals and rise-in cards.
import '../../core/smooth.js';
import '../../sections/nav/nav.js';
import '../../sections/note/note.js';
import '../../sections/footer/footer.js';
import { watchReveals } from '../../core/reveal.js';
import { play } from '../../core/sound.js';
import { WORK } from 'virtual:work';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

document.documentElement.classList.add('js');

/* Back: if you came from the home page, go back to exactly where you were on it. */
$('#abBack')?.addEventListener('click', (e) => {
  let fromHome = false;
  try {
    const ref = new URL(document.referrer);
    fromHome = ref.origin === location.origin && ref.pathname === '/';
  } catch {}
  if (fromHome && history.length > 1) {
    e.preventDefault();
    history.back();
  }
});

watchReveals(Promise.resolve());

const appear = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add('is-in'), appear.unobserve(e.target))),
  { rootMargin: '0px 0px -8% 0px' }
);
$$('.ab-appear').forEach((el) => appear.observe(el));

/* ---------- Try it: tap through the same moment in the old and new wallet ----------
   Each demo runs the whole flow from the home screen: numbered screens (data-for), hotspots
   that show on one step (data-show) and move to another (data-go), and a caption per step. */
function demo(root) {
  const go = (step) => {
    root.dataset.step = step;
    $$('.cs-shot', root).forEach((img) => img.classList.toggle('is-on', img.dataset.for === String(step)));
    $$('.cs-demo-note > [data-for]', root).forEach((n) => (n.hidden = n.dataset.for !== String(step)));
    $$('.cs-hot', root).forEach((b) => (b.hidden = b.dataset.show !== String(step)));
    $$('.cs-demo-progress i', root).forEach((dot, i) => dot.classList.toggle('on', i <= step));
    root.classList.toggle('is-done', step === Number(root.dataset.steps) - 1);
  };
  go(0);
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go]');
    if (!t) return;
    const step = Number(t.dataset.go);
    // The old app gives nothing back, so it gets no sound either.
    if (root.id === 'demoAfter') play(step === 2 ? 'seal' : 'pop', { gain: 0.7 });
    go(step);
  });
  return () => go(0);
}
const resets = $$('.cs-demo').map(demo);
$('#demoReset')?.addEventListener('click', () => resets.forEach((r) => r()));

/* ---------- More work: the other case studies, straight from case-studies/*.yml ----------
   A card with a page links to it; one without a page yet says so instead of going nowhere. */
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const here = location.pathname.replace(/\/?$/, '/');
const more = $('#moreWork');
if (more) {
  const others = WORK.filter((p) => !p.link || p.link.replace(/\/?$/, '/') !== here);
  more.innerHTML = others
    .map((p, i) => {
      const [c1, c2] = p.colour;
      const shot = p.media
        ? p.mediaKind === 'video'
          ? `<video src="${esc(p.media)}" muted loop playsinline preload="metadata" aria-hidden="true"></video>`
          : `<img src="${esc(p.media)}" alt="${esc(p.mediaAlt)}" loading="lazy" decoding="async" />`
        : `<span class="cs-more-soon">Case study on its way</span>`;
      const tag = p.link ? 'a' : 'div';
      const attrs = p.link ? ` href="${esc(p.link)}"${p.external ? ' target="_blank" rel="noopener"' : ''}` : '';
      return `
        <li class="ab-appear" style="--d:${i * 110}ms">
          <${tag} class="cs-more-card"${attrs} style="--c:${esc(c1)};--c2:${esc(c2)}">
            <span class="cs-more-shot">${shot}</span>
            <span class="cs-more-text">
              <span class="cs-more-label">${esc(p.label)}</span>
              <span class="cs-more-title">${esc(p.title)}</span>
              <span class="cs-more-tags">${p.tags.slice(0, 3).map((t) => `<span>${esc(t)}</span>`).join('')}</span>
              <span class="cs-more-cta">${p.link ? 'Read the case study <span aria-hidden="true">→</span>' : 'Write-up coming soon'}</span>
            </span>
          </${tag}>
        </li>`;
    })
    .join('');
  $$('.ab-appear', more).forEach((el) => appear.observe(el));
}
