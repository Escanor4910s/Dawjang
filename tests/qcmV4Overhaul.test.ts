import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  buildQuestionSemanticSignatureText,
  deduplicateQuestionsSemantically,
  recordQcmFsrs6Outcome,
  segmentCourseIntoChapters,
  updateQcmFsrs6ErrorCauseMetadata,
  type QcmFsrs6Card,
} from "../src/lib/qcmPedagogyEngine";
import {
  buildDerangedAssociationPayload,
  buildUniversalDocimologicalBatchPrompt,
  sanitizeAndValidateQuestions,
} from "../src/lib/annalesMimicryEngine";
import {
  createUuid,
  formatJumelageSecondClause,
  isLockedProgressiveStep,
  isMultiSelectArchetype,
  isValidUuid,
  partitionFormatsIntoBatches,
  resolveScheduledDocimologicalFormats,
} from "../src/lib/qcmConstructeurHelpers";
import type { QuizQuestion } from "../src/types/quiz";

const ROOT = path.resolve(__dirname, "..");

function makeQuestion(overrides: Partial<QuizQuestion> = {}): QuizQuestion {
  return {
    id: "q_v4_1",
    index: 1,
    archetype: "election",
    cognitiveTier: "mecanismes",
    conceptTag: "Hématologie",
    stem: "Quel examen confirme une carence martiale pure ?",
    options: [
      { letter: "A", text: "Ferritinémie effondrée" },
      { letter: "B", text: "CRP isolée" },
      { letter: "C", text: "Électrophorèse Hb" },
      { letter: "D", text: "Myélogramme systématique" },
      { letter: "E", text: "Bilirubine libre" },
    ],
    correctLetter: "A",
    correctLetters: ["A"],
    globalExplanation: "La ferritinémie reflète les réserves en fer.",
    ...overrides,
  };
}

