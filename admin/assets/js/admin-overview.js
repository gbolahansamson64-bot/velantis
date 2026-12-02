/* =====================================================================
   admin-overview.js  —  logic for admin-home.html (the Overview page)
   Gets all numbers from AdminAPI (admin-api.js) and draws them.
   Nothing here knows whether the data is sample data or real.
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, icon, fmt } = window.Admin, A = window.AdminAPI;
  const RANGES = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days' };
  let range = '30d', data = null, token = 0;
  try { const s = localStorage.getItem('velantis_admin_range'); if (RANGES[s]) range = s; } catch (e) { }

  /* ---------- greeting ---------- */
  async function greeting() {
    const h = new Date().getHours(), me = await A.getAdmin();
    $('#ovGreeting').textContent = 'Good ' + (h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening') + ', ' + me.name + '.';
  }

  /* ---------- KPI cards ---------- */
  const spark = pts => {
    const max = Math.max(...pts), min = Math.min(...pts), x = i => i * 100 / (pts.length - 1), y = v => 34 - (v - min) / (max - min || 1) * 28;
    const line = pts.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
    return '<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="' + line + 'L100 40L0 40Z" class="spark-a"/><path d="' + line + '" class="spark-l"/></svg>';
  };
  const KPI_ICON = { sales: 'bag', orders: 'box', sessions: 'users', conversion: 'percent' };
  function kpis() {
    $('#ovKpis').innerHTML = data.kpis.map(k => {
      const v = k.format === 'currency' ? fmt.naira(k.value) : k.format === 'percent' ? k.value.toFixed(1) + '%' : k.value.toLocaleString('en-US');
      const up = k.delta > 0, flat = k.delta === 0, d = Math.abs(k.delta).toFixed(1) + (k.deltaUnit === 'pts' ? ' pts' : '%');
      return '<article class="card kpi"><span class="kpi-ic">' + icon(KPI_ICON[k.id]) + '</span><div class="kpi-b"><h3>' + k.label + '</h3><p class="kpi-v">' + v + '</p>' +
        '<p class="delta ' + (flat ? 'flat' : up ? 'up' : 'down') + '">' + (flat ? '' : icon(up ? 'up' : 'dn', 'sm')) + '<b>' + (flat ? '0%' : d) + '</b><span class="cmp"> ' + data.compareLabel + '</span></p></div>' + spark(k.spark) + '</article>';
    }).join('');
  }

  /* ---------- sales chart (hand-drawn SVG, no library) ---------- */
  function smooth(p) {
    let d = 'M' + p[0][0] + ' ' + p[0][1];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c, lo = Math.min(b[1], c[1]), hi = Math.max(b[1], c[1]);
      const y1 = Math.min(hi, Math.max(lo, b[1] + (c[1] - a[1]) / 6)), y2 = Math.min(hi, Math.max(lo, c[1] - (e[1] - b[1]) / 6));
      d += 'C' + (b[0] + (c[0] - a[0]) / 6).toFixed(1) + ' ' + y1.toFixed(1) + ' ' + (c[0] - (e[0] - b[0]) / 6).toFixed(1) + ' ' + y2.toFixed(1) + ' ' + c[0].toFixed(1) + ' ' + c[1].toFixed(1);
    }
    return d;
  }
  function chart() {
    const host = $('#ovChart'), { current: cur, previous: prev } = data.sales, n = cur.length, W = Math.max(280, host.clientWidth), H = W < 520 ? 240 : 335;
    const m = { l: W < 520 ? 46 : 56, r: 14, t: 12, b: 28 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    const max = Math.max(...cur.map(p => p.v), ...prev.map(p => p.v)), raw = max / 4, pw = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map(f => f * pw).find(s => s >= raw), top = Math.ceil(max / step) * step;
    const X = i => m.l + i * iw / (n - 1), Y = v => m.t + ih - v / top * ih, lab = t => data.unit === 'hour' ? fmt.hour(t) : fmt.short(t);
    const pc = cur.map((p, i) => [X(i), Y(p.v)]), pp = prev.map((p, i) => [X(i), Y(p.v)]);
    let g = '';
    for (let v = 0; v <= top + 1; v += step) g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="gl"/><text x="' + (m.l - 10) + '" y="' + (Y(v) + 4) + '" text-anchor="end" class="ax">' + fmt.compact(v) + '</text>';
    const ticks = Math.min(n, W < 520 ? 3 : 7); const idx = [...new Set(Array.from({ length: ticks }, (_, k) => Math.round(k * (n - 1) / (ticks - 1))))];
    g += idx.map(i => '<text x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="' + (i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle') + '" class="ax">' + lab(cur[i].t) + '</text>').join('');
    host.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true"><defs><linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".12"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>' +
      (W < 520 ? '<linearGradient id="gFadeH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000"/><stop offset=".07" stop-color="#fff"/><stop offset=".93" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="mFade" maskUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '"><rect x="' + m.l + '" y="0" width="' + iw + '" height="' + H + '" fill="url(#gFadeH)"/></mask>' : '') + '</defs>' + g +
      '<path d="' + smooth(pc) + 'L' + X(n - 1) + ' ' + Y(0) + 'L' + X(0) + ' ' + Y(0) + 'Z" fill="url(#gArea)"' + (W < 520 ? ' mask="url(#mFade)"' : '') + '/><path d="' + smooth(pp) + '" class="l-prev"/><path d="' + smooth(pc) + '" class="l-cur"/>' +
      '<line id="chX" class="cross" y1="' + m.t + '" y2="' + (m.t + ih) + '" hidden/><circle id="chP" r="4" class="pt-prev" hidden/><circle id="chC" r="5" class="pt-cur" hidden/></svg><div class="tip" id="chTip" hidden></div>';
    const tip = $('#chTip'), X1 = $('#chX'), C = $('#chC'), P1 = $('#chP');
    host.tabIndex = 0; host.setAttribute('role', 'img');
    host.setAttribute('aria-label', 'Sales chart for ' + RANGES[range].toLowerCase() + ': total ' + fmt.naira(cur.reduce((s, p) => s + p.v, 0)) + '. Use the arrow keys to read each point.');
    const show = i => {
      i = Math.max(0, Math.min(n - 1, i)); X1.setAttribute('x1', X(i)); X1.setAttribute('x2', X(i)); C.setAttribute('cx', X(i)); C.setAttribute('cy', Y(cur[i].v)); P1.setAttribute('cx', X(i)); P1.setAttribute('cy', Y(prev[i].v));
      [X1, C, P1].forEach(e => e.removeAttribute('hidden'));
      tip.innerHTML = '<b>' + (data.unit === 'hour' ? fmt.hour(cur[i].t) : fmt.short(cur[i].t)) + ' • ' + fmt.naira(cur[i].v) + '</b><span>Previous: ' + fmt.naira(prev[i].v) + '</span>'; tip.hidden = false;
      const w = tip.offsetWidth; tip.style.left = Math.min(W - w / 2 - 4, Math.max(w / 2 + 4, X(i))) + 'px'; tip.style.top = Math.max(0, Y(cur[i].v) - 14) + 'px'; host.dataset.i = i;
    };
    const hide = () => { tip.hidden = true;[X1, C, P1].forEach(e => e.setAttribute('hidden', '')); };
    host.onpointermove = e => show(Math.round((e.clientX - host.getBoundingClientRect().left - m.l) / iw * (n - 1)));
    host.onpointerleave = hide; host.onblur = hide;
    host.onkeydown = e => { const i = +(host.dataset.i || n - 1), k = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key]; if (k !== undefined) { e.preventDefault(); show(k); } };
    host.onfocus = () => show(+(host.dataset.i || n - 1));
  }

  /* ---------- live visitors (TEMPORARY sample values until real tracking exists) ---------- */
  function live(v) {
    $('#ovLiveN').textContent = v.current; const vn = $('#ovVisN'); if (vn) vn.textContent = v.current;
    const max = Math.max(...v.bars);
    $('#ovLiveBars').innerHTML = v.bars.map(b => '<i style="height:' + Math.round(b / max * 100) + '%"></i>').join('');
    $('#ovLocs').innerHTML = v.locations.map(l => '<li>' + icon('pin', 'sm') + '<span>' + esc(l.name) + '</span><b>' + l.pct + '%</b></li>').join('');
    $('#ovActivity').innerHTML = v.activity.map(a => '<li><span>' + esc(a.label) + '</span><b>' + a.n + '</b></li>').join('');
  }

  /* ---------- mobile "needs attention" band (shown only on phones) ----------
     Uses data.attention from the API when it exists; until then it counts the recent orders list. */
  const AT_IC = {
    fulfil: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    pay: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    cancel: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>'
  };
  function attention() {
    const o = data.recentOrders || [], a = data.attention || {}, n = (re, k) => o.filter(x => re.test(x[k])).length;
    const items = [   /* [icon, count, label, Orders-page tab to open] */
      ['fulfil', a.toFulfil ?? n(/^(pending|processing)$/i, 'fulfilmentStatus'), 'Orders to fulfil', 'processing'],
      ['pay', a.pendingPayments ?? n(/^pending$/i, 'paymentStatus'), 'Payments pending', 'pending'],
      ['cancel', a.cancelled ?? n(/^cancelled$/i, 'fulfilmentStatus'), 'Cancelled orders', 'cancelled']
    ];
    $('#ovAttn').innerHTML = items.map(i => '<li><a href="/admin/admin-orders.html?status=' + i[3] + '"><b><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + AT_IC[i[0]] + '</svg>' + i[1] + '</b><span>' + i[2] + '</span></a></li>').join('');
  }

  /* ---------- recent orders ---------- */
  const cls = s => s.toLowerCase();
  function orders() {
    $('#ovOrders').innerHTML = data.recentOrders.map(o => '<tr><td data-l="Order"><a class="oid" href="/admin/admin-order-details.html?id=' + encodeURIComponent(o.id) + '">#' + esc(o.id) + '</a></td><td data-l="Customer">' + esc(o.customer) + '</td><td data-l="Date">' + fmt.date(o.date) + '</td><td data-l="Payment">' + esc(o.paymentMethod) +
      '</td><td data-l="Payment status"><span class="pill ' + cls(o.paymentStatus) + '">' + o.paymentStatus + '</span></td><td data-l="Fulfilment"><span class="pill ' + cls(o.fulfilmentStatus) + '">' + o.fulfilmentStatus + '</span></td><td data-l="Total" class="num">' + fmt.naira(o.total) + '</td></tr>').join('');
    syncMore('orders', data.recentOrders.length);
  }

  /* ---------- "Show more / Show less" for lists (Recent orders + Top products) ----------
     Only the first SHOWN rows are visible until the card is opened (.open on the card; see admin.css). */
  const MORE = {}, phone = window.matchMedia('(max-width:760px)');   /* phone: orders show 4 first, everything else 5 */
  function addMore(key, titleSel, listId, shown) {
    const card = $(titleSel).closest('.card'), b = document.createElement('button');
    b.type = 'button'; b.className = 'ov-more'; b.hidden = true; b.setAttribute('aria-controls', listId);
    card.classList.add('has-more'); card.appendChild(b);
    const m = MORE[key] = { card, b, open: false, n: 0, shown };
    b.addEventListener('click', () => {
      m.open = !m.open; syncMore(key);
      if (!m.open && card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }
  function syncMore(key, n) {
    const m = MORE[key]; if (!m) return;
    if (n !== undefined) m.n = n;
    const extra = m.n - m.shown();
    m.b.hidden = extra <= 0;
    m.card.classList.toggle('open', m.open);
    m.b.setAttribute('aria-expanded', m.open);
    m.b.innerHTML = '<span>' + (m.open ? 'Show less' : 'Show more') + '</span>' + (m.open ? '' : '<em>' + extra + ' more</em>') +
      '<svg class="ic sm chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  }

  /* ---------- top products ---------- */
  function products() {
    $('#ovProducts').innerHTML = data.topProducts.map(p => '<li><a href="/admin/admin-products.html#' + p.id + '" data-soon="Product details"><img src="' + esc(p.image) + '" alt="" width="48" height="48" loading="lazy" onerror="this.style.visibility=\'hidden\'"><span class="tp-n"><b>' + esc(p.name) + '</b><small>' + p.unitsSold + ' sold</small></span><span class="tp-r"><b>' + fmt.naira(p.revenue) + '</b><em class="' + (p.change >= 0 ? 'up' : 'down') + '">' + icon(p.change >= 0 ? 'up' : 'dn', 'sm') + Math.abs(p.change) + '%</em></span></a></li>').join('');
    syncMore('products', data.topProducts.length);
  }

  /* ---------- low stock (watches running out; fewest left first) ---------- */
  function stock() {
    const l = data.lowStock || [];
    $('#ovStock').innerHTML = l.length ? l.map(p => {
      const out = p.stock <= 0, cls = out ? 'out' : p.stock <= 2 ? 'crit' : 'low';
      return '<li><a href="/admin/admin-products.html#' + esc(String(p.id)) + '" data-soon="Product details"><img src="' + esc(p.image) + '" alt="" width="48" height="48" loading="lazy" onerror="this.style.visibility=\'hidden\'"><span class="stk-n"><b>' + esc(p.name) + '</b><small>' + fmt.naira(p.price) + '</small></span><span class="stk-b ' + cls + '">' + (out ? 'Out of stock' : p.stock + ' left') + '</span></a></li>';
    }).join('') : '<li class="stk-empty">All products are well stocked.</li>';
    syncMore('stock', l.length);
  }

  /* ---------- store health ---------- */
  function health() {
    const l = data.storeHealth, done = l.filter(x => x.done).length, pct = Math.round(done / l.length * 100), c = 2 * Math.PI * 38;
    $('#ovRing').innerHTML = '<svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="38" class="r-bg"/><circle cx="44" cy="44" r="38" class="r-fg" stroke-dasharray="' + (c * pct / 100).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 44 44)"/></svg><b>' + pct + '%</b>';
    $('#ovHealthMsg').innerHTML = '<b>' + (pct >= 90 ? 'Your store is in great shape!' : pct >= 60 ? 'Nearly ready to sell.' : 'A few things to set up.') + '</b><span>' + (l.length - done) + ' step' + (l.length - done === 1 ? '' : 's') + ' left</span>';
    $('#ovHealth').innerHTML = l.map(x => '<li class="' + (x.done ? 'done' : '') + '"><span class="hc">' + (x.done ? icon('check') : '') + '</span><span>' + esc(x.label) + (x.done ? '' : '<small>' + esc(x.hint || 'Pending') + '</small>') + '</span></li>').join('');
  }

  /* ---------- range handling ---------- */
  async function load() {
    const t = ++token; document.body.classList.add('loading');
    try { const d = await A.getOverview(range); if (t !== token) return; data = d; }
    catch (e) { $('#ovError').hidden = false; document.body.classList.remove('loading'); return; }
    $('#ovError').hidden = true; kpis(); chart(); attention(); orders(); products(); health(); stock(); document.body.classList.remove('loading');
    syncRange(); document.querySelectorAll('#ovSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === range));
    $('#ovChartSub').textContent = RANGES[range];
  }
  function setRange(r) { range = r; syncRange(); try { localStorage.setItem('velantis_admin_range', r); } catch (e) { } load(); }

  /* ---------- our own date-range dropdown (replaces the browser select) ---------- */
  function syncRange() {
    $('#ovRangeVal').textContent = RANGES[range];
    document.querySelectorAll('#ovRangeMenu [role=option]').forEach(o => o.setAttribute('aria-selected', o.dataset.v === range));
  }
  function rangeMenu() {
    const btn = $('#ovRange'), menu = $('#ovRangeMenu'), opts = [...menu.querySelectorAll('[role=option]')];
    let act = 0;
    const mark = () => { opts.forEach((o, i) => o.classList.toggle('active', i === act)); menu.setAttribute('aria-activedescendant', opts[act].id); };
    const close = back => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
    const open = () => { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); act = Math.max(0, opts.findIndex(o => o.dataset.v === range)); mark(); menu.focus(); };
    const pick = i => { close(true); if (opts[i].dataset.v !== range) setRange(opts[i].dataset.v); };
    syncRange();
    btn.addEventListener('click', () => menu.hidden ? open() : close(true));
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
    document.addEventListener('click', e => { if (!menu.hidden && !e.target.closest('#ovRangeDd')) close(false); });
  }

  async function init() {
    await window.Admin.mount({ page: 'overview' });
    greeting();
    rangeMenu();
    addMore('orders', '#hOrders', 'ovOrders', () => phone.matches ? 4 : 5);
    addMore('products', '#hTop', 'ovProducts', () => 5);
    addMore('stock', '#hStock', 'ovStock', () => 4);
    phone.addEventListener('change', () => syncMore('orders'));
    $('#ovSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setRange(b.dataset.r); });
    let w = 0; new ResizeObserver(() => { const n = $('#ovChart').clientWidth; if (data && n && n !== w) { w = n; chart(); } }).observe($('#ovChart'));
    const refreshLive = () => A.getLiveVisitors().then(live).catch(() => { });
    refreshLive(); setInterval(refreshLive, 8000);
    load();
  }
  init();
})();