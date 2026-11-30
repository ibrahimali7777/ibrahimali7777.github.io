/* DealerPulse dashboard (hash-routed SPA, no dependencies) */
(function () {
  'use strict';
  const DP = window.DP;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = DP.esc, I = DP.icon;
  const view = $('#view');
  let cleanup = [];
  let searchTerm = '';

  // ---------- shell ----------
  $('#logoMark').innerHTML = I('logo');
  $('#menuBtn').innerHTML = I('menu');
  $('#searchIc').innerHTML = I('search');
  $$('#nav a[data-ic]').forEach((a) => a.insertAdjacentHTML('afterbegin', I(a.dataset.ic)));
  const themeBtn = $('#themeBtn');
  const paintTheme = () => { themeBtn.innerHTML = I(DP.currentTheme() === 'dark' ? 'sun' : 'moon'); };
  themeBtn.addEventListener('click', () => { DP.toggleTheme(); paintTheme(); route(); });
  paintTheme();
  const appEl = $('#app');
  $('#menuBtn').addEventListener('click', () => appEl.classList.add('nav-open'));
  $('#backdrop').addEventListener('click', () => appEl.classList.remove('nav-open'));
  $('#globalSearch').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { searchTerm = e.target.value.trim(); if (location.hash.startsWith('#/inbox')) route(); else location.hash = '#/inbox'; }
  });
  const agentToggle = $('#agentToggle');
  agentToggle.checked = DP.storage.get('agentOn', true);
  agentToggle.addEventListener('change', () => { DP.storage.set('agentOn', agentToggle.checked); paintShell(); toast(agentToggle.checked ? 'AI agent is answering again' : 'AI agent paused — calls go to voicemail'); });

  function paintShell() {
    const s = DP.settings;
    $('#dealerName').textContent = s.dealerName;
    $('#dealerCity').textContent = s.city + ' · Service';
    $('#dealerAv').textContent = DP.initials(s.dealerName);
    const on = DP.storage.get('agentOn', true);
    $('#pulse').classList.toggle('off', !on);
    $('#agentState').textContent = (on ? 'Agent live · 24/7' : 'Agent paused');
    $('#agentState').title = DP.api.connected() ? 'Connected to ' + DP.api.conn().base : 'Showing demo data';
    const daily = DP.buildDaily();
    const t = daily[daily.length - 1];
    $('#agentToday').textContent = `${DP.api.connected() ? 'Live data' : 'Demo data'} · today ${t.aiTotal + todayDemo().convos} caught · ${t.bookings + todayDemo().bookings} booked`;
    const open = DP.buildConversations().filter((c) => (DP.api.connected() ? c.status === 'staff' : c.outcome === 'handoff')).length;
    $('#inboxCount').textContent = open || '';
  }

  function toast(msg) {
    const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = I('checkCircle') + '<span>' + esc(msg) + '</span>';
    $('#toasts').appendChild(el); setTimeout(() => el.remove(), 3200);
  }

  function todayDemo() {
    if (DP.api.connected()) return { bookings: 0, convos: 0, revenue: 0 };
    const start = DP.startOfDay(new Date()).getTime();
    const appts = DP.storage.get('demoAppts', []).filter((a) => (a.createdAt || 0) >= start);
    const convos = DP.storage.get('demoConvos', []).filter((c) => c.ts >= start);
    const revenue = appts.reduce((sum, a) => sum + (DP.serviceById(a.serviceId).price || 0), 0);
    return { bookings: appts.length, convos: convos.length, revenue };
  }

  // ---------- router ----------
  const ROUTES = {
    overview: { title: 'Overview', sub: () => 'What your AI desk did for ' + DP.settings.dealerName, render: renderOverview },
    inbox: { title: 'Inbox', sub: () => 'Every call and WhatsApp conversation the agent handled', render: renderInbox },
    appointments: { title: 'Appointments', sub: () => 'Service bookings by status', render: renderAppointments },
    leads: { title: 'Sales leads', sub: () => 'Enquiries answered in seconds, routed to sales', render: renderLeads },
    demo: { title: 'Live agent demo', sub: () => 'Talk to the agent exactly as a customer would', render: renderDemo },
    settings: { title: 'Agent settings', sub: () => 'What the agent knows about your dealership', render: renderSettings }
  };
  function route() {
    cleanup.forEach((f) => f()); cleanup = [];
    const parts = (location.hash.replace(/^#\/?/, '') || 'overview').split('/');
    const name = ROUTES[parts[0]] ? parts[0] : 'overview';
    const r = ROUTES[name];
    $('#pageTitle').textContent = r.title;
    $('#pageSub').textContent = r.sub();
    document.title = r.title + ' · DealerPulse';
    $$('#nav a').forEach((a) => { if (a.dataset.route === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    appEl.classList.remove('nav-open');
    paintShell();
    r.render(parts.slice(1));
  }
  window.addEventListener('hashchange', () => { route(); view.focus({ preventScroll: true }); window.scrollTo(0, 0); });

  // ---------- helpers ----------
  const CHANNEL = { whatsapp: { label: 'WhatsApp', ic: 'whatsapp' }, call: { label: 'Call', ic: 'phone' }, voice: { label: 'Call', ic: 'phone' }, web: { label: 'Website', ic: 'chat' } };
  const OUTCOME = {
    booked: { label: 'Booked', cls: 'badge-good', ic: 'check' },
    lead: { label: 'Sales lead', cls: 'badge-accent', ic: 'zap' },
    answered: { label: 'Answered', cls: 'badge-info', ic: 'chat' },
    handoff: { label: 'Needs staff', cls: 'badge-warn', ic: 'handoff' }
  };
  const LANG = { en: 'English', ur: 'Urdu', ar: 'Arabic' };
  const STATUS = {
    booked: { label: 'Booked', cls: 'badge-info' },
    confirmed: { label: 'Confirmed', cls: 'badge-accent' },
    in_service: { label: 'In service', cls: 'badge-warn' },
    ready: { label: 'Ready', cls: 'badge-good' }
  };
  const STAGES = {
    new: { label: 'New', cls: 'badge-info' }, contacted: { label: 'Contacted', cls: 'badge' },
    test_drive: { label: 'Test drive', cls: 'badge-accent' }, negotiation: { label: 'Negotiation', cls: 'badge-warn' },
    won: { label: 'Won', cls: 'badge-good' }, lost: { label: 'Lost', cls: 'badge-bad' }
  };
  const badge = (o) => `<span class="badge ${o.cls}">${o.ic ? I(o.ic) : ''}${esc(o.label)}</span>`;
  const avatar = (name) => `<div class="avatar" aria-hidden="true">${esc(DP.initials(name))}</div>`;

  // ---------- charts ----------
  function niceMax(v, ticks) {
    const raw = v / ticks; const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
    return { max: step * ticks, step };
  }
  function moneyTick(usd) { return DP.money(usd, { compact: true }); }

  function placeTip(tip, wrap, x, y) {
    const w = tip.offsetWidth, h = tip.offsetHeight, W = wrap.clientWidth;
    let left = x + 14; if (left + w > W) left = x - w - 14; if (left < 0) left = 0;
    let top = y - h / 2; if (top < 0) top = 0;
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
  }

  function stackedBars(wrap, rows) {
    // rows: [{label, date, a (AI caught), b (staff)}]
    const W = Math.max(300, wrap.clientWidth), H = 250, m = { t: 12, r: 8, b: 26, l: 38 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const { max, step } = niceMax(Math.max(...rows.map((r) => r.a + r.b)), 4);
    const band = iw / rows.length, bw = Math.max(3, Math.min(26, band * 0.62));
    const y = (v) => m.t + ih - (v / max) * ih;
    let g = '';
    for (let v = 0; v <= max; v += step) g += `<line class="${v === 0 ? 'baseline' : 'gridline'}" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${DP.num(v)}</text>`;
    const every = Math.ceil(rows.length / (W < 500 ? 4 : 7));
    let bars = '', hits = '';
    rows.forEach((r, i) => {
      const cx = m.l + band * i + band / 2, x = cx - bw / 2;
      const ya = y(r.a), yb = y(r.a + r.b) ;
      const hA = m.t + ih - ya;
      bars += `<rect class="s1" x="${x}" y="${ya}" width="${bw}" height="${Math.max(0, hA)}"/>`;
      const top = yb, bottom = ya - 2, hB = bottom - top, rr = Math.min(4, bw / 2, Math.max(0, hB));
      if (hB > 0) bars += `<path class="s2" d="M${x},${bottom} V${top + rr} Q${x},${top} ${x + rr},${top} H${x + bw - rr} Q${x + bw},${top} ${x + bw},${top + rr} V${bottom} Z"/>`;
      if (i % every === 0 || i === rows.length - 1) g += `<text class="tick" x="${cx}" y="${H - 6}" text-anchor="middle">${esc(r.label)}</text>`;
      hits += `<rect class="hit" data-i="${i}" x="${m.l + band * i}" y="${m.t}" width="${band}" height="${ih}"/>`;
    });
    wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily calls and chats: caught by AI versus answered by staff">${g}<rect class="hover-col" id="hc" x="0" y="${m.t}" width="${band}" height="${ih}" style="display:none"/>${bars}${hits}</svg><div class="tooltip" role="status"></div>`;
    const tip = $('.tooltip', wrap), hc = $('#hc', wrap);
    $$('.hit', wrap).forEach((el) => {
      const show = (ev) => {
        const r = rows[+el.dataset.i];
        hc.style.display = ''; hc.setAttribute('x', el.getAttribute('x'));
        tip.innerHTML = `<div class="tt-h">${esc(DP.fmtDate(r.date))}</div><div class="tt-r"><span><i style="background:var(--series-1)"></i>Caught by AI</span><b>${r.a}</b></div><div class="tt-r"><span><i style="background:var(--series-2)"></i>Answered by staff</span><b>${r.b}</b></div><div class="tt-r"><span>Total</span><b>${r.a + r.b}</b></div>`;
        tip.classList.add('show');
        const rect = wrap.getBoundingClientRect();
        const px = ev.touches ? ev.touches[0].clientX : ev.clientX, py = ev.touches ? ev.touches[0].clientY : ev.clientY;
        placeTip(tip, wrap, px - rect.left, py - rect.top);
      };
      el.addEventListener('mousemove', show); el.addEventListener('touchstart', show, { passive: true });
      el.addEventListener('mouseleave', () => { tip.classList.remove('show'); hc.style.display = 'none'; });
    });
  }

  function lineChart(wrap, rows) {
    // rows: [{date, v (USD cumulative)}]
    const W = Math.max(300, wrap.clientWidth), H = 250, m = { t: 14, r: 16, b: 26, l: 54 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const { max, step } = niceMax(Math.max(...rows.map((r) => r.v)) * 1.05, 4);
    const x = (i) => m.l + (rows.length === 1 ? iw / 2 : (i / (rows.length - 1)) * iw);
    const y = (v) => m.t + ih - (v / max) * ih;
    let g = '';
    for (let v = 0; v <= max + 0.001; v += step) g += `<line class="${v === 0 ? 'baseline' : 'gridline'}" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${esc(moneyTick(v))}</text>`;
    const every = Math.ceil(rows.length / (W < 500 ? 4 : 7));
    rows.forEach((r, i) => { if (i % every === 0 || i === rows.length - 1) g += `<text class="tick" x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(r.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}</text>`; });
    const pts = rows.map((r, i) => `${x(i).toFixed(1)},${y(r.v).toFixed(1)}`);
    const area = `M${x(0)},${y(0)} L${pts.join(' L')} L${x(rows.length - 1)},${y(0)} Z`;
    const last = rows[rows.length - 1];
    wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative recovered revenue">${g}<path class="area1" d="${area}"/><path class="line1" d="M${pts.join(' L')}"/>
      <circle class="dot" cx="${x(rows.length - 1)}" cy="${y(last.v)}" r="4.5"/>
      <text class="dlabel" x="${x(rows.length - 1) - 8}" y="${y(last.v) - 12}" text-anchor="end">${esc(DP.money(last.v, { compact: true }))}</text>
      <line class="cross" id="cx" x1="0" x2="0" y1="${m.t}" y2="${m.t + ih}" style="display:none"/><circle class="dot" id="cd" r="5" style="display:none"/>
      <rect class="hit" x="${m.l}" y="${m.t}" width="${iw}" height="${ih}"/></svg><div class="tooltip" role="status"></div>`;
    const tip = $('.tooltip', wrap), hit = $('.hit', wrap), cxl = $('#cx', wrap), cd = $('#cd', wrap), svg = $('svg', wrap);
    const move = (ev) => {
      const rect = svg.getBoundingClientRect();
      const px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - rect.left;
      const scale = W / rect.width;
      const i = Math.max(0, Math.min(rows.length - 1, Math.round(((px * scale - m.l) / iw) * (rows.length - 1))));
      const r = rows[i];
      cxl.style.display = ''; cxl.setAttribute('x1', x(i)); cxl.setAttribute('x2', x(i));
      cd.style.display = ''; cd.setAttribute('cx', x(i)); cd.setAttribute('cy', y(r.v));
      tip.innerHTML = `<div class="tt-h">${esc(DP.fmtDate(r.date))}</div><div class="tt-r"><span>Recovered to date</span><b>${esc(DP.money(r.v))}</b></div><div class="tt-r"><span>That day</span><b>${esc(DP.money(r.day))}</b></div>`;
      tip.classList.add('show');
      placeTip(tip, wrap, x(i) / scale, y(r.v) / scale);
    };
    hit.addEventListener('mousemove', move); hit.addEventListener('touchstart', move, { passive: true }); hit.addEventListener('touchmove', move, { passive: true });
    hit.addEventListener('mouseleave', () => { tip.classList.remove('show'); cxl.style.display = 'none'; cd.style.display = 'none'; });
  }

  function onResize(fn) {
    let t; const h = () => { clearTimeout(t); t = setTimeout(fn, 120); };
    window.addEventListener('resize', h); cleanup.push(() => { clearTimeout(t); window.removeEventListener('resize', h); });
  }

  // ---------- OVERVIEW ----------
  function renderOverview() {
    const range = DP.storage.get('range', 30);
    const all = DP.buildDaily();
    const td = todayDemo();
    const lastDay = all[all.length - 1];
    lastDay.bookings += td.bookings; lastDay.aiTotal += td.convos; lastDay.revenue += td.revenue; lastDay.showed += td.bookings;
    const rows = all.slice(-range);
    const prev = range === 7 ? all.slice(-14, -7) : null;
    const sum = (arr, k) => arr.reduce((s, r) => s + r[k], 0);
    const rev = sum(rows, 'revenue'), caught = sum(rows, 'aiTotal'), booked = sum(rows, 'bookings'), showed = sum(rows, 'showed');
    const delta = (k) => {
      if (!prev) return '';
      const a = sum(rows, k), b = sum(prev, k); if (!b) return '';
      const p = ((a - b) / b) * 100;
      return `<span class="${p >= 0 ? 'up' : ''}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(0)}%</span> vs previous 7 days`;
    };
    const fee = 999 * (range / 30);
    const convos = DP.buildConversations();
    const appts = DP.buildAppointments();
    const todayStart = DP.startOfDay(new Date()).getTime(), tomorrow = todayStart + 86400000;
    const todays = appts.filter((a) => a.start >= todayStart && a.start < tomorrow);

    view.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div class="segmented" role="group" aria-label="Date range">
          <button type="button" data-range="7" aria-pressed="${range === 7}">Last 7 days</button>
          <button type="button" data-range="30" aria-pressed="${range === 30}">Last 30 days</button>
        </div>
        <a class="btn btn-primary btn-sm" href="#/demo">${I('bot')} Test the agent</a>
      </div>
      <section class="kpis" aria-label="Key metrics">
        <div class="kpi hero-kpi"><div class="k"><span class="ic">${I('money')}</span>Recovered revenue</div><div class="v">${esc(DP.money(rev))}</div><div class="d">${prev ? delta('revenue') : `<span class="up">${(rev / fee).toFixed(1)}×</span> your DealerPulse fee`}</div></div>
        <div class="kpi"><div class="k"><span class="ic">${I('phoneMissed')}</span>Calls & chats caught</div><div class="v">${DP.num(caught)}</div><div class="d">${prev ? delta('aiTotal') : 'would have gone unanswered'}</div></div>
        <div class="kpi"><div class="k"><span class="ic">${I('calendar')}</span>Appointments booked</div><div class="v">${DP.num(booked)}</div><div class="d">${prev ? delta('bookings') : `${Math.round((showed / booked) * 100)}% showed up`}</div></div>
        <div class="kpi"><div class="k"><span class="ic">${I('clock')}</span>Avg. first response</div><div class="v">4s</div><div class="d">Industry average: hours</div></div>
      </section>

      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <div><h3>Calls & chats per day</h3><p>Everything your team couldn't pick up was caught by the agent</p></div>
            <button class="btn btn-ghost btn-sm" type="button" id="tblToggle" aria-pressed="false">${I('table')} Table</button>
          </div>
          <div class="legend" style="margin-bottom:10px"><span><i style="background:var(--series-1)"></i>Caught by AI</span><span><i style="background:var(--series-2)"></i>Answered by staff</span></div>
          <div class="chart" id="barChart"></div>
          <div id="barTable" hidden></div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Top reasons customers contact you</h3><p>Handled by the agent, ${range === 7 ? 'last 7 days' : 'last 30 days'}</p></div></div>
          <div class="bars-h" id="intents"></div>
        </section>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-head"><div><h3>Recovered revenue</h3><p>Cumulative, from appointments that showed up</p></div></div>
          <div class="chart" id="lineChart"></div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Today's appointments</h3><p>${todays.length} on the schedule</p></div><a class="btn btn-ghost btn-sm" href="#/appointments">View all</a></div>
          <div class="feed">${todays.length ? todays.slice(0, 6).map((a) => `
            <div class="feed-item"><div class="ic">${I('wrench')}</div><div class="body"><b>${esc(a.name)}</b> · ${esc(a.vehicle)}<div class="t">${esc(DP.fmtTime(new Date(a.start).getHours(), new Date(a.start).getMinutes()))} · ${esc(a.serviceName || DP.serviceById(a.serviceId).name)}</div></div>${badge(STATUS[a.status])}</div>`).join('') : '<div class="empty">No appointments today.</div>'}
          </div>
        </section>
      </div>

      <div class="grid-2-even">
        <section class="card">
          <div class="card-head"><div><h3>From conversation to repair order</h3><p>${range === 7 ? 'Last 7 days' : 'Last 30 days'}</p></div></div>
          <div class="funnel">
            <div class="stage"><div class="n">${DP.num(caught)}</div><div class="k">Conversations</div></div>
            <div class="stage"><div class="n">${DP.num(caught * 0.58)}</div><div class="k">Wanted service</div></div>
            <div class="stage"><div class="n">${DP.num(booked)}</div><div class="k">Booked</div></div>
            <div class="stage"><div class="n">${DP.num(showed)}</div><div class="k">Showed up</div></div>
            <div class="stage"><div class="n">${esc(DP.money(rev, { compact: true }))}</div><div class="k">Revenue</div></div>
          </div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Latest conversations</h3><p>Handled by ${esc(DP.settings.agentName)} (AI)</p></div><a class="btn btn-ghost btn-sm" href="#/inbox">Open inbox</a></div>
          <div class="feed">${convos.slice(0, 5).map((c) => `
            <a class="feed-item" href="#/inbox/${esc(c.id)}" style="color:inherit;text-decoration:none"><div class="ic">${I(CHANNEL[c.channel].ic)}</div><div class="body"><b>${esc(c.name)}</b> · ${esc(c.intent)}<div class="t">${esc(DP.relTime(c.ts))} · ${esc(LANG[c.lang] || c.lang)}</div></div>${badge(OUTCOME[c.outcome] || OUTCOME.answered)}</a>`).join('')}
          </div>
        </section>
      </div>`;

    $$('[data-range]', view).forEach((b) => b.addEventListener('click', () => { DP.storage.set('range', +b.dataset.range); renderOverview(); }));

    const barRows = rows.map((r) => ({ label: r.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), date: r.date, a: r.aiTotal, b: r.staff }));
    let cum = 0;
    const lineRows = rows.map((r) => { cum += r.revenue; return { date: r.date, v: cum, day: r.revenue }; });
    const draw = () => { if (!$('#barChart') || !$('#lineChart')) return; stackedBars($('#barChart'), barRows); lineChart($('#lineChart'), lineRows); };
    draw(); onResize(draw);

    $('#barTable').innerHTML = `<div class="table-wrap" style="margin:0"><table class="tbl"><thead><tr><th>Date</th><th class="num">Caught by AI</th><th class="num">Answered by staff</th><th class="num">Booked</th></tr></thead><tbody>${rows.slice().reverse().map((r) => `<tr><td>${esc(DP.fmtDate(r.date))}</td><td class="num">${r.aiTotal}</td><td class="num">${r.staff}</td><td class="num">${r.bookings}</td></tr>`).join('')}</tbody></table></div>`;
    $('#tblToggle').addEventListener('click', (e) => {
      const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
      e.currentTarget.setAttribute('aria-pressed', String(on));
      $('#barChart').hidden = on; $('#barTable').hidden = !on;
      e.currentTarget.innerHTML = on ? I('trend') + ' Chart' : I('table') + ' Table';
    });

    const r = DP.rng(range);
    const intents = [['Service booking', 0.34], ['Is my car ready?', 0.22], ['Price question', 0.15], ['Test drive / buying', 0.11], ['Hours & location', 0.09], ['Recall & warranty', 0.05], ['Other', 0.04]]
      .map(([k, p]) => [k, Math.round(caught * p * (0.9 + r() * 0.2))]);
    const imax = Math.max(...intents.map((x) => x[1]));
    $('#intents').innerHTML = intents.map(([k, v]) => `<div class="bar-row"><span class="lbl" title="${esc(k)}">${esc(k)}</span><div class="track"><div class="fill" style="width:${(v / imax) * 100}%"></div></div><span class="val">${DP.num(v)}</span></div>`).join('');
  }

  // ---------- INBOX ----------
  function renderInbox(params) {
    const all = DP.buildConversations();
    const filter = DP.storage.get('inboxFilter', 'all');
    const filters = [['all', 'All'], ['call', 'Calls'], ['whatsapp', 'WhatsApp'], ['booked', 'Booked'], ['handoff', 'Needs staff']];
    const term = searchTerm.toLowerCase();
    const list = all.filter((c) => {
      if (filter === 'call' || filter === 'whatsapp') { if (c.channel !== filter) return false; }
      else if (filter !== 'all' && c.outcome !== filter) return false;
      if (term && !(c.name + ' ' + c.vehicle + ' ' + c.intent + ' ' + c.summary).toLowerCase().includes(term)) return false;
      return true;
    });
    const selId = params[0] || (window.innerWidth > 860 && list[0] ? list[0].id : null);
    const sel = all.find((c) => c.id === selId);
    const staff = DP.storage.get('staffReplies', {});

    view.innerHTML = `
      ${term ? `<div class="pill-row"><span class="badge badge-accent">Search: “${esc(searchTerm)}”</span><button class="btn btn-ghost btn-sm" id="clearSearch">Clear</button></div>` : ''}
      <section class="card inbox ${params[0] ? 'show-thread' : ''}">
        <div class="inbox-list">
          <div class="inbox-filters" role="group" aria-label="Filter conversations">${filters.map(([k, l]) => `<button type="button" class="btn btn-sm ${filter === k ? 'btn-primary' : 'btn-ghost'}" data-f="${k}">${l}</button>`).join('')}</div>
          ${list.length ? list.map((c) => `
            <button type="button" class="convo" role="option" aria-selected="${c.id === selId}" data-id="${esc(c.id)}">
              ${avatar(c.name)}
              <div class="meta">
                <div class="row1"><span class="nm">${esc(c.name)}</span><span class="tm">${esc(DP.relTime(c.ts))}</span></div>
                <div class="pv" ${c.lang === 'ar' ? 'dir="rtl"' : ''}>${esc((c.messages[c.messages.length - 1] || {}).text || '')}</div>
                <div class="tags"><span class="badge">${I(CHANNEL[c.channel].ic)}${CHANNEL[c.channel].label}</span>${badge(OUTCOME[c.outcome] || OUTCOME.answered)}${c.demo ? '<span class="badge badge-accent">Demo</span>' : ''}</div>
              </div>
            </button>`).join('') : '<div class="empty">No conversations match.</div>'}
        </div>
        <div class="thread">
          ${sel ? `
            <div class="thread-head">
              <a class="icon-btn back-btn" href="#/inbox" aria-label="Back to list">${I('arrowLeft')}</a>
              ${avatar(sel.name)}
              <div><div style="font-weight:700">${esc(sel.name)}</div><div class="small muted">${esc(sel.phone)}${sel.vehicle ? ' · ' + esc(sel.vehicle) : ''} · ${esc(LANG[sel.lang] || '')}</div></div>
              <div class="spacer"></div>
              <span class="badge">${I(CHANNEL[sel.channel].ic)}${CHANNEL[sel.channel].label}${sel.channel === 'call' ? ' transcript' : ''}</span>
              ${badge(OUTCOME[sel.outcome] || OUTCOME.answered)}
              ${sel.status === 'staff' ? `<span class="badge badge-warn">${I('handoff')}Staff handling</span><button type="button" class="btn btn-ghost btn-sm" id="releaseBtn">${I('bot')} Hand back to AI</button>` : ''}
            </div>
            <div class="thread-summary">${I('sparkles')}<div><b>AI summary:</b> ${esc(sel.summary)}${sel.afterHours ? ' <span class="badge" style="margin-left:4px">After hours</span>' : ''}</div></div>
            <div class="chat-log" id="threadLog">
              ${sel.messages.map((m) => `<div class="msg ${m.from === 'customer' ? 'in' : 'out'}" ${/[؀-ۿ]/.test(m.text) ? 'dir="rtl"' : ''}>${esc(m.text)}<span class="time">${m.from === 'customer' ? esc(sel.name.split(' ')[0]) : (m.from === 'staff' ? 'Staff' : 'AI · ' + esc(DP.settings.agentName))} · ${new Date(m.ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span></div>`).join('')}
              ${(staff[sel.id] || []).map((m) => `<div class="msg out">${esc(m.text)}<span class="time">Staff · ${new Date(m.ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span></div>`).join('')}
            </div>
            <form class="chat-input" id="staffForm"><label class="sr-only" for="staffInput">Reply as staff</label><input id="staffInput" placeholder="Take over and reply as staff…" autocomplete="off"><button class="send-btn" type="submit" aria-label="Send">${I('send')}</button></form>
          ` : '<div class="empty" style="margin:auto">Select a conversation</div>'}
        </div>
      </section>`;

    const cs = $('#clearSearch'); if (cs) cs.addEventListener('click', () => { searchTerm = ''; $('#globalSearch').value = ''; renderInbox(params); });
    $$('[data-f]', view).forEach((b) => b.addEventListener('click', () => { DP.storage.set('inboxFilter', b.dataset.f); renderInbox(params); }));
    $$('.convo', view).forEach((b) => b.addEventListener('click', () => { location.hash = '#/inbox/' + b.dataset.id; }));
    const tl = $('#threadLog'); if (tl) tl.scrollTop = tl.scrollHeight;
    const sf = $('#staffForm');
    const rb = $('#releaseBtn');
    if (rb) rb.addEventListener('click', () => DP.api.release(sel.id).then(() => { toast('The AI agent will answer this customer again'); renderInbox([sel.id]); }).catch((err) => toast(err.message)));
    if (sf) sf.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = $('#staffInput').value.trim(); if (!v) return;
      if (DP.api.connected()) {
        $('#staffInput').disabled = true;
        DP.api.reply(sel.id, v).then((r) => { toast(r.delivered ? 'Reply sent to ' + sel.name.split(' ')[0] : 'Saved, but not delivered: ' + r.error); renderInbox([sel.id]); })
          .catch((err) => { toast(err.message); $('#staffInput').disabled = false; });
        return;
      }
      const map = DP.storage.get('staffReplies', {}); (map[sel.id] = map[sel.id] || []).push({ text: v, ts: Date.now() }); DP.storage.set('staffReplies', map);
      renderInbox([sel.id]); toast('Reply sent to ' + sel.name.split(' ')[0]);
    });
  }

  // ---------- APPOINTMENTS ----------
  function renderAppointments() {
    const scope = DP.storage.get('apptScope', 'all');
    const todayStart = DP.startOfDay(new Date()).getTime(), tomorrow = todayStart + 86400000;
    let appts = DP.buildAppointments();
    if (scope === 'today') appts = appts.filter((a) => a.start >= todayStart && a.start < tomorrow);
    if (scope === 'upcoming') appts = appts.filter((a) => a.start >= tomorrow);
    if (scope === 'ai') appts = appts.filter((a) => a.source === 'AI agent');
    const order = ['booked', 'confirmed', 'in_service', 'ready'];
    const next = { booked: 'confirmed', confirmed: 'in_service', in_service: 'ready' };
    const nextLabel = { booked: 'Confirm', confirmed: 'Check in', in_service: 'Mark ready' };
    const totalValue = appts.reduce((s, a) => s + (DP.serviceById(a.serviceId).price || 0), 0);
    const aiCount = appts.filter((a) => a.source === 'AI agent').length;
    const fresh = DP.storage.get('flashAppt', null);

    view.innerHTML = `
      <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center">
        <div class="segmented" role="group" aria-label="Show">
          ${[['all', 'All'], ['today', 'Today'], ['upcoming', 'Upcoming'], ['ai', 'Booked by AI']].map(([k, l]) => `<button type="button" data-s="${k}" aria-pressed="${scope === k}">${l}</button>`).join('')}
        </div>
        <div class="pill-row"><span class="badge badge-accent">${I('bot')}${aiCount} booked by AI</span><span class="badge badge-good">${I('money')}${esc(DP.money(totalValue))} est. value</span></div>
      </div>
      <div class="board">
        ${order.map((st) => {
          const items = appts.filter((a) => a.status === st);
          return `<section class="col" aria-label="${STATUS[st].label}"><div class="col-head"><span>${STATUS[st].label}</span><span class="n">${items.length}</span></div>
            ${items.length ? items.map((a) => {
              const d = new Date(a.start); const svc = DP.serviceById(a.serviceId);
              return `<article class="appt ${fresh === a.id ? 'new-flash' : ''}">
                <div class="r1"><span>${esc(a.name)}</span><span class="tabular">${esc(DP.fmtTime(d.getHours(), d.getMinutes()))}</span></div>
                <div class="svc">${esc(a.serviceName || svc.name)} · ${esc(a.vehicle)}</div>
                <div class="r3"><span class="small muted">${esc(d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }))} · ${esc(a.ref)}</span>${a.source === 'AI agent' ? `<span class="badge badge-accent">${I('bot')}AI</span>` : '<span class="badge">Staff</span>'}</div>
                ${next[st] ? `<div class="actions"><button class="btn btn-ghost btn-sm" data-adv="${esc(a.id)}" data-to="${next[st]}">${nextLabel[st]} ${I('arrowRight')}</button></div>` : `<div class="actions"><span class="small" style="color:var(--good);font-weight:600">${I('checkCircle')} Customer notified on WhatsApp</span></div>`}
              </article>`;
            }).join('') : '<div class="empty">Nothing here</div>'}
          </section>`;
        }).join('')}
      </div>`;
    if (fresh) DP.storage.remove('flashAppt');
    $$('[data-s]', view).forEach((b) => b.addEventListener('click', () => { DP.storage.set('apptScope', b.dataset.s); renderAppointments(); }));
    $$('[data-adv]', view).forEach((b) => b.addEventListener('click', () => {
      b.disabled = true;
      Promise.resolve(DP.setApptStatus(b.dataset.adv, b.dataset.to)).then(() => {
        if (b.dataset.to === 'ready') toast('Marked ready — customer gets a WhatsApp “your car is ready”');
        renderAppointments();
      }).catch((err) => { toast(err.message); b.disabled = false; });
    }));
  }

  // ---------- LEADS ----------
  function renderLeads() {
    const leads = DP.buildLeads();
    const counts = {}; Object.keys(STAGES).forEach((k) => (counts[k] = 0)); leads.forEach((l) => counts[l.stage]++);
    const avgResp = Math.round(leads.reduce((s, l) => s + l.responseSec, 0) / leads.length);
    view.innerHTML = `
      <section class="kpis">
        <div class="kpi"><div class="k"><span class="ic">${I('users')}</span>Open leads</div><div class="v">${leads.filter((l) => !['won', 'lost'].includes(l.stage)).length}</div><div class="d">last 10 days</div></div>
        <div class="kpi"><div class="k"><span class="ic">${I('zap')}</span>Avg. first reply</div><div class="v">${avgResp}s</div><div class="d"><span class="up">vs ~hours</span> before DealerPulse</div></div>
        <div class="kpi"><div class="k"><span class="ic">${I('car')}</span>Test drives booked</div><div class="v">${counts.test_drive}</div><div class="d">by the AI agent</div></div>
        <div class="kpi"><div class="k"><span class="ic">${I('checkCircle')}</span>Won</div><div class="v">${counts.won}</div><div class="d">${counts.lost} lost</div></div>
      </section>
      <section class="card">
        <div class="card-head"><div><h3>Lead pipeline</h3><p>Every enquiry answered by the agent, qualified and handed to sales</p></div></div>
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>Customer</th><th>Interested in</th><th>Source</th><th class="num">First reply</th><th class="num">Score</th><th>Stage</th></tr></thead>
            <tbody>${leads.map((l) => `
              <tr>
                <td><div class="person">${avatar(l.name)}<div><div class="nm">${esc(l.name)}</div><div class="sub">${esc(DP.relTime(l.ts))}${l.tradeIn ? ' · has trade-in' : ''}</div></div></div></td>
                <td>${esc(l.model)}${l.testDriveAt ? `<div class="small muted">Test drive ${esc(DP.fmtDate(new Date(l.testDriveAt)))}</div>` : ''}${l.budget ? `<div class="small muted">Budget ~${esc(DP.money(l.budget, { compact: true }))}</div>` : ''}</td>
                <td><span class="badge">${esc(l.source)}</span>${l.demo ? ' <span class="badge badge-accent">Demo</span>' : ''}</td>
                <td class="num">${l.responseSec}s</td>
                <td class="num"><b>${l.score}</b></td>
                <td><label class="sr-only" for="st-${esc(l.id)}">Stage for ${esc(l.name)}</label><select class="select" id="st-${esc(l.id)}" data-lead="${esc(l.id)}" style="padding:6px 8px;min-width:130px">${Object.keys(STAGES).map((k) => `<option value="${k}" ${l.stage === k ? 'selected' : ''}>${STAGES[k].label}</option>`).join('')}</select></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>`;
    $$('[data-lead]', view).forEach((s) => s.addEventListener('change', () => { Promise.resolve(DP.setLeadStage(s.dataset.lead, s.value)).then(() => { toast('Lead moved to ' + STAGES[s.value].label); renderLeads(); }).catch((err) => toast(err.message)); }));
  }

  // ---------- DEMO ----------
  function renderDemo() {
    const s = DP.settings;
    const scenarios = [
      ['🇬🇧', 'Book a service (English)', 'I need an oil change for my Corolla 2021 tomorrow morning'],
      ['🇵🇰', 'Roman Urdu booking', 'Assalam o alaikum, Civic ki AC service karwani hai kal shaam'],
      ['🇸🇦', 'Arabic booking', 'السلام عليكم، أبي موعد صيانة دورية للكامري بكرة'],
      ['🔧', '"Is my car ready?"', 'Is my car ready? Plate ABC-123'],
      ['💰', 'Price question', 'How much for brake pads?'],
      ['🚗', 'Sales lead / test drive', 'I want to test drive the new Sportage on Saturday'],
      ['⚠️', 'Recall', 'I got a recall letter for my Tucson'],
      ['🙋', 'Ask for a human', 'Can I talk to the service manager?']
    ];
    view.innerHTML = `
      <div class="demo-wrap">
        <div class="demo-phone">
          <div class="phone">
            <div class="phone-screen">
              <div class="wa-head"><div class="wa-avatar">${esc(DP.initials(s.dealerName))}</div><div><div class="t">${esc(s.dealerName)} Service</div><div class="s" id="chanLabel">WhatsApp · AI assistant</div></div><div style="flex:1"></div><button class="icon-btn" id="demoReset" type="button" aria-label="Restart conversation" style="background:transparent;border-color:rgba(255,255,255,.3);color:#fff">${I('refresh')}</button></div>
              <div class="chat-log" id="demoLog" aria-live="polite"></div>
              <form class="chat-input" id="demoForm"><label class="sr-only" for="demoInput">Message</label><input id="demoInput" autocomplete="off" placeholder="Type as a customer…"><button class="send-btn" type="submit" aria-label="Send">${I('send')}</button></form>
            </div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:20px;min-width:0">
          <section class="card">
            <div class="card-head"><div><h3>Try a scenario</h3><p>Tap one to send it, then keep chatting — tap the reply buttons or type freely</p></div></div>
            <div class="scenario-list">${scenarios.map(([f, t, m], i) => `<button type="button" class="scenario" data-sc="${i}"><span class="f" aria-hidden="true">${f}</span><span><b>${esc(t)}</b><span class="muted" ${/[؀-ۿ]/.test(m) ? 'dir="rtl"' : ''}>“${esc(m)}”</span></span></button>`).join('')}</div>
          </section>
          <section class="card inspector">
            <div class="card-head"><div><h3>What the agent understood</h3><p>Live view of the agent's state — this is what your team can audit</p></div></div>
            <dl class="kv" id="insp"></dl>
            <h4 style="margin:16px 0 8px;font-size:13px;color:var(--text-2)">Event log</h4>
            <div class="log-list" id="evlog"><div>Waiting for the first message…</div></div>
          </section>
        </div>
      </div>`;

    const evlog = $('#evlog');
    const logLine = (html) => { if (evlog.firstChild && evlog.firstChild.textContent.startsWith('Waiting')) evlog.innerHTML = ''; const d = document.createElement('div'); d.innerHTML = html; evlog.prepend(d); };
    const paintState = (st) => {
      const sl = st.slots || {};
      const svc = sl.service ? (sl.service === 'recall' ? 'Recall inspection' : sl.service === 'custom' ? sl.customService : DP.serviceById(sl.service).name) : '—';
      const when = sl.day ? DP.fmtDate(new Date(sl.day)) + (sl.time ? ' ' + DP.fmtTime(sl.time.h, sl.time.m) : '') : '—';
      $('#insp').innerHTML = `
        <dt>Language</dt><dd>${esc(LANG[st.lang] || st.lang)}</dd>
        <dt>Flow</dt><dd>${esc(st.flow || 'idle')}${st.await ? ' → waiting for <span class="badge badge-accent">' + esc(st.await) + '</span>' : ''}</dd>
        <dt>Service</dt><dd>${esc(svc)}</dd>
        <dt>Vehicle</dt><dd>${esc(sl.vehicle || '—')}</dd>
        <dt>When</dt><dd>${esc(when)}</dd>
        <dt>Customer</dt><dd>${esc(sl.name || '—')}</dd>
        <dt>Channel</dt><dd>WhatsApp</dd>`;
    };
    const live = DP.api.connected();
    let sessionId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    if (live) {
      $('.inspector .card-head').innerHTML = '<div><h3>Live Claude agent</h3><p>Messages go to your DealerPulse server. Real bookings, leads and hand-offs appear below and in the dashboard.</p></div>';
      $('#insp').remove();
    }
    const chat = DP.mountChat({
      log: $('#demoLog'), form: $('#demoForm'), input: $('#demoInput'), channel: 'whatsapp',
      remote: live ? (t) => DP.api.chat(sessionId, t) : null,
      onState: live ? null : paintState,
      onLog: (msg) => { if (msg.startsWith('in ')) logLine('<b>parse</b> ' + esc(msg.slice(4))); },
      onEvent: (ev) => {
        logLine('<b>' + esc(ev.type) + '</b> ' + esc(ev.summary || ''));
        if (live) { toast(ev.summary || ev.type); DP.api.bootstrap().then(paintShell).catch(() => {}); return; }
        if (ev.type === 'booked') { DP.storage.set('flashAppt', ev.record.id); toast('New appointment: ' + ev.record.name + ' — see Appointments'); }
        if (ev.type === 'lead') toast('New sales lead: ' + ev.record.name);
        if (ev.type === 'handoff') toast('Service advisor notified');
        paintShell();
      }
    });
    $$('[data-sc]', view).forEach((b) => b.addEventListener('click', () => { chat.reset(); chat.send(scenarios[+b.dataset.sc][2]); }));
    $('#demoReset').addEventListener('click', () => { sessionId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()); chat.reset(); evlog.innerHTML = '<div>Conversation restarted.</div>'; });
  }

  // ---------- SETTINGS ----------
  function renderSettings() {
    const s = JSON.parse(JSON.stringify(DP.settings));
    const curOpts = Object.keys(DP.CURRENCIES).map((c) => `<option ${s.currency === c ? 'selected' : ''}>${c}</option>`).join('');
    const order = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    const c = DP.api.conn();
    const connCard = `
      <section class="card" style="margin-bottom:20px">
        <div class="card-head"><div><h3>Server connection</h3><p>${DP.api.connected() ? 'Showing live data from your DealerPulse server.' : 'Showing demo data. Connect your DealerPulse server to see real conversations, bookings and leads.'}</p></div>
          ${DP.api.connected() ? '<span class="badge badge-good">' + I('check') + 'Connected</span>' : '<span class="badge">Demo mode</span>'}</div>
        ${DP.api.connected() ? `<p class="small muted" style="margin:0 0 12px">${esc(c.base)} · signed in as ${esc(c.email)}${DP.api.me && DP.api.me.aiProvider ? ' · AI: ' + (DP.api.me.aiProvider === 'gemini' ? 'Gemini' : 'Claude') : ''}${DP.settings._remote && DP.settings._remote.whatsappPhoneNumberId ? ' · WhatsApp connected' : ' · WhatsApp not connected yet'}</p>
          <button type="button" class="btn btn-ghost" id="disconnectBtn">Disconnect</button>` : `
          <form id="connForm" class="grid-2-even" style="gap:12px;align-items:end">
            <div class="field" style="margin:0"><label for="cBase">Server URL</label><input class="input" id="cBase" placeholder="https://api.your-domain.com" value="${esc((c && c.base) || '')}" required></div>
            <div class="field" style="margin:0"><label for="cEmail">Email</label><input class="input" id="cEmail" type="email" autocomplete="username" required></div>
            <div class="field" style="margin:0"><label for="cPass">Password</label><input class="input" id="cPass" type="password" autocomplete="current-password" required></div>
            <div><button class="btn btn-primary" type="submit">Connect</button> <span class="small" id="connMsg" role="status"></span></div>
          </form>`}
      </section>`;
    view.innerHTML = connCard + `
      <form id="setForm" class="settings-grid">
        <section class="card">
          <div class="card-head"><div><h3>Dealership</h3><p>Used in greetings, confirmations and directions</p></div></div>
          <div class="field"><label for="fName">Dealership name</label><input class="input" id="fName" value="${esc(s.dealerName)}" required></div>
          <div class="field"><label for="fCity">City</label><input class="input" id="fCity" value="${esc(s.city)}"></div>
          <div class="field"><label for="fAddr">Service centre address</label><input class="input" id="fAddr" value="${esc(s.address)}"></div>
          <div class="grid-2-even" style="gap:12px">
            <div class="field"><label for="fPhone">Main number</label><input class="input" id="fPhone" value="${esc(s.phone)}"></div>
            <div class="field"><label for="fHand">Hand-off number (advisor)</label><input class="input" id="fHand" value="${esc(s.handoffNumber)}"></div>
          </div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Agent</h3><p>Personality and languages</p></div></div>
          <div class="grid-2-even" style="gap:12px">
            <div class="field"><label for="fAgent">Agent name</label><input class="input" id="fAgent" value="${esc(s.agentName)}"></div>
            <div class="field"><label for="fCur">Currency</label><select class="select" id="fCur">${curOpts}</select></div>
          </div>
          <div class="field"><label for="fRo">Average repair order (${esc(s.currency)})</label><input class="input" id="fRo" type="number" min="0" value="${DP.fromUSD(s.avgRepairOrder)}"></div>
          <div class="field"><label>Languages the agent replies in</label>
            <div class="pill-row">
              <label class="check"><input type="checkbox" id="lEn" checked disabled> English</label>
              <label class="check"><input type="checkbox" id="lUr" ${s.languages.ur ? 'checked' : ''}> Urdu / Roman Urdu</label>
              <label class="check"><input type="checkbox" id="lAr" ${s.languages.ar ? 'checked' : ''}> Arabic</label>
            </div>
          </div>
          <div class="field" style="margin-bottom:0"><label>Opening hours</label>
            <div class="hours-grid">${order.map((d) => `
              <label class="check small"><input type="checkbox" data-open="${d}" ${s.hours[d].closed ? '' : 'checked'}> ${DP.DAY_LABEL[d]}</label>
              <input class="input" type="time" data-from="${d}" value="${s.hours[d].open}" aria-label="${DP.DAY_LABEL[d]} opens">
              <input class="input" type="time" data-to="${d}" value="${s.hours[d].close}" aria-label="${DP.DAY_LABEL[d]} closes">`).join('')}
            </div>
          </div>
        </section>
        <section class="card" style="grid-column:1/-1">
          <div class="card-head"><div><h3>Service menu</h3><p>The agent only quotes prices from this list — anything else goes to a person</p></div><button type="button" class="btn btn-ghost btn-sm" id="addSvc">${I('plus')} Add service</button></div>
          <div class="table-wrap">
            <table class="tbl svc-table"><thead><tr><th>Service</th><th>Price (${esc(s.currency)})</th><th>Duration (min)</th><th><span class="sr-only">Remove</span></th></tr></thead>
              <tbody id="svcBody">${s.services.map((x, i) => svcRow(x, i)).join('')}</tbody></table>
          </div>
        </section>
        <div style="grid-column:1/-1;display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between">
          <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-primary" type="submit">${I('check')} Save settings</button><button class="btn btn-ghost" type="button" id="resetSet">Restore defaults</button></div>
          <button class="btn btn-ghost" type="button" id="resetDemo">${I('trash')} Clear demo bookings & chats</button>
        </div>
      </form>`;

    function svcRow(x, i) {
      return `<tr data-i="${i}" data-id="${esc(x.id)}"><td><input aria-label="Service name" data-k="name" value="${esc(x.name)}"></td><td><input aria-label="Price" data-k="price" type="number" min="0" value="${DP.fromUSD(x.price)}"></td><td><input aria-label="Duration in minutes" data-k="minutes" type="number" min="15" step="15" value="${x.minutes}"></td><td><button type="button" class="icon-btn" data-del aria-label="Remove ${esc(x.name)}">${I('trash')}</button></td></tr>`;
    }
    const body = $('#svcBody');
    body.addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (b) b.closest('tr').remove(); });
    $('#addSvc').addEventListener('click', () => {
      body.insertAdjacentHTML('beforeend', svcRow({ id: 'svc' + Date.now(), name: 'New service', price: 50, minutes: 60 }, body.children.length));
      body.lastElementChild.querySelector('input').select();
    });
    $('#setForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const cur = $('#fCur').value;
      const prevCur = s.currency;
      const rate = (c) => DP.CURRENCIES[c].rate;
      const toUsd = (v) => (+v || 0) / rate(prevCur); // inputs are shown in the previous currency
      const old = {}; DP.settings.services.forEach((x) => (old[x.id] = x));
      const services = $$('tr', body).map((tr) => {
        const id = tr.dataset.id; const base = old[id] || { id, kw: [] };
        const name = $('[data-k=name]', tr).value.trim() || 'Service';
        return Object.assign({}, base, {
          name, price: toUsd($('[data-k=price]', tr).value), minutes: Math.max(15, +$('[data-k=minutes]', tr).value || 60),
          kw: base.kw && base.kw.length ? base.kw : name.toLowerCase().split(/\s+/).filter((w) => w.length > 3)
        });
      });
      const hours = {};
      order.forEach((d) => { hours[d] = { open: $(`[data-from=${d}]`).value || '08:00', close: $(`[data-to=${d}]`).value || '18:00', closed: !$(`[data-open=${d}]`).checked }; });
      const next = Object.assign({}, DP.settings, {
        dealerName: $('#fName').value.trim() || 'My Dealership', city: $('#fCity').value.trim(), address: $('#fAddr').value.trim(),
        phone: $('#fPhone').value.trim(), handoffNumber: $('#fHand').value.trim(), agentName: $('#fAgent').value.trim() || 'Sara',
        currency: cur, avgRepairOrder: toUsd($('#fRo').value), languages: { en: true, ur: $('#lUr').checked, ar: $('#lAr').checked },
        hours, services
      });
      Promise.resolve(DP.saveSettings(next)).then(() => { toast('Settings saved — the agent is using them now'); route(); }).catch((err) => toast(err.message));
    });
    const cf = $('#connForm');
    if (cf) cf.addEventListener('submit', (e) => {
      e.preventDefault();
      $('#connMsg').textContent = 'Connecting…';
      DP.api.login($('#cBase').value, $('#cEmail').value, $('#cPass').value).then(() => DP.api.bootstrap())
        .then(() => { toast('Connected — showing live data'); route(); })
        .catch((err) => { $('#connMsg').textContent = err.message; });
    });
    const db = $('#disconnectBtn');
    if (db) db.addEventListener('click', () => { DP.api.logout(); toast('Disconnected — showing demo data'); route(); });
    if (DP.api.connected()) { $('#resetSet').hidden = true; $('#resetDemo').hidden = true; }
    $('#resetSet').addEventListener('click', () => { DP.resetSettings(); toast('Defaults restored'); route(); });
    $('#resetDemo').addEventListener('click', () => { DP.resetDemo(); DP.storage.remove('staffReplies'); toast('Demo data cleared'); route(); });
  }

  // Boot: load live data first when connected to a server.
  if (DP.api.connected()) {
    view.innerHTML = '<div class="empty">Loading live data…</div>';
    DP.api.bootstrap().then(route).catch((err) => { toast(err.message); if (!DP.api.connected()) route(); else { view.innerHTML = `<div class="card"><h3>Could not load live data</h3><p class="muted">${esc(err.message)}</p><a class="btn btn-ghost" href="#/settings">Server settings</a></div>`; } });
  } else {
    route();
  }
})();
