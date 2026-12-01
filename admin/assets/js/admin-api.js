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

  const AdminAPI = {
    mode: 'demo',                       /* 'demo' = sample data, 'api' = real backend */

    /* GET /api/admin/overview?range=today|7d|30d|90d  ->  { kpis, sales, topProducts, recentOrders, storeHealth, ... } */
    getOverview: range => get('/overview?range=' + encodeURIComponent(range), d => d.overview(range)),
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