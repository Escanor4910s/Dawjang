import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../fsrsAdapter";
import {
  buildPerpetualNoveltyPlan,
  COGNITIVE_ANGLES,
} from "../noveltyEngine";
import type { SmartDeckSection } from "../courseOutline";
import type { SmartCard, SmartCardProgress } from "../types";

const NOW = new Date("2026-12-25T15:00:00.000Z").getTime();

function makeChapter(): SmartDeckSection {
  return {
    id: "chap-1",
    index: 0,
    title: "I. Généralités",
    subSections: [
      { id: "chap-1-sub-1", title: "1. Introduction et épidémiologie", wordCount: 140, pageStart: 1 },
      { id: "chap-1-sub-2", title: "2. Intérêt clinique", wordCount: 120, pageStart: 2 },
      { id: "chap-1-sub-3", title: "3. Physiopathologie cellulaire", wordCount: 220, pageStart: 3 },
    ],
    content: "Contenu complet du Grand Chapitre I.",
    wordCount: 480,
    pageStart: 1,
    pageEnd: 3,
    status: "generated",
    generatedCount: 1,
  };
}

function makeCard(
  idx: number,
  overrides: Partial<SmartCard> = {}
): SmartCard {
  return {
    id: `card-${idx}`,
    deckId: "deck-1",
    sectionId: "chap-1",
    position: idx,
    subjectTag: "HEMATOLOGIE",
    courseSection: "I. Généralités",
    objectiveTitle: "Introduction et épidémiologie",
    customTags: [],
    difficulty: 2,
    prompt: `Question #${idx} sur l'introduction et l'épidémiologie`,
    answer: `Réponse #${idx} détaillée`,
    hint: "Indice",
    keywords: [`concept${idx}`, `seuil${idx}`],
    variants: {
      level1Prompt: `N1 #${idx}`,
      level2Prompt: `N2 #${idx}`,
      level3Prompt: `N3 #${idx}`,
    },
    mcq: {
      mode: "exact",
      question: `QCM #${idx}`,
      options: [
        { id: "A", text: "Opt A", isStatementTrue: true },
        { id: "B", text: "Opt B", isStatementTrue: false },
        { id: "C", text: "Opt C", isStatementTrue: false },
        { id: "D", text: "Opt D", isStatementTrue: false },
      ],
      targetIds: ["A"],
    },
    trueFalse: { statement: `Affirmation #${idx}`, isTrue: true },
    cloze: {
      sentenceBefore: "Le terme",
      missingTerm: `terme${idx}`,
      acceptedAliases: [],
      sentenceMiddle: "est essentiel.",
      secondMissingTerm: null,
      secondAcceptedAliases: [],
      sentenceAfter: "",
      distractors: ["d1", "d2", "d3"],
    },
    categorize: null,
    matching: null,
    openCriteria: [],
    deepDive: {
      expectedSummary: "Synthèse",
      coreExplanation: "Explication",
      distinctionOrCounterExample: "",
      commonPitfall: "",
      causalChainProTip: "",
    },
    availableModalities: ["multiple_choice", "word_bank", "true_false", "fill_blank"],
    createdAt: NOW + idx,
    updatedAt: NOW + idx,
    ...overrides,
  };
}

