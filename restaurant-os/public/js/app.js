// Restaurant app shell: auth, navigation, live events, notifications, shift clock.
import { api, $, $$, on, esc, icon, toast, fail, setCurrency, setOrg, initials, avatarColor, toggleTheme, timeAgo, beep, fmtDate, modal, countUp } from './core.js';

const NAV = [
  { sec: 'Operations' },
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', perm: 'dashboard' },
  { id: 'pos', label: 'Point of Sale', icon: 'pos', perm: 'pos' },
  { id: 'orders', label: 'Orders', icon: 'orders', perm: 'orders', badge: 'open' },
  { id: 'tables', label: 'Floor & Tables', icon: 'chair', perm: 'tables' },
  { id: 'kitchen', label: 'Kitchen Display', icon: 'kitchen', perm: 'kitchen', badge: 'kitchen' },
  { id: 'reservations', label: 'Reservations', icon: 'reservations', perm: 'reservations' },
  { sec: 'Management' },
  { id: 'menu', label: 'Menu', icon: 'menu', perm: 'menu.view' },
  { id: 'inventory', label: 'Inventory', icon: 'inventory', perm: 'inventory' },
  { id: 'customers', label: 'Customers & Loyalty', icon: 'customers', perm: 'customers' },
  { id: 'staff', label: 'Staff & Shifts', icon: 'staff', perm: 'staff' },
  { id: 'coupons', label: 'Promotions', icon: 'coupons', perm: 'coupons' },
  { id: 'expenses', label: 'Expenses', icon: 'expenses', perm: 'expenses' },
  { sec: 'Insights' },
  { id: 'reports', label: 'Reports & Analytics', icon: 'reports', perm: 'reports' },
  { id: 'feedback', label: 'Guest Feedback', icon: 'feedback', perm: 'feedback' },
  { id: 'audit', label: 'Activity Log', icon: 'audit', perm: 'audit' },
  { id: 'settings', label: 'Settings', icon: 'settings', perm: 'settings.view' },
];

export const state = { user: null, restaurant: null, view: null, listeners: new Set() };

export function can(perm) {
  const p = state.user?.permissions || [];
  if (p.includes('*') || p.includes(perm)) return true;
  if (perm.endsWith('.view') && p.includes(perm.slice(0, -5))) return true;
  return false;
}
/** Subscribe to live server events while a view is mounted. */
export const live = (fn) => { state.listeners.add(fn); return () => state.listeners.delete(fn); };
export const navigate = (hash) => { location.hash = hash; };

api.onUnauthorized = () => { if (!location.pathname.startsWith('/login')) location.href = '/login'; };

async function boot() {
  try {
    const me = await api('auth/me');
    state.user = me; state.restaurant = me.restaurant;
    setCurrency(me.restaurant.currency); setOrg(me.restaurant.name);
  } catch (e) {
    if (e.status === 402) return renderBlocked(e.message);
    location.href = '/login'; return;
  }
  renderShell();
  connectEvents();
  window.addEventListener('hashchange', route);
  route();
  refreshBadges();
  setInterval(refreshBadges, 30000);
}

function renderBlocked(msg) {
  $('#root').innerHTML = `<div style="display:grid;place-items:center;min-height:100vh;padding:20px"><div class="card" style="max-width:460px;padding:30px;text-align:center">
    <div class="kpi" style="align-items:center"><div class="ico" style="width:54px;height:54px;background:var(--amber-soft);color:var(--amber)">${icon('lock')}</div></div>
    <h2>Access paused</h2><p class="muted">${esc(msg)}</p><button class="btn" id="out">Sign out</button></div></div>`;
  $('#out').onclick = async () => { await api('auth/logout', { method: 'POST', body: {} }); location.href = '/login'; };
}

