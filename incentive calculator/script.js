/* ============================================
   EQUITYCALC HUB — script.js
   Vanilla JavaScript — no frameworks
   ============================================ */

'use strict';

/* ---- Navbar: scroll shadow + mobile toggle ---- */
(function () {
  const navbar    = document.getElementById('navbar');
  const toggle    = document.getElementById('nav-toggle');
  const navLinks  = document.getElementById('nav-links');
  if (!navbar) return;

  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 30);
  }, { passive: true });

  if (toggle && navLinks) {
    toggle.addEventListener('click', () => {
      const open = navLinks.classList.toggle('open');
      toggle.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open);
    });
    navLinks.querySelectorAll('a').forEach(a => {
      a.addEventListener('click', () => {
        navLinks.classList.remove('open');
        toggle.classList.remove('open');
      });
    });
  }
})();

/* ---- Smooth scroll for anchor links ---- */
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', e => {
    const id = a.getAttribute('href');
    const target = document.querySelector(id);
    if (target) {
      e.preventDefault();
      const navH = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 68;
      const top  = target.getBoundingClientRect().top + window.scrollY - navH - 12;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  });
});

/* ---- Equity type: show/hide strike price ---- */
const equityTypeEl = document.getElementById('equity-type');
const strikeGroup  = document.getElementById('strike-group');

function updateStrikeVisibility() {
  if (!equityTypeEl || !strikeGroup) return;
  strikeGroup.style.display = equityTypeEl.value === 'options' ? 'block' : 'none';
  if (equityTypeEl.value !== 'options') {
    const strikeEl = document.getElementById('strike-price');
    if (strikeEl) strikeEl.classList.remove('error');
  }
}
if (equityTypeEl) {
  equityTypeEl.addEventListener('change', updateStrikeVisibility);
  updateStrikeVisibility();
}

/* ============================================
   CALCULATOR CORE
   ============================================ */

const state = {
  lastInputs:    null,
  activeScenario: 'moderate',
  data: {
    conservative: { yearlyData: [], totals: {} },
    moderate:     { yearlyData: [], totals: {} },
    aggressive:   { yearlyData: [], totals: {} },
  },
};

/** Adjust growth rate for scenario */
function scenarioGrowth(base, scenario) {
  const g = base / 100;
  if (scenario === 'conservative') return Math.max(0.005, g - 0.05);
  if (scenario === 'aggressive')   return g + 0.05;
  return g;
}

/** Core calculation for one scenario */
function calcScenario(inputs, growthRate) {
  const { equityType, currentPrice, strikePrice, sharesGranted, vestingYears, taxRate } = inputs;
  const sharesPerYear = sharesGranted / vestingYears;

  const yearlyData = [];
  let cumPreTax = 0, cumTax = 0, cumNet = 0;

  for (let yr = 1; yr <= vestingYears; yr++) {
    const projectedPrice = currentPrice * Math.pow(1 + growthRate, yr);
    let preTaxValue;

    if (equityType === 'options') {
      const intrinsic = Math.max(0, projectedPrice - strikePrice);
      preTaxValue = sharesPerYear * intrinsic;
    } else {
      preTaxValue = sharesPerYear * projectedPrice;
    }

    const taxAmount = preTaxValue * taxRate;
    const netValue  = preTaxValue - taxAmount;

    cumPreTax += preTaxValue;
    cumTax    += taxAmount;
    cumNet    += netValue;

    yearlyData.push({
      year: yr,
      sharesVesting:  sharesPerYear,
      projectedPrice,
      preTaxValue,
      taxAmount,
      netValue,
      cumPreTax,
      cumTax,
      cumNet,
    });
  }

  const initialValue = sharesGranted * currentPrice;
  return {
    yearlyData,
    totals: {
      totalPreTax: cumPreTax,
      totalTax:    cumTax,
      totalNet:    cumNet,
      multiplier:  initialValue > 0 ? cumPreTax / initialValue : 0,
    },
  };
}

/** Read and validate form inputs; returns { inputs, errors } */
function readInputs() {
  const equityType   = equityTypeEl ? equityTypeEl.value : 'rsu';
  const currentPrice = parseFloat(document.getElementById('current-price')?.value);
  const strikePrice  = parseFloat(document.getElementById('strike-price')?.value) || 0;
  const shares       = parseFloat(document.getElementById('shares-granted')?.value);
  const vestingYears = parseInt(document.getElementById('vesting-years')?.value, 10);
  const annualGrowth = parseFloat(document.getElementById('annual-growth')?.value);
  const taxRatePct   = parseFloat(document.getElementById('tax-rate')?.value);

  const errors = [];
  if (!currentPrice || currentPrice <= 0)               errors.push('current-price');
  if (equityType === 'options' && (isNaN(strikePrice) || strikePrice < 0)) errors.push('strike-price');
  if (!shares       || shares < 1)                       errors.push('shares-granted');
  if (!vestingYears || vestingYears < 1 || vestingYears > 50) errors.push('vesting-years');
  if (isNaN(annualGrowth) || annualGrowth < 0)           errors.push('annual-growth');
  if (isNaN(taxRatePct)   || taxRatePct < 0 || taxRatePct > 100) errors.push('tax-rate');

  const inputs = {
    equityType,
    currentPrice,
    strikePrice,
    sharesGranted: shares,
    vestingYears,
    annualGrowth,
    taxRate: taxRatePct / 100,
  };

  return { inputs, errors };
}

