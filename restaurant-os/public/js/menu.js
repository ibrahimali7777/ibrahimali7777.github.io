// Guest digital menu: browse, order from table (QR), track order, call waiter, book a table, leave feedback.
import { api, $, on, esc, icon, toast, fail, money, setCurrency, formData, today } from './core.js';

const slug = location.pathname.split('/')[2];
const qs = new URLSearchParams(location.search);
const tableId = qs.get('table');
const KEY = `ros-cart-${slug}-${tableId || 'x'}`;
let data, cart = [], tracking = null;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

async function boot() {
  try { data = await api(`public/${slug}${tableId ? `?table=${encodeURIComponent(tableId)}` : ''}`); }
  catch { $('#root').innerHTML = '<div class="empty" style="margin-top:30vh">Restaurant not found.</div>'; return; }
  const r = data.restaurant;
  setCurrency(r.currency);
  document.title = `${r.name} · Menu`;
  if (r.accent) document.documentElement.style.setProperty('--accent', r.accent);
  cart = store.get(KEY, []).filter((l) => data.items.some((i) => i.id === l.id));
  tracking = store.get(`${KEY}-track`, null);
  render();
  if (qs.get('book')) reserveSheet();
  if (qs.get('feedback')) feedbackSheet();
  if (tracking) pollTrack();
}

