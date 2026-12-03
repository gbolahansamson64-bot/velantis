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
| GET | `/notifications` | `[{ id, type:'order'\|'chat'\|'stock'\|'review', title, text, time(ms), unread }]` |
| GET | `/nav-badges` | `{ orders, chat }` |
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
- **Catalogue.** Product names/prices/photos come from `assets/js/shop.js` and the `#shPics` list in `shop.html`; the demo file holds a read-only copy. The products API should replace both.

## Adding the next page
Create `admin-<section>.html` using the same skeleton as `admin-home.html`, call `Admin.mount({page:'<id>'})`, and set `built:true` on its item in `NAV` (`admin-shell.js`) so its sidebar link stops showing the "coming soon" message.