// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialProgress } from "../fsrsAdapter";
import {
  computeReadinessScore,
  computeSubPackStage,
  disperseSiblingSteps,
  isLeechCard,
  scheduleSmartReviewWithExamCap,
} from "../fsrsExamAndLeech";
import {
  buildHybridLessonTrack,
  resolveCardSourcePin,
} from "../lessonTrackEngine";
import type { SmartDeckSection } from "../courseOutline";
import {
  DEFAULT_SMART_CONFIG,
  type SmartCard,
  type SmartCardProgress,
  type SmartDeck,
} from "../types";

// ============================================================================
// MOCKS ISOLÉS POUR TESTS DU HOOK (Undo Ctrl+Z + Track Hybride)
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
        data: { session: { user: { id: "user-track-1" } } },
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

const mockGetEdgeAccessToken = vi.fn(async () => "fake-jwt-token");
vi.mock("@/lib/edgeAuth", () => ({
  getEdgeAccessToken: () => mockGetEdgeAccessToken(),
}));

import { saveSmartDeck } from "../smartStorage";
import { useSmartSession } from "@/hooks/useSmartSession";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-25T12:00:00.000Z").getTime();

function makeCard(idNum: number, sectionId = "sec-1"): SmartCard {
  return {
    id: `00000000-0000-4000-8000-${String(idNum).padStart(12, "0")}`,
    deckId: "22222222-2222-4000-8000-000000000001",
    sectionId,
    position: idNum - 1,
    subjectTag: "HEMATOLOGIE",
    courseSection: `Section ${sectionId}`,
    objectiveTitle: `Objectif ${idNum}`,
    customTags: [],
    difficulty: 2,
    prompt: `Question ${idNum} sur le facteur VIII`,
    answer: `Le facteur VIII est déficitaire dans l'hémophilie A (${idNum}).`,
    hint: `Indice ${idNum}`,
    keywords: ["facteur VIII", "hémophilie"],
    variants: {
      level1Prompt: `Q1-${idNum}`,
      level2Prompt: `Q2-${idNum}`,
      level3Prompt: `Q3-${idNum}`,
    },
    mcq: {
      mode: "exact",
      question: `QCM ${idNum}`,
      options: [
        { id: "A", text: "Vrai A", isStatementTrue: true },
        { id: "B", text: "Faux B", isStatementTrue: false },
        { id: "C", text: "Faux C", isStatementTrue: false },
        { id: "D", text: "Faux D", isStatementTrue: false },
      ],
      targetIds: ["A"],
    },
    trueFalse: { statement: `Affirmation ${idNum}`, isTrue: true },
    cloze: {
      sentenceBefore: "Le",
      missingTerm: "facteur VIII",
      acceptedAliases: ["FVIII"],
      sentenceMiddle: "est dosé.",
      secondMissingTerm: null,
      secondAcceptedAliases: [],
      sentenceAfter: "",
      distractors: ["facteur IX", "facteur XI", "fibrinogène"],
    },
    categorize: null,
    matching: null,
    openCriteria: [{ id: "c1", label: "Facteur VIII", keywords: ["facteur VIII"] }],
    deepDive: {
      expectedSummary: `Synthèse ${idNum}`,
      coreExplanation: `Explication ${idNum}`,
      distinctionOrCounterExample: "",
      commonPitfall: "",
      causalChainProTip: "",
    },
    availableModalities: ["multiple_choice", "word_bank", "true_false", "fill_blank", "read_understand"],
    createdAt: NOW + idNum,
    updatedAt: NOW + idNum,
  };
}

