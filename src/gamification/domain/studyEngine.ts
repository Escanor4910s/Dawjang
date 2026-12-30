// src/gamification/domain/studyEngine.ts
// Couche 1 (100 % pur TypeScript — 0 React, 0 DOM, 0 window, 0 localStorage) :
// Calcule les gains d'XP, combos scopés (QCM ≠ Flashcards), quotas, plafond journalier,
// historique réel 28 jours, badges et transitions de progression.

import {
  DAILY_ACTION_QUOTAS,
  DAILY_XP_CAP,
  buildAcademicBadges,
  resolveRankForXp,
  type AcademicBadge,
  type BadgeRarity,
  type DailyBudgetState,
  type RealStudyMetrics,
  type StudyActionPayload,
  type StudyActionType,
  type UserStatsState,
} from "@/gamification/domain/catalog";
import { resolveDragonStage, type DragonStageNumber } from "@/gamification/tokens";

export type ComboScope = "qcm" | "flashcards";

export interface StudyActivityLog {
  /** Clé "YYYY-MM-DD" -> nombre d'actions validées ce jour-là (nettoyé sur 35 jours glissants) */
  [dateKey: string]: number;
}

export interface ExtendedMetrics extends RealStudyMetrics {
  dailyActivityLog?: StudyActivityLog;
}

export interface ExtendedUserStats extends UserStatsState {
  metrics: ExtendedMetrics;
  comboByScope?: Partial<Record<ComboScope, number>>;
}

export type DomainFeedbackEvent =
  | {
      type: "xp_orb";
      amount: number;
      tone: "emerald" | "gold";
      origin?: { x: number; y: number };
    }
  | {
      type: "verdict";
      scope: ComboScope | "general";
      correct: boolean;
      title: string;
      quip: string;
      xpDelta: number;
      comboCount?: number;
      stage: DragonStageNumber;
      level: number;
      rankTitle: string;
    }
  | {
      type: "combo";
      scope: ComboScope;
      comboCount: number;
      xpDelta: number;
      stage: DragonStageNumber;
      level: number;
      rankTitle: string;
    }
  | {
      type: "milestone";
      kind:
        | "session"
        | "streak"
        | "dailyProtocolClear"
        | "studyBlock"
        | "courseMastered"
        | "encourage";
      title: string;
      quip: string;
      xpDelta: number;
      scorePercent?: number;
      level: number;
      rankTitle: string;
      progressPct: number;
      streakDays: number;
      stage: DragonStageNumber;
      bypassExamSilence?: boolean;
    }
  | {
      type: "perfect_exam";
      title: string;
      xpDelta: number;
      scorePercent?: number;
      level: number;
      rankTitle: string;
      progressPct: number;
      streakDays: number;
      stage: DragonStageNumber;
    }
  | {
      type: "duel_victory";
      title: string;
      xpDelta: number;
      level: number;
      rankTitle: string;
      progressPct: number;
      streakDays: number;
      stage: DragonStageNumber;
    }
  | {
      type: "level_up";
      level: number;
      previousLevel: number;
      rankTitle: string;
      xpDelta: number;
      progressPct: number;
      streakDays: number;
      stage: DragonStageNumber;
    }
  | {
      type: "evolution";
      stage: DragonStageNumber;
      previousStage: DragonStageNumber;
      level: number;
      previousLevel: number;
      rankTitle: string;
      xpDelta: number;
      progressPct: number;
      streakDays: number;
    }
  | {
      type: "badge_unlocked";
      badgeId: string;
      badgeName: string;
      description: string;
      rarity: BadgeRarity;
      category: string;
      tier: number;
      xpBonus: number;
      level: number;
      rankTitle: string;
      progressPct: number;
      stage: DragonStageNumber;
    };

export interface EvaluationContext {
  nowMs?: number;
  todayKey?: string;
  yesterdayKey?: string;
  formattedDate?: string;
  /** Permet à grantDawJangXP(amount) d'honorer réellement le montant (toujours plafonné au budget jour). */
  xpOverride?: number;
}

