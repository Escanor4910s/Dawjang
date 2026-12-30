// src/lib/flashcards/aiGenerator.ts
// Client unique vers l'Edge Function `generate-flashcards-openai` (moteur flashcards-v3-rem-universal).
// Authentification JWT stricte, zéro relais chat détourné, zéro fallback regex silencieux.

import { supabase } from "@/integrations/supabase/client";
import { getEdgeAccessToken } from "@/lib/edgeAuth";
import { createNewSrsState } from "./fsrs";
import { formatLessonTitle } from "./remParser";
import type {
  AdaptiveOutlinePart,
  CompiledRemInput,
  CourseSectionMeta,
  FlashcardSourceCourse,
  GenerationTargetPayload,
  InteractiveCardPayload,
  RemCardKind,
  RemFlashcardV3,
} from "./types";

export type AiFlashcardMode = "rem_summary" | "objectives" | "relevance" | "annales";

export interface AiGenerationParams {
  course: FlashcardSourceCourse;
  mode: AiFlashcardMode;
  nodeName: string;
  count: number;
  existingForCourse: RemFlashcardV3[];
  targetSectionIds?: string[];
  targetFocusLabels?: string[];
  adaptiveParts?: AdaptiveOutlinePart[];
  generationTargets?: GenerationTargetPayload[];
  interactiveMix?: boolean;
  enabledModalities?: string[];
  compiledRems?: CompiledRemInput;
  studyLevel?: string;
  /** Si true, l'Edge Function persiste directement en base ; par défaut false (validation via Review Gate UI) */
  persistImmediately?: boolean;
  signal?: AbortSignal;
}

export interface AiGenerationResult {
  cards: RemFlashcardV3[];
  sections: CourseSectionMeta[];
  qualityGate?: {
    submitted: number;
    accepted: number;
    rejected: number;
    rejectionStats: Record<string, number>;
  };
  quota?: {
    remainingDay: number;
    remainingMonth: number;
  };
  engine: string;
}

export class FlashcardGenerationError extends Error {
  status: number;
  upgradeRequired?: boolean;
  quotaExceeded?: boolean;

  constructor(
    message: string,
    status: number,
    opts?: { upgradeRequired?: boolean; quotaExceeded?: boolean }
  ) {
    super(message);
    this.name = "FlashcardGenerationError";
    this.status = status;
    this.upgradeRequired = opts?.upgradeRequired;
    this.quotaExceeded = opts?.quotaExceeded;
  }
}

const SUPABASE_URL =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.location?.origin?.startsWith("http")
    ? "/supabase-proxy"
    : import.meta.env.VITE_SUPABASE_URL;

const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

interface EdgeValidatedCard {
  id: string;
  kind: RemCardKind;
  originMode: AiFlashcardMode;
  direction: "forward" | "backward" | "bidirectional";
  importance: 1 | 2 | 3 | 4 | 5;
  anchor: {
    remPath: string[];
    sectionId: string;
    sectionTitle: string;
    trackKey?: string;
    sourceSummaryId?: string;
    sourceRemId?: string;
    sourceQuote: string;
    sourcePage?: number;
    sourceRef?: { page: number; quote: string; label?: string };
    groundingScore: number;
  };
  content: {
    front: string;
    backSummary: string;
    backItems: Array<{ id: string; text: string; subItems?: string[] }>;
    clozeTemplate?: string;
    examTrap?: string;
    interactive?: InteractiveCardPayload;
  };
  contentHash: string;
  generator: "rem_compiler" | "ai_v3";
  schemaVersion: 3;
}

function resolveHydratedInteractive(
  raw: EdgeValidatedCard
): InteractiveCardPayload | undefined {
  const existing =
    raw.content?.interactive && typeof raw.content.interactive === "object"
      ? { ...(raw.content.interactive as Record<string, unknown>) }
      : {};
  const rawRecord = raw as unknown as Record<string, unknown>;
  const contentRecord = (raw.content || {}) as unknown as Record<string, unknown>;
  const keys = [
    "clozeType",
    "versusMatch",
    "tokenBuilder",
    "triageBinary",
    "causalChain",
    "microCase",
    "matchPairs",
    "spotTheError",
    "clueLadder",
  ];
  for (const k of keys) {
    if (!existing[k] && contentRecord[k] && typeof contentRecord[k] === "object") {
      existing[k] = contentRecord[k];
    } else if (!existing[k] && rawRecord[k] && typeof rawRecord[k] === "object") {
      existing[k] = rawRecord[k];
    }
  }
  return Object.keys(existing).length > 0 ? (existing as InteractiveCardPayload) : undefined;
}

