// tests/flashcardsV3RemEngine.test.ts
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createNewSrsState,
  currentRetrievability,
  previewRatings,
  scheduleReview,
} from "../src/lib/flashcards/fsrs";
import {
  adaptCompiledSummaryToRemInput,
  compileRemSummaryToFlashcards,
  extractCourseSectionsPreview,
  parseRemQuickInput,
} from "../src/lib/flashcards/remParser";
import {
  buildStudySession,
  computeScopeStats,
} from "../src/lib/flashcards/sessionBuilder";
import {
  angleHintForPart,
  buildUniversalFallbackOutline,
  computeSelectionCardBudget,
} from "../src/lib/flashcards/adaptiveOutlineEngine";
import {
  buildLocalFallbackBlueprint,
  computeBlueprintCourseHash,
  computeTrackMapForCourse,
  matchObjectiveToCourseRanges,
  parseStudentManualObjectives,
  segmentCourseIntoChapters,
} from "../src/lib/flashcards/courseBlueprintEngine";
import { parseStructuredVerso } from "../src/components/flashcards/CardRenderers";
import { isFuzzyMatch } from "../src/components/flashcards/InteractiveCardModalities";
import {
  ANGLE_META,
  resolveAngleBucket,
} from "../src/components/flashcards/LessonPackLibrary";
import { interleaveReinjectedCards } from "../src/lib/flashcards/quickTrackGenerate";
import type { CompiledRemInput, RemFlashcardV3 } from "../src/lib/flashcards/types";

const ROOT = path.resolve(__dirname, "..");
const DAY = 86_400_000;

