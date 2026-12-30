// tests/exactCountAndSessionProgress.test.ts
import fs from "node:fs";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
    },
    from: vi.fn(),
    rpc: vi.fn(),
    functions: { invoke: vi.fn() },
  },
}));

import { computeSmartArenaProgress } from "@/components/smart-flashcards/SmartArenaView";
import { computeFlashcardSessionProgress } from "@/components/flashcards/StudySessionPlayer";

const ROOT = process.cwd();
const readSource = (relPath: string) =>
  fs.readFileSync(path.join(ROOT, relPath), "utf8");

describe("1. Compteur de progression fixe — Smart Flashcards (Mastery Loop)", () => {
  test("conserve un dénominateur fixe de 16 cartes de base quand 6 cartes de maîtrise sont ajoutées", () => {
    const queue = [
      ...Array.from({ length: 16 }, () => ({ isRemediationPass: false })),
      ...Array.from({ length: 6 }, () => ({ isRemediationPass: true })),
    ];

    // Pendant la passe de base (carte #5 -> index 4)
    const midBase = computeSmartArenaProgress(queue, 4, queue.length);
    expect(midBase.baseTotal).toBe(16);
    expect(midBase.basePosition).toBe(5);
    expect(midBase.remediationTotal).toBe(6);
    expect(midBase.inRemediationPhase).toBe(false);
    expect(midBase.progressRatio).toBeCloseTo(5 / 16, 4);

    // Dernière carte de base (index 15)
    const endBase = computeSmartArenaProgress(queue, 15, queue.length);
    expect(endBase.baseTotal).toBe(16);
    expect(endBase.basePosition).toBe(16);
    expect(endBase.remediationTotal).toBe(6);
    expect(endBase.inRemediationPhase).toBe(false);
    expect(endBase.progressRatio).toBe(1);

    // Entrée dans la boucle de maîtrise (index 16)
    const firstRem = computeSmartArenaProgress(queue, 16, queue.length);
    expect(firstRem.inRemediationPhase).toBe(true);
    expect(firstRem.baseTotal).toBe(16);
    expect(firstRem.remediationTotal).toBe(6);
    expect(firstRem.remediationPosition).toBe(1);
    expect(firstRem.progressRatio).toBeCloseTo(1 / 6, 4);

    // Fin de la boucle de maîtrise (index 21)
    const lastRem = computeSmartArenaProgress(queue, 21, queue.length);
    expect(lastRem.inRemediationPhase).toBe(true);
    expect(lastRem.remediationPosition).toBe(6);
    expect(lastRem.remediationTotal).toBe(6);
    expect(lastRem.progressRatio).toBe(1);
  });

  test("gère proprement le repli lorsque sessionQueue est absent ou vide", () => {
    const fallback = computeSmartArenaProgress(undefined, 2, 8);
    expect(fallback.baseTotal).toBe(8);
    expect(fallback.basePosition).toBe(3);
    expect(fallback.remediationTotal).toBe(0);
    expect(fallback.inRemediationPhase).toBe(false);
    expect(fallback.progressRatio).toBeCloseTo(3 / 8, 4);
  });
});

describe("2. Compteur de progression fixe — Flashcards classiques (À revoir)", () => {
  test("maintient 1..12 / 12 pendant la passe initiale puis bascule en À revoir 1..4 / 4", () => {
    const midBase = computeFlashcardSessionProgress(12, 16, 5);
    expect(midBase.baseTotal).toBe(12);
    expect(midBase.basePosition).toBe(6);
    expect(midBase.requeuedTotal).toBe(4);
    expect(midBase.inRequeuePhase).toBe(false);
    expect(midBase.progressRatio).toBeCloseTo(6 / 12, 4);

    const firstRequeue = computeFlashcardSessionProgress(12, 16, 12);
    expect(firstRequeue.inRequeuePhase).toBe(true);
    expect(firstRequeue.baseTotal).toBe(12);
    expect(firstRequeue.requeuedTotal).toBe(4);
    expect(firstRequeue.requeuePosition).toBe(1);
    expect(firstRequeue.progressRatio).toBeCloseTo(1 / 4, 4);

    const lastRequeue = computeFlashcardSessionProgress(12, 16, 15);
    expect(lastRequeue.inRequeuePhase).toBe(true);
    expect(lastRequeue.requeuePosition).toBe(4);
    expect(lastRequeue.requeuedTotal).toBe(4);
    expect(lastRequeue.progressRatio).toBe(1);
  });

  test("ne signale aucune reprise lorsque aucune carte n'a été remise en file", () => {
    const clean = computeFlashcardSessionProgress(16, 16, 0);
    expect(clean.baseTotal).toBe(16);
    expect(clean.basePosition).toBe(1);
    expect(clean.requeuedTotal).toBe(0);
    expect(clean.inRequeuePhase).toBe(false);
  });
});

