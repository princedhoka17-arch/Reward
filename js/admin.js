cat > /mnt/user-data/outputs/PINK-NAIL-REWARD/js/admin.js << 'ENDOFFILE'
// ================================================================
// admin.js  —  Admin Panel Logic
// Depends on: supabase.js (window.PinkNail)
// ================================================================

var _adminProfile = null;

document.addEventListener('DOMContentLoaded', async function () {
  var PN = window.PinkNail;
  if (!PN) { console.error('[Admin] window.PinkNail not found'); return; }

  _adminProfile = await PN.requireAdmin();
  if (!_adminProfile) return; // redirected

  // Sidebar info
  var nameEl   = document.getElementById('admin-name');
  var avatarEl = document.getElementById('nav-avatar-initials');
  if (nameEl)   nameEl.textContent   = _adminProfile.full_name;
  if (avatarEl) avatarEl.textContent = _initials(_adminProfile.full_name);

  // Logout
  document.querySelectorAll('[data-action="logout"]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      PN.client.auth.signOut().then(function () {
        window.location.href = PN.rootPath('admin/admin-login.html');
      });
    });
  });

  // Which admin page are we on?
  var page = document.body.getAttribute('data-admin-page');
  if (page === 'bookings')  { loadBookings(); }
  if (page === 'customers') { loadCustomers(); }
  if (page === 'rewards')   { loadRewards(); loadRedemptions(); }
});

// ════════════════════════════════════════════════════════════════
// BOOKINGS
// ════════════════════════════════════════════════════════════════
var _allBookings    = [];
var _bookingFilter  = 'all';
var _bookingSearch  = '';
var _dateFilter     = '';

async function loadBookings() {
  var PN    = window.PinkNail;
  var tbody = document.getElementById('bookings-table-body');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="8" class="loading-state"><span class="spinner"></span> Loading…</td></tr>';
  try {
    var res = await PN.client.from('bookings')
      .select('*, customer:profiles!bookings_customer_id_fkey(full_name,email,phone,tier,total_points), service:services(name,category,price,duration_mins)')
      .order('created_at', { ascending: false });
    if (res.error) throw res.error;
    _allBookings = res.data || [];
    _renderBookingStats(_allBookings);
    _renderBookings(_applyBookingFilters());
  } catch (err) {
    console.error('[Admin] loadBookings:', err);
    tbody.innerHTML = '<tr><td colspan="8" class="error-state">Failed: ' + err.message + '</td></tr>';
  }
}

function _applyBookingFilters() {
  return _allBookings.filter(function (b) {
    var matchStatus = _bookingFilter === 'all' || b.status === _bookingFilter;
    var q = _bookingSearch.toLowerCase();
    var matchSearch = !q || (b.customer && b.customer.full_name && b.customer.full_name.toLowerCase().indexOf(q) >= 0) ||
      (b.service && b.service.name && b.service.name.toLowerCase().indexOf(q) >= 0) ||
      b.id.toLowerCase().indexOf(q) >= 0;
    var matchDate = !_dateFilter || b.booking_date === _dateFilter;
    return matchStatus && matchSearch && matchDate;
  });
}

function filterByStatus(status, el) {
  _bookingFilter = status;
  document.querySelectorAll('.bstat-card').forEach(function (c) { c.classList.remove('active'); });
  if (el) el.classList.add('active');
  _renderBookings(_applyBookingFilters());
}

function clearDateFilter() {
  var el = document.getElementById('date-filter');
  if (el) el.value = '';
  _dateFilter = '';
  _renderBookings(_applyBookingFilters());
}

function _renderBookingStats(list) {
  function ct(s) { return list.filter(function(b){ return b.status===s; }).length; }
  var setEl = function(id,v){ var e=document.getElementById(id); if(e) e.textContent=v; };
  setEl('stat-all',       list.length);
  setEl('stat-pending',   ct('pending'));
  setEl('stat-confirmed', ct('confirmed'));
  setEl('stat-completed', ct('completed'));
  setEl('stat-cancelled', list.filter(function(b){ return b.status==='cancelled'||b.status==='rejected'; }).length);
}

