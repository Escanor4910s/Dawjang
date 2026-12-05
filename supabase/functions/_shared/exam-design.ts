import { EXAM_ITEM_FORMATS, type ExamItemFormat } from "./exam-validation.ts";
import type { ExamStyleSource } from "./exam-style.ts";

export interface ObservedExamQuestion {
  number: number;
  format: ExamItemFormat | "QNS";
  optionCount: number;
  inCase: boolean;
  caseKey?: string;
  stem: string;
  sourceTitle: string;
  year?: number;
  lessonId?: string;
  optionTexts?: string[];
  vignetteWords?: number;
  source?: ExamStyleSource;
  aiRecovered?: boolean;
}

export interface PlannedExamBlock {
  id: string;
  kind: "CAS_CLINIQUE" | "STANDALONE";
  lessonIds: string[];
  formats: ExamItemFormat[];
  optionCounts: number[];
  targetItemCount: number;
}

export interface ExamDesign {
  mode: "observed" | "training";
  totalQuestions: number;
  observedQuestions: number;
  caseQuestions: number;
  dossierSize: number | null;
  formatCounts: Partial<Record<ExamItemFormat, number>>;
  optionCounts: Record<number, number>;
  meanStemWords: number | null;
  blocks: PlannedExamBlock[];
  warnings: string[];
}

export const MAX_EXAM_QUESTIONS = 45;
const MAX_BLOCK_QUESTIONS = 8;

export const EXAM_FORMAT_NAMES: Record<ExamItemFormat, string> = {
  ELECTION: "élection",
  CENSURE: "censure",
  GROUPAGE: "groupage",
  JUMELAGE: "jumelage",
  ASSOCIATION: "association",
  COMPLEMENT_MULTIPLE: "complément multiple",
};

interface Shape {
  format: ExamItemFormat;
  optionCount: number;
  inCase: boolean;
  count: number;
  weight: number;
}

const TRANSVERSAL_CHAPTER_REGEX =
  /\b(?:introduction|g[ée]n[ée]ralit[ée]s?|approche|auto[- ]?anticorps|immunolog\w*|corticoth[ée]rapie|pharmacolog\w*|physiopatholog\w*|m[ée]thodolog\w*|bases?|principes?)\b/i;

export function isTransversalChapterTitle(title: string): boolean {
  return TRANSVERSAL_CHAPTER_REGEX.test(String(title || ""));
}

export function extractExamYear(value?: string | number | null): number | undefined {
  if (typeof value === "number" && Number.isInteger(value) && value >= 2000 && value <= 2099) {
    return value;
  }
  const raw = String(value || "");
  const matches = [...raw.matchAll(/(?<!\d)(20[12]\d)(?!\d)/g)].map((m) => Number(m[1]));
  if (!matches.length) return undefined;
  return Math.max(...matches);
}

function recencyWeightForYear(qYear: number | undefined, maxYear: number | null): number {
  if (maxYear === null || qYear === undefined) return 1;
  const diff = maxYear - qYear;
  if (diff <= 2) return 3;
  if (diff <= 4) return 1.5;
  return 0.5;
}

