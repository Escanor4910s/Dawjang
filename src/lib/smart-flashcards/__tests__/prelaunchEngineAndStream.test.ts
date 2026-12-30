import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getEdgeAccessToken } from "@/lib/edgeAuth";
import { createInitialProgress, scheduleFsrs6Review } from "../fsrsAdapter";
import {
  insertRemediationStepWithSpacing,
  pickNextModalityForCard,
} from "../sessionEngine";
import { resolveNextContinueTarget } from "../chapterCoverageEngine";
import {
  generateSmartDeckFromCourse,
  SmartGenerationError,
  type SmartGenerationProgressEvent,
} from "../smartAiGenerator";
import type {
  SmartCard,
  SmartCardProgress,
  SmartDeck,
  SmartSessionStep,
} from "../types";

vi.mock("@/lib/edgeAuth", () => ({
  getEdgeAccessToken: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(getEdgeAccessToken).mockResolvedValue("test-jwt-token");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function makeStep(id: string, isRemediationPass = false): SmartSessionStep {
  const now = Date.now();
  const card: SmartCard = {
    id,
    deckId: "deck-1",
    position: 0,
    subjectTag: "MED",
    courseSection: "Chapitre 1",
    objectiveTitle: "",
    customTags: [],
    difficulty: 2,
    prompt: `Question ${id}`,
    answer: `Réponse ${id}`,
    shortWhyWrong: "Piège classique.",
    hint: "Indice",
    keywords: ["k1"],
    variants: { level1Prompt: "Q1", level2Prompt: "Q2", level3Prompt: "Q3" },
    mcq: {
      mode: "exact",
      question: "Q ?",
      options: [
        { id: "A", text: "Opt A", isStatementTrue: true },
        { id: "B", text: "Opt B", isStatementTrue: false },
        { id: "C", text: "Opt C", isStatementTrue: false },
        { id: "D", text: "Opt D", isStatementTrue: false },
      ],
      targetIds: ["A"],
    },
    trueFalse: { statement: "Affirmation test.", isTrue: true },
    cloze: {
      sentenceBefore: "Début",
      missingTerm: "terme",
      acceptedAliases: [],
      sentenceMiddle: "fin.",
      secondMissingTerm: null,
      secondAcceptedAliases: [],
      sentenceAfter: "",
      distractors: ["autre1", "autre2"],
    },
    categorize: null,
    matching: null,
    openCriteria: [{ id: "c1", label: "Mentionner terme", keywords: ["terme"] }],
    deepDive: {
      expectedSummary: "Résumé.",
      coreExplanation: "Explication.",
      distinctionOrCounterExample: "",
      commonPitfall: "",
      causalChainProTip: "",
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
  };

  return {
    stepKey: `${id}::pass${isRemediationPass ? 2 : 1}::0`,
    card,
    modality: "multiple_choice",
    activeTier: 2,
    effectivePrompt: card.prompt,
    isRemediationPass,
    attemptPass: isRemediationPass ? 2 : 1,
  };
}

describe("B2 — Flou FSRS-6 déterministe dérivé de cardId + date UTC", () => {
  it("produit le même intervalle sur une même journée UTC mais varie selon la date UTC sans Math.random()", () => {
    const day1Morning = new Date("2026-12-26T08:00:00Z").getTime();
    const day1Evening = new Date("2026-12-26T22:00:00Z").getTime();
    const elapsedMs = 10 * 24 * 60 * 60 * 1000;

    const makeProg = (now: number): SmartCardProgress => ({
      ...createInitialProgress("card-utc-seed", "deck-1", 2, now),
      fsrsState: 2,
      stability: 14,
      fsrsDifficulty: 5,
      reps: 3,
      lastReviewAt: now - elapsedMs,
    });

    const randomSpy = vi.spyOn(Math, "random");
    const rMorning = scheduleFsrs6Review(makeProg(day1Morning), 3, 0.9, day1Morning);
    const rEvening = scheduleFsrs6Review(makeProg(day1Evening), 3, 0.9, day1Evening);
    expect(rMorning.scheduledDays).toBe(rEvening.scheduledDays);
    expect(randomSpy).not.toHaveBeenCalled();

    // Sur 20 jours UTC distincts avec historique identique, la graine UTC fait varier le fuzz dans la plage autorisée
    const acrossDays = new Set<number>();
    for (let d = 1; d <= 20; d++) {
      const ts = new Date(`2026-12-${String(d).padStart(2, "0")}T12:00:00Z`).getTime();
      acrossDays.add(scheduleFsrs6Review(makeProg(ts), 3, 0.9, ts).scheduledDays);
    }
    expect(acrossDays.size).toBeGreaterThan(1);
    expect(randomSpy).not.toHaveBeenCalled();
  });
});

describe("B5 — Espacement intra-session dans la Mastery Loop (+3 à +4 positions)", () => {
  it("insère la carte réinjectée 3 à 4 positions plus loin quand >= 3 cartes restent dans la file", () => {
    const queue = Array.from({ length: 8 }, (_, i) => makeStep(`c${i}`));
    const rem = makeStep("c1", true);

    const next = insertRemediationStepWithSpacing(queue, 1, rem);
    const insertedIdx = next.findIndex((s) => s.stepKey === rem.stepKey);

    expect(next).toHaveLength(9);
    expect(insertedIdx).toBeGreaterThanOrEqual(4); // 1 + 3
    expect(insertedIdx).toBeLessThanOrEqual(5); // 1 + 4
    // Ne mute pas la file d'origine
    expect(queue).toHaveLength(8);
  });

  it("ajoute en fin de file quand il reste moins de 3 cartes après la carte courante", () => {
    const queue = Array.from({ length: 4 }, (_, i) => makeStep(`c${i}`));
    const rem = makeStep("c1", true);

    // index 1 sur 4 -> restent c2, c3 (2 cartes < 3) => fin de file (index 4)
    const next = insertRemediationStepWithSpacing(queue, 1, rem);
    expect(next).toHaveLength(5);
    expect(next[next.length - 1].stepKey).toBe(rem.stepKey);

    // Dernière carte (index 3 sur 4 -> 0 carte restante) => fin de file (index 4)
    const remLast = makeStep("c3", true);
    const nextLast = insertRemediationStepWithSpacing(queue, 3, remLast);
    expect(nextLast[nextLast.length - 1].stepKey).toBe(remLast.stepKey);
  });
});

describe("A2 — Priorité stricte au rappel actif (fill_blank, word_bank, open_question) dès currentTier >= 2", () => {
  it("choisit word_bank avant multiple_choice / true_false sur TOUS les slotIndex quand currentTier >= 2", () => {
    const step = makeStep("a2-card");
    const progress: SmartCardProgress = {
      ...createInitialProgress("a2-card", "deck-1", 2),
      fsrsState: 2,
      reps: 1,
      currentTier: 2,
    };

    for (const slotIndex of [0, 1, 2, 3]) {
      const picked = pickNextModalityForCard({
        card: step.card,
        progress,
        enabledModalities: ["multiple_choice", "true_false", "word_bank"],
        engineMode: "fluid",
        slotIndex,
      });
      expect(picked.modality).toBe("word_bank");
    }
  });
});

describe("C4 — Résolution 1-clic du bouton Continuer sur le Paquet Maître", () => {
  it("cible le 1er chapitre avec blocs non couverts, ou tout le paquet si 100 % couvert", () => {
    const step = makeStep("c1");
    const baseDeck: SmartDeck = {
      id: "deck-c4",
      lessonKey: "k",
      title: "Cardio",
      subjectTag: "CARDIO",
      sourceType: "text",
      sections: [
        {
          id: "chap-1",
          index: 0,
          title: "Chapitre 1",
          subSections: [],
          content: "Texte court chapitre 1 sur la fibrillation atriale et les anticoagulants oraux.",
          wordCount: 12,
          pageStart: 1,
          pageEnd: 1,
          status: "generated",
          generatedCount: 1,
        },
        {
          id: "chap-2",
          index: 1,
          title: "Chapitre 2",
          subSections: [],
          content: "Texte chapitre 2 sur la cardioversion et le contrôle de fréquence cardiaque.",
          wordCount: 12,
          pageStart: 2,
          pageEnd: 2,
          status: "locked",
          generatedCount: 0,
        },
      ],
      excludedPrompts: [],
      sessionsCompleted: 0,
      averageMastery: 0,
      lastStudiedAt: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      cards: [{ ...step.card, sectionId: "chap-1", sourceUnitIds: ["chap-1::u1"] }],
      progress: {},
    };

    const target1 = resolveNextContinueTarget(baseDeck);
    expect(target1.kind).toBe("generate_chapter");
    if (target1.kind === "generate_chapter") {
      expect(target1.chapter.id).toBe("chap-2");
    }

    const fullDeck: SmartDeck = {
      ...baseDeck,
      cards: [
        ...baseDeck.cards,
        { ...step.card, id: "c2", sectionId: "chap-2", sourceUnitIds: ["chap-2::u1"] },
      ],
    };
    expect(resolveNextContinueTarget(fullDeck).kind).toBe("study_whole_deck");
  });
});

describe("Lecteur NDJSON temps réel (smartAiGenerator.ts)", () => {
  function makeNdjsonStream(chunks: string[]): ReadableStream<Uint8Array> {
    const encoder = new TextEncoder();
    return new ReadableStream({
      start(controller) {
        for (const c of chunks) controller.enqueue(encoder.encode(c));
        controller.close();
      },
    });
  }

  it("envoie stream: true, émet chaque palier progress même sur chunks fragmentés et hydrate shortWhyWrong", async () => {
    const line1 = JSON.stringify({
      type: "progress",
      readyCount: 4,
      targetCount: 8,
      pct: 54,
      stepLabel: "4 / 8 Smart Flashcards prêtes…",
    });
    const line2 = JSON.stringify({
      type: "complete",
      detectedSubject: "CARDIOLOGIE",
      requestedCount: 2,
      deliveredCount: 2,
      cards: [
        {
          prompt: "Quel score estime le risque embolique dans la FA ?",
          answer: "Le score CHA2DS2-VASc évalue le risque thrombo-embolique.",
          shortWhyWrong: "Ne pas confondre CHA2DS2-VASc (embolique) et HAS-BLED (hémorragique).",
          hint: "Score clinique.",
          keywords: ["CHA2DS2-VASc"],
          deepDive: {
            expectedSummary: "CHA2DS2-VASc estime le risque embolique.",
            coreExplanation: "Recommandation ESC.",
            distinctionOrCounterExample: "HAS-BLED.",
            commonPitfall: "Inversion des scores.",
            causalChainProTip: "FA → thrombus.",
          },
          availableModalities: ["open_question", "read_understand"],
        },
        {
          prompt: "Quel délai sans anticoagulation impose une ETO avant cardioversion ?",
          answer: "Au-delà de 48 heures de fibrillation atriale sans anticoagulation efficace.",
          shortWhyWrong: "Le seuil critique est 48h, pas 24h ni 7 jours.",
          hint: "Deux jours.",
          keywords: ["48 heures", "ETO"],
          deepDive: {
            expectedSummary: "Seuil de 48h avant cardioversion.",
            coreExplanation: "Risque de thrombus auriculaire.",
            distinctionOrCounterExample: "",
            commonPitfall: "",
            causalChainProTip: "",
          },
          availableModalities: ["open_question", "read_understand"],
        },
      ],
    });

    // Découpe volontairement en plein milieu d'une ligne JSON pour tester le buffering
    const full = `${line1}\n${line2}\n`;
    const splitAt = Math.floor(line1.length / 2);
    const stream = makeNdjsonStream([full.slice(0, splitAt), full.slice(splitAt)]);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { "Content-Type": "application/x-ndjson; charset=utf-8" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const progressEvents: SmartGenerationProgressEvent[] = [];
    const res = await generateSmartDeckFromCourse({
      title: "Fibrillation atriale",
      content: "Cours complet de cardiologie sur la fibrillation atriale et le score CHA2DS2-VASc.",
      count: 2,
      onProgress: (ev) => progressEvents.push(ev),
    });

    const sentBody = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(sentBody.stream).toBe(true);
    expect(progressEvents).toHaveLength(1);
    expect(progressEvents[0]).toEqual({
      readyCount: 4,
      targetCount: 8,
      pct: 54,
      stepLabel: "4 / 8 Smart Flashcards prêtes…",
    });
    expect(res.cards).toHaveLength(2);
    expect(res.cards[0].shortWhyWrong).toContain("HAS-BLED");
  });

  it("lève SmartGenerationError sur un événement NDJSON error", async () => {
    const stream = makeNdjsonStream([
      `${JSON.stringify({
        type: "error",
        code: "INSUFFICIENT_VALID_CARDS",
        error: "Pas assez de cartes valides.",
      })}\n`,
    ]);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(stream, {
          status: 200,
          headers: { "Content-Type": "application/x-ndjson; charset=utf-8" },
        })
      )
    );

    await expect(
      generateSmartDeckFromCourse({
        title: "Cours",
        content: "Contenu suffisamment long pour passer la validation initiale du client.",
        count: 4,
        onProgress: vi.fn(),
      })
    ).rejects.toMatchObject({
      name: "SmartGenerationError",
      code: "INSUFFICIENT_VALID_CARDS",
    } satisfies Partial<SmartGenerationError>);
  });
});
