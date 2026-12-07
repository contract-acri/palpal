// Server-rendered HTML for PalPal. Every page arrives complete, so nothing "loads in later".
import { timeLabel, prettyDate, shortDate, addDays, ago, localHour } from './tz.js';

export const V = '1'; // bump to refresh cached CSS/JS on phones

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const COLORS = { fenu: '#8B5E4A', manu: '#F28BA8' };

/* ---------------------------------------------------------------- mascots */
export function mascot(who, size = 40, mood = 'happy') {
  const body = who === 'manu' ? '#F7A3BB' : '#A9775F';
  const face = who === 'manu' ? '#FFE8EE' : '#F4E3D7';
  const eyes = mood === 'sleepy'
    ? '<path d="M21.5 34.5q3 2.2 6 0M36.5 34.5q3 2.2 6 0" stroke="#2A1B15" stroke-width="2" fill="none" stroke-linecap="round"/>'
    : '<circle cx="25" cy="34" r="2.6" fill="#2A1B15"/><circle cx="39" cy="34" r="2.6" fill="#2A1B15"/><circle cx="25.9" cy="33.1" r=".8" fill="#fff"/><circle cx="39.9" cy="33.1" r=".8" fill="#fff"/>';
  const extra = who === 'manu'
    ? '<path d="M32 11 22 5.5v11zM32 11l10-5.5v11z" fill="#E0567A" stroke="#3B2A23" stroke-width="1.6" stroke-linejoin="round"/><circle cx="32" cy="11" r="3" fill="#E0567A" stroke="#3B2A23" stroke-width="1.6"/>'
    : '<circle cx="25" cy="34" r="6.2" fill="none" stroke="#2A1B15" stroke-width="1.8"/><circle cx="39" cy="34" r="6.2" fill="none" stroke="#2A1B15" stroke-width="1.8"/><path d="M31.2 33.4h1.6" stroke="#2A1B15" stroke-width="1.8"/><path d="M24 8.5c3-3 9-3.5 13-1.5" stroke="#3B2A23" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 7c15.5 0 25.5 10 25.5 25.5S47 58 32 58 6.5 48 6.5 32.5 16.5 7 32 7z" fill="${body}" stroke="#3B2A23" stroke-width="2.2"/><ellipse cx="32" cy="37" rx="18.5" ry="15" fill="${face}"/>${eyes}<ellipse cx="19.5" cy="41" rx="4" ry="2.4" fill="#F28BA8" opacity=".75"/><ellipse cx="44.5" cy="41" rx="4" ry="2.4" fill="#F28BA8" opacity=".75"/><path d="M29 41.5q3 3 6 0" stroke="#2A1B15" stroke-width="2" fill="none" stroke-linecap="round"/>${extra}</svg>`;
}

const I = {
  music: '<svg viewBox="0 0 24 24" fill="none" stroke="#3B2A23" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3" fill="#FFE9A8"/><circle cx="17" cy="16" r="3" fill="#FDE3EA"/></svg>',
  clap: '<svg viewBox="0 0 24 24" fill="none" stroke="#3B2A23" stroke-width="2" stroke-linejoin="round"><rect x="3" y="9" width="18" height="12" rx="2.5" fill="#EBDDD5"/><path d="M3 9l1.4-4.6L20 2l1 3.8z" fill="#fff"/><path d="M8 3.6l2 4.6M13.5 2.8l2 4.6" stroke-width="1.8"/><circle cx="10" cy="15" r=".9" fill="#3B2A23"/><circle cx="14" cy="15" r=".9" fill="#3B2A23"/><path d="M10.8 17.2q1.2 1 2.4 0" stroke-width="1.5" stroke-linecap="round"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="#3B2A23" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2" fill="#CDEFE3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
};

