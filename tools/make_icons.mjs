// Builds icon HTML using the same mascots as the app (run with node, then screenshot with Playwright).
import { mascot } from '../worker/src/ui.js';
import { writeFileSync } from 'node:fs';
const icon = (pad) => `<html><body style="margin:0"><div style="width:1024px;height:1024px;background:radial-gradient(circle at 30% 20%,#FFF3EA,#FDE3EA 70%);display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden">
<div style="position:absolute;width:${760-pad*2}px;height:${760-pad*2}px;border-radius:50%;background:#fff;opacity:.55"></div>
<div style="display:flex;align-items:flex-end;transform:scale(${1 - pad/600});position:relative">
<div style="margin-right:-70px;transform:rotate(-8deg)">${mascot('fenu', 470)}</div><div style="transform:rotate(8deg) translateY(20px)">${mascot('manu', 470)}</div></div>
<div style="position:absolute;top:${150+pad}px;left:50%;transform:translateX(-50%);font-size:120px">💗</div></div></body></html>`;
writeFileSync('/tmp/icon.html', icon(0));
writeFileSync('/tmp/icon-mask.html', icon(110));
writeFileSync('/tmp/badge.html', `<html><body style="margin:0;background:transparent"><div style="width:96px;height:96px;display:grid;place-items:center"><svg width="80" height="80" viewBox="0 0 24 24"><path fill="#000" d="M12 21s-7.5-4.6-10-9.3C.4 8.6 2.4 4.5 6.3 4.5c2.3 0 3.8 1.3 4.7 2.7 1-1.4 2.4-2.7 4.7-2.7 3.9 0 5.9 4.1 4.3 7.2C19.5 16.4 12 21 12 21z"/></svg></div></body></html>`);
