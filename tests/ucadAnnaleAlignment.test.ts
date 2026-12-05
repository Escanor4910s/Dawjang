import { describe, expect, test, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: vi.fn() }, auth: { getSession: vi.fn() } },
}));
import {
  estimateQuizDurationMin,
  resolveOpticalGridHint,
  resolveQuestionTypeBadge,
  splitQuestionStemAndAssertions,
  type QuizData,
} from "../src/utils/QuizPDF";
import { sanitizePdfText } from "../src/utils/MedicalDocumentPDF";
import {
  buildLesson,
  computeAnnaleProgramGaps,
  computeCorpusAnalysis,
  estimateExamDurationMin,
  extractExamYear,
  isCachedAnnaleCrossContaminated,
  isTransversalChapterTitle,
  parseUniversalExamAnnale,
  sessionToPdfQuestions,
  type ExamSession,
} from "../src/lib/examenBlancEngine";
import {
  createExamDesign,
  type ObservedExamQuestion,
} from "../supabase/functions/_shared/exam-design";
import {
  auditExamBlockGates,
  detectExplanationKeyContradiction,
  detectSelfContradictoryVerdict,
  hasMetaCoursePhrasing,
  isJumelageTautology,
  lintExamBlockNbme,
  rebalanceGroupageAssertions,
  remapExplanationLetters,
  sanitizeMedicalTypography,
  sanitizeMetaCoursePhrasing,
  shuffleBlockOptionsServerSide,
} from "../supabase/functions/_shared/nbme-linter";
import {
  validateReviewedExamBlock,
  type ReviewedExamBlock,
} from "../supabase/functions/_shared/exam-validation";

const MS_COURSE =
  "Le lupus érythémateux systémique associe un érythème malaire en vespertilio, une photosensibilité, des anticorps anti-ADN natif et anti-Sm, ainsi qu'une consommation du complément C3 et C4. " +
  "La sclérodermie systémique comporte un phénomène de Raynaud, une sclérodactylie, des télangiectasies, des calcifications sous-cutanées et une atteinte œsophagienne ; les anticorps anti-centromères sont associés à la forme limitée et les anti-Scl70 à la forme diffuse. " +
  "La maladie de Behçet associe une aphtose bipolaire buccale et génitale, une uvéite, une pseudo-folliculite et un test pathergique positif, sans anticorps anti-ADN natif. " +
  "Le syndrome de Gougerot-Sjögren associe une xérostomie, une xérophtalmie et des anticorps anti-SSA et anti-SSB. " +
  "La dermatomyosite associe un érythème liliacé des paupières, des papules de Gottron, un déficit musculaire proximal bilatéral et symétrique et une élévation des CPK.";

function makeGroupageOptions() {
  return [
    { letter: "A", text: "1 + 2 + 3" },
    { letter: "B", text: "1 + 3" },
    { letter: "C", text: "2 + 4" },
    { letter: "D", text: "4 seulement" },
    { letter: "E", text: "Autre choix" },
  ];
}

function makeReviewedGroupageBlock(
  truthPatterns: Array<[boolean, boolean, boolean, boolean]>,
  initialExplanations?: string[]
): ReviewedExamBlock {
  const statementsPool = [
    "Érythème malaire en vespertilio",
    "Anticorps anti-ADN natif",
    "Consommation du complément C3 et C4",
    "Aphtose bipolaire avec test pathergique positif",
  ];
  const falseStatement = "Absence totale de photosensibilité au cours du lupus";
  const trueStatements = [
    "Érythème malaire en vespertilio",
    "Anticorps anti-ADN natif",
    "Consommation du complément C3 et C4",
    "Photosensibilité cutanée caractéristique",
  ];
  const falseStatements = [
    "Absence totale de photosensibilité",
    "Présence constante d'anticorps anti-Jo1",
    "Atteinte exclusive des muscles oculomoteurs",
    "Normalité constante du bilan immunologique",
  ];

  const computeLetter = (truth: [boolean, boolean, boolean, boolean]): string => {
    const nums = truth.flatMap((v, idx) => (v ? [idx + 1] : [])).join("+");
    if (nums === "1+2+3") return "A";
    if (nums === "1+3") return "B";
    if (nums === "2+4") return "C";
    if (nums === "4") return "D";
    return "E";
  };

  const items = truthPatterns.map((truth, idx) => {
    let tIdx = 0;
    let fIdx = 0;
    const statements = truth.map((isTrue) =>
      isTrue ? trueStatements[tIdx++ % trueStatements.length] : falseStatements[fIdx++ % falseStatements.length]
    );
    const key = computeLetter(truth);
    const trueNums = truth.flatMap((v, i) => (v ? [i + 1] : []));
    const defaultExp =
      key === "E"
        ? `Les assertions exactes sont ${trueNums.join(", ")} (soit ${trueNums.join("+")}, réponse E : autre choix).`
        : `Les assertions exactes sont ${trueNums.join(", ")} (réponse ${key}).`;
    return {
      format: "GROUPAGE" as const,
      stem: `Parmi les manifestations suivantes du lupus érythémateux systémique (item ${idx + 1}), lesquelles sont exactes ?`,
      statements: statements.length === 4 ? statements : statementsPool.map((s, i) => (truth[i] ? s : falseStatement)),
      groupageCodeHint: "A=1+2+3 ; B=1+3 ; C=2+4 ; D=4 ; E=autre choix",
      options: makeGroupageOptions(),
      correct: [key],
      explanation: initialExplanations?.[idx] ?? defaultExp,
    };
  });

  return {
    kind: "STANDALONE",
    header: "QCM par Groupage",
    items,
    validation: {
      version: 1,
      status: "passed",
      differentModel: false,
      items: items.map((item, idx) => ({
        index: idx,
        answerable: true,
        unambiguous: true,
        correct: [...item.correct],
        statementTruth: [...truthPatterns[idx]],
        explanation: item.explanation,
        optionVerdicts: item.options.map((opt) => ({
          letter: opt.letter,
          isTrue: opt.letter === item.correct[0],
          reason:
            opt.letter === item.correct[0]
              ? `Combinaison exacte correspondant à ${opt.letter}.`
              : `Combinaison inexacte.`,
          sourceQuote: "Le lupus érythémateux systémique associe un érythème malaire en vespertilio",
        })),
      })),
    },
  };
}

describe("PDF QuizPDF — badges dossier clinique, assertions groupage dynamiques & clinicalLead", () => {
  test("conserve le sous-format docimologique exact à l'intérieur d'un dossier clinique", () => {
    const base: QuizData["questions"][number] = {
      question: "Question clinique",
      isClinicalCase: true,
    };

    expect(
      resolveQuestionTypeBadge({ ...base, qcmType: "groupage" }, 4)
    ).toBe("DOSSIER CLINIQUE • QCM PAR GROUPAGE (1 À 4)");
    expect(
      resolveQuestionTypeBadge({ ...base, qcmType: "groupage" }, 5)
    ).toBe("DOSSIER CLINIQUE • QCM PAR GROUPAGE (1 À 5)");
    expect(resolveQuestionTypeBadge({ ...base, qcmType: "censure" })).toBe(
      "DOSSIER CLINIQUE • QCM DE CENSURE"
    );
    expect(resolveQuestionTypeBadge({ ...base, qcmType: "election" })).toBe(
      "DOSSIER CLINIQUE • QCM D'ÉLECTION"
    );
    expect(resolveQuestionTypeBadge({ ...base, qcmType: "jumelage" })).toBe(
      "DOSSIER CLINIQUE • QCM DE JUMELAGE"
    );
    expect(resolveQuestionTypeBadge({ ...base, qcmType: "association" })).toBe(
      "DOSSIER CLINIQUE • QCM D'ASSOCIATION"
    );
    expect(
      resolveQuestionTypeBadge({ ...base, qcmType: "complement_multiple" })
    ).toBe("DOSSIER CLINIQUE • QCM À COMPLÉMENT MULTIPLE");
  });

  test("gère aussi les anciens exports où qcmType vaut cas_clinique avec type renseigné", () => {
    expect(
      resolveQuestionTypeBadge({
        question: "Quel diagnostic ?",
        qcmType: "cas_clinique",
        type: "Dossier · Censure",
        clinicalCase: "Patiente de 28 ans...",
      })
    ).toBe("DOSSIER CLINIQUE • QCM DE CENSURE");

    expect(
      resolveQuestionTypeBadge(
        {
          question: "Quels signes ?",
          qcmType: "cas_clinique",
          type: "Dossier · Groupage",
          groupageCodeHint: "A=1+2+3 ; B=1+3 ; C=2+4 ; D=4 ; E=autre choix",
        },
        4
      )
    ).toBe("DOSSIER CLINIQUE • QCM PAR GROUPAGE (1 À 4)");
  });

  test("adapte dynamiquement ASSERTIONS 1 À 4 vs 1 À 5 en QCM Groupage autonome", () => {
    expect(
      resolveQuestionTypeBadge({ question: "Stem", qcmType: "groupage" }, 4)
    ).toBe("QCM PAR GROUPAGE • ASSERTIONS 1 À 4");
    expect(
      resolveQuestionTypeBadge({ question: "Stem", qcmType: "groupage" }, 5)
    ).toBe("QCM PAR GROUPAGE • ASSERTIONS 1 À 5");
    expect(
      resolveQuestionTypeBadge(
        {
          question: "Stem",
          qcmType: "groupage",
          groupageCodeHint: "A=1+2+3 ; B=1+3 ; C=2+4 ; D=4 ; E=autre choix",
        },
        0
      )
    ).toBe("QCM PAR GROUPAGE • ASSERTIONS 1 À 4");
  });

  test("splitQuestionStemAndAssertions sépare proprement les 4 assertions UCAD et le Jumelage", () => {
    const groupage = splitQuestionStemAndAssertions(
      "Quels signes orientent vers un lupus ?\n1. Érythème malaire\n2. Photosensibilité\n3. Anti-ADN natif\n4. Test pathergique"
    );
    expect(groupage.mainStem).toBe("Quels signes orientent vers un lupus ?");
    expect(groupage.assertions).toHaveLength(4);

    const jumelage = splitQuestionStemAndAssertions(
      "Indiquez la relation entre ces deux propositions.\nPremière proposition : Le lupus consomme le C3.\nPARCE QUE\nSeconde proposition : Il existe des complexes immuns circulants."
    );
    expect(jumelage.assertions).toEqual([
      "Première proposition : Le lupus consomme le C3.",
      "PARCE QUE",
      "Seconde proposition : Il existe des complexes immuns circulants.",
    ]);
  });
});

