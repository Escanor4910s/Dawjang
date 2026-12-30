// supabase/functions/_shared/summary-core/gemini-client.ts
// Client multimodal + Context Caching Gemini natif, avec relais OpenRouter / Lovable
// strictement JSON si seule OPENROUTER_API_KEY ou LOVABLE_API_KEY est configurée.
// Politique absolue : FAIL LOUDLY (zéro fallback texte silencieux).

import { encode as encodeBase64 } from "https://deno.land/std@0.168.0/encoding/base64.ts";
import {
  extractNativeGeminiResponseText,
  geminiSchemaToStandardJsonSchema,
} from "./gemini-response-utils.ts";

export { extractNativeGeminiResponseText, geminiSchemaToStandardJsonSchema };

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const LOVABLE_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

export interface GeminiPart {
  text?: string;
  fileData?: { mimeType: string; fileUri: string };
  inlineData?: { mimeType: string; data: string };
}

export interface UploadedGeminiFile {
  name: string;
  uri: string;
  mimeType: string;
}

export interface GeminiContextHandle {
  provider: "gemini_native" | "openai_compat";
  cacheName?: string;
  uploadedFile?: UploadedGeminiFile;
  fallbackPrefixParts?: GeminiPart[];
  /** URL signée HTTPS temporaire (zéro-RAM Deno) ou data-URI base64 pour petits PDF */
  openAiPdfFileData?: string;
  openAiPdfFileName?: string;
  openAiCourseText?: string;
}

export function isNativeGeminiConfigured(): boolean {
  return Boolean(
    Deno.env.get("GEMINI_API_KEY")?.trim() ||
      Deno.env.get("GOOGLE_AI_API_KEY")?.trim()
  );
}

export class CompilerAiError extends Error {
  constructor(
    public readonly code:
      | "MISSING_API_KEY"
      | "UPSTREAM_RATE_LIMIT"
      | "UPSTREAM_AUTH"
      | "UPSTREAM_ERROR"
      | "INVALID_JSON_OUTPUT",
    message: string,
    public readonly httpStatus: number
  ) {
    super(message);
    this.name = "CompilerAiError";
  }
}

function resolveProviderConfig(): {
  provider: "gemini_native" | "openai_compat";
  apiKey: string;
  openAiUrl?: string;
  isOpenRouter?: boolean;
} {
  const geminiKey =
    Deno.env.get("GEMINI_API_KEY")?.trim() ||
    Deno.env.get("GOOGLE_AI_API_KEY")?.trim();
  if (geminiKey) {
    return { provider: "gemini_native", apiKey: geminiKey };
  }

  const openRouterKey = Deno.env.get("OPENROUTER_API_KEY")?.trim();
  if (openRouterKey) {
    return {
      provider: "openai_compat",
      apiKey: openRouterKey,
      openAiUrl: OPENROUTER_URL,
      isOpenRouter: true,
    };
  }

  const lovableKey = Deno.env.get("LOVABLE_API_KEY")?.trim();
  if (lovableKey) {
    return {
      provider: "openai_compat",
      apiKey: lovableKey,
      openAiUrl: LOVABLE_URL,
      isOpenRouter: false,
    };
  }

  throw new CompilerAiError(
    "MISSING_API_KEY",
    "Aucune clé IA configurée sur le serveur (GEMINI_API_KEY ou OPENROUTER_API_KEY).",
    500
  );
}

/**
 * Supprime récursivement les clés à valeur `null` retournées par les schémas stricts nullables
 * (ex. `table: null`, `formatWarning: null`) pour que Zod `.optional()` valide sans erreur.
 */
function stripNullValues<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripNullValues(item)) as unknown as T;
  }
  if (input && typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v === null) continue;
      out[k] = stripNullValues(v);
    }
    return out as T;
  }
  return input;
}

/**
 * Téléverse un PDF brut vers Gemini Files API pour lecture multimodale native (schémas & tableaux-images).
 */