/* ---------------------------------------------------------------- layout */
export function layout({ title = 'PalPal', body, page = '', user = '', bodyClass = '', state = null }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="theme-color" content="#FFF8F1">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="PalPal">
<meta name="robots" content="noindex,nofollow">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icons/icon-192.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="stylesheet" href="/app.css?v=${V}">
<script src="/app.js?v=${V}" defer></script>
</head><body class="${bodyClass}" data-page="${page}" data-user="${esc(user)}">
${body}
<div class="toast" id="toast"></div>
${state ? `<script type="application/json" id="state">${JSON.stringify(state).replace(/</g, '\\u003c')}</script>` : ''}
</body></html>`;
}

function topBar() {
  return `<header class="top"><a class="logo" href="/"><b>Pal<i>Pal</i></b><small>પળપળ</small></a>
<nav class="iconbtns"><a class="ib" href="/music" aria-label="Music">${I.music}</a><a class="ib" href="/vlogs" aria-label="Vlogs">${I.clap}</a><a class="ib" href="/settings" aria-label="Settings">${I.gear}</a></nav></header>`;
}

function back(href = '/', title = '') {
  return `<div class="bar"><a class="back" href="${href}" aria-label="Back">‹</a><h1>${esc(title)}</h1></div>`;
}

function nameOf(users, id) { return (users.find((u) => u.id === id) || {}).name || id; }

/* ---------------------------------------------------------------- feed */
export function feedPage({ me, users, data, date, today, songName }) {
  const meU = users.find((u) => u.id === me);
  const partner = users.find((u) => u.id !== me);
  const now = Date.now();
  const statusOf = (u) => {
    const t = data.lastPosts?.[u.id];
    const fresh = t && now - t < 60 * 60 * 1000;
    const asleep = localHour(u.tz) < u.awakeStart || localHour(u.tz) >= u.awakeEnd;
    return `<div class="who"><div class="m ${fresh ? '' : 'off'} ${u.id === 'manu' ? 'bob late' : 'bob'}">${mascot(u.id, 46, asleep && !fresh ? 'sleepy' : 'happy')}<i class="dot"></i></div>${esc(u.name)} · ${t ? ago(t) : 'not yet'}</div>`;
  };

  const cards = data.clips.map((c) => {
    const t = timeLabel(meU.tz, c.ts);
    const poster = c.thumbId ? `/m/${c.thumbId}` : '';
    let theirs = '';
    if (partner && partner.tz !== meU.tz) {
      const owner = users.find((u) => u.id === c.user);
      const other = c.user === me ? partner : owner;
      if (other && other.id !== me) { const pt = timeLabel(other.tz, c.ts); theirs = `<span class="their">${esc(other.name)}'s ${pt.hm} ${pt.ap}</span>`; }
    }
    return `<a class="card" href="/c/${c.id}">
<video muted playsinline loop preload="none" ${poster ? `poster="${poster}"` : ''} data-src="/m/${c.fileId}"></video>
<span class="tag">${mascot(c.user, 26)}${esc(nameOf(users, c.user))}</span>
<span class="meta">${c.likes ? `♥ ${c.likes}` : ''}${c.comments ? ` 💬 ${c.comments}` : ''}</span>
${c.kind === 'talk' ? '<span class="talk">🎙 talk</span>' : ''}
${c.caption ? `<span class="cap">${esc(c.caption)}</span>` : ''}
${theirs}<span class="time">${t.hm}<small>${t.ap}</small></span></a>`;
  }).join('');

  const isToday = date === today;
  const empty = `<div class="empty">${mascot(me, 84, 'sleepy')}${mascot(partner?.id || 'manu', 84, 'sleepy')}<p>${isToday ? 'No moments yet today' : 'No moments on this day'}</p><small>${isToday ? 'Tap + to share the first one 💗' : 'Pick another date above'}</small></div>`;

  const vlog = data.vlog
    ? `<a class="banner vlog" href="/vlogs?d=${date}">${mascot('fenu', 32)}<div><b>Your vlog is ready 🎬</b><span>${data.vlog.count} moments · ${shortDate(date)}</span></div><span class="go">Watch ›</span></a>`
    : (isToday && data.clips.length ? `<div class="banner"><span style="font-size:24px">🌙</span><div><b>Today's vlog arrives after midnight</b><span>${data.clips.length} moment${data.clips.length > 1 ? 's' : ''} so far</span></div></div>` : '');

  const body = `<div class="wrap">${topBar()}
<a class="banner hidden" id="installBanner" href="/install"><span style="font-size:26px">📲</span><div><b>Add PalPal to your Home Screen</b><span>Opens like an app, with iPhone notifications</span></div><span class="go">How ›</span></a>
<div class="banner hidden" id="tzBanner"><span style="font-size:24px">🌍</span><div><b id="tzText">New time zone?</b><span>Your day and reminders follow it</span></div><button class="btn small" id="tzSwitch">Switch</button></div>
<section class="status">${users.map(statusOf).join('')}</section>
<div class="datebar"><a class="arrow" href="/?d=${addDays(date, -1)}">‹</a>
<label class="datepick"><span>${prettyDate(date, today)} ▾</span><input type="date" id="datePick" value="${date}" max="${today}"></label>
<a class="arrow ${isToday ? 'dim' : ''}" href="/?d=${addDays(date, 1)}">›</a></div>
<div class="chips"><a class="chip pink" href="/music?day=${date}">♪ ${esc(songName || 'Pick a song')}</a>${meU.tz !== partner?.tz ? `<span class="chip">🕰 ${esc(meU.tz.split('/').pop().replace(/_/g, ' '))}</span>` : ''}</div>
${vlog}
<main class="feed">${cards || empty}</main></div>
<a class="fab" href="/record" aria-label="Record a moment">${I.plus}</a>`;
  return layout({ title: 'PalPal', body, page: 'feed', user: me, state: { tz: meU.tz } });
}

