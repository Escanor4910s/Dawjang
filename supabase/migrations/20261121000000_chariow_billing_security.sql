-- ============================================================================
-- ÉTAPE 1 — SÉCURISATION ABONNEMENTS, PAIEMENTS CHARIOW & CORRECTION TRIGGERS
-- Corrige : P0-04, P0-07, P1-04, P1-05 de l'audit forensique DawJang
-- ============================================================================

-- 1. Mise à niveau idempotente de public.payments pour Chariow + anti-rejeu
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'chariow',
  provider_transaction_id TEXT,
  checkout_ref TEXT,
  plan_code TEXT NOT NULL,
  billing_cycle TEXT DEFAULT 'monthly',
  expected_amount_xof INTEGER NOT NULL DEFAULT 0,
  paid_amount_xof INTEGER,
  currency TEXT NOT NULL DEFAULT 'XOF',
  credits_granted INTEGER NOT NULL DEFAULT 0,
  duration_days INTEGER NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'failed', 'refunded', 'cancelled')),
  raw_payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'chariow',
  ADD COLUMN IF NOT EXISTS provider_transaction_id TEXT,
  ADD COLUMN IF NOT EXISTS checkout_ref TEXT,
  ADD COLUMN IF NOT EXISTS plan_code TEXT,
  ADD COLUMN IF NOT EXISTS billing_cycle TEXT DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS expected_amount_xof INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paid_amount_xof INTEGER,
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'XOF',
  ADD COLUMN IF NOT EXISTS credits_granted INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS duration_days INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS raw_payload JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_provider_tx_unique
  ON public.payments (provider, provider_transaction_id)
  WHERE provider_transaction_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_checkout_ref_unique
  ON public.payments (checkout_ref)
  WHERE checkout_ref IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_user_created
  ON public.payments (user_id, created_at DESC);

-- RLS stricte sur payments : l'étudiant peut uniquement LIRE ses propres paiements (zéro INSERT/UPDATE/DELETE client)
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own payments" ON public.payments;
CREATE POLICY "Users can view own payments"
  ON public.payments FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Service role can manage payments" ON public.payments;
CREATE POLICY "Service role can manage payments"
  ON public.payments FOR ALL
  USING (((SELECT auth.jwt()) ->> 'role') = 'service_role')
  WITH CHECK (((SELECT auth.jwt()) ->> 'role') = 'service_role');

-- 2. Correction P0-04 : Trigger protect_profile_fields (protège aussi plan_expires_at & credits, autorise service_role + RPC sécurisée)
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_bypass TEXT := COALESCE(current_setting('app.dawjang_billing_bypass', true), '');
BEGIN
  -- Autorise uniquement : service_role, RPC de facturation transactionnelle, ou admin vérifié
  IF v_jwt_role = 'service_role' OR current_user = 'service_role' OR v_bypass = 'on' OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- Verrouille les 4 colonnes sensibles contre toute falsification client
  NEW.plan := OLD.plan;
  NEW.plan_expires_at := OLD.plan_expires_at;
  NEW.plan_updated_at := OLD.plan_updated_at;
  NEW.credits := OLD.credits;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_fields_trigger ON public.profiles;
DROP TRIGGER IF EXISTS trg_protect_profile_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_fields();

