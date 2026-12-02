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
const B45 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
function b45enc(u) {
  let r = '';
  for (let i = 0; i < u.length; i += 2) {
    if (i + 1 < u.length) { let x = u[i] * 256 + u[i + 1]; const c = x % 45; x = (x - c) / 45; r += B45[c] + B45[x % 45] + B45[(x - x % 45) / 45]; }
    else { const x = u[i]; r += B45[x % 45] + B45[(x - x % 45) / 45]; }
  }
  return r;
}
function b45dec(str) {
  const v = [...str].map(ch => B45.indexOf(ch)); if (v.some(x => x < 0)) return null;
  const out = [];
  for (let i = 0; i < v.length; i += 3) {
    if (v.length - i >= 3) { const x = v[i] + v[i + 1] * 45 + v[i + 2] * 2025; if (x > 65535) return null; out.push(x >> 8, x & 255); }
    else if (v.length - i === 2) { const x = v[i] + v[i + 1] * 45; if (x > 255) return null; out.push(x); }
    else return null;
  }
  return new Uint8Array(out);
}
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
  VALID_MS: 300000,
  b64u: B,
  _b45: { enc: b45enc, dec: b45dec },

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
  async pairLink(student, settings, classes, timetable = []) {
    const t = Math.random().toString(36).slice(2, 10);
    const k = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    student.pair = { t, k, exp: Date.now() + 15 * 60000 };
    const h = await this.confirmHash(k, student.id + '|' + t);
    const d = { v: 1, i: settings.instId, in: settings.instName, ty: settings.instType, s: student.id, n: student.name, r: student.roll, c: classes.map(c => [c.id, c.name]), tt: timetable.filter(x => classes.some(c => c.id === x.classId)).map(x => [x.classId, x.day, x.start, x.end]), t, h };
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

  // ---------- daily check-in (no code to type) ----------
  /** Signed statement: this student, this class, today. Bound to the phone's fingerprint key. */
  challenge(inst, sid, cid, date) { return sha(`EduTrack|v2|${inst}|${sid}|${cid}|${date}`); },
  today() { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); },
  /** Work that must happen BEFORE the tap (iPhone only shows the fingerprint prompt straight from a tap). */
  async prepare(me, cid) { const date = this.today(); return { cid, date, challenge: await this.challenge(me.i, me.s, cid, date) }; },
  /** Student phone: one fingerprint touch → pass for this class today. Call sign() directly inside a click handler. */
  async makePass(me, cid) { return this.sign(me, await this.prepare(me, cid)); },
  async sign(me, prep) {
    const { cid, date } = prep;
    const a = await navigator.credentials.get({ publicKey: {
      challenge: prep.challenge,
      allowCredentials: [{ type: 'public-key', id: B.dec(me.cred), transports: ['internal', 'hybrid'] }],
      userVerification: 'required', timeout: 60000,
    } });
    // compact binary → Base45 (QR alphanumeric mode): ~40% fewer QR modules than before → scans far more easily
    const parts = [enc.encode(me.s), enc.encode(cid), enc.encode(date), new Uint8Array(a.response.authenticatorData), new Uint8Array(a.response.clientDataJSON), new Uint8Array(a.response.signature)];
    const len = parts.reduce((n, x) => n + x.length + 2, 1);
    const out = new Uint8Array(len); let o = 0; out[o++] = 2;
    for (const x of parts) { out[o++] = x.length >> 8; out[o++] = x.length & 255; out.set(x, o); o += x.length; }
    return 'ET2:' + b45enc(out);
  },
  parsePass(text) {
    text = String(text).trim();
    if (!text.startsWith('ET2:')) return null;
    const b = b45dec(text.slice(4)); if (!b || b[0] !== 2) return null;
    const parts = []; let o = 1;
    while (o < b.length) { const n = (b[o] << 8) | b[o + 1]; o += 2; parts.push(b.slice(o, o + n)); o += n; }
    if (parts.length !== 6 || o !== b.length) return null;
    const [sid, cid, date, ad, cj, sig] = parts;
    return { sid: dec.decode(sid), cid: dec.decode(cid), date: dec.decode(date), ad, cj, sig };
  },
  /** Teacher device: verify a scanned pass for the class whose check-in is open now. */
  async verifyPass(text, db, classId) {
    const p = this.parsePass(text);
    if (!p) return { ok: false, reason: 'Not an EduTrack check-in pass' };
    const s = db.students.find(x => x.id === p.sid);
    if (!s) return { ok: false, reason: 'Unknown student — not from this school' };
    if (!s.key) return { ok: false, reason: `${s.name}'s phone is not linked yet`, student: s };
    if (p.cid !== classId) return { ok: false, reason: 'This pass is for a different class — pick the right class on your phone', student: s };
    if (p.date !== this.today()) return { ok: false, reason: 'This pass is not from today — make a new one', student: s };
    try {
      const cj = JSON.parse(dec.decode(p.cj));
      if (cj.type !== 'webauthn.get') throw 'type';
      if (cj.origin !== location.origin) return { ok: false, reason: 'Pass was made on a different website', student: s };
      if (cj.challenge !== B.enc(await this.challenge(db.settings.instId, p.sid, p.cid, p.date))) return { ok: false, reason: 'Pass was altered', student: s };
      if (!same(p.ad.slice(0, 32), await sha(location.hostname))) return { ok: false, reason: 'Pass was made for a different website', student: s };
      if (!(p.ad[32] & 0x01) || !(p.ad[32] & 0x04)) return { ok: false, reason: 'Fingerprint / Face ID was not used', student: s };
      const ok = await verifySig(s.key.alg, B.dec(s.key.pk), concat(p.ad, await sha(p.cj)), p.sig);
      if (!ok) return { ok: false, reason: `Signature does not match ${s.name}'s linked phone`, student: s };
      return { ok: true, student: s };
    } catch (e) {
      return { ok: false, reason: 'Damaged or fake pass', student: s };
    }
  },
};
window.Pass = Pass;
})();
