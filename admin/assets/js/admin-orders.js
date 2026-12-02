/* =====================================================================
   admin-orders.js  —  logic for admin-orders.html (the Orders page)
   Gets everything from AdminAPI (admin-api.js) and draws it.
   Nothing here knows whether the data is sample data or real.
     AdminAPI.getOrdersSummary(range) -> the 4 number cards, the status donut, recent activity
     AdminAPI.getOrders({ range, status, q, method, page, pageSize }) -> the table + tab counts
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, icon, fmt } = window.Admin, A = window.AdminAPI;
  const RANGES = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days' };
  /* tabs: Paid / Pending look at the PAYMENT status, the others at the FULFILMENT status */
  const TABS = [['all', 'All orders'], ['paid', 'Paid'], ['pending', 'Pending'], ['processing', 'Processing'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];
  const METHODS = ['Paystack', 'Flutterwave', 'Bank Transfer'];
  const PAGE_SIZE = 10;

  let range = '30d', status = 'all', q = '', method = '', page = 1, counts = {}, listToken = 0, sumToken = 0, byId = {};
  try { const s = localStorage.getItem('velantis_admin_range'); if (RANGES[s]) range = s; } catch (e) { }
  /* the Overview's "Needs attention" cards link here with ?status=processing | pending | cancelled */
  try { const s = new URLSearchParams(location.search).get('status'); if (TABS.some(t => t[0] === s)) status = s; } catch (e) { }
  /* the Overview links here with #<order id>: open the list already searched for that order */
  try { const h = decodeURIComponent(location.hash.slice(1)); if (/^VL-/i.test(h)) q = h; } catch (e) { }

  const cls = s => String(s).toLowerCase();
  const time = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  /* ---------- the 4 number cards (same markup as the Overview so the same CSS styles them) ---------- */
  const spark = pts => {
    const max = Math.max(...pts), min = Math.min(...pts), x = i => i * 100 / (pts.length - 1), y = v => 34 - (v - min) / (max - min || 1) * 28;
    const line = pts.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
    return '<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="' + line + 'L100 40L0 40Z" class="spark-a"/><path d="' + line + '" class="spark-l"/></svg>';
  };
  const CLOCK = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const KPI_IC = { orders: () => icon('bag'), sales: () => '<b class="ngn" aria-hidden="true">₦</b>', completed: () => icon('check'), pending: () => CLOCK };
  function kpis(sum) {
    $('#ordKpis').innerHTML = sum.kpis.map(k => {
      const v = k.format === 'currency' ? fmt.naira(k.value) : k.value.toLocaleString('en-US');
      const up = k.delta > 0, flat = k.delta === 0, good = k.invert ? !up : up;   /* "pending" going up is bad news, so it shows red */
      return '<article class="card kpi"><span class="kpi-ic">' + (KPI_IC[k.id] ? KPI_IC[k.id]() : '') + '</span><div class="kpi-b"><h3>' + esc(k.label) + '</h3><p class="kpi-v">' + v + '</p>' +
        '<p class="delta ' + (flat ? 'flat' : good ? 'up' : 'down') + '">' + (flat ? '' : icon(up ? 'up' : 'dn', 'sm')) + '<b>' + (flat ? '0%' : Math.abs(k.delta).toFixed(1) + '%') + '</b><span class="cmp"> ' + esc(sum.compareLabel) + '</span></p></div>' + spark(k.spark) + '</article>';
    }).join('');
  }

  /* ---------- orders by status (donut) ---------- */
  function donut(list) {
    const total = list.reduce((s, x) => s + x.count, 0), r = 54, c = 2 * Math.PI * r, gap = list.filter(x => x.count).length > 1 ? 3 : 0;
    let off = 0, arcs = '';
    list.forEach(s => {
      if (!s.count) return;
      const part = s.count / total * c, len = Math.max(0, part - gap);
      arcs += '<circle cx="70" cy="70" r="' + r + '" class="dn-seg ' + esc(s.id) + '" stroke-dasharray="' + len.toFixed(1) + ' ' + (c - len).toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 70 70)"/>';
      off += part;
    });
    $('#ordDonut').setAttribute('aria-label', 'Orders by status: ' + list.map(s => s.count + ' ' + s.label.toLowerCase()).join(', '));
    $('#ordDonut').innerHTML = '<svg viewBox="0 0 140 140" aria-hidden="true"><circle cx="70" cy="70" r="' + r + '" class="dn-bg"/>' + arcs + '</svg><p><b>' + total + '</b><span>Total</span></p>';
    $('#ordLegend').innerHTML = list.map(s => '<li><i class="' + esc(s.id) + '"></i><span>' + esc(s.label) + '</span><b>' + s.count + '</b><em>(' + (total ? (s.count / total * 100).toFixed(1) : '0.0') + '%)</em></li>').join('');
  }

  /* ---------- recent activity ---------- */
  function activity(list) {
    $('#ordActivity').innerHTML = list.length ? list.map(a => '<li><p>Order <b>#' + esc(a.orderId) + '</b> ' + esc(a.action) + '</p><small>' + fmt.ago(a.time) + '</small></li>').join('') : '<li class="tl-empty">No activity yet.</li>';
  }

  /* ---------- status tabs ---------- */
  function tabs() {
    $('#ordTabs').innerHTML = TABS.map(t => '<button type="button" role="tab" class="o-tab" data-s="' + t[0] + '" aria-selected="' + (t[0] === status) + '" tabindex="' + (t[0] === status ? 0 : -1) + '">' + t[1] +
      '<span class="o-n n-' + t[0] + ((counts[t[0]] ?? 0) ? '' : ' zero') + '">' + (counts[t[0]] ?? 0) + '</span></button>').join('');
  }

  /* ---------- table ---------- */
  const initial = n => (String(n).trim().charAt(0) || '?').toUpperCase();
  const DOTS = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/></svg>';
  function rows(items) {
    $('#ordRows').innerHTML = items.length ? items.map(o => {
      const n = o.items.reduce((s, i) => s + i.qty, 0), first = o.items[0];
      return '<tr>' +
        '<td data-l="Order"><a class="oid" href="/admin/admin-order-details.html?id=' + encodeURIComponent(o.id) + '">#' + esc(o.id) + '</a></td>' +
        '<td data-l="Customer"><span class="o-cust"><span class="o-av" aria-hidden="true">' + esc(initial(o.customer)) + '</span><span class="o-name">' + esc(o.customer) + '</span></span></td>' +
        '<td data-l="Date" class="o-date">' + fmt.date(o.date) + '<span class="o-time"> · ' + time(o.date) + '</span></td>' +
        '<td data-l="Items"><span class="o-items">' + (first ? '<img src="' + esc(first.image) + '" alt="" width="34" height="34" loading="lazy" onerror="this.style.visibility=\'hidden\'">' : '') + '<span>' + n + (n === 1 ? ' item' : ' items') + '</span></span></td>' +
        '<td data-l="Total" class="o-total">' + fmt.naira(o.total) + '</td>' +
        '<td data-l="Payment status"><span class="pill ' + cls(o.paymentStatus) + '">' + esc(o.paymentStatus) + '</span></td>' +
        '<td data-l="Fulfilment"><span class="pill ' + cls(o.fulfilmentStatus) + '">' + esc(o.fulfilmentStatus) + '</span></td>' +
        '<td class="o-act"><a class="o-view" href="/admin/admin-order-details.html?id=' + encodeURIComponent(o.id) + '">View</a>' +
        '<button type="button" class="o-more" data-id="' + esc(o.id) + '" aria-haspopup="true" aria-expanded="false" aria-label="More actions for order ' + esc(o.id) + '">' + DOTS + '</button></td></tr>';
    }).join('') :
      '<tr class="o-empty"><td colspan="8"><p>No orders match your search or filters.</p>' + (q || method || status !== 'all' ? '<button type="button" class="o-reset" id="ordReset">Clear filters</button>' : '') + '</td></tr>';
  }

  /* ---------- pagination ---------- */
  const ARR_L = '<svg class="ic sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>', ARR_R = '<svg class="ic sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
  function pager(total, p, size) {
    const pages = Math.max(1, Math.ceil(total / size)), from = total ? (p - 1) * size + 1 : 0, to = Math.min(total, p * size);
    $('#ordShowing').textContent = total ? 'Showing ' + from + '–' + to + ' of ' + total + ' order' + (total === 1 ? '' : 's') : 'No orders to show';
    const nav = $('#ordPager'); nav.hidden = pages <= 1; if (pages <= 1) { nav.innerHTML = ''; return; }
    const want = [...new Set([1, p - 1, p, p + 1, pages].filter(n => n >= 1 && n <= pages))].sort((a, b) => a - b);
    let html = '<button type="button" class="pg" data-p="' + (p - 1) + '" aria-label="Previous page"' + (p <= 1 ? ' disabled' : '') + '>' + ARR_L + '</button>';
    want.forEach((n, i) => { if (i && n - want[i - 1] > 1) html += '<span class="pg-gap" aria-hidden="true">…</span>'; html += '<button type="button" class="pg pg-num" data-p="' + n + '"' + (n === p ? ' aria-current="page"' : '') + ' aria-label="Page ' + n + '">' + n + '</button>'; });
    html += '<span class="pg-txt">Page ' + p + ' of ' + pages + '</span><button type="button" class="pg" data-p="' + (p + 1) + '" aria-label="Next page"' + (p >= pages ? ' disabled' : '') + '>' + ARR_R + '</button>';
    nav.innerHTML = html;
  }

  /* ---------- loading ---------- */
  async function loadList() {
    const t = ++listToken; document.body.classList.add('loading');
    try {
      const d = await A.getOrders({ range, status, q, method, page, pageSize: PAGE_SIZE });
      if (t !== listToken) return;
      page = d.page; counts = d.counts || {}; byId = Object.fromEntries(d.items.map(o => [o.id, o]));
      $('#ordError').hidden = true; tabs(); rows(d.items); pager(d.total, d.page, d.pageSize);
    } catch (e) { if (t === listToken) $('#ordError').hidden = false; }
    if (t === listToken) document.body.classList.remove('loading');
  }
  async function loadSummary() {
    const t = ++sumToken;
    try {
      const d = await A.getOrdersSummary(range);
      if (t !== sumToken) return;
      kpis(d); donut(d.statusBreakdown); activity(d.activity);
    } catch (e) { if (t === sumToken) $('#ordError').hidden = false; }
  }
  const reloadList = (resetPage = true) => { if (resetPage) page = 1; return loadList(); };

  /* ---------- date range dropdown (our own, same behaviour as the Overview) ---------- */
  function syncRange() {
    $('#ordRangeVal').textContent = RANGES[range];
    document.querySelectorAll('#ordRangeMenu [role=option]').forEach(o => o.setAttribute('aria-selected', o.dataset.v === range));
  }
  function setRange(r) { range = r; syncRange(); try { localStorage.setItem('velantis_admin_range', r); } catch (e) { } page = 1; loadSummary(); loadList(); }
  function rangeMenu() {
    const btn = $('#ordRange'), menu = $('#ordRangeMenu'), opts = [...menu.querySelectorAll('[role=option]')];
    let act = 0;
    const mark = () => { opts.forEach((o, i) => o.classList.toggle('active', i === act)); menu.setAttribute('aria-activedescendant', opts[act].id); };
    const close = back => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
    const open = () => { closePops(); menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); act = Math.max(0, opts.findIndex(o => o.dataset.v === range)); mark(); menu.focus(); };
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
    rangeMenu.close = () => close(false);
  }

  /* ---------- filter panel (payment method) ---------- */
  function filterPanel() {
    const btn = $('#ordFilterBtn'), pop = $('#ordFilter'), chips = $('#ordMethods');
    const draw = () => {
      chips.innerHTML = [''].concat(METHODS).map(m => '<button type="button" class="o-chip" data-m="' + esc(m) + '" aria-pressed="' + (m === method) + '">' + (m || 'All') + '</button>').join('');
      $('#ordFilterN').hidden = !method; btn.classList.toggle('on', !!method);
    };
    draw();
    btn.addEventListener('click', e => { e.stopPropagation(); const was = pop.hidden; closePops(); pop.hidden = !was; btn.setAttribute('aria-expanded', String(was)); });
    pop.addEventListener('click', e => e.stopPropagation());
    chips.addEventListener('click', e => { const c = e.target.closest('.o-chip'); if (!c) return; method = c.dataset.m; draw(); reloadList(); });
    $('#ordFilterClear').addEventListener('click', () => { method = ''; draw(); reloadList(); });
    filterPanel.close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    filterPanel.redraw = draw;
  }

  /* ---------- the floating "..." menu on each row ---------- */
  function rowMenu() {
    const menu = $('#ordMenu'); let from = null;
    const close = () => { menu.hidden = true; if (from) { from.setAttribute('aria-expanded', 'false'); from = null; } };
    rowMenu.close = close;
    $('#ordRows').addEventListener('click', e => {
      const b = e.target.closest('.o-more'); if (!b) return;
      e.stopPropagation();
      if (from === b) return close();
      closePops(); from = b; b.setAttribute('aria-expanded', 'true');
      menu.innerHTML = '<a href="/admin/admin-order-details.html?id=' + encodeURIComponent(b.dataset.id) + '">' + icon('box') + 'View details</a><a href="#" data-soon="Invoices">' + icon('file') + 'Print invoice</a><a href="#" data-act="status" data-id="' + esc(b.dataset.id) + '">' + icon('check') + 'Update status</a>';
      menu.hidden = false;
      const r = b.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
      menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
      menu.style.top = (r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    });
    menu.addEventListener('click', e => {
      e.stopPropagation();
      const s = e.target.closest('[data-act=status]');
      if (s) { e.preventDefault(); close(); openStatus(s.dataset.id); return; }
      if (e.target.closest('a')) close();
    });
  }

  /* "Update status" popup (admin-order-status.js); afterwards the list, tab counts and cards are refreshed */
  function openStatus(id) {
    const o = byId[id];
    if (!o || !window.AdminOrderStatus) return;
    window.AdminOrderStatus.open(o, { onSaved: () => { loadSummary(); reloadList(false); } });
  }

  function closePops() { rangeMenu.close && rangeMenu.close(); filterPanel.close && filterPanel.close(); rowMenu.close && rowMenu.close(); }

  /* ---------- start ---------- */
  async function init() {
    await window.Admin.mount({ page: 'orders' });
    rangeMenu(); filterPanel(); rowMenu();
    $('#ordSearch').value = q;

    $('#ordTabs').addEventListener('click', e => { const b = e.target.closest('.o-tab'); if (b && b.dataset.s !== status) { status = b.dataset.s; reloadList(); } });
    $('#ordTabs').addEventListener('keydown', e => {
      const all = [...document.querySelectorAll('#ordTabs .o-tab')], i = all.indexOf(document.activeElement), k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
      if (i < 0 || k === undefined) return;
      e.preventDefault(); const t = all[(k + all.length) % all.length]; status = t.dataset.s; reloadList().then(() => { const n = document.querySelector('#ordTabs .o-tab[aria-selected=true]'); n && n.focus(); });
    });

    let timer; $('#ordSearch').addEventListener('input', e => { clearTimeout(timer); timer = setTimeout(() => { q = e.target.value.trim(); reloadList(); }, 250); });
    $('#ordPager').addEventListener('click', e => { const b = e.target.closest('.pg'); if (!b || b.disabled) return; page = +b.dataset.p; loadList().then(() => $('#ordTabs').scrollIntoView({ block: 'nearest', behavior: 'smooth' })); });
    $('#ordRows').addEventListener('click', e => { if (e.target.closest('#ordReset')) { q = ''; method = ''; status = 'all'; $('#ordSearch').value = ''; filterPanel.redraw(); reloadList(); } });

    document.addEventListener('click', closePops);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closePops(); });
    addEventListener('resize', () => rowMenu.close()); addEventListener('scroll', () => rowMenu.close(), { passive: true });
    document.querySelector('.table-w').addEventListener('scroll', () => rowMenu.close(), { passive: true });

    loadSummary(); loadList();
  }
  init();
})();