function renderShell() {
  const u = state.user, r = state.restaurant;
  const expDays = r.expires_at ? Math.ceil((new Date(r.expires_at.replace(' ', 'T') + 'Z') - new Date()) / 864e5) : null;
  $('#root').innerHTML = `
  <div class="shell">
    <aside class="sidebar" id="sidebar">
      <div class="brand"><div class="brand-logo">${icon('menu')}</div><div style="min-width:0"><div class="name" title="${esc(r.name)}">${esc(r.name)}</div><div class="sub">RestaurantOS</div></div></div>
      <nav class="nav" id="nav">${NAV.map((n) => n.sec ? `<div class="sec">${n.sec}</div>` : can(n.perm) ? `<a href="#/${n.id}" data-id="${n.id}">${icon(n.icon)}<span>${n.label}</span>${n.badge ? `<span class="count hidden" data-badge="${n.badge}"></span>` : ''}</a>` : '').join('').replace(/<div class="sec">[^<]+<\/div>(?=<div class="sec">|$)/g, '')}</nav>
      <div class="side-foot">
        <button class="btn ghost icon" id="theme" title="Switch theme" aria-label="Switch theme">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>
        <button class="btn ghost icon" id="logout" title="Sign out" aria-label="Sign out">${icon('logout')}</button>
      </div>
    </aside>
    <div class="main">
      ${u.impersonatedBy ? `<div class="banner imp">${icon('eye')} Support mode: you're signed in to this restaurant as a platform administrator. Every action is logged. <a href="/admin" style="color:#fff;text-decoration:underline;margin-left:auto">Return to admin console</a></div>` : ''}
      ${expDays !== null && expDays <= 7 ? `<div class="banner warn">${icon('alert')} Your ${esc(r.planLabel)} plan ends ${expDays <= 0 ? 'today' : `in ${expDays} day${expDays > 1 ? 's' : ''}`}, on ${fmtDate(r.expires_at)}. Contact your administrator to renew.</div>` : ''}
      <header class="topbar">
        <button class="btn ghost icon menu-toggle" id="menu-toggle" aria-label="Menu">${icon('menuBars')}</button>
        <h1 id="title">Dashboard</h1>
        <button class="kbd-hint" id="cmdk-open">${icon('search')}<span class="t">Search pages and actions</span><span class="kbd">${navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'} K</span></button>
        <div class="grow"></div>
        <div class="service" id="service" aria-label="Live service status"></div>
        <button class="btn sm" id="clock">${icon('clock')}<span>Clock in</span></button>
        <div style="position:relative"><button class="btn ghost icon bell" id="bell" title="Notifications" aria-label="Notifications">${icon('bell')}<span class="pip hidden"></span></button><div class="pop hidden" id="notif"></div></div>
        <button class="me-chip" id="account" title="My account"><span class="avatar" style="background:${avatarColor(u.name)}">${esc(initials(u.name))}</span><div><b>${esc(u.name)}</b><span id="me-sub" style="text-transform:capitalize">${esc(u.role)}</span></div></button>
      </header>
      <section class="content" id="view"></section>
    </div>
  </div>`;
  $('#cmdk-open').onclick = openPalette;
  // hover labels for the icon rail
  let tip;
  $('#sidebar').addEventListener('mouseover', (e) => {
    const a = e.target.closest('.nav a, .side-foot .btn'); if (!a) return;
    const label = a.querySelector('span:not(.count)')?.textContent || a.title; if (!label) return;
    tip?.remove(); tip = document.createElement('div'); tip.className = 'rail-tip'; tip.textContent = label;
    document.body.appendChild(tip);
    const r = a.getBoundingClientRect(); tip.style.left = `${r.right + 10}px`; tip.style.top = `${r.top + r.height / 2 - tip.offsetHeight / 2}px`;
  });
  $('#sidebar').addEventListener('mouseout', (e) => { if (!e.relatedTarget?.closest?.('.nav a, .side-foot .btn')) { tip?.remove(); tip = null; } });
  $('#nav').addEventListener('click', () => { tip?.remove(); tip = null; });
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); } });
  $('#logout').onclick = async () => { await api('auth/logout', { method: 'POST', body: {} }); location.href = '/login'; };
  $('#theme').onclick = (e) => { const t = toggleTheme(); e.currentTarget.innerHTML = icon(t === 'dark' ? 'sun' : 'moon'); route(); };
  $('#menu-toggle').onclick = () => $('#sidebar').classList.toggle('open');
  on($('#nav'), 'click', 'a', () => $('#sidebar').classList.remove('open'));
  $('#bell').onclick = toggleNotifications;
  $('#clock').onclick = clockToggle;
  $('#account').onclick = accountModal;
  document.addEventListener('click', (e) => { if (!e.target.closest('#notif') && !e.target.closest('#bell')) $('#notif')?.classList.add('hidden'); });
  refreshClock();
}

const loaders = {
  dashboard: () => import('./views/dashboard.js'), pos: () => import('./views/pos.js'), orders: () => import('./views/orders.js'),
  tables: () => import('./views/tables.js'), kitchen: () => import('./views/kitchen.js'), reservations: () => import('./views/reservations.js'),
  menu: () => import('./views/menu.js'), inventory: () => import('./views/inventory.js'), customers: () => import('./views/customers.js'),
  staff: () => import('./views/staff.js'), coupons: () => import('./views/coupons.js'), expenses: () => import('./views/expenses.js'),
  reports: () => import('./views/reports.js'), feedback: () => import('./views/feedback.js'), audit: () => import('./views/audit.js'),
  settings: () => import('./views/settings.js'),
};

let current = null, routeSeq = 0;
async function route() {
  const [id, ...rest] = (location.hash.replace(/^#\/?/, '') || '').split('/');
  const first = NAV.find((n) => n.id && can(n.perm));
  const item = NAV.find((n) => n.id === id && can(n.perm));
  if (!item) { location.replace(`#/${first.id}`); return; }
  $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.id === id));
  $('#title').textContent = item.label;
  document.title = `${item.label} · ${state.restaurant.name}`;
  current?.destroy?.();
  state.listeners.clear();
  document.querySelectorAll('.overlay').forEach((o) => o.remove());
  const seq = ++routeSeq;
  // fresh container per page so delegated listeners from the previous view don't pile up
  const old = $('#view');
  const el = old.cloneNode(false);
  old.replaceWith(el);
  el.innerHTML = '<div class="spin"></div>';
  window.scrollTo(0, 0);
  try {
    const mod = await loaders[id]();
    if (seq !== routeSeq) return;
    el.innerHTML = '';
    current = (await mod.default(el, { params: rest, state })) || null;
    countUp(el);
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="card empty">${icon('alert')}<div>${esc(e.message)}</div></div>`;
  }
}

// ---------------------------------------------------------------- live events
function connectEvents() {
  const es = new EventSource('/api/events');
  es.onopen = () => { state.live = true; paintService(); };
  es.onerror = () => { state.live = false; paintService(); };
  const handle = (type) => (e) => {
    let data = {}; try { data = JSON.parse(e.data); } catch { /* ignore */ }
    state.listeners.forEach((fn) => { try { fn(type, data); } catch (err) { console.error(err); } });
    if (type === 'order' && data.action === 'created' && data.source === 'qr') { toast(`New QR order #${data.number}`, 'success'); if (can('kitchen') || can('pos')) beep(); }
    if (type === 'call') { toast(`Table ${data.table} ${data.type === 'bill' ? 'requested the bill' : 'is calling for service'}`); beep(660, 200, 3); }
    if (type === 'reservation' && data.name) toast(`New reservation request from ${data.name}`);
    if (type === 'kitchen' && data.status === 'ready' && can('pos') && !can('kitchen.only')) toast(`Order #${data.number} is ready to serve`, 'success');
    if (['order', 'kitchen', 'call', 'reservation'].includes(type)) debounceBadges();
  };
  ['order', 'kitchen', 'table', 'menu', 'call', 'reservation', 'feedback'].forEach((t) => es.addEventListener(t, handle(t)));
}

