-- ============================================================================
-- HOTFIX LIVE DB — NETTOYAGE DES RÉSIDUS LEGACY BLOQUANTS SUR PROFILES & PAYMENTS
-- Identifié lors de la vérification en lecture seule du catalogue PostgreSQL :
-- 1. Supprime l'ancien trigger `protect_profile_fields` (qui appelait encore
--    `protect_profile_sensitive_fields()` et annulait silencieusement les
--    mises à jour de `activate_chariow_payment` et `cancel_user_subscription`).
-- 2. Supprime l'ancienne surcharge 0-argument `cancel_user_subscription()`
--    qui faisait encore `ALTER TABLE public.profiles DISABLE TRIGGER USER`.
-- 3. Assouplit les anciennes contraintes PayTech de `public.payments`
--    (`plan_id`, `amount`, `billing_cycle`, `status`) pour accepter
--    `taoiste`, `napoleon`, `credits`, `semester`, `one_time`, `cancelled`.
-- 4. Active Supabase Realtime sur `public.payments` et `public.profiles`.
-- ============================================================================

-- 1. Supprime le trigger legacy zombie sur public.profiles (ne garde que trg_protect_profile_fields)
DROP TRIGGER IF EXISTS protect_profile_fields ON public.profiles;
DROP FUNCTION IF EXISTS public.protect_profile_sensitive_fields();

-- 2. Supprime l'ancienne surcharge 0-argument dangereuse (ne garde que cancel_user_subscription(uuid))
DROP FUNCTION IF EXISTS public.cancel_user_subscription();

-- 3. Met à jour les contraintes legacy sur public.payments pour Chariow
ALTER TABLE public.payments
  ALTER COLUMN plan_id DROP NOT NULL,
  ALTER COLUMN amount DROP NOT NULL,
  ALTER COLUMN billing_cycle DROP NOT NULL;

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_plan_id_check;
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_billing_cycle_check;
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_status_check;
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_amount_check;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_billing_cycle_check
    CHECK (billing_cycle IS NULL OR billing_cycle IN ('monthly', 'semester', 'yearly', 'one_time')),
  ADD CONSTRAINT payments_status_check
    CHECK (status IN ('pending', 'completed', 'failed', 'refunded', 'cancelled')),
  ADD CONSTRAINT payments_amount_check
    CHECK (amount IS NULL OR amount >= 0);

-- 4. Ajoute public.payments et public.profiles à la publication Realtime si absents
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'payments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
  END IF;
END;
$$;
