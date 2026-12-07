import { encrypt, b64u, unb64u } from '../worker/src/push.js';
const s = crypto.subtle, te = new TextEncoder();
const hmac = async (k, d) => new Uint8Array(await s.sign('HMAC', await s.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), d));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
// receiver (browser) keys
const ua = await s.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const uaPub = new Uint8Array(await s.exportKey('raw', ua.publicKey));
const auth = crypto.getRandomValues(new Uint8Array(16));
const msg = JSON.stringify({ title: '💗 Manu shared a moment', body: 'Heading to Rajpath' });
const body = await encrypt(msg, b64u(uaPub), b64u(auth));
// decrypt per RFC 8291
const salt = body.slice(0, 16), idlen = body[20], asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
const asKey = await s.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
const ecdh = new Uint8Array(await s.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
const prkKey = await hmac(auth, ecdh);
const ikm = await hmac(prkKey, cat(te.encode('WebPush: info\0'), uaPub, asPub, new Uint8Array([1])));
const prk = await hmac(salt, ikm);
const cek = (await hmac(prk, cat(te.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
const nonce = (await hmac(prk, cat(te.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
const pt = new Uint8Array(await s.decrypt({ name: 'AES-GCM', iv: nonce }, await s.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), ct));
const out = new TextDecoder().decode(pt.slice(0, -1));
console.log(pt[pt.length - 1] === 2 && out === msg ? 'PUSH ENCRYPTION OK' : 'MISMATCH', out);
// VAPID JWT sign/verify
const { sendPush } = await import('../worker/src/push.js');
