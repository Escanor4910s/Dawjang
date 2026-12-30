// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_SMART_CONFIG,
  type SmartCard,
  type SmartDeck,
} from "../types";
import type { SmartDeckSection } from "../courseOutline";

// ============================================================================
// MOCKS ISOLÉS (IndexedDB, Supabase, Gamification, Tracker & Générateur IA)
// ============================================================================
const idbStore = new Map<string, unknown>();

vi.mock("idb-keyval", () => ({
  get: vi.fn(async (key: string) => idbStore.get(key)),
  set: vi.fn(async (key: string, val: unknown) => {
    idbStore.set(key, val);
  }),
  del: vi.fn(async (key: string) => {
    idbStore.delete(key);
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: { user: { id: "user-test-1" } } },
      })),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn(async () => ({ data: [], error: null })),
      upsert: vi.fn(async () => ({ data: null, error: null })),
      update: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
      insert: vi.fn(async () => ({ data: null, error: null })),
    })),
  },
}));

vi.mock("@/hooks/useGamification", () => ({
  recordStudyAction: vi.fn(),
}));

vi.mock("@/contexts/GenerationTrackerContext", () => ({
  generationTracker: {
    startJob: vi.fn(),
    updateJob: vi.fn(),
    completeJob: vi.fn(),
    failJob: vi.fn(),
  },
}));

const generateSmartDeckMock = vi.fn();
vi.mock("../smartAiGenerator", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../smartAiGenerator")>();
  return {
    ...actual,
    generateSmartDeckFromCourse: (...args: unknown[]) =>
      generateSmartDeckMock(...args),
  };
});

import {
  deleteCardAndRememberExclusion,
  mergeSectionCardsIntoDeck,
  saveSmartDeck,
} from "../smartStorage";
import { useSmartSession } from "@/hooks/useSmartSession";

const NOW = new Date("2026-12-25T12:00:00.000Z").getTime();

function makeSection(index: number): SmartDeckSection {
  return {
    id: `sec-${index}`,
    index: index - 1,
    title: `Section ${index} : Notions clés`,
    subSections: [],
    content: `Contenu verbatim du professeur pour la section ${index}.`,
    wordCount: 320,
    pageStart: index,
    pageEnd: index + 1,
    status: index === 1 ? "generated" : "locked",
    generatedCount: index === 1 ? 4 : 0,
  };
}

function makeCard(idNum: number, sectionId = "sec-1"): SmartCard {
  const uuid = `00000000-0000-4000-8000-${String(idNum).padStart(12, "0")}`;
  return {
    id: uuid,
    deckId: "11111111-1111-4000-8000-000000000001",
    sectionId,
    position: idNum - 1,
    subjectTag: "CARDIOLOGIE",
    courseSection: `Section ${sectionId}`,
    objectiveTitle: `Objectif ${idNum}`,
    customTags: [],
    difficulty: 2,
    prompt: `Question inédite #${idNum} sur le mécanisme ${idNum}`,
    answer: `Réponse détaillée #${idNum}`,
    hint: `Indice #${idNum}`,
    keywords: [`terme${idNum}`],
    variants: {
      level1Prompt: `Question inédite #${idNum} (N1)`,
      level2Prompt: `Question inédite #${idNum} (N2)`,
      level3Prompt: `Question inédite #${idNum} (N3)`,
    },
    mcq: {
      mode: "exact",
      question: `QCM #${idNum}`,
      options: [
        { id: "A", text: "Proposition A", isStatementTrue: true },
        { id: "B", text: "Proposition B", isStatementTrue: false },
        { id: "C", text: "Proposition C", isStatementTrue: false },
        { id: "D", text: "Proposition D", isStatementTrue: false },
      ],
      targetIds: ["A"],
    },
    trueFalse: { statement: `Affirmation #${idNum}`, isTrue: true },
    cloze: {
      sentenceBefore: "Le mécanisme",
      missingTerm: `terme${idNum}`,
      acceptedAliases: [],
      sentenceMiddle: "est décisif.",
      secondMissingTerm: null,
      secondAcceptedAliases: [],
      sentenceAfter: "",
      distractors: ["distA", "distB", "distC"],
    },
    categorize: {
      instruction: "Classez ces notions",
      categoryA: "Systole",
      categoryB: "Diastole",
      items: [
        { id: "1", label: "Éjection ventriculaire", target: "A" },
        { id: "2", label: "Remplissage passif", target: "B" },
        { id: "3", label: "Fermeture mitrale", target: "A" },
        { id: "4", label: "Relaxation isovolumétrique", target: "B" },
      ],
    },
    matching: {
      instruction: "Associez les paires",
      pairs: [
        { id: "p1", left: "B1", right: "Fermeture AV" },
        { id: "p2", left: "B2", right: "Fermeture sigmoïdes" },
        { id: "p3", left: "B3", right: "Remplissage rapide" },
      ],
    },
    openCriteria: [{ id: "c1", label: `Mentionner terme${idNum}`, keywords: [`terme${idNum}`] }],
    deepDive: {
      expectedSummary: `Synthèse #${idNum}`,
      coreExplanation: `Explication #${idNum}`,
      distinctionOrCounterExample: "",
      commonPitfall: "",
      causalChainProTip: "",
    },
    availableModalities: [
      "multiple_choice",
      "word_bank",
      "categorize",
      "matching",
      "true_false",
      "fill_blank",
      "open_question",
      "read_understand",
    ],
    createdAt: NOW + idNum,
    updatedAt: NOW + idNum,
  };
}