export function apportionExamCounts(weights: number[], total: number): number[] {
  if (!weights.length) return [];
  const sum = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map((weight) => total * (sum > 0 ? weight / sum : 1 / weights.length));
  const counts = exact.map(Math.floor);
  const order = exact.map((value, index) => ({ index, remainder: value - counts[index] }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  const remaining = total - counts.reduce((a, b) => a + b, 0);
  for (let i = 0; i < remaining; i++) counts[order[i].index]++;
  return counts;
}

export function plannedOptionCount(question: Pick<ObservedExamQuestion, "format" | "optionCount">): number | null {
  if (!EXAM_ITEM_FORMATS.includes(question.format as ExamItemFormat)) return null;
  if (question.format === "JUMELAGE") return 5;
  const minimum = question.format === "COMPLEMENT_MULTIPLE" ? 3 : 2;
  return Number.isInteger(question.optionCount) && question.optionCount >= minimum && question.optionCount <= 10 ? question.optionCount : null;
}

// Positions fractionnaires : un format rare est réparti dans la séquence au lieu d'être regroupé à la fin.
function interleave(entries: Array<{ shape: Shape; count: number }>): Shape[] {
  return entries
    .flatMap(({ shape, count }, index) => Array.from({ length: count }, (_, k) => ({ shape, index, position: (k + 0.5) / count })))
    .sort((a, b) => a.position - b.position || a.index - b.index)
    .map((entry) => entry.shape);
}

function balancedChunks<T>(values: T[], maxSize: number): T[][] {
  if (!values.length) return [];
  const sizes = apportionExamCounts(Array(Math.ceil(values.length / maxSize)).fill(1), values.length);
  let cursor = 0;
  return sizes.map((size) => values.slice(cursor, (cursor += size)));
}

function casesComeFirst(questions: ObservedExamQuestion[], maxYear: number | null): boolean {
  const bySource = new Map<string, ObservedExamQuestion[]>();
  for (const question of questions) bySource.set(question.sourceTitle, [...(bySource.get(question.sourceTitle) || []), question]);
  const mixedGroups = [...bySource.values()].filter(
    (group) => group.some((q) => q.inCase) && group.some((q) => !q.inCase)
  );
  const groups = mixedGroups.length > 0 ? mixedGroups : [...bySource.values()];
  const sums = { case: 0, caseWeight: 0, standalone: 0, standaloneWeight: 0 };
  for (const group of groups) {
    group.forEach((question, index) => {
      const position = group.length > 1 ? index / (group.length - 1) : 0;
      const w = recencyWeightForYear(extractExamYear(question.year) ?? extractExamYear(question.sourceTitle), maxYear);
      if (question.inCase) { sums.case += position * w; sums.caseWeight += w; } else { sums.standalone += position * w; sums.standaloneWeight += w; }
    });
  }
  return !sums.caseWeight || !sums.standaloneWeight || sums.case / sums.caseWeight <= sums.standalone / sums.standaloneWeight;
}

const describeQuestion = (question: ObservedExamQuestion) => `n° ${question.number}${question.sourceTitle ? ` de « ${question.sourceTitle} »` : ""}`;

export function createExamDesign(params: {
  lessonIds: string[];
  lessonTitles?: Record<string, string>;
  questions: ObservedExamQuestion[];
  referenceQuestionCount: number;
  hasAnnales: boolean;
  preserveRareFormats?: boolean;
  rareFormatMinQuotas?: Partial<Record<ExamItemFormat, number>>;
}): ExamDesign {
  const { lessonIds, lessonTitles, questions, referenceQuestionCount, hasAnnales, preserveRareFormats = false, rareFormatMinQuotas } = params;
  if (!lessonIds.length) throw new Error("Sélectionnez au moins un chapitre.");
  if (lessonIds.length > MAX_EXAM_QUESTIONS) throw new Error("Une session couvre au maximum 45 chapitres et 45 questions.");
  const warnings: string[] = [];
  const openQuestions = questions.filter((q) => q.format === "QNS");
  const unreadable = questions.filter((q) => q.format !== "QNS" && plannedOptionCount(q) === null);
  const usable = questions.filter((q) => plannedOptionCount(q) !== null);
  if (openQuestions.length) warnings.push(`${openQuestions.length} question(s) rédactionnelle(s) observée(s) ne sont pas simulées : seule la partie à choix multiples est reproduite, sans conversion en QCM.`);
  if (unreadable.length) warnings.push(`Choix illisibles dans la transcription pour ${unreadable.length} question(s) (${unreadable.slice(0, 5).map(describeQuestion).join(", ")}${unreadable.length > 5 ? "…" : ""}) : leur structure n’est pas reproduite.`);
  if (hasAnnales && (!usable.length || !Number.isInteger(referenceQuestionCount) || referenceQuestionCount < 1)) {
    throw new Error("Aucune structure de QCM exploitable dans les annales de cette matière : corrigez la transcription ou retirez ces annales pour un entraînement de base.");
  }

  const reference = hasAnnales ? referenceQuestionCount : 12;
  const totalQuestions = Math.max(lessonIds.length, Math.min(MAX_EXAM_QUESTIONS, reference));
  if (reference > MAX_EXAM_QUESTIONS) warnings.push(`Le sujet de référence contient ${reference} questions ; cette session est limitée explicitement à ${MAX_EXAM_QUESTIONS} questions.`);
  if (lessonIds.length > reference) warnings.push(`Le nombre de questions passe de ${reference} à ${totalQuestions} pour couvrir chaque chapitre sélectionné.`);
  if (!hasAnnales) warnings.push("Sans annale : profil d’entraînement de base (questions à réponse unique, 5 choix), non présenté comme le style d’un enseignant.");

  // Pondération de récence généralisable (active dès que le corpus couvre ≥ 2 années distinctes)
  const resolvedYears = usable.map((q) => extractExamYear(q.year) ?? extractExamYear(q.sourceTitle));
  const distinctYears = new Set(resolvedYears.filter((y): y is number => y !== undefined));
  const hasRecencySpan = distinctYears.size >= 2;
  const maxYear = hasRecencySpan ? Math.max(...distinctYears) : null;

  // Règle d'extinction (sunset OMR) des formats obsolètes : si COMPLEMENT_MULTIPLE est absent
  // des sessions récentes (≥ 2 sessions et ≥ 35 QCM récents, ou ≤ 1 bruit résiduel sur ≥ 60 QCM récents
  // avec 0 occurrence la dernière année), on le retire proprement (0 slot) au profit du format OMR à choix unique.
  let retireComplementMultiple = false;
  if (hasRecencySpan && maxYear !== null && usable.some((q) => q.format === "COMPLEMENT_MULTIPLE")) {
    const sessionMap = new Map<string, { year: number; total: number; cmCount: number }>();
    usable.forEach((q, idx) => {
      const y = resolvedYears[idx];
      if (y === undefined) return;
      const key = q.sourceTitle || `session_${y}`;
      const prev = sessionMap.get(key) || { year: y, total: 0, cmCount: 0 };
      prev.year = Math.max(prev.year, y);
      prev.total++;
      if (q.format === "COMPLEMENT_MULTIPLE") prev.cmCount++;
      sessionMap.set(key, prev);
    });
    const datedSessions = [...sessionMap.values()].sort((a, b) => b.year - a.year || b.total - a.total);
    const newestWindow: Array<{ year: number; total: number; cmCount: number }> = [];
    let newestTotal = 0;
    for (const sess of datedSessions) {
      newestWindow.push(sess);
      newestTotal += sess.total;
      if (newestWindow.length >= 2 && newestTotal >= 35) break;
    }
    const newestCm = newestWindow.reduce((sum, s) => sum + s.cmCount, 0);
    const strictZeroRecent = newestWindow.length >= 2 && newestTotal >= 35 && newestCm === 0;

    const recent3Yr = datedSessions.filter((s) => s.year >= maxYear - 3);
    const recent3YrTotal = recent3Yr.reduce((sum, s) => sum + s.total, 0);
    const recent3YrCm = recent3Yr.reduce((sum, s) => sum + s.cmCount, 0);
    const latestYearCm = datedSessions.filter((s) => s.year === maxYear).reduce((sum, s) => sum + s.cmCount, 0);
    const negligibleRecentNoise =
      recent3Yr.length >= 3 &&
      recent3YrTotal >= 60 &&
      latestYearCm === 0 &&
      recent3YrCm <= 1 &&
      recent3YrCm / recent3YrTotal < 0.015;

    if (strictZeroRecent || negligibleRecentNoise) {
      retireComplementMultiple = true;
      warnings.push(
        "Format obsolète retiré : le complément multiple n’apparaît plus dans les sessions récentes (format OMR à choix unique A–E retenu)."
      );
    }
  }

  const activeUsable = retireComplementMultiple
    ? usable.filter((q) => q.format !== "COMPLEMENT_MULTIPLE")
    : usable;

  // Unification symétrique OMR à 5 choix (A–E) : lorsque ≥ 85 % (pondéré par récence)
  // des questions ÉLECTION/CENSURE observées ont 5 options, on unifie toutes les ÉLECTION/CENSURE planifiées à 5 options.
  let ecTotalWeight = 0;
  let ecFiveWeight = 0;
  for (const question of activeUsable) {
    if (question.format !== "ELECTION" && question.format !== "CENSURE") continue;
    const w = recencyWeightForYear(extractExamYear(question.year) ?? extractExamYear(question.sourceTitle), maxYear);
    ecTotalWeight += w;
    if (plannedOptionCount(question) === 5) ecFiveWeight += w;
  }
  const unifyElectionCensureToFive = ecTotalWeight > 0 && ecFiveWeight / ecTotalWeight >= 0.85;

  const shapeMap = new Map<string, Shape>();
  for (const question of activeUsable) {
    const rawOptCount = plannedOptionCount(question)!;
    const optionCount =
      unifyElectionCensureToFive && (question.format === "ELECTION" || question.format === "CENSURE")
        ? 5
        : rawOptCount;
    const w = recencyWeightForYear(extractExamYear(question.year) ?? extractExamYear(question.sourceTitle), maxYear);
    const key = `${question.format}:${optionCount}:${question.inCase}`;
    const shape = shapeMap.get(key);
    if (shape) {
      shape.count++;
      shape.weight += w;
    } else {
      shapeMap.set(key, {
        format: question.format as ExamItemFormat,
        optionCount,
        inCase: question.inCase,
        count: 1,
        weight: w,
      });
    }
  }
  if (!shapeMap.size) shapeMap.set("default", { format: "ELECTION", optionCount: 5, inCase: false, count: 1, weight: 1 });
  const shapes = [...shapeMap.values()].sort((a, b) => b.weight - a.weight || b.count - a.count);
  const counts = apportionExamCounts(shapes.map((shape) => shape.weight), totalQuestions);
  if (preserveRareFormats && totalQuestions >= 4) {
    const protectedFormats = new Set<ExamItemFormat>();
    const rescuedLabels: string[] = [];
    const totalUsable = activeUsable.length;
    const uniqueFormats: ExamItemFormat[] = [];
    for (const shape of shapes) {
      if (!uniqueFormats.includes(shape.format)) uniqueFormats.push(shape.format);
    }
    for (const fmt of uniqueFormats) {
      if (retireComplementMultiple && fmt === "COMPLEMENT_MULTIPLE") continue;
      const explicitQuota = rareFormatMinQuotas?.[fmt];
      const obsFmtTotal = shapes.reduce((sum, sh) => (sh.format === fmt ? sum + sh.count : sum), 0);
      // Garde-fou anti-bruit : un unique item isolé sur un corpus >= 40 QCM (ou < 2 % avec 1 seule occurrence)
      // relève généralement d'un bruit de parseur et ne doit pas polluer l'examen avec un format fantôme.
      const isSingleItemNoise =
        obsFmtTotal <= 1 &&
        totalUsable >= 40 &&
        !(explicitQuota !== undefined && explicitQuota >= 2);
      const isSubTwoPercentNoise =
        totalUsable >= 50 &&
        obsFmtTotal / totalUsable < 0.02 &&
        obsFmtTotal < 2 &&
        !(explicitQuota !== undefined && explicitQuota >= 2);
      if (isSingleItemNoise || isSubTwoPercentNoise) continue;

      const currentTotal = shapes.reduce((sum, sh, i) => (sh.format === fmt ? sum + counts[i] : sum), 0);
      const targetMin = explicitQuota && explicitQuota > 0
        ? Math.min(explicitQuota, Math.max(1, Math.floor(totalQuestions * 0.35)))
        : currentTotal === 0
        ? 1
        : 0;
      if (targetMin <= currentTotal) continue;
      protectedFormats.add(fmt);
      const targetShapeIdx = shapes.findIndex((sh) => sh.format === fmt);
      if (targetShapeIdx < 0) continue;
      let added = 0;
      while (
        shapes.reduce((sum, sh, i) => (sh.format === fmt ? sum + counts[i] : sum), 0) < targetMin
      ) {
        const donorIdx = counts.reduce((best, c, i) => {
          if (protectedFormats.has(shapes[i].format) || shapes[i].format === fmt) return best;
          return c > (best >= 0 ? counts[best] : 2) ? i : best;
        }, -1);
        if (donorIdx < 0 || counts[donorIdx] <= 2) break;
        counts[donorIdx]--;
        counts[targetShapeIdx]++;
        added++;
      }
      if (added > 0) {
        const finalFmtTotal = shapes.reduce((sum, sh, i) => (sh.format === fmt ? sum + counts[i] : sum), 0);
        rescuedLabels.push(`${EXAM_FORMAT_NAMES[fmt]} (×${obsFmtTotal} observé, quota ${finalFmtTotal} inclus)`);
      }
    }
    if (rescuedLabels.length) {
      warnings.push(
        `Cas rare(s) intégré(s) dans l’examen blanc selon leur quota observé : ${rescuedLabels.join(", ")}.`
      );
    }
  }
  const dropped = shapes.filter((_, index) => counts[index] === 0);
  if (dropped.length) {
    warnings.push(`Structures trop rares pour ${totalQuestions} questions, non reproduites : ${dropped.map((shape) => `${EXAM_FORMAT_NAMES[shape.format]} à ${shape.optionCount} choix${shape.inCase ? " en dossier" : ""} (×${shape.count})`).join(", ")}.`);
  }
  const weighted = shapes.map((shape, index) => ({ shape, count: counts[index] })).filter((entry) => entry.count > 0);
  const caseSequence = interleave(weighted.filter((entry) => entry.shape.inCase));
  const standaloneSequence = interleave(weighted.filter((entry) => !entry.shape.inCase));

  const observedCases = activeUsable.filter((q) => q.inCase);
  const caseMetaByKey = new Map<string, { size: number; weight: number }>();
  for (const q of observedCases) {
    const key = q.caseKey || `${q.sourceTitle}#dossier`;
    const w = recencyWeightForYear(extractExamYear(q.year) ?? extractExamYear(q.sourceTitle), maxYear);
    const prev = caseMetaByKey.get(key);
    if (prev) {
      prev.size++;
      prev.weight = Math.max(prev.weight, w);
    } else {
      caseMetaByKey.set(key, { size: 1, weight: w });
    }
  }
  const allCaseMeta = [...caseMetaByKey.values()];
  const multiQuestionMeta = allCaseMeta.filter((entry) => entry.size >= 2);
  const effectiveCaseMeta = multiQuestionMeta.length > 0 ? multiQuestionMeta : allCaseMeta;
  let dossierSize: number | null = null;
  if (effectiveCaseMeta.length > 0) {
    const sortedMeta = [...effectiveCaseMeta].sort((a, b) => a.size - b.size);
    const totalCaseWeight = sortedMeta.reduce((sum, entry) => sum + entry.weight, 0);
    let accWeight = 0;
    let weightedMedian = sortedMeta[0].size;
    for (const entry of sortedMeta) {
      accWeight += entry.weight;
      if (accWeight >= totalCaseWeight / 2) {
        weightedMedian = entry.size;
        break;
      }
    }
    const weightedMean = Math.round(
      sortedMeta.reduce((sum, entry) => sum + entry.size * entry.weight, 0) / Math.max(1e-6, totalCaseWeight)
    );
    dossierSize = Math.min(MAX_BLOCK_QUESTIONS, Math.max(1, Math.max(weightedMedian, weightedMean)));
  }

  // Routage intelligent chapitres → blocs (pathologies cliniques en priorité dans CAS_CLINIQUE,
  // chapitres transversaux / fondamentaux préférentiellement en STANDALONE pour éviter les dossiers "caméléons").
  const pathologyIndices: number[] = [];
  const transversalIndices: number[] = [];
  lessonIds.forEach((lessonId, idx) => {
    const title = lessonTitles?.[lessonId] || "";
    if (title && isTransversalChapterTitle(title)) transversalIndices.push(idx);
    else pathologyIndices.push(idx);
  });
  const transversalSet = new Set(transversalIndices);

  const lessonDossiers: Shape[][][] = lessonIds.map(() => []);
  const lessonStandalone: Shape[][] = lessonIds.map(() => []);
  let splitDossiers = false;

  if (caseSequence.length === 0) {
    const standaloneQuotas = apportionExamCounts(lessonIds.map(() => 1), standaloneSequence.length);
    let sCursor = 0;
    standaloneQuotas.forEach((count, idx) => {
      lessonStandalone[idx] = standaloneSequence.slice(sCursor, (sCursor += count));
    });
  } else {
    const targetChunkSize = Math.min(MAX_BLOCK_QUESTIONS, Math.max(1, dossierSize || 1));
    const canKeepAllTransversalStandalone =
      pathologyIndices.length > 0 && standaloneSequence.length >= transversalIndices.length;
    const caseCandidateIndices = canKeepAllTransversalStandalone
      ? pathologyIndices
      : [...pathologyIndices, ...transversalIndices];
    const minCaseLessons = Math.max(
      1,
      lessonIds.length - standaloneSequence.length
    );
    const rawDossiers = balancedChunks(caseSequence, targetChunkSize);

    if (minCaseLessons <= rawDossiers.length) {
      // Chaque dossier reste entier (taille réaliste ~dossierSize) sans scission artificielle.
      rawDossiers.forEach((dossier, idx) => {
        const targetLessonIdx = caseCandidateIndices[idx % caseCandidateIndices.length];
        lessonDossiers[targetLessonIdx].push(dossier);
      });
    } else {
      // Plus de chapitres à couvrir en dossier que de dossiers entiers disponibles :
      // priorité absolue aux pathologies cliniques avant d'éventuels chapitres transversaux.
      splitDossiers = true;
      const targetIndices = [...pathologyIndices, ...transversalIndices].slice(0, minCaseLessons);
      const caseQuotas = apportionExamCounts(Array(targetIndices.length).fill(1), caseSequence.length);
      let cCursor = 0;
      caseQuotas.forEach((count, pos) => {
        const slice = caseSequence.slice(cCursor, (cCursor += count));
        const targetLessonIdx = targetIndices[pos];
        for (const chunk of balancedChunks(slice, MAX_BLOCK_QUESTIONS)) {
          lessonDossiers[targetLessonIdx].push(chunk);
        }
      });
    }

    // Distribue les questions indépendantes en priorité aux chapitres transversaux et aux chapitres sans dossier,
    // puis équilibre la charge totale par chapitre.
    const lessonLoads = lessonIds.map((_, idx) =>
      lessonDossiers[idx].reduce((sum, dossier) => sum + dossier.length, 0)
    );
    const standaloneCounts = lessonIds.map(() => 0);
    let leftStandalone = standaloneSequence.length;
    const standalonePriorityOrder = [...transversalIndices, ...pathologyIndices];
    for (const idx of standalonePriorityOrder) {
      if (leftStandalone <= 0) break;
      if (lessonLoads[idx] === 0) {
        standaloneCounts[idx]++;
        lessonLoads[idx]++;
        leftStandalone--;
      }
    }
    while (leftStandalone > 0) {
      const lightest = standalonePriorityOrder.reduce((best, idx) => {
        if (lessonLoads[idx] < lessonLoads[best]) return idx;
        if (lessonLoads[idx] === lessonLoads[best] && transversalSet.has(idx) && !transversalSet.has(best)) return idx;
        return best;
      }, standalonePriorityOrder[0]);
      standaloneCounts[lightest]++;
      lessonLoads[lightest]++;
      leftStandalone--;
    }
    let sCursor = 0;
    standaloneCounts.forEach((count, idx) => {
      lessonStandalone[idx] = standaloneSequence.slice(sCursor, (sCursor += count));
    });
  }
  if (splitDossiers) warnings.push(`Trop de chapitres pour des dossiers de ${dossierSize} questions : certains dossiers sont scindés pour rester dans un seul chapitre.`);

  const caseBlocks: Array<Omit<PlannedExamBlock, "id">> = [];
  const standaloneBlocks: Array<Omit<PlannedExamBlock, "id">> = [];
  const toBlock = (kind: PlannedExamBlock["kind"], lessonId: string, items: Shape[]) => ({
    kind,
    lessonIds: [lessonId],
    formats: items.map((item) => item.format),
    optionCounts: items.map((item) => item.optionCount),
    targetItemCount: items.length,
  });
  lessonIds.forEach((lessonId, index) => {
    for (const dossier of lessonDossiers[index]) caseBlocks.push(toBlock("CAS_CLINIQUE", lessonId, dossier));
    for (const chunk of balancedChunks(lessonStandalone[index], MAX_BLOCK_QUESTIONS)) standaloneBlocks.push(toBlock("STANDALONE", lessonId, chunk));
  });
  const ordered = casesComeFirst(activeUsable, maxYear) ? [...caseBlocks, ...standaloneBlocks] : [...standaloneBlocks, ...caseBlocks];
  const blocks = ordered.map((block, index) => ({ id: `plan_${index + 1}`, ...block }));

  const formatCounts: ExamDesign["formatCounts"] = {};
  const optionCounts: ExamDesign["optionCounts"] = {};
  for (const block of blocks) {
    block.formats.forEach((format, index) => {
      formatCounts[format] = (formatCounts[format] || 0) + 1;
      optionCounts[block.optionCounts[index]] = (optionCounts[block.optionCounts[index]] || 0) + 1;
    });
  }
  const stems = usable.map((q) => q.stem.trim()).filter(Boolean);
  return {
    mode: hasAnnales ? "observed" : "training",
    totalQuestions,
    observedQuestions: questions.length,
    caseQuestions: caseSequence.length,
    dossierSize,
    formatCounts,
    optionCounts,
    meanStemWords: stems.length ? Math.round(stems.reduce((sum, stem) => sum + stem.split(/\s+/).length, 0) / stems.length) : null,
    blocks,
    warnings,
  };
}

export function examDisciplineDirectives(subject: string): string {
  const normalized = subject.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const common = `Discipline évaluée : ${subject}. Le cours définit les notions et le vocabulaire ; n’importe aucun contexte d’une autre matière. Un dossier peut être un exercice, un document, une situation pratique ou un cas clinique selon les sources.`;
  if (/mathem|physique|chimie|statistique|informatique|ingenier|econometr/.test(normalized)) {
    return `${common}\nPréserve les formules, symboles, unités, domaines de définition et hypothèses. Recalcule les résultats ; les distracteurs peuvent être des valeurs ou expressions courtes. Ne crée pas de patient ni de diagnostic sans source explicite.`;
  }
  if (/droit|jurid|jurisprud/.test(normalized)) {
    return `${common}\nPrécise le cadre juridique, les conditions, les exceptions et la date lorsque le cours les donne. N’invente aucun article, arrêt ou règle et ne transpose pas une règle entre juridictions. Un cas pratique porte sur les faits et leur qualification juridique.`;
  }
  if (/histoire|geograph|philosoph|lettre|langue|litter|sociolog|linguist/.test(normalized)) {
    return `${common}\nDistingue les faits, les interprétations et les thèses attribuées. Préserve les auteurs, dates et nuances du document. N’impose pas une réponse unique lorsqu’il existe plusieurs lectures défendables ; refuse l’item ambigu.`;
  }
  if (/medec|sante|clinique|cardiolog|hematolog|pneumolog|neurolog|nephrolog|traumatolog|rhumatolog|infectiolog|dermatolog|endocrinolog|immunolog|orthoped|pediatr|chirurg|anatom|pharm|urgence|obstet/.test(normalized)) {
    return `${common}\nPour les questions de santé, respecte les critères, seuils, mécanismes et indications du cours ; ne transforme pas une donnée absente en diagnostic certain. Les cas cliniques ne sont utilisés que si le plan en prévoit.`;
  }
  return `${common}\nConserve les notations, conventions et hypothèses propres à cette matière. Appuie chaque réponse sur le cours et signale toute interprétation non tranchée par les sources.`;
}
