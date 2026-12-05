# Partie 2/4 — Moteur Docimologique Local, Extraction PDF/Office & OCR

> Export 100 % intégral et verbatim (0 ligne omise).


## Sommaire de cette partie

1. `src/lib/examenBlancEngine.ts` — Moteur docimologique universel V4 (parseur sans A..E, tolérance partielle, TF-IDF, mode infini, génération parallèle x2)
2. `src/hooks/useFileReader.ts` — Lecteur universel PDF (tri spatial 2D, séparation colonnes, niveaux de gris x4), DOCX/PPTX/PPT/DOC/ODT/RTF/Images + cache IndexedDB
3. `src/lib/ocrEngine.ts` — Moteur OCR local Tesseract.js + helpers Vision

---

## Fichier : `src/lib/examenBlancEngine.ts`
- **Rôle** : Moteur docimologique universel V4 (parseur sans A..E, tolérance partielle, TF-IDF, mode infini, génération parallèle x2)
- **Volume exact** : 3801 lignes (147.3 Ko)

```ts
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
const MAX_CACHED_AUDITS = 120;

export const EXAMEN_BLANC_SYSTEM_PROMPT = `Tu rédiges un examen blanc pour l'unité d'enseignement « {{UE}} », matière évaluée : « {{SUBJECT}} ». Chapitres couverts par la session : {{QUOTA}}.

