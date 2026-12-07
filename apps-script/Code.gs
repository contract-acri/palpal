/**
 * PalPal (પળપળ) — Fenu & Manu
 * Google Apps Script backend: Google Sheets (data) + Google Drive (videos, music, vlogs)
 * + Zoho CPaaS (ZeptoMail) for email.
 *
 * Only the Cloudflare Worker talks to this script. Every request must carry the
 * secret API key (Script Property PALPAL_KEY), so the /exec URL is useless on its own.
 *
 * First run: choose the function `setup` in the editor and press Run.
 */

var SHEETS = {
  Users:    ['id', 'name', 'email', 'tz', 'awake_start', 'awake_end', 'remind_push', 'remind_email', 'notify_partner', 'default_music'],
  Clips:    ['id', 'user', 'ts', 'tz', 'duration', 'kind', 'caption', 'file_id', 'thumb_id', 'mime', 'deleted'],
  Comments: ['id', 'clip_id', 'user', 'text', 'ts'],
  Likes:    ['clip_id', 'user', 'ts'],
  Music:    ['id', 'name', 'user', 'file_id', 'start', 'end', 'duration', 'created', 'deleted'],
  DayMusic: ['user', 'date', 'music_id'],
  Vlogs:    ['user', 'date', 'file_id', 'nomusic_id', 'clip_count', 'created'],
  Push:     ['user', 'endpoint', 'p256dh', 'auth', 'created']
};

var DEFAULT_USERS = [
  ['fenu', 'Fenu', 'fenil@fenilpshah.com', 'Asia/Kolkata', 9, 23, true, false, true, ''],
  ['manu', 'Manu', '', 'Asia/Kolkata', 9, 23, true, false, true, '']
];

/* ------------------------------------------------------------------ setup */

function setup() {
  var props = PropertiesService.getScriptProperties();
  var ss;
  if (props.getProperty('SHEET_ID')) {
    ss = SpreadsheetApp.openById(props.getProperty('SHEET_ID'));
  } else {
    ss = SpreadsheetApp.create('PalPal — Fenu & Manu (data)');
    props.setProperty('SHEET_ID', ss.getId());
  }
  Object.keys(SHEETS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(SHEETS[name]);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, SHEETS[name].length).setFontWeight('bold');
    }
  });
  var s1 = ss.getSheetByName('Sheet1');
  if (s1 && ss.getSheets().length > 1) ss.deleteSheet(s1);

  var users = ss.getSheetByName('Users');
  if (users.getLastRow() < 2) DEFAULT_USERS.forEach(function (u) { users.appendRow(u); });

  var root = folderProp_('ROOT_FOLDER', 'PalPal — Fenu & Manu', null);
  ['CLIPS', 'THUMBS', 'MUSIC', 'VLOGS'].forEach(function (k) {
    folderProp_(k + '_FOLDER', k.charAt(0) + k.slice(1).toLowerCase(), root);
  });
  // Move the sheet into the PalPal folder (tidy)
  try { DriveApp.getFileById(ss.getId()).moveTo(root); } catch (e) {}

  if (!props.getProperty('PALPAL_KEY')) {
    props.setProperty('PALPAL_KEY', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''));
  }
  if (!props.getProperty('CPAAS_API_BASE')) props.setProperty('CPAAS_API_BASE', 'https://api.zeptomail.in');

  Logger.log('✅ PalPal is set up.');
  Logger.log('Sheet: ' + ss.getUrl());
  Logger.log('PALPAL_KEY (copy this into Cloudflare + GitHub secrets as GAS_KEY): ' + props.getProperty('PALPAL_KEY'));
}

function folderProp_(prop, name, parent) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(prop);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = parent ? parent.createFolder(name) : DriveApp.createFolder(name);
  props.setProperty(prop, f.getId());
  return f;
}

/* ------------------------------------------------------------------ http */

function doGet() {
  return ContentService.createTextOutput('PalPal backend is running.');
}

