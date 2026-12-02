/* EduTrack — main app: routing, screens, features. */
(() => {
'use strict';

// ---------------- utilities ----------------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STATUS = { P: 'Present', A: 'Absent', L: 'Late', E: 'Excused' };
const METHOD = { manual: 'Manual', face: 'Face scan', live: 'Face + liveness', bio: 'Fingerprint', code: 'Code only', 'face+bio': 'Face + fingerprint', 'pass+face': 'Fingerprint + face', pass: 'Fingerprint pass', 'pass+teacher': 'Fingerprint + teacher' };
const VERIFIED = new Set(['live', 'face+bio', 'pass+face', 'pass', 'pass+teacher']);
const fmtDate = iso => new Date(iso + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const fmtTime = t => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00'); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
const hue = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const avatar = (s, cls = '') => s?.photo
  ? `<img class="avatar ${cls}" src="${esc(s.photo)}" alt="">`
  : `<span class="avatar ${cls}" style="background:hsl(${hue(s?.name)} 55% 50%)">${esc(initials(s?.name))}</span>`;
const pctBadge = (pct, low) => pct == null ? '<span class="badge">—</span>' : `<span class="badge ${pct < low ? 'bad' : pct < low + 10 ? 'warn' : 'ok'}">${pct}%</span>`;
const letter = p => p >= 90 ? 'A+' : p >= 80 ? 'A' : p >= 70 ? 'B' : p >= 60 ? 'C' : p >= 50 ? 'D' : 'F';
const download = (name, text, type = 'text/csv') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
const csv = rows => rows.map(r => r.map(v => /[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : (v ?? '')).join(',')).join('\n');
const beep = (ok = true) => {
  try {
    const ac = beep.ac || (beep.ac = new (window.AudioContext || window.webkitAudioContext)());
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = ok ? 880 : 220; g.gain.value = 0.08;
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + (ok ? 0.12 : 0.25));
  } catch {}
  if (navigator.vibrate) navigator.vibrate(ok ? 60 : [80, 60, 80]);
};

const P = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',
  face: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="9" cy="10" r=".5"/><circle cx="15" cy="10" r=".5"/><path d="M9 15c1.5 1.3 4.5 1.3 6 0M12 10v3"/>',
  finger: '<path d="M12 11v3a8 8 0 0 1-1.5 4.7"/><path d="M8 6.8A6 6 0 0 1 18 11v1.5a15 15 0 0 1-.7 4.5"/><path d="M6 10a6 6 0 0 1 .5-2.4M6 13.5V11M8.5 21A12 12 0 0 0 9 18M15 15.5a11 11 0 0 1-1.2 4.5M9 11a3 3 0 0 1 6 0v1"/><path d="M3.5 7.5A10 10 0 0 1 20 5"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 19.5V21.5M20 19v3H6.5"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 16v-5M12 16V7M17 16v-8"/>',
  cal: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  award: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 8 5-3 5 3-1.5-8"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  dl: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 6l3 3M14.5 8.5l2 2"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  pin: '<path d="M12 17v5M9 10.8V4h6v6.8l3 3.2v2H6v-2z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  max: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  flip: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="16" cy="10" r="1.2"/><path d="M12 21a2.5 2.5 0 0 1 0-5h1.5a2 2 0 0 0 2-2"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

// ---------------- UI primitives ----------------
function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 2800);
}
function modal(html, { wide = false, onClose } = {}) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => { bg.remove(); onClose && onClose(); };
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(bg);
  const first = bg.querySelector('input:not([type=hidden]),select,textarea');
  if (first && matchMedia('(pointer:fine)').matches) first.focus();
  return { el: bg.firstElementChild, close };
}
const mHead = title => `<div class="modal-h"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>`;
function confirmBox(msg, okLabel = 'Delete') {
  return new Promise(res => {
    const m = modal(`${mHead('Are you sure?')}<p>${esc(msg)}</p><div class="modal-f"><button class="btn" data-close>Cancel</button><button class="btn primary" id="cOk">${esc(okLabel)}</button></div>`, { onClose: () => res(false) });
    $('#cOk', m.el).onclick = () => { res(true); m.el.parentElement.remove(); };
  });
}
const formData = form => Object.fromEntries(new FormData(form).entries());

// ---------------- state ----------------
const db = Store.load();
let me = null;
let cleanup = null;    // called when leaving a view (stop camera etc.)
let installEvt = null;
const SESSION = 'edutrack.session';
const isStaff = () => me && (me.role === 'admin' || me.role === 'teacher');
const T = () => {
  const uni = db.settings.instType !== 'school';
  return { cls: uni ? 'Course' : 'Class', clss: uni ? 'Courses' : 'Classes', teacher: uni ? 'Lecturer' : 'Teacher', id: uni ? 'Reg. no' : 'Roll no' };
};
const myStudent = () => me?.role === 'student' ? Store.student(me.studentId) : null;
const qs = () => new URLSearchParams(location.hash.split('?')[1] || '');
const go = (path, params) => { location.hash = '#/' + path + (params ? '?' + new URLSearchParams(params) : ''); };

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });

// ---------------- auth screens ----------------
function renderSetup() {
  $('#app').innerHTML = `
  <div class="auth"><div class="card">
    <img class="logo" src="icons/icon.svg" alt="">
    <h1>Welcome to EduTrack</h1>
    <p class="lead">Set up your institution on the device teachers will use.</p>
    <form id="setup">
      <label class="f">Institution name<input name="instName" required placeholder="e.g. City Grammar School"></label>
      <div class="f" style="font-size:13px;font-weight:600;color:var(--muted)">Type</div>
      <div class="type-pick">
        <label><input type="radio" name="instType" value="school" checked>School</label>
        <label><input type="radio" name="instType" value="college">College</label>
        <label><input type="radio" name="instType" value="university">University</label>
      </div>
      <label class="f">Your name (admin)<input name="name" required placeholder="Principal / Admin name"></label>
      <label class="f">Username<input name="username" required autocapitalize="none" autocomplete="username" value="admin"></label>
      <label class="f">PIN (4–8 digits)<input name="pin" class="pin" required inputmode="numeric" pattern="\\d{4,8}" type="password" autocomplete="new-password"></label>
      <label class="check"><input type="checkbox" name="demo" checked> Load demo students, classes &amp; history</label>
      <button class="btn primary lg block" style="margin-top:10px">Create &amp; continue</button>
    </form>
  </div></div>`;
  $('#setup').onsubmit = async e => {
    e.preventDefault();
    const f = formData(e.target);
    db.settings.instName = f.instName.trim(); db.settings.instType = f.instType;
    const admin = await Store.addUser({ name: f.name.trim(), role: 'admin', username: f.username, pin: f.pin });
    db.settings.setupDone = true;
    if (f.demo) await Store.seedDemo();
    Store.save();
    login(admin);
    if (await Bio.available()) setTimeout(() => offerBio(), 600);
  };
}

async function renderLogin() {
  const bioOK = await Bio.available();
  const anyCred = db.users.some(u => u.credIds?.length);
  $('#app').innerHTML = `
  <div class="auth"><div class="card">
    <img class="logo" src="icons/icon.svg" alt="">
    <h1>${esc(db.settings.instName || 'EduTrack')}</h1>
    <p class="lead">Sign in to continue</p>
    ${bioOK && anyCred ? `
      <button class="bio-big" id="bioLogin" aria-label="Sign in with fingerprint or Face ID">${icon('finger')}</button>
      <p class="muted small" style="text-align:center;margin:-6px 0 0">Tap to use fingerprint / Face ID</p>
      <div class="divider">or use PIN</div>` : ''}
    <form id="login">
      <label class="f">Username / ${esc(T().id)}<input name="username" required autocapitalize="none" autocomplete="username"></label>
      <label class="f">PIN<input name="pin" class="pin" required inputmode="numeric" type="password" autocomplete="current-password"></label>
      <button class="btn primary lg block">Sign in</button>
    </form>
    <a class="choice slim" href="#/me" style="margin-top:16px"><span class="ch-ic">🎓</span><div><b>Student? Check in here</b><span>Use your linked phone</span></div>${icon('next')}</a>
  </div></div>`;
  $('#login').onsubmit = async e => {
    e.preventDefault();
    const f = formData(e.target);
    const u = await Store.checkLogin(f.username, f.pin);
    if (!u) { toast('Wrong username or PIN', 'bad'); beep(false); return; }
    login(u);
  };
  const b = $('#bioLogin');
  if (b) {
    b.onclick = bioLogin;
    if (localStorage.getItem('edutrack.lastBio')) setTimeout(bioLogin, 300);
  }
}
async function bioLogin() {
  try {
    const all = db.users.flatMap(u => u.credIds || []);
    const id = await Bio.verify(all);
    const u = db.users.find(x => x.credIds?.includes(id));
    if (!u) { toast('This fingerprint is not linked to an account', 'bad'); return; }
    localStorage.setItem('edutrack.lastBio', '1');
    beep(); login(u);
  } catch (err) { toast(Bio.explain(err), 'bad'); }
}
function login(u) {
  me = u; localStorage.setItem(SESSION, u.id); sessionStorage.setItem('edutrack.unlocked', '1');
  toast('Welcome, ' + u.name.split(' ')[0], 'ok');
  const target = u.role === 'student' ? '#/my' : '#/dashboard';
  if (location.hash === target) route(); else location.hash = target;
}
function logout() {
  me = null; localStorage.removeItem(SESSION); localStorage.removeItem('edutrack.lastBio');
  sessionStorage.removeItem('edutrack.unlocked');
  history.replaceState(null, '', location.pathname); route();
}
function renderLock() {
  $('#app').innerHTML = `<div class="auth"><div class="card" style="text-align:center">
    <img class="logo" src="icons/icon.svg" alt="">
    <h1>App locked</h1><p class="lead">${esc(me.name)}</p>
    <button class="bio-big" id="unlock">${icon('finger')}</button>
    <p class="muted small">Unlock with fingerprint / Face ID</p>
    <button class="btn block" id="usePin" style="margin-top:10px">Sign in with PIN instead</button></div></div>`;
  const unlock = async () => {
    try { const id = await Bio.verify(me.credIds); if (me.credIds.includes(id)) { sessionStorage.setItem('edutrack.unlocked', '1'); route(); } }
    catch (err) { toast(Bio.explain(err), 'bad'); }
  };
  $('#unlock').onclick = unlock; $('#usePin').onclick = logout;
  setTimeout(unlock, 300);
}
async function offerBio() {
  if (!me || me.credIds?.length) return;
  const m = modal(`${mHead('Enable fingerprint login?')}
    <div style="text-align:center"><div class="bio-big" style="cursor:default">${icon('finger')}</div></div>
    <p>Use this phone's fingerprint or Face ID to sign in quickly and to sign attendance registers. Your fingerprint never leaves the device.</p>
    <div class="modal-f"><button class="btn" data-close>Not now</button><button class="btn primary" id="en">Enable</button></div>`);
  $('#en', m.el).onclick = async () => { m.close(); await registerBio(); };
}
async function registerBio() {
  if (me.role === 'student' && db.settings.oneDevice && me.credIds?.length) {
    toast('Your account is already linked to another phone. Ask your teacher to reset it.', 'bad'); return;
  }
  try {
    const id = await Bio.register(me, db.settings.instName);
    me.credIds = [...(me.credIds || []), id]; Store.save();
    toast('Fingerprint / Face ID enabled', 'ok'); beep();
    if (location.hash.includes('settings')) route();
  } catch (err) { toast(Bio.explain(err), 'bad'); }
}

// ---------------- camera switch (front / back) ----------------
function camSwitch(vid, key, onSwitched) {
  const box = vid.closest('.cam'); if (!box || box.querySelector('.cam-tools')) return;
  const tools = document.createElement('div'); tools.className = 'cam-tools';
  const label = () => Face.facing === 'environment' ? 'Use front camera' : 'Use back camera';
  tools.innerHTML = `<button type="button" class="cam-btn">${icon('flip')}<span>${label()}</span></button>`;
  box.appendChild(tools);
  const b = tools.firstElementChild;
  b.onclick = async () => {
    const next = Face.facing === 'environment' ? 'user' : 'environment';
    b.disabled = true;
    try { await Face.startCamera(vid, next); Face.setPref(key, next); b.lastElementChild.textContent = label(); onSwitched && onSwitched(); }
    catch (err) { toast('Could not switch camera: ' + (err.message || err.name), 'bad'); }
    b.disabled = false;
  };
}

// ---------------- themes ----------------
const ACCENTS = [['indigo', 'Indigo', '#4f46e5'], ['emerald', 'Emerald', '#059669'], ['ocean', 'Ocean', '#0284c7'], ['violet', 'Violet', '#7c3aed'], ['rose', 'Rose', '#e11d48'], ['amber', 'Amber', '#d97706']];
const LOOK_KEY = 'edutrack.look';
function getLook() {
  try { return { accent: 'indigo', mode: 'auto', ...JSON.parse(localStorage.getItem(LOOK_KEY) || '{}') }; } catch { return { accent: 'indigo', mode: 'auto' }; }
}
function setLook(l) { try { localStorage.setItem(LOOK_KEY, JSON.stringify(l)); } catch {} applyTheme(); }
function themePickerHTML() {
  const l = getLook();
  return `<div class="f" style="margin-bottom:8px">Colour</div>
    <div class="swatches" id="swatches">${ACCENTS.map(([k, n, c]) => `<button type="button" data-a="${k}" class="${l.accent === k ? 'on' : ''}" style="--sw:${c}" title="${n}"><i></i><span>${n}</span></button>`).join('')}</div>
    <div class="f" style="margin:14px 0 8px">Mode</div>
    <div class="tabs" id="modes">${[['auto', 'Auto'], ['light', '☀️ Light'], ['dark', '🌙 Dark']].map(([k, n]) => `<button type="button" data-v="${k}" class="${l.mode === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
}
function bindThemePicker(root, onChange) {
  $('#swatches', root).onclick = e => { const b = e.target.closest('button'); if (!b) return; setLook({ ...getLook(), accent: b.dataset.a }); $$('#swatches button', root).forEach(x => x.classList.toggle('on', x === b)); onChange && onChange(); };
  $('#modes', root).onclick = e => { const b = e.target.closest('button'); if (!b) return; setLook({ ...getLook(), mode: b.dataset.v }); $$('#modes button', root).forEach(x => x.classList.toggle('on', x === b)); onChange && onChange(); };
}
function openThemePicker() {
  const m = modal(`${mHead('Theme')}${themePickerHTML()}<div class="modal-f"><button class="btn primary" data-close>Done</button></div>`);
  bindThemePicker(m.el);
}
const GUIDE = 'guide/EduTrack-Guide.pdf';