function _renderBookings(list) {
  var PN    = window.PinkNail;
  var tbody = document.getElementById('bookings-table-body');
  var cnt   = document.getElementById('table-count');
  if (!tbody) return;
  if (cnt) cnt.textContent = list.length + ' booking' + (list.length!==1?'s':'');
  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state">No bookings match your filter.</div></td></tr>';
    return;
  }
  var icons = {manicure:'💅', pedicure:'🦶','nail-art':'🎨', extension:'✨', spa:'🌿'};
  tbody.innerHTML = list.map(function (b) {
    var pts  = b.points_earned || 0;
    var acts = _bookingActions(b);
    return '<tr>' +
      '<td><span style="font-family:monospace;font-size:.75rem;color:var(--text-muted);background:var(--surface-3);padding:.15rem .45rem;border-radius:4px">#' + b.id.substring(0,8).toUpperCase() + '</span></td>' +
      '<td><div class="customer-cell"><span class="customer-name">' + (b.customer&&b.customer.full_name||'—') + '</span><span class="customer-email">' + (b.customer&&(b.customer.phone||b.customer.email)||'') + '</span></div></td>' +
      '<td><div style="display:flex;align-items:center;gap:.5rem"><span>' + (icons[(b.service&&b.service.category)]||'💆') + '</span><span style="font-weight:500">' + (b.service&&b.service.name||'—') + '</span></div></td>' +
      '<td><div style="font-weight:500;font-size:.88rem">' + PN.ui.formatDate(b.booking_date) + '</div><div style="font-size:.75rem;color:var(--text-muted)">' + _fmt12(b.booking_time) + '</div></td>' +
      '<td style="font-weight:600;color:var(--accent)">' + PN.ui.formatCurrency(b.total_amount) + '</td>' +
      '<td>' + (pts>0 ? '<span style="font-size:.75rem;font-weight:600;color:var(--gold-accent);background:rgba(212,175,55,.1);padding:.15rem .55rem;border-radius:999px;border:1px solid rgba(212,175,55,.2)">+'+pts+' pts</span>' : '<span style="color:var(--text-muted);font-size:.78rem">—</span>') + '</td>' +
      '<td>' + PN.ui.getStatusBadge(b.status) + '</td>' +
      '<td><div class="action-btns">' + acts + '</div></td>' +
      '</tr>';
  }).join('');
}

function _bookingActions(b) {
  if (b.status === 'pending')
    return '<button class="btn btn-xs btn-success" onclick="openActionModal(\''+b.id+'\',\'confirmed\')">Confirm</button>' +
           '<button class="btn btn-xs btn-danger"  onclick="openActionModal(\''+b.id+'\',\'rejected\')">Reject</button>';
  if (b.status === 'confirmed')
    return '<button class="btn btn-xs btn-accent"  onclick="openActionModal(\''+b.id+'\',\'completed\')">✅ Complete</button>' +
           '<button class="btn btn-xs btn-danger"  onclick="openActionModal(\''+b.id+'\',\'cancelled\')">Cancel</button>';
  return '<span style="color:var(--text-muted);font-size:.78rem">—</span>';
}

