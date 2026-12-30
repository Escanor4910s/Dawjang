// src/lib/smart-flashcards/sessionEngine.ts
// File de session sans doublons, priorisation FSRS-6, rotation des modalités & Mastery Loop (5A)

import { isCardDue } from "./fsrsAdapter";
import { hashSeed, seededShuffle } from "./matchingAlgorithms";
import type {
  SmartCard,
  SmartCardProgress,
  SmartDeck,
  SmartFlashcardConfig,
  SmartQuestionModality,
  SmartSessionStep,
} from "./types";

const ACTIVE_RECALL_ORDER: readonly SmartQuestionModality[] = [
  "fill_blank",
  "open_question",
  "word_bank",
  "read_understand",
  "matching",
  "categorize",
  "multiple_choice",
  "true_false",
];

const SCAFFOLDED_ORDER: readonly SmartQuestionModality[] = [
  "word_bank",
  "multiple_choice",
  "matching",
  "categorize",
  "true_false",
  "fill_blank",
  "open_question",
  "read_understand",
];

function getCardPlayableModalities(
  card: SmartCard,
  enabledModalities: SmartQuestionModality[],
  engineMode: SmartFlashcardConfig["engineMode"]
): SmartQuestionModality[] {
  if (engineMode === "spaced_repetition" && enabledModalities.length === 0) {
    return ["read_understand"];
  }

  const supported = new Set<SmartQuestionModality>(card.availableModalities);
  if (!card.mcq) supported.delete("multiple_choice");
  if (!card.trueFalse) supported.delete("true_false");
  if (!card.cloze) {
    supported.delete("word_bank");
    supported.delete("fill_blank");
  }
  if (!card.categorize) supported.delete("categorize");
  if (!card.matching) supported.delete("matching");

  const filtered = enabledModalities.filter((m) => supported.has(m));
  if (filtered.length > 0) return filtered;

  const fallback = card.availableModalities.filter((m) => supported.has(m));
  return fallback.length > 0 ? fallback : ["read_understand"];
}

const ACTIVE_RECALL_MODALITIES = new Set<SmartQuestionModality>([
  "fill_blank",
  "word_bank",
  "open_question",
]);

function pickByCognitivePriority(
  candidates: SmartQuestionModality[],
  preferActiveRecall: boolean,
  slotIndex: number
): SmartQuestionModality {
  const order = preferActiveRecall ? ACTIVE_RECALL_ORDER : SCAFFOLDED_ORDER;
  const recallPool = preferActiveRecall
    ? candidates.filter((m) => ACTIVE_RECALL_MODALITIES.has(m))
    : [];
  const effectivePool = recallPool.length > 0 ? recallPool : candidates;
  const sorted = [...effectivePool].sort(
    (a, b) => order.indexOf(a) - order.indexOf(b)
  );
  // Alterne uniquement dans la bande haute (2 meilleurs formats du palier) sans jamais redescendre en reconnaissance si du rappel actif est disponible
  const topBandSize = Math.min(2, sorted.length);
  return sorted[slotIndex % topBandSize];
}

export function pickNextModalityForCard(params: {
  card: SmartCard;
  progress?: SmartCardProgress;
  enabledModalities: SmartQuestionModality[];
  engineMode: SmartFlashcardConfig["engineMode"];
  excludeModality?: SmartQuestionModality | null;
  slotIndex: number;
}): {
  modality: SmartQuestionModality;
  previousModality?: SmartQuestionModality;
} {
  const playable = getCardPlayableModalities(
    params.card,
    params.enabledModalities,
    params.engineMode
  );
  const used = params.progress?.usedModalities || [];
  const lastModality = params.excludeModality ?? params.progress?.lastModality ?? undefined;

  // Difficulté désirable (A2) : rappel libre prioritaire dès qu'une carte est en consolidation (Tier >= 2 ou révisée sans oubli)
  const preferActiveRecall = Boolean(
    params.progress
      ? params.progress.fsrsState !== 3 &&
          (params.progress.currentTier >= 2 ||
            (params.progress.reps >= 1 && params.progress.fsrsState === 2))
      : params.card.difficulty >= 3
  );

  const unseen = playable.filter((m) => !used.includes(m) && m !== lastModality);
  if (unseen.length > 0) {
    return {
      modality: pickByCognitivePriority(unseen, preferActiveRecall, params.slotIndex),
      previousModality: lastModality || undefined,
    };
  }

  const different = playable.filter((m) => m !== lastModality);
  if (different.length > 0) {
    return {
      modality: pickByCognitivePriority(different, preferActiveRecall, params.slotIndex),
      previousModality: lastModality || undefined,
    };
  }

  return {
    modality: pickByCognitivePriority(playable, preferActiveRecall, params.slotIndex),
    previousModality: lastModality || undefined,
  };
}

export function resolveEffectivePrompt(
  card: SmartCard,
  activeTier: 1 | 2 | 3
): string {
  if (activeTier === 3 && card.variants?.level3Prompt) return card.variants.level3Prompt;
  if (activeTier === 2 && card.variants?.level2Prompt) return card.variants.level2Prompt;
  return card.variants?.level1Prompt || card.prompt;
}

