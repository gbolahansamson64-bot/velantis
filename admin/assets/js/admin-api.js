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
       { title, handle, description, features[], sizes[], style, type, vendor, status('Active'|'Draft'), price, comparePrice, sku,
         trackQuantity, stock, lowStockThreshold, continueSelling, tags[], badge, physical, weight, dimensions, details{ gender, strap, colour },
         seo{ title, description }, photoCount, hasVideo, image (small data-URL picture for the list) }
       -> the created product { id, sku, name, status, ... }. Answer 409 when the SKU is already used and 422 when a value is not allowed.
       The shop reads the Active ones from GET /api/products (see shop.js, CATALOGUE_URL). */
    createProduct: body => send('POST', '/products', body, d => typeof d.createProduct === 'function' ? d.createProduct(body) : { id: Date.now(), sku: body.sku, name: body.title, status: body.status, price: body.price, stock: body.stock, style: body.style, updated: Date.now() }),
    /* GET /api/admin/live-visitors  ->  { current, bars[], locations[], activity[] } */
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