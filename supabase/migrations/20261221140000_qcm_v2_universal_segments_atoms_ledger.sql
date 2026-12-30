-- ============================================================================
-- Migration : Moteur QCM v2 Universel
-- Persistance des unités sources (slides/pages/sections), des segments
-- thématiques équilibrés, des puces atomiques (RemNote) et du registre
-- perpétuel de non-répétition (boucle infinie +5 / +10).
-- Idempotente & strictement protégée par RLS (auth.uid() = user_id).
-- ============================================================================

-- 1. Manifeste du document source (prêt pour la future sidebar PowerPoint/PDF)
CREATE TABLE IF NOT EXISTS public.qcm_course_manifests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id TEXT,
  course_title TEXT NOT NULL,
  course_hash TEXT NOT NULL,
  domain_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  units JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_words INTEGER NOT NULL DEFAULT 0 CHECK (total_words >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT qcm_course_manifests_user_hash_uniq UNIQUE (user_id, course_hash)
);

CREATE INDEX IF NOT EXISTS idx_qcm_course_manifests_user_course
  ON public.qcm_course_manifests (user_id, course_id);

-- 2. Segments thématiques persistés + Puces Atomiques compilées par partie
CREATE TABLE IF NOT EXISTS public.qcm_course_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manifest_id UUID NOT NULL REFERENCES public.qcm_course_manifests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_hash TEXT NOT NULL,
  segment_id TEXT NOT NULL,
  segment_index INTEGER NOT NULL CHECK (segment_index >= 0),
  title TEXT NOT NULL,
  thematic_summary TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  word_count INTEGER NOT NULL DEFAULT 0 CHECK (word_count >= 0),
  source_kind TEXT NOT NULL DEFAULT 'section' CHECK (source_kind IN ('slide', 'page', 'section')),
  start_unit INTEGER NOT NULL DEFAULT 1 CHECK (start_unit >= 1),
  end_unit INTEGER NOT NULL DEFAULT 1 CHECK (end_unit >= 1),
  recommended_initial_count INTEGER NOT NULL DEFAULT 7 CHECK (recommended_initial_count IN (5, 7, 10)),
  atoms JSONB NOT NULL DEFAULT '[]'::jsonb,
  atoms_compiled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT qcm_course_segments_user_seg_uniq UNIQUE (user_id, segment_id)
);

CREATE INDEX IF NOT EXISTS idx_qcm_course_segments_manifest_order
  ON public.qcm_course_segments (manifest_id, segment_index);

CREATE INDEX IF NOT EXISTS idx_qcm_course_segments_user_hash
  ON public.qcm_course_segments (user_id, course_hash, segment_index);

-- 3. Registre perpétuel de non-répétition (survit à la suppression des séries)
CREATE TABLE IF NOT EXISTS public.qcm_v2_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_hash TEXT NOT NULL,
  segment_id TEXT NOT NULL DEFAULT 'full',
  fingerprint TEXT NOT NULL,
  atom_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  archetype TEXT NOT NULL,
  cognitive_angle TEXT NOT NULL,
  signature_text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT qcm_v2_ledger_user_fp_uniq UNIQUE (user_id, fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_qcm_v2_ledger_lookup
  ON public.qcm_v2_ledger (user_id, course_hash, segment_id, created_at DESC);

-- ============================================================================
-- RLS STRICT (aucune fuite inter-utilisateurs)
-- ============================================================================

ALTER TABLE public.qcm_course_manifests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qcm_course_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qcm_v2_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "qcm_manifests_owner_all" ON public.qcm_course_manifests;
CREATE POLICY "qcm_manifests_owner_all"
  ON public.qcm_course_manifests
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "qcm_segments_owner_all" ON public.qcm_course_segments;
CREATE POLICY "qcm_segments_owner_all"
  ON public.qcm_course_segments
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "qcm_v2_ledger_owner_all" ON public.qcm_v2_ledger;
CREATE POLICY "qcm_v2_ledger_owner_all"
  ON public.qcm_v2_ledger
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
