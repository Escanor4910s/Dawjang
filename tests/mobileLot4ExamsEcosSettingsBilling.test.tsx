// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MobileExamGridDrawer } from "@/components/examen-blanc/MobileExamGridDrawer";
import type { ExamSession } from "@/lib/examenBlancEngine";

const ROOT = path.resolve(__dirname, "..");

afterEach(() => {
  cleanup();
});

const mockExamSession: ExamSession = {
  id: "eb-1",
  title: "Épreuve Blanche Hématologie",
  subtitle: "45 QCM",
  subjectName: "Hématologie",
  durationMin: 60,
  createdAt: Date.now(),
  finished: false,
  lessonTitles: ["Hémophilie"],
  blocks: [
    {
      id: "blk-1",
      kind: "INDEPENDANT",
      header: "Questions isolées",
      items: [
        {
          id: "item-1",
          number: 1,
          format: "QCM",
          stem: "Question 1",
          options: ["A", "B", "C", "D", "E"],
          correctAnswers: ["A"],
          explanation: "Exp",
        },
        {
          id: "item-2",
          number: 2,
          format: "QCM",
          stem: "Question 2",
          options: ["A", "B", "C", "D", "E"],
          correctAnswers: ["B"],
          explanation: "Exp 2",
        },
      ],
    },
  ],
} as unknown as ExamSession;

describe("Lot 4 — Examens Blancs, ECOS, Arène Sociale, Paramètres & Monétisation Mobile", () => {
  it("MobileExamGridDrawer rend la grille optique 6 colonnes et déclenche les contrôles d'épreuve", () => {
    const onOpenChange = vi.fn();
    const onSelectQuestion = vi.fn();
    const onToggleTimer = vi.fn();
    const onToggleCorrection = vi.fn();
    const onToggleAtkinson = vi.fn();
    const onExportPdf = vi.fn();
    const onFinishAndSave = vi.fn();

    render(
      <MobileExamGridDrawer
        open
        onOpenChange={onOpenChange}
        session={mockExamSession}
        answers={{ "item-1": ["A"] }}
        flaggedItemIds={new Set(["item-2"])}
        revealed={false}
        examStats={{ found: 0, wrong: 0, total: 2, answered: 1, remaining: 1, pct: 50 }}
        timerRunning
        timerFormatted="59:42"
        atkinsonEnabled={false}
        canOpenCourse={false}
        onSelectQuestion={onSelectQuestion}
        onToggleTimer={onToggleTimer}
        onToggleCorrection={onToggleCorrection}
        onToggleAtkinson={onToggleAtkinson}
        onExportPdf={onExportPdf}
        onFinishAndSave={onFinishAndSave}
      />
    );

    expect(screen.getByText("Grille optique")).toBeTruthy();
    expect(screen.getByText("59:42")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "2" }));
    expect(onSelectQuestion).toHaveBeenCalledWith("item-2");

    fireEvent.click(screen.getByText("Pause chrono"));
    expect(onToggleTimer).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("Clôturer & Corriger la copie"));
    expect(onFinishAndSave).toHaveBeenCalledTimes(1);
  });

  it("Audit statique Lot 4 : ExamenBlanc, Exams, Ecos, EcgMonitor, Planning, Stats, Predictions, Duels, DuelGame, CommunityChat, Settings, Subscription, ChariowCheckoutModal", () => {
    const eb = fs.readFileSync(path.join(ROOT, "src/pages/ExamenBlanc.tsx"), "utf8");
    expect(eb).toContain('useHideMobileBottomNav(activeView === "exam" && Boolean(activeSession))');
    expect(eb).toContain("<MobileActionDock");
    expect(eb).toContain("<MobileExamGridDrawer");
    expect(eb).toContain("top-[calc(52px+env(safe-area-inset-top,0px))] md:top-0");

    const exams = fs.readFileSync(path.join(ROOT, "src/pages/Exams.tsx"), "utf8");
    expect(exams).toContain('useHideMobileBottomNav(phase === "running")');
    expect(exams).toContain("<MobileActionDock>");

    const ecos = fs.readFileSync(path.join(ROOT, "src/pages/Ecos.tsx"), "utf8");
    expect(ecos).toContain("useHideMobileBottomNav(Boolean(selectedCase && !isFinished))");
    expect(ecos).toContain("mobileEcosTab");

    const ecg = fs.readFileSync(path.join(ROOT, "src/components/ecos/EcgMonitor.tsx"), "utf8");
    expect(ecg).toContain("grid-cols-2 sm:grid-cols-4");

    const planning = fs.readFileSync(path.join(ROOT, "src/pages/Planning.tsx"), "utf8");
    expect(planning).toContain("snap-x");
    expect(planning).toContain("min-w-[84px] shrink-0 snap-start md:min-w-0");

    const stats = fs.readFileSync(path.join(ROOT, "src/pages/Stats.tsx"), "utf8");
    expect(stats).toContain("grid-cols-3 gap-2 sm:gap-4");

    const preds = fs.readFileSync(path.join(ROOT, "src/pages/Predictions.tsx"), "utf8");
    expect(preds).toContain("grid grid-cols-3 gap-1.5 w-full sm:w-auto sm:flex");

    const duels = fs.readFileSync(path.join(ROOT, "src/pages/Duels.tsx"), "utf8");
    expect(duels).toContain('useHideMobileBottomNav(view === "arena")');
    expect(duels).toContain("<MobileActionDock>");

    const duelGame = fs.readFileSync(path.join(ROOT, "src/pages/DuelGame.tsx"), "utf8");
    expect(duelGame).toContain('useHideMobileBottomNav(duel?.status === "active")');

    const comm = fs.readFileSync(path.join(ROOT, "src/components/CommunityChat.tsx"), "utf8");
    expect(comm).toContain("scrollbar-none");
    expect(comm).toContain("p-4 sm:p-6");

    const settings = fs.readFileSync(path.join(ROOT, "src/pages/Settings.tsx"), "utf8");
    expect(settings).toContain("dawjangSettingsMobilePill");
    expect(settings).toContain('aria-label="Sections des paramètres"');
    expect(settings).toContain("hidden lg:block");

    const sub = fs.readFileSync(path.join(ROOT, "src/pages/Subscription.tsx"), "utf8");
    expect(sub).toContain("grid-cols-3 gap-2.5 sm:gap-8");
    expect(sub).toContain("order-first lg:order-none");

    const checkout = fs.readFileSync(
      path.join(ROOT, "src/components/checkout/ChariowCheckoutModal.tsx"),
      "utf8"
    );
    expect(checkout).toContain("rounded-t-[24px] rounded-b-none sm:rounded-2xl");
    expect(checkout).toContain("sticky bottom-0");
  });
});
