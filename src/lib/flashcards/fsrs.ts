// src/lib/flashcards/fsrs.ts
// ─────────────────────────────────────────────────────────────────────────────
// Planificateur FSRS-6 (21 paramètres) :
//   • Courbe d'oubli paramétrique (w[20])
//   • Short-term stability pour les révisions le même jour (w[17..19])
//   • Fuzzing déterministe ±5 % anti-pics (intervalles >= 4 j)
//   • Mode Exam Deadline : garantit au moins une révision avant l'épreuve
// Notes : 1 = À revoir, 2 = Difficile, 3 = Correct, 4 = Facile
// ─────────────────────────────────────────────────────────────────────────────

export type SrsRating = 1 | 2 | 3 | 4;
export type SrsPhase = "new" | "learning" | "review" | "relearning";

export interface Fsrs6State {
  phase: SrsPhase;
  stability: number;
  difficulty: number;
  /** Échéance (timestamp ms) */
  dueAt: number;
  /** Dernière révision (timestamp ms) */
  lastReviewAt: number | null;
  reps: number;
  lapses: number;
  /** Nombre de révisions effectuées dans la même journée */
  sameDayReps: number;
  /** Échéance d'examen optionnelle (ms) qui plafonne la prochaine révision */
  examDeadlineAt?: number | null;
}

// Alias rétro-compatibilité
export type SrsState = Fsrs6State;

// Poids par défaut officiels FSRS-6 (21 paramètres)
const W = [
  0.212, 1.2931, 2.3065, 8.2956, // w[0..3] : stabilité initiale S0(G)
  6.4133, 0.8334,                // w[4..5] : difficulté initiale D0(G)
  3.0194, 0.001,                 // w[6..7] : mise à jour & mean reversion D
  1.8722, 0.1666, 0.796,         // w[8..10]: stabilité après rappel
  1.4835, 0.0614, 0.2629, 1.6483,// w[11..14]: stabilité après oubli (lapse)
  0.6014, 1.8729,                // w[15..16]: hard penalty / easy bonus
  0.5425, 0.0912, 0.0658,        // w[17..19]: short-term stability (même jour)
  0.1542,                        // w[20]   : exposant de décroissance (decay)
] as const;

const DECAY = -W[20];
const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;
const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const MAX_INTERVAL_DAYS = 3650;

const LEARNING_STEP_AGAIN_MIN = 1;
const LEARNING_STEP_HARD_MIN = 6;
const RELEARNING_STEP_MIN = 10;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export interface ScheduleOptions {
  now?: number;
  retention?: number;
  enableFuzz?: boolean;
  /** Date d'examen cible (timestamp ms), prioritaire sur state.examDeadlineAt si fournie */
  examDeadlineAt?: number | null;
}

export function createNewSrsState(now = Date.now(), examDeadlineAt?: number | null): Fsrs6State {
  return {
    phase: "new",
    stability: 0,
    difficulty: 0,
    dueAt: now,
    lastReviewAt: null,
    reps: 0,
    lapses: 0,
    sameDayReps: 0,
    examDeadlineAt: examDeadlineAt ?? null,
  };
}

/** Probabilité de rappel R(t, S) selon FSRS-6 */
export function retrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  return Math.pow(1 + (FACTOR * Math.max(0, elapsedDays)) / stability, DECAY);
}

/** Intervalle brut (jours) pour atteindre la rétention cible r */
export function intervalForStability(stability: number, retention: number): number {
  const r = clamp(retention, 0.7, 0.97);
  const days = (stability / FACTOR) * (Math.pow(r, 1 / DECAY) - 1);
  return clamp(Math.round(days), 1, MAX_INTERVAL_DAYS);
}

const initStability = (g: SrsRating) => Math.max(W[g - 1], 0.1);

const initDifficulty = (g: SrsRating) =>
  clamp(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);

/** Mise à jour FSRS-6 de la difficulté avec damping linéaire + mean reversion vers D0(4) */
function nextDifficulty(d: number, g: SrsRating): number {
  const deltaD = -W[6] * (g - 3);
  const damped = d + (deltaD * (10 - d)) / 9;
  return clamp(W[7] * initDifficulty(4) + (1 - W[7]) * damped, 1, 10);
}

