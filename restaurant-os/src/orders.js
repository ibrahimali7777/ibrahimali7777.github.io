'use strict';
// Order domain logic: totals, items, stock deduction, payments, loyalty.
const { all, get, run, insert, tx } = require('./db');
const { HttpError } = require('./auth');
const { broadcast } = require('./events');

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function nextOrderNumber(rid) {
  return (get('SELECT MAX(number) AS n FROM orders WHERE restaurant_id = ?', rid)?.n || 1000) + 1;
}

function lineTotal(it) {
  const mods = JSON.parse(it.modifiers || '[]');
  const modSum = mods.reduce((s, m) => s + (Number(m.price) || 0), 0);
  return (it.price + modSum) * it.qty;
}

function couponDiscount(rid, code, subtotal) {
  if (!code) return { amount: 0 };
  const c = get('SELECT * FROM coupons WHERE restaurant_id = ? AND code = ? AND active = 1', rid, code);
  if (!c) return { amount: 0, error: 'Coupon not found or inactive' };
  if (c.expires_at && new Date(c.expires_at) < new Date()) return { amount: 0, error: 'Coupon expired' };
  if (c.max_uses && c.uses >= c.max_uses) return { amount: 0, error: 'Coupon usage limit reached' };
  if (subtotal < c.min_order) return { amount: 0, error: `Minimum order of ${c.min_order} required` };
  return { amount: c.type === 'percent' ? subtotal * (c.value / 100) : Math.min(c.value, subtotal), coupon: c };
}

/** Recompute all money fields of an order from its items + restaurant settings. */
function recalc(orderId) {
  const o = get('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o) return null;
  const r = get('SELECT * FROM restaurants WHERE id = ?', o.restaurant_id);
  const settings = JSON.parse(r.settings || '{}');
  const items = all("SELECT * FROM order_items WHERE order_id = ? AND status != 'void'", orderId);
  const subtotal = items.reduce((s, it) => s + lineTotal(it), 0);
  const cost = items.reduce((s, it) => s + it.cost * it.qty, 0);
  let discount = 0;
  if (o.discount_type === 'percent') discount += subtotal * (Math.min(o.discount_value, 100) / 100);
  else if (o.discount_type === 'amount') discount += o.discount_value;
  discount += couponDiscount(o.restaurant_id, o.coupon_code, subtotal).amount;
  discount += (o.points_redeemed || 0) * (Number(settings.point_value) || 0.1);
  discount = Math.min(discount, subtotal);
  const taxable = subtotal - discount;
  const tax = taxable * (r.tax_rate / 100);
  const service = o.type === 'dine_in' ? taxable * (r.service_rate / 100) : 0;
  const delivery_fee = o.type === 'delivery' ? Number(settings.delivery_fee || 0) : 0;
  const total = taxable + tax + service + delivery_fee + (o.tip || 0);
  run('UPDATE orders SET subtotal=?, discount=?, tax=?, service=?, delivery_fee=?, total=?, cost=? WHERE id=?',
    r2(subtotal), r2(discount), r2(tax), r2(service), r2(delivery_fee), r2(total), r2(cost), orderId);
  return getOrder(orderId);
}

function getOrder(orderId, rid) {
  const o = rid
    ? get(`SELECT o.*, t.name AS table_name, u.name AS user_name, c.name AS cust_name, c.points AS cust_points
           FROM orders o LEFT JOIN tables t ON t.id=o.table_id LEFT JOIN users u ON u.id=o.user_id LEFT JOIN customers c ON c.id=o.customer_id
           WHERE o.id = ? AND o.restaurant_id = ?`, orderId, rid)
    : get(`SELECT o.*, t.name AS table_name, u.name AS user_name, c.name AS cust_name, c.points AS cust_points
           FROM orders o LEFT JOIN tables t ON t.id=o.table_id LEFT JOIN users u ON u.id=o.user_id LEFT JOIN customers c ON c.id=o.customer_id
           WHERE o.id = ?`, orderId);
  if (!o) return null;
  o.items = all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', orderId).map((i) => ({ ...i, modifiers: JSON.parse(i.modifiers || '[]') }));
  o.payments = all('SELECT * FROM payments WHERE order_id = ? ORDER BY id', orderId);
  o.balance = r2(o.total - o.paid);
  return o;
}

function deductStock(rid, menuItemId, qty, ref, userId, sign = -1) {
  const rec = all('SELECT * FROM recipes WHERE menu_item_id = ? AND restaurant_id = ?', menuItemId, rid);
  for (const x of rec) {
    const change = sign * x.qty * qty;
    run("UPDATE inventory SET qty = qty + ?, updated_at = datetime('now') WHERE id = ?", change, x.inventory_id);
    insert('stock_moves', { restaurant_id: rid, inventory_id: x.inventory_id, change, reason: sign < 0 ? 'sale' : 'void-return', ref, user_id: userId });
  }
}

/** Add items to an order. items: [{menu_item_id, qty, modifiers:[{name,price}], notes}] */
function addItems(rid, orderId, items, userId) {
  const o = get('SELECT * FROM orders WHERE id = ? AND restaurant_id = ?', orderId, rid);
  if (!o) throw new HttpError(404, 'Order not found');
  if (o.status !== 'open') throw new HttpError(400, 'Order is closed');
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'No items');
  for (const it of items) {
    const m = get(`SELECT m.*, c.station FROM menu_items m LEFT JOIN categories c ON c.id = m.category_id
                   WHERE m.id = ? AND m.restaurant_id = ?`, it.menu_item_id, rid);
    if (!m) throw new HttpError(400, 'Unknown menu item');
    if (!m.available) throw new HttpError(400, `${m.name} is currently unavailable`);
    const qty = Math.max(1, Math.min(99, parseInt(it.qty, 10) || 1));
    // only accept modifiers defined on the menu item, with server-side prices
    const allowed = JSON.parse(m.modifiers || '[]');
    const mods = (Array.isArray(it.modifiers) ? it.modifiers : [])
      .map((x) => allowed.find((a) => a.name === (x.name || x)))
      .filter(Boolean)
      .map((a) => ({ name: a.name, price: Number(a.price) || 0 }));
    insert('order_items', {
      order_id: orderId, menu_item_id: m.id, name: m.name, price: m.price, cost: m.cost, qty,
      modifiers: JSON.stringify(mods), notes: String(it.notes || '').slice(0, 200), station: m.station || 'kitchen',
    });
    deductStock(rid, m.id, qty, `order #${o.number}`, userId);
  }
}

