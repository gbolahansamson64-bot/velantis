/* =====================================================================
   admin-select.js  —  the VELANTIS drop-down (replaces the browser's own <select> look)
   ---------------------------------------------------------------------
   Every <select class="np-sel"> on the page is dressed up automatically.
   The real <select> stays in the page (hidden), so the page's own code keeps working
   exactly as before:  select.value,  select.options,  select.innerHTML = ...,
   select.add(new Option(..)),  the 'change' event.  Whenever that code changes the
   select, this file redraws the pretty version on its own.

   Use it on another select:  <select class="np-sel"> ...  or  AdminSelect.enhance(selectElement)
   Keyboard: Enter / Space / arrows open it, arrows move, Enter picks, Esc closes, typing jumps to a choice.
   ===================================================================== */
(() => {
  'use strict';
  const VALUE = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  const CHEV = '<svg class="ui-c" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  let uid = 0, openOne = null;

  function enhance(sel) {
    if (!sel || sel.dataset.uiSelect) return;
    sel.dataset.uiSelect = '1';
    const id = 'uiSel' + (++uid);
    const wrap = document.createElement('div'); wrap.className = 'ui-sel';
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ui-sel-btn'; btn.id = id + 'b';
    btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span class="ui-v"></span>' + CHEV;
    const menu = document.createElement('ul'); menu.className = 'ui-sel-menu'; menu.id = id + 'm'; menu.setAttribute('role', 'listbox'); menu.tabIndex = -1; menu.hidden = true;
    btn.setAttribute('aria-controls', menu.id);
    wrap.appendChild(btn); sel.after(wrap); document.body.appendChild(menu);

    /* the visible label of the field names the button for screen readers */
    const lab = sel.closest('label'), own = sel.id && document.querySelector('label[for="' + sel.id + '"]'), cap = lab ? lab.querySelector('span') : own;
    if (cap) { cap.id = cap.id || id + 'l'; btn.setAttribute('aria-labelledby', cap.id + ' ' + btn.id); menu.setAttribute('aria-labelledby', cap.id); }

    /* the real select goes out of sight but stays in the page */
    sel.classList.add('ui-native'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
    sel.addEventListener('focus', () => btn.focus());   /* clicking the field's label lands on the button */

    let active = -1, buf = '', bufT = 0;
    const opts = () => [...sel.options];

    function draw() {
      const list = opts(), cur = sel.selectedIndex;
      btn.querySelector('.ui-v').textContent = list[cur] ? list[cur].text : '–';
      btn.disabled = sel.disabled || !list.length;
      menu.innerHTML = list.map((o, i) => '<li role="option" id="' + id + 'o' + i + '" data-i="' + i + '" aria-selected="' + (i === cur) + '"' + (o.disabled ? ' aria-disabled="true"' : '') + '></li>').join('');
      [...menu.children].forEach((li, i) => { li.textContent = list[i].text; });
      if (!menu.hidden) mark(cur);
    }
    function mark(i) {
      active = i;
      [...menu.children].forEach((li, k) => li.classList.toggle('active', k === i));
      const li = menu.children[i];
      if (li) { menu.setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' }); } else menu.removeAttribute('aria-activedescendant');
    }
    function place() {
      const r = btn.getBoundingClientRect(), vh = window.innerHeight;
      const below = vh - r.bottom - 12, above = r.top - 12, want = Math.min(menu.scrollHeight + 2, 280);
      const up = below < want && above > below, room = Math.max(120, Math.min(280, up ? above : below));
      menu.style.left = Math.max(8, r.left) + 'px'; menu.style.width = r.width + 'px'; menu.style.maxHeight = room + 'px';
      if (up) { menu.style.top = 'auto'; menu.style.bottom = (vh - r.top + 6) + 'px'; menu.classList.add('up'); }
      else { menu.style.bottom = 'auto'; menu.style.top = (r.bottom + 6) + 'px'; menu.classList.remove('up'); }
    }
    function open() {
      if (btn.disabled || !menu.hidden) return;
      if (openOne && openOne !== close) openOne();
      menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); draw(); place(); mark(Math.max(0, sel.selectedIndex)); menu.focus({ preventScroll: true });
      openOne = close;
      addEventListener('resize', place); addEventListener('scroll', place, true);
    }
    function close(refocus) {
      if (menu.hidden) return;
      menu.hidden = true; btn.setAttribute('aria-expanded', 'false');
      removeEventListener('resize', place); removeEventListener('scroll', place, true);
      if (openOne === close) openOne = null;
      if (refocus === true) btn.focus();
    }
    function pick(i) {
      const o = opts()[i]; if (!o || o.disabled) return;
      const changed = sel.selectedIndex !== i;
      VALUE.set.call(sel, o.value); draw(); close(true);
      if (changed) { sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    function step(d) {
      const n = opts().length; if (!n) return;
      let i = active; do { i = Math.min(n - 1, Math.max(0, i + d)); } while (opts()[i].disabled && i > 0 && i < n - 1);
      mark(i);
    }
    function typeAhead(ch) {
      clearTimeout(bufT); buf += ch.toLowerCase(); bufT = setTimeout(() => { buf = ''; }, 600);
      const list = opts(), cur = menu.hidden ? sel.selectedIndex : active, start = buf.length === 1 ? cur + 1 : cur;
      for (let k = 0; k < list.length; k++) { const i = (start + k) % list.length; if (!list[i].disabled && list[i].text.toLowerCase().startsWith(buf)) { if (menu.hidden) { VALUE.set.call(sel, list[i].value); draw(); sel.dispatchEvent(new Event('change', { bubbles: true })); } else mark(i); return; } }
    }

    btn.addEventListener('click', () => (menu.hidden ? open() : close(true)));
    btn.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ') typeAhead(e.key);
    });
    menu.addEventListener('keydown', e => {
      const k = e.key;
      if (k === 'ArrowDown') { e.preventDefault(); step(1); }
      else if (k === 'ArrowUp') { e.preventDefault(); step(-1); }
      else if (k === 'Home') { e.preventDefault(); mark(0); }
      else if (k === 'End') { e.preventDefault(); mark(opts().length - 1); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(active); }
      else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (k === 'Tab') close();
      else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) typeAhead(k);
    });
    menu.addEventListener('click', e => { const li = e.target.closest('li'); if (li) pick(+li.dataset.i); });
    menu.addEventListener('mousemove', e => { const li = e.target.closest('li'); if (li && +li.dataset.i !== active) mark(+li.dataset.i); });
    document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) close(); });

    /* keep the pretty version in step with the real select, whoever changes it */
    Object.defineProperty(sel, 'value', { configurable: true, get() { return VALUE.get.call(this); }, set(v) { VALUE.set.call(this, v); draw(); } });
    let queued = false;
    new MutationObserver(() => { if (queued) return; queued = true; Promise.resolve().then(() => { queued = false; draw(); }); }).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'selected'] });
    sel.addEventListener('change', draw);
    draw();
  }

  const all = () => document.querySelectorAll('select.np-sel').forEach(enhance);
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', all) : all();
  window.AdminSelect = { enhance };
})();