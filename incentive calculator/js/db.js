/* ============================================
   EQUITYCALC HUB — db.js
   Supabase database service layer.

   Project: share incentive calculator
   Ref:     nvnunxgzzblgxxtivieo

   All operations require an authenticated user.
   RLS policies on every table enforce that users
   can only access their own rows (auth.uid() = user_id).
   ============================================ */
'use strict';

window.DB = (function () {

  /* ---- Resolve authenticated user ID (throws if missing) ---- */
  function _uid() {
    if (typeof Auth === 'undefined' || !Auth.isAuthenticated()) {
      throw new Error('DB: not authenticated');
    }
    return Auth.getUser().id;
  }

  /* ---- Supabase client guard ---- */
  function _supa() {
    if (!window._supa) throw new Error('DB: Supabase client not initialised');
    return window._supa;
  }

  /* ============================================
     GRANTS  (table: equity_grants)
     ============================================ */

  async function saveGrant(grant) {
    const uid = _uid();
    const { error } = await _supa()
      .from('equity_grants')
      .upsert(_grantToRow(grant, uid), { onConflict: 'local_id,user_id' });
    if (error) throw new Error('[DB] saveGrant: ' + error.message);
  }

  async function deleteGrant(localId) {
    const uid = _uid();
    const { error } = await _supa()
      .from('equity_grants')
      .delete()
      .eq('local_id', localId)
      .eq('user_id', uid);
    if (error) throw new Error('[DB] deleteGrant: ' + error.message);
  }

  async function loadGrants() {
    const uid = _uid();
    const { data, error } = await _supa()
      .from('equity_grants')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: true });
    if (error) throw new Error('[DB] loadGrants: ' + error.message);
    return (data || []).map(_rowToGrant);
  }

  /* Field mapping: camelCase app ↔ snake_case DB */
  function _grantToRow(g, uid) {
    return {
      user_id:       uid,
      local_id:      g.id,
      title:         g.title,
      type:          g.type,
      shares:        g.shares,
      current_price: g.currentPrice,
      strike_price:  g.strikePrice || null,
      grant_date:    g.grantDate,
      vesting_start: g.vestingStart || g.grantDate,
      vesting_years: g.vestingYears,
      vesting_cliff: g.vestingCliff || 1,
      annual_growth: g.annualGrowth,
      tax_rate:      g.taxRate,
      notes:         g.notes || null,
    };
  }

  function _rowToGrant(row) {
    return {
      id:           row.local_id || row.id,
      title:        row.title,
      type:         row.type,
      shares:       Number(row.shares),
      currentPrice: Number(row.current_price),
      strikePrice:  row.strike_price != null ? Number(row.strike_price) : null,
      grantDate:    row.grant_date,
      vestingStart: row.vesting_start || row.grant_date,
      vestingYears: Number(row.vesting_years),
      vestingCliff: Number(row.vesting_cliff),
      annualGrowth: Number(row.annual_growth),
      taxRate:      Number(row.tax_rate),
      notes:        row.notes || '',
    };
  }

  /* ============================================
     CALCULATOR SESSIONS  (table: calculator_sessions)
     ============================================ */

  async function saveCalcSession(entry) {
    const uid = _uid();
    const { error } = await _supa()
      .from('calculator_sessions')
      .upsert({
        user_id:       uid,
        local_id:      entry.id,
        name:          entry.name,
        tags:          entry.tags || [],
        snapshot_data: entry.data || {},
      }, { onConflict: 'local_id,user_id' });
    if (error) throw new Error('[DB] saveCalcSession: ' + error.message);
  }

  async function deleteCalcSession(localId) {
    const uid = _uid();
    const { error } = await _supa()
      .from('calculator_sessions')
      .delete()
      .eq('local_id', localId)
      .eq('user_id', uid);
    if (error) throw new Error('[DB] deleteCalcSession: ' + error.message);
  }

  async function loadCalcSessions() {
    const uid = _uid();
    const { data, error } = await _supa()
      .from('calculator_sessions')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false });
    if (error) throw new Error('[DB] loadCalcSessions: ' + error.message);
    return (data || []).map(row => ({
      id:      row.local_id || row.id,
      name:    row.name,
      tags:    row.tags || [],
      savedAt: row.created_at,
      data:    row.snapshot_data,
    }));
  }

  /* ============================================
     COMPENSATION  (table: equity_compensation)
     ============================================ */

  async function saveCompensation(comp) {
    const uid = _uid();
    const { error } = await _supa()
      .from('equity_compensation')
      .upsert({
        user_id:       uid,
        base_salary:   comp.baseSalary,
        annual_bonus:  comp.annualBonus,
        sign_on_bonus: comp.signOnBonus,
        equity_value:  comp.equityValue,
        other:         comp.other,
      }, { onConflict: 'user_id' });
    if (error) throw new Error('[DB] saveCompensation: ' + error.message);
  }

  async function loadCompensation() {
    const uid = _uid();
    const { data, error } = await _supa()
      .from('equity_compensation')
      .select('*')
      .eq('user_id', uid)
      .maybeSingle();
    if (error) throw new Error('[DB] loadCompensation: ' + error.message);
    if (!data) return null;
    return {
      baseSalary:  Number(data.base_salary),
      annualBonus: Number(data.annual_bonus),
      signOnBonus: Number(data.sign_on_bonus),
      equityValue: Number(data.equity_value),
      other:       Number(data.other),
    };
  }

  /* ============================================
     LOAD ALL USER DATA  (called on sign-in)
     Fetches from Supabase → hydrates Storage in-memory state.
     Safe to call multiple times (idempotent).
     ============================================ */

  async function loadAllUserData() {
    try {
      const [grants, sessions, comp] = await Promise.all([
        loadGrants(),
        loadCalcSessions(),
        loadCompensation(),
      ]);

      /* Hydrate in-memory Storage state */
      Storage.hydrate({
        grants:       grants,
        savedCalcs:   sessions,
        compensation: comp || undefined,
      });

      console.info(
        '[DB] Hydrated: grants=%d sessions=%d comp=%s',
        grants.length, sessions.length, comp ? 'yes' : 'none'
      );
    } catch (err) {
      /* Auth errors (e.g. not authenticated) are normal before login */
      if (!err.message.includes('not authenticated')) {
        console.error('[DB] loadAllUserData:', err.message);
      }
    }
  }

  /* ============================================
     VERIFY RLS  (development helper)
     Confirms user can only see their own rows.
     Returns { ok: true } or { ok: false, error }
     ============================================ */

  async function verifyRLS() {
    try {
      const uid = _uid();
      /* Attempt to read rows and verify all belong to current user */
      const { data: grants, error: ge } = await _supa()
        .from('equity_grants').select('user_id').limit(10);
      if (ge) return { ok: false, error: ge.message };
      const crossUser = (grants || []).filter(r => r.user_id !== uid);
      if (crossUser.length) return { ok: false, error: 'RLS BREACH: cross-user rows returned' };
      return { ok: true, uid, rowsChecked: (grants || []).length };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /* ============================================
     PUBLIC API
     ============================================ */

  return {
    /* Grants */
    saveGrant, deleteGrant, loadGrants,
    /* Sessions */
    saveCalcSession, deleteCalcSession, loadCalcSessions,
    /* Compensation */
    saveCompensation, loadCompensation,
    /* Bulk */
    loadAllUserData,
    /* Security */
    verifyRLS,
  };

})();
