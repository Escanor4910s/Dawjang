// src/components/gamification/GamificationProvider.tsx
import React, { createContext, useContext } from "react";
import { useGamification } from "@/hooks/useGamification";

const GamificationContext = createContext<ReturnType<typeof useGamification> | null>(
  null
);

/**
 * Provider propre : expose l'état de gamification méritocratique sans pirater
 * localStorage.setItem ni afficher de seconde notification en haut à droite.
 * Toute notification XP / Palier / Distinction passe uniquement par DawJang Notification Hub.
 */
export function GamificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const gamification = useGamification();

  return (
    <GamificationContext.Provider value={gamification}>
      {children}
    </GamificationContext.Provider>
  );
}

export function useGamificationContext() {
  const ctx = useContext(GamificationContext);
  const fallback = useGamification();
  return ctx || fallback;
}

export default GamificationProvider;
