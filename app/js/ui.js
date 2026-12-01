/* Shared UI components (Preact + htm, no build step). */
(function () {
  'use strict';
  const { html, useState, useEffect, useMemo, useRef } = window.htmPreact;
  const { t, tf, nm, money, qty, dmy } = I18N;

  /* re-render on store or language change */
  function useStore() {
    const [, set] = useState(0);
    useEffect(() => { const a = Store.subscribe(() => set((x) => x + 1)); const b = I18N.subscribe(() => set((x) => x + 1)); return () => { a(); b(); }; }, []);
    return Store.s;
  }

  const Ico = ({ n, cls }) => html`<i class=${'bi bi-' + n + (cls ? ' ' + cls : '')} aria-hidden="true"></i>`;
  const Num = ({ v, cls }) => html`<span class=${'num ' + (cls || '')}>${money(v)}</span>`;
  const Qty = ({ v, unit }) => html`<span class="num">${qty(v)}</span>${unit ? html` <small class="muted">${t(unit)}</small>` : ''}`;
  const D = ({ v }) => html`<span class="num">${dmy(v)}</span>`;

  function Btn({ kind = 'default', icon, children, onClick, disabled, type = 'button', title, size, block }) {
    return html`<button type=${type} title=${title} class=${'btn btn-' + kind + (size ? ' btn-' + size : '') + (block ? ' btn-block' : '')} onClick=${onClick} disabled=${disabled}>
      ${icon && html`<${Ico} n=${icon} />`}${children && html`<span>${children}</span>`}</button>`;
  }
  function Field({ label, children, hint, req, span }) {
    return html`<label class=${'field' + (span ? ' span-' + span : '')}><span class="field-l">${label}${req && html`<b class="req">*</b>`}</span>${children}${hint && html`<span class="field-h">${hint}</span>`}</label>`;
  }
  function Badge({ s }) {
    const map = { paid: ['green', 'Paid'], partial: ['yellow', 'Partially paid'], unpaid: ['red', 'Unpaid'], cancelled: ['grey', 'Cancelled'], farm: ['teal', 'Own farm'], active: ['green', 'Active'], inactive: ['grey', 'Inactive'] };
    const [c, l] = map[s] || ['grey', s];
    return html`<span class=${'badge badge-' + c}>${t(l)}</span>`;
  }
  function Side({ v, kind }) {
    if (!v) return html`<span class="badge badge-green">${t('Settled')}</span>`;
    const recv = kind === 'customer' ? v > 0 : v < 0;
    return html`<span class=${'side ' + (recv ? 'side-lena' : 'side-dena')}>${recv ? t('To receive') : t('To pay')}</span>`;
  }

  /* ---------- toasts & dialogs ---------- */
  const toastSubs = new Set(); let tseq = 0;
  function toast(msg, type = 'info', ms) { const x = { id: ++tseq, msg, type }; toastSubs.forEach((f) => f(x)); setTimeout(() => toastSubs.forEach((f) => f({ id: x.id, remove: true })), ms || (type === 'error' ? 6000 : 3500)); }
  function Toasts() {
    const [list, set] = useState([]);
    useEffect(() => { const f = (x) => set((l) => (x.remove ? l.filter((y) => y.id !== x.id) : [...l, x])); toastSubs.add(f); return () => toastSubs.delete(f); }, []);
    const ic = { success: 'check-circle-fill', error: 'x-octagon-fill', warn: 'exclamation-triangle-fill', info: 'info-circle-fill' };
    return html`<div class="toasts">${list.map((x) => html`<div key=${x.id} class=${'toast toast-' + x.type}><${Ico} n=${ic[x.type]} /><span>${x.msg}</span></div>`)}</div>`;
  }
  const dlgSubs = new Set();
  function ask(opts) { return new Promise((resolve) => dlgSubs.forEach((f) => f({ ...opts, resolve }))); }
  const confirmBox = (title, body, opts = {}) => ask({ title, body, ...opts });
  function Dialogs() {
    const [d, set] = useState(null); const [val, setVal] = useState('');
    useEffect(() => { const f = (x) => { setVal(''); set(x); }; dlgSubs.add(f); return () => dlgSubs.delete(f); }, []);
    if (!d) return null;
    const close = (r) => { set(null); d.resolve(r); };
    const ok = () => { if (d.input && d.inputReq && !val.trim()) return; close(d.input ? val.trim() : true); };
    return html`<${Modal} title=${d.title} onClose=${() => close(false)} size="sm" footer=${html`
      <${Btn} kind="ghost" onClick=${() => close(false)}>${t('Back')}</${Btn}>
      <${Btn} kind=${d.danger ? 'danger' : 'primary'} icon=${d.danger ? 'x-circle' : 'check2'} onClick=${ok}>${d.okLabel || t('Confirm')}</${Btn}>`}>
      <div class="dlg-body">${d.body}</div>
      ${d.input && html`<${Field} label=${d.input} req=${d.inputReq}><input class="inp" autoFocus value=${val} onInput=${(e) => setVal(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && ok()} /></${Field}>`}
    </${Modal}>`;
  }

  function Modal({ title, children, footer, onClose, size }) {
    useEffect(() => { const k = (e) => e.key === 'Escape' && onClose && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
    return html`<div class="ovl" onMouseDown=${(e) => e.target === e.currentTarget && onClose && onClose()}>
      <div class=${'modal modal-' + (size || 'md')} role="dialog" aria-modal="true">
        <div class="modal-h"><h3>${title}</h3>${onClose && html`<button class="x" onClick=${onClose} aria-label=${t('Close')}><${Ico} n="x-lg" /></button>`}</div>
        <div class="modal-b">${children}</div>${footer && html`<div class="modal-f">${footer}</div>`}</div></div>`;
  }

  /* ---------- page structure ---------- */
  function Page({ title, icon, sub, actions, children }) {
    return html`<div class="page"><div class="page-h"><div class="page-t">${icon && html`<span class="page-ic"><${Ico} n=${icon} /></span>`}<div><h1>${title}</h1>${sub && html`<div class="muted">${sub}</div>`}</div></div>
      <div class="page-a">${actions}</div></div>${children}</div>`;
  }
  function Card({ title, actions, children, pad = true, cls }) {
    return html`<section class=${'card ' + (cls || '')}>${(title || actions) && html`<div class="card-h"><h2>${title}</h2><div class="card-a">${actions}</div></div>`}<div class=${pad ? 'card-b' : ''}>${children}</div></section>`;
  }
  function Kpi({ label, value, icon, tone, sub, onClick }) {
    return html`<div class=${'kpi kpi-' + (tone || 'brand') + (onClick ? ' clickable' : '')} onClick=${onClick}><div class="kpi-ic"><${Ico} n=${icon} /></div>
      <div><div class="kpi-l">${label}</div><div class="kpi-v num">${value}</div>${sub && html`<div class="kpi-s">${sub}</div>`}</div></div>`;
  }
  function Empty({ icon = 'inbox', text }) { return html`<div class="empty"><${Ico} n=${icon} /><div>${text || t('No records')}</div></div>`; }

  /** columns: [{label, render(row), num, cls}] */
  function Table({ columns, rows, onRow, foot, empty, rowCls, limit }) {
    const [n, setN] = useState(limit || 100000);
    if (!rows.length) return html`<${Empty} text=${empty} />`;
    return html`<div class="tbl-wrap"><table class="tbl"><thead><tr>${columns.map((c) => html`<th class=${(c.num ? 'r ' : '') + (c.cls || '')}>${c.label}</th>`)}</tr></thead>
      <tbody>${rows.slice(0, n).map((r, i) => html`<tr key=${r.id || i} class=${(onRow ? 'clickable ' : '') + (rowCls ? rowCls(r) || '' : '')} onClick=${onRow ? () => onRow(r) : null}>
        ${columns.map((c) => html`<td class=${(c.num ? 'r ' : '') + (c.cls || '')}>${c.render(r, i)}</td>`)}</tr>`)}</tbody>
      ${foot && html`<tfoot><tr>${foot.map((f, i) => html`<td class=${columns[i] && columns[i].num ? 'r' : ''}>${f}</td>`)}</tr></tfoot>`}</table>
      ${rows.length > n && html`<div class="more"><${Btn} kind="ghost" onClick=${() => setN(n + 100)}>${t('Show more')} (${rows.length - n})</${Btn}></div>`}</div>`;
  }

  function Seg({ value, options, onChange }) {
    return html`<div class="seg">${options.map((o) => html`<button type="button" class=${o.value === value ? 'on' : ''} onClick=${() => onChange(o.value)}>${o.icon && html`<${Ico} n=${o.icon} />`}${o.label}</button>`)}</div>`;
  }
  function Search({ value, onInput, placeholder }) {
    return html`<div class="search"><${Ico} n="search" /><input class="inp" value=${value} placeholder=${placeholder || t('Search')} onInput=${(e) => onInput(e.target.value)} /></div>`;
  }
  function DateInp({ value, onChange, max }) { return html`<input type="date" class="inp num" value=${value} max=${max} onChange=${(e) => onChange(e.target.value)} />`; }

  /* Period filter for list screens: Today / 7 days / This month / All / Custom (from–to date).
     The last choice is remembered for each list on this PC (localStorage), so it opens the way it was left. */
  function usePeriod(key, def = 'month') {
    const ls = 'pm.period.' + key;
    const [v, setV] = useState(() => {
      try { const o = JSON.parse(localStorage.getItem(ls) || 'null'); if (o && o.period) return o; } catch (e) { /* ignore */ }
      return { period: def, cFrom: '', cTo: '' };
    });
    const set = (patch) => setV((old) => { const n = { ...old, ...patch }; try { localStorage.setItem(ls, JSON.stringify(n)); } catch (e) { /* ignore */ } return n; });
    let from, to;
    if (v.period === 'custom') { from = v.cFrom || '0000-01-01'; to = v.cTo || '9999-12-31'; } else [from, to] = Util.range(v.period);
    return { period: v.period, cFrom: v.cFrom, cTo: v.cTo, from, to, set };
  }
  function PeriodFilter({ p }) {
    const pick = (period) => {
      if (period !== 'custom') return p.set({ period });
      // Custom starts from the range on screen, so the dates only need a small change
      const today = Store.today(); const [a, b] = p.period === 'all' ? Util.range('month') : [p.from, p.to];
      p.set({ period, cFrom: p.cFrom || a, cTo: p.cTo || (b > today ? today : b) });
    };
    return html`<${Seg} value=${p.period} onChange=${pick} options=${[...Util.periodOptions(), { value: 'custom', label: t('Custom') }]} />
      ${p.period === 'custom' && html`<span class="range"><span class="muted">${t('From')}</span><${DateInp} value=${p.cFrom} onChange=${(x) => p.set({ cFrom: x })} />
        <span class="muted">${t('To')}</span><${DateInp} value=${p.cTo} onChange=${(x) => p.set({ cTo: x })} /></span>`}`;
  }
  /* Bill number range (e.g. #120 to #135) for tallying a run of bills */
  function NoRange({ from, to, onChange, label }) {
    return html`<span class="range"><span class="muted">${label || t('Bill no.')}</span>
      <input class="inp num no-inp" type="number" min="1" placeholder=${t('From')} value=${from} onInput=${(e) => onChange(e.target.value, to)} />
      <span class="muted">–</span><input class="inp num no-inp" type="number" min="1" placeholder=${t('To')} value=${to} onInput=${(e) => onChange(from, e.target.value)} /></span>`;
  }
  const inNoRange = (no, a, b) => (a === '' || +no >= +a) && (b === '' || +no <= +b);

  /* ---------- pickers ---------- */
  function PartyPicker({ kind, value, onChange, onNew, autoFocus }) {
    const s = useStore();
    const list = (kind === 'customer' ? s.customers : s.vendors).filter((p) => p.active || p.id === value);
    const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const ref = useRef();
    useEffect(() => { const f = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f); }, []);
    const sel = list.find((p) => p.id === value);
    const ql = q.toLowerCase();
    const hits = list.filter((p) => !q || [p.name_ur, p.name_en, p.code, p.phone, p.cnic, p.cnic && Util.fmtCnic(p.cnic)].some((x) => (x || '').toLowerCase().includes(ql)));
    // fingerprint: a finger placed while no customer is chosen fills it in (only in the visible tab)
    const bio = kind === 'customer' && window.Bio && Bio.useBio();
    useEffect(() => (kind === 'customer' && !value && window.Bio ? Bio.claim(ref, (id) => { if (!list.some((p) => p.id === id)) return false; onChange(id); return true; }) : undefined), [kind, value, list.length]);
    const scan = async () => { const id = await Bio.scanOnce(); if (id && list.some((p) => p.id === id)) onChange(id); };
    return html`<div class=${'picker' + (bio && bio.state === 'ready' ? ' has-bio' : '')} ref=${ref}>
      ${bio && bio.state === 'ready' && html`<button type="button" class="picker-bio" title=${t('Find by fingerprint')} onClick=${scan}><${Ico} n="fingerprint" /></button>`}
      <button type="button" class=${'inp picker-btn' + (sel ? '' : ' placeholder')} onClick=${() => setOpen(!open)} autoFocus=${autoFocus}>
        ${sel ? html`<span><b>${nm(sel)}</b> <small class="muted num">${sel.code}${sel.phone ? ' · ' + sel.phone : ''}</small></span>` : t(kind === 'customer' ? 'Choose customer' : 'Choose vendor')}<${Ico} n="chevron-down" /></button>
      ${open && html`<div class="picker-pop"><input class="inp" autoFocus placeholder=${t('Search by name, ID or phone')} value=${q} onInput=${(e) => setQ(e.target.value)} />
        <div class="picker-list">${hits.map((p) => { const b = Store.balance(kind, p.id); return html`<button type="button" class=${'picker-opt' + (p.id === value ? ' on' : '')} onClick=${() => { onChange(p.id); setOpen(false); setQ(''); }}>
          <span><b>${nm(p)}</b> <small class="muted num">${p.code}${p.phone ? ' · ' + p.phone : ''}</small>${p.own_farm ? html` <span class="badge badge-teal">${t('Own farm')}</span>` : ''}</span><span class="num muted">${money(b)}</span></button>`; })}
          ${!hits.length && html`<div class="muted pad">${t('No match')}</div>`}</div>
        ${onNew && html`<button type="button" class="picker-new" onClick=${() => { setOpen(false); onNew(q); }}><${Ico} n="plus-circle" /> ${t(kind === 'customer' ? 'Add new customer' : 'Add new vendor')}</button>`}</div>`}
    </div>`;
  }
  function ItemSelect({ value, onChange }) {
    const s = useStore();
    return html`<select class="inp" value=${value} onChange=${(e) => onChange(e.target.value)}><option value="">${t('Choose item')}</option>
      ${s.items.filter((i) => i.active || i.id === value).map((i) => html`<option value=${i.id}>${nm(i)}</option>`)}</select>`;
  }
  function MethodSelect({ value, onChange }) {
    const s = useStore();
    return html`<div class="chips">${s.methods.filter((m) => m.active).map((m) => html`<button type="button" class=${'chip' + (m.id === value ? ' on' : '')} onClick=${() => onChange(m.id)}>${nm(m)}</button>`)}</div>`;
  }

  /* Name in both scripts with Roman Urdu -> Urdu converter */
  function NameFields({ value, onChange, label }) {
    const [busy, setBusy] = useState(false);
    const convert = async () => {
      if (!value.name_en) { toast(t('Type the name in Roman/English first'), 'warn'); return; }
      setBusy(true);
      const r = await Translit.toUrdu(value.name_en);
      setBusy(false);
      onChange({ ...value, name_ur: r.text });
      if (r.mode === 'offline') toast(t('No internet connection — basic offline conversion used. Please check the Urdu spelling.'), 'warn', 6000);
      else toast(t('Converted to Urdu'), 'success');
    };
    return html`<div class="name-pair">
      <${Field} label=${(label || t('Name')) + ' — ' + t('English / Roman')} req><input class="inp" dir="ltr" value=${value.name_en} placeholder="e.g. Javed Iqbal" onInput=${(e) => onChange({ ...value, name_en: e.target.value })} /></${Field}>
      <button type="button" class="conv" onClick=${convert} disabled=${busy} title=${t('Convert Roman to Urdu')}><${Ico} n=${busy ? 'hourglass-split' : 'translate'} /><span>${t('To Urdu')}</span></button>
      <${Field} label=${(label || t('Name')) + ' — ' + t('Urdu')}><input class="inp urdu" dir="rtl" value=${value.name_ur} placeholder="جاوید اقبال" onInput=${(e) => onChange({ ...value, name_ur: e.target.value })} /></${Field}>
    </div>`;
  }

  /* Payment detail fields shared by recoveries, vendor payments and paid-now on bills */
  function PaymentFields({ value, onChange, dir }) {
    const s = useStore();
    const set = (k) => (e) => onChange({ ...value, [k]: e.target ? e.target.value : e });
    const m = Store.method(value.method);
    const nonCash = !m.cash;
    return html`<div class="payf">
      <${Field} label=${t('Payment method')} req span="2"><${MethodSelect} value=${value.method} onChange=${set('method')} /></${Field}>
      ${nonCash && html`<${Field} label=${t(value.method === 'cheque' ? 'Cheque no.' : 'Transaction ID / reference')} req><input class="inp num" dir="ltr" value=${value.ref} onInput=${set('ref')} placeholder="TID…" /></${Field}>`}
      ${nonCash && html`<${Field} label=${t('From account')} hint=${t(dir === 'out' ? 'Our bank / wallet' : "Customer's bank / wallet / number")}><input class="inp" list="pm-accounts" value=${value.fromAcc} onInput=${set('fromAcc')} /></${Field}>`}
      ${nonCash && html`<${Field} label=${t('To account')} hint=${t(dir === 'out' ? "Vendor's bank / wallet / number" : 'Our bank / wallet')}><input class="inp" list="pm-accounts" value=${value.toAcc} onInput=${set('toAcc')} /></${Field}>`}
      <${Field} label=${t('Handled by')} hint=${t(dir === 'out' ? "Vendor's person who collected the payment" : 'Person who brought the payment')}><input class="inp" value=${value.handledBy} onInput=${set('handledBy')} /></${Field}>
      <${Field} label=${t('Paid on behalf of / by')} hint=${t('Third party, if any')}><input class="inp" value=${value.onBehalf} onInput=${set('onBehalf')} /></${Field}>
      <${Field} label=${t('Note')} span="2"><input class="inp" value=${value.note} onInput=${set('note')} /></${Field}>
      <datalist id="pm-accounts">${s.settings.accounts.map((a) => html`<option value=${a} />`)}</datalist>
    </div>`;
  }
  const emptyPayment = () => ({ method: 'cash', ref: '', fromAcc: '', toAcc: '', handledBy: '', onBehalf: '', note: '' });
  /* Payment taken in one or more parts (e.g. 20,000 cash + 20,000 online). Used on bills, recoveries and vendor payments.
   * parts: [{key, amount, method, ref…}]; target: amount the parts should add up to (bill total), 0 when there is none. */
  const newPart = (method) => ({ key: Store.uid(), amount: '', ...emptyPayment(), ...(method ? { method } : {}) });
  const partsTotal = (parts) => Math.round(parts.reduce((a, p) => a + (+p.amount || 0), 0));
  const partsError = (parts) => { for (const p of parts) { if (+p.amount < 0) return t('Enter the amount'); if (+p.amount > 0) { const e = paymentValid(p); if (e) return e; } } return ''; };
  function PayParts({ parts, onChange, dir, target, firstHint, firstQuick }) {
    const setPart = (i, patch) => { const ps = parts.slice(); ps[i] = { ...ps[i], ...patch }; onChange(ps); };
    const restFor = (i) => (target > 0 ? Math.max(0, target - parts.reduce((a, p, j) => a + (j === i ? 0 : +p.amount || 0), 0)) : 0);
    const paid = partsTotal(parts); const filled = parts.filter((p) => +p.amount > 0);
    const add = () => onChange([...parts, { ...newPart(Store.method(parts[parts.length - 1].method).cash ? 'online' : 'cash'), amount: restFor(-1) ? String(restFor(-1)) : '' }]);
    return html`${parts.map((pp, i) => html`<div class=${'pay-part' + (parts.length > 1 ? ' multi' : '')} key=${pp.key}>
        ${parts.length > 1 && html`<div class="pay-part-head"><b>${tf('Payment {n}', { n: i + 1 })} — ${nm(Store.method(pp.method))}</b>
          <button class="icon-btn" title=${t('Remove this payment')} onClick=${() => onChange(parts.filter((_, j) => j !== i))}><${Ico} n="trash3" /></button></div>`}
        <div class="grid-2"><${Field} label=${t('Amount')} req=${!firstHint && i === 0} hint=${i === 0 ? firstHint || '' : ''}><input class="inp num big-num" type="number" min="0" value=${pp.amount} onInput=${(e) => setPart(i, { amount: e.target.value })} /></${Field}>
          <div class="quick">${i === 0 && firstQuick ? firstQuick((v) => setPart(0, { amount: String(v) })) : ''}
            ${target > 0 && restFor(i) > 0 && restFor(i) !== +pp.amount && html`<${Btn} kind="ghost" onClick=${() => setPart(i, { amount: String(restFor(i)) })}>${t(parts.length > 1 ? 'Rest of the bill' : 'Full bill amount')} <span class="num">${money(restFor(i))}</span></${Btn}>`}</div></div>
        ${+pp.amount > 0 && html`<${PaymentFields} dir=${dir} value=${pp} onChange=${(v) => setPart(i, v)} />`}
      </div>`)}
      ${paid > 0 && html`<div class="pay-split-row"><${Btn} kind="ghost" icon="plus-circle" onClick=${add}>${t('Add another payment method')}</${Btn}>
        <span class="muted small">${t('For example part cash, part online. Each part keeps its own method and TID, and all print on one slip.')}</span></div>`}
      ${filled.length > 1 && html`<div class="alert alert-teal"><${Ico} n="cash-stack" /> ${t(dir === 'in' ? 'Received now' : 'Paid now')}: <b class="num">${money(paid)}</b> =
        ${filled.map((pp) => nm(Store.method(pp.method)) + ' ' + money(+pp.amount)).join(' + ')}</div>`}`;
  }
  function paymentValid(p) {
    const m = Store.method(p.method);
    if (!m.cash && !String(p.ref || '').trim()) return t('Enter the transaction ID / reference for non-cash payments');
    return '';
  }

  /* Paper-sized iframe that shrinks to fit its container */
  function FitFrame({ doc, width, auto }) {
    const ref = useRef(); const fr = useRef(); const [z, setZ] = useState(1); const [h, setH] = useState(0);
    useEffect(() => {
      const el = ref.current; if (!el) return;
      const fit = () => setZ(Math.min(1, (el.clientWidth - 32) / width));
      fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
    }, [width]);
    // thermal: the frame is as tall as the bill, shown at the real paper width (no scrollbars eating the width)
    useEffect(() => {
      if (!auto) return;
      let n = 0; const id = setInterval(() => {
        const d = fr.current && fr.current.contentDocument; const rc = d && d.querySelector('.rc');
        if (rc) setH(Math.ceil(rc.getBoundingClientRect().height) + 4);
        if (++n > 12) clearInterval(id); // fonts may change the height while they load
      }, 150);
      return () => clearInterval(id);
    }, [doc, auto]);
    const style = 'width:' + width + 'px;zoom:' + z + (auto && h ? ';height:' + h + 'px' : '');
    return html`<div class="preview-stage" ref=${ref}><iframe ref=${fr} class=${'preview-frame' + (auto ? ' thermal' : '')} style=${style} srcdoc=${doc} scrolling=${auto ? 'no' : undefined} title="preview"></iframe></div>`;
  }

  /* Print preview with print button. Sale invoices: thermal sizes and a per-bill "show balance" choice. */
  function PrintPreview({ type, obj, title, onClose }) {
    useStore();
    const base = Store.s.settings.print[type];
    const [paper, setPaper] = useState(base.paper);
    const [lang, setLang] = useState(base.lang);
    const [showBal, setShowBal] = useState(base.showBalance !== false);
    const [busy, setBusy] = useState(false);
    const isSale = type === 'sale'; const isReceipt = Print.RECEIPTS.includes(type);
    const override = { paper, lang, ...(isReceipt ? { showBalance: showBal } : {}) };
    const doc = Print.build(type, obj, override);
    const cfg = Print.cfgFor(type, override);
    const thermal = Print.isThermal(cfg.paper);
    const papers = ['A4', 'A5', 'A6'].map((p) => ({ value: p, label: p })).concat(isReceipt ? [{ value: 'T80', label: '80 mm' }, { value: 'T58', label: '58 mm' }] : []);
    const run = (fn) => async () => { if (busy) return; setBusy(true); try { await fn(); } finally { setBusy(false); } };
    const pdfName = () => (isSale ? 'Bill-' + obj.no : type === 'report' ? String(obj.title || 'Report') : (title || 'Document')) + (thermal ? '-' + paper.slice(1) + 'mm' : '');
    return html`<${Modal} title=${title || t('Print preview')} onClose=${onClose} size="lg" footer=${html`
      <${Seg} value=${paper} onChange=${setPaper} options=${papers} />
      <${Seg} value=${lang} onChange=${setLang} options=${[{ value: 'ur', label: 'اردو' }, { value: 'en', label: 'English' }, { value: 'both', label: t('Both') }]} />
      ${isReceipt && html`<label class="check"><input type="checkbox" checked=${showBal} onChange=${(e) => setShowBal(e.target.checked)} /> <span>${t(isSale ? 'Show balance on this bill' : 'Show balance')}</span></label>`}
      <span class="grow"></span>
      <${Btn} kind="ghost" onClick=${onClose}>${t('Back')}</${Btn}>
      <${Btn} icon="file-earmark-pdf" onClick=${run(() => Print.savePdf(doc, pdfName()))} disabled=${busy}>${t('Save as PDF')}</${Btn}>
      <${Btn} kind="primary" icon="printer" onClick=${run(() => Print.printHtml(doc, Print.device(cfg)))} disabled=${busy}>${cfg.silent || (thermal && cfg.printMode !== 'driver') ? t('Print now') : t('Print')}</${Btn}>`}>
      ${thermal && html`<div class="muted small" style="text-align:center">${t('Actual size')} — ${paper.slice(1)} mm${cfg.printer ? ' · ' + cfg.printer : ''}</div>`}
      <${FitFrame} doc=${doc} width=${Print.previewWidth(cfg.paper)} auto=${thermal} />
    </${Modal}>`;
  }

  window.UI = { html, useState, useEffect, useMemo, useRef, useStore, Ico, Num, Qty, D, Btn, Field, Badge, Side, toast, confirmBox, ask, Toasts, Dialogs, Modal, Page, Card, Kpi, Empty, Table, Seg, Search, DateInp, usePeriod, PeriodFilter, NoRange, inNoRange, PartyPicker, ItemSelect, MethodSelect, NameFields, PaymentFields, emptyPayment, paymentValid, PayParts, newPart, partsTotal, partsError, PrintPreview, FitFrame };
})();
