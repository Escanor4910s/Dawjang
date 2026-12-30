import { describe, expect, it } from "vitest";
import {
  buildMicroBatchPlan,
  buildTargetedSmartPrompt,
  MAX_CARDS_PER_LLM_CALL,
  parseTaggedUnitBlocks,
  runWithConcurrency,
  validateAndSanitizeSmartPayload,
} from "../../../../supabase/functions/_shared/smart-batch-quality";

describe("Micro-lots parallèles Smart Flashcards (partitionnement & concurrence)", () => {
  it("plafonne strictement chaque appel LLM à 4 cartes et préserve le total exact", () => {
    expect(MAX_CARDS_PER_LLM_CALL).toBe(4);
    expect(buildMicroBatchPlan(4, "Texte court", []).map((b) => b.count)).toEqual([4]);
    expect(buildMicroBatchPlan(8, "Texte court", []).map((b) => b.count)).toEqual([4, 4]);
    expect(buildMicroBatchPlan(12, "Texte court", []).map((b) => b.count)).toEqual([4, 4, 4]);
    expect(buildMicroBatchPlan(16, "Texte court", []).map((b) => b.count)).toEqual([4, 4, 4, 4]);
    expect(buildMicroBatchPlan(10, "Texte court", []).map((b) => b.count)).toEqual([4, 3, 3]);
  });

  it("répartit les blocs [[UNIT_ID:...]] de manière strictement disjointe entre micro-lots", () => {
    const units = [
      "chap-1::u1",
      "chap-1::u2",
      "chap-1::u3",
      "chap-1::u4",
      "chap-1::u5",
      "chap-1::u6",
    ];
    const tagged = units
      .map((id, i) => `[[UNIT_ID:${id}|Diapo ${i + 1}]]\nContenu clinique de la diapo ${i + 1}.`)
      .join("\n\n");

    const parsed = parseTaggedUnitBlocks(tagged);
    expect(parsed).toHaveLength(6);

    const plan = buildMicroBatchPlan(12, tagged, units);
    expect(plan).toHaveLength(3);
    expect(plan.map((b) => b.unitIds)).toEqual([
      ["chap-1::u1", "chap-1::u2"],
      ["chap-1::u3", "chap-1::u4"],
      ["chap-1::u5", "chap-1::u6"],
    ]);

    const flat = plan.flatMap((b) => b.unitIds);
    expect(new Set(flat).size).toBe(units.length);
  });

  it("assigne des angles cognitifs distincts quand un chapitre court a moins de blocs que de micro-lots", () => {
    const shortContent = "[[UNIT_ID:chap-1::u1]]\nDéfinition du SAPL et critères de Sydney.";
    const plan = buildMicroBatchPlan(12, shortContent, ["chap-1::u1"]);
    expect(plan).toHaveLength(3);
    const focuses = new Set(plan.map((b) => b.focusDirective));
    expect(focuses.size).toBe(3);
  });

  it("respecte strictement la limite de concurrence (max 3 appels simultanés)", async () => {
    let active = 0;
    let maxActive = 0;
    const results = await runWithConcurrency([1, 2, 3, 4, 5, 6], 3, async (n) => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 15));
      active--;
      return n * 10;
    });
    expect(maxActive).toBeLessThanOrEqual(3);
    expect(results).toEqual([10, 20, 30, 40, 50, 60]);
  });
});

