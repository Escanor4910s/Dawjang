import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireAuth } from "../_shared/auth-guard.ts";
import {
  checkPersistentAiRateLimit,
  finalizeAiUnits,
  getUserPlanInfo,
  logPersistentAiRequest,
  reserveAiUnits,
} from "../_shared/plan-utils.ts";
import { callAI, hasAiKey } from "../_shared/llm.ts";
import { repairAndParseQuizJson, STRICT_JSON_PROMPT_GUARD } from "../_shared/json-repair.ts";
import { detectPromptInjection, sanitizeUserString } from "../_shared/medical-input-guard.ts";

function getSystemPrompt(difficulty: string, type: string): string {
  const baseFormat = `Tu es le moteur d'intelligence docimologique DawJang.
Tu conçois des évaluations médicales adaptatives de haut niveau (${type}, niveau ${difficulty}).
Tu dois répondre UNIQUEMENT avec un tableau JSON valide.

Format :
[
  {
    "question": "Énoncé de la question",
    "choices": ["Option A", "Option B", "Option C", "Option D", "Option E"],
    "correct": [0],
    "explanation": "Explication détaillée de chaque item"
  }
]`;

  return `${baseFormat}\n\n${STRICT_JSON_PROMPT_GUARD}`;
}

export default async function handler(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const { corsHeaders, user } = auth;

  const json = (payload: unknown, status = 200) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method !== "POST") {
    return json({ error: "Méthode non autorisée." }, 405);
  }

  if (!hasAiKey()) {
    return json({ error: "Service IA non configuré." }, 503);
  }

  let reservedRequestId: string | null = null;
  let userPlan: "gratuit" | "premium" | "pro" | "admin" = "gratuit";

  try {
    const planInfo = await getUserPlanInfo(req);
    userPlan = planInfo?.plan ?? "gratuit";

    const withinRateLimit = await checkPersistentAiRateLimit(
      user.id,
      "generate-quiz-supabase-ai",
      userPlan,
      60,
      30,
    );
    if (!withinRateLimit) {
      return json({ error: "Trop de requêtes récentes. Patientez quelques minutes." }, 429);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "Corps de requête JSON invalide." }, 400);
    }

    const content = sanitizeUserString(
      body.content || body.courseText || body.text || "",
      25_000,
    ).trim();
    const rawCount = Number(body.nbQuestions ?? body.count ?? 10);
    const nbQuestions = Math.max(1, Math.min(30, Number.isFinite(rawCount) ? Math.floor(rawCount) : 10));
    const type = sanitizeUserString(body.type || body.format || "classique", 40) || "classique";
    const difficulty = sanitizeUserString(body.difficulty || "intermediaire", 40) || "intermediaire";

    if (!content || content.length < 50) {
      return json({ error: "Contenu de cours manquant ou insuffisant (minimum 50 caractères)." }, 400);
    }

    if (detectPromptInjection(type) || detectPromptInjection(difficulty)) {
      return json({ error: "Paramètres de génération non autorisés." }, 400);
    }

    const requestId =
      typeof body.requestId === "string" && body.requestId.trim().length >= 8
        ? body.requestId.trim().slice(0, 80)
        : crypto.randomUUID();

    const reservation = await reserveAiUnits({
      userId: user.id,
      requestId,
      feature: "qcm_std",
      units: nbQuestions,
      plan: userPlan,
    });
    if (!reservation.allowed) {
      return json(
        {
          error: "Quota IA atteint.",
          message: `Il vous reste ${reservation.remainingDay} QCM aujourd'hui (${reservation.remainingMonth} ce mois-ci).`,
          remainingDay: reservation.remainingDay,
          remainingMonth: reservation.remainingMonth,
          upgradeRequired: userPlan === "gratuit",
        },
        429,
      );
    }
    reservedRequestId = requestId;

    const systemPrompt = getSystemPrompt(difficulty, type);
    const userPrompt = `Génère exactement ${nbQuestions} questions docimologiques (${type}, difficulté ${difficulty}) sur le support de cours ci-dessous :\n\n${content.slice(0, 15000)}`;

    const response = await callAI({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 4096,
    });

    if (!response.ok) {
      await finalizeAiUnits({ userId: user.id, requestId, status: "refunded", plan: userPlan });
      reservedRequestId = null;
      await logPersistentAiRequest({
        userId: user.id,
        functionName: "generate-quiz-supabase-ai",
        inputChars: content.length,
        status: response.status,
      });
      return json({ error: "Erreur temporaire du moteur IA." }, 502);
    }

    const data = await response.json();
    const rawOutput = data.choices?.[0]?.message?.content || "";
    const parsed = repairAndParseQuizJson(rawOutput);
    const qcm = (Array.isArray(parsed) ? parsed : (parsed?.qcm || parsed?.questions || [])).slice(
      0,
      nbQuestions,
    );

    if (!Array.isArray(qcm) || qcm.length === 0) {
      await finalizeAiUnits({ userId: user.id, requestId, status: "refunded", plan: userPlan });
      reservedRequestId = null;
      await logPersistentAiRequest({
        userId: user.id,
        functionName: "generate-quiz-supabase-ai",
        inputChars: content.length,
        status: 502,
      });
      return json({ error: "Aucune question valide générée." }, 502);
    }

    await finalizeAiUnits({
      userId: user.id,
      requestId,
      status: "committed",
      actualUnits: qcm.length,
      plan: userPlan,
    });
    reservedRequestId = null;

    await logPersistentAiRequest({
      userId: user.id,
      functionName: "generate-quiz-supabase-ai",
      inputChars: content.length,
      status: 200,
    });

    return json({ qcm, questions: qcm }, 200);
  } catch (err: unknown) {
    if (reservedRequestId) {
      await finalizeAiUnits({
        userId: user.id,
        requestId: reservedRequestId,
        status: "refunded",
        plan: userPlan,
      });
    }
    console.error("[generate-quiz-supabase-ai] Error:", err);
    return json({ error: "Erreur interne de génération." }, 500);
  }
}

serve(handler);
