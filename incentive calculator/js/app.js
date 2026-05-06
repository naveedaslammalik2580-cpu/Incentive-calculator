/* ============================================
   EQUITYCALC HUB — app.js
   Main Dashboard Orchestrator.

   Boot order:
   1. Auth.init() — restores session, fetches cloud data into
      Storage in-memory state (no localStorage).
   2. App.init() — seeds demo data if needed, then renders.
   ============================================ */
'use strict';

window.App = (function () {

  let _activeTab  = 'overview';
  let _toastTimer = null;
  let _loadingEl  = null;

  /* Tab → module accessor map */
  const _modules = {
    overview:     () => Overview,
    grants:       () => Grants,
    compensation: () => Compensation,
    scenarios:    () => Scenarios,
    saved:        () => SavedCalcs,
    templates:    () => Templates,
    history:      () => HistoryManager,
    export:       () => ExportService,
  };

  /* ============================================
     INIT  (called after Auth.init() resolves)
     ============================================ */

  function init() {
    /* Seed demo data only if no real data was loaded from DB
       (authenticated users already have Storage populated via hydrate) */
    if (!Auth || !Auth.isAuthenticated()) {
      MockData.seed();
    } else if (Storage.getGrants().length === 0) {
      /* Authenticated but no grants yet — show empty state, don't seed */
    }

    HistoryManager.init();
    ExportService.init();
    PdfService.init();

    _initNav();
    Overview.init();
    Grants.init();
    _initAutoSave();
    _initSidebarMobile();
    _handleShareLink();

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        SavedCalcs.openSaveModal();
      }
    });
  }

  /* ============================================
     TAB NAVIGATION
     ============================================ */

  function switchTab(tabName) {
    if (tabName === _activeTab) return;

    document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));

    const sidebarItem = document.querySelector('[data-tab="' + tabName + '"]');
    if (sidebarItem) sidebarItem.classList.add('active');

    const panel = document.getElementById('panel-' + tabName);
    if (panel) panel.classList.add('active');

    const titles = {
      overview:     'Portfolio Overview',
      grants:       'Equity Grants',
      compensation: 'Total Compensation',
      scenarios:    'Scenario Comparison',
      saved:        'Saved Calculations',
      templates:    'Templates',
      history:      'Version History',
      export:       'Export & Reports',
    };
    Utils.setText('page-title', titles[tabName] || tabName);
    _activeTab = tabName;

    const modFn = _modules[tabName];
    if (modFn) {
      const mod = modFn();
      if (mod && typeof mod.refresh === 'function') mod.refresh();
      else if (mod && typeof mod.init === 'function') mod.init();
    }

    _closeMobileSidebar();
  }

  function _initNav() {
    document.querySelectorAll('.sidebar-item[data-tab]').forEach(function (item) {
      item.addEventListener('click', function (e) {
        e.preventDefault();
        switchTab(item.dataset.tab);
      });
    });
  }

  /* ============================================
     SIDEBAR  (mobile)
     ============================================ */

  function _initSidebarMobile() {
    const menuToggle   = document.getElementById('menu-toggle');
    const sidebar      = document.getElementById('sidebar');
    const sidebarClose = document.getElementById('sidebar-close');
    const overlay      = document.getElementById('sidebar-overlay');

    function openSidebar() {
      if (sidebar)  sidebar.classList.add('open');
      if (overlay)  overlay.classList.add('visible');
      document.body.style.overflow = 'hidden';
    }

    function closeSidebar() {
      if (sidebar)  sidebar.classList.remove('open');
      if (overlay)  overlay.classList.remove('visible');
      document.body.style.overflow = '';
    }

    if (menuToggle)   menuToggle.addEventListener('click', openSidebar);
    if (sidebarClose) sidebarClose.addEventListener('click', closeSidebar);
    if (overlay)      overlay.addEventListener('click', closeSidebar);

    window._closeMobileSidebar = closeSidebar;
  }

  function _closeMobileSidebar() {
    if (typeof window._closeMobileSidebar === 'function') window._closeMobileSidebar();
  }

  /* ============================================
     AUTO-SAVE  (every 30 s — snapshot to in-memory draft)
     ============================================ */

  function _initAutoSave() {
    setInterval(function () {
      SavedCalcs.triggerAutoSave();
    }, 30000);
  }

  /* ============================================
     TOAST NOTIFICATIONS
     ============================================ */

  function showToast(message, type) {
    type = type || 'success';
    const toast = document.getElementById('toast');
    const icon  = document.getElementById('toast-icon');
    const msg   = document.getElementById('toast-msg');
    if (!toast) return;

    const icons = { success: '✓', error: '✕', warning: '⚠' };
    if (icon) icon.textContent = icons[type] || '✓';
    if (msg)  msg.textContent  = message;

    toast.className = 'toast ' + type;
    toast.style.display = 'flex';
    toast.style.animation = 'none';
    void toast.offsetWidth;
    toast.style.animation = 'toastIn 0.25s ease';

    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(function () {
      toast.style.animation = 'toastOut 0.25s ease forwards';
      setTimeout(function () { toast.style.display = 'none'; }, 250);
    }, 3000);
  }

  /* ============================================
     LOADING OVERLAY
     ============================================ */

  function showLoading(text) {
    if (_loadingEl) return;
    _loadingEl = document.createElement('div');
    _loadingEl.className = 'loading-overlay';
    const spinner  = document.createElement('div');
    spinner.className = 'spinner';
    const label = document.createElement('div');
    label.className = 'loading-text';
    label.textContent = text || 'Loading…';
    _loadingEl.appendChild(spinner);
    _loadingEl.appendChild(label);
    document.body.appendChild(_loadingEl);
  }

  function hideLoading() {
    if (_loadingEl) {
      document.body.removeChild(_loadingEl);
      _loadingEl = null;
    }
  }

  /* ============================================
     SHARE LINK HANDLER
     ============================================ */

  function _handleShareLink() {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('share');
    if (!shared) return;

    try {
      const data = JSON.parse(atob(shared));
      const rawList = Array.isArray(data.g) ? data.g : [];

      const grants = [];
      rawList.forEach(function (g, i) {
        /* Reject any grant that fails structural/range validation */
        if (typeof ECSecurity !== 'undefined' && !ECSecurity.Validate.sharedGrant(g)) {
          if (typeof ECSecurity !== 'undefined') {
            ECSecurity.logSecurityEvent('share_link_invalid_grant', { index: i });
          }
          return;
        }
        const VALID_TYPES = ['RSU', 'ISO', 'NSO', 'ESOP', 'SAR'];
        const safeType = VALID_TYPES.includes(String(g.t || '').toUpperCase())
          ? String(g.t).toUpperCase() : 'RSU';
        grants.push({
          id:           Utils.generateId(),
          title:        'Shared Grant ' + (i + 1),
          type:         safeType,
          shares:       Number(g.s),
          currentPrice: Number(g.p),
          strikePrice:  g.k != null ? Number(g.k) : null,
          vestingYears: Number(g.y),
          vestingCliff: 1,
          annualGrowth: g.r != null ? Number(g.r) : 10,
          taxRate:      g.x != null ? Number(g.x) : 30,
          grantDate:    Utils.today(),
          vestingStart: Utils.today(),
          notes:        'Loaded from shared link',
        });
      });

      if (grants.length) {
        Storage.saveGrants(grants);
        if (data.c) Storage.saveCompensation(data.c);
        showToast('Shared portfolio loaded!', 'success');
        window.history.replaceState({}, '', window.location.pathname);
      } else if (rawList.length) {
        showToast('Share link contained invalid data', 'error');
      }
    } catch (_) {
      showToast('Invalid share link', 'error');
    }
  }

  /* ============================================
     PUBLIC API
     ============================================ */

  return { init, switchTab, showToast, showLoading, hideLoading };

})();

/* ============================================
   BOOTSTRAP
   Auth.init() fetches cloud data into Storage
   in-memory state BEFORE App.init() renders.
   ============================================ */
document.addEventListener('DOMContentLoaded', async function () {
  try {
    if (typeof Auth !== 'undefined') await Auth.init();
  } catch (err) {
    console.error('[App] Auth.init() failed:', err);
  }
  try {
    App.init();
  } catch (err) {
    console.error('[App] App.init() failed:', err);
  }
});
