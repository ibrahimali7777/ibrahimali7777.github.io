// Shared front-end utilities: API client, formatting, icons, toasts, modals, charts, theme.

// ---------------------------------------------------------------- API
export async function api(path, { method = 'GET', body, raw } = {}) {
  if (method !== 'GET' && body === undefined) body = {};
  const res = await fetch(path.startsWith('/') ? path : `/api/${path}`, {
    method, credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (raw) return res;
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    if (res.status === 401 && api.onUnauthorized) api.onUnauthorized(err);
    throw err;
  }
  return data;
}

// ---------------------------------------------------------------- formatting
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let CURRENCY = 'USD';
export const setCurrency = (c) => { CURRENCY = c || 'USD'; };
let ORG = '';
/** Business name printed at the top of exported PDF reports. */
export const setOrg = (n) => { ORG = n || ''; };
export function money(n, cur = CURRENCY) {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(Number(n) || 0); }
  catch { return `${cur} ${(Number(n) || 0).toFixed(2)}`; }
}
export const compact = (n) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0);
export const num = (n, d = 0) => new Intl.NumberFormat(undefined, { maximumFractionDigits: d }).format(Number(n) || 0);
/** SQL "YYYY-MM-DD HH:MM:SS" (UTC) → Date */
export const sqlDate = (s) => (s ? new Date(String(s).replace(' ', 'T') + (String(s).length <= 10 ? 'T00:00:00' : 'Z')) : null);
export const fmtDate = (s, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => { const d = sqlDate(s); return d ? d.toLocaleDateString(undefined, opts) : '—'; };
export const fmtTime = (s) => { const d = sqlDate(s); return d ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '—'; };
export const fmtDateTime = (s) => (s ? `${fmtDate(s, { day: 'numeric', month: 'short' })}, ${fmtTime(s)}` : '—');
export function timeAgo(s) {
  const d = sqlDate(s); if (!d) return '—';
  const m = Math.round((Date.now() - d) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}
export const minutesSince = (s) => Math.max(0, Math.floor((Date.now() - sqlDate(s)) / 60000));
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
export const tz = () => -new Date().getTimezoneOffset();
export const initials = (n) => String(n || '?').split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
const AV = ['#4f5d7a', '#6d5f4e', '#4b6b5e', '#6b5470', '#5e6b45', '#7a5b50', '#4d6680', '#625e7e'];
export const avatarColor = (s) => AV[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length];
export const cap = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

// ---------------------------------------------------------------- icons (lucide-style, 24x24 stroke)
const P = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  pos: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  orders: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/>',
  tables: '<path d="M3 9h18M5 9v10M19 9v10M8 5h8"/><circle cx="12" cy="14" r="0"/>',
  kitchen: '<path d="M6 13.9A4 4 0 0 1 7.4 6 5 5 0 0 1 16.6 6 4 4 0 0 1 18 13.9V20H6z"/><path d="M6 17h12"/>',
  menu: '<path d="M3 2v7c0 1.1.9 2 2 2h2a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>',
  inventory: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3.3 7L12 12l8.7-5M12 22V12"/>',
  reservations: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/>',
  customers: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  staff: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  coupons: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/><path d="M13 5v2M13 17v2M13 11v2"/>',
  expenses: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  reports: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-6"/>',
  feedback: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  audit: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  printer: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>', phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', fire: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.2 1.6 1.2 2.8 2.5 2.8z"/>',
  menuBars: '<path d="M4 6h16M4 12h16M4 18h16"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>', upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>', qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
  alert: '<path d="m10.3 3.9-8.5 14.7A2 2 0 0 0 3.5 21h17a2 2 0 0 0 1.7-2.4L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>', bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"/>',
  truck: '<path d="M1 3h15v13H1zM16 8h4l3 3v5h-7"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
  chair: '<path d="M5 11V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7M3 11h18v3H3zM5 14v8M19 14v8"/>', star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>', key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>', play: '<path d="m5 3 14 9-14 9z"/>',
  split: '<path d="M16 3h5v5M8 3H3v5M12 22v-8.3a4 4 0 0 0-1.2-2.8L3 3M21 3l-7.8 7.8"/>', move: '<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>', eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  wallet: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/>', copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>', send: '<path d="m22 2-7 20-4-9-9-4zM22 2 11 13"/>',
  chef: '<path d="M6 13.9A4 4 0 0 1 7.4 6 5 5 0 0 1 16.6 6 4 4 0 0 1 18 13.9V20H6z"/><path d="M6 17h12"/>', percent: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  salad: '<path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M7 11c0-2.8 2.2-5 5-5M12 11c0-2 1.3-3.6 3-4.3M16.5 11a3 3 0 0 1 3-3"/>',
  cloche: '<path d="M3 18h18M4 18a8 8 0 0 1 16 0M12 6V4M10 4h4"/>',
  pizza: '<path d="M12 22 3 6c5.6-3 12.4-3 18 0z"/><path d="M5.3 9.5c4.4-2 9-2 13.4 0"/><circle cx="10" cy="12" r="1"/><circle cx="14" cy="15" r="1"/>',
  cake: '<path d="M4 21V13a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8M2 21h20M4 16c2 1.3 4 1.3 6 0s4-1.3 6 0 4 1.3 4 0M12 11V7M12 7a1.5 1.5 0 0 0 1.5-1.5C13.5 4 12 3 12 3s-1.5 1-1.5 2.5A1.5 1.5 0 0 0 12 7z"/>',
  cup: '<path d="M6 8h12l-1.5 12.5a1.5 1.5 0 0 1-1.5 1.5H9a1.5 1.5 0 0 1-1.5-1.5zM5 8h14M9 8l1-5h4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  droplet: '<path d="M12 2.7s6 6.4 6 11.3a6 6 0 0 1-12 0c0-4.9 6-11.3 6-11.3z"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
};
// muted category hues for POS tiles and menu swatches (distinct but calm)
const CAT = ['#2d5bd0', '#1f7a4c', '#a96500', '#6249b8', '#c4342f', '#1d6f85', '#56702a', '#8a3a62'];
export const catColor = (i) => CAT[((Number(i) || 0) % CAT.length + CAT.length) % CAT.length];
/** Icon for a menu category: its stored icon key if known, else guessed from the name. */
export function catIcon(c) {
  if (c?.icon && P[c.icon]) return c.icon;
  const n = String(c?.name || '').toLowerCase();
  if (/drink|bar|beverage|coffee|tea|juice|cocktail|wine|beer/.test(n)) return 'cup';
  if (/dessert|sweet|cake|bakery|pastry/.test(n)) return 'cake';
  if (/pizza/.test(n)) return 'pizza';
  if (/starter|salad|appetizer|soup|small|side/.test(n)) return 'salad';
  return 'cloche';
}
export const icon = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.dashboard}</svg>`;

// ---------------------------------------------------------------- DOM helpers
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
/** Delegated events: on(root, 'click', '[data-act]', (e, el) => ...) */
export function on(root, type, sel, fn) {
  root.addEventListener(type, (e) => { const el = e.target.closest(sel); if (el && root.contains(el)) fn(e, el); });
}
export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value;
  }
  return o;
}

// ---------------------------------------------------------------- toast
export function toast(msg, type = 'info') {
  let box = $('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = `toast ${type === 'error' ? 'err' : type === 'success' ? 'ok' : ''}`;
  t.innerHTML = `${icon(type === 'error' ? 'alert' : type === 'success' ? 'check' : 'bell')}<span>${esc(msg)}</span>`;
  box.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = '.3s'; setTimeout(() => t.remove(), 300); }, type === 'error' ? 4500 : 2800);
}
export const fail = (e) => toast(e.message || String(e), 'error');

// ---------------------------------------------------------------- modal
export function modal({ title, body = '', foot, size = '', onSubmit, onOpen, closable = true }) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<form class="modal ${size}" novalidate>
    <div class="modal-h"><h2>${title}</h2>${closable ? `<button type="button" class="btn ghost icon" data-close>${icon('x')}</button>` : ''}</div>
    <div class="modal-b">${body}</div>
    ${foot !== null ? `<div class="modal-f">${foot ?? `<button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">Save</button>`}</div>` : ''}
  </form>`;
  document.body.appendChild(ov);
  const form = ov.querySelector('form');
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape' && closable) close(); };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov && closable) close(); });
  on(ov, 'click', '[data-close]', close);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    // ignore implicit submits from untyped action buttons inside the body
    if (e.submitter && !e.submitter.hasAttribute('type') && e.submitter.closest('.modal-b')) return;
    if (!onSubmit) return close();
    const btn = form.querySelector('[type=submit]');
    if (btn) btn.disabled = true;
    try { const r = await onSubmit(formData(form), form); if (r !== false) close(); }
    catch (err) { fail(err); }
    finally { if (btn) btn.disabled = false; }
  });
  const ctx = { el: ov, form, close };
  onOpen?.(ctx);
  setTimeout(() => form.querySelector('input:not([type=hidden]):not([type=checkbox]), select, textarea')?.focus(), 30);
  return ctx;
}
export function confirmBox(message, { title = 'Are you sure?', ok = 'Confirm', danger = true, input } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({
      title, size: 'narrow',
      body: `<p class="muted" style="margin:0">${message}</p>${input ? `<label class="field" style="margin-top:14px">${input}<input name="value" required></label>` : ''}`,
      foot: `<button type="button" class="btn" data-close>Cancel</button><button class="btn ${danger ? 'danger solid' : 'primary'}" type="submit">${ok}</button>`,
      onSubmit: (d) => { done = true; resolve(input ? d.value : true); },
    });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { obs.disconnect(); if (!done) resolve(false); } });
    obs.observe(document.body, { childList: true });
  });
}

