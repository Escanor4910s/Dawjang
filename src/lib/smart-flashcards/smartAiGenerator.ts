// src/lib/smart-flashcards/smartAiGenerator.ts
// Client strict pour l'Edge Function generate-smart-flashcards (zéro bypass quota, zéro fallback démo)

import { getEdgeAccessToken } from "@/lib/edgeAuth";
import { generateUuid } from "./smartStorage";
import type {
  SmartCard,
  SmartQuestionModality,
  SmartQuotaInfo,
} from "./types";

const SUPABASE_URL =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.location?.origin?.startsWith("http")
    ? "/supabase-proxy"
    : import.meta.env.VITE_SUPABASE_URL || "https://vhzdbhdyytvaipkbcsvs.supabase.co";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

export type SmartGenerationErrorCode =
  | "UNAUTHORIZED"
  | "QUOTA_EXCEEDED"
  | "RATE_LIMITED"
  | "VALIDATION_ERROR"
  | "AI_TIMEOUT"
  | "INSUFFICIENT_VALID_CARDS"
  | "PROVIDER_UNAVAILABLE"
  | "NETWORK_ERROR";

export class SmartGenerationError extends Error {
  code: SmartGenerationErrorCode;
  upgradeRequired?: boolean;
  quota?: Partial<SmartQuotaInfo>;

  constructor(
    message: string,
    code: SmartGenerationErrorCode,
    extra?: { upgradeRequired?: boolean; quota?: Partial<SmartQuotaInfo> }
  ) {
    super(message);
    this.name = "SmartGenerationError";
    this.code = code;
    this.upgradeRequired = extra?.upgradeRequired;
    this.quota = extra?.quota;
  }
}

export interface SmartGenerationProgressEvent {
  readyCount: number;
  targetCount: number;
  pct: number;
  stepLabel: string;
}

export interface GenerateSmartDeckParams {
  title: string;
  content: string;
  courseId?: string;
  sectionTitle?: string;
  targetUnitIds?: string[];
  noveltyDirective?: string;
  enabledModalities?: SmartQuestionModality[];
  count?: number;
  objectives?: string[];
  previousQuestions?: string[];
  targetDifficulty?: 1 | 2 | 3;
  signal?: AbortSignal;
  onProgress?: (event: SmartGenerationProgressEvent) => void;
}

export interface GenerateSmartDeckResult {
  detectedSubject: string;
  cards: SmartCard[];
  requestedCount?: number;
  deliveredCount?: number;
  cappedByPlan?: boolean;
  quota?: SmartQuotaInfo;
}

