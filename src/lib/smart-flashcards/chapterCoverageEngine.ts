// src/lib/smart-flashcards/chapterCoverageEngine.ts
// Découpage d'un Grand Chapitre en unités atomiques (diapos / paragraphes / tableaux),
// suivi exact de couverture (0 -> 100 %), sélection ciblée des zones non couvertes et audit par session.

import type { SmartChapterSessionRecord, SmartDeckSection } from "./courseOutline";
import {
  computeReadinessScore,
  type SubPackTrackStage,
} from "./fsrsExamAndLeech";
import { normalizeAcademicText } from "./matchingAlgorithms";
import type { SmartCard, SmartCardProgress, SmartDeck } from "./types";

export type ChapterCertificationLevel = "none" | "covered" | "mastered";

/**
 * Distingue strictement la couverture du cours (100 % des blocs transformés en cartes)
 * de la maîtrise réelle en mémoire (couverture 100 % + palier FSRS-6 "mastered").
 */
export function computeChapterCertification(params: {
  coverage: Pick<ChapterCoverageState, "isFullyCovered">;
  stage: SubPackTrackStage;
}): ChapterCertificationLevel {
  if (!params.coverage.isFullyCovered) return "none";
  return params.stage === "mastered" ? "mastered" : "covered";
}

export interface ChapterCoverageUnit {
  id: string; // Stable : ex. "chap-1::u1"
  index: number;
  label: string; // Ex. "Diapo 2", "p. 3 · Physiopathologie", "Bloc 4"
  content: string; // Texte verbatim exact de cette unité
  wordCount: number;
  pageNumber: number | null;
}

export interface ChapterCoverageState {
  chapterId: string;
  units: ChapterCoverageUnit[];
  coveredUnitIds: string[];
  uncoveredUnits: ChapterCoverageUnit[];
  coveredCount: number;
  totalUnits: number;
  coveragePct: number; // 0 .. 100
  isFullyCovered: boolean; // Déclenche la pastille de vérification
  cardCountByUnitId: Record<string, number>;
}

export interface SessionCoveragePlan {
  mode: "coverage_sweep" | "post_verified_deepening";
  targetUnits: ChapterCoverageUnit[];
  scopedContentForAi: string;
  projectedCoveragePct: number;
  willCompleteChapter: boolean;
}

export interface UnitCoverageAuditItem {
  unit: ChapterCoverageUnit;
  cardCount: number;
  sessionNumbers: number[]; // Ex. [1] ou [1, 3] si approfondie plus tard
  isCovered: boolean;
  readinessPct?: number;
}

const PAGE_OR_SLIDE_REGEX =
  /^(?:---\s*(PAGE|Diapositive)\s+(\d+)\s*---|\[(PAGE)\s+(\d+)\])$/i;
const INLINE_MARKER_SPLIT_REGEX =
  /\n(?=(?:---\s*(?:PAGE|Diapositive)\s+\d+\s*---|\[PAGE\s+\d+\]))/i;
const MIN_UNIT_WORDS = 55;
const TARGET_MAX_UNIT_WORDS = 165;

function parsePageOrSlideMarker(line: string): {
  kind: "PAGE" | "Diapositive";
  pageNumber: number;
} | null {
  const m = line.trim().match(PAGE_OR_SLIDE_REGEX);
  if (!m) return null;
  if (m[1] && m[2]) {
    return {
      kind: m[1].toLowerCase().startsWith("diapo") ? "Diapositive" : "PAGE",
      pageNumber: Number(m[2]),
    };
  }
  if (m[3] && m[4]) {
    return {
      kind: "PAGE",
      pageNumber: Number(m[4]),
    };
  }
  return null;
}

/**
 * Découpe de façon 100 % déterministe un Grand Chapitre en Unités de Couverture Atomiques
 * (respecte les sauts de diapositives, pages et paragraphes sans couper au milieu d'une phrase).
 */