// ---------------------------------------------------------------- theme
export function initTheme() {
  const saved = (() => { try { return localStorage.getItem('ros-theme'); } catch { return null; } })();
  const t = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = t;
  return t;
}
export function toggleTheme() {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('ros-theme', t); } catch { /* ignore */ }
  return t;
}

// ---------------------------------------------------------------- charts (SVG)
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
export const PALETTE = () => [css('--accent'), css('--green'), css('--amber'), css('--violet'), css('--red'), '#1d6f85', '#56702a', '#8a3a62'];

/** Area/line chart. series: [{name, values:[n], color}] labels: [str] */
export function lineChart({ labels, series, height = 260, width = 1000, fmt = (v) => compact(v) }) {
  const W = width, H = height, pl = 46, pr = 12, pt = 14, pb = 28;
  const max = Math.max(1, ...series.flatMap((s) => s.values)) * 1.1;
  const x = (i) => pl + (labels.length <= 1 ? 0 : (i * (W - pl - pr)) / (labels.length - 1));
  const y = (v) => pt + (H - pt - pb) * (1 - v / max);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = (max / 4) * i; g += `<line class="grid-line" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`; }
  const step = Math.ceil(labels.length / 8);
  labels.forEach((l, i) => { const last = labels.length - 1; if ((i % step === 0 && last - i >= step / 2) || i === last) g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`; });
  const id = 'g' + Math.random().toString(36).slice(2, 8);
  series.forEach((s, si) => {
    const c = s.color || PALETTE()[si];
    const pts = s.values.map((v, i) => `${x(i)},${y(v)}`);
    if (!pts.length) return;
    if (si === 0) g += `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".28"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>
      <path d="M${pts[0]} L${pts.join(' L')} L${x(s.values.length - 1)},${y(0)} L${x(0)},${y(0)} Z" fill="url(#${id})" class="chart-area"/>`;
    g += `<path d="M${pts.join(' L')}" pathLength="1" fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" class="${s.dash ? '' : 'chart-line'}" ${s.dash ? 'stroke-dasharray="6 6" opacity=".85"' : ''} style="animation-delay:${0.15 + si * 0.25}s"/>`;
    s.values.forEach((v, i) => { g += `<circle class="chart-dot" style="animation-delay:${0.4 + i * (0.5 / Math.max(1, s.values.length))}s" cx="${x(i)}" cy="${y(v)}" r="${s.values.length > 20 ? 0 : 2.4}" fill="${c}"></circle><circle cx="${x(i)}" cy="${y(v)}" r="9" fill="transparent"><title>${esc(labels[i])}: ${esc(s.fmt ? s.fmt(v) : fmt(v))}</title></circle>`; });
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="--fs:${Math.round(W / 75)}px">${g}</svg>`;
}

/** Vertical bars. */
export function barChart({ labels, values, height = 200, width = 760, color, fmt = (v) => compact(v), highlight }) {
  const W = width, H = height, pl = 40, pr = 8, pt = 10, pb = 26;
  const max = Math.max(1, ...values) * 1.1;
  const bw = (W - pl - pr) / Math.max(1, values.length);
  const y = (v) => pt + (H - pt - pb) * (1 - v / max);
  let g = '';
  for (let i = 0; i <= 3; i++) { const v = (max / 3) * i; g += `<line class="grid-line" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`; }
  const c = color || css('--accent');
  values.forEach((v, i) => {
    const bx = pl + i * bw + bw * 0.18, w = bw * 0.64;
    g += `<rect class="chart-bar" style="animation-delay:${0.05 + i * (0.6 / Math.max(1, values.length))}s;transform-box:fill-box" x="${bx}" y="${y(v)}" width="${w}" height="${Math.max(0, y(0) - y(v))}" rx="4" fill="${c}" opacity="${highlight !== undefined && highlight !== i ? 0.45 : 1}"><title>${esc(labels[i])}: ${esc(fmt(v))}</title></rect>`;
    if (values.length <= 12 || i % 3 === 0) g += `<text x="${bx + w / 2}" y="${H - 8}" text-anchor="middle">${esc(labels[i])}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="--fs:${Math.round(W / 75)}px">${g}</svg>`;
}

/** Donut with legend. data: [{label, value}] */
export function donut({ data, size = 170, fmt = (v) => compact(v), center }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = 60, c = 2 * Math.PI * r;
  let off = 0, arcs = '';
  const pal = PALETTE();
  data.forEach((d, i) => {
    const len = (d.value / total) * c;
    arcs += `<circle class="donut-arc" style="--c:${c};animation-delay:${0.1 + i * 0.12}s" r="${r}" cx="80" cy="80" fill="none" stroke="${pal[i % pal.length]}" stroke-width="22" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"><title>${esc(d.label)}: ${esc(fmt(d.value))}</title></circle>`;
    off += len;
  });
  const legend = data.map((d, i) => `<div class="row between small" style="padding:3px 0"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${pal[i % pal.length]};margin-right:8px"></i>${esc(d.label)}</span><b class="num">${esc(fmt(d.value))} <span class="faint">${Math.round((d.value / total) * 100)}%</span></b></div>`).join('');
  return `<div class="row" style="gap:20px;align-items:center;flex-wrap:wrap"><svg viewBox="0 0 160 160" width="${size}" height="${size}" style="flex:none">${arcs}
    <text x="80" y="76" text-anchor="middle" style="font-size:12px;fill:var(--text-3)">${esc(center?.label || 'Total')}</text>
    <text x="80" y="96" text-anchor="middle" style="font-size:17px;font-weight:600;fill:var(--text)">${esc(center?.value ?? compact(total))}</text></svg>
    <div class="grow" style="min-width:160px">${legend}</div></div>`;
}

