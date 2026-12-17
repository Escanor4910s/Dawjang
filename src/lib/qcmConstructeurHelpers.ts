import type {
  CognitiveTier,
  CourseChapterBlock,
  GroupageStatement,
  OptionLetter,
  QuestionArchetype,
  QuizQuestion,
  QuizSeriesSession,
  UserQuestionAnswerState,
} from "@/types/quiz";
import type { DocimologicalFormat, NormalizedQcmQuestion } from "@/lib/annalesMimicryEngine";
import type { ProfessorStyleProfile } from "@/lib/dawiaQcmEngine";
import type { QuizData } from "@/utils/QuizPDF";

export const LETTERS: OptionLetter[] = ["A", "B", "C", "D", "E"];

export const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value?: string | null): boolean {
  return Boolean(value && UUID_V4_REGEX.test(value.trim()));
}

export function createUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export type ConstructeurStage = "studio" | "library" | "reading" | "manual";
export type StudioMode = "entrainement" | "concours" | "faculte";

export interface ManualQuestionDraft {
  id: string;
  format: "election" | "censure" | "complement_multiple";
  stem: string;
  options: [string, string, string, string, string];
  correctLetters: OptionLetter[];
  explanation: string;
  optionRationales: [string, string, string, string, string];
  showPerItemRationales: boolean;
}

export function createEmptyManualDraft(idx = 0): ManualQuestionDraft {
  return {
    id: `draft_${Date.now()}_${idx}`,
    format: "election",
    stem: "",
    options: ["", "", "", "", ""],
    correctLetters: ["A"],
    explanation: "",
    optionRationales: ["", "", "", "", ""],
    showPerItemRationales: false,
  };
}

export const QCM_FORMAT_CATALOG: {
  id: QuestionArchetype;
  name: string;
  shortName: string;
  rule: string;
}[] = [
  { id: "election", name: "Élection", shortName: "Élection", rule: "1 seule proposition exacte sur 5" },
  { id: "censure", name: "Censure", shortName: "Censure", rule: "1 seule proposition fausse (« sauf une »)" },
  { id: "complement_multiple", name: "Complément multiple", shortName: "QRM (1–5)", rule: "1 à 5 réponses exactes · barème EDN" },
  { id: "groupage", name: "Groupage", shortName: "Groupage", rule: "4 assertions (1–4) · code UCAD A à E" },
  { id: "jumelage", name: "Jumelage", shortName: "Jumelage", rule: "Lien de causalité · barème A à E" },
  { id: "association", name: "Association", shortName: "Association", rule: "2 colonnes 1–5 ↔ A–E + 5 combinaisons" },
  { id: "cas_clinique", name: "Cas cliniques", shortName: "Cas clinique", rule: "Dossier isolé ou progressif par étapes" },
];

export const FORMAT_TO_ARCHETYPE: Record<DocimologicalFormat, QuestionArchetype> = {
  election: "election",
  censure: "censure",
  choix_multiple: "complement_multiple",
  groupage: "groupage",
  jumelage: "jumelage",
  association: "association",
  cas_clinique: "cas_clinique",
};

export const ARCHETYPE_TO_FORMAT: Record<QuestionArchetype, DocimologicalFormat> = {
  election: "election",
  censure: "censure",
  complement_multiple: "choix_multiple",
  election_censure: "choix_multiple",
  groupage: "groupage",
  jumelage: "jumelage",
  association: "association",
  cas_clinique: "cas_clinique",
};

export function getArchetypeLabel(archetype: QuestionArchetype): string {
  const found = QCM_FORMAT_CATALOG.find((f) => f.id === archetype);
  if (found) return found.name;
  if (archetype === "election_censure") return "Complément multiple";
  return "QCM";
}

export function formatMinuteTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} à ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function formatSeriesDate(rawDate?: string): string {
  if (!rawDate) return "Aujourd'hui";
  const str = String(rawDate).trim();
  if (str.includes(" à ") && str.length <= 25) return str;
  try {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const pad = (n: number) => String(n).padStart(2, "0");
      const day = pad(d.getDate());
      const month = d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "");
      return `${day} ${month} à ${pad(d.getHours())}h${pad(d.getMinutes())}`;
    }
  } catch {
    // ignore
  }
  return str.length > 20 ? str.slice(0, 16) : str;
}

