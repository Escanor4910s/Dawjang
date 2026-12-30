import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, afterEach } from "vitest";
import { parseCourseDocument } from "@/lib/courseDocumentFormatter";
import { isGenericPlaceholder, SMART_LIBRARY_STORAGE_KEY } from "@/types/smartFlashcards";
import { generationTracker } from "@/contexts/GenerationTrackerContext";

const ROOT = path.resolve(__dirname, "..");

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Overhaul v9 · Lecteur fidèle, Smart Flashcards, Jauge IA & Garde-fous Anti-AI-Slop", () => {
  afterEach(() => {
    vi.useRealTimers();
    for (const job of generationTracker.getSnapshot()) {
      generationTracker.dismissJob(job.id);
    }
  });

  it("reconstruit proprement un cours PowerPoint fragmenté ligne par ligne en diapositives structurées", () => {
    const fragmented = [
      "--- Diapositive 1 ---",
      "Tome 1, page 9, examen",
      "radiologique",
      "• Technique : clichés de face",
      "et de profil",
      "• Analyse des clichés",
      "plan frontal et horizontal",
      "--- Diapositive 2 ---",
      "I. Clinique",
      "La douleur mécanique",
      "apparaît à l'effort et cède",
      "au repos.",
    ].join("\n");

    const parsed = parseCourseDocument(fragmented);
    expect(parsed.isSlideDeck).toBe(true);
    expect(parsed.isMultiPage).toBe(true);
    expect(parsed.pages).toHaveLength(2);

    const slide1 = parsed.pages[0];
    expect(slide1.isSlide).toBe(true);
    const allSlide1Text = slide1.blocks
      .flatMap((b) => (b.items ? b.items : b.text ? [b.text] : []))
      .join(" ");
    expect(allSlide1Text).toContain("Technique : clichés de face et de profil");

    const slide2 = parsed.pages[1];
    expect(slide2.title).toContain("Clinique");
    const para = slide2.blocks.find((b) => b.kind === "paragraph");
    expect(para?.text).toContain("La douleur mécanique apparaît à l'effort et cède au repos.");
  });

  it("rejette les vrais placeholders génériques sans jamais détruire des chaînes médicales françaises", () => {
    expect(isGenericPlaceholder("Catégorie A")).toBe(true);
    expect(isGenericPlaceholder("Élément 1")).toBe(true);
    expect(isGenericPlaceholder("Proposition B")).toBe(true);
    expect(isGenericPlaceholder("Terme manquant")).toBe(true);
    expect(isGenericPlaceholder("")).toBe(true);

    // Chaînes médicales authentiques contenant les mêmes mots-racines : DOIVENT être préservées
    expect(isGenericPlaceholder("Catégorie clinique de la fracture de Pouteau-Colles")).toBe(false);
    expect(isGenericPlaceholder("Élément figuré du sang (réticulocytes)")).toBe(false);
    expect(isGenericPlaceholder("Concept physiopathologique de l'ischémie myocardique")).toBe(false);
    expect(isGenericPlaceholder("Déficit en G6PD lié à l'X")).toBe(false);
  });

  it("GenerationTracker prend en charge les 5 moteurs IA et dissipe automatiquement les tâches terminées", () => {
    vi.useFakeTimers();

    const kinds = ["qcm", "summary", "exam", "flashcards", "smart_flashcards"] as const;
    for (const kind of kinds) {
      const id = generationTracker.startJob({
        id: `v9-${kind}`,
        kind,
        title: `Test ${kind}`,
        stepLabel: "Préparation",
        pct: 15,
        targetRoute: "/dashboard",
      });
      generationTracker.completeJob(id, { stepLabel: "Prêt" });
    }

    expect(generationTracker.getSnapshot()).toHaveLength(5);
    expect(generationTracker.getSnapshot().every((j) => j.status === "completed")).toBe(true);

    // Après expiration du délai d'auto-dissimulation, aucune jauge ne reste figée à l'écran
    vi.advanceTimersByTime(10_000);
    expect(generationTracker.getSnapshot()).toHaveLength(0);
  });

  it("garantit la suppression des préchargeurs bloquants et la sécurité fail-closed des pages Studio", () => {
    const appSrc = readSrc("src/App.tsx");
    expect(appSrc).not.toContain("<SplashScreen");

    const authGuardSrc = readSrc("src/components/AuthGuard.tsx");
    expect(authGuardSrc).not.toContain("Chargement...");

    const communitySrc = readSrc("src/components/CommunityChat.tsx");
    expect(communitySrc).not.toContain("?? true");
    expect(communitySrc).toContain("Boolean(roleHook?.isAdmin)");
    expect(communitySrc).toContain("ExpandableSearch");

    const statsSrc = readSrc("src/pages/Stats.tsx");
    expect(statsSrc).not.toContain("DEFAULT_TOPIC_METRICS");

    const smartSrc = readSrc("src/pages/SmartFlashcardsPage.tsx");
    expect(smartSrc).not.toContain("dawjang_smart_flashcards_library_v4");
    expect(SMART_LIBRARY_STORAGE_KEY).toBe("dawjang_smart_flashcards_library_v3");

    const duelGameSrc = readSrc("src/pages/DuelGame.tsx");
    expect(duelGameSrc).not.toContain('navigate("/duel")');
    expect(duelGameSrc).not.toContain("h-13");
  });

  it("interdit font-serif et transition-all dans les pages Studio refondues", () => {
    const auditedPages = [
      "src/pages/Library.tsx",
      "src/pages/Summaries.tsx",
      "src/pages/GenerateSummary.tsx",
      "src/pages/SummaryView.tsx",
      "src/pages/Flashcards.tsx",
      "src/pages/SmartFlashcardsPage.tsx",
      "src/pages/ExamenBlanc.tsx",
      "src/pages/Exams.tsx",
      "src/pages/Planning.tsx",
      "src/pages/Stats.tsx",
      "src/pages/Predictions.tsx",
      "src/pages/Duels.tsx",
      "src/pages/DuelGame.tsx",
      "src/components/CommunityChat.tsx",
      "src/components/TelegramWidget.tsx",
    ];

    for (const rel of auditedPages) {
      const src = readSrc(rel);
      expect(src, `${rel} ne doit pas contenir font-serif`).not.toMatch(/\bfont-serif\b/);
      expect(src, `${rel} ne doit pas contenir transition-all`).not.toMatch(/\btransition-all\b/);
      expect(src, `${rel} ne doit pas utiliser shadow-xs / shadow-2xs (Tailwind v4)`).not.toMatch(
        /\bshadow-2?xs\b/
      );
    }
  });
});
