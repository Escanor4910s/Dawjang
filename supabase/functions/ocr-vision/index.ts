import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { getCorsHeaders } from "../_shared/auth-guard.ts";
import {
  checkPersistentAiRateLimit,
  checkUserPlan,
  finalizeAiUnits,
  logPersistentAiRequest,
  reserveAiUnits,
} from "../_shared/plan-utils.ts";
import { callAI, hasAiKey } from "../_shared/llm.ts";
import { extractCompletionText } from "../_shared/ai-utils.ts";

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const planCheck = await checkUserPlan(req, { requiredPlan: "premium", featureName: "OCR Vision" });
  if (planCheck.errorResponse) {
    const errText = await planCheck.errorResponse.text();
    return new Response(errText, {
      status: planCheck.errorResponse.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (!hasAiKey()) return json({ error: "Service IA non configuré" }, 503);

  let reservedRequestId: string | null = null;

  try {
    const withinRate = await checkPersistentAiRateLimit(
      planCheck.userId,
      "ocr-vision",
      planCheck.plan,
      60,
      60,
    );
    if (!withinRate) {
      return json({ error: "Limite temporaire OCR atteinte. Réessayez dans quelques minutes." }, 429);
    }

    const body = await req.json();
    const base64 = typeof body?.image === "string" ? body.image : "";
    const mimeType = typeof body?.mimeType === "string" ? body.mimeType : "";
    if (!ALLOWED_MIME_TYPES.has(mimeType) || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length > 8_000_000) {
      return json({ error: "Image invalide ou trop volumineuse" }, 400);
    }

    const requestId =
      typeof body?.requestId === "string" && body.requestId.trim().length >= 8
        ? body.requestId.trim().slice(0, 80)
        : crypto.randomUUID();
    const reservation = await reserveAiUnits({
      userId: planCheck.userId,
      requestId,
      feature: "ocr_pages",
      units: 1,
      plan: planCheck.plan,
    });
    if (!reservation.allowed) {
      return json(
        {
          error: "Quota mensuel OCR Vision atteint.",
          remainingDay: reservation.remainingDay,
          remainingMonth: reservation.remainingMonth,
        },
        429,
      );
    }
    reservedRequestId = requestId;

    const systemPrompt = typeof body?.systemPrompt === "string"
      ? body.systemPrompt.slice(0, 4000)
      : "Transcris fidèlement tout le texte visible de ce document médical. Conserve les valeurs, unités et tableaux. Ne commente pas.";

    const response = await callAI({
      messages: [{
        role: "user",
        content: [
          { type: "text", text: systemPrompt },
          { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
        ],
      }],
      temperature: 0,
      max_tokens: 4096,
    });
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
        functionName: "ocr-vision",
        inputChars: base64.length,
        status: response.status,
      });
      return json({ error: "Échec de la transcription Vision" }, 502);
    }
    const data = await response.json();
    const text = extractCompletionText(data).trim();
    if (!text) {
      await finalizeAiUnits({
        userId: planCheck.userId,
        requestId,
        status: "refunded",
        plan: planCheck.plan,
      });
      reservedRequestId = null;
      return json({ error: "Aucun texte détecté" }, 422);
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
      functionName: "ocr-vision",
      inputChars: base64.length,
      status: 200,
    });
    return json({ text });
  } catch (error) {
    if (reservedRequestId) {
      await finalizeAiUnits({
        userId: planCheck.userId,
        requestId: reservedRequestId,
        status: "refunded",
        plan: planCheck.plan,
      });
    }
    console.error("ocr-vision:", error);
    return json({ error: "Requête OCR invalide" }, 400);
  }
});
