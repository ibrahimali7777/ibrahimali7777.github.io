import { api, esc, icon, money, on, toast, fail, modal, confirmBox, cap } from '../core.js';
import { state, live, can, navigate } from '../app.js';
import { payDialog, showReceipt } from '../receipt.js';

export default async function pos(el, { params }) {
  let [menu, cats, tables] = await Promise.all([api('menu'), api('categories'), api('tables')]);
  const S = {
    cat: 'all', q: '', type: 'dine_in', table: null, guests: 2, customer: null, cart: [], order: null, note: '',
    custName: '', custPhone: '', address: '',
  };
  const catIcon = Object.fromEntries(cats.map((c) => [c.id, c.icon]));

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

  el.innerHTML = `<div class="pos">
    <div class="pos-menu">
      <div class="row"><div class="input-icon grow">${icon('search')}<input id="q" placeholder="Search menu…  (press / to focus)"></div>
        <div class="seg" id="types">${['dine_in', 'takeaway', 'delivery'].map((t) => `<button data-type="${t}">${{ dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' }[t]}</button>`).join('')}</div></div>
      <div class="cats" id="cats"></div>
      <div class="items" id="items"></div>
    </div>
    <div class="card cart" id="cart"></div>
  </div>`;
  const $ = (s) => el.querySelector(s);

  function paintMenu() {
    $('#cats').innerHTML = [{ id: 'all', name: 'All items', icon: '✨' }, { id: 'popular', name: 'Popular', icon: '🔥' }, ...cats]
      .map((c) => `<div class="cat ${String(S.cat) === String(c.id) ? 'on' : ''}" data-cat="${c.id}"><span>${c.icon}</span>${esc(c.name)}</div>`).join('');
    const q = S.q.toLowerCase();
    const list = menu.filter((m) => (S.cat === 'all' || (S.cat === 'popular' ? m.popular : String(m.category_id) === String(S.cat))) && (!q || m.name.toLowerCase().includes(q) || (m.description || '').toLowerCase().includes(q)));
    $('#items').innerHTML = list.map((m) => {
      const off = !m.available || m.out_of_stock;
      return `<div class="item ${off ? 'off' : ''}" data-item="${m.id}" title="${esc(m.description)}">
        <div class="tags">${m.veg ? '<span class="veg" title="Vegetarian"></span>' : ''}${m.spicy ? '<span title="Spicy">🌶️</span>' : ''}${m.popular ? '<span title="Popular">⭐</span>' : ''}</div>
        <div class="em">${catIcon[m.category_id] || '🍽️'}</div>
        <div class="nm">${esc(m.name)}</div>
        <div class="tiny faint">${off ? `<span class="badge red">${!m.available ? 'Unavailable' : 'Out of stock'}</span>` : m.modifiers.length ? `${m.modifiers.length} options` : `~${m.prep_time} min`}</div>
        <div class="pr num">${money(m.price)}</div></div>`;
    }).join('') || '<div class="empty" style="grid-column:1/-1">No items match</div>';
    el.querySelectorAll('#types button').forEach((b) => b.classList.toggle('on', b.dataset.type === S.type));
  }

  const lineTotal = (l) => (l.price + l.mods.reduce((s, m) => s + m.price, 0)) * l.qty;
  function estimate() {
    // live estimate for unsent cart; server is the source of truth after sending
    const r = state.restaurant;
    const sent = S.order ? S.order.subtotal : 0;
    const sub = sent + S.cart.reduce((s, l) => s + lineTotal(l), 0);
    const disc = S.order ? S.order.discount : 0;
    const taxable = Math.max(0, sub - disc);
    const tax = taxable * (r.tax_rate / 100);
    const service = S.type === 'dine_in' ? taxable * (r.service_rate / 100) : 0;
    const delivery = S.type === 'delivery' ? Number(r.settings?.delivery_fee || 0) : 0;
    const tip = S.order?.tip || 0;
    return { sub, disc, tax, service, delivery, tip, total: taxable + tax + service + delivery + tip };
  }

  function paintCart() {
    const t = estimate();
    const tableOpts = tables.map((x) => `<option value="${x.id}" ${S.table === x.id ? 'selected' : ''}>${esc(x.name)} · ${esc(x.area)} (${x.seats})${x.order_id ? ' • open' : x.status === 'reserved' ? ' • reserved' : ''}</option>`).join('');
    const sent = S.order ? S.order.items.filter((i) => i.status !== 'void') : [];
    const kStatus = { new: ['blue', 'Queued'], preparing: ['amber', 'Cooking'], ready: ['green', 'Ready'], served: ['', 'Served'] };
    $('#cart').innerHTML = `
      <div style="padding:16px 16px 10px;border-bottom:1px solid var(--border)">
        <div class="row between"><h3>${S.order ? `Order #${S.order.number}` : 'New order'} <span class="badge accent">${{ dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' }[S.type]}</span></h3>
          <div class="row" style="gap:4px">${S.order ? `<button class="btn sm ghost" data-act="bill" title="Print bill">${icon('printer')}</button>` : ''}<button class="btn sm ghost" data-act="new" title="Start a new order">${icon('plus')} New</button></div></div>
        <div class="grid g2" style="gap:8px;margin-top:10px">
          ${S.type === 'dine_in' ? `<select id="table"><option value="">Select table…</option>${tableOpts}</select>
            <div class="row" style="gap:6px"><span class="small muted">Guests</span><input id="guests" type="number" min="1" max="40" value="${S.guests}" style="width:70px"></div>` : `
            <input id="cname" placeholder="Customer name" value="${esc(S.custName)}"><input id="cphone" placeholder="Phone" value="${esc(S.custPhone)}">`}
        </div>
        ${S.type === 'delivery' ? `<input id="addr" placeholder="Delivery address" value="${esc(S.address)}" style="margin-top:8px">` : ''}
        <div style="position:relative;margin-top:8px">${S.customer
          ? `<div class="row between badge violet" style="height:34px;width:100%;justify-content:space-between;padding:0 10px"><span>${icon('star')} ${esc(S.customer.name)} · ${S.customer.points || 0} pts</span><button class="btn sm ghost" data-act="uncust" style="height:24px">${icon('x')}</button></div>`
          : `<div class="input-icon">${icon('user')}<input id="cust" placeholder="Attach loyalty customer (name / phone)…" autocomplete="off"></div><div class="search-results hidden" id="custres"></div>`}</div>
      </div>
      <div class="cart-lines">
        ${sent.length ? `<div class="tiny faint" style="padding-top:10px;font-weight:600;text-transform:uppercase;letter-spacing:.05em">Sent to kitchen</div>` : ''}
        ${sent.map((i) => `<div class="line sent"><div class="grow"><div><b>${i.qty}×</b> ${esc(i.name)} <span class="badge ${kStatus[i.status]?.[0]}">${kStatus[i.status]?.[1] || i.status}</span></div>
          ${i.modifiers.length ? `<div class="tiny muted">${i.modifiers.map((m) => esc(m.name)).join(', ')}</div>` : ''}${i.notes ? `<div class="tiny" style="color:var(--red)">“${esc(i.notes)}”</div>` : ''}</div>
          <div class="col" style="gap:2px;align-items:flex-end"><b class="num">${money((i.price + i.modifiers.reduce((s, m) => s + m.price, 0)) * i.qty)}</b><button class="btn sm ghost danger" data-void="${i.id}" title="Void item" style="height:22px;padding:0 6px">${icon('x')}</button></div></div>`).join('')}
        ${S.cart.length ? `<div class="tiny faint" style="padding-top:10px;font-weight:600;text-transform:uppercase;letter-spacing:.05em">${S.order ? 'New items' : 'Items'}</div>` : ''}
        ${S.cart.map((l, idx) => `<div class="line"><div class="grow"><div class="nm"><b>${esc(l.name)}</b></div>
          ${l.mods.length ? `<div class="tiny muted">${l.mods.map((m) => esc(m.name) + (m.price ? ` +${money(m.price)}` : '')).join(', ')}</div>` : ''}
          ${l.notes ? `<div class="tiny" style="color:var(--red)">“${esc(l.notes)}”</div>` : ''}
          <div class="row" style="margin-top:6px;gap:8px"><div class="q"><button data-dec="${idx}">−</button><b class="num">${l.qty}</b><button data-inc="${idx}">+</button></div>
          <button class="btn sm ghost" data-note="${idx}" style="height:24px">${icon('edit')} Note</button></div></div>
          <div class="col" style="gap:4px;align-items:flex-end"><b class="num">${money(lineTotal(l))}</b><button class="btn sm ghost" data-rm="${idx}" style="height:22px;padding:0 6px">${icon('trash')}</button></div></div>`).join('')}
        ${!sent.length && !S.cart.length ? `<div class="empty">${icon('bag')}<div>Tap menu items to add them</div></div>` : ''}
      </div>
      <div class="totals">
        <div class="t"><span>Subtotal</span><span class="num">${money(t.sub)}</span></div>
        ${t.disc ? `<div class="t" style="color:var(--green)"><span>Discount${S.order?.coupon_code ? ` · ${esc(S.order.coupon_code)}` : ''}${S.order?.points_redeemed ? ` · ${S.order.points_redeemed} pts` : ''}</span><span class="num">−${money(t.disc)}</span></div>` : ''}
        <div class="t"><span>Tax (${state.restaurant.tax_rate}%)</span><span class="num">${money(t.tax)}</span></div>
        ${t.service ? `<div class="t"><span>Service (${state.restaurant.service_rate}%)</span><span class="num">${money(t.service)}</span></div>` : ''}
        ${t.delivery ? `<div class="t"><span>Delivery fee</span><span class="num">${money(t.delivery)}</span></div>` : ''}
        ${t.tip ? `<div class="t"><span>Tip</span><span class="num">${money(t.tip)}</span></div>` : ''}
        <div class="t big"><span>Total</span><span class="num">${money(t.total)}</span></div>
        <div class="row" style="margin-top:10px;gap:6px">
          <button class="btn sm grow" data-act="discount" ${!S.order ? 'disabled title="Send the order first"' : ''}>${icon('percent')} Discount</button>
          <button class="btn sm grow" data-act="coupon" ${!S.order ? 'disabled' : ''}>${icon('coupons')} Coupon</button>
          <button class="btn sm grow" data-act="points" ${!S.order || !S.customer ? 'disabled' : ''}>${icon('gift')} Points</button>
          ${S.order && S.order.items.length > 1 ? `<button class="btn sm" data-act="split" title="Split bill by items">${icon('split')}</button>` : ''}
        </div>
        <div class="row" style="margin-top:8px">
          <button class="btn lg dark grow" data-act="send" ${!S.cart.length ? 'disabled' : ''}>${icon('send')} Send${S.cart.length ? ` (${S.cart.reduce((s, l) => s + l.qty, 0)})` : ''}</button>
          <button class="btn lg primary grow" data-act="pay" ${!S.cart.length && !S.order ? 'disabled' : ''}>${icon('wallet')} Pay</button>
        </div>
      </div>`;
  }

  paintMenu(); paintCart();

  function addToCart(m, mods = [], notes = '') {
    const key = m.id + '|' + mods.map((x) => x.name).sort().join(',') + '|' + notes;
    const ex = S.cart.find((l) => l.key === key);
    if (ex) ex.qty++; else S.cart.push({ key, menu_item_id: m.id, name: m.name, price: m.price, qty: 1, mods, notes });
    paintCart();
  }
  function pickModifiers(m) {
    modal({
      title: esc(m.name), size: 'narrow',
      body: `<p class="muted" style="margin-top:0">${esc(m.description)}</p><div class="col" style="gap:8px">${m.modifiers.map((x, i) => `<label class="check card" style="padding:10px 12px;justify-content:space-between;display:flex"><span class="row"><input type="checkbox" name="m${i}"> ${esc(x.name)}</span><span class="muted num">${x.price ? '+' + money(x.price) : 'Free'}</span></label>`).join('')}</div>
        <label class="field" style="margin-top:14px">Kitchen note<input name="notes" placeholder="e.g. no onions, allergy…"></label>`,
      foot: `<button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">${icon('plus')} Add · ${money(m.price)}</button>`,
      onSubmit: (d) => { addToCart(m, m.modifiers.filter((_, i) => d['m' + i]), d.notes || ''); },
    });
  }

  on(el, 'click', '[data-cat]', (e, c) => { S.cat = c.dataset.cat; paintMenu(); });
  on(el, 'click', '[data-type]', (e, b) => { if (S.order) return toast('Start a new order to change type', 'error'); S.type = b.dataset.type; paintMenu(); paintCart(); });
  on(el, 'click', '[data-item]', (e, it) => {
    const m = menu.find((x) => x.id === Number(it.dataset.item));
    if (!m || !m.available || m.out_of_stock) return toast(`${m?.name} is not available`, 'error');
    if (m.modifiers.length) pickModifiers(m); else addToCart(m);
  });
  $('#q').addEventListener('input', (e) => { S.q = e.target.value; paintMenu(); });
  const onKey = (e) => { if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') { e.preventDefault(); $('#q').focus(); } };
  document.addEventListener('keydown', onKey);

  const cart = $('#cart');
  on(cart, 'click', '[data-inc]', (e, b) => { S.cart[b.dataset.inc].qty++; paintCart(); });
  on(cart, 'click', '[data-dec]', (e, b) => { const l = S.cart[b.dataset.dec]; if (--l.qty <= 0) S.cart.splice(b.dataset.dec, 1); paintCart(); });
  on(cart, 'click', '[data-rm]', (e, b) => { S.cart.splice(b.dataset.rm, 1); paintCart(); });
  on(cart, 'click', '[data-note]', (e, b) => {
    const l = S.cart[b.dataset.note];
    modal({ title: `Note for ${esc(l.name)}`, size: 'narrow', body: `<input name="n" value="${esc(l.notes)}" placeholder="e.g. extra crispy, allergy: nuts">`, onSubmit: (d) => { l.notes = d.n; paintCart(); } });
  });
  on(cart, 'click', '[data-void]', async (e, b) => {
    const reason = await confirmBox('Remove this item from the order? Stock will be returned if it has not been cooked yet.', { title: 'Void item', ok: 'Void item', input: 'Reason' });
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
      box.innerHTML = res.map((c) => `<div data-cust='${c.id}'><b>${esc(c.name)}</b> <span class="small muted">${esc(c.phone || '')} · ${c.points} pts · ${c.visits} visits</span></div>`).join('') + `<div data-newcust="${esc(q)}">${icon('plus')} Add “${esc(q)}” as new customer</div>`;
      box.querySelectorAll('svg').forEach((s) => { s.style.width = '14px'; });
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
      onSubmit: async (dd) => { if (!dd.name) throw new Error('Name is required'); const c = await api('customers', { method: 'POST', body: dd }); await attachCustomer(c); toast('Customer added', 'success'); } });
  });

  async function send() {
    if (!S.cart.length) return S.order;
    if (S.type === 'dine_in' && !S.table) { toast('Select a table for dine-in orders', 'error'); return null; }
    const items = S.cart.map((l) => ({ menu_item_id: l.menu_item_id, qty: l.qty, modifiers: l.mods.map((m) => m.name), notes: l.notes }));
    if (S.order) S.order = await api(`orders/${S.order.id}/items`, { method: 'POST', body: { items } });
    else S.order = await api('orders', { method: 'POST', body: { type: S.type, table_id: S.table, guests: S.guests, customer_id: S.customer?.id, customer_name: S.custName, customer_phone: S.custPhone, address: S.address, items } });
    S.cart = [];
    tables = await api('tables');
    toast(`Order #${S.order.number} sent to kitchen`, 'success');
    paintCart();
    return S.order;
  }
  function reset() { S.cart = []; S.order = null; S.table = null; S.customer = null; S.custName = ''; S.custPhone = ''; S.address = ''; history.replaceState(null, '', '#/pos'); paintCart(); }

  on(cart, 'click', '[data-act]', async (e, b) => {
    const act = b.dataset.act;
    try {
      if (act === 'new') { if (S.cart.length && !(await confirmBox('Discard unsent items?', { ok: 'Discard' }))) return; reset(); }
      if (act === 'uncust') await attachCustomer(null);
      if (act === 'send') await send();
      if (act === 'bill') showReceipt(S.order, { bill: true });
      if (act === 'pay') {
        const o = await send(); if (!o) return;
        payDialog(o, { onDone: async () => { tables = await api('tables'); reset(); } });
      }
      if (act === 'discount') {
        if (!can('discount')) return toast('Ask a manager or cashier to apply a discount', 'error');
        modal({ title: 'Apply discount', size: 'narrow',
          body: `<div class="seg" style="margin-bottom:12px"><label class="check" style="padding:6px 10px"><input type="radio" name="discount_type" value="percent" ${S.order.discount_type !== 'amount' ? 'checked' : ''}> Percent</label><label class="check" style="padding:6px 10px"><input type="radio" name="discount_type" value="amount" ${S.order.discount_type === 'amount' ? 'checked' : ''}> Amount</label></div>
            <input name="discount_value" type="number" min="0" step="0.01" value="${S.order.discount_value || ''}" placeholder="Value">
            <div class="row wrap" style="gap:6px;margin-top:10px">${[5, 10, 15, 20, 25, 50].map((p) => `<button type="button" class="chip" data-pp="${p}">${p}%</button>`).join('')}</div>`,
          foot: `<button type="button" class="btn danger" data-clear>Remove</button><span class="grow"></span><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Apply</button>`,
          onOpen: ({ el: m, close }) => {
            on(m, 'click', '[data-pp]', (ev, c) => { m.querySelector('[value=percent]').checked = true; m.querySelector('[name=discount_value]').value = c.dataset.pp; });
            m.querySelector('[data-clear]').onclick = async () => { S.order = await api(`orders/${S.order.id}`, { method: 'PUT', body: { discount_type: null } }); paintCart(); close(); };
          },
          onSubmit: async (d) => { S.order = await api(`orders/${S.order.id}`, { method: 'PUT', body: { discount_type: d.discount_type, discount_value: d.discount_value } }); paintCart(); toast('Discount applied', 'success'); } });
      }
      if (act === 'coupon') {
        modal({ title: 'Apply coupon', size: 'narrow', body: `<input name="code" placeholder="e.g. WELCOME10" value="${esc(S.order.coupon_code || '')}" style="text-transform:uppercase">`,
          foot: `<button type="button" class="btn danger" data-clear>Remove</button><span class="grow"></span><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Apply</button>`,
          onOpen: ({ el: m, close }) => { m.querySelector('[data-clear]').onclick = async () => { S.order = await api(`orders/${S.order.id}`, { method: 'PUT', body: { coupon_code: null } }); paintCart(); close(); }; },
          onSubmit: async (d) => { S.order = await api(`orders/${S.order.id}`, { method: 'PUT', body: { coupon_code: d.code } }); paintCart(); toast('Coupon applied', 'success'); } });
      }
      if (act === 'points') {
        const pv = Number(state.restaurant.settings?.point_value ?? 0.1);
        modal({ title: 'Redeem loyalty points', size: 'narrow', body: `<p class="muted" style="margin-top:0">${esc(S.customer.name)} has <b>${S.customer.points}</b> points (1 pt = ${money(pv)}).</p><input name="pts" type="number" min="0" max="${S.customer.points}" value="${S.order.points_redeemed || Math.min(S.customer.points, Math.floor((S.order.subtotal - S.order.discount) / pv))}">`,
          onSubmit: async (d) => { S.order = await api(`orders/${S.order.id}`, { method: 'PUT', body: { points_redeemed: d.pts } }); paintCart(); toast('Points applied', 'success'); } });
      }
      if (act === 'split') {
        const items = S.order.items.filter((i) => i.status !== 'void');
        modal({ title: 'Split bill by items', body: `<p class="muted" style="margin-top:0">Selected items move to a new separate bill.</p>${items.map((i) => `<label class="check list-item" style="display:flex"><input type="checkbox" name="i${i.id}"> <span class="grow">${i.qty}× ${esc(i.name)}</span><b class="num">${money(i.price * i.qty)}</b></label>`).join('')}`,
          foot: `<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${icon('split')} Split</button>`,
          onSubmit: async (d) => {
            const ids = items.filter((i) => d['i' + i.id]).map((i) => i.id);
            if (!ids.length) throw new Error('Select at least one item');
            if (ids.length === items.length) throw new Error('Leave at least one item on the original bill');
            const n = await api(`orders/${S.order.id}/split`, { method: 'POST', body: { item_ids: ids } });
            toast(`Created bill #${n.number}`, 'success');
            payDialog(n, { onDone: () => loadOrder(S.order.id).then(paintCart) });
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
