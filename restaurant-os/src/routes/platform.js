'use strict';
// Platform super-admin console API: manage restaurants (tenants), grant free access, plans, impersonation, admins.
const express = require('express');
const { all, get, run, insert, update, tx } = require('../db');
const A = require('../auth');
const { HttpError } = A;
const { seedRestaurantDefaults } = require('../seed');
const { uniqueSlug, startSession } = require('./auth');

const router = express.Router();
const TTL = 60 * 60 * 8;

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const key = `plogin:${req.ip}`;
  A.rateLimit(key, 6);
  const u = get("SELECT * FROM users WHERE email = ? AND role = 'superadmin'", String(email || '').trim());
  if (!u || !A.verifyPassword(password, u.password_hash) || !u.active) throw new HttpError(401, 'Invalid admin credentials');
  A.clearRate(key);
  A.setCookie(res, 'pt', A.sign({ kind: 'platform', uid: u.id, tv: u.token_version }, TTL), TTL);
  run("UPDATE users SET last_login = datetime('now') WHERE id = ?", u.id);
  req.user = u;
  A.audit(req, 'platform.login', `${u.email} signed in to admin console`, null);
  res.json({ ok: true });
});
router.post('/logout', (req, res) => { A.revokeToken(A.parseCookies(req).pt); A.clearCookie(res, 'pt'); res.json({ ok: true }); });

router.use(A.requireSuper);
router.get('/me', (req, res) => res.json({ id: req.user.id, name: req.user.name, email: req.user.email }));
router.get('/plans', (req, res) => res.json(A.PLANS));

const toSql = (d) => d.toISOString().slice(0, 19).replace('T', ' ');

router.get('/stats', (req, res) => {
  const rs = all('SELECT plan, status, expires_at FROM restaurants');
  const now = new Date();
  const isLive = (r) => r.status === 'active' && (!r.expires_at || new Date(r.expires_at.replace(' ', 'T') + 'Z') > now);
  const mrr = rs.filter(isLive).reduce((s, r) => s + (A.PLANS[r.plan]?.price || 0), 0);
  const byPlan = {};
  rs.forEach((r) => { byPlan[r.plan] = (byPlan[r.plan] || 0) + 1; });
  res.json({
    restaurants: rs.length,
    active: rs.filter(isLive).length,
    suspended: rs.filter((r) => r.status === 'suspended').length,
    expired: rs.filter((r) => r.status === 'active' && !isLive(r)).length,
    free: rs.filter((r) => r.plan === 'free').length,
    trial: rs.filter((r) => r.plan === 'trial').length,
    mrr, byPlan,
    users: get("SELECT COUNT(*) AS n FROM users WHERE role != 'superadmin'").n,
    orders30: get("SELECT COUNT(*) AS n FROM orders WHERE created_at >= datetime('now','-30 days')").n,
    gmv30: get("SELECT ROUND(COALESCE(SUM(total),0),2) AS v FROM orders WHERE status='completed' AND created_at >= datetime('now','-30 days')").v,
    signups: all("SELECT date(created_at) AS day, COUNT(*) AS n FROM restaurants WHERE created_at >= datetime('now','-30 days') GROUP BY day ORDER BY day"),
    expiringSoon: all("SELECT id, name, plan, expires_at FROM restaurants WHERE expires_at IS NOT NULL AND expires_at BETWEEN datetime('now') AND datetime('now','+7 days') ORDER BY expires_at"),
  });
});

router.get('/restaurants', (req, res) => {
  res.json(all(`SELECT r.id, r.name, r.slug, r.email, r.phone, r.plan, r.status, r.expires_at, r.max_staff, r.admin_notes, r.created_at, r.currency,
      (SELECT name FROM users u WHERE u.restaurant_id = r.id AND u.role = 'owner' ORDER BY id LIMIT 1) AS owner_name,
      (SELECT email FROM users u WHERE u.restaurant_id = r.id AND u.role = 'owner' ORDER BY id LIMIT 1) AS owner_email,
      (SELECT COUNT(*) FROM users u WHERE u.restaurant_id = r.id) AS staff,
      (SELECT COUNT(*) FROM orders o WHERE o.restaurant_id = r.id AND o.created_at >= datetime('now','-30 days')) AS orders30,
      (SELECT ROUND(COALESCE(SUM(total),0),2) FROM orders o WHERE o.restaurant_id = r.id AND o.status='completed' AND o.created_at >= datetime('now','-30 days')) AS revenue30,
      (SELECT MAX(last_login) FROM users u WHERE u.restaurant_id = r.id) AS last_active,
      (SELECT name FROM users g WHERE g.id = r.granted_by) AS granted_by_name
    FROM restaurants r ORDER BY r.id DESC`));
});

