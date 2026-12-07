// Install guide, Privacy Policy and Terms of Use.

const UPDATED = '7 December 2026';
// Public pages: no names anywhere, so nobody visiting the site learns who uses it.
const CONTACT_LINE = 'For any question or request, contact the person who invited you to PalPal.';
const share = '<span class="glyph"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg></span>';
const plusBox = '<span class="glyph"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg></span>';

export const installHtml = `
<div style="text-align:center;margin:6px 0 4px"><img src="/icons/icon-192.png" width="84" height="84" style="border-radius:20px" alt=""></div>
<p style="text-align:center">PalPal isn't in the App Store. It installs straight from the web, opens full screen like any app, and can send iPhone notifications.</p>

<h2>📱 iPhone</h2>
<div class="step"><span class="n">1</span><div><b>Open PalPal in Safari</b>Go to <b>vlog.acriindia.org.in</b>. On iOS 16.4 or later, Chrome works too.</div></div>
<div class="step"><span class="n">2</span><div><b>Tap Share ${share}</b>In Safari it's in the bottom bar. You may need to tap <b>⋯</b> first.</div></div>
<div class="step"><span class="n">3</span><div><b>Tap "Add to Home Screen" ${plusBox}</b>Scroll down the share menu if you don't see it. Keep the name <b>PalPal</b> and tap <b>Add</b>.</div></div>
<div class="step"><span class="n">4</span><div><b>Open PalPal from your Home Screen</b>Use the new icon, not Safari. Sign in once with your password.</div></div>
<div class="step"><span class="n">5</span><div><b>Turn on notifications</b>Go to <b>Settings ⚙ → iPhone notifications → Turn on</b> and tap <b>Allow</b>. iPhone only allows this inside the Home Screen app (iOS 16.4+).</div></div>
<div class="step"><span class="n">6</span><div><b>Allow camera &amp; microphone</b>The first time you tap +, iPhone asks for permission. Tap <b>Allow</b> both times.</div></div>
<p class="fine">Notifications not arriving? On your iPhone, open <b>Settings → Notifications → PalPal</b> and turn on Allow Notifications. Focus modes can also hold them back.</p>

<h2>🤖 Android</h2>
<div class="step"><span class="n">1</span><div><b>Open PalPal in Chrome</b>Then tap the <b>⋮</b> menu.</div></div>
<div class="step"><span class="n">2</span><div><b>Tap "Install app" or "Add to Home screen"</b>Open PalPal from the new icon and turn on notifications in Settings ⚙.</div></div>

<h2>💻 Laptop</h2>
<p>In Chrome or Edge, click the install icon at the right end of the address bar. In Safari on a Mac, choose <b>File → Add to Dock</b>.</p>`;

export const privacyHtml = `
<p class="fine">Last updated: ${UPDATED}</p>
<p>PalPal (પળપળ) is a private, invitation-only, non-commercial video diary. It is not offered to the public, and only invited members can sign in. This policy explains what PalPal stores, where, and why.</p>

<h2>Who runs PalPal</h2>
<p>PalPal is a personal project run by its administrator. It is hosted at <b>vlog.acriindia.org.in</b>, and its data is kept in a Google account belonging to ACRI. ${CONTACT_LINE}</p>

<h2>What we store</h2>
<ul>
<li><b>Your moments:</b> the short videos you record or upload, a preview image of each, the time you posted, your time zone and any caption.</li>
<li><b>Reactions:</b> comments and hearts.</li>
<li><b>Music:</b> songs you upload, with the start and end points you choose.</li>
<li><b>Vlogs:</b> the daily videos PalPal makes from your moments.</li>
<li><b>Settings:</b> your name, email address, time zone, awake hours and notification choices.</li>
<li><b>Notification details:</b> if you turn on notifications, a technical address from Apple, Google or your browser so we can reach your device. It contains no personal content.</li>
</ul>
<p>PalPal has no ads, no analytics, no tracking pixels, and nothing is sold or shared for marketing.</p>

<h2>Where it lives</h2>
<p>PalPal uses these services, each under its own privacy terms:</p>
<ul>
<li><b>Google Drive and Google Sheets:</b> storage for videos, music, vlogs and data.</li>
<li><b>Cloudflare:</b> serves the app and briefly keeps copies of videos on its servers so they load fast.</li>
<li><b>GitHub Actions:</b> makes the daily vlog. Files are processed temporarily and deleted when the job ends.</li>
<li><b>Zoho CPaaS:</b> sends emails.</li>
<li><b>Apple, Google or Mozilla push services:</b> deliver notifications.</li>
</ul>
<p>Your data may be processed outside India by these providers.</p>

<h2>Who can see it</h2>
<p>Only invited members who hold a PalPal password. Every page and video needs a signed-in session, and videos are never public links. Pages are hidden from search engines. The owner of the ACRI Google account holding the files can technically access them.</p>

<h2>Cookies</h2>
<p>PalPal uses one cookie to keep you signed in. Your phone may also remember small preferences. Nothing else.</p>

<h2>How long we keep it</h2>
<p>Until you delete it. You can delete your own moments at any time. Deleting moves the file to the Drive trash, and Google removes it permanently after 30 days. To delete everything, including vlogs, songs and settings, ask the administrator.</p>

<h2>Your choices</h2>
<p>You can see, correct, download or delete your data, turn notifications and emails off in Settings, or ask for a full export. We aim to handle personal data in the spirit of India's Digital Personal Data Protection Act, 2023.</p>

<h2>Changes</h2>
<p>If this policy changes, we'll update the date above and tell you in the app.</p>`;

export const termsHtml = `
<p class="fine">Last updated: ${UPDATED}</p>
<p>These terms are for using PalPal (પળપળ), a private, invitation-only app. By signing in you agree to them.</p>

<h2>1. Private use only</h2>
<p>PalPal is for personal, non-commercial use by invited members. Don't share your password. If you think someone else has it, change it in Settings → Password.</p>

<h2>2. Your content</h2>
<p>You own the moments, captions and comments you post. You let PalPal store, process and compile them into vlogs so the app can work. Only post things you're comfortable keeping and that you have the right to share, and only include other people with their permission.</p>

<h2>3. Music</h2>
<p>Only upload songs you have the right to use. Songs are used inside your private vlogs. If you post a vlog publicly (for example on Instagram), you are responsible for the music rights. Instagram may mute songs you don't have rights to, so use the "Without music" version and add a licensed track inside Instagram.</p>

<h2>4. Be kind</h2>
<p>Don't use PalPal to harass, threaten or hurt anyone, or to post anything illegal.</p>

<h2>5. No guarantees</h2>
<p>PalPal is a personal project provided "as is". It relies on Google, Cloudflare, GitHub and Zoho, and may sometimes be slow, unavailable or lose data. Keep your own copies of vlogs that matter to you by using Share / Save.</p>

<h2>6. Changes and ending</h2>
<p>These terms may be updated, and PalPal may be changed or shut down. If PalPal is shut down, you'll be given a chance to download your vlogs first.</p>

<h2>7. Contact</h2>
<p>${CONTACT_LINE}</p>`;
