/* DealerPulse core: storage, settings, formatting, icons, seeded demo data.
   Exposes window.DP. No dependencies. */
(function () {
  'use strict';

  // ---------- safe storage ----------
  const mem = {};
  const storage = {
    get(key, fallback) {
      try {
        const raw = window.localStorage.getItem('dp:' + key);
        return raw == null ? (key in mem ? mem[key] : fallback) : JSON.parse(raw);
      } catch (e) { return key in mem ? mem[key] : fallback; }
    },
    set(key, value) {
      mem[key] = value;
      try { window.localStorage.setItem('dp:' + key, JSON.stringify(value)); } catch (e) { /* private mode */ }
    },
    remove(key) {
      delete mem[key];
      try { window.localStorage.removeItem('dp:' + key); } catch (e) { /* ignore */ }
    }
  };

  // ---------- currencies (prices are stored in USD and converted for display) ----------
  const CURRENCIES = {
    USD: { rate: 1, symbol: '$', round: 1, locale: 'en-US' },
    AED: { rate: 3.67, symbol: 'AED ', round: 5, locale: 'en-AE' },
    SAR: { rate: 3.75, symbol: 'SAR ', round: 5, locale: 'en-SA' },
    PKR: { rate: 280, symbol: 'Rs ', round: 100, locale: 'en-PK' },
    INR: { rate: 84, symbol: '₹', round: 50, locale: 'en-IN' },
    GBP: { rate: 0.79, symbol: '£', round: 1, locale: 'en-GB' }
  };

  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const DAY_LABEL = { sun: 'Sun', mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat' };

  const DEFAULT_SETTINGS = {
    dealerName: 'Metro Motors',
    city: 'Your City',
    address: 'Main Boulevard, Service Road',
    phone: '+1 555 0100',
    currency: 'USD',
    agentName: 'Sara',
    tone: 'friendly',
    languages: { en: true, ur: true, ar: true },
    handoffNumber: '+1 555 0199',
    avgRepairOrder: 310,
    hours: {
      mon: { open: '08:00', close: '18:00', closed: false },
      tue: { open: '08:00', close: '18:00', closed: false },
      wed: { open: '08:00', close: '18:00', closed: false },
      thu: { open: '08:00', close: '18:00', closed: false },
      fri: { open: '08:00', close: '18:00', closed: false },
      sat: { open: '09:00', close: '15:00', closed: false },
      sun: { open: '09:00', close: '13:00', closed: true }
    },
    services: [
      { id: 'oil', name: 'Oil & filter change', price: 59, minutes: 45, kw: ['oil', 'filter', 'tel', 'زيت'], ur: 'Oil change', ar: 'تغيير الزيت' },
      { id: 'periodic', name: 'Periodic maintenance', price: 189, minutes: 120, kw: ['maintenance', 'periodic', 'general service', 'full service', 'major service', 'minor service', 'tune up', '10k', '20k', '30k', '40k', 'mileage', 'km', 'tuning', 'صيانة', 'دورية'], ur: 'Periodic service', ar: 'صيانة دورية' },
      { id: 'brakes', name: 'Brake inspection & pads', price: 149, minutes: 90, kw: ['brake', 'brakes', 'pads', 'squeak', 'break', 'فرامل', 'بريك'], ur: 'Brake check', ar: 'فحص الفرامل' },
      { id: 'ac', name: 'AC service & gas refill', price: 89, minutes: 60, kw: ['ac', 'a/c', 'aircon', 'air condition', 'cooling', 'thanda', 'مكيف', 'تكييف'], ur: 'AC service', ar: 'صيانة المكيف' },
      { id: 'tyres', name: 'Tyre rotation & alignment', price: 69, minutes: 60, kw: ['tyre', 'tire', 'tyres', 'tires', 'alignment', 'wheel', 'balancing', 'tyer', 'كفرات', 'إطارات', 'ترصيص'], ur: 'Tyre & alignment', ar: 'الإطارات والترصيص' },
      { id: 'diag', name: 'Check-engine diagnostics', price: 49, minutes: 45, kw: ['engine light', 'check engine', 'diagnos', 'warning light', 'noise', 'awaz', 'problem', 'فحص', 'كمبيوتر', 'لمبة'], ur: 'Diagnostics', ar: 'فحص كمبيوتر' },
      { id: 'battery', name: 'Battery test & replacement', price: 129, minutes: 30, kw: ['battery', 'start', 'dead', 'betri', 'بطارية'], ur: 'Battery', ar: 'البطارية' },
      { id: 'wash', name: 'Detailing & ceramic wash', price: 79, minutes: 90, kw: ['wash', 'detail', 'polish', 'ceramic', 'clean', 'غسيل', 'تلميع'], ur: 'Detailing / wash', ar: 'غسيل وتلميع' }
    ]
  };

  function loadSettings() {
    const saved = storage.get('settings', null);
    if (!saved) return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    const s = Object.assign(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), saved);
    s.hours = Object.assign({}, DEFAULT_SETTINGS.hours, saved.hours || {});
    s.languages = Object.assign({}, DEFAULT_SETTINGS.languages, saved.languages || {});
    if (!Array.isArray(s.services) || !s.services.length) s.services = DEFAULT_SETTINGS.services;
    return s;
  }
  let settings = loadSettings();

  function money(usd, opts) {
    const c = CURRENCIES[settings.currency] || CURRENCIES.USD;
    let v = usd * c.rate;
    if (opts && opts.compact && Math.abs(v) >= 10000) {
      const fmt = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
      return c.symbol + fmt.format(v);
    }
    v = Math.round(v / c.round) * c.round;
    return c.symbol + new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(v);
  }
  function toUSD(value) { const c = CURRENCIES[settings.currency] || CURRENCIES.USD; return value / c.rate; }
  function fromUSD(usd) { const c = CURRENCIES[settings.currency] || CURRENCIES.USD; return Math.round((usd * c.rate) / c.round) * c.round; }
  const num = (n) => new Intl.NumberFormat('en-US').format(Math.round(n));

  function initials(name) {
    return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function fmtTime(h, m) {
    const ap = h >= 12 ? 'PM' : 'AM';
    const hh = h % 12 === 0 ? 12 : h % 12;
    return hh + ':' + pad(m) + ' ' + ap;
  }
  function fmtDate(d) {
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }
  function relTime(ts) {
    const diff = (Date.now() - ts) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
    if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
    const d = Math.floor(diff / 86400);
    return d === 1 ? 'yesterday' : d + 'd ago';
  }
  function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

  // ---------- icons (inline SVG, stroke = currentColor) ----------
  const P = {
    logo: '<path d="M3 12h3l3-8 4 16 3-8h5"/>',
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    car: '<path d="M5 17h14M5 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm18 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0z"/><path d="M3 17v-5l2-5h14l2 5v5"/><path d="M3 12h18"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    phoneMissed: '<path d="M23 1l-6 6M17 1l6 6"/><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    whatsapp: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.4A8.4 8.4 0 1 1 21 11.5z"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    money: '<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>',
    sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    menu: '<path d="M3 12h18M3 6h18M3 18h18"/>',
    arrowLeft: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    arrowRight: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    handoff: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    trend: '<path d="M23 6l-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/>',
    refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    zap: '<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>',
    table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4"/>'
  };
  function icon(name, cls) {
    return '<svg class="icon ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || '') + '</svg>';
  }

  // ---------- theme ----------
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
  }
  function currentTheme() {
    const t = document.documentElement.getAttribute('data-theme');
    if (t) return t;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function toggleTheme() {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next); storage.set('theme', next); return next;
  }
  applyTheme(storage.get('theme', null));

  // ---------- seeded random ----------
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- seeded demo data ----------
  const MODELS = ['Corolla 2021', 'Civic 2022', 'Camry 2020', 'Hilux 2019', 'City 2023', 'Land Cruiser 2018', 'Yaris 2022', 'Sportage 2023', 'Tucson 2021', 'Swift 2020', 'Fortuner 2022', 'Elantra 2019', 'Patrol 2021', 'CR-V 2020', 'Accord 2022', 'Sunny 2021'];
  const NAMES = ['Ahmed Raza', 'Fatima Khan', 'Omar Al-Mansoori', 'Sara Ahmed', 'Bilal Hussain', 'Ayesha Siddiqui', 'Khalid Al-Harbi', 'Noor Fatima', 'Hamza Ali', 'John Matthews', 'Priya Sharma', 'Yousef Haddad', 'Zainab Malik', 'Rashid Al-Qasimi', 'Mariam Yusuf', 'Usman Tariq', 'Layla Hassan', 'David Chen', 'Imran Qureshi', 'Hessa Al-Suwaidi', 'Faisal Butt', 'Amna Riaz'];

  function buildDaily() {
    const r = rng(42);
    const today = startOfDay(new Date());
    const out = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(today); d.setDate(d.getDate() - i);
      const dow = d.getDay();
      const base = dow === 0 ? 42 : dow === 6 ? 88 : 118;
      const calls = Math.round(base + (r() - 0.5) * 34 + (29 - i) * 0.4);
      const staffRate = 0.74 + r() * 0.08;
      const staff = Math.round(calls * staffRate);
      const aiCalls = calls - staff;
      const wa = Math.round((dow === 0 ? 6 : 12) + r() * 8);
      const aiTotal = aiCalls + wa;
      const bookings = Math.round(aiTotal * (0.13 + r() * 0.05));
      const showed = Math.round(bookings * (0.78 + r() * 0.1));
      const revenue = showed * (settings.avgRepairOrder * (0.8 + r() * 0.45));
      out.push({ date: d, calls, staff, aiCalls, wa, aiTotal, bookings, showed, revenue });
    }
    return out;
  }

  const SAMPLE_CONVOS = [
    { name: 'Ahmed Raza', channel: 'whatsapp', lang: 'ur', intent: 'Service booking', outcome: 'booked', vehicle: 'Corolla 2021', service: 'periodic', mins: 35,
      summary: 'Booked 40k periodic service for tomorrow 10:00 AM. Customer asked about pick-and-drop.',
      msgs: [['c', 'Assalam o alaikum, Corolla ki 40k service karwani hai'], ['a', 'Wa alaikum assalam! 😊 Corolla 2021 ki periodic service ke liye kal subah 10:00 ya 11:30 available hai. Kaunsa time theek rahega?'], ['c', 'kal 10 baje theek hai. pick and drop hai?'], ['a', 'Ji haan, 5 km tak pick & drop free hai. Aapka naam bata dein?'], ['c', 'Ahmed Raza'], ['a', '✅ Booking confirm: Periodic service, kal 10:00 AM. Ref DP-4821. Estimate {p:periodic}. Ek din pehle reminder bhej dein ge.']] },
    { name: 'Omar Al-Mansoori', channel: 'call', lang: 'ar', intent: 'Is my car ready?', outcome: 'answered', vehicle: 'Land Cruiser 2018', mins: 80,
      summary: 'After-hours status check. Told car is ready for pickup tomorrow from 8:00 AM.',
      msgs: [['c', 'مرحبا، أبي أعرف إذا سيارتي جاهزة؟ لاندكروزر'], ['a', 'أهلاً وسهلاً! سيارتك لاندكروزر 2018 جاهزة للاستلام ✅ الصيانة اكتملت والفاتورة جاهزة. نفتح بكرة الساعة 8:00 صباحاً.'], ['c', 'تمام، شكراً'], ['a', 'العفو! نشوفك بكرة 🚗']] },
    { name: 'Sara Ahmed', channel: 'whatsapp', lang: 'en', intent: 'Price question', outcome: 'booked', vehicle: 'Civic 2022', service: 'brakes', mins: 140,
      summary: 'Asked brake pad price, converted to a booking on Saturday 9:30 AM.',
      msgs: [['c', 'Hi, how much for brake pads on a Civic 2022? It squeaks'], ['a', 'Hi Sara! Brake inspection & pads for a Civic starts at {p:brakes} and takes about 90 min. Squeaking usually means pads are worn — want me to book you in? Saturday 9:30 AM is open.'], ['c', 'Yes saturday works'], ['a', '✅ Booked: Brake inspection & pads, Sat 9:30 AM. Ref DP-4790. We\'ll send a reminder the day before.']] },
    { name: 'Bilal Hussain', channel: 'call', lang: 'ur', intent: 'Test drive', outcome: 'lead', vehicle: 'Sportage 2023', mins: 190,
      summary: 'Wants a Sportage test drive, budget discussed, trade-in Civic 2016. Hot lead → sales.',
      msgs: [['c', 'Sportage ki test drive leni hai, trade-in bhi hai Civic 2016'], ['a', 'Zaroor! Sportage 2023 ki test drive kal shaam 5:00 baje available hai. Trade-in valuation bhi usi waqt kar dein ge. Naam?'], ['c', 'Bilal'], ['a', '✅ Test drive book: kal 5:00 PM. Hamare sales consultant aapko 10 minute mein call karein ge.']] },
    { name: 'Khalid Al-Harbi', channel: 'whatsapp', lang: 'ar', intent: 'Service booking', outcome: 'booked', vehicle: 'Camry 2020', service: 'ac', mins: 260,
      summary: 'AC not cooling. Booked AC service Monday 8:30 AM.',
      msgs: [['c', 'المكيف ما يبرد في الكامري، أبي موعد'], ['a', 'ولا يهمك! صيانة المكيف وتعبئة الغاز للكامري 2020 بسعر {p:ac} وتاخذ حوالي ساعة. متاح الإثنين 8:30 صباحاً أو 11:00.'], ['c', '8:30 تمام'], ['a', '✅ تم الحجز: صيانة المكيف، الإثنين 8:30 صباحاً. رقم المرجع DP-4772.']] },
    { name: 'Priya Sharma', channel: 'call', lang: 'en', intent: 'Service booking', outcome: 'booked', vehicle: 'Swift 2020', service: 'oil', mins: 320,
      summary: 'Missed call during lunch rush → AI booked an oil change for today 4:00 PM.',
      msgs: [['c', 'Hi I need an oil change today if possible'], ['a', 'Sure! I have 4:00 PM or 4:30 PM today for an oil & filter change ({p:oil}, ~45 min). Which works?'], ['c', '4 pm'], ['a', '✅ Done — Oil change today at 4:00 PM. Ref DP-4769.']] },
    { name: 'Yousef Haddad', channel: 'whatsapp', lang: 'en', intent: 'Recall', outcome: 'booked', vehicle: 'Tucson 2021', service: 'diag', mins: 420,
      summary: 'Asked about recall notice. Confirmed VIN is affected, booked free recall work.',
      msgs: [['c', 'Got a recall letter for my Tucson, what do I do?'], ['a', 'Thanks for reaching out! Recall work is free of charge. It takes about 45 minutes. I can book you Wednesday 10:00 AM — shall I?'], ['c', 'Ok'], ['a', '✅ Booked recall inspection Wed 10:00 AM. Ref DP-4755.']] },
    { name: 'Zainab Malik', channel: 'whatsapp', lang: 'ur', intent: 'Price question', outcome: 'answered', vehicle: 'City 2023', service: 'tyres', mins: 600,
      summary: 'Asked alignment price. Gave price, customer will confirm later. Follow-up scheduled.',
      msgs: [['c', 'City ki wheel alignment kitne ki hai?'], ['a', 'Honda City ki tyre rotation & alignment {p:tyres} mein hoti hai, takreeban 1 ghanta. Booking kar doon?'], ['c', 'abhi nahi, baad mein batati hun'], ['a', 'Koi baat nahi! Main kal aapko yaad dila doon gi 😊']] },
    { name: 'John Matthews', channel: 'call', lang: 'en', intent: 'Talk to a human', outcome: 'handoff', vehicle: 'Hilux 2019', mins: 720,
      summary: 'Warranty dispute on gearbox — escalated to service manager with full transcript.',
      msgs: [['c', 'I want to talk to the service manager about my gearbox warranty claim'], ['a', 'I understand — this needs our service manager. I\'ve sent them your details and this conversation. They\'ll call you back within 15 minutes.'], ['c', 'Fine'], ['a', '📞 Escalated to Service Manager. Ticket #H-221.']] },
    { name: 'Rashid Al-Qasimi', channel: 'call', lang: 'ar', intent: 'Hours & location', outcome: 'answered', mins: 900,
      summary: 'Asked opening hours on Saturday and location pin. Sent map link.',
      msgs: [['c', 'متى تفتحون يوم السبت؟'], ['a', 'يوم السبت نفتح من 9:00 صباحاً إلى 3:00 مساءً. أرسلت لك موقعنا على الواتساب 📍']] },
    { name: 'Hamza Ali', channel: 'whatsapp', lang: 'ur', intent: 'Service booking', outcome: 'booked', vehicle: 'Yaris 2022', service: 'battery', mins: 1100,
      summary: 'Car not starting in the morning — battery test booked for today 11:00 AM.',
      msgs: [['c', 'gari start nahi ho rahi subah, betri ka masla lagta hai'], ['a', 'Ho sakta hai battery weak ho. Battery test & replacement aaj 11:00 AM available hai. Book kar doon?'], ['c', 'haan kar dein'], ['a', '✅ Booking: Battery check aaj 11:00 AM. Ref DP-4731.']] },
    { name: 'Layla Hassan', channel: 'whatsapp', lang: 'en', intent: 'Test drive', outcome: 'lead', vehicle: 'Patrol 2021', mins: 1300,
      summary: 'Interested in new Patrol, wants finance options. Lead sent to sales with budget.',
      msgs: [['c', 'Do you have the new Patrol available? Need finance'], ['a', 'Yes, we have the Patrol in stock in white and black. Finance plans are available with 20% down. Would you like a test drive this week?'], ['c', 'Thursday evening'], ['a', '✅ Test drive booked Thu 5:00 PM. A sales consultant will share finance options before then.']] },
    { name: 'Usman Tariq', channel: 'call', lang: 'ur', intent: 'Is my car ready?', outcome: 'answered', vehicle: 'Fortuner 2022', mins: 1500,
      summary: 'Status check — car in final wash, ready by 5:30 PM.',
      msgs: [['c', 'meri Fortuner tayyar hai?'], ['a', 'Aapki Fortuner final wash mein hai, 5:30 PM tak ready ho jaye gi. Ready hote hi WhatsApp kar dein ge.']] },
    { name: 'Mariam Yusuf', channel: 'whatsapp', lang: 'en', intent: 'Service booking', outcome: 'booked', vehicle: 'Accord 2022', service: 'wash', mins: 1750,
      summary: 'Booked ceramic wash Sunday… Sunday closed → moved to Monday 1:00 PM.',
      msgs: [['c', 'Can I book a ceramic wash on Sunday?'], ['a', 'We\'re closed on Sundays, sorry! Monday 1:00 PM or 2:30 PM is open for detailing & ceramic wash ({p:wash}). Which one?'], ['c', 'Monday 1'], ['a', '✅ Booked: Detailing & ceramic wash Mon 1:00 PM. Ref DP-4718.']] }
  ];

  function buildConversations() {
    const now = Date.now();
    const seeded = SAMPLE_CONVOS.map((c, i) => ({
      id: 'c' + (i + 1),
      name: c.name,
      phone: '+' + (900000000 + i * 7919).toString().replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3'),
      channel: c.channel, lang: c.lang, intent: c.intent, outcome: c.outcome, vehicle: c.vehicle || '',
      summary: c.summary,
      ts: now - c.mins * 60 * 1000,
      afterHours: i % 3 !== 2,
      messages: c.msgs.map((m, j) => ({ from: m[0] === 'c' ? 'customer' : 'agent', text: m[1].replace(/\{p:(\w+)\}/g, (_, id) => money(serviceById(id).price)), ts: now - c.mins * 60 * 1000 + j * 40000 }))
    }));
    const demo = storage.get('demoConvos', []);
    return demo.concat(seeded).sort((a, b) => b.ts - a.ts);
  }

  function buildAppointments() {
    const r = rng(7);
    const today = startOfDay(new Date());
    const statuses = ['booked', 'booked', 'confirmed', 'confirmed', 'in_service', 'ready'];
    const list = [];
    for (let i = 0; i < 16; i++) {
      const svc = settings.services[Math.floor(r() * settings.services.length)];
      const dayOff = i < 6 ? 0 : 1 + Math.floor(r() * 5);
      const d = new Date(today); d.setDate(d.getDate() + dayOff);
      const hour = 8 + Math.floor(r() * 8); const min = r() > 0.5 ? 30 : 0;
      d.setHours(hour, min);
      const st = dayOff === 0 ? statuses[2 + Math.floor(r() * 4)] : statuses[Math.floor(r() * 4)];
      list.push({
        id: 'a' + (i + 1), ref: 'DP-' + (4700 + i * 7), name: NAMES[(i * 5) % NAMES.length], vehicle: MODELS[(i * 3) % MODELS.length],
        serviceId: svc.id, start: d.getTime(), status: st, source: r() > 0.35 ? 'AI agent' : 'Staff', channel: r() > 0.5 ? 'whatsapp' : 'call'
      });
    }
    const demo = storage.get('demoAppts', []);
    const overrides = storage.get('apptStatus', {});
    return demo.concat(list).map((a) => (overrides[a.id] ? Object.assign({}, a, { status: overrides[a.id] }) : a)).sort((a, b) => a.start - b.start);
  }

  function buildLeads() {
    const r = rng(99);
    const stages = ['new', 'contacted', 'test_drive', 'negotiation', 'won', 'lost'];
    const sources = ['WhatsApp', 'Website', 'Phone', 'Facebook', 'Showroom'];
    const now = Date.now();
    const list = [];
    for (let i = 0; i < 14; i++) {
      const model = MODELS[(i * 7 + 2) % MODELS.length].replace(/\s\d{4}$/, '') + ' ' + (2025 + (i % 2));
      list.push({
        id: 'l' + (i + 1), name: NAMES[(i * 3 + 1) % NAMES.length], model,
        source: sources[Math.floor(r() * sources.length)], stage: stages[Math.min(5, Math.floor(r() * 6))],
        responseSec: 8 + Math.floor(r() * 50), budget: Math.round((18000 + r() * 60000) / 500) * 500,
        tradeIn: r() > 0.55, ts: now - Math.floor(r() * 9 * 86400000), score: 40 + Math.floor(r() * 58)
      });
    }
    const demo = storage.get('demoLeads', []);
    const overrides = storage.get('leadStage', {});
    return demo.concat(list).map((l) => (overrides[l.id] ? Object.assign({}, l, { stage: overrides[l.id] }) : l)).sort((a, b) => b.ts - a.ts);
  }

  function serviceById(id) {
    if (id === 'recall') return { id, name: 'Recall inspection', price: 0, minutes: 45 };
    return settings.services.find((s) => s.id === id) || { id, name: 'Service', price: 0, minutes: 60 };
  }

  // ---------- records created by the AI agent (demo) ----------
  function addAppointment(appt) {
    const list = storage.get('demoAppts', []);
    list.unshift(appt); storage.set('demoAppts', list.slice(0, 50));
  }
  function addLead(lead) {
    const list = storage.get('demoLeads', []);
    list.unshift(lead); storage.set('demoLeads', list.slice(0, 50));
  }
  function saveConversation(convo) {
    const list = storage.get('demoConvos', []);
    const i = list.findIndex((c) => c.id === convo.id);
    if (i >= 0) list[i] = convo; else list.unshift(convo);
    storage.set('demoConvos', list.slice(0, 30));
  }
  function setApptStatus(id, status) {
    const demo = storage.get('demoAppts', []);
    const d = demo.find((a) => a.id === id);
    if (d) { d.status = status; storage.set('demoAppts', demo); return; }
    const o = storage.get('apptStatus', {}); o[id] = status; storage.set('apptStatus', o);
  }
  function setLeadStage(id, stage) {
    const demo = storage.get('demoLeads', []);
    const d = demo.find((l) => l.id === id);
    if (d) { d.stage = stage; storage.set('demoLeads', demo); return; }
    const o = storage.get('leadStage', {}); o[id] = stage; storage.set('leadStage', o);
  }
  function resetDemo() {
    ['demoAppts', 'demoLeads', 'demoConvos', 'apptStatus', 'leadStage'].forEach((k) => storage.remove(k));
  }

  window.DP = {
    storage, CURRENCIES, DAYS, DAY_LABEL, DEFAULT_SETTINGS, MODELS, NAMES,
    get settings() { return settings; },
    saveSettings(next) { settings = next; storage.set('settings', next); },
    _useSettings(next) { settings = next; },
    resetSettings() { storage.remove('settings'); settings = loadSettings(); },
    money, toUSD, fromUSD, num, initials, esc, pad, fmtTime, fmtDate, relTime, startOfDay,
    icon, applyTheme, currentTheme, toggleTheme, rng,
    buildDaily, buildConversations, buildAppointments, buildLeads, serviceById,
    addAppointment, addLead, saveConversation, setApptStatus, setLeadStage, resetDemo
  };
})();
