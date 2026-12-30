-- ============================================================================
-- Migration : Flashcards v3 — Moteur Rem Universel + FSRS-6 + Nettoyage RLS
-- ============================================================================

-- 1. Extension non destructive de public.flashcards vers RemFlashcardV3 + FSRS-6
ALTER TABLE public.flashcards
  ALTER COLUMN course_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS lesson_title      TEXT NOT NULL DEFAULT 'Leçon',
  ADD COLUMN IF NOT EXISTS subject           TEXT NOT NULL DEFAULT 'Général',
  ADD COLUMN IF NOT EXISTS node_name         TEXT NOT NULL DEFAULT 'Points essentiels',
  ADD COLUMN IF NOT EXISTS kind              TEXT NOT NULL DEFAULT 'qa',
  ADD COLUMN IF NOT EXISTS origin_mode       TEXT NOT NULL DEFAULT 'relevance',
  ADD COLUMN IF NOT EXISTS direction         TEXT NOT NULL DEFAULT 'forward',
  ADD COLUMN IF NOT EXISTS importance        SMALLINT NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS rem_path          TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS section_id        TEXT,
  ADD COLUMN IF NOT EXISTS section_title     TEXT,
  ADD COLUMN IF NOT EXISTS source_summary_id UUID,
  ADD COLUMN IF NOT EXISTS source_rem_id     TEXT,
  ADD COLUMN IF NOT EXISTS source_quote      TEXT,
  ADD COLUMN IF NOT EXISTS grounding_score   REAL,
  ADD COLUMN IF NOT EXISTS answer_details    JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS cloze_template    TEXT,
  ADD COLUMN IF NOT EXISTS exam_trap         TEXT,
  ADD COLUMN IF NOT EXISTS qcm_payload       JSONB,
  ADD COLUMN IF NOT EXISTS content_hash      TEXT,
  ADD COLUMN IF NOT EXISTS generator         TEXT NOT NULL DEFAULT 'ai_v3',
  ADD COLUMN IF NOT EXISTS schema_version    SMALLINT NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS fsrs_state        JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS due_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at        TIMESTAMPTZ;

