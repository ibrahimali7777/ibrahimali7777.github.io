import { api, esc, icon, on, fail, minutesSince, beep, toast, cap, modal, fmtTime } from '../core.js';
import { live, can } from '../app.js';

// A ticket's lane follows its least-advanced item for this station.
const laneOf = (items) => (items.every((i) => i.status === 'ready') ? 'ready' : items.some((i) => i.status !== 'new') ? 'cooking' : 'new');
const LANES = [
  { id: 'new', title: 'New', hint: 'Waiting to start', action: ['preparing', 'Start cooking', 'fire'] },
  { id: 'cooking', title: 'Cooking', hint: 'On the line', action: ['ready', 'Mark ready', 'check'] },
  { id: 'ready', title: 'Ready', hint: 'Waiting for pickup', action: ['served', 'Picked up', 'check'] },
];
const ITEM_STATE = { new: 'Waiting', preparing: 'Cooking', ready: 'Ready' };
const ageLabel = (m) => (m < 1 ? 'Just in' : `${m} min`);

export default async function kitchen(el) {
  let station = 'all', data = { orders: [], stats: {} }, sound = true, lastIds = null;
  el.innerHTML = `<div class="page-h"><h1>Kitchen display</h1>
    <div class="row wrap"><div class="seg" id="st">${['all', 'kitchen', 'bar', 'dessert'].map((s) => `<button data-s="${s}" class="${s === 'all' ? 'on' : ''}">${s === 'all' ? 'All stations' : cap(s)}</button>`).join('')}</div>
    <button class="btn" id="snd">${icon('bell')} Sound on</button>${can('menu') || can('kitchen') ? `<button class="btn" id="k86">${icon('x')} Unavailable items</button>` : ''}<button class="btn icon" id="fs" title="Full screen" aria-label="Full screen">${icon('external')}</button></div></div>
    <div class="kds-board" id="board"></div>`;
  const $ = (s) => el.querySelector(s);

  async function load() {
    data = await api('kitchen');
    const ids = new Set(data.orders.map((o) => o.id + ':' + o.items.length));
    if (lastIds && sound && [...ids].some((x) => !lastIds.has(x))) beep();
    lastIds = ids;
    paint();
  }
  function paint() {
    const tickets = data.orders
      .map((o) => ({ ...o, items: o.items.filter((i) => station === 'all' || i.station === station) }))
      .filter((o) => o.items.length)
      .map((o) => ({ ...o, lane: laneOf(o.items), age: minutesSince(o.created_at) }));
    const avg = data.stats?.avg_min ? `${Math.round(data.stats.avg_min)} min` : '<em>No tickets finished yet</em>';
    const late = tickets.filter((t) => t.age >= 20 && t.lane !== 'ready').length;
    $('#board').innerHTML = `
      <div class="kds-sum">
        <div><span>Open tickets</span><b>${tickets.length}</b></div>
        <div><span>Late (over 20 min)</span><b class="${late ? 'is-late' : ''}">${late}</b></div>
        <div><span>Average ticket time, last 24 h</span><b>${avg}</b></div>
      </div>
      <div class="kds-lanes">${LANES.map((L) => {
        const list = tickets.filter((t) => t.lane === L.id).sort((a, b) => b.age - a.age);
        return `<section class="lane lane-${L.id}"><header><h2>${L.title}</h2><span class="cnt">${list.length}</span><span class="hint">${L.hint}</span></header>
          <div class="lane-body">${list.map((t) => ticketHTML(t, L)).join('') || `<div class="lane-empty">No tickets</div>`}</div></section>`;
      }).join('')}</div>`;
  }
  function ticketHTML(t, L) {
    const urgency = t.lane === 'ready' ? '' : t.age >= 20 ? 'late' : t.age >= 10 ? 'warn' : '';
    const where = t.table_name ? `Table ${esc(t.table_name)}` : cap(t.type);
    return `<article class="tk ${urgency}">
      <header><div class="tk-id"><b>#${t.number}</b><span>${where}${t.guests > 1 ? `, ${t.guests} guests` : ''}${t.source === 'qr' ? ', QR order' : ''}</span></div>
        <div class="tk-time" title="Ordered at ${fmtTime(t.created_at)}"><b>${ageLabel(t.age)}</b><span>${fmtTime(t.created_at)}</span></div></header>
      ${t.notes ? `<p class="tk-note">${icon('alert')} ${esc(t.notes)}</p>` : ''}
      <ul>${t.items.map((i) => `<li class="it-${i.status}" data-item="${i.id}" data-status="${i.status}" title="Tap to move to the next step">
        <span class="q">${i.qty}</span><span class="n">${esc(i.name)}${i.modifiers.length ? `<small>${i.modifiers.map((m) => esc(m.name)).join(', ')}</small>` : ''}${i.notes ? `<small class="warn">${esc(i.notes)}</small>` : ''}</span>
        <span class="s"><i></i>${ITEM_STATE[i.status]}</span></li>`).join('')}</ul>
      <footer><button class="btn ${L.id === 'ready' ? '' : 'primary'} block" data-order="${t.id}" data-to="${L.action[0]}">${icon(L.action[2])} ${L.action[1]}</button></footer>
    </article>`;
  }

  on(el, 'click', '[data-item]', async (e, it) => {
    const next = { new: 'preparing', preparing: 'ready', ready: 'new' }[it.dataset.status];
    try { await api(`kitchen/items/${it.dataset.item}`, { method: 'POST', body: { status: next } }); await load(); } catch (err) { fail(err); }
  });
  on(el, 'click', '[data-order]', async (e, b) => {
    try { await api(`kitchen/orders/${b.dataset.order}`, { method: 'POST', body: { status: b.dataset.to } }); await load(); } catch (err) { fail(err); }
  });
  on($('#st'), 'click', '[data-s]', (e, b) => { station = b.dataset.s; el.querySelectorAll('#st button').forEach((x) => x.classList.toggle('on', x === b)); paint(); });
  $('#snd').onclick = (e) => { sound = !sound; e.currentTarget.innerHTML = `${icon('bell')} Sound ${sound ? 'on' : 'off'}`; if (sound) beep(); };
  $('#fs').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.());
  $('#k86')?.addEventListener('click', async () => {
    const menu = await api('menu');
    modal({
      title: 'Unavailable items', foot: '<button type="button" class="btn primary" data-close>Done</button>',
      body: `<p class="muted" style="margin-top:0">Untick a dish to hide it from the POS and the guest menu straight away.</p><div class="input-icon" style="margin-bottom:10px">${icon('search')}<input id="f86" placeholder="Find a dish"></div>
        <div>${menu.map((m) => `<label class="check list-item" style="display:flex" data-n="${esc(m.name.toLowerCase())}"><input type="checkbox" data-id="${m.id}" ${m.available ? 'checked' : ''}><span class="grow">${esc(m.name)}</span><span class="small muted">${esc(m.category_name || '')}</span></label>`).join('')}</div>`,
      onOpen: ({ el: m }) => {
        m.querySelector('#f86').oninput = (e) => m.querySelectorAll('[data-n]').forEach((r) => { r.style.display = r.dataset.n.includes(e.target.value.toLowerCase()) ? '' : 'none'; });
        on(m, 'change', '[data-id]', async (e, c) => { try { await api(`menu/${c.dataset.id}/availability`, { method: 'POST', body: { available: c.checked } }); toast(c.checked ? 'Dish is available again' : 'Dish marked unavailable'); } catch (err) { fail(err); } });
      },
    });
  });

  await load();
  let t; live((type) => { if (type === 'order' || type === 'kitchen') { clearTimeout(t); t = setTimeout(load, 300); } });
  const iv = setInterval(paint, 30000); // keep timers current
  const iv2 = setInterval(load, 20000);
  return { destroy: () => { clearInterval(iv); clearInterval(iv2); } };
}
