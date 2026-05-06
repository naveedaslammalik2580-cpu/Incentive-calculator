/* ============================================
   EQUITYCALC HUB — export.js
   CSV and Excel (XLSX) Export (Step 24)
   ============================================ */
'use strict';

window.ExportService = (function () {

  /* ---- Helpers ---- */

  function _download(blob, filename) {
    const url  = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href     = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function _today() {
    return new Date().toISOString().split('T')[0];
  }

  /* ---- Build Grants data rows ---- */
  function _grantsRows(grants) {
    const headers = [
      'Title', 'Type', 'Shares', 'Current Price ($)', 'Strike Price ($)',
      'Grant Date', 'Vesting Start', 'Vesting Years', 'Cliff (yrs)',
      'Annual Growth (%)', 'Tax Rate (%)',
      'Total Value ($)', 'Vested Value ($)', 'Vested Shares', 'Notes',
    ];

    const rows = grants.map(function (g) {
      return [
        g.title,
        g.type,
        g.shares,
        g.currentPrice,
        g.strikePrice || 0,
        g.grantDate,
        g.vestingStart || g.grantDate,
        g.vestingYears,
        g.vestingCliff || 1,
        g.annualGrowth,
        g.taxRate,
        Utils.calcGrantValue(g).toFixed(2),
        Utils.calcVestedValue(g).toFixed(2),
        Utils.calcVestedShares(g),
        g.notes || '',
      ];
    });

    return { headers, rows };
  }

  /* ---- Build vesting schedule rows (all grants combined) ---- */
  function _vestingRows(grants) {
    const headers = [
      'Grant Title', 'Type', 'Year',
      'Shares Vesting', 'Est. Price ($)', 'Pre-Tax Value ($)',
      'Tax Amount ($)', 'Net Value ($)', 'Cumulative Net ($)',
    ];

    const rows = [];
    grants.forEach(function (g) {
      const proj = Utils.runGrantProjection(g);
      proj.rows.forEach(function (r) {
        rows.push([
          g.title,
          g.type,
          r.year,
          r.sharesVesting.toFixed(2),
          r.projectedPrice.toFixed(2),
          r.preTaxValue.toFixed(2),
          r.taxAmount.toFixed(2),
          r.netValue.toFixed(2),
          r.cumNet.toFixed(2),
        ]);
      });
    });

    return { headers, rows };
  }

  /* ---- Build compensation rows ---- */
  function _compensationRows(compData) {
    const headers = ['Component', 'Annual ($)', 'Monthly ($)', '% of Total'];

    const total = (compData.baseSalary || 0) + (compData.annualBonus || 0) +
                  (compData.signOnBonus || 0) + (compData.equityValue || 0) +
                  (compData.other || 0);

    const items = [
      { label: 'Base Salary',   value: compData.baseSalary  || 0 },
      { label: 'Annual Bonus',  value: compData.annualBonus || 0 },
      { label: 'Sign-On Bonus', value: compData.signOnBonus || 0 },
      { label: 'Equity Value',  value: compData.equityValue || 0 },
      { label: 'Other',         value: compData.other       || 0 },
      { label: 'TOTAL',         value: total },
    ];

    const rows = items.filter(function (i) { return i.value > 0; }).map(function (i) {
      const monthly = i.value / 12;
      const pct     = total > 0 ? ((i.value / total) * 100).toFixed(1) + '%' : '0%';
      return [i.label, i.value.toFixed(2), monthly.toFixed(2), pct];
    });

    return { headers, rows };
  }

  /* ---- Build scenarios rows ---- */
  function _scenariosRows(scenarios) {
    const headers = [
      'Scenario Name', 'Type', 'Shares', 'Price ($)',
      'Annual Growth (%)', 'Vesting (yrs)', 'Tax Rate (%)',
      'Pre-Tax Total ($)', 'After-Tax Total ($)', 'Multiplier',
    ];

    const rows = scenarios.map(function (s) {
      const rate    = s.annualGrowth / 100;
      const taxRate = s.taxRate / 100;
      const spY     = s.shares / s.vestingYears;
      let cumPre = 0, cumNet = 0;

      for (let yr = 1; yr <= s.vestingYears; yr++) {
        const price  = s.currentPrice * Math.pow(1 + rate, yr);
        const preTax = (s.type === 'ISO' || s.type === 'NSO')
          ? spY * Math.max(0, price - (s.strikePrice || 0))
          : spY * price;
        cumPre += preTax;
        cumNet += preTax * (1 - taxRate);
      }

      const initial    = s.shares * s.currentPrice;
      const multiplier = initial > 0 ? cumPre / initial : 0;

      return [
        s.name, s.type, s.shares, s.currentPrice,
        s.annualGrowth, s.vestingYears, s.taxRate,
        cumPre.toFixed(2), cumNet.toFixed(2), multiplier.toFixed(2),
      ];
    });

    return { headers, rows };
  }

  /* ============================================
     CSV EXPORT
     ============================================ */

  function exportCSV() {
    const grants    = Storage.getGrants();
    const comp      = Storage.getCompensation();
    const scenarios = Storage.getScenarios();

    const includeGrants    = document.getElementById('csv-grants')?.checked !== false;
    const includeVesting   = document.getElementById('csv-vesting')?.checked !== false;
    const includeComp      = document.getElementById('csv-compensation')?.checked !== false;
    const includeScenarios = document.getElementById('csv-scenarios')?.checked !== false;

    const sections = [];

    if (includeGrants && grants.length) {
      const { headers, rows } = _grantsRows(grants);
      sections.push('=== GRANTS ===');
      sections.push(_toCsvSection(headers, rows));
    }

    if (includeVesting && grants.length) {
      const { headers, rows } = _vestingRows(grants);
      sections.push('\n=== VESTING SCHEDULE ===');
      sections.push(_toCsvSection(headers, rows));
    }

    if (includeComp) {
      const { headers, rows } = _compensationRows(comp);
      sections.push('\n=== COMPENSATION ===');
      sections.push(_toCsvSection(headers, rows));
    }

    if (includeScenarios && scenarios.length) {
      const { headers, rows } = _scenariosRows(scenarios);
      sections.push('\n=== SCENARIOS ===');
      sections.push(_toCsvSection(headers, rows));
    }

    const csv  = sections.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    _download(blob, 'equitycalc-export-' + _today() + '.csv');
    App.showToast('CSV exported successfully', 'success');
  }

  function _toCsvSection(headers, rows) {
    const escape = function (v) {
      const s = String(v == null ? '' : v);
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? '"' + s.replace(/"/g, '""') + '"'
        : s;
    };
    const lines = [headers.map(escape).join(',')];
    rows.forEach(function (row) { lines.push(row.map(escape).join(',')); });
    return lines.join('\n');
  }

  /* ============================================
     EXCEL (XLSX) EXPORT
     ============================================ */

  function exportXLSX() {
    if (typeof XLSX === 'undefined') {
      App.showToast('Excel library not loaded. Please check your internet connection.', 'error');
      return;
    }

    const grants    = Storage.getGrants();
    const comp      = Storage.getCompensation();
    const scenarios = Storage.getScenarios();

    const includeGrants    = document.getElementById('xlsx-grants')?.checked !== false;
    const includeVesting   = document.getElementById('xlsx-vesting')?.checked !== false;
    const includeComp      = document.getElementById('xlsx-comp')?.checked !== false;
    const includeProj      = document.getElementById('xlsx-projections')?.checked !== false;

    const wb = XLSX.utils.book_new();

    /* ---- Sheet 1: Grants ---- */
    if (includeGrants && grants.length) {
      const { headers, rows } = _grantsRows(grants);
      const wsData = [headers].concat(rows);
      const ws     = XLSX.utils.aoa_to_sheet(wsData);
      _styleSheet(ws, headers.length);
      XLSX.utils.book_append_sheet(wb, ws, 'Grants');
    }

    /* ---- Sheet 2: Vesting Schedule ---- */
    if (includeVesting && grants.length) {
      const { headers, rows } = _vestingRows(grants);
      const wsData = [headers].concat(rows);
      const ws     = XLSX.utils.aoa_to_sheet(wsData);
      _styleSheet(ws, headers.length);
      XLSX.utils.book_append_sheet(wb, ws, 'Vesting Schedule');
    }

    /* ---- Sheet 3: Compensation ---- */
    if (includeComp) {
      const { headers, rows } = _compensationRows(comp);
      const wsData = [headers].concat(rows);
      const ws     = XLSX.utils.aoa_to_sheet(wsData);
      _styleSheet(ws, headers.length);
      XLSX.utils.book_append_sheet(wb, ws, 'Compensation');
    }

    /* ---- Sheet 4: Scenario Projections ---- */
    if (includeProj && scenarios.length) {
      const { headers, rows } = _scenariosRows(scenarios);
      const wsData = [headers].concat(rows);
      const ws     = XLSX.utils.aoa_to_sheet(wsData);
      _styleSheet(ws, headers.length);
      XLSX.utils.book_append_sheet(wb, ws, 'Scenarios');
    }

    /* ---- Sheet 5: Portfolio Summary ---- */
    const summary = Utils.calcPortfolioSummary(grants);
    const summaryData = [
      ['Metric', 'Value'],
      ['Export Date', _today()],
      ['Total Grants', summary.grantCount],
      ['Total Shares', summary.totalShares],
      ['Vested Shares', summary.vestedShares],
      ['Total Portfolio Value', '$' + summary.totalValue.toFixed(2)],
      ['Vested Value',          '$' + summary.vestedValue.toFixed(2)],
      ['Unvested Value',        '$' + summary.unvestedValue.toFixed(2)],
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    _styleSheet(wsSummary, 2);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    XLSX.writeFile(wb, 'equitycalc-export-' + _today() + '.xlsx');
    App.showToast('Excel workbook exported', 'success');
  }

  /* Apply basic column width styling */
  function _styleSheet(ws, numCols) {
    const cols = [];
    for (let i = 0; i < numCols; i++) {
      cols.push({ wch: 20 });
    }
    ws['!cols'] = cols;
  }

  /* ============================================
     SHAREABLE LINK
     ============================================ */

  function generateShareLink() {
    const snapshot = Storage.captureSnapshot();
    /* Remove notes/large text to keep URL manageable */
    const compact = {
      g: snapshot.grants.map(function (g) {
        return {
          t: g.type, s: g.shares, p: g.currentPrice,
          k: g.strikePrice, y: g.vestingYears, r: g.annualGrowth, x: g.taxRate,
        };
      }),
      c: snapshot.compensation,
    };
    const encoded = btoa(JSON.stringify(compact));
    const url     = window.location.origin + window.location.pathname +
                    '?share=' + encoded;
    return url;
  }

  function copyShareLink() {
    const link = generateShareLink();
    const input = document.getElementById('share-link-input');
    if (input) input.value = link;
    navigator.clipboard.writeText(link).then(function () {
      App.showToast('Link copied to clipboard!', 'success');
    }).catch(function () {
      App.showToast('Could not copy — please copy manually from the input.', 'warning');
    });
    const copyBtn = document.getElementById('btn-copy-link');
    if (copyBtn) copyBtn.disabled = false;
  }

  /* ---- Initialize export panel ---- */
  function init() {
    document.getElementById('btn-export-csv')?.addEventListener('click', exportCSV);
    document.getElementById('btn-export-xlsx')?.addEventListener('click', exportXLSX);
    document.getElementById('btn-generate-link')?.addEventListener('click', function () {
      const link  = generateShareLink();
      const input = document.getElementById('share-link-input');
      if (input) input.value = link;
      const copyBtn = document.getElementById('btn-copy-link');
      if (copyBtn) copyBtn.disabled = false;
    });
    document.getElementById('btn-copy-link')?.addEventListener('click', copyShareLink);
  }

  return { init, exportCSV, exportXLSX, generateShareLink };
})();
