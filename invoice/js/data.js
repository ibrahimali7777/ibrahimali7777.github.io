/* InvoiceFlow data layer: storage, dates, money, invoice maths, recurring, demo seed. */
(function () {
  const IF = (window.IF = {});
  const KEY = 'invoiceflow.v1';

  /* ---------- ids, dates ---------- */
  IF.uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

  const pad = n => String(n).padStart(2, '0');
  IF.toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  IF.parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  IF.today = () => IF.toISO(new Date());
  IF.addDays = (s, n) => { const d = IF.parse(s); d.setDate(d.getDate() + n); return IF.toISO(d); };
  IF.addMonths = (s, n) => {
    const d = IF.parse(s), day = d.getDate();
    const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    t.setDate(Math.min(day, last));
    return IF.toISO(t);
  };
  IF.diffDays = (a, b) => Math.round((IF.parse(b) - IF.parse(a)) / 864e5); // b - a
  IF.fmtDate = (s, opts) => s ? IF.parse(s).toLocaleDateString(undefined, opts || { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  IF.monthKey = s => s.slice(0, 7);

  /* ---------- money ---------- */
  const fmts = {};
  IF.money = (n, cur) => {
    const k = cur || 'USD';
    if (!fmts[k]) {
      try { fmts[k] = new Intl.NumberFormat(undefined, { style: 'currency', currency: k }); }
      catch { fmts[k] = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }); }
    }
    return fmts[k].format(n || 0);
  };
  IF.compact = (n, cur) => {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(n || 0); }
    catch { return IF.money(n, cur); }
  };
  IF.r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  IF.hours = min => (min / 60).toFixed(min % 60 === 0 ? 0 : 1).replace(/\.0$/, '');
  IF.hm = min => `${Math.floor(min / 60)}:${pad(Math.round(min % 60))}`;

  /* ---------- invoice maths ---------- */
  IF.totals = inv => {
    const sub = IF.r2((inv.items || []).reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0));
    const disc = IF.r2(Math.min(Math.max(Number(inv.discount) || 0, 0), sub));
    const taxable = sub - disc;
    const tax = IF.r2(taxable * (Number(inv.taxRate) || 0) / 100);
    const total = IF.r2(taxable + tax);
    const paid = IF.r2((inv.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0));
    return { sub, disc, tax, total, paid, balance: IF.r2(total - paid) };
  };
  IF.status = inv => {
    if (inv.status === 'void') return 'void';
    if (inv.status === 'draft') return 'draft';
    const t = IF.totals(inv);
    if (t.balance <= 0.004) return 'paid';
    if (inv.dueDate < IF.today()) return 'overdue';
    if (t.paid > 0) return 'partial';
    return 'sent';
  };
  IF.STATUS_LABEL = { draft: 'Draft', sent: 'Unpaid', partial: 'Partial', overdue: 'Overdue', paid: 'Paid', void: 'Void' };
  IF.isOpen = inv => !['draft', 'void'].includes(inv.status) && IF.totals(inv).balance > 0.004;

  IF.formatNumber = (s, n) => `${s.prefix}${String(n).padStart(4, '0')}`;

  /* ---------- recurring ---------- */
  IF.FREQ = {
    weekly: { label: 'Weekly', step: (s, i) => IF.addDays(s, 7 * i) },
    biweekly: { label: 'Every 2 weeks', step: (s, i) => IF.addDays(s, 14 * i) },
    monthly: { label: 'Monthly', step: (s, i) => IF.addMonths(s, i) },
    quarterly: { label: 'Quarterly', step: (s, i) => IF.addMonths(s, 3 * i) },
    yearly: { label: 'Yearly', step: (s, i) => IF.addMonths(s, 12 * i) }
  };
  IF.nextRun = r => IF.FREQ[r.frequency].step(r.startDate, r.generated || 0);
  IF.recurringDone = r => r.endDate && IF.nextRun(r) > r.endDate;

  // Create one invoice from a recurring profile for its next occurrence.
  IF.issueFromRecurring = (S, r, issueDate) => {
    const date = issueDate || IF.nextRun(r);
    const inv = {
      id: IF.uid(),
      number: IF.formatNumber(S.settings, S.settings.nextNumber++),
      clientId: r.clientId,
      issueDate: date,
      dueDate: IF.addDays(date, Number(r.termsDays) || 0),
      items: r.items.map(it => ({ desc: it.desc, qty: it.qty, rate: it.rate })),
      taxRate: r.taxRate, discount: r.discount || 0, notes: r.notes || '',
      template: r.template || S.settings.template, accent: r.accent || S.settings.accent,
      status: r.autoSend ? 'sent' : 'draft', sentAt: r.autoSend ? date : null,
      payments: [], recurringId: r.id, createdAt: date
    };
    S.invoices.push(inv);
    r.generated = (r.generated || 0) + 1;
    r.lastIssued = date;
    return inv;
  };

  // Issue every occurrence that has come due. Returns invoices created.
  IF.runRecurring = S => {
    const created = [], T = IF.today();
    S.recurring.forEach(r => {
      if (!r.active) return;
      let guard = 0;
      while (guard++ < 36 && !IF.recurringDone(r) && IF.nextRun(r) <= T) created.push(IF.issueFromRecurring(S, r));
    });
    return created;
  };

  /* ---------- storage ---------- */
  IF.defaults = () => ({
    business: { name: '', email: '', phone: '', address: '', website: '', taxId: '' },
    payment: '', notes: 'Thank you for your business.',
    currency: 'USD', prefix: 'INV-', nextNumber: 1, termsDays: 14, taxRate: 0,
    template: 'modern', accent: '#15803d'
  });
  IF.empty = () => ({ v: 1, settings: IF.defaults(), clients: [], projects: [], time: [], invoices: [], recurring: [], timer: null });

  IF.load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const S = JSON.parse(raw);
        const base = IF.empty();
        return Object.assign(base, S, { settings: Object.assign(IF.defaults(), S.settings, { business: Object.assign(IF.defaults().business, S.settings && S.settings.business) }) });
      }
    } catch (e) { /* fall through to demo */ }
    return IF.seed();
  };
  IF.save = S => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked: keep in memory */ } };

  /* ---------- demo data (dates relative to today so it never goes stale) ---------- */
  IF.seed = () => {
    let a = 20261130;
    const rnd = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const pick = arr => arr[Math.floor(rnd() * arr.length)];
    const T = IF.today();
    const S = IF.empty();
    Object.assign(S.settings, {
      business: { name: 'Morgan Design Studio', email: 'hello@morgan.example', phone: '+1 555 0142', address: '214 Mercer Street\nBrooklyn, NY 11201', website: 'morgan.example', taxId: '' },
      payment: 'Bank transfer to Morgan Design Studio\nAccount 4401 2290 · Routing 021000021\nPlease include the invoice number as reference.',
      termsDays: 14, taxRate: 0
    });

    const C = (name, contact, email, address, rate) => { const c = { id: IF.uid(), name, contact, email, phone: '', address, rate, createdAt: IF.addDays(T, -330) }; S.clients.push(c); return c; };
    const northwind = C('Northwind Studio', 'Priya Raman', 'priya@northwind.example', '88 Harbor Road\nPortland, OR 97209', 95);
    const brightline = C('Brightline Labs', 'Daniel Okafor', 'daniel@brightline.example', '1200 Market St, Suite 400\nSan Francisco, CA 94102', 110);
    const juniper = C('Juniper & Co', 'Hannah Lee', 'hannah@juniper.example', '41 Elm Avenue\nAustin, TX 78701', 90);
    const atlas = C('Atlas Outdoor', 'Marco Silva', 'marco@atlas.example', '9 Ridge Way\nDenver, CO 80202', 85);
    const fernway = C('Fernway Bakery', 'Ruth Adams', 'ruth@fernway.example', '17 Mill Lane\nBurlington, VT 05401', 75);

    const P = (client, name, rate, budget, status) => { const p = { id: IF.uid(), clientId: client.id, name, rate, budget: budget || 0, status: status || 'active' }; S.projects.push(p); return p; };
    const pWeb = P(northwind, 'Website redesign', 95, 14000);
    const pBrand = P(northwind, 'Brand guidelines', 95, 0);
    const pUI = P(brightline, 'Dashboard product UI', 110, 18000);
    const pDS = P(brightline, 'Design system', 110, 0);
    const pRet = P(juniper, 'Monthly retainer', 90, 0);
    const pCamp = P(atlas, 'Spring campaign', 85, 6000);
    P(fernway, 'Menu & packaging', 75, 0, 'archived');

    // Time entries over the last 24 days
    const tasks = {
      [pWeb.id]: ['Homepage layout', 'Responsive QA', 'Navigation states', 'Client review call', 'Case study pages'],
      [pBrand.id]: ['Logo lockups', 'Colour system', 'Type specimen'],
      [pUI.id]: ['Analytics screens', 'Table filters', 'Onboarding flow', 'Prototype handoff', 'Empty states'],
      [pDS.id]: ['Button & input tokens', 'Component audit', 'Docs site'],
      [pRet.id]: ['Social graphics', 'Newsletter template', 'Ad variations'],
      [pCamp.id]: ['Campaign moodboard', 'Poster drafts', 'Landing page']
    };
    const active = [pWeb, pBrand, pUI, pDS, pRet, pCamp];
    for (let d = 24; d >= 0; d--) {
      const date = IF.addDays(T, -d), wd = IF.parse(date).getDay();
      if (wd === 0 || wd === 6) continue;
      const n = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const p = pick(active);
        S.time.push({ id: IF.uid(), projectId: p.id, desc: pick(tasks[p.id]), date, minutes: 15 * (3 + Math.floor(rnd() * 14)), billable: rnd() > 0.08, invoiceId: null });
      }
    }

    const lines = {
      [northwind.id]: [['Website design, sprint', 40, 95], ['Content migration', 12, 95], ['Brand guideline document', 1, 1800], ['Icon set (24 icons)', 1, 960]],
      [brightline.id]: [['Product design, hourly', 30, 110], ['Usability testing sessions', 6, 110], ['Design system components', 18, 110]],
      [atlas.id]: [['Campaign concept', 1, 1500], ['Print layouts', 14, 85], ['Social media kit', 1, 900]],
      [fernway.id]: [['Menu design', 1, 1200], ['Packaging labels', 10, 75], ['Photo retouching', 8, 75]]
    };
    const mkInv = (client, issueDate, items, extra) => {
      const inv = Object.assign({
        id: IF.uid(), number: '', clientId: client.id, issueDate, dueDate: IF.addDays(issueDate, 14),
        items: items.map(([desc, qty, rate]) => ({ desc, qty, rate })), taxRate: 0, discount: 0,
        notes: S.settings.notes, template: 'modern', accent: S.settings.accent, status: 'sent', sentAt: issueDate,
        payments: [], recurringId: null, createdAt: issueDate
      }, extra || {});
      S.invoices.push(inv);
      return inv;
    };
    const pay = (inv, amount, date, method) => inv.payments.push({ id: IF.uid(), amount: IF.r2(amount), date, method: method || 'Bank transfer', note: '' });

    // Paid history, last 10 months
    const pool = [northwind, brightline, atlas, fernway];
    for (let m = 10; m >= 1; m--) {
      const first = IF.addMonths(T.slice(0, 8) + '01', -m);
      const count = 1 + Math.floor(rnd() * 2) + (m < 6 ? 1 : 0);
      const used = new Set();
      for (let k = 0; k < count; k++) {
        let c = pick(pool); if (used.has(c.id)) c = pool.find(x => !used.has(x.id)); used.add(c.id);
        const src = lines[c.id];
        const items = src.slice(0, 1 + Math.floor(rnd() * 2)).map(([d, q, r]) => [d, q === 1 ? 1 : Math.max(4, Math.round(q * (0.5 + rnd() * 0.7))), r]);
        const issue = IF.addDays(first, 2 + Math.floor(rnd() * 18));
        if (issue > IF.addDays(T, -40)) continue;
        const inv = mkInv(c, issue, items, { template: pick(['modern', 'classic', 'minimal']) });
        pay(inv, IF.totals(inv).total, IF.addDays(issue, 4 + Math.floor(rnd() * 16)), pick(['Bank transfer', 'Bank transfer', 'Card', 'PayPal']));
      }
    }

    // Juniper retainer: monthly on the 1st
    const start = IF.addMonths(T.slice(0, 8) + '01', -10);
    const r = {
      id: IF.uid(), clientId: juniper.id, name: 'Design retainer', items: [{ desc: 'Monthly design retainer (up to 26 hours)', qty: 1, rate: 2400 }],
      taxRate: 0, discount: 0, notes: 'Retainer covers up to 26 hours of design work this month.', frequency: 'monthly', startDate: start,
      endDate: '', termsDays: 7, autoSend: true, active: true, generated: 0, template: 'minimal', accent: '#1d4ed8'
    };
    S.recurring.push(r);
    while (IF.nextRun(r) <= T) {
      const inv = IF.issueFromRecurring(S, r);
      if (inv.issueDate <= IF.addDays(T, -8)) pay(inv, 2400, IF.addDays(inv.issueDate, 3 + Math.floor(rnd() * 4)));
    }

    // Recent, open invoices
    const over = mkInv(atlas, IF.addDays(T, -44), [['Campaign concept', 1, 1500], ['Print layouts', 18, 85]], { dueDate: IF.addDays(T, -14), template: 'classic' });
    const part = mkInv(northwind, IF.addDays(T, -19), [['Website design, sprint 3', 46, 95], ['Brand guideline document', 1, 1800]], { dueDate: IF.addDays(T, 11), dueTerms: 30 });
    pay(part, 2500, IF.addDays(T, -6), 'Bank transfer');
    const lateMid = mkInv(fernway, IF.addDays(T, -36), [['Menu design', 1, 1200], ['Packaging labels', 9, 75]], { dueDate: IF.addDays(T, -6), template: 'classic' });
    pay(lateMid, 600, IF.addDays(T, -20), 'Card');

    // Brightline: bill the older UI hours
    const old = S.time.filter(t => t.projectId === pUI.id && t.billable && t.date <= IF.addDays(T, -12));
    const mins = old.reduce((s, t) => s + t.minutes, 0);
    if (mins) {
      const inv = mkInv(brightline, IF.addDays(T, -5), [[`Dashboard product UI, ${IF.hours(mins)} hrs`, IF.r2(mins / 60), 110]], { dueDate: IF.addDays(T, 25) });
      inv.items[0].timeIds = old.map(t => t.id);
      old.forEach(t => (t.invoiceId = inv.id));
    }
    mkInv(fernway, T, [['Holiday menu refresh', 1, 650], ['Packaging labels', 6, 75]], { status: 'draft', sentAt: null, dueDate: IF.addDays(T, 14) });

    // Number everything in issue order
    S.invoices.sort((x, y) => x.issueDate.localeCompare(y.issueDate) || x.createdAt.localeCompare(y.createdAt));
    S.invoices.forEach((inv, i) => (inv.number = IF.formatNumber(S.settings, i + 1)));
    S.settings.nextNumber = S.invoices.length + 1;
    return S;
  };
})();
