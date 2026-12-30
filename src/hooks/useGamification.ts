// src/hooks/useGamification.ts
// Façade mince rétrocompatible (~170 lignes) :
// - Zéro duplication métier (délègue à studyEngine.ts + catalog.ts)
// - Un SEUL chemin de feedback (dispatchGamificationFeedback — fin du doublon notify.xp)
// - Répare lastXpGain (désormais live) et grantDawJangXP(amount)

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  DAILY_ACTION_QUOTAS,
  DAILY_XP_CAP,
  DEFAULT_USER_STATS,
  LEGACY_GAMIFICATION_KEY,
  PRESTIGE_RANKS,
  USER_GAMIFICATION_KEY,
  buildAcademicBadges,
  buildHundredBadgesCatalog,
  normalizeUserStats,
  resolveRankForXp,
  type AcademicBadge,
  type AcademicRank,
  type BadgeCategory,
  type BadgeRarity,
  type DailyBudgetState,
  type RealStudyMetrics,
  type StudyActionPayload,
  type StudyActionType,
  type UserStatsState,
} from "@/gamification/domain/catalog";
import {
  buildReal28DayMatrix,
  compute28DayActivePercent,
  evaluateStudyAction,
  type ExtendedUserStats,
} from "@/gamification/domain/studyEngine";
import { dispatchGamificationFeedback } from "@/gamification/orchestrator/feedbackOrchestrator";

export {
  DAILY_ACTION_QUOTAS,
  DAILY_XP_CAP,
  DEFAULT_USER_STATS,
  PRESTIGE_RANKS,
  USER_GAMIFICATION_KEY,
  buildAcademicBadges,
  buildHundredBadgesCatalog,
  normalizeUserStats,
  resolveRankForXp,
  buildReal28DayMatrix,
  compute28DayActivePercent,
};

export type {
  AcademicBadge,
  AcademicRank,
  BadgeCategory,
  BadgeRarity,
  DailyBudgetState,
  RealStudyMetrics,
  StudyActionPayload,
  StudyActionType,
  UserStatsState,
};

export const DAWJANG_XP_REWARDS = {
  SUMMARY_SAVED: 25,
  SUMMARY_GENERATED: 25,
  COURSE_UPLOADED: 15,
  QCM_CREATED: 15,
  FLASHCARD_REVIEWED: 10,
  QCM_QUESTION_ANSWERED: 8,
  QCM_SESSION_COMPLETED: 60,
  EXAM_COMPLETED: 160,
  DUEL_VICTORY: 95,
  DUEL_ROUND_HIT: 10,
};

export interface XpGainEventDetail {
  amount: number;
  reason?: string;
  source?: string;
  timestamp?: number;
  leveledUp?: boolean;
  newStats: UserStatsState;
  cappedByBudget?: boolean;
}

const ACTION_COOLDOWN_MS: Partial<Record<StudyActionType, number>> = {
  flashcard_review: 300,
  smart_flashcard_mastered: 300,
  qcm_answer: 250,
  summary_created: 5000,
  course_added: 2000,
  daily_goal_completed: 250,
  daily_protocol_clear: 5000,
  study_block_scheduled: 1500,
  study_block_completed: 2500,
  weak_spot_targeted: 2500,
  course_mastered: 2000,
  summary_reviewed: 3000,
  community_help: 4000,
};

const lastActionTs = new Map<string, number>();

// Store externe unique partagé par useSyncExternalStore (1 seul set d'écouteurs window, 1 seul parse JSON)
type LastXpGainState = { reason: string; amount: number } | null;
const storeSubscribers = new Set<() => void>();
const SERVER_STATS_FALLBACK = normalizeUserStats(DEFAULT_USER_STATS) as ExtendedUserStats;
let cachedStatsSnapshot: ExtendedUserStats | null = null;
let cachedLastXpGain: LastXpGainState = null;
let lastXpClearTimer: ReturnType<typeof setTimeout> | null = null;
let windowListenersAttached = false;
let dispatchingInternalEvent = false;

