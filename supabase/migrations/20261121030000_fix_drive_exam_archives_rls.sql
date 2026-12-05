-- ============================================================
-- Migration P0-03 : Fermeture écriture anonyme drive_exam_archives
-- Auteur : Antigravity Security Audit · 2026-11-21
-- ============================================================

-- 1. Supprimer la politique dangereuse FOR ALL (anon + authenticated peuvent écrire)
DROP POLICY IF EXISTS "Allow all on drive_exam_archives" ON public.drive_exam_archives;

-- 2. Restreindre la lecture aux utilisateurs authentifiés uniquement
--    (les archives médicales ne doivent plus être lisibles par anon,
--     car generate-objective-summary requiert désormais un JWT valide)
DROP POLICY IF EXISTS "Allow read for all users on drive_exam_archives" ON public.drive_exam_archives;
DROP POLICY IF EXISTS "auth_users_read_drive_archives" ON public.drive_exam_archives;

CREATE POLICY "auth_users_read_drive_archives"
  ON public.drive_exam_archives
  FOR SELECT
  TO authenticated
  USING (true);

-- 3. Écriture : service_role uniquement (Edge Functions)
--    Aucune policy INSERT/UPDATE/DELETE pour anon ou authenticated ordinaires.
--    Les Edge Functions utilisent la service_role key → elles contournent RLS.

-- 4. Révoquer les privilèges directs au rôle anon (défense en profondeur)
REVOKE SELECT, INSERT, UPDATE, DELETE
  ON public.drive_exam_archives
  FROM anon;

-- 5. Vérification
DO $$ BEGIN
  RAISE NOTICE 'P0-03 ✅ — drive_exam_archives : politique FOR ALL supprimée, lecture restreinte aux utilisateurs authentifiés, anon révoqué.';
END; $$;
