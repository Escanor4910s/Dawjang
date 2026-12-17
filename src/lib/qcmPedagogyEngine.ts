import type {
  CognitiveErrorCause,
  CourseChapterBlock,
  OptionLetter,
  QuizQuestion,
  QuizSeriesSession,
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
// 3. DÉCOUPAGE SÉMANTIQUE DU COURS EN CHAPITRES (MODE ENTRAÎNEMENT + PLAFOND FACTUEL)
// ============================================================================

const ALWAYS_EXCLUDED_HEADINGS =
  /^(?:en\s+conclusion|conclusion(?:s)?(?:\s+g[ée]n[ée]rale)?|r[ée]sum[ée]\s+final|bibliographie|r[ée]f[ée]rences?|remerciements?|fin\s+du\s+cours)\b/i;

const EXCLUDED_CHAPTER_HEADINGS =
  /^(?:plan(?:\s+du\s+cours)?|sommaire|table\s+des\s+mati[èe]res|objectifs?(?:\s+p[ée]dagogiques?)?|en\s+conclusion|conclusion(?:s)?(?:\s+g[ée]n[ée]rale)?|r[ée]sum[ée]\s+final|bibliographie|r[ée]f[ée]rences?|remerciements?|fin\s+du\s+cours)\b/i;

// Uniquement de vrais titres de parties/chapitres (jamais des puces numérotées 1..9 ni des acronymes isolés type HEMOGRAMME/ECG)
const MAJOR_HEADING_KEYWORDS =
  /(?:introduction|d[ée]finition|g[ée]n[ée]ralit[ée]s|[ée]pid[ée]miologie|physiopathologie|[ée]tiopathog[ée]nie|[ée]tiologies?|anatomie|histologie|rappel|clinique|s[ée]miologie|signes?\s+(?:cliniques?|fonctionnels?|physiques?|g[ée]n[ée]raux)|formes?\s+cliniques?|diagnostic|examens?\s+compl[ée]mentaires?|paraclinique|biologie|[ée]volution|complications?|pronostic|traitement|prise\s+en\s+charge|th[ée]rapeutique|pr[ée]vention|surveillance|plan(?:\s+du\s+cours)?|sommaire|objectifs?|conclusion|bibliographie)/i;

function isGenuineChapterHeading(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  if (!trimmed || trimmed.length > 92 || trimmed.endsWith(".")) return false;
  // Rejeter les lignes d'en-tête/pied de diapo (ex: "Diapositive 12", "Prof. Diop", "UCAD 2025")
  if (/^(?:diapo(?:sitive)?|slide|page|fig(?:ure)?|tableau|prof(?:esseur)?\.?|dr\.?|pr\.?)\b/i.test(trimmed)) {
    return false;
  }
  // Markdown headings (# ou ##)
  if (/^#{1,2}\s+\S/.test(trimmed)) return true;
  // Mot-clé explicite Chapitre / Partie / Section / Module
  if (/^(?:chapitre|partie|section|module)\s+[0-9IVX]+[\s:.\-—]/i.test(trimmed)) return true;
  // Chiffres romains stricts en MAJUSCULES (I., II., III., IV., V., VI.) suivis d'un titre
  if (/^(?:I{1,3}|IV|V|VI{1,3}|IX|X)[.)\-—]\s+[A-ZÀ-Ÿ]/.test(trimmed)) return true;
  // Numéro + mot-clé médical majeur (évite de découper "1. Fièvre prolongée" en chapitre !)
  if (/^[1-9][0-9]?[.)\-—]\s+/.test(trimmed) && MAJOR_HEADING_KEYWORDS.test(trimmed)) return true;
  // Titre court en début de ligne correspondant directement à une grande rubrique académique
  if (trimmed.length <= 58 && new RegExp(`^${MAJOR_HEADING_KEYWORDS.source}\\b`, "i").test(trimmed)) {
    return true;
  }
  return false;
}

function estimateFactDensity(text: string): number {
  const sentences = text
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length >= 34 &&
        !EXCLUDED_CHAPTER_HEADINGS.test(s) &&
        !/^(?:diapo(?:sitive)?|slide|page|prof\.?|pr\.?|facult[ée]|universit[ée]|ucad)\b/i.test(s)
    );
  const numericHits = (
    text.match(/\b\d+(?:[.,]\d+)?\s*(?:%|mg|g\/dl|g\/l|mmol|µmol|mm3|fl|pg|ui|ans|jours?|mois|heures?|mmhg)\b/gi) || []
  ).length;
  return Math.max(4, sentences.length + Math.floor(numericHits * 0.4));
}