function notifyStoreSubscribers(): void {
  storeSubscribers.forEach((fn) => fn());
}

function setTransientLastXpGain(next: LastXpGainState): void {
  cachedLastXpGain = next;
  if (lastXpClearTimer) {
    clearTimeout(lastXpClearTimer);
    lastXpClearTimer = null;
  }
  if (next) {
    lastXpClearTimer = setTimeout(() => {
      cachedLastXpGain = null;
      lastXpClearTimer = null;
      notifyStoreSubscribers();
    }, 4000);
  }
}

function handleExternalStatsSync(): void {
  if (dispatchingInternalEvent) return;
  cachedStatsSnapshot = getStoredUserStats();
  notifyStoreSubscribers();
}

function handleExternalXpEarned(e: Event): void {
  if (dispatchingInternalEvent) return;
  const detail = (e as CustomEvent<XpGainEventDetail>).detail;
  cachedStatsSnapshot =
    (detail?.newStats as ExtendedUserStats | undefined) || getStoredUserStats();
  if (detail?.amount > 0) {
    setTransientLastXpGain({
      reason: detail.reason || "Activité validée",
      amount: detail.amount,
    });
  }
  notifyStoreSubscribers();
}

function attachWindowListeners(): void {
  if (typeof window === "undefined" || windowListenersAttached) return;
  window.addEventListener("hippocampus-stats-updated", handleExternalStatsSync);
  window.addEventListener("dawjang-xp-earned", handleExternalXpEarned);
  window.addEventListener("storage", handleExternalStatsSync);
  windowListenersAttached = true;
}

function detachWindowListeners(): void {
  if (typeof window === "undefined" || !windowListenersAttached) return;
  window.removeEventListener("hippocampus-stats-updated", handleExternalStatsSync);
  window.removeEventListener("dawjang-xp-earned", handleExternalXpEarned);
  window.removeEventListener("storage", handleExternalStatsSync);
  windowListenersAttached = false;
  if (lastXpClearTimer) {
    clearTimeout(lastXpClearTimer);
    lastXpClearTimer = null;
  }
}

function subscribeGamificationStore(listener: () => void): () => void {
  if (!windowListenersAttached) {
    cachedStatsSnapshot = getStoredUserStats();
    attachWindowListeners();
  }
  storeSubscribers.add(listener);
  return () => {
    storeSubscribers.delete(listener);
    if (storeSubscribers.size === 0) {
      detachWindowListeners();
    }
  };
}

function getStatsSnapshot(): ExtendedUserStats {
  if (!cachedStatsSnapshot) {
    cachedStatsSnapshot = getStoredUserStats();
  }
  return cachedStatsSnapshot;
}

function getServerStatsSnapshot(): ExtendedUserStats {
  return SERVER_STATS_FALLBACK;
}

function getLastXpGainSnapshot(): LastXpGainState {
  return cachedLastXpGain;
}

function getServerLastXpGainSnapshot(): LastXpGainState {
  return null;
}

export const getStoredUserStats = (): ExtendedUserStats => {
  if (typeof window === "undefined") {
    return normalizeUserStats(DEFAULT_USER_STATS) as ExtendedUserStats;
  }
  try {
    const raw = localStorage.getItem(USER_GAMIFICATION_KEY);
    if (raw) return normalizeUserStats(JSON.parse(raw)) as ExtendedUserStats;

    const legacyRaw = localStorage.getItem(LEGACY_GAMIFICATION_KEY);
    if (legacyRaw) {
      const fresh = normalizeUserStats({
        credits: DEFAULT_USER_STATS.credits,
        isPremium: false,
        planTier: "STD",
        daysRemaining: 0,
      }) as ExtendedUserStats;
      localStorage.setItem(USER_GAMIFICATION_KEY, JSON.stringify(fresh));
      return fresh;
    }
  } catch {
    // Ignore stockage corrompu
  }
  return normalizeUserStats(DEFAULT_USER_STATS) as ExtendedUserStats;
};

