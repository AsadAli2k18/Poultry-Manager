// Run 11: a recovery taken in parts (cash + online) through the recovery screen: one slip, correct and cancel as one.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { checks: {} };
const ok = (name, cond, extra) => { out.checks[name] = cond ? 'ok' : 'FAIL' + (extra !== undefined ? ' ' + JSON.stringify(extra) : ''); };
const typeIn = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
const main = () => document.querySelector('.main:not([hidden])') || document.querySelector('.main');
const btn = (txt, root) => { const all = [...(root || main()).querySelectorAll('button')]; const b = all.find((x) => x.textContent.trim() === txt) || all.find((x) => x.textContent.trim().startsWith(txt)); if (!b) throw new Error('No button "' + txt + '" | ' + JSON.stringify(out.checks)); return b; };
I18N.setLang('en');
const pw = document.querySelector('.login input[type=password]');
if (pw) { typeIn(pw, '1234'); await wait(150); document.querySelector('.login form, form.login-card').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await wait(300); }

const chicken = Store.s.items[0];
Store.saveItem({ ...chicken, rate: 400, opening: 500 });
const cust = Store.saveParty('customer', { name_en: 'Rec Customer', name_ur: 'ریک گاہک', phone: '0300-88', opening: 50000 });
const today = Store.today();

// ---- 20,000 cash + 20,000 online through the recovery screen
App.nav('recoveries-new', { partyId: cust.id }); await wait(400);
typeIn(main().querySelector('.pay-part input[type=number]'), '20000'); await wait(200);
btn('Add another payment method').click(); await wait(300);
let parts = main().querySelectorAll('.pay-part');
typeIn(parts[1].querySelector('input[type=number]'), '20000'); await wait(200);
parts = main().querySelectorAll('.pay-part');
ok('second part added, online', parts.length === 2 && /Online/.test((parts[1].querySelector('.chip.on') || {}).textContent));
btn('Save').click(); await wait(300);
ok('online part needs a TID', !Store.s.payments.some((p) => p.partyId === cust.id));
typeIn(main().querySelectorAll('.pay-part')[1].querySelector('input[placeholder="TID…"]'), 'TID9001'); await wait(200);
ok('side panel shows the split', /Cash\s+20,000/.test(document.querySelector('.form-side').innerText) && /40,000/.test(document.querySelector('.form-side').innerText));
btn('Save').click(); await wait(500);
let rec = Store.s.payments.filter((p) => p.partyId === cust.id);
ok('two payments saved', rec.length === 2 && rec.map((p) => p.method).join() === 'cash,online', rec.map((p) => [p.method, p.amount]));
ok('tied as one payment', rec[0].group && rec[0].group === rec[1].group && Store.payGroup(rec[1]).length === 2);
ok('online keeps TID', rec[1].ref === 'TID9001');
ok('balance', Store.balance('customer', cust.id) === 10000, Store.balance('customer', cust.id));
ok('ledger has both', Store.ledger('customer', cust.id).rows.filter((r) => r.kind === 'pay').length === 2);
const nos = rec.map((p) => 'RC-' + p.no).join(', ');

for (const paper of ['T80', 'T58', 'A6', 'A4']) {
  for (const p of rec) {
    const h = Print.build('recovery', p, { paper, lang: 'en' });
    const need = [nos, '40,000', 'Cash', 'Online transfer', 'TID9001', '50,000', '10,000'];
    ok('slip ' + paper + ' from ' + p.method + ' part shows both', need.every((w) => h.includes(w)), need.filter((w) => !h.includes(w)));
  }
}
const hd = Print.build('recovery', rec[0], { paper: 'T80', lang: 'en', showDay: false });
ok('slip without day account: total and balance', hd.includes('Total received') && hd.includes('40,000') && hd.includes('Remaining balance') && hd.includes('10,000'));
const r = await PM.printReceipt(Print.build('recovery', rec[0], { paper: 'T80', lang: 'ur' }), { printer: 'test', cut: true, contentMm: 72 });
ok('split slip prints direct', r && r.ok, r);

