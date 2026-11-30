import { api, esc, icon, money, on, fail, toast, modal, confirmBox, num, fmtDateTime, cap, downloadPDF, today } from '../core.js';

export default async function inventory(el) {
  let items = [], suppliers = [], tab = 'stock', filter = 'all';
  el.innerHTML = `<div class="page-h"><div><h1>Inventory</h1><p>Stock levels update automatically from recipes as dishes are sold.</p></div>
    <div class="row"><button class="btn" id="po">${icon('truck')} Purchase list</button><button class="btn" id="sup">${icon('plus')} Supplier</button><button class="btn primary" id="add">${icon('plus')} Stock item</button></div></div>
    <div class="grid g4" id="kpis" style="margin-bottom:16px"></div>
    <div class="tabs" id="tabs"><button data-t="stock" class="on">Stock</button><button data-t="moves">Movements</button><button data-t="suppliers">Suppliers</button></div>
    <div id="body"></div>`;
  const $ = (s) => el.querySelector(s);

  async function load() {
    [items, suppliers] = await Promise.all([api('inventory'), api('suppliers')]);
    const value = items.reduce((s, i) => s + i.qty * i.cost_per_unit, 0);
    $('#kpis').innerHTML = `<div class="card kpi"><div class="label">Stock items</div><div class="value">${items.length}</div></div>
      <div class="card kpi"><div class="label">Inventory value</div><div class="value">${money(value)}</div></div>
      <div class="card kpi"><div class="label">Low stock</div><div class="value" style="color:var(--amber)">${items.filter((i) => i.qty <= i.min_qty && i.qty > 0).length}</div></div>
      <div class="card kpi"><div class="label">Out of stock</div><div class="value" style="color:var(--red)">${items.filter((i) => i.qty <= 0).length}</div></div>`;
    paint();
  }
  async function paint() {
    el.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    if (tab === 'stock') {
      const list = items.filter((i) => filter === 'all' || (filter === 'low' ? i.qty <= i.min_qty : true));
      $('#body').innerHTML = `<div class="card"><div class="card-b row" style="border-bottom:1px solid var(--border)"><div class="seg" id="flt"><button data-f="all" class="${filter === 'all' ? 'on' : ''}">All</button><button data-f="low" class="${filter === 'low' ? 'on' : ''}">Low & out</button></div><div class="grow"></div><button class="btn sm" id="csv">${icon('download')} PDF</button></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Item</th><th>Supplier</th><th>Level</th><th class="r">In stock</th><th class="r">Min</th><th class="r">Unit cost</th><th class="r">Value</th><th>Used in</th><th></th></tr></thead><tbody>
        ${list.map((i) => {
          const pct = Math.min(100, (i.qty / Math.max(i.min_qty * 3, 0.0001)) * 100);
          const cls = i.qty <= 0 ? 'red' : i.qty <= i.min_qty ? 'amber' : 'green';
          return `<tr><td><b>${esc(i.name)}</b><div class="tiny faint">updated ${fmtDateTime(i.updated_at)}</div></td><td class="muted">${esc(i.supplier_name || '—')}</td>
            <td style="width:140px"><div class="progress"><div style="width:${pct}%;background:var(--${cls === 'green' ? 'green' : cls})"></div></div></td>
            <td class="r num"><span class="badge ${cls}">${num(i.qty, 2)} ${esc(i.unit)}</span></td><td class="r num muted">${num(i.min_qty, 2)}</td>
            <td class="r num">${money(i.cost_per_unit)}</td><td class="r num">${money(i.qty * i.cost_per_unit)}</td><td class="small muted">${i.used_in} dish${i.used_in === 1 ? '' : 'es'}</td>
            <td class="r"><div class="row" style="gap:4px;justify-content:flex-end"><button class="btn sm" data-adj="${i.id}">Adjust</button><button class="btn sm ghost icon" data-ed="${i.id}">${icon('edit')}</button></div></td></tr>`;
        }).join('')}</tbody></table>${!list.length ? '<div class="empty">Nothing here</div>' : ''}</div></div>`;
      $('#csv').onclick = () => downloadPDF(`inventory-${today()}.pdf`, 'Stock report', [
        { label: 'Item', value: (i) => i.name }, { label: 'Supplier', value: (i) => i.supplier_name },
        { label: 'In stock', value: (i) => `${num(i.qty, 2)} ${i.unit}` }, { label: 'Minimum', value: (i) => `${num(i.min_qty, 2)} ${i.unit}` },
        { label: 'Status', value: (i) => (i.qty <= 0 ? 'Out of stock' : i.qty <= i.min_qty ? 'Low - reorder' : 'OK') },
        { label: 'Unit cost', value: (i) => i.cost_per_unit, type: 'money' }, { label: 'Value', value: (i) => i.qty * i.cost_per_unit, type: 'money', total: true },
      ], items);
    }
    if (tab === 'moves') {
      const moves = await api('inventory/moves');
      const rc = { sale: 'blue', purchase: 'green', waste: 'red', count: 'violet', adjustment: '', 'void-return': 'amber', initial: '' };
      $('#body').innerHTML = `<div class="card tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Item</th><th>Reason</th><th class="r">Change</th><th>Reference</th><th>By</th></tr></thead><tbody>
        ${moves.map((m) => `<tr><td class="muted">${fmtDateTime(m.created_at)}</td><td><b>${esc(m.name)}</b></td><td><span class="badge ${rc[m.reason] || ''}">${cap(m.reason)}</span></td>
          <td class="r num" style="color:var(--${m.change >= 0 ? 'green' : 'red'})"><b>${m.change > 0 ? '+' : ''}${num(m.change, 3)} ${esc(m.unit)}</b></td><td class="small muted">${esc(m.ref || '')}</td><td class="small">${esc(m.user_name || '—')}</td></tr>`).join('')}</tbody></table>${!moves.length ? '<div class="empty">No movements yet</div>' : ''}</div>`;
    }
    if (tab === 'suppliers') {
      $('#body').innerHTML = `<div class="grid g3">${suppliers.map((s) => `<div class="card card-b"><div class="row between"><h3>${esc(s.name)}</h3><button class="btn sm ghost icon" data-sed="${s.id}">${icon('edit')}</button></div>
        <div class="small muted" style="margin-top:6px">${esc(s.contact || '')}</div><div class="small">${s.phone ? esc(s.phone) : ''}</div><div class="small">${s.email ? `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>` : ''}</div>
        <div class="tiny faint" style="margin-top:8px">${items.filter((i) => i.supplier_id === s.id).length} stock items</div></div>`).join('') || '<div class="card empty">No suppliers yet</div>'}</div>`;
    }
  }

  function itemForm(it = {}) {
    modal({
      title: it.id ? `Edit ${esc(it.name)}` : 'New stock item',
      body: `<div class="grid g2"><label class="field">Name<input name="name" required value="${esc(it.name || '')}"></label>
        <label class="field">Unit<input name="unit" list="units" value="${esc(it.unit || 'kg')}"><datalist id="units">${['kg', 'g', 'L', 'ml', 'pcs', 'box', 'bottle', 'dozen'].map((u) => `<option value="${u}">`).join('')}</datalist></label>
        ${it.id ? '' : '<label class="field">Opening quantity<input name="qty" type="number" step="0.001" value="0"></label>'}
        <label class="field">Reorder level (min)<input name="min_qty" type="number" step="0.001" value="${it.min_qty ?? 0}"></label>
        <label class="field">Cost per unit<input name="cost_per_unit" type="number" step="0.01" value="${it.cost_per_unit ?? 0}"></label>
        <label class="field">Supplier<select name="supplier_id"><option value="">—</option>${suppliers.map((s) => `<option value="${s.id}" ${it.supplier_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label></div>`,
      foot: `${it.id ? `<button type="button" class="btn danger" data-del>${icon('trash')}</button><span class="grow"></span>` : ''}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button>`,
      onOpen: ({ el: m, close }) => m.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`Delete "${esc(it.name)}"? It will also be removed from recipes.`, { ok: 'Delete' }))) return;
        await api(`inventory/${it.id}`, { method: 'DELETE' }); close(); load();
      }),
      onSubmit: async (d) => { await api(it.id ? `inventory/${it.id}` : 'inventory', { method: it.id ? 'PUT' : 'POST', body: d }); toast('Saved', 'success'); load(); },
    });
  }
  function adjust(it) {
    modal({
      title: `Adjust stock · ${esc(it.name)}`, size: 'narrow',
      body: `<p class="muted" style="margin-top:0">Current: <b>${num(it.qty, 3)} ${esc(it.unit)}</b></p>
        <div class="grid g2" style="gap:8px;margin-bottom:12px" id="rs">${[['purchase', 'Delivery received'], ['waste', 'Waste or spoilage'], ['count', 'Stock count'], ['adjustment', 'Other adjustment']].map(([v, l], i) => `<label class="chip ${i === 0 ? 'on' : ''}" style="justify-content:center"><input type="radio" name="reason" value="${v}" ${i === 0 ? 'checked' : ''} style="display:none">${l}</label>`).join('')}</div>
        <label class="field" id="lq">Quantity received (${esc(it.unit)})<input name="change" type="number" step="0.001" required></label>
        <label class="field" id="lc" style="margin-top:10px">Unit cost (optional)<input name="unit_cost" type="number" step="0.01" value="${it.cost_per_unit}"></label>
        <label class="check" id="le" style="margin-top:10px"><input type="checkbox" name="record_expense" checked> Record as expense</label>
        <label class="field" style="margin-top:10px">Note<input name="note" placeholder="Invoice #, reason…"></label>`,
      onOpen: ({ el: m }) => m.addEventListener('change', (e) => {
        if (e.target.name !== 'reason') return;
        m.querySelectorAll('#rs .chip').forEach((c) => c.classList.toggle('on', c.contains(e.target)));
        const r = e.target.value;
        m.querySelector('#lq').firstChild.textContent = { purchase: `Quantity received (${it.unit})`, waste: `Quantity wasted (${it.unit})`, count: `Counted quantity on hand (${it.unit})`, adjustment: `Change (+/−) (${it.unit})` }[r];
        m.querySelector('#lc').style.display = m.querySelector('#le').style.display = r === 'purchase' ? '' : 'none';
      }),
      onSubmit: async (d) => {
        const body = { ...d };
        if (d.reason === 'count') body.qty = d.change;
        await api(`inventory/${it.id}/adjust`, { method: 'POST', body }); toast('Stock updated', 'success'); load();
      },
    });
  }
  function supplierForm(s = {}) {
    modal({
      title: s.id ? 'Edit supplier' : 'New supplier',
      body: `<div class="grid g2"><label class="field">Company<input name="name" required value="${esc(s.name || '')}"></label><label class="field">Contact person<input name="contact" value="${esc(s.contact || '')}"></label>
        <label class="field">Phone<input name="phone" value="${esc(s.phone || '')}"></label><label class="field">Email<input name="email" type="email" value="${esc(s.email || '')}"></label>
        <label class="field span2">Notes<textarea name="notes">${esc(s.notes || '')}</textarea></label></div>`,
      foot: `${s.id ? `<button type="button" class="btn danger" data-del>${icon('trash')}</button><span class="grow"></span>` : ''}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button>`,
      onOpen: ({ el: m, close }) => m.querySelector('[data-del]')?.addEventListener('click', async () => { await api(`suppliers/${s.id}`, { method: 'DELETE' }); close(); load(); }),
      onSubmit: async (d) => { await api(s.id ? `suppliers/${s.id}` : 'suppliers', { method: s.id ? 'PUT' : 'POST', body: d }); load(); },
    });
  }
  function purchaseList() {
    const low = items.filter((i) => i.qty <= i.min_qty);
    const bySup = {};
    low.forEach((i) => { const k = i.supplier_name || 'No supplier'; (bySup[k] ||= []).push(i); });
    modal({
      title: 'Suggested purchase list', size: 'wide', foot: `<button type="button" class="btn" data-close>Close</button><button type="button" class="btn primary" data-print>${icon('printer')} Print</button>`,
      body: `<div class="print-area wide">${low.length ? Object.entries(bySup).map(([s, list]) => `<h3 style="margin:10px 0 6px">${esc(s)}</h3><table class="tbl"><thead><tr><th>Item</th><th class="r">On hand</th><th class="r">Min</th><th class="r">Suggested order</th><th class="r">Est. cost</th></tr></thead><tbody>
        ${list.map((i) => { const q = Math.max(0, i.min_qty * 3 - i.qty); return `<tr><td>${esc(i.name)}</td><td class="r">${num(i.qty, 2)}</td><td class="r">${num(i.min_qty, 2)}</td><td class="r"><b>${num(q, 2)} ${esc(i.unit)}</b></td><td class="r">${money(q * i.cost_per_unit)}</td></tr>`; }).join('')}</tbody></table>`).join('')
        : '<div class="empty">Every item is above its reorder level</div>'}</div>`,
      onOpen: ({ el: m }) => { m.querySelector('[data-print]').onclick = () => window.print(); },
    });
  }

  on($('#tabs'), 'click', '[data-t]', (e, b) => { tab = b.dataset.t; paint(); });
  on(el, 'click', '[data-f]', (e, b) => { filter = b.dataset.f; paint(); });
  on(el, 'click', '[data-adj]', (e, b) => adjust(items.find((i) => i.id === Number(b.dataset.adj))));
  on(el, 'click', '[data-ed]', (e, b) => itemForm(items.find((i) => i.id === Number(b.dataset.ed))));
  on(el, 'click', '[data-sed]', (e, b) => supplierForm(suppliers.find((s) => s.id === Number(b.dataset.sed))));
  $('#add').onclick = () => itemForm();
  $('#sup').onclick = () => supplierForm();
  $('#po').onclick = purchaseList;
  await load().catch(fail);
}
