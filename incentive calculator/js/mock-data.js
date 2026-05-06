/* ============================================
   EQUITYCALC HUB — mock-data.js
   Seed / initial mock data for all features
   ============================================ */
'use strict';

window.MockData = (function () {

  /* Seed realistic grants if storage is empty */
  function seedGrantsIfEmpty() {
    if (Storage.getGrants().length > 0) return;

    const grants = [
      {
        id:           Utils.generateId(),
        title:        'Series B — Performance RSU',
        type:         'RSU',
        shares:       10000,
        strikePrice:  null,
        grantDate:    '2022-06-15',
        vestingStart: '2022-06-15',
        vestingYears: 4,
        vestingCliff: 1,
        currentPrice: 45.50,
        annualGrowth: 12,
        taxRate:      30,
        notes:        'Annual performance-based RSU grant',
        color:        '#2563eb',
      },
      {
        id:           Utils.generateId(),
        title:        'Promotion Grant — Stock Options',
        type:         'ISO',
        shares:       5000,
        strikePrice:  18.00,
        grantDate:    '2023-01-10',
        vestingStart: '2023-01-10',
        vestingYears: 4,
        vestingCliff: 1,
        currentPrice: 45.50,
        annualGrowth: 12,
        taxRate:      25,
        notes:        'Promotion-related incentive stock options',
        color:        '#10b981',
      },
      {
        id:           Utils.generateId(),
        title:        'Refresh Grant — RSU',
        type:         'RSU',
        shares:       2500,
        strikePrice:  null,
        grantDate:    '2024-03-01',
        vestingStart: '2024-03-01',
        vestingYears: 3,
        vestingCliff: 1,
        currentPrice: 45.50,
        annualGrowth: 12,
        taxRate:      30,
        notes:        'Annual refresh / retention grant',
        color:        '#8b5cf6',
      },
    ];

    Storage.saveGrants(grants);
  }

  /* Seed default compensation if empty */
  function seedCompensationIfEmpty() {
    const saved = Storage.getCompensation();
    if (saved && saved.baseSalary) return; // already has real data
    Storage.saveCompensation({
      baseSalary:  150000,
      annualBonus: 20000,
      signOnBonus: 25000,
      equityValue: 85000,
      other:       12000,
    });
  }

  /* Seed default scenarios if empty */
  function seedScenariosIfEmpty() {
    if (Storage.getScenarios().length > 0) return;

    const scenarios = [
      {
        id:          Utils.generateId(),
        name:        'Base Case',
        shares:      10000,
        currentPrice: 45.50,
        strikePrice: null,
        type:        'RSU',
        vestingYears: 4,
        annualGrowth: 12,
        taxRate:     30,
      },
      {
        id:          Utils.generateId(),
        name:        'Bull Case',
        shares:      10000,
        currentPrice: 45.50,
        strikePrice: null,
        type:        'RSU',
        vestingYears: 4,
        annualGrowth: 20,
        taxRate:     30,
      },
      {
        id:          Utils.generateId(),
        name:        'Bear Case',
        shares:      10000,
        currentPrice: 45.50,
        strikePrice: null,
        type:        'RSU',
        vestingYears: 4,
        annualGrowth: 4,
        taxRate:     30,
      },
    ];

    Storage.saveScenarios(scenarios);
  }

  /* ---- Template Definitions ---- */

  const TEMPLATES = [
    {
      id:      'conservative',
      name:    'Conservative Growth',
      icon:    '🛡️',
      desc:    'Low-risk assumptions for stable, established public companies with steady but modest growth.',
      tags:    ['conservative', 'risk-low'],
      category: 'conservative',
      color:   '#94a3b8',
      accentColor: '#64748b',
      grant: {
        type:         'RSU',
        shares:       5000,
        currentPrice: 60,
        strikePrice:  null,
        vestingYears: 4,
        vestingCliff: 1,
        annualGrowth: 6,
        taxRate:      28,
      },
    },
    {
      id:      'moderate',
      name:    'Moderate Growth',
      icon:    '📈',
      desc:    'Balanced assumptions for established tech companies with consistent historical performance.',
      tags:    ['growth'],
      category: 'growth',
      color:   '#2563eb',
      accentColor: '#1d4ed8',
      grant: {
        type:         'RSU',
        shares:       8000,
        currentPrice: 50,
        strikePrice:  null,
        vestingYears: 4,
        vestingCliff: 1,
        annualGrowth: 12,
        taxRate:      30,
      },
    },
    {
      id:      'aggressive',
      name:    'Aggressive Growth',
      icon:    '🚀',
      desc:    'High-growth assumptions modelling strong market outperformance over the vesting period.',
      tags:    ['growth', 'risk-high'],
      category: 'growth',
      color:   '#10b981',
      accentColor: '#059669',
      grant: {
        type:         'RSU',
        shares:       10000,
        currentPrice: 45,
        strikePrice:  null,
        vestingYears: 4,
        vestingCliff: 1,
        annualGrowth: 22,
        taxRate:      35,
      },
    },
    {
      id:      'faang',
      name:    'Big Tech Offer (FAANG)',
      icon:    '🏢',
      desc:    'Typical RSU package structure for a senior engineer at a large publicly traded tech company.',
      tags:    ['faang', 'growth'],
      category: 'faang',
      color:   '#f59e0b',
      accentColor: '#d97706',
      grant: {
        type:         'RSU',
        shares:       6000,
        currentPrice: 180,
        strikePrice:  null,
        vestingYears: 4,
        vestingCliff: 1,
        annualGrowth: 10,
        taxRate:      37,
      },
    },
    {
      id:      'startup-early',
      name:    'Startup — Early Employee',
      icon:    '⚡',
      desc:    'Early-stage startup with low strike price options and significant upside if the company succeeds.',
      tags:    ['startup', 'risk-high'],
      category: 'startup',
      color:   '#8b5cf6',
      accentColor: '#7c3aed',
      grant: {
        type:         'ISO',
        shares:       50000,
        currentPrice: 3.50,
        strikePrice:  0.50,
        vestingYears: 4,
        vestingCliff: 1,
        annualGrowth: 35,
        taxRate:      25,
      },
    },
    {
      id:      'startup-series-b',
      name:    'Startup — Series B Hire',
      icon:    '🌱',
      desc:    'Mid-stage startup package with NSOs. Meaningful upside if the company achieves a strong exit.',
      tags:    ['startup', 'growth'],
      category: 'startup',
      color:   '#06b6d4',
      accentColor: '#0891b2',
      grant: {
        type:         'NSO',
        shares:       20000,
        currentPrice: 12.00,
        strikePrice:  8.00,
        vestingYears: 4,
        vestingCliff: 1,
        annualGrowth: 25,
        taxRate:      32,
      },
    },
    {
      id:      'high-risk-reward',
      name:    'High Risk / High Reward',
      icon:    '🎯',
      desc:    'Maximum upside scenario with deep-in-the-money options and aggressive growth assumptions.',
      tags:    ['risk-high', 'growth'],
      category: 'growth',
      color:   '#ef4444',
      accentColor: '#dc2626',
      grant: {
        type:         'ISO',
        shares:       30000,
        currentPrice: 25.00,
        strikePrice:  5.00,
        vestingYears: 4,
        vestingCliff: 1,
        annualGrowth: 40,
        taxRate:      30,
      },
    },
    {
      id:      'blank',
      name:    'Blank Template',
      icon:    '📝',
      desc:    'Start from scratch with default values. Fully customisable for any equity situation.',
      tags:    [],
      category: 'all',
      color:   '#64748b',
      accentColor: '#475569',
      grant: {
        type:         'RSU',
        shares:       1000,
        currentPrice: 50,
        strikePrice:  null,
        vestingYears: 4,
        vestingCliff: 1,
        annualGrowth: 10,
        taxRate:      30,
      },
    },
  ];

  /* ---- Saved calculation examples (shown on first load) ---- */

  function seedSavedCalcsIfEmpty() {
    if (Storage.getSavedCalcs().length > 0) return;

    const snapshot = Storage.captureSnapshot();
    const examples = [
      {
        id:      Utils.generateId(),
        name:    'Q1 2026 Portfolio Review',
        tags:    ['Q1', '2026', 'review'],
        savedAt: new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString(),
        data:    snapshot,
      },
      {
        id:      Utils.generateId(),
        name:    'Pre-IPO Scenario Planning',
        tags:    ['IPO', 'planning'],
        savedAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
        data:    snapshot,
      },
    ];

    /* Use Storage module — no direct localStorage access */
    examples.forEach(function (e) {
      Storage._setRaw('saved_calcs', Storage.getSavedCalcs().concat([e]));
    });
  }

  /* ---- Run all seed functions ---- */

  function seed() {
    seedGrantsIfEmpty();
    seedCompensationIfEmpty();
    seedScenariosIfEmpty();
    seedSavedCalcsIfEmpty();
  }

  return { seed, TEMPLATES };
})();
