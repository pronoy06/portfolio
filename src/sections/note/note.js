/* ---------- Post box: write Pronoy a postcard ----------
 *
 * Tap the post box → a sheet opens with a blank postcard (photo + note).
 * "Post it" folds the card down, flies it to the post box and slides it
 * into the slot. "Save a copy" renders the same postcard as a PNG.
 *
 * Delivery: set VITE_NOTE_ENDPOINT (any endpoint that accepts multipart
 * form posts — Formspree, Web3Forms, a serverless function…). Without it,
 * notes are not sent anywhere; the flow still runs so it can be reviewed.
 */
import { springEasing, supportsLinear } from '../../core/spring.js';

const NOTE_ENDPOINT = import.meta.env.VITE_NOTE_ENDPOINT || '';
const MAX_CHARS = 400;

import { play } from '../../core/sound.js';
import { scrollToY } from '../../core/smooth.js';

const $ = (sel, el = document) => el.querySelector(sel);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const phoneSheet = matchMedia('(max-width: 640px)');
const openCurve = springEasing({ damping: 0.88, response: 0.42 });
const ease = (c) => (supportsLinear ? c.easing : 'cubic-bezier(0.22, 1, 0.36, 1)');
const dur = (c) => (reduce.matches ? 1 : supportsLinear ? c.duration : 450);

const dialog = $('#noteSheet');
const form = $('#noteForm');
const card = $('.pc-card', form);
const head = $('.ns-head', form);
const msg = $('#pcMsg');
const nameIn = $('#pcName');
const emailIn = $('#pcEmail');
const fileIn = $('#pcFile');
const photoBox = $('#pcPhoto');
// Created here rather than in the HTML so the page never ships an <img> without a source.
const photoImg = Object.assign(document.createElement('img'), { className: 'pc-img', alt: 'Your photo', hidden: true });
const removeBtn = $('#pcRemove');
const errorEl = $('#noteError');
const countEl = $('#noteCount');
const sendBtn = $('#noteSend');
const saveBtn = $('#noteSave');
const postboxFooter = $('#ftPostbox'); // the same post box, at the foot of the street
// The hero's post box. Pages without the hero (About) use the footer one for everything.
const postbox = $('#postboxBtn') || postboxFooter;
let activeBox = postbox; // whichever post box the note was opened from

photoBox.insertBefore(photoImg, removeBtn);

const scrim = document.createElement('div');
scrim.className = 'ns-scrim';
scrim.dataset.close = '';
dialog.prepend(scrim);

let photo = null; // { blob, url, canvas }
let busy = false;
let closing = false;
let lastFocus = null;

/* ---------- Open / close ---------- */

// The post box nearest the reader: the footer one once you've scrolled down to it.
function boxInView() {
  const r = postboxFooter.getBoundingClientRect();
  return r.width && r.top < innerHeight && r.bottom > 0 ? postboxFooter : postbox;
}

function openSheet(box = postbox) {
  if (dialog.open) return;
  activeBox = box;
  lastFocus = document.activeElement;
  $('#pmDate').textContent = new Date()
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
    .toUpperCase();
  dialog.classList.remove('posting');
  dialog.showModal();
  play('rustle');
  scrim.animate({ opacity: [0, 1] }, { duration: reduce.matches ? 1 : 280, easing: 'ease-out' });
  form.animate(
    phoneSheet.matches
      ? { transform: ['translateY(100%)', 'translateY(0)'] }
      : { transform: ['translateY(28px) scale(0.96)', 'none'], opacity: [0, 1] },
    { duration: dur(openCurve), easing: ease(openCurve) }
  );
  // On a phone, don't throw the keyboard up straight away.
  if (!phoneSheet.matches) requestAnimationFrame(() => msg.focus({ preventScroll: true }));
}