// ---------------- shell ----------------
function navItems() {
  const t = T();
  if (me.role === 'student') return [
    ['my', 'home', 'Home'], ['timetable', 'cal', 'Timetable'],
    ['grades', 'award', 'Results'], ['notices', 'bell', 'Notices'], ['settings', 'gear', 'Settings'],
  ];
  const items = [
    ['dashboard', 'home', 'Dashboard'], ['live', 'shield', 'Live check-in'], ['attendance', 'check', 'Register'], ['kiosk', 'face', 'Face-only scan'],
    ['students', 'users', 'Students'], ['classes', 'book', t.clss], ['reports', 'chart', 'Reports'],
    ['timetable', 'cal', 'Timetable'], ['grades', 'award', 'Grades'], ['notices', 'bell', 'Notices'], ['settings', 'gear', 'Settings'],
  ];
  return items;
}
function bottomItems() {
  return me.role === 'student'
    ? [['my', 'home', 'Home'], ['timetable', 'cal', 'Timetable'], ['grades', 'award', 'Results'], ['notices', 'bell', 'Notices']]
    : [['dashboard', 'home', 'Home'], ['attendance', 'check', 'Register'], ['live', 'shield', 'Check-in', 1], ['students', 'users', 'Students'], ['reports', 'chart', 'Reports']];
}
function shell(title, current, body, actions = '') {
  const s = db.settings;
  $('#app').innerHTML = `
  <div class="shell">
    <aside class="sidebar" id="sidebar">
      <div class="brand"><img src="icons/icon.svg" alt=""><div>EduTrack<span class="sub">${esc(s.instName)}</span></div></div>
      <nav class="nav">${navItems().map(([p, i, l]) => `<a href="#/${p}" class="${p === current ? 'active' : ''}">${icon(i)}${esc(l)}</a>`).join('')}
        <a href="${GUIDE}" target="_blank" rel="noopener">${icon('help')}User guide (PDF)</a></nav>
      <div class="me">${avatar(me.role === 'student' ? myStudent() || me : me, 'sm')}
        <div style="flex:1;min-width:0"><div class="name" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(me.name)}</div><div class="tiny muted" style="text-transform:capitalize">${esc(me.role === 'teacher' ? T().teacher : me.role)}</div></div>
        <button class="icon-btn" id="logout" title="Sign out">${icon('out')}</button></div>
    </aside>
    <div class="scrim" id="scrim"></div>
    <div class="main">
      <header class="topbar"><button class="icon-btn menu-btn" id="menu" aria-label="Menu">${icon('menu')}</button><h1>${esc(title)}</h1>${actions}</header>
      <main class="view" id="view">${body}</main>
    </div>
    <nav class="bottombar">${bottomItems().map(([p, i, l, fab]) => `<a href="#/${p}" class="${p === current ? 'active' : ''} ${fab ? 'fab' : ''}">${fab ? `<span class="f">${icon(i)}</span>` : icon(i)}${esc(l)}</a>`).join('')}</nav>
  </div>`;
  const sb = $('#sidebar'), sc = $('#scrim');
  $('#menu').onclick = () => { sb.classList.add('open'); sc.classList.add('open'); };
  sc.onclick = () => { sb.classList.remove('open'); sc.classList.remove('open'); };
  $('#logout').onclick = logout;
  return $('#view');
}
const classOptions = (sel, list = Store.classesFor(me)) => list.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
const noClasses = () => `<div class="card empty">${icon('book')}<p>No ${T().clss.toLowerCase()} yet.</p>${me.role === 'admin' ? `<a class="btn primary" href="#/classes">Add a ${T().cls.toLowerCase()}</a>` : '<p class="small">Ask the admin to assign you one.</p>'}</div>`;

// ---------------- dashboard (staff) ----------------
function viewDashboard() {
  const t = T(), today = todayISO(), low = db.settings.lowAttendance;
  const classes = Store.classesFor(me);
  const studentIds = new Set(classes.flatMap(c => Store.studentsIn(c.id).map(s => s.id)));
  const sum = Store.daySummary(today);
  const marked = sum.P + sum.A + sum.L;
  const todayPct = marked ? Math.round((sum.P + sum.L) / marked * 100) : null;
  const dow = new Date().getDay();
  const todays = db.timetable.filter(x => x.day === dow && classes.some(c => c.id === x.classId)).sort((a, b) => a.start.localeCompare(b.start));
  const hm = new Date().toTimeString().slice(0, 5);
  const nowSlot = todays.find(x => hm >= x.start && hm < x.end), nextSlot = nowSlot || todays.find(x => x.start > hm);
  // last 14 days chart
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDays(today, -i), s = Store.daySummary(d), n = s.P + s.A + s.L;
    days.push({ d, pct: n ? Math.round((s.P + s.L) / n * 100) : null });
  }
  const lowList = [...studentIds].map(id => ({ s: Store.student(id), st: Store.stats(id) }))
    .filter(x => x.st.pct != null && x.st.pct < low).sort((a, b) => a.st.pct - b.st.pct).slice(0, 6);
  const enrolled = [...studentIds].filter(id => Store.student(id).faces?.length).length;
  const phones = [...studentIds].filter(id => Store.student(id).key).length;
  const notices = [...db.announcements].sort((a, b) => (b.pinned - a.pinned) || b.date.localeCompare(a.date)).slice(0, 3);

  const v = shell('Dashboard', 'dashboard', `
    <div class="hero">
      <div class="hero-txt">
        <div class="eyebrow light">${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <h2>${greet()}, ${esc(me.name.split(' ')[0])}</h2>
        <p>${nextSlot ? `${nowSlot ? 'Now' : 'Next'}: <b>${esc(nextSlot.subject)}</b> · ${esc(Store.cls(nextSlot.classId)?.name || '')} · ${esc(nextSlot.start)}` : 'Start a secure check-in for any class.'}</p>
      </div>
      <a class="btn hero-btn" href="#/live${nextSlot ? '?class=' + nextSlot.classId : ''}">${icon('shield')}Start live check-in</a>
    </div>
    <div class="grid g4">
      <div class="card stat"><span class="ic">${icon('users')}</span><span class="v">${studentIds.size}</span><span class="l">Students</span></div>
      <div class="card stat"><span class="ic">${icon('book')}</span><span class="v">${classes.length}</span><span class="l">${t.clss}</span></div>
      <div class="card stat"><span class="ic">${icon('check')}</span><span class="v">${todayPct == null ? '—' : todayPct + '%'}</span><span class="l">Present today (${sum.P + sum.L}/${marked})</span></div>
      <div class="card stat"><span class="ic">${icon('phone')}</span><span class="v">${phones}/${studentIds.size}</span><span class="l">Phones linked · ${enrolled} faces</span></div>
    </div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card">
        <div class="card-h"><h2>Today's schedule</h2><a class="btn sm" href="#/timetable">Timetable</a></div>
        ${todays.length ? `<ul class="list">${todays.map(x => {
          const c = Store.cls(x.classId), done = Object.keys(Store.record(x.classId, today)).filter(k => !k.startsWith('_')).length;
          return `<li><div style="width:52px" class="small"><b>${esc(x.start)}</b><br><span class="muted">${esc(x.end)}</span></div>
            <div class="grow"><div class="name">${esc(x.subject)}</div><div class="small muted">${esc(c?.name)} · ${esc(c?.room || '')}</div></div>
            ${done ? `<span class="badge ok">Marked</span>` : `<a class="btn sm primary" href="#/live?class=${x.classId}">Check in</a>`}</li>`;
        }).join('')}</ul>` : `<div class="empty small">No classes scheduled today.</div>`}
        <div class="row" style="margin-top:12px">
          <a class="btn" href="#/attendance">${icon('check')}Open register</a>
        </div>
      </div>
      <div class="card">
        <div class="card-h"><h2>Attendance — last 14 days</h2></div>
        <div class="chart">${days.map(x => `<div class="col" title="${fmtDate(x.d)}: ${x.pct ?? 'no data'}${x.pct != null ? '%' : ''}"><i style="height:${x.pct ?? 0}%;${x.pct != null && x.pct < low ? 'background:var(--bad)' : ''}"></i><span>${new Date(x.d + 'T00:00').getDate()}</span></div>`).join('')}</div>
      </div>
    </div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card">
        <div class="card-h"><h2>Low attendance (below ${low}%)</h2><a class="btn sm" href="#/reports">All</a></div>
        ${lowList.length ? `<ul class="list">${lowList.map(x => `<li>${avatar(x.s, 'sm')}<div class="grow"><div class="name">${esc(x.s.name)}</div><div class="small muted">${t.id} ${esc(x.s.roll)} · ${x.st.A} absent</div></div>${pctBadge(x.st.pct, low)}</li>`).join('')}</ul>` : `<div class="empty small">Everyone is above ${low}%. 🎉</div>`}
      </div>
      <div class="card">
        <div class="card-h"><h2>Notices</h2><a class="btn sm" href="#/notices">All</a></div>
        ${notices.length ? notices.map(n => `<div style="margin-bottom:10px"><b>${n.pinned ? '📌 ' : ''}${esc(n.title)}</b><div class="small muted">${fmtDate(n.date)} · ${esc(n.by)}</div><div class="small">${esc(n.body)}</div></div>`).join('') : '<div class="empty small">No notices.</div>'}
      </div>
    </div>`);
}

// ---------------- attendance (staff) ----------------
function viewAttendance() {
  const t = T(), classes = Store.classesFor(me);
  if (!classes.length) return shell('Attendance', 'attendance', noClasses());
  const q = qs();
  const classId = classes.some(c => c.id === q.get('class')) ? q.get('class') : (sessionStorage.getItem('et.class') || classes[0].id);
  const cid = classes.some(c => c.id === classId) ? classId : classes[0].id;
  const date = q.get('date') || todayISO();
  sessionStorage.setItem('et.class', cid);
  const students = Store.studentsIn(cid);

  const v = shell('Attendance', 'attendance', `
    <div class="card">
      <div class="row">
        <select class="input inline" id="aClass" style="flex:1;min-width:160px">${classOptions(cid, classes)}</select>
        <input type="date" class="input inline" id="aDate" value="${date}" max="${todayISO()}">
      </div>
      <div class="row" style="margin-top:12px" id="aSummary"></div>
      <div class="row" style="margin-top:12px">
        ${date === todayISO() ? `<a class="btn primary" href="#/live?class=${cid}">${icon('shield')}Start live check-in</a>` : ''}
        <button class="btn" id="allP">${icon('check')}All present</button>
        <button class="btn" id="sign">${icon('finger')}Sign register</button>
      </div>
    </div>
    <div class="card">
      <div class="card-h"><h2>${esc(Store.cls(cid).name)} · ${fmtDate(date)}</h2>
        <input class="input inline" id="aFind" placeholder="Search…" style="max-width:180px"></div>
      ${students.length ? `<ul class="list" id="aList">${students.map(s => `
        <li data-id="${s.id}" data-n="${esc((s.name + ' ' + s.roll).toLowerCase())}">${avatar(s, 'sm')}
          <div class="grow"><div class="name">${esc(s.name)}</div><div class="small muted"><span>${t.id} ${esc(s.roll)}</span> <span class="meth"></span></div></div>
          <div class="seg">${['P', 'A', 'L', 'E'].map(k => `<button data-s="${k}" title="${STATUS[k]}">${k}</button>`).join('')}</div>
        </li>`).join('')}</ul>` : `<div class="empty">No students in this ${t.cls.toLowerCase()} yet. <a href="#/classes">Add students</a></div>`}
    </div>`);

  const paint = () => {
    const rec = Store.record(cid, date);
    $$('#aList li').forEach(li => {
      const r = rec[li.dataset.id];
      $$('.seg button', li).forEach(b => b.classList.toggle('on', r?.s === b.dataset.s));
      $('.meth', li).innerHTML = !r ? '' : VERIFIED.has(r.m)
        ? `· <span style="color:var(--ok);font-weight:600">${icon('shield').replace('class="i"', 'class="i" style="width:14px;height:14px;vertical-align:-2px"')} ${METHOD[r.m]}</span> ${fmtTime(r.t)}`
        : `· ${METHOD[r.m] || ''}${r.m === 'manual' && r.by ? ' by ' + esc(Store.user(r.by)?.name.split(' ').slice(-1)[0] || '') : ''} ${r.m !== 'manual' ? fmtTime(r.t) : ''}`;
    });
    const c = { P: 0, A: 0, L: 0, E: 0 }; let n = 0;
    for (const s of students) { const r = rec[s.id]; if (r) { c[r.s]++; n++; } }
    const sig = rec._signed;
    const ver = students.filter(s => rec[s.id] && VERIFIED.has(rec[s.id].m)).length;
    $('#aSummary').innerHTML = `<span class="badge ok">Present ${c.P}</span><span class="badge bad">Absent ${c.A}</span><span class="badge warn">Late ${c.L}</span><span class="badge info">Excused ${c.E}</span><span class="badge">Unmarked ${students.length - n}</span>${ver ? `<span class="badge ok">${icon('shield')} ${ver} verified</span>` : ''}
      ${sig ? `<span class="badge pri">${icon('finger')} Signed by ${esc(sig.name)} ${fmtTime(sig.t)}</span>` : ''}`;
  };
  paint();
  const unsign = () => { const r = db.attendance[`${cid}|${date}`]; if (r && r._signed) delete r._signed; };
  $('#aClass').onchange = e => go('attendance', { class: e.target.value, date });
  $('#aDate').onchange = e => go('attendance', { class: cid, date: e.target.value });
  $('#aFind').oninput = e => { const q = e.target.value.toLowerCase(); $$('#aList li').forEach(li => li.classList.toggle('hidden', !li.dataset.n.includes(q))); };
  $('#aList')?.addEventListener('click', e => {
    const b = e.target.closest('.seg button'); if (!b) return;
    const id = b.closest('li').dataset.id, cur = Store.record(cid, date)[id];
    Store.mark(cid, date, id, cur?.s === b.dataset.s ? null : b.dataset.s, 'manual', { by: me.id });
    unsign(); Store.save(); paint();
  });
  $('#allP').onclick = () => {
    const rec = Store.record(cid, date);
    students.forEach(s => { if (!rec[s.id]) Store.mark(cid, date, s.id, 'P', 'manual', { by: me.id }); });
    unsign(); Store.save(); paint(); toast('Unmarked students set to present');
  };
  $('#sign').onclick = async () => {
    const rec = Store.record(cid, date);
    const unmarked = students.filter(s => !rec[s.id]);
    if (unmarked.length && !(await confirmBox(`${unmarked.length} student(s) are unmarked. Mark them absent and sign?`, 'Mark absent & sign'))) return;
    unmarked.forEach(s => Store.mark(cid, date, s.id, 'A', 'manual', { by: me.id }));
    if (me.credIds?.length && await Bio.available()) {
      try { await Bio.verify(me.credIds); } catch (err) { toast(Bio.explain(err), 'bad'); Store.save(); paint(); return; }
    }
    db.attendance[`${cid}|${date}`]._signed = { by: me.id, name: me.name, t: Date.now(), bio: !!me.credIds?.length };
    Store.save(); paint(); beep(); toast('Register saved & signed', 'ok');
  };
}

