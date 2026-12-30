// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ChapterVerifiedBadge } from "@/components/smart-flashcards/ChapterVerifiedBadge";
import { SmartArenaView } from "@/components/smart-flashcards/SmartArenaView";
import { SmartSettingsModal } from "@/components/smart-flashcards/SmartSettingsModal";
import { SmartSummaryView } from "@/components/smart-flashcards/SmartSummaryView";
import type { UnitCoverageAuditItem } from "@/lib/smart-flashcards/chapterCoverageEngine";
import {
  DEFAULT_SMART_CONFIG,
  type SmartCard,
  type SmartSessionStep,
} from "@/lib/smart-flashcards/types";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_CARD: SmartCard = {
  id: "card-ui-1",
  deckId: "deck-1",
  position: 0,
  subjectTag: "CARDIO",
  courseSection: "I. FA",
  objectiveTitle: "",
  customTags: [],
  difficulty: 2,
  prompt: "Quel score évalue le risque thrombo-embolique dans la FA ?",
  answer: "Le score CHA2DS2-VASc.",
  shortWhyWrong: "CHA2DS2-VASc évalue le risque embolique ; HAS-BLED évalue le risque hémorragique.",
  hint: "Score clinique à 9 points.",
  keywords: ["CHA2DS2-VASc"],
  variants: {
    level1Prompt: "Score thrombo-embolique FA ?",
    level2Prompt: "Score thrombo-embolique FA ?",
    level3Prompt: "Score thrombo-embolique FA ?",
  },
  mcq: {
    mode: "exact",
    question: "Quel score évalue le risque thrombo-embolique dans la FA ?",
    options: [
      { id: "A", text: "CHA2DS2-VASc", isStatementTrue: true },
      { id: "B", text: "Wells", isStatementTrue: false },
      { id: "C", text: "Glasgow", isStatementTrue: false },
      { id: "D", text: "Child-Pugh", isStatementTrue: false },
    ],
    targetIds: ["A"],
  },
  trueFalse: { statement: "CHA2DS2-VASc évalue le risque embolique.", isTrue: true },
  cloze: null,
  categorize: null,
  matching: null,
  openCriteria: [],
  deepDive: {
    expectedSummary: "CHA2DS2-VASc guide l'anticoagulation.",
    coreExplanation: "Recommandé >= 2 chez l'homme, >= 3 chez la femme.",
    distinctionOrCounterExample: "HAS-BLED évalue le risque hémorragique.",
    commonPitfall: "Confondre CHA2DS2-VASc et HAS-BLED.",
    causalChainProTip: "FA → stase auriculaire → thrombus → AVC.",
  },
  availableModalities: ["multiple_choice", "true_false", "open_question", "read_understand"],
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

const SAMPLE_STEP: SmartSessionStep = {
  stepKey: "card-ui-1::pass1::0",
  card: SAMPLE_CARD,
  modality: "multiple_choice",
  activeTier: 2,
  effectivePrompt: SAMPLE_CARD.prompt,
  isRemediationPass: false,
  attemptPass: 1,
};

const AUDIT_ITEMS: UnitCoverageAuditItem[] = [
  {
    unit: {
      id: "chap-1::u1",
      index: 0,
      label: "Diapo 1 · Score",
      content: "CHA2DS2-VASc",
      wordCount: 70,
      pageNumber: 1,
    },
    cardCount: 2,
    sessionNumbers: [1],
    isCovered: true,
    readinessPct: 92,
  },
];

describe("Arbitrages Bêta UI — C3 simplifié (pastille unique) & suppression friction A1", () => {
  it("affiche une pastille unique émeraude de couverture et la préparation FSRS dans le popover", () => {
    render(
      <ChapterVerifiedBadge
        coveredCount={1}
        totalUnits={1}
        auditItems={AUDIT_ITEMS}
        readinessPct={92}
      />
    );
    const trigger = screen.getByRole("button", {
      name: /Chapitre entièrement couvert/i,
    });
    expect(trigger.className).toContain("text-emerald-600");

    fireEvent.click(trigger);
    expect(screen.getByText(/Couverture complète vérifiée/i)).toBeTruthy();
    expect(screen.getByText(/Préparation 92%/i)).toBeTruthy();
    expect(screen.getByText("92%")).toBeTruthy();
  });

  it("n'expose plus la friction A1 dans SmartSettingsModal ni dans SmartArenaView et affiche shortWhyWrong sur erreur", () => {
    render(
      <SmartSettingsModal
        isOpen
        config={DEFAULT_SMART_CONFIG}
        inArena={false}
        onClose={vi.fn()}
        onApply={vi.fn()}
      />
    );
    expect(screen.queryByRole("switch", { name: /Confiance avant réponse/i })).toBeNull();
    cleanup();

    render(
      <SmartArenaView
        step={SAMPLE_STEP}
        stepIdx={0}
        totalSteps={4}
        config={{ ...DEFAULT_SMART_CONFIG, confidenceMode: true }}
        movesLeft={0}
        evalState="incorrect"
        attemptFeedback={null}
        hintRevealed={false}
        showDeepDive={false}
        isSettingsOpen={false}
        onToggleDeepDive={vi.fn()}
        onRevealHint={vi.fn()}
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

    expect(screen.queryByRole("group", { name: /Niveau de confiance/i })).toBeNull();
    expect(screen.getByText(/HAS-BLED évalue le risque hémorragique/i)).toBeTruthy();
  });

  it("n'affiche aucun bandeau A1 d'erreurs de conviction dans SmartSummaryView", () => {
    render(
      <SmartSummaryView
        deck={null}
        logs={[]}
        stats={{
          totalUnique: 4,
          firstTryCorrect: 2,
          partial: 0,
          weak: 2,
          masteryPct: 50,
          weakCardIds: ["card-ui-1"],
          resolvedInLoopCount: 0,
        }}
        onRetryWeakCards={vi.fn()}
        onGoToLibrary={vi.fn()}
      />
    );
    expect(screen.queryByText(/erreur.*de conviction/i)).toBeNull();
  });
});