function hydrateValidatedServerCards(rawCards: unknown[], detectedSubject: string): SmartCard[] {
  const now = Date.now();
  const hydrated: SmartCard[] = [];

  for (let idx = 0; idx < rawCards.length; idx++) {
    const raw = rawCards[idx] as Record<string, unknown>;
    if (!raw || typeof raw !== "object") continue;

    const prompt = String(raw.prompt || "").trim();
    const answer = String(raw.answer || "").trim();
    if (prompt.length < 10 || answer.length < 10) continue;

    const rawMcq = raw.mcq as SmartCard["mcq"] | undefined;
    const mcq: SmartCard["mcq"] =
      rawMcq &&
      Array.isArray(rawMcq.options) &&
      rawMcq.options.length === 4 &&
      Array.isArray(rawMcq.targetIds) &&
      rawMcq.targetIds.length >= 1 &&
      rawMcq.targetIds.length <= 3
        ? rawMcq
        : null;
    const rawTf = raw.trueFalse as SmartCard["trueFalse"] | undefined;
    const trueFalse: SmartCard["trueFalse"] =
      rawTf && typeof rawTf.statement === "string" && rawTf.statement.trim().length >= 8
        ? rawTf
        : null;
    const rawCloze = raw.cloze as SmartCard["cloze"] | undefined;
    const cloze: SmartCard["cloze"] =
      rawCloze && typeof rawCloze.missingTerm === "string" && rawCloze.missingTerm.trim().length > 0
        ? {
            ...rawCloze,
            acceptedAliases: Array.isArray(rawCloze.acceptedAliases)
              ? rawCloze.acceptedAliases
              : [],
            secondMissingTerm: rawCloze.secondMissingTerm ?? null,
            secondAcceptedAliases: Array.isArray(rawCloze.secondAcceptedAliases)
              ? rawCloze.secondAcceptedAliases
              : [],
            sentenceAfter: rawCloze.sentenceAfter || "",
            distractors: Array.isArray(rawCloze.distractors)
              ? rawCloze.distractors.map(String)
              : [],
          }
        : null;
    const deepDive = raw.deepDive as SmartCard["deepDive"] | undefined;
    if (!deepDive) continue;

    const categorize = (raw.categorize ?? null) as SmartCard["categorize"];
    const matching = (raw.matching ?? null) as SmartCard["matching"];
    const supported = new Set<SmartQuestionModality>([
      ...(mcq ? (["multiple_choice"] as const) : []),
      ...(cloze
        ? cloze.distractors.length >= 2
          ? (["word_bank", "fill_blank"] as const)
          : (["fill_blank"] as const)
        : []),
      ...(trueFalse ? (["true_false"] as const) : []),
      "open_question",
      "read_understand",
      ...(categorize ? (["categorize"] as const) : []),
      ...(matching ? (["matching"] as const) : []),
    ]);
    const available: SmartQuestionModality[] = Array.isArray(raw.availableModalities)
      ? (raw.availableModalities as SmartQuestionModality[]).filter((m) => supported.has(m))
      : Array.from(supported);
    if (available.length === 0) available.push("open_question", "read_understand");

    const diff = raw.difficulty === 1 || raw.difficulty === 3 ? raw.difficulty : 2;
    const rawVariants = (raw.variants || {}) as Partial<SmartCard["variants"]>;
    const rawSourceUnitIds = Array.isArray(raw.sourceUnitIds)
      ? raw.sourceUnitIds.map((u) => String(u).trim()).filter(Boolean)
      : typeof raw.sourceUnitId === "string" && raw.sourceUnitId.trim()
      ? [raw.sourceUnitId.trim()]
      : [];

    hydrated.push({
      id: generateUuid(),
      ...(rawSourceUnitIds.length > 0 ? { sourceUnitIds: rawSourceUnitIds } : {}),
      position: hydrated.length,
      subjectTag: String(raw.subjectTag || detectedSubject || "UNIVERSITAIRE")
        .toUpperCase()
        .replace(/\s+/g, "_"),
      courseSection: String(raw.courseSection || `Section ${hydrated.length + 1}`),
      objectiveTitle: String(raw.objectiveTitle || ""),
      customTags: [],
      difficulty: diff,
      prompt,
      answer,
      shortWhyWrong:
        typeof raw.shortWhyWrong === "string" && raw.shortWhyWrong.trim().length > 0
          ? raw.shortWhyWrong.trim().slice(0, 140)
          : deepDive.shortWhyWrong?.trim() || undefined,
      hint: String(raw.hint || ""),
      keywords: Array.isArray(raw.keywords)
        ? raw.keywords.map(String)
        : cloze
        ? [cloze.missingTerm]
        : [],
      variants: {
        level1Prompt: String(rawVariants.level1Prompt || prompt),
        level2Prompt: String(rawVariants.level2Prompt || prompt),
        level3Prompt: String(rawVariants.level3Prompt || prompt),
      },
      mcq,
      trueFalse,
      cloze,
      categorize,
      matching,
      openCriteria: Array.isArray(raw.openCriteria)
        ? (raw.openCriteria as SmartCard["openCriteria"])
        : [],
      deepDive,
      sourceRef:
        raw.sourceRef &&
        typeof raw.sourceRef === "object" &&
        Number.isFinite(Number((raw.sourceRef as { page?: unknown }).page)) &&
        Number((raw.sourceRef as { page?: unknown }).page) >= 1
          ? {
              page: Math.floor(Number((raw.sourceRef as { page?: unknown }).page)),
              quote: String((raw.sourceRef as { quote?: unknown }).quote || "").trim(),
            }
          : null,
      availableModalities: available,
      createdAt: now,
      updatedAt: now,
    });
  }

  return hydrated;
}

