/* PalPal (પળપળ) · client */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const page = document.body.dataset.page;
  const state = (() => { try { return JSON.parse($('#state')?.textContent || '{}'); } catch { return {}; } })();
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} }
  };

  function toast(msg, ms = 2200) {
    const t = $('#toast'); if (!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms);
  }
  async function post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Something went wrong');
    return j;
  }
  function upload(url, form, onProgress) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', url);
      x.upload.onprogress = (e) => e.lengthComputable && onProgress && onProgress(e.loaded / e.total);
      x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} x.status < 300 ? resolve(j) : reject(new Error(j.error || 'Upload failed')); };
      x.onerror = () => reject(new Error('Network error, try again'));
      x.send(form);
    });
  }
  const savedFlash = () => { const s = $('#saved'); if (!s) return; s.classList.add('on'); clearTimeout(s._h); s._h = setTimeout(() => s.classList.remove('on'), 1400); };
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

  /* ------------------------------------------------------------ feed */
  if (page === 'feed') {
    if (new URLSearchParams(location.search).get('posted')) { toast('Shared 💗'); history.replaceState(null, '', location.pathname); }
    $('#datePick')?.addEventListener('change', (e) => { if (e.target.value) location.href = '/?d=' + e.target.value; });

    if (!standalone && store.get('pp-install-hide') !== '1') $('#installBanner')?.classList.remove('hidden');

    const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // "Asia/Calcutta" and "Asia/Kolkata" are the same clock: compare real offsets, not names.
    const off = (tz, t) => { try { const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(t).forEach((x) => p[x.type] = x.value); return `${p.day}-${p.hour}-${p.minute}`; } catch { return ''; } };
    const sameClock = (a, b) => [0, 91, 182, 273].every((d) => { const t = Date.now() + d * 864e5; return off(a, t) === off(b, t); });
    if (deviceTz && state.tz && !sameClock(deviceTz, state.tz) && store.get('pp-tz-ignore') !== deviceTz) {
      $('#tzText').textContent = `You seem to be in ${deviceTz.split('/').pop().replace(/_/g, ' ')}`;
      $('#tzBanner').classList.remove('hidden');
      $('#tzSwitch').onclick = async () => {
        try { await post('/api/settings', { changes: { tz: deviceTz } }); location.reload(); } catch (e) { toast(e.message); }
      };
      $('#tzBanner').addEventListener('dblclick', () => { store.set('pp-tz-ignore', deviceTz); $('#tzBanner').classList.add('hidden'); });
    }

    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        const v = en.target;
        if (en.isIntersecting) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); }
        else v.pause();
      }
    }, { threshold: 0.6 });
    $$('.card video').forEach((v) => io.observe(v));

    // light auto-refresh when coming back to the app
    let hiddenAt = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 60000) location.reload();
    });
  }

  /* ------------------------------------------------------------ clip */
  if (page === 'clip') {
    const v = $('#pv');
    $('#sound').onclick = () => { v.muted = !v.muted; $('#sound').textContent = v.muted ? '🔇' : '🔊'; v.play(); };
    $('#heart').onclick = async (e) => {
      const b = e.currentTarget;
      try {
        const r = await post('/api/like', { id: state.id, ts: state.ts });
        const n = Number(b.querySelector('span').textContent || 0) + (r.liked ? 1 : -1);
        b.classList.toggle('on', r.liked);
        b.firstChild.textContent = r.liked ? '♥' : '♡';
        b.querySelector('span').textContent = n > 0 ? n : '';
        if (r.liked) b.classList.add('wiggle'), setTimeout(() => b.classList.remove('wiggle'), 1000);
      } catch (err) { toast(err.message); }
    };
    $('#cform').onsubmit = async (e) => {
      e.preventDefault();
      const inp = e.target.text; const text = inp.value.trim(); if (!text) return;
      inp.value = '';
      try {
        await post('/api/comment', { id: state.id, ts: state.ts, text });
        const box = $('#comments');
        if (box.querySelector('.empty')) box.innerHTML = '';
        const me = document.body.dataset.user;
        const d = document.createElement('div');
        d.className = 'cm me';
        d.innerHTML = `<div class="bubble"><small>you · just now</small></div>`;
        d.querySelector('.bubble').append(document.createTextNode(text));
        box.append(d); d.scrollIntoView({ behavior: 'smooth' });
      } catch (err) { toast(err.message); inp.value = text; }
    };
    const menu = $('#menuBtn');
    if (menu) {
      menu.onclick = () => $('#pop').classList.toggle('hidden');
      $('#editCap').onclick = async () => {
        const c = prompt('Caption', state.caption || '');
        if (c === null) return;
        try { await post(`/api/clip/${state.id}/caption`, { caption: c, ts: state.ts }); $('#capText').textContent = c; state.caption = c; toast('Saved ✓'); } catch (e) { toast(e.message); }
        $('#pop').classList.add('hidden');
      };
      $('#delClip').onclick = async () => {
        if (!confirm('Delete this moment? It will also be left out of the vlog.')) return;
        try { await post(`/api/clip/${state.id}/delete`, { ts: state.ts }); location.href = '/'; } catch (e) { toast(e.message); }
      };
    }
  }

  /* ------------------------------------------------------------ record */
  if (page === 'record') {
    const live = $('#live'), rv = $('#rv'), shutter = $('#shutter'), ring = $('#ring'), clock = $('#clock'), hint = $('#hint');
    let mode = 'moment', facing = 'user', stream = null, rec = null, chunks = [], t0 = 0, raf = 0, timer = 0;
    let result = null; // {blob, duration, thumb, kind}
    const LIMIT = { moment: 3, talk: 15 };
    const C = 245;
    const mimes = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mime = window.MediaRecorder ? mimes.find((m) => MediaRecorder.isTypeSupported(m)) || '' : '';

    const nowClock = () => { const d = new Date(); clock.textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
    nowClock(); const clockInt = setInterval(() => { if (!rec) nowClock(); }, 10000);

    async function startCam() {
      stream?.getTracks().forEach((t) => t.stop());
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
          audio: { echoCancellation: true, noiseSuppression: true }
        });
        live.srcObject = stream;
        live.classList.toggle('mirror', facing === 'user');
        $('#camErr').classList.add('hidden');
      } catch (e) {
        $('#camErr').classList.remove('hidden');
      }
    }
    startCam();

    $$('.modes button').forEach((b) => b.onclick = () => {
      if (rec) return;
      mode = b.dataset.mode;
      $$('.modes button').forEach((x) => x.classList.toggle('on', x === b));
      hint.textContent = mode === 'moment' ? 'Tap to capture a 3-second moment' : 'Tap to start talking · tap again to stop (max 15s)';
    });
    $('#flip').onclick = () => { if (rec) return; facing = facing === 'user' ? 'environment' : 'user'; startCam(); };

    function grabThumb(video, mirror) {
      try {
        const w = 640, h = Math.round(640 * (video.videoHeight / video.videoWidth || 0.5625));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d');
        if (mirror) { g.translate(w, 0); g.scale(-1, 1); }
        g.drawImage(video, 0, 0, w, h);
        return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.78));
      } catch { return Promise.resolve(null); }
    }

    function tick() {
      const s = (performance.now() - t0) / 1000;
      const lim = LIMIT[mode];
      ring.style.strokeDashoffset = String(C - C * Math.min(1, s / lim));
      clock.textContent = s.toFixed(1) + 's';
      if (s >= lim) return stop();
      raf = requestAnimationFrame(tick);
    }

    let thumbP = null;
    function start() {
      if (!stream || !window.MediaRecorder) { toast('Recording isn\'t supported here. Pick a video from your library 🖼'); return; }
      chunks = [];
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 2500000 } : { videoBitsPerSecond: 2500000 });
      rec.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        const duration = Math.min(LIMIT[mode], (performance.now() - t0) / 1000);
        const blob = new Blob(chunks, { type: (rec.mimeType || mime || 'video/mp4').split(';')[0] });
        const thumb = await thumbP;
        rec = null;
        shutter.classList.remove('recording');
        ring.style.strokeDashoffset = String(C);
        showReview({ blob, duration, thumb, kind: mode === 'talk' ? 'talk' : 'moment', mirror: facing === 'user' });
      };
      rec.start(250);
      t0 = performance.now();
      thumbP = new Promise((r) => setTimeout(() => r(grabThumb(live, facing === 'user')), mode === 'moment' ? 900 : 1200));
      shutter.classList.add('recording');
      if (navigator.vibrate) navigator.vibrate(15);
      raf = requestAnimationFrame(tick);
    }
    function stop() {
      cancelAnimationFrame(raf);
      if (rec && rec.state !== 'inactive') rec.stop();
    }
    shutter.onclick = () => (rec ? (mode === 'talk' ? stop() : null) : start());

    function showReview(r) {
      result = r;
      rv.src = URL.createObjectURL(r.blob);
      rv.style.transform = r.mirror ? 'scaleX(-1)' : '';
      rv.muted = false;
      $('#review').classList.remove('hidden');
      $('#caption').value = '';
    }
    $('#retake').onclick = () => { $('#review').classList.add('hidden'); rv.pause(); rv.removeAttribute('src'); result = null; };

    $('#pick').onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      if (f.size > 30 * 1024 * 1024) { toast('That video is too big. Record in PalPal or pick a shorter clip (15s max).', 3500); return; }
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.src = URL.createObjectURL(f);
      await new Promise((r) => { v.onloadedmetadata = r; v.onerror = r; });
      const dur = isFinite(v.duration) ? v.duration : 3;
      v.currentTime = Math.min(1, dur / 2);
      await new Promise((r) => { v.onseeked = r; setTimeout(r, 1500); });
      const thumb = await grabThumb(v, false);
      showReview({ blob: f, duration: Math.min(15, dur), thumb, kind: dur > 4 ? 'talk' : 'moment', mirror: false });
    };

    $('#post').onclick = async () => {
      if (!result) return;
      const btn = $('#post'); btn.disabled = true; btn.textContent = 'Sharing…';
      $('#prog').classList.remove('hidden');
      const fd = new FormData();
      const ext = /mp4|quicktime/.test(result.blob.type) ? 'mp4' : 'webm';
      fd.append('video', result.blob, 'moment.' + ext);
      if (result.thumb) fd.append('thumb', result.thumb, 'thumb.jpg');
      fd.append('duration', String(result.duration));
      fd.append('kind', result.kind);
      fd.append('caption', $('#caption').value.trim());
      try {
        await upload('/api/clip', fd, (p) => { $('#prog i').style.width = Math.round(p * 92) + '%'; });
        $('#prog i').style.width = '100%';
        stream?.getTracks().forEach((t) => t.stop());
        clearInterval(clockInt);
        location.href = '/?posted=1';
      } catch (e) {
        toast(e.message, 3000); btn.disabled = false; btn.textContent = 'Share 💗';
      }
    };
  }

  /* ------------------------------------------------------------ music */
  if (page === 'music') {
    const audio = $('#audio');
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}${s % 1 ? '.5' : ''}`;
    let playingBtn = null, stopAt = 0;

    function stopAudio() { audio.pause(); if (playingBtn) playingBtn.textContent = '▶'; playingBtn = null; $('#ph').style.display = 'none'; }
    audio.ontimeupdate = () => {
      if (stopAt && audio.currentTime >= stopAt) stopAudio();
      if (ed.dur && !audio.paused && ed.open) { $('#ph').style.display = 'block'; $('#ph').style.left = (audio.currentTime / ed.dur * 100) + '%'; }
    };

    $$('[data-play]').forEach((b) => b.onclick = () => {
      const s = b.closest('.song');
      if (playingBtn === b) return stopAudio();
      stopAudio();
      audio.src = '/m/' + s.dataset.file;
      const st = Number(s.dataset.start) || 0;
      audio.currentTime = st;
      audio.addEventListener('loadedmetadata', () => { audio.currentTime = st; }, { once: true });
      stopAt = Number(s.dataset.end) || st + 20;
      audio.play().catch(() => {});
      playingBtn = b; b.textContent = '❚❚';
    });

    $$('[data-day]').forEach((b) => b.onclick = async () => {
      try { await post('/api/daymusic', { date: state.day, musicId: b.dataset.day }); location.reload(); } catch (e) { toast(e.message); }
    });

    /* --- editor with waveform */
    const ed = { open: false, id: null, dur: 0, start: 0, end: 0, peaks: [], src: '' };
    const can = $('#wcan'), wave = $('#wave');
    let saveT = 0;

    function draw() {
      const r = can.getBoundingClientRect(), dpr = devicePixelRatio || 1;
      can.width = r.width * dpr; can.height = r.height * dpr;
      const g = can.getContext('2d'); g.scale(dpr, dpr);
      const n = ed.peaks.length, bw = r.width / n;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * ed.dur;
        const inside = t >= ed.start && (!ed.end || t <= ed.end);
        g.fillStyle = inside ? '#F28BA8' : '#E3D3C9';
        const h = Math.max(2, ed.peaks[i] * (r.height - 34));
        g.fillRect(i * bw + 0.5, (r.height - h) / 2 + 8, Math.max(1, bw - 1.2), h);
      }
      $('#mStart').style.left = (ed.start / ed.dur * 100) + '%';
      $('#mStart').dataset.l = 'start ' + fmt(ed.start);
      $('#mEnd').classList.toggle('hidden', !ed.end);
      if (ed.end) { $('#mEnd').style.left = (ed.end / ed.dur * 100) + '%'; $('#mEnd').dataset.l = 'end ' + fmt(ed.end); }
    }

    async function openEditor(id, buffer, src, start, end, name) {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      let ab;
      try { ab = await ac.decodeAudioData(buffer.slice(0)); } catch { toast('Couldn\'t read that song'); return; }
      const data = ab.getChannelData(0), n = 160, step = Math.floor(data.length / n);
      const peaks = [];
      for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step; j < (i + 1) * step; j += 32) m = Math.max(m, Math.abs(data[j])); peaks.push(m); }
      const max = Math.max(...peaks) || 1;
      Object.assign(ed, { open: true, id, dur: ab.duration, start: Number(start) || 0, end: Number(end) || 0, peaks: peaks.map((p) => p / max), src });
      ac.close?.();
      $('#songName').value = name || '';
      $('#useEnd').checked = !!ed.end;
      $('#isDefault').checked = state.defaultMusic === id;
      $('#editor').classList.remove('hidden');
      $('#editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
      requestAnimationFrame(draw);
    }

    function scheduleSave(extra) {
      clearTimeout(saveT);
      saveT = setTimeout(async () => {
        try { await post('/api/music/' + ed.id, { start: ed.start, end: ed.end, name: $('#songName').value.trim(), ...extra }); savedFlash(); } catch (e) { toast(e.message); }
      }, 500);
    }
    const snap = (t) => Math.max(0, Math.min(ed.dur, Math.round(t * 2) / 2));

    let drag = null;
    wave.addEventListener('pointerdown', (e) => {
      const r = wave.getBoundingClientRect(); const t = (e.clientX - r.left) / r.width * ed.dur;
      drag = ed.end && Math.abs(t - ed.end) < Math.abs(t - ed.start) ? 'end' : 'start';
      wave.setPointerCapture(e.pointerId); move(e);
    });
    wave.addEventListener('pointermove', (e) => drag && move(e));
    wave.addEventListener('pointerup', () => { if (drag) { drag = null; scheduleSave(); } });
    function move(e) {
      const r = wave.getBoundingClientRect();
      const t = snap((e.clientX - r.left) / r.width * ed.dur);
      if (drag === 'start') ed.start = ed.end ? Math.min(t, ed.end - 3) : Math.min(t, ed.dur - 3);
      else ed.end = Math.max(t, ed.start + 3);
      ed.start = Math.max(0, ed.start);
      draw();
    }
    $$('[data-nudge]').forEach((b) => b.onclick = () => { ed.start = snap(Math.max(0, Math.min(ed.dur - 3, ed.start + Number(b.dataset.nudge)))); draw(); scheduleSave(); });
    $('#useEnd').onchange = (e) => { ed.end = e.target.checked ? snap(Math.min(ed.dur, ed.start + 60)) : 0; draw(); scheduleSave(); };
    $('#songName').oninput = () => scheduleSave();
    $('#isDefault').onchange = async (e) => {
      try { await post('/api/settings', { changes: { defaultMusic: e.target.checked ? ed.id : '' } }); state.defaultMusic = e.target.checked ? ed.id : ''; savedFlash(); } catch (err) { toast(err.message); }
    };
    $('#preview').onclick = () => {
      if (!audio.paused && !playingBtn) return stopAudio();
      stopAudio();
      audio.src = ed.src; audio.currentTime = ed.start;
      audio.addEventListener('loadedmetadata', () => { audio.currentTime = ed.start; }, { once: true });
      stopAt = ed.end || ed.start + 20;
      audio.play().catch(() => {});
    };
    $('#closeEd').onclick = () => { stopAudio(); clearTimeout(saveT); location.reload(); };
    $('#delSong').onclick = async () => {
      if (!confirm('Delete this song for both of you?')) return;
      try { await post(`/api/music/${ed.id}/delete`); location.reload(); } catch (e) { toast(e.message); }
    };
    addEventListener('resize', () => ed.open && draw());

    $$('[data-edit]').forEach((b) => b.onclick = async () => {
      const s = b.closest('.song');
      b.textContent = '…';
      try {
        const buf = await (await fetch('/m/' + s.dataset.file)).arrayBuffer();
        await openEditor(s.dataset.id, buf, '/m/' + s.dataset.file, s.dataset.start, s.dataset.end, s.dataset.name);
      } catch { toast('Couldn\'t load the song'); }
      b.textContent = 'Edit';
    });

    $('#upload').onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      if (f.size > 25 * 1024 * 1024) { toast('Songs must be under 25 MB'); return; }
      const buf = await f.arrayBuffer();
      let duration = 0;
      try { const ac = new (window.AudioContext || window.webkitAudioContext)(); duration = (await ac.decodeAudioData(buf.slice(0))).duration; ac.close?.(); } catch {}
      const name = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 80);
      const fd = new FormData(); fd.append('file', f); fd.append('name', name); fd.append('duration', String(duration));
      $('#uprog').classList.remove('hidden');
      try {
        const r = await upload('/api/music', fd, (p) => { $('#uprog i').style.width = Math.round(p * 95) + '%'; });
        $('#uprog i').style.width = '100%';
        toast('Song saved 🎶');
        await openEditor(r.id, buf, URL.createObjectURL(f), 0, 0, name);
      } catch (err) { toast(err.message); }
      setTimeout(() => $('#uprog').classList.add('hidden'), 800);
    };
  }

  /* ------------------------------------------------------------ vlogs */
  if (page === 'vlogs') {
    const blobs = {};
    async function prep(btn) {
      const id = btn.dataset.file;
      if (!blobs[id]) blobs[id] = fetch('/m/' + id).then((r) => r.blob());
      return blobs[id];
    }
    $$('#share, #share2').forEach((btn) => {
      if (btn.id === 'share') prep(btn);
      btn.onclick = async () => {
        const label = btn.textContent;
        btn.textContent = 'Preparing…';
        try {
          const blob = await prep(btn);
          const file = new File([blob], btn.dataset.name, { type: 'video/mp4' });
          btn.textContent = label;
          if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: 'PalPal' });
          else { const a = document.createElement('a'); a.href = `/m/${btn.dataset.file}?dl=${btn.dataset.name}`; a.click(); }
        } catch (e) { btn.textContent = label; if (e.name !== 'AbortError') toast('Couldn\'t share, try again'); }
      };
    });
  }

  /* ------------------------------------------------------------ settings */
  if (page === 'settings') {
    const tzSel = $('#tzSel');
    try {
      const all = Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [];
      const cur = state.tz;
      tzSel.innerHTML = '';
      (all.includes(cur) ? all : [cur, ...all]).forEach((z) => tzSel.add(new Option(z.replace(/_/g, ' '), z, false, z === cur)));
    } catch {}

    $$('[data-k]').forEach((el) => {
      const ev = el.tagName === 'INPUT' && el.type !== 'checkbox' ? 'change' : 'change';
      el.addEventListener(ev, async () => {
        const k = el.dataset.k;
        let v = el.type === 'checkbox' ? el.checked : el.value;
        if (k === 'awakeStart' || k === 'awakeEnd') v = Number(v);
        try { await post('/api/settings', { changes: { [k]: v } }); savedFlash(); } catch (e) { toast(e.message); }
      });
    });

    /* --- iPhone notifications */
    const ps = $('#pushState'), on = $('#pushOn'), test = $('#pushTest');
    const b64 = (s) => { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };
    async function refreshPush() {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        ps.textContent = isIOS && !standalone
          ? 'Open PalPal from your Home Screen icon to turn on notifications (iPhone only allows it there).'
          : 'This browser can\'t do notifications. Email nudges still work.';
        on.disabled = true; return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub && Notification.permission === 'granted') {
        ps.textContent = 'On for this phone ✓'; on.textContent = 'Turn off on this phone'; test.classList.remove('hidden'); on.dataset.on = '1';
      } else {
        ps.textContent = Notification.permission === 'denied' ? 'Notifications are blocked. Turn them on in iPhone Settings → Notifications → PalPal.' : 'Off on this phone.';
        on.textContent = '🔔 Turn on on this phone'; test.classList.add('hidden'); on.dataset.on = '';
      }
    }
    refreshPush();
    on.onclick = async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (on.dataset.on) {
          const sub = await reg.pushManager.getSubscription();
          if (sub) { await post('/api/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
        } else {
          const perm = await Notification.requestPermission();
          if (perm !== 'granted') { toast('Notifications weren\'t allowed'); return refreshPush(); }
          const { key } = await (await fetch('/api/push/key')).json();
          if (!key) { toast('Push keys are not set up on the server yet'); return; }
          const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
          await post('/api/push/subscribe', sub.toJSON());
          toast('Notifications on 🔔');
        }
      } catch (e) { toast(e.message || 'Couldn\'t change notifications'); }
      refreshPush();
    };
    test.onclick = async () => { try { const r = await post('/api/push/test'); toast(r.sent ? 'Sent! Check your lock screen 📱' : 'No device received it'); } catch (e) { toast(e.message); } };

    /* --- password */
    $('#pwSave').onclick = async () => {
      try {
        await post('/api/password', { current: $('#pwCur').value, next: $('#pwNew').value });
        $('#pwCur').value = ''; $('#pwNew').value = ''; toast('Password changed 🔐');
      } catch (e) { toast(e.message, 3000); }
    };

    /* --- Zoho CPaaS (Fenil only) */
    if ($('#conn')) {
      $('#cSave').onclick = async () => {
        try {
          await post('/api/connection', { token: $('#cToken').value.trim(), from: $('#cFrom').value.trim(), fromName: $('#cName').value.trim(), apiBase: $('#cBase').value.trim() });
          $('#cToken').value = ''; toast('Connection saved ✓'); setTimeout(() => location.reload(), 700);
        } catch (e) { toast(e.message, 3500); }
      };
      $('#cTest').onclick = async () => {
        try { const r = await post('/api/connection/test'); toast('Test sent to ' + r.to + ' ✉️', 3000); } catch (e) { toast(e.message, 4000); }
      };
    }
  }
})();
