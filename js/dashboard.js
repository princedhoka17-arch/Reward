cat > /mnt/user-data/outputs/PINK-NAIL-REWARD/js/dashboard.js << 'ENDOFFILE'
// ================================================================
// dashboard.js  —  Customer Dashboard
// Includes: reward notification banner support
// ================================================================

var _profile = null;

document.addEventListener('DOMContentLoaded', async function () {
  var PN = window.PinkNail;
  if (!PN) { console.error('[Dashboard] window.PinkNail not found'); return; }

  var user = await PN.requireAuth();
  if (!user) return;

  _profile = await PN.getCurrentProfile();
  if (!_profile) { PN.ui.showToast('Profile not found. Please contact support.', 'error'); return; }

  // Redirect admin who lands here by mistake
  if (_profile.role === 'admin') {
    window.location.href = PN.rootPath('admin/booking-management.html'); return;
  }

  _renderHeader();
  _renderTierProgress();
  _loadStats();
  _loadRecentBookings();
  _loadRecentTransactions();
  _loadAvailableRewards();     // includes new-reward notifications

  // Sidebar
  var nameEl   = document.getElementById('nav-user-name');
  var tierEl   = document.getElementById('nav-user-tier');
  var avatarEl = document.getElementById('nav-avatar-initials');
  if (nameEl)   nameEl.textContent   = _profile.full_name;
  if (tierEl)   tierEl.innerHTML     = PN.ui.getTierBadge(_profile.tier);
  if (avatarEl) avatarEl.textContent = _initials(_profile.full_name);

  document.querySelectorAll('[data-action="logout"]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      PN.client.auth.signOut().then(function () { window.location.href = PN.rootPath('index.html'); });
    });
  });
});

// ── Header greeting
function _renderHeader() {
  var PN = window.PinkNail;
  var el = document.getElementById('dash-greeting');
  if (el) {
    var h = new Date().getHours();
    var g = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    el.innerHTML = g + ', <em>' + _profile.full_name.split(' ')[0] + '</em>! 💅';
  }
  var tierEl = document.getElementById('dash-tier');
  if (tierEl) tierEl.innerHTML = PN.ui.getTierBadge(_profile.tier);
  var ptsEl  = document.getElementById('dash-points');
  if (ptsEl)  ptsEl.textContent = _profile.total_points.toLocaleString('en-IN');
}

// ── Tier progress bar
function _renderTierProgress() {
  var cfg   = window.PinkNail.config;
  var bar   = document.getElementById('tier-progress-bar');
  var label = document.getElementById('tier-progress-label');
  if (!bar) return;
  var pts  = _profile.total_points;
  var from = 0, to = cfg.TIER_GOLD, next = 'Gold';
  if (_profile.tier === 'gold')     { from = cfg.TIER_GOLD;     to = cfg.TIER_PLATINUM; next = 'Platinum'; }
  if (_profile.tier === 'platinum') { bar.style.width='100%'; if(label) label.textContent='🏆 Maximum tier reached!'; return; }
  var pct = Math.min(100, Math.round(((pts - from) / (to - from)) * 100));
  bar.style.width = pct + '%';
  if (label) label.textContent = (to - pts).toLocaleString('en-IN') + ' pts to ' + next;
}

// ── Stats
async function _loadStats() {
  var PN = window.PinkNail;
  try {
    var bookings  = await PN.fetchCustomerBookings(_profile.id);
    var completed = bookings.filter(function(b){ return b.status==='completed'; });
    var spent     = completed.reduce(function(s,b){ return s+parseFloat(b.total_amount); }, 0);
    var cfg       = PN.config;
    var toNext    = _profile.tier==='silver' ? cfg.TIER_GOLD - _profile.total_points
                  : _profile.tier==='gold'   ? cfg.TIER_PLATINUM - _profile.total_points : 0;
    _setEl('stat-total-bookings',     bookings.length);
    _setEl('stat-completed-bookings', completed.length);
    _setEl('stat-total-spent',        PN.ui.formatCurrency(spent));
    _setEl('stat-points-to-next',     _profile.tier==='platinum' ? '—' : toNext.toLocaleString('en-IN'));
  } catch(err){ console.error('[Dashboard] loadStats:', err); }
}

// ── Recent bookings
async function _loadRecentBookings() {
  var PN  = window.PinkNail;
  var el  = document.getElementById('recent-bookings');
  if (!el) return;
  try {
    var list = await PN.fetchCustomerBookings(_profile.id, 5);
    if (!list.length) {
      el.innerHTML = '<div class="empty-state-block"><span class="empty-icon">📅</span>' +
        '<p>No bookings yet. <a href="' + PN.rootPath('booking.html') + '">Book your first appointment!</a></p></div>';
      return;
    }
    el.innerHTML = list.map(function(b){
      return '<div class="booking-row">' +
        '<div class="booking-row-icon">' + _svcIcon(b.service&&b.service.category) + '</div>' +
        '<div class="booking-row-info">' +
          '<span class="booking-row-name">' + ((b.service&&b.service.name)||'Service') + '</span>' +
          '<span class="booking-row-date">' + PN.ui.formatDate(b.booking_date) + ' · ' + _fmt12(b.booking_time) + '</span>' +
        '</div>' +
        '<div class="booking-row-right">' +
          PN.ui.getStatusBadge(b.status) +
          '<span class="booking-row-amount">' + PN.ui.formatCurrency(b.total_amount) + '</span>' +
          (b.points_earned ? '<span class="booking-row-points">+'+b.points_earned+' pts</span>' : '') +
        '</div></div>';
    }).join('');
  } catch(err){ console.error('[Dashboard] loadRecentBookings:', err); el.innerHTML='<p class="error-state">Failed to load.</p>'; }
}

