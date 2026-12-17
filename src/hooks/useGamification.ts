// src/hooks/useGamification.ts
import { useState, useEffect, useMemo, useCallback } from "react";
import { notify } from "@/lib/notificationHub";
import { getSavedStudentProfile } from "@/lib/studentProfile";
import {
  canEmitWrongReaction,
  emitDragonEvent,
  isExamSilentRoute,
  pickDragonQuip,
  registerAnswerCombo,
  resolveDragonStageNumber,
} from "@/lib/dragonEventBus";
import { emitXpOrbFlight } from "@/components/mascot/XpOrbFlightLayer";

export type BadgeRarity = "bronze" | "argent" | "or" | "platine" | "obsidienne" | "celeste";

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
  | "course_added"
  | "daily_goal_completed"
  | "daily_protocol_clear"
  | "study_block_scheduled"
  | "study_block_completed"
  | "weak_spot_targeted"
  | "course_mastered"
  | "summary_reviewed"
  | "community_help";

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
  /** Indique que la page appelante (Examen Blanc / Duel) émet déjà sa propre cérémonie Verdict sans modale */
  deferVerdictToPage?: boolean;
  /** Coordonnées optionnelles de départ pour l'envol des orbes XP */
  orbOrigin?: { x: number; y: number };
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
 * Progression haute exigence sur 30 grades académiques (budget réel 850 XP/jour max) :
 * - Montée régulière, exigeante et durable sur l'ensemble du cursus médical & concours d'internat.
 */
export const PRESTIGE_RANKS: AcademicRank[] = [
  { level: 1, title: "Auditeur Libre", minXp: 0, maxXp: 300 },
  { level: 2, title: "Étudiant Assidu", minXp: 300, maxXp: 800 },
  { level: 3, title: "Sémiologiste Junior", minXp: 800, maxXp: 1550 },
  { level: 4, title: "Analyste Clinique", minXp: 1550, maxXp: 2600 },
  { level: 5, title: "Praticien Méthodique", minXp: 2600, maxXp: 4000 },
  { level: 6, title: "Externe Confirmé", minXp: 4000, maxXp: 5800 },
  { level: 7, title: "Externe des Hôpitaux", minXp: 5800, maxXp: 8100 },
  { level: 8, title: "Major de Conférence", minXp: 8100, maxXp: 11000 },
  { level: 9, title: "Lauréat de Sémiologie", minXp: 11000, maxXp: 14600 },
  { level: 10, title: "Interne Admissible", minXp: 14600, maxXp: 19000 },
  { level: 11, title: "Interne Titulaire", minXp: 19000, maxXp: 24200 },
  { level: 12, title: "Interne de Garde", minXp: 24200, maxXp: 30400 },
  { level: 13, title: "Interne Médaille de Bronze", minXp: 30400, maxXp: 37600 },
  { level: 14, title: "Interne Médaille d'Argent", minXp: 37600, maxXp: 46000 },
  { level: 15, title: "Interne Médaille d'Or", minXp: 46000, maxXp: 55800 },
  { level: 16, title: "Chef de Clinique Adjoint", minXp: 55800, maxXp: 67000 },
  { level: 17, title: "Chef de Clinique Titulaire", minXp: 67000, maxXp: 80000 },
  { level: 18, title: "Assistant des Hôpitaux", minXp: 80000, maxXp: 95000 },
  { level: 19, title: "Praticien Hospitalier", minXp: 95000, maxXp: 112000 },
  { level: 20, title: "Praticien Universitaire", minXp: 112000, maxXp: 131000 },
  { level: 21, title: "Maître de Conférences", minXp: 131000, maxXp: 152000 },
  { level: 22, title: "Agrégé de Faculté", minXp: 152000, maxXp: 175000 },
  { level: 23, title: "Professeur Associé", minXp: 175000, maxXp: 200000 },
  { level: 24, title: "Professeur Titulaire", minXp: 200000, maxXp: 228000 },
  { level: 25, title: "Chef de Service", minXp: 228000, maxXp: 258000 },
  { level: 26, title: "Chef de Pôle Académique", minXp: 258000, maxXp: 290000 },
  { level: 27, title: "Membre du Jury National", minXp: 290000, maxXp: 325000 },
  { level: 28, title: "Doyen du Collège", minXp: 325000, maxXp: 365000 },
  { level: 29, title: "Chancelier des Sciences", minXp: 365000, maxXp: 410000 },
  { level: 30, title: "Grand Souverain DawJang", minXp: 410000, maxXp: 500000 },
];

