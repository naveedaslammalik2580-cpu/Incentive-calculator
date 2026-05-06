/* ============================================
   EQUITYCALC HUB — utils.js
   Shared utility functions
   ============================================ */
'use strict';

window.Utils = (function () {

  /* ---- Number / Currency Formatters ---- */

  function fmtCurrency(val, compact) {
    if (val == null || isNaN(val)) return '$0';
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (compact) {
      if (abs >= 1_000_000) return sign + '$' + (abs / 1_000_000).toFixed(1) + 'M';
      if (abs >= 1_000)     return sign + '$' + (abs / 1_000).toFixed(0) + 'K';
      return sign + '$' + abs.toFixed(0);
    }
    if (abs >= 1_000_000) return sign + '$' + (abs / 1_000_000).toFixed(2) + 'M';
    if (abs >= 1_000)     return sign + '$' + abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return sign + '$' + abs.toFixed(2);
  }

  function fmtNum(val, decimals) {
    decimals = decimals == null ? 0 : decimals;
    if (isNaN(val)) return '0';
    return Number(val).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function fmtPercent(val, decimals) {
    decimals = decimals == null ? 1 : decimals;
    if (isNaN(val)) return '0%';
    return Number(val).toFixed(decimals) + '%';
  }

  function fmtDate(dateStr) {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (_) { return dateStr; }
  }

  function fmtDateShort(dateStr) {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    } catch (_) { return dateStr; }
  }

  function fmtAxisVal(val) {
    if (val >= 1_000_000) return '$' + (val / 1_000_000).toFixed(1) + 'M';
    if (val >= 1_000)     return '$' + (val / 1_000).toFixed(0) + 'K';
    return '$' + val.toFixed(0);
  }

  /* ---- General Utilities ---- */

  function generateId() {
    return 'id_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
  }

  function debounce(fn, ms) {
    ms = ms || 300;
    var t;
    return function () {
      var args = arguments;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(null, args); }, ms);
    };
  }

  function clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function today() {
    return new Date().toISOString().split('T')[0];
  }

  function daysBetween(dateStr1, dateStr2) {
    const d1 = new Date(dateStr1 + 'T00:00:00');
    const d2 = new Date(dateStr2 + 'T00:00:00');
    return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
  }

  /* ---- DOM Utilities ---- */

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function setHTML(id, html) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  function show(id) {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (el) el.style.display = '';
  }

  function hide(id) {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (el) el.style.display = 'none';
  }

  function clearErrors(scope) {
    const root = scope || document;
    root.querySelectorAll('.form-input.error, .form-select.error')
        .forEach(function (el) { el.classList.remove('error'); });
  }

  /* ---- Financial Calculation Utilities ---- */

  /* Returns number of vested shares as of today using monthly vesting */
  function calcVestedShares(grant) {
    const now = new Date();
    const start = new Date((grant.vestingStart || grant.grantDate) + 'T00:00:00');
    const cliffYrs = grant.vestingCliff != null ? grant.vestingCliff : 1;
    const cliffDate = new Date(start);
    cliffDate.setFullYear(cliffDate.getFullYear() + cliffYrs);

    if (now < cliffDate) return 0;

    const totalMonths = grant.vestingYears * 12;
    const elapsedMs = now - start;
    const elapsedMonths = Math.floor(elapsedMs / (1000 * 60 * 60 * 24 * 30.4375));
    const vestedMonths = clamp(elapsedMonths, 0, totalMonths);

    return Math.floor((vestedMonths / totalMonths) * grant.shares);
  }

  /* Intrinsic/grant value at a given price */
  function calcGrantValue(grant, price) {
    const p = price != null ? price : grant.currentPrice;
    if (grant.type === 'ISO' || grant.type === 'NSO') {
      return grant.shares * Math.max(0, p - (grant.strikePrice || 0));
    }
    return grant.shares * p;
  }

  function calcVestedValue(grant, price) {
    const vested = calcVestedShares(grant);
    const p = price != null ? price : grant.currentPrice;
    if (grant.type === 'ISO' || grant.type === 'NSO') {
      return vested * Math.max(0, p - (grant.strikePrice || 0));
    }
    return vested * p;
  }

  function vestingProgressPct(grant) {
    return clamp((calcVestedShares(grant) / grant.shares) * 100, 0, 100);
  }

  /* Project future value at compound growth */
  function projectGrantValue(grant, years, growthRatePct) {
    const rate = growthRatePct / 100;
    const futurePrice = grant.currentPrice * Math.pow(1 + rate, years);
    if (grant.type === 'ISO' || grant.type === 'NSO') {
      return grant.shares * Math.max(0, futurePrice - (grant.strikePrice || 0));
    }
    return grant.shares * futurePrice;
  }

  /* Aggregate portfolio statistics from grants array */
  function calcPortfolioSummary(grants) {
    if (!grants || !grants.length) {
      return { totalValue: 0, vestedValue: 0, unvestedValue: 0, totalShares: 0, vestedShares: 0, grantCount: 0 };
    }
    var totalValue = 0, vestedValue = 0, totalShares = 0, vestedShares = 0;
    grants.forEach(function (g) {
      totalValue  += calcGrantValue(g);
      vestedValue += calcVestedValue(g);
      totalShares += g.shares;
      vestedShares += calcVestedShares(g);
    });
    return {
      totalValue,
      vestedValue,
      unvestedValue: totalValue - vestedValue,
      totalShares,
      vestedShares,
      unvestedShares: totalShares - vestedShares,
      grantCount: grants.length,
    };
  }

  /* Scenario-adjusted growth rate (mirrors existing script.js logic) */
  function scenarioGrowth(baseRate, scenario) {
    const g = baseRate / 100;
    if (scenario === 'conservative') return Math.max(0.005, g - 0.05);
    if (scenario === 'aggressive')   return g + 0.05;
    return g;
  }

  /* Run full year-by-year projection for a grant */
  function runGrantProjection(grant, growthRatePct, taxRatePct) {
    const rate    = (growthRatePct != null ? growthRatePct : grant.annualGrowth) / 100;
    const taxRate = (taxRatePct   != null ? taxRatePct    : grant.taxRate) / 100;
    const years   = grant.vestingYears;
    const sharesPerYear = grant.shares / years;

    var rows = [];
    var cumPreTax = 0, cumTax = 0, cumNet = 0;

    for (var yr = 1; yr <= years; yr++) {
      const projPrice = grant.currentPrice * Math.pow(1 + rate, yr);
      let preTax;
      if (grant.type === 'ISO' || grant.type === 'NSO') {
        preTax = sharesPerYear * Math.max(0, projPrice - (grant.strikePrice || 0));
      } else {
        preTax = sharesPerYear * projPrice;
      }
      const tax = preTax * taxRate;
      const net = preTax - tax;

      cumPreTax += preTax;
      cumTax    += tax;
      cumNet    += net;

      rows.push({ year: yr, sharesVesting: sharesPerYear, projectedPrice: projPrice,
                  preTaxValue: preTax, taxAmount: tax, netValue: net,
                  cumPreTax, cumTax, cumNet });
    }

    const initialValue = grant.shares * grant.currentPrice;
    return {
      rows,
      totals: {
        totalPreTax: cumPreTax,
        totalTax:    cumTax,
        totalNet:    cumNet,
        multiplier:  initialValue > 0 ? cumPreTax / initialValue : 0,
      },
    };
  }

  /* ---- Exposed API ---- */

  return {
    fmtCurrency, fmtNum, fmtPercent, fmtDate, fmtDateShort, fmtAxisVal,
    generateId, debounce, clamp, clone, today, daysBetween,
    setText, setHTML, show, hide, clearErrors,
    calcVestedShares, calcGrantValue, calcVestedValue,
    vestingProgressPct, projectGrantValue, calcPortfolioSummary,
    scenarioGrowth, runGrantProjection,
  };
})();