describe("remapExplanationLetters — 12 motifs réels de Sujet n°9 & préservation des sigles médicaux", () => {
  test("Q02 : liste après mot-clé + sélecteur sans duplication de lettres", () => {
    const map = new Map([
      ["A", "C"],
      ["B", "B"],
      ["C", "A"],
      ["D", "E"],
      ["E", "D"],
    ]);
    const res = remapExplanationLetters(
      "Les options A, B, C et D correspondent toutes à des critères mineurs. Seule E est fausse.",
      map
    );
    expect(res).toContain("Les options A, B, C et E");
    expect(res).toContain("Seule D est fausse");
    expect(res).not.toMatch(/C,\s*B,\s*C/);
  });

  test("Q03 : lettres suivies de glose entre parenthèses et parenthèse finale", () => {
    const map = new Map([
      ["A", "B"],
      ["B", "A"],
      ["C", "D"],
      ["D", "E"],
      ["E", "C"],
    ]);
    const res = remapExplanationLetters(
      "A (achromie), C (télangiectasies) et E (calcifications) appartiennent au CREST. Le purpura vasculaire (D) est exclu.",
      map
    );
    expect(res).toBe(
      "B (achromie), D (télangiectasies) et C (calcifications) appartiennent au CREST. Le purpura vasculaire (E) est exclu."
    );
  });

  test("Q06 : lettres en début de phrase suivies de « est la seule » / « est fausse »", () => {
    const map = new Map([
      ["A", "C"],
      ["B", "A"],
      ["C", "B"],
      ["D", "D"],
      ["E", "E"],
    ]);
    const res = remapExplanationLetters(
      "B est la seule proposition exacte. A est fausse car l'atteinte est bilatérale.",
      map
    );
    expect(res).toBe(
      "A est la seule proposition exacte. C est fausse car l'atteinte est bilatérale."
    );
  });

  test("Q09 : liste + « E est donc faux »", () => {
    const map = new Map([
      ["A", "A"],
      ["B", "B"],
      ["C", "C"],
      ["D", "E"],
      ["E", "D"],
    ]);
    const res = remapExplanationLetters(
      "Les propositions A, B, C et D sont exactes. E est donc faux.",
      map
    );
    expect(res).toBe("Les propositions A, B, C et E sont exactes. D est donc faux.");
  });

  test("Q14 : liste entre parenthèses (A, C, E) + clé B", () => {
    const map = new Map([
      ["A", "D"],
      ["B", "A"],
      ["C", "B"],
      ["D", "E"],
      ["E", "C"],
    ]);
    const res = remapExplanationLetters(
      "L'utilisation exclusive d'une seule technique (A, C, E) est insuffisante ; B est la bonne réponse.",
      map
    );
    expect(res).toBe(
      "L'utilisation exclusive d'une seule technique (B, C, D) est insuffisante ; A est la bonne réponse."
    );
  });

  test("Q16 : liste autonome « A, C et D » + gloses « B (anti-ADN) » et « E (atteinte rénale) »", () => {
    const map = new Map([
      ["A", "B"],
      ["B", "D"],
      ["C", "C"],
      ["D", "E"],
      ["E", "A"],
    ]);
    const res = remapExplanationLetters(
      "A, C et D font partie de ces critères. B (anti-ADN) et E (atteinte rénale) sont exclus.",
      map
    );
    expect(res).toBe(
      "B, C et E font partie de ces critères. D (anti-ADN) et A (atteinte rénale) sont exclus."
    );
  });

  test("Q18 : « A, B et C sont exactes... D est fausse »", () => {
    const map = new Map([
      ["A", "A"],
      ["B", "B"],
      ["C", "D"],
      ["D", "C"],
      ["E", "E"],
    ]);
    const res = remapExplanationLetters(
      "A, B et C sont exactes. D est fausse car la myopathie cortisonique épargne les muscles oculaires.",
      map
    );
    expect(res).toBe(
      "A, B et D sont exactes. C est fausse car la myopathie cortisonique épargne les muscles oculaires."
    );
  });

  test("Q22 : remappage simultané d'échanges croisés B↔D et A↔E", () => {
    const map = new Map([
      ["A", "E"],
      ["B", "D"],
      ["C", "C"],
      ["D", "B"],
      ["E", "A"],
    ]);
    const res = remapExplanationLetters(
      "B est vraie, D est vraie, C est vraie. A est fausse et E est fausse.",
      map
    );
    expect(res).toBe(
      "D est vraie, B est vraie, C est vraie. E est fausse et A est fausse."
    );
  });

  test("Q26 : liste 4 lettres « A, B, C et E » + « D est FAUSSE »", () => {
    const map = new Map([
      ["A", "D"],
      ["B", "B"],
      ["C", "C"],
      ["D", "A"],
      ["E", "E"],
    ]);
    const res = remapExplanationLetters(
      "A, B, C et E sont toutes des affirmations exactes. En revanche, D est FAUSSE.",
      map
    );
    expect(res).toBe(
      "B, C, D et E sont toutes des affirmations exactes. En revanche, A est FAUSSE."
    );
  });

  test("Q28 : verdicts « A (VRAIE)... B (FAUSSE)... C (VRAIE)... D (VRAIE)... E (FAUSSE) »", () => {
    const map = new Map([
      ["A", "C"],
      ["B", "A"],
      ["C", "D"],
      ["D", "E"],
      ["E", "B"],
    ]);
    const res = remapExplanationLetters(
      "A (VRAIE) : fibrose. B (FAUSSE) : spasme. C (VRAIE) : calcinose. D (VRAIE) : télangiectasies. E (FAUSSE) : psoriasis.",
      map
    );
    expect(res).toBe(
      "C (VRAIE) : fibrose. A (FAUSSE) : spasme. D (VRAIE) : calcinose. E (VRAIE) : télangiectasies. B (FAUSSE) : psoriasis."
    );
  });

  test("Q32 : permutation cyclique complète sans dérive", () => {
    const map = new Map([
      ["A", "B"],
      ["B", "C"],
      ["C", "D"],
      ["D", "E"],
      ["E", "A"],
    ]);
    const res = remapExplanationLetters(
      "A est vraie, B est vraie, C est vraie, D est fausse et E est vraie.",
      map
    );
    expect(res).toBe(
      "B est vraie, C est vraie, D est vraie, E est fausse et A est vraie."
    );
  });

  test("Q33 : liste 4 lettres + « C est correct »", () => {
    const map = new Map([
      ["A", "A"],
      ["B", "B"],
      ["C", "D"],
      ["D", "C"],
      ["E", "E"],
    ]);
    const res = remapExplanationLetters(
      "A, B, D et E sont des signes classiques. C est correct comme proposition à censurer.",
      map
    );
    expect(res).toBe(
      "A, B, C et E sont des signes classiques. D est correct comme proposition à censurer."
    );
  });

  test("préserve intégralement les sigles et classifieurs médicaux lors d'une permutation totale", () => {
    const map = new Map([
      ["A", "E"],
      ["B", "D"],
      ["C", "A"],
      ["D", "B"],
      ["E", "C"],
    ]);
    const medicalSentence =
      "Le patient a reçu de la Vitamine B12 et de la vitamine D ; le dosage du C3, du C4, des IgA et du HLA-B27 oriente le diagnostic. " +
      "L'hépatite B, le stade C de Child, la protéine C réactive et le lymphocyte B sont classiques. " +
      "Réponse exacte : A (et non B).";
    const res = remapExplanationLetters(medicalSentence, map);

    expect(res).toContain("Vitamine B12");
    expect(res).toContain("vitamine D");
    expect(res).toContain("C3");
    expect(res).toContain("C4");
    expect(res).toContain("IgA");
    expect(res).toContain("HLA-B27");
    expect(res).toContain("hépatite B");
    expect(res).toContain("stade C");
    expect(res).toContain("protéine C");
    expect(res).toContain("lymphocyte B");
    expect(res).toContain("Le patient a reçu");
    expect(res).toContain("Réponse exacte : E (et non D).");
  });
});

