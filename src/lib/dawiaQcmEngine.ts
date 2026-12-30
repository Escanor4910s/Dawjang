// src/lib/dawiaQcmEngine.ts
/**
 * PASSERELLE CLIENT MOTEUR QCM v2 UNIVERSEL (DAWIA)
 * - Zéro nom de modèle interne exposé dans l'UI.
 * - Zéro hardcoding disciplinaire : s'adapte à toute matière universitaire.
 * - Facturation exacte : questionCount explicite (suppression de la regex buggée sur userPrompt).
 * - Expose les 4 endpoints canoniques v2 :
 *     1. segmentCourseV2
 *     2. compileSegmentAtomsV2
 *     3. generateQcmV2
 *     4. getCourseManifestV2
 */

import { supabase } from "@/integrations/supabase/client";
import type {
  CognitiveAngle,
  CourseChapterBlock,
  CourseDocumentUnit,
  DomainProfileV2,
  KnowledgeAtom,
  OptionLetter,
  QcmModeV2,
  QuestionArchetype,
} from "@/types/quiz";

export type DawiaEngine = "dawia1" | "dawia2";

export interface DawiaEngineMeta {
  id: DawiaEngine;
  name: string;
  shortTag: string;
  subtitle: string;
  description: string;
  badge: string;
  badgeColor: string;
  accentColor: string;
}

export const DAWIA_ENGINES: Record<DawiaEngine, DawiaEngineMeta> = {
  dawia1: {
    id: "dawia1",
    name: "DAWIA 1",
    shortTag: "Entraînement",
    subtitle: "Moteur Docimologique Ciblé par Partie",
    description:
      "Génération rapide, exigeante et isolée par partie thématique à partir des puces atomiques du cours.",
    badge: "Fluide & Rigoureux",
    badgeColor: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    accentColor: "border-emerald-500/40 text-emerald-600",
  },
  dawia2: {
    id: "dawia2",
    name: "DAWIA 2",
    shortTag: "Concours",
    subtitle: "Moteur Haute Docimologie & Synthèse Transversale",
    description:
      "Croisement multi-parties, distracteurs endogènes haute plausibilité et contrôle anti-facilité bloquant.",
    badge: "Haute Sélectivité",
    badgeColor: "bg-[#D96B43]/10 text-[#D96B43] dark:text-[#E8825C] border-[#D96B43]/25",
    accentColor: "border-[#D96B43]/50 text-[#D96B43]",
  },
};

export const DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE = `
=== DOCTRINE DOCIMOLOGIQUE UNIVERSITAIRE UNIVERSELLE ===
Tu es membre de jury d'examen universitaire sélectif (toutes disciplines). Règles inviolables :
1. PHRASES COMPLÈTES & SYMÉTRIQUES (standard NBME, règle cover-the-options) : chaque proposition A–E (hors grilles optiques fixes) est autonome, grammaticalement complète et homogène en longueur (±30 % max d'écart entre la bonne réponse et les distracteurs).
2. DISTRACTEURS 100 % ENDOGÈNES : pièges crédibles tirés d'autres notions réelles du même cours (seuil inversé, confusion conceptuelle, condition oubliée, causalité intervertie). Jamais d'absolus caricaturaux (« toujours », « jamais ») concentrés dans les seuls distracteurs.
3. EXACTITUDE VÉRIFIABLE : chaque justification A–E prouve précisément pourquoi l'item est vrai ou faux d'après le cours fourni, sans rien inventer hors-cours.
4. JSON STRICT : retourne uniquement un objet JSON valide { "questions": [...] }, sans markdown ni prose autour.
`;

export interface ProfessorStyleProfile {
  formatWeights?: Record<string, number>;
  inferredDifficulty?: string;
  avgStemWords?: number;
  avgOptionWords?: number;
  favoriteStemOpeners?: string[];
  trapSignatures?: string[];
  clinicalCaseStyle?: string;
  fewShotStructuralExamples?: string[];
  summaryLabel?: string;
}

