/* ============================================
   EQUITYCALC HUB — overview.js
   Portfolio Overview Panel (dashboard home)
   ============================================ */
'use strict';

window.Overview = (function () {

  let _activeRange = '4y';
  let _initialized = false;

  function init() {
    _bindEvents();
    _refresh();
    _initialized = true;
  }

  function refresh() {
    if (!_initialized) { init(); return; }
    _refresh();
  }

  function _refresh() {
    const grants  = Storage.getGrants();
    const summary = Utils.calcPortfolioSummary(grants);

    /* ---- Stat cards ---- */
    Utils.setText('stat-total-value',   Utils.fmtCurrency(summary.totalValue));
    Utils.setText('stat-vested-value',  Utils.fmtCurrency(summary.vestedValue));
    Utils.setText('stat-unvested-value',Utils.fmtCurrency(summary.unvestedValue));
    Utils.setText('stat-grant-count',   summary.grantCount);

    /* ---- Charts ---- */
    if (grants.length) {
      const years = { '1y': 1, '2y': 2, '4y': 4 }[_activeRange] || 4;
      Charts.renderPortfolioGrowth('portfolio-growth-chart', grants, years);
      Charts.renderGrantDistribution('grant-distribution-chart', grants);
    } else {
      Charts.destroy('portfolio-growth-chart');
      Charts.destroy('grant-distribution-chart');
    }

    /* ---- Recent grants list ---- */
    _renderRecentGrants(grants);
  }

  function _renderRecentGrants(grants) {
    const container = document.getElementById('recent-grants-list');
    if (!container) return;

    if (!grants.length) {
      container.innerHTML = `<div style="text-align:center;padding:24px;color:var(--text-muted);font-size:.88rem">
        No grants yet. <a href="#" class="link-btn" data-tab="grants">Add your first grant →</a>
      </div>`;
      return;
    }

    const recent = grants.slice(0, 5);
    container.innerHTML = recent.map(function (g) {
      const val  = Utils.calcGrantValue(g);
      const pct  = Utils.vestingProgressPct(g);
      const icon = g.type === 'ISO' ? '📈' : g.type === 'NSO' ? '🔑' : '📋';

      return `
<div class="recent-grant-item">
  <div class="recent-grant-icon">${icon}</div>
  <div class="recent-grant-info">
    <div class="recent-grant-name">${g.title}</div>
    <div class="recent-grant-sub">${g.type} · ${pct.toFixed(0)}% vested · ${g.vestingYears}yr</div>
  </div>
  <div class="recent-grant-value">${Utils.fmtCurrency(val)}</div>
</div>`;
    }).join('');

    /* Bind "View all" and tab navigation links */
    container.querySelectorAll('[data-tab]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        App.switchTab(link.dataset.tab);
      });
    });
  }

  function _bindEvents() {
    /* Time range chips */
    document.querySelectorAll('.chart-controls .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        document.querySelectorAll('.chart-controls .chip').forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
        _activeRange = chip.dataset.range;
        _refresh();
      });
    });

    /* "View all" link in overview */
    document.querySelectorAll('[data-tab]').forEach(function (link) {
      if (link.classList.contains('link-btn')) {
        link.addEventListener('click', function (e) {
          e.preventDefault();
          App.switchTab(link.dataset.tab);
        });
      }
    });
  }

  return { init, refresh };
})();
