// src/lib/examenBlancEngine.ts
// ============================================================================
// MOTEUR DOCIMOLOGIQUE UNIVERSEL v3 — RAPIDE, HYBRIDE & ÉCONOME EN QUOTA
// - Indexation & analyse structurelle locale instantanée (< 15 ms, 0 jeton) :
//   isolation multi-disciplines (UE/EC), détection universelle des formats,
//   code de groupage, dossiers progressifs et attribution TF-IDF aux chapitres.
// - Enrichissement distant ciblé avec cache persistant IndexedDB : sollicité
//   uniquement sur les scans lacunaires ou sans corrélation lexicale directe.
// - Composition par blocs larges (jusqu'à 6 QCM/appel, parallélisme contrôlé x2)
//   avec sauvegarde progressive anti-perte et registre anti-répétition infini.
// ============================================================================
import { supabase } from "@/integrations/supabase/client";
import { getEdgeAccessToken } from "@/lib/edgeAuth";
import { get as idbGet, set as idbSet } from "idb-keyval";
import {
  EXAM_ITEM_FORMATS,
  validateReviewedExamBlock,
  type ExamItemFormat,
  type ExamValidation,
  type ReviewedExamBlock,
} from "../../supabase/functions/_shared/exam-validation";
import {
  apportionExamCounts,
  createExamDesign,
  extractExamYear,
  isTransversalChapterTitle,
  plannedOptionCount,
  type ExamDesign,
  type ObservedExamQuestion,
} from "../../supabase/functions/_shared/exam-design";
import {
  compareExamStyle,
  copiedExamStyleQuestions,
  examStyleQuestionsFromBlock,
  locateExamStyleSource,
  measureExamStyle,
  selectExamStyleReferences,
  styleExamples,
  type ExamStyleProfile,
  type ExamStyleQuestion,
  type ExamStyleReport,
} from "../../supabase/functions/_shared/exam-style";

export type { ExamDesign };
export { extractExamYear, isTransversalChapterTitle };

// Stubs neutres conservés pour rétrocompatibilité d'imports éventuels
export const VERIFIED_SCANNED_EXAMS_CORPUS: ReadonlyArray<never> = [] as unknown as readonly never[];
export const looksLikeUcadExamFileName = (_fileName: string): boolean => false;
export const lookupPreExtractedExamCorpus = (_fileName: string): string | null => null;
export const findPreExtractedUcadExam = (_fileName: string): null => null;

export const EXAMEN_BLANC_EDGE_FUNCTION = "dawjang-exam-ai";
export const EXAMEN_BLANC_EDGE_ENDPOINTS = ["dawjang-exam-ai"] as const;

export type EBFormat =
  | "CAS_CLINIQUE"
  | "ELECTION"
  | "CENSURE"
  | "GROUPAGE"
  | "JUMELAGE"
  | "ASSOCIATION"
  | "COMPLEMENT_MULTIPLE"
  | "QNS";

export const EB_FORMAT_LABELS: Record<EBFormat, string> = {
  CAS_CLINIQUE: "Dossier (énoncé commun à plusieurs questions)",
  ELECTION: "Élection (1 proposition exacte)",
  CENSURE: "Censure (1 proposition fausse / inexacte)",
  GROUPAGE: "Groupage (assertions numérotées et code de combinaisons)",
  JUMELAGE: "Jumelage (Cause à effet)",
  ASSOCIATION: "Association (Double colonne)",
  COMPLEMENT_MULTIPLE: "Complément multiple (Plusieurs réponses justes)",
  QNS: "Question rédactionnelle (QNS)",
};

export const EB_FORMAT_SHORT_LABELS: Record<EBFormat, string> = {
  CAS_CLINIQUE: "Dossier",
  ELECTION: "Élection",
  CENSURE: "Censure",
  GROUPAGE: "Groupage",
  JUMELAGE: "Jumelage",
  ASSOCIATION: "Association",
  COMPLEMENT_MULTIPLE: "Compl. Multiple",
  QNS: "QNS Rédactionnelle",
};

export interface EBLesson {
  id: string;
  title: string;
  cleanTitle: string;
  content: string;
  wordCount: number;
  sizeLabel: string;
  keywords: string[];
  discriminativePhrases: string[];
  headings: string[];
  relevance: number;
  duplicateOf?: string;
}

export interface EBAnnale {
  id: string;
  title: string;
  rawText: string;
  year: string;
  wordCount: number;
  sizeLabel: string;
}

export interface EBOption {
  letter: string;
  text: string;
}

export interface EBAssociationColumns {
  leftTitle: string;
  rightTitle: string;
  leftItems: Array<{ id: string; text: string }>;
  rightItems: Array<{ id: string; text: string }>;
}

export interface EBItem {
  id: string;
  number: number;
  format: EBFormat;
  lead?: string;
  stem: string;
  statements?: string[];
  groupageCodeHint?: string;
  associationColumns?: EBAssociationColumns;
  options: EBOption[];
  correct: string[];
  explanation: string;
  trapHighlight?: string;
  professorSyntaxNote?: string;
  sourceQuotes?: string[];
  lessonId?: string;
  lessonTitle?: string;
}

export interface EBBlock {
  id: string;
  kind: "CAS_CLINIQUE" | "STANDALONE";
  header?: string;
  vignette?: string;
  lessonIds: string[];
  reviewedBySecondModel?: boolean;
  validation?: ExamValidation;
  items: EBItem[];
}

export interface BlueprintSpec {
  id: string;
  kind: "CAS_CLINIQUE" | "STANDALONE";
  lessonIds: string[];
  formats: EBFormat[];
  targetItemCount?: number;
  optionCounts?: number[];
  groupageCode?: string;
}

export interface ExamAnalysisItem {
  examId: string;
  title: string;
  year: string;
  questionCount: number;
  caseCount: number;
  formatCounts: Partial<Record<EBFormat, number>>;
  lessonsUsed: string[];
  lessonQcmCounts: Record<
    string,
    {
      blocks: number;
      qcm: number;
      summary?: string;
      weak?: boolean;
      verbatimSamples?: string[];
    }
  >;
  summaryNotes?: string[];
  qualitativeStyleInsights?: string[];
  ignoredReason?: "OTHER_SUBJECT" | "DUPLICATE_EXAM";
  duplicateOfTitle?: string;
  audited: boolean;
  observedQuestions?: ObservedExamQuestion[];
  structureComplete?: boolean;
  usableInDesign?: boolean;
  aiRecovered?: boolean;
}

export interface LessonStat {
  lessonId: string;
  title: string;
  timesOut: number;
  examsAppeared: number;
  totalExams: number;
  totalQcm: number;
  percent: number | null;
  dominantFormats: EBFormat[];
  tracedAnnaleQuestions: number;
  professorVerbatimSamples?: string[];
  perExam: Array<{
    examId: string;
    examTitle: string;
    blocks: number;
    qcm: number;
    summary?: string;
    weak?: boolean;
  }>;
}

export function getObservedLessonFrequency(
  stat: Pick<LessonStat, "examsAppeared" | "totalExams">
): number | null {
  return stat.totalExams > 0 ? Math.round((100 * stat.examsAppeared) / stat.totalExams) : null;
}

export interface CognitiveExamFingerprint {
  bloomDistribution: {
    L1_recall: number;
    L2_comprehension: number;
    L3_application: number;
    L4_synthesis: number;
  };
  trapMechanisms: string[];
  dossierDynamics: string;
  optionHomogeneity: { medianWords: number; spreadRatio: number };
  localFormatConventions: string[];
  fewShotTrapSpecimens: string[];
}

export interface AtomicKnowledgeConcept {
  concept: string;
  criteria: string[];
  thresholds: string[];
  differentials: string[];
  exceptions: string[];
  causalLinks: string[];
}

export interface AtomicKnowledgeMatrix {
  lessonId: string;
  lessonTitle: string;
  contentHash: string;
  concepts: AtomicKnowledgeConcept[];
  compactPromptSummary: string;
  generatedByAi: boolean;
  updatedAt: number;
}

export interface ProfessorStyleProfile {
  usesClinicalCases: boolean;
  clinicalCaseRatio: number;
  avgItemsPerCase: number;
  preferredFormats: EBFormat[];
  detectedGroupageCode: string;
  detectedJumelageConnector: string;
  typicalStemPatterns?: string[];
  globalVerbatimSamples?: string[];
  professorSignatureSummary: string;
  qualitativeStyleInsights?: string[];
  measuredQuestions?: number;
  measuredProfile?: ExamStyleProfile;
  cognitiveFingerprint?: CognitiveExamFingerprint;
}

export interface FormatPerExamStat {
  format: EBFormat;
  totalCount: number;
  avgPerExam: number;
  avgPerExamRounded: number;
  avgWhenPresent: number;
  maxInSingleExam: number;
  maxExamTitle?: string;
  plannedInExamBlanc: number;
  isDominant: boolean;
  examsPresentCount: number;
  totalMeasuredExams: number;
  isRare: boolean;
  examOccurrences: Array<{ examTitle: string; year: string; count: number }>;
}

export interface CorpusAnalysis {
  subjectName: string;
  exams: ExamAnalysisItem[];
  minQcm: number;
  maxQcm: number;
  maxQcmExamTitle?: string;
  avgQcmPerExam: number;
  totalAnalyzedQcm: number;
  avgLessonsPerExam: number;
  quota: number;
  durationMin: number;
  formatDistribution: Partial<Record<EBFormat, number>>;
  formatPercentages?: Partial<Record<EBFormat, number>>;
  formatStatsPerExam?: FormatPerExamStat[];
  plannedExamFormatCounts?: Partial<Record<EBFormat, number>>;
  plannedExamTotalQcm?: number;
  lessonStats: LessonStat[];
  style: ProfessorStyleProfile;
  warnings: string[];
}

export interface AnalysisProgress {
  phase: "lecture" | "audit" | "redaction" | "verification";
  message: string;
  current: number;
  total: number;
}

export interface ExamSession {
  id: string;
  title: string;
  subtitle: string;
  subjectName: string;
  ueName: string;
  createdAt: string;
  durationMin: number;
  timerRemainingSec?: number;
  lessonTitles: string[];
  blocks: EBBlock[];
  answers: Record<string, string[]>;
  finished: boolean;
  score?: {
    found: number;
    wrong: number;
    total: number;
  };
  styleReport?: ExamStyleReport;
}

export interface AIAuditEntry {
  questionCount?: number;
  caseCount?: number;
  formatCounts?: Record<string, number>;
  ignoredReason?: "OTHER_SUBJECT" | "DUPLICATE_EXAM" | null;
  summaryNotes?: string[] | string;
  qualitativeStyleInsights?: string[];
  detectedGroupageCode?: string | null;
  observedQuestions?: ObservedExamQuestion[];
  lessonQcmCounts?: Record<
    string,
    number | { blocks?: number; qcm?: number; summary?: string; weak?: boolean }
  >;
  lessonBreakdown?:
    | Array<{
        lessonId?: string;
        lessonTitle: string;
        blocks: number;
        qcm: number;
        summary?: string;
      }>
    | Record<string, Record<string, number>>;
}

export interface PdfExportQuestion {
  id: string;
  number: number;
  type: string;
  qcmType: string;
  isClinicalCase?: boolean;
  clinicalLead?: string;
  groupageCodeHint?: string;
  clinicalCase?: string;
  clinicalCaseHeader?: string;
  question: string;
  options: string[];
  correct: string[];
  correctAnswers: string[];
  explanation: string;
}

const SESSIONS_STORAGE_KEY = "dawjang_eb_sessions_v4_universal";
const INFINITE_LEDGER_STORAGE_KEY = "dawjang_eb_infinite_ghost_ledger_v1";
const AUDIT_CACHE_STORAGE_KEY = "dawjang_eb_annale_audits_v3";
const ATOMIC_MATRIX_CACHE_STORAGE_KEY = "dawjang_eb_atomic_matrix_v1";
const MAX_CACHED_AUDITS = 120;

export const EXAMEN_BLANC_SYSTEM_PROMPT = `Tu rédiges un examen blanc pour l'unité d'enseignement « {{UE}} », matière évaluée : « {{SUBJECT}} ». Chapitres couverts par la session : {{QUOTA}}.

RÈGLES :
1. Adapte-toi uniquement à la discipline « {{SUBJECT}} », au contenu des cours fournis et à la structure réellement mesurée dans ses annales. N'importe aucune notion, aucun contexte ni vocabulaire d'une autre matière ou d'un autre chapitre.
2. La structure de chaque bloc (dossier ou questions indépendantes, format et nombre de choix de chaque question) est imposée par le plan d'épreuve joint à la demande : ne la modifie jamais.
3. Reprends les tournures d'énoncé observées dans les annales en les appliquant exclusivement au chapitre demandé ; ne recopie jamais une question d'annale.
4. Avant de répondre, relis chaque question : la ou les lettres de \`correct\` doivent correspondre exactement aux lettres de \`options\` et à l'explication.`;

/**
 * Extraction déterministe locale (0 jeton, < 5 ms) de la Matrice Atomique à 6 facettes d'un chapitre
 * (Concept, Critères, Seuils/Formules, Différentiels, Exceptions, Liens causaux) — structure de données
 * backend mise en cache par (lessonId, contentHash) pour enrichir la génération sans coût récurrent.
 */
export function extractAtomicKnowledgeMatrixLocal(lesson: EBLesson): AtomicKnowledgeMatrix {
  const safeText = String(lesson.content || "");
  const contentHash = `${safeText.length}_${fingerprintText(safeText.slice(0, 1200))}`;
  const sentences = safeText
    .replace(/\r\n?/g, "\n")
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length >= 18 && s.length <= 260);

  const criteria: string[] = [];
  const thresholds: string[] = [];
  const differentials: string[] = [];
  const exceptions: string[] = [];
  const causalLinks: string[] = [];

  for (const s of sentences) {
    if (thresholds.length < 10 && /(?:[<>≤≥=]\s*\d|\b\d+(?:[.,]\d+)?\s*(?:mg|g\/d?l|mmol|ui|%|mmhg|ans|mois|jours|semaines|h\b|ml|µg|ng|fl|g\/l))/i.test(s)) {
      thresholds.push(s);
    }
    if (exceptions.length < 8 && /\b(?:sauf|except[eé]|contre[- ]indiqu|jamais|faux\s+positif|faux\s+n[eé]gatif|pi[eè]ge|[eé]limine|ne\s+pas\s+confondre|attention)\b/i.test(s)) {
      exceptions.push(s);
    }
    if (differentials.length < 8 && /\b(?:diff[eé]rentiel|contrairement|[àa]\s+la\s+diff[eé]rence|versus|\bvs\b|distinguer|oppose|diff[eè]re)\b/i.test(s)) {
      differentials.push(s);
    }
    if (causalLinks.length < 8 && /\b(?:parce\s+que|entra[iî]ne|provoque|responsable\s+de|secondaire\s+[àa]|d[ûu]\s+[àa]|induit\s+par|m[eé]canisme|cons[eé]quence)\b/i.test(s)) {
      causalLinks.push(s);
    }
    if (criteria.length < 10 && /\b(?:crit[eè]re|caract[eé]ris[eé]|d[eé]fini|triade|stade|classification|score|diagnostic\s+positif|signe\s+pathognomonique|examen\s+de\s+r[eé]f[eé]rence)\b/i.test(s)) {
      criteria.push(s);
    }
  }

  const concept: AtomicKnowledgeConcept = {
    concept: lesson.cleanTitle || lesson.title,
    criteria: criteria.slice(0, 8),
    thresholds: thresholds.slice(0, 8),
    differentials: differentials.slice(0, 6),
    exceptions: exceptions.slice(0, 6),
    causalLinks: causalLinks.slice(0, 6),
  };

  const summaryParts: string[] = [`Chapitre : ${concept.concept}`];
  if (concept.criteria.length) summaryParts.push(`Critères clés : ${concept.criteria.slice(0, 5).join(" | ")}`);
  if (concept.thresholds.length) summaryParts.push(`Seuils & chiffres : ${concept.thresholds.slice(0, 6).join(" | ")}`);
  if (concept.differentials.length) summaryParts.push(`Différentiels (distracteurs) : ${concept.differentials.slice(0, 4).join(" | ")}`);
  if (concept.exceptions.length) summaryParts.push(`Exceptions & pièges : ${concept.exceptions.slice(0, 5).join(" | ")}`);
  if (concept.causalLinks.length) summaryParts.push(`Chaînes causales : ${concept.causalLinks.slice(0, 4).join(" | ")}`);

  return {
    lessonId: lesson.id,
    lessonTitle: lesson.cleanTitle,
    contentHash,
    concepts: [concept],
    compactPromptSummary: summaryParts.join("\n"),
    generatedByAi: false,
    updatedAt: Date.now(),
  };
}

/**
 * Empreinte Cognitive & Docimologique à 6 axes extraite localement (0 jeton)
 * à partir de l'ensemble des questions mesurées dans les annales de la matière.
 */
export function buildCognitiveExamFingerprint(
  measuredQuestions: ObservedExamQuestion[],
  detectedGroupageCode: string,
  usesClinicalCases: boolean,
  avgItemsPerCase: number,
  allStemPatterns: string[]
): CognitiveExamFingerprint {
  let l1 = 0;
  let l2 = 0;
  let l3 = 0;
  let l4 = 0;
  const optWordCounts: number[] = [];

  for (const q of measuredQuestions) {
    const normStem = normalizeText(q.stem || "");
    if (q.inCase && (q.format === "GROUPAGE" || q.format === "JUMELAGE" || /\b(?:conduite|attitude|prise\s+en\s+charge|traitement\s+de\s+premiere|prescrire|surveillance)\b/.test(normStem))) {
      l4++;
    } else if (q.inCase || /\b(?:patient|patiente|enfant|homme|femme|devant|tableau|bilan|diagnostic\s+le\s+plus\s+probable)\b/.test(normStem)) {
      l3++;
    } else if (q.format === "JUMELAGE" || q.format === "GROUPAGE" || q.format === "ASSOCIATION" || /\b(?:mecanisme|explique|compare|distingue|differentiel|cause|consequence)\b/.test(normStem)) {
      l2++;
    } else {
      l1++;
    }

    for (const opt of q.optionTexts || []) {
      const wc = opt.trim().split(/\s+/).filter(Boolean).length;
      if (wc > 0) optWordCounts.push(wc);
    }
  }

  const totalQ = Math.max(1, measuredQuestions.length);
  const bloomDistribution = {
    L1_recall: Math.round((l1 / totalQ) * 100),
    L2_comprehension: Math.round((l2 / totalQ) * 100),
    L3_application: Math.round((l3 / totalQ) * 100),
    L4_synthesis: Math.round((l4 / totalQ) * 100),
  };

  const trapMechanisms: string[] = [];
  const formatSet = new Set(measuredQuestions.map((q) => q.format));
  if (formatSet.has("CENSURE")) trapMechanisms.push("Inversion négative / Censure (intrus unique dissimulé)");
  if (formatSet.has("GROUPAGE")) trapMechanisms.push("Combinaisons partielles en Groupage (piège d'assertion isolée)");
  if (formatSet.has("JUMELAGE")) trapMechanisms.push("Causalité inversée ou double vérité sans lien causal (Jumelage)");
  if (formatSet.has("COMPLEMENT_MULTIPLE")) trapMechanisms.push("Distracteurs de frontière clinique en Complément multiple");
  if (measuredQuestions.some((q) => /\d/.test(q.stem || "") || (q.optionTexts || []).some((o) => /\d/.test(o)))) {
    trapMechanisms.push("Modification chirurgicale de valeurs seuils et bornes numériques");
  }
  if (trapMechanisms.length === 0) trapMechanisms.push("Confusion entre diagnostics différentiels proches");

  optWordCounts.sort((a, b) => a - b);
  const medianWords = optWordCounts.length > 0 ? optWordCounts[Math.floor(optWordCounts.length / 2)] : 5;
  const p90 = optWordCounts.length > 0 ? optWordCounts[Math.min(optWordCounts.length - 1, Math.floor(optWordCounts.length * 0.9))] : medianWords;
  const spreadRatio = Number((p90 / Math.max(1, medianWords)).toFixed(2));

  const localFormatConventions: string[] = [];
  if (detectedGroupageCode) localFormatConventions.push(`Code de groupage local : ${detectedGroupageCode}`);
  if (formatSet.has("JUMELAGE")) localFormatConventions.push("Connecteur causal canonique : PARCE QUE");
  localFormatConventions.push(usesClinicalCases ? `Dossiers progressifs (~${avgItemsPerCase || 3} items/dossier)` : "Questions directes autonomes");

  return {
    bloomDistribution,
    trapMechanisms,
    dossierDynamics: usesClinicalCases
      ? `Dossiers cliniques progressifs (${avgItemsPerCase || 3} questions par dossier)`
      : "Épreuve sans vignette commune (questions autonomes)",
    optionHomogeneity: { medianWords, spreadRatio },
    localFormatConventions,
    fewShotTrapSpecimens: allStemPatterns.slice(0, 3),
  };
}

const memoryMatrixCache = new Map<string, AtomicKnowledgeMatrix>();

export async function getOrBuildAtomicKnowledgeMatrix(lesson: EBLesson): Promise<AtomicKnowledgeMatrix> {
  const local = extractAtomicKnowledgeMatrixLocal(lesson);
  const key = `${lesson.id}::${local.contentHash}`;
  const existing = memoryMatrixCache.get(key);
  if (existing) return existing;

  if (import.meta.env.MODE !== "test") {
    try {
      const stored = await idbGet<Record<string, AtomicKnowledgeMatrix>>(ATOMIC_MATRIX_CACHE_STORAGE_KEY);
      if (stored && stored[key]) {
        memoryMatrixCache.set(key, stored[key]);
        return stored[key];
      }
      memoryMatrixCache.set(key, local);
      const nextStore = { ...(stored || {}), [key]: local };
      await idbSet(ATOMIC_MATRIX_CACHE_STORAGE_KEY, nextStore);
    } catch {
      memoryMatrixCache.set(key, local);
    }
  } else {
    memoryMatrixCache.set(key, local);
  }
  return local;
}

export const fillSystemPrompt = (
  ue: string,
  subject: string,
  quota: number,
  style?: ProfessorStyleProfile
): string => {
  const base = EXAMEN_BLANC_SYSTEM_PROMPT.replace(
    /\{\{UE\}\}/g,
    ue.trim() || `UE ${subject.trim() || "Universitaire"}`
  )
    .replace(/\{\{SUBJECT\}\}/g, subject.trim() || "Discipline évaluée")
    .replace(/\{\{QUOTA\}\}/g, String(quota || 4));

  if (!style) return base;

  const extraDna = [
    `\n=== PROFIL DOCIMOLOGIQUE MESURÉ POUR « ${subject || "LA MATIÈRE"} » ===`,
    style.professorSignatureSummary ? `- ${style.professorSignatureSummary}` : "",
    style.detectedGroupageCode ? `- Code de groupage observé : ${style.detectedGroupageCode}` : "",
    ...(style.qualitativeStyleInsights || []).slice(0, 4).map((ins) => `- ${ins}`),
  ]
    .filter(Boolean)
    .join("\n");

  return `${base}\n${extraDna}`;
};

const STOPWORDS_FR = new Set([
  "dans", "avec", "pour", "sans", "sous", "chez", "entre", "vers", "plus", "moins",
  "tres", "tout", "tous", "toute", "toutes", "cette", "ces", "mais", "donc", "alors",
  "apres", "avant", "pendant", "depuis", "contre", "selon", "comme", "ainsi", "etre",
  "avoir", "faire", "peut", "sont", "elle", "elles", "nous", "vous", "leur", "leurs",
  "cours", "chapitre", "lecon", "module", "professeur", "docteur", "faculte", "examen",
  "patient", "patiente", "ans", "consulte", "clinique", "bilan", "suivantes", "suivant",
  "propositions", "proposition", "laquelle", "lequel", "parmi", "cochez", "cocher",
  "reponse", "reponses", "exacte", "fausse", "juste", "incorrecte", "question", "qcm",
  "master", "licence", "diagnostic", "traitement", "prise", "charge", "signes", "autres",
  "choix", "vraie", "vrai", "faux", "concernant", "indiquez", "quel", "quelle", "quels",
  "quelles", "lesquelles", "lesquels", "une", "des", "les", "aux", "par", "sur", "est",
]);

const VALID_EB_FORMATS = new Set<EBFormat>([
  "CAS_CLINIQUE",
  "ELECTION",
  "CENSURE",
  "GROUPAGE",
  "JUMELAGE",
  "ASSOCIATION",
  "COMPLEMENT_MULTIPLE",
  "QNS",
]);

export const normalizeText = (s: string): string =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const sizeLabelOf = (bytes: number): string => {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} o`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} Ko`;
  return `${(b / (1024 * 1024)).toFixed(1)} Mo`;
};

