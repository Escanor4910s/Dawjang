// src/gamification/mascot/dotLottieManifest.ts
// Contrat strict des clips, thèmes et State Machine dotLottie (100 % gratuit, MIT, zéro filigrane).

import { getStageManifest } from "@/gamification/mascot/dragonStageManifest";
import type { DragonStageNumber } from "@/gamification/tokens";

export const DRAGON_DOTLOTTIE_SRC = "/lottie/dawjang-dragon.lottie";
export const DRAGON_STATE_MACHINE_ID = "DragonSM";

export type CanonicalDragonMood =
  | "idle"
  | "greeting"
  | "focus"
  | "forging"
  | "celebrate"
  | "wrong"
  | "skeptical"
  | "streak"
  | "proud"
  | "resting"
  | "levelUp";

/** Mappe aussi les anciens noms V1/V2 pour zéro régression dans les 13 routes existantes. */
export function normalizeMoodToDotLottie(mood: string): CanonicalDragonMood {
  switch (mood) {
    case "wrongWince":
    case "encourage":
    case "wrong":
      return "wrong";
    case "streakFire":
    case "streak":
      return "streak";
    case "proudCoach":
    case "proud":
      return "proud";
    case "trumpetFanfare":
    case "celebrate":
      return "celebrate";
    case "greeting":
    case "focus":
    case "forging":
    case "skeptical":
    case "resting":
    case "levelUp":
      return mood;
    default:
      return "idle";
  }
}

/** Correspondance numérique stable pour l'input `moodIndex` de la State Machine dotLottie. */
export const MOOD_TO_SM_INDEX: Record<CanonicalDragonMood, number> = {
  idle: 0,
  greeting: 1,
  focus: 2,
  forging: 3,
  celebrate: 4,
  wrong: 5,
  skeptical: 6,
  streak: 7,
  proud: 8,
  resting: 9,
  levelUp: 10,
};

/** Fallback propre vers les 8 clips essentiels du bundle .lottie. */
export const MOOD_TO_CLIP_ID: Record<CanonicalDragonMood, string> = {
  idle: "dragon_idle",
  greeting: "dragon_greeting",
  focus: "dragon_focus",
  forging: "dragon_focus",
  celebrate: "dragon_celebrate",
  wrong: "dragon_wrong",
  skeptical: "dragon_wrong",
  streak: "dragon_streak",
  proud: "dragon_celebrate",
  resting: "dragon_resting",
  levelUp: "dragon_levelup",
};

/** Calque de thème dotLottie optionnel par stade évolutif. */
export const STAGE_TO_THEME_ID: Record<DragonStageNumber, string> = {
  1: "stage_emerald",
  2: "stage_wyvern",
  3: "stage_scholar",
  4: "stage_imperial",
  5: "stage_celestial",
};

/** Portrait PNG transparent synchronisé sur la source unique DRAGON_STAGE_MANIFEST. */
export function getStagePosterSrc(stage: DragonStageNumber): string {
  return getStageManifest(stage).portraitUrl;
}