describe("Back-end A6 (formats ciblés), E2 (validation souple + shortWhyWrong) & E1 (contrôle qualité local)", () => {
  const SOURCE_TEXT =
    "L'hémophilie A correspond à un déficit en facteur VIII (FVIII), transmis selon un mode récessif lié à l'X. " +
    "1 UI/kg de FVIII augmente le taux plasmatique de 2 %. L'hémophilie B correspond à un déficit en facteur IX (FIX) avec un rendement de 1 % par UI/kg. " +
    "La complication majeure est l'hémarthrose récidivante évoluant vers l'arthropathie hémophilique.";

  it("A6 : génère un prompt ciblé ne demandant que les sous-objets des modalités activées + shortWhyWrong", () => {
    const qcmOnlyPrompt = buildTargetedSmartPrompt(["multiple_choice"]);
    expect(qcmOnlyPrompt).toContain('"mcq"');
    expect(qcmOnlyPrompt).toContain('"shortWhyWrong"');
    expect(qcmOnlyPrompt).not.toContain('"categorize": {');
    expect(qcmOnlyPrompt).not.toContain('"matching": {');
    expect(qcmOnlyPrompt).not.toContain('"trueFalse": {');
    expect(qcmOnlyPrompt).not.toContain('"cloze": {');

    const defaultFourPrompt = buildTargetedSmartPrompt([
      "multiple_choice",
      "word_bank",
      "categorize",
      "matching",
    ]);
    expect(defaultFourPrompt).toContain('"mcq"');
    expect(defaultFourPrompt).toContain('"cloze"');
    expect(defaultFourPrompt).toContain('"categorize"');
    expect(defaultFourPrompt).toContain('"matching"');
    expect(defaultFourPrompt).not.toContain('"trueFalse": {');
    expect(defaultFourPrompt).not.toContain('"openCriteria": [');
  });

  it("E2 : conserve une carte valide même si un sous-format optionnel manque, rejette un QCM incohérent et borne shortWhyWrong <= 140 car.", () => {
    const rawPayload = {
      detectedSubject: "HEMATOLOGIE",
      cards: [
        {
          courseSection: "I. Hémophilie",
          difficulty: 2,
          prompt: "Quel est le rendement plasmatique d'une injection de facteur VIII ?",
          answer: "1 UI/kg de FVIII augmente le taux plasmatique de 2 %.",
          hint: "Double du facteur IX.",
          keywords: ["FVIII", "2 %", "UI/kg"],
          shortWhyWrong:
            "Attention à ne pas confondre le rendement du FVIII (+2 % par UI/kg) avec celui du FIX (+1 % par UI/kg) qui est deux fois plus faible dans la pratique clinique courante.",
          mcq: {
            mode: "exact",
            question: "Quel est le rendement du FVIII ?",
            options: [
              { id: "A", text: "+2 % par UI/kg", isStatementTrue: true },
              { id: "B", text: "+1 % par UI/kg", isStatementTrue: false },
              { id: "C", text: "+5 % par UI/kg", isStatementTrue: false },
              { id: "D", text: "+10 % par UI/kg", isStatementTrue: false },
            ],
          },
          // trueFalse, cloze, categorize, matching absents (A6 / E2)
          deepDive: {
            expectedSummary: "1 UI/kg FVIII augmente le taux de +2 %.",
            coreExplanation: "Rendement double par rapport au FIX.",
          },
        },
        {
          // Carte demandée en multiple_choice uniquement mais avec QCM invalide (4 options toutes vraies) -> rejetée
          courseSection: "I. Hémophilie",
          prompt: "Question avec QCM cassé sur le facteur VIII ?",
          answer: "Le facteur VIII est déficitaire dans l'hémophilie A.",
          keywords: ["FVIII"],
          mcq: {
            mode: "exact",
            question: "Cochez la bonne réponse :",
            options: [
              { id: "A", text: "Vrai 1", isStatementTrue: true },
              { id: "B", text: "Vrai 2", isStatementTrue: true },
              { id: "C", text: "Vrai 3", isStatementTrue: true },
              { id: "D", text: "Vrai 4", isStatementTrue: true },
            ],
          },
          deepDive: { expectedSummary: "FVIII" },
        },
      ],
    };

    const res = validateAndSanitizeSmartPayload(rawPayload, {
      fallbackSubject: "HEMATO",
      sourceText: SOURCE_TEXT,
      enabledModalities: ["multiple_choice"],
    });

    expect(res.cards).toHaveLength(1);
    expect(res.cards[0].mcq).not.toBeNull();
    expect(res.cards[0].mcq?.targetIds).toEqual(["A"]);
    expect(res.cards[0].trueFalse).toBeNull();
    expect(res.cards[0].cloze).toBeNull();
    expect(res.cards[0].shortWhyWrong.length).toBeGreaterThan(10);
    expect(res.cards[0].shortWhyWrong.length).toBeLessThanOrEqual(140);
    expect(res.cards[0].availableModalities).toContain("multiple_choice");
    expect(res.cards[0].availableModalities).not.toContain("true_false");
  });

  it("E1 : déduplique les prompts quasi-identiques, préserve Hémophilie A vs B, et rejette une carte hors-source non ancrée", () => {
    const rawPayload = {
      detectedSubject: "HEMATOLOGIE",
      cards: [
        {
          prompt: "Quel est le déficit enzymatique de l'hémophilie A ?",
          answer: "L'hémophilie A est due à un déficit en facteur VIII (FVIII).",
          keywords: ["hémophilie A", "FVIII"],
          mcq: {
            mode: "exact",
            question: "Hémophilie A :",
            options: [
              { id: "A", text: "Déficit en FVIII", isStatementTrue: true },
              { id: "B", text: "Déficit en FIX", isStatementTrue: false },
              { id: "C", text: "Déficit en FXI", isStatementTrue: false },
              { id: "D", text: "Déficit en fibrinogène", isStatementTrue: false },
            ],
          },
          deepDive: { expectedSummary: "Déficit en FVIII." },
        },
        {
          // Quasi-doublon du 1er prompt -> rejeté par E1
          prompt: "Quel est le déficit enzymatique dans l'hémophilie A ?",
          answer: "Déficit en facteur VIII (FVIII).",
          keywords: ["hémophilie A", "FVIII"],
          mcq: {
            mode: "exact",
            question: "Hémophilie A :",
            options: [
              { id: "A", text: "Déficit en FVIII", isStatementTrue: true },
              { id: "B", text: "Déficit en FIX", isStatementTrue: false },
              { id: "C", text: "Déficit en FXI", isStatementTrue: false },
              { id: "D", text: "Déficit en fibrinogène", isStatementTrue: false },
            ],
          },
          deepDive: { expectedSummary: "Déficit en FVIII." },
        },
        {
          // Sous-type différent (Hémophilie B vs A) -> CONSERVÉ
          prompt: "Quel est le déficit enzymatique de l'hémophilie B ?",
          answer: "L'hémophilie B est due à un déficit en facteur IX (FIX).",
          keywords: ["hémophilie B", "FIX"],
          mcq: {
            mode: "exact",
            question: "Hémophilie B :",
            options: [
              { id: "A", text: "Déficit en FIX", isStatementTrue: true },
              { id: "B", text: "Déficit en FVIII", isStatementTrue: false },
              { id: "C", text: "Déficit en FXI", isStatementTrue: false },
              { id: "D", text: "Déficit en FXIII", isStatementTrue: false },
            ],
          },
          deepDive: { expectedSummary: "Déficit en FIX." },
        },
        {
          // Carte totalement hallucinée hors-source -> rejetée par E1
          prompt: "Quelle planète possède les anneaux les plus visibles du système solaire ?",
          answer: "Saturne possède des anneaux glacés spectaculaires observés par Galilée.",
          keywords: ["Saturne", "Galilée", "anneaux"],
          mcq: {
            mode: "exact",
            question: "Planète à anneaux :",
            options: [
              { id: "A", text: "Saturne", isStatementTrue: true },
              { id: "B", text: "Mercure", isStatementTrue: false },
              { id: "C", text: "Vénus", isStatementTrue: false },
              { id: "D", text: "Mars", isStatementTrue: false },
            ],
          },
          deepDive: { expectedSummary: "Saturne." },
        },
      ],
    };

    const res = validateAndSanitizeSmartPayload(rawPayload, {
      fallbackSubject: "HEMATO",
      sourceText: SOURCE_TEXT,
      enabledModalities: ["multiple_choice"],
    });

    expect(res.cards).toHaveLength(2);
    expect(res.cards.map((c) => c.prompt)).toEqual([
      "Quel est le déficit enzymatique de l'hémophilie A ?",
      "Quel est le déficit enzymatique de l'hémophilie B ?",
    ]);
    expect(res.rejectedStats.duplicates).toBe(1);
    expect(res.rejectedStats.ungrounded).toBe(1);
  });
});
