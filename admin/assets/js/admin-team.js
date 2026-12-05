/* =====================================================================
   admin-team.js  —  logic for admin-team.html (the Team page, owner only)
   Gets everything from AdminAPI (admin-api.js) and draws it. Nothing here
   knows whether the data is sample data or real.
     AdminAPI.getTeam()           -> { members[], assignable[] }
     AdminAPI.inviteMember(b)     -> { name, email, access[] }  adds a team member (an invite is emailed)
     AdminAPI.updateMember(id, b) -> { access[] }  changes the pages they may open
     AdminAPI.resendInvite(id)    -> sends the invite again
     AdminAPI.removeMember(id)    -> removes the person; the server ends their sessions at once
   The owner ticks which pages each person can open (the ids in NAV, admin-shell.js).
   Pages marked ownerOnly in NAV (Team, Settings) are never offered.
   "Preview as" only exists while AdminAPI.mode is 'demo' (there is no login yet).
   ===================================================================== */
(() => {
  'use strict';
  const { $, esc, toast, fmt, icon, NAV } = window.Admin, A = window.AdminAPI;
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const DEFAULT_PICK = ['orders', 'chat'];     /* ticked by default when adding someone */

  let members = [], assignable = [], editing = null, removing = null, busy = false, pickerDrawn = false;

  const labels = ids => NAV.filter(n => ids.includes(n.id)).map(n => n.label);
  const canPreview = () => A.mode === 'demo' && window.VelantisAdminDemo && typeof window.VelantisAdminDemo.setPreview === 'function';
  const say = (el, t) => { el.textContent = t || ''; el.hidden = !t; };

  /* ---------- page picker (used by the add form and the edit popup) ---------- */
  function drawPicker(box, ticked) {
    box.innerHTML = NAV.filter(n => assignable.includes(n.id)).map(n =>
      '<label class="st-chk"><input type="checkbox" value="' + esc(n.id) + '"' + (ticked.includes(n.id) ? ' checked' : '') + '><span>' + esc(n.label) + '</span></label>').join('');
  }
  const picked = box => $$('input:checked', box).map(i => i.value);

  /* ---------- drawing ---------- */
  function row(m) {
    const owner = m.role === 'owner', invited = m.status === 'invited', initial = (String(m.name).trim().charAt(0) || '?').toUpperCase();
    let meta;
    if (owner) meta = '<span>Store owner \u00b7 full access</span>';
    else meta = '<span>' + (invited ? 'Invited ' + fmt.date(m.added) : (m.lastActive ? 'Last active ' + fmt.ago(m.lastActive) : 'Never signed in')) + '</span>' + (invited ? '' : '<span>Added ' + fmt.date(m.added) + '</span>');
    const chips = owner ? '' : '<div class="tm-chips" aria-label="Pages they can open">' + (labels(m.access || []).map(l => '<span class="tm-chip">' + esc(l) + '</span>').join('') || '<span class="tm-chip">No pages</span>') + '</div>';
    const acts = owner ? '' : '<div class="tm-act">' +
      '<button type="button" class="os-btn" data-act="edit" data-id="' + esc(m.id) + '">Edit access</button>' +
      (invited ? '<button type="button" class="os-btn" data-act="resend" data-id="' + esc(m.id) + '">Resend invite</button>' : '') +
      (canPreview() ? '<button type="button" class="os-btn" data-act="preview" data-id="' + esc(m.id) + '" title="Demo only: see the dashboard the way this person sees it">Preview as ' + esc(String(m.name).split(' ')[0]) + '</button>' : '') +
      '<button type="button" class="os-btn tm-rm" data-act="remove" data-id="' + esc(m.id) + '">Remove</button></div>';
    return '<li class="tm-row"><span class="avatar" aria-hidden="true">' + esc(initial) + '</span>' +
      '<div class="tm-who"><b>' + esc(m.name) + (owner ? ' <span class="tm-you">You</span>' : '') + '</b><small>' + esc(m.email) + '</small></div>' +
      '<span class="pill ' + (invited ? 'pending' : 'delivered') + '">' + (invited ? 'Invite sent' : 'Active') + '</span>' +
      '<div class="tm-info">' + meta + '</div>' + chips + acts + '</li>';
  }

  function draw() {
    const staff = members.filter(m => m.role !== 'owner');
    $('#tmCount').textContent = staff.length ? '\u00b7 ' + staff.length + ' team member' + (staff.length === 1 ? '' : 's') : '';
    $('#tmList').innerHTML = members.map(row).join('') + (staff.length ? '' : '<li class="tm-empty">No team members yet. Add someone above and they will appear here.</li>');
    $('#tmOwn').innerHTML = NAV.filter(n => n.ownerOnly).map(n => '<li>' + icon('shield') + esc(n.label) + '</li>').join('');
    if (!pickerDrawn) { drawPicker($('#tmPages'), DEFAULT_PICK); pickerDrawn = true; }
  }

  /* ---------- invite ---------- */
  async function invite() {
    if (busy) return;
    const nameEl = $('#tmName'), mailEl = $('#tmEmail'), msg = $('#tmM-add'), name = nameEl.value.trim(), email = mailEl.value.trim(), access = picked($('#tmPages'));
    if (name.length < 2) { say(msg, 'Enter the person\u2019s full name.'); nameEl.focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { say(msg, 'Enter a valid email address.'); mailEl.focus(); return; }
    if (!access.length) { say(msg, 'Tick at least one page they can open.'); return; }
    busy = true; $('#tmSend').disabled = true; say(msg, '');
    try {
      await A.inviteMember({ name, email, access });
      nameEl.value = ''; mailEl.value = ''; drawPicker($('#tmPages'), DEFAULT_PICK);
      toast('Invite sent to ' + email);
      await load();
    } catch (e) {
      say(msg, /409/.test(e.message) ? 'That email is already on your team.' : /422/.test(e.message) ? 'Check the name, email and pages and try again.' : 'The invite could not be sent. Try again.');
    } finally { busy = false; $('#tmSend').disabled = false; }
  }

  /* ---------- row buttons ---------- */
  async function onRow(e) {
    const b = e.target.closest('[data-act]'); if (!b || busy) return;
    const m = members.find(x => x.id === b.dataset.id); if (!m) return;
    if (b.dataset.act === 'remove') return openRemove(m);
    if (b.dataset.act === 'edit') return openEdit(m);
    if (b.dataset.act === 'preview') {
      window.VelantisAdminDemo.setPreview(m.id);
      const first = NAV.find(n => (m.access || []).includes(n.id));
      location.href = first ? first.href : '/admin/admin-team.html';
      return;
    }
    if (b.dataset.act === 'resend') {
      busy = true; b.disabled = true;
      try { await A.resendInvite(m.id); toast('Invite sent again to ' + m.email); }
      catch (err) { toast('The invite could not be sent'); }
      finally { busy = false; b.disabled = false; }
    }
  }

  /* ---------- edit access ---------- */
  const ed = $('#tmEd');
  function openEdit(m) {
    editing = m; say($('#tmEdM'), '');
    $('#tmEdT').textContent = 'Edit access for ' + m.name;
    $('#tmEdP').textContent = 'Tick the pages they can open. Changes apply the next time they load a page.';
    drawPicker($('#tmEdPages'), m.access || []);
    ed.showModal(); $('#tmEdNo').focus();
  }
  async function saveEdit() {
    if (!editing || busy) return;
    const access = picked($('#tmEdPages'));
    if (!access.length) { say($('#tmEdM'), 'Tick at least one page, or remove the person instead.'); return; }
    busy = true; $('#tmEdYes').disabled = true;
    try {
      await A.updateMember(editing.id, { access });
      const name = editing.name; ed.close(); toast('Access updated for ' + name); await load();
    } catch (e) {
      if (/404/.test(e.message)) { ed.close(); await load(); }
      else say($('#tmEdM'), 'The access could not be saved. Try again.');
    } finally { busy = false; $('#tmEdYes').disabled = false; }
  }

  /* ---------- remove ---------- */
  const dlg = $('#tmDlg');
  function openRemove(m) {
    removing = m; say($('#tmDM'), '');
    $('#tmDT').textContent = 'Remove ' + m.name + '?';
    $('#tmDP').textContent = m.status === 'invited'
      ? 'Their invite link will stop working and they will not be able to join.'
      : 'They will be signed out straight away and can no longer open the dashboard.';
    dlg.showModal(); $('#tmDNo').focus();
  }
  async function confirmRemove() {
    if (!removing || busy) return;
    busy = true; $('#tmDYes').disabled = true;
    try {
      await A.removeMember(removing.id);
      const name = removing.name; dlg.close(); toast(name + ' removed'); await load();
    } catch (e) {
      if (/404/.test(e.message)) { dlg.close(); await load(); }                   /* already gone: just refresh the list */
      else say($('#tmDM'), 'They could not be removed. Try again.');
    } finally { busy = false; $('#tmDYes').disabled = false; }
  }

  /* ---------- load ---------- */
  async function load() {
    try {
      const d = await A.getTeam();
      members = Array.isArray(d.members) ? d.members : []; assignable = Array.isArray(d.assignable) ? d.assignable : [];
      draw(); $('#tmWrap').hidden = false; $('#tmError').hidden = true;
    } catch (e) { $('#tmWrap').hidden = true; $('#tmError').hidden = false; }
  }

  function wire() {
    $('#tmSend').addEventListener('click', invite);
    ['#tmName', '#tmEmail'].forEach(s => {
      $(s).addEventListener('input', () => say($('#tmM-add'), ''));
      $(s).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); invite(); } });
    });
    $('#tmPages').addEventListener('change', () => say($('#tmM-add'), ''));
    $('#tmEdPages').addEventListener('change', () => say($('#tmEdM'), ''));
    $('#tmList').addEventListener('click', onRow);
    ['#tmDX', '#tmDNo'].forEach(s => $(s).addEventListener('click', () => dlg.close()));
    $('#tmDYes').addEventListener('click', confirmRemove);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    ['#tmEdX', '#tmEdNo'].forEach(s => $(s).addEventListener('click', () => ed.close()));
    $('#tmEdYes').addEventListener('click', saveEdit);
    ed.addEventListener('click', e => { if (e.target === ed) ed.close(); });
  }

  async function init() {
    await window.Admin.mount({ page: 'team' });
    wire(); load();
  }
  init();
})();