/** Main calculate function — triggered by button click */
function calculate() {
  clearErrors();
  const { inputs, errors } = readInputs();

  if (errors.length) {
    errors.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('error');
    });
    document.getElementById(errors[0])?.focus();
    return;
  }

  /* Push history snapshot BEFORE mutating state (captures previous state for undo) */
  pushCalcHistory('Calculate');

  state.lastInputs = inputs;

  /* Calculate all three scenarios */
  ['conservative', 'moderate', 'aggressive'].forEach(sc => {
    const rate   = scenarioGrowth(inputs.annualGrowth, sc);
    const result = calcScenario(inputs, rate);
    state.data[sc] = result;
  });

  /* Show UI */
  document.getElementById('results-placeholder').style.display = 'none';
  document.getElementById('results-content').style.display     = 'block';
  document.getElementById('table-section').style.display       = 'block';

  /* Badge label */
  const labels = { rsu: 'RSU', options: 'Options', esop: 'ESOP' };
  document.getElementById('result-equity-type').textContent = labels[inputs.equityType] || inputs.equityType.toUpperCase();

  /* Set print meta */
  const printMeta = document.getElementById('print-meta');
  if (printMeta) {
    const d = new Date();
    printMeta.textContent = `Generated: ${d.toLocaleDateString()} | Type: ${labels[inputs.equityType]} | Shares: ${fmtNum(inputs.sharesGranted)} | Growth: ${inputs.annualGrowth}% | Tax: ${(inputs.taxRate * 100)}%`;
  }

  displayScenario(state.activeScenario);
  drawChart();

  /* Auto-save draft */
  autosaveCalcDraft();
}

/** Render results for a given scenario */
function displayScenario(scenario) {
  state.activeScenario = scenario;
  const { totals, yearlyData } = state.data[scenario];

  setText('result-gross',      fmtCurrency(totals.totalPreTax));
  setText('result-tax',        fmtCurrency(totals.totalTax));
  setText('result-net',        fmtCurrency(totals.totalNet));
  setText('result-multiplier', totals.multiplier.toFixed(2) + '×');

  renderTable(yearlyData, totals);
}