export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function getClinicalExcerpt(content: string, maxChars = 120): string {
  const cleaned = (content || "")
    .replace(/---.*?---/g, "")
    .replace(/^#+.*$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars).trim()}…`;
}

export function extractCleanRootName(rawTitle: string): string {
  if (!rawTitle) return "Cours";
  const withoutExt = rawTitle.replace(/\.[^/.]+$/, "");
  const withoutParen = withoutExt.replace(/\([^)]*\)/g, "");
  const normalizedSeps = withoutParen.replace(/[_-]+/g, " ");
  const withoutLeadingNums = normalizedSeps.replace(/^[0-9]+[\s.]+/, "");
  const withoutYears = withoutLeadingNums.replace(/\b(202[0-9]|19[0-9]{2})\b/g, "");
  const cleaned = withoutYears.replace(/\s+/g, " ").trim();
  const words = cleaned.split(" ").slice(0, 8).join(" ");
  return words || "Cours";
}

export function detectSpecialtyLabel(title: string, content: string): string {
  const combined = `${title} ${content.slice(0, 2500)}`.toLowerCase();
  if (/cardio|coronaire|ecg|infarctus|p[ée]ricardite|insuffisance cardiaque|hta|troponine/i.test(combined)) {
    return "Cardiologie";
  }
  if (/an[ée]mie|h[ée]mato|ferritine|h[ée]mogramme|leuc[ée]mie|thrombop[ée]nie|biermer/i.test(combined)) {
    return "Hématologie";
  }
  if (/pneumo|asthme|bpco|embolie pulmonaire|pneumonie|tuberculose|dyspn[ée]e/i.test(combined)) {
    return "Pneumologie";
  }
  if (/neuro|avc|[ée]pilepsie|m[ée]ningite|parkinson|sclerosis/i.test(combined)) {
    return "Neurologie";
  }
  if (/infect|paludisme|vih|antibiotique|sepsis|bact[ée]rie|virus/i.test(combined)) {
    return "Infectiologie";
  }
  if (/n[ée]phro|insuffisance r[ée]nale|glom[ée]rulo|dialyse|cr[ée]atinine/i.test(combined)) {
    return "Néphrologie";
  }
  if (/anatomie|art[èe]re|nerf|plexus|muscle|os|vert[èe]bre|p[ée]ritoine/i.test(combined)) {
    return "Anatomie";
  }
  if (/pharmacol|posologie|m[ée]dicament|cytochrome|demi-vie|toxicit[ée]/i.test(combined)) {
    return "Pharmacologie";
  }
  if (/gastro|h[ée]pat|cirrhose|ulc[èe]re|pancr[ée]atite|ict[èe]re/i.test(combined)) {
    return "Hépato-Gastro";
  }
  if (/endocrino|diab[èe]te|thyro[ïi]de|cortisol|hypophyse/i.test(combined)) {
    return "Endocrinologie";
  }
  if (/p[ée]diatr|nourrisson|nouveau-n[ée]|vaccination/i.test(combined)) {
    return "Pédiatrie";
  }
  if (/gyn[ée]co|obst[ée]trique|grossesse|pr[ée]-[ée]clampsie|accouchement/i.test(combined)) {
    return "Gynéco-Obstétrique";
  }
  return "Médecine";
}

/**
 * Formate proprement la seconde proposition d'un Jumelage sans jamais corrompre
 * les acronymes médicaux (VGM, ECG, VIH, HbS, TDM, IRM, Na+, etc.).
 */
export function formatJumelageSecondClause(statementTwo: string): string {
  const raw = (statementTwo || "").trim();
  if (!raw) return "";
  const startsWithAcronym = /^[A-ZÀ-Ÿ]{2,}\b|^(?:Hb|Na|Ca|Pa|Sa|Fe|Ig|Ph|pH)[A-Z0-9+-]?/.test(raw);
  const cased =
    startsWithAcronym || raw.length <= 1
      ? raw
      : `${raw.charAt(0).toLowerCase()}${raw.slice(1)}`;
  return /[.!?]$/.test(cased) ? cased : `${cased}.`;
}

export function getEffectiveCorrectLetters(q: QuizQuestion): OptionLetter[] {
  return q.correctLetters && q.correctLetters.length > 0
    ? q.correctLetters
    : [q.correctLetter];
}

export function getEffectivePickedLetters(ans?: UserQuestionAnswerState): OptionLetter[] {
  if (!ans) return [];
  if (Array.isArray(ans.pickedLetters) && ans.pickedLetters.length > 0) {
    return ans.pickedLetters;
  }
  return ans.picked ? [ans.picked] : [];
}

/**
 * Autorise la sélection multiple pour tout Complément multiple ET pour tout Cas clinique
 * possédant plusieurs bonnes réponses (élimine les cas cliniques multi-réponses insolubles !).
 */
export function isMultiSelectArchetype(q: QuizQuestion): boolean {
  if (q.matchingColumns || q.groupageStatements || q.jumelageData) return false;
  if (q.archetype === "complement_multiple" || q.archetype === "election_censure") return true;
  if (q.archetype === "cas_clinique" && q.correctLetters && q.correctLetters.length > 1) return true;
  return false;
}

