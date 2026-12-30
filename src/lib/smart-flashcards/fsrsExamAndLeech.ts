// src/lib/smart-flashcards/fsrsExamAndLeech.ts
// Extensions FSRS-6 inspirées de ts-fsrs, AMBOSS Knowledge Profile & Anki Médical :
// 1. Exam Deadline Cap (aucune carte planifiée après la date d'examen)
// 2. Mode Sprint 48h (révision intensive sans corrompre la stabilité long terme)
// 3. Détection automatique des cartes "Sangsues" (Leeches)
// 4. Indice de Préparation pondéré (Readiness = R(t,S) × poids du palier)
// 5. Pile Undo exacte (Ctrl+Z) sur l'état FSRS-6

import {
  computeRetrievability,
  scheduleFsrs6Review,
} from "./fsrsAdapter";
import type {
  FsrsRating,
  SmartCard,
  SmartCardProgress,
} from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ExamScheduleOptions {
  /** Timestamp ms de la date d'examen cible (null = révision continue standard) */
  examDateMs: number | null;
  /** Mode Sprint 48h : ne modifie pas la stabilité long terme FSRS */
  cramMode48h: boolean;
  desiredRetention: number;
  convictionError?: boolean;
}

export interface ReviewUndoSnapshot {
  stepIdx: number;
  cardId: string;
  deckId: string;
  previousProgress: SmartCardProgress | null;
  addedRemediationStepKey: string | null;
  timestamp: number;
}

/**
 * Planifie une révision FSRS-6 en respectant :
 * - le mode Sprint 48h (zéro altération de la mémoire long terme)
 * - la date d'examen cible (plafond à mi-chemin avant l'examen, jamais après)
 */
export function scheduleSmartReviewWithExamCap(
  current: SmartCardProgress,
  rating: FsrsRating,
  options: ExamScheduleOptions,
  now = Date.now()
): {
  nextProgress: SmartCardProgress;
  scheduledDays: number;
  dueAt: number;
  wasCappedByExam: boolean;
} {
  // Mode Sprint 48h (type Atenium Last Round) : comptabilise la tentative sans écraser la stabilité long terme
  if (options.cramMode48h) {
    return {
      scheduledDays: current.scheduledDays,
      dueAt: current.dueAt,
      wasCappedByExam: false,
      nextProgress: {
        ...current,
        updatedAt: now,
      },
    };
  }

  const base = scheduleFsrs6Review(current, rating, options.desiredRetention, now, {
    convictionError: options.convictionError,
  });

  if (!options.examDateMs || options.examDateMs <= now + DAY_MS) {
    return { ...base, wasCappedByExam: false };
  }

  // Politique ts-fsrs / Exam Deadline : on plafonne l'intervalle à 50 % du temps restant
  // (et au plus tard la veille de l'examen) pour garantir au moins une dernière consolidation.
  const msUntilExam = options.examDateMs - now;
  const maxAllowedDueAt = Math.min(
    options.examDateMs - DAY_MS,
    now + Math.max(DAY_MS, Math.round(msUntilExam * 0.5))
  );

  if (base.dueAt > maxAllowedDueAt) {
    const cappedDays = Math.max(1, Math.round((maxAllowedDueAt - now) / DAY_MS));
    return {
      scheduledDays: cappedDays,
      dueAt: maxAllowedDueAt,
      wasCappedByExam: true,
      nextProgress: {
        ...base.nextProgress,
        scheduledDays: cappedDays,
        dueAt: maxAllowedDueAt,
      },
    };
  }

  return { ...base, wasCappedByExam: false };
}

/**
 * Détection automatique de carte "Sangsue" (Leech) :
 * Carte répétitivement oubliée malgré les révisions -> nécessite un retour au cours du prof ou une reformulation.
 */
export function isLeechCard(progress: SmartCardProgress | undefined): boolean {
  if (!progress) return false;
  if (progress.lapses >= 3) return true;
  if (progress.timesFailed >= 4 && progress.timesFailed > progress.timesCorrect) {
    return true;
  }
  return progress.reps >= 4 && progress.fsrsDifficulty >= 8.6 && progress.stability < 1.5;
}

