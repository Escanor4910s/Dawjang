// supabase/functions/_shared/sonnet-pool.ts
// Pool multi-clés et rotation automatique pour Claude Sonnet 4.6 (rédacteur principal)
// et Gemini 2.5 Flash (superviseur anti-dégâts, audit d'annales & OCR Vision).

declare const Deno:
  | {
      env: {
        get(key: string): string | undefined;
      };
    }
  | undefined;

declare const process:
  | {
      env: Record<string, string | undefined>;
    }
  | undefined;

export type SonnetProviderKind = "anthropic" | "openrouter";
export type GeminiProviderKind = "gemini" | "openrouter" | "lovable";

export interface PoolKeyEntry<P extends string> {
  key: string;
  provider: P;
  slotIndex: number;
}

export interface PoolCallResult<T> {
  data: T;
  provider: string;
  model: string;
  slotIndex: number;
  totalSlots: number;
}

const DEFAULT_SONNET_MODEL = "claude-sonnet-4-6";
const DEFAULT_OPENROUTER_SONNET_MODEL = "anthropic/claude-sonnet-4.6";
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const DEFAULT_OPENROUTER_GEMINI_MODEL = "anthropic/claude-haiku-5.5";

const OPENROUTER_GEMINI_FALLBACK_MODELS = [
  "google/gemini-2.5-flash-lite",
  "deepseek/deepseek-v4-flash",
  "google/gemini-3.1-flash-lite",
];

function modelSupportsTemperature(model: string): boolean {
  const lower = String(model || "").toLowerCase();
  return !/claude-(?:haiku|sonnet|opus|fable|mythos)-5/.test(lower);
}

function modelSupportsOpenRouterCache(model: string): boolean {
  const lower = String(model || "").toLowerCase();
  return /^anthropic\/|^google\/gemini/.test(lower);
}

export type ThinkingLevel = "NONE" | "LOW" | "MEDIUM";

export function resolveDraftGeminiModel(provider: GeminiProviderKind): string {
  if (provider === "gemini") {
    return (
      readEnv("GEMINI_FLASH_MODEL") ||
      readEnv("EXAM_DRAFT_GEMINI_MODEL") ||
      readEnv("GEMINI_REPAIR_MODEL") ||
      DEFAULT_GEMINI_MODEL
    );
  }
  return (
    readEnv("OPENROUTER_GEMINI_MODEL") ||
    readEnv("EXAM_DRAFT_MODEL") ||
    readEnv("GEMINI_REPAIR_OPENROUTER_MODEL") ||
    DEFAULT_OPENROUTER_GEMINI_MODEL
  );
}

export function resolveCriticSonnetModel(provider: SonnetProviderKind): string {
  if (provider === "anthropic") {
    return (
      readEnv("CLAUDE_SONNET_MODEL") ||
      readEnv("EXAM_CRITIC_ANTHROPIC_MODEL") ||
      readEnv("SONNET_MODEL") ||
      DEFAULT_SONNET_MODEL
    );
  }
  return (
    readEnv("OPENROUTER_SONNET_MODEL") ||
    readEnv("EXAM_CRITIC_MODEL") ||
    readEnv("SONNET_OPENROUTER_MODEL") ||
    DEFAULT_OPENROUTER_SONNET_MODEL
  );
}

export function resolvePreprocessHaikuModel(provider: SonnetProviderKind): string {
  if (provider === "anthropic") {
    return readEnv("CLAUDE_HAIKU_MODEL") || resolveCriticSonnetModel("anthropic");
  }
  return readEnv("OPENROUTER_HAIKU_MODEL") || resolveCriticSonnetModel("openrouter");
}

/**
 * Plafond de réflexion adapté à la génération du modèle Gemini :
 * - Gemini 2.5 : `thinkingBudget` en jetons (0, 512 ou 1024) — évite la dérive jusqu'à 8192 jetons cachés.
 * - Gemini 3.x / 4.x : `thinkingLevel` ("LOW" | "MEDIUM") — ne combine jamais les deux paramètres.
 */
export function buildGeminiThinkingConfig(
  model: string,
  level: ThinkingLevel = "LOW"
): Record<string, unknown> {
  const lower = String(model || "").toLowerCase();
  if (/gemini-2\.5/.test(lower)) {
    const budget = level === "NONE" ? 0 : level === "MEDIUM" ? 1024 : 512;
    return { thinkingBudget: budget };
  }
  return { thinkingLevel: level === "MEDIUM" ? "MEDIUM" : "LOW" };
}

/**
 * Plafond de raisonnement au format OpenRouter (compatible Gemini 2.5/3.x & modèles reasoning).
 */
