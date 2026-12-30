import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import {
  canUseSonnetPriority,
  checkExamAiActionAccess,
  FAIR_USE_LIMITS,
  type AiLedgerFeature,
} from "../supabase/functions/_shared/plan-utils";
import { generateStructuredJson } from "../supabase/functions/_shared/summary-core/gemini-client";

const mocks = vi.hoisted(() => ({
  serve: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  profile: { plan: "premium", plan_expires_at: null as string | null },
  role: null as { role: string } | null,
  vision: vi.fn(),
  block: vi.fn(),
  audit: vi.fn(),
  extractAtomic: vi.fn(),
}));

vi.mock("https://deno.land/std@0.192.0/http/server.ts", () => ({ serve: mocks.serve }));
vi.mock("https://deno.land/std@0.168.0/encoding/base64.ts", () => ({ encode: () => "" }));
vi.mock("https://esm.sh/@supabase/supabase-js@2.56.1", () => ({
  createClient: () => ({
    auth: { getUser: mocks.getUser },
    rpc: mocks.rpc,
    from: () => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: async () => ({ data: mocks.role, error: null }),
      single: async () => ({ data: mocks.profile, error: null }),
    }),
  }),
}));
vi.mock("https://esm.sh/@supabase/supabase-js@2", () => ({
  createClient: () => ({
    auth: { getUser: mocks.getUser },
    rpc: mocks.rpc,
    from: () => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: async () => ({ data: mocks.role, error: null }),
      single: async () => ({ data: mocks.profile, error: null }),
    }),
  }),
}));
vi.mock("../supabase/functions/_shared/examen-blanc-ai.ts", () => ({
  handleVisionOcrExtract: mocks.vision,
  handleGenerateExamenBlancBlock: mocks.block,
  handleAuditExamAnnale: mocks.audit,
  handleExtractAtomicMatrix: mocks.extractAtomic,
  preprocessLongCourseWithSonnet: vi.fn(),
  cleanOptionPrefix: (value: string) => value,
  shuffleArray: (value: unknown[]) => value,
  LETTERS: ["A", "B", "C", "D", "E"],
  DYNAMIC_STEM_ANGLES: ["angle"],
}));
vi.mock("../supabase/functions/_shared/llm.ts", () => ({
  hasAiKey: () => false,
  aiEndpoint: "unused",
  callAI: vi.fn(),
}));
vi.mock("../supabase/functions/_shared/sonnet-pool.ts", () => ({
  callGemini25Json: vi.fn(),
  callSonnet46Json: vi.fn(),
  getAiPoolSummary: () => ({ sonnetKeysCount: 1, geminiKeysCount: 1 }),
}));

type Handler = (req: Request) => Promise<Response>;
const handlers: Record<string, Handler> = {};
const lessonContent =
  "L'hémophilie A est liée à un déficit en facteur VIII transmis sur le mode récessif lié à l'X.";

function makeRequest(body: unknown): Request {
  return new Request("http://localhost/function", {
    method: "POST",
    headers: { Authorization: "Bearer test-token" },
    body: JSON.stringify(body),
  });
}

beforeAll(async () => {
  await import("../supabase/functions/generate-quiz/index");
  handlers["generate-quiz"] = mocks.serve.mock.calls[0][0];
  await import("../supabase/functions/dawjang-exam-ai/index");
  handlers["dawjang-exam-ai"] = mocks.serve.mock.calls[1][0];
});

