// src/lib/smart-flashcards/types.ts
// Schéma strict Smart Flashcards v2 (FSRS-6 + Polymorphe + Rem-compatible, zéro donnée démo)

import type { SmartDeckSection } from "./courseOutline";

export type SmartQuestionModality =
  | "multiple_choice"
  | "word_bank"
  | "categorize"
  | "matching"
  | "true_false"
  | "fill_blank"
  | "open_question"
  | "read_understand";

export type SmartLearningEngineMode = "fluid" | "spaced_repetition";

export type SmartSortStrategy =
  | "chronological_course"
  | "due_first"
  | "weakest_first"
  | "random";

export type SmartEvalState = "idle" | "correct" | "partial" | "incorrect";

export type SmartSourceType = "text" | "course" | "summary_rem" | "flashcard_deck";

export type FsrsCardState = 0 | 1 | 2 | 3; // 0: New, 1: Learning, 2: Review, 3: Relearning
export type FsrsRating = 1 | 2 | 3 | 4; // 1: Again, 2: Hard, 3: Good, 4: Easy
export type SmartConfidenceLevel = "guess" | "unsure" | "confident";

export interface SmartMcqOption {
  id: "A" | "B" | "C" | "D";
  text: string;
  isStatementTrue: boolean;
}

export interface SmartMcqData {
  mode: "exact" | "censure";
  question: string;
  options: SmartMcqOption[];
  targetIds: Array<"A" | "B" | "C" | "D">;
}

export interface SmartTrueFalseData {
  statement: string;
  isTrue: boolean;
}

export interface SmartClozeData {
  sentenceBefore: string;
  missingTerm: string;
  acceptedAliases: string[];
  sentenceMiddle: string;
  secondMissingTerm: string | null;
  secondAcceptedAliases: string[];
  sentenceAfter: string;
  distractors: string[];
}

export interface SmartCategorizeData {
  instruction: string;
  categoryA: string;
  categoryB: string;
  items: Array<{ id: string; label: string; target: "A" | "B" }>;
}

export interface SmartMatchingData {
  instruction: string;
  pairs: Array<{ id: string; left: string; right: string }>;
}

export interface SmartOpenCriterion {
  id: string;
  label: string;
  keywords: string[];
}

export interface SmartDeepDive {
  expectedSummary: string;
  coreExplanation: string;
  distinctionOrCounterExample: string;
  commonPitfall: string;
  causalChainProTip: string;
  shortWhyWrong?: string;
  sourceRef?: { page: number; quote: string; label?: string } | null;
}

export interface SmartCardVariants {
  level1Prompt: string;
  level2Prompt: string;
  level3Prompt: string;
}

export interface SmartCard {
  id: string;
  deckId?: string;
  sectionId?: string | null;
  sourceUnitIds?: string[];
  position: number;
  subjectTag: string;
  courseSection: string;
  objectiveTitle: string;
  remNodeId?: string | null;
  customTags: string[];
  difficulty: 1 | 2 | 3;
  prompt: string;
  answer: string;
  shortWhyWrong?: string;
  hint: string;
  keywords: string[];
  variants: SmartCardVariants;
  mcq: SmartMcqData | null;
  trueFalse: SmartTrueFalseData | null;
  cloze: SmartClozeData | null;
  categorize: SmartCategorizeData | null;
  matching: SmartMatchingData | null;
  openCriteria: SmartOpenCriterion[];
  deepDive: SmartDeepDive;
  sourceRef?: { page: number; quote: string; label?: string } | null;
  availableModalities: SmartQuestionModality[];
  createdAt: number;
  updatedAt: number;
}

export interface SmartCardProgress {
  cardId: string;
  deckId: string;
  // État FSRS-6
  fsrsState: FsrsCardState;
  stability: number;
  fsrsDifficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  dueAt: number; // timestamp ms
  lastReviewAt: number | null;
  // Mémoire polymorphe & escalade
  usedModalities: SmartQuestionModality[];
  lastModality: SmartQuestionModality | null;
  currentTier: 1 | 2 | 3;
  timesCorrect: number;
  timesFailed: number;
  updatedAt: number;
}

export interface SmartDeckSourceFileMeta {
  fileName: string;
  mimeType: string;
  isPdf: boolean;
}

export interface SmartDeck {
  id: string;
  userId?: string;
  lessonKey: string;
  title: string;
  subjectTag: string;
  sourceType: SmartSourceType;
  sourceCourseId?: string | null;
  sourceSummaryId?: string | null;
  sections: SmartDeckSection[];
  excludedPrompts: string[];
  sourceFileMeta?: SmartDeckSourceFileMeta | null;
  sessionsCompleted: number;
  averageMastery: number;
  lastStudiedAt: number | null;
  createdAt: number;
  updatedAt: number;
  isEphemeralDemo?: boolean;
  cards: SmartCard[];
  progress: Record<string, SmartCardProgress>;
}

