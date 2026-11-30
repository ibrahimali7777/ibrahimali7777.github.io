// Platform super-admin console: tenants, free access grants, plans, impersonation, admins.
import { passwordToggles, countUp } from './core.js';
import { api, $, $$, on, esc, icon, toast, fail, modal, confirmBox, money, fmtDate, fmtDateTime, timeAgo, num, toggleTheme, initials, avatarColor, lineChart, donut, cap, formData } from './core.js';

let me = null, plans = {}, view = 'overview';
const PLAN_COLOR = { trial: 'amber', free: 'green', starter: 'blue', pro: 'accent', enterprise: 'violet' };
const DURATIONS = [['30', '1 month'], ['90', '3 months'], ['180', '6 months'], ['365', '1 year'], ['lifetime', 'Lifetime (never expires)']];

function loginScreen(message = '') {
  $('#root').innerHTML = `<div class="auth">
    <main class="auth-form"><div class="row"><span class="brand-logo">${icon('audit')}</span><b style="font-size:15px">RestaurantOS Platform</b></div>
    <form class="auth-box col" id="lf" style="gap:14px"><div><h2>Admin console</h2><p class="muted" style="margin:0">For platform administrators only. Every action here is logged.</p></div>
      <label class="field">Email<input name="email" type="email" required autocomplete="username"></label><label class="field">Password<input name="password" type="password" required autocomplete="current-password"></label>
      <button class="btn primary lg block" id="lbtn">Sign in</button>
      <div class="form-err ${message ? '' : 'hidden'}" id="lerr" role="alert">${esc(message)}</div>
      <div class="demo-box">First-run login: <code>admin@restaurantos.app</code> / <code>Admin@12345</code>. Change it under Admins after you sign in.</div></form>
    <p class="small faint" style="margin:0">Restaurant staff sign in on <a href="login.html">the staff sign-in page</a>.</p></main>
    <aside class="auth-art" aria-hidden="true"><div><h1>Every restaurant on your platform, in one place.</h1><p>Create accounts, give complimentary access, change plans and step in to help when an owner needs support.</p></div><div class="auth-shot" style="background-image:url('img/admin.png')"></div></aside></div>`;
  passwordToggles($('#lf'));
  $('#lf').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#lbtn'), box = $('#lerr');
    btn.disabled = true; btn.textContent = 'Signing in…'; box.classList.add('hidden');
    try {
      await api('platform/login', { method: 'POST', body: formData(e.target) });
      await boot(true);
    } catch (err) {
      box.textContent = err.status === 401 ? 'That email and password don’t match an admin account. If you changed the password and forgot it, reset it from the terminal with: npm run reset-admin'
        : err.status === 429 ? 'Too many sign-in attempts. Wait 10 minutes, or stop and restart the server, then try again.'
        : err.message === 'Failed to fetch' ? 'Can’t reach the server. Check the PowerShell window is still running npm start.' : err.message;
      box.classList.remove('hidden');
      btn.disabled = false; btn.textContent = 'Sign in';
    }
  };
}

async function boot(afterLogin = false) {
  try { me = await api('platform/me'); plans = await api('platform/plans'); }
  catch (e) {
    if (afterLogin) return loginScreen('Your password was accepted, but the browser didn’t keep you signed in. Make sure cookies are allowed, and open the page at http://localhost:3000/admin, not as a file or through another address.');
    return loginScreen();
  }
  $('#root').innerHTML = `<div class="shell"><aside class="sidebar" id="sb"><div class="brand"><div class="brand-logo">${icon('audit')}</div><div><div class="name">RestaurantOS</div><div class="sub">Platform console</div></div></div>
    <nav class="nav" id="nav"><div class="sec">Platform</div>
      <a data-v="overview">${icon('dashboard')}<span>Overview</span></a><a data-v="restaurants">${icon('building')}<span>Restaurants</span></a>
      <a data-v="grant">${icon('gift')}<span>Grant free access</span></a><a data-v="admins">${icon('key')}<span>Admins</span></a><a data-v="audit">${icon('audit')}<span>Audit log</span></a></nav>
    <div class="side-foot"><div class="me"><div class="avatar" style="background:${avatarColor(me.name)}">${esc(initials(me.name))}</div><div class="grow"><div class="n">${esc(me.name)}</div><div class="r">Super admin</div></div><button class="btn ghost icon sm" id="out" style="color:#c9c5cf">${icon('logout')}</button></div></div></aside>
    <div class="main"><header class="topbar"><button class="btn ghost icon menu-toggle" id="mt">${icon('menuBars')}</button><h1 id="title"></h1><div class="grow"></div>
      <button class="btn ghost icon" id="theme">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button><button class="btn primary" id="new">${icon('plus')} New restaurant</button></header>
      <section class="content" id="view"></section></div></div>`;
  on($('#nav'), 'click', '[data-v]', (e, a) => { view = a.dataset.v; $('#sb').classList.remove('open'); render(); });
  $('#out').onclick = async () => { await api('platform/logout', { method: 'POST', body: {} }); location.reload(); };
  $('#theme').onclick = (e) => { e.currentTarget.innerHTML = icon(toggleTheme() === 'dark' ? 'sun' : 'moon'); render(); };
  $('#mt').onclick = () => $('#sb').classList.toggle('open');
  $('#new').onclick = () => createRestaurant();
  render();
}

