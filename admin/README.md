# VELANTIS Admin — structure & backend hand-off

## Files
| File | Job |
|---|---|
| `admin-home.html` | Overview page (static HTML skeleton, no data inside) |
| `assets/css/admin.css` | All admin styles (does not load the shop's `style.css`) |
| `assets/js/admin-shell.js` | Sidebar, top bar, search, notifications, profile menu, drawer, `NAV` list, formatting helpers |
| `assets/js/admin-overview.js` | Draws the Overview from whatever `AdminAPI` returns |
| `admin-order-details.html` + `assets/css/admin-order-details.css` + `assets/js/admin-order-details.js` | Order details page, opened as `admin-order-details.html?id=<order id>` from the Orders list |
| `admin-reports.html` + `assets/css/admin-reports.css` + `assets/js/admin-reports.js` | Sales report page (opened by the Overview "Report" button and the sidebar). The CSV download and the print / Save-as-PDF view are built in the browser from `GET /reports/sales` |
| `admin-live-visitors.html` + `assets/css/admin-live-visitors.css` + `assets/js/admin-live-visitors.js` | Live visitors page: numbers, last 30 minutes, stages, who is on the site now (filter by stage), locations, sources, devices, pages. Polls `GET /live-visitors` every 8 s; "Pause updates" stops it |
| `admin-live-chat.html` + `assets/css/admin-live-chat.css` + `assets/js/admin-live-chat.js` | Live chat page: 4 number cards (total / customers / guests / active), conversation list (filter All / Unread / Open / Resolved / Customers / Guests, search, "Show more"), and the open conversation with its messages, reply box (Enter sends, emoji picker), "Mark as Resolved" / "Reopen chat" and "Delete Chat" (asks first). Opening a chat marks it read. Polls `GET /chats` and the open `GET /chats/:id` every 5 s; on phones the list and the conversation take turns. The paperclip button only shows a "coming soon" message (file sending is not built) |
| `admin-marketing.html` + `assets/css/admin-marketing.css` + `assets/js/admin-marketing.js` | Marketing page: create / publish the announcement bar message (text, optional link, colour), live preview, history with "Use again", quick settings (default colour, top / bottom, scroll speed). The shop's `announcement.js` reads the live one from `GET /api/announcement` |
| `admin-reviews.html` + `assets/css/admin-reviews.css` + `assets/js/admin-reviews.js` | Reviews page: every customer review waits here until the owner approves it. Two kinds: **product reviews** (a review of one watch) and **homepage reviews** (a review of the website, shown in the homepage slider). Tabs All / Pending / Approved / Deleted, search, filter (type, rating, sort), date range, and per-review actions: Approve, Unpublish, Delete (soft, can be restored) and Delete forever (Deleted tab only) |
| `assets/js/admin-api.js` | **The only data layer.** One method per endpoint |
| `assets/js/admin-demo-data.js` | **Temporary sample data.** Delete when the backend is live |

Script order on every page: demo data → api → shell → page script.

## Switching to the real backend
1. In `admin-api.js` set `AdminAPI.mode = 'api'` (base URL is `BASE = '/api/admin'`).
2. Make each endpoint return the same JSON shape the demo module returns (see `admin-demo-data.js`).
3. Remove `admin-demo-data.js` and its `<script>` tag.

## Endpoints the Overview needs
| Method | Path | Returns |
|---|---|---|
| GET | `/overview?range=today\|7d\|30d\|90d` | `{ range, label, compareLabel, unit:'hour'\|'day', kpis[], sales:{current[],previous[]}, topProducts[], recentOrders[], storeHealth[] }` |
| GET | `/orders/:id` | One order for the Order details page: `{ id, customer, email, phone, date, paymentMethod, paymentStatus, fulfilmentStatus, paymentRef, shippingAddress{line1,city,state,country}, items[{id,name,image,qty,price}], subtotal, shipping, total, timeline[{label,time(ms),tone?:'bad'}] }` (newest timeline entry first). Answer `404` if the order does not exist. |
| GET | `/reports/sales?range=today\|7d\|30d\|90d` | Sales report: `{ range, label, from(ms), to(ms), summary{ totalSales, orders, paidOrders, pendingOrders, cancelledOrders, averageOrder, pendingAmount }, byStatus[{ label, orders, amount }], byMethod[{ label, orders, amount }], topProducts[{ id, name, image, unitsSold, revenue }], orders[{ id, customer, date, paymentMethod, paymentStatus, fulfilmentStatus, total, items[{ name, qty, price }] }] }`. A sale = paid and not cancelled; totals, byMethod and topProducts count sales only; `orders` lists every order in the range, newest first. |
| GET | `/live-visitors` | `{ current, updated(ms), bars[30], peak{n,time(ms)}, avgSession(s), locations[{name,pct}], activity[{label,n}], stages[{id:'browse'\|'view'\|'cart'\|'checkout',n}], visitors[{id,name?,city,country,device,browser?,source,stage,page,pageLabel,since(ms)}], sources[{label,pct}], devices[{label,pct}], pages[{label,n}] }` (Overview uses `current/bars/locations/activity`; the Live visitors page uses all of it) |
| GET | `/marketing` | `{ live: null\|{ id, text, link, linkText, color, publishedAt(ms) }, settings{ defaultColor, position:'top'\|'bottom', speed:'slow'\|'normal'\|'fast' }, history[{ id, text, link, linkText, color, status:'Published'\|'Saved', date(ms) }] }` |
| POST | `/marketing/announcements/publish` | body `{ text(1-100), link, linkText(max 20), color }` → `{ live, item }`. Replaces the live announcement. `422` for a value that is not allowed |
| POST | `/marketing/announcements` | same body → `{ live, item }`. Saves to history as `Saved`, does not publish |
| DELETE | `/marketing/announcement` | Takes the live announcement down → `{ live: null }` |
| DELETE | `/marketing/announcements/:id` | Removes it from history (and takes it down if it is live) → `{ deleted: 1 }`; `404` if missing |
| PUT | `/marketing/settings` | body `{ defaultColor, position, speed }` → the saved settings |
| GET | `/api/announcement` (**public**, outside `/api/admin`) | What the shop's `announcement.js` reads: `{ active, text, link, linkText, bg, position, speed }` (live + settings merged; `{ active:false }` when nothing is live). Set `ANNOUNCEMENT_URL` in `announcement.js` to use it |
| GET | `/reviews?range=today\|7d\|30d\|90d&status=all\|pending\|approved\|deleted&type=product\|site&rating=1..5&q=&sort=new\|old\|high\|low&page=&pageSize=` | `{ items[], total, page, pageSize, counts{ all, pending, approved, deleted }, totals{ all, pending, approved, deleted } }`. `status=all` means pending + approved (deleted ones only show on the Deleted tab). `counts` = the tab numbers for the chosen range + type + rating + q; `totals` = the 4 number cards (range only). Item: `{ id, type:'product'\|'site', name, city, avatar?, verified, rating(1-5), title?, text, status:'pending'\|'approved'\|'deleted', date(ms), product?:{ id, name, image } }` (`product` only when `type` is `product`) |
| PATCH | `/reviews/:id/status` | body `{ status:'approved'\|'pending'\|'deleted' }` → the updated review. Approve = `approved`; Unpublish and Restore = `pending`; Delete = `deleted` (kept, shown on the Deleted tab). `404` if missing, `422` for a status that is not allowed |
| DELETE | `/reviews/:id` | "Delete forever" (only offered on the Deleted tab) → `{ deleted: 1 }`; `404` if missing |
| GET | `/chats?filter=all\|unread\|open\|resolved\|customers\|guests&q=&pageSize=` | `{ items[], total, counts{ all, unread, open, resolved, customers, guests }, stats{ total, customers, guests, active, delta{ total, customers, guests }, compareLabel } }`. Newest activity first. `q` matches name, chat id, email and message text. `counts` = the numbers in the filter menu (for the chosen `q`). `stats` = the 4 number cards (they ignore filter and q): `active` = OPEN chats with at least 1 unread visitor message; `delta` = % change in chats started in the last 30 days vs the 30 days before. Item: `{ id:'LC-7842', kind:'customer'\|'guest', name ('' for an anonymous guest), customerId?, email, verified, status:'open'\|'resolved', unread, lastMessage{ text, from:'visitor'\|'admin', time(ms) }, started(ms), updated(ms) }` |
| GET | `/chats/:id` | One item (same fields) plus `messages[{ id, from:'visitor'\|'admin', text, time(ms) }]`, oldest first. `404` if missing |
| POST | `/chats/:id/messages` | body `{ text(1-1000) }` → `{ message{ id, from:'admin', text, time }, chat }` (`chat` = the updated list item). Also reopens a resolved chat and counts as reading it. The visitor must receive it in the shop's chat widget. `404` / `422` |
| POST | `/chats/:id/read` | → `{ id, unread:0 }`. Called when the admin opens a conversation. `404` if missing |
| PATCH | `/chats/:id/status` | body `{ status:'open'\|'resolved' }` → the updated list item. A new message from the visitor should set it back to `open`. `404` / `422` |
| DELETE | `/chats/:id` | Permanently deletes the conversation and its messages → `{ deleted:1 }`. `404` if missing |
| GET | `/notifications` | `[{ id, type:'order'\|'chat'\|'stock'\|'review', title, text, time(ms), unread }]` |
| GET | `/nav-badges` | `{ orders, chat, reviews }` (`chat` = open conversations waiting for a reply, `reviews` = reviews waiting for approval, whatever the date range) |
| GET | `/search?q=` | `[{ type, label, sub, href, img? }]` |
| GET | `/me` | `{ name, role, initial }` |
| GET | `/store-status` | `{ online, url }` |

Shapes in detail:
- `kpis[]`: `{ id:'sales'|'orders'|'sessions'|'conversion', label, value, format:'currency'|'number'|'percent', delta (% vs previous period), deltaUnit?:'pts', spark:[numbers] }`
- `sales.current/previous[]`: `{ t: timestamp(ms), v: naira }`, same length (previous period aligned point-for-point).
- `topProducts[]`: `{ id, name, image, unitsSold, revenue, change }`
- `recentOrders[]`: `{ id, customer, date(ISO), paymentMethod, paymentStatus:'Paid'|'Pending', fulfilmentStatus:'Processing'|'Shipped'|'Delivered'|'Cancelled', total }`
- `storeHealth[]`: `{ id, label, done, hint? }` (the percentage is computed in the browser from `done`)

## Things the backend must own
- **Orders.** The shop currently saves orders in the visitor's browser (`velantis_orders:<email>`, `velantis_guest_orders`, written by `checkout.js`). That is not a database; the dashboard never reads it. Checkout must POST orders to the API, and the server must issue the real order number (checkout.js builds a temporary `VL-YYYYMMDD-NNN`).
- **Admin login.** Nothing protects `/admin/*` yet. Add server-side authentication/authorisation before going live; `/me` should come from the session.
- **Payments.** No gateway is connected (see `checkout.js`). Payment status must come from verified Paystack/Flutterwave webhooks, never from the browser.
- **Live visitors.** Needs real tracking (e.g. WebSocket/heartbeat from the shop pages).
- **Reviews.** Nothing is saved on a server yet. Homepage reviews are kept in the visitor's browser (`velantis_site_reviews`, written by `site-reviews.js`) and product reviews on `reviews.html` are generated fake data (`reviews.js`). Both forms must POST to the API and be saved with status `pending`; the shop must only ever load reviews with status `approved` (homepage slider: `type:'site'`, product page: `type:'product'` for that watch). Only customers who bought the watch may write a product review (`verified`). The dashboard never reads the browser copies; `admin-demo-data.js` keeps its own sample reviews.
- **Live chat.** Nothing is saved on a server yet and the shop has no chat widget that talks to it. The widget must create a conversation (`kind:'customer'` when the visitor is logged in, otherwise `'guest'`), save every message, and show the admin's replies to the visitor straight away (WebSocket / Server-Sent Events, or polling). The dashboard only polls every 5 s; the same JSON can be pushed instead. A new visitor message must raise `unread` and set a resolved chat back to `open`.
- **Catalogue.** Product names/prices/photos come from `assets/js/shop.js` and the `#shPics` list in `shop.html`; the demo file holds a read-only copy. The products API should replace both.

## Adding the next page
Create `admin-<section>.html` using the same skeleton as `admin-home.html`, call `Admin.mount({page:'<id>'})`, and set `built:true` on its item in `NAV` (`admin-shell.js`) so its sidebar link stops showing the "coming soon" message.