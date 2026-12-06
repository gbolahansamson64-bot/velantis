/* =====================================================================
   admin-demo-data.js  —  TEMPORARY SAMPLE DATA FOR THE ADMIN DASHBOARD
   ---------------------------------------------------------------------
   Everything in this file is placeholder data so the dashboard looks
   populated before the backend exists. It is read ONLY by
   admin-api.js (the data provider) when AdminAPI.mode === 'demo'.

   WHEN THE BACKEND IS READY:
     1. Set AdminAPI.mode = 'api' in admin-api.js.
     2. Delete this file and its <script> tag in admin-home.html.
   Nothing else in the admin code needs to change.

   This file never touches the customer site: it does not read or write
   localStorage ('velantis_orders:*', 'velantis_user', ...) and it does
   not modify assets/js/shop.js.
   The ONLY thing it stores is the status changes you make with "Update status"
   (key 'velantis_admin_demo_status'), so the demo remembers them when you move
   between pages. This disappears together with this file.
   ===================================================================== */
(() => {
  'use strict';
  const DAY = 864e5, HOUR = 36e5, now = Date.now(), LIVE_STATE = {};

  /* Read-only snapshot of the 30 watches in assets/js/shop.js (PRODUCTS) with the
     picture paths from the #shPics list in shop.html. The real catalogue will come
     from the products API later. Keep names/prices in step with shop.js until then. */
  const CATALOGUE = [
    {id:1,name:"Classic Steel",price:18000,img:"/products/classic-steel.webp"},
    {id:2,name:"Golden Elegance",price:22000,img:"/products/product-data2.webp"},
    {id:3,name:"Sport Pro",price:20000,img:"/products/product-data3.webp"},
    {id:4,name:"Azure Classic",price:17500,img:"/products/product-data4.webp"},
    {id:5,name:"Minimalist Edge",price:15000,img:"/products/product-data5.webp"},
    {id:6,name:"Timeless Silver",price:19000,img:"/products/product-data6.webp"},
    {id:7,name:"Noir Chrono",price:26500,img:"/products/product-data7.webp"},
    {id:8,name:"Emerald Reserve",price:24000,img:"/products/product-data8.webp"},
    {id:9,name:"Riviera Gold",price:31000,img:"/products/product-data9.webp"},
    {id:10,name:"Tide Diver",price:21500,img:"/products/product-data10.webp"},
    {id:11,name:"Heritage Tan",price:16500,img:"/products/product-data11.webp"},
    {id:12,name:"Slate Bold",price:28000,img:"/products/product-data12.webp"},
    {id:13,name:"Arctic Minimal",price:14000,img:"/products/product-data13.webp"},
    {id:14,name:"Pacific Sport",price:18500,img:"/products/product-data14.webp"},
    {id:15,name:"Regent Blue",price:23500,img:"/products/classic-steel.webp"},
    {id:16,name:"Sovereign Gold",price:38500,img:"/products/product-data2.webp"},
    {id:17,name:"Midnight Slim",price:12500,img:"/products/product-data3.webp"},
    {id:18,name:"Trail Runner",price:13500,img:"/products/product-data4.webp"},
    {id:19,name:"Verde Classic",price:19500,img:"/products/product-data5.webp"},
    {id:20,name:"Atlas Steel",price:27500,img:"/products/product-data6.webp"},
    {id:21,name:"Champagne Mist",price:25000,img:"/products/product-data7.webp"},
    {id:22,name:"Cobalt Edge",price:29500,img:"/products/product-data8.webp"},
    {id:23,name:"Dune Chrono",price:33000,img:"/products/product-data9.webp"},
    {id:24,name:"Pearl Classic",price:16000,img:"/products/product-data10.webp"},
    {id:25,name:"Onyx Pro",price:41000,img:"/products/product-data11.webp"},
    {id:26,name:"Seafoam Sport",price:15500,img:"/products/product-data12.webp"},
    {id:27,name:"Royal Azure",price:34500,img:"/products/product-data13.webp"},
    {id:28,name:"Ivory Minimal",price:11500,img:"/products/product-data14.webp"},
    {id:29,name:"Obsidian Gold",price:44500,img:"/products/classic-steel.webp"},
    {id:30,name:"Forest Diver",price:22500,img:"/products/product-data2.webp"},
  ];
  const byId = Object.fromEntries(CATALOGUE.map(p => [p.id, p]));

  /* small seeded random generator so the sample charts look the same on every reload */
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* ---- one entry per date range the dashboard can show ---- */
  const RANGES = {
    today: { label: 'Today',        vs: 'vs yesterday',        n: 24, unit: 'hour', sales: 48200,   orders: 3,   sessions: 214,  conv: 1.4, d: [6.1, 0, 4.2, -0.1],  seed: 11 },
    '7d':  { label: 'Last 7 days',  vs: 'vs last week',        n: 7,  unit: 'day',  sales: 158400,  orders: 9,   sessions: 612,  conv: 1.5, d: [9.4, 12.5, 6.8, 0.1], seed: 23 },
    '30d': { label: 'Last 30 days', vs: 'vs previous 30 days', n: 30, unit: 'day',  sales: 684500,  orders: 38,  sessions: 2486, conv: 2.8, d: [12.5, 8.3, 20.1, 0.2], seed: 37 },
    '90d': { label: 'Last 90 days', vs: 'vs previous 90 days', n: 90, unit: 'day',  sales: 1942800, orders: 107, sessions: 7310, conv: 2.4, d: [15.2, 10.3, 17.6, 0.3], seed: 51 }
  };

  function series(r, total, seed, shiftPeriods, step = 100) {   /* step: round each point to this (100 for naira, 1 for counts) */
    const rnd = rng(seed), w = [];
    for (let i = 0; i < r.n; i++) w.push(1 + .45 * (i / (r.n - 1)) + .25 * Math.sin(i * (r.unit === 'hour' ? .5 : .9) + seed) + (rnd() - .5) * .5);
    const sum = w.reduce((a, b) => a + b, 0), span = r.unit === 'hour' ? HOUR : DAY;
    const end = r.unit === 'hour' ? Math.floor(now / HOUR) * HOUR : new Date(now).setHours(0, 0, 0, 0);
    return w.map((x, i) => ({ t: end - (r.n - 1 - i) * span - shiftPeriods * r.n * span, v: Math.round(x / sum * total / step) * step }));
  }
  function spark(seed) { const rnd = rng(seed); return Array.from({ length: 12 }, (_, i) => 20 + i * 3 + rnd() * 16); }

  /* ---- recent orders (totals are built from real catalogue prices; shipping is ₦0 like checkout.js) ---- */
  const ORDER_DEFS = [
    { hrs: 3,  customer: 'Chidinma Eze',    method: 'Paystack',      pay: 'Paid',    ful: 'Processing', items: [[9, 1]] },
    { hrs: 20, customer: 'Michael Johnson', method: 'Bank Transfer', pay: 'Paid',    ful: 'Shipped',    items: [[16, 1]] },
    { hrs: 30, customer: 'Tunde Adebayo',   method: 'Flutterwave',   pay: 'Paid',    ful: 'Delivered',  items: [[1, 2]] },
    { hrs: 49, customer: 'Faith Okafor',    method: 'Paystack',      pay: 'Pending', ful: 'Processing', items: [[17, 1], [13, 1]] },
    { hrs: 74, customer: 'Daniel Uche',     method: 'Flutterwave',   pay: 'Paid',    ful: 'Delivered',  items: [[25, 1]] },
    { hrs: 98, customer: 'Amaka Obi',       method: 'Bank Transfer', pay: 'Pending', ful: 'Cancelled',  items: [[4, 1]] }
  ];
  /* Full list for the Orders page: 107 orders over the last 90 days, newest first. The first 6 are the hand-made ones above.
     Counts for the last 30 days: 38 orders, 34 paid, 4 payment-pending, 27 delivered, 5 shipped, 3 processing, 1 cancelled. */
  const CUSTOMERS = ['Blessing Eze', 'Samuel Okeke', 'Ngozi Adeyemi', 'Ibrahim Musa', 'Funke Alade', 'Chukwuemeka Nwosu', 'Aisha Bello', 'Tobi Ogunleye', 'Kelechi Obi', 'Zainab Yusuf', 'Emeka Okoro', 'Temitope Ajayi', 'Grace Ibe', 'Segun Balogun', 'Halima Sani', 'Victor Nnamdi', 'Yetunde Fashola', 'David Okon', 'Precious Udoh', 'Ayo Adewale', 'Mariam Lawal', 'Obinna Eze', 'Damilola Ojo', 'Ruth Ekanem'];
  const METHODS = ['Paystack', 'Flutterwave', 'Bank Transfer'];
  const orng = rng(2026);
  const RAW = ORDER_DEFS.map(o => ({ hrs: o.hrs, customer: o.customer, method: o.method, pay: o.pay, ful: o.ful, items: o.items.map(([id, q]) => [id, q]) }));
  const HRS_7D = [110, 128, 150], PAY_PENDING = [9, 20], PAID_OPEN = { 6: 'Processing', 7: 'Shipped', 8: 'Shipped', 10: 'Shipped', 11: 'Shipped' };
  for (let i = 6; i < 107; i++) {
    const hrs = i < 9 ? HRS_7D[i - 6] : i < 38 ? Math.round(175 + (i - 9) * (520 / 28) + orng() * 10) : Math.round(725 + (i - 38) * (1420 / 68) + orng() * 12);
    let pay = 'Paid', ful = 'Delivered';
    if (i < 38) { if (PAY_PENDING.includes(i)) { pay = 'Pending'; ful = 'Pending'; } else if (PAID_OPEN[i]) ful = PAID_OPEN[i]; }
    else if (i % 15 === 0) { pay = 'Pending'; ful = 'Cancelled'; }
    const r = orng(), n = r < .72 ? 1 : r < .92 ? 2 : 3, items = [];
    for (let k = 0; k < n; k++) { const p = CATALOGUE[Math.floor(orng() * CATALOGUE.length)]; if (!items.some(x => x[0] === p.id)) items.push([p.id, orng() < .12 ? 2 : 1]); }
    RAW.push({ hrs, customer: CUSTOMERS[Math.floor(orng() * CUSTOMERS.length)], method: METHODS[Math.floor(orng() * 3)], pay, ful, items });
  }
  const pad = n => String(n).padStart(2, '0'), seq = {};
  const ALL_ORDERS = RAW.slice().reverse().map(o => {                /* oldest first so the daily counter runs upwards */
    const d = new Date(now - o.hrs * HOUR), day = '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
    seq[day] = (seq[day] || 0) + 1;
    const items = o.items.map(([id, q]) => ({ id, name: byId[id].name, image: byId[id].img, qty: q, price: byId[id].price }));
    return { id: 'VL-' + day + '-' + String(seq[day]).padStart(3, '0'), customer: o.customer, date: d.toISOString(), paymentMethod: o.method,
      paymentStatus: o.pay, fulfilmentStatus: o.ful, items, total: items.reduce((t, x) => t + x.price * x.qty, 0) };
  }).reverse();
  const ORDERS = ALL_ORDERS.slice(0, 6);                             /* what the Overview "Recent orders" shows */

  /* ---- DEMO ONLY: status changes made with "Update status" ----
     The first statuses are kept in BASE so the sample timeline stays the same; every change is added on top of it.
     CHANGES = { orderId: [{ label, note?, time, tone?, pay, ful, cust }] } (oldest first), remembered in localStorage. */
  const CHANGES_KEY = 'velantis_admin_demo_status', PAY_OK = ['Pending', 'Paid'], FUL_OK = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
  const BASE = Object.fromEntries(ALL_ORDERS.map(o => [o.id, { pay: o.paymentStatus, ful: o.fulfilmentStatus }]));
  let CHANGES = {};
  try { CHANGES = JSON.parse(localStorage.getItem(CHANGES_KEY)) || {}; } catch (e) { CHANGES = {}; }
  ALL_ORDERS.forEach(o => {
    const list = CHANGES[o.id], last = list && list[list.length - 1];
    if (last && last.cust === o.customer) { o.paymentStatus = last.pay; o.fulfilmentStatus = last.ful; } else delete CHANGES[o.id];   /* order ids are date based, so ignore a stale change that now belongs to another order */
  });
  const findOrder = id => ALL_ORDERS.find(x => x.id.toLowerCase() === String(id || '').trim().toLowerCase());

  const RANGE_MS = { today: DAY, '7d': 7 * DAY, '30d': 30 * DAY, '90d': 90 * DAY };
  const inRange = (o, range) => now - Date.parse(o.date) <= (RANGE_MS[range] || RANGE_MS['30d']);
  const STATUS_MATCH = {
    all: () => true, paid: o => o.paymentStatus === 'Paid', pending: o => o.paymentStatus === 'Pending',
    processing: o => o.fulfilmentStatus === 'Processing', shipped: o => o.fulfilmentStatus === 'Shipped',
    delivered: o => o.fulfilmentStatus === 'Delivered', cancelled: o => o.fulfilmentStatus === 'Cancelled'
  };

  /* [productId, units sold in the last 30 days, % change vs previous period] */
  /* [productId, units left in stock] - watches running low, fewest first (same ids as the CATALOGUE above) */
  /* ---- Products page: sample inventory, styles and statuses for the 30 watches above ---- */
  const STYLE_IDS = { Classic: [1, 4, 6, 11, 15, 19, 24, 27], Elegant: [2, 5, 8, 9, 13, 17, 21], Sport: [3, 10, 14, 18, 23, 26, 28, 30], Bold: [7, 12, 16, 20, 22, 25, 29] };
  /* Collections page (demo only: renames and deletes are remembered in this browser; the real backend stores them in the database) */
  const BASE_COLS = Object.keys(STYLE_IDS), REN_KEY = 'velantis_admin_demo_col_renames', GONE_KEY = 'velantis_admin_demo_col_deleted';
  let RENAMES, GONE;
  try { RENAMES = JSON.parse(localStorage.getItem(REN_KEY)) || {}; } catch (e) { RENAMES = {}; }
  try { GONE = JSON.parse(localStorage.getItem(GONE_KEY)) || []; } catch (e) { GONE = []; }
  const saveCols = () => { try { localStorage.setItem(REN_KEY, JSON.stringify(RENAMES)); localStorage.setItem(GONE_KEY, JSON.stringify(GONE)); } catch (e) { } };
  const colId = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || encodeURIComponent(String(n).toLowerCase());
  const ren = v => { const k = Object.keys(RENAMES).find(x => x.toLowerCase() === String(v || '').toLowerCase()); return k ? RENAMES[k] : v; };
  const hasCol = n => Object.prototype.hasOwnProperty.call(STYLE_IDS, n);
  const colByID = id => Object.keys(STYLE_IDS).find(k => colId(k) === String(id));
  function renameKey(from, to) { const e = Object.entries(STYLE_IDS); e.forEach(([k]) => delete STYLE_IDS[k]); e.forEach(([k, v]) => { STYLE_IDS[k === from ? to : k] = v; }); }   /* keeps the card order */
  Object.entries(RENAMES).forEach(([from, to]) => { if (hasCol(from)) renameKey(from, to); });
  const STYLE = {}; Object.entries(STYLE_IDS).forEach(([name, ids]) => ids.forEach(id => STYLE[id] = name));
  const STOCK = { 29: 0, 21: 0, 14: 0, 16: 1, 9: 2, 25: 3, 7: 4, 23: 5, 12: 5 };   /* every other watch has 6+ in stock */
  const DRAFTS = [27, 28, 30], PROD_KEY = 'velantis_admin_demo_products', PROD_OK = ['Active', 'Draft', 'Archived'];
  let PCHANGES; try { PCHANGES = JSON.parse(localStorage.getItem(PROD_KEY)) || {}; } catch (e) { PCHANGES = {}; }
  const stockState = n => n === 0 ? 'out' : n <= 5 ? 'low' : 'in';
  const PRODUCTS = CATALOGUE.map(p => {
    const r = rng(p.id * 97 + 5), c = PCHANGES[p.id];
    return { id: p.id, sku: 'VL-' + (1000 + p.id), name: p.name, image: p.img, price: p.price, style: STYLE[p.id],
      stock: p.id in STOCK ? STOCK[p.id] : 6 + Math.floor(r() * 14), rating: +(4.4 + r() * .5).toFixed(1), reviews: 30 + Math.floor(r() * 100),
      status: c ? c.s : DRAFTS.includes(p.id) ? 'Draft' : 'Active', updated: c ? c.t : now - ((p.id * 7) % 30 + 1) * DAY - Math.floor(r() * DAY) };
  });
  /* watches with 5 or fewer left, fewest first: the Overview "Low stock" card */
  const LOW_STOCK = Object.entries(STOCK).map(([id, n]) => [+id, n]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const PSORT = {
    popular: (a, b) => b.reviews - a.reviews || a.id - b.id, newest: (a, b) => b.updated - a.updated, name: (a, b) => a.name.localeCompare(b.name),
    'price-asc': (a, b) => a.price - b.price, 'price-desc': (a, b) => b.price - a.price, stock: (a, b) => a.stock - b.stock
  };
  /* deleted products: remembered in the browser for the demo only (the real backend deletes them for good) */
  const DEL_KEY = 'velantis_admin_demo_deleted';
  let DELETED; try { DELETED = JSON.parse(localStorage.getItem(DEL_KEY)) || []; } catch (e) { DELETED = []; }
  function purge(ids) {
    let n = 0;
    ids.forEach(id => {
      const i = PRODUCTS.findIndex(p => p.id === id); if (i < 0) return;
      PRODUCTS.splice(i, 1); n++;
      Object.values(STYLE_IDS).forEach(a => { const j = a.indexOf(id); if (j >= 0) a.splice(j, 1); });
      const k = LOW_STOCK.findIndex(r => r[0] === id); if (k >= 0) LOW_STOCK.splice(k, 1);
    });
    return n;
  }
  /* TEMPORARY (demo mode only): watches added on the Add product page are kept in this browser, so they show in the Products list
     and on the shop page (shop.js reads the same key). The real backend replaces this: it saves them in the database instead. */
  const NEW_KEY = 'velantis_demo_catalogue';
  const DEMO_SAVE = false;   /* false = Publish / Save as draft do NOT save anything (waiting for the backend). true = the browser-only demo saving is switched back on. Also set DEMO_CATALOGUE in shop.js. */
  let NEWP; try { NEWP = DEMO_SAVE ? (JSON.parse(localStorage.getItem(NEW_KEY)) || []) : []; } catch (e) { NEWP = []; }
  if (!DEMO_SAVE) { try { localStorage.removeItem(NEW_KEY); indexedDB.deleteDatabase('velantis_demo_media'); } catch (e) { } }   /* clears the test watches saved earlier in this browser */
  const saveNew = () => { try { localStorage.setItem(NEW_KEY, JSON.stringify(NEWP)); } catch (e) { } };
  const styleName = v => Object.keys(STYLE_IDS).find(k => k.toLowerCase() === String(ren(v) || '').toLowerCase()) || Object.keys(STYLE_IDS)[0];
  function addNew(a) {
    const st = styleName(a.style), c = PCHANGES[a.id], img = (a.images && a.images[0]) || '';
    PRODUCTS.push({ id: a.id, sku: a.sku, name: a.title, image: img, price: a.price, style: st, stock: a.stock || 0, rating: 0, reviews: 0, status: c ? c.s : a.status, updated: c ? c.t : a.created });
    STYLE_IDS[st].push(a.id); byId[a.id] = { id: a.id, name: a.title, price: a.price, img };
  }
  NEWP.forEach(addNew);
  purge(DELETED);
  /* Edit product page (demo only): changes to the sample watches are remembered in this browser so the Products list reflects them.
     The shop page (shop.js) is NOT changed. The real backend saves edits in the database instead. */
  const EDIT_KEY = 'velantis_admin_demo_edits';
  let EDITS; try { EDITS = JSON.parse(localStorage.getItem(EDIT_KEY)) || {}; } catch (e) { EDITS = {}; }
  const saveEdits = () => { try { localStorage.setItem(EDIT_KEY, JSON.stringify(EDITS)); } catch (e) { } };
  function applyEdit(p, e) {
    p.name = e.title; p.sku = e.sku; p.price = e.price == null ? 0 : e.price; p.stock = e.stock == null ? 0 : e.stock;
    if ('image' in e) p.image = e.image || '';
    const st = styleName(e.style);
    if (st !== p.style) { Object.values(STYLE_IDS).forEach(a => { const j = a.indexOf(p.id); if (j >= 0) a.splice(j, 1); }); STYLE_IDS[st].push(p.id); p.style = st; }
    const k = LOW_STOCK.findIndex(r => r[0] === p.id); if (k >= 0) LOW_STOCK.splice(k, 1);
    if (p.stock <= 5) { LOW_STOCK.push([p.id, p.stock]); LOW_STOCK.sort((a, b) => a[1] - b[1] || a[0] - b[0]); }
  }
  Object.keys(EDITS).forEach(id => { const p = PRODUCTS.find(x => x.id === +id); if (p) applyEdit(p, EDITS[id]); });
  /* collections added with the "Add collection" button (demo only: remembered in this browser; the real backend stores them in the database) */
  const COL_KEY = 'velantis_admin_demo_collections';
  let COLS; try { COLS = JSON.parse(localStorage.getItem(COL_KEY)) || []; } catch (e) { COLS = []; }
  COLS.forEach(n => { if (!Object.prototype.hasOwnProperty.call(STYLE_IDS, n)) STYLE_IDS[n] = []; });
  GONE.forEach(n => { if (hasCol(n) && !STYLE_IDS[n].length) delete STYLE_IDS[n]; });   /* deleted collections (only empty ones can be deleted) */
  /* Product organisation (demo only: remembered in this browser; the real backend stores these lists in the database).
     The defaults are the choices the Add product page always had. */
  const OPT_KEY = 'velantis_admin_demo_options', OPT_LABEL = { gender: 'Gender', strap: 'Strap type', colour: 'Colour' };
  const OPT_DEFAULT = { gender: ['Men', 'Unisex'], strap: ['Metal', 'Leather', 'Silicone'], colour: ['Silver', 'Black', 'Gold', 'Blue', 'Green'] };
  let OPTS; try { OPTS = JSON.parse(localStorage.getItem(OPT_KEY)) || {}; } catch (e) { OPTS = {}; }
  Object.keys(OPT_DEFAULT).forEach(k => { if (!Array.isArray(OPTS[k]) || !OPTS[k].length) OPTS[k] = OPT_DEFAULT[k].slice(); });
  const optionList = () => Object.keys(OPT_LABEL).map(id => ({ id, label: OPT_LABEL[id], values: OPTS[id].slice() }));
  const TOP_30D = [[9, 6, 18], [1, 5, 12], [2, 4, 10], [16, 2, 6], [17, 6, 8], [25, 1, 5], [4, 3, 9], [13, 4, -4]];

  /* ---- Customers page (DEMO ONLY): one customer per name found in the sample orders, plus a few older ones.
     Email and phone are made up from the name. The real backend sends the real customers (see admin-api.js). ---- */
  const OLDER = [['Ifeanyi Chukwu', 62, 3, 54000], ['Hauwa Garba', 75, 2, 41500], ['Segun Balogun', 88, 4, 96000], ['Adaeze Nnamdi', 104, 1, 22500], ['Kunle Afolabi', 131, 2, 38000], ['Bisi Ogundipe', 160, 1, 15500], ['Musa Danjuma', 47, 2, 61000], ['Yetunde Coker', 52, 3, 72500]];
  /* deleted customers: remembered in the browser for the demo only (the real backend deletes the account for good) */
  const CUDEL_KEY = 'velantis_admin_demo_customers_deleted';
  let CUGONE; try { CUGONE = JSON.parse(localStorage.getItem(CUDEL_KEY)) || []; } catch (e) { CUGONE = []; }
  function customerList(withDeleted) {
    const map = {};
    ALL_ORDERS.forEach(o => {
      const t = Date.parse(o.date), c = map[o.customer] || (map[o.customer] = { name: o.customer, orders: 0, spent: 0, first: Infinity, last: 0 });
      c.orders++; c.first = Math.min(c.first, t); c.last = Math.max(c.last, t);
      if (o.fulfilmentStatus !== 'Cancelled') c.spent += o.total;
    });
    OLDER.forEach(([name, days, orders, spent]) => { if (!map[name]) map[name] = { name, orders, spent, first: now - (days + orders * 20) * DAY, last: now - days * DAY }; });
    return Object.values(map).sort((a, b) => b.last - a.last).map((c, i) => {
      let h = 0; for (const ch of c.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const fresh = now - c.first <= 30 * DAY && c.orders <= 1, recent = now - c.last <= 45 * DAY;
      return { id: 'CU-' + (1001 + i), name: c.name, email: c.name.toLowerCase().replace(/[^a-z ]/g, '').trim().replace(/\s+/g, '') + '@gmail.com',
        phone: '0' + ['803', '806', '810', '813', '816', '703', '705', '708'][h % 8] + String(1000000 + h % 8999999), orders: c.orders, spent: c.spent,
        firstOrder: new Date(c.first).toISOString(), lastOrder: new Date(c.last).toISOString(), status: fresh ? 'New' : recent ? 'Active' : 'Inactive' };
    }).filter(c => withDeleted || !CUGONE.includes(c.name));   /* ids are given out BEFORE the filter, so deleting one never renumbers the others */
  }
  const CSORT = { recent: (a, b) => Date.parse(b.lastOrder) - Date.parse(a.lastOrder), spent: (a, b) => b.spent - a.spent, orders: (a, b) => b.orders - a.orders || b.spent - a.spent, name: (a, b) => a.name.localeCompare(b.name) };

  /* ---------- Marketing (announcement bar) sample data ----------
     Kept in the browser (key 'velantis_admin_demo_marketing') so the page remembers what you publish / save while you click around.
     It never touches the shop. Disappears together with this file. */
  const MK_KEY = 'velantis_admin_demo_marketing', MK_POS = ['top', 'bottom'], MK_SPEED = ['slow', 'normal', 'fast'];
  const mkHex = v => { v = String(v || '').trim().replace(/^#/, ''); if (/^[0-9a-f]{3}$/i.test(v)) v = v.replace(/./g, c => c + c); return /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toUpperCase() : ''; };
  const mkLinkOk = h => !h || /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(h);
  function mkSeed() {
    const h = [
      ['Welcome to Velantis \u2014 timeless luxury watches, delivered across Nigeria', '', '', '#B98B43', 'Published', 1],
      ['Free shipping on orders over \u20A650,000!', '', '', '#000000', 'Published', 6],
      ['Limited time: 20% off on all watches!', '/shop.html', 'Shop now', '#D4AF37', 'Published', 9],
      ['New Collection Now Live!', '/shop.html', 'Explore', '#1A1A1A', 'Saved', 14],
      ['Shop Smart. Live Luxuriously.', '', '', '#ECE3DA', 'Saved', 19],
      ['Black Friday Deals \u2013 Up to 40% OFF!', '/shop.html', 'Shop the sale', '#000000', 'Published', 24]
    ].map((r, i) => ({ id: 'AN-' + (1001 + i), text: r[0], link: r[1], linkText: r[2], color: r[3], status: r[4], date: now - r[5] * DAY - (i * 37 + 11) * 60000 }));
    return { liveId: 'AN-1001', publishedAt: now - 1 * DAY, settings: { defaultColor: '#000000', position: 'top', speed: 'normal' }, history: h, next: 1007 };
  }
  let MK = null;
  const mkGet = () => { if (!MK) { try { MK = JSON.parse(localStorage.getItem(MK_KEY)); } catch (e) { } if (!MK || !Array.isArray(MK.history)) MK = mkSeed(); } return MK; };
  const mkSave = () => { try { localStorage.setItem(MK_KEY, JSON.stringify(MK)); } catch (e) { } };
  const mkLive = () => { const m = mkGet(), it = m.history.find(x => x.id === m.liveId); return it ? { id: it.id, text: it.text, link: it.link, linkText: it.linkText, color: it.color, publishedAt: m.publishedAt } : null; };
  const mkBad = () => { const e = new Error('Admin API 422'); return e; };
  function mkClean(b) {
    b = b || {};
    const o = { text: String(b.text || '').trim(), link: String(b.link || '').trim(), linkText: String(b.linkText || '').trim(), color: mkHex(b.color) };
    if (!o.text || o.text.length > 100 || o.link.length > 200 || !mkLinkOk(o.link) || o.linkText.length > 20 || !o.color) throw mkBad();
    return o;
  }
  function mkAdd(b, publish) {
    const m = mkGet(), o = mkClean(b);
    let it = m.history.find(x => x.text === o.text && x.link === o.link && x.linkText === o.linkText && x.color === o.color);   /* identical one: reuse it instead of adding a duplicate */
    if (it) { m.history.splice(m.history.indexOf(it), 1); it.date = now; if (publish) it.status = 'Published'; }
    else it = Object.assign({ id: 'AN-' + (m.next++), status: publish ? 'Published' : 'Saved', date: Date.now() }, o);
    m.history.unshift(it);
    if (publish) { m.liveId = it.id; m.publishedAt = Date.now(); }
    mkSave();
    return { live: mkLive(), item: Object.assign({}, it) };
  }

  /* ---------- Reviews sample data ----------
     Kept in the browser (key 'velantis_admin_demo_reviews_v2') so the page remembers what you approve / delete while you click around.
     It never reads or writes the shop's own review storage. Disappears together with this file.
     type 'product' = a review of one watch (pid = the watch), type 'site' = a review of the website (shown on the homepage). */
  const RV_KEY = 'velantis_admin_demo_reviews_v2', RV_STATUS = ['pending', 'approved', 'deleted'];
  /* PLACEHOLDER for the backend developer:
     a PRODUCT review can be written by a GUEST (no account, reviewerType 'guest', customerId null) or by a CUSTOMER (has an account, reviewerType 'customer', customerId set).
     a WEBSITE review ('site') can only be written by a CUSTOMER.
     In this sample data the names below are the guests. A guest who gives no name is saved as 'Guest User' and shows as Anonymous. */
  const GUESTS = ['Guest User', 'Aisha Bello', 'Funke Adeyemi', 'Segun Ogunleye'];
  function rvSeed() {
    const R = [
      /* type, name, city, rating, title, text, status, minutes ago, watch id */
      ['product', 'David Emmanuel', 'Lagos', 5, '', 'Absolutely stunning watch! The quality is top-notch and delivery was super fast. VELANTIS never disappoints.', 'pending', 2 * 1440 + 95, 1],
      ['site', 'James Adekunle', 'Abuja', 5, '', 'VELANTIS is a premium brand. The design, delivery and customer service are just perfect.', 'approved', 3 * 1440 + 40, 0],
      ['product', 'Halima Rabiu', 'Kaduna', 4, 'Looks far more expensive', 'Clean dial and a very comfortable strap. I wear it to work every day and keep getting asked where it is from.', 'pending', 190, 4],
      ['product', 'Aisha Bello', 'Kano', 4, 'Great everyday watch', 'Lovely finish and the strap is soft. It is a little larger than I expected but I really like it.', 'pending', 1 * 1440 + 310, 9],
      ['site', 'Chioma Okafor', 'Port Harcourt', 5, '', 'I ordered on Monday and it arrived on Thursday. The packaging already felt like a gift.', 'pending', 1 * 1440 + 640, 0],
      ['product', 'Tunde Alabi', 'Ibadan', 3, 'Good, not perfect', 'Looks great but the strap was stiff at first. Support helped me adjust it and it is fine now.', 'approved', 6 * 1440 + 120, 25],
      ['product', 'Ngozi Eze', 'Enugu', 5, 'Worth every naira', 'The finish is clean, it feels solid and it keeps good time. I have already ordered a second one for my brother.', 'approved', 8 * 1440 + 20, 7],
      ['site', 'Ibrahim Sani', 'Kano', 4, '', 'Easy to shop and the watch matched the photos. I would love to see more payment options.', 'approved', 11 * 1440 + 200, 0],
      ['product', 'Funke Adeyemi', 'Lagos', 2, 'Colour was different', 'The dial looks a little different from the pictures online. Customer service was polite about it though.', 'pending', 13 * 1440 + 55, 21],
      ['product', 'Emeka Nwosu', 'Benin City', 5, 'A gift she loved', 'Bought it for my wife and she has not taken it off since. Great packaging too.', 'approved', 16 * 1440 + 400, 2],
      ['site', 'Blessing Udo', 'Akure', 5, '', 'Beautiful website and the live chat answered me in minutes. Highly recommended.', 'approved', 19 * 1440 + 15, 0],
      ['product', 'Segun Ogunleye', 'Lagos', 1, 'Scratch on the case', 'Mine arrived with a small scratch on the case. I am still waiting for a replacement to be arranged.', 'pending', 22 * 1440 + 300, 10],
      ['site', 'Chidi Kalu', 'Enugu', 5, '', 'Buy cheap followers and watches on my page!!! Click the link in my bio for 90% off everything.', 'deleted', 24 * 1440 + 90, 0],
      ['product', 'Zainab Musa', 'Abuja', 4, 'Elegant and light', 'Very elegant and light on the wrist. The gold tone is not too loud, which is exactly what I wanted.', 'approved', 27 * 1440 + 250, 16],
      ['product', 'Kemi Lawal', 'Lagos', 5, 'Bold in the best way', 'The case has real presence and the strap is excellent. People notice it as soon as I walk in.', 'approved', 40 * 1440 + 60, 12],
      ['site', 'Yusuf Danjuma', 'Kano', 4, '', 'Smooth checkout and fast delivery to Kano. The watch box is lovely.', 'approved', 52 * 1440 + 180, 0],
      ['product', 'Adaeze Ibe', 'Port Harcourt', 5, 'Timeless', 'Simple, silver and exactly as pictured. It goes with everything I own.', 'approved', 66 * 1440 + 30, 6],
      ['product', 'Guest User', '', 4, 'Nice watch, but the strap feels a bit loose', 'Nice watch, but the strap feels a bit loose. Otherwise it looks great for the price.', 'pending', 5 * 1440 + 30, 3],
      ['product', 'Guest User', '', 5, '', 'Absolutely stunning watch. Worth every naira.', 'approved', 9 * 1440 + 200, 5],
      ['product', 'Femi Taiwo', 'Ibadan', 3, 'Okay for the price', 'Does the job and looks fine. I expected the strap holes to be a bit more finished.', 'deleted', 74 * 1440 + 500, 14]
    ];
    return { next: R.length + 1001, items: R.map((r, i) => ({ id: 'RV-' + (1001 + i), type: r[0], name: r[1], city: r[2], reviewerType: GUESTS.indexOf(r[1]) < 0 || r[0] === 'site' ? 'customer' : 'guest', customerId: GUESTS.indexOf(r[1]) < 0 || r[0] === 'site' ? 'CU-' + (2001 + i) : null, verified: GUESTS.indexOf(r[1]) < 0 || r[0] === 'site', rating: r[3], title: r[4], text: r[5], status: r[6], date: Date.now() - r[7] * 60000, pid: r[8] || 0 })) };
  }
  let RV = null;
  const rvGet = () => { if (!RV) { try { RV = JSON.parse(localStorage.getItem(RV_KEY)); } catch (e) { } if (!RV || !Array.isArray(RV.items)) RV = rvSeed(); } return RV; };
  const rvSave = () => { try { localStorage.setItem(RV_KEY, JSON.stringify(RV)); } catch (e) { } };
  const rvOut = r => {
    const o = { id: r.id, type: r.type, name: r.name, city: r.city, reviewerType: r.type === 'site' ? 'customer' : (r.reviewerType || (r.verified === false ? 'guest' : 'customer')), customerId: r.customerId || null, verified: !!r.verified, rating: r.rating, title: r.title, text: r.text, status: r.status, date: r.date };
    if (r.type === 'product' && byId[r.pid]) o.product = { id: r.pid, name: byId[r.pid].name, image: byId[r.pid].img };
    return o;
  };
  const rvCount = list => ({ all: list.filter(r => r.status !== 'deleted').length, pending: list.filter(r => r.status === 'pending').length, approved: list.filter(r => r.status === 'approved').length, deleted: list.filter(r => r.status === 'deleted').length });
  const RV_SORT = { new: (a, b) => b.date - a.date, old: (a, b) => a.date - b.date, high: (a, b) => b.rating - a.rating || b.date - a.date, low: (a, b) => a.rating - b.rating || b.date - a.date };
  const RV_ALL = () => rvGet().items;
  const rvFind = id => { const r = rvGet().items.find(x => x.id === id); if (!r) throw new Error('Admin API 404'); return r; };

  /* ---------- LIVE CHAT SAMPLE DATA (Live Chat page) ----------
     42 conversations (31 from customers, 11 from guests). The first 6 are hand-made; the rest are generated.
     Kept in the browser (key 'velantis_admin_demo_chats_v1') so the page remembers what you send, resolve and delete
     while you click around. It never reads or writes anything the shop stores. Disappears together with this file.
     kind 'customer' = has an account (verified), kind 'guest' = anonymous visitor (name is '' unless they typed one).
     Message from: 'visitor' | 'admin'.  unread = visitor messages the admin has not opened yet. */
  const LC_KEY = 'velantis_admin_demo_chats_v1', LC_STATUS = ['open', 'resolved'], MIN = 6e4;
  function lcSeed() {
    let mn = 0;
    const msg = ([from, text, mins]) => ({ id: 'M-' + (++mn), from: from === 'a' ? 'admin' : 'visitor', text, time: now - mins * MIN });
    /* id, kind, name, email, status, unread, [from (v = visitor, a = admin), text, minutes ago] */
    const H = [
      ['LC-7842', 'guest',    '',               '',                           'open', 1, [['v', 'Is this watch water resistant?', 5], ['a', 'Yes, it is water resistant. You can wear it in light rain and while washing hands.', 4], ['v', 'Thanks! \u{1F64F}', 2]]],
      ['LC-7841', 'customer', 'James Adekunle', 'james.adekunle@example.com', 'open', 2, [['v', 'Hello, I am looking at the Classic Steel.', 52], ['v', 'Do you have this in silver?', 47]]],
      ['LC-7840', 'guest',    '',               '',                           'open', 1, [['v', 'What\u2019s the delivery time?', 75]]],
      ['LC-7839', 'customer', 'Mary Johnson',   'mary.johnson@example.com',   'open', 0, [['v', 'Can I return this product?', 109]]],
      ['LC-7838', 'guest',    '',               '',                           'open', 0, [['v', 'Is there a discount?', 200]]],
      ['LC-7837', 'customer', 'Daniel Okafor',  'daniel.okafor@example.com',  'open', 0, [['v', 'Hello, I ordered the Sport Pro last week. Has it shipped?', 310], ['a', 'Hi Daniel! Yes, it shipped yesterday and should reach you tomorrow.', 296], ['v', 'Thank you!', 275]]]
    ];
    const NAMES = ['Blessing Eze', 'Samuel Okeke', 'Ngozi Adeyemi', 'Ibrahim Musa', 'Funke Alade', 'Chukwuemeka Nwosu', 'Aisha Bello', 'Tobi Ogunleye', 'Kelechi Obi', 'Zainab Yusuf', 'Emeka Okoro', 'Temitope Ajayi', 'Grace Ibe', 'Segun Balogun', 'Halima Sani', 'Victor Nnamdi', 'Yetunde Fashola', 'David Okon', 'Precious Udoh', 'Ayo Adewale', 'Mariam Lawal', 'Obinna Eze', 'Damilola Ojo', 'Ruth Ekanem', 'Chioma Okafor', 'Kemi Lawal', 'Tunde Alabi', 'Adaeze Ibe'];
    const ASK = ['Do you ship outside Lagos?', 'Is the Riviera Gold still in stock?', 'How long does the warranty last?', 'Can I pay on delivery?', 'Do you have a size guide for the straps?', 'Can I change the delivery address?', 'Is the Noir Chrono available in black?', 'Do you offer gift wrapping?', 'My order has not arrived yet.', 'Can I exchange it for a different colour?', 'Which watch would you recommend as a gift?', 'Is the Sport Pro waterproof?', 'Do you accept bank transfer?', 'How do I track my order?', 'Do you do engraving?'];
    const ANS = ['Yes, we deliver nationwide. Lagos takes 1 to 2 days and other states 2 to 4 days.', 'Yes, it is available. Would you like me to help you place the order?', 'The warranty covers 12 months from the delivery date.', 'We accept Paystack, Flutterwave and bank transfer. Pay on delivery is not available yet.', 'Of course. The strap size is on each product page, under details.', 'Please send me your order number and the new address and I will update it.', 'Let me check that for you. One moment please.', 'Yes, we can gift wrap it for free. Just tell us at checkout.', 'I am sorry about the delay. Please share your order number so I can check it right away.', 'Yes, within 7 days of delivery, as long as the watch is unworn.'];
    const THX = ['Thanks!', 'Thank you so much.', 'Great, thank you.', 'Perfect, thanks for your help.', 'Okay, noted. Thanks!'];
    const r = rng(4242), pick = a => a[Math.floor(r() * a.length)];
    let ci = 0;
    for (let i = 0; i < 36; i++) {
      const guest = i % 9 === 2 || i % 9 === 6, age = Math.round(400 + i * 1100 + r() * 300), thanks = r() < .65;
      const m = [['v', pick(ASK), age], ['a', pick(ANS), age - 2 - Math.round(r() * 7)]];
      if (thanks) m.push(['v', pick(THX), age - 15 - Math.round(r() * 20)]);
      const name = guest ? '' : NAMES[ci++ % NAMES.length];
      H.push(['LC-' + (7836 - i), guest ? 'guest' : 'customer', name, guest ? '' : name.toLowerCase().replace(/[^a-z ]/g, '').replace(' ', '.') + '@example.com', age < 1440 && !thanks ? 'open' : 'resolved', 0, m]);
    }
    const items = H.map((h, i) => ({ id: h[0], kind: h[1], name: h[2], email: h[3], customerId: h[1] === 'customer' ? 'CU-' + (3001 + i) : null, status: h[4], unread: h[5], messages: h[6].map(msg) }));
    return { next: mn, items };
  }
  let LC = null;
  const lcGet = () => { if (!LC) { try { LC = JSON.parse(localStorage.getItem(LC_KEY)); } catch (e) { } if (!LC || !Array.isArray(LC.items)) LC = lcSeed(); } return LC; };
  const lcSave = () => { try { localStorage.setItem(LC_KEY, JSON.stringify(LC)); } catch (e) { } };
  const lcAll = () => lcGet().items;
  const lcLast = c => c.messages[c.messages.length - 1];
  const lcFind = id => { const c = lcAll().find(x => x.id === id); if (!c) throw new Error('Admin API 404'); return c; };
  const lcOut = c => { const m = lcLast(c); return { id: c.id, kind: c.kind, name: c.name || '', customerId: c.customerId || null, email: c.email || '', verified: c.kind === 'customer', status: c.status, unread: c.unread, lastMessage: { text: m.text, from: m.from, time: m.time }, started: c.messages[0].time, updated: m.time }; };
  const lcCounts = list => ({ all: list.length, unread: list.filter(c => c.unread > 0).length, open: list.filter(c => c.status === 'open').length, resolved: list.filter(c => c.status === 'resolved').length, customers: list.filter(c => c.kind === 'customer').length, guests: list.filter(c => c.kind === 'guest').length });
  const LC_FILTER = { all: () => true, unread: c => c.unread > 0, open: c => c.status === 'open', resolved: c => c.status === 'resolved', customers: c => c.kind === 'customer', guests: c => c.kind === 'guest' };

  /* ---------- Settings sample data ----------
     Kept in the browser (key 'velantis_admin_demo_settings_v1') so the page remembers what you save while you click around.
     The sidebar and top bar read the profile and the store open / closed state from here too.
     A password is NEVER stored: changePassword only records the day it was changed (a demo cannot check the current one).
     It never touches the shop, with one exception: until the backend is live the shop's checkout.js reads the saved delivery fees (shipping) and, for the shop page's Price Range slider, the shop values (saved from the Products page > Product organisation > Price range) from this same key. Disappears together with this file. */
  const ST_KEY = 'velantis_admin_demo_settings_v1';
  const stSeed = () => ({
    profile: { name: 'Gbolly', email: 'owner@velantis.com', phone: '', role: 'Store owner', avatar: '' },
    store: { name: 'Velantis', tagline: 'Timeless luxury watches, delivered across Nigeria', email: 'support@velantis.com', phone: '', whatsapp: '', address: { line1: '', city: 'Lagos', state: 'Lagos', country: 'Nigeria' }, online: true },
    shipping: { freeOver: 0, stateFees: [], deliveryMin: 2, deliveryMax: 5, deliveryNote: '' },      /* stateFees = [{ state, fee }]: the states the owner added with their delivery fee (a state not listed has no fee yet) */
    shop: { priceMin: 10000, priceMax: 100000, priceStep: 1000 },                                 /* the shop page's Price Range slider (whole naira). Edited on the Products page, not on Settings */
    payments: { methods: { paystack: true, flutterwave: true, bankTransfer: true }, bank: { bankName: '', accountName: '', accountNumber: '' } },
    notifications: { email: 'owner@velantis.com', types: { order: { app: true, email: true }, chat: { app: true, email: false }, stock: { app: true, email: true }, review: { app: true, email: false } } },
    security: { passwordChangedAt: null }
  });
  let ST = null;
  const stGet = () => { if (!ST) { let o = null; try { o = JSON.parse(localStorage.getItem(ST_KEY)); } catch (e) { } ST = Object.assign(stSeed(), o && typeof o === 'object' ? o : {}); } return ST; };
  const stSave = () => { try { localStorage.setItem(ST_KEY, JSON.stringify(ST)); } catch (e) { } };
  const stOut = o => JSON.parse(JSON.stringify(o));
  const stBad = () => new Error('Admin API 422');
  const ST_STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];
  const stText = (v, min, max) => { v = String(v == null ? '' : v).trim(); if (v.length < min || v.length > max) throw stBad(); return v; };
  const stMail = v => { v = String(v || '').trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || v.length > 120) throw stBad(); return v; };
  const stPhone = v => { v = String(v || '').trim(); if (v && !/^[+()\d][\d\s()+-]{6,19}$/.test(v)) throw stBad(); return v; };
  const stInt = (v, a, b) => { if (typeof v !== 'number' || !Number.isInteger(v) || v < a || v > b) throw stBad(); return v; };
  const stBool = v => { if (typeof v !== 'boolean') throw stBad(); return v; };

  /* ---------- Team sample data ----------
     Kept in the browser (key 'velantis_admin_demo_team_v1'). The owner comes from Settings > Profile.
     A team member can open only the pages the owner ticked for them (member.access). There is no login in the demo, so "Preview as" on the Team page
     (setPreview) makes the whole dashboard behave as that member until you press Exit preview. Disappears together with this file. */
  const TM_KEY = 'velantis_admin_demo_team_v1', STAFF_ROLE = 'Team member', DEFAULT_ACCESS = ['orders', 'chat'];
  const ASSIGNABLE = ['overview', 'orders', 'products', 'customers', 'analytics', 'reports', 'live', 'marketing', 'reviews', 'chat'];   /* everything except Team and Settings */
  let TM = null;
  const tmGet = () => { if (!TM) { let o = null; try { o = JSON.parse(localStorage.getItem(TM_KEY)); } catch (e) { } TM = o && Array.isArray(o.staff) ? o : { n: 2001, preview: null, staff: [{ id: 'TM-2001', name: 'Amaka Obi', email: 'amaka@example.com', status: 'active', access: DEFAULT_ACCESS.slice(), added: now - 12 * DAY, lastActive: now - 2 * HOUR }] }; TM.staff.forEach(m => { if (!Array.isArray(m.access)) m.access = DEFAULT_ACCESS.slice(); }); } return TM; };
  const tmAccess = a => { if (!Array.isArray(a) || !a.length || a.some(x => ASSIGNABLE.indexOf(x) < 0)) throw stBad(); return ASSIGNABLE.filter(x => a.indexOf(x) >= 0); };
  const tmSave = () => { try { localStorage.setItem(TM_KEY, JSON.stringify(TM)); } catch (e) { } };
  const tmFind = id => { const m = tmGet().staff.find(x => x.id === id); if (!m) throw new Error('Admin API 404'); return m; };
  const tmOut = m => ({ id: m.id, name: m.name, email: m.email, role: 'staff', status: m.status, access: m.access.slice(), added: m.added, lastActive: m.lastActive });

  const api = {
    /* the signed-in admin and the store state come from Settings, so the sidebar / top bar follow what you save there.
       While previewing a team member (Team page > Preview as) this answers as that member. */
    get admin() {
      const t = tmGet(), m = t.preview && t.staff.find(x => x.id === t.preview);
      if (m) return { name: m.name, role: STAFF_ROLE, initial: (m.name.trim().charAt(0) || '?').toUpperCase(), avatar: '', access: m.access.slice(), preview: true };
      const p = stGet().profile; return { name: p.name, role: p.role, initial: (p.name.trim().charAt(0) || '?').toUpperCase(), avatar: p.avatar, access: ['*'] };
    },
    get store() { return { online: stGet().store.online, url: '/index.html' }; },

    overview(range) {
      const r = RANGES[range] || RANGES['30d'], f = r.sales / RANGES['30d'].sales;
      return {
        range: range, label: r.label, compareLabel: r.vs, unit: r.unit,
        kpis: [
          { id: 'sales',      label: 'Total sales',     value: r.sales,    format: 'currency', delta: r.d[0], spark: spark(r.seed + 1) },
          { id: 'orders',     label: 'Orders',          value: r.orders,   format: 'number',   delta: r.d[1], spark: spark(r.seed + 2) },
          { id: 'sessions',   label: 'Store sessions',  value: r.sessions, format: 'number',   delta: r.d[2], spark: spark(r.seed + 3) },
          { id: 'conversion', label: 'Conversion rate', value: r.conv,     format: 'percent',  delta: r.d[3], deltaUnit: 'pts', spark: spark(r.seed + 4) }
        ],
        sales: { current: series(r, r.sales, r.seed, 0), previous: series(r, Math.round(r.sales / (1 + r.d[0] / 100)), r.seed + 7, 1) },
        topProducts: TOP_30D.map(([id, u, ch]) => { const units = Math.max(1, Math.round(u * f)); return { id, name: byId[id].name, image: byId[id].img, unitsSold: units, revenue: units * byId[id].price, change: ch }; })
          .sort((a, b) => b.revenue - a.revenue),
        recentOrders: ORDERS,
        lowStock: LOW_STOCK.map(([id, stock]) => ({ id, name: byId[id].name, image: byId[id].img, price: byId[id].price, stock })),
        storeHealth: [
          { id: 'catalogue', label: 'Product catalogue ready', done: true },
          { id: 'delivery',  label: 'Delivery settings',       done: true },
          { id: 'support',   label: 'Customer support',        done: true },
          { id: 'payments',  label: 'Payment configuration',   done: false, hint: 'Connect Paystack or Flutterwave' },
          { id: 'chat',      label: 'Live chat configuration', done: false, hint: 'Choose who answers chats' }
        ]
      };
    },

    /* Orders page list. query = { range, status, q, method, page, pageSize }
       status: all | paid | pending (payment) | processing | shipped | delivered | cancelled (fulfilment)
       counts are for the chosen range + search + method, so the tabs always add up. */
    orders(query) {
      const o = query || {}, size = Math.max(1, +o.pageSize || 8), q = (o.q || '').toLowerCase().trim();
      const base = ALL_ORDERS.filter(x => inRange(x, o.range) && (!o.method || x.paymentMethod === o.method) && (!q || x.id.toLowerCase().includes(q) || x.customer.toLowerCase().includes(q)));
      const counts = {}; Object.keys(STATUS_MATCH).forEach(k => counts[k] = base.filter(STATUS_MATCH[k]).length);
      const list = base.filter(STATUS_MATCH[o.status] || STATUS_MATCH.all), pages = Math.max(1, Math.ceil(list.length / size)), page = Math.min(pages, Math.max(1, +o.page || 1));
      return { items: list.slice((page - 1) * size, page * size), total: list.length, page, pageSize: size, counts };
    },

    /* Order details page: GET /api/admin/orders/:id  (null = not found). Contact details, address, payment reference and the
       timeline are SAMPLE values made up from the order so the page looks real; the backend must send the real ones. */
    order(id) {
      const o = findOrder(id); if (!o) return null;
      let h = 0; for (const c of o.id + o.customer) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      const t0 = Date.parse(o.date), cap = t => Math.min(t, now), MIN = 6e4;
      const PLACES = [['12 Admiralty Way, Lekki Phase 1', 'Lagos', 'Lagos'], ['45 Ogui Road', 'Enugu', 'Enugu'], ['8 Aminu Kano Crescent, Wuse 2', 'Abuja', 'FCT'], ['23 Ikorodu Road, Yaba', 'Lagos', 'Lagos'], ['5 Rumuola Road', 'Port Harcourt', 'Rivers'], ['17 Ring Road, Bodija', 'Ibadan', 'Oyo']];
      const pl = PLACES[h % PLACES.length], paid = BASE[o.id].pay === 'Paid', f = BASE[o.id].ful, cancelled = f === 'Cancelled';
      const tl = [{ label: 'Order placed', time: t0 }];
      if (paid) tl.push({ label: 'Payment received via ' + o.paymentMethod, time: cap(t0 + 4 * MIN) });
      else if (!cancelled) tl.push({ label: 'Awaiting payment', time: cap(t0 + MIN) });
      if (paid && !cancelled) tl.push({ label: 'Order is being prepared', time: cap(t0 + 40 * MIN) });
      if (f === 'Shipped' || f === 'Delivered') tl.push({ label: 'Order shipped', time: cap(t0 + 14 * HOUR) });
      if (f === 'Delivered') tl.push({ label: 'Order delivered', time: cap(t0 + 52 * HOUR) });
      if (cancelled) tl.push({ label: 'Order cancelled', time: cap(t0 + 26 * HOUR), tone: 'bad' });
      (CHANGES[o.id] || []).forEach(c => tl.push({ label: c.label, time: c.time, tone: c.tone, note: c.note }));   /* changes made with "Update status" */
      tl.sort((a, b) => a.time - b.time).reverse();
      const subtotal = o.items.reduce((t, x) => t + x.price * x.qty, 0);
      return Object.assign({}, o, {
        email: o.customer.toLowerCase().replace(/[^a-z ]/g, '').trim().replace(/\s+/g, '.') + '@example.com',
        phone: '+234 ' + ['803', '805', '807', '810', '812', '901', '902', '908'][h % 8] + ' ' + (100 + h % 900) + ' ' + (1000 + (h >> 3) % 9000),
        shippingAddress: { line1: pl[0], city: pl[1], state: pl[2], country: 'Nigeria' },
        paymentRef: (o.paymentMethod === 'Paystack' ? 'PSK' : o.paymentMethod === 'Flutterwave' ? 'FLW' : 'TRF') + '-' + h.toString(36).toUpperCase().padStart(8, '0').slice(0, 8),
        subtotal, shipping: o.total - subtotal, timeline: tl
      });
    },

    /* Update status: PATCH /api/admin/orders/:id/status  { paymentStatus?, fulfilmentStatus?, note? }  ->  the updated order (same as order())
       paymentStatus may only be changed on Bank Transfer orders; for Paystack / Flutterwave the gateway sets it (answer 422 otherwise). */
    updateOrderStatus(id, change) {
      const o = findOrder(id); if (!o) throw new Error('Admin API 404');
      const c = change || {}, pay = c.paymentStatus || o.paymentStatus, ful = c.fulfilmentStatus || o.fulfilmentStatus;
      if (!PAY_OK.includes(pay) || !FUL_OK.includes(ful)) throw new Error('Admin API 422');
      if (pay !== o.paymentStatus && o.paymentMethod !== 'Bank Transfer') throw new Error('Admin API 422');
      if (ful === 'Cancelled' && o.fulfilmentStatus === 'Delivered') throw new Error('Admin API 422');   /* a delivered order cannot be cancelled */   /* Paystack / Flutterwave set the payment status themselves */
      const note = String(c.note || '').trim().slice(0, 200), t = Date.now(), evs = [];
      const FUL_LABEL = { Pending: 'Order set back to pending', Processing: 'Order is being prepared', Shipped: 'Order shipped', Delivered: 'Order delivered', Cancelled: 'Order cancelled' };
      if (pay !== o.paymentStatus) evs.push({ label: pay === 'Paid' ? 'Payment marked as paid' : 'Payment marked as pending', time: t });
      if (ful !== o.fulfilmentStatus) evs.push({ label: FUL_LABEL[ful], time: t + 1, tone: ful === 'Cancelled' ? 'bad' : undefined });
      if (note) { if (evs.length) evs[evs.length - 1].note = note; else evs.push({ label: 'Note added', time: t, note }); }
      if (evs.length) {
        CHANGES[o.id] = (CHANGES[o.id] || []).concat(evs.map(e => Object.assign(e, { pay, ful, cust: o.customer })));
        o.paymentStatus = pay; o.fulfilmentStatus = ful;
        try { localStorage.setItem(CHANGES_KEY, JSON.stringify(CHANGES)); } catch (e) { }
      }
      return api.order(o.id);
    },

    /* Orders page cards: GET /api/admin/orders/summary?range=...  */
    ordersSummary(range) {
      const r = RANGES[range] || RANGES['30d'], list = ALL_ORDERS.filter(x => inRange(x, range));
      const paid = list.filter(x => x.paymentStatus === 'Paid').length, pend = list.filter(x => x.paymentStatus === 'Pending').length;
      const cancelled = list.filter(x => x.fulfilmentStatus === 'Cancelled').length, pendOnly = list.filter(x => x.paymentStatus === 'Pending' && x.fulfilmentStatus !== 'Cancelled').length;
      const PEND_D = { today: -12.5, '7d': 25, '30d': 20, '90d': -6.3 };
      const ACT = { Processing: 'was placed', Shipped: 'was shipped', Delivered: 'was delivered', Cancelled: 'was cancelled', Pending: 'is waiting for payment' };
      return {
        range, label: r.label, compareLabel: r.vs,
        kpis: [
          { id: 'orders',    label: 'Total orders',     value: list.length, format: 'number',   delta: r.d[1],          spark: spark(r.seed + 5) },
          { id: 'sales',     label: 'Total sales',      value: r.sales,     format: 'currency', delta: r.d[0],          spark: spark(r.seed + 6) },
          { id: 'completed', label: 'Completed orders', value: paid,        format: 'number',   delta: r.d[1] + .8,     spark: spark(r.seed + 7) },
          { id: 'pending',   label: 'Pending orders',   value: pend,        format: 'number',   delta: PEND_D[range] === undefined ? 20 : PEND_D[range], invert: true, spark: spark(r.seed + 8) }
        ],
        /* every order counted once: cancelled first, then payment-pending, the rest are paid */
        statusBreakdown: [{ id: 'paid', label: 'Paid', count: list.length - cancelled - pendOnly }, { id: 'pending', label: 'Pending', count: pendOnly }, { id: 'cancelled', label: 'Cancelled', count: cancelled }],
        activity: ALL_ORDERS.slice(0, 4).map(x => ({ orderId: x.id, action: x.paymentStatus === 'Pending' && x.fulfilmentStatus !== 'Cancelled' ? ACT.Pending : ACT[x.fulfilmentStatus], time: Date.parse(x.date) }))
      };
    },

    /* Products page list: GET /api/admin/products?status=&q=&style=&stock=&sort=&page=&pageSize=  (see admin-api.js for the shape) */
    products(query) {
      const o = query || {}, size = Math.max(1, +o.pageSize || 8), q = String(o.q || '').toLowerCase().trim().replace(/^#/, '');
      const base = PRODUCTS.filter(p => (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)) && (!o.style || p.style === o.style) && (!o.stock || stockState(p.stock) === o.stock));
      const counts = { all: base.length }; ['active', 'draft', 'archived'].forEach(k => counts[k] = base.filter(p => p.status.toLowerCase() === k).length);
      const list = base.filter(p => !o.status || o.status === 'all' || p.status.toLowerCase() === o.status).sort(PSORT[o.sort] || PSORT.popular);
      const pages = Math.max(1, Math.ceil(list.length / size)), page = Math.min(pages, Math.max(1, +o.page || 1));
      return { items: list.slice((page - 1) * size, page * size).map(p => Object.assign({}, p)), total: list.length, page, pageSize: size, counts };
    },

    /* Products page cards: GET /api/admin/products/summary */
    productsSummary() {
      return {
        kpis: [
          { id: 'products',   label: 'Products',     value: PRODUCTS.length,                                change: 2,  spark: spark(61) },
          { id: 'collections', label: 'Collections', value: Object.keys(STYLE_IDS).length,                  change: 1,  spark: spark(62) },
          { id: 'low',        label: 'Low stock',    value: PRODUCTS.filter(p => stockState(p.stock) === 'low').length, change: -1, invert: true, spark: spark(63) },
          { id: 'out',        label: 'Out of stock', value: PRODUCTS.filter(p => stockState(p.stock) === 'out').length, change: -1, invert: true, spark: spark(64) }
        ],
        collections: Object.entries(STYLE_IDS).map(([name, ids]) => ({ id: colId(name), name, count: ids.length, images: ids.slice(0, 3).map(id => byId[id].img) })),
        organisation: [
          { id: 'style',  label: 'Style',      values: Object.keys(STYLE_IDS) },
          ...optionList()
        ]
      };
    },

    /* PATCH /api/admin/products/status  { ids, status }  ->  { updated } */
    updateProductStatus(ids, status) {
      if (!PROD_OK.includes(status) || !Array.isArray(ids) || !ids.length) throw new Error('Admin API 422');
      let n = 0; const t = Date.now();
      PRODUCTS.forEach(p => { if (ids.includes(p.id) && p.status !== status) { p.status = status; p.updated = t; PCHANGES[p.id] = { s: status, t }; n++; } });
      try { localStorage.setItem(PROD_KEY, JSON.stringify(PCHANGES)); } catch (e) { }
      NEWP.forEach(a => { if (ids.includes(a.id)) a.status = status; }); saveNew();
      return { updated: n };
    },

    /* Products page: DELETE /api/admin/products */
    deleteProducts(ids) {
      if (!Array.isArray(ids) || !ids.length) throw new Error('Admin API 422');
      const gone = ids.filter(id => PRODUCTS.some(p => p.id === id)), n = purge(gone);
      if (!n) throw new Error('Admin API 404');
      DELETED = DELETED.concat(gone); NEWP = NEWP.filter(a => !gone.includes(a.id)); saveNew();
      try { localStorage.setItem(DEL_KEY, JSON.stringify(DELETED)); } catch (e) { }
      return { deleted: n };
    },

    /* Add product page: POST /api/admin/products  (see admin-api.js for the body). Demo: kept in this browser. */
    createProduct(body) {
      if (!DEMO_SAVE) throw new Error('Admin API 503');
      if (!body || String(body.title || '').trim().length < 2) throw new Error('Admin API 422');
      const sku = String(body.sku || '').trim(); if (!sku) throw new Error('Admin API 422');
      if (PRODUCTS.some(p => p.sku.toLowerCase() === sku.toLowerCase())) throw new Error('Admin API 409');
      const id = Math.max(30, ...PRODUCTS.map(p => p.id), ...NEWP.map(p => p.id), ...DELETED) + 1;
      const a = Object.assign({}, body, { id, sku, images: body.image ? [body.image] : [], created: Date.now() }); delete a.image;
      NEWP.push(a); saveNew(); addNew(a);
      return { id, sku, name: a.title, status: a.status, price: a.price, stock: a.stock, style: styleName(a.style), updated: a.created };
    },

    /* Add collection button: POST /api/admin/collections  { name }  ->  { id, name, count, images }  (see admin-api.js) */
    createCollection(body) {
      const name = String((body && body.name) || '').replace(/\s+/g, ' ').trim();
      if (name.length < 2 || name.length > 30 || !/^[\p{L}\p{N} '&-]+$/u.test(name)) throw new Error('Admin API 422');
      if (Object.keys(STYLE_IDS).some(k => k.toLowerCase() === name.toLowerCase())) throw new Error('Admin API 409');
      const gi = GONE.findIndex(k => k.toLowerCase() === name.toLowerCase()); if (gi >= 0) { GONE.splice(gi, 1); saveCols(); }   /* creating a deleted name again brings it back */
      STYLE_IDS[name] = []; COLS.push(name);
      try { localStorage.setItem(COL_KEY, JSON.stringify(COLS)); } catch (e) { }
      return { id: colId(name), name, count: 0, images: [] };
    },

    /* Collections page: GET /api/admin/collections  ->  { items[{ id, name, count, images }] } */
    collections() {
      return { items: Object.entries(STYLE_IDS).map(([name, ids]) => ({ id: colId(name), name, count: ids.length, images: ids.slice(0, 3).map(id => byId[id].img) })) };
    },
    /* GET /api/admin/collections/:id  ->  the collection and the watches in it */
    collection(id) {
      const name = colByID(id); if (!name) throw new Error('Admin API 404');
      const ids = STYLE_IDS[name];
      return { id: colId(name), name, count: ids.length, images: ids.slice(0, 3).map(i => byId[i].img),
        products: PRODUCTS.filter(p => p.style === name).map(p => ({ id: p.id, sku: p.sku, name: p.name, image: p.image, status: p.status })) };
    },
    /* PUT /api/admin/collections/:id  { name }  ->  the updated collection. Renaming also renames the Style of its watches. */
    updateCollection(id, body) {
      const old = colByID(id); if (!old) throw new Error('Admin API 404');
      const name = String((body && body.name) || '').replace(/\s+/g, ' ').trim();
      if (name.length < 2 || name.length > 30 || !/^[\p{L}\p{N} '&-]+$/u.test(name)) throw new Error('Admin API 422');
      if (Object.keys(STYLE_IDS).some(k => k !== old && k.toLowerCase() === name.toLowerCase())) throw new Error('Admin API 409');
      if (name !== old) {
        renameKey(old, name);
        PRODUCTS.forEach(p => { if (p.style === old) p.style = name; });
        const ci = COLS.indexOf(old);
        if (ci >= 0) { COLS[ci] = name; try { localStorage.setItem(COL_KEY, JSON.stringify(COLS)); } catch (e) { } }
        const from = Object.keys(RENAMES).find(k => RENAMES[k] === old); RENAMES[from || old] = name; saveCols();
      }
      const ids = STYLE_IDS[name];
      return { id: colId(name), name, count: ids.length, images: ids.slice(0, 3).map(i => byId[i].img) };
    },
    /* DELETE /api/admin/collections/:id  ->  { deleted: 1 }. Only an empty collection, and never the last one (409). */
    deleteCollection(id) {
      const name = colByID(id); if (!name) throw new Error('Admin API 404');
      if (STYLE_IDS[name].length || Object.keys(STYLE_IDS).length <= 1) throw new Error('Admin API 409');
      delete STYLE_IDS[name];
      const origin = Object.keys(RENAMES).find(k => RENAMES[k] === name) || name;
      Object.keys(RENAMES).forEach(k => { if (RENAMES[k] === name) delete RENAMES[k]; });
      const ci = COLS.indexOf(name);
      if (ci >= 0) { COLS.splice(ci, 1); try { localStorage.setItem(COL_KEY, JSON.stringify(COLS)); } catch (e) { } }
      else if (BASE_COLS.includes(origin) && !GONE.includes(origin)) GONE.push(origin);
      saveCols();
      return { deleted: 1 };
    },

    /* Product organisation: GET /api/admin/product-options  ->  [{ id, label, values[] }] */
    productOptions() { return optionList(); },
    /* PUT /api/admin/product-options/:id  { values }  ->  { id, label, values[] }. Watches that already use a removed value keep it. */
    updateProductOption(id, values) {
      if (!Object.prototype.hasOwnProperty.call(OPT_LABEL, id)) throw new Error('Admin API 404');
      if (!Array.isArray(values)) throw new Error('Admin API 422');
      const list = values.map(v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim());
      if (list.length < 1 || list.length > 12 || list.some(v => !v || v.length > 24 || !/^[\p{L}\p{N} '&-]+$/u.test(v))) throw new Error('Admin API 422');
      if (new Set(list.map(v => v.toLowerCase())).size !== list.length) throw new Error('Admin API 422');
      OPTS[id] = list;
      try { localStorage.setItem(OPT_KEY, JSON.stringify(OPTS)); } catch (e) { }
      return { id, label: OPT_LABEL[id], values: list.slice() };
    },

    /* Shop page Price Range slider: GET /api/admin/shop-filters  ->  { priceMin, priceMax, priceStep } */
    shopFilters() { return stOut(stGet().shop); },
    /* PUT /api/admin/shop-filters  { priceMin, priceMax, priceStep }  ->  the saved values. The shop's shop.js reads them from the same browser key until the backend is live. */
    updateShopFilters(b) {
      b = b || {}; const s = stGet(), min = stInt(b.priceMin, 0, 10000000), max = stInt(b.priceMax, 1, 100000000), step = stInt(b.priceStep, 100, 1000000);
      if (max <= min || (max - min) % step !== 0) throw stBad();
      s.shop = { priceMin: min, priceMax: max, priceStep: step };
      stSave(); return stOut(s.shop);
    },

    /* Edit product page: GET /api/admin/products/:id  (see admin-api.js for the shape).
       Demo: the sample watches have no description / details of their own, so sensible starting values are filled in. */
    product(id) {
      const p = PRODUCTS.find(x => String(x.id) === String(id)); if (!p) throw new Error('Admin API 404');
      const e = Object.assign({}, EDITS[p.id]); delete e.image;
      const base = {
        id: p.id, title: p.name, handle: p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
        description: p.name + ' is a ' + p.style.toLowerCase() + ' wristwatch from the VELANTIS collection.', features: [], sizes: ['42mm'],
        style: p.style, type: 'Wristwatch', vendor: 'VELANTIS', comparePrice: null, trackQuantity: true, lowStockThreshold: 5, continueSelling: false,
        tags: [], badge: '', physical: true, weight: null, dimensions: null, details: { gender: 'Men', strap: 'Metal', colour: 'Silver' }, seo: { title: '', description: '' }, video: ''
      };
      return Object.assign(base, e, { id: p.id, status: p.status, style: p.style, sku: p.sku, title: p.name, price: p.price, stock: p.stock, images: p.image ? [p.image] : [], updated: p.updated });
    },

    /* Edit product page: PUT /api/admin/products/:id  (see admin-api.js for the body). Demo: kept in this browser. */
    updateProduct(id, body) {
      const p = PRODUCTS.find(x => String(x.id) === String(id)); if (!p) throw new Error('Admin API 404');
      const sku = String((body && body.sku) || '').trim();
      if (!body || String(body.title || '').trim().length < 2 || !sku || !PROD_OK.includes(body.status)) throw new Error('Admin API 422');
      if (PRODUCTS.some(x => x.id !== p.id && x.sku.toLowerCase() === sku.toLowerCase())) throw new Error('Admin API 409');
      const t = Date.now(), e = Object.assign({}, body, { sku });
      EDITS[p.id] = e; saveEdits(); applyEdit(p, e);
      p.status = body.status; p.updated = t; PCHANGES[p.id] = { s: body.status, t };
      try { localStorage.setItem(PROD_KEY, JSON.stringify(PCHANGES)); } catch (err) { }
      return api.product(p.id);
    },

    /* TEMPORARY: replace with real visitor tracking (see README). A small simulation: visitors arrive, move through the shop and leave
       between calls, so the Overview card and the Live visitors page both feel live. Shape = GET /api/admin/live-visitors (see admin-api.js). */
    live() {
      const rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)], t = Date.now();
      const CITIES = [['Lagos', 'Nigeria', 40], ['Akure', 'Nigeria', 22], ['Abuja', 'Nigeria', 14], ['Ibadan', 'Nigeria', 8], ['Port Harcourt', 'Nigeria', 6], ['Benin City', 'Nigeria', 4], ['Enugu', 'Nigeria', 3], ['London', 'United Kingdom', 2], ['Houston', 'United States', 1]];
      const SRC = ['Instagram', 'Direct', 'Google', 'WhatsApp', 'TikTok', 'Facebook'], DEV = [['Phone', 'Chrome'], ['Phone', 'Safari'], ['Phone', 'Chrome'], ['Computer', 'Chrome'], ['Computer', 'Safari'], ['Tablet', 'Safari']];
      const pageOf = st => {
        if (st === 'browse') return pick([['/', 'Home page'], ['/shop.html', 'Shop · all watches'], ['/shop.html', 'Shop · all watches']]);
        if (st === 'cart') return ['/cart.html', 'Cart'];
        if (st === 'checkout') return ['/checkout.html', 'Checkout'];
        const p = pick(PRODUCTS); return ['/product.html?id=' + p.id, p.name];
      };
      const spawn = ago => {
        const c = (() => { let r = rnd() * CITIES.reduce((n, x) => n + x[2], 0); return CITIES.find(x => (r -= x[2]) < 0) || CITIES[0]; })(), d = pick(DEV), r = rnd();
        const st = r < .5 ? 'browse' : r < .78 ? 'view' : r < .94 ? 'cart' : 'checkout', pg = pageOf(st);
        return { id: Math.floor(rnd() * 65535).toString(16).toUpperCase().padStart(4, '0'), city: c[0], country: c[1], device: d[0], browser: d[1], source: pick(SRC), stage: st, page: pg[0], pageLabel: pg[1], since: t - ago };
      };
      const S = LIVE_STATE;
      if (!S.vis) { S.vis = Array.from({ length: 18 + Math.round(rnd() * 4) }, () => spawn(rnd() * 14 * 6e4)); S.bars = Array.from({ length: 30 }, (_, i) => 8 + Math.round(rnd() * 8 + i * .3)); S.tick = t; S.peak = { n: 26, time: t - 3 * HOUR }; }
      const steps = Math.min(6, Math.floor((t - S.tick) / 8000));
      for (let k = 0; k < steps; k++) {
        S.vis = S.vis.filter(v => rnd() > (t - v.since > 9 * 6e4 ? .16 : .05));                 /* some leave, longer visits leave more often */
        S.vis.forEach(v => { if (rnd() < .22) { const nx = { browse: 'view', view: rnd() < .5 ? 'cart' : 'browse', cart: rnd() < .5 ? 'checkout' : 'view', checkout: 'checkout' }[v.stage], pg = pageOf(nx); v.stage = nx; v.page = pg[0]; v.pageLabel = pg[1]; } });
        for (let n = rnd() < .65 ? 1 + (rnd() < .3) : 0; n > 0 && S.vis.length < 30; n--) S.vis.push(spawn(0));
        while (S.vis.length < 11) S.vis.push(spawn(0));
      }
      if (steps) S.tick = t;
      if (t - S.barT >= 6e4 || !S.barT) { if (S.barT) S.bars.shift(), S.bars.push(S.vis.length); S.barT = t; }
      S.bars[29] = S.vis.length;
      if (S.vis.length > S.peak.n) S.peak = { n: S.vis.length, time: t };
      const V = S.vis.map(v => Object.assign({}, v)), total = V.length, tally = k => { const m = {}; V.forEach(v => m[v[k]] = (m[v[k]] || 0) + 1); return m; };
      const pct = m => Object.keys(m).map(k => ({ label: k, pct: Math.round(m[k] / total * 100) })).sort((a, b) => b.pct - a.pct);
      const st = tally('stage'), pg = tally('pageLabel');
      return { current: total, updated: t, bars: S.bars.slice(), peak: S.peak, avgSession: Math.round(V.reduce((n, v) => n + (t - v.since), 0) / total / 1000),
        locations: pct(tally('city')).slice(0, 3).map(x => ({ name: x.label, pct: x.pct })),
        activity: [['browse', 'Browsing the shop'], ['view', 'Viewing a product'], ['cart', 'Cart open'], ['checkout', 'At checkout']].map(a => ({ label: a[1], n: st[a[0]] || 0 })),
        stages: ['browse', 'view', 'cart', 'checkout'].map(id => ({ id, n: st[id] || 0 })),
        visitors: V, sources: pct(tally('source')), devices: pct(tally('device')),
        pages: Object.keys(pg).map(k => ({ label: k, n: pg[k] })).sort((a, b) => b.n - a.n) };
    },

    notifications() {
      return [
        { id: 1, type: 'order',  title: 'New order ' + ORDERS[0].id, text: ORDERS[0].customer + ' · paid by ' + ORDERS[0].paymentMethod, time: now - 3 * HOUR,  unread: true },
        { id: 2, type: 'chat',   title: 'New chat message',           text: 'Is the Riviera Gold still in stock?',                        time: now - 5 * HOUR,  unread: true },
        { id: 3, type: 'stock',  title: 'Low stock',                  text: 'Onyx Pro has only 3 left',                                    time: now - 9 * HOUR,  unread: true },
        { id: 4, type: 'review', title: 'New 5-star review',          text: 'Classic Steel · Tunde A.',                                    time: now - 30 * HOUR, unread: false }
      ];
    },
    /* Customers page list: GET /api/admin/customers?status=&q=&sort=&page=&pageSize=  (see admin-api.js for the shape)
       status: all | active | inactive | new.  sort: recent | spent | orders | name.  counts are for the chosen q, so the tabs always add up. */
    customers(query) {
      const o = query || {}, size = Math.max(1, +o.pageSize || 8), q = String(o.q || '').toLowerCase().trim();
      const base = customerList().filter(c => !q || c.name.toLowerCase().includes(q) || c.email.includes(q) || c.phone.includes(q) || c.id.toLowerCase().includes(q));
      const is = { active: c => c.status !== 'Inactive', inactive: c => c.status === 'Inactive', new: c => c.status === 'New' };   /* New customers are active too, so Active + Inactive = All */
      const counts = { all: base.length }; Object.keys(is).forEach(k => counts[k] = base.filter(is[k]).length);
      const list = base.filter(is[o.status] || (() => true)).sort(CSORT[o.sort] || CSORT.recent);
      const pages = Math.max(1, Math.ceil(list.length / size)), page = Math.min(pages, Math.max(1, +o.page || 1));
      return { items: list.slice((page - 1) * size, page * size), total: list.length, page, pageSize: size, counts };
    },

    /* Customers page "Delete customer": DELETE /api/admin/customers/:id  ->  { deleted: 1 }. Their orders are kept. */
    deleteCustomer(id) {
      const c = customerList(true).find(x => x.id === id);
      if (!c || CUGONE.includes(c.name)) throw new Error('Admin API 404');
      CUGONE.push(c.name);
      try { localStorage.setItem(CUDEL_KEY, JSON.stringify(CUGONE)); } catch (e) { }
      return { deleted: 1 };
    },

    /* Customers page cards, growth chart and top customers: GET /api/admin/customers/summary?range=... */
    customersSummary(range) {
      const r = RANGES[range] || RANGES['30d'], list = customerList(), span = r.unit === 'hour' ? HOUR : DAY;
      const end = r.unit === 'hour' ? Math.floor(now / HOUR) * HOUR : new Date(now).setHours(0, 0, 0, 0);
      const newly = list.filter(c => now - Date.parse(c.firstOrder) <= r.n * span).length;
      const pts = Array.from({ length: r.n }, (_, i) => { const t = end - (r.n - 1 - i) * span; return { t, v: list.filter(c => Date.parse(c.firstOrder) < t + span).length }; });
      return {
        range, label: r.label, compareLabel: r.vs, unit: r.unit,
        kpis: [
          { id: 'total',    label: 'Total customers',    value: list.length,                                          delta: r.d[1] + 4.2,  spark: spark(r.seed + 9) },
          { id: 'new',      label: 'New customers',      value: newly,                                                delta: r.d[1] + 10,   spark: spark(r.seed + 10) },
          { id: 'active',   label: 'Active customers',   value: list.filter(c => c.status !== 'Inactive').length,     delta: r.d[0] - 1.8,  spark: spark(r.seed + 11) },
          { id: 'inactive', label: 'Inactive customers', value: list.filter(c => c.status === 'Inactive').length,     delta: -4.2, invert: true, spark: spark(r.seed + 12) }
        ],
        growth: pts,
        topCustomers: list.slice().sort(CSORT.spent).slice(0, 3).map(c => ({ id: c.id, name: c.name, spent: c.spent, orders: c.orders }))
      };
    },

    /* Sales report page: GET /api/admin/reports/sales?range=...  (see admin-api.js for the shape). Built from the same sample orders as the Orders page. */
    salesReport(range) {
      const key = RANGE_MS[range] ? range : '30d', list = ALL_ORDERS.filter(o => inRange(o, key));
      const cancelled = o => o.fulfilmentStatus === 'Cancelled', isSale = o => o.paymentStatus === 'Paid' && !cancelled(o), isPending = o => o.paymentStatus !== 'Paid' && !cancelled(o);
      const total = a => a.reduce((t, o) => t + o.total, 0);
      const sales = list.filter(isSale), pending = list.filter(isPending), gone = list.filter(cancelled), mine = {};
      sales.forEach(o => o.items.forEach(i => { const p = mine[i.id] || (mine[i.id] = { id: i.id, name: i.name, image: i.image, unitsSold: 0, revenue: 0 }); p.unitsSold += i.qty; p.revenue += i.price * i.qty; }));
      return {
        range: key, label: RANGES[key].label, from: now - RANGE_MS[key], to: now,
        summary: { totalSales: total(sales), orders: list.length, paidOrders: sales.length, pendingOrders: pending.length, cancelledOrders: gone.length,
          averageOrder: sales.length ? Math.round(total(sales) / sales.length) : 0, pendingAmount: total(pending) },
        byStatus: [{ label: 'Paid', orders: sales.length, amount: total(sales) }, { label: 'Pending', orders: pending.length, amount: total(pending) }, { label: 'Cancelled', orders: gone.length, amount: total(gone) }],
        byMethod: METHODS.map(m => { const a = sales.filter(o => o.paymentMethod === m); return { label: m, orders: a.length, amount: total(a) }; }),
        topProducts: Object.values(mine).sort((a, b) => b.revenue - a.revenue).slice(0, 5),
        orders: list.map(o => ({ id: o.id, customer: o.customer, date: o.date, paymentMethod: o.paymentMethod, paymentStatus: o.paymentStatus, fulfilmentStatus: o.fulfilmentStatus, total: o.total,
          items: o.items.map(i => ({ name: i.name, qty: i.qty, price: i.price })) }))
      };
    },

    /* Analytics page: GET /api/admin/analytics?range=...  (see admin-api.js for the shape). Sample numbers built from the same
       range figures as the Overview, so both pages agree. */
    analytics(range) {
      const r = RANGES[range] || RANGES['30d'], f = r.sales / RANGES['30d'].sales;
      const prevOf = (v, d) => v / (1 + d / 100), pct = (a, b) => b ? (a - b) / b * 100 : 0;
      const visitors = r.sessions, orders = r.orders, sales = r.sales, aov = Math.round(sales / Math.max(1, orders));
      const pSales = Math.round(prevOf(sales, r.d[0])), pOrders = Math.max(1, Math.round(prevOf(orders, r.d[1]))), pVis = Math.round(prevOf(visitors, r.d[2])), pAov = Math.round(pSales / pOrders);
      const pConv = Math.max(.1, r.conv - r.d[3]);
      const pair = (total, prev, seed, step) => ({ current: series(r, total, seed, 0, step), previous: series(r, prev, seed + 7, 1, step) });
      const top = TOP_30D.map(([id, u, ch]) => { const units = Math.max(1, Math.round(u * f)); return { id, name: byId[id].name, image: byId[id].img, unitsSold: units, revenue: units * byId[id].price, change: ch }; })
        .sort((a, b) => b.revenue - a.revenue);
      const cat = {}; top.forEach(p => { const k = STYLE[p.id] || 'Other'; cat[k] = (cat[k] || 0) + p.revenue; });
      const views = Math.max(orders + 3, Math.round(visitors * .58)), cart = Math.max(orders + 2, Math.round(orders * 3.6)), check = Math.max(orders + 1, Math.round(orders * 1.9));
      return {
        range, label: r.label, compareLabel: r.vs, unit: r.unit,
        kpis: [
          { id: 'sales',    label: 'Total sales',         value: sales,    format: 'currency', delta: r.d[0],               spark: spark(r.seed + 21) },
          { id: 'orders',   label: 'Orders',              value: orders,   format: 'number',   delta: r.d[1],               spark: spark(r.seed + 22) },
          { id: 'visitors', label: 'Visitors',            value: visitors, format: 'number',   delta: r.d[2],               spark: spark(r.seed + 23) },
          { id: 'aov',      label: 'Average order value', value: aov,      format: 'currency', delta: pct(aov, pAov),       spark: spark(r.seed + 24) }
        ],
        series: { sales: pair(sales, pSales, r.seed + 31, 100), orders: pair(orders, pOrders, r.seed + 32, 1), visitors: pair(visitors, pVis, r.seed + 33, 1) },
        growth: [
          { label: 'Sales',               current: sales,   previous: pSales,  delta: r.d[0],               format: 'currency' },
          { label: 'Orders',              current: orders,  previous: pOrders, delta: r.d[1],               format: 'number' },
          { label: 'Visitors',            current: visitors, previous: pVis,   delta: r.d[2],               format: 'number' },
          { label: 'Average order value', current: aov,     previous: pAov,    delta: pct(aov, pAov),       format: 'currency' },
          { label: 'Conversion rate',     current: r.conv,  previous: pConv,   delta: pct(r.conv, pConv),   format: 'percent' }
        ],
        funnel: [{ label: 'Visitors', value: visitors }, { label: 'Viewed a product', value: Math.min(visitors, views) }, { label: 'Added to cart', value: Math.min(views, cart) }, { label: 'Reached checkout', value: Math.min(cart, check) }, { label: 'Placed an order', value: Math.min(check, orders) }],
        sources: [{ label: 'Instagram', pct: 27 }, { label: 'Direct', pct: 21 }, { label: 'Google search', pct: 16 }, { label: 'Facebook', pct: 15 }, { label: 'WhatsApp', pct: 13 }, { label: 'Other', pct: 8 }],
        categories: Object.entries(cat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
        topProducts: top
      };
    },

    marketing() { const m = mkGet(); return { live: mkLive(), settings: Object.assign({}, m.settings), history: m.history.map(x => Object.assign({}, x)) }; },
    publishAnnouncement(b) { return mkAdd(b, true); },
    saveAnnouncement(b) { return mkAdd(b, false); },
    stopAnnouncement() { const m = mkGet(); m.liveId = null; mkSave(); return { live: null }; },
    deleteAnnouncement(id) {
      const m = mkGet(), i = m.history.findIndex(x => x.id === id);
      if (i < 0) throw new Error('Admin API 404');
      m.history.splice(i, 1); if (m.liveId === id) m.liveId = null; mkSave();
      return { deleted: 1 };
    },
    updateMarketingSettings(b) {
      const m = mkGet(); b = b || {};
      const c = mkHex(b.defaultColor);
      if (!c || MK_POS.indexOf(b.position) < 0 || MK_SPEED.indexOf(b.speed) < 0) throw mkBad();
      m.settings = { defaultColor: c, position: b.position, speed: b.speed }; mkSave();
      return Object.assign({}, m.settings);
    },

    /* Reviews page list. query = { range, status, type, rating, q, sort, page, pageSize }
       status: all (= pending + approved) | pending | approved | deleted.  counts are for the chosen range + type + rating + search, totals for the range only. */
    reviews(query) {
      const o = query || {}, size = Math.max(1, +o.pageSize || 6), q = String(o.q || '').toLowerCase().trim();
      const inR = RV_ALL().filter(r => Date.now() - r.date <= (RANGE_MS[o.range] || RANGE_MS['30d']));
      const hay = r => [r.name, r.city, r.title, r.text, r.id, r.type === 'product' && byId[r.pid] ? byId[r.pid].name : ''].join(' ').toLowerCase();
      const base = inR.filter(r => (!o.type || r.type === o.type) && (!o.rating || r.rating === +o.rating) && (!q || hay(r).includes(q)));
      const list = base.filter(r => o.status === 'pending' || o.status === 'approved' || o.status === 'deleted' ? r.status === o.status : r.status !== 'deleted').sort(RV_SORT[o.sort] || RV_SORT.new);
      const pages = Math.max(1, Math.ceil(list.length / size)), page = Math.min(pages, Math.max(1, +o.page || 1));
      return { items: list.slice((page - 1) * size, page * size).map(rvOut), total: list.length, page, pageSize: size, counts: rvCount(base), totals: rvCount(inR) };
    },
    setReviewStatus(id, status) {
      if (RV_STATUS.indexOf(status) < 0) throw new Error('Admin API 422');
      const r = rvFind(id); r.status = status; rvSave(); return rvOut(r);
    },
    deleteReview(id) {
      const m = rvGet(), r = rvFind(id); m.items.splice(m.items.indexOf(r), 1); rvSave(); return { deleted: 1 };
    },

    /* Live Chat page (see the endpoints in admin-api.js).
       chats(query) = { filter: all | unread | open | resolved | customers | guests, q, pageSize }  -> the conversation list + the 4 number cards. */
    chats(query) {
      const o = query || {}, q = String(o.q || '').toLowerCase().trim(), size = Math.max(1, +o.pageSize || 50), all = lcAll();
      const hay = c => [c.name || 'Guest', c.id, c.email].concat(c.messages.map(m => m.text)).join(' ').toLowerCase();
      const found = all.filter(c => !q || hay(c).includes(q));
      const list = found.filter(LC_FILTER[o.filter] || LC_FILTER.all).sort((a, b) => lcLast(b).time - lcLast(a).time);
      const n = lcCounts(all);
      return { items: list.slice(0, size).map(lcOut), total: list.length, counts: lcCounts(found),
        stats: { total: n.all, customers: n.customers, guests: n.guests, active: all.filter(c => c.status === 'open' && c.unread > 0).length, delta: { total: 12, customers: 8, guests: 15 }, compareLabel: 'vs last 30 days' } };
    },
    chat(id) { const c = lcFind(id); return Object.assign(lcOut(c), { messages: c.messages.map(m => Object.assign({}, m)) }); },
    sendChatMessage(id, text, reply, img) {
      const t = String(text || '').trim(), im = typeof img === 'string' && /^data:image\/(?:jpeg|png|gif|webp);base64,/i.test(img) ? img : '';
      if ((!t && !im) || t.length > 1000) throw new Error('Admin API 422');
      const c = lcFind(id), m = { id: 'M-' + (++lcGet().next), from: 'admin', text: t, time: Date.now() };
      if (im) m.img = im;
      c.messages.push(m); c.unread = 0; c.status = 'open'; lcSave();
      return { message: Object.assign({}, m), chat: lcOut(c) };
    },
    markChatRead(id) { const c = lcFind(id); if (c.unread) { c.unread = 0; lcSave(); } return { id: c.id, unread: 0 }; },
    setChatStatus(id, status) { if (LC_STATUS.indexOf(status) < 0) throw new Error('Admin API 422'); const c = lcFind(id); c.status = status; lcSave(); return lcOut(c); },
    deleteChat(id) { const m = lcGet(), c = lcFind(id); m.items.splice(m.items.indexOf(c), 1); lcSave(); return { deleted: 1 }; },

    /* ---- Settings page ---- */
    settings() { return stOut(stGet()); },
    updateProfile(b) {
      b = b || {}; const s = stGet(), av = String(b.avatar || '');
      if (av && !(/^data:image\/(png|jpeg|webp);base64,/.test(av) && av.length <= 400000) && !/^https:\/\//.test(av)) throw stBad();
      s.profile = Object.assign({}, s.profile, { name: stText(b.name, 2, 60), email: stMail(b.email), phone: stPhone(b.phone), avatar: av });
      stSave(); return stOut(s.profile);
    },
    updateStore(b) {
      b = b || {}; const s = stGet(), a = b.address || {};
      s.store = { name: stText(b.name, 2, 40), tagline: stText(b.tagline, 0, 80), email: stMail(b.email), phone: stPhone(b.phone), whatsapp: stPhone(b.whatsapp),
                  address: { line1: stText(a.line1, 0, 100), city: stText(a.city, 1, 50), state: stText(a.state, 2, 30), country: 'Nigeria' }, online: stBool(b.online) };
      stSave(); return stOut(s.store);
    },
    updateShipping(b) {
      b = b || {}; const s = stGet(), min = stInt(b.deliveryMin, 1, 30), max = stInt(b.deliveryMax, 1, 30);
      if (max < min) throw stBad();
      const raw = Array.isArray(b.stateFees) ? b.stateFees : [], seen = {};
      if (raw.length > ST_STATES.length) throw stBad();
      const stateFees = raw.map(r => { r = r || {}; if (ST_STATES.indexOf(r.state) < 0 || seen[r.state]) throw stBad(); seen[r.state] = 1; return { state: r.state, fee: stInt(r.fee, 0, 1000000) }; });
      s.shipping = { freeOver: stInt(b.freeOver, 0, 10000000), stateFees, deliveryMin: min, deliveryMax: max, deliveryNote: stText(b.deliveryNote, 0, 120) };
      stSave(); return stOut(s.shipping);
    },
    updatePayments(b) {
      b = b || {}; const s = stGet(), m = b.methods || {}, k = b.bank || {};
      const methods = { paystack: stBool(m.paystack), flutterwave: stBool(m.flutterwave), bankTransfer: stBool(m.bankTransfer) };
      if (!methods.paystack && !methods.flutterwave && !methods.bankTransfer) throw stBad();
      const need = methods.bankTransfer, num = String(k.accountNumber || '').trim();
      const bank = { bankName: stText(k.bankName, need ? 2 : 0, 40), accountName: stText(k.accountName, need ? 2 : 0, 60), accountNumber: num };
      if (need ? !/^\d{10}$/.test(num) : (num && !/^\d{1,10}$/.test(num))) throw stBad();
      s.payments = { methods, bank }; stSave(); return stOut(s.payments);
    },
    updateNotifications(b) {
      b = b || {}; const s = stGet(), t = b.types || {}, types = {};
      ['order', 'chat', 'stock', 'review'].forEach(id => { const x = t[id] || {}; types[id] = { app: stBool(x.app), email: stBool(x.email) }; });
      const mail = String(b.email || '').trim(), any = Object.keys(types).some(id => types[id].email);
      s.notifications = { email: any || mail ? stMail(mail) : '', types };
      stSave(); return stOut(s.notifications);
    },
    changePassword(b) {
      b = b || {}; const c = String(b.current || ''), n = String(b.next || '');
      if (!c || n.length < 8 || n.length > 128 || !/[a-z]/i.test(n) || !/\d/.test(n) || n === c) throw stBad();
      const s = stGet(); s.security = { passwordChangedAt: Date.now() }; stSave(); return stOut(s.security);
    },
    revokeSessions() { return { revoked: 0 }; },

    /* Team page. The backend answers these for the owner only (see admin-api.js). */
    team() {
      const p = stGet().profile;
      return { assignable: ASSIGNABLE.slice(), members: [{ id: 'TM-1000', name: p.name, email: p.email, role: 'owner', status: 'active', access: ['*'], added: null, lastActive: Date.now() }].concat(tmGet().staff.map(tmOut)) };
    },
    inviteMember(b) {
      b = b || {}; const name = stText(b.name, 2, 60), email = stMail(b.email).toLowerCase(), access = tmAccess(b.access), t = tmGet();
      if (email === String(stGet().profile.email).toLowerCase() || t.staff.some(x => x.email === email)) throw new Error('Admin API 409');
      const m = { id: 'TM-' + (++t.n), name, email, status: 'invited', access, added: Date.now(), lastActive: null };
      t.staff.push(m); tmSave(); return tmOut(m);
    },
    updateMember(id, b) { const m = tmFind(id); m.access = tmAccess((b || {}).access); tmSave(); return tmOut(m); },
    resendInvite(id) { const m = tmFind(id); if (m.status !== 'invited') throw stBad(); return { sent: true }; },
    removeMember(id) { const t = tmGet(), m = tmFind(id); t.staff = t.staff.filter(x => x !== m); if (t.preview === id) t.preview = null; tmSave(); return { deleted: 1 }; },
    /* demo only: dress the whole dashboard as this member (null = back to the owner) */
    setPreview(id) { const t = tmGet(); t.preview = id ? tmFind(id).id : null; tmSave(); },

    badges() { return { orders: 6, chat: lcAll().filter(c => c.status === 'open' && c.unread > 0).length, reviews: RV_ALL().filter(r => r.status === 'pending').length }; },

    search(q) {
      q = (q || '').toLowerCase().trim(); if (!q) return [];
      const money = n => '₦' + n.toLocaleString('en-US');
      const p = CATALOGUE.filter(x => x.name.toLowerCase().includes(q)).slice(0, 4).map(x => ({ type: 'Product', label: x.name, sub: money(x.price), href: '/admin/admin-products.html#VL-' + (1000 + x.id), img: x.img }));
      const o = ORDERS.filter(x => x.id.toLowerCase().includes(q) || x.customer.toLowerCase().includes(q)).slice(0, 3).map(x => ({ type: 'Order', label: x.id, sub: x.customer + ' · ' + money(x.total), href: '/admin/admin-order-details.html?id=' + encodeURIComponent(x.id) }));
      return o.concat(p);
    }
  };

  window.VelantisAdminDemo = api;
})();