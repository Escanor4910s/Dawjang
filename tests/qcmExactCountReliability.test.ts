// tests/qcmExactCountReliability.test.ts
// Suite TDD reproduisant la sous-livraison QCM (5 -> 4, 7 -> <7, 10 -> 2 ou 4)
// et vérifiant le contrôle d'exigence sans fausse sévérité ni compromis structurel.

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("../supabase/functions/_shared/plan-utils.ts", () => ({
  checkPersistentAiRateLimit: vi.fn(async () => true),
  reserveAiUnits: vi.fn(async () => ({ allowed: true, remainingDay: 100, remainingMonth: 1000 })),
  finalizeAiUnits: vi.fn(async () => undefined),
  logPersistentAiRequest: vi.fn(async () => undefined),
}));

import {
  evaluateQuestionRigor,
  normalizeRawQuestionV2,
  type NormalizedQuestionV2,
  type QcmModeV2,
  type QuestionArchetypeV2,
} from "../supabase/functions/_shared/qcm-v2-core";
import {
  applySentenceRigorAuditV3,
  type ExhaustiveAtomV3,
} from "../supabase/functions/_shared/qcm-v3-rigor-engine";
import { handleQcmV3Action } from "../supabase/functions/_shared/qcm-v3-handlers";
import * as llmModule from "../supabase/functions/_shared/llm";

const ROOT = path.resolve(__dirname, "..");

function makeAtoms(count: number, segId = "seg_hemo"): ExhaustiveAtomV3[] {
  const topics = [
    "Hémophilie A sévère",
    "Hémophilie B modérée",
    "Maladie de Willebrand type 1",
    "Maladie de Willebrand type 2B",
    "Thrombopénie immunologique",
    "Purpura rhumatoïde vasculaire",
    "Thrombopathie de Glanzmann",
    "Syndrome de Bernard-Soulier",
    "Syndrome des plaquettes grises",
    "Déficit en facteur XIII",
    "Temps de saignement et PFA-100",
    "Temps de céphaline activée isolé",
    "Formule substitutive facteur VIII",
    "Formule substitutive facteur IX",
    "Anticorps inhibiteurs anti-FVIII",
    "Signes de gravité hémorragique",
  ];
  return Array.from({ length: count }, (_, i) => {
    const concept = topics[i % topics.length];
    return {
      atomId: `${segId}_a${String(i + 1).padStart(3, "0")}`,
      segmentId: segId,
      role: i % 2 === 0 ? "definition_seuil" : "mecanisme_causal",
      elementType: i % 3 === 0 ? "threshold_rule" : "prose",
      concept,
      coreFact: `${concept} : mécanisme physiopathologique spécifique numéro ${i + 1} avec seuil biologique précis de ${(i + 1) * 5} %.`,
      criticalDetail: `Seuil exact ${(i + 1) * 5} %`,
      confusableWith: [topics[(i + 1) % topics.length]],
      unitIndex: 1 + Math.floor(i / 2),
      pageOrSlideOrder: (1 + Math.floor(i / 2)) * 1000 + i + 1,
      verbatimQuote: `Extrait littéral du cours sur ${concept} (page ${1 + Math.floor(i / 2)}).`,
    };
  });
}

