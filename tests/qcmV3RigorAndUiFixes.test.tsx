import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  normalizeRawQuestionV2,
  type DomainProfile,
  type NormalizedQuestionV2,
} from "../supabase/functions/_shared/qcm-v2-core";
import {
  applySentenceRigorAuditV3,
  buildInherentRigorPromptV3,
  type ExhaustiveAtomV3,
  type PlannedSlotV3,
} from "../supabase/functions/_shared/qcm-v3-rigor-engine";
import { QuestionCard } from "@/components/quiz/constructeur/QuestionCard";
import { mapServerQuestionsPreservingIds } from "@/lib/qcmTrackClient";
import { mapV2QuestionsToQuizQuestions } from "@/lib/qcmConstructeurHelpers";
import type { ServerQuestionV2 } from "@/lib/dawiaQcmEngine";
import type { QuizQuestion } from "@/types/quiz";

const ROOT = path.resolve(__dirname, "..");

const TEST_DOMAIN: DomainProfile = {
  adapterId: "health_sciences",
  disciplineLabel: "Hématologie clinique",
  evaluatorPersona: "Professeur agrégé d'hématologie",
  caseScenarioLabel: "Vignette clinique",
  vocabularyHint: "hémostase, facteurs de coagulation",
};

function makeTestAtom(idx = 1): ExhaustiveAtomV3 {
  return {
    atomId: `seg_vw_a00${idx}`,
    segmentId: "seg_vw",
    role: "definition_seuil",
    elementType: "threshold_rule",
    concept: `Maladie de Willebrand type ${idx}`,
    coreFact: `Le type ${idx} correspond à un déficit quantitatif ou qualitatif du facteur Willebrand.`,
    criticalDetail: "Transmission autosomique dominante",
    confusableWith: ["Hémophilie A"],
    unitIndex: 23,
    pageOrSlideOrder: 23000 + idx,
    verbatimQuote: "Le type 1 représente 70 à 80 % des formes de maladie de Willebrand.",
  };
}

function makeCleanElectionV2(overrides: Partial<NormalizedQuestionV2> = {}): NormalizedQuestionV2 {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    archetype: "election",
    mode: "entrainement",
    segmentId: "seg_vw",
    atomIds: ["seg_vw_a001"],
    cognitiveAngle: "differentiel_piege",
    stem: "Devant un saignement cutanéomuqueux avec TCA allongé, PFA-100 allongé et facteur VIII abaissé chez une femme, quel diagnostic retenez-vous en priorité ?",
    conceptTag: "Maladie de Willebrand",
    options: [
      { letter: "A", text: "Maladie de Willebrand par déficit du facteur stabilisant le FVIII", isCorrect: true, rationale: "Le vWF transporte et protège le FVIII." },
      { letter: "B", text: "Hémophilie B par déficit isolé en facteur IX lié au chromosome X", isCorrect: false, rationale: "Ne modifie pas le PFA-100." },
      { letter: "C", text: "Déficit isolé en facteur VII révélé par un temps de Quick normal", isCorrect: false, rationale: "Le déficit en FVII allonge le TQ." },
      { letter: "D", text: "Thrombopathie de Glanzmann avec agrégation normale au collagène", isCorrect: false, rationale: "Agrégation abolie avec tous agonistes." },
      { letter: "E", text: "Syndrome des plaquettes grises associé à un TCA toujours allongé", isCorrect: false, rationale: "Le TCA reste normal." },
    ],
    correctLetters: ["A"],
    globalExplanation: "Le facteur Willebrand assure l'adhésion plaquettaire et stabilise le facteur VIII plasmatique.",
    pedagogicalHint: "Reliez l'atteinte simultanée de l'hémostase primaire et du FVIII.",
    sourceAnchor: { segmentId: "seg_vw", unitIndex: 23, exactQuote: "Le type 1 représente 70 à 80 % des formes." },
    rigorScore: 70,
    fingerprint: "fp_vw_1",
    ...overrides,
  };
}