/** Render year-by-year table */
function renderTable(yearlyData, totals) {
  const tbody = document.getElementById('table-body');
  const tfoot = document.getElementById('table-foot');
  if (!tbody || !tfoot) return;

  tbody.innerHTML = '';
  tfoot.innerHTML = '';

  yearlyData.forEach(row => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>Year ${row.year}</strong></td>
      <td>${fmtNum(row.sharesVesting, 2)}</td>
      <td>$${row.projectedPrice.toFixed(2)}</td>
      <td>${fmtCurrency(row.preTaxValue)}</td>
      <td class="td-negative">${fmtCurrency(row.taxAmount)}</td>
      <td class="td-positive">${fmtCurrency(row.netValue)}</td>
    `;
    tbody.appendChild(tr);
  });

  const tfRow = document.createElement('tr');
  tfRow.innerHTML = `
    <td colspan="3"><strong>Total (all years)</strong></td>
    <td><strong>${fmtCurrency(totals.totalPreTax)}</strong></td>
    <td><strong class="td-negative">${fmtCurrency(totals.totalTax)}</strong></td>
    <td><strong class="td-positive">${fmtCurrency(totals.totalNet)}</strong></td>
  `;
  tfoot.appendChild(tfRow);
}

/* ---- Scenario toggle buttons ---- */
document.querySelectorAll('.scenario-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.scenario-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    if (state.lastInputs) {
      displayScenario(btn.dataset.scenario);
      drawChart();
    }
  });
});

/* ---- Calculate button ---- */
const calcBtn = document.getElementById('calc-btn');
if (calcBtn) calcBtn.addEventListener('click', calculate);

/* ---- Enter key triggers calculate ---- */
document.querySelectorAll('.form-input').forEach(el => {
  el.addEventListener('keydown', e => { if (e.key === 'Enter') calculate(); });
});

/* ============================================
   CANVAS CHART
   ============================================ */

function drawChart() {
  const canvas = document.getElementById('growth-chart');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;

  /* HiDPI sizing */
  const W = canvas.clientWidth || canvas.offsetWidth || 600;
  const H = 200;
  canvas.width  = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

  /* Layout constants */
  const PAD_T = 16, PAD_B = 36, PAD_L = 72, PAD_R = 16;
  const CW = W - PAD_L - PAD_R;
  const CH = H - PAD_T - PAD_B;

  ctx.clearRect(0, 0, W, H);

  const SCENARIOS = ['conservative', 'moderate', 'aggressive'];
  const COLORS = {
    conservative: '#94a3b8',
    moderate:     '#2563eb',
    aggressive:   '#10b981',
  };
  const DASHES = {
    conservative: [5, 4],
    moderate:     [],
    aggressive:   [2, 0],
  };

  /* Find Y-axis max across all scenarios */
  let maxVal = 0;
  SCENARIOS.forEach(sc => {
    (state.data[sc].yearlyData || []).forEach(d => {
      if (d.cumNet > maxVal) maxVal = d.cumNet;
    });
  });
  if (maxVal === 0) return;

  const years = (state.data.moderate.yearlyData || []).length;
  if (years === 0) return;

  /* Round max up nicely */
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  maxVal = Math.ceil(maxVal / magnitude) * magnitude;

  /* Grid lines & Y labels */
  const GRID_LINES = 4;
  ctx.lineWidth = 1;
  for (let i = 0; i <= GRID_LINES; i++) {
    const y   = PAD_T + CH - (i / GRID_LINES) * CH;
    const val = (i / GRID_LINES) * maxVal;

    ctx.strokeStyle = 'rgba(0,0,0,0.06)';
    ctx.beginPath();
    ctx.moveTo(PAD_L, y);
    ctx.lineTo(PAD_L + CW, y);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = `11px Inter, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(fmtAxisVal(val), PAD_L - 8, y + 4);
  }

  /* X axis labels */
  ctx.fillStyle = '#94a3b8';
  ctx.font = '11px Inter, sans-serif';
  ctx.textAlign = 'center';
  for (let y = 1; y <= years; y++) {
    const x = PAD_L + ((y - 1) / Math.max(years - 1, 1)) * CW;
    ctx.fillText('Yr ' + y, x, H - PAD_B + 16);
  }

  /* X axis base line */
  ctx.strokeStyle = 'rgba(0,0,0,0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD_L, PAD_T + CH);
  ctx.lineTo(PAD_L + CW, PAD_T + CH);
  ctx.stroke();

  /* Draw lines */
  SCENARIOS.forEach(sc => {
    const data = state.data[sc].yearlyData || [];
    if (!data.length) return;

    ctx.setLineDash(DASHES[sc]);
    ctx.lineWidth   = sc === 'moderate' ? 2.5 : 1.8;
    ctx.strokeStyle = COLORS[sc];
    ctx.lineJoin    = 'round';

    ctx.beginPath();
    data.forEach((d, i) => {
      const x = PAD_L + (i / Math.max(data.length - 1, 1)) * CW;
      const y = PAD_T + CH - (d.cumNet / maxVal) * CH;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();

    /* Dots for active scenario only */
    if (sc === state.activeScenario) {
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS[sc];
      data.forEach((d, i) => {
        const x = PAD_L + (i / Math.max(data.length - 1, 1)) * CW;
        const y = PAD_T + CH - (d.cumNet / maxVal) * CH;
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  });

  ctx.setLineDash([]);
}

/* Redraw chart on resize */
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.lastInputs) drawChart();
  }, 180);
}, { passive: true });

/* ============================================
   EXPORTS  (PDF · CSV · Excel)
   ============================================ */

/* ---- Shared helpers ---- */

const EQUITY_LABELS = { rsu: 'RSU (Restricted Stock Unit)', options: 'Stock Options', esop: 'ESOP' };

function _exportSetLoading(btnId, loading, defaultLabel) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.disabled  = loading;
  btn.textContent = loading ? '⏳ Generating…' : defaultLabel;
}

function _downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function _buildBreakdownRows() {
  const { yearlyData } = state.data[state.activeScenario];
  return yearlyData.map(r => [
    'Year ' + r.year,
    fmtNum(r.sharesVesting, 2),
    '$' + r.projectedPrice.toFixed(2),
    fmtCurrency(r.preTaxValue),
    fmtCurrency(r.taxAmount),
    fmtCurrency(r.netValue),
  ]);
}

function _scenarioLabel(sc) {
  return sc.charAt(0).toUpperCase() + sc.slice(1);
}