const catIcon = () => Object.fromEntries(data.categories.map((c) => [c.id, c.icon]));
function render() {
  const r = data.restaurant, t = data.table, ci = catIcon();
  const cats = data.categories.filter((c) => data.items.some((i) => i.category_id === c.id));
  const popular = data.items.filter((i) => i.popular);
  $('#root').innerHTML = `<div class="g-wrap">
    <header class="g-hero">${t ? `<span class="g-table">Table ${esc(t.name)}</span>` : ''}
      <h1>${esc(r.name)}</h1><p>${esc(r.tagline || 'Welcome! Browse our menu below.')}</p>
      <div class="meta">${r.opening_hours ? `<span>🕒 ${esc(r.opening_hours)}</span>` : ''}${r.address ? `<span>📍 ${esc(r.address)}</span>` : ''}${r.phone ? `<span>📞 ${esc(r.phone)}</span>` : ''}${r.wifi ? `<span>📶 ${esc(r.wifi)}</span>` : ''}</div></header>
    <div class="g-actions">
      ${t ? `<button data-call="assist">${icon('bell')}Call waiter</button><button data-call="bill">${icon('wallet')}Request bill</button>` : `<button data-book>${icon('reservations')}Book a table</button><button data-feedback>${icon('star')}Rate us</button>`}
      ${tracking ? `<button data-track>${icon('clock')}My order</button>` : t ? `<button data-call="water">💧<span>Water</span></button>` : `<button data-theme>${icon('moon')}Theme</button>`}
    </div>
    <nav class="g-cats" id="cats">${popular.length ? '<a href="#c-pop">⭐ Popular</a>' : ''}${cats.map((c) => `<a href="#c-${c.id}">${c.icon} ${esc(c.name)}</a>`).join('')}</nav>
    ${popular.length ? `<section class="g-sec" id="c-pop"><h2>Chef's favourites</h2>${popular.map((i) => itemHTML(i, ci)).join('')}</section>` : ''}
    ${cats.map((c) => `<section class="g-sec" id="c-${c.id}"><h2>${c.icon} ${esc(c.name)}</h2>${data.items.filter((i) => i.category_id === c.id).map((i) => itemHTML(i, ci)).join('')}</section>`).join('')}
    <p class="small faint" style="text-align:center;margin:30px 0">Prices exclude ${r.tax_rate}% tax${r.service_rate ? ` and ${r.service_rate}% service for dine-in` : ''}. Powered by RestaurantOS</p>
  </div><div class="g-bar" id="bar"></div>`;
  paintBar();
}
function itemHTML(i, ci) {
  const inCart = cart.filter((l) => l.id === i.id).reduce((s, l) => s + l.qty, 0);
  const canOrder = data.restaurant.accept_qr_orders;
  return `<div class="g-item"><div class="ph">${i.image ? `<img src="${esc(i.image)}" alt="" loading="lazy">` : ci[i.category_id] || '🍽️'}</div><div class="grow">
    <h3>${esc(i.name)} ${i.veg ? '<span class="veg" title="Vegetarian"></span>' : ''}${i.spicy ? '🌶️' : ''}</h3><p>${esc(i.description || '')}</p>
    <div class="row"><span class="pr">${money(i.price)}</span>${canOrder ? (inCart && !i.modifiers.length ? `<span class="g-qty"><button data-dec="${i.id}">−</button><b>${inCart}</b><button data-add="${i.id}">+</button></span>` : `<button class="g-add" data-add="${i.id}">${inCart ? `${inCart} · ` : ''}Add +</button>`) : ''}</div></div></div>`;
}
const lineTotal = (l) => (l.price + l.mods.reduce((s, m) => s + m.price, 0)) * l.qty;
function paintBar() {
  const n = cart.reduce((s, l) => s + l.qty, 0);
  $('#bar').innerHTML = n ? `<button data-cart><span class="cnt">${n}</span><span>View order</span><span>${money(cart.reduce((s, l) => s + lineTotal(l), 0))}</span></button>` : '';
  store.set(KEY, cart);
}

function sheet(html, onOpen) {
  const s = document.createElement('div');
  s.className = 'g-sheet';
  s.innerHTML = `<div class="panel">${html}</div>`;
  document.body.appendChild(s);
  const close = () => s.remove();
  s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-x]')) close(); });
  onOpen?.(s.querySelector('.panel'), close);
  return close;
}
const sheetHead = (t) => `<div class="row between" style="margin-bottom:12px"><h2 class="display" style="font-size:22px">${t}</h2><button class="btn ghost icon" data-x>${icon('x')}</button></div>`;

function addItem(i) {
  if (i.modifiers.length) {
    sheet(`${sheetHead(esc(i.name))}<p class="muted" style="margin-top:0">${esc(i.description)}</p>
      <div class="col" style="gap:8px">${i.modifiers.map((m, k) => `<label class="check card" style="padding:12px;display:flex;justify-content:space-between"><span class="row"><input type="checkbox" data-m="${k}"> ${esc(m.name)}</span><span class="muted">${m.price ? '+' + money(m.price) : ''}</span></label>`).join('')}</div>
      <label class="field" style="margin-top:12px">Special request<input id="nt" placeholder="Allergies, preferences…"></label>
      <button class="btn primary lg block" style="margin-top:16px" id="ok">Add to order · ${money(i.price)}</button>`, (p, close) => {
      p.querySelector('#ok').onclick = () => {
        const mods = i.modifiers.filter((_, k) => p.querySelector(`[data-m="${k}"]`).checked);
        cart.push({ id: i.id, name: i.name, price: i.price, qty: 1, mods, notes: p.querySelector('#nt').value });
        close(); render(); toast(`${i.name} added`, 'success');
      };
    });
    return;
  }
  const ex = cart.find((l) => l.id === i.id && !l.mods.length && !l.notes);
  if (ex) ex.qty++; else cart.push({ id: i.id, name: i.name, price: i.price, qty: 1, mods: [], notes: '' });
  render();
}

function cartSheet() {
  const r = data.restaurant, t = data.table;
  const paint = (p) => {
    const sub = cart.reduce((s, l) => s + lineTotal(l), 0);
    const tax = sub * (r.tax_rate / 100), svc = t ? sub * (r.service_rate / 100) : 0;
    p.innerHTML = `${sheetHead('Your order')}
      ${cart.map((l, k) => `<div class="list-item"><div class="grow"><b>${esc(l.name)}</b>${l.mods.length ? `<div class="tiny muted">${l.mods.map((m) => esc(m.name)).join(', ')}</div>` : ''}${l.notes ? `<div class="tiny" style="color:var(--red)">${esc(l.notes)}</div>` : ''}</div>
        <span class="g-qty"><button data-cd="${k}">−</button><b>${l.qty}</b><button data-ci="${k}">+</button></span><b class="num" style="width:80px;text-align:right">${money(lineTotal(l))}</b></div>`).join('') || '<div class="empty">Your cart is empty</div>'}
      <div class="totals" style="margin:14px -18px 0;padding:14px 18px"><div class="t"><span>Subtotal</span><span>${money(sub)}</span></div><div class="t"><span>Tax</span><span>${money(tax)}</span></div>${svc ? `<div class="t"><span>Service</span><span>${money(svc)}</span></div>` : ''}<div class="t big"><span>Estimated total</span><span>${money(sub + tax + svc)}</span></div></div>
      <div class="col" style="margin-top:14px">${!t ? '<div class="badge amber" style="height:auto;padding:8px;white-space:normal">Ordering for pickup — please give your name & phone so we can call you.</div>' : ''}
        <div class="grid g2" style="gap:8px"><input id="nm" placeholder="Your name${t ? ' (optional)' : ''}" value="${esc(store.get('ros-guest', {}).name || '')}"><input id="ph" placeholder="Phone${t ? ' (optional)' : ''}" value="${esc(store.get('ros-guest', {}).phone || '')}"></div>
        <input id="no" placeholder="Note for the kitchen (optional)">
        <button class="btn primary lg block" id="place" ${!cart.length ? 'disabled' : ''}>${icon('send')} Place order${t ? ` · Table ${esc(t.name)}` : ''}</button></div>`;
  };
  sheet('', (p, close) => {
    paint(p);
    on(p, 'click', '[data-ci]', (e, b) => { cart[b.dataset.ci].qty++; paint(p); paintBar(); });
    on(p, 'click', '[data-cd]', (e, b) => { const l = cart[b.dataset.cd]; if (--l.qty <= 0) cart.splice(b.dataset.cd, 1); paint(p); render(); });
    on(p, 'click', '#place', async (e, b) => {
      const name = p.querySelector('#nm').value.trim(), phone = p.querySelector('#ph').value.trim();
      if (!t && (!name || !phone)) return toast('Please enter your name and phone', 'error');
      b.disabled = true;
      try {
        store.set('ros-guest', { name, phone });
        const res = await api(`public/${slug}/order`, { method: 'POST', body: { table_id: t?.id, name, phone, notes: p.querySelector('#no').value, items: cart.map((l) => ({ menu_item_id: l.id, qty: l.qty, modifiers: l.mods.map((m) => m.name), notes: l.notes })) } });
        cart = []; tracking = res.track; store.set(`${KEY}-track`, tracking);
        close(); render(); toast(`Order #${res.number} sent to the kitchen!`, 'success'); trackSheet(); pollTrack();
      } catch (err) { fail(err); b.disabled = false; }
    });
  });
}

