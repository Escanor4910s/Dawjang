// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SmartArenaView } from "@/components/smart-flashcards/SmartArenaView";
import { ReadUnderstandCard } from "@/components/smart-flashcards/modalities/ReadUnderstandCard";
import {
  createInitialProgress,
  mapOutcomeToFsrsRating,
  scheduleFsrs6Review,
} from "@/lib/smart-flashcards/fsrsAdapter";
import {
  evaluateSmartCardQuality,
  evaluateSmartDeckQuality,
} from "@/lib/smart-flashcards/cardQualityBench";
import {
  DEFAULT_SMART_CONFIG,
  type SmartCard,
  type SmartSessionStep,
} from "@/lib/smart-flashcards/types";

const ROOT = path.resolve(__dirname, "../../../..");

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_CARD: SmartCard = {
  id: "card-fix-1",
  deckId: "deck-1",
  position: 0,
  subjectTag: "HEMATO",
  courseSection: "I. Hémophilie",
  objectiveTitle: "",
  customTags: [],
  difficulty: 2,
  prompt: "Quelle formule donne le rendement plasmatique du FVIII ?",
  answer: "1 UI/kg de FVIII augmente le taux plasmatique de 2 %.",
  hint: "Comparez FVIII et FIX.",
  keywords: ["FVIII", "2%", "UI/kg"],
  variants: { level1Prompt: "Q1", level2Prompt: "Q2", level3Prompt: "Q3" },
  mcq: {
    mode: "exact",
    question: "Rendement du FVIII ?",
    options: [
      { id: "A", text: "+2 % par UI/kg", isStatementTrue: true },
      { id: "B", text: "+1 % par UI/kg", isStatementTrue: false },
      { id: "C", text: "+5 % par UI/kg", isStatementTrue: false },
      { id: "D", text: "+10 % par UI/kg", isStatementTrue: false },
    ],
    targetIds: ["A"],
  },
  trueFalse: { statement: "1 UI/kg de FVIII = +2 %.", isTrue: true },
  cloze: null,
  categorize: null,
  matching: null,
  openCriteria: [],
  deepDive: {
    expectedSummary: "1 UI/kg FVIII = +2 %.",
    coreExplanation: "Rendement double par rapport au FIX (+1 %).",
    distinctionOrCounterExample: "FIX = +1 %.",
    commonPitfall: "Inverser FVIII et FIX.",
    causalChainProTip: "FVIII → +2 % ; FIX → +1 %.",
  },
  availableModalities: ["multiple_choice", "true_false", "open_question", "read_understand"],
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

const SAMPLE_STEP: SmartSessionStep = {
  stepKey: "card-fix-1::pass1::0",
  card: SAMPLE_CARD,
  modality: "multiple_choice",
  activeTier: 2,
  effectivePrompt: SAMPLE_CARD.prompt,
  isRemediationPass: false,
  attemptPass: 1,
};

describe("Lot 1 Review Fixes — 1 Critical + 8 Important", () => {
  it("Critical #1 : Ctrl+C / Cmd+C / Alt+S / Ctrl+H ne déclenchent PAS les raccourcis Arène", () => {
    const onSelectConfidence = vi.fn();
    const onRevealHint = vi.fn();
    const onToggleCourseSidebar = vi.fn();

    render(
      <SmartArenaView
        step={SAMPLE_STEP}
        stepIdx={0}
        totalSteps={4}
        config={{ ...DEFAULT_SMART_CONFIG, confidenceMode: true }}
        movesLeft={2}
        evalState="idle"
        attemptFeedback={null}
        hintRevealed={false}
        showDeepDive={false}
        isSettingsOpen={false}
        hasCourseSource
        selectedConfidence={null}
        onSelectConfidence={onSelectConfidence}
        onToggleCourseSidebar={onToggleCourseSidebar}
        onToggleDeepDive={vi.fn()}
        onRevealHint={onRevealHint}
        onSuccess={vi.fn()}
        onWrong={vi.fn()}
        onDirectRate={vi.fn()}
        onNext={vi.fn()}
        onEditCard={vi.fn().mockResolvedValue(true)}
        onReportCard={vi.fn().mockResolvedValue(true)}
        onOpenSettings={vi.fn()}
        onExit={vi.fn()}
      />
    );

    fireEvent.keyDown(window, { key: "c", ctrlKey: true });
    fireEvent.keyDown(window, { key: "c", metaKey: true });
    fireEvent.keyDown(window, { key: "s", altKey: true });
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    fireEvent.keyDown(window, { key: "h", ctrlKey: true });

    expect(onSelectConfidence).not.toHaveBeenCalled();
    expect(onToggleCourseSidebar).not.toHaveBeenCalled();
    expect(onRevealHint).not.toHaveBeenCalled();
  });

  it("Important #1 : une erreur de conviction reprogramme réellement plus tôt (5 min vs 10 min) avec pénalité FSRS et adapte le libellé en Sprint 48h", () => {
    const t0 = new Date("2026-12-26T14:00:00Z").getTime();
    const base = {
      ...createInitialProgress("c-conv", "d-1", 2, t0),
      fsrsState: 2 as const,
      stability: 10,
      fsrsDifficulty: 5,
      reps: 3,
      lastReviewAt: t0 - 5 * 24 * 60 * 60 * 1000,
    };

    const normalFail = scheduleFsrs6Review(base, 1, 0.9, t0);
    const convictionFail = scheduleFsrs6Review(base, 1, 0.9, t0, { convictionError: true });

    expect(convictionFail.dueAt).toBeLessThan(normalFail.dueAt);
    expect(convictionFail.nextProgress.fsrsDifficulty).toBeGreaterThan(
      normalFail.nextProgress.fsrsDifficulty
    );
  });

  it("Important #8 : explicitRating + unsure est plafonné à 3 et ReadUnderstandCard ignore Espace/Entrée quand un bouton externe a le focus", () => {
    expect(
      mapOutcomeToFsrsRating({
        status: "correct",
        movesUsed: 1,
        hintUsed: false,
        wasRemediation: false,
        explicitRating: 4,
        confidence: "unsure",
      })
    ).toBe(3);

    const externalBtn = document.createElement("button");
    externalBtn.textContent = "Sûr";
    document.body.appendChild(externalBtn);
    externalBtn.focus();

    render(
      <ReadUnderstandCard
        card={SAMPLE_CARD}
        effectivePrompt={SAMPLE_CARD.prompt}
        swapQuestionAnswer={false}
        desiredRetention={0.9}
        isOverlayOpen={false}
        onRate={vi.fn()}
      />
    );

    fireEvent.keyDown(window, { key: " " });
    // La réponse ne doit PAS s'être retournée quand le focus est sur un bouton (ex. pilule de confiance)
    expect(screen.getByRole("button", { name: /Afficher la réponse/i })).toBeTruthy();
    externalBtn.remove();
  });

  it("Important #7 : cardQualityBench conserve les acronymes médicaux 2-3 lettres (AVK, INR, FA, TCA, 15%, 48h) et distingue Hémophilie A vs B", () => {
    const cardioText =
      "Dans la FA, les AVK (INR 2-3) ou AOD sont indiqués. Le TCA avec Rosner >= 15% confirme le LA. Cardioversion après 48h impose ETO.";
    const shortTermsCard: SmartCard = {
      ...SAMPLE_CARD,
      id: "c-acronyms",
      prompt: "Quels examens et seuils guident la FA et le TCA ?",
      answer: "AVK (INR 2-3), TCA avec Rosner >= 15%, ETO après 48h.",
      keywords: ["AVK", "INR", "FA", "TCA", "ETO", "48h", "15%"],
      sourceRef: null,
    };

    const single = evaluateSmartCardQuality(shortTermsCard, cardioText);
    expect(single.groundingScore).toBeGreaterThanOrEqual(0.5);
    expect(single.passed).toBe(true);

    // Hémophilie A vs Hémophilie B ne doivent PAS être classées comme doublons
    const hemoSource =
      "Hémophilie A : déficit FVIII, 1 UI/kg = +2 %. Hémophilie B : déficit FIX, 1 UI/kg = +1 %.";
    const cardA: SmartCard = {
      ...SAMPLE_CARD,
      id: "hemo-a",
      prompt: "Quelle formule de rendement pour l'hémophilie A ?",
      answer: "Déficit en FVIII : 1 UI/kg augmente le taux de +2 %.",
      keywords: ["Hémophilie A", "FVIII", "2%"],
    };
    const cardB: SmartCard = {
      ...SAMPLE_CARD,
      id: "hemo-b",
      prompt: "Quelle formule de rendement pour l'hémophilie B ?",
      answer: "Déficit en FIX : 1 UI/kg augmente le taux de +1 %.",
      keywords: ["Hémophilie B", "FIX", "1%"],
    };
    const deckReport = evaluateSmartDeckQuality([cardA, cardB], hemoSource);
    expect(deckReport.duplicatePairs).toHaveLength(0);
  });

  it("Important #2, #3, #4, #5, #6 : diffère appendReviewLog jusqu'à validation anti-Undo, vérifie { error } + file hors-ligne, annule MCQ invalide sans fabriquer A, garde distractors, et durcit RLS + index deck_id", () => {
    const hookSrc = fs.readFileSync(
      path.join(ROOT, "src/hooks/useSmartSession.ts"),
      "utf8"
    );
    expect(hookSrc).toContain("pendingReviewLogRef");
    expect(hookSrc).toContain("flushPendingReviewLog");

    const storageSrc = fs.readFileSync(
      path.join(ROOT, "src/lib/smart-flashcards/smartStorage.ts"),
      "utf8"
    );
    expect(storageSrc).toContain("IDB_REVIEW_LOGS_PENDING_PREFIX");
    expect(storageSrc).toMatch(/const\s*\{\s*error\s*\}\s*=\s*await\s+untypedTable\("smart_review_logs"\)\.insert/);

    const sharedBatchSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/smart-batch-quality.ts"),
      "utf8"
    );
    expect(sharedBatchSrc).not.toContain('targetIds = ["A"];');

    const clientSrc = fs.readFileSync(
      path.join(ROOT, "src/lib/smart-flashcards/smartAiGenerator.ts"),
      "utf8"
    );
    expect(clientSrc).toContain("Array.isArray(rawCloze.distractors)");
    expect(clientSrc).toContain("Array.isArray(rawMcq.targetIds)");

    const rlsMigPath = path.join(
      ROOT,
      "supabase/migrations/20261226030000_harden_smart_review_logs_rls_and_deck_idx.sql"
    );
    expect(fs.existsSync(rlsMigPath)).toBe(true);
    const rlsSql = fs.readFileSync(rlsMigPath, "utf8");
    expect(rlsSql).toContain("idx_smart_review_logs_deck");
    expect(rlsSql).toContain("FROM public.smart_cards c");
  });
});