function makeValidRawElection(idx: number, atomId: string): Record<string, unknown> {
  const uniqueAnchors = [
    "hémarthrose récidivante du genou droit",
    "purpura pétéchial diffus des membres inférieurs",
    "épistaxis bilatérale résistante au méchage",
    "ecchymoses spontanées extensives du tronc",
    "hémorragie rétinienne au fond d'œil urgent",
    "bulles hémorragiques endobuccales sévères",
    "saignement retardé après avulsion dentaire",
    "hématome compressif du muscle psoas",
    "déficit quantitatif partiel en facteur Willebrand",
    "thrombopénie périphérique par destruction immune",
    "allongement isolé du temps de céphaline activée",
    "correction du TCA par adjonction de plasma témoin",
    "agrégation plaquettaire abolie à la ristocétine",
    "macrothrombocytopénie avec absence de glycoprotéine",
    "déficit congénital en stabilisation de fibrine",
    "élévation du rendement après perfusion de facteur",
    "syndrome hémorragique cutanéomuqueux familial",
    "hématurie macroscopique sous effort modéré",
  ];
  const anchor = uniqueAnchors[idx % uniqueAnchors.length];
  return {
    archetype: "election",
    cognitiveAngle: idx % 2 === 0 ? "differentiel_piege" : "application_seuil",
    atomIds: [atomId],
    conceptTag: `Concept clinique #${idx + 1}`,
    stem: `Devant un tableau évocateur de ${anchor} observé au bilan d'hémostase (cas clinique #${idx + 1}), quelle anomalie biologique confirme le mécanisme principal ?`,
    options: [
      {
        letter: "A",
        text: `Anomalie spécifique de ${anchor} confirmée par dosage biologique ciblé`,
        isCorrect: true,
        rationale: "Correspond exactement au mécanisme décrit dans le cours.",
      },
      {
        letter: "B",
        text: "Allongement isolé du temps de Quick par déficit acquis en vitamine K",
        isCorrect: false,
        rationale: "Concerne la voie exogène et non ce mécanisme.",
      },
      {
        letter: "C",
        text: "Hyperplaquettose réactionnelle secondaire à une carence martiale chronique",
        isCorrect: false,
        rationale: "Ne rend pas compte de ce profil hémorragique.",
      },
      {
        letter: "D",
        text: "Déficit héréditaire isolé en facteur XII asymptomatique sur le plan clinique",
        isCorrect: false,
        rationale: "Le déficit en facteur XII ne fait pas saigner.",
      },
      {
        letter: "E",
        text: "Élévation isolée du fibrinogène plasmatique au cours d'un syndrome inflammatoire",
        isCorrect: false,
        rationale: "Syndrome inflammatoire non hémorragique.",
      },
    ],
    globalExplanation: `Le tableau de ${anchor} traduit un déficit ciblé de l'hémostase confirmé par dosage spécifique du facteur impliqué.`,
    pedagogicalHint: "Reliez le type clinique de saignement au versant de l'hémostase atteint.",
    sourceAnchor: {
      unitIndex: 1 + (idx % 6),
      unitLabel: `Page ${1 + (idx % 6)}`,
      exactQuote: `Extrait littéral du cours sur l'hémostase (page ${1 + (idx % 6)}).`,
    },
  };
}

function makeSoftWarningRawElection(idx: number, atomId: string): Record<string, unknown> {
  // Structurellement 100% valide (0 motif bloquant), mais cumule 2 warnings doux
  // (explication courte -10 + fuite lexicale -12 => score 78 base, ou gabarit similaire -10 => score 68 < 76)
  const base = makeValidRawElection(idx, atomId);
  const opts = base.options as Array<{ letter: string; text: string; isCorrect: boolean; rationale: string }>;
  // Force un gabarit lexical proche entre D et E (-10) + explication globale courte (-10) + écart longueur léger 1.42 (-10) => score 70, 0 blockingReasons
  opts[0].text =
    "Anomalie spécifique confirmée par dosage biologique ciblé de l'hémostase primaire et coagulante";
  opts[1].text = "Déficit acquis isolé du temps de Quick plasmatique";
  opts[2].text = "Hyperplaquettose réactionnelle par carence martiale";
  opts[3].text = "Déficit congénital isolé en facteur XII asymptomatique plasmatique";
  opts[4].text = "Déficit congénital isolé en facteur XI asymptomatique plasmatique";
  return {
    ...base,
    globalExplanation: "Profil biologique confirmé.", // < 24 car -> warning -10 (pas bloquant)
  };
}

