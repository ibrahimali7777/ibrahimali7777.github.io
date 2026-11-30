'use strict';
// Analytics: dashboard KPIs and detailed reports.  ?tz=<minutes east of UTC> shifts day bucketing to local time.
const express = require('express');
const { all, get } = require('../db');
const A = require('../auth');
const { range } = require('./helpers');
const { r2 } = require('../orders');

const router = express.Router();
router.use(A.requireAuth);

const tzMod = (q) => {
  const m = Math.max(-840, Math.min(840, parseInt(q.tz, 10) || 0));
  return `${m >= 0 ? '+' : ''}${m} minutes`;
};
const localDay = (offsetMin) => new Date(Date.now() + offsetMin * 60000).toISOString().slice(0, 10);

router.get('/dashboard', A.requirePerm('dashboard'), (req, res) => {
  const rid = req.rid, tz = tzMod(req.query), off = parseInt(req.query.tz, 10) || 0;
  const today = localDay(off);
  const yesterday = new Date(new Date(today).getTime() - 864e5).toISOString().slice(0, 10);
  const kpi = (day) => get(`SELECT COUNT(*) AS orders, COALESCE(SUM(total),0) AS revenue, COALESCE(SUM(guests),0) AS guests, COALESCE(AVG(total),0) AS avg_ticket
    FROM orders WHERE restaurant_id = ? AND status = 'completed' AND date(created_at, ?) = ?`, rid, tz, day);
  const t = kpi(today), y = kpi(yesterday);
  const open = get("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS v FROM orders WHERE restaurant_id = ? AND status = 'open'", rid);
  const tables = get(`SELECT COUNT(*) AS total, SUM(status = 'occupied') AS occupied FROM tables WHERE restaurant_id = ?`, rid);
  const trend = all(`SELECT date(created_at, ?) AS day, COUNT(*) AS orders, ROUND(SUM(total),2) AS revenue, ROUND(SUM(cost),2) AS cost
    FROM orders WHERE restaurant_id = ? AND status = 'completed' AND created_at >= datetime('now', '-14 days')
    GROUP BY day ORDER BY day`, tz, rid);
  const top = all(`SELECT oi.name, SUM(oi.qty) AS qty, ROUND(SUM(oi.price * oi.qty),2) AS revenue FROM order_items oi JOIN orders o ON o.id = oi.order_id
    WHERE o.restaurant_id = ? AND o.status = 'completed' AND o.created_at >= datetime('now','-7 days') AND oi.status != 'void'
    GROUP BY oi.name ORDER BY qty DESC LIMIT 6`, rid);
  const byType = all(`SELECT type, COUNT(*) AS n, ROUND(SUM(total),2) AS revenue FROM orders WHERE restaurant_id = ? AND status = 'completed'
    AND created_at >= datetime('now','-7 days') GROUP BY type`, rid);
  const hourly = all(`SELECT CAST(strftime('%H', created_at, ?) AS INTEGER) AS hour, COUNT(*) AS n FROM orders WHERE restaurant_id = ? AND status='completed'
    AND created_at >= datetime('now','-28 days') GROUP BY hour ORDER BY hour`, tz, rid);
  const recent = all(`SELECT o.id, o.number, o.type, o.status, o.total, o.created_at, o.source, t.name AS table_name FROM orders o
    LEFT JOIN tables t ON t.id = o.table_id WHERE o.restaurant_id = ? ORDER BY o.id DESC LIMIT 8`, rid);
  const reservations = all(`SELECT r.*, t.name AS table_name FROM reservations r LEFT JOIN tables t ON t.id = r.table_id
    WHERE r.restaurant_id = ? AND r.date = ? AND r.status IN ('pending','confirmed') ORDER BY r.time LIMIT 8`, rid, today);
  const lowStock = all('SELECT id, name, qty, min_qty, unit FROM inventory WHERE restaurant_id = ? AND qty <= min_qty ORDER BY qty LIMIT 6', rid);
  const rating = get("SELECT ROUND(AVG(rating),2) AS avg, COUNT(*) AS n FROM feedback WHERE restaurant_id = ? AND created_at >= datetime('now','-30 days')", rid);
  const kitchen = get(`SELECT SUM(oi.status = 'new') AS queued, SUM(oi.status = 'preparing') AS cooking, SUM(oi.status = 'ready') AS ready
    FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.restaurant_id = ? AND o.status = 'open'`, rid);
  const onShift = all('SELECT u.name, u.role, s.clock_in FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.restaurant_id = ? AND s.clock_out IS NULL', rid);
  res.json({ today: t, yesterday: y, open, tables, trend, top, byType, hourly, recent, reservations, lowStock, rating, kitchen, onShift });
});

