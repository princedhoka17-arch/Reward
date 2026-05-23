// ============================================================
// script.js — Global UI Interactions
// Pink Nail Reward System
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  initNavbar();
  initSidebarToggle();
  initNavActiveState();
  updateNavAuthState();
});

// ─── NAVBAR MOBILE TOGGLE ─────────────────────────────────────
function initNavbar() {
  const toggle  = document.getElementById('nav-toggle');
  const navLinks = document.querySelector('.nav-links');
  if (!toggle || !navLinks) return;

  toggle.addEventListener('click', () => {
    const isOpen = navLinks.classList.toggle('open');
    toggle.setAttribute('aria-expanded', isOpen);
    // Animate hamburger → X
    const spans = toggle.querySelectorAll('span');
    if (isOpen) {
      spans[0].style.transform = 'rotate(45deg) translate(5px, 5px)';
      spans[1].style.opacity   = '0';
      spans[2].style.transform = 'rotate(-45deg) translate(5px, -5px)';
    } else {
      spans[0].style.transform = '';
      spans[1].style.opacity   = '';
      spans[2].style.transform = '';
    }
  });

  // Close on outside click
  document.addEventListener('click', e => {
    if (!toggle.contains(e.target) && !navLinks.contains(e.target)) {
      navLinks.classList.remove('open');
      const spans = toggle.querySelectorAll('span');
      spans[0].style.transform = '';
      spans[1].style.opacity   = '';
      spans[2].style.transform = '';
    }
  });

  // Sticky navbar shadow on scroll
  const navbar = document.querySelector('.navbar');
  if (navbar) {
    window.addEventListener('scroll', () => {
      navbar.style.boxShadow = window.scrollY > 10
        ? '0 4px 30px rgba(0,0,0,0.4)'
        : 'none';
    }, { passive: true });
  }
}

// ─── DASHBOARD SIDEBAR TOGGLE ─────────────────────────────────
function initSidebarToggle() {
  const toggleBtn = document.getElementById('sidebar-toggle');
  const sidebar   = document.getElementById('dash-sidebar');
  if (!toggleBtn || !sidebar) return;

  // Create overlay element
  let overlay = document.getElementById('sidebar-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'sidebar-overlay';
    overlay.className = 'sidebar-overlay';
    document.body.appendChild(overlay);
  }

  const open  = () => { document.body.classList.add('sidebar-open');    overlay.classList.add('open');    };
  const close = () => { document.body.classList.remove('sidebar-open'); overlay.classList.remove('open'); };

  toggleBtn.addEventListener('click', () => {
    document.body.classList.contains('sidebar-open') ? close() : open();
  });

  overlay.addEventListener('click', close);

  // Close on nav link click (mobile)
  sidebar.querySelectorAll('.dash-nav-link').forEach(link => {
    link.addEventListener('click', () => {
      if (window.innerWidth < 900) close();
    });
  });

  // Update sidebar user avatar initials
  updateSidebarAvatar();
}

// ─── SIDEBAR AVATAR INITIALS ──────────────────────────────────
async function updateSidebarAvatar() {
  const avatarEl = document.getElementById('nav-avatar-initials');
  if (!avatarEl || !window.PinkNail) return;

  try {
    const profile = await window.PinkNail.getCurrentProfile();
    if (!profile) return;

    // Initials from full name
    const parts    = profile.full_name.trim().split(' ');
    const initials = parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : parts[0][0].toUpperCase();

    avatarEl.textContent = initials;

    // Also update sidebar tier
    const tierEl = document.getElementById('nav-user-tier');
    if (tierEl) {
      tierEl.innerHTML = window.ui.getTierBadge(profile.tier);
    }

    // Update name
    const nameEl = document.getElementById('nav-user-name');
    if (nameEl) nameEl.textContent = profile.full_name;

  } catch (err) {
    console.error('[Script] updateSidebarAvatar error:', err);
  }
}

// ─── ACTIVE NAV LINK ──────────────────────────────────────────
function initNavActiveState() {
  const currentPath = window.location.pathname.split('/').pop() || 'index.html';

  // Top navbar
  document.querySelectorAll('.nav-links a').forEach(link => {
    const href = link.getAttribute('href');
    if (href && href.includes(currentPath) && currentPath !== '') {
      link.classList.add('active');
    }
  });

  // Dashboard sidebar
  document.querySelectorAll('.dash-nav-link').forEach(link => {
    const href = link.getAttribute('href');
    if (href && href.includes(currentPath)) {
      link.classList.add('active');
    }
  });
}

// ─── NAVBAR AUTH STATE ────────────────────────────────────────
async function updateNavAuthState() {
  if (!window.PinkNail) return;

  const authOnlyEls  = document.querySelectorAll('[data-auth="required"]');
  const guestOnlyEls = document.querySelectorAll('[data-auth="guest"]');

  try {
    const user = await window.PinkNail.getCurrentUser();

    if (user) {
      authOnlyEls.forEach(el => el.style.display = '');
      guestOnlyEls.forEach(el => el.style.display = 'none');
    } else {
      authOnlyEls.forEach(el => el.style.display = 'none');
      guestOnlyEls.forEach(el => el.style.display = '');
    }
  } catch (err) {
    // Fail silently for public pages
  }
}

// ─── SMOOTH SCROLL ────────────────────────────────────────────
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', e => {
    const target = document.querySelector(anchor.getAttribute('href'));
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});

// ─── INTERSECTION OBSERVER (fade-up on scroll) ────────────────
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('fade-up');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('.stat-card, .service-card, .reward-card, .booking-step')
    .forEach(el => observer.observe(el));
}

console.log('[PinkNail] script.js loaded ✓');