export function buildChapterCoverageUnits(
  chapter: SmartDeckSection
): ChapterCoverageUnit[] {
  const raw = (chapter.content || "").replace(/\r\n/g, "\n").trim();
  if (!raw) return [];

  const blocks = raw
    .split(/\n{2,}/)
    .flatMap((b) => b.split(INLINE_MARKER_SPLIT_REGEX))
    .map((b) => b.trim())
    .filter(Boolean);

  interface DraftUnit {
    parts: string[];
    words: number;
    pageNumber: number | null;
    kind: "PAGE" | "Diapositive" | "Bloc";
  }

  const drafts: DraftUnit[] = [];
  let activePage: number | null = chapter.pageStart;
  let activeKind: "PAGE" | "Diapositive" | "Bloc" = "Bloc";
  let current: DraftUnit | null = null;

  const flush = () => {
    if (!current || current.parts.length === 0) return;
    drafts.push(current);
    current = null;
  };

  for (const block of blocks) {
    const lines = block.split("\n");
    const firstMarker = lines[0] ? parsePageOrSlideMarker(lines[0]) : null;

    if (firstMarker) {
      // Chaque diapositive ou changement de page crée une frontière propre si le bloc courant est substantiel
      if (current && current.words >= MIN_UNIT_WORDS) {
        flush();
      }
      activeKind = firstMarker.kind;
      activePage = firstMarker.pageNumber;

      const rest = lines.slice(1).join("\n").trim();
      if (!rest) continue;
      const restWords = rest.split(/\s+/).filter(Boolean).length;

      if (!current) {
        current = {
          parts: [rest],
          words: restWords,
          pageNumber: activePage,
          kind: activeKind,
        };
      } else {
        current.parts.push(rest);
        current.words += restWords;
      }
      continue;
    }

    const cleanBlock = block.replace(PAGE_OR_SLIDE_REGEX, "").trim();
    if (!cleanBlock) continue;
    const words = cleanBlock.split(/\s+/).filter(Boolean).length;

    if (!current) {
      current = {
        parts: [cleanBlock],
        words,
        pageNumber: activePage,
        kind: activeKind,
      };
      continue;
    }

    // Regroupe les paragraphes courts dans une même unité jusqu'au seuil cible
    if (
      current.words + words <= TARGET_MAX_UNIT_WORDS ||
      current.words < MIN_UNIT_WORDS
    ) {
      current.parts.push(cleanBlock);
      current.words += words;
    } else {
      flush();
      current = {
        parts: [cleanBlock],
        words,
        pageNumber: activePage,
        kind: activeKind,
      };
    }
  }
  flush();

  // Si la dernière unité est minuscule (< 35 mots), la rattache à la précédente pour éviter une unité orpheline
  if (drafts.length > 1 && drafts[drafts.length - 1].words < 35) {
    const tail = drafts.pop()!;
    const prev = drafts[drafts.length - 1];
    prev.parts.push(...tail.parts);
    prev.words += tail.words;
  }

  // Repli pour un chapitre court d'un seul bloc
  if (drafts.length === 0) {
    return [
      {
        id: `${chapter.id}::u1`,
        index: 0,
        label: chapter.pageStart ? `p. ${chapter.pageStart}` : "Bloc 1",
        content: raw,
        wordCount: raw.split(/\s+/).filter(Boolean).length,
        pageNumber: chapter.pageStart,
      },
    ];
  }

  return drafts.map((d, idx) => {
    const content = d.parts.join("\n\n").trim();
    const prefix =
      d.pageNumber !== null
        ? d.kind === "Diapositive"
          ? `Diapo ${d.pageNumber}`
          : `p. ${d.pageNumber}`
        : `Bloc ${idx + 1}`;
    const snippet = content
      .split("\n")[0]
      .replace(/^#{1,4}\s+/, "")
      .trim()
      .slice(0, 42);

    return {
      id: `${chapter.id}::u${idx + 1}`,
      index: idx,
      label: snippet.length >= 6 ? `${prefix} · ${snippet}` : prefix,
      content,
      wordCount: d.words,
      pageNumber: d.pageNumber,
    };
  });
}

const FRENCH_STOP_WORDS = new Set([
  "avec",
  "dans",
  "pour",
  "sont",
  "cette",
  "celui",
  "celle",
  "celles",
  "ceux",
  "comme",
  "plus",
  "moins",
  "entre",
  "sous",
  "sans",
  "chez",
  "vers",
  "quel",
  "quelle",
  "quels",
  "quelles",
  "dont",
  "mais",
  "donc",
  "alors",
  "ainsi",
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
  "notre",
  "votre",
  "question",
  "reponse",
  "elements",
  "element",
  "cours",
]);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractDistinctiveTokens(
  card: Pick<SmartCard, "keywords" | "prompt" | "answer">
): Array<{ token: string; weight: number }> {
  const weighted = new Map<string, number>();

  const addSource = (rawTokens: string[], baseWeight: number) => {
    for (const raw of rawTokens) {
      for (const word of normalizeAcademicText(raw).split(/\s+/)) {
        if (word.length < 4 || FRENCH_STOP_WORDS.has(word)) continue;
        const score = baseWeight + (word.length >= 7 ? 2 : 0);
        const prev = weighted.get(word) || 0;
        if (score > prev) weighted.set(word, score);
      }
    }
  };

  addSource(card.keywords || [], 4);
  addSource((card.answer || "").split(/\s+/), 2);
  addSource((card.prompt || "").split(/\s+/), 1);

  return Array.from(weighted.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18)
    .map(([token, weight]) => ({ token, weight }));
}

/**
 * Associe automatiquement une carte existante (sans sourceUnitIds) à son unité la plus probable
 * par recouvrement de mots-clés normalisés (rétrocompatibilité 100 % avec les anciennes cartes).
 * Retourne null sur un chapitre multi-unités si aucun terme significatif ne correspond.
 */
export function inferUnitIdForCard(
  card: Pick<SmartCard, "keywords" | "prompt" | "answer">,
  units: ChapterCoverageUnit[]
): string | null {
  if (units.length === 0) return null;
  if (units.length === 1) return units[0].id;

  const weightedTokens = extractDistinctiveTokens(card);
  if (weightedTokens.length === 0) return null;

  let bestId: string | null = null;
  let bestScore = 0;

  for (const u of units) {
    const normContent = normalizeAcademicText(u.content);
    let score = 0;
    for (const { token, weight } of weightedTokens) {
      const boundaryRegex = new RegExp(`(?:^|\\s)${escapeRegExp(token)}(?:$|\\s)`);
      if (boundaryRegex.test(normContent)) {
        score += weight;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = u.id;
    }
  }

  return bestScore > 0 ? bestId : null;
}

function resolveCardUnitIds(
  card: SmartCard,
  units: ChapterCoverageUnit[],
  validUnitIds: Set<string>
): string[] {
  const explicitIds = Array.from(
    new Set((card.sourceUnitIds || []).filter((id) => validUnitIds.has(id)))
  );
  if (explicitIds.length > 0) return explicitIds;
  const inferred = inferUnitIdForCard(card, units);
  return inferred ? [inferred] : [];
}

/**
 * Calcule l'état exact de couverture d'un Grand Chapitre.
 * Source de vérité unique : supprimer toutes les cartes d'une unité la fait repasser en "non couverte".
 */
export function computeChapterCoverageState(
  chapter: SmartDeckSection,
  chapterCards: SmartCard[]
): ChapterCoverageState {
  const units = buildChapterCoverageUnits(chapter);
  const validUnitIds = new Set(units.map((u) => u.id));
  const cardCountByUnitId: Record<string, number> = {};
  for (const u of units) cardCountByUnitId[u.id] = 0;

  for (const card of chapterCards) {
    const matchedIds = resolveCardUnitIds(card, units, validUnitIds);
    for (const id of matchedIds) {
      cardCountByUnitId[id] = (cardCountByUnitId[id] || 0) + 1;
    }
  }

  const coveredUnitIds = units
    .filter((u) => (cardCountByUnitId[u.id] || 0) > 0)
    .map((u) => u.id);

  const uncoveredUnits = units.filter((u) => (cardCountByUnitId[u.id] || 0) === 0);
  const totalUnits = units.length;
  const coveredCount = coveredUnitIds.length;
  const coveragePct =
    totalUnits > 0 ? Math.round((coveredCount / totalUnits) * 100) : 0;

  return {
    chapterId: chapter.id,
    units,
    coveredUnitIds,
    uncoveredUnits,
    coveredCount,
    totalUnits,
    coveragePct,
    isFullyCovered: totalUnits > 0 && uncoveredUnits.length === 0,
    cardCountByUnitId,
  };
}

/**
 * Sélectionne les unités exactes à envoyer à l'IA pour la prochaine session (#N) :
 * - Phase 1 (non vérifié) : prend UNIQUEMENT les prochaines unités non couvertes dans l'ordre du cours.
 * - Phase 3 (déjà 100 % couvert) : bascule en approfondissement infini sur les unités les plus fragiles en FSRS-6.
 */
export function selectTargetUnitsForNextSession(params: {
  coverage: ChapterCoverageState;
  chapterCards: SmartCard[];
  progressMap: Record<string, SmartCardProgress>;
  requestedCount: number;
}): SessionCoveragePlan {
  const { coverage, chapterCards, progressMap, requestedCount } = params;

  if (coverage.totalUnits === 0) {
    return {
      mode: "coverage_sweep",
      targetUnits: [],
      scopedContentForAi: "",
      projectedCoveragePct: 0,
      willCompleteChapter: false,
    };
  }

  // Calibrage : environ 1 à 2 cartes par unité (4 cartes -> max 3 unités, 8 -> max 6, 12 -> max 8, 16 -> max 11)
  const idealUnitsPerBatch = Math.max(
    1,
    Math.min(coverage.totalUnits, Math.ceil(requestedCount * 0.65))
  );

  // PHASE 1 : Balayage des zones encore vierges
  if (!coverage.isFullyCovered && coverage.uncoveredUnits.length > 0) {
    const picked = coverage.uncoveredUnits.slice(0, idealUnitsPerBatch);
    const nextCoveredTotal = coverage.coveredCount + picked.length;
    const projectedCoveragePct = Math.round(
      (nextCoveredTotal / Math.max(1, coverage.totalUnits)) * 100
    );

    const scopedContentForAi = picked
      .map((u) => `[[UNIT_ID:${u.id} | ${u.label}]]\n${u.content}`)
      .join("\n\n");

    return {
      mode: "coverage_sweep",
      targetUnits: picked,
      scopedContentForAi,
      projectedCoveragePct,
      willCompleteChapter: nextCoveredTotal >= coverage.totalUnits,
    };
  }

  // PHASE 3 : Chapitre déjà 100 % couvert -> Approfondissement perpétuel ciblé sur les zones les plus fragiles
  const validUnitIds = new Set(coverage.units.map((u) => u.id));
  const cardsByUnitId = new Map<string, SmartCard[]>();
  for (const card of chapterCards) {
    for (const unitId of resolveCardUnitIds(card, coverage.units, validUnitIds)) {
      const list = cardsByUnitId.get(unitId) || [];
      list.push(card);
      cardsByUnitId.set(unitId, list);
    }
  }

  const rankedByWeakness = [...coverage.units].sort((a, b) => {
    const cardsA = cardsByUnitId.get(a.id) || [];
    const cardsB = cardsByUnitId.get(b.id) || [];
    const scoreA = computeReadinessScore(cardsA, progressMap).readinessPct;
    const scoreB = computeReadinessScore(cardsB, progressMap).readinessPct;
    return (
      scoreA - scoreB ||
      (coverage.cardCountByUnitId[a.id] || 0) -
        (coverage.cardCountByUnitId[b.id] || 0)
    );
  });

  const picked = rankedByWeakness.slice(0, idealUnitsPerBatch);
  const scopedContentForAi = picked
    .map((u) => `[[UNIT_ID:${u.id} | ${u.label}]]\n${u.content}`)
    .join("\n\n");

  return {
    mode: "post_verified_deepening",
    targetUnits: picked,
    scopedContentForAi,
    projectedCoveragePct: 100,
    willCompleteChapter: true,
  };
}

/**
 * Construit le détail d'audit de chaque unité d'un chapitre :
 * nombre de cartes actives + numéros de session (#1, #2...) qui l'ont couverte.
 */
export function buildUnitCoverageAudit(params: {
  coverage: ChapterCoverageState;
  chapterCards: SmartCard[];
  chapterSessions: SmartChapterSessionRecord[];
  progressMap?: Record<string, SmartCardProgress>;
}): UnitCoverageAuditItem[] {
  const { coverage, chapterCards, chapterSessions, progressMap } = params;
  const validUnitIds = new Set(coverage.units.map((u) => u.id));

  // Index carte -> numéro(s) de session
  const sessionsByCardId = new Map<string, number[]>();
  for (const rec of chapterSessions) {
    for (const cardId of rec.cardIds || []) {
      const list = sessionsByCardId.get(cardId) || [];
      if (!list.includes(rec.sessionNumber)) {
        list.push(rec.sessionNumber);
      }
      sessionsByCardId.set(cardId, list);
    }
  }

  const unitSessionsMap = new Map<string, Set<number>>();
  const unitCardCountMap = new Map<string, number>();
  const unitCardsMap = new Map<string, SmartCard[]>();

  for (const card of chapterCards) {
    const matchedIds = resolveCardUnitIds(card, coverage.units, validUnitIds);
    const cardSessions = sessionsByCardId.get(card.id) || [];

    for (const unitId of matchedIds) {
      unitCardCountMap.set(unitId, (unitCardCountMap.get(unitId) || 0) + 1);
      if (progressMap) {
        const list = unitCardsMap.get(unitId) || [];
        list.push(card);
        unitCardsMap.set(unitId, list);
      }
      if (cardSessions.length > 0) {
        const set = unitSessionsMap.get(unitId) || new Set<number>();
        for (const num of cardSessions) set.add(num);
        unitSessionsMap.set(unitId, set);
      }
    }
  }

  return coverage.units.map((unit) => {
    const cardCount = unitCardCountMap.get(unit.id) || 0;
    const sessionNumbers = Array.from(unitSessionsMap.get(unit.id) || []).sort(
      (a, b) => a - b
    );
    const readinessPct = progressMap
      ? computeReadinessScore(unitCardsMap.get(unit.id) || [], progressMap).readinessPct
      : undefined;
    return {
      unit,
      cardCount,
      sessionNumbers,
      isCovered: cardCount > 0,
      ...(readinessPct !== undefined ? { readinessPct } : {}),
    };
  });
}

export type NextContinueTarget =
  | { kind: "generate_chapter"; chapter: SmartDeckSection }
  | { kind: "study_whole_deck" };

/**
 * Résout en 1 clic (C4) l'action du bouton « Continuer » en haut du Paquet Maître :
 * cible le 1er Grand Chapitre contenant des blocs non couverts, sinon lance la révision globale.
 */
export function resolveNextContinueTarget(deck: SmartDeck): NextContinueTarget {
  const sections = deck.sections || [];
  for (const chapter of sections) {
    const chapterCards = deck.cards.filter((c) => c.sectionId === chapter.id);
    const coverage = computeChapterCoverageState(chapter, chapterCards);
    if (coverage.totalUnits > 0 && !coverage.isFullyCovered) {
      return { kind: "generate_chapter", chapter };
    }
  }
  return { kind: "study_whole_deck" };
}
