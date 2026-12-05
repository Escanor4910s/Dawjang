// src/hooks/useGamification.ts
import { useState, useEffect, useMemo, useCallback } from "react";
import { notify } from "@/lib/notificationHub";
import { getSavedStudentProfile } from "@/lib/studentProfile";

export type BadgeRarity = "bronze" | "argent" | "or" | "platine" | "obsidienne";

export type BadgeCategory =
  | "cadence"
  | "qcm"
  | "precision"
  | "synthese"
  | "memorisation"
  | "infini"
  | "duels"
  | "polyvalence"
  | "vitesse"
  | "pantheon";

export type StudyActionType =
  | "flashcard_review"
  | "flashcard_session_complete"
  | "smart_flashcard_mastered"
  | "qcm_answer"
  | "qcm_session_complete"
  | "examen_blanc_complete"
  | "duel_complete"
  | "summary_created"
  | "course_added";

export interface StudyActionPayload {
  type: StudyActionType;
  label?: string;
  correct?: boolean;
  rating?: "again" | "hard" | "good" | "easy";
  scorePercent?: number;
  questionCount?: number;
  cardsCount?: number;
  won?: boolean;
  responseTimeSec?: number;
  subjectKey?: string;
  isInfiniteMode?: boolean;
  /** Force l'affichage d'une carte DawJang en bas à droite (ex: fin de session) */
  notifyMilestone?: boolean;
}

export interface AcademicBadge {
  id: string;
  number: number;
  name: string;
  category: BadgeCategory;
  categoryLabel: string;
  tier: number;
  rarity: BadgeRarity;
  description: string;
  requirementText: string;
  xpBonus: number;
  unlocked: boolean;
  progress: number;
  currentValue: number;
  targetValue: number;
  unlockedAt?: string;
  pinnedOnCard?: boolean;
}

export interface AcademicRank {
  level: number;
  title: string;
  minXp: number;
  maxXp: number;
}

/**
 * Progression calibrée sur un budget réel de 650 XP/jour max :
 * - LV. 1 -> LV. 2 : ~1 session complète + 20 flashcards (250 XP)
 * - Montée régulière et valorisante sur tout le semestre, sans inflation artificielle.
 */
export const PRESTIGE_RANKS: AcademicRank[] = [
  { level: 1, title: "Auditeur Libre", minXp: 0, maxXp: 250 },
  { level: 2, title: "Étudiant Assidu", minXp: 250, maxXp: 650 },
  { level: 3, title: "Sémiologiste Junior", minXp: 650, maxXp: 1200 },
  { level: 4, title: "Analyste Clinique", minXp: 1200, maxXp: 1950 },
  { level: 5, title: "Praticien Méthodique", minXp: 1950, maxXp: 2900 },
  { level: 6, title: "Externe Confirmé", minXp: 2900, maxXp: 4100 },
  { level: 7, title: "Externe des Hôpitaux", minXp: 4100, maxXp: 5600 },
  { level: 8, title: "Major de Conférence", minXp: 5600, maxXp: 7500 },
  { level: 9, title: "Interne Admissible", minXp: 7500, maxXp: 9800 },
  { level: 10, title: "Interne Titulaire", minXp: 9800, maxXp: 12600 },
  { level: 11, title: "Interne Médaille d'Argent", minXp: 12600, maxXp: 16000 },
  { level: 12, title: "Interne Médaille d'Or", minXp: 16000, maxXp: 20200 },
  { level: 13, title: "Chef de Clinique Adjoint", minXp: 20200, maxXp: 25200 },
  { level: 14, title: "Chef de Clinique des Universités", minXp: 25200, maxXp: 31200 },
  { level: 15, title: "Praticien Hospitalier", minXp: 31200, maxXp: 38500 },
  { level: 16, title: "Maître de Conférences", minXp: 38500, maxXp: 47200 },
  { level: 17, title: "Agrégé de Faculté", minXp: 47200, maxXp: 57500 },
  { level: 18, title: "Professeur Titulaire", minXp: 57500, maxXp: 70000 },
  { level: 19, title: "Chef de Pôle Académique", minXp: 70000, maxXp: 85000 },
  { level: 20, title: "Doyen du Collège", minXp: 85000, maxXp: 105000 },
];

export const DAILY_XP_CAP = 650;

