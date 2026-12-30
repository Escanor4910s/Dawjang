// supabase/functions/_shared/llm.ts
// Point d'accès unique à l'IA pour les fonctions serveur via OpenRouter (avec rotation de clés et chaîne de repli live).
// Variables reconnues : OPENROUTER_API_KEY(_1..10), OPENROUTER_FLASHCARDS_MODEL, OPENROUTER_GEMINI_MODEL, AI_DEFAULT_MODEL.
// Repli transparent : si aucune clé OpenRouter n'est configurée, la passerelle Lovable reste supportée.

export const AI_MODEL_FALLBACK = "anthropic/claude-haiku-5.5";

export const OPENROUTER_FALLBACK_MODELS: readonly string[] = [
  "anthropic/claude-haiku-5.5",
  "google/gemini-3.1-flash-lite",
  "google/gemini-2.5-flash-lite",
  "deepseek/deepseek-v4-flash",
  "anthropic/claude-haiku-4.5",
];

// Modèles retirés d'OpenRouter (HTTP 404) : automatiquement remappés vers un modèle live
const RETIRED_OPENROUTER_MODELS = new Set([
  "google/gemini-2.5-flash",
  "gemini-2.5-flash",
  "google/gemini-2.0-flash",
  "gemini-2.0-flash",
  "google/gemini-2.0-flash-001",
]);

function readEnv(name: string): string {
  try {
    if (typeof Deno !== "undefined" && typeof Deno?.env?.get === "function") {
      const val = Deno.env.get(name);
      if (val) return val.trim();
    }
  } catch {
    // ignore
  }
  return "";
}

function splitKeys(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[\r\n,;|]+/)
    .map((k) => k.trim())
    .filter((k) => k.length >= 12);
}

/**
 * Collecte toutes les clés OpenRouter disponibles (OPENROUTER_API_KEY, clés numérotées _1..10,
 * et alias historiques OPENROUTER_GEMINI_API_KEY / OPENROUTER_SONNET_API_KEY).
 */
export function resolveOpenRouterApiKeys(): string[] {
  const prefixes = [
    "OPENROUTER_API_KEY",
    "OPENROUTER_GEMINI_API_KEY",
    "OPENROUTER_SONNET_API_KEY",
  ];
  const collected: string[] = [];
  for (const prefix of prefixes) {
    const direct = readEnv(prefix);
    if (direct) collected.push(...splitKeys(direct));
    const plural = readEnv(`${prefix}S`);
    if (plural) collected.push(...splitKeys(plural));
    for (let i = 1; i <= 10; i++) {
      const numbered = readEnv(`${prefix}_${i}`);
      if (numbered) collected.push(...splitKeys(numbered));
    }
  }
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const key of collected) {
    if (key.startsWith("sk-ant-") || seen.has(key)) continue;
    seen.add(key);
    unique.push(key);
  }
  return unique;
}

/**
 * Normalise un identifiant de modèle OpenRouter et remappe automatiquement tout modèle retiré (HTTP 404).
 */
export function normalizeOpenRouterModel(raw?: string | null): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return AI_MODEL_FALLBACK;
  const lower = trimmed.toLowerCase();
  if (RETIRED_OPENROUTER_MODELS.has(lower)) {
    return AI_MODEL_FALLBACK;
  }
  if (trimmed.includes("/")) return trimmed;
  if (/^claude-/i.test(trimmed)) return `anthropic/${trimmed}`;
  if (/^(?:gpt-|o[134]-)/i.test(trimmed)) return `openai/${trimmed}`;
  if (/^deepseek-/i.test(trimmed)) return `deepseek/${trimmed}`;
  return `google/${trimmed}`;
}

/**
 * Claude 5.x (ex. anthropic/claude-haiku-5.5) rejette le paramètre `temperature` sur OpenRouter.
 */
export function modelSupportsTemperature(model: string): boolean {
  const lower = String(model || "").toLowerCase();
  return !/claude-(?:haiku|sonnet|opus|fable|mythos)-5/.test(lower);
}

/**
 * Anthropic sur OpenRouter rejette `response_format: { type: "json_object" }` (HTTP 400) ;
 * seuls `json_schema` ou JSON libre par consigne prompt sont acceptés.
 */
export function modelSupportsJsonObject(model: string): boolean {
  return !/^anthropic\//i.test(String(model || "").trim());
}

