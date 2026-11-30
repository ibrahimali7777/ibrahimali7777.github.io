'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { get, run, insert, all, DATA_DIR } = require('./db');

// ---- secret ---------------------------------------------------------------
function loadSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const file = path.join(DATA_DIR, 'secret.key');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const s = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(file, s, { mode: 0o600 });
  return s;
}
const SECRET = loadSecret();

// ---- passwords (scrypt) ---------------------------------------------------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
function verifyPassword(pw, stored) {
  try {
    const [algo, saltHex, hashHex] = String(stored).split('$');
    if (algo !== 'scrypt') return false;
    const hash = crypto.scryptSync(String(pw), Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(hashHex, 'hex');
    return expected.length === hash.length && crypto.timingSafeEqual(expected, hash);
  } catch { return false; }
}

// ---- signed tokens (JWT-compatible HS256) ---------------------------------
const b64url = (buf) => Buffer.from(buf).toString('base64url');
function sign(payload, ttlSeconds = 60 * 60 * 12) {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ ...payload, jti: crypto.randomBytes(12).toString('base64url'), iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + ttlSeconds }));
  const sig = crypto.createHmac('sha256', SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}
function verify(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const sig = crypto.createHmac('sha256', SECRET).update(`${parts[0]}.${parts[1]}`).digest();
  const given = Buffer.from(parts[2], 'base64url');
  if (given.length !== sig.length || !crypto.timingSafeEqual(given, sig)) return null;
  try {
    const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    if (p.exp && p.exp < Date.now() / 1000) return null;
    return p;
  } catch { return null; }
}

