/* EduTrack secure check-in passes.
 *
 * How it stops cheating:
 *  1. A student's phone is LINKED once, in person: the phone creates a passkey (protected by the
 *     phone's fingerprint / Face ID) and the teacher's device stores its PUBLIC key.
 *  2. To check in, the student types the live code from the teacher's screen (changes every 30 s).
 *     The phone signs  institution | student | class | code  with the fingerprint-protected key.
 *  3. The student holds the signed pass (a QR) up to the TEACHER'S camera. The teacher's device
 *     verifies the signature itself — a copied, edited or old pass fails.
 *  4. The teacher's camera then checks the student's live face (with a random liveness challenge).
 *  A friend at home can't do step 3–4, and a friend in class can't sign with someone else's finger.
 */
(() => {
const enc = new TextEncoder(), dec = new TextDecoder();
const B = {
  enc: buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: str => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4)), c => c.charCodeAt(0)),
};
const sha = async data => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const concat = (a, b) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };

/** WebAuthn ECDSA signatures are DER encoded; WebCrypto wants raw r||s. */
function derToRaw(der) {
  let i = 2; if (der[1] & 0x80) i += der[1] & 0x7f;
  const part = () => {
    if (der[i++] !== 0x02) throw new Error('bad signature');
    let len = der[i++], v = der.slice(i, i + len); i += len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    const out = new Uint8Array(32); out.set(v, 32 - v.length); return out;
  };
  return concat(part(), part());
}
async function verifySig(alg, spki, data, sig) {
  if (+alg === -7) {
    const key = await crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, derToRaw(sig), data);
  }
  if (+alg === -257) {
    const key = await crypto.subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, data);
  }
  throw new Error('Unsupported key type');
}