export interface SmartFlashcardConfig {
  cardsPerCycle: number;
  maxMovesPerCard: 1 | 2 | 3;
  engineMode: SmartLearningEngineMode;
  sortBy: SmartSortStrategy;
  enabledModalities: SmartQuestionModality[];
  masteryLoop: boolean;
  fuzzyTolerance: boolean;
  swapQuestionAnswer: boolean;
  soundEffects: boolean;
  difficultyEscalation: boolean;
  confidenceMode: boolean;
  desiredRetention: number;
}

export interface SmartSessionStep {
  stepKey: string;
  card: SmartCard;
  modality: SmartQuestionModality;
  activeTier: 1 | 2 | 3;
  effectivePrompt: string;
  previousModality?: SmartQuestionModality;
  isRemediationPass: boolean;
  attemptPass: number;
}

export interface SmartSessionLog {
  cardId: string;
  courseSection: string;
  prompt: string;
  modality: SmartQuestionModality;
  status: "correct" | "partial" | "incorrect";
  movesUsed: number;
  hintUsed: boolean;
  wasRemediation: boolean;
  confidence?: SmartConfidenceLevel | null;
  convictionError?: boolean;
  responseTimeMs?: number;
  nextDueAt: number;
  scheduledDays: number;
}

export interface SmartReviewLogEntry {
  id: string;
  cardId: string;
  deckId: string;
  rating: FsrsRating;
  outcomeStatus: "correct" | "partial" | "incorrect";
  modality: SmartQuestionModality;
  confidence: SmartConfidenceLevel | null;
  convictionError: boolean;
  responseTimeMs: number;
  hintUsed: boolean;
  wasRemediation: boolean;
  stabilityBefore: number;
  stabilityAfter: number;
  scheduledDays: number;
  reviewedAt: number;
}

export interface SmartQuotaInfo {
  plan: "gratuit" | "premium" | "pro" | "admin";
  remainingDay: number;
  remainingMonth: number;
  dailyLimit: number;
  monthlyLimit: number;
  maxCardsPerDeck: number;
}

export interface SmartCardEditablePatch {
  prompt?: string;
  answer?: string;
  hint?: string;
  courseSection?: string;
  customTags?: string[];
  deepDive?: Partial<SmartDeepDive>;
}

export const DEFAULT_SMART_CONFIG: SmartFlashcardConfig = {
  cardsPerCycle: 8,
  maxMovesPerCard: 2,
  engineMode: "fluid",
  sortBy: "chronological_course",
  enabledModalities: [
    "multiple_choice",
    "word_bank",
    "categorize",
    "matching",
  ],
  masteryLoop: true,
  fuzzyTolerance: true,
  swapQuestionAnswer: false,
  soundEffects: true,
  difficultyEscalation: true,
  confidenceMode: false,
  desiredRetention: 0.9,
};

export const ALL_SMART_MODALITIES: SmartQuestionModality[] = [
  "multiple_choice",
  "word_bank",
  "categorize",
  "matching",
  "true_false",
  "fill_blank",
  "open_question",
  "read_understand",
];

export const MODALITY_METADATA: Array<{
  id: SmartQuestionModality;
  label: string;
  shortLabel: string;
  defaultEnabled: boolean;
  description: string;
}> = [
  {
    id: "multiple_choice",
    label: "Choix multiple & Censure",
    shortLabel: "QCM",
    defaultEnabled: true,
    description: "1 à 3 propositions exactes ou fausses à identifier.",
  },
  {
    id: "word_bank",
    label: "Choix en blanc",
    shortLabel: "Banque",
    defaultEnabled: true,
    description: "Compléter 1 ou 2 emplacements depuis la banque de termes.",
  },
  {
    id: "categorize",
    label: "Classer A / B",
    shortLabel: "Classer",
    defaultEnabled: true,
    description: "Trier 4 notions dans 2 catégories réelles du cours.",
  },
  {
    id: "matching",
    label: "Correspondance",
    shortLabel: "Associer",
    defaultEnabled: true,
    description: "Relier des paires conceptuelles dérangées aléatoirement.",
  },
  {
    id: "true_false",
    label: "Vrai ou faux",
    shortLabel: "Vrai/Faux",
    defaultEnabled: false,
    description: "Repérer une nuance ou un piège d'examen.",
  },
  {
    id: "fill_blank",
    label: "Remplir le vide",
    shortLabel: "Saisie",
    defaultEnabled: false,
    description: "Saisir le terme exact au clavier avec tolérance intelligente.",
  },
  {
    id: "open_question",
    label: "Question ouverte",
    shortLabel: "Ouverte",
    defaultEnabled: false,
    description: "Rédiger une réponse évaluée par critères clés vérifiables.",
  },
  {
    id: "read_understand",
    label: "Lire et comprendre",
    shortLabel: "Recto-verso",
    defaultEnabled: false,
    description: "Rappel actif recto-verso avec notation FSRS-6 directe.",
  },
];
