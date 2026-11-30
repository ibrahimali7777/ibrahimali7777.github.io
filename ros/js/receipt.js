// Receipt / bill rendering + printing + payment dialog shared by POS, Orders and Tables.
import { api, esc, money, fmtDateTime, modal, toast, fail, icon, cap, on } from './core.js';
import { state } from './app.js';

export function receiptHTML(o, { bill = false } = {}) {
  const r = state.restaurant;
  const items = o.items.filter((i) => i.status !== 'void');
  return `<div class="receipt print-area">
    <div style="text-align:center"><b style="font-size:15px">${esc(r.name)}</b><br>${esc(r.address || '')}${r.phone ? `<br>${esc(r.phone)}` : ''}</div><hr>
    <div class="rr"><span>${bill ? 'BILL' : 'RECEIPT'} #${o.number}</span><span>${fmtDateTime(o.created_at)}</span></div>
    <div class="rr"><span>${cap(o.type)}${o.table_name ? ` · Table ${esc(o.table_name)}` : ''}</span><span>${o.guests || 1} guest(s)</span></div>
    ${o.user_name ? `<div>Served by: ${esc(o.user_name)}</div>` : ''}${o.cust_name || o.customer_name ? `<div>Guest: ${esc(o.cust_name || o.customer_name)}</div>` : ''}<hr>
    ${items.map((i) => `<div class="rr"><span>${i.qty} × ${esc(i.name)}</span><span>${money((i.price + i.modifiers.reduce((s, m) => s + m.price, 0)) * i.qty)}</span></div>
      ${i.modifiers.map((m) => `<div style="padding-left:14px;font-size:11px">+ ${esc(m.name)}${m.price ? ` (${money(m.price)})` : ''}</div>`).join('')}`).join('')}<hr>
    <div class="rr"><span>Subtotal</span><span>${money(o.subtotal)}</span></div>
    ${o.discount ? `<div class="rr"><span>Discount${o.coupon_code ? ` (${esc(o.coupon_code)})` : ''}</span><span>-${money(o.discount)}</span></div>` : ''}
    <div class="rr"><span>Tax (${r.tax_rate}%)</span><span>${money(o.tax)}</span></div>
    ${o.service ? `<div class="rr"><span>Service (${r.service_rate}%)</span><span>${money(o.service)}</span></div>` : ''}
    ${o.delivery_fee ? `<div class="rr"><span>Delivery</span><span>${money(o.delivery_fee)}</span></div>` : ''}
    ${o.tip ? `<div class="rr"><span>Tip</span><span>${money(o.tip)}</span></div>` : ''}
    <div class="rr" style="font-size:15px;font-weight:700;margin-top:4px"><span>TOTAL</span><span>${money(o.total)}</span></div>
    ${o.payments?.length ? `<hr>${o.payments.map((p) => `<div class="rr"><span>${cap(p.method)}${p.amount < 0 ? ' (refund)' : ''}</span><span>${money(p.amount)}</span></div>`).join('')}` : ''}
    ${o.balance > 0 && !bill ? `<div class="rr"><b>Balance due</b><b>${money(o.balance)}</b></div>` : ''}
    <hr><div style="text-align:center">${esc(r.settings?.receipt_footer || 'Thank you!')}</div>
    ${r.settings?.wifi ? `<div style="text-align:center;font-size:11px">Wi-Fi: ${esc(r.settings.wifi)}</div>` : ''}
  </div>`;
}

export function showReceipt(o, opts = {}) {
  modal({
    title: opts.bill ? `Bill · #${o.number}` : `Receipt · #${o.number}`, size: 'narrow',
    body: receiptHTML(o, opts),
    foot: `<button type="button" class="btn" data-close>Close</button><button type="button" class="btn primary" data-print>${icon('printer')} Print</button>`,
    onOpen: ({ el }) => { el.querySelector('[data-print]').onclick = () => window.print(); },
  });
}