function openActionModal(bookingId, newStatus) {
  var b = _allBookings.find(function(x){ return x.id===bookingId; });
  if (!b) return;
  var modal   = document.getElementById('action-modal');
  var content = document.getElementById('action-modal-content');
  if (!modal || !content) return;
  var pts = Math.floor(parseFloat(b.total_amount)/100)*10;
  var cfg = {
    confirmed: {icon:'📅', title:'Confirm Booking',   body:'The customer will be notified that their booking is confirmed.', btnCls:'btn-success', btnTxt:'Confirm'},
    completed: {icon:'✅', title:'Mark as Completed', body:'Points will be automatically awarded to the customer after completion.', btnCls:'btn-accent', btnTxt:'Complete & Award '+pts+' pts'},
    rejected:  {icon:'❌', title:'Reject Booking',    body:'The booking will be rejected.', btnCls:'btn-danger', btnTxt:'Reject'},
    cancelled: {icon:'🚫', title:'Cancel Booking',    body:'The booking will be cancelled.', btnCls:'btn-danger', btnTxt:'Cancel'}
  }[newStatus];
  if (!cfg) return;
  content.innerHTML =
    '<div style="text-align:center;margin-bottom:1.25rem">' +
      '<span style="font-size:2.5rem;display:block;margin-bottom:.6rem">'+cfg.icon+'</span>' +
      '<h3 style="font-size:1.05rem;margin-bottom:.35rem">'+cfg.title+'</h3>' +
      '<p style="font-size:.85rem;color:var(--text-muted)">'+cfg.body+'</p>' +
    '</div>' +
    '<div style="margin-bottom:1rem"><label style="font-size:.8rem;color:var(--text-muted);display:block;margin-bottom:.35rem">Admin Note (optional)</label>' +
    '<textarea id="action-admin-note" rows="2" style="width:100%;background:var(--surface-3);border:1px solid var(--border);border-radius:var(--radius-md);color:var(--text-primary);font-family:var(--font-body);font-size:.87rem;padding:.65rem .9rem;resize:none;outline:none" placeholder="Internal note…"></textarea></div>' +
    '<div style="display:flex;gap:.75rem">' +
      '<button class="btn btn-outline btn-full" onclick="closeActionModal()">Cancel</button>' +
      '<button id="action-confirm-btn" class="btn '+cfg.btnCls+' btn-full" onclick="executeAction(\''+bookingId+'\',\''+newStatus+'\')">'+cfg.btnTxt+'</button>' +
    '</div>';
  modal.classList.add('open');
}

function closeActionModal() {
  var m = document.getElementById('action-modal');
  if (m) m.classList.remove('open');
}

async function executeAction(bookingId, newStatus) {
  var PN   = window.PinkNail;
  var btn  = document.getElementById('action-confirm-btn');
  var note = (document.getElementById('action-admin-note')||{}).value||'';
  if (btn) { btn.disabled=true; btn.innerHTML='<span class="btn-spinner"></span>'; }
  try {
    var upd = { status: newStatus };
    if (note.trim()) upd.admin_notes = note.trim();
    var res = await PN.client.from('bookings').update(upd).eq('id', bookingId);
    if (res.error) throw res.error;
    closeActionModal();
    PN.ui.showToast(newStatus==='completed' ? '✅ Completed! Points awarded.' : 'Booking '+newStatus+'.', 'success');
    await loadBookings();
  } catch (err) {
    console.error('[Admin] executeAction:', err);
    PN.ui.showToast('Failed: '+err.message, 'error');
    if (btn) { btn.disabled=false; btn.innerHTML='Try Again'; }
  }
}

// ════════════════════════════════════════════════════════════════
// CUSTOMERS
// ════════════════════════════════════════════════════════════════
var _allCustomers  = [];
var _custTier      = 'all';
var _custSearch    = '';
var _adjustSign    = '+';

async function loadCustomers() {
  var PN    = window.PinkNail;
  var tbody = document.getElementById('customers-table-body');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="8" class="loading-state"><span class="spinner"></span> Loading…</td></tr>';
  try {
    var res = await PN.client.from('profiles').select('*').eq('role','customer').order('created_at',{ascending:false});
    if (res.error) throw res.error;
    _allCustomers = res.data || [];
    _renderCustStats(_allCustomers);
    _renderCustomers(_applyCustFilters());

    // Bind search
    var si = document.getElementById('customer-search');
    if (si) si.addEventListener('input', PN.ui.debounce(function(){
      _custSearch = si.value.trim(); _renderCustomers(_applyCustFilters());
    }, 250));

    // Bind tier filter
    document.querySelectorAll('[data-tier-filter]').forEach(function(btn){
      btn.addEventListener('click', function(){
        document.querySelectorAll('[data-tier-filter]').forEach(function(b){b.classList.remove('active');});
        btn.classList.add('active');
        _custTier = btn.getAttribute('data-tier-filter');
        _renderCustomers(_applyCustFilters());
      });
    });
  } catch (err) {
    console.error('[Admin] loadCustomers:', err);
    tbody.innerHTML = '<tr><td colspan="8" class="error-state">Failed: '+err.message+'</td></tr>';
  }
}

