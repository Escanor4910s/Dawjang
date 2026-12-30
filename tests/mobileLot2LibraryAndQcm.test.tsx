// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act, waitFor } from "@testing-library/react";
import { MobilePassationDrawer } from "@/components/quiz/constructeur/MobilePassationDrawer";
import { PassationWorkspace } from "@/components/quiz/constructeur/PassationWorkspace";
import type { QuizSeriesSession } from "@/types/quiz";

const ROOT = path.resolve(__dirname, "..");

afterEach(() => {
  cleanup();
});

const mockSeries: QuizSeriesSession = {
  id: "ser-1",
  courseId: "c-1",
  courseRootTitle: "Hémophilie",
  displayTitle: "Hémophilie — Partie 1",
  mode: "entrainement",
  createdAt: Date.now(),
  questions: [
    {
      id: "q1",
      question: "Question 1",
      options: ["A", "B", "C", "D", "E"],
      correctAnswers: ["A"],
      explanation: "Exp 1",
    },
    {
      id: "q2",
      question: "Question 2",
      options: ["A", "B", "C", "D", "E"],
      correctAnswers: ["B"],
      explanation: "Exp 2",
    },
  ],
  userAnswers: {
    q1: { selectedLetters: ["A"], validated: true, isCorrect: true },
  },
} as unknown as QuizSeriesSession;

