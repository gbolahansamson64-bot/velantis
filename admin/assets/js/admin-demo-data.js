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
   ===================================================================== */
(() => {
  'use strict';
  const DAY = 864e5, HOUR = 36e5, now = Date.now();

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

  function series(r, total, seed, shiftPeriods) {
    const rnd = rng(seed), w = [];
    for (let i = 0; i < r.n; i++) w.push(1 + .45 * (i / (r.n - 1)) + .25 * Math.sin(i * (r.unit === 'hour' ? .5 : .9) + seed) + (rnd() - .5) * .5);
    const sum = w.reduce((a, b) => a + b, 0), span = r.unit === 'hour' ? HOUR : DAY;
    const end = r.unit === 'hour' ? Math.floor(now / HOUR) * HOUR : new Date(now).setHours(0, 0, 0, 0);
    return w.map((x, i) => ({ t: end - (r.n - 1 - i) * span - shiftPeriods * r.n * span, v: Math.round(x / sum * total / 100) * 100 }));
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

  const RANGE_MS = { today: DAY, '7d': 7 * DAY, '30d': 30 * DAY, '90d': 90 * DAY };
  const inRange = (o, range) => now - Date.parse(o.date) <= (RANGE_MS[range] || RANGE_MS['30d']);
  const STATUS_MATCH = {
    all: () => true, paid: o => o.paymentStatus === 'Paid', pending: o => o.paymentStatus === 'Pending',
    processing: o => o.fulfilmentStatus === 'Processing', shipped: o => o.fulfilmentStatus === 'Shipped',
    delivered: o => o.fulfilmentStatus === 'Delivered', cancelled: o => o.fulfilmentStatus === 'Cancelled'
  };

  /* [productId, units sold in the last 30 days, % change vs previous period] */
  /* [productId, units left in stock] - watches running low, fewest first (same ids as the CATALOGUE above) */
  const LOW_STOCK = [[29, 0], [16, 1], [9, 2], [25, 3], [7, 4], [23, 5]];
  const TOP_30D = [[9, 6, 18], [1, 5, 12], [2, 4, 10], [16, 2, 6], [17, 6, 8], [25, 1, 5], [4, 3, 9], [13, 4, -4]];

  const api = {
    admin: { name: 'Gbolly', role: 'Store owner', initial: 'G' },
    store: { online: true, url: '/index.html' },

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
      const o = ALL_ORDERS.find(x => x.id.toLowerCase() === String(id || '').trim().toLowerCase()); if (!o) return null;
      let h = 0; for (const c of o.id + o.customer) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      const t0 = Date.parse(o.date), cap = t => Math.min(t, now), MIN = 6e4;
      const PLACES = [['12 Admiralty Way, Lekki Phase 1', 'Lagos', 'Lagos'], ['45 Ogui Road', 'Enugu', 'Enugu'], ['8 Aminu Kano Crescent, Wuse 2', 'Abuja', 'FCT'], ['23 Ikorodu Road, Yaba', 'Lagos', 'Lagos'], ['5 Rumuola Road', 'Port Harcourt', 'Rivers'], ['17 Ring Road, Bodija', 'Ibadan', 'Oyo']];
      const pl = PLACES[h % PLACES.length], paid = o.paymentStatus === 'Paid', f = o.fulfilmentStatus, cancelled = f === 'Cancelled';
      const tl = [{ label: 'Order placed', time: t0 }];
      if (paid) tl.push({ label: 'Payment received via ' + o.paymentMethod, time: cap(t0 + 4 * MIN) });
      else if (!cancelled) tl.push({ label: 'Awaiting payment', time: cap(t0 + MIN) });
      if (paid && !cancelled) tl.push({ label: 'Order is being prepared', time: cap(t0 + 40 * MIN) });
      if (f === 'Shipped' || f === 'Delivered') tl.push({ label: 'Order shipped', time: cap(t0 + 14 * HOUR) });
      if (f === 'Delivered') tl.push({ label: 'Order delivered', time: cap(t0 + 52 * HOUR) });
      if (cancelled) tl.push({ label: 'Order cancelled', time: cap(t0 + 26 * HOUR), tone: 'bad' });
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

    /* TEMPORARY: replace with real visitor tracking (see README). Values wobble slightly each call so the card feels live. */
    live() {
      const rnd = Math.random, total = 16 + Math.round(rnd() * 5), bars = Array.from({ length: 30 }, (_, i) => 6 + Math.round(rnd() * 8 + i * .3));
      bars[29] = total;
      return { current: total, bars,
        locations: [{ name: 'Lagos', pct: 42 }, { name: 'Akure', pct: 34 }, { name: 'Abuja', pct: 24 }],
        activity: [{ label: 'Browsing the shop', n: Math.round(total * .5) }, { label: 'Viewing a product', n: Math.round(total * .28) }, { label: 'Cart open', n: Math.round(total * .16) }, { label: 'At checkout', n: Math.max(1, Math.round(total * .06)) }] };
    },

    notifications() {
      return [
        { id: 1, type: 'order',  title: 'New order ' + ORDERS[0].id, text: ORDERS[0].customer + ' · paid by ' + ORDERS[0].paymentMethod, time: now - 3 * HOUR,  unread: true },
        { id: 2, type: 'chat',   title: 'New chat message',           text: 'Is the Riviera Gold still in stock?',                        time: now - 5 * HOUR,  unread: true },
        { id: 3, type: 'stock',  title: 'Low stock',                  text: 'Onyx Pro has only 3 left',                                    time: now - 9 * HOUR,  unread: true },
        { id: 4, type: 'review', title: 'New 5-star review',          text: 'Classic Steel · Tunde A.',                                    time: now - 30 * HOUR, unread: false }
      ];
    },
    badges() { return { orders: 6, chat: 3 }; },

    search(q) {
      q = (q || '').toLowerCase().trim(); if (!q) return [];
      const money = n => '₦' + n.toLocaleString('en-US');
      const p = CATALOGUE.filter(x => x.name.toLowerCase().includes(q)).slice(0, 4).map(x => ({ type: 'Product', label: x.name, sub: money(x.price), href: '/admin/admin-products.html#' + x.id, soon: 'Products', img: x.img }));
      const o = ORDERS.filter(x => x.id.toLowerCase().includes(q) || x.customer.toLowerCase().includes(q)).slice(0, 3).map(x => ({ type: 'Order', label: x.id, sub: x.customer + ' · ' + money(x.total), href: '/admin/admin-order-details.html?id=' + encodeURIComponent(x.id) }));
      return o.concat(p);
    }
  };

  window.VelantisAdminDemo = api;
})();