export function hbars(rows, { fmt = (v) => compact(v), color } = {}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return rows.map((r) => `<div class="bar-row"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(r.label)}">${esc(r.label)}</span>
    <div class="bar-track"><div class="bar-fill" style="width:${(r.value / max) * 100}%;${color ? `background:${color}` : ''}"></div></div><b class="num" style="text-align:right">${esc(fmt(r.value))}</b></div>`).join('') || '<div class="empty small">No data yet</div>';
}

const reduceMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
/** Animate .kpi .value numbers counting up from zero. Skips compound values and respects reduced-motion. */
export function countUp(root = document) {
  if (reduceMotion()) return;
  root.querySelectorAll('.kpi .value').forEach((el) => {
    if (el.children.length || el.dataset.counted) return;
    const m = el.textContent.trim().match(/^(\D*?)([\d,]+(?:\.\d+)?)(.*)$/s);
    if (!m) return;
    const pre = m[1], numStr = m[2], post = m[3];
    const decimals = (numStr.split('.')[1] || '').length;
    const target = parseFloat(numStr.replace(/,/g, ''));
    if (!isFinite(target) || target <= 0) return;
    el.dataset.counted = '1';
    const dur = 700, t0 = performance.now();
    const fmt = (v) => pre + v.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + post;
    const step = (t) => { const p = Math.min(1, (t - t0) / dur); el.textContent = fmt(target * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); else el.textContent = pre + numStr + post; };
    requestAnimationFrame(step);
  });
}

