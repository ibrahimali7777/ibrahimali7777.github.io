import { api, esc, icon, fmtDateTime } from '../core.js';

export default async function audit(el) {
  const list = await api('audit');
  let q = '';
  el.innerHTML = `<div class="page-h"><div><h1>Activity Log</h1><p>Every sensitive action — voids, refunds, discounts, price changes, logins — recorded for accountability.</p></div>
    <div class="input-icon" style="width:280px">${icon('search')}<input id="q" placeholder="Filter by user, action or detail"></div></div><div class="card tbl-wrap" id="list"></div>`;
  const tone = (a) => (/void|cancel|refund|delete/.test(a) ? 'red' : /discount|price|points/.test(a) ? 'amber' : /login|auth/.test(a) ? 'blue' : /platform/.test(a) ? 'violet' : '');
  const paint = () => {
    const rows = list.filter((r) => !q || [r.user_name, r.action, r.details].some((v) => (v || '').toLowerCase().includes(q)));
    el.querySelector('#list').innerHTML = `<table class="tbl"><thead><tr><th>When</th><th>User</th><th>Action</th><th>Details</th><th>IP</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td class="muted" style="white-space:nowrap">${fmtDateTime(r.created_at)}</td><td><b>${esc(r.user_name || 'System')}</b></td><td><span class="badge ${tone(r.action)}">${esc(r.action)}</span></td><td>${esc(r.details)}</td><td class="tiny faint">${esc(r.ip || '')}</td></tr>`).join('')}</tbody></table>${!rows.length ? '<div class="empty">No activity</div>' : ''}`;
  };
  el.querySelector('#q').oninput = (e) => { q = e.target.value.toLowerCase(); paint(); };
  paint();
}
