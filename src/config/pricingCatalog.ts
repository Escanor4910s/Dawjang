// src/config/pricingCatalog.ts
// Source de vérité UNIQUE des tarifs DawJang côté frontend.
// Miroir strict de supabase/functions/_shared/pricing-catalog.ts.
// Aucune donnée de prix n'est jamais envoyée ou décidée par le client lors du paiement.

export type CatalogPlanCode = "gratuit" | "taoiste" | "napoleon" | "credits";
export type CatalogBillingCycle = "free" | "monthly" | "semester" | "one_time";
export type PaidSku =
  | "taoiste_monthly"
  | "taoiste_semester"
  | "napoleon_monthly"
  | "napoleon_semester"
  | "credits_500";
export type CatalogSku = "gratuit" | PaidSku;
export type CatalogBadgeTier = "STD" | "PRO" | "MAJOR";

export interface CatalogOffer {
  sku: CatalogSku;
  planCode: CatalogPlanCode;
  tier: CatalogBadgeTier | "CREDITS";
  name: string;
  shortName: string;
  billingCycle: CatalogBillingCycle;
  cycleLabel: string;
  amountXof: number;
  currency: "XOF";
  durationDays: number;
  creditsGranted: number;
  chariowProductId: string | null;
  chariowProductEnvKey: string | null;
  chariowCheckoutUrl: string | null;
  description: string;
}

export interface PlanDisplayCard {
  planCode: "gratuit" | "taoiste" | "napoleon";
  tier: CatalogBadgeTier;
  name: string;
  badgeTag: string;
  tagline: string;
  description: string;
  featured?: boolean;
  imperialDark?: boolean;
  monthlySku: CatalogSku;
  semesterSku: CatalogSku;
  perks: string[];
}

export interface ComparisonMatrixRow {
  feature: string;
  initie: string;
  taoiste: string;
  napoleon: string;
}

export const CHARIOW_STORE_CONFIG = {
  storeId: "store_fq7gcedrdjgf",
  storeName: "Dawjang - Chariow",
  storeUrl: "https://yausknmu.mychariow.online",
  webhookUrl: "https://vhzdbhdyytvaipkbcsvs.supabase.co/functions/v1/chariow-webhook",
} as const;

export const PRICING_CATALOG: Record<CatalogSku, CatalogOffer> = {
  gratuit: {
    sku: "gratuit",
    planCode: "gratuit",
    tier: "STD",
    name: "Plan Initié",
    shortName: "Initié",
    billingCycle: "free",
    cycleLabel: "Accès découverte",
    amountXof: 0,
    currency: "XOF",
    durationDays: 0,
    creditsGranted: 0,
    chariowProductId: null,
    chariowProductEnvKey: null,
    chariowCheckoutUrl: null,
    description:
      "Plan par défaut à l'inscription avec quotas découverte stricts pour tester l'atelier.",
  },
  taoiste_monthly: {
    sku: "taoiste_monthly",
    planCode: "taoiste",
    tier: "PRO",
    name: "DawJang Taoïste — Mensuel",
    shortName: "Plan Taoïste",
    billingCycle: "monthly",
    cycleLabel: "30 jours",
    amountXof: 3500,
    currency: "XOF",
    durationDays: 30,
    creditsGranted: 600,
    chariowProductId: "prd_vdwby29b",
    chariowProductEnvKey: "CHARIOW_PRODUCT_TAOISTE_MONTHLY",
    chariowCheckoutUrl: "https://yausknmu.mychariow.online/prd_vdwby29b",
    description: "Abonnement principal 30 jours avec +600 crédits IA et outils QCM complets.",
  },
  taoiste_semester: {
    sku: "taoiste_semester",
    planCode: "taoiste",
    tier: "PRO",
    name: "DawJang Taoïste — Semestriel",
    shortName: "Plan Taoïste",
    billingCycle: "semester",
    cycleLabel: "180 jours (6 mois)",
    amountXof: 16500,
    currency: "XOF",
    durationDays: 180,
    creditsGranted: 4000,
    chariowProductId: "prd_gwn1d6oh",
    chariowProductEnvKey: "CHARIOW_PRODUCT_TAOISTE_SEMESTER",
    chariowCheckoutUrl: "https://yausknmu.mychariow.online/prd_gwn1d6oh",
    description: "Engagement semestre complet (180 jours) avec +4 000 crédits IA et tarif remisé.",
  },
  napoleon_monthly: {
    sku: "napoleon_monthly",
    planCode: "napoleon",
    tier: "MAJOR",
    name: "DawJang Napoléon — Mensuel",
    shortName: "Plan Napoléon",
    billingCycle: "monthly",
    cycleLabel: "30 jours",
    amountXof: 6000,
    currency: "XOF",
    durationDays: 30,
    creditsGranted: 1800,
    chariowProductId: "prd_gwsig6zk",
    chariowProductEnvKey: "CHARIOW_PRODUCT_NAPOLEON_MONTHLY",
    chariowCheckoutUrl: "https://yausknmu.mychariow.online/prd_gwsig6zk",
    description:
      "Offre concours supérieure 30 jours : +1 800 crédits IA et priorité Sonnet 4.6 / Examen Blanc.",
  },
  napoleon_semester: {
    sku: "napoleon_semester",
    planCode: "napoleon",
    tier: "MAJOR",
    name: "DawJang Napoléon — Semestriel",
    shortName: "Plan Napoléon",
    billingCycle: "semester",
    cycleLabel: "180 jours (6 mois)",
    amountXof: 28000,
    currency: "XOF",
    durationDays: 180,
    creditsGranted: 12000,
    chariowProductId: "prd_4buggqun",
    chariowProductEnvKey: "CHARIOW_PRODUCT_NAPOLEON_SEMESTER",
    chariowCheckoutUrl: "https://yausknmu.mychariow.online/prd_4buggqun",
    description:
      "Offre concours semestre complet : 180 jours, +12 000 crédits IA et priorité Sonnet 4.6.",
  },
  credits_500: {
    sku: "credits_500",
    planCode: "credits",
    tier: "CREDITS",
    name: "Pack +500 Crédits DawJang",
    shortName: "Recharge +500 Crédits",
    billingCycle: "one_time",
    cycleLabel: "Recharge ponctuelle",
    amountXof: 2000,
    currency: "XOF",
    durationDays: 0,
    creditsGranted: 500,
    chariowProductId: "prd_b4nniyad",
    chariowProductEnvKey: "CHARIOW_PRODUCT_CREDITS_500",
    chariowCheckoutUrl: "https://yausknmu.mychariow.online/prd_b4nniyad",
    description: "Recharge ponctuelle de +500 crédits IA sans modifier votre plan ni votre échéance.",
  },
};

