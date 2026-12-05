// supabase/functions/_shared/pricing-catalog.ts
// Miroir serveur STRICT de src/config/pricingCatalog.ts.
// Les Edge Functions (create-chariow-checkout et chariow-webhook) résolvent
// exclusivement les prix, durées, crédits et product_id Chariow depuis ce fichier.

export type ServerPaidSku =
  | "taoiste_monthly"
  | "taoiste_semester"
  | "napoleon_monthly"
  | "napoleon_semester"
  | "credits_500";

export type ServerPlanCode = "taoiste" | "napoleon" | "credits";
export type ServerBillingCycle = "monthly" | "semester" | "one_time";

export interface ServerCatalogOffer {
  sku: ServerPaidSku;
  planCode: ServerPlanCode;
  /** Compatibilité avec l'ancienne contrainte CHECK payments_plan_id_check ('premium' | 'pro') */
  legacyPlanId: "premium" | "pro";
  /** Compatibilité si l'ancienne contrainte payments_billing_cycle_check ('monthly' | 'yearly') existe encore */
  legacyBillingCycle: "monthly" | "yearly";
  name: string;
  billingCycle: ServerBillingCycle;
  amountXof: number;
  currency: "XOF";
  durationDays: number;
  creditsGranted: number;
  /** ID produit Chariow statique (prd_...) une fois synchronisé, ou null pour résolution via variable d'environnement */
  chariowProductId: string | null;
  /** Variable d'environnement Supabase contenant le prd_... si non codé dans chariowProductId */
  chariowProductEnvKey: string;
}

export const CHARIOW_DEFAULT_STORE_ID = "store_fq7gcedrdjgf";
export const CHARIOW_API_BASE_URL = "https://api.chariow.com/v1";

export const SERVER_PRICING_CATALOG: Record<ServerPaidSku, ServerCatalogOffer> = {
  taoiste_monthly: {
    sku: "taoiste_monthly",
    planCode: "taoiste",
    legacyPlanId: "premium",
    legacyBillingCycle: "monthly",
    name: "DawJang Taoïste — Mensuel",
    billingCycle: "monthly",
    amountXof: 3500,
    currency: "XOF",
    durationDays: 30,
    creditsGranted: 600,
    chariowProductId: "prd_vdwby29b",
    chariowProductEnvKey: "CHARIOW_PRODUCT_TAOISTE_MONTHLY",
  },
  taoiste_semester: {
    sku: "taoiste_semester",
    planCode: "taoiste",
    legacyPlanId: "premium",
    legacyBillingCycle: "yearly",
    name: "DawJang Taoïste — Semestriel",
    billingCycle: "semester",
    amountXof: 16500,
    currency: "XOF",
    durationDays: 180,
    creditsGranted: 4000,
    chariowProductId: "prd_gwn1d6oh",
    chariowProductEnvKey: "CHARIOW_PRODUCT_TAOISTE_SEMESTER",
  },
  napoleon_monthly: {
    sku: "napoleon_monthly",
    planCode: "napoleon",
    legacyPlanId: "pro",
    legacyBillingCycle: "monthly",
    name: "DawJang Napoléon — Mensuel",
    billingCycle: "monthly",
    amountXof: 6000,
    currency: "XOF",
    durationDays: 30,
    creditsGranted: 1800,
    chariowProductId: "prd_gwsig6zk",
    chariowProductEnvKey: "CHARIOW_PRODUCT_NAPOLEON_MONTHLY",
  },
  napoleon_semester: {
    sku: "napoleon_semester",
    planCode: "napoleon",
    legacyPlanId: "pro",
    legacyBillingCycle: "yearly",
    name: "DawJang Napoléon — Semestriel",
    billingCycle: "semester",
    amountXof: 28000,
    currency: "XOF",
    durationDays: 180,
    creditsGranted: 12000,
    chariowProductId: "prd_4buggqun",
    chariowProductEnvKey: "CHARIOW_PRODUCT_NAPOLEON_SEMESTER",
  },
  credits_500: {
    sku: "credits_500",
    planCode: "credits",
    legacyPlanId: "premium",
    legacyBillingCycle: "monthly",
    name: "Pack +500 Crédits DawJang",
    billingCycle: "one_time",
    amountXof: 2000,
    currency: "XOF",
    durationDays: 0,
    creditsGranted: 500,
    chariowProductId: "prd_b4nniyad",
    chariowProductEnvKey: "CHARIOW_PRODUCT_CREDITS_500",
  },
};

export function getServerOfferBySku(sku: unknown): ServerCatalogOffer | null {
  if (typeof sku !== "string") return null;
  if (sku in SERVER_PRICING_CATALOG) {
    return SERVER_PRICING_CATALOG[sku as ServerPaidSku];
  }
  return null;
}

export function resolveChariowProductId(
  offer: ServerCatalogOffer,
  envGet: (key: string) => string | undefined
): string | null {
  const fromEnv = envGet(offer.chariowProductEnvKey)?.trim();
  if (fromEnv) return fromEnv;
  if (offer.chariowProductId?.trim()) return offer.chariowProductId.trim();
  return null;
}

export function findServerOfferByChariowProductId(
  productId: string | null | undefined,
  envGet: (key: string) => string | undefined
): ServerCatalogOffer | null {
  const normalized = String(productId ?? "").trim();
  if (!normalized) return null;

  for (const offer of Object.values(SERVER_PRICING_CATALOG)) {
    const resolved = resolveChariowProductId(offer, envGet);
    if (resolved && resolved === normalized) {
      return offer;
    }
  }
  return null;
}