function computeExpiry(plan, duration) {
  // duration: number of days, or 'lifetime'/null
  if (duration === 'lifetime' || duration === null || duration === '' || duration === undefined) {
    if (duration === undefined && A.PLANS[plan]?.days) return toSql(new Date(Date.now() + A.PLANS[plan].days * 864e5));
    return null;
  }
  const days = parseInt(duration, 10);
  if (!(days > 0)) throw new HttpError(400, 'Invalid duration');
  return toSql(new Date(Date.now() + days * 864e5));
}

/** Create a restaurant + owner account. Used to give someone access (e.g. free). */
router.post('/restaurants', (req, res) => {
  const { name, owner_name, owner_email, password, plan = 'free', duration, phone, currency, seed_menu = true, notes, max_staff } = req.body || {};
  if (!name || !owner_name || !owner_email || !password) throw new HttpError(400, 'Restaurant name, owner name, email and password are required');
  if (!A.PLANS[plan]) throw new HttpError(400, 'Invalid plan');
  if (String(password).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  if (get('SELECT id FROM users WHERE email = ?', owner_email)) throw new HttpError(409, 'A user with this email already exists');
  const rid = tx(() => {
    const id = insert('restaurants', {
      name, slug: uniqueSlug(name), email: owner_email, phone: phone || null, currency: /^[A-Z]{3}$/.test(currency || '') ? currency : 'USD',
      plan, status: 'active', expires_at: computeExpiry(plan, duration), granted_by: req.user.id, admin_notes: notes || null,
      max_staff: max_staff ? parseInt(max_staff, 10) : null,
      settings: JSON.stringify({ receipt_footer: 'Thank you for dining with us!', loyalty_rate: 1, point_value: 0.1, delivery_fee: 3, accept_qr_orders: true, accept_online_reservations: true }),
    });
    insert('users', { restaurant_id: id, name: owner_name, email: owner_email.trim(), password_hash: A.hashPassword(password), role: 'owner' });
    seedRestaurantDefaults(id, { full: !!seed_menu });
    return id;
  });
  A.audit(req, 'platform.restaurant_create', `Created "${name}" on ${A.PLANS[plan].label} for ${owner_email}`, null);
  res.json(get('SELECT * FROM restaurants WHERE id = ?', rid));
});

/** Change plan / grant free access / extend / set limits. */
router.put('/restaurants/:id', (req, res) => {
  const r = get('SELECT * FROM restaurants WHERE id = ?', req.params.id);
  if (!r) throw new HttpError(404, 'Not found');
  const data = {};
  if (req.body.name) data.name = String(req.body.name).slice(0, 80);
  if (req.body.plan) { if (!A.PLANS[req.body.plan]) throw new HttpError(400, 'Invalid plan'); data.plan = req.body.plan; data.granted_by = req.user.id; }
  if ('duration' in req.body) data.expires_at = computeExpiry(data.plan || r.plan, req.body.duration);
  if ('expires_at' in req.body) data.expires_at = req.body.expires_at ? toSql(new Date(req.body.expires_at)) : null;
  if ('max_staff' in req.body) data.max_staff = req.body.max_staff ? parseInt(req.body.max_staff, 10) : null;
  if ('admin_notes' in req.body) data.admin_notes = req.body.admin_notes;
  if (req.body.status) { if (!['active', 'suspended'].includes(req.body.status)) throw new HttpError(400, 'Invalid status'); data.status = req.body.status; }
  update('restaurants', r.id, data);
  A.audit(req, 'platform.restaurant_update', `"${r.name}": ${JSON.stringify({ ...data, granted_by: undefined })}`, null);
  A.audit(req, 'platform.change', `Platform admin changed account: ${Object.keys(data).filter((k) => k !== 'granted_by').join(', ')}`, r.id);
  res.json(get('SELECT * FROM restaurants WHERE id = ?', r.id));
});

router.post('/restaurants/:id/extend', (req, res) => {
  const r = get('SELECT * FROM restaurants WHERE id = ?', req.params.id);
  if (!r) throw new HttpError(404, 'Not found');
  const days = parseInt(req.body.days, 10);
  if (!(days > 0)) throw new HttpError(400, 'Invalid days');
  const base = r.expires_at && new Date(r.expires_at.replace(' ', 'T') + 'Z') > new Date() ? new Date(r.expires_at.replace(' ', 'T') + 'Z') : new Date();
  const exp = toSql(new Date(base.getTime() + days * 864e5));
  run('UPDATE restaurants SET expires_at = ? WHERE id = ?', exp, r.id);
  A.audit(req, 'platform.extend', `"${r.name}" extended by ${days} days → ${exp}`, null);
  res.json({ expires_at: exp });
});

router.post('/restaurants/:id/reset-password', (req, res) => {
  const r = get('SELECT * FROM restaurants WHERE id = ?', req.params.id);
  if (!r) throw new HttpError(404, 'Not found');
  const owner = get("SELECT * FROM users WHERE restaurant_id = ? AND role = 'owner' ORDER BY id LIMIT 1", r.id);
  if (!owner) throw new HttpError(404, 'No owner account');
  const pw = req.body.password || Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 6).toUpperCase() + '!';
  if (String(pw).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  run('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', A.hashPassword(pw), owner.id);
  A.audit(req, 'platform.reset_password', `Reset owner password for "${r.name}" (${owner.email})`, null);
  res.json({ email: owner.email, password: pw });
});

/** Sign in to a restaurant as its owner, for support. Logged on both sides. */
router.post('/restaurants/:id/impersonate', (req, res) => {
  const r = get('SELECT * FROM restaurants WHERE id = ?', req.params.id);
  if (!r) throw new HttpError(404, 'Not found');
  const owner = get("SELECT * FROM users WHERE restaurant_id = ? AND role = 'owner' AND active = 1 ORDER BY id LIMIT 1", r.id);
  if (!owner) throw new HttpError(404, 'No active owner account');
  const access = A.restaurantAccess(r);
  if (!access.ok) throw new HttpError(400, `Cannot open: ${access.reason}`);
  startSession(res, owner, { imp: req.user.id });
  A.audit(req, 'platform.impersonate', `Opened "${r.name}" as ${owner.email}`, null);
  A.audit(req, 'platform.support_access', `Platform admin ${req.user.name} opened this account for support`, r.id);
  res.json({ ok: true });
});

router.delete('/restaurants/:id', (req, res) => {
  const r = get('SELECT * FROM restaurants WHERE id = ?', req.params.id);
  if (!r) throw new HttpError(404, 'Not found');
  if (req.body?.confirm !== r.slug) throw new HttpError(400, `Type the restaurant code "${r.slug}" to confirm`);
  run('DELETE FROM restaurants WHERE id = ?', r.id);
  A.audit(req, 'platform.restaurant_delete', `Deleted "${r.name}" (${r.slug})`, null);
  res.json({ ok: true });
});

// ---- platform admins
router.get('/admins', (req, res) => res.json(all("SELECT id, name, email, active, last_login, created_at FROM users WHERE role = 'superadmin' ORDER BY id")));
router.post('/admins', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password || String(password).length < 8) throw new HttpError(400, 'Name, email and an 8+ character password are required');
  if (get('SELECT id FROM users WHERE email = ?', email)) throw new HttpError(409, 'Email already in use');
  const id = insert('users', { name, email: email.trim(), password_hash: A.hashPassword(password), role: 'superadmin' });
  A.audit(req, 'platform.admin_create', `Added platform admin ${email}`, null);
  res.json({ id });
});
router.put('/admins/:id', (req, res) => {
  const u = get("SELECT * FROM users WHERE id = ? AND role = 'superadmin'", req.params.id);
  if (!u) throw new HttpError(404, 'Not found');
  const data = {};
  if (req.body.name) data.name = req.body.name;
  if ('active' in req.body) {
    if (u.id === req.user.id) throw new HttpError(400, 'You cannot deactivate yourself');
    data.active = req.body.active ? 1 : 0; data.token_version = u.token_version + 1;
  }
  if (req.body.password) {
    if (String(req.body.password).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
    data.password_hash = A.hashPassword(req.body.password); data.token_version = u.token_version + 1;
  }
  update('users', u.id, data);
  if (u.id === req.user.id && data.token_version) A.setCookie(res, 'pt', A.sign({ kind: 'platform', uid: u.id, tv: data.token_version }, TTL), TTL);
  A.audit(req, 'platform.admin_update', `Updated platform admin ${u.email}`, null);
  res.json({ ok: true });
});
router.delete('/admins/:id', (req, res) => {
  if (Number(req.params.id) === req.user.id) throw new HttpError(400, 'You cannot delete yourself');
  if (get("SELECT COUNT(*) AS n FROM users WHERE role = 'superadmin'").n <= 1) throw new HttpError(400, 'At least one admin must remain');
  run("DELETE FROM users WHERE id = ? AND role = 'superadmin'", req.params.id);
  res.json({ ok: true });
});
router.get('/audit', (req, res) => res.json(all(`SELECT a.*, r.name AS restaurant_name FROM audit_log a LEFT JOIN restaurants r ON r.id = a.restaurant_id
  WHERE a.restaurant_id IS NULL OR a.action LIKE 'auth.signup%' ORDER BY a.id DESC LIMIT 300`)));

module.exports = router;
