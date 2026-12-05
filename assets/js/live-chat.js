/*!
 * VELANTIS Live Chat widget  (assets/js/livechat.js)
 * Self-contained: injects its own UI + CSS (inside a Shadow DOM, so it can never
 * clash with style.css). Add ONE line before </body> on every page:
 *
 *   <script src="assets/js/livechat.js" defer></script>
 *
 * Optional settings (data-attributes on the script tag OR window.VELANTIS_CHAT):
 *   data-login-url="login.html"        where "Sign In / Register" sends people
 *   data-user-key="velantis_user"      localStorage key holding the signed-in user
 *                                      as JSON: {"name":"John Doe","email":"john@x.com"}
 *   data-firebase-url="https://YOUR-PROJECT-default-rtdb.firebaseio.com"
 *                                      turns on REAL live messaging (see notes)
 *   data-logo="assets/images/logo.png" optional logo for the avatar
 *   data-guest-hours="24"             guests: hide the whole chat after this many hours (default 24; 0 = never)
 *   data-member-days="90"             members: hide messages older than this many days (default 90; 0 = never)
 *   data-media-days="30"              members: remove photos and voice notes after this many days, keeping the text (default 30; 0 = never)
 *   data-voice="off"                   hides the voice-note (mic) button; voice notes already in a chat can still be played
 *   data-voice-max="30"                longest voice note in seconds (default 30, allowed 5-120)
 *
 * Without data-firebase-url the widget runs in DEMO mode: messages are kept in the
 * visitor's browser and a friendly auto-reply answers common questions.
 */
