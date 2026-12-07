#!/usr/bin/env python3
"""
PalPal (પળપળ) · Fenu & Manu — daily vlog compiler.

Runs every hour on GitHub Actions. For every person whose day has just ended (in their own
time zone), it pulls that day's moments from Google Drive and builds one vertical 9:16 vlog:

  title card → moments (time + caption burned in, Fenu & Manu colour wipes between them) → outro
  + the chosen song from its saved start point, dipping automatically whenever someone talks.

Two files are uploaded back to Drive: the vlog with music, and one without (for Instagram).
Then the Worker is told, which records it, emails the link and sends the iPhone notification.

Graphics (captions, title cards, transitions) are drawn with headless Chromium so they look
exactly like the app, emoji included.
"""
import json, os, subprocess, sys, tempfile, shutil, html, datetime, time
from pathlib import Path
import requests

W, H, FPS = 1080, 1920, 30
TRANS = 10                 # frames per half-transition (≈0.33 s)
TITLE_SEC, OUTRO_SEC = 1.9, 1.7
HERE = Path(__file__).parent
MASCOTS = json.loads((HERE / 'assets' / 'mascots.json').read_text())
COLOR = {'fenu': '#A9775F', 'manu': '#F7A3BB', 'card': '#FDE3EA'}
FONT = '"SF Pro Rounded","Comfortaa","Nunito","Noto Sans","Noto Sans Gujarati",sans-serif'


def log(*a):
    print(*a, flush=True)


def run(cmd):
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        log('FFMPEG FAILED:', ' '.join(cmd)[:600])
        log(p.stderr[-2500:])
        raise RuntimeError('ffmpeg failed')
    return p


def has_audio(path):
    p = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', str(path)],
                       capture_output=True, text=True)
    return bool(p.stdout.strip())


def probe_duration(path):
    p = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)], capture_output=True, text=True)
    try:
        return float(p.stdout.strip())
    except ValueError:
        return 0.0


# --------------------------------------------------------------------------- backend calls

class Backend:
    def __init__(self):
        sys.path.insert(0, str(HERE))
        import config as cfg
        self.gas_url = os.environ.get('GAS_URL') or cfg.GAS_URL
        self.key = os.environ.get('GAS_KEY') or cfg.GAS_KEY
        self.app_url = (os.environ.get('APP_URL') or cfg.APP_URL).rstrip('/')
        if self.gas_url.startswith('PASTE_'):
            sys.exit('Put your Apps Script /exec URL in compile/config.py (GAS_URL).')
        self._tok = None

    def gas(self, action, **data):
        r = requests.post(self.gas_url, json={'key': self.key, 'action': action, **data}, timeout=120)
        out = r.json()
        if not out.get('ok'):
            raise RuntimeError(f'{action}: {out.get("error")}')
        return out['data']

    def token(self):
        if not self._tok or self._tok['expires'] < time.time() * 1000 + 120000:
            self._tok = self.gas('token')
        return self._tok

    def download(self, file_id, dest):
        h = {'Authorization': f'Bearer {self.token()["token"]}'}
        with requests.get(f'https://www.googleapis.com/drive/v3/files/{file_id}?alt=media', headers=h, stream=True, timeout=300) as r:
            r.raise_for_status()
            with open(dest, 'wb') as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
        return dest

    def upload(self, path, name):
        t = self.token()
        h = {'Authorization': f'Bearer {t["token"]}', 'Content-Type': 'application/json; charset=UTF-8',
             'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': str(os.path.getsize(path))}
        r = requests.post('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id',
                          headers=h, json={'name': name, 'parents': [t['vlogFolder']], 'mimeType': 'video/mp4'}, timeout=60)
        r.raise_for_status()
        with open(path, 'rb') as f:
            r2 = requests.put(r.headers['Location'], data=f, headers={'Content-Type': 'video/mp4'}, timeout=900)
        r2.raise_for_status()
        return r2.json()['id']

    def done(self, payload):
        r = requests.post(f'{self.app_url}/api/internal/vlog-done', json=payload,
                          headers={'Authorization': f'Bearer {self.key}'}, timeout=120)
        log('worker says', r.status_code, r.text[:300])


# --------------------------------------------------------------------------- graphics (Chromium)

def mascot(who, mood='happy', size=100):
    svg = MASCOTS.get(f'{who}_{mood}', MASCOTS['fenu_happy'])
    return svg.replace('<svg ', f'<svg width="{size}" height="{size}" ', 1)


