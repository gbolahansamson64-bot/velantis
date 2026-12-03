/* =====================================================================
   admin-reports.js  —  logic for admin-reports.html (the Sales report)
   Gets everything from AdminAPI (admin-api.js) and draws it. Nothing here
   knows whether the data is sample data or real.
     AdminAPI.getSalesReport(range) -> numbers, payment status, payment methods, best sellers, every order
   "Download CSV" and "Print / Save as PDF" are built in the browser from that same answer,
   so the file always matches what is on the screen.
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, icon, fmt, toast } = window.Admin, A = window.AdminAPI;
  const RANGES = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days' };

  let range = '30d', data = null, token = 0;
  try { const s = localStorage.getItem('velantis_admin_range'); if (RANGES[s]) range = s; } catch (e) { }

  const pill = s => '<span class="pill ' + esc(String(s).toLowerCase()) + '">' + esc(s) + '</span>';
  const word = (n, w) => n.toLocaleString('en-US') + ' ' + w + (n === 1 ? '' : 's');
  const pad = n => String(n).padStart(2, '0');
  const stamp = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  /* ---------- the 4 number cards (same markup as the other pages so the same CSS styles them) ---------- */
  function kpis(d) {
    const s = d.summary, card = (ic, label, value, sub) => '<article class="card kpi"><span class="kpi-ic">' + icon(ic) + '</span><div class="kpi-b"><h3>' + label + '</h3><p class="kpi-v">' + value + '</p><p class="rp-sub">' + sub + '</p></div></article>';
    $('#rpKpis').innerHTML =
      card('chart', 'Total sales', fmt.naira(s.totalSales), 'From ' + word(s.paidOrders, 'paid order')) +
      card('bag', 'Orders', s.orders.toLocaleString('en-US'), 'Placed in this period') +
      card('tag', 'Average order', fmt.naira(s.averageOrder), 'Per paid order') +
      card('pulse', 'Awaiting payment', fmt.naira(s.pendingAmount), word(s.pendingOrders, 'order'));
  }

  /* ---------- payment status / payment method tables ---------- */
  function status(d) {
    $('#rpStatus').innerHTML = d.byStatus.map(r => '<tr><td>' + pill(r.label) + '</td><td class="r">' + r.orders.toLocaleString('en-US') + '</td><td class="r">' + fmt.naira(r.amount) + '</td></tr>').join('');
  }
  function methods(d) {
    $('#rpMethod').innerHTML = d.byMethod.length ? d.byMethod.map(r => '<tr><td>' + esc(r.label) + '</td><td class="r">' + r.orders.toLocaleString('en-US') + '</td><td class="r">' + fmt.naira(r.amount) + '</td></tr>').join('') : '<tr><td colspan="3" class="rp-none">No paid orders in this period.</td></tr>';
  }

  /* ---------- best sellers ---------- */
  function products(d) {
    $('#rpTop').innerHTML = d.topProducts.length ? d.topProducts.map(p =>
      '<li><a href="/admin/admin-products.html#VL-' + (1000 + p.id) + '"><img src="' + esc(p.image) + '" alt="" width="48" height="48" loading="lazy"><span class="tp-n"><b>' + esc(p.name) + '</b><small>' + word(p.unitsSold, 'unit') + ' sold</small></span><span class="tp-r"><b>' + fmt.naira(p.revenue) + '</b></span></a></li>').join('') : '<li class="rp-none">No sales in this period yet.</li>';
  }

  /* ---------- every order in the period ---------- */
  function orders(d) {
    $('#rpCount').textContent = word(d.orders.length, 'order');
    const sum = d.orders.reduce((t, o) => t + o.total, 0);
    $('#rpRows').innerHTML = d.orders.length ? d.orders.map(o =>
      '<tr><td><a href="/admin/admin-order-details.html?id=' + encodeURIComponent(o.id) + '">#' + esc(o.id) + '</a></td><td>' + fmt.date(o.date) + '</td><td>' + esc(o.customer) + '</td><td>' + esc(o.paymentMethod) + '</td><td>' + pill(o.paymentStatus) + '</td><td>' + pill(o.fulfilmentStatus) + '</td><td class="r">' + fmt.naira(o.total) + '</td></tr>').join('') +
      '<tr><td colspan="6" class="rp-total">All orders listed</td><td class="r rp-total">' + fmt.naira(sum) + '</td></tr>' :
      '<tr class="rp-empty"><td colspan="7">No orders in this period.</td></tr>';
  }

  /* ---------- download CSV (opens in Excel / Google Sheets) ---------- */
  const cell = v => '"' + String(v).replace(/"/g, '""') + '"';
  function csv(d) {
    const head = ['Order', 'Date', 'Customer', 'Items', 'Payment method', 'Payment status', 'Fulfilment status', 'Total (NGN)'];
    const rows = d.orders.map(o => [o.id, stamp(o.date), o.customer, o.items.map(i => i.name + ' x' + i.qty).join('; '), o.paymentMethod, o.paymentStatus, o.fulfilmentStatus, Math.round(o.total)]);
    return '\ufeff' + [head].concat(rows).map(r => r.map(cell).join(',')).join('\r\n');
  }
  function download() {
    if (!data) return;
    const name = 'velantis-sales-report-' + range + '-' + stamp(Date.now()).slice(0, 10) + '.csv';
    const url = URL.createObjectURL(new Blob([csv(data)], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Sales report downloaded');
  }

  /* ---------- loading ---------- */
  const buttons = on => { $('#rpCsv').disabled = !on; $('#rpPrint').disabled = !on; };
  function period(d) {
    const span = RANGES[range] + ' · ' + fmt.date(d.from) + ' – ' + fmt.date(d.to);
    $('#rpPeriod').textContent = span;
    $('#rpPrintRange').textContent = span + ' · Created ' + fmt.date(Date.now());
  }
  async function load() {
    const t = ++token; document.body.classList.add('loading');
    try {
      const d = await A.getSalesReport(range);
      if (t !== token) return;
      data = d; $('#rpError').hidden = true;
      period(d); kpis(d); status(d); methods(d); products(d); orders(d); buttons(true);
    } catch (e) { if (t === token) { $('#rpError').hidden = false; buttons(false); } }
    if (t === token) document.body.classList.remove('loading');
  }

  /* ---------- date range dropdown (our own, same behaviour as the other pages) ---------- */
  function syncRange() {
    $('#rpRangeVal').textContent = RANGES[range];
    document.querySelectorAll('#rpRangeMenu [role=option]').forEach(o => o.setAttribute('aria-selected', o.dataset.v === range));
  }
  function setRange(r) { range = r; syncRange(); try { localStorage.setItem('velantis_admin_range', r); } catch (e) { } load(); }
  function rangeMenu() {
    const btn = $('#rpRange'), menu = $('#rpRangeMenu'), opts = [...menu.querySelectorAll('[role=option]')];
    let act = 0;
    const mark = () => { opts.forEach((o, i) => o.classList.toggle('active', i === act)); menu.setAttribute('aria-activedescendant', opts[act].id); };
    const close = back => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
    const open = () => { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); act = Math.max(0, opts.findIndex(o => o.dataset.v === range)); mark(); menu.focus(); };
    const pick = i => { close(true); if (opts[i].dataset.v !== range) setRange(opts[i].dataset.v); };
    syncRange();
    btn.addEventListener('click', e => { e.stopPropagation(); menu.hidden ? open() : close(true); });
    btn.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } });
    opts.forEach((o, i) => { o.addEventListener('click', () => pick(i)); o.addEventListener('pointermove', () => { act = i; mark(); }); });
    menu.addEventListener('keydown', e => {
      const k = e.key;
      if (k === 'ArrowDown') act = Math.min(opts.length - 1, act + 1);
      else if (k === 'ArrowUp') act = Math.max(0, act - 1);
      else if (k === 'Home') act = 0;
      else if (k === 'End') act = opts.length - 1;
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(act); return; }
      else if (k === 'Escape') { e.preventDefault(); close(true); return; }
      else if (k === 'Tab') { close(false); return; }
      else return;
      e.preventDefault(); mark();
    });
    menu.addEventListener('click', e => e.stopPropagation());
    document.addEventListener('click', () => close(false));
  }

  /* ---------- start ---------- */
  async function init() {
    await window.Admin.mount({ page: 'reports' });
    rangeMenu();
    $('#rpCsv').addEventListener('click', download);
    $('#rpPrint').addEventListener('click', () => window.print());
    load();
  }
  init();
})();