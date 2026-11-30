'use strict';
const express = require('express');
const { get, run, insert, tx } = require('../db');
const A = require('../auth');
const { seedRestaurantDefaults } = require('../seed');

const router = express.Router();
const SESSION_TTL = 60 * 60 * 12;

function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'restaurant';
}
function uniqueSlug(name) {
  const base = slugify(name);
  let slug = base, i = 1;
  while (get('SELECT id FROM restaurants WHERE slug = ?', slug)) slug = `${base}-${++i}`;
  return slug;
}

function startSession(res, user, extra = {}) {
  const token = A.sign({ kind: 'app', uid: user.id, tv: user.token_version, ...extra }, SESSION_TTL);
  A.setCookie(res, 'rt', token, SESSION_TTL);
  run("UPDATE users SET last_login = datetime('now') WHERE id = ?", user.id);
}

function publicUser(u, r) {
  return {
    id: u.id, name: u.name, email: u.email, role: u.role, impersonatedBy: u.impersonatedBy || null,
    permissions: A.PERMISSIONS[u.role],
    restaurant: r && {
      id: r.id, name: r.name, slug: r.slug, currency: r.currency, tax_rate: r.tax_rate, service_rate: r.service_rate,
      plan: r.plan, planLabel: A.PLANS[r.plan]?.label || r.plan, expires_at: r.expires_at, status: r.status,
      address: r.address, phone: r.phone, email: r.email, settings: r.settings,
    },
  };
}

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) throw new A.HttpError(400, 'Email and password are required');
  const key = `login:${req.ip}:${String(email).toLowerCase()}`;
  A.rateLimit(key);
  const u = get('SELECT * FROM users WHERE email = ?', String(email).trim());
  if (!u || !A.verifyPassword(password, u.password_hash)) throw new A.HttpError(401, 'Invalid email or password');
  if (u.role === 'superadmin') throw new A.HttpError(403, 'Platform admins sign in at /admin');
  if (!u.active) throw new A.HttpError(403, 'Your account is disabled. Ask your manager.');
  const r = get('SELECT * FROM restaurants WHERE id = ?', u.restaurant_id);
  const access = A.restaurantAccess(r);
  if (!access.ok) throw new A.HttpError(402, access.reason);
  A.clearRate(key);
  startSession(res, u);
  req.user = u; req.rid = r.id;
  A.audit(req, 'auth.login', `${u.email} signed in`);
  res.json({ ok: true });
});

// Quick PIN login for staff on a shared terminal: restaurant code + 4-6 digit PIN
router.post('/pin-login', (req, res) => {
  const { code, pin } = req.body || {};
  if (!code || !pin) throw new A.HttpError(400, 'Restaurant code and PIN are required');
  const key = `pin:${req.ip}:${code}`;
  A.rateLimit(key, 10);
  const r = get('SELECT * FROM restaurants WHERE slug = ?', String(code).trim().toLowerCase());
  if (!r) throw new A.HttpError(401, 'Invalid code or PIN');
  const access = A.restaurantAccess(r);
  if (!access.ok) throw new A.HttpError(402, access.reason);
  const candidates = get('SELECT COUNT(*) AS n FROM users WHERE restaurant_id = ? AND pin IS NOT NULL AND active = 1', r.id).n;
  if (!candidates) throw new A.HttpError(401, 'Invalid code or PIN');
  const users = require('../db').all('SELECT * FROM users WHERE restaurant_id = ? AND pin IS NOT NULL AND active = 1', r.id);
  const matches = users.filter((x) => A.verifyPassword(String(pin), x.pin));
  if (!matches.length) throw new A.HttpError(401, 'Invalid code or PIN');
  // Safety net for databases created before duplicate PINs were blocked: refuse an
  // ambiguous PIN rather than silently signing in as whichever row comes first.
  if (matches.length > 1) throw new A.HttpError(409, 'This PIN is shared by more than one team member. Ask a manager to give each person a unique PIN, then try again.');
  const u = matches[0];
  A.clearRate(key);
  startSession(res, u);
  req.user = u; req.rid = r.id;
  A.audit(req, 'auth.pin_login', `${u.name} signed in with PIN`);
  res.json({ ok: true });
});

router.post('/signup', (req, res) => {
  if (process.env.ALLOW_SIGNUP === 'false') throw new A.HttpError(403, 'Self sign-up is disabled. Contact the administrator.');
  const { restaurant, name, email, password, phone, currency } = req.body || {};
  A.rateLimit(`signup:${req.ip}`, 5, 60 * 60 * 1000);
  if (!restaurant || !name || !email || !password) throw new A.HttpError(400, 'All fields are required');
  if (String(password).length < 8) throw new A.HttpError(400, 'Password must be at least 8 characters');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new A.HttpError(400, 'Invalid email address');
  if (get('SELECT id FROM users WHERE email = ?', email)) throw new A.HttpError(409, 'An account with this email already exists');
  const user = tx(() => {
    const rid = insert('restaurants', {
      name: String(restaurant).slice(0, 80), slug: uniqueSlug(restaurant), email, phone: phone || null,
      currency: /^[A-Z]{3}$/.test(currency || '') ? currency : 'USD',
      plan: 'trial', expires_at: new Date(Date.now() + A.PLANS.trial.days * 864e5).toISOString().slice(0, 19).replace('T', ' '),
      settings: JSON.stringify({ receipt_footer: 'Thank you for dining with us!', loyalty_rate: 1, point_value: 0.1, delivery_fee: 3 }),
    });
    const uid = insert('users', { restaurant_id: rid, name, email: email.trim(), password_hash: A.hashPassword(password), role: 'owner', phone });
    seedRestaurantDefaults(rid);
    return get('SELECT * FROM users WHERE id = ?', uid);
  });
  startSession(res, user);
  req.user = user; req.rid = user.restaurant_id;
  A.audit(req, 'auth.signup', `Restaurant "${restaurant}" created on free trial`);
  res.json({ ok: true });
});

router.post('/logout', (req, res) => { A.revokeToken(A.parseCookies(req).rt); A.clearCookie(res, 'rt'); res.json({ ok: true }); });

router.get('/me', A.requireAuth, (req, res) => res.json(publicUser(req.user, req.restaurant)));

router.post('/change-password', A.requireAuth, (req, res) => {
  const { current, next } = req.body || {};
  const u = get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!A.verifyPassword(current, u.password_hash)) throw new A.HttpError(400, 'Current password is incorrect');
  if (!next || String(next).length < 8) throw new A.HttpError(400, 'New password must be at least 8 characters');
  run('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', A.hashPassword(next), u.id);
  startSession(res, get('SELECT * FROM users WHERE id = ?', u.id));
  A.audit(req, 'auth.password_changed', 'Password changed');
  res.json({ ok: true });
});

router.post('/set-pin', A.requireAuth, (req, res) => {
  const { pin } = req.body || {};
  if (!/^\d{4,6}$/.test(String(pin || ''))) throw new A.HttpError(400, 'PIN must be 4–6 digits');
  if (A.pinInUse(req.rid, pin, req.user.id)) throw new A.HttpError(409, 'That PIN is already used by another team member. Please choose a different one.');
  run('UPDATE users SET pin = ? WHERE id = ?', A.hashPassword(String(pin)), req.user.id);
  res.json({ ok: true });
});

module.exports = { router, publicUser, startSession, uniqueSlug };
