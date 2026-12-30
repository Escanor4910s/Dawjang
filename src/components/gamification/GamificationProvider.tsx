// src/components/gamification/GamificationProvider.tsx
import React, { createContext, useContext } from "react";
import { useGamification } from "@/hooks/useGamification";

const GamificationContext = createContext<ReturnType<typeof useGamification> | null>(
  null
);

/**
 * Provider unique exposant l'état de gamification méritocratique à l'arbre du Studio.
 * Élimine la duplication d'état/écouteurs lorsque les consommateurs utilisent useGamificationContext().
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
  if (!ctx) {
    throw new Error(
      "useGamificationContext doit être utilisé dans <GamificationProvider>."
    );
  }
  return ctx;
}

export default GamificationProvider;