export const DAILY_ACTION_QUOTAS: Record<StudyActionType, { maxPerDay: number; label: string; rewardSummary: string }> = {
  flashcard_review: { maxPerDay: 60, label: "Flashcards révisées", rewardSummary: "+6 à +12 XP / carte" },
  smart_flashcard_mastered: { maxPerDay: 60, label: "Smart Flashcards maîtrisées", rewardSummary: "+10 à +14 XP / carte" },
  flashcard_session_complete: { maxPerDay: 3, label: "Sessions Flashcards complètes", rewardSummary: "+35 XP / session" },
  qcm_answer: { maxPerDay: 80, label: "Questions QCM & Infini", rewardSummary: "+8 XP juste · +2 XP relue" },
  qcm_session_complete: { maxPerDay: 4, label: "Sessions QCM conclues", rewardSummary: "+40 à +90 XP selon précision" },
  examen_blanc_complete: { maxPerDay: 2, label: "Examens Blancs complets", rewardSummary: "+120 à +220 XP selon score" },
  duel_complete: { maxPerDay: 5, label: "Duels en arène", rewardSummary: "+35 XP · +95 XP victoire" },
  summary_created: { maxPerDay: 2, label: "Nouvelles synthèses IA", rewardSummary: "+25 XP (création seule)" },
  course_added: { maxPerDay: 3, label: "Nouveaux cours indexés", rewardSummary: "+15 XP (ajout seul)" },
};

export interface DailyBudgetState {
  dateKey: string;
  xpEarnedToday: number;
  counts: Partial<Record<StudyActionType, number>>;
}

export interface RealStudyMetrics {
  streakDays: number;
  longestStreak: number;
  lastStudyDate: string | null;
  qcmSolved: number;
  qcmCorrect: number;
  perfectSeries: number;
  examensBlancsCompleted: number;
  summariesCreated: number;
  coursesAdded: number;
  flashcardsMastered: number;
  infiniteStreak: number;
  currentInfiniteStreak: number;
  duelsWon: number;
  duelsPlayed: number;
  subjectsExplored: string[];
  fastAnswers: number;
}