function persistUserStats(next: ExtendedUserStats): void {
  cachedStatsSnapshot = next;
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(USER_GAMIFICATION_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota
  }
}

export function recordStudyAction(
  payload: StudyActionPayload,
  options?: { xpOverride?: number }
): {
  xpAwarded: number;
  capped: boolean;
  leveledUp: boolean;
  newlyUnlocked: AcademicBadge[];
  stats: ExtendedUserStats;
} {
  const current = getStoredUserStats();
  if (typeof window === "undefined") {
    return {
      xpAwarded: 0,
      capped: false,
      leveledUp: false,
      newlyUnlocked: [],
      stats: current,
    };
  }

  const now = Date.now();
  const cooldown = ACTION_COOLDOWN_MS[payload.type] || 0;
  if (cooldown > 0 && now - (lastActionTs.get(payload.type) || 0) < cooldown) {
    return {
      xpAwarded: 0,
      capped: true,
      leveledUp: false,
      newlyUnlocked: [],
      stats: current,
    };
  }
  lastActionTs.set(payload.type, now);

  const outcome = evaluateStudyAction(current, payload, {
    nowMs: now,
    xpOverride: options?.xpOverride,
  });

  persistUserStats(outcome.nextStats);
  if (outcome.xpAwarded > 0) {
    setTransientLastXpGain({
      reason: outcome.reason || "Activité validée",
      amount: outcome.xpAwarded,
    });
  }
  notifyStoreSubscribers();

  const detail: XpGainEventDetail = {
    amount: outcome.xpAwarded,
    reason: outcome.reason,
    source: payload.type,
    timestamp: now,
    leveledUp: outcome.leveledUp,
    newStats: outcome.nextStats,
    cappedByBudget: outcome.capped,
  };
  dispatchingInternalEvent = true;
  try {
    window.dispatchEvent(new CustomEvent("dawjang-xp-earned", { detail }));
    window.dispatchEvent(new CustomEvent("hippocampus-stats-updated"));
  } finally {
    dispatchingInternalEvent = false;
  }

  // Un SEUL orchestrateur (fin définitive du doublon notify.xp + DragonAnnouncerStage)
  dispatchGamificationFeedback(outcome.events);

  return {
    xpAwarded: outcome.xpAwarded,
    capped: outcome.capped,
    leveledUp: outcome.leveledUp,
    newlyUnlocked: outcome.newlyUnlocked,
    stats: outcome.nextStats,
  };
}

export function togglePinnedBadge(
  badgeId: string
): { ok: boolean; pinnedIds: string[]; reason?: string } {
  const current = getStoredUserStats();
  const isPinned = current.pinnedBadgeIds.includes(badgeId);
  if (!isPinned && current.pinnedBadgeIds.length >= 5) {
    return {
      ok: false,
      pinnedIds: current.pinnedBadgeIds,
      reason:
        "Vous pouvez épingler jusqu'à 5 distinctions sur votre carte académique.",
    };
  }
  const nextPinned = isPinned
    ? current.pinnedBadgeIds.filter((id) => id !== badgeId)
    : [...current.pinnedBadgeIds, badgeId];

  persistUserStats(
    normalizeUserStats({
      ...current,
      pinnedBadgeIds: nextPinned,
    }) as ExtendedUserStats
  );
  notifyStoreSubscribers();
  if (typeof window !== "undefined") {
    dispatchingInternalEvent = true;
    try {
      window.dispatchEvent(new CustomEvent("hippocampus-stats-updated"));
    } finally {
      dispatchingInternalEvent = false;
    }
  }
  return { ok: true, pinnedIds: nextPinned };
}

