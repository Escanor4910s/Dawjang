import { describe, expect, it } from "vitest";
import {
  buildChapterCoverageUnits,
  buildUnitCoverageAudit,
  computeChapterCoverageState,
  inferUnitIdForCard,
  selectTargetUnitsForNextSession,
} from "../chapterCoverageEngine";
import type { SmartChapterSessionRecord, SmartDeckSection } from "../courseOutline";
import type { SmartCard, SmartCardProgress } from "../types";

function words(prefix: string, count: number): string {
  return Array.from({ length: count }, (_, i) => `${prefix}_${i}`).join(" ");
}

function makeRichChapter(): SmartDeckSection {
  const content = [
    `--- Diapositive 1 ---\nDéfinitions de base et épidémiologie. ${words("epidemio", 85)}`,
    `--- Diapositive 2 ---\nMécanismes biochimiques et enzymes. ${words("biochimie", 85)}`,
    `--- Diapositive 3 ---\nSignes cliniques de la crise aiguë. ${words("clinique", 85)}`,
    `--- Diapositive 4 ---\nExamens paracliniques et dosages. ${words("paraclinique", 85)}`,
    `--- Diapositive 5 ---\nTraitement et contre-indications. ${words("traitement", 85)}`,
  ].join("\n\n");

  return {
    id: "chap-1",
    index: 0,
    title: "I. Généralités",
    subSections: [],
    content,
    wordCount: content.split(/\s+/).length,
    pageStart: 1,
    pageEnd: 5,
    status: "generated",
    generatedCount: 0,
  };
}

