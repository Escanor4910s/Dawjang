import { createClient } from "https://esm.sh/@supabase/supabase-js@2.56.1";
import { getCorsHeaders } from "./auth-guard.ts";

export type UserPlan = "gratuit" | "premium" | "pro" | "admin";

/**
 * Seuls le Plan Napoléon (pro) et les administrateurs disposent de l'escalade Sonnet 4.6.
 * Les plans Initié (gratuit) et Taoïste (premium) restent 100 % sur le moteur économique Haiku 5.5.
 */
export function canUseSonnetPriority(plan: UserPlan): boolean {
  return plan === "pro" || plan === "admin";
}

function getActivePlan(plan: unknown, expiresAt: unknown): UserPlan {
  if (typeof expiresAt === "string" && new Date(expiresAt).getTime() <= Date.now()) {
    return "gratuit";
  }
  const normalized = typeof plan === "string" ? plan.trim().toLowerCase() : "";
  if (normalized === "napoleon" || normalized === "major" || normalized === "pro") {
    return "pro";
  }
  if (normalized === "taoiste" || normalized === "premium") {
    return "premium";
  }
  return "gratuit";
}

export interface PlanCheckResult {
  userId: string;
  plan: UserPlan;
  isAdmin: boolean;
  hasAccess: boolean;
  errorResponse?: Response;
}

export interface PlanRequirements {
  requiredPlan: "premium" | "pro";
  featureName: string;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * Check user's subscription plan and access rights
 * Returns user info if access granted, or an error response if denied
 */
export async function checkUserPlan(
  req: Request,
  requirements: PlanRequirements
): Promise<PlanCheckResult> {
  const reqCorsHeaders = getCorsHeaders(req);
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Get authorization header
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return {
      userId: "",
      plan: "gratuit",
      isAdmin: false,
      hasAccess: false,
      errorResponse: new Response(
        JSON.stringify({ error: "Authorization header manquant" }),
        { status: 401, headers: { ...reqCorsHeaders, "Content-Type": "application/json" } }
      ),
    };
  }

  // Verify user token
  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);

  if (authError || !user) {
    return {
      userId: "",
      plan: "gratuit",
      isAdmin: false,
      hasAccess: false,
      errorResponse: new Response(
        JSON.stringify({ error: "Token invalide ou expiré" }),
        { status: 401, headers: { ...reqCorsHeaders, "Content-Type": "application/json" } }
      ),
    };
  }

  // Check if user is admin (query user_roles directly with service role
  // because rpc('is_admin') relies on auth.uid() which is NULL here)
  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .maybeSingle();
  const isAdmin = !!roleRow;

  // Get user's plan from profile
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan, plan_expires_at")
    .eq("id", user.id)
    .single();

  const plan = getActivePlan(profile?.plan, profile?.plan_expires_at);

  // Admin always has access
  if (isAdmin) {
    return {
      userId: user.id,
      plan: "admin",
      isAdmin: true,
      hasAccess: true,
    };
  }

  // Check access based on required plan
  let hasAccess = false;
  if (requirements.requiredPlan === "premium") {
    hasAccess = plan === "premium" || plan === "pro";
  } else if (requirements.requiredPlan === "pro") {
    hasAccess = plan === "pro";
  }

  if (!hasAccess) {
    return {
      userId: user.id,
      plan,
      isAdmin: false,
      hasAccess: false,
      errorResponse: new Response(
        JSON.stringify({
          error: "Accès refusé",
          message: `${requirements.featureName} est réservé aux abonnés ${requirements.requiredPlan === "pro" ? "Pro" : "Premium"}.`,
          requiredPlan: requirements.requiredPlan,
          currentPlan: plan,
          upgradeRequired: true,
        }),
        { status: 403, headers: { ...reqCorsHeaders, "Content-Type": "application/json" } }
      ),
    };
  }

  return {
    userId: user.id,
    plan,
    isAdmin: false,
    hasAccess: true,
  };
}

/**
 * Get user info without checking plan requirements
 * Useful for features with tiered access (e.g., different limits per plan)
 */