/** Rétrocompatibilité réparée : honore maintenant `amount` dans la limite du plafond journalier. */
export const grantDawJangXP = (
  amount: number,
  reason = "Action académique",
  source = "general"
) => {
  if (!amount || amount <= 0) return;
  const mapSource: Record<string, StudyActionType> = {
    summary: "summary_created",
    course: "course_added",
    qcm: "qcm_answer",
    flashcard: "flashcard_review",
    exam: "examen_blanc_complete",
    duel: "duel_complete",
  };
  recordStudyAction(
    {
      type: mapSource[source] || "general_bonus",
      label: reason,
      correct: true,
    },
    { xpOverride: amount }
  );
};

export const useGamification = () => {
  const stats = useSyncExternalStore(
    subscribeGamificationStore,
    getStatsSnapshot,
    getServerStatsSnapshot
  );
  const lastXpGain = useSyncExternalStore(
    subscribeGamificationStore,
    getLastXpGainSnapshot,
    getServerLastXpGainSnapshot
  );

  const refetch = useCallback(() => {
    cachedStatsSnapshot = getStoredUserStats();
    notifyStoreSubscribers();
  }, []);

  const currentRank = useMemo(() => resolveRankForXp(stats.xp), [stats.xp]);
  const xpInCurrentLevel = Math.max(0, stats.xp - currentRank.minXp);
  const xpRequiredForNextLevel = Math.max(
    1,
    currentRank.maxXp - currentRank.minXp
  );
  const levelProgressPercent = Math.min(
    100,
    Math.round((xpInCurrentLevel / xpRequiredForNextLevel) * 100)
  );

  const badges = useMemo(
    () =>
      buildAcademicBadges(
        stats.metrics,
        stats.xp,
        stats.unlockedBadgeDates,
        stats.pinnedBadgeIds
      ),
    [stats]
  );

  const unlockedBadges = useMemo(
    () => badges.filter((b) => b.unlocked),
    [badges]
  );
  const nextClosestBadges = useMemo(
    () =>
      badges
        .filter((b) => !b.unlocked)
        .sort((a, b) => b.progress - a.progress)
        .slice(0, 6),
    [badges]
  );

  const activityMatrix28d = useMemo(
    () => buildReal28DayMatrix(stats.metrics.dailyActivityLog),
    [stats.metrics.dailyActivityLog]
  );
  const activePercent28d = useMemo(
    () => compute28DayActivePercent(stats.metrics.dailyActivityLog),
    [stats.metrics.dailyActivityLog]
  );

  const addXp = useCallback((amount: number) => {
    grantDawJangXP(amount);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return Promise.resolve([] as any[]);
  }, []);

  const recordQuizCompletion = useCallback(async (score?: number, total?: number) => {
    const t = Math.max(1, Number(total) || 10);
    const s = Math.max(0, Math.min(t, Number(score) || 0));
    recordStudyAction({
      type: "qcm_session_complete",
      scorePercent: Math.round((s / t) * 100),
      questionCount: t,
      notifyMilestone: true,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return [] as any[];
  }, []);

  return {
    level: currentRank.level,
    rankTitle: currentRank.title,
    totalXp: stats.xp,
    xpInCurrentLevel,
    xpRequiredForNextLevel,
    xpRemainingToLevelUp: Math.max(0, currentRank.maxXp - stats.xp),
    levelProgressPercent,
    streakDays: stats.streak,
    badges,
    unlockedBadges,
    nextClosestBadges,
    totalBadgesCount: badges.length,
    dailyBudget: stats.dailyBudget,
    dailyCap: DAILY_XP_CAP,
    activityMatrix28d,
    activePercent28d,
    recordAction: recordStudyAction,
    addXp,
    addXP: addXp,
    recordQuizCompletion,
    stats,
    progress: levelProgressPercent,
    lastXpGain,
    data: stats,
    loading: false,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    events: [] as any[],
    clearEvents: () => {},
    refetch,
  };
};

export default useGamification;
