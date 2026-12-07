// PalPal (પળપળ) · Fenu & Manu — Cloudflare Worker
// Serves fully rendered pages, streams private Drive videos, sends iPhone push
// notifications, and runs the hourly reminder cron. Data lives in Google Sheets/Drive
// behind the Apps Script web app.

import { dayRange, localDate, localHour, validTz, prettyDate, shortDate, ago } from './tz.js';
import { sendPush, b64u } from './push.js';
import * as ui from './ui.js';
import { installHtml, privacyHtml, termsHtml } from './legal.js';
import { CONFIG } from './config.js';

/** Built-in settings from config.js, overridden by any Cloudflare secret/variable with the same name. */
function withConfig(env) {
  const out = { ...CONFIG };
  for (const k of Object.keys(env || {})) if (env[k] !== undefined && env[k] !== '') out[k] = env[k];
  return out;
}

const HOUR = 3600 * 1000;
const te = new TextEncoder();

/** ArrayBuffer → base64 (no Node APIs needed, so it also runs when pasted into Cloudflare's editor). */
function toB64(buf) {
  const bytes = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/* ================================================================ helpers */

const html = (body, status = 200, extra = {}) => new Response(body, {
  status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff', ...extra }
});
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const redirect = (to, extra = {}) => new Response(null, { status: 303, headers: { location: to, ...extra } });

async function gas(env, action, data = {}) {
  const res = await fetch(env.GAS_URL, {
    method: 'POST', redirect: 'follow',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key: env.GAS_KEY, action, ...data })
  });
  const text = await res.text();
  let out;
  try { out = JSON.parse(text); } catch { throw new Error(`Apps Script returned ${res.status}: ${text.slice(0, 200)}`); }
  if (!out.ok) throw new Error(out.error || 'Apps Script error');
  return out.data;
}

/* ---- edge cache with stale-while-revalidate: pages render instantly, data refreshes behind the scenes */
const cacheReq = (env, k) => new Request(`${env.APP_URL}/__c/${encodeURIComponent(k)}`);

async function cached(env, ctx, key, maxAgeSec, loader) {
  const cache = caches.default;
  const req = cacheReq(env, key);
  const refresh = async () => {
    const val = await loader();
    await cache.put(req, new Response(JSON.stringify(val), {
      headers: { 'content-type': 'application/json', 'cache-control': 'max-age=2592000', 'x-at': String(Date.now()) }
    }));
    return val;
  };
  const hit = await cache.match(req);
  if (hit) {
    const at = Number(hit.headers.get('x-at') || 0);
    const val = await hit.json();
    if (Date.now() - at > maxAgeSec * 1000) ctx.waitUntil(refresh().catch(() => {}));
    return val;
  }
  return refresh();
}

async function forget(env, ...keys) {
  await Promise.all(keys.map((k) => caches.default.delete(cacheReq(env, k))));
}

const meKey = 'me';
const dayKey = (viewer, date, tz) => `day:${viewer}:${date}:${tz}`;
const clipKey = (id, viewer) => `clip:${id}:${viewer}`;

async function getMe(env, ctx) { return cached(env, ctx, meKey, 20, () => gas(env, 'me')); }

/** After anything changes at time `ts`, drop the cached days that contain it (for both people). */
async function invalidateAt(env, ctx, ts, clipId) {
  const me = await getMe(env, ctx);
  const keys = [meKey];
  for (const u of me.users) {
    keys.push(dayKey(u.id, localDate(u.tz, ts), u.tz));
    if (clipId) keys.push(clipKey(clipId, u.id));
  }
  await forget(env, ...keys);
}

/* ---- sessions: secret code → signed cookie */
async function hmacB64(secret, msg) {
  const k = await crypto.subtle.importKey('raw', te.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, te.encode(msg)));
}

async function makeSession(env, user) {
  const exp = Date.now() + 180 * 24 * HOUR;
  const sig = await hmacB64(env.SESSION_SECRET, `${user}.${exp}`);
  return `pp=${user}.${exp}.${sig}; Path=/; Max-Age=${180 * 24 * 3600}; HttpOnly; Secure; SameSite=Lax`;
}

