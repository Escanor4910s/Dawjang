// src/lib/flashcards/types.ts
import type { Fsrs6State, SrsRating } from "./fsrs";

export type { Fsrs6State, SrsRating };

export type RemCardKind =
  | "concept"
  | "descriptor"
  | "multi_set"
  | "multi_list"
  | "cloze"
  | "qa"
  | "qcm_error"
  // ── Modalités actives v4 / v5 / v6 ──
  | "cloze_type"
  | "versus_match"
  | "token_builder"
  | "triage_binary"
  | "causal_chain"
  | "micro_case"
  | "match_pairs"
  | "spot_the_error"
  | "clue_ladder";

export type FlashcardOriginMode =
  | "rem_summary"
  | "objectives"
  | "relevance"
  | "annales"
  | "qcm_error"
  | "manual";

export type CardDirection = "forward" | "backward" | "bidirectional";

export interface RemAnchor {
  remPath: string[];
  sectionId: string;
  sectionTitle: string;
  /** Clé canonique du Track v5 (ex. "ch:chap-1", "obj:obj-2", "trap:duels", "qcm:mutated"), persistée via section_id */
  trackKey?: string;
  sourceSummaryId?: string;
  sourceRemId?: string;
  sourceQuote: string;
  sourcePage?: number;
  sourceRef?: { page: number; quote: string; label?: string };
  groundingScore?: number;
}

export interface RemListItem {
  id: string;
  text: string;
  subItems?: string[];
  missedCount?: number;
}

export interface ClozeTypeBlank {
  index: number;
  answer: string;
  acceptedSynonyms?: string[];
  hint?: string;
  /**
   * Effacement progressif piloté automatiquement par FSRS-6 (adaptiveRigor.ts) :
   *  - 1 : masqué dès l'encodage (1re révision)
   *  - 2 : masqué en consolidation (reps >= 1)
   *  - 3 : masqué en maîtrise / pré-examen (reps >= 3 ou stabilité >= 7 j)
   */
  revealLevel?: 1 | 2 | 3;
}

export interface CausalChainStep {
  id: string;
  label: string;
  /** Exactement 1 maillon caché dans la chaîne */
  isHidden?: boolean;
}

export interface CausalChainPayload {
  /** 3 à 4 maillons ordonnés : Déclencheur -> Mécanisme -> Conséquence -> Effet */
  steps: CausalChainStep[];
  acceptedSynonyms?: string[];
  /** 2 à 3 leurres tirés d'autres mécanismes du MÊME cours */
  distractors: string[];
  /** Explication concise du lien de causalité entre le maillon précédent et le suivant */
  mechanismNote: string;
}

export interface MicroCasePayload {
  /** Situation concrète en 2 phrases max, fondée uniquement sur les critères du cours */
  vignette: string;
  /** Question sèche de décision (ex: "Conduite immédiate ?", "Qualification applicable ?") */
  prompt: string;
  /** 4 options serrées de même longueur issues du cours (A..D) */
  options: Array<{
    id: string;
    label: "A" | "B" | "C" | "D";
    text: string;
    isCorrect: boolean;
  }>;
  /** Réponse courte canonique (utilisée lors du rappel libre en consolidation/maîtrise) */
  shortAnswer: string;
  acceptedSynonyms?: string[];
  rationale: string;
}

export interface VersusMatchPayload {
  leftLabel: string;
  rightLabel: string;
  allowBoth?: boolean;
  traits: Array<{
    id: string;
    text: string;
    correctSide: "left" | "right" | "both";
    why?: string;
  }>;
}

export interface TokenBuilderPayload {
  instruction: string;
  mode: "ordered" | "select_valid";
  correctTokens: string[];
  distractorTokens: string[];
}

export interface TriageBinaryPayload {
  statement: string;
  positiveLabel: string;
  negativeLabel: string;
  isPositive: boolean;
  justification: string;
}