let trackTimer, trackPanel;
async function pollTrack() {
  clearTimeout(trackTimer);
  if (!tracking) return;
  try {
    const o = await api(`public/${slug}/track/${tracking}`);
    if (trackPanel) paintTrack(trackPanel, o);
    if (o.status === 'open') trackTimer = setTimeout(pollTrack, 8000);
    else if (o.status === 'completed' && !store.get(`${KEY}-rated`, false)) { store.set(`${KEY}-rated`, true); setTimeout(feedbackSheet, 800); }
  } catch { tracking = null; store.set(`${KEY}-track`, null); }
}
function paintTrack(p, o) {
  const st = o.items.every((i) => ['ready', 'served'].includes(i.status)) ? (o.items.every((i) => i.status === 'served') || o.status !== 'open' ? 3 : 2) : o.items.some((i) => i.status !== 'new') ? 1 : 0;
  const lbl = { new: 'Received', preparing: 'Cooking', ready: 'Ready', served: 'Served' };
  p.innerHTML = `${sheetHead(`Order #${o.number}`)}
    <div class="g-steps">${['Received', 'Cooking', 'Ready', o.status === 'completed' ? 'Paid' : 'Served'].map((s, k) => `<div class="${k <= st ? 'on' : ''}"><i>${k < st ? '✓' : k + 1}</i>${s}</div>`).join('')}</div>
    ${o.items.map((i) => `<div class="list-item"><b>${i.qty}×</b><span class="grow">${esc(i.name)}</span><span class="badge ${{ new: 'blue', preparing: 'amber', ready: 'green', served: '' }[i.status]}">${lbl[i.status]}</span></div>`).join('')}
    <div class="totals" style="margin:14px -18px 0;padding:14px 18px"><div class="t big"><span>Total</span><span>${money(o.total)}</span></div></div>
    <p class="small muted" style="text-align:center">${o.status === 'completed' ? 'Thank you! Your bill has been settled. 💛' : 'This page updates automatically.'}</p>
    ${data.table && o.status === 'open' ? `<button class="btn block" data-call="bill">${icon('wallet')} Request the bill</button>` : ''}`;
}
async function trackSheet() {
  sheet('<div class="spin"></div>', (p) => { trackPanel = p; });
  const obs = new MutationObserver(() => { if (!document.body.contains(trackPanel)) { trackPanel = null; obs.disconnect(); } });
  obs.observe(document.body, { childList: true });
  pollTrack();
}

function reserveSheet() {
  if (!data.restaurant.accept_online_reservations) return toast('Online booking is not available — please call us', 'error');
  const g = store.get('ros-guest', {});
  sheet(`${sheetHead('Book a table')}<form id="rf" class="col">
    <div class="grid g2" style="gap:10px"><label class="field">Date<input type="date" name="date" required min="${today()}" value="${today()}"></label><label class="field">Time<input type="time" name="time" required value="19:30"></label>
    <label class="field">Guests<select name="party_size">${Array.from({ length: 12 }, (_, k) => `<option ${k === 1 ? 'selected' : ''}>${k + 1}</option>`).join('')}</select></label><label class="field">Name<input name="name" required value="${esc(g.name || '')}"></label>
    <label class="field">Phone<input name="phone" required value="${esc(g.phone || '')}"></label><label class="field">Email<input type="email" name="email"></label></div>
    <label class="field">Special requests<textarea name="notes" placeholder="Occasion, allergies, seating preference…"></textarea></label>
    <button class="btn primary lg block">${icon('reservations')} Request booking</button></form>`, (p, close) => {
    p.querySelector('#rf').onsubmit = async (e) => {
      e.preventDefault();
      try { await api(`public/${slug}/reserve`, { method: 'POST', body: formData(e.target) }); close(); sheet(`${sheetHead('Request sent ✨')}<p class="muted">Thank you! We've received your booking request and will confirm shortly.</p><button class="btn primary block" data-x>Done</button>`); }
      catch (err) { fail(err); }
    };
  });
}

