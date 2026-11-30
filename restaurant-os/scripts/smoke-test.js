'use strict';
// End-to-end API smoke test against a fresh temporary database.  Run: npm test
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ros-test-'));
process.env.DATA_DIR = dir;
process.env.SUPERADMIN_EMAIL = 'root@test.local';
process.env.SUPERADMIN_PASSWORD = 'RootPass123';
const app = require('../server');

let passed = 0;
async function main() {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const jar = {};
  async function call(who, method, url, body) {
    const res = await fetch(base + url, {
      method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), Cookie: jar[who] || '' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.getSetCookie?.() || [];
    if (set.length) jar[who] = [...(jar[who] || '').split('; ').filter(Boolean), ...set.map((c) => c.split(';')[0])].reduce((acc, c) => { const k = c.split('=')[0]; return acc.filter((x) => !x.startsWith(k + '=')).concat(c); }, []).join('; ');
    let data = null; try { data = await res.json(); } catch { /* not json */ }
    return { status: res.status, data };
  }
  const ok = (name, cond) => { assert.ok(cond, name); passed++; console.log('  ✔', name); };

  // --- auth & security
  ok('rejects bad password', (await call('x', 'POST', '/api/auth/login', { email: 'owner@demo.com', password: 'nope' })).status === 401);
  ok('CSRF: non-JSON POST is refused', (await fetch(base + '/api/auth/login', { method: 'POST', body: 'email=a' })).status === 415);
  ok('unauthenticated API is 401', (await call('x', 'GET', '/api/orders')).status === 401);
  ok('owner login', (await call('owner', 'POST', '/api/auth/login', { email: 'owner@demo.com', password: 'demo1234' })).status === 200);
  const me = (await call('owner', 'GET', '/api/auth/me')).data;
  ok('me returns restaurant', me.restaurant.slug === 'demo' && me.role === 'owner');
  ok('PIN login works', (await call('waiter', 'POST', '/api/auth/pin-login', { code: 'demo', pin: '4444' })).status === 200);
  ok('waiter cannot open reports', (await call('waiter', 'GET', '/api/reports/sales')).status === 403);
  ok('waiter cannot cancel orders', (await call('waiter', 'POST', '/api/orders/1/cancel', { reason: 'x' })).status === 403);

  // --- POS flow
  const menu = (await call('owner', 'GET', '/api/menu')).data;
  const tables = (await call('owner', 'GET', '/api/tables')).data;
  const free = tables.find((t) => !t.order_id);
  const steak = menu.find((m) => m.name.startsWith('Wagyu'));
  const stockBefore = (await call('owner', 'GET', '/api/inventory')).data.find((i) => i.name === 'Wagyu beef').qty;
  let o = (await call('waiter', 'POST', '/api/orders', { type: 'dine_in', table_id: free.id, guests: 2, items: [{ menu_item_id: steak.id, qty: 2, modifiers: ['Medium', 'Truffle fries', 'Hacked $0 mod'] }] })).data;
  ok('order created with server-side modifier pricing', o.items[0].modifiers.length === 2 && o.subtotal === (steak.price + 5) * 2);
  const stockAfter = (await call('owner', 'GET', '/api/inventory')).data.find((i) => i.name === 'Wagyu beef').qty;
  ok('recipe deducts inventory', Math.abs(stockBefore - stockAfter - 0.6) < 1e-9);
  ok('table becomes occupied', (await call('owner', 'GET', '/api/tables')).data.find((t) => t.id === free.id).status === 'occupied');
  const kds = (await call('owner', 'GET', '/api/kitchen')).data;
  ok('ticket appears on KDS', kds.orders.some((k) => k.id === o.id));
  ok('kitchen bumps order to ready', (await call('owner', 'POST', `/api/kitchen/orders/${o.id}`, { status: 'ready' })).status === 200);
  ok('coupon applies', (o = (await call('owner', 'PUT', `/api/orders/${o.id}`, { coupon_code: 'welcome10' })).data).discount > 0);
  ok('waiter cannot apply manual discount', (await call('waiter', 'PUT', `/api/orders/${o.id}`, { discount_type: 'percent', discount_value: 90 })).status === 403);
  const half = Math.round(o.total / 2 * 100) / 100;
  let pay = (await call('owner', 'POST', `/api/orders/${o.id}/pay`, { method: 'card', amount: half })).data;
  ok('partial payment keeps order open', pay.order.status === 'open' && pay.order.balance > 0);
  pay = (await call('owner', 'POST', `/api/orders/${o.id}/pay`, { method: 'cash', amount: pay.order.balance + 20 })).data;
  ok('final payment completes order with change', pay.order.status === 'completed' && Math.abs(pay.change - 20) < 0.01);
  ok('table set to cleaning after payment', (await call('owner', 'GET', '/api/tables')).data.find((t) => t.id === free.id).status === 'cleaning');

  // --- public QR ordering
  const pub = (await call('guest', 'GET', `/api/public/demo?table=${free.id}`)).data;
  ok('public menu loads', pub.items.length > 5 && pub.table.id === free.id);
  const qr = (await call('guest', 'POST', '/api/public/demo/order', { table_id: free.id, items: [{ menu_item_id: pub.items[0].id, qty: 1 }] })).data;
  ok('guest can order via QR', qr.number > 0 && qr.track);
  ok('guest can track order', (await call('guest', 'GET', `/api/public/demo/track/${qr.track}`)).data.status === 'open');
  ok('guest can call waiter', (await call('guest', 'POST', '/api/public/demo/call', { table_id: free.id, type: 'bill' })).status === 200);
  ok('guest can book table', (await call('guest', 'POST', '/api/public/demo/reserve', { name: 'Test', phone: '123', date: new Date(Date.now() + 864e5).toISOString().slice(0, 10), time: '19:00', party_size: 2 })).status === 200);
  ok('tampered tracking token rejected', (await call('guest', 'GET', `/api/public/demo/track/${qr.track.slice(0, -2)}xx`)).status === 404);

  // --- reports
  const rep = (await call('owner', 'GET', '/api/reports/sales')).data;
  ok('sales report has P&L', rep.summary.revenue > 0 && 'profit' in rep.summary && rep.byItem.length > 0);
  ok('dashboard loads', (await call('owner', 'GET', '/api/reports/dashboard')).data.today.orders >= 1);

  // --- platform admin: grant free access
  ok('restaurant owner cannot use admin API', (await call('owner', 'GET', '/api/platform/restaurants')).status === 401);
  ok('admin login', (await call('admin', 'POST', '/api/platform/login', { email: 'root@test.local', password: 'RootPass123' })).status === 200);
  const created = (await call('admin', 'POST', '/api/platform/restaurants', { name: 'Free Friend Cafe', owner_name: 'Sam', owner_email: 'sam@friend.test', password: 'Friend1234', plan: 'free', duration: 'lifetime' })).data;
  ok('admin grants a free lifetime restaurant', created.plan === 'free' && created.expires_at === null);
  ok('free owner can sign in', (await call('sam', 'POST', '/api/auth/login', { email: 'sam@friend.test', password: 'Friend1234' })).status === 200);
  ok('tenant isolation: cannot read other restaurant order', (await call('sam', 'GET', `/api/orders/${o.id}`)).status === 404);
  await call('admin', 'PUT', `/api/platform/restaurants/${created.id}`, { status: 'suspended' });
  ok('suspended restaurant is locked out', (await call('sam', 'GET', '/api/auth/me')).status === 402);
  await call('admin', 'PUT', `/api/platform/restaurants/${created.id}`, { status: 'active', plan: 'trial', expires_at: '2000-01-01' });
  ok('expired plan is locked out', (await call('sam', 'GET', '/api/auth/me')).status === 402);
  await call('admin', 'POST', `/api/platform/restaurants/${created.id}/extend`, { days: 30 });
  ok('extending restores access', (await call('sam', 'GET', '/api/auth/me')).status === 200);
  ok('impersonation opens restaurant', (await call('admin', 'POST', `/api/platform/restaurants/${created.id}/impersonate`, {})).status === 200 && (await call('admin', 'GET', '/api/auth/me')).data.impersonatedBy);
  ok('platform stats', (await call('admin', 'GET', '/api/platform/stats')).data.restaurants === 2);

  server.close();
  console.log(`\n  ${passed} checks passed ✅\n`);
}
main().then(() => { fs.rmSync(dir, { recursive: true, force: true }); process.exit(0); })
  .catch((e) => { console.error('\n  ✖ FAILED:', e.message, '\n'); fs.rmSync(dir, { recursive: true, force: true }); process.exit(1); });
