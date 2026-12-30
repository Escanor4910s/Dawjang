-- ============================================================================
-- Migration : Smart Flashcards Lot 1 — Validation souple (E2) & Journal append-only (B4)
-- ============================================================================

-- 1. E2 : autorise les sous-formats optionnels null sur smart_cards
ALTER TABLE public.smart_cards
  ALTER COLUMN mcq DROP NOT NULL,
  ALTER COLUMN true_false DROP NOT NULL,
  ALTER COLUMN cloze DROP NOT NULL;

-- 2. B4 : journal append-only de chaque révision (calibration FSRS, confiance, erreurs de conviction)
CREATE TABLE IF NOT EXISTS public.smart_review_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  deck_id uuid NOT NULL REFERENCES public.smart_decks(id) ON DELETE CASCADE,
  card_id uuid NOT NULL REFERENCES public.smart_cards(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 4),
  outcome_status text NOT NULL CHECK (outcome_status IN ('correct', 'partial', 'incorrect')),
  modality text NOT NULL CHECK (char_length(modality) BETWEEN 1 AND 40),
  confidence text NULL CHECK (confidence IS NULL OR confidence IN ('guess', 'unsure', 'confident')),
  conviction_error boolean NOT NULL DEFAULT false,
  response_time_ms integer NOT NULL DEFAULT 0 CHECK (response_time_ms >= 0 AND response_time_ms <= 3600000),
  hint_used boolean NOT NULL DEFAULT false,
  was_remediation boolean NOT NULL DEFAULT false,
  stability_before double precision NOT NULL DEFAULT 0,
  stability_after double precision NOT NULL DEFAULT 0,
  scheduled_days double precision NOT NULL DEFAULT 0,
  reviewed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_smart_review_logs_user_reviewed
  ON public.smart_review_logs (user_id, reviewed_at DESC);

CREATE INDEX IF NOT EXISTS idx_smart_review_logs_card_reviewed
  ON public.smart_review_logs (card_id, reviewed_at DESC);

ALTER TABLE public.smart_review_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "smart_review_logs_owner_select" ON public.smart_review_logs;
CREATE POLICY "smart_review_logs_owner_select"
  ON public.smart_review_logs
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "smart_review_logs_owner_insert" ON public.smart_review_logs;
CREATE POLICY "smart_review_logs_owner_insert"
  ON public.smart_review_logs
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);
