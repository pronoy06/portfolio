/* Cross-browser check: runs the same walk-through of the page in Chromium, WebKit (Safari's
 * engine) and Firefox, at desktop, tablet and phone sizes, and prints what passed and failed.
 *
 *   npm run dev            (in one terminal)
 *   npm run test:browsers  (in another; screenshots go to test-results/)
 *
 * Optional: BROWSERS=webkit SIZES=phone npm run test:browsers
 *
 * The postcard test never sends anything: /api/note (which emails through Resend) is
 * answered by the test itself.
 */
import { chromium, webkit, firefox, devices } from 'playwright';
import { mkdir } from 'node:fs/promises';

const URL = process.env.URL || 'http://localhost:5173/';
const OUT = 'test-results';
const ENGINES = { chromium, webkit, firefox };
const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  tablet: { viewport: { width: 1024, height: 768 }, hasTouch: true },
  phone: { ...devices['iPhone 13'] }, // 390 × 664 inside Safari's bars, touch, iOS user agent
  'small-phone': { ...devices['iPhone SE'] }, // 320 × 568, the smallest screen worth supporting
};
const pick = (all, env) => (env ? env.split(',').filter((k) => all[k]) : Object.keys(all));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];

async function run(engineName, sizeName) {
  const opts = { ...SIZES[sizeName] };
  if (engineName === 'firefox') delete opts.isMobile; // Firefox has no mobile emulation
  delete opts.defaultBrowserType;
  const browser = await ENGINES[engineName].launch();
  const context = await browser.newContext({ ...opts, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const tag = `${engineName}/${sizeName}`;
  const errors = [];
  const bad = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  page.on('requestfailed', (r) => !/favicon/.test(r.url()) && bad.push(`failed: ${r.url()} (${r.failure()?.errorText})`));
  page.on('response', (r) => r.status() >= 400 && bad.push(`${r.status()}: ${r.url()}`));
  // Never send real postcards: the dev server's /api/note emails them through Resend.
  // The test answers for it, so the whole post flow still runs.
  let posted = 0;
  await page.route('**/api/note', (route) => {
    posted++;
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"id":"test"}' });
  });

  const checks = [];
  const check = async (name, fn) => {
    try {
      const note = await fn();
      checks.push({ name, ok: true, note: note || '' });
    } catch (e) {
      checks.push({ name, ok: false, note: String(e.message || e).split('\n')[0] });
    }
  };
  const shot = (name) => page.screenshot({ path: `${OUT}/${engineName}-${sizeName}-${name}.png` }).catch(() => {});
  const touch = !!opts.hasTouch;
  const tap = async (loc) => (touch ? loc.tap() : loc.click());
  // Scroll the way a person does (wheel), so the smooth-scroll library and sticky sections react.
  let wheel = true;
  const scrollTo = async (y) => {
    for (let i = 0; i < 80; i++) {
      const now = await page.evaluate(() => scrollY);
      const d = y - now;
      if (Math.abs(d) < 40) break;
      const step = Math.max(-600, Math.min(600, d));
      if (wheel) {
        await page.mouse.move(opts.viewport.width / 2, opts.viewport.height / 2);
        await page.mouse.wheel(0, step).catch(() => (wheel = false)); // mobile WebKit has no wheel
      }
      if (!wheel) await page.evaluate((s) => window.scrollBy(0, s), step); // what a finger swipe ends up doing
      // Smooth scrolling keeps gliding after a wheel step: let it come to rest before the next one.
      let last = -1;
      for (let j = 0; j < 30; j++) {
        await wait(90);
        const yNow = await page.evaluate(() => scrollY);
        if (yNow === last) break;
        last = yNow;
      }
    }
    await wait(500);
    return page.evaluate(() => scrollY);
  };
  const toEl = async (sel, frac = 0) =>
    scrollTo(await page.evaluate(([s, f]) => {
      const el = document.querySelector(s);
      return el.getBoundingClientRect().top + scrollY + f * innerHeight;
    }, [sel, frac]));

  await check('page loads', async () => {
    await page.goto(URL, { waitUntil: 'load', timeout: 30000 });
  });
  await check('loader finishes', async () => {
    await page.waitForFunction(() => !document.documentElement.classList.contains('loading'), null, { timeout: 15000 });
  });
  await wait(2500); // entrances
  await check('fonts load', async () => {
    const missing = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family);
    });
    if (missing.length) throw new Error(`fonts failed: ${missing.join(', ')}`);
  });
  await check('no sideways scroll', async () => {
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    if (w[0] > w[1] + 1) throw new Error(`page is ${w[0]}px wide on a ${w[1]}px screen`);
  });
  await check('hero images visible', async () => {
    const broken = await page.evaluate(() =>
      [...document.querySelectorAll('#stage img')]
        .filter((i) => i.offsetParent && i.getAttribute('src') && (!i.complete || i.naturalWidth === 0))
        .map((i) => i.getAttribute('src'))
    );
    if (broken.length) throw new Error(`not loaded: ${broken.join(', ')}`);
  });
  await shot('1-hero');

  // ---- Letter: open, check text size on screen, close ----
  await check('letter opens', async () => {
    await tap(page.locator('#cardFront'));
    await page.waitForFunction(() => document.getElementById('letterClip').classList.contains('in-front'), null, { timeout: 15000 });
    await wait(1800);
  });
  await check('letter text readable', async () => {
    const px = await page.evaluate(() => {
      const l = document.getElementById('letter');
      const k = l.getBoundingClientRect().width / l.offsetWidth;
      const b = document.querySelector('.letter-body');
      const r = l.getBoundingClientRect();
      return { body: parseFloat(getComputedStyle(b).fontSize) * k, top: r.top, bottom: r.bottom, h: innerHeight };
    });
    if (px.body < 13) throw new Error(`letter text is ${px.body.toFixed(1)}px on screen`);
    if (px.top < -2 || px.bottom > px.h + 2) throw new Error(`letter runs off screen (${px.top.toFixed(0)}..${px.bottom.toFixed(0)} of ${px.h})`);
    return `${px.body.toFixed(1)}px`;
  });
  await shot('2-letter');
  await check('letter closes', async () => {
    await tap(page.locator('#letterClose'));
    await page.waitForFunction(() => !document.documentElement.classList.contains('letter-open'), null, { timeout: 8000 });
    await page.waitForFunction(() => !document.getElementById('letterClip').classList.contains('in-front'), null, { timeout: 8000 });
    await wait(1500);
  });

  // ---- Work deck ----
  await check('work cards', async () => {
    const n = await page.locator('.wcard').count();
    if (n !== 4) throw new Error(`${n} cards`);
    const imgs = await page.evaluate(() => [...document.querySelectorAll('.wcard-shot img')].map((i) => i.getAttribute('src')));
    return `${n} cards, ${imgs.length} pictures`;
  });
  await check('work deck flips through all cards', async () => {
    const top = await page.evaluate(() => document.getElementById('work').getBoundingClientRect().top + scrollY);
    const vh = opts.viewport.height;
    const seen = [];
    const where = [];
    for (let i = 0; i < 4; i++) {
      await scrollTo(top + vh * 0.5 + i * vh * 0.8 + 10);
      const t = await page.evaluate(() => [...document.querySelectorAll('.wcard')].findIndex((c) => c.classList.contains('is-top')));
      seen.push(t);
      where.push(await page.evaluate((top) => `${Math.round(scrollY - top)}/${document.querySelector('.work-pin').clientHeight}`, top));
      await shot(`3-work-${i + 1}`);
    }
    if (seen.join() !== '0,1,2,3') throw new Error(`top card went ${seen.join(' → ')} (scrolled ${where.join(', ')} px into Work / screen)`);
    const pics = await page.evaluate(() =>
      [...document.querySelectorAll('.wcard-shot img')].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.getAttribute('src'))
    );
    if (pics.length) throw new Error(`pictures not loaded: ${pics.join(', ')}`);
  });

  // ---- Kind words ----
  await check('testimonial flips and reads', async () => {
    await toEl('#kind-words', 0);
    await wait(800);
    const topCard = () =>
      page.evaluate(() => {
        const cs = [...document.querySelectorAll('.kw-card')];
        cs.sort((a, b) => +getComputedStyle(b).zIndex - +getComputedStyle(a).zIndex);
        return cs[0].dataset.i;
      });
    const i = await topCard();
    await tap(page.locator(`.kw-card[data-i="${i}"] .kw-more`));
    await wait(1200);
    const r = await page.evaluate((i) => {
      const c = document.querySelector(`.kw-card[data-i="${i}"]`);
      const f = c.querySelector('.kw-full');
      const face = c.querySelector('.kw-back').getBoundingClientRect();
      const fr = f.getBoundingClientRect();
      return { inside: fr.bottom <= face.bottom + 1, scrolls: f.scrollHeight > f.clientHeight, start: f.innerText.trim().slice(0, 1) };
    }, i);
    await shot('4-kind-words-back');
    if (!r.inside) throw new Error('note runs past the card');
    if (r.start !== '…') throw new Error(`back starts with "${r.start}", not "…"`);
    await tap(page.locator(`.kw-card[data-i="${i}"] .kw-turn`));
    await wait(1000);
    return r.scrolls ? 'long note scrolls inside' : '';
  });

  // ---- Phone/tablet menu, or the desktop rail ----
  await check('navigation', async () => {
    if (await page.locator('#menuBtn').isVisible()) {
      await tap(page.locator('#menuBtn'));
      await page.waitForFunction(() => document.getElementById('menuSheet').hidden === false, null, { timeout: 4000 });
      await wait(500);
      await shot('5-menu');
      await page.keyboard.press('Escape');
      await wait(600);
      return 'menu opens';
    }
    if (!(await page.locator('#rail').isVisible())) throw new Error('no rail and no menu button');
    return 'rail shown';
  });

  // ---- Footer: Write me → post a note (no delivery address locally, so nothing is sent) ----
  await check('postcard from footer', async () => {
    await scrollTo(await page.evaluate(() => document.documentElement.scrollHeight));
    await shot('6-footer');
    await tap(page.locator('.ft-write'));
    await page.waitForFunction(() => document.getElementById('noteSheet').open, null, { timeout: 5000 });
    await wait(900);
    await page.locator('#pcMsg').fill(`Cross-browser test note (${tag})`);
    await shot('7-note');
    await tap(page.locator('#noteSend'));
    const envelope = await page
      .waitForFunction(() => !!document.querySelector('.mailer'), null, { timeout: 4000 })
      .then(() => true)
      .catch(() => false);
    await page.waitForFunction(() => document.querySelector('.note-toast')?.classList.contains('show'), null, { timeout: 15000 });
    await shot('8-posted');
    const open = await page.evaluate(() => document.getElementById('noteSheet').open);
    if (open) throw new Error('sheet still open after posting');
    if (!envelope) throw new Error('no envelope animation');
    if (posted !== 1) throw new Error(`the note was posted ${posted} times`);
  });
  await check('back to top', async () => {
    await page.waitForFunction(() => !document.querySelector('.note-toast')?.classList.contains('show'), null, { timeout: 8000 }).catch(() => {});
    await tap(page.locator('.ft-top'));
    await page.waitForFunction(() => scrollY < 5, null, { timeout: 6000 });
  });

  await check('no errors', async () => {
    const all = [...new Set([...errors, ...bad])];
    if (all.length) throw new Error(all.slice(0, 4).join(' | '));
  });

  await browser.close();
  results.push({ tag, checks });
  const failed = checks.filter((c) => !c.ok);
  console.log(`\n${failed.length ? '✗' : '✓'} ${tag}`);
  for (const c of checks) console.log(`   ${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.note ? ` — ${c.note}` : ''}`);
}

await mkdir(OUT, { recursive: true });
const engines = pick(ENGINES, process.env.BROWSERS);
const sizes = pick(SIZES, process.env.SIZES);
// One engine at a time (sizes in parallel) keeps the dev server and the machine responsive.
const crashed = [];
for (const e of engines)
  await Promise.all(
    sizes.map((s) =>
      run(e, s).catch((err) => {
        crashed.push(`${e}/${s}`);
        console.log(`\n✗ ${e}/${s} crashed: ${err.message.split('\n')[0]}`);
      })
    )
  );
const fails = [...crashed, ...results.flatMap((r) => r.checks.filter((c) => !c.ok).map((c) => `${r.tag}: ${c.name}`))];
console.log(`\n${fails.length ? `${fails.length} failed` : 'all passed'}`);
process.exitCode = fails.length ? 1 : 0;