// ---------------- face kiosk ----------------
async function viewKiosk() {
  const t = T(), classes = Store.classesFor(me);
  if (!classes.length) return shell('Face check-in', 'kiosk', noClasses());
  const q = qs();
  const cid = classes.some(c => c.id === q.get('class')) ? q.get('class') : (classes.some(c => c.id === sessionStorage.getItem('et.class')) ? sessionStorage.getItem('et.class') : classes[0].id);
  const date = q.get('date') || todayISO();
  const students = Store.studentsIn(cid);
  const enrolled = students.filter(s => s.faces?.length);

  const v = shell('Face check-in', 'kiosk', `
    <div class="grid g2">
      <div>
        <div class="card">
          <div class="row"><select class="input inline" id="kClass" style="flex:1">${classOptions(cid, classes)}</select>
          <span class="badge">${fmtDate(date)}</span>
          <button class="icon-btn" id="kFull" title="Full screen">${icon('max')}</button></div>
        </div>
        <div class="cam" style="margin-top:14px" id="kCam"><video id="kVid" autoplay muted playsinline></video><canvas id="kCan"></canvas><div class="msg" id="kMsg">Loading face recognition…</div></div>
        <div class="row" style="margin-top:12px">
          <span class="spacer"></span>
          <a class="btn" href="#/attendance?class=${cid}&date=${date}">Open register</a>
        </div>
        ${enrolled.length < students.length ? `<div class="callout warn" style="margin-top:12px">${icon('info')}<div>${students.length - enrolled.length} of ${students.length} students have no face enrolled. Enroll them from <a href="#/students">Students</a>.</div></div>` : ''}
      </div>
      <div class="card">
        <div class="card-h"><h2>Checked in <span id="kCount" class="badge ok">0/${students.length}</span></h2>${db.settings.strictKiosk ? `<span class="badge ok">${icon('shield')} Anti-spoof on</span>` : '<span class="badge warn">Anti-spoof off</span>'}</div>
        <ul class="list kiosk-feed" id="kFeed"></ul>
        <div id="kEmpty" class="empty small">Look at the camera to check in.</div>
      </div>
    </div>`);

  let running = true, facing = Face.pref('kiosk'), timer = null;
  const last = {};
  const paintFeed = () => {
    const rec = Store.record(cid, date);
    const present = students.filter(s => rec[s.id] && (rec[s.id].s === 'P' || rec[s.id].s === 'L'))
      .sort((a, b) => rec[b.id].t - rec[a.id].t);
    $('#kCount').textContent = `${present.length}/${students.length}`;
    $('#kEmpty').classList.toggle('hidden', present.length > 0);
    $('#kFeed').innerHTML = present.map(s => `<li>${avatar(s, 'sm')}<div class="grow"><div class="name">${esc(s.name)}</div><div class="small muted">${t.id} ${esc(s.roll)} · ${METHOD[rec[s.id].m]}</div></div><span class="small muted">${fmtTime(rec[s.id].t)}</span></li>`).join('');
  };
  paintFeed();
  cleanup = () => { running = false; clearTimeout(timer); Face.stopCamera(); if (document.fullscreenElement) document.exitFullscreen?.(); };
  $('#kClass').onchange = e => { sessionStorage.setItem('et.class', e.target.value); go('kiosk', { class: e.target.value, date }); };
  $('#kFull').onclick = () => $('#kCam').requestFullscreen?.();

  const msg = s => { const m = $('#kMsg'); if (m) m.textContent = s; };
  try {
    await Face.load();
    if (!running) return;
    const vid = $('#kVid');
    const start = async () => { await Face.startCamera(vid, facing); };
    await start();
    if (!running) { Face.stopCamera(); return; }
    camSwitch(vid, 'kiosk');
    const matcher = Face.matcher(enrolled, db.settings.faceThreshold);
    msg(matcher ? 'Ready — look at the camera' : 'No enrolled faces in this ' + t.cls.toLowerCase());
    const strict = db.settings.strictKiosk;
    let pending = null;   // strict mode: {id, ch, until, box, dist, lost}
    const finish = (st, method, v) => {
      last[st.id] = Date.now();
      Store.mark(cid, date, st.id, 'P', method, { by: me.id, v }); Store.save();
      beep(); toast(`✓ ${st.name} — present`, 'ok'); msg(`Welcome, ${st.name}!`); paintFeed();
    };
    const loop = async () => {
      if (!running) return;
      try {
        if (matcher && vid.readyState >= 2) {
          const dets = await Face.detectAll(vid);
          const boxes = [];
          if (strict && pending) {
            // follow the same face until it completes the random challenge
            const st = Store.student(pending.id), ch = Face.CHALLENGES[pending.ch];
            const d = dets.find(x => Face.continuous(pending.box, x.detection.box));
            dets.filter(x => x !== d).forEach(x => boxes.push({ box: x.detection.box, label: 'Wait', color: '#64748b' }));
            if (d) {
              pending.box = d.detection.box; pending.lost = 0;
              boxes.push({ box: d.detection.box, label: `${st.name.split(' ')[0]}: ${ch.icon}`, color: '#f59e0b' });
              if (!pending.rested) pending.rested = ch.rest(d);
              else if (ch.test(d)) { finish(st, 'live', { dist: +pending.dist.toFixed(3), live: true, ch: [pending.ch] }); pending = null; }
            } else if (++pending.lost > 6) { msg('Face lost — step in front of the camera again'); pending = null; }
            if (pending && Date.now() > pending.until) { msg(`${st.name}: liveness check failed — try again`); beep(false); last[st.id] = Date.now(); pending = null; }
          } else {
            for (const d of dets) {
              const best = matcher.findBestMatch(d.descriptor);
              if (best.label === 'unknown') { boxes.push({ box: d.detection.box, label: 'Unknown', color: '#ef4444' }); continue; }
              const st = Store.student(best.label);
              const conf = Math.round((1 - best.distance) * 100);
              boxes.push({ box: d.detection.box, label: `${st.name.split(' ')[0]} ${conf}%`, color: '#22c55e' });
              const rec = Store.record(cid, date)[st.id];
              const due = (!rec || rec.s === 'A') && (!last[st.id] || Date.now() - last[st.id] > 4000);
              if (due && strict) {
                if (pending) continue;
                if (!Face.frontal(d)) { msg(`${st.name}: look straight at the camera`); continue; }
                pending = { id: st.id, ch: Face.randomChallenges(1)[0], until: Date.now() + 9000, box: d.detection.box, dist: best.distance, lost: 0 };
                msg(`${st.name}: ${Face.CHALLENGES[pending.ch].icon} ${Face.CHALLENGES[pending.ch].text}`);
              } else if (due) {
                finish(st, 'face', { dist: +best.distance.toFixed(3), live: false });
              } else if (rec && !last[st.id]) { last[st.id] = Date.now(); msg(`${st.name} already checked in`); }
            }
            if (!dets.length) msg(strict ? 'Ready — look at the camera (live check on)' : 'Ready — look at the camera');
          }
          Face.drawBoxes($('#kCan'), vid, boxes);
        }
      } catch (err) { console.warn(err); }
      timer = setTimeout(loop, strict && pending ? 120 : 350);
    };
    loop();
  } catch (err) {
    msg('Camera / face model error: ' + (err.message || err.name));
    toast(err.name === 'NotAllowedError' ? 'Camera permission denied' : 'Could not start camera', 'bad');
  }
}

function enrollFace(student, after) {
  let samples = [], photo = student.photo || '', running = true;
  const NEED = 3;
  const m = modal(`${mHead('Enroll face — ' + student.name)}
    <div class="cam"><video id="eVid" autoplay muted playsinline></video><canvas id="eCan"></canvas><div class="guide"></div><div class="msg" id="eMsg">Loading…</div></div>
    <div class="dots">${Array.from({ length: NEED }, () => '<i></i>').join('')}</div>
    <p class="small muted" style="text-align:center;margin:0">Capture ${NEED} photos — turn the head slightly between each. Good light helps.</p>
    <div class="modal-f">
      ${student.faces?.length ? '<button class="btn danger" id="eClear">Remove face data</button><span class="spacer"></span>' : ''}
      <button class="btn" data-close>Cancel</button>
      <button class="btn primary" id="eCap" disabled>${icon('face')}Capture</button>
    </div>`, { onClose: () => { running = false; Face.stopCamera(); } });
  const msg = s => { $('#eMsg', m.el).textContent = s; };
  const vid = $('#eVid', m.el), cap = $('#eCap', m.el);
  $('#eClear', m.el)?.addEventListener('click', () => {
    student.faces = []; student.photo = ''; Store.save(); toast('Face data removed'); m.close(); after && after();
  });
  (async () => {
    try {
      await Face.load(); if (!running) return;
      await Face.startCamera(vid, Face.pref('enroll')); if (!running) return Face.stopCamera();
      camSwitch(vid, 'enroll');
      cap.disabled = false; msg('Fit the face inside the oval, then tap Capture');
      const preview = async () => {
        if (!running) return;
        try {
          const d = await faceapi.detectSingleFace(vid, Face.opts());
          Face.drawBoxes($('#eCan', m.el), vid, d ? [{ box: d.box }] : []);
        } catch {}
        setTimeout(preview, 300);
      };
      preview();
    } catch (err) { msg('Camera error: ' + (err.message || err.name)); }
  })();
  cap.onclick = async () => {
    cap.disabled = true; msg('Analysing…');
    try {
      const d = await Face.detectOne(vid);
      if (!d) { msg('No face found — move closer / improve light'); beep(false); return; }
      if (d.detection.score < 0.6) { msg('Face unclear — try again'); beep(false); return; }
      // warn if this face already belongs to another student
      const others = db.students.filter(s => s.id !== student.id && s.faces?.length);
      const mm = Face.matcher(others, 0.42);
      if (mm) { const b = mm.findBestMatch(d.descriptor); if (b.label !== 'unknown') { msg(`Looks like ${Store.student(b.label).name} — already enrolled`); beep(false); return; } }
      samples.push(Array.from(d.descriptor, x => Math.round(x * 10000) / 10000));
      if (samples.length === 1) photo = Face.snapshot(vid, 96);
      $$('.dots i', m.el).forEach((el, i) => el.classList.toggle('on', i < samples.length));
      beep();
      if (samples.length >= NEED) {
        student.faces = samples; student.photo = photo; Store.save();
        toast(`Face enrolled for ${student.name}`, 'ok'); m.close(); after && after(); return;
      }
      msg(`Great! ${NEED - samples.length} more — turn your head slightly`);
    } catch (err) { msg('Error: ' + err.message); }
    finally { cap.disabled = false; }
  };
}