/** Payment dialog with tip, split tender and change calculation. Resolves with final order when fully paid. */
export function payDialog(order, { onDone, method: preset } = {}) {
  let o = order;
  const r = state.restaurant;
  const methods = [['cash', 'Cash', 'cash'], ['card', 'Card', 'card'], ['upi', 'UPI / QR', 'qr'], ['wallet', 'Wallet', 'wallet']];
  let method = ['cash', 'card', 'upi', 'wallet'].includes(preset) ? preset : 'cash';
  const m = modal({
    title: `Payment · Order #${o.number}`, size: 'wide', foot: null,
    body: `<div class="grid g2" style="gap:22px">
      <div>${receiptHTML(o, { bill: true })}</div>
      <div class="col" style="gap:14px">
        <div class="card" style="padding:16px;background:var(--surface-2)"><div class="muted small">Balance due</div><div id="bal" style="font-size:34px;font-weight:800" class="num"></div><div id="paidinfo" class="small muted"></div></div>
        <div><div class="small muted" style="margin-bottom:6px;font-weight:600">Add tip</div><div class="row wrap" style="gap:6px" id="tips">
          ${[0, 10, 15, 18, 20].map((p) => `<button type="button" class="chip" data-tip="${p}">${p ? p + '%' : 'No tip'}</button>`).join('')}<input id="tipc" type="number" min="0" step="0.5" placeholder="Custom" style="width:100px;height:32px"></div></div>
        <div><div class="small muted" style="margin-bottom:6px;font-weight:600">Payment method</div><div class="grid g4" style="gap:8px" id="methods">
          ${methods.map(([k, l, ic]) => `<button type="button" class="btn ${k === method ? 'primary' : ''}" data-m="${k}" style="height:58px;flex-direction:column;gap:3px">${icon(ic)}<span class="small">${l}</span></button>`).join('')}</div></div>
        <label class="field">Amount tendered<input id="amt" type="number" step="0.01" min="0" style="height:48px;font-size:20px;font-weight:700"></label>
        <div class="row wrap" style="gap:6px" id="quick"></div>
        <label class="field" id="refwrap" style="${method === 'cash' ? 'display:none' : ''}">Reference / last 4 digits<input id="ref" maxlength="40"></label>
        <div id="change" class="badge green hidden" style="height:34px;font-size:14px;justify-content:center"></div>
        <div class="row"><button type="button" class="btn" data-close>Close</button><button type="button" class="btn primary lg grow" id="pay">${icon('check')} Take payment</button></div>
        <p class="tiny faint" style="margin:0">Split bill: enter a partial amount, take payment, then repeat with another method.</p>
      </div></div>`,
  });
  const $m = (s) => m.el.querySelector(s);
  function paint() {
    const bal = Math.round((o.total - o.paid) * 100) / 100;
    $m('#bal').textContent = money(bal);
    $m('#paidinfo').textContent = o.paid ? `${money(o.paid)} already paid of ${money(o.total)}` : `Total ${money(o.total)}${o.tip ? ` incl. ${money(o.tip)} tip` : ''}`;
    $m('#amt').value = bal.toFixed(2);
    const rounds = [...new Set([bal, Math.ceil(bal), Math.ceil(bal / 5) * 5, Math.ceil(bal / 10) * 10, Math.ceil(bal / 50) * 50, Math.ceil(bal / 100) * 100])].filter((x) => x >= bal).slice(0, 5);
    $m('#quick').innerHTML = method === 'cash' ? rounds.map((v) => `<button type="button" class="chip" data-q="${v}">${money(v)}</button>`).join('') : `<button type="button" class="chip" data-q="${(bal / 2).toFixed(2)}">Split ½</button><button type="button" class="chip" data-q="${(bal / 3).toFixed(2)}">Split ⅓</button>`;
    m.el.querySelector('.receipt').outerHTML = receiptHTML(o, { bill: true });
  }
  paint();
  on(m.el, 'click', '[data-m]', (e, b) => {
    method = b.dataset.m;
    m.el.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('primary', x === b));
    $m('#refwrap').style.display = method === 'cash' ? 'none' : '';
    paint();
  });
  on(m.el, 'click', '[data-q]', (e, b) => { $m('#amt').value = b.dataset.q; });
  const setTip = async (tip) => {
    try { o = await api(`orders/${o.id}`, { method: 'PUT', body: { tip } }); paint(); } catch (e) { fail(e); }
  };
  on(m.el, 'click', '[data-tip]', (e, b) => {
    m.el.querySelectorAll('[data-tip]').forEach((x) => x.classList.toggle('on', x === b));
    const base = o.subtotal - o.discount;
    setTip(Math.round(base * Number(b.dataset.tip)) / 100);
  });
  $m('#tipc').addEventListener('change', (e) => setTip(Number(e.target.value) || 0));
  $m('#pay').onclick = async () => {
    const amount = Number($m('#amt').value);
    if (!(amount > 0)) return toast('Enter an amount', 'error');
    $m('#pay').disabled = true;
    try {
      const res = await api(`orders/${o.id}/pay`, { method: 'POST', body: { method, amount, ref: $m('#ref').value } });
      o = res.order;
      if (res.change > 0) { $m('#change').textContent = `Change due: ${money(res.change)}`; $m('#change').classList.remove('hidden'); }
      if (o.status === 'completed') {
        toast(`Order #${o.number} paid in full`, 'success');
        if (res.change > 0) await new Promise((r) => setTimeout(r, 1600));
        m.close();
        onDone?.(o);
        showReceipt(o);
      } else { toast(`${money(amount)} received — ${money(o.balance)} remaining`); paint(); }
    } catch (e) { fail(e); } finally { $m('#pay').disabled = false; }
  };
  return m;
}