RÈGLES :
1. Adapte-toi uniquement à la discipline « {{SUBJECT}} », au contenu des cours fournis et à la structure réellement mesurée dans ses annales. N'importe aucune notion, aucun contexte ni vocabulaire d'une autre matière ou d'un autre chapitre.
2. La structure de chaque bloc (dossier ou questions indépendantes, format et nombre de choix de chaque question) est imposée par le plan d'épreuve joint à la demande : ne la modifie jamais.
3. Reprends les tournures d'énoncé observées dans les annales en les appliquant exclusivement au chapitre demandé ; ne recopie jamais une question d'annale.
4. Avant de répondre, relis chaque question : la ou les lettres de \`correct\` doivent correspondre exactement aux lettres de \`options\` et à l'explication.`;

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
  if (normTitle.includes("hemato") || normTitle.includes("systeme") || normTitle.includes("systemique")) {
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
  /\b(?:droit|histoire|g[eé]ographie|philosophie|[eé]conomie|gestion|sociologie|psychologie|math[eé]matiques?|physique|chimie|informatique|statistiques?|biologie|physiologi[eo]?e?|anatomie|biochimie|biophysique|histologie|embryologie|g[eé]n[eé]tique|immunologie|bact[eé]riologie|virologie|parasitologie|pharmacologie|cardiologie|pneumologie|neurologie|n[eé]phrologie|urologie|rhumatologie|orthop[eé]die|traumatologie|h[eé]matologie|maladies\s+de\s+syst[eè]me|endocrinologie|infectiologie|dermatologie|p[eé]diatrie|gyn[eé]cologie|obst[eé]trique|psychiatrie|ophtalmologie|orl|stomatologie|chirurgie|m[eé]decine|sant[eé]|s[eé]miologie|th[eé]rapeutique)\b/i;

const STANDALONE_DISCIPLINE_HEADING_REGEX =
  /^(?:traumatologie|orthop[eé]die|rhumatologie(?:\s*(?:&|et)\s*sciences\s+de\s+base)?|physiologi[eo]?e?|anatomie(?:\s+pathologique)?|cardiologie|pneumologie|neurologie|gastro[- ]?ent[eé]rologie|h[eé]matologie(?:\s+clinique)?|maladies\s+de\s+syst[eè]me|n[eé]phrologie|urologie|endocrinologie|p[eé]diatrie|gyn[eé]cologie|obst[eé]trique|infectiologie|dermatologie|ophtalmologie|orl|stomatologie|psychiatrie|pharmacologie|biochimie|biophysique|histologie|embryologie|g[eé]n[eé]tique|immunologie|bact[eé]riologie|virologie|parasitologie|sant[eé]\s+publique)\s*:?\s*$/i;

function preprocessSubjectSectionText(rawText: string): string {
  return String(rawText || "")
    .replace(/\r\n?/g, "\n")
    .replace(/(Rhumatologie\s*(?:&|et))\s*\n+\s*(Sciences\s+de\s+Base)/gi, "$1 $2")
    .replace(/\b(Anatomie)\s*\n+\s*(Pathologique)\b/gi, "$1 $2")
    .replace(
      /(?:^|\n)[ \t]*(EC\s*\d+)[ \t]*\n+[ \t]*([A-ZÀ-Ý][A-Za-zÀ-ÿ'’& -]{3,60})(?=\s*\n)/g,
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
  if (/^(?:SECTION|PARTIE|[ÉE]PREUVE|SOUS[- ][ÉE]PREUVE|EC\s*\d+|[ÉE]L[ÉE]MENT\s+CONSTITUTIF|MATI[ÈE]RE|MODULE|DISCIPLINE)\b/i.test(t)) {
    if (/^(?:EXAMEN\s+FINAL|DEVOIR|[ÉE]PREUVES?\s*\/\s*QCM)\b/i.test(t)) return false;
    return headingTopicWords(t).length > 0;
  }
  const roman = t.match(/^[IVX]{1,4}\s*[.)\-–—]\s*(.{3,})$/);
  if (!roman || /\b(?:CAS|DOSSIER|EXERCICE|[ÉE]TUDE|SITUATION|OBSERVATION|QUESTIONS?|QCM)\b/i.test(roman[1])) return false;
  // Un sous-titre romain ("I. ARTHRITES SEPTIQUES") à l'intérieur d'une épreuve n'est une frontière de matière
  // que s'il mentionne explicitement un intitulé disciplinaire reconnu ("I - DROIT CIVIL", "II - CARDIOLOGIE").
  if (!ROMAN_DISCIPLINE_KEYWORD_REGEX.test(roman[1])) return false;
  const letters = roman[1].replace(/[^A-Za-zÀ-ÿ]/g, "");
  return letters.length >= 4 && letters.replace(/[^A-ZÀ-Ý]/g, "").length / letters.length >= 0.7;
}

function isolateSubjectSectionUniversal(
  rawText: string,
  subjectName: string,
  usableLessons: EBLesson[]
): { isolatedText: string; isOtherSubjectOnly: boolean; wasExplicitlyIsolated?: boolean } {
  const text = preprocessSubjectSectionText(rawText);
  if (!text.trim()) return { isolatedText: "", isOtherSubjectOnly: false };

  const normSubj = normalizeText(subjectName);
  const subjTokens = normSubj.split(" ").filter((t) => t.length >= 3 && !STOPWORDS_FR.has(t));
  const subjectTopic = headingTopicWords(subjectName);
  const subjectAcronym = /^[a-z]{2,5}$/.test(normSubj) ? normSubj : "";

  const corpusVocabulary = new Set<string>();
  for (const l of usableLessons) {
    for (const t of normalizeText(l.cleanTitle).split(" ")) {
      if (t.length >= 4 && !STOPWORDS_FR.has(t)) corpusVocabulary.add(t);
    }
    for (const kw of (l.keywords || []).slice(0, 45)) {
      if (kw.length >= 4) corpusVocabulary.add(kw);
    }
  }
  const vocabularyMatches = (body: string) => {
    const normSeg = normalizeText(body.slice(0, 14000));
    let hits = 0;
    for (const word of corpusVocabulary) {
      if (normSeg.includes(word)) hits++;
    }
    return corpusVocabulary.size > 0 && hits >= Math.min(6, Math.max(2, Math.floor(corpusVocabulary.size * 0.06)));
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
          return matched > 0 && (matched === subjectTopic.length || covered === topic.length);
        }
        if (subjectAcronym) return topic.map((word) => word[0]).join("").includes(subjectAcronym);
        return false;
      };
      const canCompareNames = topical.some((segment) => headerMatches(segment.topic));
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

  if (usableLessons.length > 0 && text.length > 200) {
    const normFull = normalizeText(text.slice(0, 35000));
    let vocabHits = 0;
    for (const word of corpusVocabulary) {
      if (normFull.includes(word)) vocabHits++;
    }
    const hasSubjectName =
      (subjTokens.length > 0 && subjTokens.some((st) => normFull.includes(st))) ||
      subjectTopic.some((st) => normFull.split(" ").some((w) => w.length >= 4 && sameTopicWord(st, w)));
    const headLines = text.slice(0, 800).split("\n").slice(0, 12).join(" ");
    const explicitForeignDisciplineInHeader =
      ROMAN_DISCIPLINE_KEYWORD_REGEX.test(headLines) && !hasSubjectName;
    if (!hasSubjectName && explicitForeignDisciplineInHeader && vocabHits < Math.min(2, Math.max(1, corpusVocabulary.size))) {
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
    /^(?:compl[eé]ments?\s+multiples?|questions?\s+[àa]\s+choix\s+multiples?)\s*[:.]?\s*$/i.test(t) ||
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
  if (/^(?:r[eé]pondre|comment\s+r[eé]pondre|choisir\s+votre\s+r[eé]ponse\s+selon\s+le\s+code(?:\s+suivant)?)\s*[:.]?\s*$/i.test(t)) {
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

  const { isolatedText, isOtherSubjectOnly, wasExplicitlyIsolated } = isolateSubjectSectionUniversal(
    rawText,
    subjectName,
    usableLessons
  );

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
    /(?:^|\n)\s*((?:[IVX]+\s*-\s*)?(?:cas\s+(?:clinique|pratique)|dossier(?:\s+(?:clinique|documentaire))?|[eé]tude\s+de\s+cas|exercice|situation\s+(?:clinique|probl[eè]me)|observation\s+clinique)\s*(?:n\s*[°o]?\s*)?[0-9IVX]*)\s*[:.–—-]?\s*([^\n]+(?:\n(?!\s*(?:QCM|QNS|Question|Q\s*\d|\d{1,3}\s*[.)–-]))[^\n]+)*)/gim;
  const caseBlocks: Array<{ start: number; header: string; vignette: string }> = [];
  let cm: RegExpExecArray | null;
  while ((cm = caseRegex.exec(cleaned)) !== null) {
    const headerStr = (cm[1] || "Cas clinique").trim();
    const vignetteStr = (cm[2] || "").replace(/\s+/g, " ").trim();
    if (vignetteStr.length < 30) continue;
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

  while ((m = qRegex.exec(cleaned)) !== null) {
    const num = parseInt(m[1] || m[2] || m[3] || m[4], 10);
    const explicit = Boolean(m[1] || m[2] || m[3]);
    const isQnsTag = Boolean(m[2]);

    if (!explicit) {
      const afterText = cleaned.slice(m.index + m[0].length, m.index + m[0].length + 40);
      if (/^(?:\d+\s*[/-]\s*\d+|\s*(?:min|mn|ml|mg|g|kg|h|j|ans|mois|semaines|mm|cm|ui|l)\b(?!['’]))/i.test(afterText)) {
        continue;
      }
    }

    if (!explicit && num >= 1 && num <= 6 && rawMatches.length > 0) {
      const prev = rawMatches[rawMatches.length - 1];
      const betweenText = cleaned.slice(prev.index, m.index);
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
      const hasSectionHeaderBetween = sectionFormatMarkers.some(
        (marker) => marker.index > prev.index && marker.index < matchPos
      );
      if (!hasOptionsBetween && !hasSectionHeaderBetween) continue;
    }
    if (num >= 1 && num <= 150) {
      rawMatches.push({ index: m.index, num, explicit, isQnsTag });
    }
  }

  const optionLineInSegment =
    /(?:^|\n)[ \t]*(?:(?:[□☐■▪▫•◦●∙·*–—-][ \t]*)?(?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.:)/–,\\-])|[□☐■▪▫•◦●∙·*–—]|1\s*[.):/–-])\s*\S+/im;
  const matches = rawMatches.filter((cand, idx) => {
    if (cand.explicit || rawMatches.length < 3) return true;
    const nextIdx = idx + 1 < rawMatches.length ? rawMatches[idx + 1].index : cleaned.length;
    const candSlice = cleaned.slice(cand.index, nextIdx);
    const hasStructInSlice =
      optionLineInSegment.test(candSlice) ||
      /\b(?:par\s*ce\s+que|cause\s+pour\s+laquelle)\b/i.test(candSlice);
    if (idx === rawMatches.length - 1) {
      const prev = rawMatches[idx - 1];
      if (cand.num < prev.num && prev.num >= 5 && !hasStructInSlice) return false;
      return true;
    }
    if (idx === 0) return true;
    const prev = rawMatches[idx - 1];
    const next = rawMatches[idx + 1];
    if (prev.num < next.num && (cand.num > next.num + 1 || cand.num < prev.num) && next.num - prev.num <= 6) {
      if (!hasStructInSlice) return false;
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

  const stripQuestionNumber = (value: string) =>
    value
      .replace(/^\s*(?:QCM|QNS|Question|Q|N\s*[°o])\s*(?:n\s*[°o]?\s*)?\d+\s*(?:\(([A-Za-z]+)\))?\s*[.:)/–-]*\s*/i, (_, tag: string) =>
        tag ? `(${tag}) ` : ""
      )
      .replace(/^\s*\d+\s*[.:)/–-]\s*/, "")
      .replace(/^\s*[–—]\s*/, "");
  const formatLabel =
    /^\(?\s*(ÉLECTION|ELECTION|CENSURE|GROUPAGE|JUMELAGE|ASSOCIATION|COMPL[ÉE]MENTS?[\s_-]+MULTIPLES?|QNS|J)\s*\)?\b\s*[-:–—]?\s*/i;
  const blocks = matches.map((question, index) => {
    let end = index + 1 < matches.length ? matches[index + 1].index : cleaned.length;
    const nextCase = caseBlocks.find((cb) => cb.start > question.index && cb.start < end);
    if (nextCase) end = nextCase.start;
    const nextFormatHeader = sectionFormatMarkers.find(
      (marker) => marker.index > question.index + 6 && marker.index < end
    );
    if (nextFormatHeader) end = nextFormatHeader.index;

    let activeSectionFormat: EBFormat | undefined;
    for (const marker of sectionFormatMarkers) {
      if (marker.index <= question.index) activeSectionFormat = marker.format;
      else break;
    }

    const raw = cleaned.slice(question.index, end).trim();
    const withoutLegend = raw
      .split("\n")
      .filter((line, lineIdx) => lineIdx === 0 || (!isCodeLegend(line) && !isFormatInstructionOrLegendLine(line)))
      .join("\n");
    const option =
      /(?:^|\n)[ \t]*(?:(?:\([A-J]\)|\[[A-J]\]|[A-J]\s*[.:)/–,\\-])|1\s*[.):/–-]|[□☐■▪▫•◦●∙·*–—]|-(?=[ \t]+\S)|\.(?=[ \t]*[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ0-9«"(]))[ \t]*\S/im.exec(
        withoutLegend
      );
    const stem = option
      ? withoutLegend.slice(0, option.index).trim()
      : withoutLegend.split(/\r?\n/).slice(0, 2).join(" ").trim();
    const numbered = stripQuestionNumber(stem);
    const label = numbered.match(formatLabel)?.[1];
    const normalizedLabel = label
      ? normalizeText(label)
          .replace(/\s+/g, "_")
          .replace(/^complements?_multiples?$/, "COMPLEMENT_MULTIPLE")
          .replace(/^j$/, "JUMELAGE")
          .toUpperCase()
      : undefined;
    const explicitFormat = normalizedLabel as ObservedExamQuestion["format"] | undefined;
    const cleanStem = numbered.replace(formatLabel, "").replace(/\s+/g, " ").trim();
    return {
      raw,
      withoutLegend,
      stem,
      cleanStem,
      explicitFormat,
      activeSectionFormat,
      options: option ? withoutLegend.slice(option.index).trim() : "",
    };
  });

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
  const inferredCaseEnds: number[] = [];
  const caseRanges = caseBlocks.map((cb, index) => {
    const next = caseBlocks[index + 1]?.start ?? cleaned.length;
    const first = matches.findIndex((question) => question.index >= cb.start && question.index < next);
    if (first < 0) return { ...cb, end: cb.start };
    const instructions =
      /(?:^|\n)[ \t]*(?:II\s*[.)-]?\s*QCM\b|DEUXI[ÈE]ME\s+PARTIE|2[ÈE]?ME\s+PARTIE|QUESTIONS?\s+(?:ISOL[ÉE]ES?|[ÀA]\s+CHOIX\s+MULTIPLES?|[ÀA]\s+R[ÉE]PONSES\s+GROUP[ÉE]ES)|QCM\s+(?:HORS\s+CAS|GROUPAGE|:)|(?:GROUPAGE|CENSURE|[ÉE]LECTION|JUMELAGE|ASSOCIATION|COMPL[ÉE]MENTS?[ _-]+MULTIPLES?)\s*[:(]|COMMENT\s+R[ÉE]PONDRE\b|R[ÉE]PONSES\s*:)/im;
    const tail = cleaned.slice(matches[first].index, next);
    const boundary = instructions.exec(tail);
    let end = boundary ? matches[first].index + boundary.index : next;
    const candidates = matches.map((q, i) => ({ ...q, i })).filter((q) => q.index >= cb.start && q.index < end);
    const vignetteRoots = roots(cb.vignette);
    const contextRoots = new Set(vignetteRoots);
    let lastLinked = 0;
    candidates.forEach((question, position) => {
      const stem = normalizeText(blocks[question.i].cleanStem);
      const cue =
        /\b(?:vous|votre|vos|ci dessus|precedemment|precedent\w*|plus tard|ulterieurement|retenu\w*|evoqu\w*|suspect\w*|chez lui|chez elle|ce cas|ce dossier|ce contexte|cette situation|ce document|ce texte|cet extrait|cet exercice|l enonce)\b/.test(
          stem
        );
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
            !instructions.test(line) &&
            !/^[ \t]*(?:QCM|QNS|Q(?:uestion)?)\s*\d/i.test(line)
        );
      if (position === 0 || cue || referenced || shared || previousTail.length > 0) lastLinked = position;
      for (const root of roots(blocks[question.i].cleanStem)) contextRoots.add(root);
    });
    if (!boundary && candidates.length - lastLinked - 1 >= 2) {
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

    const isExplicitOpenQns =
      matches[i].isQnsTag ||
      /(?:^|\n)\s*(?:QNS|QROC|Question\s+r[eé]dactionnelle|R[eé]ponse\s+(?:courte|ouverte))\b/i.test(rawQBlock);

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

    validQuestionBlocksCount++;
    const activeCase = caseRanges.find((cb) => cb.start <= start && start < cb.end);
    const caseKey = activeCase ? `${examTitleHint}#${activeCase.start}` : undefined;
    if (caseKey) allActiveCaseKeys.add(caseKey);

    const normStem = normalizeText(stemPart);
    const hasCensureStemCue =
      /\bcensure\b|\bfausse\b|\binexacte\b|\berronee\b|\bsauf\b|\bn\s*est\s+pas\b|\bmauvaise\b|\bincorrecte\b|\ba\s+l\s+exception\b|\bne\s+fait\s+pas\s+partie\b/.test(
        normStem
      );
    const hasComplementMultipleStemCue =
      /\bcomplement[s]?\s+multiple[s]?\b|\blesquelles\b|\blesquels\b|\bdeux\s+(?:\(02\)\s+)?(?:des|parmi|reponses|propositions|caracteres|complications)\b|\btrois\s+(?:\(03\)\s+)?(?:des|parmi|reponses|propositions|caracteres)\b|\bchoisir\s+\d|\bcocher\s+(?:la\s+ou\s+)?les\b|\bquelles\s+sont\s+(?:les|parmi)\b|\bquels\s+sont\s+(?:les|parmi)\b/.test(
        normStem
      );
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
    skippedNumbers,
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

    const { isolatedText } = isolateSubjectSectionUniversal(effectiveRawText, subjectName, usableLessons);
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

    if (aiAudit?.ignoredReason === "OTHER_SUBJECT" || (!aiAudit && parsedLocal.isOtherSubjectOnly)) {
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

    if (finalQCount > 0) {
      seenExamFingerprints.set(fingerprint, annale.title);
    } else {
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
      observedQuestions: effectiveObservedQuestions.map((question) =>
        question.source ? { ...question, source: { ...question.source, examId: annale.id } } : question
      ),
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
    if (st.isRare && st.format !== "QNS" && st.format !== "CAS_CLINIQUE") {
      rareFormatMinQuotas[st.format] = Math.max(1, st.maxInSingleExam || Math.round(st.avgWhenPresent) || 1);
    }
  }

  let plannedExamFormatCounts: Partial<Record<EBFormat, number>> = {};
  let plannedExamTotalQcm = maxReferenceQuestionCount || maxQcm || 12;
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
    durationMin: (maxQcm || avgQcmMeasured) > 25 ? 90 : 60,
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
    },
    warnings,
  };
}

export function buildExamDesign(analysis: CorpusAnalysis, lessonIds: string[]): ExamDesign {
  const retained = analysis.exams.filter((exam) => !exam.ignoredReason && exam.questionCount > 0);
  if (retained.some((exam) => !Array.isArray(exam.observedQuestions))) {
    throw new Error("Analyse enregistrée avec une version antérieure : relancez l’analyse des annales.");
  }
  const measured = retained.filter(isMeasuredExam);
  const perExamNonQnsCounts = measured
    .map((exam) => exam.observedQuestions!.filter((q) => q.format !== "QNS").length)
    .filter((cnt) => cnt > 0);
  const maxReferenceQuestionCount = perExamNonQnsCounts.length > 0 ? Math.max(...perExamNonQnsCounts) : 0;

  const rareFormatMinQuotas: Partial<Record<ExamItemFormat, number>> = {};
  for (const st of analysis.formatStatsPerExam || []) {
    if (st.isRare && st.format !== "QNS" && st.format !== "CAS_CLINIQUE") {
      rareFormatMinQuotas[st.format] = Math.max(1, st.maxInSingleExam || Math.round(st.avgWhenPresent) || 1);
    }
  }

  const design = createExamDesign({
    lessonIds,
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
  timeoutMs: number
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

function buildAnnaleAuditCacheKey(annale: EBAnnale, subjectName: string, usableLessons: EBLesson[]): string {
  const lessonsSig = usableLessons
    .map((l) => `${l.id}:${normalizeText(l.cleanTitle)}`)
    .sort()
    .join("|");
  return `${normalizeText(subjectName)}::${fingerprintText(annale.rawText)}::${annale.rawText.length}::${lessonsSig}`;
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

    const cacheKey = buildAnnaleAuditCacheKey(annale, subjectName, usableLessons);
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
  const design = buildExamDesign(
    analysis,
    hydratedSelected.map((lesson) => lesson.id)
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
          blueprintSpec: targetSubSpec,
          professorStyle: {
            detectedGroupageCode: analysis.style?.detectedGroupageCode || "",
            usesClinicalCases: isCaseBlock,
            avgItemsPerCase: analysis.style?.avgItemsPerCase,
          },
          styleReferences: subRefs.length > 0 ? subRefs : styleReferences,
          enableSonnetSelfCorrection: true,
          enableGeminiRepair: true,
        },
        50000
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
      const stemParts: string[] = [];
      if (it.lead && block.kind === "CAS_CLINIQUE") {
        stemParts.push(it.lead.trim());
      }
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
        type:
          block.kind === "CAS_CLINIQUE"
            ? `Dossier · ${EB_FORMAT_SHORT_LABELS[it.format]}`
            : EB_FORMAT_LABELS[it.format] || "QCM",
        qcmType: block.kind === "CAS_CLINIQUE" ? "cas_clinique" : it.format.toLowerCase(),
        groupageCodeHint: it.format === "GROUPAGE" ? it.groupageCodeHint : undefined,
        clinicalCase: idx === 0 && block.kind === "CAS_CLINIQUE" ? block.vignette : undefined,
        clinicalCaseHeader: idx === 0 && block.kind === "CAS_CLINIQUE" ? block.header : undefined,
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
```

## Fichier : `src/hooks/useFileReader.ts`
- **Rôle** : Lecteur universel PDF (tri spatial 2D, séparation colonnes, niveaux de gris x4), DOCX/PPTX/PPT/DOC/ODT/RTF/Images + cache IndexedDB
- **Volume exact** : 1539 lignes (56.6 Ko)

```ts
// src/hooks/useFileReader.ts
// Lecteur documentaire universel haute vitesse : PDF (vectoriel parallèle + reconnaissance optique + OCR local),
// PowerPoint (.pptx ET .ppt binaire OLE2), Word (.docx ET .doc), ODT, RTF, TXT/MD et Images, avec cache persistant.
import { useState, useCallback, useRef } from "react";
import { get as idbGet, set as idbSet } from "idb-keyval";
import { supabase } from "@/integrations/supabase/client";
import { getEdgeAccessToken } from "@/lib/edgeAuth";

export interface ReadingProgress {
  stage: string;
  pct?: number;
  page?: number;
  total?: number;
}
export type FileReaderProgress = ReadingProgress;

export interface ReadFileOptions {
  mode?: "courses" | "annales";
  forceFullExtraction?: boolean;
  stripHandwrittenCorrections?: boolean;
  onProgress?: (progress: ReadingProgress) => void;
}

export interface ReadFileResult {
  success: boolean;
  content: string;
  usedVision?: boolean;
  usedLocalOcr?: boolean;
  pageCount?: number;
  extractionMethod?: "vector" | "vision" | "ocr" | "office" | "legacy_binary" | "text";
  error?: string;
}

const SUPABASE_URL =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.location?.origin?.startsWith("http")
    ? "/supabase-proxy"
    : import.meta.env.VITE_SUPABASE_URL || "https://vhzdbhdyytvaipkbcsvs.supabase.co";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

const FILE_EXTRACT_CACHE_KEY = "dawjang_file_extract_cache_v2";
const MAX_CACHED_EXTRACTIONS = 60;

interface CachedFileExtractionEntry {
  result: ReadFileResult;
  updatedAt: number;
}

const memoryExtractCache = new Map<string, CachedFileExtractionEntry>();
let idbExtractCacheLoaded = false;

function canUseExtractionCache(file: File): boolean {
  if (!file || file.size < 128) return false;
  if (import.meta.env.MODE === "test") return false;
  return true;
}

function buildFileExtractionCacheKey(file: File, mode: string, forceFull: boolean): string {
  return `${file.name}::${file.size}::${file.lastModified || 0}::${mode}::${forceFull ? "full" : "smart"}`;
}

async function getCachedExtraction(cacheKey: string): Promise<ReadFileResult | null> {
  const mem = memoryExtractCache.get(cacheKey);
  if (mem?.result?.success && mem.result.content.length >= 20) {
    return mem.result;
  }
  if (!idbExtractCacheLoaded) {
    idbExtractCacheLoaded = true;
    try {
      const persisted = await idbGet<Record<string, CachedFileExtractionEntry>>(FILE_EXTRACT_CACHE_KEY);
      if (persisted && typeof persisted === "object") {
        for (const [k, v] of Object.entries(persisted)) {
          if (v?.result?.success && v.result.content?.length >= 20) {
            memoryExtractCache.set(k, v);
          }
        }
      }
    } catch {
      // ignore IndexedDB unavailability
    }
  }
  const hydrated = memoryExtractCache.get(cacheKey);
  return hydrated?.result?.success && hydrated.result.content.length >= 20 ? hydrated.result : null;
}

async function saveCachedExtraction(cacheKey: string, result: ReadFileResult): Promise<void> {
  if (!result.success || result.content.length < 20) return;
  memoryExtractCache.set(cacheKey, { result, updatedAt: Date.now() });
  if (memoryExtractCache.size > MAX_CACHED_EXTRACTIONS) {
    const oldest = [...memoryExtractCache.entries()]
      .sort((a, b) => a[1].updatedAt - b[1].updatedAt)
      .slice(0, memoryExtractCache.size - MAX_CACHED_EXTRACTIONS);
    for (const [k] of oldest) {
      memoryExtractCache.delete(k);
    }
  }
  try {
    const serialized: Record<string, CachedFileExtractionEntry> = {};
    for (const [k, v] of memoryExtractCache.entries()) {
      serialized[k] = v;
    }
    await idbSet(FILE_EXTRACT_CACHE_KEY, serialized);
  } catch {
    // ignore IndexedDB quota
  }
}

function stripNullBytes(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    if (input.charCodeAt(i) !== 0) out += input[i];
  }
  return out;
}

// ============================================================================
// 1. LECTEUR BINAIRE OLE2 / CFB NATIF POUR ANCIENS FICHIERS .PPT & .DOC
// ============================================================================
const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ENDOFCHAIN = 0xfffffffe;
const FREESECT = 0xffffffff;

function isOle2Container(bytes: Uint8Array): boolean {
  if (bytes.length < 512) return false;
  for (let i = 0; i < OLE2_MAGIC.length; i++) {
    if (bytes[i] !== OLE2_MAGIC[i]) return false;
  }
  return true;
}

function readOle2Stream(buffer: ArrayBuffer, targetStreamName: string): Uint8Array | null {
  const bytes = new Uint8Array(buffer);
  if (!isOle2Container(bytes)) return null;
  const dv = new DataView(buffer);

  const sectorShift = dv.getUint16(30, true);
  if (sectorShift < 7 || sectorShift > 16) return null;
  const sectorSize = 1 << sectorShift;
  const entriesPerSector = sectorSize >>> 2;

  const firstDirSector = dv.getUint32(48, true);
  let difatSector = dv.getUint32(68, true);
  const numDifatSectors = dv.getUint32(72, true);

  // 1. Collecte des secteurs FAT depuis l'en-tête (109 entrées) puis les secteurs DIFAT
  const fatSectorIds: number[] = [];
  for (let i = 0; i < 109; i++) {
    const sid = dv.getUint32(76 + i * 4, true);
    if (sid === FREESECT || sid === ENDOFCHAIN) break;
    fatSectorIds.push(sid);
  }

  let difatLoops = 0;
  while (
    difatSector !== FREESECT &&
    difatSector !== ENDOFCHAIN &&
    difatLoops < Math.min(numDifatSectors + 2, 256)
  ) {
    const base = (difatSector + 1) * sectorSize;
    if (base + sectorSize > bytes.length) break;
    for (let i = 0; i < entriesPerSector - 1; i++) {
      const sid = dv.getUint32(base + i * 4, true);
      if (sid !== FREESECT && sid !== ENDOFCHAIN) fatSectorIds.push(sid);
    }
    difatSector = dv.getUint32(base + (entriesPerSector - 1) * 4, true);
    difatLoops++;
  }

  // 2. Assemblage de la table FAT
  const fat = new Uint32Array(fatSectorIds.length * entriesPerSector);
  for (let f = 0; f < fatSectorIds.length; f++) {
    const base = (fatSectorIds[f] + 1) * sectorSize;
    if (base + sectorSize > bytes.length) continue;
    for (let i = 0; i < entriesPerSector; i++) {
      fat[f * entriesPerSector + i] = dv.getUint32(base + i * 4, true);
    }
  }

  const readChain = (startSector: number, maxBytes?: number): Uint8Array => {
    const chunks: Uint8Array[] = [];
    const visited = new Set<number>();
    let sec = startSector;
    let collected = 0;

    while (sec !== ENDOFCHAIN && sec !== FREESECT && sec < fat.length && !visited.has(sec)) {
      visited.add(sec);
      const offset = (sec + 1) * sectorSize;
      if (offset >= bytes.length) break;
      const available = Math.min(sectorSize, bytes.length - offset);
      const take = maxBytes !== undefined ? Math.min(available, maxBytes - collected) : available;
      if (take <= 0) break;
      chunks.push(bytes.subarray(offset, offset + take));
      collected += take;
      if (maxBytes !== undefined && collected >= maxBytes) break;
      sec = fat[sec];
    }

    const out = new Uint8Array(collected);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return out;
  };

  // 3. Lecture du répertoire racine et recherche du flux demandé
  const dirBytes = readChain(firstDirSector);
  const dirDv = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
  const utf16Decoder = new TextDecoder("utf-16le");
  const wanted = targetStreamName.toLowerCase();

  for (let off = 0; off + 128 <= dirBytes.length; off += 128) {
    const objType = dirBytes[off + 66];
    if (objType !== 2) continue; // 2 = Stream
    const nameByteLen = dirDv.getUint16(off + 64, true);
    if (nameByteLen < 2 || nameByteLen > 64) continue;
    const rawName = stripNullBytes(
      utf16Decoder.decode(dirBytes.subarray(off, off + Math.max(0, nameByteLen - 2)))
    )
      .trim()
      .toLowerCase();
    if (rawName === wanted) {
      const startSec = dirDv.getUint32(off + 116, true);
      const streamSize = dirDv.getUint32(off + 120, true);
      if (streamSize > 0) {
        return readChain(startSec, streamSize);
      }
    }
  }

  return null;
}

function cleanLegacySlideLine(raw: string): string {
  let normalizedChars = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code === 11) {
      normalizedChars += "\n";
    } else if ((code >= 0 && code <= 8) || (code >= 14 && code <= 31) || code === 127) {
      normalizedChars += " ";
    } else {
      normalizedChars += raw[i];
    }
  }
  return normalizedChars
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isBoilerplatePptString(s: string): boolean {
  if (s.length < 2) return true;
  if (/^(arial|calibri|times new roman|cambria|verdana|tahoma|helvetica|wingdings|symbol|monotype|default design|slide layout|click to edit|cliquez pour modifier)$/i.test(s)) {
    return true;
  }
  if (/^[*•\-_–—.,;:/\\|]+$/.test(s)) return true;
  return false;
}

async function readLegacyPptFile(file: File): Promise<{ text: string; slideCount: number }> {
  const arrayBuffer = await file.arrayBuffer();
  // Certains fichiers .ppt sont en réalité des .pptx renommés (ZIP "PK")
  const head = new Uint8Array(arrayBuffer.slice(0, 4));
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const pptxText = await readPowerPointFile(file);
    return { text: pptxText, slideCount: (pptxText.match(/--- Diapositive/g) || []).length };
  }

  const stream = readOle2Stream(arrayBuffer, "PowerPoint Document") || new Uint8Array(arrayBuffer);
  const dv = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
  const utf16 = new TextDecoder("utf-16le");
  const win1252 = new TextDecoder("windows-1252");

  const slides: string[][] = [];
  let currentSlide: string[] = [];

  const flushSlide = () => {
    const cleaned = currentSlide.filter((l) => !isBoilerplatePptString(l));
    if (cleaned.length > 0) slides.push(cleaned);
    currentSlide = [];
  };

  // Parcours structuré des enregistrements MS-PPT (Slide 0x03EE, TextCharsAtom 0x0FA0, TextBytesAtom 0x0FA8)
  const walkRecords = (start: number, end: number, depth = 0) => {
    if (depth > 18) return;
    let pos = start;
    while (pos + 8 <= end) {
      const verInst = dv.getUint16(pos, true);
      const recType = dv.getUint16(pos + 2, true);
      const recLen = dv.getUint32(pos + 4, true);
      const ver = verInst & 0x000f;
      const payloadStart = pos + 8;
      const payloadEnd = payloadStart + recLen;

      if (recLen > end - payloadStart) break;

      if (recType === 0x03ee) {
        // Nouveau conteneur Slide
        flushSlide();
      }

      if (recType === 0x0fa0 && recLen >= 2 && recLen <= 200000) {
        const text = cleanLegacySlideLine(utf16.decode(stream.subarray(payloadStart, payloadEnd)));
        if (text && !isBoilerplatePptString(text)) currentSlide.push(text);
      } else if (recType === 0x0fa8 && recLen >= 1 && recLen <= 200000) {
        const text = cleanLegacySlideLine(win1252.decode(stream.subarray(payloadStart, payloadEnd)));
        if (text && !isBoilerplatePptString(text)) currentSlide.push(text);
      } else if (ver === 0x000f && recLen > 0) {
        walkRecords(payloadStart, payloadEnd, depth + 1);
      }

      pos = payloadEnd;
    }
  };

  walkRecords(0, stream.length);
  flushSlide();

  // Filet de secours par scan direct si le conteneur racine a un décalage non standard
  if (slides.length === 0) {
    const fallbackLines: string[] = [];
    for (let i = 0; i + 8 < stream.length; i++) {
      const verInst = dv.getUint16(i, true);
      const recType = dv.getUint16(i + 2, true);
      if (verInst !== 0x0000 || (recType !== 0x0fa0 && recType !== 0x0fa8)) continue;
      const recLen = dv.getUint32(i + 4, true);
      if (recLen < 4 || recLen > 120000 || i + 8 + recLen > stream.length) continue;
      const slice = stream.subarray(i + 8, i + 8 + recLen);
      const raw = recType === 0x0fa0 ? utf16.decode(slice) : win1252.decode(slice);
      const cleaned = cleanLegacySlideLine(raw);
      if (cleaned.length >= 3 && !isBoilerplatePptString(cleaned) && /[a-zA-ZÀ-ÿ]{3,}/.test(cleaned)) {
        fallbackLines.push(cleaned);
        i += 7 + recLen;
      }
    }
    if (fallbackLines.length > 0) {
      slides.push(Array.from(new Set(fallbackLines)));
    }
  }

  const formatted = slides
    .map((lines, idx) => `--- Diapositive ${idx + 1} ---\n${Array.from(new Set(lines)).join("\n")}`)
    .join("\n\n")
    .trim();

  return { text: formatted, slideCount: slides.length };
}

async function readLegacyDocFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const head = new Uint8Array(arrayBuffer.slice(0, 4));
  // Certains .doc sont des .docx ou .rtf renommés
  if (head[0] === 0x50 && head[1] === 0x4b) return readDocxFile(file);
  if (head[0] === 0x7b && head[1] === 0x5c) return stripRtfToText(await file.text());

  const stream = readOle2Stream(arrayBuffer, "WordDocument") || new Uint8Array(arrayBuffer);
  const win1252 = new TextDecoder("windows-1252");
  const utf16 = new TextDecoder("utf-16le");

  // Extraction des segments textuels lisibles (UTF-16LE puis Latin-1)
  const splitControlRuns = (decoded: string): string[] => {
    const segments: string[] = [];
    let current = "";
    for (let i = 0; i < decoded.length; i++) {
      const code = decoded.charCodeAt(i);
      if (code === 13) {
        current += "\n";
      } else if ((code >= 0 && code <= 8) || (code >= 11 && code <= 31) || (code >= 127 && code <= 159)) {
        if (current) {
          segments.push(current);
          current = "";
        }
      } else {
        current += decoded[i];
      }
    }
    if (current) segments.push(current);
    return segments;
  };

  const extractReadableRuns = (decoded: string): string[] => {
    const rawRuns = splitControlRuns(decoded)
      .map((s) => s.replace(/\s+/g, " ").trim())
      .filter((s) => s.length >= 18 && /[a-zA-ZÀ-ÿ]{4,}/.test(s) && !/^[A-Z0-9_\\/.:-]+$/.test(s));
    return rawRuns.filter((s) => {
      const letters = (s.match(/[a-zA-ZÀ-ÿ0-9\s.,;:!?()'’"«»\-°%/+]/g) || []).length;
      return letters / s.length >= 0.85;
    });
  };

  const runs16 = extractReadableRuns(utf16.decode(stream));
  const runs8 = extractReadableRuns(win1252.decode(stream));
  const best = runs16.join("\n").length >= runs8.join("\n").length ? runs16 : runs8;
  return Array.from(new Set(best)).join("\n\n").trim();
}

// ============================================================================
// 2. CONFIGURATION PDF.JS, DIAGNOSTIC DE QUALITÉ TEXTE & VISION OCR
// ============================================================================
interface PdfJsModuleLike {
  version?: string;
  GlobalWorkerOptions?: { workerSrc?: string };
  getDocument: (params: Record<string, unknown>) => { promise: Promise<PdfDocumentLike> };
}

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
}

const WORD_PUA_BULLET_REGEX =
  /[\uf0b7\uf0a7\uf071\uf0fc\uf06f\uf0d8\uf0a8\uf0fe\uf076\u274f\u2751\u2752❑➢►❖♦]/g;

function normalizeExtractedGlyphs(text: string): string {
  if (!text) return "";
  return text.replace(WORD_PUA_BULLET_REGEX, "•");
}

const INLINE_CHOICE_MARKER_START =
  /^(?:[•□☐■▪▫◦●∙·*–—-](?=\s*\S)|(?:\([A-Ja-j]\)|\[[A-Ja-j]\]|[A-Ja-j]\s*[.):/–-])\s*\S|[1-6]\s*[.):/–-]\s+\S)/;

function reconstructPdfPageLines(items: PdfTextItemLike[]): string[] {
  interface PositionedPiece {
    text: string;
    x: number;
    y: number;
    width: number;
    hasCoords: boolean;
    order: number;
  }

  const pieces: PositionedPiece[] = [];
  let hasDistinctCoords = false;
  let firstX: number | null = null;
  let firstY: number | null = null;

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    if (typeof item.str !== "string") continue;
    const norm = normalizeExtractedGlyphs(item.str);
    if (!norm.trim()) continue;
    const tf = Array.isArray(item.transform) && item.transform.length >= 6 ? item.transform : null;
    const x = tf ? Number(tf[4]) || 0 : 0;
    const y = tf ? Number(tf[5]) || 0 : 0;
    if (tf) {
      if (firstX === null) {
        firstX = x;
        firstY = y;
      } else if (Math.abs(x - firstX) > 1 || Math.abs(y - (firstY ?? 0)) > 1) {
        hasDistinctCoords = true;
      }
    }
    const estimatedWidth =
      typeof item.width === "number" && item.width > 0 ? item.width : norm.length * 4.8;
    pieces.push({
      text: norm,
      x,
      y,
      width: estimatedWidth,
      hasCoords: Boolean(tf),
      order: idx,
    });
  }

  if (pieces.length === 0) return [];

  if (!hasDistinctCoords) {
    return pieces
      .map((p) => p.text.trim())
      .filter(Boolean);
  }

  // Regroupement spatial 2D par lignes horizontales (tolérance verticale 4.5 pt), triées du haut vers le bas
  const rows: Array<{ y: number; items: PositionedPiece[] }> = [];
  for (const piece of pieces) {
    let targetRow: { y: number; items: PositionedPiece[] } | null = null;
    let bestDy = 4.6;
    for (const row of rows) {
      const dy = Math.abs(piece.y - row.y);
      if (dy <= 4.5 && dy < bestDy) {
        bestDy = dy;
        targetRow = row;
      }
    }
    if (targetRow) {
      targetRow.items.push(piece);
      targetRow.y =
        (targetRow.y * (targetRow.items.length - 1) + piece.y) / targetRow.items.length;
    } else {
      rows.push({ y: piece.y, items: [piece] });
    }
  }

  rows.sort((a, b) => b.y - a.y || a.items[0].order - b.items[0].order);

  const lines: string[] = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x || a.order - b.order);
    let currentLine = "";
    let prevRightEdge: number | null = null;

    for (const seg of row.items) {
      const cleanSeg = seg.text.replace(/\s+/g, " ");
      const trimmedSeg = cleanSeg.trim();
      if (!trimmedSeg) continue;

      if (prevRightEdge !== null) {
        const gapX = seg.x - prevRightEdge;
        // Saut de colonne PDF (ex: grille de propositions sur 2 colonnes côte à côte)
        if (gapX > 52 && INLINE_CHOICE_MARKER_START.test(trimmedSeg)) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = trimmedSeg;
          prevRightEdge = seg.x + seg.width;
          continue;
        }
        const needsSpace =
          gapX > 1.5 ||
          (!currentLine.endsWith(" ") && !cleanSeg.startsWith(" ") && gapX >= -0.5);
        currentLine += (needsSpace ? " " : "") + trimmedSeg;
      } else {
        currentLine = trimmedSeg;
      }
      prevRightEdge = Math.max(prevRightEdge ?? 0, seg.x + seg.width);
    }

    if (currentLine.trim()) lines.push(currentLine.trim());
  }

  return lines;
}

interface PdfPageLike {
  getTextContent: () => Promise<{ items: PdfTextItemLike[] }>;
  getViewport: (params: { scale: number }) => { width: number; height: number };
  render: (params: Record<string, unknown>) => { promise: Promise<void> };
}

interface PdfDocumentLike {
  numPages: number;
  getPage: (pageNum: number) => Promise<PdfPageLike>;
  destroy?: () => Promise<void>;
}

async function configurePdfJsWorker(pdfjsLib: PdfJsModuleLike): Promise<void> {
  if (typeof window === "undefined") return;
  if (pdfjsLib.GlobalWorkerOptions?.workerSrc) return;

  try {
    const workerUrl = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    if (workerUrl?.default) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl.default;
      return;
    }
  } catch {
    // Fallback CDN
  }

  if (pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${
      pdfjsLib.version || "5.4.149"
    }/build/pdf.worker.min.mjs`;
  }
}

function buildPdfDocumentInitParams(
  arrayBuffer: ArrayBuffer,
  pdfjsVersion?: string,
  safeMode = false
): Record<string, unknown> {
  const version = pdfjsVersion || "5.4.149";
  const cdnBase = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}`;
  return {
    data: new Uint8Array(arrayBuffer.slice(0)),
    wasmUrl: `${cdnBase}/wasm/`,
    iccUrl: `${cdnBase}/iccs/`,
    standardFontDataUrl: `${cdnBase}/standard_fonts/`,
    cMapUrl: `${cdnBase}/cmaps/`,
    cMapPacked: true,
    useSystemFonts: true,
    disableFontFace: safeMode,
    isEvalSupported: true,
    verbosity: 0,
  };
}

function isGarbledPdfPageText(text: string): boolean {
  const normalizedGlyphs = normalizeExtractedGlyphs(text);
  const trimmed = normalizedGlyphs.replace(/\s+/g, "");
  if (trimmed.length < 12) return true;
  let replacementCount = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (
      code === 0xfffd ||
      code === 0x25a1 ||
      code === 0x25af ||
      (code >= 0 && code <= 8) ||
      (code >= 14 && code <= 31)
    ) {
      replacementCount++;
    }
  }
  if (replacementCount / trimmed.length > 0.2) return true;
  const readableLetters = (trimmed.match(/[a-zA-ZÀ-ÿ0-9]/g) || []).length;
  return readableLetters / trimmed.length < 0.34;
}

function describePdfOpenError(err: unknown, fileName: string): string {
  const errObj = err as { name?: string; message?: string } | null;
  const name = String(errObj?.name || "");
  const msg = String(errObj?.message || "");
  if (name === "PasswordException" || /password/i.test(msg)) {
    return `« ${fileName} » est protégé par mot de passe. Déverrouillez-le avant de l'importer.`;
  }
  if (name === "InvalidPDFException" || /invalid pdf/i.test(msg)) {
    return `« ${fileName} » semble corrompu ou incomplet (en-tête PDF invalide).`;
  }
  return `Erreur de lecture sur « ${fileName} » : ${msg || "fichier illisible"}`;
}

function prepareGrayscaleScanDataUrl(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const { width, height } = canvas;
  if (width === 0 || height === 0) return null;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  let nonWhitePixels = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (r < 245 || g < 245 || b < 245) {
      nonWhitePixels++;
    }
    const lum = (r * 77 + g * 150 + b * 29) >> 8;
    const boosted = lum > 232 ? 255 : lum < 45 ? 0 : lum;
    data[i] = boosted;
    data[i + 1] = boosted;
    data[i + 2] = boosted;
  }

  // Échantillonnage compatible : si moins de ~140 pixels d'encre sur toute la page, elle est blanche
  if (nonWhitePixels <= 35) return null;

  if (typeof ctx.putImageData === "function") {
    try {
      ctx.putImageData(imgData, 0, 0);
    } catch {
      // ignore mock context without putImageData
    }
  }
  return canvas.toDataURL("image/jpeg", 0.68);
}

function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

function extractEmbeddedJpegBlobsFromPdfBytes(pdfBytes: Uint8Array, maxImages = 30): Blob[] {
  const blobs: Blob[] = [];
  const len = pdfBytes.length;
  let i = 0;

  while (i < len - 4 && blobs.length < maxImages) {
    if (
      pdfBytes[i] === 0xff &&
      pdfBytes[i + 1] === 0xd8 &&
      pdfBytes[i + 2] === 0xff &&
      [0xe0, 0xe1, 0xdb, 0xc0, 0xc2, 0xee, 0xfe].includes(pdfBytes[i + 3])
    ) {
      const start = i;
      let end = -1;
      for (let j = start + 1024; j < len - 1; j++) {
        if (pdfBytes[j] === 0xff && pdfBytes[j + 1] === 0xd9) {
          end = j + 2;
          let foundEndstream = false;
          const lookAheadLimit = Math.min(len - 9, end + 36);
          for (let k = end; k <= lookAheadLimit; k++) {
            if (
              pdfBytes[k] === 0x65 &&
              pdfBytes[k + 1] === 0x6e &&
              pdfBytes[k + 2] === 0x64 &&
              pdfBytes[k + 3] === 0x73 &&
              pdfBytes[k + 4] === 0x74
            ) {
              foundEndstream = true;
              break;
            }
          }
          if (foundEndstream) break;
        }
      }

      if (end !== -1 && end - start >= 4096) {
        blobs.push(new Blob([pdfBytes.subarray(start, end)], { type: "image/jpeg" }));
        i = end;
        continue;
      }
    }
    i++;
  }

  return blobs;
}

async function blobToDataUrl(blob: Blob): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, 1350 / Math.max(1, bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close?.();
      return null;
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const out = canvas.toDataURL("image/jpeg", 0.78);
    releaseCanvas(canvas);
    return out;
  } catch {
    return null;
  }
}