describe("shuffleBlockOptionsServerSide — garde anti-contradiction post-mélange", () => {
  test("élimine toute contradiction entre clé et explication après mélange (ELECTION, CENSURE, COMPLEMENT_MULTIPLE)", () => {
    const block: ReviewedExamBlock = {
      kind: "STANDALONE",
      header: "Épreuve mixte",
      items: [
        {
          format: "ELECTION",
          stem: "Quel auto-anticorps est le plus spécifique du lupus érythémateux systémique ?",
          options: [
            { letter: "A", text: "Anticorps anti-Sm" },
            { letter: "B", text: "Anticorps anti-centromères" },
            { letter: "C", text: "Anticorps anti-Scl70" },
            { letter: "D", text: "Anticorps anti-SSA" },
            { letter: "E", text: "Anticorps anti-SSB" },
          ],
          correct: ["A"],
          // Contradiction volontaire en entrée (comme un LLM défaillant) : prétend que B est la seule exacte
          explanation: "B est la seule proposition exacte. A est fausse.",
        },
        {
          format: "CENSURE",
          stem: "Parmi les manifestations suivantes de la maladie de Behçet, laquelle est fausse ?",
          options: [
            { letter: "A", text: "Aphtose buccale récidivante" },
            { letter: "B", text: "Aphtose génitale" },
            { letter: "C", text: "Uvéite" },
            { letter: "D", text: "Anticorps anti-ADN natif" },
            { letter: "E", text: "Test pathergique positif" },
          ],
          correct: ["D"],
          explanation: "A, B, C et E sont exactes. D est fausse car la maladie de Behçet ne comporte pas d'anti-ADN natif.",
        },
        {
          format: "COMPLEMENT_MULTIPLE",
          stem: "Quelles manifestations appartiennent au syndrome de Gougerot-Sjögren ?",
          options: [
            { letter: "A", text: "Xérostomie" },
            { letter: "B", text: "Xérophtalmie" },
            { letter: "C", text: "Anticorps anti-SSA" },
            { letter: "D", text: "Test pathergique positif" },
            { letter: "E", text: "Papules de Gottron" },
          ],
          correct: ["A", "B", "C"],
          explanation: "A (VRAIE), B (VRAIE) et C (VRAIE) caractérisent le Sjögren. D (FAUSSE) et E (FAUSSE) orientent ailleurs.",
        },
      ],
      validation: {
        version: 1,
        status: "passed",
        differentModel: false,
        items: [
          {
            index: 0,
            answerable: true,
            unambiguous: true,
            correct: ["A"],
            explanation: "A est la seule proposition exacte.",
            optionVerdicts: [
              { letter: "A", isTrue: true, reason: "Les anti-Sm sont spécifiques du lupus.", sourceQuote: "des anticorps anti-ADN natif et anti-Sm" },
              { letter: "B", isTrue: false, reason: "Associés à la sclérodermie limitée.", sourceQuote: "les anticorps anti-centromères sont associés à la forme limitée" },
              { letter: "C", isTrue: false, reason: "Associés à la sclérodermie diffuse.", sourceQuote: "les anti-Scl70 à la forme diffuse" },
              { letter: "D", isTrue: false, reason: "Associés au Sjögren.", sourceQuote: "des anticorps anti-SSA et anti-SSB" },
              { letter: "E", isTrue: false, reason: "Associés au Sjögren.", sourceQuote: "des anticorps anti-SSA et anti-SSB" },
            ],
          },
          {
            index: 1,
            answerable: true,
            unambiguous: true,
            correct: ["D"],
            explanation: "A, B, C et E sont exactes. D est fausse.",
            optionVerdicts: [
              { letter: "A", isTrue: true, reason: "Présente dans Behçet.", sourceQuote: "aphtose bipolaire buccale et génitale" },
              { letter: "B", isTrue: true, reason: "Présente dans Behçet.", sourceQuote: "aphtose bipolaire buccale et génitale" },
              { letter: "C", isTrue: true, reason: "Présente dans Behçet.", sourceQuote: "une uvéite, une pseudo-folliculite" },
              { letter: "D", isTrue: false, reason: "Absents dans Behçet.", sourceQuote: "sans anticorps anti-ADN natif" },
              { letter: "E", isTrue: true, reason: "Présent dans Behçet.", sourceQuote: "un test pathergique positif" },
            ],
          },
          {
            index: 2,
            answerable: true,
            unambiguous: true,
            correct: ["A", "B", "C"],
            explanation: "A, B et C sont vraies.",
            optionVerdicts: [
              { letter: "A", isTrue: true, reason: "Sécheresse buccale du Sjögren.", sourceQuote: "associe une xérostomie, une xérophtalmie" },
              { letter: "B", isTrue: true, reason: "Sécheresse oculaire du Sjögren.", sourceQuote: "associe une xérostomie, une xérophtalmie" },
              { letter: "C", isTrue: true, reason: "Auto-anticorps du Sjögren.", sourceQuote: "des anticorps anti-SSA et anti-SSB" },
              { letter: "D", isTrue: false, reason: "Signe de Behçet.", sourceQuote: "un test pathergique positif" },
              { letter: "E", isTrue: false, reason: "Signe de dermatomyosite.", sourceQuote: "des papules de Gottron" },
            ],
          },
        ],
      },
    };

    for (const seed of [1, 7, 42, 99, 2025]) {
      const shuffled = shuffleBlockOptionsServerSide(block, seed);
      for (const item of shuffled.items) {
        expect(
          detectExplanationKeyContradiction(
            item.explanation,
            item.format,
            item.correct,
            item.options.map((o) => o.letter)
          )
        ).toBe(false);
      }
      expect(
        validateReviewedExamBlock(
          shuffled,
          {
            kind: "STANDALONE",
            formats: ["ELECTION", "CENSURE", "COMPLEMENT_MULTIPLE"],
            optionCounts: [5, 5, 5],
          },
          MS_COURSE
        )
      ).toEqual([]);
    }
  });

  test("detectExplanationKeyContradiction détecte les motifs complexes de Sujet n°9 (Q03, Q14, Q16) sans faux positif", () => {
    const letters = ["A", "B", "C", "D", "E"];
    // Q03 : liste glosée citant D (absent de la clé A,C,E) + contradiction finale sur (D)
    expect(
      detectExplanationKeyContradiction(
        "A (achromie), C (télangiectasies) et D (calcifications) sont des manifestations classiques. Le purpura (D) n'est pas mentionné.",
        "COMPLEMENT_MULTIPLE",
        ["A", "C", "E"],
        letters
      )
    ).toBe(true);
    // Q14 : liste négative entre parenthèses incluant la clé B
    expect(
      detectExplanationKeyContradiction(
        "L'utilisation exclusive d'une seule technique (A, B, E) ne correspond pas aux recommandations.",
        "ELECTION",
        ["B"],
        letters
      )
    ).toBe(true);
    // Q16 : « A, C et D font partie » + « E (atteinte rénale) n'est pas un critère » alors que la clé est B,C,E
    expect(
      detectExplanationKeyContradiction(
        "A, C et D font partie de ces critères. E (atteinte rénale) n'est pas un critère retenu.",
        "COMPLEMENT_MULTIPLE",
        ["B", "C", "E"],
        letters
      )
    ).toBe(true);
    // Zéro faux positif sur une explication parfaitement alignée
    expect(
      detectExplanationKeyContradiction(
        "B, C et E font partie de ces critères. A (achromie) et D (purpura) ne sont pas des critères retenus.",
        "COMPLEMENT_MULTIPLE",
        ["B", "C", "E"],
        letters
      )
    ).toBe(false);
  });
});