function _applyCustFilters() {
  return _allCustomers.filter(function(c){
    var matchTier   = _custTier==='all' || c.tier===_custTier;
    var q = _custSearch.toLowerCase();
    var matchSearch = !q || c.full_name.toLowerCase().indexOf(q)>=0 || c.email.toLowerCase().indexOf(q)>=0 || (c.phone||'').indexOf(q)>=0;
    return matchTier && matchSearch;
  });
}

function _renderCustStats(list) {
  var s = function(id,v){ var e=document.getElementById(id); if(e) e.textContent=v; };
  s('cstat-total',    list.length);
  s('cstat-gold',     list.filter(function(c){ return c.tier==='gold'; }).length);
  s('cstat-platinum', list.filter(function(c){ return c.tier==='platinum'; }).length);
  s('cstat-active',   list.filter(function(c){ return c.is_active; }).length);
}

function _renderCustomers(list) {
  var PN    = window.PinkNail;
  var tbody = document.getElementById('customers-table-body');
  var cnt   = document.getElementById('cust-table-count');
  if (!tbody) return;
  if (cnt) cnt.textContent = list.length + ' customer'+(list.length!==1?'s':'');
  if (!list.length) { tbody.innerHTML='<tr><td colspan="8"><div class="empty-state">No customers found.</div></td></tr>'; return; }
  tbody.innerHTML = list.map(function(c){
    return '<tr style="cursor:pointer">' +
      '<td><div style="display:flex;align-items:center;gap:.65rem">' +
        '<div style="width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,var(--pink-500),var(--rose-gold));display:flex;align-items:center;justify-content:center;font-size:.75rem;font-weight:700;color:#fff;flex-shrink:0">'+_initials(c.full_name)+'</div>' +
        '<div><div class="customer-name">'+c.full_name+'</div><div class="customer-email">'+c.email+'</div></div></div></td>' +
      '<td style="color:var(--text-secondary)">'+(c.phone||'—')+'</td>' +
      '<td>'+PN.ui.getTierBadge(c.tier)+'</td>' +
      '<td class="points-cell"><strong>'+c.total_points.toLocaleString('en-IN')+'</strong></td>' +
      '<td>—</td>' +
      '<td><span class="status-badge '+(c.is_active?'status-completed':'status-cancelled')+'">'+(c.is_active?'Active':'Inactive')+'</span></td>' +
      '<td style="color:var(--text-muted);font-size:.82rem">'+PN.ui.formatDate(c.created_at)+'</td>' +
      '<td><div class="action-btns">' +
        '<button class="btn btn-xs btn-accent" onclick="openAdjustModal(\''+c.id+'\')">Adjust Pts</button>' +
        '<button class="btn btn-xs '+(c.is_active?'btn-danger':'btn-success')+'" onclick="toggleCustomer(\''+c.id+'\','+c.is_active+')">'+(c.is_active?'Deactivate':'Activate')+'</button>' +
      '</div></td></tr>';
  }).join('');
}

async function toggleCustomer(id, isActive) {
  var PN = window.PinkNail;
  if (!confirm((isActive?'Deactivate':'Activate')+' this customer?')) return;
  try {
    var res = await PN.client.from('profiles').update({is_active:!isActive}).eq('id',id);
    if (res.error) throw res.error;
    PN.ui.showToast('Customer '+(isActive?'deactivated':'activated')+'.','success');
    await loadCustomers();
  } catch(err){ PN.ui.showToast('Failed: '+err.message,'error'); }
}

