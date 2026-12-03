/* =====================================================================
   admin-customers.js  —  logic for admin-customers.html (the Customers page)
   Gets everything from AdminAPI (admin-api.js) and draws it.
   Nothing here knows whether the data is sample data or real.
     AdminAPI.getCustomersSummary(range) -> the 4 number cards, the growth chart, the top customers
     AdminAPI.getCustomers({ status, q, sort, page, pageSize }) -> the table + tab counts
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, icon, fmt, toast } = window.Admin, A = window.AdminAPI;
  const RANGES = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days' };
  const TABS = [['all', 'All customers'], ['active', 'Active'], ['inactive', 'Inactive'], ['new', 'New']];
  const SORTS = [['recent', 'Latest order'], ['spent', 'Highest spent'], ['orders', 'Most orders'], ['name', 'Name A–Z']];
  const PILL = { Active: 'delivered', New: 'shipped', Inactive: 'cancelled' };   /* reuse the existing green / blue / red pills */
  const PAGE_SIZE = 8;

  let range = '30d', status = 'all', q = '', sort = 'recent', view = 'list', page = 1, counts = {}, listToken = 0, sumToken = 0, byId = {};
  const picked = new Set();
  try { const s = localStorage.getItem('velantis_admin_range'); if (RANGES[s]) range = s; } catch (e) { }
  try { const s = new URLSearchParams(location.search).get('status'); if (TABS.some(t => t[0] === s)) status = s; } catch (e) { }

  const svg = (p, c) => '<svg class="ic' + (c ? ' ' + c : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';
  const DOTS = svg('<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>');
  const ARR_L = svg('<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>', 'sm'), ARR_R = svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>', 'sm');
  const TRASH = svg('<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="m19 6-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>');
  const USERX = svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m17 8 5 5M22 8l-5 5"/>');
  const KPI_IC = { total: () => icon('users'), new: () => icon('bag'), active: () => icon('check'), inactive: () => USERX };
  const initial = n => (String(n).trim().charAt(0) || '?').toUpperCase();
  const word = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  /* ---------- the 4 number cards (same markup as the Overview so the same CSS styles them) ---------- */
  const spark = pts => {
    const max = Math.max(...pts), min = Math.min(...pts), x = i => i * 100 / (pts.length - 1), y = v => 34 - (v - min) / (max - min || 1) * 28;
    const line = pts.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
    return '<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="' + line + 'L100 40L0 40Z" class="spark-a"/><path d="' + line + '" class="spark-l"/></svg>';
  };
  function kpis(sum) {
    $('#cuKpis').innerHTML = sum.kpis.map(k => {
      const up = k.delta > 0, flat = k.delta === 0, good = k.invert ? !up : up;   /* "inactive" going up is bad news, so it shows red */
      return '<article class="card kpi"><span class="kpi-ic">' + (KPI_IC[k.id] ? KPI_IC[k.id]() : '') + '</span><div class="kpi-b"><h3>' + esc(k.label) + '</h3><p class="kpi-v">' + k.value.toLocaleString('en-US') + '</p>' +
        '<p class="delta ' + (flat ? 'flat' : good ? 'up' : 'down') + '">' + (flat ? '' : icon(up ? 'up' : 'dn', 'sm')) + '<b>' + (flat ? '0%' : Math.abs(k.delta).toFixed(1) + '%') + '</b><span class="cmp"> ' + esc(sum.compareLabel) + '</span></p></div>' + (k.spark ? spark(k.spark) : '') + '</article>';
    }).join('');
  }

  /* ---------- customer growth chart (drawn as one SVG, colours come from the theme variables) ---------- */
  function growth(pts, unit, label) {
    $('#cuGrowSub').textContent = label;
    const box = $('#cuChart');
    if (!pts || pts.length < 2) { box.innerHTML = '<p class="cu-none">No data for this period yet.</p>'; return; }
    const W = 640, H = 250, L = 44, R = 14, T = 14, B = 32, max = Math.max(...pts.map(p => p.v), 1);
    const raw = max / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), nn = raw / mag, step = Math.max(1, (nn <= 1 ? 1 : nn <= 2 ? 2 : nn <= 5 ? 5 : 10) * mag), top = Math.ceil(max / step) * step;
    const x = i => L + i * (W - L - R) / (pts.length - 1), y = v => T + (H - T - B) * (1 - v / top);
    let g = '';
    for (let v = 0; v <= top; v += step) g += '<line class="cu-gridl" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/><text class="cu-ax" x="' + (L - 8) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + v.toLocaleString('en-US') + '</text>';
    const labelAt = [0, 1, 2, 3, 4].map(j => Math.round(j * (pts.length - 1) / 4));
    labelAt.forEach((i, j) => { g += '<text class="cu-ax" x="' + x(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + (j === 0 ? 'start' : j === 4 ? 'end' : 'middle') + '">' + (unit === 'hour' ? fmt.hour(pts[i].t) : fmt.short(pts[i].t)) + '</text>'; });
    const line = pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1)).join('');
    const dots = pts.length <= 31 ? pts.map((p, i) => '<circle class="cu-dot" cx="' + x(i).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="3.5"/>').join('') : '';
    box.setAttribute('aria-label', 'Customer growth: ' + pts[0].v + ' customers at the start, ' + pts[pts.length - 1].v + ' at the end');
    box.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + g + '<path class="cu-area" d="' + line + 'L' + x(pts.length - 1).toFixed(1) + ' ' + y(0) + 'L' + L + ' ' + y(0) + 'Z"/><path class="cu-line" d="' + line + '"/>' + dots + '</svg>';
  }

  /* ---------- rank medals (1 gold, 2 silver, 3 bronze): a laurel wreath around a metal ring, drawn as SVG ---------- */
  const MEDAL = {
    1: { ring: ['#fff1b8', '#f0b43c', '#9a5a10'], num: ['#fff6cf', '#f2b441'], wreath: ['#ffd877', '#b8761a'], face: '#2b1c09' },
    2: { ring: ['#ffffff', '#b4bac2', '#6a7078'], num: ['#ffffff', '#b9bfc7'], wreath: ['#e4e8ec', '#7d838b'], face: '#222427' },
    3: { ring: ['#f6bd98', '#c8733f', '#78391a'], num: ['#f9cfae', '#c9763f'], wreath: ['#e3946a', '#86421f'], face: '#2a1c15' }
  };
  function laurel(side, fill) {
    let s = '';
    for (let k = 0; k < 7; k++) {
      const th = (24 + k * 19) * Math.PI / 180, R = 23,
        x = 32 + side * R * Math.sin(th), y = 32 + R * Math.cos(th),
        rot = Math.atan2(-Math.sin(th), side * Math.cos(th)) * 180 / Math.PI + side * 30,
        rx = 5.5 - k * 0.25;
      s += '<ellipse cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" rx="' + rx.toFixed(1) + '" ry="2.4" transform="rotate(' + rot.toFixed(1) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')" fill="' + fill + '"/>';
    }
    return s;
  }
  function medal(n) {
    const m = MEDAL[n], g = (id, c, x2, y2) => '<linearGradient id="cuM' + id + n + '" x1="0" y1="0" x2="' + x2 + '" y2="' + y2 + '"><stop offset="0" stop-color="' + c[0] + '"/>' + (c[2] ? '<stop offset=".5" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/>' : '<stop offset="1" stop-color="' + c[1] + '"/>') + '</linearGradient>';
    return '<svg viewBox="0 0 64 64" aria-hidden="true"><defs>' + g('r', m.ring, 1, 1) + g('n', m.num, 0, 1) + g('w', m.wreath, 0, 1) +
      '<radialGradient id="cuMf' + n + '" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="' + m.ring[1] + '" stop-opacity=".28"/><stop offset="1" stop-color="' + m.face + '"/></radialGradient></defs>' +
      laurel(-1, 'url(#cuMw' + n + ')') + laurel(1, 'url(#cuMw' + n + ')') +
      '<circle cx="32" cy="32" r="16" fill="url(#cuMr' + n + ')"/><circle cx="32" cy="32" r="12.6" fill="' + m.face + '"/><circle cx="32" cy="32" r="12.6" fill="url(#cuMf' + n + ')"/>' +
      '<circle cx="32" cy="32" r="12.6" fill="none" stroke="' + m.ring[0] + '" stroke-opacity=".55" stroke-width=".7"/>' +
      '<text x="32" y="38.8" text-anchor="middle" font-family="Jost,Arial,sans-serif" font-size="19" font-weight="700" fill="url(#cuMn' + n + ')">' + n + '</text></svg>';
  }

  /* ---------- top customers ---------- */
  function topList(list) {
    $('#cuTop').innerHTML = list.length ? list.map((c, i) =>
      '<li>' + (i < 3 ? '<span class="cu-rk medal r' + (i + 1) + '" role="img" aria-label="Rank ' + (i + 1) + '">' + medal(i + 1) + '</span>' : '<span class="cu-rk r' + (i + 1) + '">' + (i + 1) + '</span>') + '<span class="cu-av" aria-hidden="true">' + esc(initial(c.name)) + '</span><span class="nm">' + esc(c.name) + '</span><span class="sp">' + fmt.naira(c.spent) + '</span><span class="od"><b>' + c.orders + '</b> ' + (c.orders === 1 ? 'order' : 'orders') + '</span></li>').join('') : '<li class="cu-none">No customers yet.</li>';
  }

  /* ---------- status tabs ---------- */
  function tabs() {
    $('#cuTabs').innerHTML = TABS.map(t => '<button type="button" role="tab" class="cu-tab" data-s="' + t[0] + '" aria-selected="' + (t[0] === status) + '" tabindex="' + (t[0] === status ? 0 : -1) + '">' + t[1] +
      '<span class="cu-n n-' + t[0] + ((counts[t[0]] ?? 0) ? '' : ' zero') + '">' + (counts[t[0]] ?? 0).toLocaleString('en-US') + '</span></button>').join('');
  }

  /* ---------- table + grid ---------- */
  const menuBtn = c => '<button type="button" class="cu-more" data-id="' + esc(c.id) + '" aria-haspopup="true" aria-expanded="false" aria-label="More actions for ' + esc(c.name) + '">' + DOTS + '</button>';
  const pill = s => '<span class="pill ' + (PILL[s] || '') + '">' + esc(s) + '</span>';
  function rows(items) {
    $('#cuRows').innerHTML = items.length ? items.map(c =>
      '<tr><td class="cu-chk"><input type="checkbox" data-id="' + esc(c.id) + '"' + (picked.has(c.id) ? ' checked' : '') + ' aria-label="Select ' + esc(c.name) + '"></td>' +
      '<td data-l="Customer"><span class="cu-cust"><span class="cu-av" aria-hidden="true">' + esc(initial(c.name)) + '</span><b>' + esc(c.name) + '</b></span></td>' +
      '<td data-l="Email"><a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a></td>' +
      '<td data-l="Phone"><a href="tel:' + esc(c.phone) + '">' + esc(c.phone) + '</a></td>' +
      '<td data-l="Total spent" class="cu-total">' + fmt.naira(c.spent) + '</td>' +
      '<td data-l="Last order" class="cu-date">' + (c.lastOrder ? fmt.date(c.lastOrder) : '–') + '</td>' +
      '<td data-l="Status">' + pill(c.status) + '</td>' +
      '<td class="cu-act">' + menuBtn(c) + '</td></tr>').join('') :
      '<tr class="cu-empty"><td colspan="8"><p>No customers match your search or filters.</p>' + (q || status !== 'all' || sort !== 'recent' ? '<button type="button" class="cu-reset" id="cuReset">Clear filters</button>' : '') + '</td></tr>';
    $('#cuGrid').innerHTML = items.length ? items.map(c =>
      '<li class="cu-gc"><span class="cu-cust"><span class="cu-av" aria-hidden="true">' + esc(initial(c.name)) + '</span><b>' + esc(c.name) + '</b></span>' + menuBtn(c) +
      '<div class="cu-gl"><a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a><a href="tel:' + esc(c.phone) + '">' + esc(c.phone) + '</a><span>Last order: ' + (c.lastOrder ? fmt.date(c.lastOrder) : '–') + '</span></div>' +
      '<div class="cu-gf"><b>' + fmt.naira(c.spent) + '</b>' + pill(c.status) + '</div></li>').join('') : '<li class="cu-gempty">No customers match your search or filters.</li>';
    syncAll();
  }
  function syncAll() {
    const all = $('#cuAll'), ids = Object.keys(byId);
    all.checked = ids.length > 0 && ids.every(i => picked.has(i));
    all.indeterminate = !all.checked && ids.some(i => picked.has(i));
  }
  function setView(v) {
    view = v;
    $('#cuTable').hidden = v === 'grid'; $('#cuGrid').hidden = v !== 'grid';
    $('#cuViewGrid').setAttribute('aria-pressed', String(v === 'grid')); $('#cuViewList').setAttribute('aria-pressed', String(v !== 'grid'));
  }

  /* ---------- pagination ---------- */
  let shown = '';
  const showing = () => { $('#cuShowing').textContent = shown + (picked.size ? ' · ' + picked.size + ' selected' : ''); };
  function pager(total, p, size) {
    const pages = Math.max(1, Math.ceil(total / size)), from = total ? (p - 1) * size + 1 : 0, to = Math.min(total, p * size);
    shown = total ? 'Showing ' + from + '–' + to + ' of ' + total.toLocaleString('en-US') + ' customer' + (total === 1 ? '' : 's') : 'No customers to show'; showing();
    const nav = $('#cuPager'); nav.hidden = pages <= 1; if (pages <= 1) { nav.innerHTML = ''; return; }
    const want = [...new Set([1, p - 1, p, p + 1, pages].filter(n => n >= 1 && n <= pages))].sort((a, b) => a - b);
    let html = '<button type="button" class="cu-pg" data-p="' + (p - 1) + '" aria-label="Previous page"' + (p <= 1 ? ' disabled' : '') + '>' + ARR_L + '</button>';
    want.forEach((n, i) => { if (i && n - want[i - 1] > 1) html += '<span class="cu-gap" aria-hidden="true">…</span>'; html += '<button type="button" class="cu-pg cu-num" data-p="' + n + '"' + (n === p ? ' aria-current="page"' : '') + ' aria-label="Page ' + n + '">' + n + '</button>'; });
    html += '<span class="cu-pgtxt">Page ' + p + ' of ' + pages + '</span><button type="button" class="cu-pg" data-p="' + (p + 1) + '" aria-label="Next page"' + (p >= pages ? ' disabled' : '') + '>' + ARR_R + '</button>';
    nav.innerHTML = html;
  }

  /* ---------- loading ---------- */
  async function loadList() {
    const t = ++listToken; document.body.classList.add('loading');
    try {
      const d = await A.getCustomers({ status, q, sort, page, pageSize: PAGE_SIZE });
      if (t !== listToken) return;
      page = d.page; counts = d.counts || {}; byId = Object.fromEntries(d.items.map(c => [c.id, c]));
      $('#cuError').hidden = true; tabs(); rows(d.items); pager(d.total, d.page, d.pageSize);
    } catch (e) { if (t === listToken) $('#cuError').hidden = false; }
    if (t === listToken) document.body.classList.remove('loading');
  }
  async function loadSummary() {
    const t = ++sumToken;
    try {
      const d = await A.getCustomersSummary(range);
      if (t !== sumToken) return;
      kpis(d); growth(d.growth, d.unit, RANGES[range]); topList(d.topCustomers || []);
    } catch (e) { if (t === sumToken) $('#cuError').hidden = false; }
  }
  const reloadList = (resetPage = true) => { if (resetPage) page = 1; return loadList(); };

  /* ---------- date range dropdown (our own, same behaviour as the Overview) ---------- */
  function syncRange() {
    $('#cuRangeVal').textContent = RANGES[range];
    document.querySelectorAll('#cuRangeMenu [role=option]').forEach(o => o.setAttribute('aria-selected', o.dataset.v === range));
  }
  function setRange(r) { range = r; syncRange(); try { localStorage.setItem('velantis_admin_range', r); } catch (e) { } loadSummary(); }
  function rangeMenu() {
    const btn = $('#cuRange'), menu = $('#cuRangeMenu'), opts = [...menu.querySelectorAll('[role=option]')];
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

  /* ---------- filter panel (sort by) ---------- */
  function filterPanel() {
    const btn = $('#cuFilterBtn'), pop = $('#cuFilter'), chips = $('#cuSorts');
    const draw = () => {
      chips.innerHTML = SORTS.map(s => '<button type="button" class="cu-chip" data-s="' + s[0] + '" aria-pressed="' + (s[0] === sort) + '">' + s[1] + '</button>').join('');
      $('#cuFilterN').hidden = sort === 'recent'; btn.classList.toggle('on', sort !== 'recent');
    };
    draw();
    btn.addEventListener('click', e => { e.stopPropagation(); const was = pop.hidden; closePops(); pop.hidden = !was; btn.setAttribute('aria-expanded', String(was)); });
    pop.addEventListener('click', e => e.stopPropagation());
    chips.addEventListener('click', e => { const c = e.target.closest('.cu-chip'); if (!c) return; sort = c.dataset.s; draw(); reloadList(); });
    $('#cuFilterClear').addEventListener('click', () => { sort = 'recent'; draw(); reloadList(); });
    filterPanel.close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    filterPanel.redraw = draw;
  }

  /* ---------- the floating "..." menu (email, call, copy) ---------- */
  function rowMenu() {
    const menu = $('#cuMenu'); let from = null;
    const close = () => { menu.hidden = true; if (from) { from.setAttribute('aria-expanded', 'false'); from = null; } };
    rowMenu.close = close;
    document.querySelector('.cu-card').addEventListener('click', e => {
      const b = e.target.closest('.cu-more'); if (!b) return;
      e.stopPropagation();
      if (from === b) return close();
      const c = byId[b.dataset.id]; if (!c) return;
      closePops(); from = b; b.setAttribute('aria-expanded', 'true');
      menu.innerHTML = '<a href="mailto:' + esc(c.email) + '">' + icon('chat') + 'Email customer</a><a href="tel:' + esc(c.phone) + '">' + icon('pulse') + 'Call customer</a><a href="#" data-copy="' + esc(c.email) + '">' + icon('file') + 'Copy email</a><a href="#" class="danger" data-del="' + esc(c.id) + '">' + TRASH + 'Delete customer</a>';
      menu.hidden = false;
      const r = b.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
      menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
      menu.style.top = (r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    });
    menu.addEventListener('click', e => {
      e.stopPropagation();
      const c = e.target.closest('[data-copy]');
      if (c) { e.preventDefault(); try { navigator.clipboard.writeText(c.dataset.copy).then(() => toast('Email copied'), () => toast(c.dataset.copy)); } catch (err) { toast(c.dataset.copy); } close(); return; }
      const d = e.target.closest('[data-del]');
      if (d) { e.preventDefault(); close(); confirmDelete(d.dataset.del); return; }
      if (e.target.closest('a')) close();
    });
  }

  /* ---------- deleting a customer (always asks first) ---------- */
  let delBusy = false;
  function confirmDelete(id) {
    const c = byId[id]; if (!c) return;
    const dlg = $('#cuDel');
    $('#cuDelP').textContent = c.name + ' · ' + c.email;
    $('#cuDelW').textContent = 'This permanently deletes ' + c.name + '\u2019s customer account and cannot be undone. Their past orders are not deleted and stay in your Orders list.';
    $('#cuDelM').textContent = '';
    const yes = $('#cuDelYes'); yes.disabled = false; yes.textContent = 'Delete customer';
    dlg.dataset.id = id; delBusy = false; dlg.showModal(); $('#cuDelNo').focus();
  }
  async function doDelete() {
    if (delBusy) return;
    const dlg = $('#cuDel'), id = dlg.dataset.id, name = byId[id] ? byId[id].name : 'Customer', yes = $('#cuDelYes');
    delBusy = true; yes.disabled = true; yes.textContent = 'Deleting\u2026'; $('#cuDelM').textContent = '';
    try {
      await A.deleteCustomer(id);
      delBusy = false; dlg.close(); picked.delete(id);
      toast(name + ' was deleted');
      await Promise.all([loadList(), loadSummary()]);
      if (!Object.keys(byId).length && page > 1) { page--; await loadList(); }   /* the last customer on this page was deleted: go back one page */
    } catch (err) {
      delBusy = false; yes.disabled = false; yes.textContent = 'Delete customer';
      const gone = /\b404\b/.test(String(err && err.message));
      $('#cuDelM').textContent = gone ? 'This customer could not be found. They may already have been removed.' : 'The customer could not be deleted. Please try again.';
      if (gone) loadList();
    }
  }
  function delDialog() {
    const dlg = $('#cuDel'), close = () => { if (!delBusy) dlg.close(); };
    $('#cuDelX').addEventListener('click', close); $('#cuDelNo').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('cancel', e => { if (delBusy) e.preventDefault(); });
    $('#cuDelYes').addEventListener('click', doDelete);
  }

  function closePops() { rangeMenu.close && rangeMenu.close(); filterPanel.close && filterPanel.close(); rowMenu.close && rowMenu.close(); }

  /* ---------- start ---------- */
  async function init() {
    await window.Admin.mount({ page: 'customers' });
    rangeMenu(); filterPanel(); rowMenu(); delDialog(); setView('list');
    $('#cuSearch').value = q;

    $('#cuTabs').addEventListener('click', e => { const b = e.target.closest('.cu-tab'); if (b && b.dataset.s !== status) { status = b.dataset.s; reloadList(); } });
    $('#cuTabs').addEventListener('keydown', e => {
      const all = [...document.querySelectorAll('#cuTabs .cu-tab')], i = all.indexOf(document.activeElement), k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
      if (i < 0 || k === undefined) return;
      e.preventDefault(); const t = all[(k + all.length) % all.length]; status = t.dataset.s; reloadList().then(() => { const n = document.querySelector('#cuTabs .cu-tab[aria-selected=true]'); n && n.focus(); });
    });
    let timer; $('#cuSearch').addEventListener('input', e => { clearTimeout(timer); timer = setTimeout(() => { q = e.target.value.trim(); reloadList(); }, 250); });
    $('#cuPager').addEventListener('click', e => { const b = e.target.closest('.cu-pg'); if (!b || b.disabled) return; page = +b.dataset.p; loadList().then(() => $('#cuTabs').scrollIntoView({ block: 'nearest', behavior: 'smooth' })); });
    $('#cuViewGrid').addEventListener('click', () => setView('grid')); $('#cuViewList').addEventListener('click', () => setView('list'));
    $('#cuViewAll').addEventListener('click', e => { e.preventDefault(); status = 'all'; q = ''; sort = 'spent'; $('#cuSearch').value = ''; filterPanel.redraw(); reloadList(); $('#cuTabs').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('#cuRows').addEventListener('click', e => { if (e.target.closest('#cuReset')) { q = ''; status = 'all'; sort = 'recent'; $('#cuSearch').value = ''; filterPanel.redraw(); reloadList(); } });
    $('#cuRows').addEventListener('change', e => { const c = e.target.closest('input[type=checkbox]'); if (!c) return; c.checked ? picked.add(c.dataset.id) : picked.delete(c.dataset.id); syncAll(); showing(); });
    $('#cuAll').addEventListener('change', e => { Object.keys(byId).forEach(id => e.target.checked ? picked.add(id) : picked.delete(id)); document.querySelectorAll('#cuRows input[type=checkbox]').forEach(c => { c.checked = e.target.checked; }); showing(); });

    document.addEventListener('click', closePops);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closePops(); });
    addEventListener('resize', () => rowMenu.close()); addEventListener('scroll', () => rowMenu.close(), { passive: true });
    document.querySelector('.cu-tbl').addEventListener('scroll', () => rowMenu.close(), { passive: true });

    loadSummary(); loadList();
  }
  init();
})();