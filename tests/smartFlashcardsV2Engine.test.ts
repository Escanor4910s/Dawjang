// tests/smartFlashcardsV2Engine.test.ts
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  MEDICAL_INPUT_LIMITS,
  validateFlashcardsInputs,
} from "../supabase/functions/_shared/medical-input-guard";
import { repairAndParseQuizJson } from "../src/lib/jsonRepair";
import {
  countDueCards,
  createInitialProgress,
  formatNextInterval,
  isCardDue,
  mapOutcomeToFsrsRating,
  scheduleFsrs6Review,
} from "../src/lib/smart-flashcards/fsrsAdapter";
import {
  evaluateClozeInput,
  evaluateMcqSelection,
  evaluateOpenAnswer,
  sattoloDerange,
} from "../src/lib/smart-flashcards/matchingAlgorithms";
import { prepareRemSummaryForSmartCards } from "../src/lib/smart-flashcards/remSummaryBridge";
import {
  buildMasteryRemediationStep,
  buildSessionQueue,
} from "../src/lib/smart-flashcards/sessionEngine";
import {
  DEFAULT_SMART_CONFIG,
  type SmartCard,
  type SmartDeck,
} from "../src/lib/smart-flashcards/types";

const ROOT = path.resolve(__dirname, "..");
const DAY_MS = 24 * 60 * 60 * 1000;

function makeCard(id: string, pos: number, opts?: { withCategorize?: boolean; withMatching?: boolean }): SmartCard {
  const now = Date.now();
  return {
    id,
    deckId: "deck-1",
    position: pos,
    subjectTag: "DROIT",
    courseSection: `Chapitre ${pos + 1}`,
    objectiveTitle: `Objectif ${pos + 1}`,
    customTags: [],
    difficulty: 2,
    prompt: `Quelle est la règle centrale du chapitre ${pos + 1} ?`,
    answer: `La règle centrale ${pos + 1} garantit la sécurité juridique.`,
    hint: "Pensez au principe constitutionnel.",
    keywords: ["sécurité juridique", "principe"],
    variants: {
      level1Prompt: `Niveau 1 — Chapitre ${pos + 1}`,
      level2Prompt: `Niveau 2 — Chapitre ${pos + 1}`,
      level3Prompt: `Niveau 3 — Chapitre ${pos + 1}`,
    },
    mcq: {
      mode: pos % 2 === 0 ? "exact" : "censure",
      question:
        pos % 2 === 0
          ? "Cochez les propositions exactes :"
          : "Cochez la proposition fausse :",
      options: [
        { id: "A", text: "Proposition A", isStatementTrue: true },
        { id: "B", text: "Proposition B", isStatementTrue: false },
        { id: "C", text: "Proposition C", isStatementTrue: true },
        { id: "D", text: "Proposition D", isStatementTrue: false },
      ],
      targetIds: pos % 2 === 0 ? ["A", "C"] : ["B", "D"],
    },
    trueFalse: {
      statement: "La loi rétroactive en matière pénale plus sévère est interdite.",
      isTrue: true,
    },
    cloze: {
      sentenceBefore: "Le principe de",
      missingTerm: "non-rétroactivité",
      acceptedAliases: ["non retroactivite"],
      sentenceMiddle: "protège les justiciables.",
      secondMissingTerm: null,
      secondAcceptedAliases: [],
      sentenceAfter: "",
      distractors: ["proportionnalité", "subsidiarité"],
    },
    categorize: opts?.withCategorize
      ? {
          instruction: "Classez ces normes",
          categoryA: "Bloc de constitutionnalité",
          categoryB: "Normes réglementaires",
          items: [
            { id: "1", label: "DDHC 1789", target: "A" },
            { id: "2", label: "Décret d'application", target: "B" },
            { id: "3", label: "Préambule 1946", target: "A" },
            { id: "4", label: "Arrêté ministériel", target: "B" },
          ],
        }
      : null,
    matching: opts?.withMatching
      ? {
          instruction: "Associez chaque juridiction",
          pairs: [
            { id: "p1", left: "Conseil d'État", right: "Ordre administratif" },
            { id: "p2", left: "Cour de cassation", right: "Ordre judiciaire" },
            { id: "p3", left: "Conseil constitutionnel", right: "Contrôle de constitutionnalité" },
          ],
        }
      : null,
    openCriteria: [
      { id: "c1", label: "Mentionner la non-rétroactivité", keywords: ["non-rétroactivité", "rétroactivité"] },
      { id: "c2", label: "Citer le sigle IV si pertinent", keywords: ["IV"] },
    ],
    deepDive: {
      expectedSummary: "Synthèse attendue.",
      coreExplanation: "Explication détaillée.",
      distinctionOrCounterExample: "Distinction.",
      commonPitfall: "Piège classique.",
      causalChainProTip: "Cause → Effet.",
    },
    availableModalities: [
      "multiple_choice",
      "word_bank",
      "fill_blank",
      "true_false",
      "open_question",
      "read_understand",
      ...(opts?.withCategorize ? (["categorize"] as const) : []),
      ...(opts?.withMatching ? (["matching"] as const) : []),
    ],
    createdAt: now,
    updatedAt: now,
  };
}

