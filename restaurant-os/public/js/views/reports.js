import { api, esc, icon, money, on, lineChart, donut, hbars, num, tz, today, addDays, downloadPDF, cap, compact, fail } from '../core.js';

export default async function reports(el) {
  let from = addDays(today(), -29), to = today(), tab = 'overview', d = null;
  el.innerHTML = `<div class="page-h"><div><h1>Reports & Analytics</h1><p>Sales, profit & loss, menu engineering, staff performance and peak hours.</p></div>
    <div class="row wrap"><div class="seg" id="pre">${[['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['mtd', 'This month']].map(([k, l]) => `<button data-p="${k}" class="${k === '30' ? 'on' : ''}">${l}</button>`).join('')}</div>
    <input type="date" id="from" style="width:150px"><span class="faint">to</span><input type="date" id="to" style="width:150px"><button class="btn" id="print">${icon('printer')}</button></div></div>
    <div class="tabs" id="tabs">${['overview', 'p&l', 'items', 'staff', 'payments', 'heatmap'].map((t) => `<button data-t="${t}" class="${t === tab ? 'on' : ''}">${t === 'p&l' ? 'Profit & Loss' : t === 'items' ? 'Menu engineering' : cap(t)}</button>`).join('')}</div>
    <div id="body" class="print-area wide"><div class="spin"></div></div>`;
  const $ = (s) => el.querySelector(s);

  async function load() {
    $('#from').value = from; $('#to').value = to;
    $('#body').innerHTML = '<div class="spin"></div>';
    try { d = await api(`/api/reports/sales?from=${from}&to=${to}&tz=${tz()}`); paint(); } catch (e) { fail(e); }
  }
  const kpi = (label, value, sub = '', color = '') => `<div class="card kpi"><div class="label">${label}</div><div class="value" ${color ? `style="color:var(--${color})"` : ''}>${value}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
  const TYPE = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' };

  function paint() {
    el.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    const s = d.summary;
    const days = []; for (let x = d.from; x <= d.to; x = addDays(x, 1)) days.push(x);
    const byDay = Object.fromEntries(d.daily.map((r) => [r.day, r]));
    const lbl = days.map((x) => new Date(x + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }));
    if (tab === 'overview') {
      $('#body').innerHTML = `<div class="grid g4">${kpi('Revenue', money(s.revenue), `${num(s.orders)} orders`)}${kpi('Average ticket', money(s.avg_ticket), `${num(s.guests)} guests`)}${kpi('Net profit', money(s.profit), `${s.netSales ? ((s.profit / s.netSales) * 100).toFixed(1) : 0}% margin`, s.profit >= 0 ? 'green' : 'red')}${kpi('Cancelled / refunded', num(d.cancelled.n), money(d.cancelled.value))}</div>
        <div class="card" style="margin-top:16px"><div class="card-h"><h3>Daily revenue</h3><div class="legend"><span><i style="background:var(--accent)"></i>Revenue</span><span><i style="background:var(--green)"></i>Food cost</span></div></div><div class="card-b">
          ${lineChart({ labels: lbl, series: [{ name: 'Revenue', values: days.map((x) => byDay[x]?.revenue || 0), fmt: money }, { name: 'Cost', values: days.map((x) => byDay[x]?.cost || 0), dash: true, fmt: money }], height: 280, width: 1500 })}</div></div>
        <div class="grid g3" style="margin-top:16px"><div class="card"><div class="card-h"><h3>Sales by category</h3></div><div class="card-b">${d.byCategory.length ? donut({ data: d.byCategory.map((c) => ({ label: c.name, value: c.revenue })), fmt: money }) : '<div class="empty">No data</div>'}</div></div>
          <div class="card"><div class="card-h"><h3>Channels</h3></div><div class="card-b">${d.byType.length ? donut({ data: d.byType.map((c) => ({ label: TYPE[c.type], value: c.revenue })), fmt: money }) : '<div class="empty">No data</div>'}</div></div>
          <div class="card"><div class="card-h"><h3>Top 8 items by revenue</h3></div><div class="card-b">${hbars(d.byItem.slice(0, 8).map((i) => ({ label: i.name, value: i.revenue })), { fmt: money })}</div></div></div>`;
    }
    if (tab === 'p&l') {
      const line = (l, v, b, neg) => `<div class="stat-line" ${b ? 'style="font-weight:700;font-size:15px"' : ''}><span>${l}</span><span class="num" ${neg ? 'style="color:var(--red)"' : ''}>${neg ? '−' : ''}${money(v)}</span></div>`;
      $('#body').innerHTML = `<div class="grid g2"><div class="card"><div class="card-h"><h3>Profit & Loss statement</h3><span class="small muted">${esc(d.from)} to ${esc(d.to)}</span></div><div class="card-b">
        ${line('Gross sales', s.gross)}${line('Discounts', s.discounts, false, true)}${line('Net sales', s.netSales, true)}
        ${line('Cost of goods sold (food cost)', s.cogs, false, true)}${line('Gross profit', s.netSales - s.cogs, true)}
        ${line('Labour (from timesheets)', s.labour, false, true)}${line('Operating expenses', s.expenses, false, true)}
        <div class="stat-line" style="font-weight:800;font-size:18px;padding-top:12px"><span>Net profit</span><span class="num" style="color:var(--${s.profit >= 0 ? 'green' : 'red'})">${money(s.profit)}</span></div>
        <div style="margin-top:16px" class="small muted">Collected on behalf of others (not revenue): tax ${money(s.tax)} · service charge ${money(s.service)} · tips ${money(s.tips)}</div></div></div>
        <div class="col" style="gap:16px"><div class="grid g2">${kpi('Food cost %', `${s.netSales ? ((s.cogs / s.netSales) * 100).toFixed(1) : 0}%`, 'Target: 28–35%')}${kpi('Labour cost %', `${s.netSales ? ((s.labour / s.netSales) * 100).toFixed(1) : 0}%`, 'Target: 25–35%')}${kpi('Prime cost %', `${s.netSales ? (((s.cogs + s.labour) / s.netSales) * 100).toFixed(1) : 0}%`, 'Target: under 65%')}${kpi('Net margin', `${s.netSales ? ((s.profit / s.netSales) * 100).toFixed(1) : 0}%`, '', s.profit >= 0 ? 'green' : 'red')}</div>
        <div class="card"><div class="card-h"><h3>Expenses by category</h3></div><div class="card-b">${hbars(d.expenseByCat.map((e) => ({ label: e.category, value: e.amount })), { fmt: money, color: 'var(--red)' })}</div></div></div></div>`;
    }
    if (tab === 'items') {
      const cls = { Star: ['green', 'Sells well and earns well. Keep it prominent.'], Plowhorse: ['blue', 'Sells well but earns little. Raise the price or cut its cost.'], Puzzle: ['amber', 'Earns well but rarely ordered. Feature it or rename it.'], Dog: ['red', 'Sells little and earns little. Consider removing it.'] };
      $('#body').innerHTML = `<div class="grid g4" style="margin-bottom:16px">${Object.entries(cls).map(([k, [c, t]]) => `<div class="card card-b"><span class="badge ${c}">${k}s · ${d.byItem.filter((i) => i.class === k).length}</span><p class="small muted" style="margin:8px 0 0">${t}</p></div>`).join('')}</div>
        <div class="card"><div class="card-h"><h3>Item performance</h3><button class="btn sm" id="csv">${icon('download')} PDF</button></div><div class="tbl-wrap"><table class="tbl" style="margin-top:10px"><thead><tr><th>Item</th><th>Class</th><th class="r">Qty sold</th><th class="r">Revenue</th><th class="r">Cost</th><th class="r">Profit</th><th class="r">Margin</th></tr></thead><tbody>
        ${d.byItem.map((i) => `<tr><td><b>${esc(i.name)}</b></td><td><span class="badge ${cls[i.class][0]}">${i.class}</span></td><td class="r num">${num(i.qty)}</td><td class="r num">${money(i.revenue)}</td><td class="r num muted">${money(i.cost)}</td><td class="r num"><b>${money(i.revenue - i.cost)}</b></td><td class="r num">${i.margin ?? 0}%</td></tr>`).join('')}</tbody></table></div></div>`;
      $('#csv').onclick = () => downloadPDF(`item-performance-${from}-to-${to}.pdf`, 'Item performance', [
        { label: 'Dish', value: (i) => i.name }, { label: 'Class', value: (i) => i.class }, { label: 'Sold', value: (i) => i.qty, type: 'num', total: true },
        { label: 'Revenue', value: (i) => i.revenue, type: 'money', total: true }, { label: 'Food cost', value: (i) => i.cost, type: 'money', total: true },
        { label: 'Profit', value: (i) => i.revenue - i.cost, type: 'money', total: true }, { label: 'Margin', value: (i) => (i.revenue ? `${Math.round((1 - i.cost / i.revenue) * 100)}%` : '-') },
      ], d.byItem, { subtitle: `${from} to ${to}` });
    }
    if (tab === 'staff') {
      $('#body').innerHTML = `<div class="card tbl-wrap"><table class="tbl"><thead><tr><th>Staff</th><th>Role</th><th class="r">Orders</th><th class="r">Revenue</th><th class="r">Avg ticket</th><th class="r">Tips</th></tr></thead><tbody>
        ${d.byStaff.map((u, i) => `<tr><td><b>${esc(u.name)}</b>${i === 0 ? ' <span class="badge green">Top seller</span>' : ''}</td><td>${cap(u.role || '—')}</td><td class="r num">${u.orders}</td><td class="r num"><b>${money(u.revenue)}</b></td><td class="r num">${money(u.avg)}</td><td class="r num">${money(u.tips)}</td></tr>`).join('')}</tbody></table></div>
        <div class="card" style="margin-top:16px"><div class="card-h"><h3>Revenue by team member</h3></div><div class="card-b">${hbars(d.byStaff.map((u) => ({ label: u.name, value: u.revenue })), { fmt: money })}</div></div>`;
    }
    if (tab === 'payments') {
      $('#body').innerHTML = `<div class="grid g2"><div class="card"><div class="card-h"><h3>Payment methods</h3></div><div class="card-b">${d.byPayment.length ? donut({ data: d.byPayment.filter((p) => p.amount > 0).map((p) => ({ label: cap(p.method), value: p.amount })), fmt: money }) : '<div class="empty">No payments</div>'}</div></div>
        <div class="card tbl-wrap"><table class="tbl"><thead><tr><th>Method</th><th class="r">Transactions</th><th class="r">Amount</th></tr></thead><tbody>${d.byPayment.map((p) => `<tr><td>${cap(p.method)}</td><td class="r num">${p.n}</td><td class="r num"><b>${money(p.amount)}</b></td></tr>`).join('')}</tbody></table>
        <div class="card-b"><div class="stat-line"><span>Tax collected</span><b class="num">${money(s.tax)}</b></div><div class="stat-line"><span>Service charge</span><b class="num">${money(s.service)}</b></div><div class="stat-line"><span>Tips</span><b class="num">${money(s.tips)}</b></div></div></div></div>`;
    }
    if (tab === 'heatmap') {
      const dn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const max = Math.max(1, ...d.heatmap.map((h) => h.n));
      const cell = (dow, h) => { const v = d.heatmap.find((x) => x.dow === dow && x.hour === h); return `<div class="c" title="${dn[dow]} ${h}:00 — ${v ? v.n : 0} orders, ${money(v?.revenue || 0)}" style="opacity:${v ? 0.12 + (v.n / max) * 0.88 : 0.05}"></div>`; };
      $('#body').innerHTML = `<div class="card"><div class="card-h"><h3>When are you busiest?</h3><span class="small muted">orders by weekday × hour</span></div><div class="card-b" style="overflow-x:auto"><div class="heat" style="min-width:640px">
        <div></div>${Array.from({ length: 24 }, (_, h) => `<div style="text-align:center">${h % 3 === 0 ? h : ''}</div>`).join('')}
        ${[1, 2, 3, 4, 5, 6, 0].map((dow) => `<div>${dn[dow]}</div>${Array.from({ length: 24 }, (_, h) => cell(dow, h)).join('')}`).join('')}</div></div></div>`;
    }
    void compact;
  }
  on($('#tabs'), 'click', '[data-t]', (e, b) => { tab = b.dataset.t; paint(); });
  on($('#pre'), 'click', '[data-p]', (e, b) => {
    el.querySelectorAll('#pre button').forEach((x) => x.classList.toggle('on', x === b));
    to = today();
    from = b.dataset.p === 'mtd' ? to.slice(0, 8) + '01' : addDays(to, -(Number(b.dataset.p) - 1));
    load();
  });
  $('#from').onchange = (e) => { from = e.target.value; el.querySelectorAll('#pre button').forEach((x) => x.classList.remove('on')); load(); };
  $('#to').onchange = (e) => { to = e.target.value; el.querySelectorAll('#pre button').forEach((x) => x.classList.remove('on')); load(); };
  $('#print').onclick = () => window.print();
  await load();
}
