import { api, esc, icon, fmtDateTime, hbars } from '../core.js';
import { state } from '../app.js';

const stars = (n) => `<span class="stars">${'★'.repeat(n || 0)}<span class="faint">${'★'.repeat(5 - (n || 0))}</span></span>`;

export default async function feedback(el) {
  const list = await api('feedback');
  const avg = (k) => { const v = list.filter((f) => f[k]); return v.length ? (v.reduce((s, f) => s + f[k], 0) / v.length).toFixed(2) : '—'; };
  const dist = [5, 4, 3, 2, 1].map((n) => ({ label: `${n} ★`, value: list.filter((f) => f.rating === n).length }));
  const promoters = list.filter((f) => f.rating === 5).length, detractors = list.filter((f) => f.rating <= 3).length;
  const nps = list.length ? Math.round(((promoters - detractors) / list.length) * 100) : 0;
  el.innerHTML = `<div class="page-h"><div><h1>Guest Feedback</h1><p>Ratings collected from the QR menu after each meal.</p></div><a class="btn" href="menu.html?slug=${esc(state.restaurant.slug)}&feedback=1" target="_blank" rel="noopener">${icon('external')} Feedback form</a></div>
    <div class="grid g4" style="margin-bottom:16px">
      <div class="card kpi"><div class="label">Overall rating</div><div class="value">${avg('rating')} <span class="stars" style="font-size:20px">★</span></div><div class="small muted">${list.length} reviews</div></div>
      <div class="card kpi"><div class="label">Food</div><div class="value">${avg('food')}</div></div><div class="card kpi"><div class="label">Service</div><div class="value">${avg('service')}</div></div>
      <div class="card kpi"><div class="label">Net promoter style score</div><div class="value" style="color:var(--${nps >= 30 ? 'green' : nps >= 0 ? 'amber' : 'red'})">${nps > 0 ? '+' : ''}${nps}</div></div></div>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)"><div class="card"><div class="card-h"><h3>Rating distribution</h3></div><div class="card-b">${hbars(dist, { fmt: (v) => String(v) })}</div></div>
    <div class="card"><div class="card-h"><h3>Latest reviews</h3></div><div class="card-b">${list.slice(0, 60).map((f) => `<div class="list-item" style="align-items:flex-start"><div class="grow"><div class="row between">${stars(f.rating)}<span class="tiny faint">${fmtDateTime(f.created_at)}</span></div>
      ${f.comment ? `<div style="margin:4px 0">“${esc(f.comment)}”</div>` : ''}<div class="tiny muted">${esc(f.name || 'Anonymous')}${f.number ? ` · Order #${f.number}` : ''}${f.food ? ` · Food ${f.food}/5` : ''}${f.service ? ` · Service ${f.service}/5` : ''}${f.ambience ? ` · Ambience ${f.ambience}/5` : ''}</div></div></div>`).join('') || '<div class="empty">No feedback yet</div>'}</div></div></div>`;
}
