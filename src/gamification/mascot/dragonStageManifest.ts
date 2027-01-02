// src/gamification/mascot/dragonStageManifest.ts
// SOURCE UNIQUE : l'Atelier, les bulles de l'Arbre d'évolution, les médaillons et la 3D utilisent ce manifeste.
// Chaque stade est lié aux seuils exacts de niveau et d'XP de PRESTIGE_RANKS (1/0, 3/800, 7/5800, 12/24200, 18/80000).

import {
  DRAGON_STAGE_THRESHOLDS,
  resolveDragonStage,
  type DragonStageNumber,
} from "@/gamification/tokens";

export type DragonEquipmentSlotId = "gem" | "scarf" | "crown" | "halo";
export type DragonStageRoman = "I" | "II" | "III" | "IV" | "V";

export interface DragonEquipmentSpec {
  id: DragonEquipmentSlotId;
  label: string;
  lore: string;
  minLevel: number;
  /** Nom exact du nœud/mesh dans le .glb Blender (ex: "slot_gem") */
  glbNodeName: string;
  accentHex: string;
}

export interface DragonStageManifestEntry {
  stage: DragonStageNumber;
  romanNumeral: DragonStageRoman;
  name: string;
  shortName: string;
  minLevel: number;
  nextLevel: number | null;
  /** XP total requis pour atteindre ce stade (aligné sur PRESTIGE_RANKS) */
  minXp: number;
  /** XP total requis pour le stade suivant (null au Stade 5 — Ascension infinie) */
  nextStageXp: number | null;
  tagline: string;
  /** Résumé anatomique 3D des transformations propres à ce stade */
  morphologySummary: string;
  /** Équipements emblématiques portés en aperçu de stade */
  signatureSlots: readonly DragonEquipmentSlotId[];
  /** Modèle 3D Draco .glb propre au stade */
  modelUrl: string;
  /** Portrait PNG transparent HD rendu pour ce même stade (Arbre, Sanctuaire, avatars) */
  portraitUrl: string;
  /** Échelle & cadrage caméra dans le Sanctuaire 3D */
  modelScale: number;
  cameraDistance: number;
  /** Éclairage studio 3 points & identité chromatique propres au stade */
  keyLightHex: string;
  rimLightHex: string;
  ambientGlowHex: string;
  badgeBgHex: string;
  badgeTextHex: string;
}

export interface DragonStageEvolutionProgress {
  stage: DragonStageNumber;
  manifest: DragonStageManifestEntry;
  nextManifest: DragonStageManifestEntry | null;
  /** Progression normalisée [0..1] au sein du stade courant vers le prochain stade */
  stageProgressRatio: number;
  /** XP accumulée depuis l'entrée dans ce stade */
  xpInStage: number;
  /** XP totale nécessaire pour traverser ce stade */
  xpSpanForStage: number;
  /** XP restante avant la prochaine métamorphose (0 au Stade 5) */
  xpRemainingToNextStage: number;
  /** Vrai à partir de 80 % de la jauge vers le stade suivant */
  isEvolutionImminent: boolean;
}

export const DRAGON_EQUIPMENT_SLOTS: readonly DragonEquipmentSpec[] = [
  {
    id: "gem",
    label: "Gemme d'Émeraude",
    lore: "Cristal sternal forgé dès la première semaine de garde.",
    minLevel: 3,
    glbNodeName: "slot_gem",
    accentHex: "#34D399",
  },
  {
    id: "scarf",
    label: "Écharpe Académique",
    lore: "Tissu carmin et or des externes confirmés.",
    minLevel: 7,
    glbNodeName: "slot_scarf",
    accentHex: "#E36B42",
  },
  {
    id: "crown",
    label: "Couronne Impériale",
    lore: "Diadème forgé des candidats de niveau concours.",
    minLevel: 12,
    glbNodeName: "slot_crown",
    accentHex: "#F5BD41",
  },
  {
    id: "halo",
    label: "Auréole Céleste",
    lore: "Anneau runique en lévitation des Majors DawJang.",
    minLevel: 18,
    glbNodeName: "slot_halo",
    accentHex: "#FDE68A",
  },
];

