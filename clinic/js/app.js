// ClinicOS application: hash router, views and actions.
(function () {
  'use strict';
  var S = window.Store;
  var main = document.getElementById('main');
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var today = function () { return S.ymd(new Date()); };
  var state = { date: today(), q: '', bill: 'all', billQ: '', month: today().slice(0, 7) };

  // ---------- helpers ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(n) { var c = S.db.clinic.currency; return (c ? c + ' ' : '') + Math.round(n || 0).toLocaleString(); }
  function find(arr, id) { return arr.find(function (x) { return x.id === id; }); }
  function patient(id) { return find(S.db.patients, id); }
  function doctor(id) { return find(S.db.doctors, id); }
  function pName(id) { var p = patient(id); return p ? p.name : 'Unknown patient'; }
  function dName(id) { var d = doctor(id); return d ? d.name : 'Removed doctor'; }
  function fmtD(s, opts) { return s ? new Date(s + 'T00:00').toLocaleDateString(undefined, opts || { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; }
  function fmtT(t) { var p = t.split(':').map(Number); return ((p[0] % 12) || 12) + ':' + pad(p[1]) + ' ' + (p[0] < 12 ? 'AM' : 'PM'); }
  function ageOf(dob) {
    if (!dob) return '';
    var d = new Date(dob + 'T00:00'), n = new Date(), a = n.getFullYear() - d.getFullYear();
    if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
    return a;
  }
  function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join(''); }
  function sum(arr, f) { return arr.reduce(function (a, x) { return a + (f ? f(x) : x); }, 0); }
  function invSub(i) { return sum(i.items, function (x) { return x.qty * x.price; }); }
  function invTotal(i) { return Math.max(0, invSub(i) - (Number(i.discount) || 0)); }
  function invPaid(i) { return sum(i.payments, function (p) { return p.amount; }); }
  function invBal(i) { return Math.max(0, invTotal(i) - invPaid(i)); }
  function invStatus(i) { var t = invTotal(i), p = invPaid(i); return p >= t ? 'paid' : p > 0 ? 'partial' : 'unpaid'; }
  var LABEL = { booked: 'Booked', 'checked-in': 'Checked in', completed: 'Completed', cancelled: 'Cancelled', 'no-show': 'No-show',
    paid: 'Paid', partial: 'Partly paid', unpaid: 'Unpaid', waiting: 'Waiting', serving: 'With doctor', done: 'Done', skipped: 'Skipped' };
  function pill(s) { return '<span class="pill s-' + s + '">' + (LABEL[s] || s) + '</span>'; }
  var METHODS = ['Cash', 'Card', 'Bank transfer', 'Mobile wallet', 'Insurance'];
  function opts(list, sel) { return list.map(function (x) { return '<option' + (x === sel ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); }
  function byName(a, b) { return a.name.localeCompare(b.name); }

  function toast(msg) {
    var el = document.createElement('div'); el.className = 'toast'; el.textContent = msg;
    document.getElementById('toast').appendChild(el);
    setTimeout(function () { el.remove(); }, 2600);
  }
  function closeModal() { document.getElementById('modal-root').innerHTML = ''; }

  function modal(o) {
    var root = document.getElementById('modal-root');
    root.innerHTML = '<div class="overlay"><form class="modal' + (o.wide ? ' wide' : '') + '"><div class="m-head"><h2>' + esc(o.title) +
      '</h2><button type="button" class="icon-btn" data-close aria-label="Close">×</button></div><div class="m-body">' + o.body + '</div>' +
      (o.onSubmit ? '<div class="m-foot"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">' + esc(o.submit || 'Save') + '</button></div>' : '') +
      '</form></div>';
    var form = root.querySelector('form');
    root.querySelector('.overlay').addEventListener('mousedown', function (e) { if (e.target.classList.contains('overlay')) closeModal(); });
    form.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeModal(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (o.onSubmit && o.onSubmit(new FormData(form), form) !== false) closeModal();
    });
    if (o.onMount) o.onMount(form);
    setTimeout(function () { var f = form.querySelector('.m-body input:not([type=hidden]), .m-body select, .m-body textarea'); if (f) f.focus(); }, 30);
    return form;
  }
  function confirmBox(title, text, yes, fn) {
    modal({ title: title, body: '<p style="margin:0">' + esc(text) + '</p>', submit: yes, onSubmit: function () { fn(); } });
  }

  // ---------- patients field (choose existing or create new inline) ----------
  function patientField(sel) {
    var list = S.db.patients.slice().sort(byName);
    return '<label>Patient<select name="patientId" required>' + (sel ? '' : '<option value="">Choose a patient…</option>') +
      '<option value="__new">+ New patient</option>' +
      list.map(function (p) { return '<option value="' + p.id + '"' + (p.id === sel ? ' selected' : '') + '>' + esc(p.name) + ' · ' + esc(p.phone) + '</option>'; }).join('') +
      '</select></label><div class="newp grid-2f" hidden><label>Full name<input name="newName" autocomplete="off"></label><label>Phone<input name="newPhone" inputmode="tel" autocomplete="off"></label></div>';
  }
  function wirePatientField(form) {
    var s = form.elements.patientId, box = form.querySelector('.newp');
    var f = function () { var on = s.value === '__new'; box.hidden = !on; form.elements.newName.required = on; if (on) form.elements.newName.focus(); };
    s.addEventListener('change', f); box.hidden = s.value !== '__new';
  }
  function resolvePatient(fd) {
    var id = fd.get('patientId');
    if (id === '__new') {
      var p = { id: S.uid(), name: String(fd.get('newName')).trim(), phone: String(fd.get('newPhone') || '').trim(), dob: '', gender: '', blood: '', allergies: '', notes: '', createdAt: today() };
      S.db.patients.push(p); id = p.id;
    }
    return id;
  }
  function doctorSelect(sel) {
    return '<select name="doctorId" required>' + S.db.doctors.map(function (d) { return '<option value="' + d.id + '"' + (d.id === sel ? ' selected' : '') + '>' + esc(d.name) + ' · ' + esc(d.specialty) + '</option>'; }).join('') + '</select>';
  }

  // ---------- queue ----------
  function issueToken(patientId, doctorId, apptId) {
    var q = S.queueToday();
    var t = { no: q.next++, patientId: patientId, doctorId: doctorId, apptId: apptId || null, status: 'waiting', at: Date.now() };
    q.tokens.push(t);
    return t;
  }
  function finishToken(apptId) {
    var q = S.queueToday();
    q.tokens.forEach(function (t) { if (apptId && t.apptId === apptId && t.status !== 'done') t.status = 'done'; });
  }

  // ---------- charts ----------
  function barChart(data, fmt) {
    fmt = fmt || money;
    var max = Math.max(1, Math.max.apply(null, data.map(function (d) { return d.value; })));
    var every = Math.ceil(data.length / 10);
    return '<div class="bchart" role="img" aria-label="Bar chart"><div class="bmax">' + esc(fmt(max)) + '</div><div class="bplot">' +
      data.map(function (d) { return '<div class="bcol" title="' + esc(d.label + ': ' + fmt(d.value)) + '"><div class="bbar" style="height:' + (d.value ? Math.max(1.5, d.value / max * 100) : 0).toFixed(1) + '%"></div></div>'; }).join('') +
      '</div><div class="blabels">' + data.map(function (d, i) { return '<span>' + (i % every === 0 ? esc(d.short || d.label) : '') + '</span>'; }).join('') + '</div></div>';
  }
  function hbars(rows, fmt) {
    var max = Math.max(1, Math.max.apply(null, rows.map(function (r) { return r.value; }).concat([0])));
    if (!rows.length) return '<div class="empty">No data for this period</div>';
    return rows.map(function (r) {
      return '<div class="hbar"><span title="' + esc(r.label) + '" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(r.label) + '</span><div class="track"><div class="fill" style="width:' + (r.value / max * 100).toFixed(1) + '%' + (r.color ? ';background:' + r.color : '') + '"></div></div><span class="v">' + esc(fmt ? fmt(r.value) : r.value) + '</span></div>';
    }).join('');
  }

  // ---------- views ----------
  var ICON = {
    dashboard: '<path d="M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>',
    appointments: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    patients: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 100-6M22 21c0-3-2-5-5-5.5"/>',
    queue: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1.2"/><circle cx="3.5" cy="12" r="1.2"/><circle cx="3.5" cy="18" r="1.2"/>',
    billing: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4"/>',
    reports: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'
  };
  var NAV = [['dashboard', 'Dashboard'], ['appointments', 'Appointments'], ['patients', 'Patients'], ['queue', 'Queue'], ['billing', 'Billing'], ['reports', 'Reports'], ['settings', 'Settings']];

  function renderNav(route) {
    var waiting = S.queueToday().tokens.filter(function (t) { return t.status === 'waiting'; }).length;
    document.getElementById('nav').innerHTML = NAV.map(function (n) {
      return '<a href="#/' + n[0] + '" class="' + (route === n[0] ? 'active' : '') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICON[n[0]] + '</svg>' + n[1] +
        (n[0] === 'queue' && waiting ? '<span class="badge">' + waiting + '</span>' : '') + '</a>';
    }).join('');
    var c = S.db.clinic;
    document.getElementById('clinic-name').innerHTML = esc(c.name) + '<span>' + esc(c.phone) + '</span>';
    var dark = document.documentElement.dataset.theme === 'dark';
    document.getElementById('theme-btn').textContent = dark ? 'Light mode' : 'Dark mode';
  }

  function kpi(label, value, sub) { return '<div class="card kpi"><div class="label">' + label + '</div><div class="value">' + value + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>'; }

  function vDashboard() {
    var db = S.db, t = today(), q = S.queueToday();
    var appts = db.appointments.filter(function (a) { return a.date === t && a.status !== 'cancelled'; }).sort(function (a, b) { return a.time.localeCompare(b.time); });
    var done = appts.filter(function (a) { return a.status === 'completed'; }).length;
    var waiting = q.tokens.filter(function (x) { return x.status === 'waiting'; }).length;
    var serving = q.tokens.filter(function (x) { return x.status === 'serving'; }).length;
    var revToday = 0, outstanding = 0;
    db.invoices.forEach(function (i) { outstanding += invBal(i); i.payments.forEach(function (p) { if (p.date === t) revToday += p.amount; }); });
    var days = [];
    for (var k = 13; k >= 0; k--) {
      var d = S.addDays(new Date(), -k), ds = S.ymd(d), v = 0;
      db.invoices.forEach(function (i) { i.payments.forEach(function (p) { if (p.date === ds) v += p.amount; }); });
      days.push({ label: fmtD(ds, { weekday: 'short', day: 'numeric', month: 'short' }), short: String(d.getDate()), value: v });
    }
    var h = new Date().getHours(), greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    var unpaid = db.invoices.filter(function (i) { return invBal(i) > 0; }).sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 5);
    var upcoming = db.appointments.filter(function (a) { return a.date > t && a.status === 'booked'; }).sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); }).slice(0, 5);

    return '<div class="page-head"><div><h1>' + greet + '</h1><p class="muted">' + fmtD(t, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + esc(db.clinic.name) + '</p></div>' +
      '<div class="row"><button class="btn" data-act="new-token">Issue token</button><button class="btn primary" data-act="new-appt">New appointment</button></div></div>' +
      '<div class="kpis">' + kpi('Appointments today', appts.length, done + ' completed') + kpi('In the waiting room', waiting, serving + ' with a doctor now') +
      kpi('Collected today', money(revToday), 'All payment methods') + kpi('Outstanding balance', money(outstanding), 'Across all invoices') + '</div>' +
      '<div class="grid-main"><section class="card"><div class="card-head"><h2>Today’s schedule</h2><a href="#/appointments" data-act="goto-today">Open calendar →</a></div><div class="list">' +
      (appts.length ? appts.map(function (a) {
        var d = doctor(a.doctorId);
        return '<div class="li click" data-act="appt" data-id="' + a.id + '"><span class="time">' + fmtT(a.time) + '</span><span class="dot" style="background:' + esc(d ? d.color : '#999') + '"></span><div class="grow"><div class="title">' + esc(pName(a.patientId)) + '</div><div class="meta">' + esc(dName(a.doctorId)) + (a.reason ? ' · ' + esc(a.reason) : '') + '</div></div>' + pill(a.status) + '</div>';
      }).join('') : '<div class="empty">No appointments today</div>') + '</div></section>' +
      '<div class="stack"><section class="card"><h2>Collections, last 14 days</h2>' + barChart(days) + '</section>' +
      '<section class="card"><div class="card-head"><h2>Awaiting payment</h2><a href="#/billing" data-act="bill-unpaid">All unpaid →</a></div><div class="list">' +
      (unpaid.length ? unpaid.map(function (i) { return '<div class="li click" data-act="invoice" data-id="' + i.id + '"><div class="grow"><div class="title">' + esc(pName(i.patientId)) + '</div><div class="meta">' + esc(i.no) + ' · ' + fmtD(i.date) + '</div></div><b class="num">' + money(invBal(i)) + '</b></div>'; }).join('') : '<div class="empty">Everything is paid</div>') +
      '</div></section>' +
      '<section class="card"><h2>Coming up</h2><div class="list">' +
      (upcoming.length ? upcoming.map(function (a) { return '<div class="li click" data-act="appt" data-id="' + a.id + '"><div class="grow"><div class="title">' + esc(pName(a.patientId)) + '</div><div class="meta">' + fmtD(a.date, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + fmtT(a.time) + ' · ' + esc(dName(a.doctorId)) + '</div></div></div>'; }).join('') : '<div class="empty">Nothing booked yet</div>') +
      '</div></section></div></div>';
  }

  function vAppointments() {
    var d = state.date, t = today(), docs = S.db.doctors;
    var dayAppts = S.db.appointments.filter(function (a) { return a.date === d; });
    var now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
    var cols = docs.map(function (doc) {
      var mine = dayAppts.filter(function (a) { return a.doctorId === doc.id; });
      var active = mine.filter(function (a) { return a.status !== 'cancelled'; });
      var slots = S.slotsFor(doc);
      // Include appointments at times off the current slot grid (e.g. after hours were changed).
      active.forEach(function (a) { if (slots.indexOf(a.time) < 0) slots.push(a.time); });
      slots.sort();
      var html = slots.map(function (s) {
        var a = active.find(function (x) { return x.time === s; });
        var past = d < t || (d === t && S.toMin(s) + doc.slot <= nowMin);
        if (a) return '<button type="button" class="slot busy" style="--c:' + esc(doc.color) + '" data-act="appt" data-id="' + a.id + '"><span class="t">' + fmtT(s) + '</span><span class="who"><b>' + esc(pName(a.patientId)) + '</b><span>' + esc(a.reason || 'Visit') + '</span></span>' + pill(a.status) + '</button>';
        return '<button type="button" class="slot free' + (past ? ' past' : '') + '" data-act="book" data-doc="' + doc.id + '" data-time="' + s + '"><span class="t">' + fmtT(s) + '</span><span class="plus">+ Book</span></button>';
      }).join('');
      var cancelled = mine.filter(function (a) { return a.status === 'cancelled'; });
      return '<div class="col"><div class="col-head"><span class="dot" style="background:' + esc(doc.color) + '"></span><div class="grow"><b>' + esc(doc.name) + '</b><div class="meta">' + esc(doc.specialty) + ' · ' + fmtT(doc.start) + ' to ' + fmtT(doc.end) + '</div></div><span class="pill">' + active.length + '</span></div><div class="slots">' + (html || '<div class="empty">No working hours set</div>') +
        (cancelled.length ? '<div class="faint" style="font-size:12px;padding:6px 10px">' + cancelled.length + ' cancelled: ' + cancelled.map(function (a) { return '<a href="#" data-act="appt" data-id="' + a.id + '">' + esc(pName(a.patientId)) + '</a>'; }).join(', ') + '</div>' : '') + '</div></div>';
    }).join('');
    var label = d === t ? 'Today' : fmtD(d, { weekday: 'long' });
    return '<div class="page-head"><div><h1>Appointments</h1><p class="muted">' + label + ', ' + fmtD(d, { day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + dayAppts.filter(function (a) { return a.status !== 'cancelled'; }).length + ' booked</p></div>' +
      '<div class="row"><button class="btn" data-act="day" data-delta="-1" aria-label="Previous day">←</button><button class="btn" data-act="day" data-delta="0">Today</button><button class="btn" data-act="day" data-delta="1" aria-label="Next day">→</button>' +
      '<input type="date" value="' + d + '" data-change="date" style="width:auto"><button class="btn primary" data-act="new-appt">New appointment</button></div></div>' +
      (docs.length ? '<div class="board">' + cols + '</div>' : '<div class="card empty">Add a doctor in Settings to start booking.</div>') +
      (d <= t ? '<p class="faint" style="margin-top:12px;font-size:13px">Free slots that have already passed are hidden.</p>' : '');
  }

  function patientRows() {
    var q = state.q.trim().toLowerCase(), db = S.db;
    var list = db.patients.filter(function (p) { return !q || (p.name + ' ' + p.phone).toLowerCase().indexOf(q) >= 0; }).sort(byName);
    if (!list.length) return '<tr><td colspan="6" class="empty">' + (q ? 'No patients match “' + esc(state.q) + '”' : 'No patients yet') + '</td></tr>';
    return list.map(function (p) {
      var visits = db.visits.filter(function (v) { return v.patientId === p.id; });
      var last = visits.reduce(function (m, v) { return v.date > m ? v.date : m; }, '');
      var bal = sum(db.invoices.filter(function (i) { return i.patientId === p.id; }), invBal);
      var a = ageOf(p.dob);
      return '<tr class="click" data-act="open-patient" data-id="' + p.id + '"><td><div class="row" style="flex-wrap:nowrap"><span class="avatar sm">' + esc(initials(p.name)) + '</span><b>' + esc(p.name) + '</b></div></td><td>' + (a !== '' ? a + ' yrs' : '—') + (p.gender ? ' · ' + esc(p.gender[0]) : '') + '</td><td class="num">' + esc(p.phone || '—') + '</td><td>' + (last ? fmtD(last) : '<span class="faint">No visits</span>') + '</td><td class="r">' + visits.length + '</td><td class="r num">' + (bal ? '<b style="color:var(--danger)">' + money(bal) + '</b>' : '<span class="faint">—</span>') + '</td></tr>';
    }).join('');
  }
  function vPatients() {
    return '<div class="page-head"><div><h1>Patients</h1><p class="muted">' + S.db.patients.length + ' patients on file</p></div><div class="row"><button class="btn primary" data-act="new-patient">Add patient</button></div></div>' +
      '<section class="card"><div class="toolbar"><input type="search" placeholder="Search by name or phone" value="' + esc(state.q) + '" data-input="patients" aria-label="Search patients"></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Name</th><th>Age</th><th>Phone</th><th>Last visit</th><th class="r">Visits</th><th class="r">Balance</th></tr></thead><tbody id="ptbody">' + patientRows() + '</tbody></table></div></section>';
  }

  function vPatient(id) {
    var p = patient(id), db = S.db;
    if (!p) return '<div class="card empty">This patient no longer exists. <a href="#/patients">Back to patients</a></div>';
    var visits = db.visits.filter(function (v) { return v.patientId === id; }).sort(function (a, b) { return b.date.localeCompare(a.date); });
    var appts = db.appointments.filter(function (a) { return a.patientId === id; }).sort(function (a, b) { return (b.date + b.time).localeCompare(a.date + a.time); });
    var upcoming = appts.filter(function (a) { return a.date >= today() && (a.status === 'booked' || a.status === 'checked-in'); }).reverse();
    var invs = db.invoices.filter(function (i) { return i.patientId === id; }).sort(function (a, b) { return b.date.localeCompare(a.date); });
    var bal = sum(invs, invBal), billed = sum(invs, invTotal);
    var a = ageOf(p.dob);
    return '<p style="margin:0 0 12px"><a href="#/patients">← Patients</a></p>' +
      '<div class="page-head"><div class="profile-head"><span class="avatar">' + esc(initials(p.name)) + '</span><div><h1>' + esc(p.name) + '</h1><p class="muted">' + [a !== '' ? a + ' years' : '', p.gender, p.phone].filter(Boolean).map(esc).join(' · ') + '</p></div></div>' +
      '<div class="row"><button class="btn" data-act="edit-patient" data-id="' + id + '">Edit</button><button class="btn" data-act="new-invoice" data-patient="' + id + '">New invoice</button><button class="btn" data-act="new-token" data-patient="' + id + '">Issue token</button><button class="btn primary" data-act="new-appt" data-patient="' + id + '">Book appointment</button></div></div>' +
      (p.allergies ? '<div class="alert" style="margin-bottom:16px">Allergies: ' + esc(p.allergies) + '</div>' : '') +
      '<div class="kpis">' + kpi('Visits', visits.length, visits[0] ? 'Last on ' + fmtD(visits[0].date) : 'No visits yet') + kpi('Appointments', appts.length, upcoming.length + ' upcoming') + kpi('Total billed', money(billed)) + kpi('Balance due', money(bal), bal ? 'Outstanding' : 'Fully paid') + '</div>' +
      '<div class="grid-main"><section class="card"><div class="card-head"><h2>Medical history</h2><button class="btn sm" data-act="add-note" data-id="' + id + '">Add visit note</button></div>' +
      (visits.length ? '<div class="timeline">' + visits.map(function (v) {
        return '<div class="tl"><div class="when">' + fmtD(v.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + esc(dName(v.doctorId)) + '</div><div class="dx">' + esc(v.diagnosis) + '</div>' + (v.notes ? '<div class="muted">' + esc(v.notes) + '</div>' : '') + (v.rx ? '<div class="rx"><b>Rx</b>\n' + esc(v.rx) + '</div>' : '') + '</div>';
      }).join('') + '</div>' : '<div class="empty">No visits recorded yet</div>') + '</section>' +
      '<div class="stack"><section class="card"><h2>Profile</h2><dl class="facts"><dt>Phone</dt><dd>' + esc(p.phone || '—') + '</dd><dt>Date of birth</dt><dd>' + fmtD(p.dob) + '</dd><dt>Gender</dt><dd>' + esc(p.gender || '—') + '</dd><dt>Blood group</dt><dd>' + esc(p.blood || '—') + '</dd><dt>Allergies</dt><dd>' + esc(p.allergies || 'None known') + '</dd><dt>Patient since</dt><dd>' + fmtD(p.createdAt) + '</dd>' + (p.notes ? '<dt>Notes</dt><dd>' + esc(p.notes) + '</dd>' : '') + '</dl></section>' +
      '<section class="card"><h2>Upcoming</h2><div class="list">' + (upcoming.length ? upcoming.map(function (x) { return '<div class="li click" data-act="appt" data-id="' + x.id + '"><div class="grow"><div class="title">' + fmtD(x.date, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + fmtT(x.time) + '</div><div class="meta">' + esc(dName(x.doctorId)) + '</div></div>' + pill(x.status) + '</div>'; }).join('') : '<div class="empty">No upcoming appointments</div>') + '</div></section>' +
      '<section class="card"><h2>Invoices</h2><div class="list">' + (invs.length ? invs.map(function (i) { return '<div class="li click" data-act="invoice" data-id="' + i.id + '"><div class="grow"><div class="title">' + esc(i.no) + '</div><div class="meta">' + fmtD(i.date) + '</div></div><span class="num">' + money(invTotal(i)) + '</span>' + pill(invStatus(i)) + '</div>'; }).join('') : '<div class="empty">No invoices</div>') + '</div></section></div></div>';
  }

  function vQueue() {
    var q = S.queueToday(), docs = S.db.doctors;
    var waitingAll = q.tokens.filter(function (t) { return t.status === 'waiting'; }).length;
    var doneAll = q.tokens.filter(function (t) { return t.status === 'done'; }).length;
    var cols = docs.map(function (d) {
      var mine = q.tokens.filter(function (t) { return t.doctorId === d.id; });
      var serving = mine.find(function (t) { return t.status === 'serving'; });
      var waiting = mine.filter(function (t) { return t.status === 'waiting'; }).sort(function (a, b) { return a.no - b.no; });
      return '<section class="card"><div class="row" style="flex-wrap:nowrap"><span class="dot" style="background:' + esc(d.color) + '"></span><div style="flex:1;min-width:0"><b>' + esc(d.name) + '</b><div class="muted" style="font-size:12px">' + esc(d.specialty) + '</div></div><span class="pill">' + mine.filter(function (t) { return t.status === 'done'; }).length + ' seen</span></div>' +
        '<div class="now"><div class="muted" style="font-size:12px;text-transform:uppercase;letter-spacing:.06em">Now serving</div><div class="big">' + (serving ? '#' + serving.no : '—') + '</div><div class="nm">' + (serving ? esc(pName(serving.patientId)) : 'Nobody yet') + '</div></div>' +
        '<div class="row"><button class="btn primary" style="flex:1" data-act="call-next" data-doc="' + d.id + '"' + (waiting.length || serving ? '' : ' disabled') + '>' + (waiting.length ? 'Call next' : serving ? 'Finish current' : 'Queue empty') + '</button>' +
        (serving ? '<button class="btn" data-act="token" data-op="skipped" data-no="' + serving.no + '">Skip</button>' + (serving.apptId ? '<button class="btn" data-act="complete" data-id="' + serving.apptId + '">Write visit</button>' : '') : '') + '</div>' +
        '<h3 style="margin-top:16px">Waiting (' + waiting.length + ')</h3><ol class="qlist">' + (waiting.length ? waiting.map(function (t) {
          var mins = Math.max(0, Math.round((Date.now() - t.at) / 60000));
          return '<li><span class="tok">#' + t.no + '</span><div class="grow"><b>' + esc(pName(t.patientId)) + '</b><div class="faint" style="font-size:12px">Waiting ' + (mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' h ' + (mins % 60) + ' min') + '</div></div><button class="icon-btn" title="Remove from queue" aria-label="Remove from queue" data-act="token" data-op="skipped" data-no="' + t.no + '">×</button></li>';
        }).join('') : '<li class="faint">No one waiting</li>') + '</ol></section>';
    }).join('');
    return '<div class="page-head"><div><h1>Waiting room</h1><p class="muted">' + waitingAll + ' waiting · ' + doneAll + ' seen today · next token #' + q.next + '</p></div><div class="row"><a class="btn" href="queue.html" target="_blank" rel="noopener">Open display screen ↗</a><button class="btn primary" data-act="new-token">Issue token</button></div></div>' +
      (docs.length ? '<div class="qboard">' + cols + '</div>' : '<div class="card empty">Add a doctor in Settings first.</div>') +
      '<p class="faint" style="font-size:13px;margin-top:14px">Open the display screen on a TV or second monitor in the waiting room. It updates by itself when you call the next patient.</p>';
  }

  function billingRows() {
    var q = state.billQ.trim().toLowerCase();
    var list = S.db.invoices.filter(function (i) {
      if (state.bill !== 'all' && invStatus(i) !== state.bill) return false;
      return !q || (i.no + ' ' + pName(i.patientId)).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return b.date.localeCompare(a.date) || b.no.localeCompare(a.no); });
    if (!list.length) return '<tr><td colspan="7" class="empty">No invoices here</td></tr>';
    return list.slice(0, 300).map(function (i) {
      return '<tr class="click" data-act="invoice" data-id="' + i.id + '"><td class="mono">' + esc(i.no) + '</td><td>' + fmtD(i.date) + '</td><td><b>' + esc(pName(i.patientId)) + '</b></td><td class="muted">' + esc(dName(i.doctorId)) + '</td><td class="r num">' + money(invTotal(i)) + '</td><td class="r num">' + money(invBal(i)) + '</td><td>' + pill(invStatus(i)) + '</td></tr>';
    }).join('');
  }
  function vBilling() {
    var m = today().slice(0, 7), inv = S.db.invoices;
    var billed = sum(inv.filter(function (i) { return i.date.slice(0, 7) === m; }), invTotal);
    var collected = 0; inv.forEach(function (i) { i.payments.forEach(function (p) { if (p.date.slice(0, 7) === m) collected += p.amount; }); });
    var out = sum(inv, invBal), unpaidN = inv.filter(function (i) { return invBal(i) > 0; }).length;
    var tabs = [['all', 'All'], ['unpaid', 'Unpaid'], ['partial', 'Partly paid'], ['paid', 'Paid']];
    return '<div class="page-head"><div><h1>Billing</h1><p class="muted">' + inv.length + ' invoices</p></div><div class="row"><button class="btn primary" data-act="new-invoice">New invoice</button></div></div>' +
      '<div class="kpis">' + kpi('Billed this month', money(billed)) + kpi('Collected this month', money(collected)) + kpi('Outstanding', money(out), unpaidN + ' invoices with a balance') + kpi('Collection rate', billed ? Math.round(collected / billed * 100) + '%' : '—', 'This month') + '</div>' +
      '<section class="card"><div class="toolbar"><div class="tabs">' + tabs.map(function (t) { return '<button type="button" class="' + (state.bill === t[0] ? 'on' : '') + '" data-act="bill-tab" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<input type="search" placeholder="Search invoice number or patient" value="' + esc(state.billQ) + '" data-input="billing" aria-label="Search invoices"></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Invoice</th><th>Date</th><th>Patient</th><th>Doctor</th><th class="r">Total</th><th class="r">Balance</th><th>Status</th></tr></thead><tbody id="btbody">' + billingRows() + '</tbody></table></div></section>';
  }

  function vReports() {
    var m = state.month, db = S.db;
    var parts = m.split('-').map(Number), daysIn = new Date(parts[0], parts[1], 0).getDate();
    var inv = db.invoices.filter(function (i) { return i.date.slice(0, 7) === m; });
    var appts = db.appointments.filter(function (a) { return a.date.slice(0, 7) === m; });
    var visits = db.visits.filter(function (v) { return v.date.slice(0, 7) === m; });
    var daily = [], collected = 0;
    for (var k = 1; k <= daysIn; k++) {
      var ds = m + '-' + pad(k), v = 0;
      db.invoices.forEach(function (i) { i.payments.forEach(function (p) { if (p.date === ds) v += p.amount; }); });
      collected += v;
      daily.push({ label: fmtD(ds, { day: 'numeric', month: 'short' }), short: String(k), value: v });
    }
    var billed = sum(inv, invTotal);
    var newP = db.patients.filter(function (p) { return (p.createdAt || '').slice(0, 7) === m; }).length;
    var noShow = appts.filter(function (a) { return a.status === 'no-show'; }).length;
    var closed = appts.filter(function (a) { return a.status === 'completed' || a.status === 'no-show'; }).length;
    var byDoc = db.doctors.map(function (d) {
      var di = inv.filter(function (i) { return i.doctorId === d.id; });
      return { d: d, seen: visits.filter(function (x) { return x.doctorId === d.id; }).length, billed: sum(di, invTotal), paid: sum(di, invPaid) };
    });
    var statuses = ['completed', 'booked', 'checked-in', 'no-show', 'cancelled'].map(function (s) { return { label: LABEL[s], value: appts.filter(function (a) { return a.status === s; }).length }; }).filter(function (r) { return r.value; });
    var dxCount = {}; visits.forEach(function (x) { dxCount[x.diagnosis] = (dxCount[x.diagnosis] || 0) + 1; });
    var topDx = Object.keys(dxCount).map(function (k2) { return { label: k2, value: dxCount[k2] }; }).sort(function (a, b) { return b.value - a.value; }).slice(0, 8);
    var methods = {}; db.invoices.forEach(function (i) { i.payments.forEach(function (p) { if (p.date.slice(0, 7) === m) methods[p.method] = (methods[p.method] || 0) + p.amount; }); });
    var methodRows = Object.keys(methods).map(function (k3) { return { label: k3, value: methods[k3] }; }).sort(function (a, b) { return b.value - a.value; });

    return '<div class="page-head"><div><h1>Reports</h1><p class="muted">' + fmtD(m + '-01', { month: 'long', year: 'numeric' }) + '</p></div><div class="row"><input type="month" value="' + m + '" data-change="month" style="width:auto" aria-label="Month"></div></div>' +
      '<div class="kpis">' + kpi('Collected', money(collected), 'Billed ' + money(billed)) + kpi('Patients seen', visits.length, appts.length + ' appointments') + kpi('New patients', newP) + kpi('No-show rate', closed ? Math.round(noShow / closed * 100) + '%' : '—', noShow + ' no-shows') + '</div>' +
      '<section class="card"><h2>Collections per day</h2>' + barChart(daily) + '</section>' +
      '<div class="grid2 mt"><section class="card"><h2>By doctor</h2><div class="table-wrap"><table><thead><tr><th>Doctor</th><th class="r">Seen</th><th class="r">Billed</th><th class="r">Collected</th></tr></thead><tbody>' +
      byDoc.map(function (r) { return '<tr><td><div class="row" style="flex-wrap:nowrap"><span class="dot" style="background:' + esc(r.d.color) + '"></span>' + esc(r.d.name) + '</div></td><td class="r num">' + r.seen + '</td><td class="r num">' + money(r.billed) + '</td><td class="r num">' + money(r.paid) + '</td></tr>'; }).join('') +
      '</tbody></table></div></section><section class="card"><h2>Appointment outcomes</h2>' + hbars(statuses) + '</section>' +
      '<section class="card"><h2>Most common diagnoses</h2>' + hbars(topDx) + '</section><section class="card"><h2>Payment methods</h2>' + hbars(methodRows, money) + '</section></div>' +
      '<div class="row mt"><button class="btn" data-act="export-csv">Download this month’s invoices (CSV)</button></div>';
  }

  function vSettings() {
    var c = S.db.clinic;
    return '<div class="page-head"><div><h1>Settings</h1><p class="muted">Clinic profile, doctors, services and your data</p></div></div>' +
      '<div class="grid2"><section class="card"><h2>Clinic profile</h2><form class="stack" data-form="clinic">' +
      '<label>Clinic name<input name="clinicName" value="' + esc(c.name) + '" required></label><label>Address<input name="address" value="' + esc(c.address) + '"></label>' +
      '<div class="grid-2f"><label>Phone<input name="phone" value="' + esc(c.phone) + '"></label><label>Email<input name="email" type="email" value="' + esc(c.email) + '"></label></div>' +
      '<label>Currency symbol<input name="currency" value="' + esc(c.currency) + '" maxlength="6" style="max-width:140px"></label>' +
      '<div><button class="btn primary" type="submit">Save profile</button></div></form></section>' +
      '<section class="card"><div class="card-head"><h2>Services and prices</h2><button class="btn sm" data-act="edit-service">Add service</button></div><div class="list">' +
      (S.db.services.length ? S.db.services.map(function (s) { return '<div class="li click" data-act="edit-service" data-id="' + s.id + '"><div class="grow"><div class="title">' + esc(s.name) + '</div></div><span class="num">' + money(s.price) + '</span></div>'; }).join('') : '<div class="empty">No services yet</div>') +
      '</div></section></div>' +
      '<section class="card mt"><div class="card-head"><h2>Doctors</h2><button class="btn sm primary" data-act="edit-doctor">Add doctor</button></div><div class="table-wrap"><table><thead><tr><th>Name</th><th>Specialty</th><th>Hours</th><th class="r">Slot</th><th class="r">Fee</th></tr></thead><tbody>' +
      (S.db.doctors.length ? S.db.doctors.map(function (d) { return '<tr class="click" data-act="edit-doctor" data-id="' + d.id + '"><td><div class="row" style="flex-wrap:nowrap"><span class="dot" style="background:' + esc(d.color) + '"></span><b>' + esc(d.name) + '</b></div></td><td>' + esc(d.specialty) + '</td><td>' + fmtT(d.start) + ' to ' + fmtT(d.end) + '</td><td class="r">' + d.slot + ' min</td><td class="r num">' + money(d.fee) + '</td></tr>'; }).join('') : '<tr><td colspan="5" class="empty">No doctors yet</td></tr>') +
      '</tbody></table></div></section>' +
      '<section class="card mt"><h2>Your data</h2><p class="muted" style="margin-top:0">Everything is stored in this browser only. Download a backup regularly, and restore it on another computer to move your clinic.</p>' +
      '<div class="row"><button class="btn" data-act="backup">Download backup</button><label class="btn" style="display:inline-flex;color:var(--text);font-weight:500;font-size:14px">Restore from backup<input type="file" accept="application/json,.json" data-change="restore" hidden></label>' +
      '<button class="btn" data-act="reset-demo">Reload demo data</button><button class="btn danger" data-act="erase">Start fresh (erase everything)</button></div></section>';
  }

  // ---------- modals ----------
  function bookModal(o) {
    o = o || {};
    var a = o.appt || {};
    if (!S.db.doctors.length) { toast('Add a doctor in Settings first'); return; }
    modal({
      title: o.appt ? 'Edit appointment' : 'New appointment', submit: o.appt ? 'Save changes' : 'Book appointment',
      body: patientField(a.patientId || o.patientId) +
        '<div class="grid-2f"><label>Doctor' + doctorSelect(a.doctorId || o.doctorId) + '</label><label>Date<input type="date" name="date" value="' + (a.date || o.date || state.date) + '" required></label></div>' +
        '<label>Time<select name="time" required></select></label>' +
        '<label>Reason for visit<input name="reason" value="' + esc(a.reason || '') + '" placeholder="e.g. Fever, follow-up, cleaning"></label>',
      onMount: function (form) {
        wirePatientField(form);
        var el = form.elements, want = a.time || o.time;
        var upd = function () {
          var d = doctor(el.doctorId.value); if (!d) return;
          var taken = {};
          S.db.appointments.forEach(function (x) { if (x.doctorId === d.id && x.date === el.date.value && x.status !== 'cancelled' && x.id !== a.id) taken[x.time] = 1; });
          var sl = S.slotsFor(d); if (want && sl.indexOf(want) < 0 && el.doctorId.value === (a.doctorId || o.doctorId)) { sl.push(want); sl.sort(); }
          var cur = el.time.value || want;
          el.time.innerHTML = sl.length ? sl.map(function (t) { return '<option value="' + t + '"' + (taken[t] ? ' disabled' : '') + (t === cur ? ' selected' : '') + '>' + fmtT(t) + (taken[t] ? ' · taken' : '') + '</option>'; }).join('') : '<option value="">No working hours</option>';
          var selOpt = el.time.selectedOptions[0];
          if (!selOpt || selOpt.disabled) { var f = Array.prototype.find.call(el.time.options, function (op) { return !op.disabled && op.value; }); if (f) f.selected = true; }
        };
        el.doctorId.addEventListener('change', upd); el.date.addEventListener('change', upd); upd();
      },
      onSubmit: function (fd) {
        if (!fd.get('time')) { toast('That doctor has no free slot on this date'); return false; }
        var pid = resolvePatient(fd);
        var rec = { patientId: pid, doctorId: fd.get('doctorId'), date: fd.get('date'), time: fd.get('time'), reason: String(fd.get('reason') || '').trim() };
        if (o.appt) Object.assign(o.appt, rec);
        else S.db.appointments.push(Object.assign({ id: S.uid(), status: 'booked', createdAt: today() }, rec));
        state.date = rec.date;
        S.save();
        toast(o.appt ? 'Appointment updated' : 'Booked ' + pName(pid) + ' for ' + fmtD(rec.date, { day: 'numeric', month: 'short' }) + ', ' + fmtT(rec.time));
      }
    });
  }

  function apptModal(id) {
    var a = find(S.db.appointments, id); if (!a) return;
    var p = patient(a.patientId), d = doctor(a.doctorId);
    var inv = S.db.invoices.find(function (i) { return i.apptId === a.id; });
    var v = S.db.visits.find(function (x) { return x.apptId === a.id; });
    var b = [];
    if (a.status === 'booked') b.push('<button type="button" class="btn primary" data-act="checkin" data-id="' + a.id + '">Check in and issue token</button>');
    if (a.status === 'booked' || a.status === 'checked-in') {
      b.push('<button type="button" class="btn' + (a.status === 'checked-in' ? ' primary' : '') + '" data-act="complete" data-id="' + a.id + '">Complete visit</button>');
      b.push('<button type="button" class="btn" data-act="edit-appt" data-id="' + a.id + '">Reschedule</button>');
      if (a.status === 'booked') b.push('<button type="button" class="btn" data-act="appt-status" data-status="no-show" data-id="' + a.id + '">Mark no-show</button>');
      b.push('<button type="button" class="btn danger" data-act="appt-status" data-status="cancelled" data-id="' + a.id + '">Cancel</button>');
    }
    if (a.status === 'cancelled' || a.status === 'no-show') b.push('<button type="button" class="btn" data-act="appt-status" data-status="booked" data-id="' + a.id + '">Restore booking</button>');
    if (inv) b.push('<button type="button" class="btn" data-act="invoice" data-id="' + inv.id + '">View invoice ' + esc(inv.no) + '</button>');
    if (p) b.push('<button type="button" class="btn ghost" data-act="open-patient" data-id="' + p.id + '">Open patient file</button>');
    modal({
      title: pName(a.patientId),
      body: '<dl class="facts"><dt>Status</dt><dd>' + pill(a.status) + '</dd><dt>When</dt><dd>' + fmtD(a.date, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + fmtT(a.time) + '</dd><dt>Doctor</dt><dd>' + esc(dName(a.doctorId)) + (d ? ' · ' + esc(d.specialty) : '') + '</dd><dt>Reason</dt><dd>' + esc(a.reason || '—') + '</dd>' +
        (p ? '<dt>Phone</dt><dd>' + esc(p.phone || '—') + '</dd>' : '') + (p && p.allergies ? '<dt>Allergies</dt><dd style="color:var(--danger)">' + esc(p.allergies) + '</dd>' : '') +
        (v ? '<dt>Diagnosis</dt><dd>' + esc(v.diagnosis) + '</dd>' : '') + '</dl><div class="m-actions">' + b.join('') + '</div>'
    });
  }

  function completeModal(id) {
    var a = find(S.db.appointments, id); if (!a) return;
    var d = doctor(a.doctorId) || { fee: 0, specialty: 'Visit' };
    var dxList = {}; S.db.visits.forEach(function (v) { dxList[v.diagnosis] = 1; });
    modal({
      title: 'Complete visit · ' + pName(a.patientId), submit: 'Complete and bill', wide: true,
      body: (patient(a.patientId) && patient(a.patientId).allergies ? '<div class="alert">Allergies: ' + esc(patient(a.patientId).allergies) + '</div>' : '') +
        '<label>Diagnosis<input name="diagnosis" required list="dx-list" placeholder="e.g. Viral fever" autocomplete="off"></label><datalist id="dx-list">' + Object.keys(dxList).map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>' +
        '<label>Clinical notes<textarea name="notes" rows="3" placeholder="Symptoms, findings, vitals"></textarea></label>' +
        '<label>Prescription<textarea name="rx" rows="3" placeholder="One medicine per line, e.g. Paracetamol 500mg · 1 tab three times daily · 3 days"></textarea></label>' +
        '<div class="grid-3f"><label>Consultation fee<input type="number" name="fee" min="0" step="any" value="' + d.fee + '"></label><label>Other charges<input type="number" name="extra" min="0" step="any" value="0"></label><label>For<input name="extraDesc" placeholder="Lab test, X-ray…"></label></div>' +
        '<div class="grid-3f"><label>Paid now<input type="number" name="paid" min="0" step="any" value="' + d.fee + '"></label><label>Method<select name="method">' + opts(METHODS) + '</select></label><label>Follow-up on<input type="date" name="followUp"></label></div>',
      onMount: function (form) {
        var el = form.elements, touched = false;
        el.paid.addEventListener('input', function () { touched = true; });
        var sync = function () { if (!touched) el.paid.value = (Number(el.fee.value) || 0) + (Number(el.extra.value) || 0); };
        el.fee.addEventListener('input', sync); el.extra.addEventListener('input', sync);
      },
      onSubmit: function (fd) {
        var fee = Number(fd.get('fee')) || 0, extra = Number(fd.get('extra')) || 0, paid = Number(fd.get('paid')) || 0;
        S.db.visits.push({ id: S.uid(), apptId: a.id, patientId: a.patientId, doctorId: a.doctorId, date: a.date, diagnosis: String(fd.get('diagnosis')).trim(), notes: String(fd.get('notes') || '').trim(), rx: String(fd.get('rx') || '').trim() });
        var items = [];
        if (fee) items.push({ desc: 'Consultation · ' + d.specialty, qty: 1, price: fee });
        if (extra) items.push({ desc: String(fd.get('extraDesc') || '').trim() || 'Other charges', qty: 1, price: extra });
        var invMsg = '';
        if (items.length) {
          var total = fee + extra;
          var inv = { id: S.uid(), no: 'INV-' + (S.db.nextInv++), apptId: a.id, patientId: a.patientId, doctorId: a.doctorId, date: today(), items: items, discount: 0,
            payments: paid > 0 ? [{ date: today(), amount: Math.min(paid, total), method: fd.get('method') }] : [] };
          S.db.invoices.push(inv); invMsg = ' · ' + inv.no + ' created';
        }
        a.status = 'completed';
        finishToken(a.id);
        var fu = fd.get('followUp'), fuMsg = '';
        if (fu && d.id) {
          var taken = {}; S.db.appointments.forEach(function (x) { if (x.doctorId === d.id && x.date === fu && x.status !== 'cancelled') taken[x.time] = 1; });
          var slot = S.slotsFor(d).find(function (t) { return !taken[t]; });
          if (slot) { S.db.appointments.push({ id: S.uid(), patientId: a.patientId, doctorId: d.id, date: fu, time: slot, reason: 'Follow-up', status: 'booked', createdAt: today() }); fuMsg = ' · follow-up booked ' + fmtD(fu, { day: 'numeric', month: 'short' }) + ', ' + fmtT(slot); }
          else fuMsg = ' · no free slot for the follow-up date';
        }
        S.save();
        toast('Visit saved' + invMsg + fuMsg);
      }
    });
  }

  function noteModal(pid) {
    if (!S.db.doctors.length) { toast('Add a doctor in Settings first'); return; }
    modal({
      title: 'Add visit note · ' + pName(pid), submit: 'Save note', wide: true,
      body: '<div class="grid-2f"><label>Doctor' + doctorSelect() + '</label><label>Date<input type="date" name="date" value="' + today() + '" required></label></div>' +
        '<label>Diagnosis<input name="diagnosis" required></label><label>Clinical notes<textarea name="notes" rows="3"></textarea></label><label>Prescription<textarea name="rx" rows="3"></textarea></label>',
      onSubmit: function (fd) {
        S.db.visits.push({ id: S.uid(), apptId: null, patientId: pid, doctorId: fd.get('doctorId'), date: fd.get('date'), diagnosis: String(fd.get('diagnosis')).trim(), notes: String(fd.get('notes') || '').trim(), rx: String(fd.get('rx') || '').trim() });
        S.save(); toast('Note added to history');
      }
    });
  }

  function patientModal(id) {
    var p = id ? patient(id) : {};
    modal({
      title: id ? 'Edit patient' : 'Add patient', submit: id ? 'Save changes' : 'Add patient',
      body: '<label>Full name<input name="fullName" value="' + esc(p.name) + '" required></label>' +
        '<div class="grid-2f"><label>Phone<input name="phone" inputmode="tel" value="' + esc(p.phone) + '"></label><label>Date of birth<input type="date" name="dob" value="' + esc(p.dob) + '" max="' + today() + '"></label></div>' +
        '<div class="grid-2f"><label>Gender<select name="gender"><option value="">—</option>' + opts(['Female', 'Male', 'Other'], p.gender) + '</select></label><label>Blood group<select name="blood"><option value="">Unknown</option>' + opts(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], p.blood) + '</select></label></div>' +
        '<label>Allergies<input name="allergies" value="' + esc(p.allergies) + '" placeholder="Leave blank if none known"></label><label>Notes<textarea name="notes" rows="2">' + esc(p.notes) + '</textarea></label>' +
        (id ? '<div><button type="button" class="btn danger sm" data-act="delete-patient" data-id="' + id + '">Delete patient and their records</button></div>' : ''),
      onSubmit: function (fd) {
        var rec = { name: String(fd.get('fullName')).trim(), phone: String(fd.get('phone') || '').trim(), dob: fd.get('dob') || '', gender: fd.get('gender') || '', blood: fd.get('blood') || '', allergies: String(fd.get('allergies') || '').trim(), notes: String(fd.get('notes') || '').trim() };
        if (!rec.name) { toast('Name is required'); return false; }
        if (id) Object.assign(p, rec);
        else { var np = Object.assign({ id: S.uid(), createdAt: today() }, rec); S.db.patients.push(np); location.hash = '#/patients/' + np.id; }
        S.save(); toast(id ? 'Patient updated' : 'Patient added');
      }
    });
  }

  function tokenModal(pid) {
    if (!S.db.doctors.length) { toast('Add a doctor in Settings first'); return; }
    modal({
      title: 'Issue waiting room token', submit: 'Issue token',
      body: patientField(pid) + '<label>See doctor' + doctorSelect() + '</label><p class="faint" style="margin:0;font-size:13px">Use this for walk-ins. Patients with an appointment get a token when you check them in.</p>',
      onMount: wirePatientField,
      onSubmit: function (fd) {
        var p = resolvePatient(fd), t = issueToken(p, fd.get('doctorId'), null);
        S.save(); toast('Token #' + t.no + ' issued to ' + pName(p));
      }
    });
  }

  function itemRowHtml(it) {
    it = it || { desc: '', qty: 1, price: 0 };
    return '<div class="item-row"><input name="desc" placeholder="Description" value="' + esc(it.desc) + '" required aria-label="Description"><input name="qty" type="number" min="1" step="1" value="' + it.qty + '" aria-label="Quantity"><input name="price" type="number" min="0" step="any" value="' + it.price + '" aria-label="Price"><button type="button" class="icon-btn" data-rm aria-label="Remove line">×</button></div>';
  }
  function invoiceFormModal(pid) {
    if (!S.db.doctors.length) { toast('Add a doctor in Settings first'); return; }
    modal({
      title: 'New invoice', submit: 'Create invoice', wide: true,
      body: patientField(pid) + '<div class="grid-2f"><label>Doctor' + doctorSelect() + '</label><label>Date<input type="date" name="date" value="' + today() + '" required></label></div>' +
        '<div><div class="row between" style="margin-bottom:6px"><b>Items</b><span class="faint" style="font-size:12px">Qty · Price</span></div><div class="stack" data-items style="gap:8px">' + itemRowHtml() + '</div>' +
        '<div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-add>+ Add line</button><div class="chips">' + S.db.services.map(function (s) { return '<button type="button" class="chip" data-svc="' + s.id + '">' + esc(s.name) + '</button>'; }).join('') + '</div></div></div>' +
        '<div class="grid-3f"><label>Discount<input type="number" name="discount" min="0" step="any" value="0"></label><label>Paid now<input type="number" name="paid" min="0" step="any" value="0"></label><label>Method<select name="method">' + opts(METHODS) + '</select></label></div>' +
        '<div class="totals"><span class="muted">Total</span><span class="big num" data-total>' + money(0) + '</span></div>',
      onMount: function (form) {
        wirePatientField(form);
        var box = form.querySelector('[data-items]');
        var recalc = function () {
          var rows = box.querySelectorAll('.item-row'), t = 0;
          rows.forEach(function (r) { t += (Number(r.querySelector('[name=qty]').value) || 0) * (Number(r.querySelector('[name=price]').value) || 0); });
          t = Math.max(0, t - (Number(form.elements.discount.value) || 0));
          form.querySelector('[data-total]').textContent = money(t);
        };
        form.addEventListener('input', recalc);
        form.addEventListener('click', function (e) {
          if (e.target.closest('[data-add]')) box.insertAdjacentHTML('beforeend', itemRowHtml());
          var rm = e.target.closest('[data-rm]'); if (rm && box.children.length > 1) rm.parentElement.remove();
          var sv = e.target.closest('[data-svc]');
          if (sv) {
            var s = find(S.db.services, sv.dataset.svc), first = box.querySelector('.item-row');
            if (box.children.length === 1 && !first.querySelector('[name=desc]').value) first.remove();
            box.insertAdjacentHTML('beforeend', itemRowHtml({ desc: s.name, qty: 1, price: s.price }));
          }
          recalc();
        });
      },
      onSubmit: function (fd) {
        var desc = fd.getAll('desc'), qty = fd.getAll('qty'), price = fd.getAll('price');
        var items = desc.map(function (d, i) { return { desc: String(d).trim(), qty: Math.max(1, Number(qty[i]) || 1), price: Math.max(0, Number(price[i]) || 0) }; }).filter(function (x) { return x.desc; });
        if (!items.length) { toast('Add at least one item'); return false; }
        var pid2 = resolvePatient(fd);
        var inv = { id: S.uid(), no: 'INV-' + (S.db.nextInv++), apptId: null, patientId: pid2, doctorId: fd.get('doctorId'), date: fd.get('date'), items: items, discount: Math.max(0, Number(fd.get('discount')) || 0), payments: [] };
        var paid = Math.min(Number(fd.get('paid')) || 0, invTotal(inv));
        if (paid > 0) inv.payments.push({ date: today(), amount: paid, method: fd.get('method') });
        S.db.invoices.push(inv); S.save(); toast(inv.no + ' created');
        setTimeout(function () { invoiceModal(inv.id); }, 0);
      }
    });
  }

  function invoiceModal(id) {
    var i = find(S.db.invoices, id); if (!i) return;
    var bal = invBal(i), st = invStatus(i);
    modal({
      title: 'Invoice ' + i.no, wide: true, submit: 'Record payment', onSubmit: bal > 0 ? function (fd) {
        var amt = Number(fd.get('amount')) || 0;
        if (amt <= 0) { toast('Enter an amount'); return false; }
        i.payments.push({ date: today(), amount: Math.min(amt, bal), method: fd.get('method') });
        S.save(); toast('Payment of ' + money(Math.min(amt, bal)) + ' recorded');
        setTimeout(function () { invoiceModal(i.id); }, 0);
      } : null,
      body: '<div class="row between"><div><b>' + esc(pName(i.patientId)) + '</b><div class="muted">' + fmtD(i.date) + ' · ' + esc(dName(i.doctorId)) + '</div></div>' + pill(st) + '</div>' +
        '<div class="table-wrap"><table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead><tbody>' +
        i.items.map(function (x) { return '<tr><td>' + esc(x.desc) + '</td><td class="r">' + x.qty + '</td><td class="r num">' + money(x.price) + '</td><td class="r num">' + money(x.qty * x.price) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
        '<div class="totals"><span class="muted">Subtotal</span><span class="num">' + money(invSub(i)) + '</span>' + (i.discount ? '<span class="muted">Discount</span><span class="num">−' + money(i.discount) + '</span>' : '') +
        '<span>Total</span><span class="num"><b>' + money(invTotal(i)) + '</b></span><span class="muted">Paid</span><span class="num">' + money(invPaid(i)) + '</span><span>Balance due</span><span class="big num">' + money(bal) + '</span></div>' +
        (i.payments.length ? '<div><b>Payments</b><div class="list">' + i.payments.map(function (p) { return '<div class="li"><div class="grow"><div class="meta">' + fmtD(p.date) + ' · ' + esc(p.method) + '</div></div><span class="num">' + money(p.amount) + '</span></div>'; }).join('') + '</div></div>' : '') +
        (bal > 0 ? '<div class="grid-2f"><label>Payment amount<input type="number" name="amount" min="0" step="any" value="' + bal + '"></label><label>Method<select name="method">' + opts(METHODS) + '</select></label></div>' : '') +
        '<div class="m-actions"><button type="button" class="btn" data-act="print" data-id="' + i.id + '">Print receipt</button><button type="button" class="btn ghost" data-act="open-patient" data-id="' + i.patientId + '">Open patient file</button><button type="button" class="btn danger" data-act="delete-invoice" data-id="' + i.id + '" style="margin-left:auto">Delete</button></div>'
    });
  }

  function printInvoice(id) {
    var i = find(S.db.invoices, id); if (!i) return;
    var c = S.db.clinic, p = patient(i.patientId);
    document.getElementById('print-root').innerHTML = '<div class="inv-print"><div style="display:flex;justify-content:space-between;gap:20px"><div><h1>' + esc(c.name) + '</h1><div>' + esc(c.address) + '</div><div>' + esc([c.phone, c.email].filter(Boolean).join(' · ')) + '</div></div>' +
      '<div style="text-align:right"><h1>Receipt</h1><div>' + esc(i.no) + '</div><div>' + fmtD(i.date) + '</div><div><b>' + (LABEL[invStatus(i)]).toUpperCase() + '</b></div></div></div><hr>' +
      '<div><b>Patient:</b> ' + esc(pName(i.patientId)) + (p && p.phone ? ' · ' + esc(p.phone) : '') + '<br><b>Doctor:</b> ' + esc(dName(i.doctorId)) + '</div>' +
      '<table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead><tbody>' + i.items.map(function (x) { return '<tr><td>' + esc(x.desc) + '</td><td class="r">' + x.qty + '</td><td class="r">' + money(x.price) + '</td><td class="r">' + money(x.qty * x.price) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<div style="margin-left:auto;max-width:280px" class="totals"><span>Subtotal</span><span>' + money(invSub(i)) + '</span>' + (i.discount ? '<span>Discount</span><span>−' + money(i.discount) + '</span>' : '') + '<span><b>Total</b></span><span><b>' + money(invTotal(i)) + '</b></span><span>Paid</span><span>' + money(invPaid(i)) + '</span><span><b>Balance</b></span><span><b>' + money(invBal(i)) + '</b></span></div>' +
      '<p style="margin-top:40px;text-align:center">Thank you. Get well soon.</p></div>';
    window.print();
  }

  function doctorModal(id) {
    var d = id ? doctor(id) : { name: '', specialty: '', color: '#1f7a68', start: '09:00', end: '17:00', slot: 30, fee: 1500 };
    modal({
      title: id ? 'Edit doctor' : 'Add doctor', submit: id ? 'Save changes' : 'Add doctor',
      body: '<div class="grid-2f"><label>Name<input name="docName" value="' + esc(d.name) + '" placeholder="Dr. …" required></label><label>Specialty<input name="specialty" value="' + esc(d.specialty) + '" required></label></div>' +
        '<div class="grid-3f"><label>Starts<input type="time" name="start" value="' + d.start + '" required></label><label>Ends<input type="time" name="end" value="' + d.end + '" required></label><label>Slot (minutes)<input type="number" name="slot" min="5" max="240" value="' + d.slot + '" required></label></div>' +
        '<div class="grid-2f"><label>Consultation fee<input type="number" name="fee" min="0" step="any" value="' + d.fee + '"></label><label>Calendar colour<input type="color" name="color" value="' + esc(d.color) + '"></label></div>' +
        (id ? '<div><button type="button" class="btn danger sm" data-act="delete-doctor" data-id="' + id + '">Remove doctor</button></div>' : ''),
      onSubmit: function (fd) {
        var rec = { name: String(fd.get('docName')).trim(), specialty: String(fd.get('specialty')).trim(), start: fd.get('start'), end: fd.get('end'), slot: Math.max(5, Number(fd.get('slot')) || 30), fee: Number(fd.get('fee')) || 0, color: fd.get('color') };
        if (S.toMin(rec.end) <= S.toMin(rec.start)) { toast('End time must be after start time'); return false; }
        if (id) Object.assign(d, rec); else S.db.doctors.push(Object.assign({ id: S.uid() }, rec));
        S.save(); toast(id ? 'Doctor updated' : 'Doctor added');
      }
    });
  }

  function serviceModal(id) {
    var s = id ? find(S.db.services, id) : { name: '', price: 0 };
    modal({
      title: id ? 'Edit service' : 'Add service', submit: 'Save',
      body: '<div class="grid-2f"><label>Service<input name="svcName" value="' + esc(s.name) + '" required></label><label>Price<input type="number" name="price" min="0" step="any" value="' + s.price + '"></label></div>' +
        (id ? '<div><button type="button" class="btn danger sm" data-act="delete-service" data-id="' + id + '">Delete service</button></div>' : ''),
      onSubmit: function (fd) {
        var rec = { name: String(fd.get('svcName')).trim(), price: Number(fd.get('price')) || 0 };
        if (id) Object.assign(s, rec); else S.db.services.push(Object.assign({ id: S.uid() }, rec));
        S.save();
      }
    });
  }

  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }

  // ---------- actions ----------
  var acts = {
    menu: function () { var s = document.getElementById('side'); s.classList.add('open'); var sc = document.createElement('div'); sc.className = 'scrim'; sc.addEventListener('click', closeMenu); document.body.appendChild(sc); },
    theme: function () {
      var t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = t;
      try { localStorage.setItem('clinicos-theme', t); } catch (e) { /* ignore */ }
      render();
    },
    'new-appt': function (d) { bookModal({ patientId: d.patient }); },
    book: function (d) { bookModal({ doctorId: d.doc, time: d.time, date: state.date }); },
    'edit-appt': function (d) { bookModal({ appt: find(S.db.appointments, d.id) }); },
    appt: function (d) { apptModal(d.id); },
    'goto-today': function () { state.date = today(); location.hash = '#/appointments'; },
    day: function (d) { var n = Number(d.delta); state.date = n === 0 ? today() : S.ymd(S.addDays(new Date(state.date + 'T00:00'), n)); render(); },
    checkin: function (d) {
      var a = find(S.db.appointments, d.id); a.status = 'checked-in';
      var t = issueToken(a.patientId, a.doctorId, a.id); S.save(); closeModal();
      toast(pName(a.patientId) + ' checked in · token #' + t.no);
    },
    complete: function (d) { completeModal(d.id); },
    'appt-status': function (d) {
      var a = find(S.db.appointments, d.id), go = function () { a.status = d.status; if (d.status !== 'booked') finishToken(a.id); S.save(); closeModal(); toast('Appointment ' + LABEL[d.status].toLowerCase()); };
      if (d.status === 'cancelled') confirmBox('Cancel appointment?', pName(a.patientId) + ', ' + fmtD(a.date) + ' at ' + fmtT(a.time) + '. The slot becomes free again.', 'Cancel appointment', go); else go();
    },
    'new-patient': function () { patientModal(); },
    'edit-patient': function (d) { patientModal(d.id); },
    'open-patient': function (d) { closeModal(); location.hash = '#/patients/' + d.id; },
    'delete-patient': function (d) {
      confirmBox('Delete patient?', 'This permanently removes ' + pName(d.id) + ' with their appointments, visit history and invoices.', 'Delete permanently', function () {
        var db = S.db, keep = function (x) { return x.patientId !== d.id; };
        db.patients = db.patients.filter(function (p) { return p.id !== d.id; });
        db.appointments = db.appointments.filter(keep); db.visits = db.visits.filter(keep); db.invoices = db.invoices.filter(keep);
        S.queueToday().tokens = S.queueToday().tokens.filter(keep);
        S.save(); location.hash = '#/patients'; toast('Patient deleted');
      });
    },
    'add-note': function (d) { noteModal(d.id); },
    'new-token': function (d) { tokenModal(d.patient); },
    'call-next': function (d) {
      var q = S.queueToday();
      q.tokens.forEach(function (t) { if (t.doctorId === d.doc && t.status === 'serving') t.status = 'done'; });
      var next = q.tokens.filter(function (t) { return t.doctorId === d.doc && t.status === 'waiting'; }).sort(function (a, b) { return a.no - b.no; })[0];
      if (next) { next.status = 'serving'; next.calledAt = Date.now(); toast('Calling #' + next.no + ' · ' + pName(next.patientId)); }
      S.save();
    },
    token: function (d) { var t = S.queueToday().tokens.find(function (x) { return x.no === Number(d.no); }); if (t) { t.status = d.op; S.save(); } },
    'new-invoice': function (d) { invoiceFormModal(d.patient); },
    invoice: function (d) { invoiceModal(d.id); },
    'bill-unpaid': function () { state.bill = 'unpaid'; location.hash = '#/billing'; },
    'bill-tab': function (d) { state.bill = d.tab; render(); },
    print: function (d) { printInvoice(d.id); },
    'delete-invoice': function (d) {
      var i = find(S.db.invoices, d.id);
      confirmBox('Delete invoice ' + i.no + '?', 'Payments recorded on it will also be removed from your reports.', 'Delete invoice', function () {
        S.db.invoices = S.db.invoices.filter(function (x) { return x.id !== d.id; }); S.save(); toast('Invoice deleted');
      });
    },
    'export-csv': function () {
      var m = state.month, rows = [['Invoice', 'Date', 'Patient', 'Doctor', 'Total', 'Paid', 'Balance', 'Status']];
      S.db.invoices.filter(function (i) { return i.date.slice(0, 7) === m; }).sort(function (a, b) { return a.date.localeCompare(b.date); }).forEach(function (i) {
        rows.push([i.no, i.date, pName(i.patientId), dName(i.doctorId), invTotal(i), invPaid(i), invBal(i), LABEL[invStatus(i)]]);
      });
      download('clinicos-invoices-' + m + '.csv', rows.map(function (r) { return r.map(csvCell).join(','); }).join('\n'), 'text/csv');
    },
    'edit-doctor': function (d) { doctorModal(d.id); },
    'delete-doctor': function (d) {
      var used = S.db.appointments.some(function (a) { return a.doctorId === d.id && (a.status === 'booked' || a.status === 'checked-in'); });
      if (used) { toast('Reschedule or cancel this doctor’s open appointments first'); return; }
      confirmBox('Remove ' + dName(d.id) + '?', 'Past visits and invoices stay in your records.', 'Remove doctor', function () {
        S.db.doctors = S.db.doctors.filter(function (x) { return x.id !== d.id; }); S.save(); toast('Doctor removed');
      });
    },
    'edit-service': function (d) { serviceModal(d.id); },
    'delete-service': function (d) { S.db.services = S.db.services.filter(function (x) { return x.id !== d.id; }); S.save(); closeModal(); },
    backup: function () { download('clinicos-backup-' + today() + '.json', JSON.stringify(S.db, null, 2), 'application/json'); toast('Backup downloaded'); },
    'reset-demo': function () { confirmBox('Reload demo data?', 'This replaces everything in this browser with the sample clinic.', 'Reload demo', function () { S.resetDemo(); state.date = today(); location.hash = '#/dashboard'; toast('Demo data loaded'); }); },
    erase: function () { confirmBox('Erase everything?', 'Patients, appointments, visits and invoices are deleted. Your clinic profile, doctors and services are reset to defaults you can edit. Download a backup first if you need it.', 'Erase all data', function () { S.eraseAll(); location.hash = '#/settings'; toast('All records erased'); }); }
  };
  function closeMenu() { document.getElementById('side').classList.remove('open'); var sc = document.querySelector('.scrim'); if (sc) sc.remove(); }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    var fn = acts[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el.dataset, el); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeModal(); closeMenu(); } });
  document.addEventListener('input', function (e) {
    var k = e.target.dataset && e.target.dataset.input;
    if (k === 'patients') { state.q = e.target.value; document.getElementById('ptbody').innerHTML = patientRows(); }
    if (k === 'billing') { state.billQ = e.target.value; document.getElementById('btbody').innerHTML = billingRows(); }
  });
  document.addEventListener('change', function (e) {
    var k = e.target.dataset && e.target.dataset.change;
    if (k === 'date' && e.target.value) { state.date = e.target.value; render(); }
    if (k === 'month' && e.target.value) { state.month = e.target.value; render(); }
    if (k === 'restore' && e.target.files[0]) {
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var d = JSON.parse(reader.result);
          if (!d || !Array.isArray(d.patients) || !Array.isArray(d.doctors) || !Array.isArray(d.invoices) || !d.clinic) throw new Error('bad');
          ['appointments', 'visits', 'services'].forEach(function (key) { if (!Array.isArray(d[key])) d[key] = []; });
          if (!d.nextInv) d.nextInv = 1001 + d.invoices.length;
          S.replace(d); toast('Backup restored · ' + d.patients.length + ' patients');
        } catch (err) { toast('That file is not a ClinicOS backup'); }
      };
      reader.readAsText(e.target.files[0]);
      e.target.value = '';
    }
  });
  document.addEventListener('submit', function (e) {
    if (e.target.dataset.form !== 'clinic') return;
    e.preventDefault();
    var fd = new FormData(e.target), c = S.db.clinic;
    c.name = String(fd.get('clinicName')).trim() || c.name; c.address = String(fd.get('address') || '').trim(); c.phone = String(fd.get('phone') || '').trim();
    c.email = String(fd.get('email') || '').trim(); c.currency = String(fd.get('currency') || '').trim();
    S.save(); toast('Clinic profile saved');
  });

  // ---------- router ----------
  var TITLES = { dashboard: 'Dashboard', appointments: 'Appointments', patients: 'Patients', queue: 'Queue', billing: 'Billing', reports: 'Reports', settings: 'Settings' };
  function render() {
    var parts = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/');
    var route = TITLES[parts[0]] ? parts[0] : 'dashboard';
    var html;
    if (route === 'patients' && parts[1]) html = vPatient(parts[1]);
    else html = ({ dashboard: vDashboard, appointments: vAppointments, patients: vPatients, queue: vQueue, billing: vBilling, reports: vReports, settings: vSettings })[route]();
    // Keep the search box focused while its results re-render after a save from another tab.
    var active = document.activeElement, key = active && active.dataset && active.dataset.input, pos = key ? active.selectionStart : 0;
    main.innerHTML = html;
    if (key) { var again = main.querySelector('[data-input="' + key + '"]'); if (again) { again.focus(); again.setSelectionRange(pos, pos); } }
    renderNav(route);
    document.getElementById('top-title').textContent = TITLES[route];
    document.title = TITLES[route] + ' · ClinicOS';
  }
  var lastRoute = '';
  window.addEventListener('hashchange', function () { closeMenu(); closeModal(); if (location.hash !== lastRoute) { lastRoute = location.hash; window.scrollTo(0, 0); } render(); });
  S.on(render);
  // Refresh waiting times and "now" every minute.
  setInterval(function () { if (!document.getElementById('modal-root').children.length) render(); }, 60000);
  lastRoute = location.hash;
  render();
})();
