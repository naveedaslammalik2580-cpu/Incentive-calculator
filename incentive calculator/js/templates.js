/* ============================================
   EQUITYCALC HUB — templates.js
   Scenario Templates (Step 13)
   ============================================ */
'use strict';

window.Templates = (function () {

  let _activeFilter  = 'all';
  let _pendingApplyId = null;

  /* ---- Initialize panel ---- */
  function init() {
    _bindEvents();
    _renderGrid('all');
  }

  /* ---- Render template cards ---- */
  function _renderGrid(filter) {
    const container = document.getElementById('templates-grid');
    if (!container) return;

    const templates = filter === 'all'
      ? MockData.TEMPLATES
      : MockData.TEMPLATES.filter(function (t) {
          return t.category === filter || t.tags.indexOf(filter) !== -1;
        });

    if (!templates.length) {
      container.innerHTML = `<div class="empty-state" style="grid-column:1/-1">
        <div class="empty-icon">📄</div>
        <h3>No templates found</h3>
        <p>No templates match the selected filter.</p>
      </div>`;
      return;
    }

    container.innerHTML = templates.map(function (t) {
      return _buildTemplateCard(t);
    }).join('');

    /* Bind card clicks (preview) */
    container.querySelectorAll('.template-card').forEach(function (card) {
      card.addEventListener('click', function () {
        const id = card.dataset.templateId;
        openPreviewModal(id);
      });
    });
  }

  /* ---- Build template card HTML ---- */
  function _buildTemplateCard(t) {
    const g    = t.grant;
    const proj = _calcPreview(g);
    const tagsHtml = t.tags.map(function (tag) {
      return `<span class="template-tag ${tag}">${tag.replace('-', ' ')}</span>`;
    }).join('');

    return `
<div class="template-card" data-template-id="${t.id}" style="--card-accent:${t.color}">
  <div class="template-card-icon">${t.icon}</div>
  <div class="template-card-title">${t.name}</div>
  <div class="template-card-desc">${t.desc}</div>
  <div class="template-tags">${tagsHtml}</div>
  <div class="template-preview-stats">
    <div class="template-preview-stat">
      <div class="template-preview-stat-label">Est. Net Value</div>
      <div class="template-preview-stat-value">${Utils.fmtCurrency(proj.totalNet)}</div>
    </div>
    <div class="template-preview-stat">
      <div class="template-preview-stat-label">Multiplier</div>
      <div class="template-preview-stat-value">${proj.multiplier.toFixed(1)}×</div>
    </div>
    <div class="template-preview-stat">
      <div class="template-preview-stat-label">Growth/yr</div>
      <div class="template-preview-stat-value">${g.annualGrowth}%</div>
    </div>
    <div class="template-preview-stat">
      <div class="template-preview-stat-label">Shares</div>
      <div class="template-preview-stat-value">${Utils.fmtNum(g.shares)}</div>
    </div>
  </div>
  <button class="btn btn-primary btn-block" style="margin-top:14px;" onclick="event.stopPropagation();Templates.openPreviewModal('${t.id}')">
    Preview & Apply →
  </button>
</div>`;
  }

  /* ---- Calculate a preview projection ---- */
  function _calcPreview(g) {
    const rate    = g.annualGrowth / 100;
    const taxRate = g.taxRate / 100;
    const spY     = g.shares / g.vestingYears;
    let cumPre = 0, cumNet = 0;

    for (let yr = 1; yr <= g.vestingYears; yr++) {
      const price  = g.currentPrice * Math.pow(1 + rate, yr);
      const preTax = (g.type === 'ISO' || g.type === 'NSO')
        ? spY * Math.max(0, price - (g.strikePrice || 0))
        : spY * price;
      cumPre += preTax;
      cumNet += preTax * (1 - taxRate);
    }

    const initial = g.shares * g.currentPrice;
    return { totalPreTax: cumPre, totalNet: cumNet, multiplier: initial > 0 ? cumPre / initial : 0 };
  }

  /* ---- Preview modal ---- */
  function openPreviewModal(templateId) {
    const t = MockData.TEMPLATES.find(function (tmpl) { return tmpl.id === templateId; });
    if (!t) return;
    _pendingApplyId = templateId;

    const g    = t.grant;
    const proj = _calcPreview(g);

    Utils.setText('template-modal-title', t.name);

    const body = document.getElementById('template-modal-body');
    if (body) {
      body.innerHTML = `
<div style="display:flex;gap:12px;align-items:flex-start;margin-bottom:18px">
  <div style="font-size:2.5rem">${t.icon}</div>
  <div>
    <p style="color:var(--text-secondary);font-size:.9rem;line-height:1.6;margin:0">${t.desc}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      ${t.tags.map(function (tag) { return `<span class="template-tag ${tag}">${tag.replace('-', ' ')}</span>`; }).join('')}
    </div>
  </div>
</div>

<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:18px">
  <div style="background:var(--bg);border-radius:var(--radius);padding:14px">
    <div style="font-size:.7rem;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:var(--text-muted);margin-bottom:8px">Grant Parameters</div>
    <div style="display:flex;flex-direction:column;gap:6px;font-size:.85rem">
      <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Type</span><strong>${g.type}</strong></div>
      <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Shares</span><strong>${Utils.fmtNum(g.shares)}</strong></div>
      <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Share Price</span><strong>$${Number(g.currentPrice).toFixed(2)}</strong></div>
      ${(g.type === 'ISO' || g.type === 'NSO') ? `<div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Strike Price</span><strong>$${Number(g.strikePrice || 0).toFixed(2)}</strong></div>` : ''}
      <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Vesting</span><strong>${g.vestingYears} years</strong></div>
      <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Annual Growth</span><strong>${g.annualGrowth}%</strong></div>
      <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Tax Rate</span><strong>${g.taxRate}%</strong></div>
    </div>
  </div>
  <div style="background:var(--bg);border-radius:var(--radius);padding:14px">
    <div style="font-size:.7rem;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:var(--text-muted);margin-bottom:8px">Projected Outcome</div>
    <div style="display:flex;flex-direction:column;gap:6px;font-size:.85rem">
      <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Pre-Tax Total</span><strong>${Utils.fmtCurrency(proj.totalPreTax)}</strong></div>
      <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">After-Tax Total</span><strong style="color:var(--accent-dark)">${Utils.fmtCurrency(proj.totalNet)}</strong></div>
      <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Multiplier</span><strong>${proj.multiplier.toFixed(2)}×</strong></div>
      <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Initial Value</span><strong>${Utils.fmtCurrency(g.shares * g.currentPrice)}</strong></div>
    </div>
  </div>
</div>

<div style="background:var(--primary-light);border:1px solid var(--primary);border-radius:var(--radius);padding:14px;font-size:.84rem;color:var(--primary-darker)">
  <strong>What happens when you apply this template:</strong><br>
  A new grant will be added to your portfolio using these parameters. You can edit all values after applying.
</div>`;
    }

    const overlay = document.getElementById('template-overlay');
    if (overlay) overlay.style.display = 'flex';
    document.body.style.overflow = 'hidden';
  }

  /* ---- Apply a template to the grants portfolio ---- */
  function _applyTemplate() {
    if (!_pendingApplyId) return;
    const t = MockData.TEMPLATES.find(function (tmpl) { return tmpl.id === _pendingApplyId; });
    if (!t) return;

    HistoryManager.push({ label: 'Apply template: ' + t.name, type: 'grants' });

    const newGrant = Object.assign({}, t.grant, {
      id:          Utils.generateId(),
      title:       t.name + ' (from template)',
      grantDate:   Utils.today(),
      vestingStart: Utils.today(),
      vestingCliff: 1,
      notes:       'Applied from template: ' + t.name,
    });

    Storage.addGrant(newGrant);
    _hideTemplateModal();
    Grants.renderAll();
    Overview.refresh();
    App.showToast('Template applied! Grant added to your portfolio.', 'success');
    App.switchTab('grants');
    Storage.saveDraft(Storage.captureSnapshot());
  }

  /* ---- Bind events ---- */
  function _bindEvents() {
    /* Filter tabs */
    document.getElementById('template-filters')?.querySelectorAll('.filter-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        document.querySelectorAll('.filter-tab').forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        _activeFilter = tab.dataset.filter;
        _renderGrid(_activeFilter);
      });
    });

    /* Modal buttons */
    document.getElementById('btn-template-apply')?.addEventListener('click', _applyTemplate);
    document.getElementById('btn-template-cancel')?.addEventListener('click', _hideTemplateModal);
    document.getElementById('template-close')?.addEventListener('click', _hideTemplateModal);
    document.getElementById('template-overlay')?.addEventListener('click', function (e) {
      if (e.target === e.currentTarget) _hideTemplateModal();
    });
  }

  function _hideTemplateModal() {
    const el = document.getElementById('template-overlay');
    if (el) el.style.display = 'none';
    document.body.style.overflow = '';
    _pendingApplyId = null;
  }

  /* ---- Refresh ---- */
  function refresh() {
    _renderGrid(_activeFilter);
  }

  return { init, refresh, openPreviewModal };
})();