/** Stabilité court terme (révision le même jour, FSRS-6) */
function shortTermStability(s: number, g: SrsRating): number {
  const safeS = Math.max(0.1, s);
  const factor = Math.exp(W[17] * (g - 3 + W[18])) * Math.pow(safeS, -W[19]);
  const next = safeS * (g >= 3 ? Math.max(1, factor) : factor);
  return Math.max(0.1, next);
}

/** Stabilité long terme après rappel (elapsedDays >= 1) */
function stabilityAfterRecall(d: number, s: number, r: number, g: SrsRating): number {
  const hardPenalty = g === 2 ? W[15] : 1;
  const easyBonus = g === 4 ? W[16] : 1;
  return (
    s *
    (1 +
      Math.exp(W[8]) *
        (11 - d) *
        Math.pow(s, -W[9]) *
        (Math.exp(W[10] * (1 - r)) - 1) *
        hardPenalty *
        easyBonus)
  );
}

/** Stabilité après oubli (lapse) */
function stabilityAfterLapse(d: number, s: number, r: number): number {
  const next =
    W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
  return Math.max(0.1, Math.min(next, s));
}

/** Léger fuzzing ±5 % pour éviter les avalanches de révisions le même jour */
function applyFuzz(intervalDays: number): number {
  if (intervalDays < 4) return intervalDays;
  const delta = Math.max(1, Math.round(intervalDays * 0.05));
  const minDay = Math.max(2, intervalDays - delta);
  const maxDay = Math.min(MAX_INTERVAL_DAYS, intervalDays + delta);
  let rand = Math.random();
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    rand = buf[0] / 2 ** 32;
  }
  return Math.floor(minDay + rand * (maxDay - minDay + 1));
}

/** Plafonne l'échéance avant la date d'examen (mode Exam Deadline) */
function computeDueWithDeadline(
  now: number,
  intervalDays: number,
  enableFuzz: boolean,
  examDeadlineAt?: number | null
): number {
  const fuzzedDays = enableFuzz ? applyFuzz(intervalDays) : intervalDays;
  let dueAt = now + fuzzedDays * DAY;

  if (examDeadlineAt && examDeadlineAt > now) {
    const msLeft = examDeadlineAt - now;
    const bufferMs = msLeft > 3 * DAY ? DAY : Math.min(12 * HOUR, Math.floor(msLeft * 0.4));
    const ceiling = now + Math.max(6 * HOUR, msLeft - bufferMs);
    if (dueAt > ceiling) {
      dueAt = ceiling;
    }
  }
  return Math.round(dueAt);
}

