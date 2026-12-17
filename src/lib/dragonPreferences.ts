// src/lib/dragonPreferences.ts
// Réglages granulaires de la gamification Dragon DawJang (respectueux de la concentration étudiante).

export type DragonIntensity = "complete" | "discrete" | "exams_only";

export interface DragonGamificationPrefs {
  /** complete: tous les modes ; discrete: sans verdict/micro-pop ; exams_only: bilans majeurs & examens uniquement */
  intensity: DragonIntensity;
  /** Active ou coupe les réactions empathiques aux erreurs QCM / Flashcards */
  errorReactions: boolean;
}

export const DRAGON_PREFS_STORAGE_KEY = "dawjang_dragon_prefs_v1";
export const DRAGON_PREFS_CHANGED_EVENT = "dawjang-dragon-prefs-changed";

export const DEFAULT_DRAGON_PREFS: DragonGamificationPrefs = {
  intensity: "complete",
  errorReactions: true,
};

export function getDragonPreferences(): DragonGamificationPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_DRAGON_PREFS };
  try {
    const raw = window.localStorage.getItem(DRAGON_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DRAGON_PREFS };
    const parsed = JSON.parse(raw) as Partial<DragonGamificationPrefs>;
    const intensity: DragonIntensity =
      parsed.intensity === "complete" ||
      parsed.intensity === "discrete" ||
      parsed.intensity === "exams_only"
        ? parsed.intensity
        : "complete";
    return {
      intensity,
      errorReactions: parsed.errorReactions !== false,
    };
  } catch {
    return { ...DEFAULT_DRAGON_PREFS };
  }
}

export function setDragonPreferences(
  patch: Partial<DragonGamificationPrefs>
): DragonGamificationPrefs {
  const next: DragonGamificationPrefs = {
    ...getDragonPreferences(),
    ...patch,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DRAGON_PREFS_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(
        new CustomEvent(DRAGON_PREFS_CHANGED_EVENT, { detail: next })
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}