export interface UserStatsState {
  level: number;
  xp: number;
  nextLevelXp: number;
  totalXp: number;
  currentStreak: number;
  streak: number;
  longestStreak: number;
  totalQuizzesCompleted: number;
  quizzesCompleted: number;
  flashcardsReviewed: number;
  perfectQuizzes: number;
  credits: number;
  isPremium?: boolean;
  planTier?: string;
  daysRemaining: number;
  rankTitle?: string;
  metrics: RealStudyMetrics;
  dailyBudget: DailyBudgetState;
  unlockedBadgeIds: string[];
  unlockedBadgeDates: Record<string, string>;
  pinnedBadgeIds: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export const USER_GAMIFICATION_KEY = "dawjang_gamification_v3_merit";
const LEGACY_GAMIFICATION_KEY = "hippocampus_gamification_v2";

function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function resolveRankForXp(xp: number): AcademicRank {
  const safeXp = Math.max(0, Math.floor(xp || 0));
  for (let i = PRESTIGE_RANKS.length - 1; i >= 0; i--) {
    if (safeXp >= PRESTIGE_RANKS[i].minXp) return PRESTIGE_RANKS[i];
  }
  return PRESTIGE_RANKS[0];
}

const DEFAULT_METRICS: RealStudyMetrics = {
  streakDays: 0,
  longestStreak: 0,
  lastStudyDate: null,
  qcmSolved: 0,
  qcmCorrect: 0,
  perfectSeries: 0,
  examensBlancsCompleted: 0,
  summariesCreated: 0,
  coursesAdded: 0,
  flashcardsMastered: 0,
  infiniteStreak: 0,
  currentInfiniteStreak: 0,
  duelsWon: 0,
  duelsPlayed: 0,
  subjectsExplored: [],
  fastAnswers: 0,
};

const createFreshDailyBudget = (): DailyBudgetState => ({
  dateKey: getTodayKey(),
  xpEarnedToday: 0,
  counts: {},
});

export const DEFAULT_USER_STATS: UserStatsState = {
  level: 1,
  xp: 0,
  nextLevelXp: PRESTIGE_RANKS[0].maxXp,
  totalXp: 0,
  currentStreak: 0,
  streak: 0,
  longestStreak: 0,
  totalQuizzesCompleted: 0,
  quizzesCompleted: 0,
  flashcardsReviewed: 0,
  perfectQuizzes: 0,
  credits: 0,
  isPremium: false,
  planTier: "STD",
  daysRemaining: 0,
  rankTitle: PRESTIGE_RANKS[0].title,
  metrics: { ...DEFAULT_METRICS },
  dailyBudget: createFreshDailyBudget(),
  unlockedBadgeIds: [],
  unlockedBadgeDates: {},
  pinnedBadgeIds: [],
};

/**
 * Catalogue exigeant et cohérent de 30 distinctions (6 piliers × 5 paliers)
 * 100 % calculé depuis les vrais compteurs d'effort de l'étudiant.
 */
interface PillarBlueprint {
  category: BadgeCategory;
  categoryLabel: string;
  tiers: Array<{
    name: string;
    target: number;
    rarity: BadgeRarity;
    xpBonus: number;
    desc: string;
  }>;
  unitLabel: string;
  getValue: (m: RealStudyMetrics, totalXp: number) => number;
}

const BADGE_PILLARS: PillarBlueprint[] = [
  {
    category: "memorisation",
    categoryLabel: "Mémoire & Flashcards",
    unitLabel: "cartes maîtrisées",
    getValue: (m) => m.flashcardsMastered,
    tiers: [
      { name: "Première Empreinte", target: 15, rarity: "bronze", xpBonus: 30, desc: "Initier l'ancrage actif sur 15 flashcards." },
      { name: "Synapse Stable", target: 75, rarity: "argent", xpBonus: 60, desc: "Consolider 75 cartes en rappel actif." },
      { name: "Discipline FSRS", target: 250, rarity: "or", xpBonus: 120, desc: "Maintenir une mémoire durable sur 250 notions." },
      { name: "Cortex Structuré", target: 750, rarity: "platine", xpBonus: 220, desc: "Maîtriser 750 cartes sur plusieurs modules." },
      { name: "Mémoire Eidétique", target: 2000, rarity: "obsidienne", xpBonus: 400, desc: "Atteindre 2 000 rappels actifs validés." },
    ],
  },
  {
    category: "qcm",
    categoryLabel: "QCM & Examens Blancs",
    unitLabel: "bonnes réponses QCM",
    getValue: (m) => m.qcmCorrect,
    tiers: [
      { name: "Lecture Sémiologique", target: 20, rarity: "bronze", xpBonus: 35, desc: "Valider 20 bonnes réponses en QCM." },
      { name: "Praticien des Annales", target: 100, rarity: "argent", xpBonus: 75, desc: "Franchir le cap des 100 QCM justes." },
      { name: "Analyste Différentiel", target: 350, rarity: "or", xpBonus: 140, desc: "Accumuler 350 réponses justes vérifiées." },
      { name: "Stratège des Concours", target: 1000, rarity: "platine", xpBonus: 260, desc: "Résoudre 1 000 QCM avec exactitude." },
      { name: "Souverain Docimologique", target: 2500, rarity: "obsidienne", xpBonus: 450, desc: "Maîtriser 2 500 questions de niveau faculté." },
    ],
  },
  {
    category: "precision",
    categoryLabel: "Précision & Examens Blancs",
    unitLabel: "sessions ≥ 85 % ou Examens blancs",
    getValue: (m) => m.perfectSeries + m.examensBlancsCompleted,
    tiers: [
      { name: "Main Ferme", target: 1, rarity: "bronze", xpBonus: 40, desc: "Conclure un 1er Examen Blanc ou une session ≥ 85 %." },
      { name: "Diagnostic Pur", target: 5, rarity: "argent", xpBonus: 85, desc: "Répéter l'excellence sur 5 épreuves." },
      { name: "Rigueur de Garde", target: 15, rarity: "or", xpBonus: 160, desc: "Maintenir la précision sur 15 épreuves complètes." },
      { name: "Scalpel d'Or", target: 35, rarity: "platine", xpBonus: 280, desc: "Dominer 35 examens blancs ou séries majeures." },
      { name: "Précision Major", target: 75, rarity: "obsidienne", xpBonus: 500, desc: "75 épreuves conclues au niveau concours." },
    ],
  },
  {
    category: "cadence",
    categoryLabel: "Assiduité & Régularité",
    unitLabel: "jours consécutifs d'étude",
    getValue: (m) => Math.max(m.streakDays, m.longestStreak),
    tiers: [
      { name: "Première Garde", target: 3, rarity: "bronze", xpBonus: 30, desc: "Étudier 3 jours de suite sans rupture." },
      { name: "Semaine Intégrale", target: 7, rarity: "argent", xpBonus: 70, desc: "Tenir le rythme sur 7 jours consécutifs." },
      { name: "Quinzaine d'Acier", target: 14, rarity: "or", xpBonus: 130, desc: "Conserver une cadence active pendant 14 jours." },
      { name: "Mois Académique", target: 30, rarity: "platine", xpBonus: 250, desc: "30 jours d'étude continue." },
      { name: "Constance de Semestre", target: 90, rarity: "obsidienne", xpBonus: 500, desc: "90 jours d'assiduité exemplaire." },
    ],
  },
  {
    category: "duels",
    categoryLabel: "Arène & Mode Infini",
    unitLabel: "duels gagnés + séries Infini",
    getValue: (m) => m.duelsWon + Math.floor(m.infiniteStreak / 10),
    tiers: [
      { name: "Premier Gant", target: 1, rarity: "bronze", xpBonus: 35, desc: "Gagner 1 duel ou réussir une série de 10 en Mode Infini." },
      { name: "Duelliste d'Amphi", target: 5, rarity: "argent", xpBonus: 75, desc: "Cumuler 5 exploits en Duel ou Mode Infini." },
      { name: "Tacticien Rapide", target: 15, rarity: "or", xpBonus: 140, desc: "15 victoires ou séries de 10 sans faute." },
      { name: "Champion de Conférence", target: 35, rarity: "platine", xpBonus: 260, desc: "Dominer l'Arène sur 35 confrontations." },
      { name: "Maître de l'Arène", target: 75, rarity: "obsidienne", xpBonus: 450, desc: "Statut d'élite sur 75 victoires et séries." },
    ],
  },
  {
    category: "synthese",
    categoryLabel: "Synthèses & Corpus",
    unitLabel: "fiches de synthèse créées",
    getValue: (m) => m.summariesCreated,
    tiers: [
      { name: "Première Fiche", target: 1, rarity: "bronze", xpBonus: 25, desc: "Produire votre première fiche de synthèse structurée." },
      { name: "Greffier des Objectifs", target: 5, rarity: "argent", xpBonus: 55, desc: "Assembler 5 synthèses de cours." },
      { name: "Architecte de Polycopiés", target: 15, rarity: "or", xpBonus: 110, desc: "Constituer un corpus de 15 synthèses." },
      { name: "Conservateur Clinique", target: 35, rarity: "platine", xpBonus: 200, desc: "Bâtir 35 fiches de référence." },
      { name: "Encyclopédiste DawJang", target: 75, rarity: "obsidienne", xpBonus: 360, desc: "Édifier une bibliothèque de 75 synthèses." },
    ],
  },
];

const ROMAN = ["I", "II", "III", "IV", "V"];

export function buildAcademicBadges(
  metrics: RealStudyMetrics,
  totalXp: number,
  unlockedDates: Record<string, string> = {},
  pinnedIds: string[] = []
): AcademicBadge[] {
  const badges: AcademicBadge[] = [];
  let num = 1;

  for (const pillar of BADGE_PILLARS) {
    const current = pillar.getValue(metrics, totalXp);
    pillar.tiers.forEach((t, idx) => {
      const id = `${pillar.category}-tier-${idx + 1}`;
      const unlocked = current >= t.target;
      const progress = Math.min(100, Math.round((current / Math.max(1, t.target)) * 100));
      badges.push({
        id,
        number: num++,
        name: `${t.name} ${ROMAN[idx]}`,
        category: pillar.category,
        categoryLabel: pillar.categoryLabel,
        tier: idx + 1,
        rarity: t.rarity,
        description: t.desc,
        requirementText: `${Math.min(current, t.target).toLocaleString("fr-FR")} / ${t.target.toLocaleString("fr-FR")} ${pillar.unitLabel}`,
        xpBonus: t.xpBonus,
        unlocked,
        progress,
        currentValue: current,
        targetValue: t.target,
        unlockedAt: unlocked ? unlockedDates[id] || "Débloqué" : undefined,
        pinnedOnCard: pinnedIds.includes(id),
      });
    });
  }
  return badges;
}

// Rétrocompatibilité si un ancien écran appelle buildHundredBadgesCatalog
export function buildHundredBadgesCatalog(legacyMetrics?: Partial<RealStudyMetrics> & { totalXp?: number }): AcademicBadge[] {
  const m: RealStudyMetrics = {
    ...DEFAULT_METRICS,
    ...(legacyMetrics || {}),
    subjectsExplored: Array.isArray(legacyMetrics?.subjectsExplored) ? legacyMetrics!.subjectsExplored : [],
  };
  return buildAcademicBadges(m, legacyMetrics?.totalXp ?? 0);
}

const toFiniteNumber = (value: unknown, fallback: number): number => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
};

