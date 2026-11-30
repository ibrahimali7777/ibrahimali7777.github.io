'use strict';
// Restaurant-scoped API: menu, tables, orders, kitchen, inventory, reservations, CRM, staff, coupons, expenses, feedback, settings.
const express = require('express');
const QRCode = require('qrcode');
const { all, get, run, insert, update, tx } = require('../db');
const A = require('../auth');
const { HttpError, requirePerm, audit, can } = A;
const O = require('../orders');
const { broadcast, subscribe } = require('../events');
const { pick, crud } = require('./helpers');

const router = express.Router();
router.use(A.requireAuth);

// ---------------------------------------------------------------- live events
router.get('/events', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  subscribe(req.rid, res);
});

// ---------------------------------------------------------------- menu
router.get('/categories', (req, res) => res.json(all('SELECT * FROM categories WHERE restaurant_id = ? ORDER BY sort, id', req.rid)));
crud(router, { path: '/categories-admin', table: 'categories', perm: 'menu', fields: { name: 'str', icon: 'str', station: 'str', sort: 'int' }, required: ['name'], label: 'Category' });

router.get('/menu', (req, res) => {
  const items = all(`SELECT m.*, c.name AS category_name, c.station,
      (SELECT COUNT(*) FROM recipes r WHERE r.menu_item_id = m.id) AS recipe_count
    FROM menu_items m LEFT JOIN categories c ON c.id = m.category_id WHERE m.restaurant_id = ? ORDER BY c.sort, m.sort, m.name`, req.rid);
  // stock-aware availability: flag items whose recipe ingredients are out
  const out = new Set(all(`SELECT DISTINCT r.menu_item_id AS id FROM recipes r JOIN inventory i ON i.id = r.inventory_id
    WHERE r.restaurant_id = ? AND i.qty < r.qty`, req.rid).map((x) => x.id));
  res.json(items.map((m) => ({ ...m, modifiers: JSON.parse(m.modifiers || '[]'), out_of_stock: out.has(m.id) })));
});
const ITEM_FIELDS = { name: 'str', description: 'str', price: 'num', cost: 'num', category_id: 'int', image: 'str', veg: 'bool', spicy: 'bool', popular: 'bool', available: 'bool', prep_time: 'int', modifiers: 'json', sort: 'int' };
function checkCategory(req, data) {
  if (data.category_id && !get('SELECT id FROM categories WHERE id = ? AND restaurant_id = ?', data.category_id, req.rid)) throw new HttpError(400, 'Invalid category');
  if (data.price !== undefined && data.price < 0) throw new HttpError(400, 'Price cannot be negative');
  if (data.image && !/^(https:\/\/[^\s"'<>]+|\/(uploads|img)\/[\w\-./]+)$/.test(data.image)) throw new HttpError(400, 'Image must be an uploaded photo or an https:// link');
}

// Dish photo upload. The browser shrinks the photo first and sends it as base64 JSON
// (so the CSRF guard still applies). We check the real file bytes, never trust the name,
// and save under a random name in DATA_DIR/uploads.
const IMG_SIG = [['jpg', [0xff, 0xd8, 0xff]], ['png', [0x89, 0x50, 0x4e, 0x47]], ['webp', [0x52, 0x49, 0x46, 0x46]]];
router.post('/uploads', requirePerm('menu'), (req, res) => {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.data || ''));
  if (!m) throw new HttpError(400, 'Please choose a JPG, PNG or WebP photo');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 700 * 1024) throw new HttpError(413, 'Photo is too large');
  const kind = IMG_SIG.find(([, sig]) => sig.every((b, i) => buf[i] === b));
  if (!kind || (kind[0] === 'webp' && buf.toString('latin1', 8, 12) !== 'WEBP')) throw new HttpError(400, 'That file is not a real image');
  const fs = require('node:fs'), path = require('node:path');
  const dir = path.join(require('../db').DATA_DIR, 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  const name = `r${req.rid}-${require('node:crypto').randomBytes(12).toString('hex')}.${kind[0]}`;
  fs.writeFileSync(path.join(dir, name), buf);
  audit(req, 'menu.photo', 'Dish photo uploaded');
  res.json({ url: `/uploads/${name}` });
});
router.post('/menu', requirePerm('menu'), (req, res) => {
  const data = pick(req.body, ITEM_FIELDS);
  if (!data.name) throw new HttpError(400, 'Name is required');
  checkCategory(req, data);
  const id = insert('menu_items', { ...data, restaurant_id: req.rid });
  audit(req, 'menu.create', `Menu item "${data.name}" created`);
  res.json(get('SELECT * FROM menu_items WHERE id = ?', id));
});
router.put('/menu/:id', requirePerm('menu'), (req, res) => {
  const row = get('SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!row) throw new HttpError(404, 'Not found');
  const data = pick(req.body, ITEM_FIELDS);
  checkCategory(req, data);
  update('menu_items', row.id, data, req.rid);
  if (data.price !== undefined && data.price !== row.price) audit(req, 'menu.price', `"${row.name}" price ${row.price} → ${data.price}`);
  else audit(req, 'menu.update', `Menu item "${row.name}" updated`);
  broadcast(req.rid, 'menu', { id: row.id });
  res.json(get('SELECT * FROM menu_items WHERE id = ?', row.id));
});
// availability toggle is allowed to chefs too (86 an item)
router.post('/menu/:id/availability', (req, res) => {
  if (!can(req.user.role, 'menu') && !can(req.user.role, 'kitchen')) throw new HttpError(403, 'Not allowed');
  const row = get('SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!row) throw new HttpError(404, 'Not found');
  run('UPDATE menu_items SET available = ? WHERE id = ?', req.body.available ? 1 : 0, row.id);
  audit(req, 'menu.availability', `"${row.name}" marked ${req.body.available ? 'available' : 'unavailable (86)'}`);
  broadcast(req.rid, 'menu', { id: row.id });
  res.json({ ok: true });
});
router.delete('/menu/:id', requirePerm('menu'), (req, res) => {
  const row = get('SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!row) throw new HttpError(404, 'Not found');
  run('DELETE FROM menu_items WHERE id = ?', row.id);
  audit(req, 'menu.delete', `Menu item "${row.name}" deleted`);
  res.json({ ok: true });
});
router.get('/menu/:id/recipe', requirePerm('menu.view'), (req, res) => {
  res.json(all(`SELECT r.*, i.name, i.unit, i.cost_per_unit FROM recipes r JOIN inventory i ON i.id = r.inventory_id
    WHERE r.menu_item_id = ? AND r.restaurant_id = ?`, req.params.id, req.rid));
});
router.put('/menu/:id/recipe', requirePerm('menu'), (req, res) => {
  const row = get('SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!row) throw new HttpError(404, 'Not found');
  const lines = Array.isArray(req.body.lines) ? req.body.lines : [];
  tx(() => {
    run('DELETE FROM recipes WHERE menu_item_id = ?', row.id);
    for (const l of lines) {
      if (!get('SELECT id FROM inventory WHERE id = ? AND restaurant_id = ?', l.inventory_id, req.rid)) continue;
      if (!(Number(l.qty) > 0)) continue;
      insert('recipes', { restaurant_id: req.rid, menu_item_id: row.id, inventory_id: l.inventory_id, qty: Number(l.qty) });
    }
    // recompute food cost from recipe if requested
    if (req.body.updateCost) {
      const c = get('SELECT SUM(r.qty * i.cost_per_unit) AS c FROM recipes r JOIN inventory i ON i.id=r.inventory_id WHERE r.menu_item_id = ?', row.id).c || 0;
      run('UPDATE menu_items SET cost = ? WHERE id = ?', O.r2(c), row.id);
    }
  });
  audit(req, 'menu.recipe', `Recipe updated for "${row.name}"`);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- tables
router.get('/tables', (req, res) => {
  const tables = all(`SELECT t.*,
      o.id AS order_id, o.number AS order_number, o.total AS order_total, o.guests, o.created_at AS order_started,
      (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id AND oi.status = 'ready') AS ready_items,
      (SELECT COUNT(*) FROM waiter_calls w WHERE w.table_id = t.id AND w.resolved = 0) AS calls
    FROM tables t LEFT JOIN orders o ON o.table_id = t.id AND o.status = 'open'
    WHERE t.restaurant_id = ? ORDER BY t.id`, req.rid);
  const today = new Date().toISOString().slice(0, 10);
  const resv = all("SELECT table_id, time, name, party_size FROM reservations WHERE restaurant_id = ? AND date = ? AND status IN ('confirmed','pending') ORDER BY time", req.rid, today);
  res.json(tables.map((t) => ({ ...t, reservations: resv.filter((r) => r.table_id === t.id) })));
});
crud(router, { path: '/tables-admin', table: 'tables', perm: 'settings', fields: { name: 'str', seats: 'int', area: 'str', shape: 'str', x: 'int', y: 'int' }, required: ['name'], label: 'Table' });
router.post('/tables/:id/status', requirePerm('tables'), (req, res) => {
  const t = get('SELECT * FROM tables WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!t) throw new HttpError(404, 'Not found');
  const status = ['free', 'occupied', 'reserved', 'cleaning'].includes(req.body.status) ? req.body.status : 'free';
  run('UPDATE tables SET status = ? WHERE id = ?', status, t.id);
  broadcast(req.rid, 'table', { id: t.id });
  res.json({ ok: true });
});
router.post('/tables/layout', requirePerm('tables'), (req, res) => {
  const items = Array.isArray(req.body.tables) ? req.body.tables : [];
  tx(() => items.forEach((t) => run('UPDATE tables SET x = ?, y = ? WHERE id = ? AND restaurant_id = ?', Math.max(0, t.x | 0), Math.max(0, t.y | 0), t.id, req.rid)));
  res.json({ ok: true });
});
router.post('/tables/:id/move', requirePerm('tables'), (req, res) => {
  // move the running order from this table to another free table
  const from = get('SELECT * FROM tables WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  const to = get('SELECT * FROM tables WHERE id = ? AND restaurant_id = ?', req.body.to, req.rid);
  if (!from || !to) throw new HttpError(404, 'Table not found');
  if (get("SELECT id FROM orders WHERE table_id = ? AND status = 'open'", to.id)) throw new HttpError(400, `Table ${to.name} already has an open order`);
  tx(() => {
    run("UPDATE orders SET table_id = ? WHERE table_id = ? AND status = 'open'", to.id, from.id);
    run("UPDATE tables SET status = 'occupied' WHERE id = ?", to.id);
    run("UPDATE tables SET status = 'cleaning' WHERE id = ?", from.id);
  });
  audit(req, 'table.move', `Moved order from table ${from.name} to ${to.name}`);
  broadcast(req.rid, 'table', {});
  res.json({ ok: true });
});
router.get('/waiter-calls', (req, res) => res.json(all(`SELECT w.*, t.name AS table_name FROM waiter_calls w LEFT JOIN tables t ON t.id = w.table_id
  WHERE w.restaurant_id = ? AND w.resolved = 0 ORDER BY w.id DESC`, req.rid)));
router.post('/waiter-calls/:id/resolve', (req, res) => {
  run('UPDATE waiter_calls SET resolved = 1 WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  broadcast(req.rid, 'call', {});
  res.json({ ok: true });
});

// ---------------------------------------------------------------- orders
router.get('/orders', requirePerm('orders'), (req, res) => {
  const { status, type, q, date, limit } = req.query;
  let sql = `SELECT o.*, t.name AS table_name, u.name AS user_name, c.name AS cust_name,
      (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id AND oi.status != 'void') AS item_count
    FROM orders o LEFT JOIN tables t ON t.id=o.table_id LEFT JOIN users u ON u.id=o.user_id LEFT JOIN customers c ON c.id=o.customer_id
    WHERE o.restaurant_id = ?`;
  const p = [req.rid];
  if (status && status !== 'all') { sql += ' AND o.status = ?'; p.push(status); }
  if (type && type !== 'all') { sql += ' AND o.type = ?'; p.push(type); }
  if (date) { sql += ' AND date(o.created_at) = ?'; p.push(date); }
  if (q) { sql += ' AND (CAST(o.number AS TEXT) LIKE ? OR o.customer_name LIKE ? OR c.name LIKE ? OR t.name = ?)'; p.push(`%${q}%`, `%${q}%`, `%${q}%`, q); }
  sql += ` ORDER BY o.id DESC LIMIT ${Math.min(500, parseInt(limit, 10) || 200)}`;
  res.json(all(sql, ...p));
});
router.get('/orders/:id', (req, res) => {
  if (!can(req.user.role, 'orders') && !can(req.user.role, 'kitchen')) throw new HttpError(403, 'Not allowed');
  const o = O.getOrder(req.params.id, req.rid);
  if (!o) throw new HttpError(404, 'Order not found');
  res.json(o);
});
router.post('/orders', requirePerm('pos'), (req, res) => {
  const o = O.createOrder(req.rid, { ...req.body, source: 'pos' }, req.user.id);
  audit(req, 'order.create', `Order #${o.number} (${o.type}) ${o.table_name ? 'table ' + o.table_name : ''}`);
  res.json(o);
});
router.post('/orders/:id/items', requirePerm('pos'), (req, res) => {
  tx(() => O.addItems(req.rid, req.params.id, req.body.items, req.user.id));
  const o = O.recalc(Number(req.params.id));
  broadcast(req.rid, 'order', { id: o.id, action: 'items' });
  res.json(o);
});
router.post('/orders/:id/items/:itemId/void', requirePerm('pos'), (req, res) => {
  const o = get('SELECT * FROM orders WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!o || o.status !== 'open') throw new HttpError(400, 'Order not open');
  const it = get('SELECT * FROM order_items WHERE id = ? AND order_id = ?', req.params.itemId, o.id);
  if (!it || it.status === 'void') throw new HttpError(404, 'Item not found');
  // voiding an item that's already being cooked needs manager rights
  if (it.status !== 'new' && !can(req.user.role, 'void')) throw new HttpError(403, 'Manager approval required to void an item already in preparation');
  tx(() => {
    run("UPDATE order_items SET status = 'void' WHERE id = ?", it.id);
    if (it.status === 'new' && it.menu_item_id) O.deductStock(req.rid, it.menu_item_id, it.qty, `void #${o.number}`, req.user.id, +1);
  });
  audit(req, 'order.void_item', `Voided ${it.qty}× ${it.name} on #${o.number}${req.body.reason ? ' — ' + req.body.reason : ''}`);
  const out = O.recalc(o.id);
  broadcast(req.rid, 'order', { id: o.id, action: 'void' });
  res.json(out);
});
router.put('/orders/:id', requirePerm('pos'), (req, res) => {
  const o = get('SELECT * FROM orders WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!o) throw new HttpError(404, 'Order not found');
  if (o.status !== 'open') throw new HttpError(400, 'Order is closed');
  const data = pick(req.body, { notes: 'str', guests: 'int', customer_name: 'str', customer_phone: 'str', address: 'str', tip: 'num' });
  if ('customer_id' in req.body) {
    const cid = req.body.customer_id ? Number(req.body.customer_id) : null;
    if (cid && !get('SELECT id FROM customers WHERE id = ? AND restaurant_id = ?', cid, req.rid)) throw new HttpError(400, 'Invalid customer');
    data.customer_id = cid;
    if (!cid) data.points_redeemed = 0;
  }
  if ('discount_type' in req.body) {
    if (!can(req.user.role, 'discount')) throw new HttpError(403, 'Only managers/cashiers can apply discounts');
    const t = ['percent', 'amount'].includes(req.body.discount_type) ? req.body.discount_type : null;
    data.discount_type = t; data.discount_value = t ? Math.max(0, Number(req.body.discount_value) || 0) : 0;
    audit(req, 'order.discount', `Discount ${t ? data.discount_value + (t === 'percent' ? '%' : '') : 'removed'} on #${o.number}`);
  }
  if ('coupon_code' in req.body) {
    const code = req.body.coupon_code ? String(req.body.coupon_code).trim() : null;
    if (code) {
      const sub = all("SELECT * FROM order_items WHERE order_id = ? AND status != 'void'", o.id).reduce((s, i) => s + i.price * i.qty, 0);
      const c = O.couponDiscount(req.rid, code, sub);
      if (c.error) throw new HttpError(400, c.error);
      data.coupon_code = c.coupon.code;
    } else data.coupon_code = null;
  }
  if ('points_redeemed' in req.body) {
    const pts = Math.max(0, parseInt(req.body.points_redeemed, 10) || 0);
    const cid = data.customer_id !== undefined ? data.customer_id : o.customer_id;
    const c = cid && get('SELECT points FROM customers WHERE id = ?', cid);
    if (pts && (!c || c.points < pts)) throw new HttpError(400, 'Customer does not have enough points');
    data.points_redeemed = pts;
  }
  if (data.tip !== undefined) data.tip = Math.max(0, data.tip || 0);
  update('orders', o.id, data, req.rid);
  const out = O.recalc(o.id);
  broadcast(req.rid, 'order', { id: o.id, action: 'updated' });
  res.json(out);
});
router.post('/orders/:id/pay', requirePerm('pos'), (req, res) => {
  const out = O.addPayment(req.rid, req.params.id, req.body, req.user.id);
  if (out.order.status === 'completed') audit(req, 'order.paid', `Order #${out.order.number} paid ${out.order.total} (${req.body.method})`);
  res.json(out);
});
router.post('/orders/:id/cancel', requirePerm('void'), (req, res) => {
  const o = get('SELECT * FROM orders WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!o) throw new HttpError(404, 'Order not found');
  if (o.status !== 'open') throw new HttpError(400, 'Only open orders can be cancelled — use refund for paid orders');
  tx(() => {
    const items = all("SELECT * FROM order_items WHERE order_id = ? AND status = 'new'", o.id);
    items.forEach((it) => it.menu_item_id && O.deductStock(req.rid, it.menu_item_id, it.qty, `cancel #${o.number}`, req.user.id, +1));
    run("UPDATE orders SET status = 'cancelled', cancel_reason = ?, closed_at = datetime('now') WHERE id = ?", String(req.body.reason || '').slice(0, 200), o.id);
    run("UPDATE order_items SET status = 'void' WHERE order_id = ? AND status != 'served'", o.id);
    if (o.table_id && !get("SELECT id FROM orders WHERE table_id = ? AND status='open'", o.table_id)) run("UPDATE tables SET status = 'free' WHERE id = ?", o.table_id);
  });
  audit(req, 'order.cancel', `Order #${o.number} cancelled: ${req.body.reason || 'no reason'}`);
  broadcast(req.rid, 'order', { id: o.id, action: 'cancelled' });
  res.json({ ok: true });
});
router.post('/orders/:id/refund', requirePerm('void'), (req, res) => {
  const o = get('SELECT * FROM orders WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!o || o.status !== 'completed') throw new HttpError(400, 'Only completed orders can be refunded');
  const amount = O.r2(Math.min(o.paid, Number(req.body.amount) || o.paid));
  tx(() => {
    insert('payments', { restaurant_id: req.rid, order_id: o.id, method: req.body.method || 'cash', amount: -amount, ref: 'REFUND: ' + (req.body.reason || ''), user_id: req.user.id });
    run('UPDATE orders SET paid = paid - ? WHERE id = ?', amount, o.id);
    if (amount >= o.paid) run("UPDATE orders SET status = 'refunded' WHERE id = ?", o.id);
  });
  audit(req, 'order.refund', `Refunded ${amount} on #${o.number}: ${req.body.reason || ''}`);
  res.json(O.getOrder(o.id, req.rid));
});
router.post('/orders/:id/split', requirePerm('pos'), (req, res) => {
  // move selected items into a new order (split bill by items)
  const o = get('SELECT * FROM orders WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!o || o.status !== 'open') throw new HttpError(400, 'Order not open');
  const ids = (req.body.item_ids || []).map(Number);
  if (!ids.length) throw new HttpError(400, 'Select items to split');
  const newId = tx(() => {
    const nid = insert('orders', { restaurant_id: req.rid, number: O.nextOrderNumber(req.rid), type: o.type, source: o.source, table_id: o.table_id, guests: 1, user_id: req.user.id, notes: `Split from #${o.number}` });
    ids.forEach((iid) => run('UPDATE order_items SET order_id = ? WHERE id = ? AND order_id = ?', nid, iid, o.id));
    return nid;
  });
  O.recalc(o.id);
  const n = O.recalc(newId);
  audit(req, 'order.split', `Split ${ids.length} items from #${o.number} into #${n.number}`);
  broadcast(req.rid, 'order', { id: newId, action: 'split' });
  res.json(n);
});

// ---------------------------------------------------------------- kitchen display
router.get('/kitchen', requirePerm('kitchen'), (req, res) => {
  const orders = all(`SELECT o.id, o.number, o.type, o.source, o.notes, o.created_at, o.guests, t.name AS table_name, o.customer_name
    FROM orders o LEFT JOIN tables t ON t.id = o.table_id
    WHERE o.restaurant_id = ? AND o.status = 'open'
      AND EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.status IN ('new','preparing','ready'))
    ORDER BY o.created_at`, req.rid);
  for (const o of orders) o.items = all("SELECT * FROM order_items WHERE order_id = ? AND status IN ('new','preparing','ready') ORDER BY id", o.id).map((i) => ({ ...i, modifiers: JSON.parse(i.modifiers) }));
  const stats = get(`SELECT AVG((julianday(ready_at) - julianday(oi.created_at)) * 1440) AS avg_min, COUNT(*) AS done
    FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.restaurant_id = ? AND oi.ready_at >= datetime('now','-1 day')`, req.rid);
  res.json({ orders, stats });
});
router.post('/kitchen/items/:id', requirePerm('kitchen'), (req, res) => {
  const it = get('SELECT oi.*, o.restaurant_id, o.number FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.id = ?', req.params.id);
  if (!it || it.restaurant_id !== req.rid) throw new HttpError(404, 'Item not found');
  const status = ['new', 'preparing', 'ready', 'served'].includes(req.body.status) ? req.body.status : 'preparing';
  run(`UPDATE order_items SET status = ?, ready_at = CASE WHEN ? = 'ready' THEN datetime('now') ELSE ready_at END WHERE id = ?`, status, status, it.id);
  broadcast(req.rid, 'kitchen', { order_id: it.order_id, item: it.name, status, number: it.number });
  res.json({ ok: true });
});
router.post('/kitchen/orders/:id', requirePerm('kitchen'), (req, res) => {
  const o = get('SELECT * FROM orders WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!o) throw new HttpError(404, 'Not found');
  const status = ['preparing', 'ready', 'served'].includes(req.body.status) ? req.body.status : 'ready';
  const fromStates = status === 'served' ? "('ready','preparing','new')" : status === 'ready' ? "('new','preparing')" : "('new')";
  run(`UPDATE order_items SET status = ?, ready_at = CASE WHEN ? = 'ready' THEN datetime('now') ELSE ready_at END WHERE order_id = ? AND status IN ${fromStates}`, status, status, o.id);
  broadcast(req.rid, 'kitchen', { order_id: o.id, status, number: o.number, table: o.table_id });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- inventory
router.get('/inventory', requirePerm('inventory'), (req, res) => res.json(all(`SELECT i.*, s.name AS supplier_name,
  (SELECT COUNT(*) FROM recipes r WHERE r.inventory_id = i.id) AS used_in FROM inventory i LEFT JOIN suppliers s ON s.id = i.supplier_id
  WHERE i.restaurant_id = ? ORDER BY (i.qty <= i.min_qty) DESC, i.name`, req.rid)));
const INV_FIELDS = { name: 'str', unit: 'str', min_qty: 'num', cost_per_unit: 'num', supplier_id: 'int' };
router.post('/inventory', requirePerm('inventory'), (req, res) => {
  const data = pick(req.body, { ...INV_FIELDS, qty: 'num' });
  if (!data.name) throw new HttpError(400, 'Name is required');
  const id = insert('inventory', { ...data, restaurant_id: req.rid });
  if (data.qty) insert('stock_moves', { restaurant_id: req.rid, inventory_id: id, change: data.qty, reason: 'initial', user_id: req.user.id });
  audit(req, 'inventory.create', `Stock item "${data.name}" created`);
  res.json(get('SELECT * FROM inventory WHERE id = ?', id));
});
router.put('/inventory/:id', requirePerm('inventory'), (req, res) => {
  const row = get('SELECT * FROM inventory WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!row) throw new HttpError(404, 'Not found');
  update('inventory', row.id, pick(req.body, INV_FIELDS), req.rid);
  res.json(get('SELECT * FROM inventory WHERE id = ?', row.id));
});
router.delete('/inventory/:id', requirePerm('inventory'), (req, res) => {
  const row = get('SELECT * FROM inventory WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!row) throw new HttpError(404, 'Not found');
  run('DELETE FROM inventory WHERE id = ?', row.id);
  audit(req, 'inventory.delete', `Stock item "${row.name}" deleted`);
  res.json({ ok: true });
});
router.post('/inventory/:id/adjust', requirePerm('inventory'), (req, res) => {
  const row = get('SELECT * FROM inventory WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!row) throw new HttpError(404, 'Not found');
  const reason = ['purchase', 'waste', 'count', 'transfer', 'adjustment'].includes(req.body.reason) ? req.body.reason : 'adjustment';
  let change = Number(req.body.change);
  if (reason === 'count') change = Number(req.body.qty) - row.qty; // physical stock count sets absolute qty
  if (!Number.isFinite(change) || change === 0) throw new HttpError(400, 'Invalid quantity');
  if (reason === 'waste' && change > 0) change = -change;
  tx(() => {
    run("UPDATE inventory SET qty = qty + ?, updated_at = datetime('now') WHERE id = ?", change, row.id);
    if (reason === 'purchase' && Number(req.body.unit_cost) > 0) run('UPDATE inventory SET cost_per_unit = ? WHERE id = ?', Number(req.body.unit_cost), row.id);
    insert('stock_moves', { restaurant_id: req.rid, inventory_id: row.id, change, reason, ref: req.body.note || null, user_id: req.user.id });
    if (reason === 'purchase' && req.body.record_expense && Number(req.body.unit_cost) > 0)
      insert('expenses', { restaurant_id: req.rid, category: 'Supplies', amount: O.r2(change * Number(req.body.unit_cost)), note: `Purchase: ${change} ${row.unit} ${row.name}`, date: new Date().toISOString().slice(0, 10), user_id: req.user.id });
  });
  audit(req, 'inventory.adjust', `${row.name}: ${change > 0 ? '+' : ''}${O.r2(change)} ${row.unit} (${reason})`);
  res.json(get('SELECT * FROM inventory WHERE id = ?', row.id));
});
router.get('/inventory/moves', requirePerm('inventory'), (req, res) => res.json(all(`SELECT m.*, i.name, i.unit, u.name AS user_name FROM stock_moves m
  JOIN inventory i ON i.id = m.inventory_id LEFT JOIN users u ON u.id = m.user_id WHERE m.restaurant_id = ? ORDER BY m.id DESC LIMIT 300`, req.rid)));
crud(router, { path: '/suppliers', table: 'suppliers', perm: 'inventory', fields: { name: 'str', contact: 'str', phone: 'str', email: 'str', notes: 'str' }, required: ['name'], order: 'name', label: 'Supplier' });

// ---------------------------------------------------------------- reservations
router.get('/reservations', requirePerm('reservations'), (req, res) => {
  const { from, to } = req.query;
  const f = /^\d{4}-\d{2}-\d{2}$/.test(from || '') ? from : new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const t = /^\d{4}-\d{2}-\d{2}$/.test(to || '') ? to : new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  res.json(all(`SELECT r.*, t.name AS table_name FROM reservations r LEFT JOIN tables t ON t.id = r.table_id
    WHERE r.restaurant_id = ? AND r.date BETWEEN ? AND ? ORDER BY r.date, r.time`, req.rid, f, t));
});
crud(router, {
  path: '/reservations-admin', table: 'reservations', perm: 'reservations',
  fields: { name: 'str', phone: 'str', email: 'str', party_size: 'int', date: 'str', time: 'str', duration: 'int', table_id: 'int', status: 'str', notes: 'str', customer_id: 'int' },
  required: ['name', 'date', 'time'], label: 'Reservation',
  beforeSave: (req, data) => {
    if (data.table_id && !get('SELECT id FROM tables WHERE id = ? AND restaurant_id = ?', data.table_id, req.rid)) throw new HttpError(400, 'Invalid table');
    if (data.status && !['pending', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show'].includes(data.status)) throw new HttpError(400, 'Invalid status');
    broadcast(req.rid, 'reservation', {});
  },
});
router.post('/reservations/:id/seat', requirePerm('reservations'), (req, res) => {
  const r = get('SELECT * FROM reservations WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!r) throw new HttpError(404, 'Not found');
  run("UPDATE reservations SET status = 'seated' WHERE id = ?", r.id);
  if (r.table_id) run("UPDATE tables SET status = 'occupied' WHERE id = ?", r.table_id);
  broadcast(req.rid, 'table', {});
  res.json({ ok: true });
});

// ---------------------------------------------------------------- customers (CRM)
router.get('/customers', requirePerm('customers'), (req, res) => {
  const q = req.query.q ? `%${req.query.q}%` : null;
  res.json(q
    ? all('SELECT * FROM customers WHERE restaurant_id = ? AND (name LIKE ? OR phone LIKE ? OR email LIKE ?) ORDER BY total_spent DESC LIMIT 50', req.rid, q, q, q)
    : all('SELECT * FROM customers WHERE restaurant_id = ? ORDER BY total_spent DESC', req.rid));
});
const CUST_FIELDS = { name: 'str', phone: 'str', email: 'str', birthday: 'str', address: 'str', notes: 'str', tags: 'str' };
router.post('/customers', requirePerm('customers'), (req, res) => {
  const data = pick(req.body, CUST_FIELDS);
  if (!data.name) throw new HttpError(400, 'Name is required');
  const id = insert('customers', { ...data, restaurant_id: req.rid });
  res.json(get('SELECT * FROM customers WHERE id = ?', id));
});
router.put('/customers/:id', requirePerm('customers'), (req, res) => {
  const row = get('SELECT * FROM customers WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!row) throw new HttpError(404, 'Not found');
  const data = pick(req.body, CUST_FIELDS);
  if ('points' in req.body && can(req.user.role, 'discount')) {
    data.points = Math.max(0, parseInt(req.body.points, 10) || 0);
    if (data.points !== row.points) audit(req, 'customer.points', `${row.name}: points ${row.points} → ${data.points}`);
  }
  update('customers', row.id, data, req.rid);
  res.json(get('SELECT * FROM customers WHERE id = ?', row.id));
});
router.delete('/customers/:id', requirePerm('customers'), (req, res) => {
  if (!can(req.user.role, 'discount')) throw new HttpError(403, 'Not allowed');
  run('DELETE FROM customers WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  res.json({ ok: true });
});
router.get('/customers/:id', requirePerm('customers'), (req, res) => {
  const c = get('SELECT * FROM customers WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!c) throw new HttpError(404, 'Not found');
  c.orders = all('SELECT id, number, total, status, type, created_at FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT 50', c.id);
  c.favorites = all(`SELECT oi.name, SUM(oi.qty) AS qty FROM order_items oi JOIN orders o ON o.id = oi.order_id
    WHERE o.customer_id = ? AND oi.status != 'void' GROUP BY oi.name ORDER BY qty DESC LIMIT 5`, c.id);
  c.reservations = all('SELECT * FROM reservations WHERE restaurant_id = ? AND (customer_id = ? OR phone = ?) ORDER BY date DESC LIMIT 20', req.rid, c.id, c.phone || '-');
  res.json(c);
});

// ---------------------------------------------------------------- staff & shifts
router.get('/staff', requirePerm('staff'), (req, res) => {
  const staff = all(`SELECT u.id, u.name, u.email, u.role, u.phone, u.hourly_rate, u.active, u.last_login, u.created_at, (u.pin IS NOT NULL) AS has_pin,
      (SELECT clock_in FROM shifts s WHERE s.user_id = u.id AND s.clock_out IS NULL ORDER BY id DESC LIMIT 1) AS on_shift_since,
      (SELECT COALESCE(SUM((julianday(COALESCE(clock_out, datetime('now'))) - julianday(clock_in)) * 24), 0) FROM shifts s WHERE s.user_id = u.id AND s.clock_in >= datetime('now','-7 days')) AS hours_week,
      (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id AND o.created_at >= datetime('now','-30 days')) AS orders_month,
      (SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.user_id = u.id AND o.status='completed' AND o.created_at >= datetime('now','-30 days')) AS sales_month
    FROM users u WHERE u.restaurant_id = ? ORDER BY u.active DESC, u.role, u.name`, req.rid);
  res.json(staff);
});
function checkPinUnique(rid, pin, exceptId) {
  if (A.pinInUse(rid, pin, exceptId || 0)) throw new HttpError(409, 'That PIN is already used by another team member. Please choose a different one.');
}
router.post('/staff', requirePerm('staff'), (req, res) => {
  const { name, email, password, role, phone, hourly_rate, pin } = req.body || {};
  if (!name || !email || !password) throw new HttpError(400, 'Name, email and password are required');
  if (!A.ROLES.includes(role)) throw new HttpError(400, 'Invalid role');
  if (role === 'owner' && req.user.role !== 'owner') throw new HttpError(403, 'Only owners can add owners');
  if (String(password).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  if (get('SELECT id FROM users WHERE email = ?', email)) throw new HttpError(409, 'Email already in use');
  const limit = req.restaurant.max_staff ?? A.PLANS[req.restaurant.plan]?.maxStaff;
  const count = get('SELECT COUNT(*) AS n FROM users WHERE restaurant_id = ? AND active = 1', req.rid).n;
  if (limit && count >= limit) throw new HttpError(402, `Your plan allows up to ${limit} active staff. Contact the administrator to upgrade.`);
  if (pin) { if (!/^\d{4,6}$/.test(pin)) throw new HttpError(400, 'PIN must be 4–6 digits'); checkPinUnique(req.rid, pin); }
  const id = insert('users', { restaurant_id: req.rid, name, email: email.trim(), password_hash: A.hashPassword(password), role, phone, hourly_rate: Number(hourly_rate) || 0, pin: pin ? A.hashPassword(pin) : null });
  audit(req, 'staff.create', `Staff "${name}" (${role}) added`);
  res.json({ id });
});
router.put('/staff/:id', requirePerm('staff'), (req, res) => {
  const u = get('SELECT * FROM users WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!u) throw new HttpError(404, 'Not found');
  if (u.role === 'owner' && req.user.role !== 'owner') throw new HttpError(403, 'Only owners can edit owners');
  const data = pick(req.body, { name: 'str', phone: 'str', hourly_rate: 'num', active: 'bool' });
  if (req.body.role) {
    if (!A.ROLES.includes(req.body.role)) throw new HttpError(400, 'Invalid role');
    if (req.body.role === 'owner' && req.user.role !== 'owner') throw new HttpError(403, 'Only owners can grant owner role');
    data.role = req.body.role;
  }
  if (u.id === req.user.id && (data.active === 0 || (data.role && data.role !== u.role))) throw new HttpError(400, 'You cannot deactivate or change the role of your own account');
  if (req.body.password) {
    if (String(req.body.password).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
    data.password_hash = A.hashPassword(req.body.password);
  }
  if (req.body.pin) { if (!/^\d{4,6}$/.test(req.body.pin)) throw new HttpError(400, 'PIN must be 4–6 digits'); checkPinUnique(req.rid, req.body.pin, u.id); data.pin = A.hashPassword(req.body.pin); }
  if (data.password_hash || data.active === 0 || data.role) data.token_version = u.token_version + 1; // force re-login
  update('users', u.id, data);
  audit(req, 'staff.update', `Staff "${u.name}" updated`);
  res.json({ ok: true });
});
router.delete('/staff/:id', requirePerm('staff'), (req, res) => {
  const u = get('SELECT * FROM users WHERE id = ? AND restaurant_id = ?', req.params.id, req.rid);
  if (!u) throw new HttpError(404, 'Not found');
  if (u.id === req.user.id) throw new HttpError(400, 'You cannot delete yourself');
  if (u.role === 'owner' && req.user.role !== 'owner') throw new HttpError(403, 'Only owners can remove owners');
  run('DELETE FROM users WHERE id = ?', u.id);
  audit(req, 'staff.delete', `Staff "${u.name}" removed`);
  res.json({ ok: true });
});
// every role can clock themselves in/out
router.get('/shifts/me', (req, res) => res.json(get('SELECT * FROM shifts WHERE user_id = ? AND clock_out IS NULL ORDER BY id DESC LIMIT 1', req.user.id) || null));
router.post('/shifts/clock', (req, res) => {
  const open = get('SELECT * FROM shifts WHERE user_id = ? AND clock_out IS NULL ORDER BY id DESC LIMIT 1', req.user.id);
  if (open) { run("UPDATE shifts SET clock_out = datetime('now') WHERE id = ?", open.id); audit(req, 'shift.out', `${req.user.name} clocked out`); return res.json({ clocked: 'out' }); }
  insert('shifts', { restaurant_id: req.rid, user_id: req.user.id, clock_in: new Date().toISOString().slice(0, 19).replace('T', ' ') });
  audit(req, 'shift.in', `${req.user.name} clocked in`);
  res.json({ clocked: 'in' });
});
router.get('/shifts', requirePerm('staff'), (req, res) => res.json(all(`SELECT s.*, u.name, u.role, u.hourly_rate,
  ROUND((julianday(COALESCE(s.clock_out, datetime('now'))) - julianday(s.clock_in)) * 24, 2) AS hours
  FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.restaurant_id = ? ORDER BY s.clock_in DESC LIMIT 300`, req.rid)));

// ---------------------------------------------------------------- coupons, expenses, feedback, audit
crud(router, {
  path: '/coupons', table: 'coupons', perm: 'coupons', label: 'Coupon',
  fields: { code: 'str', description: 'str', type: 'str', value: 'num', min_order: 'num', max_uses: 'int', expires_at: 'str', active: 'bool' }, required: ['code', 'value'],
  beforeSave: (req, data) => {
    if (data.code) data.code = data.code.toUpperCase().replace(/\s+/g, '');
    if (data.type && !['percent', 'fixed'].includes(data.type)) throw new HttpError(400, 'Invalid type');
    if (data.type === 'percent' && data.value > 100) throw new HttpError(400, 'Percent cannot exceed 100');
  },
});
crud(router, {
  path: '/expenses', table: 'expenses', perm: 'expenses', label: 'Expense', order: 'date DESC, id DESC',
  fields: { category: 'str', amount: 'num', note: 'str', date: 'str' }, required: ['category', 'amount', 'date'],
  beforeSave: (req, data) => { data.user_id = req.user.id; },
});
router.get('/feedback', requirePerm('feedback'), (req, res) => res.json(all(`SELECT f.*, o.number FROM feedback f LEFT JOIN orders o ON o.id = f.order_id
  WHERE f.restaurant_id = ? ORDER BY f.id DESC LIMIT 300`, req.rid)));
router.get('/audit', requirePerm('audit'), (req, res) => res.json(all('SELECT * FROM audit_log WHERE restaurant_id = ? ORDER BY id DESC LIMIT 500', req.rid)));

// ---------------------------------------------------------------- notifications (computed)
router.get('/notifications', (req, res) => {
  const n = [];
  if (can(req.user.role, 'inventory')) {
    all('SELECT name, qty, unit, min_qty FROM inventory WHERE restaurant_id = ? AND qty <= min_qty ORDER BY qty / NULLIF(min_qty,0) LIMIT 10', req.rid)
      .forEach((i) => n.push({ type: 'stock', level: i.qty <= 0 ? 'danger' : 'warning', text: `Low stock: ${i.name} (${O.r2(i.qty)} ${i.unit} left, min ${i.min_qty})`, link: 'inventory' }));
  }
  all(`SELECT w.*, t.name AS table_name FROM waiter_calls w LEFT JOIN tables t ON t.id = w.table_id WHERE w.restaurant_id = ? AND w.resolved = 0`, req.rid)
    .forEach((w) => n.push({ type: 'call', level: 'info', id: w.id, text: `Table ${w.table_name} ${w.type === 'bill' ? 'requested the bill' : 'is calling a waiter'}`, link: 'tables', at: w.created_at }));
  if (can(req.user.role, 'kitchen') || can(req.user.role, 'pos')) {
    all(`SELECT o.number, t.name AS table_name, COUNT(*) AS n FROM order_items oi JOIN orders o ON o.id = oi.order_id LEFT JOIN tables t ON t.id = o.table_id
      WHERE o.restaurant_id = ? AND o.status = 'open' AND oi.status = 'ready' GROUP BY o.id`, req.rid)
      .forEach((o) => n.push({ type: 'ready', level: 'success', text: `Order #${o.number}${o.table_name ? ' (table ' + o.table_name + ')' : ''}: ${o.n} item(s) ready to serve`, link: 'orders' }));
  }
  if (can(req.user.role, 'reservations')) {
    const c = get("SELECT COUNT(*) AS n FROM reservations WHERE restaurant_id = ? AND status = 'pending'", req.rid).n;
    if (c) n.push({ type: 'reservation', level: 'info', text: `${c} reservation request(s) awaiting confirmation`, link: 'reservations' });
  }
  const r = req.restaurant;
  if (r.expires_at) {
    const days = Math.ceil((new Date(r.expires_at.replace(' ', 'T') + 'Z') - new Date()) / 864e5);
    if (days <= 7) n.push({ type: 'plan', level: 'warning', text: `Your ${A.PLANS[r.plan]?.label || r.plan} plan expires in ${days} day(s).`, link: 'settings' });
  }
  res.json(n);
});

// ---------------------------------------------------------------- settings
router.put('/settings', requirePerm('settings'), (req, res) => {
  const data = pick(req.body, { name: 'str', phone: 'str', email: 'str', address: 'str', currency: 'str', tax_rate: 'num', service_rate: 'num' });
  if (data.currency && !/^[A-Z]{3}$/.test(data.currency)) throw new HttpError(400, 'Currency must be a 3-letter code');
  if (req.body.settings && typeof req.body.settings === 'object') {
    const allowed = ['receipt_footer', 'loyalty_rate', 'point_value', 'delivery_fee', 'accept_qr_orders', 'accept_online_reservations', 'accent', 'opening_hours', 'tagline', 'wifi', 'kds_sound', 'auto_print'];
    const s = { ...req.restaurant.settings };
    for (const k of allowed) if (k in req.body.settings) s[k] = req.body.settings[k];
    data.settings = JSON.stringify(s);
  }
  update('restaurants', req.rid, data);
  audit(req, 'settings.update', 'Restaurant settings updated');
  res.json({ ok: true });
});
router.get('/qr', (req, res, next) => {
  const text = String(req.query.text || '').slice(0, 500);
  if (!text) throw new HttpError(400, 'text required');
  QRCode.toString(text, { type: 'svg', margin: 1, width: 240, color: { dark: '#111827', light: '#ffffff' } })
    .then((svg) => res.type('image/svg+xml').set('Cache-Control', 'private, max-age=86400').send(svg))
    .catch(next);
});

// ---------------------------------------------------------------- backup / export
router.get('/export', requirePerm('settings'), (req, res) => {
  const tables = ['categories', 'menu_items', 'tables', 'customers', 'inventory', 'suppliers', 'recipes', 'coupons', 'reservations', 'expenses', 'orders', 'payments', 'feedback'];
  const out = { exported_at: new Date().toISOString(), restaurant: { ...req.restaurant } };
  for (const t of tables) out[t] = all(`SELECT * FROM ${t} WHERE restaurant_id = ?`, req.rid);
  out.order_items = all('SELECT oi.* FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.restaurant_id = ?', req.rid);
  audit(req, 'data.export', 'Full data export downloaded');
  res.setHeader('Content-Disposition', `attachment; filename="${req.restaurant.slug}-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  res.json(out);
});

module.exports = router;
