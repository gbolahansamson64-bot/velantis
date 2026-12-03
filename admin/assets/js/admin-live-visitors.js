/* =====================================================================
   admin-live-visitors.js  —  logic for admin-live-visitors.html
   Gets everything from AdminAPI (admin-api.js) and draws it. Nothing here
   knows whether the data is sample data or real.
     AdminAPI.getLiveVisitors() -> numbers, last 30 minutes, stages, visitor list, locations, sources, devices, pages
   The page asks again every 8 seconds (same as the Overview card). "Pause updates" stops that.
   "On site" times count up every second in the browser from each visitor's start time.
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, icon, fmt, toast } = window.Admin, A = window.AdminAPI;
  const REFRESH = 8000, SHOWN = 10;
  const STAGES = [
    { id: 'browse',   label: 'Browsing the shop' },
    { id: 'view',     label: 'Viewing a product' },
    { id: 'cart',     label: 'Cart open' },
    { id: 'checkout', label: 'At checkout' }
  ];
  const STAGE = Object.fromEntries(STAGES.map(s => [s.id, s.label]));

  let data = null, filter = 'all', showAll = false, paused = false, timer = null, token = 0, lastOk = 0, seen = null;

  const word = (n, w) => n.toLocaleString('en-US') + ' ' + w + (n === 1 ? '' : 's');
  const dur = ms => { const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m ? m + 'm ' + String(s % 60).padStart(2, '0') + 's' : s + 's'; };
  const initials = v => (v.name ? v.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('') : v.city[0]).toUpperCase();

  /* ---------- the 4 number cards (same markup as the other pages so the same CSS styles them) ---------- */
  function kpis(d) {
    const card = (ic, label, value, sub) => '<article class="card kpi"><span class="kpi-ic">' + icon(ic) + '</span><div class="kpi-b"><h3>' + label + '</h3><p class="kpi-v">' + value + '</p><p class="lv-sub">' + sub + '</p></div></article>';
    const buying = d.stages.filter(s => s.id === 'cart' || s.id === 'checkout').reduce((t, s) => t + s.n, 0);
    const checkout = (d.stages.find(s => s.id === 'checkout') || { n: 0 }).n;
    $('#lvKpis').innerHTML =
      card('users', 'Visitors right now', d.current.toLocaleString('en-US'), 'On the store this minute') +
      card('bag', 'Ready to buy', buying.toLocaleString('en-US'), word(checkout, 'visitor') + ' at checkout') +
      card('pulse', 'Average time on site', dur(d.avgSession * 1000), 'For visitors here now') +
      card('chart', 'Busiest today', d.peak.n.toLocaleString('en-US'), 'Visitors at ' + fmt.hour(d.peak.time).toLowerCase());
  }

  /* ---------- last 30 minutes ---------- */
  function trend(d) {
    const max = Math.max.apply(null, d.bars.concat(1)), n = d.bars.length;
    $('#lvBars').innerHTML = d.bars.map((b, i) => '<i style="height:' + Math.max(2, Math.round(b / max * 100)) + '%" title="' + word(b, 'visitor') + ' · ' + (n - 1 - i ? (n - 1 - i) + ' min ago' : 'now') + '"></i>').join('');
    $('#lvBars').setAttribute('aria-label', 'Visitors over the last 30 minutes. Now: ' + d.current + '. Busiest minute: ' + max + '.');
  }

  /* ---------- share lists ---------- */
  function list(sel, rows, cls) {
    const total = rows.reduce((t, r) => t + r.n, 0) || 1;
    $(sel).innerHTML = rows.length ? rows.map(r => {
      const pct = Math.round(r.n / total * 100);
      return '<li class="' + (cls ? cls(r) : '') + '"><span>' + esc(r.label) + '</span><b>' + r.n + '<small>' + pct + '%</small></b><em><i style="width:' + pct + '%"></i></em></li>';
    }).join('') : '<li><span class="lv-none">Nobody on the site right now.</span></li>';
  }
  function share(d) {
    list('#lvStages', d.stages.map(s => ({ label: STAGE[s.id] || s.label, n: s.n, id: s.id })), r => 'st-' + r.id);
    const count = key => { const m = {}; d.visitors.forEach(v => m[v[key]] = (m[v[key]] || 0) + 1); return Object.keys(m).map(k => ({ label: k, n: m[k] })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)); };
    list('#lvLoc', count('city').slice(0, 6));
    list('#lvSrc', count('source').slice(0, 6));
    list('#lvDev', count('device'));
    list('#lvPages', count('pageLabel').slice(0, 6));
  }

  /* ---------- visitors table + stage filter ---------- */
  function chips(d) {
    const c = { all: d.visitors.length }; STAGES.forEach(s => c[s.id] = d.visitors.filter(v => v.stage === s.id).length);
    if (!c[filter] && filter !== 'all') filter = 'all';
    $('#lvChips').innerHTML = [{ id: 'all', label: 'All' }].concat(STAGES).map(s => '<button type="button" class="lv-chip" data-f="' + s.id + '" aria-pressed="' + (s.id === filter) + '">' + esc(s.label.replace('Browsing the shop', 'Browsing')) + '<small>' + c[s.id] + '</small></button>').join('');
  }
  function rows(d) {
    const all = d.visitors.filter(v => filter === 'all' || v.stage === filter).sort((a, b) => b.since - a.since);
    const list = showAll ? all : all.slice(0, SHOWN);
    $('#lvCount').textContent = word(d.visitors.length, 'visitor');
    $('#lvRows').innerHTML = list.length ? list.map(v =>
      '<tr' + (seen && !seen.has(v.id) ? ' class="lv-row-new"' : '') + '><td><span class="lv-who"><span class="avatar" aria-hidden="true">' + esc(initials(v)) + '</span>' + esc(v.name || 'Visitor ' + v.id) + '</span></td>' +
      '<td>' + esc(v.city) + (v.country && v.country !== 'Nigeria' ? ', ' + esc(v.country) : '') + '</td><td>' + esc(v.device) + (v.browser ? ' · ' + esc(v.browser) : '') + '</td><td>' + esc(v.source) + '</td>' +
      '<td class="lv-pg" title="' + esc(v.pageLabel || v.page) + '">' + esc(v.pageLabel || v.page) + '</td><td class="lv-t" data-since="' + v.since + '">' + dur(Date.now() - v.since) + '</td>' +
      '<td><span class="lv-st ' + esc(v.stage) + '">' + esc(STAGE[v.stage] || v.stage) + '</span></td></tr>').join('')
      : '<tr class="lv-empty"><td colspan="7">' + (d.visitors.length ? 'Nobody is at this stage right now.' : 'Nobody is on the store right now. Visitors appear here the moment they arrive.') + '</td></tr>';
    const more = $('#lvMore'), extra = all.length - SHOWN;
    more.hidden = extra <= 0; more.textContent = showAll ? 'Show fewer' : 'Show all ' + all.length + ' visitors';
    seen = new Set(d.visitors.map(v => v.id));
  }

  /* ---------- status line ("Updated 3 s ago") ---------- */
  function tick() {
    document.querySelectorAll('#lvRows [data-since]').forEach(c => c.textContent = dur(Date.now() - +c.dataset.since));
    const u = $('#lvUpdated');
    if (paused) u.textContent = 'Paused';
    else if (lastOk) { const s = Math.round((Date.now() - lastOk) / 1000); u.textContent = s < 4 ? 'Updated just now' : 'Updated ' + s + ' s ago'; }
  }

  /* ---------- loading ---------- */
  async function load() {
    const t = ++token;
    try {
      const d = await A.getLiveVisitors();
      if (t !== token) return;
      data = d; lastOk = Date.now(); $('#lvError').hidden = true;
      kpis(d); trend(d); share(d); chips(d); rows(d); tick();
    } catch (e) { if (t === token) $('#lvError').hidden = false; }
  }
  function schedule() { clearInterval(timer); if (!paused && !document.hidden) timer = setInterval(load, REFRESH); }
  function setPaused(on) {
    paused = on; document.body.classList.toggle('lv-paused', on);
    const b = $('#lvPause'); b.setAttribute('aria-pressed', on);
    $('#lvPauseTxt').textContent = on ? 'Resume updates' : 'Pause updates';
    b.querySelector('svg').innerHTML = on ? '<path d="m7 4 13 8-13 8z"/>' : '<path d="M8 5v14M16 5v14"/>';
    $('#lvTag').lastChild.textContent = on ? 'PAUSED' : 'LIVE';
    schedule(); if (!on) load(); tick();
    toast(on ? 'Live updates paused' : 'Live updates resumed');
  }

  /* ---------- start ---------- */
  async function init() {
    await window.Admin.mount({ page: 'live' });
    $('#lvPause').addEventListener('click', () => setPaused(!paused));
    $('#lvChips').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b || !data) return; filter = b.dataset.f; showAll = false; chips(data); rows(data); });
    $('#lvMore').addEventListener('click', () => { showAll = !showAll; if (data) rows(data); });
    /* no point polling a hidden tab; catch up as soon as it is visible again */
    document.addEventListener('visibilitychange', () => { schedule(); if (!document.hidden && !paused) load(); });
    setInterval(tick, 1000);
    load(); schedule();
  }
  init();
})();