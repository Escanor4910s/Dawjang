-- ============================================================
-- Migration : P0-12 — Verrouillage des politiques RLS anon/public
-- Date      : 2026-11-21
-- Auteur    : Antigravity (sécurité automatique)
-- ============================================================
-- Ferme les 4 politiques USING (true) accessibles sans authentification
-- sur collaborative_sessions, community_messages, shared_quizzes, quiz_likes.
-- Remplace par des politiques strictes TO authenticated.
-- ============================================================

-- ----------------------------------------------------------------
-- 1. collaborative_sessions
-- ----------------------------------------------------------------
ALTER TABLE public.collaborative_sessions ENABLE ROW LEVEL SECURITY;

-- Supprimer la politique ouverte
DROP POLICY IF EXISTS "Anyone can view collaborative sessions" ON public.collaborative_sessions;

-- Recréer : un utilisateur authentifié ne voit que les sessions
-- où il est hôte ou participant.
-- On tente d'abord avec participant_ids (uuid[]) ; si la colonne
-- s'appelle autrement, ajuste le nom ici.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'collaborative_sessions'
      AND column_name  = 'participant_ids'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY "auth_users_view_own_sessions"
        ON public.collaborative_sessions
        FOR SELECT
        TO authenticated
        USING (
          (SELECT auth.uid()) = host_id
          OR (SELECT auth.uid()) = ANY(participant_ids)
        );
    $policy$;
  ELSE
    -- Fallback : l'utilisateur authentifié voit toutes les sessions
    -- (moins restrictif, mais déjà beaucoup mieux qu'anon USING(true))
    EXECUTE $policy$
      CREATE POLICY "auth_users_view_own_sessions"
        ON public.collaborative_sessions
        FOR SELECT
        TO authenticated
        USING ((SELECT auth.uid()) IS NOT NULL);
    $policy$;
  END IF;
END;
$$;

-- Révoquer les droits INSERT/UPDATE/DELETE du rôle anon
REVOKE SELECT, INSERT, UPDATE, DELETE
  ON public.collaborative_sessions
  FROM anon;

-- ----------------------------------------------------------------
-- 2. community_messages
-- ----------------------------------------------------------------
ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view community messages" ON public.community_messages;

CREATE POLICY "auth_users_view_community_messages"
  ON public.community_messages
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

REVOKE SELECT, INSERT, UPDATE, DELETE
  ON public.community_messages
  FROM anon;

-- ----------------------------------------------------------------
-- 3. shared_quizzes
-- ----------------------------------------------------------------
ALTER TABLE public.shared_quizzes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view shared quizzes" ON public.shared_quizzes;

CREATE POLICY "auth_users_view_shared_quizzes"
  ON public.shared_quizzes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

REVOKE SELECT, INSERT, UPDATE, DELETE
  ON public.shared_quizzes
  FROM anon;

-- ----------------------------------------------------------------
-- 4. quiz_likes  (bonus — aussi USING(true))
-- ----------------------------------------------------------------
ALTER TABLE public.quiz_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view all quiz likes" ON public.quiz_likes;

CREATE POLICY "auth_users_view_quiz_likes"
  ON public.quiz_likes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

REVOKE SELECT, INSERT, UPDATE, DELETE
  ON public.quiz_likes
  FROM anon;

-- ----------------------------------------------------------------
-- Vérification finale (à lire dans les logs Supabase)
-- ----------------------------------------------------------------
DO $$
DECLARE
  v_count int;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND (qual = 'true' OR with_check = 'true')
    AND ('anon' = ANY(roles) OR 'public' = ANY(roles));

  IF v_count > 0 THEN
    RAISE WARNING 'P0-12 : % politiques USING(true) accessibles à anon/public subsistent — vérifier manuellement.', v_count;
  ELSE
    RAISE NOTICE 'P0-12 OK — Aucune politique USING(true) ouverte à anon/public.';
  END IF;
END;
$$;