function openAdjustModal(customerId) {
  var c = _allCustomers.find(function(x){ return x.id===customerId; });
  if (!c) return;
  _adjustSign = '+';
  var modal   = document.getElementById('adjust-modal');
  var content = document.getElementById('adjust-modal-content');
  if (!modal||!content) return;
  content.innerHTML =
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.25rem">' +
      '<h3 style="font-size:1.05rem">Adjust Points</h3>' +
      '<button onclick="closeAdjustModal()" style="background:none;border:none;font-size:1.2rem;cursor:pointer;color:var(--text-muted)">✕</button>' +
    '</div>' +
    '<div style="background:var(--surface-3);border:1px solid var(--border);border-radius:var(--radius-md);padding:1rem;margin-bottom:1.25rem;display:flex;align-items:center;gap:.85rem">' +
      '<div style="width:40px;height:40px;border-radius:50%;background:linear-gradient(135deg,var(--pink-500),var(--rose-gold));display:flex;align-items:center;justify-content:center;font-weight:700;color:#fff;font-size:.9rem;flex-shrink:0">'+_initials(c.full_name)+'</div>' +
      '<div><div style="font-weight:600;font-size:.9rem">'+c.full_name+'</div>' +
      '<div style="font-size:.78rem;color:var(--text-muted)">Balance: <strong style="color:var(--gold-accent)">'+c.total_points.toLocaleString('en-IN')+' pts</strong></div></div>' +
    '</div>' +
    '<div style="display:flex;gap:.5rem;margin-bottom:1rem">' +
      '<div id="_adj_add" onclick="_setAdjSign(\'+\')" style="flex:1;text-align:center;padding:.55rem;border:1px solid rgba(16,185,129,.3);border-radius:var(--radius-md);cursor:pointer;color:var(--success);background:rgba(16,185,129,.1);font-size:.85rem;font-weight:500">➕ Add</div>' +
      '<div id="_adj_sub" onclick="_setAdjSign(\'-\')" style="flex:1;text-align:center;padding:.55rem;border:1px solid var(--border);border-radius:var(--radius-md);cursor:pointer;color:var(--text-muted);background:var(--surface-3);font-size:.85rem;font-weight:500">➖ Deduct</div>' +
    '</div>' +
    '<div class="form-group" style="margin-bottom:.9rem"><label style="font-size:.8rem;color:var(--text-muted);display:block;margin-bottom:.4rem">Points Amount *</label>' +
    '<input id="_adj_amount" type="number" min="1" max="99999" placeholder="e.g. 100" style="width:100%;background:var(--surface-3);border:1px solid var(--border);border-radius:var(--radius-md);color:var(--text-primary);font-family:var(--font-body);font-size:.9rem;padding:.7rem 1rem;outline:none"></div>' +
    '<div class="form-group" style="margin-bottom:1.1rem"><label style="font-size:.8rem;color:var(--text-muted);display:block;margin-bottom:.4rem">Reason *</label>' +
    '<input id="_adj_reason" type="text" placeholder="e.g. Goodwill adjustment" style="width:100%;background:var(--surface-3);border:1px solid var(--border);border-radius:var(--radius-md);color:var(--text-primary);font-family:var(--font-body);font-size:.9rem;padding:.7rem 1rem;outline:none"></div>' +
    '<div class="form-error-msg" id="_adj_err" style="display:none;margin-bottom:.75rem"></div>' +
    '<div style="display:flex;gap:.75rem">' +
      '<button class="btn btn-outline btn-full" onclick="closeAdjustModal()">Cancel</button>' +
      '<button id="_adj_btn" class="btn btn-accent btn-full" onclick="submitAdjust(\''+c.id+'\','+c.total_points+')">Apply</button>' +
    '</div>';
  modal.classList.add('open');
}

function _setAdjSign(sign) {
  _adjustSign = sign;
  var add = document.getElementById('_adj_add');
  var sub = document.getElementById('_adj_sub');
  if (!add||!sub) return;
  if (sign==='+') {
    add.style.cssText='flex:1;text-align:center;padding:.55rem;border:1px solid rgba(16,185,129,.3);border-radius:var(--radius-md);cursor:pointer;color:var(--success);background:rgba(16,185,129,.1);font-size:.85rem;font-weight:500';
    sub.style.cssText='flex:1;text-align:center;padding:.55rem;border:1px solid var(--border);border-radius:var(--radius-md);cursor:pointer;color:var(--text-muted);background:var(--surface-3);font-size:.85rem;font-weight:500';
  } else {
    sub.style.cssText='flex:1;text-align:center;padding:.55rem;border:1px solid rgba(239,68,68,.3);border-radius:var(--radius-md);cursor:pointer;color:var(--error);background:rgba(239,68,68,.1);font-size:.85rem;font-weight:500';
    add.style.cssText='flex:1;text-align:center;padding:.55rem;border:1px solid var(--border);border-radius:var(--radius-md);cursor:pointer;color:var(--text-muted);background:var(--surface-3);font-size:.85rem;font-weight:500';
  }
}