function hydrateEdgeCard(
  raw: EdgeValidatedCard,
  course: FlashcardSourceCourse,
  nodeName: string,
  now: number
): RemFlashcardV3 {
  const hydratedInteractive = resolveHydratedInteractive(raw);
  return {
    id: raw.id || crypto.randomUUID(),
    courseId: course.id,
    lessonTitle: formatLessonTitle(course.title),
    subject: course.subject || "Général",
    nodeName: nodeName || "Points essentiels",
    kind: raw.kind,
    originMode: raw.originMode,
    direction: raw.direction,
    importance: raw.importance,
    anchor: {
      ...raw.anchor,
      trackKey: raw.anchor.trackKey || raw.anchor.sectionId,
    },
    content: {
      ...raw.content,
      ...(hydratedInteractive ? { interactive: hydratedInteractive } : {}),
    },
    fsrs: createNewSrsState(now),
    contentHash: raw.contentHash,
    generator: raw.generator,
    schemaVersion: 3,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    intervalDays: 0,
    repetitionCount: 0,
    status: "new",
  };
}

export async function generateAiFlashcards(
  params: AiGenerationParams
): Promise<AiGenerationResult> {
  const {
    course,
    mode,
    nodeName,
    count,
    existingForCourse,
    targetSectionIds,
    targetFocusLabels,
    adaptiveParts,
    generationTargets,
    interactiveMix = true,
    enabledModalities,
    compiledRems,
    studyLevel,
    persistImmediately = false,
    signal,
  } = params;

  if (mode !== "rem_summary" && (!course.content || course.content.trim().length < 120)) {
    throw new FlashcardGenerationError(
      "Ce cours est trop court (120 caractères minimum) pour générer des flashcards fiables.",
      400
    );
  }

  let token = await getEdgeAccessToken();
  if (!token) {
    throw new FlashcardGenerationError(
      "Votre session a expiré. Reconnectez-vous pour générer des flashcards IA.",
      401
    );
  }

  const requestId = crypto.randomUUID();
  const payload = {
    requestId,
    courseId: course.id,
    courseTitle: course.title,
    subject: course.subject || "",
    content: mode === "rem_summary" ? undefined : course.content.slice(0, 150_000),
    compiledRems: mode === "rem_summary" ? compiledRems : undefined,
    mode,
    count,
    nodeName,
    studyLevel,
    targetSectionIds,
    targetFocusLabels,
    adaptiveParts,
    generationTargets,
    interactiveMix,
    ...(Array.isArray(enabledModalities) && enabledModalities.length > 0
      ? { enabledModalities }
      : {}),
    persist: persistImmediately,
    excludeQuestions: existingForCourse.slice(0, 120).map((c) => c.content.front.slice(0, 180)),
    excludeHashes: existingForCourse.slice(0, 200).map((c) => c.contentHash),
  };

  const executeFetch = async (jwt: string) =>
    fetch(`${SUPABASE_URL}/functions/v1/generate-flashcards-openai`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${jwt}`,
        apikey: SUPABASE_ANON_KEY,
        "x-request-id": requestId,
      },
      body: JSON.stringify(payload),
      signal,
    });

  let resp = await executeFetch(token);

  if (resp.status === 401) {
    const refreshed = await supabase.auth.refreshSession().catch(() => null);
    const freshToken = refreshed?.data?.session?.access_token;
    if (freshToken && freshToken !== token) {
      token = freshToken;
      resp = await executeFetch(token);
    }
  }

  const body = await resp.json().catch(() => ({}));

  if (!resp.ok) {
    const msg =
      typeof body?.message === "string"
        ? body.message
        : typeof body?.error === "string"
        ? body.error
        : `Erreur serveur (${resp.status}).`;

    throw new FlashcardGenerationError(msg, resp.status, {
      upgradeRequired: resp.status === 403 && Boolean(body?.upgradeRequired),
      quotaExceeded: resp.status === 429,
    });
  }

  const rawCards: EdgeValidatedCard[] = Array.isArray(body?.cards) ? body.cards : [];
  if (rawCards.length === 0) {
    throw new FlashcardGenerationError(
      "Aucune nouvelle carte fiable n'a été retournée (notions déjà couvertes).",
      422
    );
  }

  const now = Date.now();
  return {
    cards: rawCards.map((c) => hydrateEdgeCard(c, course, nodeName, now)),
    sections: Array.isArray(body?.sections) ? body.sections : [],
    qualityGate: body?.qualityGate,
    quota: body?.quota,
    engine: String(body?.engine || "flashcards-v5-blueprint"),
  };
}