def page_html(inner, bg='transparent'):
    return f'''<!doctype html><html><head><meta charset="utf-8"><style>
html,body{{margin:0;width:{W}px;height:{H}px;background:{bg};overflow:hidden;font-family:{FONT};-webkit-font-smoothing:antialiased}}
.sh{{text-shadow:0 3px 18px rgba(0,0,0,.45)}}
</style></head><body>{inner}</body></html>'''


def pretty_date(d):
    dt = datetime.date.fromisoformat(d)
    return dt.strftime('%a, ') + str(dt.day) + dt.strftime(' %b %Y')


def time_label(hhmm):
    h, m = map(int, hhmm.split(':'))
    return f'{h % 12 or 12}:{m:02d}', 'am' if h < 12 else 'pm'


class Painter:
    def __init__(self, workdir):
        from playwright.sync_api import sync_playwright
        self.dir = Path(workdir)
        self._pw = sync_playwright().start()
        self.browser = self._pw.chromium.launch()
        self.page = self.browser.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)

    def close(self):
        self.browser.close()
        self._pw.stop()

    def shot(self, html_doc, out, transparent=True):
        self.page.set_content(html_doc)
        self.page.wait_for_timeout(60)
        self.page.screenshot(path=str(out), omit_background=transparent)
        return out

    def overlay(self, clip, names, date, out):
        hm, ap = time_label(clip['localTime'])
        cap = html.escape(clip.get('caption') or '')
        who = clip['user']
        talk = '<div style="display:inline-block;margin-top:18px;background:rgba(242,139,168,.92);color:#fff;font-weight:800;font-size:34px;padding:8px 22px;border-radius:99px">🎙 talk</div>' if clip.get('kind') == 'talk' else ''
        inner = f'''
<div class="sh" style="position:absolute;left:56px;top:96px;display:flex;align-items:center;gap:18px;color:#fff;font-weight:800;font-size:56px">
  <span style="filter:drop-shadow(0 3px 8px rgba(0,0,0,.3))">{mascot(who, 'happy', 96)}</span>{html.escape(names.get(who, who))}</div>
<div style="position:absolute;left:56px;top:210px">{talk}</div>
{f'<div class="sh" style="position:absolute;left:70px;right:70px;top:1180px;text-align:center;color:#fff;font-weight:800;font-size:68px;line-height:1.2">{cap}</div>' if cap else ''}
<div class="sh" style="position:absolute;right:64px;bottom:150px;color:#fff;font-weight:700;font-size:150px;letter-spacing:-4px">{hm}<span style="font-size:56px;letter-spacing:0;margin-left:8px">{ap}</span></div>
<div class="sh" style="position:absolute;left:64px;bottom:176px;color:rgba(255,255,255,.92);font-weight:800;font-size:36px">PalPal <span style="color:#FFC3D3">♥</span></div>'''
        return self.shot(page_html(inner), out)

    def card(self, kind, job, names, count, out):
        a, b = 'fenu', 'manu'
        if kind == 'title':
            inner = f'''
<div style="position:absolute;inset:0;background:radial-gradient(circle at 30% 18%,#FFF6EC,#FDE3EA 62%,#F9CFDC);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#3B2A23">
 <div style="font-size:64px;font-weight:800;color:#F28BA8;letter-spacing:-1px">PalPal · પળપળ</div>
 <div style="display:flex;align-items:flex-end;margin:70px 0 40px"><div style="transform:rotate(-7deg);margin-right:-40px">{mascot(a, 'happy', 380)}</div><div style="transform:rotate(7deg) translateY(16px)">{mascot(b, 'happy', 380)}</div></div>
 <div style="font-size:118px;font-weight:800;color:#8B5E4A;letter-spacing:-3px">{html.escape(names.get(a, 'Fenu'))} &amp; {html.escape(names.get(b, 'Manu'))}</div>
 <div style="font-size:58px;font-weight:700;margin-top:18px">{pretty_date(job['date'])}</div>
 <div style="font-size:42px;font-weight:600;color:#8C7166;margin-top:22px">{count} little moment{'s' if count != 1 else ''} 💗</div></div>'''
        else:
            inner = f'''
<div style="position:absolute;inset:0;background:radial-gradient(circle at 70% 80%,#FFF6EC,#FDE3EA 62%,#F9CFDC);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#3B2A23">
 <div style="display:flex;align-items:flex-end;margin-bottom:56px"><div style="transform:rotate(-12deg);margin-right:-30px">{mascot(a, 'sleepy', 330)}</div><div style="font-size:110px;margin:0 6px 120px">💗</div><div style="transform:rotate(12deg);margin-left:-30px">{mascot(b, 'sleepy', 330)}</div></div>
 <div style="font-size:96px;font-weight:800;color:#8B5E4A;letter-spacing:-2px">see you tomorrow</div>
 <div style="font-size:46px;font-weight:700;color:#F28BA8;margin-top:22px">PalPal · પળપળ</div></div>'''
        return self.shot(page_html(inner, '#FDE3EA'), out, transparent=False)

    def transition(self, direction, who, handoff, outdir):
        """direction 'out' = panel slides in over the end of a segment; 'in' = panel slides away at the start."""
        outdir = Path(outdir)
        outdir.mkdir(parents=True, exist_ok=True)
        color = COLOR.get(who, COLOR['card'])
        icon = mascot(who, 'happy', 300) if who in ('fenu', 'manu') else '<div style="font-size:220px">💗</div>'
        heart = '<div style="position:absolute;left:62%;top:36%;font-size:120px">💗</div>' if handoff else ''
        for k in range(TRANS):
            t = (k + 1) / TRANS
            e = 1 - (1 - t) ** 3 if direction == 'out' else t ** 3
            x = (1 - e) * (W + 120) if direction == 'out' else -e * (W + 120)
            scale = (0.6 + 0.4 * e) if direction == 'out' else (1 - 0.4 * e)
            inner = f'''
<div style="position:absolute;top:-40px;bottom:-40px;left:{x - 60:.1f}px;width:{W + 120}px;background:{color};border-radius:120px;
  display:flex;align-items:center;justify-content:center;box-shadow:0 0 60px rgba(0,0,0,.15)">
  <div style="position:relative;transform:scale({scale:.3f}) rotate({(1 - e) * -12 if direction == 'out' else e * 12:.1f}deg)">{icon}{heart}</div></div>'''
            self.shot(page_html(inner), outdir / f'{k:02d}.png')
        return outdir