function createOrder(rid, data, userId) {
  return tx(() => {
    const type = ['dine_in', 'takeaway', 'delivery'].includes(data.type) ? data.type : 'dine_in';
    let table_id = data.table_id ? Number(data.table_id) : null;
    if (table_id) {
      const t = get('SELECT * FROM tables WHERE id = ? AND restaurant_id = ?', table_id, rid);
      if (!t) throw new HttpError(400, 'Table not found');
      const existing = get("SELECT id FROM orders WHERE table_id = ? AND status = 'open' AND restaurant_id = ?", table_id, rid);
      if (existing) {
        // append to the table's running tab
        addItems(rid, existing.id, data.items, userId);
        const out = recalc(existing.id);
        broadcast(rid, 'order', { id: existing.id, action: 'items' });
        return out;
      }
    }
    let customer_id = data.customer_id ? Number(data.customer_id) : null;
    if (customer_id && !get('SELECT id FROM customers WHERE id = ? AND restaurant_id = ?', customer_id, rid)) customer_id = null;
    const id = insert('orders', {
      restaurant_id: rid, number: nextOrderNumber(rid), type, source: data.source || 'pos',
      table_id: type === 'dine_in' ? table_id : null, customer_id,
      customer_name: data.customer_name || null, customer_phone: data.customer_phone || null, address: data.address || null,
      guests: Math.max(1, parseInt(data.guests, 10) || 1), notes: data.notes || null, user_id: userId || null,
    });
    addItems(rid, id, data.items, userId);
    if (table_id && type === 'dine_in') run("UPDATE tables SET status = 'occupied' WHERE id = ?", table_id);
    const out = recalc(id);
    broadcast(rid, 'order', { id, action: 'created', number: out.number, source: out.source });
    return out;
  });
}

function addPayment(rid, orderId, { method, amount, ref, tip }, userId) {
  return tx(() => {
    const o = get('SELECT * FROM orders WHERE id = ? AND restaurant_id = ?', orderId, rid);
    if (!o) throw new HttpError(404, 'Order not found');
    if (o.status !== 'open') throw new HttpError(400, 'Order already closed');
    if (tip !== undefined && tip !== null && tip !== '') { run('UPDATE orders SET tip = ? WHERE id = ?', r2(Math.max(0, tip)), orderId); recalc(orderId); }
    const fresh = get('SELECT * FROM orders WHERE id = ?', orderId);
    const balance = r2(fresh.total - fresh.paid);
    let amt = r2(amount);
    if (!(amt > 0)) throw new HttpError(400, 'Invalid amount');
    const m = ['cash', 'card', 'upi', 'wallet', 'other'].includes(method) ? method : 'other';
    let change = 0;
    if (amt > balance) { change = r2(amt - balance); amt = balance; }
    if (amt > 0) insert('payments', { restaurant_id: rid, order_id: orderId, method: m, amount: amt, ref: ref || null, user_id: userId });
    run('UPDATE orders SET paid = paid + ? WHERE id = ?', amt, orderId);
    const after = get('SELECT * FROM orders WHERE id = ?', orderId);
    if (r2(after.total - after.paid) <= 0) completeOrder(rid, orderId);
    broadcast(rid, 'order', { id: orderId, action: 'payment' });
    return { order: getOrder(orderId, rid), change };
  });
}

function completeOrder(rid, orderId) {
  const o = get('SELECT * FROM orders WHERE id = ?', orderId);
  const r = get('SELECT * FROM restaurants WHERE id = ?', rid);
  const settings = JSON.parse(r.settings || '{}');
  run("UPDATE orders SET status = 'completed', closed_at = datetime('now') WHERE id = ?", orderId);
  run("UPDATE order_items SET status = 'served' WHERE order_id = ? AND status IN ('new','preparing','ready')", orderId);
  if (o.table_id) {
    const other = get("SELECT id FROM orders WHERE table_id = ? AND status = 'open' AND id != ?", o.table_id, orderId);
    if (!other) run("UPDATE tables SET status = 'cleaning' WHERE id = ?", o.table_id);
  }
  if (o.coupon_code) run('UPDATE coupons SET uses = uses + 1 WHERE restaurant_id = ? AND code = ?', rid, o.coupon_code);
  if (o.customer_id) {
    const rate = Number(settings.loyalty_rate ?? 1); // points per 1 currency unit
    const earned = Math.floor((o.total - o.tip) * rate / 10);
    run(`UPDATE customers SET points = MAX(0, points + ? - ?), visits = visits + 1, total_spent = total_spent + ?, last_visit = datetime('now')
         WHERE id = ?`, earned, o.points_redeemed || 0, o.total, o.customer_id);
  }
}

module.exports = { r2, recalc, getOrder, addItems, createOrder, addPayment, completeOrder, deductStock, couponDiscount, nextOrderNumber };