/**
 * Source de vérité unique pour le verrouillage des tiroirs progressifs
 * (partagée entre rendu, clics, raccourcis clavier, grille et Cmd+K).
 */
export function isLockedProgressiveStep(
  questions: QuizQuestion[],
  idx: number,
  userAnswers: Record<string, UserQuestionAnswerState> | undefined,
  examMode: boolean
): boolean {
  const q = questions[idx];
  if (!q || examMode) return false;
  if (q.clinicalCase?.mode !== "progressif" || q.clinicalCase.stepIndex <= 1) return false;
  const prevStep = questions.find(
    (pq) =>
      pq.clinicalCase?.caseId === q.clinicalCase?.caseId &&
      pq.clinicalCase.stepIndex === q.clinicalCase.stepIndex - 1
  );
  if (!prevStep) return false;
  return !userAnswers?.[prevStep.id]?.validated;
}

/**
 * Récupère la vignette clinique initiale d'un dossier progressif (depuis l'étape 1 si absente de l'étape N).
 */
export function resolveCaseInitialVignette(
  questions: QuizQuestion[],
  q: QuizQuestion
): string | undefined {
  if (q.clinicalCase?.initialVignette) return q.clinicalCase.initialVignette;
  if (!q.clinicalCase?.caseId) return undefined;
  const step1 = questions.find(
    (item) =>
      item.clinicalCase?.caseId === q.clinicalCase?.caseId &&
      Boolean(item.clinicalCase?.initialVignette)
  );
  return step1?.clinicalCase?.initialVignette;
}

export function computeSeriesStats(series: QuizSeriesSession) {
  const total = series.questions.length;
  const answers = series.userAnswers || {};
  let answered = 0;
  let exact = 0;
  let partial = 0;
  let wrong = 0;
  let pointsSum = 0;

  for (const q of series.questions) {
    const a = answers[q.id];
    if (a?.validated) {
      answered++;
      const pts =
        typeof a.discordanceScore === "number"
          ? a.discordanceScore
          : a.isCorrect
          ? 1
          : 0;
      pointsSum += pts;
      if (a.isCorrect || pts >= 1) exact++;
      else if (pts > 0) partial++;
      else wrong++;
    }
  }

  const accuracy = answered > 0 ? Math.round((pointsSum / answered) * 100) : 0;
  const scoreOutOf20 = total > 0 ? Number(((pointsSum / total) * 20).toFixed(1)) : 0;
  const progressPct = total > 0 ? Math.round((answered / total) * 100) : 0;

  return {
    total,
    answered,
    exact,
    partial,
    wrong,
    unanswered: Math.max(0, total - answered),
    pointsSum: Number(pointsSum.toFixed(1)),
    accuracy,
    scoreOutOf20,
    progressPct,
  };
}

/**
 * Découpe un cours sans couper au milieu d'une phrase ou d'un tableau,
 * et conserve un préfixe fixe quand le cours <= 26 000 caractères (Prompt Caching 100 % efficace).
 */
export function sliceCourseSafely(
  content: string,
  batchIndex: number,
  totalBatches: number,
  windowSize = 26000
): string {
  const text = (content || "").trim();
  if (text.length <= windowSize || totalBatches <= 1) {
    return text.slice(0, windowSize);
  }
  const maxStart = Math.max(0, text.length - windowSize);
  let start = Math.round((maxStart * batchIndex) / Math.max(1, totalBatches - 1));
  if (start > 0) {
    const nl = text.indexOf("\n", start);
    if (nl !== -1 && nl - start < 300) start = nl + 1;
  }
  let end = Math.min(text.length, start + windowSize);
  if (end < text.length) {
    const lastNl = text.lastIndexOf("\n", end);
    if (lastNl > start + windowSize * 0.85) end = lastNl;
  }
  return text.slice(start, end).trim();
}

/**
 * Planifie les formats d'une série en gérant proprement :
 * 1) Les poids d'annale (qu'ils soient en 0..100 OU en 0..1 décimaux, avec alias choix_multiple/complement_multiple)
 * 2) L'entrelacement équilibré entre lots (jamais toutes les associations coupées à la fin)
 * 3) Les cas cliniques progressifs regroupés en blocs contigus indivisibles de 4–5 étapes !
 */