async function sessionUser(req, env) {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)pp=([^;]+)/);
  if (!m) return null;
  const [user, exp, sig] = m[1].split('.');
  if (!user || !exp || !sig || Number(exp) < Date.now()) return null;
  if (user !== 'fenu' && user !== 'manu') return null;
  return (await hmacB64(env.SESSION_SECRET, `${user}.${exp}`)) === sig ? user : null;
}

async function sha(text) {
  const d = await crypto.subtle.digest('SHA-256', te.encode('palpal:' + String(text).trim()));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Password hashes changed in Settings live in Apps Script; until then the default password works. */
async function passwordOk(env, ctx, user, input) {
  let stored = {};
  try { stored = await cached(env, ctx, 'auth', 300, () => gas(env, 'getAuth')); } catch {}
  const h = await sha(input);
  if (stored[user]) return h === stored[user];
  return h === (await sha(env.DEFAULT_PASSWORD || '2704'));
}

/* ---- private Drive media, streamed through the Worker and kept at the edge */
let tokenMem = null;
async function driveToken(env, force = false) {
  if (!force && tokenMem && tokenMem.expires > Date.now() + 60000) return tokenMem.token;
  const req = cacheReq(env, '__token');
  if (!force) {
    const hit = await caches.default.match(req);
    if (hit) { const t = await hit.json(); if (t.expires > Date.now() + 60000) { tokenMem = t; return t.token; } }
  }
  const t = await gas(env, 'token');
  tokenMem = t;
  await caches.default.put(req, new Response(JSON.stringify(t), { headers: { 'cache-control': 'max-age=2400' } }));
  return t.token;
}

async function media(req, env, ctx, id, url) {
  if (!/^[\w-]{10,}$/.test(id)) return new Response('Bad id', { status: 400 });
  const key = new Request(`${env.APP_URL}/__m/${id}`);
  let buf, type;
  const hit = await caches.default.match(key);
  if (hit) {
    buf = await hit.arrayBuffer();
    type = hit.headers.get('content-type');
  } else {
    let token = await driveToken(env);
    let r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.status === 401) {
      token = await driveToken(env, true);
      r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
    }
    if (!r.ok) return new Response('Not found', { status: 404 });
    buf = await r.arrayBuffer();
    type = r.headers.get('content-type') || 'application/octet-stream';
    ctx.waitUntil(caches.default.put(key, new Response(buf.slice(0), {
      headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable' }
    })));
  }
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=31536000, immutable' };
  const dl = url.searchParams.get('dl');
  if (dl) headers['content-disposition'] = `attachment; filename="${dl.replace(/[^\w.-]/g, '')}"`;
  const size = buf.byteLength;
  const range = req.headers.get('range');
  const m = range && range.match(/bytes=(\d*)-(\d*)/);
  if (m) {
    let start = m[1] === '' ? size - Number(m[2]) : Number(m[1]);
    let end = m[1] !== '' && m[2] !== '' ? Number(m[2]) : size - 1;
    start = Math.max(0, start); end = Math.min(end, size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    return new Response(buf.slice(start, end + 1), { status: 206, headers: { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) } });
  }
  return new Response(buf, { headers: { ...headers, 'content-length': String(size) } });
}

/* ---- notifications */
async function notify(env, userId, message) {
  if (!env.VAPID_PRIVATE_JWK) return 0;
  const subs = await gas(env, 'pushSubs', { user: userId });
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      const status = await sendPush(env, s, message);
      if (status === 404 || status === 410) await gas(env, 'removePush', { endpoint: s.endpoint });
      else if (status < 300) sent++;
    } catch (e) { console.log('push failed', e.message); }
  }));
  return sent;
}

function other(users, me) { return users.find((u) => u.id !== me); }
function nameOf(users, id) { return (users.find((u) => u.id === id) || {}).name || id; }

/* ================================================================ pages */

async function feed(req, env, ctx, me, url) {
  const { users } = await getMe(env, ctx);
  const meU = users.find((u) => u.id === me);
  const today = localDate(meU.tz);
  let date = url.searchParams.get('d') || today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) date = today;
  const [start, end] = dayRange(meU.tz, date);
  const data = await cached(env, ctx, dayKey(me, date, meU.tz), date === today ? 15 : 600,
    () => gas(env, 'day', { viewer: me, start, end, date }));
  const songId = data.dayMusic || meU.defaultMusic;
  const song = data.music.find((m) => m.id === songId);
  return html(ui.feedPage({ me, users: data.users, data, date, today, songName: song?.name }));
}