// ---------------- secure live check-in (teacher device) ----------------
async function viewLive() {
  const t = T(), st = db.settings, classes = Store.classesFor(me);
  if (!classes.length) return shell('Live check-in', 'live', noClasses());
  const pick = qs().get('class') || sessionStorage.getItem('et.class');
  const cid = classes.some(c => c.id === pick) ? pick : classes[0].id;
  sessionStorage.setItem('et.class', cid);
  const today = todayISO(), students = Store.studentsIn(cid);
  let sess = db.codes[cid];
  if (!sess || sess.date !== today) sess = Store.openSession(cid, st.codeMinutes);
  const linked = students.filter(s => s.key).length, faced = students.filter(s => s.faces?.length).length;
  const isOpen = () => Date.now() < sess.expires;

  shell('Live check-in', 'live', `
    <div class="live-bar">
      <select id="lClass" class="input inline">${classOptions(cid, classes)}</select>
      <span class="badge ok">${icon('shield')} Fingerprint${st.requireFace ? ' + live face' : ''}</span>
      <span class="spacer"></span>
      <button class="btn sm" id="lFull">${icon('max')}Full screen</button>
    </div>
    <div class="live-grid" id="lWrap">
      <div class="card live-code">
        <div class="eyebrow" id="lState"></div>
        <div class="live-timer" id="lTimer"></div>
        <ol class="how big">
          <li><span>1</span><div>Open <b>EduTrack</b> → tap <b>Check in</b></div></li>
          <li><span>2</span><div>Touch your <b>fingerprint</b></div></li>
          <li><span>3</span><div>Show the QR here${st.requireFace ? ', then <b>look at the camera</b>' : ''}</div></li>
        </ol>
        <div class="row" style="justify-content:center" id="lBtns"></div>
      </div>
      <div class="cam live-cam"><video id="lVid" autoplay muted playsinline></video><canvas id="lCan"></canvas><div class="ov" id="lOv"></div></div>
    </div>
    ${linked < students.length || (st.requireFace && faced < students.length) ? `<div class="callout warn" style="margin-top:14px">${icon('info')}<div>
      ${students.length - linked} of ${students.length} students have no linked phone${st.requireFace ? ` and ${students.length - faced} have no face enrolled` : ''}. Set them up from <a href="#/students">Students</a> → tap a student → <b>Link phone</b>.</div></div>` : ''}
    <div class="card" style="margin-top:14px">
      <div class="card-h"><h2>Checked in</h2><span class="badge ok" id="lCount"></span></div>
      <div class="people" id="lIn"></div>
      <details class="later"><summary>Not checked in yet (<span id="lOutN"></span>)</summary><div class="people" id="lOut"></div></details>
    </div>`, `<a class="btn sm" href="#/attendance?class=${cid}">Register</a>`);

  let running = true, mode = 'scan', stopScan = null, back = null;
  const vid = $('#lVid'), can = $('#lCan');
  const ov = (kind, html) => { const o = $('#lOv'); if (o) { o.className = 'ov ' + kind; o.innerHTML = html; } };
  const idle = () => isOpen()
    ? ov('idle', `<div class="ov-card"><span class="ov-ic">${icon('phone')}</span><div><b>Show your check-in QR here</b><div class="small">Screen bright · about 20–30 cm away</div></div></div>`)
    : ov('bad', `<div class="ov-big"><span class="ov-ic big">${icon('lock')}</span><h2>Check-in closed</h2><p>Tap “Reopen” to let more students in.</p></div>`);
  const paint = () => {
    const rec = Store.record(cid, today);
    const isIn = s => rec[s.id] && rec[s.id].s !== 'A';
    const inn = students.filter(isIn).sort((a, b) => rec[b.id].t - rec[a.id].t), out = students.filter(s => !isIn(s));
    $('#lCount').textContent = `${inn.length} / ${students.length}`;
    $('#lIn').innerHTML = inn.map(s => `<div class="person">${avatar(s, 'sm')}<div><b>${esc(s.name)}</b><span>${fmtTime(rec[s.id].t)} · ${VERIFIED.has(rec[s.id].m) ? '🛡 ' : ''}${METHOD[rec[s.id].m]}${rec[s.id].s === 'L' ? ' · late' : ''}</span></div></div>`).join('') || '<div class="small muted">Nobody yet.</div>';
    $('#lOutN').textContent = out.length;
    $('#lOut').innerHTML = out.map(s => `<div class="person dim">${avatar(s, 'sm')}<div><b>${esc(s.name)}</b><span>${s.key ? 'phone linked' : 'no phone linked'}</span></div></div>`).join('');
  };
  let wasOpen = null;
  const tick = () => {
    if (!$('#lTimer')) return;
    const left = Math.max(0, sess.expires - Date.now()), open = left > 0;
    $('#lState').textContent = open ? '● Check-in is open' : '● Check-in is closed';
    $('#lState').className = 'eyebrow ' + (open ? 'live-on' : 'live-off');
    $('#lTimer').textContent = open ? `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}` : '—';
    if (open !== wasOpen) {
      wasOpen = open;
      $('#lBtns').innerHTML = open
        ? `<button class="btn sm" id="lMore">${icon('plus')}+10 min</button><button class="btn sm danger" id="lClose">${icon('lock')}Close</button>`
        : `<button class="btn primary" id="lReopen">${icon('shield')}Reopen check-in</button>`;
      $('#lMore')?.addEventListener('click', () => { sess.expires = Math.max(sess.expires, Date.now()) + 10 * 60000; Store.save(); tick(); toast('Check-in extended by 10 minutes'); });
      $('#lClose')?.addEventListener('click', async () => {
        if (!(await confirmBox('Close check-in? You can still mark students by hand in the Register.', 'Close'))) return;
        sess.expires = Date.now(); Store.save(); tick();
      });
      $('#lReopen')?.addEventListener('click', () => { sess.expires = Date.now() + st.codeMinutes * 60000; Store.save(); tick(); });
      if (mode === 'scan') idle();
    }
  };
  tick(); paint();
  const iv = setInterval(tick, 500);
  cleanup = () => { running = false; clearInterval(iv); clearTimeout(back); stopScan && stopScan(); Face.stopCamera(); if (document.fullscreenElement) document.exitFullscreen?.(); };
  $('#lClass').onchange = e => go('live', { class: e.target.value });
  $('#lFull').onclick = () => $('#lWrap').requestFullscreen?.();

  const startScan = () => { if (!running) return; mode = 'scan'; idle(); stopScan && stopScan(); stopScan = QR.scan(vid, onQR); };
  const later = (fn, ms = 2400) => { clearTimeout(back); back = setTimeout(() => running && fn(), ms); };
  const fail = (reason, s) => {
    beep(false);
    ov('bad', `<div class="ov-big">${s ? avatar(s, 'lg') : `<span class="ov-ic big">${icon('x')}</span>`}<h2>${s ? esc(s.name) : 'Not accepted'}</h2><p>${esc(reason)}</p></div>`);
    later(startScan, 2800);
  };
  const lastSeen = {};
  const accept = (s, method, evidence) => {
    const late = Date.now() - (sess.start || Date.now()) > st.lateAfter * 60000;
    Store.mark(cid, today, s.id, late ? 'L' : 'P', method, { v: evidence, by: method === 'pass+teacher' ? me.id : undefined }); Store.save();
    beep(); paint();
    ov('ok', `<div class="ov-big">${avatar(s, 'lg')}<h2>${esc(s.name)}</h2><p>${late ? 'Checked in — marked LATE' : 'Checked in ✓'}</p><span class="badge ok">${icon('shield')} ${METHOD[method]}</span></div>`);
    later(startScan);
  };
  // face step with retry + teacher approval, so a bad light / slow student never blocks the queue
  async function faceStep(s, evidence) {
    ov('face', `<div class="ov-card face">${avatar(s, 'sm')}<div><b>${esc(s.name)} ✓ fingerprint</b><div id="lFaceMsg">Now look straight at the camera</div></div></div>`);
    try {
      await Face.load();
      const res = await Face.verifyLive(vid, s, {
        threshold: st.faceThreshold, challenges: Face.randomChallenges(1), canvas: can, timeoutMs: 20000,
        isCancelled: () => !running, onStatus: m => { const el = $('#lFaceMsg'); if (el) el.textContent = m; },
      });
      can.getContext('2d').clearRect(0, 0, can.width, can.height);
      if (!running) return;
      if (res.ok) return accept(s, 'pass+face', { ...evidence, live: true, dist: +res.distance.toFixed(3), ch: res.challenges });
      faceFailed(s, evidence, res.reason);
    } catch (err) { faceFailed(s, evidence, 'Face check error: ' + (err.message || err)); }
  }
  function faceFailed(s, evidence, reason) {
    beep(false);
    ov('bad', `<div class="ov-big">${avatar(s, 'lg')}<h2>${esc(s.name)}</h2><p>✓ Fingerprint OK · ✗ ${esc(reason)}</p>
      <div class="ov-actions"><button class="btn lg" id="fRetry">${icon('face')}Try face again</button>
      <button class="btn lg" id="fApprove">${icon('check')}Teacher approve</button>
      <button class="btn" id="fCancel">Cancel</button></div></div>`);
    later(startScan, 20000);
    $('#fRetry').onclick = () => { clearTimeout(back); faceStep(s, evidence); };
    $('#fApprove').onclick = () => { clearTimeout(back); accept(s, 'pass+teacher', { ...evidence, teacher: me.id }); };
    $('#fCancel').onclick = () => { clearTimeout(back); startScan(); };
  }
  async function onQR(text) {
    if (mode !== 'scan' || !running) return;
    mode = 'busy'; stopScan();
    if (!isOpen()) return fail('Check-in is closed. Tap “Reopen” to continue.');
    ov('busy', `<div class="ov-card"><span class="ov-ic spin">${icon('shield')}</span><b>Checking fingerprint signature…</b></div>`);
    const r = await Pass.verifyPass(text, db, cid);
    if (!running) return;
    if (!r.ok) return fail(r.reason, r.student);
    const s = r.student, prev = Store.record(cid, today)[s.id];
    if (prev && prev.s !== 'A') {
      // same student still holding their phone up — friendly, not an error
      ov('ok', `<div class="ov-big">${avatar(s, 'lg')}<h2>${esc(s.name)}</h2><p>Already checked in at ${fmtTime(prev.t)} ✓</p></div>`);
      return later(startScan, Date.now() - (lastSeen[s.id] || 0) < 4000 ? 1200 : 2000), (lastSeen[s.id] = Date.now());
    }
    lastSeen[s.id] = Date.now();
    const evidence = { bio: true };
    if (!st.requireFace) return accept(s, 'pass', evidence);
    if (!s.faces?.length) {
      beep(false);
      ov('bad', `<div class="ov-big">${avatar(s, 'lg')}<h2>${esc(s.name)}</h2><p>✓ Fingerprint OK · face not enrolled yet</p>
        <div class="ov-actions"><button class="btn lg" id="fApprove">${icon('check')}Teacher approve</button><button class="btn" id="fCancel">Cancel</button></div></div>`);
      later(startScan, 20000);
      $('#fApprove').onclick = () => { clearTimeout(back); accept(s, 'pass+teacher', { ...evidence, teacher: me.id }); };
      $('#fCancel').onclick = () => { clearTimeout(back); startScan(); };
      return;
    }
    faceStep(s, evidence);
  }

  try {
    ov('busy', `<div class="ov-card"><span class="ov-ic spin">${icon('face')}</span><b>Starting camera…</b></div>`);
    await Face.startCamera(vid, Face.pref('live'));
    if (!running) return Face.stopCamera();
    camSwitch(vid, 'live');
    startScan();
    if (st.requireFace) Face.load().catch(() => toast('Face models failed to load — check the internet once', 'bad'));
  } catch (err) {
    ov('bad', `<div class="ov-big"><span class="ov-ic big">${icon('x')}</span><h2>Camera blocked</h2><p>Allow camera access for this site, then reload.</p></div>`);
  }
}

// ---------------- link a student's phone (teacher device) ----------------
async function linkPhone(s, after) {
  const link = await Pass.pairLink(s, db.settings, db.classes.filter(c => s.classIds.includes(c.id)), db.timetable); Store.save();
  let stop = null, linked = false;
  const m = modal(`${mHead('Link phone — ' + s.name)}
    <div class="lsteps">
      <div class="lstep"><span>1</span><div><b>Student scans this with their phone camera</b><div class="small muted">Opens EduTrack on their phone. Valid for 15 minutes.</div></div></div>
      <div class="qr-box" title="${esc(link)}">${QR.svg(link, 'L')}</div>
      <div class="row" style="justify-content:center;margin:-4px 0 12px"><button class="btn sm" id="lkCopy">Copy link instead</button></div>
      <div class="lstep"><span>2</span><div><b>Student taps “Link my fingerprint”</b><div class="small muted">Their phone then shows a QR code.</div></div></div>
      <div class="lstep"><span>3</span><div><b>Scan the student's phone</b></div></div>
      <div class="cam hidden" id="lkCam" style="aspect-ratio:1"><video id="lkVid" autoplay muted playsinline></video><div class="msg" id="lkMsg">Point at the QR on the student's phone</div></div>
      <button class="btn primary lg block" id="lkScan">${icon('phone')}Scan student's phone</button>
    </div>`, { onClose: () => { stop && stop(); Face.stopCamera(); if (linked && after) after(); } });
  $('#lkCopy', m.el).onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copied — send it only to this student'); } catch { prompt('Copy this link', link); } };
  $('#lkScan', m.el).onclick = async () => {
    $('#lkScan', m.el).classList.add('hidden'); $('#lkCam', m.el).classList.remove('hidden');
    const vid = $('#lkVid', m.el);
    try { await Face.startCamera(vid, Face.pref('link', 'environment')); camSwitch(vid, 'link'); } catch (err) { $('#lkMsg', m.el).textContent = 'Camera error: ' + (err.message || err.name); return; }
    let busy = false;
    stop = QR.scan(vid, async text => {
      if (busy) return; busy = true;
      const r = await Pass.acceptLink(text, db);
      if (!r.ok) { $('#lkMsg', m.el).textContent = r.reason; beep(false); setTimeout(() => { busy = false; }, 1500); return; }
      stop(); Face.stopCamera(); Store.save(); beep(); linked = true;
      $('.lsteps', m.el).innerHTML = `<div class="empty"><div class="bio-big" style="cursor:default;background:var(--ok-soft);color:var(--ok)">${icon('shield')}</div>
        <h2 style="color:var(--text)">Phone linked ✓</h2>
        <p style="margin-bottom:4px">Tell ${esc(s.name.split(' ')[0])} to type this code on their phone:</p>
        <div class="code-big" style="font-size:44px">${r.confirm}</div>
        <p class="small">Their phone only unlocks check-in after this code — it cannot be skipped.</p>
        ${s.faces?.length ? '<button class="btn primary" data-close>Done</button>' : `<p class="small">One more step: enroll their face for the camera check.</p><button class="btn primary" id="lkFace">${icon('face')}Enroll face now</button>`}</div>`;
      $('#lkFace', m.el)?.addEventListener('click', () => { m.close(); enrollFace(s, after); });
    });
  };
}