describe("3. Invariants anti-troncature & complétion exacte (Smart Flashcards)", () => {
  test("Edge Function generate-smart-flashcards découpe en micro-lots parallèles de 4 max et garantit le compte exact", () => {
    const src = readSource("supabase/functions/generate-smart-flashcards/index.ts");
    const sharedSrc = readSource("supabase/functions/_shared/smart-batch-quality.ts");
    expect(sharedSrc).toContain("export const MAX_CARDS_PER_LLM_CALL = 4;");
    expect(sharedSrc).toContain("export const MAX_PARALLEL_LLM_CALLS = 3;");
    expect(sharedSrc).toContain("batchRealTerms");
    expect(src).toContain("buildMicroBatchPlan");
    expect(src).toContain("requestedCount,");
    expect(src).toContain("deliveredCount:");
    expect(src).toContain("cappedByPlan:");
  });

  test("SmartFlashcardsPage lit le plan réel dès le montage et relie count + sessionQueue", () => {
    const page = readSource("src/pages/SmartFlashcardsPage.tsx");
    expect(page).toContain("useUserRole");
    expect(page).toContain("sessionQueue={session.sessionQueue}");
    expect(page).toContain("cardsPerCycle={config.cardsPerCycle}");

    const builder = readSource("src/components/smart-flashcards/SmartBuilderView.tsx");
    expect(builder).toContain("BUILDER_COUNT_CHOICES");
    expect(builder).toContain("[4, 8, 12]");

    const hook = readSource("src/hooks/useSmartSession.ts");
    expect(hook).toContain("cardsPerCycle: Math.max(requestedCount, freshlyAddedIds.length)");
  });
});

describe("4. Invariants anti-troncature & complétion exacte (Flashcards classiques & QCM)", () => {
  test("Edge Function generate-flashcards-openai parallélise les lots > 12 et borne les passes Top-Up sans méga-lot à 48", () => {
    const src = readSource("supabase/functions/generate-flashcards-openai/index.ts");
    expect(src).toContain("buildParallelWorkerPlans");
    expect(src).toContain("MAX_CARDS_PER_TOPUP_CALL");
    expect(src).toContain("const MAX_PASSES = 4;");
    expect(src).toContain("repairAndExtractCardsJson");
    expect(src).not.toContain("Math.min(48,");
    expect(src).toContain("requestedCount: count,");
  });

  test("StudySessionPlayer délègue la file active et la remédiation à la Mastery Loop (Sattolo + anti-farming XP)", () => {
    const player = readSource("src/components/flashcards/StudySessionPlayer.tsx");
    expect(player).toContain("createMasteryLoopState");
    expect(player).toContain("advanceMasteryLoop");
    expect(player).toContain("getMasteryProgress");
    expect(player).not.toContain("nextIds.splice(insertAt, 0, currentCard.id)");
  });

  test("Edge Function generate-quiz supprime le plafond < 4 et ajoute la boucle top-up G2", () => {
    const quizEdge = readSource("supabase/functions/generate-quiz/index.ts");
    expect(quizEdge).toContain("weakCandidatesForHardening.length < requestedCount");
    expect(quizEdge).not.toContain("weakCandidatesForHardening.length < 4");
    expect(quizEdge).toContain("const topUpStartedAt = Date.now();");
  });

  test("useQcmGeneration complète côté client si le serveur renvoie moins que la cible", () => {
    const hook = readSource("src/hooks/useQcmGeneration.ts");
    expect(hook).toContain("topAttempt < 2");
    expect(hook).toContain("attempt < 3 && collectedFresh.length < safeCount");
  });
});

describe("5. Garde-fous design craft-floor sur les fichiers UI touchés", () => {
  const uiFiles = [
    "src/pages/SmartFlashcardsPage.tsx",
    "src/components/smart-flashcards/SmartBuilderView.tsx",
    "src/components/smart-flashcards/SmartArenaView.tsx",
    "src/components/flashcards/StudySessionPlayer.tsx",
  ];

  test("aucun font-serif ni transition-all introduit dans les composants modifiés", () => {
    for (const rel of uiFiles) {
      const content = readSource(rel);
      expect(content, `${rel} ne doit pas contenir font-serif`).not.toContain("font-serif");
      expect(content, `${rel} ne doit pas contenir transition-all`).not.toContain("transition-all");
    }
  });
});
