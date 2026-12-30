// supabase/functions/_shared/qcm-v3-handlers.ts
// ============================================================================
// HANDLERS SERVEUR QCM v3 : TRACKS, COUVERTURE 100 % EXHAUSTIVE, CYCLES C1..CN,
// HISTORIQUE DE SESSIONS ÉDITABLE & INJECTION OPT-IN DES ERREURS
// ============================================================================

import {
  buildQuestionSignatureV2,
  buildSurgicalHardeningPromptV2,
  computeNgramCosineSimilarity,
  detectDomainProfile,
  extractSignificantTokens,
  fnv1aHash,
  LETTERS_V2,
  normalizeRawQuestionV2,
  type CourseDocumentUnit,
  type CourseSegmentV2,
  type DomainProfile,
  type LedgerEntryV2,
  type NormalizedQuestionV2,
  type OptionLetterV2,
  type QcmModeV2,
  type QuestionArchetypeV2,
} from "./qcm-v2-core.ts";
import {
  applySentenceRigorAuditV3,
  auditWindowAtomsGateV3,
  buildDistinctSessionTitle,
  buildExhaustiveWindowAtomPrompt,
  buildInherentRigorPromptV3,
  buildSegmentExtractionWindows,
  computeCycleCoverage,
  deduplicateExhaustiveAtomsV3,
  planCycleBatchV3,
  sanitizeExhaustiveAtomsV3,
  type ExhaustiveAtomV3,
  type TraversalOrder,
} from "./qcm-v3-rigor-engine.ts";
import {
  checkPersistentAiRateLimit,
  finalizeAiUnits,
  logPersistentAiRequest,
  reserveAiUnits,
} from "./plan-utils.ts";

export interface V3HandlerContext {
  // deno-lint-ignore no-explicit-any
  supabaseUser: any;
  userId: string;
  plan: string;
  // deno-lint-ignore no-explicit-any
  body: Record<string, any>;
  json: (payload: unknown, status?: number) => Response;
  callStructuredJsonModel: <T>(params: {
    mode: QcmModeV2 | "utility";
    systemPrompt: string;
    userPrompt: string;
    temperature: number;
    maxTokens?: number;
    timeoutMs?: number;
    validate?: (payload: T) => boolean;
  }) => Promise<{ data: T; model: string } | null>;
  scheduleArchetypes: (params: {
    count: number;
    mode: QcmModeV2;
    selectedFormats?: unknown[];
    formatWeights?: Record<string, number> | null;
    seedOffset?: number;
  }) => QuestionArchetypeV2[];
  shufflePermutableOptions: (questions: NormalizedQuestionV2[]) => NormalizedQuestionV2[];
}

function getSafeRequestId(raw: unknown): string {
  return typeof raw === "string" && raw.trim().length >= 8
    ? raw.trim().slice(0, 80)
    : crypto.randomUUID();
}

function normalizeTraversal(raw: unknown): TraversalOrder {
  const s = String(raw || "progressive").toLowerCase().trim();
  if (s === "reverse") return "reverse";
  if (s === "random") return "random";
  return "progressive";
}

