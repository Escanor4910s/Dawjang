import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireAuth } from "../_shared/auth-guard.ts";
import {
  detectPromptInjection,
  sanitizeUserString,
  validateFlashcardsInputs,
} from "../_shared/medical-input-guard.ts";
import {
  checkPersistentAiRateLimit,
  finalizeAiUnits,
  getUserPlanInfo,
  logPersistentAiRequest,
  reserveAiUnits,
  type UserPlan,
} from "../_shared/plan-utils.ts";
import { fetchAiWithBreaker } from "../_shared/ai-circuit-breaker.ts";
import { extractCompletionText, logDiagnostic } from "../_shared/ai-utils.ts";
import { tryLoadIndexedCourseText } from "../_shared/pdfPageTextUtils.ts";
import {
  callOpenRouterWithFallback,
  normalizeOpenRouterModel,
  OPENROUTER_FALLBACK_MODELS,
  resolveOpenRouterApiKeys,
} from "../_shared/llm.ts";
import {
  buildMicroBatchPlan,
  buildTargetedSmartPrompt,
  computeMaxTokensForMicroBatch,
  isNearDuplicatePrompt,
  MAX_CARDS_PER_LLM_CALL,
  MAX_PARALLEL_LLM_CALLS,
  runWithConcurrency,
  VALID_MODALITIES,
  validateAndSanitizeSmartPayload,
  type ValidatedSmartCard,
} from "../_shared/smart-batch-quality.ts";

// ============================================================================
// 1. DÉCOUPAGE SÉMANTIQUE UNIVERSEL (MULTI-MATIÈRES, ZÉRO COUPE BRUTALE)
// ============================================================================
const HEADING_REGEX =
  /^(?:#{1,4}\s+\S|(?:(?:chapitre|partie|section|module|th[eè]me|titre)\s+[IVXLCDM\d]+|[IVXLCDM]+\s*[.\-–—)]\s+\S|\d+(?:\.\d+){0,2}\s*[.\-–—)]\s+[A-ZÀ-Ÿ])|---\s*(?:PAGE|Diapositive)\s+\d+\s*---|\[PAGE\s+\d+\])/i;

function segmentCourseUniversally(rawText: string, maxTotalChars = 95_000): string {
  const clean = rawText.replace(/\r\n/g, "\n").trim();
  if (clean.length <= maxTotalChars) {
    return clean;
  }

  const lines = clean.split("\n");
  const sections: string[] = [];
  let current: string[] = [];
  let currentLen = 0;

  for (const line of lines) {
    const isHeading = HEADING_REGEX.test(line.trim());
    if (isHeading && currentLen > 600) {
      sections.push(current.join("\n").trim());
      current = [line];
      currentLen = line.length;
    } else {
      current.push(line);
      currentLen += line.length + 1;
    }
  }
  if (current.length > 0) {
    sections.push(current.join("\n").trim());
  }

  if (sections.length < 5) {
    const paragraphs = clean.split(/\n{2,}/).filter((p) => p.trim().length > 0);
    const totalParas = paragraphs.length;
    if (totalParas <= 5) {
      return clean.slice(0, maxTotalChars);
    }
    const perZoneBudget = Math.floor(maxTotalChars / 5);
    const step = totalParas / 5;
    const zones: string[] = [];

    for (let z = 0; z < 5; z++) {
      const start = Math.floor(z * step);
      const end = Math.floor((z + 1) * step);
      let zoneText = "";
      for (let p = start; p < end; p++) {
        if (zoneText.length + paragraphs[p].length + 2 > perZoneBudget) break;
        zoneText += (zoneText ? "\n\n" : "") + paragraphs[p];
      }
      if (zoneText.trim()) {
        zones.push(`=== SEGMENT ${z + 1}/5 DU COURS ===\n${zoneText.trim()}`);
      }
    }
    return zones.join("\n\n");
  }

  const perSectionBudget = Math.max(
    1200,
    Math.floor(maxTotalChars / Math.min(sections.length, 15))
  );
  const stride = sections.length > 15 ? sections.length / 15 : 1;
  const picked: string[] = [];
  let totalUsed = 0;

  for (let i = 0; i < Math.min(sections.length, 15); i++) {
    const idx = Math.min(sections.length - 1, Math.floor(i * stride));
    const sec = sections[idx];
    const remaining = maxTotalChars - totalUsed;
    if (remaining < 400) break;

    let slice = sec;
    if (slice.length > Math.min(perSectionBudget, remaining)) {
      const cutAt = slice.lastIndexOf("\n", Math.min(perSectionBudget, remaining));
      slice = slice
        .slice(0, cutAt > 400 ? cutAt : Math.min(perSectionBudget, remaining))
        .trim();
    }
    picked.push(`=== SECTION ${i + 1} ===\n${slice}`);
    totalUsed += slice.length;
  }

  return picked.join("\n\n");
}

function resolveAiProvider(): {
  kind: "openrouter_pool" | "direct";
  apiKey: string;
  apiUrl: string;
  modelName: string;
  trackLightModel: string;
  extraHeaders: Record<string, string>;
} | null {
  const openRouterKeys = resolveOpenRouterApiKeys();
  const openRouterKey = openRouterKeys[0] || Deno.env.get("OPENROUTER_API_KEY")?.trim();
  const lovableKey = Deno.env.get("LOVABLE_API_KEY")?.trim();
  const geminiKey = Deno.env.get("GEMINI_API_KEY")?.trim();
  const openaiKey = Deno.env.get("OPENAI_API_KEY")?.trim();

  if (openRouterKey) {
    const preferred =
      Deno.env.get("OPENROUTER_FLASHCARDS_MODEL")?.trim() ||
      Deno.env.get("OPENROUTER_GEMINI_MODEL")?.trim() ||
      Deno.env.get("AI_DEFAULT_MODEL")?.trim();
    const modelName = normalizeOpenRouterModel(preferred);
    // E5 : modèle rapide et économique dédié à l'extraction du plan (extract_lesson_track)
    const trackLightModel = normalizeOpenRouterModel(
      Deno.env.get("OPENROUTER_TRACK_MODEL")?.trim() || "google/gemini-2.5-flash-lite"
    );
    return {
      kind: "openrouter_pool",
      apiKey: openRouterKey,
      apiUrl: "https://openrouter.ai/api/v1/chat/completions",
      modelName,
      trackLightModel,
      extraHeaders: {
        "HTTP-Referer": Deno.env.get("APP_PUBLIC_URL") || "https://dawjang.com",
        "X-Title": "DawJang",
      },
    };
  }
  if (lovableKey) {
    return {
      kind: "openrouter_pool",
      apiKey: lovableKey,
      apiUrl: "https://ai.gateway.lovable.dev/v1/chat/completions",
      modelName: normalizeOpenRouterModel(Deno.env.get("OPENROUTER_FLASHCARDS_MODEL")?.trim()),
      trackLightModel: normalizeOpenRouterModel(
        Deno.env.get("OPENROUTER_TRACK_MODEL")?.trim() || "google/gemini-2.5-flash-lite"
      ),
      extraHeaders: {},
    };
  }
  if (geminiKey) {
    return {
      kind: "direct",
      apiKey: geminiKey,
      apiUrl: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      modelName: "gemini-2.5-flash",
      trackLightModel: "gemini-2.5-flash-lite",
      extraHeaders: {},
    };
  }
  if (openaiKey) {
    return {
      kind: "direct",
      apiKey: openaiKey,
      apiUrl: "https://api.openai.com/v1/chat/completions",
      modelName: "gpt-4o-mini",
      trackLightModel: "gpt-4o-mini",
      extraHeaders: {},
    };
  }
  return null;
}

function extractBalancedObjectsFromArray(text: string): unknown[] {
  const cardsKeyIdx = text.search(/"cards"\s*:\s*\[/i);
  const startBracket =
    cardsKeyIdx >= 0 ? text.indexOf("[", cardsKeyIdx) : text.indexOf("[");
  if (startBracket === -1) return [];

  const recovered: unknown[] = [];
  let inString = false;
  let escape = false;
  let depth = 0;
  let objStart = -1;

  for (let i = startBracket + 1; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0 && objStart !== -1) {
        const candidate = text.slice(objStart, i + 1);
        try {
          recovered.push(JSON.parse(candidate));
        } catch {
          // ignore malformed fragment
        }
        objStart = -1;
      }
    } else if (ch === "]" && depth === 0) {
      break;
    }
  }
  return recovered;
}