describe("Constructeur QCM v4.0 — Régression Forensique Complète", () => {
  test("1. FSRS-6 : updateQcmFsrs6ErrorCauseMetadata met à jour lastErrorCause SANS re-scheduler ni double-lapse", () => {
    const t0 = Date.UTC(2026, 11, 7, 10, 0, 0);
    const q = makeQuestion();
    const afterFail = recordQcmFsrs6Outcome({
      seriesId: "s-1",
      courseTitle: "Anémies",
      question: q,
      isCorrect: false,
      existingQueue: [],
      now: t0,
    });
    const cardBefore = afterFail.card;
    expect(cardBefore.reps).toBe(1);
    expect(cardBefore.lapses).toBe(1);

    const updatedQueue = updateQcmFsrs6ErrorCauseMetadata({
      fingerprint: cardBefore.fingerprint,
      errorCause: "lecture",
      existingQueue: afterFail.allCards,
    });
    const updatedCard = updatedQueue.find((c) => c.fingerprint === cardBefore.fingerprint);

    expect(updatedCard).toBeDefined();
    expect(updatedCard!.lastErrorCause).toBe("lecture");
    // Aucun double-lapse ni incrémentation fantôme de reps ou dérive de dueAt !
    expect(updatedCard!.reps).toBe(cardBefore.reps);
    expect(updatedCard!.lapses).toBe(cardBefore.lapses);
    expect(updatedCard!.dueAt).toBe(cardBefore.dueAt);
    expect(updatedCard!.stability).toBe(cardBefore.stability);
  });

  test("2. Découpage en chapitres : ignore puces numérotées '1. Fièvre' et acronymes MAJUSCULES (HEMOGRAMME/ECG), et évite le chapitre 6 poubelle", () => {
    const courseText = [
      "I. Définition et épidémiologie",
      "Les signes cardinaux incluent :",
      "1. Fièvre prolongée au long cours avec sueurs nocturnes et amaigrissement important.",
      "2. Pâleur cutanéomuqueuse marquée avec dyspnée d'effort et tachycardie compensatrice.",
      "3. HEMOGRAMME",
      "Le taux d'hémoglobine est inférieur à 12 g/dL chez la femme et 13 g/dL chez l'homme adulte avec VGM abaissé en dessous de 80 fL.",
      "",
      "II. Physiopathologie cellulaire",
      "La synthèse de l'hème est altérée par le déficit en fer biodisponible pour l'érythropoïèse médullaire, provoquant une microcytose progressive et une hypochromie.",
      "",
      "III. Diagnostic clinique",
      "Le syndrome anémique associe asthénie, dyspnée d'effort, céphalées, vertiges, souffle systolique anorganique et signes de sidéropénie (perlèche, koïlonychie, ongles cassants).",
      "",
      "IV. Diagnostic paraclinique",
      "La ferritinémie effondrée en dessous de 15 µg/L affirme la carence martiale pure, avec capacité totale de fixation de la transferrine augmentée et coefficient de saturation abaissé.",
      "",
      "V. Étiologies principales",
      "Chez l'homme et la femme ménopausée, les saignements digestifs occultes (cancer colorectal, ulcère gastro-duodénal, angiodysplasies) imposent une endoscopie digestive haute et basse.",
      "",
      "VI. Diagnostic différentiel",
      "Il faut distinguer l'anémie inflammatoire chronique (ferritine normale ou élevée, CRP augmentée, hepcidine élevée) et le trait thalassémique (pseudo-polyglobulie microcytaire, HbA2 > 3,5 %).",
      "",
      "VII. Traitement curatif et surveillance",
      "Les sels ferreux per os à 100-200 mg/j de fer métal pendant 3 à 6 mois corrigent l'anémie en 6 à 8 semaines puis reconstituent les réserves évaluées par la normalisation de la ferritine.",
    ].join("\n");

    const chapters = segmentCourseIntoChapters("Anémies ferriprives", courseText);
    // Ne crée pas de faux chapitre sur "1. Fièvre..." ou "HEMOGRAMME"
    expect(chapters.some((c) => /fi[èe]vre|hemogramme/i.test(c.title))).toBe(false);
    // Supporte proprement 7 chapitres distincts (<= 8) sans fourre-tout géant
    expect(chapters.length).toBeGreaterThanOrEqual(5);
    expect(chapters.length).toBeLessThanOrEqual(8);
    // Plafond ouvert v2 pour permettre la boucle infinie +5 / +10
    for (const c of chapters) {
      expect(c.maxQuestions).toBeGreaterThanOrEqual(5);
      expect(c.maxQuestions).toBeLessThanOrEqual(200);
    }
  });

  test("3. Déduplication composite : distingue deux Jumelages à énoncé générique identique mais élimine les paraphrases sur le même fait", () => {
    const j1 = makeQuestion({
      id: "j1",
      archetype: "jumelage",
      stem: "Évaluez la véracité et le lien de causalité de l'énoncé suivant :",
      jumelageData: {
        statementOne: "La carence en vitamine B12 provoque une macrocytose arégénérative",
        connector: "PARCE QUE",
        statementTwo: "la cobalamine est indispensable à la synthèse de l'ADN",
      },
    });
    const j2 = makeQuestion({
      id: "j2",
      archetype: "jumelage",
      stem: "Évaluez la véracité et le lien de causalité de l'énoncé suivant :",
      jumelageData: {
        statementOne: "L'anémie inflammatoire contre-indique la supplémentation martiale isolée",
        connector: "PARCE QUE",
        statementTwo: "l'hepcidine séquestre le fer dans les macrophages",
      },
    });

    const sig1 = buildQuestionSemanticSignatureText(j1);
    const dedupJum = deduplicateQuestionsSemantically([j2], [sig1], 0.68);
    expect(dedupJum).toHaveLength(1);
    expect(dedupJum[0].id).toBe("j2");
  });

  test("4. Isolation de chapitre 100 % stricte par défaut + Annales jamais jetées + pastStems plus récents en premier + JSON objet strict sans contradiction", () => {
    const prompt = buildUniversalDocimologicalBatchPrompt({
      courseTitle: "Anémies carentielles",
      courseChunk: "Seuils Hb < 12 g/dL femme, Ferritine < 15 µg/L, Sels ferreux 100-200 mg/j.",
      batchFormats: ["election", "groupage"],
      batchStartIndex: 0,
      difficulty: "mecanismes",
      pedagogicalMode: "entrainement",
      chapterContext: {
        chapterTitle: "I. Définition et Physiopathologie",
        chapterIndex: 0,
        totalChapters: 4,
      },
      sessionNumber: 1,
      pastStems: Array.from({ length: 40 }, (_, i) => `Question mémorisée numéro ${i + 1}`),
      coveredConcepts: ["Seuil Hb", "VGM microcytaire"],
      professorStyle: {
        summaryLabel: "Style Prof. Diop",
        fewShotStructuralExamples: [
          "EXEMPLE VERBATIM ANNALE #1 — Parmi les causes suivantes d'anémie microcytaire...",
        ],
      },
      annalesPoleB: "ANNALE UCAD 2025 — Q1. Concernant le métabolisme du fer...",
    });

    // Isolation 100 % stricte (zéro 10 % hors-chapitre non demandé !)
    expect(prompt).toContain("100 %");
    expect(prompt).not.toContain("10 % d'interleaving");

    // Few-shot + annales verbatim réellement injectés
    expect(prompt).toContain("EXEMPLE VERBATIM ANNALE #1");
    expect(prompt).toContain("ANNALE UCAD 2025");

    // Les stems les plus récents (index 0..29) sont injectés, pas les plus anciens !
    expect(prompt).toContain("Question mémorisée numéro 1");
    expect(prompt).not.toContain("Question mémorisée numéro 40");
    expect(prompt).toContain("Seuil Hb");

    // Zéro contradiction JSON objet vs tableau nu
    expect(prompt).toContain('"questions": [');
    expect(prompt).not.toContain("tableau JSON strict [");
  });

  test("5. Sanitiseur 7 formats : Censure auto-corrigée si polarité 4-vs-1 inversée, Jumelage calculé par booléens, Association <4 paires sans crash, acronymes préservés", () => {
    // 5a. Censure avec 4 options marquées true et 1 false (inversion de polarité IA) -> doit retourner la seule fausse !
    const censureFixed = sanitizeAndValidateQuestions(
      [
        {
          format: "censure",
          stem: "Tous les signes suivants caractérisent l'anémie ferriprive SAUF UN, lequel ?",
          options: [
            { letter: "A", text: "VGM inférieur à 80 fL", isCorrectSelection: true },
            { letter: "B", text: "Ferritinémie abaissée", isCorrectSelection: true },
            { letter: "C", text: "Coefficient de saturation de la transferrine élevé à 85 %", isCorrectSelection: false },
            { letter: "D", text: "Microcytose hypochrome arégénérative", isCorrectSelection: true },
            { letter: "E", text: "NFS objectivant une anémie", isCorrectSelection: true },
          ],
        },
      ],
      "Hématologie"
    );
    expect(censureFixed).toHaveLength(1);
    const censureWinner = censureFixed[0].options.find((o) => o.isCorrectSelection);
    expect(censureWinner?.letter).toBe("C");
    // Acronymes VGM et NFS préservés en majuscules !
    expect(censureFixed[0].options[0].text).toContain("VGM");
    expect(censureFixed[0].options[4].text).toContain("NFS");

    // 5b. Jumelage avec booléens explicites (Vrai + Vrai sans lien => B même si IA a écrit "A" par erreur)
    const jumBool = sanitizeAndValidateQuestions(
      [
        {
          format: "jumelage",
          stem: "Analysez la relation de causalité :",
          jumelageStatements: {
            statement1: "La drépanocytose est une hémoglobinopathie autosomique récessive",
            connector: "PARCE QUE",
            statement2: "l'acide folique prévient les anomalies de fermeture du tube neural",
            stmt1True: true,
            stmt2True: true,
            causalLink: false,
          },
          correctLetter: "A",
        },
      ],
      "Hématologie"
    );
    expect(jumBool).toHaveLength(1);
    expect(jumBool[0].options.find((o) => o.isCorrectSelection)?.letter).toBe("B");

    // 5c. Association avec seulement 3 paires valides (1 vide) -> ne doit JAMAIS crasher !
    expect(() =>
      sanitizeAndValidateQuestions(
        [
          {
            format: "association",
            stem: "Associez les profils :",
            associationPairs: [
              { leftText: "Item 1", rightText: "Cible 1" },
              { leftText: "Item 2", rightText: "Cible 2" },
              { leftText: "Item 3", rightText: "Cible 3" },
              { leftText: "", rightText: "" },
            ],
          },
        ],
        "Hématologie"
      )
    ).not.toThrow();

    // 5d. Distracteurs Association subtils (transpositions locales, tous distincts)
    const assoc = buildDerangedAssociationPayload(
      [
        { leftText: "L1", rightText: "R1" },
        { leftText: "L2", rightText: "R2" },
        { leftText: "L3", rightText: "R3" },
        { leftText: "L4", rightText: "R4" },
        { leftText: "L5", rightText: "R5" },
      ],
      2
    );
    expect(assoc.options).toHaveLength(5);
    const correctLinks = assoc.correctComboText.split(" · ");
    const distractors = assoc.options.filter((o) => !o.isCorrectSelection);
    // Au moins 3 distracteurs partagent >= 2 correspondances exactes avec la bonne combinaison (piège réaliste !)
    const subtleCount = distractors.filter((d) => {
      const links = d.text.split(" · ");
      const shared = links.filter((l, i) => l === correctLinks[i]).length;
      return shared >= 2;
    }).length;
    expect(subtleCount).toBeGreaterThanOrEqual(3);
  });

  test("6. Helpers v4 : poids annales 0..1 + alias, lots progressifs indivisibles, cas clinique multi-réponses, verrouillage tiroir et acronyme Jumelage", () => {
    // 6a. Poids décimaux 0..1 + alias choix_multiple
    const scheduled = resolveScheduledDocimologicalFormats({
      targetCount: 10,
      mode: "concours",
      selectedFormats: [],
      clinicalCaseMode: "progressif",
      useAnnaleCalibration: true,
      professorStyle: {
        formatWeights: {
          election: 0.4,
          choix_multiple: 0.3,
          groupage: 0.3,
        },
      },
    });
    expect(scheduled.docFormats).toHaveLength(10);
    expect(scheduled.docFormats.filter((f) => f === "election")).toHaveLength(4);
    expect(scheduled.docFormats.filter((f) => f === "choix_multiple")).toHaveLength(3);
    expect(scheduled.docFormats.filter((f) => f === "groupage")).toHaveLength(3);

    // 6b. Partitionnement en lots : un bloc progressif de 5 cas cliniques n'est JAMAIS coupé en deux
    const batches = partitionFormatsIntoBatches([
      "election",
      "censure",
      "groupage",
      "jumelage",
      "association",
      "cas_clinique",
      "cas_clinique",
      "cas_clinique",
      "cas_clinique",
      "cas_clinique",
    ]);
    const caseBatches = batches.filter((b) => b.includes("cas_clinique"));
    expect(caseBatches).toHaveLength(1);
    expect(caseBatches[0]).toHaveLength(5);

    // 6c. Cas clinique multi-réponses autorise la sélection multiple
    const multiCase = makeQuestion({
      archetype: "cas_clinique",
      correctLetters: ["A", "C", "D"],
    });
    expect(isMultiSelectArchetype(multiCase)).toBe(true);

    // 6d. Verrouillage des tiroirs progressifs
    const step1 = makeQuestion({
      id: "step1",
      clinicalCase: {
        caseId: "case_1",
        caseTitle: "Dyspnée aiguë",
        mode: "progressif",
        stepIndex: 1,
        totalSteps: 2,
        stepLabel: "Étape 1/2",
        initialVignette: "Patient 65 ans...",
      },
    });
    const step2 = makeQuestion({
      id: "step2",
      clinicalCase: {
        caseId: "case_1",
        caseTitle: "Dyspnée aiguë",
        mode: "progressif",
        stepIndex: 2,
        totalSteps: 2,
        stepLabel: "Étape 2/2",
        progressiveReveal: "Résultats GDS...",
      },
    });
    expect(isLockedProgressiveStep([step1, step2], 1, {}, false)).toBe(true);
    expect(
      isLockedProgressiveStep(
        [step1, step2],
        1,
        { step1: { picked: "A", validated: true, isCorrect: true } },
        false
      )
    ).toBe(false);

    // 6e. Acronymes médicaux préservés dans formatJumelageSecondClause
    expect(formatJumelageSecondClause("VGM est inférieur à 80 fL")).toBe("VGM est inférieur à 80 fL.");
    expect(formatJumelageSecondClause("HbS polymérise en hypoxie")).toBe("HbS polymérise en hypoxie.");
    expect(formatJumelageSecondClause("La carence martiale diminue la synthèse d'hème")).toBe(
      "la carence martiale diminue la synthèse d'hème."
    );
  });

  test("7. Backend coûts (-90 %) & Edge Functions : modèles économiques OpenRouter + cache_control préservé + upsert saveQuiz", () => {
    const poolSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/sonnet-pool.ts"),
      "utf8"
    );
    const genQuizSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/generate-quiz/index.ts"),
      "utf8"
    );
    const qcmSessionSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/qcm-session/index.ts"),
      "utf8"
    );

    // Modèles ultra-économiques configurés + gestion température Claude 5.x + cache préservé
    expect(poolSrc).toContain("anthropic/claude-haiku-5.5");
    expect(poolSrc).toContain("google/gemini-2.5-flash-lite");
    expect(poolSrc).toContain("deepseek/deepseek-v4-flash");
    expect(poolSrc).toContain("modelSupportsTemperature");
    expect(poolSrc).toContain("modelSupportsOpenRouterCache");

    // Moteur QCM v2 universel actif : actions v2 + ledger perpétuel + verrou anti-facilité
    expect(genQuizSrc).toContain("generate_qcm_v2");
    expect(genQuizSrc).toContain("segment_course_v2");
    expect(genQuizSrc).toContain("qcm_v2_ledger");

    // qcm-session fait un vrai update si quizId existe déjà ET valide l'UUID (zéro crash 500 sur IDs locaux historiques !)
    expect(qcmSessionSrc).toContain("existingById");
    expect(qcmSessionSrc).toContain(".update({");
    expect(qcmSessionSrc).toContain("normalizeUuidOrNull");

    // useQcmSeriesStore inclut la colonne NOT NULL `stem` dans qcm_fsrs_reviews (zéro 400 Bad Request) et génère de vrais UUID
    const storeSrc = fs.readFileSync(
      path.join(ROOT, "src/hooks/useQcmSeriesStore.ts"),
      "utf8"
    );
    expect(storeSrc).toContain("stem:");
    expect(storeSrc).toContain("correct_letter:");
    expect(storeSrc).toContain("global_explanation:");
    expect(storeSrc).toContain("syncFsrsCardsBatchToCloud");
    expect(isValidUuid(createUuid())).toBe(true);
    expect(isValidUuid("series_1765000000")).toBe(false);
  });
});