export interface MatchPairsPayload {
  instruction: string;
  /** 3 ou 4 paires exactement */
  pairs: Array<{
    id: string;
    left: string;
    right: string;
  }>;
}

export interface SpotTheErrorPayload {
  /** Contexte court facultatif (ex: "Prise en charge de l'hémophilie A") */
  contextLabel?: string;
  /** 3 ou 4 segments formant ensemble une règle complète ; EXACTEMENT 1 segment a isError: true */
  segments: Array<{
    id: string;
    text: string;
    isError: boolean;
  }>;
  /** Texte exact qui remplace le segment erroné */
  correction: string;
  /** Explication concise (<= 180 car.) */
  explanation: string;
}

export interface ClueLadderPayload {
  /** 3 indices ordonnés du plus subtil (0) au plus évident (2) */
  clues: [string, string, string];
  /** Réponse courte exacte à deviner */
  answer: string;
  acceptedSynonyms?: string[];
  /** 3 distracteurs intra-cours (utilisés si l'étudiant affiche les choix A-D) */
  distractors: string[];
  /** Synthèse courte affichée après résolution */
  takeaway: string;
}

export interface InteractiveCardPayload {
  clozeType?: {
    /** Phrase contenant {{1}}, {{2}}, {{3}} là où l'étudiant doit saisir */
    sentenceWithSlots: string;
    blanks: ClozeTypeBlank[];
  };
  versusMatch?: VersusMatchPayload;
  tokenBuilder?: TokenBuilderPayload;
  triageBinary?: TriageBinaryPayload;
  causalChain?: CausalChainPayload;
  microCase?: MicroCasePayload;
  matchPairs?: MatchPairsPayload;
  spotTheError?: SpotTheErrorPayload;
  clueLadder?: ClueLadderPayload;
}

export interface QcmPropositionItem {
  label: string;
  text: string;
  isCorrect: boolean;
}

export interface QcmErrorPayload {
  deckId: string;
  questionId: string;
  qcmType: "multiple" | "jumelage" | "association" | "single";
  propositions: QcmPropositionItem[];
  explanation: string;
}

export interface RemCardContent {
  front: string;
  backSummary: string;
  backItems: RemListItem[];
  clozeTemplate?: string;
  examTrap?: string;
  qcm?: QcmErrorPayload;
  interactive?: InteractiveCardPayload;
}

export interface RemFlashcardV3 {
  id: string;
  userId?: string;
  courseId: string;
  lessonTitle: string;
  subject: string;
  nodeName: string;

  kind: RemCardKind;
  originMode: FlashcardOriginMode;
  direction: CardDirection;
  importance: 1 | 2 | 3 | 4 | 5;

  anchor: RemAnchor;
  content: RemCardContent;
  fsrs: Fsrs6State;

  contentHash: string;
  generator: "rem_compiler" | "ai_v3" | "manual" | "qcm";
  schemaVersion: 3;

  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;

  // Champs miroirs calculés (compatibilité Paramètres / Gamification / Export)
  intervalDays: number;
  repetitionCount: number;
  status: "new" | "learning" | "mastered";
}

// ── Contrat de pont avec summary-compiler (rem-v2-universal / rem-v3-dual) ──
export interface CompiledRemDescriptor {
  label: string;
  summary: string;
  bullets?: string[];
  isOrdered?: boolean;
  importance?: number;
  examTrap?: string;
  sourceQuote?: string;
}

export interface CompiledRemItem {
  remId: string;
  concept: string;
  definition?: string;
  descriptors?: CompiledRemDescriptor[];
  examTrap?: string;
  sourceQuote?: string;
  importance?: number;
}

export interface CompiledRemSection {
  sectionId: string;
  sectionTitle: string;
  rems: CompiledRemItem[];
}

export interface CompiledRemInput {
  summaryId: string;
  courseId: string;
  courseTitle: string;
  subject: string;
  sections: CompiledRemSection[];
}

export interface CourseSectionMeta {
  sectionId: string;
  sectionTitle: string;
  chars: number;
}

