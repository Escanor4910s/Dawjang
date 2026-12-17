import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { hasFixedOpticalGridChoices, shuffleQuiz } from "../src/lib/quizShuffle";
import {
  extractHighValueCourseFacts,
  mutateFactIntoSubtleFalsehood,
} from "../src/lib/annalesMimicryEngine";
import { DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE } from "../src/lib/dawiaQcmEngine";
import { resolveDraftGeminiModel, resolveCriticSonnetModel, resolvePreprocessHaikuModel } from "../supabase/functions/_shared/sonnet-pool";

const ROOT = path.resolve(__dirname, "..");

describe("Sprint 2 — Fiabilité Docimologique, Modèles 2026 & Constructeur Unifié", () => {
  test("Bug #1 : quizShuffle verrouille les grilles optiques fixes même quand seul archetype ou format est renseigné", () => {
    const fixedByArchetype = {
      archetype: "groupage",
      question: "Parmi les propositions suivantes concernant l'insuffisance cardiaque :",
      choices: ["1, 2 et 3", "1 et 3", "2 et 4", "4 seul", "Autre choix"],
      correct: [0],
    };
    expect(hasFixedOpticalGridChoices(fixedByArchetype)).toBe(true);

    const fixedByFormat = {
      format: "jumelage",
      question: "Proposition 1 PARCE QUE Proposition 2",
      choices: ["Vrai-Vrai lié", "Vrai-Vrai non lié", "Vrai-Faux", "Faux-Vrai", "Faux-Faux"],
      correct: [1],
    };
    expect(hasFixedOpticalGridChoices(fixedByFormat)).toBe(true);

    const shuffled = shuffleQuiz([fixedByArchetype, fixedByFormat], true);
    expect(shuffled[0].choices).toEqual(fixedByArchetype.choices);
    expect(shuffled[0].correct).toEqual([0]);
    expect(shuffled[1].choices).toEqual(fixedByFormat.choices);
    expect(shuffled[1].correct).toEqual([1]);
  });

  test("Bug #2 : QcmSessionAndHeaderFix verrouille l'invariant Censure (intrus = FAUX, election_censure != censure)", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/QcmSessionAndHeaderFix.tsx"),
      "utf8",
    );
    expect(src).toContain('!rawFormat.includes("election")');
    expect(src).toContain('const truthStatus: "VRAI" | "FAUX" = isCensure');
  });

  test("Bug #3 : extractHighValueCourseFacts lit les diapositives télégraphiques de cardiologie sans JAMAIS injecter d'hématologie/anémies", () => {
    const cardioTelegraphicSlides = `
      PLAN DU COURS
      Insuffisance cardiaque gauche : dyspnée d'effort, orthopnée, râles crépitants bilatéraux
      BNP élevé : seuil diagnostique > 100 pg/mL aux urgences
      Fraction d'éjection réduite : FEVG < 40 % à l'échocardiographie transthoracique
      Traitement de fond : IEC, bêtabloquants cardiosélectifs, antagonistes minéralocorticoïdes, inhibiteurs SGLT2
      Décompensation aiguë : furosémide intraveineux et oxygénothérapie titrée
      Signes périphériques droits : turgescence jugulaire, reflux hépato-jugulaire, œdèmes des membres inférieurs
    `;
    const facts = extractHighValueCourseFacts(cardioTelegraphicSlides, "Insuffisance cardiaque");
    expect(facts.length).toBeGreaterThanOrEqual(5);
    const joined = facts.join(" ").toLowerCase();
    expect(joined).toContain("furosémide");
    expect(joined).not.toContain("ferritinémie");
    expect(joined).not.toContain("réticulocytes");
    expect(joined).not.toContain("vgm");
    expect(joined).not.toContain("érythroblastiques");
  });

  test("Bug #4 : mutateFactIntoSubtleFalsehood ne renvoie JAMAIS la phrase vraie intacte sur des verbes médicaux variés", () => {
    const samples = [
      "L'hyperkaliémie provoque des ondes T amples et pointues à l'électrocardiogramme.",
      "La ciclosporine induit une néphrotoxicité chronique dose-dépendante.",
      "Le syndrome néphrotique présente une protéinurie supérieure à 3 g/24 h.",
      "L'embolie pulmonaire découle le plus souvent d'une thrombose veineuse profonde.",
      "La polyarthrite rhumatoïde touche préférentiellement les articulations métacarpophalangiennes.",
      "L'amiodarone entraîne une dysthyroïdie par surcharge iodée.",
    ];
    samples.forEach((fact, idx) => {
      const { falseText } = mutateFactIntoSubtleFalsehood(fact, idx);
      expect(falseText.trim().toLowerCase()).not.toBe(fact.trim().toLowerCase());
      expect(falseText.length).toBeGreaterThan(20);
    });
  });

  test("Bug #5 : DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE respecte la règle NBME n°4 (homogénéité & cover-the-options)", () => {
    expect(DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE).toContain("NBME");
    expect(DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE).toContain("cover-the-options");
    expect(DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE).not.toContain("18 à 30 mots");
  });

  test("Externalisation des modèles IA 2026 via variables d'environnement", () => {
    const prevGemini = process.env.OPENROUTER_GEMINI_MODEL;
    const prevSonnet = process.env.CLAUDE_SONNET_MODEL;
    const prevHaiku = process.env.CLAUDE_HAIKU_MODEL;
    try {
      process.env.OPENROUTER_GEMINI_MODEL = "google/gemini-3.1-flash-lite";
      process.env.CLAUDE_SONNET_MODEL = "claude-sonnet-5-5";
      process.env.CLAUDE_HAIKU_MODEL = "claude-haiku-5-5";

      expect(resolveDraftGeminiModel("openrouter")).toBe("google/gemini-3.1-flash-lite");
      expect(resolveCriticSonnetModel("anthropic")).toBe("claude-sonnet-5-5");
      expect(resolvePreprocessHaikuModel("anthropic")).toBe("claude-haiku-5-5");
    } finally {
      if (prevGemini === undefined) delete process.env.OPENROUTER_GEMINI_MODEL;
      else process.env.OPENROUTER_GEMINI_MODEL = prevGemini;
      if (prevSonnet === undefined) delete process.env.CLAUDE_SONNET_MODEL;
      else process.env.CLAUDE_SONNET_MODEL = prevSonnet;
      if (prevHaiku === undefined) delete process.env.CLAUDE_HAIKU_MODEL;
      else process.env.CLAUDE_HAIKU_MODEL = prevHaiku;
    }

    const llmSrc = fs.readFileSync(path.join(ROOT, "supabase/functions/_shared/llm.ts"), "utf8");
    expect(llmSrc).toContain("OPENROUTER_GEMINI_MODEL");
    expect(llmSrc).toContain("resolveDefaultAiModel");
  });

  test("ConstructeurQCM utilise useFileReader, la mémoire anti-répétition, le batching >10, la synchro cloud et un vrai Mode Infini", () => {
    const files = [
      "src/components/quiz/ConstructeurQCM.tsx",
      "src/hooks/useQcmSeriesStore.ts",
      "src/hooks/useQcmGeneration.ts",
      "src/lib/qcmConstructeurHelpers.ts",
    ];
    const src = files.map((f) => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    expect(src).toContain("useFileReader");
    expect(src).not.toContain("extractTextFromUploadedFile");
    expect(src).toContain("getCourseGenerationMemory");
    expect(src).toContain("recordCourseGenerationMemory");
    expect(src).toContain("sliceCourseSafely");
    expect(src).toContain("persistSeriesToCloud");
    expect(src).toContain("QCM_FORMAT_CATALOG");
    expect(src).not.toContain("INITIAL_DEMO_QUESTIONS.map(");
  });
});