export function buildOpenRouterReasoningConfig(
  model: string,
  level: ThinkingLevel = "LOW"
): Record<string, unknown> | undefined {
  const lower = String(model || "").toLowerCase();
  if (!/gemini-2\.5|gemini-3|gemini-4|claude-3\.7|claude-sonnet-4|claude-sonnet-5|claude-haiku-5|deepseek-v4/.test(lower)) {
    return undefined;
  }
  if (level === "NONE") {
    return /gemini-2\.5/.test(lower)
      ? { max_tokens: 0, exclude: true }
      : { effort: "minimal", exclude: true };
  }
  if (/gemini-2\.5/.test(lower)) {
    return { max_tokens: level === "MEDIUM" ? 1024 : 512, exclude: true };
  }
  return { effort: level === "MEDIUM" ? "medium" : "low", exclude: true };
}

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const LOVABLE_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

let sonnetCursor = 0;
let geminiCursor = 0;
// Clé de cooldown scopée par provider + modèle + clé API pour éviter qu'un échec Sonnet
// ne mette la même clé OpenRouter en cooldown pour Gemini.
const keyCooldownUntil = new Map<string, number>();
let lastPoolError = "";

export function resetPoolCursorsForTest(): void {
  sonnetCursor = 0;
  geminiCursor = 0;
  keyCooldownUntil.clear();
  lastPoolError = "";
}

export function getLastPoolError(): string {
  return lastPoolError;
}

function cooldownKey(provider: string, model: string, key: string): string {
  return `${provider}::${model}::${key}`;
}

function markKeyFailure(provider: string, model: string, key: string, status?: number, detail = ""): void {
  const isPermanentOrAuth = status === 401 || status === 403 || status === 402;
  const cooldownMs = isPermanentOrAuth ? 180_000 : 30_000;
  keyCooldownUntil.set(cooldownKey(provider, model, key), Date.now() + cooldownMs);
  lastPoolError = `[${provider}/${model}] HTTP ${status || "NET"} ${detail.slice(0, 220)}`.trim();
}

function markKeySuccess(provider: string, model: string, key: string): void {
  keyCooldownUntil.delete(cooldownKey(provider, model, key));
}

function readEnv(name: string): string {
  try {
    if (typeof Deno !== "undefined" && typeof Deno?.env?.get === "function") {
      const val = Deno.env.get(name);
      if (val) return val.trim();
    }
  } catch {
    // ignore Deno read error
  }
  try {
    if (typeof process !== "undefined" && process?.env) {
      const val = process.env[name];
      if (val) return String(val).trim();
    }
  } catch {
    // ignore process.env read error
  }
  return "";
}

export function splitEnvKeys(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[\r\n,;|]+/)
    .map((k) => k.trim())
    .filter((k) => k.length >= 12);
}

function collectNumberedEnv(prefixes: string[], maxIndex = 20): string[] {
  const out: string[] = [];
  for (const prefix of prefixes) {
    const direct = readEnv(prefix);
    if (direct) out.push(...splitEnvKeys(direct));
    const plural = readEnv(`${prefix}S`);
    if (plural) out.push(...splitEnvKeys(plural));
    for (let i = 1; i <= maxIndex; i++) {
      const numbered = readEnv(`${prefix}_${i}`);
      if (numbered) out.push(...splitEnvKeys(numbered));
    }
  }
  return out;
}

function dedupeEntries<P extends string>(entries: Array<{ key: string; provider: P }>): PoolKeyEntry<P>[] {
  const seen = new Set<string>();
  const unique: PoolKeyEntry<P>[] = [];
  for (const entry of entries) {
    if (!entry.key || seen.has(entry.key)) continue;
    seen.add(entry.key);
    unique.push({
      key: entry.key,
      provider: entry.provider,
      slotIndex: unique.length + 1,
    });
  }
  return unique;
}

function openRouterHeaders(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
    "HTTP-Referer": readEnv("APP_PUBLIC_URL") || readEnv("SITE_URL") || "https://obsmed.space",
    "X-Title": "DawJang Examen Blanc",
  };
}

export function resolveSonnetKeyPool(): PoolKeyEntry<SonnetProviderKind>[] {
  const collected: Array<{ key: string; provider: SonnetProviderKind }> = [];

  for (const k of collectNumberedEnv(["SONNET_API_KEY", "ANTHROPIC_API_KEY", "CLAUDE_API_KEY"])) {
    collected.push({
      key: k,
      provider: k.startsWith("sk-or-") ? "openrouter" : "anthropic",
    });
  }

  for (const k of collectNumberedEnv(["OPENROUTER_SONNET_API_KEY", "OPENROUTER_API_KEY"])) {
    collected.push({
      key: k,
      provider: k.startsWith("sk-ant-") ? "anthropic" : "openrouter",
    });
  }

  return dedupeEntries(collected);
}

export function resolveGeminiRepairKeyPool(): PoolKeyEntry<GeminiProviderKind>[] {
  const collected: Array<{ key: string; provider: GeminiProviderKind }> = [];

  for (const k of collectNumberedEnv(["GEMINI_API_KEY", "GOOGLE_API_KEY"])) {
    collected.push({ key: k, provider: "gemini" });
  }
  for (const k of collectNumberedEnv(["OPENROUTER_GEMINI_API_KEY", "OPENROUTER_API_KEY"])) {
    if (!k.startsWith("sk-ant-")) {
      collected.push({ key: k, provider: "openrouter" });
    }
  }
  const lovable = readEnv("LOVABLE_API_KEY");
  if (lovable) {
    collected.push({ key: lovable, provider: "lovable" });
  }

  return dedupeEntries(collected);
}

