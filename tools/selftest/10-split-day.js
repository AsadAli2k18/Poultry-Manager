// Run 10: a bill paid in parts (cash + online) through the bill screen, printed on one bill;
// a recovery receipt showing the day's account (bills, kg, every payment, remaining balance).
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { checks: {} };
const ok = (name, cond, extra) => { out.checks[name] = cond ? 'ok' : 'FAIL' + (extra !== undefined ? ' ' + JSON.stringify(extra) : ''); };
const typeIn = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
const main = () => document.querySelector('.main:not([hidden])') || document.querySelector('.main');
const btn = (txt) => { const all = [...main().querySelectorAll('button')]; const b = all.find((x) => x.textContent.trim() === txt) || all.find((x) => x.textContent.trim().startsWith(txt)); if (!b) throw new Error('No button "' + txt + '" | ' + JSON.stringify(out.checks)); return b; };
I18N.setLang('en');
const pw = document.querySelector('.login input[type=password]');
if (pw) { typeIn(pw, '1234'); await wait(150); document.querySelector('.login form, form.login-card').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await wait(300); }

const chicken = Store.s.items[0];
Store.saveItem({ ...chicken, rate: 400, opening: 500 });
const cust = Store.saveParty('customer', { name_en: 'Split Customer', name_ur: 'سپلٹ گاہک', phone: '0300-77', opening: 5000 });
const today = Store.today();

// ---- split payment through the bill screen: 100 kg x 400 = 40,000, paid 20,000 cash + 20,000 online
const d = Store.saveDraft('customer', { partyId: cust.id, date: today, lines: [{ itemId: chicken.id, qty: '100', rate: '400' }] });
App.nav('sales-new', { draft: d.id }); await wait(400);
typeIn(main().querySelector('.pay-part input[type=number]'), '20000'); await wait(200);
btn('Add another payment method').click(); await wait(300);
let partsEl = main().querySelectorAll('.pay-part');
ok('second payment part added', partsEl.length === 2);
ok('second part pre-filled with the rest', partsEl[1].querySelector('input[type=number]').value === '20000', partsEl[1].querySelector('input[type=number]').value);
ok('second part defaults to online', partsEl[1].querySelector('.chip.on') && /Online/.test(partsEl[1].querySelector('.chip.on').textContent));
btn('Save').click(); await wait(300);
ok('online part needs a TID', Store.s.invoices.length === 0);
typeIn(main().querySelectorAll('.pay-part')[1].querySelector('input[placeholder="TID…"]'), 'TID55501'); await wait(200);
ok('form shows the split', /Cash 20,000 \+ Online transfer 20,000/.test(main().innerText) || /Cash.*20,000.*Online.*20,000/s.test(main().innerText));
btn('Save').click(); await wait(500);
const inv = Store.s.invoices[Store.s.invoices.length - 1];
const linked = Store.s.payments.filter((p) => p.docId === inv.id);
ok('bill saved', inv && Store.total(inv) === 40000);
ok('two payments linked to the bill', linked.length === 2 && linked.map((p) => p.method).sort().join() === 'cash,online' && linked.every((p) => p.amount === 20000), linked.map((p) => [p.method, p.amount]));
ok('online part keeps its TID', linked.find((p) => p.method === 'online').ref === 'TID55501');
ok('balance after split bill', Store.balance('customer', cust.id) === 5000, Store.balance('customer', cust.id));
// payments settle the oldest first: 5,000 of the 40,000 clears the opening balance, so 5,000 of this bill stays due
ok('oldest-first settlement', Store.docStatus('customer', inv).due === 5000, Store.docStatus('customer', inv));
ok('ledger has both payments', Store.ledger('customer', cust.id).rows.filter((r) => r.kind === 'pay').length === 2);
ok('draft removed', Store.drafts('customer').length === 0);

for (const paper of ['A5', 'T80']) {
  const h = Print.build('sale', inv, { paper, lang: 'en' });
  const need = ['Cash', 'Online transfer', 'TID55501', 'Total received', '40,000', '20,000'];
  ok('bill print ' + paper + ' lists each payment', need.every((w) => h.includes(w)), need.filter((w) => !h.includes(w)));
}
const recvByMethod = Store.summary(today, today).recovByMethod;
ok('reports split by method', recvByMethod.cash === 20000 && recvByMethod.online === 20000, recvByMethod);

