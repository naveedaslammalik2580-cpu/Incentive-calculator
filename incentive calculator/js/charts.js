/* ============================================
   EQUITYCALC HUB — charts.js
   Chart.js wrappers for all dashboard charts
   ============================================ */
'use strict';

window.Charts = (function () {

  /* Registry of active Chart.js instances (to destroy before re-render) */
  const _registry = {};

  /* Shared colour palette */
  const COLORS = {
    blue:     '#2563eb',
    green:    '#10b981',
    purple:   '#8b5cf6',
    orange:   '#f97316',
    red:      '#ef4444',
    yellow:   '#f59e0b',
    cyan:     '#06b6d4',
    slate:    '#94a3b8',
    indigo:   '#6366f1',
    rose:     '#f43f5e',
  };

  const PALETTE = Object.values(COLORS);

  const GRID_COLOR  = 'rgba(0,0,0,0.06)';
  const FONT_FAMILY = "'Inter', -apple-system, sans-serif";

  /* Shared default options */
  function _basePlugins(title) {
    return {
      legend: {
        display: true,
        position: 'bottom',
        labels: {
          font: { family: FONT_FAMILY, size: 11, weight: '500' },
          color: '#64748b',
          padding: 14,
          usePointStyle: true,
          pointStyleWidth: 8,
        },
      },
      tooltip: {
        backgroundColor: 'rgba(15,23,42,0.92)',
        titleFont: { family: FONT_FAMILY, size: 12, weight: '700' },
        bodyFont:  { family: FONT_FAMILY, size: 11 },
        padding: 12,
        cornerRadius: 8,
        callbacks: {
          label: function (ctx) {
            const v = ctx.parsed.y != null ? ctx.parsed.y : ctx.parsed;
            if (typeof v === 'number') {
              return ' ' + Utils.fmtCurrency(v);
            }
            return ' ' + v;
          },
        },
      },
      title: title ? {
        display: true,
        text: title,
        font: { family: FONT_FAMILY, size: 13, weight: '700' },
        color: '#0f172a',
        padding: { bottom: 12 },
      } : { display: false },
    };
  }

  function _baseScales(yLabel) {
    return {
      x: {
        grid:  { color: GRID_COLOR, drawBorder: false },
        ticks: { font: { family: FONT_FAMILY, size: 11 }, color: '#94a3b8' },
      },
      y: {
        grid:  { color: GRID_COLOR, drawBorder: false },
        ticks: {
          font: { family: FONT_FAMILY, size: 11 },
          color: '#94a3b8',
          callback: function (v) { return Utils.fmtCurrency(v, true); },
        },
        title: yLabel ? {
          display: true, text: yLabel,
          font: { family: FONT_FAMILY, size: 11 }, color: '#94a3b8',
        } : { display: false },
      },
    };
  }

  /* Destroy + recreate a chart */
  function _make(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas) return null;
    if (_registry[id]) { _registry[id].destroy(); delete _registry[id]; }
    const chart = new Chart(canvas.getContext('2d'), config);
    _registry[id] = chart;
    return chart;
  }

  /* ---- 1. Portfolio Growth Line Chart ---- */
  function renderPortfolioGrowth(canvasId, grants, yearsRange) {
    yearsRange = yearsRange || 4;
    const labels = [];
    for (var y = 0; y <= yearsRange; y++) labels.push(y === 0 ? 'Now' : 'Yr ' + y);

    const datasets = grants.slice(0, 5).map(function (g, i) {
      const data = [Utils.calcGrantValue(g)];
      for (var yr = 1; yr <= yearsRange; yr++) {
        data.push(Utils.projectGrantValue(g, yr, g.annualGrowth));
      }
      return {
        label: g.title,
        data:  data,
        borderColor: PALETTE[i % PALETTE.length],
        backgroundColor: PALETTE[i % PALETTE.length] + '18',
        borderWidth: 2.5,
        tension: 0.35,
        fill: true,
        pointRadius: 4,
        pointHoverRadius: 6,
      };
    });

    /* Add a "Total Portfolio" line */
    const totalData = Array.from({ length: yearsRange + 1 }, function (_, yr) {
      return grants.reduce(function (sum, g) {
        return sum + (yr === 0 ? Utils.calcGrantValue(g) : Utils.projectGrantValue(g, yr, g.annualGrowth));
      }, 0);
    });
    datasets.push({
      label: 'Total Portfolio',
      data: totalData,
      borderColor: COLORS.blue,
      backgroundColor: COLORS.blue + '10',
      borderWidth: 3,
      borderDash: [6, 3],
      tension: 0.35,
      fill: false,
      pointRadius: 5,
      pointHoverRadius: 7,
    });

    return _make(canvasId, {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: true,
        plugins: _basePlugins(),
        scales: _baseScales('Projected Value (USD)'),
        interaction: { mode: 'index', intersect: false },
        animation: { duration: 500, easing: 'easeInOutQuart' },
      },
    });
  }

  /* ---- 2. Grant Distribution Pie Chart ---- */
  function renderGrantDistribution(canvasId, grants) {
    const labels = grants.map(function (g) { return g.title; });
    const data   = grants.map(function (g) { return Utils.calcGrantValue(g); });

    return _make(canvasId, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: data,
          backgroundColor: PALETTE.slice(0, grants.length),
          borderWidth: 3,
          borderColor: '#ffffff',
          hoverBorderColor: '#fff',
          hoverOffset: 8,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: true,
        cutout: '60%',
        plugins: Object.assign(_basePlugins(), {
          tooltip: {
            backgroundColor: 'rgba(15,23,42,0.92)',
            titleFont: { family: FONT_FAMILY, size: 12, weight: '700' },
            bodyFont:  { family: FONT_FAMILY, size: 11 },
            padding: 12,
            cornerRadius: 8,
            callbacks: {
              label: function (ctx) {
                const total = ctx.dataset.data.reduce(function (a, b) { return a + b; }, 0);
                const pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : '0';
                return ' ' + Utils.fmtCurrency(ctx.parsed) + ' (' + pct + '%)';
              },
            },
          },
        }),
        animation: { animateRotate: true, duration: 600 },
      },
    });
  }

  /* ---- 3. Vesting Timeline Bar Chart ---- */
  function renderVestingTimeline(canvasId, grants) {
    /* Build year labels up to max vesting years */
    let maxYears = 4;
    grants.forEach(function (g) { if (g.vestingYears > maxYears) maxYears = g.vestingYears; });
    const labels = Array.from({ length: maxYears }, function (_, i) { return 'Year ' + (i + 1); });

    const datasets = grants.slice(0, 5).map(function (g, i) {
      const data = [];
      const sharesPerYear = g.shares / g.vestingYears;
      for (var yr = 1; yr <= maxYears; yr++) {
        if (yr <= g.vestingYears) {
          const price = g.currentPrice * Math.pow(1 + g.annualGrowth / 100, yr);
          data.push(sharesPerYear * price);
        } else {
          data.push(0);
        }
      }
      return {
        label: g.title,
        data:  data,
        backgroundColor: PALETTE[i % PALETTE.length] + 'cc',
        borderColor:     PALETTE[i % PALETTE.length],
        borderWidth: 1.5,
        borderRadius: 4,
        borderSkipped: false,
      };
    });

    return _make(canvasId, {
      type: 'bar',
      data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: true,
        plugins: _basePlugins(),
        scales: Object.assign(_baseScales('Vesting Value (USD)'), {
          x: {
            stacked: true,
            grid: { color: GRID_COLOR },
            ticks: { font: { family: FONT_FAMILY, size: 11 }, color: '#94a3b8' },
          },
          y: {
            stacked: true,
            grid: { color: GRID_COLOR },
            ticks: {
              font: { family: FONT_FAMILY, size: 11 }, color: '#94a3b8',
              callback: function (v) { return Utils.fmtCurrency(v, true); },
            },
          },
        }),
        animation: { duration: 500 },
      },
    });
  }

  /* ---- 4. Compensation Pie Chart ---- */
  function renderCompPie(canvasId, compData) {
    const items = [
      { label: 'Base Salary',   value: compData.baseSalary  || 0, color: COLORS.blue },
      { label: 'Annual Bonus',  value: compData.annualBonus || 0, color: COLORS.green },
      { label: 'Sign-On Bonus', value: compData.signOnBonus || 0, color: COLORS.purple },
      { label: 'Equity',        value: compData.equityValue || 0, color: COLORS.orange },
      { label: 'Other',         value: compData.other       || 0, color: COLORS.slate },
    ].filter(function (i) { return i.value > 0; });

    return _make(canvasId, {
      type: 'doughnut',
      data: {
        labels: items.map(function (i) { return i.label; }),
        datasets: [{
          data: items.map(function (i) { return i.value; }),
          backgroundColor: items.map(function (i) { return i.color + 'dd'; }),
          borderColor: items.map(function (i) { return i.color; }),
          borderWidth: 2,
          hoverOffset: 8,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: true,
        cutout: '58%',
        plugins: Object.assign(_basePlugins(), {
          tooltip: {
            backgroundColor: 'rgba(15,23,42,0.92)',
            titleFont: { family: FONT_FAMILY, size: 12, weight: '700' },
            bodyFont:  { family: FONT_FAMILY, size: 11 },
            padding: 12,
            cornerRadius: 8,
            callbacks: {
              label: function (ctx) {
                const total = ctx.dataset.data.reduce(function (a, b) { return a + b; }, 0);
                const pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : '0';
                return ' ' + Utils.fmtCurrency(ctx.parsed) + ' (' + pct + '%)';
              },
            },
          },
        }),
        animation: { animateRotate: true, duration: 600 },
      },
    });
  }

  /* ---- 5. Compensation Bar Chart (Year 1-4 projection) ---- */
  function renderCompBar(canvasId, compData) {
    const labels = ['Year 1', 'Year 2', 'Year 3', 'Year 4'];
    const base   = compData.baseSalary  || 0;
    const bonus  = compData.annualBonus || 0;
    const equity = compData.equityValue || 0;

    const growthRate = 0.05; /* assume 5% annual raise */

    return _make(canvasId, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Base Salary',
            data: labels.map(function (_, i) { return base * Math.pow(1 + growthRate, i); }),
            backgroundColor: COLORS.blue + 'cc',
            borderColor: COLORS.blue,
            borderWidth: 1.5,
            borderRadius: 4,
          },
          {
            label: 'Bonus',
            data: labels.map(function (_, i) { return bonus * Math.pow(1 + growthRate, i); }),
            backgroundColor: COLORS.green + 'cc',
            borderColor: COLORS.green,
            borderWidth: 1.5,
            borderRadius: 4,
          },
          {
            label: 'Equity',
            data: labels.map(function (_, i) { return equity * Math.pow(1 + 0.1, i); }),
            backgroundColor: COLORS.orange + 'cc',
            borderColor: COLORS.orange,
            borderWidth: 1.5,
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true, maintainAspectRatio: true,
        plugins: _basePlugins(),
        scales: Object.assign({}, _baseScales(), {
          x: {
            stacked: true,
            grid: { display: false },
            ticks: { font: { family: FONT_FAMILY, size: 11 }, color: '#94a3b8' },
          },
          y: {
            stacked: true,
            grid: { color: GRID_COLOR },
            ticks: {
              font: { family: FONT_FAMILY, size: 11 }, color: '#94a3b8',
              callback: function (v) { return Utils.fmtCurrency(v, true); },
            },
          },
        }),
        animation: { duration: 500 },
      },
    });
  }

  /* ---- 6. Scenario Comparison Line Chart ---- */
  function renderScenarioComparison(canvasId, scenarios) {
    let maxYears = 4;
    scenarios.forEach(function (s) { if (s.vestingYears > maxYears) maxYears = s.vestingYears; });

    const labels = [];
    for (var y = 0; y <= maxYears; y++) labels.push(y === 0 ? 'Now' : 'Yr ' + y);

    const scenarioColors = [COLORS.blue, COLORS.green, COLORS.orange, COLORS.purple, COLORS.red];

    const datasets = scenarios.map(function (s, i) {
      const data = [Utils.calcGrantValue({ type: s.type, shares: s.shares, currentPrice: s.currentPrice, strikePrice: s.strikePrice })];
      for (var yr = 1; yr <= maxYears; yr++) {
        data.push(Utils.projectGrantValue(
          { type: s.type, shares: s.shares, currentPrice: s.currentPrice, strikePrice: s.strikePrice },
          yr, s.annualGrowth
        ));
      }
      return {
        label: s.name,
        data:  data,
        borderColor: scenarioColors[i % scenarioColors.length],
        backgroundColor: scenarioColors[i % scenarioColors.length] + '14',
        borderWidth: 2.5,
        tension: 0.35,
        fill: i === 0,
        pointRadius: 4,
        pointHoverRadius: 7,
      };
    });

    return _make(canvasId, {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: true,
        plugins: _basePlugins(),
        scales: _baseScales('Projected Value (USD)'),
        interaction: { mode: 'index', intersect: false },
        animation: { duration: 500 },
      },
    });
  }

  /* ---- Download chart as PNG ---- */
  function downloadChart(canvasId, filename) {
    const chart = _registry[canvasId];
    if (!chart) return;
    const link = document.createElement('a');
    link.href     = chart.canvas.toDataURL('image/png');
    link.download = (filename || canvasId) + '.png';
    link.click();
  }

  /* ---- Update a chart's data in place ---- */
  function updateData(canvasId, newDatasets, newLabels) {
    const chart = _registry[canvasId];
    if (!chart) return;
    if (newLabels) chart.data.labels = newLabels;
    chart.data.datasets = newDatasets;
    chart.update('active');
  }

  /* ---- Destroy a specific chart ---- */
  function destroy(canvasId) {
    if (_registry[canvasId]) {
      _registry[canvasId].destroy();
      delete _registry[canvasId];
    }
  }

  /* ---- Destroy all charts ---- */
  function destroyAll() {
    Object.keys(_registry).forEach(function (id) {
      _registry[id].destroy();
      delete _registry[id];
    });
  }

  return {
    COLORS, PALETTE,
    renderPortfolioGrowth,
    renderGrantDistribution,
    renderVestingTimeline,
    renderCompPie,
    renderCompBar,
    renderScenarioComparison,
    downloadChart,
    updateData,
    destroy,
    destroyAll,
  };
})();