// ── Point transactions
async function _loadRecentTransactions() {
  var PN = window.PinkNail;
  var el = document.getElementById('point-history');
  if (!el) return;
  try {
    var txs = await PN.fetchPointTransactions(_profile.id, 8);
    if (!txs.length) { el.innerHTML='<p class="empty-state-inline">No transactions yet.</p>'; return; }
    el.innerHTML = txs.map(function(tx){
      var pos = tx.points > 0;
      return '<div class="tx-row">' +
        '<div class="tx-icon ' + tx.transaction_type + '">' + (pos?'↑':'↓') + '</div>' +
        '<div class="tx-info"><span class="tx-desc">' + tx.description + '</span>' +
          '<span class="tx-date">' + PN.ui.formatDate(tx.created_at) + '</span></div>' +
        '<div class="tx-points ' + (pos?'positive':'negative') + '">' + (pos?'+':'') + tx.points + ' pts</div></div>';
    }).join('');
  } catch(err){ console.error('[Dashboard] loadTransactions:', err); }
}

// ── Available rewards + NEW badge notification
async function _loadAvailableRewards() {
  var PN  = window.PinkNail;
  var el  = document.getElementById('available-rewards');
  var notifBanner = document.getElementById('reward-notification-banner');
  if (!el) return;

  try {
    var rewards = await PN.fetchRewards(_profile.tier);
    if (!rewards.length) { el.innerHTML='<p class="empty-state-inline">No rewards available right now.</p>'; return; }

    // ── Detect NEW rewards (created within last 7 days)
    var now     = Date.now();
    var sevenD  = 7 * 24 * 60 * 60 * 1000;
    var newRewards = rewards.filter(function(r){
      return r.created_at && (now - new Date(r.created_at).getTime()) < sevenD;
    });

    // Show notification banner if new rewards exist
    if (notifBanner && newRewards.length > 0) {
      notifBanner.style.display = 'flex';
      var notifText = document.getElementById('reward-notif-text');
      if (notifText) {
        notifText.textContent = newRewards.length === 1
          ? '🎉 New reward available: "' + newRewards[0].name + '"'
          : '🎉 ' + newRewards.length + ' new rewards just added! Check them out below.';
      }
    }

    var icons = { discount:'🏷️', freebie:'🎁', upgrade:'⬆️' };

    el.innerHTML = rewards.slice(0, 4).map(function(r){
      var canRedeem = r.points_required <= _profile.total_points;
      var isNew     = r.created_at && (now - new Date(r.created_at).getTime()) < sevenD;
      return '<div class="reward-mini-card ' + (canRedeem?'redeemable':'locked') + '">' +
        '<div class="reward-mini-icon">' + (icons[r.reward_type]||'🎁') + '</div>' +
        '<div class="reward-mini-info">' +
          '<span class="reward-mini-name">' + r.name +
            (isNew ? ' <span class="new-badge">NEW</span>' : '') +
          '</span>' +
          '<span class="reward-mini-pts">' + r.points_required.toLocaleString('en-IN') + ' pts</span>' +
        '</div>' +
        (canRedeem
          ? '<a href="' + PN.rootPath('dashboard/rewards.html') + '" class="btn btn-accent btn-xs">Redeem</a>'
          : '<span class="reward-locked-pts">' + (r.points_required - _profile.total_points).toLocaleString('en-IN') + ' more pts</span>') +
        '</div>';
    }).join('');

  } catch(err){ console.error('[Dashboard] loadRewards:', err); }
}

// ── Helpers
function _setEl(id,v){ var e=document.getElementById(id); if(e) e.textContent=v; }
function _initials(n){ var p=(n||'?').split(' '); return (p.length>=2?p[0][0]+p[p.length-1][0]:p[0][0]).toUpperCase(); }
function _svcIcon(c){ return {manicure:'💅',pedicure:'🦶','nail-art':'🎨',extension:'✨',spa:'🌿'}[c]||'💆'; }
function _fmt12(t){
  if(!t)return''; var p=t.split(':').map(Number), h=p[0], m=p[1];
  return (h>12?h-12:(h===0?12:h))+':'+String(m).padStart(2,'0')+(h>=12?' PM':' AM');
}
console.log('[PinkNail] dashboard.js ready ✓');