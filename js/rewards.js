claud
// ================================================================
// rewards.js — Reward Redemption System + New Reward Notifications
// Pink Nail Reward System
// ================================================================

var profile     = null;
var rewards     = [];
var redemptions = [];

document.addEventListener('DOMContentLoaded', async function () {
  var PN = window.PinkNail;
  if (!PN) { console.error('[Rewards] window.PinkNail not found'); return; }

  await PN.requireAuth();
  profile = await PN.getCurrentProfile();
  if (!profile) return;

  renderUserPointsBanner();
  await loadRewards();
  await loadRedemptionHistory();
});

// ── User points banner ─────────────────────────────────────────
function renderUserPointsBanner() {
  var PN = window.PinkNail;

  // Main banner
  var el = document.getElementById('rewards-points-banner');
  if (el) {
    el.innerHTML =
      '<div class="points-banner-left">' +
        PN.ui.getTierBadge(profile.tier) +
        '<span class="points-banner-value">' + profile.total_points.toLocaleString('en-IN') +
        ' <small>pts available</small></span>' +
      '</div>' +
      '<a href="customer-dashboard.html" class="btn btn-outline btn-sm">Dashboard</a>';
  }

  // Also update tier progress if elements exist
  var bar   = document.getElementById('tier-track-fill');
  var label = document.getElementById('tier-track-label');
  var cfg   = PN.config;
  if (bar) {
    var pts   = profile.total_points;
    var from  = 0, to = cfg.TIER_GOLD, next = 'Gold';
    if (profile.tier === 'gold')     { from = cfg.TIER_GOLD;    to = cfg.TIER_PLATINUM; next = 'Platinum'; }
    if (profile.tier === 'platinum') { bar.style.width = '100%'; if(label) label.textContent='🏆 Maximum tier!'; return; }
    var pct = Math.min(100, Math.round(((pts - from) / (to - from)) * 100));
    bar.style.width = pct + '%';
    if (label) label.textContent = (to - pts).toLocaleString('en-IN') + ' pts to ' + next;
  }
}

// ── Load rewards with NEW badge detection ──────────────────────
async function loadRewards() {
  var PN   = window.PinkNail;
  var grid = document.getElementById('rewards-grid');
  if (!grid) return;

  grid.innerHTML = '<div class="loading-state"><span class="spinner"></span> Loading rewards…</div>';

  try {
    // Fetch all active rewards ordered newest first
    var res = await PN.client
      .from('rewards')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (res.error) throw res.error;
    rewards = res.data || [];

    if (!rewards.length) {
      grid.innerHTML = '<div class="empty-state-block"><span>🎁</span><p>No rewards available right now. Check back soon!</p></div>';
      return;
    }

    // Determine "new" threshold — rewards added in the last 7 days get the NEW badge
    var sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    // Show notification banner if any new rewards exist
    var newRewards = rewards.filter(function(r) {
      return r.created_at && new Date(r.created_at) > sevenDaysAgo;
    });
    renderNewRewardBanner(newRewards);

    grid.innerHTML = rewards.map(function(r) {
      var isNew = r.created_at && new Date(r.created_at) > sevenDaysAgo;
      return renderRewardCard(r, isNew);
    }).join('');

  } catch (err) {
    console.error('[Rewards] loadRewards error:', err);
    grid.innerHTML = '<p class="error-state">Failed to load rewards. Please refresh.</p>';
  }
}

// ── New reward notification banner ────────────────────────────
function renderNewRewardBanner(newRewards) {
  var banner = document.getElementById('new-rewards-banner');
  if (!banner) return;

  if (!newRewards.length) {
    banner.style.display = 'none';
    return;
  }

  banner.style.display = 'flex';
  banner.innerHTML =
    '<div class="new-rewards-banner-left">' +
      '<span class="new-rewards-bell">🔔</span>' +
      '<div>' +
        '<strong>' + newRewards.length + ' New Reward' + (newRewards.length > 1 ? 's' : '') + ' Available!</strong>' +
        '<p>' + newRewards.map(function(r){ return r.name; }).join(', ') + '</p>' +
      '</div>' +
    '</div>' +
    '<button class="new-rewards-dismiss" onclick="dismissNewBanner()" aria-label="Dismiss">✕</button>';
}

function dismissNewBanner() {
  var banner = document.getElementById('new-rewards-banner');
  if (banner) banner.style.display = 'none';
}
window.dismissNewBanner = dismissNewBanner;