function doPost(e) {
  var out;
  try {
    var body = JSON.parse(e.postData.contents);
    var key = PropertiesService.getScriptProperties().getProperty('PALPAL_KEY');
    if (!key || body.key !== key) throw new Error('unauthorised');
    var fn = API[body.action];
    if (!fn) throw new Error('unknown action ' + body.action);
    out = { ok: true, data: fn(body) };
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------------------------------------------ sheet helpers */

function ss_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID')); }
function sheet_(name) { return ss_().getSheetByName(name); }

function rows_(name) {
  var sh = sheet_(name);
  var values = sh.getDataRange().getValues();
  var head = values.shift();
  return values.map(function (r, i) {
    var o = { _row: i + 2 };
    head.forEach(function (h, j) { o[h] = r[j]; });
    return o;
  });
}

function append_(name, obj) {
  var cols = SHEETS[name];
  sheet_(name).appendRow(cols.map(function (c) { return obj[c] === undefined ? '' : obj[c]; }));
}

function update_(name, rowObj, changes) {
  var cols = SHEETS[name];
  var sh = sheet_(name);
  Object.keys(changes).forEach(function (k) {
    var j = cols.indexOf(k);
    if (j >= 0) sh.getRange(rowObj._row, j + 1).setValue(changes[k]);
  });
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function id_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function bool_(v) { return v === true || v === 'TRUE' || v === 'true' || v === 1 || v === '1'; }
function folder_(k) { return DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty(k + '_FOLDER')); }

function saveFile_(folderKey, b64, mime, name) {
  var blob = Utilities.newBlob(Utilities.base64Decode(b64), mime, name);
  return folder_(folderKey).createFile(blob).getId();
}

function trash_(fileId) { if (fileId) { try { DriveApp.getFileById(fileId).setTrashed(true); } catch (e) {} } }

function users_() {
  return rows_('Users').map(function (u) {
    return {
      id: u.id, name: u.name, email: u.email, tz: u.tz || 'Asia/Kolkata',
      awakeStart: Number(u.awake_start === '' ? 9 : u.awake_start),
      awakeEnd: Number(u.awake_end === '' ? 23 : u.awake_end),
      remindPush: bool_(u.remind_push), remindEmail: bool_(u.remind_email),
      notifyPartner: bool_(u.notify_partner), defaultMusic: u.default_music || ''
    };
  });
}

function clipOut_(c, likes, comments, viewer) {
  var cl = likes.filter(function (l) { return l.clip_id === c.id; });
  return {
    id: c.id, user: c.user, ts: Number(c.ts), tz: c.tz, duration: Number(c.duration),
    kind: c.kind, caption: String(c.caption || ''), fileId: c.file_id, thumbId: c.thumb_id, mime: c.mime,
    likes: cl.length, liked: cl.some(function (l) { return l.user === viewer; }),
    comments: comments.filter(function (m) { return m.clip_id === c.id; }).length
  };
}

function musicOut_(m) {
  return { id: m.id, name: m.name, user: m.user, fileId: m.file_id, start: Number(m.start) || 0,
           end: Number(m.end) || 0, duration: Number(m.duration) || 0, created: Number(m.created) };
}

function liveMusic_() { return rows_('Music').filter(function (m) { return !bool_(m.deleted); }).map(musicOut_); }

/* ------------------------------------------------------------------ API */

var API = {

  /** Everything the feed page needs, in one round trip. */
  day: function (b) {
    var likes = rows_('Likes'), comments = rows_('Comments');
    var clips = rows_('Clips')
      .filter(function (c) { return !bool_(c.deleted) && Number(c.ts) >= b.start && Number(c.ts) < b.end; })
      .map(function (c) { return clipOut_(c, likes, comments, b.viewer); })
      .sort(function (a, z) { return z.ts - a.ts; });
    var dm = rows_('DayMusic').filter(function (d) { return d.user === b.viewer && fmtDate_(d.date) === b.date; })[0];
    var vlog = rows_('Vlogs').filter(function (v) { return v.user === b.viewer && fmtDate_(v.date) === b.date; })[0];
    return {
      users: users_(),
      clips: clips,
      music: liveMusic_(),
      dayMusic: dm ? dm.music_id : '',
      vlog: vlog ? { fileId: vlog.file_id, nomusicId: vlog.nomusic_id, count: Number(vlog.clip_count) } : null,
      lastPosts: lastPosts_()
    };
  },

  me: function (b) { return { users: users_(), lastPosts: lastPosts_() }; },

  clip: function (b) {
    var likes = rows_('Likes'), comments = rows_('Comments');
    var c = rows_('Clips').filter(function (x) { return x.id === b.id && !bool_(x.deleted); })[0];
    if (!c) return null;
    return {
      clip: clipOut_(c, likes, comments, b.viewer),
      users: users_(),
      comments: comments.filter(function (m) { return m.clip_id === b.id; })
        .map(function (m) { return { id: m.id, user: m.user, text: String(m.text), ts: Number(m.ts) }; })
        .sort(function (a, z) { return a.ts - z.ts; })
    };
  },

  addClip: function (b) {
    var id = id_();
    var ext = /mp4|quicktime/.test(b.mime) ? 'mp4' : 'webm';
    var fileId = saveFile_('CLIPS', b.video, b.mime, b.user + '_' + b.ts + '_' + id + '.' + ext);
    var thumbId = b.thumb ? saveFile_('THUMBS', b.thumb, 'image/jpeg', id + '.jpg') : '';
    withLock_(function () {
      append_('Clips', { id: id, user: b.user, ts: b.ts, tz: b.tz, duration: b.duration, kind: b.kind,
                         caption: b.caption || '', file_id: fileId, thumb_id: thumbId, mime: b.mime, deleted: false });
    });
    return { id: id };
  },

  editCaption: function (b) {
    var c = rows_('Clips').filter(function (x) { return x.id === b.id && x.user === b.user; })[0];
    if (!c) throw new Error('not found');
    update_('Clips', c, { caption: b.caption || '' });
    return true;
  },

  deleteClip: function (b) {
    var c = rows_('Clips').filter(function (x) { return x.id === b.id && x.user === b.user; })[0];
    if (!c) throw new Error('not found');
    update_('Clips', c, { deleted: true });
    trash_(c.file_id); trash_(c.thumb_id);
    return true;
  },

  comment: function (b) {
    var text = String(b.text || '').slice(0, 500);
    if (!text.trim()) throw new Error('empty');
    var id = id_();
    withLock_(function () { append_('Comments', { id: id, clip_id: b.clipId, user: b.user, text: text, ts: Date.now() }); });
    var c = rows_('Clips').filter(function (x) { return x.id === b.clipId; })[0];
    return { id: id, clipOwner: c ? c.user : '' };
  },

  like: function (b) {
    return withLock_(function () {
      var l = rows_('Likes').filter(function (x) { return x.clip_id === b.clipId && x.user === b.user; })[0];
      if (l) { sheet_('Likes').deleteRow(l._row); return { liked: false }; }
      append_('Likes', { clip_id: b.clipId, user: b.user, ts: Date.now() });
      var c = rows_('Clips').filter(function (x) { return x.id === b.clipId; })[0];
      return { liked: true, clipOwner: c ? c.user : '' };
    });
  },

  /* ---- music ---- */
  music: function (b) { return { music: liveMusic_(), users: users_() }; },

  addMusic: function (b) {
    var id = id_();
    var fileId = saveFile_('MUSIC', b.data, b.mime || 'audio/mpeg', (b.name || 'song') + '_' + id + '.mp3');
    withLock_(function () {
      append_('Music', { id: id, name: b.name || 'Untitled song', user: b.user, file_id: fileId,
                         start: b.start || 0, end: b.end || 0, duration: b.duration || 0, created: Date.now(), deleted: false });
    });
    return { id: id };
  },

  updateMusic: function (b) {
    var m = rows_('Music').filter(function (x) { return x.id === b.id; })[0];
    if (!m) throw new Error('not found');
    var ch = {};
    if (b.name !== undefined) ch.name = b.name;
    if (b.start !== undefined) ch.start = b.start;
    if (b.end !== undefined) ch.end = b.end;
    update_('Music', m, ch);
    return true;
  },

  deleteMusic: function (b) {
    var m = rows_('Music').filter(function (x) { return x.id === b.id; })[0];
    if (!m) throw new Error('not found');
    update_('Music', m, { deleted: true });
    trash_(m.file_id);
    return true;
  },

  setDayMusic: function (b) {
    return withLock_(function () {
      var d = rows_('DayMusic').filter(function (x) { return x.user === b.user && fmtDate_(x.date) === b.date; })[0];
      if (d) update_('DayMusic', d, { music_id: b.musicId || '' });
      else append_('DayMusic', { user: b.user, date: "'" + b.date, music_id: b.musicId || '' });
      return true;
    });
  },

  /* ---- settings ---- */
  settings: function (b) {
    var u = rows_('Users').filter(function (x) { return x.id === b.user; })[0];
    if (!u) throw new Error('no user');
    var map = { name: 'name', email: 'email', tz: 'tz', awakeStart: 'awake_start', awakeEnd: 'awake_end',
                remindPush: 'remind_push', remindEmail: 'remind_email', notifyPartner: 'notify_partner',
                defaultMusic: 'default_music' };
    var ch = {};
    Object.keys(map).forEach(function (k) { if (b.changes && b.changes[k] !== undefined) ch[map[k]] = b.changes[k]; });
    update_('Users', u, ch);
    return users_();
  },

  getConnection: function () {
    var p = PropertiesService.getScriptProperties();
    return { hasToken: !!p.getProperty('CPAAS_TOKEN'), from: p.getProperty('CPAAS_FROM') || 'palpal@journals.acriindia.org',
             fromName: p.getProperty('CPAAS_FROM_NAME') || 'PalPal', apiBase: p.getProperty('CPAAS_API_BASE') || 'https://api.zeptomail.in' };
  },

  setConnection: function (b) {
    var p = PropertiesService.getScriptProperties();
    if (b.token) p.setProperty('CPAAS_TOKEN', String(b.token).trim());
    if (b.clearToken) p.deleteProperty('CPAAS_TOKEN');
    if (b.from !== undefined) p.setProperty('CPAAS_FROM', String(b.from).trim());
    if (b.fromName !== undefined) p.setProperty('CPAAS_FROM_NAME', String(b.fromName).trim());
    if (b.apiBase) p.setProperty('CPAAS_API_BASE', String(b.apiBase).trim().replace(/\/$/, ''));
    return API.getConnection();
  },

  sendMail: function (b) { return sendMail_(b.to, b.subject, b.html); },

  /* ---- passwords (only hashes are stored, in Script Properties) ---- */
  getAuth: function () {
    var p = PropertiesService.getScriptProperties();
    return { fenu: p.getProperty('PW_fenu') || '', manu: p.getProperty('PW_manu') || '' };
  },

  setPassword: function (b) {
    if (b.user !== 'fenu' && b.user !== 'manu') throw new Error('no user');
    PropertiesService.getScriptProperties().setProperty('PW_' + b.user, String(b.hash));
    return true;
  },

  /* ---- push subscriptions (iPhone notifications) ---- */
  addPush: function (b) {
    return withLock_(function () {
      var exists = rows_('Push').filter(function (x) { return x.endpoint === b.endpoint; })[0];
      if (exists) update_('Push', exists, { user: b.user, p256dh: b.p256dh, auth: b.auth });
      else append_('Push', { user: b.user, endpoint: b.endpoint, p256dh: b.p256dh, auth: b.auth, created: Date.now() });
      return true;
    });
  },

  removePush: function (b) {
    return withLock_(function () {
      var rs = rows_('Push').filter(function (x) { return x.endpoint === b.endpoint; });
      rs.reverse().forEach(function (r) { sheet_('Push').deleteRow(r._row); });
      return true;
    });
  },

  pushSubs: function (b) {
    return rows_('Push').filter(function (x) { return !b.user || x.user === b.user; })
      .map(function (x) { return { user: x.user, endpoint: x.endpoint, p256dh: x.p256dh, auth: x.auth }; });
  },

  /** Used by the Worker's hourly cron to decide who needs a nudge. */
  reminderState: function () {
    return { users: users_(), lastPosts: lastPosts_(), subs: API.pushSubs({}) };
  },

  /* ---- vlogs ---- */
  vlogs: function (b) {
    return rows_('Vlogs').filter(function (v) { return v.user === b.user; })
      .map(function (v) { return { date: fmtDate_(v.date), fileId: v.file_id, nomusicId: v.nomusic_id, count: Number(v.clip_count) }; })
      .sort(function (a, z) { return a.date < z.date ? 1 : -1; });
  },

  /** OAuth token so the Worker / GitHub job can stream private Drive files directly. */
  token: function () {
    return { token: ScriptApp.getOAuthToken(), expires: Date.now() + 45 * 60 * 1000,
             vlogFolder: PropertiesService.getScriptProperties().getProperty('VLOGS_FOLDER') };
  },

  /** Jobs for the GitHub Actions compiler: every finished local day (per user) with clips and no vlog yet. */
  queue: function (b) {
    var users = users_();
    var clips = rows_('Clips').filter(function (c) { return !bool_(c.deleted); });
    var vlogs = rows_('Vlogs');
    var dayMusic = rows_('DayMusic');
    var music = liveMusic_();
    var now = Date.now();
    var horizon = now - 4 * 86400000;
    var jobs = [];
    users.forEach(function (u) {
      var today = Utilities.formatDate(new Date(now), u.tz, 'yyyy-MM-dd');
      var byDate = {};
      clips.forEach(function (c) {
        if (Number(c.ts) < horizon) return;
        var d = Utilities.formatDate(new Date(Number(c.ts)), u.tz, 'yyyy-MM-dd');
        if (d >= today) return;
        (byDate[d] = byDate[d] || []).push(c);
      });
      Object.keys(byDate).sort().forEach(function (d) {
        if (b.force !== d && vlogs.some(function (v) { return v.user === u.id && fmtDate_(v.date) === d; })) return;
        var dm = dayMusic.filter(function (x) { return x.user === u.id && fmtDate_(x.date) === d; })[0];
        var mid = (dm && dm.music_id) || u.defaultMusic;
        var song = music.filter(function (m) { return m.id === mid; })[0] || null;
        jobs.push({
          user: u.id, date: d,
          users: users.map(function (x) { return { id: x.id, name: x.name, tz: x.tz }; }),
          music: song,
          clips: byDate[d].sort(function (a, z) { return Number(a.ts) - Number(z.ts); }).map(function (c) {
            return { id: c.id, user: c.user, ts: Number(c.ts), duration: Number(c.duration), kind: c.kind,
                     caption: String(c.caption || ''), fileId: c.file_id, mime: c.mime,
                     localTime: Utilities.formatDate(new Date(Number(c.ts)), u.tz, 'HH:mm') };
          })
        });
      });
    });
    return { jobs: jobs.slice(0, b.limit || 4) };
  },

  vlogDone: function (b) {
    withLock_(function () {
      var old = rows_('Vlogs').filter(function (v) { return v.user === b.user && fmtDate_(v.date) === b.date; });
      old.reverse().forEach(function (v) { trash_(v.file_id); trash_(v.nomusic_id); sheet_('Vlogs').deleteRow(v._row); });
      append_('Vlogs', { user: b.user, date: "'" + b.date, file_id: b.fileId, nomusic_id: b.nomusicId || '',
                         clip_count: b.count || 0, created: Date.now() });
    });
    var u = users_().filter(function (x) { return x.id === b.user; })[0];
    var mailed = false;
    if (u && u.email && b.appUrl) {
      var link = b.appUrl + '/vlogs?d=' + b.date;
      var html = mailHtml_('Your PalPal for ' + prettyDate_(b.date) + ' is ready 🎬',
        'Hi ' + u.name + ', today\'s ' + (b.count || '') + ' little moments of Fenu & Manu are stitched into one vlog, with your song.',
        link, 'Watch our day');
      try { sendMail_(u.email, '🎬 PalPal · ' + prettyDate_(b.date), html); mailed = true; } catch (e) {}
    }
    return { mailed: mailed };
  }
};

/* ------------------------------------------------------------------ misc helpers */

function fmtDate_(v) {
  // Dates are written as text ('2026-12-07); if Sheets ever converts one to a Date, read it back in the sheet's zone.
  if (v instanceof Date) return Utilities.formatDate(v, ss_().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  return String(v).replace(/^'/, '');
}

function prettyDate_(d) {
  var p = d.split('-');
  var m = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(p[1]) - 1];
  return Number(p[2]) + ' ' + m + ' ' + p[0];
}

function lastPosts_() {
  var out = {};
  rows_('Clips').forEach(function (c) {
    if (bool_(c.deleted)) return;
    var t = Number(c.ts);
    if (!out[c.user] || t > out[c.user]) out[c.user] = t;
  });
  return out;
}

function sendMail_(to, subject, html) {
  var p = PropertiesService.getScriptProperties();
  var token = p.getProperty('CPAAS_TOKEN');
  var from = p.getProperty('CPAAS_FROM') || 'palpal@journals.acriindia.org';
  if (!token) throw new Error('Zoho CPaaS is not connected yet (Settings → Connections).');
  var auth = /^Zoho-enczapikey /i.test(token) ? token : 'Zoho-enczapikey ' + token;
  var base = p.getProperty('CPAAS_API_BASE') || 'https://api.zeptomail.in';
  var res = UrlFetchApp.fetch(base + '/v1.1/email', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: auth, Accept: 'application/json' },
    payload: JSON.stringify({
      from: { address: from, name: p.getProperty('CPAAS_FROM_NAME') || 'PalPal' },
      to: [{ email_address: { address: to } }],
      subject: subject, htmlbody: html
    })
  });
  var code = res.getResponseCode();
  if (code >= 300) throw new Error('CPaaS ' + code + ': ' + res.getContentText().slice(0, 300));
  return { sent: true };
}

function mailHtml_(title, text, link, cta) {
  return '<div style="background:#FFF8F1;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,sans-serif">' +
    '<div style="max-width:440px;margin:auto;background:#fff;border-radius:24px;padding:28px;text-align:center;box-shadow:0 6px 24px rgba(94,64,52,.08)">' +
    '<div style="font-size:28px;font-weight:800;color:#5E4034;letter-spacing:-.5px">PalPal <span style="color:#F28BA8">♥</span></div>' +
    '<div style="font-size:12px;color:#A3877A;margin-bottom:18px">Fenu &amp; Manu · every little moment</div>' +
    '<div style="font-size:19px;font-weight:700;color:#3B2A23;margin-bottom:8px">' + title + '</div>' +
    '<div style="font-size:15px;color:#6B5249;line-height:1.5;margin-bottom:22px">' + text + '</div>' +
    (link ? '<a href="' + link + '" style="display:inline-block;background:#F28BA8;color:#fff;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:999px">' + cta + '</a>' : '') +
    '</div></div>';
}

/** Used by the Worker for reminder emails (keeps the email look in one place). */
API.remindMail = function (b) {
  var html = mailHtml_(b.title, b.text, b.link, 'Open PalPal');
  return sendMail_(b.to, b.subject || b.title, html);
};

API.testMail = function (b) {
  return API.remindMail({ to: b.to, title: 'PalPal is connected ✨', text: 'Zoho CPaaS works. Reminders and daily vlogs will arrive like this.', link: b.link, subject: 'PalPal test email' });
};