export async function getUserPlanInfo(
  req: Request
): Promise<{ userId: string; plan: UserPlan; isAdmin: boolean } | null> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;

  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) return null;

  // Check if user is admin (direct query, see note in checkUserPlan)
  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .maybeSingle();
  const isAdmin = !!roleRow;

  if (isAdmin) {
    return { userId: user.id, plan: "admin", isAdmin: true };
  }

  // Get user's plan from profile
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan, plan_expires_at")
    .eq("id", user.id)
    .single();

  return {
    userId: user.id,
    plan: getActivePlan(profile?.plan, profile?.plan_expires_at),
    isAdmin: false,
  };
}

// Garde-fous légers en mémoire d'isolat : évitent les boucles infinies / abus sur comptes payants
// et empêchent le double débit d'un même sous-bloc en cas de retry réseau côté client.
const burstTracker = new Map<string, { count: number; resetAt: number }>();
const recentChargedBlockIds = new Map<string, number>();

function checkBurstSafetyCap(
  userId: string,
  plan: UserPlan,
  bucket: string,
  weight: number,
  maxPerWindow: number,
  windowMs: number,
): boolean {
  if (plan === "admin") return true;
  const now = Date.now();
  const key = `${userId}::${bucket}`;
  const existing = burstTracker.get(key);
  if (!existing || existing.resetAt <= now) {
    burstTracker.set(key, { count: weight, resetAt: now + windowMs });
    if (burstTracker.size > 1000) {
      for (const [k, v] of burstTracker.entries()) {
        if (v.resetAt <= now) burstTracker.delete(k);
      }
    }
    return weight <= maxPerWindow;
  }
  if (existing.count + weight > maxPerWindow) {
    return false;
  }
  existing.count += weight;
  return true;
}

const examBlockReservations = new WeakMap<
  object,
  { requestId: string; units: number; chargeKey: string }
>();

/**
 * Clôture ('committed' ou 'refunded') la réservation fair-use posée par checkExamAiActionAccess
 * sur `generate_examen_blanc_block` (évite l'auto-remboursement silencieux après 5 min).
 */
export async function finalizeExamAiAction(
  user: { userId: string; plan: UserPlan },
  body: Record<string, unknown>,
  status: "committed" | "refunded",
  actualUnits?: number,
): Promise<void> {
  const meta = examBlockReservations.get(body);
  if (!meta) return;
  examBlockReservations.delete(body);
  if (status === "refunded" && meta.chargeKey) {
    recentChargedBlockIds.delete(meta.chargeKey);
  }
  await finalizeAiUnits({
    userId: user.userId,
    requestId: meta.requestId,
    status,
    actualUnits: status === "committed" ? (actualUnits ?? meta.units) : undefined,
    plan: user.plan,
  });
}

