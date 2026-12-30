// src/gamification/domain/catalog.ts
// Couche 1 (100 % pur TypeScript — 0 React, 0 DOM, 0 localStorage) :
// Rangs académiques (30 grades), quotas journaliers, 48 distinctions (8 piliers × 6 raretés) et normalisation d'état.

import type { BadgeRarity } from "@/gamification/tokens";

export type { BadgeRarity };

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
  | "community_help"
  | "general_bonus";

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
  /** Force l'affichage d'une annonce jalon */
  notifyMilestone?: boolean;
  /** Indique que la page appelante (Examen Blanc / Duel) émet déjà sa propre cérémonie Verdict */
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
 * Progression haute exigence sur 30 grades académiques (budget réel 850 XP/jour max).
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

export const DAILY_ACTION_QUOTAS: Record<
  StudyActionType,
  { maxPerDay: number; label: string; rewardSummary: string }
> = {
  flashcard_review: {
    maxPerDay: 80,
    label: "Flashcards révisées",
    rewardSummary: "+6 à +12 XP / carte",
  },
  smart_flashcard_mastered: {
    maxPerDay: 80,
    label: "Smart Flashcards maîtrisées",
    rewardSummary: "+10 à +14 XP / carte",
  },
  flashcard_session_complete: {
    maxPerDay: 4,
    label: "Sessions Fiches complètes",
    rewardSummary: "+35 XP / session",
  },
  qcm_answer: {
    maxPerDay: 100,
    label: "Questions QCM validées",
    rewardSummary: "+8 XP juste · +2 XP relue",
  },
  qcm_session_complete: {
    maxPerDay: 5,
    label: "Sessions QCM conclues",
    rewardSummary: "+40 à +90 XP selon précision",
  },
  examen_blanc_complete: {
    maxPerDay: 2,
    label: "Examens Blancs complets",
    rewardSummary: "+120 à +220 XP selon score",
  },
  duel_complete: {
    maxPerDay: 5,
    label: "Duels en arène",
    rewardSummary: "+35 XP · +95 XP victoire",
  },
  summary_created: {
    maxPerDay: 3,
    label: "Nouveaux résumés structurés",
    rewardSummary: "+25 XP (création seule)",
  },
  course_added: {
    maxPerDay: 4,
    label: "Nouveaux cours indexés",
    rewardSummary: "+15 XP (ajout seul)",
  },
  daily_goal_completed: {
    maxPerDay: 5,
    label: "Objectifs quotidiens cochés",
    rewardSummary: "+10 XP / objectif",
  },
  daily_protocol_clear: {
    maxPerDay: 1,
    label: "Protocole du jour 100 % bouclé",
    rewardSummary: "+30 XP bonus fanfare",
  },
  study_block_scheduled: {
    maxPerDay: 2,
    label: "Créneaux planifiés (Agenda)",
    rewardSummary: "+5 XP / créneau",
  },
  study_block_completed: {
    maxPerDay: 4,
    label: "Créneaux d'étude validés",
    rewardSummary: "+20 XP / bloc",
  },
  weak_spot_targeted: {
    maxPerDay: 4,
    label: "Points faibles ciblés (Radar)",
    rewardSummary: "+15 XP / session ciblée",
  },
  course_mastered: {
    maxPerDay: 5,
    label: "Cours marqués maîtrisés",
    rewardSummary: "+20 XP / cours",
  },
  summary_reviewed: {
    maxPerDay: 4,
    label: "Relectures actives de résumés",
    rewardSummary: "+15 XP / synthèse relue",
  },
  community_help: {
    maxPerDay: 3,
    label: "Entraide Communauté",
    rewardSummary: "+15 XP / explication",
  },
  general_bonus: {
    maxPerDay: 20,
    label: "Bonus académiques",
    rewardSummary: "Variable (plafonné au budget jour)",
  },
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
  dailyActivityLog?: Record<string, number>;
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
  comboByScope?: Partial<Record<"qcm" | "flashcards", number>>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export const USER_GAMIFICATION_KEY = "dawjang_gamification_v3_merit";
export const LEGACY_GAMIFICATION_KEY = "hippocampus_gamification_v2";

function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

const BEYOND_RANK_START_LEVEL = 30;
const BEYOND_RANK_BASE_XP = 410000;
const BEYOND_RANK_STEP_XP = 90000;

export function resolveRankForXp(xp: number): AcademicRank {
  const safeXp = Math.max(0, Math.floor(xp || 0));
  const lastRank = PRESTIGE_RANKS[PRESTIGE_RANKS.length - 1];
  if (safeXp >= lastRank.maxXp) {
    const offset = Math.floor((safeXp - BEYOND_RANK_BASE_XP) / BEYOND_RANK_STEP_XP);
    const minXp = BEYOND_RANK_BASE_XP + offset * BEYOND_RANK_STEP_XP;
    return {
      level: BEYOND_RANK_START_LEVEL + offset,
      title: lastRank.title,
      minXp,
      maxXp: minXp + BEYOND_RANK_STEP_XP,
    };
  }
  for (let i = PRESTIGE_RANKS.length - 1; i >= 0; i--) {
    if (safeXp >= PRESTIGE_RANKS[i].minXp) return PRESTIGE_RANKS[i];
  }
  return PRESTIGE_RANKS[0];
}

export const DEFAULT_METRICS: RealStudyMetrics = {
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
  dailyActivityLog: {},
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
  comboByScope: {},
};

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

export const BADGE_PILLARS: PillarBlueprint[] = [
  {
    category: "memorisation",
    categoryLabel: "Mémoire & Fiches",
    unitLabel: "cartes maîtrisées",
    getValue: (m) => m.flashcardsMastered,
    tiers: [
      {
        name: "Première Empreinte",
        target: 25,
        rarity: "bronze",
        xpBonus: 40,
        desc: "Initier l'ancrage actif sur 25 flashcards.",
      },
      {
        name: "Synapse Stable",
        target: 120,
        rarity: "argent",
        xpBonus: 90,
        desc: "Consolider 120 cartes en rappel actif.",
      },
      {
        name: "Discipline FSRS",
        target: 400,
        rarity: "or",
        xpBonus: 180,
        desc: "Maintenir une mémoire durable sur 400 notions.",
      },
      {
        name: "Cortex Structuré",
        target: 1200,
        rarity: "platine",
        xpBonus: 340,
        desc: "Maîtriser 1 200 cartes sur plusieurs modules.",
      },
      {
        name: "Mémoire Eidétique",
        target: 3500,
        rarity: "obsidienne",
        xpBonus: 650,
        desc: "Atteindre 3 500 rappels actifs validés.",
      },
      {
        name: "Archives Vivantes",
        target: 10000,
        rarity: "celeste",
        xpBonus: 1200,
        desc: "Graver 10 000 notions cliniques à long terme.",
      },
    ],
  },
  {
    category: "qcm",
    categoryLabel: "QCM & Docimologie",
    unitLabel: "bonnes réponses QCM",
    getValue: (m) => m.qcmCorrect,
    tiers: [
      {
        name: "Lecture Sémiologique",
        target: 30,
        rarity: "bronze",
        xpBonus: 45,
        desc: "Valider 30 bonnes réponses en QCM.",
      },
      {
        name: "Praticien des Annales",
        target: 150,
        rarity: "argent",
        xpBonus: 100,
        desc: "Franchir le cap des 150 QCM justes.",
      },
      {
        name: "Analyste Différentiel",
        target: 500,
        rarity: "or",
        xpBonus: 210,
        desc: "Accumuler 500 réponses justes vérifiées.",
      },
      {
        name: "Stratège des Concours",
        target: 1500,
        rarity: "platine",
        xpBonus: 400,
        desc: "Résoudre 1 500 QCM avec exactitude.",
      },
      {
        name: "Souverain Docimologique",
        target: 4500,
        rarity: "obsidienne",
        xpBonus: 750,
        desc: "Maîtriser 4 500 questions de niveau faculté.",
      },
      {
        name: "Oracle des Annales",
        target: 12000,
        rarity: "celeste",
        xpBonus: 1500,
        desc: "Triompher de 12 000 QCM médicaux.",
      },
    ],
  },
  {
    category: "precision",
    categoryLabel: "Examens & Précision",
    unitLabel: "examens blancs ou sessions ≥ 85 %",
    getValue: (m) => m.perfectSeries + m.examensBlancsCompleted,
    tiers: [
      {
        name: "Main Ferme",
        target: 2,
        rarity: "bronze",
        xpBonus: 55,
        desc: "Conclure 2 examens blancs ou sessions ≥ 85 %.",
      },
      {
        name: "Diagnostic Pur",
        target: 8,
        rarity: "argent",
        xpBonus: 120,
        desc: "Répéter l'excellence sur 8 épreuves.",
      },
      {
        name: "Rigueur de Garde",
        target: 20,
        rarity: "or",
        xpBonus: 240,
        desc: "Maintenir la précision sur 20 épreuves complètes.",
      },
      {
        name: "Scalpel d'Or",
        target: 50,
        rarity: "platine",
        xpBonus: 450,
        desc: "Dominer 50 examens blancs ou séries majeures.",
      },
      {
        name: "Précision Major",
        target: 120,
        rarity: "obsidienne",
        xpBonus: 850,
        desc: "120 épreuves conclues au niveau concours.",
      },
      {
        name: "Lauréat d'Internat",
        target: 250,
        rarity: "celeste",
        xpBonus: 1600,
        desc: "250 épreuves validées avec excellence.",
      },
    ],
  },
  {
    category: "cadence",
    categoryLabel: "Assiduité & Garde",
    unitLabel: "jours consécutifs d'étude",
    getValue: (m) => Math.max(m.streakDays, m.longestStreak),
    tiers: [
      {
        name: "Première Garde",
        target: 3,
        rarity: "bronze",
        xpBonus: 40,
        desc: "Étudier 3 jours de suite sans rupture.",
      },
      {
        name: "Semaine Intégrale",
        target: 7,
        rarity: "argent",
        xpBonus: 95,
        desc: "Tenir le rythme sur 7 jours consécutifs.",
      },
      {
        name: "Cycle de 21 Jours",
        target: 21,
        rarity: "or",
        xpBonus: 200,
        desc: "Ancrer une habitude quotidienne pendant 21 jours.",
      },
      {
        name: "Garde Prolongée",
        target: 45,
        rarity: "platine",
        xpBonus: 400,
        desc: "45 jours d'étude continue sans relâche.",
      },
      {
        name: "Centurion Académique",
        target: 100,
        rarity: "obsidienne",
        xpBonus: 800,
        desc: "100 jours d'assiduité exemplaire.",
      },
      {
        name: "Année Souveraine",
        target: 365,
        rarity: "celeste",
        xpBonus: 2000,
        desc: "365 jours d'excellence médicale ininterrompue.",
      },
    ],
  },
  {
    category: "duels",
    categoryLabel: "Arène & Duels",
    unitLabel: "victoires en duel",
    getValue: (m) => m.duelsWon,
    tiers: [
      {
        name: "Premier Gant",
        target: 2,
        rarity: "bronze",
        xpBonus: 45,
        desc: "Remporter 2 duels académiques en arène.",
      },
      {
        name: "Duelliste d'Amphi",
        target: 10,
        rarity: "argent",
        xpBonus: 110,
        desc: "Cumuler 10 victoires en confrontation directe.",
      },
      {
        name: "Tacticien Rapide",
        target: 25,
        rarity: "or",
        xpBonus: 220,
        desc: "25 victoires face aux autres étudiants.",
      },
      {
        name: "Champion de Conférence",
        target: 60,
        rarity: "platine",
        xpBonus: 420,
        desc: "Dominer l'Arène sur 60 confrontations.",
      },
      {
        name: "Maître de l'Arène",
        target: 150,
        rarity: "obsidienne",
        xpBonus: 780,
        desc: "Statut d'élite sur 150 victoires.",
      },
      {
        name: "Légende Invaincue",
        target: 350,
        rarity: "celeste",
        xpBonus: 1500,
        desc: "350 triomphes dans l'Arène DawJang.",
      },
    ],
  },
  {
    category: "synthese",
    categoryLabel: "Résumés & Corpus",
    unitLabel: "résumés créés",
    getValue: (m) => m.summariesCreated,
    tiers: [
      {
        name: "Première Fiche",
        target: 2,
        rarity: "bronze",
        xpBonus: 35,
        desc: "Produire 2 résumés structurés.",
      },
      {
        name: "Greffier des Objectifs",
        target: 8,
        rarity: "argent",
        xpBonus: 80,
        desc: "Assembler 8 résumés de cours.",
      },
      {
        name: "Architecte de Polycopiés",
        target: 20,
        rarity: "or",
        xpBonus: 170,
        desc: "Constituer un corpus de 20 résumés.",
      },
      {
        name: "Conservateur Clinique",
        target: 50,
        rarity: "platine",
        xpBonus: 340,
        desc: "Bâtir 50 fiches de référence.",
      },
      {
        name: "Encyclopédiste DawJang",
        target: 120,
        rarity: "obsidienne",
        xpBonus: 640,
        desc: "Édifier une bibliothèque de 120 synthèses.",
      },
      {
        name: "Grand Compendium",
        target: 250,
        rarity: "celeste",
        xpBonus: 1200,
        desc: "Réunir 250 résumés de niveau faculté.",
      },
    ],
  },
  {
    category: "polyvalence",
    categoryLabel: "Polyvalence & Cours",
    unitLabel: "cours et disciplines indexés",
    getValue: (m) => m.coursesAdded + m.subjectsExplored.length,
    tiers: [
      {
        name: "Premier Polycopié",
        target: 2,
        rarity: "bronze",
        xpBonus: 35,
        desc: "Indexer vos 2 premiers supports ou disciplines.",
      },
      {
        name: "Curieux des Pôles",
        target: 6,
        rarity: "argent",
        xpBonus: 85,
        desc: "Couvrir 6 cours et disciplines distincts.",
      },
      {
        name: "Esprit Transversal",
        target: 14,
        rarity: "or",
        xpBonus: 180,
        desc: "Croiser 14 supports à travers les matières.",
      },
      {
        name: "Clinique Globale",
        target: 28,
        rarity: "platine",
        xpBonus: 340,
        desc: "Construire un corpus de 28 cours et spécialités.",
      },
      {
        name: "Érudit Universel",
        target: 50,
        rarity: "obsidienne",
        xpBonus: 620,
        desc: "Maîtriser un programme de 50 unités.",
      },
      {
        name: "Maître des Disciplines",
        target: 90,
        rarity: "celeste",
        xpBonus: 1150,
        desc: "Couvrir 90 cours et pôles médicaux.",
      },
    ],
  },
  {
    category: "pantheon",
    categoryLabel: "Ascension & Prestige",
    unitLabel: "XP cumulés",
    getValue: (_m, totalXp) => totalXp,
    tiers: [
      {
        name: "Éveil du Dragonnet",
        target: 1000,
        rarity: "bronze",
        xpBonus: 60,
        desc: "Franchir le cap des 1 000 XP méritocratiques.",
      },
      {
        name: "Envol de la Wyverne",
        target: 5000,
        rarity: "argent",
        xpBonus: 140,
        desc: "Atteindre 5 000 XP cumulés.",
      },
      {
        name: "Sceau de l'Érudit",
        target: 18000,
        rarity: "or",
        xpBonus: 300,
        desc: "Cumuler 18 000 XP d'étude réelle.",
      },
      {
        name: "Couronne Impériale",
        target: 55000,
        rarity: "platine",
        xpBonus: 600,
        desc: "Atteindre 55 000 XP de rigueur constante.",
      },
      {
        name: "Ascension Céleste",
        target: 140000,
        rarity: "obsidienne",
        xpBonus: 1100,
        desc: "Dépasser les 140 000 XP académiques.",
      },
      {
        name: "Souverain DawJang",
        target: 300000,
        rarity: "celeste",
        xpBonus: 2500,
        desc: "Atteindre le sommet absolu des 300 000 XP.",
      },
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

export function buildHundredBadgesCatalog(
  legacyMetrics?: Partial<RealStudyMetrics> & { totalXp?: number }
): AcademicBadge[] {
  const m: RealStudyMetrics = {
    ...DEFAULT_METRICS,
    ...(legacyMetrics || {}),
    subjectsExplored: Array.isArray(legacyMetrics?.subjectsExplored)
      ? legacyMetrics!.subjectsExplored
      : [],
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

export const normalizeUserStats = (
  raw?: Partial<UserStatsState> | null
): UserStatsState => {
  const src = raw && typeof raw === "object" ? raw : {};
  const xp = Math.max(0, toFiniteNumber(src.xp ?? src.totalXp, 0));
  const rank = resolveRankForXp(xp);
  const todayKey = getTodayKey();

  const rawMetrics = (
    src.metrics && typeof src.metrics === "object" ? src.metrics : {}
  ) as Partial<RealStudyMetrics>;
  const metrics: RealStudyMetrics = {
    ...DEFAULT_METRICS,
    ...rawMetrics,
    subjectsExplored: Array.isArray(rawMetrics.subjectsExplored)
      ? rawMetrics.subjectsExplored
      : [],
    dailyActivityLog:
      rawMetrics.dailyActivityLog && typeof rawMetrics.dailyActivityLog === "object"
        ? { ...rawMetrics.dailyActivityLog }
        : {},
  };

  const rawBudget = src.dailyBudget as DailyBudgetState | undefined;
  const dailyBudget: DailyBudgetState =
    rawBudget && rawBudget.dateKey === todayKey
      ? {
          dateKey: todayKey,
          xpEarnedToday: Math.max(0, toFiniteNumber(rawBudget.xpEarnedToday, 0)),
          counts:
            rawBudget.counts && typeof rawBudget.counts === "object"
              ? rawBudget.counts
              : {},
        }
      : createFreshDailyBudget();

  if (
    metrics.lastStudyDate &&
    metrics.lastStudyDate !== todayKey &&
    metrics.lastStudyDate !== getYesterdayKey()
  ) {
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
    daysRemaining: Math.max(
      0,
      toFiniteNumber(src.daysRemaining, DEFAULT_USER_STATS.daysRemaining)
    ),
    metrics,
    dailyBudget,
    unlockedBadgeIds: Array.isArray(src.unlockedBadgeIds) ? src.unlockedBadgeIds : [],
    unlockedBadgeDates:
      src.unlockedBadgeDates && typeof src.unlockedBadgeDates === "object"
        ? src.unlockedBadgeDates
        : {},
    pinnedBadgeIds: Array.isArray(src.pinnedBadgeIds)
      ? src.pinnedBadgeIds.slice(0, 5)
      : [],
    comboByScope:
      src.comboByScope && typeof src.comboByScope === "object"
        ? { ...src.comboByScope }
        : {},
  };
};