export function resolveScheduledDocimologicalFormats(params: {
  targetCount: number;
  mode: StudioMode;
  selectedFormats: QuestionArchetype[];
  clinicalCaseMode: "isole" | "progressif";
  useAnnaleCalibration: boolean;
  professorStyle: ProfessorStyleProfile | null;
}): {
  docFormats: DocimologicalFormat[];
  archetypes: QuestionArchetype[];
} {
  const { targetCount, mode, selectedFormats, clinicalCaseMode, useAnnaleCalibration, professorStyle } = params;

  // 1. Calibrage sur annale avec poids réels
  if (useAnnaleCalibration && professorStyle?.formatWeights) {
    const w = professorStyle.formatWeights;
    const candidates: Array<{ fmt: DocimologicalFormat; weight: number }> = [
      { fmt: "election", weight: Number(w.election || 0) },
      { fmt: "censure", weight: Number(w.censure || 0) },
      { fmt: "choix_multiple", weight: Number(w.complement_multiple ?? w.choix_multiple ?? 0) },
      { fmt: "groupage", weight: Number(w.groupage || 0) },
      { fmt: "jumelage", weight: Number(w.jumelage || 0) },
      { fmt: "association", weight: Number(w.association || 0) },
      { fmt: "cas_clinique", weight: Number(w.cas_clinique || 0) },
    ];
    const rawEntries = candidates.filter((e) => Number.isFinite(e.weight) && e.weight > 0);

    const totalWeight = rawEntries.reduce((acc, e) => acc + e.weight, 0);
    if (totalWeight > 0) {
      // Distribution proportionnelle exacte (Largest Remainder Method — fonctionne pour 0..100 ET 0..1 !)
      const exactQuotas = rawEntries.map((e) => {
        const raw = (e.weight / totalWeight) * targetCount;
        return { fmt: e.fmt, count: Math.floor(raw), rem: raw - Math.floor(raw) };
      });
      let assigned = exactQuotas.reduce((acc, q) => acc + q.count, 0);
      exactQuotas.sort((a, b) => b.rem - a.rem);
      for (let i = 0; assigned < targetCount && i < exactQuotas.length; i++, assigned++) {
        exactQuotas[i].count++;
      }

      // Entrelacer les formats non-progressifs + garder les cas cliniques progressifs contigus
      const clinicalItem = exactQuotas.find((q) => q.fmt === "cas_clinique");
      const clinicalCount = clinicalItem ? clinicalItem.count : 0;
      const others = exactQuotas
        .filter((q) => q.fmt !== "cas_clinique" && q.count > 0)
        .map((q) => ({ ...q }));

      const docFormats: DocimologicalFormat[] = [];
      let safety = 0;
      while (others.some((o) => o.count > 0) && safety < targetCount * 4) {
        safety++;
        for (const o of others) {
          if (o.count > 0) {
            docFormats.push(o.fmt);
            o.count--;
          }
        }
      }
      for (let c = 0; c < clinicalCount; c++) {
        docFormats.push("cas_clinique");
      }

      if (docFormats.length > 0) {
        const trimmed = docFormats.slice(0, targetCount);
        const archetypes = Array.from(new Set(trimmed.map((f) => FORMAT_TO_ARCHETYPE[f])));
        return { docFormats: trimmed, archetypes };
      }
    }
  }

  // 2. Sélection manuelle explicite de l'étudiant
  if (selectedFormats.length > 0) {
    const mapped = selectedFormats.map((a) => ARCHETYPE_TO_FORMAT[a]);
    const hasProgressiveCase = mapped.includes("cas_clinique") && clinicalCaseMode === "progressif";
    if (hasProgressiveCase && mapped.length === 1) {
      return {
        docFormats: Array.from({ length: targetCount }, () => "cas_clinique" as DocimologicalFormat),
        archetypes: ["cas_clinique"],
      };
    }
    if (hasProgressiveCase && targetCount >= 5) {
      // Réserver un bloc contigu de 4 ou 5 étapes pour le dossier progressif au lieu de l'éclater
      const caseSteps = Math.min(5, Math.max(4, Math.floor(targetCount / mapped.length)));
      const nonCase = mapped.filter((f) => f !== "cas_clinique");
      const docFormats: DocimologicalFormat[] = [];
      for (let i = 0; i < targetCount - caseSteps; i++) {
        docFormats.push(nonCase[i % nonCase.length]);
      }
      for (let c = 0; c < caseSteps; c++) {
        docFormats.push("cas_clinique");
      }
      return { docFormats, archetypes: [...selectedFormats] };
    }

    const docFormats: DocimologicalFormat[] = Array.from(
      { length: targetCount },
      (_, idx) => mapped[idx % mapped.length]
    );
    return { docFormats, archetypes: [...selectedFormats] };
  }

  // 3. Automatique équilibré selon le mode
  const isExam = mode === "concours" || mode === "faculte";
  const autoPool: DocimologicalFormat[] = isExam
    ? ["election", "censure", "choix_multiple", "groupage", "jumelage", "association"]
    : ["election", "censure", "choix_multiple", "groupage", "jumelage"];

  const includeCaseBlock = isExam && targetCount >= 10;
  const caseSteps = includeCaseBlock ? (targetCount >= 20 ? 5 : 4) : 0;
  const docFormats: DocimologicalFormat[] = [];
  for (let i = 0; i < targetCount - caseSteps; i++) {
    docFormats.push(autoPool[i % autoPool.length]);
  }
  for (let c = 0; c < caseSteps; c++) {
    docFormats.push("cas_clinique");
  }
  const archetypes = Array.from(new Set(docFormats.map((f) => FORMAT_TO_ARCHETYPE[f])));
  return { docFormats, archetypes };
}

