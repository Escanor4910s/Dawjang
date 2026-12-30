export type QuestionArchetype =
  | "election"
  | "censure"
  | "complement_multiple"
  | "groupage"
  | "jumelage"
  | "association"
  | "cas_clinique"
  | "cas_applique"
  | "election_censure"; // alias historique conservé pour lecture rétrocompatible

export type QcmModeV2 = "entrainement" | "concours";

export type CognitiveTier = "ancrage" | "mecanismes" | "discernement";

export type OptionLetter = "A" | "B" | "C" | "D" | "E";

export type SubjectFamily =
  | "universal"
  | "clinique"
  | "biologie_fondamentale"
  | "morphologie_anatomie"
  | "pharmacologie_toxicologie"
  | "sante_publique"
  | "droit_gouvernance"
  | "sciences_ingenierie"
  | "economie_gestion"
  | "lettres_sciences_humaines";

export type AtomRole =
  | "definition_seuil"
  | "mecanisme_causal"
  | "differentiel_comparaison"
  | "exception_piege"
  | "procedure_decision"
  | "classification_association";

export type CognitiveAngle =
  | "seuil_borne"
  | "causalite_mecanisme"
  | "differentiel_piege"
  | "exception_limite"
  | "application_situation"
  | "synthese_croisee";

export interface DomainProfileV2 {
  adapterId:
    | "universal"
    | "health_sciences"
    | "law_governance"
    | "stem_quantitative"
    | "economics_management"
    | "humanities_social";
  disciplineLabel: string;
  caseScenarioLabel: string;
  evaluatorPersona: string;
  numericUnitHints: string[];
}

export interface CourseDocumentUnit {
  unitIndex: number;
  kind: "slide" | "page" | "section";
  label: string;
  heading?: string;
  text: string;
  wordCount: number;
}

export interface KnowledgeAtom {
  atomId: string;
  segmentId: string;
  role: AtomRole;
  concept: string;
  coreFact: string;
  criticalDetail?: string;
  confusableWith?: string[];
  unitIndex?: number;
  verbatimQuote: string;
}

export interface MatchingColumnItem {
  id: string;
  text: string;
}

export interface MatchingColumnsPayload {
  leftColumnTitle: string;
  rightColumnTitle: string;
  leftItems: MatchingColumnItem[];
  rightItems: MatchingColumnItem[];
}

export interface GroupageStatement {
  numeral: "1" | "2" | "3" | "4" | "5" | "I" | "II" | "III" | "IV" | "V";
  num?: number;
  text: string;
  isTrue?: boolean;
}

export interface JumelagePayload {
  statementOne: string;
  connector: "PARCE QUE" | "D’OÙ" | "ALORS QUE";
  statementTwo: string;
}

export interface ClinicalCasePayload {
  caseId: string;
  caseTitle: string;
  family: SubjectFamily;
  mode: "isole" | "progressif";
  stepIndex: number;
  totalSteps: number;
  stepLabel: string;
  initialVignette?: string;
  progressiveReveal?: string;
}

export interface QuizOption {
  letter: OptionLetter;
  text: string;
  rationale?: string;
}

export interface SourceAnchor {
  pageOrSlide?: string;
  exactQuote: string;
  segmentId?: string;
  unitIndex?: number;
  unitLabel?: string;
  atomIds?: string[];
}

export type CognitiveErrorCause =
  | "notion_inconnue"
  | "enonce_mal_lu"
  | "hesitation_2"
  | "changement_avis"
  | "devine";

export interface QuizQuestion {
  id: string;
  index: number;
  archetype: QuestionArchetype;
  cognitiveTier: CognitiveTier;
  stem: string;
  conceptTag: string;
  matchingColumns?: MatchingColumnsPayload | null;
  groupageStatements?: GroupageStatement[] | null;
  jumelageData?: JumelagePayload | null;
  clinicalCase?: ClinicalCasePayload | null;
  options: QuizOption[];
  correctLetter: OptionLetter;
  correctLetters?: OptionLetter[];
  globalExplanation: string;
  courseExcerpt?: string;
  sourceAnchor?: SourceAnchor | null;
  sourceRef?: { page: number; quote: string; label?: string } | null;
  clinicalHint?: string | null;
  pivotClues?: string[];
  r2cUnacceptable?: boolean;
  originFingerprint?: string;
  chapterIndex?: number;
  /** Métadonnées moteur QCM v2 universel */
  segmentId?: string;
  atomIds?: string[];
  cognitiveAngle?: CognitiveAngle;
  rigorScore?: number;
}

