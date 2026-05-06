/* ============================================
   INCENTIVECALC — supabase-client.js
   Initialises the Supabase browser client.

   Project: share incentive calculator
   Ref:     nvnunxgzzblgxxtivieo
   URL:     https://nvnunxgzzblgxxtivieo.supabase.co

   SAFETY: NEVER reference gveqrvurwvwekwmgbolh (App final)
   ============================================ */
'use strict';

(function () {
  const cfg = window.EQUITYCALC_CONFIG;

  if (!cfg || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    console.error('[EquityCalc] Missing Supabase config. Check js/config.js.');
    return;
  }

  /* Safety guard — refuse to start if wrong project is somehow loaded */
  if (cfg.PROJECT_REF !== 'nvnunxgzzblgxxtivieo') {
    console.error(
      '[EquityCalc] WRONG PROJECT DETECTED. Expected nvnunxgzzblgxxtivieo, got',
      cfg.PROJECT_REF,
      '— aborting Supabase init.'
    );
    return;
  }

  if (typeof supabase === 'undefined' || typeof supabase.createClient !== 'function') {
    console.error('[EquityCalc] Supabase CDN not loaded. Check script tags in HTML.');
    return;
  }

  window._supa = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: {
      autoRefreshToken:   true,
      persistSession:     true,
      detectSessionInUrl: true,
    },
  });

  console.info(
    '[EquityCalc] Supabase client ready.',
    'Project:', cfg.PROJECT_REF,
    'URL:', cfg.SUPABASE_URL
  );
})();