async function callVisionBatchAI(
  batch: Array<{ pageNumber: number; dataUrl: string }>,
  mode: "courses" | "annales"
): Promise<{ text: string | null; error?: string; status?: number }> {
  const payload = {
    action: "vision_ocr_extract",
    mode,
    images: batch.map((p) => ({
      pageNumber: p.pageNumber,
      mimeType: "image/jpeg",
      data: p.dataUrl.includes(",") ? p.dataUrl.split(",")[1] : p.dataUrl,
    })),
  };

  let accessToken = await getEdgeAccessToken();
  if (!accessToken) {
    return { text: null, error: "Connectez-vous pour activer la reconnaissance optique.", status: 401 };
  }

  const sendOnce = async (token: string): Promise<{ text: string | null; error?: string; status?: number }> => {
    const controller = new AbortController();
    // Strictement supérieur au timeout serveur Vision (22s) pour ne jamais couper une requête déjà facturée
    const timer = setTimeout(() => controller.abort(), 38000);
    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/dawjang-exam-ai`, {
        method: "POST",
        credentials: "omit",
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (resp.ok) {
        const data = (await resp.json()) as { extractedText?: string; text?: string } | null;
        const extracted = normalizeExtractedGlyphs(String(data?.extractedText || data?.text || "")).trim();
        return extracted.length >= 10 ? { text: extracted } : { text: null, error: "Page sans texte détectable" };
      }

      const errText = await resp.text().catch(() => "");
      return { text: null, error: `HTTP ${resp.status}: ${errText.slice(0, 140)}`, status: resp.status };
    } catch (err: unknown) {
      clearTimeout(timer);
      const errMsg = err instanceof Error ? err.message : String(err || "");
      return { text: null, error: errMsg || "Erreur réseau lors de la reconnaissance optique" };
    }
  };

  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    let result = await sendOnce(accessToken);
    if (result.status === 401) {
      try {
        const refreshed = await supabase.auth.refreshSession();
        const fresh = refreshed.data?.session?.access_token;
        if (!refreshed.error && fresh && fresh !== accessToken) {
          accessToken = fresh;
          result = await sendOnce(accessToken);
        }
      } catch {
        // garde le 401
      }
    }
    // Zéro relance aveugle payante : en cas d'échec, le lot bascule immédiatement sur l'OCR local gratuit
    return result;
  }

  try {
    const { data, error } = await supabase.functions.invoke("dawjang-exam-ai", {
      body: payload,
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const typedData = data as { extractedText?: string; text?: string; error?: string } | null;
    if (!error && typedData && !typedData.error) {
      const extracted = String(typedData.extractedText || typedData.text || "").trim();
      if (extracted.length >= 10) return { text: extracted };
    }
    const errObj = error as { context?: { status?: number }; status?: number; message?: string } | null;
    const status = Number(errObj?.context?.status || errObj?.status || 0) || undefined;
    return {
      text: null,
      error: errObj?.message || typedData?.error || "Reconnaissance optique indisponible",
      status,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err || "");
    return { text: null, error: errMsg || "Erreur réseau lors de la reconnaissance optique" };
  }
}

async function runLocalBrowserOcrOnPages(
  pages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>,
  numPages: number,
  fileName: string,
  onProgress?: (p: ReadingProgress) => void
): Promise<{ outputs: Array<{ pageIndex: number; text: string }>; error?: string }> {
  const outputs: Array<{ pageIndex: number; text: string }> = [];
  if (typeof window === "undefined" || pages.length === 0) return { outputs };

  let worker: import("tesseract.js").Worker | null = null;
  let error: string | undefined;
  try {
    const { createTesseractWorker } = await import("@/lib/ocrEngine");
    worker = await createTesseractWorker();

    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      onProgress?.({
        stage: `OCR local : page ${p.pageNumber}/${numPages}…`,
        pct: 85 + Math.round(((i + 1) / pages.length) * 14),
        page: p.pageNumber,
        total: numPages,
      });

      try {
        const res = await worker.recognize(p.dataUrl);
        const recognizedText = String(res.data.text || "").trim();
        if (recognizedText.length >= 10) {
          outputs.push({
            pageIndex: p.pageIndex,
            text: `--- PAGE ${p.pageNumber} ---\n${recognizedText}`,
          });
        }
      } catch (err) {
        error = err instanceof Error ? err.message : String(err);
      }
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
    console.warn("[useFileReader] OCR local Tesseract indisponible sur", fileName, err);
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // ignore
      }
    }
  }

  return { outputs, error };
}

// ============================================================================
// 3. LECTEURS OFFICE MODERNES (DOCX, PPTX, ODT, RTF)
// ============================================================================
async function readDocxFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docXml = await zip.file("word/document.xml")?.async("text");
  if (!docXml) throw new Error("Document Word (.docx) corrompu ou illisible.");
  const parser = new DOMParser();
  const xml = parser.parseFromString(docXml, "text/xml");
  const lines: string[] = [];

  const extractParagraphText = (pNode: Element): string => {
    const texts = pNode.getElementsByTagName("w:t");
    let line = "";
    for (let j = 0; j < texts.length; j++) line += texts[j].textContent || "";
    return normalizeExtractedGlyphs(line).trim();
  };

  const bodyEl = xml.getElementsByTagName("w:body")[0];
  if (bodyEl && bodyEl.children && bodyEl.children.length > 0) {
    for (let c = 0; c < bodyEl.children.length; c++) {
      const child = bodyEl.children[c];
      const tag = (child.tagName || "").toLowerCase();
      if (tag.endsWith("p")) {
        const line = extractParagraphText(child);
        if (line) lines.push(line);
      } else if (tag.endsWith("tbl")) {
        const rows = child.getElementsByTagName("w:tr");
        for (let r = 0; r < rows.length; r++) {
          const cells = rows[r].getElementsByTagName("w:tc");
          const cellTexts: string[] = [];
          for (let k = 0; k < cells.length; k++) {
            const cellParas = cells[k].getElementsByTagName("w:p");
            const parts: string[] = [];
            for (let p = 0; p < cellParas.length; p++) {
              const pt = extractParagraphText(cellParas[p]);
              if (pt) parts.push(pt);
            }
            if (parts.length > 0) cellTexts.push(parts.join(" "));
          }
          if (cellTexts.length > 0) {
            lines.push(cellTexts.join("   "));
          }
        }
      }
    }
    if (lines.length > 0) return lines.join("\n\n");
  }

  const paragraphs = xml.getElementsByTagName("w:p");
  for (let i = 0; i < paragraphs.length; i++) {
    const line = extractParagraphText(paragraphs[i]);
    if (line) lines.push(line);
  }
  return lines.join("\n\n");
}

async function readPowerPointFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);
  let fullText = "";
  const slideFiles: string[] = [];
  zip.forEach((path) => {
    if (/ppt\/slides\/slide\d+\.xml$/i.test(path)) slideFiles.push(path);
  });
  slideFiles.sort((a, b) => {
    const numA = parseInt(a.match(/slide(\d+)\.xml$/i)?.[1] || "0", 10);
    const numB = parseInt(b.match(/slide(\d+)\.xml$/i)?.[1] || "0", 10);
    return numA - numB;
  });
  for (const path of slideFiles) {
    const content = await zip.file(path)?.async("text");
    if (content) {
      const parser = new DOMParser();
      const xml = parser.parseFromString(content, "text/xml");
      const texts = xml.getElementsByTagName("a:t");
      const slideLines: string[] = [];
      for (let i = 0; i < texts.length; i++) {
        const t = texts[i].textContent?.trim();
        if (t) slideLines.push(t);
      }
      if (slideLines.length > 0) {
        const slideNum = path.match(/slide(\d+)\.xml$/i)?.[1];
        fullText += `\n\n--- Diapositive ${slideNum} ---\n${slideLines.join("\n")}`;
      }
    }
  }
  return fullText.trim();
}

async function readOdtFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);
  const contentXml = await zip.file("content.xml")?.async("text");
  if (!contentXml) throw new Error("Document OpenDocument (.odt) corrompu ou illisible.");
  const parser = new DOMParser();
  const xml = parser.parseFromString(contentXml, "text/xml");
  const blocks = xml.querySelectorAll("text\\:h, text\\:p, h, p");
  const lines: string[] = [];
  blocks.forEach((node) => {
    const t = (node.textContent || "").replace(/\s+/g, " ").trim();
    if (t) lines.push(t);
  });
  return lines.join("\n\n");
}

function stripRtfToText(rawRtf: string): string {
  return rawRtf
    .replace(/\{\\\*\\[^}]+\}/g, " ")
    .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|object)[\s\S]*?\}/gi, " ")
    .replace(/\\par\b/g, "\n")
    .replace(/\\tab\b/g, "\t")
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => {
      try {
        return String.fromCharCode(parseInt(hex, 16));
      } catch {
        return " ";
      }
    })
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, "")
    .replace(/[{}]/g, "")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ============================================================================
// 4. HOOK PRINCIPAL `useFileReader`
// ============================================================================
export function useFileReader() {
  const [isReading, setIsReading] = useState(false);
  const [readingProgress, setReadingProgress] = useState<ReadingProgress | null>(null);
  const activeReadsRef = useRef(0);

  const notifyProgress = (
    p: ReadingProgress | null,
    externalCb?: (progress: ReadingProgress) => void
  ) => {
    setReadingProgress(p);
    if (p && externalCb) {
      try {
        externalCb(p);
      } catch {
        // ignore
      }
    }
  };

  const readPdfHybrid = useCallback(
    async (file: File, options: ReadFileOptions): Promise<ReadFileResult> => {
      const mode = options.mode || "courses";
      notifyProgress({ stage: "Ouverture du PDF…", pct: 6 }, options.onProgress);

      const pdfjsLib = (await import("pdfjs-dist")) as unknown as PdfJsModuleLike;
      await configurePdfJsWorker(pdfjsLib);

      const arrayBuffer = await file.arrayBuffer();
      const rawPdfBytes = new Uint8Array(arrayBuffer.slice(0));

      let pdf: PdfDocumentLike | null = null;
      try {
        try {
          pdf = await pdfjsLib.getDocument(
            buildPdfDocumentInitParams(arrayBuffer, pdfjsLib.version, false)
          ).promise;
        } catch (firstErr: unknown) {
          const errName = (firstErr as { name?: string } | null)?.name;
          if (errName === "PasswordException" || errName === "InvalidPDFException") {
            throw firstErr;
          }
          // Seconde tentative en mode polices simplifiées si une police embarquée plante
          pdf = await pdfjsLib.getDocument(
            buildPdfDocumentInitParams(arrayBuffer, pdfjsLib.version, true)
          ).promise;
        }

        const numPages: number = pdf.numPages;
        const activePdf = pdf;
        const nativeOutputs: Array<string | null> = new Array(numPages).fill(null);
        const emptyPageIndices: number[] = [];
        let totalNativeCharacters = 0;

        // Parallélisation vectorielle large (jusqu'à 16 pages simultanées) : ~3,5x plus rapide sur les polycopiés
        const CHUNK_SIZE = Math.max(4, Math.min(16, Math.ceil(numPages / 3)));
        for (let startPage = 1; startPage <= numPages; startPage += CHUNK_SIZE) {
          const endPage = Math.min(numPages, startPage + CHUNK_SIZE - 1);
          const pageNumbers = Array.from(
            { length: endPage - startPage + 1 },
            (_, k) => startPage + k
          );

          notifyProgress(
            {
              stage: `Lecture vectorielle p. ${startPage}–${endPage}/${numPages}`,
              pct: Math.min(48, Math.round((endPage / numPages) * 45)),
              page: endPage,
              total: numPages,
            },
            options.onProgress
          );

          await Promise.all(
            pageNumbers.map(async (pageNum) => {
              const page = await activePdf.getPage(pageNum);
              const textContent = await page.getTextContent();
              const rawPageText = normalizeExtractedGlyphs(
                textContent.items
                  .map((item) => (typeof item.str === "string" ? item.str : ""))
                  .join(" ")
              )
                .replace(/\s+/g, " ")
                .trim();

              if (rawPageText.length >= 12 && !isGarbledPdfPageText(rawPageText)) {
                const lines = reconstructPdfPageLines(textContent.items);
                if (lines.length > 0) {
                  nativeOutputs[pageNum - 1] = `--- PAGE ${pageNum} ---\n${lines.join("\n")}`;
                  totalNativeCharacters += rawPageText.length;
                } else {
                  emptyPageIndices.push(pageNum);
                }
              } else {
                emptyPageIndices.push(pageNum);
              }
            })
          );
        }

        const nonEmptyPages = numPages - emptyPageIndices.length;
        const avgCharsPerReadablePage = nonEmptyPages > 0 ? totalNativeCharacters / nonEmptyPages : 0;
        const isVectorDocument =
          totalNativeCharacters >= 120 &&
          (emptyPageIndices.length <= Math.floor(numPages * 0.5) ||
            (nonEmptyPages >= 3 &&
              emptyPageIndices.length <= Math.floor(numPages * 0.72) &&
              avgCharsPerReadablePage >= 180));

        if (isVectorDocument && (!options.forceFullExtraction || emptyPageIndices.length === 0)) {
          notifyProgress(
            { stage: `Extraction vectorielle (${numPages} pages)`, pct: 100, page: numPages, total: numPages },
            options.onProgress
          );
          return {
            success: true,
            content: nativeOutputs.filter(Boolean).join("\n\n").trim(),
            usedVision: false,
            pageCount: numPages,
            extractionMethod: "vector",
          };
        }

        // PDF scanné ou polices non-Unicode : rendu optique + reconnaissance haute fidélité + secours local
        let anyVisionBatchSucceeded = false;
        let usedLocalOcr = false;
        let extractionError: string | undefined;

        if (emptyPageIndices.length > 0) {
          const pagesToScan = emptyPageIndices.sort((a, b) => a - b);
          const renderedPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }> = [];
          let embeddedJpegCache: Blob[] | null = null;

          const RENDER_CONCURRENCY = 4;
          for (let i = 0; i < pagesToScan.length; i += RENDER_CONCURRENCY) {
            const slice = pagesToScan.slice(i, i + RENDER_CONCURRENCY);
            notifyProgress(
              {
                stage: `Rendu optique p. ${slice[0]}–${slice[slice.length - 1]}/${numPages}`,
                pct: 48 + Math.round(((i + slice.length) / pagesToScan.length) * 16),
                page: slice[slice.length - 1],
                total: numPages,
              },
              options.onProgress
            );

            const chunkRendered = await Promise.all(
              slice.map(async (pageNum) => {
                try {
                  const page = await activePdf.getPage(pageNum);
                  const baseVp = page.getViewport({ scale: 1.0 });
                  const scale = Math.min(1.38, Math.max(1.02, 980 / Math.max(1, baseVp.width)));
                  const viewport = page.getViewport({ scale });

                  const canvas = document.createElement("canvas");
                  canvas.width = Math.round(viewport.width);
                  canvas.height = Math.round(viewport.height);
                  const ctx = canvas.getContext("2d", { willReadFrequently: true });
                  if (!ctx) return null;

                  ctx.fillStyle = "#FFFFFF";
                  ctx.fillRect(0, 0, canvas.width, canvas.height);
                  await page.render({ canvas, canvasContext: ctx, viewport, intent: "print" }).promise;

                  const dataUrl = prepareGrayscaleScanDataUrl(canvas);
                  releaseCanvas(canvas);
                  if (dataUrl) {
                    return { pageIndex: pageNum - 1, pageNumber: pageNum, dataUrl };
                  }
                } catch {
                  // Repli extracteur JPEG brut
                }

                if (embeddedJpegCache === null) {
                  embeddedJpegCache = extractEmbeddedJpegBlobsFromPdfBytes(rawPdfBytes, 30);
                }
                const candidateBlob = embeddedJpegCache[pageNum - 1] || embeddedJpegCache[0] || null;
                if (candidateBlob) {
                  const directDataUrl = await blobToDataUrl(candidateBlob);
                  if (directDataUrl) {
                    return { pageIndex: pageNum - 1, pageNumber: pageNum, dataUrl: directDataUrl };
                  }
                }
                return null;
              })
            );

            for (const item of chunkRendered) {
              if (item) renderedPages.push(item);
            }
          }

          // Plafond anti-hémorragie Vision : max 28 pages scannées en Vision IA par document ; au-delà, OCR local gratuit
          const MAX_VISION_PAGES = options.forceFullExtraction ? 36 : 28;
          const visionTargetPages = renderedPages.slice(0, MAX_VISION_PAGES);
          const localOverflowPages = renderedPages.slice(MAX_VISION_PAGES);

          // Lots de 4 pages sur les documents > 4 pages (divise par 2 le nombre de requêtes Vision)
          const PAGES_PER_VISION_CALL = visionTargetPages.length > 4 ? 4 : 2;
          const PARALLEL_VISION_CALLS = 3;
          const visionBatches: Array<Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>> = [];
          for (let b = 0; b < visionTargetPages.length; b += PAGES_PER_VISION_CALL) {
            visionBatches.push(visionTargetPages.slice(b, b + PAGES_PER_VISION_CALL));
          }

          const failedRenderPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }> = [
            ...localOverflowPages,
          ];
          const hasVisionSession = Boolean(await getEdgeAccessToken());

          if (!hasVisionSession) {
            failedRenderPages.push(...visionTargetPages);
          } else {
            let visionAccessBlocked = false;

            const assignVisionTextToPages = (
              batchPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>,
              rawVisionText: string
            ) => {
              const splitBlocks = rawVisionText
                .split(/(?=---\s*PAGE\s+\d+\s*---)/gi)
                .map((s) => s.trim())
                .filter(Boolean);

              if (batchPages.length > 1 && splitBlocks.length >= batchPages.length) {
                batchPages.forEach((target, idx) => {
                  const block = splitBlocks[idx];
                  if (block) {
                    nativeOutputs[target.pageIndex] = block.includes("--- PAGE")
                      ? block
                      : `--- PAGE ${target.pageNumber} ---\n${block}`;
                  }
                });
                return;
              }

              const firstTarget = batchPages[0];
              if (firstTarget) {
                nativeOutputs[firstTarget.pageIndex] = rawVisionText.includes("--- PAGE")
                  ? rawVisionText
                  : `--- PAGE ${firstTarget.pageNumber} ---\n${rawVisionText}`;
              }
            };

            const processVisionBatch = async (
              batchPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>
            ) => {
              const res = await callVisionBatchAI(batchPages, mode);
              if (res.text && res.text.trim().length >= 12) {
                anyVisionBatchSucceeded = true;
                assignVisionTextToPages(batchPages, res.text.trim());
                return;
              }

              if (res.status === 401 || res.status === 403 || res.status === 429) {
                visionAccessBlocked = true;
                extractionError = res.error;
              }
              // Zéro cascade de micro-appels Vision unitaires : bascule directe sur l'OCR local gratuit Tesseract
              failedRenderPages.push(...batchPages);
            };

            let bIdx = 0;
            while (bIdx < visionBatches.length) {
              if (visionAccessBlocked) {
                for (let rem = bIdx; rem < visionBatches.length; rem++) {
                  failedRenderPages.push(...visionBatches[rem]);
                }
                break;
              }

              // Premier lot testé seul pour valider l'accès optique sans tempête 401/403, puis parallélisme x3
              const waveSize = bIdx === 0 ? 1 : PARALLEL_VISION_CALLS;
              const wave = visionBatches.slice(bIdx, bIdx + waveSize);
              const firstPage = wave[0]?.[0]?.pageNumber || 1;
              const lastBatch = wave[wave.length - 1] || [];
              const lastPage = lastBatch[lastBatch.length - 1]?.pageNumber || firstPage;

              notifyProgress(
                {
                  stage: `Reconnaissance optique p. ${firstPage}–${lastPage}/${numPages}`,
                  pct: 64 + Math.round(((bIdx + wave.length) / Math.max(1, visionBatches.length)) * 22),
                  page: lastPage,
                  total: numPages,
                },
                options.onProgress
              );

              await Promise.all(wave.map(processVisionBatch));
              bIdx += wave.length;
            }
          }

          if (failedRenderPages.length > 0) {
            const localOcrResults = await runLocalBrowserOcrOnPages(
              failedRenderPages.sort((a, b) => a.pageNumber - b.pageNumber),
              numPages,
              file.name,
              (p) => notifyProgress(p, options.onProgress)
            );
            extractionError = localOcrResults.error || extractionError;
            for (const item of localOcrResults.outputs) {
              usedLocalOcr = true;
              nativeOutputs[item.pageIndex] = item.text;
            }
          } else if (renderedPages.length === 0) {
            extractionError = "Aucune page visuelle exploitable détectée dans ce PDF.";
          }
        }

        const fullContent = nativeOutputs.filter(Boolean).join("\n\n").trim();
        if (fullContent.length >= 20) {
          notifyProgress({ stage: "Extraction terminée", pct: 100, page: numPages, total: numPages }, options.onProgress);
          return {
            success: true,
            content: fullContent,
            usedVision: anyVisionBatchSucceeded,
            usedLocalOcr,
            pageCount: numPages,
            extractionMethod: anyVisionBatchSucceeded ? "vision" : usedLocalOcr ? "ocr" : "vector",
          };
        }

        return {
          success: false,
          content: "",
          usedVision: false,
          pageCount: numPages,
          error: extractionError || "Impossible d'extraire ce PDF scanné : aucun texte lisible n'a pu être détecté.",
        };
      } catch (err: unknown) {
        return {
          success: false,
          content: "",
          error: describePdfOpenError(err, file.name),
        };
      } finally {
        if (pdf && typeof pdf.destroy === "function") {
          try {
            await pdf.destroy();
          } catch {
            // ignore cleanup error
          }
        }
      }
    },
    []
  );

  const readFile = useCallback(
    async (
      file: File,
      optionsOrProgress: ((progress: ReadingProgress) => void) | ReadFileOptions = {}
    ): Promise<ReadFileResult> => {
      const options: ReadFileOptions =
        typeof optionsOrProgress === "function"
          ? { onProgress: optionsOrProgress }
          : optionsOrProgress;

      const ext = (file.name.split(".").pop() || "").toLowerCase();
      const mode = options.mode || "courses";
      const cacheEnabled = canUseExtractionCache(file);
      const cacheKey = cacheEnabled
        ? buildFileExtractionCacheKey(file, mode, Boolean(options.forceFullExtraction))
        : "";

      activeReadsRef.current += 1;
      setIsReading(true);

      const finishAndCache = async (result: ReadFileResult): Promise<ReadFileResult> => {
        if (cacheEnabled && cacheKey && result.success && result.content.length >= 20) {
          await saveCachedExtraction(cacheKey, result);
        }
        return result;
      };

      try {
        if (cacheEnabled && cacheKey) {
          const cached = await getCachedExtraction(cacheKey);
          if (cached) {
            notifyProgress({ stage: "Document déjà indexé", pct: 100 }, options.onProgress);
            return cached;
          }
        }

        if (ext === "ppt") {
          notifyProgress({ stage: "Extraction binaire PowerPoint (.ppt)…", pct: 45 }, options.onProgress);
          const { text, slideCount } = await readLegacyPptFile(file);
          if (text.length >= 25) {
            notifyProgress({ stage: `${slideCount || 1} diapo(s) extraites`, pct: 100 }, options.onProgress);
            return await finishAndCache({
              success: true,
              content: text,
              pageCount: slideCount || 1,
              extractionMethod: "legacy_binary",
            });
          }
          return {
            success: false,
            content: "",
            error: "Ce fichier .ppt ne contient que des images sans texte natif : exportez-le en .pdf ou .pptx.",
          };
        }

        if (ext === "doc") {
          notifyProgress({ stage: "Extraction binaire Word (.doc)…", pct: 45 }, options.onProgress);
          const text = await readLegacyDocFile(file);
          if (text.length >= 25) {
            notifyProgress({ stage: "Extraction Word terminée", pct: 100 }, options.onProgress);
            return await finishAndCache({ success: true, content: text, extractionMethod: "legacy_binary" });
          }
          return {
            success: false,
            content: "",
            error: "Document .doc ancien illisible ou protégé : enregistrez-le en .docx ou .pdf.",
          };
        }

        if (ext === "pdf" || file.type === "application/pdf") {
          return await finishAndCache(await readPdfHybrid(file, { ...options, mode }));
        }

        if (["png", "jpg", "jpeg", "webp"].includes(ext) || file.type.startsWith("image/")) {
          notifyProgress({ stage: "Reconnaissance optique de l'image…", pct: 40 }, options.onProgress);
          const bitmap = await createImageBitmap(file);
          const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            bitmap.close?.();
            const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
            releaseCanvas(canvas);
            const visionRes = await callVisionBatchAI([{ pageNumber: 1, dataUrl }], mode);
            if (visionRes.text) {
              return await finishAndCache({
                success: true,
                content: visionRes.text,
                usedVision: true,
                pageCount: 1,
                extractionMethod: "vision",
              });
            }
            const localOcr = await runLocalBrowserOcrOnPages(
              [{ pageIndex: 0, pageNumber: 1, dataUrl }],
              1,
              file.name,
              (p) => notifyProgress(p, options.onProgress)
            );
            if (localOcr.outputs[0]?.text) {
              return await finishAndCache({
                success: true,
                content: localOcr.outputs[0].text,
                usedVision: false,
                usedLocalOcr: true,
                pageCount: 1,
                extractionMethod: "ocr",
              });
            }
            if (localOcr.error) return { success: false, content: "", error: localOcr.error, pageCount: 1 };
          }
          return { success: false, content: "", pageCount: 1, error: "Aucun texte détecté sur cette image." };
        }

        if (ext === "docx") {
          notifyProgress({ stage: "Lecture Word (.docx)…", pct: 55 }, options.onProgress);
          const value = (await readDocxFile(file)).trim();
          return value.length >= 20
            ? await finishAndCache({ success: true, content: value, extractionMethod: "office" })
            : { success: false, content: "", error: "Document Word vide ou trop court." };
        }

        if (ext === "pptx") {
          notifyProgress({ stage: "Lecture PowerPoint (.pptx)…", pct: 55 }, options.onProgress);
          const value = (await readPowerPointFile(file)).trim();
          const slideCount = (value.match(/--- Diapositive/g) || []).length;
          return value.length >= 20
            ? await finishAndCache({ success: true, content: value, pageCount: slideCount || 1, extractionMethod: "office" })
            : { success: false, content: "", error: "Présentation PowerPoint vide ou uniquement composée d'images." };
        }

        if (ext === "odt") {
          notifyProgress({ stage: "Lecture OpenDocument (.odt)…", pct: 55 }, options.onProgress);
          const value = (await readOdtFile(file)).trim();
          return value.length >= 20
            ? await finishAndCache({ success: true, content: value, extractionMethod: "office" })
            : { success: false, content: "", error: "Document ODT vide ou trop court." };
        }

        if (ext === "rtf") {
          notifyProgress({ stage: "Lecture RTF…", pct: 55 }, options.onProgress);
          const cleaned = stripRtfToText(await file.text());
          return cleaned.length >= 20
            ? await finishAndCache({ success: true, content: cleaned, extractionMethod: "text" })
            : { success: false, content: "", error: "Document RTF vide ou trop court." };
        }

        notifyProgress({ stage: "Lecture texte…", pct: 55 }, options.onProgress);
        const text = (await file.text()).trim();
        return text.length >= 20
          ? await finishAndCache({ success: true, content: text, extractionMethod: "text" })
          : { success: false, content: "", error: "Fichier vide ou trop court." };
      } catch (err: unknown) {
        console.error("[useFileReader] Erreur sur", file.name, err);
        const errMsg = err instanceof Error ? err.message : String(err || "");
        return { success: false, content: "", error: errMsg || "Erreur lors de la lecture du fichier." };
      } finally {
        activeReadsRef.current = Math.max(0, activeReadsRef.current - 1);
        if (activeReadsRef.current === 0) {
          setIsReading(false);
          notifyProgress(null, options.onProgress);
        }
      }
    },
    [readPdfHybrid]
  );

  return { readFile, isReading, readingProgress };
}
```

## Fichier : `src/lib/ocrEngine.ts`
- **Rôle** : Moteur OCR local Tesseract.js + helpers Vision
- **Volume exact** : 227 lignes (8.1 Ko)

```ts
import * as pdfjs from "pdfjs-dist";
import { supabase } from "@/integrations/supabase/client";

export interface OcrProgress {
  page: number;
  total: number;
  stage: string;
  pct: number;
}

export interface OcrOptions {
  systemPrompt?: string;
  stripHandwrittenCorrections?: boolean;
  scale?: number;
  localOnly?: boolean;
}

export const VISION_EXTRACTION_SYSTEM_PROMPT = `
Transcris intégralement et fidèlement le texte visible de ce document médical.
Conserve les numéros, propositions, valeurs, unités et tableaux. Ignore les annotations manuscrites dans le texte principal et signale-les séparément. Ne résume pas et ne commente pas.
`;

export function isLikelyScannedText(extractedText: string, pageCount = 1): boolean {
  const clean = String(extractedText || "").trim();
  if (clean.length < 50) return true;
  return clean.length / Math.max(1, pageCount) < 35;
}

export function cleanOcrText(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*([A-Ea-e])\s*[:.)-]\s*/g, "\n$1. ")
    .replace(/\n\s*(?:QCM|Question)?\s*(\d{1,3})\s*[:.-]\s*/gi, "\n\nQuestion $1 : ")
    .replace(/^[|¦!]\s*/gm, "")
    .replace(/[❑▪►●♦❖]/g, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function ocrWithVision(
  base64Data: string,
  mimeType: string,
  _systemPrompt?: string,
): Promise<string> {
  const { data, error } = await supabase.functions.invoke("dawjang-exam-ai", {
    body: {
      action: "vision_ocr_extract",
      mode: "courses",
      images: [{ pageNumber: 1, mimeType, data: base64Data }],
    },
  });
  if (error) throw error;
  const text = String(data?.extractedText || data?.text || "");
  if (!text.trim()) throw new Error("La transcription Vision n'a détecté aucun texte.");
  return text;
}

function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.includes(",") ? result.split(",")[1] : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function createTesseractWorker() {
  const { createWorker, OEM } = await import("tesseract.js");
  const assetRoot = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.origin).href;
  return new Promise<import("tesseract.js").Worker>((resolve, reject) => {
    createWorker("fra", OEM.LSTM_ONLY, {
      workerPath: `${assetRoot}worker.min.js`,
      corePath: `${assetRoot}core/`,
      langPath: `${assetRoot}lang/`,
      workerBlobURL: false,
      errorHandler: (error) => reject(new Error(`Initialisation de l'OCR local impossible : ${String(error)}`)),
    }).then(resolve, reject);
  });
}