export interface StudyEvaluationOutput {
  xpAwarded: number;
  capped: boolean;
  leveledUp: boolean;
  evolved: boolean;
  newlyUnlocked: AcademicBadge[];
  nextStats: ExtendedUserStats;
  events: DomainFeedbackEvent[];
  reason: string;
}

export function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

export function buildReal28DayMatrix(
  log: StudyActivityLog = {},
  today: Date = new Date()
): number[][] {
  const days: number[] = [];
  for (let offset = 27; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const count = log[formatDateKey(d)] || 0;
    const intensity =
      count === 0 ? 0 : count <= 3 ? 1 : count <= 10 ? 2 : count <= 25 ? 3 : 4;
    days.push(intensity);
  }
  return [
    days.slice(0, 7),
    days.slice(7, 14),
    days.slice(14, 21),
    days.slice(21, 28),
  ];
}

export function compute28DayActivePercent(
  log: StudyActivityLog = {},
  today: Date = new Date()
): number {
  let activeDays = 0;
  for (let offset = 27; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    if ((log[formatDateKey(d)] || 0) > 0) activeDays += 1;
  }
  return Math.round((activeDays / 28) * 100);
}

export function incrementDailyActivity(
  log: StudyActivityLog | undefined,
  todayKey: string
): StudyActivityLog {
  const next: StudyActivityLog = {
    ...(log || {}),
    [todayKey]: ((log || {})[todayKey] || 0) + 1,
  };
  const keys = Object.keys(next).sort();
  while (keys.length > 35) {
    const oldest = keys.shift();
    if (oldest) delete next[oldest];
  }
  return next;
}

function touchStudyStreak(
  metrics: ExtendedMetrics,
  todayKey: string,
  yesterdayKey: string
): ExtendedMetrics {
  const dailyActivityLog = incrementDailyActivity(metrics.dailyActivityLog, todayKey);
  if (metrics.lastStudyDate === todayKey) {
    return { ...metrics, dailyActivityLog };
  }
  const continued = metrics.lastStudyDate === yesterdayKey;
  const streakDays = continued ? metrics.streakDays + 1 : 1;
  return {
    ...metrics,
    streakDays,
    longestStreak: Math.max(metrics.longestStreak, streakDays),
    lastStudyDate: todayKey,
    dailyActivityLog,
  };
}

function isComboMilestone(count: number): boolean {
  return (
    count === 3 ||
    count === 5 ||
    count === 8 ||
    (count >= 10 && count % 5 === 0)
  );
}

function resolveScope(type: StudyActionType): ComboScope | null {
  if (type === "qcm_answer") return "qcm";
  if (type === "flashcard_review" || type === "smart_flashcard_mastered") {
    return "flashcards";
  }
  return null;
}

/**
 * Helper pur pour déduire les événements de progression (évolution / level-up / badges)
 * sans aucun effet de bord UI.
 */
export function buildProgressionEvents(params: {
  prevLevel: number;
  nextLevel: number;
  rankTitle: string;
  totalAwarded: number;
  progressPct?: number;
  streakDays?: number;
  unlockedBadges: Array<{
    id: string;
    name: string;
    description: string;
    rarity: BadgeRarity;
    category: string;
    tier: number;
    xpBonus: number;
  }>;
}): DomainFeedbackEvent[] {
  const events: DomainFeedbackEvent[] = [];
  const prevStage = resolveDragonStage(params.prevLevel);
  const nextStage = resolveDragonStage(params.nextLevel);
  const progressPct = params.progressPct ?? 0;
  const streakDays = params.streakDays ?? 0;

  if (nextStage > prevStage) {
    events.push({
      type: "evolution",
      stage: nextStage,
      previousStage: prevStage,
      level: params.nextLevel,
      previousLevel: params.prevLevel,
      rankTitle: params.rankTitle,
      xpDelta: params.totalAwarded,
      progressPct,
      streakDays,
    });
  } else if (params.nextLevel > params.prevLevel) {
    events.push({
      type: "level_up",
      level: params.nextLevel,
      previousLevel: params.prevLevel,
      rankTitle: params.rankTitle,
      xpDelta: params.totalAwarded,
      progressPct,
      streakDays,
      stage: nextStage,
    });
  }

  for (const b of params.unlockedBadges.slice(0, 3)) {
    events.push({
      type: "badge_unlocked",
      badgeId: b.id,
      badgeName: b.name,
      description: b.description,
      rarity: b.rarity,
      category: b.category,
      tier: b.tier,
      xpBonus: b.xpBonus,
      level: params.nextLevel,
      rankTitle: params.rankTitle,
      progressPct,
      stage: nextStage,
    });
  }

  return events;
}

