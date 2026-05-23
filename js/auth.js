
// ================================================================
// auth.js  —  Pink Nail Reward System
// Handles: login, register, logout, password toggle
// ================================================================

document.addEventListener('DOMContentLoaded', function () {
  if (typeof window.PinkNail === 'undefined') {
    console.error('[Auth] window.PinkNail not found. Check script load order.');
    return;
  }

  var page = document.body.getAttribute('data-page') || '';

  // On customer login / register only — redirect away if already logged in
  if (page === 'login' || page === 'register') {
    window.PinkNail.redirectIfLoggedIn();
  }
  // NOTE: 'admin-login' page is intentionally NOT included here.
  // admin-login.html handles its own session clearing logic.

  var loginForm    = document.getElementById('login-form');
  var registerForm = document.getElementById('register-form');
  if (loginForm)    loginForm.addEventListener('submit', handleLogin);
  if (registerForm) registerForm.addEventListener('submit', handleRegister);

  document.querySelectorAll('[data-action="logout"]').forEach(function (btn) {
    btn.addEventListener('click', handleLogout);
  });

  document.querySelectorAll('[data-toggle-password]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = document.getElementById(btn.getAttribute('data-toggle-password'));
      if (!target) return;
      var isHidden = target.type === 'password';
      target.type  = isHidden ? 'text' : 'password';
      btn.innerHTML = isHidden
        ? '<svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 4.411m0 0L21 21"/></svg>'
        : '<svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>';
    });
  });
});

// ════════════════════════════════════════════════════════════════
// LOGIN — strict role-based redirect
// ════════════════════════════════════════════════════════════════
async function handleLogin(e) {
  e.preventDefault();
  var form  = e.target;
  var email = form.querySelector('[name="email"]').value.trim();
  var pass  = form.querySelector('[name="password"]').value;
  var btn   = form.querySelector('[type="submit"]');

  clearFormError(form);
  if (!email || !pass) { showFormError(form, 'Please enter your email and password.'); return; }

  setBtnLoading(btn, true, 'Signing in…');

  try {
    var authRes = await window.PinkNail.client.auth.signInWithPassword({ email: email, password: pass });
    if (authRes.error) throw authRes.error;

    var userId = authRes.data.user.id;

    var profRes = await window.PinkNail.client
      .from('profiles')
      .select('role, full_name, is_active')
      .eq('id', userId)
      .single();

    // If profile fetch failed, default to customer
    if (profRes.error) {
      console.warn('[Auth] Profile fetch error:', profRes.error.message, '— defaulting to customer');
      window.PinkNail.ui.showToast('Welcome! Redirecting…', 'success');
      setTimeout(function () {
        window.location.href = window.PinkNail.rootPath('dashboard/customer-dashboard.html');
      }, 700);
      return;
    }

    var profile = profRes.data;

    if (!profile.is_active) {
      await window.PinkNail.client.auth.signOut();
      throw new Error('Your account is deactivated. Please contact support.');
    }

    window.PinkNail.ui.showToast('Welcome back, ' + profile.full_name + '! 💅', 'success');

    // ── STRICT role-based redirect ──────────────────────────────
    // admin → admin dashboard ONLY
    // customer (or anything else) → customer dashboard ONLY
    setTimeout(function () {
      if (profile.role === 'admin') {
        window.location.href = window.PinkNail.rootPath('admin/booking-management.html');
      } else {
        // ANY non-admin role goes to customer dashboard
        window.location.href = window.PinkNail.rootPath('dashboard/customer-dashboard.html');
      }
    }, 700);

  } catch (err) {
    console.error('[Auth] Login error:', err);
    var msg = mapAuthError(err.message);
    showFormError(form, msg);
    window.PinkNail.ui.showToast(msg, 'error');
  } finally {
    setBtnLoading(btn, false, 'Sign In');
  }
}

