import { api, esc, icon, money, on, fail, toast, modal, confirmBox, cap, fmtDateTime, timeAgo, downloadPDF, today } from '../core.js';
import { live, can, navigate } from '../app.js';
import { showReceipt, payDialog } from '../receipt.js';

const TYPE = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' };
export const statusBadge = (s) => `<span class="badge ${{ open: 'amber', completed: 'green', cancelled: 'red', refunded: 'violet' }[s] || ''}">${cap(s)}</span>`;

export default async function orders(el, { params }) {
  const F = { status: 'open', type: 'all', q: '', date: '' };
  el.innerHTML = `<div class="page-h"><div><h1>Orders</h1><p>Track every ticket across dine-in, takeaway, delivery and QR channels.</p></div>
    <div class="row"><button class="btn" id="csv">${icon('download')} Export PDF</button>${can('pos') ? `<a class="btn primary" href="#/pos">${icon('plus')} New order</a>` : ''}</div></div>
    <div class="card"><div class="card-b row wrap" style="gap:10px;border-bottom:1px solid var(--border)">
      <div class="seg" id="st">${['open', 'completed', 'cancelled', 'refunded', 'all'].map((s) => `<button data-s="${s}" class="${s === F.status ? 'on' : ''}">${cap(s)}</button>`).join('')}</div>
      <select id="type" style="width:150px"><option value="all">All types</option>${Object.entries(TYPE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <input type="date" id="date" style="width:160px" max="${today()}">
      <div class="input-icon grow" style="min-width:200px">${icon('search')}<input id="q" placeholder="Search order #, customer or table"></div>
    </div><div class="tbl-wrap" id="list"><div class="spin"></div></div></div>`;
  const $ = (s) => el.querySelector(s);
  let rows = [];
  async function load() {
    rows = await api(`orders?status=${F.status}&type=${F.type}&q=${encodeURIComponent(F.q)}&date=${F.date}`);
    $('#list').innerHTML = rows.length ? `<table class="tbl"><thead><tr><th>Order</th><th>Type</th><th>Table / Guest</th><th>Items</th><th>Staff</th><th>Status</th><th>Created</th><th class="r">Total</th><th class="r">Paid</th></tr></thead><tbody>
      ${rows.map((o) => `<tr class="click" data-id="${o.id}"><td><b>#${o.number}</b> ${o.source === 'qr' ? '<span class="badge violet">QR</span>' : ''}</td><td>${TYPE[o.type]}</td>
        <td>${o.table_name ? `Table ${esc(o.table_name)}` : esc(o.cust_name || o.customer_name || '—')}</td><td>${o.item_count}</td><td class="muted">${esc(o.user_name || '—')}</td>
        <td>${statusBadge(o.status)}</td><td class="muted" title="${fmtDateTime(o.created_at)}">${o.status === 'open' ? timeAgo(o.created_at) : fmtDateTime(o.created_at)}</td>
        <td class="r num"><b>${money(o.total)}</b></td><td class="r num ${o.paid < o.total && o.status === 'open' ? '' : 'muted'}">${money(o.paid)}</td></tr>`).join('')}</tbody></table>`
      : `<div class="empty">${icon('orders')}<div>No orders found</div></div>`;
  }
  on($('#st'), 'click', '[data-s]', (e, b) => { F.status = b.dataset.s; el.querySelectorAll('#st button').forEach((x) => x.classList.toggle('on', x === b)); load(); });
  $('#type').onchange = (e) => { F.type = e.target.value; load(); };
  $('#date').onchange = (e) => { F.date = e.target.value; if (F.date && F.status === 'open') { F.status = 'all'; el.querySelectorAll('#st button').forEach((x) => x.classList.toggle('on', x.dataset.s === 'all')); } load(); };
  let qt; $('#q').oninput = (e) => { clearTimeout(qt); qt = setTimeout(() => { F.q = e.target.value; load(); }, 250); };
  on($('#list'), 'click', 'tr[data-id]', (e, tr) => openOrder(Number(tr.dataset.id), load));
  $('#csv').onclick = () => downloadPDF(`orders-${today()}.pdf`, 'Orders', [
    { label: 'Order', value: (o) => `#${o.number}` }, { label: 'Date', value: (o) => fmtDateTime(o.created_at) },
    { label: 'Type', value: (o) => cap(String(o.type || '').replace('_', ' ')) }, { label: 'Status', value: (o) => cap(o.status) },
    { label: 'Table / guest', value: (o) => o.table_name ? `Table ${o.table_name}` : (o.cust_name || o.customer_name || '') }, { label: 'Staff', value: (o) => o.user_name || 'Guest QR' },
    { label: 'Discount', value: (o) => o.discount, type: 'money', total: true }, { label: 'Tax', value: (o) => o.tax, type: 'money', total: true },
    { label: 'Total', value: (o) => o.total, type: 'money', total: true }, { label: 'Paid', value: (o) => o.paid, type: 'money', total: true },
  ], rows, { subtitle: [F.status !== 'all' && `Status: ${cap(F.status)}`, F.type !== 'all' && `Type: ${cap(F.type.replace('_', ' '))}`, F.date && `Date: ${F.date}`, F.q && `Search: "${F.q}"`].filter(Boolean).join(', ') });
  await load();
  if (params[0]) openOrder(Number(params[0]), load);
  let t; live((type) => { if (type === 'order' || type === 'kitchen') { clearTimeout(t); t = setTimeout(load, 800); } });
}

