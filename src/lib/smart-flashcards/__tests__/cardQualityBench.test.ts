import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  evaluateSmartCardQuality,
  evaluateSmartDeckQuality,
} from "../cardQualityBench";
import type { SmartCard } from "../types";

const ROOT = path.resolve(__dirname, "../../../..");

const SAPL_SOURCE = `
--- Diapositive 4 ---
Le syndrome des antiphospholipides (SAPL) associe des thromboses artérielles ou veineuses ou des pertes fœtales répétées à la présence persistante d'anticorps antiphospholipides (anticoagulant lupique, anticardiolipine, anti-β2GP1) confirmée à 12 semaines d'intervalle.
--- Diapositive 44 ---
L'exploration biologique de l'anticoagulant lupique repose sur un TCA allongé non corrigé par le mélange malade + témoin (Index de Rosner >= 15 %) et normalisé par un excès de phospholipides.
--- Diapositive 58 ---
Le traitement repose sur les AVK au long cours (INR cible 2 à 3), l'association HBPM et aspirine faible dose durant la grossesse, et la contre-indication absolue des œstroprogestatifs.
`;

function makeGroundedCard(id: string, prompt: string, overrides?: Partial<SmartCard>): SmartCard {
  const now = Date.now();
  return {
    id,
    deckId: "deck-sapl",
    position: 0,
    subjectTag: "HEMATOLOGIE",
    courseSection: "I. SAPL",
    objectiveTitle: "Biologie du SAPL",
    customTags: [],
    difficulty: 2,
    prompt,
    answer: "L'Index de Rosner >= 15 % confirme un anticoagulant lupique sur TCA non corrigé, persistant à 12 semaines.",
    hint: "Critère biologique de confirmation sur mélange malade + témoin.",
    keywords: ["Index de Rosner", "anticoagulant lupique", "12 semaines", "TCA"],
    variants: { level1Prompt: prompt, level2Prompt: prompt, level3Prompt: prompt },
    mcq: {
      mode: "exact",
      question: prompt,
      options: [
        { id: "A", text: "Index de Rosner >= 15 %", isStatementTrue: true },
        { id: "B", text: "Correction complète par le mélange M+T", isStatementTrue: false },
        { id: "C", text: "Normalisation par excès de phospholipides", isStatementTrue: true },
        { id: "D", text: "Confirmation suffisante à 48 heures", isStatementTrue: false },
      ],
      targetIds: ["A", "C"],
    },
    trueFalse: {
      statement: "Les œstroprogestatifs sont formellement contre-indiqués au cours du SAPL.",
      isTrue: true,
    },
    cloze: {
      sentenceBefore: "Les anticorps antiphospholipides doivent être confirmés à",
      missingTerm: "12 semaines",
      acceptedAliases: ["douze semaines"],
      sentenceMiddle: "d'intervalle.",
      secondMissingTerm: null,
      secondAcceptedAliases: [],
      sentenceAfter: "",
      distractors: ["2 semaines", "6 mois"],
    },
    categorize: null,
    matching: null,
    openCriteria: [{ id: "c1", label: "Citer l'Index de Rosner >= 15 %", keywords: ["Rosner", "15%"] }],
    deepDive: {
      expectedSummary: "TCA allongé non corrigé (Rosner >= 15 %), normalisé par excès de phospholipides.",
      coreExplanation: "Test du mélange M+T et confirmation à 12 semaines.",
      distinctionOrCounterExample: "Un déficit en facteur est corrigé par le mélange M+T.",
      commonPitfall: "Confondre correction et non-correction du TCA.",
      causalChainProTip: "Anticoagulant lupique → TCA allongé non corrigé → Rosner >= 15 %.",
    },
    sourceRef: {
      page: 44,
      quote: "TCA allongé non corrigé par le mélange malade + témoin",
    },
    availableModalities: ["multiple_choice", "word_bank", "fill_blank", "true_false", "open_question", "read_understand"],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("Lot 1 — F1 (Banc d'essai qualité déterministe & suite Promptfoo médicale)", () => {
  it("attribue un score élevé aux cartes ancrées dans le cours et rejette hallucinations, placeholders et doublons", () => {
    const good1 = makeGroundedCard(
      "c1",
      "Quels critères biologiques confirment un anticoagulant lupique dans le SAPL ?"
    );
    const good2 = makeGroundedCard(
      "c2",
      "Quelle anticoagulation est indiquée au cours de la grossesse dans le SAPL ?",
      {
        answer: "Association HBPM et aspirine faible dose, avec contre-indication des œstroprogestatifs.",
        keywords: ["HBPM", "aspirine", "grossesse", "œstroprogestatifs"],
        sourceRef: { page: 58, quote: "HBPM et aspirine faible dose durant la grossesse" },
      }
    );

    const goodReport = evaluateSmartDeckQuality([good1, good2], SAPL_SOURCE);
    expect(goodReport.passed).toBe(true);
    expect(goodReport.averageScore).toBeGreaterThanOrEqual(75);
    expect(goodReport.duplicatePairs).toHaveLength(0);
    expect(goodReport.placeholderCount).toBe(0);

    // Carte hors-sol + placeholder
    const badCard = makeGroundedCard("bad-1", "Quelle est la capitale de la planète Mars ?", {
      answer: "Catégorie A et Élément 1 sur la station orbitale.",
      keywords: ["Mars", "orbite"],
      sourceRef: null,
      mcq: {
        mode: "exact",
        question: "Q",
        options: [
          { id: "A", text: "Option A", isStatementTrue: true },
          { id: "B", text: "Option B", isStatementTrue: false },
          { id: "C", text: "Catégorie A", isStatementTrue: false },
          { id: "D", text: "Élément 1", isStatementTrue: false },
        ],
        targetIds: ["A"],
      },
    });
    const badReport = evaluateSmartCardQuality(badCard, SAPL_SOURCE);
    expect(badReport.passed).toBe(false);
    expect(badReport.placeholderViolations.length).toBeGreaterThan(0);
    expect(badReport.groundingScore).toBeLessThan(0.25);

    // Doublon sémantique détecté
    const dupDeck = evaluateSmartDeckQuality(
      [
        good1,
        makeGroundedCard(
          "c1-dup",
          "Quels critères biologiques confirment l'anticoagulant lupique dans le SAPL ?"
        ),
      ],
      SAPL_SOURCE
    );
    expect(dupDeck.duplicatePairs.length).toBeGreaterThanOrEqual(1);
    expect(dupDeck.passed).toBe(false);
  });

  it("dispose d'une suite Promptfoo médicale dédiée aux Smart Flashcards", () => {
    const yamlPath = path.join(ROOT, "promptfoo", "smart-flashcards-quality.yaml");
    expect(fs.existsSync(yamlPath)).toBe(true);
    const yaml = fs.readFileSync(yamlPath, "utf8");
    expect(yaml).toContain("generate-smart-flashcards");
    expect(yaml).toContain("SAPL");
    expect(yaml).toContain("sourceUnitId");
  });
});
