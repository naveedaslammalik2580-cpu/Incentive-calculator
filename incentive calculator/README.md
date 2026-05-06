# Share Incentive Plan Calculator

A complete, fully-functional equity compensation calculator website. Estimate the future value of your RSUs, Stock Options, and ESOPs with tax calculations and year-by-year projections.

## 📁 Project Structure

```
share-incentive-calculator/
├── index.html          # Complete standalone HTML file (everything in one file)
├── README.md          # This file
└── (No additional files needed)
```

## 🚀 How to Use

### Option 1: Open in Browser (Easiest)
1. Open the `index.html` file directly in any web browser
2. That's it! The calculator will load immediately

### Option 2: Using Python (If you have Python installed)
```bash
cd share-incentive-calculator
python -m http.server 8000
```
Then open: `http://localhost:8000`

### Option 3: Using Node.js HTTP Server
```bash
cd share-incentive-calculator
npx http-server
```

## 📊 Features

✅ **Calculator Inputs:**
- Equity Type selector (RSU, Stock Options, ESOP)
- Current Share Price
- Strike Price (for options)
- Number of Shares
- Vesting Period (years)
- Annual Growth Rate
- Tax Rate

✅ **Growth Scenarios:**
- Conservative (50% of growth rate)
- Moderate (100% of growth rate)
- Aggressive (150% of growth rate)

✅ **Outputs:**
- Total Value Before Tax
- Estimated Tax Amount
- Final Value After Tax
- Year-by-Year Breakdown Table

✅ **Educational Content:**
- What is a Share Incentive Plan?
- How the calculator works
- Formula explanations
- Real-world examples
- FAQ section

## 💡 How It Calculates

### Formula 1: Projected Stock Price
```
Projected Price = Current Price × (1 + Annual Growth Rate) ^ Years
```

### Formula 2: RSU/ESOP Value
```
Value = Projected Stock Price × Vested Shares
```

### Formula 3: Stock Options Value
```
Value = Max(Projected Stock Price - Strike Price, 0) × Vested Shares
```

### Formula 4: After-Tax Value
```
Net Value = Gross Value - (Gross Value × Tax Rate)
```

## 📝 Example Calculation

**Scenario:** You receive 1,000 RSUs vesting over 4 years
- Current Stock Price: $50
- Annual Growth: 8% (Moderate)
- Tax Rate: 30%

**Results:**
- Year 1: 250 shares vest at ~$54 = $13,500 pre-tax, $9,450 after tax
- Year 2: 250 shares vest at ~$58.32 = $14,580 pre-tax, $10,206 after tax
- Year 3: 250 shares vest at ~$62.99 = $15,747 pre-tax, $11,023 after tax
- Year 4: 250 shares vest at ~$68.02 = $17,005 pre-tax, $11,904 after tax

**Total:** $68,017 pre-tax, $47,612 after tax

## 🛠️ Technical Details

- **Built with:** React 18 + Babel (CDN)
- **No build process needed** - just open HTML file
- **Responsive design** - works on desktop, tablet, mobile
- **All calculations done in browser** - no server needed
- **Fully self-contained** - single HTML file

## 📦 File Size
- Single HTML file: ~25KB
- All dependencies loaded from CDN (React, ReactDOM, Babel)

## 🔒 Privacy
All calculations are done in your browser. No data is sent to any server.

## 📄 License
Free to use and modify.

---

**Questions?** Check the FAQ section in the calculator or review the formulas above.
