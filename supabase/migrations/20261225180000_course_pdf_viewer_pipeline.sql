-- Faithful Course PDF Viewer Pipeline (RemNote-style)
-- Extends existing public.courses (zero duplicate course table), creates public.course_document_pages,
-- and provisions private Storage buckets course-originals & course-viewers with owner-only RLS.

-- 1. Colonnes de conversion PDF fidèle sur la table existante public.courses
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS original_file_path text,
  ADD COLUMN IF NOT EXISTS viewer_pdf_path text,
  ADD COLUMN IF NOT EXISTS conversion_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS conversion_error text,
  ADD COLUMN IF NOT EXISTS page_count integer,
  ADD COLUMN IF NOT EXISTS scanned_page_count integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'courses_conversion_status_check'
      AND conrelid = 'public.courses'::regclass
  ) THEN
    ALTER TABLE public.courses
      ADD CONSTRAINT courses_conversion_status_check
      CHECK (conversion_status IN ('pending', 'processing', 'ready', 'failed'));
  END IF;
END $$;

-- Rattrapage idempotent des anciens cours disposant déjà d'un file_path
UPDATE public.courses
SET original_file_path = file_path
WHERE original_file_path IS NULL
  AND file_path IS NOT NULL
  AND btrim(file_path) <> '';

CREATE INDEX IF NOT EXISTS idx_courses_user_conversion_status
  ON public.courses (user_id, conversion_status);

-- 2. Table indexée des pages extraites [PAGE 1]...[PAGE N]
CREATE TABLE IF NOT EXISTS public.course_document_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page_number integer NOT NULL CHECK (page_number >= 1),
  raw_text text NOT NULL DEFAULT '',
  char_count integer NOT NULL DEFAULT 0,
  is_scanned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, page_number)
);

CREATE INDEX IF NOT EXISTS idx_course_doc_pages_doc
  ON public.course_document_pages (document_id, page_number);

CREATE INDEX IF NOT EXISTS idx_course_doc_pages_user
  ON public.course_document_pages (user_id);

ALTER TABLE public.course_document_pages ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'course_document_pages'
      AND policyname = 'Users read own document pages'
  ) THEN
    CREATE POLICY "Users read own document pages"
      ON public.course_document_pages
      FOR SELECT
      USING ((SELECT auth.uid()) = user_id);
  END IF;
END $$;

-- 3. Buckets privés Supabase Storage : course-originals & course-viewers
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES
  ('course-originals', 'course-originals', false, 52428800),
  ('course-viewers', 'course-viewers', false, 52428800)
ON CONFLICT (id) DO UPDATE
SET public = false;

-- Politiques RLS Storage strictes limitées au dossier {auth.uid()}/**
DO $$
BEGIN
  -- course-originals : SELECT, INSERT, UPDATE, DELETE par propriétaire
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'course-originals: owner select'
  ) THEN
    CREATE POLICY "course-originals: owner select"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'course-originals' AND (storage.foldername(name))[1] = (auth.uid())::text);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'course-originals: owner insert'
  ) THEN
    CREATE POLICY "course-originals: owner insert"
      ON storage.objects FOR INSERT
      WITH CHECK (bucket_id = 'course-originals' AND (storage.foldername(name))[1] = (auth.uid())::text);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'course-originals: owner update'
  ) THEN
    CREATE POLICY "course-originals: owner update"
      ON storage.objects FOR UPDATE
      USING (bucket_id = 'course-originals' AND (storage.foldername(name))[1] = (auth.uid())::text)
      WITH CHECK (bucket_id = 'course-originals' AND (storage.foldername(name))[1] = (auth.uid())::text);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'course-originals: owner delete'
  ) THEN
    CREATE POLICY "course-originals: owner delete"
      ON storage.objects FOR DELETE
      USING (bucket_id = 'course-originals' AND (storage.foldername(name))[1] = (auth.uid())::text);
  END IF;

  -- course-viewers : SELECT + DELETE par propriétaire (l'écriture est assurée par l'Edge Function en service_role)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'course-viewers: owner select'
  ) THEN
    CREATE POLICY "course-viewers: owner select"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'course-viewers' AND (storage.foldername(name))[1] = (auth.uid())::text);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'course-viewers: owner delete'
  ) THEN
    CREATE POLICY "course-viewers: owner delete"
      ON storage.objects FOR DELETE
      USING (bucket_id = 'course-viewers' AND (storage.foldername(name))[1] = (auth.uid())::text);
  END IF;
END $$;