export async function uploadPdfToGeminiFiles(
  pdfBytes: Uint8Array,
  displayName: string,
  apiKey: string
): Promise<UploadedGeminiFile> {
  const initRes = await fetch(`${GEMINI_API_BASE}/upload/v1beta/files?key=${apiKey}`, {
    method: "POST",
    headers: {
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(pdfBytes.byteLength),
      "X-Goog-Upload-Header-Content-Type": "application/pdf",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: displayName } }),
  });

  if (!initRes.ok) {
    throw new CompilerAiError(
      "UPSTREAM_ERROR",
      `Échec initialisation upload Gemini Files (${initRes.status})`,
      502
    );
  }

  const uploadUrl = initRes.headers.get("x-goog-upload-url");
  if (!uploadUrl) {
    throw new CompilerAiError("UPSTREAM_ERROR", "En-tête x-goog-upload-url absent.", 502);
  }

  const finalizeRes = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      "Content-Length": String(pdfBytes.byteLength),
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload, finalize",
    },
    body: pdfBytes,
  });

  if (!finalizeRes.ok) {
    throw new CompilerAiError(
      "UPSTREAM_ERROR",
      `Échec upload binaire PDF (${finalizeRes.status})`,
      502
    );
  }

  const payload = await finalizeRes.json();
  const file = payload.file as { name: string; uri: string; mimeType: string; state?: string };

  let currentState = file.state || "ACTIVE";
  for (let i = 0; i < 15 && currentState === "PROCESSING"; i++) {
    await new Promise((r) => setTimeout(r, 800));
    const poll = await fetch(`${GEMINI_API_BASE}/v1beta/${file.name}?key=${apiKey}`);
    if (poll.ok) {
      const pollData = await poll.json();
      currentState = pollData.state || "ACTIVE";
    }
  }

  return { name: file.name, uri: file.uri, mimeType: file.mimeType || "application/pdf" };
}

/**
 * Prépare le contexte de cours partagé entre toutes les passes :
 * - Gemini natif : Gemini Files API + Context Caching explicite.
 * - OpenRouter : URL signée HTTPS directe (zéro-RAM Deno) ou base64 direct sans ré-encodage,
 *   avec prompt caching éphémère Anthropic.
 */
