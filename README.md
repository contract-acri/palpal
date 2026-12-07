# PalPal (પળપળ) · Fenu & Manu

A private vlog app for two people. Each of you records little moments through the day, and after
each person's own midnight PalPal stitches them into one vertical 9:16 vlog. The vlog has your
song, the time and caption on every moment, Fenu & Manu colour wipes between clips, and music
that dips whenever someone talks.

**Live at:** `https://vlog.acriindia.org.in`. It installs on iPhone from Safari with "Add to Home Screen".

```
Phone (Home Screen app)
   │  secret code → signed cookie
   ▼
Cloudflare Worker  (from this GitHub repo, /worker)
   │  server-rendered pages · video streaming + edge cache · iPhone push · hourly nudge cron
   ▼
Google Apps Script  (/apps-script, runs on the ACRI Google account)
   │  Google Sheet = data · Google Drive = clips, songs, vlogs · Zoho CPaaS = email
   ▲
GitHub Actions  (/compile, every hour)
      ffmpeg + Chromium → makes each finished day's vlog → uploads to Drive → tells the Worker
```

| Folder | What it is |
|---|---|
| `apps-script/` | Backend: `Code.gs` + `appsscript.json` |
| `worker/` | The app: pages, API, media, notifications (`wrangler.toml`, `src/`, `public/`) |
| `compile/` | Daily vlog maker (Python + ffmpeg + Playwright) |
| `.github/workflows/vlog.yml` | Runs the vlog maker every hour |
| `tools/generate-vapid.mjs` | Makes the iPhone notification keys |

---

## Setup (about 30 minutes, one time)

### 1 · Google Apps Script (on the ACRI Google account)
1. Go to **script.google.com → New project** and name it **PalPal backend**.
2. Paste `apps-script/Code.gs` into `Code.gs`.
3. Open **Project Settings ⚙ → Show "appsscript.json"**, then paste `apps-script/appsscript.json` into it.
4. Choose the function **`setup`** and press **Run**. Allow the permissions when asked.
   The log shows the **Sheet link** and a long **PALPAL_KEY**. Copy the key.
   This creates the Sheet and a Drive folder, *PalPal — Fenu & Manu*, with Clips / Thumbs / Music / Vlogs inside.
5. Go to **Deploy → New deployment → Web app**. Set Execute as **Me** and Who has access **Anyone**, then press **Deploy**.
   Copy the **/exec URL**. That's `GAS_URL`.
   > Every request is checked against PALPAL_KEY, so the URL alone gives nobody access.
6. In the Sheet's **Users** tab, check names, emails and time zones. You can also change them later in the app.

### 2 · iPhone notification keys
On any computer with Node 18 or later:
```
node tools/generate-vapid.mjs
```
Keep the two values it prints: `VAPID_PUBLIC` and `VAPID_PRIVATE_JWK`.

### 3 · GitHub
1. Create a **private** repo (for example `palpal`) and push this whole folder to it.
2. Go to **Settings → Secrets and variables → Actions** and add two secrets:
   - `GAS_URL`: the /exec URL
   - `GAS_KEY`: the PALPAL_KEY

### 4 · Cloudflare Worker (the account that has `acriindia.org.in`)

**Easiest: paste one file (no GitHub needed for the app)**
1. Cloudflare → **Workers & Pages → Create → Start with Hello World → Deploy**, name it `palpal`.
2. **Edit code** → select everything in `worker.js` → paste all of `dist/palpal-worker.js` → **Deploy**.
3. **Settings → Domains & Routes → Add → Custom domain** → `vlog.acriindia.org.in`.
4. **Settings → Trigger events → Add → Cron trigger** → `3 * * * *` (hourly nudges).
5. After changing anything in `worker/`, run `node tools/bundle.mjs` and paste the new file again.

**Or: from GitHub (auto-deploys on every push)**
1. Go to **Workers & Pages → Create → Import a repository**, pick the GitHub repo, and set the **root directory** to `worker`.
   The build command can stay empty. The deploy command is `npx wrangler deploy`.
2. `wrangler.toml` already maps the custom domain **vlog.acriindia.org.in** and the hourly cron.
3. Nothing to paste in Cloudflare: the Apps Script URL, key, notification keys and the default password (**2704**, same for both, changeable in Settings → Password) live in `worker/src/config.js`. **Keep the repo private.**
4. Redeploy. From now on, every push to GitHub redeploys automatically.

### 5 · Zoho CPaaS (email)
1. In Zoho CPaaS (formerly ZeptoMail), verify a sending domain, for example `acriindia.org.in`, and create a **Send Mail token**.
2. Open PalPal signed in as **Fenu**, then go to **Settings → Connections**. Paste the token, check the From address, which defaults to `palpal@journals.acriindia.org` and must be verified in Zoho CPaaS, press **Save**, then **Send test email to me**.

### 6 · Phones
Both of you open **vlog.acriindia.org.in** in Safari, then tap **Share → Add to Home Screen**, open PalPal from the icon, tap who you are, and sign in with **2704**.
Then go to **Settings → iPhone notifications → Turn on**. The in-app guide at `/install` walks through it with pictures.

---

## How it behaves

- **Time zones:** each person has their own (auto-detected, changeable in Settings). Your feed and your vlog cover *your*
  midnight to midnight, with both people's moments from that window. Each clip shows both clocks when they differ.
- **Moments:** "moment" records 3 seconds and "talk" up to 15 seconds. You can also pick a video from your library (under 30 MB). Captions are optional.
- **Nudges:** once an hour, only during your awake hours, and only if you haven't posted that hour. They come as iPhone
  notifications and/or email. You also get notified when your partner posts, comments, or loves a moment, and when your vlog is ready.
- **Music:** both of you share one song library. Each song saves its start point (snapped to half-seconds) and an optional end.
  Each person has a ★ default, and any single day can use a different song. Music dips automatically under talk clips.
- **Vlog:** made by GitHub Actions within the hour after your midnight. You get a version with music and one without,
  for Instagram, which may mute songs you don't have rights to. **Share / Save** opens the iPhone share sheet.
- **Re-make a day:** go to GitHub → **Actions → PalPal daily vlogs → Run workflow** and enter the date.
- **Speed:** pages arrive fully rendered from Cloudflare. Data is cached at the edge and refreshed in the background,
  and videos are cached at the edge after the first view.

## Good to know
- **Cloudflare plan:** the free Workers plan allows 10 ms of CPU per request. Video uploads (turning the file into
  base64 for Apps Script) can go over that. If you see *"Exceeded CPU limit"* in the Worker logs, switch the Worker to
  the **$5/month Paid plan**.
- **Storage:** clips are about 1 MB per 3-second moment and vlogs about 10–40 MB a day. Keep an eye on the ACRI
  Drive's free space.
- **Privacy:** the files live on the ACRI Google account, so whoever manages that account can technically see them.
  The Privacy Policy (`/privacy`) says so.
- **Passwords:** the default is in `worker/src/config.js`. Each person can change their own in Settings; only a hash is stored.

## Files at a glance
- `worker/src/index.js`: router, sessions, API, media proxy, cron nudges
- `worker/src/ui.js`: every page's HTML and the Fenu & Manu mascots
- `worker/src/push.js`: Web Push (VAPID + aes128gcm) with WebCrypto, no libraries
- `worker/src/legal.js`: Add-to-Home-Screen guide, Privacy Policy, Terms of Use
- `worker/public/`: app.css, app.js, sw.js (notifications), manifest, icons
- `compile/compile.py`: the vlog maker
- `tests/`: push encryption, VAPID and time-zone checks (`node tests/*.test.mjs`)