export async function generateSmartDeckFromCourse(
  params: GenerateSmartDeckParams
): Promise<GenerateSmartDeckResult> {
  const cleanText = params.content.trim();
  if (cleanText.length < 30) {
    throw new SmartGenerationError(
      "Le contenu du cours est trop court (minimum 30 caractères requis).",
      "VALIDATION_ERROR"
    );
  }

  const accessToken = await getEdgeAccessToken();
  if (!accessToken) {
    throw new SmartGenerationError(
      "Connectez-vous pour générer un paquet Smart Flashcards.",
      "UNAUTHORIZED"
    );
  }

  const requestId = `smart-${generateUuid()}`;
  let response: Response;

  try {
    response = await fetch(`${SUPABASE_URL}/functions/v1/generate-smart-flashcards`, {
      method: "POST",
      credentials: "omit",
      signal: params.signal,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requestId,
        courseId: params.courseId || undefined,
        title: (params.title || "Cours Universitaire").trim().slice(0, 280),
        content: cleanText.slice(0, 380_000),
        sectionTitle: params.sectionTitle?.trim().slice(0, 180) || undefined,
        targetUnitIds:
          Array.isArray(params.targetUnitIds) && params.targetUnitIds.length > 0
            ? params.targetUnitIds.slice(0, 20)
            : undefined,
        noveltyDirective: params.noveltyDirective?.trim().slice(0, 2200) || undefined,
        enabledModalities:
          Array.isArray(params.enabledModalities) && params.enabledModalities.length > 0
            ? params.enabledModalities
            : undefined,
        count: params.count ?? 8,
        objectives: (params.objectives || []).slice(0, 25),
        previousQuestions: (params.previousQuestions || []).slice(0, 80),
        targetDifficulty: params.targetDifficulty ?? 2,
        stream: Boolean(params.onProgress),
      }),
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new SmartGenerationError("Génération annulée ou expirée.", "AI_TIMEOUT");
    }
    throw new SmartGenerationError(
      "Impossible de joindre le serveur de génération. Vérifiez votre connexion.",
      "NETWORK_ERROR"
    );
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const code = String(payload?.code || "");
    const message = String(
      payload?.message || payload?.error || "Erreur lors de la génération."
    );

    if (response.status === 401) {
      throw new SmartGenerationError(message, "UNAUTHORIZED");
    }
    if (response.status === 429) {
      throw new SmartGenerationError(
        message,
        code === "RATE_LIMITED" ? "RATE_LIMITED" : "QUOTA_EXCEEDED",
        {
          upgradeRequired: Boolean(payload?.upgradeRequired),
          quota: {
            remainingDay: payload?.remainingDay,
            remainingMonth: payload?.remainingMonth,
            dailyLimit: payload?.dailyLimit,
            monthlyLimit: payload?.monthlyLimit,
          },
        }
      );
    }
    if (response.status === 400 || response.status === 413) {
      throw new SmartGenerationError(message, "VALIDATION_ERROR");
    }
    if (response.status === 504) {
      throw new SmartGenerationError(message, "AI_TIMEOUT");
    }
    if (response.status === 503) {
      throw new SmartGenerationError(message, "PROVIDER_UNAVAILABLE");
    }
    throw new SmartGenerationError(
      message,
      code === "INSUFFICIENT_VALID_CARDS" ? "INSUFFICIENT_VALID_CARDS" : "NETWORK_ERROR"
    );
  }

  const contentType = response.headers.get("content-type") || "";
  let payload: Record<string, unknown> = {};

  if (contentType.includes("application/x-ndjson") && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalPayload: Record<string, unknown> | null = null;

    const processLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line) return;
      let evt: Record<string, unknown>;
      try {
        evt = JSON.parse(line);
      } catch {
        return;
      }
      if (evt.type === "progress") {
        params.onProgress?.({
          readyCount: Number(evt.readyCount ?? 0),
          targetCount: Number(evt.targetCount ?? params.count ?? 8),
          pct: Number(evt.pct ?? 25),
          stepLabel: String(evt.stepLabel || "Génération en cours…"),
        });
      } else if (evt.type === "complete") {
        finalPayload = evt;
      } else if (evt.type === "error") {
        const code = String(evt.code || "NETWORK_ERROR") as SmartGenerationErrorCode;
        throw new SmartGenerationError(
          String(evt.error || "Erreur lors de la génération."),
          code
        );
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newlineIdx: number;
        while ((newlineIdx = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, newlineIdx);
          buffer = buffer.slice(newlineIdx + 1);
          processLine(line);
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        processLine(buffer);
      }
    } finally {
      reader.releaseLock();
    }

    if (!finalPayload) {
      throw new SmartGenerationError(
        "Connexion interrompue avant la fin de la génération.",
        "NETWORK_ERROR"
      );
    }
    payload = finalPayload;
  } else {
    payload = await response.json().catch(() => ({}));
  }

  const rawCards = Array.isArray(payload?.cards) ? payload.cards : [];
  const detectedSubject = String(payload?.detectedSubject || params.title || "UNIVERSITAIRE");
  const cards = hydrateValidatedServerCards(rawCards, detectedSubject);

  const minExpected = Math.min(2, Math.max(1, params.count ?? 8));
  if (cards.length < minExpected) {
    throw new SmartGenerationError(
      "Le modèle IA n'a pas renvoyé suffisamment de cartes valides pour ce document.",
      "INSUFFICIENT_VALID_CARDS"
    );
  }

  return {
    detectedSubject,
    cards,
    requestedCount:
      typeof payload?.requestedCount === "number" ? payload.requestedCount : params.count ?? 8,
    deliveredCount: cards.length,
    cappedByPlan: Boolean(payload?.cappedByPlan),
    quota: payload?.quota as SmartQuotaInfo | undefined,
  };
}
