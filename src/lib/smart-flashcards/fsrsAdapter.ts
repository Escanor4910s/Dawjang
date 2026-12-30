// src/lib/smart-flashcards/fsrsAdapter.ts
// Implémentation FSRS-6 (21 poids, stabilité court terme, courbe de puissance w20, fuzzing)

import { hashSeed } from "./matchingAlgorithms";
import type {
  FsrsCardState,
  FsrsRating,
  SmartCardProgress,
  SmartConfidenceLevel,
  SmartEvalState,
} from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

const W: readonly number[] = [
  0.212, 1.2931, 2.3065, 8.2956,
  6.4133, 0.8334, 3.0194, 0.001,
  1.8722, 0.1666, 0.796,
  1.4835, 0.0614, 0.2629, 1.6483,
  0.6014, 1.8729,
  0.5425, 0.0912, 0.0658,
  0.1542,
];

const MAX_INTERVAL_DAYS = 365;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createInitialProgress(
  cardId: string,
  deckId: string,
  initialTier: 1 | 2 | 3 = 1,
  now = Date.now()
): SmartCardProgress {
  return {
    cardId,
    deckId,
    fsrsState: 0,
    stability: 0,
    fsrsDifficulty: W[4],
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    dueAt: now,
    lastReviewAt: null,
    usedModalities: [],
    lastModality: null,
    currentTier: initialTier,
    timesCorrect: 0,
    timesFailed: 0,
    updatedAt: now,
  };
}

export function computeRetrievability(
  elapsedDays: number,
  stability: number
): number {
  if (stability <= 0) return 0;
  if (elapsedDays <= 0) return 1;
  const decay = -W[20];
  const factor = Math.pow(0.9, 1 / decay) - 1;
  return Math.pow(1 + (factor * elapsedDays) / stability, decay);
}

function nextIntervalDays(
  stability: number,
  desiredRetention = 0.9,
  fuzzSeed?: string
): number {
  const r = clamp(desiredRetention, 0.75, 0.97);
  const decay = -W[20];
  const factor = Math.pow(0.9, 1 / decay) - 1;
  const rawDays = (stability / factor) * (Math.pow(r, 1 / decay) - 1);
  let interval = clamp(Math.round(rawDays), 1, MAX_INTERVAL_DAYS);

  if (fuzzSeed && interval >= 4) {
    const fuzzRange =
      interval < 7 ? 1 : interval < 30 ? 2 : Math.max(2, Math.round(interval * 0.05));
    const span = fuzzRange * 2 + 1;
    const delta = (hashSeed(fuzzSeed) % span) - fuzzRange;
    interval = clamp(interval + delta, 1, MAX_INTERVAL_DAYS);
  }
  return interval;
}

function initDifficulty(rating: FsrsRating): number {
  return clamp(W[4] - Math.exp(W[5] * (rating - 1)) + 1, 1, 10);
}

function nextDifficulty(d: number, rating: FsrsRating): number {
  const deltaD = -W[6] * (rating - 3);
  const damped = d + deltaD * ((10 - d) / 9);
  const d0Easy = initDifficulty(4);
  const reverted = W[7] * d0Easy + (1 - W[7]) * damped;
  return clamp(reverted, 1, 10);
}

function shortTermStability(s: number, rating: FsrsRating): number {
  const base = Math.max(0.1, s);
  const factor = Math.exp(W[17] * (rating - 3 + W[18])) * Math.pow(base, -W[19]);
  return Math.max(0.1, base * (rating >= 3 ? Math.max(1, factor) : factor));
}

function nextRecallStability(
  d: number,
  s: number,
  r: number,
  rating: FsrsRating
): number {
  const hardPenalty = rating === 2 ? W[15] : 1;
  const easyBonus = rating === 4 ? W[16] : 1;
  const gain =
    Math.exp(W[8]) *
    (11 - d) *
    Math.pow(Math.max(0.1, s), -W[9]) *
    (Math.exp((1 - r) * W[10]) - 1) *
    hardPenalty *
    easyBonus;
  return Math.max(0.1, s * (1 + gain));
}

function nextForgetStability(d: number, s: number, r: number): number {
  const sMin = Math.max(0.1, s / Math.exp(W[17] * W[18]));
  const computed =
    W[11] *
    Math.pow(d, -W[12]) *
    (Math.pow(Math.max(0.1, s) + 1, W[13]) - 1) *
    Math.exp((1 - r) * W[14]);
  return clamp(Math.min(computed, sMin), 0.1, s);
}

export function isConvictionError(
  status: Exclude<SmartEvalState, "idle">,
  confidence?: SmartConfidenceLevel | null
): boolean {
  return status === "incorrect" && confidence === "confident";
}

