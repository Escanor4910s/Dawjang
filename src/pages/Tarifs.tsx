import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Coins,
  CreditCard,
  Layers,
  Menu,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import "@/styles/landing.css";
import { supabase } from "@/integrations/supabase/client";
import { ChariowCheckoutModal } from "@/components/checkout/ChariowCheckoutModal";
import {
  PlanTierIconBadge,
  getActivePlanBadge,
  type PlanBadgeTier,
} from "@/components/UserAvatar";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { DesktopCursorReticle } from "@/components/landing/LandingMotionPrimitives";
import { PricingPrismCanvas } from "@/components/pricing/PricingPrismCanvas";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/components/ThemeProvider";
import {
  PRICING_CATALOG,
  computeSemesterSavings,
  formatXof,
  getMaxSemesterDiscountPercent,
  isPaidSku,
  type CatalogSku,
  type PaidSku,
} from "@/config/pricingCatalog";

type BillingMode = "monthly" | "semester";
type TierCode = "gratuit" | "taoiste" | "napoleon";

interface TierPerk {
  lead: string;
  detail: string;
}

interface TierDefinition {
  code: TierCode;
  indexLabel: string;
  badgeTier: PlanBadgeTier;
  name: string;
  headerBand: string;
  subtitle: string;
  monthlySku: CatalogSku;
  semesterSku: CatalogSku;
  variant: "atelier" | "recommended" | "sovereign";
  ctaLabel: string;
  perks: TierPerk[];
}

interface MatrixRow {
  id: string;
  category: string;
  feature: string;
  gratuit: string;
  taoiste: string;
  napoleon: string;
  identical?: boolean;
}

const TIER_DEFINITIONS: TierDefinition[] = [
  {
    code: "gratuit",
    indexLabel: "01",
    badgeTier: "STD",
    name: "Initié",
    headerBand: "ACCÈS DÉCOUVERTE",
    subtitle: "Explorez l'atelier sur vos premiers polycopiés sans engagement.",
    monthlySku: "gratuit",
    semesterSku: "gratuit",
    variant: "atelier",
    ctaLabel: "Démarrer gratuitement",
    perks: [
      {
        lead: "Import découverte de vos supports",
        detail: "Testez vos PDF et photos de cours directement dans le studio.",
      },
      {
        lead: "Premiers QCM & Flashcards FSRS",
        detail: "Découvrez le moteur de mémorisation espacée à votre rythme.",
      },
      {
        lead: "Planning & suivi de maîtrise",
        detail: "Visualisez vos chapitres consolidés et ceux à revoir.",
      },
      {
        lead: "Synchronisation cloud gratuite",
        detail: "Retrouvez votre travail sur ordinateur comme sur mobile.",
      },
    ],
  },
  {
    code: "taoiste",
    indexLabel: "02",
    badgeTier: "PRO",
    name: "Taoïste",
    headerBand: "RECOMMANDÉ · LE PLUS CHOISI",
    subtitle: "L'équilibre parfait pour tenir le rythme sur tout le semestre.",
    monthlySku: "taoiste_monthly",
    semesterSku: "taoiste_semester",
    variant: "recommended",
    ctaLabel: "Activer Taoïste",
    perks: [
      {
        lead: "Volume IA calibré pour la faculté",
        detail: "600 crédits sur 30 jours ou 4 000 crédits sur 180 jours.",
      },
      {
        lead: "Tous les modes d'entraînement",
        detail: "QCM illimités, Mode Examen chrono, Textes à trous & FSRS.",
      },
      {
        lead: "Synthèses & fiches structurées",
        detail: "Condensez des cours denses en fiches hiérarchisées claires.",
      },
      {
        lead: "Duels & ciblage des lacunes",
        detail: "Repérez vos notions fragiles avant le jour de l'épreuve.",
      },
      {
        lead: "Paiement local instantané",
        detail: "Wave, Orange Money, Free Money ou Carte — zéro prélèvement auto.",
      },
    ],
  },
  {
    code: "napoleon",
    indexLabel: "03",
    badgeTier: "MAJOR",
    name: "Napoléon",
    headerBand: "MAJOR DE PROMOTION",
    subtitle: "Puissance maximale pour concours, médecine et partiels lourds.",
    monthlySku: "napoleon_monthly",
    semesterSku: "napoleon_semester",
    variant: "sovereign",
    ctaLabel: "Passer en Napoléon",
    perks: [
      {
        lead: "Capacité IA étendue haute intensité",
        detail: "1 800 crédits sur 30 jours ou 12 000 crédits sur 180 jours.",
      },
      {
        lead: "Traitement prioritaire grands dossiers",
        detail: "File serveur dédiée pour les polycopiés volumineux et annales.",
      },
      {
        lead: "Examens blancs longs corrigés",
        detail: "Corrections détaillées notion par notion en conditions réelles.",
      },
      {
        lead: "Exports de fiches & banque enrichie",
        detail: "Préparez vos révisions finales sans aucune limite de format.",
      },
      {
        lead: "Support prioritaire direct",
        detail: "Accompagnement rapide et renouvellement sans interruption.",
      },
    ],
  },
];

const MATRIX_ROWS: MatrixRow[] = [
  {
    id: "credits-m",
    category: "Capacité IA",
    feature: "Crédits IA inclus (cycle mensuel 30 j)",
    gratuit: "Quotas découverte",
    taoiste: "600 crédits",
    napoleon: "1 800 crédits",
  },
  {
    id: "credits-s",
    category: "Capacité IA",
    feature: "Crédits IA inclus (cycle semestriel 180 j)",
    gratuit: "—",
    taoiste: "4 000 crédits",
    napoleon: "12 000 crédits",
  },
  {
    id: "import",
    category: "Studio de cours",
    feature: "Import PDF, Word, captures et notes manuscrites",
    gratuit: "Limité",
    taoiste: "Complet",
    napoleon: "Prioritaire + dossiers lourds",
  },
  {
    id: "formats",
    category: "Entraînement",
    feature: "QCM, Flashcards FSRS, Textes à trous & Mode Examen",
    gratuit: "Découverte",
    taoiste: "Complet",
    napoleon: "Complet + Examens blancs longs",
  },
  {
    id: "synthese",
    category: "Synthèse",
    feature: "Fiches structurées, schémas et résumés haute densité",
    gratuit: "Basique",
    taoiste: "Avancé",
    napoleon: "Analyse approfondie prioritaire",
  },
  {
    id: "priority",
    category: "Performance",
    feature: "Vitesse de traitement et file d'attente serveur",
    gratuit: "Standard",
    taoiste: "Rapide",
    napoleon: "Prioritaire dédiée",
  },
  {
    id: "duels",
    category: "Progression",
    feature: "Planning adaptatif, Duels et statistiques de rétention",
    gratuit: "Inclus",
    taoiste: "Inclus",
    napoleon: "Inclus",
    identical: true,
  },
  {
    id: "payment",
    category: "Facturation",
    feature: "Wave, Orange Money, Free Money & Carte via Chariow",
    gratuit: "Aucun paiement",
    taoiste: "Activation instantanée",
    napoleon: "Activation instantanée",
  },
];

