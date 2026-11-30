import { api, esc, icon, money, on, toast, modal, confirmBox, fmtDate } from '../core.js';

export default async function coupons(el) {
  let list = [];
  el.innerHTML = `<div class="page-h"><div><h1>Promotions</h1><p>Coupon codes for campaigns, apology vouchers and loyalty rewards.</p></div><button class="btn primary" id="add">${icon('plus')} New coupon</button></div><div class="grid g3" id="list"></div>`;
  async function load() {
    list = await api('coupons');
    el.querySelector('#list').innerHTML = list.map((c) => {
      const expired = c.expires_at && new Date(c.expires_at) < new Date();
      const used = c.max_uses ? `${c.uses} / ${c.max_uses}` : `${c.uses}`;
      return `<div class="card" style="overflow:hidden;${!c.active || expired ? 'opacity:.6' : ''}"><div style="padding:18px;background:linear-gradient(135deg,var(--accent-soft),transparent);border-bottom:1px dashed var(--border-2)">
        <div class="row between"><span style="font-family:ui-monospace,monospace;font-size:19px;font-weight:800;letter-spacing:.08em">${esc(c.code)}</span><button class="btn sm ghost icon" data-ed="${c.id}">${icon('edit')}</button></div>
        <div style="font-size:26px;font-weight:800;color:var(--accent-2)">${c.type === 'percent' ? `${c.value}% OFF` : `${money(c.value)} OFF`}</div><div class="small muted">${esc(c.description || '')}</div></div>
        <div class="card-b small"><div class="stat-line"><span class="muted">Minimum order</span><span>${c.min_order ? money(c.min_order) : 'None'}</span></div><div class="stat-line"><span class="muted">Redeemed</span><span>${used}</span></div>
        <div class="stat-line"><span class="muted">Expires</span><span>${c.expires_at ? fmtDate(c.expires_at) : 'Never'}</span></div>
        <div style="margin-top:8px">${expired ? '<span class="badge red">Expired</span>' : c.active ? '<span class="badge green">Active</span>' : '<span class="badge">Paused</span>'}</div></div></div>`;
    }).join('') || '<div class="card empty">No coupons yet</div>';
  }
  function form(c = { type: 'percent', active: 1 }) {
    modal({
      title: c.id ? 'Edit coupon' : 'New coupon',
      body: `<div class="grid g2"><label class="field">Code<input name="code" required value="${esc(c.code || '')}" style="text-transform:uppercase" placeholder="SUMMER20"></label>
        <label class="field">Type<select name="type"><option value="percent" ${c.type === 'percent' ? 'selected' : ''}>Percentage</option><option value="fixed" ${c.type === 'fixed' ? 'selected' : ''}>Fixed amount</option></select></label>
        <label class="field">Value<input name="value" type="number" step="0.01" min="0" required value="${c.value ?? ''}"></label><label class="field">Minimum order<input name="min_order" type="number" step="0.01" min="0" value="${c.min_order ?? 0}"></label>
        <label class="field">Max uses (empty = unlimited)<input name="max_uses" type="number" min="1" value="${c.max_uses ?? ''}"></label><label class="field">Expiry date<input name="expires_at" type="date" value="${esc((c.expires_at || '').slice(0, 10))}"></label>
        <label class="field span2">Description<input name="description" value="${esc(c.description || '')}"></label><label class="check"><input type="checkbox" name="active" ${c.active ? 'checked' : ''}> Active</label></div>`,
      foot: `${c.id ? `<button type="button" class="btn danger" data-del>${icon('trash')}</button><span class="grow"></span>` : ''}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button>`,
      onOpen: ({ el: m, close }) => m.querySelector('[data-del]')?.addEventListener('click', async () => { if (!(await confirmBox('Delete this coupon?', { ok: 'Delete' }))) return; await api(`coupons/${c.id}`, { method: 'DELETE' }); close(); load(); }),
      onSubmit: async (d) => { await api(c.id ? `coupons/${c.id}` : 'coupons', { method: c.id ? 'PUT' : 'POST', body: d }); toast('Coupon saved', 'success'); load(); },
    });
  }
  on(el, 'click', '[data-ed]', (e, b) => form(list.find((c) => c.id === Number(b.dataset.ed))));
  el.querySelector('#add').onclick = () => form();
  await load();
}