export function buildSessionQueue(
  deck: SmartDeck,
  config: SmartFlashcardConfig,
  options: {
    onlyCardIds?: string[];
    sessionSeed?: string;
    now?: number;
  } = {}
): SmartSessionStep[] {
  const now = options.now ?? Date.now();
  let pool = [...deck.cards];

  if (options.onlyCardIds && options.onlyCardIds.length > 0) {
    const idSet = new Set(options.onlyCardIds);
    pool = pool.filter((c) => idSet.has(c.id));
  }

  if (pool.length === 0) return [];

  if (config.engineMode === "spaced_repetition" || config.sortBy === "due_first") {
    pool.sort((a, b) => {
      const pA = deck.progress[a.id];
      const pB = deck.progress[b.id];
      const dueA = isCardDue(pA, now) ? 0 : 1;
      const dueB = isCardDue(pB, now) ? 0 : 1;
      if (dueA !== dueB) return dueA - dueB;
      return (pA?.dueAt ?? 0) - (pB?.dueAt ?? 0) || a.position - b.position;
    });
  } else if (config.sortBy === "weakest_first") {
    pool.sort((a, b) => {
      const pA = deck.progress[a.id];
      const pB = deck.progress[b.id];
      const scoreA = (pA?.lapses ?? 0) * 3 + (pA?.timesFailed ?? 0) - (pA?.timesCorrect ?? 0);
      const scoreB = (pB?.lapses ?? 0) * 3 + (pB?.timesFailed ?? 0) - (pB?.timesCorrect ?? 0);
      return scoreB - scoreA || a.position - b.position;
    });
  } else if (config.sortBy === "random") {
    pool = seededShuffle(pool, options.sessionSeed || `${deck.id}-${deck.sessionsCompleted}-${now}`);
  } else {
    pool.sort((a, b) => a.position - b.position);
  }

  const targetSize = Math.min(pool.length, Math.max(1, config.cardsPerCycle));
  const selected = pool.slice(0, targetSize);

  return selected.map((card, idx) => {
    const prog = deck.progress[card.id];
    const { modality, previousModality } = pickNextModalityForCard({
      card,
      progress: prog,
      enabledModalities: config.enabledModalities,
      engineMode: config.engineMode,
      slotIndex: idx,
    });

    const activeTier: 1 | 2 | 3 = config.difficultyEscalation
      ? prog?.currentTier || (Math.min(3, 1 + deck.sessionsCompleted) as 1 | 2 | 3)
      : card.difficulty;

    return {
      stepKey: `${card.id}::pass1::${idx}`,
      card,
      modality,
      activeTier,
      effectivePrompt: resolveEffectivePrompt(card, activeTier),
      previousModality,
      isRemediationPass: false,
      attemptPass: 1,
    };
  });
}

export function buildMasteryRemediationStep(params: {
  failedStep: SmartSessionStep;
  progress?: SmartCardProgress;
  config: SmartFlashcardConfig;
  currentQueueLength: number;
}): SmartSessionStep | null {
  if (!params.config.masteryLoop) return null;
  if (params.failedStep.attemptPass >= 3) return null;

  const { modality } = pickNextModalityForCard({
    card: params.failedStep.card,
    progress: params.progress,
    enabledModalities: params.config.enabledModalities,
    engineMode: params.config.engineMode,
    excludeModality: params.failedStep.modality,
    slotIndex: params.currentQueueLength,
  });

  const nextPass = params.failedStep.attemptPass + 1;

  return {
    stepKey: `${params.failedStep.card.id}::pass${nextPass}::${params.currentQueueLength}`,
    card: params.failedStep.card,
    modality,
    activeTier: params.failedStep.activeTier,
    effectivePrompt: resolveEffectivePrompt(params.failedStep.card, params.failedStep.activeTier),
    previousModality: params.failedStep.modality,
    isRemediationPass: true,
    attemptPass: nextPass,
  };
}

/**
 * Espacement intra-session dans la Mastery Loop (B5) :
 * Réinjecte une carte ratée 3 à 4 positions plus loin dans la file (ou en fin de file s'il reste < 3 cartes).
 */
export function insertRemediationStepWithSpacing(
  queue: SmartSessionStep[],
  currentStepIdx: number,
  remediationStep: SmartSessionStep,
  minOffset = 3,
  maxOffset = 4
): SmartSessionStep[] {
  const remainingAfterCurrent = Math.max(0, queue.length - 1 - currentStepIdx);
  if (remainingAfterCurrent < minOffset) {
    return [...queue, remediationStep];
  }
  const span = Math.max(1, maxOffset - minOffset + 1);
  const offset = minOffset + (hashSeed(remediationStep.stepKey) % span);
  const insertIdx = Math.min(queue.length, currentStepIdx + offset);
  const next = [...queue];
  next.splice(insertIdx, 0, remediationStep);
  return next;
}
