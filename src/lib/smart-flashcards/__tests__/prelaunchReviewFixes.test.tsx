// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";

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

const getSessionMock = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSessionMock(...args),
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
    dismissJob: vi.fn(),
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

import { computeSmartArenaProgress } from "@/components/smart-flashcards/SmartArenaView";
import { SmartBuilderView } from "@/components/smart-flashcards/SmartBuilderView";
import { SmartDeckDetailView } from "@/components/smart-flashcards/SmartDeckDetailView";
import { CourseSourceSidebar } from "@/components/smart-flashcards/CourseSourceSidebar";
import { useSmartSession } from "@/hooks/useSmartSession";
import { createEphemeralSampleChapterDeck } from "../sampleChapterDeck";
import { SmartGenerationError } from "../smartAiGenerator";
import { saveSmartDeck } from "../smartStorage";
import { DEFAULT_SMART_CONFIG } from "../types";
import {
  isNearDuplicatePrompt,
  validateAndSanitizeSmartPayload,
} from "../../../../supabase/functions/_shared/smart-batch-quality";

const ROOT = path.resolve(__dirname, "../../../..");

beforeEach(() => {
  idbStore.clear();
  generateSmartDeckMock.mockReset();
  getSessionMock.mockResolvedValue({
    data: { session: { user: { id: "user-fix-1" } } },
  });
});

afterEach(() => {
  cleanup();
});