// ---------------------------------------------------------------- PDF export
// A small, dependency-free PDF writer for table reports (works offline, no CDN).
// Uses the built-in Helvetica fonts, so text is limited to Latin characters (others print as "?").
const HELV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const WIN = { 0x20ac: 0x80, 0x2026: 0x85, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x2122: 0x99, 0x202f: 0x20, 0x2009: 0x20, 0x2192: 0x3e };
const pdfChars = (t) => [...String(t ?? '')].map((ch) => { const c = ch.codePointAt(0); if (c >= 32 && c < 127) return c; if (WIN[c]) return WIN[c]; if (c >= 0xa0 && c <= 0xff) return c; return 63; });
const textW = (t, size, bold) => pdfChars(t).reduce((w, c) => w + (c >= 32 && c < 127 ? HELV[c - 32] : 556), 0) * size / 1000 * (bold ? 1.06 : 1);
const pdfStr = (t) => '(' + pdfChars(t).map((c) => (c === 40 || c === 41 || c === 92 ? '\\' : '') + String.fromCharCode(c)).join('') + ')';
function fitText(t, max, size, bold) {
  t = String(t ?? '').replace(/\s+/g, ' ').trim();
  if (textW(t, size, bold) <= max) return t;
  while (t.length > 1 && textW(t + '...', size, bold) > max) t = t.slice(0, -1);
  return t + '...';
}