describe("Flashcards v3 — Moteur Rem Universel, FSRS-6, Sécurité & UI Modulaire", () => {
  describe("FSRS-6 (21 paramètres, short-term stability, Exam Deadline)", () => {
    it("planifie correctement une carte neuve selon les 4 notes et suit sameDayReps", () => {
      const t0 = new Date("2026-12-25T10:00:00Z").getTime();
      const fresh = createNewSrsState(t0);

      const again = scheduleReview(fresh, 1, { now: t0, enableFuzz: false });
      expect(again.phase).toBe("learning");
      expect(again.sameDayReps).toBe(1);
      expect(again.dueAt - t0).toBe(60_000);

      const good = scheduleReview(fresh, 3, { now: t0, enableFuzz: false });
      expect(good.phase).toBe("review");
      expect(good.stability).toBeGreaterThan(2);
      expect(good.dueAt).toBeGreaterThan(t0 + DAY);

      // Révision le même jour (short-term stability FSRS-6)
      const sameDaySecond = scheduleReview(good, 3, {
        now: t0 + 30 * 60_000,
        enableFuzz: false,
      });
      expect(sameDaySecond.sameDayReps).toBe(2);
      expect(sameDaySecond.stability).toBeGreaterThanOrEqual(good.stability);

      // Oubli (lapse) fait passer en relearning et incrémente lapses
      const lapsed = scheduleReview(good, 1, {
        now: t0 + 3 * DAY,
        enableFuzz: false,
      });
      expect(lapsed.phase).toBe("relearning");
      expect(lapsed.lapses).toBe(1);
      expect(lapsed.dueAt - (t0 + 3 * DAY)).toBe(10 * 60_000);
    });

    it("plafonne l'intervalle avant examDeadlineAt en mode Exam Deadline", () => {
      const t0 = new Date("2026-12-25T10:00:00Z").getTime();
      const examAt = t0 + 3 * DAY; // Examen dans 3 jours
      const fresh = createNewSrsState(t0, examAt);

      // Sans examDeadlineAt, note 4 ("Facile") planifie à ~8 jours
      const easyNoDeadline = scheduleReview(createNewSrsState(t0), 4, {
        now: t0,
        enableFuzz: false,
      });
      expect(easyNoDeadline.dueAt).toBeGreaterThan(t0 + 5 * DAY);

      // Avec examDeadlineAt dans 3 jours, l'échéance est strictement antérieure à l'examen
      const easyWithDeadline = scheduleReview(fresh, 4, {
        now: t0,
        enableFuzz: false,
        examDeadlineAt: examAt,
      });
      expect(easyWithDeadline.dueAt).toBeLessThan(examAt);

      const previews = previewRatings(fresh, t0, 0.9, examAt);
      expect(previews[1]).toBe("1 min");
      expect(previews[4]).toContain("j");
      expect(currentRetrievability(easyWithDeadline, t0)).toBeCloseTo(1, 2);
    });
  });

  describe("Parseur Rem déterministe & Pont summary-compiler (0 crédit IA)", () => {
    it("parse toutes les syntaxes RemNote (::, ;;, >>, >>> set/list, {{c1::...}})", () => {
      const input = [
        "Principe de légalité :: Nul ne peut être poursuivi pour un fait non prévu par la loi.",
        "Insuffisance cardiaque ;; Traitement de 1re intention :: IEC + bêtabloquant + iSGLT2.",
        "Pourquoi utilise-t-on un index B-Tree ? >> Pour garantir des recherches en O(log n).",
        "Critères de gravité >>>",
        "- Hypotension artérielle",
        "- Troubles de la conscience",
        "Étapes d'une requête HTTP >>>",
        "1. Résolution DNS",
        "2. Handshake TCP/TLS",
        "3. Envoi de la requête et réponse",
        "Le seuil de diagnostic d'anémie chez l'homme est {{c1::13 g/dL}}.",
      ].join("\n");

      const cards = parseRemQuickInput(input, {
        courseId: "course-1",
        lessonTitle: "Cours universel",
        subject: "Général",
        nodeName: "Points essentiels",
      });

      expect(cards).toHaveLength(6);
      expect(cards[0].kind).toBe("concept");
      expect(cards[0].direction).toBe("bidirectional");
      expect(cards[1].kind).toBe("descriptor");
      expect(cards[1].anchor.remPath).toEqual([
        "Cours universel",
        "Insuffisance cardiaque",
        "Traitement de 1re intention",
      ]);
      expect(cards[2].kind).toBe("qa");
      expect(cards[3].kind).toBe("multi_set");
      expect(cards[3].content.backItems).toHaveLength(2);
      expect(cards[4].kind).toBe("multi_list");
      expect(cards[4].content.backItems).toHaveLength(3);
      expect(cards[5].kind).toBe("cloze");
      expect(cards[5].content.clozeTemplate).toContain("{{c1::13 g/dL}}");
      expect(cards[5].content.backSummary).toBe("13 g/dL");
    });

    it("segmente un cours non-médical (droit/informatique) sans hardcoding disciplinaire", () => {
      const text = [
        "CHAPITRE 1 - Architecture des systèmes distribués",
        "Un système distribué coordonne plusieurs nœuds autonomes communicant par passage de messages réseau et partageant un état logique cohérent.",
        "CHAPITRE 2 - Théorème CAP et tolérance aux partitions",
        "Lors d'une partition réseau, un système distribué doit choisir entre la cohérence forte (Consistency) et la disponibilité totale (Availability).",
      ].join("\n");

      const sections = extractCourseSectionsPreview(text, "Systèmes distribués");
      expect(sections.length).toBe(2);
      expect(sections[0].sectionId).toBe("sec-1");
      expect(sections[1].sectionTitle).toContain("Théorème CAP");
    });

    it("compile un résumé rem-v3-dual en flashcards RemFlashcardV3 sans doublon lors d'une recompilation", () => {
      const compiledInput: CompiledRemInput = {
        summaryId: "sum-1",
        courseId: "course-1",
        courseTitle: "Hémophilie",
        subject: "Hématologie",
        sections: [
          {
            sectionId: "obj-1",
            sectionTitle: "Définition et génétique",
            rems: [
              {
                remId: "rem-1",
                concept: "Hémophilie A",
                definition: "Déficit constitutionnel en facteur VIII à transmission récessive liée à l'X.",
                descriptors: [
                  {
                    label: "Formes cliniques",
                    summary: "Classées selon le taux résiduel de facteur VIII.",
                    bullets: ["Sévère : < 1 %", "Modérée : 1 à 5 %", "Mineure : 5 à 40 %"],
                    isOrdered: true,
                    importance: 5,
                    examTrap: "Ne pas confondre avec la maladie de Willebrand (transmission autosomique).",
                  },
                ],
                importance: 5,
              },
            ],
          },
        ],
      };

      const firstPass = compileRemSummaryToFlashcards(compiledInput, "Objectifs", []);
      expect(firstPass).toHaveLength(2);
      expect(firstPass[0].kind).toBe("concept");
      expect(firstPass[1].kind).toBe("multi_list");
      expect(firstPass[1].content.examTrap).toContain("Willebrand");

      // Recompilation idempotente : 0 doublon
      const secondPass = compileRemSummaryToFlashcards(compiledInput, "Objectifs", firstPass);
      expect(secondPass).toHaveLength(0);

      // Vérifie aussi l'adaptateur depuis CompiledSummaryDocument (rem-v3-dual)
      const adapted = adaptCompiledSummaryToRemInput({
        id: "sum-v3",
        courseId: "course-1",
        title: "Hémophilie",
        subject: "Hématologie",
        remDocument: {
          schemaVersion: "rem-v3-dual",
          mode: "objectives_verbatim",
          structureSource: "verbatim_objectives_slide",
          courseTitle: "Hémophilie",
          discipline: "Hématologie",
          archetype: "clinical_pathology",
          authors: [],
          sourceUnitLabel: "Diapo",
          totalSourceUnits: 10,
          objectives: [
            {
              objectiveNumber: 1,
              verbatimTitle: "Définir l'hémophilie",
              cognitiveScope: "define_identify",
              mappedRefs: [1, 2],
              blocks: [
                {
                  id: "blk-1",
                  role: "concept_definition",
                  title: "Hémophilie A",
                  statement: "Déficit en facteur VIII lié à l'X.",
                  children: ["Sévère < 1 %", "Modérée 1–5 %"],
                  sourceRefs: [1],
                  anchorKeywords: ["facteur VIII"],
                  examRelevance: "high_yield",
                },
              ],
            },
          ],
          courseNuances: [],
        },
      });
      expect(adapted).not.toBeNull();
      expect(adapted!.sections).toHaveLength(1);
      expect(adapted!.sections[0].rems[0].concept).toBe("Hémophilie A");
    });
  });

  describe("Session Builder (FSRS-6 + Mode Pré-Examen)", () => {
    it("priorise les cartes à forte importance + erreurs QCM en mode exam_cram et calcule exactement les stats", () => {
      const t0 = Date.now();
      const base = parseRemQuickInput(
        [
          "Notion mineure :: Détail complémentaire de contexte.",
          "Notion majeure :: Critère essentiel tombant chaque année.",
        ].join("\n"),
        { courseId: "c1", lessonTitle: "Cours 1", subject: "Droit", nodeName: "UE 1" }
      );
      const cards: RemFlashcardV3[] = [
        { ...base[0], id: "low-card", importance: 1 },
        {
          ...base[1],
          id: "high-card",
          importance: 5,
          kind: "qcm_error",
          content: { ...base[1].content, examTrap: "Piège classique" },
        },
      ];

      const stats = computeScopeStats(cards, t0);
      expect(stats.total).toBe(2);
      expect(stats.fresh).toBe(2);
      expect(stats.due).toBe(0);
      expect(stats.estimatedMinutes).toBeGreaterThanOrEqual(1);

      const cramIds = buildStudySession(cards, {
        size: 1,
        now: t0,
        scopeKey: "test-cram",
        mode: "exam_cram",
      });
      expect(cramIds).toEqual(["high-card"]);
    });
  });

  describe("Sécurité Backend, Migration SQL, Sync & Modularité Frontend", () => {
    it("déploie la migration SQL v3 (colonnes Rem/FSRS-6, nettoyage RLS, RPC soft_delete_flashcards_scope)", () => {
      const sqlPath = path.join(
        ROOT,
        "supabase",
        "migrations",
        "20261224230000_flashcards_v3_rem_universal.sql"
      );
      expect(fs.existsSync(sqlPath)).toBe(true);
      const sql = fs.readFileSync(sqlPath, "utf8");
      expect(sql).toContain("due_at            TIMESTAMPTZ");
      expect(sql).toContain("fsrs_state        JSONB");
      expect(sql).toContain("deleted_at        TIMESTAMPTZ");
      expect(sql).toContain("soft_delete_flashcards_scope");
      expect(sql).toContain("flashcards_owner_select");
      expect(sql).toContain("'flashcards'");
    });

    it("intègre le quota flashcards dans plan-utils.ts et sécurise generate-flashcards-openai (Rate-Limit, Ledger, Quality Gate, vrais HTTP status)", () => {
      const planUtils = fs.readFileSync(
        path.join(ROOT, "supabase", "functions", "_shared", "plan-utils.ts"),
        "utf8"
      );
      expect(planUtils).toContain('"flashcards"');
      expect(planUtils).toMatch(/flashcards:\s*\{\s*daily:\s*60,\s*monthly:\s*600\s*\}/);
      expect(planUtils).toMatch(/flashcards:\s*\{\s*daily:\s*150,\s*monthly:\s*1800\s*\}/);

      const edgeFn = fs.readFileSync(
        path.join(ROOT, "supabase", "functions", "generate-flashcards-openai", "index.ts"),
        "utf8"
      );
      expect(edgeFn).toContain("flashcards-v5-blueprint");
      expect(edgeFn).toContain("analyze_course_blueprint");
      expect(edgeFn).toContain("deduce_course_objectives");
      expect(edgeFn).toContain("mutate_qcm_errors");
      expect(edgeFn).toContain("generationTargets");
      expect(edgeFn).toContain("<COURSE_CONTENT>");
      expect(edgeFn).toContain("analyze_course_outline");
      expect(edgeFn).toContain("computePanoramicAllocation");
      expect(edgeFn).toContain("cloze_type");
      expect(edgeFn).toContain("versus_match");
      expect(edgeFn).toContain("token_builder");
      expect(edgeFn).toContain("triage_binary");
      expect(edgeFn).toContain("interactive_payload");
      expect(edgeFn).toContain("checkPersistentAiRateLimit");
      expect(edgeFn).toContain("reserveAiUnits");
      expect(edgeFn).toContain("finalizeAiUnits");
      expect(edgeFn).toContain("logPersistentAiRequest");
      expect(edgeFn).toContain("temperature: 0.2");
      expect(edgeFn).toContain("validateFlashcardUniversal");
      expect(edgeFn).toContain("compileFromRemSummary");
      expect(edgeFn).toContain("jsonResponse(req,");
      expect(edgeFn).toContain("callOpenRouterWithFallback");
      expect(edgeFn).not.toContain('"google/gemini-2.5-flash"');
      expect(edgeFn).not.toContain('.select("content, title, subject")');

      const v4SqlPath = path.join(
        ROOT,
        "supabase",
        "migrations",
        "20261225140000_flashcards_v4_interactive_modalities.sql"
      );
      expect(fs.existsSync(v4SqlPath)).toBe(true);
      const v4Sql = fs.readFileSync(v4SqlPath, "utf8");
      expect(v4Sql).toContain("interactive_payload");
      expect(v4Sql).toContain("'cloze_type'");
      expect(v4Sql).toContain("'versus_match'");
      expect(v4Sql).toContain("'token_builder'");
      expect(v4Sql).toContain("'triage_binary'");
    });

    it("supprime les contournements anonKey/mor-chat/regex dans aiGenerator.ts et les requêtes cassées category/deck dans syncEngine.ts", () => {
      const aiGen = fs.readFileSync(
        path.join(ROOT, "src", "lib", "flashcards", "aiGenerator.ts"),
        "utf8"
      );
      expect(aiGen).not.toContain("callGeminiAcademicEngine");
      expect(aiGen).not.toContain("generateLocalFlashcards");
      expect(aiGen).not.toContain("mor-chat");
      expect(aiGen).toContain("getEdgeAccessToken");
      expect(aiGen).toContain("FlashcardGenerationError");

      const syncSrc = fs.readFileSync(
        path.join(ROOT, "src", "lib", "syncEngine.ts"),
        "utf8"
      );
      expect(syncSrc).not.toContain('.ilike("category"');
      expect(syncSrc).not.toContain('.ilike("deck"');
      expect(syncSrc).toContain("soft_delete_flashcards_scope");
    });

    it("éclate Flashcards.tsx en composants modulaires v6 (LessonPackLibrary, CourseSourceHighlightSheet, ModalityFilterPopover, QuickGenerateVolumeModal, failedCardIds)", () => {
      for (const file of [
        "src/components/flashcards/CardRenderers.tsx",
        "src/components/flashcards/StudySessionPlayer.tsx",
        "src/components/flashcards/CardReviewGate.tsx",
        "src/components/flashcards/LessonPackLibrary.tsx",
        "src/components/flashcards/CourseSourceHighlightSheet.tsx",
        "src/components/flashcards/ModalityFilterPopover.tsx",
        "src/components/flashcards/QuickGenerateVolumeModal.tsx",
        "src/components/flashcards/FlashcardStudio.tsx",
      ]) {
        expect(fs.existsSync(path.join(ROOT, file))).toBe(true);
      }

      const playerSrc = fs.readFileSync(
        path.join(ROOT, "src", "components", "flashcards", "StudySessionPlayer.tsx"),
        "utf8"
      );
      expect(playerSrc).toContain("undoStack");
      expect(playerSrc).toContain("xpAwardedIds");
      expect(playerSrc).toContain("failedCardIds");
      expect(playerSrc).toContain("openInlineEditor");
      expect(playerSrc).toContain("advanceMasteryLoop");
      expect(playerSrc).toContain("resolveInherentRigor");

      const pageSrc = fs.readFileSync(
        path.join(ROOT, "src", "pages", "Flashcards.tsx"),
        "utf8"
      );
      expect(pageSrc).toContain("exportFlashcardsToPDF");
      expect(pageSrc).toContain("StudySessionPlayer");
      expect(pageSrc).toContain("CardReviewGate");
      expect(pageSrc).toContain("LessonPackLibrary");
      expect(pageSrc).toContain("QuickGenerateVolumeModal");
      expect(pageSrc).toContain("handleConfirmQuickGenerate");
      expect(pageSrc).not.toContain("RemTreeExplorer");
      expect(pageSrc).not.toContain("Par nœud");
      expect(pageSrc).not.toContain('.select("*")');
      expect(pageSrc.split(/\r?\n/).length).toBeLessThan(900);

      const studioSrc = fs.readFileSync(
        path.join(ROOT, "src", "components", "flashcards", "FlashcardStudio.tsx"),
        "utf8"
      );
      expect(studioSrc).not.toContain("Saisie RemNote");
      expect(studioSrc).not.toContain("Nœud de destination");
      expect(studioSrc).not.toContain("userTouchedCount");
      expect(studioSrc).not.toContain("transition-all");
      expect(studioSrc).toContain("ModalityFilterPopover");
      expect(studioSrc).toContain("enabledModalities");

      const edgeFn = fs.readFileSync(
        path.join(ROOT, "supabase", "functions", "generate-flashcards-openai", "index.ts"),
        "utf8"
      );
      expect(edgeFn).toContain("MAX_PASSES = 4");
      expect(edgeFn).toContain("frontSim >= 0.78 && backSim >= 0.72");
      expect(edgeFn).toContain("CONSIGNE D'APPROFONDISSEMENT INÉDIT");
      expect(edgeFn).toContain("acceptedPerSection");
      expect(edgeFn).toContain("checkInherentRigorGate");
      expect(edgeFn).toContain("buildParallelWorkerPlans");
      expect(edgeFn).toContain("repairAndExtractCardsJson");
      expect(edgeFn).not.toContain("difficultyTier");
    });

    it("classe chaque originMode dans le bon AngleBucket sans perte", () => {
      expect(resolveAngleBucket("relevance")).toBe("relevance");
      expect(resolveAngleBucket("rem_summary")).toBe("relevance");
      expect(resolveAngleBucket("objectives")).toBe("objectives");
      expect(resolveAngleBucket("annales")).toBe("annales");
      expect(resolveAngleBucket("qcm_error")).toBe("qcm_error");
      expect(resolveAngleBucket("manual")).toBe("manual");
      expect(Object.keys(ANGLE_META)).toEqual([
        "relevance",
        "objectives",
        "annales",
        "qcm_error",
        "manual",
      ]);
    });

    it("conserve 100 % des nouvelles cartes et intercale les cartes à revoir sans doublon", () => {
      const newIds = ["n1", "n2", "n3", "n4", "n5", "n6", "n7", "n8"];
      const failedIds = ["f1", "f2", "f1", "deleted-id", "n2"];
      const validIds = new Set([...newIds, "f1", "f2"]);

      const { sessionIds, reinjected } = interleaveReinjectedCards(newIds, failedIds, validIds);
      expect(reinjected).toEqual(["f1", "f2"]);
      expect(sessionIds).toHaveLength(10);
      expect(newIds.every((id) => sessionIds.includes(id))).toBe(true);
      expect(sessionIds.indexOf("f1")).toBe(3);
      expect(sessionIds.indexOf("f2")).toBe(6);
    });
  });

  describe("Flashcards v4 — Plan Adaptatif 4 Piliers, Verso Structuré & Modalités Actives", () => {
    it("segmente universellement un cours multi-discipline en piliers cohérents et estime le budget de cartes", () => {
      const sampleCourse = [
        "Objectifs pédagogiques :",
        "- Définir les principes fondamentaux de l'équilibre hydrique.",
        "- Distinguer les signes cliniques de gravité.",
        "",
        "1. Généralités et physiopathologie",
        "L'eau totale représente 60 % du poids corporel répartie entre le secteur intracellulaire et extracellulaire. La régulation repose sur l'ADH et le système rénine-angiotensine.",
        "",
        "2. Signes cliniques et diagnostic positif",
        "La déshydratation extracellulaire se manifeste par un pli cutané persistant, une hypotension orthostatique, une tachycardie et une hémoconcentration biologique.",
        "",
        "3. Évolution et complications graves",
        "En l'absence de correction rapide, un choc hypovolémique et une insuffisance rénale aiguë fonctionnelle puis organique peuvent survenir.",
        "",
        "4. Traitement et conduite à tenir",
        "La prise en charge repose sur un remplissage vasculaire par cristalloïdes isotoniques adapté à l'hémodynamique et à l'ionogramme sanguin.",
      ].join("\n");

      const outline = buildUniversalFallbackOutline(sampleCourse, "Troubles de l'hydratation");
      expect(outline.parts.length).toBeGreaterThanOrEqual(3);
      expect(outline.parts.length).toBeLessThanOrEqual(4);
      expect(outline.objectives.length).toBeGreaterThanOrEqual(2);
      expect(outline.totalRecommendedCards).toBeGreaterThanOrEqual(24);

      const fullBudget = computeSelectionCardBudget(outline.parts, []);
      expect(fullBudget.isFullCourse).toBe(true);
      expect(fullBudget.recommended).toBeGreaterThanOrEqual(8);

      const singleBudget = computeSelectionCardBudget(outline.parts, [outline.parts[0].partId]);
      expect(singleBudget.isFullCourse).toBe(false);
      expect(singleBudget.recommended).toBeLessThanOrEqual(fullBudget.recommended);

      const trapHint = angleHintForPart(outline.parts[0], "annales", outline.objectives);
      expect(trapHint.length).toBeGreaterThan(10);
    });

    it("structure un verso avec phrase d'attaque, items principaux et sous-puces indentées", () => {
      const structured = parseStructuredVerso("Prise en charge en 2 volets :", [
        {
          id: "i1",
          text: "Traitement symptomatique",
          subItems: ["Oxygénothérapie titrée", "Voie veineuse périphérique"],
        },
        {
          id: "i2",
          text: "Traitement étiologique",
          subItems: ["Antibiothérapie probabiliste précoce"],
        },
      ]);
      expect(structured.leadSummary).toBe("Prise en charge en 2 volets :");
      expect(structured.items).toHaveLength(2);
      expect(structured.items[0].subItems).toHaveLength(2);
      expect(structured.items[0].subItems[0].text).toBe("Oxygénothérapie titrée");

      // Fallback sur texte multi-lignes hérité
      const legacy = parseStructuredVerso(
        "Critères majeurs :\n- Fièvre > 38,5 °C\n  - Persistante > 48 h\n- Frissons intenses",
        []
      );
      expect(legacy.leadSummary).toBe("Critères majeurs :");
      expect(legacy.items).toHaveLength(2);
      expect(legacy.items[0].subItems[0].text).toBe("Persistante > 48 h");
    });

    it("tolère les accents et fautes mineures dans isFuzzyMatch tout en restant strict sur les chiffres", () => {
      expect(isFuzzyMatch("hemophilie a", "Hémophilie A")).toBe(true);
      expect(isFuzzyMatch("hémophile", "Hémophilie")).toBe(true);
      expect(isFuzzyMatch("Facteur 8", "Facteur VIII", ["Facteur 8"])).toBe(true);
      expect(isFuzzyMatch("13 g/dL", "13 g/dL")).toBe(true);
      // Les valeurs chiffrées ne doivent jamais être tolérées de façon approximative
      expect(isFuzzyMatch("12 g/dL", "13 g/dL")).toBe(false);
      expect(isFuzzyMatch("2 %", "5 %")).toBe(false);
      expect(isFuzzyMatch("", "Hémophilie")).toBe(false);
    });

    it("expose les 4 modalités interactives et le flux v4 dans InteractiveCardModalities, StudySessionPlayer et FlashcardStudio", () => {
      const interSrc = fs.readFileSync(
        path.join(ROOT, "src", "components", "flashcards", "InteractiveCardModalities.tsx"),
        "utf8"
      );
      expect(interSrc).toContain("ClozeTypePlayer");
      expect(interSrc).toContain("VersusMatchPlayer");
      expect(interSrc).toContain("TokenBuilderPlayer");
      expect(interSrc).toContain("TriageBinaryPlayer");
      expect(interSrc).toContain("CausalChainPlayer");
      expect(interSrc).toContain("MicroCasePlayer");

      const studioSrc = fs.readFileSync(
        path.join(ROOT, "src", "components", "flashcards", "FlashcardStudio.tsx"),
        "utf8"
      );
      expect(studioSrc).toContain("analyzeCourseBlueprint");
      expect(studioSrc).toContain("computeTrackMapForCourse");
      expect(studioSrc).toContain("deduceCourseObjectives");
      expect(studioSrc).toContain("parseStudentManualObjectives");
      expect(studioSrc).toContain("mutateQcmErrorsToActiveCards");
      expect(studioSrc).toContain("Parcours Intégral");
      expect(studioSrc).toContain("Radar de friction");
      expect(studioSrc).toContain("interactiveMix");
      expect(studioSrc).not.toContain("transition-all");
    });
  });

  describe("Flashcards v5 — CourseBlueprintV5, Objectifs honnêtes, Radar & Track 100 % dérivé", () => {
    it("construit un blueprint complet avec chapitres réels, objectifs explicites prof et lentilles de friction", () => {
      const course = [
        "Objectifs pédagogiques :",
        "- Définir l'hémophilie A et son mode de transmission liée à l'X.",
        "- Distinguer les formes cliniques sévère (< 1 %) et modérée (1 à 5 %).",
        "- Énoncer la conduite à tenir de première intention en urgence.",
        "",
        "I. Généralités et génétique",
        "L'hémophilie A est un déficit constitutionnel en facteur VIII à transmission récessive liée au chromosome X. Les femmes conductrices sont habituellement asymptomatiques.",
        "",
        "II. Formes cliniques et diagnostic différentiel",
        "La forme sévère correspond à un taux de facteur < 1 % avec hémarthroses spontanées. Contrairement à la maladie de Willebrand, le temps de saignement est normal.",
        "",
        "III. Traitement et contre-indications",
        "En première intention en urgence, perfuser un concentré de facteur VIII. Les injections intramusculaires et l'aspirine sont strictement contre-indiquées sauf exception absolue.",
      ].join("\n");

      const hash = computeBlueprintCourseHash("Hémophilie A", course);
      const { segments } = segmentCourseIntoChapters(course, "Hémophilie A");
      expect(segments.length).toBeGreaterThanOrEqual(3);

      const bp = buildLocalFallbackBlueprint(course, "Hémophilie A", hash);
      expect(bp.version).toBe(5);
      expect(bp.hasExplicitObjectives).toBe(true);
      expect(bp.objectives).toHaveLength(3);
      expect(bp.objectives.every((o) => o.source === "professor")).toBe(true);
      expect(bp.chapters.length).toBeGreaterThanOrEqual(3);

      const categories = bp.trapLenses.map((l) => l.category);
      expect(categories).toContain("duels");
      expect(categories).toContain("thresholds");
      expect(categories).toContain("exceptions");
      expect(categories).toContain("decisions");
      expect(bp.trapLenses.every((l) => l.previews.length > 0)).toBe(true);
    });

    it("n'invente JAMAIS de faux objectifs prof lorsqu'un cours n'a pas de bloc Objectifs explicite", () => {
      const courseNoObjectives = [
        "Chapitre 1 - Formation du contrat",
        "Le contrat se forme par la rencontre d'une offre ferme et précise et d'une acceptation pure et simple. Le silence ne vaut pas acceptation sauf exception légale.",
        "",
        "Chapitre 2 - Nullités et sanctions",
        "La nullité absolue protège l'intérêt général tandis que la nullité relative protège un intérêt privé. Contrairement à la résolution, elle opère rétroactivement.",
      ].join("\n");

      const hash = computeBlueprintCourseHash("Droit des contrats", courseNoObjectives);
      const bp = buildLocalFallbackBlueprint(courseNoObjectives, "Droit des contrats", hash);

      expect(bp.hasExplicitObjectives).toBe(false);
      expect(bp.objectives).toEqual([]);
      expect(bp.chapters.length).toBe(2);
    });

    it("ancre les objectifs manuels collés par l'étudiant sur les bons chapitres du cours", () => {
      const course = [
        "I. Architecture réseau TCP/IP",
        "Le protocole TCP assure un transport fiable en mode connecté avec poignée de main en trois temps et contrôle de congestion.",
        "",
        "II. Sécurité TLS et certificats",
        "TLS chiffre les échanges via un échange de clés asymétrique suivi d'un chiffrement symétrique AES-GCM authentifié par certificat X.509.",
      ].join("\n");

      const hash = computeBlueprintCourseHash("Réseaux", course);
      const bp = buildLocalFallbackBlueprint(course, "Réseaux", hash);
      const manual = parseStudentManualObjectives(
        "1. Expliquer le chiffrement TLS et les certificats X.509\n2. Décrire la poignée de main TCP",
        course,
        bp.chapters
      );

      expect(manual).toHaveLength(2);
      expect(manual[0].source).toBe("student_manual");
      expect(manual[0].matchedRanges.length).toBeGreaterThanOrEqual(1);
      // Le premier objectif (TLS) doit pointer sur le chapitre II
      const tlsRanges = matchObjectiveToCourseRanges(manual[0].label, course, bp.chapters);
      expect(tlsRanges[0].startChar).toBe(bp.chapters[1].startChar);
      // Le second objectif (TCP) doit pointer sur le chapitre I
      const tcpRanges = matchObjectiveToCourseRanges(manual[1].label, course, bp.chapters);
      expect(tcpRanges[0].startChar).toBe(bp.chapters[0].startChar);
    });

    it("calcule un Track 100 % dérivé (untouched -> in_progress -> covered) depuis les cartes réelles via trackKey / sectionId", () => {
      const base = parseRemQuickInput(
        [
          "Notion 1 :: Réponse 1",
          "Notion 2 :: Réponse 2",
          "Notion 3 :: Réponse 3",
          "Notion 4 :: Réponse 4",
          "Notion 5 :: Réponse 5",
        ].join("\n"),
        { courseId: "course-track", lessonTitle: "Cardiologie", subject: "Médecine", nodeName: "UE" }
      );

      const cards: RemFlashcardV3[] = [
        // 4 cartes sur ch:chap-1 (sur 4 recommandées -> 100 % -> covered)
        ...base.slice(0, 4).map((c, i) => ({
          ...c,
          id: `c-ch1-${i}`,
          status: i < 2 ? ("mastered" as const) : ("review" as const),
          anchor: { ...c.anchor, sectionId: "ch:chap-1", trackKey: "ch:chap-1" },
        })),
        // 1 carte sur obj:obj-1 (sur 4 recommandées -> 25 % -> in_progress)
        {
          ...base[4],
          id: "c-obj1-0",
          anchor: { ...base[4].anchor, sectionId: "obj:obj-1", trackKey: "obj:obj-1" },
        },
      ];

      const map = computeTrackMapForCourse(cards, "course-track", "Cardiologie", [
        { trackKey: "ch:chap-1", recommendedCards: 4 },
        { trackKey: "ch:chap-2", recommendedCards: 6 },
        { trackKey: "obj:obj-1", recommendedCards: 4 },
        { trackKey: "trap:duels", recommendedCards: 5 },
      ]);

      expect(map.get("ch:chap-1")).toMatchObject({
        createdCount: 4,
        masteredCount: 2,
        pct: 100,
        status: "covered",
      });
      expect(map.get("ch:chap-2")).toMatchObject({
        createdCount: 0,
        pct: 0,
        status: "untouched",
      });
      expect(map.get("obj:obj-1")).toMatchObject({
        createdCount: 1,
        pct: 25,
        status: "in_progress",
      });
      expect(map.get("trap:duels")).toMatchObject({
        createdCount: 0,
        status: "untouched",
      });
    });
  });
});
