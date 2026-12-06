/* =====================================================================
   admin-products.js  —  logic for admin-products.html (the Products page)
   Gets everything from AdminAPI (admin-api.js) and draws it.
   Nothing here knows whether the data is sample data or real.
     AdminAPI.getProductsSummary() -> the 4 number cards, collections, product organisation
     AdminAPI.getProducts({ status, q, style, stock, sort, page, pageSize }) -> the list + tab counts
     AdminAPI.updateProductStatus(ids, status) -> row menu + bulk bar (Active / Draft / Archived)
     AdminAPI.getShopFilters() / updateShopFilters(body) -> the "Price range" row of Product organisation: the shop page's Price Range slider (lowest price, highest price, step)
     AdminAPI.createCollection({ name }) -> the "Add collection" button (a collection is a style: it then appears in the Style lists)
     Edit product (row menu, or tapping a product name) -> opens admin-add-product.html?id=<id>, the Add product page in edit mode
     AdminAPI.deleteProducts(ids) -> row menu "Delete product" + bulk bar "Delete" (asks "Are you sure?" first)
   "Low stock" (1 to 5 left) and "Out of stock" (0 left) are worked out here from item.stock.
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, icon, fmt, toast } = window.Admin, A = window.AdminAPI;
  const TABS = [['all', 'All products'], ['active', 'Active'], ['draft', 'Draft'], ['archived', 'Archived']];
  const STOCKS = [['in', 'In stock'], ['low', 'Low stock'], ['out', 'Out of stock']];
  const SORTS = [['popular', 'Most popular'], ['newest', 'Newest first'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'], ['name', 'Name: A to Z'], ['stock', 'Stock: lowest first']];
  const DONE = { Active: 'is now active', Draft: 'was moved to draft', Archived: 'was archived' };
  const PAGE_SIZE = 8, VIEW_KEY = 'velantis_admin_products_view';

  let status = 'all', q = '', style = '', stock = '', sort = 'popular', page = 1, view = 'list';
  let counts = {}, items = [], byId = {}, styles = ['Classic', 'Elegant', 'Sport', 'Bold'], listToken = 0, sumToken = 0;
  const picked = new Set();
  try { const v = localStorage.getItem(VIEW_KEY); if (v === 'list' || v === 'grid') view = v; } catch (e) { }
  /* links from the Overview / search come as #<product id> or #VL-1009: open the list already searched for that product.
     (When the real backend has its own ids, change the one line that turns a number into a product id.) */
  try { const h = decodeURIComponent(location.hash.slice(1)); if (/^VL-/i.test(h)) q = h; else if (/^\d+$/.test(h)) q = 'VL-' + (1000 + +h); } catch (e) { }

  const svg = (d, c) => '<svg class="ic' + (c ? ' ' + c : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
  const IC = {
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    warn: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    xc: '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    palette: '<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10" r="1" fill="currentColor"/><circle cx="12" cy="7.5" r="1" fill="currentColor"/><circle cx="15.5" cy="10" r="1" fill="currentColor"/>',
    strap: '<rect x="8" y="3" width="8" height="18" rx="2"/><path d="M8 8h8M8 16h8"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3L7 14.2 2 9.3l6.9-1z"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="m19 6-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
    dots: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>'
  };
  const ORG_IC = { style: () => svg(IC.pen), gender: () => icon('user'), strap: () => svg(IC.strap), colour: () => svg(IC.palette) };
  const KPI_IC = { products: () => icon('box'), collections: () => svg(IC.layers), low: () => svg(IC.warn), out: () => svg(IC.xc) };

  const stockState = n => n === 0 ? 'out' : n <= 5 ? 'low' : 'in';
  /* what the status pill says: Low stock / Out of stock only apply to products that are on sale */
  function badge(p) {
    if (p.status === 'Draft') return ['Draft', 'draft'];
    if (p.status === 'Archived') return ['Archived', 'archived'];
    const s = stockState(p.stock);
    return s === 'out' ? ['Out of Stock', 'out'] : s === 'low' ? ['Low Stock', 'low'] : ['Active', 'active'];
  }
  const pill = p => { const b = badge(p); return '<span class="pill p-' + b[1] + '">' + b[0] + '</span>'; };
  const stockTxt = p => '<span class="p-stock"><i class="sd ' + stockState(p.stock) + '"></i>' + p.stock + ' in stock</span>';
  const img = (p, n) => '<img src="' + esc(p.image) + '" alt="" width="' + n + '" height="' + n + '" loading="lazy" onerror="this.style.visibility=\'hidden\'">';
  const moreBtn = p => '<button type="button" class="p-more" data-id="' + p.id + '" aria-haspopup="true" aria-expanded="false" aria-label="More actions for ' + esc(p.name) + '">' + svg(IC.dots) + '</button>';
  /* the Edit product page is the Add product page opened with ?id= */
  const editUrl = p => 'admin-add-product.html?id=' + encodeURIComponent(p.id);
  const hasFilters = () => !!(q || style || stock || status !== 'all');

  /* ---------- the 4 number cards ---------- */
  const spark = pts => {
    const max = Math.max(...pts), min = Math.min(...pts), x = i => i * 100 / (pts.length - 1), y = v => 34 - (v - min) / (max - min || 1) * 28;
    const line = pts.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
    return '<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="' + line + 'L100 40L0 40Z" class="spark-a"/><path d="' + line + '" class="spark-l"/></svg>';
  };
  function kpis(sum) {
    $('#prdKpis').innerHTML = sum.kpis.map(k => {
      const up = k.change > 0, flat = k.change === 0, good = k.invert ? k.change <= 0 : k.change >= 0;   /* fewer low-stock products is good news */
      return '<article class="card kpi"><span class="kpi-ic">' + (KPI_IC[k.id] ? KPI_IC[k.id]() : '') + '</span><div class="kpi-b"><p class="kpi-v">' + k.value.toLocaleString('en-US') + '</p><h3>' + esc(k.label) + '</h3>' +
        '<p class="delta ' + (flat ? 'flat' : good ? 'up' : 'down') + '">' + (flat ? '' : icon(up ? 'up' : 'dn', 'sm')) + '<b>' + (up ? '+' : '') + k.change + '</b><span> this month</span></p></div>' + spark(k.spark) + '</article>';
    }).join('');
  }

  /* ---------- collections + product organisation ---------- */
  function collections(list) {
    styles = list.map(c => c.name); filterPanel.redraw && filterPanel.redraw();
    $('#prdCols').innerHTML = list.map(c =>
      '<article class="col-card"><button type="button" class="col-top" data-style="' + esc(c.name) + '" aria-label="Show ' + esc(c.name) + ' watches in the list"><span class="col-imgs">' +
      (c.images.length ? c.images.map(s => '<img src="' + esc(s) + '" alt="" width="46" height="46" loading="lazy" onerror="this.style.visibility=\'hidden\'">').join('') : '<span class="col-empty">' + svg(IC.layers) + '</span>') + '</span>' +
      '<span class="col-t"><b>' + esc(c.name) + '</b><small>' + c.count + (c.count === 1 ? ' product' : ' products') + '</small></span></button>' +
      '<button type="button" class="col-btn" data-m="' + esc(c.id) + '">Manage collection ' + svg(IC.arrow, 'sm') + '</button></article>').join('');
  }
  let orgList = [], price = null;
  const naira = n => '\u20A6' + Math.round(n).toLocaleString('en-US');
  const PRICE_IC = '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>';
  function organisation(list) {
    orgList = list;
    /* Style is the collections, so it opens the Collections page; Gender / Strap type / Colour open the "edit the choices" pop-up; Price range opens the shop slider pop-up */
    $('#prdOrg').innerHTML = list.map(o => '<li><a ' + (o.id === 'style' ? 'href="admin-collections.html"' : 'href="#" role="button" aria-haspopup="dialog" data-o="' + esc(o.id) + '"') + '>' + (ORG_IC[o.id] ? ORG_IC[o.id]() : icon('tag')) + '<b>' + esc(o.label) + '</b><span>' + o.values.map(esc).join(', ') + '</span>' + svg(IC.chev, 'chev') + '</a></li>').join('') +
      (price ? '<li><a href="#" role="button" aria-haspopup="dialog" data-price>' + svg(PRICE_IC) + '<b>Price range</b><span>' + naira(price.priceMin) + ' to ' + naira(price.priceMax) + '+</span>' + svg(IC.chev, 'chev') + '</a></li>' : '');
  }

  /* ---------- Product organisation pop-up: add / remove the choices of Gender, Strap type or Colour ---------- */
  function orgDialog() {
    const dlg = $('#poDlg'), inp = $('#poIn'), msg = $('#poMsg'), save = $('#poSave'); let cur = null, vals = [], busy = false;
    const say = (t, err) => { msg.className = 'os-msg' + (err ? ' err' : ''); msg.textContent = t || ''; };
    /* phones: never pop the keyboard up by itself, it only opens when the admin taps the field. Desktop keeps the auto-focus. */
    const focusIn = () => { if (!window.matchMedia('(pointer:coarse), (max-width:760px), (hover:none)').matches) inp.focus(); };
    const clean = s => s.replace(/\s+/g, ' ').trim();
    const same = () => cur && vals.length === cur.values.length && vals.every((v, i) => v === cur.values[i]);
    function draw() {
      $('#poList').innerHTML = vals.map((v, i) => '<li><span>' + esc(v) + '</span><button type="button" class="po-rm" data-i="' + i + '" aria-label="Remove ' + esc(v) + '"' + (vals.length <= 1 || busy ? ' disabled' : '') + '>' + svg('<path d="M18 6 6 18M6 6l12 12"/>') + '</button></li>').join('');
      $('#poHint').textContent = vals.length <= 1 ? 'Keep at least one value.' : 'Removing a value does not change watches that already use it. It just stops being offered for new ones.';
      save.disabled = busy || same();
    }
    function add() {   /* returns false when the typed value is not accepted */
      const v = clean(inp.value); if (!v) return true;
      if (v.length > 24) { say('Use 24 characters or fewer.', true); focusIn(); return false; }
      if (!/^[\p{L}\p{N} '&-]+$/u.test(v)) { say('Use only letters, numbers, spaces, - & and apostrophes.', true); focusIn(); return false; }
      if (vals.some(x => x.toLowerCase() === v.toLowerCase())) { say(v + ' is already in the list.', true); focusIn(); return false; }
      if (vals.length >= 12) { say('You can keep up to 12 values.', true); return false; }
      vals.push(v); inp.value = ''; say(''); draw(); focusIn(); return true;
    }
    const close = () => { if (!busy) dlg.close(); };
    $('#prdOrg').addEventListener('click', e => {
      const a = e.target.closest('a[data-o]'); if (!a) return;
      e.preventDefault(); cur = orgList.find(o => o.id === a.dataset.o); if (!cur) return;
      vals = cur.values.slice(); busy = false; inp.value = ''; say('');
      $('#poTitle').textContent = cur.label; $('#poSub').textContent = 'The choices offered for ' + cur.label.toLowerCase() + ' when you add or edit a watch.';
      save.textContent = 'Save changes'; draw(); dlg.showModal(); focusIn();
    });
    $('#poX').addEventListener('click', close); $('#poCancel').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
    $('#poList').addEventListener('click', e => { const b = e.target.closest('.po-rm'); if (!b || b.disabled) return; vals.splice(+b.dataset.i, 1); say(''); draw(); });
    $('#poAdd').addEventListener('click', add);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    inp.addEventListener('input', () => say(''));
    $('#poForm').addEventListener('submit', async e => {
      e.preventDefault(); if (busy || !cur) return;
      if (!add()) return;   /* a value typed but not added yet is added first */
      if (same()) return;
      busy = true; draw(); save.textContent = 'Saving…'; say('');
      try {
        await A.updateProductOption(cur.id, vals);
        busy = false; dlg.close(); toast(cur.label + ' choices updated'); await loadSummary();
      } catch (err) {
        busy = false; save.textContent = 'Save changes'; draw();
        const m = String(err && err.message);
        say(/\b404\b/.test(m) ? 'This list could not be found.' : /\b422\b/.test(m) ? 'One of the values is not allowed. Check the list and try again.' : 'The changes could not be saved. Please try again.', true);
      }
    });
  }

  /* ---------- Price range pop-up: the lowest / highest price and step of the shop page's Price Range slider ---------- */
  function priceDialog() {
    const dlg = $('#prDlg'), fMin = $('#prMin'), fMax = $('#prMax'), fStep = $('#prStep'), msg = $('#prMsg'), save = $('#prSave'), sum = $('#prSum'); let busy = false;
    const say = (t, err) => { msg.className = 'os-msg' + (err ? ' err' : ''); msg.textContent = t || ''; };
    const num = el => el.value.trim() === '' ? NaN : Number(el.value);
    const vals = () => ({ priceMin: num(fMin), priceMax: num(fMax), priceStep: num(fStep) });
    const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
    const problem = v => !whole(v.priceMin, 0, 10000000) ? 'Lowest price: enter a whole amount from 0 to 10,000,000.'
      : !whole(v.priceMax, 1, 100000000) ? 'Highest price: enter a whole amount from 1 to 100,000,000.'
      : !whole(v.priceStep, 100, 1000000) ? 'Slider step: enter a whole amount from 100 to 1,000,000.'
      : v.priceMax <= v.priceMin ? 'The highest price must be more than the lowest price.'
      : (v.priceMax - v.priceMin) % v.priceStep !== 0 ? 'The gap between the highest and lowest price must be a whole number of steps (' + naira(v.priceStep) + ' each).' : '';
    const same = () => { const v = vals(); return price && v.priceMin === price.priceMin && v.priceMax === price.priceMax && v.priceStep === price.priceStep; };
    const draw = () => {
      const v = vals(); sum.textContent = problem(v) ? '' : 'The shop slider will run from ' + naira(v.priceMin) + ' to ' + naira(v.priceMax) + '+ in steps of ' + naira(v.priceStep) + '.';
      save.disabled = busy || same();
    };
    const close = () => { if (!busy) dlg.close(); };
    $('#prdOrg').addEventListener('click', e => {
      const a = e.target.closest('a[data-price]'); if (!a || !price) return;
      e.preventDefault(); busy = false; say('');
      fMin.value = price.priceMin; fMax.value = price.priceMax; fStep.value = price.priceStep;
      save.textContent = 'Save changes'; draw(); dlg.showModal();
    });
    [fMin, fMax, fStep].forEach(f => f.addEventListener('input', () => { say(''); draw(); }));
    $('#prX').addEventListener('click', close); $('#prCancel').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
    $('#prForm').addEventListener('submit', async e => {
      e.preventDefault(); if (busy || same()) return;
      const v = vals(), bad = problem(v); if (bad) { say(bad, true); return; }
      busy = true; draw(); save.textContent = 'Saving\u2026'; say('');
      try {
        price = await A.updateShopFilters(v); busy = false; dlg.close(); organisation(orgList); toast('Price range updated');
      } catch (err) {
        busy = false; save.textContent = 'Save changes'; draw();
        say(/\b422\b/.test(String(err && err.message)) ? 'Some values were not accepted. Check the fields and try again.' : 'The changes could not be saved. Please try again.', true);
      }
    });
  }

  /* ---------- Add collection pop-up ---------- */
  function collectionDialog() {
    const dlg = $('#colDlg'), form = $('#colForm'), inp = $('#colName'), msg = $('#colMsg'), btn = $('#colSave'); let busy = false;
    const say = (t, err) => { msg.className = 'os-msg' + (err ? ' err' : ''); msg.textContent = t || ''; };
    const clean = () => inp.value.replace(/\s+/g, ' ').trim();
    const problem = name => name.length < 2 ? 'Enter a collection name (at least 2 characters).'
      : !/^[\p{L}\p{N} '&-]+$/u.test(name) ? 'Use only letters, numbers, spaces, - & and apostrophes.'
      : styles.some(x => x.toLowerCase() === name.toLowerCase()) ? 'A collection called ' + name + ' already exists.' : '';
    const close = () => { if (!busy) dlg.close(); };
    $('#prdAddCol').addEventListener('click', () => { inp.value = ''; say(''); btn.disabled = false; btn.textContent = 'Add collection'; dlg.showModal(); inp.focus(); });
    $('#colX').addEventListener('click', close); $('#colCancel').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
    inp.addEventListener('input', () => say(''));
    form.addEventListener('submit', async e => {
      e.preventDefault(); if (busy) return;
      const name = clean(), bad = problem(name); if (bad) { say(bad, true); inp.focus(); return; }
      busy = true; btn.disabled = true; btn.textContent = 'Adding…'; say('');
      try {
        await A.createCollection({ name });
        busy = false; dlg.close(); toast(name + ' collection was added');
        await loadSummary(); $('#hCols').scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch (err) {
        busy = false; btn.disabled = false; btn.textContent = 'Add collection';
        const m = String(err && err.message);
        say(/\b409\b/.test(m) ? 'A collection with that name already exists.' : /\b422\b/.test(m) ? 'That name is not allowed. Try a different one.' : 'The collection could not be added. Please try again.', true);
      }
    });
  }

  /* ---------- status tabs ---------- */
  function tabs() {
    $('#prdTabs').innerHTML = TABS.map(t => '<button type="button" role="tab" class="p-tab" data-s="' + t[0] + '" aria-selected="' + (t[0] === status) + '" tabindex="' + (t[0] === status ? 0 : -1) + '">' + t[1] +
      '<span class="p-n n-' + t[0] + ((counts[t[0]] ?? 0) ? '' : ' zero') + '">' + (counts[t[0]] ?? 0) + '</span></button>').join('');
  }

  /* ---------- list (table) and grid ---------- */
  /* empty state: an icon, a short title, one line of help and the buttons that make sense (styles in admin-products.html, .p-es) */
  const empty = () => {
    const only = !!style && !q && !stock && status === 'all';   /* just one collection chosen, and nothing in it */
    const title = only ? 'No watches in ' + esc(style) + ' yet' : hasFilters() ? 'No products found' : 'No products yet';
    const hint = only ? 'Choose ' + esc(style) + ' as the Style when you add or edit a watch and it will show up here.' : hasFilters() ? 'Try a different search, or clear your filters.' : 'Add your first watch to get started.';
    return '<div class="p-es"><span class="p-es-ic" aria-hidden="true">' + svg('<circle cx="11" cy="11" r="7.5"/><path d="m21 21-4.3-4.3"/>') + '</span><h3>' + title + '</h3><p>' + hint + '</p>' +
      '<div class="p-es-b">' + (hasFilters() ? '<button type="button" class="p-reset" id="prdReset">Clear filters</button>' : '') + (hasFilters() && !only ? '' : '<a class="prd-btn dark" href="admin-add-product.html">Add product</a>') + '</div></div>';
  };
  function rows() {
    $('#prdRows').innerHTML = items.length ? items.map(p =>
      '<tr>' +
      '<td class="p-chk"><input type="checkbox" class="p-ck" data-id="' + p.id + '" aria-label="Select ' + esc(p.name) + '"' + (picked.has(p.id) ? ' checked' : '') + '></td>' +
      '<td data-l="Product"><a class="p-prod" href="' + editUrl(p) + '">' + img(p, 40) + '<span class="p-name">' + esc(p.name) + '</span></a></td>' +
      '<td data-l="Product ID" class="p-id">#' + esc(p.sku) + '</td>' +
      '<td data-l="Status">' + pill(p) + '</td>' +
      '<td data-l="Price" class="p-price">' + fmt.naira(p.price) + '</td>' +
      '<td data-l="Inventory">' + stockTxt(p) + '</td>' +
      '<td data-l="Style">' + esc(p.style) + '</td>' +
      '<td data-l="Rating"><span class="p-rate">' + svg(IC.star) + p.rating.toFixed(1) + ' <em>(' + p.reviews + ')</em></span></td>' +
      '<td data-l="Updated" class="p-upd">' + fmt.date(p.updated) + '</td>' +
      '<td class="p-act">' + moreBtn(p) + '</td></tr>').join('') :
      '<tr class="p-empty"><td colspan="10">' + empty() + '</td></tr>';
  }
  function grid() {
    $('#prdGrid').innerHTML = items.length ? items.map(p =>
      '<li class="p-gc"><div class="p-gi">' + img(p, 210) + moreBtn(p) + '</div><div class="p-gb"><a class="p-name" href="' + editUrl(p) + '">' + esc(p.name) + '</a><p class="p-gid">#' + esc(p.sku) + ' · ' + esc(p.style) + '</p>' +
      '<div class="p-gl"><span class="p-price">' + fmt.naira(p.price) + '</span>' + pill(p) + '</div><p class="p-gs"><i class="sd ' + stockState(p.stock) + '"></i>' + p.stock + ' in stock</p></div></li>').join('') :
      '<li class="p-gc empty">' + empty() + '</li>';
  }
  function draw() {
    $('#prdTable').hidden = view !== 'list'; $('#prdGrid').hidden = view !== 'grid';
    view === 'list' ? rows() : grid();
    $('#prdViewList').setAttribute('aria-pressed', view === 'list'); $('#prdViewGrid').setAttribute('aria-pressed', view === 'grid');
    syncAll();
  }
  function syncAll() {
    const all = $('#prdAll'), n = items.filter(p => picked.has(p.id)).length;
    all.checked = !!items.length && n === items.length; all.indeterminate = n > 0 && n < items.length;
    $('#prdBulk').hidden = !picked.size; $('#prdBulkN').textContent = picked.size + ' selected';
  }

  /* ---------- pagination ---------- */
  const ARR_L = svg('<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>', 'sm'), ARR_R = svg(IC.arrow, 'sm');
  function pager(total, p, size) {
    const pages = Math.max(1, Math.ceil(total / size)), from = total ? (p - 1) * size + 1 : 0, to = Math.min(total, p * size);
    $('#prdShowing').textContent = total ? 'Showing ' + from + '–' + to + ' of ' + total + ' product' + (total === 1 ? '' : 's') : '';   /* the empty state above already says it */
    const nav = $('#prdPager'); nav.hidden = pages <= 1; if (pages <= 1) { nav.innerHTML = ''; return; }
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
      const d = await A.getProducts({ status, q, style, stock, sort, page, pageSize: PAGE_SIZE });
      if (t !== listToken) return;
      page = d.page; counts = d.counts || {}; items = d.items; byId = Object.fromEntries(items.map(p => [p.id, p]));
      $('#prdError').hidden = true; tabs(); draw(); pager(d.total, d.page, d.pageSize);
    } catch (e) { if (t === listToken) $('#prdError').hidden = false; }
    if (t === listToken) document.body.classList.remove('loading');
  }
  async function loadSummary() {
    const t = ++sumToken;
    try {
      const [d, pf] = await Promise.all([A.getProductsSummary(), A.getShopFilters().catch(() => null)]);
      if (t !== sumToken) return;
      price = pf;
      kpis(d); collections(d.collections); organisation(d.organisation);
    } catch (e) { if (t === sumToken) $('#prdError').hidden = false; }
  }
  const reloadList = (resetPage = true) => { if (resetPage) page = 1; return loadList(); };

  /* ---------- filter panel (style + stock) ---------- */
  function filterPanel() {
    const btn = $('#prdFilterBtn'), pop = $('#prdFilter');
    const chips = (list, cur, key) => [['', 'All']].concat(list).map(c => '<button type="button" class="p-chip" data-k="' + key + '" data-v="' + esc(c[0]) + '" aria-pressed="' + (c[0] === cur) + '">' + esc(c[1]) + '</button>').join('');
    const draw = () => {
      $('#prdStyles').innerHTML = chips(styles.map(s => [s, s]), style, 'style');
      $('#prdStocks').innerHTML = chips(STOCKS, stock, 'stock');
      const n = (style ? 1 : 0) + (stock ? 1 : 0); $('#prdFilterN').hidden = !n; $('#prdFilterN').textContent = n; btn.classList.toggle('on', !!n);
    };
    draw();
    btn.addEventListener('click', e => { e.stopPropagation(); const was = pop.hidden; closePops(); pop.hidden = !was; btn.setAttribute('aria-expanded', String(was)); });
    pop.addEventListener('click', e => { e.stopPropagation(); const c = e.target.closest('.p-chip'); if (!c) return; if (c.dataset.k === 'style') style = c.dataset.v; else stock = c.dataset.v; draw(); reloadList(); });
    $('#prdFilterClear').addEventListener('click', () => { style = ''; stock = ''; draw(); reloadList(); });
    filterPanel.close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    filterPanel.redraw = draw;
  }

  /* ---------- sort menu ---------- */
  function sortPanel() {
    const btn = $('#prdSortBtn'), pop = $('#prdSort');
    const draw = () => {
      pop.innerHTML = SORTS.map(s => '<button type="button" role="menuitemradio" class="p-sopt" data-v="' + s[0] + '" aria-checked="' + (s[0] === sort) + '">' + s[1] + '</button>').join('');
      $('#prdSortVal').textContent = SORTS.find(s => s[0] === sort)[1];
    };
    draw();
    btn.addEventListener('click', e => { e.stopPropagation(); const was = pop.hidden; closePops(); pop.hidden = !was; btn.setAttribute('aria-expanded', String(was)); });
    pop.addEventListener('click', e => { e.stopPropagation(); const o = e.target.closest('.p-sopt'); if (!o) return; sort = o.dataset.v; draw(); closePops(); btn.focus(); reloadList(); });
    sortPanel.close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  }

  /* ---------- status changes (row menu + bulk bar) ---------- */
  async function setStatus(ids, st) {
    try {
      await A.updateProductStatus(ids, st);
      toast(ids.length === 1 && byId[ids[0]] ? byId[ids[0]].name + ' ' + DONE[st] : ids.length + ' products updated');
      ids.forEach(id => picked.delete(id));
      await loadList(false);
    } catch (e) { toast('The status could not be updated. Please try again.'); }
  }

  /* ---------- deleting (always asks first) ---------- */
  function confirmDelete(ids) {
    const dlg = $('#prdDel'), one = ids.length === 1 ? byId[ids[0]] : null, n = ids.length;
    $('#prdDelT').textContent = one ? 'Delete this product?' : 'Delete ' + n + ' products?';
    $('#prdDelP').textContent = one ? one.name + ' (#' + one.sku + ')' : n + ' selected products';
    $('#prdDelW').textContent = 'This removes ' + (one ? 'it' : 'them') + ' from your catalogue and the shop for good and cannot be undone. Past orders are not affected. If you only want to hide ' + (one ? 'it' : 'them') + ', use Move to draft or Archive instead.';
    $('#prdDelM').textContent = '';
    const yes = $('#prdDelYes'); yes.disabled = false; yes.textContent = n > 1 ? 'Delete ' + n + ' products' : 'Delete product';
    dlg.dataset.ids = ids.join(','); dlg.showModal(); $('#prdDelNo').focus();
  }
  async function doDelete() {
    const dlg = $('#prdDel'), ids = dlg.dataset.ids.split(',').map(Number), yes = $('#prdDelYes'), label = yes.textContent;
    yes.disabled = true; yes.textContent = 'Deleting…';
    try {
      await A.deleteProducts(ids);
      const name = ids.length === 1 && byId[ids[0]] ? byId[ids[0]].name : '';
      dlg.close(); ids.forEach(id => picked.delete(id));
      toast(name ? name + ' was deleted' : ids.length + ' products were deleted');
      await Promise.all([loadList(false), loadSummary()]);
      if (!items.length && page > 1) { page--; await loadList(false); }
    } catch (e) { yes.disabled = false; yes.textContent = label; $('#prdDelM').textContent = 'The product could not be deleted. Please try again.'; }
  }

  /* ---------- the floating "..." menu (table rows and grid cards) ---------- */
  function rowMenu() {
    const menu = $('#prdMenu'); let from = null;
    const close = () => { menu.hidden = true; if (from) { from.setAttribute('aria-expanded', 'false'); from = null; } };
    rowMenu.close = close;
    $('.prd-card').addEventListener('click', e => {
      const b = e.target.closest('.p-more'); if (!b) return;
      e.stopPropagation();
      if (from === b) return close();
      const p = byId[b.dataset.id]; if (!p) return;
      closePops(); from = b; b.setAttribute('aria-expanded', 'true');
      const act = (st, ic, label) => p.status !== st ? '<a href="#" data-act="' + st + '" data-id="' + p.id + '">' + icon(ic) + label + '</a>' : '';
      menu.innerHTML = '<a href="' + editUrl(p) + '">' + icon('tag') + 'Edit product</a><a href="/shop.html" target="_blank" rel="noopener">' + icon('ext') + 'View in shop</a>' +
        act('Active', 'check', 'Set as active') + act('Draft', 'file', 'Move to draft') + act('Archived', 'box', 'Archive') +
        '<a href="#" class="danger" data-del="' + p.id + '">' + svg(IC.trash) + 'Delete product</a>';
      menu.hidden = false;
      const r = b.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
      menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
      menu.style.top = (r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    });
    menu.addEventListener('click', e => {
      e.stopPropagation();
      const del = e.target.closest('[data-del]');
      if (del) { e.preventDefault(); close(); confirmDelete([+del.dataset.del]); return; }
      const a = e.target.closest('[data-act]'), soon = e.target.closest('[data-soon]');
      if (a) { e.preventDefault(); close(); setStatus([+a.dataset.id], a.dataset.act); return; }
      if (soon) { e.preventDefault(); close(); toast(soon.dataset.soon + ' is coming in the next step.'); return; }
      if (e.target.closest('a')) close();
    });
  }

  function closePops() { filterPanel.close && filterPanel.close(); sortPanel.close && sortPanel.close(); rowMenu.close && rowMenu.close(); }
  function setView(v) { view = v; try { localStorage.setItem(VIEW_KEY, v); } catch (e) { } closePops(); draw(); }

  /* ---------- start ---------- */
  async function init() {
    await window.Admin.mount({ page: 'products' });
    filterPanel(); sortPanel(); rowMenu(); collectionDialog(); orgDialog(); priceDialog();
    $('#prdSearch').value = q;
    /* admin-products.html?style=Classic (from the Collections page) opens the list already filtered to that style */
    try { const st = new URLSearchParams(location.search).get('style'); if (st) { style = st; filterPanel.redraw && filterPanel.redraw(); } } catch (e) { }

    $('#prdTabs').addEventListener('click', e => { const b = e.target.closest('.p-tab'); if (b && b.dataset.s !== status) { status = b.dataset.s; reloadList(); } });
    $('#prdTabs').addEventListener('keydown', e => {
      const all = [...document.querySelectorAll('#prdTabs .p-tab')], i = all.indexOf(document.activeElement), k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
      if (i < 0 || k === undefined) return;
      e.preventDefault(); status = all[(k + all.length) % all.length].dataset.s; reloadList().then(() => { const n = document.querySelector('#prdTabs .p-tab[aria-selected=true]'); n && n.focus(); });
    });

    let timer; $('#prdSearch').addEventListener('input', e => { clearTimeout(timer); timer = setTimeout(() => { q = e.target.value.trim(); reloadList(); }, 250); });
    $('#prdPager').addEventListener('click', e => { const b = e.target.closest('.pg'); if (!b || b.disabled) return; page = +b.dataset.p; loadList().then(() => $('#prdTabs').scrollIntoView({ block: 'nearest', behavior: 'smooth' })); });
    $('#prdViewList').addEventListener('click', () => setView('list'));
    $('#prdViewGrid').addEventListener('click', () => setView('grid'));

    /* ticking rows */
    $('#prdAll').addEventListener('change', e => { items.forEach(p => e.target.checked ? picked.add(p.id) : picked.delete(p.id)); rows(); syncAll(); });
    $('#prdRows').addEventListener('change', e => { const c = e.target.closest('.p-ck'); if (!c) return; c.checked ? picked.add(+c.dataset.id) : picked.delete(+c.dataset.id); syncAll(); });
    $('#prdBulk').addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (b) setStatus([...picked], b.dataset.st); });
    $('#prdBulkDel').addEventListener('click', () => { confirmDelete([...picked]); });
    $('#prdDelNo').addEventListener('click', () => $('#prdDel').close());
    $('#prdDelX').addEventListener('click', () => $('#prdDel').close());
    $('#prdDelYes').addEventListener('click', doDelete);
    $('#prdDel').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
    $('#prdBulkClear').addEventListener('click', () => { picked.clear(); rows(); syncAll(); });

    /* "Clear filters" in the empty state, and the Collections cards (tap one to list just that style) */
    $('.prd-card').addEventListener('click', e => { if (e.target.closest('#prdReset')) { q = ''; style = ''; stock = ''; status = 'all'; $('#prdSearch').value = ''; filterPanel.redraw(); reloadList(); } });
    $('#prdCols').addEventListener('click', e => { const c = e.target.closest('[data-style]'); if (!c) return; style = c.dataset.style; status = 'all'; filterPanel.redraw(); reloadList().then(() => $('.prd-card').scrollIntoView({ block: 'start', behavior: 'smooth' })); });

    /* "Manage collection" opens the Collections page with that collection's pop-up */
    $('#prdCols').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) location.href = 'admin-collections.html?manage=' + encodeURIComponent(b.dataset.m); });

    document.addEventListener('click', closePops);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closePops(); });
    addEventListener('resize', () => rowMenu.close()); addEventListener('scroll', () => rowMenu.close(), { passive: true });
    document.querySelector('.table-w').addEventListener('scroll', () => rowMenu.close(), { passive: true });

    /* message left by the Add / Edit product page ("Classic Steel was updated") */
    try { const m = sessionStorage.getItem('velantis_admin_flash'); if (m) { sessionStorage.removeItem('velantis_admin_flash'); toast(m); } } catch (e) { }

    loadSummary(); loadList();
  }
  init();
})();