describe("noveltyEngine (Renouveau Perpétuel)", () => {
  it("fait tourner cycliquement les 4 angles cognitifs sur des sessions infinies (#1 -> #5)", () => {
    const chapter = makeChapter();

    const expectedOrder = [
      { completed: 0, session: 1, id: "fundamentals", diff: 1 },
      { completed: 1, session: 2, id: "traps_distinctions", diff: 2 },
      { completed: 2, session: 3, id: "applied_cases", diff: 2 },
      { completed: 3, session: 4, id: "expert_synthesis", diff: 3 },
      { completed: 4, session: 5, id: "fundamentals", diff: 1 },
    ] as const;

    for (const step of expectedOrder) {
      const plan = buildPerpetualNoveltyPlan({
        chapter,
        existingChapterCards: [],
        deckExcludedPrompts: [],
        progressMap: {},
        completedSessionsCount: step.completed,
      });

      expect(plan.sessionNumber).toBe(step.session);
      expect(plan.angle.id).toBe(step.id);
      expect(plan.angle.targetDifficulty).toBe(step.diff);
      expect(plan.noveltyPromptDirective).toContain(`SESSION #${step.session}`);
      expect(plan.noveltyPromptDirective).toContain(chapter.title);
    }

    expect(COGNITIVE_ANGLES).toHaveLength(4);
  });

  it("respecte overrideAngleId choisi manuellement dans la mini-modale", () => {
    const plan = buildPerpetualNoveltyPlan({
      chapter: makeChapter(),
      existingChapterCards: [],
      deckExcludedPrompts: [],
      progressMap: {},
      completedSessionsCount: 0,
      overrideAngleId: "expert_synthesis",
    });

    expect(plan.sessionNumber).toBe(1);
    expect(plan.angle.id).toBe("expert_synthesis");
    expect(plan.angle.targetDifficulty).toBe(3);
  });

  it("identifie précisément les sous-parties sous-couvertes du Grand Chapitre", () => {
    const chapter = makeChapter();
    // La session #1 a couvert uniquement "1. Introduction et épidémiologie"
    const existingCards = [
      makeCard(1, {
        prompt: "Quelle est l'épidémiologie décrite en introduction du cours ?",
        answer: "L'introduction et l'épidémiologie montrent une prévalence élevée.",
        objectiveTitle: "Introduction et épidémiologie",
      }),
    ];

    const plan = buildPerpetualNoveltyPlan({
      chapter,
      existingChapterCards: existingCards,
      deckExcludedPrompts: [],
      progressMap: {},
      completedSessionsCount: 1,
    });

    expect(plan.underCoveredSubSections).not.toContain("1. Introduction et épidémiologie");
    expect(plan.underCoveredSubSections).toContain("2. Intérêt clinique");
    expect(plan.underCoveredSubSections).toContain("3. Physiopathologie cellulaire");
    expect(plan.noveltyPromptDirective).toContain("2. Intérêt clinique");
    expect(plan.noveltyPromptDirective).toContain("3. Physiopathologie cellulaire");
  });

  it("fusionne prompts supprimés et existants sans doublon et plafonne aux 80 plus récents", () => {
    const deletedPrompts = Array.from({ length: 70 }, (_, i) => `Prompt supprimé #${i + 1}`);
    const existingCards = Array.from({ length: 25 }, (_, i) =>
      makeCard(i + 1, { prompt: `Prompt actif #${i + 1}` })
    );
    // Ajoute un doublon volontaire déjà présent dans deletedPrompts
    existingCards[0].prompt = "Prompt supprimé #1";

    const plan = buildPerpetualNoveltyPlan({
      chapter: makeChapter(),
      existingChapterCards: existingCards,
      deckExcludedPrompts: deletedPrompts,
      progressMap: {},
      completedSessionsCount: 3,
    });

    expect(plan.excludedPrompts).toHaveLength(80);
    expect(new Set(plan.excludedPrompts).size).toBe(80);
    // Les prompts les plus récents doivent être conservés en fin de fenêtre
    expect(plan.excludedPrompts).toContain("Prompt actif #25");
    expect(plan.excludedPrompts).not.toContain("Prompt supprimé #1");
  });

  it("injecte l'historique des notions et de leur dernière modalité dans la directive IA", () => {
    const card = makeCard(1, { keywords: ["G6PD", "NADPH"] });
    const progress: Record<string, SmartCardProgress> = {
      "card-1": {
        ...createInitialProgress("card-1", "deck-1", 2, NOW),
        lastModality: "word_bank",
        usedModalities: ["word_bank"],
      },
    };

    const plan = buildPerpetualNoveltyPlan({
      chapter: makeChapter(),
      existingChapterCards: [card],
      deckExcludedPrompts: [],
      progressMap: progress,
      completedSessionsCount: 1,
    });

    expect(plan.alreadyCoveredConcepts).toEqual(expect.arrayContaining(["G6PD", "NADPH"]));
    expect(plan.noveltyPromptDirective).toContain("Notion [G6PD, NADPH] déjà vue en (word_bank)");
  });
});
