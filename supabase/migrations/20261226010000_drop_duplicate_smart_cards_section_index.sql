-- Supprime l'index composite dupliqué (deck_id, section_id) déjà couvert par idx_smart_cards_deck_section
DROP INDEX IF EXISTS public.idx_smart_cards_deck_section_units;