export interface CourseChapterBlock {
  id: string;
  index: number;
  title: string;
  content: string;
  wordCount: number;
  factDensity: number;
  maxQuestions: number;
  /** Champs v2 persistés (prêts pour la sidebar PowerPoint/PDF & cache puces) */
  segmentId?: string;
  thematicSummary?: string;
  contentHash?: string;
  sourceRange?: {
    kind: "slide" | "page" | "section";
    startUnit: number;
    endUnit: number;
  };
  recommendedInitialCount?: 5 | 7 | 10;
  atoms?: KnowledgeAtom[];
}

export interface CourseSourceItem {
  id: string;
  title: string;
  cleanRootName: string;
  content: string;
  sourceType: "library" | "upload" | "text" | "annales";
  wordCount: number;
  subject?: string;
  updatedAt?: string;
  code?: string;
  chapters?: CourseChapterBlock[];
  /** Manifeste v2 persisté (unités slides/pages + hash stable + profil disciplinaire) */
  courseHash?: string;
  domainProfile?: DomainProfileV2;
  documentUnits?: CourseDocumentUnit[];
  segmentsHydrated?: boolean;
  /** URL Blob en session pour afficher le PDF original synchronisé page par page */
  sourceFileUrl?: string;
  sourceFileMime?: string;
}

export interface UserQuestionAnswerState {
  picked: OptionLetter | null;
  pickedLetters?: OptionLetter[];
  validated: boolean;
  isCorrect: boolean;
  discordanceScore?: number;
  errorCause?: CognitiveErrorCause;
  hintUsed?: boolean;
  skippedOnFinish?: boolean;
}

export interface QuizSeriesSession {
  id: string;
  courseRootTitle: string;
  seriesNumber: number;
  displayTitle: string;
  createdAt: string;
  archetypes: QuestionArchetype[];
  cognitiveTier: CognitiveTier;
  questions: QuizQuestion[];
  userAnswers?: Record<string, UserQuestionAnswerState>;
  examTimeLimitSec?: number | null;
  /** @deprecated Conservé optionnel uniquement pour compatibilité de lecture avant refonte UI */
  isFacultyExamPreset?: boolean;
  isCompetitionLevel?: boolean;
  isFsrsReviewSession?: boolean;
  trainingChapterIndex?: number;
  trainingTotalChapters?: number;
  trainingSourceCourseId?: string;
  chapterTitle?: string;
  folderName?: string;
  resetAt?: number;
  /** IDs des questions déjà récompensées en XP/combo (anti-farming sur Réessayer / Refaire à zéro) */
  rewardedQuestionIds?: string[];
  /** Empêche le double octroi du bonus de fin de série après Refaire à zéro */
  seriesRewarded?: boolean;
  /** Ancrage moteur QCM v2 (survit au changement d'ID temporaire après upload) */
  courseHash?: string;
  segmentId?: string;
  domainLabel?: string;
  engineVersion?: "qcm-v2-universal";
  avgRigorScore?: number;
  /** Métadonnées QCM v3 Track, Multi-Couvertures (C1..CN) & Reprise opt-in */
  trackId?: string;
  trackSessionId?: string;
  cycleNumber?: number;
  sessionNumber?: number;
  sessionKind?: "inedite" | "rattrapage_erreurs" | "mixte_demande" | "concours";
  traversalOrder?: "progressive" | "reverse" | "random";
  coverageBeforePct?: number;
  coverageAfterPct?: number;
  badgeUnlockedNow?: boolean;
  pendingMissedCount?: number;
  injectedMissedCount?: number;
}