beforeEach(() => {
  vi.stubGlobal("Deno", {
    env: {
      get: (key: string) =>
        key === "SUPABASE_URL"
          ? "https://test.supabase.co"
          : key === "SUPABASE_SERVICE_ROLE_KEY"
          ? "test-service-role-key"
          : "",
    },
  });
  mocks.getUser.mockReset().mockResolvedValue({ data: { user: { id: "user-cost-test" } }, error: null });
  mocks.rpc.mockReset().mockResolvedValue({
    data: { allowed: true, remaining: 50, remaining_day: 55, remaining_month: 795 },
    error: null,
  });
  mocks.profile = { plan: "premium", plan_expires_at: null };
  mocks.role = null;
  mocks.block.mockReset().mockResolvedValue({ block: { items: [] } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Fuite #2 — Verrouillage serveur Sonnet 4.6 par plan", () => {
  test("canUseSonnetPriority n'autorise que Napoléon (pro) et admin", () => {
    expect(canUseSonnetPriority("gratuit")).toBe(false);
    expect(canUseSonnetPriority("premium")).toBe(false);
    expect(canUseSonnetPriority("pro")).toBe(true);
    expect(canUseSonnetPriority("admin")).toBe(true);
  });

  test.each(["generate-quiz", "dawjang-exam-ai"])(
    "%s écrase enableSonnetCritic=true envoyé par un client Taoïste (premium)",
    async (endpoint) => {
      mocks.profile = { plan: "premium", plan_expires_at: null };
      const res = await handlers[endpoint](
        makeRequest({
          action: "generate_examen_blanc_block",
          lessonContent,
          enableSonnetCritic: true,
          blueprintSpec: {
            id: `spoof-${endpoint}-premium`,
            kind: "STANDALONE",
            formats: ["ELECTION", "CENSURE"],
            optionCounts: [5, 5],
          },
        }),
      );
      expect(res.status).toBe(200);
      expect(mocks.block).toHaveBeenCalledOnce();
      expect(mocks.block.mock.calls[0][0].enableSonnetCritic).toBe(false);
    },
  );

  test.each(["generate-quiz", "dawjang-exam-ai"])(
    "%s active enableSonnetCritic=true pour Napoléon (pro) et admin",
    async (endpoint) => {
      mocks.profile = { plan: "pro", plan_expires_at: null };
      const proRes = await handlers[endpoint](
        makeRequest({
          action: "generate_examen_blanc_block",
          lessonContent,
          enableSonnetCritic: false,
          blueprintSpec: {
            id: `allow-${endpoint}-pro`,
            kind: "STANDALONE",
            formats: ["ELECTION"],
            optionCounts: [5],
          },
        }),
      );
      expect(proRes.status).toBe(200);
      expect(mocks.block.mock.calls[0][0].enableSonnetCritic).toBe(true);

      mocks.block.mockClear();
      mocks.role = { role: "admin" };
      const adminRes = await handlers[endpoint](
        makeRequest({
          action: "generate_examen_blanc_block",
          lessonContent,
          blueprintSpec: {
            id: `allow-${endpoint}-admin`,
            kind: "STANDALONE",
            formats: ["ELECTION"],
            optionCounts: [5],
          },
        }),
      );
      expect(adminRes.status).toBe(200);
      expect(mocks.block.mock.calls[0][0].enableSonnetCritic).toBe(true);
    },
  );

  test("examen-blanc-ai.ts conditionne aussi le fallback Draft Sonnet à allowSonnetEscalation", () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/functions/_shared/examen-blanc-ai.ts"),
      "utf8",
    );
    expect(src).toContain("const allowSonnetEscalation = isMockedTestHarness || body.enableSonnetCritic !== false;");
    expect(src).toContain("if (!workingDraftRaw && sonnetPoolSize > 0 && allowSonnetEscalation)");
  });
});