-- 3. RPC sécurisée d'activation d'un paiement Chariow validé (corrige P0-04, P0-07, P1-04)
CREATE OR REPLACE FUNCTION public.activate_chariow_payment(
  p_user_id UUID,
  p_provider_tx_id TEXT,
  p_checkout_ref TEXT,
  p_plan_code TEXT,
  p_billing_cycle TEXT,
  p_paid_amount_xof INTEGER,
  p_duration_days INTEGER,
  p_credits_granted INTEGER,
  p_raw_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_status TEXT;
  v_old_plan TEXT;
  v_old_expires TIMESTAMPTZ;
  v_old_rank INTEGER;
  v_new_rank INTEGER;
  v_target_plan TEXT;
  v_new_expires TIMESTAMPTZ;
BEGIN
  -- Idempotence stricte : ne jamais créditer deux fois la même transaction Chariow
  SELECT status INTO v_existing_status
  FROM public.payments
  WHERE provider = 'chariow' AND provider_transaction_id = p_provider_tx_id
  LIMIT 1;

  IF v_existing_status = 'completed' THEN
    RETURN jsonb_build_object('status', 'already_processed', 'provider_tx_id', p_provider_tx_id);
  END IF;

  -- Verrouille la ligne du profil pour éviter toute race condition concurrente
  SELECT COALESCE(plan, 'gratuit'), plan_expires_at
  INTO v_old_plan, v_old_expires
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil introuvable pour user_id=%', p_user_id;
  END IF;

  -- Active le bypass local uniquement pour la transaction courante (zéro verrou global de table)
  PERFORM set_config('app.dawjang_billing_bypass', 'on', true);

  IF p_plan_code = 'credits' THEN
    -- Recharge de crédits pure : conserve le plan et l'échéance actuels
    UPDATE public.profiles
    SET
      credits = COALESCE(credits, 0) + GREATEST(0, p_credits_granted),
      plan_updated_at = now()
    WHERE id = p_user_id;

    v_target_plan := v_old_plan;
    v_new_expires := v_old_expires;
  ELSE
    -- Hiérarchie anti-arbitrage (P1-04) :
    -- gratuit = 0 | premium/pro/taoiste = 1 | major/napoleon = 2
    v_old_rank := CASE LOWER(COALESCE(v_old_plan, 'gratuit'))
      WHEN 'napoleon' THEN 2 WHEN 'major' THEN 2
      WHEN 'taoiste' THEN 1 WHEN 'pro' THEN 1 WHEN 'premium' THEN 1
      ELSE 0
    END;
    v_new_rank := CASE LOWER(COALESCE(p_plan_code, 'gratuit'))
      WHEN 'napoleon' THEN 2 WHEN 'major' THEN 2
      WHEN 'taoiste' THEN 1 WHEN 'pro' THEN 1 WHEN 'premium' THEN 1
      ELSE 0
    END;

    IF v_old_expires IS NOT NULL AND v_old_expires > now() THEN
      IF v_new_rank = v_old_rank THEN
        -- Renouvellement du même palier : prolonge à partir de l'échéance actuelle
        v_target_plan := LOWER(p_plan_code);
        v_new_expires := v_old_expires + make_interval(days => GREATEST(1, p_duration_days));
      ELSIF v_new_rank > v_old_rank THEN
        -- Upgrade vers un palier supérieur : démarre maintenant (empêche de convertir 1 an bas palier en 1 an haut palier)
        v_target_plan := LOWER(p_plan_code);
        v_new_expires := now() + make_interval(days => GREATEST(1, p_duration_days));
      ELSE
        -- Ne rétrograde jamais un palier supérieur encore actif : conserve le plan supérieur et accorde les crédits
        v_target_plan := v_old_plan;
        v_new_expires := v_old_expires;
      END IF;
    ELSE
      v_target_plan := LOWER(p_plan_code);
      v_new_expires := now() + make_interval(days => GREATEST(1, p_duration_days));
    END IF;

    UPDATE public.profiles
    SET
      plan = v_target_plan,
      plan_expires_at = v_new_expires,
      plan_updated_at = now(),
      credits = COALESCE(credits, 0) + GREATEST(0, p_credits_granted)
    WHERE id = p_user_id;
  END IF;

  -- Met à jour l'intention en attente si elle existe, sinon insère la transaction validée
  IF p_checkout_ref IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.payments WHERE checkout_ref = p_checkout_ref
  ) THEN
    UPDATE public.payments
    SET
      provider_transaction_id = p_provider_tx_id,
      paid_amount_xof = p_paid_amount_xof,
      status = 'completed',
      raw_payload = p_raw_payload,
      completed_at = now()
    WHERE checkout_ref = p_checkout_ref;
  ELSE
    INSERT INTO public.payments (
      user_id, provider, provider_transaction_id, checkout_ref,
      plan_code, billing_cycle, expected_amount_xof, paid_amount_xof,
      credits_granted, duration_days, status, raw_payload, completed_at
    )
    VALUES (
      p_user_id, 'chariow', p_provider_tx_id, p_checkout_ref,
      LOWER(p_plan_code), COALESCE(p_billing_cycle, 'monthly'),
      p_paid_amount_xof, p_paid_amount_xof,
      GREATEST(0, p_credits_granted), GREATEST(0, p_duration_days),
      'completed', p_raw_payload, now()
    );
  END IF;

  -- Notification temps réel dans le DawJang Notification Hub
  INSERT INTO public.notifications (user_id, title, message, type, category, link, action_label, read)
  VALUES (
    p_user_id,
    'Abonnement DawJang activé',
    format('Votre formule %s est active jusqu''au %s.', UPPER(v_target_plan), to_char(v_new_expires, 'DD/MM/YYYY')),
    'success',
    'system',
    '/subscription',
    'Voir ma souscription',
    false
  );

  RETURN jsonb_build_object(
    'status', 'activated',
    'plan', v_target_plan,
    'plan_expires_at', v_new_expires,
    'provider_tx_id', p_provider_tx_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.activate_chariow_payment(UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, INTEGER, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_chariow_payment(UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, INTEGER, JSONB) TO service_role;

-- 4. Correction P1-05 : Résiliation propre SANS DISABLE TRIGGER USER et avec remise à NULL de plan_expires_at
CREATE OR REPLACE FUNCTION public.cancel_user_subscription(p_user_id UUID DEFAULT auth.uid())
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
BEGIN
  IF v_jwt_role <> 'service_role' AND (v_caller IS NULL OR (v_caller <> p_user_id AND NOT public.is_admin())) THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;

  PERFORM set_config('app.dawjang_billing_bypass', 'on', true);

  UPDATE public.profiles
  SET
    plan = 'gratuit',
    plan_expires_at = NULL,
    plan_updated_at = now()
  WHERE id = p_user_id;

  RETURN jsonb_build_object('status', 'cancelled', 'plan', 'gratuit');
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_user_subscription(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_user_subscription(UUID) TO authenticated, service_role;