export async function prepareCourseContext(params: {
  model: string;
  systemInstruction: string;
  pdfBytes?: Uint8Array;
  pdfSignedUrl?: string;
  rawPdfBase64?: string;
  courseText?: string;
  fileName: string;
}): Promise<GeminiContextHandle> {
  const cfg = resolveProviderConfig();

  if (cfg.provider === "openai_compat") {
    if (cfg.isOpenRouter) {
      if (params.pdfSignedUrl) {
        return {
          provider: "openai_compat",
          openAiPdfFileData: params.pdfSignedUrl,
          openAiPdfFileName: params.fileName || "cours.pdf",
          openAiCourseText: params.courseText,
        };
      }
      if (params.rawPdfBase64) {
        return {
          provider: "openai_compat",
          openAiPdfFileData: `data:application/pdf;base64,${params.rawPdfBase64}`,
          openAiPdfFileName: params.fileName || "cours.pdf",
          openAiCourseText: params.courseText,
        };
      }
      if (params.pdfBytes && params.pdfBytes.byteLength > 0) {
        const b64 = encodeBase64(params.pdfBytes);
        return {
          provider: "openai_compat",
          openAiPdfFileData: `data:application/pdf;base64,${b64}`,
          openAiPdfFileName: params.fileName || "cours.pdf",
          openAiCourseText: params.courseText,
        };
      }
    }
    if (params.courseText && params.courseText.trim().length > 0) {
      return {
        provider: "openai_compat",
        openAiCourseText: params.courseText,
      };
    }
    throw new CompilerAiError(
      "UPSTREAM_ERROR",
      "PDF binaire transmis sans texte extrait et passerelle PDF native non configurée (configurez GEMINI_API_KEY ou OPENROUTER_API_KEY).",
      400
    );
  }

  let uploadedFile: UploadedGeminiFile | undefined;
  const docParts: GeminiPart[] = [];

  if (params.pdfBytes && params.pdfBytes.byteLength > 0) {
    uploadedFile = await uploadPdfToGeminiFiles(params.pdfBytes, params.fileName, cfg.apiKey);
    docParts.push({
      fileData: { mimeType: uploadedFile.mimeType, fileUri: uploadedFile.uri },
    });
  } else if (params.courseText) {
    docParts.push({ text: `SUPPORT DE COURS INTÉGRAL :\n${params.courseText}` });
  } else {
    throw new CompilerAiError("UPSTREAM_ERROR", "Aucun support de cours fourni (PDF ou texte).", 400);
  }

  const bareModel = params.model.replace(/^google\//, "");
  try {
    const cacheRes = await fetch(`${GEMINI_API_BASE}/v1beta/cachedContents?key=${cfg.apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: `models/${bareModel}`,
        systemInstruction: { parts: [{ text: params.systemInstruction }] },
        contents: [{ role: "user", parts: docParts }],
        ttl: "900s",
      }),
    });

    if (cacheRes.ok) {
      const cached = await cacheRes.json();
      if (cached?.name) {
        return { provider: "gemini_native", cacheName: cached.name as string, uploadedFile };
      }
    }
  } catch {
    // Document sous le seuil de tokens du cache explicite → caching implicite via préfixe identique
  }

  return { provider: "gemini_native", uploadedFile, fallbackPrefixParts: docParts };
}

export async function cleanupCourseContext(handle: GeminiContextHandle): Promise<void> {
  if (handle.provider !== "gemini_native") return;
  const apiKey =
    Deno.env.get("GEMINI_API_KEY")?.trim() ||
    Deno.env.get("GOOGLE_AI_API_KEY")?.trim();
  if (!apiKey) return;

  const jobs: Promise<unknown>[] = [];
  if (handle.cacheName) {
    jobs.push(
      fetch(`${GEMINI_API_BASE}/v1beta/${handle.cacheName}?key=${apiKey}`, {
        method: "DELETE",
      }).catch(() => undefined)
    );
  }
  if (handle.uploadedFile?.name) {
    jobs.push(
      fetch(`${GEMINI_API_BASE}/v1beta/${handle.uploadedFile.name}?key=${apiKey}`, {
        method: "DELETE",
      }).catch(() => undefined)
    );
  }
  await Promise.all(jobs);
}

function parseStrictJsonPayload<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  const slice = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  try {
    return stripNullValues(JSON.parse(slice) as T);
  } catch {
    throw new CompilerAiError(
      "INVALID_JSON_OUTPUT",
      `JSON invalide retourné par le modèle : ${rawText.slice(0, 200)}`,
      502
    );
  }
}

/**
 * Appel JSON strict imposé par `responseSchema` (Gemini natif) ou `json_schema`/`json_object` (OpenRouter).
 * Jamais de fallback texte silencieux : en cas d'échec, lève CompilerAiError.
 */
export async function generateStructuredJson<T>(params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  context?: GeminiContextHandle;
  extraParts?: GeminiPart[];
  temperature?: number;
  maxOutputTokens?: number;
  thinkingBudget?: number;
  stageLabel?: string;
}): Promise<T> {
  const cfg = resolveProviderConfig();

  if (cfg.provider === "openai_compat" && cfg.openAiUrl) {
    const primaryModelId = params.model.includes("/") ? params.model : `google/${params.model}`;
    const candidateModels =
      cfg.isOpenRouter && /^anthropic\/claude-haiku-5/i.test(primaryModelId)
        ? [primaryModelId, "google/gemini-3.1-flash-lite"]
        : [primaryModelId];

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.apiKey}`,
    };
    if (cfg.isOpenRouter) {
      headers["HTTP-Referer"] = Deno.env.get("APP_PUBLIC_URL") || "https://dawjang.com";
      headers["X-Title"] = "DawJang";
    }

    const stdSchema = geminiSchemaToStandardJsonSchema(params.responseSchema);
    const hasPdf = Boolean(params.context?.openAiPdfFileData && cfg.isOpenRouter);

    let lastStatus = 502;
    let lastBody = "";
    let lastTruncatedError: CompilerAiError | null = null;

    for (let modelIdx = 0; modelIdx < candidateModels.length; modelIdx++) {
      const modelId = candidateModels[modelIdx];
      const hasNextModel = modelIdx + 1 < candidateModels.length;
      const isAnthropicModel = /^anthropic\//i.test(modelId);
      // Claude 5.x (ex. anthropic/claude-haiku-5.5) rejette `temperature` et refuse la désactivation totale du raisonnement sur OpenRouter
      const supportsTemperature = !/claude-(?:haiku|sonnet|opus|fable|mythos)-5/i.test(modelId);
      const openRouterReasoningHint = !cfg.isOpenRouter
        ? undefined
        : /gemini-2\.5/i.test(modelId)
        ? {
            max_tokens:
              typeof params.thinkingBudget === "number"
                ? Math.max(0, params.thinkingBudget)
                : 0,
            exclude: true,
          }
        : /claude-(?:haiku|sonnet)-5|gemini-3|deepseek-v4/i.test(modelId)
        ? {
            effort:
              typeof params.thinkingBudget === "number"
                ? params.thinkingBudget >= 2560
                  ? "medium"
                  : params.thinkingBudget > 0
                  ? "low"
                  : "minimal"
                : "minimal",
            exclude: true,
          }
        : undefined;

      const systemMessageContent = isAnthropicModel
        ? [
            {
              type: "text",
              text: params.systemInstruction,
              cache_control: { type: "ephemeral" },
            },
          ]
        : params.systemInstruction;

      // Construction paresseuse des variantes (zéro duplication en RAM) :
      // 1) PDF natif + json_schema strict ; 2) json_object (non-Anthropic) ;
      // 3) PDF natif + schéma dans prompt ; 4) moteur pdf-text si native rejeté (ex. PDF >100 pages)
      const buildUserContent = (embedSchema: boolean, useTextFallback: boolean): unknown[] => {
        const parts: unknown[] = [];
        if (hasPdf && !useTextFallback && params.context?.openAiPdfFileData) {
          parts.push({
            type: "file",
            file: {
              filename: params.context.openAiPdfFileName || "cours.pdf",
              file_data: params.context.openAiPdfFileData,
            },
          });
          if (isAnthropicModel) {
            parts.push({
              type: "text",
              text: "Support de cours PDF ci-dessus.",
              cache_control: { type: "ephemeral" },
            });
          }
        } else if (params.context?.openAiCourseText) {
          parts.push({
            type: "text",
            text: `SUPPORT DE COURS INTÉGRAL :\n${params.context.openAiCourseText}`,
            ...(isAnthropicModel ? { cache_control: { type: "ephemeral" } } : {}),
          });
        }

        parts.push({
          type: "text",
          text: embedSchema
            ? `${params.userPrompt}\n\nSCHÉMA JSON EXACT OBLIGATOIRE :\n${JSON.stringify(
                stdSchema
              )}\n\nRéponds UNIQUEMENT par l'objet JSON brut valide (commence par { et termine par }, zéro texte avant ou après).`
            : `${params.userPrompt}\n\nRéponds UNIQUEMENT par un objet JSON strictement conforme au schéma demandé (aucun texte ni balise markdown hors JSON).`,
        });
        return parts;
      };

      const strategies: Array<{
        mode: "json_schema" | "json_object" | "plain_json";
        pdfEngine?: "native" | "pdf-text";
        useTextFallback?: boolean;
      }> = [
        { mode: "json_schema", pdfEngine: hasPdf ? "native" : undefined },
        ...(isAnthropicModel
          ? []
          : [{ mode: "json_object" as const, pdfEngine: hasPdf ? ("native" as const) : undefined }]),
        { mode: "plain_json", pdfEngine: hasPdf ? "native" : undefined },
        ...(hasPdf
          ? [
              { mode: "json_schema" as const, pdfEngine: "pdf-text" as const },
              ...(params.context?.openAiCourseText
                ? [{ mode: "json_schema" as const, useTextFallback: true }]
                : []),
            ]
          : []),
      ];

      let dropReasoningForModel = false;
      for (let stratIdx = 0; stratIdx < strategies.length; stratIdx++) {
        const strat = strategies[stratIdx];
        const payloadBody: Record<string, unknown> = {
          model: modelId,
          ...(supportsTemperature ? { temperature: params.temperature ?? 0.1 } : {}),
          ...(openRouterReasoningHint && !dropReasoningForModel
            ? { reasoning: openRouterReasoningHint }
            : {}),
          max_tokens: params.maxOutputTokens ?? 8192,
          messages: [
            { role: "system", content: systemMessageContent },
            {
              role: "user",
              content: buildUserContent(
                strat.mode === "plain_json",
                Boolean(strat.useTextFallback)
              ),
            },
          ],
        };

        if (strat.pdfEngine) {
          payloadBody.plugins = [{ id: "file-parser", pdf: { engine: strat.pdfEngine } }];
        }
        if (strat.mode === "json_schema") {
          payloadBody.response_format = {
            type: "json_schema",
            json_schema: { name: "rem_compiler", strict: true, schema: stdSchema },
          };
        } else if (strat.mode === "json_object") {
          payloadBody.response_format = { type: "json_object" };
        }

        const res = await fetch(cfg.openAiUrl, {
          method: "POST",
          headers,
          body: JSON.stringify(payloadBody),
        });
        if (res.status === 429) {
          throw new CompilerAiError("UPSTREAM_RATE_LIMIT", "Quota IA temporairement saturé.", 429);
        }
        if (res.status === 401 || res.status === 403) {
          throw new CompilerAiError("UPSTREAM_AUTH", "Clé API IA invalide ou non autorisée.", 502);
        }
        if (res.status === 402) {
          throw new CompilerAiError(
            "UPSTREAM_RATE_LIMIT",
            "Crédits OpenRouter insuffisants pour exécuter la compilation.",
            402
          );
        }
        if (!res.ok) {
          lastStatus = res.status;
          lastBody = await res.text().catch(() => "");
          if (res.status === 400 && /reasoning/i.test(lastBody)) {
            dropReasoningForModel = true;
          }
          if (res.status === 400 || res.status === 413 || res.status === 422) continue;
          if (hasNextModel && (res.status === 404 || res.status >= 500)) break;
          throw new CompilerAiError(
            "UPSTREAM_ERROR",
            `Erreur passerelle IA HTTP ${res.status}: ${lastBody.slice(0, 300)}`,
            502
          );
        }
        const data = await res.json();
        const finishReason = data?.choices?.[0]?.finish_reason;
        const rawContent = data?.choices?.[0]?.message?.content;
        const text =
          typeof rawContent === "string"
            ? rawContent
            : Array.isArray(rawContent)
            ? rawContent.map((p: { text?: string }) => p?.text ?? "").join("")
            : "";

        if (finishReason === "length") {
          const stage = params.stageLabel ? ` [${params.stageLabel}]` : "";
          lastTruncatedError = new CompilerAiError(
            "INVALID_JSON_OUTPUT",
            `Réponse IA tronquée${stage} (limite de ${params.maxOutputTokens ?? 8192} tokens atteinte).`,
            502
          );
          // Si le modèle principal tronque (thinking adaptatif ou sortie partielle), basculer sur le modèle de secours
          if (hasNextModel) {
            console.warn(
              `[summary-compiler] ${modelId} finish=length — bascule sur ${candidateModels[modelIdx + 1]}`
            );
            break;
          }
          throw lastTruncatedError;
        }
        if (!text.trim()) {
          if (hasNextModel) {
            console.warn(
              `[summary-compiler] ${modelId} réponse vide — bascule sur ${candidateModels[modelIdx + 1]}`
            );
            break;
          }
          throw new CompilerAiError("INVALID_JSON_OUTPUT", "Réponse IA vide.", 502);
        }
        return parseStrictJsonPayload<T>(text);
      }
    }

    if (lastTruncatedError) throw lastTruncatedError;
    throw new CompilerAiError(
      "UPSTREAM_ERROR",
      `Erreur passerelle IA HTTP ${lastStatus}: ${lastBody.slice(0, 300)}`,
      502
    );
  }

  // Chemin natif Gemini API (Multimodal Files API + Context Caching + responseSchema + thinkingConfig)
  const bareModel = params.model.replace(/^google\//, "");
  const supportsThinkingConfig = /gemini-2\.5|gemini-3/i.test(bareModel);
  const userParts: GeminiPart[] = [
    ...(params.context?.cacheName ? [] : params.context?.fallbackPrefixParts || []),
    ...(params.extraParts || []),
    { text: params.userPrompt },
  ];

  const generationConfig: Record<string, unknown> = {
    temperature: params.temperature ?? 0.1,
    maxOutputTokens: params.maxOutputTokens ?? 8192,
    responseMimeType: "application/json",
    responseSchema: params.responseSchema,
  };
  if (supportsThinkingConfig && typeof params.thinkingBudget === "number") {
    generationConfig.thinkingConfig = {
      thinkingBudget: Math.max(0, Math.trunc(params.thinkingBudget)),
    };
  }

  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts: userParts }],
    generationConfig,
  };

  if (params.context?.cacheName) {
    body.cachedContent = params.context.cacheName;
  } else {
    body.systemInstruction = { parts: [{ text: params.systemInstruction }] };
  }

  const res = await fetch(
    `${GEMINI_API_BASE}/v1beta/models/${bareModel}:generateContent?key=${cfg.apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  if (res.status === 429) {
    throw new CompilerAiError("UPSTREAM_RATE_LIMIT", "Quota Gemini temporairement saturé.", 429);
  }
  if (res.status === 401 || res.status === 403) {
    throw new CompilerAiError("UPSTREAM_AUTH", "Clé API Gemini invalide ou non autorisée.", 502);
  }
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new CompilerAiError(
      "UPSTREAM_ERROR",
      `Erreur Gemini HTTP ${res.status}: ${errBody.slice(0, 300)}`,
      502
    );
  }

  const json = await res.json();
  const { text: rawText, truncated } = extractNativeGeminiResponseText(json);
  if (truncated) {
    const stage = params.stageLabel ? ` [${params.stageLabel}]` : "";
    throw new CompilerAiError(
      "INVALID_JSON_OUTPUT",
      `Réponse Gemini tronquée${stage} (limite de ${params.maxOutputTokens ?? 8192} tokens atteinte).`,
      502
    );
  }
  if (!rawText.trim()) {
    throw new CompilerAiError("INVALID_JSON_OUTPUT", "Réponse Gemini vide.", 502);
  }

  return parseStrictJsonPayload<T>(rawText);
}
