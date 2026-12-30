-- Extension Smart Flashcards v2 : Paquet unique par leçon, Sections verrouillables & Anti-répétition
ALTER TABLE public.smart_decks
  ADD COLUMN IF NOT EXISTS lesson_key text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS excluded_prompts text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS source_file_meta jsonb NULL;

CREATE INDEX IF NOT EXISTS idx_smart_decks_user_lesson_key
  ON public.smart_decks (user_id, lesson_key)
  WHERE lesson_key <> '';

ALTER TABLE public.smart_cards
  ADD COLUMN IF NOT EXISTS section_id text NULL;

CREATE INDEX IF NOT EXISTS idx_smart_cards_deck_section
  ON public.smart_cards (deck_id, section_id);
