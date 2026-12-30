import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  buildAnkiCsvFromSeries,
  computeQrmDiscordanceScore,
  getDueFsrs6QcmCards,
  recordQcmFsrs6Outcome,
  segmentCourseIntoChapters,
  type QcmFsrs6Card,
} from "../src/lib/qcmPedagogyEngine";
import {
  buildDerangedAssociationPayload,
  computeGroupageOfficialLetter,
  detectSubjectFamily,
  sanitizeAndValidateQuestions,
} from "../src/lib/annalesMimicryEngine";
import { getDriveExamQuestionsForTopic } from "../src/lib/driveExamKnowledgeBase";
import { safeParseJsonObject } from "../supabase/functions/_shared/sonnet-pool";
import type { QuizQuestion, QuizSeriesSession } from "../src/types/quiz";

const ROOT = path.resolve(__dirname, "..");

function makeMockQuestion(idx: number, stem: string): QuizQuestion {
  return {
    id: `q-mock-${idx}`,
    index: idx,
    archetype: "election",
    cognitiveTier: "discernement",
    conceptTag: "Cardiologie",
    stem,
    options: [
      { letter: "A", text: "Proposition A" },
      { letter: "B", text: "Proposition B" },
      { letter: "C", text: "Proposition C" },
      { letter: "D", text: "Proposition D" },
      { letter: "E", text: "Proposition E" },
    ],
    correctLetter: "B",
    globalExplanation: "Explication détaillée du mécanisme physiopathologique.",
  };
}