function isSameLocalDay(tsA: number, tsB: number): boolean {
  const a = new Date(tsA);
  const b = new Date(tsB);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Calcule le nouvel état FSRS-6 après une note.
 * Supporte aussi bien la signature v3 (`options`) que l'ancienne signature positionnelle `(state, rating, now, retention)`.
 */
export function scheduleReview(
  current: Fsrs6State | undefined,
  rating: SrsRating,
  nowOrOptions: number | ScheduleOptions = Date.now(),
  legacyRetention = 0.9
): Fsrs6State {
  const opts: ScheduleOptions =
    typeof nowOrOptions === "number"
      ? { now: nowOrOptions, retention: legacyRetention, enableFuzz: true }
      : nowOrOptions;

  const now = opts.now ?? Date.now();
  const retention = clamp(opts.retention ?? 0.9, 0.7, 0.97);
  const enableFuzz = opts.enableFuzz ?? true;

  const state = current ?? createNewSrsState(now, opts.examDeadlineAt);
  const examDeadlineAt =
    opts.examDeadlineAt !== undefined ? opts.examDeadlineAt : state.examDeadlineAt ?? null;

  const sameDay = state.lastReviewAt !== null && isSameLocalDay(state.lastReviewAt, now);
  const sameDayReps = sameDay ? (state.sameDayReps || 0) + 1 : 1;
  const reps = state.reps + 1;

  // 1. Première rencontre
  if (state.phase === "new") {
    const stability = initStability(rating);
    const difficulty = initDifficulty(rating);
    if (rating === 1 || rating === 2) {
      return {
        phase: "learning",
        stability,
        difficulty,
        dueAt: now + (rating === 1 ? LEARNING_STEP_AGAIN_MIN : LEARNING_STEP_HARD_MIN) * MINUTE,
        lastReviewAt: now,
        reps,
        lapses: state.lapses,
        sameDayReps,
        examDeadlineAt,
      };
    }
    const interval = intervalForStability(stability, retention);
    return {
      phase: "review",
      stability,
      difficulty,
      dueAt: computeDueWithDeadline(now, interval, enableFuzz, examDeadlineAt),
      lastReviewAt: now,
      reps,
      lapses: state.lapses,
      sameDayReps,
      examDeadlineAt,
    };
  }

  // 2. Phase d'apprentissage / réapprentissage (pas courts en minutes)
  if (state.phase === "learning" || state.phase === "relearning") {
    const difficulty = nextDifficulty(state.difficulty, rating);
    const nextStab = shortTermStability(state.stability, rating);
    if (rating === 1 || rating === 2) {
      return {
        ...state,
        stability: nextStab,
        difficulty,
        dueAt: now + (rating === 1 ? LEARNING_STEP_AGAIN_MIN : LEARNING_STEP_HARD_MIN) * MINUTE,
        lastReviewAt: now,
        reps,
        sameDayReps,
        examDeadlineAt,
      };
    }
    const graduatedStability =
      rating === 4 ? Math.max(nextStab, initStability(4)) : Math.max(nextStab, 1);
    const interval = intervalForStability(graduatedStability, retention);
    return {
      phase: "review",
      stability: graduatedStability,
      difficulty,
      dueAt: computeDueWithDeadline(now, interval, enableFuzz, examDeadlineAt),
      lastReviewAt: now,
      reps,
      lapses: state.lapses,
      sameDayReps,
      examDeadlineAt,
    };
  }

  // 3. Révision espacée (distingue short-term même jour vs long-term)
  const elapsedDays = state.lastReviewAt ? Math.max(0, (now - state.lastReviewAt) / DAY) : 0;
  const r = retrievability(elapsedDays, state.stability);
  const difficulty = nextDifficulty(state.difficulty, rating);

  if (rating === 1) {
    const lapsedStability =
      elapsedDays < 1
        ? shortTermStability(state.stability, 1)
        : stabilityAfterLapse(state.difficulty, state.stability, r);
    return {
      phase: "relearning",
      stability: lapsedStability,
      difficulty,
      dueAt: now + RELEARNING_STEP_MIN * MINUTE,
      lastReviewAt: now,
      reps,
      lapses: state.lapses + 1,
      sameDayReps,
      examDeadlineAt,
    };
  }

  const nextStab =
    elapsedDays < 1
      ? shortTermStability(state.stability, rating)
      : stabilityAfterRecall(state.difficulty, state.stability, r, rating);

  const interval = intervalForStability(nextStab, retention);
  return {
    phase: "review",
    stability: nextStab,
    difficulty,
    dueAt: computeDueWithDeadline(now, interval, enableFuzz, examDeadlineAt),
    lastReviewAt: now,
    reps,
    lapses: state.lapses,
    sameDayReps,
    examDeadlineAt,
  };
}

export function formatDelay(ms: number): string {
  const minutes = Math.round(ms / MINUTE);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.round(ms / DAY);
  if (days < 31) return `${days} j`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} mois`;
  return `${(days / 365).toFixed(1).replace(".0", "")} an(s)`;
}

/** Aperçu déterministe (sans fuzzing) des 4 délais affichés sous les boutons */
export function previewRatings(
  current: Fsrs6State | undefined,
  now = Date.now(),
  retention = 0.9,
  examDeadlineAt?: number | null
): Record<SrsRating, string> {
  const out = {} as Record<SrsRating, string>;
  ([1, 2, 3, 4] as SrsRating[]).forEach((g) => {
    const next = scheduleReview(current, g, {
      now,
      retention,
      enableFuzz: false,
      examDeadlineAt,
    });
    out[g] = formatDelay(Math.max(MINUTE, next.dueAt - now));
  });
  return out;
}

export function currentRetrievability(state: Fsrs6State | undefined, now = Date.now()): number {
  if (!state || state.phase === "new" || !state.lastReviewAt) return 0;
  return retrievability((now - state.lastReviewAt) / DAY, state.stability);
}
