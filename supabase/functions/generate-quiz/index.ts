// supabase/functions/generate-quiz/index.ts
// ============================================================================
// PASSERELLE IA CANONIQUE QCM v2 UNIVERSEL + EXAMEN BLANC
// - 2 modes QCM stricts : "entrainement" | "concours" (mode 45/60 supprimé)
// - Actions v2 :
//     1) segment_course_v2       : indexation slides/pages + découpage sémantique persisté (cache DB = 0 crédit)
//     2) compile_segment_atoms_v2: extraction des puces atomiques RemNote par segment (cache DB = 0 crédit)
//     3) generate_qcm_v2         : génération exigeante depuis puces + verrou anti-facilité + durcissement chirurgical + ledger perpétuel
//     4) get_course_manifest_v2  : lecture du manifeste, des slides/pages et de l'état de couverture (0 crédit)
// - Préserve les actions Examen Blanc + extract_professor_style (universalisé) + generate_qcm_raw (pont transitoire)
// ============================================================================

import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.56.1";
import { callAI, hasAiKey } from "../_shared/llm.ts";
import { getCorsHeaders } from "../_shared/auth-guard.ts";
import { tryLoadIndexedCourseText } from "../_shared/pdfPageTextUtils.ts";
import { sanitizeUserString } from "../_shared/medical-input-guard.ts";
import {
  canUseSonnetPriority,
  checkExamAiActionAccess,
  checkPersistentAiRateLimit,
  finalizeAiUnits,
  finalizeExamAiAction,
  getUserPlanInfo,
  logPersistentAiRequest,
  reserveAiUnits,
} from "../_shared/plan-utils.ts";
import {
  handleAuditExamAnnale,
  handleGenerateExamenBlancBlock,
  handleVisionOcrExtract,
} from "../_shared/examen-blanc-ai.ts";
import {
  callGemini25Json,
  callSonnet46Json,
  getAiPoolSummary,
  getLastPoolError,
} from "../_shared/sonnet-pool.ts";
import {
  buildAtomExtractionPrompt,
  buildBalancedSegmentsDeterministic,
  buildQuestionSignatureV2,
  buildRigorousQcmPromptV2,
  buildSemanticSegmentationPrompt,
  buildSurgicalHardeningPromptV2,
  computeNgramCosineSimilarity,
  detectDomainProfile,
  extractSignificantTokens,
  fnv1aHash,
  LETTERS_V2,
  materializeAiSegments,
  normalizeRawQuestionV2,
  parseDocumentIntoUnits,
  planRenewalBatch,
  sanitizeExtractedAtoms,
  type CourseDocumentUnit,
  type CourseSegmentV2,
  type DomainProfile,
  type KnowledgeAtom,
  type LedgerEntryV2,
  type NormalizedQuestionV2,
  type OptionLetterV2,
  type QcmModeV2,
  type QuestionArchetypeV2,
} from "../_shared/qcm-v2-core.ts";
import { handleQcmV3Action } from "../_shared/qcm-v3-handlers.ts";

const MAX_QCM_PER_AI_CALL = 4;

