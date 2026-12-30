// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  buildRigorousQcmPromptV2,
  buildSurgicalHardeningPromptV2,
  computeGroupageLetterV2,
  normalizeRawQuestionV2,
  planRenewalBatch,
  type DomainProfile,
  type NormalizedQuestionV2,
} from "../supabase/functions/_shared/qcm-v2-core";
import {
  applySentenceRigorAuditV3,
  buildInherentRigorPromptV3,
  planCycleBatchV3,
  type ExhaustiveAtomV3,
} from "../supabase/functions/_shared/qcm-v3-rigor-engine";
import { mapServerQuestionsPreservingIds } from "@/lib/qcmTrackClient";
import {
  mapV2QuestionsToQuizQuestions,
  QCM_FORMAT_CATALOG,
} from "@/lib/qcmConstructeurHelpers";
import { resolveQuestionTypeBadge } from "@/utils/QuizPDF";
import { QuestionCard } from "@/components/quiz/constructeur/QuestionCard";
import { FocusQuestionStage } from "@/components/quiz/constructeur/FocusQuestionStage";
import { PassationWorkspace } from "@/components/quiz/constructeur/PassationWorkspace";
import type { ServerQuestionV2 } from "@/lib/dawiaQcmEngine";
import type { QuizQuestion, QuizSeriesSession } from "@/types/quiz";

const ROOT = path.resolve(__dirname, "..");

afterEach(() => {
  cleanup();
});

const TEST_DOMAIN: DomainProfile = {
  adapterId: "health_sciences",
  disciplineLabel: "Hématologie clinique",
  caseScenarioLabel: "Cas clinique",
  evaluatorPersona: "Professeur agrégé d'hématologie",
  numericUnitHints: ["%", "g/dl"],
};

function makeAtoms(count: number): ExhaustiveAtomV3[] {
  return Array.from({ length: count }, (_, idx) => ({
    atomId: `seg_hem_a${String(idx + 1).padStart(3, "0")}`,
    segmentId: "seg_hem",
    role: "definition_seuil",
    elementType: "threshold_rule",
    concept: `Concept hématologique ${idx + 1}`,
    coreFact: `Fait clinique précis numéro ${idx + 1} sur la coagulation et le facteur VIII plasmatique.`,
    criticalDetail: `Seuil ${idx + 1}0 %`,
    confusableWith: ["Hémophilie B"],
    unitIndex: idx + 1,
    pageOrSlideOrder: (idx + 1) * 1000,
    verbatimQuote: `Extrait exact ${idx + 1} du cours sur l'hémostase.`,
  }));
}

function makeCleanElection(): NormalizedQuestionV2 {
  return {
    id: "55555555-5555-4555-8555-555555555555",
    archetype: "election",
    mode: "entrainement",
    segmentId: "seg_hem",
    atomIds: ["seg_hem_a001"],
    cognitiveAngle: "differentiel_piege",
    stem: "Devant un TCA isolément allongé corrigé par l'ajout de plasma témoin chez un garçon présentant une hémarthrose du genou, quel examen confirme le diagnostic ?",
    conceptTag: "Hémophilie A",
    options: [
      { letter: "A", text: "Dosage spécifique de l'activité coagulante du facteur VIII plasmatique", isCorrect: true, rationale: "Confirme le déficit en FVIII." },
      { letter: "B", text: "Dosage spécifique de l'activité coagulante du facteur VII plasmatique", isCorrect: false, rationale: "FVII allonge le TQ." },
      { letter: "C", text: "Temps d'occlusion plaquettaire au PFA-100 avec collagène-épinéphrine", isCorrect: false, rationale: "Normal dans l'hémophilie." },
      { letter: "D", text: "Dosage du fibrinogène fonctionnel par la méthode chronométrique de Clauss", isCorrect: false, rationale: "Normal dans l'hémophilie." },
      { letter: "E", text: "Recherche d'un temps de thrombine allongé résistant à la protamine", isCorrect: false, rationale: "Non pertinent ici." },
    ],
    correctLetters: ["A"],
    globalExplanation: "L'hémophilie A se confirme par un dosage abaissé du FVIII avec TCA corrigé par plasma témoin.",
    pedagogicalHint: "Reliez TCA isolé corrigé et hémarthrose.",
    sourceAnchor: { segmentId: "seg_hem", unitIndex: 1, exactQuote: "Le diagnostic repose sur le dosage du FVIII." },
    rigorScore: 80,
    fingerprint: "fp_hem_1",
  };
}

