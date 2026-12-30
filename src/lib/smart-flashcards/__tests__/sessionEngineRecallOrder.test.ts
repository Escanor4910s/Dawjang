import { describe, expect, it } from "vitest";
import { pickNextModalityForCard } from "../sessionEngine";
import type { SmartCard, SmartCardProgress, SmartQuestionModality } from "../types";

function makeCard(overrides?: Partial<SmartCard>): SmartCard {
  const now = Date.now();
  return {
    id: "card-a2",
    deckId: "deck-1",
    position: 0,
    subjectTag: "HEMATO",
    courseSection: "I. SAPL",
    objectiveTitle: "Diagnostiquer le SAPL",
    customTags: [],
    difficulty: 2,
    prompt: "Quel délai minimal confirme la persistance des anticorps aPL ?",
    answer: "12 semaines entre deux dosages.",
    hint: "Critère biologique de Sapporo.",
    keywords: ["12 semaines", "aPL"],
    variants: {
      level1Prompt: "Délai minimal de confirmation aPL ?",
      level2Prompt: "Interpréter un dosage aPL positif isolé à J0.",
      level3Prompt: "Piège biologique dans le bilan du SAPL.",
    },
    mcq: {
      mode: "exact",
      question: "Cochez la proposition exacte :",
      options: [
        { id: "A", text: "12 semaines", isStatementTrue: true },
        { id: "B", text: "2 semaines", isStatementTrue: false },
        { id: "C", text: "4 semaines", isStatementTrue: false },
        { id: "D", text: "6 mois", isStatementTrue: false },
      ],
      targetIds: ["A"],
    },
    trueFalse: {
      statement: "Un seul dosage positif suffit au diagnostic de SAPL.",
      isTrue: false,
    },
    cloze: {
      sentenceBefore: "Les anticorps antiphospholipides doivent persister à",
      missingTerm: "12 semaines",
      acceptedAliases: ["douze semaines"],
      sentenceMiddle: "d'intervalle.",
      secondMissingTerm: null,
      secondAcceptedAliases: [],
      sentenceAfter: "",
      distractors: ["4 semaines", "6 semaines"],
    },
    categorize: null,
    matching: null,
    openCriteria: [{ id: "c1", label: "Mentionner 12 semaines", keywords: ["12 semaines"] }],
    deepDive: {
      expectedSummary: "Deux dosages positifs à au moins 12 semaines d'intervalle.",
      coreExplanation: "Critères de Sydney/Sapporo révisés.",
      distinctionOrCounterExample: "Positivité transitoire post-infectieuse.",
      commonPitfall: "Confondre 6 semaines et 12 semaines.",
      causalChainProTip: "aPL à J0 → contrôle à S12 → diagnostic biologique validé.",
    },
    availableModalities: [
      "multiple_choice",
      "word_bank",
      "fill_blank",
      "true_false",
      "open_question",
      "read_understand",
    ],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeConsolidatingProgress(): SmartCardProgress {
  const now = Date.now();
  return {
    cardId: "card-a2",
    deckId: "deck-1",
    fsrsState: 2,
    stability: 4,
    fsrsDifficulty: 5,
    elapsedDays: 2,
    scheduledDays: 4,
    reps: 2,
    lapses: 0,
    dueAt: now,
    lastReviewAt: now - 2 * 24 * 60 * 60 * 1000,
    usedModalities: [],
    lastModality: null,
    currentTier: 2,
    timesCorrect: 2,
    timesFailed: 0,
    updatedAt: now,
  };
}

describe("Lot 1 — A2 (Difficulté désirable : rappel libre avant reconnaissance) & E2 (garde-fous sous-formats null)", () => {
  it("privilégie le rappel libre (fill_blank / open_question) avant la reconnaissance (QCM / Vrai-Faux) sur une carte en consolidation", () => {
    const card = makeCard();
    const progress = makeConsolidatingProgress();
    const mixedModalities: SmartQuestionModality[] = [
      "multiple_choice",
      "true_false",
      "fill_blank",
      "open_question",
    ];

    // Même quand multiple_choice arrive en premier dans enabledModalities et slotIndex=0,
    // une carte Tier 2 / en consolidation doit passer en rappel libre avant QCM/Vrai-Faux.
    const picked0 = pickNextModalityForCard({
      card,
      progress,
      enabledModalities: mixedModalities,
      engineMode: "fluid",
      slotIndex: 0,
    });
    expect(["fill_blank", "open_question"]).toContain(picked0.modality);

    const picked1 = pickNextModalityForCard({
      card,
      progress,
      enabledModalities: mixedModalities,
      engineMode: "fluid",
      slotIndex: 1,
    });
    expect(["fill_blank", "open_question"]).toContain(picked1.modality);
  });

  it("propose d'abord un format guidé (word_bank / multiple_choice) lors d'une toute première rencontre (Tier 1, 0 rep) ou après un oubli", () => {
    const card = makeCard({ difficulty: 1 });
    const mixedModalities: SmartQuestionModality[] = [
      "open_question",
      "fill_blank",
      "multiple_choice",
      "word_bank",
    ];

    const firstEncounter = pickNextModalityForCard({
      card,
      progress: undefined,
      enabledModalities: mixedModalities,
      engineMode: "fluid",
      slotIndex: 0,
    });
    expect(["word_bank", "multiple_choice"]).toContain(firstEncounter.modality);
  });

  it("exclut proprement multiple_choice / true_false / cloze quand le sous-format correspondant est null (validation souple E2)", () => {
    const softCard = makeCard({
      mcq: null as unknown as SmartCard["mcq"],
      trueFalse: null as unknown as SmartCard["trueFalse"],
      cloze: null as unknown as SmartCard["cloze"],
      availableModalities: ["multiple_choice", "true_false", "word_bank", "fill_blank", "open_question", "read_understand"],
    });

    const picked = pickNextModalityForCard({
      card: softCard,
      progress: undefined,
      enabledModalities: ["multiple_choice", "true_false", "word_bank", "fill_blank"],
      engineMode: "fluid",
      slotIndex: 0,
    });
    expect(["open_question", "read_understand"]).toContain(picked.modality);
  });
});