export function mapOutcomeToFsrsRating(params: {
  status: Exclude<SmartEvalState, "idle">;
  movesUsed: number;
  hintUsed: boolean;
  wasRemediation: boolean;
  explicitRating?: FsrsRating;
  confidence?: SmartConfidenceLevel | null;
}): FsrsRating {
  if (params.explicitRating) {
    if (params.confidence === "guess" && params.explicitRating > 2) {
      return 2;
    }
    if (params.confidence === "unsure" && params.explicitRating > 3) {
      return 3;
    }
    return params.explicitRating;
  }
  if (params.status === "incorrect") return 1;
  if (
    params.status === "partial" ||
    params.hintUsed ||
    params.wasRemediation ||
    params.confidence === "guess"
  ) {
    return 2;
  }
  if (params.confidence === "unsure") return 3;
  return params.movesUsed <= 1 ? 4 : 3;
}

export function scheduleFsrs6Review(
  current: SmartCardProgress,
  rating: FsrsRating,
  desiredRetention = 0.9,
  now = Date.now(),
  options?: { convictionError?: boolean }
): {
  nextProgress: SmartCardProgress;
  scheduledDays: number;
  dueAt: number;
} {
  const isConviction = rating === 1 && Boolean(options?.convictionError);
  const utcDay = new Date(now).toISOString().slice(0, 10);
  const elapsedDays =
    current.lastReviewAt !== null
      ? Math.max(0, (now - current.lastReviewAt) / DAY_MS)
      : 0;

  let nextStability = current.stability;
  let nextDiff = current.fsrsDifficulty;
  let nextState: FsrsCardState = current.fsrsState;
  let nextLapses = current.lapses;
  let scheduledDays = 0;
  let dueAt = now;

  if (current.fsrsState === 0 || current.reps === 0) {
    nextStability = Math.max(0.1, W[rating - 1]);
    nextDiff = initDifficulty(rating);

    if (rating === 1) {
      nextState = 1;
      scheduledDays = 0;
      if (isConviction) {
        nextDiff = clamp(nextDiff + 0.5, 1, 10);
        nextStability = Math.max(0.1, nextStability * 0.85);
        dueAt = now + 5 * MINUTE_MS;
      } else {
        dueAt = now + 10 * MINUTE_MS;
      }
    } else if (rating === 2) {
      nextState = 1;
      scheduledDays = 0.5;
      dueAt = now + 12 * 60 * MINUTE_MS;
    } else {
      nextState = 2;
      const seed = `${current.cardId}::${utcDay}::${current.reps}::${rating}`;
      scheduledDays = nextIntervalDays(nextStability, desiredRetention, seed);
      dueAt = now + scheduledDays * DAY_MS;
    }
  } else {
    nextDiff = nextDifficulty(current.fsrsDifficulty, rating);

    if (elapsedDays < 1) {
      nextStability = shortTermStability(current.stability, rating);
    } else {
      const r = computeRetrievability(elapsedDays, current.stability);
      if (rating === 1) {
        nextStability = nextForgetStability(current.fsrsDifficulty, current.stability, r);
      } else {
        nextStability = nextRecallStability(current.fsrsDifficulty, current.stability, r, rating);
      }
    }

    if (rating === 1) {
      nextLapses += 1;
      nextState = 3;
      scheduledDays = 0;
      if (isConviction) {
        nextDiff = clamp(nextDiff + 0.5, 1, 10);
        nextStability = Math.max(0.1, nextStability * 0.85);
        dueAt = now + 5 * MINUTE_MS;
      } else {
        dueAt = now + 10 * MINUTE_MS;
      }
    } else if (rating === 2 && current.fsrsState !== 2) {
      nextState = 1;
      scheduledDays = 1;
      dueAt = now + DAY_MS;
    } else {
      nextState = 2;
      const seed = `${current.cardId}::${utcDay}::${current.reps}::${rating}`;
      scheduledDays = nextIntervalDays(nextStability, desiredRetention, seed);
      dueAt = now + scheduledDays * DAY_MS;
    }
  }

  return {
    scheduledDays,
    dueAt,
    nextProgress: {
      ...current,
      fsrsState: nextState,
      stability: Number(nextStability.toFixed(4)),
      fsrsDifficulty: Number(nextDiff.toFixed(4)),
      elapsedDays: Number(elapsedDays.toFixed(3)),
      scheduledDays,
      reps: current.reps + 1,
      lapses: nextLapses,
      dueAt,
      lastReviewAt: now,
      updatedAt: now,
    },
  };
}

export function isCardDue(progress: SmartCardProgress | undefined, now = Date.now()): boolean {
  if (!progress) return true;
  return progress.dueAt <= now;
}

export function countDueCards(
  cardIds: string[],
  progressMap: Record<string, SmartCardProgress>,
  now = Date.now()
): number {
  let count = 0;
  for (const id of cardIds) {
    if (isCardDue(progressMap[id], now)) count += 1;
  }
  return count;
}

export function formatNextInterval(dueAt: number, now = Date.now()): string {
  const diffMs = Math.max(0, dueAt - now);
  const mins = Math.round(diffMs / MINUTE_MS);
  if (mins < 60) return `${Math.max(1, mins)} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.round(diffMs / DAY_MS);
  if (days < 30) return `${days} j`;
  const months = Math.round(days / 30);
  return `${months} mois`;
}