export function getAiPoolSummary() {
  return {
    sonnetKeysCount: resolveSonnetKeyPool().length,
    geminiKeysCount: resolveGeminiRepairKeyPool().length,
    hasOpenAiFallback: Boolean(readEnv("OPENAI_API_KEY")),
    sonnetModel: resolveCriticSonnetModel("openrouter"),
    geminiModel: resolveDraftGeminiModel("openrouter"),
    ocrEngine: readEnv("EXAM_OCR_ENGINE") || "mistral-ocr",
  };
}

function rotateOrder<T extends { key: string; provider: string }>(
  items: T[],
  cursor: number,
  modelResolver: (item: T) => string
): T[] {
  if (items.length <= 1) return items;
  const start = ((cursor % items.length) + items.length) % items.length;
  const rotated = [...items.slice(start), ...items.slice(0, start)];
  const now = Date.now();
  const healthy = rotated.filter(
    (item) => (keyCooldownUntil.get(cooldownKey(item.provider, modelResolver(item), item.key)) || 0) <= now
  );
  const cooling = rotated.filter(
    (item) => (keyCooldownUntil.get(cooldownKey(item.provider, modelResolver(item), item.key)) || 0) > now
  );
  return healthy.length > 0 ? [...healthy, ...cooling] : rotated;
}