function closeAdjustModal() {
  var m = document.getElementById('adjust-modal'); if(m) m.classList.remove('open');
}

async function submitAdjust(custId, currentBalance) {
  var PN     = window.PinkNail;
  var amount = parseInt((document.getElementById('_adj_amount')||{}).value||0);
  var reason = ((document.getElementById('_adj_reason')||{}).value||'').trim();
  var errEl  = document.getElementById('_adj_err');
  var btn    = document.getElementById('_adj_btn');
  if (errEl) errEl.style.display='none';
  if (!amount||amount<1){ if(errEl){errEl.textContent='Enter a valid amount.';errEl.style.display='block';} return; }
  if (!reason)          { if(errEl){errEl.textContent='Please provide a reason.';errEl.style.display='block';} return; }
  var delta   = _adjustSign==='+' ? amount : -amount;
  var newBal  = Math.max(0, currentBalance + delta);
  var newTier = newBal>=5000?'platinum':newBal>=1000?'gold':'silver';
  if (btn){btn.disabled=true;btn.innerHTML='<span class="btn-spinner"></span>';}
  try {
    var r1 = await PN.client.from('profiles').update({total_points:newBal,tier:newTier}).eq('id',custId);
    if (r1.error) throw r1.error;
    var r2 = await PN.client.from('point_transactions').insert({
      customer_id:custId, transaction_type:'adjusted', points:delta,
      balance_after:newBal, description:'Admin: '+reason, created_by:_adminProfile.id
    });
    if (r2.error) throw r2.error;
    PN.ui.showToast('Points '+(delta>0?'added':'deducted')+' successfully.','success');
    closeAdjustModal(); await loadCustomers();
  } catch(err){
    console.error('[Admin] submitAdjust:', err);
    if(errEl){errEl.textContent='Failed: '+err.message;errEl.style.display='block';}
    if(btn){btn.disabled=false;btn.innerHTML='Apply';}
  }
}

// ════════════════════════════════════════════════════════════════
// REWARDS
// ════════════════════════════════════════════════════════════════
var _allRewards = [];

async function loadRewards() {
  var PN    = window.PinkNail;
  var tbody = document.getElementById('rewards-catalog-tbody');
  if (!tbody) return;
  tbody.innerHTML='<tr><td colspan="8" class="loading-state"><span class="spinner"></span></td></tr>';
  try {
    var res = await PN.client.from('rewards').select('*').order('points_required');
    if (res.error) throw res.error;
    _allRewards = res.data || [];
    var s=function(id,v){var e=document.getElementById(id);if(e)e.textContent=v;};
    s('rstat-total',    _allRewards.length);
    s('rstat-active',   _allRewards.filter(function(r){return r.is_active;}).length);
    s('rstat-redeemed', _allRewards.reduce(function(a,r){return a+(r.redeemed_count||0);},0));
    _renderRewards(_allRewards);
  } catch(err){ console.error('[Admin] loadRewards:',err); }
}

