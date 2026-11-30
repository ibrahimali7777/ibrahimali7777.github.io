import { api, esc, icon, money, on, toast, fail, modal, confirmBox, catIcon } from '../core.js';
import { state, live, can } from '../app.js';
import { payDialog, showReceipt } from '../receipt.js';

const TYPES = { dine_in: 'Dine in', takeaway: 'Takeaway', delivery: 'Delivery' };
const METHODS = [['card', 'Card', 'card'], ['cash', 'Cash', 'cash'], ['upi', 'UPI / QR', 'qr']];

/** "$50.50" rendered with a faded currency symbol, like a printed price tag. */
function priceHTML(v) {
  try {
    const parts = new Intl.NumberFormat(undefined, { style: 'currency', currency: state.restaurant.currency }).formatToParts(Number(v) || 0);
    return parts.map((p) => (p.type === 'currency' ? `<i>${esc(p.value)}</i>` : esc(p.value))).join('');
  } catch { return esc(money(v)); }
}

export default async function pos(el, { params }) {
  let [menu, cats, tables] = await Promise.all([api('menu'), api('categories'), api('tables')]);
  const S = { cat: 'all', q: '', type: 'dine_in', table: null, guests: 2, customer: null, cart: [], order: null, custName: '', custPhone: '', address: '', method: 'card' };
  const imgOf = (id) => menu.find((m) => m.id === id)?.image || '';

  async function loadOrder(id) {
    try {
      S.order = await api(`orders/${id}`);
      if (S.order.status !== 'open') { showReceipt(S.order); S.order = null; return; }
      S.type = S.order.type; S.table = S.order.table_id; S.guests = S.order.guests;
      S.customer = S.order.customer_id ? { id: S.order.customer_id, name: S.order.cust_name, points: S.order.cust_points } : null;
    } catch (e) { fail(e); S.order = null; }
  }
  async function selectTable(id) {
    S.table = id ? Number(id) : null; S.order = null;
    const t = tables.find((x) => x.id === S.table);
    if (t?.order_id) await loadOrder(t.order_id);
    paintCart();
  }
  if (params[0] === 'order' && params[1]) await loadOrder(params[1]);
  if (params[0] === 'table' && params[1]) { S.type = 'dine_in'; await selectTable(params[1]); }

  el.innerHTML = `<div class="pos2">
    <section class="pos-left">
      <div class="cat-grid" id="cats"></div>
      <div class="sec-head"><h2 id="sec-title"></h2><div class="input-icon" style="width:280px">${icon('search')}<input id="q" placeholder="Search dishes"></div></div>
      <div class="dish-grid" id="items"></div>
    </section>
    <aside class="invoice" id="cart"></aside>
  </div>
  <button class="pos-jump hidden" id="jump" type="button"></button>`;
  const $ = (s) => el.querySelector(s);
  $('#jump').onclick = () => $('#cart').scrollIntoView({ behavior: 'smooth', block: 'start' });
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => $('#jump').classList.toggle('away', e.isIntersecting), { threshold: 0.15 }).observe($('#cart'));

  // ---------------------------------------------------------------- menu side
  const qtyInCart = (id) => S.cart.filter((l) => l.menu_item_id === id).reduce((s, l) => s + l.qty, 0);
  function paintCats() {
    const all = [{ id: 'all', name: 'All dishes', icon: 'grid', n: menu.length }, { id: 'popular', name: 'Popular', icon: 'star', n: menu.filter((m) => m.popular).length },
      ...cats.map((c) => ({ ...c, icon: catIcon(c), n: menu.filter((m) => m.category_id === c.id).length }))];
    $('#cats').innerHTML = all.map((c) => `<button class="cat-tile ${String(S.cat) === String(c.id) ? 'on' : ''}" data-cat="${c.id}">
      <span class="ci">${icon(c.icon)}</span><span><b>${esc(c.name)}</b><small>${c.n} item${c.n === 1 ? '' : 's'}</small></span></button>`).join('');
    const cur = all.find((c) => String(c.id) === String(S.cat));
    $('#sec-title').textContent = S.q ? `Results for “${S.q}”` : cur.id === 'all' ? 'All dishes' : cur.id === 'popular' ? 'Popular dishes' : `${cur.name} menu`;
  }
  function paintMenu() {
    paintCats();
    const q = S.q.toLowerCase();
    const list = menu.filter((m) => (S.cat === 'all' || (S.cat === 'popular' ? m.popular : String(m.category_id) === String(S.cat))) && (!q || m.name.toLowerCase().includes(q) || (m.description || '').toLowerCase().includes(q)));
    $('#items').innerHTML = list.map((m) => {
      const off = !m.available || m.out_of_stock;
      const n = qtyInCart(m.id);
      return `<article class="dish ${off ? 'off' : ''} ${n ? 'in' : ''}" data-dish="${m.id}">
        <div class="ph">${m.image ? `<img src="${esc(m.image)}" alt="" loading="lazy">` : icon(catIcon(cats.find((c) => c.id === m.category_id)))}</div>
        <div class="info"><h3>${esc(m.name)}${m.veg ? ' <span class="veg" title="Vegetarian"></span>' : ''}${m.spicy ? ` <span title="Spicy">${icon('fire', 'ic-spicy')}</span>` : ''}</h3>
          <p>${off ? `<span class="badge red">${!m.available ? 'Unavailable' : 'Out of stock'}</span>` : esc(m.description || '')}</p></div>
        <div class="foot"><span class="price">${priceHTML(m.price)}</span>
          <div class="stepper ${off ? 'hidden' : ''}"><button data-dec="${m.id}" aria-label="Remove one" ${n ? '' : 'disabled'}>${icon('minus')}</button><span>${n}</span><button class="${n ? 'on' : ''}" data-inc="${m.id}" aria-label="Add one">${icon('plus')}</button></div></div>
      </article>`;
    }).join('') || `<div class="card empty" style="grid-column:1/-1">${icon('search')}<div>No dishes match “${esc(S.q)}”</div></div>`;
  }

  // ---------------------------------------------------------------- invoice side
  const lineTotal = (l) => (l.price + l.mods.reduce((s, m) => s + m.price, 0)) * l.qty;
  function estimate() {
    const r = state.restaurant;
    const sub = (S.order ? S.order.subtotal : 0) + S.cart.reduce((s, l) => s + lineTotal(l), 0);
    const disc = S.order ? S.order.discount : 0;
    const taxable = Math.max(0, sub - disc);
    const tax = taxable * (r.tax_rate / 100);
    const service = S.type === 'dine_in' ? taxable * (r.service_rate / 100) : 0;
    const delivery = S.type === 'delivery' ? Number(r.settings?.delivery_fee || 0) : 0;
    const tip = S.order?.tip || 0;
    const paid = S.order?.paid || 0;
    return { sub, disc, tax, service, delivery, tip, total: taxable + tax + service + delivery + tip, paid };
  }
  function paintCart() {
    const t = estimate();
    const sent = S.order ? S.order.items.filter((i) => i.status !== 'void') : [];
    const kStatus = { new: ['blue', 'Queued'], preparing: ['amber', 'Cooking'], ready: ['green', 'Ready'], served: ['', 'Served'] };
    const tableOpts = tables.map((x) => `<option value="${x.id}" ${S.table === x.id ? 'selected' : ''}>Table ${esc(x.name)}, ${esc(x.area)} (${x.seats})${x.order_id ? ', open check' : x.status === 'reserved' ? ', reserved' : ''}</option>`).join('');
    const row = (img, name, qty, sub, price, extra) => `<div class="inv-line">${img ? `<img src="${esc(img)}" alt="">` : `<span class="ph">${icon('cloche')}</span>`}
      <div class="grow"><b>${esc(name)}</b>${qty || sub ? `<div class="meta">${qty ? `${qty}× ` : ''}${sub ? `<span>${sub}</span>` : ''}</div>` : ''}${extra || ''}</div><span class="price">${priceHTML(price)}</span></div>`;
    $('#cart').innerHTML = `
      <div class="inv-h"><div><h2>${S.order ? `Check #${S.order.number}` : 'Invoice'}</h2><span class="muted small">${S.order ? `Opened by ${esc(S.order.user_name || 'guest QR')}` : 'New order'}</span></div>
        <div class="row" style="gap:4px">${S.order ? `<button class="btn ghost icon" data-act="bill" title="Print bill">${icon('printer')}</button>` : ''}<button class="btn sm" data-act="new">${icon('plus')} New</button></div></div>
      <div class="seg block-seg" id="types">${Object.entries(TYPES).map(([k, v]) => `<button data-type="${k}" class="${S.type === k ? 'on' : ''}">${v}</button>`).join('')}</div>
      <div class="inv-fields">
        ${S.type === 'dine_in' ? `<select id="table"><option value="">Choose a table</option>${tableOpts}</select><input id="guests" type="number" min="1" max="40" value="${S.guests}" title="Guests" aria-label="Guests" style="width:76px">`
          : `<input id="cname" placeholder="Customer name" value="${esc(S.custName)}"><input id="cphone" placeholder="Phone" value="${esc(S.custPhone)}">`}
      </div>
      ${S.type === 'delivery' ? `<input id="addr" placeholder="Delivery address" value="${esc(S.address)}" style="margin-top:8px">` : ''}
      <div style="position:relative;margin-top:8px">${S.customer
        ? `<div class="cust-chip">${icon('star')}<span class="grow"><b>${esc(S.customer.name)}</b> has ${S.customer.points || 0} points</span><button class="btn ghost sm icon" data-act="uncust" title="Remove customer">${icon('x')}</button></div>`
        : `<div class="input-icon">${icon('user')}<input id="cust" placeholder="Add a loyalty customer" autocomplete="off"></div><div class="search-results hidden" id="custres"></div>`}</div>

      <div class="inv-lines">
        ${sent.map((i) => row(imgOf(i.menu_item_id), i.name, i.qty, [i.modifiers.map((m) => esc(m.name)).join(', '), i.notes ? `“${esc(i.notes)}”` : ''].filter(Boolean).join(' · '),
          (i.price + i.modifiers.reduce((s, m) => s + m.price, 0)) * i.qty,
          `<div class="row" style="gap:6px;margin-top:4px"><span class="badge ${kStatus[i.status]?.[0]}">${kStatus[i.status]?.[1] || i.status}</span><button class="link-btn danger" data-void="${i.id}">Void</button></div>`)).join('')}
        ${S.cart.length && sent.length ? '<div class="cart-sec">Not sent yet</div>' : ''}
        ${S.cart.map((l, idx) => row(imgOf(l.menu_item_id), l.name, 0, [l.mods.map((m) => esc(m.name)).join(', '), l.notes ? `“${esc(l.notes)}”` : ''].filter(Boolean).join(' · '), lineTotal(l),
          `<div class="row" style="gap:6px;margin-top:6px"><div class="stepper sm"><button data-ldec="${idx}">${icon('minus')}</button><span>${l.qty}</span><button class="on" data-linc="${idx}">${icon('plus')}</button></div><button class="link-btn" data-note="${idx}">${l.notes ? 'Edit note' : 'Add note'}</button></div>`)).join('')}
        ${!sent.length && !S.cart.length ? `<div class="empty">${icon('bag')}<div>Tap + on a dish to start the order</div></div>` : ''}
      </div>

      <div class="summary">
        <div class="row between" style="margin-bottom:6px"><h3>Payment summary</h3>
          <div class="row" style="gap:2px">
            <button class="link-btn" data-act="discount" ${!S.order ? 'disabled title="Send the order first"' : ''}>Discount</button>
            <button class="link-btn" data-act="coupon" ${!S.order ? 'disabled title="Send the order first"' : ''}>Coupon</button>
            <button class="link-btn" data-act="points" ${!S.order || !S.customer ? 'disabled' : ''}>Points</button>
            ${S.order && S.order.items.length > 1 ? '<button class="link-btn" data-act="split">Split</button>' : ''}
          </div></div>
        <div class="t"><span>Subtotal</span><span>${money(t.sub)}</span></div>
        ${t.disc ? `<div class="t" style="color:var(--green)"><span>Discount${S.order?.coupon_code ? ` (${esc(S.order.coupon_code)})` : ''}</span><span>−${money(t.disc)}</span></div>` : ''}
        <div class="t"><span>Tax (${state.restaurant.tax_rate}%)</span><span>${money(t.tax)}</span></div>
        ${t.service ? `<div class="t"><span>Service (${state.restaurant.service_rate}%)</span><span>${money(t.service)}</span></div>` : ''}
        ${t.delivery ? `<div class="t"><span>Delivery</span><span>${money(t.delivery)}</span></div>` : ''}
        ${t.tip ? `<div class="t"><span>Tip</span><span>${money(t.tip)}</span></div>` : ''}
        ${t.paid ? `<div class="t"><span>Paid so far</span><span>−${money(t.paid)}</span></div>` : ''}
        <div class="t big"><span>Total payment</span><span>${money(t.total - t.paid)}</span></div>
        <div class="pay-methods">${METHODS.map(([k, l, ic]) => `<button data-method="${k}" class="${S.method === k ? 'on' : ''}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>
      </div>
      <div class="inv-actions">
        <button class="btn lg" data-act="send" ${!S.cart.length ? 'disabled' : ''}>${icon('send')} Send</button>
        <button class="btn primary lg grow" data-act="pay" ${!S.cart.length && !S.order ? 'disabled' : ''}>${S.order && !S.cart.length ? 'Take payment' : 'Place order'}</button>
      </div>`;
    // Phones: the invoice sits below the dish list, so show a sticky shortcut to it.
    const n = S.cart.reduce((s, l) => s + l.qty, 0) + (S.order ? S.order.items.filter((i) => i.status !== 'void').length : 0);
    const jump = $('#jump');
    jump.classList.toggle('hidden', !n);
    jump.innerHTML = `<span>${icon('bag')} View order · ${n} item${n === 1 ? '' : 's'}</span><b>${money(t.total)}</b>`;
  }

  paintMenu(); paintCart();
  const repaint = () => { paintMenu(); paintCart(); };

  // ---------------------------------------------------------------- adding items
  function addToCart(m, mods = [], notes = '') {
    const key = m.id + '|' + mods.map((x) => x.name).sort().join(',') + '|' + notes;
    const ex = S.cart.find((l) => l.key === key);
    if (ex) ex.qty++; else S.cart.push({ key, menu_item_id: m.id, name: m.name, price: m.price, qty: 1, mods, notes });
    repaint();
  }
  function pickModifiers(m) {
    modal({
      title: esc(m.name), size: 'narrow',
      body: `${m.image ? `<img src="${esc(m.image)}" alt="" style="width:100%;height:170px;object-fit:cover;border-radius:12px;margin-bottom:12px">` : ''}<p class="muted" style="margin-top:0">${esc(m.description)}</p>
        <div class="col" style="gap:8px">${m.modifiers.map((x, i) => `<label class="check opt"><input type="checkbox" name="m${i}"><span class="grow">${esc(x.name)}</span><span class="muted">${x.price ? '+' + money(x.price) : 'No charge'}</span></label>`).join('')}</div>
        <label class="field" style="margin-top:14px">Note for the kitchen<input name="notes" placeholder="Allergies, how it's cooked, no onions"></label>`,
      foot: `<button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">Add to order</button>`,
      onSubmit: (d) => { addToCart(m, m.modifiers.filter((_, i) => d['m' + i]), d.notes || ''); },
    });
  }
  const dish = (id) => menu.find((x) => x.id === Number(id));
  function tryAdd(m) {
    if (!m || !m.available || m.out_of_stock) return toast(`${m?.name} isn't available right now`, 'error');
    if (m.modifiers.length) pickModifiers(m); else addToCart(m);
  }
  on(el, 'click', '[data-cat]', (e, c) => { S.cat = c.dataset.cat; paintMenu(); });
  on(el, 'click', '[data-inc]', (e, b) => { e.stopPropagation(); tryAdd(dish(b.dataset.inc)); });
  on(el, 'click', '[data-dec]', (e, b) => {
    e.stopPropagation();
    const id = Number(b.dataset.dec);
    for (let i = S.cart.length - 1; i >= 0; i--) if (S.cart[i].menu_item_id === id) { if (--S.cart[i].qty <= 0) S.cart.splice(i, 1); break; }
    repaint();
  });
  on(el, 'click', '.dish', (e, d) => { if (!e.target.closest('.stepper')) tryAdd(dish(d.dataset.dish)); });
  $('#q').addEventListener('input', (e) => { S.q = e.target.value; paintMenu(); });
  const onKey = (e) => { if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) { e.preventDefault(); $('#q').focus(); } };
  document.addEventListener('keydown', onKey);

  // ---------------------------------------------------------------- invoice interactions
  const cart = $('#cart');
  on(cart, 'click', '[data-type]', (e, b) => { if (S.order) return toast('Start a new order to change the order type', 'error'); S.type = b.dataset.type; paintCart(); });
  on(cart, 'click', '[data-method]', (e, b) => { S.method = b.dataset.method; paintCart(); });
  on(cart, 'click', '[data-linc]', (e, b) => { S.cart[b.dataset.linc].qty++; repaint(); });
  on(cart, 'click', '[data-ldec]', (e, b) => { const l = S.cart[b.dataset.ldec]; if (--l.qty <= 0) S.cart.splice(b.dataset.ldec, 1); repaint(); });
  on(cart, 'click', '[data-note]', (e, b) => {
    const l = S.cart[b.dataset.note];
    modal({ title: `Note for ${esc(l.name)}`, size: 'narrow', body: `<input name="n" value="${esc(l.notes)}" placeholder="Extra crispy, nut allergy">`, onSubmit: (d) => { l.notes = d.n; paintCart(); } });
  });
  on(cart, 'click', '[data-void]', async (e, b) => {
    const reason = await confirmBox('Remove this item from the check? Stock goes back if the kitchen hasn’t started it.', { title: 'Void item', ok: 'Void item', input: 'Reason' });
    if (reason === false) return;
    try { S.order = await api(`orders/${S.order.id}/items/${b.dataset.void}/void`, { method: 'POST', body: { reason } }); paintCart(); toast('Item voided'); } catch (err) { fail(err); }
  });
  cart.addEventListener('change', (e) => {
    if (e.target.id === 'table') selectTable(e.target.value);
    if (e.target.id === 'guests') { S.guests = Number(e.target.value) || 1; if (S.order) api(`orders/${S.order.id}`, { method: 'PUT', body: { guests: S.guests } }).catch(fail); }
    if (e.target.id === 'cname') S.custName = e.target.value;
    if (e.target.id === 'cphone') S.custPhone = e.target.value;
    if (e.target.id === 'addr') S.address = e.target.value;
  });
  let custT;
  cart.addEventListener('input', (e) => {
    if (e.target.id !== 'cust') return;
    clearTimeout(custT);
    const q = e.target.value.trim();
    custT = setTimeout(async () => {
      const box = cart.querySelector('#custres');
      if (!q) return box.classList.add('hidden');
      const res = await api(`customers?q=${encodeURIComponent(q)}`);
      box.innerHTML = res.map((c) => `<div data-cust="${c.id}"><b>${esc(c.name)}</b> <span class="small muted">${esc(c.phone || '')}, ${c.points} points</span></div>`).join('') + `<div data-newcust="${esc(q)}">${icon('plus')} Add “${esc(q)}” as a new customer</div>`;
      box.classList.remove('hidden');
      box._res = res;
    }, 220);
  });
  async function attachCustomer(c) {
    S.customer = c;
    if (S.order) S.order = await api(`orders/${S.order.id}`, { method: 'PUT', body: { customer_id: c?.id || null } });
    paintCart();
  }
  on(cart, 'click', '[data-cust]', (e, d) => attachCustomer(cart.querySelector('#custres')._res.find((c) => c.id === Number(d.dataset.cust))).catch(fail));
  on(cart, 'click', '[data-newcust]', (e, d) => {
    const v = d.dataset.newcust; const isPhone = /^[+\d\s()-]{6,}$/.test(v);
    modal({ title: 'New customer', size: 'narrow', body: `<div class="col"><label class="field">Name<input name="name" required value="${isPhone ? '' : esc(v)}"></label><label class="field">Phone<input name="phone" value="${isPhone ? esc(v) : ''}"></label><label class="field">Email<input name="email" type="email"></label></div>`,
      onSubmit: async (dd) => { if (!dd.name) throw new Error('Enter the customer’s name'); const c = await api('customers', { method: 'POST', body: dd }); await attachCustomer(c); toast('Customer added', 'success'); } });
  });

  async function send() {
    if (!S.cart.length) return S.order;
    if (S.type === 'dine_in' && !S.table) { toast('Choose a table for dine-in orders', 'error'); cart.querySelector('#table')?.focus(); return null; }
    const items = S.cart.map((l) => ({ menu_item_id: l.menu_item_id, qty: l.qty, modifiers: l.mods.map((m) => m.name), notes: l.notes }));
    if (S.order) S.order = await api(`orders/${S.order.id}/items`, { method: 'POST', body: { items } });
    else S.order = await api('orders', { method: 'POST', body: { type: S.type, table_id: S.table, guests: S.guests, customer_id: S.customer?.id, customer_name: S.custName, customer_phone: S.custPhone, address: S.address, items } });
    S.cart = [];
    tables = await api('tables');
    toast(`Check #${S.order.number} sent to the kitchen`, 'success');
    repaint();
    return S.order;
  }
  function reset() { S.cart = []; S.order = null; S.table = null; S.customer = null; S.custName = ''; S.custPhone = ''; S.address = ''; history.replaceState(null, '', '#/pos'); repaint(); }

  on(cart, 'click', '[data-act]', async (e, b) => {
    const act = b.dataset.act;
    try {
      if (act === 'new') { if (S.cart.length && !(await confirmBox('Discard the items that haven’t been sent?', { ok: 'Discard' }))) return; reset(); }
      if (act === 'uncust') await attachCustomer(null);
      if (act === 'send') await send();
      if (act === 'bill') showReceipt(S.order, { bill: true });
      if (act === 'pay') {
        const o = await send(); if (!o) return;
        payDialog(o, { method: S.method === 'upi' ? 'upi' : S.method, onDone: async () => { tables = await api('tables'); reset(); } });
      }
      if (act === 'discount') {
        if (!can('discount')) return toast('Ask a manager or cashier to apply a discount', 'error');
        modal({ title: 'Apply a discount', size: 'narrow',
          body: `<div class="seg" style="margin-bottom:12px"><label class="check" style="padding:6px 10px"><input type="radio" name="discount_type" value="percent" ${S.order.discount_type !== 'amount' ? 'checked' : ''}> Percent</label><label class="check" style="padding:6px 10px"><input type="radio" name="discount_type" value="amount" ${S.order.discount_type === 'amount' ? 'checked' : ''}> Amount</label></div>
            <input name="discount_value" type="number" min="0" step="0.01" value="${S.order.discount_value || ''}" placeholder="Value">
            <div class="row wrap" style="gap:6px;margin-top:10px">${[5, 10, 15, 20, 25, 50].map((p) => `<button type="button" class="chip" data-pp="${p}">${p}%</button>`).join('')}</div>`,
          foot: `<button type="button" class="btn danger" data-clear>Remove discount</button><span class="grow"></span><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Apply</button>`,
          onOpen: ({ el: m, close }) => {
            on(m, 'click', '[data-pp]', (ev, c) => { m.querySelector('[value=percent]').checked = true; m.querySelector('[name=discount_value]').value = c.dataset.pp; });
            m.querySelector('[data-clear]').onclick = async () => { S.order = await api(`orders/${S.order.id}`, { method: 'PUT', body: { discount_type: null } }); paintCart(); close(); };
          },
          onSubmit: async (d) => { S.order = await api(`orders/${S.order.id}`, { method: 'PUT', body: { discount_type: d.discount_type, discount_value: d.discount_value } }); paintCart(); toast('Discount applied', 'success'); } });
      }
      if (act === 'coupon') {
        modal({ title: 'Apply a coupon', size: 'narrow', body: `<input name="code" placeholder="WELCOME10" value="${esc(S.order.coupon_code || '')}" style="text-transform:uppercase">`,
          foot: `<button type="button" class="btn danger" data-clear>Remove coupon</button><span class="grow"></span><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Apply</button>`,
          onOpen: ({ el: m, close }) => { m.querySelector('[data-clear]').onclick = async () => { S.order = await api(`orders/${S.order.id}`, { method: 'PUT', body: { coupon_code: null } }); paintCart(); close(); }; },
          onSubmit: async (d) => { S.order = await api(`orders/${S.order.id}`, { method: 'PUT', body: { coupon_code: d.code } }); paintCart(); toast('Coupon applied', 'success'); } });
      }
      if (act === 'points') {
        const pv = Number(state.restaurant.settings?.point_value ?? 0.1);
        modal({ title: 'Redeem loyalty points', size: 'narrow', body: `<p class="muted" style="margin-top:0">${esc(S.customer.name)} has <b>${S.customer.points}</b> points. Each point is worth ${money(pv)}.</p><input name="pts" type="number" min="0" max="${S.customer.points}" value="${S.order.points_redeemed || Math.min(S.customer.points, Math.floor((S.order.subtotal - S.order.discount) / pv))}">`,
          onSubmit: async (d) => { S.order = await api(`orders/${S.order.id}`, { method: 'PUT', body: { points_redeemed: d.pts } }); paintCart(); toast('Points redeemed', 'success'); } });
      }
      if (act === 'split') {
        const items = S.order.items.filter((i) => i.status !== 'void');
        modal({ title: 'Split the bill', body: `<p class="muted" style="margin-top:0">The items you tick move to a separate bill.</p>${items.map((i) => `<label class="check list-item" style="display:flex"><input type="checkbox" name="i${i.id}"> <span class="grow">${i.qty}× ${esc(i.name)}</span><b class="num">${money(i.price * i.qty)}</b></label>`).join('')}`,
          foot: `<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Split into new bill</button>`,
          onSubmit: async (d) => {
            const ids = items.filter((i) => d['i' + i.id]).map((i) => i.id);
            if (!ids.length) throw new Error('Tick at least one item');
            if (ids.length === items.length) throw new Error('Leave at least one item on the original bill');
            const n = await api(`orders/${S.order.id}/split`, { method: 'POST', body: { item_ids: ids } });
            toast(`Created bill #${n.number}`, 'success');
            payDialog(n, { method: S.method, onDone: () => loadOrder(S.order.id).then(paintCart) });
            await loadOrder(S.order.id); paintCart();
          } });
      }
    } catch (err) { fail(err); }
  });

  live(async (type, data) => {
    if (type === 'menu') { menu = await api('menu'); paintMenu(); }
    if ((type === 'kitchen' || type === 'order') && S.order && (data.order_id === S.order.id || data.id === S.order.id)) { await loadOrder(S.order.id); paintCart(); }
    if (type === 'table' || type === 'order') tables = await api('tables');
  });
  return { destroy: () => document.removeEventListener('keydown', onKey) };
}