/* ---- PDF Export ---- */
function exportPDF() {
  if (!state.lastInputs) { showCalcToast('Calculate first before exporting'); return; }
  _exportSetLoading('export-pdf-btn', true, '⬇ Export PDF');

  try {
    const { jsPDF } = window.jspdf;
    if (!jsPDF) throw new Error('jsPDF not loaded');

    const doc     = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
    const PAGE_W  = doc.internal.pageSize.getWidth();
    const inputs  = state.lastInputs;
    const sc      = state.activeScenario;
    const { yearlyData, totals } = state.data[sc];

    const C_BLUE  = [37, 99, 235];
    const C_DARK  = [15, 23, 42];
    const C_GREY  = [100, 116, 139];
    const C_GREEN = [16, 185, 129];
    const C_WHITE = [255, 255, 255];

    /* ---------- Header band ---------- */
    doc.setFillColor(...C_BLUE);
    doc.rect(0, 0, PAGE_W, 72, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.setTextColor(...C_WHITE);
    doc.text('Equity Value Report', 40, 36);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(200, 220, 255);
    const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    doc.text(`Generated ${dateStr}  ·  Scenario: ${_scenarioLabel(sc)}  ·  IncentiveCalc`, 40, 54);

    let curY = 96;

    /* ---------- Section helper ---------- */
    function sectionTitle(label) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...C_DARK);
      doc.text(label, 40, curY);
      curY += 14;
    }

    /* ---------- Inputs ---------- */
    sectionTitle('Calculation Inputs');

    const inputRows = [
      ['Equity Type',          EQUITY_LABELS[inputs.equityType] || inputs.equityType.toUpperCase()],
      ['Current Share Price',  '$' + inputs.currentPrice.toFixed(2)],
      ['Shares Granted',       fmtNum(inputs.sharesGranted)],
      ['Vesting Period',       inputs.vestingYears + ' years'],
      ['Annual Growth Rate',   inputs.annualGrowth + '%'],
      ['Tax Rate',             (inputs.taxRate * 100).toFixed(1) + '%'],
    ];
    if (inputs.equityType === 'options') {
      inputRows.splice(2, 0, ['Strike Price', '$' + inputs.strikePrice.toFixed(2)]);
    }

    doc.autoTable({
      startY: curY,
      body: inputRows,
      theme: 'plain',
      styles: { font: 'helvetica', fontSize: 9.5, cellPadding: { top: 5, bottom: 5, left: 0, right: 8 }, textColor: C_DARK },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 170, textColor: C_GREY },
        1: { cellWidth: 200 },
      },
      margin: { left: 40, right: 40 },
    });

    curY = doc.lastAutoTable.finalY + 22;

    /* ---------- Summary ---------- */
    sectionTitle('Summary Results');

    doc.autoTable({
      startY: curY,
      head: [['Metric', 'Value']],
      body: [
        ['Total Before Tax',           fmtCurrency(totals.totalPreTax)],
        ['Estimated Tax',              fmtCurrency(totals.totalTax)],
        ['Total After Tax (Take-Home)', fmtCurrency(totals.totalNet)],
        ['Growth Multiplier',          totals.multiplier.toFixed(2) + '×'],
      ],
      theme: 'grid',
      headStyles: { fillColor: C_BLUE, textColor: C_WHITE, fontStyle: 'bold', fontSize: 9, halign: 'left' },
      styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 6, textColor: C_DARK },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 250 },
        1: { halign: 'right', textColor: C_DARK },
      },
      didDrawCell(data) {
        if (data.section === 'body' && data.row.index === 2 && data.column.index === 1) {
          doc.setTextColor(...C_GREEN);
        }
      },
      margin: { left: 40, right: 40 },
    });

    curY = doc.lastAutoTable.finalY + 22;

    /* ---------- Year-by-Year table ---------- */
    sectionTitle(`Year-by-Year Breakdown — ${_scenarioLabel(sc)} Scenario`);

    doc.autoTable({
      startY: curY,
      head: [['Year', 'Shares\nVesting', 'Share Price', 'Pre-Tax Value', 'Tax Amount', 'Net Value']],
      body: yearlyData.map(r => [
        'Year ' + r.year,
        fmtNum(r.sharesVesting, 2),
        '$' + r.projectedPrice.toFixed(2),
        fmtCurrency(r.preTaxValue),
        fmtCurrency(r.taxAmount),
        fmtCurrency(r.netValue),
      ]),
      foot: [['Total (all years)', '', '', fmtCurrency(totals.totalPreTax), fmtCurrency(totals.totalTax), fmtCurrency(totals.totalNet)]],
      theme: 'striped',
      headStyles: { fillColor: C_BLUE, textColor: C_WHITE, fontStyle: 'bold', fontSize: 8.5 },
      footStyles: { fillColor: [241, 245, 249], textColor: C_DARK, fontStyle: 'bold', fontSize: 8.5 },
      styles: { font: 'helvetica', fontSize: 9, cellPadding: 5, textColor: C_DARK },
      columnStyles: {
        0: { fontStyle: 'bold' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
      },
      didDrawCell(data) {
        if (data.section === 'body' && data.column.index === 5) {
          doc.setTextColor(...C_GREEN);
        }
      },
      margin: { left: 40, right: 40 },
    });

    /* ---------- All-scenario comparison ---------- */
    const refData = state.data.moderate.yearlyData;
    if (refData.length > 0) {
      /* Check if it fits on the current page, else new page */
      if (doc.lastAutoTable.finalY > doc.internal.pageSize.getHeight() - 160) {
        doc.addPage();
        curY = 50;
      } else {
        curY = doc.lastAutoTable.finalY + 22;
      }

      sectionTitle('Scenario Comparison — Cumulative After-Tax Net Value');

      doc.autoTable({
        startY: curY,
        head: [['Year', 'Conservative', 'Moderate', 'Aggressive']],
        body: refData.map((_, i) => [
          'Year ' + (i + 1),
          fmtCurrency(state.data.conservative.yearlyData[i]?.cumNet ?? 0),
          fmtCurrency(state.data.moderate.yearlyData[i]?.cumNet ?? 0),
          fmtCurrency(state.data.aggressive.yearlyData[i]?.cumNet ?? 0),
        ]),
        theme: 'striped',
        headStyles: { fillColor: C_BLUE, textColor: C_WHITE, fontStyle: 'bold', fontSize: 8.5 },
        styles: { font: 'helvetica', fontSize: 9, cellPadding: 5 },
        columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
        margin: { left: 40, right: 40 },
      });
    }

    /* ---------- Footer on every page ---------- */
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...C_GREY);
      const footerY = doc.internal.pageSize.getHeight() - 18;
      doc.text('IncentiveCalc  ·  For informational purposes only. Not financial advice.', 40, footerY);
      doc.text(`Page ${p} of ${totalPages}`, PAGE_W - 40, footerY, { align: 'right' });
    }

    doc.save('share-incentive-report.pdf');
    showCalcToast('PDF downloaded');
  } catch (err) {
    console.error('[exportPDF]', err);
    showCalcToast('PDF export failed — please try again');
  } finally {
    _exportSetLoading('export-pdf-btn', false, '⬇ Export PDF');
  }
}