async function ensureExhaustiveAtomsAndTrack(
  ctx: V3HandlerContext,
  segmentId: string,
  forceRecompute = false,
  requestDeadlineMs = Date.now() + 105_000
): Promise<{
  segment: CourseSegmentV2;
  courseTitle: string;
  courseHash: string;
  domain: DomainProfile;
  atoms: ExhaustiveAtomV3[];
  // deno-lint-ignore no-explicit-any
  track: any;
  evaluableUnits: number[];
} | null> {
  const { supabaseUser, userId, callStructuredJsonModel } = ctx;

  const { data: segRow, error: sErr } = await supabaseUser
    .from("qcm_course_segments")
    .select("*, qcm_course_manifests(course_title, course_hash, domain_profile, units)")
    .eq("user_id", userId)
    .eq("segment_id", segmentId)
    .maybeSingle();

  if (sErr || !segRow) return null;

  const manifest = (segRow.qcm_course_manifests || {}) as {
    course_title?: string;
    course_hash?: string;
    domain_profile?: DomainProfile;
    units?: CourseDocumentUnit[];
  };

  const courseTitle = manifest.course_title || "Cours universitaire";
  const courseHash = manifest.course_hash || segRow.course_hash;
  const domain = manifest.domain_profile || detectDomainProfile(courseTitle, segRow.content);
  const allDocUnits = Array.isArray(manifest.units) ? manifest.units : [];

  const segment: CourseSegmentV2 = {
    segmentId: segRow.segment_id,
    index: segRow.segment_index,
    title: segRow.title,
    thematicSummary: segRow.thematic_summary,
    content: segRow.content,
    contentHash: segRow.content_hash,
    wordCount: segRow.word_count,
    sourceRange: {
      kind: segRow.source_kind,
      startUnit: segRow.start_unit,
      endUnit: segRow.end_unit,
    },
    recommendedInitialCount: segRow.recommended_initial_count,
  };

  const windows = buildSegmentExtractionWindows(segment, allDocUnits);
  const evaluableUnits = Array.from(
    new Set(windows.flatMap((w) => w.unitIndices).filter((n) => n > 0))
  ).sort((a, b) => a - b);

  const cachedRaw = Array.isArray(segRow.atoms) ? (segRow.atoms as ExhaustiveAtomV3[]) : [];
  const hasExhaustiveCache =
    !forceRecompute &&
    cachedRaw.length >= 4 &&
    cachedRaw.every((a) => typeof a.elementType === "string" && typeof a.pageOrSlideOrder === "number");

  let atoms: ExhaustiveAtomV3[] = cachedRaw;

  if (!hasExhaustiveCache) {
    // Exécution par lots parallèles de 3 fenêtres avec budget temps strict (< 105 s)
    const perWindowRaw: Array<{ win: (typeof windows)[number]; rawAtoms: unknown[] }> = [];
    let extractionIncomplete = false;
    for (let i = 0; i < windows.length; i += 3) {
      const remaining = requestDeadlineMs - Date.now();
      if (remaining < 12_000) {
        extractionIncomplete = true;
        break;
      }
      const chunk = windows.slice(i, i + 3);
      const chunkRes = await Promise.all(
        chunk.map(async (win) => {
          const { systemPrompt, userPrompt } = buildExhaustiveWindowAtomPrompt({
            courseTitle,
            segment,
            window: win,
            totalWindows: windows.length,
            domain,
          });
          const res = await callStructuredJsonModel<{ atoms?: unknown[] }>({
            mode: "utility",
            systemPrompt,
            userPrompt,
            temperature: 0.12,
            maxTokens: 4096,
            timeoutMs: Math.min(32_000, Math.max(10_000, remaining - 5_000)),
            validate: (p) => Array.isArray(p?.atoms) && p.atoms.length > 0,
          });
          const rawList = res?.data?.atoms || [];
          const winFallbackUnit = win.unitIndices[0] || segment.sourceRange.startUnit;
          const sanitizedWin = sanitizeExhaustiveAtomsV3(segment.segmentId, winFallbackUnit, rawList, 0);

          // Gate Qualitatif & Quantitatif RemNote : 1 retry borné si fenêtre sous-extraite ou élément clé omis (gardé par deadline)
          const gate = auditWindowAtomsGateV3(win.text, sanitizedWin);
          const retryRemaining = requestDeadlineMs - Date.now();
          if (
            !gate.passed &&
            (sanitizedWin.length < gate.minExpected || gate.missingElements.length > 0) &&
            retryRemaining > 22_000
          ) {
            const retryPrompt = `${userPrompt}\n\nCOMPLÉMENT EXIGÉ (GATE REMNOTE) : tu n'as extrait que ${sanitizedWin.length} puces (minimum attendu : ${gate.minExpected}). Extrais les notions manquantes${
              gate.missingElements.length > 0
                ? ` — en particulier : ${gate.missingElements.join(", ")}`
                : ""
            } sans répéter : ${sanitizedWin.map((a) => a.concept).join(" | ")}.`;
            const retryRes = await callStructuredJsonModel<{ atoms?: unknown[] }>({
              mode: "utility",
              systemPrompt,
              userPrompt: retryPrompt,
              temperature: 0.15,
              maxTokens: 4096,
              timeoutMs: Math.min(24_000, Math.max(10_000, retryRemaining - 6_000)),
              validate: (p) => Array.isArray(p?.atoms) && p.atoms.length > 0,
            });
            if (retryRes?.data?.atoms) {
              return { win, rawAtoms: [...rawList, ...retryRes.data.atoms] };
            }
          }
          return { win, rawAtoms: rawList };
        })
      );
      perWindowRaw.push(...chunkRes);
    }

    const collected: ExhaustiveAtomV3[] = [];
    for (const entry of perWindowRaw) {
      if (entry.rawAtoms.length > 0) {
        const sanitized = sanitizeExhaustiveAtomsV3(
          segment.segmentId,
          entry.win.unitIndices[0] || segment.sourceRange.startUnit,
          entry.rawAtoms,
          collected.length
        );
        collected.push(...sanitized);
      }
    }

    const deduped = deduplicateExhaustiveAtomsV3(collected);
    if (deduped.length > 0) {
      atoms = deduped;
      // Ne jamais mettre en cache une extraction tronquée par timeout (évite un faux 100 % permanent)
      if (!extractionIncomplete) {
        await supabaseUser
          .from("qcm_course_segments")
          .update({
            atoms,
            atoms_compiled_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("user_id", userId)
          .eq("segment_id", segment.segmentId);
      }
    }
  }

  let { data: track } = await supabaseUser
    .from("qcm_part_tracks")
    .select("*")
    .eq("user_id", userId)
    .eq("segment_id", segment.segmentId)
    .maybeSingle();

  const finalEvalUnits =
    evaluableUnits.length > 0
      ? evaluableUnits
      : Array.from(new Set(atoms.map((a) => a.unitIndex || segment.sourceRange.startUnit))).sort(
          (a, b) => a - b
        );

  if (!track) {
    const { data: created, error: trErr } = await supabaseUser
      .from("qcm_part_tracks")
      .insert({
        user_id: userId,
        course_hash: courseHash,
        segment_id: segment.segmentId,
        segment_index: segment.index,
        part_title: segment.title,
        start_unit: segment.sourceRange.startUnit,
        end_unit: segment.sourceRange.endUnit,
        source_kind: segment.sourceRange.kind,
        total_atoms: atoms.length,
        total_units: Math.max(1, finalEvalUnits.length),
        evaluable_unit_indices: finalEvalUnits,
        active_cycle_number: 1,
        traversal_order: "progressive",
      })
      .select("*")
      .single();
    if (trErr) throw trErr;
    track = created;

    await supabaseUser.from("qcm_part_coverage_cycles").upsert(
      {
        track_id: track.id,
        user_id: userId,
        course_hash: courseHash,
        segment_id: segment.segmentId,
        cycle_number: 1,
        traversal_order: "progressive",
        status: "in_progress",
        total_atoms_count: atoms.length,
        total_units_count: Math.max(1, finalEvalUnits.length),
      },
      { onConflict: "track_id,cycle_number" }
    );
  } else if (track.total_atoms !== atoms.length) {
    const recomputed = computeCycleCoverage({
      allAtoms: atoms,
      coveredAtomIds: track.active_covered_atom_ids || [],
      evaluableUnitIndices: finalEvalUnits,
      coveredUnitIndices: track.active_covered_unit_indices || [],
    });
    const { data: updated } = await supabaseUser
      .from("qcm_part_tracks")
      .update({
        total_atoms: atoms.length,
        total_units: recomputed.totalUnits,
        evaluable_unit_indices: finalEvalUnits,
        active_coverage_pct: recomputed.coveragePct,
        active_cycle_completed: recomputed.isFullyCovered,
        updated_at: new Date().toISOString(),
      })
      .eq("id", track.id)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (updated) track = updated;
  }

  return { segment, courseTitle, courseHash, domain, atoms, track, evaluableUnits: finalEvalUnits };
}

export async function handleQcmV3Action(ctx: V3HandlerContext): Promise<Response | null> {
  const { supabaseUser, userId, plan, body, json, callStructuredJsonModel } = ctx;
  const action = String(body.action || "");

  // 1. get_track_overview_v3 (0 crédit)
  if (action === "get_track_overview_v3") {
    const courseHash = typeof body.courseHash === "string" ? body.courseHash.trim() : "";
    if (!courseHash) return json({ error: "courseHash requis." }, 400);

    const [{ data: tracks }, { data: cycles }, { data: sessions }] = await Promise.all([
      supabaseUser
        .from("qcm_part_tracks")
        .select("*")
        .eq("user_id", userId)
        .eq("course_hash", courseHash)
        .order("segment_index", { ascending: true }),
      supabaseUser
        .from("qcm_part_coverage_cycles")
        .select("*")
        .eq("user_id", userId)
        .eq("course_hash", courseHash)
        .order("cycle_number", { ascending: true }),
      supabaseUser
        .from("qcm_track_sessions")
        .select(
          "id, track_id, segment_id, cycle_number, session_number, custom_title, mode, session_kind, covered_unit_indices, injected_missed_count, score_out_of_20, answered_count, total_questions, avg_rigor_score, status, created_at, completed_at"
        )
        .eq("user_id", userId)
        .eq("course_hash", courseHash)
        .order("session_number", { ascending: false }),
    ]);

    return json(
      {
        ok: true,
        courseHash,
        tracks: tracks || [],
        cycles: cycles || [],
        sessions: sessions || [],
      },
      200
    );
  }

  // 1B. get_all_tracks_summary_v3 (0 crédit — hydratation globale de "Mes séries" au montage)
  if (action === "get_all_tracks_summary_v3") {
    const [{ data: manifests }, { data: tracks }, { data: cycles }, { data: sessions }] =
      await Promise.all([
        supabaseUser
          .from("qcm_course_manifests")
          .select("id, course_id, course_title, course_hash, domain_profile")
          .eq("user_id", userId)
          .order("updated_at", { ascending: false })
          .limit(60),
        supabaseUser
          .from("qcm_part_tracks")
          .select("*")
          .eq("user_id", userId)
          .order("segment_index", { ascending: true }),
        supabaseUser
          .from("qcm_part_coverage_cycles")
          .select("*")
          .eq("user_id", userId)
          .order("cycle_number", { ascending: true }),
        supabaseUser
          .from("qcm_track_sessions")
          .select(
            "id, track_id, course_hash, segment_id, cycle_number, session_number, custom_title, mode, session_kind, covered_unit_indices, injected_missed_count, score_out_of_20, answered_count, total_questions, avg_rigor_score, status, created_at, completed_at"
          )
          .eq("user_id", userId)
          .order("session_number", { ascending: false })
          .limit(200),
      ]);

    return json(
      {
        ok: true,
        manifests: manifests || [],
        tracks: tracks || [],
        cycles: cycles || [],
        sessions: sessions || [],
      },
      200
    );
  }

  // 2. compile_exhaustive_atoms_v3
  if (action === "compile_exhaustive_atoms_v3") {
    const segmentId = typeof body.segmentId === "string" ? body.segmentId.trim() : "";
    if (!segmentId) return json({ error: "segmentId obligatoire." }, 400);

    const prepared = await ensureExhaustiveAtomsAndTrack(ctx, segmentId, Boolean(body.forceRecompute));
    if (!prepared) return json({ error: "Segment introuvable." }, 404);

    return json(
      {
        ok: true,
        segmentId,
        totalAtoms: prepared.atoms.length,
        totalUnits: prepared.evaluableUnits.length,
        track: prepared.track,
      },
      200
    );
  }

  // 3. start_next_coverage_cycle_v3 (C2, C3 ... CN sans limite)
  if (action === "start_next_coverage_cycle_v3") {
    const segmentId = typeof body.segmentId === "string" ? body.segmentId.trim() : "";
    if (!segmentId) return json({ error: "segmentId obligatoire." }, 400);
    const traversalOrder = normalizeTraversal(body.traversalOrder);

    const { data: track, error: tErr } = await supabaseUser
      .from("qcm_part_tracks")
      .select("*")
      .eq("user_id", userId)
      .eq("segment_id", segmentId)
      .maybeSingle();

    if (tErr || !track) return json({ error: "Track introuvable pour cette partie." }, 404);

    const nowIso = new Date().toISOString();
    const nextCycleNum = Number(track.active_cycle_number || 1) + 1;

    await supabaseUser
      .from("qcm_part_coverage_cycles")
      .update({
        status: track.active_cycle_completed ? "completed" : "in_progress",
        completed_at: track.active_cycle_completed ? nowIso : null,
        updated_at: nowIso,
      })
      .eq("track_id", track.id)
      .eq("cycle_number", track.active_cycle_number);

    const { data: newCycle } = await supabaseUser
      .from("qcm_part_coverage_cycles")
      .upsert(
        {
          track_id: track.id,
          user_id: userId,
          course_hash: track.course_hash,
          segment_id: segmentId,
          cycle_number: nextCycleNum,
          traversal_order: traversalOrder,
          status: "in_progress",
          coverage_pct: 0,
          covered_atoms_count: 0,
          total_atoms_count: track.total_atoms,
          covered_units_count: 0,
          total_units_count: track.total_units,
          sessions_count: 0,
          started_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: "track_id,cycle_number" }
      )
      .select("*")
      .single();

    const { data: updatedTrack, error: upErr } = await supabaseUser
      .from("qcm_part_tracks")
      .update({
        active_cycle_number: nextCycleNum,
        traversal_order: traversalOrder,
        active_covered_atom_ids: [],
        active_covered_unit_indices: [],
        active_coverage_pct: 0,
        active_cycle_completed: false,
        updated_at: nowIso,
      })
      .eq("id", track.id)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (upErr) throw upErr;
    return json({ ok: true, track: updatedTrack, activeCycle: newCycle }, 200);
  }

  // 4. generate_track_session_v3
  if (action === "generate_track_session_v3") {
    const rawMode = String(body.mode || "entrainement").toLowerCase().trim();
    if (rawMode === "faculte") {
      return json({ error: "Le mode 45/60 est supprimé. Utilisez 'entrainement' ou 'concours'." }, 400);
    }
    const mode: QcmModeV2 = rawMode === "concours" ? "concours" : "entrainement";
    const segmentId = typeof body.segmentId === "string" ? body.segmentId.trim() : "";
    if (!segmentId) {
      return json({ error: "segmentId obligatoire pour une session Track." }, 400);
    }

    const rawCount = Number(body.questionCount ?? 10);
    const requestedCount = Math.max(1, Math.min(25, Number.isFinite(rawCount) ? Math.floor(rawCount) : 10));
    const traversalOrder = normalizeTraversal(body.traversalOrder);
    const appendToSessionId =
      typeof body.appendToSessionId === "string" && body.appendToSessionId.trim()
        ? body.appendToSessionId.trim()
        : null;

    const injectMissedCount = Math.max(
      0,
      Math.min(10, Number.isFinite(Number(body.injectMissedCount)) ? Math.floor(Number(body.injectMissedCount)) : 0)
    );
    const missedOnlyMode = Boolean(body.missedOnlyMode);

    const requestDeadlineMs = Date.now() + 105_000;
    const requestId = getSafeRequestId(body.requestId);
    const withinLimit = await checkPersistentAiRateLimit(userId, "generate-quiz", plan, 60, 45);
    if (!withinLimit) {
      return json({ error: "Trop de requêtes récentes. Patientez quelques minutes." }, 429);
    }

    const prepared = await ensureExhaustiveAtomsAndTrack(ctx, segmentId, false, requestDeadlineMs);
    if (!prepared) {
      return json({ error: "Partie introuvable. Découpez d'abord le cours." }, 404);
    }

    const { segment, courseTitle, courseHash, domain, atoms, track, evaluableUnits } = prepared;
    if (atoms.length === 0) {
      return json({ error: "Aucune notion évaluable extraite pour cette partie." }, 502);
    }

    if (missedOnlyMode) {
      const missedPool = Array.isArray(track.failed_question_snapshots)
        ? (track.failed_question_snapshots as NormalizedQuestionV2[])
        : [];
      if (missedPool.length === 0) {
        return json({ error: "Aucune erreur en attente sur cette partie." }, 400);
      }
      const pickedMissed = missedPool.slice(0, requestedCount);
      const seq = Number(track.next_session_seq || 1);
      const title = buildDistinctSessionTitle({
        sessionNumber: seq,
        cycleNumber: track.active_cycle_number,
        questions: pickedMissed,
        unitIndices: [],
        sourceKind: segment.sourceRange.kind,
        sessionKind: "rattrapage_erreurs",
      });
      const { data: sessionRow, error: insErr } = await supabaseUser
        .from("qcm_track_sessions")
        .insert({
          user_id: userId,
          track_id: track.id,
          course_hash: courseHash,
          segment_id: segment.segmentId,
          cycle_number: track.active_cycle_number,
          session_number: seq,
          custom_title: title,
          mode,
          session_kind: "rattrapage_erreurs",
          injected_missed_count: pickedMissed.length,
          questions: pickedMissed,
          total_questions: pickedMissed.length,
          status: "in_progress",
        })
        .select("*")
        .single();
      if (insErr) throw insErr;

      await supabaseUser
        .from("qcm_part_tracks")
        .update({ next_session_seq: seq + 1, updated_at: new Date().toISOString() })
        .eq("id", track.id);

      return json({ ok: true, session: sessionRow, track, questions: pickedMissed }, 200);
    }

    const freshToGenerate = Math.max(1, requestedCount - injectMissedCount);
    const feature = mode === "concours" ? "qcm_expert" : "qcm_std";
    const reservation = await reserveAiUnits({
      userId,
      requestId,
      feature,
      units: freshToGenerate,
      plan,
    });
    if (!reservation.allowed) {
      return json(
        {
          error: "Quota QCM atteint.",
          remainingDay: reservation.remainingDay,
          remainingMonth: reservation.remainingMonth,
        },
        429
      );
    }

    try {
      const { data: ledgerRows } = await supabaseUser
        .from("qcm_v2_ledger")
        .select("fingerprint, segment_id, atom_ids, archetype, cognitive_angle, signature_text")
        .eq("user_id", userId)
        .eq("course_hash", courseHash)
        .eq("segment_id", segment.segmentId)
        .order("created_at", { ascending: false })
        .limit(300);

      const ledger: LedgerEntryV2[] = (ledgerRows || []).map((r: Record<string, unknown>) => ({
        fingerprint: String(r.fingerprint || ""),
        segmentId: String(r.segment_id || segment.segmentId),
        atomIds: Array.isArray(r.atom_ids) ? (r.atom_ids as string[]) : [],
        archetype: String(r.archetype || "election") as QuestionArchetypeV2,
        cognitiveAngle: String(r.cognitive_angle || "differentiel_piege") as LedgerEntryV2["cognitiveAngle"],
        signatureText: String(r.signature_text || ""),
      }));

      const seenFingerprints = new Set(ledger.map((l) => l.fingerprint));
      const knownSignatures = ledger.map((l) => l.signatureText);
      const vocab = new Set(extractSignificantTokens(segment.content));

      // Marge qualité anti-sous-livraison (+1/+2/+3 slots tampons) sans jamais sur-facturer l'étudiant :
      // évite de retomber à 4/5 ou 6/7 si un item est rejeté par la gate ou le contrôle de format.
      const oversampleBuffer =
        atoms.length >= 4
          ? freshToGenerate <= 6
            ? 1
            : freshToGenerate <= 15
            ? 2
            : 3
          : 0;
      const plannedCount = Math.min(28, freshToGenerate + oversampleBuffer);

      const schedule = ctx.scheduleArchetypes({
        count: plannedCount,
        mode,
        selectedFormats: body.selectedFormats,
        formatWeights: body.professorStyle?.formatWeights || null,
        seedOffset: ledger.length + Number(track.active_cycle_number || 1),
      });

      const slots = planCycleBatchV3({
        allAtoms: atoms,
        activeCoveredAtomIds: track.active_covered_atom_ids || [],
        requestedCount: plannedCount,
        archetypesSchedule: schedule,
        mode,
        cycleNumber: Number(track.active_cycle_number || 1),
        traversalOrder,
        ledger,
      });

      const accepted: NormalizedQuestionV2[] = [];
      const weakPool: Array<{
        question: NormalizedQuestionV2;
        reasons: string[];
        slot: (typeof slots)[number];
      }> = [];
      // Réserve de dernier recours strictement propre (0 motif bloquant, uniquement des warnings doux)
      const cleanSoftPool: Array<{
        question: NormalizedQuestionV2;
        signature: string;
      }> = [];

      // Micro-vagues parallèles de 4 QCM max (aligné sur Smart Flashcards : zéro troncature JSON, latence divisée par 2)
      const WAVE_SIZE = 4;
      const buildBalancedWaves = (allSlots: typeof slots): Array<{ off: number; batchSlots: typeof slots }> => {
        if (allSlots.length <= WAVE_SIZE) {
          return [{ off: 0, batchSlots: allSlots }];
        }
        const waveCount = Math.ceil(allSlots.length / WAVE_SIZE);
        const baseLen = Math.floor(allSlots.length / waveCount);
        const rem = allSlots.length % waveCount;
        const out: Array<{ off: number; batchSlots: typeof slots }> = [];
        let cursor = 0;
        for (let i = 0; i < waveCount; i++) {
          const len = baseLen + (i < rem ? 1 : 0);
          out.push({ off: cursor, batchSlots: allSlots.slice(cursor, cursor + len) });
          cursor += len;
        }
        return out;
      };

      const waves = buildBalancedWaves(slots);

      const waveResults: Array<{
        off: number;
        batchSlots: typeof slots;
        rawQuestions: Record<string, unknown>[];
      }> = [];

      for (let wIdx = 0; wIdx < waves.length; wIdx += 3) {
        const remainingMs = requestDeadlineMs - Date.now();
        if (remainingMs < 14_000) break;

        const concurrentWaves = waves.slice(wIdx, wIdx + 3);
        const waveTimeoutMs = Math.min(44_000, Math.max(16_000, remainingMs - 8_000));

        const settled = await Promise.all(
          concurrentWaves.map(async ({ off, batchSlots }) => {
            const { systemPrompt, userPrompt } = buildInherentRigorPromptV3({
              courseTitle,
              mode,
              domain,
              segmentTitle: segment.title,
              cycleNumber: Number(track.active_cycle_number || 1),
              slots: batchSlots,
              distractorPool: atoms,
              excludedSignatures: knownSignatures.slice(0, 40),
              professorStyleSummary: body.professorStyle?.summaryLabel,
              fewShotExamples: body.professorStyle?.fewShotStructuralExamples,
              caseIdPrefix: `case_${requestId.slice(0, 6)}_${off}`,
            });

            const aiBatch = await callStructuredJsonModel<{ questions?: Record<string, unknown>[] }>({
              mode,
              systemPrompt,
              userPrompt,
              temperature: 0.34,
              maxTokens: Math.min(7168, batchSlots.length * 1200 + 1536),
              timeoutMs: waveTimeoutMs,
              validate: (p) => Array.isArray(p?.questions) && p.questions.length > 0,
            });
            return {
              off,
              batchSlots,
              rawQuestions: aiBatch?.data?.questions || [],
            };
          })
        );
        waveResults.push(...settled);
      }

      for (const { off, batchSlots, rawQuestions } of waveResults) {
        for (let qi = 0; qi < rawQuestions.length && accepted.length < freshToGenerate; qi++) {
          const slot = batchSlots[qi] || batchSlots[batchSlots.length - 1];
          const base = normalizeRawQuestionV2({
            raw: rawQuestions[qi],
            mode,
            segmentId: segment.segmentId,
            slot: { ...slot, passLevel: Math.min(3, slot.cycleNumber) as 1 | 2 | 3 },
            seed: ledger.length + off + qi,
            courseVocabulary: vocab,
          });
          if (!base) continue;

          const rigorV3 = applySentenceRigorAuditV3(base.question, base.rigor, slot.targetAtoms);
          base.question.rigorScore = rigorV3.score;

          const sig = buildQuestionSignatureV2(base.question);
          const isDup =
            seenFingerprints.has(base.question.fingerprint) ||
            knownSignatures.some((prev) => computeNgramCosineSimilarity(sig, prev) >= 0.64);
          if (isDup) continue;

          if (rigorV3.passed) {
            seenFingerprints.add(base.question.fingerprint);
            knownSignatures.unshift(sig);
            accepted.push(base.question);
          } else {
            if (rigorV3.blockingReasons.length === 0 && rigorV3.score >= 64) {
              cleanSoftPool.push({ question: base.question, signature: sig });
            }
            if (weakPool.length < freshToGenerate) {
              weakPool.push({
                question: base.question,
                reasons: rigorV3.blockingReasons.length > 0 ? rigorV3.blockingReasons : rigorV3.warnings,
                slot,
              });
            }
          }
        }
      }

      const remainingForHardening = requestDeadlineMs - Date.now();
      if (accepted.length < freshToGenerate && weakPool.length > 0 && remainingForHardening > 18_000) {
        // Prioriser les items les plus proches du seuil de rigueur
        weakPool.sort((a, b) => b.question.rigorScore - a.question.rigorScore);
        const toFix = weakPool.slice(
          0,
          Math.min(Math.max(1, freshToGenerate - accepted.length + 1), weakPool.length, 6)
        );
        const { systemPrompt, userPrompt } = buildSurgicalHardeningPromptV2({
          weakItems: toFix.map((w) => ({ question: w.question, reasons: w.reasons })),
          distractorPoolAtoms: atoms,
          domain,
        });
        const hardened = await callStructuredJsonModel<{ questions?: Record<string, unknown>[] }>({
          mode,
          systemPrompt,
          userPrompt,
          temperature: 0.25,
          maxTokens: Math.min(6144, toFix.length * 1200 + 1536),
          timeoutMs: Math.min(24_000, remainingForHardening - 5_000),
          validate: (p) => Array.isArray(p?.questions) && p.questions.length > 0,
        });
        if (hardened?.data?.questions) {
          for (let hi = 0; hi < hardened.data.questions.length && accepted.length < freshToGenerate; hi++) {
            const target = toFix[hi];
            if (!target) break;
            const rechecked = normalizeRawQuestionV2({
              raw: hardened.data.questions[hi],
              mode,
              segmentId: segment.segmentId,
              slot: { ...target.slot, passLevel: 2 },
              seed: ledger.length + 77 + hi,
              courseVocabulary: vocab,
            });
            if (!rechecked) continue;
            const rigorV3 = applySentenceRigorAuditV3(
              rechecked.question,
              rechecked.rigor,
              target.slot.targetAtoms
            );
            rechecked.question.rigorScore = rigorV3.score;
            const sig = buildQuestionSignatureV2(rechecked.question);
            const isDup =
              seenFingerprints.has(rechecked.question.fingerprint) ||
              knownSignatures.some((prev) => computeNgramCosineSimilarity(sig, prev) >= 0.66);
            if (isDup) continue;

            if (rigorV3.blockingReasons.length === 0 && rigorV3.score >= 70) {
              seenFingerprints.add(rechecked.question.fingerprint);
              knownSignatures.unshift(sig);
              accepted.push(rechecked.question);
            } else if (rigorV3.blockingReasons.length === 0 && rigorV3.score >= 64) {
              cleanSoftPool.push({ question: rechecked.question, signature: sig });
            }
          }
        }
      }

      // Boucle de complétion garantie multi-passes (jusqu'à 3 passes en micro-vagues parallèles de 4 max)
      const MAX_REFILL_PASSES = 3;
      const refillDedupThresholds = [0.68, 0.72, 0.76];
      for (let refillPass = 0; refillPass < MAX_REFILL_PASSES && accepted.length < freshToGenerate; refillPass++) {
        const remainingForRefill = requestDeadlineMs - Date.now();
        if (remainingForRefill <= 12_000) break;

        const missing = freshToGenerate - accepted.length;
        const refillBuffer = missing <= 3 ? 1 : 2;
        const refillCount = Math.min(8, missing + refillBuffer);
        const refillSlots = planCycleBatchV3({
          allAtoms: atoms,
          activeCoveredAtomIds: [
            ...(track.active_covered_atom_ids || []),
            ...accepted.flatMap((q) => q.atomIds),
          ],
          requestedCount: refillCount,
          archetypesSchedule: ctx.scheduleArchetypes({
            count: refillCount,
            mode,
            selectedFormats: body.selectedFormats,
            formatWeights: body.professorStyle?.formatWeights || null,
            seedOffset: ledger.length + 31 * (refillPass + 1),
          }),
          mode,
          cycleNumber: Number(track.active_cycle_number || 1),
          traversalOrder,
          ledger,
        });

        const refillWaves = buildBalancedWaves(refillSlots);
        const refillWaveTimeout = Math.min(30_000, Math.max(12_000, remainingForRefill - 4_000));
        const refillSettled = await Promise.all(
          refillWaves.map(async ({ off, batchSlots }, wLocalIdx) => {
            const { systemPrompt, userPrompt } = buildInherentRigorPromptV3({
              courseTitle,
              mode,
              domain,
              segmentTitle: segment.title,
              cycleNumber: Number(track.active_cycle_number || 1),
              slots: batchSlots,
              distractorPool: atoms,
              excludedSignatures: knownSignatures.slice(0, 45),
              professorStyleSummary: body.professorStyle?.summaryLabel,
              fewShotExamples: body.professorStyle?.fewShotStructuralExamples,
              caseIdPrefix: `case_${requestId.slice(0, 6)}_refill${refillPass}_${wLocalIdx}`,
            });

            const refillBatch = await callStructuredJsonModel<{
              questions?: Record<string, unknown>[];
            }>({
              mode,
              systemPrompt,
              userPrompt,
              temperature: Math.min(0.46, 0.36 + refillPass * 0.04),
              maxTokens: Math.min(7168, batchSlots.length * 1200 + 1536),
              timeoutMs: refillWaveTimeout,
              validate: (p) => Array.isArray(p?.questions) && p.questions.length > 0,
            });
            return {
              off,
              batchSlots,
              rawQuestions: refillBatch?.data?.questions || [],
            };
          })
        );

        const totalRawInPass = refillSettled.reduce((acc, r) => acc + r.rawQuestions.length, 0);
        if (totalRawInPass === 0) break;

        const dedupThreshold = refillDedupThresholds[refillPass] ?? 0.76;
        for (const { off, batchSlots, rawQuestions } of refillSettled) {
          for (let ri = 0; ri < rawQuestions.length && accepted.length < freshToGenerate; ri++) {
            const slot = batchSlots[ri] || batchSlots[batchSlots.length - 1];
            const base = normalizeRawQuestionV2({
              raw: rawQuestions[ri],
              mode,
              segmentId: segment.segmentId,
              slot: { ...slot, passLevel: Math.min(3, slot.cycleNumber) as 1 | 2 | 3 },
              seed: ledger.length + 200 + refillPass * 30 + off + ri,
              courseVocabulary: vocab,
            });
            if (!base) continue;
            const rigorV3 = applySentenceRigorAuditV3(base.question, base.rigor, slot.targetAtoms);
            base.question.rigorScore = rigorV3.score;
            const sig = buildQuestionSignatureV2(base.question);
            const isDup =
              seenFingerprints.has(base.question.fingerprint) ||
              knownSignatures.some((prev) => computeNgramCosineSimilarity(sig, prev) >= dedupThreshold);
            if (isDup) continue;

            if (rigorV3.blockingReasons.length === 0 && rigorV3.score >= 70) {
              seenFingerprints.add(base.question.fingerprint);
              knownSignatures.unshift(sig);
              accepted.push(base.question);
            } else if (rigorV3.blockingReasons.length === 0 && rigorV3.score >= 64) {
              cleanSoftPool.push({ question: base.question, signature: sig });
            }
          }
        }
      }

      // Dernier recours zéro-corruption : si malgré le durcissement et les refills il manque encore 1-2 QCM,
      // promeut les meilleurs items structurellement irréprochables (0 motif bloquant, uniquement des warnings doux).
      if (accepted.length < freshToGenerate && cleanSoftPool.length > 0) {
        cleanSoftPool.sort((a, b) => b.question.rigorScore - a.question.rigorScore);
        for (const cand of cleanSoftPool) {
          if (accepted.length >= freshToGenerate) break;
          if (
            seenFingerprints.has(cand.question.fingerprint) ||
            knownSignatures.some((prev) => computeNgramCosineSimilarity(cand.signature, prev) >= 0.78)
          ) {
            continue;
          }
          seenFingerprints.add(cand.question.fingerprint);
          knownSignatures.unshift(cand.signature);
          accepted.push(cand.question);
        }
      }

      if (accepted.length === 0) {
        await finalizeAiUnits({ userId, requestId, status: "refunded", plan });
        return json({ error: "Aucun QCM n'a franchi le contrôle d'exigence. Aucun crédit débité." }, 502);
      }

      const humanUnitKind =
        segment.sourceRange.kind === "slide"
          ? "Diapositive"
          : segment.sourceRange.kind === "page"
          ? "Page"
          : "Section";

      const normalizedAccepted = accepted.slice(0, freshToGenerate).map((q) => {
        if (!q.sourceAnchor) return q;
        const rawLabel = (q.sourceAnchor.unitLabel || "").trim();
        const needsHumanLabel = !rawLabel || /^unit[ée]\s+\d+$/i.test(rawLabel);
        if (!needsHumanLabel || typeof q.sourceAnchor.unitIndex !== "number") return q;
        const unitLabel = `${humanUnitKind} ${q.sourceAnchor.unitIndex}`;
        return {
          ...q,
          sourceAnchor: { ...q.sourceAnchor, unitLabel },
          ...(q.sourceRef ? { sourceRef: { ...q.sourceRef, label: unitLabel } } : {}),
        };
      });

      const freshFinal = ctx.shufflePermutableOptions(normalizedAccepted);

      const injectedQuestions: NormalizedQuestionV2[] =
        injectMissedCount > 0 && Array.isArray(track.failed_question_snapshots)
          ? (track.failed_question_snapshots as NormalizedQuestionV2[]).slice(0, injectMissedCount)
          : [];

      const combinedQuestions = [...freshFinal, ...injectedQuestions];

      await supabaseUser.from("qcm_v2_ledger").upsert(
        freshFinal.map((q) => ({
          user_id: userId,
          course_hash: courseHash,
          segment_id: segment.segmentId,
          fingerprint: q.fingerprint,
          atom_ids: q.atomIds,
          archetype: q.archetype,
          cognitive_angle: q.cognitiveAngle,
          signature_text: buildQuestionSignatureV2(q).slice(0, 400),
        })),
        { onConflict: "user_id,fingerprint" }
      );

      const newlyCoveredAtomIds = Array.from(
        new Set([...(track.active_covered_atom_ids || []), ...freshFinal.flatMap((q) => q.atomIds)])
      );
      const newlyCoveredUnits = Array.from(
        new Set([
          ...(track.active_covered_unit_indices || []),
          ...freshFinal
            .map((q) => q.sourceAnchor?.unitIndex)
            .filter((u): u is number => typeof u === "number" && u > 0),
        ])
      );

      const cov = computeCycleCoverage({
        allAtoms: atoms,
        coveredAtomIds: newlyCoveredAtomIds,
        evaluableUnitIndices: evaluableUnits,
        coveredUnitIndices: newlyCoveredUnits,
      });

      const justCompletedBadge = !track.active_cycle_completed && cov.isFullyCovered;
      const completedCyclesCount = justCompletedBadge
        ? Number(track.completed_cycles_count || 0) + 1
        : Number(track.completed_cycles_count || 0);
      const nowIso = new Date().toISOString();

      const avgRigor = Math.round(
        freshFinal.reduce((acc, q) => acc + q.rigorScore, 0) / freshFinal.length
      );

      let savedSession;
      let nextSeq = Number(track.next_session_seq || 1);

      if (appendToSessionId) {
        const { data: existingSess } = await supabaseUser
          .from("qcm_track_sessions")
          .select("*")
          .eq("id", appendToSessionId)
          .eq("user_id", userId)
          .maybeSingle();

        if (existingSess) {
          const mergedQs = [...(existingSess.questions || []), ...combinedQuestions];
          const mergedUnits = Array.from(
            new Set([...(existingSess.covered_unit_indices || []), ...newlyCoveredUnits])
          );
          const { data: updSess } = await supabaseUser
            .from("qcm_track_sessions")
            .update({
              questions: mergedQs,
              total_questions: mergedQs.length,
              covered_unit_indices: mergedUnits,
              target_atom_ids: Array.from(
                new Set([...(existingSess.target_atom_ids || []), ...freshFinal.flatMap((q) => q.atomIds)])
              ),
              avg_rigor_score: avgRigor,
              updated_at: nowIso,
            })
            .eq("id", existingSess.id)
            .eq("user_id", userId)
            .select("*")
            .single();
          savedSession = updSess;
        }
      }

      if (!savedSession) {
        const { data: prevTitlesRows } = await supabaseUser
          .from("qcm_track_sessions")
          .select("custom_title")
          .eq("user_id", userId)
          .eq("segment_id", segment.segmentId)
          .limit(60);

        const sessionKind =
          mode === "concours"
            ? "concours"
            : injectedQuestions.length > 0
            ? "mixte_demande"
            : "inedite";

        const customTitle = buildDistinctSessionTitle({
          sessionNumber: nextSeq,
          cycleNumber: Number(track.active_cycle_number || 1),
          questions: combinedQuestions,
          unitIndices: newlyCoveredUnits,
          sourceKind: segment.sourceRange.kind,
          sessionKind,
          existingTitles: (prevTitlesRows || []).map((r: { custom_title: string }) => r.custom_title),
        });

        const { data: insertedSess, error: insErr } = await supabaseUser
          .from("qcm_track_sessions")
          .insert({
            user_id: userId,
            track_id: track.id,
            course_hash: courseHash,
            segment_id: segment.segmentId,
            cycle_number: Number(track.active_cycle_number || 1),
            session_number: nextSeq,
            custom_title: customTitle,
            mode,
            session_kind: sessionKind,
            target_atom_ids: freshFinal.flatMap((q) => q.atomIds),
            covered_unit_indices: newlyCoveredUnits,
            injected_missed_count: injectedQuestions.length,
            questions: combinedQuestions,
            total_questions: combinedQuestions.length,
            avg_rigor_score: avgRigor,
            status: "in_progress",
          })
          .select("*")
          .single();
        if (insErr) throw insErr;
        savedSession = insertedSess;
        nextSeq += 1;
      }

      const { data: updatedTrack } = await supabaseUser
        .from("qcm_part_tracks")
        .update({
          traversal_order: traversalOrder,
          active_covered_atom_ids: newlyCoveredAtomIds,
          active_covered_unit_indices: newlyCoveredUnits,
          active_coverage_pct: cov.coveragePct,
          active_cycle_completed: cov.isFullyCovered,
          completed_cycles_count: completedCyclesCount,
          next_session_seq: nextSeq,
          updated_at: nowIso,
        })
        .eq("id", track.id)
        .eq("user_id", userId)
        .select("*")
        .single();

      const { count: cycleSessCount } = await supabaseUser
        .from("qcm_track_sessions")
        .select("id", { count: "exact", head: true })
        .eq("track_id", track.id)
        .eq("cycle_number", track.active_cycle_number);

      await supabaseUser.from("qcm_part_coverage_cycles").upsert(
        {
          track_id: track.id,
          user_id: userId,
          course_hash: courseHash,
          segment_id: segment.segmentId,
          cycle_number: Number(track.active_cycle_number || 1),
          traversal_order: traversalOrder,
          status: cov.isFullyCovered ? "completed" : "in_progress",
          coverage_pct: cov.coveragePct,
          covered_atoms_count: cov.coveredAtoms,
          total_atoms_count: cov.totalAtoms,
          covered_units_count: cov.coveredUnits,
          total_units_count: cov.totalUnits,
          sessions_count: cycleSessCount || 1,
          completed_at: cov.isFullyCovered ? nowIso : null,
          updated_at: nowIso,
        },
        { onConflict: "track_id,cycle_number" }
      );

      await finalizeAiUnits({
        userId,
        requestId,
        status: "committed",
        actualUnits: freshFinal.length,
        plan,
      });
      await logPersistentAiRequest({
        userId,
        functionName: "generate-quiz",
        inputChars: freshFinal.length * 420,
        status: 200,
      });

      const pendingMissedCount = Array.isArray(track.failed_question_snapshots)
        ? track.failed_question_snapshots.length
        : 0;

      return json(
        {
          ok: true,
          version: "qcm-v3-tracks",
          session: savedSession,
          track: updatedTrack || track,
          coverage: cov,
          badgeUnlockedNow: justCompletedBadge,
          pendingMissedCount,
          avgRigorScore: avgRigor,
          requestedCount,
          deliveredCount: combinedQuestions.length,
          questions: combinedQuestions,
          remainingDay: reservation.remainingDay,
          remainingMonth: reservation.remainingMonth,
        },
        200
      );
    } catch (err) {
      await finalizeAiUnits({ userId, requestId, status: "refunded", plan });
      throw err;
    }
  }

  // 5. manage_track_session_v3 (get | rename | replay | delete | complete)
  if (action === "manage_track_session_v3") {
    const op = String(body.op || "").toLowerCase().trim();
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    if (!sessionId) return json({ error: "sessionId requis." }, 400);

    if (op === "get") {
      const { data, error } = await supabaseUser
        .from("qcm_track_sessions")
        .select("*")
        .eq("id", sessionId)
        .eq("user_id", userId)
        .single();
      if (error || !data) return json({ error: "Session introuvable." }, 404);
      return json({ ok: true, session: data }, 200);
    }

    if (op === "rename") {
      const nextTitle = String(body.customTitle || "").trim().slice(0, 96);
      if (nextTitle.length < 2) return json({ error: "Nom de session trop court." }, 400);
      const { data, error } = await supabaseUser
        .from("qcm_track_sessions")
        .update({ custom_title: nextTitle, updated_at: new Date().toISOString() })
        .eq("id", sessionId)
        .eq("user_id", userId)
        .select("*")
        .single();
      if (error) throw error;
      return json({ ok: true, session: data }, 200);
    }

    if (op === "replay") {
      const { data, error } = await supabaseUser
        .from("qcm_track_sessions")
        .update({
          user_answers: {},
          answered_count: 0,
          score_out_of_20: null,
          status: "in_progress",
          completed_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", sessionId)
        .eq("user_id", userId)
        .select("*")
        .single();
      if (error) throw error;
      return json({ ok: true, session: data }, 200);
    }

    if (op === "delete") {
      const { data: toDelete } = await supabaseUser
        .from("qcm_track_sessions")
        .select("track_id, cycle_number")
        .eq("id", sessionId)
        .eq("user_id", userId)
        .maybeSingle();

      const { error } = await supabaseUser
        .from("qcm_track_sessions")
        .delete()
        .eq("id", sessionId)
        .eq("user_id", userId);
      if (error) throw error;

      // Recalcul propre du compteur et de la moyenne du cycle archivé (ledger intact)
      if (toDelete?.track_id) {
        const { data: remRows } = await supabaseUser
          .from("qcm_track_sessions")
          .select("score_out_of_20")
          .eq("track_id", toDelete.track_id)
          .eq("cycle_number", toDelete.cycle_number);
        const remList = remRows || [];
        const scored = remList.filter(
          (r: { score_out_of_20: number | null }) => typeof r.score_out_of_20 === "number"
        );
        const nextAvg =
          scored.length > 0
            ? Number(
                (
                  scored.reduce(
                    (acc: number, r: { score_out_of_20: number }) => acc + Number(r.score_out_of_20),
                    0
                  ) / scored.length
                ).toFixed(1)
              )
            : null;
        await supabaseUser
          .from("qcm_part_coverage_cycles")
          .update({
            sessions_count: remList.length,
            avg_score_out_of_20: nextAvg,
            updated_at: new Date().toISOString(),
          })
          .eq("track_id", toDelete.track_id)
          .eq("cycle_number", toDelete.cycle_number);
      }

      return json({ ok: true, deletedId: sessionId }, 200);
    }

    if (op === "complete") {
      const answers =
        body.userAnswers && typeof body.userAnswers === "object" ? body.userAnswers : {};
      const { data: sess, error: rErr } = await supabaseUser
        .from("qcm_track_sessions")
        .select("*")
        .eq("id", sessionId)
        .eq("user_id", userId)
        .single();
      if (rErr || !sess) return json({ error: "Session introuvable." }, 404);

      const qs = Array.isArray(sess.questions) ? (sess.questions as NormalizedQuestionV2[]) : [];
      let pts = 0;
      let answered = 0;
      const failedQuestions: NormalizedQuestionV2[] = [];
      const masteredAtomIds = new Set<string>();
      const failedAtomIds = new Set<string>();

      for (const q of qs) {
        const a = answers[q.id] as { validated?: boolean; isCorrect?: boolean; discordanceScore?: number } | undefined;
        if (a?.validated) answered++;
        const qPts =
          typeof a?.discordanceScore === "number" ? a.discordanceScore : a?.isCorrect ? 1 : 0;
        pts += qPts;
        if (a?.isCorrect) {
          (q.atomIds || []).forEach((id) => masteredAtomIds.add(id));
        } else {
          failedQuestions.push(q);
          (q.atomIds || []).forEach((id) => failedAtomIds.add(id));
        }
      }

      const scoreOutOf20 = qs.length > 0 ? Number(((pts / qs.length) * 20).toFixed(1)) : 0;
      const nowIso = new Date().toISOString();

      const { data: updatedSess } = await supabaseUser
        .from("qcm_track_sessions")
        .update({
          user_answers: answers,
          answered_count: answered,
          score_out_of_20: scoreOutOf20,
          status: "completed",
          completed_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", sessionId)
        .eq("user_id", userId)
        .select("*")
        .single();

      let pendingMissedCount = failedQuestions.length;
      if (sess.track_id) {
        const { data: tr } = await supabaseUser
          .from("qcm_part_tracks")
          .select("mastered_atom_ids, failed_atom_ids, failed_question_snapshots")
          .eq("id", sess.track_id)
          .eq("user_id", userId)
          .maybeSingle();

        if (tr) {
          const prevSnaps = Array.isArray(tr.failed_question_snapshots)
            ? (tr.failed_question_snapshots as NormalizedQuestionV2[])
            : [];
          const succeededFps = new Set(
            qs.filter((q) => Boolean(answers[q.id]?.isCorrect)).map((q) => q.fingerprint)
          );
          const mergedMap = new Map<string, NormalizedQuestionV2>();
          for (const s of prevSnaps) {
            if (s.fingerprint && !succeededFps.has(s.fingerprint)) mergedMap.set(s.fingerprint, s);
          }
          for (const fq of failedQuestions) {
            if (fq.fingerprint) mergedMap.set(fq.fingerprint, fq);
          }
          const nextSnaps = Array.from(mergedMap.values()).slice(0, 60);
          pendingMissedCount = nextSnaps.length;

          const nextMastered = Array.from(
            new Set([...(tr.mastered_atom_ids || []), ...Array.from(masteredAtomIds)])
          );
          const nextFailed = Array.from(
            new Set([
              ...(tr.failed_atom_ids || []).filter((id: string) => !masteredAtomIds.has(id)),
              ...Array.from(failedAtomIds),
            ])
          );

          await supabaseUser
            .from("qcm_part_tracks")
            .update({
              mastered_atom_ids: nextMastered,
              failed_atom_ids: nextFailed,
              failed_question_snapshots: nextSnaps,
              updated_at: nowIso,
            })
            .eq("id", sess.track_id)
            .eq("user_id", userId);
        }

        const { data: cycleScores } = await supabaseUser
          .from("qcm_track_sessions")
          .select("score_out_of_20")
          .eq("track_id", sess.track_id)
          .eq("cycle_number", sess.cycle_number)
          .not("score_out_of_20", "is", null);

        if (cycleScores && cycleScores.length > 0) {
          const avg = Number(
            (
              cycleScores.reduce(
                (acc: number, r: { score_out_of_20: number }) => acc + Number(r.score_out_of_20 || 0),
                0
              ) / cycleScores.length
            ).toFixed(1)
          );
          await supabaseUser
            .from("qcm_part_coverage_cycles")
            .update({ avg_score_out_of_20: avg, updated_at: nowIso })
            .eq("track_id", sess.track_id)
            .eq("cycle_number", sess.cycle_number);
        }
      }

      return json(
        {
          ok: true,
          session: updatedSess,
          scoreOutOf20,
          pendingMissedCount,
        },
        200
      );
    }

    return json({ error: "Opération inconnue (get | rename | replay | delete | complete)." }, 400);
  }

  return null;
}

export { fnv1aHash, LETTERS_V2 };
export type { OptionLetterV2 };
