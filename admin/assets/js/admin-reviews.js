/* =====================================================================
   admin-reviews.js  —  logic for admin-reviews.html (the Reviews page)
   Gets everything from AdminAPI (admin-api.js) and draws it.
   Nothing here knows whether the data is sample data or real.
     AdminAPI.getReviews({ range, status, type, rating, q, sort, page, pageSize })
         -> the list, the tab counts and the totals (items, total, counts, totals)
     AdminAPI.setReviewStatus(id, 'approved' | 'pending' | 'deleted')   Approve / Unpublish / Delete / Restore
     AdminAPI.deleteReview(id)                                          "Delete forever" (Deleted tab only)
   Two kinds of review come through here:
     type 'product' = a review of one watch. Written by guests AND customers.
                      Each one says who wrote it: reviewerType 'guest' (no account, customerId null) or 'customer' (has an account, customerId set).
     type 'site'    = a review of the website (shown on the homepage). Customers only.
   Only reviews with status 'approved' may ever be shown on the shop.
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, fmt, toast } = window.Admin, A = window.AdminAPI;
  const RANGES = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days' };
  const PAGE_SIZE = 8;

  /* ---------- small icons (stroke icons on a 24px grid) ---------- */
  const svg = (p, c) => '<svg class="ic' + (c ? ' ' + c : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + p + '</svg>';
  const STAR = 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z';
  const P = {
    grid: '<rect width="7" height="7" x="3" y="3" rx="1.2"/><rect width="7" height="7" x="14" y="3" rx="1.2"/><rect width="7" height="7" x="3" y="14" rx="1.2"/><rect width="7" height="7" x="14" y="14" rx="1.2"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M17.9 17.9A10.4 10.4 0 0 1 12 20c-6.5 0-10-8-10-8a18 18 0 0 1 4.1-5.4M9.9 4.2A9.7 9.7 0 0 1 12 4c6.5 0 10 8 10 8a18 18 0 0 1-2.2 3.2"/><path d="M1 1l22 22"/><path d="M14.1 14.1a3 3 0 1 1-4.2-4.2"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
    cal: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'
  };
  const ARR_L = svg('<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>', 'sm'), ARR_R = svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>', 'sm');
  const SILHOUETTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4 21c0-4.5 3.6-7 8-7s8 2.5 8 7z"/></svg>';
  const SEAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor"/><path d="m7.5 12.4 3 3 6-6.4" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ---------- tabs ----------
     Left group = status (All / Pending / Approved / Deleted). Right group = type (Product / Website).
     Only one pill is active at a time: picking a type shows all of that type, picking a status shows every type. */
  const STATUS_TABS = [['all', 'All Reviews', 'grid'], ['pending', 'Pending', 'clock'], ['approved', 'Approved', 'ok'], ['deleted', 'Deleted', 'trash']];
  const TYPE_TABS = [['product', 'Product Reviews', 'box'], ['site', 'Website Reviews', 'home']];
  const RATINGS = [['', 'All'], ['5', '5 ★'], ['4', '4 ★'], ['3', '3 ★'], ['2', '2 ★'], ['1', '1 ★']];
  const SORTS = [['new', 'Newest'], ['old', 'Oldest'], ['high', 'Highest rated'], ['low', 'Lowest rated']];
  const STATUS_LABEL = { pending: 'Pending', approved: 'Approved', deleted: 'Deleted' };
  const STATUS_ICON = { pending: 'clock', approved: 'ok', deleted: 'trash' };
  const STATUS_IDS = STATUS_TABS.map(t => t[0]);

  let range = '30d', status = 'all', type = '', rating = '', sort = 'new', q = '', page = 1, counts = {}, kp = { product: 0, site: 0 }, token = 0, byId = {};
  const sel = new Set();
  try { const s = localStorage.getItem('velantis_admin_range'); if (RANGES[s]) range = s; } catch (e) { }
  /* other pages can link here with ?status=pending or ?type=product */
  try {
    const u = new URLSearchParams(location.search), s = u.get('status'), t = u.get('type');
    if (t === 'product' || t === 'site') type = t; else if (STATUS_IDS.includes(s)) status = s;
  } catch (e) { }

  /* a guest = someone who reviewed a product without an account. Website reviews are customers only. */
  const isGuest = r => r.type === 'product' && (r.reviewerType ? r.reviewerType === 'guest' : r.verified === false);
  const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  /* ---------- the 2 number cards (they open their list) ---------- */
  const KPIS = [['product', 'Product Reviews', 'From both guests and customers', 'box'], ['site', 'Website Reviews', 'From customers only', 'home']];
  function kpis() {
    $('#rvKpis').innerHTML = KPIS.map(k => '<button type="button" class="rv-kpi" data-t="' + k[0] + '" aria-pressed="' + (k[0] === type) + '"><span class="rv-ki">' + svg(P[k[3]]) + '</span>' +
      '<span class="rv-kt"><b>' + k[1] + '</b><small>' + k[2] + '</small></span><span class="rv-kv">' + (kp[k[0]] ?? 0).toLocaleString('en-US') + '</span></button>').join('');
  }

  /* ---------- tabs ---------- */
  function tabs() {
    const on = type || status;
    const st = STATUS_TABS.map(t => '<button type="button" role="tab" class="rv-tab" data-s="' + t[0] + '" aria-selected="' + (!type && t[0] === status) + '">' + svg(P[t[2]]) + t[1] + '<span class="rv-cnt">' + (counts[t[0]] ?? 0) + '</span></button>').join('');
    const ty = TYPE_TABS.map(t => '<button type="button" role="tab" class="rv-tab" data-t="' + t[0] + '" aria-selected="' + (t[0] === type) + '">' + svg(P[t[2]]) + t[1] + '</button>').join('');
    $('#rvTabs').innerHTML = st + '<span class="rv-tsep" role="separator" aria-hidden="true"></span>' + ty;
    $('#rvTabs').querySelectorAll('.rv-tab').forEach(b => b.tabIndex = b.getAttribute('aria-selected') === 'true' ? 0 : -1);
    void on;
  }

  /* ---------- one review = one table row ---------- */
  function stars(n) {
    let s = '';
    for (let i = 1; i <= 5; i++) s += '<svg viewBox="0 0 24 24" aria-hidden="true"' + (i > n ? ' class="off"' : '') + '><path d="' + STAR + '"/></svg>';
    return '<div class="rv-stars" role="img" aria-label="' + n + ' out of 5 stars">' + s + '</div>';
  }
  function actions(r, cls) {
    const b = (act, c, ic, label) => '<button type="button" class="rv-b ' + c + '" data-act="' + act + '" data-id="' + esc(r.id) + '">' + svg(P[ic]) + label + '</button>';
    if (r.status === 'pending') return b('approve', 'go', 'ok', 'Approve') + b('delete', 'del', 'trash', 'Delete');
    if (r.status === 'approved') return (cls === 'view' ? b('unpublish', '', 'eyeoff', 'Unpublish') : b('view', 'soft', 'eye', 'View')) + b('delete', 'del', 'trash', 'Delete');
    return b('restore', '', 'undo', 'Restore') + b('purge', 'del', 'trash', 'Delete forever');
  }
  const avatar = r => '<span class="rv-av">' + (!isGuest(r) && r.avatar ? '<img src="' + esc(r.avatar) + '" alt="" loading="lazy" onerror="this.remove()">' : SILHOUETTE) + '</span>';
  const badge = r => isGuest(r) ? '<em class="rv-guest">Guest</em>' : (r.verified ? '<i class="rv-ver" title="' + (r.type === 'product' ? 'Verified purchase' : 'Registered customer') + '">' + SEAL + '<span class="sr">' + (r.type === 'product' ? 'Verified purchase' : 'Registered customer') + '</span></i>' : '');
  const who = r => (isGuest(r) ? 'Guest' : 'Customer');
  /* line under the name: guests already carry a Guest tag next to it, so show only where they are from */
  const subline = r => isGuest(r) ? (r.city ? esc(r.city) : 'Anonymous') : 'Customer' + (r.city ? ' · ' + esc(r.city) : '');
  const prodChip = (r, big) => { const p = r.product; return r.type === 'product' && p ? '<a class="rv-prod' + (big ? ' big' : '') + '" href="/admin/admin-products.html#VL-' + (1000 + p.id) + '"><img src="' + esc(p.image) + '" alt="" width="46" height="46" loading="lazy" onerror="this.style.visibility=\'hidden\'"><span><b>' + esc(p.name) + '</b><small>VL-' + (1000 + p.id) + '</small></span></a>' : ''; };

  function row(r) {
    const isProd = r.type === 'product';
    return '<tr data-id="' + esc(r.id) + '">' +
      '<td class="c-chk"><input type="checkbox" class="rv-ck" data-id="' + esc(r.id) + '" aria-label="Select review by ' + esc(r.name) + '"' + (sel.has(r.id) ? ' checked' : '') + '></td>' +
      '<td class="c-who">' + avatar(r) + '<span class="rv-wb"><span class="rv-name"><span>' + esc(r.name) + '</span>' + badge(r) + '</span><span class="rv-sub">' + subline(r) + '</span></span></td>' +
      '<td class="c-type"><span class="rv-ty">' + svg(isProd ? P.box : P.home) + '<span>' + (isProd ? 'Product Review' : 'Website Review') + '<small>(' + who(r) + ')</small></span></span></td>' +
      '<td class="c-rate">' + stars(r.rating) + '</td>' +
      '<td class="c-text">' + (r.title ? '<p class="rv-title">' + esc(r.title) + '</p>' : '') + '<button type="button" class="rv-quote" data-act="view" data-id="' + esc(r.id) + '" title="Open the full review">“' + esc(r.text) + '”</button>' + prodChip(r) + '</td>' +
      '<td class="c-date"><span class="rv-d">' + fmt.date(r.date) + '</span><small>· ' + clock(r.date) + '</small></td>' +
      '<td class="c-stat"><span class="rv-pill ' + esc(r.status) + '">' + svg(P[STATUS_ICON[r.status]]) + STATUS_LABEL[r.status] + '</span></td>' +
      '<td class="c-act"><div class="rv-acts">' + actions(r) + '</div></td></tr>';
  }
  function empty() {
    const filtered = q || rating || sort !== 'new';
    const m = { all: ['No reviews in this period', 'New reviews from your website will show up here for approval.'], pending: ['You’re all caught up', 'No reviews are waiting for approval.'], approved: ['No approved reviews', 'Approved reviews that are live on your website will show up here.'], deleted: ['Nothing deleted', 'Reviews you delete can be restored from here.'] }[status];
    const t = type === 'product' ? ['No product reviews', 'Reviews from guests and customers about your watches will show up here.'] : type === 'site' ? ['No website reviews', 'Reviews from customers about your website will show up here.'] : m;
    return '<div class="rv-empty">' + (filtered ? '<b>No reviews match your search or filters</b><p>Try something different, or clear the filters.</p>' : '<b>' + t[0] + '</b><p>' + t[1] + '</p>') +
      (filtered || status !== 'all' || type ? '<button type="button" class="rv-reset" id="rvReset">' + (filtered ? 'Clear filters' : 'Show all reviews') + '</button>' : '') + '</div>';
  }
  function list(items) {
    $('#rvList').innerHTML = items.length ?
      '<div class="rv-tw"><table class="rv-table"><thead><tr><th class="c-chk"><input type="checkbox" id="rvAll" aria-label="Select all reviews on this page"></th><th>Reviewer</th><th>Review Type</th><th>Rating</th><th>Review Content</th><th>Submitted On</th><th>Status</th><th class="c-actth">Actions</th></tr></thead><tbody>' + items.map(row).join('') + '</tbody></table></div>' : empty();
    bulk();
  }

  /* ---------- ticked rows + the bar that appears ---------- */
  function bulk() {
    const n = sel.size, bar = $('#rvBulk'); bar.hidden = !n;
    const all = $('#rvAll'); if (all) { const ids = Object.keys(byId); all.checked = !!ids.length && ids.every(i => sel.has(i)); all.indeterminate = !all.checked && ids.some(i => sel.has(i)); }
    if (!n) return;
    $('#rvBulkN').textContent = n + ' selected';
    const b = (act, c, ic, l) => '<button type="button" class="rv-b ' + c + '" data-bulk="' + act + '">' + svg(P[ic]) + l + '</button>';
    $('#rvBulkAct').innerHTML = status === 'deleted' ? b('restore', '', 'undo', 'Restore') : status === 'approved' ? b('unpublish', '', 'eyeoff', 'Unpublish') + b('delete', 'del', 'trash', 'Delete') : b('approve', 'go', 'ok', 'Approve') + b('delete', 'del', 'trash', 'Delete');
  }
  async function runBulk(act) {
    const rs = [...sel].map(id => byId[id]).filter(Boolean);
    const plan = { approve: [r => r.status !== 'approved', 'approved', 'Selected reviews approved.'], unpublish: [r => r.status === 'approved', 'pending', 'Selected reviews moved back to Pending.'], delete: [r => r.status !== 'deleted', 'deleted', 'Selected reviews moved to Deleted.'], restore: [r => r.status === 'deleted', 'pending', 'Selected reviews restored to Pending.'] }[act];
    const todo = rs.filter(plan[0]); if (!todo.length) { toast('Nothing to change.'); return; }
    try { await Promise.all(todo.map(r => A.setReviewStatus(r.id, plan[1]))); toast(plan[2]); } catch (e) { toast('Could not update every review. Please try again.'); }
    sel.clear(); await refresh();
  }

  /* ---------- pagination ---------- */
  function pager(total, p, size) {
    const pages = Math.max(1, Math.ceil(total / size)), from = total ? (p - 1) * size + 1 : 0, to = Math.min(total, p * size);
    $('#rvShowing').textContent = total ? 'Showing ' + from + '–' + to + ' of ' + total + ' review' + (total === 1 ? '' : 's') : 'No reviews to show';
    const nav = $('#rvPager'); nav.hidden = pages <= 1; if (pages <= 1) { nav.innerHTML = ''; return; }
    const want = [...new Set([1, p - 1, p, p + 1, pages].filter(n => n >= 1 && n <= pages))].sort((a, b) => a - b);
    let html = '<button type="button" class="rv-pg" data-p="' + (p - 1) + '" aria-label="Previous page"' + (p <= 1 ? ' disabled' : '') + '>' + ARR_L + '</button>';
    want.forEach((n, i) => { if (i && n - want[i - 1] > 1) html += '<span class="rv-pg-gap" aria-hidden="true">…</span>'; html += '<button type="button" class="rv-pg rv-pg-num" data-p="' + n + '"' + (n === p ? ' aria-current="page"' : '') + ' aria-label="Page ' + n + '">' + n + '</button>'; });
    html += '<span class="rv-pg-txt">Page ' + p + ' of ' + pages + '</span><button type="button" class="rv-pg" data-p="' + (p + 1) + '" aria-label="Next page"' + (p >= pages ? ' disabled' : '') + '>' + ARR_R + '</button>';
    nav.innerHTML = html;
  }

  /* ---------- loading ---------- */
  async function load() {
    const t = ++token; document.body.classList.add('loading');
    try {
      const d = await A.getReviews({ range, status, type, rating, q, sort, page, pageSize: PAGE_SIZE });
      if (t !== token) return;
      page = d.page; byId = Object.fromEntries(d.items.map(r => [r.id, r])); sel.clear();
      $('#rvError').hidden = true; tabs(); list(d.items); pager(d.total, d.page, d.pageSize);
    } catch (e) { if (t === token) $('#rvError').hidden = false; }
    if (t === token) document.body.classList.remove('loading');
  }
  /* tab counts and the two number cards do not change with the search, rating or tab, only with the date range */
  async function loadSummary() {
    try {
      const f = o => A.getReviews(Object.assign({ range, status: 'all', page: 1, pageSize: 1 }, o));
      const [a, p, s] = await Promise.all([f({}), f({ type: 'product' }), f({ type: 'site' })]);
      counts = a.counts || {}; kp = { product: p.total || 0, site: s.total || 0 }; kpis(); tabs();
    } catch (e) { }
  }
  const reload = (resetPage = true) => { if (resetPage) page = 1; return load(); };
  const refresh = () => Promise.all([load(), loadSummary()]).then(syncBadge);

  /* the sidebar badge shows how many reviews wait for approval; keep it in step after every change */
  function syncBadge() {
    A.getNavBadges().then(b => {
      const a = document.querySelector('.sb-nav a[href$="admin-reviews.html"]'), n = (b && b.reviews) || 0;
      if (!a) return;
      let el = a.querySelector('.sb-badge');
      if (!n) { if (el) el.remove(); return; }
      if (!el) { el = document.createElement('span'); el.className = 'sb-badge'; a.appendChild(el); }
      el.textContent = n; el.setAttribute('aria-label', n + ' new');
    }).catch(() => { });
  }

  /* ---------- Approve / Unpublish / Delete / Restore ---------- */
  const MSG = { approved: 'Review approved. It is now live on your website.', pending: 'Review taken off your website and moved to Pending.', deleted: 'Review moved to Deleted.' };
  async function setStatus(id, next, btn, msg) {
    if (btn) btn.disabled = true;
    try { await A.setReviewStatus(id, next); toast(msg || MSG[next]); }
    catch (e) { toast('Could not update the review. Please try again.'); }
    await refresh();
  }
  function doAct(act, id, btn) {
    if (act === 'approve') setStatus(id, 'approved', btn);
    else if (act === 'unpublish') setStatus(id, 'pending', btn);
    else if (act === 'delete') setStatus(id, 'deleted', btn);
    else if (act === 'restore') setStatus(id, 'pending', btn, 'Review restored to Pending.');
    else if (act === 'purge') openPurge(id, btn);
    else if (act === 'view') openView(id, btn);
  }

  /* ---------- "View": the whole review ---------- */
  let viewFrom = null;
  function openView(id, btn) {
    const r = byId[id]; if (!r) return; viewFrom = btn || null;
    const isProd = r.type === 'product';
    $('#rvViewBody').innerHTML =
      '<div class="rv-vh">' + avatar(r) + '<div class="rv-wb"><h2 class="rv-name" id="rvViewT"><span>' + esc(r.name) + '</span>' + badge(r) + '</h2><span class="rv-sub">' + subline(r) + '</span></div>' +
        '<span class="rv-pill ' + esc(r.status) + '">' + svg(P[STATUS_ICON[r.status]]) + STATUS_LABEL[r.status] + '</span></div>' +
      '<div class="rv-vr">' + stars(r.rating) + '<span class="rv-ty sm">' + svg(isProd ? P.box : P.home) + (isProd ? 'Product Review' : 'Website Review') + '</span></div>' +
      (r.title ? '<p class="rv-title">' + esc(r.title) + '</p>' : '') + '<p class="rv-vtext">“' + esc(r.text) + '”</p>' + prodChip(r, true) +
      '<p class="rv-vd">' + svg(P.cal) + 'Submitted ' + fmt.date(r.date) + ' · ' + clock(r.date) + '</p>' +
      '<div class="rv-acts rv-vacts">' + actions(r, 'view') + '</div>';
    $('#rvView').showModal();
  }
  function closeView() { const d = $('#rvView'); if (d.open) d.close(); if (viewFrom && viewFrom.isConnected) viewFrom.focus(); viewFrom = null; }

  /* ---------- "Delete forever" confirmation ---------- */
  let purgeId = null, purgeFrom = null;
  function openPurge(id, btn) {
    const r = byId[id]; if (!r) return;
    purgeId = id; purgeFrom = btn;
    $('#rvDlgN').textContent = 'Review by ' + r.name + ' (' + r.rating + ' ★)';
    $('#rvDlgYes').disabled = false;
    $('#rvDlg').showModal(); $('#rvDlgNo').focus();
  }
  function closePurge() { const d = $('#rvDlg'); if (d.open) d.close(); purgeId = null; if (purgeFrom && purgeFrom.isConnected) purgeFrom.focus(); purgeFrom = null; }
  async function confirmPurge() {
    if (!purgeId) return;
    const id = purgeId, yes = $('#rvDlgYes'); yes.disabled = true;
    try { await A.deleteReview(id); closePurge(); toast('Review deleted forever.'); }
    catch (e) { closePurge(); toast('Could not delete the review. Please try again.'); }
    await refresh();
  }

  /* ---------- date range dropdown (our own, same behaviour as the Orders page) ---------- */
  function syncRange() {
    $('#rvRangeVal').textContent = RANGES[range];
    document.querySelectorAll('#rvRangeMenu [role=option]').forEach(o => o.setAttribute('aria-selected', o.dataset.v === range));
  }
  function setRange(r) { range = r; syncRange(); try { localStorage.setItem('velantis_admin_range', r); } catch (e) { } reload(); loadSummary(); }
  function rangeMenu() {
    const btn = $('#rvRange'), menu = $('#rvRangeMenu'), opts = [...menu.querySelectorAll('[role=option]')];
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

  /* ---------- filter panel (rating, sort) ---------- */
  function filterPanel() {
    const btn = $('#rvFilterBtn'), pop = $('#rvFilter');
    const chips = (list, cur, key) => list.map(c => '<button type="button" class="rv-chip" data-k="' + key + '" data-v="' + esc(c[0]) + '" aria-pressed="' + (c[0] === cur) + '">' + c[1] + '</button>').join('');
    const draw = () => {
      $('#rvRatings').innerHTML = chips(RATINGS, rating, 'rating'); $('#rvSorts').innerHTML = chips(SORTS, sort, 'sort');
      const n = (rating ? 1 : 0) + (sort !== 'new' ? 1 : 0);
      $('#rvFilterN').hidden = !n; $('#rvFilterN').textContent = n; btn.classList.toggle('on', !!n);
    };
    draw();
    btn.addEventListener('click', e => { e.stopPropagation(); const was = pop.hidden; closePops(); pop.hidden = !was; btn.setAttribute('aria-expanded', String(was)); });
    pop.addEventListener('click', e => {
      e.stopPropagation();
      const c = e.target.closest('.rv-chip'); if (!c) return;
      if (c.dataset.k === 'rating') rating = c.dataset.v; else sort = c.dataset.v;
      draw(); reload();
    });
    $('#rvFilterClear').addEventListener('click', () => { rating = ''; sort = 'new'; draw(); reload(); });
    filterPanel.close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    filterPanel.redraw = draw;
  }

  function closePops() { rangeMenu.close && rangeMenu.close(); filterPanel.close && filterPanel.close(); }

  /* ---------- start ---------- */
  async function init() {
    await window.Admin.mount({ page: 'reviews' });
    rangeMenu(); filterPanel();
    $('#rvSearch').value = q;

    const pick = (s, t) => { if (s === status && t === type) return; status = s; type = t; reload(); };
    $('#rvTabs').addEventListener('click', e => { const b = e.target.closest('.rv-tab'); if (b) b.dataset.t ? pick('all', b.dataset.t) : pick(b.dataset.s, ''); });
    $('#rvTabs').addEventListener('keydown', e => {
      const all = [...document.querySelectorAll('#rvTabs .rv-tab')], i = all.indexOf(document.activeElement), k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
      if (i < 0 || k === undefined) return;
      e.preventDefault(); const n = all[(k + all.length) % all.length]; n.dataset.t ? pick('all', n.dataset.t) : pick(n.dataset.s, '');
      reload().then(() => { const s = document.querySelector('#rvTabs .rv-tab[aria-selected=true]'); s && s.focus(); });
    });
    $('#rvKpis').addEventListener('click', e => { const b = e.target.closest('.rv-kpi'); if (b) pick('all', b.dataset.t === type ? '' : b.dataset.t); });

    let timer; $('#rvSearch').addEventListener('input', e => { clearTimeout(timer); timer = setTimeout(() => { q = e.target.value.trim(); reload(); }, 250); });
    $('#rvPager').addEventListener('click', e => { const b = e.target.closest('.rv-pg'); if (!b || b.disabled) return; page = +b.dataset.p; load().then(() => $('#rvTabs').scrollIntoView({ block: 'nearest', behavior: 'smooth' })); });

    $('#rvList').addEventListener('click', e => {
      if (e.target.closest('#rvReset')) { q = ''; rating = ''; sort = 'new'; status = 'all'; type = ''; $('#rvSearch').value = ''; filterPanel.redraw(); reload(); return; }
      const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
      doAct(b.dataset.act, b.dataset.id, b);
    });
    $('#rvList').addEventListener('change', e => {
      const c = e.target;
      if (c.id === 'rvAll') { Object.keys(byId).forEach(id => c.checked ? sel.add(id) : sel.delete(id)); document.querySelectorAll('.rv-ck').forEach(x => x.checked = c.checked); bulk(); }
      else if (c.classList.contains('rv-ck')) { c.checked ? sel.add(c.dataset.id) : sel.delete(c.dataset.id); bulk(); }
    });
    $('#rvBulkAct').addEventListener('click', e => { const b = e.target.closest('[data-bulk]'); if (b) runBulk(b.dataset.bulk); });
    $('#rvBulkClear').addEventListener('click', () => { sel.clear(); document.querySelectorAll('.rv-ck').forEach(x => x.checked = false); bulk(); });

    $('#rvView').addEventListener('click', e => {
      if (e.target === $('#rvView')) { closeView(); return; }
      const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
      const act = b.dataset.act, id = b.dataset.id; closeView(); doAct(act, id, null);
    });
    $('#rvViewX').addEventListener('click', closeView);
    $('#rvView').addEventListener('cancel', e => { e.preventDefault(); closeView(); });

    $('#rvDlgYes').addEventListener('click', confirmPurge);
    $('#rvDlgNo').addEventListener('click', closePurge);
    $('#rvDlgX').addEventListener('click', closePurge);
    $('#rvDlg').addEventListener('click', e => { if (e.target === $('#rvDlg')) closePurge(); });
    $('#rvDlg').addEventListener('cancel', e => { e.preventDefault(); closePurge(); });

    document.addEventListener('click', closePops);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closePops(); });

    loadSummary(); load();
  }
  init();
})();