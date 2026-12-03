/* =====================================================================
   Add product page, which is also the EDIT product page.
   admin-add-product.html            -> add a new product   (AdminAPI.createProduct)
   admin-add-product.html?id=<id>    -> edit that product   (AdminAPI.getProduct to fill the form, AdminAPI.updateProduct to save)
   Both go through admin-api.js, so they work with the demo data now and the real backend later.
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, toast } = window.Admin, A = window.AdminAPI;
  const LIST = 'admin-products.html', FLASH = 'velantis_admin_flash';
  const EDIT_ID = new URLSearchParams(location.search).get('id') || '', EDIT = EDIT_ID !== '';
  const MAX_IMG = 8, IMG_MB = 5, VID_MB = 50;
  const ICO = {
    x: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    star: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3L7 14.2 2 9.3l6.9-1z"/></svg>',
    up: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
    vid: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="14" height="14" rx="2"/><path d="m22 8-6 4 6 4z"/></svg>',
    img: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:30px;height:30px"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></svg>'
  };
  const S = { images: [], video: null, tags: [], badge: '', handleEdited: false, seoTEdited: false, seoDEdited: false, dirty: false, busy: false };
  const money = n => '₦' + Math.round(n).toLocaleString('en-US');
  const slug = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  const val = id => $(id).value.trim();
  const status = () => document.querySelector('input[name=npSt]:checked').value;
  const plain = () => $('#npDesc').value.replace(/\s+/g, ' ').trim();
  const dirty = () => { S.dirty = true; };

  /* ---------- errors ---------- */
  function setErr(key, msg) {
    const f = document.querySelector('[data-f=' + key + ']'); if (!f) return;
    f.classList.toggle('bad', !!msg); const e = f.querySelector('.np-err'); if (e) e.textContent = msg || '';
  }
  const clearErr = () => document.querySelectorAll('[data-f]').forEach(f => { f.classList.remove('bad'); });
  function alertMsg(msg) { const a = $('#npAlert'); a.textContent = msg || ''; a.hidden = !msg; if (msg) a.scrollIntoView({ block: 'center', behavior: 'smooth' }); }

  function validate(st) {
    const e = {}, full = st === 'Active', price = +val('#npPrice'), cmp = val('#npCompare'), text = plain();
    if (val('#npTitle').length < 2) e.title = 'Enter a product title.';
    if (text.length > 1000) e.desc = 'The description is too long. Keep it under 1000 characters.';
    else if (full && text.length < 10) e.desc = 'Add a short description (at least 10 characters).';
    if (full && !(price > 0)) e.price = 'Enter the selling price.';
    else if (val('#npPrice') !== '' && price < 0) e.price = 'The price cannot be negative.';
    if (cmp && +cmp <= price) e.compare = 'Must be higher than the price.';
    if (!val('#npSku')) e.sku = 'Enter a SKU.';
    if ($('#npTrack').checked) { const q = val('#npQty'); if (q === '' || !Number.isInteger(+q) || +q < 0) e.qty = 'Enter a whole number, 0 or more.'; }
    const sz = val('#npSize');
    if (sz !== '' && !(+sz >= 20 && +sz <= 60)) e.sizes = 'Enter the case size in mm, between 20 and 60 (for example 42).';
    else if (full && sz === '') e.sizes = 'Enter the case size of this watch.';
    if (full && !S.images.length) e.media = 'Add at least one photo before publishing.';
    return e;
  }

  /* ---------- media ---------- */
  function media() {
    const tiles = S.images.map((m, i) =>
      '<div class="np-t"><img src="' + m.url + '" alt="Photo ' + (i + 1) + '">' +
      '<button type="button" class="x" data-rm="' + i + '" aria-label="Remove photo ' + (i + 1) + '">' + ICO.x + '</button>' +
      (i ? '<button type="button" class="mk" data-main="' + i + '" aria-label="Make photo ' + (i + 1) + ' the main photo">' + ICO.star + '</button>' : '<span class="np-tag">Main</span>') + '</div>').join('');
    const vid = S.video ? '<div class="np-t"><video src="' + S.video.url + '" muted playsinline preload="metadata"></video><button type="button" class="x" data-rmv="1" aria-label="Remove video">' + ICO.x + '</button><span class="np-vid-n">Video</span></div>' : '';
    const addI = S.images.length < MAX_IMG ? '<button type="button" class="np-add" id="npAddImg">' + ICO.up + '<span>Add images</span><small>PNG, JPG, WEBP</small></button>' : '';
    const addV = S.video ? '' : '<button type="button" class="np-add" id="npAddVid">' + ICO.vid + '<span>Add video</span><small>MP4, MOV</small></button>';
    $('#npMedia').innerHTML = tiles + vid + addI + addV;
    preview();
  }
  function addImages(files) {
    let bad = '';
    [...files].forEach(f => {
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) bad = f.name + ' is not a PNG, JPG or WEBP image.';
      else if (f.size > IMG_MB * 1048576) bad = f.name + ' is larger than ' + IMG_MB + ' MB.';
      else if (S.images.length >= MAX_IMG) bad = 'You can add up to ' + MAX_IMG + ' photos.';
      else S.images.push({ url: URL.createObjectURL(f), name: f.name, file: f });
    });
    setErr('media', bad); dirty(); media();
  }
  function addVideo(f) {
    if (!f) return;
    if (!/^video\/(mp4|quicktime)$/.test(f.type)) return setErr('media', 'The video must be an MP4 or MOV file.');
    if (f.size > VID_MB * 1048576) return setErr('media', 'The video is larger than ' + VID_MB + ' MB.');
    setErr('media', ''); S.video = { url: URL.createObjectURL(f), name: f.name, file: f }; dirty(); media();
  }
  /* small picture for the demo list (the real backend stores the uploaded files) */
  const thumb = url => new Promise(res => {
    const im = new Image();
    im.onload = () => { const k = Math.min(1, 480 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .8)); };
    im.onerror = () => res(''); im.src = url;
  });

  /* DEMO ONLY: while the admin runs on sample data there is no server to store the uploaded photos and video, so they are kept in this
     browser (IndexedDB) and the shop page reads them from there. The real backend stores the files on the server instead. */
  const keepMedia = id => new Promise(res => {
    try {
      const rq = indexedDB.open('velantis_demo_media', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('media', { keyPath: 'id' });
      rq.onerror = () => res();
      rq.onsuccess = () => {
        const db = rq.result, tx = db.transaction('media', 'readwrite');
        tx.objectStore('media').put({ id, images: S.images.map(m => m.file).filter(Boolean), video: (S.video && S.video.file) || null });
        tx.oncomplete = tx.onerror = tx.onabort = () => { db.close(); res(); };
      };
    } catch (e) { res(); }
  });

  /* ---------- tags ---------- */
  function tags() {
    const box = $('#npTagBox'), inp = $('#npTagIn');
    box.querySelectorAll('.np-chip').forEach(c => c.remove());
    S.tags.forEach((t, i) => { const c = document.createElement('span'); c.className = 'np-chip'; c.innerHTML = esc(t) + '<button type="button" data-t="' + i + '" aria-label="Remove tag ' + esc(t) + '">' + ICO.x + '</button>'; box.insertBefore(c, inp); });
  }
  function addTag(raw) {
    const t = raw.trim().toLowerCase().replace(/,+$/, '').slice(0, 30);
    if (t && S.tags.length < 10 && !S.tags.includes(t)) { S.tags.push(t); dirty(); tags(); }
    $('#npTagIn').value = '';
  }

  /* ---------- live preview, discount hint, search listing ---------- */
  function preview() {
    const title = val('#npTitle'), price = +val('#npPrice') || 0, cmp = +val('#npCompare') || 0, handle = val('#npHandle') || slug(title), text = plain(), st = status();
    $('#npPvName').textContent = title || 'Product title';
    $('#npPvDesc').textContent = $('#npStrap').value + ' strap | ' + $('#npColour').value;
    $('#npPvPrice').textContent = money(price);
    $('#npPvCmp').textContent = cmp > price ? money(cmp) : '';
    $('#npPvImg').innerHTML = S.images[0] ? '<img src="' + S.images[0].url + '" alt="">' : ICO.img;
    const qty = +val('#npQty') || 0, low = +val('#npLow') || 0, track = $('#npTrack').checked;
    const sd = !track ? '' : qty === 0 ? 'out' : qty <= low ? 'low' : '';
    $('#npPvMeta').innerHTML = '<span class="pill ' + ('p-' + st.toLowerCase()) + '">' + st + '</span>' + ($('#npPvCmp').textContent ? '<span class="np-bdg" style="background:#dff3e5;color:#176a35">' + Math.round((cmp - price) / cmp * 100) + '% off</span>' : '') +
      (S.badge ? '<span class="np-bdg">' + esc(S.badge) + '</span>' : '') + (track ? '<span class="p-stock"><i class="sd ' + sd + '"></i>' + qty + ' in stock</span>' : '');
    $('#npDisc').innerHTML = cmp > price && price > 0 ? 'Customers will see <b>' + Math.round((cmp - price) / cmp * 100) + '% off</b> (they save ' + money(cmp - price) + ').' : 'Add a higher compare-at price to show a discount.';
    if (!S.seoTEdited) $('#npSeoTitle').value = title ? title + ' | VELANTIS' : '';
    if (!S.seoDEdited) $('#npSeoDesc').value = text.slice(0, 160);
    $('#npSeoT').textContent = val('#npSeoTitle') || 'Product title | VELANTIS';
    $('#npSeoU').textContent = 'velantis.com › products › ' + (handle || 'handle');
    $('#npSeoD').textContent = val('#npSeoDesc') || 'The meta description appears here. It defaults to the start of your product description.';
  }

  /* ---------- save ---------- */
  function collect(st) {
    const n = id => val(id) === '' ? null : +val(id), phys = $('#npPhys').checked, title = val('#npTitle');
    return {
      title, handle: val('#npHandle') || slug(title), description: $('#npDesc').value.trim(), features: $('#npFeat').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 8), sizes: val('#npSize') === '' ? [] : [+val('#npSize') + 'mm'], style: $('#npStyle').value, type: $('#npType').value, vendor: val('#npVendor'),
      status: st, price: n('#npPrice'), comparePrice: n('#npCompare'), sku: val('#npSku'),
      trackQuantity: $('#npTrack').checked, stock: $('#npTrack').checked ? n('#npQty') : 0, lowStockThreshold: n('#npLow'), continueSelling: $('#npOversell').checked,
      tags: S.tags.slice(), badge: S.badge, physical: phys,
      weight: phys ? n('#npW') : null, dimensions: phys ? { length: n('#npL'), width: n('#npWd'), height: n('#npH') } : null,
      details: { gender: $('#npGender').value, strap: $('#npStrap').value, colour: $('#npColour').value },
      seo: { title: val('#npSeoTitle'), description: val('#npSeoDesc') },
      photoCount: S.images.length, hasVideo: !!S.video
    };
  }
  function busy(on, st) {
    S.busy = on; const d = $('#npDraft'), p = $('#npPublish');
    d.disabled = p.disabled = on;
    if (EDIT) { d.textContent = 'Cancel'; p.textContent = on ? 'Saving…' : 'Save changes'; return; }
    d.textContent = on && st === 'Draft' ? 'Saving…' : 'Save as draft';
    p.textContent = on && st === 'Active' ? 'Publishing…' : 'Publish product';
  }
  async function save(st) {
    if (S.busy) return;
    document.querySelector('input[name=npSt][value=' + st + ']').checked = true; preview();
    alertMsg(''); clearErr();
    const errs = validate(st), keys = Object.keys(errs);
    keys.forEach(k => setErr(k, errs[k]));
    if (keys.length) {
      alertMsg(keys.length === 1 ? 'One thing needs fixing before you can save.' : keys.length + ' things need fixing before you can save.');
      const f = document.querySelector('[data-f=' + keys[0] + ']'); f.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const c = f.querySelector('input,textarea,button'); c && c.focus({ preventScroll: true });
      return;
    }
    busy(true, st);
    try {
      const body = collect(st), first = S.images[0];
      body.image = first ? (first.file ? await thumb(first.url) : first.url) : '';   /* a photo that is already saved keeps its address */
      let name, sku;
      if (EDIT) {
        body.existingImages = S.images.filter(m => !m.file).map(m => m.url);          /* saved photos that are kept (new ones are the files added on this page) */
        body.existingVideo = S.video && !S.video.file ? S.video.url : '';
        await A.updateProduct(EDIT_ID, body); name = body.title; sku = body.sku;
      } else {
        const p = await A.createProduct(body);
        if (A.mode === 'demo') await keepMedia(p.id);
        name = p.name; sku = p.sku;
      }
      S.dirty = false;
      try { sessionStorage.setItem(FLASH, name + (EDIT ? ' was updated' : st === 'Active' ? ' was published' : ' was saved as a draft')); } catch (e) { }
      location.href = LIST + (/^VL-/i.test(sku) ? '#' + encodeURIComponent(sku) : '');
    } catch (e) {
      console.error('Save failed:', e); /* shows the real reason in the browser console (F12) */
      busy(false);
      if (/404/.test(e.message)) alertMsg('This product could not be found. It may have been deleted.');
      else if (/503/.test(e.message)) alertMsg('Publishing is switched off until the backend is connected. Nothing was saved.');
      else if (/409/.test(e.message)) { setErr('sku', 'Another product already uses this SKU.'); alertMsg('Use a different SKU.'); $('#npSku').focus(); }
      else if (/422/.test(e.message)) alertMsg('The product could not be saved. Check the details and try again.');
      else alertMsg('The product could not be saved. Check your connection and try again.');
    }
  }

  /* ---------- edit mode: fill the form from the saved product ---------- */
  const setSel = (id, v) => { const el = $(id); if (!v) return; if (![...el.options].some(o => o.value === v)) el.add(new Option(v, v)); el.value = v; };
  const setNum = (id, v) => { $(id).value = v == null ? '' : v; };
  async function loadEdit() {
    let P;
    try { P = await A.getProduct(EDIT_ID); } catch (e) {
      alertMsg(/\b404\b/.test(String(e && e.message)) ? 'This product could not be found. It may have been deleted.' : 'The product could not be loaded. Check your connection and try again.');
      $('#npPublish').disabled = true; $('#npDraft').textContent = 'Back to products'; $('#npDraft').addEventListener('click', () => { location.href = LIST; });
      return false;
    }
    document.title = 'Edit product | Velantis Admin';
    document.querySelector('.np-head h1').textContent = 'Edit product';
    document.querySelector('.np-head .ov-sub').textContent = 'Update the details of ' + (P.title || 'this watch') + '.';
    $('#npDraft').textContent = 'Cancel'; $('#npPublish').textContent = 'Save changes';

    $('#npTitle').value = P.title || ''; $('#npHandle').value = P.handle || slug(P.title || ''); S.handleEdited = true;   /* the web address stays the same when the title changes */
    $('#npDesc').value = P.description || ''; $('#npCnt').textContent = plain().length;
    $('#npFeat').value = (P.features || []).join('\n');
    setSel('#npStyle', P.style); setSel('#npType', P.type); $('#npVendor').value = P.vendor || '';
    setNum('#npPrice', P.price); setNum('#npCompare', P.comparePrice);
    $('#npSku').value = P.sku || '';
    $('#npTrack').checked = P.trackQuantity !== false; $('#npQty').disabled = !$('#npTrack').checked; setNum('#npQty', P.stock);
    setNum('#npLow', P.lowStockThreshold == null ? 5 : P.lowStockThreshold); $('#npOversell').checked = !!P.continueSelling;
    $('#npPhys').checked = P.physical !== false; $('#npShip').hidden = !$('#npPhys').checked;
    const dm = P.dimensions || {}; setNum('#npW', P.weight); setNum('#npL', dm.length); setNum('#npWd', dm.width); setNum('#npH', dm.height);
    const dt = P.details || {}; setSel('#npGender', dt.gender); setSel('#npStrap', dt.strap); setSel('#npColour', dt.colour);
    const mm = parseFloat((P.sizes || [])[0]); setNum('#npSize', mm > 0 ? mm : '');   /* one case size per watch */
    S.tags = (P.tags || []).slice(); tags();
    S.badge = P.badge || ''; document.querySelectorAll('#npBadge .p-chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.v === S.badge));
    const sx = P.seo || {};
    if (sx.title) { $('#npSeoTitle').value = sx.title; S.seoTEdited = true; }
    if (sx.description) { $('#npSeoDesc').value = sx.description; S.seoDEdited = true; }

    const st = P.status || 'Draft';
    if (st === 'Archived') {   /* the page only offers Draft / Active, so an archived product gets its own option and keeps its status */
      const l = document.createElement('label');
      l.innerHTML = '<input type="radio" name="npSt" value="Archived"><span>Archived<small>Hidden from the shop and kept for your records.</small></span>';
      document.querySelector('.np-rad').appendChild(l);
    }
    const r = document.querySelector('input[name=npSt][value=' + st + ']'); if (r) r.checked = true;

    S.images = (P.images || []).map(u => ({ url: u, name: '' }));
    S.video = P.video ? { url: P.video, name: '' } : null;
    media();
    S.dirty = false;
    return true;
  }

  /* ---------- start ---------- */
  async function init() {
    await window.Admin.mount({ page: 'products' });
    const fill = list => { const cur = $('#npStyle').value; $('#npStyle').innerHTML = list.map(s => '<option>' + esc(s) + '</option>').join(''); if (list.includes(cur)) $('#npStyle').value = cur; };
    fill(['Classic', 'Elegant', 'Sport', 'Bold']); tags(); media();

    /* real style list + next SKU from the catalogue */
    try {
      const [sum, list] = await Promise.all([A.getProductsSummary(), A.getProducts({ pageSize: 500 })]);
      if (sum.collections && sum.collections.length) fill(sum.collections.map(c => c.name));
      const top = Math.max(1000, ...list.items.map(p => { const m = /^VL-(\d+)$/i.exec(p.sku); return m ? +m[1] : 0; }));
      if (!EDIT && !val('#npSku')) $('#npSku').value = 'VL-' + (top + 1);
    } catch (e) { if (!EDIT && !val('#npSku')) $('#npSku').value = 'VL-'; }
    /* Gender / Strap type / Colour choices come from the "Product organisation" card on the Products page (before loadEdit, so a saved value that is no longer offered is still kept) */
    try {
      const ids = { gender: '#npGender', strap: '#npStrap', colour: '#npColour' };
      (await A.getProductOptions()).forEach(o => {
        const el = ids[o.id] && $(ids[o.id]); if (!el || !o.values || !o.values.length) return;
        const cur = el.value; el.innerHTML = o.values.map(v => '<option>' + esc(v) + '</option>').join(''); if (o.values.includes(cur)) el.value = cur;
      });
    } catch (e) { /* the built-in choices stay */ }
    if (EDIT && !await loadEdit()) return;
    preview();

    /* typing */
    $('#npTitle').addEventListener('input', () => { if (!S.handleEdited) $('#npHandle').value = slug($('#npTitle').value); setErr('title', ''); });
    $('#npHandle').addEventListener('input', e => { S.handleEdited = true; e.target.value = slug(e.target.value.replace(/\s+/g, '-')); });
    $('#npSeoTitle').addEventListener('input', () => { S.seoTEdited = true; });
    $('#npSeoDesc').addEventListener('input', () => { S.seoDEdited = true; });
    $('#npDesc').addEventListener('input', () => { const n = plain().length, w = $('#npCntW'); $('#npCnt').textContent = n; w.classList.toggle('over', n > 1000); setErr('desc', ''); });
    $('#npForm').addEventListener('input', e => { dirty(); const f = e.target.closest('[data-f]'); if (f) f.classList.remove('bad'); preview(); });
    $('#npForm').addEventListener('change', () => preview());

    /* switches */
    $('#npTrack').addEventListener('change', e => { $('#npQty').disabled = !e.target.checked; if (!e.target.checked) setErr('qty', ''); preview(); });
    $('#npPhys').addEventListener('change', e => { $('#npShip').hidden = !e.target.checked; });
    document.querySelectorAll('input[name=npSt]').forEach(r => r.addEventListener('change', preview));
    $('#npBadge').addEventListener('click', e => { const b = e.target.closest('.p-chip'); if (!b) return; S.badge = b.dataset.v; document.querySelectorAll('#npBadge .p-chip').forEach(c => c.setAttribute('aria-pressed', c === b)); dirty(); preview(); });


    /* tags */
    $('#npTagBox').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { S.tags.splice(+b.dataset.t, 1); dirty(); tags(); } $('#npTagIn').focus(); });
    $('#npTagIn').addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(e.target.value); }
      else if (e.key === 'Backspace' && !e.target.value && S.tags.length) { S.tags.pop(); dirty(); tags(); }
    });
    $('#npTagIn').addEventListener('change', e => addTag(e.target.value));
    $('#npTagIn').addEventListener('blur', e => addTag(e.target.value));

    /* media: buttons, drag and drop */
    const zone = $('#npMedia');
    zone.addEventListener('click', e => {
      if (e.target.closest('#npAddImg')) return $('#npImgIn').click();
      if (e.target.closest('#npAddVid')) return $('#npVidIn').click();
      const rm = e.target.closest('[data-rm]'), mk = e.target.closest('[data-main]');
      if (e.target.closest('[data-rmv]')) { S.video = null; dirty(); media(); }
      else if (rm) { S.images.splice(+rm.dataset.rm, 1); dirty(); media(); }
      else if (mk) { S.images.unshift(S.images.splice(+mk.dataset.main, 1)[0]); dirty(); media(); }
    });
    $('#npImgIn').addEventListener('change', e => { addImages(e.target.files); e.target.value = ''; });
    $('#npVidIn').addEventListener('change', e => { addVideo(e.target.files[0]); e.target.value = ''; });
    ['dragenter', 'dragover'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.remove('drag'); }));
    zone.addEventListener('drop', e => { const fs = [...e.dataTransfer.files], v = fs.find(f => f.type.startsWith('video/')); addImages(fs.filter(f => f.type.startsWith('image/'))); if (v && !S.video) addVideo(v); });

    /* buttons */
    $('#npForm').addEventListener('submit', e => { e.preventDefault(); save(EDIT ? status() : 'Active'); });
    $('#npDraft').addEventListener('click', () => { if (EDIT) location.href = LIST; else save('Draft'); });   /* in edit mode this button is "Cancel" */
    $('#npTitle').focus({ preventScroll: true });
    addEventListener('beforeunload', e => { if (S.dirty && !S.busy) { e.preventDefault(); e.returnValue = ''; } });
  }
  init();
})();