/* Share Incentive Plan Calculator - Enhanced React Component */

const { useState, useMemo } = React;

function Calculator() {
    const [equityType, setEquityType] = useState('RSU');
    const [currentPrice, setCurrentPrice] = useState(50);
    const [strikePrice, setStrikePrice] = useState(30);
    const [shares, setShares] = useState(1000);
    const [vestingYears, setVestingYears] = useState(4);
    const [growthRate, setGrowthRate] = useState(8);
    const [taxRate, setTaxRate] = useState(30);
    const [scenario, setScenario] = useState('moderate');
    const [copied, setCopied] = useState(false);

    const getAdjustedGrowthRate = () => {
        if (scenario === 'conservative') return growthRate * 0.5;
        if (scenario === 'aggressive') return growthRate * 1.5;
        return growthRate;
    };

    const calculations = useMemo(() => {
        const adjustedGrowth = getAdjustedGrowthRate();
        const yearlyBreakdown = [];
        let totalPreValue = 0;
        let totalTaxValue = 0;
        let totalNetValue = 0;

        for (let year = 1; year <= vestingYears; year++) {
            const vestedShares = (shares / vestingYears) * year;
            const projectedPrice = currentPrice * Math.pow(1 + adjustedGrowth / 100, year);
            
            let value = 0;
            if (equityType === 'RSU' || equityType === 'ESOP') {
                value = projectedPrice * vestedShares;
            } else if (equityType === 'Stock Options') {
                value = Math.max(0, projectedPrice - strikePrice) * vestedShares;
            }

            const tax = value * (taxRate / 100);
            const netValue = value - tax;

            totalPreValue += value;
            totalTaxValue += tax;
            totalNetValue += netValue;

            yearlyBreakdown.push({
                year,
                vestedShares: Math.round(vestedShares),
                projectedPrice: parseFloat(projectedPrice.toFixed(2)),
                preValue: parseFloat(value.toFixed(2)),
                tax: parseFloat(tax.toFixed(2)),
                netValue: parseFloat(netValue.toFixed(2)),
                cumulative: parseFloat(totalNetValue.toFixed(2))
            });
        }

        const finalRow = yearlyBreakdown[yearlyBreakdown.length - 1] || {};
        return { 
            yearlyBreakdown, 
            finalPreValue: finalRow.preValue || 0, 
            finalTax: finalRow.tax || 0, 
            finalNetValue: finalRow.netValue || 0,
            totalPreValue: parseFloat(totalPreValue.toFixed(2)),
            totalTaxValue: parseFloat(totalTaxValue.toFixed(2)),
            totalNetValue: parseFloat(totalNetValue.toFixed(2))
        };
    }, [equityType, currentPrice, strikePrice, shares, vestingYears, growthRate, taxRate, scenario]);

    const formatCurrency = (value) => {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(value);
    };

    const handleCopyResults = () => {
        const results = `Share Incentive Plan Calculator Results
=====================================
Equity Type: ${equityType}
Current Price: $${currentPrice}
Shares: ${shares}
Vesting: ${vestingYears} years
Growth Rate: ${growthRate}%
Tax Rate: ${taxRate}%
Scenario: ${scenario}

FINAL YEAR RESULTS:
Before Tax: ${formatCurrency(calculations.finalPreValue)}
Tax: ${formatCurrency(calculations.finalTax)}
After Tax: ${formatCurrency(calculations.finalNetValue)}

TOTAL CUMULATIVE:
Before Tax: ${formatCurrency(calculations.totalPreValue)}
Tax: ${formatCurrency(calculations.totalTaxValue)}
After Tax: ${formatCurrency(calculations.totalNetValue)}`;
        
        navigator.clipboard.writeText(results).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    const handleReset = () => {
        setCurrentPrice(50);
        setStrikePrice(30);
        setShares(1000);
        setVestingYears(4);
        setGrowthRate(8);
        setTaxRate(30);
        setScenario('moderate');
        setEquityType('RSU');
    };

    const getScenarioLabel = () => {
        if (scenario === 'conservative') return '50% Growth';
        if (scenario === 'aggressive') return '150% Growth';
        return '100% Growth';
    };

    const getTaxPercentage = () => {
        if (calculations.finalPreValue === 0) return '0.0';
        return ((calculations.finalTax / calculations.finalPreValue) * 100).toFixed(1);
    };

    return (
        <div>
            <div className="form-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                    <h2 style={{ margin: 0 }}>Equity Details</h2>
                    <button onClick={handleReset} className="btn btn-secondary" style={{ padding: '8px 16px', fontSize: '13px', fontWeight: '600' }}>
                        🔄 Reset All
                    </button>
                </div>
                
                <div className="form-grid">
                    <div className="form-group">
                        <label>Equity Type</label>
                        <select value={equityType} onChange={(e) => setEquityType(e.target.value)}>
                            <option value="RSU">RSU (Restricted Stock Units)</option>
                            <option value="Stock Options">Stock Options</option>
                            <option value="ESOP">ESOP (Employee Stock Ownership)</option>
                        </select>
                    </div>

                    <div className="form-group">
                        <label>Current Share Price ($)</label>
                        <input type="number" value={currentPrice} onChange={(e) => setCurrentPrice(parseFloat(e.target.value) || 0)} step="0.01" min="0" />
                    </div>

                    {equityType === 'Stock Options' && (
                        <div className="form-group">
                            <label>Strike Price ($)</label>
                            <input type="number" value={strikePrice} onChange={(e) => setStrikePrice(parseFloat(e.target.value) || 0)} step="0.01" min="0" />
                        </div>
                    )}

                    <div className="form-group">
                        <label>Number of Shares</label>
                        <input type="number" value={shares} onChange={(e) => setShares(parseFloat(e.target.value) || 0)} min="0" />
                    </div>

                    <div className="form-group">
                        <label>Vesting Period (Years)</label>
                        <input type="number" value={vestingYears} onChange={(e) => setVestingYears(parseFloat(e.target.value) || 1)} min="1" max="10" step="0.25" />
                    </div>

                    <div className="form-group">
                        <label>Annual Growth (%)</label>
                        <input type="number" value={growthRate} onChange={(e) => setGrowthRate(parseFloat(e.target.value) || 0)} step="0.1" min="0" max="100" />
                    </div>

                    <div className="form-group">
                        <label>Tax Rate (%)</label>
                        <input type="number" value={taxRate} onChange={(e) => setTaxRate(parseFloat(e.target.value) || 0)} step="0.1" min="0" max="100" />
                    </div>
                </div>

                <div className="scenario-group">
                    <label className="scenario-label">Growth Projection</label>
                    <div className="scenario-buttons">
                        {['conservative', 'moderate', 'aggressive'].map((opt) => (
                            <button
                                key={opt}
                                className={`scenario-btn ${scenario === opt ? 'active' : ''}`}
                                onClick={() => setScenario(opt)}
                                title={`${opt.charAt(0).toUpperCase() + opt.slice(1)} growth scenario`}
                            >
                                {opt.charAt(0).toUpperCase() + opt.slice(1)}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <div className="results-grid">
                <div className="result-card">
                    <div className="result-label">Total Before Tax (Year {vestingYears})</div>
                    <div className="result-value">{formatCurrency(calculations.finalPreValue)}</div>
                    <div style={{ fontSize: '12px', color: '#999', marginTop: '0.5rem' }}>
                        Total: {formatCurrency(calculations.totalPreValue)}
                    </div>
                </div>
                <div className="result-card">
                    <div className="result-label">Estimated Tax</div>
                    <div className="result-value">{formatCurrency(calculations.finalTax)}</div>
                    <div style={{ fontSize: '12px', color: '#999', marginTop: '0.5rem' }}>
                        {getTaxPercentage()}% of value
                    </div>
                </div>
                <div className="result-card">
                    <div className="result-label">Final After Tax</div>
                    <div className="result-value">{formatCurrency(calculations.finalNetValue)}</div>
                    <div style={{ fontSize: '12px', color: '#999', marginTop: '0.5rem' }}>
                        {getScenarioLabel()}
                    </div>
                </div>
            </div>

            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                <button 
                    onClick={handleCopyResults} 
                    className="btn btn-primary"
                    style={{ marginRight: '10px' }}
                    title="Copy results to clipboard"
                >
                    {copied ? '✓ Copied!' : '📋 Copy Results'}
                </button>
            </div>

            <div className="table-section">
                <h2>Year-by-Year Breakdown</h2>
                <p style={{ fontSize: '13px', color: '#666', marginBottom: '1rem', fontStyle: 'italic' }}>
                    Projections based on {scenario} scenario ({getScenarioLabel()})
                </p>
                <table>
                    <thead>
                        <tr>
                            <th>Year</th>
                            <th>Vested Shares</th>
                            <th>Share Price</th>
                            <th>Pre-Tax Value</th>
                            <th>Tax</th>
                            <th>Net Value</th>
                            <th>Cumulative</th>
                        </tr>
                    </thead>
                    <tbody>
                        {calculations.yearlyBreakdown.map((row, idx) => (
                            <tr key={idx}>
                                <td><strong>{row.year}</strong></td>
                                <td>{row.vestedShares.toLocaleString()}</td>
                                <td><strong>${row.projectedPrice.toFixed(2)}</strong></td>
                                <td>{formatCurrency(row.preValue)}</td>
                                <td style={{ color: '#e74c3c' }}>{formatCurrency(row.tax)}</td>
                                <td style={{ color: '#27ae60', fontWeight: '600' }}>{formatCurrency(row.netValue)}</td>
                                <td style={{ fontWeight: '700', color: '#534ab7' }}>{formatCurrency(row.cumulative)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="table-section" style={{ marginTop: '2rem' }}>
                <h2>Summary Statistics</h2>
                <div style={{ 
                    display: 'grid', 
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', 
                    gap: '1.5rem',
                    marginTop: '1rem'
                }}>
                    <div>
                        <p style={{ fontSize: '12px', color: '#666', marginBottom: '0.5rem', textTransform: 'uppercase', fontWeight: '600', letterSpacing: '0.5px' }}>Total Pre-Tax</p>
                        <p style={{ fontSize: '22px', fontWeight: '700', color: '#534ab7', margin: 0 }}>{formatCurrency(calculations.totalPreValue)}</p>
                    </div>
                    <div>
                        <p style={{ fontSize: '12px', color: '#666', marginBottom: '0.5rem', textTransform: 'uppercase', fontWeight: '600', letterSpacing: '0.5px' }}>Total Tax</p>
                        <p style={{ fontSize: '22px', fontWeight: '700', color: '#e74c3c', margin: 0 }}>{formatCurrency(calculations.totalTaxValue)}</p>
                    </div>
                    <div>
                        <p style={{ fontSize: '12px', color: '#666', marginBottom: '0.5rem', textTransform: 'uppercase', fontWeight: '600', letterSpacing: '0.5px' }}>Total Net</p>
                        <p style={{ fontSize: '22px', fontWeight: '700', color: '#27ae60', margin: 0 }}>{formatCurrency(calculations.totalNetValue)}</p>
                    </div>
                    <div>
                        <p style={{ fontSize: '12px', color: '#666', marginBottom: '0.5rem', textTransform: 'uppercase', fontWeight: '600', letterSpacing: '0.5px' }}>Tax Rate</p>
                        <p style={{ fontSize: '22px', fontWeight: '700', color: '#f39c12', margin: 0 }}>{getTaxPercentage()}%</p>
                    </div>
                </div>
            </div>

            <div style={{ marginTop: '2rem', padding: '1.5rem', background: 'rgba(83, 74, 183, 0.05)', borderRadius: '12px', border: '2px solid rgba(83, 74, 183, 0.1)' }}>
                <h3 style={{ fontSize: '16px', marginBottom: '1rem', color: '#534ab7', margin: '0 0 1rem 0' }}>💡 How This Calculator Works</h3>
                <p style={{ fontSize: '14px', color: '#666', lineHeight: '1.8', margin: 0 }}>
                    This calculator uses compound growth formulas to project your equity value over time. 
                    <strong> Projected Price = Current Price × (1 + Growth Rate)^Years</strong>. 
                    The value is calculated based on your equity type, vested shares at each year, 
                    projected stock price, and applied tax rate. Results are estimates and may vary 
                    based on actual market conditions. Please consult a financial advisor for personalized advice.
                </p>
            </div>
        </div>
    );
}

// Render when DOM is ready
document.addEventListener('DOMContentLoaded', function() {
    const root = document.getElementById('app');
    if (root) {
        ReactDOM.render(<Calculator />, root);
    }
});