# --------------------------------------------------------------------------- video

VENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', str(FPS)]


def frames(d):
    """Snap a duration to whole video frames so picture and sound never drift apart."""
    return max(1, round(d * FPS)) / FPS


def segment(src, out, dur, overlay=None, t_in=None, t_out=None, image=False, volume=1.0):
    """One normalised 1080x1920 piece: blurred fill behind the clip, graphics on top, wipes at the edges.
    Writes <out>.mp4 (picture) and <out>.wav (sound, sample-exact)."""
    dur = frames(dur)
    nf = round(dur * FPS)
    cmd = ['ffmpeg', '-y', '-v', 'error']
    if image:
        cmd += ['-loop', '1', '-t', f'{dur:.3f}', '-i', str(src)]
    else:
        cmd += ['-i', str(src)]
    idx = 1
    ov_i = ti_i = to_i = None
    if overlay:
        cmd += ['-loop', '1', '-framerate', str(FPS), '-t', f'{dur + 1:.3f}', '-i', str(overlay)]; ov_i = idx; idx += 1
    if t_in:
        cmd += ['-i', str(t_in)]; ti_i = idx; idx += 1
    if t_out:
        # the wipe starts exactly TRANS frames before the end (demuxer offset = rock-solid timing)
        cmd += ['-itsoffset', f'{max(0, nf - TRANS) / FPS:.4f}', '-i', str(t_out)]; to_i = idx; idx += 1
    f = []
    if image:
        f.append(f'[0:v]scale={W}:{H},fps={FPS},format=yuv420p,trim=duration={dur:.3f},setpts=N/{FPS}/TB[v0]')
    else:
        f.append(f'[0:v]fps={FPS},trim=duration={dur:.3f},setpts=N/{FPS}/TB,split[a][b]')
        f.append(f'[a]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=40:4,eq=brightness=-0.06:saturation=1.1[bg]')
        f.append(f'[b]scale={W}:{H}:force_original_aspect_ratio=decrease[fg]')
        f.append(f'[bg][fg]overlay=(W-w)/2:(H-h)/2,format=yuv420p,setpts=N/{FPS}/TB[v0]')
    # make the picture exactly nf frames long *before* the graphics go on (short clips hold their last frame)
    f.append(f'[v0]tpad=stop_mode=clone:stop={nf},trim=end_frame={nf},setpts=N/{FPS}/TB[vp]')
    cur = 'vp'
    if ov_i is not None:
        f.append(f'[{cur}][{ov_i}:v]overlay=0:0[v1]'); cur = 'v1'
    if ti_i is not None:
        f.append(f'[{cur}][{ti_i}:v]overlay=0:0:eof_action=pass[v2]'); cur = 'v2'
    if to_i is not None:
        f.append(f'[{cur}][{to_i}:v]overlay=0:0:eof_action=pass[v3]'); cur = 'v3'
    f.append(f'[{cur}]format=yuv420p,setsar=1[vout]')
    cmd += ['-filter_complex', ';'.join(f), '-map', '[vout]', '-an', '-frames:v', str(nf), *VENC, str(out)]
    run(cmd)

    # Sound in its own pass: exactly dur × 48000 samples, so nothing drifts over a long day.
    wav = str(Path(out).with_suffix('.wav'))
    n = round(dur * 48000)
    if image or not has_audio(src):
        run(['ffmpeg', '-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-af', f'atrim=end_sample={n}',
             '-c:a', 'pcm_s16le', wav])
    else:
        run(['ffmpeg', '-y', '-v', 'error', '-i', str(src), '-vn', '-af',
             f'aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,volume={volume},asetpts=PTS-STARTPTS,apad,atrim=end_sample={n}',
             '-c:a', 'pcm_s16le', wav])
    return out


