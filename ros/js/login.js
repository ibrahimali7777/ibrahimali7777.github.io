import { api, $, $$, on, formData, toast, fail, icon, passwordToggles } from './core.js';
passwordToggles();

$('#logo').innerHTML = icon('menu');
const show = (m) => {
  $$('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  ['email', 'pin', 'signup'].forEach((x) => $(`#f-${x}`).classList.toggle('hidden', x !== m));
};
on($('#mode'), 'click', 'button', (e, b) => { e.preventDefault(); show(b.dataset.mode); });
if (location.hash === '#signup') show('signup');
if (location.hash === '#pin') show('pin');

// already signed in? go straight to the app
api('auth/me').then(() => location.replace('app.html')).catch(() => {});

const go = () => { toast('Signed in', 'success'); location.href = 'app.html'; };

$('#f-email').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
  const box = $('#lerr'); box.classList.add('hidden');
  try { await api('auth/login', { method: 'POST', body: formData(e.target) }); go(); }
  catch (err) { box.textContent = err.message === 'Failed to fetch' ? 'Can’t reach the server. Check the PowerShell window is still running npm start.' : err.message; box.classList.remove('hidden'); }
  finally { btn.disabled = false; }
});

const demo = [['Owner', 'owner'], ['Manager', 'manager'], ['Cashier', 'cashier'], ['Server', 'waiter'], ['Chef', 'chef']];
$('#demo-btns').innerHTML = demo.map(([l, r]) => `<button type="button" class="btn sm" data-demo="${r}">${l}</button>`).join('');
on($('#demo-btns'), 'click', '[data-demo]', (e, b) => {
  $('#f-email [name=email]').value = `${b.dataset.demo}@demo.com`;
  $('#f-email [name=password]').value = 'demo1234';
  $('#f-email').requestSubmit();
});

// ---- PIN pad
let pin = '';
const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];
$('#pad').innerHTML = keys.map((k) => `<button type="button" data-k="${k}">${k}</button>`).join('');
const paint = () => { $('#dots').innerHTML = Array.from({ length: Math.max(4, pin.length) }, (_, i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join(''); };
async function submitPin() {
  const code = $('#f-pin [name=code]').value.trim();
  if (!code) { toast('Enter your restaurant code first', 'error'); return; }
  try { localStorage.setItem('ros-code', code); } catch { /* ignore */ }
  try { await api('auth/pin-login', { method: 'POST', body: { code, pin } }); go(); }
  catch (err) { fail(err); pin = ''; paint(); }
}
on($('#pad'), 'click', '[data-k]', (e, b) => {
  const k = b.dataset.k;
  if (k === 'C') pin = ''; else if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k;
  paint();
  if (pin.length === 4) setTimeout(submitPin, 120);
});
document.addEventListener('keydown', (e) => {
  if ($('#f-pin').classList.contains('hidden') || e.target.tagName === 'INPUT') return;
  if (/^\d$/.test(e.key)) $(`#pad [data-k="${e.key}"]`)?.click();
  if (e.key === 'Backspace') $('#pad [data-k="⌫"]').click();
});
try { const c = localStorage.getItem('ros-code'); if (c) $('#f-pin [name=code]').value = c; } catch { /* ignore */ }
$('#f-pin').addEventListener('submit', (e) => { e.preventDefault(); submitPin(); });
paint();

// ---- sign up
const cur = ['USD', 'EUR', 'GBP', 'INR', 'PKR', 'AED', 'SAR', 'QAR', 'CAD', 'AUD', 'SGD', 'JPY', 'ZAR', 'NGN', 'BDT', 'TRY', 'MYR'];
$('#f-signup [name=currency]').innerHTML = cur.map((c) => `<option>${c}</option>`).join('');
$('#f-signup').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
  try { await api('auth/signup', { method: 'POST', body: formData(e.target) }); toast('Your restaurant is ready!', 'success'); location.href = 'app.html#/settings'; }
  catch (err) { fail(err); } finally { btn.disabled = false; }
});
