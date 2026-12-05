// tests/chariowBilling.test.ts
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  PRICING_CATALOG,
  computeSemesterSavings,
  getPaidCatalogOffers,
  type PaidSku,
} from "@/config/pricingCatalog";
import { SERVER_PRICING_CATALOG } from "../supabase/functions/_shared/pricing-catalog";
import {
  computeChariowSignature,
  isSuccessfulSaleEvent,
  isTrustedChariowUrl,
  verifyChariowPulseSignature,
} from "../supabase/functions/_shared/chariow-security";
import { DEFAULT_USER_STATS } from "@/hooks/useGamification";
import { activePlan } from "@/hooks/useUserRole";

// Mock minimal de supabase client pour importer les helpers purs de UserAvatar sans réseau
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
      signOut: vi.fn(),
    },
    from: vi.fn(),
    rpc: vi.fn(),
    channel: vi.fn(),
    removeChannel: vi.fn(),
  },
}));

import {
  getActivePlanBadge,
  resolveUserPlanBadge,
} from "@/components/UserAvatar";

afterEach(() => {
  if (typeof localStorage !== "undefined") {
    localStorage.clear();
  }
});

describe("1. Cohérence du catalogue tarifaire unique (pricingCatalog.ts ↔ serveur)", () => {
  test("toutes les offres payantes ont un prix > 0 et une devise XOF", () => {
    const paid = getPaidCatalogOffers();
    expect(paid.length).toBe(5);
    for (const offer of paid) {
      expect(offer.amountXof).toBeGreaterThan(0);
      expect(offer.currency).toBe("XOF");
      expect(offer.creditsGranted).toBeGreaterThan(0);
    }
  });

  test("Plan Napoléon est strictement plus cher que Plan Taoïste (mensuel ET semestriel)", () => {
    expect(PRICING_CATALOG.napoleon_monthly.amountXof).toBeGreaterThan(
      PRICING_CATALOG.taoiste_monthly.amountXof
    );
    expect(PRICING_CATALOG.napoleon_semester.amountXof).toBeGreaterThan(
      PRICING_CATALOG.taoiste_semester.amountXof
    );
    expect(PRICING_CATALOG.gratuit.amountXof).toBe(0);
  });

  test("les forfaits semestriels offrent une économie réelle par rapport à 6 mensualités", () => {
    const taoisteSavings = computeSemesterSavings("taoiste");
    const napoleonSavings = computeSemesterSavings("napoleon");

    expect(taoisteSavings.savedXof).toBeGreaterThan(0);
    expect(taoisteSavings.discountPercent).toBeGreaterThan(0);
    expect(napoleonSavings.savedXof).toBeGreaterThan(0);
    expect(napoleonSavings.discountPercent).toBeGreaterThan(0);
  });

  test("le miroir serveur _shared/pricing-catalog.ts correspond au millimètre au catalogue frontend", () => {
    const paidSkus: PaidSku[] = [
      "taoiste_monthly",
      "taoiste_semester",
      "napoleon_monthly",
      "napoleon_semester",
      "credits_500",
    ];
    const seenProductIds = new Set<string>();
    for (const sku of paidSkus) {
      const front = PRICING_CATALOG[sku];
      const back = SERVER_PRICING_CATALOG[sku];
      expect(back).toBeDefined();
      expect(back.amountXof).toBe(front.amountXof);
      expect(back.durationDays).toBe(front.durationDays);
      expect(back.creditsGranted).toBe(front.creditsGranted);
      expect(back.planCode).toBe(front.planCode);
      expect(back.billingCycle).toBe(front.billingCycle);
      expect(front.chariowProductId).toMatch(/^prd_[a-z0-9]+$/i);
      expect(back.chariowProductId).toBe(front.chariowProductId);
      seenProductIds.add(back.chariowProductId!);
    }
    expect(seenProductIds.size).toBe(paidSkus.length);
  });
});

