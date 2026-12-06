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
         shippingAddress{ line1, city, state, country }   (line1 = the customer's "Full Address", city = their "City / Area", state = their State, all from checkout),
         items[{ id, name, image, qty, price }], subtotal, shipping, total,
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
    /* GET /api/admin/shop-filters  ->  { priceMin, priceMax, priceStep }
       The Price Range slider on the shop page (edited from the Products page > Product organisation > Price range). All whole naira. Defaults 10000 / 100000 / 1000. */
    getShopFilters: () => get('/shop-filters', d => d.shopFilters()),
    /* PUT /api/admin/shop-filters  body { priceMin, priceMax, priceStep }  ->  the saved values { priceMin, priceMax, priceStep }
       priceMin 0 to 10,000,000, priceMax 1 to 100,000,000 and more than priceMin, priceStep 100 to 1,000,000, and (priceMax - priceMin) must be a multiple of priceStep. Answer 422 when a value is not allowed.
       At the lowest handle position the shop applies no lower limit and at the highest no upper limit (so a watch outside the range still shows until the customer moves a handle inward).
       The shop reads them from the PUBLIC endpoint GET /api/shop-filters -> { priceMin, priceMax, priceStep } (no login; set SHOP_URL in shop.js). */
    updateShopFilters: body => send('PUT', '/shop-filters', body, d => d.updateShopFilters(body)),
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
    /* GET /api/admin/marketing  ->  the Marketing page (announcement bar):
       { live: null | { id, text, link, linkText, color, publishedAt(ms) }   (the announcement showing on the shop right now; null = the bar is hidden),
         settings: { defaultColor('#RRGGBB'), position('top'|'bottom'), speed('slow'|'normal'|'fast') },
         history: [{ id, text, link, linkText, color('#RRGGBB'), status('Published'|'Saved'), date(ms) }]  (newest first; 'Published' = it has been live at least once, 'Saved' = kept but never published) }
       The shop reads the live one from the PUBLIC endpoint GET /api/announcement (no login), see announcement.js (ANNOUNCEMENT_URL):
       { active, text, link, linkText, bg, position, speed }  = live + settings merged; when nothing is live answer { active: false }. */
    getMarketing: () => get('/marketing', d => d.marketing()),
    /* POST /api/admin/marketing/announcements/publish  body { text, link, linkText, color }  ->  { live, item }   (same shapes as above)
       Puts the announcement on the shop (it replaces the one that is live) and records it in history as 'Published'.
       Rules: text 1 to 100 characters (trimmed); link '' or starting with https:// http:// / # mailto: tel:  (max 200); linkText max 20 characters (the shop shows 'Learn more' when it is empty);
       color #RGB or #RRGGBB (store it as #RRGGBB). Answer 422 when a value is not allowed.
       Tip: when an identical announcement (same text, link, linkText, color) is already in history, update that entry instead of adding a duplicate. */
    publishAnnouncement: body => send('POST', '/marketing/announcements/publish', body, d => d.publishAnnouncement(body)),
    /* POST /api/admin/marketing/announcements  body = same as publish  ->  { live, item }   Saves it to history as 'Saved' WITHOUT putting it on the shop (an entry that was already 'Published' stays 'Published'). Same 422 rules. */
    saveAnnouncement: body => send('POST', '/marketing/announcements', body, d => d.saveAnnouncement(body)),
    /* DELETE /api/admin/marketing/announcement  ->  { live: null }   Takes the live announcement down (the bar disappears from the shop). It stays in history. */
    stopAnnouncement: () => send('DELETE', '/marketing/announcement', null, d => d.stopAnnouncement()),
    /* DELETE /api/admin/marketing/announcements/:id  ->  { deleted: 1 }   Removes it from history. If it is the live one it is taken down too. Answer 404 when it does not exist. */
    deleteAnnouncement: id => send('DELETE', '/marketing/announcements/' + encodeURIComponent(id), null, d => d.deleteAnnouncement(id)),
    /* PUT /api/admin/marketing/settings  body { defaultColor, position, speed }  ->  the saved settings (same shape as settings above)
       position and speed also apply to the announcement that is live now. Answer 422 when a value is not allowed. */
    updateMarketingSettings: body => send('PUT', '/marketing/settings', body, d => d.updateMarketingSettings(body)),
    /* GET /api/admin/reviews?range=&status=&type=&rating=&q=&sort=&page=&pageSize=  ->  { items[], total, page, pageSize, counts{ all, pending, approved, deleted }, totals{ all, pending, approved, deleted } }
       The Reviews page. Two kinds of review come through here: type 'product' (a review of one watch, written on the product's reviews page)
       and type 'site' (a review of the website, shown in the homepage reviews slider).
       range: today | 7d | 30d | 90d, filters by the date the review was submitted.
       status: all | pending | approved | deleted.  'all' means pending + approved (a deleted review is only listed on the Deleted tab).
       type: product | site (empty = both).  rating: 1..5 (empty = every rating).  sort: new | old | high | low.  q matches name, city, title, text and product name.
       counts = the tab numbers for the chosen range + type + rating + q, so the tabs always add up.  totals = the numbers for the chosen range only. The page also asks for type=product and type=site with pageSize=1 and uses their 'total' for the two number cards (Product Reviews / Website Reviews) and 'counts' of the unfiltered call for the tab numbers.
       each item: { id, type('product'|'site'), name, city, avatar?(url), reviewerType('customer'|'guest'), customerId?(string, only for a customer, null for a guest), verified(bool, true for a customer), rating(1-5), title?, text,
                    status('pending'|'approved'|'deleted'), date(ms), product?: { id, name, image } (only when type is 'product') }
       WHO CAN REVIEW: a PRODUCT review (type 'product') can be written by a GUEST (no account: reviewerType 'guest', customerId null, name may be empty -> send 'Guest User') or by a CUSTOMER (has an account: reviewerType 'customer', customerId set).
       A WEBSITE review (type 'site') can only be written by a CUSTOMER, so reviewerType is always 'customer' there. The page shows a 'Guest' tag for guests.
       Only reviews with status 'approved' may be shown on the shop. New reviews from the shop must be saved as 'pending'. */
    getReviews: query => get('/reviews?' + qs(query), d => d.reviews(query)),
    /* PATCH /api/admin/reviews/:id/status  body { status: 'approved'|'pending'|'deleted' }  ->  the updated review (same shape as an item above)
       Approve = 'approved'.  Unpublish (take it off the website) and Restore (undo a delete) = 'pending'.  Delete = 'deleted' (soft delete: it stays in the Deleted tab).
       Answer 404 when the review does not exist and 422 when the status is not allowed. */
    setReviewStatus: (id, status) => send('PATCH', '/reviews/' + encodeURIComponent(id) + '/status', { status }, d => d.setReviewStatus(id, status)),
    /* DELETE /api/admin/reviews/:id  ->  { deleted: 1 }   "Delete forever" (only offered on the Deleted tab). Answer 404 when it does not exist. */
    deleteReview: id => send('DELETE', '/reviews/' + encodeURIComponent(id), null, d => d.deleteReview(id)),
    /* GET /api/admin/chats?filter=&q=&pageSize=  ->  the Live Chat page: the conversation list + the 4 number cards
       { items[], total, counts{ all, unread, open, resolved, customers, guests }, stats{ total, customers, guests, active, delta{ total, customers, guests }, compareLabel } }
       filter: all | unread | open | resolved | customers | guests (empty = all).  q matches the visitor's name, the chat id (LC-7842), the email and the message text.
       Newest activity first.  pageSize = how many items to return (default 50); 'total' is how many match, so the page can offer \"Show more\".
       counts = the numbers shown in the filter menu, for the chosen q only.  stats = the 4 number cards (they ignore filter and q):
       total / customers / guests = how many conversations there are, active = OPEN conversations with at least 1 unread visitor message (waiting for a reply),
       delta = % change in chats started in the last 30 days compared with the 30 days before, compareLabel = the words next to it.
       each item: { id('LC-7842'), kind('customer'|'guest'), name ('' for an anonymous guest: the page shows 'Guest'), customerId?(null for a guest), email('' for a guest), verified(true for a customer),
                    status('open'|'resolved'), unread(number of visitor messages the admin has not opened), lastMessage{ text, from('visitor'|'admin'), time(ms) }, started(ms), updated(ms) }
       The page asks again every 5 seconds. A backend with WebSocket / Server-Sent Events can push the same objects instead. */
    getChats: query => get('/chats?' + qs(query), d => d.chats(query)),
    /* GET /api/admin/chats/:id  ->  one conversation: the same fields as an item above, plus messages[{ id, from('visitor'|'admin'), text, time(ms), img?, audio?, dur?, reply? }] (oldest first). img = picture and audio = voice note the visitor sent from the shop widget (data: URL or https link, dur = seconds); reply = { cid, from('visitor'|'admin'), kind('text'|'img'|'audio'), text } when the visitor replied to an earlier message. text may be '' when img or audio is present. Answer 404 when it does not exist. */
    getChat: id => get('/chats/' + encodeURIComponent(id), d => d.chat(id)),
    /* POST /api/admin/chats/:id/messages  body { text, reply?, img? }  ->  { message{ id, from:'admin', text, time, img? }, chat }  (chat = the updated list item)
       img = an optional picture (a data:image/jpeg;base64 URL, already shrunk by the page to 800px; store it or turn it into an https link) shown to the visitor in the shop widget.
       text 1 to 1000 characters after trimming, answer 422 otherwise. text may be '' when img is present. Sending also reopens a 'resolved' chat and counts as reading it (unread becomes 0).
       The visitor must receive the message on the shop's chat widget. Answer 404 when the chat does not exist. */
    sendChatMessage: (id, text, reply, img) => send('POST', '/chats/' + encodeURIComponent(id) + '/messages', Object.assign({ text }, reply ? { reply } : {}, img ? { img } : {}), d => d.sendChatMessage(id, text, reply, img)),
    /* POST /api/admin/chats/:id/read  ->  { id, unread: 0 }   Called when the admin opens a conversation. Answer 404 when it does not exist. */
    markChatRead: id => send('POST', '/chats/' + encodeURIComponent(id) + '/read', null, d => d.markChatRead(id)),
    /* PATCH /api/admin/chats/:id/status  body { status: 'open'|'resolved' }  ->  the updated list item.  \"Mark as Resolved\" sends 'resolved'. A new message from the visitor should set it back to 'open'.
       Answer 404 when it does not exist and 422 when the status is not allowed. */
    setChatStatus: (id, status) => send('PATCH', '/chats/' + encodeURIComponent(id) + '/status', { status }, d => d.setChatStatus(id, status)),
    /* DELETE /api/admin/chats/:id  ->  { deleted: 1 }   Permanently deletes the conversation and its messages (the page asks \"Are you sure?\" first). Answer 404 when it does not exist. */
    deleteChat: id => send('DELETE', '/chats/' + encodeURIComponent(id), null, d => d.deleteChat(id)),
    /* GET /api/admin/notifications  ->  [{ id, type, title, text, time(ms), unread }] */
    getNotifications: () => get('/notifications', d => d.notifications()),
    /* GET /api/admin/nav-badges  ->  { orders, chat, reviews }   (reviews = how many are waiting for approval, i.e. status 'pending', whatever the date range) */
    getNavBadges: () => get('/nav-badges', d => d.badges()),
    /* GET /api/admin/search?q=...  ->  [{ type, label, sub, href, img? }] */
    search: q => get('/search?q=' + encodeURIComponent(q), d => d.search(q)),
    /* GET /api/admin/me  ->  { name, role, initial, avatar, access[] }   (comes from the admin login session)
       access = the page ids this person may open (the ids in NAV in admin-shell.js).
       The store owner gets ['*'] (everything, including Team and Settings). A team member gets only the ids the owner ticked for them on the Team page (never 'team' or 'settings').
       The sidebar, search and bell are trimmed to this list and a blocked page redirects away, but that is only for looks:
       the SERVER must refuse every endpoint the person has no access to (answer 403). */
    getAdmin: () => get('/me', d => d.admin),
    /* GET /api/admin/team  ->  { members[{ id, name, email, role('owner'|'staff'), status('active'|'invited'), access[], added(ms|null), lastActive(ms|null) }], assignable[] }
       Owner first (her access is ['*']). access = the page ids that member may open. assignable = the page ids the owner may tick for a member
       (every page except 'team' and 'settings', which stay owner only). Owner only: answer 403 to anyone else. */
    getTeam: () => get('/team', d => d.team()),
    /* POST /api/admin/team  body { name(2-60), email, access[] }  ->  the new member (status 'invited')
       access = the page ids to allow (1 or more, all from 'assignable'). Creates the account and emails an invite link where they choose their own password.
       Never send or store a password from here. 422 = a value is not allowed (or access is empty / has an id that is not assignable), 409 = that email is already on the team, 403 = not the owner. */
    inviteMember: body => send('POST', '/team', body, d => d.inviteMember(body)),
    /* PATCH /api/admin/team/:id  body { access[] }  ->  the updated member
       Changes which pages the person may open. Must take effect on their very next request (they may be signed in right now). 404 = missing, 422 = bad access, 403 = owner (cannot be edited) or not the owner. */
    updateMember: (id, body) => send('PATCH', '/team/' + encodeURIComponent(id), body, d => d.updateMember(id, body)),
    /* POST /api/admin/team/:id/resend  ->  { sent: true }   Sends a fresh invite link (the old one stops working). 404 = missing, 422 = already active. */
    resendInvite: id => send('POST', '/team/' + encodeURIComponent(id) + '/resend', null, d => d.resendInvite(id)),
    /* DELETE /api/admin/team/:id  ->  { deleted: 1 }
       Removes the person. The server must end ALL their sessions on the spot and refuse their login from then on.
       The owner cannot be removed (403). 404 = missing. */
    removeMember: id => send('DELETE', '/team/' + encodeURIComponent(id), null, d => d.removeMember(id)),
    /* GET /api/admin/store-status  ->  { online, url } */
    getStore: () => get('/store-status', d => d.store),
    /* GET /api/admin/settings  ->  the Settings page (every section in one answer):
       { profile{ name, email, phone, role, avatar },
         store{ name, tagline, email, phone, whatsapp, address{ line1, city, state, country }, online },
         shipping{ freeOver, stateFees[{ state, fee }], deliveryMin, deliveryMax, deliveryNote },
         payments{ methods{ paystack, flutterwave, bankTransfer }, bank{ bankName, accountName, accountNumber } },
         notifications{ email, types{ order, chat, stock, review } }   (each type is { app, email }: show it in the bell / send it by email),
         security{ passwordChangedAt(ms | null) } }
       profile comes from the admin's login session (the same person as GET /me). role is read-only. avatar = '' (none), an https link, or a small data:image/jpeg;base64 URL (the page shrinks it to 192 px).
       Currency is always NGN and the time zone Africa/Lagos, and the country is always 'Nigeria': they are shown on the page but are not sent back. */
    getSettings: () => get('/settings', d => d.settings()),
    /* PUT /api/admin/settings/profile  body { name, email, phone, avatar }  ->  the saved profile (same shape as above, with role)
       name 2 to 60 characters, email valid (max 120), phone '' or 7 to 20 characters (digits, spaces, + - ( )), avatar '' or an https link or a data:image png / jpeg / webp (max about 300 KB).
       GET /me must return the new name and avatar straight away (the sidebar and the top bar show them). Answer 422 when a value is not allowed. */
    updateProfile: body => send('PUT', '/settings/profile', body, d => d.updateProfile(body)),
    /* PUT /api/admin/settings/store  body { name, tagline, email, phone, whatsapp, address{ line1, city, state, country }, online }  ->  the saved store settings
       name 2 to 40, tagline max 80, email valid, phone / whatsapp '' or phone-like, line1 max 100, city 1 to 50, state one of Nigeria's 36 states or 'FCT'. country is always 'Nigeria'.
       online = false closes the store: the shop must show that it is closed and refuse new orders, and GET /store-status must answer { online: false }. Answer 422 when a value is not allowed. */
    updateStore: body => send('PUT', '/settings/store', body, d => d.updateStore(body)),
    /* PUT /api/admin/settings/shipping  body { freeOver, stateFees, deliveryMin, deliveryMax, deliveryNote }  ->  the saved shipping settings
       stateFees is a list of { state, fee }: the states the owner delivers to with their delivery fee (state is one of the 36 states or 'FCT Abuja', written exactly like the shop's checkout list; no state twice; fee whole naira 0 to 1,000,000, 0 = free in that state). [] = no state has a fee yet.
       A state that is NOT in the list has no fee yet: checkout cannot charge it, it shows "Contact us for the delivery fee" which opens the live chat with the question already typed. The owner agrees the fee in the chat, then adds the state here, and from then on every customer from that state sees the fee.
       freeOver is whole naira (0 to 10,000,000). 0 = no free-delivery threshold; above 0, orders at or above it ship free to the listed states.
       The shop reads the fees from the PUBLIC endpoint GET /api/shipping -> { freeOver, stateFees[{ state, fee }] } (no login; set SHIPPING_URL in checkout.js). The fee a customer pays = freeOver reached ? 0 : the state's fee; a state that is not listed cannot be paid for yet.
       deliveryMin / deliveryMax are whole business days (1 to 30, max >= min). deliveryNote max 120 characters, shown at checkout.
       The shop's checkout must read these (and the server must recompute the delivery fee on every order; never trust the browser). Answer 422 when a value is not allowed. */
    updateShipping: body => send('PUT', '/settings/shipping', body, d => d.updateShipping(body)),
    /* PUT /api/admin/settings/payments  body { methods{ paystack, flutterwave, bankTransfer }, bank{ bankName, accountName, accountNumber } }  ->  the saved payment settings
       Each method is true / false and at least ONE must be true (422 otherwise). When bankTransfer is true, bankName (2 to 40), accountName (2 to 60) and accountNumber (exactly 10 digits) are required.
       The shop only offers the methods that are on. Gateway secret keys are NEVER sent from or stored by this page: keep them in the server's environment. Payment status still comes only from verified gateway webhooks. */
    updatePayments: body => send('PUT', '/settings/payments', body, d => d.updatePayments(body)),
    /* PUT /api/admin/settings/notifications  body { email, types{ order{ app, email }, chat{ app, email }, stock{ app, email }, review{ app, email } } }  ->  the saved notification settings
       app = the alert shows in the bell (GET /notifications should leave out the types that are switched off). email = also send it to 'email'.
       email is required (and valid) when any type has email true, otherwise '' or valid. Answer 422 when a value is not allowed. */
    updateNotifications: body => send('PUT', '/settings/notifications', body, d => d.updateNotifications(body)),
    /* POST /api/admin/settings/password  body { current, next }  ->  { passwordChangedAt(ms) }
       Check 'current' against the logged-in admin: answer 403 when it is wrong. 'next' must be 8 to 128 characters with at least one letter and one number and must differ from 'current' (422 otherwise).
       Hash it on the server (bcrypt / argon2); never log or store it as text. Rate-limit this endpoint. */
    changePassword: body => send('POST', '/settings/password', body, d => d.changePassword(body)),
    /* POST /api/admin/settings/sessions/revoke  ->  { revoked(number of other sessions closed) }   Signs the admin out of every device EXCEPT the one making the request. */
    revokeSessions: () => send('POST', '/settings/sessions/revoke', null, d => d.revokeSessions())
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