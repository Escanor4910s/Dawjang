// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../supabase/functions/_shared/plan-utils.ts", () => ({
  checkPersistentAiRateLimit: vi.fn(async () => true),
  finalizeAiUnits: vi.fn(async () => undefined),
  logPersistentAiRequest: vi.fn(async () => undefined),
  reserveAiUnits: vi.fn(async () => ({ allowed: true, remainingDay: 100, remainingMonth: 1000 })),
}));

vi.mock("@/hooks/useGamification", () => ({
  useGamification: () => ({ streakDays: 5 }),
}));

import * as qcmV2Core from "../supabase/functions/_shared/qcm-v2-core";
import * as qcmV3Rigor from "../supabase/functions/_shared/qcm-v3-rigor-engine";
import { handleQcmV3Action } from "../supabase/functions/_shared/qcm-v3-handlers";
import { QuestionCard } from "@/components/quiz/constructeur/QuestionCard";
import { PartTrackRow } from "@/components/quiz/constructeur/PartTrackRow";
import { PassationWorkspace } from "@/components/quiz/constructeur/PassationWorkspace";
import { buildPartTrackViewModels, useQcmTrackStore } from "@/hooks/useQcmTrackStore";
import * as qcmTrackClient from "@/lib/qcmTrackClient";
import type { CourseSourceItem, QuizQuestion, QuizSeriesSession } from "@/types/quiz";
import type { PartTrackViewModel, QcmPartTrackRecord, QcmTrackSessionFull } from "@/types/qcmTrack";

const ROOT = path.resolve(__dirname, "..");

const TEST_DOMAIN: qcmV2Core.DomainProfile = {
  adapterId: "health_sciences",
  disciplineLabel: "Hématologie clinique",
  evaluatorPersona: "Professeur agrégé d'hématologie",
  caseScenarioLabel: "Cas clinique",
  numericUnitHints: ["%", "g/dl"],
};

function makeExhaustiveAtom(idx: number, overrides: Partial<qcmV3Rigor.ExhaustiveAtomV3> = {}): qcmV3Rigor.ExhaustiveAtomV3 {
  return {
    atomId: `crs_test_p1_a${String(idx).padStart(3, "0")}`,
    segmentId: "crs_test_p1",
    role: "definition_seuil",
    elementType: "prose",
    concept: `Concept distinct numéro ${idx}`,
    coreFact: `Fait atomique précis numéro ${idx} vérifiable dans le polycopié universitaire.`,
    criticalDetail: `Seuil exact ${idx * 10} %`,
    confusableWith: [`Notion voisine ${idx}`],
    unitIndex: 10 + idx,
    pageOrSlideOrder: (10 + idx) * 1000 + idx,
    verbatimQuote: `Citation exacte page ${10 + idx}.`,
    ...overrides,
  };
}

function makeBaseQuestion(overrides: Partial<QuizQuestion> = {}): QuizQuestion {
  return {
    id: "q-base-1",
    index: 1,
    archetype: "election",
    cognitiveTier: "discernement",
    stem: "Un patient présente un TCA allongé avec TP normal et facteur VIII effondré.",
    conceptTag: "Hémophilie A",
    options: [
      { letter: "A", text: "Déficit en facteur VIII (crs_1fcqjle_p2_ue6a6c_a010)", rationale: "Exact selon [crs_1fcqjle_p2_ue6a6c_a010|prose|U12]." },
      { letter: "B", text: "Déficit en facteur VII isolé", rationale: "Allonge le TP." },
      { letter: "C", text: "Déficit en facteur XIII isolé", rationale: "TP et TCA normaux." },
      { letter: "D", text: "Thrombopénie périphérique auto-immune", rationale: "Hémostase primaire." },
      { letter: "E", text: "Hyperagrégabilité plaquettaire", rationale: "Sans rapport." },
    ],
    correctLetter: "A",
    correctLetters: ["A"],
    globalExplanation: "L'hémophilie A résulte d'un déficit en FVIII (crs_1fcqjle_p2_ue6a6c_a010) (U23).",
    sourceAnchor: {
      unitIndex: 23,
      pageOrSlide: "Unité 23",
      exactQuote: "Le facteur VIII est abaissé (crs_1fcqjle_p2_ue6a6c_a010).",
    },
    ...overrides,
  };
}

