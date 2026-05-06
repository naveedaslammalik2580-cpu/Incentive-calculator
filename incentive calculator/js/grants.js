/* ============================================
   EQUITYCALC HUB — grants.js
   Grants management: CRUD, rendering, calculations
   ============================================ */
'use strict';

window.Grants = (function () {

  let _editingId = null;      /* grant ID being edited, null = new */
  let _pendingDeleteId = null; /* grant ID pending delete confirmation */

  /* ---- Public: Initialize grants panel ---- */
  function init() {
    _bindModalEvents();
    renderAll();
  }

  /* ---- Render everything in the grants panel ---- */
  function renderAll() {
    const grants = Storage.getGrants();
    _renderPortfolioSummary(grants);
    _renderGrantsList(grants);
    _updateSidebarBadge(grants.length);
  }

  /* ---- Portfolio Summary Cards ---- */
  function _renderPortfolioSummary(grants) {
    const s = Utils.calcPortfolioSummary(grants);
    Utils.setText('ps-total',   Utils.fmtCurrency(s.totalValue));
    Utils.setText('ps-vested',  Utils.fmtCurrency(s.vestedValue));
    Utils.setText('ps-unvested',Utils.fmtCurrency(s.unvestedValue));
    Utils.setText('ps-shares',  Utils.fmtNum(s.totalShares));
  }

  /* ---- Render Grants List ---- */
  function _renderGrantsList(grants) {
    const container = document.getElementById('grants-list');
    const emptyEl   = document.getElementById('grants-empty');
    if (!container) return;

    if (!grants.length) {
      container.innerHTML = '';
      Utils.show(emptyEl);
      return;
    }
    Utils.hide(emptyEl);

    container.innerHTML = grants.map(function (g) {
      return _buildGrantCard(g);
    }).join('');

    /* Attach event listeners to newly rendered cards */
    container.querySelectorAll('.grant-card-header').forEach(function (header) {
      header.addEventListener('click', function () {
        const card = header.closest('.grant-card');
        _toggleGrantCard(card);
      });
    });

    container.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        const action  = btn.dataset.action;
        const grantId = btn.dataset.id;
        if (action === 'edit')      openEditModal(grantId);
        if (action === 'delete')    openDeleteConfirm(grantId);
        if (action === 'duplicate') duplicateGrant(grantId);
      });
    });
  }

  /* ---- Build a single grant card HTML ---- */
  function _buildGrantCard(g) {
    const e = (typeof ECSecurity !== 'undefined') ? ECSecurity.esc : function (v) { return String(v == null ? '' : v); };

    const totalVal  = Utils.calcGrantValue(g);
    const vestedVal = Utils.calcVestedValue(g);
    const pct       = Utils.vestingProgressPct(g);
    const proj      = Utils.runGrantProjection(g);

    /* Whitelist the type so it can be used safely as a CSS class */
    const VALID_TYPES = ['RSU', 'ISO', 'NSO', 'ESOP', 'SAR'];
    const safeType  = VALID_TYPES.includes(String(g.type).toUpperCase()) ? String(g.type).toUpperCase() : 'RSU';
    const safeId    = e(g.id);
    const cliffText = Number(g.vestingCliff || 1).toFixed(0) + '-yr cliff';
    const grantMeta = `${e(Utils.fmtDate(g.grantDate))} · ${Number(g.vestingYears)}yr vesting · ${e(cliffText)} · ${Number(g.annualGrowth)}% growth`;

    const rowsHtml = proj.rows.map(function (r) {
      return `<tr>
        <td><strong>Year ${Number(r.year)}</strong></td>
        <td>${Utils.fmtNum(r.sharesVesting, 2)}</td>
        <td>$${Number(r.projectedPrice).toFixed(2)}</td>
        <td>${Utils.fmtCurrency(r.preTaxValue)}</td>
        <td class="td-neg">${Utils.fmtCurrency(r.taxAmount)}</td>
        <td class="td-pos">${Utils.fmtCurrency(r.netValue)}</td>
      </tr>`;
    }).join('');

    const notesHtml = g.notes ? `<p class="text-muted text-sm" style="margin-top:10px">${e(g.notes)}</p>` : '';

    return `
<div class="grant-card" id="gc-${safeId}" data-grant-id="${safeId}">
  <div class="grant-card-header">
    <span class="grant-type-badge ${safeType}">${safeType}</span>
    <div class="grant-card-info">
      <div class="grant-card-title">${e(g.title)}</div>
      <div class="grant-card-meta">${grantMeta}</div>
    </div>
    <div class="grant-card-values">
      <div class="grant-val-group">
        <div class="grant-val-label">Total Value</div>
        <div class="grant-val-amount">${Utils.fmtCurrency(totalVal)}</div>
      </div>
      <div class="grant-val-group">
        <div class="grant-val-label">Vested Value</div>
        <div class="grant-val-amount positive">${Utils.fmtCurrency(vestedVal)}</div>
      </div>
    </div>
    <span class="grant-expand-icon">▾</span>
  </div>

  <div class="grant-vesting-progress">
    <div class="vesting-bar-wrap">
      <div class="vesting-bar-track">
        <div class="vesting-bar-fill" style="width:${pct.toFixed(1)}%"></div>
      </div>
      <span class="vesting-pct">${pct.toFixed(0)}% vested</span>
    </div>
  </div>

  <div class="grant-card-body" id="gcb-${safeId}">
    <div class="grant-card-body-inner">
      <div class="grant-details-grid">
        <div class="grant-detail-item">
          <div class="grant-detail-label">Total Shares</div>
          <div class="grant-detail-value">${Utils.fmtNum(g.shares)}</div>
        </div>
        <div class="grant-detail-item">
          <div class="grant-detail-label">Current Price</div>
          <div class="grant-detail-value">$${Number(g.currentPrice).toFixed(2)}</div>
        </div>
        ${(safeType === 'ISO' || safeType === 'NSO') ? `
        <div class="grant-detail-item">
          <div class="grant-detail-label">Strike Price</div>
          <div class="grant-detail-value">$${Number(g.strikePrice || 0).toFixed(2)}</div>
        </div>` : ''}
        <div class="grant-detail-item">
          <div class="grant-detail-label">Tax Rate</div>
          <div class="grant-detail-value">${Number(g.taxRate)}%</div>
        </div>
        <div class="grant-detail-item">
          <div class="grant-detail-label">Vested Shares</div>
          <div class="grant-detail-value">${Utils.fmtNum(Utils.calcVestedShares(g))}</div>
        </div>
        <div class="grant-detail-item">
          <div class="grant-detail-label">Pre-Tax Total</div>
          <div class="grant-detail-value">${Utils.fmtCurrency(proj.totals.totalPreTax)}</div>
        </div>
        <div class="grant-detail-item">
          <div class="grant-detail-label">After-Tax Total</div>
          <div class="grant-detail-value text-positive">${Utils.fmtCurrency(proj.totals.totalNet)}</div>
        </div>
        <div class="grant-detail-item">
          <div class="grant-detail-label">Growth Multiplier</div>
          <div class="grant-detail-value">${proj.totals.multiplier.toFixed(2)}×</div>
        </div>
      </div>

      ${notesHtml}

      <div style="overflow-x:auto; margin-top:14px;">
        <table class="grant-mini-table">
          <thead>
            <tr>
              <th>Year</th>
              <th>Shares</th>
              <th>Est. Price</th>
              <th>Pre-Tax</th>
              <th>Tax</th>
              <th>Net</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
  </div>

  <div class="grant-card-actions">
    <button class="btn btn-sm btn-outline" data-action="edit" data-id="${safeId}">✏️ Edit</button>
    <button class="btn btn-sm btn-ghost" data-action="duplicate" data-id="${safeId}">📋 Duplicate</button>
    <button class="btn btn-sm btn-ghost" data-action="delete" data-id="${safeId}" style="color:var(--danger)">🗑 Delete</button>
  </div>
</div>`;
  }

  /* ---- Toggle expand / collapse ---- */
  function _toggleGrantCard(card) {
    const id   = card.dataset.grantId;
    const body = document.getElementById('gcb-' + id);
    if (!body) return;

    const isOpen = card.classList.contains('expanded');
    if (isOpen) {
      card.classList.remove('expanded');
      body.classList.remove('open');
    } else {
      card.classList.add('expanded');
      body.classList.add('open');
    }
  }

  /* ---- Sidebar badge ---- */
  function _updateSidebarBadge(count) {
    const badge = document.getElementById('grants-count');
    if (!badge) return;
    badge.textContent = count;
    badge.classList.toggle('visible', count > 0);
  }

  /* ============================================
     GRANT MODAL (Add / Edit)
     ============================================ */

  function openAddModal() {
    _editingId = null;
    _resetModalForm();
    /* Set today as default grant date */
    const today = Utils.today();
    _setField('g-grant-date',    today);
    _setField('g-vesting-start', today);
    _setField('g-vesting-years', 4);
    _setField('g-cliff',         1);
    _setField('g-growth',        10);
    _setField('g-tax-rate',      30);
    Utils.setText('modal-grant-title', 'Add New Grant');
    _showModal('modal-overlay');
    document.getElementById('g-title')?.focus();
  }

  function openEditModal(id) {
    const grant = Storage.getGrants().find(function (g) { return g.id === id; });
    if (!grant) return;

    _editingId = id;
    _resetModalForm();
    _setField('g-title',         grant.title);
    _setField('g-type',          grant.type);
    _setField('g-shares',        grant.shares);
    _setField('g-current-price', grant.currentPrice);
    _setField('g-strike-price',  grant.strikePrice || '');
    _setField('g-grant-date',    grant.grantDate);
    _setField('g-vesting-start', grant.vestingStart || grant.grantDate);
    _setField('g-vesting-years', grant.vestingYears);
    _setField('g-cliff',         grant.vestingCliff != null ? grant.vestingCliff : 1);
    _setField('g-growth',        grant.annualGrowth);
    _setField('g-tax-rate',      grant.taxRate);
    _setField('g-notes',         grant.notes || '');
    _updateStrikeVisibility();
    Utils.setText('modal-grant-title', 'Edit Grant');
    _showModal('modal-overlay');
  }

  function openDeleteConfirm(id) {
    _pendingDeleteId = id;
    const grant = Storage.getGrants().find(function (g) { return g.id === id; });
    if (grant) {
      Utils.setText('confirm-msg',
        `Are you sure you want to delete "${grant.title}"? This cannot be undone.`);
    }
    _showModal('confirm-overlay');
  }

  /* ---- Save grant from modal ---- */
  function _saveGrant() {
    Utils.clearErrors(document.getElementById('grant-modal'));
    const { data, errors } = _readGrantForm();

    if (errors.length) {
      errors.forEach(function (id) {
        document.getElementById(id)?.classList.add('error');
      });
      return;
    }

    /* Push history snapshot before mutation */
    HistoryManager.push({ label: _editingId ? 'Edit grant' : 'Add grant', type: 'grants' });

    if (_editingId) {
      Storage.updateGrant(_editingId, data);
      App.showToast('Grant updated', 'success');
    } else {
      data.id = Utils.generateId();
      Storage.addGrant(data);
      App.showToast('Grant added', 'success');
    }

    _hideModal('modal-overlay');
    renderAll();
    Overview.refresh();
    Storage.saveDraft(Storage.captureSnapshot());
  }

  /* ---- Delete confirmed ---- */
  function _deleteConfirmed() {
    if (!_pendingDeleteId) return;
    HistoryManager.push({ label: 'Delete grant', type: 'grants' });
    Storage.deleteGrant(_pendingDeleteId);
    _pendingDeleteId = null;
    _hideModal('confirm-overlay');
    renderAll();
    Overview.refresh();
    App.showToast('Grant deleted', 'warning');
    Storage.saveDraft(Storage.captureSnapshot());
  }

  /* ---- Duplicate a grant ---- */
  function duplicateGrant(id) {
    const grant = Storage.getGrants().find(function (g) { return g.id === id; });
    if (!grant) return;
    HistoryManager.push({ label: 'Duplicate grant', type: 'grants' });
    const copy = Object.assign({}, grant, {
      id:    Utils.generateId(),
      title: grant.title + ' (Copy)',
    });
    Storage.addGrant(copy);
    renderAll();
    Overview.refresh();
    App.showToast('Grant duplicated', 'success');
    Storage.saveDraft(Storage.captureSnapshot());
  }

  /* ---- Form helpers ---- */
  function _readGrantForm() {
    const type         = _getField('g-type');
    const title        = _getField('g-title').trim();
    const shares       = parseFloat(_getField('g-shares'));
    const currentPrice = parseFloat(_getField('g-current-price'));
    const strikePrice  = parseFloat(_getField('g-strike-price')) || null;
    const grantDate    = _getField('g-grant-date');
    const vestingStart = _getField('g-vesting-start') || grantDate;
    const vestingYears = parseInt(_getField('g-vesting-years'), 10);
    const vestingCliff = parseFloat(_getField('g-cliff'));
    const annualGrowth = parseFloat(_getField('g-growth'));
    const taxRate      = parseFloat(_getField('g-tax-rate'));
    const notes        = _getField('g-notes').trim();

    const V = (typeof ECSecurity !== 'undefined') ? ECSecurity.Validate : null;

    const errors = [];
    if (!title)                                                      errors.push('g-title');
    if (V && title.length > V.MAX_TITLE)                             errors.push('g-title');
    if (!shares || shares < 1)                                       errors.push('g-shares');
    if (V && shares > V.MAX_SHARES)                                  errors.push('g-shares');
    if (!currentPrice || currentPrice <= 0)                          errors.push('g-current-price');
    if (V && currentPrice > V.MAX_PRICE)                             errors.push('g-current-price');
    if ((type === 'ISO' || type === 'NSO') && (isNaN(strikePrice) || strikePrice < 0)) errors.push('g-strike-price');
    if (V && !isNaN(strikePrice) && strikePrice > V.MAX_PRICE)       errors.push('g-strike-price');
    if (!grantDate)                                                   errors.push('g-grant-date');
    if (!vestingYears || vestingYears < 1 || vestingYears > 10)      errors.push('g-vesting-years');
    if (isNaN(annualGrowth) || annualGrowth < 0)                     errors.push('g-growth');
    if (isNaN(taxRate) || taxRate < 0 || taxRate > 100)              errors.push('g-tax-rate');
    if (V && notes.length > V.MAX_NOTES)                             errors.push('g-notes');

    return {
      data: { type, title, shares, currentPrice, strikePrice, grantDate, vestingStart,
               vestingYears, vestingCliff: vestingCliff || 1, annualGrowth, taxRate, notes },
      errors,
    };
  }

  function _resetModalForm() {
    const fields = ['g-title','g-shares','g-current-price','g-strike-price',
                    'g-grant-date','g-vesting-start','g-vesting-years','g-cliff',
                    'g-growth','g-tax-rate','g-notes'];
    fields.forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    Utils.clearErrors(document.getElementById('grant-modal'));
  }

  function _setField(id, val) {
    const el = document.getElementById(id);
    if (el && val != null) el.value = val;
  }

  function _getField(id) {
    const el = document.getElementById(id);
    return el ? el.value : '';
  }

  function _updateStrikeVisibility() {
    const type = _getField('g-type');
    const grp  = document.getElementById('g-strike-group');
    if (grp) grp.style.display = (type === 'ISO' || type === 'NSO') ? 'block' : 'none';
  }

  /* ---- Modal visibility helpers ---- */
  function _showModal(overlayId) {
    const el = document.getElementById(overlayId);
    if (el) el.style.display = 'flex';
    document.body.style.overflow = 'hidden';
  }

  function _hideModal(overlayId) {
    const el = document.getElementById(overlayId);
    if (el) el.style.display = 'none';
    document.body.style.overflow = '';
  }

  /* ---- Bind all modal events ---- */
  function _bindModalEvents() {
    /* Add / Edit modal */
    document.getElementById('btn-add-grant')?.addEventListener('click', openAddModal);
    document.getElementById('btn-add-grant-empty')?.addEventListener('click', openAddModal);
    document.getElementById('btn-quick-add-grant')?.addEventListener('click', openAddModal);
    document.getElementById('btn-save-grant')?.addEventListener('click', _saveGrant);
    document.getElementById('btn-cancel-grant')?.addEventListener('click', function () { _hideModal('modal-overlay'); });
    document.getElementById('modal-grant-close')?.addEventListener('click', function () { _hideModal('modal-overlay'); });

    /* Grant type change */
    document.getElementById('g-type')?.addEventListener('change', _updateStrikeVisibility);

    /* Delete confirm */
    document.getElementById('btn-confirm-delete')?.addEventListener('click', _deleteConfirmed);
    document.getElementById('btn-confirm-cancel')?.addEventListener('click', function () { _hideModal('confirm-overlay'); });
    document.getElementById('confirm-close')?.addEventListener('click', function () { _hideModal('confirm-overlay'); });

    /* Close on overlay click */
    document.getElementById('modal-overlay')?.addEventListener('click', function (e) {
      if (e.target === e.currentTarget) _hideModal('modal-overlay');
    });
    document.getElementById('confirm-overlay')?.addEventListener('click', function (e) {
      if (e.target === e.currentTarget) _hideModal('confirm-overlay');
    });
  }

  /* ---- Public API ---- */
  return { init, renderAll, openAddModal, openEditModal, openDeleteConfirm, duplicateGrant };
})();
