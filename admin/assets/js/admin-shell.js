/* =====================================================================
   admin-shell.js  —  the frame shared by EVERY admin page
   Builds the sidebar and the top bar, and runs search, notifications,
   the profile menu, the mobile drawer and toasts.
   To add a page: add it to NAV below, then include this file.
   A NAV item with built:false only shows a "coming soon" toast; flip it
   to built:true when the page exists.
   WHO SEES WHAT: AdminAPI.getAdmin() returns access[] (page ids). The owner has ['*'];
   a team member has the list the owner picked for them on the Team page. The sidebar, search and bell show only what the
   person may open, and a page they may not open sends them to their first allowed page.
   ownerOnly:true on a NAV item (Team, Settings) means the owner only and it can never be given to a team member. This is for looks only:
   the server must still refuse (403) every endpoint a person has no access to.
   ===================================================================== */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const NAV = [
    { id: 'overview',  label: 'Overview',      icon: 'home',      href: '/admin/admin-home.html',          built: true },
    { id: 'orders',    label: 'Orders',        icon: 'bag',       href: '/admin/admin-orders.html',        built: true, badge: 'orders' },
    { id: 'products',  label: 'Products',      icon: 'tag',       href: '/admin/admin-products.html', built: true },
    { id: 'customers', label: 'Customers',     icon: 'users',     href: '/admin/admin-customers.html', built: true },
    { id: 'analytics', label: 'Analytics',     icon: 'chart',     href: '/admin/admin-analytics.html', built: true },
    { id: 'reports',   label: 'Reports',       icon: 'report',    href: '/admin/admin-reports.html',   built: true },
    { id: 'live',      label: 'Live Visitors', icon: 'pulse',     href: '/admin/admin-live-visitors.html', built: true, dot: true },
    { id: 'marketing', label: 'Marketing',     icon: 'megaphone', href: '/admin/admin-marketing.html', built: true },
    { id: 'reviews',   label: 'Reviews',       icon: 'star',      href: '/admin/admin-reviews.html', built: true, badge: 'reviews' },
    { id: 'chat',      label: 'Live Chat',     icon: 'chat',      href: '/admin/admin-live-chat.html', built: true, badge: 'chat' },
    { id: 'team',      label: 'Team',          icon: 'shield',    href: '/admin/admin-team.html',      built: true, ownerOnly: true },
    { id: 'settings',  label: 'Settings',      icon: 'gear',      href: '/admin/admin-settings.html', built: true, ownerOnly: true }
  ];

  /* which page a bell alert / search result belongs to, so a team member only gets the ones for pages they may open */
  const ALERT_PAGE = { order: 'orders', chat: 'chat', stock: 'products', review: 'reviews' };
  const FIND_PAGE = { order: 'orders', product: 'products', customer: 'customers', chat: 'chat', review: 'reviews' };
  let canOpen = () => true;   /* set in mount() from AdminAPI.getAdmin().access; ids not in the list (and unknown ones) are refused */

  /* stroke icons on a 24px grid, drawn inline so there are no external files */
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r=".6" fill="currentColor"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
    chart: '<path d="M3 3v18h18"/><path d="M8 17v-6"/><path d="M13 17V7"/><path d="M18 17v-4"/>',
    pulse: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    megaphone: '<path d="m3 11 18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    percent: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
    file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3L7 14.2 2 9.3l6.9-1z"/>',
    chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/>',
    gear: '<path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.2a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.8l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.2a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.2a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.8v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.2a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    search: '<circle cx="11" cy="11" r="7.5"/><path d="m21 21-4.3-4.3"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/>',
    cal: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    up: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
    dn: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    ext: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    report: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 17v-3M12 17v-5M16 17v-2"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'
  };
  const icon = (n, c) => '<svg class="ic' + (c ? ' ' + c : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + P[n] + '</svg>';

  /* the little round picture / initial for the signed-in admin (the picture is set on the Settings page, Profile) */
  const safePic = u => /^(data:image\/(png|jpe?g|webp);base64,|https:\/\/|\/)/i.test(u || '') ? u : '';
  const avatarHTML = me => safePic(me.avatar) ? '<img src="' + esc(me.avatar) + '" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover;display:block">' : esc(me.initial);

  /* ---------- formatting helpers shared by all admin pages ---------- */
  const fmt = {
    naira: n => '₦' + Math.round(n).toLocaleString('en-US'),
    compact: n => n >= 1e6 ? '₦' + +(n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? '₦' + +(n / 1e3).toFixed(0) + 'K' : '₦' + n,
    date: t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    short: t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    hour: t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric' }),
    ago: t => { const m = Math.max(1, Math.round((Date.now() - t) / 6e4)); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
  };

  /* ---------- toast ---------- */
  let toastTimer;
  function toast(msg) {
    const t = $('#admToast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
  }
  /* links to pages that do not exist yet only show a message (see NAV / data-soon) */
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-soon]'); if (!a) return;
    e.preventDefault(); toast((a.dataset.soon || 'This page') + ' is coming in the next step.');
  });

  /* ---------- small dropdown helper: button + panel, closes on Esc / outside click ---------- */
  const menus = [];
  function dropdown(btn, panel, onOpen) {
    const close = () => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    const open = () => { menus.forEach(m => m.close()); panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); onOpen && onOpen(); };
    btn.addEventListener('click', e => { e.stopPropagation(); panel.hidden ? open() : close(); });
    panel.addEventListener('click', e => e.stopPropagation());
    menus.push({ close });
    return { open, close };
  }
  document.addEventListener('click', () => menus.forEach(m => m.close()));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { menus.forEach(m => m.close()); setDrawer(false); } });

  /* ---------- desktop sidebar: close / open ----------
     The button in the top bar (#admSbToggle, desktop + tablet only) hides the sidebar completely and gives its space back to the page;
     press it again to bring the sidebar back. The choice is remembered in localStorage ('velantis_admin_sb') and put on <html class="sb-collapsed">
     as soon as this script runs, so the page does not jump on reload. The layout rules are at the end of admin.css ("SIDEBAR CLOSE / OPEN"). */
  const SB_KEY = 'velantis_admin_sb';
  const sbStored = () => { try { return localStorage.getItem(SB_KEY) === '1'; } catch (e) { return false; } };
  function setSidebar(closed, save) {
    document.documentElement.classList.toggle('sb-collapsed', closed);
    const b = $('#admSbToggle');
    if (b) { b.setAttribute('aria-expanded', closed ? 'false' : 'true'); b.setAttribute('aria-label', closed ? 'Open sidebar' : 'Close sidebar'); b.title = closed ? 'Open sidebar' : 'Close sidebar'; }
    if (save) { try { localStorage.setItem(SB_KEY, closed ? '1' : '0'); } catch (e) {} }
  }
  setSidebar(sbStored(), false);
  addEventListener('storage', e => { if (e.key === SB_KEY) setSidebar(e.newValue === '1', false); });   /* keep other open admin tabs in step */

  /* ---------- mobile drawer ---------- */
  function setDrawer(on) {
    document.body.classList.toggle('drawer-open', on);
    const b = $('#admMenuBtn'); if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
  }

  /* ---------- light / dark mode ----------
     Light is the default. The choice is remembered in localStorage ('velantis_admin_theme') and put on <html data-theme="dark">
     by a tiny script in each page's <head> before the page paints, so there is no flash. The colours live in admin-theme.css. */
  const THEME_KEY = 'velantis_admin_theme';
  const theme = {
    get: () => document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light',
    apply(t) {
      if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark'); else document.documentElement.removeAttribute('data-theme');
      const next = t === 'dark' ? 'light' : 'dark', b = $('#admTheme'), l = $('#admThemeLbl');
      if (b) { b.setAttribute('aria-label', 'Switch to ' + next + ' mode'); b.title = 'Switch to ' + next + ' mode'; }
      if (l) l.textContent = next === 'dark' ? 'Dark mode' : 'Light mode';
    },
    set(t) { theme.apply(t); try { localStorage.setItem(THEME_KEY, t); } catch (e) { } },
    toggle() { theme.set(theme.get() === 'dark' ? 'light' : 'dark'); }
  };
  function initTheme() {
    theme.apply(theme.get());
    ['#admTheme', '#admThemeItem'].forEach(s => { const b = $(s); b && b.addEventListener('click', () => theme.toggle()); });
    addEventListener('storage', e => { if (e.key === THEME_KEY) theme.apply(e.newValue === 'dark' ? 'dark' : 'light'); });   /* keep other open admin tabs in step */
  }

  /* ---------- build the frame ---------- */
  async function mount(opts) {
    const A = window.AdminAPI, active = opts.page;
    const [me, store, badges] = await Promise.all([A.getAdmin(), A.getStore(), A.getNavBadges()]);
    const access = Array.isArray(me.access) ? me.access : ['*'], owner = access.includes('*');
    canOpen = id => { const n = NAV.find(x => x.id === id); return n && n.ownerOnly ? owner : (owner || access.includes(id)); };
    const nav = NAV.filter(n => canOpen(n.id));

    $('#admSidebar').innerHTML =
      '<a class="sb-logo" href="/admin/admin-home.html" aria-label="Velantis admin overview"><img src="/assets/images/velantis.webp" width="560" height="280" alt="Velantis"></a>' +
      '<nav class="sb-nav" aria-label="Admin"><ul>' + nav.map(n => {
        const b = n.badge && badges[n.badge] ? '<span class="sb-badge' + (n.badge === 'chat' ? ' red' : '') + '" aria-label="' + badges[n.badge] + ' new">' + badges[n.badge] + '</span>' : '';
        return '<li><a href="' + n.href + '"' + (n.id === active ? ' aria-current="page"' : '') + (n.built ? '' : ' data-soon="' + n.label + '"') + ' title="' + n.label + '">' +
          icon(n.icon) + '<span class="sb-label">' + n.label + '</span>' + (n.dot ? '<span class="sb-dot" aria-hidden="true"></span>' : '') + b + '</a></li>';
      }).join('') + '</ul></nav>' +
      '<div class="sb-foot"><div class="sb-store"><span class="status ' + (store.online ? 'on' : 'off') + '"></span><span class="sb-label">Store ' + (store.online ? 'online' : 'offline') + '</span></div>' +
      '<a class="sb-view" href="' + esc(store.url) + '" target="_blank" rel="noopener" title="View store"><span class="sb-label">View Store</span>' + icon('ext') + '</a>' +
      (owner ? '<a class="sb-me" href="/admin/admin-settings.html#profile" title="My profile">' : '<div class="sb-me">') + '<span class="avatar">' + avatarHTML(me) + '</span><span class="sb-label"><b>' + esc(me.name) + '</b><small>' + esc(me.role) + '</small></span>' + (owner ? '</a>' : '</div>') + '</div>';

    $('#admTop').innerHTML =
      '<button class="icon-btn menu-btn" id="admMenuBtn" aria-label="Open navigation" aria-expanded="false" aria-controls="admSidebar">' + icon('menu') + '</button>' +
      '<button type="button" class="icon-btn sb-toggle" id="admSbToggle" aria-label="Close sidebar" title="Close sidebar" aria-expanded="true" aria-controls="admSidebar">' + icon('panel') + '</button>' +
      '<div class="search"><label class="sr" for="admSearch">Search the admin</label>' + icon('search') +
      '<input id="admSearch" type="search" placeholder="Search products, orders, pages…" autocomplete="off" aria-controls="admResults"><kbd aria-hidden="true">/</kbd>' +
      '<div class="pop results" id="admResults" role="listbox" hidden></div></div>' +
      '<div class="top-r"><button type="button" class="icon-btn theme-btn" id="admTheme" aria-label="Switch to dark mode" title="Switch to dark mode">' + icon('moon', 'i-moon') + icon('sun', 'i-sun') + '</button><div class="rel"><button class="icon-btn" id="admBell" aria-label="Notifications" aria-haspopup="true" aria-expanded="false">' + icon('bell') + '<span class="bell-n" id="admBellN" hidden></span></button>' +
      '<div class="pop notif" id="admNotif" hidden></div></div>' +
      '<div class="rel"><button class="me-btn" id="admMe" aria-haspopup="true" aria-expanded="false"><span class="avatar dark">' + avatarHTML(me) + '</span><span class="me-name">' + esc(me.name) + '</span>' + icon('down', 'sm') + '</button>' +
      '<div class="pop menu" id="admMeMenu" hidden><div class="menu-head"><b>' + esc(me.name) + '</b><small>' + esc(me.role) + '</small></div>' +
      (owner ? '<a href="/admin/admin-settings.html#profile">' + icon('user') + 'My profile</a>' +
      '<a href="/admin/admin-settings.html#store">' + icon('gear') + 'Store settings</a>' : '') +
      '<a href="' + esc(store.url) + '" target="_blank" rel="noopener">' + icon('ext') + 'View store</a>' +
      '<button type="button" class="theme-item" id="admThemeItem">' + icon('moon', 'i-moon') + icon('sun', 'i-sun') + '<span id="admThemeLbl">Dark mode</span></button>' +
      '<a href="#" data-soon="Sign out">' + icon('out') + 'Sign out</a></div></div></div>';

    $('#admMenuBtn').addEventListener('click', e => { e.stopPropagation(); setDrawer(!document.body.classList.contains('drawer-open')); });
    $('#admScrim').addEventListener('click', () => setDrawer(false));
    /* desktop: the mouse wheel / trackpad over the sidebar only scrolls the sidebar, never the page behind it (when the sidebar has nothing to scroll, the wheel does nothing) */
    $('#admSidebar').addEventListener('wheel', e => {
      if (!matchMedia('(min-width:761px)').matches) return;
      const sb = e.currentTarget, max = sb.scrollHeight - sb.clientHeight;
      if (max <= 1 || (e.deltaY < 0 && sb.scrollTop <= 0) || (e.deltaY > 0 && sb.scrollTop >= max - 1)) e.preventDefault();
    }, { passive: false });
    $('#admSbToggle').addEventListener('click', () => setSidebar(!document.documentElement.classList.contains('sb-collapsed'), true));
    setSidebar(sbStored(), false);   /* sets the button's label now that it exists */
    $('#admSidebar').addEventListener('click', e => { if (e.target.closest('a')) setDrawer(false); });

    dropdown($('#admMe'), $('#admMeMenu'));
    $('#admMeMenu').addEventListener('click', e => { if (e.target.closest('a')) menus.forEach(m => m.close()); });
    initTheme();
    initNotifications(A);
    initSearch(A);

    /* demo only: the Team page's "Preview as" dresses the dashboard as a team member; this bar is the way back */
    if (me.preview) {
      $('.adm-main').insertAdjacentHTML('afterbegin', '<div class="adm-preview" role="status"><span>Previewing the dashboard as <b>' + esc(me.name) + '</b> (' + esc(me.role) + ')</span><button type="button" id="admPreviewExit">Exit preview</button></div>');
      $('#admPreviewExit').addEventListener('click', () => { if (window.VelantisAdminDemo && window.VelantisAdminDemo.setPreview) window.VelantisAdminDemo.setPreview(null); location.href = '/admin/admin-team.html'; });
    }

    /* a page this person may not open: say so, send them to the first page they may, and never resolve,
       so the page's own script (which waits for mount) does not run and cannot draw anything */
    if (!canOpen(active)) {
      const main = $('#admMain'), first = nav[0];
      if (main) main.innerHTML = '<div class="card adm-denied"><h1>No access</h1><p>Your account cannot open this page.' + (first ? ' Taking you to ' + esc(first.label) + '…' : '') + '</p>' + (first ? '<a class="os-btn dark" href="' + first.href + '">Go to ' + esc(first.label) + '</a>' : '') + '</div>';
      if (first) location.replace(first.href);
      return new Promise(() => { });
    }
  }

  async function initNotifications(A) {
    const panel = $('#admNotif'), badge = $('#admBellN');
    let list = (await A.getNotifications()).filter(x => canOpen(ALERT_PAGE[x.type] || '_none'));
    const draw = () => {
      const n = list.filter(x => x.unread).length; badge.hidden = !n; badge.textContent = n;
      panel.innerHTML = '<div class="pop-head"><b>Notifications</b><button class="link" id="admReadAll"' + (n ? '' : ' disabled') + '>Mark all read</button></div><ul>' +
        list.map(x => '<li class="' + (x.unread ? 'unread' : '') + '"><span class="n-ic">' + icon({ order: 'bag', chat: 'chat', stock: 'box', review: 'star' }[x.type] || 'bell') + '</span><span><b>' + esc(x.title) + '</b><small>' + esc(x.text) + '</small><em>' + fmt.ago(x.time) + '</em></span></li>').join('') + '</ul>';
      const r = $('#admReadAll'); if (r) r.onclick = () => { list.forEach(x => x.unread = false); draw(); };
    };
    draw(); dropdown($('#admBell'), panel);
  }

  function initSearch(A) {
    const input = $('#admSearch'), box = $('#admResults'); let seq = 0;
    const close = () => { box.hidden = true; };
    menus.push({ close });
    input.addEventListener('input', async () => {
      const q = input.value.trim(), id = ++seq; if (!q) return close();
      const pages = NAV.filter(n => canOpen(n.id) && n.label.toLowerCase().includes(q.toLowerCase())).map(n => ({ type: 'Page', label: n.label, sub: 'Admin section', href: n.href, soon: n.built ? '' : n.label }));
      let rest = []; try { rest = (await A.search(q)).filter(r => canOpen(FIND_PAGE[String(r.type).toLowerCase()] || '_none')); } catch (e) { }
      if (id !== seq) return;
      const all = pages.concat(rest).slice(0, 8);
      box.innerHTML = all.length ? all.map(r => '<a role="option" href="' + esc(r.href) + '"' + (r.soon ? ' data-soon="' + esc(r.soon) + '"' : '') + '>' + (r.img ? '<img src="' + esc(r.img) + '" alt="" width="36" height="36">' : '<span class="n-ic">' + icon('search') + '</span>') +
        '<span><b>' + esc(r.label) + '</b><small>' + esc(r.type + ' · ' + r.sub) + '</small></span></a>').join('') : '<p class="empty">No results for “' + esc(q) + '”</p>';
      box.hidden = false;
    });
    input.addEventListener('click', e => e.stopPropagation());
    box.addEventListener('click', e => { e.stopPropagation(); if (e.target.closest('a')) close(); });
    document.addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); input.focus(); } });
  }

  /* the Settings page calls these after a save so the sidebar and top bar change without a reload */
  function setMe(me) {
    me = me || {}; const initial = me.initial || (String(me.name || '?').trim().charAt(0) || '?').toUpperCase(), m = Object.assign({}, me, { initial });
    document.querySelectorAll('.sb-me .avatar, .me-btn .avatar').forEach(a => { a.innerHTML = avatarHTML(m); });
    document.querySelectorAll('.sb-me b, .me-name, .menu-head b').forEach(n => { n.textContent = m.name || ''; });
    document.querySelectorAll('.sb-me small, .menu-head small').forEach(n => { n.textContent = m.role || ''; });
  }
  function setStore(store) {
    const on = !!(store && store.online), dot = $('.sb-store .status'), lbl = $('.sb-store .sb-label');
    if (dot) dot.className = 'status ' + (on ? 'on' : 'off');
    if (lbl) lbl.textContent = 'Store ' + (on ? 'online' : 'offline');
  }

  window.Admin = { $, esc, icon, fmt, toast, mount, NAV, theme, setMe, setStore };
})();