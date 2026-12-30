import type {
  CognitiveErrorCause,
  CourseChapterBlock,
  CourseDocumentUnit,
  OptionLetter,
  QuizQuestion,
  QuizSeriesSession,
  SourceAnchor,
} from "@/types/quiz";

// ============================================================================
// 1. PLANIFICATEUR FSRS-6 EXACT POUR QCM (SORTIE IMMÉDIATE SUR RÉUSSITE, MAINTIEN SUR ÉCHEC)
// ============================================================================

export type Fsrs6Rating = 1 | 2 | 3 | 4; // 1=À revoir, 2=Difficile, 3=Correct, 4=Facile

export interface QcmFsrs6Card {
  fingerprint: string;
  questionId: string;
  seriesId: string;
  courseTitle: string;
  stem: string;
  correctLetter: OptionLetter;
  globalExplanation: string;
  questionSnapshot: QuizQuestion;
  stability: number;
  difficulty: number;
  decay: number;
  dueAt: number; // timestamp ms
  lastReviewAt: number;
  reps: number;
  lapses: number;
  lastErrorCause?: CognitiveErrorCause;
}

const FSRS6_W = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722,
  0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425,
  0.0912, 0.0658, 0.1542,
] as const;

const DAY_MS = 86_400_000;
const FSRS6_STORAGE_KEY = "dawjang_qcm_fsrs6_reviews_v1";
const ERROR_JOURNAL_KEY = "dawjang_qcm_error_journal_v1";

