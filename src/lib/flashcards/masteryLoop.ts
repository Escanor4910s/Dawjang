// src/lib/flashcards/masteryLoop.ts
// Moteur pur de session active :
//  • Algorithme de Sattolo (permutation cyclique sans point fixe : aucune carte à sa place précédente)
//  • Mastery Loop : une carte notée "À revoir" (1) reste en session jusqu'à validation (>= 2)
//  • Compteur de cartes uniques maîtrisées, tracking des échecs (everFailedIds) et anti-farming XP

import type { SrsRating } from "./fsrs";

function secureRandom(): number {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 2 ** 32;
  }
  return Math.random();
}

/**
 * Permutation de Sattolo : garantit mathématiquement qu'aucun élément ne reste
 * à son index d'origine (pour tout tableau de longueur >= 2).
 */
export function sattoloShuffle<T>(input: readonly T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(secureRandom() * i); // strictement < i (différence clé vs Fisher-Yates)
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Mélange un lot en garantissant une permutation différente d'un ordre précédent
 * (utilise Sattolo quand le lot correspond à l'ordre antérieur).
 */
export function buildAntiHabitOrder(
  ids: readonly string[],
  previousOrder?: readonly string[]
): string[] {
  if (ids.length <= 1) return [...ids];
  if (!previousOrder || previousOrder.length === 0) {
    return sattoloShuffle(ids);
  }
  const prevKey = previousOrder.join("|");
  let candidate = sattoloShuffle(ids);
  for (let attempt = 0; attempt < 5 && candidate.join("|") === prevKey; attempt++) {
    candidate = sattoloShuffle(candidate);
  }
  return candidate;
}

export interface MasteryLoopState {
  /** File dynamique des IDs restant à passer (indice 0 = carte courante) */
  queue: string[];
  /** Ensemble des IDs initiaux de la session (pour calculer la progression réelle) */
  initialIds: string[];
  /** IDs validés (>= 2) — la session se termine quand masteredIds.length === initialIds.length */
  masteredIds: string[];
  /** IDs actuellement en attente de remédiation (notés 1 et pas encore validés) */
  remediationIds: string[];
  /** Tous les IDs notés 1 au moins une fois pendant la session (transmis au modal "+ Nouvelles") */
  everFailedIds: string[];
  /** Compteur d'échecs par carte (pour ajuster l'espacement de retour) */
  failCountById: Record<string, number>;
  /** Anti-farming XP : une seule récompense par carte unique */
  xpAwardedIds: string[];
  /** Décompte des 4 notes sur l'ensemble des tentatives */
  results: Record<SrsRating, number>;
  startedAt: number;
}

export function createMasteryLoopState(
  sessionIds: readonly string[],
  previousOrder?: readonly string[]
): MasteryLoopState {
  const uniqueIds = Array.from(new Set(sessionIds));
  const ordered = buildAntiHabitOrder(uniqueIds, previousOrder);
  return {
    queue: ordered,
    initialIds: uniqueIds,
    masteredIds: [],
    remediationIds: [],
    everFailedIds: [],
    failCountById: {},
    xpAwardedIds: [],
    results: { 1: 0, 2: 0, 3: 0, 4: 0 },
    startedAt: Date.now(),
  };
}

export interface MasteryStepResult {
  nextState: MasteryLoopState;
  isComplete: boolean;
  /** true uniquement si c'est la 1re évaluation de cette carte (pour créditer l'XP 1 seule fois) */
  shouldAwardXp: boolean;
  /** true si la carte a été replacée dans la boucle de remédiation */
  requeued: boolean;
}

/**
 * Applique une note FSRS-6 dans la Mastery Loop :
 *  - rating === 1 (À revoir) : réinsère la carte 2 à 4 places plus loin (ou en fin de file si <= 3 cartes)
 *    jusqu'à ce qu'elle soit validée au moins en Difficile (2).
 *  - rating >= 2 : marque la carte comme maîtrisée pour cette session et la retire de la remédiation.
 */
export function advanceMasteryLoop(
  state: MasteryLoopState,
  rating: SrsRating
): MasteryStepResult {
  const currentId = state.queue[0];
  if (!currentId) {
    return { nextState: state, isComplete: true, shouldAwardXp: false, requeued: false };
  }

  const remaining = state.queue.slice(1);
  const alreadyAwarded = state.xpAwardedIds.includes(currentId);
  const xpAwardedIds = alreadyAwarded ? state.xpAwardedIds : [...state.xpAwardedIds, currentId];
  const results: Record<SrsRating, number> = {
    ...state.results,
    [rating]: state.results[rating] + 1,
  };

  if (rating === 1) {
    const prevFails = state.failCountById[currentId] || 0;
    const nextFails = prevFails + 1;
    // Espacement adaptatif : revient vite (2 cartes) après 2 échecs, un peu plus loin (4) au 1er échec
    const desiredGap = nextFails >= 2 ? 2 : 4;
    const insertAt = Math.min(remaining.length, Math.max(1, desiredGap));
    const nextQueue = [...remaining];
    nextQueue.splice(insertAt, 0, currentId);

    const finalQueue = nextQueue.length === 0 ? [currentId] : nextQueue;

    const remediationIds = state.remediationIds.includes(currentId)
      ? state.remediationIds
      : [...state.remediationIds, currentId];
    const everFailedIds = state.everFailedIds.includes(currentId)
      ? state.everFailedIds
      : [...state.everFailedIds, currentId];

    return {
      nextState: {
        ...state,
        queue: finalQueue,
        remediationIds,
        everFailedIds,
        failCountById: { ...state.failCountById, [currentId]: nextFails },
        xpAwardedIds,
        results,
      },
      isComplete: false,
      shouldAwardXp: !alreadyAwarded,
      requeued: true,
    };
  }

  // Carte validée (>= 2) : quitte la boucle de remédiation
  const masteredIds = state.masteredIds.includes(currentId)
    ? state.masteredIds
    : [...state.masteredIds, currentId];
  const remediationIds = state.remediationIds.filter((id) => id !== currentId);

  return {
    nextState: {
      ...state,
      queue: remaining,
      masteredIds,
      remediationIds,
      xpAwardedIds,
      results,
    },
    isComplete: remaining.length === 0,
    shouldAwardXp: !alreadyAwarded,
    requeued: false,
  };
}

/** Repousse la carte courante en fin de file sans la noter */
export function skipInMasteryLoop(state: MasteryLoopState): MasteryLoopState {
  if (state.queue.length <= 1) return state;
  const [head, ...rest] = state.queue;
  return { ...state, queue: [...rest, head] };
}

/** Retire proprement une carte supprimée en cours de session */
export function removeCardFromMasteryLoop(
  state: MasteryLoopState,
  cardId: string
): MasteryLoopState {
  return {
    ...state,
    queue: state.queue.filter((id) => id !== cardId),
    initialIds: state.initialIds.filter((id) => id !== cardId),
    masteredIds: state.masteredIds.filter((id) => id !== cardId),
    remediationIds: state.remediationIds.filter((id) => id !== cardId),
  };
}

/** Progression réelle (basée sur les cartes uniques validées, pas les passages répétés) */
export function getMasteryProgress(state: MasteryLoopState): {
  masteredCount: number;
  totalUnique: number;
  remediationCount: number;
  pct: number;
} {
  const totalUnique = Math.max(1, state.initialIds.length);
  const masteredCount = state.masteredIds.length;
  return {
    masteredCount,
    totalUnique: state.initialIds.length,
    remediationCount: state.remediationIds.length,
    pct: Math.min(100, Math.round((masteredCount / totalUnique) * 100)),
  };
}