function makeFiveStatementGroupage(overrides: Partial<QuizQuestion> = {}): QuizQuestion {
  return {
    id: "q-grp-5",
    index: 1,
    archetype: "groupage",
    cognitiveTier: "discernement",
    stem: "À propos de l'hémophilie A sévère :",
    conceptTag: "Hémophilie A",
    groupageStatements: [
      { numeral: "1", num: 1, text: "Le taux de facteur VIII est inférieur à 1 %.", isTrue: false },
      { numeral: "2", num: 2, text: "Les hémarthroses spontanées sont fréquentes.", isTrue: false },
      { numeral: "3", num: 3, text: "La transmission est récessive liée au chromosome X.", isTrue: false },
      { numeral: "4", num: 4, text: "Une perfusion de 1 UI/kg de FVIII augmente le taux de 2 %.", isTrue: true },
      { numeral: "5", num: 5, text: "Les injections intramusculaires sont strictement contre-indiquées.", isTrue: true },
    ],
    options: [
      { letter: "A", text: "1, 2 et 3 seulement sont exactes", rationale: "" },
      { letter: "B", text: "1 et 3 seulement sont exactes", rationale: "" },
      { letter: "C", text: "2 et 4 seulement sont exactes", rationale: "" },
      { letter: "D", text: "4 seule est exacte", rationale: "" },
      { letter: "E", text: "Autre combinaison", rationale: "Combinaison exacte (E) : assertions vraies = [4, 5]." },
    ],
    correctLetter: "E",
    correctLetters: ["E"],
    globalExplanation: "Les assertions 4 et 5 sont vraies simultanément, ce qui impose la réponse E (et non D).",
    sourceAnchor: { unitIndex: 12, pageOrSlide: "Diapositive 12", exactQuote: "1 UI/kg de FVIII augmente le taux de 2 %." },
    ...overrides,
  };
}

