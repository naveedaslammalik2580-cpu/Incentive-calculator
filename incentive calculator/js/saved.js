/* ============================================
   EQUITYCALC HUB — saved.js
   Save & Load Calculations (Step 12)
   ============================================ */
'use strict';

window.SavedCalcs = (function () {

  let _initialized = false;

  function init() {
    _bindEvents();
    _render();
    _initialized = true;
  }

  function refresh() {
    if (!_initialized) { init(); return; }
    _render();
  }

  /* ---- Render saved cards ---- */
  function _render(searchTerm) {
    const container = document.getElementById('saved-grid');
    const emptyEl   = document.getElementById('saved-empty');
    if (!container) return;

    let calcs = Storage.getSavedCalcs();

    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      calcs = calcs.filter(function (c) {
        return c.name.toLowerCase().includes(q) ||
               (c.tags || []).some(function (t) { return t.toLowerCase().includes(q); });
      });
    }

    if (!calcs.length) {
      container.innerHTML = '';
      Utils.show(emptyEl);
      return;
    }
    Utils.hide(emptyEl);

    container.innerHTML = calcs.map(function (c) {
      return _buildCard(c);
    }).join('');

    /* Bind actions */
    container.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        const action = btn.dataset.action;
        const id     = btn.dataset.id;
        if (action === 'load')   _loadCalc(id);
        if (action === 'delete') _deleteCalc(id);
        if (action === 'rename') _renameCalc(id);
      });
    });
  }

  /* ---- Build saved card HTML ---- */
  function _buildCard(c) {
    const d      = new Date(c.savedAt);
    const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const grantCount = (c.data && c.data.grants) ? c.data.grants.length : 0;
    const tagsHtml = (c.tags || []).map(function (t) {
      return `<span class="tag">${t}</span>`;
    }).join('');

    return `
<div class="saved-card">
  <div class="saved-card-title">${c.name}</div>
  <div class="saved-card-meta">Saved ${dateStr} at ${timeStr}</div>
  <div class="saved-card-stats">
    <div class="saved-stat"><strong>${grantCount}</strong> grant${grantCount !== 1 ? 's' : ''}</div>
  </div>
  ${tagsHtml ? `<div class="saved-card-tags">${tagsHtml}</div>` : ''}
  <div class="saved-card-actions">
    <button class="btn btn-primary btn-sm" data-action="load" data-id="${c.id}">Load</button>
    <button class="btn btn-outline btn-sm" data-action="rename" data-id="${c.id}">Rename</button>
    <button class="btn btn-ghost btn-sm" data-action="delete" data-id="${c.id}" style="color:var(--danger)">Delete</button>
  </div>
</div>`;
  }

  /* ---- Load a saved calculation ---- */
  function _loadCalc(id) {
    const entry = Storage.loadCalc(id);
    if (!entry || !entry.data) {
      App.showToast('Could not load this calculation', 'error');
      return;
    }

    HistoryManager.push({ label: 'Load saved: ' + entry.name, type: 'general' });
    Storage.restoreSnapshot(entry.data);

    Grants.renderAll();
    Overview.refresh();
    App.showToast('Loaded: ' + entry.name, 'success');
    App.switchTab('grants');
  }

  /* ---- Delete a saved calculation ---- */
  function _deleteCalc(id) {
    Storage.deleteSavedCalc(id);
    _render();
    App.showToast('Calculation deleted', 'warning');
  }

  /* ---- Rename a saved calculation ---- */
  function _renameCalc(id) {
    const entry = Storage.getSavedCalcs().find(function (c) { return c.id === id; });
    if (!entry) return;
    const newName = prompt('Enter new name:', entry.name);
    if (newName && newName.trim()) {
      Storage.updateCalcName(id, newName.trim());
      _render();
      App.showToast('Renamed successfully', 'success');
    }
  }

  /* ---- Open save modal ---- */
  function openSaveModal() {
    const modal = document.getElementById('save-overlay');
    if (modal) modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    const nameInput = document.getElementById('save-name');
    if (nameInput) {
      nameInput.value = 'Portfolio ' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      setTimeout(function () { nameInput.select(); }, 50);
    }
  }

  /* ---- Confirm save ---- */
  function _confirmSave() {
    const name = (document.getElementById('save-name')?.value || '').trim();
    const tags = (document.getElementById('save-tags')?.value || '')
      .split(',').map(function (t) { return t.trim(); }).filter(Boolean);

    if (!name) {
      document.getElementById('save-name')?.classList.add('error');
      return;
    }

    const snapshot = Storage.captureSnapshot();
    Storage.saveCalc(name, tags, snapshot);

    _hideModal();
    _render();
    App.showToast('Saved: ' + name, 'success');
  }

  function _hideModal() {
    const el = document.getElementById('save-overlay');
    if (el) el.style.display = 'none';
    document.body.style.overflow = '';
  }

  /* ---- Auto-save indicator ---- */
  function triggerAutoSave() {
    const indicator = document.getElementById('autosave-indicator');
    if (indicator) indicator.classList.add('saving');

    Storage.saveDraft(Storage.captureSnapshot());

    setTimeout(function () {
      if (indicator) indicator.classList.remove('saving');
    }, 1200);
  }

  /* ---- Bind events ---- */
  function _bindEvents() {
    /* Save buttons */
    document.getElementById('btn-save-current')?.addEventListener('click', openSaveModal);
    document.getElementById('btn-save-current-empty')?.addEventListener('click', openSaveModal);
    document.getElementById('btn-save-confirm')?.addEventListener('click', _confirmSave);
    document.getElementById('btn-save-cancel')?.addEventListener('click', _hideModal);
    document.getElementById('save-close')?.addEventListener('click', _hideModal);
    document.getElementById('save-overlay')?.addEventListener('click', function (e) {
      if (e.target === e.currentTarget) _hideModal();
    });

    /* Search */
    const searchInput = document.getElementById('saved-search');
    if (searchInput) {
      searchInput.addEventListener('input', Utils.debounce(function () {
        _render(searchInput.value.trim());
      }, 250));
    }
  }

  return { init, refresh, openSaveModal, triggerAutoSave };
})();