export const COGNITIVE_ERROR_CAUSES: {
  id: CognitiveErrorCause;
  label: string;
  shortLabel: string;
  fsrsRating: Fsrs6Rating;
}[] = [
  { id: "notion_inconnue", label: "Notion inconnue", shortLabel: "Inconnue", fsrsRating: 1 },
  { id: "enonce_mal_lu", label: "Énoncé mal lu", shortLabel: "Mal lu", fsrsRating: 2 },
  { id: "hesitation_2", label: "Hésitation entre 2", shortLabel: "Hésitation", fsrsRating: 2 },
  { id: "changement_avis", label: "Changement d'avis", shortLabel: "Revirement", fsrsRating: 2 },
  { id: "devine", label: "J'ai deviné", shortLabel: "Deviné", fsrsRating: 1 },
];

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function computeQuestionFingerprint(courseTitle: string, stem: string): string {
  const norm = `${courseTitle}::${stem}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .slice(0, 140);
  let hash = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    hash ^= norm.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `qcm_${(hash >>> 0).toString(36)}`;
}

export function fsrs6Retrievability(
  elapsedDays: number,
  stability: number,
  decay: number = FSRS6_W[20]
): number {
  if (stability <= 0) return 0;
  const factor = Math.pow(0.9, -1 / decay) - 1;
  return Math.pow(1 + (factor * Math.max(0, elapsedDays)) / stability, -decay);
}

export function fsrs6NextIntervalDays(
  stability: number,
  desiredRetention = 0.9,
  decay: number = FSRS6_W[20]
): number {
  const r = clamp(desiredRetention, 0.75, 0.97);
  const factor = Math.pow(0.9, -1 / decay) - 1;
  const days = (stability / factor) * (Math.pow(r, -1 / decay) - 1);
  return clamp(Math.round(days), 1, 365);
}

export function scheduleQcmFsrs6(
  prev: Pick<QcmFsrs6Card, "stability" | "difficulty" | "decay" | "lastReviewAt" | "reps" | "lapses"> | null,
  rating: Fsrs6Rating,
  now = Date.now(),
  desiredRetention = 0.9
): {
  stability: number;
  difficulty: number;
  decay: number;
  dueAt: number;
  intervalDays: number;
  reps: number;
  lapses: number;
} {
  const decay = prev?.decay ?? FSRS6_W[20];

  if (!prev || prev.reps === 0 || prev.stability <= 0) {
    const initS = Math.max(0.2, FSRS6_W[rating - 1]);
    const initD = clamp(FSRS6_W[4] - Math.exp(FSRS6_W[5] * (rating - 1)) + 1, 1, 10);
    // Règle métier QCM : un échec initial (rating === 1) est immédiatement dû (intervalDays = 0 -> dueAt = now)
    // afin d'apparaître tout de suite dans le compteur « À réviser » ; une réussite est repoussée d'au moins 24 h.
    const intervalDays = rating === 1 ? 0 : Math.max(1, fsrs6NextIntervalDays(initS, desiredRetention, decay));
    return {
      stability: Number(initS.toFixed(4)),
      difficulty: Number(initD.toFixed(4)),
      decay,
      dueAt: rating === 1 ? now : now + intervalDays * DAY_MS,
      intervalDays: rating === 1 ? 1 : intervalDays,
      reps: 1,
      lapses: rating === 1 ? 1 : 0,
    };
  }

  const elapsedDays = Math.max(0, (now - prev.lastReviewAt) / DAY_MS);
  const retrievability = fsrs6Retrievability(elapsedDays, prev.stability, decay);

  const d0Easy = clamp(FSRS6_W[4] - Math.exp(FSRS6_W[5] * 3) + 1, 1, 10);
  const deltaD = -FSRS6_W[6] * (rating - 3);
  const linearD = prev.difficulty + deltaD * ((10 - prev.difficulty) / 9);
  const nextD = clamp(FSRS6_W[7] * d0Easy + (1 - FSRS6_W[7]) * linearD, 1, 10);

  let nextS: number;
  if (rating === 1) {
    nextS =
      FSRS6_W[11] *
      Math.pow(nextD, -FSRS6_W[12]) *
      (Math.pow(prev.stability + 1, FSRS6_W[13]) - 1) *
      Math.exp(FSRS6_W[14] * (1 - retrievability));
  } else if (elapsedDays < 1) {
    nextS =
      prev.stability *
      Math.exp(FSRS6_W[17] * (rating - 3 + FSRS6_W[18])) *
      Math.pow(prev.stability, -FSRS6_W[19]);
  } else {
    const hardPenalty = rating === 2 ? FSRS6_W[15] : 1;
    const easyBonus = rating === 4 ? FSRS6_W[16] : 1;
    const growth =
      Math.exp(FSRS6_W[8]) *
      (11 - nextD) *
      Math.pow(prev.stability, -FSRS6_W[9]) *
      (Math.exp(FSRS6_W[10] * (1 - retrievability)) - 1) *
      hardPenalty *
      easyBonus;
    nextS = prev.stability * (1 + Math.max(0, growth));
  }

  nextS = clamp(nextS, 0.2, 3650);
  if (rating === 1) {
    return {
      stability: Number(nextS.toFixed(4)),
      difficulty: Number(nextD.toFixed(4)),
      decay,
      dueAt: now, // Échec en révision : reste immédiatement dû dans le compteur
      intervalDays: 1,
      reps: prev.reps + 1,
      lapses: prev.lapses + 1,
    };
  }

  const intervalDays = Math.max(1, fsrs6NextIntervalDays(nextS, desiredRetention, decay));
  return {
    stability: Number(nextS.toFixed(4)),
    difficulty: Number(nextD.toFixed(4)),
    decay,
    dueAt: Math.max(now + DAY_MS, now + intervalDays * DAY_MS), // Réussite : sort immédiatement de la file du jour (min +24h)
    intervalDays,
    reps: prev.reps + 1,
    lapses: prev.lapses,
  };
}

export function loadFsrs6QcmQueue(): QcmFsrs6Card[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(FSRS6_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QcmFsrs6Card[]) : [];
  } catch {
    return [];
  }
}

export function saveFsrs6QcmQueue(cards: QcmFsrs6Card[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(FSRS6_STORAGE_KEY, JSON.stringify(cards.slice(0, 400)));
  } catch {
    // Quota localStorage plein
  }
}

export function recordQcmFsrs6Outcome(params: {
  seriesId: string;
  courseTitle: string;
  question: QuizQuestion;
  isCorrect: boolean;
  hintUsed?: boolean;
  errorCause?: CognitiveErrorCause;
  originFingerprint?: string;
  existingQueue?: QcmFsrs6Card[];
  now?: number;
}): { card: QcmFsrs6Card; allCards: QcmFsrs6Card[] } {
  const now = params.now ?? Date.now();
  // Source de vérité immuable : si la question provient d'une session FSRS-6, son originFingerprint pointe vers la carte d'origine !
  const fp =
    params.originFingerprint ||
    params.question.originFingerprint ||
    computeQuestionFingerprint(params.courseTitle, params.question.stem);

  const queue = params.existingQueue ?? loadFsrs6QcmQueue();
  const existing = queue.find((c) => c.fingerprint === fp) || null;

  let rating: Fsrs6Rating;
  if (!params.isCorrect || params.errorCause === "devine") {
    rating = 1;
  } else if (params.hintUsed || params.errorCause === "hesitation_2" || params.errorCause === "changement_avis") {
    rating = 2;
  } else {
    rating = 3;
  }

  const next = scheduleQcmFsrs6(existing, rating, now);
  const canonicalCourseTitle = existing?.courseTitle || params.courseTitle;

  const updatedCard: QcmFsrs6Card = {
    fingerprint: fp,
    questionId: existing?.questionId || params.question.id,
    seriesId: existing?.seriesId || params.seriesId,
    courseTitle: canonicalCourseTitle,
    stem: params.question.stem,
    correctLetter: params.question.correctLetter,
    globalExplanation: params.question.globalExplanation,
    questionSnapshot: {
      ...params.question,
      originFingerprint: fp,
    },
    stability: next.stability,
    difficulty: next.difficulty,
    decay: next.decay,
    dueAt: next.dueAt,
    lastReviewAt: now,
    reps: next.reps,
    lapses: next.lapses,
    lastErrorCause: params.errorCause ?? (params.isCorrect ? undefined : existing?.lastErrorCause),
  };

  const idxInQueue = queue.findIndex((c) => c.fingerprint === fp);
  const allCards =
    idxInQueue >= 0
      ? queue.map((c, idx) => (idx === idxInQueue ? updatedCard : c))
      : [...queue, updatedCard];
  saveFsrs6QcmQueue(allCards);

  if (params.errorCause) {
    recordCognitiveErrorLog(params.errorCause);
  }

  return { card: updatedCard, allCards };
}

/**
 * Met à jour uniquement la cause cognitive d'une erreur déjà enregistrée
 * sans relancer scheduleQcmFsrs6 (évite le double-lapse sur la même question).
 */
export function updateQcmFsrs6ErrorCauseMetadata(params: {
  fingerprint: string;
  errorCause: CognitiveErrorCause;
  existingQueue?: QcmFsrs6Card[];
}): QcmFsrs6Card[] {
  const queue = params.existingQueue ?? loadFsrs6QcmQueue();
  const updated = queue.map((c) =>
    c.fingerprint === params.fingerprint
      ? { ...c, lastErrorCause: params.errorCause }
      : c
  );
  saveFsrs6QcmQueue(updated);
  recordCognitiveErrorLog(params.errorCause);
  return updated;
}

/**
 * Prédicat strict et unique : seules les cartes dont l'échéance `dueAt <= now` sont dues.
 * (Suppression du bug `|| c.lapses > 0` qui maintenait éternellement les cartes déjà réussies.)
 */
export function getDueFsrs6QcmCards(cards?: QcmFsrs6Card[], now = Date.now()): QcmFsrs6Card[] {
  const list = cards ?? loadFsrs6QcmQueue();
  return list
    .filter((c) => Number(c.dueAt) <= now)
    .sort((a, b) => a.dueAt - b.dueAt);
}

export function recordCognitiveErrorLog(cause: CognitiveErrorCause): Record<CognitiveErrorCause, number> {
  const counts = loadCognitiveErrorCounts();
  counts[cause] = (counts[cause] || 0) + 1;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(ERROR_JOURNAL_KEY, JSON.stringify(counts));
    } catch {
      // ignore
    }
  }
  return counts;
}

export function loadCognitiveErrorCounts(): Record<CognitiveErrorCause, number> {
  const empty: Record<CognitiveErrorCause, number> = {
    notion_inconnue: 0,
    enonce_mal_lu: 0,
    hesitation_2: 0,
    changement_avis: 0,
    devine: 0,
  };
  if (typeof localStorage === "undefined") return empty;
  try {
    const raw = localStorage.getItem(ERROR_JOURNAL_KEY);
    if (!raw) return empty;
    return { ...empty, ...(JSON.parse(raw) as Partial<Record<CognitiveErrorCause, number>>) };
  } catch {
    return empty;
  }
}

// ============================================================================
// 2. BARÈME OFFICIEL PAR DISCORDANCES (EDN / R2C) SUR LES COMPLÉMENTS MULTIPLES
// ============================================================================

export function computeQrmDiscordanceScore(
  pickedLetters: OptionLetter[],
  correctLetters: OptionLetter[],
  r2cUnacceptable = false
): { isExact: boolean; discordances: number; score: number } {
  const pickedSet = new Set(pickedLetters);
  const correctSet = new Set(correctLetters);
  const allLetters: OptionLetter[] = ["A", "B", "C", "D", "E"];

  let discordances = 0;
  for (const l of allLetters) {
    if (pickedSet.has(l) !== correctSet.has(l)) {
      discordances++;
    }
  }

  if (discordances === 0) {
    return { isExact: true, discordances: 0, score: 1 };
  }
  if (r2cUnacceptable) {
    return { isExact: false, discordances, score: 0 };
  }
  if (discordances === 1) return { isExact: false, discordances: 1, score: 0.5 };
  if (discordances === 2) return { isExact: false, discordances: 2, score: 0.2 };
  return { isExact: false, discordances, score: 0 };
}

// ============================================================================
// 3. DÉCOUPAGE STRUCTUREL UNIVERSEL & ÉQUILIBRÉ (FALLBACK SYNCHRONE AGNOSTIQUE)
// ============================================================================

const ALWAYS_EXCLUDED_CHAPTER_RE =
  /^(?:en\s+conclusion|conclusion(?:s)?(?:\s+g[ée]n[ée]rale)?|r[ée]sum[ée]\s+final|bibliographie|r[ée]f[ée]rences?|webographie|remerciements?|merci(?:\s+de\s+votre\s+attention)?|fin\s+du\s+cours)\b/i;

const NON_EVALUABLE_CHAPTER_RE =
  /^(?:plan(?:\s+du\s+cours)?|sommaire|table\s+des\s+mati[èe]res|objectifs?(?:\s+p[ée]dagogiques?)?|en\s+conclusion|conclusion(?:s)?(?:\s+g[ée]n[ée]rale)?|r[ée]sum[ée]\s+final|bibliographie|r[ée]f[ée]rences?|remerciements?|merci(?:\s+de\s+votre\s+attention)?|fin\s+du\s+cours)\b/i;

const SLIDE_PAGE_LINE_RE =
  /^(?:[-=]{2,}\s*)?\[?(?:diapositive|diapo|slide|page|feuille)\s*(?:n[°o]?\s*)?(\d{1,4})(?:\s*\/\s*\d{1,4})?\]?\s*(?:[-=:—]\s*(.*))?$/i;

function isUniversalHeadingLine(rawLine: string, prevWasBlank: boolean): boolean {
  const t = rawLine.trim();
  if (!t || t.length < 3 || t.length > 98) return false;
  if (/^(?:fig(?:ure)?|tableau|prof(?:esseur)?\.?|dr\.?|pr\.?)\b/i.test(t)) return false;
  if (/[.!?]$/.test(t) && !/^(?:[IVX]{1,4}|[0-9]{1,2})\.\s+/.test(t)) return false;

  if (/^#{1,3}\s+\S/.test(t)) return true;
  if (/^(?:chapitre|partie|section|module|titre|axe|th[èe]me)\s+[0-9IVX]+(?:[\s:.\-—]|$)/i.test(t)) {
    return true;
  }
  if (/^(?:I{1,3}|IV|V|VI{1,3}|IX|X|XI|XII)\s*[.)\-—]\s+[A-ZÀ-Ÿ0-9]/.test(t)) return true;
  if (
    prevWasBlank &&
    /^(?:[1-9][0-9]?(?:\.[1-9])?)\s*[.)\-—]\s+[A-ZÀ-Ÿ]/.test(t) &&
    t.length <= 78 &&
    !/,\s+/.test(t)
  ) {
    return true;
  }
  if (
    prevWasBlank &&
    t.length >= 6 &&
    t.length <= 64 &&
    /[A-ZÀ-Ÿ]{4}/.test(t) &&
    t === t.toUpperCase() &&
    !/[a-zà-ÿ]/.test(t) &&
    t.split(/\s+/).length <= 9
  ) {
    return true;
  }
  return false;
}

function normalizeTitleToken(t: string): string {
  return (t || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function sanitizeChapterTitleDisplay(rawTitle: string): string {
  const parts = (rawTitle || "")
    .split(/\s*(?:&|·)\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) return (rawTitle || "").trim();

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const norm = normalizeTitleToken(part);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    unique.push(part);
  }
  const joined = unique.slice(0, 2).join(" · ");
  return joined.length > 74 ? `${joined.slice(0, 71).trim()}…` : joined;
}

function estimateUniversalFactDensity(text: string): number {
  const sentences = text
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 30 && !NON_EVALUABLE_CHAPTER_RE.test(s));
  const numericHits = (text.match(/\b\d+(?:[.,]\d+)?\s*(?:%|[a-zA-Zµ/]{1,6})\b/g) || []).length;
  return Math.max(6, sentences.length + Math.floor(numericHits * 0.35));
}

export function formatSourceRangeLabel(range?: {
  kind: "slide" | "page" | "section";
  startUnit: number;
  endUnit: number;
}): string {
  if (!range || !Number.isFinite(range.startUnit)) return "";
  const start = Math.max(1, Math.floor(range.startUnit));
  const end = Math.max(start, Math.floor(range.endUnit || start));
  const singular =
    range.kind === "slide" ? "Diapo" : range.kind === "page" ? "Page" : "Section";
  const plural =
    range.kind === "slide" ? "Diapos" : range.kind === "page" ? "Pages" : "Sections";
  return start === end ? `${singular} ${start}` : `${plural} ${start}–${end}`;
}

export function parseCourseContentIntoUnits(rawContent: string): CourseDocumentUnit[] {
  const text = (rawContent || "").replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  const lines = text.split("\n");
  let slideHits = 0;
  let pageHits = 0;
  for (const line of lines) {
    if (SLIDE_PAGE_LINE_RE.test(line.trim())) {
      if (/diapo|slide/i.test(line)) slideHits++;
      else pageHits++;
    }
  }

  if (slideHits >= 2 || pageHits >= 2) {
    const kind: "slide" | "page" = slideHits >= pageHits ? "slide" : "page";
    const units: CourseDocumentUnit[] = [];
    let currentIdx = 1;
    let currentHeading = "";
    let buf: string[] = [];

    const flush = () => {
      const body = buf.join("\n").trim();
      if (body.length >= 12 || currentHeading.length >= 3) {
        const inferredHeading =
          currentHeading ||
          body
            .split("\n")
            .map((l) => l.trim())
            .find((l) => l.length >= 3 && l.length <= 90) ||
          "";
        units.push({
          unitIndex: currentIdx,
          kind,
          label: `${kind === "slide" ? "Diapositive" : "Page"} ${currentIdx}`,
          heading: inferredHeading.replace(/^#{1,4}\s+/, "").trim() || undefined,
          text: body,
          wordCount: Math.max(1, body.split(/\s+/).filter(Boolean).length),
        });
      }
      buf = [];
    };

    for (const rawLine of lines) {
      const m = rawLine.trim().match(SLIDE_PAGE_LINE_RE);
      if (m) {
        if (buf.length > 0 || units.length > 0) flush();
        currentIdx = Number(m[1]) || units.length + 1;
        currentHeading = (m[2] || "").replace(/[-=]+\s*$/, "").trim();
      } else {
        buf.push(rawLine);
      }
    }
    flush();
    if (units.length >= 2) return units;
  }

  // Sinon découpage par titres hiérarchiques universels
  const sections: CourseDocumentUnit[] = [];
  let currentHeading = "Introduction & Fondamentaux";
  let buf: string[] = [];
  let prevBlank = true;

  const flushSec = () => {
    const body = buf.join("\n").trim();
    if (body.length >= 25) {
      const idx = sections.length + 1;
      sections.push({
        unitIndex: idx,
        kind: "section",
        label: `Section ${idx}`,
        heading: currentHeading,
        text: body,
        wordCount: Math.max(1, body.split(/\s+/).filter(Boolean).length),
      });
    }
    buf = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      buf.push("");
      prevBlank = true;
      continue;
    }
    if (isUniversalHeadingLine(trimmed, prevBlank)) {
      flushSec();
      currentHeading =
        trimmed
          .replace(/^#{1,3}\s+/, "")
          .replace(/^(?:chapitre|partie|section|module|titre|axe|th[èe]me)\s+[0-9IVX]+[\s:.\-—]*/i, "")
          .replace(/^(?:I{1,3}|IV|V|VI{1,3}|IX|X|XI|XII|[1-9][0-9]?(?:\.[1-9])?)\s*[.)\-—]+\s+/, "")
          .replace(/[:\s]+$/, "")
          .trim() || `Section ${sections.length + 1}`;
    } else {
      buf.push(rawLine);
    }
    prevBlank = false;
  }
  flushSec();

  if (sections.length >= 2) return sections;

  // Fallback par blocs de paragraphes équilibrés
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 28);
  if (paragraphs.length >= 4) {
    const chunked: CourseDocumentUnit[] = [];
    let acc: string[] = [];
    let accWords = 0;
    for (const para of paragraphs) {
      const wc = para.split(/\s+/).filter(Boolean).length;
      acc.push(para);
      accWords += wc;
      if (accWords >= 220) {
        const idx = chunked.length + 1;
        chunked.push({
          unitIndex: idx,
          kind: "section",
          label: `Section ${idx}`,
          text: acc.join("\n\n"),
          wordCount: accWords,
        });
        acc = [];
        accWords = 0;
      }
    }
    if (acc.length > 0) {
      const idx = chunked.length + 1;
      chunked.push({
        unitIndex: idx,
        kind: "section",
        label: `Section ${idx}`,
        text: acc.join("\n\n"),
        wordCount: Math.max(1, accWords),
      });
    }
    if (chunked.length >= 2) return chunked;
  }

  return [
    {
      unitIndex: 1,
      kind: "section",
      label: "Section 1",
      heading: "Support complet",
      text,
      wordCount: Math.max(1, text.split(/\s+/).filter(Boolean).length),
    },
  ];
}

export function resolveSourceAnchorUnit(
  units: CourseDocumentUnit[],
  anchor?: SourceAnchor | null,
  fallbackChapter?: CourseChapterBlock | null
): number | null {
  if (!units || units.length === 0) return null;

  const hasUnit = (idx: number) => units.some((u) => u.unitIndex === idx);

  // 1. Index numérique explicite v2
  if (typeof anchor?.unitIndex === "number" && Number.isFinite(anchor.unitIndex)) {
    const rounded = Math.floor(anchor.unitIndex);
    if (hasUnit(rounded)) return rounded;
  }

  // 2. Extraction depuis pageOrSlide (ex: "Diapositive 4", "Page 12", "Unité 3")
  if (anchor?.pageOrSlide) {
    const m = anchor.pageOrSlide.match(/(\d{1,4})/);
    if (m) {
      const parsed = Number(m[1]);
      if (hasUnit(parsed)) return parsed;
    }
  }

  // 3. Correspondance par citation exacte / recouvrement lexical dans les unités
  const quote = (anchor?.exactQuote || "").trim();
  if (quote.length >= 10) {
    const normQuote = normalizeTitleToken(quote);
    const shortNeedle = normQuote.slice(0, Math.min(48, normQuote.length));
    const exactMatch = units.find((u) =>
      normalizeTitleToken(`${u.heading || ""} ${u.text}`).includes(shortNeedle)
    );
    if (exactMatch) return exactMatch.unitIndex;

    const quoteTokens = Array.from(
      new Set(normQuote.split(" ").filter((tok) => tok.length >= 4))
    );
    if (quoteTokens.length >= 2) {
      let bestUnit: CourseDocumentUnit | null = null;
      let bestScore = 0;
      for (const u of units) {
        const hay = normalizeTitleToken(`${u.heading || ""} ${u.text}`);
        let hits = 0;
        for (const tok of quoteTokens) {
          if (hay.includes(tok)) hits++;
        }
        const ratio = hits / quoteTokens.length;
        if (ratio > bestScore && hits >= 2) {
          bestScore = ratio;
          bestUnit = u;
        }
      }
      if (bestUnit && bestScore >= 0.35) return bestUnit.unitIndex;
    }
  }

  // 4. Fallback sur la plage de la partie en cours
  if (fallbackChapter?.sourceRange && hasUnit(fallbackChapter.sourceRange.startUnit)) {
    return fallbackChapter.sourceRange.startUnit;
  }

  return units[0].unitIndex;
}

export function segmentCourseIntoChapters(
  courseTitle: string,
  rawContent: string
): CourseChapterBlock[] {
  const text = (rawContent || "").replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  const lines = text.split("\n");
  const rawUnits: Array<{
    unitIndex: number;
    kind: "slide" | "page" | "section";
    heading: string;
    content: string;
    wordCount: number;
  }> = [];

  // 1. Détecter d'abord si le document contient des marqueurs explicites de diapositives ou pages
  let slideOrPageCount = 0;
  let detectedKind: "slide" | "page" = "page";
  for (const l of lines) {
    if (SLIDE_PAGE_LINE_RE.test(l.trim())) {
      slideOrPageCount++;
      if (/diapo|slide/i.test(l)) detectedKind = "slide";
    }
  }

  if (slideOrPageCount >= 2) {
    let currIdx = 1;
    let currHeading = "";
    let buf: string[] = [];
    const flushUnit = () => {
      const body = buf.join("\n").trim();
      const wc = body.split(/\s+/).filter(Boolean).length;
      if (wc >= 10) {
        const autoHeading =
          currHeading ||
          body
            .split("\n")
            .map((l) => l.trim())
            .find((l) => l.length >= 4 && l.length <= 78) ||
          `${detectedKind === "slide" ? "Diapositive" : "Page"} ${currIdx}`;
        rawUnits.push({
          unitIndex: currIdx,
          kind: detectedKind,
          heading: autoHeading.replace(/^#{1,4}\s+/, "").trim(),
          content: body,
          wordCount: wc,
        });
      }
      buf = [];
    };

    for (const rawLine of lines) {
      const m = rawLine.trim().match(SLIDE_PAGE_LINE_RE);
      if (m) {
        if (buf.length > 0) flushUnit();
        currIdx = Number(m[1]) || rawUnits.length + 1;
        currHeading = (m[2] || "").replace(/[-=]+\s*$/, "").trim();
      } else {
        buf.push(rawLine);
      }
    }
    flushUnit();
  }

  // 2. Sinon découpage par vrais titres hiérarchiques universels
  if (rawUnits.length < 2) {
    rawUnits.length = 0;
    let currentTitle = "Fondamentaux & Définitions";
    let buf: string[] = [];
    let prevBlank = true;

    const flushSec = () => {
      const body = buf.join("\n").trim();
      const wc = body.split(/\s+/).filter(Boolean).length;
      if (wc >= 12) {
        rawUnits.push({
          unitIndex: rawUnits.length + 1,
          kind: "section",
          heading: currentTitle,
          content: body,
          wordCount: wc,
        });
      }
      buf = [];
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        buf.push("");
        prevBlank = true;
        continue;
      }
      if (isUniversalHeadingLine(trimmed, prevBlank)) {
        flushSec();
        currentTitle =
          trimmed
            .replace(/^#{1,3}\s+/, "")
            .replace(/^(?:chapitre|partie|section|module|titre|axe|th[èe]me)\s+[0-9IVX]+[\s:.\-—]*/i, "")
            .replace(/^(?:I{1,3}|IV|V|VI{1,3}|IX|X|XI|XII|[1-9][0-9]?(?:\.[1-9])?)\s*[.)\-—]+\s+/, "")
            .replace(/[:\s]+$/, "")
            .trim() || `Section ${rawUnits.length + 1}`;
      } else {
        buf.push(rawLine);
      }
      prevBlank = false;
    }
    flushSec();
  }

  // 3. Filtrer les blocs purement administratifs (Conclusion/Bibliographie toujours exclus si > 1 section ; Plan/Objectifs si courts)
  const evaluable = rawUnits.filter(
    (u) =>
      !(rawUnits.length > 1 && ALWAYS_EXCLUDED_CHAPTER_RE.test(u.heading)) &&
      !(rawUnits.length > 2 && NON_EVALUABLE_CHAPTER_RE.test(u.heading) && u.wordCount < 220)
  );
  const activeUnits = evaluable.length > 0 ? evaluable : rawUnits;

  // 4. Fallback paragraphes équilibrés si le document n'a aucune structure exploitable
  if (activeUnits.length <= 1) {
    const paragraphs = text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 28 && !NON_EVALUABLE_CHAPTER_RE.test(p));
    const totalWords = Math.max(1, text.split(/\s+/).filter(Boolean).length);
    const targetCount = totalWords < 500 ? 1 : totalWords < 1400 ? 3 : totalWords < 3500 ? 4 : 5;
    const perChunk = Math.max(1, Math.ceil(paragraphs.length / targetCount));
    const blocks: CourseChapterBlock[] = [];
    for (let i = 0; i < targetCount; i++) {
      const slice = paragraphs.slice(i * perChunk, (i + 1) * perChunk).join("\n\n").trim();
      if (slice.length < 40) continue;
      const wc = Math.max(1, slice.split(/\s+/).filter(Boolean).length);
      blocks.push({
        id: `chap_${blocks.length + 1}`,
        index: blocks.length,
        title:
          targetCount === 1
            ? courseTitle || "Cours complet"
            : `Partie ${blocks.length + 1} · ${courseTitle || "Support de cours"}`,
        content: slice,
        wordCount: wc,
        factDensity: estimateUniversalFactDensity(slice),
        maxQuestions: 200,
        recommendedInitialCount: wc < 350 ? 5 : wc < 750 ? 7 : 10,
      });
    }
    return blocks.length > 0
      ? blocks
      : [
          {
            id: "chap_1",
            index: 0,
            title: courseTitle || "Support de cours",
            content: text,
            wordCount: totalWords,
            factDensity: estimateUniversalFactDensity(text),
            maxQuestions: 200,
            recommendedInitialCount: 10,
          },
        ];
  }

  // 5. Si le cours a déjà 2 à 7 sections structurelles explicites (I., II., Partie 1...), les préserver telles quelles !
  //    Sinon (diaporama multi-slides ou > 7 sections), partitionner en 2 à 6 parties contiguës équilibrées.
  let groups: Array<typeof activeUnits> = [];
  if (activeUnits[0].kind === "section" && activeUnits.length >= 2 && activeUnits.length <= 7) {
    groups = activeUnits.map((u) => [u]);
  } else {
    const totalWords = activeUnits.reduce((acc, u) => acc + u.wordCount, 0);
    const desiredCount =
      totalWords < 450
        ? Math.min(2, activeUnits.length)
        : totalWords < 1100
        ? Math.min(2, activeUnits.length)
        : totalWords < 2200
        ? Math.min(3, activeUnits.length)
        : totalWords < 4200
        ? Math.min(4, activeUnits.length)
        : totalWords < 7500
        ? Math.min(5, activeUnits.length)
        : Math.min(6, activeUnits.length);

    const targetPerPart = totalWords / Math.max(1, desiredCount);
    let cur: typeof activeUnits = [];
    let curWords = 0;

    for (let i = 0; i < activeUnits.length; i++) {
      const u = activeUnits[i];
      const remainingUnits = activeUnits.length - i;
      const remainingSlots = desiredCount - groups.length;
      const shouldBreak =
        cur.length > 0 &&
        groups.length < desiredCount - 1 &&
        (remainingUnits <= remainingSlots ||
          (curWords >= targetPerPart * 0.78 &&
            Math.abs(curWords + u.wordCount - targetPerPart) > Math.abs(curWords - targetPerPart)));
      if (shouldBreak) {
        groups.push(cur);
        cur = [u];
        curWords = u.wordCount;
      } else {
        cur.push(u);
        curWords += u.wordCount;
      }
    }
    if (cur.length > 0) groups.push(cur);
  }

  return groups.map((grp, idx) => {
    const content = grp.map((u) => `${u.heading}\n${u.content}`).join("\n\n").trim();
    const wc = grp.reduce((acc, u) => acc + u.wordCount, 0);
    const title =
      sanitizeChapterTitleDisplay(grp.map((u) => u.heading).join(" · ")) || `Partie ${idx + 1}`;
    return {
      id: `chap_${idx + 1}`,
      index: idx,
      title: title.charAt(0).toUpperCase() + title.slice(1),
      content,
      wordCount: wc,
      factDensity: estimateUniversalFactDensity(content),
      maxQuestions: 200,
      sourceRange: {
        kind: grp[0].kind,
        startUnit: grp[0].unitIndex,
        endUnit: grp[grp.length - 1].unitIndex,
      },
      recommendedInitialCount: wc < 350 ? 5 : wc < 750 ? 7 : 10,
    };
  });
}

// ============================================================================
// 4. DÉDUPLICATION SÉMANTIQUE (N-GRAMMES + COSINUS TF NORMALISÉ)
// ============================================================================

const FRENCH_STOPWORDS = new Set([
  "le", "la", "les", "un", "une", "des", "du", "de", "d", "l", "et", "ou", "en", "au", "aux",
  "est", "sont", "etre", "dans", "sur", "par", "pour", "avec", "sans", "que", "qui", "quoi",
  "parmi", "propositions", "suivantes", "concernant", "quelle", "quelles", "quel", "quels",
  "indiquez", "exacte", "exactes", "fausse", "vraie", "vrai", "faux", "reponse", "question",
]);

function tokenizeMedicalStem(text: string): string[] {
  const clean = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !FRENCH_STOPWORDS.has(w));
  const features = [...clean];
  for (let i = 0; i < clean.length - 1; i++) {
    features.push(`${clean[i]}_${clean[i + 1]}`);
  }
  return features;
}

export function computeQuestionSemanticSimilarity(stemA: string, stemB: string): number {
  const tokensA = tokenizeMedicalStem(stemA);
  const tokensB = tokenizeMedicalStem(stemB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const freqA = new Map<string, number>();
  const freqB = new Map<string, number>();
  for (const t of tokensA) freqA.set(t, (freqA.get(t) || 0) + 1);
  for (const t of tokensB) freqB.set(t, (freqB.get(t) || 0) + 1);

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of freqA.entries()) {
    normA += v * v;
    const vb = freqB.get(k);
    if (vb) dot += v * vb;
  }
  for (const v of freqB.values()) normB += v * v;

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Construit le texte sémantique composite d'un QCM (énoncé + assertions/appariements/vignette + réponse gagnante)
 * afin d'éviter autant les faux négatifs (paraphrases sur la même réponse) que les faux positifs
 * (deux Jumelage/Association partageant un énoncé générique).
 */
export function buildQuestionSemanticSignatureText(item: {
  stem: string;
  options?: Array<{ letter: string; text: string }>;
  correctLetter?: string;
  correctLetters?: string[];
  groupageStatements?: Array<{ text: string }> | null;
  jumelageData?: { statementOne: string; statementTwo: string } | null;
  matchingColumns?: { leftItems: Array<{ text: string }>; rightItems: Array<{ text: string }> } | null;
  clinicalCase?: { initialVignette?: string; progressiveReveal?: string } | null;
}): string {
  const parts: string[] = [item.stem || ""];
  if (item.jumelageData) {
    parts.push(item.jumelageData.statementOne, item.jumelageData.statementTwo);
  }
  if (item.groupageStatements && item.groupageStatements.length > 0) {
    parts.push(item.groupageStatements.map((s) => s.text).join(" "));
  }
  if (item.matchingColumns) {
    parts.push(
      item.matchingColumns.leftItems.map((i) => i.text).join(" "),
      item.matchingColumns.rightItems.map((i) => i.text).join(" ")
    );
  }
  if (item.clinicalCase?.progressiveReveal) {
    parts.push(item.clinicalCase.progressiveReveal);
  }
  if (Array.isArray(item.options) && item.options.length > 0) {
    const winners =
      item.correctLetters && item.correctLetters.length > 0
        ? item.correctLetters
        : item.correctLetter
        ? [item.correctLetter]
        : [];
    if (winners.length > 0 && !item.jumelageData && !item.groupageStatements && !item.matchingColumns) {
      const winnerTexts = item.options
        .filter((o) => winners.includes(o.letter))
        .map((o) => o.text);
      if (winnerTexts.length > 0) parts.push(winnerTexts.join(" "));
    }
  }
  return parts.filter(Boolean).join(" ");
}

export function deduplicateQuestionsSemantically<
  T extends {
    stem: string;
    options?: Array<{ letter: string; text: string }>;
    correctLetter?: string;
    correctLetters?: string[];
    groupageStatements?: Array<{ text: string }> | null;
    jumelageData?: { statementOne: string; statementTwo: string } | null;
    matchingColumns?: { leftItems: Array<{ text: string }>; rightItems: Array<{ text: string }> } | null;
    clinicalCase?: { initialVignette?: string; progressiveReveal?: string } | null;
  }
>(candidates: T[], existingSignatures: string[] = [], threshold = 0.68): T[] {
  const kept: T[] = [];
  const acceptedSignatures = [...existingSignatures];

  for (const candidate of candidates) {
    const sig = buildQuestionSemanticSignatureText(candidate);
    const isDup = acceptedSignatures.some(
      (prevSig) => computeQuestionSemanticSimilarity(sig, prevSig) >= threshold
    );
    if (!isDup) {
      kept.push(candidate);
      acceptedSignatures.push(sig);
    }
  }
  return kept;
}

// ============================================================================
// 5. EXPORT ANKI (.CSV) COMPLET (AVEC COLONNES ASSOCIATION, GROUPAGE, JUMELAGE & CAS CLINIQUE)
// ============================================================================

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, "<br>").replace(/"/g, '""');
  return `"${safe}"`;
}

export function formatQuestionStructuredBodyHtml(q: QuizQuestion): string {
  const blocks: string[] = [];
  if (q.clinicalCase?.initialVignette) {
    blocks.push(`<em>Dossier : ${q.clinicalCase.initialVignette}</em>`);
  }
  if (q.clinicalCase?.progressiveReveal) {
    blocks.push(`<em>Évolution / Bilan : ${q.clinicalCase.progressiveReveal}</em>`);
  }
  blocks.push(q.stem);

  if (q.groupageStatements && q.groupageStatements.length > 0) {
    blocks.push(
      q.groupageStatements
        .map((s, i) => `${s.num || i + 1}. ${s.text}`)
        .join("<br>")
    );
  }
  if (q.jumelageData) {
    const s2 = q.jumelageData.statementTwo.trim();
    const startsWithAcronym = /^[A-ZÀ-Ÿ]{2,}\b|^(?:Hb|Na|Ca|Pa|Sa|Fe|Ig)[A-Z0-9]/.test(s2);
    const formattedS2 = startsWithAcronym ? s2 : s2.charAt(0).toLowerCase() + s2.slice(1);
    blocks.push(
      `${q.jumelageData.statementOne.replace(/\.$/, "")} <strong>${q.jumelageData.connector}</strong> ${formattedS2}`
    );
  }
  if (q.matchingColumns) {
    const left = q.matchingColumns.leftItems.map((it) => `${it.id}. ${it.text}`).join("<br>");
    const right = q.matchingColumns.rightItems.map((it) => `${it.id}. ${it.text}`).join("<br>");
    blocks.push(`<strong>${q.matchingColumns.leftColumnTitle} :</strong><br>${left}<br><strong>${q.matchingColumns.rightColumnTitle} :</strong><br>${right}`);
  }
  return blocks.join("<br><br>");
}

export function buildAnkiCsvFromSeries(series: QuizSeriesSession): string {
  const header = "Front,Back,Tags";
  const safeTagBase = series.courseRootTitle
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);

  const rows = series.questions.map((q, idx) => {
    const optsHtml = q.options.map((o) => `${o.letter}. ${o.text}`).join("<br>");
    const front = `<strong>Q${idx + 1}.</strong> ${formatQuestionStructuredBodyHtml(q)}<br><br>${optsHtml}`;

    const exactLetters =
      q.correctLetters && q.correctLetters.length > 0 ? q.correctLetters : [q.correctLetter];
    const exactTexts = q.options
      .filter((o) => exactLetters.includes(o.letter))
      .map((o) => `${o.letter} (${o.text})`)
      .join(" · ");

    const rationalesHtml = q.options
      .filter((o) => o.rationale && o.rationale.trim().length > 4)
      .map((o) => `<strong>${o.letter}.</strong> ${o.rationale}`)
      .join("<br>");
    const sourceHtml = q.sourceAnchor?.exactQuote
      ? `<br><br><em>Source (${q.sourceAnchor.pageOrSlide || "Cours"}) : « ${q.sourceAnchor.exactQuote} »</em>`
      : "";
    const r2cHtml = q.r2cUnacceptable
      ? `<br><strong>[Point critique R2C — Erreur inacceptable à éviter]</strong>`
      : "";
    const back = `<strong>Réponse : ${exactLetters.join(", ")}${exactTexts ? ` — ${exactTexts}` : ""}</strong><br><br>${q.globalExplanation}${rationalesHtml ? `<br><br>${rationalesHtml}` : ""}${sourceHtml}${r2cHtml}`;

    const tags = ["dawjang", "qcm", safeTagBase || "medecine", q.archetype].join(" ");
    return [escapeCsvCell(front), escapeCsvCell(back), escapeCsvCell(tags)].join(",");
  });

  return `\uFEFF${[header, ...rows].join("\n")}`;
}

export function downloadAnkiCsv(series: QuizSeriesSession): void {
  const csv = buildAnkiCsvFromSeries(series);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const slug = series.courseRootTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, "_")
    .slice(0, 40);
  link.href = url;
  link.download = `DawJang_Anki_${slug}_S${series.seriesNumber}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