export const normalizeUserStats = (raw?: Partial<UserStatsState> | null): UserStatsState => {
  const src = raw && typeof raw === "object" ? raw : {};
  const xp = Math.max(0, toFiniteNumber(src.xp ?? src.totalXp, 0));
  const rank = resolveRankForXp(xp);
  const todayKey = getTodayKey();

  const rawMetrics = (src.metrics && typeof src.metrics === "object" ? src.metrics : {}) as Partial<RealStudyMetrics>;
  const metrics: RealStudyMetrics = {
    ...DEFAULT_METRICS,
    ...rawMetrics,
    subjectsExplored: Array.isArray(rawMetrics.subjectsExplored) ? rawMetrics.subjectsExplored : [],
  };

  // Réinitialise le budget journalier si la date a changé
  const rawBudget = src.dailyBudget as DailyBudgetState | undefined;
  const dailyBudget: DailyBudgetState =
    rawBudget && rawBudget.dateKey === todayKey
      ? {
          dateKey: todayKey,
          xpEarnedToday: Math.max(0, toFiniteNumber(rawBudget.xpEarnedToday, 0)),
          counts: rawBudget.counts && typeof rawBudget.counts === "object" ? rawBudget.counts : {},
        }
      : createFreshDailyBudget();

  // Met à jour la série courante si l'utilisateur n'a pas étudié depuis avant-hier
  if (metrics.lastStudyDate && metrics.lastStudyDate !== todayKey && metrics.lastStudyDate !== getYesterdayKey()) {
    metrics.streakDays = 0;
  }

  return {
    ...DEFAULT_USER_STATS,
    ...src,
    level: rank.level,
    rankTitle: rank.title,
    xp,
    totalXp: xp,
    nextLevelXp: rank.maxXp,
    currentStreak: metrics.streakDays,
    streak: metrics.streakDays,
    longestStreak: Math.max(metrics.streakDays, metrics.longestStreak),
    totalQuizzesCompleted: metrics.qcmSolved,
    quizzesCompleted: metrics.qcmSolved,
    flashcardsReviewed: metrics.flashcardsMastered,
    perfectQuizzes: metrics.perfectSeries,
    credits: Math.max(0, toFiniteNumber(src.credits, DEFAULT_USER_STATS.credits)),
    daysRemaining: Math.max(0, toFiniteNumber(src.daysRemaining, DEFAULT_USER_STATS.daysRemaining)),
    metrics,
    dailyBudget,
    unlockedBadgeIds: Array.isArray(src.unlockedBadgeIds) ? src.unlockedBadgeIds : [],
    unlockedBadgeDates:
      src.unlockedBadgeDates && typeof src.unlockedBadgeDates === "object" ? src.unlockedBadgeDates : {},
    pinnedBadgeIds: Array.isArray(src.pinnedBadgeIds) ? src.pinnedBadgeIds.slice(0, 5) : [],
  };
};