describe("Architecture DawJang QCM v3.0 — Audit Forensique & Spécifications Faculté", () => {
  test("1. FSRS-6 exact : 4 ratées -> session de révision -> 3 réussies + 1 ratée => compteur = 1 immédiatement, puis 0", () => {
    const t0 = Date.UTC(2026, 11, 6, 10, 0, 0);
    let queue: QcmFsrs6Card[] = [];

    const initialQuestions = [
      makeMockQuestion(1, "Quel est le mécanisme de l'œdème aigu du poumon cardiogénique ?"),
      makeMockQuestion(2, "Quelle est la contre-indication formelle des bêtabloquants dans le choc cardiogénique ?"),
      makeMockQuestion(3, "Quel seuil de BNP oriente vers une dyspnée d'origine cardiaque aux urgences ?"),
      makeMockQuestion(4, "Quelle complication mécanique redouter à J4 d'un infarctus transmural antérieur ?"),
    ];

    // L'étudiant échoue sur les 4 QCM lors de sa série initiale sur « Insuffisance cardiaque »
    for (const q of initialQuestions) {
      const res = recordQcmFsrs6Outcome({
        seriesId: "series-ic-1",
        courseTitle: "Insuffisance cardiaque",
        question: q,
        isCorrect: false,
        existingQueue: queue,
        now: t0,
      });
      queue = res.allCards;
    }

    const dueInitial = getDueFsrs6QcmCards(queue, t0);
    expect(dueInitial).toHaveLength(4);

    // L'étudiant lance « Réviser maintenant » : le titre de la série devient « Révision espacée FSRS-6 »,
    // mais chaque question transporte son `originFingerprint` immuable.
    const reviewQuestions = dueInitial.map((card, i) => ({
      ...card.questionSnapshot,
      index: i + 1,
      originFingerprint: card.fingerprint,
    }));

    const tReview = t0 + 5 * 60_000; // 5 minutes plus tard (même journée !)

    // Il réussit les 3 premières et échoue la 4e
    for (let i = 0; i < 4; i++) {
      const passed = i < 3;
      const res = recordQcmFsrs6Outcome({
        seriesId: "fsrs-review-1",
        courseTitle: "Révision espacée FSRS-6",
        question: reviewQuestions[i],
        isCorrect: passed,
        originFingerprint: reviewQuestions[i].originFingerprint,
        existingQueue: queue,
        now: tReview,
      });
      queue = res.allCards;
    }

    // Les 3 réussies sortent immédiatement de la file du jour (dueAt >= tReview + 24h), seule la 4e reste due !
    expect(queue).toHaveLength(4); // Aucune duplication de carte malgré le changement de titre de série
    const dueAfterFirstReview = getDueFsrs6QcmCards(queue, tReview);
    expect(dueAfterFirstReview).toHaveLength(1);
    expect(dueAfterFirstReview[0].stem).toContain("complication mécanique");

    // Il relance et réussit la dernière question restante
    const resFinal = recordQcmFsrs6Outcome({
      seriesId: "fsrs-review-2",
      courseTitle: "Révision espacée FSRS-6",
      question: dueAfterFirstReview[0].questionSnapshot,
      isCorrect: true,
      originFingerprint: dueAfterFirstReview[0].fingerprint,
      existingQueue: queue,
      now: tReview + 120_000,
    });
    queue = resFinal.allCards;

    expect(getDueFsrs6QcmCards(queue, tReview + 120_000)).toHaveLength(0);
  });

  test("2. Association 5×5 : colonnes gauche (1–5) et droite (A–E) dérangées, zéro identité 1-A..5-E et correspondance exacte", () => {
    const rawPairs = [
      { leftText: "Anémie ferriprive", rightText: "Ferritinémie effondrée < 15 µg/L" },
      { leftText: "Maladie de Biermer", rightText: "Anticorps anti-facteur intrinsèque" },
      { leftText: "Sphérocytose héréditaire", rightText: "Test EMA diminué en cytométrie" },
      { leftText: "Hémolyse auto-immune", rightText: "Test de Coombs direct positif" },
      { leftText: "Bêta-thalassémie hétérozygote", rightText: "HbA2 > 3,5 % à l'électrophorèse" },
    ];

    for (let seed = 0; seed < 7; seed++) {
      const built = buildDerangedAssociationPayload(rawPairs, seed);
      expect(built.matchingColumns.leftItems).toHaveLength(5);
      expect(built.matchingColumns.rightItems).toHaveLength(5);
      expect(built.options).toHaveLength(5);

      // Zéro combinaison triviale 1-A · 2-B · 3-C · 4-D · 5-E
      expect(built.correctComboText).not.toBe("1-A · 2-B · 3-C · 4-D · 5-E");

      // Les 5 combinaisons proposées A..E sont toutes distinctes
      const uniqueOptionTexts = new Set(built.options.map((o) => o.text));
      expect(uniqueOptionTexts.size).toBe(5);

      // Vérification mathématique : la combinaison gagnante relie bien chaque item gauche i à sa vraie cible médicale
      const winner = built.options.find((o) => o.isCorrectSelection);
      expect(winner).toBeDefined();
      expect(winner!.text).toBe(built.correctComboText);

      const links = winner!.text.split(" · ");
      expect(links).toHaveLength(5);
      links.forEach((pairCode, idx) => {
        const [numStr, letCode] = pairCode.split("-");
        expect(Number(numStr)).toBe(idx + 1);
        const rightDisplayed = built.matchingColumns.rightItems.find((r) => r.id === letCode);
        expect(rightDisplayed?.text).toBe(rawPairs[idx].rightText);
      });
    }

    // Validation de bout en bout via sanitizeAndValidateQuestions
    const validated = sanitizeAndValidateQuestions(
      [
        {
          format: "association",
          stem: "Associez chaque étiologie d'anémie (1 à 5) à son marqueur diagnostique spécifique (A à E) :",
          associationPairs: rawPairs,
        },
      ],
      "Hématologie"
    );
    expect(validated).toHaveLength(1);
    expect(validated[0].matchingColumns?.leftItems).toHaveLength(5);
    expect(validated[0].matchingColumns?.rightItems).toHaveLength(5);
  });

  test("3. Groupage UCAD & Jumelage : zéro corruption post-IA (aucun écrasement modulo des booléens isTrue ni de correctLetter)", () => {
    expect(computeGroupageOfficialLetter([1, 2, 3])).toBe("A");
    expect(computeGroupageOfficialLetter([1, 3])).toBe("B");
    expect(computeGroupageOfficialLetter([2, 4])).toBe("C");
    expect(computeGroupageOfficialLetter([4])).toBe("D");
    expect(computeGroupageOfficialLetter([1, 2, 5])).toBe("E");

    // Même en faisant varier sessionNumber, les booléens de l'IA restent intacts et produisent toujours "C" ([2,4])
    for (const sessionNumber of [0, 1, 2, 3, 4]) {
      const groupValidated = sanitizeAndValidateQuestions(
        [
          {
            format: "groupage",
            stem: "Concernant la péricardite aiguë bénigne, quelles sont les propositions exactes ?",
            groupStatements: [
              { num: 1, text: "La douleur est aggravée par l'antéflexion du tronc", isTrue: false },
              { num: 2, text: "Le sus-décalage du segment ST est diffus, concave en haut et sans image en miroir", isTrue: true },
              { num: 3, text: "La troponine est toujours élevée au-delà de 10 fois la normale", isTrue: false },
              { num: 4, text: "L'association aspirine ou AINS + colchicine réduit le risque de récidive", isTrue: true },
              { num: 5, text: "Les corticoïdes à forte dose constituent le traitement de première intention", isTrue: false },
            ],
          },
        ],
        "Cardiologie",
        { sessionNumber }
      );
      expect(groupValidated).toHaveLength(1);
      expect(groupValidated[0].groupStatements?.map((s) => s.isTrue)).toEqual([false, true, false, true, false]);
      const winningOpt = groupValidated[0].options.find((o) => o.isCorrectSelection);
      expect(winningOpt?.letter).toBe("C");
    }

    // Jumelage : conserve strictement la lettre D calculée par l'IA
    const jumValidated = sanitizeAndValidateQuestions(
      [
        {
          format: "jumelage",
          stem: "Analysez le lien de causalité suivant :",
          jumelageStatements: {
            statement1: "Dans l'asthme aigu grave, un silence auscultatoire signe la résolution du bronchospasme",
            connector: "PARCE QUE",
            statement2: "L'épuisement ventilatoire extrême réduit drastiquement les débits aériens turbulents",
          },
          correctLetter: "D",
        },
      ],
      "Pneumologie",
      { sessionNumber: 3 }
    );
    expect(jumValidated).toHaveLength(1);
    expect(jumValidated[0].options.find((o) => o.isCorrectSelection)?.letter).toBe("D");
  });

  test("4. Complément multiple (QRM) : barème EDN par discordances (1 / 0,5 / 0,2 / 0 pt) et zéro éliminatoire R2C", () => {
    expect(computeQrmDiscordanceScore(["A", "C", "E"], ["A", "C", "E"], false)).toEqual({
      isExact: true,
      discordances: 0,
      score: 1,
    });
    expect(computeQrmDiscordanceScore(["A", "C"], ["A", "C", "E"], false)).toEqual({
      isExact: false,
      discordances: 1,
      score: 0.5,
    });
    expect(computeQrmDiscordanceScore(["A"], ["A", "C", "E"], false)).toEqual({
      isExact: false,
      discordances: 2,
      score: 0.2,
    });
    expect(computeQrmDiscordanceScore(["B"], ["A", "C", "E"], false)).toEqual({
      isExact: false,
      discordances: 4,
      score: 0,
    });
    // Si point critique R2C : 0 pt dès la moindre discordance
    expect(computeQrmDiscordanceScore(["A", "C"], ["A", "C", "E"], true)).toEqual({
      isExact: false,
      discordances: 1,
      score: 0,
    });
  });

  test("5. Découpage sémantique du cours en chapitres : exclut Plan & Conclusion et calcule factDensity / maxQuestions", () => {
    const samplePoly = [
      "I. Plan du cours",
      "1. Définition et physiopathologie. 2. Diagnostic clinique. 3. Traitement.",
      "",
      "II. Définition et Physiopathologie",
      "L'embolie pulmonaire résulte de l'obstruction aiguë d'une artère pulmonaire ou de ses branches par un thrombus fibrino-cruorique migrant depuis une thrombose veineuse profonde des membres inférieurs. Elle entraîne une augmentation brutale de la post-charge du ventricule droit, une dilatation cavitaire droite avec compression septale gauche et une hypoxémie par effet shunt (PaO2 < 70 mmHg).",
      "",
      "III. Sémiologie et Diagnostic paraclinique",
      "La dyspnée brutale inexpliquée associée à une douleur basithoracique pleurale et une tachycardie > 100/min impose d'évaluer la probabilité clinique par le score de Wells ou de Genève révisé. Lorsque la probabilité est faible ou intermédiaire, un taux de D-dimères < 500 µg/L (ou âge × 10 µg/L après 50 ans) exclut l'embolie pulmonaire ; sinon l'angioscanner thoracique multibarettes confirme le thrombus.",
      "",
      "IV. Traitement et Prise en charge",
      "Dans l'embolie pulmonaire à haut risque avec état de choc hémodynamique (PAS < 90 mmHg), la thrombolyse systémique par altéplase associée à l'héparinothérapie non fractionnée s'impose en urgence vitale en l'absence de contre-indication hémorragique absolue. Dans les formes stables, un anticoagulant oral direct (apixaban ou rivaroxaban) est instauré d'emblée pour au moins 3 à 6 mois.",
      "",
      "V. Conclusion",
      "En conclusion, l'embolie pulmonaire demeure une urgence fréquente nécessitant une démarche structurée.",
    ].join("\n");

    const chapters = segmentCourseIntoChapters("Embolie pulmonaire", samplePoly);
    expect(chapters.length).toBeGreaterThanOrEqual(2);
    expect(chapters.some((c) => /plan du cours/i.test(c.title))).toBe(false);
    expect(chapters.some((c) => /^conclusion/i.test(c.title))).toBe(false);
    for (const chap of chapters) {
      expect(chap.factDensity).toBeGreaterThanOrEqual(3);
      expect(chap.maxQuestions).toBeGreaterThanOrEqual(5);
      expect(chap.maxQuestions).toBeLessThanOrEqual(200);
    }
  });

  test("6. Cas cliniques universels multi-disciplines & zéro contamination Hématologie hors-sujet", () => {
    expect(detectSubjectFamily("Anatomie du plexus brachial", "Rapports axillaires du nerf radial et artère axillaire")).toBe(
      "morphologie_anatomie"
    );
    expect(detectSubjectFamily("Pharmacologie des anticoagulants", "Clairance rénale, surdosage, cytochrome CYP3A4 et antidote")).toBe(
      "pharmacologie_toxicologie"
    );
    expect(detectSubjectFamily("Biostatistique et tests diagnostiques", "Sensibilité, spécificité, VPP, VPN et cohorte exposés")).toBe(
      "sante_publique"
    );
    expect(detectSubjectFamily("Biochimie métabolique", "Glycolyse, cycle de Krebs, ATP et régulation allostérique")).toBe(
      "biologie_fondamentale"
    );
    expect(detectSubjectFamily("Pneumonie aiguë communautaire", "Fièvre, foyer de crépitants, amoxicilline et score CRB-65")).toBe(
      "clinique"
    );

    // Zéro pollution Hématologie / Anémies sur un cours de Cardiologie
    expect(getDriveExamQuestionsForTopic("Insuffisance cardiaque")).toEqual([]);
    expect(getDriveExamQuestionsForTopic("Anémies carentielles").length).toBeGreaterThan(0);
  });

  test("7. Backend IA (sonnet-pool.ts) : safeParseJsonObject supporte { questions }, tableaux [...] et récupération de flux tronqués", () => {
    const wrapped = safeParseJsonObject('```json\n{ "questions": [{ "stem": "Q1" }, { "stem": "Q2" }] }\n```');
    expect(wrapped).toEqual({ questions: [{ stem: "Q1" }, { stem: "Q2" }] });

    const topArray = safeParseJsonObject('[{"stem":"A"},{"stem":"B"}]');
    expect(topArray).toEqual([{ stem: "A" }, { stem: "B" }]);

    const truncatedStream =
      '{ "questions": [ { "stem": "Question complète 1", "correctLetter": "A" }, { "stem": "Question complète 2", "correctLetter": "C" }, { "stem": "Question tronquée au milieu...';
    const salvaged = safeParseJsonObject(truncatedStream);
    expect(salvaged).toEqual({
      questions: [
        { stem: "Question complète 1", correctLetter: "A" },
        { stem: "Question complète 2", correctLetter: "C" },
      ],
    });

    const poolSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/sonnet-pool.ts"),
      "utf8"
    );
    expect(poolSrc).toContain("8192");
    expect(poolSrc).toContain("cache_control");
  });

  test("8. Export Anki CSV enrichi : inclut matchingColumns (Association), groupageStatements, jumelageData et multi-réponses QRM", () => {
    const assocBuilt = buildDerangedAssociationPayload(
      [
        { leftText: "Item 1", rightText: "Cible 1" },
        { leftText: "Item 2", rightText: "Cible 2" },
        { leftText: "Item 3", rightText: "Cible 3" },
        { leftText: "Item 4", rightText: "Cible 4" },
        { leftText: "Item 5", rightText: "Cible 5" },
      ],
      1
    );
    const series: QuizSeriesSession = {
      id: "s-v3-anki",
      courseRootTitle: "Sémiologie médicale",
      seriesNumber: 1,
      displayTitle: "Série 1",
      createdAt: "06/12/2026",
      archetypes: ["association", "complement_multiple"],
      cognitiveTier: "discernement",
      questions: [
        {
          id: "q-assoc",
          index: 1,
          archetype: "association",
          cognitiveTier: "discernement",
          conceptTag: "Sémiologie",
          stem: "Associez chaque élément clinique à sa correspondance :",
          matchingColumns: assocBuilt.matchingColumns,
          options: assocBuilt.options.map((o) => ({ letter: o.letter as "A" | "B" | "C" | "D" | "E", text: o.text })),
          correctLetter: (assocBuilt.options.find((o) => o.isCorrectSelection)?.letter || "A") as "A" | "B" | "C" | "D" | "E",
          globalExplanation: " Synthèse d'appariement.",
        },
        {
          id: "q-qrm",
          index: 2,
          archetype: "complement_multiple",
          cognitiveTier: "discernement",
          conceptTag: "Sémiologie",
          stem: "Quelles propositions sont exactes ?",
          options: [
            { letter: "A", text: "Vrai 1" },
            { letter: "B", text: "Faux 1" },
            { letter: "C", text: "Vrai 2" },
            { letter: "D", text: "Faux 2" },
            { letter: "E", text: "Vrai 3" },
          ],
          correctLetter: "A",
          correctLetters: ["A", "C", "E"],
          globalExplanation: "A, C et E sont exactes.",
        },
      ],
    };

    const csv = buildAnkiCsvFromSeries(series);
    expect(csv).toContain("Éléments cliniques (1–5)");
    expect(csv).toContain("Correspondances (A–E)");
    expect(csv).toContain("Réponse : A, C, E");
  });

  test("9. Contrats UI ConstructeurQCM & QuizPDF : 7 formats sans Élection-Censure, upload 3 états, 2 colonnes Association responsive, phrase continue Jumelage & ETA", () => {
    const uiFiles = [
      "src/components/quiz/ConstructeurQCM.tsx",
      "src/components/quiz/constructeur/StudioComposer.tsx",
      "src/components/quiz/constructeur/QuestionCard.tsx",
      "src/components/quiz/constructeur/PassationWorkspace.tsx",
      "src/components/quiz/constructeur/SeriesLibraryView.tsx",
      "src/components/quiz/constructeur/ManualQcmEditor.tsx",
      "src/hooks/useQcmSeriesStore.ts",
      "src/hooks/useQcmGeneration.ts",
      "src/lib/qcmConstructeurHelpers.ts",
      "src/lib/dawiaQcmEngine.ts",
    ];
    const uiSrc = uiFiles.map((f) => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    const pdfSrc = fs.readFileSync(
      path.join(ROOT, "src/utils/QuizPDF.tsx"),
      "utf8"
    );

    // 7 formats officiels, zéro label UI "Élection-Censure", architecture 2 modes v2 (Entraînement + Niveau Concours, purge Épreuve Faculté 45/60)
    expect(uiSrc).not.toContain("Élection-Censure");
    expect(uiSrc).not.toContain("Épreuve Faculté (45 QCM / 60 min)");
    expect(uiSrc).toContain("Niveau Concours");
    expect(uiSrc).toContain("Tout activer (7)");
    expect(uiSrc).toContain("Mode automatique");
    expect(uiSrc).toContain("onSelectedFormatsChange([])");

    // Machine à états d'upload & progression globale avec ETA + prompt caching
    expect(uiSrc).toContain('fileInputRef.current.value = ""');
    expect(uiSrc).toContain("cachedCoursePrefix");
    expect(uiSrc).toContain("generationProgress");
    expect(uiSrc).toContain("etaSeconds");

    // Rendu natif Association 2 colonnes responsive + Jumelage phrase continue + Tiroirs progressifs + Éditeur manuel multi-QCM
    expect(uiSrc).toContain("grid-cols-1 sm:grid-cols-2");
    expect(uiSrc).toContain("formatJumelageSecondClause");
    expect(uiSrc).toContain("resize-y min-h-[120px]");
    expect(uiSrc).toContain("Ajouter une question");
    expect(pdfSrc).toContain("matchingColumns");
    expect(pdfSrc).toContain("jumelageData");
    expect(pdfSrc).toContain("groupageStatements");
  });
});