/* ---------------------------------------------------------------- clip */
export function clipPage({ me, users, data }) {
  const c = data.clip;
  const meU = users.find((u) => u.id === me);
  const t = timeLabel(meU.tz, c.ts);
  const mine = c.user === me;
  const comments = data.comments.map((m) => `<div class="cm ${m.user === me ? 'me' : ''}">${mascot(m.user, 32)}<div class="bubble"><small>${esc(nameOf(users, m.user))} · ${ago(m.ts)}</small>${esc(m.text)}</div></div>`).join('');
  const body = `<div class="wrap"><div class="bar" style="justify-content:space-between"><a class="back" href="/">✕</a>
${mine ? `<div class="menu"><button class="back" id="menuBtn" aria-label="More">⋯</button><div class="pop hidden" id="pop"><button id="editCap">✏️ Edit caption</button><button class="danger" id="delClip">🗑 Delete moment</button></div></div>` : '<span></span>'}</div>
<div class="player"><video id="pv" src="/m/${c.fileId}" ${c.thumbId ? `poster="/m/${c.thumbId}"` : ''} playsinline autoplay muted loop></video>
<div class="ov"><b>${t.hm}</b><span id="capText">${esc(c.caption)}</span></div><button class="sound" id="sound" aria-label="Sound">🔇</button></div>
<div class="actions"><div style="display:flex;align-items:center;gap:8px">${mascot(c.user, 30)}<b>${esc(nameOf(users, c.user))}'s moment</b></div>
<button class="heart ${c.liked ? 'on' : ''}" id="heart" data-id="${c.id}">${c.liked ? '♥' : '♡'}<span style="font-size:15px">${c.likes || ''}</span></button></div>
<div class="comments" id="comments">${comments || `<div class="empty" style="padding:24px">${mascot(me, 56)}<p style="font-size:15px">No comments yet</p></div>`}</div></div>
<div class="composer"><form id="cform"><input class="field" name="text" placeholder="Write a comment…" autocomplete="off" maxlength="500"><button class="send" aria-label="Send">↑</button></form></div>`;
  return layout({ title: 'Moment · PalPal', body, page: 'clip', user: me, state: { id: c.id, caption: c.caption, ts: c.ts } });
}

/* ---------------------------------------------------------------- record */
export function recordPage({ me, users }) {
  const meU = users.find((u) => u.id === me);
  const body = `<div class="cam"><div class="view"><video id="live" playsinline autoplay muted class="mirror"></video>
<div class="camerr hidden" id="camErr"><div>📷<br><br>Camera is blocked.<br><small>Allow camera &amp; microphone for PalPal in Settings, or choose a video from your library below.</small></div></div>
<div class="topbar"><a class="round" href="/">✕</a><span class="clock" id="clock">0.0s</span><button class="round" id="flip" aria-label="Flip camera">⟲</button></div></div>
<div class="bottom"><div class="hint" id="hint">Tap to capture a 3-second moment</div>
<div class="shutter-row"><label class="side" aria-label="Choose from library">🖼<input type="file" id="pick" accept="video/*"></label>
<button class="shutter" id="shutter" aria-label="Record"><svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="39" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="5"/><circle id="ring" cx="42" cy="42" r="39" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-dasharray="245" stroke-dashoffset="245"/></svg><i></i></button>
<span class="side" style="border:0;background:none"></span></div>
<div class="modes"><button class="on" data-mode="moment">moment · 3s</button><button data-mode="talk">talk · 15s</button></div></div></div>
<div class="review hidden" id="review"><video id="rv" playsinline autoplay loop></video>
<input class="field" id="caption" placeholder="Add a caption… (optional)" maxlength="80">
<div class="progress hidden" id="prog"><i></i></div>
<div class="btns"><button class="btn ghost" id="retake">Retake</button><button class="btn" id="post">Share 💗</button></div></div>`;
  return layout({ title: 'New moment · PalPal', body, page: 'record', user: me, bodyClass: 'rec', state: { tz: meU.tz } });
}

