import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  computeQuestionFingerprint,
  getDueFsrs6QcmCards,
  recordQcmFsrs6Outcome,
  sanitizeChapterTitleDisplay,
  segmentCourseIntoChapters,
  type QcmFsrs6Card,
} from "../src/lib/qcmPedagogyEngine";
import {
  buildPartMemoPoints,
  extractPartExcerptFromSummary,
  matchSummaryForLesson,
  normalizeLessonKey,
  resolveEffectiveQuestionTarget,
  shuffleQuestionOptionsSafely,
} from "../src/lib/qcmConstructeurHelpers";
import type { QuizQuestion, QuizSeriesSession } from "../src/types/quiz";

const ROOT = path.resolve(__dirname, "..");

function makeQuestion(idx: number): QuizQuestion {
  return {
    id: `q_v5_${idx}`,
    index: idx,
    archetype: "election",
    cognitiveTier: "mecanismes",
    conceptTag: `Notion médicale ${idx}`,
    stem: `Question médicale distincte numéro ${idx} portant sur l'hématologie clinique ?`,
    options: [
      { letter: "A", text: "Proposition A" },
      { letter: "B", text: "Proposition B" },
      { letter: "C", text: "Proposition C" },
      { letter: "D", text: "Proposition D" },
      { letter: "E", text: "Proposition E" },
    ],
    correctLetter: "A",
    correctLetters: ["A"],
    globalExplanation: `Synthèse médicale détaillée pour la notion ${idx} issue du cours.`,
  };
}