def add_music(video, speech, music, start, end, out, talk=()):
    total = probe_duration(speech)
    song_len = (end - start) if end and end > start else 0
    trimmed = Path(out).with_suffix('.song.wav')
    cmd = ['ffmpeg', '-y', '-v', 'error', '-ss', f'{start:.2f}']
    if song_len:
        cmd += ['-t', f'{song_len:.2f}']
    run(cmd + ['-i', str(music), '-ar', '48000', '-ac', '2', str(trimmed)])
    fade = min(2.0, total / 4)
    # Only talk clips push the music down; ambient sound in short moments rides on top of it.
    key = '+'.join(f'between(t,{a:.2f},{b:.2f})' for a, b in talk) or '0'
    key = f'gt({key},0)'
    f = (f'[2:a]atrim=duration={total:.3f},afade=t=in:d=0.4,afade=t=out:st={total - fade:.3f}:d={fade:.3f},volume=0.6[m];'
         f'[1:a]asplit=2[sp][k0];[k0]volume=\'{key}\':eval=frame[sc];'
         '[m][sc]sidechaincompress=threshold=0.025:ratio=9:attack=20:release=450:makeup=1[duck];'
         '[duck][sp]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]')
    run(['ffmpeg', '-y', '-v', 'error', '-i', str(video), '-i', str(speech), '-stream_loop', '-1', '-i', str(trimmed),
         '-filter_complex', f, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
         '-t', f'{total:.3f}', '-movflags', '+faststart', str(out)])
    return out


