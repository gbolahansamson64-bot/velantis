/* =====================================================================
   admin-api.js  —  THE ONLY PLACE THE DASHBOARD GETS ITS DATA FROM
   ---------------------------------------------------------------------
   Every page calls AdminAPI.<method>() and gets a Promise back.
   Today (mode 'demo') the answers come from admin-demo-data.js.
   Later (mode 'api') the same methods call the real backend with fetch().
   The response SHAPES are the contract: see admin/README.md.

   Note: browser localStorage ('velantis_orders:*') is NOT a database and is
   never read here. Real orders must come from the backend.
   ===================================================================== */
(() => {
  'use strict';
  const BASE = '/api/admin';            /* backend developer: change if your API lives elsewhere */

  const qs = o => new URLSearchParams(Object.entries(o || {}).filter(([, v]) => v !== '' && v != null)).toString();

  const AdminAPI = {
    mode: 'demo',                       /* 'demo' = sample data, 'api' = real backend */

    /* GET /api/admin/overview?range=today|7d|30d|90d  ->  { kpis, sales, topProducts, recentOrders, lowStock, storeHealth, ... } */
    getOverview: range => get('/overview?range=' + encodeURIComponent(range), d => d.overview(range)),
    /* GET /api/admin/analytics?range=today|7d|30d|90d  ->  the Analytics page:
       { range, label, compareLabel, unit('hour'|'day'),
         kpis[{ id: 'sales'|'orders'|'visitors'|'aov', label, value, format('currency'|'number'|'percent'), delta(%), spark[] }],
         series{ sales|orders|visitors: { current[{ t(ms), v }], previous[{ t(ms), v }] } }  (same length, previous = the period before),
         growth[{ label, current, previous, delta(%), format }],
         funnel[{ label, value }]  (first step = visitors, last = orders; each step <= the one before),
         sources[{ label, pct }], categories[{ name, value(naira) }],
         topProducts[{ id, name, image, unitsSold, revenue, change(%) }] } */
    getAnalytics: range => get('/analytics?range=' + encodeURIComponent(range), d => d.analytics(range)),
    /* GET /api/admin/orders?range=&status=&q=&method=&page=&pageSize=  ->  { items[], total, page, pageSize, counts{ all, paid, pending, processing, shipped, delivered, cancelled } }
       each item: { id, customer, date, paymentMethod, paymentStatus, fulfilmentStatus, items[{ id, name, image, qty, price }], total } */
    getOrders: query => get('/orders?' + qs(query), d => d.orders(query)),
    /* GET /api/admin/orders/:id  ->  one order for the Order details page:
       { id, customer, email, phone, date, paymentMethod, paymentStatus, fulfilmentStatus, paymentRef,
         shippingAddress{ line1, city, state, country }, items[{ id, name, image, qty, price }], subtotal, shipping, total,
         timeline[{ label, time(ms), tone?:'bad', note?:string }] (newest first) }   -> answer 404 when the order does not exist */
    getOrder: id => get('/orders/' + encodeURIComponent(id), d => d.order(id)),
    /* PATCH /api/admin/orders/:id/status  body { paymentStatus?: 'Pending'|'Paid', fulfilmentStatus?: 'Pending'|'Processing'|'Shipped'|'Delivered'|'Cancelled', note?: string (max 200) }
       -> the updated order, same shape as GET /orders/:id (so the page can redraw straight away).
       The backend should add the matching entries to the order timeline (with the note, if any).
       paymentStatus may ONLY be changed on 'Bank Transfer' orders (an admin confirms the money by hand). For Paystack and
       Flutterwave orders the payment status is set by the gateway's webhook, so answer 422 if an admin sends paymentStatus for them.
       Cancelling an order is this same call with fulfilmentStatus 'Cancelled' (there is no separate cancel endpoint). A 'Delivered'
       order cannot be cancelled (422). Cancelling does NOT refund anything: the admin screen reminds the owner to refund paid orders separately.
       Answer 404 when the order does not exist and 422 when a status value is not allowed. */
    updateOrderStatus: (id, change) => send('PATCH', '/orders/' + encodeURIComponent(id) + '/status', change, d => d.updateOrderStatus(id, change)),
    /* GET /api/admin/orders/summary?range=...  ->  { compareLabel, kpis[], statusBreakdown[{ id, label, count }], activity[{ orderId, action, time(ms) }] } */
    getOrdersSummary: range => get('/orders/summary?range=' + encodeURIComponent(range), d => d.ordersSummary(range)),
    /* GET /api/admin/products?status=&q=&style=&stock=&sort=&page=&pageSize=  ->  { items[], total, page, pageSize, counts{ all, active, draft, archived } }
       status: all | active | draft | archived.  style: Classic | Elegant | Sport | Bold.  stock: in | low | out.  sort: popular | newest | price-asc | price-desc | name | stock
       q matches name or product id (VL-1001).  counts are for the chosen q + style + stock, so the tabs always add up.
       each item: { id, sku, name, image, status('Active'|'Draft'|'Archived'), stock, price, style, rating, reviews, updated(ms) }
       'Low stock' (1 to 5 left) and 'Out of stock' (0 left) are NOT statuses: the page works them out from item.stock. */
    getProducts: query => get('/products?' + qs(query), d => d.products(query)),
    /* GET /api/admin/products/summary  ->  { kpis[{ id, label, value, change, invert? }], collections[{ id, name, count, images[] }], organisation[{ id, label, values[] }] }
       change = how much it moved this month (a whole number, may be negative). invert:true means going down is good news (low / out of stock). */
    getProductsSummary: () => get('/products/summary', d => d.productsSummary()),
    /* PATCH /api/admin/products/status  body { ids: number[], status: 'Active'|'Draft'|'Archived' }  ->  { updated: number }
       Used by the row menu and the bulk bar. Answer 422 when the status is not allowed or ids is empty. */
    updateProductStatus: (ids, status) => send('PATCH', '/products/status', { ids, status }, d => d.updateProductStatus(ids, status)),
    /* DELETE /api/admin/products  body { ids: number[] }  ->  { deleted: number }
       Permanently removes the products (used by the row menu "Delete product" and the bulk bar "Delete").
       Answer 422 when ids is empty and 404 when none of the ids exist. Deleting a product must NOT delete past orders that contain it. */
    deleteProducts: ids => send('DELETE', '/products', { ids }, d => d.deleteProducts(ids)),
    /* POST /api/admin/products  body = what the Add product page sends (see collect() in admin-add-product.js):
       { title, handle, description, features[], sizes[] (ONE entry: the watch's own case size, e.g. ['42mm']; not a customer filter), style, type, vendor, status('Active'|'Draft'), price, comparePrice, sku,
         trackQuantity, stock, lowStockThreshold, continueSelling, tags[], badge, physical, weight, dimensions, details{ gender, strap, colour },
         seo{ title, description }, photoCount, hasVideo, image (small data-URL picture for the list) }
       -> the created product { id, sku, name, status, ... }. Answer 409 when the SKU is already used and 422 when a value is not allowed.
       The shop reads the Active ones from GET /api/products (see shop.js, CATALOGUE_URL). */
    createProduct: body => send('POST', '/products', body, d => typeof d.createProduct === 'function' ? d.createProduct(body) : { id: Date.now(), sku: body.sku, name: body.title, status: body.status, price: body.price, stock: body.stock, style: body.style, updated: Date.now() }),
    /* POST /api/admin/collections  body { name: string (2 to 30 characters: letters, numbers, spaces, - & ') }  ->  the new collection { id, name, count: 0, images: [] }
       A collection is a product Style: once it exists it appears in the Style list on the Add / Edit product page, in the Products filter,
       and in GET /products/summary (collections[] and organisation 'Style'). Names are unique, ignoring upper / lower case.
       Answer 409 when the name is already used and 422 when it is not allowed. */
    createCollection: body => send('POST', '/collections', body, d => d.createCollection(body)),
    /* GET /api/admin/collections  ->  { items[{ id, name, count, images[] }] }   (the cards on the Collections page; same objects as collections[] in GET /products/summary) */
    getCollections: () => get('/collections', d => d.collections()),
    /* GET /api/admin/collections/:id  ->  { id, name, count, images[], products[{ id, sku, name, image, status }] }  (the watches in it, for the Manage pop-up). Answer 404 when it does not exist. */
    getCollection: id => get('/collections/' + encodeURIComponent(id), d => d.collection(id)),
    /* PUT /api/admin/collections/:id  body { name }  ->  the updated collection { id, name, count, images }
       Renaming ALSO renames the Style of every watch in it (a collection is a product Style), so the Products list, filter and Edit product page show the new name.
       Same name rules as POST. Answer 404 when it does not exist, 409 when ANOTHER collection already uses the name, 422 when the name is not allowed. */
    updateCollection: (id, body) => send('PUT', '/collections/' + encodeURIComponent(id), body, d => d.updateCollection(id, body)),
    /* DELETE /api/admin/collections/:id  ->  { deleted: 1 }
       Only an EMPTY collection can be deleted, and never the last one: answer 409 otherwise (the screen already explains this). Answer 404 when it does not exist. */
    deleteCollection: id => send('DELETE', '/collections/' + encodeURIComponent(id), null, d => d.deleteCollection(id)),
    /* GET /api/admin/product-options  ->  [{ id: 'gender' | 'strap' | 'colour', label, values[] }]
       The lists the Add / Edit product page offers for Gender, Strap type and Colour (the "Product organisation" card on the Products page edits them).
       Style is not in here: a Style is a collection (see /collections). The same lists come back as organisation[] in GET /products/summary. */
    getProductOptions: () => get('/product-options', d => d.productOptions()),
    /* PUT /api/admin/product-options/:id  body { values: string[] }  ->  { id, label, values[] }
       Replaces the whole list. 1 to 12 values, each 1 to 24 characters (letters, numbers, spaces, - & '), no repeats (ignoring upper / lower case).
       Removing a value does NOT change watches that already use it: they keep it, it is just no longer offered for new choices.
       Answer 404 when the id is unknown and 422 when a value is not allowed. */
    updateProductOption: (id, values) => send('PUT', '/product-options/' + encodeURIComponent(id), { values }, d => d.updateProductOption(id, values)),
    /* GET /api/admin/products/:id  ->  the full product for the Edit product page: the same fields as the POST body above, plus
       { id, images[] (urls, main photo first), video (url or ''), updated(ms) }.  Answer 404 when the product does not exist. */
    getProduct: id => get('/products/' + encodeURIComponent(id), d => d.product(id)),
    /* PUT /api/admin/products/:id  body = the same fields as the POST body, with status 'Active'|'Draft'|'Archived', plus
       { existingImages[] (urls of the saved photos that are kept, in order), existingVideo (url or '') }.
       Photos / video added on the page are new files for the backend to store (photoCount and hasVideo give the totals).
       -> the updated product, same shape as GET /products/:id.  Answer 404 when it does not exist, 409 when ANOTHER product already
       uses the SKU, and 422 when a value is not allowed. Editing must NOT change past orders that contain the product. */
    updateProduct: (id, body) => send('PUT', '/products/' + encodeURIComponent(id), body, d => d.updateProduct(id, body)),
    /* GET /api/admin/customers?status=&q=&sort=&page=&pageSize=  ->  { items[], total, page, pageSize, counts{ all, active, inactive, new } }
       status: all | active | inactive | new.  sort: recent | spent | orders | name.  q matches name, email, phone or customer id.
       counts are for the chosen q, so the tabs always add up.
       each item: { id, name, email, phone, orders, spent, firstOrder(ISO), lastOrder(ISO), status('Active'|'Inactive'|'New') }
       spent = what the customer paid in total (cancelled orders do not count). New = first order in the last 30 days and only one order;
       Inactive = no order for 45 days; everyone else is Active. The Active tab / card counts every customer who is not Inactive (so New customers
       are Active too and Active + Inactive = All); the New tab only counts the New ones. */
    getCustomers: query => get('/customers?' + qs(query), d => d.customers(query)),
    /* GET /api/admin/customers/summary?range=today|7d|30d|90d  ->  { compareLabel, unit('hour'|'day'), kpis[{ id: 'total'|'new'|'active'|'inactive', label, value, delta, invert?, spark[] }],
       growth[{ t(ms), v }] (how many customers there were at each point of the range), topCustomers[{ id, name, spent, orders }] (3, biggest spenders first) } */
    getCustomersSummary: range => get('/customers/summary?range=' + encodeURIComponent(range), d => d.customersSummary(range)),
    /* DELETE /api/admin/customers/:id  ->  { deleted: 1 }
       Permanently deletes the customer account (used by the row menu "Delete customer" on the Customers page, which asks "Are you sure?" first).
       Answer 404 when the customer does not exist. Deleting a customer must NOT delete their past orders: those stay in Orders for the shop's records. */
    /* GET /api/admin/reports/sales?range=today|7d|30d|90d  ->  the Sales report page (and its CSV / PDF):
       { range, label, from(ms), to(ms),
         summary{ totalSales, orders, paidOrders, pendingOrders, cancelledOrders, averageOrder, pendingAmount },
         byStatus[{ label:'Paid'|'Pending'|'Cancelled', orders, amount }], byMethod[{ label, orders, amount }] (paid orders only),
         topProducts[{ id, name, image, unitsSold, revenue }] (top 5 by revenue, paid orders only),
         orders[{ id, customer, date(ISO), paymentMethod, paymentStatus, fulfilmentStatus, total, items[{ name, qty, price }] }] (EVERY order in the range, newest first) }
       A SALE = paymentStatus 'Paid' and not Cancelled. Pending = not paid and not cancelled. Cancelled = fulfilmentStatus 'Cancelled' (even if it was paid: that one needs a refund).
       totalSales, averageOrder, byMethod and topProducts count sales only. The CSV and the print view are built in the browser from this same response. */
    getSalesReport: range => get('/reports/sales?range=' + encodeURIComponent(range), d => d.salesReport(range)),
    deleteCustomer: id => send('DELETE', '/customers/' + encodeURIComponent(id), null, d => d.deleteCustomer(id)),
    /* GET /api/admin/live-visitors  ->  the Overview card AND the Live visitors page:
       { current, updated(ms), bars[30] (visitors per minute, oldest first, last = now), peak{ n, time(ms) } (busiest moment today), avgSession(seconds),
         locations[{ name, pct }] (top 3, Overview), activity[{ label, n }] (Overview),
         stages[{ id:'browse'|'view'|'cart'|'checkout', n }],
         visitors[{ id, name?, city, country, device:'Phone'|'Computer'|'Tablet', browser?, source, stage, page(path), pageLabel, since(ms: when they arrived) }],
         sources[{ label, pct }], devices[{ label, pct }], pages[{ label, n }] } */
    getLiveVisitors: () => get('/live-visitors', d => d.live()),
    /* GET /api/admin/notifications  ->  [{ id, type, title, text, time(ms), unread }] */
    getNotifications: () => get('/notifications', d => d.notifications()),
    /* GET /api/admin/nav-badges  ->  { orders, chat } */
    getNavBadges: () => get('/nav-badges', d => d.badges()),
    /* GET /api/admin/search?q=...  ->  [{ type, label, sub, href, img? }] */
    search: q => get('/search?q=' + encodeURIComponent(q), d => d.search(q)),
    /* GET /api/admin/me  ->  { name, role, initial }   (will come from the admin login session) */
    getAdmin: () => get('/me', d => d.admin),
    /* GET /api/admin/store-status  ->  { online, url } */
    getStore: () => get('/store-status', d => d.store)
  };

  function get(path, demo) {
    if (AdminAPI.mode === 'demo') {
      if (!window.VelantisAdminDemo) return Promise.reject(new Error('admin-demo-data.js is not loaded'));
      return Promise.resolve(demo(window.VelantisAdminDemo));
    }
    return fetch(BASE + path, { credentials: 'include', headers: { Accept: 'application/json' } })
      .then(r => { if (!r.ok) throw new Error('Admin API ' + r.status); return r.json(); });
  }

  /* same idea as get(), for requests that change data (PATCH / POST ...) */
  function send(method, path, body, demo) {
    if (AdminAPI.mode === 'demo') {
      if (!window.VelantisAdminDemo) return Promise.reject(new Error('admin-demo-data.js is not loaded'));
      try { return Promise.resolve(demo(window.VelantisAdminDemo)); } catch (e) { return Promise.reject(e); }
    }
    return fetch(BASE + path, { method, credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(r => { if (!r.ok) throw new Error('Admin API ' + r.status); return r.json(); });
  }

  window.AdminAPI = AdminAPI;
})();