// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SmartArenaView } from "@/components/smart-flashcards/SmartArenaView";
import { SmartDeckDetailView } from "@/components/smart-flashcards/SmartDeckDetailView";
import { SmartSummaryView } from "@/components/smart-flashcards/SmartSummaryView";
import { SmartBuilderView } from "@/components/smart-flashcards/SmartBuilderView";
import { SmartChapterConfigModal } from "@/components/smart-flashcards/SmartChapterConfigModal";
import { SmartSettingsModal } from "@/components/smart-flashcards/SmartSettingsModal";
import { CategorizeCard } from "@/components/smart-flashcards/modalities/CategorizeCard";
import { MatchingCard } from "@/components/smart-flashcards/modalities/MatchingCard";
import { CourseSourceSidebar } from "@/components/smart-flashcards/CourseSourceSidebar";
import { ChapterVerifiedBadge } from "@/components/smart-flashcards/ChapterVerifiedBadge";
import type {
  ChapterCoverageState,
  UnitCoverageAuditItem,
} from "@/lib/smart-flashcards/chapterCoverageEngine";
import type { SmartDeckSection } from "@/lib/smart-flashcards/courseOutline";
import {
  DEFAULT_SMART_CONFIG,
  type SmartCard,
  type SmartDeck,
  type SmartSessionLog,
  type SmartSessionStep,
} from "@/lib/smart-flashcards/types";

