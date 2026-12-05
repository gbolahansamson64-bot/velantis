/* =====================================================================
   admin-auth.js  —  logic for admin-login.html and admin-set-password.html
   These pages work without a session and do not load the admin shell.
     AdminAPI.login({ email, password })            -> sign in
     AdminAPI.forgotPassword({ email })             -> emails a reset link (always answers "sent")
     AdminAPI.getToken(token)                       -> checks the link from an invite / reset email
     AdminAPI.setPassword({ token, password })      -> sets the password (invite or reset)
   After a successful sign-in or password save the person goes to /admin/admin-home.html;
   the dashboard sends a team member on to the first page they may open.
   ===================================================================== */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), A = window.AdminAPI;
  const HOME = '/admin/admin-home.html';
  const say = (el, t) => { el.textContent = t || ''; el.hidden = !t; };
  const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const status = e => { const m = /(\d{3})/.exec(e && e.message || ''); return m ? +m[1] : 0; };

  /* the Show / Hide button on password fields */
  function eye(btn, inputs) {
    btn.addEventListener('click', () => {
      const on = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', on ? 'true' : 'false'); btn.textContent = on ? 'Hide' : 'Show';
      inputs.forEach(i => { i.type = on ? 'text' : 'password'; });
    });
  }

  /* ---------------- sign-in page ---------------- */
  function loginPage() {
    const sign = $('#auLogin'), forgot = $('#auForgot');
    let busy = false;
    if (A.mode === 'demo') $('#auDemo').hidden = false;
    eye($('#auEye'), [$('#auPw')]);

    const show = which => {
      sign.hidden = which !== 'login'; forgot.hidden = which !== 'forgot';
      if (which === 'forgot') { $('#auFEmail').value = $('#auEmail').value.trim(); say($('#auFMsg'), ''); $('#auFOk').hidden = true; $('#auFEmail').focus(); }
      else $('#auEmail').focus();
      history.replaceState(null, '', which === 'forgot' ? '#forgot' : location.pathname + location.search);
    };
    $('#auForgotBtn').addEventListener('click', () => show('forgot'));
    $('#auBackBtn').addEventListener('click', () => show('login'));
    if (location.hash === '#forgot') show('forgot'); else $('#auEmail').focus();

    $('#auForm').addEventListener('submit', async e => {
      e.preventDefault(); if (busy) return;
      const email = $('#auEmail').value.trim(), password = $('#auPw').value, msg = $('#auMsg');
      if (!MAIL.test(email)) { say(msg, 'Enter the email you use for the dashboard.'); $('#auEmail').focus(); return; }
      if (!password) { say(msg, 'Enter your password.'); $('#auPw').focus(); return; }
      busy = true; $('#auGo').disabled = true; $('#auGo').textContent = 'Signing in\u2026'; say(msg, '');
      try { await A.login({ email, password }); location.href = HOME; return; }
      catch (err) {
        const c = status(err);
        say(msg, c === 429 ? 'Too many attempts. Wait a few minutes and try again.' : c === 401 ? 'That email or password is not right.' : 'We could not sign you in. Check your connection and try again.');
        $('#auPw').value = ''; $('#auPw').focus();
      }
      busy = false; $('#auGo').disabled = false; $('#auGo').textContent = 'Sign in';
    });
    ['#auEmail', '#auPw'].forEach(s => $(s).addEventListener('input', () => say($('#auMsg'), '')));

    $('#auFForm').addEventListener('submit', async e => {
      e.preventDefault(); if (busy) return;
      const email = $('#auFEmail').value.trim(), msg = $('#auFMsg');
      if (!MAIL.test(email)) { say(msg, 'Enter a valid email address.'); $('#auFEmail').focus(); return; }
      busy = true; $('#auFGo').disabled = true; say(msg, ''); $('#auFOk').hidden = true;
      try { await A.forgotPassword({ email }); $('#auFOk').hidden = false; }
      catch (err) { say(msg, status(err) === 429 ? 'Too many requests. Wait a few minutes and try again.' : 'We could not send the link. Try again.'); }
      busy = false; $('#auFGo').disabled = false;
    });
  }

  /* ---------------- set / reset password page ---------------- */
  const strength = p => {                       /* same scale as Settings > Security: 0 nothing ... 4 strong */
    if (!p) return 0; let n = 0;
    if (p.length >= 8) n++; if (/[A-Za-z]/.test(p) && /\d/.test(p)) n++; if (p.length >= 12) n++; if (/[^A-Za-z0-9]/.test(p) && /[A-Z]/.test(p)) n++;
    return Math.max(1, n);
  };

  async function setPage() {
    const token = new URLSearchParams(location.search).get('token') || '';
    const load = $('#auLoad'), bad = $('#auBad'), set = $('#auSet');
    const fail = () => { load.hidden = true; bad.hidden = false; };
    if (!token) return fail();
    let info; try { info = await A.getToken(token); } catch (e) { return fail(); }
    const invite = info.purpose === 'invite', first = String(info.name || '').trim().split(/\s+/)[0];
    $('#auH-set').textContent = invite ? 'Create your password' : 'Choose a new password';
    $('#auSetP').textContent = invite ? (first ? 'Welcome, ' + first + '. ' : '') + 'Choose a password to finish setting up your account.' : 'Pick a new password for your dashboard account.';
    $('#auSEmail').value = info.email || ''; $('#auSGo').textContent = invite ? 'Create password and continue' : 'Save password';
    load.hidden = true; set.hidden = false; $('#auNew').focus();
    eye($('#auEye'), [$('#auNew'), $('#auCon')]);

    const msg = $('#auSMsg'); let busy = false;
    $('#auNew').addEventListener('input', () => {
      const lv = strength($('#auNew').value); $('#auMeter').dataset.lv = lv; $('#auMeterT').textContent = ['', 'Weak.', 'Fair.', 'Good.', 'Strong.'][lv]; say(msg, '');
    });
    $('#auCon').addEventListener('input', () => say(msg, ''));
    $('#auSForm').addEventListener('submit', async e => {
      e.preventDefault(); if (busy) return;
      const pw = $('#auNew').value, con = $('#auCon').value;
      if (pw.length < 8 || pw.length > 128 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) { say(msg, 'Use at least 8 characters, with a letter and a number.'); $('#auNew').focus(); return; }
      if (pw !== con) { say(msg, 'The two passwords do not match.'); $('#auCon').focus(); return; }
      busy = true; $('#auSGo').disabled = true; say(msg, '');
      try { await A.setPassword({ token, password: pw }); location.href = HOME; return; }
      catch (err) {
        const c = status(err);
        if (c === 410) { set.hidden = true; bad.hidden = false; return; }
        say(msg, c === 422 ? 'Use at least 8 characters, with a letter and a number.' : 'The password could not be saved. Try again.');
      }
      busy = false; $('#auSGo').disabled = false;
    });
  }

  if (document.body.dataset.page === 'login') loginPage(); else setPage();
})();