/* ---------------------------------------------------------------- music */
export function musicPage({ me, users, music, day, dayMusic, today }) {
  const meU = users.find((u) => u.id === me);
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const list = music.map((m) => `<div class="song" data-id="${m.id}" data-file="${m.fileId}" data-start="${m.start}" data-end="${m.end}" data-name="${esc(m.name)}">
<button class="disc" data-play aria-label="Play">▶</button><div class="t"><b>${esc(m.name)}${meU.defaultMusic === m.id ? '<span class="star">★ my default</span>' : ''}</b><small>by ${esc(nameOf(users, m.user))} · starts at ${fmt(m.start)}${m.end ? ` · ends ${fmt(m.end)}` : ''}</small></div>
${day ? `<button class="btn small ${dayMusic === m.id ? '' : 'ghost'}" data-day="${m.id}">${dayMusic === m.id ? '✓ Chosen' : 'Use'}</button>` : `<button class="btn small ghost" data-edit>Edit</button>`}</div>`).join('');
  const body = `<div class="wrap">${back(day ? `/?d=${day}` : '/', day ? `Song for ${prettyDate(day, today)}` : 'Our songs')}
${day ? `<div class="panel"><div class="note">Pick the song for this day's vlog. <b>Use my default</b> to go back to your ★ song.</div><div style="margin-top:10px"><button class="btn small ${dayMusic ? 'ghost' : ''}" data-day="">${dayMusic ? 'Use my default' : '✓ Using my default'}</button></div></div>` : ''}
<div class="panel"><h2>Add a song</h2><label class="btn wide" style="position:relative;overflow:hidden">＋ Upload MP3<input type="file" id="upload" accept="audio/*,.mp3,.m4a" style="position:absolute;inset:0;opacity:0"></label>
<div class="progress hidden" id="uprog" style="margin-top:10px;background:var(--line)"><i></i></div>
<p class="note" style="margin:10px 0 0">Songs save automatically and are shared between you both. Then set where each song should start.</p></div>
<div class="panel hidden" id="editor"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Song start</h2><span class="saved" id="saved">Saved ✓</span></div>
<input class="field" id="songName" style="margin-top:12px" placeholder="Song name">
<div class="wave" id="wave"><canvas id="wcan"></canvas><div class="mark" id="mStart" data-l="start 0:00"></div><div class="mark end hidden" id="mEnd" data-l="end"></div><div class="playhead" id="ph"></div></div>
<div class="nudges"><button class="btn small ghost" data-nudge="-5">−5s</button><button class="btn small ghost" data-nudge="-0.5">−½s</button><button class="btn small ghost" data-nudge="0.5">+½s</button><button class="btn small ghost" data-nudge="5">+5s</button>
<button class="btn small" id="preview">▶ Preview</button></div>
<div class="row" style="margin-top:8px"><label>Stop the song early<small>Otherwise it plays to the end and loops</small></label><label class="toggle"><input type="checkbox" id="useEnd"><span></span></label></div>
<div class="row"><label>My default song ★<small>Used for your vlog when you don't pick one</small></label><label class="toggle"><input type="checkbox" id="isDefault"><span></span></label></div>
<div style="display:flex;gap:8px;margin-top:8px"><button class="btn ghost small" id="closeEd">Done</button><button class="btn ghost small" id="delSong" style="color:#D2475F;margin-left:auto">Delete song</button></div></div>
<div class="panel"><h2>Library</h2>${list || '<p class="note">No songs yet. Upload your first one 🎶</p>'}</div></div>
<audio id="audio" preload="none"></audio>`;
  return layout({ title: 'Songs · PalPal', body, page: 'music', user: me, state: { day, defaultMusic: meU.defaultMusic } });
}

/* ---------------------------------------------------------------- vlogs */
export function vlogsPage({ me, vlogs, sel, today }) {
  const cur = vlogs.find((v) => v.date === sel) || vlogs[0];
  const tiles = vlogs.map((v) => `<a class="vtile ${cur && v.date === cur.date ? 'on' : ''}" href="/vlogs?d=${v.date}">${esc(prettyDate(v.date, today))}<small>${v.count} moments</small></a>`).join('');
  const body = `<div class="wrap">${back('/', 'Our vlogs')}
${cur ? `<div class="vplayer"><video id="vv" src="/m/${cur.fileId}" playsinline controls autoplay></video></div>
<div style="display:flex;gap:8px;justify-content:center;margin:14px 0 6px;flex-wrap:wrap">
<button class="btn" id="share" data-file="${cur.fileId}" data-name="PalPal-${cur.date}.mp4">Share / Save 💾</button>
${cur.nomusicId ? `<button class="btn ghost" id="share2" data-file="${cur.nomusicId}" data-name="PalPal-${cur.date}-no-music.mp4">Without music</button>` : ''}</div>
<p class="note" style="text-align:center;margin:0 0 18px">Vertical 9:16, ready for Reels &amp; Stories. Instagram may mute songs you don't have rights to, so use "Without music" and add a song inside Instagram.</p>`
    : `<div class="empty">${mascot('fenu', 70, 'sleepy')}${mascot('manu', 70, 'sleepy')}<p>No vlogs yet</p><small>Your first one arrives the night after your first moments 🌙</small></div>`}
${tiles ? `<div class="panel"><h2>All days</h2><div class="vlist">${tiles}</div></div>` : ''}</div>`;
  return layout({ title: 'Vlogs · PalPal', body, page: 'vlogs', user: me });
}

/* ---------------------------------------------------------------- settings */
export function settingsPage({ me, users, music, admin, conn }) {
  const u = users.find((x) => x.id === me);
  const hours = (sel) => Array.from({ length: 25 }, (_, h) => `<option value="${h}" ${Number(sel) === h ? 'selected' : ''}>${h === 24 ? 'midnight' : `${h % 12 || 12}:00 ${h < 12 ? 'am' : 'pm'}`}</option>`).join('');
  const tog = (k, v, label, small) => `<div class="row"><label>${label}<small>${small}</small></label><label class="toggle"><input type="checkbox" data-k="${k}" ${v ? 'checked' : ''}><span></span></label></div>`;
  const body = `<div class="wrap">${back('/', 'Settings')}
<div class="panel" style="display:flex;align-items:center;gap:14px">${mascot(me, 58)}<div><b style="font-size:19px">${esc(u.name)}</b><div class="note">Signed in on this phone</div></div><span class="saved" id="saved" style="margin-left:auto">Saved ✓</span></div>
<div class="panel"><h2>You</h2>
<div class="row"><label for="name">Name</label><input class="field" style="max-width:180px" id="name" data-k="name" value="${esc(u.name)}"></div>
<div class="row"><label for="email">Email<small>For vlogs &amp; email reminders</small></label><input class="field" style="max-width:220px" id="email" type="email" data-k="email" value="${esc(u.email)}"></div>
<div class="row"><label>Time zone<small>Your day, vlog and reminders follow it</small></label><select class="field" style="max-width:200px" data-k="tz" id="tzSel"><option value="${esc(u.tz)}">${esc(u.tz)}</option></select></div></div>
<div class="panel"><h2>Hourly nudges</h2>
<div class="row"><label>Awake from</label><select class="field" style="max-width:150px" data-k="awakeStart">${hours(u.awakeStart)}</select></div>
<div class="row"><label>Quiet after</label><select class="field" style="max-width:150px" data-k="awakeEnd">${hours(u.awakeEnd)}</select></div>
${tog('remindPush', u.remindPush, 'iPhone notification nudges', 'Only if you haven\'t posted that hour')}
${tog('remindEmail', u.remindEmail, 'Email nudges', 'Sent through Zoho CPaaS')}
${tog('notifyPartner', u.notifyPartner, 'When my partner posts', 'Get a ping for every new moment')}</div>
<div class="panel"><h2>Password</h2><p class="note" style="margin-top:0">Starts as the shared default. Changing it only changes yours.</p>
<input class="field" id="pwCur" type="password" placeholder="Current password" style="margin-bottom:8px" autocomplete="current-password">
<input class="field" id="pwNew" type="password" placeholder="New password (4+ characters)" style="margin-bottom:10px" autocomplete="new-password">
<button class="btn small" id="pwSave">Change my password</button></div>
<div class="panel"><h2>iPhone notifications</h2><p class="note" id="pushState">Checking…</p>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="pushOn">🔔 Turn on on this phone</button><button class="btn ghost small hidden" id="pushTest">Send a test</button></div>
<p class="note" style="margin-bottom:0">On iPhone, first add PalPal to your Home Screen and open it from there (iOS 16.4 or later). <a href="/install" style="text-decoration:underline">How?</a></p></div>
<div class="panel"><h2>Music</h2><div class="row"><label>My default song</label><select class="field" style="max-width:200px" data-k="defaultMusic"><option value="">— none —</option>${music.map((m) => `<option value="${m.id}" ${u.defaultMusic === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></div></div>
${admin ? `<div class="panel" id="conn"><h2>Connections · Zoho CPaaS <span class="star" style="background:var(--mint);color:#246B4E">${conn.hasToken ? '● connected' : 'not connected'}</span></h2>
<p class="note">Sends daily vlog emails and email nudges. Paste your Send Mail token from Zoho CPaaS (formerly ZeptoMail). Only the admin account can see this.</p>
<input class="field" id="cToken" type="password" placeholder="${conn.hasToken ? '•••••••• saved (paste to replace)' : 'Send Mail token'}" autocomplete="off" style="margin-bottom:8px">
<input class="field" id="cFrom" type="email" placeholder="From address, e.g. palpal@journals.acriindia.org" value="${esc(conn.from)}" style="margin-bottom:8px">
<input class="field" id="cName" placeholder="From name" value="${esc(conn.fromName)}" style="margin-bottom:8px">
<input class="field" id="cBase" placeholder="API base" value="${esc(conn.apiBase)}" style="margin-bottom:10px">
<div style="display:flex;gap:8px"><button class="btn small" id="cSave">Save</button><button class="btn small ghost" id="cTest">Send test email to me</button></div></div>` : ''}
<div class="panel"><a class="row" href="/install"><label>📲 Add to Home Screen</label><span>›</span></a><a class="row" href="/privacy"><label>Privacy Policy</label><span>›</span></a><a class="row" href="/terms"><label>Terms of Use</label><span>›</span></a><a class="row" href="/logout"><label style="color:#D2475F">Sign out</label><span>›</span></a></div>
<p class="note" style="text-align:center">PalPal · પળપળ · made with ♥</p></div>`;
  return layout({ title: 'Settings · PalPal', body, page: 'settings', user: me, state: { tz: u.tz } });
}

/* ---------------------------------------------------------------- login */
const lockMark = `<svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true"><rect x="10" y="22" width="76" height="58" rx="20" fill="#F7A3BB" stroke="#3B2A23" stroke-width="3"/><rect x="30" y="12" width="22" height="14" rx="6" fill="#F7A3BB" stroke="#3B2A23" stroke-width="3"/><circle cx="48" cy="51" r="19" fill="#FFF8F1" stroke="#3B2A23" stroke-width="3"/><path d="M48 60s-9-5.5-9-11.3c0-3 2.2-5.2 4.9-5.2 1.8 0 3.2 1 4.1 2.4.9-1.4 2.3-2.4 4.1-2.4 2.7 0 4.9 2.2 4.9 5.2C57 54.5 48 60 48 60z" fill="#F28BA8"/><circle cx="73" cy="35" r="3.5" fill="#FFF8F1"/></svg>`;

/** Public sign-in: no names, no faces — nothing that tells a visitor who uses PalPal. */
export function loginPage({ error = '' }) {
  const body = `<div class="login"><div class="bob">${lockMark}</div>
<h1>Pal<i>Pal</i></h1><p>પળપળ · a private space</p>
<form method="post" action="/login"><input class="field" name="code" type="password" inputmode="numeric" placeholder="password" autocomplete="current-password" autofocus required>
${error ? `<div class="err">${esc(error)}</div>` : ''}<button class="btn wide">Come in</button></form>
<div class="legal"><a href="/install">Add to Home Screen</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></div></div>`;
  return layout({ title: 'PalPal', body, page: 'login' });
}

/** Shown only after a correct password, when it fits more than one person. */
export function whoPage({ users, token }) {
  const btn = (u) => `<label><input type="radio" name="who" value="${u.id}" required onchange="this.form.submit()"><span>${mascot(u.id, 64)}<b>${esc(u.name)}</b></span></label>`;
  const body = `<div class="login"><h1 style="font-size:34px">Who's here? 💗</h1><p>Tap yourself to come in</p>
<form method="post" action="/login/who"><input type="hidden" name="t" value="${esc(token)}"><div class="pick">${users.map(btn).join('')}</div></form></div>`;
  return layout({ title: 'PalPal', body, page: 'login' });
}

/* ---------------------------------------------------------------- docs */
export function docPage(title, inner, signedIn) {
  const body = `<div class="wrap">${back(signedIn ? '/settings' : '/login', title)}<article class="doc">${inner}</article></div>`;
  return layout({ title: `${title} · PalPal`, body, page: 'doc' });
}