// ---- cookies --------------------------------------------------------------
function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((c) => {
    const i = c.indexOf('=');
    if (i > 0) out[c.slice(0, i).trim()] = decodeURIComponent(c.slice(i + 1).trim());
  });
  return out;
}
function setCookie(res, name, value, maxAgeSec) {
  const secure = process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';
  res.append('Set-Cookie', `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`);
}
/** Sign-out: the token in this cookie stops working on the server, not just in this browser. */
function revokeToken(token) {
  const p = verify(token);
  if (!p || !p.jti) return;
  const now = Math.floor(Date.now() / 1000);
  run('DELETE FROM revoked_tokens WHERE exp < ?', now);
  run('INSERT OR IGNORE INTO revoked_tokens (jti, exp) VALUES (?, ?)', String(p.jti), p.exp || now + 86400);
}
const clearCookie = (res, name) => res.append('Set-Cookie', `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);

// ---- plans & roles --------------------------------------------------------
const PLANS = {
  trial:      { label: 'Free Trial',          price: 0,   maxStaff: 10,   days: 14 },
  free:       { label: 'Complimentary (Free)', price: 0,   maxStaff: null, days: null },
  starter:    { label: 'Starter',             price: 29,  maxStaff: 10,   days: 30 },
  pro:        { label: 'Professional',        price: 79,  maxStaff: 50,   days: 30 },
  enterprise: { label: 'Enterprise',          price: 199, maxStaff: null, days: 30 },
};

const ROLES = ['owner', 'manager', 'cashier', 'waiter', 'chef'];
// which modules each role may use
const PERMISSIONS = {
  owner:   ['*'],
  manager: ['dashboard', 'pos', 'orders', 'tables', 'kitchen', 'menu', 'inventory', 'reservations', 'customers', 'staff', 'coupons', 'expenses', 'reports', 'feedback', 'discount', 'void', 'audit', 'settings.view'],
  cashier: ['dashboard', 'pos', 'orders', 'tables', 'reservations', 'customers', 'discount', 'expenses'],
  waiter:  ['pos', 'orders', 'tables', 'reservations', 'customers', 'kitchen'],
  chef:    ['kitchen', 'inventory', 'menu.view'],
};
function can(role, perm) {
  const p = PERMISSIONS[role] || [];
  if (p.includes('*')) return true;
  if (p.includes(perm)) return true;
  // "menu.view" style: a base permission grants its .view variant
  if (perm.endsWith('.view') && p.includes(perm.slice(0, -5))) return true;
  return false;
}

function restaurantAccess(r) {
  if (!r) return { ok: false, reason: 'Restaurant not found' };
  if (r.status === 'suspended') return { ok: false, reason: 'This restaurant account has been suspended. Please contact support.' };
  if (r.expires_at && new Date(r.expires_at.replace(' ', 'T') + 'Z') < new Date())
    return { ok: false, expired: true, reason: `Your ${PLANS[r.plan]?.label || r.plan} plan expired on ${r.expires_at.slice(0, 10)}. Please contact the administrator to renew.` };
  return { ok: true };
}

// ---- middleware -----------------------------------------------------------
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function loadUserFromToken(token, kind) {
  const p = verify(token);
  if (!p || p.kind !== kind) return null;
  if (p.jti && get('SELECT 1 AS x FROM revoked_tokens WHERE jti = ?', String(p.jti))) return null;
  const user = get('SELECT id, restaurant_id, name, email, role, active, token_version FROM users WHERE id = ?', p.uid);
  if (!user || !user.active || user.token_version !== p.tv) return null;
  return { user, payload: p };
}

/** Restaurant app session (cookie "rt") */
function requireAuth(req, res, next) {
  const s = loadUserFromToken(parseCookies(req).rt, 'app');
  if (!s || !s.user.restaurant_id) return next(new HttpError(401, 'Please sign in'));
  const r = get('SELECT * FROM restaurants WHERE id = ?', s.user.restaurant_id);
  const access = restaurantAccess(r);
  if (!access.ok) return next(new HttpError(402, access.reason));
  r.settings = JSON.parse(r.settings || '{}');
  req.user = s.user;
  req.user.impersonatedBy = s.payload.imp || null;
  req.restaurant = r;
  req.rid = r.id;
  next();
}

/** Platform super-admin session (cookie "pt") */
function requireSuper(req, res, next) {
  const s = loadUserFromToken(parseCookies(req).pt, 'platform');
  if (!s || s.user.role !== 'superadmin') return next(new HttpError(401, 'Admin sign-in required'));
  req.user = s.user;
  next();
}

const requirePerm = (perm) => (req, res, next) =>
  can(req.user.role, perm) ? next() : next(new HttpError(403, 'You do not have permission for this action'));

// ---- login rate limiting --------------------------------------------------
const attempts = new Map();
function rateLimit(key, max = 8, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const a = (attempts.get(key) || []).filter((t) => now - t < windowMs);
  if (a.length >= max) throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.');
  a.push(now);
  attempts.set(key, a);
}
const clearRate = (key) => attempts.delete(key);

function audit(req, action, details, rid) {
  try {
    insert('audit_log', {
      restaurant_id: rid !== undefined ? rid : req.rid || null,
      user_id: req.user?.id || null,
      user_name: req.user ? req.user.name + (req.user.impersonatedBy ? ' (via admin)' : '') : null,
      action,
      details: typeof details === 'string' ? details : JSON.stringify(details || {}),
      ip: req.ip,
    });
  } catch (e) { console.error('audit failed', e.message); }
}

function bumpTokenVersion(userId) { run('UPDATE users SET token_version = token_version + 1 WHERE id = ?', userId); }

/**
 * PINs are hashed with a per-row salt, so the same PIN hashes differently and a
 * DB uniqueness constraint can't catch a clash. We check by verifying the new
 * PIN against every other staff member's stored PIN in the restaurant.
 * Duplicate PINs are dangerous: PIN login returns the first matching row, so a
 * clash lets one person sign in as another (including as a higher role).
 */
function pinInUse(rid, pin, exceptId = 0) {
  return all('SELECT id, pin FROM users WHERE restaurant_id = ? AND pin IS NOT NULL AND id != ?', rid, exceptId)
    .some((u) => verifyPassword(String(pin), u.pin));
}

module.exports = {
  hashPassword, verifyPassword, sign, verify, revokeToken, parseCookies, setCookie, clearCookie,
  PLANS, ROLES, PERMISSIONS, can, restaurantAccess, HttpError,
  requireAuth, requireSuper, requirePerm, rateLimit, clearRate, audit, bumpTokenVersion, pinInUse,
};