let badgeTimer;
const debounceBadges = () => { clearTimeout(badgeTimer); badgeTimer = setTimeout(refreshBadges, 600); };
async function refreshBadges() {
  try {
    const n = await api('notifications');
    $('#bell .pip')?.classList.toggle('hidden', !n.length);
    state.notifications = n;
    const svc = {};
    if (can('orders')) {
      const open = await api('orders?status=open&limit=500');
      setBadge('open', open.length);
      svc.open = open.length;
      svc.covers = open.filter((o) => o.type === 'dine_in').reduce((s, o) => s + (o.guests || 0), 0);
    }
    if (can('kitchen')) {
      const k = await api('kitchen');
      setBadge('kitchen', k.orders.length);
      const items = k.orders.flatMap((o) => o.items);
      svc.cooking = items.filter((i) => i.status !== 'ready').length;
      svc.ready = items.filter((i) => i.status === 'ready').length;
      svc.late = k.orders.filter((o) => (Date.now() - new Date(o.created_at.replace(' ', 'T') + 'Z')) / 60000 >= 20).length;
    }
    state.service = svc;
    paintService();
  } catch { /* ignore */ }
}
function paintService() {
  const box = $('#service'); if (!box) return;
  const s = state.service || {};
  const cell = (href, val, label, cls = '') => { if (val === undefined) return ''; const [short, ...rest] = label.split(' '); return `<a href="${href}" class="${cls}" title="${label}"><b>${val}</b><span>${short}<span class="lg-label"> ${rest.join(' ')}</span></span></a>`; };
  box.innerHTML = `<div class="live ${state.live === false ? 'off' : ''}" title="${state.live === false ? 'Reconnecting to live updates' : 'Live updates on'}"><span class="dot"></span>${state.live === false ? 'Offline' : 'Live'}</div>`
    + cell('#/orders', s.open, 'open checks') + cell('#/kitchen', s.cooking, 'cooking in kitchen') + cell('#/kitchen', s.ready, 'ready to serve', s.ready ? 'hot' : '')
    + cell('#/kitchen', s.late, 'late tickets', s.late ? 'late' : '') + cell('#/tables', s.covers, 'seated guests');
}

