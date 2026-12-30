// supabase/functions/qcm-tracks-v3/index.ts
// ============================================================================
// EDGE FUNCTION DÉDIÉE QCM v3 : TRACKS PAR PARTIE, MULTI-COUVERTURES (C1..CN),
// EXTRACTION EXHAUSTIVE & HISTORIQUE DE SESSIONS (COLD-START LÉGER)
// ============================================================================

import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.56.1";
import { getCorsHeaders } from "../_shared/auth-guard.ts";
import {
  callOpenRouterWithFallback,
  OPENROUTER_FALLBACK_MODELS,
  resolveDefaultAiModel,
} from "../_shared/llm.ts";
import { getUserPlanInfo } from "../_shared/plan-utils.ts";
import {
  LETTERS_V2,
  type NormalizedQuestionV2,
  type OptionLetterV2,
  type QcmModeV2,
  type QuestionArchetypeV2,
} from "../_shared/qcm-v2-core.ts";
import { parseStructuredJsonResilient } from "../_shared/qcm-v3-rigor-engine.ts";
import { handleQcmV3Action } from "../_shared/qcm-v3-handlers.ts";

function createUserScopedSupabase(req: Request) {
  const supabaseUrl = typeof Deno !== "undefined" ? Deno.env.get("SUPABASE_URL") || "" : "";
  const supabaseAnonKey =
    typeof Deno !== "undefined" ? Deno.env.get("SUPABASE_ANON_KEY") || "" : "";
  const authHeader = req.headers.get("Authorization") || "";
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: authHeader ? { Authorization: authHeader } : {} },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function normalizeArchetypeInput(raw: unknown): QuestionArchetypeV2 | null {
  const s = String(raw || "").toLowerCase().trim();
  if (s === "election") return "election";
  if (s === "censure") return "censure";
  if (s === "complement_multiple" || s === "choix_multiple" || s === "election_censure") {
    return "complement_multiple";
  }
  if (s === "groupage") return "groupage";
  if (s === "jumelage") return "jumelage";
  if (s === "association") return "association";
  if (s === "cas_applique" || s === "cas_clinique") return "cas_applique";
  return null;
}

function scheduleArchetypesV3(params: {
  count: number;
  mode: QcmModeV2;
  selectedFormats?: unknown[];
  formatWeights?: Record<string, number> | null;
  seedOffset?: number;
}): QuestionArchetypeV2[] {
  const { count, mode, selectedFormats, formatWeights, seedOffset = 0 } = params;

  if (formatWeights && typeof formatWeights === "object") {
    const entries: Array<{ arch: QuestionArchetypeV2; w: number }> = [];
    for (const [k, v] of Object.entries(formatWeights)) {
      const arch = normalizeArchetypeInput(k);
      const w = Number(v);
      if (arch && Number.isFinite(w) && w > 0) {
        const existing = entries.find((e) => e.arch === arch);
        if (existing) existing.w += w;
        else entries.push({ arch, w });
      }
    }
    const totalW = entries.reduce((acc, e) => acc + e.w, 0);
    if (totalW > 0) {
      const quotas = entries.map((e) => {
        const exact = (e.w / totalW) * count;
        return { arch: e.arch, n: Math.floor(exact), rem: exact - Math.floor(exact) };
      });
      let assigned = quotas.reduce((acc, q) => acc + q.n, 0);
      quotas.sort((a, b) => b.rem - a.rem);
      for (let i = 0; assigned < count && i < quotas.length; i++, assigned++) {
        quotas[i].n++;
      }
      const out: QuestionArchetypeV2[] = [];
      let guard = 0;
      while (out.length < count && guard < count * 5) {
        guard++;
        for (const q of quotas) {
          if (q.n > 0 && out.length < count) {
            out.push(q.arch);
            q.n--;
          }
        }
      }
      if (out.length === count) return out;
    }
  }

  const manual = Array.isArray(selectedFormats)
    ? selectedFormats
        .map(normalizeArchetypeInput)
        .filter((x): x is QuestionArchetypeV2 => x !== null)
    : [];
  if (manual.length > 0) {
    return Array.from({ length: count }, (_, i) => manual[(i + seedOffset) % manual.length]);
  }

  const pool: QuestionArchetypeV2[] =
    mode === "concours"
      ? [
          "complement_multiple",
          "censure",
          "cas_applique",
          "groupage",
          "jumelage",
          "association",
          "election",
        ]
      : ["election", "censure", "complement_multiple", "groupage", "jumelage"];

  return Array.from({ length: count }, (_, i) => pool[(i + seedOffset) % pool.length]);
}