async function render() {
  $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.v === view));
  $('#title').textContent = { overview: 'Overview', restaurants: 'Restaurants', grant: 'Grant free access', admins: 'Platform admins', audit: 'Audit log' }[view];
  const old = $('#view');
  const el = old.cloneNode(false);
  old.replaceWith(el);
  el.innerHTML = '<div class="spin"></div>';
  try { await VIEWS[view](el); countUp(el); } catch (e) { if (e.status === 401) return loginScreen(); el.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
}

const planBadge = (r) => `<span class="badge ${PLAN_COLOR[r.plan] || ''}">${esc(plans[r.plan]?.label || r.plan)}</span>`;
function statusOf(r) {
  if (r.status === 'suspended') return '<span class="badge red">Suspended</span>';
  if (r.expires_at && new Date(r.expires_at.replace(' ', 'T') + 'Z') < new Date()) return '<span class="badge red">Expired</span>';
  return '<span class="badge green"><span class="dot"></span>Active</span>';
}

const VIEWS = {
  async overview(el) {
    const s = await api('platform/stats');
    const days = []; for (let i = 29; i >= 0; i--) days.push(new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
    const sig = Object.fromEntries(s.signups.map((x) => [x.day, x.n]));
    el.innerHTML = `<div class="page-h"><div><h1 class="display" style="font-size:28px">Welcome, ${esc(me.name.split(' ')[0])}</h1><p>Health of every restaurant on your platform.</p></div></div>
      <div class="grid g4">
        <div class="card kpi"><div class="label"><span class="ico">${icon('building')}</span>Restaurants</div><div class="value">${s.restaurants}</div><div class="small muted">${s.active} active · ${s.suspended} suspended · ${s.expired} expired</div></div>
        <div class="card kpi"><div class="label"><span class="ico" style="background:var(--green-soft);color:var(--green)">${icon('gift')}</span>Complimentary (free)</div><div class="value">${s.free}</div><div class="small muted">${s.trial} on trial</div></div>
        <div class="card kpi"><div class="label"><span class="ico" style="background:var(--blue-soft);color:var(--blue)">${icon('trend')}</span>Est. monthly recurring</div><div class="value">${money(s.mrr, 'USD')}</div><div class="small muted">based on list prices</div></div>
        <div class="card kpi"><div class="label"><span class="ico" style="background:var(--violet-soft);color:var(--violet)">${icon('orders')}</span>Orders (30d)</div><div class="value">${num(s.orders30)}</div><div class="small muted">${num(s.users)} users · GMV ${money(s.gmv30, 'USD')}</div></div>
      </div>
      <div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr);margin-top:16px">
        <div class="card"><div class="card-h"><h3>New restaurants in the last 30 days</h3></div><div class="card-b">${lineChart({ labels: days.map((d) => d.slice(5)), series: [{ name: 'Signups', values: days.map((d) => sig[d] || 0) }], height: 220, fmt: (v) => num(v, 1) })}</div></div>
        <div class="card"><div class="card-h"><h3>Plans</h3></div><div class="card-b">${donut({ data: Object.entries(s.byPlan).map(([k, v]) => ({ label: plans[k]?.label || k, value: v })), fmt: (v) => num(v), center: { label: 'Accounts', value: s.restaurants } })}</div></div>
      </div>
      <div class="card" style="margin-top:16px"><div class="card-h"><h3>Expiring in the next 7 days</h3></div><div class="card-b">${s.expiringSoon.length ? s.expiringSoon.map((r) => `<div class="list-item"><b class="grow">${esc(r.name)}</b>${planBadge(r)}<span class="small muted">${fmtDate(r.expires_at)}</span><button class="btn sm" data-extend="${r.id}">+30 days</button></div>`).join('') : '<div class="empty small">Nothing expiring soon</div>'}</div></div>`;
    on(el, 'click', '[data-extend]', async (e, b) => { try { await api(`platform/restaurants/${b.dataset.extend}/extend`, { method: 'POST', body: { days: 30 } }); toast('Extended by 30 days', 'success'); render(); } catch (err) { fail(err); } });
  },

  async restaurants(el) {
    const list = await api('platform/restaurants');
    let q = '', pf = 'all';
    el.innerHTML = `<div class="page-h"><div><h1>Restaurants</h1><p>Every tenant account. Change plans, grant free access, extend, suspend or open for support.</p></div></div>
      <div class="card"><div class="card-b row wrap" style="border-bottom:1px solid var(--border)"><div class="seg" id="pf">${['all', ...Object.keys(plans)].map((p) => `<button data-p="${p}" class="${p === 'all' ? 'on' : ''}">${p === 'all' ? 'All' : esc(plans[p].label.replace(' (Free)', ''))}</button>`).join('')}</div><div class="grow"></div>
      <div class="input-icon" style="width:260px">${icon('search')}<input id="q" placeholder="Search name, code or owner"></div></div><div class="tbl-wrap" id="list"></div></div>`;
    const paint = () => {
      const rows = list.filter((r) => (pf === 'all' || r.plan === pf) && (!q || [r.name, r.slug, r.owner_email, r.owner_name].some((v) => (v || '').toLowerCase().includes(q))));
      el.querySelector('#list').innerHTML = `<table class="tbl"><thead><tr><th>Restaurant</th><th>Owner</th><th>Plan</th><th>Status</th><th>Expires</th><th class="r">Staff</th><th class="r">Orders 30d</th><th>Last active</th><th></th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td><b>${esc(r.name)}</b><div class="tiny faint">code: ${esc(r.slug)} · since ${fmtDate(r.created_at)}</div></td><td class="small">${esc(r.owner_name || '—')}<div class="muted">${esc(r.owner_email || '')}</div></td>
          <td>${planBadge(r)}${r.granted_by_name && r.plan === 'free' ? `<div class="tiny faint">by ${esc(r.granted_by_name)}</div>` : ''}</td><td>${statusOf(r)}</td><td class="small">${r.expires_at ? fmtDate(r.expires_at) : '<span class="faint">Never</span>'}</td>
          <td class="r num">${r.staff}${r.max_staff ? `<span class="faint">/${r.max_staff}</span>` : ''}</td><td class="r num">${num(r.orders30)}</td><td class="small muted">${r.last_active ? timeAgo(r.last_active) : '—'}</td>
          <td class="r"><button class="btn sm" data-manage="${r.id}">Manage</button></td></tr>`).join('')}</tbody></table>${!rows.length ? '<div class="empty">No restaurants</div>' : ''}`;
    };
    paint();
    el.querySelector('#q').oninput = (e) => { q = e.target.value.toLowerCase(); paint(); };
    on(el.querySelector('#pf'), 'click', '[data-p]', (e, b) => { pf = b.dataset.p; el.querySelectorAll('#pf button').forEach((x) => x.classList.toggle('on', x === b)); paint(); });
    on(el, 'click', '[data-manage]', (e, b) => manage(list.find((r) => r.id === Number(b.dataset.manage))));
  },

  async grant(el) {
    el.innerHTML = `<div class="grid" style="grid-template-columns:minmax(0,3fr) minmax(0,2fr)">
      <div class="card"><div class="card-h"><h3>${icon('gift', '')} Give someone free access</h3></div><div class="card-b">
        <p class="muted" style="margin-top:0">Create a complete restaurant workspace and an owner login for a friend, partner or pilot customer — on the house. They can sign in at <b>/login</b> immediately.</p>
        <form id="gf" class="grid g2">${restaurantFields({ plan: 'free' })}<div class="span2 row"><button class="btn primary lg">${icon('gift')} Create free account</button></div></form></div></div>
      <div class="col" style="gap:16px"><div class="card card-b"><h3>Upgrade an existing restaurant</h3><p class="small muted">Already signed up on a trial? Find them in <b>Restaurants</b>, choose <b>Manage</b>, and switch the plan to <span class="badge green">Complimentary (Free)</span> with any duration — or lifetime.</p><button class="btn" id="goR">${icon('building')} Open restaurants</button></div>
        <div class="card card-b"><h3>Plans</h3>${Object.entries(plans).map(([k, p]) => `<div class="stat-line"><span><span class="badge ${PLAN_COLOR[k]}">${esc(p.label)}</span></span><span class="small muted">${p.price ? money(p.price, 'USD') + '/mo' : 'Free'} · ${p.maxStaff ? p.maxStaff + ' staff' : 'Unlimited staff'}</span></div>`).join('')}</div></div></div>`;
    el.querySelector('.card-h svg').style.cssText = 'width:18px;vertical-align:-3px';
    el.querySelector('#goR').onclick = () => { view = 'restaurants'; render(); };
    el.querySelector('#gf').onsubmit = async (e) => { e.preventDefault(); await submitCreate(formData(e.target)); };
  },

  async admins(el) {
    const list = await api('platform/admins');
    el.innerHTML = `<div class="page-h"><div><h1>Platform admins</h1><p>People who can access this console.</p></div><button class="btn primary" id="add">${icon('plus')} Add admin</button></div>
      <div class="card tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Last login</th><th></th></tr></thead><tbody>
      ${list.map((a) => `<tr><td><b>${esc(a.name)}</b> ${a.id === me.id ? '<span class="badge">You</span>' : ''}</td><td>${esc(a.email)}</td><td>${a.active ? '<span class="badge green">Active</span>' : '<span class="badge red">Disabled</span>'}</td><td class="muted">${a.last_login ? fmtDateTime(a.last_login) : 'never'}</td>
        <td class="r"><button class="btn sm" data-pw="${a.id}">${icon('key')} ${a.id === me.id ? 'Change my password' : 'Reset password'}</button>${a.id !== me.id ? ` <button class="btn sm" data-tg="${a.id}" data-on="${a.active}">${a.active ? 'Disable' : 'Enable'}</button> <button class="btn sm danger" data-del="${a.id}">${icon('trash')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    el.querySelector('#add').onclick = () => modal({ title: 'Add platform admin', size: 'narrow', body: '<div class="col"><label class="field">Name<input name="name" required></label><label class="field">Email<input name="email" type="email" required></label><label class="field">Password<input name="password" type="password" minlength="8" required></label></div>',
      onSubmit: async (d) => { await api('platform/admins', { method: 'POST', body: d }); toast('Admin added', 'success'); render(); } });
    on(el, 'click', '[data-pw]', (e, b) => modal({ title: 'Set new password', size: 'narrow', body: '<label class="field">New password (8+ characters)<input name="password" type="password" minlength="8" required autocomplete="new-password"></label>',
      onSubmit: async (d) => { await api(`platform/admins/${b.dataset.pw}`, { method: 'PUT', body: d }); toast('Password updated', 'success'); } }));
    on(el, 'click', '[data-tg]', async (e, b) => { try { await api(`platform/admins/${b.dataset.tg}`, { method: 'PUT', body: { active: b.dataset.on !== '1' } }); render(); } catch (err) { fail(err); } });
    on(el, 'click', '[data-del]', async (e, b) => { if (!(await confirmBox('Remove this admin?', { ok: 'Remove' }))) return; try { await api(`platform/admins/${b.dataset.del}`, { method: 'DELETE' }); render(); } catch (err) { fail(err); } });
  },

  async audit(el) {
    const list = await api('platform/audit');
    el.innerHTML = `<div class="card tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Admin / user</th><th>Action</th><th>Details</th><th>IP</th></tr></thead><tbody>
      ${list.map((r) => `<tr><td class="muted" style="white-space:nowrap">${fmtDateTime(r.created_at)}</td><td><b>${esc(r.user_name || '—')}</b>${r.restaurant_name ? `<div class="tiny faint">${esc(r.restaurant_name)}</div>` : ''}</td><td><span class="badge violet">${esc(r.action)}</span></td><td>${esc(r.details)}</td><td class="tiny faint">${esc(r.ip || '')}</td></tr>`).join('')}</tbody></table>${!list.length ? '<div class="empty">No activity</div>' : ''}</div>`;
  },
};

function restaurantFields(r = {}) {
  return `<label class="field">Restaurant name<input name="name" required value="${esc(r.name || '')}"></label>
    <label class="field">Currency<select name="currency">${['USD', 'EUR', 'GBP', 'INR', 'PKR', 'AED', 'SAR', 'QAR', 'CAD', 'AUD', 'SGD', 'TRY', 'ZAR', 'NGN', 'BDT', 'MYR'].map((c) => `<option>${c}</option>`).join('')}</select></label>
    <label class="field">Owner full name<input name="owner_name" required></label><label class="field">Owner email (login)<input name="owner_email" type="email" required></label>
    <label class="field">Temporary password<div class="row"><input name="password" required minlength="8" value="${genPassword()}"><button type="button" class="btn icon" data-gen title="Generate">${icon('refresh')}</button></div></label>
    <label class="field">Phone<input name="phone"></label>
    <label class="field">Plan<select name="plan">${Object.entries(plans).map(([k, p]) => `<option value="${k}" ${r.plan === k ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label>
    <label class="field">Access duration<select name="duration">${DURATIONS.map(([v, l]) => `<option value="${v}" ${v === 'lifetime' ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="field">Staff limit (empty = plan default)<input name="max_staff" type="number" min="1"></label>
    <label class="check" style="align-self:end;padding-bottom:10px"><input type="checkbox" name="seed_menu" checked> Pre-fill sample menu, stock & tables</label>
    <label class="field span2">Internal note (only admins see this)<input name="notes" placeholder="e.g. Friend of the founder — free for life"></label>`;
}
function genPassword() { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint32Array(10)), (x) => c[x % c.length]).join('') + '!'; }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-gen]'); if (b) b.parentElement.querySelector('input').value = genPassword(); });

async function submitCreate(d) {
  try {
    const r = await api('platform/restaurants', { method: 'POST', body: d });
    credentialsCard(r.name, d.owner_email, d.password, r.slug);
    return true;
  } catch (e) { fail(e); return false; }
}
function credentialsCard(name, email, password, slug) {
  const loginUrl = `${location.origin}/login`;
  const text = `Your RestaurantOS account for ${name} is ready!\n\nSign in: ${loginUrl}\nEmail: ${email}\nPassword: ${password}\nRestaurant code (for staff PIN login): ${slug}\n\nPlease change your password after your first login.`;
  modal({
    title: 'Account created', size: 'narrow', foot: `<button type="button" class="btn" data-close>Done</button><button type="button" class="btn primary" data-copy>${icon('copy')} Copy invite</button>`,
    body: `<p class="muted" style="margin-top:0">Share these login details with the owner. The password is shown only once.</p><pre style="white-space:pre-wrap;background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:14px;font-size:13px">${esc(text)}</pre>`,
    onOpen: ({ el }) => { el.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Copied to clipboard', 'success'); } catch { toast('Copy failed — select the text manually', 'error'); } }; },
  });
  if (view !== 'overview') render();
}

function createRestaurant() {
  modal({ title: 'New restaurant account', size: 'wide', body: `<div class="grid g2">${restaurantFields({ plan: 'free' })}</div>`, foot: `<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${icon('plus')} Create account</button>`, onSubmit: submitCreate });
}

function manage(r) {
  const m = modal({
    title: `${esc(r.name)} ${planBadge(r)}`, size: 'wide', foot: null,
    body: `<div class="grid g4" style="margin-bottom:16px"><div class="card kpi"><div class="label">Status</div><div>${statusOf(r)}</div></div><div class="card kpi"><div class="label">Revenue 30d</div><div class="value" style="font-size:20px">${money(r.revenue30, r.currency)}</div></div>
      <div class="card kpi"><div class="label">Orders 30d</div><div class="value" style="font-size:20px">${num(r.orders30)}</div></div><div class="card kpi"><div class="label">Staff</div><div class="value" style="font-size:20px">${r.staff}</div></div></div>
      <div class="grid g2" style="gap:22px"><div id="pf" class="col">
        <h3>Plan & access</h3>
        <label class="field">Plan<select name="plan">${Object.entries(plans).map(([k, p]) => `<option value="${k}" ${r.plan === k ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label>
        <label class="field">Access duration (from today)<select name="duration"><option value="keep">Keep current expiry (${r.expires_at ? fmtDate(r.expires_at) : 'never'})</option>${DURATIONS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
        <label class="field">Staff limit (empty = plan default)<input name="max_staff" type="number" min="1" value="${r.max_staff || ''}"></label>
        <label class="field">Internal note<textarea name="admin_notes">${esc(r.admin_notes || '')}</textarea></label>
        <div class="row"><button type="button" class="btn primary" data-save>${icon('check')} Save plan</button><button type="button" class="btn success" data-free>${icon('gift')} Make free for life</button></div>
      </div>
      <div class="col"><h3>Owner</h3><div class="card" style="padding:12px"><b>${esc(r.owner_name || '—')}</b><div class="small muted">${esc(r.owner_email || '')}</div><div class="tiny faint">Restaurant code: ${esc(r.slug)}</div></div>
        <h3 style="margin-top:6px">Actions</h3>
        <button type="button" class="btn" data-a="imp">${icon('login')} Open restaurant as owner (support)</button>
        <div class="row"><button type="button" class="btn grow" data-a="ext30">+30 days</button><button type="button" class="btn grow" data-a="ext365">+1 year</button></div>
        <button type="button" class="btn" data-a="pw">${icon('key')} Reset owner password</button>
        <button type="button" class="btn ${r.status === 'suspended' ? 'success' : 'danger'}" data-a="sus">${icon(r.status === 'suspended' ? 'play' : 'pause')} ${r.status === 'suspended' ? 'Reactivate account' : 'Suspend account'}</button>
        <button type="button" class="btn danger" data-a="del">${icon('trash')} Delete restaurant permanently</button></div></div>`,
  });
  const save = async (body) => { await api(`platform/restaurants/${r.id}`, { method: 'PUT', body }); toast('Saved', 'success'); m.close(); render(); };
  m.el.querySelector('[data-save]').onclick = async () => {
    const d = {}; m.el.querySelectorAll('#pf [name]').forEach((x) => { d[x.name] = x.value; });
    const body = { plan: d.plan, max_staff: d.max_staff, admin_notes: d.admin_notes };
    if (d.duration !== 'keep') body.duration = d.duration;
    try { await save(body); } catch (err) { fail(err); }
  };
  m.el.querySelector('[data-free]').onclick = () => save({ plan: 'free', duration: 'lifetime', status: 'active' }).catch(fail);
  on(m.el, 'click', '[data-a]', async (e, b) => {
    const a = b.dataset.a;
    try {
      if (a === 'imp') { await api(`platform/restaurants/${r.id}/impersonate`, { method: 'POST', body: {} }); if (!window.open('app.html', '_blank')) location.href = 'app.html'; }
      if (a === 'ext30' || a === 'ext365') { const x = await api(`platform/restaurants/${r.id}/extend`, { method: 'POST', body: { days: a === 'ext30' ? 30 : 365 } }); toast(`Now expires ${fmtDate(x.expires_at)}`, 'success'); m.close(); render(); }
      if (a === 'pw') { if (!(await confirmBox(`Generate a new password for ${esc(r.owner_email)}? They will be signed out everywhere.`, { ok: 'Reset password', danger: false }))) return; const x = await api(`platform/restaurants/${r.id}/reset-password`, { method: 'POST', body: {} }); credentialsCard(r.name, x.email, x.password, r.slug); }
      if (a === 'sus') { if (r.status !== 'suspended' && !(await confirmBox(`Suspend ${esc(r.name)}? Their staff will be locked out until reactivated.`, { ok: 'Suspend' }))) return; await save({ status: r.status === 'suspended' ? 'active' : 'suspended' }); }
      if (a === 'del') {
        const v = await confirmBox(`This permanently deletes <b>${esc(r.name)}</b> and all its orders, menu, staff and data. This cannot be undone.`, { title: 'Delete restaurant', ok: 'Delete forever', input: `Type the code "${esc(r.slug)}" to confirm` });
        if (v === false) return;
        await api(`platform/restaurants/${r.id}`, { method: 'DELETE', body: { confirm: v } }); toast('Restaurant deleted'); m.close(); render();
      }
    } catch (err) { fail(err); }
  });
}

boot();
void cap;