describe("rebalanceGroupageAssertions — équilibre A/B/C/D, plafond E et cohérence d'explication", () => {
  test("permute 3T/1F → A, 2T/2F → alternance B/C, 1T/3F → D", () => {
    const block = makeReviewedGroupageBlock([
      [true, false, true, true], // 3T/1F initialement E (1+3+4) -> A (1+2+3)
      [true, true, false, false], // 2T/2F initialement E (1+2) -> B ou C
      [false, false, true, true], // 2T/2F initialement E (3+4) -> l'autre parmi B/C
      [false, true, false, false], // 1T/3F initialement E (2) -> D (4)
    ]);

    const rebalanced = rebalanceGroupageAssertions(block, 11);
    expect(rebalanced.items[0].correct).toEqual(["A"]);
    expect(rebalanced.validation.items[0].statementTruth).toEqual([true, true, true, false]);
    expect(rebalanced.items[0].explanation).toMatch(/1,\s*2(?:,\s*|\s+et\s+)3/);
    expect(rebalanced.items[0].explanation).toMatch(/1\s*\+\s*2\s*\+\s*3/);
    expect(rebalanced.items[0].explanation).toContain("réponse A");
    expect(rebalanced.items[0].explanation).not.toMatch(/\bA\s*[:(]\s*autre\s+choix/i);

    const k2Keys = [rebalanced.items[1].correct[0], rebalanced.items[2].correct[0]].sort();
    expect(k2Keys).toEqual(["B", "C"]);

    expect(rebalanced.items[3].correct).toEqual(["D"]);
    expect(rebalanced.validation.items[3].statementTruth).toEqual([false, false, false, true]);

    expect(
      validateReviewedExamBlock(
        rebalanced,
        {
          kind: "STANDALONE",
          formats: ["GROUPAGE", "GROUPAGE", "GROUPAGE", "GROUPAGE"],
          optionCounts: [5, 5, 5, 5],
        },
        MS_COURSE
      )
    ).toEqual([]);
  });

  test("plafonne strictement la proportion de E (≤ 30%) sur 12 Groupage initialement tous E", () => {
    const twelveEs: Array<[boolean, boolean, boolean, boolean]> = Array.from(
      { length: 12 },
      (_, idx) =>
        idx % 3 === 0
          ? [true, false, true, true] // 3T/1F (1+3+4 = E)
          : idx % 3 === 1
          ? [true, true, false, false] // 2T/2F (1+2 = E)
          : [false, true, false, false] // 1T/3F (2 = E)
    );
    const block = makeReviewedGroupageBlock(twelveEs);
    const rebalanced = rebalanceGroupageAssertions(block, 17);

    const counts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    for (const it of rebalanced.items) {
      counts[it.correct[0]] = (counts[it.correct[0]] || 0) + 1;
    }

    expect(counts.A).toBeGreaterThanOrEqual(2);
    expect(counts.B).toBeGreaterThanOrEqual(1);
    expect(counts.C).toBeGreaterThanOrEqual(1);
    expect(counts.D).toBeGreaterThanOrEqual(2);
    expect(counts.E / 12).toBeLessThanOrEqual(0.3);
  });

  test("remplace proprement les phrases de conclusion « ne correspond à aucun des codes A, B, C ou D, donc la réponse est E (autre choix) » lors d'un rééquilibrage E→A", () => {
    const staleEConclusion =
      "Les assertions 1, 3 et 4 sont exactes. La combinaison 1+3+4 ne correspond à aucun des codes A, B, C ou D, donc la réponse est E (autre choix).";
    const block = makeReviewedGroupageBlock(
      [[true, false, true, true]],
      [staleEConclusion]
    );
    const rebalanced = rebalanceGroupageAssertions(block, 3);
    expect(rebalanced.items[0].correct).toEqual(["A"]);
    expect(rebalanced.items[0].explanation).not.toMatch(/aucun des codes/i);
    expect(rebalanced.items[0].explanation).not.toMatch(/autre choix/i);
    expect(rebalanced.items[0].explanation).not.toMatch(/r[eé]ponse\s+(?:est\s+)?E\b/i);
    expect(rebalanced.items[0].explanation).toMatch(/r[eé]ponse\s+A/i);
  });
});

describe("lintExamBlockNbme & sanitizeMetaCoursePhrasing — zéro formulation méta-cours", () => {
  test("détecte et nettoie les références méta-cours sans toucher aux locutions cliniques", () => {
    expect(hasMetaCoursePhrasing("Selon le cours, quel est le traitement de première intention ?")).toBe(true);
    expect(hasMetaCoursePhrasing("Quelle posologie est recommandée par le cours ?")).toBe(true);
    expect(hasMetaCoursePhrasing("Selon le tableau d'équivalence du cours, 5 mg de prednisone équivalent à :")).toBe(true);
    expect(hasMetaCoursePhrasing("Au cours du lupus érythémateux systémique, quelle atteinte est fréquente ?")).toBe(false);
    expect(hasMetaCoursePhrasing("En cours de traitement par corticoïdes, quel suivi s'impose ?")).toBe(false);

    const s1 = sanitizeMetaCoursePhrasing("Selon le cours, quel est le traitement de première intention ?");
    expect(s1).toBe("Quel est le traitement de première intention ?");
    expect(hasMetaCoursePhrasing(s1)).toBe(false);

    const s2 = sanitizeMetaCoursePhrasing("Quelle posologie est recommandée par le cours ?");
    expect(s2).toBe("Quelle posologie est recommandée ?");
    expect(hasMetaCoursePhrasing(s2)).toBe(false);

    const s3 = sanitizeMetaCoursePhrasing("Selon le tableau d'équivalence du cours, 5 mg de prednisone équivalent à :");
    expect(hasMetaCoursePhrasing(s3)).toBe(false);
    expect(s3).toContain("5 mg de prednisone");

    const preserved = "Au cours du lupus érythémateux systémique, l'atteinte rénale est grave.";
    expect(sanitizeMetaCoursePhrasing(preserved)).toBe(preserved);
  });

  test("lintExamBlockNbme signale META_COURSE_PHRASING et MISSING_PROGRESSIVE_LEAD", () => {
    const block = makeReviewedGroupageBlock([
      [true, true, true, false],
      [true, false, true, false],
      [false, true, false, true],
    ]);
    block.kind = "CAS_CLINIQUE";
    block.vignette = "Patiente de 26 ans reçue pour polyarthralgies fébriles et érythème malaire.";
    block.items[0].stem = "Selon le cours, quels signes orientent vers un lupus chez cette patiente ?";

    const lint = lintExamBlockNbme(block);
    expect(lint.passed).toBe(false);
    expect(lint.issues.some((i) => i.code === "META_COURSE_PHRASING")).toBe(true);
    expect(lint.issues.some((i) => i.code === "MISSING_PROGRESSIVE_LEAD")).toBe(true);
  });
});

describe("parseUniversalExamAnnale — fidélité docimologique UCAD Maladies Systémiques", () => {
  const msLessons = [
    buildLesson("les", "Lupus érythémateux systémique", MS_COURSE, MS_COURSE.length, "Maladies Systémiques"),
    buildLesson("sclero", "Sclérodermie systémique", MS_COURSE, MS_COURSE.length, "Maladies Systémiques"),
    buildLesson("behcet", "Maladie de Behçet", MS_COURSE, MS_COURSE.length, "Maladies Systémiques"),
    buildLesson("dm", "Dermatomyosite", MS_COURSE, MS_COURSE.length, "Maladies Systémiques"),
  ];

  test("récupère proprement les énoncés placés AVANT « QCM N » (mise en page Exam 2025 / Eval 2019)", () => {
    const annaleText = [
      "EC MALADIES DE SYSTEME — EXAMEN 2025",
      "Cas clinique 1",
      "Une femme de 32 ans consulte pour une faiblesse musculaire proximale et un érythème liliacé des paupières.",
      "Quel diagnostic évoquez-vous en premier ?",
      "QCM 4",
      "ELECTION",
      "A. Dermatomyosite",
      "B. Maladie de Behçet",
      "C. Sclérodermie systémique",
      "D. Polyarthrite rhumatoïde",
      "E. Vascularite à ANCA",
      "Pour confirmer le diagnostic suspecté, quels auto-anticorps rechercheriez-vous ?",
      "QCM 5",
      "CENSURE",
      "A. Anticorps anti JO-1",
      "B. Anticorps anti-Mi2",
      "C. Anticorps anti-MDA5",
      "D. Anticorps anti-TIF1 gamma",
      "E. Anticorps anti-centromères",
    ].join("\n");

    const parsed = parseUniversalExamAnnale(annaleText, msLessons, "Maladies Systémiques");
    expect(parsed.isOtherSubjectOnly).toBe(false);
    expect(parsed.questionCount).toBe(2);
    const q4 = parsed.observedQuestions.find((q) => q.number === 4);
    const q5 = parsed.observedQuestions.find((q) => q.number === 5);

    expect(q4).toBeDefined();
    expect(q4?.format).toBe("ELECTION");
    expect(q4?.stem).toContain("Quel diagnostic évoquez-vous en premier");
    expect(q4?.optionTexts?.[4]).not.toContain("Pour confirmer le diagnostic suspecté");

    expect(q5).toBeDefined();
    expect(q5?.format).toBe("CENSURE");
    expect(q5?.stem).toContain("auto-anticorps rechercheriez-vous");
    expect(q5?.optionCount).toBe(5);
  });

  test("ne déclasse JAMAIS les CENSURE et ELECTION UCAD à énoncé pluriel en COMPLEMENT_MULTIPLE", () => {
    const annaleText = [
      "EC MALADIES DE SYSTEME",
      "QCM 1",
      "CENSURE",
      "Quels sont les autres signes cliniques à rechercher chez cette patiente lupique ?",
      "A. Érythème malaire en vespertilio",
      "B. Photosensibilité",
      "C. Ulcérations buccales",
      "D. Alopécie non cicatricielle",
      "E. Test pathergique positif",
      "QCM 2",
      "ELECTION",
      "Quelles sont les hypothèses diagnostiques principales devant ce tableau ?",
      "A. Lupus érythémateux systémique",
      "B. Sclérodermie systémique",
      "C. Dermatomyosite",
      "D. Maladie de Behçet",
      "E. Syndrome de Gougerot-Sjögren",
      "QCM 3",
      "CENSURE",
      "Parmi les molécules suivantes quelles sont celles utilisées dans le lupus ?",
      "A. Hydroxychloroquine",
      "B. Prednisone",
      "C. Mycophénolate mofétil",
      "D. Azathioprine",
      "E. Pénicilline G en monothérapie",
    ].join("\n");

    const parsed = parseUniversalExamAnnale(annaleText, msLessons, "Maladies Systémiques");
    expect(parsed.formatCounts.COMPLEMENT_MULTIPLE || 0).toBe(0);
    expect(parsed.formatCounts.CENSURE).toBe(2);
    expect(parsed.formatCounts.ELECTION).toBe(1);
    expect(parsed.observedQuestions.every((q) => q.format !== "COMPLEMENT_MULTIPLE")).toBe(true);
  });

  test("conserve les dossiers cliniques progressifs (variantes OCR, romains, sans titre) malgré les changements internes de format", () => {
    const annaleText = [
      "EC MALADIES DE SYSTEME",
      "Ca clinique 1",
      "Une patiente de 29 ans est hospitalisée pour polyarthralgies fébriles et érythème malaire.",
      "GROUPAGE :",
      "QCM 1",
      "Quels auto-anticorps confirment le diagnostic chez cette patiente ?",
      "1. Anti-ADN natif",
      "2. Anti-Sm",
      "3. Anti-nucléaires",
      "4. Anti-centromères",
      "A. 1+2+3",
      "B. 1+3",
      "C. 2+4",
      "D. 4",
      "E. Autre choix",
      "À l'examen clinique, vous retrouvez des œdèmes des membres inférieurs.",
      "CENSURE :",
      "QCM 2",
      "Quel examen paraclinique est inutile devant ce tableau ?",
      "A. Protéinurie des 24 heures",
      "B. Créatininémie",
      "C. Dosage C3 et C4",
      "D. ECBU",
      "E. Test pathergique cutané",
      "ELECTION :",
      "QCM 3",
      "Quel traitement de fond introduisez-vous chez cette patiente ?",
      "A. Hydroxychloroquine",
      "B. Colchicine seule",
      "C. Amoxicilline",
      "D. Metformine",
      "E. Furosémide seul",
      "JUMELAGE :",
      "QCM 4",
      "Chez cette patiente, la poussée s'accompagne d'une hypocomplémentémie PARCE QUE des complexes immuns activent la voie classique.",
      "A. Vrai / Vrai avec relation de cause à effet",
      "B. Vrai / Vrai sans relation de cause à effet",
      "C. Vrai / Faux",
      "D. Faux / Vrai",
      "E. Faux / Faux",
      "CAS CLINIQUE V",
      "Un homme de 35 ans consulte pour une aphtose bipolaire récidivante et une uvéite antérieure.",
      "QCM 5",
      "ELECTION",
      "Quel diagnostic retenez-vous ?",
      "A. Maladie de Behçet",
      "B. Lupus systémique",
      "C. Sclérodermie",
      "D. Dermatomyosite",
      "E. Sjögren",
      "Une femme de 48 ans consulte pour un phénomène de Raynaud sévère et une sclérodactylie évoluant depuis deux ans.",
      "QCM 6",
      "ELECTION",
      "Quel anticorps est associé à la forme limitée ?",
      "A. Anticorps anti-centromères",
      "B. Anticorps anti-ADN natif",
      "C. Anticorps anti-Jo1",
      "D. Anticorps anti-Sm",
      "E. Anticorps anti-SSA",
    ].join("\n");

    const parsed = parseUniversalExamAnnale(annaleText, msLessons, "Maladies Systémiques");
    expect(parsed.questionCount).toBe(6);
    // Aucun des 4 formats internes (GROUPAGE, CENSURE, ELECTION, JUMELAGE) ne doit tronquer le Cas clinique 1
    const firstFour = parsed.observedQuestions.filter((q) => q.number >= 1 && q.number <= 4);
    expect(firstFour).toHaveLength(4);
    expect(firstFour.every((q) => q.inCase)).toBe(true);
    expect(new Set(firstFour.map((q) => q.caseKey)).size).toBe(1);
    // CAS CLINIQUE V et la vignette sans titre doivent également être détectés en dossier clinique
    expect(parsed.observedQuestions.find((q) => q.number === 5)?.inCase).toBe(true);
    expect(parsed.observedQuestions.find((q) => q.number === 6)?.inCase).toBe(true);
    expect(parsed.caseCount).toBeGreaterThanOrEqual(3);
  });

  test("rejette les fichiers Hématologie-only nommés « Hemato & MS » et accepte « Exam_2022_MS.pdf »", () => {
    const hematoOnlyText = [
      "EPREUVE D'HEMATOLOGIE CLINIQUE — SESSION 2020",
      "QCM 1",
      "Concernant la drépanocytose homozygote SS et l'hémoglobinose C, quelle est la réponse exacte ?",
      "A. Crises vaso-occlusives fréquentes",
      "B. Électrophorèse normale",
      "C. Absence d'anémie hémolytique",
      "D. Hyperplaquettose isolée constante",
      "E. Guérison spontanée à l'âge adulte",
      "QCM 2",
      "Concernant la leucémie myéloïde chronique (LMC) et le chromosome Philadelphie BCR-ABL :",
      "A. Translocation t(9;22)",
      "B. Myélémie équilibrée absente",
      "C. Traitement par pénicilline",
      "D. Lymphocytose monoclonale B",
      "E. Thrombopénie constante au diagnostic",
      "QCM 3",
      "Concernant l'hémophilie A sévère (déficit en facteur VIII) et le myélome multiple :",
      "A. Allongement isolé du TCA",
      "B. Allongement du temps de saignement",
      "C. Thrombopénie majeure constante",
      "D. TP effondré",
      "E. Transmission autosomique dominante",
    ].join("\n");

    const rejected = parseUniversalExamAnnale(
      hematoOnlyText,
      msLessons,
      "Maladies Systémiques",
      undefined,
      "Exam 2020 Hemato & MS.pdf"
    );
    expect(rejected.isOtherSubjectOnly).toBe(true);
    expect(rejected.questionCount).toBe(0);

    const pureMsHead =
      "=== SECTION EC2 : MALADIES DE SYSTEME ===\nQCM 1\nELECTION\nQuel auto-anticorps signe le lupus ?\nA. Anti-ADN natif\nB. Anti-centromères\nC. Anti-Jo1\nD. Anti-Scl70\nE. Anti-SSA";
    expect(isCachedAnnaleCrossContaminated("Exam_2022_MS.pdf", pureMsHead)).toBe(false);
    const accepted = parseUniversalExamAnnale(
      pureMsHead,
      msLessons,
      "Maladies Systémiques",
      undefined,
      "Exam_2022_MS.pdf"
    );
    expect(accepted.isOtherSubjectOnly).toBe(false);
    expect(accepted.questionCount).toBe(1);
  });
});

describe("createExamDesign — dossiers cliniques UCAD réalistes sans bruit COMPLEMENT_MULTIPLE", () => {
  test("reproduit un ratio CAS_CLINIQUE élevé (60-100%) sans bruit COMPLEMENT_MULTIPLE tout en préservant JUMELAGE", () => {
    const observed: ObservedExamQuestion[] = [];
    // 50 questions observées réparties en 10 dossiers de 4 QCM (80% inCase) + 10 isolées
    // Formats UCAD : 22 GROUPAGE, 13 CENSURE, 10 ELECTION, 4 JUMELAGE + 1 seul bruit parasite COMPLEMENT_MULTIPLE (2%)
    const formats: Array<ObservedExamQuestion["format"]> = [
      ...Array(22).fill("GROUPAGE"),
      ...Array(13).fill("CENSURE"),
      ...Array(10).fill("ELECTION"),
      ...Array(4).fill("JUMELAGE"),
      "COMPLEMENT_MULTIPLE",
    ];
    formats.forEach((fmt, idx) => {
      const inCase = idx < 40;
      observed.push({
        number: idx + 1,
        format: fmt,
        optionCount: 5,
        inCase,
        caseKey: inCase ? `Exam_2025::case-${Math.floor(idx / 4) + 1}` : undefined,
        stem: `Question observée ${idx + 1}`,
        sourceTitle: "Exam_2025_MS.pdf",
      });
    });

    const design = createExamDesign({
      lessonIds: ["les", "sclero", "behcet", "dm", "sjogren", "cortico"],
      questions: observed,
      referenceQuestionCount: 25,
      hasAnnales: true,
      preserveRareFormats: true,
    });

    expect(design.totalQuestions).toBe(25);
    expect(design.formatCounts.COMPLEMENT_MULTIPLE || 0).toBe(0);
    expect(design.formatCounts.JUMELAGE || 0).toBeGreaterThanOrEqual(1);

    const caseBlocks = design.blocks.filter((b) => b.kind === "CAS_CLINIQUE");
    const caseQuestionCount = caseBlocks.reduce((acc, b) => acc + b.formats.length, 0);
    expect(caseQuestionCount / design.totalQuestions).toBeGreaterThanOrEqual(0.6);
    expect(caseBlocks.length).toBeGreaterThanOrEqual(3);
    // Dossiers cohérents (au moins 3 questions par dossier, pas de miettes à 1 question)
    expect(caseBlocks.every((b) => b.formats.length >= 3)).toBe(true);
  });
});

describe("Contrat bout-en-bout sessionToPdfQuestions → QuizPDF", () => {
  test("conserve qcmType, isClinicalCase, clinicalCase unique sur Q1 et clinicalLead séparé", () => {
    const session: ExamSession = {
      id: "sess-ucad-1",
      title: "Examen Blanc Maladies Systémiques",
      ueName: "UE Hémato-Immunologie",
      subjectName: "Maladies Systémiques",
      createdAt: Date.now(),
      durationMin: 60,
      timerRemainingSec: 3600,
      finished: false,
      blocks: [
        {
          id: "blk-case-1",
          kind: "CAS_CLINIQUE",
          header: "CAS CLINIQUE I — Lupus érythémateux systémique",
          vignette: "Une femme de 27 ans consulte pour des polyarthralgies fébriles et un érythème malaire.",
          lessonIds: ["les"],
          items: [
            {
              id: "q1",
              number: 1,
              format: "GROUPAGE",
              stem: "Quels éléments orientent vers un lupus ?",
              statements: ["Érythème malaire", "Photosensibilité", "Anti-ADN natif", "Test pathergique"],
              groupageCodeHint: "A=1+2+3 ; B=1+3 ; C=2+4 ; D=4 ; E=autre choix",
              options: makeGroupageOptions(),
              correct: ["A"],
              explanation: "Les assertions 1, 2 et 3 sont exactes.",
            },
            {
              id: "q2",
              number: 2,
              format: "CENSURE",
              lead: "À l'examen clinique, la pression artérielle est à 160/100 mmHg avec œdèmes des membres inférieurs.",
              stem: "Quel élément biologique n'est pas attendu dans cette poussée rénale ?",
              options: [
                { letter: "A", text: "Protéinurie glomérulaire" },
                { letter: "B", text: "Hypocomplémentémie C3/C4" },
                { letter: "C", text: "Hématurie microscopique" },
                { letter: "D", text: "Élévation des anti-ADN natif" },
                { letter: "E", text: "Hypercomplémentémie isolée" },
              ],
              correct: ["E"],
              explanation: "E est fausse : la poussée lupique consomme le complément.",
            },
            {
              id: "q3",
              number: 3,
              format: "ELECTION",
              lead: "Le bilan immunologique confirme la présence d'anticorps anti-ADN natif à titre élevé.",
              stem: "Quel traitement de fond doit être prescrit chez cette patiente ?",
              options: [
                { letter: "A", text: "Hydroxychloroquine" },
                { letter: "B", text: "Colchicine" },
                { letter: "C", text: "Allopurinol" },
                { letter: "D", text: "Méthotrexate seul" },
                { letter: "E", text: "Aspirine seule" },
              ],
              correct: ["A"],
              explanation: "L'hydroxychloroquine est le traitement de fond de référence.",
            },
            {
              id: "q4",
              number: 4,
              format: "JUMELAGE",
              lead: "Sous corticothérapie et hydroxychloroquine, l'évolution est favorable.",
              stem: "Indiquez la relation entre les deux propositions.",
              statements: [
                "Un suivi ophtalmologique régulier est indispensable sous hydroxychloroquine",
                "Ce médicament expose à un risque de rétinopathie toxique",
              ],
              options: [
                { letter: "A", text: "Vrai / Vrai avec relation de cause à effet" },
                { letter: "B", text: "Vrai / Vrai sans relation de cause à effet" },
                { letter: "C", text: "Vrai / Faux" },
                { letter: "D", text: "Faux / Vrai" },
                { letter: "E", text: "Faux / Faux" },
              ],
              correct: ["A"],
              explanation: "Les deux propositions sont vraies avec lien causal.",
            },
          ],
        },
      ],
    };

    const pdfQuestions = sessionToPdfQuestions(session);
    expect(pdfQuestions).toHaveLength(4);

    // Vignette affichée une seule fois (Q1) mais isClinicalCase=true sur toutes les questions du dossier
    expect(pdfQuestions[0].clinicalCase).toContain("femme de 27 ans");
    expect(pdfQuestions[0].clinicalCaseHeader).toContain("CAS CLINIQUE I");
    expect(pdfQuestions[1].clinicalCase).toBeUndefined();
    expect(pdfQuestions.every((q) => q.isClinicalCase === true)).toBe(true);

    // qcmType préserve le vrai sous-format (jamais écrasé en "cas_clinique")
    expect(pdfQuestions.map((q) => q.qcmType)).toEqual([
      "groupage",
      "censure",
      "election",
      "jumelage",
    ]);

    // clinicalLead séparé du corps de la question (pas dupliqué dans q.question)
    expect(pdfQuestions[1].clinicalLead).toContain("160/100 mmHg");
    expect(pdfQuestions[1].question).not.toContain("160/100 mmHg");
    expect(pdfQuestions[2].clinicalLead).toContain("anti-ADN natif");

    // Badges PDF finaux exacts pour Q1..Q4
    const badges = pdfQuestions.map((q) => {
      const { assertions } = splitQuestionStemAndAssertions(q.question);
      const count = assertions.filter((a) => /^[1-9]\s*[.)]/.test(a.trim())).length;
      return resolveQuestionTypeBadge(q, count, q.groupageCodeHint || "");
    });
    expect(badges).toEqual([
      "DOSSIER CLINIQUE • QCM PAR GROUPAGE (1 À 4)",
      "DOSSIER CLINIQUE • QCM DE CENSURE",
      "DOSSIER CLINIQUE • QCM D'ÉLECTION",
      "DOSSIER CLINIQUE • QCM DE JUMELAGE",
    ]);
  });
});