describe("Fuite #3 — Plafonds FAIR_USE_LIMITS & quota Examen Blanc payant", () => {
  test("FAIR_USE_LIMITS respecte les plafonds calibrés Taoïste (premium) et Napoléon (pro)", () => {
    expect(FAIR_USE_LIMITS.premium).toEqual({
      qcm_std: { daily: 60, monthly: 800 },
      qcm_expert: { daily: 20, monthly: 150 },
      ocr_pages: { daily: 30, monthly: 100 },
      summary: { daily: 5, monthly: 40 },
      mor_chat: { daily: 30, monthly: 400 },
      flashcards: { daily: 60, monthly: 600 },
      smart_flashcards: { daily: 8, monthly: 50 },
    });
    expect(FAIR_USE_LIMITS.pro).toEqual({
      qcm_std: { daily: 150, monthly: 2000 },
      qcm_expert: { daily: 40, monthly: 350 },
      ocr_pages: { daily: 80, monthly: 300 },
      summary: { daily: 10, monthly: 100 },
      mor_chat: { daily: 80, monthly: 1200 },
      flashcards: { daily: 150, monthly: 1800 },
      smart_flashcards: { daily: 16, monthly: 120 },
    });

    const features: AiLedgerFeature[] = [
      "qcm_std",
      "qcm_expert",
      "ocr_pages",
      "summary",
      "mor_chat",
      "flashcards",
      "smart_flashcards",
    ];
    for (const f of features) {
      expect(FAIR_USE_LIMITS.gratuit[f].monthly).toBeLessThanOrEqual(FAIR_USE_LIMITS.premium[f].monthly);
      expect(FAIR_USE_LIMITS.premium[f].monthly).toBeLessThan(FAIR_USE_LIMITS.pro[f].monthly);
    }
  });

  test("checkExamAiActionAccess réserve les unités Examen Blanc via reserve_ai_units sur premium et pro", async () => {
    const errPremium = await checkExamAiActionAccess(
      { userId: "u-premium-eb", plan: "premium" },
      {
        action: "generate_examen_blanc_block",
        lessonContent,
        blueprintSpec: { id: "spec-prem-1", formats: ["ELECTION", "CENSURE", "GROUPAGE"] },
      },
    );
    expect(errPremium).toBeNull();
    expect(mocks.rpc).toHaveBeenCalledWith("reserve_ai_units", {
      p_user_id: "u-premium-eb",
      p_request_id: "eb:spec-prem-1",
      p_feature: "qcm_std",
      p_units: 3,
      p_daily_limit: 60,
      p_monthly_limit: 800,
    });

    mocks.rpc.mockClear();
    mocks.rpc.mockResolvedValueOnce({ data: { allowed: false, remaining_day: 0, remaining_month: 0 }, error: null });
    const errPro = await checkExamAiActionAccess(
      { userId: "u-pro-eb", plan: "pro" },
      {
        action: "generate_examen_blanc_block",
        lessonContent,
        blueprintSpec: { id: "spec-pro-1", formats: ["ELECTION", "JUMELAGE"] },
      },
    );
    expect(errPro?.status).toBe(429);
    expect(mocks.rpc).toHaveBeenCalledWith("reserve_ai_units", {
      p_user_id: "u-pro-eb",
      p_request_id: "eb:spec-pro-1",
      p_feature: "qcm_expert",
      p_units: 2,
      p_daily_limit: 40,
      p_monthly_limit: 350,
    });
  });

  test.each(["generate-quiz", "dawjang-exam-ai"])(
    "%s appelle finalize_ai_units (committed en succès, refunded en erreur) sur Examen Blanc payant",
    async (endpoint) => {
      mocks.profile = { plan: "premium", plan_expires_at: null };
      mocks.block.mockResolvedValueOnce({ block: { items: [{ id: "q1" }, { id: "q2" }] } });
      const okRes = await handlers[endpoint](
        makeRequest({
          action: "generate_examen_blanc_block",
          lessonContent,
          blueprintSpec: { id: `commit-${endpoint}`, formats: ["ELECTION", "CENSURE"] },
        }),
      );
      expect(okRes.status).toBe(200);
      expect(mocks.rpc).toHaveBeenCalledWith("finalize_ai_units", {
        p_user_id: "user-cost-test",
        p_request_id: `eb:commit-${endpoint}`,
        p_new_status: "committed",
        p_actual_units: 2,
      });

      mocks.rpc.mockClear();
      mocks.block.mockResolvedValueOnce({ error: "Timeout IA", status: 502 });
      const failRes = await handlers[endpoint](
        makeRequest({
          action: "generate_examen_blanc_block",
          lessonContent,
          blueprintSpec: { id: `refund-${endpoint}`, formats: ["ELECTION"] },
        }),
      );
      expect(failRes.status).toBe(502);
      expect(mocks.rpc).toHaveBeenCalledWith("finalize_ai_units", {
        p_user_id: "user-cost-test",
        p_request_id: `eb:refund-${endpoint}`,
        p_new_status: "refunded",
        p_actual_units: null,
      });
    },
  );
});