export const cleanLessonTitle = (rawName: string): string =>
  String(rawName || "")
    .replace(/\.(pdf|docx?|pptx?|txt|md|rtf|odt|png|jpe?g|webp)$/i, "")
    .replace(/\[[^\]]*(?:enregistr|auto\s*save|r[eé]cup[eé]r|copie|lecture\s*seule|compatibilit)[^\]]*\]/gi, " ")
    .replace(/\([^)]*(?:enregistr|auto\s*save|r[eé]cup[eé]r|copie|lecture\s*seule|compatibilit)[^)]*\)/gi, " ")
    .replace(/\[[^\]]+\]/g, " ")
    .replace(/^(cours|lecon|chapitre|item|ue|module|td|tp)[\s_-]*\d*[\s_:-]*/i, "")
    .replace(/^\d{1,2}[\s_.-]+/, "")
    .replace(/\b20\d{2}\b[\s_-]*\d*/g, " ")
    .replace(/\(\s*\d+\s*\)\s*$/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() || String(rawName || "Cours");

export const formatSessionDate = (iso: string): string => {
  try {
    return new Date(iso).toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
};

export function isCachedAnnaleCrossContaminated(title: string, rawText: string): boolean {
  if (!rawText || !title) return false;
  const normTitle = normalizeText(title);
  if (
    normTitle.includes("hemato") ||
    normTitle.includes("systeme") ||
    normTitle.includes("systemique") ||
    /\bms\b/.test(normTitle)
  ) {
    return false;
  }
  const head = rawText.slice(0, 600);
  return (
    head.includes("=== SECTION EC2 : MALADIES DE SYSTEME") ||
    head.includes("=== SECTION EC1 : HEMATOLOGIE") ||
    head.includes("UE Hématologie Maladies de système")
  );
}

// ============================================================================
// 1. INDEXATION RAPIDE DES COURS & PONDÉRATION TF-IDF DU CORPUS
// ============================================================================
function extractBigrams(normText: string, maxCount = 70): string[] {
  const tokens = normText
    .split(" ")
    .filter((t) => t.length >= 4 && !STOPWORDS_FR.has(t) && !/^\d+$/.test(t));
  const counts = new Map<string, number>();
  for (let i = 0; i < tokens.length - 1; i++) {
    const bg = `${tokens[i]} ${tokens[i + 1]}`;
    counts.set(bg, (counts.get(bg) || 0) + 1);
  }
  return Array.from(counts.entries())
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxCount)
    .map(([bg]) => bg);
}

export function buildLesson(
  id: string,
  fileName: string,
  content: string,
  byteSize: number,
  subjectInput: string
): EBLesson {
  const safeContent = String(content || "");
  const safeTitle = String(fileName || "Cours");
  const cleanTitle = cleanLessonTitle(safeTitle);
  const words = safeContent.split(/\s+/).filter(Boolean);

  const headings = safeContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(
      (l) =>
        l.length >= 4 &&
        l.length <= 130 &&
        (/^([IVX]+|[1-9]\d*)(\.[1-9]\d*)*[\s.)-]+[A-ZÉÈÊÀÂÎÔÛÇ]/i.test(l) ||
          /^#{1,4}\s+\S/.test(l) ||
          (l === l.toUpperCase() && /[A-ZÉÈÊÀÂÎÔÛÇ]{4,}/.test(l)))
    )
    .map((l) => l.replace(/^#{1,4}\s+/, "").trim())
    .slice(0, 60);

  const sampledCourseForIndex =
    safeContent.length <= 220000
      ? safeContent
      : `${safeContent.slice(0, 90000)} ${safeContent.slice(
          Math.floor(safeContent.length / 2) - 45000,
          Math.floor(safeContent.length / 2) + 45000
        )} ${safeContent.slice(-40000)}`;
  const normFullText = normalizeText(`${cleanTitle} ${headings.join(" ")} ${sampledCourseForIndex}`);
  const freq = new Map<string, number>();
  for (const tok of normFullText.split(" ")) {
    if (tok.length < 4 || STOPWORDS_FR.has(tok) || /^\d+$/.test(tok)) continue;
    freq.set(tok, (freq.get(tok) || 0) + 1);
  }

  const titleTokens = normalizeText(cleanTitle)
    .split(" ")
    .filter((t) => t.length >= 3 && !STOPWORDS_FR.has(t));
  const topKeywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 90)
    .map(([k]) => k);

  const subjTokens = normalizeText(subjectInput)
    .split(" ")
    .filter((t) => t.length >= 4);

  return {
    id: String(id || `lesson-${Date.now()}`),
    title: safeTitle,
    cleanTitle,
    content: safeContent,
    wordCount: words.length,
    sizeLabel: sizeLabelOf(byteSize || safeContent.length),
    keywords: Array.from(new Set([...titleTokens, ...topKeywords])),
    discriminativePhrases: extractBigrams(normFullText, 70),
    headings,
    relevance: subjTokens.length === 0 || safeContent.length > 80 ? 1 : 0,
  };
}

export function ensureHydratedLesson(rawLesson: Partial<EBLesson>, subjectInput = ""): EBLesson {
  if (
    rawLesson.id &&
    rawLesson.cleanTitle &&
    typeof rawLesson.content === "string" &&
    typeof rawLesson.wordCount === "number" &&
    Array.isArray(rawLesson.keywords) &&
    rawLesson.keywords.length > 0 &&
    Array.isArray(rawLesson.discriminativePhrases) &&
    Array.isArray(rawLesson.headings)
  ) {
    return rawLesson as EBLesson;
  }
  const rebuilt = buildLesson(
    String(rawLesson.id || `l-${Date.now()}`),
    String(rawLesson.title || rawLesson.cleanTitle || "Cours"),
    String(rawLesson.content || ""),
    rawLesson.content ? rawLesson.content.length : 1024,
    subjectInput
  );
  return {
    ...rebuilt,
    sizeLabel: rawLesson.sizeLabel || rebuilt.sizeLabel,
    duplicateOf: rawLesson.duplicateOf,
  };
}

export const flagDuplicateLessons = (lessons: EBLesson[]): EBLesson[] => {
  if (!Array.isArray(lessons)) return [];
  const seen = new Map<string, string>();
  return lessons.map((raw) => {
    const l = ensureHydratedLesson(raw);
    const sig = `${normalizeText(l.cleanTitle)}__${l.wordCount}`;
    const existing = seen.get(sig);
    if (existing && existing !== l.id) {
      return { ...l, duplicateOf: existing };
    }
    seen.set(sig, l.id);
    return { ...l, duplicateOf: undefined };
  });
};

export function buildCorpusIdfMap(usableLessons: EBLesson[]): Map<string, number> {
  const docCount = Math.max(1, usableLessons.length);
  const df = new Map<string, number>();

  for (const lesson of usableLessons) {
    const uniqueTerms = new Set<string>([
      ...normalizeText(lesson.cleanTitle)
        .split(" ")
        .filter((w) => w.length >= 3 && !STOPWORDS_FR.has(w)),
      ...(lesson.keywords || []),
      ...(lesson.discriminativePhrases || []),
    ]);
    for (const term of uniqueTerms) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const idf = new Map<string, number>();
  for (const [term, count] of df.entries()) {
    idf.set(term, Math.log(1 + docCount / Math.max(1, count)));
  }
  return idf;
}

// ============================================================================
// 2. PARSEUR DOCIMOLOGIQUE UNIVERSEL INSTANTANÉ (0 JETON, < 15 MS)
// ============================================================================
const STRUCTURAL_HEADER_WORDS = new Set([
  "section", "partie", "epreuve", "sous", "element", "elements", "constitutif", "matiere", "module", "departement",
  "discipline", "session", "examen", "evaluation", "rattrapage", "controle", "continu", "partiel", "final", "annee",
  "universitaire", "semestre", "trimestre", "janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout",
  "septembre", "octobre", "novembre", "decembre", "qcm", "qns", "qroc", "question", "questions", "redactionnelle",
  "redactionnelles", "choix", "multiple", "multiples", "cas", "clinique", "cliniques", "pratique", "pratiques",
  "dossier", "dossiers", "exercice", "exercices", "probleme", "problemes", "situation", "situations", "etude", "etudes",
  "document", "documents", "documentaire", "texte", "textes", "duree", "heure", "heures", "minute", "minutes",
  "coefficient", "bareme", "points", "point", "note", "sujet", "sujets", "corrige", "corriges", "professeur", "docteur",
  "licence", "master", "niveau", "groupe", "serie", "premiere", "deuxieme", "troisieme", "seconde", "faculte",
  "universite", "institut", "ecole",
]);

function headingTopicWords(text: string): string[] {
  const unglued = String(text || "")
    .replace(/([a-zà-ÿ])([A-ZÀ-Ý])/g, "$1 $2")
    .replace(/\b(?:de|du|des|d)(?=[A-ZÀ-Ý][a-zà-ÿ]{3,})/g, " ")
    .replace(/\bphysiologioe\b/gi, "physiologie");
  return normalizeText(unglued)
    .split(" ")
    .map((word) =>
      word.replace(
        /^(?:de|d)(?=(?:traumat|rhumat|orthop|anatom|cardio|neuro|pneumo|gastro|hemato|nephro|endocrino|infectio|pediatr|gyneco|urolog|dermat|ophtalm|stomato|psychiatr|pharmac|physiolog|histolog|embryolog|biochim|biophys))/i,
        ""
      )
    )
    .filter(
      (word) =>
        word.length >= 3 &&
        !/^\d/.test(word) &&
        !/^(?:ec|ue)\d*$/.test(word) &&
        !/^[ivx]+$/.test(word) &&
        !STOPWORDS_FR.has(word) &&
        !STRUCTURAL_HEADER_WORDS.has(word)
    );
}

const DISCIPLINE_PREFIX_STEMS = [
  "cardio",
  "rhumat",
  "hemato",
  "neuro",
  "pneumo",
  "nephro",
  "gastro",
  "anatom",
  "physiolog",
  "pharmac",
  "traumat",
  "orthop",
  "infectio",
  "endocrino",
  "immunolog",
  "dermat",
  "pediatr",
  "gyneco",
  "psychiatr",
  "urolog",
  "system",
];

function sameTopicWord(a: string, b: string): boolean {
  const x = a.replace(/[sx]$/, "");
  const y = b.replace(/[sx]$/, "");
  if (x === y) return true;
  for (const pref of DISCIPLINE_PREFIX_STEMS) {
    if (x.startsWith(pref) && y.startsWith(pref)) return true;
  }
  let common = 0;
  while (common < x.length && common < y.length && x[common] === y[common]) common++;
  return common >= Math.max(4, Math.ceil(0.8 * Math.min(x.length, y.length)));
}

const ROMAN_DISCIPLINE_KEYWORD_REGEX =
  /\b(?:droit|histoire|g[eé]ographie|philosophie|[eé]conomie|gestion|sociologie|psychologie|math[eé]matiques?|physique|chimie|informatique|statistiques?|biologie|physiologi[eo]?e?|anatomie|biochimie|biophysique|histologie|embryologie|g[eé]n[eé]tique|immunologie|bact[eé]riologie|virologie|parasitologie|pharmacologie|cardiologie|pneumologie|neurologie|n[eé]phrologie|urologie|rhumatologie|orthop[eé]di[eq]\w*|traumatologie|h[eé]matologie|maladies?\s+(?:de\s+syst[eè]me|syst[eé]miques?|syst[eé]matiques?)|m[eé]decine\s+interne|endocrinologie|infectiologie|dermatologie|p[eé]diatrie|gyn[eé]cologie|obst[eé]trique|psychiatrie|ophtalmologie|orl|stomatologie|chirurgie|m[eé]decine|sant[eé]|s[eé]miologie|th[eé]rapeutique)\b/i;

const STANDALONE_DISCIPLINE_HEADING_REGEX =
  /^(?:traumatologie|orthop[eé]di[eq]\w*|rhumatologie(?:\s*(?:&|et)\s*sciences\s+de\s+base)?|physiologi[eo]?e?|anatomie(?:\s+pathologique)?|cardiologie|pneumologie|neurologie|gastro[- ]?ent[eé]rologie|h[eé]matologie(?:\s+clinique)?|maladies?\s+(?:de\s+syst[eè]me|syst[eé]miques?|syst[eé]matiques?)|m[eé]decine\s+interne|n[eé]phrologie|urologie|endocrinologie|p[eé]diatrie|gyn[eé]cologie|obst[eé]trique|infectiologie|dermatologie|ophtalmologie|orl|stomatologie|psychiatrie|pharmacologie|biochimie|biophysique|histologie|embryologie|g[eé]n[eé]tique|immunologie|bact[eé]riologie|virologie|parasitologie|sant[eé]\s+publique)\s*:?\s*$/i;

const KNOWN_WATERMARK_LINE_REGEX =
  /^(?:hmoudya\s+corp\.?|fudya\s+corp\.?|manuel\s+universitaire|jel\s+unive\w*|camscanner|tapscanner|adobe\s+scan|scann[eé]\s+avec\b.*|t[eé]l[eé]charg[eé]\s+sur\b.*|fermer\s+zoom\s+automatique|zoom\s+automatique|\d{1,3}\s+sur\s+\d{1,3})$/i;

const INLINE_WATERMARK_REGEX =
  /\b(?:HMOUDYA\s+CORP\.?|FUDYA\s+CORP\.?|MANUEL\s+UNIVERSITAIRE|JEL\s+UNIVE\w*)\b/gi;

/**
 * Débruitage universel post-extraction / post-OCR :
 * - Supprime les filigranes répétés (>= 3 occurrences), barres UI de visionneuse PDF ("1 sur 7", "Fermer Zoom automatique")
 * - Recolle les titres disciplinaires ou de section coupés sur deux lignes
 * - Corrige les artefacts OCR fréquents sur les préfixes de questions (OCM/CM 19 -> QCM 19)
 */
export function denoiseExamText(rawText: string): string {
  let text = String(rawText || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\u2007\u202f]/g, " ")
    .replace(/[\u200b-\u200d\ufeff\u00ad]/g, "")
    .replace(/[\uf0b7\uf0a7\uf071\uf0fc\uf06f\uf0d8\uf0a8\uf0fe\uf076\u274f\u2751\u2752❑➢►❖♦]/g, "•");

  const rawLines = text.split("\n");
  const normCounts = new Map<string, number>();
  for (const line of rawLines) {
    const t = line.trim();
    if (t.length < 4 || t.length > 65) continue;
    const key = normalizeText(t);
    if (!key) continue;
    normCounts.set(key, (normCounts.get(key) || 0) + 1);
  }

  const protectedLineRegex =
    /^(?:QCM|QNS|Q(?:uestion)?|N\s*[°o]|CAS|DOSSIER|EXERCICE|SECTION|PARTIE|EC(?:\s*\d+)?|UE|MODULE|[ÉE]L[ÉE]MENT|MATI[ÈE]RE|DISCIPLINE|[ÉE]LECTION|ELECTION|CENSURE|GROUPAGE|JUMELAGE|ASSOCIATION|COMPL[ÉE]MENTS?|R[ÉE]PONDRE|COMMENT\s+R[ÉE]PONDRE|--- PAGE \d+ ---|[A-J1-6]\s*[.):/–-])/i;

  const filteredLines: string[] = [];
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      filteredLines.push("");
      continue;
    }
    if (KNOWN_WATERMARK_LINE_REGEX.test(trimmed)) continue;

    const norm = normalizeText(trimmed);
    const repeatCount = norm ? normCounts.get(norm) || 0 : 0;
    if (
      repeatCount >= 3 &&
      trimmed.length >= 4 &&
      trimmed.length <= 65 &&
      !protectedLineRegex.test(trimmed) &&
      !STANDALONE_DISCIPLINE_HEADING_REGEX.test(trimmed) &&
      !/[?:]/.test(trimmed) &&
      (/\b(?:corp|copyright|www\.|http|whatsapp|t\.me|manuel|scanner|page\s*\d+)\b/i.test(trimmed) ||
        (trimmed === trimmed.toUpperCase() && !/\b(?:VRAI|FAUX|PARCE\s+QUE)\b/i.test(trimmed)))
    ) {
      continue;
    }

    const cleanedInline = INLINE_WATERMARK_REGEX.test(rawLine)
      ? rawLine.replace(INLINE_WATERMARK_REGEX, " ").replace(/[ \t]{2,}/g, " ").trimEnd()
      : rawLine;
    INLINE_WATERMARK_REGEX.lastIndex = 0;
    if (cleanedInline.trim().length > 0) {
      filteredLines.push(cleanedInline);
    }
  }

  text = filteredLines.join("\n");

  // Recoller les titres coupés sur 2 lignes + corriger les fautes OCR sur les préfixes QCM et balises de format
  text = text
    .replace(/\b(Maladies?)\s*\n+\s*(Syst[eé]m(?:iqu|atiqu)es?|de\s+Syst[eè]me)\b/gi, "$1 $2")
    .replace(/\b(Questions?\s+[àa]\s+choix)\s*\n+\s*(multiples?)\b/gi, "$1 $2")
    .replace(/(Rhumatologie\s*(?:&|et))\s*\n+\s*(Sciences\s+de\s+Base)/gi, "$1 $2")
    .replace(/\b(Anatomie)\s*\n+\s*(Pathologique)\b/gi, "$1 $2")
    .replace(/(^|\n)[ \t]*(?:QCM|OCM|QCN|QGM|0CM|DCM|9CM|qCM|oCM|oM)\s*(?:n\s*[°o]?\s*)?(\d{1,3})\b/gm, "$1QCM $2")
    .replace(/(^|\n)[ \t]*(?:QCM|OCM|QCN|QGM|0CM|DCM|9CM|qCM|oCM)[ \t]*[Il](\d)\b/gm, "$1QCM 1$2")
    .replace(/(^|\n)[ \t]*(?:QCM|OCM|0CM|qCM|oCM)[ \t]*I(?=[ \t]*(?:[:.)–\-\n]|$))/gm, "$1QCM 1")
    .replace(/(^|\n)[ \t]*(?:QCM|OCM|0CM|qCM|oCM)[ \t]*S(?=[ \t]*(?:[:.)–\-\n]|$))/gm, "$1QCM 5")
    .replace(/(^|\n)[ \t]*(?:QCM|OCM|0CM|DCM)[ \t]*2A(?=[ \t]*(?:[:.)–\-\n]|$))/gm, "$1QCM 24")
    .replace(/(^|\n)[ \t]*CM[ \t]+(?:n\s*[°o]?\s*)?(\d{1,3})(?=[ \t]*[:.)–\-\n]|$)/gm, "$1QCM $2")
    .replace(/(^|\n)[ \t]*(?:[`'’]?LECTION|EL\.?ECT[IO]?ON|ELECTON)[ \t]*[.:]?[ \t]*(?=\n|$)/gim, "$1ELECTION")
    .replace(/(^|\n)[ \t]*(?:GRUUPAGE|GR0UPAGE|GROUPA6E)[ \t]*[.:]?[ \t]*(?=\n|$)/gim, "$1GROUPAGE")
    .replace(/(^|\n)[ \t]*(?:CENSLURE|CENSUR[EF])[ \t]*[.:]?[ \t]*(?=\n|$)/gim, "$1CENSURE");

  return text;
}

function preprocessSubjectSectionText(rawText: string): string {
  return denoiseExamText(rawText)
    .replace(
      /(?:^|\n)[ \t]*(EC(?:\s*\d+)?)[ \t]*\n+[ \t]*([A-ZÀ-Ý][A-Za-zÀ-ÿ'’& -]{3,60})(?=\s*\n)/g,
      (full, ec: string, disc: string) => {
        if (/^(?:election|[eé]lection|censure|groupage|jumelage|association|compl[eé]ments?|qcm|q\s*\d)/i.test(disc.trim())) {
          return full;
        }
        return `\n${ec.trim()} : ${disc.trim()}`;
      }
    )
    .replace(
      /(?:^|\n)[ \t]*([A-ZÀ-Ý][A-Za-zÀ-ÿ'’& -]{3,60})[ \t]*\n+[ \t]*(EC\s*\d+)(?=\s*(?:\n|$))/g,
      (full, disc: string, ec: string) => {
        if (/^(?:module|unit[eé]|d[eé]partement|facult[eé]|universit[eé]|election|[eé]lection|censure|groupage|jumelage)/i.test(disc.trim())) {
          return full;
        }
        return `\n${ec.trim()} : ${disc.trim()}`;
      }
    );
}

function isMultiSubjectBannerLine(t: string): boolean {
  if (/^(?:unit[eé]\s+d['’]enseignement|d[eé]partement|facult[eé]|universit[eé]|coordonnateur|master|licence|ann[eé]e)\b/i.test(t)) {
    return true;
  }
  if (/^module\b/i.test(t)) {
    const afterModule = t.replace(/^module\s*(?:\d+\s*)?[:.-]?\s*/i, "");
    if (/[,&/]/.test(afterModule) || (afterModule.match(/\s+[-–—]\s+/g) || []).length >= 1) {
      return true;
    }
  }
  if (/^chirurgie\s+orthop[eé]die\s*[-–—]\s*traumatologie$/i.test(t)) {
    return true;
  }
  return false;
}

function isSectionHeadingLine(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 140 || /^(?:QCM|QNS|Q|Question)\s*(?:n\s*[°o]?\s*)?\d/i.test(t)) return false;
  if (isMultiSubjectBannerLine(t)) return false;
  if (/^={2,}/.test(t)) return true;
  if (STANDALONE_DISCIPLINE_HEADING_REGEX.test(t)) return true;
  if (/^(?:SECTIONS?|PARTIES?|[ÉE]PREUVES?|SOUS[- ][ÉE]PREUVES?|EC(?:\s*\d+)?|[ÉE]L[ÉE]MENTS?\s+CONSTITUTIFS?|MATI[ÈE]RES?|MODULE|DISCIPLINES?)\b/i.test(t)) {
    if (/^(?:EXAMEN\s+FINAL|DEVOIR|[ÉE]PREUVES?\s*\/\s*QCM)\b/i.test(t)) return false;
    return headingTopicWords(t).length > 0;
  }
  if (/^(?:EXAMEN|[ÉE]VALUATION|CONTR[ÔO]LE|RATTRAPAGE|SESSION)\s+(?:D['’]|DE\s+)?/i.test(t)) {
    if (/[&/]/.test(t)) return false;
    const topics = headingTopicWords(t);
    if (topics.length > 0 && ROMAN_DISCIPLINE_KEYWORD_REGEX.test(t)) {
      const matchedDisciplines = t.match(new RegExp(ROMAN_DISCIPLINE_KEYWORD_REGEX.source, "gi")) || [];
      if (matchedDisciplines.length === 1) return true;
    }
  }
  const roman = t.match(/^[IVX]{1,4}\s*[.)\-–—]\s*(.{3,})$/);
  if (!roman || /\b(?:CAS|DOSSIER|EXERCICE|[ÉE]TUDE|SITUATION|OBSERVATION|QUESTIONS?|QCM)\b/i.test(roman[1])) return false;
  // Un sous-titre romain ("I. ARTHRITES SEPTIQUES") à l'intérieur d'une épreuve n'est une frontière de matière
  // que s'il mentionne explicitement un intitulé disciplinaire reconnu ("I - DROIT CIVIL", "II - CARDIOLOGIE").
  if (!ROMAN_DISCIPLINE_KEYWORD_REGEX.test(roman[1])) return false;
  const letters = roman[1].replace(/[^A-Za-zÀ-ÿ]/g, "");
  return letters.length >= 4 && letters.replace(/[^A-ZÀ-Ý]/g, "").length / letters.length >= 0.7;
}

interface DisciplineLexicalProfile {
  key: string;
  subjectMatchers: RegExp[];
  strongTerms: RegExp[];
}

const DISCIPLINE_LEXICAL_PROFILES: DisciplineLexicalProfile[] = [
  {
    key: "hematologie",
    subjectMatchers: [/\bh[eé]mato/i],
    strongTerms: [
      /\bh[eé]mogramme\b/i, /\bvgm\b/i, /\bccmh\b/i, /\br[eé]ticulocytes?\b/i, /\bdr[eé]panocytose\b/i,
      /\bthalass[eé]mie\b/i, /\bmy[eé]logramme\b/i, /\bm[eé]dullogramme\b/i, /\bost[eé]om[eé]dullaire\b/i,
      /\bleuc[eé]mie\b/i, /\blmc\b/i, /\bllc\b/i, /\bbcr[- /]?abl\b/i, /\bphiladelphie\b/i, /\bimatinib\b/i,
      /\bgumprecht\b/i, /\bmy[eé]lome\b/i, /\bmgus\b/i, /\bbence[- ]jones\b/i, /\bdurie\s+et\s+salmon\b/i,
      /\bhodgkin\b/i, /\breed[- ]sternberg\b/i, /\bann\s+arbor\b/i, /\brichter\b/i, /\bh[eé]mophilie\b/i,
      /\bg6pd\b/i, /\bpolyglobulie\b/i, /\bvaquez\b/i, /\bwaldenstr[oö]m\b/i, /\btransfusion\b/i,
      /\bconcentr[eé]s?\s+(?:de\s+)?globules\s+rouges\b/i, /\bmoelle\s+osseuse\b/i, /\bsph[eé]rocytose\b/i,
      /\bferritin[eé]mie\b/i, /\bcoombs\b/i, /\bmy[eé]l[eé]mie\b/i, /\bblastes?\b/i, /\bspl[eé]nom[eé]galie\b/i,
      /\bhackett\b/i, /\b[eé]lectrophor[eè]se\s+de\s+l['’]?h[eé]moglobine\b/i, /\b(?:pnn|pne|pnb)\b/i,
    ],
  },
  {
    key: "maladies_systemiques",
    subjectMatchers: [/\bmaladies?\s+(?:de\s+)?syst[eèe]m/i, /\bsyst[eé]mique/i, /\bconnectivite/i, /^\s*ms\s*$/i],
    strongTerms: [
      /\blupus\b/i, /\blupique\b/i, /\bvespertilio\b/i, /\bscl[eé]roderm\w*\b/i, /\bscl[eé]rodactylie\b/i,
      /\brodnan\b/i, /\bcrest\b/i, /\bdermatomyosite\b/i, /\bpolymyosite\b/i, /\bgottron\b/i,
      /\banti[- ]?synth[eé]tase\w*\b/i, /\banti[- ]?jo\s*1\b/i, /\bsarco[iï]d\w*\b/i, /\bgranulome\s+tuberculo[iï]de\b/i,
      /\bheerfordt\b/i, /\bmikulicz\b/i, /\bbeh[cç]et\b/i, /\baphtose\b/i, /\bhypopion\b/i, /\bpatherg\w*\b/i,
      /\bsj[oö]gren\b/i, /\bgougerot\b/i, /\bx[eé]rostomie\b/i, /\bx[eé]rophtalmie\b/i, /\bschirmer\b/i,
      /\bchisholm\b/i, /\bsapl\b/i, /\bantiphospholipide\w*\b/i, /\bcardiolipine\b/i, /\bsharp\b/i,
      /\bu1[- ]?rnp\b/i, /\bpolyarthrite\s+rhumato[iï]de\b/i, /\banti[- ]?ccp\b/i, /\bauto[- ]?anticorps\b/i,
      /\bauto[- ]?immunit[eé]\b/i, /\banticorps\s+antinucl[eé]aires\b/i, /\banti[- ]?sm\b/i, /\banti[- ]?dna\b/i,
      /\banti[- ]?scl\s*70\b/i, /\banti[- ]?centrom[eè]re\w*\b/i, /\banti[- ]?ss[ab]\b/i, /\bvascularite\w*\b/i,
      /\banca\b/i, /\bwegener\b/i, /\bhorton\b/i, /\btakayasu\b/i, /\bfi[eè]vre\s+m[eé]diterran[eé]enne\b/i,
      /\bmaladies?\s+(?:de\s+syst[eè]me|syst[eé]miques?)\b/i, /\braynaud\b/i, /\bhydroxychloroquine\b/i,
      /\bacroscl[eé]rose\b/i, /\bcalcinose\b/i, /\bprednisone\b/i, /\bprednisolone\b/i,
    ],
  },
  {
    key: "rhumatologie",
    subjectMatchers: [/\brhumatolog/i],
    strongTerms: [
      /\bspondylarthrite\b/i, /\bspondyloarthrite\b/i, /\bhla[- ]?b27\b/i, /\bsacro[- ]?iliite\b/i,
      /\bgoutte\b/i, /\btophus\b/i, /\btophi\b/i, /\burate\s+de\s+sodium\b/i, /\bchondrocalcinose\b/i,
      /\barthrose\b/i, /\bost[eé]oporose\b/i, /\bpolyarthrite\s+rhumato[iï]de\b/i, /\barthropathie\b/i,
    ],
  },
  {
    key: "traumatologie_orthopedie",
    subjectMatchers: [/\btraumatolog/i, /\borthop[eé]d/i],
    strongTerms: [
      /\bfracture\b/i, /\bluxation\b/i, /\bentorse\b/i, /\bost[eé]osynth[eè]se\b/i, /\bpl[aâ]tre\b/i,
      /\bligament\s+crois[eé]\b/i, /\bm[eé]nisque\b/i, /\bproth[eè]se\s+totale\b/i, /\bpseudarthrose\b/i,
    ],
  },
  {
    key: "cardiologie",
    subjectMatchers: [/\bcardiolog/i],
    strongTerms: [
      /\binfarctus\b/i, /\bcoronarien\b/i, /\b[eé]lectrocardiogramme\b/i, /\becg\b/i,
      /\bfibrillation\s+auriculaire\b/i, /\binsuffisance\s+cardiaque\b/i, /\bvalvulopathie\b/i, /\btroponine\b/i,
    ],
  },
  {
    key: "neurologie",
    subjectMatchers: [/\bneurolog/i],
    strongTerms: [
      /\bavc\b/i, /\b[eé]pilepsie\b/i, /\bparkinson\b/i, /\bscl[eé]rose\s+en\s+plaques\b/i,
      /\bmyasth[eé]nie\b/i, /\bguillain[- ]barr[eé]\b/i, /\bm[eé]ningite\b/i, /\bh[eé]mipl[eé]gie\b/i,
    ],
  },
];

function findDisciplineProfile(subjectName: string): DisciplineLexicalProfile | null {
  const s = String(subjectName || "").trim();
  if (!s) return null;
  for (const profile of DISCIPLINE_LEXICAL_PROFILES) {
    if (profile.subjectMatchers.some((re) => re.test(s))) return profile;
  }
  return null;
}

function countDisciplineStrongHits(text: string, profile: DisciplineLexicalProfile): number {
  let hits = 0;
  for (const re of profile.strongTerms) {
    if (re.test(text)) hits++;
  }
  return hits;
}

function scoreForeignVsTargetText(
  text: string,
  targetProfile: DisciplineLexicalProfile | null
): { targetHits: number; maxForeignHits: number; dominantForeignKey: string | null } {
  if (!targetProfile) return { targetHits: 0, maxForeignHits: 0, dominantForeignKey: null };
  const targetHits = countDisciplineStrongHits(text, targetProfile);
  let maxForeignHits = 0;
  let dominantForeignKey: string | null = null;
  for (const other of DISCIPLINE_LEXICAL_PROFILES) {
    if (other.key === targetProfile.key) continue;
    // Rhumatologie et Maladies Systémiques partagent des connectivites (PR/Lupus) : ne pas opposer l'une à l'autre.
    if (
      (targetProfile.key === "maladies_systemiques" && other.key === "rhumatologie") ||
      (targetProfile.key === "rhumatologie" && other.key === "maladies_systemiques")
    ) {
      continue;
    }
    const h = countDisciplineStrongHits(text, other);
    if (h > maxForeignHits) {
      maxForeignHits = h;
      dominantForeignKey = other.key;
    }
  }
  return { targetHits, maxForeignHits, dominantForeignKey };
}

function trySplitCombinedExamByDomainReset(
  text: string,
  targetProfile: DisciplineLexicalProfile
): string | null {
  // Recherche un point de bascule naturel dans un PDF combiné sans en-tête EC2 explicite :
  // - Réinitialisation de numérotation ("QCM 1" ou "1." après un QCM >= 8)
  // - Saut de page ("--- PAGE N ---") suivi d'un basculement lexical franc étranger -> cible
  const candidateOffsets: number[] = [];
  const resetRegex = /(?:^|\n)[ \t]*(?:QCM\s*(?:n\s*[°o]?\s*)?(\d{1,2})\b|CAS\s+CLINIQUE\s*(?:1|I)\b|GROUPAGE\b|--- PAGE \d+ ---)/gim;
  let prevHighNum = 0;
  let rm: RegExpExecArray | null;
  while ((rm = resetRegex.exec(text)) !== null) {
    const qNum = rm[1] ? Number(rm[1]) : 0;
    if (qNum >= 8) {
      prevHighNum = Math.max(prevHighNum, qNum);
      continue;
    }
    if (rm.index > 200 && (qNum === 1 || !rm[1] || prevHighNum >= 6)) {
      candidateOffsets.push(rm.index);
    }
  }

  let bestOffset = -1;
  let bestScore = 0;
  for (const offset of candidateOffsets) {
    const prefix = text.slice(0, offset);
    const suffix = text.slice(offset);
    if (prefix.length < 150 || suffix.length < 150) continue;
    const preScore = scoreForeignVsTargetText(prefix, targetProfile);
    const sufScore = scoreForeignVsTargetText(suffix, targetProfile);
    // Préfixe dominé par la matière étrangère, suffixe dominé par la matière cible
    if (
      preScore.maxForeignHits >= 2 &&
      preScore.targetHits === 0 &&
      sufScore.targetHits >= 2 &&
      sufScore.targetHits >= sufScore.maxForeignHits
    ) {
      const gain = sufScore.targetHits * 3 + preScore.maxForeignHits * 2 - sufScore.maxForeignHits * 4;
      if (gain > bestScore) {
        bestScore = gain;
        bestOffset = offset;
      }
    }
  }
  return bestOffset > 0 ? text.slice(bestOffset).trim() : null;
}

function isolateSubjectSectionUniversal(
  rawText: string,
  subjectName: string,
  usableLessons: EBLesson[],
  examTitleHint = ""
): {
  isolatedText: string;
  isOtherSubjectOnly: boolean;
  wasExplicitlyIsolated?: boolean;
  needsQuestionDomainFilter?: boolean;
} {
  const text = preprocessSubjectSectionText(rawText);
  if (!text.trim()) return { isolatedText: "", isOtherSubjectOnly: false };

  const normSubj = normalizeText(subjectName);
  const subjTokens = normSubj.split(" ").filter((t) => t.length >= 3 && !STOPWORDS_FR.has(t));
  const subjectTopic = headingTopicWords(subjectName);
  const discriminativeSubjectTopics = subjectTopic.filter((w) => !GENERIC_MEDICAL_BRIDGE_WORDS.has(w));
  const effectiveSubjectTopics = discriminativeSubjectTopics.length > 0 ? discriminativeSubjectTopics : subjectTopic;
  const subjectAcronym = /^[a-z]{2,5}$/.test(normSubj)
    ? normSubj
    : subjectTopic.length >= 2
    ? subjectTopic.map((w) => w[0]).join("")
    : "";
  const targetProfile = findDisciplineProfile(subjectName);
  const fullDomainScore = scoreForeignVsTargetText(text.slice(0, 40000), targetProfile);

  const normTitleHint = normalizeText(examTitleHint);
  const titleHasTargetSubject =
    Boolean(normTitleHint) &&
    (effectiveSubjectTopics.some((st) =>
      normTitleHint
        .split(" ")
        .filter((w) => w.length >= 4)
        .some((w) => sameTopicWord(st, w))
    ) ||
      (Boolean(subjectAcronym) && new RegExp(`\\b${subjectAcronym}\\b`, "i").test(normTitleHint)) ||
      Boolean(targetProfile && targetProfile.subjectMatchers.some((re) => re.test(examTitleHint))));
  const titleHasForeignDiscipline =
    Boolean(normTitleHint) &&
    (ROMAN_DISCIPLINE_KEYWORD_REGEX.test(examTitleHint) ||
      DISCIPLINE_PREFIX_STEMS.some(
        (pref) =>
          normTitleHint.split(" ").some((w) => w.startsWith(pref)) &&
          !effectiveSubjectTopics.some((st) => st.startsWith(pref))
      ));
  const titleIsCombinedMultiDiscipline = titleHasTargetSubject && titleHasForeignDiscipline;
  const titleIsPureForeign =
    titleHasForeignDiscipline &&
    !titleHasTargetSubject &&
    !/[&]|(?:\bet\b)/i.test(examTitleHint);

  const corpusVocabulary = new Set<string>();
  const specificCorpusVocabulary = new Set<string>();
  for (const l of usableLessons) {
    for (const t of normalizeText(l.cleanTitle).split(" ")) {
      if (t.length >= 4 && !STOPWORDS_FR.has(t)) {
        corpusVocabulary.add(t);
        if (!GENERIC_MEDICAL_BRIDGE_WORDS.has(t)) specificCorpusVocabulary.add(t);
      }
    }
    for (const kw of (l.keywords || []).slice(0, 45)) {
      if (kw.length >= 4) {
        corpusVocabulary.add(kw);
        if (!GENERIC_MEDICAL_BRIDGE_WORDS.has(kw)) specificCorpusVocabulary.add(kw);
      }
    }
  }
  const vocabularyMatches = (body: string) => {
    const normSeg = normalizeText(body.slice(0, 14000));
    let hits = 0;
    const vocab = specificCorpusVocabulary.size > 0 ? specificCorpusVocabulary : corpusVocabulary;
    for (const word of vocab) {
      if (normSeg.includes(word)) hits++;
    }
    return vocab.size > 0 && hits >= Math.min(6, Math.max(2, Math.floor(vocab.size * 0.06)));
  };

  const markers: number[] = [];
  let lineStart = 0;
  for (const line of text.split("\n")) {
    if (isSectionHeadingLine(line)) markers.push(lineStart);
    lineStart += line.length + 1;
  }

  if (markers.length > 0) {
    const segments = [0, ...markers]
      .filter((start, index) => (index === 0 ? start < markers[0] : true))
      .map((start, index, all) => {
        const end = index + 1 < all.length ? all[index + 1] : text.length;
        const body = text.slice(start, end);
        const isPreamble = start < markers[0];
        return { body, topic: isPreamble ? [] : headingTopicWords(body.split("\n")[0]) };
      });
    const topical = segments.filter((segment) => segment.topic.length > 0);

    if (topical.length > 0) {
      const headerMatches = (topic: string[]) => {
        if (subjectTopic.length > 0) {
          const matched = subjectTopic.filter((word) => topic.some((other) => sameTopicWord(word, other))).length;
          const covered = topic.filter((word) => subjectTopic.some((other) => sameTopicWord(word, other))).length;
          const matchedDiscriminative = effectiveSubjectTopics.some((word) =>
            topic.some((other) => sameTopicWord(word, other))
          );
          return matched > 0 && matchedDiscriminative && (matched === subjectTopic.length || covered === topic.length);
        }
        if (subjectAcronym) return topic.map((word) => word[0]).join("").includes(subjectAcronym);
        return false;
      };
      const canCompareNames = topical.some((segment) => headerMatches(segment.topic));
      if (
        !canCompareNames &&
        (subjectTopic.length > 0 || Boolean(subjectAcronym)) &&
        topical.every((segment) => ROMAN_DISCIPLINE_KEYWORD_REGEX.test(segment.topic.join(" ")))
      ) {
        // Filet de sécurité anti-faux-rejet pour PDF combinés (ex: Eval 2021/2019 Hemato & MS) dont
        // l'en-tête EC2 a été perdu à l'OCR : ne pas jeter le fichier s'il contient du contenu cible fort !
        const hasGenuineTargetContent =
          targetProfile !== null &&
          (fullDomainScore.targetHits >= 2 || (titleIsCombinedMultiDiscipline && fullDomainScore.targetHits >= 1));
        if (hasGenuineTargetContent && targetProfile) {
          const splitTail = trySplitCombinedExamByDomainReset(text, targetProfile);
          return {
            isolatedText: splitTail || text,
            isOtherSubjectOnly: false,
            wasExplicitlyIsolated: false,
            needsQuestionDomainFilter: true,
          };
        }
        return { isolatedText: "", isOtherSubjectOnly: true };
      }
      let current: boolean | null = null;
      const labels = segments.map((segment) => {
        if (segment.topic.length > 0) {
          current = canCompareNames ? headerMatches(segment.topic) : vocabularyMatches(segment.body);
        }
        return current;
      });

      if (labels.some((label) => label === true)) {
        if (labels.every((label) => label === true)) {
          return { isolatedText: text, isOtherSubjectOnly: false, wasExplicitlyIsolated: true };
        }
        return {
          isolatedText: segments
            .filter((_, index) => labels[index] === true)
            .map((segment) => segment.body)
            .join("\n\n"),
          isOtherSubjectOnly: false,
          wasExplicitlyIsolated: true,
        };
      }
      const undetermined = segments.filter(
        (segment, index) =>
          labels[index] === null &&
          /(?:^|\n)\s*(?:QCM|QNS|Q(?:uestion)?)\s*(?:n\s*[°o]?\s*)?\d{1,3}\b/i.test(segment.body)
      );
      if (undetermined.length > 0) {
        return {
          isolatedText: undetermined.map((segment) => segment.body).join("\n\n"),
          isOtherSubjectOnly: false,
        };
      }
      return { isolatedText: "", isOtherSubjectOnly: true };
    }
  }

  // Fallback sans marqueur de section :
  // 1) Rejette immédiatement les fichiers dont le nom ou le contenu est exclusivement étranger
  //    (ex. "exam 2018 hémato.pdf", "Exam 2019 Hémato corrigé- Td 1.pdf") AVANT tout parsing QCM.
  // 2) Pour les PDF combinés sans en-tête EC2 (ex. OCR brut d'Eval 2021 / Eval 2019 / Exam 2023),
  //    découpe sur la bascule de domaine / reset QCM et active le filtrage par question.
  if (text.length > 40 && (effectiveSubjectTopics.length > 0 || Boolean(subjectAcronym))) {
    const nonBannerHeadLines = text
      .slice(0, 1200)
      .split("\n")
      .slice(0, 16)
      .filter((line) => !isMultiSubjectBannerLine(line.trim()) && !/^UE\b/i.test(line.trim()))
      .join(" ");
    const normHead = normalizeText(nonBannerHeadLines);
    const normFull = normalizeText(text.slice(0, 35000));
    const fullWords = normFull.split(" ").filter((w) => w.length >= 4);
    const hasDiscriminativeSubjectInBody =
      effectiveSubjectTopics.length > 0
        ? effectiveSubjectTopics.every((st) => fullWords.some((w) => sameTopicWord(st, w)))
        : subjTokens.length > 0 && subjTokens.every((st) => normFull.includes(st));
    const hasSubjectInHeader =
      effectiveSubjectTopics.length > 0 &&
      effectiveSubjectTopics.every((st) =>
        normHead
          .split(" ")
          .filter((w) => w.length >= 4)
          .some((w) => sameTopicWord(st, w))
      );

    const explicitForeignInHeader =
      ROMAN_DISCIPLINE_KEYWORD_REGEX.test(nonBannerHeadLines) && !hasSubjectInHeader;

    // Garde-fou strict pour fichier mono-matière étranger (ex: "exam 2018 hémato.pdf", "Exam 2019 Hémato corrigé") :
    // ne jamais laisser des mots médicaux partagés (anémie, biopsie, corticoïdes) contourner l'exclusion.
    if (titleIsPureForeign) {
      const stronglyTargetBody =
        targetProfile !== null
          ? fullDomainScore.targetHits >= 2 && fullDomainScore.targetHits >= fullDomainScore.maxForeignHits
          : hasDiscriminativeSubjectInBody;
      if (!stronglyTargetBody) {
        return { isolatedText: "", isOtherSubjectOnly: true };
      }
    }

    // Garde-fou lexical même sur nom de fichier neutre : forte signature étrangère + 0 signature cible
    if (
      targetProfile !== null &&
      fullDomainScore.maxForeignHits >= 4 &&
      fullDomainScore.targetHits === 0 &&
      !hasSubjectInHeader
    ) {
      return { isolatedText: "", isOtherSubjectOnly: true };
    }

    // Fichier combiné sans en-tête explicite contenant BOTH étranger et cible -> séparation de domaine + filtre question
    if (
      targetProfile !== null &&
      fullDomainScore.maxForeignHits >= 2 &&
      fullDomainScore.targetHits >= 1
    ) {
      const splitTail = trySplitCombinedExamByDomainReset(text, targetProfile);
      return {
        isolatedText: splitTail || text,
        isOtherSubjectOnly: false,
        wasExplicitlyIsolated: false,
        needsQuestionDomainFilter: true,
      };
    }

    const vocabToCheck = specificCorpusVocabulary.size > 0 ? specificCorpusVocabulary : corpusVocabulary;
    let specificVocabHits = 0;
    for (const word of vocabToCheck) {
      if (normFull.includes(word)) specificVocabHits++;
    }
    const hasStrongTargetVocab =
      targetProfile !== null
        ? fullDomainScore.targetHits >= 2
        : vocabToCheck.size > 0 && specificVocabHits >= Math.min(4, Math.max(2, Math.ceil(vocabToCheck.size * 0.04)));

    if (!hasDiscriminativeSubjectInBody && !hasStrongTargetVocab && (explicitForeignInHeader || titleHasForeignDiscipline)) {
      return { isolatedText: "", isOtherSubjectOnly: true };
    }
  }

  return { isolatedText: text, isOtherSubjectOnly: false };
}

function stemTokenRoot(word: string): string {
  if (word.length <= 5) return word;
  return word.replace(/(?:aux|eaux|ments|ment|tions|tion|iques|ique|euses|euse|aires|aire|s|x)$/i, "");
}

const GENERIC_MEDICAL_BRIDGE_WORDS = new Set([
  "maladie", "maladies", "manifestation", "manifestations", "atteinte", "atteintes",
  "sequelle", "sequelles", "trouble", "troubles", "syndrome", "syndromes", "pathologie",
  "pathologies", "cours", "lecon", "chapitre", "generalite", "generalites", "introduction",
  "definition", "diagnostic", "traitement", "prise", "charge", "clinique", "cliniques",
  "paraclinique", "signe", "signes", "examen", "examens", "bilan", "evolution",
  "complication", "complications", "etiologie", "etiologies", "pronostic", "forme",
  "formes", "type", "types", "classification", "stade", "stades", "enfant", "enfants",
  "adulte", "adultes", "patient", "patiente", "homme", "femme", "douleur", "douleurs",
  "membre", "membres", "inferieur", "superieur", "articulation", "articulaire",
  "articulaires", "osseux", "osseuse", "osseuses", "osteo", "osteoarticulaire",
  "radiographie", "radiologique", "scanner", "irm", "biologie", "chirurgie",
  "chirurgical", "chirurgicale", "medical", "medicale", "orthopedique", "traumatisme",
  "traumatique", "rhumatisme", "inflammatoire", "chronique", "aigue", "aigu", "subaigue",
  "normale", "normal", "elevee", "augmentee", "diminuee", "etiopathogenie", "facteur",
]);

const MEDICAL_SHORT_ACRONYMS = new Set([
  "spa", "aji", "ppr", "led", "lca", "lcp", "pr", "bk", "crp", "hla", "acr", "oah", "toa",
  "avc", "tvp", "idm", "hta", "irc", "ira", "lcr", "snc", "snp", "atp", "adn", "arn",
]);

function matchQuestionToLessonUniversal(
  vignetteAndStem: string,
  optionsText: string,
  usableLessons: EBLesson[],
  idfMap: Map<string, number>,
  wasExplicitlyIsolated = false
): { lessonId: string; score: number; matchedTerms: string[] } | null {
  if (usableLessons.length === 0) return null;

  const rawPrimary = normalizeText(vignetteAndStem);
  const normSecondary = normalizeText(optionsText);
  const normPrimary = rawPrimary.length < 22 ? `${rawPrimary} ${normSecondary}`.trim() : rawPrimary;
  const primaryTokens = normPrimary.split(" ").filter((t) => t.length >= 2);
  const secondaryTokens = normSecondary.split(" ").filter((t) => t.length >= 2);
  const primaryTokenSet = new Set(primaryTokens);
  const secondaryTokenSet = new Set(secondaryTokens);
  const primaryRoots = new Set(primaryTokens.filter((t) => t.length >= 3).map(stemTokenRoot));
  const secondaryRoots = new Set(secondaryTokens.filter((t) => t.length >= 3).map(stemTokenRoot));

  let bestLessonId = "";
  let bestScore = 0;
  let bestTerms: string[] = [];
  let bestHasSpecificAnchor = false;

  for (const lesson of usableLessons) {
    let score = 0;
    const matchedTerms: string[] = [];
    let specificAnchorCount = 0;

    const titleWords = normalizeText(lesson.cleanTitle)
      .split(" ")
      .filter((t) => (t.length >= 3 || MEDICAL_SHORT_ACRONYMS.has(t)) && !STOPWORDS_FR.has(t));

    for (const tw of titleWords) {
      const isAcronym = MEDICAL_SHORT_ACRONYMS.has(tw);
      const isSpecificTitleWord = !GENERIC_MEDICAL_BRIDGE_WORDS.has(tw) && (tw.length >= 4 || isAcronym);
      const idf = idfMap.get(tw) || 1.4;
      const twRoot = stemTokenRoot(tw);
      const inPrimary = isAcronym
        ? primaryTokenSet.has(tw)
        : normPrimary.includes(tw) || (twRoot.length >= 4 && primaryRoots.has(twRoot));
      const inSecondary = isAcronym
        ? secondaryTokenSet.has(tw)
        : normSecondary.includes(tw) || (twRoot.length >= 4 && secondaryRoots.has(twRoot));
      if (inPrimary) {
        score += (isSpecificTitleWord ? 13.5 : 3.2) * idf;
        if (isSpecificTitleWord) specificAnchorCount += 2;
        if (!matchedTerms.includes(tw)) matchedTerms.push(tw);
      } else if (inSecondary) {
        score += (isSpecificTitleWord ? 4.5 : 0.8) * idf;
        if (isSpecificTitleWord) specificAnchorCount += 1;
        if (matchedTerms.length < 5 && !matchedTerms.includes(tw)) matchedTerms.push(tw);
      }
    }

    for (const bg of (lesson.discriminativePhrases || []).slice(0, 85)) {
      if (bg.length < 4) continue;
      const bgWords = bg.split(" ").filter((w) => w.length >= 3);
      const hasSpecificBgWord = bgWords.some((w) => !GENERIC_MEDICAL_BRIDGE_WORDS.has(w));
      const idf = idfMap.get(bg) || 1.9;
      if (normPrimary.includes(bg)) {
        score += (hasSpecificBgWord ? 11.5 : 3.0) * idf;
        if (hasSpecificBgWord) specificAnchorCount += 2;
        if (matchedTerms.length < 5 && !matchedTerms.includes(bg)) matchedTerms.push(bg);
      } else if (normSecondary.includes(bg)) {
        score += (hasSpecificBgWord ? 3.8 : 0.8) * idf;
        if (hasSpecificBgWord) specificAnchorCount += 1;
        if (matchedTerms.length < 5 && !matchedTerms.includes(bg)) matchedTerms.push(bg);
      }
    }

    for (const hd of (lesson.headings || []).slice(0, 40)) {
      const normHd = normalizeText(hd);
      const hdWords = normHd
        .split(" ")
        .filter((w) => (w.length >= 4 || MEDICAL_SHORT_ACRONYMS.has(w)) && !GENERIC_MEDICAL_BRIDGE_WORDS.has(w));
      if (normHd.length >= 5 && hdWords.length > 0 && normPrimary.includes(normHd)) {
        score += 14;
        specificAnchorCount += 2;
        if (matchedTerms.length < 5) matchedTerms.push(hd.slice(0, 35));
      } else if (normHd.length >= 6 && hdWords.length > 0 && normSecondary.includes(normHd)) {
        score += 4.5;
        specificAnchorCount += 1;
      }
    }

    for (const kw of (lesson.keywords || []).slice(0, 85)) {
      const isAcronym = MEDICAL_SHORT_ACRONYMS.has(kw);
      const isSpecificKw = !GENERIC_MEDICAL_BRIDGE_WORDS.has(kw) && (kw.length >= 5 || isAcronym);
      const idf = idfMap.get(kw) || 1.0;
      const kwRoot = stemTokenRoot(kw);
      const inPrimary = isAcronym
        ? primaryTokenSet.has(kw)
        : normPrimary.includes(kw) || (kwRoot.length >= 5 && primaryRoots.has(kwRoot));
      const inSecondary = isAcronym
        ? secondaryTokenSet.has(kw)
        : normSecondary.includes(kw) || (kwRoot.length >= 5 && secondaryRoots.has(kwRoot));
      if (inPrimary) {
        score += (isSpecificKw ? 3.6 : 0.7) * idf;
        if (isSpecificKw && (idf >= 1.35 || isAcronym)) specificAnchorCount += 1;
        if (matchedTerms.length < 5 && !matchedTerms.includes(kw)) matchedTerms.push(kw);
      } else if (inSecondary) {
        score += (isSpecificKw ? 1.4 : 0.2) * idf;
        if (isSpecificKw && idf >= 1.6) specificAnchorCount += 1;
      }
    }

    const minAnchors = wasExplicitlyIsolated ? 1 : 2;
    const hasSpecificAnchor = specificAnchorCount >= minAnchors;
    if (
      (hasSpecificAnchor && !bestHasSpecificAnchor) ||
      (hasSpecificAnchor === bestHasSpecificAnchor && score > bestScore)
    ) {
      bestScore = score;
      bestLessonId = lesson.id;
      bestTerms = matchedTerms;
      bestHasSpecificAnchor = hasSpecificAnchor;
    }
  }

  const minRequiredScore = wasExplicitlyIsolated ? 3.5 : 9.5;
  if (!bestLessonId || !bestHasSpecificAnchor || bestScore < minRequiredScore) return null;
  return { lessonId: bestLessonId, score: bestScore, matchedTerms: bestTerms };
}

function observedOptionCount(letters: string[]): number {
  const present = new Set(letters);
  const alphabet = "ABCDEFGHIJ";
  let highestIndex = -1;
  for (let i = 0; i < alphabet.length; i++) {
    if (present.has(alphabet[i])) highestIndex = i;
  }
  if (highestIndex >= 1 && present.size >= Math.max(2, highestIndex - 1)) {
    return highestIndex + 1;
  }
  let count = 0;
  let missing = 0;
  for (let i = 0; i < alphabet.length; i++) {
    if (present.has(alphabet[i])) count = i + 1;
    else if (++missing > 1 || !present.has(alphabet[i + 1])) break;
  }
  return count;
}

function detectSectionFormatHeaderLine(line: string): EBFormat | null {
  const t = line.trim();
  if (!t || t.length > 130) return null;
  if (/^(?:QCM|QNS|Q(?:uestion)?|N\s*[°o])\s*\d/i.test(t) || /^\d{1,3}\s*[.):/–-]/.test(t)) return null;
  if (/^[A-J]\s*[.):/–=-]\s+\S/i.test(t)) return null;

  if (/^(?:groupage|compl[eé]ments?\s+group[eé]s?|questions?\s+[àa]\s+r[eé]ponses?\s+group[eé]es?)\s*[:.]?\s*$/i.test(t)) {
    return "GROUPAGE";
  }
  if (
    /^(?:compl[eé]ments?\s+multiples?|qcm\s+[àa]\s+compl[eé]ments?\s+multiples?|questions?\s+[àa]\s+r[eé]ponses?\s+multiples?)\s*[:.]?(?:\s*(?:choisir|indiquer|cocher).*)?$/i.test(t) ||
    /^\(?\s*(?:choisir|indiquer|cocher)\s+la\s*\(\s*les\s*\)\s+(?:proposition|lettre|r[eé]ponse)/i.test(t)
  ) {
    return "COMPLEMENT_MULTIPLE";
  }
  if (
    /^(?:censure|compl[eé]ments?\s+in(?:corrects?|directs?|corr\w*))\s*[:.]?(?:\s*\(?indiquer\s+la\s+lettre.*)?$/i.test(t) ||
    /^\(?\s*(?:choisir|indiquer)\s+la\s+(?:proposition|lettre\s+correspondante?\s+[àa]\s+la\s+r[eé]ponse)\s+(?:incorrecte|inexacte|fausse)\s*\)?\s*[:.]?\s*$/i.test(t)
  ) {
    return "CENSURE";
  }
  if (
    /^(?:[eé]lection|compl[eé]ments?\s+corrects?|compl[eé]ment\s+simple)\s*[:.]?(?:\s*\(?indiquer\s+la\s+lettre.*)?$/i.test(t) ||
    /^\(?\s*(?:choisir|indiquer)\s+la\s+(?:proposition|lettre\s+correspondante?\s+[àa]\s+la\s+r[eé]ponse)\s+(?:correcte|exacte|vraie)\s*\)?\s*[:.]?\s*$/i.test(t)
  ) {
    return "ELECTION";
  }
  if (/^(?:jumelage|cause\s+[àa]\s+effet)\s*[:.]?\s*$/i.test(t)) {
    return "JUMELAGE";
  }
  if (/^association\s*[:.]?\s*$/i.test(t)) {
    return "ASSOCIATION";
  }
  return null;
}

function isFormatInstructionOrLegendLine(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  if (detectSectionFormatHeaderLine(t) !== null) return true;
  if (isSectionHeadingLine(t)) return true;
  if (/^(?:questions?\s+[àa]\s+choix\s+multiples?|r[eé]pondre|comment\s+r[eé]pondre|choisir\s+votre\s+r[eé]ponse\s+selon\s+le\s+code(?:\s+suivant)?)\s*[:.]?\s*$/i.test(t)) {
    return true;
  }
  if (
    /^(?:[□☐■▪▫•◦●∙·*–—-]|[A-E]\s*[.:)=–-])?\s*si\s+(?:seulement\s+\d|les\s+2\s+propositions|la\s+1\s*(?:re|[eè]re|er)\s+proposition|les\s+deux\s+propositions)/i.test(t)
  ) {
    return true;
  }
  if (/^(?:[□☐■▪▫•◦●∙·*–—-]|[E]\s*[.:)=–-])\s*autres?\s+choix\.?\s*$/i.test(t)) {
    return true;
  }
  if (/^corrects?\.?\s*$/i.test(t)) {
    return true;
  }
  if (/^(?:[A-E]\s*[:=]\s*vrai\s*[-–]\s*vrai|[C-E]\s*[:=]\s*(?:vrai|faux)\s*[-–]\s*(?:vrai|faux))/i.test(t)) {
    return true;
  }
  if (/^(?:dakar\s*,\s*le\s+\d|le\s+coordonnateur\b)/i.test(t)) {
    return true;
  }
  return false;
}

export function parseUniversalExamAnnale(
  rawText: string,
  usableLessons: EBLesson[],
  subjectName: string,
  idfMap: Map<string, number> = buildCorpusIdfMap(usableLessons),
  examTitleHint = ""
): {
  isOtherSubjectOnly: boolean;
  questionCount: number;
  caseCount: number;
  formatCounts: Partial<Record<EBFormat, number>>;
  lessonQcmCounts: Record<
    string,
    { blocks: number; qcm: number; summary?: string; weak?: boolean; verbatimSamples?: string[] }
  >;
  detectedGroupageCode: string;
  stemPatterns: string[];
  globalSamples: string[];
  observedQuestions: ObservedExamQuestion[];
  skippedNumbers: number[];
  inferredCaseEnds: number[];
} {
  if (isCachedAnnaleCrossContaminated(examTitleHint, rawText)) {
    return {
      isOtherSubjectOnly: true,
      questionCount: 0,
      caseCount: 0,
      formatCounts: {},
      lessonQcmCounts: {},
      detectedGroupageCode: "",
      stemPatterns: [],
      globalSamples: [],
      observedQuestions: [],
      skippedNumbers: [],
      inferredCaseEnds: [],
    };
  }

  const { isolatedText, isOtherSubjectOnly, wasExplicitlyIsolated, needsQuestionDomainFilter } =
    isolateSubjectSectionUniversal(rawText, subjectName, usableLessons, examTitleHint);
  const targetDisciplineProfile = findDisciplineProfile(subjectName);

  if (isOtherSubjectOnly || !isolatedText.trim()) {
    return {
      isOtherSubjectOnly: true,
      questionCount: 0,
      caseCount: 0,
      formatCounts: {},
      lessonQcmCounts: {},
      detectedGroupageCode: "",
      stemPatterns: [],
      globalSamples: [],
      observedQuestions: [],
      skippedNumbers: [],
      inferredCaseEnds: [],
    };
  }

  const isCodeLegend = (line: string) =>
    [...line.matchAll(/\b[A-J]\s*[:=]\s*(?:\d|autres?|tout|toutes|aucun|vrai|faux)/gi)].length >= 2;
  const splitInlineExamLine = (line: string): string => {
    if (isCodeLegend(line) || isFormatInstructionOrLegendLine(line)) return line;
    let out = line
      .replace(/(\S)[ \t]{2,}((?:\([A-Ja-j]\)|\[[A-Ja-j]\]|[A-Ja-j]\s*[.):/])\s+\S)/g, "$1\n$2")
      .replace(/(\S)[ \t]+((?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.)/:])\s+\S)/g, "$1\n$2")
      .replace(/(\S)[ \t]{2,}([A-Ja-j]\s*[-–—]\s+\S)/g, "$1\n$2")
      .replace(/(\S)[ \t]+([A-J][.)/:](?=[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ0-9«"(]))/g, "$1\n$2")
      .replace(/(\S)[ \t]{2,}([•□☐■▪▫◦●∙·]\s*\S)/g, "$1\n$2");
    if (
      /(?:^|\s)1\s*[.)/:–-]\s+\S+[\s\S]*\s2\s*[.)/:–-]\s+\S+[\s\S]*\s3\s*[.)/:–-]\s+\S+/.test(out) ||
      /^\s*[1-5]\s*[.)/:–-]\s+\S+[\s\S]*[ \t]{2,}[2-6]\s*[.)/:–-]\s+\S+/.test(out)
    ) {
      out = out.replace(/(\S)\s+([1-6]\s*[.)/:–-]\s+\S)/g, "$1\n$2");
    }
    return out;
  };
  const cleaned = isolatedText
    .replace(/[\uf0b7\uf0a7\uf071\uf0fc\uf06f\uf0d8\uf0a8\uf0fe\uf076\u274f\u2751\u2752❑➢►❖♦]/g, "•")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\u2007\u202f]/g, " ")
    .replace(/[\u200b-\u200d\ufeff\u00ad]/g, "")
    .replace(/--- PAGE \d+ ---/gi, "\n")
    .replace(/^([ \t]*)o[ \t]{2,}(?=[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ0-9«"(])/gm, "$1• ")
    .replace(/([^\n])\s+((?:QCM|QNS|Question|Q\s*\d)\s*(?:n\s*[°o]?\s*)?\d{1,3}(?:\s*\([A-Za-z]+\))?\s*[.:)-]?)/gi, "$1\n$2")
    .split("\n")
    .map(splitInlineExamLine)
    .join("\n");

  const legendLines = cleaned
    .split("\n")
    .filter((line) => isCodeLegend(line) && !/\bvrai\s*[-–]\s*vrai\b/i.test(line));
  let detectedGroupageCode =
    legendLines[0]?.match(/\bA\s*[:=].*/i)?.[0].replace(/\)\s*:?\s*$/, "").trim() || "";
  if (
    !detectedGroupageCode &&
    /si\s+seulement\s+1\s*,\s*2\s*,\s*3[\s\S]{0,160}si\s+seulement\s+1\s*,\s*3/i.test(cleaned)
  ) {
    detectedGroupageCode = "A= 1+2+3 B=1+3 C=2+4 D=4 E= autre choix";
  }

  const sectionFormatMarkers: Array<{ index: number; format: EBFormat }> = [];
  {
    let offset = 0;
    for (const line of cleaned.split("\n")) {
      const detectedFmt = detectSectionFormatHeaderLine(line);
      if (detectedFmt) {
        sectionFormatMarkers.push({ index: offset, format: detectedFmt });
      }
      offset += line.length + 1;
    }
  }
  if (!detectedGroupageCode && sectionFormatMarkers.some((m) => m.format === "GROUPAGE")) {
    const fullLegend = String(rawText || "")
      .split(/\r?\n/)
      .find((line) => isCodeLegend(line) && !/\bvrai\s*[-–]\s*vrai\b/i.test(line));
    if (fullLegend) {
      detectedGroupageCode = fullLegend.match(/\bA\s*[:=].*/i)?.[0].replace(/\)\s*:?\s*$/, "").trim() || "";
    }
  }

  const caseRegex =
    /(?:^|\n)\s*((?:[IVX]+\s*-\s*)?(?:c[aeo]?s?\s*(?:cl[ia]n?i?q\w*|claique|clnique|eliakqe|diaique|ciaique|cdinique|clinkgue|pratique)|cascunoue|dossier(?:\s+(?:clinique|documentaire))?|[eé]tude\s+de\s+cas|exercice|situation\s+(?:clinique|probl[eè]me)|observation\s+clinique)\s*(?:n\s*[°o]?\s*)?[0-9IVX]*)\s*[:.–—-]?\s*\n?\s*([^\n]+(?:\n(?!\s*(?:QCM|QNS|Question|Q\s*\d|\d{1,3}\s*[.)–-]|(?:GROUPAGE|CENSURE|[ÉE]LECTION|JUMELAGE|ASSOCIATION)\s*$))[^\n]+)*)/gim;
  const caseBlocks: Array<{ start: number; header: string; vignette: string }> = [];
  let cm: RegExpExecArray | null;
  while ((cm = caseRegex.exec(cleaned)) !== null) {
    const headerStr = (cm[1] || "Cas clinique").trim();
    const vignetteStr = (cm[2] || "").replace(/\s+/g, " ").trim();
    if (vignetteStr.length < 20) continue;
    caseBlocks.push({
      start: cm.index,
      header: headerStr,
      vignette: vignetteStr,
    });
  }

  const qRegex =
    /(?:^|\n)\s*(?:QCM\s*(?:n\s*[°o]?\s*)?(\d{1,3})(?:\s*\([A-Za-z]+\))?\s*[.:)/–-]*|QNS\s*(?:n\s*[°o]?\s*)?(\d{1,3})\s*[.:)/–-]*|Q(?:uestion)?\s*(?:n\s*[°o]?\s*)?(\d{1,3})(?:\s*\([A-Za-z]+\))?\s*[.:)/–-]+|(?:N\s*[°o]\s*)?(\d{1,3})\s*[-–.):/])(?:\s+|(?=[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ«"(]))/gim;
  const rawMatches: Array<{ index: number; num: number; explicit: boolean; isQnsTag: boolean; synthetic?: boolean }> = [];
  let m: RegExpExecArray | null;

  const openQuestionImperativeRegex =
    /^(?:\d{1,2}\s*[.)/:–-]\s*)?(?:d[eé]finir|d[eé]crire|[eé]num[eé]rer|citer|expliquer|donner|pr[eé]ciser|exposer|discuter|[eé]noncer|d[eé]tailler|comparer|r[eé]sumer|sch[eé]matiser)\b/i;

  while ((m = qRegex.exec(cleaned)) !== null) {
    const num = parseInt(m[1] || m[2] || m[3] || m[4], 10);
    const explicit = Boolean(m[1] || m[2] || m[3]);
    const isQnsTag = Boolean(m[2]);

    if (!explicit) {
      const afterText = cleaned.slice(m.index + m[0].length, m.index + m[0].length + 48);
      if (
        /^[\s\-–—>]*(?:\d+\s*[/-]\s*\d+|(?:min|mn|sec|ml|dl|mg|g\/d?l|g|kg|h|j|jours?|ans?|mois|semaines?|mmhg|mm3|mm|cm|fl|pg|ui|l|mmol|meq|kpa|µg|ng|%|°c|stade|type|grade)\b(?!['’]))/i.test(
          afterText
        )
      ) {
        continue;
      }
      // Rejette les grands nombres isolés > 60 sans préfixe QCM ni prédécesseurs séquentiels (ex. "120 mg" coupé sur 2 lignes)
      if (num > 60 && !rawMatches.some((prev) => prev.num >= num - 5 && prev.num < num)) {
        continue;
      }
    }

    if (!explicit && num >= 1 && num <= 6 && rawMatches.length > 0) {
      const prev = rawMatches[rawMatches.length - 1];
      const betweenText = cleaned.slice(prev.index, m.index);
      const currentLinePreview = cleaned.slice(m.index, m.index + 140).trimStart().split("\n")[0]?.trim() || "";
      const prevLinePreview = cleaned.slice(prev.index, prev.index + 140).trimStart().split("\n")[0]?.trim() || "";
      const isOpenQuestionSeries =
        openQuestionImperativeRegex.test(currentLinePreview) &&
        (prev.isQnsTag || openQuestionImperativeRegex.test(prevLinePreview) || currentLinePreview.length >= 35);
      const hasOptionsBetween =
        /(?:^|\n)[ \t]*(?:[□☐■▪▫•◦●∙·*–—-][ \t]*)?(?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.:)/–,\\-])\s*\S+[\s\S]*?(?:^|\n)[ \t]*(?:[□☐■▪▫•◦●∙·*–—-][ \t]*)?(?:\([B-J]\)|\[[B-J]\]|[B-J]\s*[.:)/–,\\-])\s*\S+/im.test(
          betweenText
        ) ||
        /(?:^|\n)[ \t]*(?:[□☐■▪▫•◦●∙·*–—]|-(?=[ \t]+\S))[ \t]*\S+[\s\S]*?(?:^|\n)[ \t]*(?:[□☐■▪▫•◦●∙·*–—]|-(?=[ \t]+\S))[ \t]*\S+/im.test(
          betweenText
        ) ||
        /\b(?:par\s*ce\s+que|cause\s+pour\s+laquelle)\b/i.test(betweenText) ||
        prev.isQnsTag ||
        /(?:[:?]\s*\n)(?:[ \t]*[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ0-9«"(][^\n]{2,180}\n){3,}/.test(betweenText);
      const matchPos = m.index;
      // Ne pas confondre la balise de format propre au QCM précédent (ex: "QCM 10\nGROUPAGE\n1. ...")
      // avec un en-tête de nouvelle section qui transformerait les assertions 1..4 en nouvelles questions.
      const hasSectionHeaderBetween = sectionFormatMarkers.some((marker) => {
        if (marker.index <= prev.index || marker.index >= matchPos) return false;
        if (prev.explicit) {
          const beforeMarker = cleaned.slice(prev.index, marker.index);
          const hasOptsBeforeMarker =
            /(?:^|\n)[ \t]*(?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.:)/–,\\-]|1\s*[.):/–-])[ \t]*\S+/im.test(beforeMarker) ||
            /\b(?:par\s*ce\s+que|cause\s+pour\s+laquelle)\b/i.test(beforeMarker);
          if (!hasOptsBeforeMarker) return false;
        }
        return true;
      });
      if (!isOpenQuestionSeries && !hasOptionsBetween && !hasSectionHeaderBetween) continue;
    }
    if (num >= 1 && num <= 150) {
      rawMatches.push({ index: m.index, num, explicit, isQnsTag });
    }
  }

  const optionLineInSegment =
    /(?:^|\n)[ \t]*(?:(?:[□☐■▪▫•◦●∙·*–—-][ \t]*)?(?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.:)/–,\\-])|[□☐■▪▫•◦●∙·*–—]|1\s*[.):/–-])\s*\S+/im;
  let maxPlausibleNum = 0;
  const matches = rawMatches.filter((cand, idx) => {
    if (cand.explicit) {
      if (cand.num > maxPlausibleNum && (maxPlausibleNum === 0 || cand.num <= maxPlausibleNum + 25)) {
        maxPlausibleNum = cand.num;
      }
      return true;
    }
    const nextIdx = idx + 1 < rawMatches.length ? rawMatches[idx + 1].index : cleaned.length;
    const candSlice = cleaned.slice(cand.index, nextIdx);
    const hasLetteredInSlice = /(?:^|\n)[ \t]*(?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.:)/–-])\s*\S+/im.test(candSlice);
    const hasJumelageInSlice = /\b(?:par\s*ce\s+que|cause\s+pour\s+laquelle)\b/i.test(candSlice);
    const hasStructInSlice = optionLineInSegment.test(candSlice) || hasJumelageInSlice;
    const isOpenPromptInSlice =
      candSlice.trim().length >= 24 && openQuestionImperativeRegex.test(candSlice.trim());

    // Jamais laisser passer un nombre nu isolé > 15 sans structure de choix ni verbe rédactionnel (ex: "120" de "120 mg")
    if (!hasStructInSlice && !isOpenPromptInSlice && cand.num > 15 && (maxPlausibleNum === 0 || cand.num > maxPlausibleNum + 10)) {
      return false;
    }
    if (rawMatches.length < 3) {
      if (!hasStructInSlice && !isOpenPromptInSlice && cand.num > 10) return false;
      if (cand.num > maxPlausibleNum) maxPlausibleNum = cand.num;
      return true;
    }
    if (maxPlausibleNum > 0 && cand.num > maxPlausibleNum + 15 && !hasLetteredInSlice && !hasJumelageInSlice) {
      return false;
    }
    if (idx === rawMatches.length - 1) {
      const prev = rawMatches[idx - 1];
      if (cand.num < prev.num && prev.num >= 5 && !hasStructInSlice && !isOpenPromptInSlice) return false;
      if (cand.num > maxPlausibleNum) maxPlausibleNum = cand.num;
      return true;
    }
    if (idx === 0) {
      if (!hasStructInSlice && !isOpenPromptInSlice && cand.num > 10) return false;
      maxPlausibleNum = cand.num;
      return true;
    }
    const prev = rawMatches[idx - 1];
    const next = rawMatches[idx + 1];
    if (prev.num < next.num && (cand.num > next.num + 1 || cand.num < prev.num) && next.num - prev.num <= 6) {
      if (!hasStructInSlice && !isOpenPromptInSlice) return false;
    }
    if (!hasStructInSlice && !isOpenPromptInSlice && Math.abs(cand.num - prev.num) > 8) {
      return false;
    }
    if (cand.num > maxPlausibleNum && (hasLetteredInSlice || cand.num <= maxPlausibleNum + 20)) {
      maxPlausibleNum = cand.num;
    }
    return true;
  });

  if (matches.length === 0) {
    const optBlockRegex =
      /(?:^|\n)[ \t]*(?:\(A\)|\[A\]|A\s*[.:)/–-])\s*\S+[\s\S]*?(?:^|\n)[ \t]*(?:\(B\)|\[B\]|B\s*[.:)/–-])\s*\S+/gim;
    let om: RegExpExecArray | null;
    while ((om = optBlockRegex.exec(cleaned)) !== null) {
      const before = cleaned.slice(0, om.index).trimEnd();
      const blockStart = before.lastIndexOf("\n") + 1;
      matches.push({ index: blockStart, num: matches.length + 1, explicit: false, isQnsTag: false, synthetic: true });
    }
  }

  // Fallback universel pour les QCM non numérotés ET sans lettres A..E (énoncé suivi de 2 à 8 puces)
  if (matches.length === 0) {
    const lines = cleaned.split("\n");
    const lineOffsets: number[] = [];
    let runningOffset = 0;
    for (const l of lines) {
      lineOffsets.push(runningOffset);
      runningOffset += l.length + 1;
    }
    const bulletTest = /^[ \t]*(?:[•□☐■▪▫◦●∙·*–—]|-(?=[ \t]+\S))[ \t]*\S/;
    let li = 0;
    while (li < lines.length) {
      const lineTrim = lines[li].trim();
      if (
        lineTrim.length >= 10 &&
        !bulletTest.test(lines[li]) &&
        !isCodeLegend(lines[li]) &&
        !isFormatInstructionOrLegendLine(lines[li])
      ) {
        let nextNonEmpty = li + 1;
        while (nextNonEmpty < lines.length && !lines[nextNonEmpty].trim()) nextNonEmpty++;
        let bulletRun = 0;
        let scanIdx = nextNonEmpty;
        while (scanIdx < lines.length) {
          const st = lines[scanIdx].trim();
          if (!st) {
            scanIdx++;
            continue;
          }
          if (bulletTest.test(lines[scanIdx])) {
            bulletRun++;
            scanIdx++;
          } else {
            break;
          }
        }
        if (bulletRun >= 2 && bulletRun <= 8) {
          matches.push({
            index: lineOffsets[li],
            num: matches.length + 1,
            explicit: false,
            isQnsTag: false,
            synthetic: true,
          });
          li = scanIdx;
          continue;
        }
      }
      li++;
    }
  }

  // Détection de vignettes cliniques sans titre explicite ("Un(e) patient(e)/homme/femme/enfant de X ans consulte/est hospitalisé(e)...")
  // placées en paragraphe autonome avant un bloc de questions (jamais dans l'énoncé d'un QCM isolé).
  if (matches.length >= 2) {
    const untitledVignetteRegex =
      /(?:^|\n)[ \t]*((?:Un|Une)\s+(?:patient[e]?|homme|femme|jeune\s+(?:homme|femme|fille|gar[cç]on)|enfant|gar[cç]on|fille|fillette|nourrisson|sujet|malade|monsieur|madame)\b[^.\n]{0,110}\b(?:\d{1,2}\s*ans|[âa]g[ée]e?\s+de\s+\d{1,2})[^\n]*(?:\n(?!\s*(?:QCM|QNS|Question|Q\s*\d|\d{1,3}\s*[.)–-]|[A-J]\s*[.):/–-]|(?:GROUPAGE|CENSURE|[ÉE]LECTION|JUMELAGE|ASSOCIATION)\s*$))[^\n]+)*)/gim;
    let um: RegExpExecArray | null;
    while ((um = untitledVignetteRegex.exec(cleaned)) !== null) {
      const vigStart = um.index;
      const vigText = (um[1] || "").replace(/\s+/g, " ").trim();
      if (vigText.length < 65) continue;
      if (
        !/\b(?:consulte|est\s+(?:re[cç]u|hospitalis|adress|amen|admis|vu|examin)|vous\s+est\s+adress|pr[eé]sente|se\s+pr[eé]sente|vient\s+en\s+consultation)\b/i.test(
          vigText
        )
      ) {
        continue;
      }
      // Ignorer si déjà couvert par un Cas clinique explicite juste au-dessus
      const alreadyCovered = caseBlocks.some((cb) => vigStart >= cb.start && vigStart - cb.start <= cb.vignette.length + 120);
      if (alreadyCovered) continue;
      // Ignorer si cette vignette se trouve à l'intérieur de l'énoncé d'un QCM (avant ses options)
      const prevMatch = [...matches].reverse().find((qm) => qm.index <= vigStart);
      if (prevMatch) {
        const sincePrev = cleaned.slice(prevMatch.index, vigStart);
        const prevAlreadyHadOptions =
          /(?:^|\n)[ \t]*(?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.:)/–,\\-]|1\s*[.):/–-])[ \t]*\S+/im.test(sincePrev) ||
          /\b(?:par\s*ce\s+que|cause\s+pour\s+laquelle)\b/i.test(sincePrev);
        if (!prevAlreadyHadOptions) continue;
      }
      const nextMatch = matches.find((qm) => qm.index > vigStart);
      if (!nextMatch || nextMatch.index - (vigStart + um[0].length) > 220) continue;
      caseBlocks.push({
        start: vigStart,
        header: `Cas clinique ${caseBlocks.length + 1}`,
        vignette: vigText,
      });
    }
    caseBlocks.sort((a, b) => a.start - b.start);
  }

  const stripQuestionNumber = (value: string) =>
    value
      .replace(/^\s*(?:QCM|QNS|Question|Q|N\s*[°o])\s*(?:n\s*[°o]?\s*)?\d+\s*(?:\(([A-Za-z]+)\))?\s*[.:)/–-]*\s*/i, (_, tag: string) =>
        tag ? `(${tag}) ` : ""
      )
      .replace(/^\s*\d+\s*[.:)/–-]\s*/, "")
      .replace(/^\s*[–—]\s*/, "");
  const formatLabel =
    /^\(?\s*(ÉLECTION|ELECTION|CENSURE|GROUPAGE|JUMELAGE|ASSOCIATION|COMPL[ÉE]MENTS?[\s_-]+MULTIPLES?|QNS|J)\s*\)?\b\s*[-:–—]?\s*/i;
  const hasOptionMarkerInSlice = (slice: string) =>
    /(?:^|\n)[ \t]*(?:(?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.:)/–,\\-])|1\s*[.):/–-]|[□☐■▪▫•◦●∙·*–—])[ \t]*\S+/im.test(slice) ||
    /\b(?:par\s*ce\s+que|cause\s+pour\s+laquelle)\b/i.test(slice);

  const blocks = matches.map((question, index) => {
    let end = index + 1 < matches.length ? matches[index + 1].index : cleaned.length;
    const nextCase = caseBlocks.find((cb) => cb.start > question.index && cb.start < end);
    if (nextCase) end = nextCase.start;
    const firstLineEnd = cleaned.indexOf("\n", question.index + 1);
    const ownFormatLineLimit = firstLineEnd !== -1 ? firstLineEnd + 2 : question.index + 12;
    const nextFormatHeader = sectionFormatMarkers.find((marker) => {
      if (marker.index <= ownFormatLineLimit || marker.index >= end) return false;
      const between = cleaned.slice(question.index, marker.index).trim();
      if (between.length < 25) return false;
      // Ne tronque le bloc que si des propositions/assertions ont DÉJÀ commencé avant ce marqueur de format
      // (sinon le marqueur comme "QCM 17\nParmi les molécules...\nCENSURE\nA. ..." appartient à CETTE question !).
      return hasOptionMarkerInSlice(between);
    });
    if (nextFormatHeader) end = nextFormatHeader.index;

    let activeSectionFormat: EBFormat | undefined;
    let internalExplicitFormat: EBFormat | undefined;
    for (const marker of sectionFormatMarkers) {
      if (marker.index <= question.index) {
        activeSectionFormat = marker.format;
      } else if (marker.index < end) {
        const beforeMarker = cleaned.slice(question.index, marker.index);
        if (!hasOptionMarkerInSlice(beforeMarker)) {
          internalExplicitFormat = marker.format;
          activeSectionFormat = marker.format;
        }
      } else {
        break;
      }
    }

    const raw = cleaned.slice(question.index, end).trim();
    const withoutLegend = raw
      .split("\n")
      .filter((line, lineIdx) => lineIdx === 0 || (!isCodeLegend(line) && !isFormatInstructionOrLegendLine(line)))
      .join("\n");
    const rawOptionMatch =
      /(?:^|\n)[ \t]*(?:(?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.:)/–,\\-])|1\s*[.):/–-]|[□☐■▪▫•◦●∙·*–—]|-(?=[ \t]+\S)|\.(?=[ \t]*[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ0-9«"(]))[ \t]*\S/im.exec(
        withoutLegend
      );
    // La ligne 0 (index 0) est l'en-tête/énoncé de la question (ex: "1. Définir..."), jamais une option de la question.
    const option = rawOptionMatch && rawOptionMatch.index > 0 ? rawOptionMatch : null;
    const withoutLegendLines = withoutLegend.split("\n");
    const firstLineOnlyNumber =
      stripQuestionNumber(withoutLegendLines[0] || "").replace(formatLabel, "").trim().length === 0;
    const secondLineLooksLikeOption =
      !option &&
      firstLineOnlyNumber &&
      withoutLegendLines.length >= 3 &&
      !/[?:]\s*$/.test((withoutLegendLines[1] || "").trim()) &&
      (withoutLegendLines[1] || "").trim().length <= 60;
    const stem = option
      ? withoutLegend.slice(0, option.index).trim()
      : secondLineLooksLikeOption
      ? (withoutLegendLines[0] || "").trim()
      : withoutLegendLines.slice(0, 2).join(" ").trim();
    const numbered = stripQuestionNumber(stem);
    const label = numbered.match(formatLabel)?.[1];
    const normalizedLabel = label
      ? normalizeText(label)
          .replace(/\s+/g, "_")
          .replace(/^complements?_multiples?$/, "COMPLEMENT_MULTIPLE")
          .replace(/^j$/, "JUMELAGE")
          .toUpperCase()
      : undefined;
    const explicitFormat = (normalizedLabel || internalExplicitFormat) as ObservedExamQuestion["format"] | undefined;
    const cleanStem = numbered.replace(formatLabel, "").replace(/\s+/g, " ").trim();
    return {
      raw,
      withoutLegend,
      stem,
      cleanStem,
      explicitFormat,
      activeSectionFormat,
      options: option
        ? withoutLegend.slice(option.index).trim()
        : secondLineLooksLikeOption
        ? withoutLegendLines.slice(1).join("\n").trim()
        : "",
      hadPreQcmStem: false,
    };
  });

  // Récupération de la mise en page UCAD "énoncé AVANT QCM N" (Exam 2025, Eval 2019, Exam 2023-2024) :
  // Lorsqu'un bloc commence par "QCM N\nFORMAT\nA. ..." sans énoncé après "QCM N", on détache proprement
  // la question / évolution clinique terminale collée après la dernière option de QCM N-1 (ou à la fin de la vignette).
  const preQcmLeadOrQuestionStartRegex =
    /^(?:Pour\b|Parmi\b|Parrni\b|Quel(?:le)?s?\b|[ÀA]\s+qu[ce]l(?:le)?s?\b|Comment\b|Devant\b|[ÀA]\s+l['’]examen|L['’]examen|Les\s+examens|Le\s+bilan|La\s+radiographie|1a\s+adingraphie|En\s+outre|En\s+plus|L['’][eé]volution|Apr[eè]s\b|Dans\s+les\s+ant[eé]c[eé]dents|Le\s+patient|La\s+patiente|Il\s+se\s+plaint|Elle\s+se\s+plaint|Il\s+existe|Elle\s+pr[eé]sente|Le\s+compte\s+rendu|Un\s+frottis|L['’]aspect\s+de|Ces\s+l[eé]sions|Qu['’]|Oucl|Qucl|Qurlles|Parn|Fn\s+plus)/i;
  const optionLineStartRegex =
    /^[ \t]*(?:[□☐■▪▫•◦●∙·*–—-][ \t]*)?(?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.:)/–,;\\-]|[1-6]\s*[.)/:–,\\-]|[A-E]\s+[A-ZÀ-Ý])/;

  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].cleanStem.length >= 12) continue;

    // Sous-cas A : première question juste après une vignette de Cas clinique dont la dernière phrase est l'interrogation
    const precedingCase = [...caseBlocks].reverse().find((cb) => cb.start < matches[i].index);
    const isFirstInCase =
      Boolean(precedingCase) &&
      (i === 0 || matches[i - 1].index < precedingCase!.start);

    if (isFirstInCase && precedingCase) {
      const vig = precedingCase.vignette.trim();
      const tailQuestionMatch = vig.match(
        /(?:^|[.!?]\s+)((?:Pour|Parmi|Parrni|Qu[ce]l(?:le)?s?|[ÀA]\s+qu[ce]l(?:le)?s?|Comment|D?evant\s+ce|Qu['’]|Oucl)[^.!?]{10,220}[?:]?)\s*$/i
      );
      if (tailQuestionMatch && tailQuestionMatch[1].trim().length >= 12) {
        const extracted = tailQuestionMatch[1].trim();
        blocks[i].cleanStem = extracted;
        blocks[i].stem = extracted;
        blocks[i].hadPreQcmStem = true;
        continue;
      }
    }

    // Sous-cas B : énoncé / évolution clinique collé à la fin du bloc précédent QCM N-1 après sa dernière option
    if (i > 0 && !isFirstInCase) {
      const prevLines = blocks[i - 1].withoutLegend.split("\n");
      let lastOptIdx = -1;
      for (let li = 0; li < prevLines.length; li++) {
        if (optionLineStartRegex.test(prevLines[li])) {
          lastOptIdx = li;
        }
      }
      if (lastOptIdx >= 0 && lastOptIdx < prevLines.length - 1) {
        // Cherche le premier début de phrase clinique / question après la dernière ligne d'option
        let splitIdx = -1;
        for (let li = lastOptIdx + 1; li < prevLines.length; li++) {
          const lt = prevLines[li].trim();
          if (!lt) continue;
          const tailCombined = prevLines.slice(li).map((l) => l.trim()).filter(Boolean).join(" ");
          const endsLikePrompt = /[?:]\s*$|\b(?:quel(?:le)?s?|comment)\b[\s\S]{3,100}[?7]\s*$/i.test(tailCombined);
          if (
            preQcmLeadOrQuestionStartRegex.test(lt) ||
            (endsLikePrompt && /^[A-ZÀ-Ý]/.test(lt) && tailCombined.length >= 20)
          ) {
            splitIdx = li;
            break;
          }
        }
        if (splitIdx > lastOptIdx) {
          const stolenLines = prevLines.slice(splitIdx).map((l) => l.trim()).filter(Boolean);
          const stolenStem = stolenLines.join(" ").replace(/\s+/g, " ").trim();
          if (stolenStem.length >= 12 && stolenStem.length <= 450) {
            const keptPrevWithoutLegend = prevLines.slice(0, splitIdx).join("\n").trimEnd();
            blocks[i - 1].withoutLegend = keptPrevWithoutLegend;
            const firstStolen = stolenLines[0];
            const rawCutIdx = blocks[i - 1].raw.lastIndexOf(firstStolen);
            if (rawCutIdx > 0) {
              blocks[i - 1].raw = blocks[i - 1].raw.slice(0, rawCutIdx).trimEnd();
            }
            const optCutIdx = blocks[i - 1].options.lastIndexOf(firstStolen);
            if (optCutIdx > 0) {
              blocks[i - 1].options = blocks[i - 1].options.slice(0, optCutIdx).trimEnd();
            }
            blocks[i].cleanStem = stolenStem;
            blocks[i].stem = stolenStem;
            blocks[i].hadPreQcmStem = true;
          }
        }
      }
    }
  }

  const cohesionStopwords = new Set(
    [
      ...STOPWORDS_FR,
      ...STRUCTURAL_HEADER_WORDS,
      "elements", "suivants", "suivantes", "propositions", "caracteristiques", "criteres", "affirmations",
      "enonces", "reponses", "exacte", "exactes", "correcte", "correctes", "fausse", "fausses", "vraie",
      "vraies", "parmi", "concernant", "cocher", "choisir", "indiquer", "identifier", "citer", "permettent",
      "peuvent", "caracterise", "observe", "utilise", "principal", "principale", "different", "differentes",
      "laquelle", "lequel", "lesquels", "lesquelles", "quelle", "quelles", "quels", "diagnostic", "traitement",
      "patient", "patiente", "maladie", "syndrome", "signes", "cause", "causes", "anticorps", "manifestations",
    ].map((word) => word.slice(0, 7))
  );
  const roots = (value: string) =>
    new Set(
      normalizeText(value)
        .split(" ")
        .filter((word) => word.length >= 5 && !cohesionStopwords.has(word.slice(0, 7)))
        .map((word) => word.slice(0, 7))
    );
  const documentFrequency = new Map<string, number>();
  for (const block of blocks) {
    for (const root of roots(block.cleanStem)) {
      documentFrequency.set(root, (documentFrequency.get(root) || 0) + 1);
    }
  }
  const caseContinuityCueRegex =
    /\b(?:vous|votre|vos|ci dessus|precedemment|precedent\w*|plus tard|ulterieurement|retenu\w*|evoqu\w*|suspect\w*|envisag\w*|chez lui|chez elle|ce patient|cette patiente|ce malade|cette malade|cet enfant|ce cas|ce dossier|ce contexte|cette situation|ce document|ce texte|cet extrait|cet exercice|l enonce|a l examen|examen physique|les examens complementaires|l evolution|ces lesions|ces manifestations|ces anomalies|ces troubles|ces tumefactions|ces signes|cette affection|cette maladie|cette anomalie|cette sclerose|ce tableau|ce diagnostic|ce bilan|pour confirmer|en outre|en plus)\b/;
  const inferredCaseEnds: number[] = [];
  const caseRanges = caseBlocks.map((cb, index) => {
    const next = caseBlocks[index + 1]?.start ?? cleaned.length;
    const first = matches.findIndex((question) => question.index >= cb.start && question.index < next);
    if (first < 0) return { ...cb, end: cb.start };
    const strongCaseEndRegex =
      /(?:^|\n)[ \t]*(?:II\s*[.)-]?\s*QCM\b|DEUXI[ÈE]ME\s+PARTIE|2[ÈE]?ME\s+PARTIE|QUESTIONS?\s+ISOL[ÉE]ES?|QCM\s+(?:HORS\s+CAS|GROUPAGE|:)|R[ÉE]PONSES\s*:)/im;
    const softFormatHeaderRegex =
      /(?:^|\n)[ \t]*(?:QUESTIONS?\s+(?:[ÀA]\s+CHOIX\s+MULTIPLES?|[ÀA]\s+R[ÉE]PONSES\s+GROUP[ÉE]ES)|(?:GROUPAGE|CENSURE|[ÉE]LECTION|JUMELAGE|ASSOCIATION|COMPL[ÉE]MENTS?[ _-]+MULTIPLES?)\s*[:(]|COMMENT\s+R[ÉE]PONDRE\b)/gim;
    const tail = cleaned.slice(matches[first].index, next);
    const strongBoundary = strongCaseEndRegex.exec(tail);
    let end = strongBoundary ? matches[first].index + strongBoundary.index : next;
    let hasExplicitBoundary = Boolean(strongBoundary);

    const vignetteRoots = roots(cb.vignette);
    const initialContextRoots = new Set(vignetteRoots);
    const allInWindow = matches.map((q, i) => ({ ...q, i })).filter((q) => q.index >= cb.start && q.index < end);
    // Un en-tête de format ("GROUPAGE :", "CENSURE :", "Comment répondre") ne termine un cas clinique
    // que si la question immédiatement suivante ne présente AUCUN lien anaphorique ni lexical avec le cas.
    let softMatch: RegExpExecArray | null;
    while ((softMatch = softFormatHeaderRegex.exec(cleaned.slice(matches[first].index, end))) !== null) {
      const absPos = matches[first].index + softMatch.index;
      const qAfter = allInWindow.find((q) => q.index >= absPos);
      if (!qAfter) continue;
      for (const qBefore of allInWindow) {
        if (qBefore.index >= absPos) break;
        for (const r of roots(blocks[qBefore.i].cleanStem)) initialContextRoots.add(r);
      }
      const nextStemNorm = normalizeText(blocks[qAfter.i].cleanStem);
      const nextHasCue = caseContinuityCueRegex.test(nextStemNorm) || blocks[qAfter.i].hadPreQcmStem;
      const nextReferenced = [...nextStemNorm.matchAll(/\b(?:ce|cet|cette|ces|le|la|les|l)\s+(\w{5,})/g)].some(
        (entry) => vignetteRoots.has(entry[1].slice(0, 7))
      );
      const nextShared = [...roots(nextStemNorm)].some(
        (root) => initialContextRoots.has(root) && (documentFrequency.get(root) || 0) <= 2
      );
      if (!nextHasCue && !nextReferenced && !nextShared) {
        end = absPos;
        hasExplicitBoundary = true;
        break;
      }
    }

    const candidates = matches.map((q, i) => ({ ...q, i })).filter((q) => q.index >= cb.start && q.index < end);
    const contextRoots = new Set(vignetteRoots);
    let lastLinked = 0;
    candidates.forEach((question, position) => {
      const stem = normalizeText(blocks[question.i].cleanStem);
      const cue = caseContinuityCueRegex.test(stem) || blocks[question.i].hadPreQcmStem;
      const referenced = [...stem.matchAll(/\b(?:ce|cet|cette|ces|le|la|les|l)\s+(\w{5,})/g)].some((entry) =>
        vignetteRoots.has(entry[1].slice(0, 7))
      );
      const shared = [...roots(stem)].some((root) => contextRoots.has(root) && (documentFrequency.get(root) || 0) <= 2);
      const previous = position > 0 ? blocks[candidates[position - 1].i].raw : "";
      const previousTail = previous
        .split("\n")
        .slice(-2)
        .filter(
          (line) =>
            line.trim() &&
            !/^[ \t]*(?:[A-J]|\d+)\s*[.:)-]/i.test(line) &&
            !strongCaseEndRegex.test(line) &&
            !isFormatInstructionOrLegendLine(line) &&
            !/^[ \t]*(?:QCM|QNS|Q(?:uestion)?)\s*\d/i.test(line)
        );
      if (position === 0 || cue || referenced || shared || previousTail.length > 0) lastLinked = position;
      for (const root of roots(blocks[question.i].cleanStem)) contextRoots.add(root);
    });
    if (!hasExplicitBoundary && candidates.length - lastLinked - 1 >= 2) {
      end = candidates[lastLinked + 1].index;
      inferredCaseEnds.push(candidates[lastLinked].num);
    }
    return { ...cb, end };
  });

  const allFormatCounts: Partial<Record<EBFormat, number>> = {};
  const observedQuestions: ObservedExamQuestion[] = [];
  const skippedNumbers: number[] = [];
  const lessonQcmCounts: Record<
    string,
    { blocks: number; qcm: number; summary?: string; weak?: boolean; verbatimSamples?: string[] }
  > = {};
  const lessonCaseSet = new Map<string, Set<string>>();
  const lessonTopicsSummary = new Map<string, Set<string>>();
  const stemPatterns: string[] = [];
  const globalSamples: string[] = [];
  const allActiveCaseKeys = new Set<string>();
  const parsedLegendCount = new Set(
    [...detectedGroupageCode.matchAll(/\b([A-J])\s*[:=]/g)].map((entry) => entry[1].toUpperCase())
  ).size;
  const groupageCodeOptionCount = parsedLegendCount || (sectionFormatMarkers.some((m) => m.format === "GROUPAGE") ? 5 : 0);
  const tagPrefix = examTitleHint ? `[${cleanLessonTitle(examTitleHint)}] ` : "";

  let validQuestionBlocksCount = 0;
  const seenIntraPdfQuestionFps = new Set<string>();
  const hasExplicitComplementMultipleSection =
    sectionFormatMarkers.some((marker) => marker.format === "COMPLEMENT_MULTIPLE") ||
    blocks.some((b) => b.explicitFormat === "COMPLEMENT_MULTIPLE");
  const isUcadDocimologyExam =
    !hasExplicitComplementMultipleSection &&
    (Boolean(detectedGroupageCode) ||
      sectionFormatMarkers.some((marker) =>
        ["GROUPAGE", "CENSURE", "ELECTION", "JUMELAGE"].includes(marker.format)
      ) ||
      blocks.some(
        (b) =>
          b.explicitFormat !== undefined &&
          ["GROUPAGE", "CENSURE", "ELECTION", "JUMELAGE"].includes(b.explicitFormat)
      ));

  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index;
    const {
      raw: rawQBlock,
      withoutLegend,
      stem: stemPart,
      cleanStem: rawCleanStemLine,
      options: optionsPart,
      explicitFormat,
      activeSectionFormat,
    } = blocks[i];
    const normQ = normalizeText(withoutLegend);

    const optionLetterMatches = [
      ...withoutLegend.matchAll(
        /(?:^|\n)[ \t]*(?:[□☐■▪▫•◦●∙·*-][ \t]*)?(?:\(([A-J])\)|\[([A-J])\]|([A-J])\s*[.:)/–,;\\-])(?:\s+|(?=[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ0-9«"(]))\S+/gim
      ),
    ];
    const optionLetters = optionLetterMatches
      .map((match) => (match[1] || match[2] || match[3] || "").toUpperCase())
      .filter(Boolean);
    const letteredOptionCount = observedOptionCount(optionLetters);
    const hasLetteredOptions = letteredOptionCount >= 2 || new Set(optionLetters).size >= 2;

    const numberedAssertionMatches = [
      ...withoutLegend.matchAll(/(?:^|\n)[ \t]*([1-6])\s*[.)/:–,\\-]\s+([^\n]+)/gim),
    ];
    const romanAssertionMatches = [
      ...withoutLegend.matchAll(/(?:^|\n)[ \t]*(I|II|III|IV|V|VI)\s*[.)/:–-]\s+([^\n]+)/gim),
    ];
    const distinctArabicNums = new Set(numberedAssertionMatches.map((numMatch) => Number(numMatch[1])));
    const hasNumberedAssertions =
      distinctArabicNums.size >= 3 ||
      (distinctArabicNums.size >= 2 &&
        (activeSectionFormat === "GROUPAGE" || Boolean(detectedGroupageCode) || Boolean(explicitFormat))) ||
      romanAssertionMatches.length >= 3;

    const bulletItems: string[] = [];
    if (!hasLetteredOptions && !hasNumberedAssertions) {
      const linesAfterFirst = withoutLegend.split("\n").slice(1);
      const bulletLineRegex =
        /^[ \t]*(?:[□☐■▪▫•◦●∙·*–—]|-(?=[ \t]+\S)|\.(?=[ \t]*[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ0-9«"(]))[ \t]*(\S.*)$/;
      for (const rawLine of linesAfterFirst) {
        const trimmed = rawLine.trim();
        if (!trimmed) continue;
        const bm = rawLine.match(bulletLineRegex);
        if (bm) {
          bulletItems.push(bm[1].replace(/\s+/g, " ").trim());
        } else if (bulletItems.length > 0 && !/^(?:QCM|QNS|Q(?:uestion)?)\s*\d/i.test(trimmed)) {
          bulletItems[bulletItems.length - 1] = `${bulletItems[bulletItems.length - 1]} ${trimmed}`
            .replace(/\s+/g, " ")
            .trim();
        }
      }
    }
    const bulletChoicesCount = bulletItems.length;
    const hasBulletedOptions = bulletChoicesCount >= 2 && bulletChoicesCount <= 8;

    const assertionReason =
      /\b(?:par\s*ce\s+que|cause\s+pour\s+laquelle|relation\s+de\s+cause\s+[àa]\s+effet)\b/i.test(withoutLegend) ||
      (activeSectionFormat === "JUMELAGE" && distinctArabicNums.size >= 2) ||
      (distinctArabicNums.has(1) &&
        distinctArabicNums.has(2) &&
        !distinctArabicNums.has(3) &&
        /(?:^|\n)[ \t]*(?:et|car|par\s*ce\s+que|cause\s+pour\s+laquelle)[ \t]*(?:\n|$)/im.test(withoutLegend));

    const unmarkedPropItems: string[] = [];
    if (!hasLetteredOptions && !hasNumberedAssertions && !hasBulletedOptions && !assertionReason) {
      const nonEmptyLines = withoutLegend
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !isFormatInstructionOrLegendLine(l));
      if (nonEmptyLines.length >= 3) {
        let stemLineCount = 1;
        const firstLineStripped = stripQuestionNumber(nonEmptyLines[0]).trim();
        if (
          firstLineStripped.length > 0 &&
          !/[:?.]$|\b(?:sont|est|suivantes?|suivants?|fausse|exacte|laquelle|lequel|lesquels|lesquelles|sauf\s+un)\s*$/i.test(
            firstLineStripped
          ) &&
          nonEmptyLines.length >= 5
        ) {
          stemLineCount = 2;
        }
        const stemCombined = nonEmptyLines.slice(0, stemLineCount).join(" ").trim();
        const hasStrongStemCue = /[:?]\s*$/.test(stemCombined) || Boolean(activeSectionFormat) || Boolean(explicitFormat);
        const rawCandidateLines = nonEmptyLines
          .slice(stemLineCount)
          .map((l) => l.replace(/^[ \t]*(?:[A-J1-6][ \t]*[.:)/–,\\-]|[□☐■▪▫•◦●∙·*–—-])[ \t]*/i, "").trim())
          .filter((l) => l.length >= 2 && l.length <= 280);

        // Regroupe les lignes de continuation coupées en milieu de phrase dans les PDF sans puces ni lettres A..E
        const mergedCandidates: string[] = [];
        for (const cl of rawCandidateLines) {
          const prevCandidate = mergedCandidates[mergedCandidates.length - 1] || "";
          if (
            mergedCandidates.length > 0 &&
            /^[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ0-9«"(]/.test(prevCandidate) &&
            /^[a-zàâäéèêëîïôöùûüç(]/.test(cl) &&
            !/[.;!?]$/.test(prevCandidate)
          ) {
            mergedCandidates[mergedCandidates.length - 1] = `${prevCandidate} ${cl}`
              .replace(/\s+/g, " ")
              .trim();
          } else {
            mergedCandidates.push(cl);
          }
        }

        const minUnmarked = hasStrongStemCue ? 2 : 3;
        const maxUnmarked = hasStrongStemCue ? 8 : 7;
        if (mergedCandidates.length >= minUnmarked && mergedCandidates.length <= maxUnmarked) {
          unmarkedPropItems.push(...mergedCandidates);
        }
      }
    }
    const hasUnmarkedPropOptions = unmarkedPropItems.length >= 2 && unmarkedPropItems.length <= 8;

    const hasDocumentQnsBanner =
      /\b(?:questions?\s+r[eé]dactionnelles?|qroc|qns|questions?\s+[àa]\s+r[eé]ponses?\s+(?:ouvertes?|courtes?))\b/i.test(
        cleaned.slice(0, 600)
      );
    const isImplicitOpenQns =
      !hasLetteredOptions &&
      !hasBulletedOptions &&
      !hasNumberedAssertions &&
      !hasUnmarkedPropOptions &&
      !assertionReason &&
      !explicitFormat &&
      rawCleanStemLine.length >= 22 &&
      (openQuestionImperativeRegex.test(rawCleanStemLine) || (hasDocumentQnsBanner && rawCleanStemLine.length >= 30));
    const isExplicitOpenQns =
      matches[i].isQnsTag ||
      /(?:^|\n)\s*(?:QNS|QROC|Question\s+r[eé]dactionnelle|R[eé]ponse\s+(?:courte|ouverte))\b/i.test(rawQBlock) ||
      isImplicitOpenQns;

    // Filtrage domaine par question/cas pour PDF combinés sans en-tête EC2 explicite (ex. OCR brut Eval 2021/2019/Exam 2023)
    if (needsQuestionDomainFilter && targetDisciplineProfile) {
      const activeCaseForFilter = caseRanges.find((cb) => cb.start <= start && start < cb.end);
      const qCombinedText = `${activeCaseForFilter?.vignette || ""} ${rawQBlock}`;
      const qDom = scoreForeignVsTargetText(qCombinedText, targetDisciplineProfile);
      const caseDom = activeCaseForFilter
        ? scoreForeignVsTargetText(activeCaseForFilter.vignette, targetDisciplineProfile)
        : { targetHits: 0, maxForeignHits: 0 };
      if (
        (qDom.maxForeignHits >= 1 && qDom.targetHits === 0) ||
        (caseDom.maxForeignHits >= 2 && caseDom.targetHits === 0 && qDom.targetHits === 0)
      ) {
        continue;
      }
    }

    if (
      !hasLetteredOptions &&
      !hasBulletedOptions &&
      !hasNumberedAssertions &&
      !hasUnmarkedPropOptions &&
      !isExplicitOpenQns &&
      !assertionReason &&
      !(matches[i].explicit && explicitFormat)
    ) {
      skippedNumbers.push(matches[i].num);
      continue;
    }

    const previewStemForDedup =
      rawCleanStemLine ||
      (bulletItems[0] || unmarkedPropItems[0] || withoutLegend.split("\n")[1] || "")
        .replace(/^[ \t]*(?:\([A-J]\)|\[[A-J]\]|[A-J1-6]\s*[.:)/–,\\-]|[□☐■▪▫•◦●∙·*–—-])[ \t]*/i, "")
        .trim();
    const previewFirstOptForDedup =
      (optionLetterMatches[0]?.[0] || bulletItems[0] || unmarkedPropItems[0] || optionsPart.split("\n")[0] || "")
        .trim();
    const normStemFp = normalizeText(previewStemForDedup).slice(0, 80);
    const normFirstOptFp = normalizeText(previewFirstOptForDedup).slice(0, 50);
    // Déduplication intra-PDF (pages dupliquées) : même numéro de question (ou question non numérotée) + même énoncé + même 1re option
    const numScope = matches[i].synthetic ? "syn" : String(matches[i].num);
    const intraPdfFp = normStemFp.length >= 16 ? `${numScope}::${normStemFp}::${normFirstOptFp}` : "";
    if (intraPdfFp && seenIntraPdfQuestionFps.has(intraPdfFp)) {
      continue;
    }
    if (intraPdfFp) seenIntraPdfQuestionFps.add(intraPdfFp);

    validQuestionBlocksCount++;
    const activeCase = caseRanges.find((cb) => cb.start <= start && start < cb.end);
    const caseKey = activeCase ? `${examTitleHint}#${activeCase.start}` : undefined;
    if (caseKey) allActiveCaseKeys.add(caseKey);

    const normStem = normalizeText(stemPart);
    const hasCensureStemCue =
      /\bcensure\b|\bfausse\b|\binexacte\b|\berronee\b|\bsauf\b|\bn\s*est\s+pas\b|\bmauvaise\b|\bincorrecte\b|\ba\s+l\s+exception\b|\bne\s+fait\s+pas\s+partie\b/.test(
        normStem
      );
    // Exiger une consigne explicite de réponses multiples (jamais un simple "quels sont" / "quelles sont"
    // qui est courant dans les questions CENSURE et ÉLECTION d'UCAD).
    const hasExplicitComplementMultipleCue =
      /\bcomplement[s]?\s+multiple[s]?\b|\bplusieurs\s+reponses?\b|\bau\s+moins\s+(?:deux|2|trois|3)\b|\bdeux\s+(?:\(0?2\)\s+)?(?:des|parmi|reponses?|propositions?|caracteres?|complications?)\b|\btrois\s+(?:\(0?3\)\s+)?(?:des|parmi|reponses?|propositions?|caracteres?)\b|\b(?:choisir|cocher|indiquer|retenir)\s+(?:\d+|la\s*\(\s*les\s*\)|la\s+ou\s+les|les\s+(?:reponses?|propositions?|lettres?)\s+(?:justes?|exactes?|vraies?|correctes?|fausses?|mauvaises?))\b/.test(
        normStem
      );
    const hasWeakPluralComplementCue =
      !isUcadDocimologyExam &&
      /\b(?:lesquelles|lesquels)\s+(?:de\s+ces|des|parmi)\s+(?:reponses?|propositions?|affirmations?)\b/.test(normStem);
    const hasComplementMultipleStemCue = hasExplicitComplementMultipleCue || hasWeakPluralComplementCue;
    const hasAssociationStructure =
      /\b1\s*[-=]\s*[a-e]\s*[;•,.]\s*2\s*[-=]\s*[a-e]/i.test(rawQBlock) ||
      /\bcolonne\s*1\b[\s\S]{5,300}\bcolonne\s*2\b/i.test(rawQBlock) ||
      (romanAssertionMatches.length >= 3 && distinctArabicNums.size >= 3) ||
      /\bI\s*\(\s*\d\s*\)\s*;\s*II\s*\(\s*\d\s*\)/i.test(rawQBlock);

    let fmt: EBFormat = "ELECTION";
    if (explicitFormat) {
      fmt = explicitFormat;
    } else if (isExplicitOpenQns && !hasLetteredOptions && !hasBulletedOptions && !hasUnmarkedPropOptions) {
      fmt = "QNS";
    } else if (hasAssociationStructure || activeSectionFormat === "ASSOCIATION") {
      fmt = "ASSOCIATION";
    } else if (
      assertionReason ||
      activeSectionFormat === "JUMELAGE" ||
      /\brelation\s+de\s+cause\s+a\s+effet\b|\bles\s+deux\s+propositions\s+sont\s+vraies\b|\b1\s*(?:re|ere)\s+proposition\s+est\s+vraie\b/.test(
        normQ
      )
    ) {
      fmt = "JUMELAGE";
    } else if (
      (/1\s*\+\s*2\s*\+\s*3|1\s*,\s*2\s*(?:et|\+)\s*3|1\s*\+\s*3[\s\S]{0,40}2\s*\+\s*4/i.test(rawQBlock) &&
        hasNumberedAssertions) ||
      (hasNumberedAssertions &&
        !hasLetteredOptions &&
        (Boolean(detectedGroupageCode) || activeSectionFormat === "GROUPAGE")) ||
      (activeSectionFormat === "GROUPAGE" &&
        !hasLetteredOptions &&
        (hasBulletedOptions || hasUnmarkedPropOptions || hasNumberedAssertions))
    ) {
      fmt = "GROUPAGE";
    } else if (hasCensureStemCue || activeSectionFormat === "CENSURE") {
      fmt = "CENSURE";
    } else if (activeSectionFormat === "ELECTION") {
      fmt = "ELECTION";
    } else if (activeSectionFormat === "COMPLEMENT_MULTIPLE" || hasComplementMultipleStemCue) {
      fmt = "COMPLEMENT_MULTIPLE";
    } else {
      fmt = "ELECTION";
    }

    if (fmt === "GROUPAGE" && !detectedGroupageCode) {
      detectedGroupageCode = "A= 1+2+3 B=1+3 C=2+4 D=4 E= autre choix";
    }

    allFormatCounts[fmt] = (allFormatCounts[fmt] || 0) + 1;

    const cleanStemLine =
      rawCleanStemLine ||
      (bulletItems[0] || unmarkedPropItems[0] || withoutLegend.split("\n")[1] || `Question ${matches[i].num}`)
        .replace(/^[ \t]*(?:\([A-J]\)|\[[A-J]\]|[A-J1-6]\s*[.:)/–,\\-]|[□☐■▪▫•◦●∙·*–—-])[ \t]*/i, "")
        .trim();

    const primaryContext = activeCase ? `${activeCase.header} ${activeCase.vignette} ${stemPart}` : stemPart;

    const match = matchQuestionToLessonUniversal(
      primaryContext,
      optionsPart || withoutLegend,
      usableLessons,
      idfMap,
      Boolean(wasExplicitlyIsolated)
    );

    const numberedChoices = [...withoutLegend.matchAll(/(?:^|\n)[ \t]*(\d+)\s*[.)/:–-]\s+\S/g)].map((entry) =>
      Number(entry[1])
    );
    const sequentialChoices =
      numberedChoices.length >= 2 && numberedChoices.every((number, index) => number === index + 1)
        ? numberedChoices.length
        : 0;
    const effectiveLetterCount =
      letteredOptionCount || (hasLetteredOptions ? Math.max(2, new Set(optionLetters).size) : 0);
    const effectiveGroupageCount = groupageCodeOptionCount || (detectedGroupageCode ? 5 : 0);
    const optionCount =
      fmt === "JUMELAGE"
        ? 5
        : fmt === "GROUPAGE" && effectiveLetterCount < 2
        ? hasNumberedAssertions || hasBulletedOptions || hasUnmarkedPropOptions
          ? effectiveGroupageCount || 5
          : 0
        : effectiveLetterCount ||
          (hasBulletedOptions ? bulletChoicesCount : 0) ||
          (hasUnmarkedPropOptions ? unmarkedPropItems.length : 0) ||
          (explicitFormat && fmt !== "QNS" ? sequentialChoices : 0);

    let optionTexts: string[] | undefined;
    if (["ELECTION", "CENSURE", "COMPLEMENT_MULTIPLE"].includes(fmt)) {
      if (optionLetterMatches.length >= 2) {
        const stopLine =
          /^\s*(?:QCM\b|QNS\b|Q(?:uestion)?\s*\d|Dossier\b|Cas\s+(?:clinique|pratique)\b|R[eé]ponses?\s*:|Comment\s+r[eé]pondre)/i;
        const texts = optionLetterMatches.map((marker, k) => {
          const head = marker[0].match(
            /^[ \t\r\n]*(?:[□☐■▪▫•◦●∙·*-][ \t]*)?(?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.:)/–,;\\-])/i
          );
          const from = marker.index! + (head ? head[0].length : marker[0].length);
          const to = k + 1 < optionLetterMatches.length ? optionLetterMatches[k + 1].index! : withoutLegend.length;
          const kept: string[] = [];
          for (const line of withoutLegend.slice(from, to).split("\n")) {
            if (!line.trim() || stopLine.test(line) || isFormatInstructionOrLegendLine(line)) break;
            kept.push(line.trim());
          }
          return kept.join(" ").replace(/\s+/g, " ").trim();
        });
        if (texts.every((tItem) => tItem && tItem.length <= 400)) optionTexts = texts;
      } else if (hasBulletedOptions) {
        const validBullets = bulletItems.filter((tItem) => tItem && tItem.length <= 400).slice(0, 10);
        if (validBullets.length >= 2) optionTexts = validBullets;
      } else if (hasUnmarkedPropOptions) {
        const validUnmarked = unmarkedPropItems.filter((tItem) => tItem && tItem.length <= 400).slice(0, 10);
        if (validUnmarked.length >= 2) optionTexts = validUnmarked;
      }
    } else if (fmt === "GROUPAGE" || fmt === "JUMELAGE") {
      if (hasNumberedAssertions) {
        const assertionMatches = [
          ...withoutLegend.matchAll(/(?:^|\n)[ \t]*(?:\d+|[IVX]+)\s*[.)/:–,\\-]\s+([^\n]+)/gim),
        ];
        const extractedAssertions = assertionMatches
          .map((am) => String(am[1] || "").trim())
          .filter((s) => s.length >= 3 && s.length <= 400)
          .slice(0, 6);
        if (extractedAssertions.length >= 2) optionTexts = extractedAssertions;
      } else if (hasBulletedOptions) {
        const validBullets = bulletItems.filter((tItem) => tItem && tItem.length <= 400).slice(0, 6);
        if (validBullets.length >= 2) optionTexts = validBullets;
      } else if (hasUnmarkedPropOptions) {
        const validUnmarked = unmarkedPropItems.filter((tItem) => tItem && tItem.length <= 400).slice(0, 6);
        if (validUnmarked.length >= 2) optionTexts = validUnmarked;
      } else if (fmt === "JUMELAGE" && assertionReason) {
        const parts = withoutLegend
          .replace(
            /^\s*(?:QCM|QNS|Question|Q|N\s*[°o])?\s*(?:n\s*[°o]?\s*)?\d+\s*(?:\([A-Za-z]+\))?\s*[.:)/–-]*\s*/i,
            ""
          )
          .split(/\b(?:par\s*ce\s+que|cause\s+pour\s+laquelle)\b/i)
          .map((p) => p.replace(/^\s*[12]\s*[.):/–-]\s*/, "").replace(/\s+/g, " ").trim())
          .filter((p) => p.length >= 4 && p.length <= 400);
        if (parts.length === 2) optionTexts = parts;
      }
    }

    const parsedExamYear =
      extractExamYear(examTitleHint) ?? extractExamYear(isolatedText.slice(0, 600)) ?? extractExamYear(rawText.slice(0, 600));
    const styleSource = locateExamStyleSource(
      rawText,
      rawCleanStemLine || cleanStemLine,
      examTitleHint,
      matches[i].synthetic ? undefined : matches[i].num
    );
    observedQuestions.push({
      number: matches[i].num,
      format: fmt,
      optionCount,
      inCase: Boolean(caseKey),
      caseKey,
      stem: cleanStemLine,
      sourceTitle: examTitleHint,
      ...(parsedExamYear ? { year: parsedExamYear } : {}),
      lessonId: match?.lessonId,
      optionTexts,
      vignetteWords: activeCase ? activeCase.vignette.split(/\s+/).filter(Boolean).length : undefined,
      source: styleSource,
    });

    const verbatimExcerpt = activeCase
      ? `${tagPrefix}[${activeCase.header}] ${activeCase.vignette.slice(0, 380)}\n${rawQBlock.slice(0, 620)}`
      : `${tagPrefix}${rawQBlock.slice(0, 720)}`;

    if (cleanStemLine.length >= 20 && cleanStemLine.length <= 185 && stemPatterns.length < 18) {
      stemPatterns.push(cleanStemLine);
    }
    if (globalSamples.length < 12 && rawQBlock.length >= 40) {
      globalSamples.push(verbatimExcerpt);
    }

    if (match) {
      const lid = match.lessonId;
      const prev = lessonQcmCounts[lid] || {
        blocks: 0,
        qcm: 0,
        summary: "",
        weak: false,
        verbatimSamples: [],
      };

      if (!lessonCaseSet.has(lid)) lessonCaseSet.set(lid, new Set());
      lessonCaseSet.get(lid)!.add(caseKey || `standalone_${Math.floor(i / 4)}`);

      if (!lessonTopicsSummary.has(lid)) lessonTopicsSummary.set(lid, new Set());
      for (const term of match.matchedTerms.slice(0, 3)) {
        lessonTopicsSummary.get(lid)!.add(term);
      }

      const samples = prev.verbatimSamples || [];
      if (samples.length < 6 && rawQBlock.length >= 40) {
        samples.push(verbatimExcerpt);
      }

      const keyThemes = Array.from(lessonTopicsSummary.get(lid) || []).slice(0, 5);
      lessonQcmCounts[lid] = {
        blocks: lessonCaseSet.get(lid)!.size,
        qcm: prev.qcm + 1,
        summary:
          keyThemes.length > 0
            ? `${prev.qcm + 1} QCM (${EB_FORMAT_SHORT_LABELS[fmt]}) — Notions ciblées : ${keyThemes.join(", ")}`
            : `${prev.qcm + 1} question(s) détectée(s) (${EB_FORMAT_SHORT_LABELS[fmt]})`,
        weak: match.score < 6.5,
        verbatimSamples: samples,
      };
    }
  }

  if ((allFormatCounts.GROUPAGE || 0) === 0) detectedGroupageCode = "";
  const cleanSkippedNumbers = [...new Set(skippedNumbers)].sort((a, b) => a - b);

  return {
    isOtherSubjectOnly: false,
    questionCount: validQuestionBlocksCount,
    caseCount: allActiveCaseKeys.size,
    formatCounts: allFormatCounts,
    lessonQcmCounts,
    detectedGroupageCode,
    stemPatterns,
    globalSamples,
    observedQuestions,
    skippedNumbers: cleanSkippedNumbers,
    inferredCaseEnds,
  };
}