// ---- payment window shows the whole payment
App.openPayment(rec[1].id); await wait(300);
const modal = document.querySelector('.modal');
ok('window shows total and both parts', /40,000/.test(modal.innerText) && modal.querySelectorAll('.pay-part').length === 2 && modal.innerText.includes(nos), modal.innerText.slice(0, 400));
btn('Back', modal).click(); await wait(200);

// ---- correct: online part was 15,000 not 20,000
App.nav('recoveries-new', { replaces: rec[0].id }); await wait(400);
parts = main().querySelectorAll('.pay-part');
ok('correction opens with both parts', parts.length === 2 && parts[1].querySelector('input[type=number]').value === '20000' && parts[1].querySelector('input[placeholder="TID…"]').value === 'TID9001');
typeIn(parts[1].querySelector('input[type=number]'), '15000'); await wait(200);
btn('Save').click(); await wait(300);
typeIn(document.querySelector('.modal input'), 'Online was 15,000'); await wait(100);
btn('Save correction', document.querySelector('.modal')).click(); await wait(500);
rec = Store.s.payments.filter((p) => p.partyId === cust.id);
const act = rec.filter(Store.active);
ok('old parts cancelled', rec.slice(0, 2).every((p) => p.status === 'cancelled'), rec.map((p) => p.status));
ok('new parts saved together', act.length === 2 && act[0].group === act[1].group && act[1].amount === 15000 && act[0].replaces === rec[0].id);
ok('balance after correction', Store.balance('customer', cust.id) === 15000, Store.balance('customer', cust.id));

// ---- cancel the whole payment from one part
Store.cancelPayment(act[1].id, 'Customer took it back');
ok('cancel removes all parts', Store.s.payments.filter((p) => p.partyId === cust.id).every((p) => p.status === 'cancelled') && Store.balance('customer', cust.id) === 50000);

// ---- a bill paid in parts: printing either part's receipt shows the whole payment
const inv = Store.saveDoc('customer', { partyId: cust.id, date: today, lines: [{ itemId: chicken.id, qty: 10, rate: 400 }], payments: [{ amount: 1000, method: 'cash' }, { amount: 3000, method: 'easypaisa', ref: 'EP1' }] });
const bp = Store.s.payments.filter((p) => p.docId === inv.id);
ok('bill parts tied', bp.length === 2 && bp[0].group && bp[0].group === bp[1].group);
const hb = Print.build('recovery', bp[1], { paper: 'T80', lang: 'en' });
ok('bill part slip shows both parts', hb.includes('4,000') && hb.includes('EP1') && hb.includes('Cash'));

// ---- vendor payment in parts
const vend = Store.saveParty('vendor', { name_en: 'Rec Vendor', name_ur: 'ریک سپلائر', opening: 90000 });
const vp = Store.savePayments('out', { partyId: vend.id, date: today, parts: [{ amount: 50000, method: 'bank', ref: 'DEP9' }, { amount: 10000, method: 'cash' }] });
ok('vendor payment in parts', vp.length === 2 && Store.balance('vendor', vend.id) === 30000);
const hv = Print.build('payment', vp[0], { paper: 'T80', lang: 'en' });
ok('voucher shows both parts', ['60,000', 'DEP9', 'Bank deposit', 'Cash', 'Total paid', '30,000'].every((w) => hv.includes(w)), ['60,000', 'DEP9', 'Bank deposit', 'Cash', 'Total paid', '30,000'].filter((w) => !hv.includes(w)));

// ---- a single-method recovery is unchanged
const one = Store.savePayments('in', { partyId: cust.id, date: today, parts: [{ amount: 500, method: 'cash' }] });
ok('single recovery has no group', one.length === 1 && !one[0].group && Print.build('recovery', one[0], { paper: 'T80', lang: 'en', showDay: false }).includes('500'));

out.failed = Object.entries(out.checks).filter(([, v]) => v !== 'ok').map(([k, v]) => k + ': ' + v);
return out;