export function resolveDefaultAiModel(): string {
  const configured =
    readEnv("OPENROUTER_GEMINI_MODEL") ||
    readEnv("AI_DEFAULT_MODEL") ||
    readEnv("GEMINI_FLASH_MODEL");
  return normalizeOpenRouterModel(configured);
}

export const AI_MODEL = AI_MODEL_FALLBACK;

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const LOVABLE_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

export function hasAiKey(): boolean {
  return resolveOpenRouterApiKeys().length > 0 || Boolean(readEnv("LOVABLE_API_KEY"));
}

export function aiEndpoint(explicitOpenRouterKey?: string): {
  url: string;
  headers: Record<string, string>;
  model: string;
  provider: "openrouter" | "lovable";
} {
  const orKey = explicitOpenRouterKey || resolveOpenRouterApiKeys()[0];
  const model = resolveDefaultAiModel();
  if (orKey) {
    return {
      url: OPENROUTER_URL,
      model,
      provider: "openrouter",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orKey}`,
        "HTTP-Referer": readEnv("APP_PUBLIC_URL") || "https://dawjang.com",
        "X-Title": "DawJang",
      },
    };
  }
  return {
    url: LOVABLE_URL,
    model,
    provider: "lovable",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${readEnv("LOVABLE_API_KEY")}`,
    },
  };
}

function buildReasoningHint(targetModel: string): Record<string, unknown> | undefined {
  const lower = targetModel.toLowerCase();
  if (/gemini-2\.5/.test(lower)) {
    return { max_tokens: 0, exclude: true };
  }
  if (/claude-(?:haiku|sonnet)-5|gemini-3|deepseek-v4/.test(lower)) {
    return { effort: "minimal", exclude: true };
  }
  return undefined;
}

export function buildSanitizedPayload(
  body: Record<string, unknown>,
  targetModel: string,
  includeReasoningHint = true
): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...body, model: targetModel };
  if (!modelSupportsTemperature(targetModel)) {
    delete payload.temperature;
  }
  const rf = payload.response_format as { type?: string } | undefined;
  if (rf?.type === "json_object" && !modelSupportsJsonObject(targetModel)) {
    delete payload.response_format;
  }
  if (includeReasoningHint && payload.reasoning === undefined) {
    const hint = buildReasoningHint(targetModel);
    if (hint) payload.reasoning = hint;
  }
  // Claude 5.x utilise un thinking adaptatif compté dans max_tokens :
  // +1024 pour les petits lots (< 6000) et +3072 (plafond 12288) pour les lots denses (>= 6000),
  // afin d'éviter finish_reason=length / len=0 sur les vagues QCM.
  if (
    /claude-(?:haiku|sonnet)-5/i.test(targetModel) &&
    typeof payload.max_tokens === "number" &&
    payload.max_tokens > 0
  ) {
    const thinkingMargin = payload.max_tokens >= 6_000 ? 3_072 : 1_024;
    payload.max_tokens = Math.min(12_288, payload.max_tokens + thinkingMargin);
  }
  return payload;
}

/** Appel chat-completions (format OpenAI) avec le modèle configuré par env (ou repli sûr). */
export function callAI(body: Record<string, unknown>): Promise<Response> {
  const { url, headers, model } = aiEndpoint();
  const explicitModel =
    typeof body.model === "string" && body.model.trim()
      ? normalizeOpenRouterModel(body.model.trim())
      : model;
  return fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(buildSanitizedPayload(body, explicitModel)),
  });
}

