/* Invoice document templates. Each returns a self-contained, print-ready HTML block. */
(function () {
  const IF = window.IF;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nl = s => esc(s).replace(/\n/g, '<br>');
  const qty = n => { const v = Number(n) || 0; return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, ''); };

  IF.TEMPLATES = { modern: 'Modern', classic: 'Classic', minimal: 'Minimal' };
  IF.ACCENTS = ['#15803d', '#1d4ed8', '#7c3aed', '#be123c', '#c2410c', '#0f766e', '#111827'];

  function parts(inv, client, S) {
    const t = IF.totals(inv), cur = S.settings.currency, st = IF.status(inv), b = S.settings.business;
    const m = n => IF.money(n, cur);
    const items = (inv.items || []).filter(it => it.desc || Number(it.rate));
    const rows = items.map(it => `<tr><td class="d">${nl(it.desc)}</td><td class="n">${qty(it.qty)}</td><td class="n">${m(it.rate)}</td><td class="n">${m((Number(it.qty) || 0) * (Number(it.rate) || 0))}</td></tr>`).join('')
      || '<tr><td class="d muted" colspan="4">No line items yet</td></tr>';
    const totals = `
      <div class="tr"><span>Subtotal</span><span>${m(t.sub)}</span></div>
      ${t.disc ? `<div class="tr"><span>Discount</span><span>−${m(t.disc)}</span></div>` : ''}
      ${Number(inv.taxRate) ? `<div class="tr"><span>Tax (${Number(inv.taxRate)}%)</span><span>${m(t.tax)}</span></div>` : ''}
      <div class="tr total"><span>Total</span><span>${m(t.total)}</span></div>
      ${t.paid ? `<div class="tr"><span>Paid</span><span>−${m(t.paid)}</span></div><div class="tr due"><span>Balance due</span><span>${m(Math.max(t.balance, 0))}</span></div>` : ''}`;
    const from = `<strong>${esc(b.name || 'Your business')}</strong>${b.address ? `<br>${nl(b.address)}` : ''}${b.email ? `<br>${esc(b.email)}` : ''}${b.phone ? `<br>${esc(b.phone)}` : ''}${b.website ? `<br>${esc(b.website)}` : ''}${b.taxId ? `<br>Tax ID ${esc(b.taxId)}` : ''}`;
    const to = client ? `<strong>${esc(client.name)}</strong>${client.contact ? `<br>Attn: ${esc(client.contact)}` : ''}${client.address ? `<br>${nl(client.address)}` : ''}${client.email ? `<br>${esc(client.email)}` : ''}` : '<span class="muted">Choose a client</span>';
    const stamp = st === 'paid' ? '<div class="stamp">Paid</div>' : st === 'void' ? '<div class="stamp void">Void</div>' : '';
    const foot = `${inv.notes ? `<div class="block"><h4>Notes</h4><p>${nl(inv.notes)}</p></div>` : ''}${S.settings.payment ? `<div class="block"><h4>Payment details</h4><p>${nl(S.settings.payment)}</p></div>` : ''}`;
    const initials = (b.name || 'IF').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    return { t, m, rows, totals, from, to, stamp, foot, initials, b, num: esc(inv.number || 'Draft'), issue: IF.fmtDate(inv.issueDate), due: IF.fmtDate(inv.dueDate) };
  }

  const head = '<thead><tr><th class="d">Description</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead>';

  const T = {
    modern: p => `
      <div class="band"><div class="brand"><span class="logo">${esc(p.initials)}</span><span>${esc(p.b.name || 'Your business')}</span></div><div class="title">Invoice<small>${p.num}</small></div></div>
      <div class="body">
        <div class="meta">
          <div><h4>Billed to</h4><p>${p.to}</p></div>
          <div><h4>From</h4><p>${p.from}</p></div>
          <div class="dates"><h4>Issued</h4><p>${p.issue}</p><h4>Due</h4><p>${p.due}</p></div>
        </div>
        <div class="amount-due"><span>Amount due</span><strong>${p.m(Math.max(p.t.balance, 0))}</strong></div>
        <table>${head}<tbody>${p.rows}</tbody></table>
        <div class="totals">${p.totals}</div>
        <div class="foot">${p.foot}</div>
      </div>`,
    classic: p => `
      <div class="body">
        <div class="top"><div class="from">${p.from}</div><div class="title"><h1>INVOICE</h1>
          <table class="kv"><tr><td>Invoice no.</td><td>${p.num}</td></tr><tr><td>Date</td><td>${p.issue}</td></tr><tr><td>Due date</td><td>${p.due}</td></tr></table></div></div>
        <div class="rule"></div>
        <div class="billto"><h4>Bill to</h4><p>${p.to}</p></div>
        <table class="lines">${head}<tbody>${p.rows}</tbody></table>
        <div class="totals">${p.totals}</div>
        <div class="foot">${p.foot}</div>
      </div>`,
    minimal: p => `
      <div class="body">
        <div class="top"><div><div class="name">${esc(p.b.name || 'Your business')}</div><div class="sub">Invoice ${p.num}</div></div><div class="big">${p.m(Math.max(p.t.balance, 0))}<small>due ${p.due}</small></div></div>
        <div class="meta"><div><h4>To</h4><p>${p.to}</p></div><div><h4>From</h4><p>${p.from}</p></div><div><h4>Issued</h4><p>${p.issue}</p></div></div>
        <table>${head}<tbody>${p.rows}</tbody></table>
        <div class="totals">${p.totals}</div>
        <div class="foot">${p.foot}</div>
      </div>`
  };

  IF.renderDoc = (inv, client, S) => {
    const tpl = T[inv.template] ? inv.template : 'modern';
    const p = parts(inv, client, S);
    return `<article class="doc doc-${tpl}" style="--ac:${esc(inv.accent || S.settings.accent)}">${p.stamp}${T[tpl](p)}</article>`;
  };
})();
