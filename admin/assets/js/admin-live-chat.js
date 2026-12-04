/* =====================================================================
   admin-live-chat.js  —  logic for admin-live-chat.html
   Gets everything from AdminAPI (admin-api.js) and draws it. Nothing here
   knows whether the data is sample data or real.
     AdminAPI.getChats({ filter, q, pageSize })  -> conversation list + the 4 number cards
     AdminAPI.getChat(id)                         -> one conversation with its messages
     AdminAPI.sendChatMessage(id, text)           -> send a reply
     AdminAPI.markChatRead(id)                    -> clears the unread count when a chat is opened
     AdminAPI.setChatStatus(id, 'open'|'resolved')-> "Mark as Resolved" / "Reopen chat"
     AdminAPI.deleteChat(id)                      -> "Delete Chat" (after the confirm popup)
   The page asks again every 5 seconds (list + the open conversation), so new messages appear on their own.
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, icon, toast } = window.Admin, A = window.AdminAPI;
  const REFRESH = 5000, PAGE = 30;
  const FILTERS = [
    { id: 'all',       label: 'All' },
    { id: 'unread',    label: 'Unread' },
    { id: 'open',      label: 'Open' },
    { id: 'resolved',  label: 'Resolved' },
    { id: 'customers', label: 'Customers' },
    { id: 'guests',    label: 'Guests' }
  ];
  const EMOJI = ['\u{1F600}', '\u{1F60A}', '\u{1F60D}', '\u{1F44D}', '\u{1F64F}', '\u{1F44F}', '\u{1F389}', '\u2764\uFE0F', '\u{1F609}', '\u{1F64C}', '\u2705', '\u231A', '\u{1F6CD}\uFE0F', '\u{1F69A}', '\u{1F4AC}', '\u{1F605}', '\u{1F91D}', '\u2728'];
  const svg = d => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + d + '</svg>';
  const I_GUEST = svg('<circle cx="12" cy="8" r="4" fill="currentColor" stroke="none"/><path d="M4 21a8 8 0 0 1 16 0z" fill="currentColor" stroke="none"/>');
  const I_CLOCK = svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>');
  const I_TICKS = svg('<path d="m1.5 12.5 4 4L14 8"/><path d="m10 15.5 1 1L21 7"/>');
  const I_VERIFIED = '<svg class="lc-ok" viewBox="0 0 24 24" role="img" aria-label="Verified customer"><title>Verified customer</title><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="m7.8 12.4 2.8 2.8 5.6-5.8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  let list = [], counts = {}, stats = null, total = 0, filter = 'all', query = '', limit = PAGE;
  let selId = null, conv = null, me = { initial: 'A' }, firstLoad = true;
  let listSig = '', listToken = 0, convToken = 0, sentSig = '', timer = null, sending = false, delBusy = false, searchTimer = null;

  /* ---------- small helpers ---------- */
  const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const daysAgo = t => Math.round((dayStart(Date.now()) - dayStart(t)) / 864e5);
  const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const stamp = t => { const n = daysAgo(t); return n <= 0 ? clock(t) : n === 1 ? 'Yesterday' : n < 7 ? new Date(t).toLocaleDateString('en-US', { weekday: 'short' }) : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const dayLabel = t => { const n = daysAgo(t); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); };
  const nameOf = c => c.name || 'Guest';
  const initials = c => (c.name ? c.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('') : 'G').toUpperCase();
  const isDesktop = () => window.matchMedia('(min-width:901px)').matches;
  const avatar = (c, cls) => '<span class="lc-av ' + (c.kind === 'customer' ? 'cust' : 'guest') + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + (c.kind === 'customer' ? esc(initials(c)) : I_GUEST) + '</span>';
  const tag = c => c.kind === 'guest' ? '<span class="lc-tag">GUEST</span>' : (c.verified ? I_VERIFIED : '');
  const delta = (n, why) => { n = Math.round(+n || 0); return '<span class="lc-delta ' + (n > 0 ? 'up' : n < 0 ? 'down' : 'flat') + '" title="' + why + '">' + (n ? icon(n > 0 ? 'up' : 'dn') : '') + (n > 0 ? '+' : '') + n + '%<span class="sr"> ' + why + '</span></span>'; };

  /* ---------- the 4 number cards (same markup as the other pages so the same CSS styles them) ---------- */
  function kpis(s) {
    const why = esc(s.compareLabel || 'vs the previous 30 days');
    const card = (ic, value, label, side) => '<article class="card kpi"><span class="kpi-ic">' + ic + '</span><div class="kpi-b"><p class="kpi-v">' + value + '</p><h3>' + label + '</h3></div>' + side + '</article>';
    const d = n => delta(n, why);
    $('#lcKpis').innerHTML =
      card(icon('chat'), s.total.toLocaleString('en-US'), 'Total Chats', d(s.delta && s.delta.total)) +
      card(icon('user'), s.customers.toLocaleString('en-US'), 'From Customers', d(s.delta && s.delta.customers)) +
      card(I_GUEST, s.guests.toLocaleString('en-US'), 'From Guests', d(s.delta && s.delta.guests)) +
      card(I_CLOCK, s.active.toLocaleString('en-US'), 'Active Chats', '<i class="lc-live' + (s.active ? '' : ' off') + '" title="' + (s.active ? 'Waiting for your reply' : 'Nobody is waiting') + '"></i>');
  }

  /* phone: show either the list or the open conversation (the body class also hides the number cards while chatting) */
  function setOpen(on) { $('#lcWrap').classList.toggle('lc-open', on); document.body.classList.toggle('lc-chat-open', on); }

  /* ---------- the sidebar badge follows the number of chats waiting for a reply ---------- */
  function navBadge(n) {
    const a = document.querySelector('.sb-nav a[href$="admin-live-chat.html"]'); if (!a) return;
    let b = a.querySelector('.sb-badge');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'sb-badge red'; a.appendChild(b); }
    b.textContent = n; b.setAttribute('aria-label', n + ' new');
  }

  /* ---------- filter menu ---------- */
  function filterMenu() {
    $('#lcFilterMenu').innerHTML = FILTERS.map(f => '<li role="option" tabindex="-1" data-f="' + f.id + '" aria-selected="' + (f.id === filter) + '"><span>' + f.label + '</span><small>' + (counts[f.id] != null ? counts[f.id] : '') + '</small></li>').join('');
    $('#lcFilterTxt').textContent = FILTERS.find(f => f.id === filter).label;
  }
  function menuOpen(on) {
    const m = $('#lcFilterMenu'), b = $('#lcFilterBtn');
    m.hidden = !on; b.setAttribute('aria-expanded', on);
    if (on) { emojiOpen(false); filterMenu(); const s = m.querySelector('[aria-selected=true]') || m.firstElementChild; s && s.focus(); }
  }
  function pickFilter(id) {
    menuOpen(false); $('#lcFilterBtn').focus();
    if (id === filter) return;
    filter = id; limit = PAGE; loadList();
  }

  /* ---------- conversation list ---------- */
  function drawList() {
    const box = $('#lcItems'), top = box.scrollTop;
    $('#lcCount').textContent = '(' + (stats ? stats.total : total) + ')';
    if ($('#lcFilterMenu').hidden) filterMenu();
    box.innerHTML = list.length ? list.map(c => {
      const m = c.lastMessage, un = c.unread > 0;
      return '<li><button type="button" class="lc-item' + (un ? ' unread' : '') + '" data-id="' + esc(c.id) + '" aria-current="' + (c.id === selId) + '">' +
        avatar(c) +
        '<span class="lc-ib"><span class="lc-nm"><span>' + esc(nameOf(c)) + '</span>' + tag(c) + '</span><span class="lc-pv">' + (m.from === 'admin' ? 'You: ' : '') + esc(m.text) + '</span></span>' +
        '<span class="lc-is"><time datetime="' + new Date(m.time).toISOString() + '">' + stamp(m.time) + '</time>' + (un ? '<i class="lc-un" aria-label="' + c.unread + ' unread">' + c.unread + '</i>' : '') + '</span></button></li>';
    }).join('') : '<li class="lc-note">' + (query ? 'No conversations match \u201C' + esc(query) + '\u201D.' : filter === 'all' ? 'No conversations yet. Chats from your store appear here.' : 'No conversations in this view.') + '</li>';
    box.scrollTop = top;
    const more = $('#lcMore'), extra = total - list.length;
    more.hidden = extra <= 0; more.textContent = 'Show ' + Math.min(extra, PAGE) + ' more conversation' + (Math.min(extra, PAGE) === 1 ? '' : 's');
  }
  async function loadList() {
    const t = ++listToken;
    try {
      const r = await A.getChats({ filter, q: query, pageSize: limit });
      if (t !== listToken) return;
      list = r.items; total = r.total; counts = r.counts || {}; stats = r.stats || stats;
      $('#lcError').hidden = true;
      /* the page asks every 5 seconds: only redraw when something really changed, so keyboard focus is not lost */
      const sig = JSON.stringify([r.items.map(c => [c.id, c.unread, c.status, c.updated, c.name]), r.total, r.counts, r.stats, selId, filter, query, limit]);
      if (sig === listSig) return;
      listSig = sig;
      if (stats) { kpis(stats); navBadge(stats.active); }
      drawList();
    } catch (e) { if (t === listToken) $('#lcError').hidden = false; }
  }

  /* ---------- the open conversation ---------- */
  function drawHeader() {
    const c = conv, done = c.status === 'resolved';
    $('#lcHAv').innerHTML = avatar(c);
    $('#lcHName').textContent = nameOf(c);
    $('#lcHTag').innerHTML = tag(c) + (done ? '<span class="lc-tag done">RESOLVED</span>' : '');
    $('#lcHSub').textContent = 'Chat ID: #' + c.id + ' \u2022 ' + (c.kind === 'guest' ? (c.name ? 'Guest visitor' : 'Anonymous visitor') : 'Verified customer' + (c.email ? ' \u00B7 ' + c.email : ''));
    $('#lcResolveTxt').textContent = done ? 'Reopen chat' : 'Mark as Resolved';
  }
  function drawMessages(force) {
    const sig = conv.messages.map(m => m.id).join();
    if (!force && sig === sentSig) return;
    const box = $('#lcMsgs'), near = box.scrollHeight - box.scrollTop - box.clientHeight < 90, fresh = sentSig === '' || force;
    const known = new Set(sentSig.split(',')); let out = '', day = '';
    conv.messages.forEach(m => {
      const d = dayLabel(m.time); if (d !== day) { day = d; out += '<div class="lc-day">' + esc(d) + '</div>'; }
      const mine = m.from === 'admin';
      out += '<div class="lc-m' + (mine ? ' me' : '') + (!fresh && !known.has(m.id) ? ' new' : '') + '">' + (mine ? '' : avatar(conv, 'sm')) +
        '<div class="lc-b"><p>' + esc(m.text) + '</p><time datetime="' + new Date(m.time).toISOString() + '">' + clock(m.time) + (mine ? I_TICKS : '') + '</time></div>' +
        (mine ? '<span class="lc-av me sm" aria-hidden="true">' + esc(me.initial) + '</span>' : '') + '</div>';
    });
    box.innerHTML = out; sentSig = sig;
    if (near || fresh) box.scrollTop = box.scrollHeight;
  }
  function showConv() {
    $('#lcEmpty').hidden = true; $('#lcConv').hidden = false;
    drawHeader(); drawMessages(false);
  }
  function showEmpty() {
    selId = null; conv = null; sentSig = ''; listSig = '';
    $('#lcConv').hidden = true; $('#lcEmpty').hidden = false;
    setOpen(false); drawList();
  }
  async function select(id, opts) {
    const t = ++convToken; selId = id; sentSig = ''; listSig = ''; emojiOpen(false);
    setOpen(true);
    document.querySelectorAll('.lc-item').forEach(b => b.setAttribute('aria-current', b.dataset.id === id));
    try {
      const c = await A.getChat(id);
      if (t !== convToken) return;
      conv = c; showConv();
      if (!(opts && opts.keepFocus)) $('#lcInput').focus({ preventScroll: true });
      if (c.unread > 0) markRead(id);
    } catch (e) {
      if (t !== convToken) return;
      if (/\b404\b/.test(String(e && e.message))) { toast('That chat is no longer there'); showEmpty(); loadList(); }
      else toast('The conversation could not be opened. Please try again.');
    }
  }
  async function markRead(id) {
    try { await A.markChatRead(id); if (conv && conv.id === id) conv.unread = 0; loadList(); } catch (e) { }
  }

  /* ---------- sending ---------- */
  async function send(ev) {
    ev.preventDefault();
    const input = $('#lcInput'), text = input.value.trim();
    if (!text || !conv || sending) return;
    sending = true; $('#lcSend').disabled = true;
    const id = conv.id;
    try {
      const r = await A.sendChatMessage(id, text);
      if (conv && conv.id === id) {
        conv.messages.push(r.message); conv.status = r.chat.status; conv.unread = 0; conv.updated = r.message.time;
        input.value = ''; drawHeader(); drawMessages(false); $('#lcMsgs').scrollTop = $('#lcMsgs').scrollHeight;
      }
      loadList();
    } catch (e) {
      toast(/\b404\b/.test(String(e && e.message)) ? 'That chat is no longer there' : 'Your message could not be sent. Please try again.');
      if (/\b404\b/.test(String(e && e.message))) { showEmpty(); loadList(); }
    } finally { sending = false; syncSend(); input.focus({ preventScroll: true }); }
  }
  const syncSend = () => { $('#lcSend').disabled = !$('#lcInput').value.trim() || sending; };

  /* ---------- emoji ---------- */
  function emojiOpen(on) {
    const p = $('#lcEmoji'), b = $('#lcEmojiBtn');
    p.hidden = !on; b.setAttribute('aria-expanded', on);
    if (on) menuOpen(false);
  }
  function addEmoji(ch) {
    const i = $('#lcInput'), s = i.selectionStart == null ? i.value.length : i.selectionStart, e = i.selectionEnd == null ? s : i.selectionEnd;
    if (i.value.length + ch.length > i.maxLength) return;
    i.value = i.value.slice(0, s) + ch + i.value.slice(e);
    const at = s + ch.length; i.focus(); i.setSelectionRange(at, at); syncSend();
  }

  /* ---------- resolve / reopen ---------- */
  async function toggleResolved() {
    if (!conv) return;
    const id = conv.id, next = conv.status === 'resolved' ? 'open' : 'resolved', b = $('#lcResolve');
    b.disabled = true;
    try {
      const c = await A.setChatStatus(id, next);
      if (conv && conv.id === id) { conv.status = c.status; drawHeader(); }
      toast(next === 'resolved' ? 'Chat marked as resolved' : 'Chat reopened');
      loadList();
    } catch (e) { toast('The chat could not be updated. Please try again.'); }
    finally { b.disabled = false; }
  }

  /* ---------- delete (always asks first) ---------- */
  function confirmDelete() {
    if (!conv) return;
    const dlg = $('#lcDel');
    $('#lcDelP').textContent = nameOf(conv) + ' \u2022 #' + conv.id;
    $('#lcDelM').textContent = '';
    const yes = $('#lcDelYes'); yes.disabled = false; yes.textContent = 'Delete chat';
    delBusy = false; dlg.dataset.id = conv.id; dlg.showModal(); $('#lcDelNo').focus();
  }
  async function doDelete() {
    if (delBusy) return;
    const dlg = $('#lcDel'), id = dlg.dataset.id, yes = $('#lcDelYes');
    delBusy = true; yes.disabled = true; yes.textContent = 'Deleting\u2026'; $('#lcDelM').textContent = '';
    try {
      await A.deleteChat(id);
      delBusy = false; dlg.close();
      toast('Chat deleted');
      if (selId === id) showEmpty();
      await loadList();
      if (isDesktop() && list.length) select(list[0].id, { keepFocus: true });
    } catch (e) {
      delBusy = false; yes.disabled = false; yes.textContent = 'Delete chat';
      const gone = /\b404\b/.test(String(e && e.message));
      $('#lcDelM').textContent = gone ? 'This chat could not be found. It may already have been removed.' : 'The chat could not be deleted. Please try again.';
      if (gone) { if (selId === id) showEmpty(); loadList(); }
    }
  }

  /* ---------- keep everything fresh ---------- */
  async function poll() {
    if (document.hidden || delBusy) return;
    loadList();
    if (!selId || !conv || sending) return;
    const id = selId, t = convToken;
    try {
      const c = await A.getChat(id);
      if (t !== convToken || selId !== id || sending) return;
      const changed = c.messages.length !== conv.messages.length || c.status !== conv.status || c.updated !== conv.updated;
      conv = c;
      if (changed) { drawHeader(); drawMessages(false); }
      if (c.unread > 0) markRead(id);
    } catch (e) {
      if (/\b404\b/.test(String(e && e.message)) && selId === id) { toast('This chat was removed'); showEmpty(); loadList(); }
    }
  }
  function schedule() { clearInterval(timer); if (!document.hidden) timer = setInterval(poll, REFRESH); }

  /* ---------- start ---------- */
  async function init() {
    await window.Admin.mount({ page: 'chat' });
    try { me = await A.getAdmin(); } catch (e) { }
    $('#lcItems').innerHTML = '<li class="lc-note">Loading conversations\u2026</li>';
    $('#lcEmoji').innerHTML = EMOJI.map(e => '<button type="button" aria-label="Insert ' + e + '">' + e + '</button>').join('');

    $('#lcItems').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) select(b.dataset.id); });
    $('#lcMore').addEventListener('click', () => { limit += PAGE; loadList(); });
    $('#lcSearch').addEventListener('input', e => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { query = e.target.value.trim(); limit = PAGE; loadList(); }, 250); });

    $('#lcFilterBtn').addEventListener('click', e => { e.stopPropagation(); menuOpen($('#lcFilterMenu').hidden); });
    $('#lcFilterMenu').addEventListener('click', e => { e.stopPropagation(); const li = e.target.closest('[data-f]'); if (li) pickFilter(li.dataset.f); });
    $('#lcFilterMenu').addEventListener('keydown', e => {
      const items = Array.from(e.currentTarget.children), i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(items.length - 1, i + 1)].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[Math.max(0, i - 1)].focus(); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (items[i]) pickFilter(items[i].dataset.f); }
      else if (e.key === 'Tab') menuOpen(false);
    });

    $('#lcForm').addEventListener('submit', send);
    $('#lcInput').addEventListener('input', syncSend);
    $('#lcAttach').addEventListener('click', () => toast('Sending files in chat is coming soon.'));
    $('#lcEmojiBtn').addEventListener('click', e => { e.stopPropagation(); emojiOpen($('#lcEmoji').hidden); });
    $('#lcEmoji').addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('button'); if (b) addEmoji(b.textContent); });
    $('#lcResolve').addEventListener('click', toggleResolved);
    $('#lcDelete').addEventListener('click', confirmDelete);
    $('#lcBack').addEventListener('click', () => { setOpen(false); });

    const dlg = $('#lcDel'), close = () => { if (!delBusy) dlg.close(); };
    $('#lcDelX').addEventListener('click', close); $('#lcDelNo').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('cancel', e => { if (delBusy) e.preventDefault(); });
    $('#lcDelYes').addEventListener('click', doDelete);

    document.addEventListener('click', () => { menuOpen(false); emojiOpen(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#lcFilterMenu').hidden) { menuOpen(false); $('#lcFilterBtn').focus(); } if (!$('#lcEmoji').hidden) { emojiOpen(false); $('#lcEmojiBtn').focus(); } } });
    /* no point polling a hidden tab; catch up as soon as it is visible again */
    document.addEventListener('visibilitychange', () => { schedule(); if (!document.hidden) poll(); });

    syncSend();
    await loadList();
    /* a big screen opens the newest conversation straight away; a phone starts on the list */
    if (firstLoad && isDesktop() && list.length) select(list[0].id, { keepFocus: true });
    firstLoad = false;
    schedule();
  }
  init();
})();