/**
 * Fonction 100 % pure : prend un état + une action, retourne le nouvel état et la liste
 * ordonnée des événements métier à confier à l'orchestrateur UI.
 */
export function evaluateStudyAction(
  current: ExtendedUserStats,
  payload: StudyActionPayload,
  ctx: EvaluationContext = {}
): StudyEvaluationOutput {
  const nowDate = ctx.nowMs ? new Date(ctx.nowMs) : new Date();
  const todayKey = ctx.todayKey || formatDateKey(nowDate);
  const yesterdayDate = new Date(nowDate);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayKey = ctx.yesterdayKey || formatDateKey(yesterdayDate);
  const formattedDate =
    ctx.formattedDate ||
    nowDate.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  // Reset du budget journalier si changement de jour
  const budget: DailyBudgetState =
    current.dailyBudget?.dateKey === todayKey
      ? current.dailyBudget
      : { dateKey: todayKey, xpEarnedToday: 0, counts: {} };

  const metrics = touchStudyStreak({ ...current.metrics }, todayKey, yesterdayKey);
  let baseXp = 0;
  let reason = payload.label || "Activité validée";

  switch (payload.type) {
    case "flashcard_review": {
      const r = payload.rating || "good";
      baseXp = r === "again" ? 4 : r === "hard" ? 7 : r === "easy" ? 12 : 10;
      if (r !== "again") metrics.flashcardsMastered += 1;
      reason = "Flashcard consolidée";
      break;
    }
    case "smart_flashcard_mastered": {
      baseXp = payload.correct === false ? 4 : 12;
      if (payload.correct !== false) metrics.flashcardsMastered += 1;
      reason = "Smart Flashcard maîtrisée";
      break;
    }
    case "flashcard_session_complete": {
      const count = Math.max(0, payload.cardsCount || 0);
      baseXp = count >= 10 ? 35 : count >= 5 ? 18 : 0;
      reason = `Session Flashcards (${count} cartes)`;
      break;
    }
    case "qcm_answer": {
      metrics.qcmSolved += 1;
      if (payload.correct) {
        metrics.qcmCorrect += 1;
        baseXp = 8;
        if (payload.responseTimeSec && payload.responseTimeSec <= 8) {
          metrics.fastAnswers += 1;
        }
        if (payload.isInfiniteMode) {
          metrics.currentInfiniteStreak += 1;
          metrics.infiniteStreak = Math.max(
            metrics.infiniteStreak,
            metrics.currentInfiniteStreak
          );
          if (metrics.currentInfiniteStreak % 10 === 0) {
            baseXp += 15;
            reason = `Série Mode Infini : ${metrics.currentInfiniteStreak} justes d'affilée`;
          }
        }
      } else {
        baseXp = 2;
        if (payload.isInfiniteMode) metrics.currentInfiniteStreak = 0;
      }
      break;
    }
    case "qcm_session_complete": {
      const pct = Math.max(0, Math.min(100, Math.round(payload.scorePercent || 0)));
      const qCount = Math.max(1, payload.questionCount || 5);
      baseXp = qCount >= 5 ? 40 + (pct >= 90 ? 50 : pct >= 75 ? 25 : 0) : 15;
      if (qCount >= 5 && pct >= 85) metrics.perfectSeries += 1;
      reason = `Session QCM terminée (${pct} %)`;
      break;
    }
    case "examen_blanc_complete": {
      const pct = Math.max(0, Math.min(100, Math.round(payload.scorePercent || 0)));
      const qCount = Math.max(1, payload.questionCount || 10);
      metrics.examensBlancsCompleted += 1;
      if (pct >= 85) metrics.perfectSeries += 1;
      baseXp = qCount >= 10 ? 120 + (pct >= 80 ? 100 : pct >= 60 ? 50 : 0) : 60;
      reason = `Examen Blanc remis (${pct} %)`;
      break;
    }
    case "duel_complete": {
      metrics.duelsPlayed += 1;
      if (payload.won) {
        metrics.duelsWon += 1;
        baseXp = 95;
        reason = "Victoire en Duel académique";
      } else {
        baseXp = 35;
        reason = "Duel académique terminé";
      }
      break;
    }
    case "summary_created":
      metrics.summariesCreated += 1;
      baseXp = 25;
      reason = "Nouvelle synthèse structurée";
      break;
    case "course_added":
      metrics.coursesAdded += 1;
      baseXp = 15;
      reason = "Nouveau cours indexé";
      break;
    case "daily_goal_completed":
      baseXp = 10;
      reason = payload.label || "Objectif quotidien validé";
      break;
    case "daily_protocol_clear":
      baseXp = 30;
      reason = payload.label || "Protocole du jour 100 % bouclé";
      break;
    case "study_block_scheduled":
      baseXp = 5;
      reason = payload.label || "Créneau planifié";
      break;
    case "study_block_completed":
      baseXp = 20;
      reason = payload.label || "Créneau d'étude bouclé";
      break;
    case "weak_spot_targeted":
      baseXp = 15;
      reason = payload.label || "Point faible ciblé";
      break;
    case "course_mastered":
      baseXp = 20;
      reason = payload.label || "Cours marqué maîtrisé";
      break;
    case "summary_reviewed":
      baseXp = 15;
      reason = payload.label || "Synthèse relue activement";
      break;
    case "community_help":
      baseXp = 15;
      reason = payload.label || "Contribution d'entraide";
      break;
    case "general_bonus":
      baseXp = 0;
      reason = payload.label || "Action académique";
      break;
  }

  if (typeof ctx.xpOverride === "number" && ctx.xpOverride > 0) {
    baseXp = Math.round(ctx.xpOverride);
  }

  if (payload.subjectKey) {
    const cleanSubj = payload.subjectKey.trim().toLowerCase();
    if (cleanSubj && !metrics.subjectsExplored.includes(cleanSubj)) {
      metrics.subjectsExplored = [...metrics.subjectsExplored, cleanSubj];
    }
  }

  // Quotas & plafond journalier strict (850 XP/j)
  const quotaConfig = DAILY_ACTION_QUOTAS[payload.type];
  const usedCount = budget.counts[payload.type] || 0;
  const remainingDailyXp = Math.max(0, DAILY_XP_CAP - budget.xpEarnedToday);

  let xpAwarded = 0;
  let capped = false;
  if (usedCount < quotaConfig.maxPerDay && remainingDailyXp > 0) {
    xpAwarded = Math.min(baseXp, remainingDailyXp);
  } else if (baseXp > 0) {
    capped = true;
  }

  // Combos scopés (QCM ≠ Flashcards)
  const comboByScope = { ...(current.comboByScope || {}) };
  const scope = resolveScope(payload.type);
  let comboMilestone = 0;
  let activeCombo = 0;
  if (scope) {
    const isHit =
      payload.type === "flashcard_review"
        ? (payload.rating || "good") !== "again"
        : payload.correct !== false;
    activeCombo = isHit ? (comboByScope[scope] || 0) + 1 : 0;
    comboByScope[scope] = activeCombo;
    if (isHit && isComboMilestone(activeCombo)) comboMilestone = activeCombo;
  }

  // Évaluation des 48 badges + rangs
  const provisionalXp = current.xp + xpAwarded;
  const evaluatedBadges = buildAcademicBadges(
    metrics,
    provisionalXp,
    current.unlockedBadgeDates,
    current.pinnedBadgeIds
  );
  const prevUnlockedSet = new Set(current.unlockedBadgeIds);
  const newlyUnlocked = evaluatedBadges.filter(
    (b) => b.unlocked && !prevUnlockedSet.has(b.id)
  );
  const badgeBonusXp = newlyUnlocked.reduce((sum, b) => sum + b.xpBonus, 0);

  const nextTotalXp = provisionalXp + badgeBonusXp;
  const prevRank = resolveRankForXp(current.xp);
  const nextRank = resolveRankForXp(nextTotalXp);
  const leveledUp = nextRank.level > prevRank.level;
  const prevStage = resolveDragonStage(prevRank.level);
  const nextStage = resolveDragonStage(nextRank.level);
  const evolved = nextStage > prevStage;

  const nextUnlockedIds = [...current.unlockedBadgeIds];
  const nextUnlockedDates = { ...current.unlockedBadgeDates };
  const nextPinnedIds = [...current.pinnedBadgeIds];
  for (const b of newlyUnlocked) {
    nextUnlockedIds.push(b.id);
    nextUnlockedDates[b.id] = formattedDate;
    if (nextPinnedIds.length < 5) nextPinnedIds.push(b.id);
  }

  const nextStats: ExtendedUserStats = {
    ...current,
    level: nextRank.level,
    rankTitle: nextRank.title,
    xp: nextTotalXp,
    totalXp: nextTotalXp,
    nextLevelXp: nextRank.maxXp,
    currentStreak: metrics.streakDays,
    streak: metrics.streakDays,
    longestStreak: Math.max(metrics.streakDays, metrics.longestStreak),
    totalQuizzesCompleted: metrics.qcmSolved,
    quizzesCompleted: metrics.qcmSolved,
    flashcardsReviewed: metrics.flashcardsMastered,
    perfectQuizzes: metrics.perfectSeries,
    metrics,
    comboByScope,
    dailyBudget: {
      dateKey: todayKey,
      xpEarnedToday: budget.xpEarnedToday + xpAwarded,
      counts: { ...budget.counts, [payload.type]: usedCount + 1 },
    },
    unlockedBadgeIds: nextUnlockedIds,
    unlockedBadgeDates: nextUnlockedDates,
    pinnedBadgeIds: nextPinnedIds,
  };

  // Construction de la liste pure d'événements (aucun effet de bord)
  const totalAwarded = xpAwarded + badgeBonusXp;
  const xpInLevel = Math.max(0, nextTotalXp - nextRank.minXp);
  const xpSpan = Math.max(1, nextRank.maxXp - nextRank.minXp);
  const progressPct = Math.min(100, Math.round((xpInLevel / xpSpan) * 100));
  const streakIncreased =
    metrics.streakDays > current.metrics.streakDays && metrics.streakDays >= 2;

  const events: DomainFeedbackEvent[] = [];

  if (totalAwarded > 0) {
    events.push({
      type: "xp_orb",
      amount: totalAwarded,
      tone: evolved || leveledUp || totalAwarded >= 40 ? "gold" : "emerald",
      origin: payload.orbOrigin,
    });
  }

  let hasTier3 = Boolean(payload.deferVerdictToPage);

  if (!payload.deferVerdictToPage) {
    if (
      (payload.type === "examen_blanc_complete" && (payload.scorePercent || 0) >= 85) ||
      (payload.type === "qcm_session_complete" &&
        (payload.scorePercent || 0) >= 90 &&
        (payload.questionCount || 5) >= 5)
    ) {
      hasTier3 = true;
      events.push({
        type: "perfect_exam",
        title: reason,
        xpDelta: totalAwarded,
        scorePercent: payload.scorePercent,
        level: nextRank.level,
        rankTitle: nextRank.title,
        progressPct,
        streakDays: metrics.streakDays,
        stage: nextStage,
      });
    } else if (payload.type === "duel_complete" && payload.won) {
      hasTier3 = true;
      events.push({
        type: "duel_victory",
        title: "Victoire en Duel académique",
        xpDelta: totalAwarded,
        level: nextRank.level,
        rankTitle: nextRank.title,
        progressPct,
        streakDays: metrics.streakDays,
        stage: nextStage,
      });
    }
  }

  const progressionEvents = buildProgressionEvents({
    prevLevel: prevRank.level,
    nextLevel: nextRank.level,
    rankTitle: nextRank.title,
    totalAwarded,
    progressPct,
    streakDays: metrics.streakDays,
    unlockedBadges: newlyUnlocked,
  });
  if (progressionEvents.length > 0) {
    hasTier3 = true;
    events.push(...progressionEvents);
  }

  if (!hasTier3) {
    const isWrong =
      (payload.type === "qcm_answer" && payload.correct === false) ||
      (payload.type === "smart_flashcard_mastered" && payload.correct === false) ||
      (payload.type === "flashcard_review" && payload.rating === "again");

    if (payload.type === "daily_protocol_clear") {
      events.push({
        type: "milestone",
        kind: "dailyProtocolClear",
        title: reason,
        quip: "Tous tes objectifs cochés — garde exemplaire.",
        xpDelta: totalAwarded,
        level: nextRank.level,
        rankTitle: nextRank.title,
        progressPct,
        streakDays: metrics.streakDays,
        stage: nextStage,
      });
    } else if (
      (!isWrong && streakIncreased) ||
      payload.type === "examen_blanc_complete" ||
      payload.type === "qcm_session_complete" ||
      (payload.type === "flashcard_session_complete" && xpAwarded > 0) ||
      payload.type === "duel_complete" ||
      payload.type === "summary_created" ||
      payload.type === "course_added" ||
      payload.type === "study_block_completed" ||
      payload.type === "course_mastered"
    ) {
      const isStreakMilestone = !isWrong && streakIncreased;
      const isEncourage =
        (payload.type === "duel_complete" && !payload.won) ||
        (payload.type === "qcm_session_complete" && (payload.scorePercent || 0) < 50) ||
        (payload.type === "examen_blanc_complete" && (payload.scorePercent || 0) < 60);
      events.push({
        type: "milestone",
        kind: isStreakMilestone
          ? "streak"
          : payload.type === "study_block_completed"
          ? "studyBlock"
          : payload.type === "course_mastered"
          ? "courseMastered"
          : isEncourage
          ? "encourage"
          : "session",
        title: isStreakMilestone ? `Flamme — ${metrics.streakDays} jours de suite` : reason,
        quip: isEncourage
          ? "Chaque piège analysé aujourd'hui sécurise tes points au concours."
          : "La régularité bat toujours le bachotage.",
        xpDelta: totalAwarded,
        scorePercent: payload.scorePercent,
        level: nextRank.level,
        rankTitle: nextRank.title,
        progressPct,
        streakDays: metrics.streakDays,
        stage: nextStage,
        bypassExamSilence: payload.type === "examen_blanc_complete",
      });
    } else if (comboMilestone > 0 && scope) {
      events.push({
        type: "combo",
        scope,
        comboCount: comboMilestone,
        xpDelta: totalAwarded,
        stage: nextStage,
        level: nextRank.level,
        rankTitle: nextRank.title,
      });
    } else if (isWrong) {
      events.push({
        type: "verdict",
        scope: scope || "general",
        correct: false,
        title:
          payload.type === "flashcard_review" ? "À reprogrammer" : "Piège repéré",
        quip: "Piège noté : tu ne tomberas plus dedans au concours.",
        xpDelta: xpAwarded,
        comboCount: 0,
        stage: nextStage,
        level: nextRank.level,
        rankTitle: nextRank.title,
      });
    } else if (xpAwarded > 0) {
      events.push({
        type: "verdict",
        scope: scope || "general",
        correct: true,
        title: reason,
        quip: "Réflexe clinique ancré.",
        xpDelta: xpAwarded,
        comboCount: activeCombo || undefined,
        stage: nextStage,
        level: nextRank.level,
        rankTitle: nextRank.title,
      });
    }
  }

  return {
    xpAwarded: totalAwarded,
    capped,
    leveledUp,
    evolved,
    newlyUnlocked,
    nextStats,
    events,
    reason,
  };
}