const CREDIT_ESTIMATES = [
  {
    id: "qcm",
    label: "Séries QCM",
    metric: "~100",
    unit: "séries générées",
    detail:
      "Enchaînez des entraînements ciblés sur vos chapitres sensibles la semaine des contrôles.",
  },
  {
    id: "syntheses",
    label: "Synthèses & Fiches",
    metric: "~25",
    unit: "cours condensés",
    detail:
      "Transformez des polycopiés de 30 à 60 pages en fiches structurées prêtes à mémoriser.",
  },
  {
    id: "examens",
    label: "Examens blancs",
    metric: "~10",
    unit: "épreuves complètes",
    detail:
      "Simulez les conditions réelles d'un partiel chronométré avec correction détaillée.",
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "Quels moyens de paiement sont acceptés ?",
    a: "Les règlements passent par Chariow (certifié PCI-DSS). Vous pouvez régler en quelques secondes via Wave, Orange Money, Free Money ou carte bancaire Visa/Mastercard, directement en FCFA.",
  },
  {
    q: "Y a-t-il un prélèvement automatique caché à la fin du mois ?",
    a: "Jamais. Chaque achat crédite exactement 30 jours (Mensuel) ou 180 jours (Semestriel) sur votre compte. À l'échéance, vous choisissez librement de renouveler ou non.",
  },
  {
    q: "Comment fonctionne la recharge de +500 crédits IA ?",
    a: "Les crédits additionnels s'ajoutent immédiatement à votre solde dès validation du paiement, sans modifier votre formule actuelle. Idéal pour un pic de révisions avant les partiels.",
  },
  {
    q: "Puis-je passer de Taoïste à Napoléon en cours de semestre ?",
    a: "Oui, à tout moment depuis cette page ou votre espace Abonnement. Votre nouvelle capacité et vos crédits sont activés instantanément après confirmation.",
  },
  {
    q: "Mes cours et flashcards restent-ils synchronisés sur mobile ?",
    a: "Oui. Votre bibliothèque, vos séries QCM et vos intervalles FSRS sont synchronisés en temps réel entre ordinateur, tablette et téléphone.",
  },
];

const NEO_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Character-by-character split-flap mechanical odometer for FCFA prices.
 * Every digit flips vertically with staggered spring physics when switching billing cycles.
 */