router.get('/sales', A.requirePerm('reports'), (req, res) => {
  const rid = req.rid, tz = tzMod(req.query), { from, to } = range(req.query);
  const where = `restaurant_id = ? AND status = 'completed' AND date(created_at, ?) BETWEEN ? AND ?`;
  const P = [rid, tz, from, to];
  const summary = get(`SELECT COUNT(*) AS orders, ROUND(COALESCE(SUM(total),0),2) AS revenue, ROUND(COALESCE(SUM(subtotal),0),2) AS gross,
      ROUND(COALESCE(SUM(discount),0),2) AS discounts, ROUND(COALESCE(SUM(tax),0),2) AS tax, ROUND(COALESCE(SUM(service),0),2) AS service,
      ROUND(COALESCE(SUM(tip),0),2) AS tips, ROUND(COALESCE(SUM(cost),0),2) AS cogs, ROUND(COALESCE(AVG(total),0),2) AS avg_ticket,
      COALESCE(SUM(guests),0) AS guests FROM orders WHERE ${where}`, ...P);
  const expenses = get('SELECT ROUND(COALESCE(SUM(amount),0),2) AS total FROM expenses WHERE restaurant_id = ? AND date BETWEEN ? AND ?', rid, from, to).total;
  const labour = get(`SELECT ROUND(COALESCE(SUM((julianday(COALESCE(s.clock_out, datetime('now'))) - julianday(s.clock_in)) * 24 * u.hourly_rate),0),2) AS cost
    FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.restaurant_id = ? AND date(s.clock_in, ?) BETWEEN ? AND ?`, ...P.slice(0, 1), tz, from, to).cost;
  const netSales = r2(summary.gross - summary.discounts);
  const profit = r2(netSales - summary.cogs - expenses - labour);
  const daily = all(`SELECT date(created_at, ?) AS day, COUNT(*) AS orders, ROUND(SUM(total),2) AS revenue, ROUND(SUM(cost),2) AS cost, ROUND(SUM(discount),2) AS discount
    FROM orders WHERE ${where} GROUP BY day ORDER BY day`, tz, ...P);
  const byCategory = all(`SELECT COALESCE(c.name, 'Uncategorised') AS name, SUM(oi.qty) AS qty, ROUND(SUM(oi.price * oi.qty),2) AS revenue
    FROM order_items oi JOIN orders o ON o.id = oi.order_id LEFT JOIN menu_items m ON m.id = oi.menu_item_id LEFT JOIN categories c ON c.id = m.category_id
    WHERE o.restaurant_id = ? AND o.status = 'completed' AND date(o.created_at, ?) BETWEEN ? AND ? AND oi.status != 'void' GROUP BY c.name ORDER BY revenue DESC`, ...P);
  const byItem = all(`SELECT oi.name, SUM(oi.qty) AS qty, ROUND(SUM(oi.price * oi.qty),2) AS revenue, ROUND(SUM(oi.cost * oi.qty),2) AS cost,
      ROUND(100.0 * (SUM(oi.price*oi.qty) - SUM(oi.cost*oi.qty)) / NULLIF(SUM(oi.price*oi.qty),0), 1) AS margin
    FROM order_items oi JOIN orders o ON o.id = oi.order_id
    WHERE o.restaurant_id = ? AND o.status = 'completed' AND date(o.created_at, ?) BETWEEN ? AND ? AND oi.status != 'void'
    GROUP BY oi.name ORDER BY revenue DESC`, ...P);
  const byPayment = all(`SELECT p.method, COUNT(*) AS n, ROUND(SUM(p.amount),2) AS amount FROM payments p
    WHERE p.restaurant_id = ? AND date(p.created_at, ?) BETWEEN ? AND ? GROUP BY p.method ORDER BY amount DESC`, ...P);
  const byType = all(`SELECT type, COUNT(*) AS n, ROUND(SUM(total),2) AS revenue FROM orders WHERE ${where} GROUP BY type`, ...P);
  const byStaff = all(`SELECT COALESCE(u.name,'—') AS name, u.role, COUNT(*) AS orders, ROUND(SUM(o.total),2) AS revenue, ROUND(SUM(o.tip),2) AS tips, ROUND(AVG(o.total),2) AS avg
    FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE o.restaurant_id = ? AND o.status = 'completed' AND date(o.created_at, ?) BETWEEN ? AND ?
    GROUP BY o.user_id ORDER BY revenue DESC`, ...P);
  const heatmap = all(`SELECT CAST(strftime('%w', created_at, ?) AS INTEGER) AS dow, CAST(strftime('%H', created_at, ?) AS INTEGER) AS hour, COUNT(*) AS n, ROUND(SUM(total),2) AS revenue
    FROM orders WHERE ${where} GROUP BY dow, hour`, tz, tz, ...P);
  const expenseByCat = all('SELECT category, ROUND(SUM(amount),2) AS amount FROM expenses WHERE restaurant_id = ? AND date BETWEEN ? AND ? GROUP BY category ORDER BY amount DESC', rid, from, to);
  const cancelled = get(`SELECT COUNT(*) AS n, ROUND(COALESCE(SUM(total),0),2) AS value FROM orders WHERE restaurant_id = ? AND status IN ('cancelled','refunded') AND date(created_at, ?) BETWEEN ? AND ?`, ...P);
  // menu engineering: popularity vs margin quadrants
  const avgQty = byItem.length ? byItem.reduce((s, i) => s + i.qty, 0) / byItem.length : 0;
  const avgMargin = byItem.length ? byItem.reduce((s, i) => s + (i.margin || 0), 0) / byItem.length : 0;
  const engineering = byItem.map((i) => ({ ...i, class: i.qty >= avgQty ? (i.margin >= avgMargin ? 'Star' : 'Plowhorse') : (i.margin >= avgMargin ? 'Puzzle' : 'Dog') }));
  res.json({ from, to, summary: { ...summary, netSales, expenses, labour, profit }, daily, byCategory, byItem: engineering, byPayment, byType, byStaff, heatmap, expenseByCat, cancelled });
});

router.get('/customers', A.requirePerm('reports'), (req, res) => {
  const rid = req.rid;
  res.json({
    total: get('SELECT COUNT(*) AS n FROM customers WHERE restaurant_id = ?', rid).n,
    newThisMonth: get("SELECT COUNT(*) AS n FROM customers WHERE restaurant_id = ? AND created_at >= datetime('now','-30 days')", rid).n,
    returning: get('SELECT COUNT(*) AS n FROM customers WHERE restaurant_id = ? AND visits > 1', rid).n,
    top: all('SELECT id, name, visits, total_spent, points FROM customers WHERE restaurant_id = ? ORDER BY total_spent DESC LIMIT 10', rid),
    birthdays: all(`SELECT id, name, birthday, phone FROM customers WHERE restaurant_id = ? AND birthday IS NOT NULL
      AND strftime('%m', birthday) = strftime('%m', 'now') ORDER BY strftime('%d', birthday)`, rid),
  });
});

module.exports = router;