describe("DawJang-UCAD v2.0 — typographie PDF (Sujet n°10 Q03/Q15/Q23), OMR & durée réaliste", () => {
  test("sanitizePdfText ne corrompt JAMAIS « précède le cancer » ni « glucocorticoïde le plus puissant »", () => {
    expect(sanitizePdfText("La dermatomyosite précède le cancer dans 20 % des cas.")).toBe(
      "La dermatomyosite précède le cancer dans 20 % des cas."
    );
    expect(sanitizePdfText("La dexaméthasone est le glucocorticoïde le plus puissant.")).toBe(
      "La dexaméthasone est le glucocorticoïde le plus puissant."
    );
    expect(sanitizePdfText("Le patient a le signe du châle afin de le confirmer.")).toBe(
      "Le patient a le signe du châle afin de le confirmer."
    );
  });

  test("sanitizePdfText nettoie soft-hyphens, LaTeX, anti-Sc170, ædémati et « Maladies Systémique »", () => {
    expect(sanitizePdfText("télan\u00ADgiectasies et anticorps anti-Sc170")).toBe(
      "télangiectasies et anticorps anti-Scl70"
    );
    expect(sanitizePdfText("Aspect ædématié de l'æsophage en $C_3$ avec $\\geq 4$ critères")).toBe(
      "Aspect œdématié de l'œsophage en C_3 avec >= 4 critères"
    );
    expect(sanitizePdfText("Sujet n°10 — Maladies Systémique (10~mg, \\hat{a}ge \\leq 40)")).toBe(
      "Sujet n°10 — Maladies Systémiques (10 mg, âge <= 40)"
    );
    // Ne touche pas au singulier « Maladie systémique »
    expect(sanitizePdfText("Maladie systémique rare")).toBe("Maladie systémique rare");
  });

  test("resolveOpticalGridHint adapte la consigne OMR (unique case vs la ou les cases)", () => {
    const singleChoiceOnly: QuizData["questions"] = [
      { question: "Q1", qcmType: "groupage", correct: ["A"] },
      { question: "Q2", qcmType: "censure", correct: ["D"] },
      { question: "Q3", qcmType: "election", correct: ["B"] },
      { question: "Q4", qcmType: "jumelage", correct: ["C"] },
    ];
    expect(resolveOpticalGridHint(singleChoiceOnly)).toBe(
      "Noircissez l'unique case correspondant à votre réponse (Lecture optique A–E)"
    );

    const withMulti: QuizData["questions"] = [
      ...singleChoiceOnly,
      { question: "Q5", qcmType: "complement_multiple", correct: ["A", "C"] },
    ];
    expect(resolveOpticalGridHint(withMulti)).toBe(
      "Noircissez la ou les cases correspondant à votre réponse (Lecture optique A–E)"
    );
  });

  test("estime la durée d'épreuve à ~2 min/QCM lorsque les dossiers cliniques ≥ 50 %", () => {
    expect(estimateExamDurationMin(33, 25)).toBeGreaterThanOrEqual(65);
    expect(estimateExamDurationMin(30, 0)).toBeLessThanOrEqual(50);

    const heavyCaseQuestions: QuizData["questions"] = Array.from({ length: 30 }, (_, idx) => ({
      question: `Q${idx + 1}`,
      qcmType: "groupage",
      isClinicalCase: idx < 24,
    }));
    expect(estimateQuizDurationMin({ questions: heavyCaseQuestions })).toBe(60);
    expect(estimateQuizDurationMin({ durationMin: 70, questions: heavyCaseQuestions })).toBe(70);
  });
});