function shufflePermutableOptionsSafeV3(
  questions: NormalizedQuestionV2[]
): NormalizedQuestionV2[] {
  const counts: Record<OptionLetterV2, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  let prevSingle: OptionLetterV2 | null = null;
  let streak = 0;

  return questions.map((q) => {
    if (
      q.archetype === "groupage" ||
      q.archetype === "jumelage" ||
      q.archetype === "association" ||
      q.options.length !== 5
    ) {
      return q;
    }

    const shuffleOnce = () => {
      const copy = [...q.options];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      const relabeled = copy.map((o, idx) => ({ ...o, letter: LETTERS_V2[idx] }));
      const winners = relabeled.filter((o) => o.isCorrect).map((o) => o.letter);
      return { relabeled, winners };
    };

    let best = shuffleOnce();
    if (best.winners.length === 1) {
      for (let attempt = 0; attempt < 6; attempt++) {
        const candLet = best.winners[0];
        const createsStreak = prevSingle === candLet && streak >= 1;
        const overused = counts[candLet] > Math.ceil(questions.length / 5);
        if (!createsStreak && !overused) break;
        best = shuffleOnce();
      }
      const finalLet = best.winners[0];
      if (finalLet === prevSingle) streak++;
      else {
        prevSingle = finalLet;
        streak = 1;
      }
      counts[finalLet]++;
    }

    return { ...q, options: best.relabeled, correctLetters: best.winners };
  });
}

const JSON_NATIVE_FALLBACK_MODELS: readonly string[] = [
  "google/gemini-3.1-flash-lite",
  "google/gemini-2.5-flash-lite",
  "deepseek/deepseek-v4-flash",
];

// Cooldown court (90s) sur un modèle qui vient de renvoyer len=0 / finish_reason=length
// afin d'éviter que les vagues suivantes, le durcissement et le refill ne reperdent 25s chacun.
const emptyOutputModelCooldownUntil = new Map<string, number>();
const EMPTY_OUTPUT_COOLDOWN_MS = 90_000;