/* ---- CSV Export ---- */
function exportCSV() {
  if (!state.lastInputs) { showCalcToast('Calculate first before exporting'); return; }
  _exportSetLoading('export-csv-btn', true, '⬇ Export CSV');

  try {
    const inputs  = state.lastInputs;
    const sc      = state.activeScenario;
    const { yearlyData, totals } = state.data[sc];

    function csvCell(v) {
      const s = v == null ? '' : String(v);
      return (s.includes(',') || s.includes('"') || s.includes('\n')) ? `"${s.replace(/"/g, '""')}"` : s;
    }
    function row(...cells) { return cells.map(csvCell).join(','); }

    const lines = [
      row('EQUITY VALUE REPORT — IncentiveCalc'),
      row('Generated', new Date().toLocaleDateString()),
      row('Scenario', _scenarioLabel(sc)),
      '',
      row('INPUTS'),
      row('Equity Type', EQUITY_LABELS[inputs.equityType] || inputs.equityType.toUpperCase()),
      row('Current Share Price', '$' + inputs.currentPrice.toFixed(2)),
      ...(inputs.equityType === 'options' ? [row('Strike Price', '$' + inputs.strikePrice.toFixed(2))] : []),
      row('Shares Granted', inputs.sharesGranted),
      row('Vesting Period', inputs.vestingYears + ' years'),
      row('Annual Growth Rate', inputs.annualGrowth + '%'),
      row('Tax Rate', (inputs.taxRate * 100).toFixed(1) + '%'),
      '',
      row('SUMMARY RESULTS'),
      row('Total Before Tax',            totals.totalPreTax.toFixed(2)),
      row('Estimated Tax',               totals.totalTax.toFixed(2)),
      row('Total After Tax',             totals.totalNet.toFixed(2)),
      row('Growth Multiplier',           totals.multiplier.toFixed(4) + 'x'),
      '',
      row('YEAR-BY-YEAR BREAKDOWN', '', '', '', '', '', '', '', ''),
      row('Year', 'Shares Vesting', 'Projected Share Price', 'Pre-Tax Value', 'Tax Amount', 'Net Value', 'Cumulative Pre-Tax', 'Cumulative Tax', 'Cumulative Net'),
      ...yearlyData.map(r => row(
        'Year ' + r.year,
        r.sharesVesting.toFixed(2),
        r.projectedPrice.toFixed(4),
        r.preTaxValue.toFixed(2),
        r.taxAmount.toFixed(2),
        r.netValue.toFixed(2),
        r.cumPreTax.toFixed(2),
        r.cumTax.toFixed(2),
        r.cumNet.toFixed(2),
      )),
      row('TOTAL', '', '', totals.totalPreTax.toFixed(2), totals.totalTax.toFixed(2), totals.totalNet.toFixed(2), '', '', ''),
      '',
      row('SCENARIO COMPARISON — Cumulative Net Value'),
      row('Year', 'Conservative', 'Moderate', 'Aggressive'),
      ...state.data.moderate.yearlyData.map((_, i) => row(
        'Year ' + (i + 1),
        (state.data.conservative.yearlyData[i]?.cumNet ?? 0).toFixed(2),
        (state.data.moderate.yearlyData[i]?.cumNet ?? 0).toFixed(2),
        (state.data.aggressive.yearlyData[i]?.cumNet ?? 0).toFixed(2),
      )),
    ];

    _downloadBlob(lines.join('\n'), 'share-incentive-report.csv', 'text/csv;charset=utf-8;');
    showCalcToast('CSV downloaded');
  } catch (err) {
    console.error('[exportCSV]', err);
    showCalcToast('CSV export failed — please try again');
  } finally {
    _exportSetLoading('export-csv-btn', false, '⬇ Export CSV');
  }
}