const NeoMechanicalPrice: React.FC<{
  amountXof: number;
  inkClass: string;
  currencyClass: string;
}> = ({ amountXof, inkClass, currencyClass }) => {
  const formatted =
    amountXof === 0
      ? "0"
      : amountXof.toLocaleString("fr-FR").replace(/\u202f/g, " ");
  const chars = formatted.split("");

  return (
    <div
      className="inline-flex items-baseline gap-2"
      aria-label={`${formatted} FCFA`}
    >
      <div
        className={`nb-display inline-flex items-baseline tabular-nums text-[44px] sm:text-[50px] leading-none ${inkClass}`}
      >
        {chars.map((char, idx) => (
          <span
            key={`${idx}-${chars.length}`}
            className={`relative inline-block overflow-hidden align-bottom ${
              char === " " ? "w-[0.26em]" : "min-w-[0.58em]"
            }`}
            style={{ height: "1.06em" }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={`${idx}-${char}`}
                initial={{ y: "92%", opacity: 0, rotateX: -55 }}
                animate={{ y: "0%", opacity: 1, rotateX: 0 }}
                exit={{ y: "-92%", opacity: 0, rotateX: 55 }}
                transition={{
                  duration: 0.38,
                  delay: idx * 0.032,
                  ease: NEO_EASE,
                }}
                className="inline-block"
              >
                {char === " " ? "\u00A0" : char}
              </motion.span>
            </AnimatePresence>
          </span>
        ))}
      </div>
      <span
        className={`nb-mono text-[13px] font-bold uppercase tracking-[0.12em] ${currencyClass}`}
      >
        FCFA
      </span>
    </div>
  );
};

/**
 * Kinetic rolling-arrow icon used inside tactile Neo CTA buttons.
 */
const KineticArrow: React.FC = () => (
  <span
    aria-hidden="true"
    className="relative inline-flex h-4 w-4 shrink-0 overflow-hidden"
  >
    <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-out group-hover/cta:translate-x-5" />
    <ArrowRight className="absolute inset-0 h-4 w-4 -translate-x-5 transition-transform duration-300 ease-out group-hover/cta:translate-x-0" />
  </span>
);

interface NeoPlanCardProps {
  tier: TierDefinition;
  billing: BillingMode;
  isDark: boolean;
  isActivePlan: boolean;
  hoveredTier: TierCode | null;
  onHoverChange: (code: TierCode | null) => void;
  onSelect: (tier: TierDefinition) => void;
}

const NeoPlanCard: React.FC<NeoPlanCardProps> = ({
  tier,
  billing,
  isDark,
  isActivePlan,
  hoveredTier,
  onHoverChange,
  onSelect,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [pointerInside, setPointerInside] = useState(false);

  const sku = billing === "semester" ? tier.semesterSku : tier.monthlySku;
  const offer = PRICING_CATALOG[sku];
  const isFree = tier.code === "gratuit";
  const isRecommended = tier.variant === "recommended";
  const isSovereign = tier.variant === "sovereign";

  const isThisHovered = hoveredTier === tier.code;
  const isAnotherHovered = hoveredTier !== null && hoveredTier !== tier.code;

  const savings =
    tier.code === "taoiste" || tier.code === "napoleon"
      ? computeSemesterSavings(tier.code)
      : null;

  const creditGaugePct = useMemo(() => {
    if (isFree) return 16;
    if (tier.code === "taoiste") return billing === "semester" ? 72 : 34;
    return billing === "semester" ? 100 : 54;
  }, [billing, isFree, tier.code]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const el = cardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      el.style.setProperty("--my", `${e.clientY - rect.top}px`);
    },
    []
  );

  // Neo structural color architecture
  const cardSurfaceClass = isSovereign
    ? "bg-[#1B1429] text-[#FAF6EC] border-[#1B1429] dark:border-[#FAF6EC]/70"
    : isRecommended
      ? "bg-[var(--nb-surface)] text-[var(--nb-ink)] border-[var(--nb-border)]"
      : "bg-[var(--nb-surface)] text-[var(--nb-ink)] border-[var(--nb-border)]";

  const shadowValue = useMemo(() => {
    if (isRecommended) {
      return isThisHovered
        ? "10px 10px 0px #6D4AFF"
        : "7px 7px 0px #6D4AFF";
    }
    if (isSovereign) {
      return isThisHovered
        ? "10px 10px 0px #F2644E"
        : "6px 6px 0px #F2644E";
    }
    if (isDark) {
      return isThisHovered
        ? "8px 8px 0px #D9FB52"
        : "4px 4px 0px rgba(247,244,236,0.38)";
    }
    return isThisHovered
      ? "8px 8px 0px #1B1429"
      : "4px 4px 0px #1B1429";
  }, [isDark, isRecommended, isSovereign, isThisHovered]);

  const sheenTint = isSovereign
    ? "rgba(217, 251, 82, 0.1)"
    : isRecommended
      ? isDark
        ? "rgba(133, 102, 255, 0.16)"
        : "rgba(109, 74, 255, 0.08)"
      : isDark
        ? "rgba(217, 251, 82, 0.07)"
        : "rgba(27, 20, 41, 0.045)";

  const headerBandClass = isRecommended
    ? "bg-[#D9FB52] text-[#17131F] border-b-[1.5px] border-[#1B1429]"
    : isSovereign
      ? "bg-[#F2644E] text-[#17131F] border-b-[1.5px] border-[#1B1429]"
      : "bg-[var(--nb-surface-alt)] text-[var(--nb-ink-muted)] border-b-[1.5px] border-[var(--nb-border)]";

  const ctaButtonClass = isRecommended
    ? "nb-btn-primary w-full justify-between"
    : isSovereign
      ? "nb-btn-lime w-full justify-between"
      : "nb-btn-secondary w-full justify-between";

  return (
    <motion.article
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerEnter={() => {
        setPointerInside(true);
        onHoverChange(tier.code);
      }}
      onPointerLeave={() => {
        setPointerInside(false);
        onHoverChange(null);
      }}
      onFocus={() => onHoverChange(tier.code)}
      onBlur={() => onHoverChange(null)}
      initial={{ opacity: 0, y: 24 }}
      animate={{
        opacity: isAnotherHovered ? 0.86 : 1,
        y: isRecommended
          ? isThisHovered
            ? -18
            : -12
          : isThisHovered
            ? -6
            : 0,
      }}
      transition={{ duration: 0.34, ease: NEO_EASE }}
      style={{ boxShadow: shadowValue }}
      className={`relative flex flex-col justify-between overflow-hidden rounded-[18px] border-[1.5px] transition-[box-shadow,border-color] duration-200 ${cardSurfaceClass}`}
    >
      {/* Pointer-tracked subtle kinetic sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        style={{
          opacity: pointerInside ? 1 : 0,
          background: `radial-gradient(340px circle at var(--mx, 50%) var(--my, 15%), ${sheenTint}, transparent 68%)`,
        }}
      />

      {/* Integrated Structural Neo Header Band (zero floating pills) */}
      <div
        className={`relative z-10 flex items-center justify-between px-6 py-3 ${headerBandClass}`}
      >
        <div className="flex items-center gap-2.5">
          <span className="nb-mono text-[11px] font-extrabold tracking-[0.14em] opacity-75">
            {tier.indexLabel}
          </span>
          <span className="nb-mono text-[11px] font-extrabold uppercase tracking-[0.13em]">
            {tier.headerBand}
          </span>
        </div>
        {isActivePlan ? (
          <span className="nb-mono rounded-[6px] border border-current px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.1em]">
            Plan actif
          </span>
        ) : (
          <PlanTierIconBadge tier={tier.badgeTier} size="xs" />
        )}
      </div>

      {/* Main Card Content */}
      <div className="relative z-10 flex flex-1 flex-col justify-between p-6 sm:p-7">
        <div>
          {/* Plan Title & Pitch */}
          <div className="flex items-baseline justify-between gap-3">
            <h2
              className={`nb-display text-[30px] sm:text-[34px] leading-none ${
                isSovereign ? "text-[#FAF6EC]" : "text-[var(--nb-ink)]"
              }`}
            >
              {tier.name}
            </h2>
            {billing === "semester" && savings && savings.savedXof > 0 && (
              <motion.span
                key={`save-${tier.code}-${billing}`}
                initial={{ scale: 0.8, opacity: 0, rotate: -6 }}
                animate={{ scale: 1, opacity: 1, rotate: -2 }}
                transition={{ type: "spring", stiffness: 460, damping: 24 }}
                className="nb-mono inline-flex items-center rounded-[7px] border-[1.5px] border-[#1B1429] bg-[#D9FB52] px-2.5 py-1 text-[11px] font-extrabold text-[#17131F]"
              >
                -{savings.discountPercent} %
              </motion.span>
            )}
          </div>

          <p
            className={`mt-2.5 text-[14.5px] leading-relaxed ${
              isSovereign ? "text-[#BEB4D2]" : "text-[var(--nb-ink-muted)]"
            }`}
          >
            {tier.subtitle}
          </p>

          {/* Price Theater Block */}
          <div
            className={`mt-6 rounded-[14px] border-[1.5px] p-4 sm:p-5 ${
              isSovereign
                ? "border-[#FAF6EC]/18 bg-[#261D38]"
                : isRecommended
                  ? "border-[var(--nb-border)] bg-[var(--nb-lavender)]"
                  : "border-[var(--nb-border-soft)] bg-[var(--nb-surface-alt)]"
            }`}
          >
            {/* Crossed-out 6-month anchor when Semester is active */}
            <div className="min-h-[20px]">
              <AnimatePresence mode="wait">
                {billing === "semester" && savings && savings.savedXof > 0 ? (
                  <motion.div
                    key="anchor-strike"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: NEO_EASE }}
                    className="flex items-center justify-between gap-2 text-[12px]"
                  >
                    <span
                      className={`nb-mono line-through opacity-65 ${
                        isSovereign ? "text-[#BEB4D2]" : "text-[var(--nb-ink-muted)]"
                      }`}
                    >
                      {formatXof(savings.sixMonthsAtMonthlyXof)}
                    </span>
                    <span
                      className={`nb-mono font-bold ${
                        isSovereign
                          ? "text-[#D9FB52]"
                          : "text-[#6D4AFF] dark:text-[#D9FB52]"
                      }`}
                    >
                      Économisez {formatXof(savings.savedXof)}
                    </span>
                  </motion.div>
                ) : (
                  <motion.div
                    key="cycle-caption"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className={`nb-mono text-[11px] font-bold uppercase tracking-[0.12em] ${
                      isSovereign ? "text-[#BEB4D2]" : "text-[var(--nb-ink-muted)]"
                    }`}
                  >
                    {isFree ? "Gratuit à vie" : "Paiement ponctuel · 30 jours"}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="mt-2">
              <NeoMechanicalPrice
                amountXof={offer.amountXof}
                inkClass={isSovereign ? "text-[#FAF6EC]" : "text-[var(--nb-ink)]"}
                currencyClass={
                  isSovereign ? "text-[#D9FB52]" : "text-[var(--nb-ink-muted)]"
                }
              />
            </div>

            {/* Animated Credits Capacity Bar */}
            <div className="mt-4 pt-3.5 border-t border-current/12">
              <div className="flex items-center justify-between gap-2 text-[12.5px]">
                <span
                  className={`inline-flex items-center gap-1.5 font-bold ${
                    isSovereign
                      ? "text-[#D9FB52]"
                      : isRecommended
                        ? "text-[#6D4AFF] dark:text-[#D9FB52]"
                        : "text-[var(--nb-ink)]"
                  }`}
                >
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  {offer.creditsGranted > 0
                    ? `+${offer.creditsGranted
                        .toLocaleString("fr-FR")
                        .replace(/\u202f/g, " ")} crédits IA`
                    : "Quotas découverte"}
                </span>
                <span
                  className={`nb-mono text-[11px] font-semibold ${
                    isSovereign ? "text-[#BEB4D2]" : "text-[var(--nb-ink-muted)]"
                  }`}
                >
                  {isFree
                    ? "Sans carte"
                    : billing === "semester" && savings
                      ? `~${formatXof(savings.monthlyEquivalentXof)}/mois`
                      : "30 jours d'accès"}
                </span>
              </div>

              <div
                aria-hidden="true"
                className={`mt-2 h-2 w-full overflow-hidden rounded-full border ${
                  isSovereign
                    ? "border-[#FAF6EC]/25 bg-[#120E1B]"
                    : "border-[var(--nb-border)] bg-[var(--nb-surface)]"
                }`}
              >
                <motion.div
                  initial={false}
                  animate={{ width: `${creditGaugePct}%` }}
                  transition={{ duration: 0.48, ease: NEO_EASE }}
                  className={`h-full rounded-full ${
                    isSovereign
                      ? "bg-[#D9FB52]"
                      : isRecommended
                        ? "bg-[#6D4AFF] dark:bg-[#D9FB52]"
                        : "bg-[var(--nb-ink-muted)]"
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Elevated Two-Layer Scannable Perks */}
          <ul className="mt-6 space-y-3.5">
            {tier.perks.map((perk) => (
              <li
                key={perk.lead}
                className="group/perk flex items-start gap-3"
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border-[1.5px] transition-transform duration-200 group-hover/perk:scale-110 group-hover/perk:-rotate-6 ${
                    isSovereign
                      ? "border-[#D9FB52] bg-[#D9FB52] text-[#17131F]"
                      : isRecommended
                        ? "border-[#1B1429] bg-[#6D4AFF] text-white dark:border-[#D9FB52] dark:bg-[#D9FB52] dark:text-[#17131F]"
                        : "border-[var(--nb-border)] bg-[var(--nb-surface-alt)] text-[var(--nb-ink)]"
                  }`}
                >
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
                <div className="min-w-0">
                  <div
                    className={`text-[14px] font-bold leading-snug ${
                      isSovereign ? "text-[#FAF6EC]" : "text-[var(--nb-ink)]"
                    }`}
                  >
                    {perk.lead}
                  </div>
                  <div
                    className={`mt-0.5 text-[12.5px] leading-snug ${
                      isSovereign
                        ? "text-[#BEB4D2]"
                        : "text-[var(--nb-ink-muted)]"
                    }`}
                  >
                    {perk.detail}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Tactile Neo CTA */}
        <div className="mt-8 pt-2">
          <button
            type="button"
            onClick={() => onSelect(tier)}
            className={`group/cta ${ctaButtonClass}`}
          >
            <span>
              {isActivePlan && !isFree
                ? `Prolonger ${tier.name}`
                : tier.ctaLabel}
            </span>
            <KineticArrow />
          </button>

          <p
            className={`mt-3 text-center text-[12px] font-medium ${
              isSovereign ? "text-[#BEB4D2]" : "text-[var(--nb-ink-muted)]"
            }`}
          >
            {isFree
              ? "Prêt en 30 secondes · aucune carte bancaire"
              : "Activation immédiate après validation Chariow"}
          </p>
        </div>
      </div>
    </motion.article>
  );
};

