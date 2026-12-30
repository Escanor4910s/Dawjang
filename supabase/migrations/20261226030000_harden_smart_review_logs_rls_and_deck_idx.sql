-- Durcissement RLS INSERT (vérifie la propriété réelle de card_id + cohérence deck_id) et index deck_id pour ON DELETE CASCADE
CREATE INDEX IF NOT EXISTS idx_smart_review_logs_deck
  ON public.smart_review_logs (deck_id);

DROP POLICY IF EXISTS "smart_review_logs_owner_insert" ON public.smart_review_logs;
CREATE POLICY "smart_review_logs_owner_insert"
  ON public.smart_review_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.smart_cards c
      WHERE c.id = card_id
        AND c.deck_id = deck_id
        AND c.user_id = (SELECT auth.uid())
    )
  );