/* ---- Excel Export ---- */
function exportExcel() {
  if (!state.lastInputs) { showCalcToast('Calculate first before exporting'); return; }
  if (!window.XLSX) { showCalcToast('Excel library not loaded yet — try again in a moment'); return; }
  _exportSetLoading('export-xlsx-btn', true, '⬇ Export Excel');

  try {
    const inputs  = state.lastInputs;
    const sc      = state.activeScenario;
    const { yearlyData, totals } = state.data[sc];
    const wb = XLSX.utils.book_new();

    /* --- Sheet 1: Summary --- */
    const summaryAoa = [
      ['Equity Value Report', ''],
      ['Generated', new Date().toLocaleDateString()],
      ['Active Scenario', _scenarioLabel(sc)],
      ['', ''],
      ['INPUTS', ''],
      ['Equity Type', EQUITY_LABELS[inputs.equityType] || inputs.equityType.toUpperCase()],
      ['Current Share Price', inputs.currentPrice],
      ...(inputs.equityType === 'options' ? [['Strike Price', inputs.strikePrice]] : []),
      ['Shares Granted', inputs.sharesGranted],
      ['Vesting Period (years)', inputs.vestingYears],
      ['Annual Growth Rate (%)', inputs.annualGrowth],
      ['Tax Rate (%)', inputs.taxRate * 100],
      ['', ''],
      ['SUMMARY RESULTS', ''],
      ['Total Before Tax', totals.totalPreTax],
      ['Estimated Tax', totals.totalTax],
      ['Total After Tax (Take-Home)', totals.totalNet],
      ['Growth Multiplier', totals.multiplier],
    ];
    const ws1 = XLSX.utils.aoa_to_sheet(summaryAoa);
    ws1['!cols'] = [{ wch: 30 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(wb, ws1, 'Summary');

    /* --- Sheet 2: Year-by-Year --- */
    const breakdownHeaders = ['Year', 'Shares Vesting', 'Projected Share Price ($)', 'Pre-Tax Value ($)', 'Tax Amount ($)', 'Net Value ($)', 'Cumulative Pre-Tax ($)', 'Cumulative Tax ($)', 'Cumulative Net ($)'];
    const breakdownRows = yearlyData.map(r => [
      'Year ' + r.year, r.sharesVesting, r.projectedPrice,
      r.preTaxValue, r.taxAmount, r.netValue,
      r.cumPreTax, r.cumTax, r.cumNet,
    ]);
    const totalRowXlsx = ['TOTAL', '', '', totals.totalPreTax, totals.totalTax, totals.totalNet, '', '', ''];

    const ws2 = XLSX.utils.aoa_to_sheet([breakdownHeaders, ...breakdownRows, totalRowXlsx]);
    ws2['!cols'] = [{ wch: 10 }, { wch: 16 }, { wch: 24 }, { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 22 }, { wch: 20 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, ws2, 'Year-by-Year');

    /* --- Sheet 3: All Scenarios --- */
    const refYears = state.data.moderate.yearlyData.length;
    if (refYears > 0) {
      const scenHeaders = ['Year', 'Conservative Net ($)', 'Conservative Cum. Net ($)', 'Moderate Net ($)', 'Moderate Cum. Net ($)', 'Aggressive Net ($)', 'Aggressive Cum. Net ($)'];
      const scenRows = Array.from({ length: refYears }, (_, i) => [
        'Year ' + (i + 1),
        state.data.conservative.yearlyData[i]?.netValue   ?? 0,
        state.data.conservative.yearlyData[i]?.cumNet     ?? 0,
        state.data.moderate.yearlyData[i]?.netValue       ?? 0,
        state.data.moderate.yearlyData[i]?.cumNet         ?? 0,
        state.data.aggressive.yearlyData[i]?.netValue     ?? 0,
        state.data.aggressive.yearlyData[i]?.cumNet       ?? 0,
      ]);
      const ws3 = XLSX.utils.aoa_to_sheet([scenHeaders, ...scenRows]);
      ws3['!cols'] = Array(7).fill({ wch: 24 });
      ws3['!cols'][0] = { wch: 10 };
      XLSX.utils.book_append_sheet(wb, ws3, 'All Scenarios');
    }

    XLSX.writeFile(wb, 'share-incentive-report.xlsx');
    showCalcToast('Excel file downloaded');
  } catch (err) {
    console.error('[exportExcel]', err);
    showCalcToast('Excel export failed — please try again');
  } finally {
    _exportSetLoading('export-xlsx-btn', false, '⬇ Export Excel');
  }
}

/* ---- Wire export buttons ---- */
document.getElementById('export-pdf-btn')?.addEventListener('click', exportPDF);
document.getElementById('export-csv-btn')?.addEventListener('click', exportCSV);
document.getElementById('export-xlsx-btn')?.addEventListener('click', exportExcel);

/* ============================================
   SAVE / UNDO — Supabase + in-memory Storage
   ============================================ */

/* ---- Lightweight toast ---- */
function showCalcToast(msg) {
  const toast = document.getElementById('calc-toast');
  const msgEl = document.getElementById('calc-toast-msg');
  if (!toast) return;
  if (msgEl) msgEl.textContent = msg;
  toast.style.display = 'block';
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { toast.style.display = 'none'; }, 3000);
}

/* ---- Capture current calculator state ---- */
function captureCalcState() {
  if (!state.lastInputs) return null;
  return {
    inputs:   state.lastInputs,
    scenario: state.activeScenario,
    data:     state.data,
    ts:       Date.now(),
  };
}

/* ---- History stack (in-memory, per-tab session) ---- */
const calcHistory = { stack: [], cursor: -1 };

function pushCalcHistory(label) {
  const snap = captureCalcState();
  if (!snap) return;
  /* Trim redo branch */
  if (calcHistory.cursor < calcHistory.stack.length - 1) {
    calcHistory.stack = calcHistory.stack.slice(0, calcHistory.cursor + 1);
  }
  calcHistory.stack.push({ label, snap });
  if (calcHistory.stack.length > 30) calcHistory.stack.shift();
  calcHistory.cursor = calcHistory.stack.length - 1;
  _refreshUndoBtn();
}

function undoCalc() {
  if (calcHistory.cursor <= 0) return;
  calcHistory.cursor--;
  const { snap } = calcHistory.stack[calcHistory.cursor];
  _restoreCalcState(snap);
  showCalcToast('Undone');
  _refreshUndoBtn();
}

function _restoreCalcState(snap) {
  if (!snap || !snap.inputs) return;
  state.lastInputs    = snap.inputs;
  state.activeScenario = snap.scenario;
  state.data          = snap.data;
  displayScenario(state.activeScenario);
  drawChart();
  document.getElementById('results-placeholder').style.display = 'none';
  document.getElementById('results-content').style.display     = 'block';
  document.getElementById('table-section').style.display       = 'block';
}

function _refreshUndoBtn() {
  const btn = document.getElementById('btn-undo-calc');
  if (btn) btn.disabled = calcHistory.cursor <= 0;
}

/* ---- Auto-save draft to sessionStorage (ephemeral, within-tab only) ---- */
function autosaveCalcDraft() {
  const snap = captureCalcState();
  if (!snap) return;
  try {
    sessionStorage.setItem('equitycalc_calc_draft', JSON.stringify(snap));
  } catch (_) {}
}

/* ---- Restore draft — called after Auth.init() so Storage is hydrated ---- */
function restoreCalcDraft() {
  try {
    const raw = sessionStorage.getItem('equitycalc_calc_draft');
    if (!raw) return;
    const snap = JSON.parse(raw);
    if (snap.inputs) {
      const i = snap.inputs;
      const set = (id, v) => { const el = document.getElementById(id); if (el && v != null) el.value = v; };
      set('equity-type',    i.equityType);
      set('current-price',  i.currentPrice);
      set('strike-price',   i.strikePrice);
      set('shares-granted', i.sharesGranted);
      set('vesting-years',  i.vestingYears);
      set('annual-growth',  i.annualGrowth);
      set('tax-rate',       i.taxRate * 100);
      if (equityTypeEl) updateStrikeVisibility();
    }
  } catch (_) {}
}

/* ---- Save modal ---- */
function openSaveCalcModal() {
  const snap = captureCalcState();
  if (!snap) { showCalcToast('Calculate first before saving'); return; }
  const overlay = document.getElementById('save-modal-overlay');
  if (overlay) {
    overlay.style.display = 'flex';
    const nameInput = document.getElementById('save-modal-name');
    if (nameInput) {
      nameInput.value = 'Calculation ' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      setTimeout(() => nameInput.select(), 50);
    }
  }
}

function closeSaveCalcModal() {
  const overlay = document.getElementById('save-modal-overlay');
  if (overlay) overlay.style.display = 'none';
}

function confirmSaveCalc() {
  const name = (document.getElementById('save-modal-name')?.value || '').trim();
  const tags = (document.getElementById('save-modal-tags')?.value || '')
    .split(',').map(t => t.trim()).filter(Boolean);
  if (!name) {
    document.getElementById('save-modal-name')?.classList.add('error');
    return;
  }
  const snap = captureCalcState();
  if (!snap) return;

  /* Storage.saveCalc writes to in-memory state AND fire-and-forget syncs to
     Supabase (via DB.saveCalcSession) when the user is authenticated. */
  if (typeof Storage !== 'undefined') {
    Storage.saveCalc(name, tags, { calcSnap: snap });
  }

  closeSaveCalcModal();
  showCalcToast('Saved: ' + name);
}

/* ---- Save modal wiring (used by Dashboard saved-calculations panel) ---- */
document.getElementById('save-modal-close')?.addEventListener('click', closeSaveCalcModal);
document.getElementById('save-modal-cancel')?.addEventListener('click', closeSaveCalcModal);
document.getElementById('save-modal-confirm')?.addEventListener('click', confirmSaveCalc);
document.getElementById('save-modal-overlay')?.addEventListener('click', function (e) {
  if (e.target === e.currentTarget) closeSaveCalcModal();
});

/* ---- Keyboard shortcuts ---- */
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); exportPDF(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undoCalc(); }
});

