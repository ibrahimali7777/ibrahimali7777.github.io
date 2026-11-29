/* Fingerprint / Face ID / Windows Hello via WebAuthn platform authenticators.
 * The phone's own biometric sensor verifies the person; the fingerprint itself never leaves the device. */
const b64u = {
  enc: buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: str => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4)), c => c.charCodeAt(0)),
};
const randomBytes = n => crypto.getRandomValues(new Uint8Array(n));

const Bio = {
  async available() {
    try {
      return !!(window.PublicKeyCredential && window.isSecureContext &&
        await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
    } catch { return false; }
  },
  /** Registers this device's fingerprint/face unlock for `user`. Returns the credential id. */
  async register(user, instName) {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { name: instName || 'EduTrack' },
        user: { id: new TextEncoder().encode(user.id), name: user.username, displayName: user.name },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
        timeout: 60000,
        attestation: 'none',
      },
    });
    return b64u.enc(cred.rawId);
  },
  /** Asks for fingerprint/face. Resolves with the credential id that was used. */
  async verify(credIds) {
    const opts = { challenge: randomBytes(32), userVerification: 'required', timeout: 60000 };
    if (credIds && credIds.length) opts.allowCredentials = credIds.map(id => ({ type: 'public-key', id: b64u.dec(id), transports: ['internal', 'hybrid'] }));
    const cred = await navigator.credentials.get({ publicKey: opts });
    return b64u.enc(cred.rawId);
  },
  explain(err) {
    if (!err) return 'Unknown error';
    if (err.name === 'NotAllowedError') return 'Cancelled or timed out.';
    if (err.name === 'InvalidStateError') return 'This device is already registered.';
    if (err.name === 'SecurityError') return 'Biometrics need HTTPS (works on the live site).';
    return err.message || String(err);
  },
};
window.Bio = Bio;
