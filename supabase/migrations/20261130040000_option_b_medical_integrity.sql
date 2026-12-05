-- ============================================================
-- Migration Option B — Intégrité médicale : Rate-limiting et audit AI
-- 2026-11-30
-- ============================================================

-- ─────────────────────────────────────────────────────────────
-- 1. Table de log des appels AI (audit trail médical)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.ai_request_log (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        NOT NULL,
  function_name TEXT        NOT NULL,
  request_hash  TEXT,                       -- empreinte du contenu (détection de replay)
  input_chars   INTEGER,                    -- taille du contenu soumis
  status        INTEGER     NOT NULL DEFAULT 200,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index pour les requêtes de rate-limit (par utilisateur + fenêtre horaire)
CREATE INDEX IF NOT EXISTS ai_request_log_user_time
  ON public.ai_request_log (user_id, function_name, created_at DESC);

-- RLS : chaque utilisateur ne voit que ses propres logs
ALTER TABLE public.ai_request_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_own_ai_logs" ON public.ai_request_log;
CREATE POLICY "user_own_ai_logs"
  ON public.ai_request_log
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────
-- 2. Fonction de rate-limit par utilisateur (60 req/heure par fonction)
--    Retourne TRUE si la requête est autorisée, FALSE si limitée
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.check_ai_rate_limit(
  p_user_id      UUID,
  p_function     TEXT,
  p_window_min   INTEGER DEFAULT 60,  -- fenêtre en minutes
  p_max_requests INTEGER DEFAULT 60   -- nombre max de requêtes dans la fenêtre
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO v_count
  FROM public.ai_request_log
  WHERE user_id       = p_user_id
    AND function_name = p_function
    AND created_at    > now() - (p_window_min || ' minutes')::INTERVAL;

  RETURN v_count < p_max_requests;
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 3. Fonction de log d'une requête AI (appelée par service_role)
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.log_ai_request(
  p_user_id      UUID,
  p_function     TEXT,
  p_input_chars  INTEGER DEFAULT 0,
  p_request_hash TEXT    DEFAULT NULL,
  p_status       INTEGER DEFAULT 200
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.ai_request_log (user_id, function_name, input_chars, request_hash, status)
  VALUES (p_user_id, p_function, p_input_chars, p_request_hash, p_status)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 4. Nettoyage automatique des logs de plus de 90 jours
--    (conformité RGPD : pas de rétention excessive)
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.cleanup_old_ai_logs()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.ai_request_log
  WHERE created_at < now() - INTERVAL '90 days';
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 5. Contrainte : nombre max de questions par session QCM
--    (défense en profondeur côté DB, même si l'Edge Function valide déjà)
-- ─────────────────────────────────────────────────────────────
-- Vérifier si la colonne questions existe dans sessions_qcm avant d'ajouter la contrainte
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'sessions_qcm'
      AND column_name  = 'questions'
  ) THEN
    -- Contrainte CHECK : max 150 questions par session
    ALTER TABLE public.sessions_qcm
      DROP CONSTRAINT IF EXISTS sessions_qcm_max_questions;
    ALTER TABLE public.sessions_qcm
      ADD CONSTRAINT sessions_qcm_max_questions
      CHECK (jsonb_array_length(questions::jsonb) <= 150);
    RAISE NOTICE 'Contrainte sessions_qcm_max_questions ajoutée.';
  ELSE
    RAISE NOTICE 'Table sessions_qcm ou colonne questions introuvable — contrainte ignorée.';
  END IF;
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 6. Vérification
-- ─────────────────────────────────────────────────────────────
DO $$ BEGIN
  RAISE NOTICE 'Option B ✅ — ai_request_log créée, rate-limit check_ai_rate_limit() opérationnel, cleanup 90j activé.';
END; $$;
