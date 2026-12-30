// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/components/ui/sidebar", () => ({
  useSidebar: () => ({ setOpenMobile: vi.fn() }),
}));

vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({ unreadCount: 0 }),
}));

import {
  MobileChromeProvider,
  useHideMobileBottomNav,
} from "@/contexts/MobileChromeContext";
import { MobileActionDock } from "@/components/mobile/MobileActionDock";
import { MobileBottomNav } from "@/components/mobile/MobileBottomNav";
import { MobileCourseBottomSheet } from "@/components/viewer/MobileCourseBottomSheet";
import { MobilePassationDrawer } from "@/components/quiz/constructeur/MobilePassationDrawer";
import { MobileSummaryDrawer } from "@/components/synthesis/MobileSummaryDrawer";
import { MobileExamGridDrawer } from "@/components/examen-blanc/MobileExamGridDrawer";

const ROOT = path.resolve(__dirname, "..");

beforeEach(() => {
  document.documentElement.style.removeProperty("--mobile-dock-offset");
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const FocusWithDock: React.FC = () => {
  useHideMobileBottomNav(true);
  return (
    <MobileActionDock>
      <button type="button">Valider</button>
    </MobileActionDock>
  );
};

describe("Whole-Branch Review Fix Pass (Critical #1–3 & Important #1–6)", () => {
  it("Critical #2 & Important #5 : --mobile-dock-offset reste élevé quand MobileActionDock est monté et passe à 0px sur une route focus sans dock", async () => {
    // 1. Mode Focus + MobileActionDock -> LiveGenerationOrb doit rester AU-DESSUS du dock (>= 4.5rem)
    const { unmount } = render(
      <MobileChromeProvider>
        <FocusWithDock />
      </MobileChromeProvider>
    );

    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue("--mobile-dock-offset")).toContain("5.25rem");
    });
    unmount();

    // 2. Route focus (/daily-case) sans MobileActionDock -> --mobile-dock-offset descend à env(safe-area-inset-bottom, 0px)
    render(
      <MemoryRouter initialEntries={["/daily-case"]}>
        <MobileChromeProvider>
          <MobileBottomNav />
        </MobileChromeProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue("--mobile-dock-offset")).toBe(
        "env(safe-area-inset-bottom, 0px)"
      );
    });
  });

  it("Critical #1 : ExamenBlanc sépare l'état mobileGridOpen du tiroir desktop leftDrawerOpen", () => {
    const eb = fs.readFileSync(path.join(ROOT, "src/pages/ExamenBlanc.tsx"), "utf8");
    expect(eb).toContain("mobileGridOpen");
    expect(eb).toMatch(/<MobileExamGridDrawer[\s\S]*open=\{mobileGridOpen\}/);
  });

  it("Critical #3 : zéro classe Tailwind v3 invalide (/12, /8, /6, w-68, py-0.2, h-4.5) dans les fichiers modifiés", () => {
    const files = [
      "src/components/UserAvatar.tsx",
      "src/components/MorChatWidget.tsx",
      "src/components/flashcards/FlashcardStudio.tsx",
      "src/components/smart-flashcards/SmartArenaView.tsx",
      "src/pages/ExamenBlanc.tsx",
      "src/components/ecos/EcgMonitor.tsx",
      "src/components/Layout.tsx",
      "src/components/mobile/MobileActionDock.tsx",
      "src/components/mobile/MobileBottomNav.tsx",
      "src/pages/Settings.tsx",
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(src, `${rel} ne doit pas contenir /12`).not.toMatch(/\b(?:bg|ring|border|text)-[a-z0-9-]+\/12\b/);
      expect(src, `${rel} ne doit pas contenir /8`).not.toMatch(/\b(?:bg|ring|border|text)-[a-z0-9-]+\/8\b/);
      expect(src, `${rel} ne doit pas contenir /6`).not.toMatch(/\b(?:bg|ring|border|text)-[a-z0-9-]+\/6\b/);
      expect(src, `${rel} ne doit pas contenir w-68`).not.toMatch(/\bw-68\b/);
      expect(src, `${rel} ne doit pas contenir py-0.2`).not.toMatch(/\bpy-0\.2\b/);
      expect(src, `${rel} ne doit pas contenir h-4.5`).not.toMatch(/\bh-4\.5\b/);
    }
  });

  it("Important #1 : tous les tiroirs Vaul incluent DrawerDescription (zéro avertissement Radix Missing Description)", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const mockSeries = {
      id: "s1",
      displayTitle: "Test",
      questions: [],
      userAnswers: {},
    } as never;
    const mockExam = {
      id: "e1",
      finished: false,
      blocks: [],
    } as never;

    render(
      <>
        <MobilePassationDrawer
          open
          onOpenChange={vi.fn()}
          series={mockSeries}
          safeIdx={0}
          displayedCompletedCount={0}
          totalQuestions={0}
          accuracyPct={0}
          hasAnsweredAny={false}
          examMode={false}
          examSecondsLeft={null}
          passationLayout="focused"
          canAppendMore={false}
          hasNextChapter={false}
          isGenerating={false}
          isExportingPdf={false}
          onJumpToQuestion={vi.fn()}
          onLayoutChange={vi.fn()}
          onToggleExamMode={vi.fn()}
          onAppendQuestions={vi.fn()}
          onExportPdf={vi.fn()}
          onResetSeries={vi.fn()}
          onFinishSeries={vi.fn()}
        />
        <MobileSummaryDrawer
          open
          onOpenChange={vi.fn()}
          title="Test"
          headings={[]}
          zoomPercent={100}
          isInlineEditing={false}
          supportsDirectSheetFormatting={false}
          isReviewedToday={false}
          hasPart2Insights={false}
          isRemMode1={false}
          isExportingPdf={false}
          copied={false}
          onSelectHeading={vi.fn()}
          onZoomChange={vi.fn()}
          onToggleInlineEdit={vi.fn()}
          onExportPdf={vi.fn()}
          onOpenPdfOptions={vi.fn()}
          onExportWord={vi.fn()}
          onCopyPlain={vi.fn()}
        />
        <MobileExamGridDrawer
          open
          onOpenChange={vi.fn()}
          session={mockExam}
          answers={{}}
          flaggedItemIds={new Set()}
          revealed={false}
          examStats={{ found: 0, wrong: 0, total: 0, answered: 0, remaining: 0, pct: 0 }}
          timerRunning={false}
          timerFormatted="00:00"
          atkinsonEnabled={false}
          canOpenCourse={false}
          onSelectQuestion={vi.fn()}
          onToggleTimer={vi.fn()}
          onToggleCorrection={vi.fn()}
          onToggleAtkinson={vi.fn()}
          onExportPdf={vi.fn()}
          onFinishAndSave={vi.fn()}
        />
      </>
    );

    const missingDescWarnings = warnSpy.mock.calls.filter((args) =>
      String(args[0] || "").includes("Missing `Description`")
    );
    expect(missingDescWarnings).toHaveLength(0);

    const navSrc = fs.readFileSync(
      path.join(ROOT, "src/components/mobile/MobileBottomNav.tsx"),
      "utf8"
    );
    expect((navSrc.match(/<DrawerDescription\b/g) || []).length).toBeGreaterThanOrEqual(3);
  });

  it("Important #2, #3, #4, #6 : MOR stacking + Escape/dialog, Passation progress bar clearance, MobileCourseBottomSheet scroll-lock + upward drag, SmartSettingsModal backdrop close, multi-select flex-wrap", () => {
    // MobileCourseBottomSheet locks main scroll container
    const main = document.createElement("main");
    main.setAttribute("data-app-scroll-container", "true");
    document.body.appendChild(main);
    try {
      const { unmount } = render(
        <MobileCourseBottomSheet isOpen onClose={vi.fn()}>
          <div>Doc</div>
        </MobileCourseBottomSheet>
      );
      expect(main.style.overflowY).toBe("hidden");
      unmount();
      expect(main.style.overflowY).toBe("");
    } finally {
      main.remove();
    }

    const sheetSrc = fs.readFileSync(
      path.join(ROOT, "src/components/viewer/MobileCourseBottomSheet.tsx"),
      "utf8"
    );
    expect(sheetSrc).not.toContain("Math.max(0, dragOffsetY)");

    const morSrc = fs.readFileSync(path.join(ROOT, "src/components/MorChatWidget.tsx"), "utf8");
    expect(morSrc).toContain("z-[45] bg-black/40 backdrop-blur-[2px] md:hidden");
    expect(morSrc).toContain('role="dialog"');
    expect(morSrc).toContain('e.key === "Escape"');

    const passSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PassationWorkspace.tsx"),
      "utf8"
    );
    expect(passSrc).toContain("useMobileMorphDock(morphDockControls, displayedProgressPct");

    const smartModalSrc = fs.readFileSync(
      path.join(ROOT, "src/components/smart-flashcards/SmartSettingsModal.tsx"),
      "utf8"
    );
    expect(smartModalSrc).toContain("onClick={onClose}");

    const libSrc = fs.readFileSync(path.join(ROOT, "src/pages/Library.tsx"), "utf8");
    expect(libSrc).toContain("flex-wrap");

    const sumSrc = fs.readFileSync(path.join(ROOT, "src/pages/Summaries.tsx"), "utf8");
    expect(sumSrc).toContain("flex-wrap");

    const highlightSheetSrc = fs.readFileSync(
      path.join(ROOT, "src/components/flashcards/CourseSourceHighlightSheet.tsx"),
      "utf8"
    );
    expect(highlightSheetSrc).toContain('role="dialog"');
    expect(highlightSheetSrc).toContain('aria-modal="true"');
    expect(highlightSheetSrc).toContain('data-mobile-sheet="true"');
    expect(highlightSheetSrc).toContain("bg-black/40");
  });
});
