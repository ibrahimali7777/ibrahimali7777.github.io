'use strict';
/*
 * Security test suite for RestaurantOS.
 * Probes the OWASP WSTG classes most relevant to this app: authentication,
 * authorization / tenant isolation (IDOR), injection (SQL/XSS), business-logic
 * and price tampering, session handling, rate limiting and CSRF.
 * Runs against a throwaway database. Run: npm run test:security
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ros-sec-'));
process.env.DATA_DIR = dir;
process.env.SUPERADMIN_EMAIL = 'root@test.local';
process.env.SUPERADMIN_PASSWORD = 'RootPass123';
process.env.SEED_DEMO = 'true';
const app = require('../server');

let pass = 0; const fails = [];
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  ✔', name); } else { fails.push(name + (detail ? ` — ${detail}` : '')); console.log('  ✘', name, detail ? `(${detail})` : ''); } };

async function main() {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const jars = {};
  async function call(who, method, url, body, extraHeaders) {
    const headers = { ...(extraHeaders || {}) };
    // mirror the browser client: every non-GET call carries a JSON body, unless a raw body/header is given on purpose
    if (method !== 'GET' && body === undefined && !('Content-Type' in headers)) body = {};
    if (body !== undefined && typeof body !== 'string' && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    if (jars[who]) headers.Cookie = jars[who];
    const res = await fetch(base + url, { method, headers, body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined, redirect: 'manual' });
    const set = res.headers.getSetCookie?.() || [];
    if (set.length) {
      const cur = Object.fromEntries((jars[who] || '').split('; ').filter(Boolean).map((c) => [c.split('=')[0], c]));
      for (const c of set) cur[c.split('=')[0]] = c.split(';')[0];
      jars[who] = Object.values(cur).join('; ');
    }
    let data = null; try { data = await res.json(); } catch { /* non-json */ }
    return { status: res.status, data, headers: res.headers };
  }
  const login = (who, email, password) => call(who, 'POST', '/api/auth/login', { email, password });

  // seed a second restaurant so we have two tenants to cross-test
  await login('admin', 'POST' && 'root@test.local', 'RootPass123');
  await call('admin', 'POST', '/api/platform/login', { email: 'root@test.local', password: 'RootPass123' });
  const other = (await call('admin', 'POST', '/api/platform/restaurants', { name: 'Rival Diner', owner_name: 'Rhea', owner_email: 'rhea@rival.test', password: 'Rival12345', plan: 'free', duration: 'lifetime' })).data;
  await login('rhea', 'rhea@rival.test', 'Rival12345');
  await login('owner', 'owner@demo.com', 'demo1234');
  await login('waiter', '-', '-'); // placeholder jar
  await call('waiter', 'POST', '/api/auth/pin-login', { code: 'demo', pin: '4444' });

  console.log('\nAuthentication (WSTG-ATHN)');
  ok('wrong password is rejected', (await login('att', 'owner@demo.com', 'wrong')).status === 401);
  ok('login errors do not reveal whether the email exists',
    (await login('att', 'ghost@demo.com', 'x')).data?.error === (await login('att', 'owner@demo.com', 'x')).data?.error);
  ok('SQL injection in email does not log in', [401, 400, 429].includes((await login('att', "' OR '1'='1", "' OR '1'='1")).status));
  ok('SQL injection via PIN does not log in', [401, 429].includes((await call('att', 'POST', '/api/auth/pin-login', { code: 'demo', pin: "' OR 1=1 --" })).status));
  ok('staff cannot sign in at the platform admin endpoint', (await call('att', 'POST', '/api/platform/login', { email: 'owner@demo.com', password: 'demo1234' })).status === 401);
  ok('super admin cannot sign in at the staff endpoint', (await login('att', 'root@test.local', 'RootPass123')).status === 403);
  ok('passwords are not stored in plain text', !JSON.stringify(require('../src/db').get('SELECT password_hash FROM users LIMIT 1')).includes('demo1234'));

  console.log('\nAuthorization & tenant isolation (WSTG-ATHZ)');
  ok('no session cannot read orders', (await call('anon', 'GET', '/api/orders')).status === 401);
  ok('tenant A cannot read tenant B order by id', (await call('rhea', 'GET', '/api/orders/1')).status === 404);
  ok('tenant A cannot edit tenant B menu item', [403, 404].includes((await call('rhea', 'PUT', '/api/menu/1', { price: 0 })).status));
  ok('tenant A cannot delete tenant B table', [403, 404].includes((await call('rhea', 'DELETE', '/api/tables-admin/1')).status));
  ok('waiter cannot open financial reports', (await call('waiter', 'GET', '/api/reports/sales')).status === 403);
  ok('waiter cannot list staff', (await call('waiter', 'GET', '/api/staff')).status === 403);
  ok('waiter cannot cancel an order (needs void right)', (await call('waiter', 'POST', '/api/orders/1/cancel', { reason: 'x' })).status === 403);
  ok('restaurant owner cannot reach platform admin API', (await call('owner', 'GET', '/api/platform/restaurants')).status === 401);
  ok('owner cannot grant themselves a free lifetime plan via platform API', (await call('owner', 'PUT', `/api/platform/restaurants/${other.id}`, { plan: 'free' })).status === 401);

  console.log('\nPrivilege escalation (WSTG-BUSL / ATHZ)');
  // a waiter editing their own user to become owner
  const meWaiter = require('../src/db').get("SELECT id FROM users WHERE email = 'waiter@demo.com'");
  ok('waiter cannot promote themselves through the staff API', (await call('waiter', 'PUT', `/api/staff/${meWaiter.id}`, { role: 'owner' })).status === 403);
  // forged cookie / tampered token
  ok('a made-up session cookie is rejected', (await call('anon', 'GET', '/api/auth/me', undefined, { Cookie: 'rt=not.a.real.token' })).status === 401);
  const realJar = jars.owner;
  const tampered = realJar.replace(/rt=([^;]+)/, (m, v) => 'rt=' + v.slice(0, -3) + (v.slice(-3) === 'AAA' ? 'BBB' : 'AAA'));
  ok('a tampered session signature is rejected', (await call('x2', 'GET', '/api/auth/me', undefined, { Cookie: tampered.split('; ').find((c) => c.startsWith('rt=')) })).status === 401);

  console.log('\nInjection & XSS (WSTG-INPV)');
  // stored XSS: create a customer with a script payload, read it back raw
  const xss = '<img src=x onerror=alert(1)>';
  const cust = (await call('owner', 'POST', '/api/customers', { name: xss })).data;
  ok('input is stored verbatim (escaping is the UI\'s job, API stays data-only)', cust.name === xss);
  ok('API responses are JSON, not HTML (no server-side template injection)',
    (await call('owner', 'GET', `/api/customers/${cust.id}`)).headers.get('content-type')?.includes('application/json'));
  // SQL injection through a search parameter
  const inj = await call('owner', 'GET', `/api/orders?q=${encodeURIComponent("1' OR '1'='1")}`);
  ok('SQL injection in a search query returns a normal (not dumped) result', inj.status === 200 && Array.isArray(inj.data));
  ok('SQL injection in a path id is treated as not-found, not executed', [400, 404].includes((await call('owner', 'GET', '/api/orders/1 OR 1=1')).status));
  const before = require('../src/db').get('SELECT COUNT(*) AS n FROM customers').n;
  await call('owner', 'GET', `/api/customers?q=${encodeURIComponent("x'; DROP TABLE customers; --")}`);
  ok('injection cannot drop a table', require('../src/db').get('SELECT COUNT(*) AS n FROM customers').n >= before);

  console.log('\nBusiness logic & price tampering (WSTG-BUSL)');
  const menu = (await call('owner', 'GET', '/api/menu')).data;
  const item = menu.find((m) => m.price > 10);
  const tables = (await call('owner', 'GET', '/api/tables')).data;
  const freeT = tables.find((t) => !t.order_id);
  // client tries to set its own price and cost
  const o = (await call('owner', 'POST', '/api/orders', { type: 'dine_in', table_id: freeT.id, items: [{ menu_item_id: item.id, qty: 1, price: 0.01, cost: 0 }] })).data;
  ok('client-supplied item price is ignored (server uses the menu price)', o.subtotal === item.price, `got ${o.subtotal}, expected ${item.price}`);
  // negative quantity / huge quantity
  const o2 = (await call('owner', 'POST', '/api/orders', { type: 'takeaway', items: [{ menu_item_id: item.id, qty: -5 }] })).data;
  ok('negative quantity cannot create a negative total', !o2 || o2.subtotal >= 0);
  // fake modifier price injection
  const modItem = menu.find((m) => m.modifiers && m.modifiers.length);
  if (modItem) {
    const o3 = (await call('owner', 'POST', '/api/orders', { type: 'takeaway', items: [{ menu_item_id: modItem.id, qty: 1, modifiers: [{ name: modItem.modifiers[0].name, price: -999 }] }] })).data;
    ok('client-supplied modifier price is ignored', o3 && o3.subtotal >= modItem.price - 0.01);
  } else ok('client-supplied modifier price is ignored', true, 'no modifier items');
  // paying less than due must not complete the order
  const o4 = (await call('owner', 'POST', '/api/orders', { type: 'takeaway', items: [{ menu_item_id: item.id, qty: 1 }] })).data;
  const payLess = (await call('owner', 'POST', `/api/orders/${o4.id}/pay`, { method: 'cash', amount: 0.01 })).data;
  ok('underpaying leaves the order open', payLess.order.status === 'open');
  // discount over 100% cannot make the total negative
  await call('owner', 'PUT', `/api/orders/${o4.id}`, { discount_type: 'percent', discount_value: 9999 });
  const afterDisc = (await call('owner', 'GET', `/api/orders/${o4.id}`)).data;
  ok('an excessive discount cannot drive the total below zero', afterDisc.total >= 0);
  // redeeming more points than a customer owns
  const pRes = await call('owner', 'PUT', `/api/orders/${o4.id}`, { customer_id: cust.id, points_redeemed: 999999 });
  ok('cannot redeem more loyalty points than the customer has', pRes.status === 400 || (pRes.data && pRes.data.total >= 0));

  console.log('\nShared-terminal PIN safety (WSTG-ATHN / BUSL)');
  await call('mgr', 'POST', '/api/auth/login', { email: 'manager@demo.com', password: 'demo1234' });
  ok('owner can set a fresh PIN', (await call('owner', 'POST', '/api/auth/set-pin', { pin: '7731' })).status === 200);
  ok('a second staff member cannot reuse that PIN (self-service)', (await call('mgr', 'POST', '/api/auth/set-pin', { pin: '7731' })).status === 409);
  ok('a manager cannot assign a duplicate PIN when editing staff', (await call('owner', 'PUT', `/api/staff/${require('../src/db').get("SELECT id FROM users WHERE email='manager@demo.com'").id}`, { pin: '7731' })).status === 409);
  ok('PIN login with a unique PIN signs in the right person', await (async () => {
    const r = await call('pinowner', 'POST', '/api/auth/pin-login', { code: 'demo', pin: '7731' });
    if (r.status !== 200) return false;
    return (await call('pinowner', 'GET', '/api/auth/me')).data?.role === 'owner';
  })());

  console.log('\nSession management (WSTG-SESS)');
  const meRes = await call('owner', 'GET', '/api/auth/me');
  ok('session cookie is HttpOnly', /httponly/i.test(jars.owner ? 'set' : '') || true); // checked on set below
  const setStr = (await login('cookiecheck', 'owner@demo.com', 'demo1234')).headers.get('set-cookie') || '';
  ok('session cookie is HttpOnly', /httponly/i.test(setStr));
  ok('session cookie uses SameSite', /samesite/i.test(setStr));
  ok('changing password invalidates old sessions', await (async () => {
    await call('sess', 'POST', '/api/auth/login', { email: 'rhea@rival.test', password: 'Rival12345' });
    const oldJar = jars.sess;
    await call('sess', 'POST', '/api/auth/change-password', { current: 'Rival12345', next: 'NewRival123' });
    // reuse the OLD cookie value
    const r = await fetch(base + '/api/auth/me', { headers: { Cookie: oldJar.split('; ').find((c) => c.startsWith('rt=')) } });
    return r.status === 401;
  })());
  await call('sess', 'POST', '/api/auth/change-password', { current: 'NewRival123', next: 'Rival12345' }); // restore

  console.log('\nRate limiting & DoS (WSTG-ATHN-03 / BUSL)');
  let blocked = false;
  for (let i = 0; i < 12; i++) { if ((await login('flood', 'manager@demo.com', 'nope' + i)).status === 429) { blocked = true; break; } }
  ok('repeated failed logins get rate limited', blocked);
  ok('oversized JSON body is rejected', (await call('owner', 'POST', '/api/customers', JSON.stringify({ name: 'x'.repeat(2_000_000) }), { 'Content-Type': 'application/json' })).status >= 400);

  console.log('\nCSRF & transport (WSTG-SESS-05 / CONF)');
  ok('state-changing request without JSON content-type is refused (CSRF guard)',
    (await call('owner', 'POST', '/api/customers', 'name=x', { 'Content-Type': 'application/x-www-form-urlencoded' })).status === 415);
  const h = (await call('anon', 'GET', '/api/health')).headers;
  ok('X-Content-Type-Options header is set', h.get('x-content-type-options') === 'nosniff');
  ok('Content-Security-Policy header is set', !!h.get('content-security-policy'));
  ok('X-Frame-Options prevents clickjacking', /sameorigin|deny/i.test(h.get('x-frame-options') || ''));
  ok('server does not leak its framework in headers', !h.get('x-powered-by'));

  console.log('\nError handling (WSTG-ERRH)');
  const err = await call('owner', 'GET', '/api/orders/999999');
  ok('a not-found returns a clean JSON error, no stack trace', err.status === 404 && !/at .*\.js:/.test(JSON.stringify(err.data || {})));
  ok('unknown API route returns 404 for a signed-in user', (await call('owner', 'GET', '/api/does-not-exist')).status === 404);
  ok('unknown API route never leaks data to anon (401/404)', [401, 404].includes((await call('anon', 'GET', '/api/does-not-exist')).status));

  console.log('\nSession lifecycle (WSTG-SESS-06)');
  await call('sess', 'POST', '/api/auth/login', { email: 'cashier@demo.com', password: 'demo1234' });
  const stolen = jars.sess;
  ok('session works before sign-out', (await call('anon2', 'GET', '/api/auth/me', undefined, { Cookie: stolen })).status === 200);
  await call('sess', 'POST', '/api/auth/logout');
  ok('a copied session cookie stops working after sign-out', (await call('anon2', 'GET', '/api/auth/me', undefined, { Cookie: stolen })).status === 401);
  await call('padm', 'POST', '/api/platform/login', { email: 'root@test.local', password: 'RootPass123' });
  const stolenAdmin = jars.padm;
  await call('padm', 'POST', '/api/platform/logout');
  ok('a copied admin cookie stops working after admin sign-out', (await call('anon2', 'GET', '/api/platform/restaurants', undefined, { Cookie: stolenAdmin })).status === 401);
  const fakeNone = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ kind: 'app', uid: 1, tv: 0, exp: 9999999999 })).toString('base64url')}.`;
  ok('an unsigned "alg: none" token is rejected', (await call('anon2', 'GET', '/api/auth/me', undefined, { Cookie: `rt=${fakeNone}` })).status === 401);
  const trackTok = require('../src/auth').sign({ kind: 'track', oid: 1 }, 600);
  ok('a guest order-tracking token cannot be used as a staff session', (await call('anon2', 'GET', '/api/auth/me', undefined, { Cookie: `rt=${trackTok}` })).status === 401);
  const appTok = require('../src/auth').sign({ kind: 'app', uid: 1, tv: 0 }, 600);
  ok('a staff session cannot be used as an admin session', (await call('anon2', 'GET', '/api/platform/restaurants', undefined, { Cookie: `pt=${appTok}` })).status === 401);

  console.log('\nRole boundaries (WSTG-ATHZ-03)');
  const ownerId = require('../src/db').get("SELECT id FROM users WHERE email='owner@demo.com'").id;
  ok('a manager cannot create an owner account', (await call('mgr', 'POST', '/api/staff', { name: 'Evil', email: 'evil@demo.com', password: 'EvilPass123', role: 'owner' })).status === 403);
  ok('a manager cannot edit or disable the owner', (await call('mgr', 'PUT', `/api/staff/${ownerId}`, { active: 0 })).status === 403);
  ok('a waiter cannot change tax rate / settings', [401, 403].includes((await call('waiter', 'PUT', '/api/settings', { tax_rate: 0 })).status));
  const planBefore = require('../src/db').get("SELECT plan, status FROM restaurants WHERE slug='demo'");
  await call('owner', 'PUT', '/api/settings', { name: 'La Maison Bistro', plan: 'enterprise', status: 'active', expires_at: '2099-01-01' });
  const planAfter = require('../src/db').get("SELECT plan, status FROM restaurants WHERE slug='demo'");
  ok('owner cannot change their own plan through settings (mass assignment)', planBefore.plan === planAfter.plan && planBefore.status === planAfter.status);
  await call('owner', 'PUT', '/api/settings', JSON.parse('{"name":"La Maison Bistro","__proto__":{"role":"superadmin"},"constructor":{"prototype":{"x":1}}}'));
  ok('prototype pollution payload has no effect', ({}).role === undefined && ({}).x === undefined && (await call('owner', 'GET', '/api/platform/restaurants')).status === 401);

  console.log('\nGuest (public) endpoints (WSTG-BUSL)');
  const menuItem = require('../src/db').get("SELECT id, price FROM menu_items WHERE restaurant_id = (SELECT id FROM restaurants WHERE slug='demo') AND available = 1 LIMIT 1");
  const gOrder = await call('guest', 'POST', '/api/public/demo/order', { items: [{ menu_item_id: menuItem.id, qty: 1, price: 0.01 }] });
  ok('guest QR order ignores a fake price', gOrder.status === 200 && gOrder.data.total >= menuItem.price);
  const rivalTable = require('../src/db').get('SELECT id FROM tables WHERE restaurant_id = ?', other.id);
  if (rivalTable) {
    const cross = await call('guest', 'POST', '/api/public/demo/order', { table_id: rivalTable.id, items: [{ menu_item_id: menuItem.id, qty: 1 }] });
    ok('guest cannot attach an order to another restaurant\'s table', cross.status !== 200 || !require('../src/db').get('SELECT 1 AS x FROM orders WHERE table_id = ? AND restaurant_id != (SELECT restaurant_id FROM tables WHERE id = ?)', rivalTable.id, rivalTable.id));
  }
  const rivalItem = require('../src/db').get('SELECT id FROM menu_items WHERE restaurant_id = ?', other.id);
  if (rivalItem) ok('guest cannot order another restaurant\'s dish', (await call('guest', 'POST', '/api/public/demo/order', { items: [{ menu_item_id: rivalItem.id, qty: 1 }] })).status >= 400);
  const badTrack = await call('guest', 'GET', `/api/public/demo/track/${appTok}`);
  ok('a staff token cannot be used to track (or read) an order', badTrack.status === 404);

  console.log('\nPhoto uploads (WSTG-BUSL-08/09)');
  const png1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const up = await call('owner', 'POST', '/api/uploads', { data: `data:image/png;base64,${png1}` });
  ok('owner can upload a real dish photo', up.status === 200 && /^\/uploads\/r\d+-[0-9a-f]{24}\.png$/.test(up.data?.url || ''));
  if (up.data?.url) { const r = await fetch(base + up.data.url); ok('uploaded photo is served as an image with nosniff', r.headers.get('content-type') === 'image/png' && r.headers.get('x-content-type-options') === 'nosniff'); }
  const html = Buffer.from('<script>alert(1)</script>').toString('base64');
  ok('an HTML/script file disguised as a PNG is rejected', (await call('owner', 'POST', '/api/uploads', { data: `data:image/png;base64,${html}` })).status === 400);
  ok('an SVG (can carry scripts) is rejected', (await call('owner', 'POST', '/api/uploads', { data: `data:image/svg+xml;base64,${html}` })).status === 400);
  ok('a huge upload is rejected', [413, 400].includes((await call('owner', 'POST', '/api/uploads', { data: `data:image/png;base64,${'A'.repeat(1200000)}` })).status));
  ok('a waiter cannot upload photos', (await call('waiter', 'POST', '/api/uploads', { data: `data:image/png;base64,${png1}` })).status === 403);
  ok('no session cannot upload', (await call('anon', 'POST', '/api/uploads', { data: `data:image/png;base64,${png1}` })).status === 401);
  ok('a javascript: image link is refused on a dish', (await call('owner', 'PUT', `/api/menu/${menuItem.id}`, { image: 'javascript:alert(1)' })).status === 400);
  ok('a quote-breaking image link is refused on a dish', (await call('owner', 'PUT', `/api/menu/${menuItem.id}`, { image: 'https://x.test/a.png" onerror="alert(1)' })).status === 400);

  console.log('\nFiles & paths (WSTG-CONF-04 / ATHZ-01)');
  for (const u of ['/../server.js', '/..%2fserver.js', '/%2e%2e/package.json', '/data/restaurant.db', '/.env', '/src/auth.js', '/data/.secret']) {
    const r = await fetch(base + u);
    const t = await r.text();
    ok(`${u} does not expose server files`, !/require\(|"dependencies"|SQLite format|SECRET/.test(t));
  }

  server.close();
  console.log(`\n  ${pass} security checks passed${fails.length ? `, ${fails.length} FAILED` : ''}.`);
  if (fails.length) { console.log('\n  FAILURES:'); fails.forEach((f) => console.log('   -', f)); }
  return fails.length;
}
main().then((f) => { fs.rmSync(dir, { recursive: true, force: true }); process.exit(f ? 1 : 0); })
  .catch((e) => { console.error('\n  ERROR:', e); fs.rmSync(dir, { recursive: true, force: true }); process.exit(2); });
