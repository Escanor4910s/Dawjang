export type QuestionArchetype =
  | 'election'
  | 'censure'
  | 'complement_multiple'
  | 'groupage'
  | 'jumelage'
  | 'association'
  | 'cas_clinique'
  | 'election_censure'; // alias historique conservé uniquement pour lecture rétrocompatible

export type CognitiveTier = 'ancrage' | 'mecanismes' | 'discernement';

export type OptionLetter = 'A' | 'B' | 'C' | 'D' | 'E';

export type SubjectFamily =
  | 'clinique'
  | 'biologie_fondamentale'
  | 'morphologie_anatomie'
  | 'pharmacologie_toxicologie'
  | 'sante_publique';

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
  numeral: '1' | '2' | '3' | '4' | '5' | 'I' | 'II' | 'III' | 'IV' | 'V';
  num?: number;
  text: string;
  isTrue?: boolean;
}

export interface JumelagePayload {
  statementOne: string;
  connector: 'PARCE QUE' | 'D’OÙ' | 'ALORS QUE';
  statementTwo: string;
}

export interface ClinicalCasePayload {
  caseId: string;
  caseTitle: string;
  family: SubjectFamily;
  mode: 'isole' | 'progressif';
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
}

export type CognitiveErrorCause =
  | 'notion_inconnue'
  | 'enonce_mal_lu'
  | 'hesitation_2'
  | 'changement_avis'
  | 'devine';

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
  clinicalHint?: string | null;
  pivotClues?: string[];
  r2cUnacceptable?: boolean;
  originFingerprint?: string;
  chapterIndex?: number;
}

export interface CourseChapterBlock {
  id: string;
  index: number;
  title: string;
  content: string;
  wordCount: number;
  factDensity: number;
  maxQuestions: number;
}

export interface CourseSourceItem {
  id: string;
  title: string;
  cleanRootName: string;
  content: string;
  sourceType: 'library' | 'upload' | 'text' | 'annales';
  wordCount: number;
  subject?: string;
  updatedAt?: string;
  code?: string;
  chapters?: CourseChapterBlock[];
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
}