/** Section macro-pédagogique renvoyée par la lecture rapide IA (universelle, 100 % du cours) */
export interface AdaptiveOutlinePart {
  partId: string;
  pillarIndex: 1 | 2 | 3 | 4;
  title: string;
  /** Sous-thèmes réels présents dans cette partie (ex: ["Définitions", "Épidémiologie", "Physiopathologie"]) */
  subtopics: string[];
  /** Bornes exactes dans le texte du cours (couverture continue 0 -> text.length) */
  startChar: number;
  endChar: number;
  coveragePct: number;
  /** Budget de flashcards estimé selon la densité réelle en notions de cette partie */
  minCards: number;
  recommendedCards: number;
  maxCards: number;
}

export interface AdaptiveCourseOutline {
  detectedDiscipline: string;
  objectives: string[];
  parts: AdaptiveOutlinePart[];
  totalRecommendedCards: number;
  source: "ai_fast_outline" | "universal_heuristic";
}

export interface FlashcardSourceCourse {
  id: string;
  title: string;
  subject?: string;
  content: string;
}

// ── CourseBlueprintV5 : 1 Angle = 1 Unité de ciblage = 1 Track propre ──

export interface BlueprintChapter {
  id: string; // ex: "chap-1" -> trackKey = "ch:chap-1"
  index: number;
  title: string; // Vrai titre du grand chapitre du cours
  subtopics: string[]; // Sous-parties réelles incluses dans ce chapitre
  startChar: number;
  endChar: number;
  coveragePct: number;
  minCards: number;
  recommendedCards: number;
  maxRealisticCards: number;
}

export type ObjectiveSourceKind = "professor" | "ai_deduced" | "student_manual";

export interface BlueprintObjective {
  id: string; // ex: "obj-1" -> trackKey = "obj:obj-1"
  index: number;
  label: string; // Intitulé exact de l'objectif
  source: ObjectiveSourceKind;
  /** Plages de texte du cours qui répondent directement à cet objectif */
  matchedRanges: Array<{ startChar: number; endChar: number }>;
  minCards: number;
  recommendedCards: number;
  maxRealisticCards: number;
}

export type TrapLensCategory = "duels" | "thresholds" | "exceptions" | "decisions";

export interface BlueprintTrapLens {
  id: string; // ex: "duels" -> trackKey = "trap:duels"
  category: TrapLensCategory;
  title: string; // ex: "Duels & Différentiels (A vs B)"
  /** Aperçus concrets réels extraits de CE cours */
  previews: string[];
  preferredKind: "versus_match" | "cloze_type" | "triage_binary" | "token_builder";
  matchedRanges: Array<{ startChar: number; endChar: number }>;
  minCards: number;
  recommendedCards: number;
  maxRealisticCards: number;
}

export interface CourseBlueprintV5 {
  version: 5;
  courseHash: string;
  detectedDiscipline: string;
  /** Vrais grands chapitres du cours (pour Parcours Intégral) */
  chapters: BlueprintChapter[];
  /** true uniquement si des objectifs étaient réellement rédigés dans le support */
  hasExplicitObjectives: boolean;
  /** Objectifs explicites du prof, ou déduits ensuite */
  objectives: BlueprintObjective[];
  /** Lentilles de friction réelles détectées dans le cours (pour Pièges & Différentiels) */
  trapLenses: BlueprintTrapLens[];
  source: "ai_blueprint" | "local_fallback";
}

export interface TargetTrackProgress {
  trackKey: string;
  createdCount: number;
  masteredCount: number;
  recommendedCount: number;
  pct: number;
  status: "untouched" | "in_progress" | "covered";
}

export interface GenerationTargetPayload {
  trackKey: string;
  title: string;
  hints: string[];
  ranges: Array<{ startChar: number; endChar: number }>;
  weightPct: number;
}

// Alias de compatibilité ascendante
export type CalibratedFlashcard = RemFlashcardV3;
export type CourseFlashcard = RemFlashcardV3;