describe("Constructeur QCM v5.0 — Audit Forensique, FSRS 1/20->19, Mes Séries & Anti-AI-Slop", () => {
  test("1. Scénario critique 1/20 + Terminer la série : exactement 19 questions restantes en révision (série neuve ET session FSRS)", () => {
    const t0 = Date.UTC(2026, 11, 12, 10, 0, 0);
    const questions = Array.from({ length: 20 }, (_, i) => makeQuestion(i + 1));

    // A) Série neuve de 20 QCM : l'étudiant réussit Q1 et laisse Q2..Q20 sans réponse puis termine
    let queue: QcmFsrs6Card[] = [];
    // Q1 validée juste (ne rentre pas dans FSRS)
    // Clôture : les 19 sans réponse sont enregistrées isCorrect: false dans FSRS
    for (let i = 1; i < 20; i++) {
      const res = recordQcmFsrs6Outcome({
        seriesId: "s-20",
        courseTitle: "Anémies",
        question: questions[i],
        isCorrect: false,
        existingQueue: queue,
        now: t0,
      });
      queue = res.allCards;
    }
    expect(getDueFsrs6QcmCards(queue, t0)).toHaveLength(19);

    // B) Session de révision FSRS sur 20 cartes dues : l'étudiant réussit 1 carte et termine -> il en reste 19 (zéro double-lapse !)
    const extraRes = recordQcmFsrs6Outcome({
      seriesId: "s-20",
      courseTitle: "Anémies",
      question: questions[0],
      isCorrect: false,
      existingQueue: queue,
      now: t0,
    });
    queue = extraRes.allCards;
    expect(getDueFsrs6QcmCards(queue, t0)).toHaveLength(20);

    const tReview = t0 + 60_000;
    const fp0 = computeQuestionFingerprint("Anémies", questions[0].stem);
    const afterSolvingOne = recordQcmFsrs6Outcome({
      seriesId: "fsrs-rev",
      courseTitle: "Révisions ciblées du jour",
      question: questions[0],
      isCorrect: true,
      originFingerprint: fp0,
      existingQueue: queue,
      now: tReview,
    });
    queue = afterSolvingOne.allCards;
    // Les 19 autres restent intactes (déjà dues <= tReview, lapses toujours = 1)
    expect(getDueFsrs6QcmCards(queue, tReview)).toHaveLength(19);
    expect(queue.filter((c) => c.lapses > 1)).toHaveLength(0);

    // Vérification du contrat dans useQcmSeriesStore.ts : finishActiveSeries enregistre bien les sans-réponse !
    const storeSrc = fs.readFileSync(
      path.join(ROOT, "src/hooks/useQcmSeriesStore.ts"),
      "utf8"
    );
    expect(storeSrc).toContain("skippedOnFinish: true");
    expect(storeSrc).toContain("alreadyDueInFsrs");
    expect(storeSrc).toContain("return !a?.validated || !a.isCorrect;");
  });

  test("2. Découpage par parties : exclut toujours une Conclusion (même > 1200 car.) et nettoie les préfixes 'Partie N :'", () => {
    const longConclusion =
      "En synthèse finale, l'ensemble des anomalies érythrocytaires requiert une démarche rigoureuse répétée. ".repeat(
        18
      );
    const poly = [
      "Partie 1 : Définition et physiopathologie",
      "L'anémie est définie par un taux d'hémoglobine inférieur à 13 g/dL chez l'homme adulte et 12 g/dL chez la femme non enceinte, traduisant une baisse de la capacité de transport de l'oxygène.",
      "",
      "Partie 2 : Diagnostic biologique",
      "Le volume globulaire moyen (VGM) et le taux de réticulocytes orientent immédiatement vers une anémie microcytaire, normocytaire ou macrocytaire, régénérative ou arégénérative.",
      "",
      "Partie 3 : Traitement curatif",
      "Les sels ferreux par voie orale à la dose de 100 à 200 mg/j de fer métal pendant 3 à 6 mois corrigent l'anémie et reconstituent la ferritinémie.",
      "",
      "Partie 4 : Conclusion générale",
      longConclusion,
    ].join("\n");

    const chapters = segmentCourseIntoChapters("Anémies", poly);
    expect(chapters).toHaveLength(3);
    expect(chapters.some((c) => /conclusion/i.test(c.title))).toBe(false);
    expect(chapters[0].title).toBe("Définition et physiopathologie");
    expect(chapters[1].title).toBe("Diagnostic biologique");
    expect(chapters[2].title).toBe("Traitement curatif");
  });

  test("3. Fiches adaptées aux parties de leçon : matching leçon, extraction de la bonne section et points mémo priorisant les erreurs", () => {
    const summaries = [
      {
        id: "sum-cardio",
        title: "Insuffisance cardiaque aiguë",
        subject: "Cardiologie",
        updatedAt: "10 déc",
        wordCount: 900,
        htmlContent: "## Définition\nDéfaillance pompe cardiaque.",
      },
      {
        id: "sum-anemies",
        title: "Fiche complète : Anémies — Diagnostic et prise en charge",
        subject: "Hématologie",
        updatedAt: "11 déc",
        wordCount: 1400,
        htmlContent: [
          "## Définition et physiopathologie",
          "Seuils Hb : Homme < 13 g/dL, Femme < 12 g/dL, Femme enceinte < 11 g/dL.",
          "",
          "## Diagnostic biologique et hémogramme",
          "Ferritine effondrée < 15 µg/L affirme la carence martiale pure ; réticulocytes < 80 000/mm3 = arégénérative.",
          "",
          "## Traitement et surveillance",
          "Sels ferreux 100-200 mg/j pendant 3 à 6 mois, contrôle de la ferritinémie en fin de cure.",
        ].join("\n"),
      },
    ];

    expect(normalizeLessonKey("01_Anémies_2026.pdf")).toBe("anemies");
    const matched = matchSummaryForLesson(summaries, "Anémies : Diagnostic et prise en charge");
    expect(matched?.id).toBe("sum-anemies");

    const partExcerpt = extractPartExcerptFromSummary(matched!, "Diagnostic biologique");
    expect(partExcerpt.matchedSectionTitle).toContain("Diagnostic biologique");
    expect(partExcerpt.excerpt).toContain("Ferritine effondrée");
    expect(partExcerpt.excerpt).not.toContain("Sels ferreux");

    const mockSeries: QuizSeriesSession = {
      id: "s-memo",
      courseRootTitle: "Anémies",
      seriesNumber: 1,
      displayTitle: "Partie 2 — Diagnostic biologique",
      createdAt: "12/12/2026",
      archetypes: ["election"],
      cognitiveTier: "mecanismes",
      questions: [makeQuestion(1), makeQuestion(2)],
      userAnswers: {
        q_v5_1: { picked: "A", validated: true, isCorrect: true },
        q_v5_2: { picked: "B", validated: true, isCorrect: false },
      },
    };
    const memo = buildPartMemoPoints(mockSeries, 5);
    expect(memo).toHaveLength(2);
    // L'erreur (Q2) est remontée en premier pour consolidation !
    expect(memo[0].id).toBe("q_v5_2");
    expect(memo[0].wasMissed).toBe(true);
  });

  test("4. Contrats UX v5 : substitution exclusive Upload/Bibliothèque, key={currentQ.id} anti-fuite, Mes séries groupées par leçon + Concours direct", () => {
    const studioSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/StudioComposer.tsx"),
      "utf8"
    );
    const passationSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PassationWorkspace.tsx"),
      "utf8"
    );
    const librarySrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/SeriesLibraryView.tsx"),
      "utf8"
    );
    const genSrc = fs.readFileSync(
      path.join(ROOT, "src/hooks/useQcmGeneration.ts"),
      "utf8"
    );

    // Upload disparaît complètement quand Bibliothèque est sélectionné
    expect(studioSrc).toContain('sourcePanel === "library"');
    expect(studioSrc).toContain("resolveEffectiveQuestionTarget");
    expect(resolveEffectiveQuestionTarget("entrainement", 20, {
      id: "c1",
      index: 0,
      title: "Bases",
      content: "x",
      wordCount: 50,
      factDensity: 6,
      maxQuestions: 200,
    })).toBe(20);

    // Zéro fuite d'état sur FocusQuestionStage en mode 1 par 1 (avec resetNonce pour Refaire à zéro) + bouton Reprendre actif sur 1/20 -> 19
    const focusStageSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/FocusQuestionStage.tsx"),
      "utf8"
    );
    expect(passationSrc).toContain("resetNonce={resetNonce}");
    expect(focusStageSrc).toContain("key={`${q.id}-${resetNonce}`}");
    expect(passationSrc).toContain("toReviewCount > 0");
    expect(passationSrc).toContain("onJumpToPreviousStep");

    // Mes séries : Entraînement regroupé par leçon -> parties + Fiche partie + Concours accès direct
    expect(librarySrc).toContain("Entraînement par leçon");
    expect(librarySrc).toContain("Niveau Concours");
    expect(librarySrc).not.toContain("Concours et Épreuves Faculté");
    expect(librarySrc).toContain("Fiche partie");
    expect(librarySrc).toContain("Générer cette partie");
    expect(librarySrc).toContain("extractPartExcerptFromSummary");

    // Persistence génération complète sans perte des lots 2..N
    expect(genSrc).toContain("trainingTotalChapters:");
    expect(genSrc).toContain("const latestSeries =");
  });

  test("5. Audit boutons & navigation : accordéon 1 leçon repliable, Radix modal={false}, scrollAppToTop, file input reset, mode Examen non-figé", () => {
    const layoutSrc = fs.readFileSync(path.join(ROOT, "src/components/Layout.tsx"), "utf8");
    const constructeurSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/ConstructeurQCM.tsx"),
      "utf8"
    );
    const librarySrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/SeriesLibraryView.tsx"),
      "utf8"
    );
    const studioSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/StudioComposer.tsx"),
      "utf8"
    );
    const cardSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/QuestionCard.tsx"),
      "utf8"
    );

    // Layout : conteneur de défilement marqué + /qcm plein cadre (sans double padding ni collision sticky)
    expect(layoutSrc).toContain('data-app-scroll-container="true"');
    expect(layoutSrc).toContain('"/qcm"');

    // ConstructeurQCM : pas de double <main>, onglets centrés sans Ctrl+K, reset non-périmé, auto-reset examen 100% validé
    expect(constructeurSrc).not.toMatch(/<main\b/);
    expect(constructeurSrc).not.toContain("Ctrl+K");
    expect(constructeurSrc).toContain("items-center justify-center");
    expect(constructeurSrc).toContain("const freshReset = resetSeriesAnswers(id)");
    expect(constructeurSrc).toContain("if (allValidated)");
    expect(constructeurSrc).toContain("normalizeLessonKey(c.cleanRootName)");

    // SeriesLibraryView : accordéon 1 leçon se replie bien + DropdownMenu modal={false} anti-gel body pointer-events
    expect(librarySrc).toContain("toggleLesson(group.lessonKey, isExpanded)");
    expect(librarySrc).toContain("<DropdownMenu modal={false}>");
    expect(librarySrc).toContain("pb-28");

    // StudioComposer : reset e.target.value pour ré-upload même fichier + exclusivité Mode automatique / Annale + purge mode faculte
    expect(studioSrc).toContain('e.target.value = ""');
    expect(studioSrc).not.toContain('mode === "faculte"');
    expect(studioSrc).toContain("onUseAnnaleCalibrationChange(false);\n                          onSelectedFormatsChange([]);");

    // QuestionCard : indice basculable + retour visuel immédiat en Mode Examen
    expect(cardSrc).toContain("Masquer l'indice");
    expect(cardSrc).toContain("Réponse enregistrée");
  });

  test("6. Passation : widget flèche décalé, banderole déroulante GPU (clip-path), 1-par-1 centré, zéro window.scrollTo no-op", () => {
    const passationSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PassationWorkspace.tsx"),
      "utf8"
    );

    // Remplacement de la barre verticale permanente par le widget flèche décalé + banderole GPU
    expect(passationSrc).not.toContain("sticky top-14");
    expect(passationSrc).toContain('data-passation-banner-trigger="true"');
    expect(passationSrc).toContain('data-passation-banner-panel="true"');
    expect(passationSrc).toContain('clipPath: "inset(0% 0% 0% 100% round 14px)"');
    expect(passationSrc).toContain("pointer-events-none sticky");
    expect(passationSrc).toContain('e.key === "Escape"');

    // Mode 1 par 1 parfaitement centré horizontalement et verticalement
    expect(passationSrc).toContain('data-passation-focused-stage="true"');
    expect(passationSrc).toContain("min-h-[calc(100vh-11rem)]");
    expect(passationSrc).toContain("justify-center");

    // Plus aucun window.scrollTo no-op + défilement visible de la confirmation Terminer + progression examen réelle
    expect(passationSrc).not.toContain("window.scrollTo");
    expect(passationSrc).toContain("scrollAppToTop");
    expect(passationSrc).toContain("confirmFinishRef.current?.scrollIntoView");
    expect(passationSrc).toContain("pickedOrValidatedCount");
  });

  test("7. Refonte v8 : zéro doublon de titres 'Hémophilie & Hémophilie', Refaire à zéro fiable, Poursuivre la série, Dossiers UE, zéro Anki, Panthéon héraldique & Dragon 2D lumineux", () => {
    // 7a. Déduplication de titres répétés sur slides PowerPoint
    expect(
      sanitizeChapterTitleDisplay("Hémophilie & Hémophilie & Hémophilie & Hémophilie")
    ).toBe("Hémophilie");
    expect(
      sanitizeChapterTitleDisplay("Autres déficits en facteurs & Autres déficits en facteurs")
    ).toBe("Autres déficits en facteurs");

    // 7b. shuffleQuestionOptionsSafely préserve toujours la bonne réponse sur Élection et ne touche pas au Groupage
    const qElec = makeQuestion(1);
    const qGroup: QuizQuestion = {
      ...makeQuestion(2),
      archetype: "groupage",
      groupageStatements: [
        { numeral: "1", num: 1, text: "A", isTrue: true },
        { numeral: "2", num: 2, text: "B", isTrue: false },
        { numeral: "3", num: 3, text: "C", isTrue: true },
        { numeral: "4", num: 4, text: "D", isTrue: false },
      ],
      correctLetter: "B",
      correctLetters: ["B"],
    };
    const [shuffledElec, shuffledGroup] = shuffleQuestionOptionsSafely([qElec, qGroup]);
    const correctOpt = shuffledElec.options.find(
      (o) => o.letter === shuffledElec.correctLetter
    );
    expect(correctOpt?.text).toBe("Proposition A");
    expect(shuffledGroup.correctLetter).toBe("B");
    expect(shuffledGroup.options.map((o) => o.text)).toEqual(qGroup.options.map((o) => o.text));

    // 7c. Contrats UI : Bilan refondu + mini-modal Poursuivre + zéro Anki + Dossiers UE + Panthéon clair + Dragon 2D fond clair
    const passationSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PassationWorkspace.tsx"),
      "utf8"
    );
    const librarySrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/SeriesLibraryView.tsx"),
      "utf8"
    );
    const studioSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/StudioComposer.tsx"),
      "utf8"
    );
    const storeSrc = fs.readFileSync(
      path.join(ROOT, "src/hooks/useQcmSeriesStore.ts"),
      "utf8"
    );
    const badgeSrc = fs.readFileSync(
      path.join(ROOT, "src/components/gamification/BadgeDisplay.tsx"),
      "utf8"
    );
    const mascotSrc = fs.readFileSync(
      path.join(ROOT, "src/components/mascot/DawJangDragonMascot.tsx"),
      "utf8"
    );

    expect(passationSrc).toContain("Poursuivre la série");
    expect(passationSrc).toContain("Refaire à zéro");
    expect(passationSrc).not.toContain("Anki (.csv)");
    expect(librarySrc).not.toContain("Anki (.csv)");
    expect(librarySrc).toContain("Supprimer tout le dossier");
    expect(librarySrc).toContain("Nouveau dossier");
    expect(librarySrc).toContain("Terminée");
    expect(studioSrc).toContain("Dossier de classement (UE / Matière)");
    expect(storeSrc).toContain("resetAt: nowTs");
    expect(storeSrc).toContain("shuffleQuestionOptionsSafely");
    expect(badgeSrc).toContain("AcademicBadgeCrest");
    expect(mascotSrc).toContain("DawJangDragonRive");
    expect(mascotSrc).toContain("DEFAULT_DRAGON_RIV_SRC");
  });
});
