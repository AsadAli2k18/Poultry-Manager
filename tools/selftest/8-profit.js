// Run 8: profit logic, checked against numbers worked out by hand.
//   day -20  buy 100 kg @ 300                      on hand 100 kg, cost 300
//   day -15  sell 50 kg @ 350   cost 50 × 300 = 15,000   profit 2,500     on hand 50 kg @ 300
//   day -10  buy 100 kg @ 400   (50×300 + 100×400) / 150 = 366.67        on hand 150 kg
//   day -5   mortality 6 kg     6 × 366.67 = 2,200 lost                  on hand 144 kg
//   day -2   sell 100 kg @ 420  cost 100 × 366.67 = 36,667   profit 5,333
//   today    expense 1,000
//   whole period: sales 59,500, cost 51,667, gross 7,833, losses 2,200, net 4,633
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { checks: {} };
const ok = (name, cond, extra) => { out.checks[name] = cond ? 'ok' : 'FAIL' + (extra !== undefined ? ' ' + JSON.stringify(extra) : ''); };
const typeIn = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
const activeMain = () => document.querySelector('.main:not([hidden])');
const btnIn = (root, txt) => [...root.querySelectorAll('button')].find((x) => x.textContent.trim() === txt);
I18N.setLang('en');
const pw = document.querySelector('.login input[type=password]');
if (pw) { typeIn(pw, '1234'); await wait(150); document.querySelector('.login form, form.login-card').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await wait(300); }

const day = (n) => Store.addDays(Store.today(), n); const today = Store.today();
const chicken = Store.s.items[0];
Store.saveItem({ ...chicken, opening: 0, cost: null });
const vend = Store.saveParty('vendor', { name_en: 'Profit Vendor', name_ur: 'سپلائر', phone: '0300-1', opening: 0 });
const cust = Store.saveParty('customer', { name_en: 'Profit Customer', name_ur: 'گاہک', phone: '0300-2', opening: 0 });
const buy = (date, q, rate) => Store.saveDoc('vendor', { partyId: vend.id, date, lines: [{ itemId: chicken.id, qty: q, rate }], paidNow: 0, payment: { method: 'cash' } });
const sell = (date, q, rate) => Store.saveDoc('customer', { partyId: cust.id, date, lines: [{ itemId: chicken.id, qty: q, rate }], paidNow: 0, payment: { method: 'cash' } });

buy(day(-20), 100, 300);
sell(day(-15), 50, 350);
buy(day(-10), 100, 400);
Store.saveAdjustment({ itemId: chicken.id, date: day(-5), qty: -6, reason: 'Mortality' });
sell(day(-2), 100, 420);
Store.saveExpense({ date: today, categoryId: Store.s.categories[1].id, amount: 1000, method: 'cash', desc: 'Loader' });

const all = Store.summary(day(-20), today);
const ci = all.items.find((i) => i.item.id === chicken.id);
ok('sales', all.sales === 59500, all.sales);
ok('cost of goods sold', ci.cogs === 51667, ci.cogs);
ok('gross profit', all.grossProfit === 7833, all.grossProfit);
ok('stock losses at cost', all.stockLoss === 2200, all.stockLoss);
ok('net profit = gross − losses − expenses', all.netProfit === 4633, all.netProfit);
ok('expenses untouched by mortality', all.expTotal === 1000, all.expTotal);
ok('stock left', Store.stockOf(chicken.id) === 44, Store.stockOf(chicken.id));
ok('current cost per kg', Math.round(Store.avgCost(chicken.id) * 100) === 36667, Store.avgCost(chicken.id));

// an early period must not change when later stock is bought dearer
const early = Store.summary(day(-16), day(-11));
ok('early period: profit from the rate of that time', early.grossProfit === 2500 && early.netProfit === 2500, [early.grossProfit, early.netProfit]);
const late = Store.summary(day(-3), today);
ok('late period: profit at the average of that time', late.grossProfit === 5333 && late.netProfit === 5333 - 1000, [late.grossProfit, late.netProfit]);
ok('periods add up to the whole', early.grossProfit + late.grossProfit === all.grossProfit);