describe("QCM v3.3 — Pureté des formats, Groupage 5 assertions, Anti-monotonie & FocusQuestionStage", () => {
  it("1A. computeGroupageLetterV2 gère strictement 5 assertions (4+5 => E, 1+2+3+5 => E, 4 seule => D)", () => {
    expect(computeGroupageLetterV2([1, 2, 3])).toBe("A");
    expect(computeGroupageLetterV2([1, 3])).toBe("B");
    expect(computeGroupageLetterV2([2, 4])).toBe("C");
    expect(computeGroupageLetterV2([4])).toBe("D");
    expect(computeGroupageLetterV2([4, 5])).toBe("E");
    expect(computeGroupageLetterV2([1, 2, 3, 5])).toBe("E");
    expect(computeGroupageLetterV2([1, 5])).toBe("E");
    expect(computeGroupageLetterV2([5])).toBe("E");
  });

  it("1B. normalizeRawQuestionV2 exige 5 assertions sur Groupage et rejette les faux Groupages déguisés en Complément multiple", () => {
    const vocab = new Set(["hemophilie", "facteur", "hemarthrose", "coagulation", "plasma", "tca"]);

    // Groupage avec seulement 4 assertions -> rejeté (null)
    const fourOnly = normalizeRawQuestionV2({
      raw: {
        archetype: "groupage",
        stem: "À propos de l'hémophilie A :",
        groupageStatements: [
          { num: 1, text: "Assertion un suffisamment longue.", isTrue: true },
          { num: 2, text: "Assertion deux suffisamment longue.", isTrue: true },
          { num: 3, text: "Assertion trois suffisamment longue.", isTrue: true },
          { num: 4, text: "Assertion quatre suffisamment longue.", isTrue: false },
        ],
        globalExplanation: "Explication globale de plus de vingt-quatre caractères.",
      },
      mode: "entrainement",
      segmentId: "seg_hem",
      seed: 1,
      courseVocabulary: vocab,
    });
    expect(fourOnly).toBeNull();

    // Groupage avec 5 assertions dont 4 et 5 vraies -> accepté avec code E !
    const fiveValid = normalizeRawQuestionV2({
      raw: {
        archetype: "groupage",
        stem: "À propos de l'hémophilie A :",
        groupageStatements: [
          { num: 1, text: "Le déficit porte sur le facteur IX.", isTrue: false },
          { num: 2, text: "Le temps de Quick est toujours allongé.", isTrue: false },
          { num: 3, text: "La transmission est autosomique dominante.", isTrue: false },
          { num: 4, text: "Une perfusion de 1 UI/kg de FVIII augmente le taux de 2 %.", isTrue: true },
          { num: 5, text: "Les injections intramusculaires sont contre-indiquées.", isTrue: true },
        ],
        globalExplanation: "Les assertions 4 et 5 sont exactes, donc la combinaison attendue est E.",
      },
      mode: "entrainement",
      segmentId: "seg_hem",
      seed: 1,
      courseVocabulary: vocab,
    });
    expect(fiveValid).not.toBeNull();
    expect(fiveValid!.question.groupageStatements).toHaveLength(5);
    expect(fiveValid!.question.correctLetters).toEqual(["E"]);

    // Faux Groupage déguisé en Complément multiple (options "1, 2 et 3" + stem "(1)...(2)...(3)...") -> REJETÉ
    const contaminatedQrm = normalizeRawQuestionV2({
      raw: {
        archetype: "complement_multiple",
        stem: "Concernant l'hémophilie : (1) FVIII bas (2) TCA allongé (3) hémarthrose (4) TQ allongé. Quelle combinaison est exacte ?",
        options: [
          { letter: "A", text: "1, 2 et 3", isCorrect: true, rationale: "Combinaison A" },
          { letter: "B", text: "1 et 3", isCorrect: false, rationale: "Non" },
          { letter: "C", text: "2 et 4", isCorrect: false, rationale: "Non" },
          { letter: "D", text: "4 seule", isCorrect: false, rationale: "Non" },
          { letter: "E", text: "Autre combinaison", isCorrect: false, rationale: "Non" },
        ],
        globalExplanation: "Combinaison 1, 2 et 3 exacte sur l'hémophilie.",
      },
      mode: "entrainement",
      segmentId: "seg_hem",
      seed: 2,
      courseVocabulary: vocab,
    });
    expect(contaminatedQrm).toBeNull();

    // Complément multiple légitime avec 5 affirmations autonomes (>= 10 car.) -> ACCEPTÉ
    const pureQrm = normalizeRawQuestionV2({
      raw: {
        archetype: "complement_multiple",
        stem: "Parmi les affirmations suivantes concernant la prise en charge de l'hémophilie A sévère, lesquelles sont exactes ?",
        options: [
          { letter: "A", text: "Le facteur VIII recombinant constitue un traitement substitutif de référence.", isCorrect: true, rationale: "Vrai." },
          { letter: "B", text: "Les hémarthroses répétées exposent au risque d'arthropathie hémophilique.", isCorrect: true, rationale: "Vrai." },
          { letter: "C", text: "Le temps de coagulation TCA est classiquement allongé dans les formes sévères.", isCorrect: true, rationale: "Vrai." },
          { letter: "D", text: "La coagulation par voie extrinsèque mesurée par le TQ est effondrée.", isCorrect: false, rationale: "Faux, TQ normal." },
          { letter: "E", text: "Le plasma frais congelé est préféré au concentré de facteur purifié en première intention.", isCorrect: false, rationale: "Faux." },
        ],
        globalExplanation: "Les concentrés de FVIII préviennent l'arthropathie et corrigent le TCA.",
      },
      mode: "entrainement",
      segmentId: "seg_hem",
      seed: 3,
      courseVocabulary: vocab,
    });
    expect(pureQrm).not.toBeNull();
    expect(pureQrm!.question.correctLetters).toEqual(["A", "B", "C"]);
  });

  it("1C. planCycleBatchV3 varie targetCodeHint A..E sans monotonie, alloue 5 atomes au Groupage et applySentenceRigorAuditV3 exige >= 76", () => {
    const atoms = makeAtoms(20);
    const slots = planCycleBatchV3({
      allAtoms: atoms,
      activeCoveredAtomIds: [],
      requestedCount: 10,
      archetypesSchedule: ["election", "censure", "complement_multiple", "groupage", "jumelage"],
      mode: "entrainement",
      cycleNumber: 1,
      traversalOrder: "progressive",
      ledger: [],
    });

    const groupSlots = slots.filter((s) => s.archetype === "groupage");
    const jumSlots = slots.filter((s) => s.archetype === "jumelage");
    expect(groupSlots).toHaveLength(2);
    expect(groupSlots[0].targetAtoms).toHaveLength(5);
    expect(groupSlots[0].targetCodeHint).toBeDefined();
    expect(groupSlots[1].targetCodeHint).toBeDefined();
    // Anti-monotonie : même quand groupage tombe aux indices 3 et 8 (pas de 5), les codes cibles diffèrent !
    expect(groupSlots[0].targetCodeHint).not.toBe(groupSlots[1].targetCodeHint);
    expect(jumSlots[0].targetCodeHint).not.toBe(jumSlots[1].targetCodeHint);

    // Prompt hermétique : 5 assertions Groupage + interdiction (1)(2)(3)(4) dans Complément multiple + cibleCode
    const { userPrompt } = buildInherentRigorPromptV3({
      courseTitle: "Hémophilie",
      mode: "entrainement",
      domain: TEST_DOMAIN,
      segmentTitle: "Traitement",
      cycleNumber: 1,
      slots,
      distractorPool: atoms,
      excludedSignatures: [],
      caseIdPrefix: "case_hem",
    });
    expect(userPrompt).toContain("EXACTEMENT 5 assertions numérotées 1 à 5");
    expect(userPrompt).toContain("INTERDICTION ABSOLUE de mettre des assertions numérotées");
    expect(userPrompt).toContain(`cibleCode="${groupSlots[0].targetCodeHint}"`);

    // Exigence inhérente >= 76 restaurée
    const q = makeCleanElection();
    const audit75 = applySentenceRigorAuditV3(
      q,
      { passed: true, score: 75, blockingReasons: [], warnings: [] },
      [atoms[0]]
    );
    expect(audit75.passed).toBe(false);

    const audit76 = applySentenceRigorAuditV3(
      q,
      { passed: true, score: 76, blockingReasons: [], warnings: [] },
      [atoms[0]]
    );
    expect(audit76.passed).toBe(true);
  });

  it("1D. Mappers front-end (qcmTrackClient & qcmConstructeurHelpers) préservent les 5 assertions Groupage sans tronquer la 5e", () => {
    const serverGroupage: ServerQuestionV2 = {
      ...makeCleanElection(),
      archetype: "groupage",
      groupageStatements: [
        { num: 1, text: "Assertion 1", isTrue: false },
        { num: 2, text: "Assertion 2", isTrue: false },
        { num: 3, text: "Assertion 3", isTrue: false },
        { num: 4, text: "Assertion 4", isTrue: true },
        { num: 5, text: "Assertion 5", isTrue: true },
      ],
      correctLetters: ["E"],
    };

    const mappedTrack = mapServerQuestionsPreservingIds([serverGroupage], 0, "Hémophilie", 0);
    expect(mappedTrack[0].groupageStatements).toHaveLength(5);
    expect(mappedTrack[0].groupageStatements?.[4].num).toBe(5);

    const mappedHelper = mapV2QuestionsToQuizQuestions([serverGroupage], "s1", 0, "discernement", "Hémophilie", 0);
    expect(mappedHelper[0].groupageStatements).toHaveLength(5);
    expect(mappedHelper[0].groupageStatements?.[4].num).toBe(5);
  });

  it("2A. PassationWorkspace utilise FocusQuestionStage en mode 1 à 1 (avec 5 assertions, ruban de rythme, déduction 4+5 => E) et QuestionCard en Vue Liste", () => {
    const q1 = makeFiveStatementGroupage();
    const series: QuizSeriesSession = {
      id: "ser-focus-1",
      courseRootTitle: "Hémophilie",
      seriesNumber: 1,
      displayTitle: "Hémophilie — Partie 1",
      createdAt: "18:00",
      archetypes: ["groupage"],
      cognitiveTier: "discernement",
      questions: [q1],
      userAnswers: {},
      examTimeLimitSec: null,
      isFacultyExamPreset: false,
    };

    const onPickOption = vi.fn();
    const { rerender } = render(
      <PassationWorkspace
        series={series}
        sourceCourse={null}
        sourceChapters={[]}
        examMode={false}
        examSecondsLeft={null}
        focusedQuestionIndex={0}
        passationLayout="focused"
        showDebrief={false}
        struckOptions={{}}
        revealedHints={{}}
        isGenerating={false}
        isExportingPdf={false}
        onFocusIndexChange={vi.fn()}
        onLayoutChange={vi.fn()}
        onToggleExamMode={vi.fn()}
        onPickOption={onPickOption}
        onToggleStrike={vi.fn()}
        onRevealHint={vi.fn()}
        onValidateQuestion={vi.fn()}
        onRetryQuestion={vi.fn()}
        onLogErrorCause={vi.fn()}
        onFinishSeries={vi.fn()}
        onExitDebrief={vi.fn()}
        onAppendQuestions={vi.fn()}
        onContinueSeries={vi.fn()}
        onAdvanceNextChapter={vi.fn()}
        onReviewMissed={vi.fn()}
        onResetSeries={vi.fn()}
        onExportPdf={vi.fn()}
        onGoToStudio={vi.fn()}
      />
    );

    // En mode 1 à 1 : FocusQuestionStage est monté (data-focus-stage-card="true") avec 5 assertions
    expect(document.querySelector('[data-focus-stage-card="true"]')).not.toBeNull();
    expect(screen.getByText(/5 assertions · code optique/i)).toBeTruthy();
    expect(screen.getByText(/injections intramusculaires sont strictement contre-indiquées/i)).toBeTruthy();

    // Scratchpad 1..5 : 1=F, 2=F, 3=F, 4=V, 5=V -> déduction live = E !
    const vButtons = screen.getAllByRole("button", { name: "V" });
    const fButtons = screen.getAllByRole("button", { name: "F" });
    expect(vButtons).toHaveLength(5);
    fireEvent.click(fButtons[0]);
    fireEvent.click(fButtons[1]);
    fireEvent.click(fButtons[2]);
    fireEvent.click(vButtons[3]);
    fireEvent.click(vButtons[4]);
    expect(screen.getByText(/Votre déduction → E/i)).toBeTruthy();

    // En mode Vue Liste : QuestionCard standard est monté (plus de data-focus-stage-card) et gère aussi 5 assertions
    rerender(
      <PassationWorkspace
        series={series}
        sourceCourse={null}
        sourceChapters={[]}
        examMode={false}
        examSecondsLeft={null}
        focusedQuestionIndex={0}
        passationLayout="list"
        showDebrief={false}
        struckOptions={{}}
        revealedHints={{}}
        isGenerating={false}
        isExportingPdf={false}
        onFocusIndexChange={vi.fn()}
        onLayoutChange={vi.fn()}
        onToggleExamMode={vi.fn()}
        onPickOption={onPickOption}
        onToggleStrike={vi.fn()}
        onRevealHint={vi.fn()}
        onValidateQuestion={vi.fn()}
        onRetryQuestion={vi.fn()}
        onLogErrorCause={vi.fn()}
        onFinishSeries={vi.fn()}
        onExitDebrief={vi.fn()}
        onAppendQuestions={vi.fn()}
        onContinueSeries={vi.fn()}
        onAdvanceNextChapter={vi.fn()}
        onReviewMissed={vi.fn()}
        onResetSeries={vi.fn()}
        onExportPdf={vi.fn()}
        onGoToStudio={vi.fn()}
      />
    );

    expect(document.querySelector('[data-focus-stage-card="true"]')).toBeNull();
    expect(document.querySelector('[data-qcm-card="true"]')).not.toBeNull();
    expect(screen.getByText(/injections intramusculaires sont strictement contre-indiquées/i)).toBeTruthy();
  });

  it("2B. QuestionCard (Vue Liste) déduit aussi E quand 4=V et 5=V sur un Groupage à 5 assertions", () => {
    const q = makeFiveStatementGroupage();
    render(
      <QuestionCard
        question={q}
        questionIndex={0}
        totalQuestions={3}
        examMode={false}
        isCompetitionLevel={false}
        isLocked={false}
        hintRevealed={false}
        onFocusCard={vi.fn()}
        onPickOption={vi.fn()}
        onToggleStrike={vi.fn()}
        onHoverOptionRef={vi.fn()}
        onRevealHint={vi.fn()}
        onValidate={vi.fn()}
        onRetry={vi.fn()}
        onLogErrorCause={vi.fn()}
      />
    );

    const toggleBtns = screen.getAllByRole("button", {
      name: /^Marquer l'assertion \d+ comme vraie ou fausse/i,
    });
    expect(toggleBtns).toHaveLength(5);
    // 1 clic = V, 2 clics = F
    fireEvent.click(toggleBtns[0]);
    fireEvent.click(toggleBtns[0]); // 1 -> F
    fireEvent.click(toggleBtns[1]);
    fireEvent.click(toggleBtns[1]); // 2 -> F
    fireEvent.click(toggleBtns[2]);
    fireEvent.click(toggleBtns[2]); // 3 -> F
    fireEvent.click(toggleBtns[3]); // 4 -> V
    fireEvent.click(toggleBtns[4]); // 5 -> V

    // La suggestion doit pointer sur E (et non D !)
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(5);
    const radioD = radios[3];
    const radioE = radios[4];
    expect(radioD.getAttribute("data-suggested")).toBeNull();
    expect(radioE.getAttribute("data-suggested")).toBe("true");
  });

  it("R1 (#1 Critical) buildRigorousQcmPromptV2 aligné sur 5 assertions Groupage + pureté QRM + 5 atomes dans planRenewalBatch", () => {
    const atoms = makeAtoms(10);
    const slots = planRenewalBatch({
      atoms,
      requestedCount: 5,
      archetypesSchedule: ["election", "censure", "complement_multiple", "groupage", "jumelage"],
      mode: "concours",
      ledger: [],
    });
    const grpSlot = slots.find((s) => s.archetype === "groupage");
    expect(grpSlot).toBeDefined();
    expect(grpSlot!.targetAtoms).toHaveLength(5);

    const { userPrompt } = buildRigorousQcmPromptV2({
      courseTitle: "Hémophilie",
      mode: "concours",
      domain: TEST_DOMAIN,
      slots,
      distractorPoolAtoms: atoms,
      excludedSignatures: [],
      caseIdPrefix: "case_v2",
    });
    expect(userPrompt).toContain("5 assertions");
    expect(userPrompt).not.toContain("4 assertions numérotées 1..4");
    expect(userPrompt).toContain("INTERDICTION ABSOLUE");
  });

  it("R2 (#2 Critical) buildSurgicalHardeningPromptV2 préserve groupageStatements, jumelageData, appliedCase et pedagogicalHint", () => {
    const atoms = makeAtoms(6);
    const weakGroupage: NormalizedQuestionV2 = {
      ...makeCleanElection(),
      archetype: "groupage",
      groupageStatements: [
        { num: 1, text: "A1", isTrue: true },
        { num: 2, text: "A2", isTrue: true },
        { num: 3, text: "A3", isTrue: true },
        { num: 4, text: "A4", isTrue: false },
        { num: 5, text: "A5", isTrue: false },
      ],
      pedagogicalHint: "Indice à préserver",
      appliedCase: {
        caseId: "c1",
        caseTitle: "Cas Hémophilie",
        mode: "progressif",
        stepIndex: 1,
        totalSteps: 2,
        stepLabel: "Étape 1/2",
        initialVignette: "Garçon de 6 ans avec hémarthrose.",
      },
    };
    const { userPrompt } = buildSurgicalHardeningPromptV2({
      weakItems: [{ question: weakGroupage, reasons: ["Énoncé trop bref"] }],
      distractorPoolAtoms: atoms,
      domain: TEST_DOMAIN,
    });
    expect(userPrompt).toContain('"groupageStatements"');
    expect(userPrompt).toContain('"appliedCase"');
    expect(userPrompt).toContain('"pedagogicalHint"');
  });

  it("R3 (#3 Important) Pureté des formats : accepte QRM médicaux courts et vignettes (1)(2)(3) en Élection, rejette les variantes de combos", () => {
    const vocab = new Set(["hemophilie", "facteur", "ferritine", "hbs", "fviii", "igg", "dyspnee", "thoracique"]);

    // 1. QRM médical valide avec libellés courts (< 10 car.) -> ACCEPTÉ
    const shortValidQrm = normalizeRawQuestionV2({
      raw: {
        archetype: "complement_multiple",
        stem: "Parmi les marqueurs biologiques suivants, lesquels sont classiquement mesurés dans ce bilan ?",
        options: [
          { letter: "A", text: "HbS > 80%", isCorrect: true, rationale: "Vrai" },
          { letter: "B", text: "FVIII", isCorrect: true, rationale: "Vrai" },
          { letter: "C", text: "Ferritine", isCorrect: false, rationale: "Faux" },
          { letter: "D", text: "pH < 7,35", isCorrect: false, rationale: "Faux" },
          { letter: "E", text: "IgG anti-A", isCorrect: false, rationale: "Faux" },
        ],
        globalExplanation: "HbS > 80% et FVIII sont les deux paramètres attendus dans ce bilan.",
      },
      mode: "entrainement",
      segmentId: "seg_hem",
      seed: 1,
      courseVocabulary: vocab,
    });
    expect(shortValidQrm).not.toBeNull();

    // 2. Élection clinique légitime listant (1) ... (2) ... (3) ... avec 5 options complètes -> ACCEPTÉ
    const clinicalElection = normalizeRawQuestionV2({
      raw: {
        archetype: "election",
        stem: "Chez un patient présentant (1) une dyspnée aiguë, (2) une douleur thoracique et (3) une tachycardie sinusale, quel examen d'imagerie demandez-vous en première intention ?",
        options: [
          { letter: "A", text: "Angioscanner thoracique injecté en urgence", isCorrect: true, rationale: "Vrai" },
          { letter: "B", text: "Échographie abdominale centrée sur le foie", isCorrect: false, rationale: "Faux" },
          { letter: "C", text: "IRM cérébrale avec séquences de diffusion", isCorrect: false, rationale: "Faux" },
          { letter: "D", text: "Radiographie standard du rachis lombaire", isCorrect: false, rationale: "Faux" },
          { letter: "E", text: "Scintigraphie osseuse corps entier tardive", isCorrect: false, rationale: "Faux" },
        ],
        globalExplanation: "L'angioscanner thoracique confirme l'embolie pulmonaire en première intention.",
      },
      mode: "entrainement",
      segmentId: "seg_hem",
      seed: 2,
      courseVocabulary: vocab,
    });
    expect(clinicalElection).not.toBeNull();

    // 3. Variantes de combos déguisés en QRM ("A, B et C", "1, 2 et 3 uniquement", "Seule 4 est exacte") -> REJETÉ
    const letterComboQrm = normalizeRawQuestionV2({
      raw: {
        archetype: "complement_multiple",
        stem: "Concernant l'hémophilie A sévère, choisissez la réponse appropriée :",
        options: [
          { letter: "A", text: "1, 2 et 3 uniquement", isCorrect: true, rationale: "Combo" },
          { letter: "B", text: "1 et 3 seules", isCorrect: false, rationale: "Combo" },
          { letter: "C", text: "Seule 4 est exacte", isCorrect: false, rationale: "Combo" },
          { letter: "D", text: "A, B et C", isCorrect: false, rationale: "Combo" },
          { letter: "E", text: "Aucune des combinaisons", isCorrect: false, rationale: "Combo" },
        ],
        globalExplanation: "Explication d'au moins vingt-quatre caractères.",
      },
      mode: "entrainement",
      segmentId: "seg_hem",
      seed: 3,
      courseVocabulary: vocab,
    });
    expect(letterComboQrm).toBeNull();
  });

  it("R4 (#4 Important) applySentenceRigorAuditV3 impose >= 78 en concours, plafonne la pénalité de similarité entre paires, et handlers exige >= 70 en refill/hardening", () => {
    const atoms = makeAtoms(2);
    const concoursQ: NormalizedQuestionV2 = {
      ...makeCleanElection(),
      mode: "concours",
    };
    // En concours, score 77 doit échouer (< 78), score 78 passe
    const audit77 = applySentenceRigorAuditV3(
      concoursQ,
      { passed: false, score: 77, blockingReasons: [], warnings: [] },
      [atoms[0]]
    );
    expect(audit77.passed).toBe(false);
    const audit78 = applySentenceRigorAuditV3(
      concoursQ,
      { passed: true, score: 78, blockingReasons: [], warnings: [] },
      [atoms[0]]
    );
    expect(audit78.passed).toBe(true);

    // 4 options très proches par gabarit médical ne doivent pas infliger -60 mais au plus -15
    const templateQ: NormalizedQuestionV2 = {
      ...makeCleanElection(),
      options: [
        { letter: "A", text: "Dosage plasmatique spécifique de l'activité coagulante du facteur VIII humain", isCorrect: true, rationale: "A" },
        { letter: "B", text: "Dosage plasmatique spécifique de l'activité coagulante du facteur IX humain", isCorrect: false, rationale: "B" },
        { letter: "C", text: "Dosage plasmatique spécifique de l'activité coagulante du facteur VII humain", isCorrect: false, rationale: "C" },
        { letter: "D", text: "Dosage plasmatique spécifique de l'activité coagulante du facteur XI humain", isCorrect: false, rationale: "D" },
        { letter: "E", text: "Dosage plasmatique spécifique de l'activité coagulante du facteur XII humain", isCorrect: false, rationale: "E" },
      ],
    };
    const auditTemplate = applySentenceRigorAuditV3(
      templateQ,
      { passed: true, score: 100, blockingReasons: [], warnings: [] },
      [atoms[0]]
    );
    expect(auditTemplate.score).toBeGreaterThanOrEqual(85);
    expect(auditTemplate.passed).toBe(true);

    const handlersSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/qcm-v3-handlers.ts"),
      "utf8"
    );
    expect(handlersSrc).toContain("rigorV3.blockingReasons.length === 0 && rigorV3.score >= 70");
  });

  it("R5 (#5 Important) PassationWorkspace ne détruit pas AnimatePresence par key sur FocusQuestionStage et resetNonce réinitialise le scratchpad", async () => {
    const passSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PassationWorkspace.tsx"),
      "utf8"
    );
    expect(passSrc).not.toMatch(/<FocusQuestionStage\s+key=\{\`\$\{currentQ\.id\}-\$\{resetNonce\}\`\}/);

    const q = makeFiveStatementGroupage();
    const { rerender } = render(
      <FocusQuestionStage
        question={q}
        questionIndex={0}
        totalQuestions={1}
        seriesQuestions={[q]}
        resetNonce={0}
        examMode={false}
        isCompetitionLevel={false}
        isLocked={false}
        hintRevealed={false}
        currentStreak={0}
        onJumpToIndex={vi.fn()}
        onPickOption={vi.fn()}
        onToggleStrike={vi.fn()}
        onHoverOptionRef={vi.fn()}
        onRevealHint={vi.fn()}
        onValidate={vi.fn()}
        onRetry={vi.fn()}
        onLogErrorCause={vi.fn()}
      />
    );

    const vBtns = screen.getAllByRole("button", { name: "V" });
    fireEvent.click(vBtns[0]);
    expect(vBtns[0].getAttribute("aria-pressed")).toBe("true");

    // Incrémentation de resetNonce -> remet à zéro le scratchpad V/F
    rerender(
      <FocusQuestionStage
        question={q}
        questionIndex={0}
        totalQuestions={1}
        seriesQuestions={[q]}
        resetNonce={1}
        examMode={false}
        isCompetitionLevel={false}
        isLocked={false}
        hintRevealed={false}
        currentStreak={0}
        onJumpToIndex={vi.fn()}
        onPickOption={vi.fn()}
        onToggleStrike={vi.fn()}
        onHoverOptionRef={vi.fn()}
        onRevealHint={vi.fn()}
        onValidate={vi.fn()}
        onRetry={vi.fn()}
        onLogErrorCause={vi.fn()}
      />
    );
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "V" })[0].getAttribute("aria-pressed")).toBe("false");
    });
  });

  it("R6 (#6 Important) qcmTrackClient préserve sourceRef et FocusQuestionStage affiche 'Ouvrir dans le cours' avec sourceRef seul", () => {
    const serverQ: ServerQuestionV2 = {
      ...makeCleanElection(),
      sourceAnchor: null,
      sourceRef: { page: 14, quote: "La perfusion de FVIII suit 1 UI/kg = +2 %.", label: "Diapositive 14" },
    };
    const mapped = mapServerQuestionsPreservingIds([serverQ], 0, "Hémophilie", 0, "health_sciences", "slide");
    expect(mapped[0].sourceRef).toEqual(serverQ.sourceRef);

    const onOpenSourceUnit = vi.fn();
    render(
      <FocusQuestionStage
        question={mapped[0]}
        questionIndex={0}
        totalQuestions={1}
        seriesQuestions={[mapped[0]]}
        answer={{ picked: "A", pickedLetters: ["A"], validated: true, isCorrect: true }}
        examMode={false}
        isCompetitionLevel={false}
        isLocked={false}
        hintRevealed={false}
        currentStreak={1}
        onJumpToIndex={vi.fn()}
        onPickOption={vi.fn()}
        onToggleStrike={vi.fn()}
        onHoverOptionRef={vi.fn()}
        onRevealHint={vi.fn()}
        onValidate={vi.fn()}
        onRetry={vi.fn()}
        onLogErrorCause={vi.fn()}
        onOpenSourceUnit={onOpenSourceUnit}
      />
    );

    const openBtn = screen.getByRole("button", { name: /Ouvrir dans le cours/i });
    fireEvent.click(openBtn);
    expect(onOpenSourceUnit).toHaveBeenCalledWith(14, "La perfusion de FVIII suit 1 UI/kg = +2 %.");
  });

  it("R7 (#7 Important) planCycleBatchV3 fait tourner targetCodeHint sur des sessions successives de 10 QCM dans le même cycle", () => {
    const atoms = makeAtoms(30);
    const schedule = ["election", "censure", "complement_multiple", "groupage", "jumelage"] as const;

    const session1 = planCycleBatchV3({
      allAtoms: atoms,
      activeCoveredAtomIds: [],
      requestedCount: 10,
      archetypesSchedule: [...schedule],
      mode: "entrainement",
      cycleNumber: 1,
      traversalOrder: "progressive",
      ledger: [],
    });
    const ledgerAfterS1 = session1.map((s, idx) => ({
      fingerprint: `fp_${idx}`,
      segmentId: "seg_hem",
      atomIds: s.targetAtoms.map((a) => a.atomId),
      archetype: s.archetype,
      cognitiveAngle: s.cognitiveAngle,
      signatureText: `sig_${idx}`,
    }));
    const session2 = planCycleBatchV3({
      allAtoms: atoms,
      activeCoveredAtomIds: [],
      requestedCount: 10,
      archetypesSchedule: [...schedule],
      mode: "entrainement",
      cycleNumber: 1,
      traversalOrder: "progressive",
      ledger: ledgerAfterS1,
    });

    const s1GroupCodes = session1.filter((s) => s.archetype === "groupage").map((s) => s.targetCodeHint);
    const s2GroupCodes = session2.filter((s) => s.archetype === "groupage").map((s) => s.targetCodeHint);
    expect(s1GroupCodes).not.toEqual(s2GroupCodes);
    expect(new Set([...s1GroupCodes, ...s2GroupCodes]).size).toBe(4);
  });

  it("R8 & R9 (#8-#9 Important) Catalogue 5 assertions, badge PDF 'ASSERTIONS 1 À 5' et ruban responsive 25 QCM", () => {
    const grpCatalog = QCM_FORMAT_CATALOG.find((c) => c.id === "groupage");
    expect(grpCatalog?.rule).toContain("5 assertions (1–5)");

    const badge = resolveQuestionTypeBadge(
      {
        question: "À propos de l'hémophilie A :",
        qcmType: "groupage",
        groupageStatements: [
          { num: 1, text: "A1", isTrue: false },
          { num: 2, text: "A2", isTrue: false },
          { num: 3, text: "A3", isTrue: false },
          { num: 4, text: "A4", isTrue: true },
          { num: 5, text: "A5", isTrue: true },
        ],
        groupageCodeHint: "A = 1,2,3 · B = 1,3 · C = 2,4 · D = 4 seule · E = Autre combinaison",
        options: [],
        correct: ["E"],
        explanation: "Exp",
      },
      0,
      "A = 1,2,3 · B = 1,3 · C = 2,4 · D = 4 seule · E = Autre combinaison"
    );
    expect(badge).toBe("QCM PAR GROUPAGE • ASSERTIONS 1 À 5");

    // 25 questions : FocusQuestionStage rend une barre continue mobile (zéro micro-boutons 4px) et break-words sur les assertions
    const twentyFive = Array.from({ length: 25 }, (_, i) =>
      makeFiveStatementGroupage({ id: `q-25-${i}` })
    );
    const { container } = render(
      <FocusQuestionStage
        question={twentyFive[0]}
        questionIndex={0}
        totalQuestions={25}
        seriesQuestions={twentyFive}
        examMode={false}
        isCompetitionLevel={false}
        isLocked={false}
        hintRevealed={false}
        currentStreak={0}
        onJumpToIndex={vi.fn()}
        onPickOption={vi.fn()}
        onToggleStrike={vi.fn()}
        onHoverOptionRef={vi.fn()}
        onRevealHint={vi.fn()}
        onValidate={vi.fn()}
        onRetry={vi.fn()}
        onLogErrorCause={vi.fn()}
      />
    );
    expect(container.querySelector('[data-mobile-compact-ribbon="true"]')).not.toBeNull();
    const stmtParagraph = screen.getByText(/injections intramusculaires sont strictement contre-indiquées/i);
    expect(stmtParagraph.className).toContain("break-words");
  });
});