const Pass = {
  ME_KEY: 'edutrack.me',
  VALID_MS: 180000,
  b64u: B,

  // ---------- student phone identity ----------
  me() { try { return JSON.parse(localStorage.getItem(this.ME_KEY)); } catch { return null; } },
  saveMe(m) { localStorage.setItem(this.ME_KEY, JSON.stringify(m)); },
  forget() { localStorage.removeItem(this.ME_KEY); },
  supported() { return !!(window.PublicKeyCredential && window.isSecureContext && crypto.subtle); },

  // ---------- linking (teacher → phone → teacher) ----------
  /**
   * Slow hash of the 6-digit confirmation code. The link only carries this hash, so the phone can CHECK a
   * code the teacher shows after scanning, but cannot work it out (≈1M codes × 150k rounds = days of guessing).
   */
  async confirmHash(code, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(String(code)), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('EduTrack-link|' + salt), iterations: 150000 }, base, 128);
    return B.enc(bits);
  },
  async checkConfirm(me, code) { return /^\d{6}$/.test(code) && (await this.confirmHash(code, me.s + '|' + me.t)) === me.h; },
  /** Teacher device: one-time link (valid 15 min) for the student's phone to open. */
  async pairLink(student, settings, classes) {
    const t = Math.random().toString(36).slice(2, 10);
    const k = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    student.pair = { t, k, exp: Date.now() + 15 * 60000 };
    const h = await this.confirmHash(k, student.id + '|' + t);
    const d = { v: 1, i: settings.instId, in: settings.instName, ty: settings.instType, s: student.id, n: student.name, r: student.roll, c: classes.map(c => [c.id, c.name]), t, h };
    return location.origin + location.pathname + '#/pair?d=' + B.enc(enc.encode(JSON.stringify(d)));
  },
  parsePair(d) {
    const o = JSON.parse(dec.decode(B.dec(d)));
    if (o.v !== 1 || !o.s || !o.t || !o.i || !o.h) throw new Error('This link is damaged or from an old version');
    return o;
  },
  /** Student phone: create the fingerprint-protected key. */
  async createKey(p) {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: p.in || 'EduTrack' },
      user: { id: enc.encode(p.s), name: `${p.r} · ${p.in}`, displayName: p.n },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      attestation: 'none', timeout: 60000,
    } });
    const pk = cred.response.getPublicKey && cred.response.getPublicKey();
    if (!pk) throw new Error('This browser is too old for secure check-in. Please update Chrome or Safari.');
    return { cred: B.enc(cred.rawId), pk: B.enc(pk), alg: cred.response.getPublicKeyAlgorithm() };
  },
  /** Student phone → teacher: QR text carrying the public key. */
  linkCode(me) { return ['ETL1', me.s, me.t, me.cred, me.alg, me.pk].join('.'); },
  /** Teacher device: store the phone's public key on the student. */
  async acceptLink(text, db) {
    const p = String(text).trim().split('.');
    if (p[0] !== 'ETL1' || p.length !== 6) return { ok: false, reason: 'That is not an EduTrack phone-link code' };
    const [, sid, t, cred, alg, pk] = p;
    const s = db.students.find(x => x.id === sid);
    if (!s) return { ok: false, reason: 'Unknown student' };
    if (!s.pair || s.pair.t !== t) return { ok: false, reason: `This code is not from ${s.name}'s current link. Show a new link QR.` };
    if (Date.now() > s.pair.exp) return { ok: false, reason: 'The link expired — show a new link QR' };
    try { await crypto.subtle.importKey('spki', B.dec(pk), +alg === -7 ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']); }
    catch { return { ok: false, reason: 'The phone sent an invalid key' }; }
    s.key = { cred, alg: +alg, pk, at: Date.now() };
    const confirm = s.pair.k;
    delete s.pair;
    return { ok: true, student: s, confirm };
  },

  // ---------- daily check-in ----------
  challenge(inst, sid, cid, code) { return sha(`EduTrack|${inst}|${sid}|${cid}|${code}`); },
  /** Student phone: fingerprint-sign a pass for this class + live code. */
  async makePass(me, cid, code) {
    const a = await navigator.credentials.get({ publicKey: {
      challenge: await this.challenge(me.i, me.s, cid, code),
      allowCredentials: [{ type: 'public-key', id: B.dec(me.cred), transports: ['internal', 'hybrid'] }],
      userVerification: 'required', timeout: 60000,
    } });
    return ['ETP1', me.s, cid, code, B.enc(a.response.authenticatorData), B.enc(a.response.clientDataJSON), B.enc(a.response.signature)].join('.');
  },
  /** Teacher device: check a scanned pass. checkCode(cid, code) must return true for a live code. */
  async verifyPass(text, db, classId, checkCode) {
    const p = String(text).trim().split('.');
    if (p[0] !== 'ETP1' || p.length !== 7) return { ok: false, reason: 'Not an EduTrack check-in pass' };
    const [, sid, cid, code, adB, cjB, sgB] = p;
    const s = db.students.find(x => x.id === sid);
    if (!s) return { ok: false, reason: 'Unknown student — not from this school' };
    if (!s.key) return { ok: false, reason: `${s.name}'s phone is not linked yet`, student: s };
    if (cid !== classId) return { ok: false, reason: 'This pass is for a different class', student: s };
    const live = checkCode(cid, code);
    if (live !== true) return { ok: false, reason: live, student: s };
    try {
      const ad = B.dec(adB), cjBytes = B.dec(cjB), sig = B.dec(sgB), cj = JSON.parse(dec.decode(cjBytes));
      if (cj.type !== 'webauthn.get') throw 'type';
      if (cj.origin !== location.origin) return { ok: false, reason: 'Pass was made on a different website', student: s };
      if (cj.challenge !== B.enc(await this.challenge(db.settings.instId, sid, cid, code))) return { ok: false, reason: 'Pass was altered', student: s };
      if (!same(ad.slice(0, 32), await sha(location.hostname))) return { ok: false, reason: 'Pass was made for a different website', student: s };
      if (!(ad[32] & 0x01) || !(ad[32] & 0x04)) return { ok: false, reason: 'Fingerprint / Face ID was not used', student: s };
      const ok = await verifySig(s.key.alg, B.dec(s.key.pk), concat(ad, await sha(cjBytes)), sig);
      if (!ok) return { ok: false, reason: `Signature does not match ${s.name}'s linked phone`, student: s };
      return { ok: true, student: s, code };
    } catch (e) {
      return { ok: false, reason: 'Damaged or fake pass', student: s };
    }
  },
};
window.Pass = Pass;
})();
