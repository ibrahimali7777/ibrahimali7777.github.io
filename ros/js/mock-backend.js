/*
 * RestaurantOS — static demo backend.
 * Runs entirely in the browser: intercepts /api/* fetches and EventSource, and
 * serves them from an in-memory store seeded from window.ROS_SEED and persisted
 * to localStorage. No server, no network. Data lives only in this browser.
 */
(function () {
  'use strict';
  var LS = 'ros-demo-db-v4', SS = 'ros-demo-session', PS = 'ros-demo-psession';
  var DEMO_PW = 'demo1234', ADMIN_PW = 'Admin@12345';
  var ROLE_PIN = { owner: '1111', manager: '2222', cashier: '3333', waiter: '4444', chef: '5555' };
  var PERM = {
    owner: ['*'],
    manager: ['dashboard', 'pos', 'orders', 'tables', 'kitchen', 'menu', 'inventory', 'reservations', 'customers', 'staff', 'coupons', 'expenses', 'reports', 'feedback', 'discount', 'void', 'audit', 'settings.view'],
    cashier: ['dashboard', 'pos', 'orders', 'tables', 'reservations', 'customers', 'discount', 'expenses'],
    waiter: ['pos', 'orders', 'tables', 'reservations', 'customers', 'kitchen'],
    chef: ['kitchen', 'inventory', 'menu.view'],
  };
  var PLANS = {
    trial: { label: 'Free Trial', price: 0, maxStaff: 10, days: 14 },
    free: { label: 'Complimentary (Free)', price: 0, maxStaff: null, days: null },
    starter: { label: 'Starter', price: 29, maxStaff: 10, days: 30 },
    pro: { label: 'Professional', price: 79, maxStaff: 50, days: 30 },
    enterprise: { label: 'Enterprise', price: 199, maxStaff: null, days: 30 },
  };

  var DB;
  try { DB = JSON.parse(localStorage.getItem(LS)); } catch (e) { DB = null; }
  if (!DB) { DB = JSON.parse(JSON.stringify(window.ROS_SEED || {})); DB._pw = {}; DB._pin = {}; }
  DB._pw = DB._pw || {}; DB._pin = DB._pin || {};
  ['restaurants','users','categories','menu_items','suppliers','inventory','recipes','stock_moves','tables','customers','coupons','orders','order_items','payments','reservations','expenses','shifts','feedback','waiter_calls','audit_log'].forEach(function(t){ if(!Array.isArray(DB[t])) DB[t]=[]; });
  function save() { try { localStorage.setItem(LS, JSON.stringify(DB)); } catch (e) { /* quota */ } }
  function getSession() { try { return JSON.parse(localStorage.getItem(SS)); } catch (e) { return null; } }
  function setSession(s) { try { s ? localStorage.setItem(SS, JSON.stringify(s)) : localStorage.removeItem(SS); } catch (e) {} }
  function getPlat() { try { return localStorage.getItem(PS) === '1'; } catch (e) { return false; } }
  function setPlat(v) { try { v ? localStorage.setItem(PS, '1') : localStorage.removeItem(PS); } catch (e) {} }
  window.rosQR = function (text) { return 'data:image/svg+xml;utf8,' + encodeURIComponent(qrSVG(String(text || ''))); };
  window.ROS_RESET = function () { try { localStorage.removeItem(LS); localStorage.removeItem(SS); localStorage.removeItem(PS); } catch (e) {} location.reload(); };

  // ---- helpers -------------------------------------------------------------
  var now = function () { return new Date().toISOString().slice(0, 19).replace('T', ' '); };
  var r2 = function (n) { return Math.round((Number(n) || 0) * 100) / 100; };
  var nextId = function (t) { return (DB[t] || []).reduce(function (m, r) { return Math.max(m, r.id || 0); }, 0) + 1; };
  var byId = function (t, id) { return (DB[t] || []).find(function (r) { return r.id === Number(id); }); };
  var J = function (v, d) { try { return JSON.parse(v); } catch (e) { return d; } };
  function insert(t, obj) { obj.id = nextId(t); if (!('created_at' in obj)) obj.created_at = now(); DB[t].push(obj); return obj.id; }
  function dateOnly(s) { return s ? String(s).slice(0, 10) : ''; }
  function localToday() { var d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function daysAgo(s, n) { return (Date.now() - new Date(String(s).replace(' ', 'T') + 'Z')) / 864e5 <= n; }
  function err(status, error) { return { status: status, data: { error: error } }; }
  function ok(data) { return { status: 200, data: data === undefined ? { ok: true } : data }; }

  function HttpErr(s, m) { this.status = s; this.message = m; }
  function can(role, perm) { var p = PERM[role] || []; if (p.indexOf('*') >= 0 || p.indexOf(perm) >= 0) return true; if (/\.view$/.test(perm) && p.indexOf(perm.slice(0, -5)) >= 0) return true; return false; }
  function restaurantAccess(r) {
    if (!r) return { ok: false, reason: 'Restaurant not found' };
    if (r.status === 'suspended') return { ok: false, reason: 'This restaurant account has been suspended.' };
    if (r.expires_at && new Date(r.expires_at.replace(' ', 'T') + 'Z') < new Date()) return { ok: false, reason: 'This plan has expired. Contact the administrator to renew.' };
    return { ok: true };
  }
  function curUser() { var s = getSession(); return s ? byId('users', s.uid) : null; }
  function curRest() { var u = curUser(); return u ? byId('restaurants', u.restaurant_id) : null; }
  function audit(action, details) { var u = curUser(); DB.audit_log.push({ id: nextId('audit_log'), restaurant_id: u ? u.restaurant_id : null, user_id: u ? u.id : null, user_name: u ? u.name : null, action: action, details: details, ip: 'demo', created_at: now() }); }

  function publicUser(u) {
    var r = byId('restaurants', u.restaurant_id); var s = getSession();
    return {
      id: u.id, name: u.name, email: u.email, role: u.role, impersonatedBy: s && s.imp || null, permissions: PERM[u.role],
      restaurant: r && { id: r.id, name: r.name, slug: r.slug, currency: r.currency, tax_rate: r.tax_rate, service_rate: r.service_rate, plan: r.plan, planLabel: (PLANS[r.plan] || {}).label || r.plan, expires_at: r.expires_at, status: r.status, address: r.address, phone: r.phone, email: r.email, settings: J(r.settings, {}) },
    };
  }

  // ---- order engine --------------------------------------------------------
  function items(oid) { return DB.order_items.filter(function (i) { return i.order_id === oid; }); }
  function liveItems(oid) { return items(oid).filter(function (i) { return i.status !== 'void'; }); }
  function lineTotal(it) { var mods = J(it.modifiers, []); var m = mods.reduce(function (s, x) { return s + (Number(x.price) || 0); }, 0); return (it.price + m) * it.qty; }
  function couponDiscount(rid, code, subtotal) {
    if (!code) return { amount: 0 };
    var c = DB.coupons.find(function (x) { return x.restaurant_id === rid && String(x.code).toUpperCase() === String(code).toUpperCase() && x.active; });
    if (!c) return { amount: 0, error: 'Coupon not found or inactive' };
    if (c.expires_at && new Date(c.expires_at) < new Date()) return { amount: 0, error: 'Coupon expired' };
    if (c.max_uses && c.uses >= c.max_uses) return { amount: 0, error: 'Coupon usage limit reached' };
    if (subtotal < c.min_order) return { amount: 0, error: 'Minimum order of ' + c.min_order + ' required' };
    return { amount: c.type === 'percent' ? subtotal * (c.value / 100) : Math.min(c.value, subtotal), coupon: c };
  }
  function recalc(oid) {
    var o = byId('orders', oid); if (!o) return null; var r = byId('restaurants', o.restaurant_id); var set = J(r.settings, {});
    var its = liveItems(oid);
    var subtotal = its.reduce(function (s, it) { return s + lineTotal(it); }, 0);
    var cost = its.reduce(function (s, it) { return s + it.cost * it.qty; }, 0);
    var discount = 0;
    if (o.discount_type === 'percent') discount += subtotal * (Math.min(o.discount_value, 100) / 100);
    else if (o.discount_type === 'amount') discount += o.discount_value;
    discount += couponDiscount(o.restaurant_id, o.coupon_code, subtotal).amount;
    discount += (o.points_redeemed || 0) * (Number(set.point_value) || 0.1);
    discount = Math.min(discount, subtotal);
    var taxable = subtotal - discount;
    var tax = taxable * (r.tax_rate / 100);
    var service = o.type === 'dine_in' ? taxable * (r.service_rate / 100) : 0;
    var delivery = o.type === 'delivery' ? Number(set.delivery_fee || 0) : 0;
    var total = taxable + tax + service + delivery + (o.tip || 0);
    o.subtotal = r2(subtotal); o.discount = r2(discount); o.tax = r2(tax); o.service = r2(service); o.delivery_fee = r2(delivery); o.total = r2(total); o.cost = r2(cost);
    return o;
  }
  function deductStock(rid, menuItemId, qty, ref, sign) {
    DB.recipes.filter(function (x) { return x.menu_item_id === menuItemId && x.restaurant_id === rid; }).forEach(function (x) {
      var inv = byId('inventory', x.inventory_id); if (!inv) return;
      inv.qty = r2(inv.qty + sign * x.qty * qty); inv.updated_at = now();
      insert('stock_moves', { restaurant_id: rid, inventory_id: inv.id, change: sign * x.qty * qty, reason: sign < 0 ? 'sale' : 'void-return', ref: ref, user_id: (curUser() || {}).id });
    });
  }
  function getOrder(oid, rid) {
    var o = byId('orders', oid); if (!o || (rid && o.restaurant_id !== rid)) return null;
    var t = byId('tables', o.table_id), u = byId('users', o.user_id), c = byId('customers', o.customer_id);
    var out = Object.assign({}, o, { table_name: t && t.name, user_name: u && u.name, cust_name: c && c.name, cust_points: c && c.points });
    out.items = items(oid).sort(function (a, b) { return a.id - b.id; }).map(function (i) { return Object.assign({}, i, { modifiers: J(i.modifiers, []) }); });
    out.payments = DB.payments.filter(function (p) { return p.order_id === oid; });
    out.balance = r2(o.total - o.paid);
    return out;
  }
  function addItems(rid, oid, list) {
    var o = byId('orders', oid); if (!o) throw new HttpErr(404, 'Order not found'); if (o.status !== 'open') throw new HttpErr(400, 'Order is closed');
    if (!Array.isArray(list) || !list.length) throw new HttpErr(400, 'No items');
    list.forEach(function (it) {
      var m = byId('menu_items', it.menu_item_id); if (!m || m.restaurant_id !== rid) throw new HttpErr(400, 'Unknown menu item');
      if (!m.available) throw new HttpErr(400, m.name + ' is currently unavailable');
      var cat = byId('categories', m.category_id);
      var qty = Math.max(1, Math.min(99, parseInt(it.qty, 10) || 1));
      var allowed = J(m.modifiers, []);
      var mods = (Array.isArray(it.modifiers) ? it.modifiers : []).map(function (x) { return allowed.find(function (a) { return a.name === (x.name || x); }); }).filter(Boolean).map(function (a) { return { name: a.name, price: Number(a.price) || 0 }; });
      insert('order_items', { order_id: oid, menu_item_id: m.id, name: m.name, price: m.price, cost: m.cost, qty: qty, modifiers: JSON.stringify(mods), notes: String(it.notes || '').slice(0, 200), station: (cat && cat.station) || 'kitchen', status: 'new', created_at: now(), ready_at: null });
      deductStock(rid, m.id, qty, 'order #' + o.number, -1);
    });
  }
  function nextNumber(rid) { return DB.orders.filter(function (o) { return o.restaurant_id === rid; }).reduce(function (m, o) { return Math.max(m, o.number); }, 1000) + 1; }
  function createOrder(rid, data) {
    var type = ['dine_in', 'takeaway', 'delivery'].indexOf(data.type) >= 0 ? data.type : 'dine_in';
    var table_id = data.table_id ? Number(data.table_id) : null;
    if (table_id) {
      var existing = DB.orders.find(function (o) { return o.table_id === table_id && o.status === 'open' && o.restaurant_id === rid; });
      if (existing) { addItems(rid, existing.id, data.items); recalc(existing.id); save(); emit('order', { id: existing.id, action: 'items' }); return getOrder(existing.id, rid); }
    }
    var cid = data.customer_id ? Number(data.customer_id) : null;
    var id = insert('orders', { restaurant_id: rid, number: nextNumber(rid), type: type, source: data.source || 'pos', table_id: type === 'dine_in' ? table_id : null, customer_id: cid, customer_name: data.customer_name || null, customer_phone: data.customer_phone || null, address: data.address || null, guests: Math.max(1, parseInt(data.guests, 10) || 1), status: 'open', subtotal: 0, discount_type: null, discount_value: 0, coupon_code: null, points_redeemed: 0, discount: 0, tax: 0, service: 0, delivery_fee: 0, tip: 0, total: 0, paid: 0, cost: 0, notes: data.notes || null, user_id: (curUser() || {}).id || null, cancel_reason: null, created_at: now(), closed_at: null });
    addItems(rid, id, data.items);
    if (table_id && type === 'dine_in') { var t = byId('tables', table_id); if (t) t.status = 'occupied'; }
    recalc(id); save(); emit('order', { id: id, action: 'created', number: byId('orders', id).number, source: data.source || 'pos' });
    return getOrder(id, rid);
  }
  function completeOrder(rid, oid) {
    var o = byId('orders', oid), r = byId('restaurants', rid), set = J(r.settings, {});
    o.status = 'completed'; o.closed_at = now();
    items(oid).forEach(function (i) { if (['new', 'preparing', 'ready'].indexOf(i.status) >= 0) i.status = 'served'; });
    if (o.table_id) { var other = DB.orders.find(function (x) { return x.table_id === o.table_id && x.status === 'open' && x.id !== oid; }); if (!other) { var t = byId('tables', o.table_id); if (t) t.status = 'cleaning'; } }
    if (o.coupon_code) { var c = DB.coupons.find(function (x) { return x.restaurant_id === rid && String(x.code).toUpperCase() === String(o.coupon_code).toUpperCase(); }); if (c) c.uses++; }
    if (o.customer_id) { var cust = byId('customers', o.customer_id); if (cust) { var earned = Math.floor((o.total - o.tip) * (Number(set.loyalty_rate == null ? 1 : set.loyalty_rate)) / 10); cust.points = Math.max(0, cust.points + earned - (o.points_redeemed || 0)); cust.visits++; cust.total_spent = r2(cust.total_spent + o.total); cust.last_visit = now(); } }
  }

  var pick = function (b, spec) { var o = {}; Object.keys(spec).forEach(function (k) { if (!(k in (b || {}))) return; var v = b[k], t = spec[k]; if (v === '' && t !== 'str') v = null; if (v == null) { o[k] = null; return; } if (t === 'num') o[k] = Number(v); else if (t === 'int') o[k] = parseInt(v, 10); else if (t === 'bool') o[k] = (v === true || v === 1 || v === '1' || v === 'true') ? 1 : 0; else if (t === 'json') o[k] = JSON.stringify(v); else o[k] = String(v); }); return o; };

  // ---- event bus (EventSource shim) ---------------------------------------
  var bus = new EventTarget();
  function emit(type, data) { try { bus.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data || {}) })); } catch (e) {} }
  window.EventSource = function (url) {
    var self = this; self._subs = []; this.close = function () { self._subs.forEach(function (s) { bus.removeEventListener(s[0], s[1]); }); };
    this.addEventListener = function (type, fn) { bus.addEventListener(type, fn); self._subs.push([type, fn]); };
    setTimeout(function () { if (self.onopen) self.onopen(); }, 0);
  };

  // ---- QR placeholder ------------------------------------------------------
  function qrSVG(text) {
    var n = 25, cells = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var edge = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
      var h = 0; var s = text + ':' + x + ',' + y; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 0xffff;
      var on = edge ? ((x === 0 || x === 6 || y === 0 || y === 6 || (x > 1 && x < 5 && y > 1 && y < 5) || x === n - 1 || x === n - 7 || y === n - 1 || y === n - 7) && !((x > 7) || (y > 7 && x < 7))) : (h % 100 < 48);
      if (on) cells += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" width="240" height="240" shape-rendering="crispEdges"><rect width="' + n + '" height="' + n + '" fill="#fff"/><g fill="#111827">' + cells + '</g></svg>';
  }

  // ---- router --------------------------------------------------------------
  function route(method, path, q, body) {
    try { return handle(method, path, q, body || {}); }
    catch (e) { if (e instanceof HttpErr) return err(e.status, e.message); console.error(e); return err(500, 'Something went wrong in the demo'); }
  }
  function requireUser() { var u = curUser(); if (!u || !u.restaurant_id) throw new HttpErr(401, 'Please sign in'); var a = restaurantAccess(byId('restaurants', u.restaurant_id)); if (!a.ok) throw new HttpErr(402, a.reason); return u; }
  function requirePerm(u, perm) { if (!can(u.role, perm)) throw new HttpErr(403, 'You do not have permission for this action'); }
  function requirePlat() { if (!getPlat()) throw new HttpErr(401, 'Admin sign-in required'); }

  function handle(method, path, q, body) {
    var seg = path.split('/'); var p0 = seg[0];

    // ======= AUTH =======
    if (path === 'auth/login' && method === 'POST') {
      var u = DB.users.find(function (x) { return x.email && x.email.toLowerCase() === String(body.email || '').trim().toLowerCase() && x.role !== 'superadmin'; });
      if (!u || !(DB._pw[u.email] != null ? DB._pw[u.email] === body.password : body.password === DEMO_PW)) return err(401, 'Invalid email or password');
      if (!u.active) return err(403, 'Your account is disabled.');
      var a = restaurantAccess(byId('restaurants', u.restaurant_id)); if (!a.ok) return err(402, a.reason);
      u.last_login = now(); setSession({ uid: u.id }); setPlat(false); save(); return ok();
    }
    if (path === 'auth/pin-login' && method === 'POST') {
      var r = DB.restaurants.find(function (x) { return x.slug === String(body.code || '').trim().toLowerCase(); });
      if (!r) return err(401, 'Invalid code or PIN');
      var a2 = restaurantAccess(r); if (!a2.ok) return err(402, a2.reason);
      var cand = DB.users.filter(function (x) { return x.restaurant_id === r.id && x.active && x.role !== 'superadmin'; });
      var matches = cand.filter(function (x) { return (DB._pin[x.id] != null ? DB._pin[x.id] : ROLE_PIN[x.role]) === String(body.pin); });
      if (!matches.length) return err(401, 'Invalid code or PIN');
      if (matches.length > 1) return err(409, 'This PIN is shared by more than one team member.');
      matches[0].last_login = now(); setSession({ uid: matches[0].id }); setPlat(false); save(); return ok();
    }
    if (path === 'auth/signup' && method === 'POST') {
      if (DB.users.find(function (x) { return x.email && x.email.toLowerCase() === String(body.email || '').toLowerCase(); })) return err(409, 'An account with this email already exists');
      if (String(body.password || '').length < 8) return err(400, 'Password must be at least 8 characters');
      var base = String(body.restaurant || 'restaurant').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'restaurant', slug = base, i = 1;
      while (DB.restaurants.find(function (x) { return x.slug === slug; })) slug = base + '-' + (++i);
      var rid = insert('restaurants', { name: String(body.restaurant).slice(0, 80), slug: slug, email: body.email, phone: body.phone || null, address: null, currency: /^[A-Z]{3}$/.test(body.currency || '') ? body.currency : 'USD', tax_rate: 8, service_rate: 0, plan: 'trial', status: 'active', expires_at: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 19).replace('T', ' '), max_staff: null, granted_by: null, admin_notes: null, settings: JSON.stringify({ receipt_footer: 'Thank you!', loyalty_rate: 1, point_value: 0.1, delivery_fee: 3 }), created_at: now() });
      var uid = insert('users', { restaurant_id: rid, name: body.name, email: String(body.email).trim(), role: 'owner', phone: body.phone || null, hourly_rate: 0, active: 1, token_version: 0, last_login: now(), created_at: now() });
      DB._pw[body.email] = body.password; seedDefaults(rid); setSession({ uid: uid }); setPlat(false); save(); return ok();
    }
    if (path === 'auth/logout' && method === 'POST') { setSession(null); return ok(); }
    if (path === 'auth/me' && method === 'GET') { var u2 = curUser(); if (!u2 || !u2.restaurant_id) return err(401, 'Please sign in'); var a3 = restaurantAccess(byId('restaurants', u2.restaurant_id)); if (!a3.ok) return err(402, a3.reason); return ok(publicUser(u2)); }
    if (path === 'auth/change-password' && method === 'POST') { var cu = requireUser(); if (String(body.next || '').length < 8) return err(400, 'New password must be at least 8 characters'); DB._pw[cu.email] = body.next; save(); return ok(); }
    if (path === 'auth/set-pin' && method === 'POST') {
      var su = requireUser(); if (!/^\d{4,6}$/.test(String(body.pin || ''))) return err(400, 'PIN must be 4–6 digits');
      var clash = DB.users.some(function (x) { return x.restaurant_id === su.restaurant_id && x.id !== su.id && x.active && (DB._pin[x.id] != null ? DB._pin[x.id] : ROLE_PIN[x.role]) === String(body.pin); });
      if (clash) return err(409, 'That PIN is already used by another team member.');
      DB._pin[su.id] = String(body.pin); save(); return ok();
    }

    // ======= PLATFORM =======
    if (p0 === 'platform') return platform(method, seg.slice(1), q, body);

    // ======= PUBLIC (guest) =======
    if (p0 === 'public') return publicApi(method, seg.slice(1), q, body);

    // ======= REPORTS =======
    if (p0 === 'reports') { var ru = requireUser(); if (seg[1] === 'dashboard') { requirePerm(ru, 'dashboard'); return ok(dashboard(ru.restaurant_id)); } if (seg[1] === 'sales') { requirePerm(ru, 'reports'); return ok(salesReport(ru.restaurant_id, q)); } if (seg[1] === 'customers') { requirePerm(ru, 'reports'); return ok(custReport(ru.restaurant_id)); } return err(404, 'Not found'); }

    // ======= everything else is restaurant-scoped =======
    var user = requireUser(); var rid = user.restaurant_id;
    return app(method, path, seg, q, body, user, rid);
  }

  // ------- restaurant app routes -------
  function app(method, path, seg, q, body, user, rid) {
    var scoped = function (t) { return DB[t].filter(function (x) { return x.restaurant_id === rid; }); };

    if (path === 'notifications') return ok(notifications(user, rid));
    if (path === 'categories' && method === 'GET') return ok(scoped('categories').sort(function (a, b) { return a.sort - b.sort || a.id - b.id; }));

    if (path === 'menu' && method === 'GET') {
      requirePerm(user, 'menu.view');
      var outOf = {}; DB.recipes.filter(function (x) { return x.restaurant_id === rid; }).forEach(function (x) { var inv = byId('inventory', x.inventory_id); if (inv && inv.qty < x.qty) outOf[x.menu_item_id] = 1; });
      return ok(scoped('menu_items').map(function (m) { var c = byId('categories', m.category_id); return Object.assign({}, m, { category_name: c && c.name, station: c && c.station, recipe_count: DB.recipes.filter(function (r) { return r.menu_item_id === m.id; }).length, modifiers: J(m.modifiers, []), out_of_stock: !!outOf[m.id] }); }).sort(function (a, b) { return (byId('categories', a.category_id) || {}).sort - (byId('categories', b.category_id) || {}).sort || a.sort - b.sort; }));
    }
    var mMenuAvail = path.match(/^menu\/(\d+)\/availability$/);
    if (mMenuAvail && method === 'POST') { if (!can(user.role, 'menu') && !can(user.role, 'kitchen')) throw new HttpErr(403, 'Not allowed'); var mi = byId('menu_items', mMenuAvail[1]); if (!mi || mi.restaurant_id !== rid) return err(404, 'Not found'); mi.available = body.available ? 1 : 0; save(); emit('menu', { id: mi.id }); return ok(); }
    var mRecipe = path.match(/^menu\/(\d+)\/recipe$/);
    if (mRecipe) {
      var item = byId('menu_items', mRecipe[1]); if (!item || item.restaurant_id !== rid) return err(404, 'Not found');
      if (method === 'GET') { requirePerm(user, 'menu.view'); return ok(DB.recipes.filter(function (x) { return x.menu_item_id === item.id; }).map(function (x) { var inv = byId('inventory', x.inventory_id); return Object.assign({}, x, { name: inv && inv.name, unit: inv && inv.unit, cost_per_unit: inv && inv.cost_per_unit }); })); }
      if (method === 'PUT') { requirePerm(user, 'menu'); DB.recipes = DB.recipes.filter(function (x) { return x.menu_item_id !== item.id; }); (body.lines || []).forEach(function (l) { if (byId('inventory', l.inventory_id) && Number(l.qty) > 0) insert('recipes', { restaurant_id: rid, menu_item_id: item.id, inventory_id: Number(l.inventory_id), qty: Number(l.qty) }); }); if (body.updateCost) { var c = DB.recipes.filter(function (x) { return x.menu_item_id === item.id; }).reduce(function (s, x) { var inv = byId('inventory', x.inventory_id); return s + x.qty * (inv ? inv.cost_per_unit : 0); }, 0); item.cost = r2(c); } save(); return ok(); }
    }
    if (p0eq('menu') && method === 'POST' && path === 'menu') { requirePerm(user, 'menu'); var d = pick(body, { name: 'str', description: 'str', price: 'num', cost: 'num', category_id: 'int', image: 'str', veg: 'bool', spicy: 'bool', popular: 'bool', available: 'bool', prep_time: 'int', modifiers: 'json', sort: 'int' }); if (!d.name) return err(400, 'Name is required'); d.restaurant_id = rid; var id = insert('menu_items', d); save(); return ok(byId('menu_items', id)); }
    var mMenuId = path.match(/^menu\/(\d+)$/);
    if (mMenuId && method === 'PUT') { requirePerm(user, 'menu'); var row = byId('menu_items', mMenuId[1]); if (!row || row.restaurant_id !== rid) return err(404, 'Not found'); Object.assign(row, pick(body, { name: 'str', description: 'str', price: 'num', cost: 'num', category_id: 'int', image: 'str', veg: 'bool', spicy: 'bool', popular: 'bool', available: 'bool', prep_time: 'int', modifiers: 'json', sort: 'int' })); save(); emit('menu', { id: row.id }); return ok(row); }
    if (mMenuId && method === 'DELETE') { requirePerm(user, 'menu'); DB.menu_items = DB.menu_items.filter(function (x) { return !(x.id === Number(mMenuId[1]) && x.restaurant_id === rid); }); save(); return ok(); }

    // categories-admin crud
    if (path === 'categories-admin' && method === 'POST') { requirePerm(user, 'menu'); var cd = pick(body, { name: 'str', icon: 'str', station: 'str', sort: 'int' }); cd.restaurant_id = rid; var cid = insert('categories', cd); save(); return ok(byId('categories', cid)); }
    var mCat = path.match(/^categories-admin\/(\d+)$/);
    if (mCat && method === 'PUT') { requirePerm(user, 'menu'); var cr = byId('categories', mCat[1]); if (!cr || cr.restaurant_id !== rid) return err(404, 'Not found'); Object.assign(cr, pick(body, { name: 'str', icon: 'str', station: 'str', sort: 'int' })); save(); return ok(cr); }
    if (mCat && method === 'DELETE') { requirePerm(user, 'menu'); DB.categories = DB.categories.filter(function (x) { return !(x.id === Number(mCat[1]) && x.restaurant_id === rid); }); save(); return ok(); }

    // tables
    if (path === 'tables' && method === 'GET') {
      var today = localToday();
      return ok(scoped('tables').sort(function (a, b) { return a.id - b.id; }).map(function (t) {
        var o = DB.orders.find(function (x) { return x.table_id === t.id && x.status === 'open'; });
        var resv = scoped('reservations').filter(function (r) { return r.table_id === t.id && r.date === today && ['confirmed', 'pending'].indexOf(r.status) >= 0; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; });
        return Object.assign({}, t, { order_id: o && o.id, order_number: o && o.number, order_total: o && o.total, guests: o && o.guests, order_started: o && o.created_at, ready_items: o ? items(o.id).filter(function (i) { return i.status === 'ready'; }).length : 0, calls: DB.waiter_calls.filter(function (w) { return w.table_id === t.id && !w.resolved; }).length, reservations: resv });
      }));
    }
    if (path === 'tables-admin' && method === 'POST') { requirePerm(user, 'settings'); var td = pick(body, { name: 'str', seats: 'int', area: 'str', shape: 'str', x: 'int', y: 'int' }); if (!td.name) return err(400, 'name is required'); td.restaurant_id = rid; td.status = 'free'; var tid = insert('tables', td); save(); return ok(byId('tables', tid)); }
    var mTA = path.match(/^tables-admin\/(\d+)$/);
    if (mTA && method === 'PUT') { requirePerm(user, 'settings'); var tr = byId('tables', mTA[1]); if (!tr || tr.restaurant_id !== rid) return err(404, 'Not found'); Object.assign(tr, pick(body, { name: 'str', seats: 'int', area: 'str', shape: 'str', x: 'int', y: 'int' })); save(); return ok(tr); }
    if (mTA && method === 'DELETE') { requirePerm(user, 'settings'); DB.tables = DB.tables.filter(function (x) { return !(x.id === Number(mTA[1]) && x.restaurant_id === rid); }); save(); return ok(); }
    var mTStatus = path.match(/^tables\/(\d+)\/status$/);
    if (mTStatus && method === 'POST') { requirePerm(user, 'tables'); var t2 = byId('tables', mTStatus[1]); if (!t2 || t2.restaurant_id !== rid) return err(404, 'Not found'); t2.status = ['free', 'occupied', 'reserved', 'cleaning'].indexOf(body.status) >= 0 ? body.status : 'free'; save(); emit('table', { id: t2.id }); return ok(); }
    if (path === 'tables/layout' && method === 'POST') { requirePerm(user, 'tables'); (body.tables || []).forEach(function (t) { var row = byId('tables', t.id); if (row && row.restaurant_id === rid) { row.x = Math.max(0, t.x | 0); row.y = Math.max(0, t.y | 0); } }); save(); return ok(); }
    var mTMove = path.match(/^tables\/(\d+)\/move$/);
    if (mTMove && method === 'POST') { requirePerm(user, 'tables'); var from = byId('tables', mTMove[1]), to = byId('tables', body.to); if (!from || !to) return err(404, 'Table not found'); if (DB.orders.find(function (o) { return o.table_id === to.id && o.status === 'open'; })) return err(400, 'Table ' + to.name + ' already has an open order'); DB.orders.filter(function (o) { return o.table_id === from.id && o.status === 'open'; }).forEach(function (o) { o.table_id = to.id; }); to.status = 'occupied'; from.status = 'cleaning'; save(); emit('table', {}); return ok(); }
    if (path === 'waiter-calls' && method === 'GET') return ok(scoped('waiter_calls').filter(function (w) { return !w.resolved; }).map(function (w) { var t = byId('tables', w.table_id); return Object.assign({}, w, { table_name: t && t.name }); }).reverse());
    var mWC = path.match(/^waiter-calls\/(\d+)\/resolve$/);
    if (mWC && method === 'POST') { var w = byId('waiter_calls', mWC[1]); if (w && w.restaurant_id === rid) w.resolved = 1; save(); emit('call', {}); return ok(); }

    // orders
    if (path === 'orders' && method === 'GET') { requirePerm(user, 'orders'); return ok(ordersList(rid, q)); }
    if (path === 'orders' && method === 'POST') { requirePerm(user, 'pos'); var o = createOrder(rid, Object.assign({}, body, { source: 'pos' })); audit('order.create', 'Order #' + o.number); save(); return ok(o); }
    var mO = path.match(/^orders\/(\d+)$/);
    if (mO && method === 'GET') { if (!can(user.role, 'orders') && !can(user.role, 'kitchen')) throw new HttpErr(403, 'Not allowed'); var o = getOrder(Number(mO[1]), rid); if (!o) return err(404, 'Order not found'); return ok(o); }
    if (mO && method === 'PUT') { requirePerm(user, 'pos'); return ok(updateOrder(Number(mO[1]), rid, body, user)); }
    var mOItems = path.match(/^orders\/(\d+)\/items$/);
    if (mOItems && method === 'POST') { requirePerm(user, 'pos'); addItems(rid, Number(mOItems[1]), body.items); var o = recalc(Number(mOItems[1])); save(); emit('order', { id: o.id, action: 'items' }); return ok(getOrder(o.id, rid)); }
    var mVoid = path.match(/^orders\/(\d+)\/items\/(\d+)\/void$/);
    if (mVoid && method === 'POST') { requirePerm(user, 'pos'); var o = byId('orders', mVoid[1]); if (!o || o.restaurant_id !== rid || o.status !== 'open') return err(400, 'Order not open'); var it = byId('order_items', mVoid[2]); if (!it || it.order_id !== o.id || it.status === 'void') return err(404, 'Item not found'); if (it.status !== 'new' && !can(user.role, 'void')) return err(403, 'Manager approval required to void an item already in preparation'); if (it.status === 'new' && it.menu_item_id) deductStock(rid, it.menu_item_id, it.qty, 'void #' + o.number, 1); it.status = 'void'; recalc(o.id); save(); audit('order.void_item', 'Voided ' + it.qty + '× ' + it.name); emit('order', { id: o.id, action: 'void' }); return ok(getOrder(o.id, rid)); }
    var mPay = path.match(/^orders\/(\d+)\/pay$/);
    if (mPay && method === 'POST') { requirePerm(user, 'pos'); return ok(payOrder(Number(mPay[1]), rid, body)); }
    var mCancel = path.match(/^orders\/(\d+)\/cancel$/);
    if (mCancel && method === 'POST') { requirePerm(user, 'void'); var o = byId('orders', mCancel[1]); if (!o || o.restaurant_id !== rid || o.status !== 'open') return err(400, 'Only open orders can be cancelled'); items(o.id).filter(function (i) { return i.status === 'new'; }).forEach(function (i) { if (i.menu_item_id) deductStock(rid, i.menu_item_id, i.qty, 'cancel #' + o.number, 1); }); o.status = 'cancelled'; o.cancel_reason = String(body.reason || '').slice(0, 200); o.closed_at = now(); items(o.id).forEach(function (i) { if (i.status !== 'served') i.status = 'void'; }); if (o.table_id && !DB.orders.find(function (x) { return x.table_id === o.table_id && x.status === 'open'; })) { var t = byId('tables', o.table_id); if (t) t.status = 'free'; } save(); audit('order.cancel', 'Order #' + o.number + ' cancelled'); emit('order', { id: o.id, action: 'cancelled' }); return ok(); }
    var mRefund = path.match(/^orders\/(\d+)\/refund$/);
    if (mRefund && method === 'POST') { requirePerm(user, 'void'); var o = byId('orders', mRefund[1]); if (!o || o.restaurant_id !== rid || o.status !== 'completed') return err(400, 'Only completed orders can be refunded'); var amt = r2(Math.min(o.paid, Number(body.amount) || o.paid)); insert('payments', { restaurant_id: rid, order_id: o.id, method: body.method || 'cash', amount: -amt, ref: 'REFUND: ' + (body.reason || ''), user_id: user.id, created_at: now() }); o.paid = r2(o.paid - amt); if (amt >= o.paid + amt) o.status = 'refunded'; save(); audit('order.refund', 'Refunded ' + amt + ' on #' + o.number); return ok(getOrder(o.id, rid)); }
    var mSplit = path.match(/^orders\/(\d+)\/split$/);
    if (mSplit && method === 'POST') { requirePerm(user, 'pos'); var o = byId('orders', mSplit[1]); if (!o || o.restaurant_id !== rid || o.status !== 'open') return err(400, 'Order not open'); var ids = (body.item_ids || []).map(Number); if (!ids.length) return err(400, 'Select items to split'); var nid = insert('orders', { restaurant_id: rid, number: nextNumber(rid), type: o.type, source: o.source, table_id: o.table_id, customer_id: null, guests: 1, status: 'open', subtotal: 0, discount_value: 0, points_redeemed: 0, discount: 0, tax: 0, service: 0, delivery_fee: 0, tip: 0, total: 0, paid: 0, cost: 0, user_id: user.id, notes: 'Split from #' + o.number, created_at: now() }); ids.forEach(function (iid) { var it = byId('order_items', iid); if (it && it.order_id === o.id) it.order_id = nid; }); recalc(o.id); var n = recalc(nid); save(); emit('order', { id: nid, action: 'split' }); return ok(getOrder(nid, rid)); }

    // kitchen
    if (path === 'kitchen' && method === 'GET') { requirePerm(user, 'kitchen'); return ok(kitchen(rid)); }
    var mKItem = path.match(/^kitchen\/items\/(\d+)$/);
    if (mKItem && method === 'POST') { requirePerm(user, 'kitchen'); var it = byId('order_items', mKItem[1]); if (!it) return err(404, 'Item not found'); var o = byId('orders', it.order_id); if (!o || o.restaurant_id !== rid) return err(404, 'Item not found'); var st = ['new', 'preparing', 'ready', 'served'].indexOf(body.status) >= 0 ? body.status : 'preparing'; it.status = st; if (st === 'ready') it.ready_at = now(); save(); emit('kitchen', { order_id: o.id, status: st, number: o.number }); return ok(); }
    var mKOrder = path.match(/^kitchen\/orders\/(\d+)$/);
    if (mKOrder && method === 'POST') { requirePerm(user, 'kitchen'); var o = byId('orders', mKOrder[1]); if (!o || o.restaurant_id !== rid) return err(404, 'Not found'); var st = ['preparing', 'ready', 'served'].indexOf(body.status) >= 0 ? body.status : 'ready'; var from = st === 'served' ? ['ready', 'preparing', 'new'] : st === 'ready' ? ['new', 'preparing'] : ['new']; items(o.id).forEach(function (i) { if (from.indexOf(i.status) >= 0) { i.status = st; if (st === 'ready') i.ready_at = now(); } }); save(); emit('kitchen', { order_id: o.id, status: st, number: o.number }); return ok(); }

    // inventory
    if (path === 'inventory' && method === 'GET') { requirePerm(user, 'inventory'); return ok(scoped('inventory').map(function (i) { var s = byId('suppliers', i.supplier_id); return Object.assign({}, i, { supplier_name: s && s.name, used_in: DB.recipes.filter(function (r) { return r.inventory_id === i.id; }).length }); }).sort(function (a, b) { return (b.qty <= b.min_qty) - (a.qty <= a.min_qty) || (a.name < b.name ? -1 : 1); })); }
    if (path === 'inventory' && method === 'POST') { requirePerm(user, 'inventory'); var d = pick(body, { name: 'str', unit: 'str', min_qty: 'num', cost_per_unit: 'num', supplier_id: 'int', qty: 'num' }); if (!d.name) return err(400, 'Name is required'); d.restaurant_id = rid; d.updated_at = now(); var id = insert('inventory', d); save(); return ok(byId('inventory', id)); }
    if (path === 'inventory/moves' && method === 'GET') { requirePerm(user, 'inventory'); return ok(scoped('stock_moves').slice(-300).reverse().map(function (m) { var i = byId('inventory', m.inventory_id), u = byId('users', m.user_id); return Object.assign({}, m, { name: i && i.name, unit: i && i.unit, user_name: u && u.name }); })); }
    var mInv = path.match(/^inventory\/(\d+)$/);
    if (mInv && method === 'PUT') { requirePerm(user, 'inventory'); var row = byId('inventory', mInv[1]); if (!row || row.restaurant_id !== rid) return err(404, 'Not found'); Object.assign(row, pick(body, { name: 'str', unit: 'str', min_qty: 'num', cost_per_unit: 'num', supplier_id: 'int' })); save(); return ok(row); }
    if (mInv && method === 'DELETE') { requirePerm(user, 'inventory'); DB.inventory = DB.inventory.filter(function (x) { return !(x.id === Number(mInv[1]) && x.restaurant_id === rid); }); save(); return ok(); }
    var mInvAdj = path.match(/^inventory\/(\d+)\/adjust$/);
    if (mInvAdj && method === 'POST') { requirePerm(user, 'inventory'); var row = byId('inventory', mInvAdj[1]); if (!row || row.restaurant_id !== rid) return err(404, 'Not found'); var reason = ['purchase', 'waste', 'count', 'transfer', 'adjustment'].indexOf(body.reason) >= 0 ? body.reason : 'adjustment'; var change = Number(body.change); if (reason === 'count') change = Number(body.qty) - row.qty; if (!isFinite(change) || change === 0) return err(400, 'Invalid quantity'); if (reason === 'waste' && change > 0) change = -change; row.qty = r2(row.qty + change); row.updated_at = now(); if (reason === 'purchase' && Number(body.unit_cost) > 0) row.cost_per_unit = Number(body.unit_cost); insert('stock_moves', { restaurant_id: rid, inventory_id: row.id, change: change, reason: reason, ref: body.note || null, user_id: user.id, created_at: now() }); if (reason === 'purchase' && body.record_expense && Number(body.unit_cost) > 0) insert('expenses', { restaurant_id: rid, category: 'Supplies', amount: r2(change * Number(body.unit_cost)), note: 'Purchase: ' + change + ' ' + row.unit + ' ' + row.name, date: localToday(), user_id: user.id, created_at: now() }); save(); return ok(row); }

    // suppliers crud
    if (path === 'suppliers' && method === 'GET') { requirePerm(user, 'inventory'); return ok(scoped('suppliers').sort(function (a, b) { return a.name < b.name ? -1 : 1; })); }
    if (path === 'suppliers' && method === 'POST') { requirePerm(user, 'inventory'); var d = pick(body, { name: 'str', contact: 'str', phone: 'str', email: 'str', notes: 'str' }); if (!d.name) return err(400, 'name is required'); d.restaurant_id = rid; var id = insert('suppliers', d); save(); return ok(byId('suppliers', id)); }
    var mSup = path.match(/^suppliers\/(\d+)$/);
    if (mSup && method === 'PUT') { requirePerm(user, 'inventory'); var row = byId('suppliers', mSup[1]); if (!row || row.restaurant_id !== rid) return err(404, 'Not found'); Object.assign(row, pick(body, { name: 'str', contact: 'str', phone: 'str', email: 'str', notes: 'str' })); save(); return ok(row); }
    if (mSup && method === 'DELETE') { requirePerm(user, 'inventory'); DB.suppliers = DB.suppliers.filter(function (x) { return !(x.id === Number(mSup[1]) && x.restaurant_id === rid); }); save(); return ok(); }

    // reservations
    if (path === 'reservations' && method === 'GET') { requirePerm(user, 'reservations'); var from = /^\d{4}-\d{2}-\d{2}$/.test(q.get('from')) ? q.get('from') : dateOnly(new Date(Date.now() - 864e5).toISOString()); var to = /^\d{4}-\d{2}-\d{2}$/.test(q.get('to')) ? q.get('to') : dateOnly(new Date(Date.now() + 30 * 864e5).toISOString()); return ok(scoped('reservations').filter(function (r) { return r.date >= from && r.date <= to; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.time < b.time ? -1 : 1; }).map(function (r) { var t = byId('tables', r.table_id); return Object.assign({}, r, { table_name: t && t.name }); })); }
    if (path === 'reservations-admin' && method === 'POST') { requirePerm(user, 'reservations'); var d = pick(body, { name: 'str', phone: 'str', email: 'str', party_size: 'int', date: 'str', time: 'str', duration: 'int', table_id: 'int', status: 'str', notes: 'str', customer_id: 'int' }); if (!d.name || !d.date || !d.time) return err(400, 'Name, date and time are required'); d.restaurant_id = rid; d.source = d.source || 'staff'; d.status = d.status || 'confirmed'; var id = insert('reservations', d); save(); emit('reservation', {}); return ok(byId('reservations', id)); }
    var mRes = path.match(/^reservations-admin\/(\d+)$/);
    if (mRes && method === 'PUT') { requirePerm(user, 'reservations'); var row = byId('reservations', mRes[1]); if (!row || row.restaurant_id !== rid) return err(404, 'Not found'); Object.assign(row, pick(body, { name: 'str', phone: 'str', email: 'str', party_size: 'int', date: 'str', time: 'str', duration: 'int', table_id: 'int', status: 'str', notes: 'str' })); save(); emit('reservation', {}); return ok(row); }
    if (mRes && method === 'DELETE') { requirePerm(user, 'reservations'); DB.reservations = DB.reservations.filter(function (x) { return !(x.id === Number(mRes[1]) && x.restaurant_id === rid); }); save(); return ok(); }
    var mSeat = path.match(/^reservations\/(\d+)\/seat$/);
    if (mSeat && method === 'POST') { requirePerm(user, 'reservations'); var r = byId('reservations', mSeat[1]); if (!r || r.restaurant_id !== rid) return err(404, 'Not found'); r.status = 'seated'; if (r.table_id) { var t = byId('tables', r.table_id); if (t) t.status = 'occupied'; } save(); emit('table', {}); return ok(); }

    // customers
    if (path === 'customers' && method === 'GET') { requirePerm(user, 'customers'); var qq = (q.get('q') || '').toLowerCase(); var list = scoped('customers'); if (qq) list = list.filter(function (c) { return [c.name, c.phone, c.email].some(function (v) { return (v || '').toLowerCase().indexOf(qq) >= 0; }); }).slice(0, 50); return ok(list.sort(function (a, b) { return b.total_spent - a.total_spent; })); }
    if (path === 'customers' && method === 'POST') { requirePerm(user, 'customers'); var d = pick(body, { name: 'str', phone: 'str', email: 'str', birthday: 'str', address: 'str', notes: 'str', tags: 'str' }); if (!d.name) return err(400, 'Name is required'); d.restaurant_id = rid; d.points = 0; d.visits = 0; d.total_spent = 0; d.last_visit = null; var id = insert('customers', d); save(); return ok(byId('customers', id)); }
    var mCust = path.match(/^customers\/(\d+)$/);
    if (mCust && method === 'GET') { requirePerm(user, 'customers'); var c = byId('customers', mCust[1]); if (!c || c.restaurant_id !== rid) return err(404, 'Not found'); var co = DB.orders.filter(function (o) { return o.customer_id === c.id; }).sort(function (a, b) { return b.id - a.id; }); var fav = {}; co.forEach(function (o) { liveItems(o.id).forEach(function (i) { fav[i.name] = (fav[i.name] || 0) + i.qty; }); }); return ok(Object.assign({}, c, { orders: co.slice(0, 50).map(function (o) { return { id: o.id, number: o.number, total: o.total, status: o.status, type: o.type, created_at: o.created_at }; }), favorites: Object.keys(fav).map(function (k) { return { name: k, qty: fav[k] }; }).sort(function (a, b) { return b.qty - a.qty; }).slice(0, 5), reservations: scoped('reservations').filter(function (r) { return r.customer_id === c.id || r.phone === c.phone; }).slice(0, 20) })); }
    if (mCust && method === 'PUT') { requirePerm(user, 'customers'); var row = byId('customers', mCust[1]); if (!row || row.restaurant_id !== rid) return err(404, 'Not found'); var d = pick(body, { name: 'str', phone: 'str', email: 'str', birthday: 'str', address: 'str', notes: 'str', tags: 'str' }); if ('points' in body && can(user.role, 'discount')) d.points = Math.max(0, parseInt(body.points, 10) || 0); Object.assign(row, d); save(); return ok(row); }
    if (mCust && method === 'DELETE') { if (!can(user.role, 'discount')) throw new HttpErr(403, 'Not allowed'); DB.customers = DB.customers.filter(function (x) { return !(x.id === Number(mCust[1]) && x.restaurant_id === rid); }); save(); return ok(); }

    // staff
    if (path === 'staff' && method === 'GET') { requirePerm(user, 'staff'); return ok(staffList(rid)); }
    if (path === 'staff' && method === 'POST') { requirePerm(user, 'staff'); if (!body.name || !body.email || !body.password) return err(400, 'Name, email and password are required'); if (['owner', 'manager', 'cashier', 'waiter', 'chef'].indexOf(body.role) < 0) return err(400, 'Invalid role'); if (DB.users.find(function (x) { return x.email && x.email.toLowerCase() === body.email.toLowerCase(); })) return err(409, 'Email already in use'); if (body.pin) { if (!/^\d{4,6}$/.test(body.pin)) return err(400, 'PIN must be 4–6 digits'); if (DB.users.some(function (x) { return x.restaurant_id === rid && (DB._pin[x.id] != null ? DB._pin[x.id] : ROLE_PIN[x.role]) === body.pin; })) return err(409, 'That PIN is already used by another team member.'); } var id = insert('users', { restaurant_id: rid, name: body.name, email: body.email.trim(), role: body.role, phone: body.phone || null, hourly_rate: Number(body.hourly_rate) || 0, active: 1, token_version: 0, last_login: null, created_at: now() }); DB._pw[body.email] = body.password; if (body.pin) DB._pin[id] = body.pin; save(); audit('staff.create', 'Staff "' + body.name + '" added'); return ok({ id: id }); }
    var mStaff = path.match(/^staff\/(\d+)$/);
    if (mStaff && method === 'PUT') { requirePerm(user, 'staff'); var u = byId('users', mStaff[1]); if (!u || u.restaurant_id !== rid) return err(404, 'Not found'); var d = pick(body, { name: 'str', phone: 'str', hourly_rate: 'num', active: 'bool' }); if (body.role) { if (['owner', 'manager', 'cashier', 'waiter', 'chef'].indexOf(body.role) < 0) return err(400, 'Invalid role'); d.role = body.role; } if (u.id === user.id && (d.active === 0 || (d.role && d.role !== u.role))) return err(400, 'You cannot deactivate or change the role of your own account'); if (body.password) { if (String(body.password).length < 8) return err(400, 'Password must be at least 8 characters'); DB._pw[u.email] = body.password; } if (body.pin) { if (!/^\d{4,6}$/.test(body.pin)) return err(400, 'PIN must be 4–6 digits'); if (DB.users.some(function (x) { return x.restaurant_id === rid && x.id !== u.id && (DB._pin[x.id] != null ? DB._pin[x.id] : ROLE_PIN[x.role]) === body.pin; })) return err(409, 'That PIN is already used by another team member.'); DB._pin[u.id] = body.pin; } Object.assign(u, d); save(); audit('staff.update', 'Staff "' + u.name + '" updated'); return ok(); }
    if (mStaff && method === 'DELETE') { requirePerm(user, 'staff'); var u = byId('users', mStaff[1]); if (!u || u.restaurant_id !== rid) return err(404, 'Not found'); if (u.id === user.id) return err(400, 'You cannot delete yourself'); DB.users = DB.users.filter(function (x) { return x.id !== u.id; }); save(); audit('staff.delete', 'Staff "' + u.name + '" removed'); return ok(); }
    if (path === 'shifts/me' && method === 'GET') { var s = scoped('shifts').filter(function (s) { return s.user_id === user.id && !s.clock_out; }).pop(); return ok(s || null); }
    if (path === 'shifts/clock' && method === 'POST') { var open = scoped('shifts').filter(function (s) { return s.user_id === user.id && !s.clock_out; }).pop(); if (open) { open.clock_out = now(); save(); return ok({ clocked: 'out' }); } insert('shifts', { restaurant_id: rid, user_id: user.id, clock_in: now(), clock_out: null, note: null }); save(); return ok({ clocked: 'in' }); }
    if (path === 'shifts' && method === 'GET') { requirePerm(user, 'staff'); return ok(scoped('shifts').slice(-300).reverse().map(function (s) { var u = byId('users', s.user_id); var hrs = ((s.clock_out ? new Date(s.clock_out.replace(' ', 'T') + 'Z') : new Date()) - new Date(s.clock_in.replace(' ', 'T') + 'Z')) / 36e5; return Object.assign({}, s, { name: u && u.name, role: u && u.role, hourly_rate: u && u.hourly_rate, hours: r2(hrs) }); })); }

    // coupons / expenses / feedback / audit
    if (path === 'coupons' && method === 'GET') { requirePerm(user, 'coupons'); return ok(scoped('coupons').sort(function (a, b) { return b.id - a.id; })); }
    if (path === 'coupons' && method === 'POST') { requirePerm(user, 'coupons'); var d = pick(body, { code: 'str', description: 'str', type: 'str', value: 'num', min_order: 'num', max_uses: 'int', expires_at: 'str', active: 'bool' }); if (!d.code || d.value == null) return err(400, 'code and value are required'); d.code = d.code.toUpperCase().replace(/\s+/g, ''); d.restaurant_id = rid; d.uses = 0; var id = insert('coupons', d); save(); return ok(byId('coupons', id)); }
    var mCoup = path.match(/^coupons\/(\d+)$/);
    if (mCoup && method === 'PUT') { requirePerm(user, 'coupons'); var row = byId('coupons', mCoup[1]); if (!row || row.restaurant_id !== rid) return err(404, 'Not found'); var d = pick(body, { code: 'str', description: 'str', type: 'str', value: 'num', min_order: 'num', max_uses: 'int', expires_at: 'str', active: 'bool' }); if (d.code) d.code = d.code.toUpperCase().replace(/\s+/g, ''); Object.assign(row, d); save(); return ok(row); }
    if (mCoup && method === 'DELETE') { requirePerm(user, 'coupons'); DB.coupons = DB.coupons.filter(function (x) { return !(x.id === Number(mCoup[1]) && x.restaurant_id === rid); }); save(); return ok(); }
    if (path === 'expenses' && method === 'GET') { requirePerm(user, 'expenses'); return ok(scoped('expenses').sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id; })); }
    if (path === 'expenses' && method === 'POST') { requirePerm(user, 'expenses'); var d = pick(body, { category: 'str', amount: 'num', note: 'str', date: 'str' }); if (!d.category || d.amount == null || !d.date) return err(400, 'category, amount and date are required'); d.restaurant_id = rid; d.user_id = user.id; var id = insert('expenses', d); save(); return ok(byId('expenses', id)); }
    var mExp = path.match(/^expenses\/(\d+)$/);
    if (mExp && method === 'PUT') { requirePerm(user, 'expenses'); var row = byId('expenses', mExp[1]); if (!row || row.restaurant_id !== rid) return err(404, 'Not found'); Object.assign(row, pick(body, { category: 'str', amount: 'num', note: 'str', date: 'str' })); save(); return ok(row); }
    if (mExp && method === 'DELETE') { requirePerm(user, 'expenses'); DB.expenses = DB.expenses.filter(function (x) { return !(x.id === Number(mExp[1]) && x.restaurant_id === rid); }); save(); return ok(); }
    if (path === 'feedback' && method === 'GET') { requirePerm(user, 'feedback'); return ok(scoped('feedback').sort(function (a, b) { return b.id - a.id; }).slice(0, 300).map(function (f) { var o = byId('orders', f.order_id); return Object.assign({}, f, { number: o && o.number }); })); }
    if (path === 'audit' && method === 'GET') { requirePerm(user, 'audit'); return ok(scoped('audit_log').slice(-500).reverse()); }

    // settings
    if (path === 'settings' && method === 'PUT') { requirePerm(user, 'settings'); var r = byId('restaurants', rid); var d = pick(body, { name: 'str', phone: 'str', email: 'str', address: 'str', currency: 'str', tax_rate: 'num', service_rate: 'num' }); if (body.settings && typeof body.settings === 'object') { var s = J(r.settings, {}); ['receipt_footer', 'loyalty_rate', 'point_value', 'delivery_fee', 'accept_qr_orders', 'accept_online_reservations', 'accent', 'opening_hours', 'tagline', 'wifi', 'kds_sound', 'auto_print'].forEach(function (k) { if (k in body.settings) s[k] = body.settings[k]; }); d.settings = JSON.stringify(s); } Object.assign(r, d); save(); audit('settings.update', 'Settings updated'); return ok(); }

    return err(404, 'Not found');
  }
  function p0eq() { return true; }

  function updateOrder(oid, rid, body, user) {
    var o = byId('orders', oid); if (!o || o.restaurant_id !== rid) throw new HttpErr(404, 'Order not found'); if (o.status !== 'open') throw new HttpErr(400, 'Order is closed');
    var d = pick(body, { notes: 'str', guests: 'int', customer_name: 'str', customer_phone: 'str', address: 'str', tip: 'num' });
    if ('customer_id' in body) { var cid = body.customer_id ? Number(body.customer_id) : null; o.customer_id = cid; if (!cid) o.points_redeemed = 0; }
    if ('discount_type' in body) { if (!can(user.role, 'discount')) throw new HttpErr(403, 'Only managers/cashiers can apply discounts'); var t = ['percent', 'amount'].indexOf(body.discount_type) >= 0 ? body.discount_type : null; o.discount_type = t; o.discount_value = t ? Math.max(0, Number(body.discount_value) || 0) : 0; }
    if ('coupon_code' in body) { var code = body.coupon_code ? String(body.coupon_code).trim() : null; if (code) { var sub = liveItems(o.id).reduce(function (s, i) { return s + i.price * i.qty; }, 0); var c = couponDiscount(rid, code, sub); if (c.error) throw new HttpErr(400, c.error); o.coupon_code = c.coupon.code; } else o.coupon_code = null; }
    if ('points_redeemed' in body) { var pts = Math.max(0, parseInt(body.points_redeemed, 10) || 0); var cu = byId('customers', o.customer_id); if (pts && (!cu || cu.points < pts)) throw new HttpErr(400, 'Customer does not have enough points'); o.points_redeemed = pts; }
    Object.keys(d).forEach(function (k) { if (k === 'tip') o.tip = Math.max(0, d.tip || 0); else o[k] = d[k]; });
    recalc(o.id); save(); emit('order', { id: o.id, action: 'updated' }); return getOrder(o.id, rid);
  }
  function payOrder(oid, rid, body) {
    var o = byId('orders', oid); if (!o || o.restaurant_id !== rid) throw new HttpErr(404, 'Order not found'); if (o.status !== 'open') throw new HttpErr(400, 'Order already closed');
    if (body.tip != null && body.tip !== '') { o.tip = r2(Math.max(0, body.tip)); recalc(o.id); }
    var balance = r2(o.total - o.paid); var amt = r2(body.amount); if (!(amt > 0)) throw new HttpErr(400, 'Invalid amount');
    var m = ['cash', 'card', 'upi', 'wallet', 'other'].indexOf(body.method) >= 0 ? body.method : 'other'; var change = 0;
    if (amt > balance) { change = r2(amt - balance); amt = balance; }
    if (amt > 0) insert('payments', { restaurant_id: rid, order_id: o.id, method: m, amount: amt, ref: body.ref || null, user_id: (curUser() || {}).id, created_at: now() });
    o.paid = r2(o.paid + amt);
    if (r2(o.total - o.paid) <= 0) completeOrder(rid, o.id);
    save(); emit('order', { id: o.id, action: 'payment' }); return { order: getOrder(o.id, rid), change: change };
  }

  function ordersList(rid, q) {
    var status = q.get('status'), type = q.get('type'), qq = (q.get('q') || '').toLowerCase(), date = q.get('date'), limit = Math.min(500, parseInt(q.get('limit'), 10) || 200);
    var list = DB.orders.filter(function (o) { return o.restaurant_id === rid; });
    if (status && status !== 'all') list = list.filter(function (o) { return o.status === status; });
    if (type && type !== 'all') list = list.filter(function (o) { return o.type === type; });
    if (date) list = list.filter(function (o) { return dateOnly(o.created_at) === date; });
    if (qq) list = list.filter(function (o) { var c = byId('customers', o.customer_id), t = byId('tables', o.table_id); return String(o.number).indexOf(qq) >= 0 || (o.customer_name || '').toLowerCase().indexOf(qq) >= 0 || (c && c.name || '').toLowerCase().indexOf(qq) >= 0 || (t && t.name) === q.get('q'); });
    return list.sort(function (a, b) { return b.id - a.id; }).slice(0, limit).map(function (o) { var t = byId('tables', o.table_id), u = byId('users', o.user_id), c = byId('customers', o.customer_id); return Object.assign({}, o, { table_name: t && t.name, user_name: u && u.name, cust_name: c && c.name, item_count: liveItems(o.id).length }); });
  }
  function kitchen(rid) {
    var orders = DB.orders.filter(function (o) { return o.restaurant_id === rid && o.status === 'open' && items(o.id).some(function (i) { return ['new', 'preparing', 'ready'].indexOf(i.status) >= 0; }); }).sort(function (a, b) { return a.created_at < b.created_at ? -1 : 1; }).map(function (o) { var t = byId('tables', o.table_id); return { id: o.id, number: o.number, type: o.type, source: o.source, notes: o.notes, created_at: o.created_at, guests: o.guests, table_name: t && t.name, customer_name: o.customer_name, items: items(o.id).filter(function (i) { return ['new', 'preparing', 'ready'].indexOf(i.status) >= 0; }).map(function (i) { return Object.assign({}, i, { modifiers: J(i.modifiers, []) }); }) }; });
    var done = DB.order_items.filter(function (i) { return i.ready_at && daysAgo(i.ready_at, 1); }); var avg = done.length ? done.reduce(function (s, i) { return s + (new Date(i.ready_at.replace(' ', 'T') + 'Z') - new Date(i.created_at.replace(' ', 'T') + 'Z')) / 60000; }, 0) / done.length : null;
    return { orders: orders, stats: { avg_min: avg, done: done.length } };
  }
  function staffList(rid) {
    return DB.users.filter(function (u) { return u.restaurant_id === rid; }).sort(function (a, b) { return b.active - a.active; }).map(function (u) {
      var sh = DB.shifts.filter(function (s) { return s.user_id === u.id; });
      var onShift = sh.filter(function (s) { return !s.clock_out; }).pop();
      var hoursWeek = sh.filter(function (s) { return daysAgo(s.clock_in, 7); }).reduce(function (t, s) { return t + ((s.clock_out ? new Date(s.clock_out.replace(' ', 'T') + 'Z') : new Date()) - new Date(s.clock_in.replace(' ', 'T') + 'Z')) / 36e5; }, 0);
      var om = DB.orders.filter(function (o) { return o.user_id === u.id && daysAgo(o.created_at, 30); });
      return { id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone, hourly_rate: u.hourly_rate, active: u.active, last_login: u.last_login, created_at: u.created_at, has_pin: DB._pin[u.id] != null || !!ROLE_PIN[u.role] ? 1 : 0, on_shift_since: onShift && onShift.clock_in, hours_week: r2(hoursWeek), orders_month: om.length, sales_month: r2(om.filter(function (o) { return o.status === 'completed'; }).reduce(function (s, o) { return s + o.total; }, 0)) };
    });
  }
  function notifications(user, rid) {
    var n = [];
    if (can(user.role, 'inventory')) DB.inventory.filter(function (i) { return i.restaurant_id === rid && i.qty <= i.min_qty; }).slice(0, 10).forEach(function (i) { n.push({ type: 'stock', level: i.qty <= 0 ? 'danger' : 'warning', text: 'Low stock: ' + i.name + ' (' + r2(i.qty) + ' ' + i.unit + ' left)', link: 'inventory' }); });
    DB.waiter_calls.filter(function (w) { return w.restaurant_id === rid && !w.resolved; }).forEach(function (w) { var t = byId('tables', w.table_id); n.push({ type: 'call', level: 'info', id: w.id, text: 'Table ' + (t && t.name) + (w.type === 'bill' ? ' requested the bill' : ' is calling'), link: 'tables', at: w.created_at }); });
    return n;
  }

  // ------- reports -------
  function completedIn(rid, from, to) { return DB.orders.filter(function (o) { return o.restaurant_id === rid && o.status === 'completed' && dateOnly(o.created_at) >= from && dateOnly(o.created_at) <= to; }); }
  function dashboard(rid) {
    var today = localToday(), yest = new Date(new Date(today).getTime() - 864e5).toISOString().slice(0, 10);
    var kpi = function (day) { var os = DB.orders.filter(function (o) { return o.restaurant_id === rid && o.status === 'completed' && dateOnly(o.created_at) === day; }); return { orders: os.length, revenue: r2(os.reduce(function (s, o) { return s + o.total; }, 0)), guests: os.reduce(function (s, o) { return s + (o.guests || 0); }, 0), avg_ticket: os.length ? os.reduce(function (s, o) { return s + o.total; }, 0) / os.length : 0 }; };
    var open = DB.orders.filter(function (o) { return o.restaurant_id === rid && o.status === 'open'; });
    var tbls = DB.tables.filter(function (t) { return t.restaurant_id === rid; });
    var trend = []; for (var d = 13; d >= 0; d--) { var day = new Date(Date.now() - d * 864e5).toISOString().slice(0, 10); var os = DB.orders.filter(function (o) { return o.restaurant_id === rid && o.status === 'completed' && dateOnly(o.created_at) === day; }); if (os.length) trend.push({ day: day, orders: os.length, revenue: r2(os.reduce(function (s, o) { return s + o.total; }, 0)), cost: r2(os.reduce(function (s, o) { return s + o.cost; }, 0)) }); }
    var w = {}; DB.order_items.forEach(function (i) { var o = byId('orders', i.order_id); if (o && o.restaurant_id === rid && o.status === 'completed' && daysAgo(o.created_at, 7) && i.status !== 'void') { w[i.name] = w[i.name] || { name: i.name, qty: 0, revenue: 0 }; w[i.name].qty += i.qty; w[i.name].revenue += i.price * i.qty; } });
    var top = Object.keys(w).map(function (k) { return w[k]; }).sort(function (a, b) { return b.qty - a.qty; }).slice(0, 6).map(function (x) { return { name: x.name, qty: x.qty, revenue: r2(x.revenue) }; });
    var bt = {}; completedIn(rid, trend[0] ? trend[0].day : today, today).filter(function (o) { return daysAgo(o.created_at, 7); }).forEach(function (o) { bt[o.type] = bt[o.type] || { type: o.type, n: 0, revenue: 0 }; bt[o.type].n++; bt[o.type].revenue += o.total; });
    var byType = Object.keys(bt).map(function (k) { return { type: k, n: bt[k].n, revenue: r2(bt[k].revenue) }; });
    var hourly = []; for (var h = 0; h < 24; h++) hourly.push({ hour: h, n: 0 }); DB.orders.filter(function (o) { return o.restaurant_id === rid && o.status === 'completed' && daysAgo(o.created_at, 28); }).forEach(function (o) { var hr = new Date(o.created_at.replace(' ', 'T') + 'Z').getHours(); hourly[hr].n++; });
    var recent = DB.orders.filter(function (o) { return o.restaurant_id === rid; }).sort(function (a, b) { return b.id - a.id; }).slice(0, 8).map(function (o) { var t = byId('tables', o.table_id); return { id: o.id, number: o.number, type: o.type, status: o.status, total: o.total, created_at: o.created_at, source: o.source, table_name: t && t.name }; });
    var resv = DB.reservations.filter(function (r) { return r.restaurant_id === rid && r.date === today && ['pending', 'confirmed'].indexOf(r.status) >= 0; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; }).slice(0, 8).map(function (r) { var t = byId('tables', r.table_id); return Object.assign({}, r, { table_name: t && t.name }); });
    var low = DB.inventory.filter(function (i) { return i.restaurant_id === rid && i.qty <= i.min_qty; }).sort(function (a, b) { return a.qty - b.qty; }).slice(0, 6);
    var fb = DB.feedback.filter(function (f) { return f.restaurant_id === rid && daysAgo(f.created_at, 30); }); var rating = fb.length ? r2(fb.reduce(function (s, f) { return s + f.rating; }, 0) / fb.length) : null;
    var kit = { queued: 0, cooking: 0, ready: 0 }; DB.order_items.forEach(function (i) { var o = byId('orders', i.order_id); if (o && o.restaurant_id === rid && o.status === 'open') { if (i.status === 'new') kit.queued++; else if (i.status === 'preparing') kit.cooking++; else if (i.status === 'ready') kit.ready++; } });
    var onShift = DB.shifts.filter(function (s) { return s.restaurant_id === rid && !s.clock_out; }).map(function (s) { var u = byId('users', s.user_id); return { name: u && u.name, role: u && u.role, clock_in: s.clock_in }; });
    var days = trend.map(function (t) { return t.day; });
    return { today: kpi(today), yesterday: kpi(yest), open: { n: open.length, v: r2(open.reduce(function (s, o) { return s + o.total; }, 0)) }, tables: { total: tbls.length, occupied: tbls.filter(function (t) { return t.status === 'occupied'; }).length }, trend: trend, top: top, byType: byType, hourly: hourly, recent: recent, reservations: resv, lowStock: low, rating: { avg: rating, n: fb.length }, kitchen: kit, onShift: onShift };
  }
  function salesReport(rid, q) {
    var iso = function (d) { return d.toISOString().slice(0, 10); };
    var to = /^\d{4}-\d{2}-\d{2}$/.test(q.get('to')) ? q.get('to') : iso(new Date());
    var from = /^\d{4}-\d{2}-\d{2}$/.test(q.get('from')) ? q.get('from') : iso(new Date(Date.now() - 29 * 864e5));
    var os = completedIn(rid, from, to);
    var S = function (f) { return r2(os.reduce(function (s, o) { return s + (o[f] || 0); }, 0)); };
    var gross = S('subtotal'), discounts = S('discount'), cogs = S('cost'), revenue = S('total');
    var netSales = r2(gross - discounts);
    var expenses = r2(DB.expenses.filter(function (e) { return e.restaurant_id === rid && e.date >= from && e.date <= to; }).reduce(function (s, e) { return s + e.amount; }, 0));
    var labour = r2(DB.shifts.filter(function (s) { return s.restaurant_id === rid && dateOnly(s.clock_in) >= from && dateOnly(s.clock_in) <= to; }).reduce(function (t, s) { var u = byId('users', s.user_id); return t + ((s.clock_out ? new Date(s.clock_out.replace(' ', 'T') + 'Z') : new Date()) - new Date(s.clock_in.replace(' ', 'T') + 'Z')) / 36e5 * (u ? u.hourly_rate : 0); }, 0));
    var profit = r2(netSales - cogs - expenses - labour);
    var summary = { orders: os.length, revenue: revenue, gross: gross, discounts: discounts, tax: S('tax'), service: S('service'), tips: S('tip'), cogs: cogs, avg_ticket: os.length ? r2(revenue / os.length) : 0, guests: os.reduce(function (s, o) { return s + (o.guests || 0); }, 0), netSales: netSales, expenses: expenses, labour: labour, profit: profit };
    var dmap = {}; os.forEach(function (o) { var d = dateOnly(o.created_at); dmap[d] = dmap[d] || { day: d, orders: 0, revenue: 0, cost: 0, discount: 0 }; dmap[d].orders++; dmap[d].revenue += o.total; dmap[d].cost += o.cost; dmap[d].discount += o.discount; });
    var daily = Object.keys(dmap).sort().map(function (k) { var x = dmap[k]; return { day: k, orders: x.orders, revenue: r2(x.revenue), cost: r2(x.cost), discount: r2(x.discount) }; });
    var catMap = {}, itemMap = {}; os.forEach(function (o) { liveItems(o.id).forEach(function (i) { var m = byId('menu_items', i.menu_item_id), c = m && byId('categories', m.category_id); var cn = (c && c.name) || 'Uncategorised'; catMap[cn] = catMap[cn] || { name: cn, qty: 0, revenue: 0 }; catMap[cn].qty += i.qty; catMap[cn].revenue += i.price * i.qty; var im = itemMap[i.name] = itemMap[i.name] || { name: i.name, qty: 0, revenue: 0, cost: 0 }; im.qty += i.qty; im.revenue += i.price * i.qty; im.cost += i.cost * i.qty; }); });
    var byCategory = Object.keys(catMap).map(function (k) { return { name: k, qty: catMap[k].qty, revenue: r2(catMap[k].revenue) }; }).sort(function (a, b) { return b.revenue - a.revenue; });
    var byItem = Object.keys(itemMap).map(function (k) { var x = itemMap[k]; return { name: x.name, qty: x.qty, revenue: r2(x.revenue), cost: r2(x.cost), margin: x.revenue ? r2(100 * (x.revenue - x.cost) / x.revenue) : 0 }; }).sort(function (a, b) { return b.revenue - a.revenue; });
    var avgQty = byItem.length ? byItem.reduce(function (s, i) { return s + i.qty; }, 0) / byItem.length : 0, avgM = byItem.length ? byItem.reduce(function (s, i) { return s + (i.margin || 0); }, 0) / byItem.length : 0;
    byItem.forEach(function (i) { i.class = i.qty >= avgQty ? (i.margin >= avgM ? 'Star' : 'Plowhorse') : (i.margin >= avgM ? 'Puzzle' : 'Dog'); });
    var payMap = {}; DB.payments.filter(function (p) { return p.restaurant_id === rid && dateOnly(p.created_at) >= from && dateOnly(p.created_at) <= to; }).forEach(function (p) { payMap[p.method] = payMap[p.method] || { method: p.method, n: 0, amount: 0 }; payMap[p.method].n++; payMap[p.method].amount += p.amount; });
    var byPayment = Object.keys(payMap).map(function (k) { return { method: k, n: payMap[k].n, amount: r2(payMap[k].amount) }; }).sort(function (a, b) { return b.amount - a.amount; });
    var typeMap = {}; os.forEach(function (o) { typeMap[o.type] = typeMap[o.type] || { type: o.type, n: 0, revenue: 0 }; typeMap[o.type].n++; typeMap[o.type].revenue += o.total; });
    var byType = Object.keys(typeMap).map(function (k) { return { type: k, n: typeMap[k].n, revenue: r2(typeMap[k].revenue) }; });
    var staffMap = {}; os.forEach(function (o) { var u = byId('users', o.user_id); var key = u ? u.name : '—'; staffMap[key] = staffMap[key] || { name: key, role: u && u.role, orders: 0, revenue: 0, tips: 0 }; staffMap[key].orders++; staffMap[key].revenue += o.total; staffMap[key].tips += o.tip; });
    var byStaff = Object.keys(staffMap).map(function (k) { var x = staffMap[k]; return { name: x.name, role: x.role, orders: x.orders, revenue: r2(x.revenue), tips: r2(x.tips), avg: r2(x.revenue / x.orders) }; }).sort(function (a, b) { return b.revenue - a.revenue; });
    var heat = {}; os.forEach(function (o) { var dt = new Date(o.created_at.replace(' ', 'T') + 'Z'); var k = dt.getDay() + '-' + dt.getHours(); heat[k] = heat[k] || { dow: dt.getDay(), hour: dt.getHours(), n: 0, revenue: 0 }; heat[k].n++; heat[k].revenue += o.total; });
    var heatmap = Object.keys(heat).map(function (k) { return { dow: heat[k].dow, hour: heat[k].hour, n: heat[k].n, revenue: r2(heat[k].revenue) }; });
    var ecat = {}; DB.expenses.filter(function (e) { return e.restaurant_id === rid && e.date >= from && e.date <= to; }).forEach(function (e) { ecat[e.category] = (ecat[e.category] || 0) + e.amount; });
    var expenseByCat = Object.keys(ecat).map(function (k) { return { category: k, amount: r2(ecat[k]) }; }).sort(function (a, b) { return b.amount - a.amount; });
    var canc = DB.orders.filter(function (o) { return o.restaurant_id === rid && ['cancelled', 'refunded'].indexOf(o.status) >= 0 && dateOnly(o.created_at) >= from && dateOnly(o.created_at) <= to; });
    return { from: from, to: to, summary: summary, daily: daily, byCategory: byCategory, byItem: byItem, byPayment: byPayment, byType: byType, byStaff: byStaff, heatmap: heatmap, expenseByCat: expenseByCat, cancelled: { n: canc.length, value: r2(canc.reduce(function (s, o) { return s + o.total; }, 0)) } };
  }
  function custReport(rid) {
    var cs = DB.customers.filter(function (c) { return c.restaurant_id === rid; }); var month = new Date().getMonth() + 1;
    return { total: cs.length, newThisMonth: cs.filter(function (c) { return daysAgo(c.created_at, 30); }).length, returning: cs.filter(function (c) { return c.visits > 1; }).length, top: cs.sort(function (a, b) { return b.total_spent - a.total_spent; }).slice(0, 10), birthdays: cs.filter(function (c) { return c.birthday && Number(c.birthday.slice(5, 7)) === month; }) };
  }

  // ------- platform admin -------
  function platform(method, seg, q, body) {
    var p = seg[0];
    if (p === 'login' && method === 'POST') { if (String(body.email || '').toLowerCase() !== 'admin@restaurantos.app' || body.password !== (DB._pw['admin@restaurantos.app'] || ADMIN_PW)) return err(401, 'Invalid admin credentials'); setPlat(true); return ok(); }
    if (p === 'logout') { setPlat(false); return ok(); }
    requirePlat();
    if (p === 'me') return ok({ id: 0, name: 'Platform Admin', email: 'admin@restaurantos.app' });
    if (p === 'plans') return ok(PLANS);
    if (p === 'stats') return ok(platStats());
    if (p === 'restaurants' && !seg[1] && method === 'GET') return ok(DB.restaurants.map(platRow));
    if (p === 'restaurants' && !seg[1] && method === 'POST') return platCreate(body);
    if (p === 'restaurants' && seg[1]) {
      var r = byId('restaurants', seg[1]); if (!r) return err(404, 'Not found');
      if (seg[2] === 'extend' && method === 'POST') { var days = parseInt(body.days, 10); if (!(days > 0)) return err(400, 'Invalid days'); var base = r.expires_at && new Date(r.expires_at.replace(' ', 'T') + 'Z') > new Date() ? new Date(r.expires_at.replace(' ', 'T') + 'Z') : new Date(); r.expires_at = new Date(base.getTime() + days * 864e5).toISOString().slice(0, 19).replace('T', ' '); save(); return ok({ expires_at: r.expires_at }); }
      if (seg[2] === 'reset-password' && method === 'POST') { var owner = DB.users.find(function (u) { return u.restaurant_id === r.id && u.role === 'owner'; }); if (!owner) return err(404, 'No owner account'); var pw = body.password || Math.random().toString(36).slice(2, 10) + '!'; DB._pw[owner.email] = pw; save(); return ok({ email: owner.email, password: pw }); }
      if (seg[2] === 'impersonate' && method === 'POST') { var owner = DB.users.find(function (u) { return u.restaurant_id === r.id && u.role === 'owner' && u.active; }); if (!owner) return err(404, 'No active owner'); var a = restaurantAccess(r); if (!a.ok) return err(400, 'Cannot open: ' + a.reason); setSession({ uid: owner.id, imp: 1 }); save(); return ok(); }
      if (method === 'PUT') { if (body.name) r.name = String(body.name).slice(0, 80); if (body.plan) { if (!PLANS[body.plan]) return err(400, 'Invalid plan'); r.plan = body.plan; } if ('duration' in body) r.expires_at = computeExpiry(r.plan, body.duration); if ('expires_at' in body) r.expires_at = body.expires_at ? String(body.expires_at).slice(0, 19).replace('T', ' ') : null; if ('max_staff' in body) r.max_staff = body.max_staff ? parseInt(body.max_staff, 10) : null; if ('admin_notes' in body) r.admin_notes = body.admin_notes; if (body.status) { if (['active', 'suspended'].indexOf(body.status) < 0) return err(400, 'Invalid status'); r.status = body.status; } save(); return ok(r); }
      if (method === 'DELETE') { if (body.confirm !== r.slug) return err(400, 'Type the restaurant code "' + r.slug + '" to confirm'); DB.restaurants = DB.restaurants.filter(function (x) { return x.id !== r.id; }); DB.users = DB.users.filter(function (u) { return u.restaurant_id !== r.id; }); save(); return ok(); }
    }
    if (p === 'admins' && !seg[1] && method === 'GET') return ok(DB.users.filter(function (u) { return u.role === 'superadmin'; }).map(function (u) { return { id: u.id, name: u.name, email: u.email, active: u.active, last_login: u.last_login, created_at: u.created_at }; }));
    if (p === 'admins' && !seg[1] && method === 'POST') { if (DB.users.find(function (u) { return u.email && u.email.toLowerCase() === String(body.email || '').toLowerCase(); })) return err(409, 'Email already in use'); var id = insert('users', { restaurant_id: null, name: body.name, email: String(body.email).trim(), role: 'superadmin', active: 1, token_version: 0, last_login: null, created_at: now() }); DB._pw[body.email] = body.password; save(); return ok({ id: id }); }
    if (p === 'admins' && seg[1]) { var u = byId('users', seg[1]); if (!u || u.role !== 'superadmin') return err(404, 'Not found'); if (method === 'PUT') { if (body.name) u.name = body.name; if ('active' in body) u.active = body.active ? 1 : 0; if (body.password) DB._pw[u.email] = body.password; save(); return ok(); } if (method === 'DELETE') { if (DB.users.filter(function (x) { return x.role === 'superadmin'; }).length <= 1) return err(400, 'At least one admin must remain'); DB.users = DB.users.filter(function (x) { return x.id !== u.id; }); save(); return ok(); } }
    if (p === 'audit') return ok([]);
    return err(404, 'Not found');
  }
  function computeExpiry(plan, duration) { if (duration === 'lifetime' || duration == null || duration === '') return null; var days = parseInt(duration, 10); if (!(days > 0)) return null; return new Date(Date.now() + days * 864e5).toISOString().slice(0, 19).replace('T', ' '); }
  function platRow(r) {
    var owner = DB.users.find(function (u) { return u.restaurant_id === r.id && u.role === 'owner'; });
    var o30 = DB.orders.filter(function (o) { return o.restaurant_id === r.id && daysAgo(o.created_at, 30); });
    return { id: r.id, name: r.name, slug: r.slug, email: r.email, phone: r.phone, plan: r.plan, status: r.status, expires_at: r.expires_at, max_staff: r.max_staff, admin_notes: r.admin_notes, created_at: r.created_at, currency: r.currency, owner_name: owner && owner.name, owner_email: owner && owner.email, staff: DB.users.filter(function (u) { return u.restaurant_id === r.id; }).length, orders30: o30.length, revenue30: r2(o30.filter(function (o) { return o.status === 'completed'; }).reduce(function (s, o) { return s + o.total; }, 0)), last_active: DB.users.filter(function (u) { return u.restaurant_id === r.id && u.last_login; }).map(function (u) { return u.last_login; }).sort().pop(), granted_by_name: null };
  }
  function platStats() {
    var rs = DB.restaurants; var live = function (r) { return r.status === 'active' && (!r.expires_at || new Date(r.expires_at.replace(' ', 'T') + 'Z') > new Date()); };
    var byPlan = {}; rs.forEach(function (r) { byPlan[r.plan] = (byPlan[r.plan] || 0) + 1; });
    var sign = {}; rs.filter(function (r) { return daysAgo(r.created_at, 30); }).forEach(function (r) { var d = dateOnly(r.created_at); sign[d] = (sign[d] || 0) + 1; });
    return { restaurants: rs.length, active: rs.filter(live).length, suspended: rs.filter(function (r) { return r.status === 'suspended'; }).length, expired: rs.filter(function (r) { return r.status === 'active' && !live(r); }).length, free: rs.filter(function (r) { return r.plan === 'free'; }).length, trial: rs.filter(function (r) { return r.plan === 'trial'; }).length, mrr: rs.filter(live).reduce(function (s, r) { return s + ((PLANS[r.plan] || {}).price || 0); }, 0), byPlan: byPlan, users: DB.users.filter(function (u) { return u.role !== 'superadmin'; }).length, orders30: DB.orders.filter(function (o) { return daysAgo(o.created_at, 30); }).length, gmv30: r2(DB.orders.filter(function (o) { return o.status === 'completed' && daysAgo(o.created_at, 30); }).reduce(function (s, o) { return s + o.total; }, 0)), signups: Object.keys(sign).sort().map(function (k) { return { day: k, n: sign[k] }; }), expiringSoon: rs.filter(function (r) { return r.expires_at && new Date(r.expires_at.replace(' ', 'T') + 'Z') > new Date() && daysAgo2(r.expires_at); }).map(function (r) { return { id: r.id, name: r.name, plan: r.plan, expires_at: r.expires_at }; }) };
  }
  function daysAgo2(exp) { var d = (new Date(exp.replace(' ', 'T') + 'Z') - new Date()) / 864e5; return d >= 0 && d <= 7; }
  function platCreate(body) {
    if (!body.name || !body.owner_name || !body.owner_email || !body.password) return err(400, 'Restaurant name, owner name, email and password are required');
    if (!PLANS[body.plan]) return err(400, 'Invalid plan');
    if (DB.users.find(function (u) { return u.email && u.email.toLowerCase() === String(body.owner_email).toLowerCase(); })) return err(409, 'A user with this email already exists');
    var base = String(body.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'restaurant', slug = base, i = 1;
    while (DB.restaurants.find(function (x) { return x.slug === slug; })) slug = base + '-' + (++i);
    var rid = insert('restaurants', { name: body.name, slug: slug, email: body.owner_email, phone: body.phone || null, address: null, currency: /^[A-Z]{3}$/.test(body.currency || '') ? body.currency : 'USD', tax_rate: 8, service_rate: 0, plan: body.plan, status: 'active', expires_at: computeExpiry(body.plan, body.duration), granted_by: 0, admin_notes: body.notes || null, max_staff: body.max_staff ? parseInt(body.max_staff, 10) : null, settings: JSON.stringify({ receipt_footer: 'Thank you!', loyalty_rate: 1, point_value: 0.1, delivery_fee: 3, accept_qr_orders: true, accept_online_reservations: true }), created_at: now() });
    insert('users', { restaurant_id: rid, name: body.owner_name, email: String(body.owner_email).trim(), role: 'owner', phone: null, hourly_rate: 0, active: 1, token_version: 0, last_login: null, created_at: now() });
    DB._pw[body.owner_email] = body.password;
    if (body.seed_menu !== false) seedDefaults(rid);
    save(); return ok(byId('restaurants', rid));
  }

  // ------- public (guest) -------
  function publicApi(method, seg, q, body) {
    var slug = seg[0]; var r = DB.restaurants.find(function (x) { return x.slug === String(slug).toLowerCase(); });
    if (!r || !restaurantAccess(r).ok) return err(404, 'Restaurant not found');
    var set = J(r.settings, {});
    if (!seg[1] && method === 'GET') {
      var cats = DB.categories.filter(function (c) { return c.restaurant_id === r.id; }).sort(function (a, b) { return a.sort - b.sort; }).map(function (c) { return { id: c.id, name: c.name, icon: c.icon }; });
      var mi = DB.menu_items.filter(function (m) { return m.restaurant_id === r.id && m.available; }).sort(function (a, b) { return a.sort - b.sort; }).map(function (m) { return { id: m.id, category_id: m.category_id, name: m.name, description: m.description, price: m.price, image: m.image, veg: m.veg, spicy: m.spicy, popular: m.popular, prep_time: m.prep_time, modifiers: J(m.modifiers, []) }; });
      var table = q.get('table') ? (function () { var t = byId('tables', q.get('table')); return t && t.restaurant_id === r.id ? { id: t.id, name: t.name } : null; })() : null;
      return ok({ restaurant: { name: r.name, slug: r.slug, currency: r.currency, tax_rate: r.tax_rate, service_rate: r.service_rate, address: r.address, phone: r.phone, tagline: set.tagline || '', opening_hours: set.opening_hours || '', wifi: set.wifi || '', accent: set.accent || '', accept_qr_orders: set.accept_qr_orders !== false, accept_online_reservations: set.accept_online_reservations !== false }, categories: cats, items: mi, table: table });
    }
    if (seg[1] === 'order' && method === 'POST') { if (set.accept_qr_orders === false) return err(403, 'Online ordering is disabled'); var t = body.table_id ? byId('tables', body.table_id) : null; if (!(body.items || []).length) return err(400, 'Your cart is empty'); var o = createOrder(r.id, { type: t ? 'dine_in' : 'takeaway', table_id: t && t.id, source: 'qr', items: body.items, customer_name: body.name || null, customer_phone: body.phone || null, notes: body.notes || null }); return ok({ number: o.number, total: o.total, track: 't' + o.id }); }
    if (seg[1] === 'track' && method === 'GET') { var oid = Number(String(seg[2]).replace(/^t/, '')); var o = getOrder(oid, r.id); if (!o) return err(404, 'Order not found'); return ok({ number: o.number, status: o.status, total: o.total, subtotal: o.subtotal, tax: o.tax, service: o.service, discount: o.discount, created_at: o.created_at, table: o.table_name, items: o.items.filter(function (i) { return i.status !== 'void'; }).map(function (i) { return { name: i.name, qty: i.qty, status: i.status, modifiers: i.modifiers }; }) }); }
    if (seg[1] === 'call' && method === 'POST') { var t = byId('tables', body.table_id); if (!t || t.restaurant_id !== r.id) return err(400, 'Table not found'); var type = body.type === 'bill' ? 'bill' : body.type === 'water' ? 'water' : 'assist'; if (!DB.waiter_calls.find(function (w) { return w.table_id === t.id && !w.resolved && w.type === type; })) insert('waiter_calls', { restaurant_id: r.id, table_id: t.id, type: type, resolved: 0, created_at: now() }); save(); emit('call', { table: t.name, type: type }); return ok(); }
    if (seg[1] === 'reserve' && method === 'POST') { if (set.accept_online_reservations === false) return err(403, 'Online reservations are disabled'); if (!body.name || !body.phone || !body.date || !body.time) return err(400, 'Name, phone, date and time are required'); insert('reservations', { restaurant_id: r.id, name: String(body.name).slice(0, 80), phone: String(body.phone).slice(0, 30), email: body.email || null, party_size: Math.max(1, Math.min(40, parseInt(body.party_size, 10) || 2)), date: body.date, time: body.time, duration: 90, table_id: null, status: 'pending', source: 'online', notes: body.notes || null, created_at: now() }); save(); emit('reservation', { name: body.name }); return ok(); }
    if (seg[1] === 'feedback' && method === 'POST') { var rating = parseInt(body.rating, 10); if (!(rating >= 1 && rating <= 5)) return err(400, 'Rating 1–5 required'); var oid = body.track ? Number(String(body.track).replace(/^t/, '')) : null; insert('feedback', { restaurant_id: r.id, order_id: oid, name: body.name || null, rating: rating, food: clamp(body.food), service: clamp(body.service), ambience: clamp(body.ambience), comment: body.comment || null, created_at: now() }); save(); emit('feedback', { rating: rating }); return ok(); }
    return err(404, 'Not found');
  }
  function clamp(v) { var n = parseInt(v, 10); return n >= 1 && n <= 5 ? n : null; }

  // ------- defaults for a brand-new restaurant (admin-created or signup) -----
  function seedDefaults(rid) {
    var cats = [['Starters', 'salad', 'kitchen'], ['Mains', 'cloche', 'kitchen'], ['Drinks', 'cup', 'bar']];
    var cids = cats.map(function (c, i) { return insert('categories', { restaurant_id: rid, name: c[0], icon: c[1], station: c[2], sort: i }); });
    var items = [[cids[0], 'Garden Salad', 'Mixed leaves, vinaigrette', 9, 2], [cids[0], 'Soup of the Day', 'Chef’s daily soup', 7, 1.5], [cids[1], 'House Burger', 'Beef patty, cheese, fries', 15, 5], [cids[1], 'Grilled Chicken', 'Herb chicken, seasonal veg', 17, 6], [cids[2], 'Soft Drink', 'Choice of soda', 4, 0.6], [cids[2], 'Coffee', 'Freshly brewed', 4, 0.7]];
    items.forEach(function (it, i) { insert('menu_items', { restaurant_id: rid, category_id: it[0], name: it[1], description: it[2], price: it[3], cost: it[4], image: '', veg: 0, spicy: 0, popular: i < 2 ? 1 : 0, available: 1, prep_time: 8, modifiers: '[]', sort: i, created_at: now() }); });
    for (var n = 1; n <= 8; n++) insert('tables', { restaurant_id: rid, name: String(n), seats: n % 3 === 0 ? 6 : 4, area: 'Main Hall', shape: 'square', x: ((n - 1) % 4) * 150 + 30, y: Math.floor((n - 1) / 4) * 140 + 30, status: 'free' });
  }

  // ---- install fetch interceptor ------------------------------------------
  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (input, init) {
    init = init || {};
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!/\/api\//.test(url)) return origFetch ? origFetch(input, init) : Promise.reject(new Error('offline'));
    var u; try { u = new URL(url, location.href); } catch (e) { u = { pathname: url.split('?')[0], searchParams: new URLSearchParams((url.split('?')[1] || '')) }; }
    var apiPath = u.pathname.replace(/^.*?\/api\//, '').replace(/^\/+/, '');
    if (apiPath === 'qr') return Promise.resolve(new Response(qrSVG(u.searchParams.get('text') || ''), { status: 200, headers: { 'Content-Type': 'image/svg+xml' } }));
    if (apiPath === 'health') return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    if (apiPath === 'export') { var u2 = curUser(); var data = u2 ? Object.assign({ exported_at: new Date().toISOString() }, {}) : {}; return Promise.resolve(new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } })); }
    var method = (init.method || 'GET').toUpperCase();
    var body = null; if (init.body) { try { body = JSON.parse(init.body); } catch (e) { body = null; } }
    var res = route(method, apiPath, u.searchParams, body);
    return new Promise(function (resolve) { setTimeout(function () { resolve(new Response(JSON.stringify(res.data == null ? null : res.data), { status: res.status, headers: { 'Content-Type': 'application/json' } })); }, 40); });
  };
})();