function makeBroken4StmtGroupage(atomId: string): Record<string, unknown> {
  return {
    archetype: "groupage",
    atomIds: [atomId],
    conceptTag: "Groupage incomplet",
    stem: "À propos de l'hémophilie A :",
    groupageStatements: [
      { num: 1, text: "Le taux de facteur VIII est abaissé.", isTrue: true },
      { num: 2, text: "Le TCA est classiquement allongé.", isTrue: true },
      { num: 3, text: "La transmission est liée au chromosome X.", isTrue: true },
      { num: 4, text: "Le temps de Quick est toujours allongé.", isTrue: false },
    ],
    globalExplanation: "Seules les assertions 1, 2 et 3 sont vraies.",
  };
}

function makeBlockingLazyElection(idx: number, atomId: string): Record<string, unknown> {
  const base = makeValidRawElection(idx, atomId);
  return {
    ...base,
    stem: "Quelle est la définition de l'hémophilie sévère selon le cours ?",
  };
}

function createMockSupabase(atoms: ExhaustiveAtomV3[]) {
  const segContent = atoms.map((a) => `${a.concept} ${a.coreFact} ${a.verbatimQuote}`).join("\n");
  const segRow = {
    segment_id: "seg_hemo",
    segment_index: 0,
    course_hash: "chash_hemo",
    title: "Pathologies de l'hémostase",
    thematic_summary: "Hémophilie, Willebrand, thrombopénies et thrombopathies",
    content: segContent,
    content_hash: "shash_hemo",
    word_count: 1500,
    source_kind: "page",
    start_unit: 1,
    end_unit: 8,
    recommended_initial_count: 10,
    atoms,
    qcm_course_manifests: {
      course_title: "Pathologies de l'hémostase",
      course_hash: "chash_hemo",
      domain_profile: {
        adapterId: "health_sciences",
        disciplineLabel: "Hématologie clinique",
        caseScenarioLabel: "Cas clinique",
        evaluatorPersona: "Professeur agrégé d'hématologie",
        numericUnitHints: ["%", "g/dl"],
      },
      units: Array.from({ length: 8 }, (_, u) => ({
        unitIndex: u + 1,
        kind: "page",
        label: `Page ${u + 1}`,
        heading: `Page ${u + 1}`,
        text: segContent.slice(0, 600),
        wordCount: 120,
      })),
    },
  };

  let trackRow: Record<string, unknown> = {
    id: "trk_hemo_1",
    user_id: "user_test_1",
    course_hash: "chash_hemo",
    segment_id: "seg_hemo",
    segment_index: 0,
    part_title: "Pathologies de l'hémostase",
    start_unit: 1,
    end_unit: 8,
    source_kind: "page",
    total_atoms: atoms.length,
    total_units: 8,
    evaluable_unit_indices: [1, 2, 3, 4, 5, 6, 7, 8],
    active_cycle_number: 1,
    traversal_order: "progressive",
    active_covered_atom_ids: [],
    active_covered_unit_indices: [],
    active_coverage_pct: 0,
    active_cycle_completed: false,
    completed_cycles_count: 0,
    next_session_seq: 1,
    failed_question_snapshots: [],
  };

  let insertedSession: Record<string, unknown> | null = null;

  const makeChain = (table: string) => {
    let op: "select" | "insert" | "update" | "upsert" = "select";
    let payload: unknown = null;
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      limit: () => chain,
      not: () => chain,
      insert: (data: unknown) => {
        op = "insert";
        payload = data;
        if (table === "qcm_track_sessions") {
          insertedSession = { id: "sess_test_1", ...(data as Record<string, unknown>) };
        }
        return chain;
      },
      update: (data: unknown) => {
        op = "update";
        payload = data;
        if (table === "qcm_part_tracks") {
          trackRow = { ...trackRow, ...(data as Record<string, unknown>) };
        }
        return chain;
      },
      upsert: (data: unknown) => {
        op = "upsert";
        payload = data;
        return Promise.resolve({ data: payload, error: null });
      },
      maybeSingle: () => {
        if (table === "qcm_course_segments") return Promise.resolve({ data: segRow, error: null });
        if (table === "qcm_part_tracks") return Promise.resolve({ data: trackRow, error: null });
        return Promise.resolve({ data: null, error: null });
      },
      single: () => {
        if (table === "qcm_track_sessions" && op === "insert") {
          return Promise.resolve({ data: insertedSession, error: null });
        }
        if (table === "qcm_part_tracks") {
          return Promise.resolve({ data: trackRow, error: null });
        }
        return Promise.resolve({ data: insertedSession || trackRow, error: null });
      },
      then: (resolve: (val: unknown) => void) => {
        if (table === "qcm_v2_ledger") return resolve({ data: [], error: null });
        if (table === "qcm_track_sessions") return resolve({ data: [], count: 1, error: null });
        return resolve({ data: [], error: null });
      },
    };
    return chain;
  };

  return {
    from: (table: string) => makeChain(table),
    getInsertedSession: () => insertedSession,
  };
}

