/* ============================================
   EQUITYCALC HUB — scenarios.js
   Multiple Scenario Comparison (Step 5)
   ============================================ */
'use strict';

window.Scenarios = (function () {

  const MAX_SCENARIOS = 5;
  let _initialized    = false;

  /* ---- Initialize panel ---- */
  function init() {
    _bindEvents();
    _ensureDefaultScenarios();
    _renderAll();
    _initialized = true;
  }

  /* ---- Ensure we always have at least 2 scenarios ---- */
  function _ensureDefaultScenarios() {
    let scenarios = Storage.getScenarios();
    if (scenarios.length >= 2) return;

    /* Pull from first grant if available */
    const grants = Storage.getGrants();
    const base   = grants[0] || null;
    const defaults = [
      {
        id: Utils.generateId(),
        name: 'Base Case',
        type: 'RSU',
        shares: base ? base.shares : 10000,
        currentPrice: base ? base.currentPrice : 45.50,
        strikePrice: null,
        vestingYears: base ? base.vestingYears : 4,
        annualGrowth: base ? base.annualGrowth : 12,
        taxRate:      base ? base.taxRate : 30,
      },
      {
        id: Utils.generateId(),
        name: 'Bull Case',
        type: 'RSU',
        shares: base ? base.shares : 10000,
        currentPrice: base ? base.currentPrice : 45.50,
        strikePrice: null,
        vestingYears: base ? base.vestingYears : 4,
        annualGrowth: (base ? base.annualGrowth : 12) + 8,
        taxRate:      base ? base.taxRate : 30,
      },
    ];
    Storage.saveScenarios(defaults);
  }

  /* ---- Render everything ---- */
  function _renderAll() {
    const scenarios = Storage.getScenarios();
    _renderCards(scenarios);
    _renderComparisonTable(scenarios);
    Charts.renderScenarioComparison('scenario-comparison-chart', scenarios);
    _highlightBest(scenarios);
  }

  /* ---- Render scenario cards ---- */
  function _renderCards(scenarios) {
    const container = document.getElementById('scenarios-container');
    if (!container) return;

    container.innerHTML = scenarios.map(function (s, idx) {
      return _buildScenarioCard(s, idx);
    }).join('');

    /* Add the "+ Add Scenario" card if under limit */
    if (scenarios.length < MAX_SCENARIOS) {
      container.innerHTML += `
      <div class="scenario-card" id="add-scenario-card" style="display:flex;align-items:center;justify-content:center;cursor:pointer;min-height:180px;border:2px dashed var(--border)">
        <div style="text-align:center;color:var(--text-muted)">
          <div style="font-size:2rem;margin-bottom:8px">+</div>
          <div style="font-size:.84rem;font-weight:600">Add Scenario</div>
        </div>
      </div>`;

      document.getElementById('add-scenario-card')?.addEventListener('click', addScenario);
    }

    /* Bind events on scenario cards */
    container.querySelectorAll('.scenario-name-input').forEach(function (input) {
      input.addEventListener('change', function () {
        const id = input.dataset.id;
        _updateScenarioField(id, 'name', input.value);
      });
    });

    container.querySelectorAll('.scenario-input').forEach(function (input) {
      input.addEventListener('change', function () {
        const id    = input.dataset.id;
        const field = input.dataset.field;
        let val = parseFloat(input.value);
        if (isNaN(val)) val = 0;
        _updateScenarioField(id, field, val);
        _renderAll();
      });
    });

    container.querySelectorAll('.scenario-remove-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.dataset.id;
        removeScenario(id);
      });
    });

    container.querySelectorAll('[data-action="dup-scenario"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        duplicateScenario(btn.dataset.id);
      });
    });
  }

  /* ---- Build a single scenario card HTML ---- */
  function _buildScenarioCard(s) {
    const proj   = _calcScenarioProjection(s);
    const risk   = _riskLabel(s.annualGrowth);
    const riskClass = s.annualGrowth >= 20 ? 'high' : s.annualGrowth >= 10 ? 'medium' : 'low';

    return `
<div class="scenario-card" id="sc-${s.id}" data-scenario-id="${s.id}">
  <div class="scenario-card-header">
    <input class="scenario-name-input" type="text" value="${s.name}" data-id="${s.id}" placeholder="Scenario Name">
    <div style="display:flex;gap:6px;align-items:center">
      <button class="btn btn-sm btn-ghost btn-icon-only" data-action="dup-scenario" data-id="${s.id}" title="Duplicate">📋</button>
      <button class="scenario-remove-btn" data-id="${s.id}" title="Remove">✕</button>
    </div>
  </div>

  <div class="scenario-inputs">
    <div class="scenario-input-row">
      <span class="scenario-input-label">Shares</span>
      <input class="scenario-input" type="number" value="${s.shares}" min="1" data-id="${s.id}" data-field="shares">
    </div>
    <div class="scenario-input-row">
      <span class="scenario-input-label">Share Price</span>
      <input class="scenario-input" type="number" value="${s.currentPrice}" min="0" step="0.01" data-id="${s.id}" data-field="currentPrice">
    </div>
    <div class="scenario-input-row">
      <span class="scenario-input-label">Annual Growth</span>
      <input class="scenario-input" type="number" value="${s.annualGrowth}" min="0" max="200" step="0.1" data-id="${s.id}" data-field="annualGrowth">
    </div>
    <div class="scenario-input-row">
      <span class="scenario-input-label">Vesting (yrs)</span>
      <input class="scenario-input" type="number" value="${s.vestingYears}" min="1" max="10" data-id="${s.id}" data-field="vestingYears">
    </div>
    <div class="scenario-input-row">
      <span class="scenario-input-label">Tax Rate %</span>
      <input class="scenario-input" type="number" value="${s.taxRate}" min="0" max="100" data-id="${s.id}" data-field="taxRate">
    </div>
  </div>

  <hr class="scenario-divider">

  <div class="scenario-metric">
    <span class="scenario-metric-label">Pre-Tax Total</span>
    <span class="scenario-metric-value">${Utils.fmtCurrency(proj.totalPreTax)}</span>
  </div>
  <div class="scenario-metric">
    <span class="scenario-metric-label">After-Tax Total</span>
    <span class="scenario-metric-value positive">${Utils.fmtCurrency(proj.totalNet)}</span>
  </div>
  <div class="scenario-metric">
    <span class="scenario-metric-label">Multiplier</span>
    <span class="scenario-metric-value">${proj.multiplier.toFixed(2)}×</span>
  </div>
  <div class="scenario-metric">
    <span class="scenario-metric-label">Risk Level</span>
    <span class="risk-badge ${riskClass}">${risk}</span>
  </div>
</div>`;
  }

  /* ---- Calculate projection for a scenario ---- */
  function _calcScenarioProjection(s) {
    const rate     = s.annualGrowth / 100;
    const taxRate  = s.taxRate / 100;
    const years    = s.vestingYears;
    const spY      = s.shares / years;
    let   cumPre = 0, cumNet = 0;

    for (let yr = 1; yr <= years; yr++) {
      const price  = s.currentPrice * Math.pow(1 + rate, yr);
      const preTax = (s.type === 'ISO' || s.type === 'NSO')
        ? spY * Math.max(0, price - (s.strikePrice || 0))
        : spY * price;
      const net    = preTax * (1 - taxRate);
      cumPre += preTax;
      cumNet += net;
    }

    const initial = s.shares * s.currentPrice;
    return {
      totalPreTax: cumPre,
      totalNet:    cumNet,
      multiplier:  initial > 0 ? cumPre / initial : 0,
    };
  }

  /* ---- Comparison table ---- */
  function _renderComparisonTable(scenarios) {
    const table = document.getElementById('comparison-table');
    if (!table) return;

    if (!scenarios.length) { table.innerHTML = ''; return; }

    const projs = scenarios.map(function (s) { return _calcScenarioProjection(s); });
    const maxNet = Math.max.apply(null, projs.map(function (p) { return p.totalNet; }));

    const headerCells = scenarios.map(function (s) {
      return `<th>${s.name}</th>`;
    }).join('');

    const rows = [
      {
        label: '📈 Growth Rate',
        vals: scenarios.map(function (s) { return Utils.fmtPercent(s.annualGrowth); }),
        highlight: false,
      },
      {
        label: '📅 Vesting Years',
        vals: scenarios.map(function (s) { return s.vestingYears + ' yrs'; }),
        highlight: false,
      },
      {
        label: '💰 Pre-Tax Total',
        vals: projs.map(function (p) { return Utils.fmtCurrency(p.totalPreTax); }),
        highlight: false,
      },
      {
        label: '✅ After-Tax Total',
        vals: projs.map(function (p, i) {
          const isBest = p.totalNet === maxNet;
          return (isBest ? '<strong class="highlight">' : '') +
            Utils.fmtCurrency(p.totalNet) +
            (isBest ? ' ⭐</strong>' : '');
        }),
        highlight: true,
      },
      {
        label: '📊 Multiplier',
        vals: projs.map(function (p) { return p.multiplier.toFixed(2) + '×'; }),
        highlight: false,
      },
      {
        label: '⚠️ Risk Level',
        vals: scenarios.map(function (s) {
          const r = _riskLabel(s.annualGrowth);
          const c = s.annualGrowth >= 20 ? 'high' : s.annualGrowth >= 10 ? 'medium' : 'low';
          return `<span class="risk-badge ${c}">${r}</span>`;
        }),
        highlight: false,
      },
    ];

    table.innerHTML = `
<thead>
  <tr>
    <th>Metric</th>
    ${headerCells}
  </tr>
</thead>
<tbody>
  ${rows.map(function (row) {
    return `<tr>
      <td class="row-label">${row.label}</td>
      ${row.vals.map(function (v) { return '<td>' + v + '</td>'; }).join('')}
    </tr>`;
  }).join('')}
</tbody>`;
  }

  /* ---- Highlight best scenario card ---- */
  function _highlightBest(scenarios) {
    if (!scenarios.length) return;
    const projs = scenarios.map(function (s) { return _calcScenarioProjection(s); });
    const maxNet = Math.max.apply(null, projs.map(function (p) { return p.totalNet; }));
    const bestIdx = projs.findIndex(function (p) { return p.totalNet === maxNet; });

    scenarios.forEach(function (s, i) {
      const card = document.getElementById('sc-' + s.id);
      if (card) card.classList.toggle('best', i === bestIdx);
    });
  }

  /* ---- Risk label ---- */
  function _riskLabel(growthPct) {
    if (growthPct >= 20) return 'High';
    if (growthPct >= 10) return 'Medium';
    return 'Low';
  }

  /* ---- Update a field in storage ---- */
  function _updateScenarioField(id, field, value) {
    const scenarios = Storage.getScenarios().map(function (s) {
      if (s.id !== id) return s;
      const updated = Object.assign({}, s);
      updated[field] = value;
      return updated;
    });
    Storage.saveScenarios(scenarios);
  }

  /* ---- Add a new scenario ---- */
  function addScenario() {
    const scenarios = Storage.getScenarios();
    if (scenarios.length >= MAX_SCENARIOS) {
      App.showToast('Maximum ' + MAX_SCENARIOS + ' scenarios allowed', 'warning');
      return;
    }

    /* Clone last scenario as starting point */
    const last = scenarios[scenarios.length - 1] || {};
    const newSc = Object.assign({}, last, {
      id:   Utils.generateId(),
      name: 'Scenario ' + (scenarios.length + 1),
    });
    scenarios.push(newSc);
    Storage.saveScenarios(scenarios);
    _renderAll();
  }

  /* ---- Remove a scenario ---- */
  function removeScenario(id) {
    let scenarios = Storage.getScenarios().filter(function (s) { return s.id !== id; });
    if (scenarios.length === 0) {
      App.showToast('Need at least one scenario', 'warning');
      return;
    }
    Storage.saveScenarios(scenarios);
    _renderAll();
  }

  /* ---- Duplicate a scenario ---- */
  function duplicateScenario(id) {
    const scenarios = Storage.getScenarios();
    if (scenarios.length >= MAX_SCENARIOS) {
      App.showToast('Maximum ' + MAX_SCENARIOS + ' scenarios', 'warning');
      return;
    }
    const original = scenarios.find(function (s) { return s.id === id; });
    if (!original) return;
    const copy = Object.assign({}, original, {
      id:   Utils.generateId(),
      name: original.name + ' (Copy)',
    });
    scenarios.push(copy);
    Storage.saveScenarios(scenarios);
    _renderAll();
  }

  /* ---- Bind top-level events ---- */
  function _bindEvents() {
    document.getElementById('btn-add-scenario')?.addEventListener('click', addScenario);
    document.getElementById('btn-download-comparison')?.addEventListener('click', function () {
      Charts.downloadChart('scenario-comparison-chart', 'scenario-comparison');
      App.showToast('Chart downloaded', 'success');
    });
  }

  /* ---- Refresh (called when panel becomes active) ---- */
  function refresh() {
    if (!_initialized) { init(); return; }
    _renderAll();
  }

  return { init, refresh, addScenario, removeScenario, duplicateScenario };
})();