describe("QCM v3 — 5 correctifs chirurgicaux (moteur + UI)", () => {
  it("1. Nettoie les fuites méta de coaching et supprime les assertions 1..4 dupliquées dans le stem Groupage", () => {
    const vocab = new Set(["willebrand", "facteur", "transmission", "dominant", "recessif", "pfa"]);
    const rawGroupage: Record<string, unknown> = {
      archetype: "groupage",
      conceptTag: "Maladie de Willebrand",
      stem: "Quatre assertions concernant la maladie de Willebrand sont proposées. Avant de les examiner, interrogez-vous sur la transmission génétique et le profil biologique. 1. Le type 1 est autosomique dominant 2. Le type 3 est autosomique récessif 3. Le PFA-100 est allongé 4. Le FVIII est toujours normal",
      groupageStatements: [
        { num: 1, text: "Le type 1 est de transmission autosomique dominante.", isTrue: true },
        { num: 2, text: "Le type 3 est de transmission autosomique récessive.", isTrue: true },
        { num: 3, text: "Le temps d'occlusion au PFA-100 est classiquement allongé.", isTrue: true },
        { num: 4, text: "Le taux de facteur VIII reste strictement normal dans tous les types.", isTrue: false },
        { num: 5, text: "Le temps de Quick est systématiquement abaissé dans le type 1.", isTrue: false },
      ],
      globalExplanation: "Les types 1 et 3 suivent ces modes de transmission et le FVIII peut être abaissé.",
    };

    const res = normalizeRawQuestionV2({
      raw: rawGroupage,
      mode: "entrainement",
      segmentId: "seg_vw",
      seed: 1,
      courseVocabulary: vocab,
    });

    expect(res).not.toBeNull();
    expect(res!.question.stem).not.toMatch(/Avant\s+de\s+les\s+examiner/i);
    expect(res!.question.stem).not.toMatch(/interrogez-vous/i);
    expect(res!.question.stem).not.toContain("1. Le type 1");
    expect(res!.question.stem).not.toContain("2. Le type 3");
    expect(res!.question.stem).toMatch(/^À propos de la maladie de Willebrand/i);

    // Cas repli quand le stem nettoyé fait moins de 18 caractères
    const resFallback = normalizeRawQuestionV2({
      raw: {
        ...rawGroupage,
        stem: "Avant de lire les options, réfléchissez. 1. A est vrai 2. B est vrai 3. C est vrai 4. D est faux",
      },
      mode: "entrainement",
      segmentId: "seg_vw",
      seed: 2,
      courseVocabulary: vocab,
    });
    expect(resFallback).not.toBeNull();
    expect(resFallback!.question.stem).toBe("Parmi les assertions suivantes, lesquelles sont exactes ?");
  });

  it("2. Interdit les phrases méta dans buildInherentRigorPromptV3, cadre le stem Groupage 5 assertions et impose le seuil >= 76", () => {
    const atom = makeTestAtom(1);
    const slot: PlannedSlotV3 = {
      slotIndex: 0,
      archetype: "groupage",
      cognitiveAngle: "differentiel_piege",
      targetAtoms: [atom],
      cycleNumber: 1,
    };

    const { systemPrompt, userPrompt } = buildInherentRigorPromptV3({
      courseTitle: "Pathologies de l'hémostase primaire",
      mode: "entrainement",
      domain: TEST_DOMAIN,
      segmentTitle: "Maladie de Willebrand",
      cycleNumber: 1,
      slots: [slot],
      distractorPool: [atom],
      excludedSignatures: [],
      caseIdPrefix: "case_test",
    });

    expect(systemPrompt).toContain("TEST DU CACHE-OPTIONS (INTERNE)");
    expect(systemPrompt).toContain("INTERDICTION ABSOLUE d'écrire des phrases de coaching");
    expect(userPrompt).toContain("EXACTEMENT 5 assertions numérotées 1 à 5");

    // Score 76 sans erreur bloquante doit passer (>= 76)
    const cleanQ = makeCleanElectionV2();
    const auditPass76 = applySentenceRigorAuditV3(
      cleanQ,
      { passed: true, score: 76, blockingReasons: [], warnings: ["Warning mineur"] },
      [atom]
    );
    expect(auditPass76.blockingReasons).toHaveLength(0);
    expect(auditPass76.score).toBe(76);
    expect(auditPass76.passed).toBe(true);

    // Score 75 sans erreur bloquante est rejeté (< 76)
    const auditFail75 = applySentenceRigorAuditV3(
      cleanQ,
      { passed: false, score: 75, blockingReasons: [], warnings: ["Warnings cumulés"] },
      [atom]
    );
    expect(auditFail75.passed).toBe(false);
  });

  it("3. Déplafonne weakPool et ajoute une passe de complétion garantie dans qcm-v3-handlers.ts", () => {
    const handlersSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/qcm-v3-handlers.ts"),
      "utf8"
    );
    expect(handlersSrc).not.toContain("weakPool.length < 4");
    expect(handlersSrc).toContain("weakPool.length < freshToGenerate");
    expect(handlersSrc).toContain("_refill");
    expect(handlersSrc).toContain("remainingForRefill");
    expect(handlersSrc).toContain("rigorV3.blockingReasons.length === 0");
  });

  it("4. Masque les rationales robotiques sur grilles fixes, harmonise 'E = Autre combinaison' et élimine 'Unité N'", () => {
    const groupageQ: QuizQuestion = {
      id: "q-group-1",
      index: 1,
      archetype: "groupage",
      cognitiveTier: "discernement",
      stem: "À propos de la maladie de Willebrand :",
      conceptTag: "Maladie de Willebrand",
      groupageStatements: [
        { numeral: "1", num: 1, text: "Le type 1 est quantitatif partiel.", isTrue: true },
        { numeral: "2", num: 2, text: "Le type 2 est qualitatif.", isTrue: true },
        { numeral: "3", num: 3, text: "Le type 3 est un déficit quasi complet.", isTrue: true },
        { numeral: "4", num: 4, text: "La transmission est toujours liée à l'X.", isTrue: false },
      ],
      options: [
        { letter: "A", text: "1, 2 et 3 sont exactes", rationale: "Combinaison exacte (A) : propositions vraies = [1, 2, 3]." },
        { letter: "B", text: "1 et 3 sont exactes", rationale: "Ne correspond pas aux propositions vraies ([1, 2, 3])." },
        { letter: "C", text: "2 et 4 sont exactes", rationale: "Ne correspond pas aux propositions vraies ([1, 2, 3])." },
        { letter: "D", text: "4 seule est exacte", rationale: "Ne correspond pas aux propositions vraies ([1, 2, 3])." },
        { letter: "E", text: "Autre combinaison", rationale: "Ne correspond pas aux propositions vraies ([1, 2, 3])." },
      ],
      correctLetter: "A",
      correctLetters: ["A"],
      globalExplanation: "Les 3 types distinguent les déficits quantitatifs et qualitatifs du vWF.",
      sourceAnchor: {
        unitIndex: 23,
        pageOrSlide: "Unité 23",
        exactQuote: "Le type 1 représente 70 à 80 % des formes.",
      },
    };

    const noop = () => {};
    const htmlGroupage = renderToStaticMarkup(
      React.createElement(QuestionCard, {
        question: groupageQ,
        questionIndex: 0,
        totalQuestions: 5,
        answer: { picked: "A", pickedLetters: ["A"], validated: true, isCorrect: true },
        examMode: false,
        isCompetitionLevel: false,
        isLocked: false,
        hintRevealed: false,
        onFocusCard: noop,
        onPickOption: noop,
        onToggleStrike: noop,
        onHoverOptionRef: noop,
        onRevealHint: noop,
        onValidate: noop,
        onRetry: noop,
        onLogErrorCause: noop,
        onOpenSourceAnchor: noop,
      })
    );

    expect(htmlGroupage).not.toContain("Analyse proposition par proposition");
    expect(htmlGroupage).not.toContain("Ne correspond pas aux propositions vraies");
    expect(htmlGroupage).toContain("E = Autre combinaison");
    expect(htmlGroupage).not.toContain("E = Autre choix");
    expect(htmlGroupage).not.toContain("Unité 23");
    expect(htmlGroupage).toContain("Section 23");
    expect(htmlGroupage).toContain("Voir Section 23");

    // Une question Élection classique conserve bien son bloc d'analyse proposition par proposition
    const electionQ: QuizQuestion = {
      ...groupageQ,
      id: "q-elec-1",
      archetype: "election",
      groupageStatements: null,
      sourceAnchor: {
        unitIndex: 23,
        pageOrSlide: "Diapositive 23",
        exactQuote: "Le type 1 représente 70 à 80 % des formes.",
      },
    };
    const htmlElection = renderToStaticMarkup(
      React.createElement(QuestionCard, {
        question: electionQ,
        questionIndex: 0,
        totalQuestions: 5,
        answer: { picked: "A", pickedLetters: ["A"], validated: true, isCorrect: true },
        examMode: false,
        isCompetitionLevel: false,
        isLocked: false,
        hintRevealed: false,
        onFocusCard: noop,
        onPickOption: noop,
        onToggleStrike: noop,
        onHoverOptionRef: noop,
        onRevealHint: noop,
        onValidate: noop,
        onRetry: noop,
        onLogErrorCause: noop,
        onOpenSourceAnchor: noop,
      })
    );
    expect(htmlElection).toContain("Analyse proposition par proposition");
    expect(htmlElection).toContain("Diapositive 23");
    expect(htmlElection).toContain("Voir Diapositive 23");

    // Mappers frontend dérivent Diapositive / Page / Section et n'émettent jamais "Unité N"
    const serverQ: ServerQuestionV2 = {
      ...makeCleanElectionV2(),
      sourceAnchor: { segmentId: "seg_vw", unitIndex: 23, unitLabel: "Unité 23", exactQuote: "Citation." },
    };
    const mappedSlide = mapServerQuestionsPreservingIds([serverQ], 0, "Willebrand", 0, "health_sciences", "slide");
    expect(mappedSlide[0].sourceAnchor?.pageOrSlide).toBe("Diapositive 23");

    const mappedPage = mapV2QuestionsToQuizQuestions([serverQ], "s1", 0, "discernement", "Willebrand", 0, "health_sciences", "page");
    expect(mappedPage[0].sourceAnchor?.pageOrSlide).toBe("Page 23");

    const mappedDefault = mapServerQuestionsPreservingIds([serverQ], 0, "Willebrand", 0, "health_sciences");
    expect(mappedDefault[0].sourceAnchor?.pageOrSlide).toBe("Section 23");
  });

  it("5. Harmonise les boutons segmentés bas de passation en '+ 5 QCM' et '+ 10 QCM'", () => {
    const passationSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PassationWorkspace.tsx"),
      "utf8"
    );
    expect(passationSrc).toContain("5 QCM");
    expect(passationSrc).toContain("10 QCM");
    expect(passationSrc).not.toContain("10 questions sur cette partie");
    expect(passationSrc).not.toContain("10 nouvelles questions");
  });
});