export const DRAGON_STAGE_MANIFEST: readonly DragonStageManifestEntry[] = [
  {
    stage: 1,
    romanNumeral: "I",
    name: "Dragonnet d'Émeraude",
    shortName: "Dragonnet",
    minLevel: DRAGON_STAGE_THRESHOLDS[0],
    nextLevel: DRAGON_STAGE_THRESHOLDS[1],
    minXp: 0,
    nextStageXp: 800,
    tagline: "Bourgeons dorés, étoile frontale et ailettes émeraude",
    morphologySummary:
      "Dragonnet émeraude aux bourgeons de cornes dorés, étoile frontale DawJang, ailettes souples, ventre crème strié et queue étoilée.",
    signatureSlots: [],
    modelUrl: "/models/dragon-stage-1.glb",
    portraitUrl: "/images/mascot/dragon-stage-1.png",
    modelScale: 1.0,
    cameraDistance: 4.1,
    keyLightHex: "#FFF7E8",
    rimLightHex: "#34D399",
    ambientGlowHex: "#10B981",
    badgeBgHex: "rgba(16, 185, 129, 0.16)",
    badgeTextHex: "#059669",
  },
  {
    stage: 2,
    romanNumeral: "II",
    name: "Wyverne de l'Atelier",
    shortName: "Wyverne",
    minLevel: DRAGON_STAGE_THRESHOLDS[1],
    nextLevel: DRAGON_STAGE_THRESHOLDS[2],
    minXp: 800,
    nextStageXp: 5800,
    tagline: "Ailes terracotta nerveuses, griffes d'or et gemme sternale",
    morphologySummary:
      "Sortie de l'œuf sur ses pattes griffues, ailes terracotta à quatre nervures, cornes dorées annelées et crête dorsale sculptée.",
    signatureSlots: ["gem"],
    modelUrl: "/models/dragon-stage-2.glb",
    portraitUrl: "/images/mascot/dragon-stage-2.png",
    modelScale: 1.0,
    cameraDistance: 4.3,
    keyLightHex: "#FFF1DC",
    rimLightHex: "#F59E0B",
    ambientGlowHex: "#E36B42",
    badgeBgHex: "rgba(227, 107, 66, 0.16)",
    badgeTextHex: "#C95230",
  },
  {
    stage: 3,
    romanNumeral: "III",
    name: "Dragon Érudit",
    shortName: "Érudit",
    minLevel: DRAGON_STAGE_THRESHOLDS[2],
    nextLevel: DRAGON_STAGE_THRESHOLDS[3],
    minXp: 5800,
    nextStageXp: 24200,
    tagline: "Lunettes de laiton et écharpe académique carmin-or",
    morphologySummary:
      "Écailles sarcelle-émeraude satinées, lunettes rondes en laiton brossé, écharpe tissée carmin-or et bagues de cornes gravées.",
    signatureSlots: ["gem", "scarf"],
    modelUrl: "/models/dragon-stage-3.glb",
    portraitUrl: "/images/mascot/dragon-stage-3.png",
    modelScale: 1.0,
    cameraDistance: 4.5,
    keyLightHex: "#FFF8E4",
    rimLightHex: "#2DD4BF",
    ambientGlowHex: "#0F766E",
    badgeBgHex: "rgba(15, 118, 110, 0.16)",
    badgeTextHex: "#0F766E",
  },
  {
    stage: 4,
    romanNumeral: "IV",
    name: "Dragon Impérial",
    shortName: "Impérial",
    minLevel: DRAGON_STAGE_THRESHOLDS[3],
    nextLevel: DRAGON_STAGE_THRESHOLDS[4],
    minXp: 24200,
    nextStageXp: 80000,
    tagline: "Manteau carmin brodé d'or, oreilles voilées et envergure royale",
    morphologySummary:
      "Épaulières en velours carmin bordées d'or martelé, fermoir losange pectoral, oreilles voilées dorées et cornes impériales.",
    signatureSlots: ["gem", "scarf", "crown"],
    modelUrl: "/models/dragon-stage-4.glb",
    portraitUrl: "/images/mascot/dragon-stage-4.png",
    modelScale: 1.0,
    cameraDistance: 4.7,
    keyLightHex: "#FFECC8",
    rimLightHex: "#FB923C",
    ambientGlowHex: "#B91C1C",
    badgeBgHex: "rgba(185, 28, 28, 0.15)",
    badgeTextHex: "#B91C1C",
  },
  {
    stage: 5,
    romanNumeral: "V",
    name: "Grand Dragon Céleste",
    shortName: "Céleste",
    minLevel: DRAGON_STAGE_THRESHOLDS[4],
    nextLevel: null,
    minXp: 80000,
    nextStageXp: null,
    tagline: "Cape royale carmin-or, couronne et astrolabe céleste gravé",
    morphologySummary:
      "Cape impériale en velours carmin, couronne d'or martelé, astrolabe céleste étoilé en rotation, six plumes runiques et lévitation.",
    signatureSlots: ["gem", "scarf", "crown", "halo"],
    modelUrl: "/models/dragon-stage-5.glb",
    portraitUrl: "/images/mascot/dragon-stage-5.png",
    modelScale: 1.0,
    cameraDistance: 4.9,
    keyLightHex: "#FFFBEB",
    rimLightHex: "#FDE047",
    ambientGlowHex: "#D97706",
    badgeBgHex: "rgba(245, 189, 65, 0.2)",
    badgeTextHex: "#B45309",
  },
];