function feedbackSheet() {
  const vals = { rating: 0, food: 0, service: 0, ambience: 0 };
  const row = (k, l) => `<div class="row between" style="margin:10px 0"><span>${l}</span><div class="rate" data-k="${k}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-v="${n}">★</button>`).join('')}</div></div>`;
  sheet(`${sheetHead('How was everything?')}${row('rating', '<b>Overall</b>')}${row('food', 'Food')}${row('service', 'Service')}${row('ambience', 'Ambience')}
    <textarea id="cm" placeholder="Tell us more (optional)"></textarea><input id="fn" placeholder="Your name (optional)" style="margin-top:8px">
    <button class="btn primary lg block" style="margin-top:14px" id="send">Send feedback</button>`, (p, close) => {
    on(p, 'click', '[data-v]', (e, b) => {
      const k = b.parentElement.dataset.k; vals[k] = Number(b.dataset.v);
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', Number(x.dataset.v) <= vals[k]));
    });
    p.querySelector('#send').onclick = async () => {
      if (!vals.rating) return toast('Please choose an overall rating', 'error');
      try { await api(`public/${slug}/feedback`, { method: 'POST', body: { ...vals, comment: p.querySelector('#cm').value, name: p.querySelector('#fn').value, track: tracking } }); close(); toast('Thank you for your feedback! 💛', 'success'); }
      catch (err) { fail(err); }
    };
  });
}

document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-add],[data-dec],[data-cart],[data-call],[data-book],[data-feedback],[data-track],[data-theme]');
  if (!t) return;
  if (t.dataset.add) addItem(data.items.find((i) => i.id === Number(t.dataset.add)));
  if (t.dataset.dec) { const id = Number(t.dataset.dec); const k = cart.findIndex((l) => l.id === id && !l.mods.length); if (k >= 0 && --cart[k].qty <= 0) cart.splice(k, 1); render(); }
  if (t.hasAttribute('data-cart')) cartSheet();
  if (t.hasAttribute('data-book')) reserveSheet();
  if (t.hasAttribute('data-feedback')) feedbackSheet();
  if (t.hasAttribute('data-track')) trackSheet();
  if (t.hasAttribute('data-theme')) { const { toggleTheme } = await import('./core.js'); toggleTheme(); }
  if (t.dataset.call) {
    try { await api(`public/${slug}/call`, { method: 'POST', body: { table_id: data.table.id, type: t.dataset.call } }); toast({ bill: 'The bill is on its way!', water: 'Water is on its way 💧', assist: 'A waiter is on the way!' }[t.dataset.call], 'success'); }
    catch (err) { fail(err); }
  }
});
// highlight active category while scrolling
addEventListener('scroll', () => {
  const secs = [...document.querySelectorAll('.g-sec')];
  const cur = secs.filter((s) => s.getBoundingClientRect().top < 120).pop();
  document.querySelectorAll('#cats a').forEach((a) => a.classList.toggle('on', cur && a.getAttribute('href') === `#${cur.id}`));
}, { passive: true });

boot();
