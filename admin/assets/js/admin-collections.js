/* =====================================================================
   admin-collections.js  —  logic for admin-collections.html (the Collections page)
   Opened from the Products page ("View all" and "Manage collection").
   A collection is a product Style (Classic, Elegant ...). Gets everything from AdminAPI (admin-api.js):
     AdminAPI.getCollections()            -> the cards
     AdminAPI.getCollection(id)           -> one collection with its watches (for the Manage pop-up)
     AdminAPI.createCollection({ name })  -> Add collection
     AdminAPI.updateCollection(id, { name }) -> rename (also renames the Style of its watches)
     AdminAPI.deleteCollection(id)        -> delete (only an EMPTY collection, and never the last one)
   admin-collections.html?manage=<id> opens the Manage pop-up of that collection straight away.
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, toast } = window.Admin, A = window.AdminAPI;
  const LAYERS = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></svg>';
  const ARROW = '<svg class="ic sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
  let list = [], cur = null, detail = null, busy = false, confirming = false, listToken = 0;

  const clean = el => el.value.replace(/\s+/g, ' ').trim();
  /* same rules as the backend: 2 to 30 characters, letters / numbers / spaces / - & ' only, and not the name of another collection */
  const problem = (name, except) => name.length < 2 ? 'Enter a collection name (at least 2 characters).'
    : !/^[\p{L}\p{N} '&-]+$/u.test(name) ? 'Use only letters, numbers, spaces, - & and apostrophes.'
    : list.some(c => c.name !== except && c.name.toLowerCase() === name.toLowerCase()) ? 'A collection called ' + name + ' already exists.' : '';
  const say = (el, t, err) => { el.className = 'os-msg' + (err ? ' err' : ''); el.textContent = t || ''; };
  const word = n => n + (n === 1 ? ' product' : ' products');

  /* ---------- the cards ---------- */
  function draw() {
    const total = list.reduce((s, c) => s + c.count, 0);
    $('#clSum').textContent = list.length ? list.length + (list.length === 1 ? ' collection' : ' collections') + ' · ' + word(total) : '';
    $('#clGrid').innerHTML = list.length ? list.map(c =>
      '<article class="col-card"><a class="col-top" href="admin-products.html?style=' + encodeURIComponent(c.name) + '" aria-label="Show ' + esc(c.name) + ' watches in the products list"><span class="col-imgs">' +
      (c.images.length ? c.images.map(s => '<img src="' + esc(s) + '" alt="" width="46" height="46" loading="lazy" onerror="this.style.visibility=\'hidden\'">').join('') : '<span class="col-empty">' + LAYERS + '</span>') +
      '</span><span class="col-t"><b>' + esc(c.name) + '</b><small>' + word(c.count) + '</small></span></a>' +
      '<button type="button" class="col-btn" data-m="' + esc(c.id) + '">Manage collection ' + ARROW + '</button></article>').join('') :
      '<p class="cl-empty">No collections yet. Add your first one with the button above.</p>';
  }
  async function load() {
    const t = ++listToken; document.body.classList.add('loading');
    try {
      const d = await A.getCollections();
      if (t !== listToken) return;
      list = d.items; $('#clError').hidden = true; draw();
    } catch (e) { if (t === listToken) $('#clError').hidden = false; }
    if (t === listToken) document.body.classList.remove('loading');
  }

  /* ---------- Add collection ---------- */
  function addDialog() {
    const dlg = $('#colDlg'), inp = $('#colName'), msg = $('#colMsg'), btn = $('#colSave'); let adding = false;
    const close = () => { if (!adding) dlg.close(); };
    $('#clAdd').addEventListener('click', () => { inp.value = ''; say(msg, ''); btn.disabled = false; btn.textContent = 'Add collection'; dlg.showModal(); inp.focus(); });
    $('#colX').addEventListener('click', close); $('#colCancel').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('cancel', e => { if (adding) e.preventDefault(); });
    inp.addEventListener('input', () => say(msg, ''));
    $('#colForm').addEventListener('submit', async e => {
      e.preventDefault(); if (adding) return;
      const name = clean(inp), bad = problem(name); if (bad) { say(msg, bad, true); inp.focus(); return; }
      adding = true; btn.disabled = true; btn.textContent = 'Adding…'; say(msg, '');
      try { await A.createCollection({ name }); adding = false; dlg.close(); toast(name + ' collection was added'); await load(); }
      catch (err) {
        adding = false; btn.disabled = false; btn.textContent = 'Add collection';
        const m = String(err && err.message);
        say(msg, /\b409\b/.test(m) ? 'A collection with that name already exists.' : /\b422\b/.test(m) ? 'That name is not allowed. Try a different one.' : 'The collection could not be added. Please try again.', true);
      }
    });
  }

  /* ---------- Manage collection ---------- */
  function buttons() {
    const name = clean($('#mgName')), count = detail ? detail.count : cur.count, del = $('#mgDel');
    $('#mgSave').disabled = busy || !name || name === cur.name;
    del.disabled = busy || count > 0 || list.length <= 1;
    del.textContent = confirming ? 'Yes, delete' : 'Delete collection';
    $('#mgHint').textContent = count > 0 ? 'To delete this collection, first move its watches to another collection by changing their Style.' : list.length <= 1 ? 'You need to keep at least one collection.' : '';
  }
  function watches(items) {
    $('#mgH').textContent = 'Watches in this collection (' + items.length + ')';
    $('#mgList').innerHTML = items.length ? items.map(p =>
      '<li><img src="' + esc(p.image) + '" alt="" width="40" height="40" loading="lazy" onerror="this.style.visibility=\'hidden\'"><div><b>' + esc(p.name) + '</b><small>#' + esc(p.sku) + ' · ' + esc(p.status) + '</small></div>' +
      '<a class="cl-edit" href="admin-add-product.html?id=' + encodeURIComponent(p.id) + '">Edit</a></li>').join('') :
      '<li class="cl-note">No watches yet. Choose this collection as the Style when you add or edit a watch.</li>';
  }
  async function openManage(id) {
    const c = list.find(x => x.id === id); if (!c) return;
    cur = c; detail = null; busy = false; confirming = false;
    $('#mgSub').textContent = c.name; $('#mgName').value = c.name; say($('#mgMsg'), '');
    $('#mgH').textContent = 'Watches in this collection'; $('#mgList').innerHTML = '<li class="cl-note">Loading…</li>';
    $('#mgSave').textContent = 'Save changes'; buttons();
    $('#mgDlg').showModal();
    try {
      const d = await A.getCollection(id);
      if (cur !== c) return;
      detail = d; watches(d.products || []); buttons();
    } catch (e) { if (cur === c) $('#mgList').innerHTML = '<li class="cl-note">The watches could not be loaded.</li>'; }
  }
  function manageDialog() {
    const dlg = $('#mgDlg'), msg = $('#mgMsg');
    const close = () => { if (!busy) dlg.close(); };
    $('#mgX').addEventListener('click', close); $('#mgCancel').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
    $('#mgName').addEventListener('input', () => { confirming = false; say(msg, ''); buttons(); });

    $('#mgForm').addEventListener('submit', async e => {
      e.preventDefault(); if (busy) return;
      const name = clean($('#mgName')); if (!name || name === cur.name) return;
      const bad = problem(name, cur.name); if (bad) { say(msg, bad, true); $('#mgName').focus(); return; }
      busy = true; buttons(); $('#mgSave').textContent = 'Saving…'; say(msg, '');
      try { await A.updateCollection(cur.id, { name }); busy = false; dlg.close(); toast('Collection renamed to ' + name); await load(); }
      catch (err) {
        busy = false; $('#mgSave').textContent = 'Save changes'; buttons();
        const m = String(err && err.message);
        say(msg, /\b404\b/.test(m) ? 'This collection could not be found. It may have been removed.' : /\b409\b/.test(m) ? 'A collection with that name already exists.' : /\b422\b/.test(m) ? 'That name is not allowed. Try a different one.' : 'The collection could not be renamed. Please try again.', true);
      }
    });

    /* deleting asks twice: the first click shows a warning, the second one deletes */
    $('#mgDel').addEventListener('click', async () => {
      if (busy) return;
      if (!confirming) { confirming = true; say(msg, 'Delete ' + cur.name + '? It is empty, so no watches are affected. Press Yes, delete to confirm.'); buttons(); return; }
      busy = true; buttons(); const name = cur.name;
      try { await A.deleteCollection(cur.id); busy = false; dlg.close(); toast(name + ' collection was deleted'); await load(); }
      catch (err) {
        busy = false; confirming = false; buttons();
        const m = String(err && err.message);
        say(msg, /\b409\b/.test(m) ? 'This collection still has watches (or it is your last collection), so it cannot be deleted.' : /\b404\b/.test(m) ? 'This collection could not be found. It may have been removed.' : 'The collection could not be deleted. Please try again.', true);
      }
    });
  }

  /* ---------- start ---------- */
  async function init() {
    await window.Admin.mount({ page: 'products' });
    addDialog(); manageDialog();
    $('#clGrid').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) openManage(b.dataset.m); });
    await load();
    /* ?manage=<id> (from the "Manage collection" button on the Products page) opens that collection's pop-up */
    try {
      const id = new URLSearchParams(location.search).get('manage');
      if (id) { history.replaceState(null, '', location.pathname); openManage(id); }
    } catch (e) { }
  }
  init();
})();