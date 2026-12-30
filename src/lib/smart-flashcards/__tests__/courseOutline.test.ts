import { describe, expect, it } from "vitest";
import {
  buildUniversalCourseSections,
  normalizeLessonKey,
} from "../courseOutline";

function repeatWords(word: string, count: number): string {
  return Array.from({ length: count }, (_, i) => `${word}${i}`).join(" ");
}

describe("courseOutline (Grands Chapitres & sous-parties internes)", () => {
  describe("normalizeLessonKey", () => {
    it("priorise sourceCourseId puis sourceSummaryId avant le slug du titre", () => {
      expect(
        normalizeLessonKey({
          sourceCourseId: "crs-42",
          sourceSummaryId: "sum-99",
          title: "Hématologie",
        })
      ).toBe("course::crs-42");

      expect(
        normalizeLessonKey({
          sourceSummaryId: "sum-99",
          title: "Hématologie",
        })
      ).toBe("summary::sum-99");
    });

    it("regroupe sous une même clé deux titres équivalents malgré la casse et les accents", () => {
      const k1 = normalizeLessonKey({ title: "Anémies par Déficits Enzymatiques !" });
      const k2 = normalizeLessonKey({ title: "anemies par deficits enzymatiques" });
      expect(k1).toBe(k2);
      expect(k1).toBe("lesson::anemies-par-deficits-enzymatiques");
    });
  });

  describe("buildUniversalCourseSections — Hiérarchie 2 niveaux", () => {
    it("crée des verrous UNIQUEMENT sur les Grands Chapitres (I, II, III, Conclusion) et imbrique 1., 2., 3. dedans", () => {
      const medicalCourse = [
        "Faculté de Médecine · Cours magistral · Pr Moussa Seck",
        "--- PAGE 1 ---",
        "I. Généralités",
        "1. Introduction",
        repeatWords("intro", 70),
        "--- PAGE 2 ---",
        "2. Intérêt",
        repeatWords("interet", 60),
        "3. Physiopathologie",
        repeatWords("physiopath", 90),
        "--- PAGE 4 ---",
        "II. Signes cliniques",
        "1. Forme aiguë",
        repeatWords("crise", 80),
        "2. Formes chroniques",
        repeatWords("chronique", 80),
        "--- PAGE 7 ---",
        "III. Traitement",
        "1. Moyens médicaux",
        repeatWords("folates", 85),
        "--- PAGE 9 ---",
        "Conclusion",
        "Affections rares nécessitant éducation thérapeutique et suivi à vie.",
      ].join("\n");

      const chapters = buildUniversalCourseSections(medicalCourse, "Enzymopathies");

      // 4 Grands Chapitres exacts (aucun faux verrou sur l'en-tête prof ni sur 1., 2., 3.)
      expect(chapters).toHaveLength(4);
      expect(chapters.map((c) => c.title)).toEqual([
        "I. Généralités",
        "II. Signes cliniques",
        "III. Traitement",
        "Conclusion",
      ]);

      // Les sous-parties 1., 2., 3. sont bien nichées dans le Grand I
      expect(chapters[0].subSections.map((s) => s.title)).toEqual([
        "1. Introduction",
        "2. Intérêt",
        "3. Physiopathologie",
      ]);
      expect(chapters[0].subSections[0].pageStart).toBe(1);
      expect(chapters[0].subSections[1].pageStart).toBe(2);
      expect(chapters[0].content).toContain("physiopath0");

      // Grand II conserve ses 2 sous-parties
      expect(chapters[1].subSections.map((s) => s.title)).toEqual([
        "1. Forme aiguë",
        "2. Formes chroniques",
      ]);

      // La Conclusion courte (< 40 mots) est préservée comme unité finale autonome
      expect(chapters[3].title).toBe("Conclusion");
      expect(chapters[3].content).toContain("suivi à vie");
    });

    it("fonctionne sur un cours d'une autre discipline en Markdown (# Grand Chapitre / ## Sous-partie)", () => {
      const csCourse = [
        "--- Diapositive 1 ---",
        "# Chapitre 1 : Graphes et parcours",
        "## Parcours en largeur (BFS)",
        repeatWords("bfs", 75),
        "## Parcours en profondeur (DFS)",
        repeatWords("dfs", 75),
        "--- Diapositive 6 ---",
        "# Chapitre 2 : Plus courts chemins",
        "## Algorithme de Dijkstra",
        repeatWords("dijkstra", 90),
      ].join("\n");

      const chapters = buildUniversalCourseSections(csCourse, "Algorithmique");
      expect(chapters).toHaveLength(2);
      expect(chapters[0].title).toBe("Chapitre 1 : Graphes et parcours");
      expect(chapters[0].subSections.map((s) => s.title)).toEqual([
        "Parcours en largeur (BFS)",
        "Parcours en profondeur (DFS)",
      ]);
      expect(chapters[1].title).toBe("Chapitre 2 : Plus courts chemins");
      expect(chapters[1].pageStart).toBe(6);
    });

    it("promeut 1., 2., 3. en Grands Chapitres lorsque le cours n'utilise pas de chiffres romains", () => {
      const lawCourse = [
        "1. Formation du contrat",
        "A. Offre et acceptation",
        repeatWords("consentement", 80),
        "2. Exécution du contrat",
        "A. Force obligatoire",
        repeatWords("execution", 80),
        "3. Inexécution et sanctions",
        repeatWords("resolution", 80),
      ].join("\n");

      const chapters = buildUniversalCourseSections(lawCourse, "Droit des contrats");
      expect(chapters).toHaveLength(3);
      expect(chapters[0].title).toBe("1. Formation du contrat");
      expect(chapters[0].subSections.map((s) => s.title)).toEqual(["A. Offre et acceptation"]);
      expect(chapters[1].title).toBe("2. Exécution du contrat");
      expect(chapters[2].title).toBe("3. Inexécution et sanctions");
    });

    it("découpe proprement un texte long sans titres (> 650 mots) en 3 à 6 grandes parties romaines", () => {
      const paragraphs = Array.from(
        { length: 8 },
        (_, i) => `Analyse macroéconomique partie ${i + 1}. ${repeatWords(`macro${i}_`, 125)}`
      ).join("\n\n");

      const chapters = buildUniversalCourseSections(paragraphs, "Macroéconomie");
      expect(chapters.length).toBeGreaterThanOrEqual(3);
      expect(chapters.length).toBeLessThanOrEqual(6);
      expect(chapters[0].title).toMatch(/^I\.\s+/);
      expect(chapters[1].title).toMatch(/^II\.\s+/);
    });

    it("gère proprement les entrées vides et les textes courts", () => {
      expect(buildUniversalCourseSections("   ", "Vide")).toEqual([]);

      const single = buildUniversalCourseSections(
        "Court texte de trente mots présentant les principes de base de la photosynthèse.",
        "Biologie végétale"
      );
      expect(single).toHaveLength(1);
      expect(single[0].id).toBe("chap-1");
      expect(single[0].status).toBe("locked");
    });
  });
});