describe("Smart Flashcards v2 — FSRS-6, Algorithmes, Session Engine, Sécurité & UI Modulaire", () => {
  describe("P0 — validateFlashcardsInputs (plancher 1 pour 4/8/12/16 & anti-répétition 80)", () => {
    it("respecte exactement count=4 et count=1 (sans forcer à 5) et conserve jusqu'à 80 previousQuestions", () => {
      expect(MEDICAL_INPUT_LIMITS.PREVIOUS_QUESTIONS_MAX).toBe(80);

      const four = validateFlashcardsInputs({
        title: "Cardiologie",
        content: "Contenu de cours valide et suffisamment long pour les Smart Flashcards.",
        count: 4,
        previousQuestions: Array.from({ length: 95 }, (_, i) => `Question déjà posée #${i + 1}`),
      });
      expect("error" in four).toBe(false);
      if (!("error" in four)) {
        expect(four.count).toBe(4);
        expect(four.previousQuestions).toHaveLength(80);
      }

      const one = validateFlashcardsInputs({
        title: "Cardiologie",
        content: "Contenu de cours valide et suffisamment long pour les Smart Flashcards.",
        count: 1,
      });
      expect("error" in one).toBe(false);
      if (!("error" in one)) {
        expect(one.count).toBe(1);
      }
    });
  });

  describe("P0 — repairAndParseQuizJson préserve cards / flashcards", () => {
    it("retourne intact un objet { detectedSubject, cards: [...] } sans le corrompre", () => {
      const payload = JSON.stringify({
        detectedSubject: "DROIT_PENAL",
        cards: [
          {
            prompt: "Définir le principe de légalité criminelle",
            answer: "Nullum crimen, nulla poena sine lege.",
            mcq: { question: "Q", options: [] },
          },
        ],
      });
      const parsed = repairAndParseQuizJson("```json\n" + payload + "\n```");
      expect(parsed.detectedSubject).toBe("DROIT_PENAL");
      expect(Array.isArray(parsed.cards)).toBe(true);
      expect(parsed.cards).toHaveLength(1);
      expect(parsed.cards[0].prompt).toContain("légalité");
    });
  });

  describe("FSRS-6 Adapter", () => {
    it("planifie New -> Learning/Review, gère same-day stability, Lapse -> Relearning et mapOutcomeToFsrsRating", () => {
      const t0 = new Date("2026-12-25T09:00:00Z").getTime();
      const init = createInitialProgress("c1", "d1", 1, t0);
      expect(isCardDue(init, t0)).toBe(true);

      const again = scheduleFsrs6Review(init, 1, 0.9, t0);
      expect(again.nextProgress.fsrsState).toBe(1);
      expect(again.dueAt).toBe(t0 + 10 * 60_000);

      const good = scheduleFsrs6Review(init, 3, 0.9, t0);
      expect(good.nextProgress.fsrsState).toBe(2);
      expect(good.scheduledDays).toBeGreaterThanOrEqual(1);
      expect(isCardDue(good.nextProgress, t0 + 1000)).toBe(false);

      const sameDay = scheduleFsrs6Review(good.nextProgress, 4, 0.9, t0 + 3600_000);
      expect(sameDay.nextProgress.stability).toBeGreaterThanOrEqual(good.nextProgress.stability);

      const lapsed = scheduleFsrs6Review(good.nextProgress, 1, 0.9, t0 + 3 * DAY_MS);
      expect(lapsed.nextProgress.fsrsState).toBe(3);
      expect(lapsed.nextProgress.lapses).toBe(1);

      expect(
        mapOutcomeToFsrsRating({ status: "correct", movesUsed: 1, hintUsed: false, wasRemediation: false })
      ).toBe(4);
      expect(
        mapOutcomeToFsrsRating({ status: "correct", movesUsed: 1, hintUsed: true, wasRemediation: false })
      ).toBe(2);
      expect(
        mapOutcomeToFsrsRating({ status: "incorrect", movesUsed: 2, hintUsed: false, wasRemediation: false })
      ).toBe(1);
      expect(countDueCards(["c1", "c2"], { c1: good.nextProgress }, t0)).toBe(1);
      expect(formatNextInterval(t0 + 2 * DAY_MS, t0)).toBe("2 j");
    });
  });

  describe("Algorithmes : Sattolo, Levenshtein Cloze, MCQ Censure & Rubrique ouverte", () => {
    it("sattoloDerange garantit zéro point fixe sur toutes les tailles >= 2", () => {
      const source = ["A", "B", "C", "D"];
      for (let s = 0; s < 20; s++) {
        const out = sattoloDerange(source, `seed-${s}`);
        expect(out).toHaveLength(4);
        out.forEach((item, idx) => {
          expect(item).not.toBe(source[idx]);
        });
      }
    });

    it("evaluateClozeInput tolère accents, articles, % et 1 faute, mais reste strict sur les chiffres", () => {
      expect(evaluateClozeInput("90 % ATP", "90% ATP").isMatch).toBe(true);
      expect(evaluateClozeInput("la pyruvate kinase", "Pyruvate Kinase").isMatch).toBe(true);
      expect(evaluateClozeInput("PK", "Pyruvate Kinase", ["PK"]).isMatch).toBe(true);

      const fuzzy = evaluateClozeInput("pyruvate kinaze", "Pyruvate Kinase", [], true);
      expect(fuzzy.isMatch).toBe(true);
      expect(fuzzy.isFuzzyAccepted).toBe(true);

      // Sécurité numérique : 10% ne doit JAMAIS valider 90%
      expect(evaluateClozeInput("10% ATP", "90% ATP", [], true).isMatch).toBe(false);
    });

    it("evaluateMcqSelection gère exactement les modes multi-réponses et Censure", () => {
      const exactCard = makeCard("c1", 0); // targetIds = ["A", "C"]
      expect(evaluateMcqSelection(["A", "C"], exactCard.mcq!).isExact).toBe(true);
      expect(evaluateMcqSelection(["A"], exactCard.mcq!).isExact).toBe(false);
      expect(evaluateMcqSelection(["A", "B", "C"], exactCard.mcq!).falsePositivesCount).toBe(1);

      const censureCard = makeCard("c2", 1); // targetIds = ["B", "D"]
      expect(evaluateMcqSelection(["B", "D"], censureCard.mcq!).isExact).toBe(true);
      expect(evaluateMcqSelection(["A", "C"], censureCard.mcq!).isExact).toBe(false);
    });

    it("evaluateOpenAnswer protège les sigles courts par frontières de mots", () => {
      const criteria = [
        { id: "c1", label: "Voie intraveineuse (IV)", keywords: ["IV"] },
        { id: "c2", label: "Mécanisme enzymatique", keywords: ["enzymatique"] },
      ];
      // "activité" contient "iv" en sous-chaîne mais ne doit PAS valider le sigle "IV"
      const falsePosCheck = evaluateOpenAnswer("Une forte activité cellulaire", criteria, []);
      expect(falsePosCheck.criteriaResults[0].matched).toBe(false);

      const realMatch = evaluateOpenAnswer("Injection par voie IV avec action enzymatique.", criteria, []);
      expect(realMatch.status).toBe("correct");
      expect(realMatch.matchedCount).toBe(2);
    });
  });

  describe("Session Engine & Mastery Loop (5A)", () => {
    it("ne duplique jamais les cartes si le deck est plus petit que cardsPerCycle et respecte availableModalities (2B)", () => {
      const deck: SmartDeck = {
        id: "deck-small",
        lessonKey: "lesson::petit-cours",
        title: "Petit cours",
        subjectTag: "DROIT",
        sourceType: "text",
        sections: [],
        excludedPrompts: [],
        sessionsCompleted: 0,
        averageMastery: 0,
        lastStudiedAt: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        cards: [makeCard("c1", 0), makeCard("c2", 1), makeCard("c3", 2)],
        progress: {},
      };

      const queue = buildSessionQueue(deck, {
        ...DEFAULT_SMART_CONFIG,
        cardsPerCycle: 10,
      });
      expect(queue).toHaveLength(3);
      expect(new Set(queue.map((s) => s.card.id)).size).toBe(3);
      // Aucune carte n'a categorize/matching -> ne doit jamais programmer categorize ou matching
      expect(queue.every((s) => s.modality !== "categorize" && s.modality !== "matching")).toBe(true);

      // Mastery Loop réinjecte sous une AUTRE modalité et plafonne à attemptPass < 3
      const rem1 = buildMasteryRemediationStep({
        failedStep: queue[0],
        config: DEFAULT_SMART_CONFIG,
        currentQueueLength: queue.length,
      });
      expect(rem1).not.toBeNull();
      expect(rem1!.isRemediationPass).toBe(true);
      expect(rem1!.modality).not.toBe(queue[0].modality);
      expect(rem1!.attemptPass).toBe(2);

      const rem3 = buildMasteryRemediationStep({
        failedStep: { ...rem1!, attemptPass: 3 },
        config: DEFAULT_SMART_CONFIG,
        currentQueueLength: 5,
      });
      expect(rem3).toBeNull();
    });

    it("prepareRemSummaryForSmartCards aplatit un résumé structuré et extrait les objectifs", () => {
      const out = prepareRemSummaryForSmartCards({
        id: "sum-1",
        title: "Hémophilie",
        subject: "Hématologie",
        rawContent: JSON.stringify({
          sections: [
            {
              title: "Objectif 1 : Définir l'hémophilie",
              content: "Déficit en FVIII ou FIX.",
              examTrap: "Ne pas confondre avec Willebrand.",
            },
          ],
        }),
      });
      expect(out.structuredContent).toContain("Déficit en FVIII ou FIX.");
      expect(out.structuredContent).toContain("[Piège d'examen]");
      expect(out.objectives.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("Sécurité Backend, Migration SQL, P0 Fixes & Architecture Modulaire", () => {
    it("inclut la migration SQL v2 complète avec RLS + les 2 features flashcards & smart_flashcards", () => {
      const sql = fs.readFileSync(
        path.join(ROOT, "supabase", "migrations", "20261225_smart_flashcards_v2.sql"),
        "utf8"
      );
      expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.smart_decks");
      expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.smart_cards");
      expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.smart_card_progress");
      expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.smart_card_reports");
      expect(sql).toContain("'flashcards'");
      expect(sql).toContain("'smart_flashcards'");
      expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    });

    it("aligne plan-utils.ts, sécurise generate-smart-flashcards et corrige Mistral OCR PDF", () => {
      const planUtils = fs.readFileSync(
        path.join(ROOT, "supabase", "functions", "_shared", "plan-utils.ts"),
        "utf8"
      );
      expect(planUtils).toContain('"flashcards"');
      expect(planUtils).toContain('"smart_flashcards"');
      expect(planUtils).toContain("getCorsHeaders");

      const edgeFn = fs.readFileSync(
        path.join(ROOT, "supabase", "functions", "generate-smart-flashcards", "index.ts"),
        "utf8"
      );
      expect(edgeFn).toContain("reserveAiUnits");
      expect(edgeFn).toContain("finalizeAiUnits");
      expect(edgeFn).toContain("checkPersistentAiRateLimit");
      expect(edgeFn).toContain("AbortController");
      expect(edgeFn).toContain("OPENROUTER_API_KEY");
      expect(edgeFn).toContain("callOpenRouterWithFallback");
      expect(edgeFn).toContain("VALID_MODALITIES");
      expect(edgeFn).toContain("modalitiesDirective");
      expect(edgeFn).not.toContain('"google/gemini-2.5-flash"');
      expect(edgeFn).not.toContain("ZONE 2 (Première moitié : Physiopathologie");

      const llmSrc = fs.readFileSync(
        path.join(ROOT, "supabase", "functions", "_shared", "llm.ts"),
        "utf8"
      );
      expect(llmSrc).toContain("OPENROUTER_FALLBACK_MODELS");
      expect(llmSrc).toContain("normalizeOpenRouterModel");
      expect(llmSrc).toContain("modelSupportsTemperature");
      expect(llmSrc).toContain("anthropic/claude-haiku-5.5");

      const builderSrc = fs.readFileSync(
        path.join(ROOT, "src", "components", "smart-flashcards", "SmartBuilderView.tsx"),
        "utf8"
      );
      expect(builderSrc).not.toContain("word_count");

      const flashcardsPageSrc = fs.readFileSync(
        path.join(ROOT, "src", "pages", "Flashcards.tsx"),
        "utf8"
      );
      expect(flashcardsPageSrc).not.toContain("word_count");

      const bridgeSrc = fs.readFileSync(
        path.join(ROOT, "src", "lib", "smart-flashcards", "remSummaryBridge.ts"),
        "utf8"
      );
      expect(bridgeSrc).not.toContain('.select("id, title, subject, content, created_at")');
      expect(bridgeSrc).toContain('.select("id, title, content, metadata, created_at")');

      const fileReader = fs.readFileSync(path.join(ROOT, "src", "hooks", "useFileReader.ts"), "utf8");
      expect(fileReader).toContain("rawBlobToBase64DataUrl");
      expect(fileReader).not.toMatch(/callMistralPdfOcrAI[\s\S]{0,400}await blobToDataUrl\(file\)/);

      const appSrc = fs.readFileSync(path.join(ROOT, "src", "App.tsx"), "utf8");
      expect(appSrc).toContain("clearSmartOfflineCache");
    });

    it("supprime tout contournement mor-chat / fallback démo et éclate SmartFlashcardsPage en composants modulaires", () => {
      const aiClient = fs.readFileSync(
        path.join(ROOT, "src", "lib", "smart-flashcards", "smartAiGenerator.ts"),
        "utf8"
      );
      expect(aiClient).not.toContain("mor-chat");
      expect(aiClient).not.toContain("ENZYMOPATHIES_SMART_DECK");
      expect(aiClient).toContain("enabledModalities");

      const requiredUiFiles = [
        "src/components/flashcards/SmartFlashcardsBanner.tsx",
        "src/components/smart-flashcards/SmartBuilderView.tsx",
        "src/components/smart-flashcards/SmartLibraryView.tsx",
        "src/components/smart-flashcards/SmartDeckDetailView.tsx",
        "src/components/smart-flashcards/SmartChapterConfigModal.tsx",
        "src/components/smart-flashcards/CourseSourceSidebar.tsx",
        "src/components/smart-flashcards/SmartArenaView.tsx",
        "src/components/smart-flashcards/SmartSummaryView.tsx",
        "src/components/smart-flashcards/SmartSettingsModal.tsx",
        "src/components/smart-flashcards/modalities/ReadUnderstandCard.tsx",
        "src/components/smart-flashcards/modalities/MultipleChoiceCard.tsx",
        "src/components/smart-flashcards/modalities/TrueFalseCard.tsx",
        "src/components/smart-flashcards/modalities/ClozeCard.tsx",
        "src/components/smart-flashcards/modalities/CategorizeCard.tsx",
        "src/components/smart-flashcards/modalities/MatchingCard.tsx",
        "src/components/smart-flashcards/modalities/OpenQuestionCard.tsx",
      ];
      for (const rel of requiredUiFiles) {
        expect(fs.existsSync(path.join(ROOT, rel)), `${rel} doit exister`).toBe(true);
      }

      // L'ancienne modale GenerateChapterModal doit être supprimée et remplacée par SmartChapterConfigModal
      expect(
        fs.existsSync(path.join(ROOT, "src", "components", "smart-flashcards", "GenerateChapterModal.tsx"))
      ).toBe(false);

      const modalSrc = fs.readFileSync(
        path.join(ROOT, "src", "components", "smart-flashcards", "SmartChapterConfigModal.tsx"),
        "utf8"
      );
      expect(modalSrc).toContain("MODALITY_METADATA");
      expect(modalSrc).toContain("Polymorphe");
      expect(modalSrc).toContain("FSRS-6");
      expect(modalSrc).toContain("Boucle de maîtrise");
      expect(modalSrc).toContain("maxMovesPerCard");
      expect(modalSrc).not.toContain("Angle pédagogique");
      expect(modalSrc).not.toContain("Sparkles");
      expect(modalSrc).not.toContain("transition-all");

      const detailSrc = fs.readFileSync(
        path.join(ROOT, "src", "components", "smart-flashcards", "SmartDeckDetailView.tsx"),
        "utf8"
      );
      expect(detailSrc).toContain("SmartChapterConfigModal");
      expect(detailSrc).not.toContain("GenerateChapterModal");

      const pageSrc = fs.readFileSync(path.join(ROOT, "src", "pages", "SmartFlashcardsPage.tsx"), "utf8");
      expect(pageSrc.split(/\r?\n/).length).toBeLessThan(350);
      expect(pageSrc).toContain("useSmartSession");
      expect(pageSrc).toContain("SmartArenaView");
      expect(pageSrc).toContain("SmartBuilderView");
      expect(pageSrc).toContain("SmartLibraryView");
      expect(pageSrc).toContain("SmartSummaryView");
    });
  });
});