function parseSmartCardsJson(rawContent: string): unknown | null {
  const trimmed = String(rawContent || "").trim();
  if (!trimmed) return null;

  const unfenced = trimmed
    .replace(/^```(?:json)?\s*\r?\n?/i, "")
    .replace(/\r?\n?\s*```\s*$/i, "")
    .trim();

  try {
    return JSON.parse(unfenced);
  } catch {
    // continue
  }

  const firstBrace = unfenced.indexOf("{");
  const lastBrace = unfenced.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(unfenced.slice(firstBrace, lastBrace + 1));
    } catch {
      // continue
    }
  }

  const recoveredCards = extractBalancedObjectsFromArray(unfenced);
  if (recoveredCards.length > 0) {
    const subjMatch = unfenced.match(/"detectedSubject"\s*:\s*"([^"]{1,80})"/i);
    return {
      detectedSubject: subjMatch?.[1] || "",
      cards: recoveredCards,
    };
  }

  return null;
}

const TARGET_UNIT_ID_REGEX = /^[a-zA-Z0-9_-]{1,40}(?:::[a-zA-Z0-9_-]{1,20})?$/;

serve(async (req) => {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const { corsHeaders, user } = auth;

  const jsonResponse = (body: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  let reservedRequestId: string | null = null;
  let activePlan: UserPlan = "gratuit";

  try {
    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return jsonResponse({ error: "Corps de requête JSON invalide." }, 400);
    }

    const planInfo = await getUserPlanInfo(req);
    activePlan = planInfo?.plan ?? "gratuit";

    // Action légère (0 unité de quota cartes) — E5 : modèle léger dédié à l'extraction du plan
    if ((rawBody as { action?: unknown }).action === "extract_lesson_track") {
      const trackRateAllowed = await checkPersistentAiRateLimit(
        user.id,
        "generate-smart-flashcards-track",
        activePlan,
        60,
        activePlan === "gratuit" ? 12 : 60
      );
      if (!trackRateAllowed) {
        return jsonResponse({ outline: [] }, 429);
      }

      const rawContent = String((rawBody as { content?: unknown }).content || "").slice(0, 60_000);
      const rawTitle = String((rawBody as { title?: unknown }).title || "Cours").slice(0, 200);
      if (rawContent.trim().length < 200) {
        return jsonResponse({ outline: [] });
      }

      const trackProvider = resolveAiProvider();
      if (!trackProvider) return jsonResponse({ outline: [] });

      const outlinePrompt = `Extrais le plan logique exact (entre 3 et 8 grandes sections chronologiques) de ce cours universitaire, quelle que soit la discipline.
Pour chaque section, renvoie :
- "title" : intitulé clair de la section tel qu'il apparaît ou résume la partie (max 90 caractères)
- "anchorText" : les 35 à 50 PREMIERS caractères EXACTS copiés mot pour mot au début de cette section dans le texte fourni.

Réponds uniquement en JSON : { "outline": [ { "title": "...", "anchorText": "..." } ] }`;

      const outlineMessages = [
        { role: "system", content: outlinePrompt },
        { role: "user", content: `Cours : ${rawTitle}\n\n${rawContent}` },
      ];

      try {
        let outlineRes: Response;
        let usedTrackModel = trackProvider.trackLightModel;
        if (trackProvider.kind === "openrouter_pool") {
          const trackFallbacks = [
            "google/gemini-2.5-flash-lite",
            "google/gemini-3.1-flash-lite",
            ...OPENROUTER_FALLBACK_MODELS,
          ];
          const res = await callOpenRouterWithFallback({
            preferredModel: trackProvider.trackLightModel,
            fallbackModels: trackFallbacks,
            timeoutMs: 20_000,
            body: {
              temperature: 0.1,
              max_tokens: 700,
              response_format: { type: "json_object" },
              messages: outlineMessages,
            },
          });
          outlineRes = res.response;
          usedTrackModel = res.model;
        } else {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 20_000);
          try {
            outlineRes = await fetchAiWithBreaker(
              trackProvider.apiUrl,
              {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${trackProvider.apiKey}`,
                  "Content-Type": "application/json",
                  ...trackProvider.extraHeaders,
                },
                signal: controller.signal,
                body: JSON.stringify({
                  model: trackProvider.trackLightModel,
                  temperature: 0.1,
                  max_tokens: 700,
                  response_format: { type: "json_object" },
                  messages: outlineMessages,
                }),
              },
              { maxAttempts: 2, baseDelayMs: 800 }
            );
          } finally {
            clearTimeout(timeoutId);
          }
        }

        if (!outlineRes.ok) return jsonResponse({ outline: [] });
        const outlineData = await outlineRes.json();
        const usage = outlineData?.usage as
          | { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
          | undefined;
        console.info(
          `[generate-smart-flashcards] track model=${usedTrackModel} tokens=${usage?.total_tokens ?? "n/a"}`
        );
        const txt = extractCompletionText(outlineData)
          .replace(/^```(?:json)?\s*\r?\n?/i, "")
          .replace(/\r?\n?\s*```\s*$/i, "")
          .trim();
        const parsed = JSON.parse(txt) as { outline?: unknown };
        return jsonResponse({
          outline: Array.isArray(parsed?.outline) ? parsed.outline.slice(0, 10) : [],
        });
      } catch {
        return jsonResponse({ outline: [] });
      }
    }

    const validated = validateFlashcardsInputs(rawBody);
    if ("error" in validated) {
      return jsonResponse({ error: validated.error }, validated.status);
    }

    const rateAllowed = await checkPersistentAiRateLimit(
      user.id,
      "generate-smart-flashcards",
      activePlan,
      60,
      activePlan === "gratuit" ? 6 : 30
    );
    if (!rateAllowed) {
      return jsonResponse(
        {
          error: "Trop de requêtes récentes. Patientez quelques minutes avant de relancer.",
          code: "RATE_LIMITED",
        },
        429
      );
    }

    const maxCardsForPlan = activePlan === "gratuit" ? 8 : 24;
    const requestedCount = Math.max(1, Math.min(maxCardsForPlan, validated.count));
    const sectionTitle =
      typeof (rawBody as { sectionTitle?: unknown }).sectionTitle === "string"
        ? sanitizeUserString((rawBody as { sectionTitle: string }).sectionTitle, 180).trim()
        : "";

    const targetUnitIds: string[] = Array.isArray(
      (rawBody as { targetUnitIds?: unknown }).targetUnitIds
    )
      ? Array.from(
          new Set(
            (rawBody as { targetUnitIds: unknown[] }).targetUnitIds
              .filter((id): id is string => typeof id === "string")
              .map((id) => id.trim())
              .filter((id) => TARGET_UNIT_ID_REGEX.test(id))
          )
        ).slice(0, 20)
      : [];

    const buildCoverageDirective = (unitIds: string[]): string =>
      unitIds.length > 0
        ? `\nBALAYAGE EXHAUSTIF DES UNITÉS NON COUVERTES :
Le texte source est balisé par [[UNIT_ID:...]]. Tu DOIS :
1. Couvrir OBLIGATOIREMENT chacune des ${unitIds.length} unités fournies (${unitIds.join(", ")}) avec au moins une Smart Flashcard.
2. Renseigner sur chaque carte le champ "sourceUnitId" avec l'identifiant exact de l'unité correspondante (ex: "${unitIds[0]}").\n`
        : "";

    const rawNovelty = sanitizeUserString(
      (rawBody as { noveltyDirective?: unknown }).noveltyDirective ?? "",
      2200
    ).trim();
    if (rawNovelty && detectPromptInjection(rawNovelty)) {
      return jsonResponse(
        { error: "Directive de session refusée : contenu non autorisé." },
        400
      );
    }
    const noveltyBlock = rawNovelty ? `\n${rawNovelty}\n` : "";

    const clientReqId =
      typeof (rawBody as { requestId?: unknown }).requestId === "string"
        ? (rawBody as { requestId: string }).requestId.trim().slice(0, 80)
        : "";
    const requestId = clientReqId || `smart-fc-${user.id.slice(0, 8)}-${crypto.randomUUID()}`;

    // 1 seule réservation atomique pour toute la session (peu importe le nombre de micro-lots)
    const reservation = await reserveAiUnits({
      userId: user.id,
      requestId,
      feature: "smart_flashcards",
      units: 1,
      plan: activePlan,
    });

    if (!reservation.allowed) {
      return jsonResponse(
        {
          error: "Quota Smart Flashcards atteint.",
          message:
            activePlan === "gratuit"
              ? "Votre essai gratuit est atteint (1 génération/jour, 5/mois). Passez au plan Taoïste ou Napoléon pour un accès étendu."
              : "Limite fair-use atteinte pour cette période.",
          remainingDay: reservation.remainingDay,
          remainingMonth: reservation.remainingMonth,
          dailyLimit: reservation.dailyLimit,
          monthlyLimit: reservation.monthlyLimit,
          upgradeRequired: activePlan === "gratuit",
          code: "QUOTA_EXCEEDED",
        },
        429
      );
    }
    reservedRequestId = requestId;

    const provider = resolveAiProvider();
    if (!provider) {
      await finalizeAiUnits({
        userId: user.id,
        requestId,
        status: "refunded",
        plan: activePlan,
      });
      reservedRequestId = null;
      return jsonResponse(
        { error: "Service IA temporairement indisponible.", code: "PROVIDER_UNAVAILABLE" },
        503
      );
    }

    const requestedCourseId =
      typeof (rawBody as { courseId?: unknown; documentId?: unknown }).courseId === "string"
        ? (rawBody as { courseId: string }).courseId.trim()
        : typeof (rawBody as { documentId?: unknown }).documentId === "string"
        ? (rawBody as { documentId: string }).documentId.trim()
        : "";

    let effectiveSourceContent = validated.content;
    if (requestedCourseId && !sectionTitle && targetUnitIds.length === 0) {
      const indexedPages = await tryLoadIndexedCourseText(auth.supabaseUser, requestedCourseId, {
        maxChars: 95_000,
      });
      if (indexedPages?.text) {
        effectiveSourceContent = indexedPages.text;
      }
    }

    const segmentedContent = segmentCourseUniversally(effectiveSourceContent, 95_000);
    const objectivesBlock =
      validated.objectives.length > 0
        ? `\nOBJECTIFS PÉDAGOGIQUES PRIORITAIRES :\n${validated.objectives
            .map((o, i) => `${i + 1}. ${o}`)
            .join("\n")}\n`
        : "";

    const sectionScopeBlock = sectionTitle
      ? `\nPÉRIMÈTRE STRICT : Génère UNIQUEMENT à partir de la section « ${sectionTitle} » ci-dessous. Renseigne "courseSection": "${sectionTitle}" sur chaque carte.\n`
      : "";

    const requestedModalities: string[] = Array.isArray(
      (rawBody as { enabledModalities?: unknown }).enabledModalities
    )
      ? Array.from(
          new Set(
            (rawBody as { enabledModalities: unknown[] }).enabledModalities
              .map(String)
              .filter((m) => VALID_MODALITIES.has(m))
          )
        )
      : [];

    const modalitiesDirective =
      requestedModalities.length > 0
        ? `\nFORMATS SÉLECTIONNÉS PAR L'ÉTUDIANT : [${requestedModalities.join(", ")}]. Génère uniquement les champs des formats sélectionnés.\n`
        : "";

    // A6 : prompt système ciblé uniquement sur les formats activés (réduit fortement les tokens de sortie)
    const targetedSystemPrompt = buildTargetedSmartPrompt(requestedModalities);

    let activeModelName = provider.modelName;
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let totalLlmCalls = 0;
    const generationStartedAt = Date.now();
    const streamAbortController = new AbortController();
    req.signal?.addEventListener("abort", () => streamAbortController.abort(), {
      once: true,
    });

    const invokeOpenRouterModel = async (
      preferred: string,
      fallbacks: readonly string[],
      messages: Array<{ role: string; content: string }>,
      maxTokens: number
    ) => {
      const result = await callOpenRouterWithFallback({
        preferredModel: preferred,
        fallbackModels: fallbacks,
        timeoutMs: 45_000,
        signal: streamAbortController.signal,
        body: {
          temperature: 0.25,
          max_tokens: maxTokens,
          response_format: { type: "json_object" },
          messages,
        },
      });
      if (!result.response.ok) {
        const errText = await result.response.text().catch(() => "(corps illisible)");
        throw new Error(
          `Erreur API OpenRouter (${result.response.status} sur ${result.model}): ${errText.slice(0, 300)}`
        );
      }
      return result;
    };

    const requestSingleMicroBatch = async (params: {
      batchCount: number;
      scopedContent: string;
      batchUnitIds: string[];
      batchFocusDirective: string;
      alreadyPrompts: string[];
    }): Promise<{ detectedSubject: string; cards: ValidatedSmartCard[] }> => {
      const exclusionList = [...validated.previousQuestions, ...params.alreadyPrompts].slice(0, 80);
      const antiRepetitionBlock =
        exclusionList.length > 0
          ? `\nNOTIONS ET QUESTIONS DÉJÀ TRAITÉES (INTERDICTION ABSOLUE DE LES REPOSER OU REFORMULER) :\n${exclusionList
              .map((q) => `- ${q}`)
              .join("\n")}\n`
          : "";

      const priorityUnitIds = params.batchUnitIds.slice(0, Math.max(1, params.batchCount));
      const coverageDirective = buildCoverageDirective(priorityUnitIds);
      const maxTokens = computeMaxTokensForMicroBatch(params.batchCount, requestedModalities);

      const messages = [
        { role: "system", content: targetedSystemPrompt },
        {
          role: "user",
          content: `Cours : "${validated.title}"
Nombre EXACT de cartes exigé dans ce micro-lot : ${params.batchCount} (renvoie EXACTEMENT ${params.batchCount} cartes distinctes et complètes dans "cards").
Niveau de difficulté cible : ${validated.targetDifficulty}/3.
${params.batchFocusDirective}
${sectionScopeBlock}${coverageDirective}${modalitiesDirective}${noveltyBlock}${objectivesBlock}${antiRepetitionBlock}
CONTENU SOURCE :
${params.scopedContent}`,
        },
      ];

      let aiRes: Response;
      totalLlmCalls++;
      if (provider.kind === "openrouter_pool") {
        const result = await invokeOpenRouterModel(
          provider.modelName,
          OPENROUTER_FALLBACK_MODELS,
          messages,
          maxTokens
        );
        aiRes = result.response;
        activeModelName = result.model;
      } else {
        const controller = new AbortController();
        const onParentAbort = () => controller.abort();
        streamAbortController.signal.addEventListener("abort", onParentAbort, { once: true });
        const timeoutId = setTimeout(() => controller.abort(), 45_000);
        try {
          aiRes = await fetchAiWithBreaker(
            provider.apiUrl,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${provider.apiKey}`,
                "Content-Type": "application/json",
                ...provider.extraHeaders,
              },
              signal: controller.signal,
              body: JSON.stringify({
                model: provider.modelName,
                temperature: 0.25,
                max_tokens: maxTokens,
                response_format: { type: "json_object" },
                messages,
              }),
            },
            { maxAttempts: 2, baseDelayMs: 1200 }
          );
        } finally {
          clearTimeout(timeoutId);
          streamAbortController.signal.removeEventListener("abort", onParentAbort);
        }
      }

      let aiData = await aiRes.json();
      const usage1 = aiData?.usage as
        | { prompt_tokens?: number; completion_tokens?: number }
        | undefined;
      totalPromptTokens += Number(usage1?.prompt_tokens ?? 0);
      totalCompletionTokens += Number(usage1?.completion_tokens ?? 0);

      let rawContent = extractCompletionText(aiData);
      let finishReason = String(aiData?.choices?.[0]?.finish_reason || "");
      let parsedPayload = parseSmartCardsJson(rawContent);

      if (!parsedPayload && provider.kind === "openrouter_pool") {
        const altModels = OPENROUTER_FALLBACK_MODELS.filter((m) => m !== activeModelName);
        if (altModels.length > 0) {
          console.warn(
            `[generate-smart-flashcards] Sortie JSON invalide sur ${activeModelName} (finish=${finishReason}, len=${rawContent.length}) — bascule sur ${altModels[0]}`
          );
          totalLlmCalls++;
          const retryResult = await invokeOpenRouterModel(
            altModels[0],
            altModels.slice(1),
            messages,
            maxTokens
          );
          aiRes = retryResult.response;
          activeModelName = retryResult.model;
          aiData = await aiRes.json();
          const usage2 = aiData?.usage as
            | { prompt_tokens?: number; completion_tokens?: number }
            | undefined;
          totalPromptTokens += Number(usage2?.prompt_tokens ?? 0);
          totalCompletionTokens += Number(usage2?.completion_tokens ?? 0);
          rawContent = extractCompletionText(aiData);
          finishReason = String(aiData?.choices?.[0]?.finish_reason || "");
          parsedPayload = parseSmartCardsJson(rawContent);
        }
      }

      if (!parsedPayload) {
        throw new Error(
          `INVALID_AI_JSON [model=${activeModelName}, finish=${finishReason}, len=${rawContent.length}]: ${rawContent.slice(0, 280)}`
        );
      }

      const validatedBatch = validateAndSanitizeSmartPayload(parsedPayload, {
        fallbackSubject: validated.title,
        targetUnitIds: params.batchUnitIds,
        enabledModalities: requestedModalities,
        sourceText: params.scopedContent,
        existingPrompts: exclusionList,
      });

      return {
        detectedSubject: validatedBatch.detectedSubject,
        cards: validatedBatch.cards,
      };
    };

    const wantsStream = Boolean((rawBody as { stream?: unknown }).stream);
    const microBatches = buildMicroBatchPlan(
      requestedCount,
      segmentedContent,
      targetUnitIds
    );

    const executeOrchestratedGeneration = async (
      emitProgress?: (ev: {
        readyCount: number;
        targetCount: number;
        pct: number;
        stepLabel: string;
      }) => void
    ): Promise<{ detectedSubject: string; cards: ValidatedSmartCard[]; aborted: boolean }> => {
      const collectedEntries: Array<{
        batchIndex: number;
        cardIndex: number;
        card: ValidatedSmartCard;
      }> = [];
      const seenPrompts: string[] = [...validated.previousQuestions];
      let detectedSubject = "";
      let detectedSubjectBatch = Number.POSITIVE_INFINITY;

      emitProgress?.({
        readyCount: 0,
        targetCount: requestedCount,
        pct: 18,
        stepLabel: `Génération en ${microBatches.length} micro-lot${microBatches.length > 1 ? "s" : ""} parallèle${microBatches.length > 1 ? "s" : ""}…`,
      });

      // 1. Exécution parallèle des micro-lots disjoints (max 4 cartes/appel, max 3 simultanés)
      await runWithConcurrency(microBatches, MAX_PARALLEL_LLM_CALLS, async (spec) => {
        if (streamAbortController.signal.aborted || req.signal?.aborted) return;
        try {
          const batchRes = await requestSingleMicroBatch({
            batchCount: spec.count,
            scopedContent: spec.content,
            batchUnitIds: spec.unitIds,
            batchFocusDirective: spec.focusDirective,
            alreadyPrompts: collectedEntries.map((e) => e.card.prompt),
          });
          if (streamAbortController.signal.aborted || req.signal?.aborted) return;

          if (batchRes.detectedSubject && spec.batchIndex < detectedSubjectBatch) {
            detectedSubject = batchRes.detectedSubject;
            detectedSubjectBatch = spec.batchIndex;
          }
          batchRes.cards.forEach((card, cardIndex) => {
            if (seenPrompts.some((p) => isNearDuplicatePrompt(p, card.prompt))) return;
            if (collectedEntries.length >= requestedCount) return;
            seenPrompts.push(card.prompt);
            collectedEntries.push({
              batchIndex: spec.batchIndex,
              cardIndex,
              card: {
                ...card,
                courseSection: sectionTitle || card.courseSection,
              },
            });
          });
          const pct = Math.min(
            88,
            20 + Math.round((collectedEntries.length / Math.max(1, requestedCount)) * 68)
          );
          emitProgress?.({
            readyCount: collectedEntries.length,
            targetCount: requestedCount,
            pct,
            stepLabel: `${collectedEntries.length} / ${requestedCount} Smart Flashcards prêtes…`,
          });
        } catch (batchErr) {
          if (streamAbortController.signal.aborted || req.signal?.aborted) return;
          console.warn(
            `[generate-smart-flashcards] Micro-lot #${spec.batchIndex + 1} en échec partiel :`,
            batchErr
          );
        }
      });

      if (streamAbortController.signal.aborted || req.signal?.aborted) {
        return {
          detectedSubject:
            detectedSubject ||
            validated.title.toUpperCase().replace(/\s+/g, "_") ||
            "UNIVERSITAIRE",
          cards: [],
          aborted: true,
        };
      }

      // 2. Passe de complétion unique si un rejet qualité a créé un déficit (garantit le compte exact)
      const deficit = requestedCount - collectedEntries.length;
      if (deficit > 0) {
        const fillCount = Math.min(deficit, MAX_CARDS_PER_LLM_CALL);
        emitProgress?.({
          readyCount: collectedEntries.length,
          targetCount: requestedCount,
          pct: 90,
          stepLabel: `Complétion des ${fillCount} dernière${fillCount > 1 ? "s" : ""} carte${fillCount > 1 ? "s" : ""}…`,
        });
        try {
          const coveredNow = new Set(
            collectedEntries.flatMap((e) => e.card.sourceUnitIds || [])
          );
          const missingUnits = targetUnitIds.filter((id) => !coveredNow.has(id));
          const fillRes = await requestSingleMicroBatch({
            batchCount: fillCount,
            scopedContent: segmentedContent,
            batchUnitIds: missingUnits.length > 0 ? missingUnits : targetUnitIds,
            batchFocusDirective:
              "PASSE DE COMPLÉTION : génère des cartes 100 % inédites sur des détails non encore couverts.",
            alreadyPrompts: collectedEntries.map((e) => e.card.prompt),
          });
          if (!detectedSubject && fillRes.detectedSubject) {
            detectedSubject = fillRes.detectedSubject;
          }
          fillRes.cards.forEach((card, cardIndex) => {
            if (seenPrompts.some((p) => isNearDuplicatePrompt(p, card.prompt))) return;
            if (collectedEntries.length >= requestedCount) return;
            seenPrompts.push(card.prompt);
            collectedEntries.push({
              batchIndex: microBatches.length,
              cardIndex,
              card: {
                ...card,
                courseSection: sectionTitle || card.courseSection,
              },
            });
          });
        } catch (fillErr) {
          if (!streamAbortController.signal.aborted && !req.signal?.aborted) {
            console.warn(
              "[generate-smart-flashcards] Passe de complétion ignorée :",
              fillErr
            );
          }
        }
      }

      const orderedCards = collectedEntries
        .sort((a, b) => a.batchIndex - b.batchIndex || a.cardIndex - b.cardIndex)
        .slice(0, requestedCount)
        .map((entry, idx) => ({
          ...entry.card,
          id: `sc-${idx + 1}`,
          position: idx,
        }));

      return {
        detectedSubject:
          detectedSubject ||
          validated.title.toUpperCase().replace(/\s+/g, "_") ||
          "UNIVERSITAIRE",
        cards: orderedCards,
        aborted: streamAbortController.signal.aborted || Boolean(req.signal?.aborted),
      };
    };

    const logServerMetrics = (deliveredCount: number) => {
      const totalTokens = totalPromptTokens + totalCompletionTokens;
      const tokensPerCard =
        deliveredCount > 0 ? Math.round(totalTokens / deliveredCount) : 0;
      const completionPerCard =
        deliveredCount > 0 ? Math.round(totalCompletionTokens / deliveredCount) : 0;
      const durationMs = Date.now() - generationStartedAt;
      console.info(
        `[generate-smart-flashcards] metrics model=${activeModelName} requested=${requestedCount} delivered=${deliveredCount} llmCalls=${totalLlmCalls} batches=${microBatches.length} modalities=${requestedModalities.length || 4} promptTokens=${totalPromptTokens} completionTokens=${totalCompletionTokens} tokensPerCard=${tokensPerCard} completionPerCard=${completionPerCard} durationMs=${durationMs}`
      );
    };

    const buildQuotaPayload = () => ({
      plan: activePlan,
      remainingDay: reservation.remainingDay,
      remainingMonth: reservation.remainingMonth,
      dailyLimit: reservation.dailyLimit,
      monthlyLimit: reservation.monthlyLimit,
      maxCardsPerDeck: maxCardsForPlan,
    });

    // --- MODE STREAMING NDJSON (mises à jour temps réel pour GenerationTracker) ---
    if (wantsStream) {
      const encoder = new TextEncoder();
      let closed = false;
      const stream = new ReadableStream({
        cancel() {
          closed = true;
          streamAbortController.abort();
        },
        async start(controller) {
          const sendLine = (obj: Record<string, unknown>) => {
            if (closed || streamAbortController.signal.aborted) return;
            try {
              controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
            } catch {
              closed = true;
              streamAbortController.abort();
            }
          };

          try {
            const result = await executeOrchestratedGeneration((ev) => {
              sendLine({ type: "progress", ...ev });
            });

            if (result.aborted || closed || streamAbortController.signal.aborted || req.signal?.aborted) {
              if (reservedRequestId) {
                await finalizeAiUnits({
                  userId: user.id,
                  requestId: reservedRequestId,
                  status: "refunded",
                  plan: activePlan,
                });
                reservedRequestId = null;
              }
              return;
            }

            logServerMetrics(result.cards.length);

            if (result.cards.length < Math.min(2, requestedCount)) {
              if (reservedRequestId) {
                await finalizeAiUnits({
                  userId: user.id,
                  requestId: reservedRequestId,
                  status: "refunded",
                  plan: activePlan,
                });
                reservedRequestId = null;
              }
              await logPersistentAiRequest({
                userId: user.id,
                functionName: "generate-smart-flashcards",
                inputChars: validated.content.length,
                status: 502,
              });
              sendLine({
                type: "error",
                code: "INSUFFICIENT_VALID_CARDS",
                error:
                  "Pas assez de cartes valides générées pour ce passage. Votre quota n'a pas été débité.",
              });
              return;
            }

            if (reservedRequestId) {
              await finalizeAiUnits({
                userId: user.id,
                requestId: reservedRequestId,
                status: "committed",
                actualUnits: 1,
                plan: activePlan,
              });
              reservedRequestId = null;
            }

            await logPersistentAiRequest({
              userId: user.id,
              functionName: "generate-smart-flashcards",
              inputChars: validated.content.length,
              status: 200,
            });

            sendLine({
              type: "complete",
              detectedSubject: result.detectedSubject,
              model: activeModelName,
              requestedCount,
              deliveredCount: result.cards.length,
              cappedByPlan: validated.count > maxCardsForPlan,
              cards: result.cards,
              quota: buildQuotaPayload(),
            });
          } catch (streamErr) {
            if (reservedRequestId) {
              await finalizeAiUnits({
                userId: user.id,
                requestId: reservedRequestId,
                status: "refunded",
                plan: activePlan,
              });
              reservedRequestId = null;
            }
            console.error("[generate-smart-flashcards] stream error:", streamErr);
            await logDiagnostic({
              function_name: "generate-smart-flashcards",
              user_id: user.id,
              status: 500,
              error: streamErr instanceof Error ? streamErr.message : String(streamErr),
            });
            sendLine({
              type: "error",
              code: "GENERATION_FAILED",
              error:
                "Erreur temporaire lors de la génération. Votre quota n'a pas été débité.",
            });
          } finally {
            if (!closed) {
              closed = true;
              try {
                controller.close();
              } catch {
                // ignore already closed
              }
            }
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
        },
      });
    }

    // --- MODE JSON CLASSIQUE (rétrocompatible si stream !== true) ---
    const result = await executeOrchestratedGeneration();
    if (result.aborted || streamAbortController.signal.aborted || req.signal?.aborted) {
      if (reservedRequestId) {
        await finalizeAiUnits({
          userId: user.id,
          requestId: reservedRequestId,
          status: "refunded",
          plan: activePlan,
        });
        reservedRequestId = null;
      }
      return jsonResponse({ error: "Génération annulée.", code: "AI_TIMEOUT" }, 499);
    }
    logServerMetrics(result.cards.length);

    const minRequiredCards = Math.min(2, requestedCount);
    if (result.cards.length < minRequiredCards) {
      await finalizeAiUnits({
        userId: user.id,
        requestId,
        status: "refunded",
        plan: activePlan,
      });
      reservedRequestId = null;
      await logPersistentAiRequest({
        userId: user.id,
        functionName: "generate-smart-flashcards",
        inputChars: validated.content.length,
        status: 502,
      });
      return jsonResponse(
        {
          error:
            "Le modèle IA n'a pas produit suffisamment de cartes valides pour ce texte. Vérifiez que le document contient un cours exploitable et réessayez.",
          code: "INSUFFICIENT_VALID_CARDS",
        },
        502
      );
    }

    await finalizeAiUnits({
      userId: user.id,
      requestId,
      status: "committed",
      actualUnits: 1,
      plan: activePlan,
    });
    reservedRequestId = null;

    await logPersistentAiRequest({
      userId: user.id,
      functionName: "generate-smart-flashcards",
      inputChars: validated.content.length,
      status: 200,
    });

    return jsonResponse({
      detectedSubject: result.detectedSubject,
      model: activeModelName,
      requestedCount,
      deliveredCount: result.cards.length,
      cappedByPlan: validated.count > maxCardsForPlan,
      cards: result.cards,
      quota: buildQuotaPayload(),
    });
  } catch (err: unknown) {
    if (reservedRequestId) {
      await finalizeAiUnits({
        userId: user.id,
        requestId: reservedRequestId,
        status: "refunded",
        plan: activePlan,
      });
    }
    await logPersistentAiRequest({
      userId: user.id,
      functionName: "generate-smart-flashcards",
      status: 500,
    });

    const isTimeout = err instanceof Error && err.name === "AbortError";
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error("[generate-smart-flashcards] error:", err);
    await logDiagnostic({
      function_name: "generate-smart-flashcards",
      user_id: user.id,
      status: isTimeout ? 504 : 500,
      error: errMsg,
    });

    return jsonResponse(
      {
        error: isTimeout
          ? "La génération a pris trop de temps. Réessayez avec un chapitre plus court ou dans quelques instants."
          : "Erreur temporaire lors de la génération des Smart Flashcards. Votre quota n'a pas été débité.",
        code: isTimeout ? "AI_TIMEOUT" : "GENERATION_FAILED",
      },
      isTimeout ? 504 : 500
    );
  }
});