export const getStoredUserStats = (): UserStatsState => {
  if (typeof window === "undefined") return normalizeUserStats(DEFAULT_USER_STATS);
  try {
    const raw = localStorage.getItem(USER_GAMIFICATION_KEY);
    if (raw) return normalizeUserStats(JSON.parse(raw));

    // Migration douce depuis l'ancienne clé : repart strictement en plan gratuit jusqu'à synchronisation Supabase
    const legacyRaw = localStorage.getItem(LEGACY_GAMIFICATION_KEY);
    if (legacyRaw) {
      const fresh = normalizeUserStats({
        credits: DEFAULT_USER_STATS.credits,
        isPremium: false,
        planTier: "STD",
        daysRemaining: 0,
      });
      localStorage.setItem(USER_GAMIFICATION_KEY, JSON.stringify(fresh));
      return fresh;
    }
  } catch {
    // Ignore stockage corrompu
  }
  return normalizeUserStats(DEFAULT_USER_STATS);
};

function persistUserStats(next: UserStatsState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(USER_GAMIFICATION_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota
  }
}

export interface XpGainEventDetail {
  amount: number;
  reason?: string;
  source?: string;
  timestamp?: number;
  leveledUp?: boolean;
  newStats: UserStatsState;
  cappedByBudget?: boolean;
}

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

