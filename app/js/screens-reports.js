/* Reports: daily / monthly / yearly with one click, every report printable. */
(function () {
  'use strict';
  const { html, useState, useStore, Ico, Num, Btn, Page, Card, Table, Seg, DateInp, PrintPreview, Kpi } = UI;
  const { t, tf, nm, money, qty, dmy } = I18N;
  const nav = (...a) => App.nav(...a);
  const TABS = [
    { value: 'summary', label: 'Summary', icon: 'speedometer2' }, { value: 'credit', label: 'Daily credit list', icon: 'people' },
    { value: 'payable', label: 'Daily payable list', icon: 'shop' }, { value: 'stock', label: 'Stock summary', icon: 'box-seam' },
    { value: 'losses', label: 'Mortality & corrections', icon: 'heartbreak' },
    { value: 'recv', label: 'Receivables', icon: 'arrow-down-left-circle' }, { value: 'pay', label: 'Payables', icon: 'arrow-up-right-circle' },
  ];

  function Reports({ tab: tab0 }) {
    useStore();
    const [tab, setTab] = useState(tab0 || 'summary');
    const [mode, setMode] = useState('day'); const [anchor, setAnchor] = useState(Store.today());
    const [preview, setPreview] = useState(null);
    // Mortality and stock corrections are left out of profit unless this is ticked (remembered on this PC)
    const [withLoss, setWithLoss0] = useState(() => { try { return localStorage.getItem('pm.report.withLoss') === '1'; } catch (e) { return false; } });
    const setWithLoss = (v) => { setWithLoss0(v); try { localStorage.setItem('pm.report.withLoss', v ? '1' : '0'); } catch (e) { /* ignore */ } };
    const [from, to0] = Util.range(mode, anchor); const to = to0 > Store.today() ? Store.today() : to0;
    const label = mode === 'day' ? dmy(from) : mode === 'month' ? I18N.monthName(+anchor.slice(5, 7) - 1) + ' ' + anchor.slice(0, 4) : anchor.slice(0, 4);
    const shift = (n) => { const d = new Date(anchor + 'T00:00:00Z'); if (mode === 'day') d.setUTCDate(d.getUTCDate() + n); else if (mode === 'month') d.setUTCMonth(d.getUTCMonth() + n); else d.setUTCFullYear(d.getUTCFullYear() + n); const iso = d.toISOString().slice(0, 10); if (iso <= Store.today()) setAnchor(iso); };
    const periodText = t(mode === 'day' ? 'Daily' : mode === 'month' ? 'Monthly' : 'Yearly') + ' — ' + label;
    let body, rep;
    if (tab === 'summary') [body, rep] = summaryView(from, to, periodText, withLoss);
    else if (tab === 'credit' || tab === 'payable') [body, rep] = creditView(tab === 'credit' ? 'customer' : 'vendor', from, to, periodText);
    else if (tab === 'stock') [body, rep] = stockView(from, to, periodText);
    else if (tab === 'losses') [body, rep] = lossesView(from, to, periodText);
    else [body, rep] = balancesView(tab === 'recv' ? 'customer' : 'vendor', to);
    const noPeriod = tab === 'recv' || tab === 'pay';
    return html`<${Page} title=${t('Reports')} icon="bar-chart-line" actions=${html`<${Btn} kind="primary" size="lg" icon="printer" onClick=${() => setPreview(rep)}>${t('Print report')}</${Btn}>`}>
      <div class="tabs">${TABS.map((x) => html`<button class=${'tab' + (tab === x.value ? ' on' : '')} onClick=${() => setTab(x.value)}><${Ico} n=${x.icon} /> ${t(x.label)}</button>`)}</div>
      <div class="period-bar">
        <${Seg} value=${mode} onChange=${(v) => { setMode(v); }} options=${[{ value: 'day', label: t('Daily') }, { value: 'month', label: t('Monthly') }, { value: 'year', label: t('Yearly') }]} />
        <div class="stepper"><button class="icon-btn" onClick=${() => shift(I18N.lang === 'ur' ? 1 : -1)}><${Ico} n="chevron-left" /></button>
          <b class="period-label">${label}</b><button class="icon-btn" onClick=${() => shift(I18N.lang === 'ur' ? -1 : 1)}><${Ico} n="chevron-right" /></button></div>
        ${mode === 'day' && html`<${DateInp} value=${anchor} max=${Store.today()} onChange=${setAnchor} />`}
        <${Btn} kind="ghost" size="sm" onClick=${() => setAnchor(Store.today())}>${t('Today')}</${Btn}>
        ${noPeriod && html`<span class="muted small">${tf('Balances as of {d}', { d: dmy(to) })}</span>`}
        ${tab === 'summary' && html`<label class="check"><input type="checkbox" checked=${withLoss} onChange=${(e) => setWithLoss(e.target.checked)} /> <span>${t('Include mortality & stock corrections')}</span></label>`}
      </div>
      ${body}
      ${preview && html`<${PrintPreview} type="report" obj=${preview} title=${t(preview.title)} onClose=${() => setPreview(null)} />`}
    </${Page}>`;
  }

  function summaryView(from, to, periodText, withLoss) {
    const r = Store.summary(from, to); const L = Store.stockLosses(from, to);
    const known = r.items.filter((i) => i.costKnown);
    const cogs = known.reduce((a, i) => a + i.cogs, 0);
    const knownSales = known.reduce((a, i) => a + i.soldAmt, 0);
    const kgSold = known.reduce((a, i) => a + i.sold, 0);
    // ticked: losses come off profit and raise the cost of each kg sold; not ticked: left out
    const loss = withLoss ? r.stockLoss : 0;
    const net = r.grossProfit - loss - r.expTotal;
    const perKg = (v) => (kgSold > 0 ? money(v / kgSold) : '—');
    const avgRows = kgSold > 0 ? [['Average sale rate per kg', perKg(knownSales)], [withLoss ? 'Average cost per kg (with losses)' : 'Average cost per kg', perKg(cogs + loss)], [withLoss ? 'Average margin per kg (with losses)' : 'Average margin per kg', perKg(knownSales - cogs - loss)]] : [];
    const k = (label, v, icon, tone, sub) => html`<${Kpi} icon=${icon} tone=${tone} label=${t(label)} value=${money(v)} sub=${sub} />`;
    const kgSoldAll = r.items.reduce((a, i) => a + i.sold, 0); const kgBought = r.items.reduce((a, i) => a + i.recvRated, 0);
    const afterLabel = withLoss ? 'Profit after expenses and losses' : 'Profit after expenses';
    const body = html`<div class="kpis kpis-6">
        ${k('Sales', r.sales, 'receipt', 'brand', kgSoldAll ? qty(kgSoldAll) + ' kg · ' + t('avg') + ' ' + money(r.sales / kgSoldAll) : '')}
        ${k('Bought from vendors', r.purchases, 'truck', 'teal', kgBought ? qty(kgBought) + ' kg · ' + t('avg') + ' ' + money(r.purchases / kgBought) : '')}
        ${html`<${Kpi} icon="graph-up-arrow" tone=${r.grossProfit >= 0 ? 'green' : 'red'} label=${t('Sales profit')} value=${money(r.grossProfit)} sub=${r.profitPartial ? t('Partial — some items have no cost') : t("Sales minus the day's average purchase rate")} />`}
        ${html`<${Kpi} icon="wallet2" tone=${net >= 0 ? 'green' : 'red'} label=${t(afterLabel)} value=${money(net)} sub=${t('Expenses') + ': ' + money(r.expTotal) + (loss ? ' · ' + t('Stock losses') + ': ' + money(loss) : '')} />`}
        ${k('Recoveries', r.recov, 'cash-coin', 'green')}${k('Paid to vendors', r.paidOut, 'send', 'yellow')}</div>
      <div class="grid-2 gap">
        <${Card} title=${t('By item')} pad=${false}><${Table} rows=${r.items.filter((i) => i.recv || i.sold || i.adj)} columns=${[
          { label: t('Item'), render: (i) => nm(i.item) }, { label: t('Bought kg'), num: true, render: (i) => html`<span class="num">${qty(i.recv)}</span>` },
          { label: t('Buy rate'), num: true, render: (i) => html`<span class="num">${i.recvRated ? money(i.recvAmt / i.recvRated) : '—'}</span>` },
          { label: t('Sold kg'), num: true, render: (i) => html`<span class="num">${qty(i.sold)}</span>` },
          { label: t('Sale rate'), num: true, render: (i) => html`<span class="num">${i.sold ? money(i.soldAmt / i.sold) : '—'}</span>` },
          { label: t('Sales'), num: true, render: (i) => html`<${Num} v=${i.soldAmt} />` },
          { label: t('Profit'), num: true, render: (i) => (i.costKnown ? html`<${Num} v=${i.profit} cls=${i.profit < 0 ? 'tx-red' : 'tx-credit'} />` : html`<span class="muted small">${t('no cost')}</span>`) }]} /></${Card}>
        <div>
          <${Card} title=${t('How profit is worked out')}>
            ${row(r.profitPartial ? 'Sales of items with a cost' : 'Sales', knownSales)}
            ${row('Cost of goods sold', -cogs)}
            <div class="kv strong"><span>${t('Sales profit')}</span><b class="num">${money(r.grossProfit)}</b></div>
            ${withLoss && row('Stock losses (mortality, weight loss…)', -loss)}
            ${row('Expenses', -r.expTotal)}
            <div class="kv strong"><span>${t(afterLabel)}</span><b class=${'num ' + (net < 0 ? 'tx-red' : 'tx-credit')}>${money(net)}</b></div>
            ${avgRows.map(([k, v]) => html`<div class="kv sub"><span>${t(k)}</span><span class="num">${v}</span></div>`)}
            ${r.profitPartial && html`<div class="muted small">${t('Partial — some items have no cost')}: ${r.items.filter((i) => !i.costKnown && i.sold > 0).map((i) => nm(i.item)).join('، ')}</div>`}
            <div class="muted small">${t("Cost = that day's average purchase rate from vendors (all receipts of the day). A day with no purchase uses the last day that had one.")}</div></${Card}>
          <${Card} title=${t('Money in and out')}>
            ${row('Recoveries', r.recov)}${Object.keys(r.recovByMethod).map((m) => row('  · ' + nm(Store.method(m)), r.recovByMethod[m], true))}
            ${row('Paid to vendors', -r.paidOut)}${Object.keys(r.paidByMethod).map((m) => row('  · ' + nm(Store.method(m)), -r.paidByMethod[m], true))}
            ${row('Expenses', -r.expTotal)}${Object.keys(r.byCat).map((c) => row('  · ' + nm(Store.category(c)), -r.byCat[c], true))}
            <div class="kv strong"><span>${t('Cash in hand change')}</span><b class="num">${money(r.cashIn - r.cashOut)}</b></div></${Card}>
          ${withLoss && L.rows.length > 0 && html`<${Card} title=${t('Stock losses')}>
            ${L.groups.map((g) => html`<div class="kv"><span>${t(g.group)} <small class="muted num">${qty(-g.qty)} kg</small></span><span class="num tx-debit">${money(g.value)}</span></div>`)}
            <div class="kv strong"><span>${t('Loss at cost')} <small class="muted num">${qty(L.lossQty)} kg</small></span><b class="num tx-debit">${money(L.lossValue)}</b></div>
            <div class="muted small">${t('Not entered as expenses. Taken off net profit because the box above is ticked.')}</div></${Card}>`}
          <${Card} title=${t('Outstanding at period end')}>
            <div class="kv"><span>${t('Total receivable')}</span><b class="num tx-credit">${money(r.receivable)}</b></div>
            <div class="kv"><span>${t('Total payable')}</span><b class="num tx-debit">${money(r.payable)}</b></div></${Card}>
        </div></div>`;
    const rep = {
      title: 'Summary Report', subtitle: periodText,
      kpis: [{ k: 'Sales', v: money(r.sales) }, { k: 'Bought from vendors', v: money(r.purchases) }, { k: 'Sales profit', v: money(r.grossProfit) }, { k: afterLabel, v: money(net) }],
      sections: [
        { title: 'By item', columns: [{ label: 'Item' }, { label: 'Bought kg', num: true }, { label: 'Buy rate', num: true }, { label: 'Sold kg', num: true }, { label: 'Sale rate', num: true }, { label: 'Sales', num: true }, { label: 'Profit', num: true }],
          rows: r.items.filter((i) => i.recv || i.sold).map((i) => [Print.esc(nm(i.item)), qty(i.recv), i.recvRated ? money(i.recvAmt / i.recvRated) : '—', qty(i.sold), i.sold ? money(i.soldAmt / i.sold) : '—', money(i.soldAmt), i.costKnown ? money(i.profit) : '—']) },
        { title: 'Money in and out', columns: [{ label: 'Details' }, { label: 'Amount', num: true }],
          rows: [[t('Recoveries'), money(r.recov)], [t('Stock purchases'), money(r.purchases)], [t('Paid to vendors'), money(r.paidOut)]].concat(Object.keys(r.byCat).map((c) => [t('Expenses') + ' — ' + Print.esc(nm(Store.category(c))), money(r.byCat[c])]))
            .concat([[t('Sales profit'), money(r.grossProfit)]])
            .concat(withLoss ? [[t('Stock losses (mortality, weight loss…)') + (L.rows.length ? ' — ' + qty(L.lossQty) + ' kg' : ''), money(loss)]] : [])
            .concat([[t(afterLabel), money(net)]]).concat(avgRows.map(([k2, v]) => [t(k2), v]))
            .concat([[t('Total receivable'), money(r.receivable)], [t('Total payable'), money(r.payable)]]) },
      ],
    };
    return [body, rep];
  }
  const row = (label, v, sub) => html`<div class=${'kv' + (sub ? ' sub' : '')}><span>${label.startsWith('  · ') ? label : t(label)}</span><span class=${'num ' + (v < 0 ? 'tx-debit' : 'tx-credit')}>${money(v)}</span></div>`;

  function creditView(kind, from, to, periodText) {
    const r = Store.creditList(kind, from, to);
    const isC = kind === 'customer';
    const cols = [t(isC ? 'Customer' : 'Vendor'), t('Previous balance'), t(isC ? 'New credit' : 'New stock'), t(isC ? 'Received' : 'Paid'), t('Closing balance')];
    const body = html`<${Card} pad=${false}><${Table} rows=${r.rows} onRow=${(x) => nav(kind, { id: x.party.id })} empty=${t('Nothing for this period')} columns=${[
      { label: cols[0], render: (x) => html`<b>${nm(x.party)}</b> <small class="muted num">${x.party.code}</small>` }, { label: cols[1], num: true, render: (x) => html`<${Num} v=${x.prev} />` },
      { label: cols[2], num: true, render: (x) => (x.add ? html`<${Num} v=${x.add} cls="tx-debit" />` : '') }, { label: cols[3], num: true, render: (x) => (x.paid ? html`<${Num} v=${x.paid} cls="tx-credit" />` : '') },
      { label: cols[4], num: true, render: (x) => html`<b><${Num} v=${x.closing} /></b>` }]}
      foot=${[t('Grand total'), html`<${Num} v=${r.totals.prev} />`, html`<${Num} v=${r.totals.add} />`, html`<${Num} v=${r.totals.paid} />`, html`<b><${Num} v=${r.totals.closing} /></b>`]} /></${Card}>`;
    const rep = { title: isC ? 'Daily Credit List' : 'Daily Payable List', subtitle: periodText,
      sections: [{ columns: cols.map((c, i) => ({ label: c, num: i > 0 })), rows: r.rows.map((x) => [Print.esc(nm(x.party)), money(x.prev), x.add ? money(x.add) : '', x.paid ? money(x.paid) : '', money(x.closing)]),
        foot: [t('Grand total'), money(r.totals.prev), money(r.totals.add), money(r.totals.paid), money(r.totals.closing)] }] };
    return [body, rep];
  }
  function stockView(from, to, periodText) {
    const r = Store.summary(from, to);
    const cols = ['Item', 'Opening', 'Received', 'Sold', 'Corrections', 'Closing'];
    const body = html`<${Card} pad=${false}><${Table} rows=${r.items} onRow=${(i) => nav('stock-item', { id: i.item.id })} columns=${[
      { label: t('Item'), render: (i) => html`<b>${nm(i.item)}</b>` }, { label: t('Opening'), num: true, render: (i) => html`<span class="num">${qty(i.opening)}</span>` },
      { label: t('Received'), num: true, render: (i) => html`<span class="num tx-credit">${qty(i.recv)}</span>` }, { label: t('Sold'), num: true, render: (i) => html`<span class="num tx-debit">${qty(i.sold)}</span>` },
      { label: t('Corrections'), num: true, render: (i) => html`<span class="num">${qty(i.adj)}</span>` }, { label: t('Closing'), num: true, render: (i) => html`<b class="num">${qty(i.closing)}</b>` }]} /></${Card}>`;
    const rep = { title: 'Stock Summary', subtitle: periodText + ' (kg)', sections: [{ columns: cols.map((c, i) => ({ label: c, num: i > 0 })), rows: r.items.map((i) => [Print.esc(nm(i.item)), qty(i.opening), qty(i.recv), qty(i.sold), qty(i.adj), qty(i.closing)]) }] };
    return [body, rep];
  }
  function lossesView(from, to, periodText) {
    const L = Store.stockLosses(from, to);
    const reason = (r) => (r.group === 'Other' ? (r.a.reason && r.a.reason !== 'Other' ? r.a.reason : t('Other')) : t(r.group));
    const val = (v) => (v == null ? html`<span class="muted small">${t('no cost')}</span>` : html`<${Num} v=${v} />`);
    const body = html`<div class="kpis">
        <${Kpi} icon="heartbreak" tone="red" label=${t('Mortality')} value=${qty(L.mortalityQty) + ' kg'} />
        <${Kpi} icon="box-arrow-down" tone="yellow" label=${t('All stock losses')} value=${qty(L.lossQty) + ' kg'} />
        <${Kpi} icon="cash-stack" tone="red" label=${t('Loss at cost')} value=${money(L.lossValue)} sub=${L.costMissing ? t('Partial — some items have no cost') : t('At average purchase cost')} />
        <${Kpi} icon="list-check" label=${t('Entries')} value=${L.rows.length} /></div>
      <div class="alert alert-yellow"><${Ico} n="info-circle" /> ${t('Losses are not entered as expenses. In the summary, tick "Include mortality & stock corrections" to take them off net profit.')}</div>
      <div class="grid-2 gap">
        <${Card} title=${t('By reason')} pad=${false}><${Table} rows=${L.groups} empty=${t('Nothing for this period')} columns=${[
          { label: t('Reason'), render: (g) => html`<b>${t(g.group)}</b>` }, { label: t('Entries'), num: true, render: (g) => html`<span class="num">${g.count}</span>` },
          { label: t('Quantity'), num: true, render: (g) => html`<b class=${'num ' + (g.qty < 0 ? 'tx-red' : 'tx-credit')}>${qty(g.qty)}</b>` },
          { label: t('Loss at cost'), num: true, render: (g) => html`<${Num} v=${g.value} />` }]} /></${Card}>
        <${Card} title=${t('Entries')} pad=${false}><${Table} limit=${100} rows=${L.rows} onRow=${(r) => nav('stock-item', { id: r.a.itemId })} empty=${t('Nothing for this period')} columns=${[
          { label: t('Date'), render: (r) => html`<span class="num">${dmy(r.a.date)}</span> <small class="muted num">${r.a.time}</small>` }, { label: t('Item'), render: (r) => nm(r.item) },
          { label: t('Reason'), render: reason },
          { label: t('Quantity'), num: true, render: (r) => html`<b class=${'num ' + (r.qty < 0 ? 'tx-red' : 'tx-credit')}>${r.qty > 0 ? '+' : ''}${qty(r.qty)}</b>` },
          { label: t('Loss at cost'), num: true, render: (r) => val(r.value) }]} /></${Card}></div>`;
    const rep = { title: 'Mortality & Stock Corrections', subtitle: periodText,
      kpis: [{ k: 'Mortality', v: qty(L.mortalityQty) + ' kg' }, { k: 'All stock losses', v: qty(L.lossQty) + ' kg' }, { k: 'Loss at cost', v: money(L.lossValue) }],
      sections: [
        { title: 'By reason', columns: [{ label: 'Reason' }, { label: 'Entries', num: true }, { label: 'Quantity', num: true }, { label: 'Loss at cost', num: true }],
          rows: L.groups.map((g) => [t(g.group), g.count, qty(g.qty), money(g.value)]), foot: [t('Total'), L.rows.length, qty(L.groups.reduce((x, g) => x + g.qty, 0)), money(L.groups.reduce((x, g) => x + g.value, 0))] },
        { title: 'Entries', columns: [{ label: 'Date' }, { label: 'Item' }, { label: 'Reason' }, { label: 'Quantity', num: true }, { label: 'Loss at cost', num: true }],
          rows: L.rows.map((r) => [dmy(r.a.date), Print.esc(nm(r.item)), Print.esc(reason(r)), qty(r.qty), r.value == null ? '—' : money(r.value)]) },
      ] };
    return [body, rep];
  }
  function balancesView(kind, to) {
    const list = (kind === 'customer' ? Store.s.customers : Store.s.vendors).map((p) => ({ p, b: Store.balance(kind, p.id, to) })).filter((x) => x.b !== 0).sort((a, b) => b.b - a.b);
    const tot = list.reduce((a, x) => a + x.b, 0);
    const body = html`<${Card} pad=${false}><${Table} rows=${list} onRow=${(x) => nav(kind, { id: x.p.id })} columns=${[
      { label: t('Name'), render: (x) => html`<b>${nm(x.p)}</b>` }, { label: t('Phone'), render: (x) => html`<span class="num">${x.p.phone}</span>` },
      { label: t('Balance'), num: true, render: (x) => html`<b><${Num} v=${x.b} /></b>` }]} foot=${[t('Total'), '', html`<b><${Num} v=${tot} /></b>`]} /></${Card}>`;
    const rep = { title: kind === 'customer' ? 'Receivables' : 'Payables', subtitle: tf('Balances as of {d}', { d: dmy(to) }),
      sections: [{ columns: [{ label: 'Name' }, { label: 'Phone' }, { label: 'Balance', num: true }], rows: list.map((x) => [Print.esc(nm(x.p)), x.p.phone, money(x.b)]), foot: [t('Total'), '', money(tot)] }] };
    return [body, rep];
  }

  Object.assign(Screens, { reports: (p) => html`<${Reports} ...${p} />` });
})();
