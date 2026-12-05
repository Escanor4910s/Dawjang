-- ============================================================================
-- MIGRATION SPRINT 1 — COLMATAGE P0/P1 :
-- 1. Verrouillage INSERT/UPDATE des colonnes d'abonnement sur public.profiles
-- 2. Suppression de la policy résiduelle sur public.user_badges
-- 3. Fermeture stricte de la faille auth.uid() IS NULL sur sessions_qcm & user_quizzes
-- 4. Ledger atomique de crédits IA (Reserve -> Commit / Refund + fair-use mensuel)
-- 5. Verrouillage EXECUTE des RPC de rate-limit & audit IA au service_role
-- ============================================================================

-- 1. VERROUILLAGE DES COLONNES D'ABONNEMENT SUR public.profiles (INSERT + UPDATE)
-- Préserve service_role, la variable de bypass des webhooks Chariow et les admins vérifiés.
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_bypass   TEXT := COALESCE(current_setting('app.dawjang_billing_bypass', true), '');
BEGIN
  IF v_jwt_role = 'service_role'
     OR current_user IN ('service_role', 'postgres', 'supabase_admin')
     OR v_bypass = 'on'
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.plan := 'gratuit';
    NEW.plan_expires_at := NULL;
    NEW.plan_updated_at := NULL;
    NEW.credits := 0;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.plan IS DISTINCT FROM OLD.plan
       OR NEW.plan_expires_at IS DISTINCT FROM OLD.plan_expires_at
       OR NEW.credits IS DISTINCT FROM OLD.credits THEN
      RAISE EXCEPTION 'Modification non autorisée du plan d''abonnement ou des crédits.'
        USING ERRCODE = '42501';
    END IF;
    NEW.plan_updated_at := OLD.plan_updated_at;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_fields_trigger ON public.profiles;
DROP TRIGGER IF EXISTS trg_protect_profile_fields ON public.profiles;
DROP TRIGGER IF EXISTS trg_guard_profile_billing ON public.profiles;
CREATE TRIGGER trg_protect_profile_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_fields();

-- Nettoyage des policies doublonnées/résiduelles sur profiles et user_badges
DROP POLICY IF EXISTS "Users can update own profile." ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own badges" ON public.user_badges;
DROP POLICY IF EXISTS "Users can insert their own badges" ON public.user_badges;