export async function ocrImageFile(
  file: File | Blob,
  onProgress?: (progress: OcrProgress) => void,
  options?: OcrOptions,
): Promise<{ text: string; usedVision: boolean }> {
  onProgress?.({ page: 1, total: 1, stage: "Initialisation du moteur OCR...", pct: 10 });
  try {
    const base64 = await fileToBase64(file);
    const text = await ocrWithVision(base64, file.type || "image/jpeg", options?.systemPrompt);
    onProgress?.({ page: 1, total: 1, stage: "Transcription terminée", pct: 100 });
    return { text: cleanOcrText(text), usedVision: true };
  } catch (error) {
    console.warn("[OCR] Vision indisponible, utilisation de Tesseract local", error);
  }

  const worker = await createTesseractWorker();
  try {
    onProgress?.({ page: 1, total: 1, stage: "Reconnaissance locale en cours...", pct: 60 });
    const result = await worker.recognize(file as Blob);
    onProgress?.({ page: 1, total: 1, stage: "Transcription terminée", pct: 100 });
    return { text: cleanOcrText(result.data.text || ""), usedVision: false };
  } finally {
    await worker.terminate();
  }
}

export async function ocrCanvas(
  canvas: HTMLCanvasElement,
  options?: OcrOptions,
): Promise<{ text: string; usedVision: boolean }> {
  const base64 = canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
  try {
    const text = await ocrWithVision(base64, "image/jpeg", options?.systemPrompt);
    return { text: cleanOcrText(text), usedVision: true };
  } catch (error) {
    console.warn("[OCR] Vision indisponible, utilisation de Tesseract local", error);
  }
  const worker = await createTesseractWorker();
  try {
    const result = await worker.recognize(canvas);
    return { text: cleanOcrText(result.data.text || ""), usedVision: false };
  } finally {
    await worker.terminate();
  }
}

