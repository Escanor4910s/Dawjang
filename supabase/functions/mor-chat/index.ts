import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { getCorsHeaders } from "../_shared/auth-guard.ts";
import {
  checkPersistentAiRateLimit,
  checkUserPlan,
  finalizeAiUnits,
  logPersistentAiRequest,
  reserveAiUnits,
} from "../_shared/plan-utils.ts";
import { extractCompletionText } from "../_shared/ai-utils.ts";
import { callAI, hasAiKey } from "../_shared/llm.ts";
import { sanitizeUserString } from "../_shared/medical-input-guard.ts";

const ALLOWED_ROLES = new Set(["system", "user", "assistant"]);
// Bridage strict : mor-chat est un tuteur conversationnel, jamais un générateur bulk de QCM/synthèses.
const MAX_TOTAL_INPUT_CHARS = 4_000;
const MAX_SINGLE_MESSAGE_CHARS = 2_000;
const MAX_OUTPUT_TOKENS = 1_024;

/**
 * Conversation du Professeur MOR (tuteur pédagogique court et borné).
 */
serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);

  const planCheck = await checkUserPlan(req, {
    requiredPlan: "premium",
    featureName: "Assistant MOR",
  });
  if (planCheck.errorResponse) {
    const bodyText = await planCheck.errorResponse.text();
    return new Response(bodyText, {
      status: planCheck.errorResponse.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!hasAiKey()) return json({ error: "Service IA non configuré" }, 503);

  let reservedRequestId: string | null = null;

  try {
    const withinRateLimit = await checkPersistentAiRateLimit(
      planCheck.userId,
      "mor-chat",
      planCheck.plan,
      60,
      45,
    );
    if (!withinRateLimit) {
      return json({ error: "Trop de messages récents. Patientez quelques minutes." }, 429);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "Requête JSON invalide." }, 400);
    }

    const raw: unknown[] = Array.isArray(body?.messages) ? body.messages : [];
    let remainingCharacters = MAX_TOTAL_INPUT_CHARS;
    const messages = raw
      .filter((m: any) => m && ALLOWED_ROLES.has(m.role) && typeof m.content === "string")
      .slice(-8)
      .reverse()
      .map((m: any) => {
        const cap = Math.min(MAX_SINGLE_MESSAGE_CHARS, remainingCharacters);
        const content = sanitizeUserString(m.content, cap).trim();
        remainingCharacters = Math.max(0, remainingCharacters - content.length);
        return { role: m.role as "system" | "user" | "assistant", content };
      })
      .filter((m) => m.content.length > 0)
      .reverse();

    if (!messages.some((m) => m.role === "user")) {
      return json({ error: "Message utilisateur manquant" }, 400);
    }

    const totalChars = messages.reduce((sum, m) => sum + m.content.length, 0);
    const requestId =
      typeof body.requestId === "string" && body.requestId.trim().length >= 8
        ? body.requestId.trim().slice(0, 80)
        : crypto.randomUUID();

    const reservation = await reserveAiUnits({
      userId: planCheck.userId,
      requestId,
      feature: "mor_chat",
      units: 1,
      plan: planCheck.plan,
    });
    if (!reservation.allowed) {
      return json(
        {
          error: "Quota tuteur MOR atteint.",
          remainingDay: reservation.remainingDay,
          remainingMonth: reservation.remainingMonth,
        },
        429,
      );
    }
    reservedRequestId = requestId;

    const requestedMax = Number(body?.max_tokens);
    const max_tokens = Math.max(
      128,
      Math.min(MAX_OUTPUT_TOKENS, Number.isFinite(requestedMax) ? Math.floor(requestedMax) : MAX_OUTPUT_TOKENS),
    );
    const response = await callAI({ messages, temperature: 0.45, max_tokens });

    if (!response.ok) {
      await finalizeAiUnits({
        userId: planCheck.userId,
        requestId,
        status: "refunded",
        plan: planCheck.plan,
      });
      reservedRequestId = null;
      await logPersistentAiRequest({
        userId: planCheck.userId,
        functionName: "mor-chat",
        inputChars: totalChars,
        status: response.status,
      });
      const errText = await response.text();
      console.error("mor-chat AI error:", response.status, errText.slice(0, 300));
      if (response.status === 429) return json({ error: "Trop de requêtes, réessayez dans un instant." }, 429);
      if (response.status === 402) return json({ error: "Quota IA atteint." }, 402);
      return json({ error: "Le service IA est momentanément indisponible." }, 502);
    }

    const data = await response.json();
    const reply = extractCompletionText(data).trim();
    if (!reply) {
      await finalizeAiUnits({
        userId: planCheck.userId,
        requestId,
        status: "refunded",
        plan: planCheck.plan,
      });
      reservedRequestId = null;
      return json({ error: "Réponse IA vide." }, 502);
    }

    await finalizeAiUnits({
      userId: planCheck.userId,
      requestId,
      status: "committed",
      actualUnits: 1,
      plan: planCheck.plan,
    });
    reservedRequestId = null;

    await logPersistentAiRequest({
      userId: planCheck.userId,
      functionName: "mor-chat",
      inputChars: totalChars,
      status: 200,
    });

    return json({ reply });
  } catch (err) {
    if (reservedRequestId) {
      await finalizeAiUnits({
        userId: planCheck.userId,
        requestId: reservedRequestId,
        status: "refunded",
        plan: planCheck.plan,
      });
    }
    console.error("mor-chat error:", err);
    return json({ error: "Erreur serveur." }, 500);
  }
});