function makeCardForUnit(
  id: string,
  unitId?: string,
  overrides?: Partial<SmartCard>
): SmartCard {
  return {
    id,
    deckId: "deck-1",
    sectionId: "chap-1",
    ...(unitId ? { sourceUnitIds: [unitId] } : {}),
    position: 0,
    subjectTag: "HEMATO",
    courseSection: "I. Généralités",
    objectiveTitle: "",
    customTags: [],
    difficulty: 2,
    prompt: `Question pour ${unitId ?? id}`,
    answer: `Réponse pour ${unitId ?? id}`,
    hint: "Indice",
    keywords: unitId ? [unitId] : [],
    variants: { level1Prompt: "Q1", level2Prompt: "Q2", level3Prompt: "Q3" },
    mcq: {
      mode: "exact",
      question: "QCM",
      options: [
        { id: "A", text: "A", isStatementTrue: true },
        { id: "B", text: "B", isStatementTrue: false },
        { id: "C", text: "C", isStatementTrue: false },
        { id: "D", text: "D", isStatementTrue: false },
      ],
      targetIds: ["A"],
    },
    trueFalse: { statement: "S", isTrue: true },
    cloze: {
      sentenceBefore: "A",
      missingTerm: "B",
      acceptedAliases: [],
      sentenceMiddle: "C",
      secondMissingTerm: null,
      secondAcceptedAliases: [],
      sentenceAfter: "",
      distractors: ["X", "Y", "Z"],
    },
    categorize: null,
    matching: null,
    openCriteria: [],
    deepDive: {
      expectedSummary: "S",
      coreExplanation: "E",
      distinctionOrCounterExample: "",
      commonPitfall: "",
      causalChainProTip: "",
    },
    availableModalities: ["multiple_choice", "word_bank"],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

function makeMasteredProgress(cardId: string, stability = 30): SmartCardProgress {
  const now = Date.now();
  return {
    cardId,
    deckId: "deck-1",
    fsrsState: 2,
    stability,
    fsrsDifficulty: 4,
    elapsedDays: 0,
    scheduledDays: 30,
    reps: 5,
    lapses: 0,
    dueAt: now + 30 * 24 * 60 * 60 * 1000,
    lastReviewAt: now - 1000,
    usedModalities: ["multiple_choice"],
    lastModality: "multiple_choice",
    currentTier: 3,
    timesCorrect: 5,
    timesFailed: 0,
    updatedAt: now,
  };
}

describe("chapterCoverageEngine (Balayage exhaustif & Pastille vérifiée)", () => {
  it("découpe un chapitre de 5 diapositives en 5 unités stables", () => {
    const units = buildChapterCoverageUnits(makeRichChapter());
    expect(units).toHaveLength(5);
    expect(units.map((u) => u.id)).toEqual([
      "chap-1::u1",
      "chap-1::u2",
      "chap-1::u3",
      "chap-1::u4",
      "chap-1::u5",
    ]);
    expect(units[2].pageNumber).toBe(3);
    expect(units[2].label).toContain("Diapo 3");
  });

  it("reconnaît également les balises [PAGE N] issues de l'extracteur PDF canonique", () => {
    const content = [
      `[PAGE 10]\nDéfinition physiologique du rythme sinusal. ${words("sinusal", 70)}`,
      `[PAGE 11]\nConduction auriculo-ventriculaire et faisceau de His. ${words("conduction", 70)}`,
    ].join("\n\n");

    const chapter: SmartDeckSection = {
      id: "chap-2",
      index: 1,
      title: "II. Électrophysiologie",
      subSections: [],
      content,
      wordCount: content.split(/\s+/).length,
      pageStart: 10,
      pageEnd: 11,
      status: "generated",
      generatedCount: 0,
    };

    const units = buildChapterCoverageUnits(chapter);
    expect(units).toHaveLength(2);
    expect(units[0].pageNumber).toBe(10);
    expect(units[0].label).toContain("p. 10");
    expect(units[1].pageNumber).toBe(11);
    expect(units[1].label).toContain("p. 11");
  });

  it("cible strictement les unités non couvertes d'une session à la suivante jusqu'à 100 %", () => {
    const chapter = makeRichChapter();

    // Session #1 : 0 carte -> cible les premières unités (u1, u2, u3 pour count=4)
    const cov0 = computeChapterCoverageState(chapter, []);
    expect(cov0.isFullyCovered).toBe(false);
    expect(cov0.coveragePct).toBe(0);

    const plan1 = selectTargetUnitsForNextSession({
      coverage: cov0,
      chapterCards: [],
      progressMap: {},
      requestedCount: 4,
    });
    expect(plan1.mode).toBe("coverage_sweep");
    expect(plan1.targetUnits.map((u) => u.id)).toEqual([
      "chap-1::u1",
      "chap-1::u2",
      "chap-1::u3",
    ]);
    expect(plan1.willCompleteChapter).toBe(false);
    expect(plan1.scopedContentForAi).toContain("[[UNIT_ID:chap-1::u1");
    expect(plan1.scopedContentForAi).not.toContain("[[UNIT_ID:chap-1::u4");

    // Après Session #1 (u1..u3 couverts) -> Session #2 cible UNIQUEMENT u4 et u5
    const cardsAfter1 = [
      makeCardForUnit("c1", "chap-1::u1"),
      makeCardForUnit("c2", "chap-1::u2"),
      makeCardForUnit("c3", "chap-1::u3"),
    ];
    const cov1 = computeChapterCoverageState(chapter, cardsAfter1);
    expect(cov1.coveredCount).toBe(3);
    expect(cov1.coveragePct).toBe(60);
    expect(cov1.isFullyCovered).toBe(false);

    const plan2 = selectTargetUnitsForNextSession({
      coverage: cov1,
      chapterCards: cardsAfter1,
      progressMap: {},
      requestedCount: 4,
    });
    expect(plan2.mode).toBe("coverage_sweep");
    expect(plan2.targetUnits.map((u) => u.id)).toEqual(["chap-1::u4", "chap-1::u5"]);
    expect(plan2.willCompleteChapter).toBe(true);
    expect(plan2.projectedCoveragePct).toBe(100);
  });

  it("déclenche isFullyCovered (pastille vérifiée) à 100 % et passe en approfondissement infini sans verrouiller", () => {
    const chapter = makeRichChapter();
    const allCoveredCards = [
      makeCardForUnit("c1", "chap-1::u1"),
      makeCardForUnit("c2", "chap-1::u2"),
      makeCardForUnit("c3", "chap-1::u3"),
      makeCardForUnit("c4", "chap-1::u4"),
      makeCardForUnit("c5", "chap-1::u5"),
    ];

    const covFull = computeChapterCoverageState(chapter, allCoveredCards);
    expect(covFull.isFullyCovered).toBe(true);
    expect(covFull.coveragePct).toBe(100);

    // u1, u2, u4, u5 maîtrisés, u3 fragile (unseen) -> Phase 3 doit prioriser u3 en premier
    const progressMap: Record<string, SmartCardProgress> = {
      c1: makeMasteredProgress("c1"),
      c2: makeMasteredProgress("c2"),
      c4: makeMasteredProgress("c4"),
      c5: makeMasteredProgress("c5"),
    };

    const plan3 = selectTargetUnitsForNextSession({
      coverage: covFull,
      chapterCards: allCoveredCards,
      progressMap,
      requestedCount: 4,
    });
    expect(plan3.mode).toBe("post_verified_deepening");
    expect(plan3.targetUnits.length).toBeGreaterThan(0);
    expect(plan3.targetUnits[0].id).toBe("chap-1::u3");

    // Si l'étudiant supprime la carte de u3, la pastille disparaît et la prochaine session re-couvre u3
    const withoutU3 = allCoveredCards.filter((c) => c.id !== "c3");
    const covAfterDelete = computeChapterCoverageState(chapter, withoutU3);
    expect(covAfterDelete.isFullyCovered).toBe(false);
    expect(covAfterDelete.uncoveredUnits.map((u) => u.id)).toEqual(["chap-1::u3"]);
  });

  it("infère correctement l'unité des anciennes cartes sans sourceUnitIds", () => {
    const chapter = makeRichChapter();
    const units = buildChapterCoverageUnits(chapter);
    const legacyCard = makeCardForUnit("legacy-1", undefined, {
      keywords: ["biochimie_12", "enzymes"],
      prompt: "Quels mécanismes biochimiques impliquent les enzymes ?",
      answer: "Le mécanisme biochimie_12 régule la voie enzymatique.",
    });

    expect(inferUnitIdForCard(legacyCard, units)).toBe("chap-1::u2");
    const cov = computeChapterCoverageState(chapter, [legacyCard]);
    expect(cov.coveredUnitIds).toEqual(["chap-1::u2"]);
    expect(cov.cardCountByUnitId["chap-1::u2"]).toBe(1);
  });

  it("associe exactement chaque bloc aux numéros de sessions (#1, #2...) qui l'ont couvert", () => {
    const chapter = makeRichChapter();
    const cards = [
      makeCardForUnit("c1", "chap-1::u1"),
      makeCardForUnit("c2", "chap-1::u2"),
      makeCardForUnit("c3", "chap-1::u3"),
      makeCardForUnit("c4", "chap-1::u4"),
      makeCardForUnit("c5", "chap-1::u5"),
      makeCardForUnit("c6", "chap-1::u2"), // Approfondissement de u2 en Session #3
    ];

    const sessions: SmartChapterSessionRecord[] = [
      {
        id: "s1",
        chapterId: "chap-1",
        sessionNumber: 1,
        angleId: "fundamentals",
        cardIds: ["c1", "c2", "c3"],
        requestedCount: 4,
        scorePct: 75,
        firstTryCount: 2,
        partialCount: 1,
        weakCount: 0,
        completedAt: Date.now() - 10_000,
      },
      {
        id: "s2",
        chapterId: "chap-1",
        sessionNumber: 2,
        angleId: "traps_distinctions",
        cardIds: ["c4", "c5"],
        requestedCount: 4,
        scorePct: 100,
        firstTryCount: 2,
        partialCount: 0,
        weakCount: 0,
        completedAt: Date.now() - 5_000,
      },
      {
        id: "s3",
        chapterId: "chap-1",
        sessionNumber: 3,
        angleId: "applied_cases",
        cardIds: ["c6"],
        requestedCount: 4,
        scorePct: 100,
        firstTryCount: 1,
        partialCount: 0,
        weakCount: 0,
        completedAt: Date.now(),
      },
    ];

    const cov = computeChapterCoverageState(chapter, cards);
    const audit = buildUnitCoverageAudit({
      coverage: cov,
      chapterCards: cards,
      chapterSessions: sessions,
    });

    expect(audit).toHaveLength(5);
    expect(audit[0]).toMatchObject({ cardCount: 1, sessionNumbers: [1], isCovered: true });
    expect(audit[1]).toMatchObject({ cardCount: 2, sessionNumbers: [1, 3], isCovered: true });
    expect(audit[3]).toMatchObject({ cardCount: 1, sessionNumbers: [2], isCovered: true });
    expect(audit[4]).toMatchObject({ cardCount: 1, sessionNumbers: [2], isCovered: true });
  });

  it("retourne null dans inferUnitIdForCard quand aucun mot significatif ne correspond sur un chapitre multi-unités", () => {
    const chapter = makeRichChapter();
    const units = buildChapterCoverageUnits(chapter);
    const unrelatedCard = makeCardForUnit("unrelated-1", undefined, {
      keywords: ["quantum_xyz"],
      prompt: "Dans cette question pour sont les éléments sans rapport ?",
      answer: "Aucune correspondance avec le cours.",
    });

    expect(inferUnitIdForCard(unrelatedCard, units)).toBeNull();
    const cov = computeChapterCoverageState(chapter, [unrelatedCard]);
    expect(cov.coveredCount).toBe(0);
    expect(cov.coveredUnitIds).toEqual([]);
  });

  it("déduplique les sourceUnitIds en doublon dans le calcul de couverture et l'audit", () => {
    const chapter = makeRichChapter();
    const duplicatedCard = makeCardForUnit("dup-1", undefined, {
      sourceUnitIds: ["chap-1::u1", "chap-1::u1", "chap-1::u1"],
    });

    const cov = computeChapterCoverageState(chapter, [duplicatedCard]);
    expect(cov.cardCountByUnitId["chap-1::u1"]).toBe(1);

    const audit = buildUnitCoverageAudit({
      coverage: cov,
      chapterCards: [duplicatedCard],
      chapterSessions: [],
    });
    expect(audit[0].cardCount).toBe(1);
  });

  it("traite un chapitre au contenu vide comme coverage_sweep à 0 % et non comme post_verified_deepening à 100 %", () => {
    const emptyChapter: SmartDeckSection = {
      id: "chap-empty",
      index: 0,
      title: "Chapitre vide",
      subSections: [],
      content: "   ",
      wordCount: 0,
      pageStart: null,
      pageEnd: null,
      status: "locked",
      generatedCount: 0,
    };

    const cov = computeChapterCoverageState(emptyChapter, []);
    expect(cov.totalUnits).toBe(0);
    expect(cov.isFullyCovered).toBe(false);

    const plan = selectTargetUnitsForNextSession({
      coverage: cov,
      chapterCards: [],
      progressMap: {},
      requestedCount: 8,
    });
    expect(plan.mode).toBe("coverage_sweep");
    expect(plan.projectedCoveragePct).toBe(0);
    expect(plan.willCompleteChapter).toBe(false);
    expect(plan.targetUnits).toEqual([]);
  });
});