async function clipView(req, env, ctx, me, id) {
  const data = await cached(env, ctx, clipKey(id, me), 15, () => gas(env, 'clip', { id, viewer: me }));
  if (!data) return redirect('/');
  return html(ui.clipPage({ me, users: data.users, data }));
}

async function musicView(req, env, ctx, me, url) {
  const { users } = await getMe(env, ctx);
  const meU = users.find((u) => u.id === me);
  const today = localDate(meU.tz);
  const day = url.searchParams.get('day');
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
    const [start, end] = dayRange(meU.tz, day);
    const data = await cached(env, ctx, dayKey(me, day, meU.tz), day === today ? 15 : 600,
      () => gas(env, 'day', { viewer: me, start, end, date: day }));
    return html(ui.musicPage({ me, users: data.users, music: data.music, day, dayMusic: data.dayMusic, today }));
  }
  const m = await cached(env, ctx, 'music', 30, () => gas(env, 'music'));
  return html(ui.musicPage({ me, users: m.users, music: m.music, day: null, dayMusic: '', today }));
}

async function vlogsView(req, env, ctx, me, url) {
  const { users } = await getMe(env, ctx);
  const meU = users.find((u) => u.id === me);
  const vlogs = await cached(env, ctx, `vlogs:${me}`, 60, () => gas(env, 'vlogs', { user: me }));
  return html(ui.vlogsPage({ me, vlogs, sel: url.searchParams.get('d'), today: localDate(meU.tz) }));
}

async function settingsView(req, env, ctx, me) {
  const [{ users }, m] = await Promise.all([getMe(env, ctx), cached(env, ctx, 'music', 30, () => gas(env, 'music'))]);
  const admin = me === (env.ADMIN_USER || 'fenu');
  const conn = admin ? await gas(env, 'getConnection') : null;
  return html(ui.settingsPage({ me, users, music: m.music, admin, conn }));
}

/* ================================================================ API */

async function readJson(req) { try { return await req.json(); } catch { return {}; } }

