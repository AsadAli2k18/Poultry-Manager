// Run 12: the owner's daily tally, exactly as done on paper.
//   bought  15,000 kg @ 372 = 55,80,000   and 10,000 kg @ 370 = 37,00,000   → 25,000 kg, 92,80,000, average 371.20
//   sold    12,000 kg @ 390 = 46,80,000,  10,000 kg @ 393 = 39,30,000,  3,000 kg @ 391 = 11,73,000 → 97,83,000
//   sales profit = 97,83,000 − 25,000 × 371.20 = 5,03,000
// The sale bills are typed BEFORE the vendor receipts on purpose: the order of typing must not change the profit.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { checks: {} };
const ok = (name, cond, extra) => { out.checks[name] = cond ? 'ok' : 'FAIL' + (extra !== undefined ? ' ' + JSON.stringify(extra) : ''); };
const typeIn = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
I18N.setLang('en');
const pw = document.querySelector('.login input[type=password]');
if (pw) { typeIn(pw, '1234'); await wait(150); document.querySelector('.login form, form.login-card').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await wait(300); }

const today = Store.today(); const yday = Store.addDays(today, -1);
const chicken = Store.s.items[0];
Store.saveItem({ ...chicken, opening: 0, cost: null });
const v1 = Store.saveParty('vendor', { name_en: 'Vendor A', name_ur: 'سپلائر اے', phone: '0300-31', opening: 0 });
const v2 = Store.saveParty('vendor', { name_en: 'Vendor B', name_ur: 'سپلائر بی', phone: '0300-32', opening: 0 });
const cust = Store.saveParty('customer', { name_en: 'Daily Customer', name_ur: 'گاہک', phone: '0300-33', opening: 0 });
const sell = (date, q, rate) => Store.saveDoc('customer', { partyId: cust.id, date, lines: [{ itemId: chicken.id, qty: q, rate }], paidNow: 0, payment: { method: 'cash' } });
const buy = (v, date, q, rate) => Store.saveDoc('vendor', { partyId: v.id, date, lines: [{ itemId: chicken.id, qty: q, rate }], paidNow: 0, payment: { method: 'cash' } });

// yesterday: a different rate, to prove today's profit uses today's purchases only
buy(v1, yday, 1000, 350); sell(yday, 1000, 360);

// today: sales typed first, purchases afterwards
sell(today, 12000, 390); sell(today, 10000, 393); sell(today, 3000, 391);
buy(v1, today, 15000, 372); buy(v2, today, 10000, 370);

const r = Store.summary(today, today);
ok('sales 97,83,000', r.sales === 9783000, r.sales);
ok('bought 92,80,000', r.purchases === 9280000, r.purchases);
ok("today's average purchase rate 371.20", Math.abs(Store.avgCost(chicken.id) - 371.2) < 1e-9, Store.avgCost(chicken.id));
ok('sales profit 5,03,000', r.grossProfit === 503000, r.grossProfit);
ok('profit after expenses with none', r.grossProfit - r.expTotal === 503000);

Store.saveExpense({ date: today, categoryId: Store.s.categories[1].id, amount: 3000, method: 'cash', desc: 'Loader' });
const r2 = Store.summary(today, today);
ok('profit after expenses 5,00,000', r2.grossProfit - r2.expTotal === 500000, r2.grossProfit - r2.expTotal);
ok('yesterday unchanged at its own rate', Store.summary(yday, yday).grossProfit === 10000, Store.summary(yday, yday).grossProfit);
ok('two days together', Store.summary(yday, today).grossProfit === 513000, Store.summary(yday, today).grossProfit);

// Home shows the two profit tiles
App.nav('home'); await wait(400);
const home = document.querySelector('.main:not([hidden])').innerText;
ok("home: today's sales profit", /Today's sales profit\s*5,03,000/.test(home), home.slice(0, 900));
ok('home: profit after expenses', /Profit after expenses\s*5,00,000/.test(home));
ok('home: bought today with average rate', /Bought from vendors today\s*92,80,000/.test(home) && /avg 371/.test(home));

// Reports summary for today shows the same
App.nav('reports'); await wait(300);
const main = () => document.querySelector('.main:not([hidden])');
[...main().querySelectorAll('button')].find((b) => b.textContent.trim() === 'Summary').click(); await wait(200);
[...main().querySelectorAll('button')].find((b) => b.textContent.trim() === 'Daily').click(); await wait(300);
const rep = main().innerText;
ok('report: sales profit 5,03,000', /Sales profit\s*5,03,000/.test(rep), rep.slice(0, 700));
ok('report: profit after expenses 5,00,000', /Profit after expenses\s*5,00,000/.test(rep));
ok('report: buy and sale rate per item', /371/.test(rep) && /391/.test(rep));

out.failed = Object.entries(out.checks).filter(([, v]) => v !== 'ok').map(([k, v]) => k + ': ' + v);
return out;
