import type { CognitiveErrorCause, OptionLetter, QuizQuestion, QuizSeriesSession } from "@/types/quiz";

// ============================================================================
// 1. PLANIFICATEUR FSRS-6 POUR QCM RATÉS / DEVINÉS (21 POIDS OFFICIELS)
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

// 21 paramètres par défaut FSRS-6 (w[0..16] mémoire long terme, w[17..19] court terme, w[20] decay)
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

export function fsrs6Retrievability(elapsedDays: number, stability: number, decay: number = FSRS6_W[20]): number {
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
    const intervalDays = rating === 1 ? 1 : fsrs6NextIntervalDays(initS, desiredRetention, decay);
    return {
      stability: Number(initS.toFixed(4)),
      difficulty: Number(initD.toFixed(4)),
      decay,
      dueAt: now + intervalDays * DAY_MS,
      intervalDays,
      reps: 1,
      lapses: rating === 1 ? 1 : 0,
    };
  }

  const elapsedDays = Math.max(0, (now - prev.lastReviewAt) / DAY_MS);
  const retrievability = fsrs6Retrievability(elapsedDays, prev.stability, decay);

  // Mise à jour difficulté avec réversion moyenne FSRS-6
  const d0Easy = clamp(FSRS6_W[4] - Math.exp(FSRS6_W[5] * 3) + 1, 1, 10);
  const deltaD = -FSRS6_W[6] * (rating - 3);
  const linearD = prev.difficulty + deltaD * ((10 - prev.difficulty) / 9);
  const nextD = clamp(FSRS6_W[7] * d0Easy + (1 - FSRS6_W[7]) * linearD, 1, 10);

  let nextS: number;
  if (elapsedDays < 1) {
    // Stabilité court terme FSRS-6 (w[17..19])
    nextS =
      prev.stability *
      Math.exp(FSRS6_W[17] * (rating - 3 + FSRS6_W[18])) *
      Math.pow(prev.stability, -FSRS6_W[19]);
  } else if (rating === 1) {
    // Oubli (lapse)
    nextS =
      FSRS6_W[11] *
      Math.pow(nextD, -FSRS6_W[12]) *
      (Math.pow(prev.stability + 1, FSRS6_W[13]) - 1) *
      Math.exp(FSRS6_W[14] * (1 - retrievability));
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
  const intervalDays = rating === 1 ? 1 : fsrs6NextIntervalDays(nextS, desiredRetention, decay);
  return {
    stability: Number(nextS.toFixed(4)),
    difficulty: Number(nextD.toFixed(4)),
    decay,
    dueAt: now + intervalDays * DAY_MS,
    intervalDays,
    reps: prev.reps + 1,
    lapses: prev.lapses + (rating === 1 ? 1 : 0),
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
    localStorage.setItem(FSRS6_STORAGE_KEY, JSON.stringify(cards.slice(0, 300)));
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
  now?: number;
}): { card: QcmFsrs6Card; allCards: QcmFsrs6Card[] } {
  const now = params.now ?? Date.now();
  const fp = computeQuestionFingerprint(params.courseTitle, params.question.stem);
  const queue = loadFsrs6QcmQueue();
  const existing = queue.find((c) => c.fingerprint === fp) || null;

  let rating: Fsrs6Rating;
  if (!params.isCorrect) {
    rating =
      params.errorCause === "enonce_mal_lu" || params.errorCause === "changement_avis" ? 2 : 1;
  } else if (params.errorCause === "devine") {
    rating = 1;
  } else if (params.hintUsed || params.errorCause === "hesitation_2") {
    rating = 2;
  } else {
    rating = 3;
  }

  const next = scheduleQcmFsrs6(existing, rating, now);
  const updatedCard: QcmFsrs6Card = {
    fingerprint: fp,
    questionId: params.question.id,
    seriesId: params.seriesId,
    courseTitle: params.courseTitle,
    stem: params.question.stem,
    correctLetter: params.question.correctLetter,
    globalExplanation: params.question.globalExplanation,
    questionSnapshot: params.question,
    stability: next.stability,
    difficulty: next.difficulty,
    decay: next.decay,
    dueAt: next.dueAt,
    lastReviewAt: now,
    reps: next.reps,
    lapses: next.lapses,
    lastErrorCause: params.errorCause ?? existing?.lastErrorCause,
  };

  const allCards = [updatedCard, ...queue.filter((c) => c.fingerprint !== fp)];
  saveFsrs6QcmQueue(allCards);

  if (params.errorCause) {
    recordCognitiveErrorLog(params.errorCause);
  }

  return { card: updatedCard, allCards };
}

export function getDueFsrs6QcmCards(cards?: QcmFsrs6Card[], now = Date.now()): QcmFsrs6Card[] {
  const list = cards ?? loadFsrs6QcmQueue();
  return list
    .filter((c) => c.dueAt <= now || c.lapses > 0)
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
// 2. DÉDUPLICATION SÉMANTIQUE (N-GRAMMES + COSINUS TF NORMALISÉ)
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

export function deduplicateQuestionsSemantically<T extends { stem: string }>(
  candidates: T[],
  existingStems: string[] = [],
  threshold = 0.72
): T[] {
  const kept: T[] = [];
  const acceptedStems = [...existingStems];

  for (const candidate of candidates) {
    const isDup = acceptedStems.some(
      (prevStem) => computeQuestionSemanticSimilarity(candidate.stem, prevStem) >= threshold
    );
    if (!isDup) {
      kept.push(candidate);
      acceptedStems.push(candidate.stem);
    }
  }
  return kept;
}

// ============================================================================
// 3. EXPORT ANKI (.CSV) — IMPORT 1 CLIC (RECTO / VERSO / TAGS)
// ============================================================================

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, "<br>").replace(/"/g, '""');
  return `"${safe}"`;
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
    const front = `<strong>Q${idx + 1}.</strong> ${q.stem}<br><br>${optsHtml}`;

    const correctOpt = q.options.find((o) => o.letter === q.correctLetter);
    const sourceHtml = q.sourceAnchor?.exactQuote
      ? `<br><br><em>Source (${q.sourceAnchor.pageOrSlide || "Cours"}) : « ${q.sourceAnchor.exactQuote} »</em>`
      : "";
    const r2cHtml = q.r2cUnacceptable
      ? `<br><strong>[Point critique R2C — Erreur inacceptable à éviter]</strong>`
      : "";
    const back = `<strong>Réponse : ${q.correctLetter}${correctOpt ? ` — ${correctOpt.text}` : ""}</strong><br><br>${q.globalExplanation}${sourceHtml}${r2cHtml}`;

    const tags = ["dawjang", "qcm", safeTagBase || "medecine", q.archetype].join(" ");
    return [escapeCsvCell(front), escapeCsvCell(back), escapeCsvCell(tags)].join(",");
  });

  // BOM UTF-8 pour import propre dans Anki Desktop / Excel / AnkiMobile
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
