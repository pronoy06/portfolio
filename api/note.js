/* ---------- Post box delivery: POST /api/note ----------
 *
 * The post box (src/sections/note/note.js) sends a multipart form here:
 *   message  (≤ 400 chars)  name (≤ 60)  email (optional, ≤ 120)  photo (optional JPEG/PNG/WebP)
 * This turns it into an email and sends it through Resend to NOTE_TO_EMAIL,
 * with the photo attached and "reply" going straight to the sender.
 *
 * Needs three environment variables (Vercel → Settings → Environment Variables,
 * or .env.local for `npm run dev`):
 *   RESEND_API_KEY   secret, starts with re_
 *   NOTE_TO_EMAIL    where postcards land (your Gmail)
 *   NOTE_FROM_EMAIL  postbox@notes.pronoyux.in (must be on the domain verified in Resend)
 *
 * On Vercel this file is a function by itself. Locally, scripts/vite-api.mjs
 * runs it inside the Vite dev server, so postcards can be tested before launch.
 */

const LIMITS = { message: 400, name: 60, email: 120 };
// Vercel refuses request bodies over 4.5 MB; the post box shrinks photos to ~1600px JPEG well under this.
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

// Best-effort flood control: 5 postcards per 10 minutes per IP, per running instance.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const recent = new Map();

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const clean = (value, max) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);

const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const looksLikeEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

function tooMany(ip) {
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5000) recent.clear();
  return hits.length > MAX_PER_WINDOW;
}

// Only accept posts from the page itself (same host), not from other websites.
function sameSite(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true; // some privacy tools strip it; the other checks still apply
  try {
    return new URL(origin).host === request.headers.get('host');
  } catch {
    return false;
  }
}

function emailBody({ message, name, email, sentAt, hasPhoto }) {
  const from = name || 'Someone';
  const lines = message ? escapeHtml(message).replace(/\n/g, '<br>') : '<em style="color:#8a7b6b">(no note, just a photo)</em>';
  const replyLine = email
    ? `Hit reply to write back to <a href="mailto:${escapeHtml(email)}" style="color:#7a4b2a">${escapeHtml(email)}</a>.`
    : 'They didn’t leave an email, so this one can’t be answered.';

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f3e7d9;font-family:Georgia,'Times New Roman',serif;color:#2b2118">
  <div style="max-width:520px;margin:0 auto;background:#fffaf2;border:1px solid #e3d3bf;border-radius:6px;padding:28px 28px 22px">
    <div style="font:600 12px/1 Helvetica,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#a0866b">A postcard from the post box</div>
    <p style="font-size:18px;line-height:1.55;margin:18px 0 22px">${lines}</p>
    <p style="font-size:16px;margin:0 0 4px">&mdash; ${escapeHtml(from)}</p>
    ${hasPhoto ? '<p style="font:13px/1.4 Helvetica,Arial,sans-serif;color:#8a7b6b;margin:14px 0 0">📎 They sent a photo with it (attached).</p>' : ''}
    <hr style="border:0;border-top:1px dashed #e3d3bf;margin:22px 0 14px">
    <p style="font:13px/1.5 Helvetica,Arial,sans-serif;color:#8a7b6b;margin:0">${replyLine}<br>Posted ${escapeHtml(sentAt)} via pronoyux.in</p>
  </div></body></html>`;

  const text = [
    'A postcard from the post box',
    '',
    message || '(no note, just a photo)',
    '',
    `- ${from}`,
    hasPhoto ? '(photo attached)' : '',
    '',
    email ? `Reply to: ${email}` : 'No email left.',
    `Posted ${sentAt} via pronoyux.in`,
  ]
    .filter((l, i, all) => l || all[i - 1])
    .join('\n');

  return { html, text };
}

async function handle(request) {
  if (request.method !== 'POST') return json(405, { ok: false, error: 'Use POST.' });
  if (!sameSite(request)) return json(403, { ok: false, error: 'Not allowed.' });

  const { RESEND_API_KEY: key, NOTE_TO_EMAIL: to, NOTE_FROM_EMAIL: from } = process.env;
  if (!key || !to || !from) {
    console.error('[note] Missing RESEND_API_KEY, NOTE_TO_EMAIL or NOTE_FROM_EMAIL.');
    return json(500, { ok: false, error: 'The post box isn’t set up yet.' });
  }

  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  if (tooMany(ip)) return json(429, { ok: false, error: 'That’s a lot of postcards. Try again in a few minutes.' });

  let form;
  try {
    form = await request.formData();
  } catch {
    return json(400, { ok: false, error: 'That postcard couldn’t be read.' });
  }

  // Hidden "website" field: people never fill it in, bots usually do. Pretend it worked.
  if (clean(form.get('website'), 200)) return json(200, { ok: true });

  const message = clean(form.get('message'), LIMITS.message);
  const name = clean(form.get('name'), LIMITS.name);
  let email = clean(form.get('email'), LIMITS.email);
  if (email && !looksLikeEmail(email)) email = '';

  const file = form.get('photo');
  const photo = file && typeof file === 'object' && file.size > 0 ? file : null;
  if (photo) {
    if (!PHOTO_TYPES.has(photo.type)) return json(400, { ok: false, error: 'Photos need to be JPEG, PNG or WebP.' });
    if (photo.size > MAX_PHOTO_BYTES) return json(413, { ok: false, error: 'That photo is too big.' });
  }
  if (!message && !photo) return json(400, { ok: false, error: 'Write a few words or add a photo first.' });

  const sentAt = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date());
  const { html, text } = emailBody({ message, name, email, sentAt: `${sentAt} IST`, hasPhoto: !!photo });

  const payload = {
    from: `Post box <${from}>`,
    to: [to],
    subject: `A postcard from ${name || 'someone'}`,
    html,
    text,
  };
  if (email) payload.reply_to = email;
  if (photo) {
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[photo.type];
    payload.attachments = [
      { filename: `postcard-photo.${ext}`, content: Buffer.from(await photo.arrayBuffer()).toString('base64') },
    ];
  }

  let res;
  try {
    res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error('[note] Could not reach Resend:', err.message);
    return json(502, { ok: false, error: 'The post box is jammed. Try again in a bit.' });
  }

  if (!res.ok) {
    // Log Resend's reason (never the postcard itself) so it shows in Vercel's logs.
    console.error('[note] Resend refused the email:', res.status, (await res.text()).slice(0, 300));
    return json(502, { ok: false, error: 'The post box is jammed. Try again in a bit.' });
  }

  const { id } = await res.json().catch(() => ({}));
  return json(200, { ok: true, id });
}

export default { fetch: handle };
