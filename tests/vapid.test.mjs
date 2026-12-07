import { sendPush, b64u, unb64u } from '../worker/src/push.js';
const s = crypto.subtle;
const kp = await s.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk = await s.exportKey('jwk', kp.privateKey);
const env = { VAPID_PRIVATE_JWK: JSON.stringify(jwk), VAPID_PUBLIC: b64u(await s.exportKey('raw', kp.publicKey)) };
const ua = await s.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const sub = { endpoint: 'https://web.push.apple.com/QAbc', p256dh: b64u(await s.exportKey('raw', ua.publicKey)), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) };
globalThis.fetch = async (url, o) => {
  const m = o.headers.Authorization.match(/vapid t=([^,]+), k=(.+)/);
  const [h, p, sig] = m[1].split('.');
  const ok = await s.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, unb64u(sig), new TextEncoder().encode(h + '.' + p));
  const claims = JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/')));
  console.log('JWT valid:', ok, 'aud:', claims.aud, 'body bytes:', o.body.length, o.headers['Content-Encoding']);
  return { status: 201 };
};
console.log('status', await sendPush(env, sub, { title: 'hi' }));