export async function ocrPdfDocument(
  file: File | ArrayBuffer,
  onProgress?: (progress: OcrProgress) => void,
  options?: OcrOptions,
): Promise<{ text: string; usedVision: boolean }> {
  const data = file instanceof File ? await file.arrayBuffer() : file;
  const typedArray = new Uint8Array(data.slice(0));

  if (typeof window !== "undefined" && !pdfjs.GlobalWorkerOptions?.workerSrc) {
    const workerMod = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    if (workerMod?.default) pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
  }

  const version = (pdfjs as any).version || "5.4.149";
  const cdnBase = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}`;
  const pdf = await pdfjs.getDocument({
    data: typedArray,
    wasmUrl: `${cdnBase}/wasm/`,
    iccUrl: `${cdnBase}/iccs/`,
    standardFontDataUrl: `${cdnBase}/standard_fonts/`,
    cMapUrl: `${cdnBase}/cmaps/`,
    cMapPacked: true,
    useSystemFonts: true,
    isEvalSupported: true,
    verbosity: 0,
  } as any).promise;

  const totalPages = pdf.numPages;
  if (!totalPages) {
    if (typeof (pdf as any).destroy === "function") {
      await (pdf as any).destroy().catch(() => {});
    }
    throw new Error("Le document PDF ne contient aucune page.");
  }
  let worker: Awaited<ReturnType<typeof createTesseractWorker>> | null = null;
  let usedVision = false;
  const pages: string[] = [];
  const scale = options?.scale || (options?.localOnly ? 1.45 : 1.6);

  try {
    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
      onProgress?.({
        page: pageNumber,
        total: totalPages,
        stage: `Reconnaissance de la page ${pageNumber}/${totalPages}...`,
        pct: Math.round(((pageNumber - 0.5) / totalPages) * 100),
      });
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Impossible de créer le contexte Canvas 2D pour l'OCR.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // L'OCR doit continuer même lorsque l'onglet est masqué.
      await page.render({ canvas, canvasContext: ctx, viewport, intent: "print" }).promise;

      let pageText = "";
      if (!options?.localOnly) {
        const base64 = canvas.toDataURL("image/jpeg", 0.72).split(",")[1];
        try {
          pageText = await ocrWithVision(base64, "image/jpeg", options?.systemPrompt);
          usedVision = true;
        } catch (error) {
          console.warn(`[OCR] Vision indisponible pour la page ${pageNumber}`, error);
        }
      }
      if (!pageText.trim()) {
        if (!worker) worker = await createTesseractWorker();
        pageText = (await worker.recognize(canvas)).data.text || "";
      }
      canvas.width = 0;
      canvas.height = 0;
      const cleaned = cleanOcrText(pageText);
      if (cleaned) pages.push(`--- Page ${pageNumber} (OCR) ---\n${cleaned}`);
    }
  } finally {
    if (worker) await worker.terminate();
    if (typeof (pdf as any).destroy === "function") {
      try {
        await (pdf as any).destroy();
      } catch {
        // ignore cleanup error
      }
    }
  }

  const text = pages.join("\n\n").trim();
  if (!text) throw new Error("L'OCR n'a détecté aucun texte lisible dans ce document scanné.");
  onProgress?.({ page: totalPages, total: totalPages, stage: "Reconnaissance OCR terminée", pct: 100 });
  return { text, usedVision };
}
```