export interface ServerCourseSegmentV2 {
  segmentId: string;
  index: number;
  title: string;
  thematicSummary: string;
  content: string;
  contentHash: string;
  wordCount: number;
  sourceRange: {
    kind: "slide" | "page" | "section";
    startUnit: number;
    endUnit: number;
  };
  recommendedInitialCount: 5 | 7 | 10;
  atoms?: KnowledgeAtom[];
}

export interface SegmentCourseV2Result {
  courseHash: string;
  cached: boolean;
  usedAiSegmentation?: boolean;
  domain: DomainProfileV2;
  units: CourseDocumentUnit[];
  segments: ServerCourseSegmentV2[];
  chapters: CourseChapterBlock[];
}

export interface CourseManifestV2Result {
  found: boolean;
  courseHash?: string;
  courseTitle?: string;
  domain?: DomainProfileV2;
  units?: CourseDocumentUnit[];
  segments?: ServerCourseSegmentV2[];
  chapters?: CourseChapterBlock[];
  ledgerCounts?: Record<string, number>;
}

export interface ServerQuestionV2 {
  id: string;
  archetype:
    | "election"
    | "censure"
    | "complement_multiple"
    | "groupage"
    | "jumelage"
    | "association"
    | "cas_applique";
  mode: QcmModeV2;
  segmentId?: string;
  atomIds: string[];
  cognitiveAngle: CognitiveAngle;
  stem: string;
  conceptTag: string;
  options: Array<{
    letter: OptionLetter;
    text: string;
    isCorrect: boolean;
    rationale: string;
  }>;
  correctLetters: OptionLetter[];
  groupageStatements?: Array<{ num: number; text: string; isTrue: boolean }> | null;
  jumelageData?: {
    statementOne: string;
    connector: "PARCE QUE" | "D’OÙ" | "ALORS QUE";
    statementTwo: string;
    stmt1True?: boolean;
    stmt2True?: boolean;
    causalLink?: boolean;
  } | null;
  matchingColumns?: {
    leftColumnTitle: string;
    rightColumnTitle: string;
    leftItems: Array<{ id: string; text: string }>;
    rightItems: Array<{ id: string; text: string }>;
  } | null;
  appliedCase?: {
    caseId: string;
    caseTitle: string;
    mode: "isole" | "progressif";
    stepIndex: number;
    totalSteps: number;
    stepLabel: string;
    initialVignette?: string;
    progressiveReveal?: string;
  } | null;
  globalExplanation: string;
  pedagogicalHint?: string | null;
  pivotClues?: string[];
  criticalErrorFlag?: boolean;
  sourceAnchor: {
    segmentId?: string;
    unitIndex?: number;
    unitLabel?: string;
    exactQuote: string;
  } | null;
  sourceRef?: {
    page: number;
    quote: string;
    label?: string;
  } | null;
  rigorScore: number;
  fingerprint: string;
}

export interface GenerateQcmV2Params {
  mode: QcmModeV2;
  questionCount: number;
  courseTitle: string;
  courseHash?: string;
  segmentId?: string;
  segmentIds?: string[];
  segmentIndex?: number;
  segmentContent?: string;
  courseContent?: string;
  selectedFormats?: QuestionArchetype[];
  professorStyle?: ProfessorStyleProfile | null;
  excludedSignatures?: string[];
  requestId?: string;
}

export interface GenerateQcmV2Result {
  version: "qcm-v2-universal";
  mode: QcmModeV2;
  courseHash: string;
  segmentId: string;
  domain: DomainProfileV2;
  modelUsed: string;
  avgRigorScore: number;
  questions: ServerQuestionV2[];
  remainingDay?: number;
  remainingMonth?: number;
}

const PROF_STYLE_CACHE_KEY = "dawjang_prof_style_cache_v3";
const MANIFEST_LOCAL_CACHE_KEY = "dawjang_qcm_v2_manifest_cache_v1";