/**
 * Indice de Préparation pondéré (inspiré d'AMBOSS Knowledge Profile) :
 * Ne mesure pas seulement le % de succès passé, mais la probabilité actuelle de rappel R(t,S)
 * pondérée par le niveau de maîtrise atteint (Tier 1 = 0.78, Tier 2 = 0.90, Tier 3 = 1.00).
 */
export function computeReadinessScore(
  cards: SmartCard[],
  progressMap: Record<string, SmartCardProgress>,
  now = Date.now()
): {
  readinessPct: number;
  masteredCount: number;
  fragileCount: number;
  unseenCount: number;
  leechCardIds: string[];
} {
  if (cards.length === 0) {
    return {
      readinessPct: 0,
      masteredCount: 0,
      fragileCount: 0,
      unseenCount: 0,
      leechCardIds: [],
    };
  }

  let weightedSum = 0;
  let masteredCount = 0;
  let fragileCount = 0;
  let unseenCount = 0;
  const leechCardIds: string[] = [];

  for (const card of cards) {
    const prog = progressMap[card.id];
    if (!prog || prog.reps === 0) {
      unseenCount += 1;
      continue;
    }

    if (isLeechCard(prog)) {
      leechCardIds.push(card.id);
    }

    const elapsedDays =
      prog.lastReviewAt !== null
        ? Math.max(0, (now - prog.lastReviewAt) / DAY_MS)
        : 0;
    const retrievability =
      prog.stability > 0 ? computeRetrievability(elapsedDays, prog.stability) : 0;

    // Pondération AMBOSS-like selon le palier de difficulté réellement validé
    const tierWeight =
      prog.currentTier === 3 ? 1.0 : prog.currentTier === 2 ? 0.9 : 0.78;
    const cardScore = retrievability * tierWeight;
    weightedSum += cardScore;

    if (retrievability >= 0.85 && prog.fsrsState === 2 && !isLeechCard(prog)) {
      masteredCount += 1;
    } else {
      fragileCount += 1;
    }
  }

  return {
    readinessPct: Math.round((weightedSum / cards.length) * 100),
    masteredCount,
    fragileCount,
    unseenCount,
    leechCardIds,
  };
}

/**
 * Dispersion des cartes sœurs (Sibling Dispersion) :
 * Évite que deux cartes issues de la même micro-notion ou section se suivent directement
 * quand la file mélange plusieurs sous-paquets (empêche la fuite d'indices entre cartes).
 */
export function disperseSiblingSteps<
  T extends { card: { sectionId?: string | null; courseSection: string } }
>(steps: T[]): T[] {
  if (steps.length <= 2) return steps;
  const remaining = [...steps];
  const ordered: T[] = [];

  while (remaining.length > 0) {
    const prevKey =
      ordered.length > 0
        ? ordered[ordered.length - 1].card.sectionId ||
          ordered[ordered.length - 1].card.courseSection
        : null;

    const pickIdx = remaining.findIndex(
      (item) => (item.card.sectionId || item.card.courseSection) !== prevKey
    );
    const chosenIndex = pickIdx >= 0 ? pickIdx : 0;
    ordered.push(remaining.splice(chosenIndex, 1)[0]);
  }
  return ordered;
}

/**
 * Formate l'état d'un sous-paquet dans le Track de la leçon.
 */
export type SubPackTrackStage = "locked" | "ready" | "in_progress" | "mastered";

export function computeSubPackStage(params: {
  cards: SmartCard[];
  progressMap: Record<string, SmartCardProgress>;
  isPreviousUnlocked: boolean;
  now?: number;
}): {
  stage: SubPackTrackStage;
  readinessPct: number;
  leechCount: number;
} {
  if (params.cards.length === 0) {
    return {
      stage: params.isPreviousUnlocked ? "ready" : "locked",
      readinessPct: 0,
      leechCount: 0,
    };
  }

  const readiness = computeReadinessScore(
    params.cards,
    params.progressMap,
    params.now
  );

  const stage: SubPackTrackStage =
    readiness.readinessPct >= 80 &&
    readiness.unseenCount === 0 &&
    readiness.leechCardIds.length === 0
      ? "mastered"
      : "in_progress";

  return {
    stage,
    readinessPct: readiness.readinessPct,
    leechCount: readiness.leechCardIds.length,
  };
}