def build_vlog(job, clip_files, music_file, work):
    """Pure rendering: job + local files → (vlog.mp4, vlog_nomusic.mp4). Testable offline."""
    work = Path(work)
    names = {u['id']: u['name'] for u in job['users']}
    clips = [c for c in job['clips'] if clip_files.get(c['id'])]
    if not clips:
        return None
    painter = Painter(work / 'gfx')
    try:
        (work / 'gfx').mkdir(exist_ok=True)
        trans = {}
        def tr(direction, who, handoff=False):
            k = (direction, who, handoff)
            if k not in trans:
                d = painter.transition(direction, who, handoff, work / 'gfx' / f'{direction}_{who}_{int(handoff)}')
                mov = d.with_suffix('.mov')
                run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(FPS), '-i', str(d / '%02d.png'), '-c:v', 'qtrle', '-pix_fmt', 'argb', str(mov)])
                trans[k] = mov
            return trans[k]

        segs, talk, t = [], [], frames(TITLE_SEC)
        title = painter.card('title', job, names, len(clips), work / 'gfx' / 'title.png')
        first = clips[0]['user']
        segs.append(segment(title, work / 's000.mp4', TITLE_SEC, t_out=tr('out', first), image=True))
        for i, c in enumerate(clips):
            prev_user = clips[i - 1]['user'] if i else None
            next_user = clips[i + 1]['user'] if i + 1 < len(clips) else 'card'
            src = clip_files[c['id']]
            real = probe_duration(src) or c['duration']
            dur = max(1.0, min(15.0, c['duration'] or real, real or 15.0))
            ov = painter.overlay(c, names, job['date'], work / 'gfx' / f'ov{i:03d}.png')
            t_in = tr('in', c['user'], handoff=bool(prev_user and prev_user != c['user']))
            t_out = tr('out', next_user, handoff=next_user in ('fenu', 'manu') and next_user != c['user'])
            vol = 1.0 if c.get('kind') == 'talk' else 0.8
            try:
                segs.append(segment(src, work / f's{i + 1:03d}.mp4', dur, overlay=ov, t_in=t_in, t_out=t_out, volume=vol))
                d = frames(dur)
                if c.get('kind') == 'talk':
                    talk.append((t, t + d))
                t += d
            except RuntimeError:
                log('skipping unreadable clip', c['id'])
        outro = painter.card('outro', job, names, len(clips), work / 'gfx' / 'outro.png')
        segs.append(segment(outro, work / 's999.mp4', OUTRO_SEC, t_in=tr('in', 'card'), image=True))
    finally:
        painter.close()

    (work / 'v.txt').write_text(''.join(f"file '{s.name}'\n" for s in segs))
    (work / 'a.txt').write_text(''.join(f"file '{s.with_suffix('.wav').name}'\n" for s in segs))
    video, speech = work / 'picture.mp4', work / 'speech.wav'
    run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', str(work / 'v.txt'), '-c', 'copy', str(video)])
    run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', str(work / 'a.txt'), '-c', 'copy', str(speech)])
    nomusic = work / 'vlog_nomusic.mp4'
    run(['ffmpeg', '-y', '-v', 'error', '-i', str(video), '-i', str(speech), '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
         '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', str(nomusic)])
    final = work / 'vlog.mp4'
    if music_file:
        add_music(video, speech, music_file, float(job['music'].get('start') or 0), float(job['music'].get('end') or 0), final, talk)
    else:
        shutil.copy(nomusic, final)
    return final, nomusic


def process(backend, job):
    log(f"▶ {job['user']} · {job['date']} · {len(job['clips'])} moments · song: {(job.get('music') or {}).get('name')}")
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        files = {}
        for c in job['clips']:
            ext = 'mp4' if 'mp4' in (c.get('mime') or 'mp4') or 'quicktime' in (c.get('mime') or '') else 'webm'
            try:
                files[c['id']] = backend.download(c['fileId'], tmp / f"{c['id']}.{ext}")
            except Exception as e:
                log('could not download', c['id'], e)
        music = None
        if job.get('music'):
            try:
                music = backend.download(job['music']['fileId'], tmp / 'song.audio')
            except Exception as e:
                log('could not download song', e)
                job['music'] = None
        res = build_vlog(job, files, music, tmp)
        if not res:
            log('nothing to build'); return
        final, nomusic = res
        name = f"PalPal_{job['user']}_{job['date']}"
        fid = backend.upload(final, name + '.mp4')
        nid = backend.upload(nomusic, name + '_no-music.mp4') if music else ''
        backend.done({'user': job['user'], 'date': job['date'], 'fileId': fid, 'nomusicId': nid, 'count': len(files)})
        log(f"✓ uploaded {final.stat().st_size / 1e6:.1f} MB")


def main():
    backend = Backend()
    if '--count' in sys.argv:
        print(len(backend.gas('queue', force=os.environ.get('FORCE_DATE') or None, limit=4)['jobs']))
        return
    force = os.environ.get('FORCE_DATE') or None
    jobs = backend.gas('queue', force=force, limit=int(os.environ.get('MAX_JOBS', '4')))['jobs']
    if force:
        who = os.environ.get('FORCE_USER')
        jobs = [j for j in jobs if j['date'] == force and (not who or j['user'] == who)]
    log(f'{len(jobs)} vlog(s) to make')
    failed = 0
    for job in jobs:
        try:
            process(backend, job)
        except Exception as e:
            failed += 1
            log('✗ failed', job['user'], job['date'], e)
    sys.exit(1 if failed and failed == len(jobs) else 0)


if __name__ == '__main__':
    main()
