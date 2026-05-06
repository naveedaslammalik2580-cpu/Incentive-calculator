/* ============================================
   EQUITYCALC HUB — compensation.js
   Total Compensation Dashboard
   ============================================ */
'use strict';

window.Compensation = (function () {

  let _initialized = false;

  /* ---- Initialize compensation panel ---- */
  function init() {
    _bindEvents();
    _loadFromStorage();
    _calculate();
    _initialized = true;
  }

  /* ---- Load stored values into form ---- */
  function _loadFromStorage() {
    const c = Storage.getCompensation();
    _setField('comp-base-salary', c.baseSalary  || 0);
    _setField('comp-bonus',       c.annualBonus || 0);
    _setField('comp-sign-on',     c.signOnBonus || 0);
    _setField('comp-equity',      c.equityValue || 0);
    _setField('comp-other',       c.other       || 0);
  }

  /* ---- Bind events ---- */
  function _bindEvents() {
    document.getElementById('btn-calc-comp')?.addEventListener('click', function () {
      _saveToStorage();
      _calculate();
      App.showToast('Compensation updated', 'success');
    });

    /* Auto-recalc on input change */
    ['comp-base-salary','comp-bonus','comp-sign-on','comp-equity','comp-other'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', Utils.debounce(_calculate, 400));
    });
  }

  /* ---- Save current form values to storage ---- */
  function _saveToStorage() {
    Storage.saveCompensation(_readForm());
  }

  /* ---- Read form data ---- */
  function _readForm() {
    return {
      baseSalary:  parseFloat(_getField('comp-base-salary')) || 0,
      annualBonus: parseFloat(_getField('comp-bonus'))       || 0,
      signOnBonus: parseFloat(_getField('comp-sign-on'))     || 0,
      equityValue: parseFloat(_getField('comp-equity'))      || 0,
      other:       parseFloat(_getField('comp-other'))       || 0,
    };
  }

  /* ---- Main calculation + render ---- */
  function _calculate() {
    const c     = _readForm();
    const total = c.baseSalary + c.annualBonus + c.signOnBonus + c.equityValue + c.other;
    const monthly = total / 12;
    const equityPct = total > 0 ? (c.equityValue / total) * 100 : 0;

    /* Update stat cards */
    Utils.setText('comp-total',      Utils.fmtCurrency(total));
    Utils.setText('comp-monthly',    Utils.fmtCurrency(monthly));
    Utils.setText('comp-equity-pct', Utils.fmtPercent(equityPct));

    /* Render breakdown table */
    _renderTable(c, total);

    /* Render charts */
    Charts.renderCompPie('comp-pie-chart', c);
    Charts.renderCompBar('comp-bar-chart', c);
  }

  /* ---- Render breakdown table ---- */
  function _renderTable(c, total) {
    const tbody = document.getElementById('comp-table-body');
    const tfoot = document.getElementById('comp-table-foot');
    if (!tbody || !tfoot) return;

    const rows = [
      { label: 'Base Salary',   annual: c.baseSalary,  icon: '💼' },
      { label: 'Annual Bonus',  annual: c.annualBonus, icon: '🎯' },
      { label: 'Sign-On Bonus', annual: c.signOnBonus, icon: '✍️' },
      { label: 'Equity Value',  annual: c.equityValue, icon: '📈' },
      { label: 'Other',         annual: c.other,       icon: '➕' },
    ].filter(function (r) { return r.annual > 0; });

    tbody.innerHTML = rows.map(function (r) {
      const monthly = r.annual / 12;
      const pct     = total > 0 ? (r.annual / total) * 100 : 0;
      return `<tr>
        <td><span style="margin-right:6px">${r.icon}</span>${r.label}</td>
        <td class="fw-700">${Utils.fmtCurrency(r.annual)}</td>
        <td class="text-muted">${Utils.fmtCurrency(monthly)}</td>
        <td>
          <div style="display:flex;align-items:center;gap:8px">
            <div style="flex:1;height:5px;background:var(--bg);border-radius:50px;overflow:hidden">
              <div style="height:100%;width:${pct.toFixed(1)}%;background:var(--primary);border-radius:50px"></div>
            </div>
            <span style="font-size:.78rem;font-weight:600;color:var(--text-secondary);white-space:nowrap">${pct.toFixed(1)}%</span>
          </div>
        </td>
      </tr>`;
    }).join('');

    tfoot.innerHTML = `<tr>
      <td><strong>Total Compensation</strong></td>
      <td><strong>${Utils.fmtCurrency(total)}</strong></td>
      <td><strong>${Utils.fmtCurrency(total / 12)}</strong></td>
      <td><strong>100%</strong></td>
    </tr>`;
  }

  /* ---- Refresh (called when switching to this panel) ---- */
  function refresh() {
    if (!_initialized) { init(); return; }
    _loadFromStorage();
    _calculate();
  }

  /* ---- Helpers ---- */
  function _setField(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val;
  }
  function _getField(id) {
    const el = document.getElementById(id);
    return el ? el.value : '';
  }

  /* ---- Get current comp data for exports ---- */
  function getCurrentData() {
    return _readForm();
  }

  return { init, refresh, getCurrentData };
})();