describe("Pack Correctif 1 — Sanitizer, RemNote Quality Gates, Hydratation & File 2-Orbs", () => {
  it("1A. stripInternalEngineTokens supprime IDs techniques (crs_, seg_, chash_, qv2_, U23) sans laisser de ponctuation orpheline", () => {
    const strip = (qcmV2Core as Record<string, unknown>).stripInternalEngineTokens as
      | ((s: string) => string)
      | undefined;
    expect(typeof strip).toBe("function");

    const dirty =
      "Le FVIII est abaissé (crs_1fcqjle_p2_ue6a6c_a010) et [seg_abc12_a003|threshold_rule|U14] ; voir chash_99a1b2 , qv2_8831aa (U23).";
    const cleaned = strip!(dirty);
    expect(cleaned).not.toMatch(/crs_|seg_|chash_|qv2_|U14|U23/i);
    expect(cleaned).not.toContain("()");
    expect(cleaned).not.toContain("[]");
    expect(cleaned).toContain("Le FVIII est abaissé");
  });

  it("1B. normalizeRawQuestionV2 nettoie tous les textes visibles et verrouille atomIds aux puces valides du slot", () => {
    const atom = makeExhaustiveAtom(1, { atomId: "crs_1fcqjle_p2_ue6a6c_a010" });
    const slot: qcmV2Core.PlannedQuestionSlot = {
      slotIndex: 0,
      archetype: "election",
      cognitiveAngle: "differentiel_piege",
      targetAtoms: [atom],
      passLevel: 1,
    };
    const vocab = new Set(["facteur", "willebrand", "hemophilie", "plaquettes", "coagulation", "thrombose"]);

    const res = qcmV2Core.normalizeRawQuestionV2({
      raw: {
        archetype: "election",
        atomIds: ["hallucinated_id_999"],
        conceptTag: "Hémophilie A (crs_1fcqjle_p2_ue6a6c_a010)",
        stem: "Avant de les examiner, interrogez-vous sur le TCA. Devant un TCA allongé (U23) (crs_1fcqjle_p2_ue6a6c_a010), quel déficit évoquer ?",
        options: [
          { letter: "A", text: "Déficit en facteur VIII (crs_1fcqjle_p2_ue6a6c_a010)", isCorrect: true, rationale: "Prouvé par [crs_1fcqjle_p2_ue6a6c_a010|prose|U11]." },
          { letter: "B", text: "Déficit isolé en facteur VII de coagulation", isCorrect: false, rationale: "Allonge le TP (U12)." },
          { letter: "C", text: "Déficit en facteur XIII de stabilisation", isCorrect: false, rationale: "TCA normal." },
          { letter: "D", text: "Thrombopénie par destruction des plaquettes", isCorrect: false, rationale: "Hémostase primaire." },
          { letter: "E", text: "Thrombose veineuse sur facteur Willebrand élevé", isCorrect: false, rationale: "Inverse." },
        ],
        globalExplanation: "Le facteur VIII appartient à la voie intrinsèque (crs_1fcqjle_p2_ue6a6c_a010).",
        pedagogicalHint: "Reliez le TCA isolément allongé à la voie intrinsèque (U23).",
        sourceAnchor: { unitIndex: 23, exactQuote: "Déficit en facteur VIII (crs_1fcqjle_p2_ue6a6c_a010)." },
      },
      mode: "entrainement",
      segmentId: "crs_test_p1",
      slot,
      seed: 1,
      courseVocabulary: vocab,
    });

    expect(res).not.toBeNull();
    const q = res!.question;
    // atomIds halluciné rejeté -> retombe sur l'ID réel du slot
    expect(q.atomIds).toEqual(["crs_1fcqjle_p2_ue6a6c_a010"]);
    expect(q.stem).not.toMatch(/crs_|U23|Avant de les examiner/i);
    expect(q.conceptTag).not.toContain("crs_");
    expect(q.globalExplanation).not.toContain("crs_");
    expect(q.pedagogicalHint).not.toContain("U23");
    expect(q.sourceAnchor?.exactQuote).not.toContain("crs_");
    expect(q.options.every((o) => !/crs_|U11|U12/.test(`${o.text} ${o.rationale}`))).toBe(true);
  });

  it("1C. auditWindowAtomsGateV3 et deduplicateExhaustiveAtomsV3 contrôlent quantité, tableaux/schémas/seuils et doublons", () => {
    const auditGate = (qcmV3Rigor as Record<string, unknown>).auditWindowAtomsGateV3 as
      | ((text: string, atoms: qcmV3Rigor.ExhaustiveAtomV3[]) => {
          passed: boolean;
          minExpected: number;
          actualCount: number;
          missingElements: string[];
        })
      | undefined;
    const dedupe = (qcmV3Rigor as Record<string, unknown>).deduplicateExhaustiveAtomsV3 as
      | ((atoms: qcmV3Rigor.ExhaustiveAtomV3[]) => qcmV3Rigor.ExhaustiveAtomV3[])
      | undefined;

    expect(typeof auditGate).toBe("function");
    expect(typeof dedupe).toBe("function");

    const richWindow = [
      "Tableau comparatif des formes d'hémophilie | Forme | Taux |",
      "Schéma de la cascade de coagulation intrinsèque et extrinsèque.",
      "Seuils critiques : < 1 %, 1 à 5 %, 5 à 40 %, dose 1 UI/kg, délai 12 heures, durée 14 jours.",
      "Détails physiopathologiques approfondis sur l'activation des facteurs de coagulation. ".repeat(70),
    ].join("\n");

    const poorReport = auditGate!(richWindow, [makeExhaustiveAtom(1, { elementType: "prose" })]);
    expect(poorReport.passed).toBe(false);
    expect(poorReport.missingElements.length).toBeGreaterThanOrEqual(3);

    const richAtoms = [
      ...Array.from({ length: 8 }, (_, i) => makeExhaustiveAtom(i + 1, { elementType: "prose" })),
      makeExhaustiveAtom(9, { elementType: "table" }),
      makeExhaustiveAtom(10, { elementType: "schema_figure" }),
      makeExhaustiveAtom(11, { elementType: "threshold_rule" }),
    ];
    const okReport = auditGate!(richWindow, richAtoms);
    expect(okReport.passed).toBe(true);
    expect(okReport.missingElements).toEqual([]);

    const dupA = makeExhaustiveAtom(1, {
      concept: "Hémophilie sévère",
      coreFact: "Le taux de facteur VIII est strictement inférieur à 1 % avec hémarthroses spontanées.",
    });
    const dupB = makeExhaustiveAtom(2, {
      concept: "Hémophilie sévère",
      coreFact: "Le taux de facteur VIII est strictement inférieur à 1 % avec hémarthroses spontanées.",
    });
    const distinct = makeExhaustiveAtom(3, {
      concept: "Maladie de Willebrand type 3",
      coreFact: "Déficit quasi complet en facteur Willebrand de transmission autosomique récessive.",
    });
    expect(dedupe!([dupA, dupB, distinct])).toHaveLength(2);
  });

  it("1D. buildInherentRigorPromptV3 interdit les IDs internes et applySentenceRigorAuditV3 bloque toute fuite résiduelle", () => {
    const atom = makeExhaustiveAtom(1);
    const { systemPrompt, userPrompt } = qcmV3Rigor.buildInherentRigorPromptV3({
      courseTitle: "Hémophilie",
      mode: "entrainement",
      domain: TEST_DOMAIN,
      segmentTitle: "Diagnostic",
      cycleNumber: 1,
      slots: [
        {
          slotIndex: 0,
          archetype: "groupage",
          cognitiveAngle: "differentiel_piege",
          targetAtoms: [atom],
          cycleNumber: 1,
        },
      ],
      distractorPool: [atom],
      excludedSignatures: [],
      caseIdPrefix: "case_1",
    });

    expect(systemPrompt).toMatch(/crs_\.\.\./);
    expect(userPrompt).toContain("max 16 mots");

    const leakyQ: qcmV2Core.NormalizedQuestionV2 = {
      id: "55555555-5555-4555-8555-555555555555",
      archetype: "election",
      mode: "entrainement",
      segmentId: "crs_test_p1",
      atomIds: [atom.atomId],
      cognitiveAngle: "differentiel_piege",
      stem: "Devant un TCA allongé isolément avec TP normal chez un garçon présentant des hémarthroses, quel bilan confirme le diagnostic ?",
      conceptTag: "Hémophilie A",
      options: [
        { letter: "A", text: "Dosage spécifique du facteur VIII plasmatique", isCorrect: true, rationale: "Exact." },
        { letter: "B", text: "Dosage spécifique du facteur VII plasmatique", isCorrect: false, rationale: "Faux." },
        { letter: "C", text: "Temps de saignement isolé au PFA-100", isCorrect: false, rationale: "Faux." },
        { letter: "D", text: "Dosage isolé du fibrinogène plasmatique", isCorrect: false, rationale: "Faux." },
        { letter: "E", text: "Numération des plaquettes sur tube citraté", isCorrect: false, rationale: "Faux." },
      ],
      correctLetters: ["A"],
      globalExplanation: "Confirmé par le dosage du FVIII (crs_1fcqjle_p2_ue6a6c_a010).",
      sourceAnchor: { unitIndex: 12, exactQuote: "Dosage du facteur VIII." },
      rigorScore: 90,
      fingerprint: "fp_leak_test",
    };

    const audit = qcmV3Rigor.applySentenceRigorAuditV3(
      leakyQ,
      { passed: true, score: 90, blockingReasons: [], warnings: [] },
      [atom]
    );
    expect(audit.passed).toBe(false);
    expect(audit.blockingReasons.some((r) => /identifiant|technique|id/i.test(r))).toBe(true);
  });

  it("1E. handleQcmV3Action gère get_all_tracks_summary_v3 (0 crédit) et qcmTrackClient appelle qcm-tracks-v3", async () => {
    const mockTableData: Record<string, unknown[]> = {
      qcm_course_manifests: [
        { id: "m1", course_id: "c1", course_title: "Hémophilie", course_hash: "chash_hemo", domain_profile: null },
      ],
      qcm_part_tracks: [
        { id: "t1", course_hash: "chash_hemo", segment_id: "seg_1", segment_index: 0, active_coverage_pct: 45 },
      ],
      qcm_part_coverage_cycles: [
        { id: "cy1", course_hash: "chash_hemo", segment_id: "seg_1", cycle_number: 1, status: "in_progress" },
      ],
      qcm_track_sessions: [
        { id: "s1", course_hash: "chash_hemo", segment_id: "seg_1", cycle_number: 1, session_number: 1 },
      ],
    };

    const makeChain = (table: string) => {
      const result = Promise.resolve({ data: mockTableData[table] || [], error: null });
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        limit: () => result,
        then: result.then.bind(result),
      };
      return chain;
    };

    const response = await handleQcmV3Action({
      supabaseUser: { from: (t: string) => makeChain(t) },
      userId: "user-1",
      plan: "pro",
      body: { action: "get_all_tracks_summary_v3" },
      json: (payload, status = 200) =>
        new Response(JSON.stringify(payload), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
      callStructuredJsonModel: vi.fn(),
      scheduleArchetypes: vi.fn(() => ["election"]),
      shufflePermutableOptions: (qs) => qs,
    });

    expect(response).not.toBeNull();
    expect(response!.status).toBe(200);
    const body = await response!.json();
    expect(body.ok).toBe(true);
    expect(body.manifests).toHaveLength(1);
    expect(body.tracks).toHaveLength(1);
    expect(body.cycles).toHaveLength(1);
    expect(body.sessions).toHaveLength(1);

    expect(typeof (qcmTrackClient as Record<string, unknown>).fetchAllTrackOverviewsV3).toBe("function");
    const clientSrc = fs.readFileSync(path.join(ROOT, "src/lib/qcmTrackClient.ts"), "utf8");
    expect(clientSrc).toContain("get_all_tracks_summary_v3");
    expect(clientSrc).toContain("QCM_TRACKS_FUNCTION");
  });

  it("1F. useQcmTrackStore : file 2-orbs sérialisée sur même série, spinners isolés et jauge optimiste instantanée", async () => {
    vi.restoreAllMocks();
    const fetchAllSpy = vi
      .spyOn(qcmTrackClient as { fetchAllTrackOverviewsV3: () => Promise<unknown> }, "fetchAllTrackOverviewsV3")
      .mockResolvedValue({
        manifests: [{ courseId: "c1", courseTitle: "Hémophilie", courseHash: "chash_hemo" }],
        overviewsByHash: {},
      });
    vi.spyOn(qcmTrackClient, "fetchCourseTrackOverviewV3").mockResolvedValue(null);

    let resolveFirst!: (val: qcmTrackClient.GenerateTrackSessionV3Result) => void;
    let resolveSecond!: (val: qcmTrackClient.GenerateTrackSessionV3Result) => void;
    let callCount = 0;

    const makeTrack = (pct: number): QcmPartTrackRecord => ({
      id: "tr_1",
      user_id: "u1",
      course_hash: "chash_hemo",
      segment_id: "seg_1",
      segment_index: 0,
      part_title: "Définitions",
      start_unit: 1,
      end_unit: 5,
      source_kind: "slide",
      total_atoms: 10,
      total_units: 5,
      evaluable_unit_indices: [1, 2, 3, 4, 5],
      active_cycle_number: 1,
      traversal_order: "progressive",
      active_covered_atom_ids: Array.from({ length: Math.round(pct / 10) }, (_, i) => `a${i}`),
      active_covered_unit_indices: [1, 2],
      active_coverage_pct: pct,
      active_cycle_completed: pct === 100,
      completed_cycles_count: pct === 100 ? 1 : 0,
      mastered_atom_ids: [],
      failed_atom_ids: [],
      failed_question_snapshots: [],
      next_session_seq: 2,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const makeSession = (id: string, qId: string): QcmTrackSessionFull => ({
      id,
      track_id: "tr_1",
      course_hash: "chash_hemo",
      segment_id: "seg_1",
      cycle_number: 1,
      session_number: 1,
      custom_title: "S01 · Hémophilie",
      mode: "entrainement",
      session_kind: "inedite",
      target_atom_ids: ["a0"],
      covered_unit_indices: [1],
      injected_missed_count: 0,
      questions: [
        {
          id: qId,
          archetype: "election",
          mode: "entrainement",
          segmentId: "seg_1",
          atomIds: ["a0"],
          cognitiveAngle: "differentiel_piege",
          stem: "Question serveur unique",
          conceptTag: "Hémophilie",
          options: [
            { letter: "A", text: "Opt A", isCorrect: true, rationale: "OK" },
            { letter: "B", text: "Opt B", isCorrect: false, rationale: "Non" },
            { letter: "C", text: "Opt C", isCorrect: false, rationale: "Non" },
            { letter: "D", text: "Opt D", isCorrect: false, rationale: "Non" },
            { letter: "E", text: "Opt E", isCorrect: false, rationale: "Non" },
          ],
          correctLetters: ["A"],
          globalExplanation: "Explication claire.",
          sourceAnchor: { unitIndex: 2, exactQuote: "Citation." },
          rigorScore: 88,
          fingerprint: `fp_${qId}`,
        },
      ],
      user_answers: {},
      score_out_of_20: null,
      answered_count: 0,
      total_questions: 1,
      avg_rigor_score: 88,
      status: "in_progress",
      created_at: new Date().toISOString(),
      completed_at: null,
    });

    const genSpy = vi.spyOn(qcmTrackClient, "generateTrackSessionV3").mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        return new Promise((r) => {
          resolveFirst = r;
        });
      }
      return new Promise((r) => {
        resolveSecond = r;
      });
    });

    const baseSeries: QuizSeriesSession = {
      id: "sess_1",
      trackSessionId: "sess_1",
      segmentId: "seg_1",
      courseHash: "chash_hemo",
      courseRootTitle: "Hémophilie",
      seriesNumber: 1,
      displayTitle: "S01 · Hémophilie",
      createdAt: "10:00",
      archetypes: ["election"],
      cognitiveTier: "discernement",
      questions: [makeBaseQuestion({ id: "q-existing" })],
      userAnswers: {},
      examTimeLimitSec: null,
      isFacultyExamPreset: false,
      trainingChapterIndex: 0,
    };

    const course: CourseSourceItem = {
      id: "c1",
      title: "Hémophilie",
      cleanRootName: "Hémophilie",
      content: "Contenu complet sur l'hémophilie.",
      sourceType: "library",
      wordCount: 800,
      courseHash: "chash_hemo",
      chapters: [
        {
          id: "local_ch_0",
          segmentId: "seg_1",
          index: 0,
          title: "Définitions",
          content: "Contenu",
          wordCount: 800,
          factDensity: 10,
          maxQuestions: 200,
          sourceRange: { kind: "slide", startUnit: 1, endUnit: 5 },
        },
      ],
    };

    let currentList: QuizSeriesSession[] = [baseSeries];
    const seriesListRef = { current: currentList };
    const setSeriesList: React.Dispatch<React.SetStateAction<QuizSeriesSession[]>> = (updater) => {
      currentList = typeof updater === "function" ? updater(currentList) : updater;
      seriesListRef.current = currentList;
    };
    const onHydrated = vi.fn();

    const { result } = renderHook(() =>
      useQcmTrackStore({
        seriesListRef,
        setSeriesList,
        openSeriesInPassation: vi.fn(),
        onManifestCourseHashesHydrated: onHydrated,
      })
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchAllSpy).toHaveBeenCalledTimes(1);
    expect(onHydrated).toHaveBeenCalledWith([
      { courseId: "c1", courseTitle: "Hémophilie", courseHash: "chash_hemo" },
    ]);

    // Lancer +10 QCM -> seul append:sess_1:10 tourne, +5 reste activé (2e orb autorisé), next-part est désactivé sans tourner
    let p1!: Promise<number>;
    let p2!: Promise<number>;
    let p3!: Promise<number>;
    act(() => {
      p1 = result.current.appendToTrackSession({
        series: baseSeries,
        course,
        count: 10,
        triggerKey: "append:sess_1:10",
      });
    });

    expect(result.current.isTriggerSpinning("append:sess_1:10")).toBe(true);
    expect(result.current.isTriggerSpinning("append:sess_1:5")).toBe(false);
    expect(result.current.isTriggerDisabled("append:sess_1:5", true)).toBe(false);
    expect(result.current.isTriggerSpinning("next-part:sess_1")).toBe(false);
    expect(result.current.isTriggerDisabled("next-part:sess_1", false)).toBe(true);

    // Enfiler un 2e orb (+5 QCM) sur la même série : ne démarre PAS tant que le 1er n'est pas fini
    act(() => {
      p2 = result.current.appendToTrackSession({
        series: baseSeries,
        course,
        count: 5,
        triggerKey: "append:sess_1:5",
      });
    });

    expect(genSpy).toHaveBeenCalledTimes(1);
    expect(result.current.activeJobs).toHaveLength(2);
    expect(result.current.isQueueAtCapacity).toBe(true);

    // Un 3e orb doit être refusé proprement (capacité max = 2)
    await act(async () => {
      p3 = result.current.appendToTrackSession({
        series: baseSeries,
        course,
        count: 5,
        triggerKey: "append:sess_1:extra",
      });
      expect(await p3).toBe(0);
    });

    // Résolution du 1er orb -> mise à jour optimiste immédiate de la jauge à 40% + déclenchement du 2e orb
    await act(async () => {
      const s1 = makeSession("sess_1", "q-added-1");
      resolveFirst({
        session: s1,
        track: makeTrack(40),
        badgeUnlockedNow: false,
        pendingMissedCount: 0,
        questions: s1.questions,
      });
      await p1;
    });

    expect(result.current.overviewsByHash["chash_hemo"]?.tracks[0].active_coverage_pct).toBe(40);
    expect(currentList[0].questions.map((q) => q.id)).toEqual(["q-existing", "q-added-1"]);
    expect(genSpy).toHaveBeenCalledTimes(2);

    // Résolution du 2e orb -> fusionne sur le fresh seriesListRef sans écraser q-added-1 + jauge à 70%
    await act(async () => {
      const s2 = makeSession("sess_1", "q-added-2");
      resolveSecond({
        session: s2,
        track: makeTrack(70),
        badgeUnlockedNow: false,
        pendingMissedCount: 0,
        questions: s2.questions,
      });
      await p2;
    });

    expect(result.current.overviewsByHash["chash_hemo"]?.tracks[0].active_coverage_pct).toBe(70);
    expect(currentList[0].questions.map((q) => q.id)).toEqual([
      "q-existing",
      "q-added-1",
      "q-added-2",
    ]);
    expect(result.current.activeJobs).toHaveLength(0);

    // Fallback trackByIndex dans buildPartTrackViewModels quand segmentId local diffère
    const vms = buildPartTrackViewModels(
      {
        ...course,
        chapters: [{ ...course.chapters![0], segmentId: undefined, id: "local_only_id" }],
      },
      result.current.overviewsByHash["chash_hemo"]
    );
    expect(vms[0].coveragePct).toBe(70);
    expect(vms[0].segmentId).toBe("seg_1");
  });
});

