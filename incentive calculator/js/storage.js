/* ============================================
   EQUITYCALC HUB — storage.js
   Pure in-memory state store. No localStorage.

   Architecture:
   • All reads/writes operate on _state (instant, synchronous).
   • When authenticated, every mutation also fires a fire-and-forget
     Supabase sync via DB.* methods.
   • On sign-in: DB.loadAllUserData() fetches cloud data and calls
     Storage.hydrate() to populate _state before any UI renders.
   • On sign-out: clearAll() resets _state to defaults.
   ============================================ */
'use strict';

window.Storage = (function () {

  /* ---- Default state shape ---- */
  const _defaults = {
    grants:        [],
    savedCalcs:    [],
    draft:         null,
    compensation:  { baseSalary: 150000, annualBonus: 0, signOnBonus: 0, equityValue: 0, other: 0 },
    scenarios:     [],
    history:       [],
    historyCursor: -1,
    settings:      { theme: 'light', currency: 'USD', defaultTaxRate: 30, defaultGrowth: 10 },
  };

  let _state = _clone(_defaults);

  function _clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  /* True only when authenticated AND DB module is available */
  function _cloud() {
    return typeof Auth !== 'undefined' &&
           typeof DB   !== 'undefined' &&
           Auth.isAuthenticated();
  }

  /* ============================================
     HYDRATE  (called by DB.loadAllUserData on sign-in)
     Replaces in-memory state with cloud data.
     ============================================ */

  function hydrate(data) {
    if (Array.isArray(data.grants))      _state.grants      = data.grants;
    if (Array.isArray(data.savedCalcs))  _state.savedCalcs  = data.savedCalcs;
    if (data.compensation)               _state.compensation = data.compensation;
  }

  /* ============================================
     GRANTS
     ============================================ */

  function getGrants()        { return _state.grants.slice(); }
  function saveGrants(grants) { _state.grants = grants; }

  function addGrant(grant) {
    _state.grants.push(grant);
    if (_cloud()) DB.saveGrant(grant).catch(e => console.error('[Storage] addGrant sync:', e));
    return _state.grants.slice();
  }

  function updateGrant(id, updates) {
    _state.grants = _state.grants.map(g =>
      g.id === id ? Object.assign({}, g, updates) : g
    );
    if (_cloud()) {
      const updated = _state.grants.find(g => g.id === id);
      if (updated) DB.saveGrant(updated).catch(e => console.error('[Storage] updateGrant sync:', e));
    }
    return _state.grants.slice();
  }

  function deleteGrant(id) {
    _state.grants = _state.grants.filter(g => g.id !== id);
    if (_cloud()) DB.deleteGrant(id).catch(e => console.error('[Storage] deleteGrant sync:', e));
    return _state.grants.slice();
  }

  /* ============================================
     SAVED CALCULATIONS
     ============================================ */

  function getSavedCalcs() { return _state.savedCalcs.slice(); }

  function saveCalc(name, tags, data) {
    const entry = {
      id:      Utils.generateId(),
      name:    name || 'Untitled',
      tags:    tags || [],
      savedAt: new Date().toISOString(),
      data:    data,
    };
    _state.savedCalcs.unshift(entry);
    if (_cloud()) DB.saveCalcSession(entry).catch(e => console.error('[Storage] saveCalc sync:', e));
    return entry;
  }

  function updateCalcName(id, name) {
    _state.savedCalcs = _state.savedCalcs.map(c =>
      c.id === id ? Object.assign({}, c, { name }) : c
    );
    if (_cloud()) {
      const entry = _state.savedCalcs.find(c => c.id === id);
      if (entry) DB.saveCalcSession(entry).catch(e => console.error('[Storage] updateCalcName sync:', e));
    }
    return _state.savedCalcs.slice();
  }

  function deleteSavedCalc(id) {
    _state.savedCalcs = _state.savedCalcs.filter(c => c.id !== id);
    if (_cloud()) DB.deleteCalcSession(id).catch(e => console.error('[Storage] deleteSavedCalc sync:', e));
    return _state.savedCalcs.slice();
  }

  function loadCalc(id) {
    return _state.savedCalcs.find(c => c.id === id) || null;
  }

  /* ============================================
     DRAFT  (in-memory session state for calculator page)
     ============================================ */

  function saveDraft(data)  { _state.draft = { data, savedAt: new Date().toISOString() }; }
  function getDraft()       { return _state.draft; }
  function clearDraft()     { _state.draft = null; }

  /* ============================================
     COMPENSATION
     ============================================ */

  function getCompensation() {
    return Object.assign({}, _state.compensation);
  }

  function saveCompensation(data) {
    _state.compensation = Object.assign({}, data);
    if (_cloud()) DB.saveCompensation(data).catch(e => console.error('[Storage] saveCompensation sync:', e));
  }

  /* ============================================
     SCENARIOS
     ============================================ */

  function getScenarios()           { return _state.scenarios.slice(); }
  function saveScenarios(scenarios) { _state.scenarios = scenarios.slice(); }

  /* ============================================
     HISTORY  (in-memory undo/redo)
     ============================================ */

  const MAX_HISTORY = 50;

  function getHistory()        { return _state.history.slice(); }
  function getHistoryCursor()  { return _state.historyCursor; }

  function pushHistory(entry) {
    let hist = _state.history;
    const cur = _state.historyCursor;
    if (cur < hist.length - 1) hist = hist.slice(0, cur + 1);
    hist.push(entry);
    if (hist.length > MAX_HISTORY) hist = hist.slice(hist.length - MAX_HISTORY);
    _state.history = hist;
    _state.historyCursor = hist.length - 1;
    return _state.history.slice();
  }

  function setHistoryCursor(idx) { _state.historyCursor = idx; }
  function clearHistory()        { _state.history = []; _state.historyCursor = -1; }

  /* ============================================
     SETTINGS
     ============================================ */

  function getSettings()          { return Object.assign({}, _state.settings); }
  function saveSettings(settings) { _state.settings = Object.assign({}, settings); }

  /* ============================================
     SNAPSHOT  (full portfolio capture / restore)
     ============================================ */

  function captureSnapshot() {
    return {
      grants:       getGrants(),
      compensation: getCompensation(),
      scenarios:    getScenarios(),
      capturedAt:   new Date().toISOString(),
    };
  }

  function restoreSnapshot(snapshot) {
    if (snapshot.grants)       saveGrants(snapshot.grants);
    if (snapshot.compensation) saveCompensation(snapshot.compensation);
    if (snapshot.scenarios)    saveScenarios(snapshot.scenarios);
  }

  /* ============================================
     CLEAR ALL  (called on logout)
     Resets all in-memory state to defaults.
     ============================================ */

  function clearAll() {
    _state = _clone(_defaults);
  }

  /* ============================================
     PUBLIC API
     ============================================ */

  return {
    hydrate,
    /* Grants */
    getGrants, saveGrants, addGrant, updateGrant, deleteGrant,
    /* Saved calcs */
    getSavedCalcs, saveCalc, updateCalcName, deleteSavedCalc, loadCalc,
    /* Draft */
    saveDraft, getDraft, clearDraft,
    /* Compensation */
    getCompensation, saveCompensation,
    /* Scenarios */
    getScenarios, saveScenarios,
    /* History */
    getHistory, pushHistory, getHistoryCursor, setHistoryCursor, clearHistory,
    /* Settings */
    getSettings, saveSettings,
    /* Snapshot */
    captureSnapshot, restoreSnapshot,
    /* Misc */
    clearAll,
    /* Backward-compat shim — maps raw key to hydrate call */
    _setRaw: function (key, val) {
      const map = { saved_calcs: 'savedCalcs', compensation: 'compensation', grants: 'grants' };
      const k = map[key] || key;
      if (k in _state) _state[k] = val;
    },
  };

})();