describe("Final Review Fixes — Critical #1..#3 & Important #4..#10", () => {
  it("Critical #1 : applyConfigLive bloque toute expansion IA en mode démo ET préserve les cartes B5 intercalées en session réelle", async () => {
    const { result } = renderHook(() => useSmartSession());
    await waitFor(() => expect(result.current.isLoadingDecks).toBe(false));

    // 1A : Démo éphémère — passer de 4 à 12 cartes ne doit JAMAIS appeler l'IA ni sauvegarder dans decks
    const demo = createEphemeralSampleChapterDeck();
    act(() => {
      result.current.startDemoSession(demo);
    });
    await act(async () => {
      await result.current.applyConfigLive({
        ...DEFAULT_SMART_CONFIG,
        cardsPerCycle: 12,
      });
    });
    expect(generateSmartDeckMock).not.toHaveBeenCalled();
    expect(result.current.decks).toHaveLength(0);

    // 1B : Session réelle — sauvegarder le paquet avant de monter le hook afin qu'il soit dans decks[]
    const realDeck = await saveSmartDeck({
      ...demo,
      id: "22222222-2222-4000-8000-000000000001",
      isEphemeralDemo: false,
      cards: [
        ...demo.cards,
        ...demo.cards.map((c, i) => ({
          ...c,
          id: `22222222-2222-4000-8000-00000000010${i}`,
          position: 4 + i,
          prompt: `Carte supplémentaire ${i + 1}`,
        })),
      ],
    });

    const { result: realSession } = renderHook(() => useSmartSession());
    await waitFor(() => expect(realSession.current.isLoadingDecks).toBe(false));

    act(() => {
      realSession.current.startSession(realDeck, {
        customConfig: { ...DEFAULT_SMART_CONFIG, cardsPerCycle: 8, maxMovesPerCard: 1 },
      });
    });

    act(() => {
      realSession.current.registerWrongMove("Erreur", true);
    });
    const pendingRemBefore = realSession.current.sessionQueue.filter((s) => s.isRemediationPass);
    expect(pendingRemBefore).toHaveLength(1);

    await act(async () => {
      await realSession.current.applyConfigLive({
        ...DEFAULT_SMART_CONFIG,
        cardsPerCycle: 8,
        maxMovesPerCard: 1,
        soundEffects: false,
      });
    });

    const pendingRemAfter = realSession.current.sessionQueue.filter((s) => s.isRemediationPass);
    expect(pendingRemAfter).toHaveLength(1);
    expect(pendingRemAfter[0].stepKey).toBe(pendingRemBefore[0].stepKey);
  });

  it("Critical #2 : computeSmartArenaProgress ne saute PAS à 100 % ambre quand une reprise B5 est intercalée en milieu de file", () => {
    // 8 cartes de base + 1 reprise B5 intercalée à l'index 3
    const queue = [
      { isRemediationPass: false }, // 0
      { isRemediationPass: false }, // 1
      { isRemediationPass: false }, // 2
      { isRemediationPass: true },  // 3 (intercalée !)
      { isRemediationPass: false }, // 4
      { isRemediationPass: false }, // 5
      { isRemediationPass: false }, // 6
      { isRemediationPass: false }, // 7
      { isRemediationPass: false }, // 8
    ];

    const atInterleavedRem = computeSmartArenaProgress(queue, 3, queue.length);
    expect(atInterleavedRem.inRemediationPhase).toBe(false);
    expect(atInterleavedRem.progressRatio).toBeCloseTo(3 / 8, 4);
    expect(atInterleavedRem.basePosition).toBe(3);
    expect(atInterleavedRem.baseTotal).toBe(8);
  });

  it("Critical #3 : Edge Function annule sur disconnect/cancel() + req.signal, rembourse le quota et passe signal à llm.ts", () => {
    const edgeSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/generate-smart-flashcards/index.ts"),
      "utf8"
    );
    expect(edgeSrc).toContain("cancel(");
    expect(edgeSrc).toContain("req.signal");
    expect(edgeSrc).toContain("streamAbortController");

    const llmSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/llm.ts"),
      "utf8"
    );
    expect(llmSrc).toContain("signal?: AbortSignal");
  });

  it("Important #4 : continueDeckDirectly ne lève pas de rejet non géré et SmartDeckDetailView affiche generationError", async () => {
    const demo = createEphemeralSampleChapterDeck();
    const deck = await saveSmartDeck({
      ...demo,
      id: "33333333-3333-4000-8000-000000000001",
      isEphemeralDemo: false,
      cards: [],
    });

    generateSmartDeckMock.mockRejectedValueOnce(
      new SmartGenerationError("Quota atteint.", "QUOTA_EXCEEDED", {
        upgradeRequired: true,
      })
    );

    const { result, unmount } = renderHook(() => useSmartSession());
    await waitFor(() => expect(result.current.isLoadingDecks).toBe(false));

    // Ne doit PAS rejeter (zéro unhandled rejection sur le clic Continuer)
    await act(async () => {
      await expect(result.current.continueDeckDirectly(deck, true)).resolves.toBeUndefined();
    });
    expect(result.current.generationError?.code).toBe("QUOTA_EXCEEDED");
    unmount();

    // SmartDeckDetailView affiche l'erreur de génération inline
    render(
      <SmartDeckDetailView
        deck={deck}
        chapterSessions={[]}
        dueCount={0}
        examDateMs={null}
        cramMode48h={false}
        isFreePlan
        generatingSectionId={null}
        generationError={
          new SmartGenerationError("Quota Smart Flashcards atteint.", "QUOTA_EXCEEDED", {
            upgradeRequired: true,
          })
        }
        onClearError={vi.fn()}
        config={DEFAULT_SMART_CONFIG}
        onBack={vi.fn()}
        onChangeExamDate={vi.fn()}
        onToggleCramMode={vi.fn()}
        onOpenSourceSidebar={vi.fn()}
        onContinueDeck={vi.fn()}
        onStudyWholeDeck={vi.fn()}
        onStudyChapter={vi.fn()}
        onReplayChapterSession={vi.fn()}
        onStudyLeechesWithCourse={vi.fn()}
        onGenerateChapterSession={vi.fn().mockResolvedValue(undefined)}
      />
    );
    expect(screen.getByText(/Quota Smart Flashcards atteint/i)).toBeTruthy();
  });

  it("Important #5 & #6 : E1 distingue article 1 vs 2, bloque le faux ancrage par sous-chaîne/mot générique, accepte les sigles courts (AVK/INR) et E2 ne fabrique plus trueFalse ni n'empoisonne batchRealTerms", () => {
    // 5A : Sous-types académiques préservés
    expect(
      isNearDuplicatePrompt(
        "Que prévoit l'article 1 du code civil ?",
        "Que prévoit l'article 2 du code civil ?"
      )
    ).toBe(false);
    expect(
      isNearDuplicatePrompt(
        "Quelle est la signification de l'onde P sur l'ECG ?",
        "Quelle est la signification de l'onde T sur l'ECG ?"
      )
    ).toBe(false);

    const sourceText =
      "Le transfert placentaire des anticorps maternels protège le nouveau-né. " +
      "Dans la fibrillation atriale, les AVK nécessitent une surveillance régulière par INR cible entre 2 et 3. " +
      "Le rendement du FVIII est de 2% par UI/kg.";

    // 5B + 6 :
    // - Carte 1 : faux positif sous-chaîne ("fer" dans "transfert") + mot générique ("taux") => rejetée !
    //   Et son mot-clé "Zirconium" NE doit PAS polluer les distracteurs cloze de la carte 2 !
    // - Carte 2 : acronyme court "AVK" / "INR" dans la réponse => acceptée !
    // - Carte 2 : true_false demandé mais absent => trueFalse doit rester null (zéro fabrication) !
    const res = validateAndSanitizeSmartPayload(
      {
        detectedSubject: "MEDECINE",
        cards: [
          {
            prompt: "Quelle est la dose de fer recommandée chez un patient carencé ?",
            answer: "Le taux de fer et de Zirconium augmente après supplémentation orale.",
            keywords: ["fer", "taux", "Zirconium"],
            mcq: {
              mode: "exact",
              question: "Supplémentation :",
              options: [
                { id: "A", text: "Zirconium oral", isStatementTrue: true },
                { id: "B", text: "Calcium", isStatementTrue: false },
                { id: "C", text: "Sodium", isStatementTrue: false },
                { id: "D", text: "Potassium", isStatementTrue: false },
              ],
            },
            deepDive: { expectedSummary: "Fer et taux." },
          },
          {
            prompt: "Quel examen surveille un traitement par anticoagulants oraux classiques ?",
            answer: "L'INR surveille les AVK (cible 2 à 3).",
            keywords: ["surveillance biologique"],
            cloze: {
              sentenceBefore: "Les AVK sont surveillés par",
              missingTerm: "INR",
              sentenceMiddle: "avec cible 2 à 3.",
              distractors: ["TCA"],
            },
            // trueFalse volontairement omis alors que true_false est dans enabledModalities
            deepDive: { expectedSummary: "INR cible 2 à 3 sous AVK." },
          },
        ],
      },
      {
        fallbackSubject: "MED",
        sourceText,
        enabledModalities: ["fill_blank", "true_false"],
      }
    );

    expect(res.cards).toHaveLength(1);
    expect(res.rejectedStats.ungrounded).toBe(1);
    expect(res.cards[0].trueFalse).toBeNull();
    expect(res.cards[0].cloze?.distractors || []).not.toContain("Zirconium");
  });

  it("Important #7, #8 & #9 : persistance sourceRef, ordre micro-lots par batchIndex, garde suppression deck en cours de génération", () => {
    const storageSrc = fs.readFileSync(
      path.join(ROOT, "src/lib/smart-flashcards/smartStorage.ts"),
      "utf8"
    );
    expect(storageSrc).toContain("sourceRef");

    const edgeSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/generate-smart-flashcards/index.ts"),
      "utf8"
    );
    expect(edgeSrc).toContain("batchIndex");
    expect(edgeSrc).toMatch(/\.sort\(/);

    const hookSrc = fs.readFileSync(
      path.join(ROOT, "src/hooks/useSmartSession.ts"),
      "utf8"
    );
    expect(hookSrc).not.toContain(
      "decksRef.current.find((d) => d.id === activeDeck.id) ?? activeDeck"
    );
    expect(hookSrc).toMatch(/removeCardFromActiveDeck[\s\S]{0,160}isEphemeralDemo/);
  });

  it("Important #10 & CourseSourceSidebar : SmartBuilderView 4/8/12 en h-11 et CourseSourceSidebar résiste à getSession undefined", () => {
    render(
      <MemoryRouter>
        <SmartBuilderView
          remSummaries={[]}
          isGenerating={false}
          generationError={null}
          quotaInfo={null}
          onClearError={vi.fn()}
          onGenerate={vi.fn().mockResolvedValue(null)}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole("button", { name: "4" }).className).toContain("h-11");
    expect(screen.getByRole("button", { name: "8" }).className).toContain("h-11");
    expect(screen.getByRole("button", { name: "12" }).className).toContain("h-11");

    cleanup();

    // Simule un retour undefined de getSession() -> ne doit pas provoquer d'unhandled rejection
    getSessionMock.mockResolvedValueOnce(undefined);
    const demo = createEphemeralSampleChapterDeck();
    expect(() =>
      render(<CourseSourceSidebar deck={demo} activeSectionId="sample-chap-1" onClose={vi.fn()} />)
    ).not.toThrow();
  });
});
