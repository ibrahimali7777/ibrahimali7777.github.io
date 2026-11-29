'use strict';
// Adversarial security test: tries common web attacks against a fresh instance and
// asserts the server refuses them.  Categories follow the OWASP Testing Guide (WSTG):
// authentication, authorization, injection, access control, business logic, headers.
//   npm run test:security
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ros-sec-'));
process.env.DATA_DIR = dir;
process.env.SUPERADMIN_EMAIL = 'root@test.local';
process.env.SUPERADMIN_PASSWORD = 'RootPass123';
const app = require('../server');

let pass = 0; const fails = [];
function check(name, cond) { if (cond) { pass++; console.log('  ✔', name); } else { fails.push(name); console.log('  ✘', name); } }

async function main() {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const jar = {};
  async function call(who, method, url, body, headers = {}) {
    const res = await fetch(base + url, {
      method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), Cookie: jar[who] || '', ...headers },
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined, redirect: 'manual',
    });
    const set = res.headers.getSetCookie?.() || [];
    if (set.length) jar[who] = [...(jar[who] || '').split('; ').filter(Boolean), ...set.map((c) => c.split(';')[0])]
      .reduce((acc, c) => { const k = c.split('=')[0]; return acc.filter((x) => !x.startsWith(k + '=')).concat(c); }, []).join('; ');
    let data = null; try { data = await res.json(); } catch { /* not json */ }
    return { status: res.status, data, headers: res.headers };
  }

  // sign in as the different roles we attack with
  await call('owner', 'POST', '/api/auth/login', { email: 'owner@demo.com', password: 'demo1234' });
  await call('waiter', 'POST', '/api/auth/pin-login', { code: 'demo', pin: '4444' });
  await call('admin', 'POST', '/api/platform/login', { email: 'root@test.local', password: 'RootPass123' });

  console.log('\n— Authentication —');
  check('no session is rejected', (await call('anon', 'GET', '/api/orders')).status === 401);
  check('forged cookie value is rejected', (await call('x', 'GET', '/api/auth/me', undefined, { Cookie: 'rt=not.a.real.token' })).status === 401);
  // tamper a real token: flip the last character of the signature
  const realToken = (jar.owner.match(/rt=([^;]+)/) || [])[1];
  const bad = realToken.slice(0, -1) + (realToken.slice(-1) === 'A' ? 'B' : 'A');
  check('tampered token signature is rejected', (await call('x', 'GET', '/api/auth/me', undefined, { Cookie: `rt=${decodeURIComponent(bad)}` })).status === 401);
  // "alg:none" style forgery: craft header+payload with empty signature
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const noneTok = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ kind: 'app', uid: 1, tv: 0, exp: 9999999999 })}.`;
  check('unsigned (alg:none) token is rejected', (await call('x', 'GET', '/api/auth/me', undefined, { Cookie: `rt=${noneTok}` })).status === 401);
  check('platform cookie cannot be used on the app', (await call('x', 'GET', '/api/auth/me', undefined, { Cookie: jar.admin })).status === 401);
  check('app cookie cannot be used on the admin console', (await call('x', 'GET', '/api/platform/stats', undefined, { Cookie: jar.owner })).status === 401);

  console.log('\n— Authorization / privilege escalation —');
  check('waiter cannot read reports', (await call('waiter', 'GET', '/api/reports/sales')).status === 403);
  check('waiter cannot list staff', (await call('waiter', 'GET', '/api/staff')).status === 403);
  check('waiter cannot create staff', (await call('waiter', 'POST', '/api/staff', { name: 'x', email: 'x@x.co', password: 'password12', role: 'manager' })).status === 403);
  check('waiter cannot cancel an order', (await call('waiter', 'POST', '/api/orders/1/cancel', { reason: 'x' })).status === 403);
  check('waiter cannot reach the platform API', (await call('waiter', 'GET', '/api/platform/restaurants')).status === 401);
  // privilege escalation: owner tries to make themselves a superadmin via the staff update
  const me = (await call('owner', 'GET', '/api/auth/me')).data;
  await call('owner', 'PUT', `/api/staff/${me.id}`, { role: 'superadmin' });
  check('cannot self-assign the superadmin role', (await call('owner', 'GET', '/api/auth/me')).data.role === 'owner');

  console.log('\n— Injection —');
  // SQL injection in the login form
  const sqli = await call('x', 'POST', '/api/auth/login', { email: "' OR '1'='1' --", password: "' OR '1'='1" });
  check('SQL injection in login fails', sqli.status === 401);
  // SQL injection in search (parameterised queries should treat it as literal text)
  const search = await call('owner', 'GET', "/api/customers?q=%27%20OR%201%3D1%20--%20");
  check("SQL injection in search returns no rows, doesn't dump the table", Array.isArray(search.data) && search.data.length === 0);
  const search2 = await call('owner', 'GET', "/api/orders?q=1%27%3B%20DROP%20TABLE%20orders%3B%20--");
  check('SQL injection in order search is handled safely', search2.status === 200 && Array.isArray(search2.data));
  // tables still intact after the "drop table" attempt
  check('tables intact after injection attempt', (await call('owner', 'GET', '/api/menu')).data.length > 0);

  console.log('\n— Access control / tenant isolation —');
  // build a second restaurant via the admin console
  const other = (await call('admin', 'POST', '/api/platform/restaurants', { name: 'Rival Diner', owner_name: 'Eve', owner_email: 'eve@rival.test', password: 'EvePass1234', plan: 'free' })).data;
  await call('eve', 'POST', '/api/auth/login', { email: 'eve@rival.test', password: 'EvePass1234' });
  const demoOrder = (await call('owner', 'GET', '/api/orders?limit=1')).data[0];
  check('cannot read another restaurant’s order by id', (await call('eve', 'GET', `/api/orders/${demoOrder.id}`)).status === 404);
  check('cannot void an item on another restaurant’s order', [400, 404].includes((await call('eve', 'POST', `/api/orders/${demoOrder.id}/items/1/void`, {})).status));
  check('cannot delete another restaurant’s menu item', (await call('eve', 'DELETE', '/api/menu/1', {})).status === 404);
  // IDOR on customer detail across tenants
  const demoCust = (await call('owner', 'GET', '/api/customers')).data[0];
  check('cannot read another restaurant’s customer', (await call('eve', 'GET', `/api/customers/${demoCust.id}`)).status === 404);

  console.log('\n— Business logic / price & money tampering —');
  const menu = (await call('owner', 'GET', '/api/menu')).data;
  const item = menu.find((m) => m.available && !m.out_of_stock);
  // client sends its own price/cost — server must ignore and use the real menu price
  const o1 = (await call('owner', 'POST', '/api/orders', { type: 'takeaway', items: [{ menu_item_id: item.id, qty: 1, price: 0.01, cost: 0 }] })).data;
  check('client-supplied price is ignored (server prices the item)', o1.subtotal === item.price);
  // negative / huge quantities
  const o2 = (await call('owner', 'POST', '/api/orders', { type: 'takeaway', items: [{ menu_item_id: item.id, qty: -5 }] })).data;
  check('negative quantity is clamped to a positive', o2 && o2.items.every((i) => i.qty >= 1));
  const o3 = (await call('owner', 'POST', '/api/orders', { type: 'takeaway', items: [{ menu_item_id: item.id, qty: 999999 }] })).data;
  check('absurd quantity is capped', o3 && o3.items.every((i) => i.qty <= 99));
  // discount over 100%
  const o4 = (await call('owner', 'POST', '/api/orders', { type: 'takeaway', items: [{ menu_item_id: item.id, qty: 1 }] })).data;
  const o4d = (await call('owner', 'PUT', `/api/orders/${o4.id}`, { discount_type: 'percent', discount_value: 500 })).data;
  check('discount cannot exceed the subtotal (total stays ≥ 0)', o4d.total >= 0 && o4d.discount <= o4d.subtotal);
  // negative payment must be refused
  check('negative payment amount is refused', (await call('owner', 'POST', `/api/orders/${o4.id}/pay`, { method: 'cash', amount: -100 })).status === 400);
  // redeem more loyalty points than the customer owns
  const cust = (await call('owner', 'POST', '/api/customers', { name: 'Points Tester' })).data;
  const o5 = (await call('owner', 'POST', '/api/orders', { type: 'takeaway', customer_id: cust.id, items: [{ menu_item_id: item.id, qty: 1 }] })).data;
  check('cannot redeem more points than the customer has', (await call('owner', 'PUT', `/api/orders/${o5.id}`, { points_redeemed: 99999 })).status === 400);
  // invalid coupon
  check('unknown coupon is rejected', (await call('owner', 'PUT', `/api/orders/${o5.id}`, { coupon_code: 'DEFINITELYNOTREAL' })).status === 400);

  console.log('\n— Stored XSS / CSV injection (stored safely as data) —');
  const xss = '<img src=x onerror=alert(1)>';
  const made = (await call('owner', 'POST', '/api/menu', { name: xss, price: 5, category_id: menu[0].category_id })).data;
  const back = (await call('owner', 'GET', '/api/menu')).data.find((m) => m.id === made.id);
  check('script payload is stored verbatim as data (frontend escapes on render)', back && back.name === xss);
  await call('owner', 'DELETE', `/api/menu/${made.id}`, {});
  // CSV/formula injection — stored as-is; export is attribute-quoted, and the UI builds CSV with quoting
  const formula = (await call('owner', 'POST', '/api/customers', { name: '=HYPERLINK(1)', phone: '+1' })).data;
  check('formula-style value is stored without being executed server-side', formula && formula.name === '=HYPERLINK(1)');

  console.log('\n— Rate limiting / brute force —');
  let limited = false;
  for (let i = 0; i < 12; i++) { const r = await call('bf', 'POST', '/api/auth/login', { email: 'owner@demo.com', password: 'wrong' + i }); if (r.status === 429) limited = true; }
  check('repeated failed logins get rate-limited (429)', limited);

  console.log('\n— Session invalidation —');
  // changing a password must invalidate existing sessions (token_version bump)
  await call('eve', 'POST', '/api/auth/change-password', { current: 'EvePass1234', next: 'EveNewPass123' });
  // the admin reset of eve's password should log eve out everywhere; simulate by resetting via platform
  await call('admin', 'POST', `/api/platform/restaurants/${other.id}/reset-password`, {});
  check('admin password reset invalidates the owner’s old session', (await call('eve', 'GET', '/api/auth/me')).status === 401);

  console.log('\n— Transport / headers & payload limits —');
  const h = (await call('x', 'GET', '/login')).headers;
  check('X-Content-Type-Options is set', h.get('x-content-type-options') === 'nosniff');
  check('Content-Security-Policy is set', !!h.get('content-security-policy'));
  check('X-Frame-Options is set', !!h.get('x-frame-options'));
  check('server banner (x-powered-by) is hidden', !h.get('x-powered-by'));
  check('non-JSON POST to the API is refused (CSRF/content-type guard)', (await call('owner', 'POST', '/api/orders', 'raw=1', { 'Content-Type': 'text/plain' })).status === 415);
  const big = (await call('owner', 'POST', '/api/orders', JSON.stringify({ notes: 'A'.repeat(2 * 1024 * 1024) }), { 'Content-Type': 'application/json' }));
  check('oversized request body is rejected', big.status === 413 || big.status === 400);
  check('health endpoint is reachable without auth', (await call('x', 'GET', '/api/health')).status === 200);

  server.close();
  console.log(`\n  ${pass} security checks passed, ${fails.length} failed.`);
  if (fails.length) { console.log('  Failed:\n   - ' + fails.join('\n   - ')); process.exitCode = 1; }
}
main().then(() => fs.rmSync(dir, { recursive: true, force: true }))
  .catch((e) => { console.error('\n  error running security test:', e); fs.rmSync(dir, { recursive: true, force: true }); process.exit(1); });
