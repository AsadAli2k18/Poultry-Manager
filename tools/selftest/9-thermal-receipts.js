// Run 9: every receipt (stock receipt, recovery, vendor payment) prints on 80 mm and 58 mm rolls,
// through the same direct path as sale bills (PM_RECEIPT_DIR: saved as a picture, nothing printed).
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { checks: {}, files: [] };
const ok = (name, cond, extra) => { out.checks[name] = cond ? 'ok' : 'FAIL' + (extra !== undefined ? ' ' + JSON.stringify(extra) : ''); };
const typeIn = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
I18N.setLang('en');
const pw = document.querySelector('.login input[type=password]');
if (pw) { typeIn(pw, '1234'); await wait(150); document.querySelector('.login form, form.login-card').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await wait(300); }

const chicken = Store.s.items[0];
const vend = Store.saveParty('vendor', { name_en: 'Roll Vendor', name_ur: 'رول سپلائر', phone: '0300-11', opening: 10000 });
const cust = Store.saveParty('customer', { name_en: 'Roll Customer', name_ur: 'رول گاہک', phone: '0300-22', opening: 8000 });
const rec = Store.saveDoc('vendor', { partyId: vend.id, date: Store.today(), vendorBillNo: 'VB-77', lines: [{ itemId: chicken.id, qty: 120, rate: 310 }], paidNow: 0, payment: { method: 'cash' } });
const rc = Store.savePayment('in', { partyId: cust.id, date: Store.today(), amount: 3500, method: 'easypaisa', ref: 'TID998877', handledBy: 'Asif' });
const vp = Store.savePayment('out', { partyId: vend.id, date: Store.today(), amount: 6000, method: 'cash' });

const cases = [['receipt', rec, ['Stock Receipt', 'SR-' + rec.no, 'Roll Vendor', 'VB-77', '37,200', 'Payable balance']],
  ['recovery', rc, ['Payment Receipt', 'RC-' + rc.no, 'Roll Customer', '3,500', 'TID998877', 'Remaining balance', '4,500']],
  ['payment', vp, ['Payment Voucher', 'VP-' + vp.no, 'Roll Vendor', '6,000', 'Remaining balance']]];
for (const [type, obj, words] of cases) {
  for (const paper of ['T80', 'T58']) {
    const html = Print.build(type, obj, { paper, lang: 'en' });
    ok(type + ' ' + paper + ': thermal layout', html.includes('/*THERMAL:' + Print.PAPER[paper].w + '*/'));
    const missing = words.filter((w) => !html.includes(w));
    ok(type + ' ' + paper + ': content', !missing.length, missing);
    ok(type + ' ' + paper + ': developer credit', /Software developed by AASolutions/.test(html));
    const r = await PM.printReceipt(html, { printer: 'test', cut: true, contentMm: Print.PAPER[paper].content });
    const dots = paper === 'T80' ? 576 : 384;
    ok(type + ' ' + paper + ': prints direct', r && r.ok && r.dots.width === dots && r.dots.height > 300, r);
    out.files.push(r && r.file);
  }
}
// Urdu receipt and a per-print "no balance"
const ur = Print.build('recovery', rc, { paper: 'T80', lang: 'ur' });
ok('recovery in Urdu', /رقم|وصول/.test(ur) && ur.includes('direction:rtl'));
const nb = Print.build('recovery', rc, { paper: 'T80', lang: 'en', showBalance: false });
ok('recovery without balance', !nb.includes('Remaining balance') && nb.includes('3,500'));
// A-size still works and reports never use a roll
ok('recovery on A6 still works', !Print.build('recovery', rc, { paper: 'A6' }).includes('/*THERMAL'));
ok('reports stay on sheets', Print.cfgFor('report', { paper: 'T80' }).paper === 'A4');

// the print window offers 80 mm / 58 mm for a recovery
App.openPayment(rc.id); await wait(400);
[...document.querySelectorAll('.modal button')].find((b) => b.textContent.trim() === 'Print').click(); await wait(500);
const seg = [...document.querySelectorAll('.modal .seg button')].map((b) => b.textContent.trim());
ok('print window offers 80 mm and 58 mm', seg.includes('80 mm') && seg.includes('58 mm'), seg);

out.failed = Object.entries(out.checks).filter(([, v]) => v !== 'ok').map(([k, v]) => k + ': ' + v);
return out;