// ============================================================================
// 3. CONSOLIDATION DOCIMOLOGIQUE & MATRICE DE FRÉQUENCE OBSERVÉE
// ============================================================================
function matchLessonByTitleOrId(lessonIdOrTitle: string, usableLessons: EBLesson[]): EBLesson | null {
  if (!lessonIdOrTitle) return null;
  const direct = usableLessons.find((l) => l.id === lessonIdOrTitle);
  if (direct) return direct;

  const normTarget = normalizeText(lessonIdOrTitle);
  if (!normTarget) return null;
  let best: EBLesson | null = null;
  let bestScore = 0;
  const targetTokens = normTarget.split(" ").filter((t) => t.length >= 3 && !STOPWORDS_FR.has(t));

  for (const l of usableLessons) {
    const normL = normalizeText(`${l.cleanTitle} ${l.title}`);
    if (normL === normTarget || normL.includes(normTarget) || normTarget.includes(normL)) {
      return l;
    }
    let sc = 0;
    for (const tok of targetTokens) {
      if (normL.includes(tok)) sc += 2;
    }
    if (sc > bestScore) {
      bestScore = sc;
      best = l;
    }
  }
  return bestScore >= 2 ? best : null;
}

function normalizeSummaryNotes(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((x) => String(x || "").trim()).filter(Boolean);
  if (typeof raw === "string" && raw.trim().length > 0) return [raw.trim()];
  return [];
}

