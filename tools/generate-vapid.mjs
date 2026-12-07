// Generates the key pair for iPhone/Android push notifications.
// Run once:  node tools/generate-vapid.mjs
// Then paste both values into Cloudflare as Worker secrets.
const { subtle } = globalThis.crypto;
const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const raw = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
const jwk = await subtle.exportKey('jwk', kp.privateKey);
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
console.log('\nVAPID_PUBLIC =\n' + b64u(raw));
console.log('\nVAPID_PRIVATE_JWK =\n' + JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }));
console.log('\nKeep the private one secret. If you ever change these keys, both phones must turn notifications on again.\n');
