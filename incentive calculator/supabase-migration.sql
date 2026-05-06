-- =============================================
-- EQUITYCALC HUB — Database Migration v1
-- Project:  share incentive calculator
-- Ref:      nvnunxgzzblgxxtivieo
-- URL:      https://nvnunxgzzblgxxtivieo.supabase.co
--
-- HOW TO RUN:
--   1. Open https://supabase.com/dashboard/project/nvnunxgzzblgxxtivieo/sql/new
--   2. Paste this entire file
--   3. Click "Run"
--   4. Verify with:  SELECT tablename FROM pg_tables WHERE schemaname = 'public';
-- =============================================

-- SAFETY CHECK: refuse if wrong project (this is advisory — Supabase ignores DO blocks
-- that have no effect, but the comment serves as a human checkpoint)
-- Expected: nvnunxgzzblgxxtivieo

-- ============================================================
-- Helper: auto-update updated_at on any row change
-- ============================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE PLPGSQL AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================
-- TABLE: profiles
-- One row per authenticated user; auto-created by trigger.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id         UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email      TEXT NOT NULL,
  full_name  TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- RLS: users can only read/write their own row
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profiles' AND policyname='profiles_select_own') THEN
    CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT USING (auth.uid() = id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profiles' AND policyname='profiles_insert_own') THEN
    CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='profiles' AND policyname='profiles_update_own') THEN
    CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (auth.uid() = id);
  END IF;
END $$;

-- Trigger: auto-create profile row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE PLPGSQL SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', SPLIT_PART(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();


-- ============================================================
-- TABLE: calculator_sessions
-- Saved calculations (full JSON snapshot per session).
-- ============================================================
CREATE TABLE IF NOT EXISTS public.calculator_sessions (
  id            UUID        DEFAULT GEN_RANDOM_UUID() PRIMARY KEY,
  user_id       UUID        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  local_id      TEXT,                            -- app-side string ID (e.g. id_abc123)
  name          TEXT        NOT NULL DEFAULT 'Untitled Calculation',
  tags          TEXT[]      DEFAULT '{}',
  snapshot_data JSONB       NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (local_id, user_id)
);

ALTER TABLE public.calculator_sessions ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='calculator_sessions' AND policyname='sessions_select_own') THEN
    CREATE POLICY "sessions_select_own" ON public.calculator_sessions FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='calculator_sessions' AND policyname='sessions_insert_own') THEN
    CREATE POLICY "sessions_insert_own" ON public.calculator_sessions FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='calculator_sessions' AND policyname='sessions_update_own') THEN
    CREATE POLICY "sessions_update_own" ON public.calculator_sessions FOR UPDATE USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='calculator_sessions' AND policyname='sessions_delete_own') THEN
    CREATE POLICY "sessions_delete_own" ON public.calculator_sessions FOR DELETE USING (auth.uid() = user_id);
  END IF;
END $$;

DROP TRIGGER IF EXISTS sessions_updated_at ON public.calculator_sessions;
CREATE TRIGGER sessions_updated_at
  BEFORE UPDATE ON public.calculator_sessions
  FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();


-- ============================================================
-- TABLE: equity_grants
-- Each user's individual equity grants (RSU / ISO / NSO / ESOP).
-- ============================================================
CREATE TABLE IF NOT EXISTS public.equity_grants (
  id            UUID        DEFAULT GEN_RANDOM_UUID() PRIMARY KEY,
  user_id       UUID        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  local_id      TEXT,                            -- app-side string ID
  title         TEXT        NOT NULL,
  type          TEXT        NOT NULL CHECK (type IN ('RSU','ISO','NSO','ESOP')),
  shares        NUMERIC     NOT NULL,
  current_price NUMERIC     NOT NULL,
  strike_price  NUMERIC,                         -- NULL for RSU / ESOP
  grant_date    DATE        NOT NULL,
  vesting_start DATE,
  vesting_years INTEGER     NOT NULL DEFAULT 4,
  vesting_cliff NUMERIC     NOT NULL DEFAULT 1,
  annual_growth NUMERIC     NOT NULL DEFAULT 10,
  tax_rate      NUMERIC     NOT NULL DEFAULT 30,
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (local_id, user_id)
);

ALTER TABLE public.equity_grants ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='equity_grants' AND policyname='grants_select_own') THEN
    CREATE POLICY "grants_select_own" ON public.equity_grants FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='equity_grants' AND policyname='grants_insert_own') THEN
    CREATE POLICY "grants_insert_own" ON public.equity_grants FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='equity_grants' AND policyname='grants_update_own') THEN
    CREATE POLICY "grants_update_own" ON public.equity_grants FOR UPDATE USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='equity_grants' AND policyname='grants_delete_own') THEN
    CREATE POLICY "grants_delete_own" ON public.equity_grants FOR DELETE USING (auth.uid() = user_id);
  END IF;
END $$;

DROP TRIGGER IF EXISTS grants_updated_at ON public.equity_grants;
CREATE TRIGGER grants_updated_at
  BEFORE UPDATE ON public.equity_grants
  FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();


-- ============================================================
-- TABLE: equity_compensation
-- One row per user; stores total comp breakdown.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.equity_compensation (
  id            UUID        DEFAULT GEN_RANDOM_UUID() PRIMARY KEY,
  user_id       UUID        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  base_salary   NUMERIC     NOT NULL DEFAULT 150000,
  annual_bonus  NUMERIC     NOT NULL DEFAULT 0,
  sign_on_bonus NUMERIC     NOT NULL DEFAULT 0,
  equity_value  NUMERIC     NOT NULL DEFAULT 0,
  other         NUMERIC     NOT NULL DEFAULT 0,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.equity_compensation ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='equity_compensation' AND policyname='comp_select_own') THEN
    CREATE POLICY "comp_select_own" ON public.equity_compensation FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='equity_compensation' AND policyname='comp_insert_own') THEN
    CREATE POLICY "comp_insert_own" ON public.equity_compensation FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='equity_compensation' AND policyname='comp_update_own') THEN
    CREATE POLICY "comp_update_own" ON public.equity_compensation FOR UPDATE USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='equity_compensation' AND policyname='comp_delete_own') THEN
    CREATE POLICY "comp_delete_own" ON public.equity_compensation FOR DELETE USING (auth.uid() = user_id);
  END IF;
END $$;

DROP TRIGGER IF EXISTS comp_updated_at ON public.equity_compensation;
CREATE TRIGGER comp_updated_at
  BEFORE UPDATE ON public.equity_compensation
  FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();


-- ============================================================
-- VERIFY  (run this SELECT after migration to confirm tables)
-- ============================================================
SELECT
  tablename,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('profiles','calculator_sessions','equity_grants','equity_compensation')
ORDER BY tablename;