export async function openOrder(id, reload) {
  let o;
  try { o = await api(`orders/${id}`); } catch (e) { return fail(e); }
  const kb = { new: 'blue', preparing: 'amber', ready: 'green', served: '', void: 'red' };
  const m = modal({
    title: `Order #${o.number} ${statusBadge(o.status)}`, size: 'wide', foot: null,
    body: `<div class="grid g2" style="gap:22px"><div>
        <div class="grid g2" style="gap:10px;margin-bottom:14px">
          <div class="card" style="padding:12px"><div class="tiny faint">Type</div><b>${TYPE[o.type]}${o.source === 'qr' ? ' · QR' : ''}</b></div>
          <div class="card" style="padding:12px"><div class="tiny faint">${o.table_name ? 'Table' : 'Guest'}</div><b>${esc(o.table_name || o.cust_name || o.customer_name || '—')}</b></div>
          <div class="card" style="padding:12px"><div class="tiny faint">Created</div><b>${fmtDateTime(o.created_at)}</b></div>
          <div class="card" style="padding:12px"><div class="tiny faint">Staff</div><b>${esc(o.user_name || (o.source === 'qr' ? 'Guest (QR)' : '—'))}</b></div>
        </div>
        ${o.customer_phone ? `<div class="small muted">Phone: ${esc(o.customer_phone)}</div>` : ''}${o.address ? `<div class="small muted">Deliver to: ${esc(o.address)}</div>` : ''}
        ${o.notes ? `<div class="badge amber" style="margin:8px 0">Note: ${esc(o.notes)}</div>` : ''}${o.cancel_reason ? `<div class="badge red">Cancelled: ${esc(o.cancel_reason)}</div>` : ''}
        <h3 style="margin:14px 0 6px">Items</h3>
        ${o.items.map((i) => `<div class="list-item"><b>${i.qty}×</b><div class="grow" style="${i.status === 'void' ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(i.name)}${i.modifiers.length ? `<div class="tiny muted">${i.modifiers.map((x) => esc(x.name)).join(', ')}</div>` : ''}${i.notes ? `<div class="tiny" style="color:var(--red)">${esc(i.notes)}</div>` : ''}</div><span class="badge ${kb[i.status]}">${cap(i.status)}</span><b class="num">${money(i.price * i.qty)}</b></div>`).join('')}
        <div class="row wrap" style="margin-top:16px;gap:8px">
          ${o.status === 'open' && can('pos') ? `<button class="btn" data-a="edit">${icon('edit')} Open in POS</button><button class="btn primary" data-a="pay">${icon('wallet')} Take payment</button>` : ''}
          ${o.status === 'open' && can('void') ? `<button class="btn danger" data-a="cancel">${icon('x')} Cancel order</button>` : ''}
          ${o.status === 'completed' && can('void') ? `<button class="btn danger" data-a="refund">${icon('refresh')} Refund</button>` : ''}
          <button class="btn" data-a="print">${icon('printer')} ${o.status === 'open' ? 'Print bill' : 'Print receipt'}</button>
        </div>
      </div><div id="rc"></div></div>`,
  });
  const { receiptHTML } = await import('../receipt.js');
  m.el.querySelector('#rc').innerHTML = receiptHTML(o, { bill: o.status === 'open' });
  on(m.el, 'click', '[data-a]', async (e, b) => {
    const a = b.dataset.a;
    try {
      if (a === 'edit') { m.close(); navigate(`#/pos/order/${o.id}`); }
      if (a === 'pay') { m.close(); payDialog(o, { onDone: reload }); }
      if (a === 'print') showReceipt(o, { bill: o.status === 'open' });
      if (a === 'cancel') {
        const reason = await confirmBox(`Cancel order #${o.number}? Uncooked items will be returned to stock.`, { title: 'Cancel order', ok: 'Cancel order', input: 'Reason' });
        if (reason === false) return;
        await api(`orders/${o.id}/cancel`, { method: 'POST', body: { reason } }); toast('Order cancelled'); m.close(); reload?.();
      }
      if (a === 'refund') {
        modal({ title: `Refund order #${o.number}`, size: 'narrow',
          body: `<div class="col"><label class="field">Amount (max ${money(o.paid)})<input name="amount" type="number" step="0.01" max="${o.paid}" value="${o.paid}"></label>
            <label class="field">Method<select name="method"><option value="cash">Cash</option><option value="card">Card</option><option value="upi">UPI</option><option value="wallet">Wallet</option></select></label>
            <label class="field">Reason<input name="reason" required></label></div>`,
          foot: '<button type="button" class="btn" data-close>Cancel</button><button class="btn danger solid">Refund</button>',
          onSubmit: async (d) => { await api(`orders/${o.id}/refund`, { method: 'POST', body: d }); toast('Refund recorded', 'success'); m.close(); reload?.(); } });
      }
    } catch (err) { fail(err); }
  });
}
