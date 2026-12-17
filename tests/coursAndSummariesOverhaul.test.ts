import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  buildCleanCoursePreview,
  buildCleanSummaryExcerpt,
  cleanUploadedFileTitle,
  countSummaryObjectives,
  countSummaryTables,
  estimateReadingMinutes,
  groupItemsBySubject,
  isArgonSummary,
  normalizeEntityKey,
} from "@/lib/studioLibraryHelpers";
import {
  COURSES_STORAGE_KEY,
  formatCourseDate,
  getSavedCourses,
} from "@/pages/Library";

const ROOT = path.resolve(__dirname, "..");

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Studio Library & Summaries Helpers", () => {
  it("normalizes accents and punctuation for cross-linking courses, summaries and folders", () => {
    expect(normalizeEntityKey("Hématologie — Anémies & Hémostase!")).toBe(
      "hematologie anemies hemostase"
    );
    expect(normalizeEntityKey("  Cardiologie  ")).toBe("cardiologie");
  });

  it("estimates reading time safely with a 1-minute floor", () => {
    expect(estimateReadingMinutes(0)).toBe(1);
    expect(estimateReadingMinutes(210)).toBe(1);
    expect(estimateReadingMinutes(630)).toBe(3);
    expect(estimateReadingMinutes(Number.NaN)).toBe(1);
  });

  it("cleans slide/page markers out of course previews and trims file names", () => {
    const raw = "--- Diapositive 1 ---\n# Hémophilie\n**Définition** : trouble de la coagulation.";
    expect(buildCleanCoursePreview(raw)).toBe("Hémophilie Définition : trouble de la coagulation.");
    expect(cleanUploadedFileTitle("04_Hemophilie-et_autres.pdf")).toBe("04 Hemophilie et autres");
  });

  it("strips structural banners and markup from summary excerpts", () => {
    const md = [
      "@SYNTHESE_META_TITLE: Hémophilie",
      "=== PARTIE I : AUDIT ===",
      "=== OBJECTIF 1 : Définir l'hémophilie ===",
      "★ Probabilité de sortie : 95%",
      "L'hémophilie A est un déficit constitutionnel en facteur VIII.",
    ].join("\n");
    expect(buildCleanSummaryExcerpt(md)).toBe(
      "L'hémophilie A est un déficit constitutionnel en facteur VIII."
    );
  });

  it("counts summary objectives, tables and detects Argon audit summaries accurately", () => {
    const md = [
      "## Objectifs pédagogiques",
      "## Objectif 1 : Définir l'anémie",
      "| Paramètre | Seuil |",
      "| --- | --- |",
      "| Hb homme | < 13 g/dL |",
      "## Objectif 2 : Traitement",
    ].join("\n");

    expect(countSummaryObjectives(md)).toBe(2);
    expect(countSummaryTables(md)).toBe(1);
    expect(isArgonSummary({ doctrineLabel: "Protocole Argon", htmlContent: md })).toBe(true);
    expect(isArgonSummary({ doctrineLabel: "Fidèle aux Objectifs", htmlContent: md })).toBe(false);
  });

  it("groups items into sorted discipline folders with aggregated word counts", () => {
    const groups = groupItemsBySubject([
      { subject: "Pneumologie", wordCount: 400 },
      { subject: "Hématologie", wordCount: 700 },
      { subject: "hématologie", wordCount: 500 },
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0].name).toBe("Hématologie");
    expect(groups[0].items).toHaveLength(2);
    expect(groups[0].totalWords).toBe(1200);
    expect(groups[1].name).toBe("Pneumologie");
  });
});

describe("Library Persistence & External Sync Contract", () => {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, String(val));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };

  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, "localStorage", {
      value: mockLocalStorage,
      configurable: true,
      writable: true,
    });
  });

  it("reads newly saved courses written externally to COURSES_STORAGE_KEY", () => {
    const customCourse = {
      id: "course-ext-1",
      code: "HEMATO",
      title: "Hémophilie A et B",
      subject: "Hématologie",
      updatedAt: "Aujourd'hui",
      wordCount: 950,
      content: "Déficit héréditaire en facteur VIII ou IX lié à l'X.",
    };
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify([customCourse]));

    const loaded = getSavedCourses();
    expect(loaded.some((c) => c.id === "course-ext-1")).toBe(true);
    expect(formatCourseDate("2026-10-21")).toMatch(/2026/);
  });
});

describe("Anti-AI-Slop, 7-Theme Token & Bug-Fix Structural Guards", () => {
  const TARGET_FILES = [
    "src/pages/Library.tsx",
    "src/pages/Summaries.tsx",
    "src/pages/GenerateSummary.tsx",
    "src/pages/SummaryView.tsx",
    "src/components/ObjectiveExamBatchUploader.tsx",
    "src/components/synthesis/EditorView.tsx",
    "src/components/synthesis/ObjectivesRenderer.tsx",
  ];

  it("contains zero transition-all, zero bg-primary text-white, and zero hardcoded studio hexes", () => {
    const forbidden = [
      "transition-all",
      "bg-primary text-white",
      "#881337",
      "#18181B",
      "#FAF8F5",
      "#52525B",
      "#71717A",
      "#2E6F4E",
      "#1E2530",
      "#1E3A8A",
      "#0F172A",
    ];

    for (const rel of TARGET_FILES) {
      const src = readSrc(rel);
      for (const token of forbidden) {
        expect(src, `${rel} should not contain ${token}`).not.toContain(token);
      }
    }
  });

  it("uses debounced silent autosave in EditorView and unified notificationHub instead of sonner", () => {
    const editorSrc = readSrc("src/components/synthesis/EditorView.tsx");
    expect(editorSrc).not.toContain('from "sonner"');
    expect(editorSrc).toContain("scheduleAutoSave");
    expect(editorSrc).toContain("flushPendingSave");
    expect(editorSrc).toContain("{ silent: true }");
  });

  it("ensures Layout.tsx grants full-bleed self-centered layout parity to /courses and /generate-summary", () => {
    const layoutSrc = readSrc("src/components/Layout.tsx");
    expect(layoutSrc).toContain('location.pathname.startsWith("/courses")');
    expect(layoutSrc).toContain('location.pathname.startsWith("/generate-summary")');
    expect(layoutSrc).toContain('location.pathname.startsWith("/library")');
    expect(layoutSrc).toContain('location.pathname.startsWith("/summaries")');
  });
});