// ---- older single-amount data still works
const inv2 = Store.saveDoc('customer', { partyId: cust.id, date: today, lines: [{ itemId: chicken.id, qty: 10, rate: 400 }], paidNow: 1000, payment: { method: 'cash' } });
ok('single paid-now still works', Store.s.payments.filter((p) => p.docId === inv2.id).length === 1);

// ---- recovery with today's account: bills 40,000 + 4,000 = 44,000; paid 20,000 + 20,000 + 1,000 + 2,500
const rc = Store.savePayment('in', { partyId: cust.id, date: today, amount: 2500, method: 'easypaisa', ref: 'EP777' });
const da = Store.dayAccount('customer', cust.id, today, rc.id);
ok('day: bills', da.docs.length === 2 && da.billsTotal === 44000, [da.docs.length, da.billsTotal]);
ok('day: kg', da.kg === 110, da.kg);
ok('day: payments', da.pays.length === 4 && da.paidTotal === 43500, [da.pays.length, da.paidTotal]);
ok('day: opening and remaining', da.opening === 5000 && da.remaining === 5500 && da.remaining === Store.balance('customer', cust.id), [da.opening, da.remaining]);
// a bill after the recovery does not change that receipt when it is reprinted
Store.saveDoc('customer', { partyId: cust.id, date: today, lines: [{ itemId: chicken.id, qty: 5, rate: 400 }] });
const da2 = Store.dayAccount('customer', cust.id, today, rc.id);
ok('reprint shows the day as of the receipt', da2.docs.length === 2 && da2.remaining === 5500);

for (const paper of ['T80', 'T58', 'A6', 'A4']) {
  const h = Print.build('recovery', rc, { paper, lang: 'en' });
  const need = ["Today's account", '110', '44,000', '43,500', '5,500', 'Balance at start of day', 'EP777', 'Received today'];
  ok('recovery print ' + paper + ': day account', need.every((w) => h.includes(w)), need.filter((w) => !h.includes(w)));
}
const hu = Print.build('recovery', rc, { paper: 'T80', lang: 'ur' });
ok('recovery print in Urdu', hu.includes('آج کا حساب') && hu.includes('دن کے شروع میں بقایا'));
const hOff = Print.build('recovery', rc, { paper: 'T80', lang: 'en', showDay: false });
ok('day account can be turned off', !hOff.includes("Today's account") && hOff.includes('Remaining balance'));
const r = await PM.printReceipt(Print.build('recovery', rc, { paper: 'T80', lang: 'ur' }), { printer: 'test', cut: true, contentMm: 72 });
ok('recovery with day account prints direct', r && r.ok, r);

// vendor voucher: stock received today and paid today
const vend = Store.saveParty('vendor', { name_en: 'Day Vendor', name_ur: 'ڈے سپلائر', opening: 0 });
Store.saveDoc('vendor', { partyId: vend.id, date: today, lines: [{ itemId: chicken.id, qty: 200, rate: 300 }], payments: [{ amount: 30000, method: 'cash' }, { amount: 10000, method: 'bank', ref: 'DEP1' }] });
const vp = Store.savePayment('out', { partyId: vend.id, date: today, amount: 5000, method: 'cash' });
const hv = Print.build('payment', vp, { paper: 'T80', lang: 'en' });
ok('voucher: stock and paid today', ['Stock receipts today', '200.00', '60,000', 'Paid today', '45,000', '15,000'].every((w) => hv.includes(w)), ['Stock receipts today', '200.00', '60,000', 'Paid today', '45,000', '15,000'].filter((w) => !hv.includes(w)));

// ---- a draft keeps its payment parts
const d2 = Store.saveDraft('customer', { partyId: cust.id, date: today, lines: [{ itemId: chicken.id, qty: '1', rate: '400' }], payments: [{ amount: '100', method: 'cash' }, { amount: '300', method: 'online', ref: 'T1' }] });
App.nav('sales-new', { draft: d2.id }); await wait(400);
partsEl = main().querySelectorAll('.pay-part');
ok('draft reopens with both payment parts', partsEl.length === 2 && partsEl[1].querySelector('input[placeholder="TID…"]').value === 'T1');

out.failed = Object.entries(out.checks).filter(([, v]) => v !== 'ok').map(([k, v]) => k + ': ' + v);
return out;