function _renderRewards(list) {
  var PN    = window.PinkNail;
  var tbody = document.getElementById('rewards-catalog-tbody');
  var cnt   = document.getElementById('catalog-count');
  if (!tbody) return;
  if (cnt) cnt.textContent = list.length + ' reward'+(list.length!==1?'s':'');
  if (!list.length){ tbody.innerHTML='<tr><td colspan="8"><div class="empty-state">No rewards.</div></td></tr>'; return; }
  var TL={'silver':'🥈 Silver','gold':'🥇 Gold','platinum':'💎 Platinum'};
  var TY={'discount':'🏷️','freebie':'🎁','upgrade':'⬆️'};
  tbody.innerHTML = list.map(function(r){
    return '<tr>' +
      '<td><div style="display:flex;align-items:center;gap:.6rem"><span>'+(TY[r.reward_type]||'🎁')+'</span>' +
        '<div><div style="font-weight:600">'+ r.name +'</div>' +
        '<div style="font-size:.73rem;color:var(--text-muted)">'+(r.description||'')+'</div></div></div></td>' +
      '<td><span class="reward-type-pill '+ r.reward_type +'">'+(TY[r.reward_type]||'')+' '+r.reward_type+'</span></td>' +
      '<td style="font-weight:600;color:var(--gold-accent)">'+r.points_required.toLocaleString('en-IN')+' pts</td>' +
      '<td style="color:var(--success)">'+(r.discount_amount>0?PN.ui.formatCurrency(r.discount_amount)+' off':r.reward_type==='freebie'?'Free':'—')+'</td>' +
      '<td>'+(TL[r.min_tier]||r.min_tier)+'</td>' +
      '<td style="text-align:center">'+(r.redeemed_count||0)+(r.stock_limit?'<span style="color:var(--text-muted);font-size:.72rem"> / '+r.stock_limit+'</span>':'')+'</td>' +
      '<td><span style="font-size:.82rem;color:'+(r.is_active?'var(--success)':'var(--text-muted)')+'">●</span> '+(r.is_active?'Active':'Inactive')+'</td>' +
      '<td><div class="action-btns">' +
        '<button class="btn btn-xs '+(r.is_active?'btn-danger':'btn-success')+'" onclick="toggleReward(\''+r.id+'\','+r.is_active+')">'+(r.is_active?'Disable':'Enable')+'</button>' +
      '</div></td></tr>';
  }).join('');
}

async function toggleReward(id, isActive) {
  var PN = window.PinkNail;
  if (!confirm((isActive?'Disable':'Enable')+' this reward?')) return;
  try {
    var res = await PN.client.from('rewards').update({is_active:!isActive}).eq('id',id);
    if (res.error) throw res.error;
    PN.ui.showToast('Reward '+(isActive?'disabled':'enabled')+'.','success');
    await loadRewards();
  } catch(err){ PN.ui.showToast('Failed: '+err.message,'error'); }
}

// ════════════════════════════════════════════════════════════════
// REDEMPTIONS
// ════════════════════════════════════════════════════════════════
var _allRedemptions = [];

async function loadRedemptions() {
  var PN    = window.PinkNail;
  var tbody = document.getElementById('redemptions-tbody');
  if (!tbody) return;
  tbody.innerHTML='<tr><td colspan="7" class="loading-state"><span class="spinner"></span></td></tr>';
  try {
    var res = await PN.client.from('reward_redemptions')
      .select('*, customer:profiles!reward_redemptions_customer_id_fkey(full_name,email,total_points,tier), reward:rewards(name,reward_type)')
      .order('created_at',{ascending:false});
    if (res.error) throw res.error;
    _allRedemptions = res.data || [];
    var pending = _allRedemptions.filter(function(r){return r.status==='pending';}).length;
    var badge   = document.getElementById('pending-count-badge');
    if (badge) { badge.textContent=pending; badge.style.display=pending>0?'inline-block':'none'; }
    var ps = document.getElementById('rstat-pending'); if(ps) ps.textContent=pending;
    var alert = document.getElementById('pending-alert');
    if (alert) { alert.style.display=pending>0?'block':'none'; }
    var atxt = document.getElementById('pending-alert-text');
    if (atxt) atxt.textContent=pending+' redemption request'+(pending!==1?'s':'')+' awaiting approval';
    _renderRedemptions(_allRedemptions);
  } catch(err){ console.error('[Admin] loadRedemptions:',err); }
}

