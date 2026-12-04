/* =====================================================================
   admin-live-chat.js  —  logic for admin-live-chat.html
   Gets everything from AdminAPI (admin-api.js) and draws it. Nothing here
   knows whether the data is sample data or real.
     AdminAPI.getChats({ filter, q, pageSize })  -> conversation list + the 4 number cards
     AdminAPI.getChat(id)                         -> one conversation with its messages
     AdminAPI.sendChatMessage(id, text, reply, img) -> send a reply (img = optional picture, shrunk to a JPEG data: URL)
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
  const I_REPLY = svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v3"/>');
  const I_PLAY = svg('<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>');
  const I_PAUSE = svg('<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/>');
  const fmtDur = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); };
  const I_TICKS = svg('<path d="m1.5 12.5 4 4L14 8"/><path d="m10 15.5 1 1L21 7"/>');
  const I_VERIFIED = '<svg class="lc-ok" viewBox="0 0 24 24" role="img" aria-label="Verified customer"><title>Verified customer</title><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="m7.8 12.4 2.8 2.8 5.6-5.8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  let list = [], counts = {}, stats = null, total = 0, filter = 'all', query = '', limit = PAGE;
  let replyTo = null; /* the message the next reply answers: { cid, from('visitor'|'admin'), kind, text } */
  let selId = null, conv = null, me = { initial: 'A' }, firstLoad = true;
  let listSig = '', listToken = 0, convToken = 0, sentSig = '', timer = null, sending = false, delBusy = false, searchTimer = null;

  /* ---------- small helpers ---------- */
  const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const daysAgo = t => Math.round((dayStart(Date.now()) - dayStart(t)) / 864e5);
  const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const stamp = t => { const n = daysAgo(t); return n <= 0 ? clock(t) : n === 1 ? 'Yesterday' : n < 7 ? new Date(t).toLocaleDateString('en-US', { weekday: 'short' }) : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const dayLabel = t => { const n = daysAgo(t); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); };
  const nameOf = c => c.name || 'Guest';
  /* what to show for a message that has no words (the shop widget lets visitors send photos and voice notes) */
  const preview = m => m.text || (m.audio ? '\u{1F3A4} Voice note' : m.img ? '\u{1F4F7} Photo' : '');
  const quoteText = r => r.kind === 'audio' ? '\u{1F3A4} Voice note' : r.kind === 'img' ? '\u{1F4F7} ' + (r.text || 'Photo') : (r.text || '');
  /* only picture / audio sources the widget really produces (data: URLs, https or same-site paths) are ever put on the page */
  const safeImg = u => /^(data:image\/(?:jpeg|png|gif|webp);base64,|https:\/\/|\/(?!\/))/i.test(String(u || '')) ? esc(u) : '';
  const safeAud = u => /^(data:audio\/[a-z0-9.+-]+(?:;[a-z0-9=.+-]+)*;base64,|https:\/\/|\/(?!\/))/i.test(String(u || '')) ? esc(u) : '';
  const bodyOf = m => {
    const img = m.img && safeImg(m.img), aud = m.audio && safeAud(m.audio);
    return (m.reply && m.reply.cid ? '<div class="lc-q" data-cid="' + esc(m.reply.cid) + '" role="button" tabindex="0" title="Go to the original message"><b>' + (m.reply.from === 'admin' ? 'You' : esc(nameOf(conv))) + '</b><span>' + esc(quoteText(m.reply)) + '</span></div>' : '') +
      (aud ? '<div class="lc-vn"><button type="button" class="lc-vp" aria-label="Play voice note">' + I_PLAY + '</button><div class="lc-vtrack"><div class="lc-vline"><div class="lc-vfill"></div></div></div><span class="lc-vt">' + fmtDur(m.dur) + '</span></div>' : '') +
      (img ? '<img class="lc-img" src="' + img + '" alt="' + (m.from === 'admin' ? 'Photo you sent' : 'Photo sent by the visitor') + '" loading="lazy">' : '') +
      (m.text ? '<p>' + esc(m.text) + '</p>' : '');
  };
  const initials = c => (c.name ? c.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('') : 'G').toUpperCase();
  const isDesktop = () => window.matchMedia('(min-width:901px)').matches;
  /* a customer shows their profile picture when the shop sent one; the initials stay underneath as the fallback if it is missing or fails to load */
  const avatar = (c, cls) => { const pic = c.kind === 'customer' && c.avatar ? safeImg(c.avatar) : ''; return '<span class="lc-av ' + (c.kind === 'customer' ? 'cust' : 'guest') + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + (c.kind === 'customer' ? esc(initials(c)) : I_GUEST) + (pic ? '<img class="lc-pic" src="' + pic + '" alt="">' : '') + '</span>'; };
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
        '<span class="lc-ib"><span class="lc-nm"><span>' + esc(nameOf(c)) + '</span>' + tag(c) + '</span><span class="lc-pv">' + (m.from === 'admin' ? 'You: ' : '') + esc(preview(m)) + '</span></span>' +
        '<span class="lc-is"><time datetime="' + new Date(m.time).toISOString() + '">' + stamp(m.time) + '</time>' + (un ? '<i class="lc-un" aria-label="' + c.unread + ' unread">' + c.unread + '</i>' : '') + '</span></button></li>';
    }).join('') : '<li class="lc-note">' + (query ? 'No conversations match \u201C' + esc(query) + '\u201D.' : filter === 'all' ? 'No conversations yet. Chats from your store appear here.' : 'No conversations in this view.') + '</li>';
    box.scrollTop = top;
    const more = $('#lcMore'), extra = total - list.length;
    more.hidden = extra <= 0; more.textContent = 'Show ' + Math.min(extra, PAGE) + ' more conversation' + (Math.min(extra, PAGE) === 1 ? '' : 's');
  }
  async function loadList() {
    const t = ++listToken;
    try {
      const r = await A.getChats({ filter, q: query, pageSize: window.matchMedia('(max-width:760px)').matches ? 1000 : limit }); /* phones: show every conversation, no "Show more" */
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
    $('#lcHSub').textContent = 'Chat ID: #' + c.id + ' \u2022 ' + (c.kind === 'guest' ? (c.name ? 'Guest visitor' : 'Anonymous visitor') : (c.verified ? 'Verified customer' : 'Customer') + (c.email ? ' \u00B7 ' + c.email : ''));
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
      const rb = '<button type="button" class="lc-rbtn" aria-label="Reply to this message" title="Reply">' + I_REPLY + '</button>';
      out += '<div class="lc-m' + (mine ? ' me' : '') + (!fresh && !known.has(m.id) ? ' new' : '') + '" data-id="' + esc(m.id) + '">' + (mine ? rb : '') +
        '<div class="lc-b">' + bodyOf(m) + '<time datetime="' + new Date(m.time).toISOString() + '">' + clock(m.time) + (mine ? I_TICKS : '') + '</time></div>' + (mine ? '' : rb) +
        '</div>';
    });
    box.innerHTML = out; sentSig = sig; vnPaintAll();
    if (near || fresh) box.scrollTop = box.scrollHeight;
  }
  function showConv() {
    $('#lcEmpty').hidden = true; $('#lcConv').hidden = false;
    drawHeader(); drawMessages(false);
  }
  function showEmpty() {
    selId = null; conv = null; sentSig = ''; listSig = ''; clearReply(); clearImg();
    $('#lcConv').hidden = true; $('#lcEmpty').hidden = false;
    setOpen(false); drawList();
  }
  async function select(id, opts) {
    const t = ++convToken; selId = id; sentSig = ''; listSig = ''; emojiOpen(false); clearReply(); clearImg(); stopAud();
    setOpen(true);
    document.querySelectorAll('.lc-item').forEach(b => b.setAttribute('aria-current', b.dataset.id === id));
    try {
      const c = await A.getChat(id);
      if (t !== convToken) return;
      conv = c; showConv();
      if (!(opts && opts.keepFocus) && !window.matchMedia('(max-width:760px)').matches) $('#lcInput').focus({ preventScroll: true }); /* phones: keyboard opens only when the input is tapped */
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

  /* ---------- reply to a message (same idea as the shop's chat widget) ---------- */
  const replySnap = m => ({ cid: m.id, from: m.from === 'admin' ? 'admin' : 'visitor', kind: m.audio ? 'audio' : (m.img ? 'img' : 'text'), text: (m.text || '').replace(/\s+/g, ' ').trim().slice(0, 120) });
  function clearReply() { replyTo = null; const b = $('#lcRp'); if (b) b.hidden = true; }
  function setReply(id) {
    const m = conv && conv.messages.find(x => x.id === id); if (!m) return;
    replyTo = replySnap(m);
    $('#lcRpName').textContent = replyTo.from === 'admin' ? 'You' : nameOf(conv); $('#lcRpText').textContent = quoteText(replyTo);
    $('#lcRp').hidden = false; $('#lcInput').focus({ preventScroll: true });
    const box = $('#lcMsgs'); if (box.scrollHeight - box.scrollTop - box.clientHeight < 140) box.scrollTop = box.scrollHeight;
  }
  /* tapping a quote scrolls to the original message and flashes it */
  function jumpTo(id) {
    const row = [...document.querySelectorAll('#lcMsgs .lc-m')].find(r => r.dataset.id === id); if (!row) return;
    row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    row.classList.add('hl'); setTimeout(() => row.classList.remove('hl'), 1500);
  }
  /* the preview bar above the message box (built here so the page markup stays as it is) */
  function buildReplyBar() {
    const form = $('#lcForm'); if (!form || $('#lcRp')) return;
    const bar = document.createElement('div'); bar.className = 'lc-rp'; bar.id = 'lcRp'; bar.hidden = true;
    bar.innerHTML = '<div class="lc-rpt"><b id="lcRpName"></b><span id="lcRpText"></span></div><button type="button" class="lc-rpx" id="lcRpX" aria-label="Cancel reply">' + icon('x') + '</button>';
    form.parentNode.insertBefore(bar, form);
    $('#lcRpX').addEventListener('click', () => { clearReply(); $('#lcInput').focus({ preventScroll: true }); });
    const box = $('#lcMsgs');
    box.addEventListener('click', e => {
      const b = e.target.closest('.lc-rbtn'); if (b) { const r = b.closest('.lc-m'); if (r) setReply(r.dataset.id); return; }
      const q = e.target.closest('.lc-q'); if (q) jumpTo(q.dataset.cid);
    });
    box.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const q = e.target.closest && e.target.closest('.lc-q'); if (q) { e.preventDefault(); jumpTo(q.dataset.cid); } });
    /* phone: swipe a message sideways to reply (up and down scrolling is untouched) */
    let sw = null;
    box.addEventListener('touchstart', e => { const r = e.target.closest('.lc-m'); if (!r || e.touches.length !== 1) { sw = null; return; } sw = { r, x: e.touches[0].clientX, y: e.touches[0].clientY, on: false, dx: 0 }; }, { passive: true });
    box.addEventListener('touchmove', e => {
      if (!sw) return; const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
      if (!sw.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) sw.on = true; else return; }
      sw.dx = Math.max(-72, Math.min(72, dx)); sw.r.style.transform = 'translateX(' + sw.dx + 'px)';
    }, { passive: true });
    const endSwipe = () => { if (!sw) return; const s = sw; sw = null; s.r.style.transform = ''; if (s.on && Math.abs(s.dx) >= 56) setReply(s.r.dataset.id); };
    box.addEventListener('touchend', endSwipe); box.addEventListener('touchcancel', () => { if (sw) { sw.r.style.transform = ''; sw = null; } });
  }

  /* ---------- playing voice notes (same look and behaviour as the shop widget: play / pause, a bar you can click to jump, the time) ---------- */
  const auds = {};
  const voiceOf = box => { const r = box.closest('.lc-m'); return r && conv ? conv.messages.find(x => x.id === r.dataset.id) : null; };
  function vnPaint(box) {
    const m = voiceOf(box); if (!m) return;
    const a = auds[m.id], dur = m.dur || (a && isFinite(a.duration) ? a.duration : 0), cur = a ? a.currentTime : 0, playing = !!(a && !a.paused && !a.ended);
    const b = box.querySelector('.lc-vp'); b.innerHTML = playing ? I_PAUSE : I_PLAY; b.setAttribute('aria-label', playing ? 'Pause voice note' : 'Play voice note');
    box.querySelector('.lc-vfill').style.width = (dur ? Math.min(100, cur / dur * 100) : 0) + '%';
    box.querySelector('.lc-vt').textContent = fmtDur(cur > 0 ? cur : dur);
  }
  const vnPaintAll = () => document.querySelectorAll('#lcMsgs .lc-vn').forEach(vnPaint);
  function getAud(m) {
    let a = auds[m.id]; if (a) return a;
    if (!/^(data:audio\/|https:\/\/|\/(?!\/))/i.test(String(m.audio || ''))) return null;
    a = auds[m.id] = new Audio(m.audio); a.preload = 'auto';
    ['play', 'pause', 'timeupdate', 'ended', 'loadedmetadata'].forEach(ev => a.addEventListener(ev, () => { if (ev === 'ended') a.currentTime = 0; vnPaintAll(); }));
    return a;
  }
  function stopAud() { Object.keys(auds).forEach(k => { try { auds[k].pause(); } catch (e) { } }); }
  function vnClick(e) {
    const box = e.target.closest('.lc-vn'); if (!box) return;
    const m = voiceOf(box), a = m && getAud(m); if (!a) return;
    const play = () => { Object.keys(auds).forEach(k => { if (auds[k] !== a && !auds[k].paused) auds[k].pause(); }); const p = a.play(); if (p && p.catch) p.catch(() => { toast('This voice note could not be played.'); }); };
    const tr = e.target.closest('.lc-vtrack');
    if (tr) {
      const r = tr.getBoundingClientRect(), dur = m.dur || (isFinite(a.duration) ? a.duration : 0);
      if (dur && r.width) { try { a.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur; } catch (err) { } }
      if (a.paused) play(); else vnPaint(box);
    } else if (e.target.closest('.lc-vp')) { if (a.paused) play(); else a.pause(); }
  }

  /* ---------- sending a picture (same idea as the shop's chat widget: pick, preview with a cancel button, add a caption, press Send) ---------- */
  let pendImg = null; /* picture chosen but not sent yet (a shrunk JPEG data: URL) */
  function showImg(dataUrl) {
    pendImg = dataUrl; $('#lcPvImg').src = dataUrl; $('#lcPv').hidden = false;
    $('#lcInput').placeholder = 'Add a caption\u2026'; syncSend(); $('#lcInput').focus({ preventScroll: true });
    const box = $('#lcMsgs'); box.scrollTop = box.scrollHeight;
  }
  function clearImg() {
    pendImg = null; const pv = $('#lcPv'); if (!pv) return;
    pv.hidden = true; $('#lcPvImg').removeAttribute('src'); $('#lcInput').placeholder = 'Type a message\u2026';
    const f = $('#lcFile'); if (f) f.value = ''; syncSend();
  }
  /* shrink to 800px so messages stay small (same as the shop widget) */
  function attach(f) {
    if (!f) return;
    if (!/^image\/(jpeg|png|gif|webp)$/i.test(f.type)) { toast('Please choose a picture (JPG, PNG, GIF or WebP).'); return; }
    if (f.size > 15 * 1024 * 1024) { toast('That picture is too large. Please choose one under 15 MB.'); return; }
    const rd = new FileReader();
    rd.onerror = () => toast('That picture could not be read. Please try another.');
    rd.onload = () => {
      const im = new Image();
      im.onerror = () => toast('That picture could not be opened. Please try another.');
      im.onload = () => {
        const s = Math.min(1, 800 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * s)); c.height = Math.max(1, Math.round(im.height * s));
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        showImg(c.toDataURL('image/jpeg', 0.72));
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  }
  /* the preview above the message box, the hidden file picker and the full-size viewer (built here so the page markup stays as it is) */
  function buildImageUi() {
    const form = $('#lcForm'); if (!form || $('#lcPv')) return;
    const pv = document.createElement('div'); pv.className = 'lc-pvw'; pv.id = 'lcPv'; pv.hidden = true;
    pv.innerHTML = '<div class="lc-pvi"><img id="lcPvImg" alt="Picture to send"><button type="button" class="lc-pvx" id="lcPvX" aria-label="Remove picture">' + icon('x') + '</button></div>';
    const anchor = $('#lcRp') || form; form.parentNode.insertBefore(pv, anchor);
    const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.id = 'lcFile'; file.hidden = true; form.appendChild(file);
    const lb = document.createElement('div'); lb.className = 'lc-lb'; lb.id = 'lcLb'; lb.hidden = true;
    lb.innerHTML = '<img id="lcLbImg" alt="Full size picture"><button type="button" aria-label="Close picture">' + icon('x') + '</button>';
    document.body.appendChild(lb);
    const closeLb = () => { lb.hidden = true; $('#lcLbImg').removeAttribute('src'); };
    lb.addEventListener('click', closeLb);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !lb.hidden) closeLb(); });
    $('#lcMsgs').addEventListener('click', vnClick);
    $('#lcMsgs').addEventListener('click', e => { const im = e.target.closest('.lc-img'); if (im && im.src) { $('#lcLbImg').src = im.src; lb.hidden = false; } });
    $('#lcPvX').addEventListener('click', () => { clearImg(); $('#lcInput').focus({ preventScroll: true }); });
    file.addEventListener('change', () => { attach(file.files[0]); file.value = ''; });
    $('#lcAttach').setAttribute('aria-label', 'Attach a picture');
    $('#lcAttach').addEventListener('click', () => { if (conv) file.click(); });
  }

  /* ---------- sending ---------- */
  async function send(ev) {
    ev.preventDefault();
    const input = $('#lcInput'), text = input.value.trim(), img = pendImg;
    if ((!text && !img) || !conv || sending) return;
    sending = true; $('#lcSend').disabled = true;
    const id = conv.id;
    try {
      const r = await A.sendChatMessage(id, text, replyTo || undefined, img || undefined);
      if (conv && conv.id === id) {
        conv.messages.push(r.message); conv.status = r.chat.status; conv.unread = 0; conv.updated = r.message.time;
        input.value = ''; clearImg(); clearReply(); drawHeader(); drawMessages(false); $('#lcMsgs').scrollTop = $('#lcMsgs').scrollHeight;
      }
      loadList();
    } catch (e) {
      toast(/\b404\b/.test(String(e && e.message)) ? 'That chat is no longer there' : 'Your message could not be sent. Please try again.');
      if (/\b404\b/.test(String(e && e.message))) { showEmpty(); loadList(); }
    } finally { sending = false; syncSend(); input.focus({ preventScroll: true }); }
  }
  const syncSend = () => { $('#lcSend').disabled = (!$('#lcInput').value.trim() && !pendImg) || sending; };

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

    document.addEventListener('error', e => { if (e.target && e.target.classList && e.target.classList.contains('lc-pic')) e.target.remove(); }, true); /* broken picture: the initials show instead */
    document.addEventListener('click', () => { menuOpen(false); emojiOpen(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#lcFilterMenu').hidden) { menuOpen(false); $('#lcFilterBtn').focus(); } if (!$('#lcEmoji').hidden) { emojiOpen(false); $('#lcEmojiBtn').focus(); } } });
    /* no point polling a hidden tab; catch up as soon as it is visible again */
    document.addEventListener('visibilitychange', () => { schedule(); if (!document.hidden) poll(); });

    buildReplyBar();
    buildImageUi();
    syncSend();
    await loadList();
    /* a big screen opens the newest conversation straight away; a phone starts on the list */
    if (firstLoad && isDesktop() && list.length) select(list[0].id, { keepFocus: true });
    firstLoad = false;
    schedule();
  }
  init();
})();