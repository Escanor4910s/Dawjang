import { describe, it, expect } from "vitest";
import {
  computeTrackMapForCourse,
  parseStudentManualObjectives,
} from "../courseBlueprintEngine";
import { parseStructuredVerso } from "@/components/flashcards/CardRenderers";
import { createNewSrsState } from "../fsrs";
import type { BlueprintChapter, RemFlashcardV3 } from "../types";

describe("Track 100 % dérivé, Objectifs manuels & Verso aéré", () => {
  const chapters: BlueprintChapter[] = [
    {
      id: "chap-1",
      index: 1,
      title: "Généralités et physiopathologie",
      subtopics: ["Définition", "Facteur VIII"],
      startChar: 0,
      endChar: 120,
      coveragePct: 50,
      minCards: 4,
      recommendedCards: 6,
      maxRealisticCards: 10,
    },
    {
      id: "chap-2",
      index: 2,
      title: "Traitement et conduite à tenir",
      subtopics: ["Substitution", "Contre-indications"],
      startChar: 120,
      endChar: 250,
      coveragePct: 50,
      minCards: 4,
      recommendedCards: 6,
      maxRealisticCards: 10,
    },
  ];

  const sampleText =
    "L'hémophilie A est un déficit en facteur VIII de la coagulation. " +
    "Le traitement repose sur la substitution en facteur VIII et la contre-indication formelle de l'aspirine et des AINS.";

  it("ancre les objectifs collés par l'étudiant sur les bons chapitres du cours", () => {
    const objs = parseStudentManualObjectives(
      "1. Définir l'hémophilie A et le déficit en facteur VIII\n2. Énoncer le traitement de substitution et les contre-indications",
      sampleText,
      chapters
    );
    expect(objs).toHaveLength(2);
    expect(objs[0].source).toBe("student_manual");
    expect(objs[0].matchedRanges[0].startChar).toBe(0);
    expect(objs[1].matchedRanges[0].startChar).toBe(120);
  });

  it("calcule le Track uniquement sur les cartes actives (ignore les cartes soft-deleted)", () => {
    const now = Date.now();
    const mkCard = (
      id: string,
      trackKey: string,
      deletedAt: number | null = null
    ): RemFlashcardV3 => ({
      id,
      courseId: "course-1",
      lessonTitle: "Hémophilie",
      subject: "Hématologie",
      nodeName: "Parcours Intégral",
      kind: "qa",
      originMode: "relevance",
      direction: "forward",
      importance: 4,
      anchor: {
        remPath: ["Généralités", "Définition"],
        sectionId: trackKey,
        trackKey,
        sectionTitle: "Généralités",
        sourceQuote: "Déficit en facteur VIII",
      },
      content: { front: `Question ${id} ?`, backSummary: "Réponse.", backItems: [] },
      fsrs: createNewSrsState(now),
      contentHash: `hash-${id}`,
      generator: "ai_v3",
      schemaVersion: 3,
      createdAt: now,
      updatedAt: now,
      deletedAt,
      intervalDays: 0,
      repetitionCount: 0,
      status: "new",
    });

    const cards = [
      mkCard("1", "ch:chap-1", null),
      mkCard("2", "ch:chap-1", null),
      mkCard("3", "ch:chap-1", now), // supprimée -> ne doit pas compter
    ];

    const trackMap = computeTrackMapForCourse(cards, "course-1", "Hémophilie", [
      { trackKey: "ch:chap-1", recommendedCards: 4 },
      { trackKey: "ch:chap-2", recommendedCards: 4 },
    ]);

    expect(trackMap.get("ch:chap-1")?.createdCount).toBe(2);
    expect(trackMap.get("ch:chap-1")?.pct).toBe(50);
    expect(trackMap.get("ch:chap-2")?.createdCount).toBe(0);
  });

  it("déplie automatiquement un verso compact numéroté avec sous-parties 2.1 / 2.2", () => {
    const compact =
      "Conduite en 2 étapes : 1. Évaluer la gravité immédiate. 2. Administrer le traitement adapté 2.1 Substitution en facteur VIII 2.2 Éviter aspirine et AINS.";
    const parsed = parseStructuredVerso(compact, []);
    expect(parsed.leadSummary).toBe("Conduite en 2 étapes");
    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[1].subItems).toHaveLength(2);
    expect(parsed.items[1].subItems[0].marker).toBe("2.1");
    expect(parsed.items[1].subItems[1].marker).toBe("2.2");
  });
});