export const PRICING_PLAN_CARDS: PlanDisplayCard[] = [
  {
    planCode: "gratuit",
    tier: "STD",
    name: "Plan Initié",
    badgeTag: "STD · DÉCOUVERTE",
    tagline: "Pour découvrir le studio",
    description:
      "Plan par défaut à l'inscription : structurez vos premiers cours et testez le studio sans carte bancaire.",
    monthlySku: "gratuit",
    semesterSku: "gratuit",
    perks: [
      "Emblème Boussole (STD) sur votre profil",
      "Quotas découverte quotidiens (5 QCM IA / jour · 1 synthèse / jour)",
      "Importation unitaire de polycopiés dans la Bibliothèque",
      "Constructeur manuel de QCM et suivi d'expérience LV.",
      "Sans engagement et sans frais cachés",
    ],
  },
  {
    planCode: "taoiste",
    tier: "PRO",
    name: "Plan Taoïste",
    badgeTag: "PRO · ABONNEMENT PRINCIPAL",
    tagline: "Maîtrise complète du semestre",
    description:
      "L'équilibre idéal pour réviser chaque module avec l'IA, les flashcards FSRS, l'arène des duels et les annales.",
    featured: true,
    monthlySku: "taoiste_monthly",
    semesterSku: "taoiste_semester",
    perks: [
      "Emblème Diamant Terracotta (PRO) sur votre profil",
      "+600 crédits IA / mois ou +4 000 crédits sur le forfait semestriel",
      "Constructeur QCM IA sur les 6 formats docimologiques officiels",
      "Flashcards FSRS, Mode Examen, ECOS, Planning & Duels débloqués",
      "Synthèses structurées par objectifs & Professeur MOR 24h/24",
    ],
  },
  {
    planCode: "napoleon",
    tier: "MAJOR",
    name: "Plan Napoléon",
    badgeTag: "MAJOR · CONCOURS & INTERNAT",
    tagline: "Capacité maximale & priorité Sonnet 4.6",
    description:
      "Conçu pour les préparations intensives d'examens blancs, d'annales multi-années et de concours d'Internat.",
    imperialDark: true,
    monthlySku: "napoleon_monthly",
    semesterSku: "napoleon_semester",
    perks: [
      "Sceau Étoile Impériale (MAJOR) sur profil et Carte Membre",
      "+1 800 crédits IA / mois ou +12 000 crédits sur le forfait semestriel",
      "Priorité sur le moteur Sonnet 4.6 & Examens Blancs complets",
      "OCR Vision multi-pages & audit d'annales haute capacité",
      "Toutes les fonctionnalités du Plan Taoïste incluses sans restriction",
    ],
  },
];