async function api(req, env, ctx, me, path) {
  const meData = await getMe(env, ctx);
  const users = meData.users;
  const meU = users.find((u) => u.id === me);
  const partner = other(users, me);

  if (path === '/api/clip' && req.method === 'POST') {
    const form = await req.formData();
    const video = form.get('video');
    if (!video || typeof video === 'string') return json({ error: 'No video' }, 400);
    if (video.size > 35 * 1024 * 1024) return json({ error: 'That video is too big. Keep moments under 15 seconds.' }, 413);
    const thumb = form.get('thumb');
    const ts = Date.now();
    const kind = form.get('kind') === 'talk' ? 'talk' : 'moment';
    const duration = Math.min(15, Math.max(0.5, Number(form.get('duration')) || 3));
    const caption = String(form.get('caption') || '').slice(0, 80);
    const res = await gas(env, 'addClip', {
      user: me, ts, tz: meU.tz, duration, kind, caption,
      mime: (video.type || 'video/mp4').split(';')[0],
      video: toB64(await video.arrayBuffer()),
      thumb: thumb && typeof thumb !== 'string' ? toB64(await thumb.arrayBuffer()) : ''
    });
    await invalidateAt(env, ctx, ts);
    if (partner?.notifyPartner) {
      ctx.waitUntil(notify(env, partner.id, {
        title: `💗 ${meU.name} shared a moment`,
        body: caption || (kind === 'talk' ? `${meU.name} has something to tell you 🎙` : 'Tap to see it'),
        url: `/c/${res.id}`, tag: `clip-${res.id}`
      }));
    }
    return json({ id: res.id });
  }

  const clipAct = path.match(/^\/api\/clip\/([\w-]+)\/(delete|caption)$/);
  if (clipAct && req.method === 'POST') {
    const b = await readJson(req);
    if (clipAct[2] === 'delete') await gas(env, 'deleteClip', { user: me, id: clipAct[1] });
    else await gas(env, 'editCaption', { user: me, id: clipAct[1], caption: String(b.caption || '').slice(0, 80) });
    await invalidateAt(env, ctx, Number(b.ts) || Date.now(), clipAct[1]);
    return json({ ok: true });
  }

  if (path === '/api/like' && req.method === 'POST') {
    const b = await readJson(req);
    const r = await gas(env, 'like', { user: me, clipId: b.id });
    await invalidateAt(env, ctx, Number(b.ts) || Date.now(), b.id);
    if (r.liked && r.clipOwner && r.clipOwner !== me) {
      ctx.waitUntil(notify(env, r.clipOwner, { title: `♥ ${meU.name} loved your moment`, body: 'Tap to see it', url: `/c/${b.id}`, tag: `like-${b.id}` }));
    }
    return json(r);
  }

  if (path === '/api/comment' && req.method === 'POST') {
    const b = await readJson(req);
    const text = String(b.text || '').trim().slice(0, 500);
    if (!text) return json({ error: 'Empty' }, 400);
    const r = await gas(env, 'comment', { user: me, clipId: b.id, text });
    await invalidateAt(env, ctx, Number(b.ts) || Date.now(), b.id);
    if (partner) ctx.waitUntil(notify(env, partner.id, { title: `💬 ${meU.name}`, body: text, url: `/c/${b.id}`, tag: `cm-${b.id}` }));
    return json({ id: r.id, name: meU.name });
  }

  if (path === '/api/music' && req.method === 'POST') {
    const form = await req.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') return json({ error: 'No file' }, 400);
    if (file.size > 25 * 1024 * 1024) return json({ error: 'Songs must be under 25 MB.' }, 413);
    const r = await gas(env, 'addMusic', {
      user: me, name: String(form.get('name') || 'Untitled song').slice(0, 80),
      duration: Number(form.get('duration')) || 0, start: 0, end: 0,
      mime: file.type || 'audio/mpeg', data: toB64(await file.arrayBuffer())
    });
    await forget(env, 'music');
    return json(r);
  }

  const mus = path.match(/^\/api\/music\/([\w-]+)(\/delete)?$/);
  if (mus && req.method === 'POST') {
    if (mus[2]) await gas(env, 'deleteMusic', { id: mus[1] });
    else {
      const b = await readJson(req);
      const ch = { id: mus[1] };
      if (b.name !== undefined) ch.name = String(b.name).slice(0, 80);
      if (b.start !== undefined) ch.start = Math.max(0, Number(b.start) || 0);
      if (b.end !== undefined) ch.end = Math.max(0, Number(b.end) || 0);
      await gas(env, 'updateMusic', ch);
    }
    await forget(env, 'music', dayKey(me, localDate(meU.tz), meU.tz));
    return json({ ok: true });
  }

  if (path === '/api/daymusic' && req.method === 'POST') {
    const b = await readJson(req);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) return json({ error: 'bad date' }, 400);
    await gas(env, 'setDayMusic', { user: me, date: b.date, musicId: b.musicId || '' });
    await forget(env, dayKey(me, b.date, meU.tz));
    return json({ ok: true });
  }

  if (path === '/api/settings' && req.method === 'POST') {
    const b = await readJson(req);
    const c = b.changes || {};
    const ok = {};
    if (c.name !== undefined) ok.name = String(c.name).trim().slice(0, 30) || meU.name;
    if (c.email !== undefined) ok.email = String(c.email).trim().slice(0, 120);
    if (c.tz !== undefined) { if (!validTz(c.tz)) return json({ error: 'Unknown time zone' }, 400); ok.tz = c.tz; }
    for (const k of ['awakeStart', 'awakeEnd']) if (c[k] !== undefined) ok[k] = Math.min(24, Math.max(0, Math.round(Number(c[k]))));
    for (const k of ['remindPush', 'remindEmail', 'notifyPartner']) if (c[k] !== undefined) ok[k] = !!c[k];
    if (c.defaultMusic !== undefined) ok.defaultMusic = String(c.defaultMusic);
    await gas(env, 'settings', { user: me, changes: ok });
    await forget(env, meKey, 'music');
    return json({ ok: true });
  }

  if (path === '/api/push/subscribe' && req.method === 'POST') {
    const b = await readJson(req);
    if (!b.endpoint || !b.keys?.p256dh || !b.keys?.auth) return json({ error: 'bad subscription' }, 400);
    await gas(env, 'addPush', { user: me, endpoint: b.endpoint, p256dh: b.keys.p256dh, auth: b.keys.auth });
    return json({ ok: true });
  }
  if (path === '/api/push/unsubscribe' && req.method === 'POST') {
    const b = await readJson(req);
    await gas(env, 'removePush', { endpoint: b.endpoint });
    return json({ ok: true });
  }
  if (path === '/api/push/test' && req.method === 'POST') {
    const n = await notify(env, me, { title: 'PalPal 💗', body: `Hi ${meU.name}! iPhone notifications are working.`, url: '/', tag: 'test' });
    return json({ sent: n });
  }
  if (path === '/api/push/key') return json({ key: env.VAPID_PUBLIC || '' });

  if (path === '/api/password' && req.method === 'POST') {
    const b = await readJson(req);
    const next = String(b.next || '').trim();
    if (next.length < 4) return json({ error: 'Use at least 4 characters' }, 400);
    if (!(await passwordOk(env, ctx, me, b.current || ''))) return json({ error: 'Current password is wrong' }, 403);
    await gas(env, 'setPassword', { user: me, hash: await sha(next) });
    await forget(env, 'auth');
    return json({ ok: true });
  }

  if (path.startsWith('/api/connection')) {
    if (me !== (env.ADMIN_USER || 'fenu')) return json({ error: 'Only Fenil can change connections' }, 403);
    const b = await readJson(req);
    if (path === '/api/connection/test') {
      await gas(env, 'testMail', { to: meU.email, link: env.APP_URL });
      return json({ ok: true, to: meU.email });
    }
    const r = await gas(env, 'setConnection', { token: b.token || undefined, from: b.from, fromName: b.fromName, apiBase: b.apiBase });
    return json(r);
  }

  return json({ error: 'Not found' }, 404);
}

