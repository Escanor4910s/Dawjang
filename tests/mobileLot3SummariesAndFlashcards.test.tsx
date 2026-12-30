// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MobileSummaryDrawer } from "@/components/synthesis/MobileSummaryDrawer";

const ROOT = path.resolve(__dirname, "..");

afterEach(() => {
  cleanup();
});

describe("Lot 3 — Résumés & Flashcards Mobile", () => {
  it("MobileSummaryDrawer navigue entre Plan et Outils, ajuste le zoom et déclenche les exports", () => {
    const onOpenChange = vi.fn();
    const onSelectHeading = vi.fn();
    const onZoomChange = vi.fn();
    const onToggleInlineEdit = vi.fn();
    const onExportPdf = vi.fn();
    const onOpenPdfOptions = vi.fn();
    const onExportWord = vi.fn();
    const onCopyPlain = vi.fn();

    render(
      <MobileSummaryDrawer
        open
        onOpenChange={onOpenChange}
        initialTab="outline"
        title="Synthèse Hémophilie"
        headings={[
          { anchorId: "sec-1", index: 1, title: "Objectif 1 : Définir" },
          { anchorId: "sec-2", index: 2, title: "Objectif 2 : Diagnostic" },
        ]}
        zoomPercent={100}
        isInlineEditing={false}
        supportsDirectSheetFormatting
        isReviewedToday={false}
        hasPart2Insights
        isRemMode1
        isExportingPdf={false}
        copied={false}
        onSelectHeading={onSelectHeading}
        onZoomChange={onZoomChange}
        onToggleInlineEdit={onToggleInlineEdit}
        onExportPdf={onExportPdf}
        onOpenPdfOptions={onOpenPdfOptions}
        onExportWord={onExportWord}
        onCopyPlain={onCopyPlain}
      />
    );

    expect(screen.getByText("Plan (2)")).toBeTruthy();
    fireEvent.click(screen.getByText("Diagnostic"));
    expect(onSelectHeading).toHaveBeenCalledWith("sec-2");

    fireEvent.click(screen.getByText("Outils"));
    fireEvent.click(screen.getByRole("button", { name: "Augmenter la taille du texte" }));
    expect(onZoomChange).toHaveBeenCalledWith(110);

    fireEvent.click(screen.getByText("Éditer sur place"));
    expect(onToggleInlineEdit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("Télécharger en PDF"));
    expect(onExportPdf).toHaveBeenCalledTimes(1);
  });

  it("Audit statique Lot 3 : EditorView, SummaryView, RemDocumentRenderer, Summaries, GenerateSummary, StudySessionPlayer, Flashcards, FlashcardStudio, CourseSourceHighlightSheet, SmartArenaView, SmartSettingsModal, SmartDeckDetailView", () => {
    const editor = fs.readFileSync(
      path.join(ROOT, "src/components/synthesis/EditorView.tsx"),
      "utf8"
    );
    expect(editor).toContain("useMobileFocusChrome(true");
    expect(editor).toContain("useMobileMorphDock(editorMorphDockNode");
    expect(editor).toContain("<MobileSummaryDrawer");
    expect(editor).toContain("hidden md:block");

    const summaryView = fs.readFileSync(path.join(ROOT, "src/pages/SummaryView.tsx"), "utf8");
    expect(summaryView).toContain("px-2 sm:px-6 lg:px-8 py-3 sm:py-7 pb-24");

    const remRenderer = fs.readFileSync(
      path.join(ROOT, "src/components/synthesis/RemDocumentRenderer.tsx"),
      "utf8"
    );
    expect(remRenderer).toContain("pl-0 sm:pl-5");
    expect(remRenderer).toContain("pl-1.5 sm:pl-6");
    expect(remRenderer).toContain("grid-cols-[34px_minmax(0,1fr)] sm:grid-cols-[44px_minmax(0,1fr)]");

    const summaries = fs.readFileSync(path.join(ROOT, "src/pages/Summaries.tsx"), "utf8");
    expect(summaries).toContain("fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6");

    const genSummary = fs.readFileSync(path.join(ROOT, "src/pages/GenerateSummary.tsx"), "utf8");
    expect(genSummary).toContain("grid w-full grid-cols-2");

    const player = fs.readFileSync(
      path.join(ROOT, "src/components/flashcards/StudySessionPlayer.tsx"),
      "utf8"
    );
    expect(player).toContain("useMobileFocusChrome(true");
    expect(player).toContain("useMobileMorphDock(flashcardMorphDockNode");
    expect(player).toContain("Plus d'options de session");

    const flashcards = fs.readFileSync(path.join(ROOT, "src/pages/Flashcards.tsx"), "utf8");
    expect(flashcards).toContain("grid w-full grid-cols-3");

    const studio = fs.readFileSync(
      path.join(ROOT, "src/components/flashcards/FlashcardStudio.tsx"),
      "utf8"
    );
    expect(studio).toContain("w-full sm:w-auto sm:min-w-[260px]");

    const sheet = fs.readFileSync(
      path.join(ROOT, "src/components/flashcards/CourseSourceHighlightSheet.tsx"),
      "utf8"
    );
    expect(sheet).toContain("rounded-t-[24px]");

    const arena = fs.readFileSync(
      path.join(ROOT, "src/components/smart-flashcards/SmartArenaView.tsx"),
      "utf8"
    );
    expect(arena).toContain("useHideMobileBottomNav(true)");
    expect(arena).toContain("<MobileActionDock");

    const smartModal = fs.readFileSync(
      path.join(ROOT, "src/components/smart-flashcards/SmartSettingsModal.tsx"),
      "utf8"
    );
    expect(smartModal).toContain("rounded-t-[24px] rounded-b-none sm:rounded-2xl");

    const deckDetail = fs.readFileSync(
      path.join(ROOT, "src/components/smart-flashcards/SmartDeckDetailView.tsx"),
      "utf8"
    );
    expect(deckDetail).toContain("flex w-full sm:w-auto items-center gap-2 shrink-0");
  });
});