export interface OpenRouterFallbackParams {
  body: Record<string, unknown>;
  preferredModel?: string;
  fallbackModels?: readonly string[];
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface OpenRouterFallbackResult {
  response: Response;
  model: string;
  provider: "openrouter" | "lovable";
}

/**
 * Exécute un appel OpenRouter (ou Lovable si aucune clé OpenRouter) avec :
 * - Remapping automatique des modèles retirés (ex. google/gemini-2.5-flash -> anthropic/claude-haiku-5.5)
 * - Omission automatique de `temperature` pour Claude 5.x
 * - Dégradation propre sur HTTP 400 (`json_schema` -> `json_object` -> JSON libre)
 * - Bascule automatique vers les modèles de secours en cas de HTTP 404 / 429 / 5xx ou timeout partiel
 */
export async function callOpenRouterWithFallback(
  params: OpenRouterFallbackParams
): Promise<OpenRouterFallbackResult> {
  const {
    body,
    preferredModel,
    fallbackModels = OPENROUTER_FALLBACK_MODELS,
    timeoutMs = 48_000,
    signal: externalSignal,
  } = params;

  const modelQueue = Array.from(
    new Set(
      [preferredModel, ...fallbackModels]
        .filter((m): m is string => typeof m === "string" && m.trim().length > 0)
        .map((m) => normalizeOpenRouterModel(m))
    )
  );
  if (modelQueue.length === 0) {
    modelQueue.push(AI_MODEL_FALLBACK);
  }

  const orKeys = resolveOpenRouterApiKeys();
  const lovableKey = readEnv("LOVABLE_API_KEY");
  const keySlots: Array<{ key: string; provider: "openrouter" | "lovable" }> =
    orKeys.length > 0
      ? orKeys.map((key) => ({ key, provider: "openrouter" as const }))
      : lovableKey
      ? [{ key: lovableKey, provider: "lovable" as const }]
      : [];

  if (keySlots.length === 0) {
    throw new Error("Aucune clé OpenRouter configurée sur le serveur (OPENROUTER_API_KEY).");
  }

  const deadline = Date.now() + timeoutMs;
  let lastResponse: Response | null = null;
  let lastModel = modelQueue[0];
  let lastProvider: "openrouter" | "lovable" = keySlots[0].provider;
  let lastError: unknown = null;

  const sendOnce = async (
    slot: { key: string; provider: "openrouter" | "lovable" },
    targetModel: string,
    payloadBody: Record<string, unknown>,
    includeReasoningHint = true
  ): Promise<Response> => {
    if (externalSignal?.aborted) {
      const abortErr = new Error("Génération annulée par le client.");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    const remaining = deadline - Date.now();
    if (remaining <= 1_500) {
      const abortErr = new Error("Délai dépassé lors de la génération IA.");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener("abort", onExternalAbort, { once: true });
    const attemptTimeout = Math.min(remaining, Math.max(12_000, Math.floor(timeoutMs * 0.7)));
    const timer = setTimeout(() => controller.abort(), attemptTimeout);
    const endpoint =
      slot.provider === "openrouter" ? aiEndpoint(slot.key) : aiEndpoint();
    try {
      return await fetch(endpoint.url, {
        method: "POST",
        headers: endpoint.headers,
        signal: controller.signal,
        body: JSON.stringify(
          buildSanitizedPayload(
            payloadBody,
            targetModel,
            includeReasoningHint && slot.provider === "openrouter"
          )
        ),
      });
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    }
  };

  for (let mIdx = 0; mIdx < modelQueue.length; mIdx++) {
    const targetModel = modelQueue[mIdx];
    const slot = keySlots[mIdx % keySlots.length];
    lastModel = targetModel;
    lastProvider = slot.provider;

    try {
      let res = await sendOnce(slot, targetModel, body, true);

      // Si le fournisseur rejette `json_schema` ou `reasoning` (HTTP 400), dégrader sans perdre `reasoning` en premier
      if (res.status === 400) {
        const rf = body.response_format as { type?: string } | undefined;
        if (rf?.type === "json_schema" && modelSupportsJsonObject(targetModel)) {
          res = await sendOnce(
            slot,
            targetModel,
            { ...body, response_format: { type: "json_object" } },
            true
          );
        }
        if (res.status === 400 && body.response_format) {
          const withoutFormat = { ...body };
          delete withoutFormat.response_format;
          res = await sendOnce(slot, targetModel, withoutFormat, true);
        }
        if (res.status === 400) {
          const withoutFormat = { ...body };
          delete withoutFormat.response_format;
          res = await sendOnce(slot, targetModel, withoutFormat, false);
        }
      }

      if (res.ok) {
        return { response: res, model: targetModel, provider: slot.provider };
      }

      lastResponse = res;
      const retriableOnNextModel = [400, 402, 404, 429, 500, 502, 503, 504].includes(res.status);
      if (!retriableOnNextModel) {
        return { response: res, model: targetModel, provider: slot.provider };
      }

      console.warn(
        `[llm] ${slot.provider}/${targetModel} HTTP ${res.status} — bascule vers le modèle suivant`
      );
    } catch (err) {
      lastError = err;
      if (externalSignal?.aborted) {
        throw err;
      }
      const remaining = deadline - Date.now();
      if (remaining <= 2_500) {
        throw err;
      }
      console.warn(
        `[llm] ${slot.provider}/${targetModel} erreur réseau/timeout — bascule vers le modèle suivant:`,
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  if (lastResponse) {
    return { response: lastResponse, model: lastModel, provider: lastProvider };
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Tous les modèles OpenRouter ont échoué.");
}