async function closeSheet(fromY = 0) {
  if (!dialog.open || closing || busy) return;
  closing = true;
  play('rustle', { gain: 0.6 });
  const quick = reduce.matches ? 1 : 240;
  await Promise.all([
    scrim.animate({ opacity: [1, 0] }, { duration: quick, fill: 'forwards' }).finished,
    form.animate(
      phoneSheet.matches
        ? { transform: [`translateY(${fromY}px)`, 'translateY(100%)'] }
        : { transform: ['none', 'translateY(18px) scale(0.97)'], opacity: [1, 0] },
      { duration: quick, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }
    ).finished,
  ]);
  finishClose();
}

function finishClose() {
  dialog.close();
  [scrim, form, card].forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
  form.style.transform = '';
  dialog.classList.remove('posting');
  closing = false;
  lastFocus?.focus?.({ preventScroll: true });
}

if (postbox !== postboxFooter) postbox.addEventListener('click', () => openSheet(postbox));
postboxFooter.addEventListener('click', () => openSheet(postboxFooter));
document.addEventListener('click', (e) => {
  const opener = e.target.closest('[data-open-note]');
  if (opener) {
    e.preventDefault();
    openSheet(boxInView());
  }
});
dialog.addEventListener('click', (e) => {
  // The X screws the postcard up and bins it; the backdrop just closes and keeps the draft.
  if (e.target.closest('.ns-close')) crumpleAway();
  else if (e.target.closest('[data-close]')) closeSheet();
});
dialog.addEventListener('cancel', (e) => {
  e.preventDefault(); // Esc: animate out instead of vanishing
  closeSheet();
});

/* Phone: drag the sheet down by its header to dismiss. */
{
  let drag = null;
  head.addEventListener('pointerdown', (e) => {
    if (!phoneSheet.matches || e.target.closest('button')) return;
    drag = { y: e.clientY, t: performance.now(), dy: 0, v: 0 };
    head.setPointerCapture(e.pointerId);
  });
  head.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const now = performance.now();
    const dy = Math.max(0, e.clientY - drag.y);
    drag.v = (dy - drag.dy) / Math.max(1, now - drag.t);
    drag.dy = dy;
    drag.t = now;
    form.style.transform = `translateY(${dy}px)`;
  });
  const end = () => {
    if (!drag) return;
    const { dy, v } = drag;
    drag = null;
    if (dy > 120 || v > 0.6) {
      form.style.transform = '';
      closeSheet(dy);
    } else {
      form.animate({ transform: [`translateY(${dy}px)`, 'translateY(0)'] }, { duration: 320, easing: ease(openCurve) });
      form.style.transform = '';
    }
  };
  head.addEventListener('pointerup', end);
  head.addEventListener('pointercancel', end);
}

/* ---------- Photo ---------- */

async function decode(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

async function shrink(file, max = 1600) {
  const src = await decode(file);
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  const k = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  canvas.getContext('2d').drawImage(src, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.86));
  return { blob, url: URL.createObjectURL(blob), canvas };
}

function clearPhoto() {
  if (photo) URL.revokeObjectURL(photo.url);
  photo = null;
  photoImg.hidden = true;
  photoImg.removeAttribute('src');
  removeBtn.hidden = true;
  photoBox.classList.remove('has');
}

fileIn.addEventListener('change', async () => {
  const file = fileIn.files?.[0];
  fileIn.value = '';
  if (!file) return;
  try {
    const next = await shrink(file);
    clearPhoto();
    photo = next;
    photoImg.src = photo.url;
    photoImg.hidden = false;
    removeBtn.hidden = false;
    photoBox.classList.add('has');
    play('pop');
    showError('');
  } catch {
    showError('That photo couldn’t be opened. Try another one?');
  }
});
removeBtn.addEventListener('click', clearPhoto);

/* ---------- Writing ---------- */

const updateCount = () => (countEl.textContent = `${msg.value.length} / ${MAX_CHARS}`);
msg.addEventListener('input', () => {
  updateCount();
  showError('');
});
updateCount();

