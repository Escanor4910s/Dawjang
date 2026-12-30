-- Autorise les 3 nouveaux formats ludiques : match_pairs, spot_the_error, clue_ladder
ALTER TABLE public.flashcards
  DROP CONSTRAINT IF EXISTS flashcards_kind_check;

ALTER TABLE public.flashcards
  ADD CONSTRAINT flashcards_kind_check
  CHECK (kind IN (
    'concept', 'descriptor', 'multi_set', 'multi_list', 'cloze', 'qa', 'qcm_error',
    'cloze_type', 'versus_match', 'token_builder', 'triage_binary',
    'causal_chain', 'micro_case',
    'match_pairs', 'spot_the_error', 'clue_ladder'
  ));
