// src/lib/smart-flashcards/cardQualityBench.ts
// Banc d'essai déterministe local (coût 0 €) : évalue ancrage source, placeholders,
// intégrité structurelle et doublons sémantiques sur un deck Smart Flashcards.

import { normalizeAcademicText } from "./matchingAlgorithms";
import type { SmartCard } from "./types";

const PLACEHOLDER_REGEX =
  /\b(?:cat[eéè]gorie\s*[a-d\d]|(?:[eéè]l[eéè]ment|option|proposition|item|concept|distracteur)\s*[a-d\d]|placeholder)\b/i;

const BENCH_STOP_WORDS = new Set([
  "avec",
  "dans",
  "pour",
  "sont",
  "cette",
  "comme",
  "plus",
  "moins",
  "entre",
  "sous",
  "sans",
  "quel",
  "quelle",
  "quels",
  "quelles",
  "dont",
  "mais",
  "donc",
  "tout",
  "tous",
  "toute",
  "toutes",
  "etre",
  "avoir",
  "fait",
  "faire",
  "peut",
  "doit",
  "leur",
  "leurs",
  "cours",
  "suivant",
  "suivante",
  "suivantes",
  "parmi",
  "cochez",
  "proposition",
  "propositions",
  "exacte",
  "exactes",
  "fausse",
  "fausses",
]);

export interface SmartCardQualityReport {
  cardId: string;
  groundingScore: number; // 0 .. 1
  placeholderViolations: string[];
  structuralIssues: string[];
  score: number; // 0 .. 100
  passed: boolean;
}

export interface SmartDeckQualityReport {
  totalCards: number;
  averageScore: number; // 0 .. 100
  groundingMean: number; // 0 .. 1
  duplicatePairs: Array<[string, string]>;
  placeholderCount: number;
  structuralIssueCount: number;
  passRate: number; // 0 .. 1
  passed: boolean;
  cardReports: SmartCardQualityReport[];
}

const CLINICAL_SUBTYPE_REGEX =
  /\b(h[eé]mophilie|type|stade|grade|classe|facteur|vitamine|groupe|h[eé]patite|phase|degr[eé])\s+([A-Z0-9IVX]{1,4})\b/gi;

