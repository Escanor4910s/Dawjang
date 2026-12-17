// supabase/functions/qcm-session/index.ts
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

/**
 * Calculateur de score déterministe côté serveur pour une épreuve QCM.
 * Aucun score client (explicitScore) n'est jamais accepté.
 */
function calculateScore(questions: any[], answers: Record<string, string[]>): number {
  if (!questions || !Array.isArray(questions)) return 0;
  let score = 0;

  for (const q of questions) {
    const sel = Array.isArray(answers?.[q.id]) ? answers[q.id] : [];
    const correctIds = (q.options || [])
      .filter((o: any) => Boolean(o?.isCorrect))
      .map((o: any) => String(o.id));

    const normalizedSel = sel.map((id: unknown) => String(id));
    const isExact =
      correctIds.length > 0 &&
      correctIds.length === normalizedSel.length &&
      correctIds.every((id: string) => normalizedSel.includes(id));

    if (isExact) score++;
  }
  return score;
}

/**
 * Calcul d'empreinte déterministe pour unicité
 */
function computeUniqueHash(questions: any[]): string {
  if (!questions || questions.length === 0) return "empty_0";
  const rawString = questions
    .map((q, idx) => {
      const opts = (q.options || [])
        .map((o: any) => `${o.label}:${o.text}:${Boolean(o.isCorrect)}`)
        .join(",");
      return `[${idx}]${q.id}:${q.question}:{${opts}}`;
    })
    .join("##");

  let hash = 0;
  for (let i = 0; i < rawString.length; i++) {
    hash = (hash << 5) - hash + rawString.charCodeAt(i);
    hash |= 0;
  }
  return `hash_${Math.abs(hash).toString(36)}_${questions.length}`;
}

serve(async (req) => {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const { corsHeaders, user, supabaseUser } = auth;
  // userId est toujours issu du JWT vérifié — jamais du body client.
  // Toutes les opérations utilisent supabaseUser (JWT-scoped + RLS strict) ET .eq("user_id", userId).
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

    // ACTION : create (persistance de session sans appel IA -> aucun débit de crédit IA)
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
          {
            error: "Session déjà existante",
            id: existing.id,
            isDuplicate: true,
          },
          409,
        );
      }

      const sessionRecordId = sessionId || crypto.randomUUID();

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

    // ACTION : saveAnswer (mise à jour progressive — strictement scopée au propriétaire)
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

    // ACTION : finish (clôture épreuve & recalcul déterministe du score côté serveur uniquement)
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

    // ACTION : get (lecture d'une session pour reprise — strictement scopée au propriétaire)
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
    // ACTIONS QUIZ UTILISATEUR : saveQuiz, getQuizzes, getQuizById, deleteQuiz
    // =========================================================================

    if (action === "saveQuiz") {
      const quizData = body.quizData || body.quiz;
      const { title, subject } = body;
      if (!quizData) return json({ error: "quizData est requis" }, 400);

      const quizValidation = validateQcmSessionInputs({ questions: quizData.questions || [], title });
      if ("error" in quizValidation) {
        return json({ error: quizValidation.error }, quizValidation.status);
      }

      const questionsList = quizData.questions || [];
      const uniqueHash = computeUniqueHash(questionsList);

      const candidateId = normalizeUuidOrNull(body.quizId) || normalizeUuidOrNull(quizData.id);
      const recordId = candidateId || crypto.randomUUID();
      const finalTitle = title || quizData.title || "Quiz Sans Titre";
      const finalSubject = subject || quizData.subject || "Médecine";
      const nowIso = new Date().toISOString();

      // Si une série avec le même UUID existe déjà pour cet utilisateur (ex: + Questions ou réponses mises à jour), on met à jour au lieu de faire échouer l'INSERT !
      const { data: existingById } = candidateId
        ? await supabaseUser
            .from("user_quizzes")
            .select("id")
            .eq("id", recordId)
            .eq("user_id", userId)
            .maybeSingle()
        : { data: null };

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

      const { data: existingQuiz } = await supabaseUser
        .from("user_quizzes")
        .select("id, title, created_at")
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
        // ID local historique non-UUID (jamais persisté en base) -> succès immédiat sans 500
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
