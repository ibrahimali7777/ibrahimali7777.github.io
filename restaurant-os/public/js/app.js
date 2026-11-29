// Restaurant app shell: auth, navigation, live events, notifications, shift clock.
import { api, $, $$, on, esc, icon, toast, fail, setCurrency, initials, avatarColor, toggleTheme, timeAgo, beep, fmtDate, modal } from './core.js';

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
    setCurrency(me.restaurant.currency);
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
      <div class="brand"><div class="brand-logo">${icon('menu')}</div><div style="min-width:0"><div class="name">RestaurantOS</div><div class="sub" title="${esc(r.name)}">${esc(r.name)}</div></div></div>
      <nav class="nav" id="nav">${NAV.map((n) => n.sec ? `<div class="sec">${n.sec}</div>` : can(n.perm) ? `<a href="#/${n.id}" data-id="${n.id}">${icon(n.icon)}<span>${n.label}</span>${n.badge ? `<span class="count hidden" data-badge="${n.badge}"></span>` : ''}</a>` : '').join('').replace(/<div class="sec">[^<]+<\/div>(?=<div class="sec">|$)/g, '')}</nav>
      <div class="side-foot">
        <div class="me"><div class="avatar" style="background:${avatarColor(u.name)}">${esc(initials(u.name))}</div><div class="grow"><div class="n">${esc(u.name)}</div><div class="r">${esc(u.role)} · ${esc(r.planLabel)}</div></div>
          <button class="btn ghost icon sm" id="logout" title="Sign out" style="color:#c9c5cf">${icon('logout')}</button></div>
      </div>
    </aside>
    <div class="main">
      ${u.impersonatedBy ? `<div class="banner imp">${icon('eye')} You are viewing this restaurant as a platform administrator (support mode). All actions are logged. <a href="/admin" style="color:#fff;text-decoration:underline;margin-left:auto">Back to admin console</a></div>` : ''}
      ${expDays !== null && expDays <= 7 ? `<div class="banner warn">${icon('alert')} Your ${esc(r.planLabel)} plan ends ${expDays <= 0 ? 'today' : `in ${expDays} day${expDays > 1 ? 's' : ''}`} (${fmtDate(r.expires_at)}). Contact your administrator to renew.</div>` : ''}
      <header class="topbar">
        <button class="btn ghost icon menu-toggle" id="menu-toggle">${icon('menuBars')}</button>
        <h1 id="title">Dashboard</h1>
        <div class="grow"></div>
        <span class="badge green hidden" id="live-dot" title="Live updates connected"><span class="dot"></span>Live</span>
        <button class="btn sm" id="clock">${icon('clock')}<span>Clock in</span></button>
        <div style="position:relative"><button class="btn ghost icon bell" id="bell" title="Notifications">${icon('bell')}<span class="pip hidden"></span></button><div class="pop hidden" id="notif"></div></div>
        <button class="btn ghost icon" id="theme" title="Toggle theme">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>
        <button class="btn ghost icon" id="account" title="My account">${icon('user')}</button>
      </header>
      <section class="content" id="view"></section>
    </div>
  </div>`;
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
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="card empty">${icon('alert')}<div>${esc(e.message)}</div></div>`;
  }
}

// ---------------------------------------------------------------- live events
function connectEvents() {
  const es = new EventSource('/api/events');
  es.onopen = () => $('#live-dot')?.classList.remove('hidden');
  es.onerror = () => $('#live-dot')?.classList.add('hidden');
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
    const pip = $('#bell .pip');
    pip?.classList.toggle('hidden', !n.length);
    state.notifications = n;
    if (can('orders')) {
      const open = await api('orders?status=open&limit=500');
      setBadge('open', open.length);
    }
    if (can('kitchen')) {
      const k = await api('kitchen');
      setBadge('kitchen', k.orders.length);
    }
  } catch { /* ignore */ }
}
function setBadge(k, v) { const b = $(`[data-badge="${k}"]`); if (b) { b.textContent = v; b.classList.toggle('hidden', !v); } }

function toggleNotifications() {
  const box = $('#notif');
  if (!box.classList.contains('hidden')) return box.classList.add('hidden');
  const n = state.notifications || [];
  const col = { danger: 'red', warning: 'amber', success: 'green', info: 'blue' };
  box.innerHTML = `<div style="padding:12px 14px;border-bottom:1px solid var(--border)" class="row between"><b>Notifications</b><span class="badge">${n.length}</span></div>` +
    (n.length ? n.map((x) => `<div class="item" data-link="${x.link}" data-call="${x.type === 'call' ? x.id : ''}"><span class="badge ${col[x.level]}" style="height:8px;width:8px;padding:0;margin-top:6px"></span><div class="grow">${esc(x.text)}${x.at ? `<div class="tiny faint">${timeAgo(x.at)}</div>` : ''}</div>${x.type === 'call' ? '<button class="btn sm" data-resolve>Done</button>' : ''}</div>`).join('')
      : '<div class="empty small">All caught up ✨</div>');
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
    b.querySelector('span').textContent = s ? `On shift · ${timeAgo(s.clock_in).replace(' ago', '')}` : 'Clock in';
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