function tokenizeMeaningful(text: string): Set<string> {
  const out = new Set<string>();
  const raw = String(text || "");

  // Conserve les acronymes médicaux en majuscules (AVK, FA, INR, TCA, IRA, ETO, C3G, FIX, IV...)
  for (const m of raw.matchAll(/\b[A-Z][A-Z0-9]{1,5}\b/g)) {
    out.add(m[0].toLowerCase());
  }

  // Conserve les distinctions de sous-types cliniques (ex. "Hémophilie A" vs "Hémophilie B")
  for (const m of raw.matchAll(CLINICAL_SUBTYPE_REGEX)) {
    const noun = normalizeAcademicText(m[1]);
    const code = normalizeAcademicText(m[2]);
    if (noun && code) out.add(`${noun}_${code}`);
  }

  for (const w of normalizeAcademicText(raw).split(/[\s']+/).filter(Boolean)) {
    const isNumericOrThreshold = /\d/.test(w) && w.length >= 2;
    if ((w.length >= 4 && !BENCH_STOP_WORDS.has(w)) || isNumericOrThreshold) {
      out.add(w);
    }
  }
  return out;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const tok of a) {
    if (b.has(tok)) inter++;
  }
  return inter / (a.size + b.size - inter);
}

function collectPlaceholderViolations(card: SmartCard): string[] {
  const violations: string[] = [];
  const check = (label: string, val: string | null | undefined) => {
    if (val && PLACEHOLDER_REGEX.test(val)) {
      violations.push(`${label}: ${val.slice(0, 60)}`);
    }
  };

  check("prompt", card.prompt);
  check("answer", card.answer);
  if (card.mcq) {
    for (const opt of card.mcq.options) check(`mcq.${opt.id}`, opt.text);
  }
  if (card.cloze) {
    check("cloze.missingTerm", card.cloze.missingTerm);
    for (const d of card.cloze.distractors) check("cloze.distractor", d);
  }
  if (card.categorize) {
    check("categorize.categoryA", card.categorize.categoryA);
    check("categorize.categoryB", card.categorize.categoryB);
    for (const it of card.categorize.items) check("categorize.item", it.label);
  }
  if (card.matching) {
    for (const p of card.matching.pairs) {
      check("matching.left", p.left);
      check("matching.right", p.right);
    }
  }
  return violations;
}

function collectStructuralIssues(card: SmartCard): string[] {
  const issues: string[] = [];
  if (card.prompt.trim().length < 12) issues.push("prompt trop court");
  if (card.answer.trim().length < 12) issues.push("answer trop court");
  if (!card.availableModalities || card.availableModalities.length === 0) {
    issues.push("aucune modalité jouable");
  }
  if (card.mcq) {
    if (card.mcq.options.length !== 4) issues.push("mcq != 4 options");
    if (card.mcq.targetIds.length === 0 || card.mcq.targetIds.length >= 4) {
      issues.push("mcq targetIds invalides");
    }
  }
  if (card.cloze) {
    const missingNorm = normalizeAcademicText(card.cloze.missingTerm);
    const hasDupDistractor = card.cloze.distractors.some(
      (d) => normalizeAcademicText(d) === missingNorm
    );
    if (hasDupDistractor) issues.push("distracteur cloze identique à la réponse");
  }
  return issues;
}

export function evaluateSmartCardQuality(
  card: SmartCard,
  sourceText: string
): SmartCardQualityReport {
  const normSource = normalizeAcademicText(sourceText);
  const sourceTokens = tokenizeMeaningful(sourceText);
  const cardTokens = tokenizeMeaningful(
    `${card.prompt} ${card.answer} ${(card.keywords || []).join(" ")}`
  );

  let matched = 0;
  for (const tok of cardTokens) {
    if (sourceTokens.has(tok) || normSource.includes(tok)) matched++;
  }
  const tokenRatio = cardTokens.size > 0 ? matched / cardTokens.size : 0;

  const quoteNorm = card.sourceRef?.quote
    ? normalizeAcademicText(card.sourceRef.quote)
    : "";
  const quoteMatched =
    quoteNorm.length >= 12 && normSource.includes(quoteNorm);

  const groundingScore = Number(
    Math.min(1, tokenRatio + (quoteMatched ? 0.25 : 0)).toFixed(3)
  );
  const placeholderViolations = collectPlaceholderViolations(card);
  const structuralIssues = collectStructuralIssues(card);

  const rawScore =
    groundingScore * 65 +
    (placeholderViolations.length === 0 ? 20 : 0) +
    (structuralIssues.length === 0 ? 15 : 0);
  const score = Math.round(Math.max(0, Math.min(100, rawScore)));

  const passed =
    placeholderViolations.length === 0 &&
    structuralIssues.length === 0 &&
    groundingScore >= 0.3 &&
    score >= 60;

  return {
    cardId: card.id,
    groundingScore,
    placeholderViolations,
    structuralIssues,
    score,
    passed,
  };
}

export function evaluateSmartDeckQuality(
  cards: SmartCard[],
  sourceText: string
): SmartDeckQualityReport {
  if (cards.length === 0) {
    return {
      totalCards: 0,
      averageScore: 0,
      groundingMean: 0,
      duplicatePairs: [],
      placeholderCount: 0,
      structuralIssueCount: 0,
      passRate: 0,
      passed: false,
      cardReports: [],
    };
  }

  const cardReports = cards.map((c) => evaluateSmartCardQuality(c, sourceText));
  const promptTokenSets = cards.map((c) => tokenizeMeaningful(c.prompt));
  const duplicatePairs: Array<[string, string]> = [];

  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      if (jaccard(promptTokenSets[i], promptTokenSets[j]) >= 0.72) {
        duplicatePairs.push([cards[i].id, cards[j].id]);
      }
    }
  }

  const averageScore = Math.round(
    cardReports.reduce((acc, r) => acc + r.score, 0) / cardReports.length
  );
  const groundingMean = Number(
    (
      cardReports.reduce((acc, r) => acc + r.groundingScore, 0) /
      cardReports.length
    ).toFixed(3)
  );
  const placeholderCount = cardReports.reduce(
    (acc, r) => acc + r.placeholderViolations.length,
    0
  );
  const structuralIssueCount = cardReports.reduce(
    (acc, r) => acc + r.structuralIssues.length,
    0
  );
  const passedCount = cardReports.filter((r) => r.passed).length;
  const passRate = Number((passedCount / cardReports.length).toFixed(3));

  const passed =
    duplicatePairs.length === 0 &&
    placeholderCount === 0 &&
    structuralIssueCount === 0 &&
    averageScore >= 70 &&
    passRate >= 0.85;

  return {
    totalCards: cards.length,
    averageScore,
    groundingMean,
    duplicatePairs,
    placeholderCount,
    structuralIssueCount,
    passRate,
    passed,
    cardReports,
  };
}
