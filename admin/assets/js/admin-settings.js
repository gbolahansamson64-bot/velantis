/* =====================================================================
   admin-settings.js  —  logic for admin-settings.html (the Settings page)
   Gets everything from AdminAPI (admin-api.js) and draws it. Nothing here
   knows whether the data is sample data or real.
     AdminAPI.getSettings()            -> every section at once
     AdminAPI.updateProfile(body)      -> name, email, phone, photo
     AdminAPI.updateStore(body)        -> store details, address, open / closed
     AdminAPI.updateShipping(body)     -> the delivery fee of each state, free-delivery amount, delivery time
     AdminAPI.updatePayments(body)     -> which payment methods are on, bank transfer details
     AdminAPI.updateNotifications(b)   -> which alerts go to the dashboard / email
     AdminAPI.changePassword(body)     -> { current, next }
     AdminAPI.revokeSessions()         -> sign out of every other device
   Sections are picked by the part after # in the address:
     admin-settings.html#profile | #store | #shipping | #payments | #notifications | #security
   (the top-bar profile menu links to #profile and #store).
   Each section keeps what you type while you move between sections; a gold dot on a
   section link means it has changes that are not saved yet.
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, toast, fmt } = window.Admin, A = window.AdminAPI;
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const TABS = ['profile', 'store', 'shipping', 'payments', 'notifications', 'security'];
  const SAVERS = { profile: 'updateProfile', store: 'updateStore', shipping: 'updateShipping', payments: 'updatePayments', notifications: 'updateNotifications' };
  const DONE = { profile: 'Profile saved', store: 'Store details saved', shipping: 'Delivery settings saved', payments: 'Payment settings saved', notifications: 'Alert settings saved' };
  const FORMS = Object.keys(SAVERS);
  const naira = n => '\u20A6' + Math.round(n).toLocaleString('en-US');
  /* the states a delivery fee can be set for: the same names the shop's checkout uses */
  const STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];

  /* ---------- state ---------- */
  let saved = {};            /* what the server has, per section, as the JSON of read(section) */
  let avatar = '';           /* the profile picture (data: URL or https link, '' = none) */
  let security = {};
  let busy = false;

  /* ---------- reading and writing the fields ----------
     Every field has data-s="<section>" and data-k="<path>" (the path is the key inside that section, "address.city" = address -> city). */
  const getP = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setP = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => { a = a[k] = a[k] || {}; }); a[ks[ks.length - 1]] = v; };
  const fields = s => $$('[data-s="' + s + '"][data-k]');

  function read(s) {
    const o = {};
    fields(s).forEach(el => {
      const v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value.trim();
      setP(o, el.dataset.k, v);
    });
    if (s === 'profile') o.avatar = avatar;
    if (s === 'shipping') o.stateFees = readFees();
    return o;
  }
  function write(s, d) {
    d = d || {};
    fields(s).forEach(el => {
      const v = getP(d, el.dataset.k);
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v == null ? '' : v;
    });
    if (s === 'profile') { avatar = d.avatar || ''; if (d.role !== undefined) $('#stRole').value = d.role || ''; drawAvatar(); }
    if (s === 'shipping') drawFees(d.stateFees);
    showErrors(s, {});
    extras(s);
  }

  /* ---------- error messages under the fields ---------- */
  function fieldError(el, msg) {
    const p = $('#' + el.id + '-e'); if (!p) return;
    p.textContent = msg || ''; p.hidden = !msg;
    if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    const base = (el.getAttribute('aria-describedby') || '').split(' ').filter(x => x && x !== p.id);
    if (msg) base.push(p.id);
    if (base.length) el.setAttribute('aria-describedby', base.join(' ')); else el.removeAttribute('aria-describedby');
  }
  function showErrors(s, errs) {
    fields(s).forEach(el => { if (el.classList.contains('st-f')) fieldError(el, errs[el.dataset.k]); });
    if (s === 'shipping') $$('#stFees [data-fee]').forEach(r => {
      const msg = errs['fee:' + r.dataset.fee], i = r.querySelector('input:not([data-free])'), p = r.querySelector('.st-err');
      p.textContent = msg || ''; p.hidden = !msg;
      if (msg) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid');
    });
    const m = $('#stM-' + s); if (m) { m.hidden = !errs._; m.textContent = errs._ || ''; }
  }
  function firstBad(s, errs) {
    const row = s === 'shipping' ? $$('#stFees [data-fee]').find(r => errs['fee:' + r.dataset.fee]) : null;
    if (row) { const f = row.querySelector('input:not([data-free])'); if (f.disabled) f.disabled = false; f.focus(); return; }
    const el = fields(s).find(e => errs[e.dataset.k]); if (el) el.focus();
    else if (errs._) { const m = $('#stM-' + s); if (m) m.scrollIntoView({ block: 'nearest' }); }
  }

  /* ---------- checks (the backend must apply the same rules and answer 422) ---------- */
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 120;
  const phoneOk = v => !v || /^[+()\d][\d\s()+-]{6,19}$/.test(v);
  const intIn = (v, a, b) => typeof v === 'number' && Number.isInteger(v) && v >= a && v <= b;

  const CHECK = {
    profile(o) {
      const e = {};
      if (o.name.length < 2) e.name = 'Enter your full name (at least 2 letters).';
      if (!o.email) e.email = 'Enter your email address.'; else if (!emailOk(o.email)) e.email = 'That email address does not look right.';
      if (!phoneOk(o.phone)) e.phone = 'Use digits only, with an optional + at the start.';
      return e;
    },
    store(o) {
      const e = {};
      if (o.name.length < 2) e.name = 'Enter your store name (at least 2 letters).';
      if (!o.email) e.email = 'Enter an email address for customers.'; else if (!emailOk(o.email)) e.email = 'That email address does not look right.';
      if (!phoneOk(o.phone)) e.phone = 'Use digits only, with an optional + at the start.';
      if (!phoneOk(o.whatsapp)) e.whatsapp = 'Use digits only, with an optional + at the start.';
      if (!o.address.city) e['address.city'] = 'Enter your city.';
      if (!o.address.state) e['address.state'] = 'Choose a state.';
      return e;
    },
    shipping(o) {
      const e = {};
      if (!intIn(o.freeOver, 0, 10000000)) e.freeOver = 'Enter a whole amount from 0 to 10,000,000.';
      if (!intIn(o.deliveryMin, 1, 30)) e.deliveryMin = 'Enter a number of days from 1 to 30.';
      if (!intIn(o.deliveryMax, 1, 30)) e.deliveryMax = 'Enter a number of days from 1 to 30.';
      else if (!e.deliveryMin && o.deliveryMax < o.deliveryMin) e.deliveryMax = 'This cannot be shorter than the fastest time.';
      let badFee = false;
      o.stateFees.forEach(r => { if (!intIn(r.fee, 0, 1000000)) { e['fee:' + r.state] = 'Enter a whole amount from 0 to 1,000,000.'; badFee = true; } });
      if (badFee) e._ = 'Check the highlighted state fees.';
      return e;
    },
    payments(o) {
      const e = {}, m = o.methods;
      if (!m.paystack && !m.flutterwave && !m.bankTransfer) e._ = 'Keep at least one payment method on, or customers cannot pay.';
      if (m.bankTransfer) {
        if (o.bank.bankName.length < 2) e['bank.bankName'] = 'Enter the name of your bank.';
        if (o.bank.accountName.length < 2) e['bank.accountName'] = 'Enter the name on the account.';
        if (!/^\d{10}$/.test(o.bank.accountNumber)) e['bank.accountNumber'] = 'The account number must be exactly 10 digits.';
      }
      return e;
    },
    notifications(o) {
      const e = {}, t = o.types;
      const mail = t.order.email || t.chat.email || t.stock.email || t.review.email;
      if (mail && !o.email) e.email = 'Enter an email address, or turn off the email alerts.';
      else if (o.email && !emailOk(o.email)) e.email = 'That email address does not look right.';
      return e;
    }
  };

  /* ---------- delivery fee for each state ----------
     The rows live in #stFees. Each row is one state with its fee: { state, fee }. read('shipping').stateFees collects them,
     drawFees() draws them again (in alphabetical order). A state that has no row has no fee yet: checkout sends that customer to the live chat to ask. */
  function readFees() {
    return $$('#stFees [data-fee]').map(r => { const v = r.querySelector('input:not([data-free])').value; return { state: r.dataset.fee, fee: v === '' ? '' : Number(v) }; });
  }
  function drawFees(list) {
    const rows = (Array.isArray(list) ? list : []).filter(r => r && STATES.indexOf(r.state) > -1)
      .sort((a, b) => STATES.indexOf(a.state) - STATES.indexOf(b.state));
    $('#stFees').innerHTML = rows.map(r =>
      '<div class="st-fee" data-fee="' + esc(r.state) + '"><span class="st-fee-n">' + esc(r.state) + '</span>' +
      '<div class="st-fee-c"><div class="st-aff"><span class="st-pre" aria-hidden="true">\u20A6</span>' +
      '<input class="st-f pre" type="number" inputmode="numeric" min="0" max="1000000" step="100" data-s="shipping" aria-label="Delivery fee for ' + esc(r.state) + '" value="' + (Number(r.fee) || 0) + '"' + (Number(r.fee) === 0 ? ' disabled' : '') + '></div>' +
      '<p class="st-err" hidden></p></div>' +
      '<label class="st-fee-free"><input type="checkbox" class="st-sw" data-free aria-label="Free delivery to ' + esc(r.state) + '"' + (Number(r.fee) === 0 ? ' checked' : '') + '><span>Free</span></label>' +
      '<button type="button" class="st-fee-x" data-rm="' + esc(r.state) + '" aria-label="Remove ' + esc(r.state) + '">&times;</button></div>').join('');
    $('#stFeesNone').hidden = rows.length > 0;
    const sel = $('#stAddState'), left = STATES.filter(n => !rows.some(r => r.state === n));
    sel.innerHTML = '<option value="">' + (left.length ? 'Choose a state' : 'Every state is listed') + '</option>' + left.map(n => '<option value="' + esc(n) + '">' + esc(n) + '</option>').join('');
    sel.disabled = !left.length; $('#stAddFree').disabled = !left.length; $('#stAddFee').disabled = !left.length || $('#stAddFree').checked; $('#stAddBtn').disabled = !left.length;
  }
  function addState() {
    const sel = $('#stAddState'), fee = $('#stAddFee'), free = $('#stAddFree').checked, n = free ? 0 : fee.value === '' ? NaN : Number(fee.value);
    fieldError(sel, ''); fieldError(fee, '');
    if (!sel.value) { fieldError(sel, 'Choose a state.'); sel.focus(); return; }
    if (!intIn(n, 0, 1000000)) { fieldError(fee, 'Enter a whole amount from 0 to 1,000,000.'); fee.focus(); return; }
    const list = readFees(); list.push({ state: sel.value, fee: n });
    drawFees(list); fee.value = ''; $('#stAddFree').checked = false; fee.disabled = false; extras('shipping'); sync('shipping'); sel.focus();
  }
  function removeState(name) {
    drawFees(readFees().filter(r => r.state !== name)); showErrors('shipping', {}); extras('shipping'); sync('shipping');
  }

  /* ---------- things that follow the fields ---------- */
  function extras(s) {
    if (s === 'shipping') {
      const o = read('shipping'), free = Number(o.freeOver) || 0, a = Number(o.deliveryMin), b = Number(o.deliveryMax), n = o.stateFees.length, nf = o.stateFees.filter(r => r.fee === 0).length;
      let t = !n ? 'No state has a delivery fee yet, so customers cannot pay for delivery anywhere. Add the states you deliver to above.'
        : n + (n === 1 ? ' state has' : ' states have') + ' a delivery fee' + (nf ? ' (' + nf + ' free)' : '') + '. A customer from any other state sees a link to message you and ask for the fee.';
      if (n && free) t += ' Orders of ' + naira(free) + ' or more ship free to the listed states.';
      if (a >= 1 && b >= a) t += ' Customers are told to expect their watch in ' + (a === b ? a + ' business day' + (a === 1 ? '' : 's') : a + ' to ' + b + ' business days') + '.';
      $('#stShipSum').textContent = t;
    }
    if (s === 'payments') {
      const on = $('#stBankOn').checked;
      $$('[data-k^="bank."]').forEach(el => { el.disabled = !on; });
      $('#stBankCard').style.opacity = on ? '' : '.6';
    }
  }

  /* ---------- unsaved changes ---------- */
  const dirty = s => saved[s] !== undefined && JSON.stringify(read(s)) !== saved[s];
  const anyDirty = () => FORMS.some(dirty);
  function sync(s) {
    const d = dirty(s), save = $('[data-save="' + s + '"]'), dis = $('[data-discard="' + s + '"]'), st = $('#stS-' + s), dot = $('[data-t="' + s + '"] .st-dot');
    if (save) save.disabled = !d || busy;
    if (dis) dis.disabled = !d || busy;
    if (st) { st.textContent = d ? 'You have unsaved changes' : ''; st.classList.toggle('dirty', d); }
    if (dot) dot.hidden = !d;
  }
  const syncAll = () => FORMS.forEach(sync);

  /* ---------- save / discard ---------- */
  function failText(e) { return /422/.test(String(e && e.message)) ? 'Some values were not accepted. Check the fields and try again.' : 'Could not save. Please try again.'; }
  async function save(s) {
    if (busy || !dirty(s)) return;
    const errs = CHECK[s](read(s)); showErrors(s, errs);
    if (Object.keys(errs).length) return firstBad(s, errs);
    busy = true; syncAll();
    try {
      const res = await A[SAVERS[s]](read(s));
      write(s, res); saved[s] = JSON.stringify(read(s));
      if (s === 'profile') window.Admin.setMe(res);
      if (s === 'store') window.Admin.setStore({ online: !!res.online });
      toast(DONE[s]);
    } catch (e) { showErrors(s, { _: failText(e) }); toast('Could not save. Please try again.'); }
    finally { busy = false; syncAll(); }
  }
  function discard(s) {
    if (busy || !dirty(s)) return;
    const d = JSON.parse(saved[s]); write(s, d); sync(s); toast('Changes discarded');
  }

  /* ---------- profile picture ---------- */
  function drawAvatar() {
    const n = ($('#stName').value.trim().charAt(0) || '?').toUpperCase();
    $('#stAv').innerHTML = avatar ? '<img src="' + esc(avatar) + '" alt="">' : esc(n);
    $('#stPhotoDel').hidden = !avatar;
  }
  function shrink(file) {                                           /* square crop, 192 px, JPEG: small enough to send as text */
    return new Promise((ok, no) => {
      if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) return no(new Error('Choose a JPG, PNG or WebP picture.'));
      if (file.size > 8 * 1024 * 1024) return no(new Error('That picture is too large. Choose one under 8 MB.'));
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const S = 192, c = document.createElement('canvas'), x = c.getContext('2d'), m = Math.min(img.width, img.height);
        c.width = c.height = S; x.fillStyle = '#fff'; x.fillRect(0, 0, S, S);
        x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S);
        URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', .86));
      };
      img.onerror = () => { URL.revokeObjectURL(url); no(new Error('That picture could not be read.')); };
      img.src = url;
    });
  }

  /* ---------- appearance (light / dark) ---------- */
  const paintTheme = () => $$('[data-th]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.th === window.Admin.theme.get())));

  /* ---------- security ---------- */
  function drawSecurity() {
    const t = security && security.passwordChangedAt;
    $('#stPwWhen').textContent = t ? 'Your password was last changed on ' + fmt.date(t) + '.' : 'Choose a long password that you do not use anywhere else.';
  }
  function strength(p) {
    let n = 0;
    if (p.length >= 8) n++; if (p.length >= 12) n++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n++;
    if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) n++;
    return p ? Math.max(1, n) : 0;
  }
  function drawMeter() {
    const lv = strength($('#stPwNew').value);
    $('#stMeter').dataset.lv = lv; $('#stMeterT').textContent = ['', 'Weak.', 'Fair.', 'Good.', 'Strong.'][lv];
  }
  async function changePassword() {
    if (busy) return;
    const cur = $('#stPwCur'), nw = $('#stPwNew'), con = $('#stPwCon'), e = [];
    const bad = (el, m) => { fieldError(el, m); e.push(el); };
    [cur, nw, con].forEach(el => fieldError(el, ''));
    $('#stM-security').hidden = true;
    if (!cur.value) bad(cur, 'Enter your current password.');
    if (nw.value.length < 8) bad(nw, 'Use at least 8 characters.');
    else if (!/[a-z]/i.test(nw.value) || !/\d/.test(nw.value)) bad(nw, 'Include at least one letter and one number.');
    else if (nw.value === cur.value) bad(nw, 'Choose a password that is different from your current one.');
    if (!con.value) bad(con, 'Type the new password again.'); else if (con.value !== nw.value) bad(con, 'The two passwords do not match.');
    if (e.length) return e[0].focus();
    busy = true; $('#stPwSave').disabled = true;
    try {
      const r = await A.changePassword({ current: cur.value, next: nw.value });
      security = r || { passwordChangedAt: Date.now() };
      [cur, nw, con].forEach(el => { el.value = ''; }); drawMeter(); drawSecurity(); toast('Password updated');
    } catch (err) {
      if (/40[13]/.test(String(err && err.message))) { fieldError(cur, 'That is not your current password.'); cur.focus(); }
      else if (/422/.test(String(err && err.message))) { const m = $('#stM-security'); m.textContent = 'That password was not accepted. Try a longer one.'; m.hidden = false; }
      else { const m = $('#stM-security'); m.textContent = 'The password could not be updated. Please try again.'; m.hidden = false; }
    } finally { busy = false; $('#stPwSave').disabled = false; }
  }
  async function signOutOthers() {
    if (busy) return; busy = true; $('#stOutYes').disabled = true; $('#stOutM').textContent = '';
    try { await A.revokeSessions(); $('#stOut').close(); toast('Signed out of your other devices'); }
    catch (e) { $('#stOutM').textContent = 'That did not work. Please try again.'; }
    finally { busy = false; $('#stOutYes').disabled = false; }
  }

  /* ---------- which section is showing ---------- */
  function route() {
    let t = ''; try { t = decodeURIComponent(location.hash.slice(1)); } catch (e) { }
    if (TABS.indexOf(t) < 0) t = 'profile';
    TABS.forEach(x => {
      $('#stP-' + x).hidden = x !== t;
      const a = $('[data-t="' + x + '"]'); if (x === t) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const cur = $('[data-t="' + t + '"]'); try { cur.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { }
  }

  /* ---------- load ---------- */
  async function load() {
    try {
      const d = await A.getSettings();
      FORMS.forEach(s => { write(s, d[s]); saved[s] = JSON.stringify(read(s)); });
      security = d.security || {}; drawSecurity();
    } catch (e) { $('#stError').hidden = false; return; }
    $('#stError').hidden = true; $('#stWrap').hidden = false; syncAll(); route();
  }

  /* ---------- wiring ---------- */
  function wire() {
    /* an empty message line under every text field */
    $$('.st-f:not([readonly])').forEach(el => {
      if (!el.id || !el.closest('.st-fld')) return;
      const p = document.createElement('p'); p.className = 'st-err'; p.id = el.id + '-e'; p.hidden = true; el.closest('.st-fld').appendChild(p);
    });
    const onEdit = e => {
      const el = e.target.closest('[data-s]'); if (!el || !el.dataset.k) return;
      const s = el.dataset.s; if (el.classList.contains('st-f')) fieldError(el, '');
      if (s === 'profile' && el.id === 'stName' && !avatar) drawAvatar();
      extras(s); sync(s);
    };
    document.addEventListener('input', onEdit); document.addEventListener('change', onEdit);
    $$('[data-save]').forEach(b => b.addEventListener('click', () => save(b.dataset.save)));
    $$('[data-discard]').forEach(b => b.addEventListener('click', () => discard(b.dataset.discard)));
    $('#stAddBtn').addEventListener('click', addState);
    $('#stAddFee').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); addState(); } });
    $('#stAddState').addEventListener('change', () => { fieldError($('#stAddState'), ''); });
    $('#stAddFee').addEventListener('input', () => { fieldError($('#stAddFee'), ''); });
    $('#stAddFree').addEventListener('change', e => { const f = $('#stAddFee'); fieldError(f, ''); f.disabled = e.target.checked; if (e.target.checked) f.value = ''; });
    $('#stFees').addEventListener('change', e => {            /* the Free switch of a row: free = fee 0, switching it off asks for a fee again */
      const sw = e.target.closest('[data-free]'); if (!sw) return;
      const r = sw.closest('[data-fee]'), i = r.querySelector('input:not([data-free])');
      if (sw.checked) { if (Number(i.value) > 0) r.dataset.prev = i.value; i.value = '0'; i.disabled = true; }
      else { i.disabled = false; i.value = r.dataset.prev || ''; i.focus(); }
      const p = r.querySelector('.st-err'); p.textContent = ''; p.hidden = true; i.removeAttribute('aria-invalid');
      extras('shipping'); sync('shipping');
    });
    $('#stFees').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) removeState(b.dataset.rm); });
    $('#stFees').addEventListener('input', e => {
      const r = e.target.closest('[data-fee]'); if (!r || e.target.matches('[data-free]')) return;
      const p = r.querySelector('.st-err'); p.textContent = ''; p.hidden = true; e.target.removeAttribute('aria-invalid');
      extras('shipping'); sync('shipping');
    });
    /* Enter in a one-line field saves that section */
    document.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing) return;
      const el = e.target; if (!el.matches || !el.matches('input.st-f')) return;
      if (el.dataset.s) { e.preventDefault(); save(el.dataset.s); } else if (/^stPw/.test(el.id)) { e.preventDefault(); changePassword(); }
    });

    $('#stPhotoBtn').addEventListener('click', () => $('#stPhoto').click());
    $('#stPhoto').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      try { avatar = await shrink(f); drawAvatar(); sync('profile'); } catch (err) { toast(err.message); }
    });
    $('#stPhotoDel').addEventListener('click', () => { avatar = ''; drawAvatar(); sync('profile'); });

    $$('[data-th]').forEach(b => b.addEventListener('click', () => { window.Admin.theme.set(b.dataset.th); paintTheme(); }));
    new MutationObserver(paintTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    paintTheme();

    $('#stPwNew').addEventListener('input', drawMeter);
    $('#stPwSave').addEventListener('click', changePassword);
    $('#stPwShow').addEventListener('change', e => { ['#stPwCur', '#stPwNew', '#stPwCon'].forEach(s => { $(s).type = e.target.checked ? 'text' : 'password'; }); });
    ['#stPwCur', '#stPwNew', '#stPwCon'].forEach(s => $(s).addEventListener('input', () => { fieldError($(s), ''); $('#stM-security').hidden = true; }));

    const dlg = $('#stOut');
    $('#stOutBtn').addEventListener('click', () => { $('#stOutM').textContent = ''; dlg.showModal(); $('#stOutNo').focus(); });
    ['#stOutX', '#stOutNo'].forEach(s => $(s).addEventListener('click', () => dlg.close()));
    $('#stOutYes').addEventListener('click', signOutOthers);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

    addEventListener('hashchange', route);
    addEventListener('beforeunload', e => { if (anyDirty()) { e.preventDefault(); e.returnValue = ''; } });
  }

  async function init() {
    await window.Admin.mount({ page: 'settings' });
    wire(); load();
  }
  init();
})();