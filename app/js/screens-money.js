/* Recoveries (money in), vendor payments (money out), expenses. */
(function () {
  'use strict';
  const { html, useState, useStore, Ico, Num, D, Btn, Field, Badge, Side, toast, confirmBox, ask, Modal, Page, Card, Table, Seg, Search, DateInp, usePeriod, PeriodFilter, NoRange, inNoRange, PartyPicker, MethodSelect, PaymentFields, emptyPayment, paymentValid, PayParts, newPart, partsTotal, partsError, PrintPreview, Kpi } = UI;
  const { t, tf, nm, money } = I18N;
  const nav = (...a) => App.nav(...a);
  const META = {
    in: { kind: 'customer', title: 'Recoveries', one: 'Recovery', icon: 'cash-coin', route: 'recoveries', newLabel: 'New recovery', partyLabel: 'Customer', printType: 'recovery' },
    out: { kind: 'vendor', title: 'Vendor Payments', one: 'Vendor payment', icon: 'send', route: 'payments', newLabel: 'New vendor payment', partyLabel: 'Vendor', printType: 'payment' },
  };
  const payCols = (withParty) => [
    { label: t('No.'), render: (p) => html`<b class="num">${Util.payNo(p)}</b>` },
    { label: t('Date'), render: (p) => html`<${D} v=${p.date} /> <small class="muted num">${p.time}</small>` },
    ...(withParty ? [{ label: t('Name'), render: (p) => html`<b>${nm(Store.partyOf(p.partyId))}</b>` }] : []),
    { label: t('Method'), render: (p) => html`<span class=${'badge badge-m-' + p.method}>${nm(Store.method(p.method))}</span>` },
    { label: t('Reference'), render: (p) => html`<span class="num small">${p.ref}</span>` },
    { label: t('Handled by'), render: (p) => html`<span class="small">${p.handledBy}${p.onBehalf ? html`<div class="muted">${t('on behalf')}: ${p.onBehalf}</div>` : ''}</span>` },
    { label: t('Amount'), num: true, render: (p) => html`<b><${Num} v=${p.amount} /></b>` },
    { label: '', render: (p) => (p.status === 'cancelled' ? html`<${Badge} s="cancelled" />` : p.docId ? html`<small class="muted">${t('with bill')}</small>` : '') },
  ];

  function PayList({ dir }) {
    const s = useStore(); const M = META[dir];
    const [q, setQ] = useState(''); const [m, setM] = useState('');
    const per = usePeriod(M.route); const { from, to } = per;
    const [noA, setNoA] = useState(''); const [noB, setNoB] = useState('');
    const rows = s.payments.filter((p) => p.dir === dir && p.date >= from && p.date <= to && (!m || p.method === m) && inNoRange(p.no, noA, noB))
      .filter((p) => { const pt = Store.partyOf(p.partyId); return Util.matches(q, pt && pt.name_ur, pt && pt.name_en, p.ref, p.handledBy, p.onBehalf, p.no); })
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    const act = rows.filter(Store.active); const tot = act.reduce((a, p) => a + p.amount, 0);
    const byM = {}; act.forEach((p) => (byM[p.method] = (byM[p.method] || 0) + p.amount));
    return html`<${Page} title=${t(M.title)} icon=${M.icon} actions=${html`<${Btn} kind="primary" size="lg" icon="plus-lg" onClick=${() => nav(M.route + '-new')}>${t(M.newLabel)}</${Btn}>`}>
      <div class="kpis"><${Kpi} icon="cash-stack" tone=${dir === 'in' ? 'green' : 'red'} label=${t('Total')} value=${money(tot)} sub=${act.length + ' ' + t('entries')} />
        ${Object.keys(byM).map((k) => html`<${Kpi} icon=${Store.method(k).cash ? 'cash' : 'phone'} tone="teal" label=${nm(Store.method(k))} value=${money(byM[k])} />`)}</div>
      <${Card} pad=${false}>
        <div class="filters"><${Search} value=${q} onInput=${setQ} placeholder=${t('Search name, TID or person')} />
          <${PeriodFilter} p=${per} />
          <${NoRange} label=${t('No.')} from=${noA} to=${noB} onChange=${(a, b) => { setNoA(a); setNoB(b); }} />
          <select class="inp w-auto" value=${m} onChange=${(e) => setM(e.target.value)}><option value="">${t('All methods')}</option>${s.methods.map((x) => html`<option value=${x.id}>${nm(x)}</option>`)}</select></div>
        <${Table} limit=${60} rows=${rows} onRow=${(p) => App.openPayment(p.id)} rowCls=${(p) => (p.status === 'cancelled' ? 'row-cancel' : '')} columns=${payCols(true)}
          foot=${['', '', t('Total'), '', '', '', html`<b><${Num} v=${tot} /></b>`, '']} />
      </${Card}></${Page}>`;
  }

  function PayForm({ dir, partyId: initialParty, replaces }) {
    const s = useStore(); const M = META[dir];
    const old = replaces ? s.payments.find((x) => x.id === replaces) : null;
    const oldGroup = old ? Store.payGroup(old) : [];
    const oldSum = oldGroup.filter(Store.active).reduce((a, x) => a + x.amount, 0);
    const [f, setF] = useState(() => (old
      ? { partyId: old.partyId, date: old.date, parts: oldGroup.map((x) => ({ key: Store.uid(), amount: String(x.amount), method: x.method, ref: x.ref, fromAcc: x.fromAcc, toAcc: x.toAcc, handledBy: x.handledBy, onBehalf: x.onBehalf, note: x.note })) }
      : { partyId: initialParty || '', date: Store.today(), parts: [newPart(dir === 'out' ? 'online' : 'cash')] }));
    const [preview, setPreview] = useState(null); const [busy, setBusy] = useState(false);
    const party = f.partyId ? Store.party(M.kind, f.partyId) : null;
    const bal = party ? Store.balance(M.kind, party.id) + (old && old.partyId === party.id ? oldSum : 0) : 0;
    const amt = partsTotal(f.parts);
    const unpaid = party ? (M.kind === 'customer' ? s.invoices : s.receipts).filter((d) => Store.docParty(d) === party.id).map((d) => ({ d, x: Store.docStatus(M.kind, d) })).filter((r) => r.x.due > 0).sort((a, b) => a.d.date.localeCompare(b.d.date)) : [];
    // preview of oldest-first settlement
    let pool = amt; const alloc = unpaid.map((r) => { const a = Math.min(pool, r.x.due); pool -= a; return { ...r, a }; });
    async function save(andPrint) {
      if (busy) return;
      if (!f.partyId) return toast(t(dir === 'in' ? 'Choose the customer' : 'Choose the vendor'), 'error');
      if (!(amt > 0)) return toast(t('Enter the amount'), 'error');
      const err = partsError(f.parts); if (err) return toast(err, 'error');
      if (amt > bal && bal >= 0 && !(await confirmBox(t('Amount is more than the balance'), tf('Balance is {b}. The extra {x} will be kept as advance. Continue?', { b: money(bal), x: money(amt - bal) })))) return;
      if (!old && Store.isDuplicatePayment(dir, { partyId: f.partyId, amount: (f.parts.find((p) => +p.amount > 0) || {}).amount }) && !(await confirmBox(t('Possible duplicate'), t('The same payment was saved a moment ago. Save it again?'), { okLabel: t('Save again') }))) return;
      const data = { partyId: f.partyId, date: f.date, parts: f.parts };
      if (old) {
        const reason = await ask({ title: t('Reason for correction'), body: tf('{no} will be cancelled and replaced by this new entry. Both stay on record.', { no: oldGroup.map(Util.payNo).join(', ') }), input: t('Reason'), inputReq: true, okLabel: t('Save correction') });
        if (!reason) return; data.replaces = old.id; data.reason = reason;
      }
      setBusy(true); const saved = Store.savePayments(dir, data); setBusy(false);
      toast(tf('{no} saved', { no: saved.map(Util.payNo).join(', ') }), 'success');
      if (andPrint) setPreview(saved[0]); else App.back();
    }
    return html`<${Page} title=${old ? tf('Correct {no}', { no: oldGroup.map(Util.payNo).join(', ') }) : t(M.newLabel)} icon=${M.icon} actions=${html`<${Btn} kind="ghost" icon="arrow-right-short" onClick=${() => App.back()}>${t('Back')}</${Btn}>`}>
      ${old && html`<div class="alert alert-yellow"><${Ico} n="info-circle" /> ${t('Correcting keeps the original entry on record as cancelled, and saves this as a new entry.')}</div>`}
      <div class="form-grid"><div class="form-main">
        <${Card} title=${t(M.partyLabel)}>
          <div class="grid-2"><${Field} label=${t(M.partyLabel)} req span="2"><${PartyPicker} kind=${M.kind} value=${f.partyId} onChange=${(v) => setF({ ...f, partyId: v })} autoFocus=${!f.partyId} /></${Field}>
            <${Field} label=${t('Date')}><${DateInp} value=${f.date} onChange=${(v) => setF({ ...f, date: v })} /></${Field}></div>
        </${Card}>
        <${Card} title=${t('Payment details')}>
          <${PayParts} parts=${f.parts} onChange=${(v) => setF({ ...f, parts: v })} dir=${dir}
            firstQuick=${(setAmt) => party && bal > 0 ? html`<${Btn} kind="ghost" onClick=${() => setAmt(Math.max(0, bal - partsTotal(f.parts.slice(1))))}>${t('Full balance')} <span class="num">${money(bal)}</span></${Btn}>
              ${unpaid.length > 0 && html`<${Btn} kind="ghost" onClick=${() => setAmt(unpaid[0].x.due)}>${t('Oldest bill')} <span class="num">${money(unpaid[0].x.due)}</span></${Btn}>`}` : ''} />
        </${Card}>
        ${party && unpaid.length > 0 && html`<${Card} title=${t('Bills this payment will settle (oldest first)')} pad=${false}>
          <${Table} rows=${alloc} columns=${[
            { label: t('No.'), render: (r) => html`<span class="num">${Util.docNo(M.kind, r.d)}</span>` }, { label: t('Date'), render: (r) => html`<${D} v=${r.d.date} />` },
            { label: t('Remaining'), num: true, render: (r) => html`<${Num} v=${r.x.due} />` }, { label: t('Settled now'), num: true, render: (r) => (r.a ? html`<b class="tx-credit"><${Num} v=${r.a} /></b>` : '') },
            { label: '', render: (r) => (r.a >= r.x.due ? html`<${Badge} s="paid" />` : r.a > 0 ? html`<${Badge} s="partial" />` : '') }]} /></${Card}>`}
      </div>
      <aside class="form-side"><div class="totals card">
        <div class="tot-row"><span>${t('Current balance')}</span><span class="num">${money(bal)}</span></div>
        <div class="tot-row big"><span>${t(dir === 'in' ? 'Received' : 'Paid')}</span><b class="num">${money(amt)}</b></div>
        ${f.parts.filter((p) => +p.amount > 0).length > 1 && f.parts.filter((p) => +p.amount > 0).map((p) => html`<div class="tot-row sub"><span>— ${nm(Store.method(p.method))}</span><span class="num">${money(+p.amount)}</span></div>`)}
        <div class="tot-row grand"><span>${t('Balance after')}</span><b class="num">${money(bal - amt)}</b></div>
        <div class="side-actions">
          <${Btn} kind="primary" size="lg" block icon="printer" onClick=${() => save(true)} disabled=${busy}>${t('Save and print')}</${Btn}>
          <${Btn} size="lg" block icon="check2" onClick=${() => save(false)} disabled=${busy}>${t('Save')}</${Btn}>
          <${Btn} kind="ghost" block onClick=${() => App.back()}>${t('Back')}</${Btn}></div>
      </div></aside></div>
      ${preview && html`<${PrintPreview} type=${M.printType} obj=${preview} title=${t(dir === 'in' ? 'Payment Receipt' : 'Payment Voucher')} onClose=${() => { setPreview(null); App.back(); }} />`}
    </${Page}>`;
  }

  /* payment detail modal (opened from anywhere). A payment taken in parts shows, prints, cancels and corrects as one. */
  function PaymentModal({ id, onClose }) {
    const s = useStore(); const p = s.payments.find((x) => x.id === id);
    const [preview, setPreview] = useState(false);
    if (!p) return null;
    const M = META[p.dir]; const party = Store.party(M.kind, p.partyId);
    const grp = Store.payGroup(p); const multi = grp.length > 1;
    const nos = grp.map(Util.payNo).join(', ');
    const sum = grp.filter((x) => x.status === p.status).reduce((a, x) => a + x.amount, 0);
    const doc = p.docId ? (p.dir === 'in' ? s.invoices : s.receipts).find((d) => d.id === p.docId) : null;
    const cancel = async () => {
      const reason = await ask({ title: tf('Cancel {no}?', { no: nos }), body: t('The entry stays on record marked as cancelled and the balance is reversed.') + (multi ? ' ' + t('All parts of this payment are cancelled together.') : ''), input: t('Reason'), inputReq: true, danger: true, okLabel: t('Cancel entry') });
      if (reason) { Store.cancelPayment(p.id, reason); toast(t('Entry cancelled'), 'success'); }
    };
    const row = (k, v) => v ? html`<div class="kv"><span>${t(k)}</span><b>${v}</b></div>` : null;
    const details = (x) => html`${row('Payment method', nm(Store.method(x.method)))}${row('Transaction ID / reference', x.ref && html`<span class="num">${x.ref}</span>`)}
      ${row('From account', x.fromAcc)}${row('To account', x.toAcc)}${row('Handled by', x.handledBy)}${row('Paid on behalf of / by', x.onBehalf)}${row('Note', x.note)}`;
    return html`<${Modal} title=${t(M.one) + ' ' + nos} onClose=${onClose} footer=${html`
      ${p.status !== 'cancelled' && html`<${Btn} kind="danger-ghost" icon="x-circle" onClick=${cancel}>${t('Cancel entry')}</${Btn}>
        <${Btn} icon="pencil-square" onClick=${() => { onClose(); nav(M.route + '-new', { replaces: grp[0].id }); }}>${t('Correct')}</${Btn}>`}<span class="grow"></span>
      <${Btn} kind="ghost" onClick=${onClose}>${t('Back')}</${Btn}><${Btn} kind="primary" icon="printer" onClick=${() => setPreview(true)}>${t('Print')}</${Btn}>`}>
      ${p.status === 'cancelled' && html`<div class="alert alert-red">${t('Cancelled')} <${D} v=${p.cancelDate} /> — ${p.cancelReason}
        ${p.replacedBy && html` · <a onClick=${() => App.openPayment(p.replacedBy)}>${t('Open replacement')}</a>`}</div>`}
      ${p.replaces && html`<div class="alert alert-yellow"><${Ico} n="arrow-repeat" /> ${t('This entry replaces')} <a onClick=${() => App.openPayment(p.replaces)}>${(() => { const o = s.payments.find((x) => x.id === p.replaces); return o ? Util.payNo(o) : ''; })()}</a></div>`}
      <div class="amount-hero"><span class="muted">${t(p.dir === 'in' ? 'Received from' : 'Paid to')} <a onClick=${() => { onClose(); nav(M.kind, { id: party.id }); }}><b>${nm(party)}</b></a></span><div class="num">${money(sum)}</div>
        ${multi && html`<div class="muted small">${grp.map((x) => nm(Store.method(x.method)) + ' ' + money(x.amount)).join(' + ')}</div>`}</div>
      <div class="kvs">${row('Date', html`<span class="num">${I18N.dmy(p.date)} ${p.time}</span>`)}
        ${doc && row('With bill', html`<a class="num" onClick=${() => { onClose(); nav(META[p.dir].kind === 'customer' ? 'sales-view' : 'receipts-view', { id: doc.id }); }}>${Util.docNo(M.kind, doc)}</a>`)}
        ${!multi && details(p)}</div>
      ${multi && grp.map((x, i) => html`<div class="pay-part multi"><div class="pay-part-head"><b>${tf('Payment {n}', { n: i + 1 })} — <span class="num">${Util.payNo(x)}</span></b><b class="num">${money(x.amount)}</b></div><div class="kvs">${details(x)}</div></div>`)}
      ${preview && html`<${PrintPreview} type=${M.printType} obj=${p} onClose=${() => setPreview(false)} />`}
    </${Modal}>`;
  }

  /* ---------------- expenses ---------------- */
  function Expenses() {
    const s = useStore();
    const [cat, setCat] = useState(''); const [q, setQ] = useState('');
    const [form, setForm] = useState(null);
    const per = usePeriod('expenses'); const { from, to } = per;
    const tot = (a, b) => s.expenses.filter((e) => Store.active(e) && e.date >= a && e.date <= b).reduce((x, e) => x + e.amount, 0);
    const [d1] = Util.range('today'); const [m1, m2] = Util.range('month'); const [y1, y2] = Util.range('year');
    const rows = s.expenses.filter((e) => e.date >= from && e.date <= to && (!cat || e.categoryId === cat) && Util.matches(q, e.desc)).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    const act = rows.filter(Store.active); const sum = act.reduce((x, e) => x + e.amount, 0);
    const byCat = {}; act.forEach((e) => (byCat[e.categoryId] = (byCat[e.categoryId] || 0) + e.amount));
    const cancel = async (e) => {
      const reason = await ask({ title: t('Cancel expense?'), body: e.desc, input: t('Reason'), inputReq: true, danger: true, okLabel: t('Cancel entry') });
      if (reason) { Store.cancelExpense(e.id, reason); toast(t('Entry cancelled'), 'success'); }
    };
    return html`<${Page} title=${t('Expenses')} icon="wallet2" actions=${html`<${Btn} kind="primary" size="lg" icon="plus-lg" onClick=${() => setForm({})}>${t('Add expense')}</${Btn}>`}>
      <div class="kpis"><${Kpi} icon="calendar-day" label=${t('Today')} value=${money(tot(d1, d1))} /><${Kpi} icon="calendar-month" tone="teal" label=${t('This month')} value=${money(tot(m1, m2))} /><${Kpi} icon="calendar3" tone="yellow" label=${t('This year')} value=${money(tot(y1, y2))} /></div>
      <div class="grid-side">
        <${Card} pad=${false}>
          <div class="filters"><${Search} value=${q} onInput=${setQ} /><${PeriodFilter} p=${per} />
            <select class="inp w-auto" value=${cat} onChange=${(e) => setCat(e.target.value)}><option value="">${t('All categories')}</option>${s.categories.map((c) => html`<option value=${c.id}>${nm(c)}</option>`)}</select></div>
          <${Table} limit=${60} rows=${rows} rowCls=${(e) => (e.status === 'cancelled' ? 'row-cancel' : '')} columns=${[
            { label: t('Date'), render: (e) => html`<${D} v=${e.date} />` }, { label: t('Category'), render: (e) => html`<span class="badge badge-brand">${nm(Store.category(e.categoryId))}</span>` },
            { label: t('Description'), render: (e) => e.desc }, { label: t('Method'), render: (e) => nm(Store.method(e.method)) },
            { label: t('Amount'), num: true, render: (e) => html`<b><${Num} v=${e.amount} /></b>` },
            { label: '', render: (e) => (e.status === 'cancelled' ? html`<span title=${e.cancelReason || ''}><${Badge} s="cancelled" /></span>` : html`<span class="nowrap"><button class="icon-btn" title=${t('Correct')} onClick=${() => setForm(e)}><${Ico} n="pencil-square" /></button><button class="icon-btn" title=${t('Cancel entry')} onClick=${() => cancel(e)}><${Ico} n="x-circle" /></button></span>`) }]}
            foot=${['', '', t('Total'), '', html`<b><${Num} v=${sum} /></b>`, '']} />
        </${Card}>
        <${Card} title=${t('By category')} actions=${html`<${Btn} kind="ghost" size="sm" icon="gear" onClick=${() => nav('settings', { tab: 'categories' })}>${t('Categories')}</${Btn}>`}>
          ${Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]).map((k) => html`<div class="bar-row"><span>${nm(Store.category(k))}</span><span class="num">${money(byCat[k])}</span>
            <div class="bar"><i style=${'width:' + Math.round((byCat[k] / (sum || 1)) * 100) + '%'}></i></div></div>`)}
          ${!sum && html`<div class="muted">${t('No records')}</div>`}
        </${Card}></div>
      ${form && html`<${ExpenseForm} old=${form.id ? form : null} onClose=${() => setForm(null)} />`}
    </${Page}>`;
  }
  function ExpenseForm({ onClose, old }) {
    const s = useStore();
    const [f, setF] = useState(old ? { date: old.date, categoryId: old.categoryId, amount: String(old.amount), method: old.method, desc: old.desc }
      : { date: Store.today(), categoryId: (s.categories.find((c) => c.active) || {}).id, amount: '', method: 'cash', desc: '' });
    const [newCat, setNewCat] = useState('');
    const save = async () => {
      if (!(+f.amount > 0)) return toast(t('Enter the amount'), 'error');
      if (!f.categoryId) return toast(t('Choose a category'), 'error');
      if (old) {
        const reason = await ask({ title: t('Reason for correction'), body: t('The old entry stays on record as cancelled and this is saved as a new entry.'), input: t('Reason'), inputReq: true, okLabel: t('Save correction') });
        if (!reason) return; Store.saveExpense({ ...f, replaces: old.id, reason });
      } else Store.saveExpense(f);
      toast(t('Expense saved'), 'success'); onClose();
    };
    const addCat = () => { if (!newCat.trim()) return; const c = Store.saveCategory({ name_en: newCat.trim(), name_ur: Translit.offline(newCat.trim()) }); setF({ ...f, categoryId: c.id }); setNewCat(''); };
    return html`<${Modal} title=${t(old ? 'Correct expense' : 'Add expense')} onClose=${onClose} footer=${html`<${Btn} kind="ghost" onClick=${onClose}>${t('Back')}</${Btn}><${Btn} kind="primary" icon="check2" onClick=${save}>${t('Save')}</${Btn}>`}>
      <div class="grid-2"><${Field} label=${t('Date')}><${DateInp} value=${f.date} onChange=${(v) => setF({ ...f, date: v })} /></${Field}>
        <${Field} label=${t('Amount')} req><input class="inp num big-num" type="number" autoFocus value=${f.amount} onInput=${(e) => setF({ ...f, amount: e.target.value })} /></${Field}>
        <${Field} label=${t('Category')} req span="2"><div class="chips">${s.categories.filter((c) => c.active).map((c) => html`<button type="button" class=${'chip' + (c.id === f.categoryId ? ' on' : '')} onClick=${() => setF({ ...f, categoryId: c.id })}>${nm(c)}</button>`)}
          <span class="chip-add"><input class="inp" placeholder=${t('+ New category')} value=${newCat} onInput=${(e) => setNewCat(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && addCat()} />${newCat && html`<${Btn} size="sm" onClick=${addCat}>${t('Add')}</${Btn}>`}</span></div></${Field}>
        <${Field} label=${t('Payment method')} span="2"><${MethodSelect} value=${f.method} onChange=${(v) => setF({ ...f, method: v })} /></${Field}>
        <${Field} label=${t('Description')} span="2"><input class="inp" value=${f.desc} onInput=${(e) => setF({ ...f, desc: e.target.value })} /></${Field}></div>
    </${Modal}>`;
  }

  Object.assign(Screens, {
    recoveries: () => html`<${PayList} dir="in" />`, 'recoveries-new': (p) => html`<${PayForm} dir="in" ...${p} />`,
    payments: () => html`<${PayList} dir="out" />`, 'payments-new': (p) => html`<${PayForm} dir="out" ...${p} />`,
    expenses: () => html`<${Expenses} />`,
    PaymentModal, payCols: () => payCols(false),
  });
})();
