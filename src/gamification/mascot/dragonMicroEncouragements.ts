// src/gamification/mascot/dragonMicroEncouragements.ts
// Générateur de micro-encouragements académiques courts pilotés par la progression réelle de l'étudiant.

import { getStageManifest } from "@/gamification/mascot/dragonStageManifest";
import { resolveDragonStage } from "@/gamification/tokens";
import type { DragonMood } from "@/lib/dragonEventBus";

export interface DragonEncouragementContext {
  level: number;
  levelProgressPercent: number;
  streakDays: number;
  dueReviewCount: number;
  hasActiveGeneration?: boolean;
  mood?: DragonMood;
  hour?: number;
}

/**
 * Sélectionne une phrase courte (<= 72 caractères) liée à la situation académique réelle
 * afin d'offrir une présence chaleureuse, utile et jamais bavarde.
 */
export function buildContextualEncouragement(
  ctx: DragonEncouragementContext,
  rotationIndex = 0
): string {
  const hour = ctx.hour ?? new Date().getHours();
  const stage = resolveDragonStage(ctx.level);
  const stageInfo = getStageManifest(stage);
  const pool: string[] = [];

  if (ctx.hasActiveGeneration) {
    pool.push(
      "Je prépare tes supports — garde ton élan.",
      "Forge active : tes prochains items arrivent."
    );
  }

  if (ctx.dueReviewCount > 0) {
    if (ctx.dueReviewCount === 1) {
      pool.push("1 révision FSRS prête : 2 min pour l'ancrer.");
    } else if (ctx.dueReviewCount <= 8) {
      pool.push(
        `${ctx.dueReviewCount} révisions FSRS prêtes — idéal pour démarrer.`
      );
    } else {
      pool.push(
        `${ctx.dueReviewCount} cartes FSRS t'attendent — 10 min suffisent.`
      );
    }
  }

  if (ctx.levelProgressPercent >= 82) {
    const remainingPct = Math.max(1, 100 - Math.round(ctx.levelProgressPercent));
    pool.push(
      `Plus que ${remainingPct} % avant le niveau ${ctx.level + 1} !`
    );
  }

  if (stageInfo.nextLevel && stageInfo.nextLevel - ctx.level === 1) {
    pool.push(
      `Bientôt un nouveau stade au niveau ${stageInfo.nextLevel}.`
    );
  }

  if (ctx.streakDays >= 7) {
    pool.push(
      `${ctx.streakDays} jours de suite — une régularité de major.`
    );
  } else if (ctx.streakDays >= 3) {
    pool.push(
      `Série de ${ctx.streakDays} jours vive : on entretient la flamme.`
    );
  } else if (ctx.streakDays === 0) {
    pool.push("Une courte session suffit pour lancer ta série.");
  }

  if (hour >= 22 || hour < 5) {
    pool.push("Session calme du soir : consolide puis repose-toi.");
  } else if (hour >= 5 && hour < 11) {
    pool.push("Bon début de journée — un chapitre clair d'abord.");
  } else {
    pool.push("15 minutes actives valent mieux que deux heures passives.");
  }

  if (pool.length === 0) {
    return "Prêt pour une courte session ciblée ?";
  }

  const idx = Math.abs(rotationIndex) % pool.length;
  return pool[idx];
}

export const PET_INTERACTION_QUIPS: readonly string[] = [
  "Prêt à verrouiller le prochain chapitre !",
  "Ton compagnon est au poste avec toi.",
  "On garde le cap, une notion à la fois.",
  "Belle énergie — à toi de jouer !",
  "Ton Dragon veille sur ta série quotidienne.",
];

export function pickPetQuip(index: number): string {
  return PET_INTERACTION_QUIPS[Math.abs(index) % PET_INTERACTION_QUIPS.length];
}
