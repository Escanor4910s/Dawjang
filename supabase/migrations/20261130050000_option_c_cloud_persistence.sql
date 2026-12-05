-- ============================================================
-- Migration Option C — Persistance cloud : sync & conflits
-- 2026-11-30
-- ============================================================

-- ─────────────────────────────────────────────────────────────
-- 1. Table de log des conflits de synchronisation
--    (détecte quand un client offline tente d'écrire des données
--     plus anciennes que la version cloud)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.sync_conflict_log (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID        NOT NULL,
  entity_kind  TEXT        NOT NULL CHECK (entity_kind IN ('quiz','flashcard','course','summary')),
  entity_id    TEXT        NOT NULL,
  client_ts    TIMESTAMPTZ,           -- horodatage côté client
  server_ts    TIMESTAMPTZ,           -- horodatage de la version serveur
  resolution   TEXT        NOT NULL DEFAULT 'server_wins'
                           CHECK (resolution IN ('server_wins','client_wins','manual')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sync_conflict_log_user
  ON public.sync_conflict_log (user_id, created_at DESC);

ALTER TABLE public.sync_conflict_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_own_sync_conflicts" ON public.sync_conflict_log;
CREATE POLICY "user_own_sync_conflicts"
  ON public.sync_conflict_log
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────
-- 2. Fonction de résolution de conflit "server wins" (last-write-wins côté serveur)
--    Appelée via service_role depuis la sync engine si nécessaire
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.resolve_sync_conflict(
  p_user_id     UUID,
  p_kind        TEXT,
  p_entity_id   TEXT,
  p_client_ts   TIMESTAMPTZ,
  p_server_ts   TIMESTAMPTZ
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_resolution TEXT := 'server_wins';
BEGIN
  -- Si le client a une version plus récente → client_wins
  IF p_client_ts IS NOT NULL AND p_server_ts IS NOT NULL AND p_client_ts > p_server_ts THEN
    v_resolution := 'client_wins';
  END IF;

  INSERT INTO public.sync_conflict_log (user_id, entity_kind, entity_id, client_ts, server_ts, resolution)
  VALUES (p_user_id, p_kind, p_entity_id, p_client_ts, p_server_ts, v_resolution);

  RETURN v_resolution;
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 3. Contrainte : un utilisateur ne peut pas mettre à jour
--    une entité appartenant à un autre utilisateur
--    (défense en profondeur sur quizzes, flashcards, summaries)
-- ─────────────────────────────────────────────────────────────
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['quizzes', 'flashcards', 'summaries', 'courses'] LOOP
    -- Vérifier que la table existe et a une colonne user_id
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name   = t
        AND column_name  = 'user_id'
    ) THEN
      -- Supprimer et recréer la policy "owner only write"
      EXECUTE format(
        'DROP POLICY IF EXISTS "owner_only_write_%s" ON public.%I',
        t, t
      );
      EXECUTE format(
        'CREATE POLICY "owner_only_write_%s"
          ON public.%I
          FOR ALL
          TO authenticated
          USING (user_id = auth.uid())
          WITH CHECK (user_id = auth.uid())',
        t, t
      );
      RAISE NOTICE 'Policy owner_only_write créée sur table %', t;
    ELSE
      RAISE NOTICE 'Table % sans colonne user_id — ignorée', t;
    END IF;
  END LOOP;
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 4. Nettoyage automatique des conflits de plus de 30 jours
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.cleanup_old_sync_conflicts()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.sync_conflict_log
  WHERE created_at < now() - INTERVAL '30 days';
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 5. Vérification
-- ─────────────────────────────────────────────────────────────
DO $$ BEGIN
  RAISE NOTICE 'Option C ✅ — sync_conflict_log créée, resolve_sync_conflict() opérationnelle, policies owner_only_write ajoutées.';
END; $$;
