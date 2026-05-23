// ================================================================
// supabase.js  —  Pink Nail Reward System
// ================================================================
//
// GLOBAL VARIABLE ARCHITECTURE  (read this before editing)
// ─────────────────────────────────────────────────────────────────
//
//  window.supabase          ← SET BY THE CDN SCRIPT TAG (the library)
//                             = { createClient, PostgrestClient, ... }
//                             DO NOT OVERWRITE THIS
//
//  window.supabaseClient    ← SET BY THIS FILE (the live client instance)
//                             = the object returned by createClient()
//                             = has .auth  .from()  .rpc()  .storage
//
//  window.PinkNail          ← SET BY THIS FILE (full app namespace)
//                             = { client, ui, requireAuth, ... }
//
// CORRECT USAGE IN ANY PAGE:
//   window.supabaseClient.auth.getUser()
//   window.supabaseClient.from('services').select('*')
//   window.PinkNail.client.auth.signUp(...)
//   window.PinkNail.fetchServices()
//
// WHAT WAS FIXED IN THIS VERSION:
//   1. detectSessionInUrl changed from false → true
//      Without this, PASSWORD_RECOVERY event never fires on the
//      reset-password page. Supabase only parses the URL hash
//      (access_token, type=recovery) when this flag is true.
//
//   2. rootPath() now strips the GitHub Pages repo-name prefix
//      before calculating folder depth. Without this, a page at
//      /pink-nail/auth/reset-password.html was seen as depth 2
//      instead of depth 1, producing '../../' instead of '../'.
//
//   3. Everything else is unchanged — no behaviour regressions.
//
// ================================================================