describe("DawJang-UCAD v2.0 — pondération par récence, sunset CM, symétrie OMR 5 options, routage & couverture", () => {
  test("retire COMPLEMENT_MULTIPLE obsolète, unifie 5 options OMR et route les chapitres transversaux en STANDALONE", () => {
    const observed: ObservedExamQuestion[] = [];
    // Anciennes annales 2019-2020 avec quelques COMPLEMENT_MULTIPLE et 4-options
    for (let i = 0; i < 12; i++) {
      observed.push({
        number: i + 1,
        format: i < 4 ? "COMPLEMENT_MULTIPLE" : "ELECTION",
        optionCount: i === 0 ? 4 : 5,
        inCase: false,
        stem: `Ancienne question ${i + 1}`,
        sourceTitle: i < 6 ? "Exam_2019_MS.pdf" : "Exam_2020_MS.pdf",
        year: i < 6 ? 2019 : 2020,
      });
    }
    // Annales récentes 2024 et 2025 (40 QCM, 0 COMPLEMENT_MULTIPLE, 85% en dossiers de 5 QCM, 100% 5 options)
    const recentFmts: Array<ObservedExamQuestion["format"]> = [
      "GROUPAGE",
      "GROUPAGE",
      "ELECTION",
      "CENSURE",
      "JUMELAGE",
    ];
    for (const yr of [2024, 2025]) {
      for (let i = 0; i < 20; i++) {
        const inCase = i < 16;
        observed.push({
          number: i + 1,
          format: recentFmts[i % recentFmts.length],
          optionCount: 5,
          inCase,
          caseKey: inCase ? `Exam_${yr}::case-${Math.floor(i / 4) + 1}` : undefined,
          stem: `Question récente ${yr} #${i + 1}`,
          sourceTitle: `Exam_${yr}_MS.pdf`,
          year: yr,
        });
      }
    }

    expect(extractExamYear("Exam_2023-2024_MS.pdf")).toBe(2024);
    expect(isTransversalChapterTitle("Introduction aux maladies systémiques")).toBe(true);
    expect(isTransversalChapterTitle("Auto-anticorps en médecine interne")).toBe(true);
    expect(isTransversalChapterTitle("Dermatomyosite et polymyosite")).toBe(false);

    const lessonTitles: Record<string, string> = {
      intro: "Introduction aux maladies systémiques",
      autoac: "Auto-anticorps en médecine interne",
      cortico: "Corticothérapie générale",
      dm: "Dermatomyosite",
      sarco: "Sarcoïdose",
      sclero: "Sclérodermie systémique",
      sapl: "Syndrome des antiphospholipides (SAPL)",
    };

    const design = createExamDesign({
      lessonIds: Object.keys(lessonTitles),
      lessonTitles,
      questions: observed,
      referenceQuestionCount: 30,
      hasAnnales: true,
      preserveRareFormats: true,
    });

    // 1. COMPLEMENT_MULTIPLE obsolète retiré
    expect(design.formatCounts.COMPLEMENT_MULTIPLE || 0).toBe(0);
    // 2. Symétrie OMR : 100% des ELECTION/CENSURE planifiés à 5 options
    for (const blk of design.blocks) {
      blk.formats.forEach((fmt, idx) => {
        if (fmt === "ELECTION" || fmt === "CENSURE") {
          expect(blk.optionCounts[idx]).toBe(5);
        }
      });
    }
    // 3. Chapitres cliniques routés prioritairement en CAS_CLINIQUE, chapitres transversaux en STANDALONE
    const caseLessonIds = new Set(
      design.blocks.filter((b) => b.kind === "CAS_CLINIQUE").flatMap((b) => b.lessonIds)
    );
    const standaloneLessonIds = new Set(
      design.blocks.filter((b) => b.kind === "STANDALONE").flatMap((b) => b.lessonIds)
    );
    expect(caseLessonIds.has("dm")).toBe(true);
    expect(caseLessonIds.has("sarco")).toBe(true);
    expect(caseLessonIds.has("sclero")).toBe(true);
    expect(standaloneLessonIds.has("intro")).toBe(true);
    expect(standaloneLessonIds.has("autoac")).toBe(true);
  });

  test("computeAnnaleProgramGaps identifie les thèmes d'annales majeurs absents des chapitres sélectionnés", () => {
    const annales = [
      {
        examId: "ex-2024",
        title: "Exam_2024_MS.pdf",
        observedQuestions: [
          { number: 1, format: "GROUPAGE" as const, optionCount: 5, inCase: true, stem: "Chez cette patiente atteinte de lupus érythémateux systémique avec anti-ADN natif", sourceTitle: "Exam_2024_MS.pdf" },
          { number: 2, format: "CENSURE" as const, optionCount: 5, inCase: true, stem: "Parmi les signes du lupus systémique et néphropathie lupique", sourceTitle: "Exam_2024_MS.pdf" },
          { number: 3, format: "ELECTION" as const, optionCount: 5, inCase: true, stem: "Maladie de Behçet avec aphtose bipolaire et uvéite", sourceTitle: "Exam_2024_MS.pdf" },
          { number: 4, format: "ELECTION" as const, optionCount: 5, inCase: true, stem: "Sclérodermie systémique et sclérodactylie", sourceTitle: "Exam_2024_MS.pdf" },
        ],
      },
      {
        examId: "ex-2025",
        title: "Exam_2025_MS.pdf",
        observedQuestions: [
          { number: 1, format: "GROUPAGE" as const, optionCount: 5, inCase: true, stem: "Lupus érythémateux systémique et érythème malaire", sourceTitle: "Exam_2025_MS.pdf" },
          { number: 2, format: "CENSURE" as const, optionCount: 5, inCase: true, stem: "Maladie de Behçet et test pathergique positif", sourceTitle: "Exam_2025_MS.pdf" },
          { number: 3, format: "ELECTION" as const, optionCount: 5, inCase: true, stem: "Sclérodermie systémique diffuse et anti-Scl70", sourceTitle: "Exam_2025_MS.pdf" },
        ],
      },
    ];

    // L'étudiant n'a sélectionné que Sclérodermie — Lupus & Behçet doivent être signalés comme manquants
    const scleroOnlyCourse =
      "La sclérodermie systémique associe un phénomène de Raynaud, une sclérodactylie, des télangiectasies, des calcifications sous-cutanées et une atteinte œsophagienne avec anticorps anti-centromères ou anti-Scl70.";
    const selectedLessons = [
      buildLesson("sclero", "Sclérodermie systémique", scleroOnlyCourse, scleroOnlyCourse.length, "Maladies Systémiques"),
    ];
    const gaps = computeAnnaleProgramGaps(annales, selectedLessons);
    const gapThemes = gaps.map((g) => g.theme.toLowerCase());

    expect(gapThemes.some((t) => t.includes("lupus"))).toBe(true);
    expect(gapThemes.some((t) => t.includes("beh"))).toBe(true);
    expect(gapThemes.some((t) => t.includes("sclérodermie") || t.includes("sclerodermie"))).toBe(false);
  });
});