export function safeParseJsonObject(rawText: string): any | null {
  const stripped = String(rawText || "")
    .replace(/^[\s\S]*?```(?:json)?\s*/i, "")
    .replace(/\s*```[\s\S]*$/i, "")
    .trim();
  if (!stripped) return null;

  const tryParse = (candidate: string): any | null => {
    try {
      return JSON.parse(candidate);
    } catch {
      try {
        return JSON.parse(candidate.replace(/,\s*([}\]])/g, "$1"));
      } catch {
        return null;
      }
    }
  };

  const direct = tryParse(stripped);
  if (direct !== null) return direct;

  const firstBrace = stripped.indexOf("{");
  const firstBracket = stripped.indexOf("[");

  // Si la réponse commence par un tableau JSON [...], tenter d'abord l'extraction entre '[' et ']'
  if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
    const lastBracket = stripped.lastIndexOf("]");
    if (lastBracket > firstBracket) {
      const arrParsed = tryParse(stripped.slice(firstBracket, lastBracket + 1));
      if (arrParsed !== null) return arrParsed;
    }
  }

  if (firstBrace !== -1) {
    const lastBrace = stripped.lastIndexOf("}");
    if (lastBrace > firstBrace) {
      const objParsed = tryParse(stripped.slice(firstBrace, lastBrace + 1));
      if (objParsed !== null) return objParsed;
    }
  }

  // Récupération chirurgicale des objets complets si la sortie a été tronquée en fin de flux
  const arrayAnchor =
    stripped.indexOf('"questions"') !== -1
      ? stripped.indexOf("[", stripped.indexOf('"questions"'))
      : firstBracket;
  if (arrayAnchor !== -1) {
    const content = stripped.slice(arrayAnchor + 1);
    const salvaged: unknown[] = [];
    let depth = 0;
    let objStart = -1;
    let inStr = false;
    let esc = false;
    for (let i = 0; i < content.length; i++) {
      const ch = content[i];
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === "\\") {
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (inStr) continue;
      if (ch === "{") {
        if (depth === 0) objStart = i;
        depth++;
      } else if (ch === "}") {
        depth--;
        if (depth === 0 && objStart !== -1) {
          const item = tryParse(content.slice(objStart, i + 1));
          if (item && typeof item === "object") salvaged.push(item);
          objStart = -1;
        }
      }
    }
    if (salvaged.length > 0) {
      return stripped.indexOf('"questions"') !== -1 ? { questions: salvaged } : salvaged;
    }
  }

  return null;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function invokeSingleSonnetKey(params: {
  entry: PoolKeyEntry<SonnetProviderKind>;
  systemPrompt: string;
  userContent: string | any[];
  cachedCoursePrefix?: string;
  sessionId?: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
}): Promise<{ text: string; model: string } | null> {
  const { entry, systemPrompt, userContent, cachedCoursePrefix, sessionId, temperature, maxTokens, timeoutMs } = params;
  const anthropicModel = resolveCriticSonnetModel("anthropic");
  const openrouterModel = resolveCriticSonnetModel("openrouter");
  const activeModel = entry.provider === "anthropic" ? anthropicModel : openrouterModel;

  try {
    if (entry.provider === "anthropic") {
      const headers: Record<string, string> = {
        "x-api-key": entry.key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      };
      const useCache =
        Boolean(cachedCoursePrefix) &&
        typeof cachedCoursePrefix === "string" &&
        cachedCoursePrefix.length >= 4500 &&
        typeof userContent === "string";
      if (useCache) {
        headers["anthropic-beta"] = "prompt-caching-2024-07-31";
      }

      const prefixAlreadyInUser =
        Boolean(cachedCoursePrefix) &&
        typeof userContent === "string" &&
        userContent.includes(cachedCoursePrefix!.slice(0, Math.min(180, cachedCoursePrefix!.length)));

      const strippedUserForCache =
        useCache && prefixAlreadyInUser && typeof userContent === "string"
          ? userContent.replace(cachedCoursePrefix!, "").trim() || "Génère le bloc demandé."
          : userContent;

      const nonCachedContent =
        !useCache && cachedCoursePrefix && !prefixAlreadyInUser && typeof userContent === "string"
          ? `${cachedCoursePrefix}\n\n${userContent}`
          : userContent;

      const bodyPayload = useCache
        ? {
            model: anthropicModel,
            max_tokens: maxTokens,
            temperature,
            system: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }],
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: cachedCoursePrefix, cache_control: { type: "ephemeral" } },
                  { type: "text", text: strippedUserForCache },
                ],
              },
            ],
          }
        : {
            model: anthropicModel,
            max_tokens: maxTokens,
            temperature,
            system: systemPrompt,
            messages: [{ role: "user", content: nonCachedContent }],
          };

      const resp = await fetchWithTimeout(
        ANTHROPIC_URL,
        {
          method: "POST",
          headers,
          body: JSON.stringify(bodyPayload),
        },
        timeoutMs
      );
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        markKeyFailure("anthropic", anthropicModel, entry.key, resp.status, errBody);
        console.warn(`[sonnet-pool:anthropic#slot-${entry.slotIndex}] HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
        return null;
      }
      markKeySuccess("anthropic", anthropicModel, entry.key);
      const data = await resp.json();
      const text = (Array.isArray(data?.content) ? data.content : [])
        .map((c: any) => c?.text || "")
        .join("\n")
        .trim();
      return text ? { text, model: anthropicModel } : null;
    }

    const messages: any[] = [];
    const useOpenRouterCache =
      typeof cachedCoursePrefix === "string" &&
      cachedCoursePrefix.length >= 1800 &&
      typeof userContent === "string";

    if (systemPrompt) {
      messages.push(
        useOpenRouterCache && systemPrompt.length >= 900
          ? {
              role: "system",
              content: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }],
            }
          : { role: "system", content: systemPrompt }
      );
    }

    const prefixAlreadyInOpenRouterUser =
      Boolean(cachedCoursePrefix) &&
      typeof userContent === "string" &&
      userContent.includes(cachedCoursePrefix!.slice(0, Math.min(180, cachedCoursePrefix!.length)));

    if (useOpenRouterCache) {
      const dynamicTail = prefixAlreadyInOpenRouterUser
        ? (userContent as string).replace(cachedCoursePrefix!, "").trim() || "Génère le bloc demandé."
        : (userContent as string);
      messages.push({
        role: "user",
        content: [
          { type: "text", text: cachedCoursePrefix, cache_control: { type: "ephemeral" } },
          { type: "text", text: dynamicTail },
        ],
      });
    } else {
      const fullUserContent =
        cachedCoursePrefix && !prefixAlreadyInOpenRouterUser && typeof userContent === "string"
          ? `${cachedCoursePrefix}\n\n${userContent}`
          : userContent;
      messages.push({ role: "user", content: fullUserContent });
    }

    const resp = await fetchWithTimeout(
      OPENROUTER_URL,
      {
        method: "POST",
        headers: openRouterHeaders(entry.key),
        body: JSON.stringify({
          model: openrouterModel,
          ...(modelSupportsTemperature(openrouterModel) ? { temperature } : {}),
          max_tokens: maxTokens,
          ...(sessionId ? { user: sessionId } : {}),
          messages,
        }),
      },
      timeoutMs
    );
    if (!resp.ok) {
      const errBody = await resp.text().catch(() => "");
      markKeyFailure("openrouter", openrouterModel, entry.key, resp.status, errBody);
      console.warn(`[sonnet-pool:openrouter#slot-${entry.slotIndex}] HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
      return null;
    }
    markKeySuccess("openrouter", openrouterModel, entry.key);
    const data = await resp.json();
    const text = String(data?.choices?.[0]?.message?.content || "").trim();
    return text ? { text, model: openrouterModel } : null;
  } catch (err: any) {
    markKeyFailure(entry.provider, activeModel, entry.key, 0, String(err?.message || err));
    console.warn(`[sonnet-pool:${entry.provider}#slot-${entry.slotIndex}]`, err?.message || err);
    return null;
  }
}

