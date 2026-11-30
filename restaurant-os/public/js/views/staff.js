import { api, esc, icon, money, on, fail, toast, modal, confirmBox, fmtDateTime, timeAgo, initials, avatarColor, cap, num, downloadPDF, today } from '../core.js';
import { state } from '../app.js';

const ROLES = { owner: 'Full access to everything incl. settings & billing', manager: 'Runs the floor: menu, stock, staff, reports, discounts & voids', cashier: 'POS, payments, discounts, reservations, expenses', waiter: 'Takes orders, manages tables & reservations', chef: 'Kitchen display, 86 items, inventory' };
const RC = { owner: 'violet', manager: 'blue', cashier: 'green', waiter: 'amber', chef: 'red' };

export default async function staff(el) {
  let list = [], tab = 'team';
  el.innerHTML = `<div class="page-h"><div><h1>Staff & Shifts</h1><p>Team accounts, role-based permissions, time clock and payroll hours.</p></div>
    <button class="btn primary" id="add">${icon('plus')} Add team member</button></div>
    <div class="tabs" id="tabs"><button data-t="team" class="on">Team</button><button data-t="shifts">Timesheets</button><button data-t="roles">Roles & permissions</button></div><div id="body"></div>`;
  const $ = (s) => el.querySelector(s);
  async function load() { list = await api('staff'); paint(); }
  async function paint() {
    el.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    if (tab === 'team') {
      $('#body').innerHTML = `<div class="grid g3">${list.map((u) => `<div class="card card-b" style="${u.active ? '' : 'opacity:.55'}"><div class="row"><div class="avatar" style="background:${avatarColor(u.name)};width:44px;height:44px">${esc(initials(u.name))}</div>
        <div class="grow"><b>${esc(u.name)}</b> ${u.id === state.user.id ? '<span class="badge">You</span>' : ''}<div class="small muted">${esc(u.email)}</div></div><button class="btn sm ghost icon" data-ed="${u.id}">${icon('edit')}</button></div>
        <div class="row wrap" style="margin-top:12px;gap:6px"><span class="badge ${RC[u.role]}">${cap(u.role)}</span>${u.on_shift_since ? `<span class="badge green"><span class="dot"></span>On shift ${timeAgo(u.on_shift_since).replace(' ago', '')}</span>` : ''}${!u.active ? '<span class="badge red">Disabled</span>' : ''}${u.has_pin ? '<span class="badge">PIN set</span>' : ''}</div>
        <div class="grid g3 keep" style="margin-top:14px;gap:8px;text-align:center"><div><div class="faint tiny">Hours (7d)</div><b>${num(u.hours_week, 1)}</b></div><div><div class="faint tiny">Orders (30d)</div><b>${u.orders_month}</b></div><div><div class="faint tiny">Sales (30d)</div><b>${money(u.sales_month)}</b></div></div>
        <div class="tiny faint" style="margin-top:10px">Last login: ${u.last_login ? fmtDateTime(u.last_login) : 'never'}</div></div>`).join('')}</div>`;
    }
    if (tab === 'shifts') {
      const shifts = await api('shifts');
      const totals = {};
      shifts.forEach((s) => { const t = (totals[s.user_id] ||= { name: s.name, role: s.role, hours: 0, cost: 0 }); t.hours += s.hours; t.cost += s.hours * s.hourly_rate; });
      $('#body').innerHTML = `<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)"><div class="card"><div class="card-h"><h3>Payroll summary</h3><button class="btn sm" id="csv">${icon('download')} PDF</button></div><div class="card-b">
        ${Object.values(totals).map((t) => `<div class="stat-line"><span><b>${esc(t.name)}</b> <span class="small muted">${cap(t.role)}</span></span><span class="num">${num(t.hours, 1)} h · <b>${money(t.cost)}</b></span></div>`).join('') || '<div class="empty small">No shifts</div>'}
        <div class="stat-line" style="margin-top:8px"><b>Total labour</b><b class="num">${money(Object.values(totals).reduce((s, t) => s + t.cost, 0))}</b></div></div></div>
        <div class="card tbl-wrap"><table class="tbl"><thead><tr><th>Staff</th><th>Clock in</th><th>Clock out</th><th class="r">Hours</th><th class="r">Cost</th></tr></thead><tbody>
        ${shifts.map((s) => `<tr><td><b>${esc(s.name)}</b> <span class="small muted">${cap(s.role)}</span></td><td>${fmtDateTime(s.clock_in)}</td><td>${s.clock_out ? fmtDateTime(s.clock_out) : '<span class="badge green">On shift</span>'}</td><td class="r num">${num(s.hours, 2)}</td><td class="r num">${money(s.hours * s.hourly_rate)}</td></tr>`).join('')}</tbody></table></div></div>`;
      $('#csv').onclick = () => downloadPDF(`timesheets-${today()}.pdf`, 'Timesheets & payroll', [
        { label: 'Staff', value: (s) => s.name }, { label: 'Role', value: (s) => cap(s.role) }, { label: 'Clock in', value: (s) => fmtDateTime(s.clock_in) },
        { label: 'Clock out', value: (s) => (s.clock_out ? fmtDateTime(s.clock_out) : 'On shift') }, { label: 'Hours', value: (s) => s.hours, type: 'num', total: true },
        { label: 'Rate', value: (s) => s.hourly_rate, type: 'money' }, { label: 'Cost', value: (s) => s.hours * s.hourly_rate, type: 'money', total: true },
      ], shifts);
    }
    if (tab === 'roles') {
      const perms = [['dashboard', 'Dashboard'], ['pos', 'Point of sale'], ['orders', 'Orders'], ['tables', 'Tables'], ['kitchen', 'Kitchen display'], ['reservations', 'Reservations'], ['menu', 'Edit menu'], ['inventory', 'Inventory'], ['customers', 'Customers'], ['staff', 'Staff'], ['coupons', 'Promotions'], ['expenses', 'Expenses'], ['reports', 'Reports'], ['discount', 'Apply discounts'], ['void', 'Void / cancel / refund'], ['settings', 'Settings']];
      const P = { owner: ['*'], manager: ['dashboard', 'pos', 'orders', 'tables', 'kitchen', 'menu', 'inventory', 'reservations', 'customers', 'staff', 'coupons', 'expenses', 'reports', 'discount', 'void'], cashier: ['dashboard', 'pos', 'orders', 'tables', 'reservations', 'customers', 'discount', 'expenses'], waiter: ['pos', 'orders', 'tables', 'reservations', 'customers', 'kitchen'], chef: ['kitchen', 'inventory'] };
      $('#body').innerHTML = `<div class="card tbl-wrap"><table class="tbl no-stack"><thead><tr><th>Permission</th>${Object.keys(P).map((r) => `<th style="text-align:center">${cap(r)}</th>`).join('')}</tr></thead><tbody>
        ${perms.map(([k, l]) => `<tr><td>${l}</td>${Object.keys(P).map((r) => `<td style="text-align:center">${P[r].includes('*') || P[r].includes(k) ? icon('check', 'ic-yes') : '<span class="faint">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <div class="grid g3" style="margin-top:16px">${Object.entries(ROLES).map(([r, d]) => `<div class="card card-b"><span class="badge ${RC[r]}">${cap(r)}</span><p class="small muted" style="margin:8px 0 0">${d}</p></div>`).join('')}</div>`;
    }
  }
  function form(u = {}) {
    const roles = Object.keys(ROLES).filter((r) => r !== 'owner' || state.user.role === 'owner');
    modal({
      title: u.id ? `Edit ${esc(u.name)}` : 'Add team member',
      body: `<div class="grid g2"><label class="field">Full name<input name="name" required value="${esc(u.name || '')}"></label>
        <label class="field">Email (login)<input name="email" type="email" required value="${esc(u.email || '')}" ${u.id ? 'disabled' : ''}></label>
        <label class="field">Role<select name="role">${roles.map((r) => `<option value="${r}" ${(u.role || 'waiter') === r ? 'selected' : ''}>${cap(r)}</option>`).join('')}</select></label>
        <label class="field">Phone<input name="phone" value="${esc(u.phone || '')}"></label>
        <label class="field">${u.id ? 'New password (optional)' : 'Password'}<input name="password" type="password" minlength="8" ${u.id ? '' : 'required'} autocomplete="new-password"></label>
        <label class="field">Quick-login PIN (4–6 digits)<input name="pin" inputmode="numeric" pattern="\\d{4,6}" placeholder="${u.has_pin ? 'PIN set — leave empty to keep' : 'Optional'}"></label>
        <label class="field">Hourly rate<input name="hourly_rate" type="number" step="0.01" min="0" value="${u.hourly_rate ?? 0}"></label>
        ${u.id ? `<label class="check" style="align-self:end;padding-bottom:10px"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Account active</label>` : ''}</div>
        <p class="small muted" id="rd" style="margin-bottom:0"></p>`,
      foot: `${u.id && u.id !== state.user.id ? `<button type="button" class="btn danger" data-del>${icon('trash')} Remove</button><span class="grow"></span>` : ''}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button>`,
      onOpen: ({ el: m, close }) => {
        const sel = m.querySelector('[name=role]'); const upd = () => { m.querySelector('#rd').textContent = ROLES[sel.value]; }; sel.onchange = upd; upd();
        m.querySelector('[data-del]')?.addEventListener('click', async () => { if (!(await confirmBox(`Remove ${esc(u.name)}? Consider disabling instead to keep history.`, { ok: 'Remove' }))) return; try { await api(`staff/${u.id}`, { method: 'DELETE' }); close(); load(); } catch (e) { fail(e); } });
      },
      onSubmit: async (d) => {
        if (!d.password) delete d.password; if (!d.pin) delete d.pin;
        await api(u.id ? `staff/${u.id}` : 'staff', { method: u.id ? 'PUT' : 'POST', body: d });
        toast('Team member saved', 'success'); load();
      },
    });
  }
  on($('#tabs'), 'click', '[data-t]', (e, b) => { tab = b.dataset.t; paint(); });
  on(el, 'click', '[data-ed]', (e, b) => form(list.find((u) => u.id === Number(b.dataset.ed))));
  $('#add').onclick = () => form();
  await load();
}