describe("2. Vérification fail-closed de la signature chariow-webhook (pulse-security.md)", () => {
  const sampleRawBody =
    '{"event":"successful.sale","sale":{"id":"sal_123","amount":{"value":16500,"currency":"XOF"},"custom_metadata":{"checkout_ref":"dj_chk_abc"}},"store":{"url":"https:\\/\\/yausknmu.mychariow.online"}}';
  const pulseSecret = "whsec_test_dawjang_0123456789abcdef";

  test("retourne HTTP 500 (fail-closed) si CHARIOW_WEBHOOK_SECRET est absent ou vide", async () => {
    const resNull = await verifyChariowPulseSignature(
      sampleRawBody,
      "sha256=deadbeef",
      null
    );
    expect(resNull.ok).toBe(false);
    expect(resNull.status).toBe(500);

    const resEmpty = await verifyChariowPulseSignature(
      sampleRawBody,
      "sha256=deadbeef",
      "   "
    );
    expect(resEmpty.ok).toBe(false);
    expect(resEmpty.status).toBe(500);
  });

  test("retourne HTTP 401 si la signature est absente, mal préfixée ou invalide", async () => {
    const missing = await verifyChariowPulseSignature(
      sampleRawBody,
      null,
      pulseSecret
    );
    expect(missing.ok).toBe(false);
    expect(missing.status).toBe(401);

    const badScheme = await verifyChariowPulseSignature(
      sampleRawBody,
      "sha1=0123456789",
      pulseSecret
    );
    expect(badScheme.ok).toBe(false);
    expect(badScheme.status).toBe(401);

    const wrongDigest = await verifyChariowPulseSignature(
      sampleRawBody,
      `sha256=${"0".repeat(64)}`,
      pulseSecret
    );
    expect(wrongDigest.ok).toBe(false);
    expect(wrongDigest.status).toBe(401);
  });

  test("rejette avec 401 un corps re-sérialisé (slashes non échappés) et valide les octets bruts exacts", async () => {
    const validSig = await computeChariowSignature(sampleRawBody, pulseSecret);
    expect(validSig).toMatch(/^sha256=[0-9a-f]{64}$/);

    const okResult = await verifyChariowPulseSignature(
      sampleRawBody,
      validSig,
      pulseSecret
    );
    expect(okResult.ok).toBe(true);
    expect(okResult.status).toBe(200);

    // Re-sérialisation JSON : perte de `\/` -> signature DOIT échouer (401)
    const reserialized = JSON.stringify(JSON.parse(sampleRawBody));
    expect(reserialized).not.toBe(sampleRawBody);
    const tamperedResult = await verifyChariowPulseSignature(
      reserialized,
      validSig,
      pulseSecret
    );
    expect(tamperedResult.ok).toBe(false);
    expect(tamperedResult.status).toBe(401);
  });

  test("valide strictement les domaines HTTPS Chariow et filtre l'événement successful.sale", () => {
    expect(isTrustedChariowUrl("https://payment.chariow.com/checkout/abc")).toBe(true);
    expect(isTrustedChariowUrl("https://dawjang.mychariow.com/prd_1/checkout")).toBe(true);
    expect(isTrustedChariowUrl("https://yausknmu.mychariow.online/checkout")).toBe(true);

    expect(isTrustedChariowUrl("http://payment.chariow.com/checkout/abc")).toBe(false);
    expect(isTrustedChariowUrl("https://chariow.com.evil.example/checkout")).toBe(false);
    expect(isTrustedChariowUrl("https://evil.example/chariow.com")).toBe(false);
    expect(isTrustedChariowUrl("javascript:alert(1)")).toBe(false);

    expect(isSuccessfulSaleEvent("successful.sale")).toBe(true);
    expect(isSuccessfulSaleEvent("abandoned.sale")).toBe(false);
    expect(isSuccessfulSaleEvent("failed.sale")).toBe(false);
  });
});

describe("3. Vérité serveur & mapping resolveUserPlanBadge / DEFAULT_USER_STATS", () => {
  test("DEFAULT_USER_STATS démarre strictement en plan gratuit STD (0 crédit, 0 jour)", () => {
    expect(DEFAULT_USER_STATS.isPremium).toBe(false);
    expect(DEFAULT_USER_STATS.planTier).toBe("STD");
    expect(DEFAULT_USER_STATS.credits).toBe(0);
    expect(DEFAULT_USER_STATS.daysRemaining).toBe(0);
  });

  test("resolveUserPlanBadge renvoie STD pour gratuit, free, null, vide ou plan expiré (JAMAIS PRO)", () => {
    const pastDate = new Date(Date.now() - 60_000).toISOString();
    const futureDate = new Date(Date.now() + 86_400_000 * 30).toISOString();

    expect(resolveUserPlanBadge(null, null).tier).toBe("STD");
    expect(resolveUserPlanBadge(null, "").tier).toBe("STD");
    expect(resolveUserPlanBadge(null, "gratuit").tier).toBe("STD");
    expect(resolveUserPlanBadge(null, "free").tier).toBe("STD");
    expect(resolveUserPlanBadge(null, "std").tier).toBe("STD");

    // Un plan payant expiré doit immédiatement retomber en STD
    expect(resolveUserPlanBadge(null, "taoiste", pastDate).tier).toBe("STD");
    expect(resolveUserPlanBadge(null, "napoleon", pastDate).tier).toBe("STD");

    // Plans actifs valides
    expect(resolveUserPlanBadge(null, "taoiste", futureDate).tier).toBe("PRO");
    expect(resolveUserPlanBadge(null, "napoleon", futureDate).tier).toBe("MAJOR");

    // getActivePlanBadge reflète la même vérité serveur
    expect(getActivePlanBadge("gratuit", null)).toEqual({
      tier: "STD",
      planName: "Plan Initié",
    });
    expect(getActivePlanBadge("napoleon", pastDate)).toEqual({
      tier: "STD",
      planName: "Plan Initié",
    });
    expect(getActivePlanBadge("taoiste", futureDate)).toEqual({
      tier: "PRO",
      planName: "Plan Taoïste",
    });
    expect(getActivePlanBadge("napoleon", futureDate)).toEqual({
      tier: "MAJOR",
      planName: "Plan Napoléon",
    });
  });

  test("une falsification dans localStorage ne peut jamais surcharger profiles.plan", () => {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("dawjang_active_plan_tier", "MAJOR");
    }
    expect(resolveUserPlanBadge(null, "gratuit").tier).toBe("STD");
    expect(resolveUserPlanBadge(null, null).tier).toBe("STD");
  });

  test("useUserRole.activePlan reconnaît taoiste, napoleon et révoque les plans expirés", () => {
    const pastDate = new Date(Date.now() - 60_000).toISOString();
    const futureDate = new Date(Date.now() + 86_400_000 * 15).toISOString();

    expect(activePlan("gratuit", null)).toBe("gratuit");
    expect(activePlan("taoiste", futureDate)).toBe("premium");
    expect(activePlan("napoleon", futureDate)).toBe("pro");
    expect(activePlan("napoleon", pastDate)).toBe("gratuit");
  });
});