export async function checkExamAiActionAccess(
  user: { userId: string; plan: UserPlan },
  body: Record<string, unknown>,
): Promise<Response | null> {
  const jsonError = (error: string, status: number) => new Response(
    JSON.stringify({ error }),
    { status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );

  if (
    body.action === "vision_ocr_extract" ||
    body.action === "audit_exam_annale" ||
    body.action === "extract_atomic_matrix"
  ) {
    if (user.plan === "gratuit") {
      return jsonError("Cette fonction IA nécessite un abonnement Premium actif.", 403);
    }
    if (body.action === "vision_ocr_extract") {
      const pdfBase64 = typeof body.pdfBase64 === "string" ? body.pdfBase64.trim() : "";
      const hasPdfPayload = pdfBase64.length >= 100 && pdfBase64.length <= 11_000_000;
      const images = body.images;
      const hasImagesPayload =
        Array.isArray(images) &&
        images.length >= 1 &&
        images.length <= 4 &&
        !images.some((image) => !image || typeof image.data !== "string" || image.data.length > 8_000_000);
      if (!hasPdfPayload && !hasImagesPayload) {
        return jsonError("Veuillez fournir entre 1 et 4 images ou un PDF scanné de taille limitée.", 400);
      }
      const weight = hasPdfPayload ? Math.min(20, Math.max(4, Number(body.pageCount || 6))) : images.length;
      if (!checkBurstSafetyCap(user.userId, user.plan, "vision_ocr", weight, 160, 10 * 60_000)) {
        return jsonError("Limite temporaire de reconnaissance optique atteinte. Réessayez dans quelques minutes.", 429);
      }
    } else if (body.action === "extract_atomic_matrix") {
      const content = body.lessonContent || body.courseContent;
      if (typeof content !== "string" || content.trim().length < 30 || content.length > 120_000) {
        return jsonError("Le contenu du chapitre est invalide ou trop volumineux.", 400);
      }
      if (!checkBurstSafetyCap(user.userId, user.plan, "atomic_matrix", 1, 30, 10 * 60_000)) {
        return jsonError("Limite temporaire d'indexation atteinte. Réessayez dans quelques minutes.", 429);
      }
    } else if (typeof body.examText !== "string" || body.examText.length > 120_000) {
      return jsonError("Le texte de l'épreuve est invalide ou trop volumineux.", 400);
    } else if (!checkBurstSafetyCap(user.userId, user.plan, "audit_annale", 1, 30, 10 * 60_000)) {
      return jsonError("Limite temporaire d'audit d'annales atteinte. Réessayez dans quelques minutes.", 429);
    }
  }

  if (body.action === "generate_examen_blanc_block") {
    const spec = body.blueprintSpec;
    const formats = spec && typeof spec === "object" && "formats" in spec ? spec.formats : null;
    const specId =
      spec && typeof spec === "object" && "id" in spec && typeof (spec as { id?: unknown }).id === "string"
        ? (spec as { id: string }).id.trim()
        : "";
    const content = body.lessonContent || body.courseContent;
    if (
      !Array.isArray(formats) || formats.length < 1 || formats.length > 45 ||
      typeof content !== "string" || content.trim().length < 30 || content.length > 120_000
    ) {
      return jsonError("Le cours ou le nombre de questions est invalide.", 400);
    }

    if (!checkBurstSafetyCap(user.userId, user.plan, "exam_gen", formats.length, 180, 15 * 60_000)) {
      return jsonError("Limite temporaire de composition atteinte. Patientez quelques minutes avant de relancer.", 429);
    }

    // Idempotence : évite un double débit du quota gratuit lorsqu'un sous-bloc est relancé après timeout réseau
    const now = Date.now();
    const chargeKey = specId ? `${user.userId}::${specId}` : "";
    const alreadyCharged = chargeKey ? (recentChargedBlockIds.get(chargeKey) || 0) > now : false;

    if (!alreadyCharged) {
      if (user.plan === "gratuit") {
        const quota = await consumeDailyQuota(user.userId, "qcm", formats.length, user.plan);
        if (!quota.allowed) return jsonError("Limite quotidienne de QCM atteinte.", 429);
      } else if (user.plan !== "admin") {
        const examReqId = specId
          ? `eb:${specId.slice(0, 64)}`
          : `eb:${crypto.randomUUID()}`;
        const reservation = await reserveAiUnits({
          userId: user.userId,
          requestId: examReqId,
          feature: user.plan === "pro" ? "qcm_expert" : "qcm_std",
          units: formats.length,
          plan: user.plan,
        });
        if (!reservation.allowed) {
          return jsonError(
            "Limite fair-use d'Examen Blanc atteinte pour cette période.",
            429
          );
        }
        examBlockReservations.set(body, {
          requestId: examReqId,
          units: formats.length,
          chargeKey,
        });
      }
      if (chargeKey) {
        recentChargedBlockIds.set(chargeKey, now + 3 * 60_000);
        if (recentChargedBlockIds.size > 500) {
          for (const [k, exp] of recentChargedBlockIds.entries()) {
            if (exp <= now) recentChargedBlockIds.delete(k);
          }
        }
      }
    }
  }

  return null;
}

export type AiLedgerFeature =
  | "qcm_std"
  | "qcm_expert"
  | "ocr_pages"
  | "summary"
  | "mor_chat"
  | "flashcards"
  | "smart_flashcards";

export interface FairUseLimit {
  daily: number;
  monthly: number;
}

export const FAIR_USE_LIMITS: Record<Exclude<UserPlan, "admin">, Record<AiLedgerFeature, FairUseLimit>> = {
  gratuit: {
    qcm_std: { daily: 10, monthly: 60 },
    qcm_expert: { daily: 5, monthly: 5 },
    ocr_pages: { daily: 0, monthly: 0 },
    summary: { daily: 1, monthly: 10 },
    mor_chat: { daily: 0, monthly: 0 },
    flashcards: { daily: 0, monthly: 0 },
    smart_flashcards: { daily: 1, monthly: 5 },
  },
  premium: {
    // Plan Taoïste (3 500 FCFA) — large pour un étudiant assidu, plafonné sous ~$2 en pire cas d'abus
    qcm_std: { daily: 60, monthly: 800 },
    qcm_expert: { daily: 20, monthly: 150 },
    ocr_pages: { daily: 30, monthly: 100 },
    summary: { daily: 5, monthly: 40 },
    mor_chat: { daily: 30, monthly: 400 },
    flashcards: { daily: 60, monthly: 600 },
    smart_flashcards: { daily: 8, monthly: 50 },
  },
  pro: {
    // Plan Napoléon (6 000 FCFA) — intensif concours + priorité Sonnet 4.6, rentable même au plafond
    qcm_std: { daily: 150, monthly: 2000 },
    qcm_expert: { daily: 40, monthly: 350 },
    ocr_pages: { daily: 80, monthly: 300 },
    summary: { daily: 10, monthly: 100 },
    mor_chat: { daily: 80, monthly: 1200 },
    flashcards: { daily: 150, monthly: 1800 },
    smart_flashcards: { daily: 16, monthly: 120 },
  },
};

export interface AiReservationResult {
  allowed: boolean;
  ledgerId?: string;
  idempotent?: boolean;
  remainingDay: number;
  remainingMonth: number;
  dailyLimit: number;
  monthlyLimit: number;
}

/**
 * Réserve atomiquement des unités IA dans public.ai_credit_ledger (Reserve -> Commit / Refund)
 * avec plafonds fair-use journaliers ET mensuels (supprime le risque remaining: Infinity).
 */
export async function reserveAiUnits(params: {
  userId: string;
  requestId: string;
  feature: AiLedgerFeature;
  units: number;
  plan: UserPlan;
}): Promise<AiReservationResult> {
  const safeUnits = Math.max(1, Math.min(100, Math.floor(params.units || 1)));
  if (params.plan === "admin") {
    return {
      allowed: true,
      remainingDay: 999999,
      remainingMonth: 999999,
      dailyLimit: 999999,
      monthlyLimit: 999999,
    };
  }

  const limits = FAIR_USE_LIMITS[params.plan]?.[params.feature] ?? FAIR_USE_LIMITS.gratuit[params.feature];
  if (limits.daily <= 0 || limits.monthly <= 0) {
    return {
      allowed: false,
      remainingDay: 0,
      remainingMonth: 0,
      dailyLimit: limits.daily,
      monthlyLimit: limits.monthly,
    };
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data, error } = await supabase.rpc("reserve_ai_units", {
    p_user_id: params.userId,
    p_request_id: params.requestId,
    p_feature: params.feature,
    p_units: safeUnits,
    p_daily_limit: limits.daily,
    p_monthly_limit: limits.monthly,
  });
  if (error) {
    console.error("[plan-utils] reserve_ai_units RPC error:", error);
    throw new Error("Impossible de réserver le quota IA.");
  }
  const result = (data || {}) as {
    allowed?: boolean;
    ledger_id?: string;
    idempotent?: boolean;
    remaining_day?: number;
    remaining_month?: number;
  };
  return {
    allowed: result.allowed === true,
    ledgerId: result.ledger_id,
    idempotent: result.idempotent === true,
    remainingDay: Math.max(0, result.remaining_day ?? 0),
    remainingMonth: Math.max(0, result.remaining_month ?? 0),
    dailyLimit: limits.daily,
    monthlyLimit: limits.monthly,
  };
}

/**
 * Clôture une réservation IA ('committed' en cas de succès, 'refunded' en cas d'échec/timeout IA).
 */
export async function finalizeAiUnits(params: {
  userId: string;
  requestId: string;
  status: "committed" | "refunded";
  actualUnits?: number;
  plan?: UserPlan;
}): Promise<void> {
  if (params.plan === "admin") return;
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    await supabase.rpc("finalize_ai_units", {
      p_user_id: params.userId,
      p_request_id: params.requestId,
      p_new_status: params.status,
      p_actual_units:
        typeof params.actualUnits === "number" && params.actualUnits > 0
          ? Math.floor(params.actualUnits)
          : null,
    });
  } catch (err) {
    console.error("[plan-utils] finalize_ai_units warning:", err);
  }
}