(function (win) {
  'use strict';

  // ── STEP 1: Verify the CDN library loaded correctly ───────────
  //
  // The UMD CDN script tag must be:
  //   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>
  //
  // That script sets win.supabase = { createClient, ... }
  // If win.supabase is missing, the ESM build was loaded instead (wrong URL).

  if (typeof win.supabase === 'undefined') {
    console.error(
      '[PinkNail] FATAL: window.supabase is undefined.\n' +
      'The Supabase CDN script did not load or used the wrong URL.\n' +
      'Required tag (MUST come before supabase.js):\n' +
      '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"><\/script>'
    );
    return;
  }

  if (typeof win.supabase.createClient !== 'function') {
    // window.supabase exists but has no createClient.
    // Most likely cause: a previous version of this file ran
    //   window.supabase = createClient(...)
    // and overwrote the library object with the client instance.
    console.error(
      '[PinkNail] FATAL: window.supabase exists but window.supabase.createClient is not a function.\n' +
      'This means window.supabase was overwritten with the client instance by an old version of this file.\n' +
      'Hard-reload the page (Ctrl+Shift+R / Cmd+Shift+R) to clear the cached script.\n' +
      'If the problem persists, clear browser storage and confirm this file does not contain:\n' +
      '  window.supabase = createClient(...)'
    );
    console.error('[PinkNail] window.supabase currently contains:', win.supabase);
    return;
  }

  // ── STEP 2: Credentials ───────────────────────────────────────
  var SUPABASE_URL = 'https://dlszdsiaxzeylmvwsbkf.supabase.co';
  var SUPABASE_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
    'eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRsc3pkc2lheHpleWxtdndzYmtmIiwicm9sZSI6' +
    'ImFub24iLCJpYXQiOjE3Nzg1MDE5OTYsImV4cCI6MjA5NDA3Nzk5Nn0.' +
    'E98HgedXaiNBAN98B90EO5LVwpa6zlJmqu1fngcGRc8';

  // ── STEP 3: Create the client ─────────────────────────────────
  //
  // win.supabase            = the CDN library  { createClient, ... }
  // win.supabase.createClient(url, key)  returns the live client
  // _client                 = the live client  { auth, from, rpc, ... }
  //
  // NEVER do:  win.supabase = _client   ← that destroys the library
  //
  // ✅ FIX #1: detectSessionInUrl MUST be true.
  //    Supabase reads the URL hash (#access_token=...&type=recovery)
  //    only when this flag is true. With false, the PASSWORD_RECOVERY
  //    auth event never fires and the reset-password page shows
  //    "link expired" even when the token is perfectly valid.

  var _client = win.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      autoRefreshToken:   true,
      persistSession:     true,
      detectSessionInUrl: true,   // ← FIXED: was false, MUST be true for PASSWORD_RECOVERY
      storageKey:         'pnr-auth'
    }
  });

  // ── STEP 4: Verify the client is valid ────────────────────────
  if (!_client || typeof _client.from !== 'function' || typeof _client.auth === 'undefined') {
    console.error('[PinkNail] createClient() returned an invalid client:', _client);
    return;
  }

  console.log('[PinkNail] Supabase client created successfully ✓');
  console.log('[PinkNail] Available on: window.supabaseClient  and  window.PinkNail.client');
  console.log('[PinkNail] Test: window.supabaseClient.from("services").select("*")');

  // ── STEP 5: Path resolver (GitHub Pages compatible) ───────────
  //
  // Builds a root-relative prefix from any folder depth.
  //
  // HOW IT WORKS (Live Server / local):
  //   pathname = /auth/reset-password.html
  //   parts    = ['auth', 'reset-password.html']
  //   folders  = ['auth']
  //   depth    = 1  →  prefix = '../'
  //
  // HOW IT WORKS (GitHub Pages):
  //   pathname = /pink-nail/auth/reset-password.html
  //   parts    = ['pink-nail', 'auth', 'reset-password.html']
  //
  //   ✅ FIX #2: The first segment 'pink-nail' is NOT in SUBS,
  //   so we strip it before depth calculation:
  //   parts    = ['auth', 'reset-password.html']  (after strip)
  //   folders  = ['auth']
  //   depth    = 1  →  prefix = '../'   ← correct
  //
  //   OLD BUG (without strip):
  //   folders  = ['pink-nail', 'auth']
  //   depth    = 2  →  prefix = '../../'  ← one level too deep, 404s

  var SUBS = ['auth', 'dashboard', 'admin', 'css', 'js', 'database', 'assets', 'booking'];

  function rootPath(rel) {
    var raw   = win.location.pathname.replace(/\\/g, '/');
    var parts = raw.split('/').filter(Boolean);

    // Strip GitHub Pages repo-name prefix (e.g. 'pink-nail').
    // Condition: first segment is not a known subfolder — it must be the repo slug.
    if (parts.length > 0 && SUBS.indexOf(parts[0]) === -1) {
      parts = parts.slice(1);
    }

    var folders = parts.slice(0, parts.length - 1); // drop filename
    var depth   = 0;
    for (var i = folders.length - 1; i >= 0; i--) {
      if (SUBS.indexOf(folders[i]) !== -1) {
        depth = folders.length - i;
        break;
      }
    }

    var prefix = depth > 0 ? (new Array(depth + 1)).join('../') : './';
    return prefix + rel.replace(/^\/+/, '');
  }

  // ── STEP 6: Auth helpers ──────────────────────────────────────

  async function getCurrentUser() {
    try {
      var r = await _client.auth.getSession();
      if (r.error) { console.warn('[PN] getSession:', r.error.message); return null; }
      return (r.data && r.data.session) ? r.data.session.user : null;
    } catch (e) { console.error('[PN] getCurrentUser:', e.message); return null; }
  }

  async function getCurrentProfile() {
    try {
      var user = await getCurrentUser();
      if (!user) return null;
      var r = await _client.from('profiles').select('*').eq('id', user.id).single();
      if (r.error) {
        if (r.error.code !== 'PGRST116') console.warn('[PN] getProfile:', r.error.message);
        return null;
      }
      return r.data;
    } catch (e) { console.error('[PN] getCurrentProfile:', e.message); return null; }
  }

  async function requireAuth() {
    var user = await getCurrentUser();
    if (!user) { win.location.href = rootPath('auth/login.html'); return null; }
    return user;
  }

  async function requireAdmin() {
    var profile = await getCurrentProfile();
    if (!profile || profile.role !== 'admin') {
      win.location.href = rootPath('admin/admin-login.html');
      return null;
    }
    return profile;
  }

  async function redirectIfLoggedIn() {
    try {
      var profile = await getCurrentProfile();
      if (!profile) return;
      win.location.href = profile.role === 'admin'
        ? rootPath('admin/booking-management.html')
        : rootPath('dashboard/customer-dashboard.html');
    } catch (e) { /* stay on page */ }
  }

  // ── STEP 7: Database helpers ──────────────────────────────────

  async function fetchServices() {
    var r = await _client.from('services').select('*')
      .eq('is_active', true).order('category').order('name');
    if (r.error) throw r.error;
    return r.data || [];
  }

  async function fetchCustomerBookings(customerId, limit) {
    var r = await _client.from('bookings')
      .select('*, service:services(name,category,price,duration_mins)')
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false })
      .limit(limit || 50);
    if (r.error) throw r.error;
    return r.data || [];
  }

  async function fetchRewards(tierFilter) {
    var q = _client.from('rewards').select('*').eq('is_active', true).order('points_required');
    if (tierFilter) {
      var all = ['silver', 'gold', 'platinum'];
      var idx = all.indexOf(tierFilter);
      if (idx >= 0) q = q.in('min_tier', all.slice(0, idx + 1));
    }
    var r = await q;
    if (r.error) throw r.error;
    return r.data || [];
  }

  async function fetchPointTransactions(customerId, limit) {
    var r = await _client.from('point_transactions').select('*')
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false })
      .limit(limit || 20);
    if (r.error) throw r.error;
    return r.data || [];
  }

  async function fetchRedemptions(customerId) {
    var r = await _client.from('reward_redemptions')
      .select('*, reward:rewards(name,description,reward_type)')
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false });
    if (r.error) throw r.error;
    return r.data || [];
  }

  // ── STEP 8: UI helpers ────────────────────────────────────────

  function showToast(msg, type, duration) {
    type = type || 'success'; duration = duration || 3500;
    var wrap = document.getElementById('_pn_toasts');
    if (!wrap) {
      wrap = document.createElement('div'); wrap.id = '_pn_toasts';
      wrap.setAttribute('style',
        'position:fixed;top:1.4rem;right:1.4rem;z-index:99999;' +
        'display:flex;flex-direction:column;gap:8px;pointer-events:none'
      );
      document.body.appendChild(wrap);
    }
    if (!document.getElementById('_pn_tcss')) {
      var s = document.createElement('style'); s.id = '_pn_tcss';
      s.textContent =
        '@keyframes _pnIn{from{opacity:0;transform:translateX(20px)}to{opacity:1;transform:none}}' +
        '@keyframes _pnOut{to{opacity:0;transform:translateX(20px)}}';
      document.head.appendChild(s);
    }
    var C = { success: '#10B981', error: '#EF4444', info: '#3B82F6', warning: '#F59E0B' };
    var I = { success: '✓',       error: '✕',       info: 'ℹ',       warning: '⚠'      };
    var cl = C[type] || C.info;
    var el = document.createElement('div');
    el.setAttribute('style',
      'background:#1e1525;color:#f5f0f8;border-left:4px solid ' + cl + ';' +
      'padding:12px 18px;border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,.5);' +
      'display:flex;gap:10px;align-items:center;font-size:14px;font-family:inherit;' +
      'min-width:240px;max-width:360px;pointer-events:all;cursor:pointer;' +
      'animation:_pnIn .22s ease both'
    );
    el.innerHTML = '<b style="color:' + cl + ';flex-shrink:0">' + I[type] + '</b><span>' + msg + '</span>';
    wrap.appendChild(el);
    function bye() {
      el.style.animation = '_pnOut .22s ease forwards';
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 240);
    }
    el.addEventListener('click', bye);
    setTimeout(bye, duration);
  }

  function formatDate(s) {
    if (!s) return '—';
    try {
      var p = s.split('T')[0].split('-');
      return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric'
      });
    } catch (e) { return s; }
  }

  function formatCurrency(n) {
    return '₹' + parseFloat(n || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    });
  }

  function getTierBadge(tier) {
    var M = {
      silver:   { c: '#A8B2C1', i: '🥈', l: 'Silver'   },
      gold:     { c: '#D4AF37', i: '🥇', l: 'Gold'     },
      platinum: { c: '#B5A8D4', i: '💎', l: 'Platinum' }
    };
    var m = M[tier] || M.silver;
    return '<span class="tier-badge tier-' + tier + '" style="color:' + m.c + '">' + m.i + ' ' + m.l + '</span>';
  }

  function getStatusBadge(status) {
    var L = {
      pending:   'Pending',
      confirmed: 'Confirmed',
      completed: 'Completed',
      cancelled: 'Cancelled',
      rejected:  'Rejected'
    };
    return '<span class="status-badge status-' + status + '">' + (L[status] || status) + '</span>';
  }

  function debounce(fn, ms) {
    var t; ms = ms || 300;
    return function () {
      var a = arguments;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(null, a); }, ms);
    };
  }

  // ── STEP 9: Constants ─────────────────────────────────────────
  var CONFIG = {
    POINTS_PER_100: 10,
    TIER_GOLD:      1000,
    TIER_PLATINUM:  5000,
    TIER_LABELS:  { silver: 'Silver', gold: 'Gold', platinum: 'Platinum' },
    TIER_COLORS:  { silver: '#A8B2C1', gold: '#D4AF37', platinum: '#B5A8D4' },
    BOOKING_STATUS_LABELS: {
      pending:   'Pending',
      confirmed: 'Confirmed',
      completed: 'Completed',
      cancelled: 'Cancelled',
      rejected:  'Rejected'
    }
  };

  // ── STEP 10: Publish globals ──────────────────────────────────
  //
  // NAMING STRATEGY (crystal clear):
  //
  //  win.supabase          ← UNTOUCHED  (CDN library, set by CDN script)
  //  win.supabaseClient    ← the live client instance  ← SET HERE
  //  win.PinkNail          ← full app namespace        ← SET HERE
  //  win.PinkNail.client   ← same as win.supabaseClient (alias)
  //
  // Shims for backward compatibility:
  //  win.SupabaseClient    ← same as win.supabaseClient (old capitalisation)
  //  win.db                ← alias for win.PinkNail
  //  win.ui                ← alias for win.PinkNail.ui

  // PRIMARY: the client instance
  win.supabaseClient = _client;

  // PRIMARY: full app namespace
  win.PinkNail = {
    client:                _client,
    rootPath:              rootPath,
    config:                CONFIG,
    getCurrentUser:        getCurrentUser,
    getCurrentProfile:     getCurrentProfile,
    requireAuth:           requireAuth,
    requireAdmin:          requireAdmin,
    redirectIfLoggedIn:    redirectIfLoggedIn,
    fetchServices:         fetchServices,
    fetchCustomerBookings: fetchCustomerBookings,
    fetchRewards:          fetchRewards,
    fetchPointTransactions: fetchPointTransactions,
    fetchRedemptions:      fetchRedemptions,
    ui: {
      showToast:      showToast,
      formatDate:     formatDate,
      formatCurrency: formatCurrency,
      getTierBadge:   getTierBadge,
      getStatusBadge: getStatusBadge,
      debounce:       debounce
    }
  };

  // SHIMS: backward-compat aliases (do not remove)
  win.SupabaseClient = _client;
  win.APP_CONFIG     = CONFIG;
  win.db             = win.PinkNail;
  win.ui             = win.PinkNail.ui;

  // ── Self-test log ─────────────────────────────────────────────
  console.log('[PinkNail] ✅ supabase.js initialised');
  console.log('[PinkNail] window.supabase           =', typeof win.supabase,          '(CDN library — NOT overwritten)');
  console.log('[PinkNail] window.supabaseClient      =', typeof win.supabaseClient,    '(live client instance)');
  console.log('[PinkNail] window.supabaseClient.auth =', typeof win.supabaseClient.auth);
  console.log('[PinkNail] window.supabaseClient.from =', typeof win.supabaseClient.from);
  console.log('[PinkNail] window.PinkNail.client     =', typeof win.PinkNail.client);
  console.log('[PinkNail] detectSessionInUrl         = true ✓');
  console.log('[PinkNail] Project URL:', SUPABASE_URL);

}(window));