function normalizeTitleToken(t: string): string {
  return (t || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Fusionne deux titres de sections sans JAMAIS dupliquer les titres répétés
 * (corrige le bug « Hémophilie & Hémophilie & Hémophilie » sur les diaporamas PowerPoint !).
 */
export function sanitizeChapterTitleDisplay(rawTitle: string): string {
  const parts = (rawTitle || "")
    .split(/\s*&\s*/)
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
  const joined = unique.slice(0, 2).join(" & ");
  return joined.length > 74 ? `${joined.slice(0, 71).trim()}…` : joined;
}

function mergeChapterTitles(titleA: string, titleB: string): string {
  const cleanA = sanitizeChapterTitleDisplay(titleA);
  const cleanB = sanitizeChapterTitleDisplay(titleB);
  const normA = normalizeTitleToken(cleanA);
  const normB = normalizeTitleToken(cleanB);
  if (!normB || normA === normB || normA.includes(normB)) return cleanA;
  if (!normA || normB.includes(normA)) return cleanB;
  if (cleanA.length >= 44) return cleanA;
  return sanitizeChapterTitleDisplay(`${cleanA} & ${cleanB}`);
}

function extractDistinctSubtitleFromBody(content: string, parentTitle: string): string | null {
  const parentNorm = normalizeTitleToken(parentTitle);
  const lines = (content || "")
    .split(/\n+/)
    .map((l) =>
      l
        .replace(/^[-•▪◦*·\d.)\s]+/, "")
        .replace(/^#{1,4}\s+/, "")
        .replace(/[:;]+$/, "")
        .trim()
    )
    .filter((l) => l.length >= 6 && l.length <= 72);

  for (const line of lines) {
    const norm = normalizeTitleToken(line);
    if (!norm || norm === parentNorm || norm.startsWith(parentNorm) && norm.length - parentNorm.length < 4) {
      continue;
    }
    if (/^(?:diapo|slide|page|fig|tableau|prof|dr|pr)\b/i.test(line)) continue;
    const clipped = line.length > 46 ? `${line.slice(0, 44).trim()}…` : line;
    return clipped.charAt(0).toUpperCase() + clipped.slice(1);
  }
  return null;
}

export function segmentCourseIntoChapters(
  courseTitle: string,
  rawContent: string
): CourseChapterBlock[] {
  const text = (rawContent || "").replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  const lines = text.split("\n");
  const rawSections: { title: string; lines: string[] }[] = [];
  let currentTitle = "Introduction & Bases";
  let currentLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      currentLines.push("");
      continue;
    }
    const cleanHeading = trimmed.replace(/^#{1,3}\s+/, "").replace(/[:\s]+$/, "").trim();
    const looksLikeHeading = isGenuineChapterHeading(trimmed);

    if (looksLikeHeading) {
      if (currentLines.join(" ").trim().length > 0) {
        rawSections.push({ title: currentTitle, lines: currentLines });
        currentLines = [];
      }
      currentTitle = cleanHeading;
    } else {
      currentLines.push(rawLine);
    }
  }
  if (currentLines.join(" ").trim().length > 0) {
    rawSections.push({ title: currentTitle, lines: currentLines });
  }

  // Filtrer Plan / Sommaire / Objectifs / Conclusion / Bibliographie (Conclusion toujours exclue sauf si unique section)
  const cleanedRaw = rawSections
    .map((s) => ({
      title:
        s.title
          .replace(/^(?:chapitre|partie|section|module)\s+[0-9IVX]+[\s:.\-—]+/i, "")
          .replace(/^(?:[IVX]{1,4}|[1-9][0-9]?)[.)\-—]+\s+/, "")
          .trim() || s.title,
      content: s.lines.join("\n").trim(),
    }))
    .filter((s) => s.content.length >= 60);

  const meaningful = cleanedRaw.filter(
    (s) =>
      !(ALWAYS_EXCLUDED_HEADINGS.test(s.title) && cleanedRaw.length > 1) &&
      !(EXCLUDED_CHAPTER_HEADINGS.test(s.title) && s.content.length < 1200)
  );

  // Si aucun titre exploitable n'a été trouvé, découper en 1 à 5 blocs neutres équilibrés (jamais de faux titres cliniques !)
  let mergedBlocks: { title: string; content: string }[] = [];
  if (meaningful.length <= 1) {
    const paragraphs = text
      .split(/\n{2,}|(?<=\.)\s+(?=[A-ZÀ-Ÿ])/)
      .map((p) => p.trim())
      .filter((p) => p.length > 24 && !EXCLUDED_CHAPTER_HEADINGS.test(p));
    const targetCount = text.length < 2400 ? 1 : text.length < 6500 ? 3 : text.length < 15000 ? 4 : 5;
    const perChunk = Math.max(1, Math.ceil(paragraphs.length / targetCount));
    for (let i = 0; i < targetCount; i++) {
      const slice = paragraphs.slice(i * perChunk, (i + 1) * perChunk).join("\n\n").trim();
      if (slice.length >= 40) {
        mergedBlocks.push({
          title:
            targetCount === 1
              ? courseTitle || "Cours complet"
              : `Partie ${i + 1} — ${courseTitle || "Support de cours"}`,
          content: slice,
        });
      }
    }
  } else {
    // 1. Fusionner les micro-sections (< 100 car.) avec leur voisin sans jamais dupliquer le titre
    for (const sec of meaningful) {
      const last = mergedBlocks[mergedBlocks.length - 1];
      if (last && (last.content.length < 100 || sec.content.length < 100)) {
        last.title = mergeChapterTitles(last.title, sec.title);
        last.content = `${last.content}\n\n${sec.title}\n${sec.content}`;
      } else {
        mergedBlocks.push({ ...sec, title: sanitizeChapterTitleDisplay(sec.title) });
      }
    }
    // 2. Si > 8 chapitres, fusionner de manière ÉQUILIBRÉE la paire adjacente la plus courte (fini le Chapitre 6 poubelle !)
    while (mergedBlocks.length > 8) {
      let bestIdx = 0;
      let bestCombinedLen = Infinity;
      for (let i = 0; i < mergedBlocks.length - 1; i++) {
        const combined = mergedBlocks[i].content.length + mergedBlocks[i + 1].content.length;
        if (combined < bestCombinedLen) {
          bestCombinedLen = combined;
          bestIdx = i;
        }
      }
      const a = mergedBlocks[bestIdx];
      const b = mergedBlocks[bestIdx + 1];
      mergedBlocks.splice(bestIdx, 2, {
        title: mergeChapterTitles(a.title, b.title),
        content: `${a.content}\n\n${b.title}\n${b.content}`,
      });
    }
  }

  if (mergedBlocks.length === 0) {
    mergedBlocks = [{ title: courseTitle || "Support de cours", content: text }];
  }

  // 3. Déduplication sémantique entre parties sœurs portant le même en-tête de diapositive (ex: 3x « Hémophilie »)
  const titleCounts = new Map<string, number>();
  for (const b of mergedBlocks) {
    const clean = sanitizeChapterTitleDisplay(b.title);
    b.title = clean;
    const key = normalizeTitleToken(clean);
    titleCounts.set(key, (titleCounts.get(key) || 0) + 1);
  }
  const seenDuplicates = new Map<string, number>();
  for (const b of mergedBlocks) {
    const key = normalizeTitleToken(b.title);
    if ((titleCounts.get(key) || 0) > 1) {
      const seq = (seenDuplicates.get(key) || 0) + 1;
      seenDuplicates.set(key, seq);
      const sub = extractDistinctSubtitleFromBody(b.content, b.title);
      b.title = sub ? `${b.title} · ${sub}` : `${b.title} (Volet ${seq})`;
    }
  }

  return mergedBlocks.map((b, idx) => {
    const wordCount = Math.max(1, b.content.split(/\s+/).filter(Boolean).length);
    const factDensity = estimateFactDensity(b.content);
    // Plafond honnête anti-redondance : ~0.85 QCM par fait distinct (évite d'étirer 10 faits en 20 paraphrases)
    const maxQuestions = Math.max(5, Math.min(25, Math.round(factDensity * 0.85)));
    return {
      id: `chap_${idx + 1}`,
      index: idx,
      title: b.title.charAt(0).toUpperCase() + b.title.slice(1),
      content: b.content,
      wordCount,
      factDensity,
      maxQuestions,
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