/**
 * Rate-limiting persistant PostgreSQL via public.check_ai_rate_limit (résiste aux cold starts).
 */
export async function checkPersistentAiRateLimit(
  userId: string,
  functionName: string,
  plan: UserPlan,
  windowMin = 60,
  maxRequests = 40,
): Promise<boolean> {
  if (plan === "admin") return true;
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { data, error } = await supabase.rpc("check_ai_rate_limit", {
      p_user_id: userId,
      p_function: functionName,
      p_window_min: windowMin,
      p_max_requests: maxRequests,
    });
    if (error) {
      console.error("[plan-utils] check_ai_rate_limit warning:", error);
      return true;
    }
    return data !== false;
  } catch (err) {
    console.error("[plan-utils] check_ai_rate_limit exception:", err);
    return true;
  }
}

/**
 * Enregistre un appel IA dans public.ai_request_log pour l'audit des coûts et le rate-limiting SQL.
 */
export async function logPersistentAiRequest(params: {
  userId: string;
  functionName: string;
  inputChars?: number;
  status?: number;
  requestHash?: string | null;
}): Promise<void> {
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    await supabase.rpc("log_ai_request", {
      p_user_id: params.userId,
      p_function: params.functionName,
      p_input_chars: Math.max(0, Math.floor(params.inputChars || 0)),
      p_request_hash: params.requestHash ?? null,
      p_status: params.status ?? 200,
    });
  } catch (err) {
    console.error("[plan-utils] log_ai_request warning:", err);
  }
}