function createUserScopedSupabase(req: Request) {
  const supabaseUrl =
    typeof Deno !== "undefined" ? Deno.env.get("SUPABASE_URL") || "" : "";
  const supabaseAnonKey =
    typeof Deno !== "undefined" ? Deno.env.get("SUPABASE_ANON_KEY") || "" : "";
  const authHeader = req.headers.get("Authorization") || "";
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: authHeader ? { Authorization: authHeader } : {},
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getSafeRequestId(raw: unknown): string {
  if (typeof raw === "string" && raw.trim().length >= 8) {
    return raw.trim().slice(0, 80);
  }
  return crypto.randomUUID();
}

function normalizeArchetypeInput(raw: unknown): QuestionArchetypeV2 | null {
  const s = String(raw || "").toLowerCase().trim();
  if (s === "election") return "election";
  if (s === "censure") return "censure";
  if (s === "complement_multiple" || s === "choix_multiple" || s === "election_censure") {
    return "complement_multiple";
  }
  if (s === "groupage") return "groupage";
  if (s === "jumelage") return "jumelage";
  if (s === "association") return "association";
  if (s === "cas_applique" || s === "cas_clinique") return "cas_applique";
  return null;
}

function scheduleArchetypesV2(params: {
  count: number;
  mode: QcmModeV2;
  selectedFormats?: unknown[];
  formatWeights?: Record<string, number> | null;
  seedOffset?: number;
}): QuestionArchetypeV2[] {
  const { count, mode, selectedFormats, formatWeights, seedOffset = 0 } = params;

  // 1. Si poids d'annale fournis, respecter leur distribution proportionnelle exacte
  if (formatWeights && typeof formatWeights === "object") {
    const entries: Array<{ arch: QuestionArchetypeV2; w: number }> = [];
    for (const [k, v] of Object.entries(formatWeights)) {
      const arch = normalizeArchetypeInput(k);
      const w = Number(v);
      if (arch && Number.isFinite(w) && w > 0) {
        const existing = entries.find((e) => e.arch === arch);
        if (existing) existing.w += w;
        else entries.push({ arch, w });
      }
    }
    const totalW = entries.reduce((acc, e) => acc + e.w, 0);
    if (totalW > 0) {
      const quotas = entries.map((e) => {
        const exact = (e.w / totalW) * count;
        return { arch: e.arch, n: Math.floor(exact), rem: exact - Math.floor(exact) };
      });
      let assigned = quotas.reduce((acc, q) => acc + q.n, 0);
      quotas.sort((a, b) => b.rem - a.rem);
      for (let i = 0; assigned < count && i < quotas.length; i++, assigned++) {
        quotas[i].n++;
      }
      const out: QuestionArchetypeV2[] = [];
      let guard = 0;
      while (out.length < count && guard < count * 5) {
        guard++;
        for (const q of quotas) {
          if (q.n > 0 && out.length < count) {
            out.push(q.arch);
            q.n--;
          }
        }
      }
      if (out.length === count) return out;
    }
  }

  // 2. Sélection manuelle explicite
  const manual = Array.isArray(selectedFormats)
    ? selectedFormats
        .map(normalizeArchetypeInput)
        .filter((x): x is QuestionArchetypeV2 => x !== null)
    : [];
  if (manual.length > 0) {
    return Array.from({ length: count }, (_, i) => manual[(i + seedOffset) % manual.length]);
  }

  // 3. Répartition docimologique par défaut (différenciée Entraînement vs Concours)
  const pool: QuestionArchetypeV2[] =
    mode === "concours"
      ? [
          "complement_multiple",
          "censure",
          "cas_applique",
          "groupage",
          "jumelage",
          "association",
          "election",
        ]
      : ["election", "censure", "complement_multiple", "groupage", "jumelage"];

  return Array.from({ length: count }, (_, i) => pool[(i + seedOffset) % pool.length]);
}

/**
 * Mélange Fisher-Yates + anti-répétition de lettre gagnante (A-A-A interdit)
 * STRICTEMENT limité aux formats à options permutables.
 * Ne touche JAMAIS aux grilles optiques fixes (groupage, jumelage, association).
 */
function shufflePermutableOptionsSafeV2(questions: NormalizedQuestionV2[]): NormalizedQuestionV2[] {
  const counts: Record<OptionLetterV2, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  let prevSingle: OptionLetterV2 | null = null;
  let streak = 0;

  return questions.map((q) => {
    if (
      q.archetype === "groupage" ||
      q.archetype === "jumelage" ||
      q.archetype === "association" ||
      q.options.length !== 5
    ) {
      return q;
    }

    const shuffleOnce = () => {
      const copy = [...q.options];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      const relabeled = copy.map((o, idx) => ({ ...o, letter: LETTERS_V2[idx] }));
      const winners = relabeled.filter((o) => o.isCorrect).map((o) => o.letter);
      return { relabeled, winners };
    };

    let best = shuffleOnce();
    if (best.winners.length === 1) {
      for (let attempt = 0; attempt < 6; attempt++) {
        const candLet = best.winners[0];
        const createsStreak = prevSingle === candLet && streak >= 1;
        const overused = counts[candLet] > Math.ceil(questions.length / 5);
        if (!createsStreak && !overused) break;
        best = shuffleOnce();
      }
      const finalLet = best.winners[0];
      if (finalLet === prevSingle) streak++;
      else {
        prevSingle = finalLet;
        streak = 1;
      }
      counts[finalLet]++;
    }

    return {
      ...q,
      options: best.relabeled,
      correctLetters: best.winners,
    };
  });
}

async function callStructuredJsonModel<T>(params: {
  mode: QcmModeV2 | "utility";
  systemPrompt: string;
  userPrompt: string;
  cachedCoursePrefix?: string;
  temperature: number;
  maxTokens?: number;
  validate?: (payload: T) => boolean;
}): Promise<{ data: T; model: string } | null> {
  const {
    mode,
    systemPrompt,
    userPrompt,
    cachedCoursePrefix,
    temperature,
    maxTokens = 8192,
    validate,
  } = params;

  const expertModelEnv = Deno.env.get("OPENROUTER_QCM_EXPERT_MODEL")?.trim() || "";

  // Mode concours avec Sonnet explicitement configuré
  if (mode === "concours" && expertModelEnv && /sonnet|opus/i.test(expertModelEnv)) {
    const sonnetRes = await callSonnet46Json<T>({
      systemPrompt,
      userPrompt,
      cachedCoursePrefix,
      temperature,
      maxTokens,
      timeoutMs: 42000,
      validate,
    });
    if (sonnetRes?.data) return { data: sonnetRes.data, model: sonnetRes.model };
  }

  // Gemini Flash / Expert économique avec thinking adapté au niveau d'exigence
  const thinkingLevel = mode === "concours" ? "MEDIUM" : "LOW";
  const modelOverride =
    mode === "concours" && expertModelEnv ? expertModelEnv : undefined;

  const geminiRes = await callGemini25Json<T>({
    systemPrompt,
    userPrompt,
    cachedCoursePrefix,
    modelOverride,
    thinkingLevel,
    temperature,
    maxTokens,
    timeoutMs: mode === "concours" ? 38000 : 32000,
    validate,
  });
  if (geminiRes?.data) return { data: geminiRes.data, model: geminiRes.model };

  // Repli Sonnet si disponible et Gemini indisponible
  if (mode !== "utility") {
    const sonnetFallback = await callSonnet46Json<T>({
      systemPrompt,
      userPrompt,
      cachedCoursePrefix,
      temperature,
      maxTokens,
      timeoutMs: 40000,
      validate,
    });
    if (sonnetFallback?.data) return { data: sonnetFallback.data, model: sonnetFallback.model };
  }

  // Repli OpenAI / passerelle générique
  if (hasAiKey()) {
    const fallbackRes = await callAI({
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: cachedCoursePrefix ? `${cachedCoursePrefix}\n\n${userPrompt}` : userPrompt,
        },
      ],
      response_format: { type: "json_object" },
      temperature,
      max_tokens: maxTokens,
    });
    if (fallbackRes.ok) {
      const payload = await fallbackRes.json();
      const raw = String(payload?.choices?.[0]?.message?.content || "")
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();
      try {
        const parsed = JSON.parse(raw) as T;
        if (!validate || validate(parsed)) {
          return { data: parsed, model: "fallback-gateway" };
        }
      } catch {
        // ignore parse error
      }
    }
  }

  return null;
}

/**
 * Compile et met en cache les puces atomiques RemNote d'un segment isolé.
 * Ne relit JAMAIS le reste du cours.
 */