async function invokeSingleGeminiKey(params: {
  entry: PoolKeyEntry<GeminiProviderKind>;
  systemPrompt: string;
  userContent: string | any[];
  cachedCoursePrefix?: string;
  sessionId?: string;
  thinkingLevel?: ThinkingLevel;
  responseJsonSchema?: Record<string, unknown>;
  modelOverride?: string;
  temperature: number;
  maxTokens: number;
  expectJson: boolean;
  timeoutMs: number;
}): Promise<{ text: string; model: string } | null> {
  const {
    entry,
    systemPrompt,
    userContent,
    cachedCoursePrefix,
    sessionId,
    thinkingLevel = "LOW",
    responseJsonSchema,
    modelOverride,
    temperature,
    maxTokens,
    expectJson,
    timeoutMs,
  } = params;
  const geminiModel = resolveDraftGeminiModel("gemini");
  const openrouterModel =
    (modelOverride && modelOverride.trim()) || resolveDraftGeminiModel("openrouter");
  const activeModel = entry.provider === "gemini" ? geminiModel : openrouterModel;

  try {
    if (entry.provider === "gemini") {
      const prefixAlreadyInUser =
        Boolean(cachedCoursePrefix) &&
        typeof userContent === "string" &&
        userContent.includes(cachedCoursePrefix!.slice(0, Math.min(180, cachedCoursePrefix!.length)));
      const parts = Array.isArray(userContent)
        ? userContent
        : cachedCoursePrefix && !prefixAlreadyInUser
        ? [{ text: cachedCoursePrefix }, { text: String(userContent || "") }]
        : [{ text: String(userContent || "") }];
      const bodyPayload: Record<string, unknown> = {
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
          thinkingConfig: buildGeminiThinkingConfig(geminiModel, thinkingLevel),
          ...(expectJson ? { responseMimeType: "application/json" } : {}),
          ...(expectJson && responseJsonSchema ? { responseJsonSchema } : {}),
        },
      };
      if (systemPrompt) {
        bodyPayload.systemInstruction = { parts: [{ text: systemPrompt }] };
      }

      const resp = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": entry.key,
          },
          body: JSON.stringify(bodyPayload),
        },
        timeoutMs
      );
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        markKeyFailure("gemini", geminiModel, entry.key, resp.status, errBody);
        console.warn(`[gemini-pool:direct#slot-${entry.slotIndex}] HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
        return null;
      }
      markKeySuccess("gemini", geminiModel, entry.key);
      const data = await resp.json();
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .filter((p: any) => !p?.thought)
        .map((p: any) => p?.text || "")
        .join("\n")
        .trim();
      return text ? { text, model: geminiModel } : null;
    }

    const url = entry.provider === "openrouter" ? OPENROUTER_URL : LOVABLE_URL;
    const headers =
      entry.provider === "openrouter"
        ? openRouterHeaders(entry.key)
        : { "Content-Type": "application/json", Authorization: `Bearer ${entry.key}` };

    const useOpenRouterCache =
      entry.provider === "openrouter" &&
      typeof cachedCoursePrefix === "string" &&
      cachedCoursePrefix.length >= 1800 &&
      typeof userContent === "string";

    const prefixAlreadyInUser =
      Boolean(cachedCoursePrefix) &&
      typeof userContent === "string" &&
      userContent.includes(cachedCoursePrefix!.slice(0, Math.min(180, cachedCoursePrefix!.length)));

    const messages: any[] = [];
    if (systemPrompt) {
      messages.push(
        useOpenRouterCache && systemPrompt.length >= 900
          ? {
              role: "system",
              content: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }],
            }
          : { role: "system", content: systemPrompt }
      );
    }
    if (useOpenRouterCache) {
      const dynamicTail = prefixAlreadyInUser
        ? (userContent as string).replace(cachedCoursePrefix!, "").trim() || "Génère le bloc demandé."
        : (userContent as string);
      messages.push({
        role: "user",
        content: [
          { type: "text", text: cachedCoursePrefix, cache_control: { type: "ephemeral" } },
          { type: "text", text: dynamicTail },
        ],
      });
    } else if (cachedCoursePrefix && !prefixAlreadyInUser && typeof userContent === "string") {
      messages.push({ role: "user", content: `${cachedCoursePrefix}\n\n${userContent}` });
    } else {
      messages.push({ role: "user", content: userContent });
    }

    const candidateModels =
      entry.provider === "openrouter"
        ? Array.from(new Set([openrouterModel, ...OPENROUTER_GEMINI_FALLBACK_MODELS]))
        : [openrouterModel];

    const plainMessages =
      typeof userContent === "string"
        ? [
            ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
            {
              role: "user",
              content:
                cachedCoursePrefix && !prefixAlreadyInUser
                  ? `${cachedCoursePrefix}\n\n${userContent}`
                  : userContent,
            },
          ]
        : messages;

    const nowTs = Date.now();
    for (let mIdx = 0; mIdx < candidateModels.length; mIdx++) {
      const targetModel = candidateModels[mIdx];
      const cooledUntil = keyCooldownUntil.get(cooldownKey(entry.provider, targetModel, entry.key)) || 0;
      if (cooledUntil > nowTs && mIdx + 1 < candidateModels.length) {
        continue;
      }

      const reasoningCfg =
        entry.provider === "openrouter" ? buildOpenRouterReasoningConfig(targetModel, thinkingLevel) : undefined;
      const effectiveMessages =
        entry.provider === "openrouter" && useOpenRouterCache && modelSupportsOpenRouterCache(targetModel)
          ? messages
          : plainMessages;

      const effectiveMaxTokens =
        entry.provider === "openrouter" && /claude-(?:haiku|sonnet)-5/i.test(targetModel)
          ? Math.min(12_288, maxTokens + 3_072)
          : maxTokens;

      const resp = await fetchWithTimeout(
        url,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            model: targetModel,
            ...(modelSupportsTemperature(targetModel) ? { temperature } : {}),
            max_tokens: effectiveMaxTokens,
            ...(reasoningCfg ? { reasoning: reasoningCfg } : {}),
            ...(entry.provider === "openrouter" && sessionId ? { user: sessionId } : {}),
            ...(expectJson && !/^anthropic\//i.test(targetModel)
              ? { response_format: { type: "json_object" } }
              : {}),
            messages: effectiveMessages,
          }),
        },
        timeoutMs
      );
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        console.warn(`[gemini-pool:${entry.provider}#slot-${entry.slotIndex}:${targetModel}] HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
        markKeyFailure(entry.provider, targetModel, entry.key, resp.status, errBody);
        if ((resp.status === 404 || resp.status === 400 || resp.status === 503) && mIdx + 1 < candidateModels.length) {
          continue;
        }
        return null;
      }
      const data = await resp.json();
      const finishReason = String(data?.choices?.[0]?.finish_reason || "");
      const text = String(data?.choices?.[0]?.message?.content || "").trim();
      if (text && !(expectJson && finishReason === "length" && !safeParseJsonObject(text))) {
        markKeySuccess(entry.provider, targetModel, entry.key);
        return { text, model: targetModel };
      }
      markKeyFailure(
        entry.provider,
        targetModel,
        entry.key,
        502,
        `empty_or_truncated finish=${finishReason || "unknown"} len=${text.length}`
      );
      console.warn(
        `[gemini-pool:${entry.provider}#slot-${entry.slotIndex}:${targetModel}] réponse vide/tronquée (finish=${finishReason || "unknown"}, len=${text.length}) — modèle suivant`
      );
    }
    return null;
  } catch (err: any) {
    markKeyFailure(entry.provider, activeModel, entry.key, 0, String(err?.message || err));
    console.warn(`[gemini-pool:${entry.provider}#slot-${entry.slotIndex}]`, err?.message || err);
    return null;
  }
}