function isMeasuredExam(exam: ExamAnalysisItem): boolean {
  const usable = exam.usableInDesign !== undefined ? exam.usableInDesign : exam.structureComplete !== false;
  return (
    !exam.ignoredReason &&
    exam.questionCount > 0 &&
    usable &&
    Array.isArray(exam.observedQuestions) &&
    exam.observedQuestions.length === exam.questionCount
  );
}

export function computeCorpusAnalysis(
  subjectName: string,
  rawLessons: EBLesson[],
  annales: EBAnnale[],
  aiAudits?: Record<string, AIAuditEntry>
): CorpusAnalysis {
  const hydratedLessons = flagDuplicateLessons(rawLessons);
  const usableLessons = hydratedLessons.filter((l) => !l.duplicateOf);
  const idfMap = buildCorpusIdfMap(usableLessons);

  const warnings: string[] = [];
  const formatDistribution: Partial<Record<EBFormat, number>> = {};
  const exams: ExamAnalysisItem[] = [];

  const seenExamFingerprints = new Map<string, string>();
  const allStemPatterns: string[] = [];
  const allGlobalSamples: string[] = [];
  const externalStyleInsights: string[] = [];
  let detectedGroupageCode = "";

  for (const annale of annales) {
    const effectiveRawText = String(annale.rawText || "");

    if (
      effectiveRawText.startsWith("Document académique importé :") ||
      effectiveRawText.startsWith("Image académique importée :")
    ) {
      warnings.push(
        `« ${annale.title} » n'avait pas été transcrit intégralement lors de son import (${annale.wordCount} mots). Supprimez « ${annale.title} » et ré-importez-le.`
      );
      exams.push({
        examId: annale.id,
        title: annale.title,
        year: annale.year,
        questionCount: 0,
        caseCount: 0,
        formatCounts: {},
        lessonsUsed: [],
        lessonQcmCounts: {},
        summaryNotes: [`Transcription incomplète. Supprimez et ré-importez « ${annale.title} ».`],
        audited: false,
      });
      continue;
    }

    if (isCachedAnnaleCrossContaminated(annale.title, effectiveRawText)) {
      warnings.push(
        `« ${annale.title} » provenait d'un ancien cache erroné et a été écarté. Supprimez-le et ré-importez le fichier d'origine.`
      );
      exams.push({
        examId: annale.id,
        title: annale.title,
        year: annale.year,
        questionCount: 0,
        caseCount: 0,
        formatCounts: {},
        lessonsUsed: [],
        lessonQcmCounts: {},
        ignoredReason: "OTHER_SUBJECT",
        summaryNotes: ["Ancien cache écarté automatiquement : ré-importez ce fichier."],
        audited: true,
      });
      continue;
    }

    const parsedLocal = parseUniversalExamAnnale(
      effectiveRawText,
      usableLessons,
      subjectName,
      idfMap,
      annale.title
    );

    if (parsedLocal.detectedGroupageCode) {
      detectedGroupageCode = parsedLocal.detectedGroupageCode;
    }

    const { isolatedText } = isolateSubjectSectionUniversal(
      effectiveRawText,
      subjectName,
      usableLessons,
      annale.title
    );
    const normIsolated = normalizeText(isolatedText)
      .replace(
        /\b(section|ec1|ec2|hematologie|clinique|maladies|systemiques|systeme|examen|td|corrige|m1s2|medecine|universite|cheikh|anta|diop|dakar|faculte|pharmacie|odontostomatologie|module|2018|2019|2020|2021|2022|2023|2024|2025)\b/g,
        ""
      )
      .replace(/\s+/g, " ")
      .trim();

    const fingerprint = `${parsedLocal.questionCount}__${normIsolated.slice(0, 280)}`;
    if (!parsedLocal.isOtherSubjectOnly && parsedLocal.questionCount > 0 && seenExamFingerprints.has(fingerprint)) {
      const origTitle = seenExamFingerprints.get(fingerprint)!;
      exams.push({
        examId: annale.id,
        title: annale.title,
        year: annale.year,
        questionCount: 0,
        caseCount: 0,
        formatCounts: {},
        lessonsUsed: [],
        lessonQcmCounts: {},
        ignoredReason: "DUPLICATE_EXAM",
        duplicateOfTitle: origTitle,
        summaryNotes: [`Même sujet que « ${origTitle} » pour « ${subjectName} » — fusionné pour éviter le double comptage.`],
        audited: true,
      });
      warnings.push(`Doublon fusionné : « ${annale.title} » contient le même sujet de « ${subjectName} » que « ${origTitle} ».`);
      continue;
    }

    const aiAudit = aiAudits?.[annale.id];
    const aiSummaryNotes = normalizeSummaryNotes(aiAudit?.summaryNotes);
    if (Array.isArray(aiAudit?.qualitativeStyleInsights)) {
      for (const rawIns of aiAudit.qualitativeStyleInsights) {
        const cleanIns = String(rawIns || "").trim();
        if (cleanIns && !externalStyleInsights.includes(cleanIns) && externalStyleInsights.length < 4) {
          externalStyleInsights.push(cleanIns);
        }
      }
    }

    const aiHasVerifiedQuestions = Boolean(
      aiAudit &&
        typeof aiAudit.questionCount === "number" &&
        aiAudit.questionCount > 0 &&
        Array.isArray(aiAudit.observedQuestions) &&
        aiAudit.observedQuestions.length > 0
    );
    if (aiAudit?.ignoredReason === "OTHER_SUBJECT" || (parsedLocal.isOtherSubjectOnly && !aiHasVerifiedQuestions)) {
      exams.push({
        examId: annale.id,
        title: annale.title,
        year: annale.year,
        questionCount: 0,
        caseCount: 0,
        formatCounts: {},
        lessonsUsed: [],
        lessonQcmCounts: {},
        ignoredReason: "OTHER_SUBJECT",
        summaryNotes: aiSummaryNotes.length
          ? aiSummaryNotes
          : [`Épreuve écartée : porte exclusivement sur une autre matière que « ${subjectName} ».`],
        audited: true,
      });
      warnings.push(`« ${annale.title} » porte sur une autre matière que « ${subjectName} » : écartée du calcul.`);
      continue;
    }

    if (aiAudit?.detectedGroupageCode && typeof aiAudit.detectedGroupageCode === "string") {
      const trimmedCode = aiAudit.detectedGroupageCode.trim();
      const codeInText = normalizeText(effectiveRawText)
        .replace(/[^a-z0-9]+/g, " ")
        .includes(normalizeText(trimmedCode).replace(/[^a-z0-9]+/g, " "));
      if (trimmedCode.length >= 6 && trimmedCode.toLowerCase() !== "null" && codeInText) {
        detectedGroupageCode = trimmedCode;
      }
    }

    const hasAiCount = Boolean(aiAudit && typeof aiAudit.questionCount === "number" && aiAudit.questionCount > 0);

    for (const pat of parsedLocal.stemPatterns) {
      if (pat && allStemPatterns.length < 24 && !allStemPatterns.includes(pat)) {
        allStemPatterns.push(pat);
      }
    }
    for (const smp of parsedLocal.globalSamples) {
      if (allGlobalSamples.length < 15 && !allGlobalSamples.includes(smp)) {
        allGlobalSamples.push(smp);
      }
    }

    const mergedLessonCounts: Record<
      string,
      { blocks: number; qcm: number; summary?: string; weak?: boolean; verbatimSamples?: string[] }
    > = { ...parsedLocal.lessonQcmCounts };

    if (hasAiCount && aiAudit?.lessonBreakdown) {
      if (Array.isArray(aiAudit.lessonBreakdown)) {
        for (const item of aiAudit.lessonBreakdown) {
          const matched = matchLessonByTitleOrId(item.lessonId || item.lessonTitle || "", usableLessons);
          if (matched && Number(item.qcm) > 0) {
            const localPrev = mergedLessonCounts[matched.id];
            mergedLessonCounts[matched.id] = {
              blocks: Math.max(1, Number(item.blocks) || localPrev?.blocks || 1),
              qcm: Math.max(Number(item.qcm) || 0, localPrev?.qcm || 0),
              summary: item.summary || localPrev?.summary || `${item.qcm} QCM recensés`,
              weak: false,
              verbatimSamples: localPrev?.verbatimSamples,
            };
          }
        }
      } else if (typeof aiAudit.lessonBreakdown === "object") {
        for (const [lessonKey, fmtMap] of Object.entries(aiAudit.lessonBreakdown)) {
          if (!fmtMap || typeof fmtMap !== "object") continue;
          const matched = matchLessonByTitleOrId(lessonKey, usableLessons);
          let lessonSum = 0;
          const fmtParts: string[] = [];
          for (const [fKey, fVal] of Object.entries(fmtMap)) {
            const upperF = fKey.trim().toUpperCase() as EBFormat;
            const countNum = Number(fVal) || 0;
            if (countNum > 0 && VALID_EB_FORMATS.has(upperF)) {
              lessonSum += countNum;
              fmtParts.push(`${countNum} ${EB_FORMAT_SHORT_LABELS[upperF]}`);
            }
          }
          if (matched && lessonSum > 0) {
            const localPrev = mergedLessonCounts[matched.id];
            const bestQcm = Math.max(lessonSum, localPrev?.qcm || 0);
            mergedLessonCounts[matched.id] = {
              blocks: Math.max(1, localPrev?.blocks || 1),
              qcm: bestQcm,
              summary: localPrev?.summary || `${bestQcm} QCM recensés (${fmtParts.join(", ")})`,
              weak: false,
              verbatimSamples: localPrev?.verbatimSamples,
            };
          }
        }
      }
    }

    if (hasAiCount && aiAudit?.lessonQcmCounts && typeof aiAudit.lessonQcmCounts === "object") {
      for (const [key, val] of Object.entries(aiAudit.lessonQcmCounts)) {
        const matched = matchLessonByTitleOrId(key, usableLessons);
        if (!matched || val === null || val === undefined) continue;
        const isNumericVal = typeof val === "number" || typeof val === "string";
        const qcmNum = isNumericVal ? Number(val) : Number(val.qcm);
        if (qcmNum > 0) {
          const localPrev = mergedLessonCounts[matched.id];
          const bestQcm = Math.max(qcmNum, localPrev?.qcm || 0);
          const objVal = !isNumericVal ? val : undefined;
          mergedLessonCounts[matched.id] = {
            blocks: Math.max(1, Number(objVal?.blocks) || localPrev?.blocks || 1),
            qcm: bestQcm,
            summary: objVal?.summary || localPrev?.summary || `${bestQcm} QCM identifiés pour « ${matched.cleanTitle} »`,
            weak: false,
            verbatimSamples: localPrev?.verbatimSamples,
          };
        }
      }
    }

    const validObservedFormats = new Set<ObservedExamQuestion["format"]>([...EXAM_ITEM_FORMATS, "QNS"]);
    const aiQuestionList: ObservedExamQuestion[] =
      hasAiCount && Array.isArray(aiAudit?.observedQuestions) ? aiAudit!.observedQuestions! : [];
    const aiSeenNumbers = new Set<number>();
    const aiUnverifiedNumbers: number[] = [];
    const aiVerified: ObservedExamQuestion[] = [];
    aiQuestionList.forEach((q, index) => {
      const number = Number(q?.number);
      const format = String(q?.format || "").toUpperCase() as ObservedExamQuestion["format"];
      const stem = String(q?.stem || "").trim();
      const source =
        Number.isInteger(number) && number >= 1 && !aiSeenNumbers.has(number) && validObservedFormats.has(format)
          ? locateExamStyleSource(effectiveRawText, stem, annale.title, number)
          : undefined;
      const optionCount =
        format === "QNS" ? 0 : plannedOptionCount({ format: format as never, optionCount: Number(q?.optionCount) });
      if (!source || (format !== "QNS" && optionCount === null)) {
        aiUnverifiedNumbers.push(Number.isInteger(number) && number >= 1 ? number : index + 1);
        return;
      }
      aiSeenNumbers.add(number);
      const inCase = Boolean(q.inCase);
      aiVerified.push({
        number,
        format,
        optionCount: optionCount ?? 0,
        inCase,
        caseKey: inCase ? `${annale.title}#${q.caseKey ? String(q.caseKey) : "dossier"}` : undefined,
        stem,
        sourceTitle: annale.title,
        lessonId: q.lessonId && usableLessons.some((l) => l.id === q.lessonId) ? q.lessonId : undefined,
        source: { ...source, examId: annale.id },
        aiRecovered: true,
      });
    });

    const fullAiRecovery =
      hasAiCount &&
      (parsedLocal.skippedNumbers.length > 0 || parsedLocal.questionCount === 0) &&
      aiQuestionList.length === Number(aiAudit!.questionCount) &&
      aiVerified.length === aiQuestionList.length &&
      aiVerified.length > 0;

    const partialAiRecovery =
      hasAiCount &&
      !fullAiRecovery &&
      (parsedLocal.skippedNumbers.length > 0 || parsedLocal.questionCount === 0) &&
      aiVerified.length >= Math.max(3, Math.ceil(Math.max(aiQuestionList.length, Number(aiAudit!.questionCount)) * 0.75)) &&
      aiVerified.length > parsedLocal.questionCount;

    const useAiObservedRecovery = fullAiRecovery || partialAiRecovery;

    const effectiveObservedQuestions = useAiObservedRecovery ? aiVerified : parsedLocal.observedQuestions;
    const effectiveFormatCounts: Partial<Record<EBFormat, number>> = {};
    if (useAiObservedRecovery) {
      for (const q of effectiveObservedQuestions) {
        effectiveFormatCounts[q.format] = (effectiveFormatCounts[q.format] || 0) + 1;
      }
    } else {
      Object.assign(effectiveFormatCounts, parsedLocal.formatCounts);
    }

    const totalDetectedSlots = parsedLocal.questionCount + parsedLocal.skippedNumbers.length;
    const localCoverageRatio = totalDetectedSlots > 0 ? parsedLocal.questionCount / totalDetectedSlots : 0;
    const aiClaimCount = hasAiCount ? Number(aiAudit!.questionCount) : 0;
    const aiCoverageRatio = aiClaimCount > 0 ? parsedLocal.questionCount / aiClaimCount : 1;

    const structureComplete =
      fullAiRecovery ||
      (parsedLocal.skippedNumbers.length === 0 && (!hasAiCount || aiClaimCount <= parsedLocal.questionCount));

    // Tolérance maîtrisée : conserve les questions valides d'une annale lorsqu'au moins 60 % (>= 3 QCM)
    // de sa structure est extraite et vérifiée, au lieu de bannir 100 % de l'annale pour 1 question illisible.
    const usablePartialStructure =
      partialAiRecovery ||
      (!useAiObservedRecovery &&
        parsedLocal.questionCount >= 3 &&
        localCoverageRatio >= 0.6 &&
        aiCoverageRatio >= 0.6);

    const usableInDesign = structureComplete || usablePartialStructure;

    const finalQCount = useAiObservedRecovery
      ? effectiveObservedQuestions.length
      : usableInDesign
      ? parsedLocal.questionCount
      : parsedLocal.questionCount || (hasAiCount ? aiClaimCount : 0);

    if (parsedLocal.skippedNumbers.length) {
      if (useAiObservedRecovery) {
        warnings.push(
          `« ${annale.title} » : structure récupérée par l’audit puis vérifiée mot pour mot dans le texte (${aiVerified.length} question(s)).`
        );
      } else if (usableInDesign) {
        warnings.push(
          `« ${annale.title} » : ${parsedLocal.questionCount} QCM valides intégrés au plan (${parsedLocal.skippedNumbers.length} numéro(s) sans structure lisible ignoré(s) : ${parsedLocal.skippedNumbers.join(", ")}).`
        );
      } else {
        warnings.push(
          `« ${annale.title} » : numérotation détectée mais structure illisible pour les questions ${parsedLocal.skippedNumbers.join(", ")} ; annale exclue du plan.`
        );
        if (aiQuestionList.length) {
          warnings.push(
            `« ${annale.title} » : récupération par audit refusée — ${
              aiUnverifiedNumbers.length
                ? `questions non retrouvées mot pour mot dans le texte : ${aiUnverifiedNumbers.join(", ")}`
                : `liste de l’audit (${aiQuestionList.length}) différente du nombre annoncé (${aiClaimCount})`
            }.`
          );
        }
      }
    }
    if (parsedLocal.inferredCaseEnds.length) {
      warnings.push(
        `« ${annale.title} » : fin de dossier inférée après les questions ${parsedLocal.inferredCaseEnds.join(", ")}.`
      );
    }
    if (!useAiObservedRecovery && hasAiCount && aiClaimCount > parsedLocal.questionCount) {
      warnings.push(
        usableInDesign
          ? `« ${annale.title} » : ${parsedLocal.questionCount}/${aiClaimCount} structures de QCM extraites et intégrées au plan.`
          : `« ${annale.title} » : l’audit estime ${aiClaimCount} questions, mais seules ${parsedLocal.questionCount} structure(s) ont été extraites. Cette annale est exclue du plan d’épreuve.`
      );
    }
    const unattributed = effectiveObservedQuestions.filter((question) => !question.lessonId).length;
    if (unattributed && usableLessons.length > 0) {
      warnings.push(
        `« ${annale.title} » : ${unattributed} question(s) hors chapitres chargés ; les fréquences par chapitre portent sur les cours importés.`
      );
    }

    if (usableInDesign) {
      for (const [f, cnt] of Object.entries(effectiveFormatCounts)) {
        if ((cnt || 0) > 0 && VALID_EB_FORMATS.has(f as EBFormat)) {
          formatDistribution[f as EBFormat] = (formatDistribution[f as EBFormat] || 0) + (cnt || 0);
        }
      }
    }

    const finalCaseCount = useAiObservedRecovery
      ? new Set(effectiveObservedQuestions.filter((q) => q.inCase).map((q) => q.caseKey)).size
      : parsedLocal.caseCount;

    const emittedStructureExclusion =
      parsedLocal.skippedNumbers.length > 0 && !useAiObservedRecovery && !usableInDesign;
    if (finalQCount > 0) {
      seenExamFingerprints.set(fingerprint, annale.title);
    } else if (!emittedStructureExclusion) {
      warnings.push(`Aucune question détectée dans « ${annale.title} » pour « ${subjectName} ».`);
    }

    const fmtSummary = Object.entries(effectiveFormatCounts)
      .filter(([f, c]) => (c || 0) > 0 && VALID_EB_FORMATS.has(f as EBFormat))
      .map(([f, c]) => `${c} ${EB_FORMAT_SHORT_LABELS[f as EBFormat] || f}`)
      .join(", ");

    exams.push({
      examId: annale.id,
      title: annale.title,
      year: annale.year,
      questionCount: finalQCount,
      caseCount: finalCaseCount,
      formatCounts: effectiveFormatCounts,
      lessonsUsed: Object.keys(mergedLessonCounts),
      lessonQcmCounts: mergedLessonCounts,
      observedQuestions: effectiveObservedQuestions.map((question) => {
        const resolvedYear =
          question.year ?? extractExamYear(annale.year) ?? extractExamYear(annale.title);
        return {
          ...question,
          ...(resolvedYear ? { year: resolvedYear } : {}),
          ...(question.source ? { source: { ...question.source, examId: annale.id } } : {}),
        };
      }),
      structureComplete,
      usableInDesign,
      aiRecovered: useAiObservedRecovery,
      summaryNotes: aiSummaryNotes.length
        ? aiSummaryNotes
        : [
            `${finalQCount} question(s) de « ${subjectName} » ${structureComplete ? "extraites" : "estimées"} dans « ${annale.title} » (${
              finalCaseCount > 0 ? `${finalCaseCount} dossier(s)` : "QCM indépendants"
            }) · ${Object.keys(mergedLessonCounts).length} chapitre(s) corrélé(s) · Répartition : ${
              fmtSummary || "non mesurée"
            }.`,
          ],
      audited: finalQCount > 0 || Boolean(aiAudit),
    });
  }

  const validExams = exams.filter((e) => !e.ignoredReason && e.questionCount > 0);
  const totalAnalyzedQcm = validExams.reduce((s, e) => s + e.questionCount, 0);

  const totalFmtSum = Object.values(formatDistribution).reduce((s, c) => s + (c || 0), 0);
  const formatPercentages: Partial<Record<EBFormat, number>> = {};
  if (totalFmtSum > 0) {
    const sortedFmts = Object.entries(formatDistribution)
      .filter(([, c]) => (c || 0) > 0)
      .sort((a, b) => (b[1] || 0) - (a[1] || 0));
    const percentages = apportionExamCounts(
      sortedFmts.map(([, count]) => count || 0),
      100
    );
    sortedFmts.forEach(([format], index) => {
      formatPercentages[format as EBFormat] = percentages[index];
    });
  }

  if ((formatDistribution.GROUPAGE || 0) === 0) detectedGroupageCode = "";

  const minQcm = validExams.length > 0 ? Math.min(...validExams.map((e) => e.questionCount)) : 0;
  const maxQcm = validExams.length > 0 ? Math.max(...validExams.map((e) => e.questionCount)) : 0;
  const maxExamItem = validExams.reduce<ExamAnalysisItem | null>(
    (best, e) => (!best || e.questionCount > best.questionCount ? e : best),
    null
  );
  const maxQcmExamTitle = maxExamItem
    ? `${cleanLessonTitle(maxExamItem.title)}${maxExamItem.year ? ` (${maxExamItem.year})` : ""}`
    : undefined;
  const avgQcmPerExam = validExams.length > 0 ? Math.round(totalAnalyzedQcm / validExams.length) : 0;

  const correlatedValidExams = validExams.filter((e) => e.lessonsUsed.length > 0);
  const rawAvgLessons =
    correlatedValidExams.length > 0
      ? correlatedValidExams.reduce((sum, e) => sum + e.lessonsUsed.length, 0) / correlatedValidExams.length
      : 0;
  const avgLessonsPerExam = Number(rawAvgLessons.toFixed(1));
  const quota = Math.max(
    1,
    Math.min(usableLessons.length, Math.round(rawAvgLessons) || Math.min(4, Math.max(1, usableLessons.length)))
  );

  const preferredFormats = Object.entries(formatDistribution)
    .filter(([, cnt]) => (cnt || 0) > 0)
    .sort((a, b) => (b[1] || 0) - (a[1] || 0))
    .map(([f]) => f as EBFormat);
  const activeFormats: EBFormat[] = preferredFormats.length > 0 ? preferredFormats : ["ELECTION"];

  const lessonStats: LessonStat[] = usableLessons.map((lesson) => {
    const perExam: LessonStat["perExam"] = [];
    const verbatimSamples: string[] = [];
    let totalQcm = 0;
    let timesOut = 0;

    for (const e of validExams) {
      const hit = e.lessonQcmCounts[lesson.id];
      if (hit && hit.qcm > 0) {
        perExam.push({
          examId: e.examId,
          examTitle: e.title,
          blocks: hit.blocks,
          qcm: hit.qcm,
          summary: hit.summary,
          weak: hit.weak,
        });
        totalQcm += hit.qcm;
        timesOut += hit.blocks;
        if (Array.isArray(hit.verbatimSamples)) {
          for (const s of hit.verbatimSamples) {
            if (verbatimSamples.length < 6 && !verbatimSamples.includes(s)) {
              verbatimSamples.push(s);
            }
          }
        }
      }
    }

    const examsAppeared = perExam.length;
    const lessonObserved = validExams
      .flatMap((exam) => exam.observedQuestions || [])
      .filter((q) => q.lessonId === lesson.id);

    return {
      lessonId: lesson.id,
      title: lesson.cleanTitle,
      timesOut,
      examsAppeared,
      totalExams: validExams.length,
      totalQcm,
      percent: getObservedLessonFrequency({ examsAppeared, totalExams: validExams.length }),
      dominantFormats: [...new Set(lessonObserved.map((q) => q.format))],
      tracedAnnaleQuestions: lessonObserved.filter((q) => Boolean(q.source) && !q.aiRecovered).length,
      professorVerbatimSamples: verbatimSamples,
      perExam,
    };
  });

  lessonStats.sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0) || b.totalQcm - a.totalQcm);

  const measuredExams = validExams.filter(isMeasuredExam);
  const measuredQuestions = measuredExams.flatMap((exam) => exam.observedQuestions!);
  const caseQuestions = measuredQuestions.filter((q) => q.inCase);
  const totalCases = new Set(caseQuestions.map((q) => q.caseKey || `${q.sourceTitle}#${q.number}`)).size;
  const usesClinicalCases = caseQuestions.length > 0;
  const clinicalCaseRatio = measuredQuestions.length > 0 ? caseQuestions.length / measuredQuestions.length : 0;
  const avgItemsPerCase = totalCases > 0 ? Number((caseQuestions.length / totalCases).toFixed(1)) : 0;

  const denomExams = Math.max(1, measuredExams.length);
  const prelimStats = preferredFormats.map((fmt, idx) => {
    const totalCount = formatDistribution[fmt] || 0;
    const examOccurrences = measuredExams
      .map((ex) => ({
        examTitle: ex.title,
        year: ex.year || "",
        count: Number(ex.formatCounts?.[fmt] || 0),
      }))
      .filter((occ) => occ.count > 0);
    const examsPresentCount = examOccurrences.length;
    const avgPerExam = Number((totalCount / denomExams).toFixed(1));
    const avgPerExamRounded = Math.max(1, Math.round(totalCount / denomExams));
    const avgWhenPresent = examsPresentCount > 0 ? Number((totalCount / examsPresentCount).toFixed(1)) : avgPerExam;
    const peakOcc = examOccurrences.reduce<{ examTitle: string; year: string; count: number } | null>(
      (best, occ) => (!best || occ.count > best.count ? occ : best),
      null
    );
    const maxInSingleExam = peakOcc ? peakOcc.count : 0;
    const maxExamTitle = peakOcc
      ? `${cleanLessonTitle(peakOcc.examTitle)}${peakOcc.year ? ` (${peakOcc.year})` : ""}`
      : undefined;
    const isRare =
      idx > 0 &&
      ((measuredExams.length >= 2 && examsPresentCount === 1) ||
        (measuredExams.length >= 4 && examsPresentCount <= Math.floor(measuredExams.length * 0.34)) ||
        (totalCount <= 2 && avgPerExam < 1.5 && preferredFormats.length > 1));
    return {
      format: fmt,
      totalCount,
      avgPerExam,
      avgPerExamRounded,
      avgWhenPresent,
      maxInSingleExam,
      maxExamTitle,
      isDominant: idx === 0,
      examsPresentCount,
      totalMeasuredExams: measuredExams.length,
      isRare,
      examOccurrences,
    };
  });

  const perExamNonQnsCounts = measuredExams
    .map((exam) => exam.observedQuestions!.filter((q) => q.format !== "QNS").length)
    .filter((cnt) => cnt > 0);
  const maxReferenceQuestionCount = perExamNonQnsCounts.length > 0 ? Math.max(...perExamNonQnsCounts) : 0;

  const rareFormatMinQuotas: Partial<Record<ExamItemFormat, number>> = {};
  for (const st of prelimStats) {
    if (!st.isRare || st.format === "QNS" || st.format === "CAS_CLINIQUE") continue;
    // Garde-fou anti-bruit : ne jamais forcer un unique item isolé sur un corpus >= 40 QCM,
    // ni gonfler un format minoritaire via son pic isolé (maxInSingleExam) au détriment de la moyenne réelle.
    if (st.totalCount <= 1 && measuredQuestions.length >= 40) continue;
    const isMinorityLegacyComplement =
      st.format === "COMPLEMENT_MULTIPLE" &&
      measuredExams.length >= 3 &&
      st.examsPresentCount <= Math.floor(measuredExams.length / 2);
    if (isMinorityLegacyComplement) continue;
    const realisticQuota = Math.max(1, Math.min(3, Math.round(st.avgWhenPresent) || 1));
    rareFormatMinQuotas[st.format] = realisticQuota;
  }

  let plannedExamFormatCounts: Partial<Record<EBFormat, number>> = {};
  let plannedExamTotalQcm = maxReferenceQuestionCount || maxQcm || 12;
  let previewCaseQuestions = Math.round(plannedExamTotalQcm * clinicalCaseRatio);
  if (maxReferenceQuestionCount > 0) {
    try {
      const previewDesign = createExamDesign({
        lessonIds: ["preview_calibre"],
        questions: measuredQuestions,
        referenceQuestionCount: maxReferenceQuestionCount,
        hasAnnales: true,
        preserveRareFormats:
          measuredExams.length >= 2 || (measuredExams.length === 1 && maxReferenceQuestionCount <= 35),
        rareFormatMinQuotas,
      });
      plannedExamFormatCounts = previewDesign.formatCounts;
      plannedExamTotalQcm = previewDesign.totalQuestions;
      previewCaseQuestions = previewDesign.caseQuestions;
    } catch {
      // ignore preview error
    }
  }

  const formatStatsPerExam: FormatPerExamStat[] = prelimStats.map((st) => ({
    ...st,
    plannedInExamBlanc: Number(plannedExamFormatCounts[st.format] || 0),
  }));

  const measuredProfile = measureExamStyle(
    measuredQuestions.filter((q) => q.format !== "QNS" && !q.aiRecovered)
  );

  const plannedFormatsSummary = formatStatsPerExam
    .filter((st) => st.plannedInExamBlanc > 0)
    .map(
      (st) =>
        `${st.plannedInExamBlanc} ${EB_FORMAT_SHORT_LABELS[st.format]}${
          st.isDominant ? " (dominant)" : st.isRare ? " (format rare)" : ""
        }`
    )
    .join(" · ");

  const rareFormatsDesc = formatStatsPerExam
    .filter((st) => st.isRare)
    .map((st) => {
      const where = st.examOccurrences
        .map((occ) => `${cleanLessonTitle(occ.examTitle)}${occ.year ? ` (${occ.year})` : ""} : ${occ.count} QCM`)
        .join(", ");
      return `${EB_FORMAT_SHORT_LABELS[st.format]} (${where || `${st.totalCount} QCM`} → ${
        st.plannedInExamBlanc || st.maxInSingleExam
      } QCM retenu(s))`;
    })
    .join(" ; ");

  const subjectLabel = subjectName || "la matière";
  const avgQcmMeasured =
    measuredExams.length > 0 ? Math.round(measuredQuestions.length / measuredExams.length) : avgQcmPerExam;
  const dominantStat = formatStatsPerExam[0];

  const qualitativeStyleInsights: string[] = [...externalStyleInsights];
  if (measuredExams.length > 0 && dominantStat && qualitativeStyleInsights.length === 0) {
    qualitativeStyleInsights.push(
      `Calibre de référence : ${plannedExamTotalQcm} QCM (aligné sur l'épreuve la plus complète : « ${
        maxQcmExamTitle || cleanLessonTitle(measuredExams[0].title)
      } »${minQcm > 0 && minQcm !== maxQcm ? `, fourchette observée de ${minQcm} à ${maxQcm} QCM` : ""}).`
    );
    qualitativeStyleInsights.push(
      `Dominante docimologique en « ${subjectLabel} » : « ${
        EB_FORMAT_LABELS[dominantStat.format] || dominantStat.format
      } » (${
        formatPercentages[dominantStat.format] || Math.round((dominantStat.totalCount / Math.max(1, totalFmtSum)) * 100)
      } % du corpus, soit ${dominantStat.plannedInExamBlanc} QCM programmés).`
    );
    if (rareFormatsDesc) {
      qualitativeStyleInsights.push(`Formats rares conservés fidèlement : ${rareFormatsDesc}.`);
    }
  }

  const professorSignatureSummary =
    measuredExams.length > 0
      ? `Calibrage docimologique sur ${measuredExams.length} épreuve(s) de « ${subjectLabel} » (${measuredQuestions.length} QCM mesurés) — Calibre retenu : ${plannedExamTotalQcm} QCM · ${
          usesClinicalCases ? "Dossiers progressifs + QCM indépendants" : "QCM directs indépendants (sans dossier)"
        }${plannedFormatsSummary ? ` · Répartition : ${plannedFormatsSummary}` : ""}.`
      : annales.length > 0
      ? `Aucune structure de QCM extraite pour « ${subjectLabel} » dans les annales importées : vérifiez l'intitulé de la matière ou la lisibilité des fichiers.`
      : `Mode entraînement sur ${usableLessons.length} chapitre(s) de « ${subjectLabel} » (calibre standard : 12 QCM à 5 propositions).`;

  return {
    subjectName,
    exams,
    minQcm,
    maxQcm,
    maxQcmExamTitle,
    avgQcmPerExam: avgQcmMeasured || avgQcmPerExam,
    totalAnalyzedQcm,
    avgLessonsPerExam,
    quota,
    durationMin: estimateExamDurationMin(plannedExamTotalQcm, previewCaseQuestions),
    formatDistribution,
    formatPercentages,
    formatStatsPerExam,
    plannedExamFormatCounts,
    plannedExamTotalQcm,
    lessonStats,
    style: {
      usesClinicalCases,
      clinicalCaseRatio,
      avgItemsPerCase,
      preferredFormats: activeFormats,
      detectedGroupageCode,
      detectedJumelageConnector: "PARCE QUE",
      typicalStemPatterns: allStemPatterns.slice(0, 14),
      globalVerbatimSamples: allGlobalSamples.slice(0, 10),
      professorSignatureSummary,
      qualitativeStyleInsights,
      measuredQuestions: measuredQuestions.length,
      measuredProfile,
      cognitiveFingerprint: buildCognitiveExamFingerprint(
        measuredQuestions,
        detectedGroupageCode,
        usesClinicalCases,
        avgItemsPerCase,
        allStemPatterns
      ),
    },
    warnings,
  };
}