/* ---- Auth init + draft restore for calculator page ---- */
document.addEventListener('DOMContentLoaded', async function () {
  try {
    if (typeof Auth !== 'undefined') await Auth.init();
    /* Auth.init() calls DB.loadAllUserData() which hydrates Storage
       in-memory state — no manual localStorage writes needed. */
    restoreCalcDraft();
  } catch (err) {
    console.error('[script] init error:', err);
  }
});

/* ============================================
   EDUCATION TABS
   ============================================ */
document.querySelectorAll('.edu-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.edu-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.edu-panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    const panel = document.getElementById('tab-' + tab.dataset.tab);
    if (panel) panel.classList.add('active');
  });
});

/* ============================================
   FAQ ACCORDION
   ============================================ */
document.querySelectorAll('.faq-question').forEach(btn => {
  btn.addEventListener('click', () => {
    const item   = btn.closest('.faq-item');
    const isOpen = item.classList.contains('open');

    /* Close all */
    document.querySelectorAll('.faq-item').forEach(i => {
      i.classList.remove('open');
      i.querySelector('.faq-answer').style.maxHeight = '0';
    });

    /* Open if wasn't open */
    if (!isOpen) {
      item.classList.add('open');
      const answer = item.querySelector('.faq-answer');
      answer.style.maxHeight = answer.scrollHeight + 'px';
    }
  });
});