-- Contraintes d'intégrité idempotentes
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flashcards_kind_check') THEN
    ALTER TABLE public.flashcards
      ADD CONSTRAINT flashcards_kind_check
      CHECK (kind IN ('concept','descriptor','multi_set','multi_list','cloze','qa','qcm_error'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flashcards_origin_mode_check') THEN
    ALTER TABLE public.flashcards
      ADD CONSTRAINT flashcards_origin_mode_check
      CHECK (origin_mode IN ('rem_summary','objectives','relevance','annales','qcm_error','manual'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flashcards_direction_check') THEN
    ALTER TABLE public.flashcards
      ADD CONSTRAINT flashcards_direction_check
      CHECK (direction IN ('forward','backward','bidirectional'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'flashcards_importance_check') THEN
    ALTER TABLE public.flashcards
      ADD CONSTRAINT flashcards_importance_check
      CHECK (importance BETWEEN 1 AND 5);
  END IF;
END $$;

-- 2. Backfill sécurisé des anciennes cartes SM-2 vers due_at + fsrs_state (zéro perte d'historique)
UPDATE public.flashcards
SET
  due_at = COALESCE(next_review::timestamptz, created_at, now()),
  fsrs_state = CASE
    WHEN COALESCE(repetitions, 0) = 0 THEN jsonb_build_object(
      'phase', 'new',
      'stability', 0,
      'difficulty', 0,
      'dueAt', (EXTRACT(EPOCH FROM COALESCE(created_at, now())) * 1000)::bigint,
      'lastReviewAt', NULL,
      'reps', 0,
      'lapses', 0,
      'sameDayReps', 0
    )
    ELSE jsonb_build_object(
      'phase', 'review',
      'stability', GREATEST(1, COALESCE(interval, 1)),
      'difficulty', LEAST(10, GREATEST(1, ROUND((11 - (COALESCE(ease_factor, 2.5) * 2))::numeric, 2))),
      'dueAt', (EXTRACT(EPOCH FROM COALESCE(next_review::timestamptz, now())) * 1000)::bigint,
      'lastReviewAt', (EXTRACT(EPOCH FROM (COALESCE(next_review::timestamptz, now()) - make_interval(days => GREATEST(1, COALESCE(interval, 1))))) * 1000)::bigint,
      'reps', COALESCE(repetitions, 1),
      'lapses', 0,
      'sameDayReps', 0
    )
  END
WHERE fsrs_state = '{}'::jsonb;

-- 3. Trigger automatique updated_at
CREATE OR REPLACE FUNCTION public.set_flashcards_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_flashcards_updated_at ON public.flashcards;
CREATE TRIGGER trg_flashcards_updated_at
  BEFORE UPDATE ON public.flashcards
  FOR EACH ROW
  EXECUTE FUNCTION public.set_flashcards_updated_at();

-- 4. Index de performance & anti-doublon DB
CREATE INDEX IF NOT EXISTS idx_flashcards_user_due_active
  ON public.flashcards (user_id, due_at)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_flashcards_user_course_section
  ON public.flashcards (user_id, course_id, section_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_flashcards_user_node_active
  ON public.flashcards (user_id, node_name)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_flashcards_user_lesson_active
  ON public.flashcards (user_id, lesson_title)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_flashcards_user_content_hash_active
  ON public.flashcards (user_id, COALESCE(course_id, '00000000-0000-0000-0000-000000000000'::uuid), content_hash)
  WHERE deleted_at IS NULL AND content_hash IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_flashcards_user_source_rem_active
  ON public.flashcards (user_id, source_summary_id, source_rem_id, kind)
  WHERE deleted_at IS NULL AND source_summary_id IS NOT NULL AND source_rem_id IS NOT NULL;

-- 5. Nettoyage complet des policies RLS dupliquées sur public.flashcards
ALTER TABLE public.flashcards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own flashcards" ON public.flashcards;
DROP POLICY IF EXISTS "Users can view own flashcards" ON public.flashcards;
DROP POLICY IF EXISTS "Users can insert their own flashcards" ON public.flashcards;
DROP POLICY IF EXISTS "Users can insert own flashcards" ON public.flashcards;
DROP POLICY IF EXISTS "Users can update their own flashcards" ON public.flashcards;
DROP POLICY IF EXISTS "Users can update own flashcards" ON public.flashcards;
DROP POLICY IF EXISTS "Users can delete their own flashcards" ON public.flashcards;
DROP POLICY IF EXISTS "Users can delete own flashcards" ON public.flashcards;
DROP POLICY IF EXISTS "owner_only_write_flashcards" ON public.flashcards;
DROP POLICY IF EXISTS "Admins can view all flashcards" ON public.flashcards;
DROP POLICY IF EXISTS "flashcards_owner_select" ON public.flashcards;
DROP POLICY IF EXISTS "flashcards_owner_insert" ON public.flashcards;
DROP POLICY IF EXISTS "flashcards_owner_update" ON public.flashcards;
DROP POLICY IF EXISTS "flashcards_owner_delete" ON public.flashcards;
DROP POLICY IF EXISTS "flashcards_admin_select" ON public.flashcards;

-- Policies uniques, strictes et optimisées (initplan safe avec SELECT auth.uid())
CREATE POLICY "flashcards_owner_select"
  ON public.flashcards
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "flashcards_owner_insert"
  ON public.flashcards
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "flashcards_owner_update"
  ON public.flashcards
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "flashcards_owner_delete"
  ON public.flashcards
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "flashcards_admin_select"
  ON public.flashcards
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 6. RPC sécurisée de soft-delete par nœud, leçon ou liste d'IDs
CREATE OR REPLACE FUNCTION public.soft_delete_flashcards_scope(
  p_node_name    TEXT DEFAULT NULL,
  p_lesson_title TEXT DEFAULT NULL,
  p_card_ids     UUID[] DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid   UUID := auth.uid();
  v_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise';
  END IF;

  IF p_card_ids IS NOT NULL AND array_length(p_card_ids, 1) > 0 THEN
    UPDATE public.flashcards
    SET deleted_at = now()
    WHERE user_id = v_uid
      AND deleted_at IS NULL
      AND id = ANY(p_card_ids);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
  END IF;

  IF p_node_name IS NOT NULL AND length(trim(p_node_name)) > 0 THEN
    UPDATE public.flashcards
    SET deleted_at = now()
    WHERE user_id = v_uid
      AND deleted_at IS NULL
      AND lower(trim(node_name)) = lower(trim(p_node_name));
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
  END IF;

  IF p_lesson_title IS NOT NULL AND length(trim(p_lesson_title)) > 0 THEN
    UPDATE public.flashcards
    SET deleted_at = now()
    WHERE user_id = v_uid
      AND deleted_at IS NULL
      AND lower(trim(lesson_title)) = lower(trim(p_lesson_title));
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
  END IF;

  RETURN 0;
END;
$$;

-- 7. Autorisation de la feature 'flashcards' dans public.ai_credit_ledger (si contrainte CHECK présente)
DO $$
DECLARE
  v_constraint TEXT;
BEGIN
  SELECT conname INTO v_constraint
  FROM pg_constraint
  WHERE conrelid = 'public.ai_credit_ledger'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%feature%'
  LIMIT 1;

  IF v_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.ai_credit_ledger DROP CONSTRAINT %I', v_constraint);
    ALTER TABLE public.ai_credit_ledger
      ADD CONSTRAINT ai_credit_ledger_feature_check
      CHECK (feature IN ('qcm_std','qcm_expert','ocr_pages','summary','mor_chat','flashcards'));
  END IF;
EXCEPTION
  WHEN undefined_table THEN
    RAISE NOTICE 'Table public.ai_credit_ledger non présente — étape ignorée.';
END $$;