export const DAILY_XP_CAP = 850;

export const DAILY_ACTION_QUOTAS: Record<StudyActionType, { maxPerDay: number; label: string; rewardSummary: string }> = {
  flashcard_review: { maxPerDay: 80, label: "Flashcards révisées", rewardSummary: "+6 à +12 XP / carte" },
  smart_flashcard_mastered: { maxPerDay: 80, label: "Smart Flashcards maîtrisées", rewardSummary: "+10 à +14 XP / carte" },
  flashcard_session_complete: { maxPerDay: 4, label: "Sessions Fiches complètes", rewardSummary: "+35 XP / session" },
  qcm_answer: { maxPerDay: 100, label: "Questions QCM validées", rewardSummary: "+8 XP juste · +2 XP relue" },
  qcm_session_complete: { maxPerDay: 5, label: "Sessions QCM conclues", rewardSummary: "+40 à +90 XP selon précision" },
  examen_blanc_complete: { maxPerDay: 2, label: "Examens Blancs complets", rewardSummary: "+120 à +220 XP selon score" },
  duel_complete: { maxPerDay: 5, label: "Duels en arène", rewardSummary: "+35 XP · +95 XP victoire" },
  summary_created: { maxPerDay: 3, label: "Nouveaux résumés structurés", rewardSummary: "+25 XP (création seule)" },
  course_added: { maxPerDay: 4, label: "Nouveaux cours indexés", rewardSummary: "+15 XP (ajout seul)" },
  daily_goal_completed: { maxPerDay: 5, label: "Objectifs quotidiens cochés", rewardSummary: "+10 XP / objectif" },
  daily_protocol_clear: { maxPerDay: 1, label: "Protocole du jour 100 % bouclé", rewardSummary: "+30 XP bonus fanfare" },
  study_block_scheduled: { maxPerDay: 2, label: "Créneaux planifiés (Agenda)", rewardSummary: "+5 XP / créneau" },
  study_block_completed: { maxPerDay: 4, label: "Créneaux d'étude validés", rewardSummary: "+20 XP / bloc" },
  weak_spot_targeted: { maxPerDay: 4, label: "Points faibles ciblés (Radar)", rewardSummary: "+15 XP / session ciblée" },
  course_mastered: { maxPerDay: 5, label: "Cours marqués maîtrisés", rewardSummary: "+20 XP / cours" },
  summary_reviewed: { maxPerDay: 4, label: "Relectures actives de résumés", rewardSummary: "+15 XP / synthèse relue" },
  community_help: { maxPerDay: 3, label: "Entraide Communauté", rewardSummary: "+15 XP / explication" },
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
 * Catalogue haute exigence de 48 distinctions (8 piliers × 6 paliers jusqu'à Céleste)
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
    categoryLabel: "Mémoire & Fiches",
    unitLabel: "cartes maîtrisées",
    getValue: (m) => m.flashcardsMastered,
    tiers: [
      { name: "Première Empreinte", target: 25, rarity: "bronze", xpBonus: 40, desc: "Initier l'ancrage actif sur 25 flashcards." },
      { name: "Synapse Stable", target: 120, rarity: "argent", xpBonus: 90, desc: "Consolider 120 cartes en rappel actif." },
      { name: "Discipline FSRS", target: 400, rarity: "or", xpBonus: 180, desc: "Maintenir une mémoire durable sur 400 notions." },
      { name: "Cortex Structuré", target: 1200, rarity: "platine", xpBonus: 340, desc: "Maîtriser 1 200 cartes sur plusieurs modules." },
      { name: "Mémoire Eidétique", target: 3500, rarity: "obsidienne", xpBonus: 650, desc: "Atteindre 3 500 rappels actifs validés." },
      { name: "Archives Vivantes", target: 10000, rarity: "celeste", xpBonus: 1200, desc: "Graver 10 000 notions cliniques à long terme." },
    ],
  },
  {
    category: "qcm",
    categoryLabel: "QCM & Docimologie",
    unitLabel: "bonnes réponses QCM",
    getValue: (m) => m.qcmCorrect,
    tiers: [
      { name: "Lecture Sémiologique", target: 30, rarity: "bronze", xpBonus: 45, desc: "Valider 30 bonnes réponses en QCM." },
      { name: "Praticien des Annales", target: 150, rarity: "argent", xpBonus: 100, desc: "Franchir le cap des 150 QCM justes." },
      { name: "Analyste Différentiel", target: 500, rarity: "or", xpBonus: 210, desc: "Accumuler 500 réponses justes vérifiées." },
      { name: "Stratège des Concours", target: 1500, rarity: "platine", xpBonus: 400, desc: "Résoudre 1 500 QCM avec exactitude." },
      { name: "Souverain Docimologique", target: 4500, rarity: "obsidienne", xpBonus: 750, desc: "Maîtriser 4 500 questions de niveau faculté." },
      { name: "Oracle des Annales", target: 12000, rarity: "celeste", xpBonus: 1500, desc: "Triompher de 12 000 QCM médicaux." },
    ],
  },
  {
    category: "precision",
    categoryLabel: "Examens & Précision",
    unitLabel: "examens blancs ou sessions ≥ 85 %",
    getValue: (m) => m.perfectSeries + m.examensBlancsCompleted,
    tiers: [
      { name: "Main Ferme", target: 2, rarity: "bronze", xpBonus: 55, desc: "Conclure 2 examens blancs ou sessions ≥ 85 %." },
      { name: "Diagnostic Pur", target: 8, rarity: "argent", xpBonus: 120, desc: "Répéter l'excellence sur 8 épreuves." },
      { name: "Rigueur de Garde", target: 20, rarity: "or", xpBonus: 240, desc: "Maintenir la précision sur 20 épreuves complètes." },
      { name: "Scalpel d'Or", target: 50, rarity: "platine", xpBonus: 450, desc: "Dominer 50 examens blancs ou séries majeures." },
      { name: "Précision Major", target: 120, rarity: "obsidienne", xpBonus: 850, desc: "120 épreuves conclues au niveau concours." },
      { name: "Lauréat d'Internat", target: 250, rarity: "celeste", xpBonus: 1600, desc: "250 épreuves validées avec excellence." },
    ],
  },
  {
    category: "cadence",
    categoryLabel: "Assiduité & Garde",
    unitLabel: "jours consécutifs d'étude",
    getValue: (m) => Math.max(m.streakDays, m.longestStreak),
    tiers: [
      { name: "Première Garde", target: 3, rarity: "bronze", xpBonus: 40, desc: "Étudier 3 jours de suite sans rupture." },
      { name: "Semaine Intégrale", target: 7, rarity: "argent", xpBonus: 95, desc: "Tenir le rythme sur 7 jours consécutifs." },
      { name: "Cycle de 21 Jours", target: 21, rarity: "or", xpBonus: 200, desc: "Ancrer une habitude quotidienne pendant 21 jours." },
      { name: "Garde Prolongée", target: 45, rarity: "platine", xpBonus: 400, desc: "45 jours d'étude continue sans relâche." },
      { name: "Centurion Académique", target: 100, rarity: "obsidienne", xpBonus: 800, desc: "100 jours d'assiduité exemplaire." },
      { name: "Année Souveraine", target: 365, rarity: "celeste", xpBonus: 2000, desc: "365 jours d'excellence médicale ininterrompue." },
    ],
  },
  {
    category: "duels",
    categoryLabel: "Arène & Duels",
    unitLabel: "victoires en duel",
    getValue: (m) => m.duelsWon,
    tiers: [
      { name: "Premier Gant", target: 2, rarity: "bronze", xpBonus: 45, desc: "Remporter 2 duels académiques en arène." },
      { name: "Duelliste d'Amphi", target: 10, rarity: "argent", xpBonus: 110, desc: "Cumuler 10 victoires en confrontation directe." },
      { name: "Tacticien Rapide", target: 25, rarity: "or", xpBonus: 220, desc: "25 victoires face aux autres étudiants." },
      { name: "Champion de Conférence", target: 60, rarity: "platine", xpBonus: 420, desc: "Dominer l'Arène sur 60 confrontations." },
      { name: "Maître de l'Arène", target: 150, rarity: "obsidienne", xpBonus: 780, desc: "Statut d'élite sur 150 victoires." },
      { name: "Légende Invaincue", target: 350, rarity: "celeste", xpBonus: 1500, desc: "350 triomphes dans l'Arène DawJang." },
    ],
  },
  {
    category: "synthese",
    categoryLabel: "Résumés & Corpus",
    unitLabel: "résumés créés",
    getValue: (m) => m.summariesCreated,
    tiers: [
      { name: "Première Fiche", target: 2, rarity: "bronze", xpBonus: 35, desc: "Produire 2 résumés structurés." },
      { name: "Greffier des Objectifs", target: 8, rarity: "argent", xpBonus: 80, desc: "Assembler 8 résumés de cours." },
      { name: "Architecte de Polycopiés", target: 20, rarity: "or", xpBonus: 170, desc: "Constituer un corpus de 20 résumés." },
      { name: "Conservateur Clinique", target: 50, rarity: "platine", xpBonus: 340, desc: "Bâtir 50 fiches de référence." },
      { name: "Encyclopédiste DawJang", target: 120, rarity: "obsidienne", xpBonus: 640, desc: "Édifier une bibliothèque de 120 synthèses." },
      { name: "Grand Compendium", target: 250, rarity: "celeste", xpBonus: 1200, desc: "Réunir 250 résumés de niveau faculté." },
    ],
  },
  {
    category: "polyvalence",
    categoryLabel: "Polyvalence & Cours",
    unitLabel: "cours et disciplines indexés",
    getValue: (m) => m.coursesAdded + m.subjectsExplored.length,
    tiers: [
      { name: "Premier Polycopié", target: 2, rarity: "bronze", xpBonus: 35, desc: "Indexer vos 2 premiers supports ou disciplines." },
      { name: "Curieux des Pôles", target: 6, rarity: "argent", xpBonus: 85, desc: "Couvrir 6 cours et disciplines distincts." },
      { name: "Esprit Transversal", target: 14, rarity: "or", xpBonus: 180, desc: "Croiser 14 supports à travers les matières." },
      { name: "Clinique Globale", target: 28, rarity: "platine", xpBonus: 340, desc: "Construire un corpus de 28 cours et spécialités." },
      { name: "Érudit Universel", target: 50, rarity: "obsidienne", xpBonus: 620, desc: "Maîtriser un programme de 50 unités." },
      { name: "Maître des Disciplines", target: 90, rarity: "celeste", xpBonus: 1150, desc: "Couvrir 90 cours et pôles médicaux." },
    ],
  },
  {
    category: "pantheon",
    categoryLabel: "Ascension & Prestige",
    unitLabel: "XP cumulés",
    getValue: (_m, totalXp) => totalXp,
    tiers: [
      { name: "Éveil du Dragonnet", target: 1000, rarity: "bronze", xpBonus: 60, desc: "Franchir le cap des 1 000 XP méritocratiques." },
      { name: "Envol de la Wyverne", target: 5000, rarity: "argent", xpBonus: 140, desc: "Atteindre 5 000 XP cumulés." },
      { name: "Sceau de l'Érudit", target: 18000, rarity: "or", xpBonus: 300, desc: "Cumuler 18 000 XP d'étude réelle." },
      { name: "Couronne Impériale", target: 55000, rarity: "platine", xpBonus: 600, desc: "Atteindre 55 000 XP de rigueur constante." },
      { name: "Ascension Céleste", target: 140000, rarity: "obsidienne", xpBonus: 1100, desc: "Dépasser les 140 000 XP académiques." },
      { name: "Souverain DawJang", target: 300000, rarity: "celeste", xpBonus: 2500, desc: "Atteindre le sommet absolu des 300 000 XP." },
    ],
  },
];

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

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
  daily_goal_completed: 900,
  daily_protocol_clear: 5000,
  study_block_scheduled: 1500,
  study_block_completed: 2500,
  weak_spot_targeted: 2500,
  course_mastered: 2000,
  summary_reviewed: 3000,
  community_help: 4000,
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
 * Applique : anti-spam, quotas par activité, plafond journalier (850 XP/j) et gamification Dragon DawJang.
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
  const metrics: RealStudyMetrics = touchStudyStreak({ ...current.metrics });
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
    case "daily_goal_completed": {
      baseXp = 10;
      reason = payload.label || "Objectif quotidien validé";
      break;
    }
    case "daily_protocol_clear": {
      baseXp = 30;
      reason = payload.label || "Protocole du jour 100 % bouclé";
      shouldNotify = true;
      break;
    }
    case "study_block_scheduled": {
      baseXp = 5;
      reason = payload.label || "Créneau planifié";
      break;
    }
    case "study_block_completed": {
      baseXp = 20;
      reason = payload.label || "Créneau d'étude bouclé";
      shouldNotify = true;
      break;
    }
    case "weak_spot_targeted": {
      baseXp = 15;
      reason = payload.label || "Point faible ciblé";
      break;
    }
    case "course_mastered": {
      baseXp = 20;
      reason = payload.label || "Cours marqué maîtrisé";
      shouldNotify = true;
      break;
    }
    case "summary_reviewed": {
      baseXp = 15;
      reason = payload.label || "Synthèse relue activement";
      break;
    }
    case "community_help": {
      baseXp = 15;
      reason = payload.label || "Contribution d'entraide";
      break;
    }
  }

  if (payload.subjectKey) {
    const cleanSubj = payload.subjectKey.trim().toLowerCase();
    if (cleanSubj && !metrics.subjectsExplored.includes(cleanSubj)) {
      metrics.subjectsExplored = [...metrics.subjectsExplored, cleanSubj];
    }
  }

  // 3. Application stricte des quotas par activité et du plafond journalier (850 XP/j)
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

  // 6. Annonceur temps réel Dragon DawJang (3 niveaux) + historique Notification Hub (jalons majeurs)
  const alertsEnabled = getSavedStudentProfile().levelUpAlerts !== false;
  const totalAwarded = xpAwarded + badgeBonusXp;
  const prevStage = resolveDragonStageNumber(prevRank.level);
  const nextStage = resolveDragonStageNumber(nextRank.level);
  const evolved = nextStage > prevStage;
  const xpInCurrentLevel = Math.max(0, nextStats.xp - nextRank.minXp);
  const xpRequiredForNextLevel = Math.max(1, nextRank.maxXp - nextRank.minXp);
  const levelProgressPercent = Math.min(
    100,
    Math.round((xpInCurrentLevel / xpRequiredForNextLevel) * 100)
  );
  const streakIncreased =
    metrics.streakDays > current.metrics.streakDays && metrics.streakDays >= 2;

  // Suivi du combo de réponses justes consécutives (QCM & Flashcards)
  let comboMilestone = 0;
  if (payload.type === "qcm_answer" || payload.type === "smart_flashcard_mastered") {
    const comboRes = registerAnswerCombo(payload.correct !== false);
    if (comboRes.milestoneReached) comboMilestone = comboRes.comboCount;
  } else if (payload.type === "flashcard_review") {
    const comboRes = registerAnswerCombo((payload.rating || "good") !== "again");
    if (comboRes.milestoneReached) comboMilestone = comboRes.comboCount;
  }

  const isWrongStudyAnswer =
    (payload.type === "qcm_answer" && payload.correct === false) ||
    (payload.type === "smart_flashcard_mastered" && payload.correct === false) ||
    (payload.type === "flashcard_review" && payload.rating === "again");

  if (alertsEnabled) {
    // 1. Orbes XP volants vers le médaillon Dragon sur tout gain positif hors silence clinique actif
    if (totalAwarded > 0 && !isExamSilentRoute()) {
      emitXpOrbFlight({
        amount: totalAwarded,
        originX: payload.orbOrigin?.x,
        originY: payload.orbOrigin?.y,
        tone: evolved || leveledUp || totalAwarded >= 40 ? "gold" : "emerald",
      });
    }

    // 2. File séquentielle Niveau 3 (sans écrasement) :
    //    Verdict de session/examen/duel (sauf si déjà émis par la page) -> Évolution / Level-Up -> Badges (6 raretés)
    let emittedTier3 = Boolean(payload.deferVerdictToPage);

    if (!payload.deferVerdictToPage) {
      if (
        (payload.type === "examen_blanc_complete" && (payload.scorePercent || 0) >= 85) ||
        (payload.type === "qcm_session_complete" &&
          (payload.scorePercent || 0) >= 90 &&
          (payload.questionCount || 5) >= 5)
      ) {
        emittedTier3 = true;
        emitDragonEvent({
          tier: 3,
          kind: "perfectExam",
          mood: "celebrate",
          prop: "trumpet",
          presentationMode: "celebration",
          isSpeaking: true,
          triggerType: "fanfare",
          stage: nextStage,
          level: nextStats.level,
          rankTitle: nextRank.title,
          title: reason,
          quip: pickDragonQuip("perfectExam"),
          xpDelta: totalAwarded,
          scorePercent: payload.scorePercent,
          xpInCurrentLevel,
          xpRequiredForNextLevel,
          levelProgressPercent,
          streakDays: nextStats.streak,
          soundCue: "levelUp",
          bypassExamSilence: true,
        });
      } else if (payload.type === "duel_complete" && payload.won) {
        emittedTier3 = true;
        emitDragonEvent({
          tier: 3,
          kind: "duelVictory",
          mood: "celebrate",
          prop: "trophy",
          presentationMode: "celebration",
          isSpeaking: true,
          triggerType: "fanfare",
          stage: nextStage,
          level: nextStats.level,
          rankTitle: nextRank.title,
          title: "Victoire en Duel académique",
          quip: pickDragonQuip("duelVictory"),
          xpDelta: totalAwarded,
          xpInCurrentLevel,
          xpRequiredForNextLevel,
          levelProgressPercent,
          streakDays: nextStats.streak,
          soundCue: "clash",
          bypassExamSilence: true,
        });
      }
    }

    if (evolved) {
      emittedTier3 = true;
      emitDragonEvent({
        tier: 3,
        kind: "evolution",
        mood: "levelUp",
        prop: "crown",
        presentationMode: "celebration",
        isSpeaking: true,
        triggerType: "fanfare",
        stage: nextStage,
        previousStage: prevStage,
        level: nextStats.level,
        previousLevel: prevRank.level,
        rankTitle: nextRank.title,
        title: `Évolution · Stade ${nextStage}/5 atteint`,
        quip: pickDragonQuip("evolution"),
        xpDelta: totalAwarded,
        xpInCurrentLevel,
        xpRequiredForNextLevel,
        levelProgressPercent,
        streakDays: nextStats.streak,
        soundCue: "evolution",
        bypassExamSilence: true,
      });
      notify.xp(
        `Évolution Dragon Stade ${nextStage}/5 — LV.${nextStats.level}`,
        `Votre compagnon atteint un nouveau stade (${nextRank.title} · ${nextStats.xp.toLocaleString("fr-FR")} XP).`,
        { action: { label: "Voir le Panthéon", to: "/settings" } }
      );
    } else if (leveledUp) {
      emittedTier3 = true;
      emitDragonEvent({
        tier: 3,
        kind: "levelUp",
        mood: "levelUp",
        prop: "trumpet",
        presentationMode: "celebration",
        isSpeaking: true,
        triggerType: "fanfare",
        stage: nextStage,
        level: nextStats.level,
        previousLevel: prevRank.level,
        rankTitle: nextRank.title,
        title: `Palier LV.${nextStats.level} — ${nextRank.title}`,
        quip: pickDragonQuip("levelUp"),
        xpDelta: totalAwarded,
        xpInCurrentLevel,
        xpRequiredForNextLevel,
        levelProgressPercent,
        streakDays: nextStats.streak,
        soundCue: "levelUp",
        bypassExamSilence: true,
      });
      notify.xp(
        `Palier LV.${nextStats.level} — ${nextStats.rankTitle}`,
        `Vous franchissez un nouveau rang académique (${nextStats.xp.toLocaleString("fr-FR")} XP · ${reason}).`,
        { action: { label: "Voir mes distinctions", to: "/settings" } }
      );
    }

    // Toutes les 6 raretés de badges débloqués profitent de la révélation sans modale (max 2 empilés par action)
    if (newlyUnlocked.length > 0) {
      emittedTier3 = true;
      for (const unlockedBadge of newlyUnlocked.slice(0, 2)) {
        emitDragonEvent({
          tier: 3,
          kind: "badge",
          mood: "celebrate",
          prop: "trophy",
          presentationMode: "celebration",
          isSpeaking: true,
          triggerType: "fanfare",
          stage: nextStage,
          level: nextStats.level,
          rankTitle: nextRank.title,
          title: unlockedBadge.name,
          quip: unlockedBadge.description,
          xpDelta: unlockedBadge.xpBonus,
          badgeId: unlockedBadge.id,
          badgeName: unlockedBadge.name,
          badgeRarity: unlockedBadge.rarity,
          badgeCategory: unlockedBadge.category,
          badgeTier: unlockedBadge.tier,
          xpInCurrentLevel,
          xpRequiredForNextLevel,
          levelProgressPercent,
          streakDays: nextStats.streak,
          soundCue: "badge",
          bypassExamSilence: true,
        });
      }
      const first = newlyUnlocked[0];
      notify.xp(
        `Distinction débloquée : ${first.name}`,
        `${first.description} (+${first.xpBonus} XP bonus).`,
        { action: { label: "Ouvrir mes récompenses", to: "/settings" } }
      );
    }

    // 3. Annonces Niveau 2 / Niveau 1 (uniquement si aucune scène Niveau 3 n'a pris le relais)
    if (!emittedTier3) {
      if (payload.type === "daily_protocol_clear") {
        emitDragonEvent({
          tier: 2,
          kind: "dailyProtocolClear",
          mood: "celebrate",
          prop: "trumpet",
          presentationMode: "fanfare",
          isSpeaking: true,
          triggerType: "fanfare",
          stage: nextStage,
          level: nextStats.level,
          rankTitle: nextRank.title,
          title: reason,
          quip: pickDragonQuip("dailyProtocolClear"),
          xpDelta: totalAwarded,
          xpInCurrentLevel,
          xpRequiredForNextLevel,
          levelProgressPercent,
          streakDays: nextStats.streak,
          soundCue: "badge",
        });
      } else if (
        payload.type === "examen_blanc_complete" ||
        payload.type === "qcm_session_complete" ||
        (payload.type === "flashcard_session_complete" && xpAwarded > 0) ||
        payload.type === "duel_complete" ||
        payload.type === "summary_created" ||
        payload.type === "course_added" ||
        payload.type === "study_block_completed" ||
        payload.type === "course_mastered" ||
        streakIncreased
      ) {
        const isEncourage =
          (payload.type === "duel_complete" && !payload.won) ||
          (payload.type === "qcm_session_complete" && (payload.scorePercent || 0) < 50) ||
          (payload.type === "examen_blanc_complete" && (payload.scorePercent || 0) < 60);
        const isHighScore =
          (payload.type === "qcm_session_complete" && (payload.scorePercent || 0) >= 80) ||
          payload.type === "course_mastered";
        const kind = streakIncreased
          ? "streak"
          : payload.type === "study_block_completed"
          ? "studyBlock"
          : payload.type === "course_mastered"
          ? "courseMastered"
          : isEncourage
          ? "encourage"
          : "session";
        emitDragonEvent({
          tier: 2,
          kind,
          mood: streakIncreased
            ? "streakFire"
            : isEncourage
            ? "wrongWince"
            : payload.type === "study_block_completed" || payload.type === "course_mastered"
            ? "proudCoach"
            : "celebrate",
          prop: isHighScore ? "trumpet" : payload.type === "study_block_completed" ? "checklist" : "none",
          presentationMode: "fanfare",
          isSpeaking: true,
          triggerType: isHighScore ? "fanfare" : isEncourage ? "wrong" : "react",
          stage: nextStage,
          level: nextStats.level,
          rankTitle: nextRank.title,
          title: streakIncreased ? `Flamme · ${metrics.streakDays} jours de suite` : reason,
          quip: pickDragonQuip(kind),
          xpDelta: totalAwarded,
          scorePercent: payload.scorePercent,
          xpInCurrentLevel,
          xpRequiredForNextLevel,
          levelProgressPercent,
          streakDays: nextStats.streak,
          soundCue: isEncourage ? "encourage" : payload.type === "course_mastered" ? "proud" : "session",
          bypassExamSilence: payload.type === "examen_blanc_complete",
        });
      } else if (comboMilestone > 0) {
        emitDragonEvent({
          tier: 1,
          kind: "combo",
          mood: "streakFire",
          prop: "fireTorch",
          presentationMode: "fanfare",
          isSpeaking: false,
          triggerType: "react",
          stage: nextStage,
          level: nextStats.level,
          rankTitle: nextRank.title,
          title: `Combo ×${comboMilestone}`,
          quip: pickDragonQuip("combo", comboMilestone),
          xpDelta: totalAwarded,
          comboCount: comboMilestone,
          soundCue: "combo",
        });
      } else if (isWrongStudyAnswer) {
        if (canEmitWrongReaction(now)) {
          emitDragonEvent({
            tier: 1,
            kind: "encourage",
            mood: "wrongWince",
            prop: "none",
            presentationMode: "verdict",
            isSpeaking: true,
            triggerType: "wrong",
            stage: nextStage,
            level: nextStats.level,
            rankTitle: nextRank.title,
            title: payload.type === "flashcard_review" ? "À reprogrammer" : "Piège repéré",
            quip: pickDragonQuip("encourage"),
            xpDelta: xpAwarded,
            soundCue: "encourage",
          });
        }
      } else if (
        payload.type === "daily_goal_completed" ||
        payload.type === "study_block_scheduled" ||
        payload.type === "weak_spot_targeted" ||
        payload.type === "summary_reviewed" ||
        payload.type === "community_help"
      ) {
        const kindMap = {
          daily_goal_completed: "dailyGoal" as const,
          study_block_scheduled: "studyBlock" as const,
          weak_spot_targeted: "weakSpot" as const,
          summary_reviewed: "summaryReviewed" as const,
          community_help: "communityHelp" as const,
        };
        const kind = kindMap[payload.type];
        emitDragonEvent({
          tier: 1,
          kind,
          mood: payload.type === "weak_spot_targeted" ? "forging" : "proudCoach",
          prop: payload.type === "weak_spot_targeted" ? "stethoscope" : "checklist",
          presentationMode: "verdict",
          isSpeaking: true,
          triggerType: "react",
          stage: nextStage,
          level: nextStats.level,
          rankTitle: nextRank.title,
          title: reason,
          quip: pickDragonQuip(kind),
          xpDelta: xpAwarded,
          soundCue: "proud",
        });
      } else if (xpAwarded > 0) {
        emitDragonEvent({
          tier: 1,
          kind: "xp",
          mood: "celebrate",
          prop: "none",
          presentationMode: "verdict",
          isSpeaking: true,
          triggerType: "react",
          stage: nextStage,
          level: nextStats.level,
          rankTitle: nextRank.title,
          title: reason,
          quip: pickDragonQuip("xp"),
          xpDelta: xpAwarded,
          soundCue: "xp",
        });
      }
    }

    if (shouldNotify && xpAwarded > 0 && !evolved && !leveledUp) {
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
