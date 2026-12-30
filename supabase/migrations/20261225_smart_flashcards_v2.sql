-- ============================================================================
-- Migration : Smart Flashcards v2 (Rem-compatible + FSRS-6 + Ledger + RLS)
-- ============================================================================

-- 1. Extension sécurisée du ledger IA (préserve 'flashcards' ET ajoute 'smart_flashcards')
DO $$
DECLARE
  v_constraint_name text;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'ai_credit_ledger'
  ) THEN
    SELECT con.conname INTO v_constraint_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'ai_credit_ledger'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%feature%'
      AND pg_get_constraintdef(con.oid) NOT ILIKE '%smart_flashcards%'
    LIMIT 1;

    IF v_constraint_name IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.ai_credit_ledger DROP CONSTRAINT %I', v_constraint_name);
      ALTER TABLE public.ai_credit_ledger
        ADD CONSTRAINT ai_credit_ledger_feature_check
        CHECK (feature IN ('qcm_std', 'qcm_expert', 'ocr_pages', 'summary', 'mor_chat', 'flashcards', 'smart_flashcards'));
    END IF;
  END IF;
END $$;

-- 2. Fonction générique updated_at (idempotente, search_path verrouillé)
CREATE OR REPLACE FUNCTION public.set_smart_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 3. Table des paquets Smart Flashcards
CREATE TABLE IF NOT EXISTS public.smart_decks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 300),
  subject_tag text NOT NULL DEFAULT 'GENERAL' CHECK (char_length(subject_tag) <= 80),
  source_type text NOT NULL DEFAULT 'text' CHECK (source_type IN ('text', 'course', 'summary_rem', 'flashcard_deck')),
  source_course_id text NULL,
  source_summary_id text NULL,
  sessions_completed integer NOT NULL DEFAULT 0 CHECK (sessions_completed >= 0),
  average_mastery integer NOT NULL DEFAULT 0 CHECK (average_mastery BETWEEN 0 AND 100),
  last_studied_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_smart_decks_user_updated
  ON public.smart_decks (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_smart_decks_user_source_summary
  ON public.smart_decks (user_id, source_summary_id)
  WHERE source_summary_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_smart_decks_updated_at ON public.smart_decks;
CREATE TRIGGER trg_smart_decks_updated_at
  BEFORE UPDATE ON public.smart_decks
  FOR EACH ROW EXECUTE FUNCTION public.set_smart_updated_at();

-- 4. Table des cartes polymorphes Smart Flashcards (structure JSONB validée)
CREATE TABLE IF NOT EXISTS public.smart_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id uuid NOT NULL REFERENCES public.smart_decks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  subject_tag text NOT NULL DEFAULT 'GENERAL',
  course_section text NOT NULL DEFAULT 'Section générale',
  objective_title text NOT NULL DEFAULT '',
  rem_node_id text NULL,
  custom_tags text[] NOT NULL DEFAULT '{}',
  difficulty smallint NOT NULL DEFAULT 2 CHECK (difficulty BETWEEN 1 AND 3),
  prompt text NOT NULL,
  answer text NOT NULL,
  hint text NOT NULL DEFAULT '',
  keywords text[] NOT NULL DEFAULT '{}',
  variants jsonb NOT NULL DEFAULT '{}'::jsonb,
  mcq jsonb NOT NULL,
  true_false jsonb NOT NULL,
  cloze jsonb NOT NULL,
  categorize jsonb NULL,
  matching jsonb NULL,
  open_criteria jsonb NOT NULL DEFAULT '[]'::jsonb,
  deep_dive jsonb NOT NULL,
  available_modalities text[] NOT NULL DEFAULT ARRAY['multiple_choice', 'word_bank', 'true_false', 'fill_blank', 'open_question', 'read_understand'],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_smart_cards_deck_pos
  ON public.smart_cards (deck_id, position ASC);

CREATE INDEX IF NOT EXISTS idx_smart_cards_user
  ON public.smart_cards (user_id);

DROP TRIGGER IF EXISTS trg_smart_cards_updated_at ON public.smart_cards;
CREATE TRIGGER trg_smart_cards_updated_at
  BEFORE UPDATE ON public.smart_cards
  FOR EACH ROW EXECUTE FUNCTION public.set_smart_updated_at();

-- 5. Table de progression FSRS-6 & mémoire de rotation des modalités
CREATE TABLE IF NOT EXISTS public.smart_card_progress (
  card_id uuid PRIMARY KEY REFERENCES public.smart_cards(id) ON DELETE CASCADE,
  deck_id uuid NOT NULL REFERENCES public.smart_decks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fsrs_state smallint NOT NULL DEFAULT 0 CHECK (fsrs_state BETWEEN 0 AND 3),
  stability double precision NOT NULL DEFAULT 0,
  fsrs_difficulty double precision NOT NULL DEFAULT 5.0,
  elapsed_days double precision NOT NULL DEFAULT 0,
  scheduled_days double precision NOT NULL DEFAULT 0,
  reps integer NOT NULL DEFAULT 0,
  lapses integer NOT NULL DEFAULT 0,
  due_at timestamptz NOT NULL DEFAULT now(),
  last_review_at timestamptz NULL,
  used_modalities text[] NOT NULL DEFAULT '{}',
  last_modality text NULL,
  current_tier smallint NOT NULL DEFAULT 1 CHECK (current_tier BETWEEN 1 AND 3),
  times_correct integer NOT NULL DEFAULT 0,
  times_failed integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_smart_progress_user_due
  ON public.smart_card_progress (user_id, due_at ASC);

CREATE INDEX IF NOT EXISTS idx_smart_progress_deck
  ON public.smart_card_progress (deck_id, user_id);

DROP TRIGGER IF EXISTS trg_smart_progress_updated_at ON public.smart_card_progress;
CREATE TRIGGER trg_smart_progress_updated_at
  BEFORE UPDATE ON public.smart_card_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_smart_updated_at();

-- 6. Table des signalements réels d'imprécision
CREATE TABLE IF NOT EXISTS public.smart_card_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  deck_id uuid NULL REFERENCES public.smart_decks(id) ON DELETE SET NULL,
  card_id uuid NULL REFERENCES public.smart_cards(id) ON DELETE SET NULL,
  modality text NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 1000),
  card_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_smart_card_reports_user
  ON public.smart_card_reports (user_id, created_at DESC);

-- 7. Row Level Security stricte sur les 4 tables (initplan-safe SELECT auth.uid())
ALTER TABLE public.smart_decks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smart_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smart_card_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smart_card_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "smart_decks_owner_all" ON public.smart_decks;
CREATE POLICY "smart_decks_owner_all"
  ON public.smart_decks
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "smart_cards_owner_all" ON public.smart_cards;
CREATE POLICY "smart_cards_owner_all"
  ON public.smart_cards
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "smart_card_progress_owner_all" ON public.smart_card_progress;
CREATE POLICY "smart_card_progress_owner_all"
  ON public.smart_card_progress
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "smart_card_reports_owner_select" ON public.smart_card_reports;
CREATE POLICY "smart_card_reports_owner_select"
  ON public.smart_card_reports
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "smart_card_reports_owner_insert" ON public.smart_card_reports;
CREATE POLICY "smart_card_reports_owner_insert"
  ON public.smart_card_reports
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);
