// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ChapterVerifiedBadge } from "@/components/smart-flashcards/ChapterVerifiedBadge";
import { SmartChapterConfigModal } from "@/components/smart-flashcards/SmartChapterConfigModal";
import type {
  ChapterCoverageState,
  UnitCoverageAuditItem,
} from "@/lib/smart-flashcards/chapterCoverageEngine";
import type { SmartDeckSection } from "@/lib/smart-flashcards/courseOutline";
import { DEFAULT_SMART_CONFIG } from "@/lib/smart-flashcards/types";

const ROOT = path.resolve(__dirname, "../../../..");

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_AUDIT: UnitCoverageAuditItem[] = [
  {
    unit: {
      id: "chap-1::u1",
      index: 0,
      label: "Diapo 1 · Définitions",
      content: "Texte diapo 1",
      wordCount: 80,
      pageNumber: 1,
    },
    cardCount: 2,
    sessionNumbers: [1],
    isCovered: true,
  },
];

describe("ChapterVerifiedBadge — viewport clamping, a11y focus & dark-mode contrast", () => {
  it("respecte la cible >= 24px, aria-haspopup, clamp mobile 375px et restaure le focus à la fermeture", () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 375,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      writable: true,
      value: 667,
    });

    const onOpenCourseAtUnit = vi.fn();
    render(
      <ChapterVerifiedBadge
        coveredCount={1}
        totalUnits={1}
        auditItems={SAMPLE_AUDIT}
        onOpenCourseAtUnit={onOpenCourseAtUnit}
      />
    );

    const trigger = screen.getByRole("button", {
      name: /Chapitre entièrement couvert/i,
    });
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.className).toContain("w-6");
    expect(trigger.className).toContain("h-6");

    // Simule un titre court sur mobile (badge à x=110..134 sur un écran 375px)
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({
      x: 110,
      y: 140,
      left: 110,
      right: 134,
      top: 140,
      bottom: 164,
      width: 24,
      height: 24,
      toJSON: () => ({}),
    });

    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", {
      name: /Détail de couverture du chapitre/i,
    });
    expect(dialog.className).toContain("fixed");
    const parsedLeft = Number.parseFloat(dialog.style.left);
    expect(Number.isFinite(parsedLeft)).toBe(true);
    expect(parsedLeft).toBeGreaterThanOrEqual(12);

    // Contraste dark mode du checkmark (ne reste pas stroke="white" sur emerald-400)
    const badgeSrc = fs.readFileSync(
      path.join(ROOT, "src/components/smart-flashcards/ChapterVerifiedBadge.tsx"),
      "utf8"
    );
    expect(badgeSrc).not.toMatch(/dark:text-emerald-400[\s\S]*stroke="white"/);

    // Fermeture via Escape restaure le focus sur le déclencheur
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: /Détail de couverture du chapitre/i })
    ).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe("SmartChapterConfigModal — focus trap, focus return & empty chapter subtitle", () => {
  it("piège le focus Tab, restaure le focus à la fermeture et n'affiche pas Approfondissement sur un chapitre vide", () => {
    const emptyChapter: SmartDeckSection = {
      id: "chap-empty",
      index: 0,
      title: "Chapitre vide",
      subSections: [],
      content: "",
      wordCount: 0,
      pageStart: null,
      pageEnd: null,
      status: "locked",
      generatedCount: 0,
    };
    const emptyCoverage: ChapterCoverageState = {
      chapterId: "chap-empty",
      units: [],
      coveredUnitIds: [],
      uncoveredUnits: [],
      coveredCount: 0,
      totalUnits: 0,
      coveragePct: 0,
      isFullyCovered: false,
      cardCountByUnitId: {},
    };

    const opener = document.createElement("button");
    opener.textContent = "Ouvrir";
    document.body.appendChild(opener);
    opener.focus();

    const onClose = vi.fn();
    const { unmount } = render(
      <SmartChapterConfigModal
        chapter={emptyChapter}
        coverage={emptyCoverage}
        chapterCards={[]}
        progressMap={{}}
        nextSessionNumber={1}
        currentConfig={DEFAULT_SMART_CONFIG}
        isFreePlan={false}
        isSubmitting={false}
        onClose={onClose}
        onConfirm={vi.fn()}
      />
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(screen.queryByText(/Approfondissement/i)).toBeNull();

    // Shift+Tab depuis le premier focusable boucle vers le dernier focusable de la modale
    const focusables = dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    expect(focusables.length).toBeGreaterThan(2);
    focusables[0].focus();
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(focusables[focusables.length - 1]);

    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe("Durcissement Backend, Session Hook & Migration SQL", () => {
  it("valide targetUnitIds par allowlist stricte, documente sourceUnitId dans le prompt système et garde courseId + pass-2", () => {
    const edgeSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/generate-smart-flashcards/index.ts"),
      "utf8"
    );

    expect(edgeSrc).toContain("TARGET_UNIT_ID_REGEX");
    expect(edgeSrc).toContain('typeof id === "string"');
    expect(edgeSrc).toContain('"sourceUnitId"');
    expect(edgeSrc).toContain(
      "if (requestedCourseId && !sectionTitle && targetUnitIds.length === 0)"
    );
    expect(edgeSrc).toMatch(
      /batchUnitIds\.slice\(0,\s*(?:Math\.max\(1,\s*)?params\.batchCount\)?/
    );
  });

  it("élimine la closure activeDeck périmée et enregistre les cartes d'extension live dans activeChapterSessionMeta", () => {
    const hookSrc = fs.readFileSync(
      path.join(ROOT, "src/hooks/useSmartSession.ts"),
      "utf8"
    );

    expect(hookSrc).toContain("decksRef");
    expect(hookSrc).toMatch(
      /setActiveChapterSessionMeta\(\s*\(prev\)\s*=>[\s\S]*addedCards/
    );
  });

  it("supprime l'index PostgreSQL dupliqué idx_smart_cards_deck_section_units", () => {
    const dropMigrationPath = path.join(
      ROOT,
      "supabase/migrations/20261226010000_drop_duplicate_smart_cards_section_index.sql"
    );
    expect(fs.existsSync(dropMigrationPath)).toBe(true);
    const dropSql = fs.readFileSync(dropMigrationPath, "utf8");
    expect(dropSql).toContain("DROP INDEX IF EXISTS public.idx_smart_cards_deck_section_units");
  });
});