function showError(text) {
  errorEl.textContent = text;
  errorEl.hidden = !text;
}

function validate() {
  if (!msg.value.trim() && !photo) return { text: 'Write a few words or add a photo first.', focus: msg };
  const email = emailIn.value.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { text: 'That email doesn’t look quite right — or leave it empty.', focus: emailIn };
  return null;
}

function rejectWith({ text, focus }) {
  showError(text);
  play('error');
  card.classList.remove('shake');
  void card.offsetWidth;
  card.classList.add('shake');
  focus?.focus({ preventScroll: true });
}

const gather = () => ({
  message: msg.value.trim(),
  name: nameIn.value.trim(),
  email: emailIn.value.trim(),
  date: new Date(),
});

/* ---------- Delivery ---------- */

async function deliver(note) {
  if (!NOTE_ENDPOINT) {
    console.info('[postbox] VITE_NOTE_ENDPOINT is not set, so this note was not sent anywhere.', note);
    await new Promise((r) => setTimeout(r, 400));
    return true;
  }
  const body = new FormData();
  body.append('message', note.message);
  body.append('name', note.name);
  body.append('email', note.email);
  body.append('_subject', `A postcard from ${note.name || 'someone'} — via your post box`);
  if (photo) body.append('photo', photo.blob, 'photo.jpg');
  const res = await fetch(NOTE_ENDPOINT, { method: 'POST', body, headers: { Accept: 'application/json' } });
  return res.ok;
}

/* ---------- Post it: card → envelope → post box ---------- */

const wait = (a) => a.finished.catch(() => {});
const easeInOut = 'cubic-bezier(0.65, 0, 0.35, 1)';
const easeOut = 'cubic-bezier(0.22, 1, 0.36, 1)';
let flight = null;

// Measured from the Figma exports (node 165:1978).
const MAIL = {
  closedRatio: 417 / 615, // closed envelope, height / width
  openOverBody: 640 / 400, // open envelope image height / its body height
  hinge: '37.5%', // where the flap meets the body, down the open image
};

function slotRect() {
  const slot = $('.pb-slot', activeBox).getBoundingClientRect();
  const onScreen = slot.width > 4 && slot.bottom > 0 && slot.top < innerHeight && slot.right > 0 && slot.left < innerWidth;
  return onScreen ? slot : null;
}

