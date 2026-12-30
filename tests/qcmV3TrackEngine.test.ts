import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applySentenceRigorAuditV3,
  buildDistinctSessionTitle,
  buildSegmentExtractionWindows,
  computeCycleCoverage,
  parseStructuredJsonResilient,
  planCycleBatchV3,
  sanitizeExhaustiveAtomsV3,
  type ExhaustiveAtomV3,
} from "../supabase/functions/_shared/qcm-v3-rigor-engine";
import type { CourseSegmentV2, NormalizedQuestionV2 } from "../supabase/functions/_shared/qcm-v2-core";
import { mapServerQuestionsPreservingIds, mapTrackSessionToQuizSeries } from "../src/lib/qcmTrackClient";
import { buildPartTrackViewModels } from "../src/hooks/useQcmTrackStore";
import type { CourseSourceItem } from "../src/types/quiz";
import type { CourseTrackOverview, QcmTrackSessionFull } from "../src/types/qcmTrack";

const ROOT = path.resolve(__dirname, "..");

function makeAtoms(count: number, segId = "seg_1"): ExhaustiveAtomV3[] {
  return Array.from({ length: count }, (_, i) => ({
    atomId: `${segId}_a${String(i + 1).padStart(3, "0")}`,
    segmentId: segId,
    role: i % 2 === 0 ? "definition_seuil" : "mecanisme_causal",
    elementType: i % 3 === 0 ? "table" : i % 3 === 1 ? "threshold_rule" : "prose",
    concept: `Concept ${i + 1}`,
    coreFact: `Fait atomique rigoureux numéro ${i + 1} concernant un mécanisme biologique vérifiable.`,
    criticalDetail: `Seuil exact < ${i + 10} %`,
    confusableWith: [`Notion proche ${i + 2}`],
    unitIndex: 15 + Math.floor(i / 2),
    pageOrSlideOrder: (15 + Math.floor(i / 2)) * 1000 + (i + 1),
    verbatimQuote: `Extrait littéral page ${15 + Math.floor(i / 2)}.`,
  }));
}

function makeNormalizedQ(overrides: Partial<NormalizedQuestionV2> = {}): NormalizedQuestionV2 {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    archetype: "election",
    mode: "entrainement",
    segmentId: "seg_1",
    atomIds: ["seg_1_a001"],
    cognitiveAngle: "differentiel_piege",
    stem: "Un patient présente une baisse isolée du taux de facteur VIII à 0,8 % avec TCA allongé et TP normal. Quel profil clinique caractérise cette sévérité ?",
    conceptTag: "Hémophilie sévère",
    options: [
      { letter: "A", text: "Hémarthroses spontanées récidivantes des grosses articulations", isCorrect: true, rationale: "Vrai pour taux < 1 %." },
      { letter: "B", text: "Saignements strictement provoqués lors d'une chirurgie lourde", isCorrect: false, rationale: "Correspond à la forme mineure." },
      { letter: "C", text: "Purpura pétéchial diffus prédominant aux membres inférieurs", isCorrect: false, rationale: "Signe d'hémostase primaire." },
      { letter: "D", text: "Allongement isolé du temps de Quick sans anomalie du TCA", isCorrect: false, rationale: "Voie exogène." },
      { letter: "E", text: "Transmission autosomique dominante à pénétrance complète", isCorrect: false, rationale: "Transmission liée à l'X." },
    ],
    correctLetters: ["A"],
    globalExplanation: "Une activité < 1 % définit l'hémophilie sévère exposant aux hémarthroses spontanées.",
    pedagogicalHint: "Reliez le seuil < 1 % au type d'hémorragie spontanée.",
    sourceAnchor: { segmentId: "seg_1", unitIndex: 15, unitLabel: "Page 15", exactQuote: "taux < 1 %" },
    rigorScore: 90,
    fingerprint: "fp_test_1",
    ...overrides,
  };
}