function isModelOnEmptyCooldown(model: string): boolean {
  const until = emptyOutputModelCooldownUntil.get(model) || 0;
  if (until <= Date.now()) {
    if (until > 0) emptyOutputModelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

function prioritizeHealthyModels(candidates: readonly string[]): string[] {
  const unique = Array.from(new Set(candidates.filter(Boolean)));
  const healthy = unique.filter((m) => !isModelOnEmptyCooldown(m));
  const cooling = unique.filter((m) => isModelOnEmptyCooldown(m));
  return [...healthy, ...cooling];
}

async function callStructuredJsonModel<T>(params: {
  mode: QcmModeV2 | "utility";
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens?: number;
  timeoutMs?: number;
  validate?: (payload: T) => boolean;
}): Promise<{ data: T; model: string } | null> {
  const {
    mode,
    systemPrompt,
    userPrompt,
    temperature,
    maxTokens = 6144,
    timeoutMs = mode === "utility" ? 30_000 : 36_000,
    validate,
  } = params;

  const startedAt = Date.now();
  const deadlineMs = startedAt + timeoutMs;
  const expertModelEnv = Deno.env.get("OPENROUTER_QCM_EXPERT_MODEL")?.trim() || "";
  const preferredModel =
    mode === "concours" && expertModelEnv ? expertModelEnv : resolveDefaultAiModel();

  const tryCall = async (
    modelChoice: string,
    fallbacks: readonly string[],
    budgetMs: number
  ): Promise<{ data: T; model: string } | { failedModel: string } | null> => {
    try {
      const { response, model } = await callOpenRouterWithFallback({
        preferredModel: modelChoice,
        fallbackModels: fallbacks,
        timeoutMs: budgetMs,
        body: {
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          response_format: { type: "json_object" },
          temperature,
          max_tokens: maxTokens,
        },
      });
      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        console.warn(
          `[qcm-tracks-v3] ${model} HTTP ${response.status} (${Date.now() - startedAt}ms): ${errText.slice(0, 180)}`
        );
        return { failedModel: model };
      }
      const payload = await response.json();
      const finishReason = String(payload?.choices?.[0]?.finish_reason || "");
      const raw = String(payload?.choices?.[0]?.message?.content || "").trim();
      const parsed = parseStructuredJsonResilient<T>(raw);
      if (parsed && (!validate || validate(parsed))) {
        emptyOutputModelCooldownUntil.delete(model);
        return { data: parsed, model };
      }
      if (raw.length === 0 || finishReason === "length") {
        emptyOutputModelCooldownUntil.set(model, Date.now() + EMPTY_OUTPUT_COOLDOWN_MS);
      }
      console.warn(
        `[qcm-tracks-v3] ${model} JSON invalide/rejeté (${Date.now() - startedAt}ms, finish=${finishReason || "unknown"}, len=${raw.length}): ${raw.slice(0, 160)}`
      );
      return { failedModel: model };
    } catch (err) {
      console.warn(
        `[qcm-tracks-v3] erreur modèle (${Date.now() - startedAt}ms):`,
        err instanceof Error ? err.message : String(err)
      );
      return { failedModel: modelChoice };
    }
  };

  const orderedPrimary = prioritizeHealthyModels([preferredModel, ...OPENROUTER_FALLBACK_MODELS]);
  const primaryBudget = Math.min(timeoutMs, Math.max(18_000, Math.floor(timeoutMs * 0.65)));
  const first = await tryCall(orderedPrimary[0], orderedPrimary, primaryBudget);
  if (first && "data" in first) return first;

  const failedSet = new Set<string>(first && "failedModel" in first ? [first.failedModel] : []);

  // Repli immédiat sur les modèles JSON-natifs rapides (Gemini Flash Lite / DeepSeek) tant qu'il reste >= 6s
  const fallbackCandidates = prioritizeHealthyModels(JSON_NATIVE_FALLBACK_MODELS).filter(
    (m) => !failedSet.has(m)
  );
  for (let i = 0; i < Math.min(2, fallbackCandidates.length); i++) {
    const remaining = deadlineMs - Date.now();
    if (remaining < 6_000) break;
    const candidate = fallbackCandidates[i];
    const nextQueue = fallbackCandidates.slice(i);
    const attempt = await tryCall(candidate, nextQueue, remaining);
    if (attempt && "data" in attempt) return attempt;
    if (attempt && "failedModel" in attempt) failedSet.add(attempt.failedModel);
  }
  return null;
}

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Méthode non autorisée" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json", Allow: "POST, OPTIONS" },
    });
  }

  const json = (payload: unknown, status = 200) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const userInfo = await getUserPlanInfo(req);
    if (!userInfo) {
      return json({ error: "Authentification requise" }, 401);
    }

    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "Requête invalide" }, 400);
    }

    const supabaseUser = createUserScopedSupabase(req);
    const v3Response = await handleQcmV3Action({
      supabaseUser,
      userId: userInfo.userId,
      plan: userInfo.plan,
      body,
      json,
      callStructuredJsonModel,
      scheduleArchetypes: scheduleArchetypesV3,
      shufflePermutableOptions: shufflePermutableOptionsSafeV3,
    });
    if (v3Response) return v3Response;

    return json({ error: "Action QCM v3 non reconnue." }, 400);
  } catch (error) {
    const invalidJson = error instanceof SyntaxError;
    return json(
      {
        error: invalidJson
          ? "Requête JSON invalide."
          : "Erreur lors de l'exécution du moteur Track QCM v3.",
      },
      invalidJson ? 400 : 500
    );
  }
});
