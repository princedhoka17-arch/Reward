// ================================================================
// booking.js  —  Multi-Service Booking System
// Pink Nail Reward System
// ================================================================

var _bUser      = null;
var _bProfile   = null;
var _bServices  = [];
var _bSelected  = [];   // ← NOW AN ARRAY for multi-select

document.addEventListener('DOMContentLoaded', async function () {
  var PN = window.PinkNail;
  if (!PN) { console.error('[Booking] window.PinkNail not found'); _showGridError('Init error — please refresh.'); return; }

  _bUser = await PN.requireAuth();
  if (!_bUser) return;

  await _loadServices();
  _initForm();
  _setMinDate();

  _bProfile = await PN.getCurrentProfile();
  if (_bProfile) {
    _renderUserInfo();
  } else {
    var infoEl = document.getElementById('user-points-display');
    if (infoEl) infoEl.innerHTML = '<span style="font-size:.8rem;color:var(--warning)">⚠ Profile not found.</span>';
  }
});

// ════════════════════════════════════════════════════════════════
// SERVICE LOADING
// ════════════════════════════════════════════════════════════════
async function _loadServices() {
  var PN   = window.PinkNail;
  var grid = document.getElementById('services-grid');
  if (!grid) return;

  grid.innerHTML = '<div class="loading-state"><span class="spinner"></span> Loading services…</div>';

  try {
    var r = await PN.client
      .from('services')
      .select('id, name, description, category, price, duration_mins, is_active')
      .eq('is_active', true)
      .order('category').order('name');

    if (r.error) { _showGridError('Could not load services: ' + r.error.message); return; }

    var services = r.data || [];
    if (!services.length) {
      grid.innerHTML = '<div class="empty-state-block"><span class="empty-icon">💅</span><p>No services available right now.</p></div>';
      return;
    }

    _bServices = services;
    _renderServiceGrid(_bServices);

    document.querySelectorAll('[data-category-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('[data-category-filter]').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        var cat = btn.getAttribute('data-category-filter');
        _renderServiceGrid(cat === 'all' ? _bServices : _bServices.filter(function (s) { return s.category === cat; }));
      });
    });
  } catch (err) {
    _showGridError('Unexpected error: ' + (err.message || err));
  }
}

function _showGridError(msg) {
  var grid = document.getElementById('services-grid');
  if (grid) grid.innerHTML = '<p class="error-state" style="padding:2rem;text-align:center">' + msg + '</p>';
}