const simpleSchedule = ({ count }: { count: number; mode: QcmModeV2 }): QuestionArchetypeV2[] =>
  Array.from({ length: count }, () => "election" as QuestionArchetypeV2);

const passthroughShuffle = (qs: NormalizedQuestionV2[]) => qs;

describe("QCM Exact Count & Reliability — Reproduction des sous-livraisons (5->4, 7-><7, 10->2/4)", () => {
  it("1. 5 QCM demandés -> livre EXACTEMENT 5 QCM dès la passe 1 (oversampling +1) même si 1 groupage 4 assertions échoue et que le refill tombe en panne", async () => {
    const atoms = makeAtoms(16);
    const mockSb = createMockSupabase(atoms);
    let seq = 0;

    const callModel = vi.fn(async (params: { userPrompt: string }) => {
      // Simule la panne réelle observée dans les logs (00:26:34) : le refill renvoie null (len=0)
      if (params.userPrompt.includes("Défauts à corriger") || seq >= 6) {
        return null;
      }
      const m = params.userPrompt.match(/Conçois EXACTEMENT (\d+) QCM/);
      const asked = m ? Number(m[1]) : 3;
      const questions: Record<string, unknown>[] = [];
      for (let i = 0; i < asked; i++) {
        const cur = seq++;
        if (cur === 0) {
          // Simule le bug réel en production : 1 groupage malformé (4 assertions -> null)
          questions.push(makeBroken4StmtGroupage(atoms[0].atomId));
        } else {
          questions.push(makeValidRawElection(cur, atoms[cur % atoms.length].atomId));
        }
      }
      return { data: { questions }, model: "test-model" };
    });

    const resp = await handleQcmV3Action({
      supabaseUser: mockSb,
      userId: "user_test_1",
      plan: "premium",
      body: {
        action: "generate_track_session_v3",
        mode: "entrainement",
        segmentId: "seg_hemo",
        questionCount: 5,
      },
      json: (payload, status = 200) =>
        new Response(JSON.stringify(payload), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
      callStructuredJsonModel: callModel as never,
      scheduleArchetypes: simpleSchedule,
      shufflePermutableOptions: passthroughShuffle,
    });

    expect(resp).not.toBeNull();
    expect(resp!.status).toBe(200);
    const data = await resp!.json();
    expect(data.questions).toHaveLength(5);
    expect(data.requestedCount).toBe(5);
    expect(data.deliveredCount).toBe(5);
  });

  it("2. 7 QCM demandés -> livre EXACTEMENT 7 QCM même si une vague entière renvoie null (simule len=0) et 2 items sont rejetés", async () => {
    const atoms = makeAtoms(16);
    const mockSb = createMockSupabase(atoms);
    let callIdx = 0;
    let seq = 0;

    const callModel = vi.fn(async (params: { userPrompt: string }) => {
      const myCall = callIdx++;
      // Vague 1 échoue totalement (simule anthropic/claude-haiku-5.5 len=0)
      if (myCall === 0) return null;
      const m = params.userPrompt.match(/Conçois EXACTEMENT (\d+) QCM/);
      const asked = m ? Number(m[1]) : 4;
      const questions: Record<string, unknown>[] = [];
      for (let i = 0; i < asked; i++) {
        const cur = seq++;
        if (myCall === 1 && i < 2) {
          questions.push(makeBroken4StmtGroupage(atoms[cur % atoms.length].atomId));
        } else {
          questions.push(makeValidRawElection(cur, atoms[cur % atoms.length].atomId));
        }
      }
      return { data: { questions }, model: "test-model" };
    });

    const resp = await handleQcmV3Action({
      supabaseUser: mockSb,
      userId: "user_test_1",
      plan: "premium",
      body: {
        action: "generate_track_session_v3",
        mode: "entrainement",
        segmentId: "seg_hemo",
        questionCount: 7,
      },
      json: (payload, status = 200) =>
        new Response(JSON.stringify(payload), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
      callStructuredJsonModel: callModel as never,
      scheduleArchetypes: simpleSchedule,
      shufflePermutableOptions: passthroughShuffle,
    });

    expect(resp).not.toBeNull();
    expect(resp!.status).toBe(200);
    const data = await resp!.json();
    expect(data.questions).toHaveLength(7);
    expect(data.requestedCount).toBe(7);
    expect(data.deliveredCount).toBe(7);
  });

  it("3. 10 QCM demandés -> livre EXACTEMENT 10 QCM même si 2 vagues échouent puis plusieurs items sont rejetés (boucle multi-passes)", async () => {
    const atoms = makeAtoms(16);
    const mockSb = createMockSupabase(atoms);
    let callIdx = 0;
    let seq = 0;

    const callModel = vi.fn(async (params: { userPrompt: string }) => {
      const myCall = callIdx++;
      // Simule la panne la plus sévère : les 2 premières vagues tombent (len=0) -> reste seulement 2 QCM valides au départ !
      if (myCall === 0 || myCall === 1) return null;
      const m = params.userPrompt.match(/Conçois EXACTEMENT (\d+) QCM/);
      const asked = m ? Number(m[1]) : 4;
      const questions: Record<string, unknown>[] = [];
      for (let i = 0; i < asked; i++) {
        const cur = seq++;
        // Sur chaque lot survivant, 1 item est malformé (simule rejet gate)
        if (i === 0 && myCall <= 3) {
          questions.push(makeBroken4StmtGroupage(atoms[cur % atoms.length].atomId));
        } else {
          questions.push(makeValidRawElection(cur, atoms[cur % atoms.length].atomId));
        }
      }
      return { data: { questions }, model: "test-model" };
    });

    const resp = await handleQcmV3Action({
      supabaseUser: mockSb,
      userId: "user_test_1",
      plan: "premium",
      body: {
        action: "generate_track_session_v3",
        mode: "entrainement",
        segmentId: "seg_hemo",
        questionCount: 10,
      },
      json: (payload, status = 200) =>
        new Response(JSON.stringify(payload), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
      callStructuredJsonModel: callModel as never,
      scheduleArchetypes: simpleSchedule,
      shufflePermutableOptions: passthroughShuffle,
    });

    expect(resp).not.toBeNull();
    expect(resp!.status).toBe(200);
    const data = await resp!.json();
    expect(data.questions).toHaveLength(10);
    expect(data.requestedCount).toBe(10);
    expect(data.deliveredCount).toBe(10);
  });

  it("4. Promeut les items structurellement propres (0 motif bloquant) en dernier recours si les refills échouent, mais JAMAIS un item bloqué", async () => {
    const atoms = makeAtoms(12);
    const mockSb = createMockSupabase(atoms);
    let seq = 0;

    const callModel = vi.fn(async (params: { userPrompt: string }) => {
      // Hardening et refills échouent (null) : on ne dispose que des items initiaux (4 parfaits + 1 soft-warning + 1 bloqué)
      if (params.userPrompt.includes("Défauts à corriger") || seq >= 6) {
        return null;
      }
      const m = params.userPrompt.match(/Conçois EXACTEMENT (\d+) QCM/);
      const asked = m ? Number(m[1]) : 3;
      const questions: Record<string, unknown>[] = [];
      for (let i = 0; i < asked; i++) {
        const cur = seq++;
        if (cur === 0) {
          // 1 item avec warning doux seulement (0 blockingReasons, score ~70) -> éligible à promotion propre
          questions.push(makeSoftWarningRawElection(cur, atoms[cur % atoms.length].atomId));
        } else if (cur === 1) {
          // 1 item avec motif bloquant strict (amorce scolaire) -> JAMAIS promu !
          questions.push(makeBlockingLazyElection(cur, atoms[cur % atoms.length].atomId));
        } else {
          questions.push(makeValidRawElection(cur, atoms[cur % atoms.length].atomId));
        }
      }
      return { data: { questions }, model: "test-model" };
    });

    const resp = await handleQcmV3Action({
      supabaseUser: mockSb,
      userId: "user_test_1",
      plan: "premium",
      body: {
        action: "generate_track_session_v3",
        mode: "entrainement",
        segmentId: "seg_hemo",
        questionCount: 5,
      },
      json: (payload, status = 200) =>
        new Response(JSON.stringify(payload), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
      callStructuredJsonModel: callModel as never,
      scheduleArchetypes: simpleSchedule,
      shufflePermutableOptions: passthroughShuffle,
    });

    expect(resp).not.toBeNull();
    expect(resp!.status).toBe(200);
    const data = await resp!.json();
    // 4 items valides + 1 item propre soft-warning promu = 5/5 (l'item bloqué scolaire est exclu !)
    expect(data.questions).toHaveLength(5);
    expect(
      (data.questions as NormalizedQuestionV2[]).some((q) =>
        /^Quelle est la définition/i.test(q.stem)
      )
    ).toBe(false);
  });

  it("5. Gate Control : supprime la double pénalité de longueur (ratio 1.55) et reconnaît les flexions françaises des distracteurs", () => {
    const atoms = makeAtoms(4);
    const courseVocab = new Set([
      "hemophilie",
      "facteur",
      "coagulation",
      "willebrand",
      "thrombopenie",
      "purpura",
      "plaquette",
      "hemarthrose",
      "fibrinogene",
      "hemostase",
      "vitamine",
      "plasmatique",
      "ristocetine",
      "agregation",
      "autoimmun",
      "petechial",
      "ecchymose",
      "mucocutane",
      "recessif",
      "dominant",
      "chromosom",
      "hereditaire",
      "saignement",
      "biologique",
      "dosage",
      "activite",
      "seuil",
      "gravite",
      "arteriel",
      "veineux",
      "vasculaire",
    ]);

    // A) Ratio de longueur modéré (~1.55x) : ne doit PAS subir de blocage dans applySentenceRigorAuditV3
    const rawModerateRatio: Record<string, unknown> = {
      archetype: "election",
      atomIds: [atoms[0].atomId],
      conceptTag: "Hémophilie sévère",
      stem: "Chez un patient présentant une activité coagulante inférieure à 1 % avec TCA isolément allongé, quelle complication articulaire est caractéristique ?",
      options: [
        {
          letter: "A",
          text: "Hémarthroses spontanées récidivantes des grosses articulations",
          isCorrect: true,
          rationale: "Typique du taux < 1 %.",
        },
        {
          letter: "B",
          text: "Purpuras pétéchiaux diffus bénins aigus",
          isCorrect: false,
          rationale: "Hémostase primaire.",
        },
        {
          letter: "C",
          text: "Thrombopénies autoimmunes périphériques",
          isCorrect: false,
          rationale: "Destruction plaquettaire.",
        },
        {
          letter: "D",
          text: "Agrégations plaquettaires très altérées",
          isCorrect: false,
          rationale: "Thrombopathie.",
        },
        {
          letter: "E",
          text: "Saignements cutanéomuqueux très modérés",
          isCorrect: false,
          rationale: "Forme mineure ou vWF.",
        },
      ],
      globalExplanation:
        "Le déficit sévère en facteur coagulant expose aux hémarthroses spontanées récidivantes.",
    };

    const norm = normalizeRawQuestionV2({
      raw: rawModerateRatio,
      mode: "entrainement",
      segmentId: "seg_hemo",
      seed: 1,
      courseVocabulary: courseVocab,
    });
    expect(norm).not.toBeNull();
    // Distracteurs fléchis ("thrombopénies", "purpuras", "agrégations", "saignements") reconnus par lemmatisation préfixe !
    expect(
      norm!.rigor.blockingReasons.some((r) => /ancr[ée]s/i.test(r))
    ).toBe(false);

    const v3 = applySentenceRigorAuditV3(norm!.question, norm!.rigor, atoms);
    expect(v3.blockingReasons).toHaveLength(0);
    expect(v3.passed).toBe(true);

    // B) Distracteurs totalement hors-sujet (0 ancrage même après lemmatisation) restent strictement bloqués !
    const offTopicQ: NormalizedQuestionV2 = {
      ...norm!.question,
      options: [
        norm!.question.options[0],
        { letter: "B", text: "Photosynthèse chlorophyllienne nocturne", isCorrect: false, rationale: "Hors sujet." },
        { letter: "C", text: "Tectonique des plaques océaniques", isCorrect: false, rationale: "Hors sujet." },
        { letter: "D", text: "Architecture gothique flamboyante médiévale", isCorrect: false, rationale: "Hors sujet." },
        { letter: "E", text: "Orbite elliptique képlérienne jovienne", isCorrect: false, rationale: "Hors sujet." },
      ],
    };
    const offTopicRigor = evaluateQuestionRigor(offTopicQ, courseVocab);
    expect(offTopicRigor.blockingReasons.some((r) => /ancr[ée]s/i.test(r))).toBe(true);
  });

  it("6. Claude 5.x (claude-haiku-5.5) reçoit une marge thinking suffisante même quand max_tokens >= 6000 (ex. 6144 -> > 6144)", () => {
    const buildFn = (
      llmModule as unknown as {
        buildSanitizedPayload?: (
          body: Record<string, unknown>,
          targetModel: string,
          includeReasoningHint?: boolean
        ) => Record<string, unknown>;
      }
    ).buildSanitizedPayload;
    expect(typeof buildFn).toBe("function");
    const payload = buildFn!(
      {
        messages: [{ role: "user", content: "test" }],
        max_tokens: 6144,
        temperature: 0.34,
      },
      "anthropic/claude-haiku-5.5"
    );
    expect(payload.temperature).toBeUndefined();
    expect(Number(payload.max_tokens)).toBeGreaterThanOrEqual(9000);
    expect(Number(payload.max_tokens)).toBeLessThanOrEqual(12288);
  });

  it("7. Contrats de résilience client & serveur (cooldown len=0, top-up client Track, zéro transition-all)", () => {
    const tracksEdgeSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/qcm-tracks-v3/index.ts"),
      "utf8"
    );
    expect(tracksEdgeSrc).toContain("emptyOutputModelCooldownUntil");
    expect(tracksEdgeSrc).toContain("finish_reason");

    const trackStoreSrc = fs.readFileSync(
      path.join(ROOT, "src/hooks/useQcmTrackStore.ts"),
      "utf8"
    );
    expect(trackStoreSrc).toContain("topUpAttempt");
    expect(trackStoreSrc).toContain("appendToSessionId");

    const studioSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/StudioComposer.tsx"),
      "utf8"
    );
    const rowSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PartTrackRow.tsx"),
      "utf8"
    );
    expect(studioSrc).not.toContain("transition-all");
    expect(rowSrc).not.toContain("transition-all");
  });
});