describe("Smart Flashcards v2 — Mode Examen J-X, Sprint 48h, Sangsues, Track Hybride & Undo Ctrl+Z", () => {
  beforeEach(() => {
    idbStore.clear();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  describe("fsrsExamAndLeech", () => {
    it("plafonne strictement la date de révision avant la date d'examen (Exam Deadline Cap) et préserve la stabilité en mode Sprint 48h", () => {
      const strongProg: SmartCardProgress = {
        ...createInitialProgress("c1", "d1", 2, NOW - 10 * DAY_MS),
        fsrsState: 2,
        stability: 30,
        reps: 4,
        scheduledDays: 25,
        dueAt: NOW,
        lastReviewAt: NOW - 10 * DAY_MS,
      };

      // Mode Sprint 48h : zéro modification de stability ni dueAt
      const cram = scheduleSmartReviewWithExamCap(
        strongProg,
        4,
        { examDateMs: NOW + 2 * DAY_MS, cramMode48h: true, desiredRetention: 0.9 },
        NOW
      );
      expect(cram.wasCappedByExam).toBe(false);
      expect(cram.nextProgress.stability).toBe(30);
      expect(cram.dueAt).toBe(strongProg.dueAt);

      // Mode Examen J-6 : intervalle FSRS (~50j+) plafonné à 50 % du temps restant (3 jours) et jamais après J-1
      const examDateMs = NOW + 6 * DAY_MS;
      const capped = scheduleSmartReviewWithExamCap(
        strongProg,
        4,
        { examDateMs, cramMode48h: false, desiredRetention: 0.9 },
        NOW
      );
      expect(capped.wasCappedByExam).toBe(true);
      expect(capped.dueAt).toBeLessThanOrEqual(examDateMs - DAY_MS);
      expect(capped.scheduledDays).toBeLessThanOrEqual(3);
    });

    it("détecte les cartes Sangsues (Leeches) et pondère l'Indice de Préparation AMBOSS par palier", () => {
      const c1 = makeCard(1, "sec-1");
      const c2 = makeCard(2, "sec-1");

      const masteredTier3: SmartCardProgress = {
        ...createInitialProgress(c1.id, "d1", 3, NOW),
        fsrsState: 2,
        stability: 20,
        reps: 5,
        currentTier: 3,
        timesCorrect: 5,
        lastReviewAt: NOW - 1 * DAY_MS,
      };
      const leechProg: SmartCardProgress = {
        ...createInitialProgress(c2.id, "d1", 1, NOW),
        fsrsState: 3,
        stability: 0.6,
        fsrsDifficulty: 9.1,
        reps: 5,
        lapses: 3,
        currentTier: 1,
        timesFailed: 4,
        timesCorrect: 1,
        lastReviewAt: NOW - 1 * DAY_MS,
      };

      expect(isLeechCard(masteredTier3)).toBe(false);
      expect(isLeechCard(leechProg)).toBe(true);

      const readiness = computeReadinessScore([c1, c2], { [c1.id]: masteredTier3, [c2.id]: leechProg }, NOW);
      expect(readiness.masteredCount).toBe(1);
      expect(readiness.leechCardIds).toEqual([c2.id]);
      expect(readiness.readinessPct).toBeGreaterThan(40);
      expect(readiness.readinessPct).toBeLessThan(85);

      const stageInProgress = computeSubPackStage({
        cards: [c1, c2],
        progressMap: { [c1.id]: masteredTier3, [c2.id]: leechProg },
        isPreviousUnlocked: true,
        now: NOW,
      });
      expect(stageInProgress.stage).toBe("in_progress");
      expect(stageInProgress.leechCount).toBe(1);

      const stageMastered = computeSubPackStage({
        cards: [c1],
        progressMap: { [c1.id]: masteredTier3 },
        isPreviousUnlocked: true,
        now: NOW,
      });
      expect(stageMastered.stage).toBe("mastered");
    });

    it("disperse les cartes sœurs (disperseSiblingSteps) pour éviter deux sections identiques consécutives", () => {
      const steps = [
        { id: 1, card: { sectionId: "sec-1", courseSection: "S1" } },
        { id: 2, card: { sectionId: "sec-1", courseSection: "S1" } },
        { id: 3, card: { sectionId: "sec-2", courseSection: "S2" } },
        { id: 4, card: { sectionId: "sec-2", courseSection: "S2" } },
      ];
      const dispersed = disperseSiblingSteps(steps);
      expect(dispersed).toHaveLength(4);
      for (let i = 1; i < dispersed.length; i++) {
        expect(dispersed[i].card.sectionId).not.toBe(dispersed[i - 1].card.sectionId);
      }
    });
  });

  describe("lessonTrackEngine (Source Pins & Track Hybride 2 passes)", () => {
    it("localise la page exacte et le paragraphe verbatim du professeur (resolveCardSourcePin, 0 crédit)", () => {
      const section: SmartDeckSection = {
        id: "sec-2",
        index: 1,
        title: "Biologie",
        subSections: [],
        pageStart: 4,
        pageEnd: 6,
        wordCount: 90,
        status: "generated",
        generatedCount: 4,
        content: [
          "--- PAGE 4 ---\nIntroduction générale sur les troubles de la coagulation plasmatique.",
          "--- PAGE 5 ---\nLe dosage spécifique montre un déficit isolé en facteur VIII avec un TCA allongé et un TP normal dans l'hémophilie A.",
          "--- PAGE 6 ---\nPrincipes généraux de surveillance clinique ambulatoire.",
        ].join("\n\n"),
      };

      const pin = resolveCardSourcePin(["facteur VIII", "TCA"], "déficit isolé en facteur VIII", section);
      expect(pin).not.toBeNull();
      expect(pin!.sectionId).toBe("sec-2");
      expect(pin!.pageNumber).toBe(5);
      expect(pin!.excerpt).toContain("facteur VIII");
    });

    it("n'appelle pas l'IA si le parseur local détecte déjà >= 3 sections, mais bascule sur extract_lesson_track sur un cours plat > 700 mots", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");

      // Cas 1 : cours structuré -> 0 appel réseau
      const structured = [
        "I. Définition\n" + Array.from({ length: 140 }, (_, i) => `def${i}`).join(" "),
        "II. Clinique\n" + Array.from({ length: 140 }, (_, i) => `clin${i}`).join(" "),
        "III. Traitement\n" + Array.from({ length: 140 }, (_, i) => `ttt${i}`).join(" "),
      ].join("\n");
      const localRes = await buildHybridLessonTrack(structured, "Cours structuré");
      expect(localRes).toHaveLength(3);
      expect(fetchSpy).not.toHaveBeenCalled();

      // Cas 2 : cours plat sans titres > 700 mots -> Passe 2 IA légère extract_lesson_track
      const partA = "Première partie continue sur la physiopathologie cellulaire. " + Array.from({ length: 380 }, (_, i) => `alpha${i}`).join(" ");
      const partB = "Deuxième grande thématique consacrée aux stratégies thérapeutiques. " + Array.from({ length: 380 }, (_, i) => `beta${i}`).join(" ");
      const flatText = `${partA}\n\n${partB}`;

      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            outline: [
              { title: "Physiopathologie cellulaire", anchorText: "Première partie continue sur la physiopathologie" },
              { title: "Stratégies thérapeutiques", anchorText: "Deuxième grande thématique consacrée aux stratégies" },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

      const hybrid = await buildHybridLessonTrack(flatText, "Cours scanné plat");
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(hybrid).toHaveLength(2);
      expect(hybrid[0].title).toBe("Physiopathologie cellulaire");
      expect(hybrid[0].content).toContain("alpha0");
      expect(hybrid[1].title).toBe("Stratégies thérapeutiques");
      expect(hybrid[1].content).toContain("beta0");
    });
  });

  describe("useSmartSession — Undo exact Ctrl+Z (FSRS-6 + rollback Mastery Loop)", () => {
    it("restaure la progression FSRS-6 exacte et supprime la carte de remédiation Mastery Loop après undoLastReview()", async () => {
      const c1 = makeCard(1, "sec-1");
      const c2 = makeCard(2, "sec-1");
      const initialDeck: SmartDeck = {
        id: "22222222-2222-4000-8000-000000000001",
        userId: "user-track-1",
        lessonKey: "lesson::hemophilie-test",
        title: "Hémophilie",
        subjectTag: "HEMATOLOGIE",
        sourceType: "course",
        sections: [
          {
            id: "sec-1",
            index: 0,
            title: "Section 1",
            subSections: [],
            content: "--- PAGE 2 ---\nLe déficit en facteur VIII définit l'hémophilie A.",
            wordCount: 50,
            pageStart: 2,
            pageEnd: 2,
            status: "generated",
            generatedCount: 2,
          },
        ],
        excludedPrompts: [c1.prompt, c2.prompt],
        sessionsCompleted: 0,
        averageMastery: 0,
        lastStudiedAt: null,
        createdAt: NOW,
        updatedAt: NOW,
        cards: [c1, c2],
        progress: {},
      };
      await saveSmartDeck(initialDeck);

      const { result } = renderHook(() => useSmartSession());
      await waitFor(() => expect(result.current.isLoadingDecks).toBe(false));

      act(() => {
        result.current.startSession(initialDeck, {
          customConfig: { ...DEFAULT_SMART_CONFIG, cardsPerCycle: 4, masteryLoop: true },
        });
      });

      expect(result.current.sessionQueue).toHaveLength(2);
      expect(result.current.canUndo).toBe(false);
      expect(result.current.currentSourcePin?.pageNumber).toBe(2);

      // Échec immédiat sur la carte 1 -> enregistre progress FSRS + injecte une carte de remédiation Mastery Loop
      act(() => {
        result.current.registerWrongMove("Erreur de clic", true);
      });

      expect(result.current.canUndo).toBe(true);
      expect(result.current.sessionQueue).toHaveLength(3);
      expect(result.current.activeDeck?.progress[c1.id]?.timesFailed).toBe(1);

      // Ctrl+Z -> annule l'échec, retire la remédiation et restaure l'état FSRS exact (vierge)
      act(() => {
        const ok = result.current.undoLastReview();
        expect(ok).toBe(true);
      });

      expect(result.current.canUndo).toBe(false);
      expect(result.current.sessionQueue).toHaveLength(2);
      expect(result.current.stepIdx).toBe(0);
      expect(result.current.evalState).toBe("idle");
      expect(result.current.activeDeck?.progress[c1.id]).toBeUndefined();
    });
  });
});