export const CREDIT_PACK_OFFER: CatalogOffer = PRICING_CATALOG.credits_500;

export const COMPARISON_MATRIX_ROWS: ComparisonMatrixRow[] = [
  {
    feature: "Emblème de profil & Carte Membre",
    initie: "Boussole (STD)",
    taoiste: "Diamant (PRO)",
    napoleon: "Étoile Impériale (MAJOR)",
  },
  {
    feature: "Tarif Mensuel (30 jours)",
    initie: "0 FCFA",
    taoiste: "3 500 FCFA",
    napoleon: "6 000 FCFA",
  },
  {
    feature: "Tarif Semestriel (180 jours)",
    initie: "0 FCFA",
    taoiste: "16 500 FCFA",
    napoleon: "28 000 FCFA",
  },
  {
    feature: "Crédits IA inclus (Mensuel / Semestriel)",
    initie: "Quotas découverte",
    taoiste: "600 / 4 000 crédits",
    napoleon: "1 800 / 12 000 crédits",
  },
  {
    feature: "Flashcards FSRS, Mode Examen, Duels & ECOS",
    initie: "Verrouillé",
    taoiste: "Accès complet",
    napoleon: "Accès complet",
  },
  {
    feature: "Priorité Sonnet 4.6 & Examen Blanc intensif",
    initie: "—",
    taoiste: "Standard",
    napoleon: "Prioritaire",
  },
  {
    feature: "Paiement sécurisé Wave / Orange Money / Carte",
    initie: "Aucun paiement",
    taoiste: "Via Chariow (PCI-DSS)",
    napoleon: "Via Chariow (PCI-DSS)",
  },
];

export function formatXof(amount: number): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  return `${safe.toLocaleString("fr-FR").replace(/\u202f/g, " ")} FCFA`;
}

export function isPaidSku(value: string | null | undefined): value is PaidSku {
  if (!value) return false;
  return (
    value === "taoiste_monthly" ||
    value === "taoiste_semester" ||
    value === "napoleon_monthly" ||
    value === "napoleon_semester" ||
    value === "credits_500"
  );
}

export function getCatalogOfferBySku(sku: string | null | undefined): CatalogOffer | null {
  if (!sku) return null;
  if (sku in PRICING_CATALOG) {
    return PRICING_CATALOG[sku as CatalogSku];
  }
  return null;
}

export function getPaidCatalogOffers(): CatalogOffer[] {
  return [
    PRICING_CATALOG.taoiste_monthly,
    PRICING_CATALOG.taoiste_semester,
    PRICING_CATALOG.napoleon_monthly,
    PRICING_CATALOG.napoleon_semester,
    PRICING_CATALOG.credits_500,
  ];
}

export function computeSemesterSavings(planCode: "taoiste" | "napoleon"): {
  sixMonthsAtMonthlyXof: number;
  semesterPriceXof: number;
  savedXof: number;
  discountPercent: number;
  monthlyEquivalentXof: number;
} {
  const monthly =
    planCode === "taoiste"
      ? PRICING_CATALOG.taoiste_monthly
      : PRICING_CATALOG.napoleon_monthly;
  const semester =
    planCode === "taoiste"
      ? PRICING_CATALOG.taoiste_semester
      : PRICING_CATALOG.napoleon_semester;

  const sixMonthsAtMonthlyXof = monthly.amountXof * 6;
  const savedXof = Math.max(0, sixMonthsAtMonthlyXof - semester.amountXof);
  const discountPercent =
    sixMonthsAtMonthlyXof > 0
      ? Math.round((savedXof / sixMonthsAtMonthlyXof) * 100)
      : 0;

  return {
    sixMonthsAtMonthlyXof,
    semesterPriceXof: semester.amountXof,
    savedXof,
    discountPercent,
    monthlyEquivalentXof: Math.round(semester.amountXof / 6),
  };
}

export function getMaxSemesterDiscountPercent(): number {
  return Math.max(
    computeSemesterSavings("taoiste").discountPercent,
    computeSemesterSavings("napoleon").discountPercent
  );
}

export function formatPlanDisplayName(planCode: string | null | undefined): string {
  const normalized = String(planCode ?? "").trim().toLowerCase();
  if (normalized === "napoleon" || normalized === "major") return "Plan Napoléon";
  if (normalized === "taoiste" || normalized === "pro" || normalized === "premium") {
    return "Plan Taoïste";
  }
  if (normalized === "credits") return "Recharge Crédits IA";
  return "Plan Initié";
}