describe("Moteur QCM v3 — Multi-Couvertures, Exigence Inhérente & Track", () => {
  it("découpe une partie de 16 pages en fenêtres compactes de <= 4 unités sans perte", () => {
    const seg: CourseSegmentV2 = {
      segmentId: "seg_1",
      index: 0,
      title: "Définitions & épidémiologie",
      thematicSummary: "Fondamentaux",
      content: "Contenu",
      contentHash: "h_1",
      wordCount: 3200,
      sourceRange: { kind: "page", startUnit: 15, endUnit: 30 },
      recommendedInitialCount: 10,
    };
    const units = Array.from({ length: 16 }, (_, i) => ({
      unitIndex: 15 + i,
      kind: "page" as const,
      label: `Page ${15 + i}`,
      heading: `Section ${i + 1}`,
      text: "Texte académique détaillé sur la physiopathologie et les seuils cliniques. ".repeat(15),
      wordCount: 180,
    }));

    const windows = buildSegmentExtractionWindows(seg, units);
    expect(windows.length).toBeGreaterThanOrEqual(4);
    const covered = windows.flatMap((w) => w.unitIndices);
    expect(covered).toEqual(Array.from({ length: 16 }, (_, i) => 15 + i));
    for (const w of windows) {
      expect(w.unitIndices.length).toBeLessThanOrEqual(4);
    }
  });

  it("refuse d'afficher 100 % tant qu'un atome OU une unité reste non couvert (zéro fake 100 %)", () => {
    const atoms = makeAtoms(6); // units 15, 16, 17
    const partial = computeCycleCoverage({
      allAtoms: atoms,
      coveredAtomIds: atoms.slice(0, 5).map((a) => a.atomId),
      evaluableUnitIndices: [15, 16, 17],
      coveredUnitIndices: [15, 16, 17],
    });
    expect(partial.isFullyCovered).toBe(false);
    expect(partial.coveragePct).toBeLessThan(100);
    expect(partial.remainingAtomsCount).toBe(1);

    const missingUnit = computeCycleCoverage({
      allAtoms: atoms,
      coveredAtomIds: atoms.map((a) => a.atomId),
      evaluableUnitIndices: [15, 16, 17, 18],
      coveredUnitIndices: [15, 16, 17],
    });
    expect(missingUnit.isFullyCovered).toBe(false);
    expect(missingUnit.remainingUnitIndices).toEqual([18]);

    const complete = computeCycleCoverage({
      allAtoms: atoms,
      coveredAtomIds: atoms.map((a) => a.atomId),
      evaluableUnitIndices: [15, 16, 17],
      coveredUnitIndices: [15, 16, 17],
    });
    expect(complete.isFullyCovered).toBe(true);
    expect(complete.coveragePct).toBe(100);
  });

  it("planifie progressif / inversé / aléatoire et fait tourner les angles sur Cycle 2+", () => {
    const atoms = makeAtoms(8); // pages 15..18
    const prog = planCycleBatchV3({
      allAtoms: atoms,
      activeCoveredAtomIds: [],
      requestedCount: 4,
      archetypesSchedule: ["election", "censure", "complement_multiple", "groupage"],
      mode: "entrainement",
      cycleNumber: 1,
      traversalOrder: "progressive",
      ledger: [],
    });
    expect(prog[0].targetAtoms[0].unitIndex).toBe(15);

    const rev = planCycleBatchV3({
      allAtoms: atoms,
      activeCoveredAtomIds: [],
      requestedCount: 4,
      archetypesSchedule: ["election", "censure", "complement_multiple", "groupage"],
      mode: "entrainement",
      cycleNumber: 1,
      traversalOrder: "reverse",
      ledger: [],
    });
    expect(rev[0].targetAtoms[0].unitIndex).toBe(18);

    // Sur Cycle 2, l'angle déjà utilisé en Cycle 1 sur l'atome primaire doit être évité
    const usedAngle = prog[0].cognitiveAngle;
    const cycle2 = planCycleBatchV3({
      allAtoms: atoms,
      activeCoveredAtomIds: [],
      requestedCount: 4,
      archetypesSchedule: ["election", "censure", "complement_multiple", "groupage"],
      mode: "entrainement",
      cycleNumber: 2,
      traversalOrder: "progressive",
      ledger: [
        {
          fingerprint: "fp1",
          segmentId: "seg_1",
          atomIds: [prog[0].targetAtoms[0].atomId],
          archetype: "election",
          cognitiveAngle: usedAngle,
          signatureText: "sig1",
        },
      ],
    });
    expect(cycle2[0].cognitiveAngle).not.toBe(usedAngle);
    expect(cycle2[0].targetAtoms.length).toBeGreaterThanOrEqual(3);
  });

  it("bloque les amorces scolaires paresseuses et l'asymétrie forte dans applySentenceRigorAuditV3", () => {
    const atoms = makeAtoms(2);
    const lazyQ = makeNormalizedQ({
      stem: "Quelle est la définition de l'hémophilie A sévère selon le cours ?",
    });
    const auditLazy = applySentenceRigorAuditV3(
      lazyQ,
      { passed: true, score: 90, blockingReasons: [], warnings: [] },
      atoms
    );
    expect(auditLazy.passed).toBe(false);
    expect(auditLazy.blockingReasons.some((r) => /scolaire/i.test(r))).toBe(true);

    const asymQ = makeNormalizedQ({
      options: [
        {
          letter: "A",
          text: "Hémarthroses spontanées récidivantes des grosses articulations avec destruction cartilagineuse progressive et arthropathie chronique invalidante",
          isCorrect: true,
          rationale: "Trop long.",
        },
        { letter: "B", text: "Purpura simple", isCorrect: false, rationale: "Court." },
        { letter: "C", text: "TP allongé", isCorrect: false, rationale: "Court." },
        { letter: "D", text: "Anémie aiguë", isCorrect: false, rationale: "Court." },
        { letter: "E", text: "Fièvre isolée", isCorrect: false, rationale: "Court." },
      ],
    });
    const auditAsym = applySentenceRigorAuditV3(
      asymQ,
      { passed: true, score: 92, blockingReasons: [], warnings: [] },
      atoms
    );
    expect(auditAsym.passed).toBe(false);
    expect(auditAsym.blockingReasons.some((r) => /Asymétrie/i.test(r))).toBe(true);
  });

  it("génère des titres de sessions toujours distincts et sanitise elementType", () => {
    const sanitized = sanitizeExhaustiveAtomsV3("seg_1", 15, [
      {
        role: "definition_seuil",
        elementType: "invalid_type",
        concept: "Seuil Hb",
        coreFact: "Hémoglobine < 12 g/dL définit l'anémie chez la femme adulte.",
        unitIndex: 15,
      },
    ]);
    expect(sanitized).toHaveLength(1);
    expect(sanitized[0].elementType).toBe("threshold_rule");

    const q = makeNormalizedQ();
    const t1 = buildDistinctSessionTitle({
      sessionNumber: 1,
      cycleNumber: 1,
      questions: [q],
      unitIndices: [15, 16],
      sourceKind: "page",
      sessionKind: "inedite",
    });
    const t2 = buildDistinctSessionTitle({
      sessionNumber: 1,
      cycleNumber: 2,
      questions: [q],
      unitIndices: [15, 16],
      sourceKind: "page",
      sessionKind: "inedite",
      existingTitles: [t1],
    });
    expect(t1).toContain("S01");
    expect(t1).toContain("p. 15–16");
    expect(t2).not.toBe(t1);
    expect(t2).toContain("C2");
  });

  it("vérifie les contrats de câblage QCM v3 (handlers + generate-quiz + PartTrackRow + Track store + UI)", () => {
    const genQuizSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/generate-quiz/index.ts"),
      "utf8"
    );
    expect(genQuizSrc).toContain("handleQcmV3Action");
    expect(genQuizSrc).toContain("../_shared/qcm-v3-handlers.ts");

    const rowSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PartTrackRow.tsx"),
      "utf8"
    );
    expect(rowSrc).toContain("Couverture");
    expect(rowSrc).toContain("hiddenBadgesCount");
    expect(rowSrc).not.toContain("transition-all");
    expect(rowSrc).not.toContain("transition-[width]");

    const constructeurSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/ConstructeurQCM.tsx"),
      "utf8"
    );
    expect(constructeurSrc).toContain("useQcmTrackStore");
    expect(constructeurSrc).toContain("handleFinishSeriesWithTrack");
    expect(constructeurSrc).toContain("startNextCoverageCycle");

    // Préservation stricte des UUID serveur dans mapServerQuestionsPreservingIds + mapTrackSessionToQuizSeries
    const serverQ = makeNormalizedQ({ id: "22222222-2222-4222-8222-222222222222" });
    const mapped = mapServerQuestionsPreservingIds([serverQ], 0, "Hémophilie", 0, "health_sciences");
    expect(mapped).toHaveLength(1);
    expect(mapped[0].id).toBe("22222222-2222-4222-8222-222222222222");

    const course: CourseSourceItem = {
      id: "course_1",
      title: "Hémophilie",
      cleanRootName: "Hémophilie",
      content: "Contenu de cours complet.",
      sourceType: "library",
      wordCount: 1200,
      courseHash: "chash_1",
      chapters: [
        {
          id: "seg_1",
          segmentId: "seg_1",
          index: 0,
          title: "Définitions",
          content: "Contenu",
          wordCount: 600,
          factDensity: 12,
          maxQuestions: 200,
          sourceRange: { kind: "page", startUnit: 1, endUnit: 5 },
        },
      ],
    };

    const fullSess: QcmTrackSessionFull = {
      id: "33333333-3333-4333-8333-333333333333",
      track_id: "track_1",
      course_hash: "chash_1",
      segment_id: "seg_1",
      cycle_number: 2,
      session_number: 4,
      custom_title: "S04 · Hémophilie sévère (p. 1–5)",
      mode: "entrainement",
      session_kind: "inedite",
      target_atom_ids: ["seg_1_a001"],
      covered_unit_indices: [1, 2],
      injected_missed_count: 0,
      questions: [serverQ],
      user_answers: {},
      score_out_of_20: null,
      answered_count: 0,
      total_questions: 1,
      avg_rigor_score: 90,
      status: "in_progress",
      created_at: new Date().toISOString(),
      completed_at: null,
    };

    const series = mapTrackSessionToQuizSeries({
      session: fullSess,
      course,
      coverageBeforePct: 50,
      coverageAfterPct: 100,
      badgeUnlockedNow: true,
      pendingMissedCount: 2,
    });
    expect(series.trackSessionId).toBe(fullSess.id);
    expect(series.cycleNumber).toBe(2);
    expect(series.badgeUnlockedNow).toBe(true);
    expect(series.pendingMissedCount).toBe(2);
    expect(series.questions[0].id).toBe("22222222-2222-4222-8222-222222222222");

    const overview: CourseTrackOverview = {
      courseHash: "chash_1",
      tracks: [],
      cycles: [],
      sessions: [fullSess],
    };
    const vms = buildPartTrackViewModels(course, overview);
    expect(vms).toHaveLength(1);
    expect(vms[0].allSessionsCount).toBe(1);
    expect(vms[0].sessionsByCycle[2]).toHaveLength(1);
  });

  it("regroupe les diapositives courtes (<= 40 mots) en <= 2 fenêtres sans perdre d'unité", () => {
    const seg: CourseSegmentV2 = {
      segmentId: "seg_slides",
      index: 1,
      title: "Purpura, maladie de Willebrand et thrombopathies",
      thematicSummary: "Hémostase primaire",
      content: "Contenu",
      contentHash: "h_slides",
      wordCount: 550,
      sourceRange: { kind: "slide", startUnit: 13, endUnit: 26 },
      recommendedInitialCount: 10,
    };
    const shortSlides = Array.from({ length: 14 }, (_, i) => ({
      unitIndex: 13 + i,
      kind: "slide" as const,
      label: `Diapo ${13 + i}`,
      heading: `Slide ${i + 1}`,
      text: "Purpura thrombopénique : lésions ne s'effaçant pas à la vitropression, numération plaquettaire basse.",
      wordCount: 32,
    }));

    const windows = buildSegmentExtractionWindows(seg, shortSlides);
    expect(windows.length).toBeLessThanOrEqual(2);
    expect(windows.flatMap((w) => w.unitIndices)).toEqual(
      Array.from({ length: 14 }, (_, i) => 13 + i)
    );
  });

  it("répare les sauts de ligne bruts et récupère les QCM/atomes complets sur flux JSON tronqué", () => {
    // 1. Chaîne avec saut de ligne brut dans un rationale + bloc de code entourant le JSON
    const rawWithNewline =
      '```json\n{\n  "questions": [\n    {\n      "archetype": "censure",\n      "stem": "Ligne 1\nLigne 2",\n      "options": []\n    }\n  ]\n}\n```';
    const parsedNewline = parseStructuredJsonResilient<{ questions: Array<{ stem: string }> }>(
      rawWithNewline
    );
    expect(parsedNewline?.questions).toHaveLength(1);
    expect(parsedNewline?.questions[0].stem).toContain("Ligne 1");

    // 2. Flux tronqué au milieu du 2e QCM (cas exact observé sur OpenRouter 15:31:51)
    const truncatedQuestions = `{
  "questions": [
    {
      "archetype": "election",
      "conceptTag": "Purpura thrombopénique",
      "stem": "Un patient présente un purpura pétéchial diffus.",
      "options": [{"letter":"A","text":"Option A","isCorrect":true,"rationale":"OK"}]
    },
    {
      "archetype": "censure",
      "cognitiveAngle": "differentiel_piege",
      "atomIds": ["crs_1fcqjle_p2_ue6a6c_a008", "crs_1fcqjle_p2_ue6a6c_a009"],
      "stem": "Troncature brutale sans fermeture`;
    const salvagedQ = parseStructuredJsonResilient<{ questions: Array<{ archetype: string }> }>(
      truncatedQuestions
    );
    expect(salvagedQ?.questions).toHaveLength(1);
    expect(salvagedQ?.questions[0].archetype).toBe("election");

    // 3. Flux tronqué au milieu du 2e atome
    const truncatedAtoms = `{
  "atoms": [
    {
      "role": "definition_seuil",
      "concept": "Thrombopénie",
      "coreFact": "Plaquettes inférieures à 150 000 / mm3.",
      "unitIndex": 14
    },
    {
      "role": "mecanisme_causal",
      "concept": "Maladie de Willebrand tronquée`;
    const salvagedA = parseStructuredJsonResilient<{ atoms: Array<{ concept: string }> }>(
      truncatedAtoms
    );
    expect(salvagedA?.atoms).toHaveLength(1);
    expect(salvagedA?.atoms[0].concept).toBe("Thrombopénie");
  });

  it("protège qcm-tracks-v3 contre le WallClockTime 150s (HTTP 546) : OpenRouter direct, vagues parallèles <= 5 et budget temps", () => {
    const fnSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/qcm-tracks-v3/index.ts"),
      "utf8"
    );
    expect(fnSrc).toContain("callOpenRouterWithFallback");
    expect(fnSrc).toContain("parseStructuredJsonResilient");
    expect(fnSrc).not.toContain("sonnet-pool.ts");
    expect(fnSrc).not.toContain("callAI(");

    const handlersSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/qcm-v3-handlers.ts"),
      "utf8"
    );
    expect(handlersSrc).toContain("requestDeadlineMs");
    expect(handlersSrc).toMatch(/WAVE_SIZE\s*=\s*[345]/);
    expect(handlersSrc).toContain("Promise.all");
  });

  it("empêche toute boucle infinie de rendu dans SeriesLibraryView / useQcmTrackStore lors de l'hydratation Track", () => {
    const trackStoreSrc = fs.readFileSync(
      path.join(ROOT, "src/hooks/useQcmTrackStore.ts"),
      "utf8"
    );
    expect(trackStoreSrc).toContain("inFlightHashesRef");
    expect(trackStoreSrc).toContain("overviewsRef");

    const constructeurSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/ConstructeurQCM.tsx"),
      "utf8"
    );
    expect(constructeurSrc).toContain("onLoadCourseTrackOverview={trackStore.loadTrackOverview}");

    const librarySrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/SeriesLibraryView.tsx"),
      "utf8"
    );
    expect(librarySrc).toContain("requestedTrackHashesRef");
  });
});
