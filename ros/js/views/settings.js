import { api, esc, icon, on, fail, toast, fmtDate } from '../core.js';
import { state, can } from '../app.js';
import { qrModal } from './tables.js';

export default async function settings(el) {
  const r = state.restaurant, s = r.settings || {};
  const editable = can('settings');
  const tables = await api('tables');
  const menuUrl = `${location.origin}/ros/menu.html?slug=${r.slug}`, bookUrl = `${location.origin}/ros/menu.html?slug=${r.slug}&book=1`;
  el.innerHTML = `<div class="page-h"><div><h1>Settings</h1><p>Restaurant profile, taxes, loyalty, guest ordering and data.</p></div></div>
  <div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr)">
    <form id="f" class="col" style="gap:16px">
      <div class="card"><div class="card-h"><h3>Restaurant profile</h3></div><div class="card-b grid g2">
        <label class="field">Restaurant name<input name="name" value="${esc(r.name)}"></label><label class="field">Phone<input name="phone" value="${esc(r.phone || '')}"></label>
        <label class="field">Email<input name="email" type="email" value="${esc(r.email || '')}"></label><label class="field">Currency (ISO code)<input name="currency" maxlength="3" value="${esc(r.currency)}" style="text-transform:uppercase"></label>
        <label class="field span2">Address<input name="address" value="${esc(r.address || '')}"></label>
        <label class="field span2">Tagline (shown on guest menu)<input name="s.tagline" value="${esc(s.tagline || '')}" placeholder="Modern French bistro since 2012"></label>
        <label class="field">Opening hours<input name="s.opening_hours" value="${esc(s.opening_hours || '')}" placeholder="Tue–Sun · 12:00–23:00"></label><label class="field">Guest Wi-Fi<input name="s.wifi" value="${esc(s.wifi || '')}"></label>
      </div></div>
      <div class="card"><div class="card-h"><h3>Taxes & charges</h3></div><div class="card-b grid g3">
        <label class="field">Tax rate (%)<input name="tax_rate" type="number" step="0.01" min="0" value="${r.tax_rate}"></label>
        <label class="field">Service charge, dine-in (%)<input name="service_rate" type="number" step="0.01" min="0" value="${r.service_rate}"></label>
        <label class="field">Delivery fee<input name="s.delivery_fee" type="number" step="0.01" min="0" value="${s.delivery_fee ?? 0}"></label></div></div>
      <div class="card"><div class="card-h"><h3>Loyalty program</h3></div><div class="card-b grid g2">
        <label class="field">Points earned per 10 spent<input name="s.loyalty_rate" type="number" step="0.1" min="0" value="${s.loyalty_rate ?? 1}"></label>
        <label class="field">Value of 1 point when redeemed<input name="s.point_value" type="number" step="0.01" min="0" value="${s.point_value ?? 0.1}"></label></div></div>
      <div class="card"><div class="card-h"><h3>Guest experience & receipts</h3></div><div class="card-b col">
        <label class="check"><input type="checkbox" name="s.accept_qr_orders" ${s.accept_qr_orders !== false ? 'checked' : ''}> Accept orders from table QR codes</label>
        <label class="check"><input type="checkbox" name="s.accept_online_reservations" ${s.accept_online_reservations !== false ? 'checked' : ''}> Accept online reservation requests</label>
        <label class="field">Receipt footer<input name="s.receipt_footer" value="${esc(s.receipt_footer || '')}"></label></div></div>
      ${editable ? `<div class="row"><button class="btn primary lg" type="submit">${icon('check')} Save settings</button></div>` : '<p class="muted">Only owners can change settings.</p>'}
    </form>
    <div class="col" style="gap:16px">
      <div class="card card-b"><div class="row between"><h3>Subscription</h3><span class="badge ${r.plan === 'free' ? 'green' : r.plan === 'trial' ? 'amber' : 'accent'}">${esc(r.planLabel)}</span></div>
        <div class="stat-line" style="margin-top:8px"><span class="muted">Status</span><span>${esc(r.status)}</span></div>
        <div class="stat-line"><span class="muted">Renews / expires</span><span>${r.expires_at ? fmtDate(r.expires_at) : 'Never (lifetime)'}</span></div>
        <div class="stat-line"><span class="muted">Restaurant code</span><b>${esc(r.slug)}</b></div>
        <p class="small faint" style="margin-bottom:0">Plan changes are handled by your platform administrator.</p></div>
      <div class="card card-b"><h3>Guest links</h3>
        <div class="small muted" style="margin:8px 0 4px">Digital menu & ordering</div><div class="row"><input readonly value="${esc(menuUrl)}"><button class="btn icon" data-copy="${esc(menuUrl)}">${icon('copy')}</button></div>
        <div class="small muted" style="margin:10px 0 4px">Online reservations</div><div class="row"><input readonly value="${esc(bookUrl)}"><button class="btn icon" data-copy="${esc(bookUrl)}">${icon('copy')}</button></div>
        <div class="qr-card" style="margin-top:14px"><img src="${window.rosQR(menuUrl)}" alt="Menu QR"><div class="small">Main menu QR</div></div></div>
      <div class="card card-b"><h3>Table QR codes</h3><p class="small muted" style="margin-top:4px">Each table gets its own code so orders arrive tagged with the right table.</p>
        <div class="row wrap" style="gap:6px">${tables.map((t) => `<button class="chip" data-qr="${t.id}">${icon('qr')} ${esc(t.name)}</button>`).join('')}</div></div>
      ${editable ? `<div class="card card-b"><h3>Data & backup</h3><p class="small muted" style="margin-top:4px">Download a complete JSON backup of your restaurant data.</p><a class="btn" href="/api/export" download>${icon('download')} Export all data</a></div>` : ''}
    </div>
  </div>`;
  el.querySelectorAll('.chip svg').forEach((x) => { x.style.width = '14px'; });
  on(el, 'click', '[data-copy]', async (e, b) => { e.preventDefault(); try { await navigator.clipboard.writeText(b.dataset.copy); toast('Link copied', 'success'); } catch { toast('Copy failed', 'error'); } });
  on(el, 'click', '[data-qr]', (e, b) => qrModal(tables.find((t) => t.id === Number(b.dataset.qr))));
  el.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = { settings: {} };
    for (const inp of e.target.elements) {
      if (!inp.name) continue;
      const v = inp.type === 'checkbox' ? inp.checked : inp.type === 'number' ? Number(inp.value) : inp.value;
      if (inp.name.startsWith('s.')) body.settings[inp.name.slice(2)] = v; else body[inp.name] = inp.name === 'currency' ? String(v).toUpperCase() : v;
    }
    try { await api('settings', { method: 'PUT', body }); toast('Settings saved', 'success'); setTimeout(() => location.reload(), 600); } catch (err) { fail(err); }
  });
}