// Anti-spam temporel par type d'action (ms)
const lastActionTimestamps = new Map<string, number>();
const ACTION_COOLDOWN_MS: Partial<Record<StudyActionType, number>> = {
  flashcard_review: 1500,
  smart_flashcard_mastered: 1500,
  qcm_answer: 1200,
  summary_created: 5000,
  course_added: 2000,
};

function touchStudyStreak(metrics: RealStudyMetrics): RealStudyMetrics {
  const today = getTodayKey();
  if (metrics.lastStudyDate === today) return metrics;
  const continued = metrics.lastStudyDate === getYesterdayKey();
  const nextStreak = continued ? metrics.streakDays + 1 : 1;
  return {
    ...metrics,
    streakDays: nextStreak,
    longestStreak: Math.max(metrics.longestStreak, nextStreak),
    lastStudyDate: today,
  };
}

/**
 * Point d'entrée UNIQUE et vérifié pour attribuer de l'XP et faire progresser les distinctions.
 * Applique : anti-spam, quotas par activité, plafond journalier (650 XP/j) et notifications unifiées DawJang.
 */
export function recordStudyAction(payload: StudyActionPayload): {
  xpAwarded: number;
  capped: boolean;
  leveledUp: boolean;
  newlyUnlocked: AcademicBadge[];
  stats: UserStatsState;
} {
  const current = getStoredUserStats();
  if (typeof window === "undefined") {
    return { xpAwarded: 0, capped: false, leveledUp: false, newlyUnlocked: [], stats: current };
  }

  // 1. Anti-spam cooldown
  const now = Date.now();
  const cooldown = ACTION_COOLDOWN_MS[payload.type] || 0;
  const lastTs = lastActionTimestamps.get(payload.type) || 0;
  if (cooldown > 0 && now - lastTs < cooldown) {
    return { xpAwarded: 0, capped: true, leveledUp: false, newlyUnlocked: [], stats: current };
  }
  lastActionTimestamps.set(payload.type, now);

  // 2. Mise à jour des vrais compteurs d'effort (toujours comptés même si le quota XP du jour est atteint)
  let metrics: RealStudyMetrics = touchStudyStreak({ ...current.metrics });
  let baseXp = 0;
  let reason = payload.label || "Activité validée";
  let shouldNotify = Boolean(payload.notifyMilestone);

  switch (payload.type) {
    case "flashcard_review": {
      const r = payload.rating || "good";
      if (r === "again") baseXp = 4;
      else if (r === "hard") baseXp = 7;
      else if (r === "easy") baseXp = 12;
      else baseXp = 10;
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
      shouldNotify = baseXp > 0;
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
          metrics.infiniteStreak = Math.max(metrics.infiniteStreak, metrics.currentInfiniteStreak);
          if (metrics.currentInfiniteStreak % 10 === 0) {
            baseXp += 15;
            shouldNotify = true;
            reason = `Série Mode Infini : ${metrics.currentInfiniteStreak} justes d'affilée`;
          }
        }
      } else {
        baseXp = 2; // Effort de révision d'une erreur uniquement
        if (payload.isInfiniteMode) metrics.currentInfiniteStreak = 0;
      }
      break;
    }
    case "qcm_session_complete": {
      const pct = Math.max(0, Math.min(100, Math.round(payload.scorePercent || 0)));
      const qCount = Math.max(1, payload.questionCount || 5);
      if (qCount >= 5) {
        baseXp = 40 + (pct >= 90 ? 50 : pct >= 75 ? 25 : 0);
        if (pct >= 85) metrics.perfectSeries += 1;
      } else {
        baseXp = 15;
      }
      reason = `Session QCM terminée (${pct} %)`;
      shouldNotify = true;
      break;
    }
    case "examen_blanc_complete": {
      const pct = Math.max(0, Math.min(100, Math.round(payload.scorePercent || 0)));
      const qCount = Math.max(1, payload.questionCount || 10);
      metrics.examensBlancsCompleted += 1;
      if (pct >= 85) metrics.perfectSeries += 1;
      baseXp = qCount >= 10 ? 120 + (pct >= 80 ? 100 : pct >= 60 ? 50 : 0) : 60;
      reason = `Examen Blanc remis (${pct} %)`;
      shouldNotify = true;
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
      shouldNotify = true;
      break;
    }
    case "summary_created": {
      metrics.summariesCreated += 1;
      baseXp = 25;
      reason = "Nouvelle synthèse structurée";
      break;
    }
    case "course_added": {
      metrics.coursesAdded += 1;
      baseXp = 15;
      reason = "Nouveau cours indexé";
      break;
    }
  }

  if (payload.subjectKey) {
    const cleanSubj = payload.subjectKey.trim().toLowerCase();
    if (cleanSubj && !metrics.subjectsExplored.includes(cleanSubj)) {
      metrics.subjectsExplored = [...metrics.subjectsExplored, cleanSubj];
    }
  }

  // 3. Application stricte des quotas par activité et du plafond journalier (650 XP/j)
  const quotaConfig = DAILY_ACTION_QUOTAS[payload.type];
  const usedCount = current.dailyBudget.counts[payload.type] || 0;
  const remainingGlobalXp = Math.max(0, DAILY_XP_CAP - current.dailyBudget.xpEarnedToday);

  let xpAwarded = 0;
  let capped = false;
  if (usedCount < quotaConfig.maxPerDay && remainingGlobalXp > 0) {
    xpAwarded = Math.min(baseXp, remainingGlobalXp);
  } else if (baseXp > 0) {
    capped = true;
  }

  const nextCounts = {
    ...current.dailyBudget.counts,
    [payload.type]: usedCount + 1,
  };

  // 4. Évaluation des distinctions nouvellement débloquées (avec bonus XP)
  const provisionalXp = current.xp + xpAwarded;
  const evaluatedBadges = buildAcademicBadges(
    metrics,
    provisionalXp,
    current.unlockedBadgeDates,
    current.pinnedBadgeIds
  );

  const prevUnlockedSet = new Set(current.unlockedBadgeIds);
  const newlyUnlocked = evaluatedBadges.filter((b) => b.unlocked && !prevUnlockedSet.has(b.id));
  const badgeBonusXp = newlyUnlocked.reduce((sum, b) => sum + b.xpBonus, 0);

  const nextTotalXp = provisionalXp + badgeBonusXp;
  const prevRank = resolveRankForXp(current.xp);
  const nextRank = resolveRankForXp(nextTotalXp);
  const leveledUp = nextRank.level > prevRank.level;

  const todayFormatted = new Date().toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const nextUnlockedDates = { ...current.unlockedBadgeDates };
  const nextUnlockedIds = [...current.unlockedBadgeIds];
  const nextPinnedIds = [...current.pinnedBadgeIds];

  for (const b of newlyUnlocked) {
    nextUnlockedIds.push(b.id);
    nextUnlockedDates[b.id] = todayFormatted;
    if (nextPinnedIds.length < 5) nextPinnedIds.push(b.id);
  }

  const nextStats = normalizeUserStats({
    ...current,
    xp: nextTotalXp,
    totalXp: nextTotalXp,
    metrics,
    dailyBudget: {
      dateKey: current.dailyBudget.dateKey,
      xpEarnedToday: current.dailyBudget.xpEarnedToday + xpAwarded,
      counts: nextCounts,
    },
    unlockedBadgeIds: nextUnlockedIds,
    unlockedBadgeDates: nextUnlockedDates,
    pinnedBadgeIds: nextPinnedIds,
  });

  persistUserStats(nextStats);

  // 5. Diffusion interne (pulse discret sur l'avatar, zéro pilule en haut à droite)
  const detail: XpGainEventDetail = {
    amount: xpAwarded + badgeBonusXp,
    reason,
    source: payload.type,
    timestamp: now,
    leveledUp,
    newStats: nextStats,
    cappedByBudget: capped,
  };
  window.dispatchEvent(new CustomEvent("dawjang-xp-earned", { detail }));
  window.dispatchEvent(new CustomEvent("hippocampus-stats-updated"));

  // 6. Notifications unifiées dans le rectangle DawJang en bas à droite (jalons uniquement)
  const alertsEnabled = getSavedStudentProfile().levelUpAlerts !== false;

  if (alertsEnabled) {
    if (leveledUp) {
      notify.xp(
        `Palier LV.${nextStats.level} — ${nextStats.rankTitle}`,
        `Vous franchissez un nouveau rang académique (${nextStats.xp.toLocaleString("fr-FR")} XP · ${reason}).`,
        { action: { label: "Voir mes distinctions", to: "/settings" } }
      );
    } else if (newlyUnlocked.length > 0) {
      const first = newlyUnlocked[0];
      notify.xp(
        `Distinction débloquée : ${first.name}`,
        `${first.description} (+${first.xpBonus} XP bonus).`,
        { action: { label: "Ouvrir mes récompenses", to: "/settings" } }
      );
    } else if (shouldNotify && xpAwarded > 0) {
      notify.xp(
        `+${xpAwarded} XP — ${reason}`,
        `Progression : ${nextStats.xp.toLocaleString("fr-FR")} / ${nextStats.nextLevelXp.toLocaleString("fr-FR")} XP (LV.${nextStats.level} · Budget du jour ${nextStats.dailyBudget.xpEarnedToday}/${DAILY_XP_CAP} XP).`
      );
    }
  }

  return { xpAwarded: xpAwarded + badgeBonusXp, capped, leveledUp, newlyUnlocked, stats: nextStats };
}

