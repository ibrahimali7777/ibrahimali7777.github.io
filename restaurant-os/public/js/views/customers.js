import { api, esc, icon, money, on, fail, toast, modal, confirmBox, fmtDate, timeAgo, initials, avatarColor, downloadPDF, today, cap } from '../core.js';
import { can } from '../app.js';

const tier = (spent) => spent >= 2000 ? ['Platinum', 'violet'] : spent >= 1000 ? ['Gold', 'accent'] : spent >= 400 ? ['Silver', 'blue'] : ['Bronze', ''];

export default async function customers(el) {
  let list = [], q = '', seg = 'all';
  el.innerHTML = `<div class="page-h"><div><h1>Customers & Loyalty</h1><p>Guest profiles, visit history, favourite dishes and loyalty points.</p></div>
    <div class="row"><button class="btn" id="csv">${icon('download')} Export PDF</button><button class="btn primary" id="add">${icon('plus')} Customer</button></div></div>
    <div class="grid g4" id="kpis" style="margin-bottom:16px"></div>
    <div class="card"><div class="card-b row wrap" style="border-bottom:1px solid var(--border)"><div class="seg" id="seg">${['all', 'vip', 'regulars', 'new', 'lapsed', 'birthday'].map((s) => `<button data-s="${s}" class="${s === 'all' ? 'on' : ''}">${s === 'vip' ? 'VIP' : cap(s)}</button>`).join('')}</div><div class="grow"></div>
    <div class="input-icon" style="width:260px">${icon('search')}<input id="q" placeholder="Search name, phone, email"></div></div><div class="tbl-wrap" id="list"></div></div>`;
  const $ = (s) => el.querySelector(s);
  const month = new Date().getMonth() + 1;
  const filters = {
    all: () => true, vip: (c) => /vip/i.test(c.tags || '') || c.total_spent >= 1000, regulars: (c) => c.visits >= 5,
    new: (c) => Date.now() - new Date(c.created_at.replace(' ', 'T') + 'Z') < 30 * 864e5,
    lapsed: (c) => c.last_visit && Date.now() - new Date(c.last_visit.replace(' ', 'T') + 'Z') > 30 * 864e5,
    birthday: (c) => c.birthday && Number(c.birthday.slice(5, 7)) === month,
  };
  async function load() { list = await api('customers'); paint(); }
  function paint() {
    $('#kpis').innerHTML = `<div class="card kpi"><div class="label">Total customers</div><div class="value">${list.length}</div></div>
      <div class="card kpi"><div class="label">Returning (2+ visits)</div><div class="value">${list.filter((c) => c.visits > 1).length}</div></div>
      <div class="card kpi"><div class="label">Lifetime value (avg)</div><div class="value">${money(list.reduce((s, c) => s + c.total_spent, 0) / Math.max(1, list.length))}</div></div>
      <div class="card kpi"><div class="label">Points outstanding</div><div class="value">${list.reduce((s, c) => s + c.points, 0).toLocaleString()}</div></div>`;
    const rows = list.filter(filters[seg]).filter((c) => !q || [c.name, c.phone, c.email].some((v) => (v || '').toLowerCase().includes(q)));
    $('#list').innerHTML = `<table class="tbl"><thead><tr><th>Customer</th><th>Contact</th><th>Tier</th><th class="r">Visits</th><th class="r">Spent</th><th class="r">Points</th><th>Last visit</th><th>Tags</th></tr></thead><tbody>
      ${rows.map((c) => { const [t, tc] = tier(c.total_spent); return `<tr class="click" data-id="${c.id}"><td><div class="row"><div class="avatar" style="background:${avatarColor(c.name)};width:32px;height:32px;font-size:12px">${esc(initials(c.name))}</div><b>${esc(c.name)}</b></div></td>
        <td class="small">${esc(c.phone || '')}<div class="muted">${esc(c.email || '')}</div></td><td><span class="badge ${tc}">${t}</span></td><td class="r num">${c.visits}</td><td class="r num"><b>${money(c.total_spent)}</b></td>
        <td class="r num">${c.points}</td><td class="muted small">${c.last_visit ? timeAgo(c.last_visit) : '—'}</td><td>${(c.tags || '').split(',').filter(Boolean).map((x) => `<span class="badge">${esc(x.trim())}</span>`).join(' ')}</td></tr>`; }).join('')}
      </tbody></table>${!rows.length ? '<div class="empty">No customers match</div>' : ''}`;
  }
  function form(c = {}) {
    modal({
      title: c.id ? 'Edit customer' : 'New customer',
      body: `<div class="grid g2"><label class="field">Name<input name="name" required value="${esc(c.name || '')}"></label><label class="field">Phone<input name="phone" value="${esc(c.phone || '')}"></label>
        <label class="field">Email<input name="email" type="email" value="${esc(c.email || '')}"></label><label class="field">Birthday<input name="birthday" type="date" value="${esc(c.birthday || '')}"></label>
        <label class="field">Tags (comma separated)<input name="tags" value="${esc(c.tags || '')}" placeholder="VIP, Vegan, Regular"></label>
        ${c.id && can('discount') ? `<label class="field">Loyalty points<input name="points" type="number" min="0" value="${c.points}"></label>` : '<span></span>'}
        <label class="field span2">Address<input name="address" value="${esc(c.address || '')}"></label>
        <label class="field span2">Notes / preferences<textarea name="notes" placeholder="Allergies, favourite table…">${esc(c.notes || '')}</textarea></label></div>`,
      foot: `${c.id && can('discount') ? `<button type="button" class="btn danger" data-del>${icon('trash')}</button><span class="grow"></span>` : ''}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button>`,
      onOpen: ({ el: m, close }) => m.querySelector('[data-del]')?.addEventListener('click', async () => { if (!(await confirmBox('Delete this customer profile?', { ok: 'Delete' }))) return; await api(`customers/${c.id}`, { method: 'DELETE' }); close(); load(); }),
      onSubmit: async (d) => { await api(c.id ? `customers/${c.id}` : 'customers', { method: c.id ? 'PUT' : 'POST', body: d }); toast('Customer saved', 'success'); load(); },
    });
  }
  async function detail(id) {
    const c = await api(`customers/${id}`);
    const [t, tc] = tier(c.total_spent);
    modal({
      title: `${esc(c.name)} <span class="badge ${tc}">${t}</span>`, size: 'wide', foot: `<button type="button" class="btn" data-close>Close</button><button type="button" class="btn primary" data-edit>${icon('edit')} Edit</button>`,
      body: `<div class="grid g4" style="margin-bottom:16px"><div class="card kpi"><div class="label">Visits</div><div class="value">${c.visits}</div></div><div class="card kpi"><div class="label">Total spent</div><div class="value">${money(c.total_spent)}</div></div>
        <div class="card kpi"><div class="label">Avg spend</div><div class="value">${money(c.total_spent / Math.max(1, c.visits))}</div></div><div class="card kpi"><div class="label">Points</div><div class="value">${c.points}</div></div></div>
        <div class="grid g2"><div><h3 style="margin-bottom:8px">Profile</h3>
          <div class="stat-line"><span class="muted">Phone</span><span>${esc(c.phone || '—')}</span></div><div class="stat-line"><span class="muted">Email</span><span>${esc(c.email || '—')}</span></div>
          <div class="stat-line"><span class="muted">Birthday</span><span>${c.birthday ? fmtDate(c.birthday, { day: 'numeric', month: 'long' }) : '—'}</span></div><div class="stat-line"><span class="muted">Customer since</span><span>${fmtDate(c.created_at)}</span></div>
          ${c.notes ? `<div class="badge amber" style="margin-top:10px;height:auto;padding:8px;white-space:normal">${esc(c.notes)}</div>` : ''}
          <h3 style="margin:16px 0 8px">Favourite dishes</h3>${c.favorites.map((f) => `<div class="stat-line"><span>${esc(f.name)}</span><b>${f.qty}×</b></div>`).join('') || '<div class="faint small">No orders yet</div>'}</div>
        <div><h3 style="margin-bottom:8px">Order history</h3><div style="max-height:320px;overflow:auto">${c.orders.map((o) => `<div class="stat-line"><span>#${o.number} <span class="faint small">${fmtDate(o.created_at)}</span></span><b class="num">${money(o.total)}</b></div>`).join('') || '<div class="faint small">No orders</div>'}</div>
          ${c.reservations.length ? `<h3 style="margin:16px 0 8px">Reservations</h3>${c.reservations.slice(0, 5).map((r) => `<div class="stat-line"><span>${esc(r.date)} ${esc(r.time)}</span><span class="badge">${cap(r.status)}</span></div>`).join('')}` : ''}</div></div>`,
      onOpen: ({ el: m, close }) => { m.querySelector('[data-edit]').onclick = () => { close(); form(c); }; },
    });
  }
  on($('#seg'), 'click', '[data-s]', (e, b) => { seg = b.dataset.s; el.querySelectorAll('#seg button').forEach((x) => x.classList.toggle('on', x === b)); paint(); });
  $('#q').oninput = (e) => { q = e.target.value.toLowerCase(); paint(); };
  on($('#list'), 'click', '[data-id]', (e, tr) => detail(tr.dataset.id).catch(fail));
  $('#add').onclick = () => form();
  $('#csv').onclick = () => downloadPDF(`customers-${today()}.pdf`, 'Customers & loyalty', [
    { label: 'Name', value: (c) => c.name }, { label: 'Phone', value: (c) => c.phone }, { label: 'Email', value: (c) => c.email },
    { label: 'Tier', value: (c) => tier(c.total_spent)[0] }, { label: 'Visits', value: (c) => c.visits, type: 'num', total: true },
    { label: 'Spent', value: (c) => c.total_spent, type: 'money', total: true }, { label: 'Points', value: (c) => c.points, type: 'num', total: true },
    { label: 'Last visit', value: (c) => (c.last_visit ? fmtDate(c.last_visit) : '') },
  ], list.filter(filters[seg]).filter((c) => !q || [c.name, c.phone, c.email].some((v) => (v || '').toLowerCase().includes(q))), { subtitle: seg !== 'all' ? `Segment: ${cap(seg)}` : '' });
  await load();
}
