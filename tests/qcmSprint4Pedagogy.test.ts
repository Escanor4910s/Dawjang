import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  buildAnkiCsvFromSeries,
  computeQuestionSemanticSimilarity,
  deduplicateQuestionsSemantically,
  fsrs6Retrievability,
  scheduleQcmFsrs6,
} from "../src/lib/qcmPedagogyEngine";
import type { QuizSeriesSession } from "../src/types/quiz";

const ROOT = path.resolve(__dirname, "..");

describe("Sprint 4 — Accélération Pédagogique 2026 (FSRS-6, Dédup Sémantique, Anki CSV, Citations & Faculté 45/60)", () => {
  test("FSRS-6 planifie les QCM ratés à J+1 et allonge progressivement les intervalles après rappel réussi", () => {
    const now = Date.UTC(2026, 11, 5, 12, 0, 0);
    const failed = scheduleQcmFsrs6(null, 1, now);
    expect(failed.intervalDays).toBe(1);
    expect(failed.lapses).toBe(1);
    expect(failed.reps).toBe(1);

    const passedFirst = scheduleQcmFsrs6(null, 3, now);
    expect(passedFirst.intervalDays).toBeGreaterThanOrEqual(2);
    expect(passedFirst.lapses).toBe(0);

    const afterThreeDays = now + 3 * 86_400_000;
    const passedSecond = scheduleQcmFsrs6(
      {
        stability: passedFirst.stability,
        difficulty: passedFirst.difficulty,
        decay: passedFirst.decay,
        lastReviewAt: now,
        reps: passedFirst.reps,
        lapses: passedFirst.lapses,
      },
      3,
      afterThreeDays
    );
    expect(passedSecond.stability).toBeGreaterThan(passedFirst.stability);
    expect(passedSecond.intervalDays).toBeGreaterThan(passedFirst.intervalDays);

    const rNow = fsrs6Retrievability(0, passedSecond.stability, passedSecond.decay);
    const rLater = fsrs6Retrievability(30, passedSecond.stability, passedSecond.decay);
    expect(rNow).toBeCloseTo(1, 5);
    expect(rLater).toBeLessThan(rNow);
  });

  test("Déduplication sémantique filtre les paraphrases quasi-identiques et conserve les questions distinctes", () => {
    const stem1 =
      "Quel est le seuil diagnostique de la ferritinémie dans l'anémie ferriprive de l'adulte ?";
    const paraphrase =
      "Concernant l'anémie ferriprive de l'adulte, quel seuil diagnostique de ferritinémie retient-on ?";
    const distinct =
      "Quel traitement de première intention prescrit-on devant une embolie pulmonaire grave avec état de choc ?";

    expect(computeQuestionSemanticSimilarity(stem1, paraphrase)).toBeGreaterThanOrEqual(0.7);
    expect(computeQuestionSemanticSimilarity(stem1, distinct)).toBeLessThan(0.2);

    const deduped = deduplicateQuestionsSemantically(
      [{ stem: paraphrase }, { stem: distinct }],
      [stem1],
      0.7
    );
    expect(deduped).toHaveLength(1);
    expect(deduped[0].stem).toBe(distinct);
  });

  test("Export Anki (.csv) inclut BOM UTF-8, énoncé, options, sourceAnchor, marqueur R2C et tags", () => {
    const mockSeries: QuizSeriesSession = {
      id: "s-anki-1",
      courseRootTitle: "Insuffisance cardiaque aiguë",
      seriesNumber: 3,
      displayTitle: "Série 3",
      createdAt: "05/12/2026 à 15:30",
      archetypes: ["complement_multiple"],
      cognitiveTier: "discernement",
      questions: [
        {
          id: "q-1",
          index: 1,
          archetype: "complement_multiple",
          cognitiveTier: "discernement",
          conceptTag: "Urgence",
          stem: "Devant un OAP cardiogénique hypoxémiant, quelle classe est contre-indiquée en phase aiguë ?",
          options: [
            { letter: "A", text: "Furosémide intraveineux" },
            { letter: "B", text: "Bêtabloquant à dose initiale élevée" },
            { letter: "C", text: "Dérivés nitrés si PAS > 110 mmHg" },
            { letter: "D", text: "Ventilation non invasive" },
            { letter: "E", text: "Oxygénothérapie titrée" },
          ],
          correctLetter: "B",
          globalExplanation: "L'introduction de bêtabloquant aggrave la décompensation aiguë.",
          sourceAnchor: {
            pageOrSlide: "Diapo 18 — Thérapeutique",
            exactQuote: "Ne jamais introduire un bêtabloquant en pleine décompensation aiguë.",
          },
          r2cUnacceptable: true,
        },
      ],
    };

    const csv = buildAnkiCsvFromSeries(mockSeries);
    expect(csv.startsWith("\uFEFFFront,Back,Tags\n")).toBe(true);
    expect(csv).toContain("OAP cardiogénique");
    expect(csv).toContain("Réponse : B");
    expect(csv).toContain("Diapo 18 — Thérapeutique");
    expect(csv).toContain("Erreur inacceptable");
    expect(csv).toContain("dawjang qcm insuffisance_cardiaque_aigue complement_multiple");
  });

  test("ConstructeurQCM intègre les 2 modes v2 (Entraînement & Concours), Indice (I), Mots-clés pivots, Citations, Journal d'erreurs & FSRS-6", () => {
    const files = [
      "src/components/quiz/ConstructeurQCM.tsx",
      "src/components/quiz/constructeur/StudioComposer.tsx",
      "src/components/quiz/constructeur/QuestionCard.tsx",
      "src/components/quiz/constructeur/PassationWorkspace.tsx",
      "src/components/quiz/constructeur/SeriesLibraryView.tsx",
      "src/hooks/useQcmSeriesStore.ts",
      "src/hooks/useQcmGeneration.ts",
      "src/lib/qcmConstructeurHelpers.ts",
    ];
    const src = files.map((f) => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    expect(src).not.toContain("Épreuve Faculté (45 QCM / 60 min)");
    expect(src).toContain("Niveau Concours");
    expect(src).toContain("SyncedCourseViewer");
    expect(src).toContain("Exporter PDF");
    expect(src).toContain("Poursuivre la série");
    expect(src).not.toContain("Exporter pour Anki (.csv)");
    expect(src).toContain("Indice (I)");
    expect(src).toContain("Mots-clés pivots");
    expect(src).toContain("Source du cours");
    expect(src).toContain("Point critique (0 pt si erreur)");
    expect(src).toContain("SIMPLE_ERROR_CAUSES");
    expect(src).toContain("onLogErrorCause");
    expect(src).toContain("startFsrsReviewSession");
    expect(src).toContain("deduplicateQuestionsSemantically");
    expect(src).toContain("qcm_fsrs_reviews");
  });
});
