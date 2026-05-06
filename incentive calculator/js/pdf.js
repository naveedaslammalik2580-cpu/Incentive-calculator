/* ============================================
   EQUITYCALC HUB — pdf.js
   PDF Report Generation (Step 14)
   Uses jsPDF + html2canvas
   ============================================ */
'use strict';

window.PdfService = (function () {

  /* ---- Generate the PDF report ---- */
  function generate(preview) {
    const includeGrants    = document.getElementById('pdf-include-grants')?.checked !== false;
    const includeComp      = document.getElementById('pdf-include-comp')?.checked !== false;
    const includeScenarios = document.getElementById('pdf-include-scenarios')?.checked !== false;
    const includeCharts    = document.getElementById('pdf-include-charts')?.checked !== false;

    const grants    = Storage.getGrants();
    const comp      = Storage.getCompensation();
    const scenarios = Storage.getScenarios();
    const summary   = Utils.calcPortfolioSummary(grants);

    const reportDate = new Date().toLocaleDateString('en-US', {
      month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
    });

    if (preview) {
      _showPreview({ grants, comp, scenarios, summary, reportDate,
                     includeGrants, includeComp, includeScenarios, includeCharts });
    } else {
      _downloadPdf({ grants, comp, scenarios, summary, reportDate,
                     includeGrants, includeComp, includeScenarios, includeCharts });
    }
  }

  /* ---- Build preview HTML ---- */
  function _buildReportHTML(opts) {
    const { grants, comp, scenarios, summary, reportDate,
            includeGrants, includeComp, includeScenarios } = opts;

    const compTotal = (comp.baseSalary || 0) + (comp.annualBonus || 0) +
                      (comp.signOnBonus || 0) + (comp.equityValue || 0) + (comp.other || 0);

    let html = `
<div class="pdf-preview" id="pdf-report-content">
  <!-- Header -->
  <div class="pdf-header">
    <div>
      <div class="pdf-logo">📊 IncentiveCalc</div>
      <div style="font-size:.8rem;color:#64748b;margin-top:2px">Equity Compensation Report</div>
    </div>
    <div class="pdf-meta">
      Generated: ${reportDate}<br>
      Private &amp; Confidential
    </div>
  </div>

  <!-- Portfolio Overview -->
  <div class="pdf-section-title">Portfolio Overview</div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:18px">
    ${[
      { label: 'Total Value',    value: Utils.fmtCurrency(summary.totalValue) },
      { label: 'Vested Value',   value: Utils.fmtCurrency(summary.vestedValue) },
      { label: 'Unvested Value', value: Utils.fmtCurrency(summary.unvestedValue) },
      { label: 'Active Grants',  value: summary.grantCount },
    ].map(function (s) { return `
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px">
      <div style="font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:#94a3b8;margin-bottom:4px">${s.label}</div>
      <div style="font-size:1.1rem;font-weight:800;color:#0f172a">${s.value}</div>
    </div>`; }).join('')}
  </div>`;

    /* ---- Grants section ---- */
    if (includeGrants && grants.length) {
      html += `<div class="pdf-section-title">Equity Grants</div>
<table style="width:100%;border-collapse:collapse;font-size:.8rem;margin-bottom:18px">
  <thead>
    <tr style="background:#f1f5f9">
      <th style="padding:8px 10px;text-align:left;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em">Grant Title</th>
      <th style="padding:8px 10px;text-align:left;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em">Type</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em">Shares</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em">Price</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em">Vesting</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em">Total Value</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em">After-Tax</th>
    </tr>
  </thead>
  <tbody>
    ${grants.map(function (g) {
      const proj = Utils.runGrantProjection(g);
      return `<tr>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:600">${g.title}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0">${g.type}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right">${Utils.fmtNum(g.shares)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right">$${Number(g.currentPrice).toFixed(2)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right">${g.vestingYears} yrs</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right">${Utils.fmtCurrency(Utils.calcGrantValue(g))}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;color:#059669;font-weight:700">${Utils.fmtCurrency(proj.totals.totalNet)}</td>
      </tr>`;
    }).join('')}
  </tbody>
</table>`;

      /* Per-grant vesting tables */
      grants.forEach(function (g) {
        const proj = Utils.runGrantProjection(g);
        html += `
<div style="margin-bottom:16px">
  <div style="font-size:.8rem;font-weight:700;color:#2563eb;border-left:3px solid #2563eb;padding-left:8px;margin-bottom:8px">${g.title} — Year-by-Year Breakdown</div>
  <table style="width:100%;border-collapse:collapse;font-size:.76rem">
    <thead>
      <tr style="background:#f8fafc">
        <th style="padding:6px 8px;text-align:left;border-bottom:1px solid #e2e8f0;color:#94a3b8;font-size:.65rem;text-transform:uppercase">Year</th>
        <th style="padding:6px 8px;text-align:right;border-bottom:1px solid #e2e8f0;color:#94a3b8;font-size:.65rem;text-transform:uppercase">Shares</th>
        <th style="padding:6px 8px;text-align:right;border-bottom:1px solid #e2e8f0;color:#94a3b8;font-size:.65rem;text-transform:uppercase">Price</th>
        <th style="padding:6px 8px;text-align:right;border-bottom:1px solid #e2e8f0;color:#94a3b8;font-size:.65rem;text-transform:uppercase">Pre-Tax</th>
        <th style="padding:6px 8px;text-align:right;border-bottom:1px solid #e2e8f0;color:#94a3b8;font-size:.65rem;text-transform:uppercase">Tax</th>
        <th style="padding:6px 8px;text-align:right;border-bottom:1px solid #e2e8f0;color:#94a3b8;font-size:.65rem;text-transform:uppercase">Net</th>
      </tr>
    </thead>
    <tbody>
      ${proj.rows.map(function (r) { return `
      <tr>
        <td style="padding:5px 8px;border-bottom:1px solid #f1f5f9"><strong>Year ${r.year}</strong></td>
        <td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;text-align:right">${Utils.fmtNum(r.sharesVesting, 1)}</td>
        <td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;text-align:right">$${r.projectedPrice.toFixed(2)}</td>
        <td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;text-align:right">${Utils.fmtCurrency(r.preTaxValue)}</td>
        <td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;text-align:right;color:#ef4444">${Utils.fmtCurrency(r.taxAmount)}</td>
        <td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;text-align:right;color:#059669;font-weight:600">${Utils.fmtCurrency(r.netValue)}</td>
      </tr>`; }).join('')}
    </tbody>
  </table>
</div>`;
      });
    }

    /* ---- Compensation section ---- */
    if (includeComp) {
      html += `<div class="pdf-section-title">Total Compensation</div>
<table style="width:100%;border-collapse:collapse;font-size:.82rem;margin-bottom:18px">
  <thead>
    <tr style="background:#f1f5f9">
      <th style="padding:8px 10px;text-align:left;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em">Component</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em">Annual</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em">Monthly</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase;letter-spacing:.06em">% of Total</th>
    </tr>
  </thead>
  <tbody>
    ${[
      ['Base Salary',   comp.baseSalary  || 0],
      ['Annual Bonus',  comp.annualBonus || 0],
      ['Sign-On Bonus', comp.signOnBonus || 0],
      ['Equity Value',  comp.equityValue || 0],
      ['Other',         comp.other       || 0],
    ].filter(function (r) { return r[1] > 0; }).map(function (r) {
      const pct = compTotal > 0 ? ((r[1] / compTotal) * 100).toFixed(1) : '0';
      return `<tr>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0">${r[0]}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right">${Utils.fmtCurrency(r[1])}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right">${Utils.fmtCurrency(r[1] / 12)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right">${pct}%</td>
      </tr>`;
    }).join('')}
    <tr style="background:linear-gradient(90deg,#dbeafe,#eff6ff)">
      <td style="padding:10px;font-weight:700;color:#1e3a8a;border-top:2px solid #2563eb">Total</td>
      <td style="padding:10px;font-weight:700;color:#1e3a8a;text-align:right;border-top:2px solid #2563eb">${Utils.fmtCurrency(compTotal)}</td>
      <td style="padding:10px;font-weight:700;color:#1e3a8a;text-align:right;border-top:2px solid #2563eb">${Utils.fmtCurrency(compTotal / 12)}</td>
      <td style="padding:10px;font-weight:700;color:#1e3a8a;text-align:right;border-top:2px solid #2563eb">100%</td>
    </tr>
  </tbody>
</table>`;
    }

    /* ---- Scenarios section ---- */
    if (includeScenarios && scenarios.length) {
      html += `<div class="pdf-section-title">Scenario Comparison</div>
<table style="width:100%;border-collapse:collapse;font-size:.8rem;margin-bottom:18px">
  <thead>
    <tr style="background:#f1f5f9">
      <th style="padding:8px 10px;text-align:left;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase">Scenario</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase">Growth</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase">Pre-Tax</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase">After-Tax</th>
      <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #e2e8f0;color:#64748b;font-size:.68rem;text-transform:uppercase">Multiplier</th>
    </tr>
  </thead>
  <tbody>
    ${scenarios.map(function (s) {
      const rate = s.annualGrowth / 100;
      const tax  = s.taxRate / 100;
      const spY  = s.shares / s.vestingYears;
      let pre = 0, net = 0;
      for (let yr = 1; yr <= s.vestingYears; yr++) {
        const p    = s.currentPrice * Math.pow(1 + rate, yr);
        const pTax = (s.type === 'ISO' || s.type === 'NSO') ? spY * Math.max(0, p - (s.strikePrice || 0)) : spY * p;
        pre += pTax; net += pTax * (1 - tax);
      }
      const mult = s.shares * s.currentPrice > 0 ? pre / (s.shares * s.currentPrice) : 0;
      return `<tr>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:600">${s.name}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right">${s.annualGrowth}%</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right">${Utils.fmtCurrency(pre)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;color:#059669;font-weight:700">${Utils.fmtCurrency(net)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right">${mult.toFixed(2)}×</td>
      </tr>`;
    }).join('')}
  </tbody>
</table>`;
    }

    /* ---- Disclaimer ---- */
    html += `
  <div class="pdf-disclaimer">
    <strong>Disclaimer:</strong> This report is generated by IncentiveCalc for informational and planning purposes only.
    All projections are estimates based on the assumptions you entered and should not be considered financial advice.
    Actual results will vary based on stock performance, tax laws, and individual circumstances.
    Please consult a qualified financial advisor before making any financial decisions.
    All calculations are performed locally in your browser — no data is transmitted to any server.
    Generated on ${reportDate}.
  </div>
</div>`;

    return html;
  }

  /* ---- Show preview modal ---- */
  function _showPreview(opts) {
    const html = _buildReportHTML(opts);
    const body = document.getElementById('pdf-preview-body');
    if (body) body.innerHTML = html;
    const overlay = document.getElementById('pdf-overlay');
    if (overlay) overlay.style.display = 'flex';
    document.body.style.overflow = 'hidden';
  }

  /* ---- Download PDF using jsPDF + html2canvas ---- */
  function _downloadPdf(opts) {
    if (typeof jspdf === 'undefined' && typeof window.jsPDF === 'undefined') {
      /* Fallback: use print dialog */
      _showPreview(opts);
      App.showToast('Click "Download PDF" in the preview, or use Ctrl+P to print.', 'warning');
      return;
    }

    App.showLoading('Generating PDF report...');

    /* Render into a hidden div, then capture with html2canvas */
    const tempDiv = document.createElement('div');
    tempDiv.style.cssText = 'position:fixed;left:-9999px;top:0;width:900px;background:#fff;z-index:-1';
    tempDiv.innerHTML = _buildReportHTML(opts);
    document.body.appendChild(tempDiv);

    const { jsPDF } = window.jspdf || { jsPDF: window.jsPDF };

    setTimeout(function () {
      html2canvas(tempDiv, {
        scale:            2,
        useCORS:          true,
        backgroundColor:  '#ffffff',
        logging:          false,
      }).then(function (canvas) {
        const imgData  = canvas.toDataURL('image/png');
        const pdf      = new jsPDF('p', 'pt', 'a4');
        const pdfW     = pdf.internal.pageSize.getWidth();
        const pdfH     = pdf.internal.pageSize.getHeight();
        const imgW     = canvas.width;
        const imgH     = canvas.height;
        const ratio    = pdfW / imgW;
        const scaledH  = imgH * ratio;
        let   yOffset  = 0;

        while (yOffset < scaledH) {
          pdf.addImage(imgData, 'PNG', 0, -yOffset, pdfW, scaledH);
          yOffset += pdfH;
          if (yOffset < scaledH) pdf.addPage();
        }

        pdf.save('equitycalc-report-' + opts.reportDate.split(',')[0].replace(/\s/g, '-') + '.pdf');
        document.body.removeChild(tempDiv);
        App.hideLoading();
        App.showToast('PDF downloaded successfully', 'success');
      }).catch(function (err) {
        document.body.removeChild(tempDiv);
        App.hideLoading();
        App.showToast('PDF generation failed. Try the preview instead.', 'error');
        console.error('PDF error:', err);
      });
    }, 100);
  }

  /* ---- Initialize ---- */
  function init() {
    document.getElementById('btn-generate-pdf')?.addEventListener('click', function () { generate(false); });
    document.getElementById('btn-preview-pdf')?.addEventListener('click', function () { generate(true); });
    document.getElementById('btn-pdf-download')?.addEventListener('click', function () { generate(false); });
    document.getElementById('btn-pdf-cancel')?.addEventListener('click', _hidePdfModal);
    document.getElementById('pdf-close')?.addEventListener('click', _hidePdfModal);
    document.getElementById('pdf-overlay')?.addEventListener('click', function (e) {
      if (e.target === e.currentTarget) _hidePdfModal();
    });
  }

  function _hidePdfModal() {
    const el = document.getElementById('pdf-overlay');
    if (el) el.style.display = 'none';
    document.body.style.overflow = '';
  }

  return { init, generate };
})();
