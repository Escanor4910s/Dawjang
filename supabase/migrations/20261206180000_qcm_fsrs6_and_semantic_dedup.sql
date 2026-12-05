-- Sprint 4 : Planification FSRS-6 des QCM ratés/devinés + index trigramme pour déduplication sémantique

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS public.qcm_fsrs_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_fingerprint text NOT NULL,
  series_id text,
  course_title text NOT NULL DEFAULT '',
  stem text NOT NULL,
  correct_letter text NOT NULL DEFAULT 'A',
  global_explanation text NOT NULL DEFAULT '',
  question_snapshot jsonb,
  stability double precision NOT NULL DEFAULT 0.212,
  difficulty double precision NOT NULL DEFAULT 6.4133,
  decay double precision NOT NULL DEFAULT 0.1542,
  due_at timestamptz NOT NULL DEFAULT now(),
  last_review_at timestamptz NOT NULL DEFAULT now(),
  reps integer NOT NULL DEFAULT 0,
  lapses integer NOT NULL DEFAULT 0,
  last_error_cause text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT qcm_fsrs_reviews_user_fp_unique UNIQUE (user_id, question_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_qcm_fsrs_reviews_user_due
  ON public.qcm_fsrs_reviews (user_id, due_at ASC);

CREATE INDEX IF NOT EXISTS idx_qcm_fsrs_reviews_stem_trgm
  ON public.qcm_fsrs_reviews USING gin (stem gin_trgm_ops);

ALTER TABLE public.qcm_fsrs_reviews ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.qcm_fsrs_reviews FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.qcm_fsrs_reviews TO authenticated;

DROP POLICY IF EXISTS "Users can manage own qcm fsrs reviews" ON public.qcm_fsrs_reviews;
CREATE POLICY "Users can manage own qcm fsrs reviews"
  ON public.qcm_fsrs_reviews
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