function makeInitialDeck(cardCount = 4): SmartDeck {
  const cards = Array.from({ length: cardCount }, (_, i) => makeCard(i + 1, "sec-1"));
  return {
    id: "11111111-1111-4000-8000-000000000001",
    userId: "user-test-1",
    lessonKey: "lesson::cardiologie-insuffisance",
    title: "Insuffisance cardiaque",
    subjectTag: "CARDIOLOGIE",
    sourceType: "course",
    sections: [makeSection(1), makeSection(2)],
    excludedPrompts: cards.map((c) => c.prompt),
    sessionsCompleted: 0,
    averageMastery: 0,
    lastStudiedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    cards,
    progress: {},
  };
}

describe("Paquet unique par leçon, Anti-répétition & applyConfigLive", () => {
  beforeEach(() => {
    idbStore.clear();
    generateSmartDeckMock.mockReset();
  });

  it("fusionne une nouvelle section dans le MÊME paquet et déverrouille son statut", async () => {
    const baseDeck = await saveSmartDeck(makeInitialDeck(4));
    const sec2Cards = [
      makeCard(5, "sec-2"),
      makeCard(6, "sec-2"),
      makeCard(7, "sec-2"),
      makeCard(8, "sec-2"),
    ];

    const merged = await mergeSectionCardsIntoDeck({
      existingDeck: baseDeck,
      sectionId: "sec-2",
      newCards: sec2Cards,
    });

    // Même identifiant de paquet : aucun doublon créé
    expect(merged.id).toBe(baseDeck.id);
    expect(merged.cards).toHaveLength(8);
    expect(merged.sections.find((s) => s.id === "sec-2")?.status).toBe("generated");
    expect(merged.sections.find((s) => s.id === "sec-2")?.generatedCount).toBe(4);
    expect(merged.excludedPrompts).toContain("Question inédite #8 sur le mécanisme 8");
  });

  it("mémorise le prompt dans excludedPrompts lorsqu'une carte est supprimée (anti-boucle)", async () => {
    const baseDeck = await saveSmartDeck(makeInitialDeck(4));
    const deletedCard = baseDeck.cards[1];

    const afterDelete = await deleteCardAndRememberExclusion(baseDeck, deletedCard.id);

    expect(afterDelete.cards).toHaveLength(3);
    expect(afterDelete.cards.some((c) => c.id === deletedCard.id)).toBe(false);
    expect(afterDelete.excludedPrompts).toContain(deletedCard.prompt);
  });

  it("applyConfigLive étend la session en direct (4 -> 8) sans perdre l'avancement et en excluant les prompts existants", async () => {
    const deck = await saveSmartDeck(makeInitialDeck(4));

    // L'IA renvoie exactement les 4 cartes manquantes demandées
    generateSmartDeckMock.mockResolvedValueOnce({
      detectedSubject: "CARDIOLOGIE",
      cards: [
        makeCard(101, "sec-1"),
        makeCard(102, "sec-1"),
        makeCard(103, "sec-1"),
        makeCard(104, "sec-1"),
      ],
    });

    const { result } = renderHook(() => useSmartSession());
    await waitFor(() => expect(result.current.isLoadingDecks).toBe(false));

    // Démarre une session de 4 cartes et valide la 1re carte
    act(() => {
      result.current.startSession(deck, {
        customConfig: { ...DEFAULT_SMART_CONFIG, cardsPerCycle: 4 },
      });
    });
    expect(result.current.sessionQueue).toHaveLength(4);

    act(() => {
      result.current.registerSuccessMove(false);
    });
    act(() => {
      result.current.goToNextStep();
    });
    expect(result.current.stepIdx).toBe(1);

    // En plein milieu de la session (stepIdx = 1), l'utilisateur passe à 8 cartes
    await act(async () => {
      await result.current.applyConfigLive({
        ...DEFAULT_SMART_CONFIG,
        cardsPerCycle: 8,
      });
    });

    // Vérifie l'appel exact pour le delta (4 cartes) avec les 4 prompts déjà posés en exclusion
    expect(generateSmartDeckMock).toHaveBeenCalledTimes(1);
    const callArgs = generateSmartDeckMock.mock.calls[0][0];
    expect(callArgs.count).toBe(4);
    expect(callArgs.previousQuestions).toEqual(
      expect.arrayContaining([
        "Question inédite #1 sur le mécanisme 1",
        "Question inédite #4 sur le mécanisme 4",
      ])
    );

    // La file active contient maintenant 8 cartes et l'index courant est préservé
    expect(result.current.sessionQueue).toHaveLength(8);
    expect(result.current.stepIdx).toBe(1);
    // Un seul paquet toujours présent (aucun doublon)
    expect(result.current.decks).toHaveLength(1);
    expect(result.current.decks[0].cards).toHaveLength(8);
  });

  it("applyConfigLive applique immédiatement un changement de modalités et une réduction (8 -> 4) sur la suite de la file", async () => {
    const deck = await saveSmartDeck(makeInitialDeck(8));

    const { result } = renderHook(() => useSmartSession());
    await waitFor(() => expect(result.current.isLoadingDecks).toBe(false));

    act(() => {
      result.current.startSession(deck, {
        customConfig: { ...DEFAULT_SMART_CONFIG, cardsPerCycle: 8 },
      });
    });
    expect(result.current.sessionQueue).toHaveLength(8);

    // L'utilisateur restreint la session à 4 cartes et uniquement "true_false" en direct
    await act(async () => {
      await result.current.applyConfigLive({
        ...DEFAULT_SMART_CONFIG,
        cardsPerCycle: 4,
        enabledModalities: ["true_false"],
      });
    });

    expect(generateSmartDeckMock).not.toHaveBeenCalled();
    expect(result.current.sessionQueue).toHaveLength(4);
    for (const step of result.current.sessionQueue) {
      expect(step.modality).toBe("true_false");
    }
  });
});