// ════════════════════════════════════════════════════════════════
// REGISTER — with deleted-user / unconfirmed email handling
// ════════════════════════════════════════════════════════════════
async function handleRegister(e) {
  e.preventDefault();
  var form     = e.target;
  var fullName = form.querySelector('[name="full_name"]').value.trim();
  var phone    = ((form.querySelector('[name="phone"]') || {}).value || '').trim();
  var email    = form.querySelector('[name="email"]').value.trim();
  var pass     = form.querySelector('[name="password"]').value;
  var passConf = form.querySelector('[name="password_confirm"]').value;
  var termsEl  = form.querySelector('[name="terms"]');
  var btn      = form.querySelector('[type="submit"]');

  clearFormError(form);

  if (!fullName || fullName.length < 2) { showFormError(form, 'Please enter your full name (min 2 chars).'); return; }
  if (!isEmail(email))                   { showFormError(form, 'Please enter a valid email address.'); return; }
  if (pass.length < 6)                   { showFormError(form, 'Password must be at least 6 characters.'); return; }
  if (pass !== passConf)                 { showFormError(form, 'Passwords do not match.'); return; }
  if (termsEl && !termsEl.checked)       { showFormError(form, 'Please accept the Terms & Conditions.'); return; }

  setBtnLoading(btn, true, 'Creating account…');

  try {
    var signupRes = await window.PinkNail.client.auth.signUp({
      email:    email,
      password: pass,
      options: {
        data: { full_name: fullName, phone: phone || null }
      }
    });

    // ── Handle "user already registered" / deleted-user edge cases
    if (signupRes.error) {
      var errMsg = signupRes.error.message || '';

      // Deleted user trying to re-register with same email
      if (errMsg.toLowerCase().includes('user already registered') ||
          errMsg.toLowerCase().includes('already registered') ||
          errMsg.toLowerCase().includes('already been registered')) {
        // Try to resend confirmation email
        var resendRes = await window.PinkNail.client.auth.resend({
          type:  'signup',
          email: email
        });
        if (!resendRes.error) {
          showSuccessCard(form,
            'Confirmation email resent! ✉️',
            'We sent a new confirmation link to <strong>' + email + '</strong>.<br>' +
            'Check your inbox (and spam folder) then click the link to activate your account.'
          );
          return;
        }
        // If resend also fails, show clear message
        throw new Error('This email is already registered. Please use the Sign In page, or contact support if you deleted your account.');
      }

      throw signupRes.error;
    }

    var user    = signupRes.data.user;
    var session = signupRes.data.session;

    if (!user) throw new Error('Signup returned no user object. Please try again.');

    // ── Ensure profile row (trigger fallback)
    try {
      await window.PinkNail.client.rpc('create_profile_for_user', {
        p_id: user.id, p_email: email, p_full_name: fullName, p_phone: phone || null
      });
      console.log('[Auth] Profile upsert via RPC ✓');
    } catch (rpcErr) {
      console.warn('[Auth] RPC profile upsert (non-fatal):', rpcErr.message);
    }

    // ── Email confirmation required (session is null)
    if (!session) {
      showSuccessCard(form,
        'Account created! 🎉',
        'We sent a confirmation email to <strong>' + email + '</strong>.<br>' +
        'Click the link in the email, then come back to sign in.<br>' +
        '<small style="color:var(--text-muted)">Didn\'t get it? Check your spam folder.</small>'
      );
      return;
    }

    // ── Email confirmation disabled — already logged in
    window.PinkNail.ui.showToast('Welcome to Pink Nail! 💅', 'success');
    setTimeout(function () {
      window.location.href = window.PinkNail.rootPath('dashboard/customer-dashboard.html');
    }, 800);

  } catch (err) {
    console.error('[Auth] Register error:', err);
    var msg = mapAuthError(err.message);
    showFormError(form, msg);
    window.PinkNail.ui.showToast(msg, 'error');
  } finally {
    setBtnLoading(btn, false, 'Create My Account');
  }
}

// ════════════════════════════════════════════════════════════════
// LOGOUT
// ════════════════════════════════════════════════════════════════
async function handleLogout(e) {
  if (e && e.preventDefault) e.preventDefault();
  try { await window.PinkNail.client.auth.signOut(); } catch (err) { /* ignore */ }
  window.location.href = window.PinkNail.rootPath('index.html');
}

// ════════════════════════════════════════════════════════════════
// HELPERS
// ════════════════════════════════════════════════════════════════
function setBtnLoading(btn, isLoading, label) {
  if (!btn) return;
  btn.disabled = isLoading;
  if (isLoading) {
    btn.dataset.orig = btn.innerHTML;
    btn.innerHTML =
      '<span style="display:inline-block;width:15px;height:15px;border:2px solid rgba(255,255,255,.35);' +
      'border-top-color:#fff;border-radius:50%;animation:_authSpin .6s linear infinite;' +
      'vertical-align:middle;margin-right:8px"></span><span>' + label + '</span>';
    if (!document.getElementById('_auth_spin_css')) {
      var s = document.createElement('style'); s.id = '_auth_spin_css';
      s.textContent = '@keyframes _authSpin{to{transform:rotate(360deg)}}';
      document.head.appendChild(s);
    }
  } else {
    btn.innerHTML = btn.dataset.orig || label;
  }
}

function showFormError(form, msg) {
  var el = form.querySelector('.form-error-msg');
  if (!el) {
    el = document.createElement('div');
    el.className = 'form-error-msg';
    var sub = form.querySelector('[type="submit"]');
    if (sub) form.insertBefore(el, sub); else form.appendChild(el);
  }
  el.textContent  = msg;
  el.style.display = 'block';
}

function clearFormError(form) {
  var el = form.querySelector('.form-error-msg');
  if (el) el.style.display = 'none';
}

function showSuccessCard(form, title, bodyHtml) {
  form.innerHTML =
    '<div style="text-align:center;padding:2rem 1rem">' +
    '<div style="font-size:3.5rem;margin-bottom:1rem">✉️</div>' +
    '<h3 style="margin-bottom:.6rem">' + title + '</h3>' +
    '<p style="color:var(--text-secondary);line-height:1.75">' + bodyHtml + '</p>' +
    '<a href="' + window.PinkNail.rootPath('auth/login.html') + '" ' +
    'class="btn btn-primary" style="margin-top:1.75rem;display:inline-flex">Go to Sign In →</a>' +
    '</div>';
}

function isEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }

function mapAuthError(msg) {
  if (!msg) return 'An unexpected error occurred.';
  var m = msg.toLowerCase();
  if (m.includes('invalid login credentials') || m.includes('invalid credentials'))
    return 'Incorrect email or password.';
  if (m.includes('email not confirmed'))
    return 'Email not confirmed. Check your inbox and click the confirmation link.';
  if (m.includes('user already registered') || m.includes('already registered'))
    return 'This email is already registered. Please sign in.';
  if (m.includes('database error') || m.includes('unexpected_failure'))
    return 'A database error occurred. Please try again.';
  if (m.includes('rate limit') || m.includes('too many'))
    return 'Too many attempts. Please wait a moment.';
  if (m.includes('network') || m.includes('failed to fetch'))
    return 'Network error. Check your connection.';
  return msg;
}

window.handleLogout = handleLogout;
console.log('[PinkNail] auth.js ready ✓');