// ---------------- student phone app ----------------
const STUDENT_APP = ['pair', 'me', 'mycheckin'];
function sShell(body, { back = false, title = '' } = {}) {
  const p = Pass.me();
  $('#app').innerHTML = `<div class="sapp">
    <header class="s-head">
      ${back ? `<a class="icon-btn s-back" href="#/me" aria-label="Back">${icon('x')}</a>` : ''}
      <div class="s-brand"><img src="icons/icon.svg" alt=""><span>${esc(title || p?.in || 'EduTrack')}</span></div>
      <a class="icon-btn" href="${GUIDE}" target="_blank" rel="noopener" aria-label="Guide">${icon('help')}</a>
      <button class="icon-btn" id="sTheme" aria-label="Theme">${icon('palette')}</button>
    </header>
    <main class="s-main">${body}</main></div>`;
  $('#sTheme').onclick = openThemePicker;
}
function renderWelcome() {
  $('#app').innerHTML = `<div class="auth"><div class="welcome">
    <img class="logo" src="icons/icon.svg" alt="">
    <h1>Welcome to EduTrack</h1>
    <p class="lead">Cheat-proof attendance with fingerprint + face check-in.</p>
    <a class="choice" href="#/me"><span class="ch-ic">🎓</span><div><b>I'm a student</b><span>Link my phone and check in to class</span></div>${icon('next')}</a>
    <a class="choice" href="#/setup"><span class="ch-ic">🏫</span><div><b>I'm setting up a school</b><span>Admin / principal — first-time setup</span></div>${icon('next')}</a>
    <a class="choice slim" href="${GUIDE}" target="_blank" rel="noopener"><span class="ch-ic">📘</span><div><b>How it works</b><span>Read the illustrated guide (PDF)</span></div>${icon('next')}</a>
  </div></div>`;
}
function renderStudentApp(page) {
  cleanup = null;
  if (page === 'pair') return sPair();
  const p = Pass.me();
  if (!p) return sNotLinked();
  if (!p.linked) return sShowLink(p);
  if (page === 'mycheckin') return sCheckin(p);
  return sHome(p);
}
function sNotLinked() {
  sShell(`<div class="s-card center">
      <div class="bio-big" style="cursor:default">${icon('phone')}</div>
      <h2>Link your phone first</h2>
      <p class="muted">Your phone needs to be linked once, in class, by your teacher.</p>
      <ol class="how left">
        <li><span>1</span><div>Ask your teacher to open your name and tap <b>Link phone</b></div></li>
        <li><span>2</span><div>Scan the QR on their screen with your <b>phone camera</b></div></li>
        <li><span>3</span><div>Follow the steps — it takes 30 seconds</div></li>
      </ol>
    </div>
    ${db.settings.setupDone ? '' : '<p class="center small"><a href="#/">← Back</a></p>'}`);
}
function sPair() {
  let pl;
  try { pl = Pass.parsePair(qs().get('d') || ''); } catch { return sShell(`<div class="s-card center"><h2>Link not valid</h2><p class="muted">Ask your teacher to show a new QR.</p></div>`); }
  const cur = Pass.me();
  if (cur && cur.s !== pl.s) {
    return sShell(`<div class="s-card center"><div class="bio-big" style="cursor:default;background:var(--bad-soft);color:var(--bad)">${icon('lock')}</div>
      <h2>This phone belongs to ${esc(cur.n)}</h2><p class="muted">One phone can only check in for one student. ${esc(pl.n)} must use their own phone.</p>
      <a class="btn" href="#/me">Go to my check-in</a></div>`);
  }
  if (!Pass.supported()) return sShell(`<div class="s-card center"><h2>Browser not supported</h2><p class="muted">Open this link in Chrome (Android) or Safari (iPhone), on https.</p></div>`);
  sShell(`<div class="s-card center">
      <span class="avatar lg" style="background:hsl(${hue(pl.n)} 55% 50%);margin:0 auto 10px">${esc(initials(pl.n))}</span>
      <h2>Is this you?</h2>
      <p style="margin:6px 0 2px;font-size:18px"><b>${esc(pl.n)}</b></p>
      <p class="muted" style="margin:0 0 16px">${esc(pl.r)} · ${esc(pl.in)}</p>
      <div class="callout" style="text-align:left;margin-bottom:16px">${icon('shield')}<div>Your fingerprint / Face ID will be the <b>only</b> way to check in as you. It never leaves this phone.</div></div>
      <button class="btn primary lg block" id="pGo">${icon('finger')}Yes — link my fingerprint</button>
      <p class="small muted" style="margin-top:12px">Not you? Close this page and tell your teacher.</p>
    </div>`, { title: pl.in });
  $('#pGo').onclick = async () => {
    $('#pGo').disabled = true;
    try {
      const k = await Pass.createKey(pl);
      Pass.saveMe({ i: pl.i, in: pl.in, ty: pl.ty, s: pl.s, n: pl.n, r: pl.r, c: pl.c, tt: pl.tt || [], t: pl.t, h: pl.h, ...k, linked: false, history: cur?.history || [] });
      beep(); history.replaceState(null, '', location.pathname + '#/me'); renderStudentApp('me');
    } catch (err) { $('#pGo').disabled = false; toast(Bio.explain(err), 'bad'); }
  };
}
function sShowLink(p) {
  sShell(`<div class="s-card center">
      <div class="s-steps"><i class="done">1 Fingerprint</i><i class="on">2 Teacher scans</i><i>3 Confirm</i></div>
      <h2>Show this to your teacher</h2>
      <p class="muted">Your teacher taps <b>Scan student's phone</b> and points their camera here.</p>
      <div class="qr-box big">${QR.svg(Pass.linkCode(p), 'L')}</div>
      <div style="text-align:left;margin-top:16px">
        <label class="f" style="margin:0">After scanning, your teacher's screen shows a 6-digit code. Type it here:</label>
        <input id="sConf" class="input code-in" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••••">
      </div>
      <button class="btn primary lg block" id="sDone" style="margin-top:12px">Confirm link</button>
      <button class="btn block" id="sRedo" style="margin-top:8px">Start again</button>
    </div>`);
  const inp = $('#sConf'); let tries = 0;
  inp.oninput = () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); };
  $('#sDone').onclick = async () => {
    if (!/^\d{6}$/.test(inp.value)) { toast('Type the 6-digit code from your teacher', 'bad'); inp.focus(); return; }
    const btn = $('#sDone'); btn.disabled = true; btn.textContent = 'Checking…';
    const ok = await Pass.checkConfirm(p, inp.value);
    if (!ok) {
      tries++; beep(false); toast('Wrong code. Your teacher must scan your QR first.', 'bad');
      setTimeout(() => { btn.disabled = false; btn.textContent = 'Confirm link'; }, Math.min(30000, 1000 * 2 ** tries));
      return;
    }
    p.linked = true; Pass.saveMe(p); beep(); toast('Phone linked — you can now check in', 'ok'); renderStudentApp('me');
  };
  $('#sRedo').onclick = async () => { if (await confirmBox('Start again? Your teacher will need to show a new link QR.', 'Start again')) { Pass.forget(); renderStudentApp('me'); } };
}
// which class is on now (or starts within 15 min), from the timetable sent when the phone was linked
function sNowClass(p) {
  if (p.c.length === 1) return p.c[0][0];
  const d = new Date(), dow = d.getDay(), mins = d.getHours() * 60 + d.getMinutes();
  const m = hm => { const [h, mm] = hm.split(':').map(Number); return h * 60 + mm; };
  const slot = (p.tt || []).filter(x => x[1] === dow).find(x => mins >= m(x[2]) - 15 && mins < m(x[3]));
  if (slot && p.c.some(c => c[0] === slot[0])) return slot[0];
  const last = sessionStorage.getItem('et.sclass');
  return p.c.some(c => c[0] === last) ? last : null;
}
const sClassName = (p, cid) => (p.c.find(c => c[0] === cid) || [])[1] || '';
function sHome(p) {
  const recent = (p.history || []).slice(-6).reverse();
  const cid = sNowClass(p);
  sShell(`
    <div class="s-id">
      <span class="avatar lg" style="background:rgba(255,255,255,.22)">${esc(initials(p.n))}</span>
      <div><div class="s-name">${esc(p.n)}</div><div class="s-sub">${esc(p.r)} · ${esc(p.in)}</div>
      <span class="chip">${icon('shield')} Phone linked</span></div>
    </div>
    <button class="s-check" id="sGo"><span class="ring-btn">${icon('finger')}</span><b>Check in</b>
      <span>${cid ? `${esc(sClassName(p, cid))} · touch, then show the QR` : 'Choose your class, then touch'}</span></button>
    ${cid && p.c.length > 1 ? `<p class="center small" style="margin:-6px 0 0"><a href="#/mycheckin?pick=1">Not ${esc(sClassName(p, cid))}? Choose another class</a></p>` : ''}
    <div class="s-card">
      <h3 style="margin-bottom:4px">Recent check-ins</h3>
      ${recent.length ? `<ul class="list">${recent.map(h => `<li><span class="dot ok"></span><div class="grow"><div class="name">${esc(h.cn)}</div><div class="small muted">${new Date(h.t).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div></div><span class="badge">pass made</span></li>`).join('')}</ul>` : '<p class="small muted">No check-ins yet.</p>'}
      <p class="tiny muted" style="margin:8px 0 0">Your official attendance is the one on your teacher's register.</p>
    </div>
    <details class="s-card"><summary><b>Why can't anyone cheat?</b></summary>
      <ul class="small" style="padding-left:18px;margin:10px 0 0;line-height:1.6">
        <li>Your pass is signed by <b>your</b> fingerprint on <b>this</b> phone — nobody else can make it.</li>
        <li>It only works for one class, today, and only once.</li>
        <li>Your teacher's camera checks your <b>live face</b> before you're marked present.</li>
        <li>Sending a screenshot to a friend does nothing — they still need your face in front of the teacher.</li>
      </ul></details>
    <p class="center"><button class="btn sm danger" id="sUnlink">Unlink this phone</button></p>`);
  if (cid) {
    // prepare now so the fingerprint prompt opens instantly from the tap (required on iPhone)
    let prep = null; Pass.prepare(p, cid).then(x => { prep = x; });
    $('#sGo').onclick = () => (prep ? sSign(p, prep) : Pass.prepare(p, cid).then(x => sSign(p, x)));
  } else $('#sGo').onclick = () => go('mycheckin', { pick: 1 });
  $('#sUnlink').onclick = async () => {
    if (!(await confirmBox('Unlink this phone? You will need your teacher to link it again.', 'Unlink'))) return;
    try { await Pass.makePass(p, 'unlink'); } catch (err) { toast('Fingerprint needed to unlink', 'bad'); return; }
    Pass.forget(); renderStudentApp('me');
  };
}
async function sSign(p, prep) {
  try {
    const pass = await Pass.sign(p, prep);
    p.passes = { ...(p.passes || {}), [prep.cid]: { date: prep.date, pass } };
    p.history = [...(p.history || []), { cid: prep.cid, cn: sClassName(p, prep.cid), t: Date.now() }].slice(-30);
    Pass.saveMe(p); sessionStorage.setItem('et.sclass', prep.cid); beep();
    history.replaceState(null, '', location.pathname + '#/mycheckin?c=' + encodeURIComponent(prep.cid));
    sShowPass(p, prep.cid, pass);
  } catch (err) {
    toast(err.name === 'NotAllowedError' ? 'Fingerprint not confirmed — tap Check in again' : Bio.explain(err), 'bad'); beep(false);
  }
}
function sCheckin(p) {
  const q = qs();
  const cid = q.get('pick') ? null : (q.get('c') || sNowClass(p));
  if (!cid || !p.c.some(c => c[0] === cid)) {
    sShell(`<div class="s-card">
        <h2>Which ${p.ty === 'school' ? 'class' : 'course'} are you in now?</h2>
        <div class="pick" id="cPick">${p.c.map(([id, n]) => `<button data-id="${id}">${esc(n)}</button>`).join('')}</div>
        <p class="small muted" style="margin:12px 0 0">Tap your class, then touch your fingerprint.</p>
      </div>`, { back: true });
    const preps = {};
    p.c.forEach(([id]) => Pass.prepare(p, id).then(x => { preps[id] = x; }));
    $('#cPick').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const id = b.dataset.id;
      preps[id] ? sSign(p, preps[id]) : Pass.prepare(p, id).then(x => sSign(p, x));
    };
    return;
  }
  const cached = p.passes && p.passes[cid];
  if (cached && cached.date === Pass.today()) return sShowPass(p, cid, cached.pass);
  sShell(`<div class="s-card center">
      <button class="bio-big" id="sGo2">${icon('finger')}</button>
      <h2>Touch to check in</h2>
      <p class="muted">${esc(sClassName(p, cid))} · <a href="#/mycheckin?pick=1">change</a></p>
    </div>`, { back: true });
  let prep = null; Pass.prepare(p, cid).then(x => { prep = x; });
  $('#sGo2').onclick = () => (prep ? sSign(p, prep) : Pass.prepare(p, cid).then(x => sSign(p, x)));
}
function sShowPass(p, cid, pass) {
  let lock = null;
  try { navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {}); } catch {}
  cleanup = () => { try { lock && lock.release(); } catch {} };
  sShell(`<div class="s-card center pass-card">
      <div class="pass-ok">${icon('shield')} Fingerprint confirmed</div>
      <h2>Show this to your teacher's camera</h2>
      <p class="muted" style="margin:4px 0 8px"><b>${esc(sClassName(p, cid))}</b> · then look at the camera</p>
      <div class="qr-box big pass">${QR.svg(pass, 'L')}</div>
      <ul class="tips"><li>☀️ Screen brightness up</li><li>📏 20–30 cm from the camera</li><li>✋ Hold still for a second</li></ul>
      <p class="tiny muted">Works for this class today only · <a href="#/mycheckin?pick=1">other class</a></p>
      <a class="btn block" href="#/me">Done</a>
    </div>`, { back: true });
}

// ---------------- student home ----------------
function viewMy() {
  const s = myStudent(), t = T(), low = db.settings.lowAttendance;
  if (!s) return shell('Home', 'my', `<div class="card empty">Your account isn't linked to a student record.</div>`);
  const classes = Store.classesFor(me), overall = Store.stats(s.id);
  const today = todayISO(), dow = new Date().getDay();
  const todays = db.timetable.filter(x => x.day === dow && s.classIds.includes(x.classId)).sort((a, b) => a.start.localeCompare(b.start));
  const log = Object.entries(db.attendance).filter(([k, r]) => r[s.id] && s.classIds.includes(k.split('|')[0]))
    .map(([k, r]) => ({ c: Store.cls(k.split('|')[0]), date: k.split('|')[1], r: r[s.id] }))
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  shell('Home', 'my', `
    <div class="card row nowrap" style="gap:18px">
      <div class="ring" style="--p:${overall.pct ?? 0};--c:${(overall.pct ?? 100) < low ? 'var(--bad)' : 'var(--ok)'}"><div><div><b>${overall.pct ?? '—'}${overall.pct != null ? '%' : ''}</b><span class="tiny muted">attendance</span></div></div></div>
      <div style="min-width:0"><h2>Hi, ${esc(s.name.split(' ')[0])} 👋</h2><div class="muted small">${t.id} ${esc(s.roll)}</div>
        <div class="row" style="margin-top:8px;gap:6px"><span class="badge ok">${overall.P} present</span><span class="badge bad">${overall.A} absent</span><span class="badge warn">${overall.L} late</span></div>
        ${overall.pct != null && overall.pct < low ? `<div class="small" style="color:var(--bad);margin-top:6px">Below the required ${low}%.</div>` : ''}
</div>
    </div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card"><div class="card-h"><h2>By ${t.cls.toLowerCase()}</h2></div>
        <ul class="list">${classes.map(c => { const st = Store.stats(s.id, c.id); return `<li><div class="grow"><div class="name">${esc(c.name)}</div><div class="bar ${st.pct != null && st.pct < low ? 'low' : ''}" style="margin-top:6px"><i style="width:${st.pct ?? 0}%"></i></div></div>${pctBadge(st.pct, low)}</li>`; }).join('')}</ul></div>
      <div class="card"><div class="card-h"><h2>Today</h2></div>
        ${todays.length ? `<ul class="list">${todays.map(x => `<li><div class="small" style="width:52px"><b>${esc(x.start)}</b></div><div class="grow"><div class="name">${esc(x.subject)}</div><div class="small muted">${esc(Store.cls(x.classId)?.room || '')}</div></div></li>`).join('')}</ul>` : '<div class="empty small">No classes today.</div>'}</div>
    </div>
    <div class="card"><div class="card-h"><h2>Recent attendance</h2></div>
      ${log.length ? `<ul class="list">${log.map(x => `<li><div class="grow"><div class="name">${esc(x.c?.name)}</div><div class="small muted">${fmtDate(x.date)} · ${METHOD[x.r.m]}</div></div><span class="badge ${x.r.s === 'P' ? 'ok' : x.r.s === 'A' ? 'bad' : x.r.s === 'L' ? 'warn' : 'info'}">${STATUS[x.r.s]}</span></li>`).join('')}</ul>` : '<div class="empty small">No records yet.</div>'}</div>`);
}

