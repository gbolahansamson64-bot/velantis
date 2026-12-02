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
         timeline[{ label, time(ms), tone?:'bad' }] (newest first) }   -> answer 404 when the order does not exist */
    getOrder: id => get('/orders/' + encodeURIComponent(id), d => d.order(id)),
    /* GET /api/admin/orders/summary?range=...  ->  { compareLabel, kpis[], statusBreakdown[{ id, label, count }], activity[{ orderId, action, time(ms) }] } */
    getOrdersSummary: range => get('/orders/summary?range=' + encodeURIComponent(range), d => d.ordersSummary(range)),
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

  window.AdminAPI = AdminAPI;
})();