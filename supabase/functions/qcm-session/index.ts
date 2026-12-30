// supabase/functions/qcm-session/index.ts
// ============================================================================
// PERSISTANCE & SCORING SERVEUR UNIFIÉ (COMPATIBLE CONSTRUCTEUR QCM v1/v2 + LEGACY)
// Corrections :
// - computeUniqueHash lit q.stem || q.question, o.letter || o.label et correctLetters
// - calculateScore supporte les 2 formats de réponses (lettres A..E & IDs legacy)
// - saveQuiz met à jour proprement les séries existantes (ajouts +5/+10 QCM)
// - Zéro fallback "Médecine" codé en dur : défaut universel "Cours universitaire"
// ============================================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireAuth } from "../_shared/auth-guard.ts";
import { validateQcmSessionInputs } from "../_shared/medical-input-guard.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeUuidOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return UUID_REGEX.test(trimmed) ? trimmed : null;
}

function extractCorrectKeysForQuestion(q: Record<string, unknown>): string[] {
  // Format Constructeur QCM v1 / v2 : correctLetters ou correctLetter
  if (Array.isArray(q.correctLetters) && q.correctLetters.length > 0) {
    return q.correctLetters.map((l) => String(l).trim().toUpperCase()).filter(Boolean);
  }
  if (typeof q.correctLetter === "string" && q.correctLetter.trim()) {
    return [q.correctLetter.trim().toUpperCase()];
  }
  // Format options avec booléen isCorrect / isCorrectSelection
  const opts = Array.isArray(q.options) ? (q.options as Array<Record<string, unknown>>) : [];
  const fromBool = opts
    .filter((o) => Boolean(o?.isCorrect ?? o?.isCorrectSelection))
    .map((o) => String(o.letter || o.id || o.label || "").trim().toUpperCase())
    .filter(Boolean);
  return fromBool;
}

function extractUserPickedKeys(rawAnswer: unknown): string[] {
  if (Array.isArray(rawAnswer)) {
    return rawAnswer.map((x) => String(x).trim().toUpperCase()).filter(Boolean);
  }
  if (rawAnswer && typeof rawAnswer === "object") {
    const obj = rawAnswer as Record<string, unknown>;
    if (Array.isArray(obj.pickedLetters) && obj.pickedLetters.length > 0) {
      return obj.pickedLetters.map((x) => String(x).trim().toUpperCase()).filter(Boolean);
    }
    if (typeof obj.picked === "string" && obj.picked.trim()) {
      return [obj.picked.trim().toUpperCase()];
    }
  }
  if (typeof rawAnswer === "string" && rawAnswer.trim()) {
    return [rawAnswer.trim().toUpperCase()];
  }
  return [];
}

/**
 * Calculateur de score déterministe côté serveur (compatible v1, v2 et legacy).
 * Aucun score fourni par le client n'est jamais accepté.
 */
function calculateScore(
  questions: Array<Record<string, unknown>>,
  answers: Record<string, unknown>
): number {
  if (!Array.isArray(questions) || questions.length === 0) return 0;
  let score = 0;

  for (const q of questions) {
    const qId = String(q.id || "");
    if (!qId) continue;

    const picked = Array.from(new Set(extractUserPickedKeys(answers?.[qId]))).sort();
    const expected = Array.from(new Set(extractCorrectKeysForQuestion(q))).sort();

    const isExact =
      expected.length > 0 &&
      expected.length === picked.length &&
      expected.every((k, idx) => picked[idx] === k);

    if (isExact) score++;
  }
  return score;
}

/**
 * Calcul d'empreinte déterministe (corrige le bug de hash sur champs undefined).
 */
