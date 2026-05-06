/* ============================================
   EQUITYCALC HUB — auth.js
   Supabase Auth: signup / login / logout /
   password reset + recovery. Session persistence,
   protected routes, UI state management.

   Project: share incentive calculator
   Ref:     nvnunxgzzblgxxtivieo

   SECURITY HARDENING (OWASP A07):
   - Client-side brute-force / rate-limit guard on signIn (5 attempts → 15 min lockout)
   - All user-supplied values written via textContent, never innerHTML (OWASP A03)
   - sessionStorage cleared on sign-out to prevent residual data exposure
   - Minimum password length raised to 8 characters (NIST SP 800-63B)
   ============================================ */
'use strict';

window.Auth = (function () {

  let _user    = null;
  let _profile = null;
  let _listeners = [];

  /* Rate limiter: 5 failed logins → 15-minute lockout (OWASP A07) */
  const _loginLimiter = (typeof ECSecurity !== 'undefined')
    ? ECSecurity.createRateLimiter(5, 15 * 60 * 1000)
    : null;

  /* ============================================
     INIT  (awaited once on DOMContentLoaded)
     ============================================ */

  async function init() {
    if (!window._supa) {
      console.warn('[Auth] Supabase client not ready.');
      _updateUI();
      _bindModalEvents();
      _bindNavEvents();
      return;
    }

    /* Restore any existing session */
    const { data: { session } } = await window._supa.auth.getSession();
    if (session?.user) {
      _user = session.user;
      await _loadProfile();
      await _loadCloudData();
    }

    _updateUI();
    _bindModalEvents();
    _bindNavEvents();

    /* React to future auth state changes */
    window._supa.auth.onAuthStateChange(async (event, session) => {
      const wasAuth = !!_user;
      _user = session?.user || null;

      if (event === 'SIGNED_IN' && !wasAuth) {
        await _loadProfile();
        await _loadCloudData();
        _refreshDashboard();
        _fireListeners(event);
      }

      if (event === 'PASSWORD_RECOVERY') {
        _showPasswordUpdatePanel();
      }

      if (event === 'SIGNED_OUT') {
        _profile = null;
        if (typeof Storage !== 'undefined') Storage.clearAll();
        if (typeof MockData !== 'undefined') MockData.seed();
        _refreshDashboard();
        _fireListeners(event);
      }

      _updateUI();
      if (event !== 'PASSWORD_RECOVERY') _closeModal();
    });
  }

  /* ============================================
     AUTH OPERATIONS
     ============================================ */

  async function signUp(email, password, fullName) {
    const { data, error } = await window._supa.auth.signUp({
      email:   email.trim().toLowerCase(),
      password,
      options: { data: { full_name: (fullName || '').trim() } },
    });
    if (error) throw error;
    return data;
  }

  async function signIn(email, password) {
    /* Enforce client-side rate limit before hitting the network */
    if (_loginLimiter) _loginLimiter.check();

    const { data, error } = await window._supa.auth.signInWithPassword({
      email:    email.trim().toLowerCase(),
      password,
    });

    if (error) {
      /* Count the failure toward the lockout threshold */
      if (_loginLimiter) _loginLimiter.fail();
      if (typeof ECSecurity !== 'undefined') {
        ECSecurity.logSecurityEvent('login_failure', { email: email.trim().toLowerCase() });
      }
      throw error;
    }

    /* Reset counter on success */
    if (_loginLimiter) _loginLimiter.succeed();
    return data;
  }

  async function signOut() {
    /*
     * Clear sessionStorage BEFORE the network call so that a slow
     * response or network error can't leave sensitive data behind.
     * (OWASP A02 – Cryptographic Failures / data residue)
     */
    try { sessionStorage.removeItem('equitycalc_calc_draft'); } catch (_) {}
    try { sessionStorage.removeItem('_ec_sec_log'); } catch (_) {}

    const { error } = await window._supa.auth.signOut();
    if (error) throw error;
  }

  async function resetPassword(email) {
    const origin = window.location.origin;
    const page   = window.location.pathname.includes('dashboard') ? '/dashboard.html' : '/index.html';
    const { error } = await window._supa.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      { redirectTo: origin + page }
    );
    if (error) throw error;
  }

  async function updatePassword(newPassword) {
    const { error } = await window._supa.auth.updateUser({ password: newPassword });
    if (error) throw error;
  }

  /* ============================================
     PROFILE
     ============================================ */

  async function _loadProfile() {
    if (!_user) return;
    const { data } = await window._supa
      .from('profiles')
      .select('*')
      .eq('id', _user.id)
      .maybeSingle();
    _profile = data || null;
  }

  async function _loadCloudData() {
    if (!_user || typeof DB === 'undefined') return;
    if (typeof App !== 'undefined') App.showLoading('Loading your data…');
    try {
      await DB.loadAllUserData();
    } finally {
      if (typeof App !== 'undefined') App.hideLoading();
    }
  }

  function getDisplayName() {
    if (_profile?.full_name)            return _profile.full_name;
    if (_user?.user_metadata?.full_name) return _user.user_metadata.full_name;
    return _user?.email?.split('@')[0] || 'User';
  }

  /* ============================================
     UI UPDATES
     ============================================ */

  function _updateUI() {
    const isAuth = !!_user;

    /* ---- Navbar (both pages) ---- */
    const guestEl = document.getElementById('nav-auth-guest');
    const userEl  = document.getElementById('nav-auth-user');
    if (guestEl) guestEl.style.display = isAuth ? 'none' : 'flex';
    if (userEl)  userEl.style.display  = isAuth ? 'flex' : 'none';

    if (isAuth) {
      const name = getDisplayName();
      const avatarEl = document.getElementById('nav-user-avatar');
      const nameEl   = document.getElementById('nav-user-name');
      if (avatarEl) avatarEl.textContent = name[0].toUpperCase();
      if (nameEl)   nameEl.textContent   = name;

      /* Sidebar user section (dashboard) */
      const sidebarSection = document.getElementById('sidebar-user-section');
      const sidebarName    = document.getElementById('sidebar-user-name');
      const sidebarEmail   = document.getElementById('sidebar-user-email');
      const sidebarAvatar  = document.getElementById('sidebar-user-avatar');
      if (sidebarSection) sidebarSection.style.display = 'flex';
      if (sidebarName)    sidebarName.textContent    = name;
      if (sidebarEmail)   sidebarEmail.textContent   = _user.email || '';
      if (sidebarAvatar)  sidebarAvatar.textContent  = name[0].toUpperCase();

      const sidebarLoginBtn  = document.getElementById('sidebar-login-wrap');
      const sidebarLogoutBtn = document.getElementById('sidebar-logout-wrap');
      if (sidebarLoginBtn)  sidebarLoginBtn.style.display  = 'none';
      if (sidebarLogoutBtn) sidebarLogoutBtn.style.display = 'block';
    } else {
      const sidebarSection = document.getElementById('sidebar-user-section');
      if (sidebarSection) sidebarSection.style.display = 'none';

      const sidebarLoginBtn  = document.getElementById('sidebar-login-wrap');
      const sidebarLogoutBtn = document.getElementById('sidebar-logout-wrap');
      if (sidebarLoginBtn)  sidebarLoginBtn.style.display  = 'block';
      if (sidebarLogoutBtn) sidebarLogoutBtn.style.display = 'none';
    }

    /* ---- Save note on calculator page ---- */
    /*
     * SECURITY FIX (XSS – OWASP A03):
     * getDisplayName() returns user-controlled data (full name from signup).
     * Previously concatenated directly into innerHTML — a stored XSS vector.
     * Fix: build the node tree with textContent so no value is ever parsed as HTML.
     */
    const saveNote = document.querySelector('.form-note');
    if (saveNote) {
      saveNote.textContent = ''; /* clear existing content */
      if (isAuth) {
        const check   = document.createTextNode('✅ Signed in as ');
        const nameEl  = document.createElement('strong');
        nameEl.textContent = getDisplayName(); /* textContent cannot be injected as HTML */
        const suffix  = document.createTextNode(' — calculations saved to your account.');
        saveNote.appendChild(check);
        saveNote.appendChild(nameEl);
        saveNote.appendChild(suffix);
      } else {
        const lockTxt = document.createTextNode('🔒 ');
        const link    = document.createElement('a');
        link.href     = '#';
        link.textContent = 'Login';
        link.style.cssText = 'color:#2563eb;text-decoration:underline';
        link.id       = 'save-note-login-link';
        link.addEventListener('click', (e) => { e.preventDefault(); openModal('login'); });
        const suffix  = document.createTextNode(' to save calculations across devices.');
        saveNote.appendChild(lockTxt);
        saveNote.appendChild(link);
        saveNote.appendChild(suffix);
      }
    }

    /* ---- Dashboard auth wall ---- */
    _updateAuthWall(isAuth);
  }

  function _updateAuthWall(isAuth) {
    const wall    = document.getElementById('auth-wall');
    const appWrap = document.getElementById('app-layout');
    if (!wall || !appWrap) return;
    wall.style.display         = isAuth ? 'none'  : 'flex';
    appWrap.style.opacity      = isAuth ? '1'     : '0';
    appWrap.style.pointerEvents = isAuth ? ''     : 'none';
  }

  function _refreshDashboard() {
    if (typeof Grants     !== 'undefined') Grants.renderAll();
    if (typeof Overview   !== 'undefined') Overview.refresh();
    if (typeof SavedCalcs !== 'undefined') SavedCalcs.refresh();
    if (typeof Compensation !== 'undefined') Compensation.refresh();
  }

  /* ============================================
     PASSWORD UPDATE PANEL
     Shown after user clicks the recovery email link.
     ============================================ */

  function _showPasswordUpdatePanel() {
    openModal('update-password');
  }

  /* ============================================
     MODAL MANAGEMENT
     ============================================ */

  function openModal(tab) {
    const overlay = document.getElementById('auth-overlay');
    if (!overlay) return;
    overlay.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    if (tab) _switchTab(tab);
  }

  function _closeModal() {
    const overlay = document.getElementById('auth-overlay');
    if (overlay) overlay.style.display = 'none';
    document.body.style.overflow = '';
    _clearErrors();
  }

  function _switchTab(tab) {
    document.querySelectorAll('.auth-tab').forEach(btn =>
      btn.classList.toggle('active', btn.dataset.authTab === tab)
    );
    document.querySelectorAll('.auth-panel').forEach(p => p.classList.remove('active'));
    const panel = document.getElementById('auth-panel-' + tab);
    if (panel) panel.classList.add('active');
  }

  function _showError(panelId, msg) {
    const el = document.getElementById('auth-' + panelId + '-error');
    if (el) { el.textContent = msg; el.style.display = 'block'; }
  }

  function _clearErrors() {
    document.querySelectorAll('.auth-error').forEach(el => {
      el.textContent = '';
      el.style.display = 'none';
    });
  }

  function _setLoading(btnId, loading) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    const txt = btn.querySelector('.auth-btn-text');
    const ldr = btn.querySelector('.auth-btn-loader');
    if (txt) txt.style.display = loading ? 'none' : '';
    if (ldr) ldr.style.display = loading ? ''     : 'none';
    btn.disabled = loading;
  }

  /* ============================================
     BIND ALL MODAL EVENTS
     ============================================ */

  function _bindModalEvents() {
    /* Tab switching */
    document.querySelectorAll('.auth-tab').forEach(btn =>
      btn.addEventListener('click', () => _switchTab(btn.dataset.authTab))
    );

    /* Close button + backdrop */
    document.getElementById('auth-close')?.addEventListener('click', _closeModal);
    document.getElementById('auth-overlay')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) _closeModal();
    });

    /* ---- LOGIN ---- */
    const loginSubmit = document.getElementById('auth-login-submit');
    if (loginSubmit) {
      loginSubmit.addEventListener('click', async () => {
        const email    = document.getElementById('auth-login-email')?.value?.trim();
        const password = document.getElementById('auth-login-password')?.value;
        if (!email || !password) { _showError('login', 'Please enter your email and password.'); return; }
        _setLoading('auth-login-submit', true);
        try {
          await signIn(email, password);
        } catch (err) {
          _showError('login', err.message || 'Sign-in failed. Please check your credentials.');
        } finally {
          _setLoading('auth-login-submit', false);
        }
      });
    }

    ['auth-login-email', 'auth-login-password'].forEach(id => {
      document.getElementById(id)?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') document.getElementById('auth-login-submit')?.click();
      });
    });

    /* ---- SIGN UP ---- */
    const signupSubmit = document.getElementById('auth-signup-submit');
    if (signupSubmit) {
      signupSubmit.addEventListener('click', async () => {
        const name     = document.getElementById('auth-signup-name')?.value?.trim();
        const email    = document.getElementById('auth-signup-email')?.value?.trim();
        const password = document.getElementById('auth-signup-password')?.value;
        if (!email || !password) { _showError('signup', 'Email and password are required.'); return; }
        /* NIST SP 800-63B recommends a minimum of 8 characters */
        if (password.length < 8) { _showError('signup', 'Password must be at least 8 characters.'); return; }
        if (password.length > 128) { _showError('signup', 'Password is too long (max 128 characters).'); return; }
        _setLoading('auth-signup-submit', true);
        try {
          await signUp(email, password, name);
          const panel = document.getElementById('auth-panel-signup');
          if (panel) {
            /*
             * SECURITY FIX (XSS – OWASP A03):
             * email is user-supplied; injecting it via template literal into
             * innerHTML allowed script injection (e.g. email = '"><script>...').
             * Fix: build DOM nodes directly — textContent cannot be parsed as markup.
             * Also removed the inline onclick="" attribute (violates CSP script-src).
             */
            panel.innerHTML = '';
            const wrap = document.createElement('div');
            wrap.style.cssText = 'text-align:center;padding:8px 0 4px';

            const icon = document.createElement('div');
            icon.style.cssText = 'font-size:2.8rem;margin-bottom:14px';
            icon.textContent = '✉️';

            const heading = document.createElement('h3');
            heading.style.cssText = 'font-size:1.05rem;font-weight:700;margin-bottom:8px;color:#0f172a';
            heading.textContent = 'Check your email';

            const body = document.createElement('p');
            body.style.cssText = 'color:#64748b;font-size:.875rem;line-height:1.5';
            body.textContent = 'A confirmation link has been sent to ';
            const emailStrong = document.createElement('strong');
            emailStrong.textContent = email; /* safe — textContent never parsed as HTML */
            body.appendChild(emailStrong);
            body.appendChild(document.createTextNode('. Please verify your email, then sign in.'));

            const closeBtn = document.createElement('button');
            closeBtn.className = 'btn btn-outline';
            closeBtn.style.cssText = 'margin-top:20px;width:100%';
            closeBtn.textContent = 'Close';
            closeBtn.addEventListener('click', _closeModal);

            wrap.appendChild(icon);
            wrap.appendChild(heading);
            wrap.appendChild(body);
            wrap.appendChild(closeBtn);
            panel.appendChild(wrap);
          }
        } catch (err) {
          _showError('signup', err.message || 'Sign-up failed. Please try again.');
        } finally {
          _setLoading('auth-signup-submit', false);
        }
      });
    }

    ['auth-signup-name', 'auth-signup-email', 'auth-signup-password'].forEach(id => {
      document.getElementById(id)?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') document.getElementById('auth-signup-submit')?.click();
      });
    });

    /* ---- FORGOT PASSWORD ---- */
    document.getElementById('auth-forgot-link')?.addEventListener('click', (e) => {
      e.preventDefault();
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.auth-panel').forEach(p => p.classList.remove('active'));
      document.getElementById('auth-panel-reset')?.classList.add('active');
    });

    document.getElementById('auth-back-to-login')?.addEventListener('click', (e) => {
      e.preventDefault(); _switchTab('login');
    });
    document.getElementById('auth-back-from-reset')?.addEventListener('click', () => _switchTab('login'));

    /* ---- RESET SUBMIT ---- */
    const resetSubmit = document.getElementById('auth-reset-submit');
    if (resetSubmit) {
      resetSubmit.addEventListener('click', async () => {
        const email = document.getElementById('auth-reset-email')?.value?.trim();
        if (!email) { _showError('reset', 'Please enter your email address.'); return; }
        resetSubmit.disabled    = true;
        resetSubmit.textContent = 'Sending…';
        try {
          await resetPassword(email);
          document.querySelectorAll('.auth-panel').forEach(p => p.classList.remove('active'));
          document.getElementById('auth-panel-reset-sent')?.classList.add('active');
        } catch (err) {
          _showError('reset', err.message || 'Could not send reset email. Please try again.');
        } finally {
          resetSubmit.disabled    = false;
          resetSubmit.textContent = 'Send Reset Link';
        }
      });
    }

    /* ---- UPDATE PASSWORD (after recovery link click) ---- */
    const updatePwSubmit = document.getElementById('auth-update-password-submit');
    if (updatePwSubmit) {
      updatePwSubmit.addEventListener('click', async () => {
        const pw1 = document.getElementById('auth-new-password')?.value;
        const pw2 = document.getElementById('auth-new-password-confirm')?.value;
        if (!pw1 || pw1.length < 8) {
          _showError('update-password', 'Password must be at least 8 characters.');
          return;
        }
        if (pw1.length > 128) {
          _showError('update-password', 'Password is too long (max 128 characters).');
          return;
        }
        if (pw1 !== pw2) {
          _showError('update-password', 'Passwords do not match.');
          return;
        }
        _setLoading('auth-update-password-submit', true);
        try {
          await updatePassword(pw1);
          const panel = document.getElementById('auth-panel-update-password');
          if (panel) {
            /* SECURITY FIX: replaced inline onclick with addEventListener (CSP compliance) */
            panel.innerHTML = '';
            const wrap = document.createElement('div');
            wrap.style.cssText = 'text-align:center;padding:8px 0 4px';

            const icon = document.createElement('div');
            icon.style.cssText = 'font-size:2.8rem;margin-bottom:14px';
            icon.textContent = '✅';

            const heading = document.createElement('h3');
            heading.style.cssText = 'font-size:1.05rem;font-weight:700;margin-bottom:8px;color:#0f172a';
            heading.textContent = 'Password updated';

            const body = document.createElement('p');
            body.style.cssText = 'color:#64748b;font-size:.875rem';
            body.textContent = 'Your password has been changed successfully.';

            const contBtn = document.createElement('button');
            contBtn.className = 'btn btn-primary';
            contBtn.style.cssText = 'margin-top:20px;width:100%';
            contBtn.textContent = 'Continue';
            contBtn.addEventListener('click', _closeModal);

            wrap.appendChild(icon);
            wrap.appendChild(heading);
            wrap.appendChild(body);
            wrap.appendChild(contBtn);
            panel.appendChild(wrap);
          }
        } catch (err) {
          _showError('update-password', err.message || 'Could not update password.');
        } finally {
          _setLoading('auth-update-password-submit', false);
        }
      });
    }

    /* Auth wall buttons */
    document.getElementById('auth-wall-login-btn')?.addEventListener('click',  () => openModal('login'));
    document.getElementById('auth-wall-signup-btn')?.addEventListener('click', () => openModal('signup'));
  }

  /* ============================================
     NAV BUTTON EVENTS
     ============================================ */

  function _bindNavEvents() {
    document.getElementById('nav-login-btn')?.addEventListener('click',  () => openModal('login'));
    document.getElementById('nav-signup-btn')?.addEventListener('click', () => openModal('signup'));
    document.getElementById('nav-logout-btn')?.addEventListener('click', async () => {
      try { await signOut(); } catch (err) { console.error('[Auth] Logout error:', err); }
    });
    document.getElementById('sidebar-logout-btn')?.addEventListener('click', async () => {
      try { await signOut(); } catch (err) { console.error('[Auth] Logout error:', err); }
    });
    document.getElementById('sidebar-login-btn')?.addEventListener('click', () => openModal('login'));
  }

  /* ============================================
     LISTENERS
     ============================================ */

  function _fireListeners(event) {
    _listeners.forEach(fn => { try { fn(event, _user); } catch (_) {} });
  }

  /* ============================================
     PUBLIC API
     ============================================ */

  return {
    init,
    signUp,
    signIn,
    signOut,
    resetPassword,
    updatePassword,
    openModal,
    closeModal:      _closeModal,
    getUser:         () => _user,
    getProfile:      () => _profile,
    isAuthenticated: () => !!_user,
    getDisplayName,
    onAuthChange:    (fn) => _listeners.push(fn),
  };

})();