// ---------------- students ----------------
function viewStudents() {
  const t = T(), low = db.settings.lowAttendance;
  const classes = Store.classesFor(me);
  const filter = qs().get('class') || '';
  const visible = db.students.filter(s => me.role === 'admin' || s.classIds.some(id => classes.some(c => c.id === id)))
    .filter(s => !filter || s.classIds.includes(filter))
    .sort((a, b) => a.roll.localeCompare(b.roll, undefined, { numeric: true }));
  const v = shell('Students', 'students', `
    <div class="card">
      <div class="row">
        <input class="input inline" id="sFind" placeholder="Search name or ${t.id.toLowerCase()}…" style="flex:1;min-width:180px">
        <select class="input inline" id="sClass"><option value="">All ${t.clss.toLowerCase()}</option>${classOptions(filter, classes)}</select>
      </div>
    </div>
    <div class="card">
      <div class="card-h"><h2>${visible.length} students</h2></div>
      ${visible.length ? `<ul class="list" id="sList">${visible.map(s => {
        const st = Store.stats(s.id);
        return `<li data-id="${s.id}" data-n="${esc((s.name + ' ' + s.roll).toLowerCase())}">${avatar(s)}
          <div class="grow"><div class="name">${esc(s.name)}</div>
            <div class="small muted">${t.id} ${esc(s.roll)} · ${s.classIds.map(id => esc(Store.cls(id)?.code || '')).join(', ')}
            ${s.key ? ` · <span style="color:var(--ok)">📱 linked</span>` : ''}${s.faces?.length ? ` · <span style="color:var(--ok)">face ✓</span>` : ''}</div></div>
          ${pctBadge(st.pct, low)}
          <button class="icon-btn" data-act="face" title="Enroll face">${icon('face')}</button>
          <button class="icon-btn" data-act="edit" title="Edit">${icon('edit')}</button>
        </li>`; }).join('')}</ul>` : `<div class="empty">${icon('users')}<p>No students yet.</p></div>`}
    </div>`, `<button class="btn primary" id="sAdd">${icon('plus')}<span>Add</span></button>`);
  $('#sFind').oninput = e => { const q = e.target.value.toLowerCase(); $$('#sList li').forEach(li => li.classList.toggle('hidden', !li.dataset.n.includes(q))); };
  $('#sClass').onchange = e => go('students', e.target.value ? { class: e.target.value } : null);
  $('#sAdd').onclick = () => editStudent(null, filter);
  $('#sList')?.addEventListener('click', e => {
    const li = e.target.closest('li'); if (!li) return;
    const s = Store.student(li.dataset.id), act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'face') enrollFace(s, route);
    else if (act === 'edit') editStudent(s);
    else studentProfile(s);
  });
}

function studentProfile(s) {
  const t = T(), low = db.settings.lowAttendance;
  const acct = db.users.find(u => u.studentId === s.id);
  const m = modal(`${mHead('Student profile')}
    <div class="row nowrap" style="gap:14px">${avatar(s, 'lg')}<div><h2>${esc(s.name)}</h2><div class="muted small">${t.id} ${esc(s.roll)}</div>
      <div class="small">${esc(s.email || '')} ${s.phone ? '· ' + esc(s.phone) : ''}</div>${s.guardian ? `<div class="small muted">Guardian: ${esc(s.guardian)}</div>` : ''}</div></div>
    <div class="table-wrap" style="margin-top:14px"><table class="t"><thead><tr><th>${t.cls}</th><th class="num">P</th><th class="num">A</th><th class="num">L</th><th class="num">E</th><th class="num">%</th></tr></thead>
    <tbody>${s.classIds.map(id => { const st = Store.stats(s.id, id); return `<tr><td>${esc(Store.cls(id)?.name)}</td><td class="num">${st.P}</td><td class="num">${st.A}</td><td class="num">${st.L}</td><td class="num">${st.E}</td><td class="num">${pctBadge(st.pct, low)}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="row" style="margin-top:14px">
      <span class="badge ${s.faces?.length ? 'ok' : ''}">${icon('face')} Face ${s.faces?.length ? 'enrolled' : 'not enrolled'}</span>
      <span class="badge ${acct ? 'ok' : ''}">${icon('phone')} App login ${acct ? '@' + esc(acct.username) : 'none'}</span>
      <span class="badge ${s.key ? 'ok' : 'warn'}">${icon('finger')} ${s.key ? 'Phone linked ' + new Date(s.key.at).toLocaleDateString() : 'No phone linked'}</span>
    </div>
    <div class="modal-f">
      ${isStaff() ? (s.key ? `<button class="btn" id="pDev">${icon('phone')}Unlink phone</button>` : `<button class="btn primary" id="pLink">${icon('phone')}Link phone</button>`) : ''}
      <button class="btn" id="pFace">${icon('face')}${s.faces?.length ? 'Re-enroll face' : 'Enroll face'}</button>
      <button class="btn" id="pEdit">${icon('edit')}Edit</button>
    </div>`);
  $('#pFace', m.el).onclick = () => { m.close(); enrollFace(s, route); };
  $('#pEdit', m.el).onclick = () => { m.close(); editStudent(s); };
  $('#pDev', m.el)?.addEventListener('click', async () => {
    m.close();
    if (!(await confirmBox(`Unlink ${s.name}'s phone? Their old phone stops working for check-in. Link a new phone after this.`, 'Unlink phone'))) return;
    delete s.key; Store.save(); toast('Phone unlinked', 'ok'); route();
  });
  $('#pLink', m.el)?.addEventListener('click', () => { m.close(); linkPhone(s, route); });
}

function studentAccount(s, acct) {
  const m = modal(`${mHead(acct ? 'Reset student PIN' : 'Create student app login')}
    <p class="muted" style="margin-top:0">The student signs in on their phone with this username and PIN, then can enable fingerprint / Face ID.</p>
    <form id="saF"><label class="f">Username<input name="username" value="${esc(acct?.username || s.roll)}" ${acct ? 'disabled' : ''} required autocapitalize="none"></label>
    <label class="f">New PIN<input name="pin" class="pin" inputmode="numeric" pattern="\\d{4,8}" required></label>
    <div class="modal-f"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`);
  $('#saF', m.el).onsubmit = async e => {
    e.preventDefault(); const f = formData(e.target);
    try {
      if (acct) await Store.setPin(acct, f.pin);
      else await Store.addUser({ name: s.name, role: 'student', username: f.username, pin: f.pin, studentId: s.id });
      toast('Login saved', 'ok'); m.close();
    } catch (err) { toast(err.message, 'bad'); }
  };
}

function editStudent(s, presetClass) {
  const t = T(), classes = me.role === 'admin' ? db.classes : Store.classesFor(me);
  const sel = new Set(s ? s.classIds : presetClass ? [presetClass] : classes.length === 1 ? [classes[0].id] : []);
  const m = modal(`${mHead(s ? 'Edit student' : 'Add student')}
    <form id="stF">
      <div class="grid g2" style="gap:0 12px">
        <label class="f">Full name<input name="name" required value="${esc(s?.name)}"></label>
        <label class="f">${t.id}<input name="roll" required value="${esc(s?.roll || String(101 + db.students.length))}"></label>
        <label class="f">Email<input name="email" type="email" value="${esc(s?.email)}"></label>
        <label class="f">Phone<input name="phone" type="tel" value="${esc(s?.phone)}"></label>
      </div>
      <label class="f">Guardian / parent<input name="guardian" value="${esc(s?.guardian)}"></label>
      <div class="f">${t.clss}</div>
      <div style="max-height:180px;overflow:auto;margin:-6px 0 8px">${classes.map(c => `<label class="check"><input type="checkbox" name="c_${c.id}" ${sel.has(c.id) ? 'checked' : ''}>${esc(c.name)}</label>`).join('') || '<div class="small muted">Create a class first.</div>'}</div>
      <div class="modal-f">${s && me.role === 'admin' ? `<button type="button" class="btn danger" id="stDel">${icon('trash')}Delete</button><span class="spacer"></span>` : ''}
        <button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`);
  $('#stF', m.el).onsubmit = e => {
    e.preventDefault(); const f = formData(e.target);
    const classIds = classes.filter(c => f['c_' + c.id]).map(c => c.id);
    const keep = s ? s.classIds.filter(id => !classes.some(c => c.id === id)) : [];
    if (db.students.some(x => x.roll === f.roll.trim() && x !== s)) { toast(`${t.id} already used`, 'bad'); return; }
    const data = { name: f.name.trim(), roll: f.roll.trim(), email: f.email.trim(), phone: f.phone.trim(), guardian: f.guardian.trim(), classIds: [...keep, ...classIds] };
    if (s) Object.assign(s, data); else db.students.push({ id: uid('s_'), photo: '', faces: [], ...data });
    Store.save(); m.close(); toast('Student saved', 'ok'); route();
  };
  $('#stDel', m.el)?.addEventListener('click', async () => {
    if (!(await confirmBox(`Delete ${s.name} and all their records?`))) return;
    db.students = db.students.filter(x => x !== s);
    db.users = db.users.filter(u => u.studentId !== s.id);
    for (const r of Object.values(db.attendance)) delete r[s.id];
    for (const ex of db.exams) delete ex.scores[s.id];
    Store.save(); m.close(); toast('Deleted'); route();
  });
}

// ---------------- classes ----------------
function viewClasses() {
  const t = T(), classes = Store.classesFor(me);
  shell(t.clss, 'classes', `
    ${classes.length ? `<div class="grid gauto">${classes.map(c => {
      const n = Store.studentsIn(c.id).length, tch = Store.user(c.teacherId);
      return `<div class="card" data-id="${c.id}">
        <div class="row nowrap"><span class="stat"><span class="ic">${icon('book')}</span></span><div style="min-width:0;flex:1"><h3>${esc(c.name)}</h3><div class="small muted">${esc(c.code)} · ${esc(c.room || 'No room')}</div></div></div>
        <div class="small" style="margin:10px 0">${icon('users').replace('class="i"', 'class="i" style="width:16px;height:16px;vertical-align:-3px"')} ${n} students · ${esc(tch?.name || 'No ' + t.teacher.toLowerCase())}</div>
        <div class="row">
          <a class="btn sm primary" href="#/attendance?class=${c.id}">Attendance</a>
          <button class="btn sm" data-act="roster">Students</button>
          ${me.role === 'admin' ? '<button class="btn sm" data-act="edit">Edit</button>' : ''}
        </div></div>`; }).join('')}</div>` : noClasses()}`,
    me.role === 'admin' ? `<button class="btn primary" id="cAdd">${icon('plus')}<span>Add</span></button>` : '');
  $('#cAdd')?.addEventListener('click', () => editClass(null));
  $('#view').addEventListener('click', e => {
    const card = e.target.closest('[data-id]'), act = e.target.closest('[data-act]')?.dataset.act; if (!card || !act) return;
    const c = Store.cls(card.dataset.id);
    if (act === 'edit') editClass(c); else roster(c);
  });
}
function editClass(c) {
  const t = T(), teachers = db.users.filter(u => u.role === 'teacher' || u.role === 'admin');
  const m = modal(`${mHead(c ? 'Edit ' + t.cls.toLowerCase() : 'Add ' + t.cls.toLowerCase())}
    <form id="cF">
      <label class="f">Name<input name="name" required value="${esc(c?.name)}" placeholder="${t.cls === 'Class' ? 'Grade 7 - A' : 'Data Structures'}"></label>
      <div class="grid g2" style="gap:0 12px">
        <label class="f">Code / section<input name="code" required value="${esc(c?.code)}" placeholder="${t.cls === 'Class' ? '7A' : 'CS201'}"></label>
        <label class="f">Room<input name="room" value="${esc(c?.room)}"></label>
      </div>
      <label class="f">${t.teacher}<select name="teacherId">${teachers.map(u => `<option value="${u.id}" ${u.id === c?.teacherId ? 'selected' : ''}>${esc(u.name)}${u.role === 'admin' ? ' (admin)' : ''}</option>`).join('')}</select></label>
      <div class="modal-f">${c ? `<button type="button" class="btn danger" id="cDel">${icon('trash')}Delete</button><span class="spacer"></span>` : ''}
      <button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`);
  $('#cF', m.el).onsubmit = e => {
    e.preventDefault(); const f = formData(e.target);
    const data = { name: f.name.trim(), code: f.code.trim(), room: f.room.trim(), teacherId: f.teacherId };
    if (c) Object.assign(c, data); else db.classes.push({ id: uid('c_'), ...data });
    Store.save(); m.close(); toast('Saved', 'ok'); route();
  };
  $('#cDel', m.el)?.addEventListener('click', async () => {
    if (!(await confirmBox(`Delete ${c.name}? Attendance, timetable and grades for it will be removed.`))) return;
    db.classes = db.classes.filter(x => x !== c);
    db.students.forEach(s => { s.classIds = s.classIds.filter(id => id !== c.id); });
    for (const k of Object.keys(db.attendance)) if (k.startsWith(c.id + '|')) delete db.attendance[k];
    db.timetable = db.timetable.filter(x => x.classId !== c.id); db.exams = db.exams.filter(x => x.classId !== c.id);
    Store.save(); m.close(); route();
  });
}
function roster(c) {
  const t = T();
  const all = [...db.students].sort((a, b) => a.roll.localeCompare(b.roll, undefined, { numeric: true }));
  const m = modal(`${mHead(c.name + ' — students')}
    <input class="input" id="rFind" placeholder="Search…">
    <div style="max-height:50vh;overflow:auto;margin-top:8px" id="rList">${all.map(s => `<label class="check" data-n="${esc((s.name + ' ' + s.roll).toLowerCase())}"><input type="checkbox" value="${s.id}" ${s.classIds.includes(c.id) ? 'checked' : ''}>${avatar(s, 'sm')}<span>${esc(s.name)} <span class="muted small">${esc(s.roll)}</span></span></label>`).join('') || '<div class="empty small">No students yet.</div>'}</div>
    <div class="modal-f"><button class="btn" id="rNew">${icon('plus')}New student</button><span class="spacer"></span><button class="btn" data-close>Cancel</button><button class="btn primary" id="rSave">Save</button></div>`, { wide: true });
  $('#rFind', m.el).oninput = e => { const q = e.target.value.toLowerCase(); $$('#rList label', m.el).forEach(l => l.classList.toggle('hidden', !l.dataset.n.includes(q))); };
  $('#rNew', m.el).onclick = () => { m.close(); editStudent(null, c.id); };
  $('#rSave', m.el).onclick = () => {
    $$('#rList input', m.el).forEach(i => {
      const s = Store.student(i.value), has = s.classIds.includes(c.id);
      if (i.checked && !has) s.classIds.push(c.id);
      if (!i.checked && has) s.classIds = s.classIds.filter(x => x !== c.id);
    });
    Store.save(); m.close(); toast('Roster updated', 'ok'); route();
  };
}

