-- ============================================================================
-- Migration : QCM v3 — Tracks par partie, Multi-Couvertures (C1..CN),
-- Inventaire exhaustif (prose/tableaux/schémas) & Historique de sessions
-- Complètement isolé des Smart Flashcards · RLS strict (auth.uid() = user_id)
-- ============================================================================

-- 1. Track principal par partie (1 ligne par utilisateur x segment)
CREATE TABLE IF NOT EXISTS public.qcm_part_tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_hash TEXT NOT NULL,
  segment_id TEXT NOT NULL,
  segment_index INTEGER NOT NULL DEFAULT 0 CHECK (segment_index >= 0),
  part_title TEXT NOT NULL,
  start_unit INTEGER NOT NULL DEFAULT 1,
  end_unit INTEGER NOT NULL DEFAULT 1,
  source_kind TEXT NOT NULL DEFAULT 'section' CHECK (source_kind IN ('slide', 'page', 'section')),

  -- Inventaire exhaustif de la partie (base mathématique honnête du %)
  total_atoms INTEGER NOT NULL DEFAULT 0 CHECK (total_atoms >= 0),
  total_units INTEGER NOT NULL DEFAULT 1 CHECK (total_units >= 1),
  evaluable_unit_indices INTEGER[] NOT NULL DEFAULT '{}'::integer[],

  -- Cycle de couverture actif (1, 2, 3 ... N sans limite)
  active_cycle_number INTEGER NOT NULL DEFAULT 1 CHECK (active_cycle_number >= 1),
  traversal_order TEXT NOT NULL DEFAULT 'progressive' CHECK (traversal_order IN ('progressive', 'reverse', 'random')),
  active_covered_atom_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  active_covered_unit_indices INTEGER[] NOT NULL DEFAULT '{}'::integer[],
  active_coverage_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (active_coverage_pct >= 0 AND active_coverage_pct <= 100),
  active_cycle_completed BOOLEAN NOT NULL DEFAULT false,

  -- Compteur global des pastilles de distinction débloquées (C1..CN)
  completed_cycles_count INTEGER NOT NULL DEFAULT 0 CHECK (completed_cycles_count >= 0),

  -- Suivi de maîtrise & réserve opt-in des QCM ratés (uniquement sur demande)
  mastered_atom_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  failed_atom_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  failed_question_snapshots JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Séquence strictement croissante pour des noms de sessions toujours distincts
  next_session_seq INTEGER NOT NULL DEFAULT 1 CHECK (next_session_seq >= 1),

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT qcm_part_tracks_user_seg_uniq UNIQUE (user_id, segment_id)
);

CREATE INDEX IF NOT EXISTS idx_qcm_part_tracks_user_course
  ON public.qcm_part_tracks (user_id, course_hash, segment_index);

-- 2. Archive de chaque Cycle de couverture (alimente les pastilles cliquables C1, C2 ... C15+)
CREATE TABLE IF NOT EXISTS public.qcm_part_coverage_cycles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  track_id UUID NOT NULL REFERENCES public.qcm_part_tracks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_hash TEXT NOT NULL,
  segment_id TEXT NOT NULL,
  cycle_number INTEGER NOT NULL CHECK (cycle_number >= 1),
  traversal_order TEXT NOT NULL DEFAULT 'progressive' CHECK (traversal_order IN ('progressive', 'reverse', 'random')),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  coverage_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  covered_atoms_count INTEGER NOT NULL DEFAULT 0,
  total_atoms_count INTEGER NOT NULL DEFAULT 0,
  covered_units_count INTEGER NOT NULL DEFAULT 0,
  total_units_count INTEGER NOT NULL DEFAULT 1,
  sessions_count INTEGER NOT NULL DEFAULT 0,
  avg_score_out_of_20 NUMERIC(4,1),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT qcm_part_cycles_track_num_uniq UNIQUE (track_id, cycle_number)
);

CREATE INDEX IF NOT EXISTS idx_qcm_part_cycles_lookup
  ON public.qcm_part_coverage_cycles (user_id, segment_id, cycle_number DESC);

-- 3. Historique complet des sessions distinctes (éditables, rejouables, supprimables)
CREATE TABLE IF NOT EXISTS public.qcm_track_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  track_id UUID REFERENCES public.qcm_part_tracks(id) ON DELETE SET NULL,
  course_hash TEXT NOT NULL,
  segment_id TEXT NOT NULL DEFAULT 'full',
  cycle_number INTEGER NOT NULL DEFAULT 1 CHECK (cycle_number >= 1),
  session_number INTEGER NOT NULL DEFAULT 1 CHECK (session_number >= 1),
  custom_title TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'entrainement' CHECK (mode IN ('entrainement', 'concours')),
  session_kind TEXT NOT NULL DEFAULT 'inedite' CHECK (
    session_kind IN ('inedite', 'rattrapage_erreurs', 'mixte_demande', 'concours')
  ),
  target_atom_ids TEXT[] NOT NULL DEFAULT '{}'::text[],
  covered_unit_indices INTEGER[] NOT NULL DEFAULT '{}'::integer[],
  injected_missed_count INTEGER NOT NULL DEFAULT 0,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  user_answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  score_out_of_20 NUMERIC(4,1),
  answered_count INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  avg_rigor_score INTEGER,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_qcm_track_sessions_history
  ON public.qcm_track_sessions (user_id, segment_id, cycle_number DESC, session_number DESC);

CREATE INDEX IF NOT EXISTS idx_qcm_track_sessions_course
  ON public.qcm_track_sessions (user_id, course_hash, created_at DESC);

-- ============================================================================
-- RLS STRICT (aucune fuite inter-utilisateurs)
-- ============================================================================

ALTER TABLE public.qcm_part_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qcm_part_coverage_cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qcm_track_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "qcm_part_tracks_owner_all" ON public.qcm_part_tracks;
CREATE POLICY "qcm_part_tracks_owner_all"
  ON public.qcm_part_tracks FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "qcm_part_cycles_owner_all" ON public.qcm_part_coverage_cycles;
CREATE POLICY "qcm_part_cycles_owner_all"
  ON public.qcm_part_coverage_cycles FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "qcm_track_sessions_owner_all" ON public.qcm_track_sessions;
CREATE POLICY "qcm_track_sessions_owner_all"
  ON public.qcm_track_sessions FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