export function estimateExamDurationMin(totalQuestions: number, caseQuestions = 0): number {
  const safeTotal = Math.max(1, Math.round(Number(totalQuestions) || 12));
  const safeCases = Math.max(0, Math.min(safeTotal, Math.round(Number(caseQuestions) || 0)));
  const hasMajorityCases = safeCases / safeTotal >= 0.5;
  // Calibrage réaliste UCAD : ~2 min/QCM lorsque les dossiers cliniques représentent ≥ 50 % de l'épreuve
  // (contre ~1,5 min/QCM pour des questions directes indépendantes), arrondi au palier de 5 min supérieur.
  const rawMinutes = safeTotal * (hasMajorityCases ? 2 : 1.5);
  return Math.max(hasMajorityCases ? 30 : 20, Math.ceil(rawMinutes / 5) * 5);
}

export interface AnnaleProgramGap {
  theme: string;
  annaleCount: number;
  questionCount: number;
  sharePct: number;
}

export type AnnaleGapSource =
  | Pick<ExamAnalysisItem, "examId" | "title" | "ignoredReason" | "observedQuestions">
  | Pick<EBAnnale, "id" | "title" | "rawText">;

interface CanonicalExamTheme {
  theme: string;
  patterns: RegExp[];
}

const CANONICAL_EXAM_THEMES: CanonicalExamTheme[] = [
  {
    theme: "Lupus systémique",
    patterns: [/\blupus\b(?!\s+anticoagulant|\s+pernio)/i, /\blupique\b/i, /\bvespertilio\b/i, /\banti[- ]?dna\b/i, /\banti[- ]?sm\b/i, /\bslicc\b/i, /\bsledai\b/i],
  },
  {
    theme: "Sclérodermie systémique",
    patterns: [/\bscl[eé]roderm\w*\b/i, /\bscl[eé]rodactylie\b/i, /\brodnan\b/i, /\bcrest\b/i, /\bacroscl[eé]rose\b/i, /\banti[- ]?scl\s*70\b/i, /\banti[- ]?centrom[eè]re\w*\b/i, /\berasmus\b/i],
  },
  {
    theme: "Dermatomyosite & Polymyosite",
    patterns: [/\bdermatomyosite\b/i, /\bpolymyosite\b/i, /\bgottron\b/i, /\bmyopathies?\s+inflammatoires?\b/i, /\banti[- ]?synth[eé]tase\w*\b/i, /\banti[- ]?jo\s*1\b/i, /\banti[- ]?pl\s*(?:7|12)\b/i],
  },
  {
    theme: "Sarcoïdose",
    patterns: [/\bsarco[iï]d\w*\b/i, /\bgranulome\s+tuberculo[iï]de\b/i, /\bheerfordt\b/i, /\bmikulicz\b/i, /\blupus\s+pernio\b/i, /\bdarier[- ]roussy\b/i, /\bbrocq[- ]pautrier\b/i],
  },
  {
    theme: "Maladie de Behçet",
    patterns: [/\bbeh[cç]et\b/i, /\baphtose\s+bipolaire\b/i, /\bhypopion\b/i, /\bpatherg\w*\b/i],
  },
  {
    theme: "Syndrome de Gougerot-Sjögren",
    patterns: [/\bsj[oö]gren\b/i, /\bgougerot\b/i, /\bx[eé]rostomie\b/i, /\bx[eé]rophtalmie\b/i, /\bschirmer\b/i, /\bchisholm\b/i, /\banti[- ]?ss[ab]\b/i],
  },
  {
    theme: "Polyarthrite rhumatoïde",
    patterns: [/\bpolyarthrite\s+rhumato[iï]de\b/i, /\banti[- ]?ccp\b/i, /\bsqueeze\s+test\b/i, /\bnodule\s+rhumato[iï]de\b/i, /\bm[eé]thotrexate\b/i, /\bcoup\s+de\s+vent\s+cubital\b/i],
  },
  {
    theme: "Syndrome des antiphospholipides (SAPL)",
    patterns: [/\bsapl\b/i, /\bantiphospholipide\w*\b/i, /\bcardiolipine\b/i, /\blupus\s+anticoagulant\b/i, /\b(?:b[eê]ta|b)\s*2\s*gp\s*1\b/i],
  },
  {
    theme: "Syndrome de Sharp (connectivite mixte)",
    patterns: [/\bsharp\b/i, /\bu1[- ]?rnp\b/i, /\bconnectivite\s+mixte\b/i],
  },
  {
    theme: "Fièvre méditerranéenne familiale (FMF)",
    patterns: [/\bfmf\b/i, /\bfi[eè]vre\s+m[eé]diterran[eé]enne\b/i, /\bamylose\s+aa\b/i],
  },
  {
    theme: "Vascularites systémiques",
    patterns: [/\bvascularite\w*\b/i, /\banca\b/i, /\bwegener\b/i, /\bchurg\b/i, /\bhorton\b/i, /\btakayasu\b/i, /\bp[eé]riart[eé]rite\s+noueuse\b/i],
  },
  {
    theme: "Corticothérapie",
    patterns: [/\bcorticoth[eé]rap\w*\b/i, /\bcortico[iï]de\w*\b/i, /\bprednisone\b/i, /\bprednisolone\b/i, /\bb[eé]tam[eé]thasone\b/i, /\bdexam[eé]thasone\b/i],
  },
  {
    theme: "Auto-anticorps & Auto-immunité",
    patterns: [/\bauto[- ]?anticorps\b/i, /\bauto[- ]?immunit[eé]\b/i, /\banticorps\s+antinucl[eé]aires\b/i, /\bfluorescence\b/i],
  },
  {
    theme: "Drépanocytose & Hémoglobinopathies",
    patterns: [/\bdr[eé]panocytose\b/i, /\bthalass[eé]mie\b/i, /\bsyndrome\s+thoracique\s+aigu\b/i],
  },
  {
    theme: "Leucémies (LMC / LLC / LA)",
    patterns: [/\bleuc[eé]mie\b/i, /\blmc\b/i, /\bllc\b/i, /\bbcr[- /]?abl\b/i, /\bphiladelphie\b/i, /\bimatinib\b/i, /\bgumprecht\b/i],
  },
  {
    theme: "Myélome multiple & MGUS",
    patterns: [/\bmy[eé]lome\b/i, /\bmgus\b/i, /\bbence[- ]jones\b/i, /\bdurie\s+et\s+salmon\b/i],
  },
  {
    theme: "Lymphomes (Hodgkin / LNH)",
    patterns: [/\blymphome\b/i, /\bhodgkin\b/i, /\breed[- ]sternberg\b/i, /\bann\s+arbor\b/i, /\brichter\b/i],
  },
  {
    theme: "Anémies hémolytiques",
    patterns: [/\ban[eé]mies?\s+h[eé]molytiques?\b/i, /\bsph[eé]rocytose\b/i, /\bminkowski[- ]chauffard\b/i, /\bg6pd\b/i],
  },
  {
    theme: "Spondylarthrite & Rhumatismes inflammatoires",
    patterns: [/\bspondylarthrite\b/i, /\bspondyloarthrite\b/i, /\bhla[- ]?b27\b/i, /\bsacro[- ]?iliite\b/i],
  },
  {
    theme: "Goutte & Arthropathies microcristallines",
    patterns: [/\bgoutte\b/i, /\btophus\b/i, /\btophi\b/i, /\burate\s+de\s+sodium\b/i, /\bchondrocalcinose\b/i],
  },
];

