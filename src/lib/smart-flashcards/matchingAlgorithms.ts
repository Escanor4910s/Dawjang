// src/lib/smart-flashcards/matchingAlgorithms.ts
// Sattolo derangement, Fisher-Yates déterministe, Levenshtein adaptatif & évaluateurs

import type {
  SmartMcqData,
  SmartOpenCriterion,
} from "./types";

export function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seedStr: string): () => number {
  let state = hashSeed(seedStr) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], seedStr: string): T[] {
  const arr = [...items];
  const rand = createPrng(seedStr);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sattoloDerange<T>(items: readonly T[], seedStr: string): T[] {
  const arr = [...items];
  if (arr.length <= 1) return arr;
  const rand = createPrng(seedStr);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const FRENCH_LEADING_ARTICLES =
  /^(?:l'|d'|le |la |les |un |une |des |du |de la |de l'|au |aux )/i;

export function normalizeAcademicText(raw: string): string {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'`´]/g, "'")
    .replace(/\s*%\s*/g, "%")
    .replace(/[,;:!?()[\]«»"]/g, " ")
    .replace(/\s*[-–—/]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function stripFrenchArticle(normalized: string): string {
  return normalized.replace(FRENCH_LEADING_ARTICLES, "").trim();
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

export interface ClozeEvaluationResult {
  isMatch: boolean;
  isFuzzyAccepted: boolean;
  matchedTarget: string;
}

export function evaluateClozeInput(
  userInput: string,
  expectedTerm: string,
  acceptedAliases: string[] = [],
  fuzzyEnabled = true
): ClozeEvaluationResult {
  const normInput = normalizeAcademicText(userInput);
  const strippedInput = stripFrenchArticle(normInput);
  if (!strippedInput) {
    return { isMatch: false, isFuzzyAccepted: false, matchedTarget: expectedTerm };
  }

  const candidates = [expectedTerm, ...acceptedAliases].filter(Boolean);
  const inputDigits = strippedInput.replace(/[^0-9.,]/g, "");

  for (const candidate of candidates) {
    const normCand = normalizeAcademicText(candidate);
    const strippedCand = stripFrenchArticle(normCand);
    if (!strippedCand) continue;

    if (normInput === normCand || strippedInput === strippedCand) {
      return { isMatch: true, isFuzzyAccepted: false, matchedTarget: candidate };
    }

    if (
      strippedInput.length >= 4 &&
      (strippedInput + "s" === strippedCand ||
        strippedCand + "s" === strippedInput ||
        strippedInput + "x" === strippedCand ||
        strippedCand + "x" === strippedInput)
    ) {
      return { isMatch: true, isFuzzyAccepted: true, matchedTarget: candidate };
    }

    if (!fuzzyEnabled) continue;

    const candDigits = strippedCand.replace(/[^0-9.,]/g, "");
    if (candDigits !== inputDigits) continue;

    const maxLen = Math.max(strippedInput.length, strippedCand.length);
    const maxAllowedDist = maxLen >= 11 ? 2 : maxLen >= 5 ? 1 : 0;
    if (maxAllowedDist > 0) {
      const dist = levenshteinDistance(strippedInput, strippedCand);
      if (dist <= maxAllowedDist) {
        return { isMatch: true, isFuzzyAccepted: true, matchedTarget: candidate };
      }
    }
  }

  return { isMatch: false, isFuzzyAccepted: false, matchedTarget: expectedTerm };
}

export interface McqEvaluationResult {
  isExact: boolean;
  correctPickedCount: number;
  expectedCount: number;
  falsePositivesCount: number;
}

export function evaluateMcqSelection(
  pickedIds: Array<"A" | "B" | "C" | "D">,
  mcq: SmartMcqData
): McqEvaluationResult {
  const expectedSet = new Set(mcq.targetIds);
  const pickedSet = new Set(pickedIds);

  let correctPickedCount = 0;
  let falsePositivesCount = 0;

  for (const id of pickedSet) {
    if (expectedSet.has(id)) correctPickedCount += 1;
    else falsePositivesCount += 1;
  }

  const isExact =
    falsePositivesCount === 0 &&
    correctPickedCount === expectedSet.size &&
    expectedSet.size > 0;

  return {
    isExact,
    correctPickedCount,
    expectedCount: expectedSet.size,
    falsePositivesCount,
  };
}

export interface OpenCriterionMatch {
  id: string;
  label: string;
  matched: boolean;
  matchedKeyword?: string;
}

export interface OpenAnswerEvaluation {
  status: "correct" | "partial" | "incorrect";
  matchedCount: number;
  totalCriteria: number;
  criteriaResults: OpenCriterionMatch[];
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsKeywordWithBoundary(normalizedText: string, keyword: string): boolean {
  const normKw = stripFrenchArticle(normalizeAcademicText(keyword));
  if (!normKw) return false;

  if (normKw.length <= 3) {
    const regex = new RegExp(`(?:^|\\s)${escapeRegExp(normKw)}(?:$|\\s)`);
    return regex.test(normalizedText);
  }

  const exactRegex = new RegExp(`(?:^|\\s)${escapeRegExp(normKw)}`);
  if (exactRegex.test(normalizedText)) return true;

  if (!normKw.includes(" ") && normKw.length >= 6) {
    const words = normalizedText.split(" ");
    for (const w of words) {
      if (Math.abs(w.length - normKw.length) <= 1 && levenshteinDistance(w, normKw) <= 1) {
        return true;
      }
    }
  }
  return false;
}

export function evaluateOpenAnswer(
  userText: string,
  criteria: SmartOpenCriterion[],
  fallbackKeywords: string[]
): OpenAnswerEvaluation {
  const normalized = normalizeAcademicText(userText);
  const activeCriteria: SmartOpenCriterion[] =
    criteria.length > 0
      ? criteria
      : fallbackKeywords.slice(0, 3).map((kw, i) => ({
          id: `kw-${i + 1}`,
          label: `Notion attendue : ${kw}`,
          keywords: [kw],
        }));

  if (activeCriteria.length === 0) {
    const hasSubstance = normalized.length >= 15;
    return {
      status: hasSubstance ? "partial" : "incorrect",
      matchedCount: hasSubstance ? 1 : 0,
      totalCriteria: 1,
      criteriaResults: [],
    };
  }

  const criteriaResults: OpenCriterionMatch[] = activeCriteria.map((crit) => {
    for (const kw of crit.keywords) {
      if (containsKeywordWithBoundary(normalized, kw)) {
        return { id: crit.id, label: crit.label, matched: true, matchedKeyword: kw };
      }
    }
    return { id: crit.id, label: crit.label, matched: false };
  });

  const matchedCount = criteriaResults.filter((r) => r.matched).length;
  const ratio = matchedCount / activeCriteria.length;

  let status: "correct" | "partial" | "incorrect" = "incorrect";
  if (ratio >= 0.75 || matchedCount === activeCriteria.length) {
    status = "correct";
  } else if (matchedCount >= 1) {
    status = "partial";
  }

  return {
    status,
    matchedCount,
    totalCriteria: activeCriteria.length,
    criteriaResults,
  };
}