/* ---- called by the GitHub Actions compiler when a vlog is ready */
async function vlogDone(req, env, ctx) {
  if (req.headers.get('authorization') !== `Bearer ${env.GAS_KEY}`) return json({ error: 'unauthorised' }, 401);
  const b = await readJson(req);
  const r = await gas(env, 'vlogDone', { ...b, appUrl: env.APP_URL });
  await forget(env, `vlogs:${b.user}`);
  const { users } = await getMe(env, ctx);
  const u = users.find((x) => x.id === b.user);
  if (u) await forget(env, dayKey(u.id, b.date, u.tz));
  ctx.waitUntil(notify(env, b.user, {
    title: `🎬 Your PalPal for ${shortDate(b.date)} is ready`,
    body: `${b.count} little moments, stitched with your song. Tap to watch 💗`,
    url: `/vlogs?d=${b.date}`, tag: `vlog-${b.date}`
  }));
  return json({ ok: true, ...r });
}

/* ================================================================ hourly nudges (cron) */

async function reminders(env) {
  const s = await gas(env, 'reminderState');
  const now = Date.now();
  for (const u of s.users) {
    const h = localHour(u.tz, now);
    const end = u.awakeEnd || 24;
    if (h < u.awakeStart || h >= end) continue;
    const last = s.lastPosts[u.id];
    if (last && now - last < 55 * 60 * 1000) continue;
    const p = s.users.find((x) => x.id !== u.id);
    const pl = p && s.lastPosts[p.id];
    const body = pl && now - pl < HOUR
      ? `${p.name} posted ${ago(pl, now)}. Your turn 💗`
      : `A tiny 3-second moment for ${p ? p.name : 'your person'}? ✨`;
    const title = ['⏰ What are you up to?', '📸 Moment o\'clock!', '💗 Show me your hour', '✨ Quick little clip?'][h % 4];
    if (u.remindPush && env.VAPID_PRIVATE_JWK) {
      for (const sub of s.subs.filter((x) => x.user === u.id)) {
        try {
          const st = await sendPush(env, sub, { title, body, url: '/record', tag: 'nudge' });
          if (st === 404 || st === 410) await gas(env, 'removePush', { endpoint: sub.endpoint });
        } catch (e) { console.log('nudge push failed', e.message); }
      }
    }
    if (u.remindEmail && u.email) {
      try { await gas(env, 'remindMail', { to: u.email, title, text: body, link: `${env.APP_URL}/record` }); } catch (e) { console.log('nudge mail failed', e.message); }
    }
  }
}

