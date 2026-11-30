/* InvoiceFlow app: routing, views, actions. */
(function () {
  const IF = window.IF;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let S = IF.load();
  const save = () => IF.save(S);
  const money = n => IF.money(n, S.settings.currency);
  const client = id => S.clients.find(c => c.id === id);
  const project = id => S.projects.find(p => p.id === id);
  const invoice = id => S.invoices.find(i => i.id === id);
  const sum = (arr, f) => arr.reduce((s, x) => s + (f ? f(x) : x), 0);
  const T = () => IF.today();

  /* ---------- icons ---------- */
  const P = {
    dash: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
    inv: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    play: '<path d="M7 4v16l13-8z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    pdf: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    dollar: '<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>'
  };
  const icon = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

  /* ---------- shell ---------- */
  const NAV = [
    ['dashboard', 'Dashboard', 'dash'], ['invoices', 'Invoices', 'inv'], ['clients', 'Clients', 'users'],
    ['projects', 'Projects', 'folder'], ['time', 'Time', 'clock'], ['recurring', 'Recurring', 'repeat'], ['settings', 'Settings', 'gear']
  ];
  $('#nav').innerHTML = NAV.map(([k, l, i]) => `<a href="#/${k}" data-nav="${k}">${icon(i)}<span>${l}</span></a>`).join('');

  const pill = st => `<span class="pill st-${st}">${IF.STATUS_LABEL[st]}</span>`;
  const empty = (title, text, action) => `<div class="empty"><strong>${title}</strong><p>${text}</p>${action || ''}</div>`;
  const initials = s => (s || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const avatar = c => `<span class="avatar" style="--h:${[...(c.name || '')].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360}">${esc(initials(c.name))}</span>`;
  const dueText = inv => {
    const st = IF.status(inv), d = IF.diffDays(T(), inv.dueDate);
    if (st === 'paid') { const last = (inv.payments || []).map(p => p.date).sort().pop(); return last ? `Paid ${IF.fmtDate(last)}` : 'Paid'; }
    if (st === 'draft' || st === 'void') return `Due ${IF.fmtDate(inv.dueDate)}`;
    if (d < 0) return `<span class="bad">${-d} day${d === -1 ? '' : 's'} overdue</span>`;
    if (d === 0) return '<span class="warn">Due today</span>';
    return `Due in ${d} day${d === 1 ? '' : 's'}`;
  };

  /* ---------- toast, modal, confirm ---------- */
  let toastT;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2600);
  }

  let modalSubmit = null;
  function modal({ title, body, submit = 'Save', onSubmit, wide, danger, onOpen }) {
    modalSubmit = onSubmit;
    $('#modal-root').innerHTML = `
      <div class="backdrop" data-act="modal-close"></div>
      <form class="modal ${wide ? 'wide' : ''}" id="modal-form" novalidate role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header><h2 id="modal-title">${title}</h2><button type="button" class="icon-btn" data-act="modal-close" aria-label="Close">${icon('x')}</button></header>
        <div class="modal-body">${body}</div>
        <footer><span class="form-err" id="modal-err"></span><button type="button" class="btn ghost" data-act="modal-close">Cancel</button>${submit ? `<button class="btn ${danger ? 'danger' : 'primary'}" type="submit">${submit}</button>` : ''}</footer>
      </form>`;
    document.body.classList.add('modal-open');
    const f = $('#modal-form');
    if (onOpen) onOpen(f);
    const first = f.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea');
    if (first) setTimeout(() => first.focus(), 30);
  }
  function closeModal() { $('#modal-root').innerHTML = ''; document.body.classList.remove('modal-open'); modalSubmit = null; }
  function modalError(msg) { const e = $('#modal-err'); if (e) e.textContent = msg; }
  document.addEventListener('submit', e => {
    if (e.target.id !== 'modal-form') return;
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    $$('input[type=checkbox]', e.target).forEach(c => { if (c.name && !c.name.endsWith('[]')) data[c.name] = c.checked; });
    if (modalSubmit && modalSubmit(data, e.target) === false) return;
    closeModal();
  });
  function confirmBox(title, text, label, fn, danger = true) {
    modal({ title, body: `<p class="lead-p">${text}</p>`, submit: label, danger, onSubmit: () => { fn(); } });
  }

  /* ---------- tooltip ---------- */
  const tip = $('#tip');
  document.addEventListener('mouseover', e => {
    const el = e.target.closest('[data-tip]');
    if (!el) { tip.classList.remove('show'); return; }
    tip.innerHTML = el.dataset.tip; tip.classList.add('show');
    const r = el.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.top = (r.top - tip.offsetHeight - 8 + window.scrollY) + 'px';
  });

  /* ---------- theme ---------- */
  function applyThemeBtn() {
    const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    $('#themeBtn').innerHTML = `${icon(dark ? 'sun' : 'moon')}<span>${dark ? 'Light' : 'Dark'} mode</span>`;
    return dark;
  }

  /* ---------- router ---------- */
  function route() {
    const h = location.hash.replace(/^#\/?/, '') || 'dashboard';
    const [path, qs] = h.split('?');
    return { parts: path.split('/').filter(Boolean), q: new URLSearchParams(qs || '') };
  }
  let lastPath = '';
  function render() {
    const { parts, q } = route();
    const [sec, id, sub] = parts;
    $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.nav === sec));
    document.body.classList.remove('nav-open');
    const v = $('#view');
    let html;
    if (sec === 'invoices' && id === 'new') html = viewEditor('invoice', null, q);
    else if (sec === 'invoices' && id && sub === 'edit') html = viewEditor('invoice', id, q);
    else if (sec === 'invoices' && id) html = viewInvoice(id);
    else if (sec === 'recurring' && id === 'new') html = viewEditor('recurring', null, q);
    else if (sec === 'recurring' && id && sub === 'edit') html = viewEditor('recurring', id, q);
    else if (sec === 'clients' && id) html = viewClient(id);
    else html = ({ dashboard: viewDashboard, invoices: viewInvoices, clients: viewClients, projects: viewProjects, time: viewTime, recurring: viewRecurring, settings: viewSettings }[sec] || viewDashboard)(q);
    v.innerHTML = html;
    const p = parts.join('/');
    if (p !== lastPath) { window.scrollTo(0, 0); lastPath = p; }
    renderTimerChip();
    if (after) { const f = after; after = null; f(); }
  }
  let after = null;
  window.addEventListener('hashchange', render);
  const go = h => { if (location.hash === h) render(); else location.hash = h; };

  /* ---------- running timer ---------- */
  function elapsedMin() { return S.timer ? (Date.now() - S.timer.startedAt) / 60000 : 0; }
  function clock(min) { const s = Math.floor(min * 60); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
  function renderTimerChip() {
    const el = $('#timer-chip');
    if (!S.timer) { el.hidden = true; return; }
    const p = project(S.timer.projectId);
    el.hidden = false;
    el.innerHTML = `<a href="#/time"><span class="dot"></span><span data-elapsed>${clock(elapsedMin())}</span><small>${esc(p ? p.name : 'Timer')}</small></a><button class="icon-btn sm" data-act="timer-stop" aria-label="Stop timer">${icon('stop')}</button>`;
  }
  setInterval(() => { if (S.timer) $$('[data-elapsed]').forEach(e => (e.textContent = clock(elapsedMin()))); }, 1000);
  function stopTimer() {
    if (!S.timer) return;
    const min = Math.max(1, Math.round(elapsedMin()));
    const p = project(S.timer.projectId);
    S.time.push({ id: IF.uid(), projectId: S.timer.projectId, desc: S.timer.desc || 'Work session', date: IF.toISO(new Date(S.timer.startedAt)), minutes: min, billable: S.timer.billable !== false, invoiceId: null });
    S.timer = null; save();
    toast(`Logged ${IF.hm(min)} to ${p ? p.name : 'project'}`);
  }

  /* ---------- shared data helpers ---------- */
  const allPayments = () => S.invoices.filter(i => i.status !== 'void').flatMap(i => (i.payments || []).map(p => ({ ...p, inv: i })));
  const unbilled = filterFn => S.time.filter(t => t.billable && !t.invoiceId && (!filterFn || filterFn(t)));
  const timeValue = t => { const p = project(t.projectId); return (t.minutes / 60) * (p ? p.rate || 0 : 0); };
  const clientStats = c => {
    const invs = S.invoices.filter(i => i.clientId === c.id && !['draft', 'void'].includes(i.status));
    const pids = new Set(S.projects.filter(p => p.clientId === c.id).map(p => p.id));
    const ub = unbilled(t => pids.has(t.projectId));
    return {
      billed: sum(invs, i => IF.totals(i).total), paid: sum(invs, i => IF.totals(i).paid),
      outstanding: sum(invs.filter(IF.isOpen), i => IF.totals(i).balance),
      overdue: invs.filter(i => IF.status(i) === 'overdue').length,
      ubMin: sum(ub, t => t.minutes), ubVal: sum(ub, timeValue), count: invs.length
    };
  };
  const clientOptions = (sel, blank = 'Choose a client…') => `<option value="">${blank}</option>` + [...S.clients].sort((a, b) => a.name.localeCompare(b.name)).map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const projectOptions = (sel, all) => {
    const groups = S.clients.map(c => {
      const ps = S.projects.filter(p => p.clientId === c.id && (all || p.status !== 'archived' || p.id === sel));
      return ps.length ? `<optgroup label="${esc(c.name)}">${ps.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>` : '';
    }).join('');
    return `<option value="">Choose a project…</option>${groups}`;
  };

  /* =========================================================
     DASHBOARD
     ========================================================= */
  function viewDashboard() {
    const today = T(), ym = today.slice(0, 7), yr = today.slice(0, 4);
    const prevYm = IF.addMonths(ym + '-01', -1).slice(0, 7);
    const pays = allPayments();
    const mInc = sum(pays.filter(p => p.date.startsWith(ym)), p => p.amount);
    const pInc = sum(pays.filter(p => p.date.startsWith(prevYm)), p => p.amount);
    const yInc = sum(pays.filter(p => p.date.startsWith(yr)), p => p.amount);
    const open = S.invoices.filter(IF.isOpen);
    const outstanding = sum(open, i => IF.totals(i).balance);
    const overdue = open.filter(i => IF.status(i) === 'overdue').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const overdueAmt = sum(overdue, i => IF.totals(i).balance);
    const ub = unbilled();
    const ubMin = sum(ub, t => t.minutes), ubVal = sum(ub, timeValue);
    const delta = pInc ? Math.round((mInc - pInc) / pInc * 100) : null;
    const hasData = S.invoices.length || S.clients.length;

    // 12-month chart
    const months = [];
    for (let i = 11; i >= 0; i--) months.push(IF.addMonths(ym + '-01', -i).slice(0, 7));
    const inc = months.map(k => sum(pays.filter(p => p.date.startsWith(k)), p => p.amount));
    const billed = months.map(k => sum(S.invoices.filter(i => !['draft', 'void'].includes(i.status) && i.issueDate.startsWith(k)), i => IF.totals(i).total));
    const max = Math.max(1000, ...inc, ...billed);
    const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(max))); const n = [1, 2, 2.5, 5, 10].find(f => f * p >= max) * p; return n; })();
    const narrow = window.innerWidth < 640, W = narrow ? 400 : 720, H = narrow ? 210 : 230, pl = narrow ? 40 : 52, pb = 26, pt = 10, cw = (W - pl) / 12, bw = Math.min(30, cw * 0.5);
    const y = v => pt + (H - pt - pb) * (1 - v / nice);
    const grid = [0, 0.5, 1].map(f => `<line x1="${pl}" x2="${W}" y1="${y(nice * f)}" y2="${y(nice * f)}" class="gl"/><text x="${pl - 8}" y="${y(nice * f) + 4}" class="ax" text-anchor="end">${esc(IF.compact(nice * f, S.settings.currency))}</text>`).join('');
    const bars = months.map((k, i) => {
      const x = pl + cw * i + cw / 2, h = (H - pt - pb) * inc[i] / nice, cur = k === ym;
      const label = IF.parse(k + '-01').toLocaleDateString(undefined, { month: 'short' });
      const tipTxt = `<b>${IF.parse(k + '-01').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><br>Received ${esc(money(inc[i]))}<br>Invoiced ${esc(money(billed[i]))}`;
      return `<g class="bar ${cur ? 'cur' : ''}" data-tip="${esc(tipTxt)}"><rect x="${x - cw / 2}" y="${pt}" width="${cw}" height="${H - pt - pb}" class="hit"/>
        <rect x="${x - bw / 2}" y="${y(inc[i])}" width="${bw}" height="${Math.max(h, inc[i] ? 2 : 0)}" rx="4" class="b"/>
        <text x="${x}" y="${H - 6}" class="ax" text-anchor="middle">${esc(label)}</text></g>`;
    }).join('');
    const line = billed.map((v, i) => `${i ? 'L' : 'M'}${pl + cw * i + cw / 2},${y(v)}`).join('');
    const dots = billed.map((v, i) => `<circle cx="${pl + cw * i + cw / 2}" cy="${y(v)}" r="3" class="ld"/>`).join('');

    // Top clients, trailing 12 months
    const since = months[0] + '-01';
    const byClient = {};
    pays.filter(p => p.date >= since).forEach(p => (byClient[p.inv.clientId] = (byClient[p.inv.clientId] || 0) + p.amount));
    const top = Object.entries(byClient).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const topMax = top.length ? top[0][1] : 1;
    const totalTop = sum(Object.values(byClient));

    const dueSoon = open.filter(i => IF.status(i) !== 'overdue' && i.dueDate <= IF.addDays(today, 14)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const upcoming = S.recurring.filter(r => r.active && !IF.recurringDone(r)).map(r => ({ r, d: IF.nextRun(r) })).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 4);
    const drafts = S.invoices.filter(i => i.status === 'draft');

    return `
      <div class="page-head"><div><h1>Dashboard</h1><p class="sub">${IF.fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
        <div class="actions"><a class="btn ghost" href="#/time">${icon('clock')}Track time</a><a class="btn primary" href="#/invoices/new">${icon('plus')}New invoice</a></div></div>
      ${!hasData ? empty('Welcome to InvoiceFlow', 'Add your business details in Settings, create a client, then send your first invoice.', '<div class="btn-row" style="justify-content:center"><a class="btn primary" href="#/clients">Add a client</a><button class="btn ghost" data-act="demo">Explore with demo data</button></div>') : ''}
      <section class="kpis">
        <div class="kpi"><span class="k-label">Received this month</span><strong>${money(mInc)}</strong><span class="k-sub">${delta === null ? '&nbsp;' : `<span class="${delta >= 0 ? 'ok' : 'bad'}">${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}%</span> vs last month`}</span></div>
        <div class="kpi"><span class="k-label">Received in ${yr}</span><strong>${money(yInc)}</strong><span class="k-sub">${pays.filter(p => p.date.startsWith(yr)).length} payments</span></div>
        <a class="kpi link" href="#/invoices?f=open"><span class="k-label">Outstanding</span><strong>${money(outstanding)}</strong><span class="k-sub">${open.length} open invoice${open.length === 1 ? '' : 's'}</span></a>
        <a class="kpi link ${overdue.length ? 'alert' : ''}" href="#/invoices?f=overdue"><span class="k-label">Overdue</span><strong>${money(overdueAmt)}</strong><span class="k-sub">${overdue.length ? `${overdue.length} invoice${overdue.length === 1 ? '' : 's'} past due` : 'Nothing overdue'}</span></a>
        <a class="kpi link" href="#/time?f=unbilled"><span class="k-label">Unbilled time</span><strong>${money(ubVal)}</strong><span class="k-sub">${IF.hours(ubMin)} hrs ready to invoice</span></a>
      </section>
      <section class="grid-2">
        <div class="card span-2">
          <div class="card-head"><h2>Income, last 12 months</h2><div class="legend"><span><i class="sw b"></i>Received</span><span><i class="sw l"></i>Invoiced</span></div></div>
          <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly income for the last 12 months">${grid}${bars}<path d="${line}" class="ln"/>${dots}</svg>
        </div>
        <div class="card">
          <div class="card-head"><h2>Needs attention</h2>${overdue.length ? `<span class="count bad">${overdue.length}</span>` : ''}</div>
          ${overdue.length || drafts.length ? `<ul class="list">${overdue.slice(0, 5).map(i => { const c = client(i.clientId); return `<li><a href="#/invoices/${i.id}" class="li-main"><strong>${esc(c ? c.name : '—')}</strong><span>${esc(i.number)} · ${dueText(i)}</span></a><span class="li-amt">${money(IF.totals(i).balance)}</span><button class="btn xs ghost" data-act="remind" data-id="${i.id}" title="Email a reminder">${icon('mail')}Remind</button></li>`; }).join('')}
            ${drafts.slice(0, 3).map(i => { const c = client(i.clientId); return `<li><a href="#/invoices/${i.id}" class="li-main"><strong>${esc(c ? c.name : '—')}</strong><span>${esc(i.number)} · Draft not sent</span></a><span class="li-amt">${money(IF.totals(i).total)}</span><button class="btn xs ghost" data-act="mark-sent" data-id="${i.id}">${icon('send')}Send</button></li>`; }).join('')}</ul>`
        : '<p class="muted pad">All caught up. No overdue invoices or unsent drafts.</p>'}
        </div>
        <div class="card">
          <div class="card-head"><h2>Top clients</h2><span class="muted sm">Last 12 months</span></div>
          ${top.length ? `<ul class="hbars">${top.map(([cid, v]) => { const c = client(cid); return `<li><a href="#/clients/${cid}">${esc(c ? c.name : 'Deleted client')}</a><span class="num">${money(v)} <small>${Math.round(v / totalTop * 100)}%</small></span><div class="track"><div style="width:${v / topMax * 100}%"></div></div></li>`; }).join('')}</ul>` : '<p class="muted pad">Payments you record will show up here.</p>'}
        </div>
        <div class="card">
          <div class="card-head"><h2>Coming up</h2></div>
          ${dueSoon.length || upcoming.length ? `<ul class="list">${dueSoon.slice(0, 4).map(i => { const c = client(i.clientId); return `<li><a href="#/invoices/${i.id}" class="li-main"><strong>${esc(c ? c.name : '—')}</strong><span>${esc(i.number)} · ${dueText(i)}</span></a><span class="li-amt">${money(IF.totals(i).balance)}</span></li>`; }).join('')}
            ${upcoming.map(({ r, d }) => { const c = client(r.clientId); return `<li><a href="#/recurring" class="li-main"><strong>${esc(c ? c.name : '—')}</strong><span>${icon('repeat', 'xs')} ${esc(r.name || 'Recurring')} · issues ${IF.fmtDate(d, { day: 'numeric', month: 'short' })}</span></a><span class="li-amt">${money(IF.totals(r).total)}</span></li>`; }).join('')}</ul>`
        : '<p class="muted pad">Nothing due in the next two weeks.</p>'}
        </div>
        <div class="card">
          <div class="card-head"><h2>Recent payments</h2></div>
          ${pays.length ? `<ul class="list">${[...pays].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map(p => { const c = client(p.inv.clientId); return `<li><a href="#/invoices/${p.inv.id}" class="li-main"><strong>${esc(c ? c.name : '—')}</strong><span>${esc(p.inv.number)} · ${esc(p.method)} · ${IF.fmtDate(p.date, { day: 'numeric', month: 'short' })}</span></a><span class="li-amt ok">+${money(p.amount)}</span></li>`; }).join('')}</ul>` : '<p class="muted pad">No payments recorded yet.</p>'}
        </div>
      </section>`;
  }

  /* =========================================================
     INVOICES LIST
     ========================================================= */
  let invSearch = '';
  function invoiceRows(list) {
    if (!list.length) return empty('No invoices here', 'Try another filter, or create a new invoice.', '<a class="btn primary" href="#/invoices/new">New invoice</a>');
    return `<div class="rows">${list.map(i => {
      const c = client(i.clientId), t = IF.totals(i), st = IF.status(i);
      return `<a class="row inv-row" href="#/invoices/${i.id}">
        <span class="r-main"><strong>${esc(c ? c.name : 'No client')}</strong><span>${esc(i.number)}${i.recurringId ? ` · ${icon('repeat', 'xs')}` : ''}</span></span>
        <span class="r-date"><span>${IF.fmtDate(i.issueDate)}</span><span class="muted">${dueText(i)}</span></span>
        <span class="r-amt"><strong>${money(t.total)}</strong>${t.paid && t.balance > 0 ? `<span class="muted">${money(t.balance)} due</span>` : ''}</span>
        <span class="r-st">${pill(st)}</span></a>`;
    }).join('')}</div>`;
  }
  function filterInvoices(f) {
    const q = invSearch.trim().toLowerCase();
    return S.invoices.filter(i => {
      const st = IF.status(i), t = IF.totals(i);
      if (f === 'open' && !IF.isOpen(i)) return false;
      if (f === 'partial' && !(t.paid > 0 && t.balance > 0.004 && !['draft', 'void'].includes(i.status))) return false;
      if (['draft', 'overdue', 'paid'].includes(f) && st !== f) return false;
      if (q) { const c = client(i.clientId); if (!(`${i.number} ${c ? c.name : ''} ${(i.items || []).map(x => x.desc).join(' ')}`.toLowerCase().includes(q))) return false; }
      return true;
    }).sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.number.localeCompare(a.number));
  }
  function viewInvoices(q) {
    const f = q.get('f') || 'all';
    const tabs = [['all', 'All'], ['open', 'Unpaid'], ['partial', 'Partial'], ['overdue', 'Overdue'], ['paid', 'Paid'], ['draft', 'Drafts']];
    const list = filterInvoices(f);
    const counts = Object.fromEntries(tabs.map(([k]) => [k, k === 'all' ? S.invoices.length : (() => { const s = invSearch; invSearch = ''; const n = filterInvoices(k).length; invSearch = s; return n; })()]));
    const out = sum(S.invoices.filter(IF.isOpen), i => IF.totals(i).balance);
    return `
      <div class="page-head"><div><h1>Invoices</h1><p class="sub">${money(out)} outstanding across ${S.invoices.filter(IF.isOpen).length} invoices</p></div>
        <div class="actions"><a class="btn primary" href="#/invoices/new">${icon('plus')}New invoice</a></div></div>
      <div class="toolbar"><div class="tabs" role="tablist">${tabs.map(([k, l]) => `<a href="#/invoices${k === 'all' ? '' : '?f=' + k}" class="${f === k ? 'on' : ''}">${l}<span>${counts[k]}</span></a>`).join('')}</div>
        <label class="search">${icon('search')}<input type="search" id="inv-search" placeholder="Search number, client or item" value="${esc(invSearch)}" data-filter="${f}"></label></div>
      <div id="inv-list">${invoiceRows(list)}</div>`;
  }

  /* =========================================================
     INVOICE / RECURRING EDITOR
     ========================================================= */
  let ed = null; // { mode, id, data }
  function blankInvoice() {
    const s = S.settings, today = T();
    return { clientId: '', number: IF.formatNumber(s, s.nextNumber), issueDate: today, dueDate: IF.addDays(today, Number(s.termsDays) || 0), items: [{ desc: '', qty: 1, rate: 0 }], taxRate: s.taxRate, discount: 0, notes: s.notes, template: s.template, accent: s.accent };
  }
  function blankRecurring() {
    const s = S.settings;
    return { name: '', clientId: '', items: [{ desc: '', qty: 1, rate: 0 }], taxRate: s.taxRate, discount: 0, notes: s.notes, template: s.template, accent: s.accent, frequency: 'monthly', startDate: IF.addDays(T(), 1), endDate: '', termsDays: s.termsDays, autoSend: true, active: true, generated: 0 };
  }
  function viewEditor(mode, id, q) {
    const rec = mode === 'recurring';
    const existing = id ? (rec ? S.recurring.find(r => r.id === id) : invoice(id)) : null;
    if (id && !existing) return empty('Not found', 'This item may have been deleted.', `<a class="btn" href="#/${rec ? 'recurring' : 'invoices'}">Back</a>`);
    const key = `${mode}:${id || 'new'}:${q.toString()}`;
    if (!ed || ed.key !== key) {
      let data;
      if (existing) data = JSON.parse(JSON.stringify(existing));
      else {
        data = rec ? blankRecurring() : blankInvoice();
        const from = q.get('from') && invoice(q.get('from'));
        if (from) Object.assign(data, { clientId: from.clientId, items: from.items.map(it => ({ desc: it.desc, qty: it.qty, rate: it.rate })), taxRate: from.taxRate, discount: from.discount, notes: from.notes, template: from.template, accent: from.accent });
        if (q.get('client')) data.clientId = q.get('client');
        if (rec && from) { const c = client(from.clientId); data.name = c ? `${c.name} retainer` : ''; }
      }
      if (!rec && existing && existing.status !== 'draft') data._locked = true;
      ed = { key, mode, id, data };
    }
    const d = ed.data;
    const c = client(d.clientId);
    const ubCount = d.clientId ? availableTime(d.clientId).length : 0;
    const terms = [0, 7, 14, 30];
    const curTerms = IF.diffDays(d.issueDate || T(), d.dueDate || T());
    const title = rec ? (id ? 'Edit recurring invoice' : 'New recurring invoice') : (id ? `Edit ${esc(d.number)}` : 'New invoice');
    const back = rec ? '#/recurring' : id ? `#/invoices/${id}` : '#/invoices';

    const head = rec ? `
        <div class="fgrid">
          <label class="f span-2">Profile name<input data-f="name" value="${esc(d.name)}" placeholder="e.g. Monthly retainer"></label>
          <label class="f span-2">Client<select data-f="clientId">${clientOptions(d.clientId)}</select></label>
          <label class="f">Repeats<select data-f="frequency">${Object.entries(IF.FREQ).map(([k, v]) => `<option value="${k}" ${d.frequency === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
          <label class="f">${id ? 'Next invoice on' : 'First invoice on'}<input type="date" data-f="nextDate" value="${esc(IF.nextRun(d))}"></label>
          <label class="f">Ends on <span class="opt">optional</span><input type="date" data-f="endDate" value="${esc(d.endDate)}"></label>
          <label class="f">Payment terms<select data-f="termsDays">${[0, 7, 14, 30, 45, 60].map(n => `<option value="${n}" ${Number(d.termsDays) === n ? 'selected' : ''}>${n ? `Net ${n}` : 'Due on receipt'}</option>`).join('')}</select></label>
          <label class="check span-2"><input type="checkbox" data-f="autoSend" ${d.autoSend ? 'checked' : ''}><span>Mark generated invoices as sent<small>Off: they are created as drafts for you to review first.</small></span></label>
        </div>` : `
        <div class="fgrid">
          <label class="f span-2">Client<span class="inline"><select data-f="clientId">${clientOptions(d.clientId)}</select><button type="button" class="btn ghost" data-act="client-new-inline">${icon('plus')}New</button></span></label>
          <label class="f">Invoice number<input data-f="number" value="${esc(d.number)}"></label>
          <label class="f">Issue date<input type="date" data-f="issueDate" value="${esc(d.issueDate)}"></label>
          <label class="f">Due date<input type="date" data-f="dueDate" value="${esc(d.dueDate)}"></label>
          <div class="f"><span>Terms</span><div class="chips">${terms.map(n => `<button type="button" class="chip ${curTerms === n ? 'on' : ''}" data-act="terms" data-n="${n}">${n ? `Net ${n}` : 'On receipt'}</button>`).join('')}</div></div>
        </div>`;

    return `
      <div class="page-head"><div><a class="crumb" href="${back}">${icon('back')}${rec ? 'Recurring' : id ? esc(d.number) : 'Invoices'}</a><h1>${title}</h1></div>
        <div class="actions"><a class="btn ghost" href="${back}">Cancel</a>
          ${rec ? `<button class="btn primary" data-act="ed-save">Save profile</button>` : (d._locked ? `<button class="btn primary" data-act="ed-save">Save changes</button>` : `<button class="btn ghost" data-act="ed-save">Save draft</button><button class="btn primary" data-act="ed-save" data-send="1">${icon('send')}Save & mark sent</button>`)}</div></div>
      ${d._locked ? `<div class="note">This invoice has already been sent. Changes will update it; consider emailing the client a corrected copy.</div>` : ''}
      <div class="editor" id="editor">
        <div class="card ed-main">
          ${head}
          <h3 class="sec">Line items</h3>
          <div class="items" id="ed-items">${itemRows(d)}</div>
          <div class="items-actions"><button type="button" class="btn ghost" data-act="item-add">${icon('plus')}Add line</button>
            ${!rec ? `<button type="button" class="btn ghost" data-act="add-time" ${d.clientId ? '' : 'disabled'}>${icon('clock')}Add unbilled time${ubCount ? ` <span class="count">${ubCount}</span>` : ''}</button>` : ''}</div>
          <label class="f">Notes to client<textarea data-f="notes" rows="3" placeholder="Thanks for your business!">${esc(d.notes)}</textarea></label>
        </div>
        <aside class="ed-side">
          <div class="card">
            <h3 class="sec first">Summary</h3>
            <div id="ed-totals">${totalsBlock(d)}</div>
            <div class="fgrid two">
              <label class="f">Discount<input type="number" min="0" step="0.01" data-f="discount" value="${Number(d.discount) || ''}" placeholder="0.00"></label>
              <label class="f">Tax %<input type="number" min="0" step="0.01" data-f="taxRate" value="${Number(d.taxRate) || ''}" placeholder="0"></label>
            </div>
          </div>
          <div class="card">
            <h3 class="sec first">Template</h3>
            ${templatePicker(d)}
          </div>
          ${c ? `<div class="card client-mini">${avatar(c)}<div><strong>${esc(c.name)}</strong><span>${esc(c.email || 'No email on file')}</span></div></div>` : ''}
        </aside>
      </div>`;
  }
  function templatePicker(d, act = 'ed-tpl') {
    return `<div class="tpls">${Object.entries(IF.TEMPLATES).map(([k, l]) => `<button type="button" class="tpl ${d.template === k ? 'on' : ''}" data-act="${act}" data-t="${k}"><span class="tpl-thumb t-${k}" style="--ac:${esc(d.accent)}"><i></i><i></i><i></i></span>${l}</button>`).join('')}</div>
      <div class="swatches">${IF.ACCENTS.map(a => `<button type="button" class="sw ${d.accent === a ? 'on' : ''}" style="--c:${a}" data-act="${act}" data-a="${a}" aria-label="Accent ${a}"></button>`).join('')}</div>`;
  }
  function itemRows(d) {
    return `<div class="item head"><span>Description</span><span>Qty</span><span>Rate</span><span class="n">Amount</span><span></span></div>` +
      d.items.map((it, i) => `<div class="item" data-i="${i}">
        <textarea data-it="desc" rows="1" placeholder="Describe the work" aria-label="Description">${esc(it.desc)}</textarea>
        <label class="cell"><span class="ml">Qty</span><input type="number" step="0.01" min="0" data-it="qty" value="${esc(it.qty)}" aria-label="Quantity"></label>
        <label class="cell"><span class="ml">Rate</span><input type="number" step="0.01" min="0" data-it="rate" value="${esc(it.rate)}" aria-label="Rate"></label>
        <span class="n amt">${money((Number(it.qty) || 0) * (Number(it.rate) || 0))}</span>
        <button type="button" class="icon-btn sm" data-act="item-del" data-i="${i}" aria-label="Remove line">${icon('x')}</button>
        ${it.timeIds && it.timeIds.length ? `<span class="item-tag">${icon('clock', 'xs')} ${it.timeIds.length} time entr${it.timeIds.length === 1 ? 'y' : 'ies'} linked</span>` : ''}
      </div>`).join('');
  }
  function totalsBlock(d) {
    const t = IF.totals(d);
    return `<div class="trow"><span>Subtotal</span><span>${money(t.sub)}</span></div>
      ${t.disc ? `<div class="trow"><span>Discount</span><span>−${money(t.disc)}</span></div>` : ''}
      ${Number(d.taxRate) ? `<div class="trow"><span>Tax (${Number(d.taxRate)}%)</span><span>${money(t.tax)}</span></div>` : ''}
      <div class="trow total"><span>Total</span><span>${money(t.total)}</span></div>
      ${t.paid ? `<div class="trow"><span>Paid</span><span>−${money(t.paid)}</span></div><div class="trow"><span>Balance</span><span>${money(t.balance)}</span></div>` : ''}`;
  }
  function availableTime(clientId) {
    const pids = new Set(S.projects.filter(p => p.clientId === clientId).map(p => p.id));
    const used = new Set((ed ? ed.data.items : []).flatMap(it => it.timeIds || []));
    const own = ed && ed.id;
    return S.time.filter(t => pids.has(t.projectId) && t.billable && (!t.invoiceId || t.invoiceId === own) && !used.has(t.id)).sort((a, b) => a.date.localeCompare(b.date));
  }

  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'inv-search') { invSearch = el.value; $('#inv-list').innerHTML = invoiceRows(filterInvoices(el.dataset.filter)); return; }
    if (!ed || !el.closest('#editor')) return;
    const d = ed.data;
    if (el.dataset.it) {
      const row = el.closest('.item'), i = Number(row.dataset.i);
      d.items[i][el.dataset.it] = el.dataset.it === 'desc' ? el.value : el.value === '' ? '' : Number(el.value);
      if (el.tagName === 'TEXTAREA') autoGrow(el);
      row.querySelector('.amt').textContent = money((Number(d.items[i].qty) || 0) * (Number(d.items[i].rate) || 0));
    } else if (el.dataset.f && el.type !== 'checkbox' && el.tagName !== 'SELECT') {
      const f = el.dataset.f;
      if (f === 'nextDate') { if (el.value) { d.startDate = el.value; d.generated = 0; } }
      else if ((f === 'issueDate' || f === 'dueDate') && ed.mode === 'invoice') {
        if (!el.value) return;
        if (f === 'issueDate') {
          const terms = IF.diffDays(d.issueDate, d.dueDate);
          d.issueDate = el.value; d.dueDate = IF.addDays(el.value, terms);
          const due = $('[data-f="dueDate"]'); if (due) due.value = d.dueDate;
        } else d.dueDate = el.value;
        const n = IF.diffDays(d.issueDate, d.dueDate);
        $$('[data-act="terms"]').forEach(b => b.classList.toggle('on', Number(b.dataset.n) === n));
      }
      else d[f] = ['discount', 'taxRate'].includes(f) ? (el.value === '' ? 0 : Number(el.value)) : el.value;
    } else return;
    $('#ed-totals').innerHTML = totalsBlock(d);
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (!ed || !el.closest('#editor') || !el.dataset.f) return;
    const d = ed.data, f = el.dataset.f;
    if (el.type === 'checkbox') d[f] = el.checked;
    else if (el.tagName === 'SELECT') {
      d[f] = f === 'termsDays' ? Number(el.value) : el.value;
      if (f === 'clientId') {
        // dropping linked time from another client
        d.items = d.items.filter(it => !it.timeIds || !it.timeIds.length || it.timeIds.every(tid => { const t = S.time.find(x => x.id === tid); const p = t && project(t.projectId); return p && p.clientId === el.value; }));
        if (!d.items.length) d.items.push({ desc: '', qty: 1, rate: 0 });
        render();
      }
    }
  });
  const autoGrow = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };

  function saveEditor(send) {
    const d = ed.data, rec = ed.mode === 'recurring';
    const items = d.items.filter(it => (it.desc || '').trim() || Number(it.rate));
    if (!d.clientId) return toast('Choose a client first');
    if (!items.length) return toast('Add at least one line item');
    if (items.some(it => !(Number(it.qty) > 0))) return toast('Every line needs a quantity above zero');
    const clean = items.map(it => { const o = { desc: (it.desc || '').trim(), qty: IF.r2(it.qty), rate: IF.r2(it.rate) }; if (it.timeIds && it.timeIds.length) o.timeIds = it.timeIds; return o; });
    if (rec) {
      if (!d.startDate) return toast('Choose the date of the first invoice');
      if (d.endDate && d.endDate < IF.nextRun(d)) return toast('End date is before the first invoice');
      const r = Object.assign(ed.id ? S.recurring.find(x => x.id === ed.id) : { id: IF.uid(), generated: 0, active: true }, {
        name: (d.name || '').trim(), clientId: d.clientId, items: clean.map(({ desc, qty, rate }) => ({ desc, qty, rate })), taxRate: Number(d.taxRate) || 0, discount: Number(d.discount) || 0,
        notes: d.notes, template: d.template, accent: d.accent, frequency: d.frequency, startDate: d.startDate, generated: d.generated || 0, endDate: d.endDate || '', termsDays: Number(d.termsDays) || 0, autoSend: !!d.autoSend
      });
      if (!ed.id) S.recurring.push(r);
      const made = IF.runRecurring(S);
      save(); ed = null;
      toast(made.length ? `Saved. ${made.length} invoice${made.length === 1 ? '' : 's'} issued now.` : `Saved. Next invoice on ${IF.fmtDate(IF.nextRun(r))}.`);
      return go('#/recurring');
    }
    const num = (d.number || '').trim();
    if (!num) return toast('Invoice number is required');
    if (S.invoices.some(i => i.number === num && i.id !== ed.id)) return toast(`${num} is already used by another invoice`);
    if (d.dueDate < d.issueDate) return toast('Due date is before the issue date');
    let inv = ed.id ? invoice(ed.id) : null;
    const isNew = !inv;
    if (isNew) {
      inv = { id: IF.uid(), status: 'draft', sentAt: null, payments: [], recurringId: null, createdAt: T() };
      if (num === IF.formatNumber(S.settings, S.settings.nextNumber)) S.settings.nextNumber++;
      S.invoices.push(inv);
    }
    Object.assign(inv, { number: num, clientId: d.clientId, issueDate: d.issueDate, dueDate: d.dueDate, items: clean, taxRate: Number(d.taxRate) || 0, discount: Number(d.discount) || 0, notes: d.notes, template: d.template, accent: d.accent });
    if (send && inv.status === 'draft') { inv.status = 'sent'; inv.sentAt = T(); }
    // re-link time entries
    S.time.forEach(t => { if (t.invoiceId === inv.id) t.invoiceId = null; });
    clean.forEach(it => (it.timeIds || []).forEach(tid => { const t = S.time.find(x => x.id === tid); if (t) t.invoiceId = inv.id; }));
    save(); ed = null;
    toast(isNew ? `${num} created${send ? ' and marked as sent' : ' as a draft'}` : `${num} saved`);
    go(`#/invoices/${inv.id}`);
  }

  function addTimeModal() {
    const d = ed.data;
    const list = availableTime(d.clientId);
    if (!list.length) return toast('No unbilled time for this client');
    const byP = {};
    list.forEach(t => (byP[t.projectId] = byP[t.projectId] || []).push(t));
    modal({
      title: 'Add unbilled time', wide: true, submit: 'Add to invoice',
      body: `<div class="seg"><label><input type="radio" name="mode" value="project" checked><span>One line per project</span></label><label><input type="radio" name="mode" value="entry"><span>One line per entry</span></label></div>
        ${Object.entries(byP).map(([pid, ts]) => { const p = project(pid); return `<fieldset class="tgroup"><legend><label class="check"><input type="checkbox" data-all="${pid}" checked><span><strong>${esc(p.name)}</strong> · ${money(p.rate)}/hr</span></label><span class="muted">${IF.hm(sum(ts, t => t.minutes))} hrs</span></legend>
          ${ts.map(t => `<label class="check trow2"><input type="checkbox" name="t[]" value="${t.id}" data-p="${pid}" checked><span>${esc(t.desc)}<small>${IF.fmtDate(t.date, { day: 'numeric', month: 'short' })}</small></span><span class="num">${IF.hm(t.minutes)}</span></label>`).join('')}</fieldset>`; }).join('')}`,
      onOpen: f => f.addEventListener('change', e => { if (e.target.dataset.all) $$(`input[data-p="${e.target.dataset.all}"]`, f).forEach(c => (c.checked = e.target.checked)); }),
      onSubmit: (data, f) => {
        const ids = $$('input[name="t[]"]:checked', f).map(c => c.value);
        if (!ids.length) { modalError('Select at least one entry'); return false; }
        const chosen = ids.map(id => S.time.find(t => t.id === id));
        d.items = d.items.filter(it => (it.desc || '').trim() || Number(it.rate));
        if (data.mode === 'entry') chosen.forEach(t => { const p = project(t.projectId); d.items.push({ desc: `${p.name}: ${t.desc} (${IF.fmtDate(t.date, { day: 'numeric', month: 'short' })})`, qty: IF.r2(t.minutes / 60), rate: p.rate, timeIds: [t.id] }); });
        else {
          const g = {};
          chosen.forEach(t => (g[t.projectId] = g[t.projectId] || []).push(t));
          Object.entries(g).forEach(([pid, ts]) => {
            const p = project(pid), mins = sum(ts, t => t.minutes), dates = ts.map(t => t.date).sort();
            const range = dates[0] === dates[dates.length - 1] ? IF.fmtDate(dates[0], { day: 'numeric', month: 'short' }) : `${IF.fmtDate(dates[0], { day: 'numeric', month: 'short' })} – ${IF.fmtDate(dates[dates.length - 1], { day: 'numeric', month: 'short' })}`;
            d.items.push({ desc: `${p.name}, ${range}`, qty: IF.r2(mins / 60), rate: p.rate, timeIds: ts.map(t => t.id) });
          });
        }
        after = () => toast(`Added ${IF.hours(sum(chosen, t => t.minutes))} hrs of time`);
        setTimeout(render);
      }
    });
  }

  /* =========================================================
     INVOICE DETAIL
     ========================================================= */
  function viewInvoice(id) {
    const i = invoice(id);
    if (!i) return empty('Invoice not found', 'It may have been deleted.', '<a class="btn" href="#/invoices">Back to invoices</a>');
    const c = client(i.clientId), t = IF.totals(i), st = IF.status(i);
    const pays = [...(i.payments || [])].sort((a, b) => a.date.localeCompare(b.date));
    const rec = i.recurringId && S.recurring.find(r => r.id === i.recurringId);
    const activity = [
      [i.createdAt || i.issueDate, 'Created'], i.sentAt ? [i.sentAt, 'Marked as sent'] : null,
      ...pays.map(p => [p.date, `Payment of ${money(p.amount)} received`]),
      i.voidedAt ? [i.voidedAt, 'Voided'] : null
    ].filter(Boolean).sort((a, b) => a[0].localeCompare(b[0]));
    const pct = t.total ? Math.min(100, t.paid / t.total * 100) : 0;
    return `
      <div class="page-head"><div><a class="crumb" href="#/invoices">${icon('back')}Invoices</a><h1>${esc(i.number)} ${pill(st)}</h1><p class="sub">${esc(c ? c.name : 'No client')} · ${dueText(i)}</p></div>
        <div class="actions">
          ${i.status !== 'void' ? `<a class="btn ghost" href="#/invoices/${i.id}/edit">${icon('edit')}Edit</a>` : ''}
          <button class="btn ghost" data-act="pdf" data-id="${i.id}">${icon('pdf')}Export PDF</button>
          ${i.status === 'draft' ? `<button class="btn primary" data-act="mark-sent" data-id="${i.id}">${icon('send')}Mark as sent</button>` : ''}
          ${IF.isOpen(i) ? `<button class="btn primary" data-act="pay" data-id="${i.id}">${icon('cash')}Record payment</button>` : ''}
        </div></div>
      <div class="detail">
        <div class="paper-wrap"><div class="paper">${IF.renderDoc(i, c, S)}</div></div>
        <aside class="ed-side">
          <div class="card">
            <div class="bal"><span>${st === 'paid' ? 'Paid in full' : 'Balance due'}</span><strong>${money(st === 'paid' ? t.total : Math.max(t.balance, 0))}</strong></div>
            <div class="progress"><div style="width:${pct}%"></div></div>
            <div class="trow"><span>Total</span><span>${money(t.total)}</span></div>
            <div class="trow"><span>Paid</span><span>${money(t.paid)}</span></div>
            <div class="trow"><span>Issued</span><span>${IF.fmtDate(i.issueDate)}</span></div>
            <div class="trow"><span>Due</span><span>${IF.fmtDate(i.dueDate)}</span></div>
            ${rec ? `<div class="trow"><span>Recurring</span><a href="#/recurring">${esc(rec.name || IF.FREQ[rec.frequency].label)}</a></div>` : ''}
          </div>
          <div class="card">
            <div class="card-head"><h3 class="sec first">Payments</h3>${IF.isOpen(i) ? `<button class="btn xs ghost" data-act="pay" data-id="${i.id}">${icon('plus')}Add</button>` : ''}</div>
            ${pays.length ? `<ul class="pays">${pays.map(p => `<li><div><strong>${money(p.amount)}</strong><span>${IF.fmtDate(p.date)} · ${esc(p.method)}${p.note ? ` · ${esc(p.note)}` : ''}</span></div><button class="icon-btn sm" data-act="pay-del" data-id="${i.id}" data-p="${p.id}" aria-label="Delete payment">${icon('trash')}</button></li>`).join('')}</ul>` : `<p class="muted sm">${i.status === 'draft' ? 'Mark the invoice as sent, then record payments as they arrive.' : 'No payments yet. Record full or partial payments as they arrive.'}</p>`}
          </div>
          <div class="card">
            <h3 class="sec first">Template</h3>
            ${templatePicker(i, 'inv-tpl')}
          </div>
          <div class="card">
            <h3 class="sec first">More</h3>
            <div class="stack">
              <button class="btn ghost block" data-act="email" data-id="${i.id}">${icon('mail')}${st === 'overdue' ? 'Email a reminder' : 'Email to client'}</button>
              <button class="btn ghost block" data-act="dup" data-id="${i.id}">${icon('copy')}Duplicate</button>
              ${!i.recurringId ? `<a class="btn ghost block" href="#/recurring/new?from=${i.id}">${icon('repeat')}Make recurring</a>` : ''}
              ${i.status === 'void' ? `<button class="btn ghost block" data-act="unvoid" data-id="${i.id}">Restore invoice</button>` : i.status !== 'draft' ? `<button class="btn ghost block" data-act="void" data-id="${i.id}">${icon('ban')}Void</button>` : ''}
              <button class="btn ghost block danger-t" data-act="inv-del" data-id="${i.id}">${icon('trash')}Delete</button>
            </div>
          </div>
          <div class="card">
            <h3 class="sec first">Activity</h3>
            <ol class="timeline">${activity.map(([d, l]) => `<li><span>${esc(l)}</span><small>${IF.fmtDate(d)}</small></li>`).join('')}</ol>
          </div>
        </aside>
      </div>`;
  }

  function paymentModal(i) {
    const t = IF.totals(i);
    modal({
      title: `Record payment · ${esc(i.number)}`, submit: 'Record payment',
      body: `<p class="muted sm">Balance due ${money(t.balance)} of ${money(t.total)}.</p>
        <div class="fgrid two">
          <label class="f">Amount<input type="number" name="amount" step="0.01" min="0.01" value="${t.balance.toFixed(2)}" required></label>
          <label class="f">Date received<input type="date" name="date" value="${T()}" max="${T()}" required></label>
          <label class="f">Method<select name="method">${['Bank transfer', 'Card', 'PayPal', 'Stripe', 'Cash', 'Cheque', 'Other'].map(m => `<option>${m}</option>`).join('')}</select></label>
          <label class="f">Reference <span class="opt">optional</span><input name="note" placeholder="e.g. TX-4471"></label>
        </div>
        <div class="chips"><button type="button" class="chip" data-fill="${t.balance.toFixed(2)}">Full balance</button><button type="button" class="chip" data-fill="${IF.r2(t.balance / 2).toFixed(2)}">Half</button></div>`,
      onOpen: f => f.addEventListener('click', e => { const b = e.target.closest('[data-fill]'); if (b) f.amount.value = b.dataset.fill; }),
      onSubmit: data => {
        const amt = IF.r2(data.amount);
        if (!(amt > 0)) { modalError('Enter an amount above zero'); return false; }
        if (amt > t.balance + 0.004) { modalError(`That is more than the ${money(t.balance)} balance`); return false; }
        if (!data.date) { modalError('Choose the date it arrived'); return false; }
        if (i.status === 'draft') { i.status = 'sent'; i.sentAt = data.date; }
        i.payments.push({ id: IF.uid(), amount: amt, date: data.date, method: data.method, note: data.note.trim() });
        save(); render();
        const left = IF.totals(i).balance;
        toast(left <= 0.004 ? `${i.number} is paid in full` : `Payment recorded. ${money(left)} still due.`);
      }
    });
  }

  function exportPDF(i) {
    const c = client(i.clientId);
    $('#print-root').innerHTML = IF.renderDoc(i, c, S);
    const old = document.title;
    document.title = `${i.number}${c ? ' - ' + c.name : ''}`;
    const done = () => { document.title = old; $('#print-root').innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 50);
    toast('Choose "Save as PDF" in the print dialog');
  }

  function emailInvoice(i) {
    const c = client(i.clientId), t = IF.totals(i), st = IF.status(i), b = S.settings.business;
    if (!c || !c.email) return toast('Add an email address for this client first');
    const first = (c.contact || c.name).split(' ')[0];
    const subject = st === 'overdue' ? `Reminder: invoice ${i.number} is overdue` : `Invoice ${i.number} from ${b.name || 'me'}`;
    const lines = st === 'overdue'
      ? [`Hi ${first},`, '', `A friendly reminder that invoice ${i.number} for ${money(t.total)} was due on ${IF.fmtDate(i.dueDate)}. The outstanding balance is ${money(t.balance)}.`, '', 'I have attached a copy for reference. Please let me know if you have any questions.']
      : [`Hi ${first},`, '', `Please find attached invoice ${i.number} for ${money(t.balance > 0 ? t.balance : t.total)}, due ${IF.fmtDate(i.dueDate)}.`];
    if (S.settings.payment && t.balance > 0) lines.push('', 'Payment details:', S.settings.payment);
    lines.push('', 'Thank you,', b.name || '');
    location.href = `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
    if (i.status === 'draft') { i.status = 'sent'; i.sentAt = T(); save(); setTimeout(render, 300); }
    toast('Opening your email app. Attach the exported PDF.');
  }

  /* =========================================================
     CLIENTS
     ========================================================= */
  function viewClients() {
    const list = [...S.clients].sort((a, b) => a.name.localeCompare(b.name));
    return `
      <div class="page-head"><div><h1>Clients</h1><p class="sub">${list.length} client${list.length === 1 ? '' : 's'}</p></div>
        <div class="actions"><button class="btn primary" data-act="client-new">${icon('plus')}New client</button></div></div>
      ${list.length ? `<div class="cards">${list.map(c => { const s = clientStats(c); return `
        <div class="card ccard">
          <a class="ccard-top" href="#/clients/${c.id}">${avatar(c)}<div><strong>${esc(c.name)}</strong><span>${esc(c.contact || c.email || 'No contact')}</span></div></a>
          <dl class="mini"><div><dt>Billed</dt><dd>${money(s.billed)}</dd></div><div><dt>Outstanding</dt><dd class="${s.overdue ? 'bad' : ''}">${money(s.outstanding)}</dd></div><div><dt>Unbilled</dt><dd>${IF.hours(s.ubMin)} hrs</dd></div></dl>
          <div class="ccard-actions"><a class="btn xs ghost" href="#/invoices/new?client=${c.id}">${icon('plus')}Invoice</a><button class="btn xs ghost" data-act="client-edit" data-id="${c.id}">${icon('edit')}Edit</button></div>
        </div>`; }).join('')}</div>`
        : empty('No clients yet', 'Clients hold the contact and billing details that appear on your invoices.', `<button class="btn primary" data-act="client-new">Add your first client</button>`)}`;
  }
  function viewClient(id) {
    const c = client(id);
    if (!c) return empty('Client not found', '', '<a class="btn" href="#/clients">Back</a>');
    const s = clientStats(c);
    const invs = S.invoices.filter(i => i.clientId === id).sort((a, b) => b.issueDate.localeCompare(a.issueDate));
    const ps = S.projects.filter(p => p.clientId === id);
    const recs = S.recurring.filter(r => r.clientId === id);
    return `
      <div class="page-head"><div><a class="crumb" href="#/clients">${icon('back')}Clients</a><h1 class="with-av">${avatar(c)}${esc(c.name)}</h1><p class="sub">${[c.contact, c.email, c.phone].filter(Boolean).map(esc).join(' · ') || 'No contact details'}</p></div>
        <div class="actions"><button class="btn ghost" data-act="client-edit" data-id="${c.id}">${icon('edit')}Edit</button><a class="btn primary" href="#/invoices/new?client=${c.id}">${icon('plus')}New invoice</a></div></div>
      <section class="kpis four">
        <div class="kpi"><span class="k-label">Total billed</span><strong>${money(s.billed)}</strong><span class="k-sub">${s.count} invoices</span></div>
        <div class="kpi"><span class="k-label">Received</span><strong>${money(s.paid)}</strong><span class="k-sub">&nbsp;</span></div>
        <div class="kpi ${s.overdue ? 'alert' : ''}"><span class="k-label">Outstanding</span><strong>${money(s.outstanding)}</strong><span class="k-sub">${s.overdue ? `${s.overdue} overdue` : '&nbsp;'}</span></div>
        <div class="kpi"><span class="k-label">Unbilled time</span><strong>${money(s.ubVal)}</strong><span class="k-sub">${IF.hours(s.ubMin)} hrs</span></div>
      </section>
      <div class="grid-2">
        <div class="card span-2"><div class="card-head"><h2>Invoices</h2></div>${invoiceRows(invs)}</div>
        <div class="card"><div class="card-head"><h2>Projects</h2><button class="btn xs ghost" data-act="project-new" data-client="${c.id}">${icon('plus')}Add</button></div>
          ${ps.length ? `<ul class="list">${ps.map(p => `<li><div class="li-main"><strong>${esc(p.name)}</strong><span>${money(p.rate)}/hr${p.status === 'archived' ? ' · Archived' : ''}</span></div><span class="li-amt">${IF.hours(sum(S.time.filter(t => t.projectId === p.id), t => t.minutes))} hrs</span></li>`).join('')}</ul>` : '<p class="muted pad">No projects yet.</p>'}</div>
        <div class="card"><div class="card-head"><h2>Billing details</h2></div>
          <p class="addr">${c.address ? esc(c.address).replace(/\n/g, '<br>') : '<span class="muted">No address</span>'}</p>
          <div class="trow"><span>Default rate</span><span>${c.rate ? money(c.rate) + '/hr' : '—'}</span></div>
          ${recs.length ? `<div class="trow"><span>Recurring</span><a href="#/recurring">${recs.length} profile${recs.length === 1 ? '' : 's'}</a></div>` : ''}
        </div>
      </div>`;
  }
  function clientModal(c, onDone) {
    const isNew = !c;
    c = c || { name: '', contact: '', email: '', phone: '', address: '', rate: '' };
    modal({
      title: isNew ? 'New client' : 'Edit client', submit: isNew ? 'Add client' : 'Save',
      body: `<div class="fgrid two">
        <label class="f span-2">Company or client name<input name="name" value="${esc(c.name)}" required></label>
        <label class="f">Contact person<input name="contact" value="${esc(c.contact)}"></label>
        <label class="f">Email<input type="email" name="email" value="${esc(c.email)}"></label>
        <label class="f">Phone<input name="phone" value="${esc(c.phone)}"></label>
        <label class="f">Default hourly rate<input type="number" step="0.01" min="0" name="rate" value="${esc(c.rate)}"></label>
        <label class="f span-2">Billing address<textarea name="address" rows="3">${esc(c.address)}</textarea></label>
      </div>${!isNew ? `<button type="button" class="btn ghost danger-t sm" data-act="client-del" data-id="${c.id}">${icon('trash')}Delete client</button>` : ''}`,
      onSubmit: data => {
        if (!data.name.trim()) { modalError('Name is required'); return false; }
        if (data.email && !/^\S+@\S+\.\S+$/.test(data.email)) { modalError('That email looks incomplete'); return false; }
        const obj = { name: data.name.trim(), contact: data.contact.trim(), email: data.email.trim(), phone: data.phone.trim(), address: data.address.trim(), rate: Number(data.rate) || 0 };
        let rec;
        if (isNew) { rec = { id: IF.uid(), createdAt: T(), ...obj }; S.clients.push(rec); }
        else { rec = Object.assign(client(c.id), obj); }
        save();
        if (onDone) onDone(rec); else render();
        toast(isNew ? `${rec.name} added` : 'Client saved');
      }
    });
  }

  /* =========================================================
     PROJECTS
     ========================================================= */
  function viewProjects(q) {
    const showArch = q.get('archived') === '1';
    const list = S.projects.filter(p => showArch || p.status !== 'archived');
    const groups = S.clients.map(c => [c, list.filter(p => p.clientId === c.id)]).filter(([, ps]) => ps.length);
    return `
      <div class="page-head"><div><h1>Projects</h1><p class="sub">${S.projects.filter(p => p.status !== 'archived').length} active</p></div>
        <div class="actions"><a class="btn ghost" href="#/projects${showArch ? '' : '?archived=1'}">${showArch ? 'Hide archived' : 'Show archived'}</a><button class="btn primary" data-act="project-new">${icon('plus')}New project</button></div></div>
      ${groups.length ? groups.map(([c, ps]) => `
        <section class="group"><h2 class="group-h"><a href="#/clients/${c.id}">${esc(c.name)}</a></h2>
          <div class="rows">${ps.map(p => {
            const ts = S.time.filter(t => t.projectId === p.id);
            const all = sum(ts, t => t.minutes), ub = ts.filter(t => t.billable && !t.invoiceId), ubm = sum(ub, t => t.minutes);
            const used = sum(ts.filter(t => t.billable), t => t.minutes / 60 * p.rate);
            const bp = p.budget ? Math.min(100, used / p.budget * 100) : 0;
            const running = S.timer && S.timer.projectId === p.id;
            return `<div class="row proj-row ${p.status === 'archived' ? 'archived' : ''}">
              <span class="r-main"><strong>${esc(p.name)}</strong><span>${money(p.rate)}/hr${p.status === 'archived' ? ' · Archived' : ''}</span></span>
              <span class="r-date"><span>${IF.hours(all)} hrs logged</span><span class="muted">${ubm ? `${IF.hours(ubm)} hrs unbilled · ${money(ubm / 60 * p.rate)}` : 'Nothing unbilled'}</span></span>
              <span class="r-budget">${p.budget ? `<span class="muted sm">${money(used)} of ${money(p.budget)}</span><div class="progress ${bp >= 90 ? 'hot' : ''}"><div style="width:${bp}%"></div></div>` : '<span class="muted sm">No budget</span>'}</span>
              <span class="r-act">${p.status !== 'archived' ? `<button class="btn xs ${running ? 'danger' : 'ghost'}" data-act="${running ? 'timer-stop' : 'timer-start'}" data-p="${p.id}">${icon(running ? 'stop' : 'play')}${running ? 'Stop' : 'Start'}</button>` : ''}<button class="icon-btn sm" data-act="project-edit" data-id="${p.id}" aria-label="Edit project">${icon('edit')}</button></span>
            </div>`;
          }).join('')}</div></section>`).join('')
        : empty('No projects yet', S.clients.length ? 'Projects group your tracked time and set the hourly rate.' : 'Add a client first, then create projects for them.', S.clients.length ? '<button class="btn primary" data-act="project-new">New project</button>' : '<a class="btn primary" href="#/clients">Add a client</a>')}`;
  }
  function projectModal(p, clientId) {
    const isNew = !p;
    if (!S.clients.length) return toast('Add a client first');
    p = p || { name: '', clientId: clientId || '', rate: '', budget: '', status: 'active' };
    modal({
      title: isNew ? 'New project' : 'Edit project', submit: isNew ? 'Create project' : 'Save',
      body: `<div class="fgrid two">
        <label class="f span-2">Project name<input name="name" value="${esc(p.name)}" required></label>
        <label class="f span-2">Client<select name="clientId" id="pm-client">${clientOptions(p.clientId)}</select></label>
        <label class="f">Hourly rate<input type="number" step="0.01" min="0" name="rate" id="pm-rate" value="${esc(p.rate)}"></label>
        <label class="f">Budget <span class="opt">optional</span><input type="number" step="1" min="0" name="budget" value="${esc(p.budget || '')}"></label>
        ${!isNew ? `<label class="check span-2"><input type="checkbox" name="archived" ${p.status === 'archived' ? 'checked' : ''}><span>Archived<small>Hidden from timers and lists.</small></span></label>` : ''}
      </div>${!isNew ? `<button type="button" class="btn ghost danger-t sm" data-act="project-del" data-id="${p.id}">${icon('trash')}Delete project</button>` : ''}`,
      onOpen: f => $('#pm-client', f).addEventListener('change', e => { const c = client(e.target.value); const r = $('#pm-rate', f); if (c && c.rate && !r.value) r.value = c.rate; }),
      onSubmit: data => {
        if (!data.name.trim()) { modalError('Name is required'); return false; }
        if (!data.clientId) { modalError('Choose a client'); return false; }
        const obj = { name: data.name.trim(), clientId: data.clientId, rate: Number(data.rate) || 0, budget: Number(data.budget) || 0 };
        if (isNew) S.projects.push({ id: IF.uid(), status: 'active', ...obj });
        else Object.assign(project(p.id), obj, { status: data.archived ? 'archived' : 'active' });
        save(); render(); toast(isNew ? 'Project created' : 'Project saved');
      }
    });
  }

  /* =========================================================
     TIME
     ========================================================= */
  function viewTime(q) {
    const f = q.get('f') || 'all';
    const pf = q.get('p') || '';
    const today = T();
    const wd = (IF.parse(today).getDay() + 6) % 7, weekStart = IF.addDays(today, -wd);
    const week = S.time.filter(t => t.date >= weekStart);
    const wMin = sum(week, t => t.minutes), wBill = sum(week.filter(t => t.billable), t => t.minutes);
    const ub = unbilled();
    let list = S.time.filter(t => (f === 'all' || (f === 'unbilled' ? t.billable && !t.invoiceId : f === 'invoiced' ? !!t.invoiceId : !t.billable)) && (!pf || t.projectId === pf));
    list.sort((a, b) => b.date.localeCompare(a.date));
    const shown = list.slice(0, 200);
    const days = {};
    shown.forEach(t => (days[t.date] = days[t.date] || []).push(t));
    const activeProjects = S.projects.filter(p => p.status !== 'archived');
    const tm = S.timer, tp = tm && project(tm.projectId);
    const tabs = [['all', 'All'], ['unbilled', 'Unbilled'], ['invoiced', 'Invoiced'], ['nonbill', 'Non-billable']];
    const qs = (k, v) => { const u = new URLSearchParams(q); if (v) u.set(k, v); else u.delete(k); const s = u.toString(); return `#/time${s ? '?' + s : ''}`; };
    // hours per weekday this week
    const wk = [...Array(7)].map((_, i) => { const d = IF.addDays(weekStart, i); return { d, m: sum(S.time.filter(t => t.date === d), t => t.minutes) }; });
    const wkMax = Math.max(60, ...wk.map(x => x.m));
    return `
      <div class="page-head"><div><h1>Time</h1><p class="sub">Track hours, then turn them into invoice lines.</p></div>
        <div class="actions"><button class="btn ghost" data-act="time-new">${icon('plus')}Add entry</button></div></div>
      <div class="card timer-card ${tm ? 'running' : ''}">
        ${tm ? `<div class="tc-run"><span class="dot"></span><div class="tc-what"><strong>${esc(tm.desc || 'Work session')}</strong><span>${esc(tp ? tp.name : '')}${tp && client(tp.clientId) ? ' · ' + esc(client(tp.clientId).name) : ''}</span></div>
            <span class="tc-clock" data-elapsed>${clock(elapsedMin())}</span>
            <button class="btn ghost" data-act="timer-discard">Discard</button><button class="btn danger" data-act="timer-stop">${icon('stop')}Stop</button></div>`
        : `<form class="tc-form" id="timer-form"><input name="desc" placeholder="What are you working on?" aria-label="Description"><select name="projectId" aria-label="Project" ${activeProjects.length ? '' : 'disabled'}>${projectOptions(pf)}</select><button class="btn primary" type="submit" ${activeProjects.length ? '' : 'disabled'}>${icon('play')}Start timer</button></form>
          ${activeProjects.length ? '' : '<p class="muted sm">Create a project first to track time against it.</p>'}`}
      </div>
      <section class="kpis three">
        <div class="kpi"><span class="k-label">This week</span><strong>${IF.hm(wMin)} <small>hrs</small></strong>
          <div class="wk">${wk.map(x => `<span data-tip="${esc(IF.fmtDate(x.d, { weekday: 'long' }))}<br>${IF.hm(x.m)} hrs" class="${x.d === today ? 'cur' : ''}"><i style="height:${x.m / wkMax * 100}%"></i><b>${IF.parse(x.d).toLocaleDateString(undefined, { weekday: 'narrow' })}</b></span>`).join('')}</div></div>
        <div class="kpi"><span class="k-label">Billable this week</span><strong>${wMin ? Math.round(wBill / wMin * 100) : 0}%</strong><span class="k-sub">${IF.hm(wBill)} billable hrs</span></div>
        <div class="kpi"><span class="k-label">Ready to invoice</span><strong>${money(sum(ub, timeValue))}</strong><span class="k-sub">${IF.hours(sum(ub, t => t.minutes))} unbilled hrs</span></div>
      </section>
      <div class="toolbar"><div class="tabs">${tabs.map(([k, l]) => `<a href="${qs('f', k === 'all' ? '' : k)}" class="${f === k ? 'on' : ''}">${l}</a>`).join('')}</div>
        <select class="sel-sm" data-act-change="time-project" aria-label="Filter by project"><option value="">All projects</option>${S.projects.map(p => `<option value="${p.id}" ${p.id === pf ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
      ${Object.keys(days).length ? Object.entries(days).map(([d, ts]) => `
        <section class="group"><h2 class="group-h day"><span>${d === today ? 'Today' : d === IF.addDays(today, -1) ? 'Yesterday' : IF.fmtDate(d, { weekday: 'long', day: 'numeric', month: 'short' })}</span><span class="muted">${IF.hm(sum(ts, t => t.minutes))} hrs</span></h2>
          <div class="rows">${ts.map(t => { const p = project(t.projectId), c = p && client(p.clientId), inv = t.invoiceId && invoice(t.invoiceId); return `
            <div class="row time-row">
              <span class="r-main"><strong>${esc(t.desc)}</strong><span>${esc(p ? p.name : 'Deleted project')}${c ? ' · ' + esc(c.name) : ''}</span></span>
              <span class="r-tag">${inv ? `<a class="pill st-paid soft" href="#/invoices/${inv.id}">${esc(inv.number)}</a>` : t.billable ? `<span class="pill st-sent soft">Unbilled</span>` : '<span class="pill st-draft">Non-billable</span>'}</span>
              <span class="r-dur">${IF.hm(t.minutes)}</span>
              <span class="r-act">${!inv ? `<button class="icon-btn sm ${t.billable ? 'on' : ''}" data-act="time-bill" data-id="${t.id}" data-tip="${t.billable ? 'Billable' : 'Non-billable'}" aria-label="Toggle billable">${icon('dollar')}</button>` : ''}<button class="icon-btn sm" data-act="time-continue" data-id="${t.id}" data-tip="Continue" aria-label="Continue this task">${icon('play')}</button><button class="icon-btn sm" data-act="time-edit" data-id="${t.id}" aria-label="Edit entry">${icon('edit')}</button></span>
            </div>`; }).join('')}</div></section>`).join('') + (list.length > shown.length ? `<p class="muted center">Showing the latest ${shown.length} of ${list.length} entries.</p>` : '')
        : empty('No time entries', 'Start the timer or add an entry by hand.', '')}`;
  }
  function parseDuration(s) {
    s = String(s || '').trim();
    if (!s) return 0;
    if (/^\d+:\d{1,2}$/.test(s)) { const [h, m] = s.split(':').map(Number); return h * 60 + m; }
    const hm = s.match(/^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m)?$/i);
    if (hm && (hm[1] || hm[2])) return Math.round((Number(hm[1]) || 0) * 60 + (Number(hm[2]) || 0));
    const n = Number(s); return isNaN(n) ? NaN : Math.round(n * 60);
  }
  function timeModal(t) {
    const isNew = !t;
    if (!S.projects.length) return toast('Create a project first');
    t = t || { projectId: (S.timer && S.timer.projectId) || '', desc: '', date: T(), minutes: 60, billable: true };
    const locked = !!t.invoiceId;
    modal({
      title: isNew ? 'Add time entry' : 'Edit time entry', submit: isNew ? 'Add entry' : 'Save',
      body: `${locked ? '<p class="note">This entry is on an invoice. Edits will not change that invoice.</p>' : ''}<div class="fgrid two">
        <label class="f span-2">Project<select name="projectId">${projectOptions(t.projectId)}</select></label>
        <label class="f span-2">Description<input name="desc" value="${esc(t.desc)}" placeholder="What did you work on?"></label>
        <label class="f">Date<input type="date" name="date" value="${esc(t.date)}" required></label>
        <label class="f">Duration<input name="dur" value="${IF.hm(t.minutes)}" placeholder="1:30, 1.5 or 1h 30m" required></label>
        <label class="check span-2"><input type="checkbox" name="billable" ${t.billable ? 'checked' : ''}><span>Billable</span></label>
      </div>${!isNew ? `<button type="button" class="btn ghost danger-t sm" data-act="time-del" data-id="${t.id}">${icon('trash')}Delete entry</button>` : ''}`,
      onSubmit: data => {
        const m = parseDuration(data.dur);
        if (!data.projectId) { modalError('Choose a project'); return false; }
        if (!(m > 0) || m > 24 * 60) { modalError('Enter a duration like 1:30 or 1.5'); return false; }
        if (!data.date) { modalError('Choose a date'); return false; }
        const obj = { projectId: data.projectId, desc: data.desc.trim() || 'Work session', date: data.date, minutes: m, billable: !!data.billable };
        if (isNew) S.time.push({ id: IF.uid(), invoiceId: null, ...obj });
        else Object.assign(S.time.find(x => x.id === t.id), obj);
        save(); render(); toast(isNew ? `Added ${IF.hm(m)} hrs` : 'Entry saved');
      }
    });
  }

  /* =========================================================
     RECURRING
     ========================================================= */
  function viewRecurring() {
    const list = [...S.recurring].sort((a, b) => (b.active - a.active) || IF.nextRun(a).localeCompare(IF.nextRun(b)));
    const monthly = sum(S.recurring.filter(r => r.active && !IF.recurringDone(r)), r => {
      const tot = IF.totals(r).total;
      return { weekly: tot * 52 / 12, biweekly: tot * 26 / 12, monthly: tot, quarterly: tot / 3, yearly: tot / 12 }[r.frequency];
    });
    return `
      <div class="page-head"><div><h1>Recurring</h1><p class="sub">${money(monthly)} a month in scheduled billing. Invoices are issued automatically on their date.</p></div>
        <div class="actions"><a class="btn primary" href="#/recurring/new">${icon('plus')}New recurring invoice</a></div></div>
      ${list.length ? `<div class="rows">${list.map(r => {
        const c = client(r.clientId), done = IF.recurringDone(r), issued = S.invoices.filter(i => i.recurringId === r.id);
        const state = !r.active ? 'Paused' : done ? 'Ended' : `Next on ${IF.fmtDate(IF.nextRun(r))}`;
        return `<div class="row rec-row ${!r.active || done ? 'archived' : ''}">
          <span class="r-main"><strong>${esc(r.name || (c ? c.name : 'Recurring invoice'))}</strong><span>${esc(c ? c.name : 'No client')} · ${IF.FREQ[r.frequency].label}${r.endDate ? ` until ${IF.fmtDate(r.endDate)}` : ''}</span></span>
          <span class="r-date"><span>${state}</span><span class="muted">${issued.length} issued · ${r.autoSend ? 'sent automatically' : 'created as drafts'}</span></span>
          <span class="r-amt"><strong>${money(IF.totals(r).total)}</strong><span class="muted">per invoice</span></span>
          <span class="r-act">
            <label class="switch" data-tip="${r.active ? 'Pause' : 'Resume'}"><input type="checkbox" data-act-change="rec-toggle" data-id="${r.id}" ${r.active ? 'checked' : ''} ${done ? 'disabled' : ''}><i></i></label>
            ${r.active && !done ? `<button class="btn xs ghost" data-act="rec-now" data-id="${r.id}">Issue now</button>` : ''}
            <a class="icon-btn sm" href="#/recurring/${r.id}/edit" aria-label="Edit">${icon('edit')}</a>
            <button class="icon-btn sm" data-act="rec-del" data-id="${r.id}" aria-label="Delete">${icon('trash')}</button></span>
        </div>`;
      }).join('')}</div>`
        : empty('No recurring invoices', 'Set up retainers and subscriptions once. InvoiceFlow issues each invoice on schedule.', '<a class="btn primary" href="#/recurring/new">Create one</a>')}`;
  }

  /* =========================================================
     SETTINGS
     ========================================================= */
  const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR', 'PKR', 'AED', 'SAR', 'SGD', 'JPY', 'CHF', 'NZD', 'ZAR', 'BRL', 'MXN'];
  function viewSettings() {
    const s = S.settings, b = s.business;
    return `
      <div class="page-head"><div><h1>Settings</h1><p class="sub">These details appear on every invoice.</p></div></div>
      <form class="settings" id="settings-form">
        <div class="card"><h2>Your business</h2>
          <div class="fgrid two">
            <label class="f">Business or your name<input name="b.name" value="${esc(b.name)}"></label>
            <label class="f">Email<input type="email" name="b.email" value="${esc(b.email)}"></label>
            <label class="f">Phone<input name="b.phone" value="${esc(b.phone)}"></label>
            <label class="f">Website<input name="b.website" value="${esc(b.website)}"></label>
            <label class="f">Address<textarea name="b.address" rows="3">${esc(b.address)}</textarea></label>
            <label class="f">Tax / VAT ID <span class="opt">optional</span><input name="b.taxId" value="${esc(b.taxId)}"></label>
          </div></div>
        <div class="card"><h2>Invoice defaults</h2>
          <div class="fgrid three">
            <label class="f">Currency<select name="currency">${CURRENCIES.map(c => `<option ${c === s.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
            <label class="f">Number prefix<input name="prefix" value="${esc(s.prefix)}"></label>
            <label class="f">Next number<input type="number" min="1" name="nextNumber" value="${esc(s.nextNumber)}"></label>
            <label class="f">Payment terms<select name="termsDays">${[0, 7, 14, 30, 45, 60].map(n => `<option value="${n}" ${Number(s.termsDays) === n ? 'selected' : ''}>${n ? `Net ${n}` : 'Due on receipt'}</option>`).join('')}</select></label>
            <label class="f">Default tax %<input type="number" step="0.01" min="0" name="taxRate" value="${esc(s.taxRate)}"></label>
          </div>
          <div class="fgrid two">
            <label class="f">Payment instructions<textarea name="payment" rows="4" placeholder="Bank details, payment link…">${esc(s.payment)}</textarea></label>
            <label class="f">Default notes<textarea name="notes" rows="4">${esc(s.notes)}</textarea></label>
          </div>
          <h3 class="sec">Default template</h3>
          <div id="set-tpl">${templatePicker(s, 'set-tpl')}</div>
        </div>
        <div class="save-bar"><button class="btn primary" type="submit">Save settings</button></div>
      </form>
      <div class="card"><h2>Your data</h2>
        <p class="muted">Everything is stored in this browser only. Export a backup to move it to another device.</p>
        <div class="btn-row"><button class="btn ghost" data-act="export">${icon('pdf')}Export backup (.json)</button>
          <label class="btn ghost">Import backup<input type="file" accept="application/json,.json" id="import-file" hidden></label>
          <button class="btn ghost" data-act="demo">Load demo data</button>
          <button class="btn ghost danger-t" data-act="wipe">${icon('trash')}Erase everything</button></div>
      </div>`;
  }
  document.addEventListener('submit', e => {
    if (e.target.id === 'timer-form') {
      e.preventDefault();
      const f = e.target;
      if (!f.projectId.value) return toast('Choose a project to track against');
      S.timer = { projectId: f.projectId.value, desc: f.desc.value.trim(), startedAt: Date.now(), billable: true };
      save(); render(); return;
    }
    if (e.target.id !== 'settings-form') return;
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target)), s = S.settings;
    Object.keys(s.business).forEach(k => (s.business[k] = (d['b.' + k] || '').trim()));
    s.currency = d.currency; s.prefix = d.prefix; s.nextNumber = Math.max(1, parseInt(d.nextNumber, 10) || 1);
    s.termsDays = Number(d.termsDays); s.taxRate = Number(d.taxRate) || 0; s.payment = d.payment.trim(); s.notes = d.notes.trim();
    save(); render(); toast('Settings saved');
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'import-file' && el.files[0]) {
      const r = new FileReader();
      r.onload = () => {
        try {
          const data = JSON.parse(r.result);
          if (!data || !Array.isArray(data.invoices) || !Array.isArray(data.clients)) throw new Error('bad');
          confirmBox('Replace your data?', `This backup has ${data.clients.length} clients and ${data.invoices.length} invoices. It will replace everything currently in InvoiceFlow.`, 'Replace data', () => {
            IF.save(data); S = IF.load(); render(); toast('Backup imported');
          });
        } catch { toast('That file is not an InvoiceFlow backup'); }
      };
      r.readAsText(el.files[0]); el.value = '';
    }
    const a = el.dataset.actChange;
    if (a === 'time-project') { const u = new URLSearchParams(route().q); if (el.value) u.set('p', el.value); else u.delete('p'); go(`#/time${u.toString() ? '?' + u : ''}`); }
    if (a === 'rec-toggle') { const r = S.recurring.find(x => x.id === el.dataset.id); r.active = el.checked; const made = r.active ? IF.runRecurring(S) : []; save(); render(); toast(r.active ? (made.length ? `Resumed. ${made.length} catch-up invoice${made.length === 1 ? '' : 's'} issued.` : 'Resumed') : 'Paused'); }
  });

  /* =========================================================
     ACTIONS
     ========================================================= */
  const A = {
    'modal-close': () => closeModal(),
    menu: () => document.body.classList.toggle('nav-open'),
    theme: () => {
      const dark = applyThemeBtn();
      document.documentElement.dataset.theme = dark ? 'light' : 'dark';
      try { localStorage.setItem('invoiceflow.theme', document.documentElement.dataset.theme); } catch {}
      applyThemeBtn();
    },
    // editor
    'item-add': () => { ed.data.items.push({ desc: '', qty: 1, rate: (client(ed.data.clientId) || {}).rate || 0 }); $('#ed-items').innerHTML = itemRows(ed.data); const ta = $$('#ed-items textarea').pop(); ta && ta.focus(); },
    'item-del': el => { ed.data.items.splice(Number(el.dataset.i), 1); if (!ed.data.items.length) ed.data.items.push({ desc: '', qty: 1, rate: 0 }); $('#ed-items').innerHTML = itemRows(ed.data); $('#ed-totals').innerHTML = totalsBlock(ed.data); },
    terms: el => { ed.data.dueDate = IF.addDays(ed.data.issueDate, Number(el.dataset.n)); render(); },
    'ed-tpl': el => { if (el.dataset.t) ed.data.template = el.dataset.t; if (el.dataset.a) ed.data.accent = el.dataset.a; render(); },
    'ed-save': el => saveEditor(!!el.dataset.send),
    'add-time': () => addTimeModal(),
    'client-new-inline': () => clientModal(null, c => { ed.data.clientId = c.id; render(); }),
    // invoice
    'inv-tpl': el => { const i = invoice(route().parts[1]); if (el.dataset.t) i.template = el.dataset.t; if (el.dataset.a) i.accent = el.dataset.a; save(); render(); },
    'set-tpl': el => { if (el.dataset.t) S.settings.template = el.dataset.t; if (el.dataset.a) S.settings.accent = el.dataset.a; save(); $('#set-tpl').innerHTML = templatePicker(S.settings, 'set-tpl'); toast('Default template saved'); },
    'mark-sent': el => { const i = invoice(el.dataset.id); i.status = 'sent'; i.sentAt = T(); save(); render(); toast(`${i.number} marked as sent`); },
    pay: el => paymentModal(invoice(el.dataset.id)),
    'pay-del': el => { const i = invoice(el.dataset.id); confirmBox('Delete payment?', 'The invoice balance will go back up by this amount.', 'Delete payment', () => { i.payments = i.payments.filter(p => p.id !== el.dataset.p); save(); render(); toast('Payment deleted'); }); },
    pdf: el => exportPDF(invoice(el.dataset.id)),
    email: el => emailInvoice(invoice(el.dataset.id)),
    remind: el => emailInvoice(invoice(el.dataset.id)),
    dup: el => {
      const src = invoice(el.dataset.id), today = T();
      const copy = { ...JSON.parse(JSON.stringify(src)), id: IF.uid(), number: IF.formatNumber(S.settings, S.settings.nextNumber++), issueDate: today, dueDate: IF.addDays(today, Math.max(0, IF.diffDays(src.issueDate, src.dueDate))), status: 'draft', sentAt: null, voidedAt: null, payments: [], recurringId: null, createdAt: today };
      copy.items = copy.items.map(({ desc, qty, rate }) => ({ desc, qty, rate }));
      S.invoices.push(copy); save(); go(`#/invoices/${copy.id}/edit`); toast(`Duplicated as ${copy.number}`);
    },
    void: el => { const i = invoice(el.dataset.id); confirmBox(`Void ${esc(i.number)}?`, 'A voided invoice stays in your records but no longer counts toward income or outstanding totals. Linked time is released so you can bill it again.', 'Void invoice', () => { i.status = 'void'; i.voidedAt = T(); S.time.forEach(t => { if (t.invoiceId === i.id) t.invoiceId = null; }); save(); render(); toast(`${i.number} voided`); }); },
    unvoid: el => { const i = invoice(el.dataset.id); i.status = 'sent'; i.voidedAt = null; (i.items || []).forEach(it => (it.timeIds || []).forEach(tid => { const t = S.time.find(x => x.id === tid); if (t && !t.invoiceId) t.invoiceId = i.id; })); save(); render(); toast('Invoice restored'); },
    'inv-del': el => { const i = invoice(el.dataset.id); confirmBox(`Delete ${esc(i.number)}?`, `This permanently removes the invoice${i.payments.length ? ` and its ${i.payments.length} recorded payment${i.payments.length === 1 ? '' : 's'}` : ''}. Linked time becomes unbilled again.`, 'Delete invoice', () => { S.invoices = S.invoices.filter(x => x.id !== i.id); S.time.forEach(t => { if (t.invoiceId === i.id) t.invoiceId = null; }); save(); go('#/invoices'); toast('Invoice deleted'); }); },
    // clients
    'client-new': () => clientModal(),
    'client-edit': el => clientModal(client(el.dataset.id)),
    'client-del': el => {
      const c = client(el.dataset.id);
      const n = S.invoices.filter(i => i.clientId === c.id).length;
      if (n) { modalError(`${c.name} has ${n} invoice${n === 1 ? '' : 's'}. Delete those first to keep your records consistent.`); return; }
      confirmBox(`Delete ${esc(c.name)}?`, 'Their projects and time entries will be deleted too.', 'Delete client', () => {
        const pids = new Set(S.projects.filter(p => p.clientId === c.id).map(p => p.id));
        S.clients = S.clients.filter(x => x.id !== c.id); S.projects = S.projects.filter(p => !pids.has(p.id)); S.time = S.time.filter(t => !pids.has(t.projectId)); S.recurring = S.recurring.filter(r => r.clientId !== c.id);
        if (S.timer && pids.has(S.timer.projectId)) S.timer = null;
        save(); go('#/clients'); toast('Client deleted');
      });
    },
    // projects
    'project-new': el => projectModal(null, el.dataset.client),
    'project-edit': el => projectModal(project(el.dataset.id)),
    'project-del': el => {
      const p = project(el.dataset.id), billed = S.time.some(t => t.projectId === p.id && t.invoiceId);
      if (billed) { modalError('This project has invoiced time. Archive it instead.'); return; }
      confirmBox(`Delete ${esc(p.name)}?`, 'Its time entries will be deleted too.', 'Delete project', () => { S.projects = S.projects.filter(x => x.id !== p.id); S.time = S.time.filter(t => t.projectId !== p.id); if (S.timer && S.timer.projectId === p.id) S.timer = null; save(); render(); toast('Project deleted'); });
    },
    // time
    'timer-start': el => { if (S.timer) stopTimer(); S.timer = { projectId: el.dataset.p, desc: '', startedAt: Date.now(), billable: true }; save(); render(); toast(`Timer started for ${project(el.dataset.p).name}`); },
    'timer-stop': () => { stopTimer(); render(); },
    'timer-discard': () => confirmBox('Discard timer?', `The ${clock(elapsedMin())} tracked so far will not be saved.`, 'Discard', () => { S.timer = null; save(); render(); }),
    'time-new': () => timeModal(),
    'time-edit': el => timeModal(S.time.find(t => t.id === el.dataset.id)),
    'time-del': el => { S.time = S.time.filter(t => t.id !== el.dataset.id); save(); closeModal(); render(); toast('Entry deleted'); },
    'time-bill': el => { const t = S.time.find(x => x.id === el.dataset.id); t.billable = !t.billable; save(); render(); },
    'time-continue': el => { const t = S.time.find(x => x.id === el.dataset.id); if (S.timer) stopTimer(); S.timer = { projectId: t.projectId, desc: t.desc, startedAt: Date.now(), billable: t.billable }; save(); render(); toast('Timer started'); },
    // recurring
    'rec-now': el => { const r = S.recurring.find(x => x.id === el.dataset.id); const inv = IF.issueFromRecurring(S, r, T()); save(); toast(`${inv.number} issued`); go(`#/invoices/${inv.id}`); },
    'rec-del': el => { const r = S.recurring.find(x => x.id === el.dataset.id); confirmBox('Delete recurring profile?', 'Invoices it already issued are kept. No new ones will be created.', 'Delete', () => { S.recurring = S.recurring.filter(x => x.id !== r.id); save(); render(); toast('Recurring profile deleted'); }); },
    // data
    export: () => {
      const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `invoiceflow-backup-${T()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('Backup downloaded');
    },
    demo: () => confirmBox('Load demo data?', 'This replaces everything with a sample freelancer’s clients, invoices and time.', 'Load demo', () => { S = IF.seed(); save(); go('#/dashboard'); toast('Demo data loaded'); }),
    wipe: () => confirmBox('Erase everything?', 'All clients, invoices, time and settings will be deleted from this browser. Export a backup first if you might need it.', 'Erase everything', () => { S = IF.empty(); save(); go('#/settings'); toast('All data erased'); })
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = A[el.dataset.act];
    if (!fn) return;
    e.preventDefault();
    fn(el, e);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#modal-root').innerHTML) closeModal();
    if ((e.metaKey || e.ctrlKey) && e.key === 's' && ed && $('#editor')) { e.preventDefault(); saveEditor(false); }
  });
  // leaving the editor discards its working copy
  window.addEventListener('hashchange', () => { if (ed && !location.hash.includes('/new') && !location.hash.endsWith('/edit')) ed = null; });
  window.addEventListener('storage', e => { if (e.key === 'invoiceflow.v1') { S = IF.load(); render(); } });

  /* ---------- boot ---------- */
  applyThemeBtn();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyThemeBtn);
  matchMedia('(max-width: 639px)').addEventListener('change', () => { if (route().parts[0] === 'dashboard' || !route().parts.length) render(); });
  window.addEventListener('scroll', () => tip.classList.remove('show'), { passive: true });
  const made = IF.runRecurring(S);
  save();
  render();
  if (made.length) toast(`${made.length} recurring invoice${made.length === 1 ? '' : 's'} issued today`);
})();
