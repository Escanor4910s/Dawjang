-- Extension Flashcards v4 : 4 modalités interactives actives + payload JSONB structuré
ALTER TABLE public.flashcards
  DROP CONSTRAINT IF EXISTS flashcards_kind_check;

ALTER TABLE public.flashcards
  ADD CONSTRAINT flashcards_kind_check
  CHECK (kind IN (
    'concept', 'descriptor', 'multi_set', 'multi_list', 'cloze', 'qa', 'qcm_error',
    'cloze_type', 'versus_match', 'token_builder', 'triage_binary'
  ));

ALTER TABLE public.flashcards
  ADD COLUMN IF NOT EXISTS interactive_payload JSONB;