export function getStageManifest(stage: DragonStageNumber): DragonStageManifestEntry {
  return DRAGON_STAGE_MANIFEST[stage - 1] || DRAGON_STAGE_MANIFEST[0];
}

export function getEquippedSlotsForLevel(level: number): DragonEquipmentSlotId[] {
  const safeLevel = Math.max(1, Math.floor(level || 1));
  return DRAGON_EQUIPMENT_SLOTS.filter((slot) => safeLevel >= slot.minLevel).map(
    (slot) => slot.id
  );
}

/**
 * Résout le stade actif et la progression exacte en XP vers la prochaine métamorphose
 * (à partir du niveau et, lorsqu'elle est fournie, de l'XP totale cumulée).
 */
export function resolveDragonStageEvolutionProgress(
  level: number,
  totalXp?: number,
  levelProgressPercent?: number
): DragonStageEvolutionProgress {
  const safeLevel = Math.max(1, Math.floor(Number(level) || 1));
  let stage: DragonStageNumber = resolveDragonStage(safeLevel);

  // Si l'XP totale est connue et cohérente, elle confirme également les seuils de stade
  if (typeof totalXp === "number" && Number.isFinite(totalXp) && totalXp >= 0) {
    for (let i = DRAGON_STAGE_MANIFEST.length - 1; i >= 0; i--) {
      if (totalXp >= DRAGON_STAGE_MANIFEST[i].minXp) {
        stage = Math.max(stage, DRAGON_STAGE_MANIFEST[i].stage) as DragonStageNumber;
        break;
      }
    }
  }

  const manifest = getStageManifest(stage);
  const nextManifest =
    stage < 5 ? getStageManifest((stage + 1) as DragonStageNumber) : null;

  if (!nextManifest || manifest.nextStageXp === null) {
    return {
      stage,
      manifest,
      nextManifest: null,
      stageProgressRatio: 1,
      xpInStage: Math.max(0, (totalXp ?? manifest.minXp) - manifest.minXp),
      xpSpanForStage: 0,
      xpRemainingToNextStage: 0,
      isEvolutionImminent: false,
    };
  }

  const xpSpanForStage = Math.max(1, manifest.nextStageXp - manifest.minXp);

  if (typeof totalXp === "number" && Number.isFinite(totalXp) && totalXp >= 0) {
    const xpInStage = Math.max(0, totalXp - manifest.minXp);
    const stageProgressRatio = Math.min(1, Math.max(0, xpInStage / xpSpanForStage));
    const xpRemainingToNextStage = Math.max(0, manifest.nextStageXp - Math.round(totalXp));
    return {
      stage,
      manifest,
      nextManifest,
      stageProgressRatio,
      xpInStage,
      xpSpanForStage,
      xpRemainingToNextStage,
      isEvolutionImminent: stageProgressRatio >= 0.8,
    };
  }

  // Repli déterministe depuis le niveau + pourcentage du palier courant
  const levelSpan = Math.max(1, (manifest.nextLevel ?? safeLevel + 1) - manifest.minLevel);
  const intraLevelFrac = Math.min(1, Math.max(0, (levelProgressPercent ?? 0) / 100));
  const stageProgressRatio = Math.min(
    1,
    Math.max(0, (safeLevel - manifest.minLevel + intraLevelFrac) / levelSpan)
  );
  const xpInStage = Math.round(stageProgressRatio * xpSpanForStage);
  const xpRemainingToNextStage = Math.max(0, xpSpanForStage - xpInStage);

  return {
    stage,
    manifest,
    nextManifest,
    stageProgressRatio,
    xpInStage,
    xpSpanForStage,
    xpRemainingToNextStage,
    isEvolutionImminent: stageProgressRatio >= 0.8,
  };
}

/** Formate un seuil XP compact pour les nœuds de frise (ex: 0 XP, 800 XP, 5,8k XP, 80k XP). */
export function formatCompactXpThreshold(xp: number): string {
  const safe = Math.max(0, Math.round(xp || 0));
  if (safe < 1000) return `${safe} XP`;
  if (safe >= 10000) return `${Math.round(safe / 1000)}k XP`;
  const k = (safe / 1000).toFixed(1).replace(".", ",");
  return `${k}k XP`;
}

/** Progression continue [0..1] sur la frise à 6 nœuds (5 stades + nœud Ascension). */
export function computeEvolutionTimelineFill(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level || 1));
  const currentStage = resolveDragonStage(safeLevel);
  const cur = getStageManifest(currentStage);
  const frac = cur.nextLevel
    ? Math.min(1, Math.max(0, (safeLevel - cur.minLevel) / Math.max(1, cur.nextLevel - cur.minLevel)))
    : 1;
  return Math.min(1, Math.max(0, (currentStage - 1 + frac) / 5));
}
