import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildUnitCoverageAudit,
  computeChapterCertification,
  computeChapterCoverageState,
} from "../chapterCoverageEngine";
import type { SmartDeckSection } from "../courseOutline";
import type { SmartCard, SmartCardProgress } from "../types";

const ROOT = path.resolve(__dirname, "../../../..");

function makeChapter(): SmartDeckSection {
  const words = (p: string, n: number) =>
    Array.from({ length: n }, (_, i) => `${p}_${i}`).join(" ");
  const content = [
    `--- Diapositive 1 ---\nPhysiopathologie cardiaque. ${words("cardio", 70)}`,
    `--- Diapositive 2 ---\nTraitement anticoagulant. ${words("anticoag", 70)}`,
  ].join("\n\n");
  return {
    id: "chap-1",
    index: 0,
    title: "I. Fibrillation atriale",
    subSections: [],
    content,
    wordCount: content.split(/\s+/).length,
    pageStart: 1,
    pageEnd: 2,
    status: "generated",
    generatedCount: 2,
  };
}

function makeCard(id: string, unitId: string): SmartCard {
  const now = Date.now();
  return {
    id,
    deckId: "deck-1",
    sectionId: "chap-1",
    sourceUnitIds: [unitId],
    position: 0,
    subjectTag: "CARDIO",
    courseSection: "I. Fibrillation atriale",
    objectiveTitle: "",
    customTags: [],
    difficulty: 2,
    prompt: `Question ${id}`,
    answer: `Réponse ${id}`,
    hint: "Indice",
    keywords: [unitId],
    variants: { level1Prompt: "Q", level2Prompt: "Q", level3Prompt: "Q" },
    mcq: null,
    trueFalse: null,
    cloze: null,
    categorize: null,
    matching: null,
    openCriteria: [],
    deepDive: {
      expectedSummary: "S",
      coreExplanation: "E",
      distinctionOrCounterExample: "",
      commonPitfall: "",
      causalChainProTip: "",
    },
    availableModalities: ["open_question", "read_understand"],
    createdAt: now,
    updatedAt: now,
  };
}

describe("Lot 1 — C3 (Couvert vs Maîtrisé), B4 (Journal de révisions SQL & Storage) & E2 (Validation souple)", () => {
  it("distingue strictement none, covered (100 % couvert mais non maîtrisé) et mastered (100 % couvert + maîtrisé FSRS)", () => {
    const chapter = makeChapter();
    const cards = [makeCard("c1", "chap-1::u1"), makeCard("c2", "chap-1::u2")];
    const covPartial = computeChapterCoverageState(chapter, [cards[0]]);
    const covFull = computeChapterCoverageState(chapter, cards);

    expect(computeChapterCertification({ coverage: covPartial, stage: "mastered" })).toBe("none");
    expect(computeChapterCertification({ coverage: covFull, stage: "in_progress" })).toBe("covered");
    expect(computeChapterCertification({ coverage: covFull, stage: "mastered" })).toBe("mastered");

    // Audit par bloc avec progressMap renseigne readinessPct par unité
    const now = Date.now();
    const progressMap: Record<string, SmartCardProgress> = {
      c1: {
        cardId: "c1",
        deckId: "deck-1",
        fsrsState: 2,
        stability: 30,
        fsrsDifficulty: 4,
        elapsedDays: 0,
        scheduledDays: 30,
        reps: 4,
        lapses: 0,
        dueAt: now + 30 * 24 * 60 * 60 * 1000,
        lastReviewAt: now - 1000,
        usedModalities: ["open_question"],
        lastModality: "open_question",
        currentTier: 3,
        timesCorrect: 4,
        timesFailed: 0,
        updatedAt: now,
      },
    };
    const audit = buildUnitCoverageAudit({
      coverage: covFull,
      chapterCards: cards,
      chapterSessions: [],
      progressMap,
    });
    expect(audit[0].readinessPct).toBeGreaterThanOrEqual(80);
    expect(audit[1].readinessPct).toBe(0);
  });

  it("inclut la migration SQL Lot 1 (smart_review_logs append-only + DROP NOT NULL sur smart_cards)", () => {
    const migrationPath = path.join(
      ROOT,
      "supabase/migrations/20261226020000_smart_flashcards_lot1_review_logs_and_soft_cards.sql"
    );
    expect(fs.existsSync(migrationPath)).toBe(true);
    const sql = fs.readFileSync(migrationPath, "utf8");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.smart_review_logs");
    expect(sql).toContain("conviction_error");
    expect(sql).toContain("ALTER COLUMN mcq DROP NOT NULL");
    expect(sql).toContain("ALTER COLUMN true_false DROP NOT NULL");
    expect(sql).toContain("ALTER COLUMN cloze DROP NOT NULL");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
  });

  it("implémente la validation souple (E2) côté Edge Function et client sans jeter une carte sur un sous-format manquant", () => {
    const edgeSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/generate-smart-flashcards/index.ts"),
      "utf8"
    );
    const sharedSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/smart-batch-quality.ts"),
      "utf8"
    );
    expect(edgeSrc).toContain("validateAndSanitizeSmartPayload");
    expect(sharedSrc).toContain('mcq: ValidatedSmartCard["mcq"] = null');
    expect(sharedSrc).toContain('trueFalse: ValidatedSmartCard["trueFalse"] = null');
    expect(sharedSrc).toContain('cloze: ValidatedSmartCard["cloze"] = null');

    const clientSrc = fs.readFileSync(
      path.join(ROOT, "src/lib/smart-flashcards/smartAiGenerator.ts"),
      "utf8"
    );
    expect(clientSrc).not.toContain("!mcq?.options || mcq.options.length !== 4 || !trueFalse?.statement || !cloze?.missingTerm");

    const storageSrc = fs.readFileSync(
      path.join(ROOT, "src/lib/smart-flashcards/smartStorage.ts"),
      "utf8"
    );
    expect(storageSrc).toContain("export async function appendReviewLog");
    expect(storageSrc).toContain("smart_review_logs");
  });
});