// summary sales match the Sale Invoices list for the same days
const listTotal = Store.s.invoices.filter((d) => Store.active(d) && d.date >= day(-20) && d.date <= today).reduce((a, d) => a + Store.total(d), 0);
ok('report sales = sale invoices total', all.sales === listTotal, [all.sales, listTotal]);

// cancelled bills and corrections
const wrong = sell(today, 10, 500);
Store.cancelDoc('customer', wrong.id, 'Wrong customer');
const afterCancel = Store.summary(day(-20), today);
ok('cancelled bill changes nothing', afterCancel.sales === 59500 && afterCancel.grossProfit === 7833 && afterCancel.netProfit === 4633, [afterCancel.sales, afterCancel.grossProfit]);
const c1 = sell(today, 4, 430);
Store.saveDoc('customer', { partyId: cust.id, date: today, lines: [{ itemId: chicken.id, qty: 4, rate: 440 }], paidNow: 0, payment: { method: 'cash' }, replaces: c1.id, reason: 'Rate' });
const afterFix = Store.summary(day(-20), today);
const extraCost = Math.round(4 * Store.avgCost(chicken.id));
ok('corrected bill counted once at the new rate', afterFix.sales === 59500 + 1760 && afterFix.grossProfit === Math.round(59500 + 1760 - 51666.6667 - 4 * Store.avgCost(chicken.id)), [afterFix.sales, afterFix.grossProfit, extraCost]);

// an item with no cost at all is left out of profit and flagged
const fish = Store.saveItem({ name_en: 'Fish', name_ur: 'مچھلی', unit: 'kg', rate: 700, cost: null, opening: 20 });
Store.saveDoc('customer', { partyId: cust.id, date: today, lines: [{ itemId: fish.id, qty: 2, rate: 700 }], paidNow: 0, payment: { method: 'cash' } });
const withFish = Store.summary(day(-20), today);
ok('item without cost flagged, not counted as pure profit', withFish.profitPartial && withFish.grossProfit === afterFix.grossProfit, [withFish.profitPartial, withFish.grossProfit, afterFix.grossProfit]);
ok('its sales still in sales', withFish.sales === afterFix.sales + 1400);

// the screen shows the breakdown
App.nav('reports'); await wait(300);
btnIn(activeMain(), 'Summary').click(); await wait(200);
btnIn(activeMain(), 'Yearly').click(); await wait(400);
const y = Util.range('year'); const S1 = Store.summary(y[0], today);
const tick = () => [...activeMain().querySelectorAll('label.check')].find((l) => /Include mortality/.test(l.innerText)).querySelector('input');
if (tick().checked) { tick().click(); await wait(300); }
let txt = activeMain().innerText;
ok('not ticked: net profit leaves losses out', txt.includes(I18N.money(S1.grossProfit - S1.expTotal)) && !/Stock losses \(mortality/.test(txt), [S1.grossProfit - S1.expTotal, txt.slice(0, 300)]);
ok('average cost per kg shown', /Average cost per kg/.test(txt) && /Average sale rate per kg/.test(txt));
tick().click(); await wait(300); txt = activeMain().innerText;
ok('ticked: net profit takes losses off', txt.includes(I18N.money(S1.netProfit)) && /Stock losses \(mortality/.test(txt) && /Average cost per kg \(with losses\)/.test(txt), S1.netProfit);
const kgSold = S1.items.filter((i) => i.costKnown).reduce((a, i) => a + i.sold, 0); const cg = S1.items.filter((i) => i.costKnown).reduce((a, i) => a + i.cogs, 0);
ok('ticked: cost per kg includes the losses', txt.includes(I18N.money((cg + S1.stockLoss) / kgSold)), I18N.money((cg + S1.stockLoss) / kgSold));
tick().click(); await wait(200); localStorage.removeItem('pm.report.withLoss');

out.failed = Object.entries(out.checks).filter(([, v]) => v !== 'ok').map(([k, v]) => k + ': ' + v);
return out;
