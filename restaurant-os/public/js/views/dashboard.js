import { api, esc, icon, money, num, lineChart, barChart, donut, hbars, fmtTime, timeAgo, cap, tz, compact } from '../core.js';
import { state, live, can } from '../app.js';

const delta = (a, b) => {
  if (!b) return '';
  const d = ((a - b) / b) * 100;
  return `<span class="delta ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}%</span> <span class="faint small">vs yesterday</span>`;
};
const statusBadge = (s) => `<span class="badge ${{ open: 'amber', completed: 'green', cancelled: 'red', refunded: 'violet' }[s] || ''}">${cap(s)}</span>`;

export default async function dashboard(el) {
  async function load() {
    const d = await api(`/api/reports/dashboard?tz=${tz()}`);
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const days = d.trend.map((t) => new Date(t.day + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }));
    const hours = Array.from({ length: 24 }, (_, h) => d.hourly.find((x) => x.hour === h)?.n || 0);
    const peak = hours.indexOf(Math.max(...hours));
    const typeLabel = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' };
    el.innerHTML = `
    <div class="page-h"><div><h1 class="display" style="font-size:28px">${greet}, ${esc(state.user.name.split(' ')[0])} 👋</h1>
      <p>Here's what's happening at ${esc(state.restaurant.name)} today.</p></div>
      <div class="row">${can('pos') ? `<a class="btn primary" href="#/pos">${icon('plus')} New order</a>` : ''}${can('reports') ? `<a class="btn" href="#/reports">${icon('reports')} Full reports</a>` : ''}</div></div>

    <div class="grid g4">
      <div class="card kpi"><div class="label"><span class="ico">${icon('trend')}</span>Revenue today</div><div class="value">${money(d.today.revenue)}</div><div>${delta(d.today.revenue, d.yesterday.revenue)}</div></div>
      <div class="card kpi"><div class="label"><span class="ico" style="background:var(--blue-soft);color:var(--blue)">${icon('orders')}</span>Orders today</div><div class="value">${num(d.today.orders)}</div><div>${delta(d.today.orders, d.yesterday.orders)}</div></div>
      <div class="card kpi"><div class="label"><span class="ico" style="background:var(--green-soft);color:var(--green)">${icon('wallet')}</span>Average ticket</div><div class="value">${money(d.today.avg_ticket)}</div><div>${delta(d.today.avg_ticket, d.yesterday.avg_ticket)}</div></div>
      <div class="card kpi"><div class="label"><span class="ico" style="background:var(--violet-soft);color:var(--violet)">${icon('chair')}</span>Tables occupied</div>
        <div class="value">${d.tables.occupied || 0}<span class="faint" style="font-size:17px"> / ${d.tables.total}</span></div>
        <div class="progress"><div style="width:${((d.tables.occupied || 0) / Math.max(1, d.tables.total)) * 100}%"></div></div>
        <div class="small muted">${d.open.n} open order${d.open.n === 1 ? '' : 's'} · ${money(d.open.v)} in progress</div></div>
    </div>

    <div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr);margin-top:16px">
      <div class="card"><div class="card-h"><h3>Revenue — last 14 days</h3><div class="legend"><span><i style="background:var(--accent)"></i>Revenue</span><span><i style="background:var(--blue)"></i>Food cost</span></div></div>
        <div class="card-b">${d.trend.length ? lineChart({ labels: days, series: [{ name: 'Revenue', values: d.trend.map((t) => t.revenue), fmt: money }, { name: 'Cost', values: d.trend.map((t) => t.cost), dash: true, fmt: money }], fmt: (v) => compact(v) }) : '<div class="empty">No sales yet</div>'}</div></div>
      <div class="card"><div class="card-h"><h3>Live kitchen</h3><a href="#/kitchen" class="small">Open KDS →</a></div><div class="card-b">
        <div class="grid g3" style="gap:10px;text-align:center">
          <div><div style="font-size:26px;font-weight:800;color:var(--blue)">${d.kitchen.queued || 0}</div><div class="small muted">Queued</div></div>
          <div><div style="font-size:26px;font-weight:800;color:var(--amber)">${d.kitchen.cooking || 0}</div><div class="small muted">Cooking</div></div>
          <div><div style="font-size:26px;font-weight:800;color:var(--green)">${d.kitchen.ready || 0}</div><div class="small muted">Ready</div></div>
        </div>
        <div style="margin-top:18px" class="stat-line"><span class="muted">Guest rating (30d)</span><b><span class="stars">★</span> ${d.rating.avg || '—'} <span class="faint small">(${d.rating.n})</span></b></div>
        <div class="stat-line"><span class="muted">Guests served today</span><b>${num(d.today.guests)}</b></div>
        <div class="stat-line"><span class="muted">Peak hour (4 weeks)</span><b>${hours[peak] ? `${peak}:00 – ${peak + 1}:00` : '—'}</b></div>
        <div class="stat-line"><span class="muted">Team on shift</span><b>${d.onShift.length}</b></div>
        <div class="row wrap" style="gap:6px;margin-top:8px">${d.onShift.map((s) => `<span class="badge">${esc(s.name)} · ${esc(s.role)}</span>`).join('')}</div>
      </div></div>
    </div>

    <div class="grid g3" style="margin-top:16px">
      <div class="card"><div class="card-h"><h3>Top sellers (7 days)</h3></div><div class="card-b">${hbars(d.top.map((t) => ({ label: t.name, value: t.qty })), { fmt: (v) => `${v} sold` })}</div></div>
      <div class="card"><div class="card-h"><h3>Order channels (7 days)</h3></div><div class="card-b">${d.byType.length ? donut({ data: d.byType.map((t) => ({ label: typeLabel[t.type] || t.type, value: t.revenue })), fmt: money, center: { label: 'Revenue', value: compact(d.byType.reduce((s, t) => s + t.revenue, 0)) } }) : '<div class="empty">No data</div>'}</div></div>
      <div class="card"><div class="card-h"><h3>Orders by hour</h3><span class="small faint">last 4 weeks</span></div><div class="card-b">${barChart({ labels: hours.map((_, h) => String(h)), values: hours, height: 180, highlight: peak })}</div></div>
    </div>

    <div class="grid g3" style="margin-top:16px">
      <div class="card span2"><div class="card-h"><h3>Recent orders</h3><a href="#/orders" class="small">View all →</a></div>
        <div class="tbl-wrap"><table class="tbl" style="margin-top:10px"><thead><tr><th>Order</th><th>Type</th><th>Table</th><th>Status</th><th>Time</th><th class="r">Total</th></tr></thead><tbody>
        ${d.recent.map((o) => `<tr class="click" data-href="#/orders/${o.id}"><td><b>#${o.number}</b> ${o.source === 'qr' ? '<span class="badge violet">QR</span>' : ''}</td><td>${typeLabel[o.type]}</td><td>${esc(o.table_name || '—')}</td><td>${statusBadge(o.status)}</td><td class="muted">${timeAgo(o.created_at)}</td><td class="r num"><b>${money(o.total)}</b></td></tr>`).join('')}
        </tbody></table></div></div>
      <div class="col" style="gap:16px">
        <div class="card"><div class="card-h"><h3>Today's reservations</h3><a href="#/reservations" class="small">All →</a></div><div class="card-b">
          ${d.reservations.length ? d.reservations.map((r) => `<div class="list-item"><div class="badge blue" style="min-width:56px;justify-content:center">${esc(r.time)}</div><div class="grow"><b>${esc(r.name)}</b><div class="small muted">${r.party_size} guests${r.table_name ? ` · Table ${esc(r.table_name)}` : ''}</div></div>${r.status === 'pending' ? '<span class="badge amber">Pending</span>' : ''}</div>`).join('') : '<div class="empty small">No reservations today</div>'}
        </div></div>
        <div class="card"><div class="card-h"><h3>Low stock</h3><a href="#/inventory" class="small">Inventory →</a></div><div class="card-b">
          ${d.lowStock.length ? d.lowStock.map((i) => `<div class="list-item"><span class="badge ${i.qty <= 0 ? 'red' : 'amber'}">${icon('alert')}</span><div class="grow"><b>${esc(i.name)}</b></div><span class="num small">${num(i.qty, 2)} / ${num(i.min_qty)} ${esc(i.unit)}</span></div>`).join('') : '<div class="empty small">Stock levels look healthy ✅</div>'}
        </div></div>
      </div>
    </div>`;
    el.querySelectorAll('[data-href]').forEach((tr) => tr.addEventListener('click', () => { location.hash = tr.dataset.href; }));
    el.querySelectorAll('.badge svg').forEach((s) => { s.style.width = '12px'; });
  }
  await load();
  let t;
  live((type) => { if (['order', 'kitchen', 'table'].includes(type)) { clearTimeout(t); t = setTimeout(load, 1500); } });
  const iv = setInterval(load, 60000);
  return { destroy: () => clearInterval(iv) };
}
