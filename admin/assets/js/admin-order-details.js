/* =====================================================================
   admin-order-details.js  —  logic for admin-order-details.html
   Opened from the Orders list as admin-order-details.html?id=<order id>
   Gets everything from AdminAPI (admin-api.js) and draws it.
   Nothing here knows whether the data is sample data or real.
     AdminAPI.getOrder(id) -> the order, its items, customer, payment, address and timeline
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, fmt } = window.Admin, A = window.AdminAPI;
  const cls = s => String(s).toLowerCase();
  const time = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const when = t => fmt.date(t) + ' · ' + time(t);

  /* the order id comes from ?id=VL-... (a #VL-... link also works) */
  function orderId() {
    let id = new URLSearchParams(location.search).get('id') || '';
    if (!id) { try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { } }
    return id.trim();
  }

  let current = null;   /* the order on screen, handed to the Update status popup */
  const row = (label, value) => '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>';

  function draw(o) {
    current = o;
    document.title = 'Order #' + o.id + ' | Velantis Admin';
    $('#odTitle').textContent = 'Order #' + o.id;
    $('#odPlaced').textContent = 'Placed on ' + when(o.date);
    $('#odPills').innerHTML =
      '<span class="od-lbl">Payment <span class="pill ' + esc(cls(o.paymentStatus)) + '">' + esc(o.paymentStatus) + '</span></span>' +
      '<span class="od-lbl">Fulfilment <span class="pill ' + esc(cls(o.fulfilmentStatus)) + '">' + esc(o.fulfilmentStatus) + '</span></span>';

    /* items + totals */
    const n = o.items.reduce((s, i) => s + i.qty, 0);
    $('#odItemN').textContent = '(' + n + (n === 1 ? ' item)' : ' items)');
    $('#odItems').innerHTML = o.items.map(i =>
      '<li><img src="' + esc(i.image) + '" alt="" width="64" height="64" loading="lazy" onerror="this.style.visibility=\'hidden\'">' +
      '<div><p class="od-iname">' + esc(i.name) + '</p><p class="od-imeta">' + fmt.naira(i.price) + ' × ' + i.qty + '</p></div>' +
      '<p class="od-iline">' + fmt.naira(i.price * i.qty) + '</p></li>').join('');
    $('#odSum').innerHTML =
      row('Subtotal', fmt.naira(o.subtotal)) +
      row('Shipping', o.shipping ? fmt.naira(o.shipping) : 'Free') +
      '<div class="tot"><dt>Total</dt><dd>' + fmt.naira(o.total) + '</dd></div>';

    /* timeline (newest first) */
    $('#odTimeline').innerHTML = o.timeline.length
      ? o.timeline.map(e => '<li' + (e.tone === 'bad' ? ' class="bad"' : '') + '><p>' + esc(e.label) + '</p>' + (e.note ? '<p class="od-note">“' + esc(e.note) + '”</p>' : '') + '<small>' + when(e.time) + '</small></li>').join('')
      : '<li><p>No activity yet.</p></li>';

    /* customer */
    const first = (String(o.customer).trim().charAt(0) || '?').toUpperCase();
    $('#odCustomer').innerHTML =
      '<div class="od-who"><span class="od-av" aria-hidden="true">' + esc(first) + '</span><b>' + esc(o.customer) + '</b></div>' +
      '<dl class="od-kv">' +
      (o.email ? row('Email', '<a href="mailto:' + esc(o.email) + '">' + esc(o.email) + '</a>') : '') +
      (o.phone ? row('Phone', '<a href="tel:' + esc(String(o.phone).replace(/\s+/g, '')) + '">' + esc(o.phone) + '</a>') : '') +
      '</dl>';

    /* payment */
    $('#odPayment').innerHTML =
      row('Method', esc(o.paymentMethod)) +
      row('Status', '<span class="pill ' + esc(cls(o.paymentStatus)) + '">' + esc(o.paymentStatus) + '</span>') +
      row('Amount', fmt.naira(o.total)) +
      (o.paymentRef ? row('Reference', esc(o.paymentRef)) : '');

    /* delivery */
    const a = o.shippingAddress;
    $('#odDelivery').innerHTML =
      row('Status', '<span class="pill ' + esc(cls(o.fulfilmentStatus)) + '">' + esc(o.fulfilmentStatus) + '</span>') +
      (a ? row('Address', esc(a.line1 || '–')) +
           row('City / Area', esc(a.city || '–')) +
           row('State', esc(a.state || '–')) +
           row('Country', esc(a.country || 'Nigeria')) : '');

    /* quick facts strip */
    const stat = (label, value, strong) => '<div class="od-stat' + (strong ? ' strong' : '') + '"><span>' + label + '</span><b>' + value + '</b></div>';
    $('#odStats').innerHTML =
      stat('Order total', fmt.naira(o.total), true) +
      stat('Items', n + (n === 1 ? ' item' : ' items')) +
      stat('Payment method', esc(o.paymentMethod)) +
      stat('Ship to', a ? esc([a.city, a.state && a.state !== a.city ? a.state : ''].filter(Boolean).join(', ') || '–') : '–');

    $('#odPage').hidden = false;
  }

  function show(which) {
    $('#odPage').hidden = true;
    $('#odNotFound').hidden = which !== 'nf';
    $('#odError').hidden = which !== 'err';
  }

  async function init() {
    await window.Admin.mount({ page: 'orders' });
    $('#odPrint').addEventListener('click', () => window.print());
    $('#odUpdate').addEventListener('click', () => {
      if (!current || !window.AdminOrderStatus) return;
      window.AdminOrderStatus.open(current, {
        onSaved: async u => {
          try { draw(u && u.timeline ? u : await A.getOrder(current.id)); } catch (e) { show('err'); }
        }
      });
    });
    const id = orderId();
    if (!id) return show('nf');
    try {
      const o = await A.getOrder(id);
      if (!o) return show('nf');
      document.getElementById('odNotFound').hidden = true; $('#odError').hidden = true;
      draw(o);
    } catch (e) {
      show(/\b404\b/.test(String(e && e.message)) ? 'nf' : 'err');   /* the real API answers 404 for an unknown order */
    }
  }
  init();
})();