export function togglePinnedBadge(badgeId: string): { ok: boolean; pinnedIds: string[]; reason?: string } {
  const current = getStoredUserStats();
  const isPinned = current.pinnedBadgeIds.includes(badgeId);
  let nextPinned: string[];

  if (isPinned) {
    nextPinned = current.pinnedBadgeIds.filter((id) => id !== badgeId);
  } else {
    if (current.pinnedBadgeIds.length >= 5) {
      return {
        ok: false,
        pinnedIds: current.pinnedBadgeIds,
        reason: "Vous pouvez épingler jusqu'à 5 distinctions sur votre carte académique.",
      };
    }
    nextPinned = [...current.pinnedBadgeIds, badgeId];
  }

  const next = normalizeUserStats({ ...current, pinnedBadgeIds: nextPinned });
  persistUserStats(next);
  window.dispatchEvent(new CustomEvent("hippocampus-stats-updated"));
  return { ok: true, pinnedIds: nextPinned };
}

/**
 * Rétrocompatibilité conservée pour les anciens appels directs :
 * redirige proprement vers recordStudyAction avec quota & plafond.
 */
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
  const actionType = mapSource[source] || "qcm_answer";
  recordStudyAction({
    type: actionType,
    label: reason,
    correct: true,
  });
};

export const useGamification = () => {
  const [stats, setStats] = useState<UserStatsState>(getStoredUserStats);

  const refetch = useCallback(() => {
    setStats(getStoredUserStats());
  }, []);

  useEffect(() => {
    const sync = () => setStats(getStoredUserStats());
    window.addEventListener("hippocampus-stats-updated", sync);
    window.addEventListener("dawjang-xp-earned", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("hippocampus-stats-updated", sync);
      window.removeEventListener("dawjang-xp-earned", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const currentRank = useMemo(() => resolveRankForXp(stats.xp), [stats.xp]);
  const xpInCurrentLevel = Math.max(0, stats.xp - currentRank.minXp);
  const xpRequiredForNextLevel = Math.max(1, currentRank.maxXp - currentRank.minXp);
  const xpRemainingToLevelUp = Math.max(0, currentRank.maxXp - stats.xp);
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

  const unlockedBadges = useMemo(() => badges.filter((b) => b.unlocked), [badges]);
  const nextClosestBadges = useMemo(
    () =>
      badges
        .filter((b) => !b.unlocked)
        .sort((a, b) => b.progress - a.progress)
        .slice(0, 6),
    [badges]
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
    xpRemainingToLevelUp,
    levelProgressPercent,
    streakDays: stats.streak,
    badges,
    unlockedBadges,
    nextClosestBadges,
    totalBadgesCount: badges.length,
    dailyBudget: stats.dailyBudget,
    dailyCap: DAILY_XP_CAP,
    recordAction: recordStudyAction,
    addXp,
    addXP: addXp,
    recordQuizCompletion,
    stats,
    progress: levelProgressPercent,
    lastXpGain: null as { reason: string; amount: number } | null,
    data: stats,
    loading: false,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    events: [] as any[],
    clearEvents: () => {},
    refetch,
  };
};

export default useGamification;