export async function consumeDailyQuota(
  userId: string,
  feature: "qcm" | "summary",
  amount: number,
  plan: UserPlan,
): Promise<{ allowed: boolean; remaining: number; limit: number }> {
  const limit = feature === "qcm" ? 5 : 1;
  if (plan === "admin") return { allowed: true, remaining: 999999, limit: 999999 };
  if (plan !== "gratuit") {
    const fairFeature: AiLedgerFeature = feature === "qcm" ? "qcm_std" : "summary";
    const limits = FAIR_USE_LIMITS[plan][fairFeature];
    return { allowed: true, remaining: limits.daily, limit: limits.daily };
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data, error } = await supabase.rpc("consume_daily_quota", {
    p_user_id: userId,
    p_feature: feature,
    p_amount: Math.max(1, Math.floor(amount)),
    p_limit: limit,
  });
  if (error) throw new Error("Impossible de vérifier le quota quotidien.");
  const result = data as { allowed?: boolean; remaining?: number } | null;
  return {
    allowed: result?.allowed === true,
    remaining: Math.max(0, result?.remaining ?? 0),
    limit,
  };
}

/**
 * Check daily usage limits for freemium users
 */
export async function checkDailyLimit(
  userId: string,
  limitType: "qcm" | "summary" | "upload",
  limits: { gratuit: number; premium: number; pro: number },
  plan: UserPlan
): Promise<{ allowed: boolean; remaining: number; limit: number }> {
  // Admin and pro have unlimited access
  if (plan === "admin" || plan === "pro") {
    return { allowed: true, remaining: Infinity, limit: Infinity };
  }

  const limit = plan === "premium" ? limits.premium : limits.gratuit;
  
  // For premium with high limits, consider it unlimited
  if (limit >= 1000) {
    return { allowed: true, remaining: limit, limit };
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Get today's usage
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let count = 0;

  if (limitType === "qcm") {
    const { count: qcmCount } = await supabase
      .from("qcm_sessions")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", today.toISOString());
    count = qcmCount || 0;
  } else if (limitType === "summary") {
    const { count: summaryCount } = await supabase
      .from("summaries")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", today.toISOString());
    count = summaryCount || 0;
  } else if (limitType === "upload") {
    const { count: uploadCount } = await supabase
      .from("courses")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", today.toISOString());
    count = uploadCount || 0;
  }

  const remaining = Math.max(0, limit - count);
  return {
    allowed: remaining > 0,
    remaining,
    limit,
  };
}