describe("DawJang-UCAD v2.0 (v3.2) — Zero-Desync, Q19/Q09/Q01/Q28, Groupage E/A1-False & Gates G1–G9", () => {
  test("détecte et élimine par construction les désynchronisations de Sujet n°10 (Q04/Q17/Q18/Q24/Q26/Q31)", () => {
    const letters = ["A", "B", "C", "D", "E"];
    // Format nu « A VRAIE : ... E FAUSSE : ... La proposition inexacte est donc B » (Q04/Q18/Q24/Q31)
    expect(
      detectExplanationKeyContradiction(
        "A VRAIE : érythème malaire. E FAUSSE : test pathergique. La proposition inexacte est donc B.",
        "CENSURE",
        ["B"],
        letters
      )
    ).toBe(true);

    // Format parenthésé « (A faux) ... (E faux) » lorsque A est la clé (Q17)
    expect(
      detectExplanationKeyContradiction(
        "Le lupus associe des anti-ADN (A faux) et épargne les reins (E faux).",
        "ELECTION",
        ["A"],
        letters
      )
    ).toBe(true);

    // Shuffle-Before-Render garantit 0 désynchronisation sur CENSURE même si le brouillon avait A VRAIE / E FAUSSE
    const censureBlock: ReviewedExamBlock = {
      kind: "STANDALONE",
      header: "Censure UCAD",
      items: [
        {
          format: "CENSURE",
          stem: "Concernant la maladie de Behçet, identifiez la proposition inexacte.",
          options: [
            { letter: "A", text: "Aphtose buccale récidivante" },
            { letter: "B", text: "Aphtose génitale" },
            { letter: "C", text: "Uvéite" },
            { letter: "D", text: "Test pathergique positif" },
            { letter: "E", text: "Anticorps anti-ADN natif" },
          ],
          correct: ["E"],
          explanation: "A VRAIE : aphtose buccale. E FAUSSE : absents dans Behçet. La proposition inexacte est donc E.",
        },
      ],
      validation: {
        version: 1,
        status: "passed",
        differentModel: false,
        items: [
          {
            index: 0,
            answerable: true,
            unambiguous: true,
            correct: ["E"],
            explanation: "A VRAIE : aphtose buccale. E FAUSSE : absents dans Behçet.",
            optionVerdicts: [
              { letter: "A", isTrue: true, reason: "A VRAIE : critère majeur d'aphtose buccale.", sourceQuote: "aphtose bipolaire buccale et génitale" },
              { letter: "B", isTrue: true, reason: "B VRAIE : critère d'aphtose génitale.", sourceQuote: "aphtose bipolaire buccale et génitale" },
              { letter: "C", isTrue: true, reason: "C VRAIE : atteinte oculaire fréquente.", sourceQuote: "une uvéite, une pseudo-folliculite" },
              { letter: "D", isTrue: true, reason: "D VRAIE : hypersensibilité cutanée caractéristique.", sourceQuote: "un test pathergique positif" },
              { letter: "E", isTrue: false, reason: "E FAUSSE : absence d'anti-ADN natif dans Behçet.", sourceQuote: "sans anticorps anti-ADN natif" },
            ],
          },
        ],
      },
    };

    for (const seed of [2, 13, 29, 77]) {
      const shuffled = shuffleBlockOptionsServerSide(censureBlock, seed);
      const item = shuffled.items[0];
      expect(
        detectExplanationKeyContradiction(item.explanation, item.format, item.correct, letters)
      ).toBe(false);
      // L'explication synthétisée désigne exactement la nouvelle lettre-clé post-mélange
      expect(item.explanation).toContain(`réponse ${item.correct[0]}`);
      expect(
        validateReviewedExamBlock(
          shuffled,
          { kind: "STANDALONE", formats: ["CENSURE"], optionCounts: [5] },
          MS_COURSE
        )
      ).toEqual([]);
    }
  });

  test("détecte les verdicts auto-contradictoires (Sujet n°10 Q19) et les tautologies de Jumelage (Q09)", () => {
    expect(
      detectSelfContradictoryVerdict(
        "Cette proposition est vrai en soi, mais selon l'énoncé implicite elle est retenue comme fausse car elle n'est pas une nouveauté."
      )
    ).toBe(true);
    expect(
      detectSelfContradictoryVerdict(
        "Les anticorps anti-Sm sont très spécifiques du lupus érythémateux systémique."
      )
    ).toBe(false);

    expect(
      isJumelageTautology(
        "Le syndrome de Löfgren associe érythème noueux, adénopathies hilaires bilatérales et polyarthralgies, et la fièvre y est constante",
        "La fièvre est inconstante dans le syndrome de Löfgren"
      )
    ).toBe(true);
    expect(
      isJumelageTautology(
        "Au cours de la maladie de Still, la fièvre y est constante",
        "Au cours de cette affection, la fièvre est inconstante"
      )
    ).toBe(true);
    expect(
      isJumelageTautology(
        "Le lupus s'accompagne d'une hypocomplémentémie C3 et C4",
        "Des complexes immuns activent la voie classique du complément"
      )
    ).toBe(false);
  });

  test("signale ABSOLUTE_DISTRACTOR sur les assertions fausses de GROUPAGE (Sujet n°10 Q01/Q28) et vérifie l'équilibre E + Assertion 1 FAUSSE", () => {
    const absBlock = makeReviewedGroupageBlock([[true, true, true, false]]);
    absBlock.items[0].statements = [
      "Érythème malaire en vespertilio",
      "Anticorps anti-ADN natif",
      "Consommation du complément C3 et C4",
      "Les corticoïdes n'ont aucune place et sont exclusivement contre-indiqués, jamais utilisés",
    ];
    const lint = lintExamBlockNbme(absBlock);
    expect(lint.issues.some((i) => i.code === "ABSOLUTE_DISTRACTOR")).toBe(true);

    // 14 Groupages : équilibre A/B/C/D/E réaliste (E présent ~15-25%) + Assertion 1 FAUSSE >= 33%
    const fourteenPatterns: Array<[boolean, boolean, boolean, boolean]> = [
      [true, false, true, true],
      [true, false, true, true],
      [true, false, true, true],
      [true, false, true, true],
      [true, false, true, true],
      [true, false, true, true],
      [true, false, true, true],
      [true, true, false, false],
      [true, true, false, false],
      [true, true, false, false],
      [true, true, false, false],
      [true, true, false, false],
      [false, true, false, false],
      [false, true, false, false],
    ];
    const fourteenBlock = makeReviewedGroupageBlock(fourteenPatterns);
    const rebalanced = rebalanceGroupageAssertions(fourteenBlock, 19);

    const eCount = rebalanced.items.filter((it) => it.correct[0] === "E").length;
    const a1FalseCount = rebalanced.validation.items.filter(
      (rev) => rev.statementTruth?.[0] === false
    ).length;

    expect(eCount).toBeGreaterThanOrEqual(1);
    expect(eCount / 14).toBeLessThanOrEqual(0.3);
    expect(a1FalseCount / 14).toBeGreaterThanOrEqual(0.33);
  });

  test("sanitizeMedicalTypography & sanitizeMetaCoursePhrasing (« le cours précise que ») + auditExamBlockGates G1–G9", () => {
    expect(sanitizeMedicalTypography("télan\u00ADgiectasies, anti-Sc170, ædématié, >= 4, <= 20, 5~mg, \\hat{a}ge")).toBe(
      "télangiectasies, anti-Scl70, œdématié, ≥ 4, ≤ 20, 5 mg, âge"
    );
    expect(hasMetaCoursePhrasing("Comme le précise le cours, la fièvre est inconstante.")).toBe(true);
    expect(hasMetaCoursePhrasing("Le cours précise que les anti-Sm sont spécifiques.")).toBe(true);
    const cleanedMeta = sanitizeMetaCoursePhrasing("Le cours précise que les anti-Sm sont spécifiques.");
    expect(hasMetaCoursePhrasing(cleanedMeta)).toBe(false);
    expect(cleanedMeta).toContain("anti-Sm");
    const cleanedQ09 = sanitizeMetaCoursePhrasing(
      "Deuxième proposition vraie : le cours précise explicitement que la fièvre est inconstante."
    );
    expect(cleanedQ09).not.toContain("explicitement que");
    expect(cleanedQ09).toContain("la fièvre est inconstante");

    // Un bloc propre valide les 9 portes qualité G1–G9
    const cleanBlock = makeReviewedGroupageBlock([
      [true, true, true, false],
      [false, true, false, true],
      [false, false, false, true],
    ]);
    cleanBlock.kind = "CAS_CLINIQUE";
    cleanBlock.vignette = "Une femme de 27 ans consulte pour polyarthralgies fébriles et érythème malaire.";
    cleanBlock.items[1].lead = "À l'examen clinique, il existe des œdèmes des membres inférieurs.";
    cleanBlock.items[2].lead = "Le bilan immunologique retrouve des anticorps anti-ADN natif.";
    cleanBlock.items.forEach((it) => {
      it.statements = [
        "Érythème malaire en vespertilio",
        "Anticorps anti-ADN natif",
        "Consommation du complément C3 et C4",
        "Atteinte rénale glomérulaire fréquente",
      ];
    });

    const gateReport = auditExamBlockGates(cleanBlock);
    expect(gateReport.gates).toHaveLength(9);
    expect(gateReport.passed).toBe(true);
    expect(gateReport.score).toBe(9);
  });
});