export async function callSonnet46Json<T = any>(params: {
  systemPrompt: string;
  userPrompt: string;
  cachedCoursePrefix?: string;
  sessionId?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  validate?: (parsed: any) => boolean;
}): Promise<PoolCallResult<T> | null> {
  const pool = resolveSonnetKeyPool();
  if (pool.length === 0) return null;

  const anthropicModel = resolveCriticSonnetModel("anthropic");
  const openrouterModel = resolveCriticSonnetModel("openrouter");
  const ordered = rotateOrder(pool, sonnetCursor, (e) => (e.provider === "anthropic" ? anthropicModel : openrouterModel));
  sonnetCursor = (sonnetCursor + 1) % pool.length;

  for (const entry of ordered) {
    const raw = await invokeSingleSonnetKey({
      entry,
      systemPrompt: params.systemPrompt,
      userContent: params.userPrompt,
      cachedCoursePrefix: params.cachedCoursePrefix,
      sessionId: params.sessionId,
      temperature: params.temperature ?? 0.35,
      maxTokens: Math.min(8192, Math.max(1024, params.maxTokens ?? 4096)),
      timeoutMs: params.timeoutMs ?? 38000,
    });
    if (!raw?.text) continue;
    const parsed = safeParseJsonObject(raw.text);
    if (!parsed) {
      lastPoolError = `[sonnet/${raw.model}] Réponse JSON tronquée ou malformée.`;
      console.warn(`[sonnet-pool] JSON non parsable (arrêt sans brûler les autres clés): ${raw.text.slice(0, 180)}`);
      return null;
    }
    if (params.validate && !params.validate(parsed)) {
      lastPoolError = `[sonnet/${raw.model}] Schéma JSON rejeté par validate().`;
      console.warn(`[sonnet-pool] JSON rejeté par validate() (arrêt sans brûler les autres clés)`);
      return null;
    }
    return {
      data: parsed as T,
      provider: `sonnet-${entry.provider}`,
      model: raw.model,
      slotIndex: entry.slotIndex,
      totalSlots: pool.length,
    };
  }
  return null;
}