/**
 * Détecte les thèmes récurrents majeurs des annales qui sont ABSENTS des chapitres sélectionnés
 * par l'étudiant (alerte de couverture du programme avant lancement d'examen blanc).
 */
export function computeAnnaleProgramGaps(
  annales: ReadonlyArray<AnnaleGapSource>,
  selectedLessons: ReadonlyArray<
    Pick<EBLesson, "id" | "title" | "cleanTitle"> & Partial<Pick<EBLesson, "keywords" | "headings">>
  >
): AnnaleProgramGap[] {
  if (!Array.isArray(annales) || annales.length === 0) return [];

  const examEntries: Array<{ key: string; questionTexts: string[] }> = [];
  for (const item of annales) {
    if ("ignoredReason" in item && item.ignoredReason) continue;
    if ("observedQuestions" in item && Array.isArray(item.observedQuestions) && item.observedQuestions.length > 0) {
      const qTexts = item.observedQuestions.map((q) =>
        `${q.stem || ""} ${(q.optionTexts || []).join(" ")}`.trim()
      );
      examEntries.push({ key: item.examId || item.title, questionTexts: qTexts });
    } else if ("rawText" in item && typeof item.rawText === "string" && item.rawText.trim().length >= 30) {
      const parsed = parseUniversalExamAnnale(item.rawText, [], "", new Map(), item.title);
      if (!parsed.isOtherSubjectOnly && parsed.observedQuestions.length > 0) {
        examEntries.push({
          key: item.id || item.title,
          questionTexts: parsed.observedQuestions.map((q) =>
            `${q.stem || ""} ${(q.optionTexts || []).join(" ")}`.trim()
          ),
        });
      }
    }
  }

  const totalQuestions = examEntries.reduce((sum, ex) => sum + ex.questionTexts.length, 0);
  if (totalQuestions === 0) return [];

  const selectedCorpusText = selectedLessons
    .map(
      (l) =>
        `${l.cleanTitle || ""} ${l.title || ""} ${(l.headings || []).slice(0, 20).join(" ")} ${(l.keywords || []).slice(0, 25).join(" ")}`
    )
    .join(" \n ");
  const selectedNorm = normalizeText(selectedCorpusText);

  const canonicalHits = new Map<string, { annales: Set<string>; count: number; patterns: RegExp[] }>();
  for (const exam of examEntries) {
    for (const qText of exam.questionTexts) {
      for (const spec of CANONICAL_EXAM_THEMES) {
        if (spec.patterns.some((re) => re.test(qText))) {
          const entry = canonicalHits.get(spec.theme) || {
            annales: new Set<string>(),
            count: 0,
            patterns: spec.patterns,
          };
          entry.annales.add(exam.key);
          entry.count++;
          canonicalHits.set(spec.theme, entry);
        }
      }
    }
  }

  const gaps: AnnaleProgramGap[] = [];
  if (canonicalHits.size > 0) {
    for (const [theme, info] of canonicalHits.entries()) {
      const sharePct = Math.round((info.count / totalQuestions) * 100);
      if (info.count < 2 && info.annales.size < 2 && sharePct < 5) continue;
      const isCovered = info.patterns.some((re) => re.test(selectedCorpusText));
      if (!isCovered) {
        gaps.push({
          theme,
          annaleCount: info.annales.size,
          questionCount: info.count,
          sharePct,
        });
      }
    }
  } else {
    // Repli générique multi-disciplines (droit, sciences, histoire...) par syntagmes/mots discriminants récurrents
    const tokenHits = new Map<string, { annales: Set<string>; count: number; display: string }>();
    for (const exam of examEntries) {
      for (const qText of exam.questionTexts) {
        const seenInQ = new Set<string>();
        const words = normalizeText(qText)
          .split(" ")
          .filter(
            (w) =>
              w.length >= 6 &&
              !STOPWORDS_FR.has(w) &&
              !STRUCTURAL_HEADER_WORDS.has(w) &&
              !GENERIC_MEDICAL_BRIDGE_WORDS.has(w) &&
              !/^\d+$/.test(w)
          );
        for (const w of words) {
          if (seenInQ.has(w)) continue;
          seenInQ.add(w);
          const prev = tokenHits.get(w) || {
            annales: new Set<string>(),
            count: 0,
            display: w.charAt(0).toUpperCase() + w.slice(1),
          };
          prev.annales.add(exam.key);
          prev.count++;
          tokenHits.set(w, prev);
        }
      }
    }
    for (const [key, info] of tokenHits.entries()) {
      const sharePct = Math.round((info.count / totalQuestions) * 100);
      if (info.count < 3 && info.annales.size < 2) continue;
      if (!selectedNorm.includes(key)) {
        gaps.push({
          theme: info.display,
          annaleCount: info.annales.size,
          questionCount: info.count,
          sharePct,
        });
      }
    }
  }

  return gaps
    .sort((a, b) => b.questionCount - a.questionCount || b.annaleCount - a.annaleCount || a.theme.localeCompare(b.theme))
    .slice(0, 12);
}