// ---------------------------------------------------------------- command palette
function openPalette() {
  if ($('.cmdk')) return;
  const items = [
    ...NAV.filter((n) => n.id && can(n.perm)).map((n) => ({ grp: 'Go to', label: n.label, icon: n.icon, run: () => navigate(`#/${n.id}`) })),
    ...(can('pos') ? [{ grp: 'Actions', label: 'New order', icon: 'plus', run: () => navigate('#/pos') }] : []),
    ...(can('reservations') ? [{ grp: 'Actions', label: 'New reservation', icon: 'reservations', run: () => navigate('#/reservations') }] : []),
    { grp: 'Actions', label: 'Clock in or out', icon: 'clock', run: clockToggle },
    { grp: 'Actions', label: 'Switch light / dark theme', icon: 'moon', run: () => $('#theme').click() },
    { grp: 'Actions', label: 'Open guest menu', icon: 'qr', run: () => window.open(`/m/${state.restaurant.slug}`, '_blank') },
    { grp: 'Actions', label: 'Sign out', icon: 'logout', run: () => $('#logout').click() },
  ];
  const wrap = document.createElement('div');
  wrap.className = 'cmdk';
  wrap.innerHTML = `<div class="cmdk-box" role="dialog" aria-label="Command menu"><input placeholder="Search pages and actions" aria-label="Search"><div class="cmdk-list"></div></div>`;
  document.body.appendChild(wrap);
  const input = wrap.querySelector('input'), list = wrap.querySelector('.cmdk-list');
  let sel = 0, shown = items;
  const paint = () => {
    const q = input.value.trim().toLowerCase();
    shown = items.filter((i) => !q || i.label.toLowerCase().includes(q));
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    let grp = '';
    list.innerHTML = shown.map((i, k) => `${i.grp !== grp ? `<div class="grp">${(grp = i.grp)}</div>` : ''}<a href="#" data-k="${k}" class="${k === sel ? 'sel' : ''}">${icon(i.icon)}${esc(i.label)}</a>`).join('') || '<div class="empty small">No matches</div>';
  };
  const close = () => wrap.remove();
  const run = (k) => { const i = shown[k]; close(); i?.run(); };
  input.addEventListener('input', () => { sel = 0; paint(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, shown.length - 1); paint(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); paint(); e.preventDefault(); }
    if (e.key === 'Enter') run(sel);
    if (e.key === 'Escape') close();
  });
  list.addEventListener('click', (e) => { const a = e.target.closest('[data-k]'); if (a) { e.preventDefault(); run(Number(a.dataset.k)); } });
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
  paint();
  input.focus();
}
function setBadge(k, v) { const b = $(`[data-badge="${k}"]`); if (b) { b.textContent = v; b.classList.toggle('hidden', !v); } }

