import { api, esc, icon, on, fail, minutesSince, beep, toast, cap } from '../core.js';
import { live, can } from '../app.js';

export default async function kitchen(el) {
  let station = 'all', data = { orders: [], stats: {} }, sound = true, lastIds = null;
  el.innerHTML = `<div class="page-h"><div><h1>Kitchen Display</h1><p>Tap an item to cycle <b>Queued → Cooking → Ready</b>. Tickets turn amber at 10 min and red at 20 min.</p></div>
    <div class="row wrap"><div class="seg" id="st">${['all', 'kitchen', 'bar', 'dessert'].map((s) => `<button data-s="${s}" class="${s === 'all' ? 'on' : ''}">${cap(s)}</button>`).join('')}</div>
    <button class="btn" id="snd">${icon('bell')} Sound on</button>${can('menu') || can('kitchen') ? `<button class="btn" id="k86">${icon('x')} 86 an item</button>` : ''}<button class="btn" id="fs">${icon('external')} Fullscreen</button></div></div>
    <div class="grid g4" id="kstats" style="margin-bottom:16px"></div>
    <div class="kds" id="tickets"></div>`;
  const $ = (s) => el.querySelector(s);

  async function load() {
    data = await api('kitchen');
    const ids = new Set(data.orders.map((o) => o.id + ':' + o.items.length));
    if (lastIds && sound && [...ids].some((x) => !lastIds.has(x))) beep();
    lastIds = ids;
    paint();
  }
  function paint() {
    const items = data.orders.flatMap((o) => o.items);
    const ofStation = (o) => o.items.filter((i) => station === 'all' || i.station === station);
    $('#kstats').innerHTML = `<div class="card kpi"><div class="label">Active tickets</div><div class="value">${data.orders.length}</div></div>
      <div class="card kpi"><div class="label">Queued items</div><div class="value" style="color:var(--blue)">${items.filter((i) => i.status === 'new').length}</div></div>
      <div class="card kpi"><div class="label">Cooking</div><div class="value" style="color:var(--amber)">${items.filter((i) => i.status === 'preparing').length}</div></div>
      <div class="card kpi"><div class="label">Avg ticket time (24h)</div><div class="value">${data.stats?.avg_min ? Math.round(data.stats.avg_min) + ' min' : '—'}</div></div>`;
    const orders = data.orders.filter((o) => ofStation(o).length);
    $('#tickets').innerHTML = orders.length ? orders.map((o) => {
      const mins = minutesSince(o.created_at);
      const its = ofStation(o);
      const allReady = its.every((i) => i.status === 'ready');
      return `<div class="ticket"><div class="ticket-h ${mins >= 20 ? 'late' : mins >= 10 ? 'warn' : ''}">
          <div><div class="no">#${o.number}</div><div class="small" style="opacity:.9">${o.table_name ? `Table ${esc(o.table_name)}` : esc(cap(o.type))}${o.source === 'qr' ? ' · QR' : ''}${o.guests > 1 ? ` · ${o.guests} pax` : ''}</div></div>
          <div class="tm">${icon('clock', '')} ${mins}m</div></div>
        <div class="ticket-b">${o.notes ? `<div class="k-item"><div class="note">📝 ${esc(o.notes)}</div></div>` : ''}
          ${its.map((i) => `<div class="k-item ${i.status}" data-item="${i.id}" data-status="${i.status}"><span class="kq">${i.qty}×</span><div class="grow"><div class="kn"><b>${esc(i.name)}</b></div>
            ${i.modifiers.length ? `<div class="mods">${i.modifiers.map((m) => '+ ' + esc(m.name)).join('<br>')}</div>` : ''}${i.notes ? `<div class="note">⚠ ${esc(i.notes)}</div>` : ''}</div>
            <span class="badge ${{ new: 'blue', preparing: 'amber', ready: 'green' }[i.status]}">${{ new: 'Queued', preparing: 'Cooking', ready: 'Ready' }[i.status]}</span></div>`).join('')}</div>
        <div class="ticket-f">${allReady ? `<button class="btn success block" data-order="${o.id}" data-to="served">${icon('check')} Served / Bump</button>`
          : `<button class="btn block" data-order="${o.id}" data-to="preparing">${icon('fire')} Start all</button><button class="btn success block" data-order="${o.id}" data-to="ready">${icon('check')} All ready</button>`}</div></div>`;
    }).join('') : `<div class="card empty" style="grid-column:1/-1">${icon('chef')}<div style="font-size:15px">No active tickets — the kitchen is all caught up 👨‍🍳</div></div>`;
    el.querySelectorAll('.ticket-h svg').forEach((s) => { s.style.width = '15px'; s.style.verticalAlign = '-2px'; });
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
  $("#k86")?.addEventListener('click', async () => {
    const menu = await api('menu');
    const { modal } = await import('../core.js');
    modal({
      title: '86 items (mark unavailable)', foot: '<button type="button" class="btn primary" data-close>Done</button>',
      body: `<p class="muted" style="margin-top:0">Unavailable items disappear from POS and the guest QR menu instantly.</p><div class="input-icon" style="margin-bottom:10px">${icon('search')}<input id="f86" placeholder="Filter…"></div>
        <div id="l86">${menu.map((m) => `<label class="check list-item" style="display:flex" data-n="${esc(m.name.toLowerCase())}"><input type="checkbox" data-id="${m.id}" ${m.available ? 'checked' : ''}><span class="grow">${esc(m.name)}</span><span class="small muted">${esc(m.category_name || '')}</span></label>`).join('')}</div>`,
      onOpen: ({ el: m }) => {
        m.querySelector('#f86').oninput = (e) => m.querySelectorAll('[data-n]').forEach((r) => { r.style.display = r.dataset.n.includes(e.target.value.toLowerCase()) ? '' : 'none'; });
        on(m, 'change', '[data-id]', async (e, c) => { try { await api(`menu/${c.dataset.id}/availability`, { method: 'POST', body: { available: c.checked } }); toast(c.checked ? 'Back on the menu' : 'Marked as 86’d'); } catch (err) { fail(err); } });
      },
    });
  });

  await load();
  let t; live((type) => { if (type === 'order' || type === 'kitchen') { clearTimeout(t); t = setTimeout(load, 300); } });
  const iv = setInterval(paint, 30000); // refresh timers
  const iv2 = setInterval(load, 20000);
  return { destroy: () => { clearInterval(iv); clearInterval(iv2); } };
}
