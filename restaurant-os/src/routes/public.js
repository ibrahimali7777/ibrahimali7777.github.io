'use strict';
// Public (guest-facing) API: QR table menu & ordering, order tracking, waiter call, online reservations, feedback.
const express = require('express');
const { all, get, insert } = require('../db');
const A = require('../auth');
const { HttpError } = A;
const O = require('../orders');
const { broadcast } = require('../events');

const router = express.Router();

function restaurant(slug) {
  const r = get('SELECT * FROM restaurants WHERE slug = ?', String(slug).toLowerCase());
  if (!r || !A.restaurantAccess(r).ok) throw new HttpError(404, 'Restaurant not found');
  r.settings = JSON.parse(r.settings || '{}');
  return r;
}
function guard(req, max = 30) { A.rateLimit(`pub:${req.ip}`, max, 60 * 1000); }

router.get('/:slug', (req, res) => {
  const r = restaurant(req.params.slug);
  const categories = all('SELECT id, name, icon FROM categories WHERE restaurant_id = ? ORDER BY sort, id', r.id);
  const items = all(`SELECT id, category_id, name, description, price, image, veg, spicy, popular, prep_time, modifiers FROM menu_items
    WHERE restaurant_id = ? AND available = 1 ORDER BY sort, name`, r.id).map((m) => ({ ...m, modifiers: JSON.parse(m.modifiers || '[]') }));
  const table = req.query.table ? get('SELECT id, name FROM tables WHERE id = ? AND restaurant_id = ?', req.query.table, r.id) : null;
  res.json({
    restaurant: { name: r.name, slug: r.slug, currency: r.currency, tax_rate: r.tax_rate, service_rate: r.service_rate, address: r.address, phone: r.phone,
      tagline: r.settings.tagline || '', opening_hours: r.settings.opening_hours || '', wifi: r.settings.wifi || '', accent: r.settings.accent || '',
      accept_qr_orders: r.settings.accept_qr_orders !== false, accept_online_reservations: r.settings.accept_online_reservations !== false },
    categories, items, table,
  });
});

router.post('/:slug/order', (req, res) => {
  guard(req, 10);
  const r = restaurant(req.params.slug);
  if (r.settings.accept_qr_orders === false) throw new HttpError(403, 'Online ordering is currently disabled');
  const table = req.body.table_id ? get('SELECT * FROM tables WHERE id = ? AND restaurant_id = ?', req.body.table_id, r.id) : null;
  const items = (req.body.items || []).slice(0, 40);
  if (!items.length) throw new HttpError(400, 'Your cart is empty');
  const o = O.createOrder(r.id, {
    type: table ? 'dine_in' : 'takeaway', table_id: table?.id, source: 'qr', items,
    customer_name: String(req.body.name || '').slice(0, 60) || null, customer_phone: String(req.body.phone || '').slice(0, 30) || null,
    notes: String(req.body.notes || '').slice(0, 200) || null,
  }, null);
  // a public tracking token so guests can only see their own order
  const token = A.sign({ kind: 'track', oid: o.id }, 60 * 60 * 24);
  res.json({ number: o.number, total: o.total, track: token });
});

router.get('/:slug/track/:token', (req, res) => {
  const p = A.verify(req.params.token);
  if (!p || p.kind !== 'track') throw new HttpError(404, 'Order not found');
  const r = restaurant(req.params.slug);
  const o = O.getOrder(p.oid, r.id);
  if (!o) throw new HttpError(404, 'Order not found');
  res.json({
    number: o.number, status: o.status, total: o.total, subtotal: o.subtotal, tax: o.tax, service: o.service, discount: o.discount, created_at: o.created_at, table: o.table_name,
    items: o.items.filter((i) => i.status !== 'void').map((i) => ({ name: i.name, qty: i.qty, status: i.status, modifiers: i.modifiers })),
  });
});

router.post('/:slug/call', (req, res) => {
  guard(req, 6);
  const r = restaurant(req.params.slug);
  const t = get('SELECT * FROM tables WHERE id = ? AND restaurant_id = ?', req.body.table_id, r.id);
  if (!t) throw new HttpError(400, 'Table not found');
  const type = req.body.type === 'bill' ? 'bill' : req.body.type === 'water' ? 'water' : 'assist';
  if (!get('SELECT id FROM waiter_calls WHERE table_id = ? AND resolved = 0 AND type = ?', t.id, type)) insert('waiter_calls', { restaurant_id: r.id, table_id: t.id, type });
  broadcast(r.id, 'call', { table: t.name, type });
  res.json({ ok: true });
});

router.post('/:slug/reserve', (req, res) => {
  guard(req, 5);
  const r = restaurant(req.params.slug);
  if (r.settings.accept_online_reservations === false) throw new HttpError(403, 'Online reservations are disabled');
  const { name, phone, email, party_size, date, time, notes } = req.body || {};
  if (!name || !phone || !date || !time) throw new HttpError(400, 'Name, phone, date and time are required');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw new HttpError(400, 'Invalid date/time');
  if (new Date(`${date}T23:59:59`) < new Date()) throw new HttpError(400, 'Please choose a future date');
  insert('reservations', { restaurant_id: r.id, name: String(name).slice(0, 80), phone: String(phone).slice(0, 30), email: email ? String(email).slice(0, 120) : null,
    party_size: Math.max(1, Math.min(40, parseInt(party_size, 10) || 2)), date, time, notes: notes ? String(notes).slice(0, 300) : null, status: 'pending', source: 'online' });
  broadcast(r.id, 'reservation', { name });
  res.json({ ok: true });
});

router.post('/:slug/feedback', (req, res) => {
  guard(req, 5);
  const r = restaurant(req.params.slug);
  const rating = parseInt(req.body.rating, 10);
  if (!(rating >= 1 && rating <= 5)) throw new HttpError(400, 'Rating 1–5 required');
  let order_id = null;
  if (req.body.track) { const p = A.verify(req.body.track); if (p?.kind === 'track') order_id = p.oid; }
  const clamp = (v) => { const n = parseInt(v, 10); return n >= 1 && n <= 5 ? n : null; };
  insert('feedback', { restaurant_id: r.id, order_id, name: req.body.name ? String(req.body.name).slice(0, 60) : null, rating,
    food: clamp(req.body.food), service: clamp(req.body.service), ambience: clamp(req.body.ambience), comment: req.body.comment ? String(req.body.comment).slice(0, 1000) : null });
  broadcast(r.id, 'feedback', { rating });
  res.json({ ok: true });
});

module.exports = router;