function toggleNotifications() {
  const box = $('#notif');
  if (!box.classList.contains('hidden')) return box.classList.add('hidden');
  const n = state.notifications || [];
  const col = { danger: 'red', warning: 'amber', success: 'green', info: 'blue' };
  box.innerHTML = `<div style="padding:12px 14px;border-bottom:1px solid var(--border)" class="row between"><b>Notifications</b><span class="badge">${n.length}</span></div>` +
    (n.length ? n.map((x) => `<div class="item" data-link="${x.link}" data-call="${x.type === 'call' ? x.id : ''}"><span class="badge ${col[x.level]}" style="height:8px;width:8px;padding:0;margin-top:6px"></span><div class="grow">${esc(x.text)}${x.at ? `<div class="tiny faint">${timeAgo(x.at)}</div>` : ''}</div>${x.type === 'call' ? '<button class="btn sm" data-resolve>Done</button>' : ''}</div>`).join('')
      : '<div class="empty small">No new notifications</div>');
  box.classList.remove('hidden');
  box.onclick = async (e) => {
    const it = e.target.closest('.item'); if (!it) return;
    if (e.target.closest('[data-resolve]')) { await api(`waiter-calls/${it.dataset.call}/resolve`, { method: 'POST', body: {} }); it.remove(); refreshBadges(); return; }
    navigate(`#/${it.dataset.link}`); box.classList.add('hidden');
  };
}

// ---------------------------------------------------------------- shift clock
async function refreshClock() {
  try {
    const s = await api('shifts/me');
    const b = $('#clock');
    b.classList.toggle('success', !!s);
    b.querySelector('span').textContent = s ? 'Clock out' : 'Clock in';
    const sub = $('#me-sub'); if (sub) sub.textContent = `${state.user.role}${s ? `, on shift ${timeAgo(s.clock_in).replace(' ago', '')}` : ''}`;
  } catch { /* ignore */ }
}
async function clockToggle() {
  try { const r = await api('shifts/clock', { method: 'POST', body: {} }); toast(r.clocked === 'in' ? 'Clocked in — have a great shift!' : 'Clocked out. See you next time!', 'success'); refreshClock(); }
  catch (e) { fail(e); }
}

function accountModal() {
  const u = state.user;
  modal({
    title: 'My account',
    body: `<div class="row" style="margin-bottom:18px"><div class="avatar" style="width:48px;height:48px;background:${avatarColor(u.name)}">${esc(initials(u.name))}</div><div><b>${esc(u.name)}</b><div class="muted small">${esc(u.email)} · <span style="text-transform:capitalize">${esc(u.role)}</span></div></div></div>
      <h3 style="margin-bottom:10px">Change password</h3>
      <div class="grid g2"><label class="field">Current password<input type="password" name="current" autocomplete="current-password"></label><label class="field">New password<input type="password" name="next" minlength="8" autocomplete="new-password"></label></div>
      <h3 style="margin:18px 0 10px">Quick-login PIN</h3>
      <label class="field">New 4–6 digit PIN (for the Staff PIN screen)<input name="pin" inputmode="numeric" pattern="\\d{4,6}" placeholder="Leave empty to keep current"></label>
      <p class="small faint">Restaurant code for PIN login: <b>${esc(state.restaurant.slug)}</b></p>`,
    onSubmit: async (d) => {
      if (d.current || d.next) await api('auth/change-password', { method: 'POST', body: { current: d.current, next: d.next } });
      if (d.pin) await api('auth/set-pin', { method: 'POST', body: { pin: d.pin } });
      toast('Account updated', 'success');
    },
  });
}

boot();
