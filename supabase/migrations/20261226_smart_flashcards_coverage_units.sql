-- Couverture granulaire par unités atomiques sur les Grands Chapitres Smart Flashcards
-- Note : l'index composite (deck_id, section_id) existe déjà sous idx_smart_cards_deck_section
ALTER TABLE public.smart_cards
  ADD COLUMN IF NOT EXISTS source_unit_ids text[] NOT NULL DEFAULT '{}';
