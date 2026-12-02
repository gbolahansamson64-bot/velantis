/* =====================================================================
   admin-order-status.js  —  the "Update status" popup, shared by the
   Orders list and the Order details page.
   Usage:  AdminOrderStatus.open(order, { onSaved(updatedOrder) { ... } })
   Cancelling an order is done here too: pick Cancelled under Fulfilment status.
           order needs: id, customer, paymentMethod, paymentStatus, fulfilmentStatus
   Payment status is only editable for Bank Transfer orders (someone has to check the bank by hand).
   For Paystack / Flutterwave it is set by the gateway, so the popup shows it read-only.
   Saving goes through AdminAPI.updateOrderStatus(id, { paymentStatus?, fulfilmentStatus?, note? }).
   Load it after admin-shell.js and before the page's own script.
   ===================================================================== */
(() => {
  'use strict';
  const { esc, icon, toast } = window.Admin, A = window.AdminAPI;
  const PAY = ['Pending', 'Paid'];
  const FUL = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
  const cls = s => String(s).toLowerCase();
  const MANUAL = 'Bank Transfer';   /* the only payment method an admin confirms by hand */

  let dlg, form, st = null, busy = false;
  const $ = s => dlg.querySelector(s);
  const val = name => { const r = form.querySelector('input[name=' + name + ']:checked'); return r ? r.value : (name === 'pay' && st ? st.pay : ''); };
  const opts = (name, list, cur, off) => list.map(v => '<label class="os-opt"><input type="radio" name="' + name + '" value="' + v + '"' + (v === cur ? ' checked' : '') + (off && off.includes(v) ? ' disabled' : '') + '><span class="pill ' + cls(v) + '">' + v + '</span></label>').join('');

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'os-dlg';
    dlg.setAttribute('aria-labelledby', 'osTitle');
    dlg.innerHTML =
      '<form id="osForm" novalidate>' +
      '<header class="os-h"><div><h2 id="osTitle">Update order status</h2><p id="osSub"></p></div>' +
      '<button type="button" class="os-x" id="osClose" aria-label="Close">' + icon('x') + '</button></header>' +
      '<div class="os-body">' +
      '<fieldset class="os-set"><legend>Payment status</legend><div class="os-opts" id="osPay"></div></fieldset>' +
      '<fieldset class="os-set"><legend>Fulfilment status</legend><div class="os-opts" id="osFul"></div></fieldset>' +
      '<label class="os-note"><span>Note <em>(optional, shown in the order timeline)</em></span><textarea id="osNote" rows="3" maxlength="200"></textarea></label>' +
      '<p class="os-msg" id="osMsg" role="status" aria-live="polite"></p>' +
      '</div>' +
      '<footer class="os-f"><button type="button" class="os-btn" id="osCancel">Cancel</button><button type="submit" class="os-btn dark" id="osSave">Save changes</button></footer>' +
      '</form>';
    document.body.appendChild(dlg);
    form = $('#osForm');

    const close = () => { if (!busy) dlg.close(); };
    $('#osClose').addEventListener('click', close);
    $('#osCancel').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });          /* click on the dark backdrop */
    dlg.addEventListener('cancel', e => { if (busy) e.preventDefault(); });          /* Esc is ignored while saving */
    form.addEventListener('change', refresh);
    form.addEventListener('input', refresh);
    form.addEventListener('submit', submit);
  }

  /* warnings + the Save button (only enabled when something changed) */
  function refresh() {
    const pay = val('pay'), ful = val('ful'), note = $('#osNote').value.trim();
    const changed = pay !== st.pay || ful !== st.ful || !!note;
    let msg = '', kind = 'warn';
    if ((ful === 'Shipped' || ful === 'Delivered') && pay !== 'Paid') msg = 'Payment is still pending. Check that you want to send this order before it is paid.';
    else if (st.ful === 'Cancelled' && ful !== 'Cancelled') msg = 'This order was cancelled. Saving will reopen it.';
    else if (ful === 'Cancelled' && st.ful !== 'Cancelled' && st.pay === 'Paid') msg = 'This order has been paid. Cancelling does not refund the customer automatically, so remember to refund them separately.';
    const m = $('#osMsg'); if (!busy) { m.className = 'os-msg ' + kind; m.textContent = msg; }
    $('#osSave').disabled = !changed || busy;
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const pay = val('pay'), ful = val('ful'), note = $('#osNote').value.trim(), body = {};
    if (pay !== st.pay) body.paymentStatus = pay;
    if (ful !== st.ful) body.fulfilmentStatus = ful;
    if (note) body.note = note;
    if (!Object.keys(body).length) return;
    busy = true; $('#osSave').disabled = true; $('#osSave').textContent = 'Saving…'; $('#osMsg').textContent = '';
    try {
      const updated = await A.updateOrderStatus(st.id, body);
      busy = false; dlg.close();
      toast('Order #' + st.id + ' updated');
      if (st.onSaved) st.onSaved(updated);
    } catch (err) {
      busy = false;
      const m = $('#osMsg'); m.className = 'os-msg err';
      m.textContent = /\b404\b/.test(String(err && err.message)) ? 'This order could not be found. It may have been removed.' : 'The status could not be updated. Please try again.';
      $('#osSave').textContent = 'Save changes'; $('#osSave').disabled = false;
    }
  }

  function open(order, o) {
    if (!order || !order.id) return;
    if (!dlg) build();
    st = { id: order.id, method: order.paymentMethod, pay: order.paymentStatus, ful: order.fulfilmentStatus, onSaved: o && o.onSaved };
    $('#osSub').textContent = '#' + order.id + (order.customer ? ' · ' + order.customer : '');
    /* gateway orders: payment status is read-only (the gateway sets it); bank transfers: the admin confirms it */
    $('#osPay').innerHTML = st.method === MANUAL
      ? opts('pay', PAY, st.pay) + '<p class="os-ro">Only mark as paid after you have confirmed the money in your bank account.</p>'
      : '<span class="pill ' + cls(st.pay) + '">' + esc(st.pay) + '</span><p class="os-ro">Updated automatically by ' + esc(st.method || 'the payment gateway') + ' when the customer pays.</p>';
    $('#osFul').innerHTML = opts('ful', FUL, st.ful, st.ful === 'Delivered' ? ['Cancelled'] : []);   /* a delivered order can no longer be cancelled */
    $('#osNote').value = '';
    $('#osSave').textContent = 'Save changes';
    busy = false; refresh();
    dlg.showModal();
    const first = form.querySelector('input:checked'); first && first.focus();
  }

  window.AdminOrderStatus = { open };
})();