async function ensureSegmentAtomsCompiled(params: {
  supabaseUser: ReturnType<typeof createUserScopedSupabase>;
  userId: string;
  courseTitle: string;
  segment: CourseSegmentV2;
  domain: DomainProfile;
  forceRecompute?: boolean;
}): Promise<{ atoms: KnowledgeAtom[]; compiledNow: boolean }> {
  const { supabaseUser, userId, courseTitle, segment, domain, forceRecompute = false } = params;

  if (!forceRecompute && Array.isArray(segment.atoms) && segment.atoms.length >= 4) {
    return { atoms: segment.atoms, compiledNow: false };
  }

  // Vérifier le cache DB si non déjà présent dans l'objet en mémoire
  if (!forceRecompute) {
    const { data: row } = await supabaseUser
      .from("qcm_course_segments")
      .select("atoms")
      .eq("user_id", userId)
      .eq("segment_id", segment.segmentId)
      .maybeSingle();

    if (row && Array.isArray(row.atoms) && row.atoms.length >= 4) {
      return { atoms: row.atoms as KnowledgeAtom[], compiledNow: false };
    }
  }

  const { systemPrompt, userPrompt } = buildAtomExtractionPrompt({
    courseTitle,
    segment,
    domain,
  });

  const aiRes = await callStructuredJsonModel<{ atoms?: unknown[] }>({
    mode: "utility",
    systemPrompt,
    userPrompt,
    temperature: 0.15,
    maxTokens: 6144,
    validate: (p) => Array.isArray(p?.atoms) && p.atoms.length >= 3,
  });

  const atoms = aiRes?.data?.atoms
    ? sanitizeExtractedAtoms(segment.segmentId, aiRes.data.atoms)
    : [];

  if (atoms.length > 0) {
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

  return { atoms, compiledNow: atoms.length > 0 };
}

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Méthode non autorisée" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json", Allow: "POST, OPTIONS" },
    });
  }

  const json = (payload: unknown, status = 200) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const userInfo = await getUserPlanInfo(req);
    if (!userInfo) {
      return json({ error: "Authentification requise" }, 401);
    }

    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "Requête invalide" }, 400);
    }

    const accessError = await checkExamAiActionAccess(userInfo, body);
    if (accessError) return accessError;

    // ========================================================================
    // ROUTES EXAMEN BLANC PRÉSERVÉES À L'IDENTIQUE
    // ========================================================================
    if (body.action === "pool_status") {
      return json({ ok: true, pool: getAiPoolSummary() }, 200);
    }
    if (body.action === "vision_ocr_extract") {
      const ocrRes = await handleVisionOcrExtract(body);
      return json(ocrRes, ocrRes.error ? ocrRes.status || 500 : 200);
    }
    if (body.action === "generate_examen_blanc_block") {
      // Verrou serveur : Sonnet 4.6 Critic réservé exclusivement aux plans Napoléon (pro) et admin
      const gatedBody = {
        ...body,
        enableSonnetCritic: canUseSonnetPriority(userInfo.plan),
      };
      const inputChars =
        typeof body.lessonContent === "string"
          ? body.lessonContent.length
          : typeof body.courseContent === "string"
          ? body.courseContent.length
          : 0;
      try {
        const genRes = await handleGenerateExamenBlancBlock(gatedBody);
        const failed = Boolean(genRes.error);
        const actualUnits =
          Array.isArray(genRes.block?.items) && genRes.block.items.length > 0
            ? genRes.block.items.length
            : undefined;
        await finalizeExamAiAction(userInfo, body, failed ? "refunded" : "committed", actualUnits);
        await logPersistentAiRequest({
          userId: userInfo.userId,
          functionName: "generate-quiz-examen-blanc",
          inputChars,
          status: failed ? genRes.status || 500 : 200,
        });
        return json(genRes, failed ? genRes.status || 500 : 200);
      } catch (err) {
        await finalizeExamAiAction(userInfo, body, "refunded");
        await logPersistentAiRequest({
          userId: userInfo.userId,
          functionName: "generate-quiz-examen-blanc",
          inputChars,
          status: 500,
        });
        throw err;
      }
    }
    if (body.action === "audit_exam_annale") {
      const auditRes = await handleAuditExamAnnale(body);
      return json(auditRes, auditRes.error ? auditRes.status || 500 : 200);
    }

    const supabaseUser = createUserScopedSupabase(req);

    // ========================================================================
    // ROUTES QCM v3 : TRACKS, MULTI-COUVERTURES (C1..CN) & HISTORIQUE SESSIONS
    // ========================================================================
    const v3Response = await handleQcmV3Action({
      supabaseUser,
      userId: userInfo.userId,
      plan: userInfo.plan,
      body,
      json,
      callStructuredJsonModel,
      scheduleArchetypes: scheduleArchetypesV2,
      shufflePermutableOptions: shufflePermutableOptionsSafeV2,
    });
    if (v3Response) return v3Response;

    // ========================================================================
    // ACTION v2.1 : get_course_manifest_v2 (0 crédit IA — lecture cache + slides)
    // ========================================================================
    if (body.action === "get_course_manifest_v2") {
      const courseHash = typeof body.courseHash === "string" ? body.courseHash.trim() : "";
      const courseId = typeof body.courseId === "string" ? body.courseId.trim() : "";
      if (!courseHash && !courseId) {
        return json({ error: "courseHash ou courseId requis." }, 400);
      }

      let q = supabaseUser
        .from("qcm_course_manifests")
        .select("*")
        .eq("user_id", userInfo.userId)
        .order("updated_at", { ascending: false })
        .limit(1);
      q = courseHash ? q.eq("course_hash", courseHash) : q.eq("course_id", courseId);

      const { data: manifests, error: mErr } = await q;
      if (mErr) throw mErr;
      const manifest = manifests?.[0] || null;
      if (!manifest) return json({ ok: true, found: false }, 200);

      const { data: segRows, error: sErr } = await supabaseUser
        .from("qcm_course_segments")
        .select("*")
        .eq("manifest_id", manifest.id)
        .eq("user_id", userInfo.userId)
        .order("segment_index", { ascending: true });
      if (sErr) throw sErr;

      const { data: ledgerRows } = await supabaseUser
        .from("qcm_v2_ledger")
        .select("segment_id")
        .eq("user_id", userInfo.userId)
        .eq("course_hash", manifest.course_hash);

      const ledgerCounts: Record<string, number> = {};
      for (const lr of ledgerRows || []) {
        const sid = String(lr.segment_id || "full");
        ledgerCounts[sid] = (ledgerCounts[sid] || 0) + 1;
      }

      const segments: CourseSegmentV2[] = (segRows || []).map((r) => ({
        segmentId: r.segment_id,
        index: r.segment_index,
        title: r.title,
        thematicSummary: r.thematic_summary,
        content: r.content,
        contentHash: r.content_hash,
        wordCount: r.word_count,
        sourceRange: {
          kind: r.source_kind,
          startUnit: r.start_unit,
          endUnit: r.end_unit,
        },
        recommendedInitialCount: r.recommended_initial_count,
        atoms: Array.isArray(r.atoms) ? r.atoms : [],
      }));

      return json(
        {
          ok: true,
          found: true,
          courseHash: manifest.course_hash,
          courseTitle: manifest.course_title,
          domain: manifest.domain_profile,
          units: manifest.units || [],
          segments,
          ledgerCounts,
        },
        200
      );
    }

    // ========================================================================
    // ACTION v2.2 : segment_course_v2 (1 passe IA légère + mise en cache DB)
    // ========================================================================
    if (body.action === "segment_course_v2") {
      const courseTitle = sanitizeUserString(body.courseTitle || "Cours universitaire", 160).trim();
      let courseContent = sanitizeUserString(body.courseContent || "", 260_000).trim();
      const courseId = typeof body.courseId === "string" ? body.courseId.trim().slice(0, 120) : null;
      const forceRecompute = Boolean(body.forceRecompute);

      // Si des pages [PAGE N] indexées existent pour ce cours, les utiliser pour un alignement 1:1 avec le lecteur PDF
      if (courseId) {
        const indexedPages = await tryLoadIndexedCourseText(supabaseUser, courseId, {
          maxChars: 260_000,
        });
        if (indexedPages?.text && indexedPages.text.length >= 60) {
          courseContent = indexedPages.text;
        }
      }

      if (courseContent.length < 60) {
        return json({ error: "Le texte du cours est trop court pour être découpé." }, 400);
      }

      const courseHash = fnv1aHash(courseContent, "chash");

      // Retour instantané depuis le cache DB (0 crédit IA !)
      if (!forceRecompute) {
        const { data: existingManifest } = await supabaseUser
          .from("qcm_course_manifests")
          .select("*")
          .eq("user_id", userInfo.userId)
          .eq("course_hash", courseHash)
          .maybeSingle();

        if (existingManifest) {
          const { data: cachedSegs } = await supabaseUser
            .from("qcm_course_segments")
            .select("*")
            .eq("manifest_id", existingManifest.id)
            .eq("user_id", userInfo.userId)
            .order("segment_index", { ascending: true });

          if (cachedSegs && cachedSegs.length > 0) {
            return json(
              {
                ok: true,
                cached: true,
                courseHash,
                domain: existingManifest.domain_profile,
                units: existingManifest.units || [],
                segments: cachedSegs.map((r) => ({
                  segmentId: r.segment_id,
                  index: r.segment_index,
                  title: r.title,
                  thematicSummary: r.thematic_summary,
                  content: r.content,
                  contentHash: r.content_hash,
                  wordCount: r.word_count,
                  sourceRange: {
                    kind: r.source_kind,
                    startUnit: r.start_unit,
                    endUnit: r.end_unit,
                  },
                  recommendedInitialCount: r.recommended_initial_count,
                  atoms: Array.isArray(r.atoms) ? r.atoms : [],
                })),
              },
              200
            );
          }
        }
      }

      const units: CourseDocumentUnit[] = parseDocumentIntoUnits(courseContent);
      const domain: DomainProfile = detectDomainProfile(courseTitle, courseContent);
      const totalWords = units.reduce((acc, u) => acc + u.wordCount, 0);

      let segments: CourseSegmentV2[] = [];
      let usedAiSegmentation = false;

      if (units.length >= 3 && totalWords >= 500) {
        const requestId = getSafeRequestId(body.requestId);
        const reservation = await reserveAiUnits({
          userId: userInfo.userId,
          requestId,
          feature: "qcm_std",
          units: 1,
          plan: userInfo.plan,
        });

        if (reservation.allowed) {
          try {
            const { systemPrompt, userPrompt } = buildSemanticSegmentationPrompt({
              courseTitle,
              units,
              domain,
            });
            const aiSeg = await callStructuredJsonModel<{
              segments?: Array<{
                title?: string;
                thematicSummary?: string;
                startUnit?: number;
                endUnit?: number;
              }>;
            }>({
              mode: "utility",
              systemPrompt,
              userPrompt,
              temperature: 0.1,
              maxTokens: 2048,
              validate: (p) => Array.isArray(p?.segments) && p.segments.length >= 1,
            });

            if (aiSeg?.data?.segments?.length) {
              segments = materializeAiSegments(courseTitle, units, aiSeg.data.segments);
              usedAiSegmentation = true;
              await finalizeAiUnits({
                userId: userInfo.userId,
                requestId,
                status: "committed",
                actualUnits: 1,
                plan: userInfo.plan,
              });
            } else {
              await finalizeAiUnits({
                userId: userInfo.userId,
                requestId,
                status: "refunded",
                plan: userInfo.plan,
              });
            }
          } catch {
            await finalizeAiUnits({
              userId: userInfo.userId,
              requestId,
              status: "refunded",
              plan: userInfo.plan,
            });
          }
        }
      }

      if (segments.length === 0) {
        segments = buildBalancedSegmentsDeterministic(courseTitle, units);
      }

      // Persistance du manifeste + des segments (pour ne plus jamais relire tout le cours)
      const nowIso = new Date().toISOString();
      const { data: upsertedManifest, error: upErr } = await supabaseUser
        .from("qcm_course_manifests")
        .upsert(
          {
            user_id: userInfo.userId,
            course_id: courseId,
            course_title: courseTitle,
            course_hash: courseHash,
            domain_profile: domain,
            units,
            total_words: totalWords,
            updated_at: nowIso,
          },
          { onConflict: "user_id,course_hash" }
        )
        .select("id")
        .single();

      if (!upErr && upsertedManifest?.id) {
        await supabaseUser
          .from("qcm_course_segments")
          .delete()
          .eq("manifest_id", upsertedManifest.id)
          .eq("user_id", userInfo.userId);

        const segRows = segments.map((s) => ({
          manifest_id: upsertedManifest.id,
          user_id: userInfo.userId,
          course_hash: courseHash,
          segment_id: s.segmentId,
          segment_index: s.index,
          title: s.title,
          thematic_summary: s.thematicSummary,
          content: s.content,
          content_hash: s.contentHash,
          word_count: s.wordCount,
          source_kind: s.sourceRange.kind,
          start_unit: s.sourceRange.startUnit,
          end_unit: s.sourceRange.endUnit,
          recommended_initial_count: s.recommendedInitialCount,
          atoms: s.atoms || [],
          updated_at: nowIso,
        }));
        await supabaseUser.from("qcm_course_segments").insert(segRows);
      }

      return json(
        {
          ok: true,
          cached: false,
          usedAiSegmentation,
          courseHash,
          domain,
          units,
          segments,
        },
        200
      );
    }

    // ========================================================================
    // ACTION v2.3 : compile_segment_atoms_v2 (Puces RemNote par partie isolée)
    // ========================================================================
    if (body.action === "compile_segment_atoms_v2") {
      const segmentId = typeof body.segmentId === "string" ? body.segmentId.trim() : "";
      const forceRecompute = Boolean(body.forceRecompute);
      if (!segmentId) return json({ error: "segmentId obligatoire." }, 400);

      const { data: segRow, error: sErr } = await supabaseUser
        .from("qcm_course_segments")
        .select("*, qcm_course_manifests(course_title, domain_profile)")
        .eq("user_id", userInfo.userId)
        .eq("segment_id", segmentId)
        .maybeSingle();

      if (sErr || !segRow) {
        return json({ error: "Segment introuvable. Découpez d'abord le cours." }, 404);
      }

      const manifestMeta = (segRow.qcm_course_manifests || {}) as {
        course_title?: string;
        domain_profile?: DomainProfile;
      };
      const courseTitle = manifestMeta.course_title || "Cours universitaire";
      const domain =
        manifestMeta.domain_profile || detectDomainProfile(courseTitle, segRow.content);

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
        atoms: Array.isArray(segRow.atoms) ? segRow.atoms : [],
      };

      const { atoms, compiledNow } = await ensureSegmentAtomsCompiled({
        supabaseUser,
        userId: userInfo.userId,
        courseTitle,
        segment,
        domain,
        forceRecompute,
      });

      return json(
        {
          ok: true,
          cached: !compiledNow,
          segmentId,
          atomCount: atoms.length,
          atoms,
        },
        200
      );
    }

    // ========================================================================
    // ACTION v2.4 : generate_qcm_v2 (MOTEUR PRINCIPAL — 2 MODES + BOUCLE +5/+10)
    // ========================================================================
    if (body.action === "generate_qcm_v2") {
      const rawMode = String(body.mode || "entrainement").toLowerCase().trim();
      if (rawMode === "faculte") {
        return json(
          { error: "Le mode Épreuve 45/60 a été supprimé. Utilisez 'entrainement' ou 'concours'." },
          400
        );
      }
      const mode: QcmModeV2 = rawMode === "concours" ? "concours" : "entrainement";

      const rawCount = Number(body.questionCount ?? 10);
      if (!Number.isFinite(rawCount) || rawCount < 1) {
        return json({ error: "questionCount invalide (entier entre 1 et 30)." }, 400);
      }
      const requestedCount = Math.max(1, Math.min(30, Math.floor(rawCount)));
      const requestId = getSafeRequestId(body.requestId);

      const withinRateLimit = await checkPersistentAiRateLimit(
        userInfo.userId,
        "generate-quiz",
        userInfo.plan,
        60,
        45
      );
      if (!withinRateLimit) {
        return json({ error: "Trop de requêtes récentes. Patientez quelques minutes." }, 429);
      }

      const feature = mode === "concours" ? "qcm_expert" : "qcm_std";
      const reservation = await reserveAiUnits({
        userId: userInfo.userId,
        requestId,
        feature,
        units: requestedCount,
        plan: userInfo.plan,
      });
      if (!reservation.allowed) {
        return json(
          {
            error: "Quota QCM atteint.",
            message: `Il vous reste ${reservation.remainingDay} QCM aujourd'hui (${reservation.remainingMonth} ce mois-ci).`,
            remainingDay: reservation.remainingDay,
            remainingMonth: reservation.remainingMonth,
            upgradeRequired: userInfo.plan === "gratuit",
          },
          429
        );
      }

      try {
        let courseTitle = sanitizeUserString(body.courseTitle || "Cours universitaire", 160).trim();
        let courseHash = typeof body.courseHash === "string" ? body.courseHash.trim() : "";
        let domain: DomainProfile | null = null;
        let targetSegments: CourseSegmentV2[] = [];

        // A. Chargement isolé depuis les segments persistés (jamais tout le cours en entraînement !)
        const requestedSegmentId =
          typeof body.segmentId === "string" ? body.segmentId.trim() : "";
        const requestedSegmentIds = Array.isArray(body.segmentIds)
          ? body.segmentIds.map((s: unknown) => String(s || "").trim()).filter(Boolean)
          : requestedSegmentId
          ? [requestedSegmentId]
          : [];

        if (mode === "entrainement" && requestedSegmentIds.length > 0) {
          const { data: segRows } = await supabaseUser
            .from("qcm_course_segments")
            .select("*, qcm_course_manifests(course_title, course_hash, domain_profile)")
            .eq("user_id", userInfo.userId)
            .in("segment_id", requestedSegmentIds)
            .order("segment_index", { ascending: true });

          if (segRows && segRows.length > 0) {
            const meta = (segRows[0].qcm_course_manifests || {}) as {
              course_title?: string;
              course_hash?: string;
              domain_profile?: DomainProfile;
            };
            if (meta.course_title) courseTitle = meta.course_title;
            if (meta.course_hash) courseHash = meta.course_hash;
            if (meta.domain_profile) domain = meta.domain_profile;
            targetSegments = segRows.map((r) => ({
              segmentId: r.segment_id,
              index: r.segment_index,
              title: r.title,
              thematicSummary: r.thematic_summary,
              content: r.content,
              contentHash: r.content_hash,
              wordCount: r.word_count,
              sourceRange: {
                kind: r.source_kind,
                startUnit: r.start_unit,
                endUnit: r.end_unit,
              },
              recommendedInitialCount: r.recommended_initial_count,
              atoms: Array.isArray(r.atoms) ? r.atoms : [],
            }));
          }
        } else if (courseHash) {
          const { data: manifest } = await supabaseUser
            .from("qcm_course_manifests")
            .select("id, course_title, domain_profile")
            .eq("user_id", userInfo.userId)
            .eq("course_hash", courseHash)
            .maybeSingle();

          if (manifest) {
            courseTitle = manifest.course_title || courseTitle;
            domain = manifest.domain_profile || null;
            const { data: allSegs } = await supabaseUser
              .from("qcm_course_segments")
              .select("*")
              .eq("manifest_id", manifest.id)
              .eq("user_id", userInfo.userId)
              .order("segment_index", { ascending: true });

            if (allSegs && allSegs.length > 0) {
              targetSegments = allSegs.map((r) => ({
                segmentId: r.segment_id,
                index: r.segment_index,
                title: r.title,
                thematicSummary: r.thematic_summary,
                content: r.content,
                contentHash: r.content_hash,
                wordCount: r.word_count,
                sourceRange: {
                  kind: r.source_kind,
                  startUnit: r.start_unit,
                  endUnit: r.end_unit,
                },
                recommendedInitialCount: r.recommended_initial_count,
                atoms: Array.isArray(r.atoms) ? r.atoms : [],
              }));
            }
          }
        }

        // B. Repli propre si le client envoie un segment ou cours inline (hors-ligne / 1re génération directe)
        if (targetSegments.length === 0) {
          const inlineText = sanitizeUserString(
            body.segmentContent || body.courseContent || "",
            160_000
          ).trim();
          if (inlineText.length < 60) {
            await finalizeAiUnits({
              userId: userInfo.userId,
              requestId,
              status: "refunded",
              plan: userInfo.plan,
            });
            return json({ error: "Segment ou contenu de cours manquant." }, 400);
          }
          courseHash = courseHash || fnv1aHash(inlineText, "chash");
          domain = detectDomainProfile(courseTitle, inlineText);
          const units = parseDocumentIntoUnits(inlineText);
          targetSegments = buildBalancedSegmentsDeterministic(courseTitle, units);
          if (mode === "entrainement" && typeof body.segmentIndex === "number") {
            const idx = Math.max(0, Math.min(targetSegments.length - 1, Math.floor(body.segmentIndex)));
            targetSegments = [targetSegments[idx]];
          }
        }

        if (!domain) {
          domain = detectDomainProfile(courseTitle, targetSegments[0]?.content || "");
        }

        // C. Compilation / lecture en cache des Puces Atomiques RemNote pour les segments cibles
        const allAtoms: KnowledgeAtom[] = [];
        const vocabTokens = new Set<string>();
        for (const seg of targetSegments) {
          for (const tok of extractSignificantTokens(seg.content)) {
            vocabTokens.add(tok);
          }
          const { atoms } = await ensureSegmentAtomsCompiled({
            supabaseUser,
            userId: userInfo.userId,
            courseTitle,
            segment: seg,
            domain,
          });
          allAtoms.push(...atoms);
        }

        if (allAtoms.length === 0) {
          await finalizeAiUnits({
            userId: userInfo.userId,
            requestId,
            status: "refunded",
            plan: userInfo.plan,
          });
          return json(
            { error: "Impossible d'extraire des notions évaluables sur cette section." },
            502
          );
        }

        // D. Chargement du registre perpétuel de non-répétition (DB + exclusions client)
        const activeSegmentIds = targetSegments.map((s) => s.segmentId);
        let ledgerQuery = supabaseUser
          .from("qcm_v2_ledger")
          .select("fingerprint, segment_id, atom_ids, archetype, cognitive_angle, signature_text")
          .eq("user_id", userInfo.userId)
          .eq("course_hash", courseHash)
          .order("created_at", { ascending: false })
          .limit(200);

        if (mode === "entrainement" && activeSegmentIds.length === 1) {
          ledgerQuery = ledgerQuery.eq("segment_id", activeSegmentIds[0]);
        }
        const { data: ledgerRows } = await ledgerQuery;

        const ledger: LedgerEntryV2[] = (ledgerRows || []).map((r) => ({
          fingerprint: r.fingerprint,
          segmentId: r.segment_id,
          atomIds: Array.isArray(r.atom_ids) ? r.atom_ids : [],
          archetype: normalizeArchetypeInput(r.archetype) || "election",
          cognitiveAngle: r.cognitive_angle,
          signatureText: r.signature_text,
        }));

        const seenFingerprints = new Set<string>(ledger.map((l) => l.fingerprint));
        const clientExcluded = Array.isArray(body.excludedSignatures)
          ? body.excludedSignatures.map((s: unknown) => String(s || "").trim()).filter(Boolean)
          : [];
        const knownSignatures: string[] = [
          ...clientExcluded,
          ...ledger.map((l) => l.signatureText),
        ];

        // E. Planification des formats & des puces (Pass 1 -> Pass 2 -> Pass 3 renouvellement perpétuel)
        const professorStyle =
          body.professorStyle && typeof body.professorStyle === "object"
            ? (body.professorStyle as {
                formatWeights?: Record<string, number>;
                summaryLabel?: string;
                fewShotStructuralExamples?: string[];
              })
            : null;

        const oversampleBuffer =
          allAtoms.length >= 4
            ? requestedCount <= 6
              ? 1
              : requestedCount <= 15
              ? 2
              : 3
            : 0;
        const plannedCount = Math.min(34, requestedCount + oversampleBuffer);

        const schedule = scheduleArchetypesV2({
          count: plannedCount,
          mode,
          selectedFormats: body.selectedFormats,
          formatWeights: professorStyle?.formatWeights || null,
          seedOffset: ledger.length,
        });

        const plannedSlots = planRenewalBatch({
          atoms: allAtoms,
          requestedCount: plannedCount,
          archetypesSchedule: schedule,
          mode,
          ledger,
        });

        // F. Micro-vagues parallèles de 4 max + Verrou Anti-Facilité + Durcissement Chirurgical
        const acceptedQuestions: NormalizedQuestionV2[] = [];
        const weakCandidatesForHardening: Array<{
          question: NormalizedQuestionV2;
          reasons: string[];
          slot: (typeof plannedSlots)[number];
        }> = [];
        const cleanSoftPoolV2: Array<{ question: NormalizedQuestionV2; signature: string }> = [];
        const primarySegmentTitle =
          mode === "entrainement" && targetSegments.length === 1
            ? targetSegments[0].title
            : undefined;
        const primarySegmentId =
          mode === "entrainement" && targetSegments.length === 1
            ? targetSegments[0].segmentId
            : "full";

        let modelUsed = "";

        const wavesV2: Array<{ offset: number; batchSlots: typeof plannedSlots }> = [];
        for (let offset = 0; offset < plannedSlots.length; offset += MAX_QCM_PER_AI_CALL) {
          wavesV2.push({
            offset,
            batchSlots: plannedSlots.slice(offset, offset + MAX_QCM_PER_AI_CALL),
          });
        }

        for (let wIdx = 0; wIdx < wavesV2.length; wIdx += 3) {
          const chunkWaves = wavesV2.slice(wIdx, wIdx + 3);
          const settled = await Promise.all(
            chunkWaves.map(async ({ offset, batchSlots }) => {
              const { systemPrompt, userPrompt } = buildRigorousQcmPromptV2({
                courseTitle,
                mode,
                domain,
                segmentTitle: primarySegmentTitle,
                slots: batchSlots,
                distractorPoolAtoms: allAtoms,
                excludedSignatures: knownSignatures.slice(0, 35),
                professorStyleSummary: professorStyle?.summaryLabel,
                fewShotExamples: professorStyle?.fewShotStructuralExamples,
                caseIdPrefix: `case_${requestId.slice(0, 6)}_${offset}`,
              });

              const aiBatch = await callStructuredJsonModel<{ questions?: Record<string, unknown>[] }>({
                mode,
                systemPrompt,
                userPrompt,
                temperature: mode === "concours" ? 0.35 : 0.32,
                maxTokens: 7168,
                validate: (p) => Array.isArray(p?.questions) && p.questions.length > 0,
              });
              return { offset, batchSlots, aiBatch };
            })
          );

          for (const { offset, batchSlots, aiBatch } of settled) {
            if (!aiBatch?.data?.questions) continue;
            modelUsed = aiBatch.model;

            for (
              let qi = 0;
              qi < aiBatch.data.questions.length && acceptedQuestions.length < requestedCount;
              qi++
            ) {
              const rawQ = aiBatch.data.questions[qi];
              const slot = batchSlots[qi] || batchSlots[batchSlots.length - 1];
              const normalized = normalizeRawQuestionV2({
                raw: rawQ,
                mode,
                segmentId: slot.targetAtoms[0]?.segmentId || primarySegmentId,
                slot,
                seed: ledger.length + offset + qi,
                courseVocabulary: vocabTokens,
              });
              if (!normalized) continue;

              const sig = buildQuestionSignatureV2(normalized.question);
              const isDup =
                seenFingerprints.has(normalized.question.fingerprint) ||
                knownSignatures.some((prev) => computeNgramCosineSimilarity(sig, prev) >= 0.65);
              if (isDup) continue;

              if (normalized.rigor.passed) {
                seenFingerprints.add(normalized.question.fingerprint);
                knownSignatures.unshift(sig);
                acceptedQuestions.push(normalized.question);
              } else {
                if (normalized.rigor.blockingReasons.length === 0 && normalized.rigor.score >= 64) {
                  cleanSoftPoolV2.push({ question: normalized.question, signature: sig });
                }
                if (weakCandidatesForHardening.length < requestedCount) {
                  weakCandidatesForHardening.push({
                    question: normalized.question,
                    reasons:
                      normalized.rigor.blockingReasons.length > 0
                        ? normalized.rigor.blockingReasons
                        : normalized.rigor.warnings,
                    slot,
                  });
                }
              }
            }
          }
        }

        // G. Passe de Durcissement Chirurgical (UNIQUEMENT sur les items faibles — économise les crédits)
        if (
          acceptedQuestions.length < requestedCount &&
          weakCandidatesForHardening.length > 0
        ) {
          const needed = Math.min(
            requestedCount - acceptedQuestions.length,
            weakCandidatesForHardening.length
          );
          const toFix = weakCandidatesForHardening.slice(0, needed);
          const { systemPrompt, userPrompt } = buildSurgicalHardeningPromptV2({
            weakItems: toFix.map((w) => ({ question: w.question, reasons: w.reasons })),
            distractorPoolAtoms: allAtoms,
            domain,
          });

          const hardenedRes = await callStructuredJsonModel<{
            questions?: Record<string, unknown>[];
          }>({
            mode,
            systemPrompt,
            userPrompt,
            temperature: 0.25,
            maxTokens: 6144,
            validate: (p) => Array.isArray(p?.questions) && p.questions.length > 0,
          });

          if (hardenedRes?.data?.questions) {
            for (let hi = 0; hi < hardenedRes.data.questions.length; hi++) {
              const target = toFix[hi];
              if (!target) break;
              const rechecked = normalizeRawQuestionV2({
                raw: hardenedRes.data.questions[hi],
                mode,
                segmentId: target.question.segmentId,
                slot: target.slot,
                seed: ledger.length + 99 + hi,
                courseVocabulary: vocabTokens,
              });
              if (!rechecked) continue;
              const sig = buildQuestionSignatureV2(rechecked.question);
              const isDup =
                seenFingerprints.has(rechecked.question.fingerprint) ||
                knownSignatures.some((prev) => computeNgramCosineSimilarity(sig, prev) >= 0.65);
              if (isDup) continue;
              // On accepte après durcissement si plus aucun motif bloquant critique
              if (rechecked.rigor.blockingReasons.length === 0) {
                seenFingerprints.add(rechecked.question.fingerprint);
                knownSignatures.unshift(sig);
                acceptedQuestions.push(rechecked.question);
              }
            }
          }
        }

        // G2. Boucle de complétion garantie (jusqu'à 3 passes ciblées si acceptedQuestions < requestedCount)
        const topUpStartedAt = Date.now();
        for (let topPass = 0; topPass < 3 && acceptedQuestions.length < requestedCount; topPass++) {
          if (Date.now() - topUpStartedAt > 48_000) break;
          const missingCount = requestedCount - acceptedQuestions.length;
          const topAskCount = Math.min(MAX_QCM_PER_AI_CALL, missingCount + 1);
          const topSchedule = scheduleArchetypesV2({
            count: topAskCount,
            mode,
            selectedFormats: body.selectedFormats,
            formatWeights: professorStyle?.formatWeights || null,
            seedOffset: ledger.length + 31 * (topPass + 1),
          });
          const topSlots = planRenewalBatch({
            atoms: allAtoms,
            requestedCount: topAskCount,
            archetypesSchedule: topSchedule,
            mode,
            ledger: [
              ...ledger,
              ...acceptedQuestions.map((q) => ({
                fingerprint: q.fingerprint,
                segmentId: q.segmentId || primarySegmentId,
                atomIds: q.atomIds,
                archetype: q.archetype,
                cognitiveAngle: q.cognitiveAngle,
                signatureText: buildQuestionSignatureV2(q),
              })),
            ],
          });
          const { systemPrompt, userPrompt } = buildRigorousQcmPromptV2({
            courseTitle,
            mode,
            domain,
            segmentTitle: primarySegmentTitle,
            slots: topSlots,
            distractorPoolAtoms: allAtoms,
            excludedSignatures: knownSignatures.slice(0, 45),
            professorStyleSummary: professorStyle?.summaryLabel,
            fewShotExamples: professorStyle?.fewShotStructuralExamples,
            caseIdPrefix: `case_${requestId.slice(0, 6)}_top${topPass}`,
          });

          const topBatch = await callStructuredJsonModel<{ questions?: Record<string, unknown>[] }>({
            mode,
            systemPrompt,
            userPrompt,
            temperature: mode === "concours" ? 0.42 : 0.4,
            maxTokens: 7168,
            validate: (p) => Array.isArray(p?.questions) && p.questions.length > 0,
          });
          if (!topBatch?.data?.questions) break;
          modelUsed = topBatch.model || modelUsed;

          for (let ti = 0; ti < topBatch.data.questions.length && acceptedQuestions.length < requestedCount; ti++) {
            const slot = topSlots[ti] || topSlots[topSlots.length - 1];
            const normalized = normalizeRawQuestionV2({
              raw: topBatch.data.questions[ti],
              mode,
              segmentId: slot.targetAtoms[0]?.segmentId || primarySegmentId,
              slot,
              seed: ledger.length + 200 + topPass * 20 + ti,
              courseVocabulary: vocabTokens,
            });
            if (!normalized) continue;
            const sig = buildQuestionSignatureV2(normalized.question);
            const isDup =
              seenFingerprints.has(normalized.question.fingerprint) ||
              knownSignatures.some((prev) => computeNgramCosineSimilarity(sig, prev) >= 0.72 + topPass * 0.02);
            if (isDup) continue;
            if (normalized.rigor.blockingReasons.length === 0) {
              seenFingerprints.add(normalized.question.fingerprint);
              knownSignatures.unshift(sig);
              acceptedQuestions.push(normalized.question);
            }
          }
        }

        if (acceptedQuestions.length < requestedCount && cleanSoftPoolV2.length > 0) {
          cleanSoftPoolV2.sort((a, b) => b.question.rigorScore - a.question.rigorScore);
          for (const cand of cleanSoftPoolV2) {
            if (acceptedQuestions.length >= requestedCount) break;
            if (
              seenFingerprints.has(cand.question.fingerprint) ||
              knownSignatures.some((prev) => computeNgramCosineSimilarity(cand.signature, prev) >= 0.78)
            ) {
              continue;
            }
            seenFingerprints.add(cand.question.fingerprint);
            knownSignatures.unshift(cand.signature);
            acceptedQuestions.push(cand.question);
          }
        }

        if (acceptedQuestions.length === 0) {
          await finalizeAiUnits({
            userId: userInfo.userId,
            requestId,
            status: "refunded",
            plan: userInfo.plan,
          });
          await logPersistentAiRequest({
            userId: userInfo.userId,
            functionName: "generate-quiz",
            inputChars: requestedCount * 400,
            status: 502,
          });
          return json(
            {
              error: "Aucun QCM n'a passé le contrôle de rigueur. Aucun crédit débité, réessayez.",
              detail: getLastPoolError() || undefined,
            },
            502
          );
        }

        const finalQuestions = shufflePermutableOptionsSafeV2(
          acceptedQuestions.slice(0, requestedCount)
        );

        // H. Inscription dans le Registre Perpétuel de non-répétition
        const ledgerInserts = finalQuestions.map((q) => ({
          user_id: userInfo.userId,
          course_hash: courseHash,
          segment_id: q.segmentId || primarySegmentId,
          fingerprint: q.fingerprint,
          atom_ids: q.atomIds,
          archetype: q.archetype,
          cognitive_angle: q.cognitiveAngle,
          signature_text: buildQuestionSignatureV2(q).slice(0, 400),
        }));
        await supabaseUser
          .from("qcm_v2_ledger")
          .upsert(ledgerInserts, { onConflict: "user_id,fingerprint" });

        // Facturation exacte : uniquement le nombre de questions réellement livrées !
        await finalizeAiUnits({
          userId: userInfo.userId,
          requestId,
          status: "committed",
          actualUnits: finalQuestions.length,
          plan: userInfo.plan,
        });
        await logPersistentAiRequest({
          userId: userInfo.userId,
          functionName: "generate-quiz",
          inputChars: finalQuestions.length * 400,
          status: 200,
        });

        const avgRigor = Math.round(
          finalQuestions.reduce((acc, q) => acc + q.rigorScore, 0) / finalQuestions.length
        );

        return json(
          {
            ok: true,
            version: "qcm-v2-universal",
            mode,
            courseHash,
            segmentId: primarySegmentId,
            domain,
            modelUsed: modelUsed || mode,
            avgRigorScore: avgRigor,
            requestedCount,
            deliveredCount: finalQuestions.length,
            questions: finalQuestions,
            remainingDay: reservation.remainingDay,
            remainingMonth: reservation.remainingMonth,
          },
          200
        );
      } catch (err) {
        await finalizeAiUnits({
          userId: userInfo.userId,
          requestId,
          status: "refunded",
          plan: userInfo.plan,
        });
        await logPersistentAiRequest({
          userId: userInfo.userId,
          functionName: "generate-quiz",
          inputChars: 0,
          status: 500,
        });
        throw err;
      }
    }

    // ========================================================================
    // ACTION : extract_professor_style (UNIVERSALISÉE — TOUTES DISCIPLINES)
    // ========================================================================
    if (body.action === "extract_professor_style") {
      const annalesText = sanitizeUserString(body.annalesText || "", 35_000).trim();
      if (annalesText.length < 40) {
        return json({ error: "Texte d'annales trop court." }, 400);
      }

      const requestId = getSafeRequestId(body.requestId);
      const reservation = await reserveAiUnits({
        userId: userInfo.userId,
        requestId,
        feature: "qcm_std",
        units: 1,
        plan: userInfo.plan,
      });
      if (!reservation.allowed) {
        return json({ error: "Quota quotidien de QCM atteint." }, 429);
      }

      const styleSystemPrompt = `Tu es un docimologue universitaire expert, toutes disciplines confondues.
Analyse INTÉGRALEMENT cet extrait d'annales officielles et extrais la signature exacte de l'enseignant au format JSON strict.
RÈGLES IMPÉRATIVES :
1. Compte RÉELLEMENT les questions présentes pour calculer les pourcentages de "formatWeights" (somme = 100). Mets STRICTEMENT 0 aux formats absents.
2. Dans "fewShotStructuralExamples", extrais 3 à 5 VRAIS exemples COMPLETS de l'annale (énoncé + options A–E + mécanique du piège) en gardant le niveau exact de difficulté et de densité.
3. Ne présuppose jamais la matière : adapte tes observations à la discipline réelle du document.

FORMAT JSON STRICT :
{
  "formatWeights": {
    "election": 0,
    "censure": 0,
    "complement_multiple": 0,
    "groupage": 0,
    "jumelage": 0,
    "association": 0,
    "cas_applique": 0
  },
  "inferredDifficulty": "Niveau Concours",
  "avgStemWords": 24,
  "avgOptionWords": 12,
  "favoriteStemOpeners": ["amorce 1", "amorce 2"],
  "trapSignatures": ["mécanique précise de piège 1", "piège 2"],
  "clinicalCaseStyle": "Structure exacte des études de cas/mises en situation (ou vide si absent)",
  "fewShotStructuralExamples": ["FORMAT: ... | ÉNONCÉ: ... | OPTIONS: ... | PIÈGE: ..."],
  "summaryLabel": "Résumé précis en 1 phrase"
}`;

      try {
        const styleRes = await callGemini25Json<Record<string, unknown>>({
          systemPrompt: styleSystemPrompt,
          userPrompt: `ANNALES À ANALYSER (${annalesText.length} caractères) :\n\n${annalesText}`,
          thinkingLevel: "LOW",
          temperature: 0.1,
          maxTokens: 4096,
          timeoutMs: 28000,
          validate: (p) => Boolean(p && typeof p === "object" && (p.formatWeights || p.summaryLabel)),
        });

        if (!styleRes?.data) {
          await finalizeAiUnits({
            userId: userInfo.userId,
            requestId,
            status: "refunded",
            plan: userInfo.plan,
          });
          return json({ error: "Impossible d'extraire le profil d'annales." }, 502);
        }

        await finalizeAiUnits({
          userId: userInfo.userId,
          requestId,
          status: "committed",
          actualUnits: 1,
          plan: userInfo.plan,
        });
        return json({ ok: true, profile: styleRes.data }, 200);
      } catch (styleErr) {
        await finalizeAiUnits({
          userId: userInfo.userId,
          requestId,
          status: "refunded",
          plan: userInfo.plan,
        });
        throw styleErr;
      }
    }

    // ========================================================================
    // PONT TRANSITOIRE SÉCURISÉ : generate_qcm_raw (compatible front actuel
    // jusqu'au basculement complet des hooks dans le Livrable Moteur 3)
    // ========================================================================
    if (body.action === "generate_qcm_raw") {
      const systemPrompt = sanitizeUserString(body.systemPrompt || "", 20_000).trim();
      const userPrompt = sanitizeUserString(body.userPrompt || "", 90_000).trim();
      const cachedCoursePrefix = sanitizeUserString(body.cachedCoursePrefix || "", 50_000).trim();
      if (!userPrompt || userPrompt.length < 30) {
        return json({ error: "Prompt de génération QCM insuffisant." }, 400);
      }

      const engine = body.engine === "dawia2" ? "dawia2" : "dawia1";
      const rawCount = Number(body.questionCount ?? 10);
      const units = Math.max(1, Math.min(30, Number.isFinite(rawCount) ? Math.floor(rawCount) : 10));
      const temperature = Math.max(0, Math.min(1, Number(body.temperature ?? 0.35)));
      const requestId = getSafeRequestId(body.requestId);
      const feature = engine === "dawia2" ? "qcm_expert" : "qcm_std";

      const withinRateLimit = await checkPersistentAiRateLimit(
        userInfo.userId,
        "generate-quiz",
        userInfo.plan,
        60,
        45
      );
      if (!withinRateLimit) {
        return json({ error: "Trop de requêtes récentes. Patientez quelques minutes." }, 429);
      }

      const reservation = await reserveAiUnits({
        userId: userInfo.userId,
        requestId,
        feature,
        units,
        plan: userInfo.plan,
      });
      if (!reservation.allowed) {
        return json(
          {
            error: "Quota QCM atteint.",
            message: `Il vous reste ${reservation.remainingDay} QCM aujourd'hui (${reservation.remainingMonth} ce mois-ci).`,
            remainingDay: reservation.remainingDay,
            remainingMonth: reservation.remainingMonth,
            upgradeRequired: userInfo.plan === "gratuit",
          },
          429
        );
      }

      try {
        const effectiveSystem =
          systemPrompt || "Tu es un professeur d'université expert en évaluation docimologique.";
        const res = await callStructuredJsonModel<unknown>({
          mode: engine === "dawia2" ? "concours" : "entrainement",
          systemPrompt: effectiveSystem,
          userPrompt,
          cachedCoursePrefix: cachedCoursePrefix || undefined,
          temperature,
          maxTokens: 8192,
        });

        if (!res?.data) {
          await finalizeAiUnits({
            userId: userInfo.userId,
            requestId,
            status: "refunded",
            plan: userInfo.plan,
          });
          return json(
            {
              error: "Le moteur IA n'a renvoyé aucune question.",
              detail: getLastPoolError() || undefined,
            },
            502
          );
        }

        await finalizeAiUnits({
          userId: userInfo.userId,
          requestId,
          status: "committed",
          actualUnits: units,
          plan: userInfo.plan,
        });
        return json(
          {
            reply: JSON.stringify(res.data),
            engineUsed: engine,
            modelUsed: res.model,
            remainingDay: reservation.remainingDay,
            remainingMonth: reservation.remainingMonth,
          },
          200
        );
      } catch (rawErr) {
        await finalizeAiUnits({
          userId: userInfo.userId,
          requestId,
          status: "refunded",
          plan: userInfo.plan,
        });
        throw rawErr;
      }
    }

    return json(
      {
        error:
          "Action non reconnue ou route legacy retirée. Utilisez 'segment_course_v2', 'compile_segment_atoms_v2', 'generate_qcm_v2' ou 'get_course_manifest_v2'.",
      },
      400
    );
  } catch (error) {
    const invalidJson = error instanceof SyntaxError;
    return json(
      {
        error: invalidJson
          ? "Requête JSON invalide."
          : "Erreur lors de la génération docimologique.",
      },
      invalidJson ? 400 : 500
    );
  }
});