// ── Render service grid with multi-select checkbox support
function _renderServiceGrid(list) {
  var grid = document.getElementById('services-grid');
  if (!grid) return;
  if (!list.length) { grid.innerHTML = '<p class="empty-state">No services in this category.</p>'; return; }

  var icons = { manicure:'💅', pedicure:'🦶', 'nail-art':'🎨', extension:'✨', spa:'🌿' };

  grid.innerHTML = list.map(function (s) {
    var pts       = Math.floor(parseFloat(s.price) / 100) * 10;
    var isSelected = _bSelected.some(function (x) { return x.id === s.id; });
    return (
      '<div class="service-card' + (isSelected ? ' selected' : '') + '" ' +
           'data-service-id="' + s.id + '" onclick="_toggleService(\'' + s.id + '\')">' +
        '<div class="service-card-inner">' +
          '<div class="service-checkbox' + (isSelected ? ' checked' : '') + '">' +
            '<svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24">' +
              '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/>' +
            '</svg>' +
          '</div>' +
          '<div class="service-icon">' + (icons[s.category] || '💆') + '</div>' +
          '<div class="service-info">' +
            '<h4 class="service-name">' + _esc(s.name) + '</h4>' +
            '<p class="service-desc">' + _esc(s.description || '') + '</p>' +
            '<div class="service-meta">' +
              '<span class="service-price">₹' + parseFloat(s.price).toLocaleString('en-IN') + '</span>' +
              '<span class="service-duration">⏱ ' + s.duration_mins + ' min</span>' +
            '</div>' +
            '<div class="service-points-preview">Earn <strong>' + pts + ' pts</strong></div>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }).join('');
}

// ── Toggle service in/out of selection array
function _toggleService(id) {
  var idx = _bSelected.findIndex(function (s) { return s.id === id; });
  if (idx >= 0) {
    _bSelected.splice(idx, 1); // deselect
  } else {
    var svc = _bServices.find(function (s) { return s.id === id; });
    if (svc) _bSelected.push(svc); // select
  }

  // Update card UI
  document.querySelectorAll('.service-card').forEach(function (c) {
    var isNowSelected = _bSelected.some(function (s) { return s.id === c.getAttribute('data-service-id'); });
    c.classList.toggle('selected', isNowSelected);
    var cb = c.querySelector('.service-checkbox');
    if (cb) cb.classList.toggle('checked', isNowSelected);
  });

  _updateSummary();

  // Auto-scroll to datetime step when first service selected
  if (_bSelected.length === 1) {
    var step2 = document.getElementById('step-datetime');
    if (step2) setTimeout(function () { step2.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120);
  }
}

// ════════════════════════════════════════════════════════════════
// DATE & TIME SLOTS
// ════════════════════════════════════════════════════════════════
function _setMinDate() {
  var el = document.getElementById('booking-date');
  if (!el) return;
  var tom = new Date(); tom.setDate(tom.getDate() + 1);
  el.min = tom.toISOString().split('T')[0];
  el.addEventListener('change', _generateSlots);
}

function _generateSlots() {
  var dateEl = document.getElementById('booking-date');
  var slotEl = document.getElementById('time-slots');
  if (!dateEl || !slotEl || !dateEl.value) return;

  var day = new Date(dateEl.value + 'T12:00:00').getDay();
  if (day === 0) { slotEl.innerHTML = '<p class="slot-closed">Closed on Sundays. Please pick another day.</p>'; return; }

  var slots = [];
  for (var h = 10; h < 19; h++) {
    for (var m = 0; m < 60; m += 30) {
      var hh = String(h).padStart(2,'0'), mm = String(m).padStart(2,'0');
      var ampm = h >= 12 ? 'PM' : 'AM';
      var h12  = h > 12 ? h - 12 : (h === 0 ? 12 : h);
      slots.push({ value: hh+':'+mm, label: h12+':'+mm+' '+ampm });
    }
  }
  slotEl.innerHTML = slots.map(function (sl) {
    return '<button type="button" class="time-slot" data-time="' + sl.value + '" onclick="_pickSlot(this,\'' + sl.value + '\')">' + sl.label + '</button>';
  }).join('');
  _updateSummary();
}

function _pickSlot(el, time) {
  document.querySelectorAll('.time-slot').forEach(function (s) { s.classList.remove('selected'); });
  el.classList.add('selected');
  var h = document.getElementById('booking-time-hidden');
  if (h) h.value = time;
  _updateSummary();
}

// ════════════════════════════════════════════════════════════════
// BOOKING SUMMARY  (multi-service totals)
// ════════════════════════════════════════════════════════════════
function _updateSummary() {
  var PN        = window.PinkNail;
  var summaryEl = document.getElementById('booking-summary');
  var submitBtn = document.getElementById('booking-submit-btn');
  if (!summaryEl) return;

  var dateVal = (document.getElementById('booking-date')        || {}).value || '';
  var timeVal = (document.getElementById('booking-time-hidden') || {}).value || '';

  if (!_bSelected.length) {
    summaryEl.innerHTML = '<p class="summary-placeholder">Select one or more services to see your booking summary.</p>';
    if (submitBtn) submitBtn.disabled = true;
    return;
  }

  // Calculate totals
  var totalPrice    = _bSelected.reduce(function (s, x) { return s + parseFloat(x.price); }, 0);
  var totalDuration = _bSelected.reduce(function (s, x) { return s + x.duration_mins; }, 0);
  var totalPts      = Math.floor(totalPrice / 100) * 10;

  // Service list
  var svcLines = _bSelected.map(function (s) {
    return '<div class="summary-service-row">' +
      '<span>' + _esc(s.name) + '</span>' +
      '<span>₹' + parseFloat(s.price).toLocaleString('en-IN') + '</span>' +
    '</div>';
  }).join('');

  summaryEl.innerHTML =
    '<div class="summary-section-label">Selected Services (' + _bSelected.length + ')</div>' +
    svcLines +
    '<div class="summary-divider"></div>' +
    '<div class="summary-item"><span class="summary-label">Total Duration</span>' +
      '<span class="summary-value">' + totalDuration + ' min</span></div>' +
    '<div class="summary-item"><span class="summary-label">Date</span>' +
      '<span class="summary-value">' + (dateVal ? PN.ui.formatDate(dateVal) : '—') + '</span></div>' +
    '<div class="summary-item"><span class="summary-label">Time</span>' +
      '<span class="summary-value">' + (timeVal ? _fmt12(timeVal) : '—') + '</span></div>' +
    '<div class="summary-divider"></div>' +
    '<div class="summary-item summary-total"><span class="summary-label">Total</span>' +
      '<span class="summary-value">' + PN.ui.formatCurrency(totalPrice) + '</span></div>' +
    '<div class="summary-item summary-points"><span class="summary-label">Points to Earn</span>' +
      '<span class="summary-value points-highlight">+' + totalPts + ' pts</span></div>';

  if (submitBtn) submitBtn.disabled = !(_bSelected.length && dateVal && timeVal);
}

// ════════════════════════════════════════════════════════════════
// FORM INIT & SUBMIT
// ════════════════════════════════════════════════════════════════
function _initForm() {
  var form = document.getElementById('booking-form');
  if (!form) return;
  form.addEventListener('submit', _submitBooking);
  var dateEl = document.getElementById('booking-date');
  if (dateEl) dateEl.addEventListener('change', _updateSummary);
}

async function _submitBooking(e) {
  e.preventDefault();
  var PN      = window.PinkNail;
  var dateVal = (document.getElementById('booking-date')        || {}).value || '';
  var timeVal = (document.getElementById('booking-time-hidden') || {}).value || '';
  var notes   = ((document.getElementById('booking-notes')      || {}).value || '').trim();
  var btn     = document.getElementById('booking-submit-btn');

  if (!_bSelected.length)     { PN.ui.showToast('Please select at least one service.', 'error'); return; }
  if (!dateVal)                { PN.ui.showToast('Please select a date.', 'error');                return; }
  if (!timeVal)                { PN.ui.showToast('Please select a time slot.', 'error');           return; }
  if (!_bProfile)              { PN.ui.showToast('Profile missing — please sign out and back in.', 'error'); return; }

  var totalAmount = _bSelected.reduce(function (s, x) { return s + parseFloat(x.price); }, 0);

  // Use first service as primary service_id for backward compat
  var primaryServiceId = _bSelected[0].id;

  _setBtnLoading(btn, true);

  try {
    // 1. Insert the booking row
    var bookingRes = await PN.client
      .from('bookings')
      .insert({
        customer_id:  _bUser.id,
        service_id:   primaryServiceId,
        booking_date: dateVal,
        booking_time: timeVal,
        total_amount: totalAmount,
        notes:        notes || null,
        status:       'pending'
      })
      .select('id')
      .single();

    if (bookingRes.error) throw bookingRes.error;
    var bookingId = bookingRes.data.id;

    // 2. Insert all services into booking_services join table
    var joinRows = _bSelected.map(function (s) {
      return { booking_id: bookingId, service_id: s.id, price: parseFloat(s.price) };
    });
    var joinRes = await PN.client.from('booking_services').insert(joinRows);
    if (joinRes.error) console.warn('[Booking] booking_services insert warn:', joinRes.error.message);

    PN.ui.showToast('Booking confirmed! 🎉 We\'ll see you soon.', 'success');
    setTimeout(function () {
      window.location.href = PN.rootPath('thankyou.html') + '?booking=' + bookingId;
    }, 900);

  } catch (err) {
    console.error('[Booking] Submit error:', err);
    PN.ui.showToast('Booking failed: ' + (err.message || 'Please try again.'), 'error');
    _setBtnLoading(btn, false);
  }
}

function _setBtnLoading(btn, isLoading) {
  if (!btn) return;
  btn.disabled  = isLoading;
  btn.innerHTML = isLoading
    ? '<span style="display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,.3);' +
      'border-top-color:#fff;border-radius:50%;animation:_bkSpin .6s linear infinite;' +
      'vertical-align:middle;margin-right:8px"></span>Booking…'
    : 'Confirm Booking';
  if (isLoading && !document.getElementById('_bk_spin')) {
    var sp = document.createElement('style'); sp.id = '_bk_spin';
    sp.textContent = '@keyframes _bkSpin{to{transform:rotate(360deg)}}';
    document.head.appendChild(sp);
  }
}

// ════════════════════════════════════════════════════════════════
// USER INFO
// ════════════════════════════════════════════════════════════════
function _renderUserInfo() {
  var PN = window.PinkNail;
  var el = document.getElementById('user-points-display');
  if (!el || !_bProfile) return;
  el.innerHTML = PN.ui.getTierBadge(_bProfile.tier) +
    '<span class="points-chip">💎 ' + _bProfile.total_points.toLocaleString('en-IN') + ' pts</span>';
}

// ════════════════════════════════════════════════════════════════
// UTILS
// ════════════════════════════════════════════════════════════════
function _fmt12(t) {
  var p=t.split(':').map(Number), h=p[0], m=p[1];
  return (h>12?h-12:(h===0?12:h))+':'+String(m).padStart(2,'0')+(h>=12?' PM':' AM');
}
function _esc(s) {
  return (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

window._toggleService = _toggleService;
window._pickSlot      = _pickSlot;
console.log('[PinkNail] booking.js (multi-service) ready ✓');