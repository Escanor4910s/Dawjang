-- Extension des modalités actives v5 (causal_chain, micro_case)
-- Zéro colonne de difficulté inutile : la rigueur est inhérente au moteur et à FSRS-6.
ALTER TABLE public.flashcards
  DROP CONSTRAINT IF EXISTS flashcards_kind_check;

ALTER TABLE public.flashcards
  ADD CONSTRAINT flashcards_kind_check
  CHECK (kind IN (
    'concept', 'descriptor', 'multi_set', 'multi_list', 'cloze', 'qa', 'qcm_error',
    'cloze_type', 'versus_match', 'token_builder', 'triage_binary',
    'causal_chain', 'micro_case'
  ));
