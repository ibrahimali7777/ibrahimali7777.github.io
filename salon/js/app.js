/* NextChair — live salon queue (runs fully in the browser) */
(function () {
  'use strict';

  var KEY = 'nextchair:v1';
  var ME_KEY = 'nextchair:me';
  var THEME_KEY = 'nextchair:theme';
  var MIN = 60000;
  var GRACE = 5 * MIN; // time a called customer has to reach the chair

  /* ---------------- Icons ---------------- */
  var P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/>',
    join: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7"/><path d="M18 15v6M15 18h6"/>',
    ticket: '<path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 5v12" stroke-dasharray="2 2.5"/>',
    desk: '<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M8 20h8M12 16v4"/>',
    tv: '<rect x="2.5" y="4" width="19" height="13" rx="2.5"/><path d="M8 21h8"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    drop: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/><path d="M12 20a6 6 0 0 0 6-6" opacity=".45"/>',
    moon: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2 .7 3.5 2.7 3.5 5.7"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    up: '<path d="m6 14 6-6 6 6"/>',
    down: '<path d="m6 10 6 6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    play: '<path d="M7 5.5v13l11-6.5z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    coffee: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3v3M12 3v3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    walk: '<circle cx="13" cy="4.5" r="2"/><path d="m9 21 2.5-6 2.5 2v4M7 12l2-4 4-1 3 4 3 1M11.5 15 13 9"/>',
    chair: '<path d="M7 3h10v8H7z"/><path d="M5 11h14v3H5zM8 14v7M16 14v7"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    reset: '<path d="M4 4v6h6"/><path d="M5.5 15a7.5 7.5 0 1 0 1.3-8.3L4 10"/>',
    frown: '<circle cx="12" cy="12" r="9"/><path d="M8.5 16c1-1.2 2.2-1.8 3.5-1.8s2.5.6 3.5 1.8M9 9.5h.01M15 9.5h.01"/>'
  };
  var WA_PATH = '<path fill="currentColor" stroke="none" d="M12 2.2A9.8 9.8 0 0 0 3.6 17l-1.3 4.8 4.9-1.3A9.8 9.8 0 1 0 12 2.2zm0 17.9a8.1 8.1 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8.1 8.1 0 1 1 12 20.1zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.2z"/>';
  function ic(name) {
    if (name === 'wa') return '<svg viewBox="0 0 24 24" aria-hidden="true">' + WA_PATH + '</svg>';
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || '') + '</svg>';
  }

  /* ---------------- Helpers ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function fmtTime(ts) { return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function fmtMins(ms) {
    var m = Math.max(0, Math.round(ms / MIN));
    if (m < 1) return 'now';
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60), r = m % 60;
    return h + ' h' + (r ? ' ' + r + ' min' : '');
  }
  function clock(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function ordinal(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function initials(name) { return String(name || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase(); }
  function hue(str) { var h = 0; str = String(str || ''); for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360; return h; }
  function avatar(name, cls) { return '<span class="avatar ' + (cls || '') + '" style="--h:' + hue(name) + '">' + esc(initials(name)) + '</span>'; }
  function firstName(n) { return String(n || '').trim().split(/\s+/)[0]; }
  function tno(t) { return '#' + String(t.num).padStart(3, '0'); }
  function money(n) { return 'Rs ' + Number(n).toLocaleString('en-US'); }
  function digits(s) { return String(s || '').replace(/\D/g, ''); }

  /* ---------------- State ---------------- */
  function seed() {
    var now = Date.now();
    var s = {
      v: 1, day: today(), counter: 0, open: true,
      salon: { name: 'Fade & Co. Salon', city: 'Gulberg, Lahore' },
      services: [
        { id: 's1', name: 'Haircut', mins: 25, price: 800 },
        { id: 's2', name: 'Beard trim', mins: 15, price: 400 },
        { id: 's3', name: 'Hair + beard', mins: 40, price: 1100 },
        { id: 's4', name: 'Kids cut', mins: 20, price: 600 },
        { id: 's5', name: 'Hair colour', mins: 60, price: 2500 },
        { id: 's6', name: 'Facial', mins: 30, price: 1500 }
      ],
      chairs: [
        { id: 'c1', name: 'Chair 1', stylist: 'Ayaan', onBreak: false, current: null },
        { id: 'c2', name: 'Chair 2', stylist: 'Sara', onBreak: false, current: null },
        { id: 'c3', name: 'Chair 3', stylist: 'Omar', onBreak: false, current: null }
      ],
      tickets: [],
      served: 0
    };
    function add(name, svc, phone, extra) {
      s.counter++;
      var t = { id: uid(), num: s.counter, name: name, phone: phone, svc: svc, pref: null, status: 'waiting', joinedAt: now - (40 - s.counter * 4) * MIN, order: s.counter, notifyAt: 2, startAhead: 3, onWay: false, nNear: false, nTurn: false, source: 'online' };
      for (var k in extra) t[k] = extra[k];
      s.tickets.push(t);
      return t;
    }
    // A few finished earlier today
    for (var i = 0; i < 6; i++) { var d = add(['Ali', 'Hamza', 'Zain', 'Usman', 'Bilal', 'Faisal'][i], 's1', '', { status: 'done', doneAt: now - (90 - i * 10) * MIN, source: 'walk-in' }); d.startedAt = d.doneAt - 25 * MIN; }
    s.served = 6;
    var a = add('Hassan Raza', 's3', '923000000101', { status: 'serving', chair: 'c1', calledAt: now - 24 * MIN, startedAt: now - 22 * MIN, nTurn: true, nNear: true });
    var b = add('Ahmed Khan', 's1', '923000000102', { status: 'serving', chair: 'c2', calledAt: now - 11 * MIN, startedAt: now - 9 * MIN, nTurn: true, nNear: true });
    var c = add('Imran Ali', 's2', '923000000103', { status: 'called', chair: 'c3', calledAt: now - 1 * MIN, nNear: true });
    s.chairs[0].current = a.id; s.chairs[1].current = b.id; s.chairs[2].current = c.id;
    add('Danish Malik', 's1', '923000000104', { onWay: true, nNear: true });
    add('Kamran Shah', 's4', '923000000105', { pref: 'c2' });
    add('Rizwan Ahmed', 's1', '923000000106', {});
    add('Yasir Iqbal', 's5', '', { source: 'walk-in', notifyAt: 0 });
    add('Saad Hussain', 's1', '923000000107', {});
    return s;
  }

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.v === 1) { if (s.day !== today()) return seed(); return s; }
    } catch (e) {}
    return seed();
  }
  var S = load();
  persist(false);

  function persist(broadcast) {
    advance();
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  }
  function commit() { persist(true); render(); }

  window.addEventListener('storage', function (e) {
    if (e.key === KEY) { S = load(); render(); }
    if (e.key === ME_KEY) render();
  });

  function svcOf(t) { return S.services.find(function (x) { return x.id === t.svc; }) || { name: 'Service', mins: 25, price: 0 }; }
  function tk(id) { return S.tickets.find(function (t) { return t.id === id; }); }
  function chair(id) { return S.chairs.find(function (c) { return c.id === id; }); }
  function chairLabel(c) { return c ? c.name + ' · ' + c.stylist : 'Any chair'; }
  function waitingList() { return S.tickets.filter(function (t) { return t.status === 'waiting'; }).sort(function (a, b) { return a.order - b.order; }); }
  function myId() { try { return localStorage.getItem(ME_KEY); } catch (e) { return null; } }
  function myTicket() { var id = myId(); var t = id && tk(id); return t && ['waiting', 'called', 'serving'].indexOf(t.status) >= 0 ? t : null; }

  /* Fill every free chair with the next suitable customer. */
  function advance() {
    var now = Date.now();
    S.chairs.forEach(function (c) {
      if (c.current) {
        var cur = tk(c.current);
        if (!cur || ['called', 'serving'].indexOf(cur.status) < 0) c.current = null;
      }
      if (c.onBreak || c.current) return;
      var next = waitingList().find(function (t) { return !t.pref || t.pref === c.id || !chair(t.pref); });
      if (next) { next.status = 'called'; next.chair = c.id; next.calledAt = now; c.current = next.id; }
    });
  }

  /* Estimate when each waiting customer will sit down. */
  function compute() {
    var now = Date.now();
    var lanes = S.chairs.map(function (c) {
      var free = now, t = c.current && tk(c.current);
      if (t) {
        var m = svcOf(t).mins * MIN;
        if (t.status === 'serving') free = Math.max(now + MIN, t.startedAt + m);
        else free = Math.max(now, t.calledAt + 2 * MIN) + m;
      }
      if (c.onBreak) free = Math.max(free, now + 10 * MIN);
      return { id: c.id, free: free, onBreak: c.onBreak };
    });
    var open = lanes.filter(function (l) { return !l.onBreak; });
    var pool = open.length ? open : lanes;
    var info = {};
    var list = waitingList();
    var nextFree = pool.length ? Math.min.apply(null, pool.map(function (l) { return l.free; })) : now;
    list.forEach(function (t, i) {
      var cand = pool.filter(function (l) { return !t.pref || l.id === t.pref; });
      if (!cand.length) cand = pool;
      if (!cand.length) { info[t.id] = { ahead: i, eta: null }; return; }
      var l = cand.reduce(function (a, b) { return b.free < a.free ? b : a; });
      info[t.id] = { ahead: i, eta: l.free, chair: l.id };
      l.free += svcOf(t).mins * MIN;
    });
    return { list: list, info: info, nextFree: nextFree };
  }

  function estimateFor(svcId, pref) {
    var q = compute();
    var lanes = S.chairs.filter(function (c) { return !c.onBreak; }).map(function (c) { return c.id; });
    // recompute per-lane free time after the current queue
    var now = Date.now(), free = {};
    S.chairs.forEach(function (c) {
      var f = now, t = c.current && tk(c.current);
      if (t) { var m = svcOf(t).mins * MIN; f = t.status === 'serving' ? Math.max(now + MIN, t.startedAt + m) : Math.max(now, t.calledAt + 2 * MIN) + m; }
      free[c.id] = f;
    });
    q.list.forEach(function (t) { var i = q.info[t.id]; if (i && i.chair) free[i.chair] = Math.max(free[i.chair], i.eta + svcOf(t).mins * MIN); });
    var cand = pref ? [pref] : lanes;
    if (!cand.length) cand = S.chairs.map(function (c) { return c.id; });
    var eta = Math.min.apply(null, cand.map(function (id) { return free[id] || now; }));
    return { ahead: q.list.length, eta: eta };
  }

  /* ---------------- WhatsApp ---------------- */
  function joinUrl() { return location.origin + location.pathname + '#/join'; }
  function ticketUrl(t) { return location.origin + location.pathname + '#/t/' + t.id; }
  function waLink(t, kind) {
    var name = firstName(t.name), msg;
    if (kind === 'turn') {
      var c = chair(t.chair);
      msg = 'Hi ' + name + ', it\'s your turn at ' + S.salon.name + '! Please come to ' + (c ? c.name + ' (' + c.stylist + ')' : 'the front desk') + '. Ticket ' + tno(t) + '.';
    } else {
      var q = compute(), i = q.info[t.id] || { ahead: 0 };
      msg = 'Hi ' + name + ', this is ' + S.salon.name + '. You\'re almost up: ' + (i.ahead === 0 ? 'you\'re next in line' : i.ahead + ' ' + (i.ahead === 1 ? 'person' : 'people') + ' ahead of you') + (i.eta ? ', around ' + fmtTime(i.eta) : '') + '. Please start heading over. Ticket ' + tno(t) + '. Live status: ' + ticketUrl(t);
    }
    return 'https://wa.me/' + digits(t.phone) + '?text=' + encodeURIComponent(msg);
  }
  function dueAlerts() {
    var q = compute(), out = [];
    S.tickets.forEach(function (t) {
      if (!digits(t.phone)) return;
      if (t.status === 'called' && !t.nTurn) out.push({ t: t, kind: 'turn' });
      else if (t.status === 'waiting' && !t.nNear && t.notifyAt > 0 && q.info[t.id] && q.info[t.id].ahead < t.notifyAt) out.push({ t: t, kind: 'near', ahead: q.info[t.id].ahead });
    });
    return out;
  }

  /* ---------------- Theme ---------------- */
  var THEMES = [['light', 'sun', 'Light'], ['grey', 'drop', 'Grey'], ['dark', 'moon', 'Dark']];
  function currentTheme() {
    var t = document.documentElement.dataset.theme;
    if (t) return t;
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function paintThemeBtn() {
    var cur = currentTheme();
    $('#themeSeg').innerHTML = THEMES.map(function (th) {
      return '<button type="button" data-theme-set="' + th[0] + '" aria-pressed="' + (cur === th[0]) + '" aria-label="' + th[2] + ' theme" title="' + th[2] + '">' + ic(th[1]) + '</button>';
    }).join('');
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--theme').trim() || '#8aabbd');
  }
  $('#themeSeg').addEventListener('click', function (e) {
    var b = e.target.closest('[data-theme-set]'); if (!b) return;
    document.documentElement.dataset.theme = b.dataset.themeSet;
    try { localStorage.setItem(THEME_KEY, b.dataset.themeSet); } catch (err) {}
    paintThemeBtn();
  });

  /* ---------------- Toasts & sheet ---------------- */
  function toast(title, body, kind, icon) {
    var el = document.createElement('div');
    el.className = 'toast glass ' + (kind || '');
    el.innerHTML = '<span class="ic">' + ic(icon || 'check') + '</span><div><b>' + esc(title) + '</b>' + (body ? '<span>' + esc(body) + '</span>' : '') + '</div>';
    $('#toasts').appendChild(el);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 320); }, 3800);
  }
  var lastFocus = null;
  function openSheet(html, onMount) {
    lastFocus = document.activeElement;
    $('#sheet').innerHTML = html;
    $('#sheetWrap').hidden = false;
    if (onMount) onMount($('#sheet'));
    var f = $('#sheet input, #sheet select, #sheet button:not([data-close])');
    if (f) f.focus();
  }
  function closeSheet() { $('#sheetWrap').hidden = true; $('#sheet').innerHTML = ''; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  $('#sheetWrap').addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#sheetWrap').hidden) closeSheet(); });
  function sheetHead(title, icon) { return '<div class="sheet-head">' + (icon ? '<span class="logo">' + ic(icon) + '</span>' : '') + '<h2>' + esc(title) + '</h2><button class="icon-btn" type="button" data-close aria-label="Close">' + ic('x') + '</button></div>'; }

  /* ---------------- Router ---------------- */
  var route = { name: '', arg: null };
  function parse() {
    var h = (location.hash || '#/').replace(/^#\/?/, '');
    var parts = h.split('/');
    var name = parts[0] || 'home';
    if (['home', 'join', 't', 'desk', 'tv'].indexOf(name) < 0) name = 'home';
    return { name: name, arg: parts[1] || null };
  }
  window.addEventListener('hashchange', function () { render(true); window.scrollTo(0, 0); });

  function navTabs() {
    var mine = myTicket();
    var items = [
      ['home', '#/', 'home', 'Home'],
      mine ? ['t', '#/t/' + mine.id, 'ticket', 'My ticket'] : ['join', '#/join', 'join', 'Join'],
      ['desk', '#/desk', 'desk', 'Desk'],
      ['tv', '#/tv', 'tv', 'Display']
    ];
    var cur = route.name;
    $('#tabs').innerHTML = items.map(function (it) {
      var active = cur === it[0] || (cur === 'join' && it[0] === 't') || (cur === 't' && it[0] === 'join');
      return '<a class="tab" href="' + it[1] + '"' + (active ? ' aria-current="page"' : '') + '>' + ic(it[2]) + '<span>' + it[3] + '</span>' + (it[0] === 't' ? '<i class="dot" aria-hidden="true"></i>' : '') + '</a>';
    }).join('');
  }

  var views = {};
  var mounted = '';
  function render(full) {
    var r = parse();
    var changed = r.name !== route.name || r.arg !== route.arg;
    route = r;
    document.body.classList.toggle('tv', r.name === 'tv');
    navTabs();
    var v = views[r.name];
    if (!changed && !full && v.live && mounted === r.name) { v.live(); return; }
    var main = $('#view');
    main.innerHTML = '<div class="view-enter">' + v.html(r.arg) + '</div>';
    mounted = r.name;
    if (changed) {
      document.title = (v.title ? v.title(r.arg) + ' · ' : '') + 'NextChair';
    }
    if (v.mount) v.mount(main, r.arg);
    tick();
  }

  /* ---------------- Home ---------------- */
  function liveCard() {
    var q = compute();
    var serving = S.chairs.map(function (c) { return { c: c, t: c.current && tk(c.current) }; });
    var wait = q.list.length ? q.nextFree - Date.now() : 0;
    var waitAll = estimateFor(null, null).eta - Date.now();
    return '<div class="lc-head"><div><span class="eyebrow">' + esc(S.salon.city) + '</span><br><b>' + esc(S.salon.name) + '</b></div>' +
      (S.open ? '<span class="pill ok live">Live</span>' : '<span class="pill warn">Paused</span>') + '</div>' +
      '<div class="stat-row">' +
      '<div class="stat"><div class="k">In line</div><div class="v">' + q.list.length + '</div></div>' +
      '<div class="stat"><div class="k">Wait if you join</div><div class="v">' + Math.max(0, Math.round(waitAll / MIN)) + '<small> min</small></div></div>' +
      '<div class="stat"><div class="k">Served today</div><div class="v">' + S.served + '</div></div>' +
      '</div><div class="mini-chairs">' + serving.map(function (x) {
        var t = x.t, pct = 0, line;
        if (x.c.onBreak) line = 'On a break';
        else if (!t) line = 'Free now';
        else if (t.status === 'called') line = tno(t) + ' ' + esc(firstName(t.name)) + ' is on the way';
        else { line = tno(t) + ' ' + esc(firstName(t.name)) + ' · ' + esc(svcOf(t).name); pct = Math.min(100, (Date.now() - t.startedAt) / (svcOf(t).mins * MIN) * 100); }
        return '<div class="mini-chair">' + avatar(x.c.stylist) + '<div class="who"><b>' + esc(x.c.stylist) + ' <span class="faint" style="font-weight:500">· ' + esc(x.c.name) + '</span></b><span>' + line + '</span>' +
          (t && t.status === 'serving' ? '<div class="bar" style="margin-top:7px"><i data-prog="' + t.startedAt + '" data-dur="' + svcOf(t).mins * MIN + '" style="width:' + pct + '%"></i></div>' : '') +
          '</div></div>';
      }).join('') + '</div>';
  }
  views.home = {
    html: function () {
      var mine = myTicket();
      return '<section class="hero">' +
        '<div><span class="pill accent">' + ic('sparkle') + ' Live queue for salons &amp; barbers</span>' +
        '<h1 style="margin-top:18px">Wait at home.<br><span class="grad">Not in the chair line.</span></h1>' +
        '<p class="lead">Customers join the queue from their phone, watch it move in real time, and get a WhatsApp message when their turn is close. They walk in and go straight to the chair.</p>' +
        '<div class="cta">' + (mine
          ? '<a class="btn primary lg" href="#/t/' + mine.id + '">' + ic('ticket') + ' View my ticket ' + esc(tno(mine)) + '</a>'
          : '<a class="btn primary lg" href="#/join">' + ic('join') + ' Join the queue</a>') +
        '<a class="btn lg" href="#/desk">' + ic('desk') + ' Salon desk</a></div>' +
        '<div class="hero-note">' + ic('phone') + ' No app to install. Works on any phone.</div></div>' +
        '<div class="live-card glass" id="liveCard">' + liveCard() + '</div>' +
        '</section>' +
        '<h2 class="section-title">How it works</h2>' +
        '<div class="steps">' +
        step(1, 'join', 'Join from anywhere', 'Scan the QR at the door or open the link. Pick a service and a stylist, leave a WhatsApp number.') +
        step(2, 'clock', 'Watch the line move', 'A live ticket shows your place and a time estimate that updates as each haircut finishes.') +
        step(3, 'wa', 'Get a WhatsApp ping', 'When you\'re a couple of people away, the salon sends a message so you can leave home on time.', 'wa') +
        step(4, 'chair', 'Straight to the chair', 'When a chair frees up, the queue moves on by itself and tells you which chair is yours.') +
        '</div>' +
        '<div class="compare">' +
        '<div class="card glass bad"><h3>' + ic('frown') + ' The old way</h3><ul>' +
        li('x', 'Every seat taken, a line out the door') + li('x', 'Token numbers with no idea when yours comes up') + li('x', 'Customers get bored and walk away') + '</ul></div>' +
        '<div class="card glass good"><h3>' + ic('sparkle') + ' With NextChair</h3><ul>' +
        li('check', 'Customers wait at home, the shop stays calm') + li('check', 'A live position and time estimate for everyone') + li('check', 'Chairs never sit empty: the queue moves on its own') + '</ul></div>' +
        '</div>' +
        '<div class="demo-note glass">' + '<span class="logo">' + ic('sparkle') + '</span><p><b style="color:var(--text)">Try it with two tabs.</b> Open the <a href="#/desk">Salon desk</a> in one tab and <a href="#/join">join the queue</a> in another. Press <b style="color:var(--text)">Done</b> on a chair and watch your ticket move. This demo keeps its data in your browser.</p>' +
        '<a class="btn sm" href="#/tv">' + ic('tv') + ' Open the shop display</a></div>';
    },
    live: function () { var el = $('#liveCard'); if (el) el.innerHTML = liveCard(); }
  };
  function step(n, icon, title, body, cls) { return '<div class="step glass"><span class="n">0' + n + '</span><div class="ic ' + (cls || '') + '">' + ic(icon) + '</div><h3>' + esc(title) + '</h3><p>' + esc(body) + '</p></div>'; }
  function li(icon, text) { return '<li>' + ic(icon) + '<span>' + esc(text) + '</span></li>'; }

  /* ---------------- Join ---------------- */
  var J = { svc: 's1', pref: null, name: '', cc: '+92', phone: '', notifyAt: 2 };
  views.join = {
    title: function () { return 'Join the queue'; },
    html: function () {
      var mine = myTicket();
      if (mine) { setTimeout(function () { location.replace('#/t/' + mine.id); }, 0); return ''; }
      if (!S.services.find(function (s) { return s.id === J.svc; })) J.svc = S.services[0] && S.services[0].id;
      var head = '<div class="page-head"><div><span class="eyebrow">' + esc(S.salon.name) + '</span><h1>Join the queue</h1><p>Takes 20 seconds. We\'ll message you on WhatsApp when it\'s nearly your turn.</p></div></div>';
      if (!S.open) {
        return head + '<div class="closed glass card" style="max-width:520px;margin:0 auto"><div class="callout warn" style="justify-content:center"><span class="ic">' + ic('pause') + '</span><div><b>The online queue is paused</b><span>The salon isn\'t taking new online bookings right now. Please check back soon.</span></div></div></div>';
      }
      return head + '<form class="join-grid" id="joinForm" novalidate>' +
        '<div class="card glass">' +
        '<div class="form-sec"><span class="label">What are you in for?</span><div class="svc-grid">' + S.services.map(function (s) {
          return '<button type="button" class="choice" data-svc="' + s.id + '" aria-pressed="' + (J.svc === s.id) + '"><span class="price">' + money(s.price) + '</span><b>' + esc(s.name) + '</b><span>' + s.mins + ' min</span></button>';
        }).join('') + '</div></div>' +
        '<div class="form-sec"><span class="label">Stylist <span class="faint">· optional</span></span><div class="stylists">' +
        '<button type="button" class="stylist" data-pref="" aria-pressed="' + (!J.pref) + '"><span class="avatar" style="--h:200">' + ic('sparkle').replace('<svg', '<svg width="16" height="16"') + '</span><span>First available<small>Shortest wait</small></span></button>' +
        S.chairs.map(function (c) { return '<button type="button" class="stylist" data-pref="' + c.id + '" aria-pressed="' + (J.pref === c.id) + '">' + avatar(c.stylist) + '<span>' + esc(c.stylist) + '<small>' + esc(c.name) + (c.onBreak ? ' · on break' : '') + '</small></span></button>'; }).join('') +
        '</div></div>' +
        '<div class="form-sec two">' +
        '<label class="field"><span>Your name</span><input class="input" id="jName" autocomplete="given-name" placeholder="e.g. Ali Raza" value="' + esc(J.name) + '" maxlength="40"></label>' +
        '<div class="field"><span>WhatsApp number</span><div class="phone"><input class="input cc" id="jCc" inputmode="tel" value="' + esc(J.cc) + '" aria-label="Country code" maxlength="5"><input class="input" id="jPhone" inputmode="tel" autocomplete="tel-national" placeholder="300 1234567" value="' + esc(J.phone) + '" aria-label="Phone number"></div></div>' +
        '</div><p class="err" id="jErr" hidden></p>' +
        '<div class="form-sec"><span class="label">Message me when</span><div class="seg" id="jNotify">' +
        [[3, '3 people ahead'], [2, '2 ahead'], [1, 'I\'m next']].map(function (o) { return '<button type="button" data-n="' + o[0] + '" aria-pressed="' + (J.notifyAt === o[0]) + '">' + o[1] + '</button>'; }).join('') +
        '</div><p class="hint">Live too far away? Pick 3 so you have time to travel.</p></div>' +
        '</div>' +
        '<aside class="summary glass" id="joinSummary"></aside>' +
        '</form>';
    },
    mount: function (root) {
      var f = $('#joinForm', root);
      if (!f) return;
      paintSummary();
      f.addEventListener('click', function (e) {
        var b = e.target.closest('[data-svc]'); if (b) { J.svc = b.dataset.svc; $$('[data-svc]', f).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); paintSummary(); return; }
        b = e.target.closest('[data-pref]'); if (b) { J.pref = b.dataset.pref || null; $$('[data-pref]', f).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); paintSummary(); return; }
        b = e.target.closest('[data-n]'); if (b) { J.notifyAt = +b.dataset.n; $$('[data-n]', f).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); return; }
      });
      f.addEventListener('input', function (e) {
        if (e.target.id === 'jName') J.name = e.target.value;
        if (e.target.id === 'jPhone') J.phone = e.target.value;
        if (e.target.id === 'jCc') J.cc = e.target.value;
        e.target.classList.remove('invalid'); $('#jErr').hidden = true;
      });
      f.addEventListener('submit', function (e) { e.preventDefault(); submitJoin(); });
    },
    live: function () { if (!$('#joinForm')) { render(true); return; } paintSummary(); }
  };
  function paintSummary() {
    var el = $('#joinSummary'); if (!el) return;
    var s = S.services.find(function (x) { return x.id === J.svc; }) || S.services[0];
    var est = estimateFor(J.svc, J.pref);
    var mins = Math.max(0, Math.round((est.eta - Date.now()) / MIN));
    var c = J.pref && chair(J.pref);
    el.innerHTML = '<div><span class="eyebrow">If you join now</span><div class="big" style="margin-top:8px"><b>' + (mins < 1 ? 'Now' : mins) + '</b>' + (mins < 1 ? '' : '<span class="muted">min wait</span>') + '</div>' +
      '<p class="muted" style="margin:6px 0 0">Your turn around <b style="color:var(--text)">' + fmtTime(est.eta) + '</b></p></div>' +
      '<div class="divider"></div><div class="kv">' +
      '<div><span class="k">Place in line</span><span class="v">' + ordinal(est.ahead + 1) + '</span></div>' +
      '<div><span class="k">Service</span><span class="v">' + esc(s ? s.name : '') + ' · ' + (s ? s.mins : 0) + ' min</span></div>' +
      '<div><span class="k">Stylist</span><span class="v">' + (c ? esc(c.stylist) : 'First available') + '</span></div>' +
      '<div><span class="k">Price</span><span class="v">' + money(s ? s.price : 0) + '</span></div>' +
      '</div><button class="btn primary lg block" type="submit">' + ic('ticket') + ' Get my place in line</button>' +
      '<p class="hint" style="text-align:center;margin:0">Pay at the salon. Leave the queue anytime.</p>';
  }
  function submitJoin() {
    var name = J.name.trim(), ph = digits(J.phone), cc = digits(J.cc);
    var err = '';
    if (name.length < 2) { err = 'Please enter your name.'; $('#jName').classList.add('invalid'); $('#jName').focus(); }
    else if (ph.length < 7) { err = 'Please enter a WhatsApp number so we can message you.'; $('#jPhone').classList.add('invalid'); $('#jPhone').focus(); }
    if (err) { var e = $('#jErr'); e.textContent = err; e.hidden = false; return; }
    if (ph[0] === '0') ph = ph.slice(1);
    var est = estimateFor(J.svc, J.pref);
    S.counter++;
    var maxOrder = S.tickets.reduce(function (m, t) { return Math.max(m, t.order || 0); }, 0);
    var t = { id: uid(), num: S.counter, name: name, phone: cc + ph, svc: J.svc, pref: J.pref, status: 'waiting', joinedAt: Date.now(), order: maxOrder + 1, notifyAt: J.notifyAt, startAhead: est.ahead, onWay: false, nNear: false, nTurn: false, source: 'online' };
    S.tickets.push(t);
    try { localStorage.setItem(ME_KEY, t.id); } catch (e2) {}
    J.name = ''; J.phone = '';
    persist(true);
    location.hash = '#/t/' + t.id;
    toast('You\'re in line!', 'Ticket ' + tno(t) + '. Keep this page open or come back anytime.', 'ok', 'check');
  }

  /* ---------------- Ticket ---------------- */
  var lastPhase = {};
  function phaseOf(t, q) {
    if (t.status === 'called') return 'turn';
    if (t.status === 'serving') return 'serving';
    if (t.status === 'waiting') { var i = q.info[t.id]; if (i && i.ahead < Math.max(1, t.notifyAt)) return 'near'; return 'waiting'; }
    return t.status;
  }
  views.t = {
    title: function () { return 'Your ticket'; },
    html: function (id) {
      var t = tk(id);
      if (!t) return '<div class="ticket-wrap"><div class="card glass empty">' + ic('ticket') + '<h2 style="font-size:20px;margin-bottom:6px">Ticket not found</h2><p>It may be from an earlier day. You can join the queue again.</p><a class="btn primary" href="#/join">Join the queue</a></div></div>';
      var q = compute(), info = q.info[t.id] || {}, svc = svcOf(t), c = chair(t.chair) || chair(t.pref);
      var now = Date.now(), ring, title, sub, cls = '';
      var R = 92, C = 2 * Math.PI * R, frac;
      if (t.status === 'waiting') {
        var ahead = info.ahead || 0;
        frac = Math.max(.06, 1 - ahead / Math.max(1, (t.startAhead || ahead) + 1));
        ring = '<span>You are</span><b>' + (ahead + 1) + '<small>' + ordinal(ahead + 1).replace(/^\d+/, '') + '</small></b><span>in line</span>';
        title = ahead === 0 ? 'You\'re next!' : ahead === 1 ? 'Just 1 person ahead' : ahead + ' people ahead of you';
        sub = ahead < Math.max(1, t.notifyAt) ? 'Time to head over. Your chair should be free around ' + fmtTime(info.eta || now) + '.' : 'Relax at home. We\'ll message you on WhatsApp when you\'re ' + (t.notifyAt === 1 ? 'next' : t.notifyAt + ' people away') + '.';
      } else if (t.status === 'called') {
        frac = 1; cls = 'called';
        ring = '<b style="font-size:40px">' + ic('chair').replace('<svg', '<svg width="56" height="56" style="color:var(--ok)"') + '</b><span>Your turn</span>';
        title = 'It\'s your turn!'; sub = 'Please go to ' + (c ? '<b>' + esc(c.name) + '</b>, ' + esc(c.stylist) + ' is ready for you.' : 'the front desk.');
      } else if (t.status === 'serving') {
        frac = 1; cls = 'called';
        ring = '<b style="font-size:40px">' + ic('sparkle').replace('<svg', '<svg width="56" height="56" style="color:var(--ok)"') + '</b><span>In the chair</span>';
        title = 'Enjoy your ' + esc(svc.name.toLowerCase()); sub = 'With ' + (c ? esc(c.stylist) : 'your stylist') + '. About ' + fmtMins(t.startedAt + svc.mins * MIN - now) + ' left.';
      } else if (t.status === 'done') {
        frac = 1; ring = '<b>' + ic('check').replace('<svg', '<svg width="60" height="60"') + '</b><span>All done</span>';
        title = 'Thanks for coming in!'; sub = 'Looking sharp. See you next time at ' + esc(S.salon.name) + '.';
      } else {
        frac = 0; ring = '<b>' + ic('x').replace('<svg', '<svg width="56" height="56"') + '</b><span>' + (t.status === 'noshow' ? 'Missed' : 'Left') + '</span>';
        title = t.status === 'noshow' ? 'We missed you' : 'You left the queue'; sub = t.status === 'noshow' ? 'Your turn came up but you weren\'t here. You can join again.' : 'No problem. Join again whenever you\'re ready.';
      }
      var active = ['waiting', 'called', 'serving'].indexOf(t.status) >= 0;
      var ph = phaseOf(t, q);
      var steps = [
        ['Joined the queue', 'Ticket ' + tno(t), t.joinedAt],
        ['Get ready', t.notifyAt ? 'WhatsApp when ' + (t.notifyAt === 1 ? 'you\'re next' : t.notifyAt + ' away') : 'Walk-in', null],
        ['Your turn', c ? c.name + ' · ' + c.stylist : 'First free chair', t.calledAt],
        ['Done', svc.name, t.doneAt && t.status === 'done' ? t.doneAt : null]
      ];
      var curIdx = { waiting: 1, near: 2, turn: 2, serving: 3, done: 4 }[ph];
      if (curIdx == null) curIdx = 1;
      return '<div class="ticket-wrap">' +
        '<section class="ticket glass ' + cls + '">' +
        '<div class="t-top"><div class="t-no">TICKET<b>' + esc(tno(t)) + '</b></div>' + statusPill(t, ph) + '</div>' +
        '<div class="ring"><svg viewBox="0 0 200 200"><defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--ring-a)"/><stop offset="1" style="stop-color:var(--ring-b)"/></linearGradient></defs>' +
        '<circle class="track" cx="100" cy="100" r="' + R + '" fill="none" stroke-width="12"/>' +
        '<circle class="prog" cx="100" cy="100" r="' + R + '" fill="none" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - frac)).toFixed(1) + '"/></svg>' +
        '<div class="center">' + ring + '</div></div>' +
        '<h2>' + title + '</h2><p class="sub">' + sub + '</p>' +
        (t.status === 'waiting' ? '<div class="eta-row"><div class="stat"><div class="k">Estimated wait</div><div class="v">' + (info.eta ? Math.max(0, Math.round((info.eta - now) / MIN)) : '–') + '<small> min</small></div></div><div class="stat"><div class="k">Your turn around</div><div class="v" style="font-size:24px">' + (info.eta ? fmtTime(info.eta) : '–') + '</div></div></div>' : '') +
        '</section>' +
        (t.status === 'waiting' ? '<div class="callout glass wrap-m ' + (t.onWay ? 'ok' : 'accent') + '"><span class="ic">' + ic(t.onWay ? 'walk' : 'wa') + '</span><div style="flex:1"><b>' + (t.onWay ? 'The salon knows you\'re on your way' : 'WhatsApp alerts are on') + '</b><span>' + (t.onWay ? 'Thanks! Head straight in when you arrive.' : 'We\'ll message +' + esc(t.phone) + ' when it\'s nearly time.') + '</span></div>' +
          (t.onWay ? '' : '<button class="btn sm" data-act="onway">' + ic('walk') + ' I\'m on my way</button>') + '</div>' : '') +
        '<div class="card glass"><div class="card-title"><h2>Progress</h2></div><ol class="timeline">' + steps.map(function (s, i) {
          var st = i < curIdx ? 'done' : (i === curIdx && active) ? 'now' : '';
          return '<li class="' + st + '"><span class="node">' + (st === 'done' ? ic('check') : '') + '</span><div><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span></div><time>' + (s[2] ? fmtTime(s[2]) : '') + '</time></li>';
        }).join('') + '</ol></div>' +
        '<div class="card glass"><div class="kv">' +
        '<div><span class="k">Name</span><span class="v">' + esc(t.name) + '</span></div>' +
        '<div><span class="k">Service</span><span class="v">' + esc(svc.name) + ' · ' + svc.mins + ' min</span></div>' +
        '<div><span class="k">Stylist</span><span class="v">' + (t.pref ? esc(chair(t.pref) ? chair(t.pref).stylist : 'Any') : 'First available') + '</span></div>' +
        '<div><span class="k">Price</span><span class="v">' + money(svc.price) + '</span></div>' +
        '<div><span class="k">Salon</span><span class="v">' + esc(S.salon.name) + '</span></div>' +
        '</div></div>' +
        '<div class="wrap-row" style="justify-content:center">' +
        (active ? ('Notification' in window && Notification.permission === 'default' ? '<button class="btn sm" data-act="notif">' + ic('bell') + ' Also alert this phone</button>' : '') + (t.status === 'waiting' ? '<button class="btn sm danger" data-act="leave">' + ic('x') + ' Leave the queue</button>' : '')
          : '<a class="btn primary" href="#/join" data-act="again">' + ic('join') + ' Join again</a>') +
        '</div></div>';
    },
    mount: function (root, id) {
      root.addEventListener('click', function (e) {
        var b = e.target.closest('[data-act]'); if (!b) return;
        var t = tk(id); if (!t) return;
        var a = b.dataset.act;
        if (a === 'onway') { t.onWay = true; commit(); toast('Thanks for the heads-up', 'The salon can see you\'re on your way.', 'ok', 'walk'); }
        if (a === 'notif') { Notification.requestPermission().then(function () { render(true); }); }
        if (a === 'leave') {
          openSheet(sheetHead('Leave the queue?') + '<p class="muted" style="margin:0">You\'ll lose your place (' + esc(tno(t)) + '). You can always join again later.</p><div class="acts"><button class="btn" data-close>Stay in line</button><button class="btn danger" id="confirmLeave">Leave queue</button></div>', function (sh) {
            $('#confirmLeave', sh).addEventListener('click', function () { t.status = 'left'; t.doneAt = Date.now(); commit(); closeSheet(); toast('You left the queue', 'Hope to see you soon.', '', 'x'); });
          });
        }
        if (a === 'again') { try { localStorage.removeItem(ME_KEY); } catch (e2) {} }
      });
      watchPhase(id);
    },
    live: function () { render(true); }
  };
  function statusPill(t, ph) {
    if (ph === 'turn') return '<span class="pill ok live">Your turn</span>';
    if (ph === 'serving') return '<span class="pill ok">In the chair</span>';
    if (ph === 'near') return '<span class="pill warn live">Head over</span>';
    if (ph === 'waiting') return '<span class="pill accent live">Waiting</span>';
    if (ph === 'done') return '<span class="pill ok">Done</span>';
    return '<span class="pill danger">' + (t.status === 'noshow' ? 'Missed' : 'Left') + '</span>';
  }
  /* Local alert on this phone when the ticket reaches a new phase */
  function watchPhase(id) {
    var t = tk(id); if (!t) return;
    var ph = phaseOf(t, compute());
    var prev = lastPhase[id];
    lastPhase[id] = ph;
    if (!prev || prev === ph) return;
    var msg = null;
    if (ph === 'near') msg = ['Almost your turn', 'Time to head over to ' + S.salon.name + '.'];
    if (ph === 'turn') { var c = chair(t.chair); msg = ['It\'s your turn!', 'Please go to ' + (c ? c.name + ' · ' + c.stylist : 'the front desk') + '.']; }
    if (!msg) return;
    toast(msg[0], msg[1], 'ok', 'bell');
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    try { if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification(msg[0], { body: msg[1], icon: 'favicon.svg' }); } catch (e) {}
  }

  /* ---------------- Desk ---------------- */
  views.desk = {
    title: function () { return 'Salon desk'; },
    html: function () {
      var q = compute(), now = Date.now();
      var waits = S.tickets.filter(function (t) { return t.startedAt && t.joinedAt && t.source === 'online' && t.startedAt > now - 8 * 60 * MIN; }).map(function (t) { return t.startedAt - t.joinedAt; });
      var avgWait = waits.length ? waits.reduce(function (a, b) { return a + b; }, 0) / waits.length : 0;
      var revenue = S.tickets.filter(function (t) { return t.status === 'done'; }).reduce(function (m, t) { return m + svcOf(t).price; }, 0);
      var alerts = dueAlerts();
      return '<div class="desk-head"><div><span class="eyebrow">Salon desk</span><h1>' + esc(S.salon.name) + '</h1></div>' +
        '<div class="wrap-row">' +
        '<button class="btn ' + (S.open ? '' : 'ok') + '" data-act="open">' + ic(S.open ? 'pause' : 'play') + (S.open ? ' Pause queue' : ' Reopen queue') + '</button>' +
        '<button class="btn primary" data-act="walkin">' + ic('plus') + ' Add walk-in</button>' +
        '<button class="btn icon" data-act="settings" aria-label="Settings">' + ic('gear') + '</button>' +
        '</div></div>' +
        '<div class="kpis">' +
        kpi('Waiting', q.list.length, '') + kpi('Next chair free in', fmtMins(q.nextFree - now), '') +
        kpi('Served today', S.served, '') + kpi('Takings today', money(revenue), '') + '</div>' +
        (alerts.length ? '<section class="alerts glass"><div class="a-head"><span class="ic">' + ic('wa') + '</span><div><b>WhatsApp messages to send</b><div class="faint" style="font-size:12.5px">Customers who are close to their turn. Tap to open WhatsApp with the message ready.</div></div></div><div class="a-list">' +
          alerts.map(function (a) {
            return '<div class="a-item"><div><b>' + esc(a.t.name) + '</b> <span>· ' + esc(tno(a.t)) + ' · ' + (a.kind === 'turn' ? 'it\'s their turn' : a.ahead === 0 ? 'next in line' : a.ahead + ' ahead') + '</span></div>' +
              '<a class="btn wa xs" target="_blank" rel="noopener" href="' + waLink(a.t, a.kind) + '" data-sent="' + a.t.id + '" data-kind="' + a.kind + '">' + ic('wa') + ' Send</a>' +
              '<button class="btn ghost xs icon" data-skip="' + a.t.id + '" data-kind="' + a.kind + '" aria-label="Mark as sent">' + ic('check') + '</button></div>';
          }).join('') + '</div></section>' : '') +
        '<div class="desk-grid">' +
        '<section><div class="card-title" style="margin-left:4px"><h2>Chairs</h2><span class="count">' + S.chairs.filter(function (c) { return c.current; }).length + '/' + S.chairs.length + ' busy</span></div><div class="chairs">' + S.chairs.map(chairCard).join('') + '</div></section>' +
        '<section class="card glass"><div class="card-title"><h2>Queue</h2><span class="count">' + q.list.length + '</span><span class="spacer"></span>' + (S.open ? '<span class="pill ok live">Taking bookings</span>' : '<span class="pill warn">Paused</span>') + '</div>' +
        (q.list.length ? '<ol class="queue-list">' + q.list.map(function (t, i) { return queueRow(t, i, q.info[t.id], q.list.length); }).join('') + '</ol>'
          : '<div class="empty">' + ic('users') + '<div>Nobody waiting. Chairs will fill as people join.</div></div>') +
        '</section></div>';
    },
    mount: function (root) {
      root.addEventListener('click', deskClick);
    },
    live: function () { render(true); }
  };
  function kpi(k, v) { return '<div class="stat"><div class="k">' + k + '</div><div class="v" style="font-size:24px">' + v + '</div></div>'; }
  function chairCard(c) {
    var t = c.current && tk(c.current), now = Date.now();
    var head = '<div class="c-head">' + avatar(c.stylist) + '<div style="flex:1;min-width:0"><b>' + esc(c.stylist) + '</b><small>' + esc(c.name) + '</small></div>';
    if (c.onBreak && !t) {
      return '<div class="chair glass break">' + head + '<span class="pill warn">' + ic('coffee') + ' Break</span></div><div class="c-body"><div>' + ic('coffee').replace('<svg', '<svg width="28" height="28"') + '<div>Not taking customers</div></div></div><div class="acts"><button class="btn sm ok" data-chair="' + c.id + '" data-do="break">' + ic('play') + ' Back from break</button></div></div>';
    }
    if (!t) {
      return '<div class="chair glass free">' + head + '<span class="pill ok">Free</span></div><div class="c-body"><div>' + ic('chair').replace('<svg', '<svg width="28" height="28"') + '<div>Waiting for the next customer</div></div></div><div class="acts"><button class="btn sm ghost" data-chair="' + c.id + '" data-do="break">' + ic('coffee') + ' Take a break</button></div></div>';
    }
    var svc = svcOf(t);
    if (t.status === 'called') {
      var since = now - t.calledAt;
      return '<div class="chair glass called">' + head + '<span class="pill warn live">Called</span></div><div class="c-body"><div class="cust">' + esc(t.name) + '</div><div class="meta">' + esc(tno(t)) + ' · ' + esc(svc.name) + (t.onWay ? ' · <span style="color:var(--ok)">on the way</span>' : '') + '</div>' +
        '<div class="timer"><span>Called <span data-elapsed="' + t.calledAt + '">' + clock(since) + '</span> ago</span><span>' + (since > GRACE ? '<b style="color:var(--danger)">Late</b>' : 'Grace ' + fmtMins(GRACE)) + '</span></div><div class="bar ' + (since > GRACE ? 'over' : '') + '"><i data-prog="' + t.calledAt + '" data-dur="' + GRACE + '" style="width:' + Math.min(100, since / GRACE * 100) + '%"></i></div></div>' +
        '<div class="acts"><button class="btn sm ok" data-chair="' + c.id + '" data-do="start">' + ic('play') + ' Start</button>' +
        (digits(t.phone) ? '<a class="btn sm wa icon" target="_blank" rel="noopener" href="' + waLink(t, 'turn') + '" data-sent="' + t.id + '" data-kind="turn" aria-label="Message on WhatsApp">' + ic('wa') + '</a>' : '') +
        '<button class="btn sm danger" data-chair="' + c.id + '" data-do="noshow">No-show</button></div></div>';
    }
    var el = now - t.startedAt, dur = svc.mins * MIN;
    return '<div class="chair glass">' + head + '<span class="pill accent live">In chair</span></div><div class="c-body"><div class="cust">' + esc(t.name) + '</div><div class="meta">' + esc(tno(t)) + ' · ' + esc(svc.name) + '</div>' +
      '<div class="timer"><span data-elapsed="' + t.startedAt + '">' + clock(el) + '</span><span>' + svc.mins + ':00</span></div><div class="bar ' + (el > dur ? 'over' : '') + '"><i data-prog="' + t.startedAt + '" data-dur="' + dur + '" style="width:' + Math.min(100, el / dur * 100) + '%"></i></div></div>' +
      '<div class="acts"><button class="btn sm primary" data-chair="' + c.id + '" data-do="done">' + ic('check') + ' Done · next customer</button>' + (c.onBreak ? '<span class="pill warn">Break after</span>' : '<button class="btn sm ghost icon" data-chair="' + c.id + '" data-do="break" aria-label="Break after this customer" title="Break after this customer">' + ic('coffee') + '</button>') + '</div></div>';
  }
  function queueRow(t, i, info, n) {
    var svc = svcOf(t), pc = t.pref && chair(t.pref);
    var tags = (t.source === 'walk-in' ? '<span class="tag">Walk-in</span>' : '') + (t.onWay ? '<span class="tag ok">On the way</span>' : '') + (t.nNear ? '<span class="tag accent">Messaged</span>' : '');
    return '<li class="q-item"><span class="pos">' + (i + 1) + '</span><div class="info"><b>' + esc(t.name) + ' <span class="faint" style="font-weight:600;font-size:12.5px">' + esc(tno(t)) + '</span>' + tags + '</b>' +
      '<div class="meta">' + esc(svc.name) + ' · ' + (pc ? esc(pc.stylist) : 'Any stylist') + (t.phone ? ' · +' + esc(t.phone) : '') + '</div></div>' +
      '<div class="side"><span class="eta">' + (info && info.eta ? fmtTime(info.eta) : '') + '</span>' +
      '<button class="btn ghost xs icon" data-move="' + t.id + '" data-dir="-1" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + ic('up') + '</button>' +
      '<button class="btn ghost xs icon" data-move="' + t.id + '" data-dir="1" aria-label="Move down"' + (i === n - 1 ? ' disabled' : '') + '>' + ic('down') + '</button>' +
      '<button class="btn ghost xs icon" data-remove="' + t.id + '" aria-label="Remove ' + esc(t.name) + '">' + ic('x') + '</button></div></li>';
  }
  function deskClick(e) {
    var b;
    if ((b = e.target.closest('[data-sent]'))) {
      var t0 = tk(b.dataset.sent);
      if (t0) { if (b.dataset.kind === 'turn') t0.nTurn = true; else t0.nNear = true; setTimeout(commit, 50); }
      return; // let the link open WhatsApp
    }
    if ((b = e.target.closest('[data-skip]'))) { var ts = tk(b.dataset.skip); if (ts) { if (b.dataset.kind === 'turn') ts.nTurn = true; else ts.nNear = true; commit(); } return; }
    if ((b = e.target.closest('[data-do]'))) {
      var c = chair(b.dataset.chair), t = c && c.current && tk(c.current), now = Date.now();
      var d = b.dataset.do;
      if (d === 'start' && t) { t.status = 'serving'; t.startedAt = now; commit(); }
      if (d === 'done' && t) {
        t.status = 'done'; t.doneAt = now; c.current = null; S.served++;
        commit();
        var nt = c.current && tk(c.current);
        toast(firstName(t.name) + ' is done', nt ? 'Next: ' + nt.name + ' called to ' + c.name + '.' : (c.onBreak ? c.stylist + ' is now on a break.' : 'Queue is empty. ' + c.name + ' is free.'), 'ok', 'check');
      }
      if (d === 'noshow' && t) { t.status = 'noshow'; t.doneAt = now; c.current = null; commit(); toast('Marked as no-show', 'The queue moved on.', '', 'arrow'); }
      if (d === 'break') { c.onBreak = !c.onBreak; commit(); }
      return;
    }
    if ((b = e.target.closest('[data-move]'))) {
      var list = waitingList(), idx = list.findIndex(function (x) { return x.id === b.dataset.move; }), j = idx + (+b.dataset.dir);
      if (idx >= 0 && j >= 0 && j < list.length) { var o = list[idx].order; list[idx].order = list[j].order; list[j].order = o; commit(); }
      return;
    }
    if ((b = e.target.closest('[data-remove]'))) {
      var tr = tk(b.dataset.remove);
      openSheet(sheetHead('Remove ' + firstName(tr.name) + '?') + '<p class="muted" style="margin:0">' + esc(tr.name) + ' (' + esc(tno(tr)) + ') will be taken out of the queue.</p><div class="acts"><button class="btn" data-close>Cancel</button><button class="btn danger" id="okRemove">Remove</button></div>', function (sh) {
        $('#okRemove', sh).addEventListener('click', function () { tr.status = 'left'; tr.doneAt = Date.now(); commit(); closeSheet(); });
      });
      return;
    }
    if ((b = e.target.closest('[data-act]'))) {
      var a = b.dataset.act;
      if (a === 'open') { S.open = !S.open; commit(); toast(S.open ? 'Online queue is open' : 'Online queue paused', S.open ? 'Customers can join from their phones.' : 'People already in line keep their place.', S.open ? 'ok' : '', S.open ? 'play' : 'pause'); }
      if (a === 'walkin') walkInSheet();
      if (a === 'settings') settingsSheet();
    }
  }
  function walkInSheet() {
    openSheet(sheetHead('Add a walk-in', 'plus') + '<form class="stack" id="wiForm">' +
      '<label class="field"><span>Name</span><input class="input" id="wiName" required maxlength="40" placeholder="Customer name"></label>' +
      '<div class="two"><label class="field"><span>Service</span><select class="input" id="wiSvc">' + S.services.map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + ' · ' + s.mins + ' min</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Stylist</span><select class="input" id="wiPref"><option value="">First available</option>' + S.chairs.map(function (c) { return '<option value="' + c.id + '">' + esc(c.stylist) + '</option>'; }).join('') + '</select></label></div>' +
      '<label class="field"><span>WhatsApp number <span class="faint">· optional, with country code</span></span><input class="input" id="wiPhone" inputmode="tel" placeholder="92 300 1234567"></label>' +
      '<div class="acts"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">' + ic('plus') + ' Add to queue</button></div></form>', function (sh) {
      $('#wiForm', sh).addEventListener('submit', function (e) {
        e.preventDefault();
        var name = $('#wiName', sh).value.trim();
        if (!name) { $('#wiName', sh).classList.add('invalid'); $('#wiName', sh).focus(); return; }
        S.counter++;
        var maxOrder = S.tickets.reduce(function (m, t) { return Math.max(m, t.order || 0); }, 0);
        var ph = digits($('#wiPhone', sh).value);
        var t = { id: uid(), num: S.counter, name: name, phone: ph, svc: $('#wiSvc', sh).value, pref: $('#wiPref', sh).value || null, status: 'waiting', joinedAt: Date.now(), order: maxOrder + 1, notifyAt: ph ? 2 : 0, startAhead: waitingList().length, onWay: false, nNear: false, nTurn: false, source: 'walk-in' };
        S.tickets.push(t);
        closeSheet(); commit();
        toast(name + ' added', 'Ticket ' + tno(t) + (t.status === 'called' ? ' · go to ' + chair(t.chair).name : ''), 'ok', 'check');
      });
    });
  }
  function settingsSheet() {
    openSheet(sheetHead('Salon settings', 'gear') + '<form class="stack" id="stForm">' +
      '<div class="two"><label class="field"><span>Salon name</span><input class="input" id="stName" value="' + esc(S.salon.name) + '" maxlength="40"></label>' +
      '<label class="field"><span>Area</span><input class="input" id="stCity" value="' + esc(S.salon.city) + '" maxlength="40"></label></div>' +
      '<div><span class="label">Chairs</span><div class="list-edit" id="stChairs">' + S.chairs.map(function (c) {
        return '<div class="le" data-id="' + c.id + '"><input class="input" data-f="name" value="' + esc(c.name) + '" aria-label="Chair name"><input class="input" data-f="stylist" value="' + esc(c.stylist) + '" aria-label="Stylist"><button type="button" class="btn ghost icon sm" data-del aria-label="Remove chair"' + (c.current ? ' disabled title="Chair is busy"' : '') + '>' + ic('trash') + '</button></div>';
      }).join('') + '</div><button type="button" class="btn sm ghost" id="stAddChair" style="margin-top:8px">' + ic('plus') + ' Add chair</button></div>' +
      '<div><span class="label">Services</span><div class="list-edit" id="stSvcs">' + S.services.map(function (s) {
        return '<div class="le svc" data-id="' + s.id + '"><input class="input" data-f="name" value="' + esc(s.name) + '" aria-label="Service"><input class="input" data-f="mins" type="number" min="5" max="240" value="' + s.mins + '" aria-label="Minutes"><input class="input" data-f="price" type="number" min="0" value="' + s.price + '" aria-label="Price"><button type="button" class="btn ghost icon sm" data-del aria-label="Remove service">' + ic('trash') + '</button></div>';
      }).join('') + '</div><p class="hint">Name · minutes · price</p></div>' +
      '<div class="acts" style="justify-content:space-between"><button type="button" class="btn sm danger" id="stReset">' + ic('reset') + ' Reset demo</button><span class="row"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">Save</button></span></div></form>', function (sh) {
      sh.addEventListener('click', function (e) { var d = e.target.closest('[data-del]'); if (d) d.closest('.le').remove(); });
      $('#stAddChair', sh).addEventListener('click', function () {
        var n = $$('#stChairs .le', sh).length + 1;
        var row = document.createElement('div'); row.className = 'le'; row.dataset.id = 'c' + uid();
        row.innerHTML = '<input class="input" data-f="name" value="Chair ' + n + '" aria-label="Chair name"><input class="input" data-f="stylist" placeholder="Stylist" aria-label="Stylist"><button type="button" class="btn ghost icon sm" data-del aria-label="Remove chair">' + ic('trash') + '</button>';
        $('#stChairs', sh).appendChild(row); $('[data-f="stylist"]', row).focus();
      });
      $('#stReset', sh).addEventListener('click', function () { S = seed(); try { localStorage.removeItem(ME_KEY); } catch (e) {} closeSheet(); commit(); toast('Demo reset', 'Fresh sample queue loaded.', 'ok', 'reset'); });
      $('#stForm', sh).addEventListener('submit', function (e) {
        e.preventDefault();
        S.salon.name = $('#stName', sh).value.trim() || S.salon.name;
        S.salon.city = $('#stCity', sh).value.trim();
        var chairs = $$('#stChairs .le', sh).map(function (r) {
          var old = chair(r.dataset.id) || { onBreak: false, current: null };
          return { id: r.dataset.id, name: $('[data-f=name]', r).value.trim() || 'Chair', stylist: $('[data-f=stylist]', r).value.trim() || 'Stylist', onBreak: old.onBreak, current: old.current };
        });
        // never drop a chair with someone in it
        S.chairs.forEach(function (c) { if (c.current && !chairs.find(function (x) { return x.id === c.id; })) chairs.push(c); });
        if (chairs.length) S.chairs = chairs;
        var svcs = $$('#stSvcs .le', sh).map(function (r) { return { id: r.dataset.id, name: $('[data-f=name]', r).value.trim() || 'Service', mins: Math.max(5, +$('[data-f=mins]', r).value || 20), price: Math.max(0, +$('[data-f=price]', r).value || 0) }; });
        if (svcs.length) S.services = svcs;
        closeSheet(); commit(); toast('Settings saved', '', 'ok', 'check');
      });
    });
  }

  /* ---------------- Display (TV) ---------------- */
  views.tv = {
    title: function () { return 'Shop display'; },
    html: function () {
      var q = compute();
      return '<div class="tv-head"><span class="logo" style="width:48px;height:48px;border-radius:15px">' + ic('sparkle').replace('<svg', '<svg style="width:26px;height:26px"') + '</span><div><span class="eyebrow">Now serving</span><h1>' + esc(S.salon.name) + '</h1></div><span class="clock" id="tvClock">' + fmtTime(Date.now()) + '</span></div>' +
        '<div class="tv-grid"><div class="tv-now">' + S.chairs.map(function (c) {
          var t = c.current && tk(c.current);
          var cls = t && t.status === 'called' ? 'called' : '';
          var lbl = c.name + ' · ' + c.stylist;
          if (c.onBreak && !t) return '<div class="tv-chair glass"><span class="lbl">' + esc(lbl) + '</span><span class="num faint" style="font-size:40px">On break</span></div>';
          if (!t) return '<div class="tv-chair glass"><span class="lbl">' + esc(lbl) + '</span><span class="num faint" style="font-size:44px">Free</span></div>';
          return '<div class="tv-chair glass ' + cls + '"><span class="lbl">' + (cls ? 'Please come to ' : '') + esc(lbl) + '</span><span class="num">' + esc(tno(t)) + '</span><span class="nm">' + esc(firstName(t.name)) + ' · ' + esc(svcOf(t).name) + '</span></div>';
        }).join('') + '</div>' +
        '<div class="tv-side"><div class="tv-next glass"><h2>Up next</h2>' + (q.list.length ? '<ol>' + q.list.slice(0, 6).map(function (t) {
          var i = q.info[t.id];
          return '<li><span class="n">' + esc(tno(t)) + '</span><span>' + esc(firstName(t.name)) + '</span><span class="t">' + (i && i.eta ? '~' + fmtTime(i.eta) : '') + '</span></li>';
        }).join('') + '</ol>' + (q.list.length > 6 ? '<p class="muted" style="margin:12px 4px 0">+ ' + (q.list.length - 6) + ' more in line</p>' : '') : '<p class="muted">No one waiting. Walk right in!</p>') + '</div>' +
        '<div class="tv-join glass"><div class="qr" id="qr" aria-label="QR code to join the queue"></div><div><h3>Skip the line</h3><p>Scan to join from your phone and get a WhatsApp message when it\'s your turn.</p>' + (S.open ? '' : '<p><span class="pill warn">Online queue paused</span></p>') + '</div></div></div></div>' +
        '<div class="tv-exit wrap-row"><button class="btn sm" data-act="fs">' + ic('expand') + ' Full screen</button><a class="btn sm" href="#/desk">' + ic('back') + ' Back</a></div>';
    },
    mount: function (root) {
      drawQr($('#qr', root), joinUrl());
      root.addEventListener('click', function (e) {
        var b = e.target.closest('[data-act="fs"]');
        if (b) { var d = document.documentElement; if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen(); else if (document.exitFullscreen) document.exitFullscreen(); }
      });
    },
    live: function () { render(true); }
  };
  function drawQr(el, text) {
    if (!el) return;
    if (typeof window.qrcode !== 'function') { el.innerHTML = '<span style="color:#111;font-size:11px;word-break:break-all">' + esc(text) + '</span>'; return; }
    var qr = window.qrcode(0, 'M'); qr.addData(text); qr.make();
    var n = qr.getModuleCount(), d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
    el.innerHTML = '<svg viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges"><path fill="#0f1222" d="' + d + '"/></svg>';
  }

  /* ---------------- Live ticking ---------------- */
  function tick() {
    var now = Date.now();
    $$('[data-elapsed]').forEach(function (el) { el.textContent = clock(now - +el.dataset.elapsed); });
    $$('[data-prog]').forEach(function (el) {
      var p = (now - +el.dataset.prog) / +el.dataset.dur;
      el.style.width = Math.min(100, p * 100) + '%';
      if (p > 1 && el.parentNode) el.parentNode.classList.add('over');
    });
    var ck = $('#tvClock'); if (ck) ck.textContent = fmtTime(now);
  }
  setInterval(tick, 1000);
  setInterval(function () { if ($('#sheetWrap').hidden) render(); if (route.name === 't') watchPhase(route.arg); }, 15000);
  // When the state changes in another tab, also check the ticket phase
  window.addEventListener('storage', function (e) { if (e.key === KEY && route.name === 't') watchPhase(route.arg); });

  var mq = window.matchMedia('(max-width: 720px)');
  function placeTabs() {
    var tabs = $('#tabs');
    if (mq.matches) { if (tabs.parentNode !== document.body) document.body.appendChild(tabs); }
    else if (tabs.parentNode === document.body) $('.topbar-in').insertBefore(tabs, $('#themeSeg'));
  }
  placeTabs();
  if (mq.addEventListener) mq.addEventListener('change', placeTabs);
  paintThemeBtn();
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintThemeBtn);
  render(true);
})();