function newRequestId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function hashTextFast(text: string, prefix: string): string {
  let h = 2166136261;
  const sample = (text || "").trim().slice(0, 60000);
  for (let i = 0; i < sample.length; i++) {
    h ^= sample.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${prefix}_${(h >>> 0).toString(36)}_${sample.length}`;
}

export function mapServerSegmentsToChapters(
  segments: ServerCourseSegmentV2[]
): CourseChapterBlock[] {
  return segments.map((s) => ({
    id: s.segmentId,
    index: s.index,
    title: s.title,
    content: s.content,
    wordCount: s.wordCount,
    factDensity: Math.max(8, Math.round(s.wordCount / 35)),
    // Plafond de renouvellement ouvert pour autoriser la boucle infinie +5 / +10
    // y compris tant que le front-end actuel lit `maxQuestions`.
    maxQuestions: 200,
    segmentId: s.segmentId,
    thematicSummary: s.thematicSummary,
    contentHash: s.contentHash,
    sourceRange: s.sourceRange,
    recommendedInitialCount: s.recommendedInitialCount,
    atoms: s.atoms,
  }));
}

function readLocalManifestCache(key: string): SegmentCourseV2Result | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(MANIFEST_LOCAL_CACHE_KEY);
    if (!raw) return null;
    const store = JSON.parse(raw) as Record<string, SegmentCourseV2Result>;
    return store[key] || null;
  } catch {
    return null;
  }
}

function writeLocalManifestCache(key: string, value: SegmentCourseV2Result): void {
  if (typeof localStorage === "undefined") return;
  try {
    const raw = localStorage.getItem(MANIFEST_LOCAL_CACHE_KEY);
    const store: Record<string, SegmentCourseV2Result> = raw ? JSON.parse(raw) : {};
    const keys = Object.keys(store);
    if (keys.length >= 12) {
      delete store[keys[0]];
    }
    // Ne pas saturer localStorage avec le texte brut complet de 12 cours : on stocke les métadonnées + segments
    store[key] = value;
    localStorage.setItem(MANIFEST_LOCAL_CACHE_KEY, JSON.stringify(store));
  } catch {
    // QuotaExceededError — ignorer silencieusement, la DB reste source de vérité
  }
}

function throwIfAuthOrQuotaError(error: unknown, fallbackQuotaMsg: string): void {
  const errObj = error as { message?: string; context?: { status?: number } } | null;
  const status = errObj?.context?.status;
  if (status === 401 || status === 403 || status === 429) {
    throw new Error(
      errObj?.message ||
        (status === 429 ? fallbackQuotaMsg : "Authentification ou abonnement requis.")
    );
  }
}

/**
 * 1. Découpe sémantiquement un cours en parties équilibrées et persiste ses unités
 *    (slides/pages/sections) en base. Retourne le cache en 0 crédit si déjà segmenté.
 */
export async function segmentCourseV2(params: {
  courseId?: string;
  courseTitle: string;
  courseContent: string;
  forceRecompute?: boolean;
}): Promise<SegmentCourseV2Result | null> {
  const cleaned = (params.courseContent || "").trim();
  if (cleaned.length < 60) return null;

  const localKey = hashTextFast(cleaned, "segcache");
  if (!params.forceRecompute) {
    const cached = readLocalManifestCache(localKey);
    if (cached && cached.segments.length > 0) {
      return cached;
    }
  }

  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: {
      action: "segment_course_v2",
      courseId: params.courseId,
      courseTitle: params.courseTitle,
      courseContent: cleaned.slice(0, 260_000),
      forceRecompute: Boolean(params.forceRecompute),
      requestId: newRequestId("seg"),
    },
  });

  if (error) {
    throwIfAuthOrQuotaError(error, "Quota quotidien atteint pour le découpage du cours.");
    console.warn("[dawiaQcmEngine] segment_course_v2 error:", error.message);
    return null;
  }

  if (!data?.ok || !Array.isArray(data.segments) || data.segments.length === 0) {
    return null;
  }

  const segments = data.segments as ServerCourseSegmentV2[];
  const result: SegmentCourseV2Result = {
    courseHash: String(data.courseHash || ""),
    cached: Boolean(data.cached),
    usedAiSegmentation: Boolean(data.usedAiSegmentation),
    domain: data.domain as DomainProfileV2,
    units: Array.isArray(data.units) ? (data.units as CourseDocumentUnit[]) : [],
    segments,
    chapters: mapServerSegmentsToChapters(segments),
  };

  writeLocalManifestCache(localKey, result);
  return result;
}

/**
 * 2. Lit le manifeste, les slides/pages et le nombre de QCM déjà générés par partie (0 crédit).
 */
export async function getCourseManifestV2(params: {
  courseHash?: string;
  courseId?: string;
}): Promise<CourseManifestV2Result> {
  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: {
      action: "get_course_manifest_v2",
      courseHash: params.courseHash,
      courseId: params.courseId,
    },
  });

  if (error || !data?.found) {
    return { found: false };
  }

  const segments = Array.isArray(data.segments)
    ? (data.segments as ServerCourseSegmentV2[])
    : [];
  return {
    found: true,
    courseHash: data.courseHash,
    courseTitle: data.courseTitle,
    domain: data.domain,
    units: Array.isArray(data.units) ? data.units : [],
    segments,
    chapters: mapServerSegmentsToChapters(segments),
    ledgerCounts: data.ledgerCounts || {},
  };
}

/**
 * 3. Précompile les puces atomiques RemNote d'une partie isolée (cache DB = 0 crédit si déjà fait).
 */
export async function compileSegmentAtomsV2(params: {
  segmentId: string;
  forceRecompute?: boolean;
}): Promise<{ atoms: KnowledgeAtom[]; cached: boolean } | null> {
  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: {
      action: "compile_segment_atoms_v2",
      segmentId: params.segmentId,
      forceRecompute: Boolean(params.forceRecompute),
    },
  });
  if (error || !data?.ok) return null;
  return {
    atoms: Array.isArray(data.atoms) ? (data.atoms as KnowledgeAtom[]) : [],
    cached: Boolean(data.cached),
  };
}

/**
 * 4. Génère un lot de QCM v2 exigeants (2 modes stricts : entrainement | concours)
 *    depuis les puces atomiques, avec verrou anti-facilité + durcissement chirurgical + ledger perpétuel.
 */
export async function generateQcmV2(
  params: GenerateQcmV2Params
): Promise<GenerateQcmV2Result | null> {
  const safeCount = Math.max(1, Math.min(30, Math.floor(params.questionCount || 10)));
  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: {
      action: "generate_qcm_v2",
      mode: params.mode,
      questionCount: safeCount,
      courseTitle: params.courseTitle,
      courseHash: params.courseHash,
      segmentId: params.segmentId,
      segmentIds: params.segmentIds,
      segmentIndex: params.segmentIndex,
      segmentContent: params.segmentContent?.slice(0, 60_000),
      courseContent: params.courseContent?.slice(0, 160_000),
      selectedFormats: params.selectedFormats,
      professorStyle: params.professorStyle || undefined,
      excludedSignatures: params.excludedSignatures?.slice(0, 50),
      requestId: params.requestId || newRequestId("qcmv2"),
    },
  });

  if (error) {
    throwIfAuthOrQuotaError(error, "Quota quotidien ou mensuel de QCM atteint.");
    console.warn("[dawiaQcmEngine] generate_qcm_v2 error:", error.message);
    return null;
  }

  if (!data?.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
    return null;
  }

  return data as GenerateQcmV2Result;
}

export async function extractProfessorStyleFromAnnalesDetailed(
  annalesText: string
): Promise<{ profile: ProfessorStyleProfile | null; error?: string }> {
  const cleaned = (annalesText || "").trim().slice(0, 35000);
  if (cleaned.length < 40) {
    return {
      profile: null,
      error: "Le texte extrait de l'annale est trop court (< 40 caractères).",
    };
  }

  const cacheId = hashTextFast(cleaned, "prof");
  if (typeof localStorage !== "undefined") {
    try {
      const rawCache = localStorage.getItem(PROF_STYLE_CACHE_KEY);
      if (rawCache) {
        const parsedCache = JSON.parse(rawCache) as Record<string, ProfessorStyleProfile>;
        if (parsedCache[cacheId]) return { profile: parsedCache[cacheId] };
      }
    } catch {
      // ignore
    }
  }

  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: {
      action: "extract_professor_style",
      annalesText: cleaned,
      requestId: newRequestId("style"),
    },
  });

  if (error || !data?.profile) {
    const status = (error as { context?: { status?: number } } | null)?.context?.status;
    const msg =
      status === 429
        ? "Quota quotidien atteint pour l'analyse d'annale."
        : status === 401 || status === 403
        ? "Session expirée ou abonnement requis pour analyser l'annale."
        : error?.message || "L'IA n'a pas pu extraire la signature stylistique de cette annale.";
    return { profile: null, error: msg };
  }
  const profile = data.profile as ProfessorStyleProfile;

  if (typeof localStorage !== "undefined") {
    try {
      const rawCache = localStorage.getItem(PROF_STYLE_CACHE_KEY);
      const parsedCache: Record<string, ProfessorStyleProfile> = rawCache
        ? JSON.parse(rawCache)
        : {};
      parsedCache[cacheId] = profile;
      localStorage.setItem(PROF_STYLE_CACHE_KEY, JSON.stringify(parsedCache));
    } catch {
      // ignore
    }
  }
  return { profile };
}

export async function extractProfessorStyleFromAnnales(
  annalesText: string
): Promise<ProfessorStyleProfile | null> {
  const res = await extractProfessorStyleFromAnnalesDetailed(annalesText);
  return res.profile;
}

async function invokeGenerateQuizRaw(
  engine: DawiaEngine,
  systemInstruction: string,
  userPrompt: string,
  temperature: number,
  cachedCoursePrefix?: string,
  explicitQuestionCount = 8
): Promise<string | null> {
  // Facturation explicite et sûre : plus jamais de parsing regex sur le texte du cours !
  const questionCount = Math.max(1, Math.min(30, Math.floor(explicitQuestionCount || 8)));

  const { data, error } = await supabase.functions.invoke("generate-quiz", {
    body: {
      action: "generate_qcm_raw",
      engine,
      systemPrompt: systemInstruction.slice(0, 20000),
      userPrompt: userPrompt.slice(0, 90000),
      ...(cachedCoursePrefix ? { cachedCoursePrefix: cachedCoursePrefix.slice(0, 50000) } : {}),
      temperature,
      questionCount,
      requestId: newRequestId("qcmraw"),
    },
  });

  if (error) {
    throwIfAuthOrQuotaError(error, "Quota quotidien ou mensuel de QCM atteint.");
    console.warn("[dawiaQcmEngine] generate-quiz error:", error.message);
    return null;
  }

  const reply = data?.reply;
  return typeof reply === "string" && reply.trim().length > 0 ? reply.trim() : null;
}

export async function callDawiaEngine(
  engine: DawiaEngine,
  systemInstruction: string,
  userPrompt: string,
  temperature = 0.3,
  cachedCoursePrefix?: string,
  explicitQuestionCount = 8
): Promise<string | null> {
  const enrichedSystemInstruction = `${systemInstruction}\n\n${DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE}`;
  return await invokeGenerateQuizRaw(
    engine,
    enrichedSystemInstruction,
    userPrompt,
    temperature,
    cachedCoursePrefix,
    explicitQuestionCount
  );
}

export async function callDawiaEngineRaw(
  engine: DawiaEngine,
  systemInstruction: string,
  userPrompt: string,
  temperature = 0.35,
  explicitQuestionCount = 8
): Promise<string | null> {
  return await invokeGenerateQuizRaw(
    engine,
    systemInstruction,
    userPrompt,
    temperature,
    undefined,
    explicitQuestionCount
  );
}
