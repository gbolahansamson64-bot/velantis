/* =====================================================================
   admin-marketing.js  —  logic for admin-marketing.html (the Marketing page)
   Gets everything from AdminAPI (admin-api.js) and draws it. Nothing here
   knows whether the data is sample data or real.
     AdminAPI.getMarketing()               -> what is live, the quick settings, the history
     AdminAPI.publishAnnouncement(body)    -> put a message on the shop's announcement bar
     AdminAPI.saveAnnouncement(body)       -> keep it in history without publishing
     AdminAPI.stopAnnouncement()           -> take the live message down
     AdminAPI.deleteAnnouncement(id)       -> remove it from history
     AdminAPI.updateMarketingSettings(b)   -> default colour, bar position, scroll speed
   The shop's own bar is drawn by announcement.js; the preview here follows the same rules
   (same fields, same contrast rule for the text colour, same speeds).
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, toast } = window.Admin, A = window.AdminAPI;

  const MAX = 100, PAGE = 6;
  const COLOURS = [['#000000', 'Black'], ['#A0A0A0', 'Grey'], ['#FFFFFF', 'White'], ['#D4AF37', 'Gold'], ['#E02424', 'Red'], ['#2563EB', 'Blue'],
                   ['#16A34A', 'Green'], ['#9333EA', 'Purple'], ['#F97316', 'Orange'], ['#F472B6', 'Pink'], ['#38BDF8', 'Sky blue']];
  const SPEEDS = { slow: 35, normal: 55, fast: 80 };            /* pixels per second, same as announcement.js */
  const SAMPLE = 'Your announcement will appear here\u2026';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SVG = {
    horn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10v4a1 1 0 0 0 1 1H6l1.2 4.5h2.2L8.3 15H10l8.5 3.5v-13L10 9H4.5a1 1 0 0 0-1 1z"/><path d="M21 9.5v5"/></svg>',
    redo: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 0 0-15.5-6.2L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15.5 6.2L21 16"/><path d="M16 16h5v5"/></svg>',
    bin: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>'
  };

  /* ---------- small helpers ---------- */
  const hex = v => { v = String(v || '').trim().replace(/^#/, ''); if (/^[0-9a-f]{3}$/i.test(v)) v = v.replace(/./g, c => c + c); return /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toUpperCase() : ''; };
  /* light or dark text, whichever reads better on the colour (same rule as announcement.js) */
  const ink = c => {
    const n = parseInt(c.slice(1), 16), l = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    const L = .2126 * l(n >> 16 & 255) + .7152 * l(n >> 8 & 255) + .0722 * l(n & 255);
    return 1.05 / (L + .05) >= (L + .05) / .0603 ? '#ffffff' : '#1c1a17';
  };
  const linkOk = h => !h || /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(h);
  const when = t => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- state ---------- */
  let data = null, token = 0, first = true, busy = false;
  let sets = { defaultColor: '#000000', position: 'top', speed: 'normal' }, saved = Object.assign({}, sets);
  const form = { text: '', link: '', linkText: '', color: '#000000' };
  let filter = 'all', query = '', shown = PAGE, device = 'desktop', formPicker, defPicker;

  /* ---------- colour picker (used for the announcement and for the default colour) ---------- */
  function picker(host, get, set) {
    host.innerHTML =
      '<div class="mk-hex"><button type="button" class="mk-dot" aria-label="Choose a custom colour"></button>' +
      '<input type="text" class="mk-hexin" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Colour code, for example #000000">' +
      '<input type="color" class="mk-native" tabindex="-1" aria-hidden="true"></div>' +
      '<div class="mk-sw" role="radiogroup" aria-label="Ready-made colours">' +
      COLOURS.map(c => '<button type="button" role="radio" class="mk-s" data-c="' + c[0] + '" aria-label="' + c[1] + '" title="' + c[1] + '" style="--c:' + c[0] + '"></button>').join('') + '</div>';
    const box = host.querySelector('.mk-hex'), dot = host.querySelector('.mk-dot'), inp = host.querySelector('.mk-hexin'), nat = host.querySelector('.mk-native'), sw = [...host.querySelectorAll('.mk-s')];
    const paint = c => { dot.style.background = c; nat.value = c.toLowerCase(); sw.forEach(b => b.setAttribute('aria-checked', String(b.dataset.c === c))); };
    const sync = () => { const c = get(); paint(c); inp.value = c; box.classList.remove('bad'); };
    const pick = c => { set(c); sync(); };
    sw.forEach(b => b.addEventListener('click', () => pick(b.dataset.c)));
    inp.addEventListener('input', () => { const c = hex(inp.value); box.classList.toggle('bad', !c); if (c) { set(c); paint(c); } });
    inp.addEventListener('blur', sync);
    dot.addEventListener('click', () => { try { nat.showPicker ? nat.showPicker() : nat.click(); } catch (e) { nat.click(); } });
    nat.addEventListener('input', () => pick(nat.value.toUpperCase()));
    sync();
    return { sync };
  }

  /* ---------- the bar (preview) ---------- */
  function drawBar(bar, d) {
    bar.style.background = d.bg; bar.style.color = ink(d.bg);
    bar.className = 'mk-bar' + (d.sample ? ' sample' : '') + (reduced ? ' still' : '');
    bar.innerHTML = '<span class="mk-ic">' + SVG.horn + '</span><div class="mk-m"></div><span class="mk-x">\u00d7</span>';
    const m = bar.querySelector('.mk-m'), track = document.createElement('div'), g = document.createElement('span');
    track.className = 'mk-tr'; g.className = 'mk-g'; track.appendChild(g); m.appendChild(track);
    const item = () => {
      const i = document.createElement('span'); i.className = 'mk-i'; i.appendChild(document.createTextNode(d.text));
      if (d.link) { const a = document.createElement('span'); a.className = 'mk-a'; a.textContent = d.linkText || 'Learn more'; i.appendChild(a); }
      return i;
    };
    g.appendChild(item());
    if (!reduced) {
      let n = 1; const w = m.clientWidth || 300;
      while (g.offsetWidth < w && n < 40) { g.appendChild(item()); n++; }
      track.appendChild(g.cloneNode(true));
      track.style.animationDuration = Math.max(8, g.offsetWidth / (SPEEDS[d.speed] || 55)) + 's';
    }
  }
  function preview() {
    const text = form.text.trim(), link = form.link.trim();
    $('#mkFrame').dataset.pos = sets.position;
    drawBar($('#mkBar'), { text: text || SAMPLE, sample: !text, link: link && linkOk(link) ? link : '', linkText: form.linkText.trim(), bg: form.color, speed: sets.speed });
    $('#mkPrevNote').textContent = 'This is how the bar will look at the ' + sets.position + ' of your store.';
  }

  /* ---------- A. live banner ---------- */
  function drawLive() {
    const L = data.live, el = $('#mkLive');
    if (!L) {
      el.className = 'mk-live off';
      el.innerHTML = '<span class="mk-pulse"></span><div class="mk-live-t"><b>No announcement is live</b><small>The announcement bar is hidden on your store.</small></div>';
      return;
    }
    el.className = 'mk-live on';
    el.innerHTML = '<span class="mk-pulse"></span><div class="mk-live-t"><b>Live on your store</b><small>\u201c' + esc(L.text) + '\u201d \u00b7 since ' + esc(when(L.publishedAt)) + '</small></div>' +
      '<span class="mk-live-c" style="background:' + esc(L.color) + '" title="' + esc(L.color) + '"></span><button type="button" class="os-btn" id="mkStop">Take down</button>';
    $('#mkStop').addEventListener('click', stop);
  }

  /* ---------- C. history ---------- */
  function isLive(it) { return !!(data.live && data.live.id === it.id); }
  function drawHistory() {
    const all = data.history, n = s => all.filter(x => x.status === s).length;
    $('#mkN-all').textContent = all.length; $('#mkN-pub').textContent = n('Published'); $('#mkN-sav').textContent = n('Saved');
    document.querySelectorAll('.mk-tabs [data-f]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === filter)));
    const q = query.trim().toLowerCase();
    const list = all.filter(x => (filter === 'all' || x.status === filter) && (!q || (x.text + ' ' + x.link + ' ' + x.linkText).toLowerCase().includes(q)));
    $('#mkList').innerHTML = list.length ? list.slice(0, shown).map(x => {
      const live = isLive(x), st = live ? 'live' : x.status.toLowerCase();
      return '<li class="mk-h" data-id="' + esc(x.id) + '"><span class="mk-h-dot" style="background:' + esc(x.color) + '"></span>' +
        '<div class="mk-h-t"><b title="' + esc(x.text) + '">' + esc(x.text) + '</b>' + (x.link ? '<small>' + esc(x.link) + (x.linkText ? ' \u00b7 \u201c' + esc(x.linkText) + '\u201d' : '') + '</small>' : '') + '</div>' +
        '<span class="mk-h-c"><i style="background:' + esc(x.color) + '"></i>' + esc(x.color) + '</span>' +
        '<div class="mk-h-m"><span>' + esc(when(x.date)) + '</span><span class="mk-st ' + st + '">' + (live ? 'Live now' : esc(x.status)) + '</span></div>' +
        '<div class="mk-h-a"><button type="button" class="mk-ua" data-use="' + esc(x.id) + '" aria-label="Use again: ' + esc(x.text) + '">' + SVG.redo + '<span>Use again</span></button>' +
        '<button type="button" class="mk-del" data-del="' + esc(x.id) + '" aria-label="Delete: ' + esc(x.text) + '">' + SVG.bin + '</button></div></li>';
    }).join('') : '<li class="mk-empty">' + (all.length ? 'No announcements match your search.' : 'Nothing here yet. Publish or save an announcement and it will show up here.') + '</li>';
    const more = $('#mkMore'); more.hidden = list.length <= shown; more.textContent = 'Show more (' + (list.length - shown) + ')';
  }

  /* ---------- quick settings ---------- */
  const dirty = () => sets.defaultColor !== saved.defaultColor || sets.position !== saved.position || sets.speed !== saved.speed;
  function drawSettings() {
    document.querySelectorAll('input[name=mkPos]').forEach(r => { r.checked = r.value === sets.position; });
    document.querySelectorAll('input[name=mkSpd]').forEach(r => { r.checked = r.value === sets.speed; });
    defPicker.sync(); $('#mkSetSave').disabled = !dirty() || busy;
  }

  /* ---------- the editor ---------- */
  function showMsg(t) { const m = $('#mkMsg'); m.textContent = t || ''; m.hidden = !t; }
  function counter() { const n = form.text.length; $('#mkCount').textContent = n; $('#mkCountW').classList.toggle('warn', n >= MAX - 10); }
  function collect() {
    const b = { text: form.text.trim(), link: form.link.trim(), linkText: form.linkText.trim(), color: hex(form.color) };
    let err = '', f = null;
    if (!b.text) { err = 'Write the message you want to show first.'; f = '#mkText'; }
    else if (b.text.length > MAX) { err = 'The message can be up to ' + MAX + ' characters.'; f = '#mkText'; }
    else if (!linkOk(b.link)) { err = 'The link should start with /, https://, #, mailto: or tel: (for example /shop.html).'; f = '#mkLink'; }
    else if (!b.link && b.linkText) { err = 'Add a link for the link text, or clear the link text.'; f = '#mkLink'; }
    else if (!b.color) { err = 'Pick a colour, or type a code like #000000.'; f = '#mkText'; }
    showMsg(err);
    if (err) { $(f).focus(); return null; }
    if (!b.link) b.linkText = '';
    return b;
  }
  function setBusy(on) { busy = on; ['#mkPublish', '#mkSave'].forEach(s => { $(s).disabled = on; }); $('#mkSetSave').disabled = on || !dirty(); }
  async function submit(kind) {
    if (busy) return;
    const b = collect(); if (!b) return;
    setBusy(true); showMsg('');
    try {
      await (kind === 'publish' ? A.publishAnnouncement(b) : A.saveAnnouncement(b));
      toast(kind === 'publish' ? 'Published \u2014 your announcement is live on the store' : 'Saved to history');
      shown = PAGE; await load();
    } catch (e) {
      showMsg(/\b422\b/.test(String(e && e.message)) ? 'Please check the message, link and colour, then try again.' : 'That could not be done right now. Please try again.');
    }
    setBusy(false);
  }
  async function stop() {
    if (busy) return; setBusy(true);
    try { await A.stopAnnouncement(); toast('Announcement taken down'); await load(); }
    catch (e) { toast('Could not take it down. Please try again.'); }
    setBusy(false);
  }
  function fill(o) {
    form.text = o.text || ''; form.link = o.link || ''; form.linkText = o.linkText || ''; form.color = hex(o.color) || sets.defaultColor;
    $('#mkText').value = form.text; $('#mkLink').value = form.link; $('#mkLinkText').value = form.linkText;
    counter(); formPicker.sync(); showMsg(''); preview();
  }
  function useAgain(id) {
    const it = data.history.find(x => x.id === id); if (!it) return;
    fill(it);
    $('#mkCreate').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    $('#mkText').focus({ preventScroll: true });
    toast('Loaded into the editor \u2014 press Publish to put it live');
  }

  /* ---------- delete (always asks first) ---------- */
  let delBusy = false;
  function confirmDelete(id) {
    const it = data.history.find(x => x.id === id); if (!it) return;
    const dlg = $('#mkDel');
    $('#mkDelP').textContent = it.text;
    $('#mkDelW').textContent = isLive(it) ? 'This announcement is live on your store right now. Deleting it also takes it down, and it cannot be undone.' : 'This removes the announcement from your history and cannot be undone.';
    $('#mkDelM').textContent = '';
    const yes = $('#mkDelYes'); yes.disabled = false; yes.textContent = 'Delete';
    dlg.dataset.id = id; delBusy = false; dlg.showModal(); $('#mkDelNo').focus();
  }
  async function doDelete() {
    if (delBusy) return;
    const dlg = $('#mkDel'), id = dlg.dataset.id, yes = $('#mkDelYes');
    delBusy = true; yes.disabled = true; yes.textContent = 'Deleting\u2026'; $('#mkDelM').textContent = '';
    try {
      await A.deleteAnnouncement(id);
      delBusy = false; dlg.close(); toast('Announcement deleted'); await load();
    } catch (e) {
      delBusy = false; yes.disabled = false; yes.textContent = 'Delete';
      const gone = /\b404\b/.test(String(e && e.message));
      $('#mkDelM').textContent = gone ? 'This announcement could not be found. It may already have been removed.' : 'It could not be deleted. Please try again.';
      if (gone) load();
    }
  }
  function delDialog() {
    const dlg = $('#mkDel'), close = () => { if (!delBusy) dlg.close(); };
    $('#mkDelX').addEventListener('click', close); $('#mkDelNo').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('cancel', e => { if (delBusy) e.preventDefault(); });
    $('#mkDelYes').addEventListener('click', doDelete);
  }

  /* ---------- loading ---------- */
  async function load() {
    const t = ++token; document.body.classList.add('loading');
    try {
      const d = await A.getMarketing();
      if (t !== token) return;
      data = d; $('#mkError').hidden = true;
      const wasDirty = !first && dirty();
      saved = Object.assign({}, d.settings);
      if (!wasDirty) sets = Object.assign({}, saved);
      if (first) { form.color = sets.defaultColor; formPicker.sync(); first = false; }
      drawLive(); drawHistory(); drawSettings(); preview();
    } catch (e) { if (t === token) $('#mkError').hidden = false; }
    if (t === token) document.body.classList.remove('loading');
  }

  async function saveSettings() {
    if (busy || !dirty()) return;
    const body = Object.assign({}, sets), untouched = !form.text && !form.link && !form.linkText;
    setBusy(true);
    try {
      saved = Object.assign({}, await A.updateMarketingSettings(body)); sets = Object.assign({}, saved);
      if (untouched) { form.color = saved.defaultColor; formPicker.sync(); }
      toast('Settings saved'); await load();
    } catch (e) { toast('Settings could not be saved. Please try again.'); }
    setBusy(false); drawSettings();
  }

  /* ---------- wiring ---------- */
  function wire() {
    $('#mkText').addEventListener('input', e => { form.text = e.target.value; counter(); showMsg(''); preview(); });
    $('#mkLink').addEventListener('input', e => { form.link = e.target.value; showMsg(''); preview(); });
    $('#mkLinkText').addEventListener('input', e => { form.linkText = e.target.value; showMsg(''); preview(); });
    $('#mkPublish').addEventListener('click', () => submit('publish'));
    $('#mkSave').addEventListener('click', () => submit('save'));
    $('#mkClear').addEventListener('click', () => { fill({ color: sets.defaultColor }); $('#mkText').focus(); });

    document.querySelectorAll('.mk-seg [data-dev]').forEach(b => b.addEventListener('click', () => {
      device = b.dataset.dev; document.querySelector('.mk-prev').dataset.dev = device;
      document.querySelectorAll('.mk-seg [data-dev]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      setTimeout(preview, 280);                                    /* wait for the frame to finish resizing, then measure again */
    }));
    let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(preview, 200); });

    $('#mkSearch').addEventListener('input', e => { query = e.target.value; shown = PAGE; drawHistory(); });
    document.querySelectorAll('.mk-tabs [data-f]').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; shown = PAGE; drawHistory(); }));
    $('#mkMore').addEventListener('click', () => { shown += PAGE; drawHistory(); });
    $('#mkList').addEventListener('click', e => {
      const u = e.target.closest('[data-use]'), d = e.target.closest('[data-del]');
      if (u) useAgain(u.dataset.use); else if (d) confirmDelete(d.dataset.del);
    });

    document.querySelectorAll('input[name=mkPos]').forEach(r => r.addEventListener('change', () => { if (r.checked) { sets.position = r.value; $('#mkSetSave').disabled = !dirty() || busy; preview(); } }));
    document.querySelectorAll('input[name=mkSpd]').forEach(r => r.addEventListener('change', () => { if (r.checked) { sets.speed = r.value; $('#mkSetSave').disabled = !dirty() || busy; preview(); } }));
    $('#mkSetSave').addEventListener('click', saveSettings);
    delDialog();
  }

  /* ---------- start ---------- */
  async function init() {
    await window.Admin.mount({ page: 'marketing' });
    formPicker = picker($('#mkPicker'), () => form.color, c => { form.color = c; showMsg(''); preview(); });
    defPicker = picker($('#mkDefPicker'), () => sets.defaultColor, c => { sets.defaultColor = c; $('#mkSetSave').disabled = !dirty() || busy; });
    wire(); counter(); preview();
    load();
  }
  init();
})();