export async function callGemini25Json<T = any>(params: {
  systemPrompt: string;
  userPrompt: string;
  cachedCoursePrefix?: string;
  sessionId?: string;
  thinkingLevel?: ThinkingLevel;
  responseJsonSchema?: Record<string, unknown>;
  modelOverride?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  validate?: (parsed: any) => boolean;
}): Promise<PoolCallResult<T> | null> {
  const pool = resolveGeminiRepairKeyPool();
  if (pool.length === 0) return null;

  const geminiModel = resolveDraftGeminiModel("gemini");
  const openrouterModel =
    (params.modelOverride && params.modelOverride.trim()) || resolveDraftGeminiModel("openrouter");
  const ordered = rotateOrder(pool, geminiCursor, (e) => (e.provider === "gemini" ? geminiModel : openrouterModel));
  geminiCursor = (geminiCursor + 1) % pool.length;

  for (const entry of ordered) {
    const raw = await invokeSingleGeminiKey({
      entry,
      systemPrompt: params.systemPrompt,
      userContent: params.userPrompt,
      cachedCoursePrefix: params.cachedCoursePrefix,
      sessionId: params.sessionId,
      thinkingLevel: params.thinkingLevel ?? "LOW",
      responseJsonSchema: params.responseJsonSchema,
      modelOverride: params.modelOverride,
      temperature: params.temperature ?? 0.1,
      maxTokens: Math.min(8192, Math.max(1024, params.maxTokens ?? 4096)),
      expectJson: true,
      timeoutMs: params.timeoutMs ?? 24000,
    });
    if (!raw?.text) continue;
    const parsed = safeParseJsonObject(raw.text);
    if (!parsed) {
      lastPoolError = `[gemini/${raw.model}] Réponse JSON tronquée ou malformée.`;
      console.warn(`[gemini-pool] JSON non parsable (arrêt sans brûler les autres clés): ${raw.text.slice(0, 180)}`);
      return null;
    }
    if (params.validate && !params.validate(parsed)) {
      lastPoolError = `[gemini/${raw.model}] Schéma JSON rejeté par validate().`;
      console.warn(`[gemini-pool] JSON rejeté par validate() (arrêt sans brûler les autres clés)`);
      return null;
    }
    return {
      data: parsed as T,
      provider: `gemini-${entry.provider}`,
      model: raw.model,
      slotIndex: entry.slotIndex,
      totalSlots: pool.length,
    };
  }
  return null;
}

export async function callSonnet46Vision(params: {
  images: Array<{ pageNumber?: number; mimeType?: string; data: string }>;
  promptText: string;
  timeoutMs?: number;
}): Promise<{ extractedText: string; provider: string; model: string } | null> {
  const pool = resolveSonnetKeyPool();
  if (pool.length === 0) return null;

  const anthropicModel = readEnv("SONNET_MODEL") || DEFAULT_SONNET_MODEL;
  const openrouterModel = readEnv("SONNET_OPENROUTER_MODEL") || DEFAULT_OPENROUTER_SONNET_MODEL;
  const ordered = rotateOrder(pool, sonnetCursor, (e) => (e.provider === "anthropic" ? anthropicModel : openrouterModel));
  sonnetCursor = (sonnetCursor + 1) % pool.length;

  for (const entry of ordered) {
    const content: any[] = [];
    for (let i = 0; i < params.images.length; i++) {
      const img = params.images[i];
      const base64 = String(img.data || "").includes(",") ? String(img.data).split(",")[1] : String(img.data || "");
      if (!base64) continue;
      const mimeType = img.mimeType || "image/jpeg";
      content.push({ type: "text", text: `--- PAGE ${img.pageNumber || i + 1} ---` });
      if (entry.provider === "anthropic") {
        content.push({
          type: "image",
          source: { type: "base64", media_type: mimeType, data: base64 },
        });
      } else {
        content.push({
          type: "image_url",
          image_url: { url: `data:${mimeType};base64,${base64}` },
        });
      }
    }
    if (content.length === 0) return null;
    content.push({ type: "text", text: params.promptText });

    const raw = await invokeSingleSonnetKey({
      entry,
      systemPrompt: "",
      userContent: content,
      temperature: 0.05,
      maxTokens: 4096,
      timeoutMs: params.timeoutMs ?? 24000,
    });
    if (raw?.text && raw.text.length > 20) {
      return {
        extractedText: raw.text,
        provider: `sonnet-${entry.provider}`,
        model: raw.model,
      };
    }
  }
  return null;
}

export async function callGemini25Vision(params: {
  images: Array<{ pageNumber?: number; mimeType?: string; data: string }>;
  promptText: string;
  timeoutMs?: number;
}): Promise<{ extractedText: string; provider: string; model: string } | null> {
  const pool = resolveGeminiRepairKeyPool();
  if (pool.length === 0) return null;

  const geminiModel = readEnv("GEMINI_REPAIR_MODEL") || DEFAULT_GEMINI_MODEL;
  const openrouterModel = readEnv("GEMINI_REPAIR_OPENROUTER_MODEL") || DEFAULT_OPENROUTER_GEMINI_MODEL;
  const ordered = rotateOrder(pool, geminiCursor, (e) => (e.provider === "gemini" ? geminiModel : openrouterModel));
  geminiCursor = (geminiCursor + 1) % pool.length;

  for (const entry of ordered) {
    const content: any[] = [];
    for (let i = 0; i < params.images.length; i++) {
      const img = params.images[i];
      const base64 = String(img.data || "").includes(",") ? String(img.data).split(",")[1] : String(img.data || "");
      if (!base64) continue;
      const mimeType = img.mimeType || "image/jpeg";
      if (entry.provider === "gemini") {
        content.push({ text: `--- PAGE ${img.pageNumber || i + 1} ---` });
        content.push({ inlineData: { mimeType, data: base64 } });
      } else {
        content.push({ type: "text", text: `--- PAGE ${img.pageNumber || i + 1} ---` });
        content.push({ type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } });
      }
    }
    if (content.length === 0) return null;
    content.push(entry.provider === "gemini" ? { text: params.promptText } : { type: "text", text: params.promptText });

    const raw = await invokeSingleGeminiKey({
      entry,
      systemPrompt: "",
      userContent: content,
      thinkingLevel: "NONE",
      temperature: 0.05,
      maxTokens: 6144,
      expectJson: false,
      timeoutMs: params.timeoutMs ?? 22000,
    });
    if (raw?.text && raw.text.length > 20) {
      return {
        extractedText: raw.text,
        provider: `gemini-${entry.provider}`,
        model: raw.model,
      };
    }
  }
  return null;
}

