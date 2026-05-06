/* ============================================
   EQUITYCALC HUB — history.js
   Undo / Redo + Version History (Step 15)
   ============================================ */
'use strict';

window.HistoryManager = (function () {

  /* ---- Push a snapshot to history ---- */
  function push(meta) {
    const snapshot = Storage.captureSnapshot();
    const entry = {
      id:        Utils.generateId(),
      label:     meta.label || 'Change',
      type:      meta.type  || 'general',
      timestamp: new Date().toISOString(),
      snapshot:  snapshot,
    };
    Storage.pushHistory(entry);
    _refreshControls();
    _refreshPanel();
  }

  /* ---- Undo: move cursor back one step ---- */
  function undo() {
    const history = Storage.getHistory();
    let   cursor  = Storage.getHistoryCursor();

    if (cursor <= 0) return;
    cursor--;
    Storage.setHistoryCursor(cursor);
    Storage.restoreSnapshot(history[cursor].snapshot);
    _afterRestore();
    App.showToast('Undone: ' + history[cursor].label, 'success');
  }

  /* ---- Redo: move cursor forward one step ---- */
  function redo() {
    const history = Storage.getHistory();
    let   cursor  = Storage.getHistoryCursor();

    if (cursor >= history.length - 1) return;
    cursor++;
    Storage.setHistoryCursor(cursor);
    Storage.restoreSnapshot(history[cursor].snapshot);
    _afterRestore();
    App.showToast('Redone: ' + history[cursor].label, 'success');
  }

  /* ---- Restore a specific history entry ---- */
  function restoreTo(id) {
    const history = Storage.getHistory();
    const idx     = history.findIndex(function (e) { return e.id === id; });
    if (idx < 0) return;

    Storage.setHistoryCursor(idx);
    Storage.restoreSnapshot(history[idx].snapshot);
    _afterRestore();
    App.showToast('Restored to: ' + history[idx].label, 'success');
  }

  /* ---- Refresh all views after a restore ---- */
  function _afterRestore() {
    Grants.renderAll();
    Overview.refresh();
    _refreshControls();
    _refreshPanel();
  }

  /* ---- Update undo/redo button states ---- */
  function _refreshControls() {
    const history = Storage.getHistory();
    const cursor  = Storage.getHistoryCursor();

    const canUndo = cursor > 0;
    const canRedo = cursor < history.length - 1;

    _setDisabled('btn-undo',      !canUndo);
    _setDisabled('btn-redo',      !canRedo);
    _setDisabled('btn-undo-main', !canUndo);
    _setDisabled('btn-redo-main', !canRedo);

    const posText = history.length > 0
      ? `Step ${cursor + 1} of ${history.length}`
      : 'No history';
    Utils.setText('history-position', posText);
  }

  function _setDisabled(id, disabled) {
    const el = document.getElementById(id);
    if (el) el.disabled = disabled;
  }

  /* ---- Render history timeline panel ---- */
  function _refreshPanel() {
    const timeline  = document.getElementById('history-timeline');
    const emptyEl   = document.getElementById('history-empty');
    if (!timeline) return;

    const history = Storage.getHistory();
    const cursor  = Storage.getHistoryCursor();

    if (!history.length) {
      timeline.innerHTML = '';
      Utils.show(emptyEl);
      return;
    }
    Utils.hide(emptyEl);

    /* Show newest first */
    const entries = history.slice().reverse();
    const reversedCursor = history.length - 1 - cursor;

    timeline.innerHTML = entries.map(function (entry, idx) {
      const isCurrent = idx === reversedCursor;
      const histIdx   = history.length - 1 - idx;  /* original index in history array */
      const ts        = new Date(entry.timestamp);
      const timeStr   = ts.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      const icon      = _iconForType(entry.type);

      return `
<div class="history-entry ${isCurrent ? 'current' : ''}" id="he-${entry.id}">
  <div class="history-entry-dot-wrap">
    <div class="history-entry-dot">${icon}</div>
  </div>
  <div class="history-entry-content">
    <div class="history-entry-title">${entry.label}</div>
    <div class="history-entry-meta">${timeStr}${isCurrent ? ' · <strong>Current</strong>' : ''}</div>
    <div class="history-entry-actions">
      ${!isCurrent ? `<button class="btn btn-sm btn-outline" onclick="HistoryManager.restoreTo('${entry.id}')">Restore</button>` : ''}
      ${histIdx > cursor ? `<button class="btn btn-sm btn-ghost" onclick="HistoryManager.undo()">↩ Undo to here</button>` : ''}
    </div>
  </div>
</div>`;
    }).join('');
  }

  function _iconForType(type) {
    const icons = {
      grants:   '📋',
      comp:     '💼',
      scenario: '🔀',
      import:   '📥',
      template: '📄',
      general:  '✏️',
    };
    return icons[type] || '✏️';
  }

  /* ---- Clear all history ---- */
  function clearAll() {
    Storage.clearHistory();
    _refreshControls();
    _refreshPanel();
    App.showToast('History cleared', 'success');
  }

  /* ---- Initialize panel ---- */
  function init() {
    document.getElementById('btn-undo')?.addEventListener('click', undo);
    document.getElementById('btn-redo')?.addEventListener('click', redo);
    document.getElementById('btn-undo-main')?.addEventListener('click', undo);
    document.getElementById('btn-redo-main')?.addEventListener('click', redo);
    document.getElementById('btn-clear-history')?.addEventListener('click', clearAll);

    /* Keyboard shortcuts */
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    });

    _refreshControls();
    _refreshPanel();
  }

  /* ---- Refresh panel (called when switching to History tab) ---- */
  function refresh() {
    _refreshPanel();
    _refreshControls();
  }

  return { push, undo, redo, restoreTo, clearAll, init, refresh };
})();