// The envelope is a stack of slices of the two Figma images, so the letter can sit
// between the back and the pocket, and the flap can fold over in 3D.
function buildEnvelope(letter, box) {
  const wrap = document.createElement('div');
  wrap.className = 'flight';
  wrap.setAttribute('aria-hidden', 'true');
  const img = (cls, src) => `<img class="mail ${cls}" src="${src}" alt="" draggable="false" />`;
  wrap.innerHTML = `
    <div class="mailer">
      ${img('mail-back', '/assets/mail-open.webp')}
      ${img('mail-flap-open', '/assets/mail-open.webp')}
      ${img('mail-pocket', '/assets/mail-open.webp')}
      ${img('mail-flap-shut', '/assets/mail-closed.webp')}
      ${img('mail-closed', '/assets/mail-closed.webp')}
      ${img('mail-seal', '/assets/wax-seal.webp')}
    </div>`;
  const env = $('.mailer', wrap);
  Object.assign(env.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
  env.style.setProperty('--open-h', `${box.h * MAIL.openOverBody}px`);
  letter.className = 'mailer-letter';
  Object.assign(letter.style, { left: `${box.lx}px`, top: `${box.ly}px`, width: `${box.lw}px`, height: `${box.lh}px` });
  env.insertBefore(letter, $('.mail-pocket', env));
  dialog.append(wrap);
  return wrap;
}

const imgsReady = (root) =>
  Promise.all([...root.querySelectorAll('img')].map((i) => (i.complete ? 0 : i.decode().catch(() => {}))));

// Flap goes from shut (folded down) to open (pointing up), or back.
async function foldFlap(env, open, duration = 460) {
  const shut = $('.mail-flap-shut', env), up = $('.mail-flap-open', env);
  const half = duration / 2;
  const opts = (easing) => ({ duration: half, easing, fill: 'forwards' });
  if (open) {
    await wait(shut.animate({ transform: ['rotateX(0deg)', 'rotateX(-90deg)'] }, opts('cubic-bezier(0.5, 0, 1, 1)')));
    shut.style.visibility = 'hidden';
    up.style.visibility = 'visible';
    await wait(up.animate({ transform: ['rotateX(90deg)', 'rotateX(0deg)'] }, opts('cubic-bezier(0, 0, 0.3, 1.2)')));
  } else {
    await wait(up.animate({ transform: ['rotateX(0deg)', 'rotateX(90deg)'] }, opts('cubic-bezier(0.5, 0, 1, 1)')));
    up.style.visibility = 'hidden';
    shut.style.visibility = 'visible';
    await wait(shut.animate({ transform: ['rotateX(-90deg)', 'rotateX(0deg)'] }, opts('cubic-bezier(0, 0, 0.3, 1.25)')));
  }
}

/* If the post box is off screen or cut off at the edge (the footer one on a phone, under
   "Write me"), bring it into view behind the sheet first, so the envelope always has
   somewhere to land. */
async function boxOnScreen() {
  if (reduce.matches) return;
  const art = () => ($('.pb-art', activeBox) || activeBox).getBoundingClientRect();
  let r = art();
  if (!r.width) return;
  const room = 16;
  let moved = false;
  // On a phone the footer street scrolls sideways; slide it over to the post box.
  const street = activeBox.closest('.ft-scroll');
  if (street && (r.left < room || r.right > innerWidth - room)) {
    street.scrollLeft += r.left + r.width / 2 - innerWidth * 0.62;
    moved = true;
  }
  r = art();
  if (r.top < room || r.bottom > innerHeight - room) {
    scrollToY(Math.max(0, scrollY + r.top + r.height / 2 - innerHeight * 0.62), { immediate: true });
    moved = true;
  }
  if (moved) await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}

async function postInto(letterReady) {
  await boxOnScreen();
  const slot = slotRect();
  if (reduce.matches || !slot) {
    return wait(card.animate({ opacity: [1, 0], transform: ['none', 'scale(0.96)'] }, { duration: 300, fill: 'forwards' }));
  }

  // Sizes: an envelope at most 360px wide, the letter tucked inside its body.
  const r = card.getBoundingClientRect();
  const w = Math.min(360, innerWidth * 0.72);
  const h = w * MAIL.closedRatio;
  const lw = w * 0.86, lh = lw / 1.5;
  const ccx = r.left + r.width / 2, ccy = r.top + r.height / 2;
  const box = { w, h, x: ccx - w / 2, y: Math.min(ccy + 60, innerHeight - h - 28), lw, lh, lx: (w - lw) / 2, ly: h - lh - w * 0.04 };

  // 1. The postcard lifts out and shrinks to letter size, above where the envelope will be.
  const hoverY = -(box.ly + lh * 0.9 + w * 0.2);
  const lcx = box.x + box.lx + lw / 2, lcy = box.y + box.ly + lh / 2;
  const k = lw / r.width;
  const to = `translate(${lcx - ccx}px, ${lcy + hoverY - ccy}px)`;
  const lift = card.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: `${to} rotate(-2deg) scale(${k})`, opacity: 1, offset: 0.7 },
      { transform: `${to} rotate(0deg) scale(${k})`, opacity: 0 },
    ],
    { duration: 640, easing: easeInOut, fill: 'forwards' }
  );

  const letter = await letterReady;
  flight = buildEnvelope(letter, box);
  const env = $('.mailer', flight);
  await imgsReady(flight);

  // The sealed-looking envelope slides up underneath while the card shrinks.
  env.animate({ transform: ['translateY(70px) scale(0.9)', 'none'], opacity: [0, 1] }, { duration: 520, easing: easeOut, fill: 'backwards' });
  letter.style.transform = `translateY(${hoverY}px)`;
  const t = Number(lift.currentTime) || 0;
  letter.animate({ opacity: [0, 1] }, { duration: 200, delay: Math.max(0, 448 - t), fill: 'both' });
  await wait(lift);
  flight.classList.add('front');

  // 2. The envelope opens.
  env.classList.add('opening'); // swap the flat closed image for the sliced one
  play('flapOpen');
  await foldFlap(env, true, 480);

  // 3. The letter slides down into the pocket.
  play('slide');
  await wait(letter.animate(
    { transform: [`translateY(${hoverY}px)`, `translateY(${hoverY * 0.15}px)`, 'translateY(0)'], offset: [0, 0.75, 1] },
    { duration: 640, easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'forwards' }
  ));

  // 4. It closes, and a wax seal is pressed on.
  play('flapClose', { delay: 160 });
  await foldFlap(env, false, 500);
  env.classList.remove('opening');
  const seal = $('.mail-seal', env);
  play('seal', { delay: 200 }); // as the seal lands, 60% in
  await wait(seal.animate(
    [
      { transform: 'translate(-50%, -50%) scale(1.9) rotate(-18deg)', opacity: 0 },
      { transform: 'translate(-50%, -50%) scale(0.9) rotate(2deg)', opacity: 1, offset: 0.6 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)', opacity: 1 },
    ],
    { duration: 380, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' }
  ));
  await wait(env.animate({ transform: ['none', 'scale(0.97)', 'none'] }, { duration: 260, easing: 'ease-out' }));

  // 5. The sealed envelope flies to the post box and drops through the slot.
  const er = env.getBoundingClientRect();
  const s = (slot.width * 0.9) / er.width;
  const dx = slot.left + slot.width / 2 - (er.left + er.width / 2);
  const ecy = er.top + er.height / 2;
  const line = slot.bottom;
  const eh = er.height * s;
  const above = line - eh / 2 - 3 - ecy;
  const inside = line + eh / 2 - ecy;
  const open = 'inset(-60% -60% -60% -60%)';
  play('whoosh');
  play('clunk', { delay: 1000 });
  await wait(env.animate(
    [
      { transform: 'none', clipPath: open, offset: 0 },
      { transform: 'translate(0px, -18px) rotate(-5deg) scale(0.94)', clipPath: open, offset: 0.2 },
      { transform: `translate(${dx}px, ${above}px) rotate(0deg) scale(${s})`, clipPath: open, offset: 0.72 },
      { transform: `translate(${dx}px, ${inside}px) rotate(0deg) scale(${s})`, clipPath: 'inset(0 0 100% 0)', offset: 1 },
    ],
    { duration: 1250, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', fill: 'forwards' }
  ));
}

/* ---------- Close with the X: crumple the postcard and toss it ---------- */

const BALL = `
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <radialGradient id="ballShade" cx="36%" cy="30%" r="78%">
        <stop offset="0" stop-color="#fffaf1"/><stop offset=".55" stop-color="#f0e4d0"/><stop offset="1" stop-color="#c9b493"/>
      </radialGradient>
    </defs>
    <path fill="url(#ballShade)" stroke="#b9a37f" stroke-width=".8" stroke-linejoin="round"
      d="M50 4 63 9 74 6 85 17 95 30 91 43 97 56 90 70 82 84 66 92 52 97 37 92 22 90 12 77 4 62 8 47 3 33 13 20 27 11 38 4Z"/>
    <path fill="#fff" opacity=".55" d="M27 13 41 22 52 26 38 4ZM63 9 66 36 85 17ZM8 47 22 30 18 58ZM48 64 62 55 66 92Z"/>
    <path fill="#8a6a45" opacity=".14" d="M66 36 84 62 95 30ZM35 52 48 64 30 78ZM62 55 90 70 84 62Z"/>
    <path fill="none" stroke="rgba(110,80,45,.38)" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"
      d="M22 30 41 38 52 26 66 36 78 28M18 58 35 52 48 64 62 55 84 62M41 38 35 52M52 26 48 64M66 36 62 55M30 78 48 64 63 80"/>
    <path stroke="#c7472f" stroke-width="2.4" stroke-linecap="round" d="M14 74 19 80M86 22 90 27"/>
    <path stroke="#2e5b8c" stroke-width="2.4" stroke-linecap="round" d="M20 84 24 88M78 12 82 16"/>
  </svg>`;

const SHAPES = [
  '0% 0%, 33% 0%, 66% 0%, 100% 0%, 100% 33%, 100% 66%, 100% 100%, 66% 100%, 33% 100%, 0% 100%, 0% 66%, 0% 33%',
  '4% 6%, 30% 3%, 70% 9%, 95% 2%, 91% 36%, 98% 62%, 93% 95%, 64% 89%, 36% 97%, 6% 92%, 3% 60%, 9% 30%',
  '22% 10%, 40% 2%, 68% 8%, 86% 18%, 96% 42%, 90% 66%, 80% 88%, 56% 98%, 30% 92%, 10% 78%, 2% 52%, 8% 28%',
];

async function crumpleAway() {
  if (!dialog.open || busy || closing) return;
  if (reduce.matches) return closeSheet();
  busy = true;
  dialog.classList.add('posting', 'binning');

  const r = card.getBoundingClientRect();
  const size = Math.min(96, r.width * 0.3);
  const sx = size / r.width, sy = size / r.height;
  const crease = document.createElement('span');
  crease.className = 'pc-crease';
  card.append(crease);

  // 1. Scrunch: the card buckles, creases and squeezes into a ball.
  play('crumple');
  crease.animate({ opacity: [0, 0.9] }, { duration: 420, easing: 'ease-in', fill: 'forwards' });
  await wait(card.animate(
    [
      { transform: 'none', clipPath: `polygon(${SHAPES[0]})`, filter: 'brightness(1)' },
      { transform: 'scale(0.86, 0.8) rotate(-4deg)', clipPath: `polygon(${SHAPES[1]})`, offset: 0.35 },
      { transform: `scale(${sx * 2}, ${sy * 2}) rotate(7deg)`, clipPath: `polygon(${SHAPES[2]})`, filter: 'brightness(0.93)', offset: 0.72 },
      { transform: `scale(${sx}, ${sy}) rotate(-10deg)`, clipPath: `polygon(${SHAPES[2]})`, filter: 'brightness(0.9)' },
    ],
    { duration: 560, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', fill: 'forwards' }
  ));

  // 2. Swap in a paper ball and toss it: a little hop, then down and away.
  const ball = document.createElement('div');
  ball.className = 'paper-ball';
  ball.innerHTML = BALL;
  Object.assign(ball.style, {
    left: `${r.left + r.width / 2 - size / 2}px`,
    top: `${r.top + r.height / 2 - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
  });
  dialog.append(ball);
  card.animate({ opacity: [1, 0] }, { duration: 90, fill: 'forwards' });
  ball.animate({ opacity: [0, 1], transform: ['scale(0.9) rotate(-10deg)', 'scale(1) rotate(-10deg)'] }, { duration: 90, fill: 'backwards' });
  const drift = (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 40);
  const fall = innerHeight - r.top - r.height / 2 + size + 40;
  play('whoosh', { gain: 0.5 });
  play('thud', { delay: 760 });
  await wait(ball.animate(
    [
      { transform: 'translate(0, 0) rotate(-10deg)', easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' },
      { transform: `translate(${drift * 0.3}px, -56px) rotate(80deg)`, offset: 0.28, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
      { transform: `translate(${drift}px, ${fall}px) rotate(420deg)` },
    ],
    { duration: 820, fill: 'forwards' }
  ));

  ball.remove();
  crease.remove();
  busy = false;
  finishClose();
  dialog.classList.remove('binning');
  resetCard();
}

function clearFlight() {
  flight?.remove();
  flight = null;
}

function gulp() {
  if (reduce.matches) return;
  $('.pb-art', activeBox).animate(
    { scale: [1, 1.06, 0.97, 1.01, 1], rotate: ['0deg', '-2.5deg', '1.5deg', '-0.5deg', '0deg'] },
    { duration: 700, easing: 'ease-out' }
  );
}

function thank() {
  const box = activeBox;
  play('chime', { delay: 120 });
  box.classList.remove('thanked');
  void box.offsetWidth;
  box.classList.add('thanked');
  setTimeout(() => box.classList.remove('thanked'), 3000);
}

/* A small paper note at the bottom of the screen, so it's always clear the postcard went,
   even when the post box itself is off screen. */
const toast = document.createElement('div');
toast.className = 'note-toast';
toast.setAttribute('role', 'status');
toast.setAttribute('aria-live', 'polite');
toast.innerHTML = '<strong class="nt-title"></strong><span class="nt-line"></span>';
document.body.append(toast);
let toastTimer = 0;
function posted(note) {
  $('.nt-title', toast).textContent = 'Posted!';
  $('.nt-line', toast).textContent = note.email
    ? 'Your note is on its way to me. I’ll write back soon.'
    : 'Your note is on its way to me. Thank you!';
  clearTimeout(toastTimer);
  toast.classList.remove('show');
  void toast.offsetWidth;
  toast.classList.add('show');
  toastTimer = setTimeout(() => toast.classList.remove('show'), 4200);
}
toast.addEventListener('click', () => toast.classList.remove('show'));

function resetCard() {
  form.reset();
  clearPhoto();
  updateCount();
  showError('');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  const problem = validate();
  if (problem) return rejectWith(problem);

  busy = true;
  sendBtn.disabled = saveBtn.disabled = true;
  const note = gather();
  const sent = deliver(note).catch(() => false);

  const letterReady = drawPostcard(note);

  dialog.classList.add('posting');
  await postInto(letterReady);
  gulp();
  const ok = await sent;

  if (ok) {
    busy = false;
    finishClose();
    clearFlight();
    resetCard();
    thank();
    posted(note);
  } else {
    // Bring the card back out with the draft intact.
    clearFlight();
    dialog.classList.remove('posting');
    card.getAnimations().forEach((a) => a.cancel());
    card.animate({ opacity: [0, 1], transform: ['scale(0.96)', 'none'] }, { duration: 260, easing: 'ease-out' });
    showError('Couldn’t post it just now — check your connection and try again.');
    busy = false;
  }
  sendBtn.disabled = saveBtn.disabled = false;
});

/* ---------- Save a copy (PNG) ---------- */

function wrapLines(g, text, width) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      const test = line ? `${line} ${word}` : word;
      if (g.measureText(test).width > width && line) {
        out.push(line);
        line = word;
      } else line = test;
    }
    out.push(line);
  }
  return out;
}

async function drawPostcard(note) {
  await Promise.all([
    document.fonts.load('48px Hunted'),
    document.fonts.load('26px Newspaper'),
    document.fonts.load('600 22px Urbanist'),
  ]).catch(() => {});
  const W = 1500, H = 1000, B = 28;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');

  // Airmail border
  g.fillStyle = '#fbf5ec';
  g.fillRect(0, 0, W, H);
  g.save();
  g.translate(W / 2, H / 2);
  g.rotate(-Math.PI / 4);
  for (let x = -W * 1.5; x < W * 1.5; x += 92) {
    g.fillStyle = '#c7472f';
    g.fillRect(x, -W * 1.5, 26, W * 3);
    g.fillStyle = '#2e5b8c';
    g.fillRect(x + 46, -W * 1.5, 26, W * 3);
  }
  g.restore();
  g.fillStyle = '#fdf8f0';
  g.beginPath();
  g.roundRect ? g.roundRect(B, B, W - B * 2, H - B * 2, 14) : g.rect(B, B, W - B * 2, H - B * 2);
  g.fill();

  // Photo, as a little polaroid
  let x0 = 100;
  if (photo) {
    const px = 80, py = 90, pw = 580, ph = 820, pad = 22;
    g.save();
    g.translate(px + pw / 2, py + ph / 2);
    g.rotate(-0.025);
    g.shadowColor = 'rgba(60,30,10,0.25)';
    g.shadowBlur = 24;
    g.shadowOffsetY = 8;
    g.fillStyle = '#fff';
    g.fillRect(-pw / 2, -ph / 2, pw, ph);
    g.shadowColor = 'transparent';
    const iw = pw - pad * 2, ih = ph - pad - 110;
    const src = photo.canvas;
    const k = Math.max(iw / src.width, ih / src.height);
    const sw = iw / k, sh = ih / k;
    g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, -pw / 2 + pad, -ph / 2 + pad, iw, ih);
    g.restore();
    x0 = 730;
  }
  const right = W - 110;

  // Postmark
  const mx = W - 190, my = 175;
  g.save();
  g.strokeStyle = g.fillStyle = 'rgba(196, 87, 42, 0.85)';
  g.lineWidth = 4;
  g.beginPath(); g.arc(mx, my, 88, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3;
  g.beginPath(); g.arc(mx, my, 56, 0, Math.PI * 2); g.stroke();
  g.font = '600 19px Urbanist, system-ui, sans-serif';
  const ring = 'PRONOY’S POSTBOX · SAY HELLO · ';
  const step = (Math.PI * 2) / ring.length;
  [...ring].forEach((ch, i) => {
    g.save();
    g.translate(mx, my);
    g.rotate(i * step - Math.PI / 2);
    g.translate(0, -66);
    g.fillText(ch, -g.measureText(ch).width / 2, 0);
    g.restore();
  });
  g.font = '600 24px Urbanist, system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(note.date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase(), mx, my + 10);
  g.restore();

  // To / lines / message / from
  g.fillStyle = '#3a2416';
  g.font = '46px Hunted, cursive';
  g.fillText('To Pronoy Sharma,', x0, 170);
  const top = 300, gap = 66, bottom = H - 170;
  g.strokeStyle = 'rgba(111, 44, 6, 0.18)';
  g.lineWidth = 2;
  for (let y = top; y <= bottom; y += gap) {
    g.beginPath(); g.moveTo(x0, y); g.lineTo(right, y); g.stroke();
  }
  g.font = '50px Hunted, cursive';
  const lines = wrapLines(g, note.message || 'Hello!', right - x0 - 6);
  const maxLines = Math.floor((bottom - top) / gap) + 1;
  lines.slice(0, maxLines).forEach((ln, i) => g.fillText(ln, x0 + 4, top + i * gap - 14));
  g.font = '48px Hunted, cursive';
  g.textAlign = 'right';
  g.fillText(`from ${note.name || 'a friend'}`, right, H - 90);
  return c;
}

async function renderPostcard(note) {
  const c = await drawPostcard(note);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}

saveBtn.addEventListener('click', async () => {
  const problem = validate();
  if (problem) return rejectWith(problem);
  saveBtn.disabled = true;
  try {
    const blob = await renderPostcard(gather());
    const file = new File([blob], 'postcard-to-pronoy.png', { type: 'image/png' });
    // Phones: the share sheet lets people save straight to Photos.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'My postcard to Pronoy' });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    const label = saveBtn.textContent;
    play('pop');
    saveBtn.textContent = 'Saved ✓';
    setTimeout(() => (saveBtn.textContent = label), 1800);
  } finally {
    saveBtn.disabled = false;
  }
});
