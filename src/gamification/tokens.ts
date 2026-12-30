// src/gamification/tokens.ts
// Source unique de vérité : ressorts physiques, stades d'évolution, seuils d'Ascension et raretés.

export const MOTION_SPRINGS = {
  /** Micro-interactions : boutons, badges, verdicts */
  snappy: { type: "spring" as const, stiffness: 420, damping: 30, mass: 0.8 },
  /** Rebonds vivants : tap sur mascotte, médaillons, combos */
  bouncy: { type: "spring" as const, stiffness: 320, damping: 18, mass: 0.9 },
  /** Entrées solennelles : Tier 3, tampon jury, évolution */
  ceremonial: { type: "spring" as const, stiffness: 210, damping: 24, mass: 1.1 },
} as const;

export type DragonStageNumber = 1 | 2 | 3 | 4 | 5;
export type BadgeRarity =
  | "bronze"
  | "argent"
  | "or"
  | "platine"
  | "obsidienne"
  | "celeste";
export type HaloTone = "emerald" | "gold" | "duel" | "royal";

export const DRAGON_STAGE_THRESHOLDS: readonly [number, number, number, number, number] = [
  1, 3, 7, 12, 18,
];
export const ASCENSION_START_LEVEL = 18;
export const ASCENSION_STEP_LEVELS = 6;

export function resolveDragonStage(level: number): DragonStageNumber {
  const safe = Math.max(1, Math.floor(Number(level) || 1));
  if (safe >= 18) return 5;
  if (safe >= 12) return 4;
  if (safe >= 7) return 3;
  if (safe >= 3) return 2;
  return 1;
}

export function resolveDragonAscension(level: number): number {
  const safe = Math.max(1, Math.floor(Number(level) || 1));
  return safe >= ASCENSION_START_LEVEL
    ? Math.floor((safe - ASCENSION_START_LEVEL) / ASCENSION_STEP_LEVELS) + 1
    : 0;
}

export interface RarityToken {
  label: string;
  tierLabel: string;
  haloTone: HaloTone;
  rimLight: string;
  rimMid: string;
  rimDark: string;
  enamelTop: string;
  enamelBottom: string;
  innerRing: string;
  glyphColor: string;
  auraRgba: string;
  pillClass: string;
  progressClass: string;
}

export const RARITY_TOKENS: Record<BadgeRarity, RarityToken> = {
  bronze: {
    label: "Bronze",
    tierLabel: "Palier I",
    haloTone: "emerald",
    rimLight: "#F4CBA3",
    rimMid: "#C37742",
    rimDark: "#7C3F19",
    enamelTop: "#FFF7EC",
    enamelBottom: "#F5DFC5",
    innerRing: "#E7B484",
    glyphColor: "#8A4519",
    auraRgba: "rgba(195, 119, 66, 0.34)",
    pillClass:
      "border-[#C88454]/45 bg-[#FDF3E7] text-[#8E4A1E] dark:bg-[#3A2416] dark:text-[#F0B88E]",
    progressClass: "bg-[#B86E3C]",
  },
  argent: {
    label: "Argent",
    tierLabel: "Palier II",
    haloTone: "emerald",
    rimLight: "#F8FAFC",
    rimMid: "#94A3B8",
    rimDark: "#475569",
    enamelTop: "#FFFFFF",
    enamelBottom: "#E2E8F0",
    innerRing: "#CBD5E1",
    glyphColor: "#334155",
    auraRgba: "rgba(148, 163, 184, 0.36)",
    pillClass:
      "border-slate-400/50 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
    progressClass: "bg-slate-600 dark:bg-slate-300",
  },
  or: {
    label: "Or",
    tierLabel: "Palier III",
    haloTone: "gold",
    rimLight: "#FFF3B0",
    rimMid: "#E0A11B",
    rimDark: "#8F5A05",
    enamelTop: "#FFFBEB",
    enamelBottom: "#FDE68A",
    innerRing: "#F5CB5C",
    glyphColor: "#854D0E",
    auraRgba: "rgba(224, 161, 27, 0.42)",
    pillClass:
      "border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
    progressClass: "bg-amber-500",
  },
  platine: {
    label: "Platine",
    tierLabel: "Palier IV",
    haloTone: "gold",
    rimLight: "#E0FAFF",
    rimMid: "#1496B0",
    rimDark: "#0A4E61",
    enamelTop: "#F0FDFF",
    enamelBottom: "#CFFAFE",
    innerRing: "#67E8F9",
    glyphColor: "#0E6275",
    auraRgba: "rgba(20, 150, 176, 0.42)",
    pillClass:
      "border-cyan-500/45 bg-cyan-50 text-cyan-900 dark:bg-cyan-950/60 dark:text-cyan-300",
    progressClass: "bg-cyan-600 dark:bg-cyan-400",
  },
  obsidienne: {
    label: "Obsidienne",
    tierLabel: "Palier V",
    haloTone: "royal",
    rimLight: "#FDBA9F",
    rimMid: "#C95230",
    rimDark: "#641F0D",
    enamelTop: "#FFF1EB",
    enamelBottom: "#FCD5C5",
    innerRing: "#F29C7F",
    glyphColor: "#8C2D13",
    auraRgba: "rgba(201, 82, 48, 0.45)",
    pillClass:
      "border-[#C95230]/50 bg-[#FDEEE8] text-[#9E371A] dark:bg-[#3A1C14] dark:text-[#F6A68D]",
    progressClass: "bg-[#C95230]",
  },
  celeste: {
    label: "Céleste",
    tierLabel: "Palier VI",
    haloTone: "royal",
    rimLight: "#FFF5BE",
    rimMid: "#1D7A58",
    rimDark: "#0C3B2A",
    enamelTop: "#F2FFF8",
    enamelBottom: "#D1FAE5",
    innerRing: "#E5A93B",
    glyphColor: "#14533E",
    auraRgba: "rgba(40, 190, 128, 0.48)",
    pillClass:
      "border-[#14533E]/45 bg-[#E8FAF1] text-[#14533E] dark:border-emerald-400/45 dark:bg-emerald-950/60 dark:text-emerald-300",
    progressClass: "bg-[#14533E] dark:bg-emerald-400",
  },
};