/* ================================================================ router */

export default {
  async fetch(req, rawEnv, ctx) {
    const env = withConfig(rawEnv);
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    try {
      // public pages
      if (path === '/install') return html(ui.docPage('Add to Home Screen', installHtml, !!(await sessionUser(req, env))));
      if (path === '/privacy') return html(ui.docPage('Privacy Policy', privacyHtml, !!(await sessionUser(req, env))));
      if (path === '/terms') return html(ui.docPage('Terms of Use', termsHtml, !!(await sessionUser(req, env))));
      if (path === '/api/internal/vlog-done' && req.method === 'POST') return vlogDone(req, env, ctx);

      if (path === '/login') {
        if (req.method === 'POST') {
          const form = await req.formData();
          const code = form.get('code') || '';
          const fits = [];
          for (const u of ['fenu', 'manu']) if (await passwordOk(env, ctx, u, code)) fits.push(u);
          if (!fits.length) { await new Promise((r) => setTimeout(r, 600)); return html(ui.loginPage({ error: 'That password isn\'t right' }), 401); }
          if (fits.length === 1) return redirect('/', { 'set-cookie': await makeSession(env, fits[0]) });
          // Same password for both (the default): only now, behind the password, ask who it is.
          const exp = Date.now() + 5 * 60 * 1000;
          const token = `${exp}.${await hmacB64(env.SESSION_SECRET, 'who.' + exp)}`;
          let users = [{ id: 'fenu', name: 'Fenu' }, { id: 'manu', name: 'Manu' }];
          try { users = (await getMe(env, ctx)).users; } catch {}
          return html(ui.whoPage({ users, token }));
        }
        if (await sessionUser(req, env)) return redirect('/');
        return html(ui.loginPage({}));
      }
      if (path === '/login/who' && req.method === 'POST') {
        const form = await req.formData();
        const [exp, sig] = String(form.get('t') || '').split('.');
        const who = form.get('who');
        const valid = Number(exp) > Date.now() && sig === (await hmacB64(env.SESSION_SECRET, 'who.' + exp));
        if (!valid || (who !== 'fenu' && who !== 'manu')) return redirect('/login');
        return redirect('/', { 'set-cookie': await makeSession(env, who) });
      }
      if (path === '/logout') return redirect('/login', { 'set-cookie': 'pp=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' });

      if (!env.GAS_URL || env.GAS_URL.startsWith('PASTE_')) {
        return html(ui.layout({ title: 'PalPal', body: `<div class="login"><h2>Almost there</h2><p>PalPal isn't connected yet.</p></div>` }), 503);
      }
      const me = await sessionUser(req, env);
      if (!me) {
        if (path.startsWith('/api/') || path.startsWith('/m/')) return json({ error: 'Signed out' }, 401);
        return redirect('/login');
      }

      if (path.startsWith('/m/')) return media(req, env, ctx, path.slice(3), url);
      if (path.startsWith('/api/')) return api(req, env, ctx, me, path);
      if (path === '/') return feed(req, env, ctx, me, url);
      if (path.startsWith('/c/')) return clipView(req, env, ctx, me, path.slice(3));
      if (path === '/record') { const { users } = await getMe(env, ctx); return html(ui.recordPage({ me, users })); }
      if (path === '/music') return musicView(req, env, ctx, me, url);
      if (path === '/vlogs') return vlogsView(req, env, ctx, me, url);
      if (path === '/settings') return settingsView(req, env, ctx, me);
      return redirect('/');
    } catch (e) {
      console.log('error', e.stack || e.message);
      if (path.startsWith('/api/')) return json({ error: e.message }, 500);
      return html(ui.layout({ title: 'PalPal', body: `<div class="login"><h2>Oops, PalPal tripped 🙈</h2><p class="note">Please try again in a moment.</p><a class="btn" href="/">Try again</a></div>` }), 500);
    }
  },

  async scheduled(event, rawEnv, ctx) {
    ctx.waitUntil(reminders(withConfig(rawEnv)));
  }
};