/* ============================================
   CONTACT FORM
   ============================================ */
const contactForm = document.getElementById('contact-form');
if (contactForm) {
  contactForm.addEventListener('submit', e => {
    e.preventDefault();
    clearErrors();

    const name    = document.getElementById('cf-name');
    const email   = document.getElementById('cf-email');
    const message = document.getElementById('cf-message');
    const errors  = [];

    if (!name?.value.trim())                     errors.push('cf-name');
    if (!email?.value.trim() || !/\S+@\S+\.\S+/.test(email.value)) errors.push('cf-email');
    if (!message?.value.trim())                  errors.push('cf-message');

    if (errors.length) {
      errors.forEach(id => document.getElementById(id)?.classList.add('error'));
      return;
    }

    const success = document.getElementById('form-success');
    if (success) {
      success.style.display = 'block';
      contactForm.reset();
      setTimeout(() => { success.style.display = 'none'; }, 6000);
    }
  });
}

/* ============================================
   HELPERS
   ============================================ */

function fmtCurrency(val) {
  if (Math.abs(val) >= 1_000_000) {
    return '$' + (val / 1_000_000).toFixed(2) + 'M';
  }
  if (Math.abs(val) >= 1_000) {
    return '$' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return '$' + val.toFixed(2);
}

function fmtNum(val, decimals = 0) {
  return val.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function fmtAxisVal(val) {
  if (val >= 1_000_000) return '$' + (val / 1_000_000).toFixed(1) + 'M';
  if (val >= 1_000)     return '$' + (val / 1_000).toFixed(0) + 'K';
  return '$' + val.toFixed(0);
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function clearErrors() {
  document.querySelectorAll('.form-input.error, .form-select.error').forEach(el => el.classList.remove('error'));
}