-- 2. FERMETURE DE LA FAILLE CRITIQUE auth.uid() IS NULL SUR sessions_qcm & user_quizzes
CREATE TABLE IF NOT EXISTS public.sessions_qcm (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  qcm_base_id TEXT,
  parameters JSONB DEFAULT '{}'::jsonb,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  user_answers JSONB DEFAULT '{}'::jsonb,
  score INTEGER DEFAULT 0,
  unique_hash TEXT,
  status TEXT DEFAULT 'in_progress',
  session_started TIMESTAMPTZ DEFAULT now(),
  session_ended TIMESTAMPTZ,
  time_elapsed INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT DEFAULT 'Médecine',
  quiz JSONB NOT NULL,
  unique_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_qcm_user_id ON public.sessions_qcm (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_qcm_unique_hash ON public.sessions_qcm (unique_hash);
CREATE INDEX IF NOT EXISTS idx_user_quizzes_user_id ON public.user_quizzes (user_id);
CREATE INDEX IF NOT EXISTS idx_user_quizzes_created_at ON public.user_quizzes (created_at DESC);

ALTER TABLE public.sessions_qcm ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_quizzes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.sessions_qcm FROM anon;
REVOKE ALL ON public.user_quizzes FROM anon;

DROP POLICY IF EXISTS "Users can view their own sessions_qcm" ON public.sessions_qcm;
DROP POLICY IF EXISTS "Users can insert their own sessions_qcm" ON public.sessions_qcm;
DROP POLICY IF EXISTS "Users can update their own sessions_qcm" ON public.sessions_qcm;
DROP POLICY IF EXISTS "Users can delete their own sessions_qcm" ON public.sessions_qcm;
DROP POLICY IF EXISTS "sessions_qcm_owner_all" ON public.sessions_qcm;

CREATE POLICY "sessions_qcm_owner_all"
  ON public.sessions_qcm
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can view their own quizzes" ON public.user_quizzes;
DROP POLICY IF EXISTS "Users can insert their own quizzes" ON public.user_quizzes;
DROP POLICY IF EXISTS "Users can update their own quizzes" ON public.user_quizzes;
DROP POLICY IF EXISTS "Users can delete their own quizzes" ON public.user_quizzes;
DROP POLICY IF EXISTS "user_quizzes_owner_all" ON public.user_quizzes;

CREATE POLICY "user_quizzes_owner_all"
  ON public.user_quizzes
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 3. LEDGER ATOMIQUE DE CRÉDITS / QUOTAS IA (RESERVE -> COMMIT / REFUND + FAIR-USE MENSUEL)
CREATE TABLE IF NOT EXISTS public.ai_credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  feature TEXT NOT NULL CHECK (feature IN ('qcm_std', 'qcm_expert', 'ocr_pages', 'summary', 'mor_chat')),
  units INTEGER NOT NULL CHECK (units > 0),
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'committed', 'refunded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, request_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_credit_ledger_user_month
  ON public.ai_credit_ledger (user_id, feature, created_at DESC)
  WHERE status IN ('reserved', 'committed');

ALTER TABLE public.ai_credit_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_credit_ledger FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_credit_ledger TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_ai_units(
  p_user_id UUID,
  p_request_id TEXT,
  p_feature TEXT,
  p_units INTEGER,
  p_daily_limit INTEGER,
  p_monthly_limit INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.ai_credit_ledger%ROWTYPE;
  v_used_day INTEGER;
  v_used_month INTEGER;
BEGIN
  IF p_units < 1 OR p_units > 100 THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'invalid_units');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_user_id::text || ':' || p_feature));

  SELECT * INTO v_existing
  FROM public.ai_credit_ledger
  WHERE user_id = p_user_id AND request_id = p_request_id;

  IF FOUND AND v_existing.status IN ('reserved', 'committed') THEN
    RETURN jsonb_build_object('allowed', true, 'idempotent', true, 'ledger_id', v_existing.id);
  END IF;

  -- Libère les réservations orphelines après 5 minutes
  UPDATE public.ai_credit_ledger
  SET status = 'refunded', updated_at = now()
  WHERE user_id = p_user_id
    AND status = 'reserved'
    AND created_at < now() - interval '5 minutes';

  SELECT COALESCE(SUM(units), 0) INTO v_used_day
  FROM public.ai_credit_ledger
  WHERE user_id = p_user_id
    AND feature = p_feature
    AND status IN ('reserved', 'committed')
    AND created_at >= date_trunc('day', now());

  SELECT COALESCE(SUM(units), 0) INTO v_used_month
  FROM public.ai_credit_ledger
  WHERE user_id = p_user_id
    AND feature = p_feature
    AND status IN ('reserved', 'committed')
    AND created_at >= date_trunc('month', now());

  IF (v_used_day + p_units > p_daily_limit) OR (v_used_month + p_units > p_monthly_limit) THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'remaining_day', GREATEST(0, p_daily_limit - v_used_day),
      'remaining_month', GREATEST(0, p_monthly_limit - v_used_month)
    );
  END IF;

  INSERT INTO public.ai_credit_ledger (user_id, request_id, feature, units, status)
  VALUES (p_user_id, p_request_id, p_feature, p_units, 'reserved')
  ON CONFLICT (user_id, request_id) DO UPDATE
    SET status = 'reserved', units = EXCLUDED.units, updated_at = now()
  RETURNING id INTO v_existing.id;

  RETURN jsonb_build_object(
    'allowed', true,
    'ledger_id', v_existing.id,
    'remaining_day', GREATEST(0, p_daily_limit - v_used_day - p_units),
    'remaining_month', GREATEST(0, p_monthly_limit - v_used_month - p_units)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_ai_units(
  p_user_id UUID,
  p_request_id TEXT,
  p_new_status TEXT,
  p_actual_units INTEGER DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_new_status NOT IN ('committed', 'refunded') THEN
    RAISE EXCEPTION 'Statut invalide';
  END IF;

  UPDATE public.ai_credit_ledger
  SET status = p_new_status,
      units = COALESCE(LEAST(units, GREATEST(1, p_actual_units)), units),
      updated_at = now()
  WHERE user_id = p_user_id
    AND request_id = p_request_id
    AND status = 'reserved';
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_ai_units(UUID, TEXT, TEXT, INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_ai_units(UUID, TEXT, TEXT, INTEGER, INTEGER, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.finalize_ai_units(UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_ai_units(UUID, TEXT, TEXT, INTEGER) TO service_role;

-- Verrouillage des RPC d'audit/rate-limit déjà créées en Option B
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND proname = 'check_ai_rate_limit') THEN
    REVOKE ALL ON FUNCTION public.check_ai_rate_limit(UUID, TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.check_ai_rate_limit(UUID, TEXT, INTEGER, INTEGER) TO service_role;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND proname = 'log_ai_request') THEN
    REVOKE ALL ON FUNCTION public.log_ai_request(UUID, TEXT, INTEGER, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.log_ai_request(UUID, TEXT, INTEGER, TEXT, INTEGER) TO service_role;
  END IF;
END;
$$;