// ---------------- reports ----------------
function viewReports() {
  const t = T(), low = db.settings.lowAttendance, classes = Store.classesFor(me);
  if (!classes.length) return shell('Reports', 'reports', noClasses());
  const q = qs();
  const cid = classes.some(c => c.id === q.get('class')) ? q.get('class') : classes[0].id;
  const to = q.get('to') || todayISO(), from = q.get('from') || addDays(to, -29);
  const students = Store.studentsIn(cid);
  const rows = students.map(s => ({ s, st: Store.stats(s.id, cid, from, to) }));
  const dates = Object.keys(db.attendance).filter(k => k.startsWith(cid + '|')).map(k => k.split('|')[1]).filter(d => d >= from && d <= to).sort();
  const avg = rows.filter(r => r.st.pct != null);
  const avgPct = avg.length ? Math.round(avg.reduce((a, r) => a + r.st.pct, 0) / avg.length) : null;
  const lowN = rows.filter(r => r.st.pct != null && r.st.pct < low).length;
  shell('Reports', 'reports', `
    <div class="card"><div class="row">
      <select class="input inline" id="rClass" style="flex:1;min-width:160px">${classOptions(cid, classes)}</select>
      <label class="small muted">From <input type="date" class="input inline" id="rFrom" value="${from}"></label>
      <label class="small muted">To <input type="date" class="input inline" id="rTo" value="${to}"></label>
    </div></div>
    <div class="grid g4" style="margin-top:14px">
      <div class="card stat"><span class="v">${dates.length}</span><span class="l">Sessions</span></div>
      <div class="card stat"><span class="v">${avgPct ?? '—'}${avgPct != null ? '%' : ''}</span><span class="l">Average attendance</span></div>
      <div class="card stat"><span class="v" style="color:var(--bad)">${lowN}</span><span class="l">Below ${low}%</span></div>
      <div class="card stat"><span class="v">${students.length}</span><span class="l">Students</span></div>
    </div>
    <div class="card" style="margin-top:14px">
      <div class="card-h"><h2>Student summary</h2>
        <button class="btn sm" id="xSum">${icon('dl')}Summary CSV</button>
        <button class="btn sm" id="xReg">${icon('dl')}Register CSV</button>
        <button class="btn sm" id="xPrint">Print</button></div>
      <div class="table-wrap"><table class="t">
        <thead><tr><th>${t.id}</th><th>Name</th><th class="num">Present</th><th class="num">Absent</th><th class="num">Late</th><th class="num">Excused</th><th style="min-width:120px">Attendance</th></tr></thead>
        <tbody>${rows.map(({ s, st }) => `<tr class="${st.pct != null && st.pct < low ? 'low' : ''}"><td>${esc(s.roll)}</td><td>${esc(s.name)}</td><td class="num">${st.P}</td><td class="num">${st.A}</td><td class="num">${st.L}</td><td class="num">${st.E}</td>
          <td><div class="row nowrap"><div class="bar ${st.pct != null && st.pct < low ? 'low' : ''}" style="flex:1"><i style="width:${st.pct ?? 0}%"></i></div><b style="width:42px;text-align:right">${st.pct ?? '—'}${st.pct != null ? '%' : ''}</b></div></td></tr>`).join('')}</tbody>
      </table></div>
    </div>`);
  const nav = p => go('reports', { class: cid, from, to, ...p });
  $('#rClass').onchange = e => nav({ class: e.target.value });
  $('#rFrom').onchange = e => nav({ from: e.target.value });
  $('#rTo').onchange = e => nav({ to: e.target.value });
  const cname = Store.cls(cid).code || 'class';
  $('#xSum').onclick = () => download(`attendance-summary-${cname}-${from}-to-${to}.csv`, csv([
    [t.id, 'Name', 'Present', 'Absent', 'Late', 'Excused', 'Attendance %'],
    ...rows.map(({ s, st }) => [s.roll, s.name, st.P, st.A, st.L, st.E, st.pct ?? '']),
  ]));
  $('#xReg').onclick = () => download(`attendance-register-${cname}-${from}-to-${to}.csv`, csv([
    [t.id, 'Name', ...dates],
    ...students.map(s => [s.roll, s.name, ...dates.map(d => Store.record(cid, d)[s.id]?.s || '')]),
  ]));
  $('#xPrint').onclick = () => window.print();
}

// ---------------- timetable ----------------
function viewTimetable() {
  const classes = Store.classesFor(me);
  if (!classes.length) return shell('Timetable', 'timetable', noClasses());
  const q = qs(), staff = isStaff();
  const cid = classes.some(c => c.id === q.get('class')) ? q.get('class') : (me.role === 'student' ? 'all' : classes[0].id);
  const ids = cid === 'all' ? classes.map(c => c.id) : [cid];
  const slots = db.timetable.filter(x => ids.includes(x.classId));
  const now = new Date(), dow = now.getDay(), hm = now.toTimeString().slice(0, 5);
  shell('Timetable', 'timetable', `
    <div class="card"><div class="row">
      <select class="input inline" id="tClass" style="flex:1">${me.role === 'student' ? `<option value="all" ${cid === 'all' ? 'selected' : ''}>All my ${T().clss.toLowerCase()}</option>` : ''}${classOptions(cid, classes)}</select>
    </div></div>
    <div class="card"><div class="tt">${[1, 2, 3, 4, 5, 6].map(d => {
      const list = slots.filter(x => x.day === d).sort((a, b) => a.start.localeCompare(b.start));
      return `<div class="day"><h3>${DAYS[d]}${d === dow ? ' · today' : ''}</h3>${list.map(x => `<div class="slot ${staff ? 'edit' : ''} ${d === dow && hm >= x.start && hm < x.end ? 'now' : ''}" data-id="${x.id}"><b>${esc(x.subject)}</b><span class="small muted">${esc(x.start)}–${esc(x.end)}${cid === 'all' ? ' · ' + esc(Store.cls(x.classId)?.code) : ''}</span></div>`).join('') || '<div class="small muted">—</div>'}</div>`;
    }).join('')}</div></div>`, staff ? `<button class="btn primary" id="tAdd">${icon('plus')}<span>Add period</span></button>` : '');
  $('#tClass').onchange = e => go('timetable', { class: e.target.value });
  const edit = x => {
    const m = modal(`${mHead(x ? 'Edit period' : 'Add period')}<form id="tF">
      <label class="f">Subject<input name="subject" required value="${esc(x?.subject)}"></label>
      <label class="f">Day<select name="day">${[1, 2, 3, 4, 5, 6, 0].map(d => `<option value="${d}" ${x?.day === d ? 'selected' : ''}>${DAYS[d]}</option>`).join('')}</select></label>
      <div class="grid g2" style="gap:0 12px"><label class="f">Start<input type="time" name="start" required value="${esc(x?.start || '08:00')}"></label><label class="f">End<input type="time" name="end" required value="${esc(x?.end || '08:45')}"></label></div>
      <div class="modal-f">${x ? `<button type="button" class="btn danger" id="tDel">${icon('trash')}Delete</button><span class="spacer"></span>` : ''}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`);
    $('#tF', m.el).onsubmit = e => {
      e.preventDefault(); const f = formData(e.target);
      if (f.end <= f.start) { toast('End must be after start', 'bad'); return; }
      const data = { subject: f.subject.trim(), day: +f.day, start: f.start, end: f.end };
      if (x) Object.assign(x, data); else db.timetable.push({ id: uid('t_'), classId: cid, ...data });
      Store.save(); m.close(); route();
    };
    $('#tDel', m.el)?.addEventListener('click', () => { db.timetable = db.timetable.filter(y => y !== x); Store.save(); m.close(); route(); });
  };
  $('#tAdd')?.addEventListener('click', () => edit(null));
  if (staff) $('#view').addEventListener('click', e => { const s = e.target.closest('.slot'); if (s) edit(db.timetable.find(x => x.id === s.dataset.id)); });
}