export function buildExamDesign(
  analysis: CorpusAnalysis,
  lessonIds: string[],
  lessonTitlesOverride?: Record<string, string>
): ExamDesign {
  const retained = analysis.exams.filter((exam) => !exam.ignoredReason && exam.questionCount > 0);
  if (retained.some((exam) => !Array.isArray(exam.observedQuestions))) {
    throw new Error("Analyse enregistrée avec une version antérieure : relancez l’analyse des annales.");
  }
  const measured = retained.filter(isMeasuredExam);
  const perExamNonQnsCounts = measured
    .map((exam) => exam.observedQuestions!.filter((q) => q.format !== "QNS").length)
    .filter((cnt) => cnt > 0);
  const maxReferenceQuestionCount = perExamNonQnsCounts.length > 0 ? Math.max(...perExamNonQnsCounts) : 0;

  const measuredTotalQ = measured.reduce((sum, exam) => sum + (exam.observedQuestions?.length || 0), 0);
  const rareFormatMinQuotas: Partial<Record<ExamItemFormat, number>> = {};
  for (const st of analysis.formatStatsPerExam || []) {
    if (!st.isRare || st.format === "QNS" || st.format === "CAS_CLINIQUE") continue;
    if (st.totalCount <= 1 && measuredTotalQ >= 40) continue;
    const isMinorityLegacyComplement =
      st.format === "COMPLEMENT_MULTIPLE" &&
      measured.length >= 3 &&
      st.examsPresentCount <= Math.floor(measured.length / 2);
    if (isMinorityLegacyComplement) continue;
    rareFormatMinQuotas[st.format] = Math.max(1, Math.min(3, Math.round(st.avgWhenPresent) || 1));
  }

  const lessonTitles: Record<string, string> = {};
  for (const stat of analysis.lessonStats || []) {
    if (stat.lessonId && stat.title) lessonTitles[stat.lessonId] = stat.title;
  }
  if (lessonTitlesOverride) {
    Object.assign(lessonTitles, lessonTitlesOverride);
  }

  const design = createExamDesign({
    lessonIds,
    lessonTitles: Object.keys(lessonTitles).length > 0 ? lessonTitles : undefined,
    questions: measured.flatMap((exam) => exam.observedQuestions!),
    referenceQuestionCount: maxReferenceQuestionCount,
    hasAnnales: analysis.exams.length > 0,
    preserveRareFormats:
      measured.length >= 2 || (measured.length === 1 && maxReferenceQuestionCount <= 35),
    rareFormatMinQuotas,
  });
  const excluded = retained.filter((exam) => !isMeasuredExam(exam)).map((exam) => `« ${exam.title} »`);
  if (excluded.length) {
    design.warnings.unshift(`Structure non extraite, exclue du plan : ${excluded.join(", ")}.`);
  }
  return design;
}

// ============================================================================
// 4. COMMUNICATION EDGE FUNCTION & CACHE D'AUDIT PERSISTANT
// ============================================================================
const getEbSupabaseUrl = (): string =>
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.location?.origin?.startsWith("http")
    ? "/supabase-proxy"
    : import.meta.env.VITE_SUPABASE_URL || "https://vhzdbhdyytvaipkbcsvs.supabase.co";
const getEbSupabaseAnonKey = (): string => import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

interface EdgeErrorPayload {
  status?: number;
  context?: { status?: number };
  message?: string;
  name?: string;
  issues?: string[];
}

interface EdgeInvokeResult<T = Record<string, unknown>> {
  data: T | null;
  error: EdgeErrorPayload | null;
  status?: number;
}

function isNetworkOrGatewayTimeoutError(err: unknown): boolean {
  const errObj = err as EdgeErrorPayload | null;
  const status = Number(errObj?.status || errObj?.context?.status || 0);
  const name = String(errObj?.name || "").toLowerCase();
  const msg = String(errObj?.message || err || "").toLowerCase();
  if ([502, 503, 504, 522, 524, 546].includes(status)) return true;
  if (status === 500 && /service indisponible|connexion internet|gateway/i.test(msg)) return true;
  return (
    name === "aborterror" ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("load failed") ||
    msg.includes("fetch failed") ||
    msg.includes("délai de génération dépassé") ||
    msg.includes("gateway timeout")
  );
}

function isQuotaOrAuthStopError(err: unknown): boolean {
  const errObj = err as EdgeErrorPayload | null;
  const status = Number(errObj?.status || errObj?.context?.status || 0);
  return status === 401 || status === 403 || status === 429;
}

async function invokeExamenBlancEdge<T = Record<string, unknown>>(
  body: Record<string, unknown>,
  timeoutMs: number,
  onStreamProgress?: (stage: string, message: string) => void
): Promise<EdgeInvokeResult<T>> {
  const accessToken = await getEdgeAccessToken();
  if (!accessToken) {
    return {
      data: null,
      error: { status: 401, message: "Veuillez vous connecter pour accéder à cet espace." },
      status: 401,
    };
  }

  const ebUrl = getEbSupabaseUrl();
  const ebAnonKey = getEbSupabaseAnonKey();

  const executeFetch = async (token: string): Promise<EdgeInvokeResult<T>> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(`${ebUrl}/functions/v1/${EXAMEN_BLANC_EDGE_FUNCTION}`, {
        method: "POST",
        credentials: "omit",
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: ebAnonKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timer);
      const contentType = resp.headers.get("content-type") || "";
      if (resp.ok && contentType.includes("text/event-stream") && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let finalBlockPayload: T | null = null;
        let streamErr: EdgeErrorPayload | null = null;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() || "";
          for (const frame of frames) {
            const eventLine = frame.split("\n").find((l) => l.startsWith("event:"));
            const dataLine = frame.split("\n").find((l) => l.startsWith("data:"));
            const evtName = eventLine ? eventLine.slice(6).trim() : "message";
            if (!dataLine) continue;
            try {
              const parsed = JSON.parse(dataLine.slice(5).trim()) as Record<string, unknown>;
              if (evtName === "progress" && onStreamProgress) {
                onStreamProgress(String(parsed.stage || "progress"), String(parsed.message || ""));
              } else if (evtName === "block") {
                finalBlockPayload = parsed as T;
              } else if (evtName === "error") {
                const rawIssues = Array.isArray(parsed.issues) ? parsed.issues.map(String) : [];
                streamErr = {
                  status: Number(parsed.status || 500),
                  message: String(parsed.error || "Erreur serveur SSE."),
                  issues: rawIssues,
                };
              }
            } catch {
              // ignore fragment malformé
            }
          }
        }
        if (finalBlockPayload) {
          return { data: finalBlockPayload, error: null, status: 200 };
        }
        return {
          data: null,
          error: streamErr || { status: 502, message: "Flux SSE terminé sans bloc validé." },
          status: streamErr?.status || 502,
        };
      }

      const payload = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
      if (resp.ok) {
        return { data: payload as T | null, error: null, status: resp.status };
      }
      const rawIssues = Array.isArray(payload?.issues) ? payload.issues.map(String) : [];
      const issuesDetail = rawIssues.length > 0 ? ` (${rawIssues.slice(0, 2).join(" · ")})` : "";
      const errMsg =
        typeof payload?.error === "string"
          ? `${payload.error}${issuesDetail}`
          : typeof payload?.message === "string"
          ? `${payload.message}${issuesDetail}`
          : `Service temporairement indisponible (HTTP ${resp.status}).`;
      return {
        data: null,
        error: { status: resp.status, message: errMsg, issues: rawIssues },
        status: resp.status,
      };
    } catch (err: unknown) {
      clearTimeout(timer);
      const errObj = err as EdgeErrorPayload;
      return {
        data: null,
        error: {
          name: errObj?.name,
          message: err instanceof Error ? err.message : String(err || "Erreur réseau"),
        },
      };
    }
  };

  if (ebUrl && ebAnonKey) {
    const firstTry = await executeFetch(accessToken);
    if (firstTry.status === 401) {
      try {
        const refreshed = await supabase.auth.refreshSession();
        const freshToken = refreshed.data?.session?.access_token;
        if (!refreshed.error && freshToken && freshToken !== accessToken) {
          return executeFetch(freshToken);
        }
      } catch {
        // conserve le 401 initial
      }
    }
    return firstTry;
  }

  try {
    const res = await supabase.functions.invoke(EXAMEN_BLANC_EDGE_FUNCTION, {
      body,
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const invErr = res.error as EdgeErrorPayload | null;
    const status = Number(invErr?.context?.status || invErr?.status || 0) || undefined;
    return {
      data: (res.data as T | null) ?? null,
      error: invErr ? { status, message: invErr.message || String(invErr) } : null,
      status,
    };
  } catch (err: unknown) {
    return {
      data: null,
      error: { message: err instanceof Error ? err.message : String(err || "Erreur réseau") },
    };
  }
}

interface CachedAuditRecord {
  audit: AIAuditEntry;
  updatedAt: number;
}

const memoryAuditCache = new Map<string, CachedAuditRecord>();
let auditCacheHydrated = false;

async function hydrateAuditCache(): Promise<void> {
  if (auditCacheHydrated || import.meta.env.MODE === "test") return;
  auditCacheHydrated = true;
  try {
    const stored = await idbGet<Record<string, CachedAuditRecord>>(AUDIT_CACHE_STORAGE_KEY);
    if (stored && typeof stored === "object") {
      for (const [k, v] of Object.entries(stored)) {
        if (v?.audit && typeof v.audit.questionCount === "number") {
          memoryAuditCache.set(k, v);
        }
      }
    }
  } catch {
    // ignore IndexedDB errors
  }
}

async function persistAuditCache(): Promise<void> {
  if (import.meta.env.MODE === "test") return;
  if (memoryAuditCache.size > MAX_CACHED_AUDITS) {
    const oldest = [...memoryAuditCache.entries()]
      .sort((a, b) => a[1].updatedAt - b[1].updatedAt)
      .slice(0, memoryAuditCache.size - MAX_CACHED_AUDITS);
    for (const [k] of oldest) memoryAuditCache.delete(k);
  }
  try {
    const plain: Record<string, CachedAuditRecord> = {};
    for (const [k, v] of memoryAuditCache.entries()) plain[k] = v;
    await idbSet(AUDIT_CACHE_STORAGE_KEY, plain);
  } catch {
    // ignore IndexedDB quota
  }
}

const AUDIT_CACHE_SCHEMA_VERSION = "v5";

function buildAnnaleAuditCacheKey(annale: EBAnnale, subjectName: string): string {
  return `${AUDIT_CACHE_SCHEMA_VERSION}::${normalizeText(subjectName)}::${fingerprintText(annale.rawText)}::${annale.rawText.length}`;
}

export async function runDeepAnalysis(params: {
  subjectName: string;
  lessons: EBLesson[];
  annales: EBAnnale[];
  useAI?: boolean;
  forceDeepAudit?: boolean;
  onProgress?: (p: AnalysisProgress) => void;
  isCancelled?: () => boolean;
}): Promise<CorpusAnalysis> {
  const { subjectName, lessons, annales, useAI = true, forceDeepAudit = false, onProgress, isCancelled } = params;
  const usableLessons = flagDuplicateLessons(lessons).filter((l) => !l.duplicateOf);
  const idfMap = buildCorpusIdfMap(usableLessons);
  const aiAudits: Record<string, AIAuditEntry> = {};

  onProgress?.({
    phase: "lecture",
    message: `Indexation lexicale de ${usableLessons.length} chapitre(s) pour « ${subjectName} »…`,
    current: 1,
    total: Math.max(2, annales.length + 2),
  });

  if (annales.length === 0) {
    return computeCorpusAnalysis(subjectName, lessons, [], {});
  }

  await hydrateAuditCache();

  // 1. Lecture structurelle déterministe immédiate sur toutes les annales (< 15 ms, 0 jeton)
  const annalesNeedingRemoteAudit: Array<{ annale: EBAnnale; cacheKey: string; needsObserved: boolean }> = [];

  for (const annale of annales) {
    const rawText = String(annale.rawText || "").trim();
    if (rawText.length < 40 || isCachedAnnaleCrossContaminated(annale.title, rawText)) continue;

    const cacheKey = buildAnnaleAuditCacheKey(annale, subjectName);
    const cached = memoryAuditCache.get(cacheKey);
    if (cached?.audit && !forceDeepAudit) {
      aiAudits[annale.id] = cached.audit;
      continue;
    }

    const localParsed = parseUniversalExamAnnale(rawText, usableLessons, subjectName, idfMap, annale.title);
    const structureBroken = !localParsed.isOtherSubjectOnly && (localParsed.skippedNumbers.length > 0 || localParsed.questionCount === 0);
    const noLessonMatched =
      !localParsed.isOtherSubjectOnly &&
      localParsed.questionCount > 0 &&
      usableLessons.length > 0 &&
      Object.keys(localParsed.lessonQcmCounts).length === 0;

    if (useAI && (forceDeepAudit || structureBroken || noLessonMatched)) {
      annalesNeedingRemoteAudit.push({
        annale,
        cacheKey,
        needsObserved: structureBroken,
      });
    }
  }

  // 2. Appel distant UNIQUEMENT sur les annales lacunaires non présentes en cache (0 gaspillage de quota)
  if (annalesNeedingRemoteAudit.length > 0 && (await getEdgeAccessToken())) {
    const BATCH_SIZE = 3;
    const totalSteps = annalesNeedingRemoteAudit.length + 2;
    let remoteBlocked = false;
    let cacheMutated = false;

    for (let startIdx = 0; startIdx < annalesNeedingRemoteAudit.length; startIdx += BATCH_SIZE) {
      if (isCancelled?.() || remoteBlocked) break;
      const slice = annalesNeedingRemoteAudit.slice(startIdx, startIdx + BATCH_SIZE);

      onProgress?.({
        phase: "audit",
        message: `Affinement sémantique (${startIdx + 1}–${startIdx + slice.length}/${annalesNeedingRemoteAudit.length}) : ${slice
          .map((s) => `« ${cleanLessonTitle(s.annale.title)} »`)
          .join(", ")}…`,
        current: startIdx + 2,
        total: totalSteps,
      });

      await Promise.all(
        slice.map(async ({ annale, cacheKey, needsObserved }) => {
          if (remoteBlocked || isCancelled?.()) return;
          const bodyPayload = {
            action: "audit_exam_annale",
            subjectName,
            examTitle: annale.title,
            examText: String(annale.rawText || "").slice(0, 42000),
            requestObservedQuestions: needsObserved,
            lessons: usableLessons.map((l) => ({
              id: l.id,
              title: l.cleanTitle,
              keywords: (l.keywords || []).slice(0, 15),
            })),
          };

          const res = await invokeExamenBlancEdge<{ audit?: AIAuditEntry } & AIAuditEntry>(bodyPayload, 26000);
          if (res.error && isQuotaOrAuthStopError(res.error)) {
            remoteBlocked = true;
            return;
          }
          if (!res.error && res.data) {
            const auditPayload = (res.data.audit || res.data) as AIAuditEntry;
            if (auditPayload && typeof auditPayload.questionCount === "number") {
              aiAudits[annale.id] = auditPayload;
              memoryAuditCache.set(cacheKey, { audit: auditPayload, updatedAt: Date.now() });
              cacheMutated = true;
            }
          }
        })
      );
    }

    if (cacheMutated) {
      await persistAuditCache();
    }
  }

  const result = computeCorpusAnalysis(subjectName, lessons, annales, aiAudits);

  onProgress?.({
    phase: "verification",
    message: `Calibrage consolidé : ${result.totalAnalyzedQcm} QCM recensés · calibre ${
      result.plannedExamTotalQcm || result.maxQcm || 12
    } QCM · ${result.quota} chapitre(s).`,
    current: 1,
    total: 1,
  });

  return result;
}

// ============================================================================
// 5. REGISTRE ANTI-RÉPÉTITION (MODE INFINI) & FENÊTRE TOURNANTE DU COURS
// ============================================================================
export interface LessonInfiniteMemory {
  lessonKey: string;
  generationCount: number;
  usedFactFingerprints: string[];
  usedStemFingerprints: string[];
  usedStemTexts: string[];
  usedVignetteSeeds: number[];
}

export interface InfiniteExamMemoryLedger {
  globalGenerationCounter: number;
  perLesson: Record<string, LessonInfiniteMemory>;
}

const createEmptyLedger = (): InfiniteExamMemoryLedger => ({
  globalGenerationCounter: 0,
  perLesson: {},
});

let inMemoryInfiniteLedger: InfiniteExamMemoryLedger | null = null;

export const loadInfiniteMemoryLedgerSync = (): InfiniteExamMemoryLedger => {
  if (inMemoryInfiniteLedger) return inMemoryInfiniteLedger;
  try {
    if (typeof localStorage === "undefined") return createEmptyLedger();
    const raw = localStorage.getItem(INFINITE_LEDGER_STORAGE_KEY);
    if (!raw) return createEmptyLedger();
    const parsed = JSON.parse(raw) as Partial<InfiniteExamMemoryLedger> | null;
    return {
      globalGenerationCounter: Number(parsed?.globalGenerationCounter) || 0,
      perLesson: parsed?.perLesson && typeof parsed.perLesson === "object" ? parsed.perLesson : {},
    };
  } catch {
    return createEmptyLedger();
  }
};

export const loadInfiniteMemoryLedger = async (): Promise<InfiniteExamMemoryLedger> => {
  try {
    const idbData = await idbGet<InfiniteExamMemoryLedger>(INFINITE_LEDGER_STORAGE_KEY);
    if (idbData && typeof idbData.globalGenerationCounter === "number") {
      inMemoryInfiniteLedger = idbData;
      return idbData;
    }
    return loadInfiniteMemoryLedgerSync();
  } catch {
    return loadInfiniteMemoryLedgerSync();
  }
};

export const saveInfiniteMemoryLedger = async (ledger: InfiniteExamMemoryLedger): Promise<void> => {
  inMemoryInfiniteLedger = ledger;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(INFINITE_LEDGER_STORAGE_KEY, JSON.stringify(ledger));
    }
  } catch {
    // ignore quota
  }
  try {
    await idbSet(INFINITE_LEDGER_STORAGE_KEY, ledger);
  } catch {
    // ignore idb
  }
};

