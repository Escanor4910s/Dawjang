// src/components/AuthGuard.tsx
// P0-11 : Protection des routes internes via session Supabase réelle (pas localStorage)
import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

interface AuthGuardProps {
  children: React.ReactNode;
}

/**
 * AuthGuard — vérifie la session Supabase réelle avant d'afficher les routes internes.
 * - Ne se fie jamais au localStorage pour l'état d'authentification.
 * - Affiche un écran de chargement pendant la vérification asynchrone.
 * - Redirige vers /auth (avec le chemin d'origine conservé) si non authentifié.
 */
export const AuthGuard = ({ children }: AuthGuardProps) => {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const location = useLocation();

  useEffect(() => {
    // Vérification initiale de la session
    supabase.auth.getSession().then(({ data }) => {
      setAuthenticated(!!data.session);
      setChecking(false);
    });

    // Réactivité aux changements de session (connexion / déconnexion)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthenticated(!!session);
      setChecking(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (checking) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="min-h-screen flex items-center justify-center"
      >
        <div className="animate-pulse text-primary text-lg font-bold">Chargement...</div>
      </div>
    );
  }

  if (!authenticated) {
    // Conserve la route tentée pour rediriger après connexion
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};