const ROOT = path.resolve(__dirname, "../../../..");

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
    },
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const CARD_WITH_WHY: SmartCard = {
  id: "card-a7",
  deckId: "deck-1",
  sectionId: "chap-1",
  sourceUnitIds: ["chap-1::u1"],
  position: 0,
  subjectTag: "HEMATOLOGIE",
  courseSection: "I. Hémophilie",
  objectiveTitle: "Traitement",
  customTags: [],
  difficulty: 2,
  prompt: "Quel est le rendement plasmatique d'une unité de FVIII par kg ?",
  answer: "1 UI/kg de FVIII augmente le taux plasmatique de +2 %.",
  shortWhyWrong: "FVIII donne +2 % par UI/kg, à ne pas confondre avec FIX (+1 %).",
  hint: "Double du facteur IX.",
  keywords: ["FVIII", "2 %"],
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
  trueFalse: null,
  cloze: null,
  categorize: {
    instruction: "Classez selon le facteur déficitaire",
    categoryA: "Hémophilie A",
    categoryB: "Hémophilie B",
    items: [
      { id: "1", label: "Déficit FVIII", target: "A" },
      { id: "2", label: "Déficit FIX", target: "B" },
      { id: "3", label: "Rendement +2 % / UI/kg", target: "A" },
      { id: "4", label: "Rendement +1 % / UI/kg", target: "B" },
    ],
  },
  matching: {
    instruction: "Associez chaque facteur",
    pairs: [
      { id: "p1", left: "FVIII", right: "+2 % / UI/kg" },
      { id: "p2", left: "FIX", right: "+1 % / UI/kg" },
      { id: "p3", left: "vWF", right: "Chaperon du FVIII" },
    ],
  },
  openCriteria: [],
  deepDive: {
    expectedSummary: "1 UI/kg FVIII = +2 %.",
    coreExplanation: "Explication détaillée complète sur la pharmacocinétique du FVIII.",
    distinctionOrCounterExample: "FIX = +1 %.",
    commonPitfall: "Inverser FVIII et FIX.",
    causalChainProTip: "FVIII -> +2 %.",
  },
  availableModalities: ["multiple_choice", "categorize", "matching", "open_question", "read_understand"],
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

const STEP_WITH_WHY: SmartSessionStep = {
  stepKey: "card-a7::pass1::0",
  card: CARD_WITH_WHY,
  modality: "multiple_choice",
  activeTier: 2,
  effectivePrompt: CARD_WITH_WHY.prompt,
  isRemediationPass: false,
  attemptPass: 1,
};

function makeChapter(id: string, title: string, content: string): SmartDeckSection {
  return {
    id,
    index: 0,
    title,
    subSections: [
      { id: `${id}-s1`, title: "1. Physiopathologie", wordCount: 70, pageStart: 1 },
      { id: `${id}-s2`, title: "2. Prise en charge", wordCount: 70, pageStart: 2 },
    ],
    content,
    wordCount: content.split(/\s+/).length,
    pageStart: 1,
    pageEnd: 2,
    status: "generated",
    generatedCount: 1,
  };
}

describe("A7 — Explication flash 1 phrase après erreur & suppression friction A1", () => {
  it("affiche shortWhyWrong après une erreur, laisse deepDive replié derrière « Expliquer », et n'affiche jamais de barre de confiance A1", () => {
    const onToggleDeepDive = vi.fn();

    render(
      <SmartArenaView
        step={STEP_WITH_WHY}
        stepIdx={0}
        totalSteps={4}
        config={{ ...DEFAULT_SMART_CONFIG, confidenceMode: true }}
        movesLeft={0}
        evalState="incorrect"
        attemptFeedback={null}
        hintRevealed={false}
        showDeepDive={false}
        isSettingsOpen={false}
        onToggleDeepDive={onToggleDeepDive}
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

    expect(
      screen.getByText("FVIII donne +2 % par UI/kg, à ne pas confondre avec FIX (+1 %).")
    ).toBeTruthy();
    expect(screen.queryByText(/Explication détaillée complète/i)).toBeNull();
    expect(screen.queryByRole("group", { name: /Niveau de confiance/i })).toBeNull();

    const explainBtn = screen.getByRole("button", { name: /Expliquer/i });
    fireEvent.click(explainBtn);
    expect(onToggleDeepDive).toHaveBeenCalledTimes(1);
  });
});

describe("D2 + C4 + C3 simplifié + D5 — SmartDeckDetailView calme, bouton Continuer 1-clic & pastille unique", () => {
  it("affiche le bouton principal Continuer 1-clic, une pastille vérifiée unique émeraude, des métadonnées repliées et role='img' sur les micro-barres", () => {
    const words = (p: string, n: number) =>
      Array.from({ length: n }, (_, i) => `${p}_${i}`).join(" ");
    const chap1Content = [
      `--- Diapositive 1 ---\n${words("hemo", 70)}`,
      `--- Diapositive 2 ---\n${words("traitement", 70)}`,
    ].join("\n\n");
    const chap1 = makeChapter("chap-1", "I. Hémophilie", chap1Content);
    const chap2 = makeChapter(
      "chap-2",
      "II. Maladie de Willebrand",
      `--- Diapositive 3 ---\n${words("willebrand", 70)}`
    );

    const deck: SmartDeck = {
      id: "deck-d2",
      lessonKey: "k",
      title: "Troubles de l'hémostase",
      subjectTag: "HEMATOLOGIE",
      sourceType: "course",
      sections: [chap1, chap2],
      excludedPrompts: [],
      sessionsCompleted: 2,
      averageMastery: 90,
      lastStudiedAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      cards: [
        { ...CARD_WITH_WHY, id: "c1", sectionId: "chap-1", sourceUnitIds: ["chap-1::u1"] },
        { ...CARD_WITH_WHY, id: "c2", sectionId: "chap-1", sourceUnitIds: ["chap-1::u2"] },
      ],
      progress: {},
    };

    const onContinueDeck = vi.fn();
    render(
      <SmartDeckDetailView
        deck={deck}
        chapterSessions={[
          {
            id: "s1",
            chapterId: "chap-1",
            sessionNumber: 1,
            angleId: "fundamentals",
            cardIds: ["c1", "c2"],
            requestedCount: 4,
            scorePct: 88,
            firstTryCount: 2,
            partialCount: 0,
            weakCount: 0,
            completedAt: Date.now(),
          },
        ]}
        dueCount={0}
        examDateMs={null}
        cramMode48h={false}
        isFreePlan={false}
        generatingSectionId={null}
        config={DEFAULT_SMART_CONFIG}
        onBack={vi.fn()}
        onChangeExamDate={vi.fn()}
        onToggleCramMode={vi.fn()}
        onOpenSourceSidebar={vi.fn()}
        onContinueDeck={onContinueDeck}
        onStudyWholeDeck={vi.fn()}
        onStudyChapter={vi.fn()}
        onReplayChapterSession={vi.fn()}
        onStudyLeechesWithCourse={vi.fn()}
        onGenerateChapterSession={vi.fn().mockResolvedValue(undefined)}
      />
    );

    // Bouton principal Continuer 1-clic sans ouvrir de modale
    const continueBtn = screen.getByRole("button", { name: /^Continuer$/i });
    fireEvent.click(continueBtn);
    expect(onContinueDeck).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();

    // Pastille vérifiée unique émeraude (pas de texte ambre/or)
    const badge = screen.getByRole("button", { name: /Chapitre entièrement couvert/i });
    expect(badge.className).toContain("text-emerald-600");
    expect(badge.className).not.toContain("text-amber-600");

    // Micro-barre segmentée accessible (role="img" + aria-label)
    const microBar = screen.getByRole("img", { name: /Couverture.*2\/2 blocs/i });
    expect(microBar).toBeTruthy();

    // Sous-parties et historique repliés par défaut
    expect(screen.queryByText(/1\. Physiopathologie/i)).toBeNull();
    expect(screen.queryByText(/Rejouer/i)).toBeNull();
  });

  it("ChapterVerifiedBadge reste une pastille unique émeraude de couverture (C3 simplifié)", () => {
    const audit: UnitCoverageAuditItem[] = [
      {
        unit: {
          id: "chap-1::u1",
          index: 0,
          label: "Diapo 1",
          content: "Texte",
          wordCount: 70,
          pageNumber: 1,
        },
        cardCount: 2,
        sessionNumbers: [1],
        isCovered: true,
        readinessPct: 92,
      },
    ];
    render(
      <ChapterVerifiedBadge
        coveredCount={1}
        totalUnits={1}
        auditItems={audit}
        readinessPct={92}
      />
    );
    const trigger = screen.getByRole("button", { name: /Chapitre entièrement couvert/i });
    expect(trigger.className).toContain("text-emerald-600");
  });
});

describe("D1 — Bilan de fin de session focalisé (Solide vs Fragile + 1 seul CTA principal)", () => {
  it("distingue Solide vs À consolider et n'affiche qu'un seul CTA principal", () => {
    const logs: SmartSessionLog[] = [
      {
        cardId: "c-ok",
        courseSection: "I. Hémophilie",
        prompt: "Question réussie du premier coup ?",
        modality: "multiple_choice",
        status: "correct",
        movesUsed: 1,
        hintUsed: false,
        wasRemediation: false,
        nextDueAt: Date.now() + 86400000,
        scheduledDays: 1,
      },
      {
        cardId: "c-weak",
        courseSection: "II. Willebrand",
        prompt: "Question fragile à retravailler ?",
        modality: "word_bank",
        status: "incorrect",
        movesUsed: 2,
        hintUsed: false,
        wasRemediation: false,
        nextDueAt: Date.now() + 600000,
        scheduledDays: 0,
      },
    ];

    const onRetryWeak = vi.fn();
    const { rerender } = render(
      <SmartSummaryView
        deck={null}
        logs={logs}
        stats={{
          totalUnique: 2,
          firstTryCorrect: 1,
          partial: 0,
          weak: 1,
          masteryPct: 50,
          weakCardIds: ["c-weak"],
          resolvedInLoopCount: 0,
        }}
        onRetryWeakCards={onRetryWeak}
        onContinueNext={vi.fn()}
        onGoToDeck={vi.fn()}
        onGoToLibrary={vi.fn()}
      />
    );

    expect(screen.getByText(/Ce qui est solide/i)).toBeTruthy();
    expect(screen.getByText(/Ce qui reste fragile/i)).toBeTruthy();
    expect(screen.getByText(/Question fragile à retravailler/i)).toBeTruthy();

    const primaryCta = screen.getByRole("button", { name: /Retravailler mes 1 lacune/i });
    fireEvent.click(primaryCta);
    expect(onRetryWeak).toHaveBeenCalledWith(["c-weak"]);

    // Sans lacunes -> CTA principal "Chapitre suivant" si nextChapterTitle fourni
    const onContinueNext = vi.fn();
    rerender(
      <SmartSummaryView
        deck={null}
        logs={[logs[0]]}
        stats={{
          totalUnique: 1,
          firstTryCorrect: 1,
          partial: 0,
          weak: 0,
          masteryPct: 100,
          weakCardIds: [],
          resolvedInLoopCount: 0,
        }}
        nextChapterTitle="II. Maladie de Willebrand"
        onRetryWeakCards={vi.fn()}
        onContinueNext={onContinueNext}
        onGoToDeck={vi.fn()}
        onGoToLibrary={vi.fn()}
      />
    );
    const nextBtn = screen.getByRole("button", { name: /Chapitre suivant/i });
    fireEvent.click(nextBtn);
    expect(onContinueNext).toHaveBeenCalledTimes(1);
  });
});

describe("0 -> 1 SmartBuilderView, recalibrage 4/8/12, zéro Sparkles & Mobile 375px (D6)", () => {
  it("affiche « Essayer sur un chapitre exemple » uniquement sans paquet et supprime tout Sparkles", () => {
    const onTrySample = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <SmartBuilderView
          remSummaries={[]}
          isGenerating={false}
          generationError={null}
          quotaInfo={null}
          hasExistingDecks={false}
          onTrySampleChapter={onTrySample}
          onClearError={vi.fn()}
          onGenerate={vi.fn().mockResolvedValue(null)}
        />
      </MemoryRouter>
    );

    const sampleBtn = screen.getByRole("button", {
      name: /Essayer sur un chapitre exemple/i,
    });
    fireEvent.click(sampleBtn);
    expect(onTrySample).toHaveBeenCalledTimes(1);

    // Masqué dès que l'utilisateur a déjà au moins 1 paquet
    rerender(
      <MemoryRouter>
        <SmartBuilderView
          remSummaries={[]}
          isGenerating={false}
          generationError={null}
          quotaInfo={null}
          hasExistingDecks
          onTrySampleChapter={onTrySample}
          onClearError={vi.fn()}
          onGenerate={vi.fn().mockResolvedValue(null)}
        />
      </MemoryRouter>
    );
    expect(
      screen.queryByRole("button", { name: /Essayer sur un chapitre exemple/i })
    ).toBeNull();

    // Zéro Sparkles dans SmartBuilderView
    const builderSrc = fs.readFileSync(
      path.join(ROOT, "src/components/smart-flashcards/SmartBuilderView.tsx"),
      "utf8"
    );
    expect(builderSrc).not.toContain("Sparkles");
  });

  it("recalibre SmartChapterConfigModal et SmartSettingsModal sur 4 · 8 · 12 (h-11) et retire le toggle A1", () => {
    const chapter = makeChapter("chap-1", "I. Hémophilie", "Contenu de cours suffisamment long.");
    const cov: ChapterCoverageState = {
      chapterId: "chap-1",
      units: [
        {
          id: "chap-1::u1",
          index: 0,
          label: "Diapo 1",
          content: "Texte",
          wordCount: 70,
          pageNumber: 1,
        },
        {
          id: "chap-1::u2",
          index: 1,
          label: "Diapo 2",
          content: "Texte 2",
          wordCount: 70,
          pageNumber: 2,
        },
      ],
      coveredUnitIds: ["chap-1::u1"],
      uncoveredUnits: [
        {
          id: "chap-1::u2",
          index: 1,
          label: "Diapo 2",
          content: "Texte 2",
          wordCount: 70,
          pageNumber: 2,
        },
      ],
      coveredCount: 1,
      totalUnits: 2,
      coveragePct: 50,
      isFullyCovered: false,
      cardCountByUnitId: { "chap-1::u1": 1, "chap-1::u2": 0 },
    };

    render(
      <SmartChapterConfigModal
        chapter={chapter}
        coverage={cov}
        chapterCards={[CARD_WITH_WHY]}
        progressMap={{}}
        nextSessionNumber={2}
        currentConfig={DEFAULT_SMART_CONFIG}
        isFreePlan={false}
        isSubmitting={false}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );

    const btn4 = screen.getByRole("button", { name: "4" });
    const btn8 = screen.getByRole("button", { name: "8" });
    const btn12 = screen.getByRole("button", { name: "12" });
    expect(btn4.className).toContain("h-11");
    expect(btn8.className).toContain("h-11");
    expect(btn12.className).toContain("h-11");
    expect(screen.queryByRole("button", { name: "16" })).toBeNull();
    expect(screen.getByRole("img", { name: /Couverture/i })).toBeTruthy();

    cleanup();

    render(
      <SmartSettingsModal
        isOpen
        config={DEFAULT_SMART_CONFIG}
        inArena={false}
        onClose={vi.fn()}
        onApply={vi.fn()}
      />
    );
    expect(screen.getByRole("button", { name: "4" }).className).toContain("h-11");
    expect(screen.getByRole("button", { name: "12" }).className).toContain("h-11");
    expect(screen.queryByRole("button", { name: "16" })).toBeNull();
    expect(screen.queryByRole("switch", { name: /Confiance avant réponse/i })).toBeNull();
  });

  it("garantit cibles tactiles >= 44px sur CategorizeCard, MatchingCard et CourseSourceSidebar mobile plein écran", () => {
    render(
      <CategorizeCard
        card={CARD_WITH_WHY}
        stepKey="cat-1"
        evalState="idle"
        onSuccess={vi.fn()}
        onWrong={vi.fn()}
      />
    );
    const catButtons = screen.getAllByRole("button", { name: /Classer Déficit FVIII dans/i });
    expect(catButtons).toHaveLength(2);
    for (const btn of catButtons) {
      expect(btn.className).toContain("min-h-[44px]");
      expect(btn.className).toContain("min-w-[44px]");
    }

    cleanup();

    render(
      <MatchingCard
        card={CARD_WITH_WHY}
        stepKey="match-1"
        evalState="idle"
        isOverlayOpen={false}
        onSuccess={vi.fn()}
        onWrong={vi.fn()}
      />
    );
    const matchBtns = screen.getAllByRole("button", { name: /FVIII/i });
    expect(matchBtns.length).toBeGreaterThanOrEqual(2);
    for (const btn of matchBtns) {
      expect(btn.className).toContain("min-h-[44px]");
    }

    cleanup();

    const demoDeck: SmartDeck = {
      id: "d-side",
      lessonKey: "k",
      title: "Cours",
      subjectTag: "MED",
      sourceType: "text",
      sections: [makeChapter("chap-1", "I. Hémophilie", "Contenu cours.")],
      excludedPrompts: [],
      sessionsCompleted: 0,
      averageMastery: 0,
      lastStudiedAt: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      cards: [],
      progress: {},
    };
    const { container } = render(
      <CourseSourceSidebar deck={demoDeck} activeSectionId="chap-1" onClose={vi.fn()} />
    );
    const aside = container.querySelector("aside");
    expect(aside?.className).toContain("inset-0");
    expect(container.innerHTML).toContain("overscroll-contain");
    const closeBtn = screen.getByRole("button", { name: /Fermer le cours/i });
    expect(closeBtn.className).toContain("min-h-[44px]");
    expect(closeBtn.className).toContain("min-w-[44px]");
  });
});