export default function Tarifs() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { resolvedMode } = useTheme();
  const isDark = resolvedMode === "dark";

  const [billing, setBilling] = useState<BillingMode>("semester");
  const [hoveredTier, setHoveredTier] = useState<TierCode | null>(null);
  const [mobileTier, setMobileTier] = useState<TierCode>("taoiste");
  const [mobileMatrixTier, setMobileMatrixTier] = useState<TierCode>("taoiste");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [showDiffsOnly, setShowDiffsOnly] = useState(false);
  const [activeCreditTab, setActiveCreditTab] =
    useState<(typeof CREDIT_ESTIMATES)[number]["id"]>("qcm");
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Real auth & plan state
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userPlanBadge, setUserPlanBadge] = useState<PlanBadgeTier>(
    () => getActivePlanBadge().tier
  );
  const [currentPlanCode, setCurrentPlanCode] = useState<string | null>(null);
  const [currentExpiresAt, setCurrentExpiresAt] = useState<string | null>(null);

  // Chariow Checkout modal
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [selectedSku, setSelectedSku] = useState<PaidSku | null>(null);

  // Touch swipe tracking for mobile tier deck
  const swipeStartX = useRef<number | null>(null);

  const maxDiscount = useMemo(() => getMaxSemesterDiscountPercent(), []);
  const maxSavingsXof = useMemo(
    () => computeSemesterSavings("napoleon").savedXof,
    []
  );
  const creditsOffer = PRICING_CATALOG.credits_500;

  useEffect(() => {
    let active = true;

    const loadSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active) return;

      const user = session?.user ?? null;
      setIsSignedIn(Boolean(user));
      setUserEmail(user?.email ?? null);
      setUserPlanBadge(getActivePlanBadge().tier);

      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("plan, plan_expires_at")
          .eq("id", user.id)
          .maybeSingle();

        if (active && profile) {
          setCurrentPlanCode(profile.plan ?? null);
          setCurrentExpiresAt(profile.plan_expires_at ?? null);
        }
      }
    };

    void loadSession();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const user = session?.user ?? null;
        setIsSignedIn(Boolean(user));
        setUserEmail(user?.email ?? null);
        setUserPlanBadge(getActivePlanBadge().tier);
        if (!user) {
          setCurrentPlanCode(null);
          setCurrentExpiresAt(null);
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Auto-open Chariow checkout if redirected back from /auth?next=/tarifs&sku=...
  useEffect(() => {
    const skuParam = searchParams.get("sku");
    if (!skuParam || !isPaidSku(skuParam)) return;
    if (!isSignedIn) return;

    setSelectedSku(skuParam);
    setCheckoutOpen(true);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("sku");
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, isSignedIn, setSearchParams]);

  const handleSelectPaidSku = useCallback(
    (sku: PaidSku) => {
      if (!isSignedIn) {
        navigate(
          `/auth?mode=signup&next=${encodeURIComponent(
            `/tarifs?sku=${sku}`
          )}&sku=${encodeURIComponent(sku)}`
        );
        return;
      }
      setSelectedSku(sku);
      setCheckoutOpen(true);
    },
    [isSignedIn, navigate]
  );

  const handleSelectTier = useCallback(
    (tier: TierDefinition) => {
      if (tier.code === "gratuit") {
        navigate(isSignedIn ? "/dashboard" : "/auth?mode=signup");
        return;
      }
      const sku = (
        billing === "semester" ? tier.semesterSku : tier.monthlySku
      ) as PaidSku;
      handleSelectPaidSku(sku);
    },
    [billing, handleSelectPaidSku, isSignedIn, navigate]
  );

  const normalizedActiveTier: TierCode | null = useMemo(() => {
    const raw = String(currentPlanCode ?? "").toLowerCase();
    if (raw === "napoleon" || raw === "major" || userPlanBadge === "MAJOR") {
      return isSignedIn ? "napoleon" : null;
    }
    if (raw === "taoiste" || raw === "pro" || userPlanBadge === "PRO") {
      return isSignedIn ? "taoiste" : null;
    }
    return isSignedIn ? "gratuit" : null;
  }, [currentPlanCode, isSignedIn, userPlanBadge]);

  const visibleMatrixRows = useMemo(
    () => (showDiffsOnly ? MATRIX_ROWS.filter((r) => !r.identical) : MATRIX_ROWS),
    [showDiffsOnly]
  );

  const activeCreditMeta =
    CREDIT_ESTIMATES.find((c) => c.id === activeCreditTab) ??
    CREDIT_ESTIMATES[0];

  const handleMobileSwipeStart = (e: React.TouchEvent<HTMLDivElement>) => {
    swipeStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleMobileSwipeEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (swipeStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? swipeStartX.current;
    const delta = endX - swipeStartX.current;
    swipeStartX.current = null;

    if (Math.abs(delta) < 42) return;
    const order: TierCode[] = ["gratuit", "taoiste", "napoleon"];
    const idx = order.indexOf(mobileTier);
    if (delta < 0 && idx < order.length - 1) {
      const next = order[idx + 1];
      setMobileTier(next);
      setHoveredTier(next);
    } else if (delta > 0 && idx > 0) {
      const prev = order[idx - 1];
      setMobileTier(prev);
      setHoveredTier(prev);
    }
  };

  const activeMobileTierDef =
    TIER_DEFINITIONS.find((t) => t.code === mobileTier) ?? TIER_DEFINITIONS[1];

  return (
    <div className="dj-landing selection:bg-[#D9FB52] selection:text-[#17131F]">
      <DesktopCursorReticle />

      {/* 100% Opaque Sticky Velvet Plum Neo Header (zero bleed/overlap on scroll) */}
      <header className="sticky top-0 z-50 border-b-[1.5px] border-white/12 bg-[var(--nb-plum)] text-[var(--nb-plum-ink)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="group inline-flex shrink-0 items-center gap-2 rounded-lg text-[#FAF6EC]"
            aria-label="DawJang — Retour à l'accueil"
          >
            <DawJangDragonIcon className="h-9 w-9 shrink-0 text-[#FAF6EC] transition-transform duration-300 ease-out group-hover:-rotate-6" />
            <DawJangWordmark
              size="md"
              className="text-[#FAF6EC] [&_span]:text-[#FAF6EC]"
            />
          </Link>

          <nav
            aria-label="Navigation tarifs"
            className="hidden md:flex items-center gap-8"
          >
            <a href="#formules" className="nb-nav-link nb-nav-link-light">
              Formules
            </a>
            <a href="#recharge" className="nb-nav-link nb-nav-link-light">
              Crédits IA
            </a>
            <a href="#comparatif" className="nb-nav-link nb-nav-link-light">
              Comparatif
            </a>
            <a href="#questions" className="nb-nav-link nb-nav-link-light">
              Questions
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <div className="[&_button]:text-[#FAF6EC] [&_button:hover]:bg-white/10">
              <ThemeToggle />
            </div>
            <Link
              to={isSignedIn ? "/dashboard" : "/auth"}
              className="group/cta nb-btn-lime nb-btn-sm hidden sm:inline-flex"
            >
              <span>{isSignedIn ? "Ouvrir le studio" : "Se connecter"}</span>
              <KineticArrow />
            </Link>

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={
                mobileNavOpen ? "Fermer le menu" : "Ouvrir le menu de navigation"
              }
              aria-expanded={mobileNavOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border-[1.5px] border-white/25 bg-white/10 text-[#FAF6EC] md:hidden cursor-pointer active:scale-95 transition-transform"
            >
              {mobileNavOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* 100% Opaque Mobile Navigation Sheet */}
        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.24, ease: NEO_EASE }}
              className="overflow-hidden border-t-[1.5px] border-white/12 bg-[var(--nb-plum)] text-[#FAF6EC] md:hidden"
            >
              <div className="flex flex-col gap-1.5 px-4 py-4">
                {[
                  { href: "#formules", label: "Formules" },
                  { href: "#recharge", label: "Recharge crédits IA" },
                  { href: "#comparatif", label: "Comparatif complet" },
                  { href: "#questions", label: "Questions fréquentes" },
                ].map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className="rounded-[10px] px-3 py-2.5 text-[15px] font-bold text-[#FAF6EC] hover:bg-white/10"
                  >
                    {item.label}
                  </a>
                ))}
                <div className="mt-2 border-t border-white/12 pt-3">
                  <Link
                    to={isSignedIn ? "/dashboard" : "/auth"}
                    onClick={() => setMobileNavOpen(false)}
                    className="nb-btn-lime w-full"
                  >
                    <span>{isSignedIn ? "Ouvrir le studio" : "Se connecter"}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Neo 3D Monolith Hero + Plans Stage */}
      <section className="relative overflow-hidden">
        {/* Bespoke Neo-colored 3D Crystal Monoliths exclusive to /tarifs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[580px] sm:h-[660px]"
        >
          <PricingPrismCanvas
            isDark={isDark}
            billing={billing}
            hoveredTier={hoveredTier}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-60"
            style={{
              background: isDark
                ? "linear-gradient(to bottom, rgba(18,14,27,0) 0%, rgba(18,14,27,0.82) 64%, #120E1B 100%)"
                : "linear-gradient(to bottom, rgba(250,246,236,0) 0%, rgba(250,246,236,0.82) 64%, #FAF6EC 100%)",
            }}
          />
        </div>

        <div className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:px-8 lg:pt-24">
          {/* Editorial Neo Hero Header */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, ease: NEO_EASE }}
            className="mx-auto max-w-4xl text-center"
          >
            <p className="nb-mono text-[12px] font-bold uppercase tracking-[0.2em] text-[var(--nb-violet)] dark:text-[#D9FB52]">
              Tarifs DawJang · FCFA
            </p>
            <h1 className="nb-display mt-4 text-[38px] text-[var(--nb-ink)] sm:text-[54px] lg:text-[66px]">
              Un investissement clair pour valider votre semestre.
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-[15.5px] font-medium leading-relaxed text-[var(--nb-ink-muted)] sm:text-[17px]">
              Choisissez la capacité adaptée à vos partiels. Activation
              instantanée via Wave, Orange Money ou carte bancaire, sans
              prélèvement automatique.
            </p>

            {/* Tactile Neo Mechanical Billing Switch */}
            <div className="mt-10 flex flex-col items-center gap-3.5">
              <div
                role="group"
                aria-label="Choisir la durée de facturation"
                className="relative inline-grid grid-cols-2 rounded-[14px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] p-1.5"
                style={{ boxShadow: "4px 4px 0px var(--nb-border)" }}
              >
                {(
                  [
                    { id: "monthly", label: "Mensuel", meta: "30 j" },
                    { id: "semester", label: "Semestriel", meta: "180 j" },
                  ] as const
                ).map((option) => {
                  const selected = billing === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setBilling(option.id)}
                      aria-pressed={selected}
                      className={`relative z-10 flex min-w-[146px] sm:min-w-[178px] items-center justify-center gap-2 rounded-[10px] px-4 py-2.5 text-[14.5px] font-extrabold transition-colors duration-200 cursor-pointer ${
                        selected
                          ? "text-[#17131F]"
                          : "text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]"
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="neo-billing-plate"
                          transition={{
                            type: "spring",
                            stiffness: 440,
                            damping: 32,
                          }}
                          className="absolute inset-0 -z-10 rounded-[10px] border-[1.5px] border-[#1B1429] bg-[#D9FB52]"
                        />
                      )}
                      <span>{option.label}</span>
                      <span
                        className={`nb-mono text-[11.5px] font-bold ${
                          selected ? "text-[#17131F]/80" : "opacity-65"
                        }`}
                      >
                        {option.meta}
                      </span>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.p
                  key={billing}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: NEO_EASE }}
                  className="nb-mono text-[12.5px] font-bold text-[var(--nb-ink)]"
                >
                  {billing === "semester"
                    ? `Tarif semestriel actif — économisez jusqu'à ${maxDiscount} % (jusqu'à ${formatXof(maxSavingsXof)} offerts).`
                    : `Basculez en semestriel pour économiser jusqu'à ${maxDiscount} % sur 180 jours.`}
                </motion.p>
              </AnimatePresence>
            </div>
          </motion.div>

          {/* NEO PLANS STAGE (#formules) */}
          <div id="formules" className="mt-16 scroll-mt-24">
            {/* Mobile (< lg): Neo Segmented Switcher + Swipeable Focus Card */}
            <div className="lg:hidden">
              <div
                role="tablist"
                aria-label="Sélectionner une formule"
                className="grid grid-cols-3 gap-1 rounded-[14px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] p-1"
                style={{ boxShadow: "3px 3px 0px var(--nb-border)" }}
              >
                {TIER_DEFINITIONS.map((tier) => {
                  const active = mobileTier === tier.code;
                  return (
                    <button
                      key={tier.code}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setMobileTier(tier.code);
                        setHoveredTier(tier.code);
                      }}
                      className={`relative z-10 rounded-[10px] py-2.5 text-[13.5px] font-extrabold transition-colors duration-200 cursor-pointer ${
                        active
                          ? "text-[#17131F]"
                          : "text-[var(--nb-ink-muted)]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="neo-mobile-tier-tab"
                          transition={{
                            type: "spring",
                            stiffness: 440,
                            damping: 32,
                          }}
                          className="absolute inset-0 -z-10 rounded-[10px] border-[1.5px] border-[#1B1429] bg-[#D9FB52]"
                        />
                      )}
                      {tier.name}
                    </button>
                  );
                })}
              </div>

              <div
                onTouchStart={handleMobileSwipeStart}
                onTouchEnd={handleMobileSwipeEnd}
                className="mt-5"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${activeMobileTierDef.code}-${billing}`}
                    initial={{ opacity: 0, x: 18 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -18 }}
                    transition={{ duration: 0.26, ease: NEO_EASE }}
                  >
                    <NeoPlanCard
                      tier={activeMobileTierDef}
                      billing={billing}
                      isDark={isDark}
                      isActivePlan={
                        normalizedActiveTier === activeMobileTierDef.code
                      }
                      hoveredTier={null}
                      onHoverChange={setHoveredTier}
                      onSelect={handleSelectTier}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
              <p className="mt-3.5 text-center text-[12px] font-semibold text-[var(--nb-ink-muted)]">
                Glissez latéralement ou touchez un onglet pour comparer les trois niveaux.
              </p>
            </div>

            {/* Desktop (lg+): 3-Column Neo Monolith Stage */}
            <div className="hidden lg:grid lg:grid-cols-3 lg:items-stretch lg:gap-7 lg:pt-4">
              {TIER_DEFINITIONS.map((tier) => (
                <NeoPlanCard
                  key={tier.code}
                  tier={tier}
                  billing={billing}
                  isDark={isDark}
                  isActivePlan={normalizedActiveTier === tier.code}
                  hoveredTier={hoveredTier}
                  onHoverChange={setHoveredTier}
                  onSelect={handleSelectTier}
                />
              ))}
            </div>
          </div>

          {/* Grounded Trust Strip */}
          <div className="mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-[13px] font-semibold text-[var(--nb-ink-muted)]">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck
                className="h-4 w-4 text-[var(--nb-violet)] dark:text-[#D9FB52]"
                aria-hidden="true"
              />
              Paiement chiffré Chariow (PCI-DSS)
            </span>
            <span className="inline-flex items-center gap-2">
              <CreditCard
                className="h-4 w-4 text-[var(--nb-coral)]"
                aria-hidden="true"
              />
              Wave · Orange Money · Free Money · Visa / Mastercard
            </span>
            <span className="inline-flex items-center gap-2">
              <Sparkles
                className="h-4 w-4 text-[var(--nb-violet)] dark:text-[#D9FB52]"
                aria-hidden="true"
              />
              Déblocage immédiat dès confirmation
            </span>
          </div>
        </div>
      </section>

      {/* Velvet Plum Neo +500 Crédits IA Recharge Band */}
      <section
        id="recharge"
        className="scroll-mt-24 border-t-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lavender)] py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div
            className="overflow-hidden rounded-[20px] border-[1.5px] border-[#1B1429] bg-[#1B1429] text-[#FAF6EC] dark:border-[#FAF6EC]/60"
            style={{ boxShadow: "7px 7px 0px #D9FB52" }}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left: Offer Summary */}
              <div className="flex flex-col justify-between p-7 sm:p-10 lg:col-span-7">
                <div>
                  <div className="nb-mono inline-flex items-center gap-2 text-[11.5px] font-extrabold uppercase tracking-[0.16em] text-[#D9FB52]">
                    <Coins className="h-4 w-4" aria-hidden="true" />
                    Recharge à la demande
                  </div>
                  <h2 className="nb-display mt-3 text-[28px] text-[#FAF6EC] sm:text-[36px]">
                    Besoin d'un coup de boost pour la semaine des partiels ?
                  </h2>
                  <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#BEB4D2]">
                    Ajoutez{" "}
                    <strong className="font-bold text-[#D9FB52]">
                      +{creditsOffer.creditsGranted} crédits IA
                    </strong>{" "}
                    en paiement unique, sans changer votre formule actuelle.
                  </p>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-5">
                  <div>
                    <div className="nb-display text-[34px] tabular-nums text-[#FAF6EC]">
                      {formatXof(creditsOffer.amountXof)}
                    </div>
                    <div className="nb-mono text-[11.5px] font-semibold text-[#BEB4D2]">
                      Paiement unique · crédité instantanément
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectPaidSku("credits_500")}
                    className="group/cta nb-btn-lime"
                  >
                    <span>Ajouter +500 crédits</span>
                    <KineticArrow />
                  </button>
                </div>
              </div>

              {/* Right: Interactive Neo Capacity Preview */}
              <div className="border-t-[1.5px] border-[#FAF6EC]/15 bg-[#261D38] p-7 sm:p-10 lg:col-span-5 lg:border-l-[1.5px] lg:border-t-0">
                <div className="flex items-center justify-between">
                  <span className="nb-mono text-[11px] font-extrabold uppercase tracking-[0.15em] text-[#BEB4D2]">
                    Ce que débloquent +500 crédits
                  </span>
                  <Layers className="h-4 w-4 text-[#D9FB52]" aria-hidden="true" />
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {CREDIT_ESTIMATES.map((item) => {
                    const active = item.id === activeCreditTab;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveCreditTab(item.id)}
                        className={`rounded-[9px] border-[1.5px] px-3 py-1.5 text-[12.5px] font-extrabold transition-colors duration-200 cursor-pointer ${
                          active
                            ? "border-[#1B1429] bg-[#D9FB52] text-[#17131F]"
                            : "border-[#FAF6EC]/20 bg-[#1B1429] text-[#FAF6EC] hover:border-[#D9FB52]"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeCreditMeta.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.24, ease: NEO_EASE }}
                    className="mt-6 rounded-[14px] border-[1.5px] border-[#FAF6EC]/18 bg-[#1B1429] p-5"
                  >
                    <div className="flex items-baseline gap-2.5">
                      <span className="nb-display text-[42px] tabular-nums text-[#D9FB52]">
                        {activeCreditMeta.metric}
                      </span>
                      <span className="text-[14px] font-bold text-[#FAF6EC]">
                        {activeCreditMeta.unit}
                      </span>
                    </div>
                    <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#BEB4D2]">
                      {activeCreditMeta.detail}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Neo Interactive Comparison Matrix */}
      <section
        id="comparatif"
        className="scroll-mt-24 border-t-[1.5px] border-[var(--nb-border)] py-16 sm:py-24"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="nb-mono text-[12px] font-bold uppercase tracking-[0.18em] text-[var(--nb-violet)] dark:text-[#D9FB52]">
                Comparatif détaillé
              </p>
              <h2 className="nb-display mt-2.5 text-[30px] text-[var(--nb-ink)] sm:text-[40px]">
                Chaque capacité, ligne par ligne.
              </h2>
            </div>

            <label
              htmlFor="tarifs-diffs-only"
              className="nb-box inline-flex cursor-pointer items-center gap-3 self-start px-4 py-2.5 text-[13.5px] font-bold text-[var(--nb-ink)] select-none sm:self-auto"
            >
              <input
                id="tarifs-diffs-only"
                name="tarifsDiffsOnly"
                type="checkbox"
                checked={showDiffsOnly}
                onChange={(e) => setShowDiffsOnly(e.target.checked)}
                className="h-4 w-4 rounded accent-[#6D4AFF] cursor-pointer"
              />
              <span>Différences uniquement</span>
            </label>
          </div>

          {/* Mobile Single-Tier Matrix View */}
          <div className="mt-8 md:hidden">
            <div className="grid grid-cols-3 gap-1 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] p-1">
              {TIER_DEFINITIONS.map((t) => {
                const active = mobileMatrixTier === t.code;
                return (
                  <button
                    key={t.code}
                    type="button"
                    onClick={() => setMobileMatrixTier(t.code)}
                    className={`rounded-[8px] py-2 text-[13px] font-extrabold transition-colors cursor-pointer ${
                      active
                        ? "bg-[#D9FB52] text-[#17131F] border border-[#1B1429]"
                        : "text-[var(--nb-ink-muted)]"
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>

            <div className="nb-box mt-4 divide-y divide-[var(--nb-border-soft)] overflow-hidden">
              {visibleMatrixRows.map((row) => (
                <div key={row.id} className="p-4">
                  <div className="nb-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--nb-ink-muted)]">
                    {row.category}
                  </div>
                  <div className="mt-1 text-[14px] font-bold text-[var(--nb-ink)]">
                    {row.feature}
                  </div>
                  <div className="mt-2 text-[13.5px] font-extrabold text-[var(--nb-violet)] dark:text-[#D9FB52]">
                    {row[mobileMatrixTier]}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Desktop Neo Matrix Table */}
          <div className="nb-box mt-10 hidden overflow-hidden md:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface-alt)]">
                  <th className="nb-mono w-[40%] py-5 pl-7 pr-4 text-[11.5px] font-extrabold uppercase tracking-[0.14em] text-[var(--nb-ink-muted)]">
                    Fonctionnalité
                  </th>
                  <th className="nb-heading w-[20%] px-4 py-5 text-[15px] text-[var(--nb-ink)]">
                    Initié
                  </th>
                  <th className="nb-heading w-[20%] px-4 py-5 text-[15px] text-[var(--nb-violet)] dark:text-[#D9FB52]">
                    Taoïste
                  </th>
                  <th className="nb-heading w-[20%] pl-4 pr-7 py-5 text-[15px] text-[var(--nb-coral)]">
                    Napoléon
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nb-border-soft)]">
                {visibleMatrixRows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors duration-150 hover:bg-[var(--nb-lavender)]"
                  >
                    <td className="py-4 pl-7 pr-4">
                      <div className="nb-mono text-[10.5px] font-bold uppercase tracking-[0.13em] text-[var(--nb-ink-muted)]">
                        {row.category}
                      </div>
                      <div className="mt-0.5 text-[14.5px] font-bold text-[var(--nb-ink)]">
                        {row.feature}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-[14px] font-medium text-[var(--nb-ink-muted)]">
                      {row.gratuit}
                    </td>
                    <td className="px-4 py-4 text-[14px] font-extrabold text-[var(--nb-ink)]">
                      {row.taoiste}
                    </td>
                    <td className="pl-4 pr-7 py-4 text-[14px] font-extrabold text-[var(--nb-ink)]">
                      {row.napoleon}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Neo Editorial FAQ Accordion */}
      <section
        id="questions"
        className="scroll-mt-24 border-t-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lavender)] py-16 sm:py-24"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="nb-mono text-[12px] font-bold uppercase tracking-[0.18em] text-[var(--nb-violet)] dark:text-[#D9FB52]">
              Questions fréquentes
            </p>
            <h2 className="nb-display mt-2.5 text-[30px] text-[var(--nb-ink)] sm:text-[40px]">
              Tout savoir avant d'activer votre accès.
            </h2>
          </div>

          <div className="nb-box mt-10 divide-y divide-[var(--nb-border-soft)] overflow-hidden">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-[var(--nb-surface-alt)] cursor-pointer"
                  >
                    <span className="text-[15.5px] font-extrabold text-[var(--nb-ink)]">
                      {item.q}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border-[1.5px] border-[var(--nb-border)] transition-colors ${
                        isOpen
                          ? "bg-[#D9FB52] text-[#17131F]"
                          : "bg-[var(--nb-surface)] text-[var(--nb-ink)]"
                      }`}
                    >
                      {isOpen ? (
                        <Minus className="h-4 w-4 stroke-[2.5]" />
                      ) : (
                        <Plus className="h-4 w-4 stroke-[2.5]" />
                      )}
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.26, ease: NEO_EASE }}
                        className="overflow-hidden"
                      >
                        <p className="px-6 pb-6 text-[14.5px] font-medium leading-relaxed text-[var(--nb-ink-muted)]">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Neo Closing Action Band */}
      <section className="border-t-[1.5px] border-[var(--nb-border)] py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div
            className="flex flex-col items-start justify-between gap-8 rounded-[20px] border-[1.5px] border-[#1B1429] bg-[#1B1429] p-8 text-[#FAF6EC] sm:flex-row sm:items-center sm:p-12 dark:border-[#FAF6EC]/60"
            style={{ boxShadow: "7px 7px 0px #6D4AFF" }}
          >
            <div className="max-w-xl">
              <h2 className="nb-display text-[28px] sm:text-[38px]">
                Prêt à transformer vos cours en résultats concrets ?
              </h2>
              <p className="mt-3 text-[15px] text-[#BEB4D2]">
                Démarrez gratuitement avec le plan Initié ou activez votre
                semestre en moins d'une minute.
              </p>
            </div>
            <Link
              to={isSignedIn ? "/dashboard" : "/auth?mode=signup"}
              className="group/cta nb-btn-lime"
            >
              <span>{isSignedIn ? "Retour au studio" : "Créer mon compte"}</span>
              <KineticArrow />
            </Link>
          </div>
        </div>
      </section>

      {/* Neo Footer */}
      <footer className="border-t-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-[13.5px] font-semibold text-[var(--nb-ink-muted)] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <DawJangDragonIcon className="h-6 w-6" />
            <span className="font-extrabold text-[var(--nb-ink)]">DawJang</span>
            <span>· Tous droits réservés</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Link
              to="/"
              className="transition-colors hover:text-[var(--nb-ink)]"
            >
              Accueil
            </Link>
            <Link
              to="/auth"
              className="transition-colors hover:text-[var(--nb-ink)]"
            >
              Connexion
            </Link>
            <a
              href="mailto:dawjang608@gmail.com"
              className="transition-colors hover:text-[var(--nb-ink)]"
            >
              dawjang608@gmail.com
            </a>
          </div>
        </div>
      </footer>

      {/* Chariow Checkout Modal */}
      <ChariowCheckoutModal
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        sku={selectedSku}
        userEmail={userEmail}
        returnPath="/subscription"
        currentPlanCode={currentPlanCode}
        currentExpiresAt={currentExpiresAt}
      />
    </div>
  );
}
