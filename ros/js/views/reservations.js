import { api, esc, icon, on, fail, toast, modal, confirmBox, cap, today, addDays } from '../core.js';
import { live, state } from '../app.js';

const ST = { pending: 'amber', confirmed: 'blue', seated: 'green', completed: '', cancelled: 'red', no_show: 'red' };

export default async function reservations(el) {
  let day = today(), list = [], tables = await api('tables'), mode = 'day';
  el.innerHTML = `<div class="page-h"><div><h1>Reservations</h1><p>Bookings from staff, phone and your public booking page.</p></div>
    <div class="row wrap"><a class="btn" target="_blank" rel="noopener" href="menu.html?slug=${esc(state.restaurant.slug)}&book=1">${icon('external')} Public booking page</a><button class="btn primary" id="new">${icon('plus')} New reservation</button></div></div>
    <div class="card"><div class="card-b row wrap between" style="border-bottom:1px solid var(--border)">
      <div class="row"><button class="btn icon" id="prev">‹</button><input type="date" id="day" style="width:170px"><button class="btn icon" id="next">›</button><button class="btn" id="today">Today</button></div>
      <div class="seg" id="mode"><button data-m="day" class="on">Day</button><button data-m="week">Next 7 days</button></div></div>
      <div id="sum" class="card-b row wrap" style="gap:8px;border-bottom:1px solid var(--border)"></div>
      <div id="list" class="tbl-wrap"></div></div>`;
  const $ = (s) => el.querySelector(s);

  async function load() {
    $('#day').value = day;
    const to = mode === 'day' ? day : addDays(day, 6);
    list = await api(`reservations?from=${day}&to=${to}`);
    const act = list.filter((r) => !['cancelled', 'no_show'].includes(r.status));
    $('#sum').innerHTML = `<span class="badge">${list.length} bookings</span><span class="badge blue">${act.reduce((s, r) => s + r.party_size, 0)} covers</span>
      <span class="badge amber">${list.filter((r) => r.status === 'pending').length} pending</span><span class="badge green">${list.filter((r) => r.status === 'seated').length} seated</span>`;
    $('#list').innerHTML = list.length ? `<table class="tbl"><thead><tr>${mode === 'week' ? '<th>Date</th>' : ''}<th>Time</th><th>Guest</th><th>Party</th><th>Table</th><th>Source</th><th>Status</th><th>Notes</th><th class="r">Actions</th></tr></thead><tbody>
      ${list.map((r) => `<tr>${mode === 'week' ? `<td>${new Date(r.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</td>` : ''}<td><b>${esc(r.time)}</b></td>
        <td><b>${esc(r.name)}</b><div class="tiny muted">${esc(r.phone || '')}</div></td><td>${r.party_size}</td><td>${esc(r.table_name || '—')}</td><td><span class="badge">${cap(r.source)}</span></td>
        <td><span class="badge ${ST[r.status]}">${cap(r.status)}</span></td><td class="small muted" style="max-width:200px">${esc(r.notes || '')}</td>
        <td class="r"><div class="row" style="justify-content:flex-end;gap:4px">
          ${r.status === 'pending' ? `<button class="btn sm success" data-a="confirm" data-id="${r.id}">Confirm</button>` : ''}
          ${['pending', 'confirmed'].includes(r.status) ? `<button class="btn sm primary" data-a="seat" data-id="${r.id}">Seat</button>` : ''}
          <button class="btn sm ghost icon" data-a="edit" data-id="${r.id}">${icon('edit')}</button></div></td></tr>`).join('')}</tbody></table>`
      : `<div class="empty">${icon('reservations')}<div>No reservations for this ${mode === 'day' ? 'day' : 'week'}</div></div>`;
  }
  function form(r = {}) {
    modal({
      title: r.id ? 'Edit reservation' : 'New reservation',
      body: `<div class="grid g2"><label class="field">Guest name<input name="name" required value="${esc(r.name || '')}"></label><label class="field">Phone<input name="phone" value="${esc(r.phone || '')}"></label>
        <label class="field">Date<input type="date" name="date" required value="${r.date || day}"></label><label class="field">Time<input type="time" name="time" required value="${r.time || '19:00'}"></label>
        <label class="field">Party size<input type="number" name="party_size" min="1" value="${r.party_size || 2}"></label>
        <label class="field">Table<select name="table_id"><option value="">Assign later</option>${tables.map((t) => `<option value="${t.id}" ${r.table_id === t.id ? 'selected' : ''}>${esc(t.name)} · ${esc(t.area)} (${t.seats})</option>`).join('')}</select></label>
        <label class="field">Status<select name="status">${Object.keys(ST).map((s) => `<option value="${s}" ${(r.status || 'confirmed') === s ? 'selected' : ''}>${cap(s)}</option>`).join('')}</select></label>
        <label class="field">Email<input type="email" name="email" value="${esc(r.email || '')}"></label>
        <label class="field span2">Notes<textarea name="notes" placeholder="Occasion, allergies, preferences…">${esc(r.notes || '')}</textarea></label></div>`,
      foot: `${r.id ? `<button type="button" class="btn danger" data-del>${icon('trash')}</button><span class="grow"></span>` : ''}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button>`,
      onOpen: ({ el: m, close }) => m.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!(await confirmBox('Delete this reservation?', { ok: 'Delete' }))) return;
        await api(`reservations-admin/${r.id}`, { method: 'DELETE' }); close(); load();
      }),
      onSubmit: async (d) => {
        await api(r.id ? `reservations-admin/${r.id}` : 'reservations-admin', { method: r.id ? 'PUT' : 'POST', body: d });
        toast('Reservation saved', 'success'); day = d.date; load();
      },
    });
  }
  on($('#list'), 'click', '[data-a]', async (e, b) => {
    const r = list.find((x) => x.id === Number(b.dataset.id));
    try {
      if (b.dataset.a === 'edit') form(r);
      if (b.dataset.a === 'confirm') { await api(`reservations-admin/${r.id}`, { method: 'PUT', body: { status: 'confirmed' } }); toast('Confirmed', 'success'); load(); }
      if (b.dataset.a === 'seat') { await api(`reservations/${r.id}/seat`, { method: 'POST', body: {} }); toast(`${r.name} seated${r.table_name ? ' at ' + r.table_name : ''}`, 'success'); load(); }
    } catch (err) { fail(err); }
  });
  $('#new').onclick = () => form();
  $('#prev').onclick = () => { day = addDays(day, mode === 'day' ? -1 : -7); load(); };
  $('#next').onclick = () => { day = addDays(day, mode === 'day' ? 1 : 7); load(); };
  $('#today').onclick = () => { day = today(); load(); };
  $('#day').onchange = (e) => { day = e.target.value || today(); load(); };
  on($('#mode'), 'click', '[data-m]', (e, b) => { mode = b.dataset.m; el.querySelectorAll('#mode button').forEach((x) => x.classList.toggle('on', x === b)); load(); });
  await load();
  live((t) => { if (t === 'reservation') load(); });
}