/**
 * OCR PDF dédié via Mistral OCR 3 :
 * 1. API directe Mistral (`MISTRAL_API_KEY`) si configurée (`mistral-ocr-latest` / `mistral-ocr-2512`).
 * 2. Zéro nouvelle clé : plugin OpenRouter `file-parser` (`engine: "mistral-ocr"`) via `OPENROUTER_API_KEY`.
 */
export async function callMistralPdfOcr(params: {
  pdfBase64: string;
  fileName?: string;
  promptText: string;
  timeoutMs?: number;
}): Promise<{ extractedText: string; provider: string; model: string } | null> {
  const cleanB64 = String(params.pdfBase64 || "").includes(",")
    ? String(params.pdfBase64).split(",")[1]
    : String(params.pdfBase64 || "").trim();
  if (cleanB64.length < 100) return null;

  const timeoutMs = params.timeoutMs ?? 28000;
  const dataUri = `data:application/pdf;base64,${cleanB64}`;

  // 1. Direct Mistral OCR REST si MISTRAL_API_KEY est configurée
  const mistralKey = readEnv("MISTRAL_API_KEY");
  if (mistralKey) {
    const mistralOcrModel = readEnv("EXAM_MISTRAL_OCR_MODEL") || "mistral-ocr-latest";
    try {
      const resp = await fetchWithTimeout(
        "https://api.mistral.ai/v1/ocr",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${mistralKey}`,
          },
          body: JSON.stringify({
            model: mistralOcrModel,
            document: {
              type: "document_url",
              document_url: dataUri,
            },
            include_image_base64: false,
          }),
        },
        timeoutMs
      );
      if (resp.ok) {
        const payload = await resp.json();
        const pages = Array.isArray(payload?.pages) ? payload.pages : [];
        const joined = pages
          .map((p: any, idx: number) => `--- PAGE ${Number(p?.index ?? idx) + 1} ---\n${String(p?.markdown || "").trim()}`)
          .filter((s: string) => s.length > 18)
          .join("\n\n")
          .trim();
        if (joined.length > 20) {
          return { extractedText: joined, provider: "mistral-direct-ocr", model: mistralOcrModel };
        }
      }
    } catch (err: any) {
      console.warn("[mistral-ocr:direct]", err?.message || err);
    }
  }

  // 2. OpenRouter `file-parser` avec moteur `mistral-ocr` (fonctionne directement avec OPENROUTER_API_KEY)
  const openRouterPool = resolveGeminiRepairKeyPool().filter((e) => e.provider === "openrouter");
  if (openRouterPool.length === 0) return null;

  const ocrEngine = readEnv("EXAM_OCR_ENGINE") || "mistral-ocr";
  const openrouterModel = resolveDraftGeminiModel("openrouter");
  for (const entry of openRouterPool) {
    try {
      const resp = await fetchWithTimeout(
        OPENROUTER_URL,
        {
          method: "POST",
          headers: openRouterHeaders(entry.key),
          body: JSON.stringify({
            model: openrouterModel,
            ...(modelSupportsTemperature(openrouterModel) ? { temperature: 0.05 } : {}),
            max_tokens: 8192,
            reasoning: buildOpenRouterReasoningConfig(openrouterModel, "NONE"),
            plugins: [
              {
                id: "file-parser",
                pdf: { engine: ocrEngine },
              },
            ],
            messages: [
              {
                role: "user",
                content: [
                  {
                    type: "file",
                    file: {
                      filename: params.fileName || "document.pdf",
                      file_data: dataUri,
                    },
                  },
                  { type: "text", text: params.promptText },
                ],
              },
            ],
          }),
        },
        timeoutMs
      );
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        console.warn(`[mistral-ocr:openrouter#slot-${entry.slotIndex}] HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
        continue;
      }
      const data = await resp.json();
      const text = String(data?.choices?.[0]?.message?.content || "").trim();
      if (text.length > 20) {
        return {
          extractedText: text,
          provider: `openrouter-${ocrEngine}`,
          model: `${ocrEngine}+${openrouterModel}`,
        };
      }
    } catch (err: any) {
      console.warn(`[mistral-ocr:openrouter#slot-${entry.slotIndex}]`, err?.message || err);
    }
  }

  return null;
}
