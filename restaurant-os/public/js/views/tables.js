import { api, esc, icon, money, on, fail, toast, modal, minutesSince, cap } from '../core.js';
import { live, can, navigate, state } from '../app.js';
import { openOrder } from './orders.js';

export default async function tables(el) {
  let list = [], area = 'all', edit = false, view = (window.innerWidth < 760 ? 'grid' : 'floor');
  el.innerHTML = `<div class="page-h"><div><h1>Floor & Tables</h1><p>Live floor plan — tap a table to open its tab, start an order or change its status.</p></div>
    <div class="row wrap">
      <div class="legend"><span><i style="background:var(--green)"></i>Free</span><span><i style="background:var(--accent)"></i>Seated</span><span><i style="background:var(--violet)"></i>Reserved</span><span><i style="background:var(--text-3)"></i>Needs cleaning</span></div>
      <div class="seg" id="vmode"><button data-v="floor" class="on">Floor plan</button><button data-v="grid">Grid</button></div>
      ${can('settings') ? `<button class="btn" id="edit">${icon('move')} Edit layout</button><button class="btn primary" id="add">${icon('plus')} Table</button>` : ''}
    </div></div>
    <div class="row wrap" id="areas" style="margin-bottom:14px;gap:6px"></div>
    <div class="grid g4" id="stats" style="margin-bottom:16px"></div>
    <div class="card" style="padding:16px"><div id="floor"></div></div>`;
  const $ = (s) => el.querySelector(s);

  async function load() { list = await api('tables'); paint(); }
  function paint() {
    const areas = [...new Set(list.map((t) => t.area))];
    $('#areas').innerHTML = ['all', ...areas].map((a) => `<button class="chip ${a === area ? 'on' : ''}" data-area="${esc(a)}">${a === 'all' ? 'All areas' : esc(a)} <span class="faint">${a === 'all' ? list.length : list.filter((t) => t.area === a).length}</span></button>`).join('');
    const c = (s) => list.filter((t) => t.status === s).length;
    const seats = list.filter((t) => t.status === 'occupied').reduce((s, t) => s + (t.guests || 0), 0);
    $('#stats').innerHTML = `<div class="card kpi"><div class="label">Free tables</div><div class="value" style="color:var(--green)">${c('free')}</div></div>
      <div class="card kpi"><div class="label">Seated</div><div class="value" style="color:var(--accent-2)">${c('occupied')}</div></div>
      <div class="card kpi"><div class="label">Guests seated</div><div class="value">${seats}</div></div>
      <div class="card kpi"><div class="label">Open tabs value</div><div class="value">${money(list.reduce((s, t) => s + (t.order_total || 0), 0))}</div></div>`;
    const shown = list.filter((t) => area === 'all' || t.area === area);
    const node = (t) => `<div class="tbl-node ${t.status} ${t.shape}" data-t="${t.id}" ${view === 'floor' ? `style="left:${t.x}px;top:${t.y}px"` : 'style="position:relative"'}>
        ${t.calls ? `<span class="alert" title="Guest is calling">${icon('bell')}</span>` : ''}${t.ready_items ? `<span class="ready">${t.ready_items} ready</span>` : ''}
        <span class="tn">${esc(t.name)}</span><span class="ts">${t.order_id ? `${money(t.order_total)} · ${minutesSince(t.order_started)}m` : `${t.seats} seats`}</span>
        ${t.reservations?.length && !t.order_id ? `<span class="ts">${icon('clock')} ${esc(t.reservations[0].time)}</span>` : ''}</div>`;
    if (view === 'grid') {
      $('#floor').innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:22px;padding:10px">${shown.map(node).join('')}</div>`;
    } else if (area === 'all') {
      $('#floor').innerHTML = areas.map((a) => {
        const ts = list.filter((t) => t.area === a);
        const h = Math.max(...ts.map((t) => t.y)) + 140;
        return `<h3 style="margin:6px 0 10px">${esc(a)}</h3><div class="floor ${edit ? 'edit' : ''}" style="min-height:${h}px;margin-bottom:16px">${ts.map(node).join('')}</div>`;
      }).join('');
    } else {
      const h = Math.max(300, ...shown.map((t) => t.y + 140));
      $('#floor').innerHTML = `<div class="floor ${edit ? 'edit' : ''}" style="min-height:${h}px">${shown.map(node).join('')}</div>`;
    }
  }

  on(el, 'click', '[data-area]', (e, b) => { area = b.dataset.area; paint(); });
  on($("#vmode"), 'click', '[data-v]', (e, b) => { view = b.dataset.v; el.querySelectorAll('#vmode button').forEach((x) => x.classList.toggle('on', x === b)); paint(); });
  $('#edit')?.addEventListener('click', async (e) => {
    edit = !edit;
    e.currentTarget.classList.toggle('primary', edit);
    e.currentTarget.innerHTML = edit ? `${icon('check')} Save layout` : `${icon('move')} Edit layout`;
    if (!edit) { await api('tables/layout', { method: 'POST', body: { tables: list.map((t) => ({ id: t.id, x: t.x, y: t.y })) } }); toast('Layout saved', 'success'); }
    if (edit && view !== 'floor') { view = 'floor'; el.querySelectorAll('#vmode button').forEach((x) => x.classList.toggle('on', x.dataset.v === 'floor')); }
    paint();
  });
  $('#add')?.addEventListener('click', () => tableForm());

  // drag to arrange tables in edit mode
  let drag = null, moved = false;
  el.addEventListener('pointerdown', (e) => {
    const n = e.target.closest('.tbl-node'); if (!edit || !n) return;
    const t = list.find((x) => x.id === Number(n.dataset.t));
    drag = { n, t, sx: e.clientX, sy: e.clientY, ox: t.x, oy: t.y }; moved = false;
    n.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 4) moved = true;
    drag.t.x = Math.max(0, Math.round((drag.ox + e.clientX - drag.sx) / 10) * 10);
    drag.t.y = Math.max(0, Math.round((drag.oy + e.clientY - drag.sy) / 10) * 10);
    drag.n.style.left = drag.t.x + 'px'; drag.n.style.top = drag.t.y + 'px';
  });
  el.addEventListener('pointerup', () => { drag = null; });

  on(el, 'click', '.tbl-node', (e, n) => {
    if (edit) { const t = list.find((x) => x.id === Number(n.dataset.t)); if (!moved) tableForm(t); return; }
    tableActions(list.find((x) => x.id === Number(n.dataset.t)));
  });

  function tableActions(t) {
    const free = list.filter((x) => !x.order_id && x.id !== t.id);
    const m = modal({
      title: `Table ${esc(t.name)} <span class="badge">${esc(t.area)} · ${t.seats} seats</span>`, size: 'narrow', foot: null,
      body: `<div class="col" style="gap:10px">
        ${t.order_id ? `<div class="card" style="padding:14px;background:var(--accent-soft)"><div class="row between"><b>Order #${t.order_number}</b><b class="num">${money(t.order_total)}</b></div><div class="small muted">${t.guests} guests · seated ${minutesSince(t.order_started)} min${t.ready_items ? ` · <b style="color:var(--green)">${t.ready_items} items ready</b>` : ''}</div></div>
          <button type="button" class="btn primary lg" data-a="pos">${icon('plus')} Add items</button>
          <div class="grid g2" style="gap:8px"><button type="button" class="btn" data-a="view">${icon('eye')} View order</button><button type="button" class="btn" data-a="move">${icon('move')} Move table</button></div>`
        : `<button type="button" class="btn primary lg" data-a="pos">${icon('plus')} Start new order</button>`}
        ${t.reservations?.length ? `<div class="small"><b>Today's bookings:</b> ${t.reservations.map((r) => `${esc(r.time)} ${esc(r.name)} (${r.party_size})`).join(', ')}</div>` : ''}
        ${t.calls ? `<button type="button" class="btn success" data-a="calls">${icon('check')} Resolve waiter call</button>` : ''}
        <div class="small muted" style="margin-top:6px;font-weight:600">Set status</div>
        <div class="grid g4" style="gap:6px">${['free', 'occupied', 'reserved', 'cleaning'].map((s) => `<button type="button" class="btn sm ${t.status === s ? 'dark' : ''}" data-s="${s}">${cap(s)}</button>`).join('')}</div>
        ${can('settings') ? `<button type="button" class="btn ghost sm" data-a="qr">${icon('qr')} Table QR code for guest ordering</button>` : ''}
        <div class="hidden" id="mv"><select id="mvsel">${free.map((x) => `<option value="${x.id}">${esc(x.name)} · ${esc(x.area)}</option>`).join('')}</select><button type="button" class="btn primary block" style="margin-top:8px" data-a="domove">Move order</button></div>
      </div>`,
    });
    on(m.el, 'click', '[data-a]', async (e, b) => {
      try {
        const a = b.dataset.a;
        if (a === 'pos') { m.close(); navigate(t.order_id ? `#/pos/order/${t.order_id}` : `#/pos/table/${t.id}`); }
        if (a === 'view') { m.close(); openOrder(t.order_id, load); }
        if (a === 'move') m.el.querySelector('#mv').classList.toggle('hidden');
        if (a === 'domove') { await api(`tables/${t.id}/move`, { method: 'POST', body: { to: Number(m.el.querySelector('#mvsel').value) } }); toast('Order moved', 'success'); m.close(); load(); }
        if (a === 'calls') { const calls = await api('waiter-calls'); await Promise.all(calls.filter((c) => c.table_id === t.id).map((c) => api(`waiter-calls/${c.id}/resolve`, { method: 'POST', body: {} }))); m.close(); load(); }
        if (a === 'qr') { m.close(); qrModal(t); }
      } catch (err) { fail(err); }
    });
    on(m.el, 'click', '[data-s]', async (e, b) => { try { await api(`tables/${t.id}/status`, { method: 'POST', body: { status: b.dataset.s } }); m.close(); load(); } catch (err) { fail(err); } });
  }

  function tableForm(t = {}) {
    const areas = [...new Set(list.map((x) => x.area))];
    modal({
      title: t.id ? `Edit table ${esc(t.name)}` : 'Add table', size: 'narrow',
      body: `<div class="col"><div class="grid g2"><label class="field">Name / number<input name="name" required value="${esc(t.name || '')}"></label><label class="field">Seats<input name="seats" type="number" min="1" value="${t.seats || 4}"></label></div>
        <label class="field">Area<input name="area" list="areas-dl" value="${esc(t.area || areas[0] || 'Main Hall')}"><datalist id="areas-dl">${areas.map((a) => `<option value="${esc(a)}">`).join('')}</datalist></label>
        <label class="field">Shape<select name="shape">${['square', 'round', 'rect'].map((s) => `<option ${t.shape === s ? 'selected' : ''} value="${s}">${cap(s === 'rect' ? 'long' : s)}</option>`).join('')}</select></label></div>`,
      foot: `${t.id ? `<button type="button" class="btn danger" data-del>${icon('trash')} Delete</button><span class="grow"></span>` : ''}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button>`,
      onOpen: ({ el: m, close }) => m.querySelector('[data-del]')?.addEventListener('click', async () => { try { await api(`tables-admin/${t.id}`, { method: 'DELETE' }); close(); load(); } catch (e) { fail(e); } }),
      onSubmit: async (d) => {
        if (t.id) await api(`tables-admin/${t.id}`, { method: 'PUT', body: d });
        else await api('tables-admin', { method: 'POST', body: { ...d, x: 30, y: 30 + 140 * Math.floor(list.filter((x) => x.area === d.area).length / 4) } });
        load();
      },
    });
  }

  await load();
  let tm; live((type) => { if (['table', 'order', 'kitchen', 'call'].includes(type)) { clearTimeout(tm); tm = setTimeout(load, 500); } });
  const iv = setInterval(load, 60000);
  return { destroy: () => clearInterval(iv) };
}

export function qrModal(t) {
  const url = `${location.origin}/m/${state.restaurant.slug}?table=${t.id}`;
  modal({
    title: `QR code · Table ${esc(t.name)}`, size: 'narrow', foot: `<button type="button" class="btn" data-close>Close</button><button type="button" class="btn primary" data-print>${icon('printer')} Print</button>`,
    body: `<div class="qr-card print-area"><b style="font-size:16px">${esc(state.restaurant.name)}</b><div style="margin:6px 0 2px">Table ${esc(t.name)}</div><img src="/api/qr?text=${encodeURIComponent(url)}" alt="QR"><div style="font-size:12px">Scan to view the menu, order &amp; call your waiter</div></div>
      <div class="row" style="margin-top:12px"><input readonly value="${esc(url)}"><a class="btn icon" href="${esc(url)}" target="_blank" rel="noopener">${icon('external')}</a></div>`,
    onOpen: ({ el }) => { el.querySelector('[data-print]').onclick = () => window.print(); },
  });
}
