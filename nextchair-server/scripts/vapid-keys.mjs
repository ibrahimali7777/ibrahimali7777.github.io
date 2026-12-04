// Makes the key pair that signs push notifications. Run once: npm run keys
const { subtle } = globalThis.crypto;
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pub = await subtle.exportKey('raw', pair.publicKey);
const jwk = await subtle.exportKey('jwk', pair.privateKey);
console.log('\nPublic key (paste into wrangler.toml as VAPID_PUBLIC_KEY):\n' + b64u(pub));
console.log('\nPrivate key (keep secret, run: npx wrangler secret put VAPID_PRIVATE_KEY and paste it):\n' + jwk.d + '\n');