export const resetInfiniteMemoryLedger = async (): Promise<void> => {
  await saveInfiniteMemoryLedger(createEmptyLedger());
};

export const getInfiniteMemoryStats = (
  ledger?: InfiniteExamMemoryLedger
): { totalGenerations: number; totalUniqueQuestionsTracked: number } => {
  const active = ledger || loadInfiniteMemoryLedgerSync();
  const totalUniqueQuestionsTracked = Object.values(active.perLesson || {}).reduce(
    (sum, item) => sum + (item.usedStemFingerprints?.length || 0),
    0
  );
  return {
    totalGenerations: active.globalGenerationCounter || 0,
    totalUniqueQuestionsTracked,
  };
};

export function fingerprintText(text: string): string {
  const norm = normalizeText(text)
    .split(" ")
    .filter((w) => w.length >= 4 && !STOPWORDS_FR.has(w))
    .slice(0, 14)
    .join("_");
  return norm || normalizeText(text).slice(0, 48);
}

function selectRotatedCourseWindow(
  lesson: EBLesson,
  generationCount: number
): { courseWindow: string; focusHeadings: string[] } {
  const raw = String(lesson.content || "");
  const headings = lesson.headings || [];
  const headingShift = headings.length > 0 ? (generationCount * 2) % headings.length : 0;
  const focusHeadings = [...headings.slice(headingShift), ...headings.slice(0, headingShift)].slice(0, 6);

  if (raw.length <= 20000) {
    return { courseWindow: raw, focusHeadings };
  }

  // Découpage propre par paragraphes pour ne jamais tronquer une phrase ou un tableau en plein milieu
  const paragraphs = raw.split(/\n{2,}/);
  const targetChunks = Math.min(6, Math.max(2, Math.ceil(raw.length / 5000)));
  const approxPerChunk = Math.ceil(raw.length / targetChunks);
  const chunks: string[] = [];
  let acc = "";
  for (const para of paragraphs) {
    if (acc.length > 0 && acc.length + para.length > approxPerChunk && chunks.length < targetChunks - 1) {
      chunks.push(acc.trim());
      acc = para;
    } else {
      acc += (acc ? "\n\n" : "") + para;
    }
  }
  if (acc.trim()) chunks.push(acc.trim());

  const shift = chunks.length > 0 ? generationCount % chunks.length : 0;
  const rotated = [...chunks.slice(shift), ...chunks.slice(0, shift)];
  let selectedText = "";
  for (const ch of rotated) {
    if (selectedText.length + ch.length + 2 > 20000) {
      const remaining = 20000 - selectedText.length;
      if (remaining > 600) selectedText += (selectedText ? "\n\n" : "") + ch.slice(0, remaining);
      break;
    }
    selectedText += (selectedText ? "\n\n" : "") + ch;
  }

  return {
    courseWindow: selectedText || raw.slice(0, 20000),
    focusHeadings,
  };
}

function salvageNonCopiedItems(
  block: ReviewedExamBlock,
  styleRefs: ExamStyleQuestion[],
  lessonId: string
): { salvaged: ReviewedExamBlock | null; droppedCount: number } {
  const copiedOneBased = new Set(copiedExamStyleQuestions(styleRefs, examStyleQuestionsFromBlock(block, lessonId)));
  if (copiedOneBased.size === 0) {
    return { salvaged: block, droppedCount: 0 };
  }
  if (copiedOneBased.size >= block.items.length) {
    return { salvaged: null, droppedCount: block.items.length };
  }
  const keptIndices: number[] = [];
  block.items.forEach((_, idx) => {
    if (!copiedOneBased.has(idx + 1)) keptIndices.push(idx);
  });
  return {
    salvaged: {
      ...block,
      items: keptIndices.map((idx) => block.items[idx]),
      validation: {
        ...block.validation,
        items: keptIndices.map((oldIdx, newIdx) => ({
          ...block.validation.items[oldIdx],
          index: newIdx,
        })),
      },
    },
    droppedCount: copiedOneBased.size,
  };
}

// ============================================================================
// 6. COMPOSITION D'ÉPREUVE RAPIDE, PARALLÈLE (x2) & SANS GASPILLAGE DE QUOTA
// ============================================================================
export async function generateExamBlanc(params: {
  ueName: string;
  subjectName: string;
  selected: EBLesson[];
  analysis: CorpusAnalysis;
  sessionSeed: number;
  onProgress?: (p: AnalysisProgress) => void;
  isCancelled?: () => boolean;
}): Promise<{ blocks: EBBlock[]; warnings: string[]; styleReport?: ExamStyleReport }> {
  const { ueName, subjectName, selected, analysis, sessionSeed, onProgress, isCancelled } = params;
  const warnings: string[] = [];

  if (selected.length === 0) {
    return { blocks: [], warnings: ["Aucune leçon sélectionnée."] };
  }

  // Validation pré-vol AVANT tout appel réseau ou consommation de quota
  const hydratedSelected = selected.map((l) => ensureHydratedLesson(l, subjectName));
  const selectedLessonTitles = Object.fromEntries(
    hydratedSelected.map((lesson) => [lesson.id, lesson.cleanTitle || lesson.title])
  );
  const design = buildExamDesign(
    analysis,
    hydratedSelected.map((lesson) => lesson.id),
    selectedLessonTitles
  );
  warnings.push(...design.warnings);

  const preflightToken = await getEdgeAccessToken();
  if (!preflightToken) {
    throw new Error("Veuillez vous connecter pour composer un examen blanc.");
  }

  const infiniteLedger = structuredClone(await loadInfiniteMemoryLedger());
  infiniteLedger.globalGenerationCounter = (infiniteLedger.globalGenerationCounter || 0) + 1;
  const globalGenNum = infiniteLedger.globalGenerationCounter;

  const systemPrompt = fillSystemPrompt(ueName, subjectName, analysis.quota, analysis.style);
  const styleCorpus: ExamStyleQuestion[] = analysis.exams
    .filter(isMeasuredExam)
    .flatMap((exam) => exam.observedQuestions!)
    .filter((q) => q.format !== "QNS");
  const injectedExamples: ExamStyleQuestion[] = [];
  const totalSteps = design.blocks.length + 1;
  const generatedLessons = new Set<string>();

  // Pré-allocation déterministe des mémoires par bloc avant l'exécution parallèle
  const preparedTasks = design.blocks.map((plannedBlock, i) => {
    const lesson = hydratedSelected.find((candidate) => candidate.id === plannedBlock.lessonIds[0])!;
    const lessonKey = normalizeText(lesson.cleanTitle) || lesson.id;
    if (!infiniteLedger.perLesson[lessonKey]) {
      infiniteLedger.perLesson[lessonKey] = {
        lessonKey,
        generationCount: 0,
        usedFactFingerprints: [],
        usedStemFingerprints: [],
        usedStemTexts: [],
        usedVignetteSeeds: [],
      };
    }
    const lessonMem = infiniteLedger.perLesson[lessonKey];
    if (!generatedLessons.has(lesson.id)) {
      lessonMem.generationCount = (lessonMem.generationCount || 0) + 1;
      generatedLessons.add(lesson.id);
    }
    const currentLessonGen = lessonMem.generationCount;
    const styleReferences = selectExamStyleReferences(styleCorpus, plannedBlock.formats, lesson.id);
    for (const example of styleExamples(styleReferences, lesson.id)) {
      if (
        !injectedExamples.some(
          (entry) =>
            entry.source?.title === example.source?.title &&
            entry.source?.lineStart === example.source?.lineStart &&
            entry.stem === example.stem
        )
      ) {
        injectedExamples.push(example);
      }
    }
    return {
      index: i,
      plannedBlock,
      lesson,
      lessonMem,
      currentLessonGen,
      styleReferences,
    };
  });

  const summarizeItemForMemory = (
    it: { stem: string; options?: EBOption[]; correct?: string[]; statements?: string[] },
    vignetteHint?: string
  ) => {
    const correctTexts = (it.options || [])
      .filter((o) => (it.correct || []).includes(o.letter))
      .map((o) => o.text)
      .join(" / ");
    const stmts = Array.isArray(it.statements) ? ` [${it.statements.slice(0, 4).join(" ; ")}]` : "";
    const vig = vignetteHint && vignetteHint.trim().length > 10 ? `[CAS: ${vignetteHint.trim().slice(0, 120)}] ` : "";
    return `${vig}${it.stem}${stmts} => CLÉ: ${correctTexts || it.options?.[0]?.text || ""}`;
  };

  const generatedBlocksByIndex: Array<EBBlock | null> = new Array(preparedTasks.length).fill(null);
  const fatalBlockErrors: EdgeErrorPayload[] = [];
  const salvageableBlockErrors: string[] = [];
  let completedCount = 0;
  let quotaStopped = false;

  const executeBlockTask = async (task: (typeof preparedTasks)[number]): Promise<void> => {
    if (isCancelled?.() || quotaStopped) return;
    const { index: i, plannedBlock, lesson, lessonMem, currentLessonGen, styleReferences } = task;
    const lessonQuota = plannedBlock.targetItemCount;
    const isCaseBlock = plannedBlock.kind === "CAS_CLINIQUE";

    onProgress?.({
      phase: "redaction",
      message: `Composition docimologique (${Math.min(completedCount + 1, design.blocks.length)}/${
        design.blocks.length
      }) : « ${cleanLessonTitle(lesson.cleanTitle)} » (${lessonQuota} QCM)…`,
      current: Math.min(completedCount + 1, design.blocks.length),
      total: totalSteps,
    });

    const spec: BlueprintSpec = {
      ...plannedBlock,
      id: `block_${globalGenNum}_${i + 1}`,
      groupageCode: analysis.style?.detectedGroupageCode || "",
    };

    const { courseWindow, focusHeadings } = selectRotatedCourseWindow(lesson, currentLessonGen);
    const atomicMatrix = await getOrBuildAtomicKnowledgeMatrix(lesson);
    const effectiveSeed = globalGenNum * 37 + currentLessonGen * 23 + sessionSeed + i * 19;
    // Lots larges (jusqu'à 6 QCM/appel) : divise par 2 à 3 le nombre d'appels et les jetons répétés
    const maxChunkSize = isCaseBlock ? Math.min(5, spec.formats.length) : 6;
    const optionCountsList = spec.optionCounts || spec.formats.map(() => 5);
    const subSpecs: Array<{ subSpec: BlueprintSpec; startIdx: number }> = [];

    if (!isCaseBlock && spec.formats.length > maxChunkSize) {
      for (let startIdx = 0; startIdx < spec.formats.length; startIdx += maxChunkSize) {
        const subFormats = spec.formats.slice(startIdx, startIdx + maxChunkSize);
        const subOptionCounts = optionCountsList.slice(startIdx, startIdx + maxChunkSize);
        subSpecs.push({
          startIdx,
          subSpec: {
            ...spec,
            id: `${spec.id}_part_${subSpecs.length + 1}`,
            formats: subFormats,
            optionCounts: subOptionCounts,
            targetItemCount: subFormats.length,
          },
        });
      }
    } else {
      subSpecs.push({ startIdx: 0, subSpec: spec });
    }

    const accumulatedBlockStems: string[] = [];
    const verifiedSubBlocks: ReviewedExamBlock[] = [];

    const invokeSingleSubSpec = async (
      targetSubSpec: BlueprintSpec,
      seedOffset: number
    ): Promise<EdgeInvokeResult<{ block?: ReviewedExamBlock }>> => {
      const subRefs = selectExamStyleReferences(styleCorpus, targetSubSpec.formats, lesson.id);
      return invokeExamenBlancEdge<{ block?: ReviewedExamBlock }>(
        {
          action: "generate_examen_blanc_block",
          systemPrompt,
          ueName,
          subjectName,
          sessionSeed: effectiveSeed + seedOffset * 13,
          generationNumber: currentLessonGen,
          previouslyAskedStems: [...(lessonMem.usedStemTexts || []), ...accumulatedBlockStems]
            .slice(-18)
            .map((s) => s.slice(0, 180)),
          focusHeadings,
          lessonTitle: cleanLessonTitle(lesson.cleanTitle),
          lessonContent: courseWindow,
          atomicMatrixSummary: atomicMatrix.compactPromptSummary,
          blueprintSpec: targetSubSpec,
          professorStyle: {
            detectedGroupageCode: analysis.style?.detectedGroupageCode || "",
            usesClinicalCases: isCaseBlock,
            avgItemsPerCase: analysis.style?.avgItemsPerCase,
          },
          styleReferences: subRefs.length > 0 ? subRefs : styleReferences,
          enableSonnetSelfCorrection: true,
          enableGeminiRepair: true,
          stream: true,
        },
        45000,
        (_stage, msg) => {
          if (msg) {
            onProgress?.({
              phase: "redaction",
              message: msg,
              current: Math.min(completedCount + 1, design.blocks.length),
              total: totalSteps,
            });
          }
        }
      );
    };

    for (let sIdx = 0; sIdx < subSpecs.length; sIdx++) {
      if (isCancelled?.() || quotaStopped) return;
      const { subSpec } = subSpecs[sIdx];

      let { data, error } = await invokeSingleSubSpec(subSpec, sIdx);
      if (isCancelled?.()) return;

      if (error && isQuotaOrAuthStopError(error)) {
        quotaStopped = true;
        salvageableBlockErrors.push(`« ${lesson.cleanTitle} » : ${error.message || "quota journalier atteint"}`);
        return;
      }

      // Un seul repli sobre sur erreur transitoire réseau/5xx (aucune tempête de micro-appels unitaires)
      if (error && isNetworkOrGatewayTimeoutError(error)) {
        await new Promise((r) => setTimeout(r, 600));
        if (!isCaseBlock && subSpec.formats.length >= 4) {
          const mid = Math.ceil(subSpec.formats.length / 2);
          const subOpts = subSpec.optionCounts || subSpec.formats.map(() => 5);
          const halves: BlueprintSpec[] = [
            {
              ...subSpec,
              id: `${subSpec.id}_h1`,
              formats: subSpec.formats.slice(0, mid),
              optionCounts: subOpts.slice(0, mid),
              targetItemCount: mid,
            },
            {
              ...subSpec,
              id: `${subSpec.id}_h2`,
              formats: subSpec.formats.slice(mid),
              optionCounts: subOpts.slice(mid),
              targetItemCount: subSpec.formats.length - mid,
            },
          ];
          let halfFailed: EdgeErrorPayload | null = null;
          for (let h = 0; h < halves.length; h++) {
            const hRes = await invokeSingleSubSpec(halves[h], sIdx * 7 + h + 1);
            if (hRes.error || !hRes.data?.block) {
              halfFailed = hRes.error || { message: "Délai dépassé sur ce sous-chapitre." };
              break;
            }
            for (const it of hRes.data.block.items || []) {
              accumulatedBlockStems.push(summarizeItemForMemory(it, hRes.data.block.vignette));
            }
            verifiedSubBlocks.push(hRes.data.block);
          }
          if (!halfFailed) continue;
          error = halfFailed;
          data = null;
        } else {
          const retryRes = await invokeSingleSubSpec(subSpec, sIdx + 17);
          data = retryRes.data;
          error = retryRes.error;
        }
      }

      if (isCancelled?.()) return;
      if (error || !data?.block) {
        const errMsg = String(error?.message || "Réponse incomplète du serveur de composition.");
        if (
          error &&
          (Number(error.status) === 422 || Number(error.status) === 429 || isNetworkOrGatewayTimeoutError(error))
        ) {
          salvageableBlockErrors.push(`« ${lesson.cleanTitle} » : ${errMsg}`);
        } else {
          fatalBlockErrors.push({ status: error?.status, message: `« ${lesson.cleanTitle} » : ${errMsg}` });
        }
        return;
      }

      const subBlock = data.block;
      for (const it of subBlock.items || []) {
        accumulatedBlockStems.push(summarizeItemForMemory(it, subBlock.vignette));
      }
      verifiedSubBlocks.push(subBlock);
    }

    if (verifiedSubBlocks.length === 0) return;

    const mergedRaw: ReviewedExamBlock =
      verifiedSubBlocks.length === 1
        ? verifiedSubBlocks[0]
        : {
            kind: verifiedSubBlocks[0].kind,
            header: verifiedSubBlocks[0].header,
            ...(verifiedSubBlocks[0].vignette ? { vignette: verifiedSubBlocks[0].vignette } : {}),
            items: verifiedSubBlocks.flatMap((b) => b.items || []),
            validation: {
              version: 1,
              status: "passed",
              differentModel: verifiedSubBlocks.every((b) => Boolean(b.validation?.differentModel)),
              items: verifiedSubBlocks
                .flatMap((b) => b.validation?.items || [])
                .map((vItem, idx) => ({ ...vItem, index: idx })),
            },
          };

    if (!Array.isArray(mergedRaw.items) || mergedRaw.items.length === 0) {
      fatalBlockErrors.push({ message: `« ${lesson.cleanTitle} » : aucune question valide reçue.` });
      return;
    }

    // Construction de la spécification effective (permet de conserver 5/6 QCM validés si le serveur a écarté 1 question défectueuse)
    const effectiveSpec: BlueprintSpec =
      mergedRaw.items.length < spec.formats.length
        ? {
            ...spec,
            formats: mergedRaw.items.map((it) => it.format),
            optionCounts: mergedRaw.items.map((it) => it.options.length),
            targetItemCount: mergedRaw.items.length,
          }
        : spec;

    const validationErrors = validateReviewedExamBlock(mergedRaw, effectiveSpec, lesson.content);
    if (validationErrors.length > 0) {
      fatalBlockErrors.push({
        message: `« ${lesson.cleanTitle} » : ${validationErrors.slice(0, 3).join(" ")}`,
      });
      return;
    }

    const { salvaged: verified, droppedCount } = salvageNonCopiedItems(mergedRaw, styleReferences, lesson.id);
    if (!verified || verified.items.length === 0) {
      fatalBlockErrors.push({
        message: `« ${lesson.cleanTitle} » : question(s) recopiée(s) d'une annale rejetée(s).`,
      });
      return;
    }
    if (droppedCount > 0) {
      warnings.push(
        `« ${lesson.cleanTitle} » : ${droppedCount} question proche d'une annale a été écartée automatiquement.`
      );
    }
    if (verified.items.length < spec.formats.length && droppedCount === 0) {
      warnings.push(
        `« ${lesson.cleanTitle} » : ${verified.items.length}/${spec.formats.length} questions intégralement vérifiées retenues.`
      );
    }

    const items: EBItem[] = verified.items.map((item, index) => {
      const signature = `${item.stem} ${item.options.map((o) => o.text).join(" ")}`;
      const fingerprint = fingerprintText(signature);
      if (!lessonMem.usedStemFingerprints.includes(fingerprint)) {
        lessonMem.usedStemFingerprints.push(fingerprint);
        lessonMem.usedStemTexts.push(summarizeItemForMemory(item, verified.vignette));
      }
      return {
        ...item,
        id: `eb_${globalGenNum}_${i + 1}_${index + 1}`,
        number: index + 1,
        lessonId: lesson.id,
        lessonTitle: lesson.cleanTitle,
        sourceQuotes: [
          ...new Set(verified.validation.items[index].optionVerdicts.map((v) => v.sourceQuote)),
        ],
      };
    });

    if (lessonMem.usedStemTexts.length > 100) lessonMem.usedStemTexts = lessonMem.usedStemTexts.slice(-100);
    if (lessonMem.usedStemFingerprints.length > 200) {
      lessonMem.usedStemFingerprints = lessonMem.usedStemFingerprints.slice(-200);
    }

    generatedBlocksByIndex[i] = {
      ...verified,
      id: spec.id,
      lessonIds: [lesson.id],
      reviewedBySecondModel: verified.validation.differentModel,
      items,
    };

    completedCount += 1;
    onProgress?.({
      phase: "redaction",
      message: `Chapitre vérifié (${completedCount}/${design.blocks.length}) : « ${cleanLessonTitle(
        lesson.cleanTitle
      )} » (${items.length} QCM)…`,
      current: completedCount,
      total: totalSteps,
    });
  };

  // Exécution par vagues parallèles contrôlées (concurrence = 2) pour diviser le temps d'attente par ~2
  const BLOCK_CONCURRENCY = 2;
  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(BLOCK_CONCURRENCY, preparedTasks.length) },
    async () => {
      while (cursor < preparedTasks.length) {
        if (isCancelled?.() || quotaStopped || fatalBlockErrors.length > 0) break;
        const currentTask = preparedTasks[cursor++];
        if (currentTask) {
          await executeBlockTask(currentTask);
        }
      }
    }
  );
  await Promise.all(workers);

  if (isCancelled?.()) return { blocks: [], warnings: ["Composition interrompue."] };

  if (fatalBlockErrors.length > 0) {
    throw new Error(fatalBlockErrors[0].message || "Échec de vérification d'un bloc.");
  }

  const allBlocks = generatedBlocksByIndex.filter((b): b is EBBlock => b !== null);
  if (allBlocks.length === 0) {
    throw new Error(salvageableBlockErrors[0] || "Aucune question n'a pu être générée.");
  }

  if (salvageableBlockErrors.length > 0) {
    warnings.push(
      `Sujet partiel publié afin de préserver vos questions vérifiées (${salvageableBlockErrors.join(" · ")}).`
    );
  }

  await saveInfiniteMemoryLedger(infiniteLedger);

  let globalNumber = 1;
  for (const b of allBlocks) {
    b.items = b.items.map((it) => ({ ...it, number: globalNumber++ }));
  }

  onProgress?.({
    phase: "verification",
    message: `Cahier d'épreuve vérifié prêt : ${globalNumber - 1} QCM (session #${globalGenNum}).`,
    current: totalSteps,
    total: totalSteps,
  });

  const styleReport = compareExamStyle(
    styleCorpus,
    allBlocks.flatMap((block) => examStyleQuestionsFromBlock(block, block.lessonIds[0])),
    injectedExamples
  );

  return { blocks: allBlocks, warnings, styleReport };
}

// ============================================================================
// 7. PERSISTANCE, SCORING, EXPORT PDF & SECOURS DE LECTURE LOCAL
// ============================================================================
export const loadSessions = (): ExamSession[] => {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ExamSession[]) : [];
  } catch {
    return [];
  }
};

export const saveSessions = (sessions: ExamSession[]): void => {
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions.slice(0, 12)));
  } catch {
    // ignore quota
  }
};

export const loadSessionsAsync = async (): Promise<ExamSession[]> => {
  try {
    const idbData = await idbGet<ExamSession[]>(SESSIONS_STORAGE_KEY);
    if (Array.isArray(idbData) && idbData.length > 0) return idbData;
    const legacy = loadSessions();
    if (legacy.length > 0) await idbSet(SESSIONS_STORAGE_KEY, legacy);
    return legacy;
  } catch {
    return loadSessions();
  }
};

export const saveSessionsAsync = async (sessions: ExamSession[]): Promise<void> => {
  try {
    await idbSet(SESSIONS_STORAGE_KEY, sessions);
  } catch {
    saveSessions(sessions);
  }
};

export const isItemCorrect = (item: EBItem, chosen: string[]): boolean => {
  if (!chosen || chosen.length === 0) return false;
  if (item.format === "QNS") {
    const answerText = (chosen[0] || "").trim();
    if (answerText.length < 8) return false;
    const answerNorm = normalizeText(answerText);
    const expectedTerms = Array.from(
      new Set(
        normalizeText(`${item.explanation || ""} ${item.correct?.[0] || ""}`)
          .split(" ")
          .filter((w) => w.length >= 4 && !STOPWORDS_FR.has(w))
      )
    );
    if (expectedTerms.length === 0) return answerText.length >= 12;
    const hits = expectedTerms.filter((t) => answerNorm.includes(t)).length;
    return hits >= Math.min(3, Math.max(1, Math.ceil(expectedTerms.length * 0.2)));
  }
  const a = [...chosen].map((x) => x.toUpperCase()).sort().join(",");
  const b = [...item.correct].map((x) => x.toUpperCase()).sort().join(",");
  return a === b;
};

export const computeScore = (blocks: EBBlock[], answers: Record<string, string[]>) => {
  const allItems = blocks.flatMap((b) => b.items);
  let found = 0;
  let wrong = 0;
  let answered = 0;
  for (const it of allItems) {
    const ch = answers[it.id] || [];
    if (ch.length > 0 && ch[0] !== "") {
      answered++;
      if (isItemCorrect(it, ch)) found++;
      else wrong++;
    }
  }
  return {
    found,
    wrong,
    total: allItems.length,
    answered,
    remaining: Math.max(0, allItems.length - answered),
  };
};

export const sessionToPdfQuestions = (session: ExamSession): PdfExportQuestion[] =>
  session.blocks.flatMap((block) =>
    block.items.map((it, idx) => {
      const isCase = block.kind === "CAS_CLINIQUE";
      const clinicalLead = isCase && it.lead?.trim() ? it.lead.trim() : undefined;
      const stemParts: string[] = [];
      stemParts.push(it.stem.trim());

      if (it.format === "JUMELAGE" && Array.isArray(it.statements) && it.statements.length >= 2) {
        stemParts.push(
          `Première proposition : ${it.statements[0]}\nPARCE QUE\nSeconde proposition : ${it.statements[1]}`
        );
      } else if (
        it.format === "ASSOCIATION" &&
        it.associationColumns &&
        it.associationColumns.leftItems.length >= 2 &&
        it.associationColumns.rightItems.length >= 2
      ) {
        const leftLines = it.associationColumns.leftItems.map((l) => `${l.id}) ${l.text}`).join("\n");
        const rightLines = it.associationColumns.rightItems.map((r) => `${r.id}. ${r.text}`).join("\n");
        stemParts.push(
          `${it.associationColumns.leftTitle} :\n${leftLines}\n${it.associationColumns.rightTitle} :\n${rightLines}`
        );
      } else if (it.format === "GROUPAGE" && Array.isArray(it.statements) && it.statements.length > 0) {
        stemParts.push(...it.statements.map((s, i) => `${i + 1}. ${s.replace(/^\s*\d+\s*[.)-]\s*/, "").trim()}`));
      }

      return {
        id: it.id,
        number: it.number,
        type: isCase
          ? `Dossier · ${EB_FORMAT_SHORT_LABELS[it.format]}`
          : EB_FORMAT_LABELS[it.format] || "QCM",
        qcmType: it.format.toLowerCase(),
        isClinicalCase: isCase,
        clinicalLead,
        groupageCodeHint: it.format === "GROUPAGE" ? it.groupageCodeHint : undefined,
        clinicalCase: idx === 0 && isCase ? block.vignette : undefined,
        clinicalCaseHeader: idx === 0 && isCase ? block.header : undefined,
        question: stemParts.filter(Boolean).join("\n"),
        options: it.options.map((o) => `${o.letter}. ${o.text}`),
        correct: it.correct,
        correctAnswers: it.correct,
        explanation: it.explanation,
      };
    })
  );

export async function rescueFileReadLocally(
  file: File,
  _mode: "courses" | "annales" = "annales"
): Promise<{ success: boolean; content: string; usedVision: boolean }> {
  const ext = (file.name.split(".").pop() || "").toLowerCase();

  if (ext === "pdf" || file.type === "application/pdf") {
    try {
      const pdfjsLib = (await import("pdfjs-dist")) as unknown as {
        version?: string;
        GlobalWorkerOptions: { workerSrc?: string };
        getDocument: (params: Record<string, unknown>) => {
          promise: Promise<{
            numPages: number;
            getPage: (n: number) => Promise<{
              getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
            }>;
          }>;
        };
      };
      const version = pdfjsLib.version || "5.4.149";
      if (typeof window !== "undefined" && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
        try {
          const workerModule = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
          if (workerModule?.default) pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
        } catch {
          pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}/build/pdf.worker.min.mjs`;
        }
      }
      const arrayBuffer = await file.arrayBuffer();
      const cdnBase = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}`;
      const pdf = await pdfjsLib.getDocument({
        data: new Uint8Array(arrayBuffer.slice(0)),
        wasmUrl: `${cdnBase}/wasm/`,
        iccUrl: `${cdnBase}/iccs/`,
        standardFontDataUrl: `${cdnBase}/standard_fonts/`,
        cMapUrl: `${cdnBase}/cmaps/`,
        cMapPacked: true,
        isEvalSupported: true,
        verbosity: 0,
      }).promise;

      const pageTexts: Array<string | null> = new Array(pdf.numPages).fill(null);
      for (let pNum = 1; pNum <= pdf.numPages; pNum++) {
        const page = await pdf.getPage(pNum);
        const tc = await page.getTextContent();
        const text = tc.items
          .map((item) => (typeof item.str === "string" ? item.str : ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (text.length > 0) pageTexts[pNum - 1] = `--- PAGE ${pNum} ---\n${text}`;
      }
      const joined = pageTexts.filter(Boolean).join("\n\n").trim();
      if (joined.length >= 25) return { success: true, content: joined, usedVision: false };

      const { ocrPdfDocument } = await import("@/lib/ocrEngine");
      const ocrRes = await ocrPdfDocument(file, undefined, { localOnly: true });
      if (ocrRes.text && ocrRes.text.trim().length >= 20) {
        return { success: true, content: ocrRes.text.trim(), usedVision: false };
      }
    } catch {
      // Fallback texte brut ci-dessous
    }
  }

  try {
    const rawText = await file.text();
    if (rawText && rawText.trim().length >= 20 && !rawText.startsWith("%PDF")) {
      return { success: true, content: rawText.trim(), usedVision: false };
    }
  } catch {
    // ignore
  }

  return { success: false, content: "", usedVision: false };
}