describe("Pack Correctif 2 — 7 Layouts Signature Anti-AI Slop & Isolation des Spinners", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    cleanup();
  });

  it("2A. Groupage : scratchpad interactif V/F -> surlignage grille 5 col., zéro ID leak et zéro rationale répétitif", () => {
    const groupQ = makeBaseQuestion({
      archetype: "groupage",
      stem: "Quatre assertions concernant la maladie de Willebrand sont proposées. Avant de les examiner, interrogez-vous sur la transmission. 1. Type 1 dominant 2. Type 3 récessif 3. PFA allongé 4. FVIII normal (crs_1fcqjle_p2_ue6a6c_a010)",
      groupageStatements: [
        { numeral: "1", num: 1, text: "Le type 1 est autosomique dominant (crs_1fcqjle_p2_ue6a6c_a010).", isTrue: true },
        { numeral: "2", num: 2, text: "Le type 3 est autosomique récessif.", isTrue: false },
        { numeral: "3", num: 3, text: "Le PFA-100 est allongé.", isTrue: true },
        { numeral: "4", num: 4, text: "Le FVIII est toujours normal.", isTrue: false },
      ],
      options: [
        { letter: "A", text: "1, 2 et 3 sont exactes", rationale: "Ne correspond pas aux propositions vraies ([1, 3])." },
        { letter: "B", text: "1 et 3 sont exactes", rationale: "Combinaison exacte (B)." },
        { letter: "C", text: "2 et 4 sont exactes", rationale: "Ne correspond pas aux propositions vraies ([1, 3])." },
        { letter: "D", text: "4 seule est exacte", rationale: "Ne correspond pas aux propositions vraies ([1, 3])." },
        { letter: "E", text: "Autre combinaison", rationale: "Ne correspond pas aux propositions vraies ([1, 3])." },
      ],
      correctLetter: "B",
      correctLetters: ["B"],
    });

    const onPick = vi.fn();
    render(
      <QuestionCard
        question={groupQ}
        questionIndex={0}
        totalQuestions={5}
        examMode={false}
        isCompetitionLevel={false}
        isLocked={false}
        hintRevealed={false}
        onFocusCard={vi.fn()}
        onPickOption={onPick}
        onToggleStrike={vi.fn()}
        onHoverOptionRef={vi.fn()}
        onRevealHint={vi.fn()}
        onValidate={vi.fn()}
        onRetry={vi.fn()}
        onLogErrorCause={vi.fn()}
      />
    );

    // Stem propre : ni coaching, ni assertions dupliquées, ni IDs techniques
    const heading = screen.getByRole("heading", { level: 3 });
    expect(heading.textContent).not.toMatch(/crs_|Avant de les examiner|1\. Type 1/i);

    // Grille optique 5 colonnes
    expect(screen.getByText("1 · 2 · 3")).toBeTruthy();
    expect(screen.getByText("1 · 3")).toBeTruthy();
    expect(screen.getByText("2 · 4")).toBeTruthy();

    // Scratchpad V / F interactif : marquer 1=V, 2=F, 3=V, 4=F suggère B (border-dashed)
    const scratchBtns = screen.getAllByTitle(/Brouillon/i);
    expect(scratchBtns).toHaveLength(4);
    fireEvent.click(scratchBtns[0]); // 1 -> V
    fireEvent.click(scratchBtns[1]); // 2 -> V
    fireEvent.click(scratchBtns[1]); // 2 -> F
    fireEvent.click(scratchBtns[2]); // 3 -> V
    fireEvent.click(scratchBtns[3]); // 4 -> V
    fireEvent.click(scratchBtns[3]); // 4 -> F

    const btnB = screen.getByText("1 · 3").closest("button")!;
    expect(btnB.className).toContain("border-dashed");
    fireEvent.click(btnB);
    expect(onPick).toHaveBeenCalledWith("B");
  });

  it("2B. Jumelage (pont causal + 5 symboles), Association (surlignage croisé), Censure (tampon Faux), QRM & Combo ×N", () => {
    // Jumelage
    const jumQ = makeBaseQuestion({
      archetype: "jumelage",
      jumelageData: {
        statementOne: "Le FVIII est abaissé dans la maladie de Willebrand",
        connector: "PARCE QUE",
        statementTwo: "Le vWF transporte et stabilise le FVIII circulant.",
      },
    });
    const { unmount: unmountJum } = render(
      <QuestionCard
        question={jumQ}
        questionIndex={0}
        totalQuestions={5}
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
    expect(screen.getByText("Proposition 1")).toBeTruthy();
    expect(screen.getByText("PARCE QUE")).toBeTruthy();
    expect(screen.getByText("Proposition 2")).toBeTruthy();
    expect(screen.getByText("V → V")).toBeTruthy();
    expect(screen.getByText("V ↮ V")).toBeTruthy();
    expect(screen.getByText("F · F")).toBeTruthy();
    unmountJum();

    // Association avec surlignage croisé
    const assocQ = makeBaseQuestion({
      archetype: "association",
      matchingColumns: {
        leftColumnTitle: "Pathologies (1–5)",
        rightColumnTitle: "Mécanismes (A–E)",
        leftItems: [
          { id: "1", text: "Hémophilie A" },
          { id: "2", text: "Hémophilie B" },
        ],
        rightItems: [
          { id: "A", text: "Déficit en FIX" },
          { id: "B", text: "Déficit en FVIII" },
        ],
      },
      options: [
        { letter: "A", text: "1-B · 2-A", rationale: "OK" },
        { letter: "B", text: "1-A · 2-B", rationale: "Non" },
        { letter: "C", text: "1-A · 2-A", rationale: "Non" },
        { letter: "D", text: "1-B · 2-B", rationale: "Non" },
        { letter: "E", text: "Autre", rationale: "Non" },
      ],
    });
    const { unmount: unmountAssoc } = render(
      <QuestionCard
        question={assocQ}
        questionIndex={1}
        totalQuestions={5}
        answer={{ picked: "A", pickedLetters: ["A"], validated: false }}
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
    expect(screen.getByText("→ B")).toBeTruthy();
    expect(screen.getByText("→ A")).toBeTruthy();
    unmountAssoc();

    // Censure : tampon "Faux" + bouton "Censurer cette proposition"
    const censureQ = makeBaseQuestion({ archetype: "censure" });
    const { unmount: unmountCens } = render(
      <QuestionCard
        question={censureQ}
        questionIndex={2}
        totalQuestions={5}
        answer={{ picked: "B", pickedLetters: ["B"], validated: false }}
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
    expect(screen.getByText("Repérez l'unique fausse")).toBeTruthy();
    expect(screen.getByText("Faux")).toBeTruthy();
    expect(screen.getByText("Censurer cette proposition")).toBeTruthy();
    unmountCens();

    // QRM + Combo ×3 + nettoyage défensif dans explication
    const qrmQ = makeBaseQuestion({
      archetype: "complement_multiple",
      correctLetters: ["A", "B"],
    });
    render(
      <QuestionCard
        question={qrmQ}
        questionIndex={3}
        totalQuestions={5}
        answer={{
          picked: "A",
          pickedLetters: ["A", "B"],
          validated: true,
          isCorrect: true,
          discordanceScore: 1,
        }}
        currentStreak={3}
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
    expect(screen.getByText("×3")).toBeTruthy();
    expect(document.body.textContent).not.toContain("crs_1fcqjle_p2_ue6a6c_a010");
    expect(document.body.textContent).not.toContain("(U23)");
  });

  it("2C. Isolation des spinners sur PartTrackRow et PassationWorkspace (zéro spinner en cascade)", () => {
    const partVm: PartTrackViewModel = {
      segmentId: "seg_1",
      segmentIndex: 0,
      partTitle: "Définitions",
      sourceKind: "slide",
      startUnit: 1,
      endUnit: 5,
      track: null,
      activeCycleNumber: 1,
      traversalOrder: "progressive",
      coveragePct: 40,
      coveredAtomsCount: 4,
      totalAtomsCount: 10,
      coveredUnitsCount: 2,
      totalUnitsCount: 5,
      isActiveCycleCompleted: false,
      completedCyclesCount: 0,
      pendingMissedCount: 0,
      cycles: [],
      sessionsByCycle: {},
      allSessionsCount: 0,
    };

    const { container: rowCalm } = render(
      <PartTrackRow
        part={partVm}
        isSpinning={false}
        isDisabled={true}
        onGenerateSession={vi.fn()}
        onStartNextCycle={vi.fn()}
        onOpenSession={vi.fn()}
        onRenameSession={vi.fn().mockResolvedValue(true)}
        onDeleteSession={vi.fn().mockResolvedValue(true)}
      />
    );
    const genBtn = screen.getByRole("button", { name: /Générer des quiz/i });
    expect((genBtn as HTMLButtonElement).disabled).toBe(true);
    expect(rowCalm.querySelector(".animate-spin")).toBeNull();

    // PassationWorkspace : +10 tourne, +5 reste actif (2e orb), Partie 2/2 désactivée sans tourner
    const series: QuizSeriesSession = {
      id: "ser_spin_1",
      courseRootTitle: "Hémophilie",
      seriesNumber: 1,
      displayTitle: "S01 · Hémophilie",
      createdAt: "10:00",
      archetypes: ["election"],
      cognitiveTier: "discernement",
      questions: [makeBaseQuestion()],
      userAnswers: {},
      examTimeLimitSec: null,
      isFacultyExamPreset: false,
      trainingChapterIndex: 0,
    };
    const course: CourseSourceItem = {
      id: "c1",
      title: "Hémophilie",
      cleanRootName: "Hémophilie",
      content: "Contenu complet sur les troubles de l'hémostase et la coagulation plasmatique.".repeat(3),
      sourceType: "library",
      wordCount: 300,
    };
    const chapters = [
      { id: "ch1", index: 0, title: "Partie 1", content: "x", wordCount: 150, factDensity: 5, maxQuestions: 200 },
      { id: "ch2", index: 1, title: "Partie 2", content: "y", wordCount: 150, factDensity: 5, maxQuestions: 200 },
    ];

    render(
      <PassationWorkspace
        series={series}
        sourceCourse={course}
        sourceChapters={chapters}
        examMode={false}
        examSecondsLeft={null}
        focusedQuestionIndex={0}
        passationLayout="list"
        showDebrief={false}
        struckOptions={{}}
        revealedHints={{}}
        isGenerating={true}
        isTriggerSpinning={(k) => k === "append:ser_spin_1:10"}
        isTriggerDisabled={(k, allowSecondOrb) =>
          k === "append:ser_spin_1:10" || !allowSecondOrb
        }
        isExportingPdf={false}
        onFocusIndexChange={vi.fn()}
        onLayoutChange={vi.fn()}
        onToggleExamMode={vi.fn()}
        onPickOption={vi.fn()}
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

    const btn5 = screen.getByRole("button", { name: /\+5 QCM|Ajouter 5 QCM/i });
    const btn10 = screen.getByRole("button", { name: /\+10 QCM|Ajouter 10 QCM/i });
    const btnNext = screen.getByRole("button", { name: /Partie 2\/2/i });

    expect((btn10 as HTMLButtonElement).disabled).toBe(true);
    expect(btn10.querySelector(".animate-spin")).not.toBeNull();
    expect((btn5 as HTMLButtonElement).disabled).toBe(false);
    expect(btn5.querySelector(".animate-spin")).toBeNull();
    expect((btnNext as HTMLButtonElement).disabled).toBe(true);
    expect(btnNext.querySelector(".animate-spin")).toBeNull();
  });

  it("2D. Qualité Tailwind v3 & Craft Floor : zéro /12 invalide, zéro transition-all et zéro barre latérale sur carte arrondie dans QuestionCard.tsx", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/QuestionCard.tsx"),
      "utf8"
    );
    expect(src).not.toMatch(/\/12\b/);
    expect(src).not.toContain("transition-all");
    expect(src).not.toContain("w-[3px]");
  });
});

describe("Revue finale — Régression Critical #1-#5 & Important #6-#10", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    cleanup();
  });

  it("R1 & R3 (Critical #1, #5). Réponse serveur périmée n'écrase pas la jauge optimiste et append préserve les réponses concurrentes", async () => {
    vi.spyOn(qcmTrackClient, "fetchAllTrackOverviewsV3").mockResolvedValue(null);

    let resolveStaleRefresh!: (val: { courseHash: string; tracks: QcmPartTrackRecord[]; cycles: []; sessions: [] }) => void;
    let refreshCalls = 0;
    vi.spyOn(qcmTrackClient, "fetchCourseTrackOverviewV3").mockImplementation(() => {
      refreshCalls++;
      if (refreshCalls === 1) {
        return new Promise((r) => {
          resolveStaleRefresh = r;
        });
      }
      return Promise.resolve(null);
    });

    const mkTrack = (pct: number): QcmPartTrackRecord => ({
      id: "tr_race",
      user_id: "u1",
      course_hash: "chash_race",
      segment_id: "seg_race",
      segment_index: 0,
      part_title: "Coagulation",
      start_unit: 1,
      end_unit: 5,
      source_kind: "page",
      total_atoms: 10,
      total_units: 5,
      evaluable_unit_indices: [1, 2, 3, 4, 5],
      active_cycle_number: 1,
      traversal_order: "progressive",
      active_covered_atom_ids: Array.from({ length: Math.round(pct / 10) }, (_, i) => `a${i}`),
      active_covered_unit_indices: [1],
      active_coverage_pct: pct,
      active_cycle_completed: pct === 100,
      completed_cycles_count: 0,
      mastered_atom_ids: [],
      failed_atom_ids: [],
      failed_question_snapshots: [],
      next_session_seq: 2,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const mkSess = (qId: string): QcmTrackSessionFull => ({
      id: "sess_race",
      track_id: "tr_race",
      course_hash: "chash_race",
      segment_id: "seg_race",
      cycle_number: 1,
      session_number: 1,
      custom_title: "S01 · Coagulation",
      mode: "entrainement",
      session_kind: "inedite",
      target_atom_ids: ["a0"],
      covered_unit_indices: [1],
      injected_missed_count: 0,
      questions: [
        {
          id: qId,
          archetype: "election",
          mode: "entrainement",
          segmentId: "seg_race",
          atomIds: ["a0"],
          cognitiveAngle: "differentiel_piege",
          stem: "Question serveur race",
          conceptTag: "Coagulation",
          options: [
            { letter: "A", text: "Opt A", isCorrect: true, rationale: "OK" },
            { letter: "B", text: "Opt B", isCorrect: false, rationale: "Non" },
            { letter: "C", text: "Opt C", isCorrect: false, rationale: "Non" },
            { letter: "D", text: "Opt D", isCorrect: false, rationale: "Non" },
            { letter: "E", text: "Opt E", isCorrect: false, rationale: "Non" },
          ],
          correctLetters: ["A"],
          globalExplanation: "Explication.",
          sourceAnchor: { unitIndex: 1, exactQuote: "Citation." },
          rigorScore: 85,
          fingerprint: `fp_${qId}`,
        },
      ],
      user_answers: {},
      score_out_of_20: null,
      answered_count: 0,
      total_questions: 1,
      avg_rigor_score: 85,
      status: "in_progress",
      created_at: new Date().toISOString(),
      completed_at: null,
    });

    let callNum = 0;
    let resolveSecondAppend!: (val: qcmTrackClient.GenerateTrackSessionV3Result) => void;
    vi.spyOn(qcmTrackClient, "generateTrackSessionV3").mockImplementation(() => {
      callNum++;
      if (callNum === 1) {
        const s1 = mkSess("q-new-1");
        return Promise.resolve({
          session: s1,
          track: mkTrack(40),
          badgeUnlockedNow: false,
          pendingMissedCount: 0,
          questions: s1.questions,
        });
      }
      return new Promise((r) => {
        resolveSecondAppend = r;
      });
    });

    const baseSeries: QuizSeriesSession = {
      id: "sess_race",
      trackSessionId: "sess_race",
      segmentId: "seg_race",
      courseHash: "chash_race",
      courseRootTitle: "Coagulation",
      seriesNumber: 1,
      displayTitle: "S01 · Coagulation",
      createdAt: "10:00",
      archetypes: ["election"],
      cognitiveTier: "discernement",
      questions: [makeBaseQuestion({ id: "q-orig" })],
      userAnswers: {},
      examTimeLimitSec: null,
      isFacultyExamPreset: false,
      trainingChapterIndex: 0,
    };
    const course: CourseSourceItem = {
      id: "c_race",
      title: "Coagulation",
      cleanRootName: "Coagulation",
      content: "Contenu.",
      sourceType: "library",
      wordCount: 500,
      courseHash: "chash_race",
      chapters: [
        {
          id: "seg_race",
          segmentId: "seg_race",
          index: 0,
          title: "Coagulation",
          content: "Contenu",
          wordCount: 500,
          factDensity: 10,
          maxQuestions: 200,
          sourceRange: { kind: "page", startUnit: 1, endUnit: 5 },
        },
      ],
    };

    // Simule un state React où l'utilisateur valide q-orig AVANT que seriesListRef ne soit resynchronisé
    let stateList: QuizSeriesSession[] = [baseSeries];
    const staleRef = { current: [baseSeries] };
    const setSeriesList: React.Dispatch<React.SetStateAction<QuizSeriesSession[]>> = (updater) => {
      stateList = typeof updater === "function" ? updater(stateList) : updater;
    };

    const { result } = renderHook(() =>
      useQcmTrackStore({
        seriesListRef: staleRef,
        setSeriesList,
        openSeriesInPassation: vi.fn(),
      })
    );

    // 1er append (optimiste 40% + déclenche refresh R1 qui reste en vol)
    await act(async () => {
      await result.current.appendToTrackSession({
        series: baseSeries,
        course,
        count: 5,
        triggerKey: "append:sess_race:5",
      });
    });
    expect(result.current.overviewsByHash["chash_race"]?.tracks[0].active_coverage_pct).toBe(40);

    // Simule l'utilisateur qui valide q-orig dans le state React pendant que le 2e append tourne
    stateList = stateList.map((s) => ({
      ...s,
      userAnswers: { "q-orig": { picked: "A", pickedLetters: ["A"], validated: true, isCorrect: true } },
    }));

    // 2e append résout à 70%
    let p2!: Promise<number>;
    act(() => {
      p2 = result.current.appendToTrackSession({
        series: baseSeries,
        course,
        count: 10,
        triggerKey: "append:sess_race:10",
      });
    });
    await act(async () => {
      const s2 = mkSess("q-new-2");
      resolveSecondAppend({
        session: s2,
        track: mkTrack(70),
        badgeUnlockedNow: false,
        pendingMissedCount: 0,
        questions: s2.questions,
      });
      await p2;
    });

    expect(result.current.overviewsByHash["chash_race"]?.tracks[0].active_coverage_pct).toBe(70);
    // La réponse concurrente de l'utilisateur sur q-orig NE DOIT PAS avoir été écrasée !
    expect(stateList[0].userAnswers?.["q-orig"]?.validated).toBe(true);
    expect(stateList[0].questions.map((q) => q.id)).toContain("q-new-1");
    expect(stateList[0].questions.map((q) => q.id)).toContain("q-new-2");

    // Maintenant R1 (périmé à 40%) arrive tardivement -> NE DOIT PAS faire reculer la jauge à 40% !
    await act(async () => {
      resolveStaleRefresh({
        courseHash: "chash_race",
        tracks: [mkTrack(40)],
        cycles: [],
        sessions: [],
      });
      await Promise.resolve();
    });
    expect(result.current.overviewsByHash["chash_race"]?.tracks[0].active_coverage_pct).toBe(70);
  });

  it("R2 (Critical #2). Double-clic rapide sur startNextCoverageCycle ne saute pas de cycle", async () => {
    vi.spyOn(qcmTrackClient, "fetchAllTrackOverviewsV3").mockResolvedValue(null);
    vi.spyOn(qcmTrackClient, "fetchCourseTrackOverviewV3").mockResolvedValue(null);

    let resolveCycle!: (val: { track: QcmPartTrackRecord; activeCycle: never }) => void;
    const cycleSpy = vi.spyOn(qcmTrackClient, "startNextCoverageCycleV3").mockImplementation(
      () =>
        new Promise((r) => {
          resolveCycle = r;
        })
    );

    const course: CourseSourceItem = {
      id: "c_cy",
      title: "Hémophilie",
      cleanRootName: "Hémophilie",
      content: "Contenu",
      sourceType: "library",
      wordCount: 500,
      courseHash: "chash_cy",
      chapters: [
        {
          id: "seg_cy",
          segmentId: "seg_cy",
          index: 0,
          title: "Partie 1",
          content: "Contenu",
          wordCount: 500,
          factDensity: 10,
          maxQuestions: 200,
          sourceRange: { kind: "page", startUnit: 1, endUnit: 5 },
        },
      ],
    };

    const { result } = renderHook(() =>
      useQcmTrackStore({
        seriesListRef: { current: [] },
        setSeriesList: vi.fn(),
        openSeriesInPassation: vi.fn(),
      })
    );

    let first!: Promise<QuizSeriesSession | null>;
    let second!: Promise<QuizSeriesSession | null>;
    act(() => {
      first = result.current.startNextCoverageCycle({
        course,
        chapterIndex: 0,
        traversalOrder: "progressive",
        triggerKey: "part:seg_cy",
      });
      second = result.current.startNextCoverageCycle({
        course,
        chapterIndex: 0,
        traversalOrder: "progressive",
        triggerKey: "part:seg_cy",
      });
    });

    // Pendant l'appel, le bouton est immédiatement en train de tourner et le 2e clic est ignoré
    expect(result.current.isTriggerSpinning("part:seg_cy")).toBe(true);
    await act(async () => {
      await Promise.resolve();
    });
    expect(cycleSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveCycle({
        track: {
          id: "tr_cy",
          user_id: "u1",
          course_hash: "chash_cy",
          segment_id: "seg_cy",
          segment_index: 0,
          part_title: "Partie 1",
          start_unit: 1,
          end_unit: 5,
          source_kind: "page",
          total_atoms: 10,
          total_units: 5,
          evaluable_unit_indices: [1, 2, 3, 4, 5],
          active_cycle_number: 2,
          traversal_order: "progressive",
          active_covered_atom_ids: [],
          active_covered_unit_indices: [],
          active_coverage_pct: 0,
          active_cycle_completed: false,
          completed_cycles_count: 1,
          mastered_atom_ids: [],
          failed_atom_ids: [],
          failed_question_snapshots: [],
          next_session_seq: 2,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        activeCycle: {} as never,
      });
      await Promise.all([first, second]);
    });
    expect(cycleSpy).toHaveBeenCalledTimes(1);
    expect(result.current.isTriggerSpinning("part:seg_cy")).toBe(false);
  });

  it("R4 (Critical #3 & #4). Cloud hydration préserve les champs Track v3 et handleContinueSeries route Track v3", () => {
    const seriesStoreSrc = fs.readFileSync(
      path.join(ROOT, "src/hooks/useQcmSeriesStore.ts"),
      "utf8"
    );
    expect(seriesStoreSrc).toContain("trackSessionId: payload.trackSessionId");
    expect(seriesStoreSrc).toContain("segmentId: payload.segmentId");
    expect(seriesStoreSrc).toContain("courseHash: payload.courseHash");

    const constructeurSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/ConstructeurQCM.tsx"),
      "utf8"
    );
    // handleContinueSeries doit router vers trackStore quand workspaceSeries.trackSessionId existe
    const continueIdx = constructeurSrc.indexOf("const handleContinueSeries = useCallback");
    const continueSlice = constructeurSrc.slice(continueIdx, continueIdx + 1800);
    expect(continueSlice).toContain("trackStore.appendToTrackSession");
    expect(continueSlice).toContain("trackStore.launchTrackSession");
  });

  it("R5 (Important #6). Gate RemNote ignore 'tableau clinique'/'courbe thermique', rattrape un vrai tableau manquant et ne cache pas une extraction tronquée", () => {
    const medicalProse = [
      "Le tableau clinique associe une fièvre en plateau avec courbe thermique oscillante.",
      "Ce signe figure parmi les manifestations classiques décrites par le professeur.",
      "La physiopathologie repose sur l'activation endothéliale progressive sans tableau de données. ".repeat(14),
    ].join("\n");

    const proseAtoms = Array.from({ length: 6 }, (_, i) =>
      makeExhaustiveAtom(i + 1, { elementType: "prose" })
    );
    const report = qcmV3Rigor.auditWindowAtomsGateV3(medicalProse, proseAtoms);
    expect(report.passed).toBe(true);
    expect(report.missingElements).toEqual([]);

    const handlersSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/qcm-v3-handlers.ts"),
      "utf8"
    );
    expect(handlersSrc).toContain("gate.missingElements.length > 0");
    expect(handlersSrc).toContain("extractionIncomplete");
  });

  it("R6 (Important #7). Sanitizer préserve (U1)/(U12) en biologie, ne coupe pas 'stade 1. ... stade 2.' et nettoie '(voir crs_...)' + chap_", () => {
    // 1. Préservation des snRNA (U1), (U2), (U12) dans un texte de biologie / épissage
    const rnaText = "L'épissage des introns fait intervenir les snRNP (U1), (U2) et (U12) du spliceosome.";
    const cleanedRna = qcmV2Core.stripInternalEngineTokens(rnaText);
    expect(cleanedRna).toContain("(U1)");
    expect(cleanedRna).toContain("(U2)");
    expect(cleanedRna).toContain("(U12)");

    // 2. Suppression propre de "(voir crs_abc_a001)" et "chap_9912ab" sans laisser "(voir )"
    const leaky = "La coagulation dépend du FVIII (voir crs_1fcqjle_p2_ue6a6c_a010) et chap_9912ab [U23].";
    const cleanedLeaky = qcmV2Core.stripInternalEngineTokens(leaky);
    expect(cleanedLeaky).not.toMatch(/crs_|chap_|U23|voir\s*\)/i);
    expect(cleanedLeaky).not.toContain("()");

    // 3. Ne tronque pas une prose clinique "Au stade 1. La fièvre... au stade 2. L'ictère"
    const clinicalGroupage =
      "À propos de l'évolution au stade 1. La fièvre est constante avant le stade 2. L'ictère apparaît ensuite.";
    const cleanedStem = qcmV2Core.sanitizeStemArtifacts(clinicalGroupage, "groupage");
    expect(cleanedStem).toContain("stade 1");
    expect(cleanedStem).toContain("stade 2");
  });

  it("R7 (Important #8, #9, #10). Flèches clavier respectent radiogroup, Association gère ':'/'->'/'—', et hydrateAllTrackOverviews retente si auth tardive", async () => {
    // #8 PassationWorkspace ignore ArrowRight/ArrowLeft dans radiogroup
    const passationSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PassationWorkspace.tsx"),
      "utf8"
    );
    expect(passationSrc).toContain('target?.closest(\'[role="radiogroup"]\')');

    // #10 Association cross-highlight sur séparateurs "1:B · 2->A"
    const assocColon = makeBaseQuestion({
      archetype: "association",
      matchingColumns: {
        leftColumnTitle: "Pathologies",
        rightColumnTitle: "Mécanismes",
        leftItems: [
          { id: "1", text: "Hémophilie A" },
          { id: "2", text: "Hémophilie B" },
        ],
        rightItems: [
          { id: "A", text: "Déficit FIX" },
          { id: "B", text: "Déficit FVIII" },
        ],
      },
      options: [
        { letter: "A", text: "1:B · 2->A", rationale: "OK" },
        { letter: "B", text: "1:A · 2->B", rationale: "Non" },
        { letter: "C", text: "1:A · 2->A", rationale: "Non" },
        { letter: "D", text: "1:B · 2->B", rationale: "Non" },
        { letter: "E", text: "Autre", rationale: "Non" },
      ],
    });
    render(
      <QuestionCard
        question={assocColon}
        questionIndex={0}
        totalQuestions={2}
        answer={{ picked: "A", pickedLetters: ["A"], validated: false }}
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
    expect(screen.getByText("→ B")).toBeTruthy();
    expect(screen.getByText("→ A")).toBeTruthy();

    // #9 hydrateAllTrackOverviews ne fige pas hydratedAllRef quand fetch retourne null
    const trackStoreSrc = fs.readFileSync(
      path.join(ROOT, "src/hooks/useQcmTrackStore.ts"),
      "utf8"
    );
    expect(trackStoreSrc).toContain("onAuthStateChange");
  });
});
