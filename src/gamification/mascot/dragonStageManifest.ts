// src/gamification/mascot/dragonStageManifest.ts
// SOURCE UNIQUE : l'Atelier, les bulles de l'Arbre d'évolution et les portraits utilisent ce manifeste.
// Chaque portrait PNG transparent correspond au même stade évolutif que `modelUrl`.

import {
  DRAGON_STAGE_THRESHOLDS,
  resolveDragonStage,
  type DragonStageNumber,
} from "@/gamification/tokens";

export type DragonEquipmentSlotId = "gem" | "scarf" | "crown" | "halo";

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
  name: string;
  shortName: string;
  minLevel: number;
  nextLevel: number | null;
  tagline: string;
  /** Modèle 3D Draco .glb propre au stade */
  modelUrl: string;
  /** Portrait PNG transparent HD rendu pour ce même stade (Arbre, Sanctuaire, avatars) */
  portraitUrl: string;
  /** Échelle & cadrage caméra dans le Sanctuaire 3D */
  modelScale: number;
  cameraDistance: number;
  /** Éclairage studio 3 points propre au stade */
  keyLightHex: string;
  rimLightHex: string;
  ambientGlowHex: string;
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
    name: "Dragonnet d'Émeraude",
    shortName: "Dragonnet",
    minLevel: DRAGON_STAGE_THRESHOLDS[0],
    nextLevel: DRAGON_STAGE_THRESHOLDS[1],
    tagline: "Éclosion et écailles naissantes",
    modelUrl: "/models/dragon-stage-1.glb",
    portraitUrl: "/images/mascot/dragon-stage-1.png",
    modelScale: 1.0,
    cameraDistance: 4.1,
    keyLightHex: "#FFF5E4",
    rimLightHex: "#34D399",
    ambientGlowHex: "#10B981",
  },
  {
    stage: 2,
    name: "Wyverne de l'Atelier",
    shortName: "Wyverne",
    minLevel: DRAGON_STAGE_THRESHOLDS[1],
    nextLevel: DRAGON_STAGE_THRESHOLDS[2],
    tagline: "Ailes déployées et gemme de poitrail active",
    modelUrl: "/models/dragon-stage-2.glb",
    portraitUrl: "/images/mascot/dragon-stage-2.png",
    modelScale: 1.0,
    cameraDistance: 4.3,
    keyLightHex: "#FFF1DC",
    rimLightHex: "#F59E0B",
    ambientGlowHex: "#E36B42",
  },
  {
    stage: 3,
    name: "Dragon Érudit",
    shortName: "Érudit",
    minLevel: DRAGON_STAGE_THRESHOLDS[2],
    nextLevel: DRAGON_STAGE_THRESHOLDS[3],
    tagline: "Écharpe académique et maîtrise docimologique",
    modelUrl: "/models/dragon-stage-3.glb",
    portraitUrl: "/images/mascot/dragon-stage-3.png",
    modelScale: 1.0,
    cameraDistance: 4.5,
    keyLightHex: "#FFF7E0",
    rimLightHex: "#FBBF24",
    ambientGlowHex: "#D97706",
  },
  {
    stage: 4,
    name: "Dragon Impérial",
    shortName: "Impérial",
    minLevel: DRAGON_STAGE_THRESHOLDS[3],
    nextLevel: DRAGON_STAGE_THRESHOLDS[4],
    tagline: "Couronne dorée et envergure de concours",
    modelUrl: "/models/dragon-stage-4.glb",
    portraitUrl: "/images/mascot/dragon-stage-4.png",
    modelScale: 1.0,
    cameraDistance: 4.7,
    keyLightHex: "#FFECC8",
    rimLightHex: "#FB923C",
    ambientGlowHex: "#C95230",
  },
  {
    stage: 5,
    name: "Grand Dragon Céleste",
    shortName: "Céleste",
    minLevel: DRAGON_STAGE_THRESHOLDS[4],
    nextLevel: null,
    tagline: "Auréole souveraine et ascension infinie",
    modelUrl: "/models/dragon-stage-5.glb",
    portraitUrl: "/images/mascot/dragon-stage-5.png",
    modelScale: 1.0,
    cameraDistance: 4.9,
    keyLightHex: "#FFFBEB",
    rimLightHex: "#FDE047",
    ambientGlowHex: "#E5A93B",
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