describe("Fuite #1 — Résumés sur Claude Haiku 5.5 + fair-use ledger + compatibilité OpenRouter Claude 5.x", () => {
  test("summary-compiler utilise anthropic/claude-haiku-5.5 et reserveAiUnits/finalizeAiUnits (zéro consumeDailyQuota)", () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/functions/summary-compiler/index.ts"),
      "utf8",
    );
    expect(src).toContain('const DEFAULT_OPENROUTER_COMPILER_MODEL = "anthropic/claude-haiku-5.5";');
    expect(src).not.toContain("anthropic/claude-haiku-4.5");
    expect(src).not.toContain("consumeDailyQuota");
    expect(src).toContain('feature: "summary"');
    expect(src).toContain("reserveAiUnits(");
    expect(src).toContain("finalizeAiUnits(");
  });

  test("generateStructuredJson supprime temperature et ajoute reasoning.effort=minimal sur anthropic/claude-haiku-5.5", async () => {
    vi.stubGlobal("Deno", {
      env: {
        get: (key: string) =>
          key === "OPENROUTER_API_KEY" ? "sk-or-v1-test-key-0123456789" : "",
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { content: '{"ok":true}' } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const out = await generateStructuredJson<{ ok: boolean }>({
      model: "anthropic/claude-haiku-5.5",
      systemInstruction: "Système test",
      userPrompt: "Prompt test",
      responseSchema: {
        type: "OBJECT",
        properties: { ok: { type: "BOOLEAN" } },
        required: ["ok"],
      },
      temperature: 0.2,
      maxOutputTokens: 512,
    });

    expect(out).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledOnce();
    const sentPayload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body || "{}"));
    expect(sentPayload.model).toBe("anthropic/claude-haiku-5.5");
    expect(sentPayload.temperature).toBeUndefined();
    expect(sentPayload.reasoning).toEqual({ effort: "minimal", exclude: true });
  });

  test("generateStructuredJson conserve temperature sur les modèles antérieurs (ex. claude-haiku-4.5)", async () => {
    vi.stubGlobal("Deno", {
      env: {
        get: (key: string) =>
          key === "OPENROUTER_API_KEY" ? "sk-or-v1-test-key-0123456789" : "",
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { content: '{"ok":true}' } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await generateStructuredJson<{ ok: boolean }>({
      model: "anthropic/claude-haiku-4.5",
      systemInstruction: "Système test",
      userPrompt: "Prompt test",
      responseSchema: {
        type: "OBJECT",
        properties: { ok: { type: "BOOLEAN" } },
        required: ["ok"],
      },
      temperature: 0.2,
      maxOutputTokens: 512,
    });

    const sentPayload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body || "{}"));
    expect(sentPayload.temperature).toBe(0.2);
    expect(sentPayload.reasoning).toBeUndefined();
  });

  test("generateStructuredJson conserve reasoning sur stratégie 2 et bascule sur gemini-3.1-flash-lite si claude-haiku-5.5 renvoie finish=length vide", async () => {
    vi.stubGlobal("Deno", {
      env: {
        get: (key: string) =>
          key === "OPENROUTER_API_KEY" ? "sk-or-v1-test-key-0123456789" : "",
      },
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("json_schema invalid", { status: 400 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ finish_reason: "length", message: { content: "" } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: '{"ok":true}' } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const out = await generateStructuredJson<{ ok: boolean }>({
      model: "anthropic/claude-haiku-5.5",
      systemInstruction: "Système test",
      userPrompt: "Prompt test",
      responseSchema: {
        type: "OBJECT",
        properties: { ok: { type: "BOOLEAN" } },
        required: ["ok"],
      },
      maxOutputTokens: 2048,
    });

    expect(out).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const strat2Payload = JSON.parse(String(fetchMock.mock.calls[1][1]?.body || "{}"));
    expect(strat2Payload.model).toBe("anthropic/claude-haiku-5.5");
    expect(strat2Payload.reasoning).toEqual({ effort: "minimal", exclude: true });
    const fallbackPayload = JSON.parse(String(fetchMock.mock.calls[2][1]?.body || "{}"));
    expect(fallbackPayload.model).toBe("google/gemini-3.1-flash-lite");
  });

  test("callOpenRouterWithFallback retire json_object pour Anthropic, garde reasoning=minimal et ajoute la marge max_tokens sur Claude 5.5", async () => {
    vi.stubGlobal("Deno", {
      env: {
        get: (key: string) =>
          key === "OPENROUTER_API_KEY" ? "sk-or-v1-test-key-0123456789" : "",
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: '{"cards":[]}' } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const realLlm = await vi.importActual<typeof import("../supabase/functions/_shared/llm")>(
      "../supabase/functions/_shared/llm",
    );
    const result = await realLlm.callOpenRouterWithFallback({
      preferredModel: "anthropic/claude-haiku-5.5",
      body: {
        temperature: 0.25,
        max_tokens: 3060,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: "Test" }],
      },
    });

    expect(result.model).toBe("anthropic/claude-haiku-5.5");
    expect(fetchMock).toHaveBeenCalledOnce();
    const sent = JSON.parse(String(fetchMock.mock.calls[0][1]?.body || "{}"));
    expect(sent.temperature).toBeUndefined();
    expect(sent.response_format).toBeUndefined();
    expect(sent.reasoning).toEqual({ effort: "minimal", exclude: true });
    expect(sent.max_tokens).toBe(4084);
  });
});