function _renderRedemptions(list) {
  var PN    = window.PinkNail;
  var tbody = document.getElementById('redemptions-tbody');
  var cnt   = document.getElementById('redemption-count');
  if (!tbody) return;
  if (cnt) cnt.textContent=list.length+' request'+(list.length!==1?'s':'');
  if (!list.length){ tbody.innerHTML='<tr><td colspan="7"><div class="empty-state">No requests.</div></td></tr>'; return; }
  var TY={'discount':'🏷️','freebie':'🎁','upgrade':'⬆️'};
  tbody.innerHTML = list.map(function(r){
    return '<tr>' +
      '<td><div style="display:flex;flex-direction:column;gap:.1rem"><span style="font-weight:500">'+(r.customer&&r.customer.full_name||'—')+'</span>' +
        '<span style="font-size:.73rem;color:var(--text-muted)">'+(r.customer?PN.ui.getTierBadge(r.customer.tier):'')+'</span></div></td>' +
      '<td><span>'+(TY[r.reward&&r.reward.reward_type]||'🎁')+'</span> '+(r.reward&&r.reward.name||'—')+'</td>' +
      '<td style="font-weight:600;color:var(--error)">−'+r.points_used.toLocaleString('en-IN')+' pts</td>' +
      '<td style="font-size:.82rem;color:var(--text-muted)">'+PN.ui.formatDate(r.created_at)+'</td>' +
      '<td>'+PN.ui.getStatusBadge(r.status)+'</td>' +
      '<td style="font-size:.8rem;color:var(--text-muted)">'+(r.admin_notes||'—')+'</td>' +
      '<td>'+(r.status==='pending' ?
        '<div class="action-btns"><button class="action-approve" onclick="processRedemption(\''+r.id+'\',\'approved\')">Approve</button><button class="action-reject" onclick="processRedemption(\''+r.id+'\',\'rejected\')">Reject</button></div>' :
        '<span style="color:var(--text-muted);font-size:.78rem">—</span>') +
      '</td></tr>';
  }).join('');
}

async function processRedemption(id, newStatus) {
  var PN = window.PinkNail;
  var note = '';
  if (newStatus==='rejected') {
    note = prompt('Please enter a reason for rejection (required):','');
    if (note===null) return; // cancelled
    if (!note.trim()) { PN.ui.showToast('Rejection reason is required.','error'); return; }
  }
  try {
    var upd = { status: newStatus };
    if (note.trim()) upd.admin_notes = note.trim();
    var res = await PN.client.from('reward_redemptions').update(upd).eq('id',id);
    if (res.error) throw res.error;
    PN.ui.showToast(newStatus==='approved'?'✅ Approved! Points deducted.':'Redemption rejected.','success');
    await loadRedemptions(); await loadRewards();
  } catch(err){ PN.ui.showToast('Failed: '+err.message,'error'); }
}

// ════════════════════════════════════════════════════════════════
// UTILS
// ════════════════════════════════════════════════════════════════
function _initials(name) {
  var p = (name||'?').split(' ');
  return (p.length>=2 ? p[0][0]+p[p.length-1][0] : p[0][0]).toUpperCase();
}
function _fmt12(t) {
  if (!t) return '';
  var p=t.split(':').map(Number), h=p[0], m=p[1];
  return (h>12?h-12:(h===0?12:h))+':'+String(m).padStart(2,'0')+(h>=12?' PM':' AM');
}

// Expose for inline onclick
window.filterByStatus    = filterByStatus;
window.clearDateFilter   = clearDateFilter;
window.openActionModal   = openActionModal;
window.closeActionModal  = closeActionModal;
window.executeAction     = executeAction;
window.toggleCustomer    = toggleCustomer;
window.openAdjustModal   = openAdjustModal;
window._setAdjSign       = _setAdjSign;
window.closeAdjustModal  = closeAdjustModal;
window.submitAdjust      = submitAdjust;
window.toggleReward      = toggleReward;
window.processRedemption = processRedemption;
window.loadBookings      = loadBookings;
window.loadCustomers     = loadCustomers;
window.loadRewards       = loadRewards;
window.loadRedemptions   = loadRedemptions;

console.log('[PinkNail] admin.js ready ✓');