(function () {
  'use strict';
  if (window.__velantisChat) return;
  window.__velantisChat = true;

  function num(v, d) { var n = parseInt(v, 10); return isNaN(n) ? d : n; }
  var script = document.currentScript || {};
  var ds = script.dataset || {};
  var CFG = Object.assign({
    title: 'VELANTIS Support',
    loginUrl: ds.loginUrl || 'login.html',
    userKey: ds.userKey || 'velantis_user',
    firebaseUrl: (ds.firebaseUrl || '').replace(/\/$/, ''),
    logo: ds.logo || '',
    voice: ds.voice || 'on',
    guestHours: num(ds.guestHours, 24),
    memberDays: num(ds.memberDays, 90),
    mediaDays: num(ds.mediaDays, 30),
    voiceMax: parseInt(ds.voiceMax, 10) || 30,
    launcher: ds.launcher !== 'off',   /* data-launcher="off" hides the round chat button (the chat then only opens from a link that calls VelantisChat.open) */
    demoReplies: true
  }, window.VELANTIS_CHAT || {});
  CFG.firebaseUrl = (CFG.firebaseUrl || '').replace(/\/$/, '');

  /* ===== LOCAL TEST BRIDGE (temporary) =====
     true  = this widget and the admin Live Chat page (admin-chat-bridge.js) talk to each other through
             this browser's localStorage. Open the shop and /admin/admin-live-chat.html on the SAME address.
     false = disconnected (back to the normal demo / Firebase behaviour). Only applies when no Firebase URL is set. */
  var LOCAL_BRIDGE = false;
  if (LOCAL_BRIDGE && !CFG.firebaseUrl) CFG.demoReplies = false; // a real person (the admin page) answers now

  /* ---------- helpers ---------- */
  var LS = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function json(s) { try { return JSON.parse(s); } catch (e) { return null; } }
  function rid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function fmt(ts) { return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }

  /* ---------- who is the visitor? ---------- */
  function currentUser() {
    var u = window.VELANTIS_USER || json(LS.get(CFG.userKey));
    return u && (u.email || u.name) ? u : null;
  }
  function resolveSession() {
    var user = currentUser();
    var s = json(LS.get('vlc_session'));
    if (user) {
      var uid = 'u_' + slug(user.email || user.name);
      if (!s || s.id !== uid) {
        s = { id: uid, type: 'user', name: user.name || user.email, email: user.email || '' };
        LS.set('vlc_session', JSON.stringify(s));
      }
    } else if (s && s.type === 'user') { // signed out since last visit
      s = null; LS.del('vlc_session');
    }
    return s;
  }
  var session = resolveSession();

  /* ---------- how long messages are kept ---------- */
  // Guests: everything is hidden after guestHours. Members: messages are hidden after memberDays, and photos / voice notes are removed after mediaDays (the text stays).
  // Returns false when a message should not be shown; may strip the photo / voice note from the message object.
  function keep(m) {
    if (!m || !m.ts || !session) return true;
    var age = Date.now() - m.ts, H = 3600000, D = 86400000;
    if (session.type !== 'user') return !(+CFG.guestHours > 0 && age > CFG.guestHours * H);
    if (+CFG.memberDays > 0 && age > CFG.memberDays * D) return false;
    if (+CFG.mediaDays > 0 && age > CFG.mediaDays * D && (m.img || m.audio)) {
      delete m.img; delete m.audio; delete m.dur;
      if (!m.text) return false; // a photo or voice note with nothing else is simply gone
    }
    return true;
  }

  /* ---------- transports ---------- */
  // Each transport: send(session,msg) -> Promise, listen(session,cb) -> stop fn
  // LOCAL TEST BRIDGE: keep a small record of the conversation (who, status, unread) where the admin page can read it
  // the customer's profile picture: the photo they uploaded on the account page (auth.js keeps it under velantis_avatar:<email>), else the https picture from their sign-in
  function bridgeAvatar(s) {
    var u = currentUser() || {}, who = String(u.email || u.name || s.email || s.name || '').trim().toLowerCase();
    var mine = who ? LS.get('velantis_avatar:' + who) : '';
    if (mine && /^data:image\/(jpeg|png|webp);base64,/.test(mine)) return mine;
    return typeof u.picture === 'string' && /^https:\/\//.test(u.picture) ? u.picture : '';
  }
  function bridgeInbox(s, m) {
    var k = 'vlc_inbox_' + s.id, c = json(LS.get(k)) || {}, kind = s.type === 'user' ? 'customer' : 'guest';
    c.id = s.id; c.kind = kind; c.name = kind === 'guest' ? '' : (s.name || ''); c.email = s.email || '';
    c.avatar = kind === 'guest' ? '' : bridgeAvatar(s);
    c.status = 'open'; c.unread = (+c.unread || 0) + 1; c.started = c.started || m.ts;
    LS.set(k, JSON.stringify(c));
  }
  var Local = {
    mode: 'local',
    key: function (id) { return 'vlc_msgs_' + id; },
    read: function (id) {
      var list = json(LS.get(this.key(id))) || [], changed = false;
      list = list.filter(function (m) { var had = !!(m && (m.img || m.audio)), ok = keep(m); if (!ok || (had && !(m.img || m.audio))) changed = true; return ok; });
      if (changed) LS.set(this.key(id), JSON.stringify(list)); // demo mode: really delete them from the browser
      return list;
    },
    send: function (s, m) {
      var list = this.read(s.id); list.push(m);
      LS.set(this.key(s.id), JSON.stringify(list.slice(-200)));
      if (LOCAL_BRIDGE && m.from === 'user') bridgeInbox(s, m);
      if (window.BroadcastChannel) { try { new BroadcastChannel('vlc').postMessage({ id: s.id, m: m }); } catch (e) {} }
      return Promise.resolve();
    },
    listen: function (s, cb, reset) {
      var self = this, bc = null;
      this.read(s.id).forEach(cb);
      if (window.BroadcastChannel) {
        try { bc = new BroadcastChannel('vlc'); bc.onmessage = function (e) { if (!e.data || e.data.id !== s.id) return; if (e.data.reset) { if (reset) reset(); } else cb(e.data.m); }; } catch (e) {}
      }
      return function () { if (bc) bc.close(); };
    }
  };

  var Firebase = {
    mode: 'firebase',
    send: function (s, m) {
      var b = CFG.firebaseUrl;
      // Same words as the admin dashboard (admin/README.md): kind customer|guest, from visitor|admin, id + time (ms).
      // An anonymous guest has NO name (the dashboard shows "Guest"), a new visitor message reopens a resolved chat and adds 1 to the admin's unread count.
      var kind = s.type === 'user' ? 'customer' : 'guest';
      var meta = { name: kind === 'guest' ? '' : s.name, email: s.email || '', kind: kind, status: 'open', unread: { '.sv': { increment: 1 } }, last: m.text || (m.audio ? '[voice note]' : '[image]'), ts: m.ts, time: m.ts, from: 'visitor' };
      var wire = Object.assign({}, m, { id: m.cid, time: m.ts, from: 'visitor' });
      if (wire.reply) wire.reply = Object.assign({}, wire.reply, { from: wire.reply.from === 'user' ? 'visitor' : 'admin' });
      fetch(b + '/inbox/' + s.id + '.json', { method: 'PATCH', body: JSON.stringify(meta) }).catch(function () {});
      return fetch(b + '/chats/' + s.id + '/messages.json', { method: 'POST', body: JSON.stringify(wire) })
        .then(function (r) { if (!r.ok) throw new Error('send failed'); });
    },
    listen: function (s, cb, reset) {
      if (!window.EventSource) return function () {};
      var es = new EventSource(CFG.firebaseUrl + '/chats/' + s.id + '/messages.json');
      function h(e) {
        var d = json(e.data); if (!d) return;
        if (d.data == null) { if (d.path === '/' && reset) reset(); return; } // whole conversation gone (admin pressed Delete Chat)
        if (d.path === '/') { Object.keys(d.data).forEach(function (k) { cb(d.data[k]); }); }
        else if (d.path.split('/').filter(Boolean).length === 1) cb(d.data);
      }
      es.addEventListener('put', h); es.addEventListener('patch', h);
      return function () { es.close(); };
    }
  };
  var T = CFG.firebaseUrl ? Firebase : Local;

  /* ---------- styles ---------- */
  var CSS = '\
:host{all:initial;display:inline-block}\
*{box-sizing:border-box;margin:0;padding:0}\
.w{--ink:#1c1a17;--ink2:#2b221b;--gold:#a88655;--gold2:#d6b074;--cream:#faf8f3;--cream2:#f1ebdf;--line:#e6dfd2;--txt:#1c1a17;--mut:#7b756b;\
--serif:"Cormorant Garamond",Georgia,"Times New Roman",serif;font-family:"Jost","Inter","Segoe UI",system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif;font-size:14px;color:var(--txt);-webkit-font-smoothing:antialiased}\
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}\
button:focus-visible{outline:2px solid var(--gold2);outline-offset:2px}\
textarea:focus-visible{outline:0}\
svg{display:block}\
/* launcher */\
.fab{position:fixed;right:max(20px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom));z-index:2147483000;width:74px;height:74px;border-radius:50%;padding:0;\
background:radial-gradient(circle at 32% 26%,#3a2d20,#14100c 70%);border:2.5px solid #c9a265;\
box-shadow:0 10px 26px rgba(20,10,0,.45),inset 0 0 0 2px rgba(20,10,0,.55),inset 0 1px 0 rgba(255,225,170,.25);\
transition:transform .2s,box-shadow .25s,opacity .2s}\
.fab:hover{transform:translateY(-2px);box-shadow:0 0 0 3px rgba(214,176,116,.35),0 0 26px 6px rgba(214,176,116,.55),0 12px 28px rgba(20,10,0,.5),inset 0 0 0 2px rgba(20,10,0,.55)}\
.fab:active{transform:scale(.96);background:radial-gradient(circle at 32% 26%,#ecc47a,#a88655 75%)}\
.fab:active .ic-chat{color:#1a120b}.fab:active .dt{fill:#e8c27c}\
.ic{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fbe9cf;transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s}\
.ic svg{width:35px;height:35px}\
.dt{fill:#2b221b}\
.ic-x{opacity:0;transform:rotate(-90deg) scale(.5)}\
.fab.open .ic-chat{opacity:0;transform:rotate(90deg) scale(.5)}\
.fab.open .ic-x{opacity:1;transform:none}\
.fab{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}\
.fab:not(.inline){touch-action:none}\
.fab.l{left:max(20px,env(safe-area-inset-left));right:auto}\
.fab.drag,.fab.drag:hover,.fab.drag:active{transform:scale(1.1);transition:transform .15s,box-shadow .2s;cursor:grabbing;box-shadow:0 0 0 3px rgba(214,176,116,.4),0 0 30px 8px rgba(214,176,116,.6),0 16px 34px rgba(20,10,0,.55),inset 0 0 0 2px rgba(20,10,0,.55)}\
.fab:before,.fab:after{content:"";position:absolute;inset:-2.5px;border-radius:50%;border:1.5px solid rgba(201,162,101,.6);opacity:0;pointer-events:none}\
.fab.pulse:before{animation:ring 2.2s ease-out 3}\
.fab.pulse:after{animation:ring 2.2s ease-out .7s 3}\
.fab.pulse.loop:before,.fab.pulse.loop:after{animation-iteration-count:infinite}\
@keyframes ring{0%{transform:scale(1);opacity:.75}100%{transform:scale(2);opacity:0}}\
.badge{position:absolute;top:-6px;right:-6px;min-width:24px;height:24px;padding:0 6px;border-radius:999px;background:linear-gradient(145deg,#f04848,#c81e1e);color:#fff;font-size:13px;font-weight:700;display:none;align-items:center;justify-content:center;border:2px solid #fbe9cf;box-shadow:0 3px 8px rgba(160,20,20,.4)}\
.badge.on{display:flex}\
.fab.open .badge{display:none}\
/* first-time hint */\
.hint{position:fixed;z-index:2147483000;display:flex;align-items:center;gap:9px;max-width:calc(100vw - 16px);padding:10px 15px 10px 11px;border-radius:14px;white-space:nowrap;\
background:linear-gradient(135deg,#2b221b,#14100c);border:1px solid rgba(214,176,116,.55);color:#f1eadf;font-size:13px;line-height:1.25;letter-spacing:.01em;box-shadow:0 10px 28px rgba(20,10,0,.4);\
opacity:0;visibility:hidden;transform:translateY(6px);transition:opacity .35s,transform .35s,visibility .35s;pointer-events:none}\
.hint.on{opacity:1;visibility:visible;transform:none}\
.hint svg{width:20px;height:20px;flex:none;color:var(--gold2)}\
.hint:after{content:"";position:absolute;bottom:-6px;left:31px;width:11px;height:11px;background:#14100c;border-right:1px solid rgba(214,176,116,.55);border-bottom:1px solid rgba(214,176,116,.55);transform:rotate(45deg)}\
.hint.r:after{left:auto;right:31px}\
.hint.dn:after{bottom:auto;top:-6px;transform:rotate(225deg)}\
.fab.nudge{animation:nudge 1.2s ease-in-out .3s 2}\
@keyframes nudge{0%,100%{transform:none}30%{transform:translateX(var(--nx,-10px))}60%{transform:translateX(calc(var(--nx,-10px)*.4))}}\
@media (prefers-reduced-motion:reduce){.fab.nudge{animation:none}}\
/* panel */\
.panel{position:fixed;right:max(20px,env(safe-area-inset-right));bottom:calc(max(20px,env(safe-area-inset-bottom)) + 88px);z-index:2147483001;width:390px;height:min(620px,calc(100dvh - 132px));\
display:flex;flex-direction:column;background:var(--cream);border-radius:22px;overflow:hidden;border:1px solid var(--line);\
box-shadow:0 24px 70px rgba(20,10,0,.4);transform-origin:bottom right;transform:translateY(16px) scale(.96);opacity:0;visibility:hidden;transition:transform .25s cubic-bezier(.2,.8,.2,1),opacity .2s,visibility .25s}\
.panel.open{transform:none;opacity:1;visibility:visible}\
@media (min-width:521px){.panel.left{right:auto;left:max(20px,env(safe-area-inset-left));transform-origin:bottom left}}\
.scrim{display:none}.hb-back{display:none}\
.head{display:flex;align-items:center;gap:12px;padding:14px 16px;background:linear-gradient(135deg,#2b221b,#14100c);color:#f1eadf;border-bottom:1px solid rgba(214,176,116,.35);flex:none}\
.av{width:44px;height:44px;border-radius:50%;background:radial-gradient(circle at 30% 25%,#2e2014,#14100c);border:0;display:flex;align-items:center;justify-content:center;flex:none;overflow:hidden;color:var(--gold2);font-family:var(--serif);font-size:22px;font-weight:700}\
.av img{width:100%;height:100%;object-fit:cover}\
.av.sm{width:30px;height:30px;font-size:15px}\
.ht{flex:1;min-width:0}\
.ht b{display:block;font-family:var(--serif);font-size:21px;font-weight:600;letter-spacing:.04em;line-height:1.1;color:#e6c98f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\
.ht span{display:flex;align-items:center;gap:6px;font-size:12.5px;color:#fff;opacity:.95}\
.dot{width:8px;height:8px;border-radius:50%;background:#3ddc84;box-shadow:0 0 0 2px rgba(61,220,132,.3)}\
.hb{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;transition:background .15s}\
.hb:hover{background:rgba(255,255,255,.2)}.hb svg{width:20px;height:20px}\
/* gate */\
.gate{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:28px 28px 32px;overflow:auto}\
.gico{width:78px;height:78px;border-radius:50%;background:var(--cream2);display:flex;align-items:center;justify-content:center;color:var(--ink);margin-bottom:18px}\
.gico svg{width:38px;height:38px}\
.gate h3{font-family:var(--serif);font-size:26px;font-weight:600;color:var(--ink);margin-bottom:8px}\
.gate p{color:var(--mut);line-height:1.5;max-width:270px;margin-bottom:24px}\
.btn{width:100%;padding:14px 18px;border-radius:14px;font-weight:600;font-size:15px;transition:transform .15s,box-shadow .15s,background .15s}\
.btn:active{transform:scale(.98)}\
.btn.dark{background:var(--ink);color:#fff;margin-bottom:12px}.btn.dark:hover{background:#000}\
.btn.line{background:transparent;border:1.5px solid var(--gold);color:var(--ink)}.btn.line:hover{background:var(--cream2)}\
.gnote{margin-top:16px;font-size:12px;color:var(--mut)}\
/* messages */\
.chat{flex:1;display:none;flex-direction:column;min-height:0}.chat.on{display:flex}\
.gate.off{display:none}\
.msgs{flex:1;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;touch-action:pan-y;padding:18px 16px 8px;display:flex;flex-direction:column;gap:14px;scroll-behavior:smooth}\
.msgs::-webkit-scrollbar{width:6px}.msgs::-webkit-scrollbar-thumb{background:var(--line);border-radius:6px}\
.row{display:flex;gap:9px;align-items:flex-end;max-width:100%}\
.row.me{justify-content:flex-end}\
.bub{max-width:78%;padding:11px 14px;border-radius:16px;line-height:1.45;word-wrap:break-word;overflow-wrap:anywhere;white-space:pre-wrap}\
.row.them .bub{background:var(--cream2);border-bottom-left-radius:5px}\
.row.me .bub{background:linear-gradient(135deg,#dcb878,#b99160);color:#1a0f0a;border-bottom-right-radius:5px}\
.bub.im{padding:0;overflow:hidden;width:230px}\
.bub img{display:block;width:100%;height:auto;aspect-ratio:1/1;object-fit:cover;margin:0;cursor:zoom-in}\
.bub .cap{padding:9px 14px 0}\
.bub.im .meta{padding:0 12px 8px}\
.lb{position:fixed;inset:0;z-index:2147483600;background:rgba(10,6,2,.88);display:none;align-items:center;justify-content:center;padding:16px;cursor:zoom-out}\
.lb.on{display:flex}\
.lb img{max-width:100%;max-height:100%;object-fit:contain;border-radius:8px;box-shadow:0 12px 40px rgba(0,0,0,.5)}\
.lb button{position:absolute;top:max(14px,env(safe-area-inset-top));right:14px;width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.16);color:#fff;display:flex;align-items:center;justify-content:center}\
.lb button:hover{background:rgba(255,255,255,.28)}.lb button svg{width:18px;height:18px}\
.meta{display:flex;align-items:center;gap:4px;margin-top:5px;font-size:11px;color:var(--mut);white-space:normal}\
.row.me .meta{justify-content:flex-end;color:rgba(26,15,10,.62)}\
.tick{width:15px;height:15px}\
.typing{display:none;align-items:center;gap:9px;padding:0 16px 8px}.typing.on{display:flex}\
.typing i{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--gold);margin-right:3px;animation:b 1.2s infinite}\
.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}\
@keyframes b{0%,60%,100%{transform:translateY(0);opacity:.5}30%{transform:translateY(-4px);opacity:1}}\
.tb{background:var(--cream2);padding:10px 13px;border-radius:16px;border-bottom-left-radius:5px}\
/* composer */\
.comp{position:relative;display:flex;align-items:flex-end;gap:10px;padding:10px 14px max(14px,env(safe-area-inset-bottom));background:var(--cream);flex:none}\
.field{flex:1;min-width:0;display:flex;flex-direction:column;align-items:stretch;background:#fff;border:1px solid var(--line);border-radius:16px;padding:4px 6px 4px 14px;transition:border-color .15s,box-shadow .15s}\
.field:focus-within{border-color:var(--gold);box-shadow:0 0 0 3px rgba(168,134,85,.18)}\
textarea{flex:1;min-width:0;border:0;outline:0;resize:none;background:transparent;font:inherit;font-size:15px;color:var(--txt);padding:10px 0;max-height:110px;line-height:1.35}\
textarea::placeholder{color:#a8977f}\
.fr{display:flex;align-items:flex-end;width:100%}\
.pv{display:none;padding:8px 0 4px}\
.pv.on{display:block}\
.pvi{position:relative;display:block;width:84px;height:84px}\
.pvi img{display:block;width:100%;height:100%;border-radius:10px;border:1px solid var(--line);object-fit:cover}\
.pvx{position:absolute;top:-7px;right:-7px;width:22px;height:22px;border-radius:50%;background:var(--ink);color:#fff;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(20,10,0,.3)}\
.pvx:hover{background:#a33}.pvx svg{width:10px;height:10px}\
.ib{width:36px;height:40px;display:flex;align-items:center;justify-content:center;color:#7b756b;border-radius:10px;flex:none}\
.ib:hover{color:var(--gold)}.ib svg{width:21px;height:21px}\
.send{width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,#dcb878,#a88655);color:#1a0f0a;display:flex;align-items:center;justify-content:center;flex:none;box-shadow:0 6px 14px rgba(168,134,85,.35);transition:transform .15s,opacity .15s}\
.send:hover{transform:translateY(-1px)}.send:active{transform:scale(.95)}.send:disabled{opacity:.5;cursor:default;transform:none}\
.send svg{width:21px;height:21px}\
.hid{display:none!important}\
/* voice notes */\
.rec{flex:1;min-width:0;display:none;align-items:center;gap:10px;height:48px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:0 6px 0 14px}\
.comp.recing .field{display:none}.comp.recing .rec{display:flex}\
.rdot{display:block;width:10px;height:10px;border-radius:50%;background:#d33;flex:none;animation:rp 1s infinite}\
@keyframes rp{0%,100%{opacity:1}50%{opacity:.25}}\
.rt{font-variant-numeric:tabular-nums;font-weight:500}\
.rl{flex:1;min-width:0;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\
.rec .ib:hover{color:#c33}\
.bub.va{width:230px}\
.vn{display:flex;align-items:center;gap:10px}\
.vp{width:36px;height:36px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:var(--ink);color:var(--gold2)}\
.vp svg{width:16px;height:16px}\
.vtrack{flex:1;min-width:0;height:22px;display:flex;align-items:center;cursor:pointer}\
.vline{position:relative;width:100%;height:4px;border-radius:4px;background:rgba(28,26,23,.2)}\
.vfill{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:4px;background:var(--ink)}\
.vt{font-size:12px;font-variant-numeric:tabular-nums;min-width:32px;text-align:right}\
/* reply to a message */\
.row{position:relative;touch-action:pan-y}\
.qt{background:rgba(28,26,23,.07);border-left:3px solid var(--gold);border-radius:8px;padding:5px 8px;margin-bottom:6px;cursor:pointer;white-space:normal}\
.row.me .qt{border-left-color:#5a3f1a}\
.bub.im .qt{margin:6px 6px 0}\
.qn{font-size:12px;font-weight:600;color:#7a5a2a}\
.qs{font-size:13px;opacity:.8;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}\
.row.hl .bub{animation:hl 1.4s ease}\
@keyframes hl{0%,55%{box-shadow:0 0 0 3px rgba(214,176,116,.95)}100%{box-shadow:0 0 0 3px rgba(214,176,116,0)}}\
.rp{display:none;align-items:center;gap:8px;background:var(--cream2);border-left:3px solid var(--gold);border-radius:8px;padding:6px 6px 6px 10px;margin:4px 0 0}\
.rp.on{display:flex}\
.rpt{flex:1;min-width:0}\
.rpn{font-size:12px;font-weight:600;color:#7a5a2a}\
.rps{font-size:13px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\
.rpx{width:26px;height:26px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;color:var(--mut)}\
.rpx:hover{color:#c33}.rpx svg{width:12px;height:12px}\
.rbtn{display:none}\
.swi{display:none;position:absolute;top:50%;width:30px;height:30px;margin-top:-15px;border-radius:50%;background:var(--cream2);color:var(--gold);align-items:center;justify-content:center;opacity:var(--p,0);transform:scale(calc(.5 + var(--p,0) * .5));pointer-events:none}\
.swi svg{width:16px;height:16px}\
.row.sw .swi{display:flex}\
.row.swr .swi{left:calc(var(--sx,0px) * -1 + 8px)}\
.row.swl .swi{right:calc(var(--sx,0px) + 8px)}\
@media (hover:hover) and (pointer:fine){.rbtn{display:flex;align-self:center;width:28px;height:28px;flex:none;border-radius:50%;align-items:center;justify-content:center;color:var(--mut);background:var(--cream2);opacity:0;transition:opacity .15s}.row:hover .rbtn,.rbtn:focus-visible{opacity:1}.rbtn:hover{color:var(--gold)}.rbtn svg{width:15px;height:15px}}\
.emo{position:absolute;left:14px;right:14px;bottom:calc(100% - 2px);display:none;grid-template-columns:repeat(8,1fr);gap:2px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:8px;box-shadow:0 10px 26px rgba(20,10,0,.18)}\
.emo.on{display:grid}.emo button{font-size:21px;padding:6px 0;border-radius:8px}.emo button:hover{background:var(--cream2)}\
.pw{font-size:11px;text-align:center;color:var(--mut);padding:0 0 8px;background:var(--cream)}\
.pw b{color:var(--gold);font-weight:600}\
.demo{background:#fff7e6;color:#8a5a12;font-size:11.5px;text-align:center;padding:6px 10px;border-bottom:1px solid var(--line)}\
/* mobile: full-screen sheet */\
@media (max-width:520px){\
/* phone = a real full-page inbox: pinned to the visible screen (top + height follow the keyboard, see syncViewport) with a solid backdrop so the page can never show through */\
.panel{left:0;right:0;top:var(--vt,0px);bottom:auto;width:100%;height:var(--vh,100vh);height:var(--vh,100dvh);border-radius:0;border:0;transform:translateY(30px);transform-origin:bottom center}\
.scrim{display:block;position:fixed;inset:0;z-index:2147483000;background:#faf8f3;opacity:0;visibility:hidden;transition:opacity .2s,visibility .2s}\
.scrim.on{opacity:1;visibility:visible}\
.hb-back{display:flex;margin-left:-8px}.hb-min{display:none}\
.fab{right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));width:66px;height:66px}\
.fab.l{left:max(14px,env(safe-area-inset-left));right:auto}\
.fab.lift{bottom:calc(96px + env(safe-area-inset-bottom))}\
.fab.inline{position:relative;right:auto;bottom:auto;z-index:1;width:62px;height:62px;box-shadow:0 6px 16px rgba(20,10,0,.35),inset 0 0 0 2px rgba(20,10,0,.55)}\
.fab .ic svg{width:31px;height:31px}\
.fab.open{opacity:0;pointer-events:none}\
.head{padding-top:max(14px,env(safe-area-inset-top))}\
.bub{max-width:84%}.msgs{padding:16px 12px 8px}\
textarea{font-size:16px}\
}\
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;scroll-behavior:auto!important}}\
';

  /* ---------- icons ---------- */
  var I = {
    bub: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.8C6.6 2.8 2.6 6.4 2.6 11c0 2.3 1 4.4 2.7 5.9L4.4 21.4l4.5-2.3c1 .3 2 .4 3.1.4 5.4 0 9.4-3.6 9.4-8.2S17.4 2.8 12 2.8z"/><circle class="dt" cx="7.9" cy="11.2" r="1.4"/><circle class="dt" cx="12" cy="11.2" r="1.4"/><circle class="dt" cx="16.1" cy="11.2" r="1.4"/></svg>',
    xl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 8.6 8.6 0 0 1-3.4-.8L3 21l1.9-5A8.4 8.4 0 1 1 21 11.5z"/><circle cx="8.5" cy="11.5" r=".6" fill="currentColor"/><circle cx="12" cy="11.5" r=".6" fill="currentColor"/><circle cx="15.5" cy="11.5" r=".6" fill="currentColor"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    min: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 12h14"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7"/></svg>',
    clip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"/></svg>',
    smile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><circle cx="9" cy="10" r=".8" fill="currentColor"/><circle cx="15" cy="10" r=".8" fill="currentColor"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4l17.5-7.6a1 1 0 0 0 0-1.8L3.4 3.4a.8.8 0 0 0-1.1.9L3.5 10l9 2-9 2-1.2 5.5a.8.8 0 0 0 1.1.9z"/></svg>',
    one: '<svg class="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    two: '<svg class="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12.5L7 17l9-10M10.5 15.5l1.5 1.5 9.5-10"/></svg>'
  };

  I.mic = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  I.play = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.8l-10-6.5A1 1 0 0 0 8 5.5z"/></svg>';
  I.pause = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>';
  I.reply = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v3"/></svg>';
  I.trash = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg>';

  /* ---------- build UI ---------- */
  var host = el('div'); host.id = 'velantis-livechat';
  var root = host.attachShadow({ mode: 'open' });
  var style = el('style'); style.textContent = CSS; root.appendChild(style);
  var w = el('div', 'w'); root.appendChild(w);
  var scrim = el('div', 'scrim'); w.appendChild(scrim); // phone only: solid backdrop behind the full-screen chat
  // The launcher button lives in its own shadow host so it can be placed inside the page on mobile
  var hostF = el('div'); hostF.id = 'velantis-livechat-btn';
  var rootF = hostF.attachShadow({ mode: 'open' });
  var styleF = el('style'); styleF.textContent = CSS; rootF.appendChild(styleF);
  var wF = el('div', 'w'); rootF.appendChild(wF);

  function avatar(small) {
    var a = el('div', 'av' + (small ? ' sm' : ''));
    if (CFG.logo) { var im = el('img'); im.src = CFG.logo; im.alt = ''; im.onerror = function () { a.textContent = 'V'; im.remove(); }; a.appendChild(im); }
    else a.textContent = 'V';
    return a;
  }

  // launcher
  var fab = el('button', 'fab');
  fab.type = 'button'; fab.setAttribute('aria-label', 'Open live chat');
  fab.innerHTML = '<span class="ic ic-chat">' + I.bub + '</span><span class="ic ic-x">' + I.xl + '</span><span class="badge"></span>';
  var badge = fab.querySelector('.badge');
  wF.appendChild(fab);

  // panel
  var panel = el('section', 'panel');
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', CFG.title);
  // The site's smooth-scroll library (Lenis) is frozen while the chat is open and cancels every swipe that is not inside an element marked data-lenis-prevent. That is what stopped the message list from scrolling by touch. Marking the chat tells Lenis to leave its swipes alone.
  panel.setAttribute('data-lenis-prevent', '');
  var head = el('div', 'head');
  var bBack = el('button', 'hb hb-back', I.back); bBack.type = 'button'; bBack.setAttribute('aria-label', 'Back to the website'); head.appendChild(bBack); // phone only
  head.appendChild(avatar());
  var ht = el('div', 'ht', '<b></b><span><i class="dot"></i>Online</span>');
  ht.querySelector('b').textContent = CFG.title;
  head.appendChild(ht);
  var bMin = el('button', 'hb hb-min', I.min); bMin.type = 'button'; bMin.setAttribute('aria-label', 'Minimise chat');
  var bClose = el('button', 'hb', I.x); bClose.type = 'button'; bClose.setAttribute('aria-label', 'Close chat');
  head.appendChild(bMin); head.appendChild(bClose);
  panel.appendChild(head);
  if (T.mode === 'local' && CFG.demoReplies) panel.appendChild(el('div', 'demo', 'Demo mode: messages stay in this browser'));

  // gate (guest / sign in)
  var gate = el('div', 'gate',
    '<div class="gico">' + I.user + '</div><h3>Start a Conversation</h3>' +
    '<p>Chat with us as a guest or create an account for a better experience.</p>' +
    '<button class="btn dark" type="button" data-a="guest">Continue as Guest</button>' +
    '<button class="btn line" type="button" data-a="signin">Sign In / Register</button>' +
    '<div class="gnote">Typically replies in a few minutes</div>');
  panel.appendChild(gate);

  // chat view
  var chat = el('div', 'chat');
  var msgsEl = el('div', 'msgs'); msgsEl.setAttribute('aria-live', 'polite'); msgsEl.setAttribute('data-lenis-prevent', '');
  var typing = el('div', 'typing'); typing.appendChild(avatar(true)); typing.appendChild(el('div', 'tb', '<i></i><i></i><i></i>'));
  var comp = el('div', 'comp');
  var emo = el('div', 'emo');
  ['\uD83D\uDE00', '\uD83D\uDE0A', '\uD83D\uDE0D', '\uD83D\uDC4D', '\uD83D\uDE4F', '\uD83C\uDF89', '\u231A', '\uD83D\uDC8E', '\uD83D\uDE9A', '\uD83D\uDCE6', '\u2764\uFE0F', '\uD83D\uDC4B', '\uD83E\uDD1D', '\u2728', '\uD83D\uDD25', '\uD83D\uDE09'].forEach(function (e) {
    var b = el('button'); b.type = 'button'; b.textContent = e; emo.appendChild(b);
  });
  var field = el('div', 'field');
  var ta = el('textarea'); ta.rows = 1; ta.placeholder = 'Type a message...'; ta.setAttribute('aria-label', 'Type a message'); ta.maxLength = 1000;
  var bClip = el('button', 'ib', I.clip); bClip.type = 'button'; bClip.setAttribute('aria-label', 'Attach an image');
  var bEmo = el('button', 'ib', I.smile); bEmo.type = 'button'; bEmo.setAttribute('aria-label', 'Add emoji');
  var file = el('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
  var pv = el('div', 'pv'), pvi = el('div', 'pvi'), pvImg = el('img'), pvX = el('button', 'pvx', I.x);
  pvImg.alt = 'Image to send'; pvX.type = 'button'; pvX.setAttribute('aria-label', 'Remove image');
  pvi.appendChild(pvImg); pvi.appendChild(pvX); pv.appendChild(pvi);
  var pendImg = null; // image chosen but not sent yet
  var fr = el('div', 'fr'); fr.appendChild(ta); fr.appendChild(bClip); fr.appendChild(bEmo);
  var rp = el('div', 'rp'), rpt = el('div', 'rpt'), rpn = el('div', 'rpn'), rps = el('div', 'rps'), rpx = el('button', 'rpx', I.x);
  rpx.type = 'button'; rpx.setAttribute('aria-label', 'Cancel reply');
  rpt.appendChild(rpn); rpt.appendChild(rps); rp.appendChild(rpt); rp.appendChild(rpx);
  var replyTo = null; // the message the next thing sent is a reply to
  field.appendChild(rp); field.appendChild(pv); field.appendChild(fr); field.appendChild(file);
  // full-size viewer: opens when a picture in the chat is clicked
  var lb = el('div', 'lb'), lbImg = el('img'), lbX = el('button', '', I.x);
  lbX.type = 'button'; lbX.setAttribute('aria-label', 'Close image'); lbImg.alt = 'Full size image';
  lb.appendChild(lbImg); lb.appendChild(lbX); w.appendChild(lb);
  function openLb(src) { lbImg.src = src; lb.classList.add('on'); }
  function closeLb() { lb.classList.remove('on'); lbImg.removeAttribute('src'); }
  var bSend = el('button', 'send', I.send); bSend.type = 'button'; bSend.setAttribute('aria-label', 'Send message');
  var bMic = el('button', 'send', I.mic); bMic.type = 'button'; bMic.setAttribute('aria-label', 'Record a voice note');
  var rec = el('div', 'rec'), rTime = el('span', 'rt', '0:00'), bRecX = el('button', 'ib', I.trash);
  bRecX.type = 'button'; bRecX.setAttribute('aria-label', 'Cancel recording');
  rec.appendChild(el('i', 'rdot')); rec.appendChild(rTime); rec.appendChild(el('span', 'rl', 'Recording...')); rec.appendChild(bRecX);
  comp.appendChild(emo); comp.appendChild(field); comp.appendChild(rec); comp.appendChild(bMic); comp.appendChild(bSend);
  chat.appendChild(msgsEl); chat.appendChild(typing); chat.appendChild(comp);
  panel.appendChild(chat);
  w.appendChild(panel);

  /* ---------- state ---------- */
  var msgs = {};          // cid -> message
  var stop = null;        // listener stop fn
  var opened = false;
  var openedAt = Date.now();
  var renderQ = false;
  function seenKey() { return 'vlc_seen_' + (session && session.id); }

  // The dashboard writes { id, from:'admin'|'visitor', text, time }; this widget works with { cid, from:'agent'|'user', text, ts }. Convert once, here, so both always agree.
  function norm(m) {
    if (!m || typeof m !== 'object') return m;
    if (!m.cid && m.id != null) m.cid = String(m.id);
    if (!m.ts && m.time) m.ts = +m.time;
    if (m.from === 'admin') m.from = 'agent'; else if (m.from === 'visitor') m.from = 'user';
    if (m.reply && (m.reply.from === 'admin' || m.reply.from === 'visitor')) m.reply.from = m.reply.from === 'admin' ? 'agent' : 'user';
    return m;
  }
  // The admin deleted this conversation: clear it from the screen (messages still being sent stay)
  function resetMsgs() {
    var keepP = {}; Object.keys(msgs).forEach(function (k) { if (msgs[k].pending) keepP[k] = msgs[k]; });
    msgs = keepP; typing.classList.remove('on'); scheduleRender(); updateBadge();
  }
  function addMsg(m) {
    norm(m);
    if (!m || !m.cid || msgs[m.cid]) { if (m && msgs[m.cid] && m.pending === false) msgs[m.cid].pending = false; return; }
    if (!keep(m)) return;
    msgs[m.cid] = m;
    if (m.from === 'agent') {
      typing.classList.remove('on');
      if (!opened) { updateBadge(); }
      else LS.set(seenKey(), String(Date.now()));
    }
    scheduleRender();
  }
  function scheduleRender() { if (renderQ) return; renderQ = true; requestAnimationFrame(function () { renderQ = false; render(); }); }

  var WELCOME_KEY = 'vlc_pending_welcome';
  var pendingText = ''; // text a page asked to have waiting in the message box (VelantisChat.open({ text }))
  function updateBadge() {
    var seen = +LS.get(seenKey()) || 0, n = 0;
    Object.keys(msgs).forEach(function (k) { var m = msgs[k]; if (m.from === 'agent' && m.ts > seen) n++; });
    // Just signed in / created an account: the welcome message is waiting in the inbox, so show 1 unread until the chat is opened
    if (!opened && session && session.type === 'user' && LS.get(WELCOME_KEY)) n++;
    badge.textContent = n > 9 ? '9+' : n; badge.classList.toggle('on', n > 0); fab.classList.toggle('loop', n > 0);
  }

  function row(m) {
    var me = m.from === 'user';
    var r = el('div', 'row ' + (me ? 'me' : 'them'));
    if (!me) r.appendChild(avatar(true));
    var b = el('div', 'bub' + (m.img ? ' im' : '') + (m.audio ? ' va' : ''));
    if (m.reply && m.reply.cid) b.appendChild(qtBuild(m.reply));
    if (m.audio) { var vb = vnBuild(m); vnPaint(vb, m); b.appendChild(vb); }
    if (m.img) { var im = el('img'); im.src = m.img; im.alt = 'Attached image'; b.appendChild(im); }
    if (m.text) { if (m.img) { var cap = el('div', 'cap'); cap.appendChild(document.createTextNode(m.text)); b.appendChild(cap); } else b.appendChild(document.createTextNode(m.text)); }
    var meta = el('div', 'meta'); meta.appendChild(document.createTextNode(fmt(m.ts)));
    if (me) meta.insertAdjacentHTML('beforeend', m.pending ? I.one : I.two);
    b.appendChild(meta);
    if (m.cid) {
      r.dataset.cid = m.cid;
      var rb = el('button', 'rbtn', I.reply); rb.type = 'button'; rb.setAttribute('aria-label', 'Reply'); rb.title = 'Reply';
      if (me) r.appendChild(rb); // desktop hover button sits beside the bubble
      r.appendChild(b);
      if (!me) r.appendChild(rb);
      r.appendChild(el('span', 'swi', I.reply)); // phone: shows while swiping
    } else r.appendChild(b);
    return r;
  }

  function greeting() {
    var first = session && session.type === 'user' ? String(session.name || '').split(' ')[0] : '';
    return first
      ? { from: 'agent', ts: openedAt, text: 'Welcome back, ' + first + ' \uD83D\uDC4B\nHow can we help you today?' }
      : { from: 'agent', ts: openedAt, text: 'Hello! \uD83D\uDC4B\nThanks for contacting VELANTIS. How can we help you today?' };
  }

  var forceEnd = false;
  function render() {
    var list = Object.keys(msgs).map(function (k) { return msgs[k]; }).filter(keep).sort(function (a, b) { return a.ts - b.ts; });
    var prevTop = msgsEl.scrollTop, nearBottom = nearEnd();
    msgsEl.textContent = '';
    var g = greeting(); if (list.length) g.ts = Math.min(g.ts, list[0].ts - 1);
    msgsEl.appendChild(row(g));
    list.forEach(function (m) { msgsEl.appendChild(row(m)); });
    // Rebuilding the list throws the scroll position away, so restore it at once (no sliding): stay at the newest message if the person was there, otherwise stay exactly where they were reading.
    if (nearBottom || forceEnd || list.length < 3) jumpEnd(); else setTop(prevTop);
    forceEnd = false;
  }
  // Scroll helpers. The message list has "scroll-behavior:smooth", so these switch it off for a moment to move INSTANTLY, like WhatsApp does when a chat opens.
  function setTop(y) { msgsEl.style.scrollBehavior = 'auto'; msgsEl.scrollTop = y; msgsEl.style.scrollBehavior = ''; }
  function jumpEnd() { setTop(msgsEl.scrollHeight); }
  function nearEnd() { return msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 120; }

  /* ---------- session flow ---------- */
  function showChat() {
    gate.classList.add('off'); chat.classList.add('on');
    if (pendingText) { ta.value = pendingText; pendingText = ''; autosize(); } // the message a page prepared (not sent: the customer presses send)
    if (rc && !micOK()) endRec(false); syncBtns(); // mic only for signed-in members
    if (!stop) { stop = T.listen(session, addMsg, resetMsgs); }
    render();
    LS.set(seenKey(), String(Date.now())); LS.del(WELCOME_KEY); badge.classList.remove('on'); fab.classList.remove('loop');
    // Only mouse/desktop users get the cursor placed for them. On phones and tablets the keyboard opens when the person TAPS the message box.
    setTimeout(function () { if (!touchLike()) ta.focus({ preventScroll: true }); }, 280);
  }
  function startGuest() {
    session = { id: 'g_' + rid(), type: 'guest', name: 'Guest ' + Math.floor(1000 + Math.random() * 9000), email: '' };
    LS.set('vlc_session', JSON.stringify(session));
    showChat();
  }

  function touchLike() { return mq.matches || matchMedia('(pointer:coarse)').matches; }

  // While the full-screen chat is open on a phone the website behind it is frozen (no scrolling, nothing peeking through)
  var lockY = 0, locked = false;
  function lockPage() {
    if (locked || !mq.matches) return; locked = true;
    var d = document.documentElement, b = document.body;
    lockY = window.pageYOffset || d.scrollTop || 0;
    b.style.position = 'fixed'; b.style.top = (-lockY) + 'px'; b.style.left = '0'; b.style.right = '0'; b.style.width = '100%'; d.style.overflow = 'hidden';
    if (window.lenis && window.lenis.stop) window.lenis.stop();
  }
  function unlockPage() {
    if (!locked) return; locked = false;
    var d = document.documentElement, b = document.body;
    b.style.position = ''; b.style.top = ''; b.style.left = ''; b.style.right = ''; b.style.width = ''; d.style.overflow = '';
    d.style.scrollBehavior = 'auto'; window.scrollTo(0, lockY); d.style.scrollBehavior = '';
    if (window.lenis) { if (window.lenis.scrollTo) window.lenis.scrollTo(lockY, { immediate: true }); if (window.lenis.start) window.lenis.start(); }
  }

  function openPanel() {
    opened = true; hideHint(); session = resolveSession();
    scrim.classList.add('on'); lockPage();
    panel.classList.add('open'); fab.classList.add('open'); fab.setAttribute('aria-expanded', 'true'); fab.setAttribute('aria-label', 'Close live chat');
    syncViewport();
    if (session) { showChat(); landOnNewest(); } else { gate.classList.remove('off'); chat.classList.remove('on'); }
  }
  // Like WhatsApp: every time the chat opens it is already showing the newest message, no scrolling to watch.
  // (Done now, again next frame, and once more if a photo finishes loading and changes the height.)
  function landOnNewest() {
    jumpEnd(); requestAnimationFrame(jumpEnd);
    var until = Date.now() + 1500;
    Array.prototype.forEach.call(msgsEl.querySelectorAll('img'), function (im) { if (!im.complete) im.addEventListener('load', function () { if (Date.now() < until) jumpEnd(); }, { once: true }); });
  }
  function closePanel() {
    if (rc) endRec(false); Object.keys(auds).forEach(function (k) { auds[k].pause(); });
    opened = false; pendingText = ''; panel.classList.remove('open'); fab.classList.remove('open'); fab.setAttribute('aria-expanded', 'false'); fab.setAttribute('aria-label', 'Open live chat'); emo.classList.remove('on');
    scrim.classList.remove('on'); unlockPage();
    if (session) LS.set(seenKey(), String(Date.now()));
    fab.focus({ preventScroll: true });
  }

  /* ---------- sending ---------- */
  function send(text, img, aud) {
    text = (text || '').trim(); if (!text && !img && !aud) return;
    if (!session) return;
    forceEnd = true; // the person just sent something: show it (jump to the newest message)
    var m = { cid: rid(), from: 'user', text: text, ts: Date.now(), name: session.name };
    if (img) m.img = img;
    if (aud) { m.audio = aud.src; m.dur = aud.dur; }
    if (replyTo) { m.reply = replyTo; clearReply(); }
    m.pending = true; addMsg(m);
    var payload = Object.assign({}, m); delete payload.pending;
    T.send(session, payload).then(function () { m.pending = false; scheduleRender(); demoReply(text, !!img, !!aud); })
      .catch(function () { m.pending = false; addMsg({ cid: rid(), from: 'agent', ts: Date.now(), text: 'Message could not be sent. Please check your connection and try again.' }); });
  }
  function submit() {
    if (rc) { endRec(true); return; } // recording: Send finishes it and sends the voice note
    var v = ta.value, img = pendImg; if (!v.trim() && !img) return;
    clearImg(); ta.value = ''; autosize(); emo.classList.remove('on'); send(v, img); if (!ta.readOnly) ta.focus();
  }
  function autosize() { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 110) + 'px'; syncBtns(); }

  /* demo auto-replies (only when no live backend is configured) */
  function demoReply(text, hasImg, hasAud) {
    if (T.mode !== 'local' || !CFG.demoReplies) return;
    var t = text.toLowerCase(), a;
    if (/deliver|ship|abuja|lagos|nigeria|location/.test(t)) a = 'Yes! We deliver to Abuja and across Nigeria. \uD83D\uDE9A';
    else if (/order|track/.test(t)) a = 'Sure! Please share your order number.';
    else if (/pay|price|cost|discount|transfer|card/.test(t)) a = 'Payments are secure. A team member will confirm pricing and payment options with you shortly.';
    else if (/auth|genuine|original|warrant/.test(t)) a = 'Every VELANTIS timepiece is 100% authentic and comes with a warranty.';
    else if (/hi|hello|hey/.test(t)) a = 'Hello! \uD83D\uDC4B How can we help you today?';
    else a = hasAud ? 'Thanks for the voice note! We will listen and reply shortly.' : hasImg ? 'Thanks for the image! We will take a look.' : 'Thanks for your message! A member of our team will reply shortly.';
    setTimeout(function () { var at = nearEnd(); typing.classList.add('on'); if (at) jumpEnd(); }, 500);
    setTimeout(function () {
      // ONE reply object with ONE id. It used to be added twice with two different ids (once to the screen, once through the storage channel that talks back to the page), which showed every reply twice.
      var reply = { cid: 'a' + rid(), from: 'agent', ts: Date.now(), text: a };
      addMsg(reply);
      if (T.mode === 'local') Local.send(session, reply); // saved for page reloads / other tabs; the page ignores it when it comes back because the id is the same
    }, 1900);
  }

  /* ---------- reply to a message ---------- */
  function replySnap(m) {
    return { cid: m.cid, from: m.from === 'user' ? 'user' : 'agent', name: m.name || '', kind: m.audio ? 'audio' : (m.img ? 'img' : 'text'), text: (m.text || '').replace(/\s+/g, ' ').trim().slice(0, 120) };
  }
  function rpText(r) {
    if (r.kind === 'audio') return '\uD83C\uDFA4 Voice note';
    if (r.kind === 'img') return '\uD83D\uDCF7 ' + (r.text || 'Photo');
    return r.text || '';
  }
  function qtBuild(r) {
    var q = el('div', 'qt'), n = el('div', 'qn'), t = el('div', 'qs');
    q.dataset.cid = r.cid; n.textContent = r.from === 'user' ? 'You' : 'Support'; t.textContent = rpText(r);
    q.appendChild(n); q.appendChild(t);
    return q;
  }
  function setReply(m) {
    if (!m || !m.cid || rc) return;
    replyTo = replySnap(m);
    rpn.textContent = replyTo.from === 'user' ? 'You' : 'Support'; rps.textContent = rpText(replyTo);
    var at = nearEnd(); rp.classList.add('on'); if (at) jumpEnd();
    ta.readOnly = false; ta.focus();
  }
  function clearReply() { replyTo = null; rp.classList.remove('on'); }
  // tapping a quote scrolls to the original message and flashes it
  function jumpTo(cid) {
    var rows = msgsEl.querySelectorAll('.row');
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].dataset.cid !== cid) continue;
      (function (r) {
        var top = msgsEl.scrollTop + r.getBoundingClientRect().top - msgsEl.getBoundingClientRect().top - (msgsEl.clientHeight - r.offsetHeight) / 2;
        msgsEl.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        r.classList.add('hl'); setTimeout(function () { r.classList.remove('hl'); }, 1500);
      })(rows[i]);
      return;
    }
  }

  /* image preview inside the message box (with a small cancel button) */
  function showImg(dataUrl) {
    var at = nearEnd();
    pendImg = dataUrl; pvImg.src = dataUrl; pv.classList.add('on'); ta.placeholder = 'Add a caption...'; syncBtns();
    if (at) jumpEnd();
    ta.readOnly = false; ta.focus(); // ready to type a caption straight away
  }
  function clearImg() {
    pendImg = null; pvImg.removeAttribute('src'); pv.classList.remove('on'); ta.placeholder = 'Type a message...'; file.value = ''; syncBtns();
  }

  /* image attach: downscale to keep messages small */
  function attach(f) {
    if (!f || !/^image\//.test(f.type)) return;
    var rd = new FileReader();
    rd.onload = function () {
      var im = new Image();
      im.onload = function () {
        var max = 800, s = Math.min(1, max / Math.max(im.width, im.height));
        var c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        showImg(c.toDataURL('image/jpeg', 0.72)); // preview in the message box; it is only sent when Send is pressed
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  }

  /* ---------- voice notes ---------- */
  var VN_MAX = Math.max(5, Math.min(120, CFG.voiceMax || 30)); // seconds; recording stops and sends itself at this length
  var voiceOn = !(CFG.voice === false || /^(off|false|0|no)$/i.test(String(CFG.voice)));
  var micHW = voiceOn && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  // Voice notes are for signed-in members only: guests never get the mic button.
  function micOK() { return micHW && !!session && session.type === 'user'; }
  var rc = null, rcBusy = false, auds = {};
  function fmtDur(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  // The mic takes the Send button's place while the box is empty; Send comes back as soon as there is text or an image (or while recording).
  function syncBtns() {
    var has = !!(ta.value.trim() || pendImg), on = !!rc;
    comp.classList.toggle('recing', on);
    bMic.classList.toggle('hid', !micOK() || has || on);
    bSend.classList.toggle('hid', micOK() && !has && !on);
  }
  function pickMime() {
    var c = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];
    for (var i = 0; i < c.length; i++) { try { if (MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) {} }
    return '';
  }
  function micError(e) {
    var n = e && e.name, t = 'Voice notes are not available on this device.';
    if (n === 'NotAllowedError' || n === 'SecurityError') t = 'Microphone access is blocked. Please allow the microphone in your browser settings and try again.';
    else if (n === 'NotFoundError') t = 'No microphone was found on this device.';
    addMsg({ cid: rid(), from: 'agent', ts: Date.now(), text: t });
  }
  function startRec() {
    if (rc || rcBusy || !micOK()) return;
    ta.blur(); emo.classList.remove('on'); rcBusy = true;
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      rcBusy = false;
      var mime = pickMime(), mr, opts = { audioBitsPerSecond: 24000 };
      if (mime) opts.mimeType = mime;
      try { mr = new MediaRecorder(stream, opts); }
      catch (e) { try { mr = new MediaRecorder(stream); } catch (e2) { stream.getTracks().forEach(function (t) { t.stop(); }); micError(e2); return; } }
      var r = { mr: mr, stream: stream, chunks: [], t0: Date.now(), send: false, stopping: false, timer: null };
      rc = r;
      mr.ondataavailable = function (e) { if (e.data && e.data.size) r.chunks.push(e.data); };
      mr.onstop = function () {
        clearInterval(r.timer); r.stream.getTracks().forEach(function (t) { t.stop(); });
        var ms = Date.now() - r.t0;
        if (rc === r) rc = null; syncBtns();
        if (!r.send || ms < 800 || !r.chunks.length) return; // cancelled, or just an accidental tap
        var blob = new Blob(r.chunks, { type: mr.mimeType || mime || 'audio/webm' }), dur = Math.max(1, Math.round(ms / 1000));
        var rd = new FileReader(); rd.onload = function () { send('', null, { src: rd.result, dur: dur }); }; rd.readAsDataURL(blob);
      };
      mr.start();
      rTime.textContent = '0:00'; syncBtns();
      r.timer = setInterval(function () { var sec = Math.floor((Date.now() - r.t0) / 1000); rTime.textContent = fmtDur(sec); if (sec >= VN_MAX) endRec(true); }, 250);
    }).catch(function (e) { rcBusy = false; micError(e); });
  }
  function endRec(doSend) {
    if (!rc || rc.stopping) return;
    var r = rc; r.stopping = true; r.send = doSend; clearInterval(r.timer);
    try { r.mr.stop(); } catch (e) { r.stream.getTracks().forEach(function (t) { t.stop(); }); rc = null; syncBtns(); }
  }

  /* playing voice notes in the chat */
  function vnBuild(m) {
    var box = el('div', 'vn'); box.dataset.cid = m.cid;
    var p = el('button', 'vp', I.play); p.type = 'button'; p.setAttribute('aria-label', 'Play voice note');
    var ln = el('div', 'vline'); ln.appendChild(el('div', 'vfill'));
    var tr = el('div', 'vtrack'); tr.appendChild(ln);
    box.appendChild(p); box.appendChild(tr); box.appendChild(el('span', 'vt', fmtDur(m.dur)));
    return box;
  }
  function vnPaint(box, m) {
    var a = auds[m.cid], dur = m.dur || (a && isFinite(a.duration) ? a.duration : 0), cur = a ? a.currentTime : 0, playing = !!(a && !a.paused && !a.ended);
    box.querySelector('.vp').innerHTML = playing ? I.pause : I.play;
    box.querySelector('.vfill').style.width = (dur ? Math.min(100, cur / dur * 100) : 0) + '%';
    box.querySelector('.vt').textContent = fmtDur(cur > 0 ? cur : dur);
  }
  function vnRefresh(cid) {
    var boxes = msgsEl.querySelectorAll('.vn');
    for (var i = 0; i < boxes.length; i++) if (boxes[i].dataset.cid === cid && msgs[cid]) vnPaint(boxes[i], msgs[cid]);
  }
  function getAud(cid) {
    var a = auds[cid]; if (a) return a;
    a = auds[cid] = new Audio(msgs[cid].audio); a.preload = 'auto';
    ['play', 'pause', 'timeupdate', 'ended', 'loadedmetadata'].forEach(function (ev) { a.addEventListener(ev, function () { if (ev === 'ended') a.currentTime = 0; vnRefresh(cid); }); });
    return a;
  }
  function vnPlay(a, cid) {
    Object.keys(auds).forEach(function (k) { if (k !== cid && !auds[k].paused) auds[k].pause(); }); // one at a time
    var pr = a.play(); if (pr && pr.catch) pr.catch(function () {});
  }

  /* mobile keyboard: keep panel exactly as tall as the visible viewport */
  function syncViewport() {
    var vv = window.visualViewport;
    // Measure BEFORE the panel is resized: was the person already looking at the newest message? (Only then may we keep them pinned to the bottom.)
    var wasAtEnd = !opened || nearEnd();
    // The site shows phones at 95% (html{zoom:.95} in style.css) and that zoom also shrinks this fixed panel, which is what left a strip of the page
    // showing under the chat. Divide by the page zoom so the panel always fills the real screen, whatever the zoom is set to.
    var z = parseFloat(getComputedStyle(document.documentElement).zoom); if (!(z > 0)) z = 1;
    panel.style.setProperty('--vh', ((vv ? vv.height : window.innerHeight) / z) + 'px');
    panel.style.setProperty('--vt', ((vv ? vv.offsetTop : 0) / z) + 'px');
    // Only re-pin to the newest message when the person was already there (e.g. the keyboard just opened). If they scrolled up to read older messages, leave them where they are,
    // otherwise every viewport event (keyboard, address bar, visualViewport scroll) snapped the list back to the bottom and older messages could not be reached.
    if (opened && root.activeElement === ta && wasAtEnd) jumpEnd();
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', syncViewport); visualViewport.addEventListener('scroll', function () { if (opened) syncViewport(); }); }
  window.addEventListener('orientationchange', function () { setTimeout(syncViewport, 250); });
  window.addEventListener('resize', function () { if (opened) syncViewport(); });

  /* ---------- movable chat button ---------- */
  // Desktop (mouse): PRESS AND HOLD THE LEFT MOUSE BUTTON on the button and drag, or DOUBLE-CLICK it to pick it up (it follows the pointer; click anywhere, or press Esc, to put it down).
  // Touch screens: press and hold the button, then drag it anywhere. When let go it slides to the nearest side (left or right, never the middle); the height stays where it was dropped.
  // The spot is remembered on this device. The normal spot (bottom-right) is used until someone moves it. On desktop the chat window opens on the same side as the button.
  var POS_KEY = 'vlc_fab_pos';
  var pos = json(LS.get(POS_KEY));
  if (!pos || (pos.s !== 'l' && pos.s !== 'r') || !isFinite(pos.b)) pos = null;
  var press = null, suppressClick = false, moveMode = false, lastPtr = '';

  /* ---------- first-time hint: tells phone/tablet users the button can be moved ---------- */
  // Shows ONCE per device, a few seconds after the page loads, only while the button is floating (where it can really be moved).
  // A small espresso bubble above the button says "Hold & drag to move me" and the button gives a little sideways nudge.
  // It never blocks touches, vanishes on its own after ~7s, and is gone for good once seen or once the person has moved the button.
  var HINT_KEY = 'vlc_hint_done', hintT1 = 0, hintT2 = 0;
  var hint = el('div', 'hint'); hint.setAttribute('role', 'status'); hint.setAttribute('aria-live', 'polite');
  hint.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg><span>Hold &amp; drag to move me</span>';
  wF.appendChild(hint);
  function hideHint() { clearTimeout(hintT1); clearTimeout(hintT2); hint.classList.remove('on'); fab.classList.remove('nudge'); }
  function showHint() {
    if (!CFG.launcher || LS.get(HINT_KEY) || pos || opened || press || document.hidden || fab.classList.contains('inline') || !touchLike()) return;
    var r = fab.getBoundingClientRect(), z = pageZoom(), right = r.left + r.width / 2 > window.innerWidth / 2, h = hint.offsetHeight || 40;
    var above = r.top - h - 14 >= 8;
    hint.style.top = ((above ? r.top - h - 14 : r.bottom + 14) / z) + 'px';
    if (right) { hint.style.right = Math.max(8, (window.innerWidth - r.right) / z) + 'px'; hint.style.left = 'auto'; }
    else { hint.style.left = Math.max(8, r.left / z) + 'px'; hint.style.right = 'auto'; }
    hint.classList.toggle('r', right); hint.classList.toggle('dn', !above);
    fab.style.setProperty('--nx', (right ? -10 : 10) + 'px');
    hint.classList.add('on'); fab.classList.add('nudge');
    LS.set(HINT_KEY, '1'); // shown once; never again on this device
    hintT1 = setTimeout(hideHint, 7000);
  }
  fab.addEventListener('pointerdown', hideHint);
  window.addEventListener('orientationchange', hideHint);
  var probe = el('div'); probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom,0px)'; wF.appendChild(probe);
  function pageZoom() { var z = parseFloat(getComputedStyle(document.documentElement).zoom); return z > 0 ? z : 1; }
  function safeBottom() { return parseFloat(getComputedStyle(probe).paddingBottom) || 0; }
  function floorB() { return mq.matches ? (fab.classList.contains('lift') ? 96 : 14) : 20; } // never lower than the normal spot (keeps it above the phone's bottom bar)
  function clampB(b) { var min = floorB(), max = window.innerHeight / pageZoom() - (fab.offsetHeight || 66) - 80 - safeBottom(); return Math.max(min, Math.min(b, Math.max(min, max))); } // and never up under the site header
  function applyPos() {
    if (!pos || fab.classList.contains('inline')) { fab.classList.remove('l'); fab.style.bottom = ''; panel.classList.remove('left'); return; }
    fab.classList.toggle('l', pos.s === 'l'); panel.classList.toggle('left', pos.s === 'l');
    fab.style.bottom = 'calc(' + clampB(pos.b) + 'px + env(safe-area-inset-bottom, 0px))';
  }
  function startDrag() {
    if (!press) return;
    var r = fab.getBoundingClientRect(), z = pageZoom();
    press.active = true; suppressClick = true; hideHint();
    press.ox = press.x0 - r.left; press.oy = press.y0 - r.top; press.w = r.width; press.h = r.height;
    fab.classList.add('drag');
    fab.style.right = 'auto'; fab.style.bottom = 'auto'; fab.style.left = (r.left / z) + 'px'; fab.style.top = (r.top / z) + 'px';
    try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) {}
  }
  function dropFab() {
    var z = pageZoom(), r = fab.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    pos = { s: cx < window.innerWidth / 2 ? 'l' : 'r', b: clampB((window.innerHeight - cy) / z - (fab.offsetHeight || 66) / 2 - safeBottom()) };
    LS.set(POS_KEY, JSON.stringify(pos)); LS.set(HINT_KEY, '1');
    fab.classList.remove('drag'); fab.style.left = ''; fab.style.top = ''; fab.style.right = '';
    applyPos();
    // slide from where it was dropped to its final spot
    var r2 = fab.getBoundingClientRect();
    fab.style.transition = 'none';
    fab.style.transform = 'translate(' + ((cx - (r2.left + r2.width / 2)) / z) + 'px,' + ((cy - (r2.top + r2.height / 2)) / z) + 'px)';
    void fab.offsetWidth;
    fab.style.transition = 'transform .28s cubic-bezier(.2,.8,.2,1)'; fab.style.transform = '';
    setTimeout(function () { fab.style.transition = ''; suppressClick = false; }, 400);
  }
  function endPress(e) {
    if (!press || (e && e.pointerId !== undefined && e.pointerId !== press.id)) return;
    var p = press; press = null; clearTimeout(p.timer);
    try { fab.releasePointerCapture(p.id); } catch (err) {}
    if (p.active) dropFab();
  }
  fab.addEventListener('pointerdown', function (e) {
    lastPtr = e.pointerType;
    var mouse = e.pointerType === 'mouse';
    if ((mouse && e.button !== 0) || opened || fab.classList.contains('inline') || press) return; // mouse: left button only (a quick click still opens the chat)
    press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, active: false, mouse: mouse, timer: setTimeout(startDrag, 450) };
    try { fab.setPointerCapture(e.pointerId); } catch (err) {}
  });
  fab.addEventListener('pointermove', function (e) {
    if (!press || e.pointerId !== press.id) return;
    if (!press.active) { // moved before the hold finished
      var th = press.mouse ? 6 : 10;
      if (Math.abs(e.clientX - press.x0) > th || Math.abs(e.clientY - press.y0) > th) {
        if (press.mouse) { clearTimeout(press.timer); startDrag(); return; } // mouse held down + moved = start dragging straight away
        var p = press; press = null; clearTimeout(p.timer); try { fab.releasePointerCapture(p.id); } catch (err) {} }
      return;
    }
    moveFab(e);
  });
  function moveFab(e) {
    var z = pageZoom(), x = Math.max(0, Math.min(e.clientX - press.ox, window.innerWidth - press.w)), y = Math.max(0, Math.min(e.clientY - press.oy, window.innerHeight - press.h));
    fab.style.left = (x / z) + 'px'; fab.style.top = (y / z) + 'px';
  }
  // Double-click (desktop): the button sticks to the pointer until you click anywhere (or press Esc).
  function onFollow(e) { if (press && press.active) moveFab(e); }
  function onDropClick(e) { e.preventDefault(); e.stopPropagation(); endMove(); }
  function onDropKey(e) { if (e.key === 'Escape') endMove(); }
  function endMove() {
    if (!moveMode) return;
    moveMode = false; press = null;
    window.removeEventListener('pointermove', onFollow, true);
    window.removeEventListener('click', onDropClick, true);
    window.removeEventListener('keydown', onDropKey, true);
    dropFab();
  }
  fab.addEventListener('dblclick', function (e) {
    if (lastPtr === 'touch' || lastPtr === 'pen' || fab.classList.contains('inline') || moveMode) return;
    if (opened) closePanel(); // the two clicks of the double-click opened it; put it away again
    press = { id: null, x0: e.clientX, y0: e.clientY, active: false, mouse: true };
    startDrag(); moveMode = true;
    window.addEventListener('pointermove', onFollow, true);
    window.addEventListener('click', onDropClick, true);
    window.addEventListener('keydown', onDropKey, true);
  });
  fab.addEventListener('pointerup', endPress);
  fab.addEventListener('pointercancel', endPress);
  fab.addEventListener('lostpointercapture', endPress);
  fab.addEventListener('contextmenu', function (e) { if (press) e.preventDefault(); }); // phones show a menu on long-press; not while holding the button
  window.addEventListener('resize', function () { if (!(press && press.active)) applyPos(); });

  syncBtns();

  /* ---------- events ---------- */
  fab.addEventListener('click', function (e) { if (e.detail > 1) return; /* 2nd click of a double-click */ if (suppressClick) { suppressClick = false; return; } if (opened) closePanel(); else openPanel(); });
  bClose.addEventListener('click', closePanel);
  bMin.addEventListener('click', closePanel);
  gate.addEventListener('click', function (e) {
    var a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'guest') startGuest();
    else { var sep = CFG.loginUrl.indexOf('?') > -1 ? '&' : '?'; location.href = CFG.loginUrl + sep + 'redirect=' + encodeURIComponent(location.pathname + location.search); }
  });
  bSend.addEventListener('click', submit);
  rpx.addEventListener('click', function () { clearReply(); if (!touchLike()) ta.focus(); });
  // desktop: the Reply button beside a message; both: tap a quote to jump to the original
  msgsEl.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.rbtn');
    if (b) { var rw = b.closest('.row'); if (rw) setReply(msgs[rw.dataset.cid]); return; }
    var q = e.target.closest && e.target.closest('.qt'); if (q) jumpTo(q.dataset.cid);
  });
  // phone: swipe a message sideways to reply (either direction). Vertical scrolling is untouched: the rows only handle sideways movement.
  var sw = null, SW_GO = 56, SW_MAX = 72;
  function swReset(row, animate) {
    if (!row) return;
    row.style.transition = animate ? 'transform .2s ease' : '';
    row.style.transform = ''; row.style.removeProperty('--sx'); row.style.removeProperty('--p');
    row.classList.remove('swr', 'swl');
    setTimeout(function () { row.style.transition = ''; row.classList.remove('sw'); }, animate ? 220 : 0);
  }
  msgsEl.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'touch' || sw) return;
    var r = e.target.closest && e.target.closest('.row'); if (!r || !r.dataset.cid || !msgs[r.dataset.cid]) return;
    if (e.target.closest('.vtrack, .vp')) return; // dragging the voice-note bar is for seeking
    sw = { id: e.pointerId, row: r, x0: e.clientX, y0: e.clientY, on: false, hit: false, dir: 1 };
  });
  msgsEl.addEventListener('pointermove', function (e) {
    if (!sw || e.pointerId !== sw.id) return;
    var dx = e.clientX - sw.x0, dy = e.clientY - sw.y0;
    if (!sw.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } // the person is scrolling
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      sw.on = true; sw.dir = dx > 0 ? 1 : -1;
      sw.row.classList.add('sw', sw.dir > 0 ? 'swr' : 'swl'); sw.row.style.transition = 'none';
    }
    var mag = dx * sw.dir > 0 ? Math.min(Math.abs(dx), SW_MAX) : 0;
    sw.row.style.setProperty('--sx', (mag * sw.dir) + 'px'); sw.row.style.setProperty('--p', Math.min(1, mag / SW_GO));
    sw.row.style.transform = 'translateX(' + (mag * sw.dir) + 'px)';
    if (mag >= SW_GO && !sw.hit) { sw.hit = true; try { if (navigator.vibrate) navigator.vibrate(12); } catch (err) {} }
    else if (mag < SW_GO) sw.hit = false;
  });
  function swEnd(e, ok) {
    if (!sw || e.pointerId !== sw.id) return;
    var s2 = sw; sw = null;
    if (!s2.on) return;
    swReset(s2.row, true);
    if (ok && s2.hit) setReply(msgs[s2.row.dataset.cid]);
  }
  msgsEl.addEventListener('pointerup', function (e) { swEnd(e, true); });
  msgsEl.addEventListener('pointercancel', function (e) { swEnd(e, false); });
  bMic.addEventListener('click', startRec);
  bMic.addEventListener('mousedown', function (e) { e.preventDefault(); });
  bRecX.addEventListener('click', function () { endRec(false); });
  msgsEl.addEventListener('click', function (e) {
    var box = e.target.closest && e.target.closest('.vn'); if (!box) return;
    var cid = box.dataset.cid, m = msgs[cid]; if (!m || !m.audio) return;
    var tr = e.target.closest('.vtrack'), a = getAud(cid);
    if (tr) { // click the bar to jump to that spot
      var rc2 = tr.getBoundingClientRect(), dur = m.dur || (isFinite(a.duration) ? a.duration : 0);
      if (dur && rc2.width) { try { a.currentTime = Math.max(0, Math.min(1, (e.clientX - rc2.left) / rc2.width)) * dur; } catch (err) {} }
      if (a.paused) vnPlay(a, cid); else vnRefresh(cid);
    } else if (e.target.closest('.vp')) { if (a.paused) vnPlay(a, cid); else a.pause(); }
  });
  pvX.addEventListener('click', function () { clearImg(); if (!touchLike()) ta.focus(); });
  // tapping the preview area / empty part of the box puts the cursor in the text box
  field.addEventListener('click', function (e) { if (e.target === ta || e.target.closest('button')) return; ta.readOnly = false; ta.focus(); });
  // click a picture in the chat to view it full size
  msgsEl.addEventListener('click', function (e) { var t = e.target; if (t.tagName === 'IMG' && t.closest('.bub') && t.src) openLb(t.src); });
  lb.addEventListener('click', closeLb);
  bBack.addEventListener('click', closePanel);
  // the keyboard opens/closes a moment after focus changes, so re-measure the visible screen a few times
  function settle() { [0, 120, 300, 600].forEach(function (ms) { setTimeout(syncViewport, ms); }); }
  ta.addEventListener('focus', settle); ta.addEventListener('blur', settle);
  ta.addEventListener('input', autosize);
  // Touch screens: when the person drags the message list to read, put the keyboard away (like Messenger/Telegram). Otherwise the message box stays focused behind the scrolling and the keyboard fights the scroll / pops back up.
  // It only listens (passive), never blocks scrolling, and only acts while the message box is focused. Tapping the message box or sending a message brings the keyboard back as before.
  var dragY = null;
  msgsEl.addEventListener('touchstart', function (e) { dragY = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
  msgsEl.addEventListener('touchmove', function (e) {
    if (dragY == null || root.activeElement !== ta) return;
    if (Math.abs(e.touches[0].clientY - dragY) > 10) { dragY = null; ta.blur(); }
  }, { passive: true });
  msgsEl.addEventListener('touchend', function () { dragY = null; }, { passive: true });
  msgsEl.addEventListener('touchcancel', function () { dragY = null; }, { passive: true });
  // Keyboard only on purpose: on touch screens the message box stays read-only (nothing can pop the keyboard up while you scroll). A real tap on the box unlocks it and the keyboard opens as normal; it locks again when it loses focus.
  function lockBox() { ta.readOnly = touchLike() && root.activeElement !== ta; }
  ta.addEventListener('mousedown', function () { ta.readOnly = false; });
  ta.addEventListener('blur', function () { if (touchLike()) ta.readOnly = true; });
  bSend.addEventListener('mousedown', function (e) { e.preventDefault(); }); // tapping Send must not pull focus off the message box, so the keyboard stays exactly as it was
  ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
  bEmo.addEventListener('click', function () { emo.classList.toggle('on'); });
  emo.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; ta.value += b.textContent; if (!touchLike()) ta.focus(); autosize(); });
  bClip.addEventListener('click', function () { file.click(); });
  file.addEventListener('change', function () { attach(file.files[0]); file.value = ''; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (lb.classList.contains('on')) closeLb(); else if (opened) closePanel(); } });
  window.addEventListener('storage', function (e) { if (e.key === CFG.userKey || e.key === 'vlc_session') { var was = session && session.id; session = resolveSession(); if (opened && (session ? session.id : null) !== was) { if (stop) { stop(); stop = null; } msgs = {}; if (session) showChat(); else { gate.classList.remove('off'); chat.classList.remove('on'); } } } });

  /* ---------- mount ---------- */
  var mq = window.matchMedia('(max-width:520px)');
  function place() {
    hostF.style.display = CFG.launcher ? '' : 'none';
    var slot = document.getElementById('velantis-chat-slot') || document.querySelector('[data-livechat-slot]');
    if (mq.matches && slot) {            // mobile + slot found: button sits in the page and scrolls with it
      if (hostF.parentNode !== slot) slot.appendChild(hostF);
      fab.classList.add('inline'); fab.classList.remove('lift'); hideHint();
    } else {                             // desktop (floating), or mobile fallback lifted above the bottom nav
      if (hostF.parentNode !== document.body) document.body.appendChild(hostF);
      fab.classList.remove('inline'); fab.classList.toggle('lift', mq.matches);
    }
    lockBox();
    applyPos();
  }
  if (mq.addEventListener) mq.addEventListener('change', place); else if (mq.addListener) mq.addListener(place);
  function onWidth() { if (!mq.matches) { unlockPage(); scrim.classList.remove('on'); } else if (opened) { scrim.classList.add('on'); lockPage(); syncViewport(); } }
  if (mq.addEventListener) mq.addEventListener('change', onWidth); else if (mq.addListener) mq.addListener(onWidth);
  function mount() {
    document.body.appendChild(host);
    place();
    fab.classList.add('pulse');
    hintT2 = setTimeout(showHint, 5000);
    // Background listener so the unread badge works before the chat is opened
    if (session) { stop = T.listen(session, addMsg, resetMsgs); updateBadge(); }
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  /* tiny public API:  VelantisChat.open() / .close() \u2014 handy for a "Chat with us" link */
  window.addEventListener('storage', function (e) { if (e.key === WELCOME_KEY || e.key === CFG.userKey) { session = resolveSession(); if (!opened) updateBadge(); } });
  /* VelantisChat.open()  opens the chat.  VelantisChat.open({ text: 'Hello...' })  opens it with that text already typed in the message box. */
  function openChat(o) { if (o && typeof o.text === 'string') pendingText = o.text.slice(0, 1000); openPanel(); }
  window.VelantisChat = { open: openChat, close: closePanel, refresh: function () { session = resolveSession(); if (!opened) updateBadge(); } };
})();