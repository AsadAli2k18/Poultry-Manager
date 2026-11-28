// Run 7: list filters (remembered period, custom dates, bill no. range), rate column, mortality report.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { checks: {} };
const ok = (name, cond, extra) => { out.checks[name] = cond ? 'ok' : 'FAIL' + (extra !== undefined ? ' ' + JSON.stringify(extra) : ''); };
const typeIn = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
const changeTo = (el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
const activeMain = () => document.querySelector('.main:not([hidden])');
const btnIn = (root, txt) => [...root.querySelectorAll('button')].find((x) => x.textContent.trim() === txt);
const billRows = () => [...activeMain().querySelectorAll('.card tbody tr')].filter((tr) => /^#\d+/.test(tr.innerText.trim()));
I18N.setLang('en');
Object.keys(localStorage).filter((k) => k.startsWith('pm.period.')).forEach((k) => localStorage.removeItem(k)); // saved choices live on the PC, not in the data folder

const pw = document.querySelector('.login input[type=password]');
if (pw) { typeIn(pw, '1234'); await wait(150); document.querySelector('.login form, form.login-card').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await wait(300); }

const today = Store.today(); const d10 = Store.addDays(today, -10); const d40 = Store.addDays(today, -40);
const chicken = Store.s.items[0];
Store.saveItem({ ...chicken, opening: 0 });
const vend = Store.saveParty('vendor', { name_en: 'Filter Vendor', name_ur: 'سپلائر', phone: '0300-7', opening: 0 });
Store.saveDoc('vendor', { partyId: vend.id, date: d40, lines: [{ itemId: chicken.id, qty: 500, rate: 300 }], paidNow: 0, payment: { method: 'cash' } });
const cust = Store.saveParty('customer', { name_en: 'Filter Customer', name_ur: 'گاہک', phone: '0300-8', opening: 0 });
const mk = (date, q, rate) => Store.saveDoc('customer', { partyId: cust.id, date, lines: [{ itemId: chicken.id, qty: q, rate }], paidNow: 0, payment: { method: 'cash' } });
const a = mk(d40, 10, 401); const b = mk(d10, 11, 402); const c = mk(today, 12, 403);

// ---- rate column
App.nav('sales'); await wait(300);
ok('rate column header', [...activeMain().querySelectorAll('th')].some((th) => th.innerText.trim() === 'Rate'));
ok('rate shown on the bill row', billRows().some((tr) => /403/.test(tr.innerText)), billRows().map((tr) => tr.innerText));

// ---- remembered period
btnIn(activeMain(), 'All').click(); await wait(200);
ok('All shows every bill', billRows().length === 3, billRows().length);
ok('choice saved', JSON.parse(localStorage.getItem('pm.period.sales') || '{}').period === 'all');
App.nav('home'); await wait(200); App.nav('sales'); await wait(300);
ok('choice remembered after leaving the list', btnIn(activeMain(), 'All').classList.contains('on') && billRows().length === 3);
btnIn(activeMain(), 'Today').click(); await wait(200);
ok('Today shows one bill', billRows().length === 1);
ok('stock receipts list keeps its own choice', JSON.parse(localStorage.getItem('pm.period.receipts') || 'null') === null);

// ---- custom dates
btnIn(activeMain(), 'Custom').click(); await wait(200);
let dates = activeMain().querySelectorAll('.filters input[type=date]');
ok('custom shows from and to', dates.length === 2);
changeTo(dates[0], Store.addDays(today, -15)); await wait(100);
dates = activeMain().querySelectorAll('.filters input[type=date]');
changeTo(dates[1], Store.addDays(today, -5)); await wait(200);
ok('custom range filters bills', billRows().length === 1 && billRows()[0].innerText.includes('#' + b.no), billRows().map((tr) => tr.innerText));
const saved = JSON.parse(localStorage.getItem('pm.period.sales'));
ok('custom dates remembered', saved.period === 'custom' && saved.cFrom === Store.addDays(today, -15) && saved.cTo === Store.addDays(today, -5), saved);

// ---- bill number range
btnIn(activeMain(), 'All').click(); await wait(200);
const nos = activeMain().querySelectorAll('.filters .no-inp');
typeIn(nos[0], String(b.no)); await wait(150);
ok('from bill no.', billRows().length === 2, billRows().length);
typeIn(activeMain().querySelectorAll('.filters .no-inp')[1], String(b.no)); await wait(150);
ok('bill no. range', billRows().length === 1 && billRows()[0].innerText.includes('#' + b.no));
ok('totals follow the filter', /11 kg/.test(activeMain().querySelector('.kpis').innerText), activeMain().querySelector('.kpis').innerText);

// ---- mortality report
const exp0 = Store.summary(d40, today).expTotal;
Store.saveAdjustment({ itemId: chicken.id, date: today, qty: -5, reason: 'Mortality' });
Store.saveAdjustment({ itemId: chicken.id, date: d10, qty: -2, reason: 'Weight loss' });
Store.saveAdjustment({ itemId: chicken.id, date: today, qty: -1, reason: 'Rats got in' });
const L = Store.stockLosses(d40, today);
ok('losses: mortality kg', L.mortalityQty === 5, L.mortalityQty);
ok('losses: all kg', L.lossQty === 8, L.lossQty);
ok('losses: valued at average cost', L.lossValue === 8 * 300, L.lossValue);
ok('losses: free-text reason grouped as Other', L.groups.some((g) => g.group === 'Other' && g.qty === -1));
ok('losses are not expenses', Store.summary(d40, today).expTotal === exp0);

App.nav('reports'); await wait(300);
btnIn(activeMain(), 'Mortality & corrections').click(); await wait(300);
const txt = activeMain().innerText;
ok('report tab shows mortality', /Mortality/.test(txt) && /5 kg/.test(txt), txt.slice(0, 400));
ok('report shows the free-text reason', /Rats got in/.test(txt));
ok('report value of today', /1,800/.test(txt), txt.slice(0, 600)); // daily view: 6 kg × 300
btnIn(activeMain(), 'Summary').click(); await wait(300);
localStorage.removeItem('pm.report.withLoss'); App.nav('home'); await wait(150); App.nav('reports'); await wait(300); btnIn(activeMain(), 'Summary').click(); await wait(300);
ok('losses hidden until ticked', !/Stock losses \(mortality/.test(activeMain().innerText) && !/Loss at cost/.test(activeMain().innerText));
const box = [...activeMain().querySelectorAll('label.check')].find((l) => /Include mortality/.test(l.innerText)).querySelector('input');
box.click(); await wait(300);
ok('summary shows stock losses when ticked', /Stock losses \(mortality/.test(activeMain().innerText) && /Loss at cost/.test(activeMain().innerText));
ok('tick remembered', localStorage.getItem('pm.report.withLoss') === '1');
box.click(); await wait(200); localStorage.removeItem('pm.report.withLoss');

out.failed = Object.entries(out.checks).filter(([, v]) => v !== 'ok').map(([k, v]) => k + ': ' + v);
return out;