function computeUniqueHash(questions: Array<Record<string, unknown>>): string {
  if (!Array.isArray(questions) || questions.length === 0) return "empty_0";
  const rawString = questions
    .map((q, idx) => {
      const stem = String(q.stem || q.question || "").trim();
      const correctKeys = extractCorrectKeysForQuestion(q).sort().join("+");
      const opts = (Array.isArray(q.options) ? q.options : [])
        .map((oRaw) => {
          const o = (oRaw && typeof oRaw === "object" ? oRaw : {}) as Record<string, unknown>;
          const key = String(o.letter || o.label || o.id || "");
          const txt = String(o.text || "");
          return `${key}:${txt}`;
        })
        .join(",");
      return `[${idx}]${stem}:{${opts}}|${correctKeys}`;
    })
    .join("##");

  let hash = 2166136261;
  for (let i = 0; i < rawString.length; i++) {
    hash ^= rawString.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `hash_${(hash >>> 0).toString(36)}_${questions.length}`;
}

serve(async (req) => {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const { corsHeaders, user, supabaseUser } = auth;
  const userId = user.id;

  const json = (payload: unknown, status = 200) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const body = await req.json().catch(() => ({}));
    const {
      action,
      sessionId,
      qcmBaseId,
      params,
      questions,
      answer,
      finalAnswers,
      timeElapsed,
    } = body;

    if (action === "create") {
      const qcmValidation = validateQcmSessionInputs(body);
      if ("error" in qcmValidation) {
        return json({ error: qcmValidation.error }, qcmValidation.status);
      }

      const uniqueHash = body.uniqueHash || computeUniqueHash(questions || []);

      const { data: existing } = await supabaseUser
        .from("sessions_qcm")
        .select("id")
        .eq("user_id", userId)
        .eq("qcm_base_id", qcmBaseId)
        .eq("unique_hash", uniqueHash)
        .maybeSingle();

      if (existing) {
        return json(
          { error: "Session déjà existante", id: existing.id, isDuplicate: true },
          409
        );
      }

      const sessionRecordId = normalizeUuidOrNull(sessionId) || crypto.randomUUID();
      const { data, error } = await supabaseUser
        .from("sessions_qcm")
        .insert({
          id: sessionRecordId,
          user_id: userId,
          qcm_base_id: qcmBaseId,
          parameters: params || {},
          questions: questions || [],
          user_answers: {},
          score: 0,
          unique_hash: uniqueHash,
          status: "in_progress",
          session_started: new Date().toISOString(),
          time_elapsed: 0,
        })
        .select()
        .single();

      if (error) throw error;
      return json(data, 200);
    }

    if (action === "saveAnswer") {
      if (!sessionId) return json({ error: "sessionId obligatoire" }, 400);

      const { data, error } = await supabaseUser
        .from("sessions_qcm")
        .select("user_answers")
        .eq("id", sessionId)
        .eq("user_id", userId)
        .single();

      if (error || !data) return json({ error: "Session introuvable." }, 404);

      const updatedAnswers = { ...(data.user_answers || {}), ...(answer || {}) };
      const updatePayload: Record<string, unknown> = {
        user_answers: updatedAnswers,
        updated_at: new Date().toISOString(),
      };
      if (typeof timeElapsed === "number" && Number.isFinite(timeElapsed) && timeElapsed >= 0) {
        updatePayload.time_elapsed = Math.floor(timeElapsed);
      }

      const { error: upError } = await supabaseUser
        .from("sessions_qcm")
        .update(updatePayload)
        .eq("id", sessionId)
        .eq("user_id", userId);

      if (upError) throw upError;
      return json({ success: true, user_answers: updatedAnswers }, 200);
    }

    if (action === "finish") {
      if (!sessionId) return json({ error: "sessionId obligatoire" }, 400);

      const { data: sessionData, error: readErr } = await supabaseUser
        .from("sessions_qcm")
        .select("questions")
        .eq("id", sessionId)
        .eq("user_id", userId)
        .single();

      if (readErr || !sessionData) return json({ error: "Session introuvable." }, 404);

      const safeAnswers =
        finalAnswers && typeof finalAnswers === "object" && !Array.isArray(finalAnswers)
          ? finalAnswers
          : {};
      const score = calculateScore(sessionData.questions || [], safeAnswers);

      const updatePayload: Record<string, unknown> = {
        user_answers: safeAnswers,
        session_ended: new Date().toISOString(),
        score,
        status: "completed",
        updated_at: new Date().toISOString(),
      };
      if (typeof timeElapsed === "number" && Number.isFinite(timeElapsed) && timeElapsed >= 0) {
        updatePayload.time_elapsed = Math.floor(timeElapsed);
      }

      const { error } = await supabaseUser
        .from("sessions_qcm")
        .update(updatePayload)
        .eq("id", sessionId)
        .eq("user_id", userId);

      if (error) throw error;
      return json({ success: true, score, status: "completed" }, 200);
    }

    if (action === "get") {
      if (!sessionId) return json({ error: "sessionId obligatoire" }, 400);

      const { data, error } = await supabaseUser
        .from("sessions_qcm")
        .select("*")
        .eq("id", sessionId)
        .eq("user_id", userId)
        .single();

      if (error || !data) return json({ error: "Session introuvable." }, 404);
      return json(data, 200);
    }

    // =========================================================================
    // ACTIONS QUIZ UTILISATEUR : saveQuiz, getQuizzes / list, getQuizById, deleteQuiz
    // =========================================================================

    if (action === "saveQuiz") {
      const quizData = body.quizData || body.quiz;
      const { title, subject } = body;
      if (!quizData) return json({ error: "quizData est requis" }, 400);

      const quizValidation = validateQcmSessionInputs({
        questions: quizData.questions || [],
        title,
      });
      if ("error" in quizValidation) {
        return json({ error: quizValidation.error }, quizValidation.status);
      }

      const questionsList = Array.isArray(quizData.questions) ? quizData.questions : [];
      const uniqueHash = computeUniqueHash(questionsList);

      const candidateId = normalizeUuidOrNull(body.quizId) || normalizeUuidOrNull(quizData.id);
      const recordId = candidateId || crypto.randomUUID();
      const finalTitle = title || quizData.title || "Série sans titre";
      const finalSubject = subject || quizData.subject || "Cours universitaire";
      const nowIso = new Date().toISOString();

      // Mise à jour directe si la série existe déjà par UUID (ex: +5/+10 QCM ou réponses)
      if (candidateId) {
        const { data: existingById } = await supabaseUser
          .from("user_quizzes")
          .select("id")
          .eq("id", recordId)
          .eq("user_id", userId)
          .maybeSingle();

        if (existingById) {
          const { data: updated, error: updateErr } = await supabaseUser
            .from("user_quizzes")
            .update({
              title: finalTitle,
              subject: finalSubject,
              quiz: { ...quizData, id: recordId },
              unique_hash: uniqueHash,
              updated_at: nowIso,
            })
            .eq("id", recordId)
            .eq("user_id", userId)
            .select()
            .single();

          if (updateErr) throw updateErr;
          return json(updated, 200);
        }
      }

      const { data: existingQuiz } = await supabaseUser
        .from("user_quizzes")
        .select("id")
        .eq("user_id", userId)
        .eq("unique_hash", uniqueHash)
        .maybeSingle();

      if (existingQuiz) {
        const { data: updatedDup, error: dupErr } = await supabaseUser
          .from("user_quizzes")
          .update({
            title: finalTitle,
            subject: finalSubject,
            quiz: { ...quizData, id: existingQuiz.id },
            updated_at: nowIso,
          })
          .eq("id", existingQuiz.id)
          .eq("user_id", userId)
          .select()
          .single();
        if (dupErr) throw dupErr;
        return json(updatedDup, 200);
      }

      const { data, error } = await supabaseUser
        .from("user_quizzes")
        .insert({
          id: recordId,
          user_id: userId,
          title: finalTitle,
          subject: finalSubject,
          quiz: { ...quizData, id: recordId },
          unique_hash: uniqueHash,
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select()
        .single();

      if (error) throw error;
      return json(data, 200);
    }

    if (action === "getQuizzes" || action === "list") {
      const { data, error } = await supabaseUser
        .from("user_quizzes")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return json(data || [], 200);
    }

    if (action === "getQuizById") {
      const qId = normalizeUuidOrNull(body.quizId || sessionId);
      if (!qId) return json({ error: "quizId UUID valide obligatoire" }, 400);

      const { data, error } = await supabaseUser
        .from("user_quizzes")
        .select("*")
        .eq("id", qId)
        .eq("user_id", userId)
        .single();

      if (error || !data) return json({ error: "Quiz introuvable." }, 404);
      return json(data, 200);
    }

    if (action === "deleteQuiz") {
      const rawId = body.quizId || sessionId;
      if (!rawId) return json({ error: "quizId obligatoire" }, 400);
      const qId = normalizeUuidOrNull(rawId);
      if (!qId) {
        return json({ success: true, deletedId: rawId, skippedLocalId: true }, 200);
      }

      const { error } = await supabaseUser
        .from("user_quizzes")
        .delete()
        .eq("id", qId)
        .eq("user_id", userId);

      if (error) throw error;
      return json({ success: true, deletedId: qId }, 200);
    }

    return json({ error: "Action inconnue" }, 400);
  } catch (e: unknown) {
    console.error("[qcm-session] Error:", e);
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
});