// ---------------- grades ----------------
function viewGrades() {
  const t = T(), classes = Store.classesFor(me), staff = isStaff();
  if (!classes.length) return shell(staff ? 'Grades' : 'Results', 'grades', noClasses());
  if (!staff) {
    const s = myStudent();
    const exams = db.exams.filter(e => s?.classIds.includes(e.classId) && e.scores[s.id] != null).sort((a, b) => b.date.localeCompare(a.date));
    return shell('Results', 'grades', `<div class="card">${exams.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>${t.cls}</th><th>Exam</th><th class="num">Score</th><th class="num">%</th><th>Grade</th></tr></thead><tbody>${exams.map(e => { const p = Math.round(e.scores[s.id] / e.max * 100); return `<tr><td>${esc(Store.cls(e.classId)?.name)}</td><td>${esc(e.title)}</td><td class="num">${e.scores[s.id]}/${e.max}</td><td class="num">${p}%</td><td><span class="badge ${p >= 50 ? 'ok' : 'bad'}">${letter(p)}</span></td></tr>`; }).join('')}</tbody></table></div>` : `<div class="empty">${icon('award')}<p>No results published yet.</p></div>`}</div>`);
  }
  const q = qs();
  const cid = classes.some(c => c.id === q.get('class')) ? q.get('class') : classes[0].id;
  const exams = db.exams.filter(e => e.classId === cid).sort((a, b) => b.date.localeCompare(a.date));
  const students = Store.studentsIn(cid);
  shell('Grades', 'grades', `
    <div class="card"><div class="row"><select class="input inline" id="gClass" style="flex:1">${classOptions(cid, classes)}</select></div></div>
    <div class="card">${exams.length ? `<ul class="list" id="gList">${exams.map(e => {
      const vals = students.map(s => e.scores[s.id]).filter(v => v != null);
      const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length / e.max * 100) : null;
      return `<li data-id="${e.id}" style="cursor:pointer"><span class="stat"><span class="ic">${icon('award')}</span></span><div class="grow"><div class="name">${esc(e.title)}</div><div class="small muted">${fmtDate(e.date)} · out of ${e.max} · ${vals.length}/${students.length} graded</div></div>${avg != null ? `<span class="badge pri">avg ${avg}%</span>` : ''}</li>`;
    }).join('')}</ul>` : `<div class="empty">${icon('award')}<p>No exams yet.</p></div>`}</div>`,
    `<button class="btn primary" id="gAdd">${icon('plus')}<span>New exam</span></button>`);
  $('#gClass').onchange = e => go('grades', { class: e.target.value });
  $('#gAdd').onclick = () => {
    const m = modal(`${mHead('New exam / assessment')}<form id="gF">
      <label class="f">Title<input name="title" required placeholder="Quiz 2, Final exam…"></label>
      <div class="grid g2" style="gap:0 12px"><label class="f">Max marks<input name="max" type="number" min="1" value="100" required></label><label class="f">Date<input name="date" type="date" value="${todayISO()}" required></label></div>
      <div class="modal-f"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Create</button></div></form>`);
    $('#gF', m.el).onsubmit = e => {
      e.preventDefault(); const f = formData(e.target);
      const ex = { id: uid('e_'), classId: cid, title: f.title.trim(), max: +f.max, date: f.date, scores: {} };
      db.exams.push(ex); Store.save(); m.close(); route(); scoreSheet(ex);
    };
  };
  $('#gList')?.addEventListener('click', e => { const li = e.target.closest('li'); if (li) scoreSheet(db.exams.find(x => x.id === li.dataset.id)); });
}
function scoreSheet(ex) {
  const t = T(), students = Store.studentsIn(ex.classId);
  const m = modal(`${mHead(ex.title + ' · /' + ex.max)}
    <ul class="list" id="ssList">${students.map(s => `<li>${avatar(s, 'sm')}<div class="grow"><div class="name">${esc(s.name)}</div><div class="small muted">${t.id} ${esc(s.roll)}</div></div>
      <input class="input inline" type="number" min="0" max="${ex.max}" step="0.5" style="width:90px" data-id="${s.id}" value="${ex.scores[s.id] ?? ''}" inputmode="decimal"><span class="badge" style="width:40px;justify-content:center" data-g="${s.id}"></span></li>`).join('')}</ul>
    <div class="modal-f"><button class="btn danger" id="ssDel">${icon('trash')}Delete exam</button><span class="spacer"></span><button class="btn" id="ssCsv">${icon('dl')}CSV</button><button class="btn primary" id="ssSave">Save</button></div>`, { wide: true });
  const paint = () => $$('#ssList input', m.el).forEach(i => {
    const g = $(`[data-g="${i.dataset.id}"]`, m.el), v = i.value === '' ? null : +i.value;
    g.textContent = v == null ? '' : letter(v / ex.max * 100);
    g.className = 'badge ' + (v == null ? '' : v / ex.max >= 0.5 ? 'ok' : 'bad');
  });
  paint(); m.el.addEventListener('input', paint);
  $('#ssSave', m.el).onclick = () => {
    for (const i of $$('#ssList input', m.el)) {
      if (i.value === '') { delete ex.scores[i.dataset.id]; continue; }
      const v = +i.value; if (v < 0 || v > ex.max) { toast(`Scores must be 0–${ex.max}`, 'bad'); i.focus(); return; }
      ex.scores[i.dataset.id] = v;
    }
    Store.save(); toast('Scores saved', 'ok'); m.close(); route();
  };
  $('#ssCsv', m.el).onclick = () => download(`${ex.title}.csv`, csv([[t.id, 'Name', 'Score', 'Max', 'Grade'], ...students.map(s => [s.roll, s.name, ex.scores[s.id] ?? '', ex.max, ex.scores[s.id] != null ? letter(ex.scores[s.id] / ex.max * 100) : ''])]));
  $('#ssDel', m.el).onclick = async () => { if (!(await confirmBox('Delete this exam and its scores?'))) return; db.exams = db.exams.filter(x => x !== ex); Store.save(); m.el.parentElement.remove(); route(); };
}

// ---------------- notices ----------------
function viewNotices() {
  const staff = isStaff();
  const list = [...db.announcements].sort((a, b) => (b.pinned - a.pinned) || b.date.localeCompare(a.date));
  shell('Notices', 'notices', list.length ? list.map(n => `
    <div class="card notice ${n.pinned ? 'pinned' : ''}" data-id="${n.id}">
      <div class="row nowrap"><h3 style="flex:1">${n.pinned ? '📌 ' : ''}${esc(n.title)}</h3>
      ${staff ? `<button class="icon-btn" data-act="pin" title="Pin">${icon('pin')}</button><button class="icon-btn" data-act="del" title="Delete">${icon('trash')}</button>` : ''}</div>
      <div class="small muted">${fmtDate(n.date)} · ${esc(n.by)}</div><p style="margin:8px 0 0;white-space:pre-wrap">${esc(n.body)}</p>
    </div>`).join('') : `<div class="card empty">${icon('bell')}<p>No notices yet.</p></div>`,
    staff ? `<button class="btn primary" id="nAdd">${icon('plus')}<span>Post</span></button>` : '');
  $('#nAdd')?.addEventListener('click', () => {
    const m = modal(`${mHead('Post a notice')}<form id="nF"><label class="f">Title<input name="title" required></label><label class="f">Message<textarea name="body" required></textarea></label><label class="check"><input type="checkbox" name="pinned"> Pin to top</label>
      <div class="modal-f"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Post</button></div></form>`);
    $('#nF', m.el).onsubmit = e => {
      e.preventDefault(); const f = formData(e.target);
      db.announcements.push({ id: uid('a_'), title: f.title.trim(), body: f.body.trim(), date: todayISO(), by: me.name, pinned: !!f.pinned });
      Store.save(); m.close(); route();
    };
  });
  $('#view').addEventListener('click', async e => {
    const card = e.target.closest('[data-id]'), act = e.target.closest('[data-act]')?.dataset.act; if (!card || !act) return;
    const n = db.announcements.find(x => x.id === card.dataset.id);
    if (act === 'pin') n.pinned = !n.pinned;
    if (act === 'del') { if (!(await confirmBox('Delete this notice?'))) return; db.announcements = db.announcements.filter(x => x !== n); }
    Store.save(); route();
  });
}

// ---------------- settings ----------------
async function viewSettings() {
  const s = db.settings, admin = me.role === 'admin', t = T();
  const bioOK = await Bio.available();
  const staffUsers = db.users.filter(u => u.role !== 'student');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const v = shell('Settings', 'settings', `
    <div class="grid g2">
      <div class="stack">
        <div class="card"><div class="card-h"><h2>Security</h2></div>
          <div class="row nowrap" style="align-items:flex-start"><span class="stat"><span class="ic">${icon('finger')}</span></span>
            <div style="flex:1"><b>Fingerprint / Face ID</b>
              <div class="small muted">${!bioOK ? 'Not available on this device/browser (needs a phone or laptop with a biometric sensor, over HTTPS).' : me.credIds?.length ? `Enabled on ${me.credIds.length} device(s).` : 'Sign in, unlock the app and sign registers with your fingerprint or face.'}</div></div></div>
          <div class="row" style="margin-top:12px">
            ${bioOK && !(me.role === 'student' && s.oneDevice && me.credIds?.length) ? `<button class="btn primary" id="bioReg">${me.credIds?.length ? 'Add this device' : 'Enable'}</button>` : ''}
            ${me.credIds?.length ? `<button class="btn" id="bioTest">Test</button>${me.role === 'student' && s.oneDevice ? '' : '<button class="btn danger" id="bioDel">Remove</button>'}` : ''}
          </div>
          ${me.credIds?.length ? `<label class="check" style="margin-top:8px"><input type="checkbox" id="appLock" ${me.appLock ? 'checked' : ''}> Lock the app with fingerprint each time it opens</label>` : ''}
          <hr style="border:0;border-top:1px solid var(--border);margin:14px 0">
          <form id="pinF" class="row" style="align-items:flex-end"><label class="f" style="flex:1;margin:0">Change PIN<input name="pin" class="pin" type="password" inputmode="numeric" pattern="\\d{4,8}" required placeholder="New PIN"></label><button class="btn">Update</button></form>
        </div>
        <div class="card"><div class="card-h"><h2>Install as mobile app</h2></div>
          ${standalone ? '<div class="small"><span class="badge ok">Installed</span> You are using the app version.</div>' :
            ios ? `<div class="small">On iPhone/iPad: tap the <b>Share</b> button in Safari, then <b>Add to Home Screen</b>.</div>` :
            `<div class="small muted" style="margin-bottom:10px">Install EduTrack on your phone's home screen. It works offline.</div><button class="btn primary" id="install" ${installEvt ? '' : 'disabled'}>${icon('dl')}Install app</button>${installEvt ? '' : '<div class="tiny muted" style="margin-top:6px">If the button is disabled, use your browser menu → “Install app” / “Add to Home screen”.</div>'}`}
        </div>
        <div class="card"><div class="card-h"><h2>Appearance</h2></div>
          ${themePickerHTML()}
        </div>
      </div>
      <div class="stack">
        ${admin ? `<div class="card"><div class="card-h"><h2>Institution</h2></div>
          <form id="instF">
            <label class="f">Name<input name="instName" value="${esc(s.instName)}" required></label>
            <div class="type-pick">${['school', 'college', 'university'].map(x => `<label><input type="radio" name="instType" value="${x}" ${s.instType === x ? 'checked' : ''}>${x[0].toUpperCase() + x.slice(1)}</label>`).join('')}</div>
            <label class="f">Low attendance warning below: <b id="lowV">${s.lowAttendance}%</b><input type="range" name="lowAttendance" min="50" max="95" step="5" value="${s.lowAttendance}" oninput="document.getElementById('lowV').textContent=this.value+'%'"></label>
            <label class="f">Face match strictness: <b id="thV">${s.faceThreshold}</b> <span class="tiny">(lower = stricter)</span><input type="range" name="faceThreshold" min="0.35" max="0.6" step="0.01" value="${s.faceThreshold}" oninput="document.getElementById('thV').textContent=this.value"></label>
            <button class="btn primary">Save</button>
          </form></div>
        <div class="card"><div class="card-h"><h2>Staff accounts</h2><button class="btn sm" id="uAdd">${icon('plus')}Add ${t.teacher.toLowerCase()}</button></div>
          <ul class="list">${staffUsers.map(u => `<li>${avatar(u, 'sm')}<div class="grow"><div class="name">${esc(u.name)}</div><div class="small muted">@${esc(u.username)} · ${u.role === 'admin' ? 'Admin' : t.teacher}${u.credIds?.length ? ' · fingerprint ✓' : ''}</div></div>
            ${u.id !== me.id ? `<button class="icon-btn" data-del-user="${u.id}" title="Remove">${icon('trash')}</button>` : ''}</li>`).join('')}</ul></div>
        <div class="card"><div class="card-h"><h2>${icon('shield')} Anti-cheat</h2></div>
          <form id="acF">
            <p class="small muted" style="margin-top:0">Live check-in always needs the student's <b>fingerprint on their own linked phone</b>, shown to the teacher's camera. A pass only works for one class, today, once.</p>
            <label class="check"><input type="checkbox" name="requireFace" ${s.requireFace ? 'checked' : ''}> Also check the student's <b>live face</b> on the teacher's camera (strongly recommended — this is what proves they are in the room)</label>
            <label class="check"><input type="checkbox" name="strictKiosk" ${s.strictKiosk ? 'checked' : ''}> Face-only scanner asks for a <b>live challenge</b> (blocks photos)</label>
            <label class="f" style="margin-top:8px">Mark as late after<select name="lateAfter">${[5, 10, 15, 20, 30].map(n => `<option ${s.lateAfter === n ? 'selected' : ''} value="${n}">${n} minutes</option>`).join('')}</select></label>
            <label class="f" style="margin-top:8px">Check-in stays open for<select name="codeMinutes">${[10, 15, 20, 30, 45, 60].map(n => `<option ${s.codeMinutes === n ? 'selected' : ''} value="${n}">${n} minutes</option>`).join('')}</select></label>
            <button class="btn primary">Save</button>
          </form></div>
        <div class="card"><div class="card-h"><h2>Data & backup</h2></div>
          <p class="small muted" style="margin-top:0">All data is stored on this device only. Export a backup regularly, or to move to another device.</p>
          <div class="row">
            <button class="btn" id="exp">${icon('dl')}Export backup</button>
            <label class="btn">Import backup<input type="file" accept=".json,application/json" id="imp" hidden></label>
            ${!db.students.length ? '<button class="btn" id="demo">Load demo data</button>' : ''}
            <button class="btn danger" id="wipe">${icon('trash')}Erase everything</button>
          </div></div>` : ''}
        <div class="card"><div class="card-h"><h2>About</h2></div><div class="small muted">EduTrack v1.0 · Face recognition runs entirely on this device; photos and fingerprints are never uploaded.</div>
          <button class="btn" style="margin-top:12px" id="out2">${icon('out')}Sign out</button></div>
      </div>
    </div>`);
  $('#out2').onclick = logout;
  $('#bioReg')?.addEventListener('click', registerBio);
  $('#bioTest')?.addEventListener('click', async () => { try { await Bio.verify(me.credIds); toast('Verified ✓', 'ok'); beep(); } catch (err) { toast(Bio.explain(err), 'bad'); } });
  $('#bioDel')?.addEventListener('click', async () => { if (!(await confirmBox('Remove fingerprint / Face ID login for your account?', 'Remove'))) return; me.credIds = []; me.appLock = false; Store.save(); route(); });
  $('#appLock')?.addEventListener('change', e => { me.appLock = e.target.checked; Store.save(); sessionStorage.setItem('edutrack.unlocked', '1'); toast(e.target.checked ? 'App lock on' : 'App lock off'); });
  $('#pinF').onsubmit = async e => { e.preventDefault(); await Store.setPin(me, formData(e.target).pin); e.target.reset(); toast('PIN updated', 'ok'); };
  $('#install')?.addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; route(); });
  bindThemePicker($('#view'));
  if (!admin) return;
  $('#instF').onsubmit = e => {
    e.preventDefault(); const f = formData(e.target);
    Object.assign(s, { instName: f.instName.trim(), instType: f.instType, lowAttendance: +f.lowAttendance, faceThreshold: +f.faceThreshold });
    Store.save(); toast('Saved', 'ok'); route();
  };
  $('#acF').onsubmit = e => {
    e.preventDefault(); const f = formData(e.target);
    Object.assign(s, { requireFace: !!f.requireFace, strictKiosk: !!f.strictKiosk, codeMinutes: +f.codeMinutes, lateAfter: +f.lateAfter });
    Store.save(); toast('Anti-cheat settings saved', 'ok');
  };
  $('#uAdd').onclick = () => {
    const m = modal(`${mHead('Add ' + t.teacher.toLowerCase())}<form id="uF">
      <label class="f">Name<input name="name" required></label>
      <label class="f">Username<input name="username" required autocapitalize="none"></label>
      <label class="f">Role<select name="role"><option value="teacher">${t.teacher}</option><option value="admin">Admin</option></select></label>
      <label class="f">PIN<input name="pin" class="pin" inputmode="numeric" pattern="\\d{4,8}" required></label>
      <div class="modal-f"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Add</button></div></form>`);
    $('#uF', m.el).onsubmit = async e => {
      e.preventDefault(); const f = formData(e.target);
      try { await Store.addUser(f); m.close(); toast('Account created', 'ok'); route(); } catch (err) { toast(err.message, 'bad'); }
    };
  };
  $('#view').addEventListener('click', async e => {
    const id = e.target.closest('[data-del-user]')?.dataset.delUser; if (!id) return;
    const u = Store.user(id); if (!(await confirmBox(`Remove ${u.name}'s account?`))) return;
    db.users = db.users.filter(x => x !== u); db.classes.forEach(c => { if (c.teacherId === id) c.teacherId = me.id; });
    Store.save(); route();
  });
  $('#exp').onclick = () => download(`edutrack-backup-${todayISO()}.json`, Store.export(), 'application/json');
  $('#imp').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    if (!(await confirmBox('Importing replaces ALL current data on this device. Continue?', 'Import'))) return;
    try { Store.import(await file.text()); toast('Backup restored', 'ok'); setTimeout(() => location.reload(), 600); }
    catch (err) { toast(err.message, 'bad'); }
  };
  $('#demo')?.addEventListener('click', async () => { await Store.seedDemo(); toast('Demo data loaded', 'ok'); route(); });
  $('#wipe').onclick = async () => {
    if (!(await confirmBox('This permanently erases all students, attendance, accounts and settings on this device.', 'Erase everything'))) return;
    Store.reset(); localStorage.removeItem(SESSION); location.hash = ''; location.reload();
  };
}

// ---------------- router ----------------
const ROUTES = {
  dashboard: viewDashboard, attendance: viewAttendance, kiosk: viewKiosk, students: viewStudents, classes: viewClasses,
  reports: viewReports, timetable: viewTimetable, grades: viewGrades, notices: viewNotices, settings: viewSettings,
  my: viewMy, live: viewLive,
};
const STAFF_ONLY = ['dashboard', 'attendance', 'kiosk', 'students', 'classes', 'reports', 'live'];
const STUDENT_ONLY = ['my'];
function route() {
  if (cleanup) { const c = cleanup; cleanup = null; c(); }
  $$('.modal-bg').forEach(m => m.remove());
  const pg = location.hash.slice(2).split('?')[0];
  if (STUDENT_APP.includes(pg)) return renderStudentApp(pg);
  if (!db.settings.setupDone) {
    if (pg === 'setup') return renderSetup();
    if (Pass.me()) { history.replaceState(null, '', location.pathname + '#/me'); return renderStudentApp('me'); }
    return renderWelcome();
  }
  if (!me) return renderLogin();
  if (me.appLock && me.credIds?.length && !sessionStorage.getItem('edutrack.unlocked')) return renderLock();
  let page = (location.hash.slice(2).split('?')[0]) || '';
  const home = me.role === 'student' ? 'my' : 'dashboard';
  if (!ROUTES[page] || (me.role === 'student' && STAFF_ONLY.includes(page)) || (me.role !== 'student' && STUDENT_ONLY.includes(page))) {
    page = home; history.replaceState(null, '', '#/' + home);
  }
  ROUTES[page]();
  window.scrollTo(0, 0);
}
function applyTheme() {
  const l = getLook(), root = document.documentElement;
  if (l.mode === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', l.mode);
  if (l.accent === 'indigo') root.removeAttribute('data-accent'); else root.setAttribute('data-accent', l.accent);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = (ACCENTS.find(a => a[0] === l.accent) || ACCENTS[0])[2];
}

// boot
applyTheme();
const sid = localStorage.getItem(SESSION);
if (sid) me = Store.user(sid) || null;
window.addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