describe("Journal d'Audit live — sujet singulier « Maladies Systémique », Eval 2021/2019, Hémato 2018/2019 (120) & Exam 2023 QROC", () => {
  const singularSubject = "Maladies Systémique";
  const msLessons = [
    buildLesson("les", "Lupus érythémateux systémique", MS_COURSE, MS_COURSE.length, singularSubject),
    buildLesson("sclero", "Sclérodermie systémique", MS_COURSE, MS_COURSE.length, singularSubject),
    buildLesson("behcet", "Maladie de Behçet", MS_COURSE, MS_COURSE.length, singularSubject),
    buildLesson("dm", "Dermatomyosite", MS_COURSE, MS_COURSE.length, singularSubject),
  ];

  test("Eval 2021 Hemato & MS.pdf sans bannière synthétique EC2 n'est JAMAIS rejeté avec sujet singulier « Maladies Systémique »", () => {
    const hematoPart = Array.from({ length: 12 }, (_, idx) => [
      `QCM ${idx + 1}`,
      `Concernant la drépanocytose homozygote SS, l'hémogramme, le VGM et les réticulocytes (item ${idx + 1}) :`,
      "A. Anémie hémolytique régénérative",
      "B. Crises vaso-occlusives",
      "C. Hémoglobine S majoritaire",
      "D. Splénomégalie constante chez l'adulte",
      "E. Myélogramme indispensable au diagnostic",
    ].join("\n")).join("\n");

    const msPart = [
      "QCM 1",
      "ELECTION",
      "Quel auto-anticorps est le plus spécifique du lupus érythémateux systémique ?",
      "A. Anticorps anti-Sm",
      "B. Anticorps anti-centromères",
      "C. Anticorps anti-Scl70",
      "D. Anticorps anti-Jo1",
      "E. Anticorps anti-SSA",
      "QCM 2",
      "CENSURE",
      "Concernant la maladie de Behçet, identifiez la proposition inexacte :",
      "A. Aphtose buccale récidivante",
      "B. Aphtose génitale",
      "C. Uvéite",
      "D. Test pathergique positif",
      "E. Anticorps anti-ADN natif",
      "QCM 3",
      "ELECTION",
      "Quel anticorps est associé à la sclérodermie systémique limitée ?",
      "A. Anticorps anti-centromères",
      "B. Anticorps anti-ADN natif",
      "C. Anticorps anti-Sm",
      "D. Anticorps anti-Jo1",
      "E. Anticorps anti-Mi2",
    ].join("\n");

    const liveEval2021 = [
      "UNIVERSITE CHEIKH ANTA DIOP DE DAKAR",
      "ÉPREUVE D'HÉMATOLOGIE CLINIQUE",
      hematoPart,
      msPart,
    ].join("\n");

    const parsed = parseUniversalExamAnnale(
      liveEval2021,
      msLessons,
      singularSubject,
      undefined,
      "Eval 2021 Hemato & MS.pdf"
    );

    expect(parsed.isOtherSubjectOnly).toBe(false);
    expect(parsed.questionCount).toBe(3);
    expect(
      parsed.observedQuestions.some((q) => /dr[ée]panocytose|r[ée]ticulocytes/i.test(q.stem))
    ).toBe(false);
  });

  test("Eval 2019 hémato & MS.pdf sans marqueur === préserve les dossiers MS et écarte l'hématologie", () => {
    const liveEval2019 = [
      "Module : Hématologie Clinique",
      "QCM 1",
      "Concernant la leucémie myéloïde chronique (LMC) et le chromosome Philadelphie t(9;22) :",
      "A. Hyperleucocytose à myélémie équilibrée",
      "B. Splénomégalie fréquente",
      "C. Translocation BCR-ABL",
      "D. Lymphocytose B monoclonale",
      "E. Traitement par imatinib",
      "QCM 2",
      "Concernant l'hémophilie A sévère par déficit en facteur VIII :",
      "A. Allongement isolé du TCA",
      "B. Hémarthroses récidivantes",
      "C. Transmission récessive liée à l'X",
      "D. TP effondré",
      "E. Thrombopénie sévère",
      "I - CAS CLINIQUE 1",
      "Une patiente de 28 ans consulte pour un érythème malaire en vespertilio, une photosensibilité et des polyarthralgies fébriles.",
      "QCM 1",
      "ELECTION",
      "Quel diagnostic principal évoquez-vous chez cette patiente ?",
      "A. Lupus érythémateux systémique",
      "B. Sclérodermie systémique",
      "C. Maladie de Behçet",
      "D. Dermatomyosite",
      "E. Syndrome de Gougerot-Sjögren",
      "QCM 2",
      "CENSURE",
      "Pour confirmer votre diagnostic chez cette patiente, quel élément est faux ?",
      "A. Anticorps anti-ADN natif",
      "B. Anticorps anti-Sm",
      "C. Consommation du complément C3 et C4",
      "D. Anticorps antinucléaires positifs",
      "E. Test pathergique cutané positif",
    ].join("\n");

    const parsed = parseUniversalExamAnnale(
      liveEval2019,
      msLessons,
      singularSubject,
      undefined,
      "Eval 2019 hémato & MS.pdf"
    );

    expect(parsed.isOtherSubjectOnly).toBe(false);
    expect(parsed.questionCount).toBe(2);
    expect(parsed.caseCount).toBeGreaterThanOrEqual(1);
    expect(
      parsed.observedQuestions.some((q) => /leuc[ée]mie|h[ée]mophilie/i.test(q.stem))
    ).toBe(false);
  });

  test("exam 2018 hémato.pdf (pur hémato avec mots médicaux partagés) est TOUJOURS rejeté avec 0 QCM fuité", () => {
    const pureHemato2018 = [
      "UNIVERSITE CHEIKH ANTA DIOP — Module : Hématologie",
      "QCM 1",
      "Concernant l'anémie ferriprive, l'hémogramme, la ferritine et le VGM :",
      "A. Microcytose hypochrome",
      "B. Ferritinémie effondrée",
      "C. Réticulocytes bas (arégénérative)",
      "D. Corticothérapie indiquée en première intention",
      "E. Biopsie médullaire indispensable",
      "QCM 2",
      "Concernant le lymphome de Hodgkin, les adénopathies et le myélogramme :",
      "A. Cellule de Reed-Sternberg à la biopsie ganglionnaire",
      "B. Prurit et fièvre prolongée",
      "C. Adénopathies médiastinales",
      "D. Anticorps anti-érythrocytaires constants",
      "E. Immunoglobuline monoclonale constante",
      "QCM 3",
      "Concernant la drépanocytose homozygote SS et la leucémie aiguë myéloblastique :",
      "A. Crises vaso-occlusives",
      "B. Corps d'Auer au myélogramme",
      "C. Hiatus leucémique",
      "D. Anémie hémolytique",
      "E. Thrombopénie profonde",
    ].join("\n");

    const parsed = parseUniversalExamAnnale(
      pureHemato2018,
      msLessons,
      singularSubject,
      undefined,
      "exam 2018 hémato.pdf"
    );

    expect(parsed.isOtherSubjectOnly).toBe(true);
    expect(parsed.questionCount).toBe(0);
    expect(parsed.observedQuestions).toHaveLength(0);
  });

  test("Exam 2019 Hémato corrigé- Td 1.pdf (« 120\\n- > mg ») rejette proprement sans 120 ni ligne d'audit dupliquée", () => {
    const sparseHematoWith120 = [
      "UNIVERSITE CHEIKH ANTA DIOP — TD 1 HÉMATOLOGIE CORRIGÉ",
      "Hémogramme : hémoglobine basse, anémie microcytaire, ferritine",
      "120",
      "- > mg",
      "Réticulocytes et myélogramme",
    ].join("\n");

    const parsed = parseUniversalExamAnnale(
      sparseHematoWith120,
      msLessons,
      singularSubject,
      undefined,
      "Exam 2019 Hémato corrigé- Td 1.pdf"
    );
    expect(parsed.isOtherSubjectOnly).toBe(true);
    expect(parsed.skippedNumbers).toEqual([]);

    const analysis = computeCorpusAnalysis(singularSubject, msLessons, [
      {
        id: "a-hem-2019",
        title: "Exam 2019 Hémato corrigé- Td 1.pdf",
        rawText: sparseHematoWith120,
        year: "2019",
        wordCount: 30,
        sizeLabel: "2 Ko",
      },
    ]);
    const matchingWarnings = analysis.warnings.filter((w) =>
      w.includes("Exam 2019 Hémato corrigé- Td 1.pdf")
    );
    expect(matchingWarnings).toHaveLength(1);
    expect(matchingWarnings[0]).toContain("autre matière");
    expect(matchingWarnings.join(" ")).not.toContain("120");
    expect(matchingWarnings.join(" ")).not.toContain("Aucune question détectée");

    // Même sur un fichier neutre valide, « 120\n- > mg » ne doit JAMAIS entrer dans skippedNumbers
    const neutralWith120 = [
      "EC MALADIES DE SYSTEME",
      "QCM 1",
      "ELECTION",
      "Quel auto-anticorps est spécifique du lupus ?",
      "A. Anti-Sm",
      "B. Anti-centromères",
      "C. Anti-Scl70",
      "D. Anti-Jo1",
      "E. Anti-SSA",
      "120",
      "- > mg",
    ].join("\n");
    const parsedNeutral = parseUniversalExamAnnale(
      neutralWith120,
      msLessons,
      singularSubject,
      undefined,
      "Annale_MS_neutre.pdf"
    );
    expect(parsedNeutral.skippedNumbers).not.toContain(120);
  });

  test("Exam 2023 Hemato & MS.pdf : écarte l'hématologie et détecte les 5 QROC rédactionnelles MS en QNS sans skippedNumbers", () => {
    const liveExam2023 = [
      "ÉPREUVE D'HÉMATOLOGIE",
      "QCM 1",
      "Concernant la drépanocytose homozygote SS et l'hémogramme :",
      "A. Crises vaso-occlusives",
      "B. Anémie hémolytique",
      "C. VGM normal",
      "D. Réticulocytes élevés",
      "E. Myélogramme systématique",
      "QCM 3",
      "Concernant la leucémie myéloïde chronique et le myélogramme :",
      "A. Translocation t(9;22)",
      "B. Myélémie",
      "C. Splénomégalie",
      "D. BCR-ABL",
      "E. Lymphocytose B",
      "EC2 MALADIES DE SYSTEME",
      "1. Définir le lupus érythémateux systémique.",
      "2. Citer quatre critères cliniques du lupus érythémateux systémique.",
      "3. Décrire le phénomène de Raynaud dans la sclérodermie systémique.",
      "4. Énumérer les manifestations oculaires de la maladie de Behçet.",
      "5. Expliquer les règles de surveillance d'une corticothérapie prolongée.",
    ].join("\n");

    const parsed = parseUniversalExamAnnale(
      liveExam2023,
      msLessons,
      singularSubject,
      undefined,
      "Exam 2023 Hemato & MS.pdf"
    );

    expect(parsed.isOtherSubjectOnly).toBe(false);
    expect(parsed.formatCounts.QNS).toBe(5);
    expect(parsed.skippedNumbers).toEqual([]);
  });
});

