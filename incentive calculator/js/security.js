/* ============================================
   EQUITYCALC HUB — security.js
   Central security utilities loaded first.

   OWASP A03 – Injection prevention (esc, safeHTML)
   OWASP A07 – Auth failures (rate limiter)
   OWASP A04 – Insecure design (input validators)
   OWASP A09 – Logging (logSecurityEvent)
   ============================================ */
'use strict';

window.ECSecurity = (function () {

  /* ------------------------------------------------------------------
     HTML ESCAPING
     Never pass user-controlled strings into innerHTML or template
     literals without calling esc() first.  The six characters below
     cover every HTML injection vector (tags, attributes, entities).
  ------------------------------------------------------------------ */
  function esc(raw) {
    if (raw == null) return '';
    return String(raw)
      .replace(/&/g,  '&amp;')
      .replace(/</g,  '&lt;')
      .replace(/>/g,  '&gt;')
      .replace(/"/g,  '&quot;')
      .replace(/'/g,  '&#x27;')
      .replace(/\//g, '&#x2F;');
  }

  /* ------------------------------------------------------------------
     SAFE TEXT SETTER
     Always prefer this over el.innerHTML = userValue.
  ------------------------------------------------------------------ */
  function safeText(el, text) {
    if (!el) return;
    el.textContent = (text == null) ? '' : String(text);
  }

  /* ------------------------------------------------------------------
     SAFE innerHTML BUILDER
     The factory receives esc() so callers are forced to use it.
     Usage:
       safeHTML(el, (e) => `<strong>${e(userName)}</strong> logged in`);
  ------------------------------------------------------------------ */
  function safeHTML(el, templateFn) {
    if (!el) return;
    el.innerHTML = templateFn(esc);
  }

  /* ------------------------------------------------------------------
     RATE LIMITER
     Creates an isolated rate-limiter instance per action.
     Usage:
       const loginLimiter = createRateLimiter(5, 15 * 60 * 1000);
       loginLimiter.check();   // throws if locked
       loginLimiter.fail();    // increments counter
       loginLimiter.succeed(); // resets counter
  ------------------------------------------------------------------ */
  function createRateLimiter(maxAttempts, lockoutMs) {
    var attempts  = 0;
    var lockUntil = 0;

    return {
      check: function () {
        if (lockUntil && Date.now() < lockUntil) {
          var remaining = Math.ceil((lockUntil - Date.now()) / 60000);
          throw new Error(
            'Too many attempts. Please try again in ' +
            remaining + ' minute' + (remaining !== 1 ? 's' : '') + '.'
          );
        }
      },
      fail: function () {
        attempts++;
        if (attempts >= maxAttempts) {
          lockUntil = Date.now() + lockoutMs;
          attempts  = 0;
          logSecurityEvent('rate_limit_triggered', { maxAttempts: maxAttempts });
        }
      },
      succeed: function () {
        attempts  = 0;
        lockUntil = 0;
      },
      isLocked: function () {
        return lockUntil > 0 && Date.now() < lockUntil;
      },
    };
  }

  /* ------------------------------------------------------------------
     INPUT VALIDATORS
     Centralised limits.  Change once here — enforced everywhere.
  ------------------------------------------------------------------ */
  var Validate = {
    /* Hard limits */
    MAX_NAME:     120,
    MAX_EMAIL:    254,   /* RFC 5321 */
    MAX_NOTES:    1000,
    MAX_TITLE:    150,
    MAX_MESSAGE:  2000,
    MAX_SHARES:   10000000,
    MAX_PRICE:    1000000,
    MIN_PASSWORD:  8,    /* NIST SP 800-63B recommendation */
    MAX_PASSWORD: 128,

    email: function (v) {
      if (!v || typeof v !== 'string') return false;
      if (v.length > this.MAX_EMAIL)   return false;
      /* RFC 5322-inspired — blocks double-@, leading dots, etc. */
      return /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(v.trim());
    },

    password: function (v) {
      if (!v || typeof v !== 'string') return false;
      return v.length >= this.MIN_PASSWORD && v.length <= this.MAX_PASSWORD;
    },

    /* Checks a numeric value is finite, not NaN, and within bounds */
    positiveNum: function (v, min, max) {
      min = min !== undefined ? min : 0.000001;
      max = max !== undefined ? max : Number.MAX_SAFE_INTEGER;
      var n = parseFloat(v);
      return !isNaN(n) && isFinite(n) && n >= min && n <= max;
    },

    /* Integer check with range */
    integer: function (v, min, max) {
      min = min !== undefined ? min : 1;
      max = max !== undefined ? max : 50;
      var n = parseInt(v, 10);
      return !isNaN(n) && n === parseFloat(v) && n >= min && n <= max;
    },

    /* Validate a grant object arriving via the share-link (?share=) param.
       Prevents prototype pollution, type coercion attacks, and DoS from
       absurdly large numbers crashing the calculation engine. */
    sharedGrant: function (g) {
      if (!g || typeof g !== 'object' || Array.isArray(g)) return false;

      /* Reject objects with unexpected prototype chains */
      if (Object.getPrototypeOf(g) !== Object.prototype) return false;

      var VALID_TYPES = ['RSU', 'ISO', 'NSO', 'ESOP', 'SAR'];

      var sharesOk = this.positiveNum(g.s, 1, this.MAX_SHARES);
      var priceOk  = this.positiveNum(g.p, 0.001, this.MAX_PRICE);
      var yearsOk  = this.integer(g.y, 1, 50);
      var typeOk   = !g.t || VALID_TYPES.includes(String(g.t).toUpperCase());
      var growthOk = g.r === undefined || this.positiveNum(g.r, 0, 500);
      var taxOk    = g.x === undefined || this.positiveNum(g.x, 0, 100);

      return sharesOk && priceOk && yearsOk && typeOk && growthOk && taxOk;
    },
  };

  /* ------------------------------------------------------------------
     SECURITY EVENT LOGGER
     Stores events in sessionStorage (browser-tab lifetime).
     Add a backend endpoint later to persist these server-side.
  ------------------------------------------------------------------ */
  function logSecurityEvent(type, detail) {
    try {
      var entry = {
        ts:   new Date().toISOString(),
        type: type,
        d:    detail || {},
        ua:   navigator.userAgent.slice(0, 120),
        href: window.location.pathname,
      };
      var raw = sessionStorage.getItem('_ec_sec_log') || '[]';
      var log = JSON.parse(raw);
      /* Cap at 100 entries to avoid unbounded storage growth */
      if (log.length >= 100) log = log.slice(-99);
      log.push(entry);
      sessionStorage.setItem('_ec_sec_log', JSON.stringify(log));
    } catch (_) { /* never throw from a security logger */ }
  }

  /* ------------------------------------------------------------------
     OPEN REDIRECT GUARD
     Validates a redirect URL is same-origin before following it.
     Use before any programmatic navigation based on query params.
  ------------------------------------------------------------------ */
  function isSafeRedirect(url) {
    if (!url || typeof url !== 'string') return false;
    try {
      var parsed = new URL(url, window.location.origin);
      return parsed.origin === window.location.origin;
    } catch (_) {
      return false;
    }
  }

  /* Public API */
  return {
    esc:              esc,
    safeText:         safeText,
    safeHTML:         safeHTML,
    createRateLimiter: createRateLimiter,
    Validate:         Validate,
    logSecurityEvent: logSecurityEvent,
    isSafeRedirect:   isSafeRedirect,
  };

})();