// ── Render individual reward card ──────────────────────────────
function renderRewardCard(reward, isNew) {
  var PN        = window.PinkNail;
  var canRedeem = profile.total_points >= reward.points_required;
  var tierOk    = isTierEligible(profile.tier, reward.min_tier);
  var eligible  = canRedeem && tierOk;
  var ptsNeeded = reward.points_required - profile.total_points;
  var cfg       = PN.config;

  return (
    '<div class="reward-card ' + (eligible ? 'reward-available' : 'reward-locked') + '">' +
      (isNew ? '<div class="reward-new-badge">NEW</div>' : '') +
      '<div class="reward-card-header">' +
        '<span class="reward-card-icon">' + getRewardIcon(reward.reward_type) + '</span>' +
        (reward.min_tier !== 'silver'
          ? '<span class="reward-tier-badge tier-' + reward.min_tier + '">' + cfg.TIER_LABELS[reward.min_tier] + '</span>'
          : '') +
      '</div>' +
      '<div class="reward-card-body">' +
        '<h4 class="reward-card-name">' + reward.name + '</h4>' +
        '<p class="reward-card-desc">' + (reward.description || '') + '</p>' +
        '<div class="reward-card-value">' +
          (reward.discount_amount > 0 ? '<span class="reward-discount">' + PN.ui.formatCurrency(reward.discount_amount) + ' off</span>' : '') +
          (reward.reward_type === 'freebie' ? '<span class="reward-freebie">Free Service</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="reward-card-footer">' +
        '<div class="reward-points-required">' +
          '<span class="reward-pts-icon">💎</span>' +
          '<span class="reward-pts-value">' + reward.points_required.toLocaleString('en-IN') + ' pts</span>' +
        '</div>' +
        (eligible
          ? '<button class="btn btn-accent btn-sm" onclick="openRedeemModal(\'' + reward.id + '\')">Redeem</button>'
          : !tierOk
            ? '<span class="reward-locked-msg">Requires ' + cfg.TIER_LABELS[reward.min_tier] + ' tier</span>'
            : '<span class="reward-locked-msg">' + ptsNeeded.toLocaleString('en-IN') + ' more pts</span>') +
      '</div>' +
    '</div>'
  );
}

// ── Redeem Modal ───────────────────────────────────────────────
function openRedeemModal(rewardId) {
  var reward  = rewards.find(function(r){ return r.id === rewardId; });
  if (!reward) return;
  var modal   = document.getElementById('redeem-modal');
  var content = document.getElementById('redeem-modal-content');
  if (!modal || !content) return;

  var PN = window.PinkNail;

  content.innerHTML =
    '<div class="modal-header">' +
      '<h3>Confirm Redemption</h3>' +
      '<button class="modal-close" onclick="closeRedeemModal()">✕</button>' +
    '</div>' +
    '<div class="modal-body">' +
      '<div class="redeem-reward-preview">' +
        '<span class="redeem-icon">' + getRewardIcon(reward.reward_type) + '</span>' +
        '<div><h4>' + reward.name + '</h4><p>' + (reward.description || '') + '</p></div>' +
      '</div>' +
      '<div class="redeem-points-summary">' +
        '<div class="redeem-summary-row"><span>Points Required</span><span class="negative">−' + reward.points_required.toLocaleString('en-IN') + ' pts</span></div>' +
        '<div class="redeem-summary-row"><span>Current Balance</span><span>' + profile.total_points.toLocaleString('en-IN') + ' pts</span></div>' +
        '<div class="redeem-summary-row total"><span>After Redemption</span><span>' + (profile.total_points - reward.points_required).toLocaleString('en-IN') + ' pts</span></div>' +
      '</div>' +
      '<p class="redeem-note">⚠️ This redemption will be reviewed and approved by our team within 24 hours.</p>' +
    '</div>' +
    '<div class="modal-footer">' +
      '<button class="btn btn-outline" onclick="closeRedeemModal()">Cancel</button>' +
      '<button class="btn btn-accent" onclick="submitRedemption(\'' + reward.id + '\',' + reward.points_required + ')">Confirm Redemption</button>' +
    '</div>';

  modal.classList.add('open');
}

function closeRedeemModal() {
  var modal = document.getElementById('redeem-modal');
  if (modal) modal.classList.remove('open');
}

async function submitRedemption(rewardId, pointsRequired) {
  var PN  = window.PinkNail;
  var btn = document.querySelector('#redeem-modal-content .btn-accent');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="btn-spinner"></span> Processing…'; }

  try {
    var res = await PN.client
      .from('reward_redemptions')
      .insert({ customer_id: profile.id, reward_id: rewardId, points_used: pointsRequired, status: 'pending' });

    if (res.error) throw res.error;

    closeRedeemModal();
    PN.ui.showToast('Redemption submitted! Our team will approve it shortly. 🎁', 'success');
    await loadRedemptionHistory();

  } catch (err) {
    console.error('[Rewards] submitRedemption error:', err);
    window.PinkNail.ui.showToast('Redemption failed: ' + (err.message || 'Please try again.'), 'error');
    if (btn) { btn.disabled = false; btn.innerHTML = 'Confirm Redemption'; }
  }
}

// ── Redemption history ─────────────────────────────────────────
async function loadRedemptionHistory() {
  var PN        = window.PinkNail;
  var container = document.getElementById('redemption-history');
  if (!container) return;

  try {
    redemptions = await PN.fetchRedemptions(profile.id);

    if (!redemptions.length) {
      container.innerHTML = '<p class="empty-state-inline">No redemptions yet.</p>';
      return;
    }

    var rows = redemptions.map(function(r) {
      return '<tr>' +
        '<td>' + (r.reward && r.reward.name || '—') + '</td>' +
        '<td class="negative">−' + r.points_used.toLocaleString('en-IN') + '</td>' +
        '<td>' + PN.ui.getStatusBadge(r.status) + '</td>' +
        '<td>' + PN.ui.formatDate(r.created_at) + '</td>' +
      '</tr>';
    }).join('');

    container.innerHTML =
      '<table class="data-table">' +
        '<thead><tr><th>Reward</th><th>Points Used</th><th>Status</th><th>Date</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table>';
  } catch (err) {
    console.error('[Rewards] loadRedemptionHistory error:', err);
  }
}

// ── Utils ──────────────────────────────────────────────────────
function isTierEligible(userTier, minTier) {
  var order = ['silver', 'gold', 'platinum'];
  return order.indexOf(userTier) >= order.indexOf(minTier);
}
function getRewardIcon(type) {
  var icons = { discount:'🏷️', freebie:'🎁', upgrade:'⬆️' };
  return icons[type] || '🎁';
}

// Close modal on backdrop
document.addEventListener('click', function(e) {
  var modal = document.getElementById('redeem-modal');
  if (modal && e.target === modal) closeRedeemModal();
});

window.openRedeemModal  = openRedeemModal;
window.closeRedeemModal = closeRedeemModal;
window.submitRedemption = submitRedemption;
console.log('[PinkNail] rewards.js ready ✓');