/**
 * Découpe le plan de formats en lots de 8 QCM maximum en gardant chaque dossier clinique progressif
 * dans un SEUL lot indivisible (jamais coupé en deux entre le lot 1 et le lot 2 !).
 */
export function partitionFormatsIntoBatches(
  docFormats: DocimologicalFormat[],
  maxBatchSize = 8
): DocimologicalFormat[][] {
  const batches: DocimologicalFormat[][] = [];
  let i = 0;
  while (i < docFormats.length) {
    if (docFormats[i] === "cas_clinique") {
      let j = i;
      while (j < docFormats.length && docFormats[j] === "cas_clinique" && j - i < 6) {
        j++;
      }
      batches.push(docFormats.slice(i, j));
      i = j;
      continue;
    }
    let j = i;
    while (j < docFormats.length && docFormats[j] !== "cas_clinique" && j - i < maxBatchSize) {
      j++;
    }
    batches.push(docFormats.slice(i, j));
    i = j;
  }
  return batches;
}

export function mapNormalizedToQuizQuestions(
  validated: NormalizedQcmQuestion[],
  seriesId: string,
  startIndex: number,
  tier: CognitiveTier,
  fallbackConcept: string,
  chapterIndex?: number
): QuizQuestion[] {
  return validated.map((vq, idx) => {
    const archetype = FORMAT_TO_ARCHETYPE[vq.format] || "election";
    const opts = vq.options.slice(0, 5).map((o, oi) => ({
      letter: LETTERS[oi],
      text: o.text,
      rationale: o.detailedWhy,
    }));
    while (opts.length < 5) {
      opts.push({
        letter: LETTERS[opts.length],
        text: `Proposition complémentaire ${opts.length + 1}`,
        rationale: "Distracteur complémentaire.",
      });
    }

    const correctLetters: OptionLetter[] = vq.options
      .map((o, oi) => (o.isCorrectSelection ? LETTERS[oi] : null))
      .filter((l): l is OptionLetter => Boolean(l));
    const effectiveCorrectLetters: OptionLetter[] =
      correctLetters.length > 0 ? correctLetters : ["A"];

    const groupageStatements: GroupageStatement[] | null =
      vq.groupStatements && vq.groupStatements.length >= 4
        ? vq.groupStatements.slice(0, 5).map((gs, gi) => ({
            numeral: String(gi + 1) as GroupageStatement["numeral"],
            num: gi + 1,
            text: gs.text,
            isTrue: gs.isTrue,
          }))
        : null;

    const jumelageData = vq.jumelageStatements
      ? {
          statementOne: vq.jumelageStatements.statement1,
          connector: vq.jumelageStatements.connector || ("PARCE QUE" as const),
          statementTwo: vq.jumelageStatements.statement2,
        }
      : null;

    const matchingColumns = vq.matchingColumns
      ? vq.matchingColumns
      : vq.associationPairs && vq.associationPairs.length >= 4
      ? {
          leftColumnTitle: "Éléments cliniques (1–5)",
          rightColumnTitle: "Correspondances (A–E)",
          leftItems: vq.associationPairs.map((p, pi) => ({
            id: String(p.leftIndex || pi + 1),
            text: p.leftText,
          })),
          rightItems: vq.associationPairs.map((p, pi) => ({
            id: p.rightLetter || LETTERS[pi],
            text: p.rightText,
          })),
        }
      : null;

    return {
      id: `${seriesId}_q_${startIndex + idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
      index: startIndex + idx + 1,
      archetype,
      cognitiveTier: tier,
      stem: vq.stem,
      conceptTag: vq.conceptTag || vq.subject || fallbackConcept,
      matchingColumns,
      groupageStatements,
      jumelageData,
      clinicalCase: vq.clinicalCase ?? null,
      options: opts,
      correctLetter: effectiveCorrectLetters[0],
      correctLetters: effectiveCorrectLetters,
      globalExplanation:
        vq.globalSynthesis ||
        vq.options.map((o) => `${o.letter} : ${o.detailedWhy || ""}`).join(" "),
      sourceAnchor: vq.sourceAnchor ?? null,
      clinicalHint: vq.clinicalHint ?? null,
      pivotClues: vq.pivotClues,
      r2cUnacceptable: Boolean(vq.r2cUnacceptable),
      chapterIndex,
    };
  });
}

export function buildQuizDataForPdf(series: QuizSeriesSession): QuizData {
  const seenCaseIds = new Set<string>();
  return {
    title: `${series.courseRootTitle} — ${series.displayTitle}`,
    subject: series.courseRootTitle,
    difficultyLabel: series.isFacultyExamPreset
      ? "Épreuve Faculté (45 QCM / 60 min)"
      : series.isCompetitionLevel
      ? "Niveau Concours"
      : "Entraînement guidé",
    durationMin: series.examTimeLimitSec
      ? Math.round(series.examTimeLimitSec / 60)
      : Math.max(15, Math.round(series.questions.length * 1.5)),
    includeAnswerGrid: true,
    includeAnswerKey: true,
    questions: series.questions.map((q) => {
      const correctLetters = getEffectiveCorrectLetters(q);
      const caseId = q.clinicalCase?.caseId;
      const shouldShowInitialVignette =
        Boolean(q.clinicalCase?.initialVignette) && (!caseId || !seenCaseIds.has(caseId));
      if (caseId && shouldShowInitialVignette) seenCaseIds.add(caseId);

      return {
        question: q.stem,
        qcmType: q.archetype,
        type: q.archetype,
        isClinicalCase: Boolean(q.clinicalCase),
        clinicalCase: shouldShowInitialVignette ? q.clinicalCase?.initialVignette : undefined,
        clinicalCaseHeader: q.clinicalCase
          ? `${q.clinicalCase.mode === "progressif" ? "DOSSIER PROGRESSIF" : "CAS CLINIQUE"} — ${q.clinicalCase.caseTitle} (${q.clinicalCase.stepLabel})`
          : undefined,
        clinicalLead: q.clinicalCase?.progressiveReveal || undefined,
        matchingColumns: q.matchingColumns ?? null,
        jumelageData: q.jumelageData ?? null,
        groupageStatements: q.groupageStatements
          ? q.groupageStatements.map((gs, gi) => ({
              num: gs.num || gi + 1,
              text: gs.text,
              isTrue: gs.isTrue,
            }))
          : null,
        groupageCodeHint: q.groupageStatements
          ? "A = 1,2,3 · B = 1,3 · C = 2,4 · D = 4 seule · E = Autre choix"
          : undefined,
        options: q.options.map((o) => ({
          label: o.letter,
          text: o.text,
          isCorrect: correctLetters.includes(o.letter),
          rationale: o.rationale,
        })),
        correct: correctLetters,
        explanation: q.globalExplanation,
        optionRationales: q.options
          .filter((o) => o.rationale && o.rationale.trim().length > 4)
          .map((o) => ({ label: o.letter, text: o.rationale!.trim() })),
        sourceAnchor: q.sourceAnchor ?? null,
        r2cUnacceptable: Boolean(q.r2cUnacceptable),
      };
    }),
  };
}

export function buildChapterListForCourse(
  courseTitle: string,
  content: string,
  segmentFn: (title: string, text: string) => CourseChapterBlock[]
): CourseChapterBlock[] {
  return segmentFn(courseTitle, content);
}

/**
 * Source de vérité unique pour le volume réel généré (partagé entre le libellé du bouton CTA et useQcmGeneration).
 */
export function resolveEffectiveQuestionTarget(
  mode: StudioMode,
  requestedCount: number,
  activeChapter: CourseChapterBlock | null
): number {
  const clamped = mode === "faculte" ? 45 : Math.max(4, Math.min(50, requestedCount));
  if (mode === "entrainement" && activeChapter) {
    return Math.min(clamped, Math.max(5, activeChapter.maxQuestions));
  }
  return clamped;
}

/**
 * Normalise un titre de leçon pour regrouper les parties d'entraînement et associer les fiches de synthèse.
 */
export function normalizeLessonKey(title: string): string {
  return extractCleanRootName(title || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface LinkedSummaryPreview {
  id: string;
  title: string;
  subject: string;
  updatedAt: string;
  wordCount: number;
  matchedSectionTitle?: string;
  excerpt: string;
}

const FRENCH_STOPWORDS = new Set([
  "les", "des", "une", "pour", "dans", "avec", "sur", "par", "aux", "est", "sont",
  "cours", "fiche", "synthese", "resume", "partie", "chapitre", "etude", "prise", "charge",
]);

function tokenizeLessonTitle(text: string): string[] {
  return normalizeLessonKey(text)
    .split(" ")
    .filter((w) => w.length >= 3 && !FRENCH_STOPWORDS.has(w));
}

/**
 * Associe une fiche de synthèse existante (localStorage / Supabase `summaries`) à une leçon.
 */
export function matchSummaryForLesson<
  T extends { id: string; title: string; subject: string; updatedAt: string; wordCount: number; htmlContent: string }
>(summaries: T[], lessonTitle: string): T | null {
  if (!summaries.length || !lessonTitle.trim()) return null;
  const lessonNorm = normalizeLessonKey(lessonTitle);
  const lessonTokens = tokenizeLessonTitle(lessonTitle);
  if (!lessonNorm) return null;

  let best: { item: T; score: number } | null = null;
  for (const s of summaries) {
    const sNorm = normalizeLessonKey(s.title);
    if (!sNorm) continue;
    if (sNorm === lessonNorm || sNorm.includes(lessonNorm) || lessonNorm.includes(sNorm)) {
      return s;
    }
    if (lessonTokens.length === 0) continue;
    const sTokens = new Set(tokenizeLessonTitle(s.title));
    let overlap = 0;
    for (const tok of lessonTokens) {
      if (sTokens.has(tok)) overlap++;
    }
    const score = overlap / Math.max(1, Math.min(lessonTokens.length, sTokens.size || 1));
    if (overlap >= 1 && score >= 0.5 && (!best || score > best.score)) {
      best = { item: s, score };
    }
  }
  return best ? best.item : null;
}

function stripMarkupToPlain(raw: string): string {
  return (raw || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<\/?(?:p|div|li|br|h[1-6]|tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#*_`>|]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Extrait d'une fiche de synthèse l'extrait le plus pertinent pour une partie précise de la leçon.
 */
export function extractPartExcerptFromSummary(
  summary: { id: string; title: string; subject: string; updatedAt: string; wordCount: number; htmlContent: string },
  partTitle?: string
): LinkedSummaryPreview {
  const raw = summary.htmlContent || "";
  const sections = raw
    .split(/(?=^#{1,3}\s+|^===\s+|<h[1-4][^>]*>)/im)
    .map((block) => block.trim())
    .filter((b) => b.length > 40);

  if (partTitle && sections.length > 1) {
    const partTokens = tokenizeLessonTitle(partTitle);
    let bestSec: { title: string; body: string; score: number } | null = null;

    for (const sec of sections) {
      const firstLineMatch = sec.match(/^(?:#{1,3}\s+|===\s*|<h[1-4][^>]*>)(.+?)(?:===|<\/h[1-4]>|\n|$)/i);
      const secHeading = firstLineMatch ? stripMarkupToPlain(firstLineMatch[1]) : "";
      const secText = stripMarkupToPlain(sec);
      const headingTokens = new Set(tokenizeLessonTitle(secHeading || secText.slice(0, 120)));
      let score = 0;
      for (const tok of partTokens) {
        if (headingTokens.has(tok)) score += 2;
        else if (secText.toLowerCase().includes(tok)) score += 1;
      }
      if (score > 0 && (!bestSec || score > bestSec.score)) {
        bestSec = { title: secHeading || partTitle, body: secText, score };
      }
    }

    if (bestSec) {
      const cleanBody = bestSec.body.replace(bestSec.title, "").trim();
      return {
        id: summary.id,
        title: summary.title,
        subject: summary.subject,
        updatedAt: summary.updatedAt,
        wordCount: summary.wordCount,
        matchedSectionTitle: bestSec.title,
        excerpt: cleanBody.length > 460 ? `${cleanBody.slice(0, 460).trim()}…` : cleanBody,
      };
    }
  }

  const fallback = stripMarkupToPlain(raw);
  return {
    id: summary.id,
    title: summary.title,
    subject: summary.subject,
    updatedAt: summary.updatedAt,
    wordCount: summary.wordCount,
    excerpt: fallback.length > 420 ? `${fallback.slice(0, 420).trim()}…` : fallback,
  };
}

/**
 * Construit les points mémo clés d'une partie à partir des QCM déjà générés / corrigés (0 crédit IA).
 */
export function buildPartMemoPoints(series: QuizSeriesSession, maxPoints = 6): Array<{
  id: string;
  concept: string;
  takeaway: string;
  sourceQuote?: string;
  wasMissed: boolean;
}> {
  const answers = series.userAnswers || {};
  const ordered = [...series.questions].sort((a, b) => {
    const aMissed = answers[a.id]?.validated && !answers[a.id]?.isCorrect ? 0 : 1;
    const bMissed = answers[b.id]?.validated && !answers[b.id]?.isCorrect ? 0 : 1;
    return aMissed - bMissed;
  });

  const seen = new Set<string>();
  const out: Array<{
    id: string;
    concept: string;
    takeaway: string;
    sourceQuote?: string;
    wasMissed: boolean;
  }> = [];

  for (const q of ordered) {
    const takeaway = (q.globalExplanation || "").trim();
    if (takeaway.length < 18) continue;
    const key = takeaway.slice(0, 48).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: q.id,
      concept: q.conceptTag && q.conceptTag !== series.courseRootTitle ? q.conceptTag : `Point Q${q.index}`,
      takeaway,
      sourceQuote: q.sourceAnchor?.exactQuote || undefined,
      wasMissed: Boolean(answers[q.id]?.validated && !answers[q.id]?.isCorrect),
    });
    if (out.length >= maxPoints) break;
  }
  return out;
}

/**
 * Remonte proprement le conteneur de défilement actif de l'application
 * (<main data-app-scroll-container="true"> dans Layout.tsx, ou window en secours).
 */
export function scrollAppToTop(behavior: ScrollBehavior = "smooth"): void {
  if (typeof document !== "undefined") {
    const scrollContainer = document.querySelector<HTMLElement>(
      '[data-app-scroll-container="true"]'
    );
    if (scrollContainer && typeof scrollContainer.scrollTo === "function") {
      scrollContainer.scrollTo({ top: 0, behavior });
      return;
    }
  }
  if (typeof window !== "undefined" && typeof window.scrollTo === "function") {
    window.scrollTo({ top: 0, behavior });
  }
}

// ============================================================================
// DOSSIERS DE CLASSEMENT (UE / MATIÈRES) & MÉLANGE SÛR POUR « REFAIRE À ZÉRO »
// ============================================================================

export const QCM_FOLDERS_STORAGE_KEY = "dawjang_qcm_folders_v1";

export function normalizeFolderKey(name: string): string {
  return (name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function loadCustomQcmFolders(): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(QCM_FOLDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      const clean = String(item || "").trim();
      const key = normalizeFolderKey(clean);
      if (clean.length >= 2 && !seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function saveCustomQcmFolders(folders: string[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    const seen = new Set<string>();
    const cleanList: string[] = [];
    for (const f of folders) {
      const clean = String(f || "").trim();
      const key = normalizeFolderKey(clean);
      if (clean.length >= 2 && !seen.has(key)) {
        seen.add(key);
        cleanList.push(clean);
      }
    }
    localStorage.setItem(QCM_FOLDERS_STORAGE_KEY, JSON.stringify(cleanList.slice(0, 60)));
  } catch {
    // ignore storage quota
  }
}

export function resolveSeriesFolderName(
  series: QuizSeriesSession,
  matchedCourseSubject?: string
): string {
  if (series.folderName && series.folderName.trim().length >= 2) {
    return series.folderName.trim();
  }
  if (series.isFsrsReviewSession || series.courseRootTitle === "Révisions ciblées du jour") {
    return "Révisions FSRS-6";
  }
  if (matchedCourseSubject && matchedCourseSubject.trim().length >= 2) {
    return matchedCourseSubject.trim();
  }
  return detectSpecialtyLabel(series.courseRootTitle || "", series.displayTitle || "");
}

/**
 * Mélange de manière sûre les propositions A–E lors d'un « Refaire à zéro »
 * (uniquement sur Élection / Censure / Complément multiple / Cas clinique sans barème fixe),
 * afin que l'étudiant révise réellement les notions et non la lettre retenue 2 minutes plus tôt.
 */
export function shuffleQuestionOptionsSafely(questions: QuizQuestion[]): QuizQuestion[] {
  return questions.map((q) => {
    if (
      q.archetype === "groupage" ||
      q.archetype === "jumelage" ||
      q.archetype === "association" ||
      q.groupageStatements ||
      q.jumelageData ||
      q.matchingColumns ||
      q.options.length < 2
    ) {
      return q;
    }

    const oldCorrect = new Set(getEffectiveCorrectLetters(q));
    const tagged = q.options.map((opt) => ({
      opt,
      wasCorrect: oldCorrect.has(opt.letter),
    }));

    // Fisher-Yates
    for (let i = tagged.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = tagged[i];
      tagged[i] = tagged[j];
      tagged[j] = tmp;
    }

    const nextOptions = tagged.map((entry, idx) => ({
      ...entry.opt,
      letter: LETTERS[idx] || entry.opt.letter,
    }));
    const nextCorrectLetters = tagged
      .map((entry, idx) => (entry.wasCorrect ? LETTERS[idx] : null))
      .filter((l): l is OptionLetter => Boolean(l));

    const safeCorrect: OptionLetter[] =
      nextCorrectLetters.length > 0 ? nextCorrectLetters : [nextOptions[0].letter];

    return {
      ...q,
      options: nextOptions,
      correctLetter: safeCorrect[0],
      correctLetters: safeCorrect,
    };
  });
}
