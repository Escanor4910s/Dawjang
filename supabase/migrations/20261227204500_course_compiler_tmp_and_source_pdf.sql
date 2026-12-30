-- supabase/migrations/20261227204500_course_compiler_tmp_and_source_pdf.sql

-- 1. Bucket privé temporaire pour les PDF volumineux envoyés au compilateur
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'course-compiler-tmp',
  'course-compiler-tmp',
  false,
  52428800, -- 50 Mo max
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;

-- 2. Politiques RLS strictes : chaque étudiant n'accède qu'à son dossier tmp/<user_id>/...
drop policy if exists "compiler_tmp_insert_own" on storage.objects;
create policy "compiler_tmp_insert_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'course-compiler-tmp'
    and (storage.foldername(name))[1] = 'tmp'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "compiler_tmp_select_own" on storage.objects;
create policy "compiler_tmp_select_own"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'course-compiler-tmp'
    and (storage.foldername(name))[1] = 'tmp'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "compiler_tmp_delete_own" on storage.objects;
create policy "compiler_tmp_delete_own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'course-compiler-tmp'
    and (storage.foldername(name))[1] = 'tmp'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

-- 3. Colonne optionnelle pour conserver le lien vers le PDF d'origine dans "Mes cours"
alter table if exists public.courses
  add column if not exists source_pdf_path text;