describe("Lot 2 — Bibliothèque & Moteur QCM Mobile", () => {
  it("MobilePassationDrawer affiche la grille, les contrôles tactiles et appelle onJumpToQuestion / onFinishSeries", () => {
    const onOpenChange = vi.fn();
    const onJumpToQuestion = vi.fn();
    const onLayoutChange = vi.fn();
    const onToggleExamMode = vi.fn();
    const onAppendQuestions = vi.fn();
    const onExportPdf = vi.fn();
    const onResetSeries = vi.fn();
    const onFinishSeries = vi.fn();

    render(
      <MobilePassationDrawer
        open
        onOpenChange={onOpenChange}
        series={mockSeries}
        safeIdx={0}
        displayedCompletedCount={1}
        totalQuestions={2}
        accuracyPct={100}
        hasAnsweredAny
        examMode={false}
        examSecondsLeft={null}
        passationLayout="focused"
        canAppendMore
        hasNextChapter={false}
        isGenerating={false}
        isExportingPdf={false}
        onJumpToQuestion={onJumpToQuestion}
        onLayoutChange={onLayoutChange}
        onToggleExamMode={onToggleExamMode}
        onAppendQuestions={onAppendQuestions}
        onExportPdf={onExportPdf}
        onResetSeries={onResetSeries}
        onFinishSeries={onFinishSeries}
      />
    );

    expect(screen.getByText("Hémophilie — Partie 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Question 2" }));
    expect(onJumpToQuestion).toHaveBeenCalledWith(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByText("+5 QCM"));
    expect(onAppendQuestions).toHaveBeenCalledWith(5);

    fireEvent.click(screen.getByText("Terminer"));
    expect(onFinishSeries).toHaveBeenCalledTimes(1);
  });

  it("Audit statique Lot 2 : PassationWorkspace (Mode Focus + Dock + Drawer), ConstructeurQCM 4-col, StudioComposer, SeriesLibraryView, PartTrackRow, Library, CourseDocumentReader", () => {
    const passation = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PassationWorkspace.tsx"),
      "utf8"
    );
    expect(passation).toContain("useMobileFocusChrome(isPassationActive");
    expect(passation).toContain("useMobileMorphDock(morphDockControls");
    expect(passation).toContain("<MobilePassationDrawer");
    expect(passation).toContain("<ShareVictoryCard");
    expect(passation).toContain("hidden md:block");
    expect(passation).toContain("hidden md:flex flex-wrap");

    const constructeur = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/ConstructeurQCM.tsx"),
      "utf8"
    );
    expect(constructeur).not.toContain("top-[calc(52px+env(safe-area-inset-top,0px))]");
    expect(constructeur).toContain("relative w-full border-b border-border/80 bg-background md:sticky md:top-0");
    expect(constructeur).toContain("grid w-full max-w-[680px] grid-cols-4");

    const composer = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/StudioComposer.tsx"),
      "utf8"
    );
    expect(composer).toContain("grid w-full grid-cols-2 rounded-xl");
    expect(composer).toContain("sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))]");

    const seriesLib = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/SeriesLibraryView.tsx"),
      "utf8"
    );
    expect(seriesLib).toContain("flex max-w-full overflow-x-auto no-scrollbar rounded-xl");
    expect(seriesLib).toContain("sm:inline-flex");

    const partRow = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PartTrackRow.tsx"),
      "utf8"
    );
    expect(partRow).toContain("flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end");

    const library = fs.readFileSync(path.join(ROOT, "src/pages/Library.tsx"), "utf8");
    expect(library).toContain("fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6");

    const reader = fs.readFileSync(
      path.join(ROOT, "src/components/courses/CourseDocumentReader.tsx"),
      "utf8"
    );
    expect(reader).toContain("pt-[env(safe-area-inset-top,0px)]");
    expect(reader).toContain("Affichage par pages");
  });

  it("PassationWorkspace affiche une flèche discrète de retour en haut après défilement en vue liste et remonte en haut au clic", async () => {
    const listSeries: QuizSeriesSession = {
      ...mockSeries,
      questions: [
        {
          id: "q-list-1",
          archetype: "election",
          stem: "Question clinique 1",
          options: [
            { letter: "A", text: "Proposition A" },
            { letter: "B", text: "Proposition B" },
            { letter: "C", text: "Proposition C" },
            { letter: "D", text: "Proposition D" },
            { letter: "E", text: "Proposition E" },
          ],
          correctLetter: "A",
          correctLetters: ["A"],
          globalExplanation: "Explication détaillée 1",
        },
        {
          id: "q-list-2",
          archetype: "election",
          stem: "Question clinique 2",
          options: [
            { letter: "A", text: "Proposition A2" },
            { letter: "B", text: "Proposition B2" },
            { letter: "C", text: "Proposition C2" },
            { letter: "D", text: "Proposition D2" },
            { letter: "E", text: "Proposition E2" },
          ],
          correctLetter: "B",
          correctLetters: ["B"],
          globalExplanation: "Explication détaillée 2",
        },
      ],
      userAnswers: {},
    };

    const main = document.createElement("main");
    main.setAttribute("data-app-scroll-container", "true");
    let currentTop = 0;
    let currentScrollHeight = 820; // page courte : pas de flèche
    Object.defineProperty(main, "scrollHeight", {
      configurable: true,
      get: () => currentScrollHeight,
    });
    Object.defineProperty(main, "clientHeight", { configurable: true, value: 760 });
    Object.defineProperty(main, "scrollTop", {
      configurable: true,
      get: () => currentTop,
      set: (val: number) => {
        currentTop = val;
      },
    });
    const scrollToSpy = vi.fn(({ top }: { top?: number }) => {
      currentTop = top ?? 0;
    });
    (main as unknown as { scrollTo: typeof scrollToSpy }).scrollTo = scrollToSpy;
    document.body.appendChild(main);

    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
      });

    try {
      render(
        <PassationWorkspace
          series={listSeries}
          sourceCourse={null}
          sourceChapters={[]}
          examMode={false}
          examSecondsLeft={null}
          focusedQuestionIndex={0}
          passationLayout="list"
          showDebrief={false}
          struckOptions={{}}
          revealedHints={{}}
          isGenerating={false}
          isExportingPdf={false}
          onFocusIndexChange={vi.fn()}
          onLayoutChange={vi.fn()}
          onToggleExamMode={vi.fn()}
          onPickOption={vi.fn()}
          onToggleStrike={vi.fn()}
          onRevealHint={vi.fn()}
          onValidateQuestion={vi.fn()}
          onRetryQuestion={vi.fn()}
          onLogErrorCause={vi.fn()}
          onFinishSeries={vi.fn()}
          onExitDebrief={vi.fn()}
          onAppendQuestions={vi.fn()}
          onContinueSeries={vi.fn()}
          onAdvanceNextChapter={vi.fn()}
          onReviewMissed={vi.fn()}
          onResetSeries={vi.fn()}
          onExportPdf={vi.fn()}
          onGoToStudio={vi.fn()}
        />
      );

      // Page courte : la flèche n'apparaît jamais
      act(() => {
        currentTop = 50;
        main.dispatchEvent(new Event("scroll"));
      });
      expect(screen.queryByRole("button", { name: "Revenir en haut du QCM" })).toBeNull();

      // Longue vue liste (10-20 QCM) : défilement vers le bas -> la flèche discrète apparaît
      act(() => {
        currentScrollHeight = 3200;
        currentTop = 900;
        main.dispatchEvent(new Event("scroll"));
      });
      const backToTopBtn = screen.getByRole("button", { name: "Revenir en haut du QCM" });
      expect(backToTopBtn).toBeTruthy();

      // Clic : projette directement tout en haut du QCM
      fireEvent.click(backToTopBtn);
      expect(scrollToSpy).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));

      // De retour en haut : la flèche se rétracte proprement après sa transition de sortie
      act(() => {
        currentTop = 0;
        main.dispatchEvent(new Event("scroll"));
      });
      await waitFor(() => {
        expect(screen.queryByRole("button", { name: "Revenir en haut du QCM" })).toBeNull();
      });
    } finally {
      rafSpy.mockRestore();
      main.remove();
    }
  });
});
