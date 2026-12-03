/* =====================================================================
   admin-analytics.js  —  logic for admin-analytics.html (the Analytics page)
   Gets all numbers from AdminAPI.getAnalytics() (admin-api.js) and draws them.
   Nothing here knows whether the data is sample data or real.
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, icon, fmt } = window.Admin, A = window.AdminAPI;
  const RANGES = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days' };
  const METRIC = { sales: ['Sales overview', 'currency'], orders: ['Orders overview', 'number'], visitors: ['Visitors overview', 'number'] };
  let range = '30d', metric = 'sales', data = null, token = 0;
  try { const s = localStorage.getItem('velantis_admin_range'); if (RANGES[s]) range = s; } catch (e) { }   /* same saved range as the Overview */

  const num = n => Math.round(n).toLocaleString('en-US');
  const val = (v, f) => f === 'currency' ? fmt.naira(v) : f === 'percent' ? v.toFixed(1) + '%' : num(v);
  const axis = (v, f) => f === 'currency' ? fmt.compact(v) : v >= 1e3 ? +(v / 1e3).toFixed(1) + 'K' : v;
  const pct = v => v >= 10 ? v.toFixed(0) : v.toFixed(1);

  /* ---------- key numbers ---------- */
  const spark = pts => {
    const max = Math.max(...pts), min = Math.min(...pts), x = i => i * 100 / (pts.length - 1), y = v => 34 - (v - min) / (max - min || 1) * 28;
    const line = pts.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
    return '<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="' + line + 'L100 40L0 40Z" class="spark-a"/><path d="' + line + '" class="spark-l"/></svg>';
  };
  const KPI_IC = { sales: 'bag', orders: 'box', visitors: 'users', aov: 'tag' };
  function kpis() {
    $('#anKpis').innerHTML = data.kpis.map(k => {
      const up = k.delta > 0, flat = k.delta === 0;
      return '<article class="card kpi"><span class="kpi-ic">' + icon(KPI_IC[k.id]) + '</span><div class="kpi-b"><h3>' + esc(k.label) + '</h3><p class="kpi-v">' + val(k.value, k.format) + '</p>' +
        '<p class="delta ' + (flat ? 'flat' : up ? 'up' : 'down') + '">' + (flat ? '' : icon(up ? 'up' : 'dn', 'sm')) + '<b>' + (flat ? '0%' : Math.abs(k.delta).toFixed(1) + '%') + '</b><span class="cmp"> ' + esc(data.compareLabel) + '</span></p></div>' + spark(k.spark) + '</article>';
    }).join('');
  }

  /* ---------- main chart (hand-drawn SVG, same look as the Overview chart) ---------- */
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
    const host = $('#anChart'), f = METRIC[metric][1], { current: cur, previous: prev } = data.series[metric], n = cur.length, W = Math.max(280, host.clientWidth), H = W < 520 ? 240 : 335;
    const m = { l: W < 520 ? 46 : 56, r: 14, t: 12, b: 28 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    const max = Math.max(1, ...cur.map(p => p.v), ...prev.map(p => p.v)), raw = max / 4, pw = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = Math.max(1, [1, 2, 5, 10].map(k => k * pw).find(s => s >= raw)), top = Math.ceil(max / step) * step;
    const X = i => m.l + i * iw / (n - 1), Y = v => m.t + ih - v / top * ih, lab = t => data.unit === 'hour' ? fmt.hour(t) : fmt.short(t);
    const pc = cur.map((p, i) => [X(i), Y(p.v)]), pp = prev.map((p, i) => [X(i), Y(p.v)]);
    let g = '';
    for (let v = 0; v <= top + 1e-9; v += step) g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="gl"/><text x="' + (m.l - 10) + '" y="' + (Y(v) + 4) + '" text-anchor="end" class="ax">' + axis(v, f) + '</text>';
    const ticks = Math.min(n, W < 520 ? 3 : 7), idx = [...new Set(Array.from({ length: ticks }, (_, k) => Math.round(k * (n - 1) / (ticks - 1))))];
    g += idx.map(i => '<text x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="' + (i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle') + '" class="ax">' + lab(cur[i].t) + '</text>').join('');
    host.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true"><defs><linearGradient id="anArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".12"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' + g +
      '<path d="' + smooth(pc) + 'L' + X(n - 1) + ' ' + Y(0) + 'L' + X(0) + ' ' + Y(0) + 'Z" fill="url(#anArea)"/><path d="' + smooth(pp) + '" class="l-prev"/><path d="' + smooth(pc) + '" class="l-cur"/>' +
      '<line id="anX" class="cross" y1="' + m.t + '" y2="' + (m.t + ih) + '" hidden/><circle id="anP" r="4" class="pt-prev" hidden/><circle id="anC" r="5" class="pt-cur" hidden/></svg><div class="tip" id="anTip" hidden></div>';
    const tip = $('#anTip'), X1 = $('#anX'), C = $('#anC'), P1 = $('#anP');
    host.tabIndex = 0; host.setAttribute('role', 'img');
    host.setAttribute('aria-label', METRIC[metric][0] + ' for ' + RANGES[range].toLowerCase() + ': total ' + val(cur.reduce((s, p) => s + p.v, 0), f) + '. Use the arrow keys to read each point.');
    const show = i => {
      i = Math.max(0, Math.min(n - 1, i)); X1.setAttribute('x1', X(i)); X1.setAttribute('x2', X(i)); C.setAttribute('cx', X(i)); C.setAttribute('cy', Y(cur[i].v)); P1.setAttribute('cx', X(i)); P1.setAttribute('cy', Y(prev[i].v));
      [X1, C, P1].forEach(e => e.removeAttribute('hidden'));
      tip.innerHTML = '<b>' + lab(cur[i].t) + ' • ' + val(cur[i].v, f) + '</b><span>Previous: ' + val(prev[i].v, f) + '</span>'; tip.hidden = false;
      const w = tip.offsetWidth; tip.style.left = Math.min(W - w / 2 - 4, Math.max(w / 2 + 4, X(i))) + 'px'; tip.style.top = Math.max(0, Y(cur[i].v) - 14) + 'px'; host.dataset.i = i;
    };
    const hide = () => { tip.hidden = true; [X1, C, P1].forEach(e => e.setAttribute('hidden', '')); };
    host.onpointermove = e => show(Math.round((e.clientX - host.getBoundingClientRect().left - m.l) / iw * (n - 1)));
    host.onpointerleave = hide; host.onblur = hide;
    host.onkeydown = e => { const i = +(host.dataset.i || n - 1), k = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key]; if (k !== undefined) { e.preventDefault(); show(k); } };
    host.onfocus = () => show(+(host.dataset.i || n - 1));
  }

  /* ---------- performance: this period against the previous one ---------- */
  function growth() {
    const g = data.growth, up = g.filter(x => x.delta > 0), dn = g.filter(x => x.delta < 0), cmp = data.compareLabel, names = l => l.map(x => x.label.toLowerCase()).join(' and ');
    const s = !dn.length ? ['paid', 'On track', 'Nothing is down ' + cmp + '. ' + up.length + ' of ' + g.length + ' measures are growing.']
      : !up.length ? ['cancelled', 'Needs attention', dn.length + ' of ' + g.length + ' measures are down ' + cmp + '.']
      : ['pending', 'Mixed', names(up) + ' up, ' + names(dn) + ' down ' + cmp + '.'];
    $('#anMsg').innerHTML = '<span class="pill ' + s[0] + '">' + s[1] + '</span><span>' + esc(s[2].charAt(0).toUpperCase() + s[2].slice(1)) + '</span>';
    $('#anGrowth').innerHTML = g.map(x => {
      const m = Math.max(x.current, x.previous, 1), flat = x.delta === 0;
      return '<li><div class="an-gh"><span><b>' + esc(x.label) + '</b><small>' + val(x.current, x.format) + ' vs ' + val(x.previous, x.format) + '</small></span>' +
        '<span class="pill ' + (flat ? 'pending' : x.delta > 0 ? 'paid' : 'cancelled') + '">' + (flat ? '0%' : (x.delta > 0 ? '+' : '−') + Math.abs(x.delta).toFixed(1) + '%') + '</span></div>' +
        '<div class="an-bars"><i class="cur" style="width:' + (x.current / m * 100).toFixed(1) + '%"></i><i class="prev" style="width:' + (x.previous / m * 100).toFixed(1) + '%"></i></div></li>';
    }).join('');
  }

  /* ---------- conversion funnel + traffic sources ---------- */
  function funnel() {
    const f = data.funnel, top = f[0].value || 1;
    $('#anConv').textContent = 'Conversion ' + (f[f.length - 1].value / top * 100).toFixed(1) + '%';
    $('#anFunnel').innerHTML = f.map((s, i) => {
      const p = s.value / top * 100, drop = i && f[i - 1].value ? Math.round((1 - s.value / f[i - 1].value) * 100) : 0;
      return '<li><div class="an-fh"><span>' + esc(s.label) + (i ? '<em>−' + drop + '% drop-off</em>' : '') + '</span><b>' + num(s.value) + '<small>' + pct(p) + '%</small></b></div><span class="an-track"><i style="width:' + Math.max(p, 1.5).toFixed(1) + '%"></i></span></li>';
    }).join('');
  }
  function sources() {
    const max = Math.max(...data.sources.map(s => s.pct), 1);
    $('#anSources').innerHTML = data.sources.map(s => '<li><div class="an-fh"><span>' + esc(s.label) + '</span><b>' + s.pct + '%</b></div><span class="an-track"><i style="width:' + (s.pct / max * 100).toFixed(1) + '%"></i></span></li>').join('');
  }

  /* ---------- sales by category (donut: the site's chart colour in four strengths) ---------- */
  const OP = [1, .68, .44, .24, .14];
  function category() {
    const c = data.categories, tot = c.reduce((s, x) => s + x.value, 0) || 1, R = 42, C = 2 * Math.PI * R; let off = 0;
    const segs = c.map((x, i) => { const len = x.value / tot * C, s = '<circle cx="60" cy="60" r="' + R + '" class="an-seg" style="opacity:' + OP[i % 5] + '" stroke-dasharray="' + Math.max(0, len - 1.5).toFixed(1) + ' ' + C.toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '"/>'; off += len; return s; }).join('');
    $('#anDonut').innerHTML = '<svg viewBox="0 0 120 120" role="img" aria-label="Sales by category"><g transform="rotate(-90 60 60)">' + segs + '</g></svg><div><b>' + fmt.compact(tot) + '</b><small>Total sales</small></div>';
    $('#anLegend').innerHTML = c.map((x, i) => '<li><i style="opacity:' + OP[i % 5] + '"></i><span>' + esc(x.name) + '</span><b>' + (x.value / tot * 100).toFixed(1) + '%</b></li>').join('');
  }

  /* ---------- top products ---------- */
  const TOP_N = 5; let showAll = false;   /* Top products shows 5 watches, the rest sit behind View more */
  function products() {
    const l = data.topProducts, max = Math.max(...l.map(p => p.revenue), 1), list = showAll ? l : l.slice(0, TOP_N);
    $('#anProducts').innerHTML = list.map(p => '<li><a href="/admin/admin-products.html#' + p.id + '"><img src="' + esc(p.image) + '" alt="" width="48" height="48" loading="lazy" onerror="this.style.visibility=\'hidden\'"><span class="tp-n"><b>' + esc(p.name) + '</b><small>' + p.unitsSold + ' sold</small><span class="an-bar"><i style="width:' + (p.revenue / max * 100).toFixed(1) + '%"></i></span></span><span class="tp-r"><b>' + fmt.naira(p.revenue) + '</b><em class="' + (p.change >= 0 ? 'up' : 'down') + '">' + icon(p.change >= 0 ? 'up' : 'dn', 'sm') + Math.abs(p.change) + '%</em></span></a></li>').join('');
    let b = $('#anMore');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'anMore'; b.className = 'an-more';
      b.addEventListener('click', () => { showAll = !showAll; products(); });
      $('#anProducts').after(b);
    }
    b.hidden = l.length <= TOP_N; b.setAttribute('aria-expanded', showAll);
    b.textContent = showAll ? 'Show less' : 'View more (' + (l.length - TOP_N) + ')';
  }

  /* ---------- loading + controls ---------- */
  function head() {
    document.body.dataset.metric = metric;   /* the CSS colours the main chart to match: Sales green, Orders amber, Visitors violet */
    $('#anChartTitle').textContent = METRIC[metric][0]; $('#anChartSub').textContent = RANGES[range];
    document.querySelectorAll('#anSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === metric));
  }
  async function load() {
    const t = ++token; document.body.classList.add('loading');
    try { const d = await A.getAnalytics(range); if (t !== token) return; data = d; }
    catch (e) { $('#anError').hidden = false; document.body.classList.remove('loading'); return; }
    $('#anError').hidden = true; head(); kpis(); chart(); growth(); funnel(); category(); products(); sources(); syncRange(); document.body.classList.remove('loading');
  }
  function setRange(r) { range = r; syncRange(); try { localStorage.setItem('velantis_admin_range', r); } catch (e) { } load(); }
  function syncRange() {
    $('#anRangeVal').textContent = RANGES[range];
    document.querySelectorAll('#anRangeMenu [role=option]').forEach(o => o.setAttribute('aria-selected', o.dataset.v === range));
  }
  /* our own date-range dropdown (same as the Overview: no browser select) */
  function rangeMenu() {
    const btn = $('#anRange'), menu = $('#anRangeMenu'), opts = [...menu.querySelectorAll('[role=option]')]; let act = 0;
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
      if (k === 'ArrowDown') act = Math.min(opts.length - 1, act + 1); else if (k === 'ArrowUp') act = Math.max(0, act - 1);
      else if (k === 'Home') act = 0; else if (k === 'End') act = opts.length - 1;
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(act); return; }
      else if (k === 'Escape') { e.preventDefault(); close(true); return; } else if (k === 'Tab') { close(false); return; } else return;
      e.preventDefault(); mark();
    });
    document.addEventListener('click', e => { if (!menu.hidden && !e.target.closest('#anRangeDd')) close(false); });
  }

  async function init() {
    await window.Admin.mount({ page: 'analytics' });
    rangeMenu();
    $('#anSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.m === metric) return; metric = b.dataset.m; head(); chart(); });
    let w = 0; new ResizeObserver(() => { const n = $('#anChart').clientWidth; if (data && n && n !== w) { w = n; chart(); } }).observe($('#anChart'));
    load();
  }
  init();
})();