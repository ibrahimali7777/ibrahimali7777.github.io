import { api, esc, icon, money, on, toast, modal, confirmBox, fmtDate, donut, today, downloadPDF } from '../core.js';

const CATS = ['Supplies', 'Rent', 'Utilities', 'Salaries', 'Marketing', 'Maintenance', 'Equipment', 'Licenses & fees', 'Delivery', 'Other'];

export default async function expenses(el) {
  let list = [];
  el.innerHTML = `<div class="page-h"><div><h1>Expenses</h1><p>Track operating costs — they feed straight into your profit & loss report.</p></div>
    <div class="row"><button class="btn" id="csv">${icon('download')} PDF</button><button class="btn primary" id="add">${icon('plus')} Add expense</button></div></div>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)"><div class="col" style="gap:16px"><div class="card kpi" id="k"></div><div class="card"><div class="card-h"><h3>By category (30 days)</h3></div><div class="card-b" id="d"></div></div></div>
    <div class="card tbl-wrap" id="list"></div></div>`;
  const $ = (s) => el.querySelector(s);
  async function load() {
    list = await api('expenses');
    const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const recent = list.filter((x) => x.date >= since);
    const by = {}; recent.forEach((x) => { by[x.category] = (by[x.category] || 0) + x.amount; });
    $('#k').innerHTML = `<div class="label">Spent in last 30 days</div><div class="value">${money(recent.reduce((s, x) => s + x.amount, 0))}</div><div class="small muted">${recent.length} entries</div>`;
    $('#d').innerHTML = Object.keys(by).length ? donut({ data: Object.entries(by).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value })), fmt: money }) : '<div class="empty small">No expenses</div>';
    $('#list').innerHTML = `<table class="tbl"><thead><tr><th>Date</th><th>Category</th><th>Note</th><th class="r">Amount</th><th></th></tr></thead><tbody>
      ${list.map((x) => `<tr><td>${fmtDate(x.date)}</td><td><span class="badge">${esc(x.category)}</span></td><td class="muted">${esc(x.note || '')}</td><td class="r num"><b>${money(x.amount)}</b></td><td class="r"><button class="btn sm ghost icon" data-ed="${x.id}">${icon('edit')}</button></td></tr>`).join('')}</tbody></table>${!list.length ? '<div class="empty">No expenses recorded</div>' : ''}`;
  }
  function form(x = {}) {
    modal({
      title: x.id ? 'Edit expense' : 'Add expense', size: 'narrow',
      body: `<div class="col"><label class="field">Category<select name="category">${CATS.map((c) => `<option ${x.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="field">Amount<input name="amount" type="number" step="0.01" min="0" required value="${x.amount ?? ''}"></label><label class="field">Date<input name="date" type="date" required value="${x.date || today()}"></label>
        <label class="field">Note<input name="note" value="${esc(x.note || '')}"></label></div>`,
      foot: `${x.id ? `<button type="button" class="btn danger" data-del>${icon('trash')}</button><span class="grow"></span>` : ''}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button>`,
      onOpen: ({ el: m, close }) => m.querySelector('[data-del]')?.addEventListener('click', async () => { if (!(await confirmBox('Delete this expense?', { ok: 'Delete' }))) return; await api(`expenses/${x.id}`, { method: 'DELETE' }); close(); load(); }),
      onSubmit: async (d) => { await api(x.id ? `expenses/${x.id}` : 'expenses', { method: x.id ? 'PUT' : 'POST', body: d }); toast('Expense saved', 'success'); load(); },
    });
  }
  on(el, 'click', '[data-ed]', (e, b) => form(list.find((x) => x.id === Number(b.dataset.ed))));
  $('#add').onclick = () => form();
  $('#csv').onclick = () => downloadPDF(`expenses-${today()}.pdf`, 'Expenses', [
    { label: 'Date', value: (x) => fmtDate(x.date) }, { label: 'Category', value: (x) => x.category }, { label: 'Note', value: (x) => x.note },
    { label: 'Amount', value: (x) => x.amount, type: 'money', total: true },
  ], list);
  await load();
}
