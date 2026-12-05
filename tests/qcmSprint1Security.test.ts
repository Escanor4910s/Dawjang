import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const rpcMock = vi.hoisted(() => vi.fn());

vi.mock("https://esm.sh/@supabase/supabase-js@2.56.1", () => ({
  createClient: () => ({
    rpc: rpcMock,
  }),
}));
vi.mock("https://esm.sh/@supabase/supabase-js@2", () => ({
  createClient: () => ({
    rpc: rpcMock,
  }),
}));

import {
  FAIR_USE_LIMITS,
  checkPersistentAiRateLimit,
  finalizeAiUnits,
  logPersistentAiRequest,
  reserveAiUnits,
} from "../supabase/functions/_shared/plan-utils";
import { getCorsHeaders } from "../supabase/functions/_shared/auth-guard";

const ROOT = path.resolve(__dirname, "..");

describe("Sprint 1 — Sécurité & Crédits Atomiques Constructeur QCM", () => {
  beforeEach(() => {
    vi.stubGlobal("Deno", {
      env: {
        get: (key: string) =>
          key === "APP_PUBLIC_URL" ? "https://dawjang.com" : "https://placeholder.supabase.co",
      },
    });
    rpcMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("V-08 : tous les plafonds fair-use (gratuit/premium/pro) sont finis (aucun Infinity)", () => {
    for (const plan of ["gratuit", "premium", "pro"] as const) {
      for (const feat of ["qcm_std", "qcm_expert", "ocr_pages", "summary", "mor_chat"] as const) {
        const lim = FAIR_USE_LIMITS[plan][feat];
        expect(Number.isFinite(lim.daily)).toBe(true);
        expect(Number.isFinite(lim.monthly)).toBe(true);
        expect(lim.daily).toBeGreaterThanOrEqual(0);
        expect(lim.monthly).toBeGreaterThanOrEqual(lim.daily);
      }
    }
  });

  test("V-07 : reserveAiUnits bloque gratuit sur ocr_pages/mor_chat et appelle la RPC atomique avec plafonds jour+mois", async () => {
    const blocked = await reserveAiUnits({
      userId: "u-1",
      requestId: "req-1",
      feature: "ocr_pages",
      units: 5,
      plan: "gratuit",
    });
    expect(blocked.allowed).toBe(false);
    expect(rpcMock).not.toHaveBeenCalled();

    rpcMock.mockResolvedValueOnce({
      data: { allowed: true, ledger_id: "led-1", remaining_day: 110, remaining_month: 2490 },
      error: null,
    });
    const ok = await reserveAiUnits({
      userId: "u-1",
      requestId: "req-2",
      feature: "qcm_std",
      units: 10,
      plan: "premium",
    });
    expect(ok.allowed).toBe(true);
    expect(ok.remainingDay).toBe(110);
    expect(ok.remainingMonth).toBe(2490);
    expect(rpcMock).toHaveBeenCalledWith("reserve_ai_units", {
      p_user_id: "u-1",
      p_request_id: "req-2",
      p_feature: "qcm_std",
      p_units: 10,
      p_daily_limit: FAIR_USE_LIMITS.premium.qcm_std.daily,
      p_monthly_limit: FAIR_USE_LIMITS.premium.qcm_std.monthly,
    });
  });

  test("V-07 : finalizeAiUnits rembourse proprement en cas d'échec IA et checkPersistentAiRateLimit/logPersistentAiRequest appellent les RPC SQL", async () => {
    rpcMock.mockResolvedValue({ data: true, error: null });

    await finalizeAiUnits({
      userId: "u-1",
      requestId: "req-2",
      status: "refunded",
      plan: "premium",
    });
    expect(rpcMock).toHaveBeenCalledWith("finalize_ai_units", {
      p_user_id: "u-1",
      p_request_id: "req-2",
      p_new_status: "refunded",
      p_actual_units: null,
    });

    const allowed = await checkPersistentAiRateLimit("u-1", "generate-quiz-openai", "premium", 60, 40);
    expect(allowed).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith("check_ai_rate_limit", {
      p_user_id: "u-1",
      p_function: "generate-quiz-openai",
      p_window_min: 60,
      p_max_requests: 40,
    });

    await logPersistentAiRequest({
      userId: "u-1",
      functionName: "generate-quiz-openai",
      inputChars: 12000,
      status: 200,
    });
    expect(rpcMock).toHaveBeenCalledWith("log_ai_request", {
      p_user_id: "u-1",
      p_function: "generate-quiz-openai",
      p_input_chars: 12000,
      p_request_hash: null,
      p_status: 200,
    });
  });

  test("V-02/V-06 : getCorsHeaders n'émet jamais de wildcard '*' et filtre les origines inconnues", () => {
    const evilReq = new Request("https://api.example/fn", {
      headers: { origin: "https://evil-attacker.test" },
    });
    const evilHeaders = getCorsHeaders(evilReq);
    expect(evilHeaders["Access-Control-Allow-Origin"]).not.toBe("*");
    expect(evilHeaders["Access-Control-Allow-Origin"]).toBe("https://dawjang.com");

    const localReq = new Request("https://api.example/fn", {
      headers: { origin: "http://localhost:8080" },
    });
    expect(getCorsHeaders(localReq)["Access-Control-Allow-Origin"]).toBe("http://localhost:8080");
  });

  test("V-02 : generate-quiz-supabase-ai impose requireAuth, rate-limit SQL, ledger atomique et plafond nbQuestions <= 30", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "supabase/functions/generate-quiz-supabase-ai/index.ts"),
      "utf8",
    );
    expect(src).toContain("requireAuth(req)");
    expect(src).toContain("checkPersistentAiRateLimit");
    expect(src).toContain("reserveAiUnits");
    expect(src).toContain("finalizeAiUnits");
    expect(src).toContain("Math.min(30");
    expect(src).not.toContain("'Access-Control-Allow-Origin': '*'");
  });

  test("V-05 : qcm-session supprime explicitScore, retire consumeDailyQuota de create, et scope toutes les requêtes sur supabaseUser + user_id", () => {
    const raw = fs.readFileSync(path.join(ROOT, "supabase/functions/qcm-session/index.ts"), "utf8");
    const src = raw.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    expect(src).not.toContain("explicitScore");
    expect(src).not.toContain("consumeDailyQuota");
    expect(src).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(src).toContain("supabaseUser");
    expect((src.match(/\.eq\("user_id", userId\)/g) || []).length).toBeGreaterThanOrEqual(7);

    const clientSrc = fs
      .readFileSync(path.join(ROOT, "src/integrations/supabase/client.ts"), "utf8")
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    expect(clientSrc).not.toContain('functionName === "qcm-session"');
  });

  test("V-04 : mor-chat est bridé à 4000 car. / 1024 tokens et dawiaQcmEngine passe par generate-quiz (jamais mor-chat)", () => {
    const morSrc = fs.readFileSync(path.join(ROOT, "supabase/functions/mor-chat/index.ts"), "utf8");
    expect(morSrc).toContain("MAX_TOTAL_INPUT_CHARS = 4_000");
    expect(morSrc).toContain("MAX_OUTPUT_TOKENS = 1_024");
    expect(morSrc).toContain("reserveAiUnits");
    expect(morSrc).toContain("getCorsHeaders(req)");

    const dawiaSrc = fs
      .readFileSync(path.join(ROOT, "src/lib/dawiaQcmEngine.ts"), "utf8")
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    expect(dawiaSrc).toContain('"generate-quiz"');
    expect(dawiaSrc).not.toContain("callGeminiAcademicEngine");
    expect(dawiaSrc).not.toContain("mor-chat");

    const retrySrc = fs.readFileSync(path.join(ROOT, "src/lib/edgeRetry.ts"), "utf8");
    expect(retrySrc).toContain("lastStatus === 429");
    expect(retrySrc).toContain("!isAuthOrQuotaError");

    const lovableSrc = fs.readFileSync(path.join(ROOT, "src/lib/lovableAiService.ts"), "utf8");
    expect(lovableSrc).toContain("status === 429");
  });

  test("V-06 : generate-quiz-openai plafonne examFiles (5 fichiers / 35 000 car.) et applique medical-input-guard + CORS restreints", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "supabase/functions/generate-quiz-openai/index.ts"),
      "utf8",
    );
    expect(src).toContain("MAX_EXAM_FILES = 5");
    expect(src).toContain("MAX_EXAM_FILES_TOTAL_CHARS = 35_000");
    expect(src).toContain("detectPromptInjection");
    expect(src).toContain("sanitizeUserString");
    expect(src).toContain("getCorsHeaders(req)");
    expect(src).toContain("reserveAiUnits");
    expect(src).not.toContain('"Access-Control-Allow-Origin": "*"');
  });
});
