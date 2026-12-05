-- ============================================================
-- Migration Sprint 1 : Durcissement RLS drive_exam_archives
-- Idempotente : sûre à exécuter sur production même si déjà patchée
-- ============================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'drive_exam_archives'
  ) THEN
    ALTER TABLE public.drive_exam_archives ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Allow all on drive_exam_archives" ON public.drive_exam_archives;
    DROP POLICY IF EXISTS "Allow read for all users on drive_exam_archives" ON public.drive_exam_archives;
    DROP POLICY IF EXISTS "auth_users_read_drive_archives" ON public.drive_exam_archives;

    CREATE POLICY "auth_users_read_drive_archives"
      ON public.drive_exam_archives
      FOR SELECT
      TO authenticated
      USING (true);

    REVOKE SELECT, INSERT, UPDATE, DELETE
      ON public.drive_exam_archives
      FROM anon;
  END IF;
END $$;