/**
 * Download a table as a PDF report.
 * columns: [{ label, value: (row) => any, type: 'text' | 'num' | 'money', total?: true }]
 */
export function downloadPDF(fileName, title, columns, rows, { subtitle = '' } = {}) {
  if (!rows.length) return toast('Nothing to export');
  const land = columns.length > 5;
  const W = land ? 842 : 595, H = land ? 595 : 842, M = 36, FS = 8.5, RH = 17, avail = W - 2 * M;
  const right = (c) => c.type === 'num' || c.type === 'money';
  const show = (c, v) => (c.type === 'money' ? money(v) : c.type === 'num' ? num(v, 2) : v == null || v === '' ? '-' : String(v));
  const cells = rows.map((r) => columns.map((c) => show(c, c.value(r))));
  const hasTotal = columns.some((c) => c.total);
  const totals = hasTotal ? columns.map((c, i) => (c.total ? show(c, rows.reduce((s, r) => s + (Number(c.value(r)) || 0), 0)) : i === 0 ? 'Total' : '')) : null;
  // column widths: natural width, then squeeze text columns (or stretch all) to fit the page
  let w = columns.map((c, i) => Math.max(textW(c.label, FS, true), ...cells.map((r) => textW(r[i], FS)), totals ? textW(totals[i], FS, true) : 0) + 14);
  w = w.map((x) => Math.min(x, avail * 0.45));
  let sum = w.reduce((a, b) => a + b, 0);
  if (sum > avail) {
    const fixed = w.reduce((a, x, i) => a + (right(columns[i]) ? x : 0), 0);
    const k = Math.max(0.2, (avail - fixed) / (sum - fixed));
    w = w.map((x, i) => (right(columns[i]) ? x : x * k));
    sum = w.reduce((a, b) => a + b, 0);
  }
  w = w.map((x) => x * avail / sum);

  const pages = []; let ops = [], y = 0;
  const txt = (x, yy, t, size, bold, gray) => ops.push(`${gray ? '0.42 0.46 0.52' : '0.11 0.14 0.17'} rg BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td ${pdfStr(t)} Tj ET`);
  const rect = (x, yy, ww, hh, rgb) => ops.push(`${rgb} rg ${x.toFixed(2)} ${yy.toFixed(2)} ${ww.toFixed(2)} ${hh.toFixed(2)} re f`);
  const line = (yy) => ops.push(`0.86 0.88 0.91 RG 0.5 w ${M} ${yy.toFixed(2)} m ${W - M} ${yy.toFixed(2)} l S`);
  const row = (vals, bold) => {
    let x = M;
    vals.forEach((v, i) => {
      const t = fitText(v, w[i] - 12, FS, bold);
      txt(right(columns[i]) ? x + w[i] - 6 - textW(t, FS, bold) : x + 6, y - RH + 5.5, t, FS, bold);
      x += w[i];
    });
  };
  const head = () => {
    y = H - M;
    if (pages.length === 0) {
      rect(M, y - 3, 34, 3, '0.18 0.36 0.82');
      txt(M, y - 22, ORG || 'RestaurantOS', 16, true);
      txt(M, y - 40, title, 11.5, true);
      const meta = [subtitle, `${rows.length} record${rows.length === 1 ? '' : 's'}`, `Generated ${new Date().toLocaleString()}`].filter(Boolean).join('   |   ');
      txt(M, y - 55, meta, 8.5, false, true);
      y -= 70;
    } else { txt(M, y - 10, `${ORG ? ORG + ' - ' : ''}${title} (continued)`, 9, true, true); y -= 22; }
    rect(M, y - RH, avail, RH, '0.93 0.95 0.98');
    row(columns.map((c) => c.label), true);
    y -= RH; line(y);
  };
  const newPage = () => { if (ops.length) pages.push(ops); ops = []; head(); };
  newPage();
  cells.forEach((r, idx) => {
    if (y - RH < M + 24) newPage();
    if (idx % 2) rect(M, y - RH, avail, RH, '0.975 0.98 0.985');
    row(r, false); y -= RH; line(y);
  });
  if (totals) { if (y - RH < M + 24) newPage(); rect(M, y - RH, avail, RH, '0.93 0.95 0.98'); row(totals, true); y -= RH; }
  pages.push(ops);

  // assemble the file: 1 catalog, 2 pages, 3-4 fonts, then page + content per page
  const objs = [];
  const kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  pages.forEach((p, i) => {
    const foot = `0.42 0.46 0.52 rg BT /F1 7.5 Tf ${M} 20 Td ${pdfStr(`${title} - page ${i + 1} of ${pages.length}`)} Tj ET`;
    const stream = [...p, foot].join('\n');
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`);
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const bytes = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  a.download = fileName.replace(/[^\w.-]+/g, '-');
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('PDF downloaded');
}

/** short beep for new orders (Web Audio, no asset needed) */
export function beep(freq = 880, ms = 160, times = 2) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq; o.type = 'sine'; o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime + i * (ms / 1000 + 0.08);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      o.start(t); o.stop(t + ms / 1000 + 0.02);
    }
  } catch { /* ignore */ }
}

/** Adds a Show/Hide button to every password input inside root (sign-in pages). */
export function passwordToggles(root = document) {
  root.querySelectorAll('input[type=password]:not([data-pw])').forEach((inp) => {
    inp.dataset.pw = '1';
    const wrap = document.createElement('div');
    wrap.className = 'pw-wrap';
    inp.replaceWith(wrap);
    wrap.appendChild(inp);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pw-toggle'; b.textContent = 'Show';
    b.setAttribute('aria-label', 'Show password');
    b.onclick = () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); inp.focus(); };
    wrap.appendChild(b);
  });
}

// ---------------------------------------------------------------- responsive tables
// On phones, every table.tbl turns into a stack of cards. Each cell gets a data-label
// copied from its column header so CSS can print "Price  $14.00" on its own line.
function labelTables(root = document) {
  for (const t of root.querySelectorAll('table.tbl:not(.no-stack)')) {
    const heads = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    if (!heads.length) continue;
    t.classList.add('stack');
    for (const tr of t.querySelectorAll('tbody tr')) {
      [...tr.children].forEach((td, i) => {
        if (td.colSpan > 1) { td.dataset.full = '1'; return; }
        if (!td.hasAttribute('data-label')) td.setAttribute('data-label', heads[i] || '');
      });
    }
  }
}
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
  let queued = false;
  const run = () => { queued = false; labelTables(); };
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } })
    .observe(document.documentElement, { childList: true, subtree: true });
}
