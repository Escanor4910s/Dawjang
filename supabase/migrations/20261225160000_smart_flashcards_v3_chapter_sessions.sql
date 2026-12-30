-- Extension Smart Flashcards v3 : Historique infini des sessions par Grand Chapitre
CREATE TABLE IF NOT EXISTS public.smart_chapter_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id uuid NOT NULL REFERENCES public.smart_decks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chapter_id text NOT NULL,
  session_number integer NOT NULL CHECK (session_number >= 1),
  angle_id text NOT NULL DEFAULT 'fundamentals',
  card_ids uuid[] NOT NULL DEFAULT '{}',
  requested_count integer NOT NULL DEFAULT 8,
  score_pct integer NOT NULL DEFAULT 0 CHECK (score_pct BETWEEN 0 AND 100),
  first_try_count integer NOT NULL DEFAULT 0,
  partial_count integer NOT NULL DEFAULT 0,
  weak_count integer NOT NULL DEFAULT 0,
  completed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_smart_chapter_sessions_deck_chapter
  ON public.smart_chapter_sessions (deck_id, chapter_id, session_number DESC);

ALTER TABLE public.smart_chapter_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "smart_chapter_sessions_owner_all" ON public.smart_chapter_sessions;
CREATE POLICY "smart_chapter_sessions_owner_all"
  ON public.smart_chapter_sessions
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
