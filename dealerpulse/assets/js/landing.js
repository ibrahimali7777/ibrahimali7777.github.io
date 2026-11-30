/* DealerPulse landing page */
(function () {
  'use strict';
  const DP = window.DP;
  const $ = (s) => document.querySelector(s);

  // Set this to a form backend (e.g. a Formspree / Google Apps Script URL) to receive pilot requests.
  const FORM_ENDPOINT = '';

  function hydrateIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = DP.icon(el.dataset.icon) + el.innerHTML; });
    (root || document).querySelectorAll('[data-icon-before]').forEach((el) => { el.insertAdjacentHTML('afterbegin', DP.icon(el.dataset.iconBefore)); });
  }
  hydrateIcons();

  // theme
  const themeBtn = $('#themeBtn');
  function paintTheme() { themeBtn.innerHTML = DP.icon(DP.currentTheme() === 'dark' ? 'sun' : 'moon'); }
  themeBtn.addEventListener('click', () => { DP.toggleTheme(); paintTheme(); });
  paintTheme();

  $('#year').textContent = new Date().getFullYear();
  $('#heroDealer').textContent = DP.settings.dealerName + ' Service';
  $('#heroAvatar').textContent = DP.initials(DP.settings.dealerName);

  // live agent in the phone
  DP.mountChat({ log: $('#heroLog'), form: $('#heroForm'), input: $('#heroInput'), channel: 'whatsapp' });

  // ROI calculator
  const cur = $('#rCur');
  Object.keys(DP.CURRENCIES).forEach((c) => { const o = document.createElement('option'); o.value = c; o.textContent = c; cur.appendChild(o); });
  cur.value = DP.settings.currency;
  const GROWTH_USD = 999;
  function roi() {
    const calls = +$('#rCalls').value, miss = +$('#rMiss').value / 100, book = +$('#rBook').value / 100, ro = +$('#rRo').value;
    const s = DP.settings; s.currency = cur.value; // display only, not saved
    const recoveredCalls = calls * miss;
    const bookings = recoveredCalls * book;
    const showRate = 0.82;
    const revenue = bookings * showRate * ro; // ro slider is in USD
    $('#oCalls').textContent = DP.num(calls);
    $('#oMiss').textContent = Math.round(miss * 100) + '%';
    $('#oBook').textContent = Math.round(book * 100) + '%';
    $('#oRo').textContent = DP.money(ro);
    $('#roiBig').textContent = DP.money(revenue);
    $('#roiBookings').textContent = DP.num(bookings);
    $('#roiMultiple').textContent = (revenue / GROWTH_USD).toFixed(1) + '×';
    $('#roiYear').textContent = DP.money(revenue * 12, { compact: true });
    $('#roiCalls').textContent = DP.num(recoveredCalls);
    paintPrices();
  }
  ['#rCalls', '#rMiss', '#rBook', '#rRo'].forEach((id) => $(id).addEventListener('input', roi));
  cur.addEventListener('change', roi);

  // pricing
  const PRICES = { gulf: { starter: 499, growth: 999 }, asia: { starter: 129, growth: 249 } };
  let region = 'gulf';
  function paintPrices() {
    document.querySelectorAll('[data-price]').forEach((el) => { el.textContent = DP.money(PRICES[region][el.dataset.price]); });
  }
  document.querySelectorAll('[data-region]').forEach((b) => b.addEventListener('click', () => {
    region = b.dataset.region;
    document.querySelectorAll('[data-region]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    paintPrices();
  }));
  roi();

  // pilot form
  $('#pilotForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const req = { dealer: $('#pilotDealer').value.trim(), phone: $('#pilotPhone').value.trim(), ts: Date.now() };
    const msg = $('#pilotMsg');
    const list = DP.storage.get('pilotRequests', []); list.push(req); DP.storage.set('pilotRequests', list);
    if (FORM_ENDPOINT) {
      try {
        await fetch(FORM_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(req) });
      } catch (err) { msg.textContent = 'Could not send right now — please try again in a minute.'; return; }
    }
    msg.textContent = '✅ Thanks, ' + req.dealer + '! We\'ll WhatsApp you within one business day to set up your pilot.';
    e.target.reset();
  });
})();
